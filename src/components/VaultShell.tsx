import React from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  BookOpen,
  Cloud,
  CreditCard,
  HardDriveDownload,
  Landmark,
  Lock,
  Settings,
  Shield,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { useOnlineStatus } from '../hooks/useTheme';
import { getHealthPresentation } from './CommonUI';

const NAV_ITEMS = [
  { to: '/vault', label: 'Overview', icon: Landmark, end: true },
  { to: '/vault/cards', label: 'Cards', icon: CreditCard, end: false },
  { to: '/vault/directory', label: 'Directory', icon: BookOpen, end: false },
  { to: '/vault/backups', label: 'Backups', icon: HardDriveDownload, end: false },
  { to: '/vault/sync', label: 'Sync & Drive', icon: Cloud, end: false },
  { to: '/vault/settings', label: 'Settings', icon: Settings, end: false },
];

const MOBILE_DOCK_ITEMS = [
  { to: '/vault', label: 'Vault', icon: Landmark, end: true },
  { to: '/vault/cards', label: 'Cards', icon: CreditCard, end: false },
  { to: '/vault/sync', label: 'Sync', icon: Cloud, end: false },
  { to: '/vault/settings', label: 'Settings', icon: Settings, end: false },
];

export const VaultShell: React.FC = () => {
  const { user, isAdmin, driveOwnerEmail, diagnostics, lockVault } = useVault();
  const isOnline = useOnlineStatus();
  const location = useLocation();
  const healthInfo = getHealthPresentation(isOnline ? diagnostics.health : 'NETWORK_UNAVAILABLE');
  const HealthIcon = healthInfo.Icon;

  const pageTitle = (() => {
    const p = location.pathname;
    if (p === '/vault') return 'Vault Overview';
    if (p.startsWith('/vault/accounts/new')) return 'Add Bank Account';
    if (p.includes('/edit') && p.startsWith('/vault/accounts')) return 'Edit Bank Account';
    if (p.startsWith('/vault/accounts/')) return 'Account Credentials';
    if (p.startsWith('/vault/cards/new')) return 'Add Payment Card';
    if (p.startsWith('/vault/cards')) return 'Debit & Credit Cards';
    if (p.startsWith('/vault/directory')) return 'Indian Bank Directory';
    if (p.startsWith('/vault/backups')) return 'Backups & Restore';
    if (p.startsWith('/vault/sync')) return 'Google Drive Sync';
    if (p.startsWith('/vault/settings')) return 'Vault Settings';
    if (p.startsWith('/admin')) return 'Admin Directory';
    return 'z-secure';
  })();

  return (
    <div className="min-h-screen relative bg-[#F8FAFC] dark:bg-[#050508] text-slate-900 dark:text-slate-100 flex">
      {/* Subtle dark-mode ambient glow inside Vault */}
      <div
        className="pointer-events-none fixed inset-0 hidden dark:block overflow-hidden no-print"
        aria-hidden="true"
      >
        <div className="absolute -top-44 left-64 w-[520px] h-[520px] rounded-full bg-emerald-500/[0.06] blur-[145px]" />
        <div className="absolute top-1/2 -right-32 w-[480px] h-[480px] rounded-full bg-cyan-500/[0.06] blur-[150px]" />
      </div>

      {/* Desktop Left Sidebar (256px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 z-20 border-r border-slate-200/90 dark:border-white/[0.08] bg-white/95 dark:bg-[#090A10]/92 backdrop-blur-2xl no-print">
        <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200/80 dark:border-white/[0.08]">
          <Link to="/vault" className="inline-flex items-center gap-2.5 font-display font-bold text-lg tracking-tight">
            <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500/20 to-blue-500/20 border border-emerald-500/30 inline-flex items-center justify-center text-emerald-500">
              <ShieldCheck className="w-4 h-4" />
            </span>
            z-secure
          </Link>
          <button
            type="button"
            onClick={lockVault}
            title="Lock vault immediately"
            aria-label="Lock vault"
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
          >
            <Lock className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Vault navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 min-h-[42px] rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/[0.05] border border-transparent'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}

          {isAdmin && (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 min-h-[42px] rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/[0.05] border border-transparent'
                }`
              }
            >
              <Shield className="w-4 h-4 shrink-0" />
              <span>Admin Portal</span>
            </NavLink>
          )}
        </nav>

        <div className="p-4 border-t border-slate-200/80 dark:border-white/[0.08] space-y-2">
          <Link
            to="/vault/sync"
            className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            <HealthIcon
              className={`w-4 h-4 shrink-0 ${
                healthInfo.tone === 'success'
                  ? 'text-emerald-500'
                  : healthInfo.tone === 'danger'
                    ? 'text-red-500'
                    : healthInfo.tone === 'warning'
                      ? 'text-amber-500'
                      : 'text-slate-400'
              }`}
            />
            <span className="truncate">{healthInfo.label}</span>
          </Link>
          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
            {driveOwnerEmail ? `Drive: ${driveOwnerEmail}` : user?.email}
          </p>
        </div>
      </aside>

      {/* Main Column */}
      <div className="relative z-10 flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Compact Sticky Top Bar (52px mobile / 64px desktop) */}
        <header className="sticky top-0 z-30 h-[52px] lg:h-16 border-b border-slate-200/80 dark:border-white/[0.08] bg-[#F8FAFC]/85 dark:bg-[#050508]/80 backdrop-blur-2xl px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="min-w-0 flex items-center gap-2.5">
            <span className="lg:hidden font-display font-bold text-base text-slate-900 dark:text-white shrink-0">
              z-secure
            </span>
            <span className="lg:hidden text-slate-300 dark:text-white/15" aria-hidden="true">
              /
            </span>
            <h1 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={lockVault}
              className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/90 dark:bg-[#11131C]/90 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5" />
              Lock Vault
            </button>
          </div>
        </header>

        {/* Scrollable Content (extra bottom padding clears floating mobile dock) */}
        <main className="flex-1 w-full max-w-[1120px] mx-auto px-4 sm:px-6 py-6 pb-28 lg:pb-10">
          {!isOnline && (
            <div className="mb-5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-200 no-print">
              <WifiOff className="w-4 h-4 shrink-0 text-amber-500" />
              <span>
                Offline Mode — Viewing and editing your local encrypted vault. Changes will queue
                for Google Drive sync once reconnected.
              </span>
            </div>
          )}
          <Outlet />
        </main>
      </div>

      {/* Floating Frosted-Glass Mobile Bottom Navigation Dock (Thumb Zone) */}
      <div className="lg:hidden fixed bottom-3 inset-x-3 z-40 flex justify-center pointer-events-none no-print">
        <nav
          aria-label="Mobile navigation"
          className="pointer-events-auto w-full max-w-md h-[62px] px-1.5 rounded-2xl border border-slate-200/90 dark:border-white/12 bg-white/85 dark:bg-[#11131C]/85 backdrop-blur-2xl shadow-[0_14px_40px_rgba(15,23,42,0.16)] dark:shadow-[0_18px_50px_rgba(0,0,0,0.75)] grid grid-cols-4 items-center"
        >
          {MOBILE_DOCK_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `relative h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                  isActive
                    ? 'text-emerald-600 dark:text-emerald-300'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="mobile-dock-active"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-emerald-500/12 dark:bg-emerald-500/15 border border-emerald-500/25"
                    />
                  )}
                  <Icon className="relative z-10 w-[18px] h-[18px]" />
                  <span className="relative z-10 leading-none">{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
};
