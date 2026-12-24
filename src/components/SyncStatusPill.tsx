import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, RefreshCw, WifiOff } from 'lucide-react';
import { useSyncStatus } from '../hooks/useSyncStatus';
import type { SyncIndicatorState } from '../services/syncManager';

const INDICATOR_CONFIG: Record<
  SyncIndicatorState,
  {
    label: string;
    classes: string;
    dotClass: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  synced: {
    label: 'Synced',
    classes:
      'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15',
    dotClass: 'bg-emerald-500',
    Icon: CheckCircle2,
  },
  syncing: {
    label: 'Syncing',
    classes:
      'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300 hover:bg-blue-500/15',
    dotClass: 'bg-blue-500 animate-pulse',
    Icon: RefreshCw,
  },
  offline: {
    label: 'Offline',
    classes:
      'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15',
    dotClass: 'bg-amber-500',
    Icon: WifiOff,
  },
  conflict: {
    label: 'Conflict',
    classes:
      'border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-300 hover:bg-red-500/20',
    dotClass: 'bg-red-500 animate-pulse',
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
      ? `${cfg.label} (${status.pendingCount})`
      : cfg.label;

  const title =
    status.lastErrorMessage ||
    (status.indicator === 'synced' && status.localVersion > 0
      ? `Synced · Revision v${status.localVersion}`
      : status.indicator === 'syncing'
        ? 'Synchronizing encrypted vault...'
        : status.indicator === 'conflict'
          ? 'Sync conflict detected — click to resolve'
          : 'Offline — edits stay queued locally');

  const content = (
    <>
      <Icon className={`w-3.5 h-3.5 shrink-0 ${status.indicator === 'syncing' ? 'animate-spin' : ''}`} />
      <span className={compact ? 'hidden sm:inline' : ''}>{badgeLabel}</span>
    </>
  );

  const className = `min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-full border text-xs font-medium transition-colors whitespace-nowrap ${cfg.classes}`;

  if (asLink) {
    return (
      <Link to="/vault/sync" title={title} aria-label={`Sync status: ${badgeLabel}`} className={className}>
        {content}
      </Link>
    );
  }

  return (
    <span title={title} aria-label={`Sync status: ${badgeLabel}`} className={className}>
      {content}
    </span>
  );
};
