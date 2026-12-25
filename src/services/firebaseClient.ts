import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
  linkWithPopup,
  reauthenticateWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  orderBy,
  limit,
  startAfter,
  getDocs,
  getCountFromServer,
  runTransaction,
  serverTimestamp,
  documentId,
  type QueryDocumentSnapshot,
  type DocumentData,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { MemberDirectoryRow } from '../types/vault';
import {
  assertGoogleDriveApiUrl,
  assertLeastPrivilegeDriveScope,
  DRIVE_FILE_SCOPE,
  getEnforcedDriveScope,
  hasGrantedDriveFileScope,
} from '../utils/oauthSecurity';

export { DRIVE_FILE_SCOPE };
export const DESIGNATED_ADMIN_EMAIL = 'avijit.connectify@gmail.com';
const EMAIL_LINK_PENDING_KEY = 'z_secure_pending_email_link';

export const EXPECTED_FIREBASE_PROJECT_ID = 'z-ee20f';

// Single Firebase App initialization strictly from firebase-applet-config.json (never overridden by VITE_FIREBASE_* env vars)
const firebaseApp = initializeApp(firebaseConfig);
if (firebaseApp.options.projectId !== EXPECTED_FIREBASE_PROJECT_ID) {
  throw new Error(
    `Firebase configuration mismatch: expected project "${EXPECTED_FIREBASE_PROJECT_ID}", received "${firebaseApp.options.projectId ?? 'unset'}".`
  );
}
if (import.meta.env.DEV) {
  console.info('Firebase initialized for project:', firebaseApp.options.projectId);
}

const firestoreDatabaseId = (
  firebaseConfig as { firestoreDatabaseId?: string }
).firestoreDatabaseId?.trim();
export const db = firestoreDatabaseId
  ? getFirestore(firebaseApp, firestoreDatabaseId)
  : getFirestore(firebaseApp);
export const auth = getAuth(firebaseApp);

// Strictly in-memory Google Drive OAuth access token cache (NEVER persisted to localStorage/sessionStorage/IndexedDB)
let cachedDriveAccessToken: string | null = null;
let cachedDriveOwnerEmail: string | null = null;
let isSigningIn = false;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  collection: string | null;
}

function getCollectionName(path: string | null): string | null {
  if (!path) return null;
  const firstSegment = path.split('/').filter(Boolean)[0];
  return firstSegment || null;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errCode =
    error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
      ? error.code
      : 'firestore-error';
  const errInfo: FirestoreErrorInfo = {
    error: errCode,
    operationType,
    collection: getCollectionName(path),
  };
  // Never log UIDs, emails, providerInfo, or raw document paths to console
  console.error('Firestore operation failed:', errInfo.operationType, errInfo.collection ?? 'unknown', errInfo.error);
  throw new Error(
    error instanceof Error ? error.message : `Firestore ${operationType} failed (${errCode}).`
  );
}

// Mandatory startup Firestore connection validation
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function getInMemoryDriveToken(): string | null {
  return cachedDriveAccessToken;
}

export function getInMemoryDriveOwnerEmail(): string | null {
  return cachedDriveOwnerEmail;
}

export function clearInMemoryDriveToken(): void {
  cachedDriveAccessToken = null;
}

export function setInMemoryDriveSession(token: string | null, ownerEmail: string | null): void {
  cachedDriveAccessToken = token;
  if (ownerEmail) {
    cachedDriveOwnerEmail = ownerEmail;
  }
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (!user && !isSigningIn) {
      cachedDriveAccessToken = null;
      cachedDriveOwnerEmail = null;
    }
    callback(user);
  });
}

function buildGoogleProvider(
  requestDriveScope: boolean,
  selectAccount = true,
  loginHint?: string,
  forceConsent = false
): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  if (requestDriveScope) {
    provider.addScope(getEnforcedDriveScope());
  }
  const customParams: Record<string, string> = {};
  if (forceConsent && selectAccount) {
    customParams.prompt = 'select_account consent';
  } else if (forceConsent) {
    customParams.prompt = 'consent';
  } else if (selectAccount) {
    customParams.prompt = 'select_account';
  }
  const normalizedHint = loginHint?.trim().toLowerCase();
  if (normalizedHint) {
    customParams.login_hint = normalizedHint;
  }
  if (Object.keys(customParams).length > 0) {
    provider.setCustomParameters(customParams);
  }
  return provider;
}

/**
 * Verifies an OAuth access token actually carries the `drive.file` scope using ALL THREE checks:
 * 1. POST https://oauth2.googleapis.com/tokeninfo (token in form body, never URL query string)
 * 2. GET https://www.googleapis.com/drive/v3/about?fields=user(emailAddress) (Bearer header)
 * 3. GET https://www.googleapis.com/drive/v3/files?pageSize=1&fields=files(id) (Bearer header)
 */
export async function verifyDriveScopeGrant(accessToken: string | null): Promise<{
  granted: boolean;
  driveOwnerEmail: string | null;
}> {
  if (!accessToken) {
    return { granted: false, driveOwnerEmail: null };
  }

  let tokeninfoOk = false;
  try {
    const body = new URLSearchParams({ access_token: accessToken });
    const tokenRes = await fetch('https://oauth2.googleapis.com/tokeninfo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (tokenRes.ok) {
      const info = (await tokenRes.json()) as { scope?: unknown };
      tokeninfoOk =
        typeof info.scope === 'string' && hasGrantedDriveFileScope(info.scope);
    }
  } catch {
    tokeninfoOk = false;
  }

  if (!tokeninfoOk) {
    return { granted: false, driveOwnerEmail: null };
  }

  let email: string | null;
  try {
    const aboutUrl = assertGoogleDriveApiUrl(
      'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)'
    );
    const aboutRes = await fetch(aboutUrl.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!aboutRes.ok) {
      return { granted: false, driveOwnerEmail: null };
    }
    const data = (await aboutRes.json()) as { user?: { emailAddress?: unknown } };
    email = typeof data?.user?.emailAddress === 'string' ? data.user.emailAddress : null;
  } catch {
    return { granted: false, driveOwnerEmail: null };
  }

  try {
    const filesUrl = assertGoogleDriveApiUrl(
      'https://www.googleapis.com/drive/v3/files?pageSize=1&fields=files(id)'
    );
    const filesRes = await fetch(filesUrl.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!filesRes.ok) {
      return { granted: false, driveOwnerEmail: null };
    }
    return { granted: true, driveOwnerEmail: email };
  } catch {
    return { granted: false, driveOwnerEmail: null };
  }
}

/**
 * Primary Google Sign-In via popup. Requests least-privilege drive.file scope and
 * verifies the user actually checked the Google Drive consent box before caching the token.
 */
export async function signInWithGoogle(options?: {
  requestDriveScope?: boolean;
  selectAccount?: boolean;
  loginHint?: string;
  forceConsent?: boolean;
}): Promise<{
  user: User;
  accessToken: string | null;
  driveOwnerEmail: string | null;
  drivePermissionGranted: boolean;
}> {
  isSigningIn = true;
  try {
    const requestDriveScope = options?.requestDriveScope ?? true;
    const provider = buildGoogleProvider(
      requestDriveScope,
      options?.selectAccount ?? true,
      options?.loginHint,
      options?.forceConsent ?? false
    );
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken ?? null;

    let drivePermissionGranted = false;
    let driveOwnerEmail: string | null = result.user.email ?? null;

    if (requestDriveScope) {
      const check = await verifyDriveScopeGrant(accessToken);
      drivePermissionGranted = check.granted;
      if (check.granted && accessToken) {
        cachedDriveAccessToken = accessToken;
        driveOwnerEmail = check.driveOwnerEmail ?? driveOwnerEmail;
        cachedDriveOwnerEmail = driveOwnerEmail;
      } else {
        // Strictly discard under-scoped tokens
        cachedDriveAccessToken = null;
      }
    } else if (accessToken) {
      cachedDriveAccessToken = accessToken;
      cachedDriveOwnerEmail = driveOwnerEmail;
    }

    await ensureMemberDirectoryRecord(result.user);
    return {
      user: result.user,
      accessToken: drivePermissionGranted ? accessToken : null,
      driveOwnerEmail,
      drivePermissionGranted,
    };
  } finally {
    isSigningIn = false;
  }
}

export interface DriveConnectResult {
  accessToken: string;
  driveOwnerEmail: string | null;
  authStrategy: 'gis_isolated' | 'firebase_popup';
}

interface GisTokenResponse {
  access_token?: string;
  scope?: string;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string; hint?: string }) => void;
}

interface WindowWithGis extends Window {
  google?: {
    accounts?: {
      oauth2?: {
        initTokenClient: (config: {
          client_id: string;
          scope: string;
          prompt?: string;
          callback: (resp: GisTokenResponse) => void;
          error_callback?: (err: { type?: string; message?: string }) => void;
        }) => GisTokenClient;
      };
    };
  };
}

let gisScriptPromise: Promise<void> | null = null;

export function getGisClientId(): string {
  const val = import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID;
  return typeof val === 'string' ? val.trim() : '';
}

export function hasSeparateGisClientId(): boolean {
  return getGisClientId().length > 0;
}

function loadGisScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Identity Services requires a browser environment.'));
  }
  const win = window as WindowWithGis;
  if (win.google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve();
  }
  if (gisScriptPromise) return gisScriptPromise;

  gisScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gisScriptPromise = null;
          reject(new Error('Failed to load Google Identity Services script.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisScriptPromise = null;
      reject(new Error('Failed to load Google Identity Services script.'));
    };
    document.head.appendChild(script);
  });

  return gisScriptPromise;
}

async function resolveDriveEmailFromToken(accessToken: string): Promise<string | null> {
  try {
    const targetUrl = assertGoogleDriveApiUrl(
      'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)'
    );
    const res = await fetch(targetUrl.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data?.user?.emailAddress === 'string' ? data.user.emailAddress : null;
  } catch {
    return null;
  }
}

async function requestIsolatedDriveTokenWithGis(
  clientId: string,
  selectAccount: boolean
): Promise<DriveConnectResult> {
  await loadGisScript();
  const oauth2 = (window as WindowWithGis).google?.accounts?.oauth2;
  if (!oauth2?.initTokenClient) {
    throw new Error('Google Identity Services OAuth client is unavailable.');
  }

  const accessToken = await new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: getEnforcedDriveScope(),
      prompt: selectAccount ? 'select_account consent' : '',
      callback: (resp) => {
        if (resp.error) {
          reject(
            new Error(
              resp.error_description ||
                `Google Drive authorization cancelled or failed (${resp.error}).`
            )
          );
          return;
        }
        if (!resp.access_token) {
          reject(new Error('Google Drive authorization did not return an access token.'));
          return;
        }
        try {
          assertLeastPrivilegeDriveScope(resp.scope);
        } catch (scopeErr) {
          reject(
            scopeErr instanceof Error
              ? scopeErr
              : new Error('Google Drive authorization returned a disallowed OAuth scope.')
          );
          return;
        }
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        reject(
          new Error(
            err?.type === 'popup_closed'
              ? 'Google Drive authorization popup was closed before completing.'
              : err?.message || 'Google Drive authorization popup could not open.'
          )
        );
      },
    });

    client.requestAccessToken({
      prompt: selectAccount ? 'select_account consent' : '',
    });
  });

  const resolvedEmail = await resolveDriveEmailFromToken(accessToken);
  cachedDriveAccessToken = accessToken;
  cachedDriveOwnerEmail = resolvedEmail ?? cachedDriveOwnerEmail;

  return {
    accessToken,
    driveOwnerEmail: cachedDriveOwnerEmail,
    authStrategy: 'gis_isolated',
  };
}

/**
 * Connects or switches Google Drive OAuth token requesting strictly `drive.file`.
 * - When `VITE_GOOGLE_OAUTH_CLIENT_ID` is configured, uses Google Identity Services (GIS)
 *   `initTokenClient` so Drive storage can belong to a separate Google account without
 *   altering Firebase Auth `currentUser`.
 * - When unset, falls back to Firebase popup re-consent.
 */
export interface EmailDriveLinkResult {
  granted: boolean;
  driveOwnerEmail: string | null;
  user: User | null;
  conflict: boolean;
  popupBlocked: boolean;
  cancelled: boolean;
}

/**
 * Links (first time) or re-authorizes (retry after unchecking) Google Drive `drive.file`
 * permission for an already Email-Link-authenticated Firebase user.
 * Always passes `prompt: 'consent'` so Google shows the Drive permission checkbox.
 */
export async function linkGoogleDriveForCurrentUser(options?: {
  selectAccount?: boolean;
  loginHint?: string;
}): Promise<EmailDriveLinkResult> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('No authenticated email session found. Please sign in again.');
  }

  const hasGoogleProvider = currentUser.providerData.some((p) => p.providerId === 'google.com');
  const provider = buildGoogleProvider(
    true,
    options?.selectAccount ?? !hasGoogleProvider,
    options?.loginHint ?? currentUser.email ?? undefined,
    true
  );

  isSigningIn = true;
  try {
    const result = hasGoogleProvider
      ? await reauthenticateWithPopup(currentUser, provider)
      : await linkWithPopup(currentUser, provider);

    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken ?? null;
    const check = await verifyDriveScopeGrant(accessToken);

    if (!check.granted || !accessToken) {
      cachedDriveAccessToken = null;
      return {
        granted: false,
        driveOwnerEmail: result.user.email ?? currentUser.email ?? null,
        user: result.user,
        conflict: false,
        popupBlocked: false,
        cancelled: false,
      };
    }

    cachedDriveAccessToken = accessToken;
    cachedDriveOwnerEmail = check.driveOwnerEmail ?? result.user.email ?? cachedDriveOwnerEmail;
    return {
      granted: true,
      driveOwnerEmail: cachedDriveOwnerEmail,
      user: result.user,
      conflict: false,
      popupBlocked: false,
      cancelled: false,
    };
  } catch (err) {
    cachedDriveAccessToken = null;
    const code =
      err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
        ? err.code
        : '';
    if (code === 'auth/credential-already-in-use' || code === 'auth/email-already-in-use') {
      return {
        granted: false,
        driveOwnerEmail: null,
        user: currentUser,
        conflict: true,
        popupBlocked: false,
        cancelled: false,
      };
    }
    if (code === 'auth/popup-blocked') {
      return {
        granted: false,
        driveOwnerEmail: null,
        user: currentUser,
        conflict: false,
        popupBlocked: true,
        cancelled: false,
      };
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return {
        granted: false,
        driveOwnerEmail: null,
        user: currentUser,
        conflict: false,
        popupBlocked: false,
        cancelled: true,
      };
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
}

export async function connectOrSwitchGoogleDrive(
  selectAccount = true
): Promise<DriveConnectResult> {
  const gisClientId = getGisClientId();
  if (gisClientId) {
    const gisResult = await requestIsolatedDriveTokenWithGis(gisClientId, selectAccount);
    const check = await verifyDriveScopeGrant(gisResult.accessToken);
    if (!check.granted) {
      cachedDriveAccessToken = null;
      throw new Error(
        'Google Drive Permission Required: You unchecked the Google Drive access box. Please try again and tick the checkbox.'
      );
    }
    return {
      ...gisResult,
      driveOwnerEmail: check.driveOwnerEmail ?? gisResult.driveOwnerEmail,
    };
  }

  const currentUser = auth.currentUser;
  const hasGoogleProvider = Boolean(
    currentUser?.providerData.some((p) => p.providerId === 'google.com')
  );
  const provider = buildGoogleProvider(
    true,
    selectAccount,
    currentUser?.email ?? undefined,
    true
  );
  let result;
  if (currentUser && !hasGoogleProvider) {
    result = await linkWithPopup(currentUser, provider);
  } else if (currentUser && !selectAccount && hasGoogleProvider) {
    result = await reauthenticateWithPopup(currentUser, provider);
  } else {
    result = await signInWithPopup(auth, provider);
  }
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    cachedDriveAccessToken = null;
    throw new Error('Google Drive authorization did not return an access token.');
  }
  const check = await verifyDriveScopeGrant(credential.accessToken);
  if (!check.granted) {
    cachedDriveAccessToken = null;
    throw new Error(
      'Google Drive Permission Required: You unchecked the Google Drive access box. You cannot proceed without checking Google Drive permission. Please try again and tick the checkbox.'
    );
  }
  cachedDriveAccessToken = credential.accessToken;
  cachedDriveOwnerEmail = check.driveOwnerEmail ?? result.user.email ?? cachedDriveOwnerEmail;
  return {
    accessToken: credential.accessToken,
    driveOwnerEmail: cachedDriveOwnerEmail,
    authStrategy: 'firebase_popup',
  };
}

/**
 * Firebase Passwordless Email-Link Sign-In (magic link — explicitly NOT a numeric OTP).
 */
export async function sendPasswordlessEmailLink(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  const actionCodeSettings = {
    url: `${window.location.origin}/auth`,
    handleCodeInApp: true,
  };
  await sendSignInLinkToEmail(auth, cleanEmail, actionCodeSettings);
  // Store only ephemeral email hint in sessionStorage; cleared immediately on completion
  try {
    window.sessionStorage.setItem(EMAIL_LINK_PENDING_KEY, cleanEmail);
  } catch {
    // Ignore storage unavailability
  }
}

export function isCurrentUrlEmailLink(): boolean {
  return isSignInWithEmailLink(auth, window.location.href);
}

export function getPendingEmailLinkHint(): string {
  try {
    return window.sessionStorage.getItem(EMAIL_LINK_PENDING_KEY) ?? '';
  } catch {
    return '';
  }
}

export async function completePasswordlessEmailLink(emailInput?: string): Promise<User> {
  const email = (emailInput ?? getPendingEmailLinkHint()).trim().toLowerCase();
  if (!email) {
    throw new Error('Please enter the email address you used to request the sign-in link.');
  }
  const result = await signInWithEmailLink(auth, email, window.location.href);
  try {
    window.sessionStorage.removeItem(EMAIL_LINK_PENDING_KEY);
  } catch {
    // Ignore
  }
  await ensureMemberDirectoryRecord(result.user);
  return result.user;
}

export async function signOutAll(): Promise<void> {
  cachedDriveAccessToken = null;
  cachedDriveOwnerEmail = null;
  await firebaseSignOut(auth);
}

/**
 * Upserts minimal privacy-safe member directory document:
 * { displayName, email, createdAt, joinedAt, lastActiveAt, status }.
 * Strictly ZERO banking data, cards, credentials, recovery keys, or encryption keys.
 */
export async function ensureMemberDirectoryRecord(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const ref = doc(db, 'members', user.uid);
  const safeName = (user.displayName || user.email?.split('@')[0] || 'z-secure Member')
    .trim()
    .slice(0, 80) || 'z-secure Member';
  const safeEmail =
    typeof user.email === 'string' && user.email.trim().length >= 3 && user.email.trim().length <= 254
      ? user.email.trim()
      : null;

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        displayName: safeName,
        joinedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
        status: 'active',
      };
      if (safeEmail) {
        payload.email = safeEmail;
      }
      await setDoc(ref, payload);
    } else {
      const existingData = snap.data();
      const patch: Record<string, unknown> = {
        lastActiveAt: serverTimestamp(),
        status: 'active',
      };
      if (!('createdAt' in existingData) && existingData.joinedAt) {
        patch.createdAt = existingData.joinedAt;
      }
      if (safeEmail && existingData.email !== safeEmail) {
        patch.email = safeEmail;
      }
      if (
        typeof existingData.displayName !== 'string' ||
        existingData.displayName.trim().length === 0
      ) {
        patch.displayName = safeName;
      }
      await updateDoc(ref, patch);
    }
  } catch {
    // Do not block sign-in if transient offline; avoid logging raw messages or account metadata
    console.warn('Could not sync minimal member directory record.');
  }
}

export async function updateMemberDisplayName(uid: string, displayName: string): Promise<void> {
  const clean = displayName.trim().slice(0, 80);
  if (!clean) throw new Error('Display name is required.');
  const path = `members/${uid}`;
  try {
    await updateDoc(doc(db, 'members', uid), { displayName: clean });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMemberRecord(uid: string): Promise<void> {
  const path = `members/${uid}`;
  try {
    await deleteDoc(doc(db, 'members', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function isDesignatedAdminGoogleUser(user: User | null): boolean {
  if (!user || !user.emailVerified) return false;
  const isGoogleProvider = user.providerData.some((p) => p.providerId === 'google.com');
  return isGoogleProvider && user.email?.toLowerCase() === DESIGNATED_ADMIN_EMAIL;
}

export async function checkIsVerifiedAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  // Immediate match for designated verified admin email matching firestore.rules
  if (user.email?.toLowerCase() === DESIGNATED_ADMIN_EMAIL) {
    return true;
  }
  // Check server-provisioned admins/{uid} document
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    if (adminSnap.exists() && adminSnap.data()?.role === 'admin') {
      return true;
    }
  } catch {
    // Expected when non-admin or document absent
  }
  return false;
}

export async function fetchAdminMemberCount(): Promise<number> {
  const path = 'members';
  try {
    const snap = await getCountFromServer(collection(db, path));
    return snap.data().count;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAdminMembersPage(
  pageSize = 25,
  cursor?: QueryDocumentSnapshot<DocumentData> | null
): Promise<{
  rows: MemberDirectoryRow[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}> {
  const path = 'members';
  try {
    const constraints = [orderBy('joinedAt', 'desc'), orderBy(documentId()), limit(pageSize + 1)];
    const q = cursor
      ? query(collection(db, path), orderBy('joinedAt', 'desc'), orderBy(documentId()), startAfter(cursor), limit(pageSize + 1))
      : query(collection(db, path), ...constraints);
    const snapshot = await getDocs(q);
    const docs = snapshot.docs;
    const hasMore = docs.length > pageSize;
    const pageDocs = hasMore ? docs.slice(0, pageSize) : docs;
    const rows: MemberDirectoryRow[] = pageDocs.map((d) => {
      const data = d.data();
      const rawJoined = data.createdAt ?? data.joinedAt;
      const joinedDate =
        rawJoined && typeof rawJoined.toDate === 'function' ? (rawJoined.toDate() as Date) : null;
      const rawLastActive = data.lastActiveAt ?? data.createdAt ?? data.joinedAt;
      const lastActiveDate =
        rawLastActive && typeof rawLastActive.toDate === 'function'
          ? (rawLastActive.toDate() as Date)
          : joinedDate;
      const status: 'active' | 'inactive' =
        data.status === 'inactive' ? 'inactive' : 'active';
      return {
        uid: d.id,
        displayName: typeof data.displayName === 'string' ? data.displayName : 'Member',
        email: typeof data.email === 'string' ? data.email : null,
        joinedAt: joinedDate,
        lastActiveAt: lastActiveDate,
        status,
      };
    });
    return {
      rows,
      lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface SyncMetaRecord {
  version: number;
  updatedAt: Date | null;
}

export class SyncVersionConflictError extends Error {
  remoteVersion: number;

  constructor(remoteVersion: number, message?: string) {
    super(
      message ??
        `A newer vault revision (v${remoteVersion}) was already committed from another device or tab.`
    );
    this.name = 'SyncVersionConflictError';
    this.remoteVersion = remoteVersion;
  }
}

/**
 * Reads owner-only optimistic concurrency metadata ({ version, updatedAt }) from Firestore.
 * Zero banking data, encryption keys, emails, or Drive file IDs are stored in syncMeta.
 */
export async function fetchSyncMeta(uid: string): Promise<SyncMetaRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'syncMeta', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    const version = typeof data.version === 'number' && Number.isInteger(data.version) ? data.version : 0;
    const rawUpdated = data.updatedAt;
    const updatedAt =
      rawUpdated && typeof rawUpdated.toDate === 'function' ? (rawUpdated.toDate() as Date) : null;
    return version >= 1 ? { version, updatedAt } : null;
  } catch {
    return null;
  }
}

/**
 * Atomically advances the monotonic vault revision counter in Firestore via transaction.
 * Rejects stale writers with SyncVersionConflictError if remote.version > expectedVersion.
 */
export async function commitSyncMetaVersion(params: {
  uid: string;
  expectedVersion: number;
  nextVersion: number;
  forceOverwrite?: boolean;
}): Promise<{ version: number }> {
  const ref = doc(db, 'syncMeta', params.uid);
  const safeNext = Math.max(1, Math.floor(params.nextVersion));

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const existingVersion =
      snap.exists() && typeof snap.data()?.version === 'number'
        ? (snap.data().version as number)
        : 0;

    if (!params.forceOverwrite && existingVersion > params.expectedVersion) {
      throw new SyncVersionConflictError(existingVersion);
    }

    const monotonicVersion = existingVersion > 0 ? Math.max(safeNext, existingVersion + 1) : safeNext;
    tx.set(ref, {
      version: monotonicVersion,
      updatedAt: serverTimestamp(),
    });
    return { version: monotonicVersion };
  });
}

export async function deleteSyncMetaRecord(uid: string): Promise<void> {
  const path = `syncMeta/${uid}`;
  try {
    await deleteDoc(doc(db, 'syncMeta', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
