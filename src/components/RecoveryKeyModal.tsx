import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import {
  generateRecoverySecret,
  verifyRecoverySecretForEnvelope,
  type RecoveryVerificationFailure,
} from '../services/cryptoService';

interface RecoveryKeyModalProps {
  open: boolean;
  onClose: () => void;
}

export const RecoveryKeyModal: React.FC<RecoveryKeyModalProps> = ({ open, onClose }) => {
  const { envelope } = useVault();
  if (!open || !envelope) return null;
  return <RecoveryKeyModalInner onClose={onClose} />;
};

const RecoveryKeyModalInner: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { envelope, changeCredential, notify } = useVault();
  const [tab, setTab] = useState<'status' | 'regenerate'>('status');

  // Verify existing key
  const [verifyInput, setVerifyInput] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyState, setVerifyState] = useState<'idle' | 'valid' | 'invalid'>('idle');
  const [verifyReason, setVerifyReason] = useState<RecoveryVerificationFailure | null>(null);

  // Regenerate key
  const [generated, setGenerated] = useState<{ formatted: string; groups: string[] } | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [confirmGroup, setConfirmGroup] = useState('');
  const [currentSecret, setCurrentSecret] = useState('');
  const [rotating, setRotating] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !rotating) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, rotating]);

  if (!envelope) return null;

  const recoveryActive = Boolean(!envelope.paranoidMode && envelope.wrappers.recovery);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyInput.trim()) return;
    setVerifyBusy(true);
    setVerifyState('idle');
    setVerifyReason(null);
    try {
      const res = await verifyRecoverySecretForEnvelope(envelope, verifyInput.trim());
      if (res.valid) {
        setVerifyState('valid');
      } else {
        setVerifyState('invalid');
        setVerifyReason(res.reason ?? 'unwrap_failed');
      }
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleGenerate = async () => {
    const next = await generateRecoverySecret();
    setGenerated(next);
    setCopiedKey(false);
    setConfirmGroup('');
    setRotateError(null);
  };

  const handleCopyGenerated = async () => {
    if (!generated) return;
    try {
      await navigator.clipboard.writeText(generated.formatted);
      setCopiedKey(true);
      notify('New Recovery Key copied — store it safely offline.', 'warning');
      window.setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      notify('Unable to copy automatically. Please copy the key manually.', 'warning');
    }
  };

  const handleCommitRotate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!generated) return;
    setRotateError(null);
    const expected = generated.groups[generated.groups.length - 1] ?? '';
    if (confirmGroup.trim().toUpperCase() !== expected.toUpperCase()) {
      setRotateError(`Enter the exact final checksum group (${expected}) to confirm you saved the key.`);
      return;
    }
    if (!currentSecret.trim()) {
      setRotateError('Enter your current Master PIN or passphrase to authorize rotation.');
      return;
    }
    setRotating(true);
    try {
      await changeCredential({
        currentSecret: currentSecret.trim(),
        newSecret: currentSecret.trim(),
        newAuthMode: envelope.authMode,
        newRecoverySecretFormatted: generated.formatted,
      });
      notify('New 256-bit Recovery Key activated. Previous recovery key is invalidated.', 'success');
      onClose();
    } catch (err) {
      setRotateError(err instanceof Error ? err.message : 'Master credential verification failed.');
    } finally {
      setRotating(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="recovery-modal-title"
      onClick={() => !rotating && onClose()}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md no-print"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] sm:max-w-[480px] max-h-[92dvh] rounded-2xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0E1525] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2
              id="recovery-modal-title"
              className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate"
            >
              Recovery Key
            </h2>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
              Zero-knowledge status checker &amp; key rotation
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={rotating}
            aria-label="Close recovery key modal"
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.07] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="px-4 sm:px-5 pt-3 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#090D16] border border-slate-200 dark:border-white/[0.08]">
            <button
              type="button"
              onClick={() => setTab('status')}
              className={`py-1.5 rounded-lg text-xs font-medium transition-colors ${
                tab === 'status'
                  ? 'bg-white dark:bg-[#131C2E] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Status &amp; Verify
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('regenerate');
                if (!generated) void handleGenerate();
              }}
              className={`py-1.5 rounded-lg text-xs font-medium transition-colors ${
                tab === 'regenerate'
                  ? 'bg-white dark:bg-[#131C2E] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Regenerate Key
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] p-4 sm:p-5 space-y-3">
          {tab === 'status' ? (
            <>
              <div
                className={`rounded-xl border p-4 flex items-start gap-3 text-xs ${
                  recoveryActive
                    ? 'border-emerald-600/30 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-900 dark:text-emerald-100'
                    : 'border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 text-amber-900 dark:text-amber-100'
                }`}
              >
                {recoveryActive ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <p className="font-semibold">
                    {recoveryActive
                      ? '256-bit Recovery Wrapper Active'
                      : 'Recovery Disabled (Paranoid Mode)'}
                  </p>
                  <p className="leading-relaxed opacity-90">
                    z-secure never stores your plaintext Recovery Key inside the vault, browser
                    storage, or Google Drive. Only its one-way HKDF-wrapped envelope exists.
                  </p>
                </div>
              </div>

              {recoveryActive && (
                <form onSubmit={(e) => void handleVerify(e)} className="space-y-3">
                  <div>
                    <label
                      htmlFor="rk-verify-input"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Verify your saved Recovery Key (zero-decrypt check)
                    </label>
                    <input
                      id="rk-verify-input"
                      type="text"
                      value={verifyInput}
                      onChange={(e) => {
                        setVerifyInput(e.target.value);
                        setVerifyState('idle');
                      }}
                      placeholder="Paste your 14-group recovery key..."
                      autoComplete="off"
                      spellCheck={false}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-white/[0.12] bg-slate-50 dark:bg-[#0B111E] px-3.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/35"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={verifyBusy || !verifyInput.trim()}
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors disabled:opacity-45"
                  >
                    {verifyBusy ? 'Checking...' : 'Verify Saved Key'}
                  </button>

                  {verifyState === 'valid' && (
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      Verified — this Recovery Key matches your active vault envelope.
                    </p>
                  )}
                  {verifyState === 'invalid' && (
                    <p className="text-xs font-medium text-red-700 dark:text-red-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      Invalid key ({verifyReason?.replace(/_/g, ' ') ?? 'mismatch'}). Check your backup copy.
                    </p>
                  )}
                </form>
              )}
            </>
          ) : (
            <form onSubmit={(e) => void handleCommitRotate(e)} className="space-y-4">
              <div className="rounded-xl border border-amber-500/35 bg-amber-50 dark:bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-100 leading-relaxed">
                Generating a new Recovery Key replaces the current recovery wrapper immediately on
                save. Your previous key will stop working.
              </div>

              {generated && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      New 256-bit Recovery Key
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleGenerate()}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.12] text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" />
                        New
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyGenerated()}
                        className="min-h-[34px] px-2.5 rounded-lg border border-emerald-600/35 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-500/10 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1"
                      >
                        {copiedKey ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {copiedKey ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                  <code className="block rounded-xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090D16] p-3.5 font-mono text-xs tracking-wider text-slate-900 dark:text-emerald-300 break-all leading-relaxed select-all">
                    {generated.formatted}
                  </code>
                </div>
              )}

              <div>
                <label
                  htmlFor="rk-confirm-group"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Confirm last 4-character checksum group
                </label>
                <input
                  id="rk-confirm-group"
                  type="text"
                  required
                  value={confirmGroup}
                  onChange={(e) => setConfirmGroup(e.target.value.toUpperCase())}
                  placeholder="e.g., 7K9P"
                  autoComplete="off"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-white/[0.12] bg-slate-50 dark:bg-[#0B111E] px-3.5 text-sm font-mono uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/35"
                />
              </div>

              <div>
                <label
                  htmlFor="rk-current-secret"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Current Master {envelope.authMode === 'pin6' ? 'PIN (6 digits)' : 'Passphrase'}
                </label>
                <input
                  id="rk-current-secret"
                  type="password"
                  required
                  value={currentSecret}
                  onChange={(e) => setCurrentSecret(e.target.value)}
                  placeholder="Verify identity to activate new key"
                  autoComplete="current-password"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-white/[0.12] bg-slate-50 dark:bg-[#0B111E] px-3.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/35"
                />
              </div>

              {rotateError && (
                <p role="alert" className="text-xs text-red-700 dark:text-red-300">
                  {rotateError}
                </p>
              )}

              <button
                type="submit"
                disabled={rotating || !generated}
                className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors disabled:opacity-45"
              >
                {rotating ? 'Activating New Key...' : 'Activate New Recovery Key'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
