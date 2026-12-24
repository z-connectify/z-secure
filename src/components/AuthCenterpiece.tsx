import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  HardDrive,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { getPendingEmailLinkHint, isCurrentUrlEmailLink } from '../services/firebaseClient';
import { applySmartGmailAutocomplete, validateGoogleEmail } from '../utils/gmailAuth';

interface AuthCenterpieceProps {
  mode?: 'page' | 'modal';
  onClose?: () => void;
}

export const AuthCenterpiece: React.FC<AuthCenterpieceProps> = ({
  mode = 'page',
  onClose,
}) => {
  const { user, hasVault, signInGoogle, requestEmailLink, finishEmailLink } = useVault();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const [autoCompletedHint, setAutoCompletedHint] = useState(false);
  const [linkSent, setLinkSent] = useState(false);
  const [isCompletingLink, setIsCompletingLink] = useState(
    () => mode === 'page' && isCurrentUrlEmailLink() && Boolean(getPendingEmailLinkHint())
  );
  const [needsEmailConfirm] = useState(
    () => mode === 'page' && isCurrentUrlEmailLink() && !getPendingEmailLinkHint()
  );
  const [busyMode, setBusyMode] = useState<'google' | 'gmail' | 'link' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const validation = useMemo(() => validateGoogleEmail(email), [email]);
  const busy = busyMode !== null;

  useEffect(() => {
    if (user) {
      onClose?.();
      navigate(hasVault ? '/unlock' : '/onboarding', { replace: true });
    }
  }, [hasVault, navigate, onClose, user]);

  // Complete Firebase passwordless email-link callback on load (page mode)
  useEffect(() => {
    if (mode !== 'page' || !isCurrentUrlEmailLink()) return;
    const saved = getPendingEmailLinkHint();
    if (!saved) return;

    let cancelled = false;
    finishEmailLink(saved).catch((err) => {
      if (cancelled) return;
      setError(
        err instanceof Error
          ? err.message
          : 'This sign-in link has expired or is invalid. Please request a new link.'
      );
      setIsCompletingLink(false);
    });
    return () => {
      cancelled = true;
    };
  }, [finishEmailLink, mode]);

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawNext = e.target.value;
    const result = applySmartGmailAutocomplete(email, rawNext);
    setEmail(result.value);
    setAutoCompletedHint(result.didAutocomplete);
    if (error) setError(null);

    if (
      result.didAutocomplete &&
      typeof result.selectionStart === 'number' &&
      typeof result.selectionEnd === 'number'
    ) {
      const start = result.selectionStart;
      const end = result.selectionEnd;
      window.requestAnimationFrame(() => {
        const el = emailInputRef.current;
        if (el && document.activeElement === el) {
          try {
            el.setSelectionRange(start, end);
          } catch {
            // Safe fallback
          }
        }
      });
    }
  };

  const mapPopupError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('popup-closed-by-user') || msg.includes('popup-blocked')) {
      return 'Sign-in popup was closed or blocked. Please allow popups and try again.';
    }
    return msg || 'Google Sign-In failed. Please try again.';
  };

  const handlePrimaryGoogleSignIn = async () => {
    setBusyMode('google');
    setError(null);
    try {
      await signInGoogle({ selectAccount: true });
    } catch (err) {
      setError(mapPopupError(err));
    } finally {
      setBusyMode(null);
    }
  };

  const handleTargetedGmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setError(null);

    if (needsEmailConfirm) {
      const clean = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
        setError('Please enter the email address you used to request the sign-in link.');
        return;
      }
      setBusyMode('link');
      try {
        await finishEmailLink(clean);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not complete email link sign-in.');
      } finally {
        setBusyMode(null);
      }
      return;
    }

    if (!validation.valid) {
      setError(
        validation.message ||
          'Enter a valid @gmail.com or Google Workspace email to connect your Google Drive vault.'
      );
      emailInputRef.current?.focus();
      return;
    }

    setBusyMode('gmail');
    try {
      await signInGoogle({
        selectAccount: true,
        loginHint: validation.normalized,
      });
    } catch (err) {
      setError(mapPopupError(err));
    } finally {
      setBusyMode(null);
    }
  };

  const handleSendPasswordlessLink = async () => {
    setTouched(true);
    setError(null);
    if (!validation.valid) {
      setError(
        validation.message ||
          'Enter your @gmail.com or Google Workspace email first to receive a passwordless sign-in link.'
      );
      emailInputRef.current?.focus();
      return;
    }
    setBusyMode('link');
    try {
      await requestEmailLink(validation.normalized);
      setLinkSent(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed')) {
        setError(
          'Passwordless Email-Link sign-in is not yet enabled in this Firebase project. Use "Continue with Gmail" above for instant Google Sign-In.'
        );
      } else {
        setError(msg || 'Could not send passwordless sign-in link.');
      }
    } finally {
      setBusyMode(null);
    }
  };

  return (
    <div className="relative w-full max-w-[448px]">
      {/* Rotating Conic-Gradient 1px Luminous Border Shell */}
      <div className="relative overflow-hidden rounded-[26px] p-[1.5px] shadow-[0_32px_100px_rgba(0,0,0,0.8)]">
        <div className="conic-glow-spinner opacity-85" aria-hidden="true" />
        {/* Soft outer aura */}
        <div
          className="pointer-events-none absolute inset-0 rounded-[26px] border border-white/10"
          aria-hidden="true"
        />

        {/* Inner Frosted Obsidian Glass Card */}
        <div className="relative rounded-[24.5px] bg-[#0B0C13]/92 backdrop-blur-2xl p-6 sm:p-8 overflow-hidden">
          {/* Razor-thin top specular highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
          />

          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 border border-emerald-400/25 flex items-center justify-center text-emerald-400">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <span className="font-display font-bold text-base tracking-tight text-white block leading-none">
                  z-secure
                </span>
                <span className="text-[11px] font-mono text-slate-400">
                  AES-256-GCM Personal Vault
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {mode === 'page' && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-300/90">
                  <Lock className="w-3 h-3" />
                  Zero-Knowledge
                </span>
              )}
              {mode === 'modal' && onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close sign-in modal"
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <h2 className="mt-6 font-display text-2xl sm:text-[26px] font-bold tracking-[-0.03em] text-metallic">
            {needsEmailConfirm ? 'Confirm your email address' : 'Access your encrypted vault'}
          </h2>
          <p className="mt-2 text-sm text-slate-400 leading-relaxed">
            {needsEmailConfirm
              ? 'You opened your sign-in link in a different browser. Enter your email to finish signing in.'
              : 'Pick any Google or Gmail account to sign in and connect its personal Google Drive vault.'}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-200"
            >
              {error}
            </div>
          )}

          {isCompletingLink ? (
            <div className="mt-8 py-10 text-center space-y-3">
              <div className="w-8 h-8 mx-auto rounded-full border-2 border-emerald-400 border-t-transparent animate-spin" />
              <p className="text-sm font-medium text-slate-200">
                Verifying your passwordless sign-in link...
              </p>
            </div>
          ) : linkSent ? (
            <div className="mt-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5">
              <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
                <CheckCircle2 className="w-4 h-4" />
                Passwordless sign-in link sent
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Check <span className="font-mono text-white">{validation.normalized || email}</span>{' '}
                and click the one-time sign-in link to continue. You can connect Google Drive inside
                your vault afterward.
              </p>
              <button
                type="button"
                onClick={() => setLinkSent(false)}
                className="mt-4 text-xs font-medium text-emerald-300 hover:text-emerald-200 underline underline-offset-4"
              >
                Use a different Gmail address
              </button>
            </div>
          ) : (
            <>
              {!needsEmailConfirm && (
                <>
                  {/* Primary Option: Sleek High-Contrast Continue with Google (prompt: select_account) */}
                  <div className="mt-6">
                    <motion.button
                      type="button"
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.99 }}
                      disabled={busy}
                      onClick={() => void handlePrimaryGoogleSignIn()}
                      className="w-full min-h-[48px] rounded-xl bg-white hover:bg-slate-100 text-[#050508] font-semibold text-sm px-4 flex items-center justify-center gap-3 shadow-[0_12px_36px_rgba(255,255,255,0.12)] transition-colors disabled:opacity-50"
                    >
                      <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.29 14.29A7.18 7.18 0 0 1 4.91 12c0-.79.14-1.56.38-2.29V6.61H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l4-3.1z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76z"
                        />
                      </svg>
                      <span>
                        {busyMode === 'google'
                          ? 'Opening Google account chooser...'
                          : 'Continue with Google'}
                      </span>
                    </motion.button>
                    <p className="mt-2 text-[9.5px] sm:text-[10.5px] text-slate-400 text-center whitespace-nowrap tracking-[-0.01em]">
                      Always opens Google’s multi-account chooser so you select the exact profile.
                    </p>
                  </div>

                  {/* Clean Horizontal Divider: OR */}
                  <div className="my-6 flex items-center gap-3">
                    <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/12 to-white/12" />
                    <span className="text-[11px] font-mono tracking-[0.18em] text-slate-400">
                      OR
                    </span>
                    <div className="flex-1 h-px bg-gradient-to-l from-transparent via-white/12 to-white/12" />
                  </div>
                </>
              )}

              {/* Secondary Option: Smart '@' -> '@gmail.com' Auto-Complete Input */}
              <form onSubmit={(e) => void handleTargetedGmailSubmit(e)} className="space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`auth-gmail-input-${mode}`}
                      className="text-xs font-medium text-slate-200"
                    >
                      {needsEmailConfirm ? 'Email address' : 'Sign in / Sign up with Gmail'}
                    </label>
                    {!needsEmailConfirm && validation.valid && (
                      <span
                        className={`text-[11px] font-mono ${
                          validation.kind === 'gmail' ? 'text-emerald-300' : 'text-blue-300'
                        }`}
                      >
                        {validation.kind === 'gmail' ? 'Gmail' : 'Google Workspace'}
                      </span>
                    )}
                    {!needsEmailConfirm && !validation.valid && autoCompletedHint && (
                      <span className="text-[11px] font-mono text-emerald-300 inline-flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        Auto-completed
                      </span>
                    )}
                  </div>

                  <div className="mt-2 relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={emailInputRef}
                      id={`auth-gmail-input-${mode}`}
                      type="text"
                      inputMode="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      value={email}
                      onChange={handleEmailChange}
                      onBlur={() => setTouched(true)}
                      placeholder="yourname@gmail.com"
                      aria-describedby={`gmail-drive-note-${mode}`}
                      className={`w-full min-h-[46px] rounded-xl border bg-[#06070C]/90 pl-10 pr-3.5 text-sm font-mono text-white placeholder:text-slate-500 transition-colors focus:outline-none focus:ring-2 ${
                        touched && email && !validation.valid
                          ? 'border-amber-500/55 focus:border-amber-400 focus:ring-amber-500/20'
                          : validation.valid
                            ? 'border-emerald-500/45 focus:border-emerald-400 focus:ring-emerald-500/20'
                            : 'border-white/12 focus:border-cyan-400/70 focus:ring-cyan-500/20'
                      }`}
                    />
                  </div>

                  <div id={`gmail-drive-note-${mode}`} className="mt-2 space-y-1.5">
                    {email.length > 0 && (touched || validation.valid) && validation.message && (
                      <p
                        className={`text-[11px] leading-relaxed ${
                          validation.valid
                            ? validation.kind === 'gmail'
                              ? 'text-emerald-300/95'
                              : 'text-blue-300/95'
                            : 'text-amber-300/95'
                        }`}
                      >
                        {validation.message}
                      </p>
                    )}
                    {!needsEmailConfirm && (
                      <p className="text-[11px] leading-relaxed text-slate-400 flex items-start gap-1.5">
                        <HardDrive className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <span>
                          A Gmail or Google Workspace account stores your encrypted vault in your
                          own Google Drive. Type{' '}
                          <span className="font-mono text-slate-300">@</span> to auto-fill{' '}
                          <span className="font-mono text-slate-300">@gmail.com</span>.
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <motion.button
                  type="submit"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.99 }}
                  disabled={busy}
                  className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-emerald-400 via-emerald-500 to-cyan-500 hover:from-emerald-300 hover:to-cyan-400 text-[#04100B] font-semibold text-sm px-4 flex items-center justify-center gap-2 shadow-[0_12px_36px_rgba(16,185,129,0.28)] transition-all disabled:opacity-50"
                >
                  <span>
                    {busyMode === 'gmail'
                      ? 'Connecting Gmail & Drive...'
                      : busyMode === 'link'
                        ? 'Completing sign-in...'
                        : needsEmailConfirm
                          ? 'Complete Sign-In'
                          : 'Continue with Gmail'}
                  </span>
                  {!busy && <ArrowRight className="w-4 h-4" />}
                </motion.button>

                {!needsEmailConfirm && (
                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSendPasswordlessLink()}
                      className="text-xs text-slate-400 hover:text-emerald-300 transition-colors underline decoration-white/20 underline-offset-4 disabled:opacity-50"
                    >
                      {busyMode === 'link'
                        ? 'Sending passwordless link...'
                        : 'Send passwordless Email Link instead'}
                    </button>
                  </div>
                )}
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export const AuthModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#050508]/80 backdrop-blur-xl"
          role="dialog"
          aria-modal="true"
          aria-label="Sign in to z-secure"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[448px]"
          >
            <AuthCenterpiece mode="modal" onClose={onClose} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
