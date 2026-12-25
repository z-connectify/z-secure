import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Cloud,
  Copy,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { PinKeypad } from '../components/PinKeypad';
import { GoogleSignInButton } from '../components/CommonUI';
import {
  generateRecoverySecret,
  validatePassphraseStrength,
  validatePinFormat,
} from '../services/cryptoService';
import type { VaultAuthMode } from '../types/vault';

export const OnboardingPage: React.FC = () => {
  const {
    user,
    hasVault,
    isUnlocked,
    hasDriveToken,
    driveOwnerEmail,
    connectDrive,
    initializeVault,
    signOut,
    notify,
  } = useVault();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [authMode, setAuthMode] = useState<VaultAuthMode>('pin6');
  const [pinEntry, setPinEntry] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinStage, setPinStage] = useState<'enter' | 'confirm'>('enter');

  const [passphrase, setPassphrase] = useState('');
  const [passphraseConfirm, setPassphraseConfirm] = useState('');

  const [recoveryGroups, setRecoveryGroups] = useState<string[]>([]);
  const [recoveryFormatted, setRecoveryFormatted] = useState('');
  const [challengeIndices, setChallengeIndices] = useState<[number, number]>([1, 10]);
  const [challengeA, setChallengeA] = useState('');
  const [challengeB, setChallengeB] = useState('');
  const [savedConfirmed, setSavedConfirmed] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      navigate('/auth', { replace: true });
    } else if (hasVault && isUnlocked) {
      navigate('/vault', { replace: true });
    } else if (hasVault && !isUnlocked) {
      navigate('/unlock', { replace: true });
    }
  }, [hasVault, isUnlocked, navigate, user]);

  useEffect(() => {
    if (step === 3 && !recoveryFormatted) {
      void generateRecoverySecret().then((res) => {
        setRecoveryGroups(res.groups);
        setRecoveryFormatted(res.formatted);
        setChallengeIndices([2, 11]); // 1-based group numbers 3 and 12
      });
    }
  }, [recoveryFormatted, step]);

  const handleConnectDrive = async () => {
    setBusy(true);
    setError(null);
    try {
      await connectDrive(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Drive connection failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleContinueFromCredential = () => {
    setError(null);
    if (authMode === 'pin6') {
      if (!validatePinFormat(pinEntry)) {
        setError('Enter a 6-digit numeric PIN.');
        return;
      }
      if (pinEntry !== pinConfirm) {
        setError('Master PIN entries do not match.');
        setPinConfirm('');
        return;
      }
    } else {
      const check = validatePassphraseStrength(passphrase);
      if (!check.valid) {
        setError(check.reason ?? 'Passphrase is too weak.');
        return;
      }
      if (passphrase !== passphraseConfirm) {
        setError('Passphrases do not match.');
        return;
      }
    }
    setStep(3);
  };

  const handleActivateVault = async () => {
    setError(null);
    const expectedA = recoveryGroups[challengeIndices[0]] ?? '';
    const expectedB = recoveryGroups[challengeIndices[1]] ?? '';
    if (
      challengeA.trim().toUpperCase() !== expectedA ||
      challengeB.trim().toUpperCase() !== expectedB
    ) {
      setError(
        `Verification failed. Enter Group ${challengeIndices[0] + 1} and Group ${
          challengeIndices[1] + 1
        } exactly as shown.`
      );
      return;
    }
    if (!savedConfirmed) {
      setError('Please confirm that you have stored your Recovery Key safely.');
      return;
    }

    setBusy(true);
    try {
      await initializeVault({
        secret: authMode === 'pin6' ? pinEntry : passphrase,
        authMode,
        recoverySecretFormatted: recoveryFormatted,
      });
      notify('Encrypted vault initialized.', 'success');
      navigate('/vault', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize encrypted vault.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyRecovery = async () => {
    try {
      await navigator.clipboard.writeText(recoveryFormatted);
      notify('Recovery key copied. Store it offline and clear your clipboard after saving.', 'warning');
    } catch {
      notify('Could not copy automatically. Please write down each group manually.', 'warning');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F8FAFC] dark:bg-[#07090E] text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="px-3 sm:px-6 h-11 sm:h-14 flex items-center justify-between max-w-3xl w-full mx-auto shrink-0">
        <span className="font-display font-bold text-sm sm:text-base whitespace-nowrap shrink-0">
          z-secure
        </span>
        <div className="flex items-center gap-3 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 min-w-0">
          <span className="truncate max-w-[140px] sm:max-w-[200px] font-mono">{user?.email}</span>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-3 sm:p-6">
        <div className="w-full max-w-[380px] sm:max-w-[420px] rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-4 sm:p-6 space-y-3.5 sm:space-y-4 shadow-[0_16px_48px_rgba(15,23,42,0.06)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.55)]">
          <p className="text-[11px] sm:text-xs font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
            Step {step} of 3 · Vault Setup
          </p>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 sm:p-3 text-[11px] sm:text-xs leading-snug text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {/* Step 1: Google Drive Storage Connection */}
          {step === 1 && (
            <div className="space-y-3.5 sm:space-y-4">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 sm:w-5 sm:h-5 text-blue-500 shrink-0" />
                <h1 className="font-display text-base sm:text-xl font-bold [text-wrap:balance]">
                  Connect Google Drive storage
                </h1>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                z-secure stores your encrypted <span className="font-mono text-[11px] sm:text-xs">vault.json</span>{' '}
                and up to 3 encrypted backup snapshots in your own Google Drive under a dedicated{' '}
                <span className="font-mono text-[11px] sm:text-xs">z-secure/</span> folder.
              </p>

              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#161C28] p-3 space-y-2 text-[11px] sm:text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400 shrink-0">z-secure Identity</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100 truncate">
                    {user?.email}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400 shrink-0">Drive Vault Owner</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100 truncate">
                    {hasDriveToken && driveOwnerEmail ? driveOwnerEmail : 'Not connected yet'}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 pt-1">
                {!hasDriveToken ? (
                  <GoogleSignInButton
                    onClick={() => void handleConnectDrive()}
                    disabled={busy}
                    label={busy ? 'Opening Google consent...' : 'Connect Google Drive'}
                    className="w-full"
                  />
                ) : (
                  <>
                    <div className="flex items-center gap-2 text-xs sm:text-sm text-emerald-600 dark:text-emerald-400 font-medium">
                      <Check className="w-4 h-4 shrink-0" />
                      <span className="truncate">Google Drive ready ({driveOwnerEmail})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="w-full py-2.5 px-4 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-medium transition-colors"
                    >
                      Continue to Master Key Setup
                    </button>
                  </>
                )}
              </div>

              {!hasDriveToken && (
                <p className="text-[11px] sm:text-xs leading-snug text-amber-700 dark:text-amber-400">
                  Google Drive permission is required to continue. Please connect your Drive and
                  check the <strong>✔️ Google Drive permission</strong> box on the consent screen.
                </p>
              )}
            </div>
          )}

          {/* Step 2: Master PIN or Passphrase */}
          {step === 2 && (
            <div className="space-y-3.5 sm:space-y-4">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-500 shrink-0" />
                <h1 className="font-display text-base sm:text-xl font-bold [text-wrap:balance]">
                  Set your Master unlock credential
                </h1>
              </div>

              {/* Segmented mode selector */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#161C28]">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('pin6');
                    setError(null);
                  }}
                  className={`py-2 px-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                    authMode === 'pin6'
                      ? 'bg-white dark:bg-[#10141D] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  6-Digit Master PIN
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('passphrase');
                    setError(null);
                  }}
                  className={`py-2 px-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                    authMode === 'passphrase'
                      ? 'bg-white dark:bg-[#10141D] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Stronger Passphrase
                </button>
              </div>

              {authMode === 'pin6' ? (
                <div className="space-y-3.5 sm:space-y-4">
                  <div className="rounded-xl border border-amber-500/25 bg-amber-500/8 p-2.5 sm:p-3 text-[11px] sm:text-xs leading-snug text-amber-800 dark:text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 mt-0.5 text-amber-500" />
                    <span>
                      <strong>Honest security note:</strong> A 6-digit PIN is convenient for quick
                      unlocking, but has low entropy if an attacker copies your encrypted Drive file
                      offline. Choose <strong>Stronger Passphrase</strong> above for high offline
                      resistance.
                    </span>
                  </div>

                  {pinStage === 'enter' ? (
                    <PinKeypad
                      value={pinEntry}
                      onChange={setPinEntry}
                      onComplete={() => setPinStage('confirm')}
                      label="Choose a 6-digit Master PIN"
                    />
                  ) : (
                    <div className="space-y-2.5">
                      <PinKeypad
                        value={pinConfirm}
                        onChange={setPinConfirm}
                        label="Confirm your 6-digit Master PIN"
                      />
                      <div className="text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setPinEntry('');
                            setPinConfirm('');
                            setPinStage('enter');
                          }}
                          className="text-[11px] sm:text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                          Start PIN entry over
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-[11px] sm:text-xs leading-snug text-slate-600 dark:text-slate-300">
                    Use at least 12 characters combining uppercase, lowercase, numbers, and symbols
                    for strong protection against offline guessing.
                  </p>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300">
                      Master Passphrase
                    </label>
                    <input
                      type="password"
                      value={passphrase}
                      onChange={(e) => setPassphrase(e.target.value)}
                      autoComplete="new-password"
                      className="mt-1 w-full h-10 sm:h-11 rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] px-3 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300">
                      Confirm Passphrase
                    </label>
                    <input
                      type="password"
                      value={passphraseConfirm}
                      onChange={(e) => setPassphraseConfirm(e.target.value)}
                      autoComplete="new-password"
                      className="mt-1 w-full h-10 sm:h-11 rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] px-3 text-sm font-mono"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="py-2.5 px-4 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs sm:text-sm font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleContinueFromCredential}
                  className="py-2.5 px-4 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  Continue to Recovery Key
                </button>
              </div>
            </div>
          )}

          {/* Step 3: 256-bit Recovery Key Display & Verification Challenge */}
          {step === 3 && (
            <div className="space-y-3.5 sm:space-y-4">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-500 shrink-0" />
                <h1 className="font-display text-base sm:text-xl font-bold [text-wrap:balance]">
                  Save your 256-bit Recovery Key
                </h1>
              </div>
              <p className="text-[11px] sm:text-xs leading-snug text-slate-600 dark:text-slate-300">
                Generated on your device and never stored in plaintext. If you forget your Master
                PIN or Passphrase, this is the only way to recover your vault.
              </p>

              <div className="rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] p-2.5 sm:p-3">
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 sm:gap-2">
                  {recoveryGroups.map((g, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-200 dark:border-white/8 bg-white dark:bg-[#10141D] px-2 py-1.5 flex items-center justify-between text-[11px] sm:text-xs"
                    >
                      <span className="text-slate-400 tabular-nums">{idx + 1}.</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-emerald-300">
                        {g}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-2.5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleCopyRecovery()}
                    className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy Recovery Key
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300">
                    Verify Group #{challengeIndices[0] + 1}
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={challengeA}
                    onChange={(e) => setChallengeA(e.target.value.toUpperCase())}
                    placeholder="XXXX"
                    className="mt-1 w-full h-10 rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] px-3 font-mono text-xs sm:text-sm uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300">
                    Verify Group #{challengeIndices[1] + 1}
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={challengeB}
                    onChange={(e) => setChallengeB(e.target.value.toUpperCase())}
                    placeholder="XXXX"
                    className="mt-1 w-full h-10 rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] px-3 font-mono text-xs sm:text-sm uppercase"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2 text-[11px] sm:text-xs leading-snug text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={savedConfirmed}
                  onChange={(e) => setSavedConfirmed(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-emerald-600 shrink-0"
                />
                <span>
                  I have stored this Recovery Key securely offline and understand z-secure cannot
                  reset my encryption keys if both my credential and Recovery Key are lost.
                </span>
              </label>

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setStep(2)}
                  className="py-2.5 px-4 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs sm:text-sm font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleActivateVault()}
                  className="py-2.5 px-4 inline-flex items-center gap-1.5 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-medium transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  {busy ? 'Encrypting...' : 'Create Encrypted Vault'}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
