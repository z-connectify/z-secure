import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  Download,
  ExternalLink,
  GitMerge,
  HardDrive,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { ConfirmModal, getHealthPresentation } from '../components/CommonUI';
import { SyncStatusPill } from '../components/SyncStatusPill';
import { useOnlineStatus } from '../hooks/useTheme';
import { useSyncStatus } from '../hooks/useSyncStatus';
import {
  formatBytes,
  mergeVaultPayloads,
  triggerEncryptedBackupDownload,
  type VaultMergeSummary,
} from '../services/backupService';
import {
  unlockVaultWithPrimarySecret,
  unlockVaultWithRecoverySecret,
} from '../services/cryptoService';
import type { VaultPayload } from '../types/vault';

export const SyncHealthPage: React.FC = () => {
  const {
    user,
    envelope,
    vaultPayload,
    driveOwnerEmail,
    hasDriveToken,
    hasSeparateGisDriveAuth,
    diagnostics,
    conflictRemoteEnvelope,
    connectDrive,
    disconnectDrive,
    retrySync,
    refreshDriveHealth,
    resolveConflict,
    notify,
  } = useVault();

  const isOnline = useOnlineStatus();
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [confirmSwitchFallback, setConfirmSwitchFallback] = useState(false);
  const [confirmConflictChoice, setConfirmConflictChoice] = useState<
    'keep_local' | 'keep_remote' | null
  >(null);

  // Interactive Record-Level Merge modal state (SYNC-002)
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [mergeAuthMethod, setMergeAuthMethod] = useState<'primary' | 'recovery'>('primary');
  const [mergeSecret, setMergeSecret] = useState('');
  const [mergeError, setMergeError] = useState<string | null>(null);
  const [mergePreview, setMergePreview] = useState<{
    merged: VaultPayload;
    summary: VaultMergeSummary;
  } | null>(null);
  const [mergingBusy, setMergingBusy] = useState(false);

  useEffect(() => {
    if (!showMergeModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !mergingBusy) {
        setShowMergeModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mergingBusy, showMergeModal]);

  const resetMergeModal = () => {
    setMergeAuthMethod('primary');
    setMergeSecret('');
    setMergeError(null);
    setMergePreview(null);
  };

  const handleDecryptRemoteForMerge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!conflictRemoteEnvelope || !vaultPayload || !mergeSecret.trim()) return;
    setMergeError(null);
    setMergingBusy(true);
    try {
      const unlocked =
        mergeAuthMethod === 'primary'
          ? await unlockVaultWithPrimarySecret(conflictRemoteEnvelope, mergeSecret.trim())
          : await unlockVaultWithRecoverySecret(conflictRemoteEnvelope, mergeSecret.trim());
      const preview = mergeVaultPayloads(vaultPayload, unlocked.payload);
      setMergePreview(preview);
    } catch (err) {
      setMergeError(
        err instanceof Error
          ? err.message
          : 'Could not decrypt the remote Google Drive vault with that credential.'
      );
    } finally {
      setMergingBusy(false);
    }
  };

  const handleCommitMerge = async () => {
    if (!mergePreview) return;
    setMergingBusy(true);
    try {
      await resolveConflict('merge', mergePreview.merged);
      setShowMergeModal(false);
      resetMergeModal();
    } catch (err) {
      setMergeError(err instanceof Error ? err.message : 'Failed to commit merged vault.');
    } finally {
      setMergingBusy(false);
    }
  };

  const syncStatus = useSyncStatus();
  const effectiveHealth = isOnline ? diagnostics.health : 'NETWORK_UNAVAILABLE';
  const healthInfo = getHealthPresentation(effectiveHealth);
  const HealthIcon = healthInfo.Icon;

  const emailsDiffer =
    Boolean(user?.email && driveOwnerEmail) &&
    user!.email!.toLowerCase() !== driveOwnerEmail!.toLowerCase();

  const quotaRatio =
    diagnostics.quota?.usageBytes != null &&
    diagnostics.quota?.limitBytes != null &&
    diagnostics.quota.limitBytes > 0
      ? Math.min(100, Math.round((diagnostics.quota.usageBytes / diagnostics.quota.limitBytes) * 100))
      : null;

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyAction(key);
    try {
      await fn();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed. Please try again.', 'danger');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Google Drive Sync &amp; Storage Health
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Your encrypted vault lives in your personal Google Drive under the least-privilege{' '}
          <span className="font-mono">drive.file</span> scope. z-secure can only access files it
          creates.
        </p>
      </div>

      {/* Dedicated Conflict Resolution Panel (Screen 15) */}
      {diagnostics.health === 'SYNC_CONFLICT' && conflictRemoteEnvelope && envelope && (
        <section className="rounded-3xl border border-red-500/40 bg-red-500/8 p-6 space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-red-500 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Sync Conflict Detected — Action Required
              </h3>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                Both this device and Google Drive contain different encrypted revisions. z-secure
                refused to blindly overwrite your cloud vault. Choose how to proceed safely:
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-4 text-xs space-y-1">
              <p className="font-semibold text-slate-900 dark:text-white">Local Encrypted Vault</p>
              <p className="font-mono text-slate-600 dark:text-slate-300">
                Revision {envelope.revision} · Key v{envelope.keyVersion}
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                Updated: {new Date(envelope.updatedAt).toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-4 text-xs space-y-1">
              <p className="font-semibold text-slate-900 dark:text-white">Google Drive Vault</p>
              <p className="font-mono text-slate-600 dark:text-slate-300">
                Revision {conflictRemoteEnvelope.revision} · Key v{conflictRemoteEnvelope.keyVersion}
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                Updated: {new Date(conflictRemoteEnvelope.updatedAt).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                const file = triggerEncryptedBackupDownload(envelope);
                notify(`Saved safety backup: ${file}`, 'success');
              }}
              className="min-h-[42px] px-4 inline-flex items-center gap-2 rounded-[10px] border border-slate-300 dark:border-white/15 bg-white dark:bg-[#10141D] text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10"
            >
              <Download className="w-4 h-4" />
              Export Local Backup First
            </button>
            <button
              type="button"
              onClick={() => {
                resetMergeModal();
                setShowMergeModal(true);
              }}
              disabled={!vaultPayload}
              className="min-h-[42px] px-4 inline-flex items-center gap-2 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium disabled:opacity-45"
            >
              <GitMerge className="w-4 h-4" />
              Interactive Record-Level Merge
            </button>
            <button
              type="button"
              onClick={() => setConfirmConflictChoice('keep_local')}
              className="min-h-[42px] px-4 rounded-[10px] border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-medium"
            >
              Keep Local Version (Archive Remote)
            </button>
            <button
              type="button"
              onClick={() => setConfirmConflictChoice('keep_remote')}
              className="min-h-[42px] px-4 rounded-[10px] bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium hover:opacity-90"
            >
              Use Google Drive Version
            </button>
          </div>
        </section>
      )}

      {/* Primary Storage Health & Save Status Card */}
      <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                healthInfo.tone === 'success'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : healthInfo.tone === 'danger'
                    ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                    : healthInfo.tone === 'warning'
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
              }`}
            >
              <HealthIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {healthInfo.label}
                </h3>
                <SyncStatusPill asLink={false} />
              </div>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
                {healthInfo.description}
              </p>
              <p className="mt-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                AES-256-GCM active · Local v{syncStatus.localVersion || diagnostics.localRevision || 0}
                {syncStatus.remoteVersion !== null ? ` · Cloud v${syncStatus.remoteVersion}` : ''}
                {syncStatus.retryAttempt > 0
                  ? ` · Backoff retry ${syncStatus.retryAttempt}/${syncStatus.maxRetries}`
                  : ''}
                {syncStatus.nextRetryAtIso
                  ? ` · Next attempt ${new Date(syncStatus.nextRetryAtIso).toLocaleTimeString()}`
                  : ''}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Zero financial data touches external servers — only encrypted vault ciphertext is
                stored in your Google Drive under <span className="font-mono">drive.file</span>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void runAction('retry', () => retrySync(false))}
              disabled={!hasDriveToken || !isOnline || busyAction !== null}
              className="min-h-[42px] px-4 inline-flex items-center gap-2 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors disabled:opacity-45"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'retry' ? 'animate-spin' : ''}`} />
              {busyAction === 'retry' ? 'Syncing...' : 'Retry Sync'}
            </button>
            <button
              type="button"
              onClick={() => void runAction('refresh', refreshDriveHealth)}
              disabled={busyAction !== null}
              className="min-h-[42px] px-3.5 inline-flex items-center gap-1.5 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-45"
            >
              Refresh Status
            </button>
          </div>
        </div>

        {/* Local vs Cloud Honesty Banner when unsynced changes exist */}
        {(diagnostics.pendingCount > 0 || !hasDriveToken) && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/8 p-4 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
            <div className="space-y-1">
              <p className="font-semibold">
                {diagnostics.pendingCount > 0
                  ? `${diagnostics.pendingCount} local encrypted edit(s) have not been confirmed in Google Drive yet.`
                  : 'Google Drive is currently disconnected — changes are stored only in this browser.'}
              </p>
              <p>
                Clearing browser site data or uninstalling this browser before a confirmed cloud
                sync could permanently remove unsynced edits. Export a{' '}
                <span className="font-mono">.zsecure</span> backup anytime for offline safety.
              </p>
            </div>
          </div>
        )}

        {/* Metrics Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200/80 dark:border-white/8 bg-slate-50 dark:bg-[#161C28] p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Last Confirmed Cloud Sync</p>
            <p className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-white">
              {diagnostics.lastConfirmedSyncAt
                ? new Date(diagnostics.lastConfirmedSyncAt).toLocaleString()
                : 'Not yet synced'}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 dark:border-white/8 bg-slate-50 dark:bg-[#161C28] p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Revisions (Local / Drive)</p>
            <p className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
              Rev {diagnostics.localRevision ?? envelope?.revision ?? 0} /{' '}
              {diagnostics.remoteRevision !== null ? `Rev ${diagnostics.remoteRevision}` : '—'}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 dark:border-white/8 bg-slate-50 dark:bg-[#161C28] p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Pending Local Queue</p>
            <p className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
              {diagnostics.pendingCount} {diagnostics.pendingCount === 1 ? 'change' : 'changes'}
            </p>
          </div>
        </div>

        {/* Real Google Drive Quota Bar (never fabricated) */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/8 bg-slate-50 dark:bg-[#161C28] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <HardDrive className="w-4 h-4 text-emerald-500" />
              Google Account Storage Quota
            </span>
            <a
              href="https://one.google.com/storage"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
            >
              Manage Google Storage
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          {quotaRatio !== null && diagnostics.quota ? (
            <>
              <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    quotaRatio >= 100
                      ? 'bg-red-500'
                      : quotaRatio >= 90
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                  }`}
                  style={{ width: `${quotaRatio}%` }}
                />
              </div>
              <p className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                {formatBytes(diagnostics.quota.usageBytes)} used of{' '}
                {formatBytes(diagnostics.quota.limitBytes)} ({quotaRatio}%)
              </p>
            </>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Quota status: <span className="font-mono text-slate-700 dark:text-slate-200">Unavailable (UNKNOWN)</span>{' '}
              — Google Drive did not return quota figures under the current token or policy. z-secure
              never guesses storage capacity from your email address.
            </p>
          )}
        </div>
      </section>

      {/* Account Identity vs. Connected Google Drive Account (AUTH-004 / Screen 14) */}
      <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <UserCheck className="w-5 h-5 text-emerald-500" />
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Connected Accounts &amp; Drive Binding
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200/80 dark:border-white/8 bg-slate-50 dark:bg-[#161C28] p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">App Sign-In Identity</p>
            <p className="mt-1 font-mono text-sm font-medium text-slate-900 dark:text-white break-all">
              {user?.email ?? 'Signed out'}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Firebase Auth · Used only for account sign-in
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-white/8 bg-slate-50 dark:bg-[#161C28] p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Google Drive Vault Storage</p>
            <p className="mt-1 font-mono text-sm font-medium text-slate-900 dark:text-white break-all">
              {driveOwnerEmail ?? 'Not connected yet'}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {hasDriveToken
                ? 'Active in-memory OAuth session · Scope: drive.file'
                : 'No active session token in RAM · Reconnect to sync'}
            </p>
          </div>
        </div>

        {emailsDiffer && (
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-4 py-3 text-xs text-slate-700 dark:text-slate-200">
            Your encrypted vault is linked to a different Google Drive account ({driveOwnerEmail})
            than your app sign-in ({user?.email}). This is fully supported; all cloud saves target{' '}
            <span className="font-mono font-semibold">{driveOwnerEmail}</span>.
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void runAction('reconnect', async () => { await connectDrive(false); })}
            disabled={busyAction !== null}
            className="min-h-[42px] px-4 inline-flex items-center gap-2 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors disabled:opacity-45"
          >
            <Cloud className="w-4 h-4" />
            {hasDriveToken ? 'Reconnect Google Account' : 'Connect Google Drive'}
          </button>

          <button
            type="button"
            onClick={() => {
              if (hasSeparateGisDriveAuth) {
                void runAction('switch', async () => {
                  await connectDrive(true);
                });
              } else {
                setConfirmSwitchFallback(true);
              }
            }}
            disabled={busyAction !== null}
            className="min-h-[42px] px-4 inline-flex items-center gap-2 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-45"
          >
            Connect Another Google Account
          </button>

          {hasDriveToken && (
            <button
              type="button"
              onClick={() => setConfirmDisconnect(true)}
              disabled={busyAction !== null}
              className="min-h-[42px] px-4 inline-flex items-center gap-2 rounded-[10px] border border-red-500/30 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10"
            >
              <CloudOff className="w-4 h-4" />
              Disconnect Drive
            </button>
          )}
        </div>
      </section>

      {/* Expandable Sanitized Sync Diagnostics Drawer (zero tokens/secrets) */}
      <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowDiagnostics((s) => !s)}
          className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-white/3 transition-colors"
        >
          <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Sync Details (Sanitized · No Tokens or Secrets)
          </span>
          {showDiagnostics ? (
            <ChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </button>

        {showDiagnostics && (
          <div className="px-6 pb-6 pt-2 border-t border-slate-200/80 dark:border-white/8 text-xs font-mono space-y-2 text-slate-600 dark:text-slate-300">
            <p>Health State: {effectiveHealth}</p>
            <p>Vault ID Prefix: {envelope ? `${envelope.vaultId.slice(0, 8)}…` : 'None'}</p>
            <p>OAuth Scope: https://www.googleapis.com/auth/drive.file</p>
            <p>In-Memory Token Active: {hasDriveToken ? 'Yes (volatile RAM only)' : 'No'}</p>
            <p>
              Drive Auth Mode:{' '}
              {hasSeparateGisDriveAuth
                ? 'Isolated GIS Token Client (preserves Firebase identity)'
                : 'Firebase Google Popup Fallback'}
            </p>
            <p>
              Last Checked:{' '}
              {diagnostics.lastCheckedAt ? new Date(diagnostics.lastCheckedAt).toLocaleString() : 'Never'}
            </p>
            {diagnostics.lastErrorMessage && (
              <p className="text-amber-600 dark:text-amber-400">
                Last Notice: {diagnostics.lastErrorMessage}
              </p>
            )}
          </div>
        )}
      </section>

      <ConfirmModal
        open={confirmDisconnect}
        title="Disconnect Google Drive?"
        description="This clears your in-memory Drive OAuth session token. Your encrypted local vault and existing remote Google Drive files will NOT be deleted, and you can reconnect anytime."
        confirmLabel="Disconnect"
        onConfirm={async () => {
          await disconnectDrive();
          setConfirmDisconnect(false);
        }}
        onCancel={() => setConfirmDisconnect(false)}
      />

      {/* Interactive Record-Level Merge Modal (SYNC-002) */}
      {showMergeModal && conflictRemoteEnvelope && vaultPayload && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="merge-modal-title"
          onClick={() => {
            if (!mergingBusy) setShowMergeModal(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] sm:max-w-[480px] rounded-2xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0E1525] shadow-2xl p-4 sm:p-5 max-h-[92dvh] overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                  <GitMerge className="w-4 h-4 shrink-0" />
                  <h3
                    id="merge-modal-title"
                    className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate"
                  >
                    Record-Level Conflict Merge
                  </h3>
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  Decrypt the conflicting Google Drive revision locally to combine unique accounts
                  and cards from both vaults. Matching records keep whichever edit is newer.
                </p>
              </div>
              <button
                type="button"
                disabled={mergingBusy}
                onClick={() => setShowMergeModal(false)}
                aria-label="Close merge dialog"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.07] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!mergePreview ? (
              <form onSubmit={(e) => void handleDecryptRemoteForMerge(e)} className="space-y-4">
                {!conflictRemoteEnvelope.paranoidMode && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMergeAuthMethod('primary');
                        setMergeSecret('');
                      }}
                      className={`min-h-[38px] px-3 rounded-[10px] text-xs font-medium ${
                        mergeAuthMethod === 'primary'
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Remote PIN / Passphrase
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMergeAuthMethod('recovery');
                        setMergeSecret('');
                      }}
                      className={`min-h-[38px] px-3 rounded-[10px] text-xs font-medium ${
                        mergeAuthMethod === 'recovery'
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Remote Recovery Key
                    </button>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {mergeAuthMethod === 'primary'
                      ? conflictRemoteEnvelope.authMode === 'pin6'
                        ? 'Google Drive Revision 6-Digit Master PIN'
                        : 'Google Drive Revision Master Passphrase'
                      : 'Google Drive Revision 256-Bit Recovery Key'}
                  </label>
                  <div className="mt-1.5 relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={mergeAuthMethod === 'primary' ? 'password' : 'text'}
                      value={mergeSecret}
                      onChange={(e) => setMergeSecret(e.target.value)}
                      autoComplete="off"
                      placeholder={
                        mergeAuthMethod === 'primary'
                          ? conflictRemoteEnvelope.authMode === 'pin6'
                            ? 'Enter 6-digit PIN'
                            : 'Enter passphrase'
                          : 'XXXX-XXXX-...'
                      }
                      className="w-full pl-10 pr-4 py-2.5 rounded-[10px] border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#161C28] text-sm font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {mergeError && <p className="text-xs text-red-600 dark:text-red-400">{mergeError}</p>}

                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={mergingBusy}
                    onClick={() => setShowMergeModal(false)}
                    className="min-h-[42px] px-4 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={mergingBusy || !mergeSecret.trim()}
                    className="min-h-[42px] px-5 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium disabled:opacity-45"
                  >
                    {mergingBusy ? 'Decrypting & Comparing...' : 'Decrypt & Preview Merge'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/8 p-4 text-xs space-y-2">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Merge Preview Ready (Zero Records Dropped)
                  </p>
                  <div className="grid grid-cols-2 gap-3 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    <div>
                      <p className="text-[11px] font-sans text-slate-500 dark:text-slate-400">
                        Bank Accounts
                      </p>
                      <p>+{mergePreview.summary.addedAccounts} added from Drive</p>
                      <p>{mergePreview.summary.updatedAccountsFromIncoming} newer from Drive</p>
                      <p>{mergePreview.summary.keptLocalAccounts} kept from Local</p>
                      <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                        Total: {mergePreview.summary.totalAccounts}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-sans text-slate-500 dark:text-slate-400">
                        Payment Cards
                      </p>
                      <p>+{mergePreview.summary.addedCards} added from Drive</p>
                      <p>{mergePreview.summary.updatedCardsFromIncoming} newer from Drive</p>
                      <p>{mergePreview.summary.keptLocalCards} kept from Local</p>
                      <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                        Total: {mergePreview.summary.totalCards}
                      </p>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Committing will archive the conflicting Drive revision to{' '}
                  <span className="font-mono">z-secure/backups/</span> before uploading the merged
                  encrypted vault.
                </p>

                {mergeError && <p className="text-xs text-red-600 dark:text-red-400">{mergeError}</p>}

                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={mergingBusy}
                    onClick={() => setShowMergeModal(false)}
                    className="min-h-[42px] px-4 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={mergingBusy}
                    onClick={() => void handleCommitMerge()}
                    className="min-h-[42px] px-5 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium disabled:opacity-45"
                  >
                    {mergingBusy ? 'Encrypting & Syncing...' : 'Commit Merged Vault'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmSwitchFallback}
        title="Switch Google Account (Popup Fallback Notice)"
        description="Separate Google Identity Services (VITE_GOOGLE_OAUTH_CLIENT_ID) is not configured in this environment. Continuing with Firebase Google popup will sign into the selected Google account for both app identity and Google Drive storage. Your existing encrypted local cache remains preserved."
        confirmLabel="Continue with Google Popup"
        onConfirm={async () => {
          setConfirmSwitchFallback(false);
          await runAction('switch', async () => {
            await connectDrive(true);
          });
        }}
        onCancel={() => setConfirmSwitchFallback(false)}
      />

      <ConfirmModal
        open={confirmConflictChoice !== null}
        title={
          confirmConflictChoice === 'keep_local'
            ? 'Keep Local Version & Archive Remote?'
            : 'Load Google Drive Version?'
        }
        description={
          confirmConflictChoice === 'keep_local'
            ? 'z-secure will snapshot the current remote vault into z-secure/backups/ before uploading your local encrypted revision.'
            : 'Your unsynced local edits will be replaced by the encrypted revision from Google Drive, and the vault will lock so you can unlock it cleanly.'
        }
        confirmLabel={
          confirmConflictChoice === 'keep_local' ? 'Keep Local Version' : 'Use Remote Version'
        }
        destructive={confirmConflictChoice === 'keep_remote'}
        onConfirm={async () => {
          if (confirmConflictChoice) {
            await resolveConflict(confirmConflictChoice);
          }
          setConfirmConflictChoice(null);
        }}
        onCancel={() => setConfirmConflictChoice(null)}
      />
    </div>
  );
};
