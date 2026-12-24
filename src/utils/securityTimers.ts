/**
 * Pure, deterministically testable controllers for vault auto-lock inactivity
 * timers, tab-hidden lock, and best-effort clipboard auto-clear.
 */

export type AutoLockReason = 'inactivity' | 'tab_hidden';

export interface ActivityTargetLike {
  addEventListener: (
    type: string,
    listener: EventListener,
    options?: AddEventListenerOptions
  ) => void;
  removeEventListener: (type: string, listener: EventListener) => void;
}

export interface VisibilityDocumentLike {
  hidden: boolean;
  addEventListener: (type: string, listener: EventListener) => void;
  removeEventListener: (type: string, listener: EventListener) => void;
}

export interface InactivityLockOptions {
  timeoutMs: number;
  lockOnTabHidden: boolean;
  onLock: (reason: AutoLockReason) => void;
  pollIntervalMs?: number;
  now?: () => number;
  activityTarget?: ActivityTargetLike | null;
  visibilityDocument?: VisibilityDocumentLike | null;
}

export interface InactivityLockController {
  recordActivity: () => void;
  checkNow: () => boolean;
  dispose: () => void;
}

const DEFAULT_ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;

export function createInactivityLockController(
  options: InactivityLockOptions
): InactivityLockController {
  const now = options.now ?? (() => Date.now());
  const pollIntervalMs = options.pollIntervalMs ?? 5_000;
  const target =
    options.activityTarget !== undefined
      ? options.activityTarget
      : typeof window !== 'undefined'
        ? window
        : null;
  const doc =
    options.visibilityDocument !== undefined
      ? options.visibilityDocument
      : typeof document !== 'undefined'
        ? document
        : null;

  let lastActivityAt = now();
  let locked = false;
  let disposed = false;
  let intervalId: ReturnType<typeof setInterval> | null = null;

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
    if (target) {
      for (const ev of DEFAULT_ACTIVITY_EVENTS) {
        target.removeEventListener(ev, onActivity);
      }
    }
    if (doc) {
      doc.removeEventListener('visibilitychange', onVisibilityChange);
    }
  };

  const triggerLock = (reason: AutoLockReason) => {
    if (locked || disposed) return;
    locked = true;
    dispose();
    options.onLock(reason);
  };

  const onActivity: EventListener = () => {
    if (locked || disposed) return;
    lastActivityAt = now();
  };

  const onVisibilityChange: EventListener = () => {
    if (locked || disposed) return;
    if (doc?.hidden && options.lockOnTabHidden) {
      triggerLock('tab_hidden');
    }
  };

  const checkNow = (): boolean => {
    if (locked || disposed) return locked;
    if (now() - lastActivityAt >= options.timeoutMs) {
      triggerLock('inactivity');
      return true;
    }
    return false;
  };

  if (target) {
    for (const ev of DEFAULT_ACTIVITY_EVENTS) {
      target.addEventListener(ev, onActivity, { passive: true });
    }
  }
  if (doc) {
    doc.addEventListener('visibilitychange', onVisibilityChange);
  }
  intervalId = setInterval(checkNow, pollIntervalMs);

  return {
    recordActivity: onActivity as () => void,
    checkNow,
    dispose,
  };
}

export interface ClipboardAutoClearOptions {
  writeText: (text: string) => Promise<void>;
  hasFocus: () => boolean;
  onCleared?: (attempted: boolean) => void;
}

export interface ClipboardAutoClearController {
  copyAndScheduleClear: (
    value: string,
    clearSeconds: number
  ) => Promise<{ scheduled: boolean; clearSeconds: number }>;
  hasPendingClear: () => boolean;
  dispose: () => void;
}

export function createClipboardAutoClearController(
  options: ClipboardAutoClearOptions
): ClipboardAutoClearController {
  let timerId: ReturnType<typeof setTimeout> | null = null;

  const clearPendingTimer = () => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  };

  const copyAndScheduleClear = async (
    value: string,
    clearSeconds: number
  ): Promise<{ scheduled: boolean; clearSeconds: number }> => {
    await options.writeText(value);
    clearPendingTimer();

    if (clearSeconds <= 0) {
      return { scheduled: false, clearSeconds: 0 };
    }

    timerId = setTimeout(async () => {
      let attempted = false;
      try {
        if (options.hasFocus()) {
          attempted = true;
          await options.writeText('');
        }
      } catch {
        // Browser may deny clipboard clear in background/restricted contexts
      } finally {
        timerId = null;
        options.onCleared?.(attempted);
      }
    }, clearSeconds * 1_000);

    return { scheduled: true, clearSeconds };
  };

  return {
    copyAndScheduleClear,
    hasPendingClear: () => timerId !== null,
    dispose: clearPendingTimer,
  };
}
