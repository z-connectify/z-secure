import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  Clock,
  Cloud,
  CreditCard,
  Download,
  HardDriveDownload,
  KeyRound,
  Landmark,
  Lock,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { useOnlineStatus } from '../hooks/useTheme';
import { useSyncStatus } from '../hooks/useSyncStatus';
import { useAutoLockCountdown } from '../hooks/useAutoLockCountdown';
import { triggerEncryptedBackupDownload } from '../services/backupService';
import { computeVaultHealthReport } from '../utils/vaultHealth';
import { VaultRouteErrorBoundary } from './ErrorBoundary';
import { SyncStatusPill } from './SyncStatusPill';
import { ThemeToggleButton } from './ThemeToggleButton';
import { SpotlightSearchModal } from './SpotlightSearchModal';
import { RecoveryKeyModal } from './RecoveryKeyModal';

const SIDEBAR_STORAGE_KEY = 'z_secure_sidebar_collapsed';

const NAV_ITEMS = [
  { to: '/vault', label: 'Vault', icon: Landmark, end: true },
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
  const {
    user,
    isAdmin,
    envelope,
    vaultPayload,
    driveOwnerEmail,
    diagnostics,
    lockVault,
    signOut,
    connectDrive,
    notify,
  } = useVault();
  const isOnline = useOnlineStatus();
  const syncStatus = useSyncStatus();
  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [reconnectingDrive, setReconnectingDrive] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const healthRef = useRef<HTMLDivElement | null>(null);

  const timeoutMinutes = vaultPayload?.settings?.inactivityTimeoutMinutes ?? 5;
  const countdown = useAutoLockCountdown(timeoutMinutes, Boolean(vaultPayload));

  const healthReport = useMemo(
    () => computeVaultHealthReport(vaultPayload, envelope),
    [envelope, vaultPayload]
  );

  // Persist sidebar preference (non-sensitive UI preference only)
  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(sidebarCollapsed));
    } catch {
      // Ignore storage quota errors
    }
  }, [sidebarCollapsed]);

  // Global Cmd+K / Ctrl+K Spotlight Search shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSpotlightOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Close popovers on outside click / Escape
  useEffect(() => {
    if (!menuOpen && !healthOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (menuOpen && menuRef.current && !menuRef.current.contains(target)) {
        setMenuOpen(false);
      }
      if (healthOpen && healthRef.current && !healthRef.current.contains(target)) {
        setHealthOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setHealthOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [healthOpen, menuOpen]);

  const needsDriveReconnect =
    isOnline &&
    (diagnostics.health === 'AUTHENTICATION_EXPIRED' ||
      diagnostics.health === 'PERMISSION_REQUIRED');

  const lastDriveSyncLabel = (() => {
    const raw = diagnostics.lastConfirmedSyncAt || syncStatus.lastSyncedAt;
    if (!raw) return driveOwnerEmail ? 'Pending initial sync' : 'Local encrypted only';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return 'Recently synced';
    return d.toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  })();

  const userInitial = (user?.displayName || user?.email || 'Z').trim().charAt(0).toUpperCase();
  const isMac =
    typeof navigator !== 'undefined' && /mac/i.test(navigator.platform || navigator.userAgent);

  const handleReconnectDrive = async () => {
    if (reconnectingDrive) return;
    setReconnectingDrive(true);
    try {
      await connectDrive();
    } catch {
      // Errors surfaced via VaultContext toast/health banner
    } finally {
      setReconnectingDrive(false);
    }
  };

  const handleExportBackup = () => {
    setMenuOpen(false);
    if (!envelope) {
      notify('No encrypted vault available to export yet.', 'warning');
      return;
    }
    const filename = triggerEncryptedBackupDownload(envelope);
    notify(`Exported encrypted backup (${filename}).`, 'success');
  };

  const handleSignOut = async () => {
    setMenuOpen(false);
    await signOut();
    navigate('/', { replace: true });
  };

  const healthToneClasses =
    healthReport.tone === 'emerald'
      ? 'border-emerald-600/30 dark:border-emerald-500/30 bg-emerald-500/[0.08] text-emerald-700 dark:text-emerald-300'
      : healthReport.tone === 'amber'
        ? 'border-amber-500/35 bg-amber-500/[0.1] text-amber-800 dark:text-amber-300'
        : 'border-red-500/35 bg-red-500/[0.1] text-red-700 dark:text-red-300';

  return (
    <div className="min-h-[100dvh] bg-[#F8FAFC] dark:bg-[#050810] text-slate-900 dark:text-slate-100 flex overflow-x-clip transition-colors duration-200">
      {/* Subtle ambient glow */}
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden no-print"
        aria-hidden="true"
      >
        <div className="absolute -top-48 left-1/4 w-[520px] h-[520px] rounded-full bg-emerald-400/[0.07] dark:bg-emerald-500/[0.06] blur-[150px]" />
        <div className="absolute top-1/2 -right-40 w-[440px] h-[440px] rounded-full bg-sky-400/[0.06] dark:bg-cyan-500/[0.04] blur-[150px]" />
      </div>

      {/* Collapsible Desktop Sidebar (248px expanded ⇄ 72px compact rail) */}
      <aside
        aria-label="Vault sidebar navigation"
        className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-[100dvh] border-r border-slate-200/80 dark:border-white/[0.08] bg-white/85 dark:bg-[#070B14]/90 backdrop-blur-xl transition-[width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] z-30 no-print ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        {/* Brand Header */}
        <div
          className={`h-16 px-4 border-b border-slate-200/80 dark:border-white/[0.08] flex items-center shrink-0 ${
            sidebarCollapsed ? 'justify-center' : 'justify-between gap-2'
          }`}
        >
          <Link
            to="/vault"
            title="z-secure Vault"
            className="inline-flex items-center gap-2.5 font-display font-bold text-lg tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-lg bg-emerald-500/12 dark:bg-emerald-500/15 border border-emerald-600/30 dark:border-emerald-500/35 inline-flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
            {!sidebarCollapsed && <span>z-secure</span>}
          </Link>

          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors shrink-0"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Quick Add CTA */}
        <div className="p-3 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/vault?add=account')}
            title="Add encrypted item"
            className={`w-full min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              sidebarCollapsed ? 'px-0' : 'px-3.5'
            }`}
          >
            <Plus className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>New Item</span>}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-1 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              title={sidebarCollapsed ? label : undefined}
              className={({ isActive }) =>
                `min-h-[40px] rounded-xl flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
                  sidebarCollapsed ? 'justify-center px-0' : 'px-3'
                } ${
                  isActive
                    ? 'bg-emerald-500/12 dark:bg-emerald-500/14 text-emerald-700 dark:text-emerald-300 border border-emerald-600/25 dark:border-emerald-500/25'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05] border border-transparent'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span className="truncate">{label}</span>}
            </NavLink>
          ))}

          {isAdmin && (
            <NavLink
              to="/admin"
              title={sidebarCollapsed ? 'Admin Console' : undefined}
              className={`min-h-[40px] rounded-xl flex items-center gap-3 text-sm font-medium text-sky-700 dark:text-cyan-300 hover:bg-sky-500/10 dark:hover:bg-cyan-500/10 border border-transparent transition-colors whitespace-nowrap ${
                sidebarCollapsed ? 'justify-center px-0' : 'px-3'
              }`}
            >
              <Shield className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span className="truncate">Admin</span>}
            </NavLink>
          )}
        </nav>

        {/* Sidebar Footer: Expand Toggle when collapsed + subtle encryption indicator */}
        <div className="p-3 border-t border-slate-200/80 dark:border-white/[0.08] shrink-0">
          {sidebarCollapsed ? (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="w-full min-h-[40px] rounded-xl inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          ) : (
            <div className="px-2 py-1.5 text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
              <p className="font-medium text-emerald-700 dark:text-emerald-400 truncate">
                AES-256-GCM Local Vault
              </p>
              <p className="font-mono tabular-nums truncate">
                {lastDriveSyncLabel}
              </p>
            </div>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Command & Security Telemetry Header */}
        <header className="sticky top-0 z-20 h-14 sm:h-16 border-b border-slate-200/80 dark:border-white/[0.08] bg-[#F8FAFC]/90 dark:bg-[#050810]/88 backdrop-blur-xl no-print">
          <div className="w-full max-w-[1360px] mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
            {/* Left: Mobile brand + Cmd+K Spotlight Search Trigger */}
            <div className="flex items-center gap-2 min-w-0 flex-1 max-w-md">
              <Link
                to="/vault"
                aria-label="z-secure Vault Home"
                className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg bg-emerald-500/12 dark:bg-emerald-500/15 border border-emerald-600/30 dark:border-emerald-500/35 text-emerald-600 dark:text-emerald-400 shrink-0"
              >
                <ShieldCheck className="w-4 h-4" />
              </Link>

              <button
                type="button"
                onClick={() => setSpotlightOpen(true)}
                aria-label="Open Spotlight search"
                className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-slate-900/70 hover:border-emerald-500/45 text-left text-xs sm:text-sm text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2 transition-colors"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">Search vault...</span>
                </span>
                <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-white/[0.04] font-mono text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                  {isMac ? '⌘K' : 'Ctrl K'}
                </kbd>
              </button>
            </div>

            {/* Right: Telemetry Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Sync Status Pill */}
              <div className="hidden xl:block">
                <SyncStatusPill />
              </div>
              <div className="xl:hidden hidden sm:block">
                <SyncStatusPill compact />
              </div>

              {/* Vault Security Health Score Popover */}
              <div className="relative" ref={healthRef}>
                <button
                  type="button"
                  onClick={() => {
                    setHealthOpen((o) => !o);
                    setMenuOpen(false);
                  }}
                  aria-expanded={healthOpen}
                  aria-haspopup="dialog"
                  aria-label={`Vault security health score ${healthReport.score} out of 100`}
                  title="Local Vault Security Health (computed strictly in RAM)"
                  className={`min-h-[38px] px-2.5 rounded-xl border inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${healthToneClasses}`}
                >
                  {healthReport.tone === 'emerald' ? (
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span className="font-mono tabular-nums">{healthReport.score}%</span>
                  <span className="hidden md:inline text-[11px] opacity-90">Health</span>
                </button>

                {healthOpen && (
                  <div
                    role="dialog"
                    aria-label="Vault security health summary"
                    className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0F1624] shadow-2xl p-4 z-50 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Local Security Health
                        </p>
                        <p className="mt-0.5 font-display text-lg font-bold text-slate-900 dark:text-white">
                          {healthReport.grade}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-2xl font-bold tabular-nums ${
                          healthReport.tone === 'emerald'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : healthReport.tone === 'amber'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {healthReport.score}
                      </span>
                    </div>

                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-white/[0.08] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          healthReport.tone === 'emerald'
                            ? 'bg-emerald-500'
                            : healthReport.tone === 'amber'
                              ? 'bg-amber-500'
                              : 'bg-red-500'
                        }`}
                        style={{ width: `${healthReport.score}%` }}
                      />
                    </div>

                    {healthReport.issues.length === 0 ? (
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        No weak passwords, reused credentials, expiring cards, or recovery warnings
                        detected in your unlocked vault.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {healthReport.issues.map((issue) => (
                          <button
                            key={issue.id}
                            type="button"
                            onClick={() => {
                              setHealthOpen(false);
                              if (issue.action === 'recovery') setRecoveryOpen(true);
                              else if (issue.action === 'cards') navigate('/vault?tab=card');
                              else if (issue.action === 'logins') navigate('/vault?tab=login');
                              else navigate('/vault?tab=account');
                            }}
                            className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-white/[0.08] hover:border-emerald-500/40 text-left transition-colors"
                          >
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">
                              {issue.title}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                              {issue.detail}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}

                    <p className="pt-1 border-t border-slate-200/80 dark:border-white/[0.07] text-[10px] text-slate-500 dark:text-slate-400">
                      Computed 100% locally in browser RAM. Zero telemetry sent.
                    </p>
                  </div>
                )}
              </div>

              {/* Auto-Lock Countdown */}
              <div
                title={`Auto-locks after ${timeoutMinutes}m of inactivity`}
                aria-label={`Auto-lock countdown ${countdown}`}
                className="hidden md:inline-flex items-center gap-1.5 min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-white/[0.09] bg-white dark:bg-white/[0.03] text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap"
              >
                <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <span>{countdown}</span>
              </div>

              {/* Lock Now Button */}
              <button
                type="button"
                onClick={lockVault}
                title="Lock vault immediately"
                aria-label="Lock vault now"
                className="min-h-[38px] min-w-[38px] px-2.5 sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.1] text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="hidden sm:inline">Lock Now</span>
              </button>

              <ThemeToggleButton />

              {/* User Profile Menu */}
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen((o) => !o);
                    setHealthOpen(false);
                  }}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  aria-label="Open account menu"
                  className="min-h-[38px] pl-1.5 pr-1.5 sm:pr-2 inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.09] transition-colors"
                >
                  <span className="w-6 h-6 rounded-md bg-emerald-500/15 dark:bg-emerald-500/20 border border-emerald-600/30 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center">
                    {userInitial}
                  </span>
                  <ChevronDown className="hidden sm:block w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                </button>

                {menuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 dark:border-white/[0.12] bg-white/98 dark:bg-[#101726]/98 backdrop-blur-xl shadow-xl dark:shadow-2xl p-1.5 z-50"
                  >
                    <div className="px-3 py-2 border-b border-slate-200/80 dark:border-white/[0.08] mb-1">
                      <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                        {user?.displayName || 'z-secure Member'}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {user?.email}
                      </p>
                      <p className="mt-1 text-[10px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400/90 truncate">
                        Auto-lock in {countdown}
                      </p>
                    </div>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleExportBackup}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors text-left"
                    >
                      <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      Export Encrypted Backup (.zsecure)
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setRecoveryOpen(true);
                      }}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors text-left"
                    >
                      <KeyRound className="w-4 h-4 text-sky-600 dark:text-cyan-400 shrink-0" />
                      Recovery Key Status &amp; Rotate
                    </button>

                    <Link
                      to="/vault/backups"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                    >
                      <HardDriveDownload className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                      Backups &amp; Restore
                    </Link>
                    <Link
                      to="/vault/directory"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                    >
                      <BookOpen className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                      Bank Directory
                    </Link>
                    <Link
                      to="/vault/sync"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                    >
                      <Cloud className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                      Sync &amp; Google Drive
                    </Link>
                    <Link
                      to="/vault/settings"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                    >
                      <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                      Security Settings
                    </Link>
                    {isAdmin && (
                      <Link
                        to="/admin"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs text-sky-700 dark:text-cyan-300 hover:bg-sky-500/10 dark:hover:bg-cyan-500/10 transition-colors"
                      >
                        <Shield className="w-4 h-4 shrink-0" />
                        Admin Console
                      </Link>
                    )}

                    <div className="mt-1 pt-1 border-t border-slate-200/80 dark:border-white/[0.08]">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleSignOut()}
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors text-left"
                      >
                        <LogOut className="w-4 h-4 shrink-0" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="relative z-10 flex-1 w-full max-w-[1360px] mx-auto px-3.5 sm:px-6 py-5 sm:py-7 pb-24 lg:pb-10 flex flex-col">
          {!isOnline && (
            <div
              role="status"
              aria-live="polite"
              className="mb-5 rounded-xl border border-amber-400/50 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200 no-print"
            >
              <WifiOff className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                Offline Mode — Viewing and editing your local encrypted vault. Changes queue safely
                for Google Drive sync once reconnected.
              </span>
            </div>
          )}

          {needsDriveReconnect && location.pathname !== '/vault/sync' && (
            <div
              role="alert"
              aria-live="assertive"
              className="mb-5 rounded-xl border border-amber-400/50 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-100 no-print"
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>
                  {diagnostics.health === 'AUTHENTICATION_EXPIRED'
                    ? 'Your Google Drive session expired. Local encrypted records remain safe — reconnect Drive to resume cloud sync.'
                    : 'Google Drive permission is missing for z-secure (drive.file). Reconnect to restore cloud sync.'}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleReconnectDrive()}
                  disabled={reconnectingDrive}
                  className="min-h-[38px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  {reconnectingDrive ? 'Connecting...' : 'Reconnect Drive'}
                </button>
                <Link
                  to="/vault/sync"
                  className="min-h-[38px] px-3 inline-flex items-center rounded-lg border border-amber-400/50 dark:border-white/15 text-xs font-medium hover:bg-amber-100/70 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap"
                >
                  Sync Health
                </Link>
              </div>
            </div>
          )}

          <div className="flex-1">
            <VaultRouteErrorBoundary
              resetKey={location.pathname}
              envelope={envelope}
              onLockVault={lockVault}
            >
              <Outlet />
            </VaultRouteErrorBoundary>
          </div>

          <footer className="mt-10 pt-4 border-t border-slate-200 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-slate-600 dark:text-slate-500 no-print">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400/90 font-medium">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                AES-256-GCM encrypted locally
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Last Drive sync: {lastDriveSyncLabel}</span>
            </div>
            <div className="flex items-center gap-x-2">
              <Link to="/vault/sync" className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors">
                Sync &amp; Drive
              </Link>
              <span aria-hidden="true">·</span>
              <Link to="/privacy" className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors">
                Privacy Policy
              </Link>
            </div>
          </footer>
        </main>
      </div>

      {/* Mobile Bottom Dock */}
      <div className="lg:hidden fixed bottom-3 inset-x-3 z-40 flex justify-center pointer-events-none no-print">
        <nav
          aria-label="Mobile navigation"
          className="pointer-events-auto w-full max-w-md h-[60px] px-1.5 rounded-2xl border border-slate-200/90 dark:border-white/[0.12] bg-white/95 dark:bg-[#0F1624]/92 backdrop-blur-2xl shadow-[0_12px_36px_rgba(15,23,42,0.14)] dark:shadow-[0_18px_50px_rgba(0,0,0,0.7)] grid grid-cols-4 items-center gap-1"
        >
          {MOBILE_DOCK_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `h-[46px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'bg-emerald-500/12 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-600/25 dark:border-emerald-500/30'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
                }`
              }
            >
              <Icon className="w-[18px] h-[18px]" />
              <span className="leading-none">{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Floating Cmd+K Spotlight Search Modal */}
      <SpotlightSearchModal
        open={spotlightOpen}
        onClose={() => setSpotlightOpen(false)}
        onOpenRecoveryModal={() => setRecoveryOpen(true)}
      />

      {/* Recovery Key Status & Rotate Modal */}
      <RecoveryKeyModal open={recoveryOpen} onClose={() => setRecoveryOpen(false)} />
    </div>
  );
};
