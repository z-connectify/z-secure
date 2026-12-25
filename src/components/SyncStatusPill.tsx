import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, RefreshCw, WifiOff } from 'lucide-react';
import { useSyncStatus } from '../hooks/useSyncStatus';
import type { SyncIndicatorState } from '../services/syncManager';

const INDICATOR_CONFIG: Record<
  SyncIndicatorState,
  {
    label: string;
    compactLabel: string;
    classes: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  synced: {
    label: 'Sealed in Drive • Synced',
    compactLabel: 'Synced',
    classes:
      'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15',
    Icon: CheckCircle2,
  },
  syncing: {
    label: 'Encrypting & Syncing...',
    compactLabel: 'Syncing',
    classes:
      'border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/15',
    Icon: RefreshCw,
  },
  offline: {
    label: 'Offline • Local Encrypted',
    compactLabel: 'Offline',
    classes:
      'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15',
    Icon: WifiOff,
  },
  conflict: {
    label: 'Sync Conflict',
    compactLabel: 'Conflict',
    classes:
      'border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-300 hover:bg-red-500/20',
    Icon: AlertTriangle,
  },
};

export const SyncStatusPill: React.FC<{
  compact?: boolean;
  asLink?: boolean;
}> = ({ compact = false, asLink = true }) => {
  const status = useSyncStatus();
  const cfg = INDICATOR_CONFIG[status.indicator];
  const Icon = cfg.Icon;

  const badgeLabel =
    status.indicator === 'offline' && status.pendingCount > 0
      ? `${compact ? cfg.compactLabel : cfg.label} (${status.pendingCount})`
      : compact
        ? cfg.compactLabel
        : cfg.label;

  const title =
    status.lastErrorMessage ||
    (status.indicator === 'synced' && status.localVersion > 0
      ? `Sealed in Drive · Revision v${status.localVersion}`
      : status.indicator === 'syncing'
        ? 'Synchronizing encrypted vault...'
        : status.indicator === 'conflict'
          ? 'Sync conflict detected — click to resolve'
          : 'Offline — edits stay queued locally');

  const content = (
    <>
      <Icon
        className={`w-3.5 h-3.5 shrink-0 ${status.indicator === 'syncing' ? 'animate-spin' : ''}`}
      />
      <span className={compact ? 'hidden sm:inline' : ''}>{badgeLabel}</span>
    </>
  );

  const className = `min-h-[34px] px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-full border text-xs font-medium transition-colors whitespace-nowrap ${cfg.classes}`;

  if (asLink) {
    return (
      <Link
        to="/vault/sync"
        title={title}
        aria-label={`Sync status: ${cfg.label}`}
        className={className}
      >
        {content}
      </Link>
    );
  }

  return (
    <span title={title} aria-label={`Sync status: ${cfg.label}`} className={className}>
      {content}
    </span>
  );
};
