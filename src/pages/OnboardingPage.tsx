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
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#07090E] text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="px-4 sm:px-6 h-16 flex items-center justify-between max-w-3xl w-full mx-auto">
        <span className="font-display font-bold text-base">z-secure</span>
        <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span className="truncate max-w-[180px]">{user?.email}</span>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-6 sm:p-8">
          <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
            Step {step} of 3 · Vault Setup
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {/* Step 1: Google Drive Storage Connection */}
          {step === 1 && (
            <div className="mt-4">
              <div className="flex items-center gap-2.5">
                <Cloud className="w-5 h-5 text-blue-500" />
                <h1 className="font-display text-2xl font-bold">Connect Google Drive storage</h1>
              </div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                z-secure stores your encrypted <span className="font-mono text-xs">vault.json</span>{' '}
                and up to 3 encrypted backup snapshots in your own Google Drive under a dedicated{' '}
                <span className="font-mono text-xs">z-secure/</span> folder.
              </p>

              <div className="mt-6 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#161C28] p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">z-secure Identity</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">{user?.email}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Connected Drive Vault Owner</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">
                    {hasDriveToken && driveOwnerEmail ? driveOwnerEmail : 'Not connected yet'}
                  </span>
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-3">
                {!hasDriveToken ? (
                  <GoogleSignInButton
                    onClick={() => void handleConnectDrive()}
                    disabled={busy}
                    label="Connect Google Drive"
                    className="w-full"
                  />
                ) : (
                  <div className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400 font-medium">
                    <Check className="w-4 h-4" />
                    Google Drive ready ({driveOwnerEmail})
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="w-full min-h-[44px] rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors"
                >
                  {hasDriveToken ? 'Continue to Master Key Setup' : 'Continue Local-Only for Now'}
                </button>
              </div>

              {!hasDriveToken && (
                <p className="mt-3 text-xs text-amber-700 dark:text-amber-400">
                  Without Google Drive connected, your encrypted vault lives only in browser storage
                  and could be lost if browser data is cleared.
                </p>
              )}
            </div>
          )}

          {/* Step 2: Master PIN or Passphrase */}
          {step === 2 && (
            <div className="mt-4">
              <div className="flex items-center gap-2.5">
                <Lock className="w-5 h-5 text-emerald-500" />
                <h1 className="font-display text-2xl font-bold">Set your Master unlock credential</h1>
              </div>

              {/* Segmented mode selector */}
              <div className="mt-5 grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#161C28]">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('pin6');
                    setError(null);
                  }}
                  className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors ${
                    authMode === 'pin6'
                      ? 'bg-white dark:bg-[#10141D] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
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
                  className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors ${
                    authMode === 'passphrase'
                      ? 'bg-white dark:bg-[#10141D] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Stronger Passphrase
                </button>
              </div>

              {authMode === 'pin6' ? (
                <div className="mt-5">
                  <div className="mb-5 rounded-xl border border-amber-500/25 bg-amber-500/8 p-3.5 text-xs leading-relaxed text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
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
                    <div>
                      <PinKeypad
                        value={pinConfirm}
                        onChange={setPinConfirm}
                        label="Confirm your 6-digit Master PIN"
                      />
                      <div className="mt-4 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setPinEntry('');
                            setPinConfirm('');
                            setPinStage('enter');
                          }}
                          className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                        >
                          Start PIN entry over
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-5 space-y-4">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Use at least 12 characters combining uppercase, lowercase, numbers, and symbols
                    for strong protection against offline guessing.
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Master Passphrase
                    </label>
                    <input
                      type="password"
                      value={passphrase}
                      onChange={(e) => setPassphrase(e.target.value)}
                      autoComplete="new-password"
                      className="mt-1.5 w-full min-h-[44px] rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] px-3.5 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Confirm Passphrase
                    </label>
                    <input
                      type="password"
                      value={passphraseConfirm}
                      onChange={(e) => setPassphraseConfirm(e.target.value)}
                      autoComplete="new-password"
                      className="mt-1.5 w-full min-h-[44px] rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] px-3.5 text-sm font-mono"
                    />
                  </div>
                </div>
              )}

              <div className="mt-6 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="min-h-[44px] px-4 rounded-[10px] border border-slate-200 dark:border-white/10 text-sm font-medium"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleContinueFromCredential}
                  className="min-h-[44px] px-5 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium"
                >
                  Continue to Recovery Key
                </button>
              </div>
            </div>
          )}

          {/* Step 3: 256-bit Recovery Key Display & Verification Challenge */}
          {step === 3 && (
            <div className="mt-4">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-emerald-500" />
                <h1 className="font-display text-2xl font-bold">Save your 256-bit Recovery Key</h1>
              </div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                This random 256-bit key is generated on your device and never stored in plaintext. If
                you forget your Master PIN or Passphrase, this is the only way to recover your
                vault.
              </p>

              <div className="mt-5 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] p-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {recoveryGroups.map((g, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-200 dark:border-white/8 bg-white dark:bg-[#10141D] px-2.5 py-2 flex items-center justify-between text-xs"
                    >
                      <span className="text-slate-400 tabular-nums">{idx + 1}.</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-emerald-300">
                        {g}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleCopyRecovery()}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy Recovery Key
                  </button>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Verify Group #{challengeIndices[0] + 1}
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={challengeA}
                    onChange={(e) => setChallengeA(e.target.value.toUpperCase())}
                    placeholder="XXXX"
                    className="mt-1.5 w-full min-h-[44px] rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] px-3.5 font-mono text-sm uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Verify Group #{challengeIndices[1] + 1}
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={challengeB}
                    onChange={(e) => setChallengeB(e.target.value.toUpperCase())}
                    placeholder="XXXX"
                    className="mt-1.5 w-full min-h-[44px] rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] px-3.5 font-mono text-sm uppercase"
                  />
                </div>
              </div>

              <label className="mt-4 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={savedConfirmed}
                  onChange={(e) => setSavedConfirmed(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-emerald-600"
                />
                <span>
                  I have stored this Recovery Key securely offline and understand z-secure cannot
                  reset my encryption keys if both my credential and Recovery Key are lost.
                </span>
              </label>

              <div className="mt-6 flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setStep(2)}
                  className="min-h-[44px] px-4 rounded-[10px] border border-slate-200 dark:border-white/10 text-sm font-medium"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleActivateVault()}
                  className="min-h-[44px] px-5 inline-flex items-center gap-2 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium disabled:opacity-50"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {busy ? 'Encrypting Vault...' : 'Create Encrypted Vault'}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
