import { useSyncExternalStore } from 'react';
import { vaultSyncManager, type SyncSnapshot } from '../services/syncManager';

const subscribeSyncStatus = (listener: () => void): (() => void) =>
  vaultSyncManager.subscribe(listener, { emitCurrent: false });

const getSyncSnapshot = (): SyncSnapshot => vaultSyncManager.getSnapshot();

export function useSyncStatus(): SyncSnapshot {
  return useSyncExternalStore(subscribeSyncStatus, getSyncSnapshot, getSyncSnapshot);
}
