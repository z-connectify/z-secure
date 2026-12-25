import React, { useState } from 'react';
import { CloudOff, LogOut, ShieldCheck } from 'lucide-react';
import { useVault } from '../context/VaultContext';

export const DrivePermissionGate: React.FC = () => {
  const { user, grantDrivePermission, signOut } = useVault();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGrant = async () => {
    setBusy(true);
    setError(null);
    try {
      const granted = await grantDrivePermission();
      if (!granted) {
        setError(
          '⚠️ Google Drive Permission Required: You unchecked the Google Drive access box. You cannot proceed without checking ✔️ Google Drive permission. Please try again and tick the checkbox.'
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Google Drive authorization was cancelled or could not complete.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F8FAFC] dark:bg-[#07090E] text-slate-900 dark:text-slate-100 flex items-center justify-center p-3 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="drive-gate-title"
        className="w-full max-w-[380px] sm:max-w-[440px] rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-5 sm:p-7 shadow-[0_24px_64px_rgba(15,23,42,0.12)] dark:shadow-[0_28px_72px_rgba(0,0,0,0.65)]"
      >
        <div className="w-11 h-11 rounded-2xl bg-amber-500/12 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400">
          <CloudOff className="w-5 h-5" aria-hidden="true" />
        </div>

        <h1
          id="drive-gate-title"
          className="mt-4 font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white"
        >
          Google Drive Permission Required
        </h1>

        <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          You unchecked the Google Drive access box. You cannot proceed without checking{' '}
          <strong>✔️ Google Drive permission</strong>. Please try again and tick the checkbox so
          z-secure can create your encrypted vault file in your Drive.
        </p>

        <div className="mt-5 flex items-start gap-2.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400 border-t border-slate-200/80 dark:border-white/[0.08] pt-4">
          <ShieldCheck
            className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
          <span>
            z-secure requests only the narrow <span className="font-mono">drive.file</span> scope —
            it can only access the encrypted folder it creates, never your other Drive files.
            {user?.email ? (
              <>
                {' '}
                Signed in as <span className="font-mono text-slate-700 dark:text-slate-200">{user.email}</span>.
              </>
            ) : null}
          </span>
        </div>

        {error && (
          <div
            role="alert"
            aria-live="assertive"
            className="mt-5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-900 dark:text-amber-100"
          >
            {error}
          </div>
        )}

        <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <button
            type="button"
            onClick={() => void handleGrant()}
            disabled={busy}
            className="min-h-[46px] flex-1 px-5 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors disabled:opacity-50"
          >
            {busy ? 'Opening Google consent...' : 'Grant Google Drive Access'}
          </button>

          <button
            type="button"
            onClick={() => void signOut()}
            disabled={busy}
            className="min-h-[46px] px-4 inline-flex items-center justify-center gap-2 rounded-[10px] border border-slate-300 dark:border-white/15 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors disabled:opacity-50"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
};
