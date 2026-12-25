import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { User } from 'firebase/auth';
import {
  checkIsVerifiedAdmin,
  clearInMemoryDriveToken,
  commitSyncMetaVersion,
  completePasswordlessEmailLink,
  connectOrSwitchGoogleDrive,
  ensureMemberDirectoryRecord,
  fetchSyncMeta,
  getInMemoryDriveOwnerEmail,
  getInMemoryDriveToken,
  hasSeparateGisClientId,
  isDesignatedAdminGoogleUser,
  linkGoogleDriveForCurrentUser,
  sendPasswordlessEmailLink,
  signInWithGoogle,
  signOutAll,
  subscribeToAuth,
  SyncVersionConflictError,
  type EmailDriveLinkResult,
} from '../services/firebaseClient';
import {
  isRetryableSyncError,
  vaultSyncManager,
  type SyncExecutionOutcome,
} from '../services/syncManager';
import {
  createClipboardAutoClearController,
  createInactivityLockController,
  type ClipboardAutoClearController,
} from '../utils/securityTimers';
import {
  createEncryptedVault,
  rewrapPrimarySecret,
  rotateMasterEncryptionKey,
  unlockVaultWithPrimarySecret,
  unlockVaultWithRecoverySecret,
  updateEncryptedVaultPayload,
  type VaultCryptoSession,
} from '../services/cryptoService';
import { mergeVaultPayloads, type VaultMergeSummary } from '../services/backupService';
import {
  clearPendingSyncForAccount,
  deleteLocalVaultCache,
  enqueuePendingSync,
  findVaultsForFirebaseUid,
  getDriveBinding,
  getPendingSyncEntries,
  getSecurityThrottle,
  makeAccountKey,
  promoteLocalVaultAccountKey,
  recordFailedUnlockAttempt,
  resetSecurityThrottle,
  saveDriveBinding,
  saveLocalEncryptedVault,
  type DriveBindingRecord,
  type SecurityThrottleRecord,
} from '../services/indexedDbService';
import {
  deleteRemoteVaultFolder,
  discoverOrCreateVaultLayout,
  downloadVaultEnvelope,
  DriveApiError,
  listDriveBackups,
  probeDriveStorageHealth,
  syncEnvelopeToDrive,
  type DiscoveredDriveLayout,
} from '../services/driveService';
import {
  createEmptyVaultPayload,
  type DriveBackupSnapshot,
  type EncryptedVaultEnvelope,
  type StorageHealthState,
  type SyncDiagnostics,
  type VaultAuthMode,
  type VaultPayload,
} from '../types/vault';

export interface ToastNotice {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'danger';
  countdownExpiresAtMs?: number;
}

interface VaultContextValue {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  accountKey: string | null;
  hasVault: boolean;
  isLoadingVault: boolean;
  isUnlocked: boolean;
  envelope: EncryptedVaultEnvelope | null;
  vaultPayload: VaultPayload | null;
  throttle: SecurityThrottleRecord | null;
  driveOwnerEmail: string | null;
  hasDriveToken: boolean;
  drivePermissionDenied: boolean;
  pendingEmailDriveLink: boolean;
  hasSeparateGisDriveAuth: boolean;
  diagnostics: SyncDiagnostics;
  driveBackups: DriveBackupSnapshot[];
  conflictRemoteEnvelope: EncryptedVaultEnvelope | null;
  toasts: ToastNotice[];
  notify: (message: string, tone?: ToastNotice['tone']) => void;
  dismissToast: (id: string) => void;
  copySensitiveWithAutoClear: (label: string, value: string) => Promise<void>;
  signInGoogle: (
    options?: boolean | { selectAccount?: boolean; loginHint?: string; forceConsent?: boolean }
  ) => Promise<boolean>;
  grantDrivePermission: () => Promise<boolean>;
  linkDriveForEmailUser: (options?: {
    selectAccount?: boolean;
    loginHint?: string;
  }) => Promise<EmailDriveLinkResult>;
  requestEmailLink: (email: string) => Promise<void>;
  finishEmailLink: (email?: string) => Promise<User>;
  signOut: () => Promise<void>;
  connectDrive: (selectAccount?: boolean) => Promise<boolean>;
  disconnectDrive: () => Promise<void>;
  initializeVault: (params: {
    secret: string;
    authMode: VaultAuthMode;
    recoverySecretFormatted: string | null;
  }) => Promise<void>;
  unlockWithSecret: (secret: string) => Promise<void>;
  unlockWithRecovery: (recoverySecret: string, newSecret: string, newAuthMode: VaultAuthMode) => Promise<void>;
  lockVault: () => void;
  commitVaultUpdate: (updater: (current: VaultPayload) => VaultPayload) => Promise<void>;
  recordItemAccess: (itemType: 'account' | 'card' | 'login' | 'note', itemId: string) => void;
  changeCredential: (params: {
    currentSecret: string;
    newSecret: string;
    newAuthMode: VaultAuthMode;
    newRecoverySecretFormatted?: string | null;
  }) => Promise<void>;
  rotateVaultMek: (params: {
    currentSecret: string;
    newRecoverySecretFormatted: string | null;
  }) => Promise<void>;
  restoreFromEnvelope: (
    importedEnvelope: EncryptedVaultEnvelope,
    secretOrRecovery: { type: 'primary'; secret: string } | { type: 'recovery'; recoverySecret: string },
    mode?: 'replace' | 'merge'
  ) => Promise<VaultMergeSummary | null>;
  retrySync: (forceOverwrite?: boolean) => Promise<void>;
  resolveConflict: (choice: 'keep_local' | 'keep_remote' | 'merge', mergedPayload?: VaultPayload) => Promise<void>;
  refreshDriveHealth: () => Promise<void>;
  wipeLocalCache: () => Promise<void>;
  deleteRemoteVault: () => Promise<void>;
}

const VaultContext = createContext<VaultContextValue | null>(null);

const INITIAL_DIAGNOSTICS: SyncDiagnostics = {
  health: 'UNKNOWN',
  lastConfirmedSyncAt: null,
  pendingCount: 0,
  driveOwnerEmail: null,
  quota: null,
  lastErrorMessage: null,
  lastCheckedAt: null,
  remoteRevision: null,
  localRevision: null,
};

export const VaultProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [accountKey, setAccountKey] = useState<string | null>(null);
  const [isLoadingVault, setIsLoadingVault] = useState(false);
  const [envelope, setEnvelope] = useState<EncryptedVaultEnvelope | null>(null);
  const [vaultPayload, setVaultPayload] = useState<VaultPayload | null>(null);
  const [throttle, setThrottle] = useState<SecurityThrottleRecord | null>(null);

  const [driveOwnerEmail, setDriveOwnerEmail] = useState<string | null>(null);
  const [hasDriveToken, setHasDriveToken] = useState(false);
  const [drivePermissionDenied, setDrivePermissionDenied] = useState(false);
  const [pendingEmailDriveLink, setPendingEmailDriveLink] = useState(false);
  const [diagnostics, setDiagnostics] = useState<SyncDiagnostics>(INITIAL_DIAGNOSTICS);
  const [driveBackups, setDriveBackups] = useState<DriveBackupSnapshot[]>([]);
  const [conflictRemoteEnvelope, setConflictRemoteEnvelope] =
    useState<EncryptedVaultEnvelope | null>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  // Strictly volatile in-memory crypto session (never stored in IndexedDB/localStorage/sessionStorage)
  const cryptoSessionRef = useRef<VaultCryptoSession | null>(null);
  const baseRemoteRevisionRef = useRef<number>(0);
  const lastActivityRef = useRef<number>(Date.now());
  const clipboardControllerRef = useRef<ClipboardAutoClearController | null>(null);
  const currentUserRef = useRef<User | null>(null);
  const clipboardClearSecondsRef = useRef<number>(30);
  const lastActivityRecordedUidRef = useRef<string | null>(null);

  const isVaultActive = Boolean(vaultPayload);
  const inactivityTimeoutMinutes = vaultPayload?.settings?.inactivityTimeoutMinutes ?? 10;
  const lockOnTabHidden = vaultPayload?.settings?.lockOnTabHidden ?? true;
  const clipboardClearSeconds = vaultPayload?.settings?.clipboardClearSeconds ?? 30;

  useEffect(() => {
    clipboardClearSecondsRef.current = clipboardClearSeconds;
  }, [clipboardClearSeconds]);

  useEffect(() => {
    currentUserRef.current = user;
  }, [user]);

  useEffect(() => {
    vaultSyncManager.attachBrowserListeners();
    return () => {
      vaultSyncManager.detachBrowserListeners();
    };
  }, []);

  const notify = useCallback((message: string, tone: ToastNotice['tone'] = 'info') => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const persistLocalVaultAndQueue = useCallback(
    async (params: {
      activeAccountKey: string;
      nextEnvelope: EncryptedVaultEnvelope;
      baseRemoteRevision: number;
    }) => {
      try {
        await saveLocalEncryptedVault({
          accountKey: params.activeAccountKey,
          envelope: params.nextEnvelope,
          baseRemoteRevision: params.baseRemoteRevision,
          baseRemoteEtag: null,
          savedLocallyAt: new Date().toISOString(),
        });
        await enqueuePendingSync({
          queueId: `${params.activeAccountKey}:${params.nextEnvelope.revision}`,
          accountKey: params.activeAccountKey,
          targetRevision: params.nextEnvelope.revision,
          envelopeSha256B64: params.nextEnvelope.envelopeSha256B64,
          createdAt: new Date().toISOString(),
          retryCount: 0,
          lastAttemptAt: null,
          lastErrorCode: null,
        });
        const pendingAfter = await getPendingSyncEntries(params.activeAccountKey);
        vaultSyncManager.markPendingMutation(params.nextEnvelope.revision, pendingAfter.length);
      } catch (err) {
        const isQuota =
          (err instanceof DOMException && err.name === 'QuotaExceededError') ||
          (err instanceof Error && /quota|storage/i.test(err.message));
        const msg = isQuota
          ? 'Browser local storage is full (QuotaExceededError). Your unlocked session is still in memory — go to Backups and export a .zsecure archive immediately, then free disk space.'
          : 'Could not save encrypted vault to browser IndexedDB. Export a .zsecure backup immediately to avoid losing edits.';
        notify(msg, 'danger');
        throw new Error(msg, { cause: err });
      }
    },
    [notify]
  );

  const lockVault = useCallback(() => {
    vaultSyncManager.cancelRetries();
    cryptoSessionRef.current = null;
    setVaultPayload(null);
    clipboardControllerRef.current?.dispose();
  }, []);

  const copySensitiveWithAutoClear = useCallback(
    async (label: string, value: string) => {
      if (!navigator.clipboard) {
        notify('Clipboard access is unavailable in this browser.', 'warning');
        return;
      }
      if (!clipboardControllerRef.current) {
        clipboardControllerRef.current = createClipboardAutoClearController({
          writeText: (text) => navigator.clipboard.writeText(text),
          hasFocus: () => document.hasFocus(),
        });
      }
      const clearSec = clipboardClearSecondsRef.current;
      const result = await clipboardControllerRef.current.copyAndScheduleClear(value, clearSec);
      if (result.scheduled) {
        const id = crypto.randomUUID();
        const expiresAtMs = Date.now() + result.clearSeconds * 1000;
        setToasts((prev) => [
          ...prev.filter((t) => !t.countdownExpiresAtMs).slice(-2),
          {
            id,
            message: `${label} copied · Clipboard auto-clears in`,
            tone: 'info',
            countdownExpiresAtMs: expiresAtMs,
          },
        ]);
        window.setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, result.clearSeconds * 1000 + 250);
      } else {
        notify(`${label} copied to clipboard.`, 'info');
      }
    },
    [notify]
  );

  // Sync helper: enforces dual-layer OCC (Firestore syncMeta + Drive vault.json) via SyncManager
  const executeDriveSync = useCallback(
    async (params: {
      activeAccountKey: string;
      currentEnvelope: EncryptedVaultEnvelope;
      forceOverwrite?: boolean;
    }) => {
      const outcome = await vaultSyncManager.runSync(
        params.activeAccountKey,
        async (): Promise<SyncExecutionOutcome> => {
          const token = getInMemoryDriveToken();
          const pending = await getPendingSyncEntries(params.activeAccountKey);
          if (!token) {
            setHasDriveToken(false);
            const message =
              pending.length > 0
                ? 'Google Drive session expired. Reconnect to sync queued edits.'
                : 'Connect Google Drive to enable encrypted cloud sync.';
            setDiagnostics((prev) => ({
              ...prev,
              health: pending.length > 0 ? 'AUTHENTICATION_EXPIRED' : 'PERMISSION_REQUIRED',
              pendingCount: pending.length,
              localRevision: params.currentEnvelope.revision,
              lastErrorMessage: message,
              lastCheckedAt: new Date().toISOString(),
            }));
            return {
              status: 'permanent_error',
              errorCode: 'NO_TOKEN',
              statusCode: 401,
              message,
              pendingCount: pending.length,
            };
          }

          try {
            const activeUser = currentUserRef.current;

            // Layer 1 OCC: Fast Firestore monotonic version check before touching Google Drive
            if (activeUser && activeUser.emailVerified && !params.forceOverwrite) {
              const remoteMeta = await fetchSyncMeta(activeUser.uid);
              if (remoteMeta && remoteMeta.version > baseRemoteRevisionRef.current) {
                const layoutForConflict = await discoverOrCreateVaultLayout(token).catch(() => null);
                if (layoutForConflict?.vaultFileId) {
                  const remoteBlob = await downloadVaultEnvelope(
                    token,
                    layoutForConflict.vaultFileId
                  ).catch(() => null);
                  if (remoteBlob) {
                    setConflictRemoteEnvelope(remoteBlob.envelope);
                  }
                }
                const message = `A newer encrypted vault revision (v${remoteMeta.version}) was committed from another device or tab. Review before overwriting.`;
                setDiagnostics((prev) => ({
                  ...prev,
                  health: 'SYNC_CONFLICT',
                  pendingCount: pending.length || 1,
                  remoteRevision: remoteMeta.version,
                  localRevision: params.currentEnvelope.revision,
                  lastErrorMessage: message,
                  lastCheckedAt: new Date().toISOString(),
                }));
                return {
                  status: 'conflict',
                  remoteVersion: remoteMeta.version,
                  message,
                };
              }
            }

            const probe = await probeDriveStorageHealth(token);
            if (probe.driveOwnerEmail) {
              setDriveOwnerEmail(probe.driveOwnerEmail);
            }
            const layout: DiscoveredDriveLayout = await discoverOrCreateVaultLayout(token);

            // Layer 2 OCC: Authoritative Google Drive vault.json check + pre-update backup snapshot
            const result = await syncEnvelopeToDrive({
              accessToken: token,
              layout,
              envelope: params.currentEnvelope,
              baseRemoteRevision: baseRemoteRevisionRef.current,
              forceOverwrite: params.forceOverwrite,
            });

            const backups = await listDriveBackups(token, layout.backupsFolderId);
            setDriveBackups(backups);

            if (result.status === 'CONFLICT' && result.remoteEnvelope) {
              setConflictRemoteEnvelope(result.remoteEnvelope);
              const message =
                'A newer encrypted vault exists on Google Drive. Choose how to resolve safely.';
              setDiagnostics((prev) => ({
                ...prev,
                health: 'SYNC_CONFLICT',
                pendingCount: pending.length || 1,
                quota: probe.quota,
                driveOwnerEmail: probe.driveOwnerEmail ?? prev.driveOwnerEmail,
                remoteRevision: result.remoteEnvelope!.revision,
                localRevision: params.currentEnvelope.revision,
                lastErrorMessage: message,
                lastCheckedAt: new Date().toISOString(),
              }));
              return {
                status: 'conflict',
                remoteVersion: result.remoteEnvelope.revision,
                message,
              };
            }

            // Atomically advance monotonic Firestore OCC version pointer
            let confirmedVersion = params.currentEnvelope.revision;
            if (activeUser && activeUser.emailVerified) {
              try {
                const committed = await commitSyncMetaVersion({
                  uid: activeUser.uid,
                  expectedVersion: params.forceOverwrite
                    ? Math.max(baseRemoteRevisionRef.current, params.currentEnvelope.revision)
                    : baseRemoteRevisionRef.current,
                  nextVersion: params.currentEnvelope.revision,
                  forceOverwrite: params.forceOverwrite,
                });
                confirmedVersion = committed.version;
              } catch (metaErr) {
                if (metaErr instanceof SyncVersionConflictError) {
                  const message = metaErr.message;
                  setDiagnostics((prev) => ({
                    ...prev,
                    health: 'SYNC_CONFLICT',
                    pendingCount: pending.length || 1,
                    remoteRevision: metaErr.remoteVersion,
                    localRevision: params.currentEnvelope.revision,
                    lastErrorMessage: message,
                    lastCheckedAt: new Date().toISOString(),
                  }));
                  return {
                    status: 'conflict',
                    remoteVersion: metaErr.remoteVersion,
                    message,
                  };
                }
                // Do not fail a confirmed Drive upload if Firestore metadata is temporarily unreachable
                console.warn('Firestore sync metadata update skipped; Drive upload confirmed.');
              }
            }

            // Confirmed cloud write
            baseRemoteRevisionRef.current = Math.max(
              params.currentEnvelope.revision,
              confirmedVersion
            );
            setConflictRemoteEnvelope(null);
            await clearPendingSyncForAccount(params.activeAccountKey);
            await saveLocalEncryptedVault({
              accountKey: params.activeAccountKey,
              envelope: params.currentEnvelope,
              baseRemoteRevision: baseRemoteRevisionRef.current,
              baseRemoteEtag: null,
              savedLocallyAt: new Date().toISOString(),
            });

            const nextHealth: StorageHealthState =
              probe.health === 'LOW_STORAGE'
                ? 'LOW_STORAGE'
                : probe.health === 'UNKNOWN'
                  ? 'HEALTHY'
                  : probe.health;

            const binding: DriveBindingRecord = {
              accountKey: params.activeAccountKey,
              driveOwnerEmail: probe.driveOwnerEmail ?? driveOwnerEmail,
              rootFolderId: layout.rootFolderId,
              vaultFileId: result.vaultFileId,
              metaFileId: result.metaFileId,
              backupsFolderId: layout.backupsFolderId,
              lastConfirmedSyncAt: result.confirmedAt,
              lastKnownHealth: nextHealth,
            };
            await saveDriveBinding(binding);

            setDiagnostics({
              health: nextHealth,
              lastConfirmedSyncAt: result.confirmedAt,
              pendingCount: 0,
              driveOwnerEmail: binding.driveOwnerEmail,
              quota: probe.quota,
              lastErrorMessage: null,
              lastCheckedAt: new Date().toISOString(),
              remoteRevision: baseRemoteRevisionRef.current,
              localRevision: params.currentEnvelope.revision,
            });

            return {
              status: 'synced',
              version: baseRemoteRevisionRef.current,
              confirmedAt: result.confirmedAt,
              pendingCount: 0,
            };
          } catch (err) {
            const latestPending = await getPendingSyncEntries(params.activeAccountKey);
            if (err instanceof DriveApiError) {
              if (err.healthState === 'AUTHENTICATION_EXPIRED') {
                clearInMemoryDriveToken();
                setHasDriveToken(false);
              }
              setDiagnostics((prev) => ({
                ...prev,
                health: err.healthState,
                pendingCount: latestPending.length,
                localRevision: params.currentEnvelope.revision,
                lastErrorMessage: err.message,
                lastCheckedAt: new Date().toISOString(),
              }));
              if (err.healthState === 'NETWORK_UNAVAILABLE' && err.reason === 'offline') {
                return {
                  status: 'offline',
                  pendingCount: latestPending.length,
                  message: err.message,
                };
              }
              return isRetryableSyncError(err.status, err.healthState)
                ? {
                    status: 'transient_error',
                    errorCode: err.reason ?? undefined,
                    statusCode: err.status,
                    message: err.message,
                    pendingCount: latestPending.length,
                  }
                : {
                    status: 'permanent_error',
                    errorCode: err.reason ?? undefined,
                    statusCode: err.status,
                    message: err.message,
                    pendingCount: latestPending.length,
                  };
            }

            const fallbackMsg = err instanceof Error ? err.message : 'Unexpected sync error';
            setDiagnostics((prev) => ({
              ...prev,
              health: 'SYNC_FAILED',
              pendingCount: latestPending.length,
              localRevision: params.currentEnvelope.revision,
              lastErrorMessage: fallbackMsg,
              lastCheckedAt: new Date().toISOString(),
            }));
            return {
              status: 'transient_error',
              message: fallbackMsg,
              pendingCount: latestPending.length,
            };
          }
        },
        { resetRetries: params.forceOverwrite }
      );
      return outcome;
    },
    [driveOwnerEmail]
  );

  // Hydrate local encrypted vault (and check Drive if token exists) when Firebase user changes
  const hydrateForUser = useCallback(async (fbUser: User) => {
    setIsLoadingVault(true);
    try {
      const adminFlag = await checkIsVerifiedAdmin(fbUser);
      setIsAdmin(adminFlag);

      if (fbUser.emailVerified && lastActivityRecordedUidRef.current !== fbUser.uid) {
        lastActivityRecordedUidRef.current = fbUser.uid;
        void ensureMemberDirectoryRecord(fbUser);
      }

      const memToken = getInMemoryDriveToken();
      const memDriveEmail = getInMemoryDriveOwnerEmail();
      setHasDriveToken(Boolean(memToken));

      const existingLocalList = await findVaultsForFirebaseUid(fbUser.uid);
      const preferredLocal = existingLocalList[0];
      const resolvedDriveEmail =
        memDriveEmail ??
        (preferredLocal
          ? (await getDriveBinding(preferredLocal.accountKey))?.driveOwnerEmail ?? null
          : null);
      setDriveOwnerEmail(resolvedDriveEmail);

      const resolvedKey =
        preferredLocal?.accountKey ?? makeAccountKey(fbUser.uid, resolvedDriveEmail);
      setAccountKey(resolvedKey);

      const throttleRec = await getSecurityThrottle(resolvedKey);
      setThrottle(throttleRec);

      const pending = await getPendingSyncEntries(resolvedKey);
      const binding = await getDriveBinding(resolvedKey);

      if (preferredLocal) {
        setEnvelope(preferredLocal.envelope);
        baseRemoteRevisionRef.current = preferredLocal.baseRemoteRevision;
        const remoteMeta = fbUser.emailVerified ? await fetchSyncMeta(fbUser.uid) : null;
        const effectiveRemoteVer = Math.max(
          preferredLocal.baseRemoteRevision || 0,
          remoteMeta?.version ?? 0
        );
        const hasRemoteAhead =
          remoteMeta !== null && remoteMeta.version > preferredLocal.baseRemoteRevision;

        setDiagnostics({
          health: hasRemoteAhead
            ? 'SYNC_CONFLICT'
            : pending.length > 0
              ? 'SYNC_PENDING'
              : binding?.lastKnownHealth ?? 'UNKNOWN',
          lastConfirmedSyncAt: binding?.lastConfirmedSyncAt ?? null,
          pendingCount: pending.length,
          driveOwnerEmail: resolvedDriveEmail,
          quota: null,
          lastErrorMessage: hasRemoteAhead
            ? `A newer revision (v${remoteMeta.version}) was detected on another device.`
            : null,
          lastCheckedAt: null,
          remoteRevision: effectiveRemoteVer || null,
          localRevision: preferredLocal.envelope.revision,
        });
        vaultSyncManager.setContextState({
          accountKey: resolvedKey,
          localVersion: preferredLocal.envelope.revision,
          remoteVersion: effectiveRemoteVer || null,
          pendingCount: pending.length,
          lastSyncedAt: binding?.lastConfirmedSyncAt ?? null,
          indicator: hasRemoteAhead ? 'conflict' : pending.length > 0 ? 'offline' : 'synced',
        });
      } else {
        setEnvelope(null);
        baseRemoteRevisionRef.current = 0;
        setDiagnostics({
          ...INITIAL_DIAGNOSTICS,
          driveOwnerEmail: resolvedDriveEmail,
          health: memToken ? 'UNKNOWN' : 'PERMISSION_REQUIRED',
        });
        vaultSyncManager.setContextState({
          accountKey: resolvedKey,
          localVersion: 0,
          remoteVersion: null,
          pendingCount: 0,
          lastSyncedAt: null,
          indicator: memToken ? 'synced' : 'offline',
        });
      }

      // If we have an active Drive token, probe Drive for an existing remote vault or quota
      if (memToken) {
        try {
          const probe = await probeDriveStorageHealth(memToken);
          const ownerEmail = probe.driveOwnerEmail ?? resolvedDriveEmail;
          if (ownerEmail) setDriveOwnerEmail(ownerEmail);
          const layout = await discoverOrCreateVaultLayout(memToken);
          const backups = await listDriveBackups(memToken, layout.backupsFolderId);
          setDriveBackups(backups);

          if (layout.vaultFileId) {
            const remote = await downloadVaultEnvelope(memToken, layout.vaultFileId);
            const activeKey = makeAccountKey(fbUser.uid, ownerEmail);
            setAccountKey(activeKey);

            if (!preferredLocal) {
              // First time on this device: pull encrypted envelope from user's Drive
              await saveLocalEncryptedVault({
                accountKey: activeKey,
                envelope: remote.envelope,
                baseRemoteRevision: remote.envelope.revision,
                baseRemoteEtag: remote.etag,
                savedLocallyAt: new Date().toISOString(),
              });
              await saveDriveBinding({
                accountKey: activeKey,
                driveOwnerEmail: ownerEmail,
                rootFolderId: layout.rootFolderId,
                vaultFileId: layout.vaultFileId,
                metaFileId: layout.metaFileId,
                backupsFolderId: layout.backupsFolderId,
                lastConfirmedSyncAt: new Date().toISOString(),
                lastKnownHealth: probe.health === 'LOW_STORAGE' ? 'LOW_STORAGE' : 'HEALTHY',
              });
              setEnvelope(remote.envelope);
              baseRemoteRevisionRef.current = remote.envelope.revision;
              setDiagnostics({
                health: probe.health === 'LOW_STORAGE' ? 'LOW_STORAGE' : 'HEALTHY',
                lastConfirmedSyncAt: new Date().toISOString(),
                pendingCount: 0,
                driveOwnerEmail: ownerEmail,
                quota: probe.quota,
                lastErrorMessage: null,
                lastCheckedAt: new Date().toISOString(),
                remoteRevision: remote.envelope.revision,
                localRevision: remote.envelope.revision,
              });
            } else if (remote.envelope.revision > preferredLocal.envelope.revision && pending.length === 0) {
              // Clean fast-forward from Drive
              await saveLocalEncryptedVault({
                accountKey: preferredLocal.accountKey,
                envelope: remote.envelope,
                baseRemoteRevision: remote.envelope.revision,
                baseRemoteEtag: remote.etag,
                savedLocallyAt: new Date().toISOString(),
              });
              setEnvelope(remote.envelope);
              baseRemoteRevisionRef.current = remote.envelope.revision;
              setDiagnostics((prev) => ({
                ...prev,
                health: probe.health === 'LOW_STORAGE' ? 'LOW_STORAGE' : 'HEALTHY',
                quota: probe.quota,
                driveOwnerEmail: ownerEmail,
                remoteRevision: remote.envelope.revision,
                localRevision: remote.envelope.revision,
                lastConfirmedSyncAt: new Date().toISOString(),
                lastCheckedAt: new Date().toISOString(),
              }));
            } else if (remote.envelope.revision > preferredLocal.baseRemoteRevision && pending.length > 0) {
              setConflictRemoteEnvelope(remote.envelope);
              setDiagnostics((prev) => ({
                ...prev,
                health: 'SYNC_CONFLICT',
                quota: probe.quota,
                driveOwnerEmail: ownerEmail,
                remoteRevision: remote.envelope.revision,
                localRevision: preferredLocal.envelope.revision,
                lastErrorMessage: 'Both local and Google Drive vaults were modified.',
                lastCheckedAt: new Date().toISOString(),
              }));
            } else {
              setDiagnostics((prev) => ({
                ...prev,
                health: pending.length > 0 ? 'SYNC_PENDING' : probe.health,
                quota: probe.quota,
                driveOwnerEmail: ownerEmail,
                remoteRevision: remote.envelope.revision,
                lastCheckedAt: new Date().toISOString(),
              }));
            }
          } else {
            setDiagnostics((prev) => ({
              ...prev,
              health: pending.length > 0 ? 'SYNC_PENDING' : probe.health,
              quota: probe.quota,
              driveOwnerEmail: ownerEmail,
              lastCheckedAt: new Date().toISOString(),
            }));
          }
        } catch (err) {
          if (err instanceof DriveApiError) {
            if (err.healthState === 'AUTHENTICATION_EXPIRED') {
              clearInMemoryDriveToken();
              setHasDriveToken(false);
            }
            setDiagnostics((prev) => ({
              ...prev,
              health: err.healthState,
              lastErrorMessage: err.message,
              lastCheckedAt: new Date().toISOString(),
            }));
          }
        }
      }
    } finally {
      setIsLoadingVault(false);
    }
  }, []);

  useEffect(() => {
    const unsub = subscribeToAuth((fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (fbUser) {
        void hydrateForUser(fbUser);
      } else {
        lockVault();
        setIsAdmin(false);
        setAccountKey(null);
        setEnvelope(null);
        setThrottle(null);
        setDriveOwnerEmail(null);
        setHasDriveToken(false);
        setDriveBackups([]);
        setConflictRemoteEnvelope(null);
        setDiagnostics(INITIAL_DIAGNOSTICS);
      }
    });
    return unsub;
  }, [hydrateForUser, lockVault]);

  // Inactivity auto-lock & optional visibility lock (CRYPTO-006)
  useEffect(() => {
    if (!isVaultActive) return;
    const safeMinutes =
      Number.isFinite(inactivityTimeoutMinutes) && inactivityTimeoutMinutes > 0
        ? inactivityTimeoutMinutes
        : 10;
    const timeoutMs = safeMinutes * 60 * 1000;
    const controller = createInactivityLockController({
      timeoutMs,
      lockOnTabHidden,
      onLock: (reason) => {
        lockVault();
        if (reason === 'inactivity') {
          notify('Vault locked automatically after inactivity.', 'info');
        }
      },
    });
    lastActivityRef.current = Date.now();
    return () => {
      controller.dispose();
    };
  }, [inactivityTimeoutMinutes, isVaultActive, lockOnTabHidden, lockVault, notify]);

  const signInGoogle = useCallback(
    async (
      options?: boolean | { selectAccount?: boolean; loginHint?: string; forceConsent?: boolean }
    ): Promise<boolean> => {
      const normalized =
        typeof options === 'boolean'
          ? { selectAccount: options, loginHint: undefined, forceConsent: false }
          : {
              selectAccount: options?.selectAccount ?? true,
              loginHint: options?.loginHint,
              forceConsent: options?.forceConsent ?? false,
            };
      const res = await signInWithGoogle({
        requestDriveScope: true,
        selectAccount: normalized.selectAccount,
        loginHint: normalized.loginHint,
        forceConsent: normalized.forceConsent,
      });
      if (!res.drivePermissionGranted) {
        setHasDriveToken(false);
        const isDesignatedAdmin = isDesignatedAdminGoogleUser(res.user);
        setDrivePermissionDenied(!isDesignatedAdmin);
        setPendingEmailDriveLink(false);
        if (isDesignatedAdmin) {
          await hydrateForUser(res.user);
          return true;
        }
        return false;
      }
      setDrivePermissionDenied(false);
      setPendingEmailDriveLink(false);
      setHasDriveToken(true);
      if (res.driveOwnerEmail) {
        setDriveOwnerEmail(res.driveOwnerEmail);
      }
      await hydrateForUser(res.user);
      return true;
    },
    [hydrateForUser]
  );

  const grantDrivePermission = useCallback(async (): Promise<boolean> => {
    const activeUser = currentUserRef.current;
    if (
      activeUser &&
      !activeUser.providerData.some((p) => p.providerId === 'google.com')
    ) {
      const linkRes = await linkGoogleDriveForCurrentUser({
        selectAccount: true,
        loginHint: activeUser.email ?? undefined,
      });
      if (!linkRes.granted || !linkRes.user) {
        setHasDriveToken(false);
        setDrivePermissionDenied(true);
        setPendingEmailDriveLink(true);
        return false;
      }
      setDrivePermissionDenied(false);
      setPendingEmailDriveLink(false);
      setHasDriveToken(true);
      if (linkRes.driveOwnerEmail) {
        setDriveOwnerEmail(linkRes.driveOwnerEmail);
      }
      await hydrateForUser(linkRes.user);
      notify('Google Drive permission granted.', 'success');
      return true;
    }

    const res = await signInWithGoogle({
      requestDriveScope: true,
      forceConsent: true,
      selectAccount: false,
      loginHint: activeUser?.email ?? undefined,
    });
    if (!res.drivePermissionGranted) {
      setHasDriveToken(false);
      setDrivePermissionDenied(true);
      return false;
    }
    setDrivePermissionDenied(false);
    setPendingEmailDriveLink(false);
    setHasDriveToken(true);
    if (res.driveOwnerEmail) {
      setDriveOwnerEmail(res.driveOwnerEmail);
    }
    await hydrateForUser(res.user);
    notify('Google Drive permission granted.', 'success');
    return true;
  }, [hydrateForUser, notify]);

  const linkDriveForEmailUser = useCallback(
    async (options?: { selectAccount?: boolean; loginHint?: string }): Promise<EmailDriveLinkResult> => {
      const res = await linkGoogleDriveForCurrentUser(options);
      if (!res.granted || !res.user) {
        setHasDriveToken(false);
        setDrivePermissionDenied(true);
        setPendingEmailDriveLink(true);
        return res;
      }
      setDrivePermissionDenied(false);
      setPendingEmailDriveLink(false);
      setHasDriveToken(true);
      if (res.driveOwnerEmail) {
        setDriveOwnerEmail(res.driveOwnerEmail);
      }
      await hydrateForUser(res.user);
      notify('Google Drive connected and verified.', 'success');
      return res;
    },
    [hydrateForUser, notify]
  );

  const requestEmailLink = useCallback(async (email: string) => {
    await sendPasswordlessEmailLink(email);
  }, []);

  const finishEmailLink = useCallback(async (email?: string): Promise<User> => {
    // Engage the Drive lock BEFORE Firebase emits onAuthStateChanged so AuthCenterpiece never redirects early.
    setHasDriveToken(false);
    setDrivePermissionDenied(true);
    setPendingEmailDriveLink(true);
    try {
      return await completePasswordlessEmailLink(email);
    } catch (err) {
      setDrivePermissionDenied(false);
      setPendingEmailDriveLink(false);
      throw err;
    }
  }, []);

  const signOut = useCallback(async () => {
    lastActivityRecordedUidRef.current = null;
    setDrivePermissionDenied(false);
    setPendingEmailDriveLink(false);
    lockVault();
    await signOutAll();
  }, [lockVault]);

  const connectDrive = useCallback(
    async (selectAccount = true) => {
      if (!user) return false;
      const res = await connectOrSwitchGoogleDrive(selectAccount);
      setDrivePermissionDenied(false);
      setPendingEmailDriveLink(false);
      setHasDriveToken(true);
      if (res.driveOwnerEmail) {
        setDriveOwnerEmail(res.driveOwnerEmail);
      }

      const promotedKey = res.driveOwnerEmail
        ? makeAccountKey(user.uid, res.driveOwnerEmail)
        : accountKey ?? makeAccountKey(user.uid, null);

      const isPromotingLocalVault =
        Boolean(accountKey?.endsWith('::local')) &&
        Boolean(res.driveOwnerEmail) &&
        accountKey !== promotedKey;

      notify(
        `Google Drive connected${res.driveOwnerEmail ? ` (${res.driveOwnerEmail})` : ''}.`,
        'success'
      );

      if (envelope) {
        let activeKey = accountKey ?? promotedKey;
        if (isPromotingLocalVault && accountKey) {
          // Probe Drive before promoting so an existing remote vault is never overwritten
          try {
            const layout = await discoverOrCreateVaultLayout(res.accessToken);
            await promoteLocalVaultAccountKey(accountKey, promotedKey);
            setAccountKey(promotedKey);
            activeKey = promotedKey;

            if (layout.vaultFileId) {
              const remote = await downloadVaultEnvelope(res.accessToken, layout.vaultFileId);
              if (remote.envelope.envelopeSha256B64 !== envelope.envelopeSha256B64) {
                setConflictRemoteEnvelope(remote.envelope);
                setDiagnostics((prev) => ({
                  ...prev,
                  health: 'SYNC_CONFLICT',
                  driveOwnerEmail: res.driveOwnerEmail ?? prev.driveOwnerEmail,
                  remoteRevision: remote.envelope.revision,
                  localRevision: envelope.revision,
                  lastErrorMessage:
                    'Both this device and Google Drive have encrypted vaults. Choose how to resolve safely.',
                  lastCheckedAt: new Date().toISOString(),
                }));
                return true;
              }
            }
          } catch {
            // Fall through to standard sync diagnostics handling below
          }
        } else {
          setAccountKey(activeKey);
        }

        await executeDriveSync({ activeAccountKey: activeKey, currentEnvelope: envelope });
      } else {
        setAccountKey(promotedKey);
        await hydrateForUser(user);
      }
      return true;
    },
    [accountKey, envelope, executeDriveSync, hydrateForUser, notify, user]
  );

  const disconnectDrive = useCallback(async () => {
    clearInMemoryDriveToken();
    setHasDriveToken(false);
    setDiagnostics((prev) => ({
      ...prev,
      health: 'PERMISSION_REQUIRED',
      lastErrorMessage: 'Google Drive disconnected. Your encrypted local vault remains intact.',
    }));
    notify('Google Drive disconnected. Local encrypted vault retained.', 'info');
  }, [notify]);

  const initializeVault = useCallback(
    async (params: {
      secret: string;
      authMode: VaultAuthMode;
      recoverySecretFormatted: string | null;
    }) => {
      if (!user) throw new Error('You must be signed in to create a vault.');
      const vaultId = crypto.randomUUID();
      const emptyPayload = createEmptyVaultPayload(vaultId);
      const { envelope: createdEnvelope, session } = await createEncryptedVault({
        payload: emptyPayload,
        secret: params.secret,
        authMode: params.authMode,
        recoverySecretFormatted: params.recoverySecretFormatted,
      });

      const activeKey = accountKey ?? makeAccountKey(user.uid, driveOwnerEmail);
      setAccountKey(activeKey);

      await persistLocalVaultAndQueue({
        activeAccountKey: activeKey,
        nextEnvelope: createdEnvelope,
        baseRemoteRevision: 0,
      });

      cryptoSessionRef.current = session;
      setEnvelope(createdEnvelope);
      setVaultPayload(emptyPayload);
      lastActivityRef.current = Date.now();

      if (getInMemoryDriveToken()) {
        await executeDriveSync({ activeAccountKey: activeKey, currentEnvelope: createdEnvelope });
      } else {
        setDiagnostics((prev) => ({
          ...prev,
          health: 'SYNC_PENDING',
          pendingCount: 1,
          localRevision: createdEnvelope.revision,
        }));
      }
    },
    [accountKey, driveOwnerEmail, executeDriveSync, persistLocalVaultAndQueue, user]
  );

  const unlockWithSecret = useCallback(
    async (secret: string) => {
      if (!envelope || !accountKey) throw new Error('No local encrypted vault found.');
      const currentThrottle = await getSecurityThrottle(accountKey);
      if (currentThrottle.lockedUntilIso && new Date(currentThrottle.lockedUntilIso) > new Date()) {
        const secs = Math.ceil(
          (new Date(currentThrottle.lockedUntilIso).getTime() - Date.now()) / 1000
        );
        throw new Error(`Too many incorrect attempts. Please wait ${secs}s before trying again.`);
      }

      try {
        const unlocked = await unlockVaultWithPrimarySecret(envelope, secret);
        await resetSecurityThrottle(accountKey);
        setThrottle({ accountKey, failedAttempts: 0, lockedUntilIso: null });
        cryptoSessionRef.current = unlocked.session;
        setVaultPayload(unlocked.payload);
        lastActivityRef.current = Date.now();
      } catch {
        const nextThrottle = await recordFailedUnlockAttempt(accountKey);
        setThrottle(nextThrottle);
        throw new Error('Incorrect PIN or passphrase. Please try again.');
      }
    },
    [accountKey, envelope]
  );

  const unlockWithRecovery = useCallback(
    async (recoverySecret: string, newSecret: string, newAuthMode: VaultAuthMode) => {
      if (!envelope || !accountKey) throw new Error('No local encrypted vault found.');
      const recovered = await unlockVaultWithRecoverySecret(envelope, recoverySecret);
      const rewrapped = await rewrapPrimarySecret({
        envelope: recovered.envelope,
        currentAuth: { type: 'recovery', recoverySecret },
        newSecret,
        newAuthMode,
      });

      await resetSecurityThrottle(accountKey);
      setThrottle({ accountKey, failedAttempts: 0, lockedUntilIso: null });
      await saveLocalEncryptedVault({
        accountKey,
        envelope: rewrapped.envelope,
        baseRemoteRevision: baseRemoteRevisionRef.current,
        baseRemoteEtag: null,
        savedLocallyAt: new Date().toISOString(),
      });
      await enqueuePendingSync({
        queueId: `${accountKey}:${rewrapped.envelope.revision}`,
        accountKey,
        targetRevision: rewrapped.envelope.revision,
        envelopeSha256B64: rewrapped.envelope.envelopeSha256B64,
        createdAt: new Date().toISOString(),
        retryCount: 0,
        lastAttemptAt: null,
        lastErrorCode: null,
      });

      cryptoSessionRef.current = rewrapped.session;
      setEnvelope(rewrapped.envelope);
      setVaultPayload(recovered.payload);
      lastActivityRef.current = Date.now();
      notify('Vault recovered and Master credential updated.', 'success');

      if (getInMemoryDriveToken()) {
        await executeDriveSync({ activeAccountKey: accountKey, currentEnvelope: rewrapped.envelope });
      }
    },
    [accountKey, envelope, executeDriveSync, notify]
  );

  const commitVaultUpdate = useCallback(
    async (updater: (current: VaultPayload) => VaultPayload) => {
      if (!vaultPayload || !envelope || !cryptoSessionRef.current || !accountKey) {
        throw new Error('Vault must be unlocked to save changes.');
      }
      const nextPayload: VaultPayload = {
        ...updater(vaultPayload),
        updatedAt: new Date().toISOString(),
      };
      const nextEnvelope = await updateEncryptedVaultPayload({
        previousEnvelope: envelope,
        updatedPayload: nextPayload,
        mekKey: cryptoSessionRef.current.mekKey,
        macKey: cryptoSessionRef.current.envelopeMacKey,
      });

      // Local-first encrypted commit with QuotaExceededError recovery guard
      await persistLocalVaultAndQueue({
        activeAccountKey: accountKey,
        nextEnvelope,
        baseRemoteRevision: baseRemoteRevisionRef.current,
      });

      setVaultPayload(nextPayload);
      setEnvelope(nextEnvelope);
      setDiagnostics((prev) => ({
        ...prev,
        health: 'SYNC_PENDING',
        pendingCount: prev.pendingCount + 1,
        localRevision: nextEnvelope.revision,
      }));

      if (getInMemoryDriveToken()) {
        await executeDriveSync({ activeAccountKey: accountKey, currentEnvelope: nextEnvelope });
      }
    },
    [accountKey, envelope, executeDriveSync, persistLocalVaultAndQueue, vaultPayload]
  );

  const recordItemAccess = useCallback(
    (itemType: 'account' | 'card' | 'login' | 'note', itemId: string) => {
      setVaultPayload((prev) => {
        if (!prev) return prev;
        const filtered = prev.recentlyAccessed.filter(
          (e) => !(e.itemType === itemType && e.itemId === itemId)
        );
        return {
          ...prev,
          recentlyAccessed: [
            { itemType, itemId, accessedAt: new Date().toISOString() },
            ...filtered,
          ].slice(0, 10),
        };
      });
    },
    []
  );

  const changeCredential = useCallback(
    async (params: {
      currentSecret: string;
      newSecret: string;
      newAuthMode: VaultAuthMode;
      newRecoverySecretFormatted?: string | null;
    }) => {
      if (!envelope || !accountKey) throw new Error('Vault not initialized.');
      const rewrapped = await rewrapPrimarySecret({
        envelope,
        currentAuth: { type: 'primary', secret: params.currentSecret },
        newSecret: params.newSecret,
        newAuthMode: params.newAuthMode,
        newRecoverySecretFormatted: params.newRecoverySecretFormatted,
      });

      await persistLocalVaultAndQueue({
        activeAccountKey: accountKey,
        nextEnvelope: rewrapped.envelope,
        baseRemoteRevision: baseRemoteRevisionRef.current,
      });

      cryptoSessionRef.current = rewrapped.session;
      setEnvelope(rewrapped.envelope);
      if (getInMemoryDriveToken()) {
        await executeDriveSync({ activeAccountKey: accountKey, currentEnvelope: rewrapped.envelope });
      }
    },
    [accountKey, envelope, executeDriveSync, persistLocalVaultAndQueue]
  );

  const rotateVaultMek = useCallback(
    async (params: { currentSecret: string; newRecoverySecretFormatted: string | null }) => {
      if (!envelope || !accountKey) throw new Error('Vault not initialized.');
      const rotated = await rotateMasterEncryptionKey({
        envelope,
        currentSecret: params.currentSecret,
        newRecoverySecretFormatted: params.newRecoverySecretFormatted,
      });

      await persistLocalVaultAndQueue({
        activeAccountKey: accountKey,
        nextEnvelope: rotated.envelope,
        baseRemoteRevision: baseRemoteRevisionRef.current,
      });

      cryptoSessionRef.current = rotated.session;
      setEnvelope(rotated.envelope);
      setVaultPayload(rotated.payload);
      if (getInMemoryDriveToken()) {
        await executeDriveSync({ activeAccountKey: accountKey, currentEnvelope: rotated.envelope });
      }
    },
    [accountKey, envelope, executeDriveSync, persistLocalVaultAndQueue]
  );

  const restoreFromEnvelope = useCallback(
    async (
      importedEnvelope: EncryptedVaultEnvelope,
      cred: { type: 'primary'; secret: string } | { type: 'recovery'; recoverySecret: string },
      mode: 'replace' | 'merge' = 'replace'
    ): Promise<VaultMergeSummary | null> => {
      if (!user) throw new Error('Sign in required to restore a backup.');
      const unlocked =
        cred.type === 'primary'
          ? await unlockVaultWithPrimarySecret(importedEnvelope, cred.secret)
          : await unlockVaultWithRecoverySecret(importedEnvelope, cred.recoverySecret);

      const activeKey = accountKey ?? makeAccountKey(user.uid, driveOwnerEmail);
      setAccountKey(activeKey);
      const nextRev =
        Math.max(importedEnvelope.revision, envelope?.revision ?? 0, baseRemoteRevisionRef.current) +
        1;

      if (mode === 'merge' && vaultPayload && envelope && cryptoSessionRef.current) {
        const { merged, summary } = mergeVaultPayloads(vaultPayload, unlocked.payload);
        const mergedEnvelope = await updateEncryptedVaultPayload({
          previousEnvelope: envelope,
          updatedPayload: merged,
          mekKey: cryptoSessionRef.current.mekKey,
          macKey: cryptoSessionRef.current.envelopeMacKey,
          nextRevision: nextRev,
        });

        await persistLocalVaultAndQueue({
          activeAccountKey: activeKey,
          nextEnvelope: mergedEnvelope,
          baseRemoteRevision: baseRemoteRevisionRef.current,
        });

        setEnvelope(mergedEnvelope);
        setVaultPayload(merged);

        if (getInMemoryDriveToken()) {
          await executeDriveSync({
            activeAccountKey: activeKey,
            currentEnvelope: mergedEnvelope,
            forceOverwrite: true,
          });
        }
        notify(
          `Merged backup cleanly: +${summary.addedAccounts} account(s), +${summary.addedCards} card(s) added.`,
          'success'
        );
        return summary;
      }

      const restoredEnvelope = await updateEncryptedVaultPayload({
        previousEnvelope: unlocked.envelope,
        updatedPayload: { ...unlocked.payload, updatedAt: new Date().toISOString() },
        mekKey: unlocked.session.mekKey,
        macKey: unlocked.session.envelopeMacKey,
        nextRevision: nextRev,
      });

      await persistLocalVaultAndQueue({
        activeAccountKey: activeKey,
        nextEnvelope: restoredEnvelope,
        baseRemoteRevision: baseRemoteRevisionRef.current,
      });

      cryptoSessionRef.current = unlocked.session;
      setEnvelope(restoredEnvelope);
      setVaultPayload(unlocked.payload);

      if (getInMemoryDriveToken()) {
        await executeDriveSync({
          activeAccountKey: activeKey,
          currentEnvelope: restoredEnvelope,
          forceOverwrite: true,
        });
      }
      notify('Encrypted backup verified and restored.', 'success');
      return null;
    },
    [
      accountKey,
      driveOwnerEmail,
      envelope,
      executeDriveSync,
      notify,
      persistLocalVaultAndQueue,
      user,
      vaultPayload,
    ]
  );

  const retrySync = useCallback(
    async (forceOverwrite = false) => {
      if (!accountKey || !envelope) return;
      await executeDriveSync({
        activeAccountKey: accountKey,
        currentEnvelope: envelope,
        forceOverwrite,
      });
    },
    [accountKey, envelope, executeDriveSync]
  );

  const resolveConflict = useCallback(
    async (choice: 'keep_local' | 'keep_remote' | 'merge', mergedPayload?: VaultPayload) => {
      if (!accountKey || !envelope || !conflictRemoteEnvelope) return;
      if (choice === 'keep_local') {
        if (!cryptoSessionRef.current || !vaultPayload) {
          throw new Error('Unlock your vault before resolving conflicts.');
        }
        const bumped = await updateEncryptedVaultPayload({
          previousEnvelope: envelope,
          updatedPayload: { ...vaultPayload, updatedAt: new Date().toISOString() },
          mekKey: cryptoSessionRef.current.mekKey,
          macKey: cryptoSessionRef.current.envelopeMacKey,
          nextRevision: Math.max(envelope.revision, conflictRemoteEnvelope.revision) + 1,
        });
        setEnvelope(bumped);
        await saveLocalEncryptedVault({
          accountKey,
          envelope: bumped,
          baseRemoteRevision: conflictRemoteEnvelope.revision,
          baseRemoteEtag: null,
          savedLocallyAt: new Date().toISOString(),
        });
        await executeDriveSync({
          activeAccountKey: accountKey,
          currentEnvelope: bumped,
          forceOverwrite: true,
        });
        notify('Conflict resolved: kept local version (remote archived to Drive backups).', 'success');
      } else if (choice === 'keep_remote') {
        await clearPendingSyncForAccount(accountKey);
        await saveLocalEncryptedVault({
          accountKey,
          envelope: conflictRemoteEnvelope,
          baseRemoteRevision: conflictRemoteEnvelope.revision,
          baseRemoteEtag: null,
          savedLocallyAt: new Date().toISOString(),
        });
        baseRemoteRevisionRef.current = conflictRemoteEnvelope.revision;
        setEnvelope(conflictRemoteEnvelope);
        setConflictRemoteEnvelope(null);
        vaultSyncManager.clearConflict(conflictRemoteEnvelope.revision);
        lockVault();
        notify('Loaded Google Drive version. Please unlock with your PIN/passphrase.', 'info');
      } else if (choice === 'merge' && mergedPayload && cryptoSessionRef.current) {
        const bumped = await updateEncryptedVaultPayload({
          previousEnvelope: envelope,
          updatedPayload: { ...mergedPayload, updatedAt: new Date().toISOString() },
          mekKey: cryptoSessionRef.current.mekKey,
          macKey: cryptoSessionRef.current.envelopeMacKey,
          nextRevision: Math.max(envelope.revision, conflictRemoteEnvelope.revision) + 1,
        });
        setVaultPayload(mergedPayload);
        setEnvelope(bumped);
        await saveLocalEncryptedVault({
          accountKey,
          envelope: bumped,
          baseRemoteRevision: conflictRemoteEnvelope.revision,
          baseRemoteEtag: null,
          savedLocallyAt: new Date().toISOString(),
        });
        await executeDriveSync({
          activeAccountKey: accountKey,
          currentEnvelope: bumped,
          forceOverwrite: true,
        });
        notify('Conflict resolved with merged records (previous remote archived to backups).', 'success');
      }
    },
    [accountKey, conflictRemoteEnvelope, envelope, executeDriveSync, lockVault, notify, vaultPayload]
  );

  const refreshDriveHealth = useCallback(async () => {
    const token = getInMemoryDriveToken();
    if (!token) {
      setDiagnostics((prev) => ({
        ...prev,
        health: prev.pendingCount > 0 ? 'AUTHENTICATION_EXPIRED' : 'PERMISSION_REQUIRED',
        lastCheckedAt: new Date().toISOString(),
      }));
      return;
    }
    const probe = await probeDriveStorageHealth(token);
    if (probe.driveOwnerEmail) setDriveOwnerEmail(probe.driveOwnerEmail);
    setDiagnostics((prev) => ({
      ...prev,
      health: prev.pendingCount > 0 && probe.health === 'HEALTHY' ? 'SYNC_PENDING' : probe.health,
      quota: probe.quota,
      driveOwnerEmail: probe.driveOwnerEmail ?? prev.driveOwnerEmail,
      lastCheckedAt: new Date().toISOString(),
    }));
  }, []);

  const wipeLocalCache = useCallback(async () => {
    if (!accountKey) return;
    lockVault();
    await deleteLocalVaultCache(accountKey);
    setEnvelope(null);
    setConflictRemoteEnvelope(null);
    setDiagnostics(INITIAL_DIAGNOSTICS);
    notify('Local encrypted browser cache cleared.', 'info');
  }, [accountKey, lockVault, notify]);

  const deleteRemoteVault = useCallback(async () => {
    const token = getInMemoryDriveToken();
    if (!token || !accountKey) {
      throw new Error('Reconnect Google Drive before deleting remote vault files.');
    }
    const binding = await getDriveBinding(accountKey);
    const layout = await discoverOrCreateVaultLayout(token);
    await deleteRemoteVaultFolder(token, binding?.rootFolderId ?? layout.rootFolderId);
    setDriveBackups([]);
    baseRemoteRevisionRef.current = 0;
    notify('Remote z-secure folder deleted from Google Drive.', 'info');
  }, [accountKey, notify]);

  const hasVault = Boolean(envelope);
  const isUnlocked = Boolean(vaultPayload && cryptoSessionRef.current);
  const hasSeparateGisDriveAuth = hasSeparateGisClientId();

  const contextValue = useMemo<VaultContextValue>(
    () => ({
      authReady,
      user,
      isAdmin,
      accountKey,
      hasVault,
      isLoadingVault,
      isUnlocked,
      envelope,
      vaultPayload,
      throttle,
      driveOwnerEmail,
      hasDriveToken,
      drivePermissionDenied,
      pendingEmailDriveLink,
      hasSeparateGisDriveAuth,
      diagnostics,
      driveBackups,
      conflictRemoteEnvelope,
      toasts,
      notify,
      dismissToast,
      copySensitiveWithAutoClear,
      signInGoogle,
      grantDrivePermission,
      linkDriveForEmailUser,
      requestEmailLink,
      finishEmailLink,
      signOut,
      connectDrive,
      disconnectDrive,
      initializeVault,
      unlockWithSecret,
      unlockWithRecovery,
      lockVault,
      commitVaultUpdate,
      recordItemAccess,
      changeCredential,
      rotateVaultMek,
      restoreFromEnvelope,
      retrySync,
      resolveConflict,
      refreshDriveHealth,
      wipeLocalCache,
      deleteRemoteVault,
    }),
    [
      accountKey,
      authReady,
      changeCredential,
      commitVaultUpdate,
      conflictRemoteEnvelope,
      connectDrive,
      copySensitiveWithAutoClear,
      deleteRemoteVault,
      diagnostics,
      disconnectDrive,
      dismissToast,
      driveBackups,
      driveOwnerEmail,
      drivePermissionDenied,
      envelope,
      finishEmailLink,
      grantDrivePermission,
      hasDriveToken,
      hasSeparateGisDriveAuth,
      hasVault,
      initializeVault,
      isAdmin,
      isLoadingVault,
      isUnlocked,
      linkDriveForEmailUser,
      lockVault,
      notify,
      pendingEmailDriveLink,
      recordItemAccess,
      refreshDriveHealth,
      requestEmailLink,
      resolveConflict,
      restoreFromEnvelope,
      retrySync,
      rotateVaultMek,
      signInGoogle,
      signOut,
      throttle,
      toasts,
      unlockWithRecovery,
      unlockWithSecret,
      user,
      vaultPayload,
      wipeLocalCache,
    ]
  );

  return <VaultContext.Provider value={contextValue}>{children}</VaultContext.Provider>;
};

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) {
    throw new Error('useVault must be used within a VaultProvider');
  }
  return ctx;
}
