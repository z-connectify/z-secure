import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  Activity,
  ArrowLeft,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import {
  DESIGNATED_ADMIN_EMAIL,
  fetchAdminMemberCount,
  fetchAdminMembersPage,
} from '../services/firebaseClient';
import type { MemberDirectoryRow } from '../types/vault';
import { ThemeToggleButton } from '../components/ThemeToggleButton';

type ActiveWindowDays = 7 | 30;
type StatusFilter = 'all' | 'active' | 'inactive';

const PAGE_SIZE = 50;

function formatDirectoryDate(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function computeEffectiveStatus(
  row: MemberDirectoryRow,
  windowDays: ActiveWindowDays,
  referenceNowMs: number
): 'active' | 'inactive' {
  if (row.status === 'inactive') return 'inactive';
  const ts = row.lastActiveAt ?? row.joinedAt;
  if (!ts || Number.isNaN(ts.getTime())) return 'inactive';
  const windowMs = windowDays * 24 * 60 * 60 * 1000;
  return referenceNowMs - ts.getTime() <= windowMs ? 'active' : 'inactive';
}

export const AdminPage: React.FC = () => {
  const { user, isAdmin, authReady, signOut } = useVault();
  const navigate = useNavigate();

  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [rows, setRows] = useState<MemberDirectoryRow[]>([]);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snapshotMs, setSnapshotMs] = useState<number>(() => Date.now());

  const [activeWindowDays, setActiveWindowDays] = useState<ActiveWindowDays>(30);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const authorized = Boolean(authReady && user && user.emailVerified && isAdmin);

  const loadInitial = useCallback(async () => {
    if (!authorized) return;
    setLoading(true);
    setError(null);
    try {
      const [count, page] = await Promise.all([
        fetchAdminMemberCount(),
        fetchAdminMembersPage(PAGE_SIZE, null),
      ]);
      setSnapshotMs(Date.now());
      setTotalCount(count);
      setRows(page.rows);
      setCursor(page.lastDoc);
      setHasMore(page.hasMore);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load member directory. Verify Firestore rules and admin permissions.'
      );
    } finally {
      setLoading(false);
    }
  }, [authorized]);

  useEffect(() => {
    if (!authorized) return;
    let cancelled = false;
    Promise.all([fetchAdminMemberCount(), fetchAdminMembersPage(PAGE_SIZE, null)])
      .then(([count, page]) => {
        if (cancelled) return;
        setSnapshotMs(Date.now());
        setTotalCount(count);
        setRows(page.rows);
        setCursor(page.lastDoc);
        setHasMore(page.hasMore);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load member directory. Verify Firestore rules and admin permissions.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authorized]);

  const handleLoadMore = async () => {
    if (!authorized || !cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchAdminMembersPage(PAGE_SIZE, cursor);
      setSnapshotMs(Date.now());
      setRows((prev) => {
        const seen = new Set(prev.map((r) => r.uid));
        const next = page.rows.filter((r) => !seen.has(r.uid));
        return [...prev, ...next];
      });
      setCursor(page.lastDoc);
      setHasMore(page.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load next page.');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/', { replace: true });
  };

  const enrichedRows = useMemo(
    () =>
      rows.map((row) => ({
        ...row,
        effectiveStatus: computeEffectiveStatus(row, activeWindowDays, snapshotMs),
      })),
    [activeWindowDays, rows, snapshotMs]
  );

  const metrics = useMemo(() => {
    const loadedTotal = enrichedRows.length;
    const active = enrichedRows.filter((r) => r.effectiveStatus === 'active').length;
    const inactive = Math.max(0, loadedTotal - active);
    const total = totalCount ?? loadedTotal;
    return { total, loadedTotal, active, inactive };
  }, [enrichedRows, totalCount]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedRows
      .filter((row) => (statusFilter === 'all' ? true : row.effectiveStatus === statusFilter))
      .filter((row) => {
        if (!q) return true;
        return (
          row.displayName.toLowerCase().includes(q) ||
          (row.email ?? '').toLowerCase().includes(q) ||
          row.uid.toLowerCase().includes(q)
        );
      });
  }, [enrichedRows, searchQuery, statusFilter]);

  // Strict Non-Admin Gate (triggers zero Firestore admin queries)
  if (!authorized) {
    return (
      <div className="min-h-[100dvh] bg-[#F8FAFC] dark:bg-[#050810] text-slate-900 dark:text-slate-100 flex items-center justify-center p-6 transition-colors duration-200">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-red-500/12 text-red-500 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Access Restricted
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            This Admin Console is restricted exclusively to the verified administrator account
            enforced by Firestore Security Rules. No member directory data was requested.
          </p>
          <div className="pt-2">
            <Link
              to={user ? '/vault' : '/'}
              className="min-h-[44px] px-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              {user ? 'Return to Vault' : 'Back to Home'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#F8FAFC] dark:bg-[#050810] text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200">
      {/* Subtle ambient glow matching z-secure visual language */}
      <div
        className="pointer-events-none fixed inset-0 hidden dark:block overflow-hidden"
        aria-hidden="true"
      >
        <div className="absolute -top-40 left-1/4 w-[520px] h-[520px] rounded-full bg-emerald-500/[0.06] blur-[150px]" />
        <div className="absolute bottom-0 right-1/4 w-[460px] h-[460px] rounded-full bg-cyan-500/[0.05] blur-[150px]" />
      </div>

      {/* Dedicated Admin Top Bar */}
      <header className="sticky top-0 z-30 h-14 sm:h-16 border-b border-slate-200/80 dark:border-white/[0.08] bg-[#F8FAFC]/85 dark:bg-[#050810]/85 backdrop-blur-2xl">
        <div className="max-w-[1200px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 border border-emerald-500/30 inline-flex items-center justify-center text-emerald-500 shrink-0">
              <Shield className="w-4 h-4" />
            </span>
            <div className="min-w-0 flex items-center gap-2">
              <span className="font-display font-bold text-base sm:text-lg tracking-tight whitespace-nowrap">
                z-secure
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-white/20" aria-hidden="true">
                /
              </span>
              <span className="hidden sm:inline text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                Admin Console
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggleButton />
            <Link
              to="/vault"
              className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 text-xs font-medium transition-colors whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Open My Vault</span>
            </Link>
            <button
              type="button"
              onClick={() => void loadInitial()}
              disabled={loading}
              aria-label="Refresh directory"
              className="min-h-[36px] px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/90 dark:bg-[#11131C]/90 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-45 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label="Sign out"
              className="min-h-[36px] px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/90 dark:bg-[#11131C]/90 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Heading + Active Window Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Registered Users &amp; Directory Analytics
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Super Admin: <span className="font-mono text-slate-800 dark:text-slate-200">{user?.email ?? DESIGNATED_ADMIN_EMAIL}</span>
            </p>
          </div>

          <div
            role="group"
            aria-label="Activity window"
            className="inline-flex items-center p-1 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/90 dark:bg-[#11131C]/90 self-start sm:self-auto"
          >
            {([7, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setActiveWindowDays(days)}
                aria-pressed={activeWindowDays === days}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  activeWindowDays === days
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Last {days} Days
              </button>
            ))}
          </div>
        </div>

        {/* 3 SaaS Analytics KPI Cards */}
        <section aria-label="User metrics" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.09] bg-white/90 dark:bg-[#11131C]/85 backdrop-blur-xl p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Total Users</span>
              <Users className="w-4 h-4 text-cyan-500" />
            </div>
            <p className="mt-2.5 font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
              {totalCount !== null ? totalCount.toLocaleString() : '—'}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Live Firestore member count
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.09] bg-white/90 dark:bg-[#11131C]/85 backdrop-blur-xl p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Active Users</span>
              <UserCheck className="w-4 h-4 text-emerald-500" />
            </div>
            <p className="mt-2.5 font-display text-3xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {metrics.active.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Active within last {activeWindowDays} days
              {hasMore ? ` (of ${metrics.loadedTotal} loaded)` : ''}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.09] bg-white/90 dark:bg-[#11131C]/85 backdrop-blur-xl p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Inactive Users</span>
              <UserX className="w-4 h-4 text-slate-400" />
            </div>
            <p className="mt-2.5 font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
              {metrics.inactive.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              No login in last {activeWindowDays} days
              {hasMore ? ` (of ${metrics.loadedTotal} loaded)` : ''}
            </p>
          </div>
        </section>

        {/* Zero-Knowledge Boundary Notice */}
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">
            <strong className="font-semibold text-slate-900 dark:text-white">
              Zero-Knowledge Admin Boundary:
            </strong>{' '}
            Only non-sensitive directory metadata (<span className="font-mono">displayName</span>,{' '}
            <span className="font-mono">email</span>, <span className="font-mono">uid</span>,{' '}
            <span className="font-mono">createdAt</span>, <span className="font-mono">lastActiveAt</span>,{' '}
            <span className="font-mono">status</span>) is stored or queried. Banking details, cards,
            passwords, recovery keys, and Google Drive vault files are never accessible here.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-700 dark:text-red-300"
          >
            {error}
          </div>
        )}

        {/* Search & Filter Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, email, or UID..."
              aria-label="Search registered users"
              className="w-full min-h-[42px] rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/90 dark:bg-[#11131C]/85 pl-10 pr-4 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500/50"
            />
          </div>

          <div
            role="group"
            aria-label="Filter users by status"
            className="inline-flex items-center gap-1 p-1 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/90 dark:bg-[#11131C]/90 self-start sm:self-auto"
          >
            {(['all', 'active', 'inactive'] as const).map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setStatusFilter(filter)}
                aria-pressed={statusFilter === filter}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  statusFilter === filter
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>

        {/* Registered Users Table */}
        <section className="rounded-2xl border border-slate-200/90 dark:border-white/[0.09] bg-white/95 dark:bg-[#11131C]/90 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <Activity className="w-3.5 h-3.5 text-emerald-500" />
              <span>Registered Users</span>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              Showing {filteredRows.length} of {metrics.loadedTotal} loaded
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-white/[0.08] text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5">User Name</th>
                  <th className="py-3 px-5">Email</th>
                  <th className="py-3 px-5">UID</th>
                  <th className="py-3 px-5">Joined Date</th>
                  <th className="py-3 px-5">Last Active</th>
                  <th className="py-3 px-5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.07] text-sm">
                {loading && rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 px-5 text-center text-slate-500 dark:text-slate-400 text-xs"
                    >
                      Loading member directory...
                    </td>
                  </tr>
                ) : filteredRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 px-5 text-center text-slate-500 dark:text-slate-400 text-xs"
                    >
                      {rows.length === 0
                        ? 'No members registered yet.'
                        : 'No members match your current search or filter.'}
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => (
                    <tr
                      key={row.uid}
                      className="hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-3.5 px-5 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {row.displayName}
                      </td>
                      <td className="py-3.5 px-5 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {row.email ?? '—'}
                      </td>
                      <td
                        className="py-3.5 px-5 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap"
                        title={row.uid}
                      >
                        {row.uid.length > 14 ? `${row.uid.slice(0, 12)}…` : row.uid}
                      </td>
                      <td className="py-3.5 px-5 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {formatDirectoryDate(row.joinedAt)}
                      </td>
                      <td className="py-3.5 px-5 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {formatDirectoryDate(row.lastActiveAt)}
                      </td>
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                            row.effectiveStatus === 'active'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              row.effectiveStatus === 'active'
                                ? 'bg-emerald-500'
                                : 'bg-slate-400'
                            }`}
                            aria-hidden="true"
                          />
                          {row.effectiveStatus === 'active' ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {hasMore && (
            <div className="p-4 border-t border-slate-200/80 dark:border-white/[0.08] flex justify-center">
              <button
                type="button"
                onClick={() => void handleLoadMore()}
                disabled={loadingMore}
                className="min-h-[40px] px-5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-45 transition-colors"
              >
                {loadingMore ? 'Loading more...' : `Load Next ${PAGE_SIZE} Members`}
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
