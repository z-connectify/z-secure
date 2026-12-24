import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Lock,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { useTheme } from '../hooks/useTheme';
import { useSyncStatus } from '../hooks/useSyncStatus';
import { ConfirmModal } from '../components/CommonUI';
import { SyncStatusPill } from '../components/SyncStatusPill';
import { PWAInstallButton } from '../components/PWAInstallButton';
import {
  generateRecoverySecret,
  validatePassphraseStrength,
  validatePinFormat,
  verifyRecoverySecretForEnvelope,
  type RecoveryVerificationFailure,
} from '../services/cryptoService';
import { deleteMemberRecord, updateMemberDisplayName } from '../services/firebaseClient';
import type { ThemePreference, VaultAuthMode, VaultEncryptedSettings } from '../types/vault';

export const SettingsPage: React.FC = () => {
  const {
    user,
    envelope,
    vaultPayload,
    diagnostics,
    hasDriveToken,
    commitVaultUpdate,
    changeCredential,
    rotateVaultMek,
    lockVault,
    signOut,
    wipeLocalCache,
    deleteRemoteVault,
    notify,
  } = useVault();

  const { theme, setTheme } = useTheme();

  // Profile state
  const [displayName, setDisplayName] = useState(
    user?.displayName || user?.email?.split('@')[0] || ''
  );
  const [savingProfile, setSavingProfile] = useState(false);

  // Change PIN / Passphrase state
  const [currentSecret, setCurrentSecret] = useState('');
  const [newAuthMode, setNewAuthMode] = useState<VaultAuthMode>(envelope?.authMode ?? 'pin6');
  const [newSecret, setNewSecret] = useState('');
  const [confirmNewSecret, setConfirmNewSecret] = useState('');
  const [changingCred, setChangingCred] = useState(false);
  const [credError, setCredError] = useState<string | null>(null);

  // Test Recovery Key state
  const [testRecInput, setTestRecInput] = useState('');
  const [testRecStatus, setTestRecStatus] = useState<'idle' | 'valid' | 'invalid'>('idle');
  const [testRecError, setTestRecError] = useState<RecoveryVerificationFailure | null>(null);
  const [testingRec, setTestingRec] = useState(false);

  // Rotate / Re-enable Recovery Key state
  const [generatedKey, setGeneratedKey] = useState<{ formatted: string; groups: string[] } | null>(
    null
  );
  const [rotateCurrentSecret, setRotateCurrentSecret] = useState('');
  const [rotateVerifyGroup, setRotateVerifyGroup] = useState('');
  const [rotatingKey, setRotatingKey] = useState(false);

  // Paranoid Mode activation state (Screen 12)
  const [showParanoidFlow, setShowParanoidFlow] = useState(false);
  const [pCheck1, setPCheck1] = useState(false);
  const [pCheck2, setPCheck2] = useState(false);
  const [pCheck3, setPCheck3] = useState(false);
  const [pPhrase, setPPhrase] = useState('');
  const [pCurrentSecret, setPCurrentSecret] = useState('');
  const [enablingParanoid, setEnablingParanoid] = useState(false);

  // Full MEK Rotation state (CRYPTO-005 compromise recovery)
  const [mekRotateOpen, setMekRotateOpen] = useState(false);
  const [mekGeneratedRecovery, setMekGeneratedRecovery] = useState<{
    formatted: string;
    groups: string[];
  } | null>(null);
  const [mekCurrentSecret, setMekCurrentSecret] = useState('');
  const [mekVerifyGroup, setMekVerifyGroup] = useState('');
  const [rotatingMek, setRotatingMek] = useState(false);

  // Danger Zone modals
  const [modalAction, setModalAction] = useState<'wipe_local' | 'delete_drive' | 'delete_member' | null>(
    null
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !displayName.trim()) return;
    setSavingProfile(true);
    try {
      await updateMemberDisplayName(user.uid, displayName.trim());
      notify('Directory display name updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update display name.', 'danger');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdateSettings = async (patch: Partial<VaultEncryptedSettings>) => {
    try {
      await commitVaultUpdate((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
      notify('Security preferences encrypted and saved.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update settings.', 'danger');
    }
  };

  const handleChangeCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredError(null);
    if (!currentSecret.trim()) {
      setCredError('Enter your current Master PIN or passphrase.');
      return;
    }
    if (newAuthMode === 'pin6') {
      if (!validatePinFormat(newSecret)) {
        setCredError('New Master PIN must be exactly 6 numeric digits.');
        return;
      }
    } else {
      const strength = validatePassphraseStrength(newSecret);
      if (!strength.valid) {
        setCredError(strength.reason ?? 'Passphrase is too weak.');
        return;
      }
    }
    if (newSecret !== confirmNewSecret) {
      setCredError('New credential confirmation does not match.');
      return;
    }

    setChangingCred(true);
    try {
      await changeCredential({
        currentSecret: currentSecret.trim(),
        newSecret: newSecret.trim(),
        newAuthMode,
      });
      setCurrentSecret('');
      setNewSecret('');
      setConfirmNewSecret('');
      notify('Master credential updated (MEK rewrapped without rewriting records).', 'success');
    } catch (err) {
      setCredError(
        err instanceof Error ? err.message : 'Current PIN/passphrase was incorrect.'
      );
    } finally {
      setChangingCred(false);
    }
  };

  const handleTestRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!envelope || !testRecInput.trim()) return;
    setTestingRec(true);
    setTestRecStatus('idle');
    setTestRecError(null);
    try {
      const result = await verifyRecoverySecretForEnvelope(envelope, testRecInput.trim());
      if (result.valid) {
        setTestRecStatus('valid');
      } else {
        setTestRecStatus('invalid');
        setTestRecError(result.reason ?? 'unwrap_failed');
      }
    } finally {
      setTestingRec(false);
    }
  };

  const handleGenerateNewRecovery = async () => {
    const gen = await generateRecoverySecret();
    setGeneratedKey(gen);
    setRotateVerifyGroup('');
    setRotateCurrentSecret('');
  };

  const handleCommitRotatedRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!generatedKey || !envelope || !rotateCurrentSecret.trim()) return;
    if (rotateVerifyGroup.trim().toUpperCase() !== generatedKey.groups[13]) {
      notify('Please enter the exact last 4-character checksum group to confirm.', 'warning');
      return;
    }
    setRotatingKey(true);
    try {
      await changeCredential({
        currentSecret: rotateCurrentSecret.trim(),
        newSecret: rotateCurrentSecret.trim(),
        newAuthMode: envelope.authMode,
        newRecoverySecretFormatted: generatedKey.formatted,
      });
      setGeneratedKey(null);
      setRotateCurrentSecret('');
      setRotateVerifyGroup('');
      notify(
        envelope.paranoidMode
          ? 'Paranoid Mode disabled and new 256-bit Recovery Key activated.'
          : 'Recovery Key rotated. Previous recovery key is no longer valid.',
        'success'
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Current Master PIN/passphrase was incorrect.',
        'danger'
      );
    } finally {
      setRotatingKey(false);
    }
  };

  const handleEnableParanoidMode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!envelope || !pCheck1 || !pCheck2 || !pCheck3 || pPhrase.trim() !== 'DISABLE RECOVERY') {
      return;
    }
    setEnablingParanoid(true);
    try {
      await changeCredential({
        currentSecret: pCurrentSecret.trim(),
        newSecret: pCurrentSecret.trim(),
        newAuthMode: envelope.authMode,
        newRecoverySecretFormatted: null,
      });
      setShowParanoidFlow(false);
      setPCheck1(false);
      setPCheck2(false);
      setPCheck3(false);
      setPPhrase('');
      setPCurrentSecret('');
      notify('Paranoid Mode activated. Recovery wrapper permanently removed.', 'warning');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Current Master PIN/passphrase was incorrect.',
        'danger'
      );
    } finally {
      setEnablingParanoid(false);
    }
  };

  const handleStartMekRotation = async () => {
    setMekRotateOpen(true);
    setMekCurrentSecret('');
    setMekVerifyGroup('');
    if (!envelope?.paranoidMode) {
      const gen = await generateRecoverySecret();
      setMekGeneratedRecovery(gen);
    } else {
      setMekGeneratedRecovery(null);
    }
  };

  const handleCommitMekRotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!envelope || !mekCurrentSecret.trim()) return;
    if (!envelope.paranoidMode) {
      if (!mekGeneratedRecovery || mekVerifyGroup.trim().toUpperCase() !== mekGeneratedRecovery.groups[13]) {
        notify('Confirm the exact Group 14 checksum of your new Recovery Key first.', 'warning');
        return;
      }
    }
    setRotatingMek(true);
    try {
      await rotateVaultMek({
        currentSecret: mekCurrentSecret.trim(),
        newRecoverySecretFormatted: envelope.paranoidMode ? null : mekGeneratedRecovery!.formatted,
      });
      setMekRotateOpen(false);
      setMekGeneratedRecovery(null);
      setMekCurrentSecret('');
      setMekVerifyGroup('');
      notify(
        'Master Encryption Key (MEK) rotated and entire vault re-encrypted with a fresh 256-bit key.',
        'success'
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Current Master PIN/passphrase was incorrect.',
        'danger'
      );
    } finally {
      setRotatingMek(false);
    }
  };

  const settings = vaultPayload?.settings;
  const syncStatus = useSyncStatus();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Vault Security &amp; Settings
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage your Master credential, Recovery Key, Paranoid Mode, auto-lock timers, and device
            storage.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <SyncStatusPill />
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            v{syncStatus.localVersion || envelope?.revision || 0}
          </span>
          <span aria-hidden="true">·</span>
          <span>AES-256-GCM encrypted</span>
          {syncStatus.lastSyncedAt && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Synced{' '}
                {new Date(syncStatus.lastSyncedAt).toLocaleString([], {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>Zero financial data on external servers</span>
        </div>
      </div>

      {/* 1. Profile & Minimal Directory */}
      <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <User className="w-5 h-5 text-emerald-500" />
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Profile &amp; Account Identity
          </h3>
        </div>
        <form onSubmit={(e) => void handleSaveProfile(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Signed-in Email
            </label>
            <p className="mt-1.5 font-mono text-sm text-slate-900 dark:text-white py-2">
              {user?.email}
            </p>
          </div>
          <div>
            <label
              htmlFor="settings-display-name"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Directory Display Name (only profile field in Firestore; sync uses version/timestamp only)
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="settings-display-name"
                type="text"
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="flex-1 rounded-[10px] border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#161C28] px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={savingProfile || !displayName.trim()}
                className="min-h-[40px] px-4 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium disabled:opacity-45"
              >
                {savingProfile ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* 2. Auto-Lock, Clipboard & Expiry Preferences (encrypted inside vault) */}
      {settings && (
        <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <Lock className="w-5 h-5 text-emerald-500" />
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Auto-Lock &amp; Privacy Controls
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Inactivity Auto-Lock
              </label>
              <select
                value={settings.inactivityTimeoutMinutes}
                onChange={(e) =>
                  void handleUpdateSettings({
                    inactivityTimeoutMinutes: Number(e.target.value) as 1 | 5 | 10 | 15 | 30,
                  })
                }
                className="mt-1.5 w-full rounded-[10px] border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#161C28] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              >
                <option value={1}>1 minute</option>
                <option value={5}>5 minutes (Recommended)</option>
                <option value={10}>10 minutes</option>
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Best-Effort Clipboard Clear
              </label>
              <select
                value={settings.clipboardClearSeconds}
                onChange={(e) =>
                  void handleUpdateSettings({
                    clipboardClearSeconds: Number(e.target.value) as 0 | 15 | 30 | 60,
                  })
                }
                className="mt-1.5 w-full rounded-[10px] border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#161C28] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              >
                <option value={15}>15 seconds</option>
                <option value={30}>30 seconds (Default)</option>
                <option value={60}>60 seconds</option>
                <option value={0}>Disabled</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Card Expiry Reminder Window
              </label>
              <select
                value={settings.expiryReminderDays}
                onChange={(e) =>
                  void handleUpdateSettings({
                    expiryReminderDays: Number(e.target.value) as 30 | 60 | 90,
                  })
                }
                className="mt-1.5 w-full rounded-[10px] border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#161C28] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              >
                <option value={30}>30 days before expiry</option>
                <option value={60}>60 days before expiry</option>
                <option value={90}>90 days before expiry</option>
              </select>
            </div>
          </div>

          <label className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 dark:border-white/8 bg-slate-50 dark:bg-[#161C28] p-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Lock immediately when switching browser tabs
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Purges the unwrapped vault key from memory as soon as this tab loses visibility.
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.lockOnTabHidden}
              onChange={(e) => void handleUpdateSettings({ lockOnTabHidden: e.target.checked })}
              className="h-5 w-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
          </label>
        </section>
      )}

      {/* 3. Change Master PIN / Upgrade to Passphrase */}
      <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <KeyRound className="w-5 h-5 text-emerald-500" />
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Master Unlock Credential
          </h3>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Current mode:{' '}
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
            {envelope?.authMode === 'passphrase' ? 'Strong Passphrase' : '6-Digit Master PIN'}
          </span>{' '}
          · PBKDF2-HMAC-SHA-256 ({envelope?.wrappers.primary.kdf.iterations.toLocaleString()}{' '}
          iterations). Changing your credential rewraps the MEK cleanly without re-encrypting every
          record.
        </p>

        <form onSubmit={(e) => void handleChangeCredential(e)} className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setNewAuthMode('pin6');
                setNewSecret('');
                setConfirmNewSecret('');
              }}
              className={`min-h-[38px] px-3.5 rounded-[10px] text-xs font-medium transition-colors ${
                newAuthMode === 'pin6'
                  ? 'bg-emerald-600 text-white'
                  : 'border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
              }`}
            >
              6-Digit PIN Mode
            </button>
            <button
              type="button"
              onClick={() => {
                setNewAuthMode('passphrase');
                setNewSecret('');
                setConfirmNewSecret('');
              }}
              className={`min-h-[38px] px-3.5 rounded-[10px] text-xs font-medium transition-colors ${
                newAuthMode === 'passphrase'
                  ? 'bg-emerald-600 text-white'
                  : 'border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
              }`}
            >
              Strong Passphrase Mode (Recommended)
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Current PIN / Passphrase
              </label>
              <input
                type="password"
                value={currentSecret}
                onChange={(e) => setCurrentSecret(e.target.value)}
                autoComplete="current-password"
                className="mt-1.5 w-full rounded-[10px] border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#161C28] px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                {newAuthMode === 'pin6' ? 'New 6-Digit PIN' : 'New Passphrase (12+ chars)'}
              </label>
              <input
                type="password"
                inputMode={newAuthMode === 'pin6' ? 'numeric' : 'text'}
                maxLength={newAuthMode === 'pin6' ? 6 : 128}
                value={newSecret}
                onChange={(e) =>
                  setNewSecret(
                    newAuthMode === 'pin6' ? e.target.value.replace(/\D/g, '') : e.target.value
                  )
                }
                autoComplete="new-password"
                className="mt-1.5 w-full rounded-[10px] border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#161C28] px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Confirm New Credential
              </label>
              <input
                type="password"
                inputMode={newAuthMode === 'pin6' ? 'numeric' : 'text'}
                maxLength={newAuthMode === 'pin6' ? 6 : 128}
                value={confirmNewSecret}
                onChange={(e) =>
                  setConfirmNewSecret(
                    newAuthMode === 'pin6' ? e.target.value.replace(/\D/g, '') : e.target.value
                  )
                }
                autoComplete="new-password"
                className="mt-1.5 w-full rounded-[10px] border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#161C28] px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {credError && <p className="text-xs text-red-600 dark:text-red-400">{credError}</p>}

          <button
            type="submit"
            disabled={changingCred}
            className="min-h-[42px] px-5 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors disabled:opacity-45"
          >
            {changingCred ? 'Rewrapping Vault Key...' : 'Update Master Credential'}
          </button>
        </form>

        {/* Full MEK Rotation (Compromise Recovery) */}
        <div className="pt-4 border-t border-slate-200/80 dark:border-white/8 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Full Master Encryption Key (MEK) Rotation
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Use if you suspect an old backup or device was exposed. Generates a brand-new
                256-bit AES-GCM vault key, re-encrypts all records with a fresh IV, and replaces
                the Recovery Key.
              </p>
            </div>
            {!mekRotateOpen && (
              <button
                type="button"
                onClick={() => void handleStartMekRotation()}
                className="min-h-[40px] px-4 inline-flex items-center gap-2 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Rotate Vault Encryption Key
              </button>
            )}
          </div>

          {mekRotateOpen && (
            <form
              onSubmit={(e) => void handleCommitMekRotation(e)}
              className="rounded-2xl border border-amber-500/35 bg-slate-50 dark:bg-[#161C28] p-4 space-y-4"
            >
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                {envelope?.paranoidMode
                  ? 'Confirm your current Master credential to re-encrypt the vault with a brand-new 256-bit MEK (Paranoid Mode remains active).'
                  : 'Save this brand-new 256-bit Recovery Key offline before rotating the vault encryption key (your previous Recovery Key will stop working):'}
              </p>

              {!envelope?.paranoidMode && mekGeneratedRecovery && (
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 font-mono text-xs">
                  {mekGeneratedRecovery.groups.map((grp, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] px-2 py-1.5 text-center"
                    >
                      <span className="text-[10px] text-slate-400 mr-1">{idx + 1}.</span>
                      <span className="font-semibold text-slate-900 dark:text-white">{grp}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {!envelope?.paranoidMode && (
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-400">
                      Confirm New Group 14 (Checksum)
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      value={mekVerifyGroup}
                      onChange={(e) => setMekVerifyGroup(e.target.value.toUpperCase())}
                      placeholder="4 characters"
                      className="mt-1 w-full rounded-[10px] border border-slate-300 dark:border-white/15 bg-white dark:bg-[#10141D] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400">
                    Current Master PIN / Passphrase
                  </label>
                  <input
                    type="password"
                    value={mekCurrentSecret}
                    onChange={(e) => setMekCurrentSecret(e.target.value)}
                    className="mt-1 w-full rounded-[10px] border border-slate-300 dark:border-white/15 bg-white dark:bg-[#10141D] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={
                    rotatingMek ||
                    !mekCurrentSecret.trim() ||
                    (!envelope?.paranoidMode && mekVerifyGroup.length !== 4)
                  }
                  className="min-h-[40px] px-4 rounded-[10px] bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium disabled:opacity-45"
                >
                  {rotatingMek ? 'Rotating MEK & Re-Encrypting...' : 'Rotate MEK & Re-Encrypt Vault'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMekRotateOpen(false);
                    setMekGeneratedRecovery(null);
                  }}
                  className="min-h-[40px] px-3 rounded-[10px] text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* 4. Recovery Key & Paranoid Mode (Screen 12) */}
      <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {envelope?.paranoidMode ? (
              <ShieldAlert className="w-5 h-5 text-amber-500" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-emerald-500" />
            )}
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Recovery Key &amp; Paranoid Mode
            </h3>
          </div>
          <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
            {envelope?.paranoidMode
              ? 'Paranoid Mode Active · Recovery Disabled'
              : '256-Bit Recovery Key Active'}
          </span>
        </div>

        {/* Test existing recovery key */}
        {!envelope?.paranoidMode && (
          <form onSubmit={(e) => void handleTestRecovery(e)} className="space-y-2.5">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Test Your Saved Recovery Key (verifies unwrap without changing your vault)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={testRecInput}
                onChange={(e) => {
                  setTestRecInput(e.target.value);
                  setTestRecStatus('idle');
                }}
                placeholder="XXXX-XXXX-XXXX-..."
                autoComplete="off"
                className="flex-1 rounded-[10px] border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#161C28] px-3.5 py-2 text-xs font-mono text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={testingRec || !testRecInput.trim()}
                className="min-h-[40px] px-4 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-45"
              >
                {testingRec ? 'Verifying...' : 'Test Recovery Key'}
              </button>
            </div>
            {testRecStatus === 'valid' && (
              <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                Verified — this Recovery Key unwraps your active MEK and passes envelope integrity (payload stayed encrypted).
              </p>
            )}
            {testRecStatus === 'invalid' && (
              <p className="text-xs text-red-600 dark:text-red-400">
                {testRecError === 'invalid_format'
                  ? 'Invalid Recovery Key format. Enter all 14 four-character groups.'
                  : testRecError === 'checksum_mismatch'
                  ? 'Recovery Key checksum mismatch. Double-check each character group.'
                  : testRecError === 'mac_failed'
                  ? 'Vault envelope integrity check failed (possible tampering or rollback).'
                  : testRecError === 'paranoid_mode'
                  ? 'Recovery is permanently disabled because Paranoid Mode is active.'
                  : 'Recovery Key did not match this vault revision.'}
              </p>
            )}
          </form>
        )}

        {/* Rotate or Re-enable Recovery Key */}
        <div className="pt-2 border-t border-slate-200/80 dark:border-white/8 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleGenerateNewRecovery()}
              className="min-h-[40px] px-4 inline-flex items-center gap-2 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {envelope?.paranoidMode ? 'Exit Paranoid Mode (Create Recovery Key)' : 'Rotate Recovery Key'}
            </button>

            {!envelope?.paranoidMode && (
              <button
                type="button"
                onClick={() => setShowParanoidFlow((s) => !s)}
                className="min-h-[40px] px-4 inline-flex items-center gap-2 rounded-[10px] border border-amber-500/35 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/10"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Configure Paranoid Mode
              </button>
            )}
          </div>

          {generatedKey && (
            <form
              onSubmit={(e) => void handleCommitRotatedRecovery(e)}
              className="rounded-2xl border border-emerald-500/30 bg-slate-50 dark:bg-[#161C28] p-4 space-y-4"
            >
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Save this new 256-bit Recovery Key offline before activating it:
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 font-mono text-xs">
                {generatedKey.groups.map((grp, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] px-2 py-1.5 text-center"
                  >
                    <span className="text-[10px] text-slate-400 mr-1">{idx + 1}.</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{grp}</span>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400">
                    Confirm Group 14 (Checksum)
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={rotateVerifyGroup}
                    onChange={(e) => setRotateVerifyGroup(e.target.value.toUpperCase())}
                    placeholder="4 characters"
                    className="mt-1 w-full rounded-[10px] border border-slate-300 dark:border-white/15 bg-white dark:bg-[#10141D] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400">
                    Current Master PIN / Passphrase
                  </label>
                  <input
                    type="password"
                    value={rotateCurrentSecret}
                    onChange={(e) => setRotateCurrentSecret(e.target.value)}
                    className="mt-1 w-full rounded-[10px] border border-slate-300 dark:border-white/15 bg-white dark:bg-[#10141D] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={rotatingKey || !rotateCurrentSecret.trim() || rotateVerifyGroup.length !== 4}
                  className="min-h-[40px] px-4 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium disabled:opacity-45"
                >
                  {rotatingKey ? 'Activating...' : 'Activate New Recovery Key'}
                </button>
                <button
                  type="button"
                  onClick={() => setGeneratedKey(null)}
                  className="min-h-[40px] px-3 rounded-[10px] text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* Paranoid Mode Explicit Confirmation Flow */}
          {showParanoidFlow && !envelope?.paranoidMode && (
            <form
              onSubmit={(e) => void handleEnableParanoidMode(e)}
              className="rounded-2xl border border-red-500/35 bg-red-500/8 p-5 space-y-4"
            >
              <h4 className="font-display text-sm font-semibold text-red-700 dark:text-red-300">
                Enable Paranoid Mode (Irreversible Without Your PIN/Passphrase)
              </h4>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                Paranoid Mode permanently removes the Recovery Key wrapper from your vault envelope.
                If you forget your Master PIN or passphrase, your encrypted data cannot be recovered
                by anyone — including z-secure or Google.
              </p>

              <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pCheck1}
                    onChange={(e) => setPCheck1(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded text-red-600"
                  />
                  <span>I understand my existing Recovery Key will stop working immediately.</span>
                </label>
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pCheck2}
                    onChange={(e) => setPCheck2(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded text-red-600"
                  />
                  <span>
                    I understand forgetting my PIN/passphrase results in permanent loss of all vault
                    records.
                  </span>
                </label>
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pCheck3}
                    onChange={(e) => setPCheck3(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded text-red-600"
                  />
                  <span>
                    I have verified I can recall my Master credential (or exported a separate backup).
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Type <span className="font-mono font-bold">DISABLE RECOVERY</span>
                  </label>
                  <input
                    type="text"
                    value={pPhrase}
                    onChange={(e) => setPPhrase(e.target.value)}
                    autoComplete="off"
                    className="mt-1 w-full rounded-[10px] border border-red-400/50 bg-white dark:bg-[#10141D] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Current Master PIN / Passphrase
                  </label>
                  <input
                    type="password"
                    value={pCurrentSecret}
                    onChange={(e) => setPCurrentSecret(e.target.value)}
                    className="mt-1 w-full rounded-[10px] border border-red-400/50 bg-white dark:bg-[#10141D] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={
                  enablingParanoid ||
                  !pCheck1 ||
                  !pCheck2 ||
                  !pCheck3 ||
                  pPhrase.trim() !== 'DISABLE RECOVERY' ||
                  !pCurrentSecret.trim()
                }
                className="min-h-[42px] px-4 rounded-[10px] bg-red-600 hover:bg-red-500 text-white text-xs font-medium disabled:opacity-45"
              >
                {enablingParanoid ? 'Removing Recovery Wrapper...' : 'Enable Paranoid Mode'}
              </button>
            </form>
          )}
        </div>
      </section>

      {/* 5. Appearance & Installable PWA */}
      <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-6 space-y-4">
        <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          Appearance &amp; Device App
        </h3>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            {(
              [
                { value: 'dark', label: 'Obsidian Dark', Icon: Moon },
                { value: 'light', label: 'Crisp Light', Icon: Sun },
                { value: 'system', label: 'System', Icon: Monitor },
              ] as { value: ThemePreference; label: string; Icon: React.FC<{ className?: string }> }[]
            ).map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => setTheme(value)}
                className={`min-h-[40px] px-3.5 inline-flex items-center gap-2 rounded-[10px] text-xs font-medium transition-colors ${
                  theme === value
                    ? 'bg-emerald-600 text-white'
                    : 'border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>

          <PWAInstallButton />
        </div>
      </section>

      {/* 6. Session, Legal & Danger Zone */}
      <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Session &amp; Data Controls
          </h3>
          <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
            <Link to="/privacy-policy" className="hover:text-emerald-500 underline">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-emerald-500 underline">
              Terms of Service
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={lockVault}
            className="min-h-[42px] px-4 inline-flex items-center gap-2 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
          >
            <Lock className="w-4 h-4" />
            Lock Vault Now
          </button>

          <button
            type="button"
            onClick={() => void signOut()}
            className="min-h-[42px] px-4 inline-flex items-center gap-2 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>

        <div className="pt-4 border-t border-slate-200/80 dark:border-white/8 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">
            Destructive Actions
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setModalAction('wipe_local')}
              className="min-h-[42px] px-4 inline-flex items-center gap-2 rounded-[10px] border border-red-500/30 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10"
            >
              <Trash2 className="w-4 h-4" />
              Clear Local Browser Cache
            </button>

            <button
              type="button"
              onClick={() => setModalAction('delete_drive')}
              disabled={!hasDriveToken}
              className="min-h-[42px] px-4 inline-flex items-center gap-2 rounded-[10px] border border-red-500/30 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-40"
            >
              <Trash2 className="w-4 h-4" />
              Delete Google Drive Vault
            </button>

            <button
              type="button"
              onClick={() => setModalAction('delete_member')}
              className="min-h-[42px] px-4 inline-flex items-center gap-2 rounded-[10px] border border-red-500/30 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10"
            >
              <Trash2 className="w-4 h-4" />
              Remove Directory Entry
            </button>
          </div>
        </div>
      </section>

      {/* Confirmation Modals */}
      <ConfirmModal
        open={modalAction === 'wipe_local'}
        title="Clear Local Encrypted Browser Cache?"
        description={
          diagnostics.pendingCount > 0
            ? `Warning: You have ${diagnostics.pendingCount} unsynced local change(s) not yet uploaded to Google Drive. Clearing local browser cache now will permanently lose those unsynced edits.`
            : 'This removes the encrypted vault cache from IndexedDB on this browser only. Your encrypted Google Drive vault remains untouched.'
        }
        confirmLabel="Clear Local Cache"
        destructive
        onConfirm={async () => {
          await wipeLocalCache();
          setModalAction(null);
        }}
        onCancel={() => setModalAction(null)}
      />

      <ConfirmModal
        open={modalAction === 'delete_drive'}
        title="Delete Remote Google Drive Vault?"
        description="This permanently deletes the z-secure folder (vault.json, vault_meta.json, and all backups/) from your connected Google Drive. Export a local .zsecure archive first if you need a copy."
        confirmLabel="Delete Remote Vault"
        destructive
        requireTypedPhrase="DELETE DRIVE VAULT"
        onConfirm={async () => {
          await deleteRemoteVault();
          setModalAction(null);
        }}
        onCancel={() => setModalAction(null)}
      />

      <ConfirmModal
        open={modalAction === 'delete_member'}
        title="Remove Member Directory Entry?"
        description="Removes your minimal { displayName, joinedAt } record from Firestore. Your encrypted local and Google Drive vault files are not affected."
        confirmLabel="Remove Entry"
        destructive
        onConfirm={async () => {
          if (user) {
            await deleteMemberRecord(user.uid);
            notify('Directory entry removed from Firestore.', 'info');
          }
          setModalAction(null);
        }}
        onCancel={() => setModalAction(null)}
      />
    </div>
  );
};
