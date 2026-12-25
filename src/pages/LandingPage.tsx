import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  useTransform,
} from 'framer-motion';
import {
  ArrowRight,
  ChevronDown,
  Cloud,
  Cpu,
  HardDrive,
  Landmark,
  Lock,
  LockOpen,
  Shield,
  ShieldCheck,
  Timer,
  Wifi,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { useTheme } from '../hooks/useTheme';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { AuthModal } from '../components/AuthCenterpiece';
import { OnboardingRoadmap } from '../components/OnboardingRoadmap';
import { ThemeToggleButton } from '../components/ThemeToggleButton';

const FAQ_ITEMS = [
  {
    q: 'Can z-secure see my bank details or passwords?',
    a: 'No. Every bank account, card number, login password, and secure note is encrypted inside your browser with Web Crypto AES-256-GCM before it is saved locally or written to your Google Drive. Firestore stores only minimal account directory metadata (display name, email, join date, and last active time) so you can sign in and administer access—never financial credentials, encryption keys, or vault files.',
  },
  {
    q: 'Why is Google Drive permission mandatory during registration?',
    a: 'z-secure does not keep a central database of your banking credentials. Your own Google Drive acts as the encrypted cloud storage for z-secure/vault.json and its rotated backup snapshots. We request strictly the narrow drive.file scope so z-secure cannot see, read, or modify your photos, Docs, or any unrelated Drive files.',
  },
  {
    q: 'What happens if I forget my Master PIN?',
    a: 'During onboarding, z-secure generates an independent 256-bit Recovery Key that wraps your Master Encryption Key separately. If you forget your PIN or passphrase, you can enter that Recovery Key on the unlock screen to regain access and set a new credential. Because z-secure is zero-knowledge, we cannot reset your vault for you if both your credential and Recovery Key are lost.',
  },
  {
    q: 'Can I install this as an app on iOS, Android, or Desktop?',
    a: 'Yes. z-secure is built as an offline-first Progressive Web App (PWA). On Chrome, Edge, or Android you can click Install App right from the prompt; on iPhone or iPad, tap Share in Safari and select Add to Home Screen. Your cached vault remains encrypted inside browser IndexedDB and works even while offline.',
  },
] as const;

const EmvChipSvg: React.FC = () => (
  <svg
    viewBox="0 0 44 32"
    className="w-9 h-6.5 shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="z-chip-metallic" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FEF3C7" />
        <stop offset="48%" stopColor="#D9A74A" />
        <stop offset="100%" stopColor="#8F6722" />
      </linearGradient>
    </defs>
    <rect
      x="0.75"
      y="0.75"
      width="42.5"
      height="30.5"
      rx="6"
      fill="url(#z-chip-metallic)"
      stroke="#FEF9C3"
      strokeOpacity="0.45"
      strokeWidth="1"
    />
    <path
      d="M14 1v30M30 1v30M1 11h13M30 11h13M1 21h13M30 21h13M14 16h16"
      stroke="#5C4012"
      strokeOpacity="0.55"
      strokeWidth="1.2"
      fill="none"
    />
  </svg>
);

const HeroVaultShowcase: React.FC = () => {
  const [isEncrypted, setIsEncrypted] = useState(false);

  const mouseX = useMotionValue(0.5);
  const mouseY = useMotionValue(0.5);
  const smoothX = useSpring(mouseX, { stiffness: 170, damping: 24 });
  const smoothY = useSpring(mouseY, { stiffness: 170, damping: 24 });
  const rotateX = useTransform(smoothY, [0, 1], [6, -6]);
  const rotateY = useTransform(smoothX, [0, 1], [-8, 8]);
  const sheenX = useTransform(smoothX, [0, 1], ['0%', '100%']);
  const sheenY = useTransform(smoothY, [0, 1], ['0%', '100%']);
  const sheenBackground = useMotionTemplate`radial-gradient(360px circle at ${sheenX} ${sheenY}, rgba(16,185,129,0.2), transparent 62%)`;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    mouseX.set((e.clientX - rect.left) / rect.width);
    mouseY.set((e.clientY - rect.top) / rect.height);
  };

  const handlePointerLeave = () => {
    mouseX.set(0.5);
    mouseY.set(0.5);
  };

  return (
    <div className="w-full max-w-[460px] mx-auto">
      {/* Interactive Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <span className="text-xs font-mono text-slate-600 dark:text-slate-400">
          {isEncrypted ? 'Sealed ciphertext payload' : 'Sample decrypted preview'}
        </span>
        <button
          type="button"
          onClick={() => setIsEncrypted((prev) => !prev)}
          aria-pressed={isEncrypted}
          className={`min-h-[38px] px-3.5 inline-flex items-center gap-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            isEncrypted
              ? 'border-sky-500/40 dark:border-cyan-400/45 bg-sky-50 dark:bg-cyan-500/15 text-sky-800 dark:text-cyan-200 hover:bg-sky-100 dark:hover:bg-cyan-500/25'
              : 'border-emerald-500/40 dark:border-emerald-400/45 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-500/25'
          }`}
        >
          {isEncrypted ? (
            <>
              <LockOpen className="w-3.5 h-3.5 shrink-0" />
              Decrypt Preview
            </>
          ) : (
            <>
              <Lock className="w-3.5 h-3.5 shrink-0" />
              Encrypt Now
            </>
          )}
        </button>
      </div>

      {/* 3D Tilt Glass Vault Container (alabaster glass in Light Mode, obsidian glass in Dark Mode) */}
      <div
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={{ perspective: 1200 }}
        className="w-full"
      >
        <motion.div
          style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
          className="relative rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white/90 dark:bg-[#0B111E]/85 backdrop-blur-2xl p-5 sm:p-6 shadow-[0_24px_65px_rgba(15,23,42,0.1)] dark:shadow-[0_28px_80px_rgba(0,0,0,0.65)] overflow-hidden transition-colors"
        >
          {/* Specular top hairline */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent ${
              isEncrypted
                ? 'via-sky-500/50 dark:via-cyan-400/55'
                : 'via-emerald-500/50 dark:via-emerald-400/55'
            } to-transparent transition-colors duration-200`}
          />
          <motion.div
            aria-hidden="true"
            style={{ background: sheenBackground }}
            className="pointer-events-none absolute inset-0 opacity-65 dark:opacity-85"
          />

          {/* Top Bar inside preview */}
          <div className="relative flex items-center justify-between gap-2 pb-4 border-b border-slate-200/80 dark:border-white/[0.08]">
            <div className="flex items-center gap-2 min-w-0">
              {isEncrypted ? (
                <Lock className="w-4 h-4 text-sky-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
              ) : (
                <Landmark className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              )}
              <span className="font-mono text-xs text-slate-800 dark:text-slate-200 truncate">
                {isEncrypted ? 'z-secure/vault.json' : 'Browser RAM · Unlocked'}
              </span>
            </div>
            <span
              className={`font-mono text-[11px] shrink-0 ${
                isEncrypted
                  ? 'text-sky-700 dark:text-cyan-300'
                  : 'text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {isEncrypted ? 'AES-256-GCM' : 'Fictional demo'}
            </span>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {!isEncrypted ? (
              <motion.div
                key="plaintext"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
                className="relative mt-4 space-y-4"
              >
                {/* Virtual Bank Card Face — stays crisp dark obsidian in both modes */}
                <div className="rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-[#0A221D] via-[#0C2C2A] to-[#08121B] p-4 sm:p-5 text-white space-y-4 shadow-[0_14px_30px_rgba(15,23,42,0.18)]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] tracking-[0.12em] text-emerald-300 truncate">
                        AURELIA PRIVATE BANK
                      </p>
                      <p className="mt-0.5 font-display text-sm sm:text-base font-semibold truncate">
                        Primary Debit · Visa
                      </p>
                    </div>
                    <Wifi className="w-4 h-4 rotate-90 text-white/40 shrink-0" aria-hidden="true" />
                  </div>

                  <div className="flex items-center justify-between">
                    <EmvChipSvg />
                    <span className="font-mono text-[11px] text-white/60">EXP 09/29</span>
                  </div>

                  <p className="font-mono text-sm sm:text-base tracking-[0.16em] tabular-nums text-white/95">
                    •••• •••• •••• 4242
                  </p>
                </div>

                {/* Masked Login Row */}
                <div className="space-y-2 pt-1 text-xs">
                  <div className="flex items-center justify-between gap-3 py-2 border-b border-slate-200/80 dark:border-white/[0.07]">
                    <span className="text-slate-600 dark:text-slate-400 shrink-0">NetBanking ID</span>
                    <span className="font-mono text-slate-900 dark:text-slate-100 truncate">aarav.demo</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2 border-b border-slate-200/80 dark:border-white/[0.07]">
                    <span className="text-slate-600 dark:text-slate-400 shrink-0">Login Password</span>
                    <span className="font-mono text-emerald-700 dark:text-emerald-300 truncate">K#9mX!2vQ7pL</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-slate-600 dark:text-slate-400 shrink-0">Destination</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
                      Your Google Drive (drive.file)
                    </span>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="ciphertext"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
                className="relative mt-4 space-y-4"
              >
                {/* Ciphertext Envelope Preview */}
                <div className="rounded-2xl border border-sky-500/35 dark:border-cyan-500/30 bg-[#08111F] dark:bg-[#050912] p-4 font-mono text-[11px] sm:text-xs leading-relaxed text-cyan-200 break-all space-y-2">
                  <div className="flex items-center justify-between gap-2 text-slate-400 text-[11px]">
                    <span>ciphertext (base64 / hex)</span>
                    <span className="text-emerald-300">sealed</span>
                  </div>
                  <p className="text-cyan-300">
                    0x9f8a7c4b21d6e30f5a98c17d42b06f13a8e5d2c9...e41c
                  </p>
                  <p className="text-slate-400">
                    &quot;cipher&quot;: &quot;AES-256-GCM&quot;, &quot;kdf&quot;: &quot;PBKDF2-SHA256&quot;
                  </p>
                </div>

                {/* Envelope Metadata */}
                <div className="space-y-2 pt-1 text-xs">
                  <div className="flex items-center justify-between gap-3 py-2 border-b border-slate-200/80 dark:border-white/[0.07]">
                    <span className="text-slate-600 dark:text-slate-400 shrink-0">Iterations</span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">600,000</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2 border-b border-slate-200/80 dark:border-white/[0.07]">
                    <span className="text-slate-600 dark:text-slate-400 shrink-0">Nonce / IV</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200 truncate">96-bit random</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-slate-600 dark:text-slate-400 shrink-0">Cloud Readable</span>
                    <span className="font-mono text-emerald-700 dark:text-emerald-300">No · Zero-Knowledge</span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </div>
  );
};

export const LandingPage: React.FC = () => {
  const { user, isAdmin, hasVault, isUnlocked } = useVault();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const navigate = useNavigate();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const securityRef = useRef<HTMLElement | null>(null);

  const navCtaLabel = isAdmin ? 'Open Admin' : user ? 'Open Vault' : 'Launch Vault';
  const heroCtaLabel = isAdmin
    ? 'Open Admin Panel'
    : user
      ? 'Open Encrypted Vault'
      : 'Create Free Encrypted Vault';

  const handlePrimaryAction = () => {
    if (isAdmin) {
      navigate('/admin');
    } else if (user) {
      navigate(isUnlocked ? '/vault' : hasVault ? '/unlock' : '/onboarding');
    } else {
      setAuthModalOpen(true);
    }
  };

  const scrollToSecurity = () => {
    securityRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-[100dvh] bg-[#F8FAFC] dark:bg-[#050810] text-slate-900 dark:text-slate-100 overflow-x-clip selection:bg-emerald-500/25 selection:text-emerald-900 dark:selection:text-emerald-100 transition-colors">
      {/* Ambient Emerald & Cyan Radial Glow Mesh */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-48 -left-32 w-[560px] h-[560px] rounded-full bg-emerald-400/[0.12] dark:bg-emerald-500/[0.11] blur-[150px]" />
        <div className="absolute top-12 -right-32 w-[540px] h-[540px] rounded-full bg-sky-400/[0.1] dark:bg-cyan-500/[0.1] blur-[150px]" />
        <div className="absolute bottom-0 left-1/3 w-[520px] h-[420px] rounded-full bg-emerald-400/[0.06] dark:bg-emerald-600/[0.06] blur-[160px]" />
      </div>

      {/* 1. Sticky Glassmorphic 3-Zone Top Navbar */}
      <header className="sticky top-0 z-40 h-16 border-b border-slate-200/80 dark:border-white/10 bg-[#F8FAFC]/85 dark:bg-[#050810]/80 backdrop-blur-xl transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Wordmark */}
          <Link
            to="/"
            className="font-display text-lg font-bold tracking-[-0.03em] text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            z-secure
          </Link>

          {/* Zone 2: 4 Single-Line Anchor Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400"
          >
            <a
              href="#how-it-works"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#security"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Security
            </a>
            <a
              href="#features"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#faq"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          {/* Zone 3: Theme Toggle + Primary Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggleButton />
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="min-h-[40px] px-4 inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-[#04100B] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {navCtaLabel}
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* 2. Futuristic Hero Section (Above the Fold) */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 sm:pt-20 sm:pb-24 lg:pt-24 lg:pb-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Left Copy Column */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-7 space-y-6"
            >
              <p className="inline-flex items-center gap-2 text-xs font-mono text-emerald-700 dark:text-emerald-300 tracking-wide">
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Zero-Knowledge Encrypted Vault · Verified Google Drive Sync</span>
              </p>

              <h1
                className="font-display font-bold tracking-[-0.03em] leading-[1.08] text-metallic text-[clamp(2.25rem,4.6vw,3.75rem)]"
                style={{ textWrap: 'balance' }}
              >
                Your banking secrets, encrypted before they ever leave your browser.
              </h1>

              <p className="max-w-xl text-base sm:text-[17px] leading-relaxed text-slate-600 dark:text-slate-300/90">
                Store bank accounts, payment cards, passwords, and IDs inside your own Google
                Drive. Every record is sealed locally with AES-256-GCM in browser RAM—meaning not
                even z-secure can ever read your data.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handlePrimaryAction}
                  className="min-h-[48px] px-6 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 via-emerald-600 to-sky-600 dark:from-emerald-400 dark:via-emerald-500 dark:to-cyan-500 hover:brightness-110 text-white dark:text-[#04100B] text-sm font-semibold shadow-[0_14px_34px_rgba(5,150,105,0.22)] dark:shadow-[0_14px_38px_rgba(16,185,129,0.28)] transition-all whitespace-nowrap shrink-0"
                >
                  <span>{heroCtaLabel}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={scrollToSecurity}
                  className="min-h-[48px] px-5 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.09] text-slate-800 dark:text-slate-100 text-sm font-medium shadow-sm dark:shadow-none transition-colors whitespace-nowrap shrink-0"
                >
                  Explore Security Architecture
                </button>

                <PWAInstallButton />
              </div>

              {/* Clean unboxed cryptographic specs */}
              <div className="pt-5 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-mono text-slate-600 dark:text-slate-400">
                <span className="text-slate-900 dark:text-slate-200 font-medium">AES-256-GCM</span>
                <span aria-hidden="true" className="text-slate-300 dark:text-white/25">
                  ·
                </span>
                <span>PBKDF2-SHA256 (600,000)</span>
                <span aria-hidden="true" className="text-slate-300 dark:text-white/25">
                  ·
                </span>
                <span>drive.file Scope</span>
                <span aria-hidden="true" className="text-slate-300 dark:text-white/25">
                  ·
                </span>
                <span>Offline PWA</span>
              </div>
            </motion.div>

            {/* Right Interactive 3D Glass Vault Showcase */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-5"
            >
              <HeroVaultShowcase />
            </motion.div>
          </div>
        </section>

        {/* 3. Transparent 4-Step Registration & Onboarding Roadmap */}
        <OnboardingRoadmap />

        {/* 4. Deep-Dive Security Architecture Bento Grid + Compact Flow Diagram */}
        <section
          id="security"
          ref={securityRef}
          className="scroll-mt-16 border-t border-slate-200/80 dark:border-white/10"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-24">
            <div className="max-w-2xl">
              <p className="text-xs font-mono text-sky-700 dark:text-cyan-300 tracking-wide">
                Zero-Knowledge Cryptographic Architecture
              </p>
              <h2
                className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-metallic"
                style={{ textWrap: 'balance' }}
              >
                Engineered for zero trust
              </h2>
              <p className="mt-3 text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                Every cryptographic boundary runs locally via standard Web Crypto primitives. Only
                authenticated ciphertext ever leaves your device.
              </p>
            </div>

            {/* Asymmetric Bento Grid */}
            <div
              id="features"
              className="scroll-mt-24 mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
            >
              {/* Marquee Card: span 2 */}
              <div className="lg:col-span-2 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-gradient-to-br from-white via-white to-emerald-50/60 dark:from-[#0C1423] dark:via-[#0B111E] dark:to-[#08151A] p-6 sm:p-7 flex flex-col justify-between gap-6 shadow-sm dark:shadow-none">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs text-emerald-700 dark:text-emerald-300">AES-256-GCM</span>
                    <Shield className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    Client-Side Authenticated Encryption
                  </h3>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300/85 leading-relaxed max-w-2xl">
                    All encryption and decryption execute strictly inside volatile browser RAM via
                    the native Web Crypto API. Every write generates a fresh 96-bit random IV and
                    signs envelope headers with a keyed HMAC to reject tampering or revision
                    rollback.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-4 border-t border-slate-200/80 dark:border-white/[0.08] font-mono text-xs text-slate-600 dark:text-slate-400">
                  <span>256-bit random MEK</span>
                  <span aria-hidden="true">·</span>
                  <span>Unique 96-bit nonce per save</span>
                  <span aria-hidden="true">·</span>
                  <span>HMAC tamper protection</span>
                </div>
              </div>

              {/* PBKDF2 Card: span 1 */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0B111E]/85 p-6 sm:p-7 flex flex-col justify-between gap-5 shadow-sm dark:shadow-none">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs text-sky-700 dark:text-cyan-300">PBKDF2-SHA256</span>
                    <Cpu className="w-5 h-5 text-sky-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    600,000 Key Iterations
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Per-vault random salts and brute-force resistant key stretching protect your
                    wrapped encryption key. Switch to Passphrase Mode (12+ chars) for maximum
                    offline resistance.
                  </p>
                </div>
                <p className="pt-4 border-t border-slate-200/80 dark:border-white/[0.08] font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                  600,000 rounds · Unique salt
                </p>
              </div>

              {/* drive.file Card */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0B111E]/85 p-6 flex flex-col justify-between gap-4 shadow-sm dark:shadow-none">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs text-sky-700 dark:text-cyan-300">drive.file</span>
                    <Cloud className="w-5 h-5 text-sky-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Least-Privilege Drive Scope
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Strictly isolated to the vault folder created by z-secure. Zero permission to
                    read your personal photos, Docs, or spreadsheets.
                  </p>
                </div>
                <p className="pt-3 border-t border-slate-200/80 dark:border-white/[0.07] font-mono text-[11px] text-slate-600 dark:text-slate-400">
                  z-secure/vault.json + 3 backups
                </p>
              </div>

              {/* Volatile Memory & Auto-Lock */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0B111E]/85 p-6 flex flex-col justify-between gap-4 shadow-sm dark:shadow-none">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs text-emerald-700 dark:text-emerald-300">RAM-only keys</span>
                    <Timer className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Auto-Lock &amp; Clipboard Clear
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Unwrapped keys live strictly in memory, wipe on idle timeout or tab hide, and
                    copied secrets schedule a 30-second clipboard auto-clear.
                  </p>
                </div>
                <p className="pt-3 border-t border-slate-200/80 dark:border-white/[0.07] font-mono text-[11px] text-slate-600 dark:text-slate-400">
                  Idle auto-lock · 30s clipboard timer
                </p>
              </div>

              {/* Offline-First PWA & Backup */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0B111E]/85 p-6 flex flex-col justify-between gap-4 shadow-sm dark:shadow-none">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs text-emerald-700 dark:text-emerald-300">Offline PWA</span>
                    <HardDrive className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Offline Access &amp; Backups
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Edits encrypt locally into IndexedDB first and queue safely until reconnected.
                    Export standalone encrypted <span className="font-mono text-xs">.zsecure</span>{' '}
                    backups anytime.
                  </p>
                </div>
                <p className="pt-3 border-t border-slate-200/80 dark:border-white/[0.07] font-mono text-[11px] text-slate-600 dark:text-slate-400">
                  IndexedDB cache · .zsecure export
                </p>
              </div>
            </div>

            {/* Compact Encryption Flow Diagram */}
            <div className="mt-8 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#090E1A]/90 p-5 sm:p-7 shadow-sm dark:shadow-none">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                <h3 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                  Data Boundary Overview
                </h3>
                <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                  Plaintext never crosses outside your browser
                </span>
              </div>

              {/* Mobile / Tablet Compact Vertical Flow */}
              <div
                className="lg:hidden space-y-3 text-center"
                role="img"
                aria-label="Encryption flow from Browser RAM through ciphertext boundary to IndexedDB, Google Drive, and metadata-only Firestore"
              >
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-500/[0.05] p-4 space-y-1.5">
                  <p className="font-display text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    Your Browser (Volatile RAM)
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    Master PIN / Passphrase · 256-bit MEK · AES-256-GCM
                  </p>
                </div>
                <p className="font-mono text-[11px] text-sky-700 dark:text-cyan-300">↓ Ciphertext only ↓</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1525] p-4">
                    <p className="font-display text-xs font-semibold text-slate-900 dark:text-white">
                      Browser IndexedDB
                    </p>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                      Encrypted offline cache &amp; sync queue
                    </p>
                  </div>
                  <div className="rounded-xl border border-sky-500/35 dark:border-cyan-500/35 bg-slate-50 dark:bg-[#0E1525] p-4">
                    <p className="font-display text-xs font-semibold text-slate-900 dark:text-white">
                      Your Google Drive
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-sky-700 dark:text-cyan-300">z-secure/vault.json</p>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1525] p-4">
                  <p className="font-display text-xs font-semibold text-slate-900 dark:text-white">
                    Firebase Firestore (Directory Only)
                  </p>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                    Name, email, join date &amp; last active — zero banking data or keys
                  </p>
                </div>
              </div>

              {/* Desktop Compact Horizontal SVG Diagram */}
              <svg
                viewBox="0 0 960 156"
                className="hidden lg:block w-full h-auto"
                role="img"
                aria-label="Encryption flow from Browser RAM through ciphertext boundary to IndexedDB, Google Drive, and metadata-only Firestore"
              >
                {/* Browser Box */}
                <rect
                  x="8"
                  y="14"
                  width="274"
                  height="128"
                  rx="14"
                  fill={isDark ? 'rgba(16,185,129,0.06)' : 'rgba(16,185,129,0.08)'}
                  stroke={isDark ? 'rgba(16,185,129,0.5)' : 'rgba(5,150,105,0.55)'}
                  strokeWidth="1.2"
                />
                <text
                  x="145"
                  y="44"
                  textAnchor="middle"
                  fill={isDark ? '#6EE7B7' : '#047857'}
                  fontSize="12"
                  fontWeight="600"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  Your Browser (RAM)
                </text>
                <text
                  x="145"
                  y="74"
                  textAnchor="middle"
                  fill={isDark ? '#F1F5F9' : '#0F172A'}
                  fontSize="12"
                  fontFamily="DM Sans, sans-serif"
                >
                  Master PIN / Passphrase
                </text>
                <text
                  x="145"
                  y="96"
                  textAnchor="middle"
                  fill={isDark ? '#94A3B8' : '#334155'}
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                >
                  PBKDF2 · 600k → AES-256-GCM
                </text>
                <text
                  x="145"
                  y="118"
                  textAnchor="middle"
                  fill={isDark ? '#64748B' : '#475569'}
                  fontSize="10"
                  fontFamily="DM Sans, sans-serif"
                >
                  Keys cleared on lock
                </text>

                {/* Ciphertext boundary connectors */}
                <line
                  x1="282"
                  y1="52"
                  x2="386"
                  y2="52"
                  stroke={isDark ? '#10B981' : '#059669'}
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
                <line
                  x1="282"
                  y1="104"
                  x2="386"
                  y2="104"
                  stroke={isDark ? '#06B6D4' : '#0284C7'}
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
                <text
                  x="334"
                  y="42"
                  textAnchor="middle"
                  fill={isDark ? '#34D399' : '#047857'}
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  CIPHERTEXT
                </text>
                <text
                  x="334"
                  y="122"
                  textAnchor="middle"
                  fill={isDark ? '#22D3EE' : '#0369A1'}
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  CIPHERTEXT
                </text>

                {/* IndexedDB Box */}
                <rect
                  x="386"
                  y="14"
                  width="176"
                  height="128"
                  rx="14"
                  fill={isDark ? '#0E1525' : '#F8FAFC'}
                  stroke={isDark ? 'rgba(255,255,255,0.14)' : '#CBD5E1'}
                />
                <text
                  x="474"
                  y="56"
                  textAnchor="middle"
                  fill={isDark ? '#F8FAFC' : '#0F172A'}
                  fontSize="12"
                  fontWeight="600"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  IndexedDB
                </text>
                <text
                  x="474"
                  y="80"
                  textAnchor="middle"
                  fill={isDark ? '#94A3B8' : '#334155'}
                  fontSize="11"
                  fontFamily="DM Sans, sans-serif"
                >
                  Encrypted local cache
                </text>
                <text
                  x="474"
                  y="100"
                  textAnchor="middle"
                  fill={isDark ? '#94A3B8' : '#334155'}
                  fontSize="11"
                  fontFamily="DM Sans, sans-serif"
                >
                  &amp; offline sync queue
                </text>

                {/* Google Drive Box */}
                <rect
                  x="578"
                  y="14"
                  width="180"
                  height="128"
                  rx="14"
                  fill={isDark ? '#0E1525' : '#F8FAFC'}
                  stroke={isDark ? 'rgba(6,182,212,0.45)' : 'rgba(2,132,199,0.5)'}
                />
                <text
                  x="668"
                  y="56"
                  textAnchor="middle"
                  fill={isDark ? '#F8FAFC' : '#0F172A'}
                  fontSize="12"
                  fontWeight="600"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  Your Google Drive
                </text>
                <text
                  x="668"
                  y="82"
                  textAnchor="middle"
                  fill={isDark ? '#67E8F9' : '#0369A1'}
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                >
                  z-secure/vault.json
                </text>
                <text
                  x="668"
                  y="102"
                  textAnchor="middle"
                  fill={isDark ? '#94A3B8' : '#334155'}
                  fontSize="11"
                  fontFamily="DM Sans, sans-serif"
                >
                  drive.file scope only
                </text>

                {/* Firestore Box */}
                <rect
                  x="774"
                  y="14"
                  width="178"
                  height="128"
                  rx="14"
                  fill={isDark ? '#0E1525' : '#F8FAFC'}
                  stroke={isDark ? 'rgba(255,255,255,0.12)' : '#CBD5E1'}
                />
                <text
                  x="863"
                  y="52"
                  textAnchor="middle"
                  fill={isDark ? '#F8FAFC' : '#0F172A'}
                  fontSize="12"
                  fontWeight="600"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  Firestore
                </text>
                <text
                  x="863"
                  y="74"
                  textAnchor="middle"
                  fill={isDark ? '#94A3B8' : '#334155'}
                  fontSize="11"
                  fontFamily="DM Sans, sans-serif"
                >
                  Directory metadata only
                </text>
                <text
                  x="863"
                  y="98"
                  textAnchor="middle"
                  fill={isDark ? '#FCA5A5' : '#B91C1C'}
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="DM Sans, sans-serif"
                >
                  Zero banking data
                </text>
                <text
                  x="863"
                  y="116"
                  textAnchor="middle"
                  fill={isDark ? '#64748B' : '#475569'}
                  fontSize="10"
                  fontFamily="DM Sans, sans-serif"
                >
                  Zero keys · Zero PINs
                </text>
              </svg>
            </div>
          </div>
        </section>

        {/* 5. Interactive Security & Privacy FAQ Accordion */}
        <section
          id="faq"
          className="scroll-mt-16 border-t border-slate-200/80 dark:border-white/10 bg-slate-100/60 dark:bg-[#070B15]/60 transition-colors"
        >
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-24">
            <div className="space-y-2">
              <p className="text-xs font-mono text-emerald-700 dark:text-emerald-300 tracking-wide">
                Honest Security Answers
              </p>
              <h2
                className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-metallic"
                style={{ textWrap: 'balance' }}
              >
                Frequently asked questions
              </h2>
            </div>

            <div className="mt-10 divide-y divide-slate-200 dark:divide-white/10 border-y border-slate-200 dark:border-white/10">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full py-5 flex items-center justify-between gap-4 text-left"
                    >
                      <span className="font-medium text-sm sm:text-base text-slate-900 dark:text-slate-100">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 text-slate-500 dark:text-slate-400 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-emerald-600 dark:text-emerald-400' : ''
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <p className="pb-5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{item.a}</p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* 6. High-Trust Conversion Footer */}
      <footer className="relative z-10 border-t border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#050810] transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
          {/* Conversion Banner */}
          <div className="rounded-3xl border border-slate-200/90 dark:border-white/10 bg-gradient-to-br from-emerald-50/80 via-white to-sky-50/80 dark:from-[#0B1722] dark:via-[#0B111E] dark:to-[#08151A] p-8 sm:p-12 text-center space-y-5 shadow-sm dark:shadow-none">
            <h2
              className="font-display text-2xl sm:text-4xl font-bold tracking-[-0.03em] text-metallic max-w-2xl mx-auto"
              style={{ textWrap: 'balance' }}
            >
              Take total ownership of your financial credentials today
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-xl mx-auto">
              Encrypted in your browser. Synced exclusively to your personal Google Drive.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handlePrimaryAction}
                className="min-h-[48px] px-6 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-[#04100B] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <span>{heroCtaLabel}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>

          {/* Bottom Legal & Brand Row */}
          <div className="mt-12 pt-8 border-t border-slate-200 dark:border-white/[0.08] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <p className="font-display font-bold tracking-[-0.02em] text-slate-900 dark:text-white">z-secure</p>
              <p className="text-xs font-mono text-slate-500">
                z-secure.info · AES-256-GCM · PBKDF2-SHA256 · drive.file
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs text-slate-600 dark:text-slate-400">
              <Link to="/privacy" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap">
                Privacy Policy
              </Link>
              <Link to="/terms" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap">
                Terms of Service
              </Link>
              <button
                type="button"
                onClick={handlePrimaryAction}
                className="hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors whitespace-nowrap"
              >
                {navCtaLabel}
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* Existing In-Page Glass Auth Modal */}
      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
};
