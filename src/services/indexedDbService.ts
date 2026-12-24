import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { EncryptedVaultEnvelope, StorageHealthState } from '../types/vault';

const DB_NAME = 'z-secure-local-db';
const DB_VERSION = 1;

export interface LocalVaultRecord {
  accountKey: string;
  envelope: EncryptedVaultEnvelope;
  baseRemoteRevision: number;
  baseRemoteEtag: string | null;
  savedLocallyAt: string;
}

export interface PendingSyncEntry {
  queueId: string;
  accountKey: string;
  targetRevision: number;
  envelopeSha256B64: string;
  createdAt: string;
  retryCount: number;
  lastAttemptAt: string | null;
  lastErrorCode: string | null;
}

export interface DriveBindingRecord {
  accountKey: string;
  driveOwnerEmail: string | null;
  rootFolderId: string | null;
  vaultFileId: string | null;
  metaFileId: string | null;
  backupsFolderId: string | null;
  lastConfirmedSyncAt: string | null;
  lastKnownHealth: StorageHealthState;
}

export interface SecurityThrottleRecord {
  accountKey: string;
  failedAttempts: number;
  lockedUntilIso: string | null;
}

interface ZSecureDBSchema extends DBSchema {
  vaultEnvelopes: {
    key: string;
    value: LocalVaultRecord;
  };
  syncQueue: {
    key: string;
    value: PendingSyncEntry;
    indexes: { byAccountKey: string };
  };
  driveBinding: {
    key: string;
    value: DriveBindingRecord;
  };
  securityThrottle: {
    key: string;
    value: SecurityThrottleRecord;
  };
}

let dbPromise: Promise<IDBPDatabase<ZSecureDBSchema>> | null = null;

export function makeAccountKey(firebaseUid: string, driveOwnerEmail: string | null): string {
  return `${firebaseUid}::${(driveOwnerEmail || 'local').toLowerCase()}`;
}

export function getLocalDb(): Promise<IDBPDatabase<ZSecureDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<ZSecureDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('vaultEnvelopes')) {
          db.createObjectStore('vaultEnvelopes', { keyPath: 'accountKey' });
        }
        if (!db.objectStoreNames.contains('syncQueue')) {
          const store = db.createObjectStore('syncQueue', { keyPath: 'queueId' });
          store.createIndex('byAccountKey', 'accountKey');
        }
        if (!db.objectStoreNames.contains('driveBinding')) {
          db.createObjectStore('driveBinding', { keyPath: 'accountKey' });
        }
        if (!db.objectStoreNames.contains('securityThrottle')) {
          db.createObjectStore('securityThrottle', { keyPath: 'accountKey' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveLocalEncryptedVault(record: LocalVaultRecord): Promise<void> {
  const db = await getLocalDb();
  await db.put('vaultEnvelopes', record);
}

export async function getLocalEncryptedVault(
  accountKey: string
): Promise<LocalVaultRecord | undefined> {
  const db = await getLocalDb();
  return db.get('vaultEnvelopes', accountKey);
}

export async function findVaultsForFirebaseUid(firebaseUid: string): Promise<LocalVaultRecord[]> {
  const db = await getLocalDb();
  const all = await db.getAll('vaultEnvelopes');
  return all.filter((r) => r.accountKey.startsWith(`${firebaseUid}::`));
}

export async function getAllLocalEncryptedVaults(): Promise<LocalVaultRecord[]> {
  const db = await getLocalDb();
  return db.getAll('vaultEnvelopes');
}

export async function deleteLocalVaultCache(accountKey: string): Promise<void> {
  const db = await getLocalDb();
  const tx = db.transaction(
    ['vaultEnvelopes', 'syncQueue', 'driveBinding', 'securityThrottle'],
    'readwrite'
  );
  await tx.objectStore('vaultEnvelopes').delete(accountKey);
  await tx.objectStore('driveBinding').delete(accountKey);
  await tx.objectStore('securityThrottle').delete(accountKey);
  const queueItems = await tx.objectStore('syncQueue').index('byAccountKey').getAllKeys(accountKey);
  for (const key of queueItems) {
    await tx.objectStore('syncQueue').delete(key);
  }
  await tx.done;
}

/**
 * Atomically promotes a local-only accountKey (`${uid}::local`) to a connected
 * Drive-scoped accountKey (`${uid}::${driveOwnerEmail}`) across all IndexedDB stores,
 * removing superseded `::local` records in the same transaction.
 */
export async function promoteLocalVaultAccountKey(
  fromKey: string,
  toKey: string
): Promise<void> {
  if (fromKey === toKey) return;
  const db = await getLocalDb();
  const tx = db.transaction(
    ['vaultEnvelopes', 'syncQueue', 'driveBinding', 'securityThrottle'],
    'readwrite'
  );

  const vaultStore = tx.objectStore('vaultEnvelopes');
  const localVault = await vaultStore.get(fromKey);
  if (localVault) {
    await vaultStore.put({ ...localVault, accountKey: toKey });
    await vaultStore.delete(fromKey);
  }

  const queueStore = tx.objectStore('syncQueue');
  const oldQueueEntries = await queueStore.index('byAccountKey').getAll(fromKey);
  for (const entry of oldQueueEntries) {
    await queueStore.delete(entry.queueId);
    await queueStore.put({
      ...entry,
      accountKey: toKey,
      queueId: `${toKey}:${entry.targetRevision}`,
    });
  }

  const bindingStore = tx.objectStore('driveBinding');
  const oldBinding = await bindingStore.get(fromKey);
  if (oldBinding) {
    await bindingStore.put({ ...oldBinding, accountKey: toKey });
    await bindingStore.delete(fromKey);
  }

  const throttleStore = tx.objectStore('securityThrottle');
  const oldThrottle = await throttleStore.get(fromKey);
  if (oldThrottle) {
    await throttleStore.put({ ...oldThrottle, accountKey: toKey });
    await throttleStore.delete(fromKey);
  }

  await tx.done;
}

export async function enqueuePendingSync(entry: PendingSyncEntry): Promise<void> {
  const db = await getLocalDb();
  await db.put('syncQueue', entry);
}

export async function getPendingSyncEntries(accountKey: string): Promise<PendingSyncEntry[]> {
  const db = await getLocalDb();
  return db.getAllFromIndex('syncQueue', 'byAccountKey', accountKey);
}

export async function clearPendingSyncForAccount(accountKey: string): Promise<void> {
  const db = await getLocalDb();
  const tx = db.transaction('syncQueue', 'readwrite');
  const keys = await tx.store.index('byAccountKey').getAllKeys(accountKey);
  for (const key of keys) {
    await tx.store.delete(key);
  }
  await tx.done;
}

export async function saveDriveBinding(binding: DriveBindingRecord): Promise<void> {
  const db = await getLocalDb();
  await db.put('driveBinding', binding);
}

export async function getDriveBinding(
  accountKey: string
): Promise<DriveBindingRecord | undefined> {
  const db = await getLocalDb();
  return db.get('driveBinding', accountKey);
}

export async function getSecurityThrottle(accountKey: string): Promise<SecurityThrottleRecord> {
  const db = await getLocalDb();
  const existing = await db.get('securityThrottle', accountKey);
  return existing ?? { accountKey, failedAttempts: 0, lockedUntilIso: null };
}

export async function recordFailedUnlockAttempt(
  accountKey: string
): Promise<SecurityThrottleRecord> {
  const db = await getLocalDb();
  const current = await getSecurityThrottle(accountKey);
  const failedAttempts = current.failedAttempts + 1;
  let delaySeconds = 0;
  if (failedAttempts === 4) delaySeconds = 15;
  else if (failedAttempts === 5) delaySeconds = 60;
  else if (failedAttempts === 6) delaySeconds = 300;
  else if (failedAttempts >= 7) delaySeconds = 900;

  const updated: SecurityThrottleRecord = {
    accountKey,
    failedAttempts,
    lockedUntilIso:
      delaySeconds > 0 ? new Date(Date.now() + delaySeconds * 1000).toISOString() : null,
  };
  await db.put('securityThrottle', updated);
  return updated;
}

export async function resetSecurityThrottle(accountKey: string): Promise<void> {
  const db = await getLocalDb();
  await db.put('securityThrottle', {
    accountKey,
    failedAttempts: 0,
    lockedUntilIso: null,
  });
}
