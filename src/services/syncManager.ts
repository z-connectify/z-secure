/**
 * z-secure Reactive SyncManager Service
 *
 * Provides:
 * - Clear subscribe-able UI indicator state: 'synced' | 'syncing' | 'offline' | 'conflict'
 * - Graceful online / offline detection with automatic queue drain on reconnect
 * - Bounded exponential backoff with equal jitter for transient network / 429 / 5xx errors
 * - Cross-tab race prevention via Web Locks API (with single-flight fallback) + BroadcastChannel
 *   (strictly non-sensitive metadata: accountKey, version, updatedAt, tabId — NEVER secrets/payloads)
 */

import type { StorageHealthState } from '../types/vault';

export type SyncIndicatorState = 'synced' | 'syncing' | 'offline' | 'conflict';

export interface SyncSnapshot {
  indicator: SyncIndicatorState;
  isOnline: boolean;
  pendingCount: number;
  localVersion: number;
  remoteVersion: number | null;
  lastSyncedAt: string | null;
  retryAttempt: number;
  maxRetries: number;
  nextRetryAtIso: string | null;
  lastErrorMessage: string | null;
  crossTabConflictDetected: boolean;
  remoteTabVersion: number | null;
}

export interface SyncRetryPolicy {
  baseDelayMs: number;
  maxDelayMs: number;
  maxRetries: number;
}

export const DEFAULT_SYNC_RETRY_POLICY: SyncRetryPolicy = {
  baseDelayMs: 1_500,
  maxDelayMs: 60_000,
  maxRetries: 5,
};

export type SyncExecutionOutcome =
  | { status: 'synced'; version: number; confirmedAt: string; pendingCount?: number }
  | { status: 'conflict'; remoteVersion: number; message?: string }
  | { status: 'offline'; pendingCount?: number; message?: string }
  | {
      status: 'transient_error';
      errorCode?: string;
      statusCode?: number;
      message: string;
      pendingCount?: number;
    }
  | {
      status: 'permanent_error';
      errorCode?: string;
      statusCode?: number;
      message: string;
      pendingCount?: number;
    };

export interface SyncTabMessage {
  type: 'SYNC_STARTED' | 'SYNC_COMMITTED' | 'SYNC_CONFLICT';
  accountKey: string;
  version: number;
  updatedAt: string;
  tabId: string;
}

export type SyncListener = (snapshot: SyncSnapshot) => void;

const SYNC_CHANNEL_NAME = 'z-secure-sync';

/**
 * Equal-jitter exponential backoff delay (50%–100% of capped exponential window).
 * Guarantees non-zero retry spacing while preventing thundering herds across tabs/devices.
 */
export function computeBackoffDelayMs(
  attempt: number,
  policy: SyncRetryPolicy = DEFAULT_SYNC_RETRY_POLICY,
  randomFn: () => number = Math.random
): number {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  const exp = Math.min(policy.maxDelayMs, policy.baseDelayMs * Math.pow(2, safeAttempt - 1));
  const half = exp / 2;
  const r = Math.min(1, Math.max(0, randomFn()));
  return Math.round(half + r * half);
}

/**
 * Distinguishes transient retryable failures (network drop, 429 rate-limit, 5xx backend)
 * from terminal states requiring user intervention (401 auth, storage full, conflict).
 */
export function isRetryableSyncError(
  statusCode?: number | null,
  healthState?: StorageHealthState | null
): boolean {
  if (
    healthState === 'AUTHENTICATION_EXPIRED' ||
    healthState === 'PERMISSION_REQUIRED' ||
    healthState === 'STORAGE_FULL' ||
    healthState === 'SYNC_CONFLICT'
  ) {
    return false;
  }
  if (statusCode === 401 || statusCode === 403 || statusCode === 404 || statusCode === 409) {
    return false;
  }
  if (statusCode === 429 || (typeof statusCode === 'number' && statusCode >= 500)) {
    return true;
  }
  if (statusCode === 0) {
    return true;
  }
  return healthState === 'RATE_LIMITED' || healthState === 'NETWORK_UNAVAILABLE' || healthState === 'SYNC_FAILED';
}

function getNavigatorOnline(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean') {
    return true;
  }
  return navigator.onLine;
}

function createTabId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `tab-${Math.random().toString(36).slice(2, 10)}`;
}

interface BroadcastChannelLike {
  postMessage: (message: SyncTabMessage) => void;
  onmessage: ((event: { data: unknown }) => void) | null;
  close: () => void;
}

interface LocksApiLike {
  request<T>(name: string, options: { mode: 'exclusive' }, callback: () => Promise<T>): Promise<T>;
}

export interface SyncManagerOptions {
  policy?: SyncRetryPolicy;
  randomFn?: () => number;
  isOnlineFn?: () => boolean;
  channelFactory?: (name: string) => BroadcastChannelLike | null;
  locksApi?: LocksApiLike | null;
}

export class SyncManager {
  private readonly policy: SyncRetryPolicy;
  private readonly randomFn: () => number;
  private readonly isOnlineFn: () => boolean;
  private readonly tabId: string;
  private readonly locksApi: LocksApiLike | null;
  private channel: BroadcastChannelLike | null = null;

  private listeners = new Set<SyncListener>();
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private inFlightPromise: Promise<SyncExecutionOutcome> | null = null;
  private lastTask: (() => Promise<SyncExecutionOutcome>) | null = null;
  private activeAccountKey: string | null = null;
  private listenersAttached = false;

  private snapshot: SyncSnapshot;

  constructor(options: SyncManagerOptions = {}) {
    this.policy = options.policy ?? DEFAULT_SYNC_RETRY_POLICY;
    this.randomFn = options.randomFn ?? Math.random;
    this.isOnlineFn = options.isOnlineFn ?? getNavigatorOnline;
    this.tabId = createTabId();
    this.locksApi =
      options.locksApi !== undefined
        ? options.locksApi
        : typeof navigator !== 'undefined' && 'locks' in navigator
          ? ((navigator as unknown as { locks?: LocksApiLike }).locks ?? null)
          : null;

    const online = this.isOnlineFn();
    this.snapshot = {
      indicator: online ? 'synced' : 'offline',
      isOnline: online,
      pendingCount: 0,
      localVersion: 0,
      remoteVersion: null,
      lastSyncedAt: null,
      retryAttempt: 0,
      maxRetries: this.policy.maxRetries,
      nextRetryAtIso: null,
      lastErrorMessage: null,
      crossTabConflictDetected: false,
      remoteTabVersion: null,
    };

    const createChannel =
      options.channelFactory ??
      ((name: string): BroadcastChannelLike | null => {
        if (typeof BroadcastChannel === 'undefined') return null;
        const ch = new BroadcastChannel(name);
        let handler: ((event: { data: unknown }) => void) | null = null;
        return {
          postMessage: (message: SyncTabMessage) => ch.postMessage(message),
          get onmessage() {
            return handler;
          },
          set onmessage(next: ((event: { data: unknown }) => void) | null) {
            handler = next;
            ch.onmessage = next ? (event: MessageEvent) => next({ data: event.data }) : null;
          },
          close: () => ch.close(),
        };
      });

    try {
      this.channel = createChannel(SYNC_CHANNEL_NAME);
      if (this.channel) {
        this.channel.onmessage = (event) => this.handleTabMessage(event.data);
      }
    } catch {
      this.channel = null;
    }
  }

  private emit(): void {
    const current = this.snapshot;
    for (const listener of this.listeners) {
      try {
        listener(current);
      } catch {
        // Isolate subscriber errors
      }
    }
  }

  private update(patch: Partial<SyncSnapshot>): void {
    const prev = this.snapshot;
    let changed = false;
    for (const key of Object.keys(patch) as Array<keyof SyncSnapshot>) {
      if (!Object.is(prev[key], patch[key])) {
        changed = true;
        break;
      }
    }
    if (!changed) return;
    this.snapshot = { ...prev, ...patch };
    this.emit();
  }

  private clearRetryTimer(): void {
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private broadcast(message: Omit<SyncTabMessage, 'tabId'>): void {
    if (!this.channel) return;
    try {
      this.channel.postMessage({ ...message, tabId: this.tabId });
    } catch {
      // Ignore closed/unsupported channel errors
    }
  }

  private handleTabMessage(raw: unknown): void {
    if (!raw || typeof raw !== 'object') return;
    const msg = raw as Partial<SyncTabMessage>;
    if (!msg.tabId || msg.tabId === this.tabId) return;
    if (!msg.accountKey || msg.accountKey !== this.activeAccountKey) return;
    if (typeof msg.version !== 'number') return;

    if (msg.type === 'SYNC_COMMITTED' && msg.version > this.snapshot.localVersion) {
      this.clearRetryTimer();
      this.update({
        indicator: 'conflict',
        remoteVersion: msg.version,
        remoteTabVersion: msg.version,
        crossTabConflictDetected: true,
        nextRetryAtIso: null,
        lastErrorMessage:
          'Another browser tab saved a newer encrypted vault revision. Reload or merge before syncing.',
      });
    } else if (msg.type === 'SYNC_CONFLICT') {
      this.clearRetryTimer();
      this.update({
        indicator: 'conflict',
        remoteVersion:
          typeof msg.version === 'number'
            ? Math.max(this.snapshot.remoteVersion ?? 0, msg.version)
            : this.snapshot.remoteVersion,
        crossTabConflictDetected: true,
        nextRetryAtIso: null,
      });
    }
  }

  private handleBrowserOnline = (): void => {
    this.update({
      isOnline: true,
      indicator:
        this.snapshot.indicator === 'conflict'
          ? 'conflict'
          : this.snapshot.pendingCount > 0
            ? 'syncing'
            : 'synced',
    });
    if (this.lastTask && this.snapshot.pendingCount > 0 && this.snapshot.indicator !== 'conflict') {
      void this.runSync(this.activeAccountKey ?? 'default', this.lastTask, {
        resetRetries: true,
      });
    }
  };

  private handleBrowserOffline = (): void => {
    this.clearRetryTimer();
    this.update({
      isOnline: false,
      indicator: this.snapshot.indicator === 'conflict' ? 'conflict' : 'offline',
      nextRetryAtIso: null,
    });
  };

  public attachBrowserListeners(): void {
    if (this.listenersAttached || typeof window === 'undefined') return;
    window.addEventListener('online', this.handleBrowserOnline);
    window.addEventListener('offline', this.handleBrowserOffline);
    this.listenersAttached = true;
  }

  public detachBrowserListeners(): void {
    if (!this.listenersAttached || typeof window === 'undefined') return;
    window.removeEventListener('online', this.handleBrowserOnline);
    window.removeEventListener('offline', this.handleBrowserOffline);
    this.listenersAttached = false;
  }

  public getSnapshot(): SyncSnapshot {
    return this.snapshot;
  }

  public subscribe(listener: SyncListener, options?: { emitCurrent?: boolean }): () => void {
    this.listeners.add(listener);
    if (options?.emitCurrent !== false) {
      listener(this.snapshot);
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setContextState(params: {
    accountKey: string | null;
    localVersion?: number;
    remoteVersion?: number | null;
    pendingCount?: number;
    lastSyncedAt?: string | null;
    indicator?: SyncIndicatorState;
  }): void {
    this.activeAccountKey = params.accountKey;
    const online = this.isOnlineFn();
    const nextPatch: Partial<SyncSnapshot> = { isOnline: online };
    if (params.localVersion !== undefined) nextPatch.localVersion = params.localVersion;
    if (params.remoteVersion !== undefined) nextPatch.remoteVersion = params.remoteVersion;
    if (params.pendingCount !== undefined) nextPatch.pendingCount = params.pendingCount;
    if (params.lastSyncedAt !== undefined) nextPatch.lastSyncedAt = params.lastSyncedAt;
    if (params.indicator !== undefined) {
      nextPatch.indicator = !online && params.indicator !== 'conflict' ? 'offline' : params.indicator;
    } else if (!online && this.snapshot.indicator !== 'conflict') {
      nextPatch.indicator = 'offline';
    }
    this.update(nextPatch);
  }

  public markPendingMutation(localVersion: number, pendingCount: number): void {
    const online = this.isOnlineFn();
    this.update({
      localVersion,
      pendingCount,
      isOnline: online,
      indicator: !online
        ? 'offline'
        : this.snapshot.indicator === 'conflict'
          ? 'conflict'
          : 'syncing',
    });
  }

  public clearConflict(resolvedVersion: number): void {
    this.clearRetryTimer();
    this.update({
      crossTabConflictDetected: false,
      remoteTabVersion: null,
      remoteVersion: resolvedVersion,
      localVersion: resolvedVersion,
      retryAttempt: 0,
      nextRetryAtIso: null,
      lastErrorMessage: null,
      indicator: this.isOnlineFn() ? 'synced' : 'offline',
    });
  }

  public cancelRetries(): void {
    this.clearRetryTimer();
    this.update({
      retryAttempt: 0,
      nextRetryAtIso: null,
    });
  }

  public async runSync(
    accountKey: string,
    task: () => Promise<SyncExecutionOutcome>,
    options?: { resetRetries?: boolean }
  ): Promise<SyncExecutionOutcome> {
    this.activeAccountKey = accountKey;
    this.lastTask = task;

    if (options?.resetRetries) {
      this.clearRetryTimer();
      if (this.snapshot.retryAttempt !== 0 || this.snapshot.nextRetryAtIso !== null) {
        this.snapshot = { ...this.snapshot, retryAttempt: 0, nextRetryAtIso: null };
      }
    }

    if (!this.isOnlineFn()) {
      this.clearRetryTimer();
      const outcome: SyncExecutionOutcome = {
        status: 'offline',
        pendingCount: this.snapshot.pendingCount,
        message: 'Device is offline. Encrypted changes remain queued locally.',
      };
      this.update({
        isOnline: false,
        indicator: this.snapshot.indicator === 'conflict' ? 'conflict' : 'offline',
        nextRetryAtIso: null,
        lastErrorMessage: outcome.message ?? null,
      });
      return outcome;
    }

    // Coalesce concurrent calls on the same tab
    if (this.inFlightPromise) {
      return this.inFlightPromise;
    }

    const executeLocked = async (): Promise<SyncExecutionOutcome> => {
      this.clearRetryTimer();
      this.update({
        isOnline: true,
        indicator: 'syncing',
        nextRetryAtIso: null,
      });
      this.broadcast({
        type: 'SYNC_STARTED',
        accountKey,
        version: this.snapshot.localVersion,
        updatedAt: new Date().toISOString(),
      });

      let outcome: SyncExecutionOutcome;
      try {
        outcome = await task();
      } catch (err) {
        outcome = {
          status: 'transient_error',
          message: err instanceof Error ? err.message : 'Unexpected sync error occurred.',
          pendingCount: this.snapshot.pendingCount,
        };
      }

      if (outcome.status === 'synced') {
        this.update({
          indicator: 'synced',
          isOnline: true,
          pendingCount: outcome.pendingCount ?? 0,
          localVersion: outcome.version,
          remoteVersion: outcome.version,
          lastSyncedAt: outcome.confirmedAt,
          retryAttempt: 0,
          nextRetryAtIso: null,
          lastErrorMessage: null,
          crossTabConflictDetected: false,
          remoteTabVersion: null,
        });
        this.broadcast({
          type: 'SYNC_COMMITTED',
          accountKey,
          version: outcome.version,
          updatedAt: outcome.confirmedAt,
        });
        return outcome;
      }

      if (outcome.status === 'conflict') {
        this.clearRetryTimer();
        this.update({
          indicator: 'conflict',
          remoteVersion: outcome.remoteVersion,
          retryAttempt: 0,
          nextRetryAtIso: null,
          lastErrorMessage:
            outcome.message ??
            'A newer encrypted vault exists on Google Drive or another tab. Review and resolve safely.',
        });
        this.broadcast({
          type: 'SYNC_CONFLICT',
          accountKey,
          version: outcome.remoteVersion,
          updatedAt: new Date().toISOString(),
        });
        return outcome;
      }

      if (outcome.status === 'offline') {
        this.clearRetryTimer();
        this.update({
          indicator: 'offline',
          isOnline: false,
          pendingCount: outcome.pendingCount ?? this.snapshot.pendingCount,
          nextRetryAtIso: null,
          lastErrorMessage:
            outcome.message ?? 'Network unavailable. Local encrypted edits remain queued.',
        });
        return outcome;
      }

      if (outcome.status === 'transient_error') {
        const nextAttempt = this.snapshot.retryAttempt + 1;
        const pending = outcome.pendingCount ?? Math.max(1, this.snapshot.pendingCount);
        if (nextAttempt <= this.policy.maxRetries && this.isOnlineFn()) {
          const delayMs = computeBackoffDelayMs(nextAttempt, this.policy, this.randomFn);
          const nextRetryAtIso = new Date(Date.now() + delayMs).toISOString();
          this.update({
            indicator: 'offline',
            pendingCount: pending,
            retryAttempt: nextAttempt,
            nextRetryAtIso,
            lastErrorMessage: outcome.message,
          });
          this.retryTimer = setTimeout(() => {
            this.retryTimer = null;
            if (this.lastTask && this.isOnlineFn() && this.snapshot.indicator !== 'conflict') {
              void this.runSync(accountKey, this.lastTask);
            }
          }, delayMs);
        } else {
          this.clearRetryTimer();
          this.update({
            indicator: 'offline',
            pendingCount: pending,
            retryAttempt: this.policy.maxRetries,
            nextRetryAtIso: null,
            lastErrorMessage: outcome.message,
          });
        }
        return outcome;
      }

      // permanent_error (e.g. 401 auth expired, 403 storageQuotaExceeded)
      this.clearRetryTimer();
      this.update({
        indicator: 'offline',
        pendingCount: outcome.pendingCount ?? this.snapshot.pendingCount,
        retryAttempt: 0,
        nextRetryAtIso: null,
        lastErrorMessage: outcome.message,
      });
      return outcome;
    };

    const runWithCrossTabLock = async (): Promise<SyncExecutionOutcome> => {
      if (this.locksApi) {
        return this.locksApi.request(`z-secure-sync:${accountKey}`, { mode: 'exclusive' }, executeLocked);
      }
      return executeLocked();
    };

    const promise = runWithCrossTabLock().finally(() => {
      this.inFlightPromise = null;
    });
    this.inFlightPromise = promise;
    return promise;
  }

  public destroy(): void {
    this.clearRetryTimer();
    this.detachBrowserListeners();
    if (this.channel) {
      try {
        this.channel.close();
      } catch {
        // Ignore
      }
      this.channel = null;
    }
    this.listeners.clear();
  }
}

export const vaultSyncManager = new SyncManager();
