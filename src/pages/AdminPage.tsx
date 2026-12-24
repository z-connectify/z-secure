import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { ArrowLeft, RefreshCw, Shield, ShieldAlert, Users } from 'lucide-react';
import { useVault } from '../context/VaultContext';
import {
  DESIGNATED_ADMIN_EMAIL,
  fetchAdminMemberCount,
  fetchAdminMembersPage,
} from '../services/firebaseClient';
import type { MemberDirectoryRow } from '../types/vault';

export const AdminPage: React.FC = () => {
  const { user, isAdmin, authReady } = useVault();
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [rows, setRows] = useState<MemberDirectoryRow[]>([]);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const authorized = Boolean(authReady && user && user.emailVerified && isAdmin);

  const loadInitial = useCallback(async () => {
    if (!authorized) return;
    setLoading(true);
    setError(null);
    try {
      const [count, page] = await Promise.all([
        fetchAdminMemberCount(),
        fetchAdminMembersPage(25, null),
      ]);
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
    Promise.all([fetchAdminMemberCount(), fetchAdminMembersPage(25, null)])
      .then(([count, page]) => {
        if (cancelled) return;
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
      const page = await fetchAdminMembersPage(25, cursor);
      setRows((prev) => [...prev, ...page.rows]);
      setCursor(page.lastDoc);
      setHasMore(page.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load next page.');
    } finally {
      setLoadingMore(false);
    }
  };

  // Strict Non-Admin Gate (triggers zero Firestore admin queries)
  if (!authorized) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#07090E] text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-red-500/12 text-red-500 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Access Restricted
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            This portal is restricted to verified z-secure administrators enforced by Firestore
            Security Rules. No member directory data was requested.
          </p>
          <div className="pt-2">
            <Link
              to="/vault"
              className="min-h-[44px] px-5 inline-flex items-center gap-2 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Return to Vault
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <Shield className="w-6 h-6 text-emerald-500" />
            Admin Member Directory
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Verified operator: <span className="font-mono">{user?.email}</span> (Designated admin:{' '}
            <span className="font-mono">{DESIGNATED_ADMIN_EMAIL}</span>)
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadInitial()}
          disabled={loading}
          className="min-h-[42px] px-4 inline-flex items-center gap-2 rounded-[10px] border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-45"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Directory
        </button>
      </div>

      {/* Privacy Scope Attestation + Total Count KPI */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-6">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Users className="w-4 h-4 text-emerald-500" />
            Registered Members
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
            {totalCount !== null ? totalCount.toLocaleString() : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Live Firestore aggregation count
          </p>
        </div>

        <div className="md:col-span-2 rounded-3xl border border-emerald-500/25 bg-emerald-500/6 p-6 flex flex-col justify-center">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Zero-Knowledge Admin Boundary
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            By design, this directory displays only{' '}
            <span className="font-mono">displayName</span> and{' '}
            <span className="font-mono">joinedAt</span>. Administrators have zero access to member
            banking accounts, payment cards, Master PINs, passphrases, Recovery Keys, or Google
            Drive vault files.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Paginated Directory Table */}
      <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-white/8 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3.5 px-6">Display Name</th>
                <th className="py-3.5 px-6">Member Ref</th>
                <th className="py-3.5 px-6">Joined Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-white/8 text-sm">
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-10 px-6 text-center text-slate-500 dark:text-slate-400">
                    Loading member directory...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-10 px-6 text-center text-slate-500 dark:text-slate-400">
                    No members registered yet.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={row.uid}
                    className="hover:bg-slate-50/70 dark:hover:bg-white/3 transition-colors"
                  >
                    <td className="py-3.5 px-6 font-medium text-slate-900 dark:text-slate-100">
                      {row.displayName}
                    </td>
                    <td className="py-3.5 px-6 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {row.uid.slice(0, 10)}…
                    </td>
                    <td className="py-3.5 px-6 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      {row.joinedAt ? row.joinedAt.toLocaleString() : 'Pending timestamp'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {hasMore && (
          <div className="p-4 border-t border-slate-200/80 dark:border-white/8 flex justify-center">
            <button
              type="button"
              onClick={() => void handleLoadMore()}
              disabled={loadingMore}
              className="min-h-[40px] px-5 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-45"
            >
              {loadingMore ? 'Loading more...' : 'Load Next 25 Members'}
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
