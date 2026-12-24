/**
 * Least-privilege Google Drive OAuth & API URL confinement helpers.
 * Zero external imports so both browser services and unit tests can validate invariants directly.
 */

export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

const ALLOWED_DRIVE_SCOPES = new Set<string>([DRIVE_FILE_SCOPE]);
const ALLOWED_IDENTITY_SCOPES = new Set<string>([
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
]);

const ALLOWED_DRIVE_API_ORIGIN = 'https://www.googleapis.com';
const ALLOWED_DRIVE_API_PREFIXES = ['/drive/v3/', '/upload/drive/v3/'] as const;

export function getEnforcedDriveScope(): string {
  if (!ALLOWED_DRIVE_SCOPES.has(DRIVE_FILE_SCOPE)) {
    throw new Error('Configured Google Drive OAuth scope violates least-privilege allowlist.');
  }
  return DRIVE_FILE_SCOPE;
}

/**
 * Returns true only when the space-delimited OAuth scope string contains the exact
 * `https://www.googleapis.com/auth/drive.file` token (prevents substring spoofing).
 */
export function hasGrantedDriveFileScope(scopeString: string | undefined | null): boolean {
  if (typeof scopeString !== 'string' || !scopeString.trim()) {
    return false;
  }
  const tokens = scopeString.trim().split(/\s+/);
  return tokens.includes(DRIVE_FILE_SCOPE);
}

/**
 * Validates that a space-delimited OAuth scope string returned by Google grants
 * `drive.file` and contains zero broader Drive scopes (such as `drive`, `drive.readonly`,
 * `drive.metadata`, or `drive.scripts`).
 */
export function assertLeastPrivilegeDriveScope(grantedScope: string | undefined): void {
  if (typeof grantedScope !== 'string' || !grantedScope.trim()) {
    throw new Error(
      'Google OAuth response did not confirm granted Drive scope. Refusing token to enforce least-privilege access.'
    );
  }

  const tokens = grantedScope
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  let hasDriveFile = false;
  for (const scope of tokens) {
    if (ALLOWED_DRIVE_SCOPES.has(scope)) {
      hasDriveFile = true;
      continue;
    }
    if (ALLOWED_IDENTITY_SCOPES.has(scope)) {
      continue;
    }
    throw new Error(
      `Rejected unexpected Google OAuth scope "${scope}". z-secure only permits least-privilege drive.file access.`
    );
  }

  if (!hasDriveFile) {
    throw new Error(
      'Google Drive authorization did not grant the required drive.file scope. Please grant file-level permission to sync your vault.'
    );
  }
}

/**
 * Ensures an in-memory Google Drive OAuth Bearer token is ONLY ever attached to
 * HTTPS Google Drive API v3 endpoints under https://www.googleapis.com.
 */
export function assertGoogleDriveApiUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Blocked invalid Google Drive API URL.');
  }

  if (parsed.protocol !== 'https:' || parsed.origin !== ALLOWED_DRIVE_API_ORIGIN) {
    throw new Error(
      `Blocked Google Drive bearer token transmission to disallowed origin "${parsed.origin}".`
    );
  }

  const allowedPath = ALLOWED_DRIVE_API_PREFIXES.some((prefix) =>
    parsed.pathname.startsWith(prefix)
  );
  if (!allowedPath) {
    throw new Error(
      `Blocked Google Drive bearer token transmission to disallowed path "${parsed.pathname}".`
    );
  }

  return parsed;
}
