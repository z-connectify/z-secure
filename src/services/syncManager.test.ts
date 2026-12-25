import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SyncManager,
  computeBackoffDelayMs,
  isRetryableSyncError,
  type SyncTabMessage,
} from './syncManager';

class FakeBroadcastChannel {
  private static registry = new Map<string, Set<FakeBroadcastChannel>>();
  public onmessage: ((event: { data: unknown }) => void) | null = null;
  private readonly name: string;

  constructor(name: string) {
    this.name = name;
    let peers = FakeBroadcastChannel.registry.get(name);
    if (!peers) {
      peers = new Set();
      FakeBroadcastChannel.registry.set(name, peers);
    }
    peers.add(this);
  }

  postMessage(message: SyncTabMessage): void {
    const peers = FakeBroadcastChannel.registry.get(this.name);
    if (!peers) return;
    for (const peer of peers) {
      peer.onmessage?.({ data: message });
    }
  }

  close(): void {
    FakeBroadcastChannel.registry.get(this.name)?.delete(this);
  }

  static reset(): void {
    FakeBroadcastChannel.registry.clear();
  }
}

describe('computeBackoffDelayMs', () => {
  const policy = { baseDelayMs: 1_500, maxDelayMs: 60_000, maxRetries: 5 };

  it('bounds equal-jitter backoff between 50% and 100% of the capped window', () => {
    expect(computeBackoffDelayMs(1, policy, () => 0)).toBe(750);
    expect(computeBackoffDelayMs(1, policy, () => 1)).toBe(1_500);
    expect(computeBackoffDelayMs(2, policy, () => 0)).toBe(1_500);
    expect(computeBackoffDelayMs(2, policy, () => 1)).toBe(3_000);
    expect(computeBackoffDelayMs(3, policy, () => 0.5)).toBe(4_500);
    // Capped at maxDelayMs = 60,000
    expect(computeBackoffDelayMs(10, policy, () => 0)).toBe(30_000);
    expect(computeBackoffDelayMs(10, policy, () => 1)).toBe(60_000);
  });

  it('clamps non-positive attempts and out-of-range random values', () => {
    expect(computeBackoffDelayMs(0, policy, () => -1)).toBe(750);
    expect(computeBackoffDelayMs(-5, policy, () => 5)).toBe(1_500);
  });
});

describe('isRetryableSyncError', () => {
  it('classifies transient network, 429, and 5xx errors as retryable', () => {
    expect(isRetryableSyncError(429, null)).toBe(true);
    expect(isRetryableSyncError(500, null)).toBe(true);
    expect(isRetryableSyncError(503, null)).toBe(true);
    expect(isRetryableSyncError(0, null)).toBe(true);
    expect(isRetryableSyncError(null, 'RATE_LIMITED')).toBe(true);
    expect(isRetryableSyncError(null, 'NETWORK_UNAVAILABLE')).toBe(true);
  });

  it('never retries auth, permission, storage-full, not-found, or conflict errors', () => {
    expect(isRetryableSyncError(401, null)).toBe(false);
    expect(isRetryableSyncError(403, null)).toBe(false);
    expect(isRetryableSyncError(404, null)).toBe(false);
    expect(isRetryableSyncError(409, null)).toBe(false);
    expect(isRetryableSyncError(null, 'AUTHENTICATION_EXPIRED')).toBe(false);
    expect(isRetryableSyncError(null, 'PERMISSION_REQUIRED')).toBe(false);
    expect(isRetryableSyncError(null, 'STORAGE_FULL')).toBe(false);
    expect(isRetryableSyncError(null, 'SYNC_CONFLICT')).toBe(false);
  });
});

describe('SyncManager state machine, retries, offline queue, and tab coordination', () => {
  afterEach(() => {
    vi.useRealTimers();
    FakeBroadcastChannel.reset();
  });

  it('transitions synced -> syncing -> synced and broadcasts committed version', async () => {
    const channelA = new FakeBroadcastChannel('z-secure-sync');
    const seenStates: string[] = [];
    const manager = new SyncManager({
      isOnlineFn: () => true,
      channelFactory: () => channelA,
      locksApi: null,
    });

    manager.subscribe((snap) => seenStates.push(snap.indicator));

    const outcome = await manager.runSync('acct-1', async () => ({
      status: 'synced',
      version: 3,
      confirmedAt: '2026-12-24T00:00:00.000Z',
    }));

    expect(outcome.status).toBe('synced');
    expect(seenStates).toEqual(['synced', 'syncing', 'synced']);
    expect(manager.getSnapshot()).toMatchObject({
      indicator: 'synced',
      localVersion: 3,
      remoteVersion: 3,
      pendingCount: 0,
      retryAttempt: 0,
      nextRetryAtIso: null,
      lastErrorMessage: null,
    });
    manager.destroy();
  });

  it('uses Web Locks exclusively around each sync execution', async () => {
    const requestedLocks: string[] = [];
    const locksApi = {
      async request<T>(
        name: string,
        _options: { mode: 'exclusive' },
        cb: () => Promise<T>
      ): Promise<T> {
        requestedLocks.push(name);
        return cb();
      },
    };

    const manager = new SyncManager({
      isOnlineFn: () => true,
      channelFactory: () => null,
      locksApi,
    });

    await manager.runSync('user-42', async () => ({
      status: 'synced',
      version: 2,
      confirmedAt: '2026-12-24T00:00:00.000Z',
    }));

    expect(requestedLocks).toEqual(['z-secure-sync:user-42']);
    manager.destroy();
  });

  it('detects cross-tab version commits via BroadcastChannel and flags conflict without overwriting', async () => {
    const managerA = new SyncManager({
      isOnlineFn: () => true,
      channelFactory: (name) => new FakeBroadcastChannel(name),
      locksApi: null,
    });
    const managerB = new SyncManager({
      isOnlineFn: () => true,
      channelFactory: (name) => new FakeBroadcastChannel(name),
      locksApi: null,
    });

    managerA.setContextState({ accountKey: 'acct-shared', localVersion: 2 });
    managerB.setContextState({ accountKey: 'acct-shared', localVersion: 2 });

    await managerB.runSync('acct-shared', async () => ({
      status: 'synced',
      version: 3,
      confirmedAt: '2026-12-24T00:01:00.000Z',
    }));

    expect(managerA.getSnapshot()).toMatchObject({
      indicator: 'conflict',
      remoteVersion: 3,
      remoteTabVersion: 3,
      crossTabConflictDetected: true,
    });
    expect(managerB.getSnapshot().indicator).toBe('synced');

    managerA.clearConflict(3);
    expect(managerA.getSnapshot()).toMatchObject({
      indicator: 'synced',
      localVersion: 3,
      remoteVersion: 3,
      crossTabConflictDetected: false,
      remoteTabVersion: null,
    });

    managerA.destroy();
    managerB.destroy();
  });

  it('ignores BroadcastChannel commits from a different account', async () => {
    const managerA = new SyncManager({
      isOnlineFn: () => true,
      channelFactory: (name) => new FakeBroadcastChannel(name),
      locksApi: null,
    });
    const managerB = new SyncManager({
      isOnlineFn: () => true,
      channelFactory: (name) => new FakeBroadcastChannel(name),
      locksApi: null,
    });

    managerA.setContextState({ accountKey: 'acct-A', localVersion: 1 });
    managerB.setContextState({ accountKey: 'acct-B', localVersion: 1 });

    await managerB.runSync('acct-B', async () => ({
      status: 'synced',
      version: 5,
      confirmedAt: '2026-12-24T00:01:00.000Z',
    }));

    expect(managerA.getSnapshot().indicator).toBe('synced');
    expect(managerA.getSnapshot().crossTabConflictDetected).toBe(false);

    managerA.destroy();
    managerB.destroy();
  });

  it('retries transient 429/5xx errors with exponential backoff and stops after maxRetries', async () => {
    vi.useFakeTimers();
    const manager = new SyncManager({
      policy: { baseDelayMs: 1_000, maxDelayMs: 8_000, maxRetries: 3 },
      randomFn: () => 1, // deterministic max edge of jitter window
      isOnlineFn: () => true,
      channelFactory: () => null,
      locksApi: null,
    });

    const task = vi.fn(async () => ({
      status: 'transient_error' as const,
      statusCode: 429,
      message: 'Rate limited',
      pendingCount: 2,
    }));

    await manager.runSync('acct-retry', task);
    expect(task).toHaveBeenCalledTimes(1);
    expect(manager.getSnapshot()).toMatchObject({
      indicator: 'offline',
      pendingCount: 2,
      retryAttempt: 1,
    });

    // Attempt 2 after 1,000ms
    await vi.advanceTimersByTimeAsync(1_000);
    expect(task).toHaveBeenCalledTimes(2);
    expect(manager.getSnapshot().retryAttempt).toBe(2);

    // Attempt 3 after 2,000ms
    await vi.advanceTimersByTimeAsync(2_000);
    expect(task).toHaveBeenCalledTimes(3);
    expect(manager.getSnapshot().retryAttempt).toBe(3);

    // Attempt 4 after 4,000ms hits cap (maxRetries = 3) and clears timer
    await vi.advanceTimersByTimeAsync(4_000);
    expect(task).toHaveBeenCalledTimes(4);
    expect(manager.getSnapshot()).toMatchObject({
      indicator: 'offline',
      retryAttempt: 3,
      nextRetryAtIso: null,
    });

    // No further retries scheduled
    await vi.advanceTimersByTimeAsync(30_000);
    expect(task).toHaveBeenCalledTimes(4);
    manager.destroy();
  });

  it('recovers cleanly when a retry succeeds', async () => {
    vi.useFakeTimers();
    const manager = new SyncManager({
      policy: { baseDelayMs: 1_000, maxDelayMs: 8_000, maxRetries: 3 },
      randomFn: () => 1,
      isOnlineFn: () => true,
      channelFactory: () => null,
      locksApi: null,
    });

    let calls = 0;
    const task = vi.fn(async () => {
      calls += 1;
      if (calls === 1) {
        return {
          status: 'transient_error' as const,
          statusCode: 503,
          message: 'Service temporarily unavailable',
          pendingCount: 1,
        };
      }
      return {
        status: 'synced' as const,
        version: 4,
        confirmedAt: '2026-12-24T00:05:00.000Z',
      };
    });

    await manager.runSync('acct-recover', task);
    expect(manager.getSnapshot().indicator).toBe('offline');

    await vi.advanceTimersByTimeAsync(1_000);
    expect(task).toHaveBeenCalledTimes(2);
    expect(manager.getSnapshot()).toMatchObject({
      indicator: 'synced',
      localVersion: 4,
      remoteVersion: 4,
      pendingCount: 0,
      retryAttempt: 0,
      nextRetryAtIso: null,
    });
    manager.destroy();
  });

  it('does not schedule retries for permanent errors (401/STORAGE_FULL) or conflicts', async () => {
    vi.useFakeTimers();
    const manager = new SyncManager({
      policy: { baseDelayMs: 500, maxDelayMs: 4_000, maxRetries: 3 },
      isOnlineFn: () => true,
      channelFactory: () => null,
      locksApi: null,
    });

    const authTask = vi.fn(async () => ({
      status: 'permanent_error' as const,
      statusCode: 401,
      message: 'Session expired',
      pendingCount: 1,
    }));

    await manager.runSync('acct-perm', authTask);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(authTask).toHaveBeenCalledTimes(1);
    expect(manager.getSnapshot()).toMatchObject({
      indicator: 'offline',
      retryAttempt: 0,
      nextRetryAtIso: null,
      lastErrorMessage: 'Session expired',
    });

    const conflictTask = vi.fn(async () => ({
      status: 'conflict' as const,
      remoteVersion: 9,
      message: 'Remote is newer',
    }));

    await manager.runSync('acct-perm', conflictTask);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(conflictTask).toHaveBeenCalledTimes(1);
    expect(manager.getSnapshot()).toMatchObject({
      indicator: 'conflict',
      remoteVersion: 9,
      nextRetryAtIso: null,
    });
    manager.destroy();
  });

  it('pauses when offline and preserves queued mutation count', async () => {
    const manager = new SyncManager({
      isOnlineFn: () => false,
      channelFactory: () => null,
      locksApi: null,
    });

    manager.markPendingMutation(3, 2);
    expect(manager.getSnapshot()).toMatchObject({
      indicator: 'offline',
      isOnline: false,
      localVersion: 3,
      pendingCount: 2,
    });

    const task = vi.fn(async () => ({
      status: 'synced' as const,
      version: 3,
      confirmedAt: '2026-12-24T00:00:00.000Z',
    }));

    const outcome = await manager.runSync('acct-offline', task);
    expect(outcome.status).toBe('offline');
    expect(task).not.toHaveBeenCalled();
    expect(manager.getSnapshot().pendingCount).toBe(2);
    manager.destroy();
  });

  it('maintains referential snapshot stability, suppresses no-op emits, and supports silent subscribe', () => {
    const manager = new SyncManager({
      isOnlineFn: () => true,
      channelFactory: () => null,
      locksApi: null,
    });

    const snap1 = manager.getSnapshot();
    const snap2 = manager.getSnapshot();
    expect(snap1).toBe(snap2);
    expect(Object.isFrozen(snap1)).toBe(true);

    const silentListener = vi.fn();
    const unsubscribe = manager.subscribe(silentListener, { emitCurrent: false });
    expect(silentListener).not.toHaveBeenCalled();

    // No-op context update should keep exact reference and emit zero times
    manager.setContextState({
      accountKey: 'acct-stable',
      localVersion: 0,
      remoteVersion: null,
      pendingCount: 0,
      lastSyncedAt: null,
      indicator: 'synced',
    });
    expect(manager.getSnapshot()).toBe(snap1);
    expect(silentListener).not.toHaveBeenCalled();

    // Real mutation should allocate a new frozen reference and emit exactly once
    manager.setContextState({ accountKey: 'acct-stable', localVersion: 1 });
    const snap3 = manager.getSnapshot();
    expect(snap3).not.toBe(snap1);
    expect(Object.isFrozen(snap3)).toBe(true);
    expect(snap3.localVersion).toBe(1);
    expect(silentListener).toHaveBeenCalledTimes(1);

    // Identical mutation again must not emit
    manager.setContextState({ accountKey: 'acct-stable', localVersion: 1 });
    expect(manager.getSnapshot()).toBe(snap3);
    expect(silentListener).toHaveBeenCalledTimes(1);

    unsubscribe();
    manager.destroy();
  });
});
