import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createClipboardAutoClearController,
  createInactivityLockController,
  type ActivityTargetLike,
  type VisibilityDocumentLike,
} from './securityTimers';

function createFakeEventTarget(): ActivityTargetLike & { dispatch: (type: string) => void } {
  const listeners = new Map<string, Set<EventListener>>();
  return {
    addEventListener(type, listener) {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    dispatch(type) {
      const fakeEvent = { type } as Event;
      for (const listener of listeners.get(type) ?? []) {
        listener(fakeEvent);
      }
    },
  };
}

function createFakeVisibilityDoc(): VisibilityDocumentLike & {
  setHidden: (next: boolean) => void;
} {
  let hidden = false;
  const listeners = new Set<EventListener>();
  return {
    get hidden() {
      return hidden;
    },
    addEventListener(type, listener) {
      if (type === 'visibilitychange') listeners.add(listener);
    },
    removeEventListener(type, listener) {
      if (type === 'visibilitychange') listeners.delete(listener);
    },
    setHidden(next) {
      hidden = next;
      const fakeEvent = { type: 'visibilitychange' } as Event;
      for (const listener of listeners) {
        listener(fakeEvent);
      }
    },
  };
}

describe('createInactivityLockController (AT-CRYPTO-08)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('locks automatically once inactivity exceeds configured timeout and fires only once', async () => {
    vi.useFakeTimers();
    const target = createFakeEventTarget();
    const doc = createFakeVisibilityDoc();
    const onLock = vi.fn();

    const ctrl = createInactivityLockController({
      timeoutMs: 60_000,
      lockOnTabHidden: false,
      onLock,
      pollIntervalMs: 5_000,
      activityTarget: target,
      visibilityDocument: doc,
    });

    await vi.advanceTimersByTimeAsync(55_000);
    expect(onLock).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(5_000);
    expect(onLock).toHaveBeenCalledTimes(1);
    expect(onLock).toHaveBeenCalledWith('inactivity');

    // Subsequent ticks must not re-fire
    await vi.advanceTimersByTimeAsync(60_000);
    expect(onLock).toHaveBeenCalledTimes(1);
    ctrl.dispose();
  });

  it('resets the inactivity deadline on user interaction', async () => {
    vi.useFakeTimers();
    const target = createFakeEventTarget();
    const doc = createFakeVisibilityDoc();
    const onLock = vi.fn();

    const ctrl = createInactivityLockController({
      timeoutMs: 60_000,
      lockOnTabHidden: false,
      onLock,
      pollIntervalMs: 5_000,
      activityTarget: target,
      visibilityDocument: doc,
    });

    await vi.advanceTimersByTimeAsync(50_000);
    target.dispatch('pointerdown');

    await vi.advanceTimersByTimeAsync(50_000);
    expect(onLock).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(10_000);
    expect(onLock).toHaveBeenCalledTimes(1);
    expect(onLock).toHaveBeenCalledWith('inactivity');
    ctrl.dispose();
  });

  it('locks immediately on visibilitychange hidden when lockOnTabHidden is enabled', () => {
    vi.useFakeTimers();
    const target = createFakeEventTarget();
    const doc = createFakeVisibilityDoc();
    const onLock = vi.fn();

    const ctrl = createInactivityLockController({
      timeoutMs: 60_000,
      lockOnTabHidden: true,
      onLock,
      activityTarget: target,
      visibilityDocument: doc,
    });

    doc.setHidden(true);
    expect(onLock).toHaveBeenCalledTimes(1);
    expect(onLock).toHaveBeenCalledWith('tab_hidden');
    ctrl.dispose();
  });

  it('does not lock on visibilitychange when lockOnTabHidden is disabled', () => {
    vi.useFakeTimers();
    const target = createFakeEventTarget();
    const doc = createFakeVisibilityDoc();
    const onLock = vi.fn();

    const ctrl = createInactivityLockController({
      timeoutMs: 60_000,
      lockOnTabHidden: false,
      onLock,
      activityTarget: target,
      visibilityDocument: doc,
    });

    doc.setHidden(true);
    expect(onLock).not.toHaveBeenCalled();
    ctrl.dispose();
  });

  it('stops polling and ignores events after dispose()', async () => {
    vi.useFakeTimers();
    const target = createFakeEventTarget();
    const doc = createFakeVisibilityDoc();
    const onLock = vi.fn();

    const ctrl = createInactivityLockController({
      timeoutMs: 10_000,
      lockOnTabHidden: true,
      onLock,
      pollIntervalMs: 1_000,
      activityTarget: target,
      visibilityDocument: doc,
    });

    ctrl.dispose();
    doc.setHidden(true);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(onLock).not.toHaveBeenCalled();
  });
});

describe('createClipboardAutoClearController (AT-PROD-06)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('writes the value and clears clipboard after configured seconds while tab is focused', async () => {
    vi.useFakeTimers();
    const writes: string[] = [];
    const onCleared = vi.fn();

    const ctrl = createClipboardAutoClearController({
      writeText: async (text) => {
        writes.push(text);
      },
      hasFocus: () => true,
      onCleared,
    });

    const res = await ctrl.copyAndScheduleClear('S3cr3tPass!', 30);
    expect(res).toEqual({ scheduled: true, clearSeconds: 30 });
    expect(writes).toEqual(['S3cr3tPass!']);
    expect(ctrl.hasPendingClear()).toBe(true);

    await vi.advanceTimersByTimeAsync(29_999);
    expect(writes).toEqual(['S3cr3tPass!']);

    await vi.advanceTimersByTimeAsync(1);
    expect(writes).toEqual(['S3cr3tPass!', '']);
    expect(ctrl.hasPendingClear()).toBe(false);
    expect(onCleared).toHaveBeenCalledWith(true);
    ctrl.dispose();
  });

  it('skips overwriting clipboard when tab is unfocused when the timer fires', async () => {
    vi.useFakeTimers();
    const writes: string[] = [];
    const onCleared = vi.fn();

    const ctrl = createClipboardAutoClearController({
      writeText: async (text) => {
        writes.push(text);
      },
      hasFocus: () => false,
      onCleared,
    });

    await ctrl.copyAndScheduleClear('Account#1234', 15);
    await vi.advanceTimersByTimeAsync(15_000);

    expect(writes).toEqual(['Account#1234']);
    expect(onCleared).toHaveBeenCalledWith(false);
    expect(ctrl.hasPendingClear()).toBe(false);
    ctrl.dispose();
  });

  it('cancels prior timer and reschedules when a second secret is copied', async () => {
    vi.useFakeTimers();
    const writes: string[] = [];

    const ctrl = createClipboardAutoClearController({
      writeText: async (text) => {
        writes.push(text);
      },
      hasFocus: () => true,
    });

    await ctrl.copyAndScheduleClear('FirstSecret', 30);
    await vi.advanceTimersByTimeAsync(20_000);

    await ctrl.copyAndScheduleClear('SecondSecret', 30);
    await vi.advanceTimersByTimeAsync(15_000);
    // Still before the second copy's 30s deadline
    expect(writes).toEqual(['FirstSecret', 'SecondSecret']);

    await vi.advanceTimersByTimeAsync(15_000);
    expect(writes).toEqual(['FirstSecret', 'SecondSecret', '']);
    ctrl.dispose();
  });

  it('does not schedule a timer when clipboard auto-clear is disabled (0s)', async () => {
    vi.useFakeTimers();
    const writes: string[] = [];

    const ctrl = createClipboardAutoClearController({
      writeText: async (text) => {
        writes.push(text);
      },
      hasFocus: () => true,
    });

    const res = await ctrl.copyAndScheduleClear('UserID', 0);
    expect(res).toEqual({ scheduled: false, clearSeconds: 0 });
    expect(ctrl.hasPendingClear()).toBe(false);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(writes).toEqual(['UserID']);
    ctrl.dispose();
  });

  it('handles rejected background clipboard clear gracefully without throwing', async () => {
    vi.useFakeTimers();
    const onCleared = vi.fn();
    let callCount = 0;

    const ctrl = createClipboardAutoClearController({
      writeText: async () => {
        callCount += 1;
        if (callCount === 2) {
          throw new Error('Clipboard permission denied');
        }
      },
      hasFocus: () => true,
      onCleared,
    });

    await ctrl.copyAndScheduleClear('TempValue', 10);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(callCount).toBe(2);
    expect(ctrl.hasPendingClear()).toBe(false);
    expect(onCleared).toHaveBeenCalledWith(true);
    ctrl.dispose();
  });
});
