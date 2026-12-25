import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CreditCard,
  Download,
  FileText,
  KeyRound,
  Landmark,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  SunMoon,
  X,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { useTheme } from '../hooks/useTheme';
import { triggerEncryptedBackupDownload } from '../services/backupService';

interface SpotlightEntry {
  id: string;
  group: 'Bank Accounts' | 'Payment Cards' | 'Passwords & IDs' | 'Secure Notes' | 'Quick Actions';
  title: string;
  subtitle: string;
  Icon: React.FC<{ className?: string }>;
  iconTone: string;
  onSelect: () => void;
}

interface SpotlightSearchModalProps {
  open: boolean;
  onClose: () => void;
  onOpenRecoveryModal: () => void;
}

export const SpotlightSearchModal: React.FC<SpotlightSearchModalProps> = ({
  open,
  onClose,
  onOpenRecoveryModal,
}) => {
  if (!open) return null;
  return (
    <SpotlightSearchModalInner
      onClose={onClose}
      onOpenRecoveryModal={onOpenRecoveryModal}
    />
  );
};

const SpotlightSearchModalInner: React.FC<{
  onClose: () => void;
  onOpenRecoveryModal: () => void;
}> = ({ onClose, onOpenRecoveryModal }) => {
  const { vaultPayload, envelope, lockVault, notify } = useVault();
  const { cycleTheme } = useTheme();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.clearTimeout(id);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Privacy-safe search strictly excludes passwords, transaction PINs, full card numbers, CVV, ATM PIN, note bodies
  const entries = useMemo<SpotlightEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const results: SpotlightEntry[] = [];

    const accounts = (vaultPayload?.accounts ?? []).filter((a) => !a.isArchived);
    for (const acc of accounts) {
      const last4 = (acc.accountNumber ?? '').replace(/\s+/g, '').slice(-4);
      const haystack = `${acc.bankName} ${acc.nickname} ${acc.accountHolderName} ${acc.ifscCode} ${acc.branchName} ${last4}`.toLowerCase();
      if (!q || haystack.includes(q)) {
        results.push({
          id: `acc:${acc.id}`,
          group: 'Bank Accounts',
          title: acc.nickname || acc.bankName,
          subtitle: `${acc.bankName} · •••• ${last4}${acc.ifscCode ? ` · ${acc.ifscCode}` : ''}`,
          Icon: Landmark,
          iconTone: 'text-emerald-600 dark:text-emerald-400',
          onSelect: () => {
            onClose();
            navigate(`/vault/accounts/${acc.id}`);
          },
        });
      }
    }

    const cards = (vaultPayload?.cards ?? []).filter((c) => !c.isArchived);
    for (const card of cards) {
      const haystack = `${card.nickname} ${card.cardholderName} ${card.network} ${card.cardType} ${card.last4}`.toLowerCase();
      if (!q || haystack.includes(q)) {
        results.push({
          id: `card:${card.id}`,
          group: 'Payment Cards',
          title: card.nickname,
          subtitle: `${card.network} ${card.cardType} · •••• ${card.last4}`,
          Icon: CreditCard,
          iconTone: 'text-sky-600 dark:text-cyan-400',
          onSelect: () => {
            onClose();
            navigate(`/vault?tab=card&q=${encodeURIComponent(card.last4)}`);
          },
        });
      }
    }

    const logins = vaultPayload?.logins ?? [];
    for (const login of logins) {
      const haystack = `${login.serviceName} ${login.username} ${login.category} ${login.url}`.toLowerCase();
      if (!q || haystack.includes(q)) {
        results.push({
          id: `login:${login.id}`,
          group: 'Passwords & IDs',
          title: login.serviceName,
          subtitle: `${login.category}${login.username ? ` · ${login.username}` : ''}`,
          Icon: KeyRound,
          iconTone: 'text-indigo-600 dark:text-indigo-400',
          onSelect: () => {
            onClose();
            navigate(`/vault?tab=login&q=${encodeURIComponent(login.serviceName)}`);
          },
        });
      }
    }

    const notes = vaultPayload?.notes ?? [];
    for (const note of notes) {
      const haystack = `${note.title} ${note.category}`.toLowerCase();
      if (!q || haystack.includes(q)) {
        results.push({
          id: `note:${note.id}`,
          group: 'Secure Notes',
          title: note.title,
          subtitle: note.category,
          Icon: FileText,
          iconTone: 'text-amber-600 dark:text-amber-400',
          onSelect: () => {
            onClose();
            navigate(`/vault?tab=note&q=${encodeURIComponent(note.title)}`);
          },
        });
      }
    }

    const quickActions: SpotlightEntry[] = [
      {
        id: 'act:add-account',
        group: 'Quick Actions',
        title: 'Add Bank Account',
        subtitle: 'Encrypt a new bank account & NetBanking portal',
        Icon: Plus,
        iconTone: 'text-emerald-600 dark:text-emerald-400',
        onSelect: () => {
          onClose();
          navigate('/vault?add=account');
        },
      },
      {
        id: 'act:add-card',
        group: 'Quick Actions',
        title: 'Add Payment Card',
        subtitle: 'Store debit, credit, or prepaid card metadata',
        Icon: CreditCard,
        iconTone: 'text-sky-600 dark:text-cyan-400',
        onSelect: () => {
          onClose();
          navigate('/vault?add=card');
        },
      },
      {
        id: 'act:recovery',
        group: 'Quick Actions',
        title: 'Recovery Key Status & Regenerate',
        subtitle: 'Check recovery wrapper status or rotate key',
        Icon: ShieldCheck,
        iconTone: 'text-emerald-600 dark:text-emerald-400',
        onSelect: () => {
          onClose();
          onOpenRecoveryModal();
        },
      },
      {
        id: 'act:export',
        group: 'Quick Actions',
        title: 'Export Encrypted Backup (.zsecure)',
        subtitle: 'Download offline encrypted vault snapshot',
        Icon: Download,
        iconTone: 'text-slate-600 dark:text-slate-300',
        onSelect: () => {
          onClose();
          if (!envelope) {
            notify('No encrypted vault available to export yet.', 'warning');
            return;
          }
          const filename = triggerEncryptedBackupDownload(envelope);
          notify(`Exported encrypted backup (${filename}).`, 'success');
        },
      },
      {
        id: 'act:theme',
        group: 'Quick Actions',
        title: 'Toggle Color Theme',
        subtitle: 'Cycle Dark, Light, and System appearance',
        Icon: SunMoon,
        iconTone: 'text-amber-600 dark:text-amber-400',
        onSelect: () => {
          cycleTheme();
          onClose();
        },
      },
      {
        id: 'act:lock',
        group: 'Quick Actions',
        title: 'Lock Vault Now',
        subtitle: 'Clear encryption keys from browser RAM',
        Icon: Lock,
        iconTone: 'text-red-600 dark:text-red-400',
        onSelect: () => {
          onClose();
          lockVault();
        },
      },
    ];

    for (const action of quickActions) {
      if (!q || `${action.title} ${action.subtitle}`.toLowerCase().includes(q)) {
        results.push(action);
      }
    }

    return results.slice(0, 18);
  }, [cycleTheme, envelope, lockVault, navigate, notify, onClose, onOpenRecoveryModal, query, vaultPayload]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (entries.length ? (prev + 1) % entries.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (entries.length ? (prev - 1 + entries.length) % entries.length : 0));
      } else if (e.key === 'Enter' && entries[selectedIndex]) {
        e.preventDefault();
        entries[selectedIndex].onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [entries, onClose, selectedIndex]);

  useEffect(() => {
    const activeEl = listRef.current?.querySelector<HTMLElement>(`[data-idx="${selectedIndex}"]`);
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  const grouped: Array<{ label: SpotlightEntry['group']; items: Array<{ entry: SpotlightEntry; flatIdx: number }> }> = [];
  entries.forEach((entry, flatIdx) => {
    const existing = grouped.find((g) => g.label === entry.group);
    if (existing) existing.items.push({ entry, flatIdx });
    else grouped.push({ label: entry.group, items: [{ entry, flatIdx }] });
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Spotlight Vault Search"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md no-print"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] sm:max-w-[480px] rounded-2xl border border-slate-200 dark:border-white/[0.12] bg-white/98 dark:bg-[#0D1320]/98 shadow-2xl overflow-hidden flex flex-col max-h-[78dvh]"
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-2.5 px-4 h-12 border-b border-slate-200 dark:border-white/[0.08] shrink-0">
          <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Search banks, cards, logins, notes, or commands..."
            aria-label="Search encrypted vault metadata"
            autoComplete="off"
            spellCheck={false}
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none min-w-0"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div
          ref={listRef}
          className="flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] p-2 space-y-2.5"
        >
          {grouped.length === 0 ? (
            <div className="py-10 px-4 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                No matching items found
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Search matches non-secret titles, bank names, IFSC codes, usernames, and last 4 digits only.
              </p>
            </div>
          ) : (
            grouped.map((group) => (
              <div key={group.label} className="space-y-0.5">
                <p className="px-3 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {group.label}
                </p>
                {group.items.map(({ entry, flatIdx }) => {
                  const Icon = entry.Icon;
                  const active = flatIdx === selectedIndex;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      data-idx={flatIdx}
                      onMouseEnter={() => setSelectedIndex(flatIdx)}
                      onClick={entry.onSelect}
                      className={`w-full min-h-[46px] px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left transition-colors ${
                        active
                          ? 'bg-emerald-500/12 dark:bg-emerald-500/16 text-slate-900 dark:text-white'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-lg inline-flex items-center justify-center bg-slate-100 dark:bg-white/[0.05] shrink-0 ${entry.iconTone}`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{entry.title}</p>
                          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate tabular-nums">
                            {entry.subtitle}
                          </p>
                        </div>
                      </div>
                      <ArrowRight
                        className={`w-3.5 h-3.5 shrink-0 transition-opacity ${
                          active ? 'opacity-90 text-emerald-600 dark:text-emerald-400' : 'opacity-0'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Minimal Keyboard Hint Footer */}
        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
          <span>Privacy-safe metadata search · Secrets excluded</span>
          <span className="hidden sm:inline font-mono">↑↓ Navigate · ↵ Open · Esc Close</span>
        </div>
      </div>
    </div>
  );
};
