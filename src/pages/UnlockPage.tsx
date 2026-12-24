import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, Lock, LogOut, ShieldAlert } from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { PinKeypad } from '../components/PinKeypad';
import { validatePassphraseStrength, validatePinFormat } from '../services/cryptoService';
import type { VaultAuthMode } from '../types/vault';

export const UnlockPage: React.FC = () => {
  const {
    user,
    hasVault,
    isUnlocked,
    envelope,
    driveOwnerEmail,
    throttle,
    unlockWithSecret,
    unlockWithRecovery,
    signOut,
  } = useVault();
  const navigate = useNavigate();

  const [pin, setPin] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showRecovery, setShowRecovery] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState('');
  const [newAuthMode, setNewAuthMode] = useState<VaultAuthMode>('pin6');
  const [newSecret, setNewSecret] = useState('');

  useEffect(() => {
    if (!user) {
      navigate('/auth', { replace: true });
    } else if (!hasVault) {
      navigate('/onboarding', { replace: true });
    } else if (isUnlocked) {
      navigate('/vault', { replace: true });
    }
  }, [hasVault, isUnlocked, navigate, user]);

  const authMode: VaultAuthMode = envelope?.authMode ?? 'pin6';
  const isParanoid = Boolean(envelope?.paranoidMode);

  const handleUnlock = async (secretToTry: string) => {
    setBusy(true);
    setError(null);
    try {
      await unlockWithSecret(secretToTry);
      navigate('/vault', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Incorrect PIN or passphrase.');
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newAuthMode === 'pin6' && !validatePinFormat(newSecret)) {
      setError('New Master PIN must be exactly 6 digits.');
      return;
    }
    if (newAuthMode === 'passphrase') {
      const check = validatePassphraseStrength(newSecret);
      if (!check.valid) {
        setError(check.reason ?? 'New passphrase is too weak.');
        return;
      }
    }
    setBusy(true);
    try {
      await unlockWithRecovery(recoveryInput.trim(), newSecret, newAuthMode);
      navigate('/vault', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid Recovery Key.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] relative overflow-x-hidden bg-[#F8FAFC] dark:bg-[#050508] text-slate-900 dark:text-slate-100 flex flex-col">
      <div className="pointer-events-none fixed inset-0 hidden dark:block overflow-hidden" aria-hidden="true">
        <div className="absolute -top-36 -left-32 w-[520px] h-[520px] rounded-full bg-emerald-500/[0.11] blur-[145px]" />
        <div className="absolute bottom-0 -right-32 w-[500px] h-[500px] rounded-full bg-cyan-500/[0.1] blur-[150px]" />
      </div>

      <header className="relative z-10 px-3 sm:px-6 h-11 sm:h-14 flex items-center justify-between max-w-3xl w-full mx-auto shrink-0">
        <span className="font-display font-bold tracking-[-0.02em] text-sm sm:text-base whitespace-nowrap shrink-0">
          z-secure
        </span>
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center p-3 sm:p-6">
        <div className="relative w-full max-w-[380px] sm:max-w-[420px] rounded-2xl sm:rounded-3xl border border-slate-200/90 dark:border-white/[0.11] bg-white/95 dark:bg-[#12131C]/75 backdrop-blur-2xl p-4 sm:p-6 space-y-3.5 sm:space-y-4 shadow-[0_20px_60px_rgba(15,23,42,0.08)] dark:shadow-[0_28px_85px_rgba(0,0,0,0.75)] overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none hidden dark:block absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
          />
          <div className="text-center space-y-1.5">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-gradient-to-br from-emerald-500/20 to-teal-500/10 border border-emerald-500/30 inline-flex items-center justify-center text-emerald-500 mx-auto">
              <Lock className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <h1 className="font-display text-base sm:text-xl font-bold [text-wrap:balance]">
              {showRecovery ? 'Recover your vault' : 'Unlock your encrypted vault'}
            </h1>
            <p className="text-[11px] sm:text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
              {user?.email}
              {driveOwnerEmail && driveOwnerEmail !== user?.email
                ? ` · Drive: ${driveOwnerEmail}`
                : ''}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 sm:p-3 text-[11px] sm:text-xs leading-snug text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {throttle && throttle.failedAttempts >= 3 && !showRecovery && (
            <p className="text-center text-[11px] leading-snug text-amber-600 dark:text-amber-400">
              Local unlock delay active after repeated failures ({throttle.failedAttempts} failed
              attempts on this browser).
            </p>
          )}

          {!showRecovery ? (
            <div className="space-y-3.5 sm:space-y-4">
              {authMode === 'pin6' ? (
                <PinKeypad
                  value={pin}
                  onChange={setPin}
                  onComplete={(completed) => void handleUnlock(completed)}
                  disabled={busy}
                  label={busy ? 'Deriving encryption key...' : 'Enter 6-digit Master PIN'}
                />
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleUnlock(passphrase);
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label
                      htmlFor="unlock-passphrase"
                      className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300"
                    >
                      Master Passphrase
                    </label>
                    <input
                      id="unlock-passphrase"
                      type="password"
                      required
                      autoFocus
                      autoComplete="current-password"
                      value={passphrase}
                      onChange={(e) => setPassphrase(e.target.value)}
                      className="mt-1 w-full h-10 sm:h-11 rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] px-3 font-mono text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy || !passphrase}
                    className="w-full py-2.5 px-4 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-medium transition-colors disabled:opacity-50"
                  >
                    {busy ? 'Unlocking...' : 'Unlock Vault'}
                  </button>
                </form>
              )}

              <div className="pt-3 border-t border-slate-200/80 dark:border-white/8 text-center">
                {isParanoid ? (
                  <p className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs text-amber-600 dark:text-amber-400">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    Paranoid Mode active · Recovery Key disabled
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowRecovery(true);
                      setError(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                  >
                    <KeyRound className="w-3.5 h-3.5 shrink-0" />
                    Forgot PIN? Use 256-bit Recovery Key
                  </button>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleRecoverySubmit(e)} className="space-y-3">
              <div>
                <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300">
                  256-bit Recovery Key
                </label>
                <textarea
                  rows={2}
                  required
                  value={recoveryInput}
                  onChange={(e) => setRecoveryInput(e.target.value)}
                  placeholder="XXXX-XXXX-XXXX-..."
                  className="mt-1 w-full rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] p-2.5 font-mono text-xs uppercase"
                />
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#161C28]">
                <button
                  type="button"
                  onClick={() => {
                    setNewAuthMode('pin6');
                    setNewSecret('');
                  }}
                  className={`py-2 px-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                    newAuthMode === 'pin6'
                      ? 'bg-white dark:bg-[#10141D] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  New 6-Digit PIN
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewAuthMode('passphrase');
                    setNewSecret('');
                  }}
                  className={`py-2 px-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                    newAuthMode === 'passphrase'
                      ? 'bg-white dark:bg-[#10141D] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  New Passphrase
                </button>
              </div>

              <div>
                <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300">
                  {newAuthMode === 'pin6' ? 'New 6-digit Master PIN' : 'New Passphrase (12+ chars)'}
                </label>
                <input
                  type="password"
                  required
                  maxLength={newAuthMode === 'pin6' ? 6 : 128}
                  value={newSecret}
                  onChange={(e) => setNewSecret(e.target.value)}
                  className="mt-1 w-full h-10 sm:h-11 rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] px-3 font-mono text-sm"
                />
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowRecovery(false);
                    setError(null);
                  }}
                  className="py-2.5 px-4 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs sm:text-sm font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="py-2.5 px-4 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-medium transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {busy ? 'Recovering...' : 'Recover & Reset Key'}
                </button>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};
