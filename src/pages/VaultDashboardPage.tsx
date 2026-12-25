import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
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
  Trash2,
  Wifi,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { ConfirmModal } from '../components/CommonUI';
import {
  VaultItemModal,
  type EditableVaultItem,
  type VaultItemKind,
} from '../components/VaultItemModal';
import { computeCardExpiryReminders, maskAccountNumber } from '../services/backupService';
import type {
  BankAccountRecord,
  CardRecord,
  PasswordRecord,
  SecureNoteRecord,
} from '../types/vault';

type DashboardTab = 'all' | 'account' | 'card' | 'login' | 'note';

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

const RevealCopyButton: React.FC<{
  revealed: boolean;
  onToggle: () => void;
  label: string;
}> = ({ revealed, onToggle, label }) => (
  <button
    type="button"
    onClick={onToggle}
    aria-pressed={revealed}
    aria-label={revealed ? `Hide ${label}` : `Reveal ${label}`}
    className={`w-8 h-8 rounded-lg inline-flex items-center justify-center border transition-colors ${
      revealed
        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
        : 'border-white/[0.1] bg-white/[0.04] text-slate-300 hover:bg-white/[0.1]'
    }`}
  >
    {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
  </button>
);

const QuickCopyButton: React.FC<{
  label: string;
  onCopy: () => void;
  compact?: boolean;
}> = ({ label, onCopy, compact = false }) => {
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
      className={`inline-flex items-center justify-center gap-1 rounded-lg border transition-colors text-[11px] font-medium whitespace-nowrap ${
        compact ? 'h-8 px-2.5' : 'h-8 px-2.5'
      } ${
        copied
          ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
          : 'border-white/[0.1] bg-white/[0.04] text-slate-200 hover:bg-white/[0.1]'
      }`}
    >
      {copied ? <Check className="w-3 h-3 shrink-0" /> : <Copy className="w-3 h-3 shrink-0" />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
};

export const VaultDashboardPage: React.FC = () => {
  const {
    vaultPayload,
    commitVaultUpdate,
    copySensitiveWithAutoClear,
    recordItemAccess,
    notify,
  } = useVault();

  const [activeTab, setActiveTab] = useState<DashboardTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [modalOpen, setModalOpen] = useState(false);
  const [modalKind, setModalKind] = useState<VaultItemKind>('account');
  const [editingItem, setEditingItem] = useState<EditableVaultItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: VaultItemKind;
    id: string;
    label: string;
  } | null>(null);

  // Auto-remask any revealed secrets after 20 seconds
  const hasRevealed = Object.values(revealedIds).some(Boolean);
  useEffect(() => {
    if (!hasRevealed) return;
    const t = window.setTimeout(() => setRevealedIds({}), 20_000);
    return () => window.clearTimeout(t);
  }, [hasRevealed, revealedIds]);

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
      setRevealedIds((prev) => {
        const next = !prev[key];
        if (next) recordItemAccess(kind, id);
        return { ...prev, [key]: next };
      });
    },
    [recordItemAccess]
  );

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
      accent: 'text-emerald-400',
    },
    {
      tab: 'card',
      label: 'Payment Cards',
      count: cards.length,
      Icon: CreditCard,
      accent: 'text-cyan-400',
    },
    {
      tab: 'login',
      label: 'Passwords & IDs',
      count: logins.length,
      Icon: KeyRound,
      accent: 'text-indigo-400',
    },
    {
      tab: 'note',
      label: 'Secure Notes',
      count: notes.length,
      Icon: FileText,
      accent: 'text-amber-400',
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
    const revealed = Boolean(revealedIds[revealKey]);
    const expLabel = `${String(card.expiryMonth).padStart(2, '0')}/${String(card.expiryYear).slice(-2)}`;

    return (
      <div
        key={card.id}
        className={`rounded-2xl border border-white/[0.12] bg-gradient-to-br ${getCardGradient(card)} p-5 flex flex-col justify-between gap-4 shadow-[0_14px_38px_rgba(0,0,0,0.45)] transition-colors hover:border-emerald-500/40`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-emerald-300/90">
              {card.cardType} · {card.network}
            </p>
            <h3 className="mt-1 font-display text-base font-semibold text-white truncate">
              {card.nickname}
            </h3>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Wifi className="w-4 h-4 rotate-90 text-white/35 mr-1" aria-hidden="true" />
            <button
              type="button"
              onClick={() => openEditModal({ kind: 'card', record: card })}
              aria-label={`Edit ${card.nickname}`}
              className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/[0.1]"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                setDeleteTarget({ kind: 'card', id: card.id, label: card.nickname })
              }
              aria-label={`Delete ${card.nickname}`}
              className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-red-300 hover:bg-red-500/15"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="font-mono text-base sm:text-[17px] tracking-[0.14em] tabular-nums text-white">
            {revealed ? card.cardNumber : formatMaskedCard(card.last4)}
          </p>
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span className="truncate">{card.cardholderName}</span>
            <span className="font-mono tabular-nums shrink-0">EXP {expLabel}</span>
          </div>
          {card.highRiskConsentAccepted && card.cvv && (
            <p className="text-[11px] font-mono text-emerald-300/90">
              CVV: {revealed ? card.cvv : '•••'}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/[0.08]">
          <RevealCopyButton
            revealed={revealed}
            onToggle={() => toggleReveal(revealKey, 'card', card.id)}
            label="card details"
          />
          <QuickCopyButton
            label="Number"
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
              onCopy={() => void copySensitiveWithAutoClear('CVV', card.cvv!)}
            />
          )}
        </div>
      </div>
    );
  };

  const renderAccountCard = (acc: BankAccountRecord) => {
    const revealKey = `account:${acc.id}`;
    const revealed = Boolean(revealedIds[revealKey]);

    return (
      <div
        key={acc.id}
        className="rounded-2xl border border-white/[0.1] bg-[#0F1624]/90 backdrop-blur-md p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-emerald-500/35 transition-colors"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 truncate">
              {acc.bankName} · {acc.accountType}
            </p>
            <h3 className="mt-0.5 font-display text-base font-semibold text-white truncate">
              {acc.nickname || acc.accountHolderName}
            </h3>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Link
              to={`/vault/accounts/${acc.id}`}
              aria-label={`Open details for ${acc.nickname || acc.bankName}`}
              className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-emerald-300 hover:bg-white/[0.08]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => openEditModal({ kind: 'account', record: acc })}
              aria-label={`Edit ${acc.nickname || acc.bankName}`}
              className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.08]"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                setDeleteTarget({
                  kind: 'account',
                  id: acc.id,
                  label: acc.nickname || acc.bankName,
                })
              }
              aria-label={`Delete ${acc.nickname || acc.bankName}`}
              className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-red-300 hover:bg-red-500/15"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400">Account No.</span>
            <span className="font-mono text-slate-100 tabular-nums truncate">
              {revealed ? acc.accountNumber : maskAccountNumber(acc.accountNumber ?? '')}
            </span>
          </div>
          {acc.ifscCode && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">IFSC</span>
              <span className="font-mono text-slate-200">{acc.ifscCode}</span>
            </div>
          )}
          {acc.bankingUserId && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">User ID</span>
              <span className="font-mono text-slate-200 truncate">
                {revealed ? acc.bankingUserId : '••••••••'}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/[0.08]">
          <RevealCopyButton
            revealed={revealed}
            onToggle={() => toggleReveal(revealKey, 'account', acc.id)}
            label="account details"
          />
          <QuickCopyButton
            label="Acct No."
            onCopy={() => void copySensitiveWithAutoClear('Account number', acc.accountNumber)}
          />
          {acc.loginPassword && (
            <QuickCopyButton
              label="Password"
              onCopy={() => void copySensitiveWithAutoClear('Login password', acc.loginPassword)}
            />
          )}
          {acc.ifscCode && (
            <QuickCopyButton
              label="IFSC"
              onCopy={() => void copySensitiveWithAutoClear('IFSC code', acc.ifscCode)}
            />
          )}
        </div>
      </div>
    );
  };

  const renderLoginCard = (login: PasswordRecord) => {
    const revealKey = `login:${login.id}`;
    const revealed = Boolean(revealedIds[revealKey]);

    return (
      <div
        key={login.id}
        className="rounded-2xl border border-white/[0.1] bg-[#0F1624]/90 backdrop-blur-md p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-indigo-500/40 transition-colors"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-mono uppercase tracking-wider text-indigo-300">
              {login.category}
            </p>
            <h3 className="mt-0.5 font-display text-base font-semibold text-white truncate">
              {login.serviceName}
            </h3>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {login.url && (
              <a
                href={login.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open ${login.serviceName}`}
                className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-indigo-300 hover:bg-white/[0.08]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={() => openEditModal({ kind: 'login', record: login })}
              aria-label={`Edit ${login.serviceName}`}
              className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.08]"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                setDeleteTarget({ kind: 'login', id: login.id, label: login.serviceName })
              }
              aria-label={`Delete ${login.serviceName}`}
              className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-red-300 hover:bg-red-500/15"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="space-y-1.5 text-xs">
          {login.username && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">User ID</span>
              <span className="font-mono text-slate-100 truncate">{login.username}</span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400">Password</span>
            <span className="font-mono text-slate-200 truncate">
              {revealed ? login.password || '—' : '••••••••••••'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/[0.08]">
          <RevealCopyButton
            revealed={revealed}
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
    const revealed = Boolean(revealedIds[revealKey]);

    return (
      <div
        key={note.id}
        className="rounded-2xl border border-white/[0.1] bg-[#0F1624]/90 backdrop-blur-md p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-amber-500/35 transition-colors"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-mono uppercase tracking-wider text-amber-300">
              {note.category}
            </p>
            <h3 className="mt-0.5 font-display text-base font-semibold text-white truncate">
              {note.title}
            </h3>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => openEditModal({ kind: 'note', record: note })}
              aria-label={`Edit ${note.title}`}
              className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.08]"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                setDeleteTarget({ kind: 'note', id: note.id, label: note.title })
              }
              aria-label={`Delete ${note.title}`}
              className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-red-300 hover:bg-red-500/15"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <p className="font-mono text-xs text-slate-300 leading-relaxed whitespace-pre-wrap break-words line-clamp-3">
          {revealed ? note.content || '—' : '••••••••••••••••••••••••••••••'}
        </p>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/[0.08]">
          <RevealCopyButton
            revealed={revealed}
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
                  ? 'border-emerald-500/45 bg-emerald-500/[0.08]'
                  : 'border-white/[0.09] bg-[#0F1624]/85 hover:border-white/[0.18]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-400 truncate">{label}</span>
                <Icon className={`w-4 h-4 shrink-0 ${accent}`} />
              </div>
              <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tabular-nums text-white">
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
          className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.08] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-100"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">
              {expiryReminders.length} payment card{expiryReminders.length > 1 ? 's' : ''} expiring
              soon or expired ({expiryReminders[0].nickname} · •••• {expiryReminders[0].last4}).
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('card')}
            className="text-amber-300 font-medium hover:underline shrink-0"
          >
            View Cards
          </button>
        </section>
      )}

      {/* Search & Primary Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-lg">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search accounts, cards, or logins..."
            aria-label="Search vault items"
            className="w-full min-h-[42px] rounded-xl border border-white/[0.1] bg-[#0F1624]/90 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500/50"
          />
        </div>

        <button
          type="button"
          onClick={() => openAddModal(activeTab === 'all' ? 'account' : activeTab)}
          className="min-h-[42px] px-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold shadow-[0_8px_24px_rgba(16,185,129,0.22)] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add New Item
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter vault items by category"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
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
              className={`min-h-[36px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                  : 'border-white/[0.08] bg-[#0F1624]/70 text-slate-400 hover:text-white hover:border-white/[0.16]'
              }`}
            >
              <span>{tab.label}</span>
              <span className="font-mono text-[10px] opacity-80 tabular-nums">{tab.count}</span>
            </button>
          );
        })}
      </div>

      {/* Vault Item Grid or Empty State */}
      {totalVisible === 0 ? (
        <div className="rounded-3xl border border-white/[0.09] bg-[#0F1624]/80 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/12 border border-emerald-500/25 text-emerald-400 flex items-center justify-center mx-auto">
            <Landmark className="w-6 h-6" />
          </div>
          <h2 className="font-display text-lg font-semibold text-white">
            {totalAll === 0 ? 'Your encrypted vault is sealed and ready' : 'No matching vault items'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
            {totalAll === 0
              ? 'Add your first bank account, payment card, password, or secure note. Everything encrypts inside your browser with AES-256-GCM.'
              : 'Try clearing your search term or switching category tabs.'}
          </p>
          {totalAll === 0 && (
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => openAddModal('account')}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Add Bank Account
              </button>
              <button
                type="button"
                onClick={() => openAddModal('card')}
                className="min-h-[40px] px-4 rounded-xl border border-white/[0.14] bg-white/[0.04] hover:bg-white/[0.08] text-slate-100 text-xs font-medium inline-flex items-center gap-1.5"
              >
                <CreditCard className="w-4 h-4 text-cyan-400" />
                Add Payment Card
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-7">
          {showCards && filteredCards.length > 0 && (
            <section aria-label="Payment Cards" className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-slate-200 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-cyan-400" />
                Payment Cards
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredCards.map(renderCardTile)}
              </div>
            </section>
          )}

          {showAccounts && filteredAccounts.length > 0 && (
            <section aria-label="Bank Accounts" className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-slate-200 flex items-center gap-2">
                <Landmark className="w-4 h-4 text-emerald-400" />
                Bank Accounts
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredAccounts.map(renderAccountCard)}
              </div>
            </section>
          )}

          {showLogins && filteredLogins.length > 0 && (
            <section aria-label="Passwords and IDs" className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-slate-200 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-400" />
                Passwords &amp; IDs
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredLogins.map(renderLoginCard)}
              </div>
            </section>
          )}

          {showNotes && filteredNotes.length > 0 && (
            <section aria-label="Secure Notes" className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-slate-200 flex items-center gap-2">
                <FileText className="w-4 h-4 text-amber-400" />
                Secure Notes
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredNotes.map(renderNoteCard)}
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
        }}
        onSave={handleSaveItem}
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
