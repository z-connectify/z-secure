import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Download,
  FileKey2,
  HardDriveDownload,
  KeyRound,
  Printer,
  RefreshCw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import {
  formatBytes,
  maskAccountNumber,
  parseAndValidateBackupFile,
  triggerEncryptedBackupDownload,
} from '../services/backupService';
import { downloadVaultEnvelope } from '../services/driveService';
import { getInMemoryDriveToken } from '../services/firebaseClient';
import type { DriveBackupSnapshot, EncryptedVaultEnvelope } from '../types/vault';

export const BackupsPage: React.FC = () => {
  const {
    envelope,
    vaultPayload,
    driveBackups,
    hasDriveToken,
    restoreFromEnvelope,
    connectDrive,
    notify,
  } = useVault();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Import / Restore state
  const [pendingEnvelope, setPendingEnvelope] = useState<EncryptedVaultEnvelope | null>(null);
  const [pendingSourceLabel, setPendingSourceLabel] = useState<string>('');
  const [restoreMethod, setRestoreMethod] = useState<'primary' | 'recovery'>('primary');
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [restoreSecret, setRestoreSecret] = useState('');
  const [restoreConfirmChecked, setRestoreConfirmChecked] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [downloadingSnapshotId, setDownloadingSnapshotId] = useState<string | null>(null);

  // Emergency Printable Sheet state
  const [printConsent, setPrintConsent] = useState(false);
  const [printIncludeSecrets, setPrintIncludeSecrets] = useState(false);

  const handleExportLocal = () => {
    if (!envelope) {
      notify('No encrypted vault available to export.', 'warning');
      return;
    }
    const filename = triggerEncryptedBackupDownload(envelope);
    notify(`Encrypted backup downloaded: ${filename}`, 'success');
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRestoreError(null);
    try {
      const validated = await parseAndValidateBackupFile(file);
      setPendingEnvelope(validated);
      setPendingSourceLabel(file.name);
      setRestoreMethod('primary');
      setRestoreSecret('');
      setRestoreConfirmChecked(false);
    } catch (err) {
      setRestoreError(
        err instanceof Error ? err.message : 'Could not validate the selected backup file.'
      );
    }
  };

  const handleSelectDriveSnapshot = async (snap: DriveBackupSnapshot) => {
    setRestoreError(null);
    const token = getInMemoryDriveToken();
    if (!token) {
      notify('Reconnect Google Drive to download this backup snapshot.', 'warning');
      return;
    }
    setDownloadingSnapshotId(snap.fileId);
    try {
      const { envelope: snapEnv } = await downloadVaultEnvelope(token, snap.fileId);
      setPendingEnvelope(snapEnv);
      setPendingSourceLabel(`Drive snapshot: ${snap.name}`);
      setRestoreMethod('primary');
      setRestoreSecret('');
      setRestoreConfirmChecked(false);
    } catch (err) {
      setRestoreError(
        err instanceof Error ? err.message : 'Failed to download or verify Drive snapshot.'
      );
    } finally {
      setDownloadingSnapshotId(null);
    }
  };

  const handleConfirmRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEnvelope || !restoreSecret.trim() || !restoreConfirmChecked) return;
    setRestoreError(null);
    setRestoring(true);
    try {
      const effectiveMode = vaultPayload ? restoreMode : 'replace';
      await restoreFromEnvelope(
        pendingEnvelope,
        restoreMethod === 'primary'
          ? { type: 'primary', secret: restoreSecret.trim() }
          : { type: 'recovery', recoverySecret: restoreSecret.trim() },
        effectiveMode
      );
      setPendingEnvelope(null);
      setPendingSourceLabel('');
      setRestoreSecret('');
      setRestoreConfirmChecked(false);
    } catch (err) {
      setRestoreError(
        err instanceof Error
          ? err.message
          : 'Unable to decrypt backup with that credential. Check the PIN, passphrase, or Recovery Key.'
      );
    } finally {
      setRestoring(false);
    }
  };

  const handlePrintEmergencySheet = () => {
    if (!printConsent) return;
    window.print();
  };

  const isImportedOlder =
    pendingEnvelope && envelope && pendingEnvelope.revision < envelope.revision;

  return (
    <div className="space-y-6">
      {/* Screen content (hidden when printing emergency sheet) */}
      <div className="space-y-6 no-print">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Encrypted Backups &amp; Restore
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Export portable AES-256-GCM <span className="font-mono">.zsecure</span> archives,
            restore previous Google Drive snapshots, or print an offline emergency record.
          </p>
        </div>

        {/* Export + Import 2-column grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Export Card */}
          <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-6 flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400">
                <HardDriveDownload className="w-5 h-5" />
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Export Encrypted Vault
                </h3>
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Downloads your current encrypted vault envelope as a portable{' '}
                <span className="font-mono text-slate-800 dark:text-slate-200">.zsecure</span> file.
                It stays protected by your Master PIN/Passphrase and Recovery Key and contains zero
                plaintext credentials.
              </p>

              {envelope && (
                <div className="mt-4 rounded-2xl border border-slate-200/80 dark:border-white/8 bg-slate-50 dark:bg-[#161C28] p-4 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Current Revision</p>
                    <p className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      Rev {envelope.revision} · Key v{envelope.keyVersion}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Records Encrypted</p>
                    <p className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      {vaultPayload?.accounts.length ?? 0} accounts · {vaultPayload?.cards.length ?? 0} cards
                    </p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-slate-500 dark:text-slate-400">Last Modified</p>
                    <p className="mt-0.5 font-mono text-slate-800 dark:text-slate-200">
                      {new Date(envelope.updatedAt).toLocaleString()}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleExportLocal}
              disabled={!envelope}
              className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors disabled:opacity-45"
            >
              <Download className="w-4 h-4" />
              Download .zsecure Backup
            </button>
          </section>

          {/* Import Card */}
          <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-6 flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200">
                <Upload className="w-5 h-5 text-emerald-500" />
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Import &amp; Verify Backup
                </h3>
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Select a <span className="font-mono">.zsecure</span> or{' '}
                <span className="font-mono">.json</span> vault archive (up to 10 MB). z-secure
                validates the schema and SHA-256 integrity digest before requesting the backup&apos;s
                Master credential or Recovery Key.
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept=".zsecure,.json,application/json"
                onChange={(e) => void handleFileSelected(e)}
                className="hidden"
                aria-label="Select encrypted backup file"
              />

              {restoreError && !pendingEnvelope && (
                <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{restoreError}</span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-[10px] border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#161C28] hover:bg-slate-100 dark:hover:bg-white/10 text-slate-800 dark:text-slate-100 text-sm font-medium transition-colors"
            >
              <FileKey2 className="w-4 h-4" />
              Select Encrypted Backup File
            </button>
          </section>
        </div>

        {/* Interactive Verified Restore Panel (shown when a local file or Drive snapshot is loaded) */}
        {pendingEnvelope && (
          <section className="rounded-3xl border border-emerald-500/35 bg-white dark:bg-[#10141D] p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Integrity Verified · SHA-256 &amp; Schema Valid
                </p>
                <h3 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Confirm Restore from {pendingSourceLabel}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingEnvelope(null);
                  setRestoreError(null);
                }}
                className="min-h-[38px] px-3 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                Cancel
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-slate-200/80 dark:border-white/8 bg-slate-50 dark:bg-[#161C28] p-4 text-xs">
              <div>
                <p className="text-slate-500 dark:text-slate-400">Backup Revision</p>
                <p className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-white">
                  Rev {pendingEnvelope.revision} ({pendingEnvelope.authMode === 'pin6' ? '6-Digit PIN' : 'Passphrase'})
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Backup Timestamp</p>
                <p className="mt-0.5 font-mono text-slate-800 dark:text-slate-200">
                  {new Date(pendingEnvelope.updatedAt).toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Recovery Mode</p>
                <p className="mt-0.5 font-mono text-slate-800 dark:text-slate-200">
                  {pendingEnvelope.paranoidMode ? 'Paranoid (No Recovery)' : 'Recovery Key Enabled'}
                </p>
              </div>
            </div>

            {isImportedOlder && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                <div>
                  <p className="font-semibold">This backup is older than your current vault.</p>
                  <p className="mt-0.5">
                    Active vault is Revision {envelope?.revision} (
                    {envelope ? new Date(envelope.updatedAt).toLocaleString() : ''}) while this
                    backup is Revision {pendingEnvelope.revision}. Export your current vault first
                    if you want to preserve newer records.
                  </p>
                </div>
              </div>
            )}

            <form onSubmit={(e) => void handleConfirmRestore(e)} className="space-y-4">
              {vaultPayload && (
                <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#161C28] p-4 space-y-2.5">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Restore Strategy
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setRestoreMode('merge')}
                      className={`min-h-[38px] px-3.5 rounded-[10px] text-xs font-medium transition-colors ${
                        restoreMode === 'merge'
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      Merge Records into Active Vault (Recommended)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRestoreMode('replace')}
                      className={`min-h-[38px] px-3.5 rounded-[10px] text-xs font-medium transition-colors ${
                        restoreMode === 'replace'
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                          : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      Replace Entire Vault
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {restoreMode === 'merge'
                      ? 'Adds missing accounts/cards from the backup and updates matching records only if the backup edit is newer. Keeps your current Master PIN/Passphrase.'
                      : 'Replaces your entire active vault with the backup records and switches to the backup’s Master credential.'}
                  </p>
                </div>
              )}

              {!pendingEnvelope.paranoidMode && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRestoreMethod('primary');
                      setRestoreSecret('');
                    }}
                    className={`min-h-[38px] px-3.5 rounded-[10px] text-xs font-medium transition-colors ${
                      restoreMethod === 'primary'
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Decrypt with Backup PIN / Passphrase
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRestoreMethod('recovery');
                      setRestoreSecret('');
                    }}
                    className={`min-h-[38px] px-3.5 rounded-[10px] text-xs font-medium transition-colors ${
                      restoreMethod === 'recovery'
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Decrypt with Recovery Key
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {restoreMethod === 'primary'
                    ? pendingEnvelope.authMode === 'pin6'
                      ? 'Backup 6-Digit Master PIN'
                      : 'Backup Master Passphrase'
                    : 'Backup 256-Bit Recovery Key (XXXX-XXXX-...)'}
                </label>
                <div className="mt-1.5 relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={restoreMethod === 'primary' ? 'password' : 'text'}
                    value={restoreSecret}
                    onChange={(e) => setRestoreSecret(e.target.value)}
                    placeholder={
                      restoreMethod === 'primary'
                        ? pendingEnvelope.authMode === 'pin6'
                          ? 'Enter 6-digit PIN'
                          : 'Enter passphrase'
                        : 'Paste 14-group recovery key'
                    }
                    autoComplete="off"
                    className="w-full pl-10 pr-4 py-2.5 rounded-[10px] border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#161C28] text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <label className="flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={restoreConfirmChecked}
                  onChange={(e) => setRestoreConfirmChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>
                  {vaultPayload && restoreMode === 'merge'
                    ? 'I understand merging will combine records from this backup into my active vault and sync a new encrypted revision to Google Drive (archiving the prior Drive vault first).'
                    : 'I understand restoring this archive will replace my active local vault and sync a new revision to Google Drive (creating a pre-update snapshot of the current Drive vault first).'}
                </span>
              </label>

              {restoreError && (
                <p className="text-xs text-red-600 dark:text-red-400">{restoreError}</p>
              )}

              <button
                type="submit"
                disabled={restoring || !restoreSecret.trim() || !restoreConfirmChecked}
                className="min-h-[44px] px-5 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors disabled:opacity-45"
              >
                {restoring
                  ? 'Decrypting & Applying...'
                  : vaultPayload && restoreMode === 'merge'
                    ? 'Verify Credential & Merge Records'
                    : 'Verify Credential & Replace Vault'}
              </button>
            </form>
          </section>
        )}

        {/* Automated Google Drive Pre-Update Snapshots */}
        <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Cloud className="w-5 h-5 text-emerald-500" />
                Google Drive Automatic Snapshots
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Before updating <span className="font-mono">vault.json</span>, z-secure snapshots the
                previous encrypted revision in <span className="font-mono">z-secure/backups/</span>{' '}
                and retains the latest 3 copies.
              </p>
            </div>
            {!hasDriveToken && (
              <button
                type="button"
                onClick={() => void connectDrive(false)}
                className="min-h-[40px] px-3.5 inline-flex items-center gap-2 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Connect Google Drive
              </button>
            )}
          </div>

          {driveBackups.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/12 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
              {hasDriveToken
                ? 'No previous Drive snapshots yet. Your first snapshot will appear automatically the next time your synced vault is updated.'
                : 'Connect Google Drive to view and restore your automatic pre-update encrypted snapshots.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-white/8 border border-slate-200/80 dark:border-white/8 rounded-2xl overflow-hidden">
              {driveBackups.map((snap) => (
                <div
                  key={snap.fileId}
                  className="p-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-[#161C28]/60"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                      {snap.name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {snap.createdTime ? new Date(snap.createdTime).toLocaleString() : 'Timestamp unavailable'}{' '}
                      · {formatBytes(snap.sizeBytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSelectDriveSnapshot(snap)}
                    disabled={!hasDriveToken || downloadingSnapshotId === snap.fileId}
                    className="min-h-[38px] px-3.5 rounded-[10px] border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-45"
                  >
                    {downloadingSnapshotId === snap.fileId ? 'Loading...' : 'Inspect & Restore'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Emergency Printable Sheet (Opt-In with Explicit Plaintext Warning) */}
        <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Printer className="w-5 h-5 text-amber-500" />
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Emergency Printable Sheet
            </h3>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Print a structured paper copy of your accounts for a physical home safe or bank locker.
            Printed pages are <strong className="text-slate-900 dark:text-white">unencrypted plaintext</strong>{' '}
            and should never be saved as an unprotected PDF on shared devices.{' '}
            <strong className="text-slate-900 dark:text-white">
              CVV and ATM PIN are always excluded from printed sheets.
            </strong>
          </p>

          <div className="space-y-3 rounded-2xl border border-amber-500/30 bg-amber-500/8 p-4">
            <label className="flex items-start gap-3 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={printConsent}
                onChange={(e) => setPrintConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
              />
              <span>
                I acknowledge that printing exports readable plaintext banking information outside
                z-secure&apos;s encryption and I will store the paper copy securely.
              </span>
            </label>

            <label className="flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={printIncludeSecrets}
                disabled={!printConsent}
                onChange={(e) => setPrintIncludeSecrets(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500 disabled:opacity-45"
              />
              <span>
                Also include User IDs, Login Passwords, and Transaction Credentials (unchecked by
                default — prints only account summary &amp; IFSC details).
              </span>
            </label>
          </div>

          <button
            type="button"
            onClick={handlePrintEmergencySheet}
            disabled={!printConsent || !vaultPayload}
            className="min-h-[44px] px-5 inline-flex items-center gap-2 rounded-[10px] border border-slate-300 dark:border-white/15 bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-40"
          >
            <Printer className="w-4 h-4" />
            Print Emergency Vault Sheet
          </button>
        </section>
      </div>

      {/* Print-Only Emergency Sheet Layout */}
      {printConsent && vaultPayload && (
        <div className="print-only p-6 text-black bg-white space-y-6">
          <div className="border-b-2 border-black pb-3">
            <h1 className="text-xl font-bold">z-secure Emergency Vault Record (CONFIDENTIAL)</h1>
            <p className="text-xs mt-1">
              Printed: {new Date().toLocaleString()} · Revision {envelope?.revision ?? 1} · Store in
              a locked physical safe. CVV and ATM PIN are always excluded from printed sheets.
            </p>
          </div>

          <div className="space-y-4">
            <h2 className="text-base font-bold">
              Bank Accounts ({vaultPayload.accounts.filter((a) => !a.isArchived).length})
            </h2>
            {vaultPayload.accounts
              .filter((a) => !a.isArchived)
              .map((acc) => (
                <div key={acc.id} className="border border-slate-400 rounded p-3 text-xs space-y-1">
                  <p className="font-bold text-sm">
                    {acc.bankName} — {acc.nickname || acc.accountType} ({acc.category})
                  </p>
                  <p>Account Holder: {acc.accountHolderName}</p>
                  <p className="font-mono">
                    Account No: {printIncludeSecrets ? acc.accountNumber : maskAccountNumber(acc.accountNumber)}{' '}
                    | IFSC: {acc.ifscCode || '—'} | Branch: {acc.branchName || '—'}
                  </p>
                  {acc.internetBankingUrl && <p>Portal: {acc.internetBankingUrl}</p>}
                  {acc.customerId && <p className="font-mono">Customer ID: {acc.customerId}</p>}
                  {printIncludeSecrets && (
                    <div className="pt-1 border-t border-slate-300 font-mono">
                      <p>Banking User ID: {acc.bankingUserId || '—'}</p>
                      <p>Login Password: {acc.loginPassword || '—'}</p>
                      <p>Transaction Credential: {acc.transactionCredential || '—'}</p>
                    </div>
                  )}
                </div>
              ))}
          </div>

          <div className="space-y-3">
            <h2 className="text-base font-bold">
              Payment Cards ({vaultPayload.cards.filter((c) => !c.isArchived).length})
            </h2>
            {vaultPayload.cards
              .filter((c) => !c.isArchived)
              .map((card) => (
                <div key={card.id} className="border border-slate-400 rounded p-3 text-xs space-y-1">
                  <p className="font-bold">
                    {card.nickname} ({card.network} {card.cardType})
                  </p>
                  <p>Cardholder: {card.cardholderName}</p>
                  <p className="font-mono">
                    Card: •••• •••• •••• {card.last4} | Expiry:{' '}
                    {String(card.expiryMonth).padStart(2, '0')}/{card.expiryYear}
                  </p>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};
