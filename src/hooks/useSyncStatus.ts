import { useSyncExternalStore } from 'react';
import { vaultSyncManager, type SyncSnapshot } from '../services/syncManager';

export function useSyncStatus(): SyncSnapshot {
  return useSyncExternalStore(
    (listener) => vaultSyncManager.subscribe(listener),
    () => vaultSyncManager.getSnapshot(),
    () => vaultSyncManager.getSnapshot()
  );
}
