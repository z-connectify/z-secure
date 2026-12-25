import React, { useState } from 'react';
import { AlertTriangle, Check, Copy, Download, Lock, RefreshCw } from 'lucide-react';
import { triggerEncryptedBackupDownload } from '../services/backupService';
import { getAllLocalEncryptedVaults } from '../services/indexedDbService';
import { formatBoundaryError } from '../utils/sanitizeError';
import type { EncryptedVaultEnvelope } from '../types/vault';

interface CrashRecoveryFallbackProps {
  scope: 'global' | 'route';
  errorSummary?: string | null;
  onExportEncrypted: () => Promise<string | null>;
  onRetry?: () => void;
  onLock?: () => void;
}

const CrashRecoveryFallback: React.FC<CrashRecoveryFallbackProps> = ({
  scope,
  errorSummary,
  onExportEncrypted,
  onRetry,
  onLock,
}) => {
  const [exporting, setExporting] = useState(false);
  const [copiedError, setCopiedError] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [exportMessage, setExportMessage] = useState<{
    tone: 'success' | 'info';
    text: string;
  } | null>(null);

  const handleCopyError = async () => {
    if (!errorSummary) return;
    setCopyFailed(false);
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(errorSummary);
      setCopiedError(true);
      window.setTimeout(() => setCopiedError(false), 2000);
    } catch {
      setCopyFailed(true);
    }
  };

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    setExportMessage(null);
    try {
      const filename = await onExportEncrypted();
      if (filename) {
        setExportMessage({
          tone: 'success',
          text: `Saved encrypted ciphertext backup (${filename}). Zero plaintext was accessed.`,
        });
      } else {
        setExportMessage({
          tone: 'info',
          text: 'No local encrypted vault copy was found in this browser cache.',
        });
      }
    } catch {
      setExportMessage({
        tone: 'info',
        text: 'Could not read local browser storage right now. Reload to recover your Google Drive vault.',
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className={
        scope === 'global'
          ? 'min-h-screen bg-[#F8FAFC] dark:bg-[#07090E] text-slate-900 dark:text-slate-100 flex items-center justify-center px-4 py-10'
          : 'py-10 flex items-center justify-center'
      }
    >
      <div
        role="alert"
        aria-live="assertive"
        className="max-w-lg w-full rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-8 text-center"
      >
        <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" aria-hidden="true" />
        <h1 className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-white">
          {scope === 'global' ? 'Something went wrong' : 'This view encountered an error'}
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          {scope === 'global'
            ? 'An unexpected error interrupted z-secure. For your privacy, secrets, emails, tokens, and stack traces are automatically stripped. You can safely download your raw encrypted vault backup before reloading.'
            : 'Your vault navigation and encrypted data remain intact. You can export your raw encrypted backup, retry this screen, or lock your vault.'}
        </p>

        {errorSummary && (
          <div
            role="region"
            aria-label="Diagnostic error message"
            className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-left space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-amber-800 dark:text-amber-200">
                Temporary diagnostic · secrets stripped
              </span>
              <button
                type="button"
                onClick={() => void handleCopyError()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-amber-600/25 dark:border-amber-400/25 text-[11px] font-medium text-amber-900 dark:text-amber-100 hover:bg-amber-500/15 transition-colors whitespace-nowrap shrink-0"
              >
                {copiedError ? (
                  <>
                    <Check className="w-3 h-3" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" aria-hidden="true" />
                    Copy error message
                  </>
                )}
              </button>
            </div>
            <p className="font-mono text-xs text-amber-950 dark:text-amber-100 break-words leading-snug select-text">
              {errorSummary}
            </p>
            {copyFailed && (
              <p className="text-[11px] text-amber-800/90 dark:text-amber-200/90">
                Clipboard unavailable — select the message above to copy manually.
              </p>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => void handleExport()}
            disabled={exporting}
            className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-[10px] border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 text-sm font-medium transition-colors disabled:opacity-50"
          >
            <Download className="w-4 h-4 shrink-0" />
            {exporting ? 'Exporting...' : 'Export Encrypted Backup'}
          </button>

          {scope === 'route' && onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors"
            >
              <RefreshCw className="w-4 h-4 shrink-0" />
              Try Again
            </button>
          )}

          {scope === 'route' && onLock && (
            <button
              type="button"
              onClick={onLock}
              className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-[10px] border border-slate-300 dark:border-white/15 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
            >
              <Lock className="w-4 h-4 shrink-0" />
              Lock Vault
            </button>
          )}

          {scope === 'global' && (
            <>
              <button
                type="button"
                onClick={() => window.location.assign('/')}
                className="min-h-[44px] px-5 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors"
              >
                Lock &amp; Reload
              </button>
              <button
                type="button"
                onClick={() => window.location.assign('/vault')}
                className="min-h-[44px] px-5 rounded-[10px] border border-slate-300 dark:border-white/15 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
              >
                Return to Vault
              </button>
            </>
          )}
        </div>

        {exportMessage && (
          <p
            role="status"
            aria-live="polite"
            className={`mt-4 text-xs font-mono ${
              exportMessage.tone === 'success'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {exportMessage.text}
          </p>
        )}
      </div>
    </div>
  );
};

async function exportLatestRawEncryptedVaultFromIdb(): Promise<string | null> {
  const records = await getAllLocalEncryptedVaults();
  if (records.length === 0) return null;
  records.sort((a, b) => (b.savedLocallyAt || '').localeCompare(a.savedLocallyAt || ''));
  return triggerEncryptedBackupDownload(records[0].envelope);
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorSummary: string | null;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorSummary: null };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { hasError: true, errorSummary: formatBoundaryError(error) };
  }

  componentDidCatch(): void {
    // Intentionally omit logging decrypted vault state, keys, or stack traces
  }

  render() {
    if (this.state.hasError) {
      return (
        <CrashRecoveryFallback
          scope="global"
          errorSummary={this.state.errorSummary}
          onExportEncrypted={exportLatestRawEncryptedVaultFromIdb}
        />
      );
    }
    return this.props.children;
  }
}

interface VaultRouteErrorBoundaryProps {
  children: React.ReactNode;
  resetKey: string;
  envelope: EncryptedVaultEnvelope | null;
  onLockVault: () => void;
}

export class VaultRouteErrorBoundary extends React.Component<
  VaultRouteErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: VaultRouteErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorSummary: null };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { hasError: true, errorSummary: formatBoundaryError(error) };
  }

  componentDidUpdate(prevProps: VaultRouteErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorSummary: null });
    }
  }

  componentDidCatch(): void {
    // Intentionally omit logging decrypted vault state, keys, or stack traces
  }

  private handleExport = async (): Promise<string | null> => {
    if (this.props.envelope) {
      return triggerEncryptedBackupDownload(this.props.envelope);
    }
    return exportLatestRawEncryptedVaultFromIdb();
  };

  render() {
    if (this.state.hasError) {
      return (
        <CrashRecoveryFallback
          scope="route"
          errorSummary={this.state.errorSummary}
          onExportEncrypted={this.handleExport}
          onRetry={() => this.setState({ hasError: false, errorSummary: null })}
          onLock={this.props.onLockVault}
        />
      );
    }
    return this.props.children;
  }
}
