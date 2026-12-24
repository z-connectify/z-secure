import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  classifyDriveHttpError,
  discoverOrCreateVaultLayout,
  downloadVaultEnvelope,
  DriveApiError,
  probeDriveStorageHealth,
  syncEnvelopeToDrive,
  type DiscoveredDriveLayout,
} from './driveService';
import { createEncryptedVault, updateEncryptedVaultPayload } from './cryptoService';
import { createEmptyVaultPayload } from '../types/vault';

const TEST_ITERATIONS = 100_000;

function jsonResponse(body: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...(headers ?? {}) },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('z-secure Google Drive Sync & Storage Health Engine (AT-DRIVE-01..03, AT-SYNC-01..04, AT-STOR-01)', () => {
  it('AT-STOR-01: classifies Drive HTTP errors accurately across all failure states', () => {
    expect(classifyDriveHttpError(401, 'authError')).toBe('AUTHENTICATION_EXPIRED');
    expect(classifyDriveHttpError(403, 'storageQuotaExceeded')).toBe('STORAGE_FULL');
    expect(classifyDriveHttpError(403, 'rateLimitExceeded')).toBe('RATE_LIMITED');
    expect(classifyDriveHttpError(403, 'userRateLimitExceeded')).toBe('RATE_LIMITED');
    expect(classifyDriveHttpError(403, 'insufficientPermissions')).toBe('PERMISSION_REQUIRED');
    expect(classifyDriveHttpError(429, null)).toBe('RATE_LIMITED');
    expect(classifyDriveHttpError(500, 'backendError')).toBe('SYNC_FAILED');
  });

  it('AT-STOR-01: probes Drive quota accurately (HEALTHY, LOW_STORAGE, STORAGE_FULL, UNKNOWN without guessing)', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse({
          user: { emailAddress: 'alice@gmail.com' },
          storageQuota: { usage: '5000000000', limit: '15000000000', usageInDrive: '1000000' },
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          user: { emailAddress: 'alice@gmail.com' },
          storageQuota: { usage: '14000000000', limit: '15000000000' },
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          user: { emailAddress: 'alice@gmail.com' },
          storageQuota: { usage: '15000000000', limit: '15000000000' },
        })
      )
      .mockResolvedValueOnce(
        // Omitted storageQuota under restricted policy -> MUST report UNKNOWN (never guess 15 GB)
        jsonResponse({
          user: { emailAddress: 'corp@company.com' },
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({ error: { message: 'Invalid Credentials', errors: [{ reason: 'authError' }] } }, 401)
      );

    const healthy = await probeDriveStorageHealth('tok');
    expect(healthy.health).toBe('HEALTHY');
    expect(healthy.driveOwnerEmail).toBe('alice@gmail.com');

    const low = await probeDriveStorageHealth('tok');
    expect(low.health).toBe('LOW_STORAGE');

    const full = await probeDriveStorageHealth('tok');
    expect(full.health).toBe('STORAGE_FULL');

    const unknown = await probeDriveStorageHealth('tok');
    expect(unknown.health).toBe('UNKNOWN');
    expect(unknown.quota).toBeNull();
    expect(unknown.driveOwnerEmail).toBe('corp@company.com');

    const expired = await probeDriveStorageHealth('tok');
    expect(expired.health).toBe('AUTHENTICATION_EXPIRED');
  });

  it('AT-DRIVE-02: discovers layout and flags duplicate vault.json candidates without deleting them', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        files: [
          {
            id: 'root-1',
            name: 'z-secure',
            mimeType: 'application/vnd.google-apps.folder',
            appProperties: { app: 'z-secure', role: 'root' },
          },
          {
            id: 'bak-1',
            name: 'backups',
            mimeType: 'application/vnd.google-apps.folder',
            appProperties: { app: 'z-secure', role: 'backups' },
          },
          {
            id: 'vault-new',
            name: 'vault.json',
            mimeType: 'application/json',
            modifiedTime: '2026-06-02T10:00:00.000Z',
            appProperties: { app: 'z-secure', role: 'vault' },
          },
          {
            id: 'vault-dup',
            name: 'vault.json',
            mimeType: 'application/json',
            modifiedTime: '2026-06-01T10:00:00.000Z',
            appProperties: { app: 'z-secure', role: 'vault' },
          },
        ],
      })
    );

    const layout = await discoverOrCreateVaultLayout('tok');
    expect(layout.rootFolderId).toBe('root-1');
    expect(layout.backupsFolderId).toBe('bak-1');
    expect(layout.vaultFileId).toBe('vault-new');
    expect(layout.duplicateVaultFileIds).toEqual(['vault-dup']);
    // Strictly 1 GET call — zero DELETE calls
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('AT-DRIVE-01 & AT-SYNC-03: uploads vault.json with appProperties metadata and handles idempotent retry cleanly', async () => {
    const payload = createEmptyVaultPayload(crypto.randomUUID());
    const { envelope } = await createEncryptedVault({
      payload,
      secret: '112233',
      authMode: 'pin6',
      recoverySecretFormatted: null,
      iterations: TEST_ITERATIONS,
    });

    const layout: DiscoveredDriveLayout = {
      rootFolderId: 'root-1',
      backupsFolderId: 'bak-1',
      vaultFileId: null,
      metaFileId: null,
      duplicateVaultFileIds: [],
    };

    const uploadBodies: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const urlStr = String(url);
      if (urlStr.includes('/upload/drive/v3/files') && init?.method === 'POST') {
        uploadBodies.push(String(init.body ?? ''));
        return jsonResponse({ id: uploadBodies.length === 1 ? 'vault-file-1' : 'meta-file-1', version: '1' });
      }
      if (urlStr.includes('/drive/v3/files?q=')) {
        return jsonResponse({ files: [] });
      }
      if (urlStr.includes('/drive/v3/files/vault-file-1?alt=media')) {
        return jsonResponse(envelope, 200, { etag: '"etag-1"' });
      }
      throw new Error(`Unexpected fetch URL: ${urlStr}`);
    });

    const first = await syncEnvelopeToDrive({
      accessToken: 'tok',
      layout,
      envelope,
      baseRemoteRevision: 0,
    });
    expect(first.status).toBe('SYNCED');
    expect(first.vaultFileId).toBe('vault-file-1');
    expect(uploadBodies[0]).toContain(`"revision":"${envelope.revision}"`);
    expect(uploadBodies[0]).toContain(`"envelopeSha256":"${envelope.envelopeSha256B64}"`);

    // Idempotent retry when remote already matches exact envelopeSha256B64
    const retry = await syncEnvelopeToDrive({
      accessToken: 'tok',
      layout: { ...layout, vaultFileId: 'vault-file-1', metaFileId: 'meta-file-1' },
      envelope,
      baseRemoteRevision: 0,
    });
    expect(retry.status).toBe('IDEMPOTENT_ALREADY_SYNCED');
  });

  it('AT-SYNC-02 & AT-SYNC-04: blocks blind overwrite when authoritative vault.json has newer revision (ignoring stale vault_meta.json)', async () => {
    const payload = createEmptyVaultPayload(crypto.randomUUID());
    const { envelope: rev1, session } = await createEncryptedVault({
      payload,
      secret: '223344',
      authMode: 'pin6',
      recoverySecretFormatted: null,
      iterations: TEST_ITERATIONS,
    });
    const rev2Remote = await updateEncryptedVaultPayload({
      previousEnvelope: rev1,
      updatedPayload: { ...payload, updatedAt: new Date().toISOString() },
      mekKey: session.mekKey,
      macKey: session.envelopeMacKey,
      nextRevision: 2,
    });
    const rev2Local = await updateEncryptedVaultPayload({
      previousEnvelope: rev1,
      updatedPayload: { ...payload, updatedAt: new Date().toISOString() },
      mekKey: session.mekKey,
      macKey: session.envelopeMacKey,
      nextRevision: 2,
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse(rev2Remote, 200, { etag: '"etag-2"' })
    );

    const res = await syncEnvelopeToDrive({
      accessToken: 'tok',
      layout: {
        rootFolderId: 'root-1',
        backupsFolderId: 'bak-1',
        vaultFileId: 'vault-1',
        metaFileId: 'meta-stale-rev1',
        duplicateVaultFileIds: [],
      },
      envelope: rev2Local,
      baseRemoteRevision: 1,
    });

    expect(res.status).toBe('CONFLICT');
    expect(res.remoteEnvelope?.revision).toBe(2);
    // Must only download authoritative vault.json and NEVER write or overwrite
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0][0])).toContain('/files/vault-1?alt=media');
  });

  it('AT-DRIVE-02 & AT-SYNC-01: creates pre-update backup snapshot, prunes beyond 3, and stays non-fatal on vault_meta.json failure', async () => {
    const payload = createEmptyVaultPayload(crypto.randomUUID());
    const { envelope: rev1, session } = await createEncryptedVault({
      payload,
      secret: '334455',
      authMode: 'pin6',
      recoverySecretFormatted: null,
      iterations: TEST_ITERATIONS,
    });
    const rev2 = await updateEncryptedVaultPayload({
      previousEnvelope: rev1,
      updatedPayload: { ...payload, updatedAt: new Date().toISOString() },
      mekKey: session.mekKey,
      macKey: session.envelopeMacKey,
      nextRevision: 2,
    });

    const deletedIds: string[] = [];
    let backupUploaded = false;
    let vaultPatched = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const urlStr = String(url);
      if (urlStr.includes('/files/vault-1?alt=media')) {
        return jsonResponse(rev1);
      }
      if (urlStr.includes('/upload/drive/v3/files?uploadType=multipart') && init?.method === 'POST') {
        backupUploaded = true;
        return jsonResponse({ id: 'bak-new' });
      }
      if (urlStr.includes('/upload/drive/v3/files/vault-1') && init?.method === 'PATCH') {
        vaultPatched = true;
        return jsonResponse({ id: 'vault-1', version: '2' });
      }
      if (urlStr.includes('/drive/v3/files?q=') && urlStr.includes('bak-folder')) {
        return jsonResponse({
          files: [
            { id: 'bak-new', name: 'vault_rev1_4.zsecure.json', createdTime: '2026-06-04T00:00:00Z' },
            { id: 'bak-3', name: 'vault_rev1_3.zsecure.json', createdTime: '2026-06-03T00:00:00Z' },
            { id: 'bak-2', name: 'vault_rev1_2.zsecure.json', createdTime: '2026-06-02T00:00:00Z' },
            { id: 'bak-1', name: 'vault_rev1_1.zsecure.json', createdTime: '2026-06-01T00:00:00Z' },
          ],
        });
      }
      if (urlStr.includes('/drive/v3/files/bak-1') && init?.method === 'DELETE') {
        deletedIds.push('bak-1');
        return new Response(null, { status: 204 });
      }
      if (urlStr.includes('/upload/drive/v3/files/meta-1') && init?.method === 'PATCH') {
        // Advisory metadata write fails -> must NOT fail confirmed vault.json sync
        return jsonResponse({ error: { message: 'Temporary meta failure' } }, 500);
      }
      throw new Error(`Unexpected fetch: ${init?.method ?? 'GET'} ${urlStr}`);
    });

    const synced = await syncEnvelopeToDrive({
      accessToken: 'tok',
      layout: {
        rootFolderId: 'root-1',
        backupsFolderId: 'bak-folder',
        vaultFileId: 'vault-1',
        metaFileId: 'meta-1',
        duplicateVaultFileIds: [],
      },
      envelope: rev2,
      baseRemoteRevision: 1,
    });

    expect(synced.status).toBe('SYNCED');
    expect(backupUploaded).toBe(true);
    expect(vaultPatched).toBe(true);
    expect(deletedIds).toEqual(['bak-1']);
  });

  it('AT-STOR-01 & AT-DRIVE-03: maps 403 storageQuotaExceeded to STORAGE_FULL and 404 to DriveApiError(404)', async () => {
    const payload = createEmptyVaultPayload(crypto.randomUUID());
    const { envelope } = await createEncryptedVault({
      payload,
      secret: '445566',
      authMode: 'pin6',
      recoverySecretFormatted: null,
      iterations: TEST_ITERATIONS,
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse(
        {
          error: {
            message: 'The user has exceeded their Drive storage quota.',
            errors: [{ reason: 'storageQuotaExceeded' }],
          },
        },
        403
      )
    );

    await expect(
      syncEnvelopeToDrive({
        accessToken: 'tok',
        layout: {
          rootFolderId: 'root-1',
          backupsFolderId: 'bak-1',
          vaultFileId: null,
          metaFileId: null,
          duplicateVaultFileIds: [],
        },
        envelope,
        baseRemoteRevision: 0,
      })
    ).rejects.toMatchObject({
      name: 'DriveApiError',
      status: 403,
      healthState: 'STORAGE_FULL',
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({ error: { message: 'File not found' } }, 404)
    );
    await expect(downloadVaultEnvelope('tok', 'missing-id')).rejects.toBeInstanceOf(DriveApiError);

    // Offline guard: explicit navigator.onLine === false returns NETWORK_UNAVAILABLE
    vi.stubGlobal('navigator', { onLine: false });
    try {
      const offlineProbe = await probeDriveStorageHealth('tok');
      expect(offlineProbe.health).toBe('NETWORK_UNAVAILABLE');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
