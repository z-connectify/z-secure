import React, { useEffect, useRef, useState } from 'react';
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
  Landmark,
  Lock,
  LogOut,
  Settings,
  Shield,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { useOnlineStatus } from '../hooks/useTheme';
import { useSyncStatus } from '../hooks/useSyncStatus';
import { useAutoLockCountdown } from '../hooks/useAutoLockCountdown';
import { triggerEncryptedBackupDownload } from '../services/backupService';
import { VaultRouteErrorBoundary } from './ErrorBoundary';
import { SyncStatusPill } from './SyncStatusPill';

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

  const [reconnectingDrive, setReconnectingDrive] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const timeoutMinutes = vaultPayload?.settings?.inactivityTimeoutMinutes ?? 5;
  const countdown = useAutoLockCountdown(timeoutMinutes, Boolean(vaultPayload));

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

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

  return (
    <div className="min-h-[100dvh] bg-[#090D16] text-slate-100 flex flex-col">
      {/* Subtle obsidian emerald ambient glow */}
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden no-print"
        aria-hidden="true"
      >
        <div className="absolute -top-48 left-1/4 w-[520px] h-[520px] rounded-full bg-emerald-500/[0.06] blur-[150px]" />
        <div className="absolute top-1/2 -right-40 w-[440px] h-[440px] rounded-full bg-cyan-500/[0.04] blur-[150px]" />
      </div>

      {/* Top Security & Sync Header */}
      <header className="sticky top-0 z-30 h-14 sm:h-16 border-b border-white/[0.08] bg-[#090D16]/85 backdrop-blur-xl no-print">
        <div className="max-w-[1280px] mx-auto h-full px-3.5 sm:px-6 flex items-center justify-between gap-2.5">
          {/* Left: Brand + Desktop Nav */}
          <div className="flex items-center gap-5 min-w-0">
            <Link
              to="/vault"
              className="inline-flex items-center gap-2 font-display font-bold text-base sm:text-lg tracking-tight text-white shrink-0"
            >
              <span className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/35 inline-flex items-center justify-center text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <span>z-secure</span>
            </Link>

            <nav
              aria-label="Vault navigation"
              className="hidden lg:flex items-center gap-1"
            >
              {NAV_ITEMS.map(({ to, label, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-emerald-500/14 text-emerald-300 border border-emerald-500/25'
                        : 'text-slate-400 hover:text-white hover:bg-white/[0.05] border border-transparent'
                    }`
                  }
                >
                  {label}
                </NavLink>
              ))}
              {isAdmin && (
                <NavLink
                  to="/admin"
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-cyan-300 hover:bg-cyan-500/10 border border-transparent transition-colors whitespace-nowrap inline-flex items-center gap-1.5"
                >
                  <Shield className="w-3.5 h-3.5" />
                  Admin
                </NavLink>
              )}
            </nav>
          </div>

          {/* Right: Sync Pill + Auto-Lock Timer + Lock + Profile Menu */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:block">
              <SyncStatusPill />
            </div>
            <div className="md:hidden">
              <SyncStatusPill compact />
            </div>

            <div
              title={`Auto-locks after ${timeoutMinutes}m of inactivity`}
              aria-label={`Auto-lock countdown ${countdown}`}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-lg border border-white/[0.09] bg-white/[0.03] text-[11px] font-mono tabular-nums text-slate-300 whitespace-nowrap"
            >
              <Clock className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>{countdown}</span>
            </div>

            <button
              type="button"
              onClick={lockVault}
              title="Lock vault immediately"
              className="min-h-[34px] px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-slate-100 transition-colors whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Lock Vault</span>
            </button>

            {/* User Profile Dropdown */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Open account menu"
                className="min-h-[34px] pl-1.5 pr-2 inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.09] transition-colors"
              >
                <span className="w-6 h-6 rounded-md bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 text-xs font-semibold inline-flex items-center justify-center">
                  {userInitial}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 rounded-2xl border border-white/[0.12] bg-[#101726]/98 backdrop-blur-xl shadow-2xl p-1.5 z-50"
                >
                  <div className="px-3 py-2 border-b border-white/[0.08] mb-1">
                    <p className="text-xs font-medium text-white truncate">
                      {user?.displayName || 'z-secure Member'}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 truncate">
                      {user?.email}
                    </p>
                    <p className="mt-1 text-[10px] font-mono text-emerald-400/90 truncate">
                      Auto-lock in {countdown}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleExportBackup}
                    className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs text-slate-200 hover:bg-white/[0.06] transition-colors text-left"
                  >
                    <Download className="w-4 h-4 text-emerald-400 shrink-0" />
                    Export Encrypted Backup
                  </button>

                  <Link
                    to="/vault/backups"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs text-slate-200 hover:bg-white/[0.06] transition-colors"
                  >
                    <HardDriveDownload className="w-4 h-4 text-slate-400 shrink-0" />
                    Backups &amp; Restore
                  </Link>
                  <Link
                    to="/vault/directory"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs text-slate-200 hover:bg-white/[0.06] transition-colors"
                  >
                    <BookOpen className="w-4 h-4 text-slate-400 shrink-0" />
                    Bank Directory
                  </Link>
                  <Link
                    to="/vault/sync"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs text-slate-200 hover:bg-white/[0.06] transition-colors"
                  >
                    <Cloud className="w-4 h-4 text-slate-400 shrink-0" />
                    Sync &amp; Google Drive
                  </Link>
                  <Link
                    to="/vault/settings"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs text-slate-200 hover:bg-white/[0.06] transition-colors"
                  >
                    <Settings className="w-4 h-4 text-slate-400 shrink-0" />
                    Security Settings
                  </Link>
                  {isAdmin && (
                    <Link
                      to="/admin"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs text-cyan-300 hover:bg-cyan-500/10 transition-colors"
                    >
                      <Shield className="w-4 h-4 shrink-0" />
                      Admin Console
                    </Link>
                  )}

                  <div className="mt-1 pt-1 border-t border-white/[0.08]">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleSignOut()}
                      className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs text-red-300 hover:bg-red-500/10 transition-colors text-left"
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

      {/* Main Content */}
      <main className="relative z-10 flex-1 w-full max-w-[1280px] mx-auto px-3.5 sm:px-6 py-5 sm:py-7 pb-24 lg:pb-10 flex flex-col">
        {!isOnline && (
          <div
            role="status"
            aria-live="polite"
            className="mb-5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex items-center gap-2.5 text-xs text-amber-200 no-print"
          >
            <WifiOff className="w-4 h-4 shrink-0 text-amber-400" />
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
            className="mb-5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-100 no-print"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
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
                className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {reconnectingDrive ? 'Connecting...' : 'Reconnect Drive'}
              </button>
              <Link
                to="/vault/sync"
                className="min-h-[34px] px-3 inline-flex items-center rounded-lg border border-white/15 text-xs font-medium hover:bg-white/[0.06] transition-colors whitespace-nowrap"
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

        <footer className="mt-10 pt-4 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-slate-500 no-print">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="inline-flex items-center gap-1.5 text-emerald-400/90 font-medium">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              AES-256-GCM encrypted locally
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Last Drive sync: {lastDriveSyncLabel}
            </span>
          </div>
          <div className="flex items-center gap-x-2">
            <Link to="/vault/sync" className="hover:text-slate-200 transition-colors">
              Sync &amp; Drive
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/privacy" className="hover:text-slate-200 transition-colors">
              Privacy Policy
            </Link>
          </div>
        </footer>
      </main>

      {/* Pure CSS Mobile Bottom Dock (no Framer Motion layoutId loops) */}
      <div className="lg:hidden fixed bottom-3 inset-x-3 z-40 flex justify-center pointer-events-none no-print">
        <nav
          aria-label="Mobile navigation"
          className="pointer-events-auto w-full max-w-md h-[60px] px-1.5 rounded-2xl border border-white/[0.12] bg-[#0F1624]/92 backdrop-blur-2xl shadow-[0_18px_50px_rgba(0,0,0,0.7)] grid grid-cols-4 items-center gap-1"
        >
          {MOBILE_DOCK_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `h-[46px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`
              }
            >
              <Icon className="w-[18px] h-[18px]" />
              <span className="leading-none">{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
};
