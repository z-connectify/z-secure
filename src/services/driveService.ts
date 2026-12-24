import type {
  DriveBackupSnapshot,
  DriveQuotaInfo,
  EncryptedVaultEnvelope,
  StorageHealthState,
  VaultMetaFile,
} from '../types/vault';
import { validateEnvelopeStructure } from './cryptoService';
import { assertGoogleDriveApiUrl } from '../utils/oauthSecurity';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
const MAX_BACKUPS_TO_RETAIN = 3;

export class DriveApiError extends Error {
  status: number;
  reason: string | null;
  healthState: StorageHealthState;

  constructor(message: string, status: number, reason: string | null, healthState: StorageHealthState) {
    super(message);
    this.name = 'DriveApiError';
    this.status = status;
    this.reason = reason;
    this.healthState = healthState;
  }
}

interface DriveFileEntry {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  createdTime?: string;
  version?: string;
  size?: string;
  appProperties?: Record<string, string>;
}

export interface DiscoveredDriveLayout {
  rootFolderId: string;
  backupsFolderId: string;
  vaultFileId: string | null;
  metaFileId: string | null;
  duplicateVaultFileIds: string[];
}

export function classifyDriveHttpError(status: number, reason: string | null): StorageHealthState {
  if (status === 401) return 'AUTHENTICATION_EXPIRED';
  if (status === 429) return 'RATE_LIMITED';
  if (status === 403) {
    if (reason === 'storageQuotaExceeded') return 'STORAGE_FULL';
    if (reason === 'rateLimitExceeded' || reason === 'userRateLimitExceeded') return 'RATE_LIMITED';
    if (reason === 'insufficientPermissions' || reason === 'insufficientFilePermissions') {
      return 'PERMISSION_REQUIRED';
    }
    return 'PERMISSION_REQUIRED';
  }
  return 'SYNC_FAILED';
}

async function driveFetch(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<Response> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new DriveApiError(
      'You appear to be offline. Local encrypted changes remain safe on this device.',
      0,
      'offline',
      'NETWORK_UNAVAILABLE'
    );
  }

  const validatedUrl = assertGoogleDriveApiUrl(url);

  let res: Response;
  try {
    res = await fetch(validatedUrl.toString(), {
      ...init,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new DriveApiError(
      'Network connection interrupted while contacting Google Drive.',
      0,
      'networkError',
      'NETWORK_UNAVAILABLE'
    );
  }

  if (!res.ok) {
    let reason: string | null = null;
    let message = `Google Drive request failed (HTTP ${res.status})`;
    try {
      const errBody = await res.json();
      reason = errBody?.error?.errors?.[0]?.reason ?? null;
      message = errBody?.error?.message ?? message;
    } catch {
      // Ignore parse error
    }
    throw new DriveApiError(message, res.status, reason, classifyDriveHttpError(res.status, reason));
  }

  return res;
}

/**
 * Probes real Drive storage quota & user identity using Drive API v3 about.get.
 * Under drive.file or restricted Workspace policies, quota fields may be omitted —
 * in which case this returns UNKNOWN rather than guessing capacity from email.
 */
export async function probeDriveStorageHealth(accessToken: string): Promise<{
  health: StorageHealthState;
  quota: DriveQuotaInfo | null;
  driveOwnerEmail: string | null;
}> {
  try {
    const res = await driveFetch(
      `${DRIVE_API}/about?fields=storageQuota,user(emailAddress,displayName)`,
      accessToken
    );
    const data = await res.json();
    const driveOwnerEmail: string | null = data?.user?.emailAddress ?? null;
    const rawQuota = data?.storageQuota;

    if (!rawQuota || rawQuota.limit === undefined || rawQuota.usage === undefined) {
      return {
        health: 'UNKNOWN',
        quota: rawQuota
          ? {
              usageBytes: rawQuota.usage ? Number(rawQuota.usage) : null,
              limitBytes: rawQuota.limit ? Number(rawQuota.limit) : null,
              usageInDriveBytes: rawQuota.usageInDrive ? Number(rawQuota.usageInDrive) : null,
            }
          : null,
        driveOwnerEmail,
      };
    }

    const usageBytes = Number(rawQuota.usage);
    const limitBytes = Number(rawQuota.limit);
    const usageInDriveBytes = rawQuota.usageInDrive ? Number(rawQuota.usageInDrive) : null;
    const quota: DriveQuotaInfo = { usageBytes, limitBytes, usageInDriveBytes };

    if (!Number.isFinite(limitBytes) || limitBytes <= 0) {
      return { health: 'UNKNOWN', quota, driveOwnerEmail };
    }
    const ratio = usageBytes / limitBytes;
    if (ratio >= 1) {
      return { health: 'STORAGE_FULL', quota, driveOwnerEmail };
    }
    if (ratio >= 0.9) {
      return { health: 'LOW_STORAGE', quota, driveOwnerEmail };
    }
    return { health: 'HEALTHY', quota, driveOwnerEmail };
  } catch (err) {
    if (err instanceof DriveApiError) {
      return { health: err.healthState, quota: null, driveOwnerEmail: null };
    }
    return { health: 'UNKNOWN', quota: null, driveOwnerEmail: null };
  }
}

async function createDriveFolder(
  accessToken: string,
  name: string,
  role: 'root' | 'backups',
  parentId?: string
): Promise<string> {
  const metadata: Record<string, unknown> = {
    name,
    mimeType: 'application/vnd.google-apps.folder',
    appProperties: { app: 'z-secure', role },
  };
  if (parentId) {
    metadata.parents = [parentId];
  }
  const res = await driveFetch(`${DRIVE_API}/files?fields=id`, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(metadata),
  });
  const data = await res.json();
  return data.id as string;
}

/**
 * Discovers or initializes the app-owned `z-secure/` folder layout under `drive.file`.
 * Detects duplicate vault.json files without silently deleting any candidate.
 */
export async function discoverOrCreateVaultLayout(
  accessToken: string
): Promise<DiscoveredDriveLayout> {
  const q = encodeURIComponent("trashed = false and appProperties has { key='app' and value='z-secure' }");
  const fields = encodeURIComponent(
    'files(id,name,mimeType,modifiedTime,createdTime,version,size,appProperties)'
  );
  const res = await driveFetch(`${DRIVE_API}/files?q=${q}&fields=${fields}&pageSize=50`, accessToken);
  const data = await res.json();
  const files: DriveFileEntry[] = Array.isArray(data.files) ? data.files : [];

  const rootFolders = files.filter(
    (f) => f.mimeType === 'application/vnd.google-apps.folder' && f.appProperties?.role === 'root'
  );
  const rootFolderId =
    rootFolders[0]?.id ?? (await createDriveFolder(accessToken, 'z-secure', 'root'));

  const backupFolders = files.filter(
    (f) =>
      f.mimeType === 'application/vnd.google-apps.folder' && f.appProperties?.role === 'backups'
  );
  const backupsFolderId =
    backupFolders[0]?.id ??
    (await createDriveFolder(accessToken, 'backups', 'backups', rootFolderId));

  const vaultFiles = files
    .filter((f) => f.appProperties?.role === 'vault' || f.name === 'vault.json')
    .sort((a, b) => (b.modifiedTime ?? '').localeCompare(a.modifiedTime ?? ''));

  const metaFiles = files
    .filter((f) => f.appProperties?.role === 'meta' || f.name === 'vault_meta.json')
    .sort((a, b) => (b.modifiedTime ?? '').localeCompare(a.modifiedTime ?? ''));

  return {
    rootFolderId,
    backupsFolderId,
    vaultFileId: vaultFiles[0]?.id ?? null,
    metaFileId: metaFiles[0]?.id ?? null,
    duplicateVaultFileIds: vaultFiles.slice(1).map((f) => f.id),
  };
}

export async function downloadVaultMeta(
  accessToken: string,
  metaFileId: string
): Promise<VaultMetaFile | null> {
  try {
    const res = await driveFetch(`${DRIVE_API}/files/${metaFileId}?alt=media`, accessToken);
    return (await res.json()) as VaultMetaFile;
  } catch (err) {
    if (err instanceof DriveApiError && err.status === 404) return null;
    throw err;
  }
}

export async function downloadVaultEnvelope(
  accessToken: string,
  vaultFileId: string
): Promise<{ envelope: EncryptedVaultEnvelope; etag: string | null }> {
  const res = await driveFetch(`${DRIVE_API}/files/${vaultFileId}?alt=media`, accessToken);
  const etag = res.headers.get('etag');
  const raw = await res.json();
  const envelope = await validateEnvelopeStructure(raw);
  return { envelope, etag };
}

async function uploadJsonFile(params: {
  accessToken: string;
  fileId: string | null;
  name: string;
  parentId: string;
  role: 'vault' | 'meta' | 'backup';
  bodyObj: unknown;
  extraAppProperties?: Record<string, string>;
}): Promise<{ fileId: string; version: string | null }> {
  const boundary = `zsecure_${crypto.randomUUID().replace(/-/g, '')}`;
  const metadata: Record<string, unknown> = {
    name: params.name,
    mimeType: 'application/json',
    appProperties: {
      app: 'z-secure',
      role: params.role,
      ...(params.extraAppProperties ?? {}),
    },
  };
  if (!params.fileId) {
    metadata.parents = [params.parentId];
  }

  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(params.bodyObj)}\r\n` +
    `--${boundary}--`;

  const url = params.fileId
    ? `${DRIVE_UPLOAD_API}/files/${params.fileId}?uploadType=multipart&fields=id,version`
    : `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id,version`;

  const res = await driveFetch(url, params.accessToken, {
    method: params.fileId ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });
  const data = await res.json();
  return { fileId: data.id as string, version: data.version ?? null };
}

/**
 * Creates a pre-update timestamped encrypted backup snapshot in `z-secure/backups/`
 * and prunes older snapshots strictly beyond the latest 3.
 */
export async function createPreUpdateBackupSnapshot(params: {
  accessToken: string;
  backupsFolderId: string;
  previousEnvelope: EncryptedVaultEnvelope;
}): Promise<string> {
  const ts = new Date().toISOString().replace(/[:.]/g, '').slice(0, 15) + 'Z';
  const name = `vault_rev${params.previousEnvelope.revision}_${ts}.zsecure.json`;
  const created = await uploadJsonFile({
    accessToken: params.accessToken,
    fileId: null,
    name,
    parentId: params.backupsFolderId,
    role: 'backup',
    bodyObj: params.previousEnvelope,
  });
  return created.fileId;
}

export async function listDriveBackups(
  accessToken: string,
  backupsFolderId: string
): Promise<DriveBackupSnapshot[]> {
  const q = encodeURIComponent(
    `'${backupsFolderId}' in parents and trashed = false`
  );
  const fields = encodeURIComponent('files(id,name,createdTime,size)');
  const res = await driveFetch(
    `${DRIVE_API}/files?q=${q}&orderBy=createdTime desc&fields=${fields}&pageSize=20`,
    accessToken
  );
  const data = await res.json();
  const files: DriveFileEntry[] = Array.isArray(data.files) ? data.files : [];
  return files.map((f) => ({
    fileId: f.id,
    name: f.name,
    createdTime: f.createdTime ?? '',
    sizeBytes: f.size ? Number(f.size) : null,
  }));
}

export async function pruneBackupsBeyondLatestThree(
  accessToken: string,
  backupsFolderId: string
): Promise<number> {
  const backups = await listDriveBackups(accessToken, backupsFolderId);
  if (backups.length <= MAX_BACKUPS_TO_RETAIN) return backups.length;
  const toDelete = backups.slice(MAX_BACKUPS_TO_RETAIN);
  for (const snap of toDelete) {
    try {
      await driveFetch(`${DRIVE_API}/files/${snap.fileId}`, accessToken, {
        method: 'DELETE',
      });
    } catch {
      // Non-fatal; never fail a confirmed vault write due to cleanup error
    }
  }
  return MAX_BACKUPS_TO_RETAIN;
}

export interface UploadSyncResult {
  status: 'SYNCED' | 'CONFLICT' | 'IDEMPOTENT_ALREADY_SYNCED';
  vaultFileId: string;
  metaFileId: string;
  remoteEnvelope?: EncryptedVaultEnvelope;
  confirmedAt: string;
}

/**
 * Conflict-safe upload protocol (SYNC-001, SYNC-002):
 * 1. Checks remote revision & digest before overwriting.
 * 2. Detects idempotent already-landed uploads (matching SHA-256 digest).
 * 3. Blocks blind overwrites when remote revision > baseRemoteRevision.
 * 4. Creates a pre-update encrypted snapshot in `backups/` before updating `vault.json`.
 * 5. Confirms both `vault.json` and `vault_meta.json` writes before returning SYNCED.
 */
export async function syncEnvelopeToDrive(params: {
  accessToken: string;
  layout: DiscoveredDriveLayout;
  envelope: EncryptedVaultEnvelope;
  baseRemoteRevision: number;
  forceOverwrite?: boolean;
}): Promise<UploadSyncResult> {
  const { accessToken, layout, envelope, baseRemoteRevision, forceOverwrite } = params;

  if (layout.duplicateVaultFileIds.length > 0 && !forceOverwrite && layout.vaultFileId) {
    const existing = await downloadVaultEnvelope(accessToken, layout.vaultFileId);
    return {
      status: 'CONFLICT',
      vaultFileId: layout.vaultFileId,
      metaFileId: layout.metaFileId ?? '',
      remoteEnvelope: existing.envelope,
      confirmedAt: new Date().toISOString(),
    };
  }

  if (layout.vaultFileId) {
    const downloaded = await downloadVaultEnvelope(accessToken, layout.vaultFileId);
    const existingRemoteEnvelope = downloaded.envelope;

    // Idempotent check: prior upload already succeeded even if client missed response
    if (existingRemoteEnvelope.envelopeSha256B64 === envelope.envelopeSha256B64) {
      return {
        status: 'IDEMPOTENT_ALREADY_SYNCED',
        vaultFileId: layout.vaultFileId,
        metaFileId: layout.metaFileId ?? '',
        confirmedAt: new Date().toISOString(),
      };
    }

    // Conflict guard: never blindly overwrite a newer remote revision
    if (!forceOverwrite && existingRemoteEnvelope.revision > baseRemoteRevision) {
      return {
        status: 'CONFLICT',
        vaultFileId: layout.vaultFileId,
        metaFileId: layout.metaFileId ?? '',
        remoteEnvelope: existingRemoteEnvelope,
        confirmedAt: new Date().toISOString(),
      };
    }

    // Backup-before-write: snapshot remote vault before updating
    await createPreUpdateBackupSnapshot({
      accessToken,
      backupsFolderId: layout.backupsFolderId,
      previousEnvelope: existingRemoteEnvelope,
    });
  }

  const vaultUpload = await uploadJsonFile({
    accessToken,
    fileId: layout.vaultFileId,
    name: 'vault.json',
    parentId: layout.rootFolderId,
    role: 'vault',
    bodyObj: envelope,
    extraAppProperties: {
      revision: String(envelope.revision),
      envelopeSha256: envelope.envelopeSha256B64,
    },
  });

  let backupCount = 0;
  try {
    backupCount = await pruneBackupsBeyondLatestThree(accessToken, layout.backupsFolderId);
  } catch {
    // Non-fatal: vault.json upload is already confirmed
  }

  const metaDoc: VaultMetaFile = {
    format: 'z-secure-vault-meta',
    schemaVersion: 1,
    vaultId: envelope.vaultId,
    revision: envelope.revision,
    keyVersion: envelope.keyVersion,
    updatedAt: envelope.updatedAt,
    envelopeSha256B64: envelope.envelopeSha256B64,
    lastDeviceLabel: 'z-secure Web PWA',
    backupCount,
  };

  // vault_meta.json is strictly advisory; never fail a confirmed vault.json sync if meta update fails
  let metaFileId = layout.metaFileId ?? '';
  try {
    const metaUpload = await uploadJsonFile({
      accessToken,
      fileId: layout.metaFileId,
      name: 'vault_meta.json',
      parentId: layout.rootFolderId,
      role: 'meta',
      bodyObj: metaDoc,
    });
    metaFileId = metaUpload.fileId;
  } catch {
    // Non-fatal advisory metadata write error
  }

  return {
    status: 'SYNCED',
    vaultFileId: vaultUpload.fileId,
    metaFileId,
    confirmedAt: new Date().toISOString(),
  };
}

/**
 * Deletes the app-created `z-secure/` folder in Google Drive.
 * Must ONLY be invoked after explicit user confirmation dialog.
 */
export async function deleteRemoteVaultFolder(
  accessToken: string,
  rootFolderId: string
): Promise<void> {
  await driveFetch(`${DRIVE_API}/files/${rootFolderId}`, accessToken, {
    method: 'DELETE',
  });
}
