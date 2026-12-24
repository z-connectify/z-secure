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
    <div className="min-h-screen relative overflow-hidden bg-[#F8FAFC] dark:bg-[#050508] text-slate-900 dark:text-slate-100 flex flex-col">
      <div className="pointer-events-none fixed inset-0 hidden dark:block overflow-hidden" aria-hidden="true">
        <div className="absolute -top-36 -left-32 w-[520px] h-[520px] rounded-full bg-emerald-500/[0.11] blur-[145px]" />
        <div className="absolute bottom-0 -right-32 w-[500px] h-[500px] rounded-full bg-cyan-500/[0.1] blur-[150px]" />
      </div>

      <header className="relative z-10 px-4 sm:px-6 h-16 flex items-center justify-between max-w-3xl w-full mx-auto">
        <span className="font-display font-bold tracking-[-0.02em] text-base">z-secure</span>
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
        <div className="relative w-full max-w-md rounded-3xl border border-slate-200/90 dark:border-white/[0.11] bg-white/95 dark:bg-[#12131C]/75 backdrop-blur-2xl p-6 sm:p-8 shadow-[0_20px_60px_rgba(15,23,42,0.08)] dark:shadow-[0_28px_85px_rgba(0,0,0,0.75)] overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none hidden dark:block absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
          />
          <div className="text-center">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500/20 to-teal-500/10 border border-emerald-500/30 inline-flex items-center justify-center text-emerald-500 mx-auto">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="mt-4 font-display text-xl font-bold">
              {showRecovery ? 'Recover your vault' : 'Unlock your encrypted vault'}
            </h1>
            <p className="mt-1.5 text-xs font-mono text-slate-500 dark:text-slate-400">
              {user?.email}
              {driveOwnerEmail && driveOwnerEmail !== user?.email
                ? ` · Drive: ${driveOwnerEmail}`
                : ''}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {throttle && throttle.failedAttempts >= 3 && !showRecovery && (
            <p className="mt-3 text-center text-[11px] text-amber-600 dark:text-amber-400">
              Local unlock delay active after repeated failures ({throttle.failedAttempts} failed
              attempts on this browser).
            </p>
          )}

          {!showRecovery ? (
            <div className="mt-6">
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
                  className="space-y-4"
                >
                  <div>
                    <label
                      htmlFor="unlock-passphrase"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-300"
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
                      className="mt-1.5 w-full min-h-[44px] rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] px-3.5 font-mono text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy || !passphrase}
                    className="w-full min-h-[44px] rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium disabled:opacity-50"
                  >
                    {busy ? 'Unlocking...' : 'Unlock Vault'}
                  </button>
                </form>
              )}

              <div className="mt-6 pt-5 border-t border-slate-200/80 dark:border-white/8 text-center">
                {isParanoid ? (
                  <p className="inline-flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    Paranoid Mode active · Recovery Key disabled
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowRecovery(true);
                      setError(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Forgot PIN? Use 256-bit Recovery Key
                  </button>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleRecoverySubmit(e)} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  256-bit Recovery Key
                </label>
                <textarea
                  rows={3}
                  required
                  value={recoveryInput}
                  onChange={(e) => setRecoveryInput(e.target.value)}
                  placeholder="XXXX-XXXX-XXXX-..."
                  className="mt-1.5 w-full rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] p-3 font-mono text-xs uppercase"
                />
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#161C28]">
                <button
                  type="button"
                  onClick={() => {
                    setNewAuthMode('pin6');
                    setNewSecret('');
                  }}
                  className={`min-h-[36px] rounded-lg text-xs font-medium ${
                    newAuthMode === 'pin6'
                      ? 'bg-white dark:bg-[#10141D] text-slate-900 dark:text-white'
                      : 'text-slate-500'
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
                  className={`min-h-[36px] rounded-lg text-xs font-medium ${
                    newAuthMode === 'passphrase'
                      ? 'bg-white dark:bg-[#10141D] text-slate-900 dark:text-white'
                      : 'text-slate-500'
                  }`}
                >
                  New Passphrase
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {newAuthMode === 'pin6' ? 'New 6-digit Master PIN' : 'New Passphrase (12+ chars)'}
                </label>
                <input
                  type="password"
                  required
                  maxLength={newAuthMode === 'pin6' ? 6 : 128}
                  value={newSecret}
                  onChange={(e) => setNewSecret(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] px-3.5 font-mono text-sm"
                />
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowRecovery(false);
                    setError(null);
                  }}
                  className="min-h-[44px] px-4 rounded-[10px] border border-slate-200 dark:border-white/10 text-sm font-medium"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[44px] px-5 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium disabled:opacity-50"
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
