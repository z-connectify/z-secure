import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Landmark,
  Pencil,
  Plus,
  Search,
  Share2,
  Star,
  Trash2,
  Wifi,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { ConfirmModal } from '../components/CommonUI';
import { SafeShareBankModal } from '../components/SafeShareBankModal';
import {
  VaultItemModal,
  type EditableVaultItem,
  type VaultItemKind,
} from '../components/VaultItemModal';
import { computeCardExpiryReminders, maskAccountNumber } from '../services/backupService';
import {
  evaluatePasswordStrength,
  getItemMonogram,
  getSafeDomainLabel,
} from '../utils/vaultHealth';
import type {
  BankAccountRecord,
  CardRecord,
  PasswordRecord,
  SecureNoteRecord,
} from '../types/vault';

type DashboardTab = 'all' | 'account' | 'card' | 'login' | 'note';
const REVEAL_TIMEOUT_MS = 15_000;

function formatMaskedCard(last4: string): string {
  return `•••• •••• •••• ${last4}`;
}

function getCardGradient(card: CardRecord): string {
  if (card.cardType === 'Credit') {
    return 'from-[#0D1E2E] via-[#0F2C38] to-[#08121A]';
  }
  if (card.cardType === 'Prepaid') {
    return 'from-[#1B1628] via-[#261D3A] to-[#0D0F18]';
  }
  return 'from-[#0B221D] via-[#0F3128] to-[#081312]';
}

const RevealCountdownChip: React.FC<{ expiresAtMs: number; onDarkSurface?: boolean }> = ({
  expiresAtMs,
  onDarkSurface = false,
}) => {
  const [secs, setSecs] = useState(() =>
    Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000))
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000));
      setSecs(next);
    }, 500);
    return () => window.clearInterval(id);
  }, [expiresAtMs]);

  return (
    <span
      className={`text-[10px] font-mono tabular-nums ${
        onDarkSurface ? 'text-emerald-300' : 'text-emerald-700 dark:text-emerald-300'
      }`}
    >
      {secs}s
    </span>
  );
};

const RevealButton: React.FC<{
  revealed: boolean;
  expiresAtMs?: number;
  onToggle: () => void;
  label: string;
  onDarkSurface?: boolean;
}> = ({ revealed, expiresAtMs, onToggle, label, onDarkSurface = false }) => (
  <button
    type="button"
    onClick={onToggle}
    aria-pressed={revealed}
    aria-label={revealed ? `Hide ${label}` : `Reveal ${label} for 15 seconds`}
    className={`min-h-[36px] sm:min-h-[34px] px-2.5 rounded-lg inline-flex items-center justify-center gap-1.5 border transition-colors text-[11px] font-medium whitespace-nowrap ${
      onDarkSurface
        ? revealed
          ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
          : 'border-white/[0.16] bg-white/[0.07] text-slate-200 hover:bg-white/[0.14]'
        : revealed
          ? 'border-emerald-600/40 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
          : 'border-slate-200 dark:border-white/[0.1] bg-slate-100/80 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/[0.1]'
    }`}
  >
    {revealed ? <EyeOff className="w-3.5 h-3.5 shrink-0" /> : <Eye className="w-3.5 h-3.5 shrink-0" />}
    {revealed && expiresAtMs ? (
      <RevealCountdownChip expiresAtMs={expiresAtMs} onDarkSurface={onDarkSurface} />
    ) : (
      <span className="sr-only">Reveal</span>
    )}
  </button>
);

const QuickCopyButton: React.FC<{
  label: string;
  onCopy: () => void;
  onDarkSurface?: boolean;
}> = ({ label, onCopy, onDarkSurface = false }) => {
  const [copied, setCopied] = useState(false);

  const handleClick = () => {
    onCopy();
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={`Copy ${label}`}
      className={`min-h-[36px] sm:min-h-[34px] px-2.5 inline-flex items-center justify-center gap-1 rounded-lg border transition-colors text-[11px] font-medium whitespace-nowrap ${
        onDarkSurface
          ? copied
            ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
            : 'border-white/[0.16] bg-white/[0.07] text-slate-100 hover:bg-white/[0.14]'
          : copied
            ? 'border-emerald-600/45 dark:border-emerald-500/45 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
            : 'border-slate-200 dark:border-white/[0.1] bg-slate-100/80 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-white/[0.1]'
      }`}
    >
      {copied ? <Check className="w-3 h-3 shrink-0" /> : <Copy className="w-3 h-3 shrink-0" />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
};

const FavoriteStarButton: React.FC<{
  isFavorite: boolean;
  label: string;
  onToggle: () => void;
  onDarkSurface?: boolean;
}> = ({ isFavorite, label, onToggle, onDarkSurface = false }) => (
  <button
    type="button"
    onClick={onToggle}
    aria-pressed={isFavorite}
    aria-label={isFavorite ? `Unpin ${label} from favorites` : `Pin ${label} to favorites`}
    title={isFavorite ? 'Pinned to top' : 'Pin to favorites'}
    className={`w-8 h-8 rounded-lg inline-flex items-center justify-center transition-colors shrink-0 ${
      onDarkSurface
        ? isFavorite
          ? 'text-amber-300 bg-amber-500/15 hover:bg-amber-500/25'
          : 'text-slate-300/75 hover:text-amber-300 hover:bg-white/[0.1]'
        : isFavorite
          ? 'text-amber-600 dark:text-amber-400 bg-amber-500/12 hover:bg-amber-500/20'
          : 'text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
    }`}
  >
    <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
  </button>
);

export const VaultDashboardPage: React.FC = () => {
  const {
    vaultPayload,
    commitVaultUpdate,
    copySensitiveWithAutoClear,
    recordItemAccess,
    notify,
  } = useVault();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<DashboardTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [revealedMap, setRevealedMap] = useState<Record<string, number>>({});
  const [modalOpen, setModalOpen] = useState(false);
  const [modalKind, setModalKind] = useState<VaultItemKind>('account');
  const [editingItem, setEditingItem] = useState<EditableVaultItem | null>(null);
  const [shareAccount, setShareAccount] = useState<BankAccountRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: VaultItemKind;
    id: string;
    label: string;
  } | null>(null);

  // Sync deep-link query params from Spotlight Search / Sidebar / Health Popover
  const tabParam = searchParams.get('tab');
  const qParam = searchParams.get('q');
  const addParam = searchParams.get('add');
  const hasDeepLink = Boolean(
    (tabParam && ['all', 'account', 'card', 'login', 'note'].includes(tabParam)) ||
      qParam !== null ||
      (addParam && ['account', 'card', 'login', 'note'].includes(addParam))
  );
  const deepLinkKey = hasDeepLink ? `${tabParam ?? ''}|${qParam ?? ''}|${addParam ?? ''}` : '';
  const [lastDeepLinkKey, setLastDeepLinkKey] = useState('');

  if (hasDeepLink && deepLinkKey !== lastDeepLinkKey) {
    setLastDeepLinkKey(deepLinkKey);
    if (tabParam && ['all', 'account', 'card', 'login', 'note'].includes(tabParam)) {
      setActiveTab(tabParam as DashboardTab);
    }
    if (qParam !== null) {
      setSearchQuery(qParam);
    }
    if (addParam && ['account', 'card', 'login', 'note'].includes(addParam)) {
      setEditingItem(null);
      setModalKind(addParam as VaultItemKind);
      setModalOpen(true);
    }
  } else if (!hasDeepLink && lastDeepLinkKey !== '') {
    setLastDeepLinkKey('');
  }

  useEffect(() => {
    if (!hasDeepLink) return;
    const next = new URLSearchParams(searchParams);
    next.delete('tab');
    next.delete('q');
    next.delete('add');
    setSearchParams(next, { replace: true });
  }, [hasDeepLink, searchParams, setSearchParams]);

  // Automatically re-mask any revealed secret exactly at its 15-second expiry
  useEffect(() => {
    const entries = Object.entries(revealedMap);
    if (entries.length === 0) return;

    const now = Date.now();
    const soonest = Math.min(...entries.map(([, exp]) => exp));
    const wait = Math.max(0, soonest - now);

    const timer = window.setTimeout(() => {
      const cutoff = Date.now();
      setRevealedMap((prev) => {
        const next: Record<string, number> = {};
        for (const [k, exp] of Object.entries(prev)) {
          if (exp > cutoff) next[k] = exp;
        }
        return next;
      });
    }, wait);

    return () => window.clearTimeout(timer);
  }, [revealedMap]);

  const rawAccounts = vaultPayload?.accounts;
  const rawCards = vaultPayload?.cards;
  const rawLogins = vaultPayload?.logins;
  const rawNotes = vaultPayload?.notes;

  const accounts = useMemo(
    () => (Array.isArray(rawAccounts) ? rawAccounts.filter((a) => !a.isArchived) : []),
    [rawAccounts]
  );
  const cards = useMemo(
    () => (Array.isArray(rawCards) ? rawCards.filter((c) => !c.isArchived) : []),
    [rawCards]
  );
  const logins = useMemo(() => (Array.isArray(rawLogins) ? rawLogins : []), [rawLogins]);
  const notes = useMemo(() => (Array.isArray(rawNotes) ? rawNotes : []), [rawNotes]);

  const expiryReminderDays = vaultPayload?.settings?.expiryReminderDays ?? 60;
  const expiryReminders = useMemo(
    () => computeCardExpiryReminders(cards, expiryReminderDays),
    [cards, expiryReminderDays]
  );

  // Privacy-safe search strictly excludes passwords, transaction credentials, CVV, ATM PIN, note content
  const query = searchQuery.trim().toLowerCase();

  const filteredAccounts = useMemo(
    () =>
      accounts.filter((acc) => {
        if (!query) return true;
        const last4 = (acc.accountNumber ?? '').replace(/\s+/g, '').slice(-4);
        return (
          (acc.bankName ?? '').toLowerCase().includes(query) ||
          (acc.nickname ?? '').toLowerCase().includes(query) ||
          (acc.accountHolderName ?? '').toLowerCase().includes(query) ||
          (acc.ifscCode ?? '').toLowerCase().includes(query) ||
          (acc.branchName ?? '').toLowerCase().includes(query) ||
          last4.includes(query)
        );
      }),
    [accounts, query]
  );

  const filteredCards = useMemo(
    () =>
      cards.filter((card) => {
        if (!query) return true;
        return (
          (card.nickname ?? '').toLowerCase().includes(query) ||
          (card.cardholderName ?? '').toLowerCase().includes(query) ||
          (card.network ?? '').toLowerCase().includes(query) ||
          (card.cardType ?? '').toLowerCase().includes(query) ||
          (card.last4 ?? '').includes(query)
        );
      }),
    [cards, query]
  );

  const filteredLogins = useMemo(
    () =>
      logins.filter((login) => {
        if (!query) return true;
        return (
          (login.serviceName ?? '').toLowerCase().includes(query) ||
          (login.username ?? '').toLowerCase().includes(query) ||
          (login.category ?? '').toLowerCase().includes(query) ||
          (login.url ?? '').toLowerCase().includes(query)
        );
      }),
    [logins, query]
  );

  const filteredNotes = useMemo(
    () =>
      notes.filter((note) => {
        if (!query) return true;
        return (
          (note.title ?? '').toLowerCase().includes(query) ||
          (note.category ?? '').toLowerCase().includes(query)
        );
      }),
    [notes, query]
  );

  const toggleReveal = useCallback(
    (key: string, kind: VaultItemKind, id: string) => {
      setRevealedMap((prev) => {
        if (prev[key]) {
          const next = { ...prev };
          delete next[key];
          return next;
        }
        recordItemAccess(kind, id);
        return { ...prev, [key]: Date.now() + REVEAL_TIMEOUT_MS };
      });
    },
    [recordItemAccess]
  );

  const toggleFavorite = useCallback(
    async (kind: VaultItemKind, id: string, label: string, currentVal: boolean) => {
      try {
        await commitVaultUpdate((current) => {
          const now = new Date().toISOString();
          if (kind === 'account') {
            return {
              ...current,
              accounts: current.accounts.map((a) =>
                a.id === id ? { ...a, isFavorite: !currentVal, updatedAt: now } : a
              ),
            };
          }
          if (kind === 'card') {
            return {
              ...current,
              cards: current.cards.map((c) =>
                c.id === id ? { ...c, isFavorite: !currentVal, updatedAt: now } : c
              ),
            };
          }
          if (kind === 'login') {
            return {
              ...current,
              logins: (current.logins ?? []).map((l) =>
                l.id === id ? { ...l, isFavorite: !currentVal, updatedAt: now } : l
              ),
            };
          }
          return {
            ...current,
            notes: (current.notes ?? []).map((n) =>
              n.id === id ? { ...n, isFavorite: !currentVal, updatedAt: now } : n
            ),
          };
        });
        notify(
          !currentVal ? `Pinned "${label}" to Favorites.` : `Removed "${label}" from Favorites.`,
          'info'
        );
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Unable to update favorite status.', 'danger');
      }
    },
    [commitVaultUpdate, notify]
  );

  const openNetBankingPortal = (url: string, bankName: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
    notify(
      `${bankName} portal opened — use quick-copy below for your Customer ID & Password.`,
      'info'
    );
  };

  const openAddModal = (kind: VaultItemKind) => {
    setEditingItem(null);
    setModalKind(kind);
    setModalOpen(true);
  };

  const openEditModal = (item: EditableVaultItem) => {
    setEditingItem(item);
    setModalKind(item.kind);
    setModalOpen(true);
  };

  const handleSaveItem = async (item: EditableVaultItem, isEdit: boolean) => {
    await commitVaultUpdate((current) => {
      if (item.kind === 'account') {
        const nextAccounts = isEdit
          ? current.accounts.map((a) => (a.id === item.record.id ? item.record : a))
          : [item.record, ...current.accounts];
        return { ...current, accounts: nextAccounts };
      }
      if (item.kind === 'card') {
        const nextCards = isEdit
          ? current.cards.map((c) => (c.id === item.record.id ? item.record : c))
          : [item.record, ...current.cards];
        return { ...current, cards: nextCards };
      }
      if (item.kind === 'login') {
        const existingLogins = current.logins ?? [];
        const nextLogins = isEdit
          ? existingLogins.map((l) => (l.id === item.record.id ? item.record : l))
          : [item.record, ...existingLogins];
        return { ...current, logins: nextLogins };
      }
      const existingNotes = current.notes ?? [];
      const nextNotes = isEdit
        ? existingNotes.map((n) => (n.id === item.record.id ? item.record : n))
        : [item.record, ...existingNotes];
      return { ...current, notes: nextNotes };
    });
    notify(isEdit ? 'Encrypted item updated.' : 'New encrypted item sealed in vault.', 'success');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const { kind, id } = deleteTarget;
    await commitVaultUpdate((current) => {
      if (kind === 'account') {
        return { ...current, accounts: current.accounts.filter((a) => a.id !== id) };
      }
      if (kind === 'card') {
        return { ...current, cards: current.cards.filter((c) => c.id !== id) };
      }
      if (kind === 'login') {
        return { ...current, logins: (current.logins ?? []).filter((l) => l.id !== id) };
      }
      return { ...current, notes: (current.notes ?? []).filter((n) => n.id !== id) };
    });
    setDeleteTarget(null);
    notify('Item deleted from encrypted vault.', 'info');
  };

  const showAccounts = activeTab === 'all' || activeTab === 'account';
  const showCards = activeTab === 'all' || activeTab === 'card';
  const showLogins = activeTab === 'all' || activeTab === 'login';
  const showNotes = activeTab === 'all' || activeTab === 'note';

  // Pinned Favorites Row (honors active category tab & search query)
  const pinnedCards = showCards ? filteredCards.filter((c) => c.isFavorite) : [];
  const pinnedAccounts = showAccounts ? filteredAccounts.filter((a) => a.isFavorite) : [];
  const pinnedLogins = showLogins ? filteredLogins.filter((l) => l.isFavorite) : [];
  const pinnedNotes = showNotes ? filteredNotes.filter((n) => n.isFavorite) : [];
  const hasPinned =
    pinnedCards.length + pinnedAccounts.length + pinnedLogins.length + pinnedNotes.length > 0;

  const remainingCards = showCards ? filteredCards.filter((c) => !c.isFavorite) : [];
  const remainingAccounts = showAccounts ? filteredAccounts.filter((a) => !a.isFavorite) : [];
  const remainingLogins = showLogins ? filteredLogins.filter((l) => !l.isFavorite) : [];
  const remainingNotes = showNotes ? filteredNotes.filter((n) => !n.isFavorite) : [];

  const totalVisible =
    (showAccounts ? filteredAccounts.length : 0) +
    (showCards ? filteredCards.length : 0) +
    (showLogins ? filteredLogins.length : 0) +
    (showNotes ? filteredNotes.length : 0);

  const totalAll = accounts.length + cards.length + logins.length + notes.length;

  const statCards: Array<{
    tab: DashboardTab;
    label: string;
    count: number;
    Icon: React.FC<{ className?: string }>;
    accent: string;
  }> = [
    {
      tab: 'account',
      label: 'Bank Accounts',
      count: accounts.length,
      Icon: Landmark,
      accent: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      tab: 'card',
      label: 'Payment Cards',
      count: cards.length,
      Icon: CreditCard,
      accent: 'text-sky-600 dark:text-cyan-400',
    },
    {
      tab: 'login',
      label: 'Passwords & IDs',
      count: logins.length,
      Icon: KeyRound,
      accent: 'text-indigo-600 dark:text-indigo-400',
    },
    {
      tab: 'note',
      label: 'Secure Notes',
      count: notes.length,
      Icon: FileText,
      accent: 'text-amber-600 dark:text-amber-400',
    },
  ];

  const tabs: Array<{ id: DashboardTab; label: string; count: number }> = [
    { id: 'all', label: 'All', count: totalAll },
    { id: 'account', label: 'Bank Accounts', count: accounts.length },
    { id: 'card', label: 'Payment Cards', count: cards.length },
    { id: 'login', label: 'Passwords & IDs', count: logins.length },
    { id: 'note', label: 'Secure Notes', count: notes.length },
  ];

  const renderCardTile = (card: CardRecord) => {
    const revealKey = `card:${card.id}`;
    const expiresAtMs = revealedMap[revealKey];
    const revealed = Boolean(expiresAtMs);
    const expLabel = `${String(card.expiryMonth).padStart(2, '0')}/${String(card.expiryYear).slice(-2)}`;

    return (
      <div
        key={card.id}
        className={`relative overflow-hidden rounded-2xl border border-white/[0.12] bg-gradient-to-br ${getCardGradient(card)} p-5 flex flex-col justify-between gap-4 shadow-[0_14px_38px_rgba(15,23,42,0.28)] dark:shadow-[0_14px_38px_rgba(0,0,0,0.45)] transition-colors hover:border-emerald-400/45`}
      >
        {/* Subtle specular sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full bg-white/[0.06] blur-2xl"
        />

        <div className="relative flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-mono text-emerald-300/90 truncate">
              {card.network} · {card.cardType}
            </p>
            <h3 className="mt-1 font-display text-base font-semibold text-white truncate">
              {card.nickname}
            </h3>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <Wifi className="w-4 h-4 rotate-90 text-white/35 mr-1 hidden sm:block" aria-hidden="true" />
            <FavoriteStarButton
              isFavorite={card.isFavorite}
              label={card.nickname}
              onDarkSurface
              onToggle={() => void toggleFavorite('card', card.id, card.nickname, card.isFavorite)}
            />
            <button
              type="button"
              onClick={() => openEditModal({ kind: 'card', record: card })}
              aria-label={`Edit ${card.nickname}`}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/[0.1]"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                setDeleteTarget({ kind: 'card', id: card.id, label: card.nickname })
              }
              aria-label={`Delete ${card.nickname}`}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-red-300 hover:bg-red-500/15"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="relative space-y-2">
          {/* Metallic EMV Chip + Number */}
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="w-9 h-6 rounded-md bg-gradient-to-br from-amber-200/80 via-yellow-300/60 to-amber-500/50 border border-amber-100/40 shrink-0"
            />
            <p className="font-mono text-sm sm:text-[16px] tracking-[0.12em] tabular-nums text-white truncate">
              {revealed ? card.cardNumber : formatMaskedCard(card.last4)}
            </p>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-300 gap-2">
            <span className="truncate">{card.cardholderName}</span>
            <span className="font-mono tabular-nums shrink-0">Exp {expLabel}</span>
          </div>

          {card.highRiskConsentAccepted && card.cvv && (
            <p className="text-[11px] font-mono tabular-nums text-emerald-300/90">
              CVV: {revealed ? card.cvv : '•••'}
            </p>
          )}
        </div>

        <div className="relative flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-white/[0.1]">
          <RevealButton
            revealed={revealed}
            expiresAtMs={expiresAtMs}
            onToggle={() => toggleReveal(revealKey, 'card', card.id)}
            label="card details"
            onDarkSurface
          />
          <QuickCopyButton
            label="Number"
            onDarkSurface
            onCopy={() =>
              void copySensitiveWithAutoClear(
                'Card number',
                card.cardNumber.replace(/\s+/g, '')
              )
            }
          />
          {card.highRiskConsentAccepted && card.cvv && (
            <QuickCopyButton
              label="CVV"
              onDarkSurface
              onCopy={() => void copySensitiveWithAutoClear('CVV', card.cvv!)}
            />
          )}
        </div>
      </div>
    );
  };

  const renderAccountCard = (acc: BankAccountRecord) => {
    const revealKey = `account:${acc.id}`;
    const expiresAtMs = revealedMap[revealKey];
    const revealed = Boolean(expiresAtMs);
    const label = acc.nickname || acc.bankName;

    return (
      <div
        key={acc.id}
        className="rounded-2xl border border-slate-200/85 dark:border-white/[0.1] bg-white dark:bg-slate-900/70 backdrop-blur-md p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-emerald-500/45 dark:hover:border-emerald-500/35 transition-colors"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-emerald-500/12 border border-emerald-600/20 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-display font-bold text-xs inline-flex items-center justify-center shrink-0">
              {getItemMonogram(acc.bankName)}
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 truncate">
                {acc.bankName} · {acc.accountType}
              </p>
              <h3 className="mt-0.5 font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                {label}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <FavoriteStarButton
              isFavorite={acc.isFavorite}
              label={label}
              onToggle={() => void toggleFavorite('account', acc.id, label, acc.isFavorite)}
            />
            <Link
              to={`/vault/accounts/${acc.id}`}
              aria-label={`Open full details for ${label}`}
              title="Open account details"
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-slate-100 dark:hover:bg-white/[0.08]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => openEditModal({ kind: 'account', record: acc })}
              aria-label={`Edit ${label}`}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08]"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget({ kind: 'account', id: acc.id, label })}
              aria-label={`Delete ${label}`}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-500/15"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Account Metadata Rows */}
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Account No.</span>
            <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums truncate">
              {revealed ? acc.accountNumber : maskAccountNumber(acc.accountNumber ?? '')}
            </span>
          </div>
          {acc.ifscCode && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">IFSC / SWIFT</span>
              <span className="font-mono text-slate-800 dark:text-slate-200">{acc.ifscCode}</span>
            </div>
          )}
          {acc.bankingUserId && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Customer / User ID</span>
              <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
                {revealed ? acc.bankingUserId : '••••••••'}
              </span>
            </div>
          )}
        </div>

        {/* Prominent Niche Actions: Open NetBanking + Share Receive Details */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {acc.internetBankingUrl && (
            <button
              type="button"
              onClick={() => openNetBankingPortal(acc.internetBankingUrl, acc.bankName)}
              className="min-h-[38px] px-3 flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <span>Open NetBanking</span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShareAccount(acc)}
            className="min-h-[38px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-white/[0.04] hover:border-emerald-500/45 hover:text-emerald-700 dark:hover:text-emerald-300 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5 shrink-0" />
            <span>Share Receive Details</span>
          </button>
        </div>

        {/* Granular Quick Copy Actions */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-slate-200/80 dark:border-white/[0.08]">
          <RevealButton
            revealed={revealed}
            expiresAtMs={expiresAtMs}
            onToggle={() => toggleReveal(revealKey, 'account', acc.id)}
            label="account details"
          />
          <QuickCopyButton
            label="Acct No."
            onCopy={() => void copySensitiveWithAutoClear('Account number', acc.accountNumber)}
          />
          {acc.ifscCode && (
            <QuickCopyButton
              label="IFSC"
              onCopy={() => void copySensitiveWithAutoClear('IFSC code', acc.ifscCode)}
            />
          )}
          {acc.bankingUserId && (
            <QuickCopyButton
              label="User ID"
              onCopy={() => void copySensitiveWithAutoClear('Customer / User ID', acc.bankingUserId)}
            />
          )}
          {acc.loginPassword && (
            <QuickCopyButton
              label="Password"
              onCopy={() => void copySensitiveWithAutoClear('Login password', acc.loginPassword)}
            />
          )}
        </div>
      </div>
    );
  };

  const renderLoginCard = (login: PasswordRecord) => {
    const revealKey = `login:${login.id}`;
    const expiresAtMs = revealedMap[revealKey];
    const revealed = Boolean(expiresAtMs);
    const domain = getSafeDomainLabel(login.url);
    const strength = login.password ? evaluatePasswordStrength(login.password) : null;

    return (
      <div
        key={login.id}
        className="rounded-2xl border border-slate-200/85 dark:border-white/[0.1] bg-white dark:bg-slate-900/70 backdrop-blur-md p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-indigo-500/45 dark:hover:border-indigo-500/40 transition-colors"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-indigo-500/12 border border-indigo-500/25 text-indigo-700 dark:text-indigo-300 font-display font-bold text-xs inline-flex items-center justify-center shrink-0">
              {getItemMonogram(login.serviceName)}
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-mono text-indigo-700 dark:text-indigo-300 truncate">
                {login.category}
                {domain ? ` · ${domain}` : ''}
              </p>
              <h3 className="mt-0.5 font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                {login.serviceName}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <FavoriteStarButton
              isFavorite={login.isFavorite}
              label={login.serviceName}
              onToggle={() =>
                void toggleFavorite('login', login.id, login.serviceName, login.isFavorite)
              }
            />
            {login.url && (
              <a
                href={login.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open ${login.serviceName}`}
                title="Open website"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-slate-100 dark:hover:bg-white/[0.08]"
              >
                <ArrowUpRight className="w-4 h-4" />
              </a>
            )}
            <button
              type="button"
              onClick={() => openEditModal({ kind: 'login', record: login })}
              aria-label={`Edit ${login.serviceName}`}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08]"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                setDeleteTarget({ kind: 'login', id: login.id, label: login.serviceName })
              }
              aria-label={`Delete ${login.serviceName}`}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-500/15"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="space-y-1.5 text-xs">
          {login.username && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Username</span>
              <span className="font-mono text-slate-900 dark:text-slate-100 truncate">
                {login.username}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Password</span>
            <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
              {revealed ? login.password || '—' : '••••••••••••'}
            </span>
          </div>
          {strength && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Strength</span>
              <span
                className={`text-[11px] font-medium tabular-nums ${
                  strength.score >= 3
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : strength.score === 2
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-red-700 dark:text-red-400'
                }`}
              >
                {strength.label} · {strength.bits} bits
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-slate-200/80 dark:border-white/[0.08]">
          <RevealButton
            revealed={revealed}
            expiresAtMs={expiresAtMs}
            onToggle={() => toggleReveal(revealKey, 'login', login.id)}
            label="password"
          />
          {login.username && (
            <QuickCopyButton
              label="User ID"
              onCopy={() => void copySensitiveWithAutoClear('User ID', login.username)}
            />
          )}
          {login.password && (
            <QuickCopyButton
              label="Password"
              onCopy={() => void copySensitiveWithAutoClear('Password', login.password)}
            />
          )}
        </div>
      </div>
    );
  };

  const renderNoteCard = (note: SecureNoteRecord) => {
    const revealKey = `note:${note.id}`;
    const expiresAtMs = revealedMap[revealKey];
    const revealed = Boolean(expiresAtMs);

    return (
      <div
        key={note.id}
        className="rounded-2xl border border-slate-200/85 dark:border-white/[0.1] bg-white dark:bg-slate-900/70 backdrop-blur-md p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-amber-500/45 dark:hover:border-amber-500/35 transition-colors"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-mono text-amber-700 dark:text-amber-300 truncate">
              {note.category}
            </p>
            <h3 className="mt-0.5 font-display text-base font-semibold text-slate-900 dark:text-white truncate">
              {note.title}
            </h3>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <FavoriteStarButton
              isFavorite={note.isFavorite}
              label={note.title}
              onToggle={() => void toggleFavorite('note', note.id, note.title, note.isFavorite)}
            />
            <button
              type="button"
              onClick={() => openEditModal({ kind: 'note', record: note })}
              aria-label={`Edit ${note.title}`}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08]"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget({ kind: 'note', id: note.id, label: note.title })}
              aria-label={`Delete ${note.title}`}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-500/15"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <p className="font-mono text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap break-words line-clamp-3">
          {revealed ? note.content || '—' : '••••••••••••••••••••••••••••••'}
        </p>

        <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-slate-200/80 dark:border-white/[0.08]">
          <RevealButton
            revealed={revealed}
            expiresAtMs={expiresAtMs}
            onToggle={() => toggleReveal(revealKey, 'note', note.id)}
            label="note content"
          />
          {note.content && (
            <QuickCopyButton
              label="Copy Note"
              onCopy={() => void copySensitiveWithAutoClear('Secure note', note.content)}
            />
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Quick Action */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-white">
            Your Encrypted Vault
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Zero-knowledge banking accounts, virtual cards, logins, and recovery notes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openAddModal('account')}
          className="min-h-[44px] px-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Item</span>
        </button>
      </div>

      {/* Overview Stat Cards */}
      <section aria-label="Encrypted item overview" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {statCards.map(({ tab, label, count, Icon, accent }) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab((prev) => (prev === tab ? 'all' : tab))}
              className={`rounded-2xl border p-4 sm:p-5 text-left transition-colors ${
                active
                  ? 'border-emerald-500/50 dark:border-emerald-500/45 bg-emerald-50 dark:bg-emerald-500/[0.08]'
                  : 'border-slate-200/85 dark:border-white/[0.09] bg-white dark:bg-slate-900/70 hover:border-slate-300 dark:hover:border-white/[0.18]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                  {label}
                </span>
                <Icon className={`w-4 h-4 shrink-0 ${accent}`} />
              </div>
              <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                {count}
              </p>
            </button>
          );
        })}
      </section>

      {/* Card Expiry Reminder Alert */}
      {expiryReminders.length > 0 && (
        <section
          aria-label="Card expiry reminders"
          className="rounded-2xl border border-amber-400/50 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/[0.08] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-100"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="truncate">
              {expiryReminders.length} payment card{expiryReminders.length > 1 ? 's' : ''} expiring
              soon or expired ({expiryReminders[0].nickname} · •••• {expiryReminders[0].last4}).
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('card')}
            className="text-amber-700 dark:text-amber-300 font-semibold hover:underline shrink-0"
          >
            View Cards
          </button>
        </section>
      )}

      {/* Search & Category Tabs Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter vault items by category"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-emerald-600/40 dark:border-emerald-500/45 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-white/[0.08] bg-white dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/[0.16]'
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[10px] opacity-80 tabular-nums">{tab.count}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter this view..."
            aria-label="Filter displayed vault items"
            className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-slate-900/70 pl-10 pr-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500/50"
          />
        </div>
      </div>

      {/* Vault Item Grid or Empty State */}
      {totalVisible === 0 ? (
        <div className="rounded-3xl border border-slate-200/85 dark:border-white/[0.09] bg-white dark:bg-slate-900/70 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/12 border border-emerald-600/25 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <Landmark className="w-6 h-6" />
          </div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {totalAll === 0 ? 'Your encrypted vault is sealed and ready' : 'No matching vault items'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            {totalAll === 0
              ? 'Add your first bank account, payment card, password, or secure note. Everything encrypts inside your browser with AES-256-GCM.'
              : 'Try clearing your filter text or switching category tabs.'}
          </p>
          {totalAll === 0 && (
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => openAddModal('account')}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Add Bank Account
              </button>
              <button
                type="button"
                onClick={() => openAddModal('card')}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-white/[0.14] bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-slate-800 dark:text-slate-100 text-xs font-medium inline-flex items-center gap-1.5"
              >
                <CreditCard className="w-4 h-4 text-sky-600 dark:text-cyan-400" />
                Add Payment Card
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          {/* Pinned Favorites Row */}
          {hasPinned && (
            <section aria-label="Pinned Favorites" className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                Pinned Favorites
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {pinnedCards.map(renderCardTile)}
                {pinnedAccounts.map(renderAccountCard)}
                {pinnedLogins.map(renderLoginCard)}
                {pinnedNotes.map(renderNoteCard)}
              </div>
            </section>
          )}

          {showCards && remainingCards.length > 0 && (
            <section aria-label="Payment Cards" className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-sky-600 dark:text-cyan-400" />
                Payment Cards
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {remainingCards.map(renderCardTile)}
              </div>
            </section>
          )}

          {showAccounts && remainingAccounts.length > 0 && (
            <section aria-label="Bank Accounts" className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <Landmark className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Bank Accounts
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {remainingAccounts.map(renderAccountCard)}
              </div>
            </section>
          )}

          {showLogins && remainingLogins.length > 0 && (
            <section aria-label="Passwords and IDs" className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Passwords &amp; IDs
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {remainingLogins.map(renderLoginCard)}
              </div>
            </section>
          )}

          {showNotes && remainingNotes.length > 0 && (
            <section aria-label="Secure Notes" className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                Secure Notes
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {remainingNotes.map(renderNoteCard)}
              </div>
            </section>
          )}
        </div>
      )}

      <VaultItemModal
        open={modalOpen}
        initialKind={modalKind}
        editing={editingItem}
        onClose={() => {
          setModalOpen(false);
          setEditingItem(null);
          setModalKind('account');
        }}
        onSave={handleSaveItem}
      />

      <SafeShareBankModal
        account={shareAccount}
        onClose={() => setShareAccount(null)}
        onNotify={notify}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Encrypted Item?"
        description={`Remove "${deleteTarget?.label ?? ''}" permanently from your encrypted vault and sync this update to Google Drive?`}
        confirmLabel="Delete Item"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
