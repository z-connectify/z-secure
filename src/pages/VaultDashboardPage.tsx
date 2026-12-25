import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Archive,
  Building2,
  Clock,
  Cloud,
  CreditCard,
  Grid2X2,
  HardDriveDownload,
  Landmark,
  Layers,
  List,
  Plus,
  Search,
  Star,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { WalletBankCard } from '../components/WalletCards';
import { getHealthPresentation } from '../components/CommonUI';
import { computeCardExpiryReminders, maskAccountNumber } from '../services/backupService';
import type { AccountCategory } from '../types/vault';

const getInitialViewMode = (): 'stack' | 'grid' | 'list' => {
  if (typeof window !== 'undefined' && window.innerWidth < 768) {
    return 'stack';
  }
  return 'grid';
};

export const VaultDashboardPage: React.FC = () => {
  const { vaultPayload, diagnostics, recordItemAccess } = useVault();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | AccountCategory>('All');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [viewMode, setViewMode] = useState<'stack' | 'grid' | 'list'>(getInitialViewMode);
  const [focusedStackId, setFocusedStackId] = useState<string | null>(null);

  const rawAccounts = vaultPayload?.accounts;
  const rawCards = vaultPayload?.cards;
  const rawRecent = vaultPayload?.recentlyAccessed;

  const accounts = useMemo(
    () => (Array.isArray(rawAccounts) ? rawAccounts : []),
    [rawAccounts]
  );
  const cards = useMemo(
    () => (Array.isArray(rawCards) ? rawCards : []),
    [rawCards]
  );

  const expiryReminderDays = vaultPayload?.settings?.expiryReminderDays ?? 60;
  const expiryReminders = useMemo(
    () => computeCardExpiryReminders(cards, expiryReminderDays),
    [cards, expiryReminderDays]
  );

  // Privacy-safe search: strictly excludes loginPassword, transactionCredential, CVV, PIN
  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts
      .filter((acc) => (showArchived ? acc.isArchived : !acc.isArchived))
      .filter((acc) => (categoryFilter === 'All' ? true : acc.category === categoryFilter))
      .filter((acc) => (favoritesOnly ? acc.isFavorite : true))
      .filter((acc) => {
        if (!q) return true;
        const last4 = (acc.accountNumber ?? '').replace(/\s+/g, '').slice(-4);
        const tags = Array.isArray(acc.tags) ? acc.tags : [];
        return (
          (acc.bankName ?? '').toLowerCase().includes(q) ||
          (acc.nickname ?? '').toLowerCase().includes(q) ||
          (acc.accountHolderName ?? '').toLowerCase().includes(q) ||
          (acc.branchName ?? '').toLowerCase().includes(q) ||
          (acc.ifscCode ?? '').toLowerCase().includes(q) ||
          (acc.category ?? '').toLowerCase().includes(q) ||
          last4.includes(q) ||
          tags.some((t) => (t ?? '').toLowerCase().includes(q))
        );
      })
      .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite));
  }, [accounts, categoryFilter, favoritesOnly, searchQuery, showArchived]);

  const recentItems = useMemo(() => {
    const recent = Array.isArray(rawRecent) ? rawRecent : [];
    if (recent.length === 0) return [];
    return recent
      .map((entry) => {
        if (entry.itemType === 'account') {
          const acc = accounts.find((a) => a.id === entry.itemId);
          return acc
            ? {
                id: acc.id,
                title: acc.nickname || acc.bankName,
                subtitle: `${acc.bankName} · ${maskAccountNumber(acc.accountNumber ?? '')}`,
                to: `/vault/accounts/${acc.id}`,
                accessedAt: entry.accessedAt,
              }
            : null;
        }
        const card = cards.find((c) => c.id === entry.itemId);
        return card
          ? {
              id: card.id,
              title: card.nickname,
              subtitle: `${card.network} · •••• ${card.last4}`,
              to: `/vault/cards/${card.id}/edit`,
              accessedAt: entry.accessedAt,
            }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .slice(0, 4);
  }, [accounts, cards, rawRecent]);

  const healthInfo = getHealthPresentation(diagnostics.health);
  const HealthIcon = healthInfo.Icon;

  const openAccount = (id: string) => {
    recordItemAccess('account', id);
    navigate(`/vault/accounts/${id}`);
  };

  return (
    <div className="space-y-8">
      {/* Contextual Storage Health Banner when action or attention is needed */}
      {diagnostics.health !== 'HEALTHY' && (
        <div
          className={`rounded-2xl border backdrop-blur-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            healthInfo.tone === 'danger'
              ? 'border-red-500/30 bg-red-500/10'
              : healthInfo.tone === 'warning'
                ? 'border-amber-500/30 bg-amber-500/10'
                : 'border-slate-200/90 dark:border-white/10 bg-white/90 dark:bg-[#10141D]/85'
          }`}
        >
          <div className="flex items-start gap-3">
            <HealthIcon
              className={`w-5 h-5 shrink-0 mt-0.5 ${
                healthInfo.tone === 'danger'
                  ? 'text-red-500'
                  : healthInfo.tone === 'warning'
                    ? 'text-amber-500'
                    : 'text-slate-400'
              }`}
            />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {healthInfo.label}
                {diagnostics.pendingCount > 0
                  ? ` · ${diagnostics.pendingCount} pending change(s)`
                  : ''}
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                {healthInfo.description}
              </p>
            </div>
          </div>
          <Link
            to="/vault/sync"
            className="min-h-[40px] px-4 inline-flex items-center justify-center rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Open Sync &amp; Recovery
          </Link>
        </div>
      )}

      {/* Bento 4-Column KPI Strip (Frosted Glass + Tabular Numerals) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.09] bg-white/90 dark:bg-[#11131C]/85 backdrop-blur-xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.04)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.3)]">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Bank Accounts</p>
            <Landmark className="w-4 h-4 text-emerald-500/80" />
          </div>
          <p className="mt-2.5 font-display text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
            {accounts.filter((a) => !a.isArchived).length}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.09] bg-white/90 dark:bg-[#11131C]/85 backdrop-blur-xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.04)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.3)]">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Saved Cards</p>
            <CreditCard className="w-4 h-4 text-blue-500/80" />
          </div>
          <p className="mt-2.5 font-display text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
            {cards.filter((c) => !c.isArchived).length}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.09] bg-white/90 dark:bg-[#11131C]/85 backdrop-blur-xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.04)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.3)]">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Expiring Soon</p>
            <AlertTriangle
              className={`w-4 h-4 ${
                expiryReminders.length > 0 ? 'text-amber-500' : 'text-slate-400/70'
              }`}
            />
          </div>
          <p className="mt-2.5 font-display text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
            {expiryReminders.length}
          </p>
        </div>

        <Link
          to="/vault/sync"
          className="group rounded-2xl border border-slate-200/90 dark:border-white/[0.09] bg-white/90 dark:bg-[#11131C]/85 backdrop-blur-xl p-5 hover:border-emerald-500/45 transition-colors shadow-[0_6px_24px_rgba(15,23,42,0.04)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.3)]"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Cloud Sync</p>
            <Cloud className="w-4 h-4 text-emerald-500/80 group-hover:scale-105 transition-transform" />
          </div>
          <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white truncate">
            {healthInfo.label}
          </p>
          <p className="mt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums truncate">
            {(() => {
              if (!diagnostics.lastConfirmedSyncAt) return 'Local encrypted only';
              const d = new Date(diagnostics.lastConfirmedSyncAt);
              if (Number.isNaN(d.getTime())) return 'Recently synced';
              return `Synced ${d.toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}`;
            })()}
          </p>
        </Link>
      </div>

      {/* Mobile-Only Quick Links for Secondary Tools (<= 2 taps on mobile) */}
      <div className="grid grid-cols-2 gap-3 lg:hidden">
        <Link
          to="/vault/directory"
          className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200/90 dark:border-white/[0.09] bg-white/90 dark:bg-[#11131C]/85 backdrop-blur-xl flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/40 transition-colors"
        >
          <Building2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span className="truncate">Bank Directory</span>
        </Link>
        <Link
          to="/vault/backups"
          className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200/90 dark:border-white/[0.09] bg-white/90 dark:bg-[#11131C]/85 backdrop-blur-xl flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/40 transition-colors"
        >
          <HardDriveDownload className="w-4 h-4 text-emerald-500 shrink-0" />
          <span className="truncate">Encrypted Backups</span>
        </Link>
      </div>

      {/* Privacy-Preserving Card Expiry Reminders (minimal metadata only) */}
      {expiryReminders.length > 0 && (
        <section
          aria-label="Card expiry reminders"
          className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.08] backdrop-blur-xl p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <h2 className="font-display text-sm font-semibold">Upcoming Card Expiries</h2>
            </div>
            <Link
              to="/vault/cards"
              className="text-xs font-medium text-amber-700 dark:text-amber-300 hover:underline"
            >
              Manage Cards
            </Link>
          </div>
          <div className="mt-3 divide-y divide-amber-500/15">
            {expiryReminders.map((rem) => (
              <div
                key={rem.cardId}
                className="py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                  {rem.nickname} · {rem.network} ·{' '}
                  <span className="font-mono">•••• {rem.last4}</span>
                </span>
                <span className="font-mono tabular-nums text-amber-800 dark:text-amber-200 shrink-0">
                  {rem.isExpired
                    ? `Expired (${rem.expiryLabel})`
                    : `${rem.daysRemaining}d left (${rem.expiryLabel})`}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search, Animated Category Filter Pills & Primary Actions */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search bank, nickname, IFSC, branch, or last 4 digits"
              aria-label="Search bank accounts"
              className="w-full min-h-[44px] rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/90 dark:bg-[#11131C]/85 backdrop-blur-xl pl-10 pr-4 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500/50"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/vault/cards/new"
              className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/90 dark:bg-[#11131C]/85 text-xs font-medium hover:bg-slate-50 dark:hover:bg-white/5 whitespace-nowrap transition-colors"
            >
              <CreditCard className="w-4 h-4 text-emerald-500" />
              Add Card
            </Link>
            <Link
              to="/vault/accounts/new"
              className="min-h-[44px] px-4 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-semibold shadow-[0_8px_22px_rgba(16,185,129,0.25)] whitespace-nowrap transition-all"
            >
              <Plus className="w-4 h-4" />
              Add Account
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Category Filter Pills with Framer Motion spring pill indicator */}
          <div
            role="tablist"
            aria-label="Filter accounts by category"
            className="flex items-center gap-1 p-1 rounded-2xl bg-slate-200/75 dark:bg-[#11131C]/90 border border-slate-200/90 dark:border-white/[0.08] overflow-x-auto"
          >
            {(['All', 'Personal', 'Family', 'Business'] as const).map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(cat)}
                  className={`relative min-h-[34px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="vault-category-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-xl bg-white dark:bg-[#1B2130] border border-slate-200/80 dark:border-white/10 shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{cat}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFavoritesOnly((f) => !f)}
              aria-pressed={favoritesOnly}
              className={`min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                favoritesOnly
                  ? 'border-amber-400/50 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200/90 dark:border-white/10 bg-white/70 dark:bg-[#11131C]/70 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${favoritesOnly ? 'fill-amber-400 text-amber-400' : ''}`} />
              Favorites
            </button>

            <button
              type="button"
              onClick={() => setShowArchived((a) => !a)}
              aria-pressed={showArchived}
              className={`min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                showArchived
                  ? 'border-slate-400 bg-slate-200/70 dark:bg-white/10 text-slate-900 dark:text-white'
                  : 'border-slate-200/90 dark:border-white/10 bg-white/70 dark:bg-[#11131C]/70 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              Archived
            </button>

            <div className="flex items-center gap-0.5 p-1 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/90 dark:bg-[#11131C]/85">
              <button
                type="button"
                onClick={() => setViewMode('stack')}
                aria-label="Wallet stack view"
                aria-pressed={viewMode === 'stack'}
                className={`p-1.5 rounded-lg transition-colors ${
                  viewMode === 'stack'
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Layers className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                aria-pressed={viewMode === 'grid'}
                className={`p-1.5 rounded-lg transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Grid2X2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                aria-pressed={viewMode === 'list'}
                className={`p-1.5 rounded-lg transition-colors ${
                  viewMode === 'list'
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Bank Account Display */}
      {filteredAccounts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.09] bg-white/90 dark:bg-[#11131C]/85 backdrop-blur-xl p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-500 mx-auto">
            <Landmark className="w-6 h-6" />
          </div>
          <h2 className="mt-4 font-display text-lg font-semibold">
            {accounts.length === 0
              ? 'Your encrypted vault is ready'
              : 'No bank accounts match your filter'}
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            {accounts.length === 0
              ? 'Add your first bank account to encrypt your Internet Banking credentials, IFSC code, and linked cards locally before syncing to your Google Drive.'
              : 'Try adjusting your category filter or search terms.'}
          </p>
          {accounts.length === 0 && (
            <Link
              to="/vault/accounts/new"
              className="mt-6 min-h-[44px] px-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-sm font-semibold shadow-[0_10px_28px_rgba(16,185,129,0.25)]"
            >
              <Plus className="w-4 h-4" />
              Add Your First Bank Account
            </Link>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <motion.div
          layout
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5"
        >
          <AnimatePresence initial={false} mode="popLayout">
            {filteredAccounts.map((acc) => (
              <motion.div
                key={acc.id}
                layout
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 300, damping: 26 }}
              >
                <WalletBankCard account={acc} onClick={() => openAccount(acc.id)} />
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
      ) : viewMode === 'stack' ? (
        <div className="max-w-md mx-auto pt-2 pb-16">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 text-center">
            Tap any card once to lift it forward · Tap again to open credentials
          </p>
          <div className="flex flex-col">
            {filteredAccounts.map((acc, idx) => {
              const focused = focusedStackId === acc.id;
              return (
                <motion.div
                  key={acc.id}
                  layout
                  initial={{ opacity: 0, y: 16 }}
                  animate={{
                    opacity: 1,
                    y: focused ? -14 : 0,
                    scale: focused ? 1.02 : 1,
                    marginTop: idx === 0 ? 0 : focused ? 8 : -118,
                    marginBottom: focused ? 132 : 0,
                  }}
                  transition={{ type: 'spring', stiffness: 280, damping: 25 }}
                  style={{ zIndex: focused ? 30 : idx + 1 }}
                  className="relative"
                >
                  <WalletBankCard
                    account={acc}
                    isFocused={focused}
                    onClick={() => {
                      if (focused) openAccount(acc.id);
                      else setFocusedStackId(acc.id);
                    }}
                  />
                  <AnimatePresence>
                    {focused && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="mt-2.5 flex justify-center"
                      >
                        <button
                          type="button"
                          onClick={() => openAccount(acc.id)}
                          className="px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 backdrop-blur-md"
                        >
                          Open {acc.nickname || acc.bankName} Credentials →
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.09] bg-white/90 dark:bg-[#11131C]/85 backdrop-blur-xl divide-y divide-slate-200/80 dark:divide-white/[0.07] overflow-hidden">
          {filteredAccounts.map((acc) => (
            <button
              key={acc.id}
              type="button"
              onClick={() => openAccount(acc.id)}
              className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-white/[0.04] transition-colors"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm text-slate-900 dark:text-white truncate">
                    {acc.nickname || acc.bankName}
                  </span>
                  {acc.isFavorite && (
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                  {acc.bankName} · {acc.accountType} · {acc.category}
                  {acc.ifscCode ? ` · ${acc.ifscCode}` : ''}
                </p>
              </div>
              <span className="font-mono text-sm tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                {maskAccountNumber(acc.accountNumber)}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Recently Accessed Bento Strip */}
      {recentItems.length > 0 && (
        <section className="pt-4 border-t border-slate-200/80 dark:border-white/[0.08]">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
            <Clock className="w-3.5 h-3.5" />
            <span>Recently Accessed</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {recentItems.map((item) => (
              <Link
                key={item.id}
                to={item.to}
                className="rounded-xl border border-slate-200/90 dark:border-white/[0.09] bg-white/90 dark:bg-[#11131C]/85 backdrop-blur-xl p-3.5 hover:border-emerald-500/45 transition-colors"
              >
                <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                  {item.title}
                </p>
                <p className="mt-0.5 text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                  {item.subtitle}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
