import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CloudOff,
  Copy,
  Eye,
  EyeOff,
  Info,
  RefreshCw,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import type { StorageHealthState } from '../types/vault';
import type { ToastNotice } from '../context/VaultContext';

export const GoogleSignInButton: React.FC<{
  onClick: () => void;
  disabled?: boolean;
  label?: string;
  className?: string;
}> = ({ onClick, disabled, label = 'Sign in with Google', className = '' }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`gsi-material-button ${className}`}
  >
    <svg viewBox="0 0 48 48" className="w-5 h-5 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
    <span className="whitespace-nowrap">{label}</span>
  </button>
);

export const SensitiveFieldRow: React.FC<{
  label: string;
  value: string;
  maskedPreview?: string;
  onCopy: (label: string, value: string) => void;
  autoRemaskMs?: number;
}> = ({ label, value, maskedPreview, onCopy, autoRemaskMs = 20_000 }) => {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!revealed) return;
    const t = window.setTimeout(() => setRevealed(false), autoRemaskMs);
    return () => window.clearTimeout(t);
  }, [revealed, autoRemaskMs]);

  if (!value) return null;

  const handleCopy = () => {
    onCopy(label, value);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="flex items-center justify-between gap-4 py-3.5 border-b border-slate-200/80 dark:border-white/[0.08] last:border-b-0">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
          <AnimatePresence>
            {copied && (
              <motion.span
                initial={{ opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -4 }}
                transition={{ duration: 0.16 }}
                className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400"
              >
                Copied
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <p className="mt-1 font-mono text-[15px] tracking-wider text-slate-900 dark:text-slate-100 break-all">
          {revealed ? value : maskedPreview ?? '••••••••••••'}
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <motion.button
          type="button"
          whileTap={{ scale: 0.93 }}
          onClick={() => setRevealed((r) => !r)}
          aria-pressed={revealed}
          aria-label={revealed ? `Hide ${label}` : `Reveal ${label}`}
          className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border transition-colors ${
            revealed
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
              : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
          }`}
        >
          {revealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </motion.button>
        <motion.button
          type="button"
          whileTap={{ scale: 0.93 }}
          onClick={handleCopy}
          aria-label={`Copy ${label}`}
          className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border transition-colors ${
            copied
              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
              : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
          }`}
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
        </motion.button>
      </div>
    </div>
  );
};

export function getHealthPresentation(health: StorageHealthState): {
  label: string;
  description: string;
  tone: 'success' | 'warning' | 'danger' | 'neutral';
  Icon: React.FC<{ className?: string }>;
} {
  switch (health) {
    case 'HEALTHY':
      return {
        label: 'Synced to Google Drive',
        description: 'Latest encrypted vault is confirmed saved in your Google Drive.',
        tone: 'success',
        Icon: CheckCircle2,
      };
    case 'LOW_STORAGE':
      return {
        label: 'Google Storage Nearly Full',
        description: 'Your Google Drive quota is above 90%. Free space to keep cloud sync uninterrupted.',
        tone: 'warning',
        Icon: AlertTriangle,
      };
    case 'STORAGE_FULL':
      return {
        label: 'Google Storage Full',
        description:
          'Cloud upload blocked by Drive quota. Your changes remain safely encrypted locally and your existing remote vault was not deleted.',
        tone: 'danger',
        Icon: ShieldAlert,
      };
    case 'PERMISSION_REQUIRED':
      return {
        label: 'Google Drive Not Connected',
        description:
          'Connect Google Drive to sync encrypted backups. Until connected, changes exist only in local browser storage.',
        tone: 'warning',
        Icon: CloudOff,
      };
    case 'AUTHENTICATION_EXPIRED':
      return {
        label: 'Drive Session Expired',
        description: 'Reconnect your Google account to resume cloud sync. Local encrypted changes are preserved.',
        tone: 'danger',
        Icon: RefreshCw,
      };
    case 'NETWORK_UNAVAILABLE':
      return {
        label: 'Offline Mode',
        description: 'You can still view and edit your local encrypted vault. Cloud sync will resume once online.',
        tone: 'neutral',
        Icon: WifiOff,
      };
    case 'RATE_LIMITED':
      return {
        label: 'Drive Rate Limited',
        description: 'Google Drive temporarily throttled requests. Pending encrypted edits are queued locally.',
        tone: 'warning',
        Icon: AlertTriangle,
      };
    case 'SYNC_PENDING':
      return {
        label: 'Saved Locally · Sync Pending',
        description:
          'Changes are encrypted on this device and awaiting confirmed upload to Google Drive. Clearing browser data before sync could lose unsynced edits.',
        tone: 'warning',
        Icon: RefreshCw,
      };
    case 'SYNC_CONFLICT':
      return {
        label: 'Sync Conflict Detected',
        description:
          'Both your local cache and Google Drive vault changed independently. Review and choose how to merge safely.',
        tone: 'danger',
        Icon: AlertTriangle,
      };
    case 'SYNC_FAILED':
      return {
        label: 'Cloud Sync Failed',
        description:
          'The last upload did not complete. Local encrypted changes are preserved and remote backups were not removed.',
        tone: 'danger',
        Icon: ShieldAlert,
      };
    default:
      return {
        label: 'Storage Status Unknown',
        description:
          'Google Drive storage capacity could not be verified under current permissions. Local encrypted access remains unaffected.',
        tone: 'neutral',
        Icon: Info,
      };
  }
}

const ConfirmModalBody: React.FC<{
  title: string;
  description: string;
  confirmLabel: string;
  destructive: boolean;
  requireTypedPhrase?: string;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}> = ({
  title,
  description,
  confirmLabel,
  destructive,
  requireTypedPhrase,
  onConfirm,
  onCancel,
}) => {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onCancel]);

  const canConfirm = !requireTypedPhrase || typed.trim() === requireTypedPhrase;

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] max-h-[92dvh] rounded-2xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0E1525] shadow-2xl overflow-hidden flex flex-col p-4 sm:p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 id="confirm-modal-title" className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Close dialog"
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.07] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">{description}</p>
        {requireTypedPhrase && (
          <div className="mt-3">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Type <span className="font-mono font-semibold text-slate-900 dark:text-white">{requireTypedPhrase}</span> to confirm
            </label>
            <input
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-white/[0.12] bg-slate-50 dark:bg-[#0B111E] px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/35"
            />
          </div>
        )}
        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-white/[0.12] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={!canConfirm || busy}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold text-white transition-colors whitespace-nowrap disabled:opacity-45 ${
              destructive
                ? 'bg-red-600 hover:bg-red-500'
                : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export const ConfirmModal: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  requireTypedPhrase?: string;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}> = ({
  open,
  title,
  description,
  confirmLabel,
  destructive = false,
  requireTypedPhrase,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;
  return (
    <ConfirmModalBody
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      destructive={destructive}
      requireTypedPhrase={requireTypedPhrase}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
};

const ToastCountdownBadge: React.FC<{ expiresAtMs: number }> = ({ expiresAtMs }) => {
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000))
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000));
      setSecondsLeft((prev) => (prev === next ? prev : next));
    }, 500);
    return () => window.clearInterval(id);
  }, [expiresAtMs]);

  return (
    <span className="ml-1 font-mono font-semibold tabular-nums text-emerald-400">
      {secondsLeft}s
    </span>
  );
};

export const ToastStack: React.FC<{
  toasts: ToastNotice[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div
      className="fixed bottom-20 md:bottom-6 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] no-print"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm backdrop-blur-md shadow-xl ${
            t.tone === 'danger'
              ? 'border-red-500/30 bg-red-950/92 text-red-100'
              : t.tone === 'warning'
                ? 'border-amber-500/30 bg-amber-950/92 text-amber-100'
                : t.tone === 'success'
                  ? 'border-emerald-500/30 bg-emerald-950/92 text-emerald-100'
                  : 'border-slate-200 dark:border-white/12 bg-white/95 dark:bg-[#111827]/95 text-slate-900 dark:text-slate-100'
          }`}
        >
          <p className="leading-snug text-xs sm:text-sm">
            {t.message}
            {typeof t.countdownExpiresAtMs === 'number' && (
              <ToastCountdownBadge expiresAtMs={t.countdownExpiresAtMs} />
            )}
          </p>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Dismiss notification"
            className="shrink-0 opacity-75 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
};
