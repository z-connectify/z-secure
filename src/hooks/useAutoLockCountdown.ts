import { useEffect, useRef, useState } from 'react';

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;

export function formatCountdownMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Self-contained auto-lock countdown hook for display in the Vault header.
 * Listens directly to user activity events so VaultProvider never re-renders every second.
 */
export function useAutoLockCountdown(timeoutMinutes: number, active: boolean): string {
  const safeMinutes = Number.isFinite(timeoutMinutes) && timeoutMinutes > 0 ? timeoutMinutes : 5;
  const totalSeconds = Math.round(safeMinutes * 60);
  const lastActivityRef = useRef<number>(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(totalSeconds);

  useEffect(() => {
    if (!active) return;

    const resetActivity = () => {
      lastActivityRef.current = Date.now();
    };
    resetActivity();

    const tick = () => {
      const elapsedSec = Math.floor((Date.now() - lastActivityRef.current) / 1000);
      const next = Math.max(0, totalSeconds - elapsedSec);
      setRemainingSeconds((prev) => (prev === next ? prev : next));
    };

    const intervalId = window.setInterval(tick, 1000);
    for (const ev of ACTIVITY_EVENTS) {
      window.addEventListener(ev, resetActivity, { passive: true });
    }
    return () => {
      window.clearInterval(intervalId);
      for (const ev of ACTIVITY_EVENTS) {
        window.removeEventListener(ev, resetActivity);
      }
    };
  }, [active, totalSeconds]);

  return formatCountdownMmSs(remainingSeconds);
}
