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
  CreditCard,
  HardDrive,
  Landmark,
  Lock,
  Share2,
  Shield,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { AuthModal } from '../components/AuthCenterpiece';
import { CenterTimeline } from '../components/CenterTimeline';

// 100% fictional sample cards for public landing demonstration only (never real credentials)
const FICTIONAL_DEMO_CARDS = [
  {
    id: 'demo-1',
    bankCode: 'AURELIA RESERVE',
    nickname: 'Primary Household Savings',
    accountType: 'Savings · Personal',
    masked: '•••• •••• 0042',
    metaRight: 'AURL0000001',
    gradient: 'from-[#061816] via-[#0C2F28] to-[#060E12]',
    accent: 'text-emerald-300',
    glowColor: 'rgba(16, 185, 129, 0.3)',
    isCard: false,
  },
  {
    id: 'demo-2',
    bankCode: 'MERIDIAN PRIVATE',
    nickname: 'Studio Operating Account',
    accountType: 'Current · Business',
    masked: '•••• •••• 7781',
    metaRight: 'MRDN0000104',
    gradient: 'from-[#081229] via-[#132954] to-[#070B18]',
    accent: 'text-cyan-300',
    glowColor: 'rgba(6, 182, 212, 0.28)',
    isCard: false,
  },
  {
    id: 'demo-3',
    bankCode: 'VERITAS PLATINUM',
    nickname: 'Platinum Debit · RuPay',
    accountType: 'Debit · Family',
    masked: '•••• •••• •••• 3910',
    metaRight: 'EXP 08/29',
    gradient: 'from-[#1B140A] via-[#342511] to-[#110D08]',
    accent: 'text-amber-200',
    glowColor: 'rgba(245, 158, 11, 0.26)',
    isCard: true,
  },
];

const FAQ_ITEMS = [
  {
    q: 'Can the z-secure operator read my banking passwords or card numbers?',
    a: 'No. Every vault record is encrypted inside your browser with Web Crypto AES-256-GCM before it is saved locally or uploaded to your Google Drive. Firestore stores only your display name and join date.',
  },
  {
    q: 'Where is my encrypted vault stored?',
    a: 'Your encrypted vault lives inside a dedicated z-secure/ folder in your own Google Drive, accessed under the narrow drive.file scope so z-secure can only see files it creates. An encrypted copy is also cached in your browser IndexedDB for offline access.',
  },
  {
    q: 'Is a six-digit Master PIN enough to stop offline brute-force attacks?',
    a: 'Honestly, no single six-digit PIN has high entropy. We apply PBKDF2-HMAC-SHA-256 (600,000 iterations) with a random salt, which slows guessing, and we offer an optional Passphrase Mode (12+ characters) for strong protection if an encrypted Drive file is ever copied offline.',
  },
  {
    q: 'What happens if my Google Drive storage is full or my device goes offline?',
    a: 'Your edits are always encrypted and saved locally first. If Google Drive returns a quota error or network failure, z-secure keeps your pending changes intact locally, never deletes your existing cloud vault or backups, and gives you direct links to free storage, retry sync, or export an encrypted .zsecure backup.',
  },
  {
    q: 'What if I forget my Master PIN?',
    a: 'During setup, z-secure generates an independent 256-bit Recovery Key that you confirm and store safely. You can use it to unlock your vault and set a new PIN—unless you explicitly enable Paranoid Mode, which removes recovery permanently.',
  },
];

const EmvChipSvg: React.FC = () => (
  <svg
    viewBox="0 0 44 32"
    className="w-10 h-7 shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="landing-chip-gold-lux" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FEF3C7" />
        <stop offset="45%" stopColor="#D9A74A" />
        <stop offset="100%" stopColor="#8F6722" />
      </linearGradient>
    </defs>
    <rect
      x="0.75"
      y="0.75"
      width="42.5"
      height="30.5"
      rx="6"
      fill="url(#landing-chip-gold-lux)"
      stroke="#FEF9C3"
      strokeOpacity="0.5"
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

const HeroCardShowcase: React.FC = () => {
  const [activeIdx, setActiveIdx] = useState(0);
  const mouseX = useMotionValue(0.5);
  const mouseY = useMotionValue(0.5);

  const smoothX = useSpring(mouseX, { stiffness: 170, damping: 24 });
  const smoothY = useSpring(mouseY, { stiffness: 170, damping: 24 });

  const rotateX = useTransform(smoothY, [0, 1], [10, -10]);
  const rotateY = useTransform(smoothX, [0, 1], [-12, 12]);
  const sheenX = useTransform(smoothX, [0, 1], ['0%', '100%']);
  const sheenY = useTransform(smoothY, [0, 1], ['0%', '100%']);
  const sheenBackground = useMotionTemplate`radial-gradient(400px circle at ${sheenX} ${sheenY}, rgba(255,255,255,0.24), transparent 58%)`;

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
    <div className="max-w-[440px] mx-auto w-full">
      <div className="flex items-center justify-between mb-3 text-xs text-slate-400">
        <span>Interactive 3D Wallet · Fictional Sample Data Only</span>
        <span className="font-mono tabular-nums text-slate-300">
          0{activeIdx + 1} / 0{FICTIONAL_DEMO_CARDS.length}
        </span>
      </div>

      <div
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={{ perspective: 1300 }}
        className="relative h-[320px] sm:h-[355px] select-none"
      >
        <motion.div
          aria-hidden="true"
          animate={{ backgroundColor: FICTIONAL_DEMO_CARDS[activeIdx].glowColor }}
          transition={{ duration: 0.5 }}
          className="pointer-events-none absolute -inset-6 rounded-full blur-[75px] opacity-65"
        />

        <motion.div
          style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
          className="relative w-full h-full"
        >
          {FICTIONAL_DEMO_CARDS.map((card, idx) => {
            const offset =
              (idx - activeIdx + FICTIONAL_DEMO_CARDS.length) % FICTIONAL_DEMO_CARDS.length;
            const isFront = offset === 0;
            const translateY = offset * 44;
            const scale = 1 - offset * 0.045;
            const zIndex = FICTIONAL_DEMO_CARDS.length - offset;

            return (
              <motion.button
                key={card.id}
                type="button"
                onClick={() => setActiveIdx(idx)}
                aria-label={`Focus sample card ${card.nickname}`}
                animate={{
                  y: translateY,
                  scale,
                  opacity: isFront ? 1 : offset === 1 ? 0.92 : 0.76,
                }}
                whileHover={!isFront ? { y: translateY - 6 } : undefined}
                transition={{ type: 'spring', stiffness: 280, damping: 26 }}
                style={{ zIndex }}
                className="group absolute inset-x-0 top-0 w-full text-left p-[1px] rounded-[22px] bg-gradient-to-br from-white/30 via-white/10 to-white/5 shadow-[0_28px_72px_rgba(0,0,0,0.72)] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <div
                  className={`relative rounded-[21px] border border-white/10 bg-gradient-to-br ${card.gradient} p-5 sm:p-6 aspect-[1.586/1] flex flex-col justify-between text-white overflow-hidden`}
                >
                  {/* Specular top edge hairline */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent"
                  />

                  {/* Dynamic metallic foil sweep on hover */}
                  <div className="card-foil-sweep" aria-hidden="true" />

                  {/* Cursor-tracked specular shimmer on front card */}
                  {isFront && (
                    <motion.div
                      aria-hidden="true"
                      style={{ background: sheenBackground }}
                      className="pointer-events-none absolute inset-0 opacity-95"
                    />
                  )}

                  {/* Architectural micro-grid */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-[0.06] bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:18px_18px]"
                  />

                  <div className="relative flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className={`text-[11px] font-mono tracking-[0.14em] ${card.accent} truncate`}>
                        {card.bankCode}
                      </p>
                      <p className="mt-1 font-display text-base sm:text-[17px] font-semibold text-white truncate">
                        {card.nickname}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Wifi className="w-4 h-4 rotate-90 text-white/45" aria-hidden="true" />
                      <span className="w-9 h-9 rounded-xl bg-white/[0.08] backdrop-blur-md border border-white/15 inline-flex items-center justify-center">
                        {card.isCard ? (
                          <CreditCard className="w-4 h-4 text-white/90" />
                        ) : (
                          <Landmark className="w-4 h-4 text-white/90" />
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="relative flex items-center justify-between my-1">
                    <EmvChipSvg />
                    <span className="text-[10px] font-mono tracking-wider text-white/60">
                      AES-256-GCM
                    </span>
                  </div>

                  <div className="relative">
                    <p className="font-mono text-base sm:text-lg tracking-[0.2em] tabular-nums text-white/95">
                      {card.masked}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-xs text-white/65">
                      <span>{card.accountType}</span>
                      <span className="font-mono tabular-nums text-white/85">{card.metaRight}</span>
                    </div>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </motion.div>
      </div>

      {/* Card Switcher Indicators */}
      <div className="mt-3 flex items-center justify-center gap-2">
        {FICTIONAL_DEMO_CARDS.map((card, idx) => (
          <button
            key={card.id}
            type="button"
            onClick={() => setActiveIdx(idx)}
            className={`h-1.5 rounded-full transition-all ${
              idx === activeIdx
                ? 'w-7 bg-gradient-to-r from-emerald-400 to-cyan-400'
                : 'w-2 bg-white/20 hover:bg-white/40'
            }`}
            aria-label={`Select sample card ${idx + 1}`}
          />
        ))}
      </div>
    </div>
  );
};

export const LandingPage: React.FC = () => {
  const { user, isAdmin, hasVault, isUnlocked } = useVault();
  const navigate = useNavigate();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const architectureRef = useRef<HTMLElement | null>(null);

  const primaryCtaLabel = isAdmin ? 'Open Admin Panel' : user ? 'Open Vault' : 'Launch Vault';

  const handleLaunchVault = () => {
    if (isAdmin) {
      navigate('/admin');
    } else if (user) {
      navigate(isUnlocked ? '/vault' : hasVault ? '/unlock' : '/onboarding');
    } else {
      setAuthModalOpen(true);
    }
  };

  const scrollToArchitecture = () => {
    architectureRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen bg-[#050508] text-slate-100 selection:bg-emerald-500/30 selection:text-emerald-200">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="fixed top-0 inset-x-0 z-40 h-16 border-b border-white/[0.08] bg-[#050508]/75 backdrop-blur-2xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex items-center justify-between gap-8">
          <Link
            to="/"
            className="font-display text-lg font-bold tracking-[-0.03em] text-white whitespace-nowrap shrink-0"
          >
            z-secure
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400">
            <a
              href="#architecture"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Architecture
            </a>
            <a
              href="#timeline"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#google-drive"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Google Drive
            </a>
            <a
              href="#faq"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleLaunchVault}
              className="min-h-[40px] px-4 inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-emerald-400 via-emerald-500 to-cyan-500 hover:from-emerald-300 hover:to-cyan-400 text-[#04100B] text-sm font-semibold shadow-[0_8px_28px_rgba(16,185,129,0.28)] transition-all whitespace-nowrap shrink-0"
            >
              {primaryCtaLabel}
            </button>
          </div>
        </div>
      </header>

      {/* =================================================================== */}
      {/* SECTION 1 (HERO — 100vh): Deep Obsidian + Emerald & Cyan Aurora      */}
      {/* =================================================================== */}
      <section className="relative min-h-screen flex flex-col justify-between pt-28 md:pt-36 pb-8 overflow-hidden bg-[#050508]">
        {/* Section 1 Atmospheric Emerald (#10B981) & Cyan (#06B6D4) Aurora */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="absolute -top-40 -left-28 w-[620px] h-[620px] rounded-full bg-emerald-500/[0.13] blur-[150px]" />
          <div className="absolute top-16 -right-24 w-[580px] h-[580px] rounded-full bg-cyan-500/[0.12] blur-[150px]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.03),transparent_55%)]" />
        </div>

        {/* Main Hero Asymmetric Split */}
        <div className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 flex items-center py-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center w-full">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 250, damping: 28 }}
              className="lg:col-span-6 space-y-6"
            >
              <p className="text-xs font-mono tracking-wide text-emerald-300">
                Client-Side Encrypted Personal Banking Vault
              </p>

              <h1
                className="font-display font-bold text-4xl sm:text-5xl lg:text-[52px] leading-[1.12] tracking-tight text-metallic"
                style={{ textWrap: 'balance' }}
              >
                Private banking clarity, sealed in your Drive.
              </h1>

              <p className="max-w-lg text-base text-slate-300/90 leading-relaxed">
                Manage Indian bank accounts, cards, and net-banking credentials in an Apple
                Wallet-grade vault—encrypted locally with AES-256-GCM.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleLaunchVault}
                  className="min-h-[50px] px-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 via-emerald-500 to-cyan-500 hover:from-emerald-300 hover:to-cyan-400 text-[#04100B] text-sm font-semibold shadow-[0_14px_38px_rgba(16,185,129,0.32)] transition-all whitespace-nowrap"
                >
                  {primaryCtaLabel}
                  <ArrowRight className="w-4 h-4" />
                </motion.button>
                <PWAInstallButton />
              </div>

              <div className="pt-5 border-t border-white/[0.08] flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-mono text-slate-400">
                <span className="text-slate-200">AES-256-GCM</span>
                <span aria-hidden="true" className="text-white/25">•</span>
                <span>PBKDF2 600k</span>
                <span aria-hidden="true" className="text-white/25">•</span>
                <span>drive.file Scope</span>
                <span aria-hidden="true" className="text-white/25">•</span>
                <span>Offline PWA</span>
              </div>
            </motion.div>

            {/* Right Column: Interactive 3D Floating Wallet Cards */}
            <motion.div
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 230, damping: 26, delay: 0.08 }}
              className="lg:col-span-6"
            >
              <HeroCardShowcase />
            </motion.div>
          </div>
        </div>

        {/* Bottom-Center Magnetic Scroll-Down Trigger to 2nd 100vh Section */}
        <div className="relative z-10 flex justify-center px-4 pt-8">
          <motion.button
            type="button"
            onClick={scrollToArchitecture}
            whileHover={{ y: -2, scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            className="group inline-flex items-center gap-3 min-h-[46px] pl-5 pr-2.5 rounded-full bg-[#12131C]/75 backdrop-blur-2xl border border-emerald-400/25 hover:border-cyan-400/50 text-xs sm:text-sm font-medium text-slate-200 hover:text-white shadow-[0_12px_36px_rgba(16,185,129,0.16),inset_0_1px_0_rgba(255,255,255,0.14)] transition-all"
          >
            <span>Explore Security Architecture</span>
            <span className="relative w-8 h-8 rounded-full bg-gradient-to-br from-emerald-500/25 to-cyan-500/25 border border-emerald-400/40 inline-flex items-center justify-center text-emerald-300">
              <motion.span
                animate={{ y: [0, 3, 0] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                className="inline-flex"
              >
                <ChevronDown className="w-4 h-4" />
              </motion.span>
            </span>
          </motion.button>
        </div>

        {/* Subtle bottom atmospheric hairline transition */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-emerald-400/25 to-transparent"
        />
      </section>

      {/* =================================================================== */}
      {/* SECTION 2 (2ND 100vh): Midnight Indigo + Electric Royal Blue        */}
      {/* =================================================================== */}
      <section
        id="architecture"
        ref={architectureRef}
        className="relative min-h-screen scroll-mt-16 py-20 lg:py-24 flex items-center overflow-hidden bg-gradient-to-b from-[#060712] via-[#080B1A] to-[#0A0816]"
      >
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="absolute -top-24 left-1/4 w-[620px] h-[620px] rounded-full bg-blue-600/[0.14] blur-[160px]" />
          <div className="absolute bottom-0 right-1/4 w-[560px] h-[560px] rounded-full bg-indigo-500/[0.13] blur-[155px]" />
        </div>

        <div className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <p className="text-xs font-mono tracking-wide text-blue-300">
              Zero-Knowledge Cryptographic Engineering
            </p>
            <h2
              className="mt-3 font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-metallic"
              style={{ textWrap: 'balance' }}
            >
              Keys remain in volatile browser memory. Only ciphertext ever crosses the wire.
            </h2>
            <p className="mt-4 text-base text-slate-300/85 leading-relaxed max-w-2xl">
              Every encryption operation executes locally via the browser’s native Web Crypto API.
              Your Master Encryption Key is never transmitted to Firestore, Google Drive, or any
              third-party server.
            </p>
          </div>

          {/* Elevated Frosted Obsidian Glass Diagram Panel */}
          <div className="mt-10 relative rounded-3xl obsidian-glass p-4 sm:p-6 lg:p-8 overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent"
            />

            {/* Mobile & Tablet Responsive Vertical-Flow Diagram (< 1024px) */}
            <div
              className="lg:hidden space-y-3"
              role="img"
              aria-label="z-secure client-side encryption architecture diagram showing browser encryption before IndexedDB and Google Drive storage"
            >
              {/* Browser RAM Frame */}
              <div className="rounded-2xl border border-blue-500/50 bg-blue-500/[0.04] p-4 sm:p-5">
                <p className="text-center text-[11px] sm:text-xs font-semibold tracking-wide text-blue-400 font-display uppercase">
                  YOUR BROWSER (VOLATILE RAM + WEB CRYPTO)
                </p>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center">
                  <div className="rounded-xl bg-[#111526] border border-slate-700 px-4 py-3.5 text-center">
                    <p className="text-xs font-semibold text-slate-50">Master PIN / Passphrase</p>
                    <p className="mt-1 text-[11px] font-mono text-slate-400">PBKDF2 · 600k iters</p>
                  </div>

                  {/* Connector between PIN and MEK */}
                  <div aria-hidden="true" className="flex items-center justify-center">
                    <span className="h-4 w-px bg-blue-400 sm:hidden" />
                    <span className="hidden sm:block w-5 h-px bg-blue-400" />
                  </div>

                  <div className="rounded-xl bg-[#111526] border border-emerald-500/65 px-4 py-3.5 text-center">
                    <p className="text-xs font-semibold text-slate-50">256-bit Random MEK</p>
                    <p className="mt-1 text-[11px] font-mono text-emerald-300">AES-256-GCM + 96b IV</p>
                  </div>
                </div>

                <div className="mt-3.5 rounded-xl bg-[#111526] border border-slate-700 px-4 py-3.5 text-center">
                  <p className="text-xs font-semibold text-slate-50">256-bit Independent Recovery Secret</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Wraps MEK separately · Removed in Paranoid Mode
                  </p>
                </div>
              </div>

              {/* Ciphertext Boundary Connectors */}
              <div aria-hidden="true" className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-0.5">
                <div className="flex flex-col items-center">
                  <span className="h-3 border-l border-dashed border-emerald-500/80" />
                  <span className="my-1 text-[10px] font-mono tracking-wider text-emerald-400">
                    CIPHERTEXT
                  </span>
                  <span className="h-3 border-l border-dashed border-emerald-500/80" />
                </div>
                <div className="hidden sm:flex flex-col items-center">
                  <span className="h-3 border-l border-dashed border-blue-400/80" />
                  <span className="my-1 text-[10px] font-mono tracking-wider text-blue-300">
                    CIPHERTEXT
                  </span>
                  <span className="h-3 border-l border-dashed border-blue-400/80" />
                </div>
              </div>

              {/* Encrypted Storage Targets: IndexedDB & Google Drive */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                <div className="rounded-2xl bg-[#111526] border border-emerald-500/45 px-4 py-4 text-center flex flex-col justify-center">
                  <p className="text-[13px] font-semibold text-slate-50 font-display">Browser IndexedDB</p>
                  <p className="mt-1.5 text-[11px] text-slate-400 leading-relaxed">
                    Encrypted local cache &amp;
                    <br />
                    offline pending sync queue
                  </p>
                </div>

                <div className="rounded-2xl bg-[#111526] border border-blue-500/55 px-4 py-4 text-center flex flex-col justify-center">
                  <p className="text-[13px] font-semibold text-slate-50 font-display">Your Google Drive</p>
                  <p className="mt-1.5 text-[11px] font-mono text-blue-300">z-secure/vault.json</p>
                  <p className="mt-1 text-[11px] text-slate-400">backups/ (latest 3 snaps)</p>
                </div>
              </div>

              {/* Firebase Firestore Directory Box */}
              <div className="rounded-2xl bg-[#111526] border border-slate-600 px-4 py-4 text-center">
                <p className="text-[13px] font-semibold text-slate-50 font-display">Firebase Firestore</p>
                <p className="mt-1.5 text-[11px] text-slate-400">Minimal directory only:</p>
                <div className="mt-1.5 flex items-center justify-center gap-3 text-[11px] font-mono text-slate-200">
                  <span>displayName</span>
                  <span className="text-slate-600">·</span>
                  <span>joinedAt</span>
                </div>
                <div className="mx-auto my-3 h-px w-44 max-w-full bg-slate-700" />
                <p className="text-[11px] font-semibold text-red-300">Zero Banking Data</p>
                <p className="mt-1 text-[11px] text-slate-400">Zero Keys · Zero PINs</p>
                <p className="mt-0.5 text-[11px] text-slate-400">Rule-enforced RBAC</p>
              </div>
            </div>

            {/* Desktop Horizontal SVG Diagram (>= 1024px) */}
            <svg
              viewBox="0 0 980 264"
              className="hidden lg:block w-full h-auto"
              role="img"
              aria-label="z-secure client-side encryption architecture diagram showing browser encryption before IndexedDB and Google Drive storage"
            >
              {/* Browser Box */}
              <rect x="16" y="18" width="434" height="228" rx="16" fill="rgba(59,130,246,0.04)" stroke="#3B82F6" strokeOpacity="0.5" strokeWidth="1.5" />
              <text x="233" y="47" textAnchor="middle" fill="#60A5FA" fontSize="12" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
                YOUR BROWSER (VOLATILE RAM + WEB CRYPTO)
              </text>

              <rect x="36" y="66" width="184" height="72" rx="10" fill="#111526" stroke="#334155" />
              <text x="128" y="96" textAnchor="middle" fill="#F8FAFC" fontSize="12" fontWeight="600" fontFamily="DM Sans, sans-serif">Master PIN / Passphrase</text>
              <text x="128" y="116" textAnchor="middle" fill="#94A3B8" fontSize="11" fontFamily="JetBrains Mono, monospace">PBKDF2 · 600k iters</text>

              <rect x="246" y="66" width="184" height="72" rx="10" fill="#111526" stroke="#10B981" strokeOpacity="0.65" />
              <text x="338" y="96" textAnchor="middle" fill="#F8FAFC" fontSize="12" fontWeight="600" fontFamily="DM Sans, sans-serif">256-bit Random MEK</text>
              <text x="338" y="116" textAnchor="middle" fill="#6EE7B7" fontSize="11" fontFamily="JetBrains Mono, monospace">AES-256-GCM + 96b IV</text>

              <rect x="36" y="156" width="394" height="68" rx="10" fill="#111526" stroke="#334155" />
              <text x="233" y="184" textAnchor="middle" fill="#F8FAFC" fontSize="12" fontWeight="600" fontFamily="DM Sans, sans-serif">256-bit Independent Recovery Secret</text>
              <text x="233" y="204" textAnchor="middle" fill="#94A3B8" fontSize="11" fontFamily="DM Sans, sans-serif">Wraps MEK separately · Removed in Paranoid Mode</text>

              <line x1="220" y1="102" x2="246" y2="102" stroke="#60A5FA" strokeWidth="1.5" />

              {/* Arrows crossing ciphertext boundary */}
              <line x1="450" y1="84" x2="536" y2="84" stroke="#10B981" strokeWidth="1.5" strokeDasharray="5 4" />
              <line x1="450" y1="196" x2="536" y2="196" stroke="#60A5FA" strokeWidth="1.5" strokeDasharray="5 4" />
              <text x="493" y="72" textAnchor="middle" fill="#34D399" fontSize="10" fontFamily="JetBrains Mono, monospace">CIPHERTEXT</text>
              <text x="493" y="184" textAnchor="middle" fill="#93C5FD" fontSize="10" fontFamily="JetBrains Mono, monospace">CIPHERTEXT</text>

              {/* IndexedDB Box */}
              <rect x="536" y="34" width="202" height="98" rx="14" fill="#111526" stroke="#10B981" strokeOpacity="0.45" />
              <text x="637" y="65" textAnchor="middle" fill="#F8FAFC" fontSize="13" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">Browser IndexedDB</text>
              <text x="637" y="87" textAnchor="middle" fill="#94A3B8" fontSize="11" fontFamily="DM Sans, sans-serif">Encrypted local cache &amp;</text>
              <text x="637" y="106" textAnchor="middle" fill="#94A3B8" fontSize="11" fontFamily="DM Sans, sans-serif">offline pending sync queue</text>

              {/* Google Drive Box */}
              <rect x="536" y="148" width="202" height="98" rx="14" fill="#111526" stroke="#3B82F6" strokeOpacity="0.55" />
              <text x="637" y="179" textAnchor="middle" fill="#F8FAFC" fontSize="13" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">Your Google Drive</text>
              <text x="637" y="201" textAnchor="middle" fill="#93C5FD" fontSize="11" fontFamily="JetBrains Mono, monospace">z-secure/vault.json</text>
              <text x="637" y="221" textAnchor="middle" fill="#94A3B8" fontSize="11" fontFamily="DM Sans, sans-serif">backups/ (latest 3 snaps)</text>

              {/* Firestore Box */}
              <rect x="764" y="34" width="200" height="212" rx="14" fill="#111526" stroke="#475569" />
              <text x="864" y="64" textAnchor="middle" fill="#F8FAFC" fontSize="13" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">Firebase Firestore</text>
              <text x="864" y="88" textAnchor="middle" fill="#94A3B8" fontSize="11" fontFamily="DM Sans, sans-serif">Minimal directory only:</text>
              <text x="864" y="111" textAnchor="middle" fill="#E2E8F0" fontSize="11" fontFamily="JetBrains Mono, monospace">displayName</text>
              <text x="864" y="129" textAnchor="middle" fill="#E2E8F0" fontSize="11" fontFamily="JetBrains Mono, monospace">joinedAt</text>
              <line x1="784" y1="152" x2="944" y2="152" stroke="#334155" />
              <text x="864" y="176" textAnchor="middle" fill="#FCA5A5" fontSize="11" fontWeight="600" fontFamily="DM Sans, sans-serif">Zero Banking Data</text>
              <text x="864" y="196" textAnchor="middle" fill="#94A3B8" fontSize="11" fontFamily="DM Sans, sans-serif">Zero Keys · Zero PINs</text>
              <text x="864" y="214" textAnchor="middle" fill="#94A3B8" fontSize="11" fontFamily="DM Sans, sans-serif">Rule-enforced RBAC</text>
            </svg>
          </div>

          {/* Three Cryptographic Guarantee Highlights */}
          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-2xl obsidian-glass p-5">
              <p className="text-xs font-mono text-blue-300">RAM-Only Unwrapped Keys</p>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                Unwrapped AES-256 keys and Google Drive OAuth tokens live exclusively in volatile
                JavaScript memory and clear automatically on lock or inactivity.
              </p>
            </div>
            <div className="rounded-2xl obsidian-glass p-5">
              <p className="text-xs font-mono text-indigo-300">Envelope Tamper Detection</p>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                A keyed HMAC signs revision counters, salts, and ciphertext headers so rollback or
                silent cloud tampering fails verification immediately.
              </p>
            </div>
            <div className="rounded-2xl obsidian-glass p-5">
              <p className="text-xs font-mono text-emerald-300">Zero Server-Side Custody</p>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                Firestore stores only your display name and join date. Neither Firebase nor the
                z-secure operator ever receives your encrypted banking file.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 3 (TIMELINE): Deep Violet + Champagne Gold Luxury Banking    */}
      {/* =================================================================== */}
      <section
        id="timeline"
        className="relative scroll-mt-16 py-24 lg:py-32 overflow-hidden bg-gradient-to-b from-[#0A0816] via-[#0E091A] to-[#061215]"
      >
        {/* Violet (#8B5CF6) + Champagne Gold (#F59E0B) shifting to Teal (#14B8A6) */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="absolute top-12 -left-24 w-[580px] h-[580px] rounded-full bg-violet-600/[0.14] blur-[160px]" />
          <div className="absolute top-1/2 -right-24 w-[540px] h-[540px] rounded-full bg-amber-500/[0.11] blur-[155px]" />
          <div className="absolute bottom-0 left-1/3 w-[560px] h-[560px] rounded-full bg-teal-500/[0.11] blur-[160px]" />
        </div>

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-left lg:text-center max-w-2xl lg:mx-auto mb-16">
            <p className="text-xs font-mono tracking-wide text-violet-300">
              End-to-End Vault Lifecycle
            </p>
            <h2
              className="mt-3 font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-metallic"
              style={{ textWrap: 'balance' }}
            >
              Five cryptographic and design pillars working in quiet harmony.
            </h2>
            <p className="mt-4 text-sm sm:text-base text-slate-300/80 leading-relaxed">
              Follow how every banking record moves from local AES-256 encryption to your Apple
              Wallet stack and personal Google Drive snapshots.
            </p>
          </div>

          <CenterTimeline />
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 4 (DRIVE & SPEED): Deep Teal + Mint Glow Sovereignty         */}
      {/* =================================================================== */}
      <section
        id="google-drive"
        className="relative scroll-mt-16 py-24 overflow-hidden bg-gradient-to-b from-[#061215] via-[#061518] to-[#08090F] border-t border-white/[0.06]"
      >
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="absolute top-10 right-1/4 w-[560px] h-[560px] rounded-full bg-teal-500/[0.14] blur-[160px]" />
          <div className="absolute bottom-0 left-1/4 w-[520px] h-[520px] rounded-full bg-emerald-400/[0.1] blur-[150px]" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5">
              <div className="w-11 h-11 rounded-xl bg-teal-500/15 border border-teal-400/30 flex items-center justify-center text-teal-300">
                <Cloud className="w-5 h-5" />
              </div>
              <p className="mt-4 text-xs font-mono tracking-wide text-teal-300">
                Cloud Sovereignty &amp; Offline Speed
              </p>
              <h2
                className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-metallic"
                style={{ textWrap: 'balance' }}
              >
                Your own Google Drive, narrow permissions, zero blind overwrites.
              </h2>
              <p className="mt-4 text-sm sm:text-base leading-relaxed text-slate-300/85">
                z-secure requests strictly the{' '}
                <span className="font-mono text-xs text-teal-300">drive.file</span> scope. It cannot
                see or touch your personal photos, Docs, or spreadsheets outside its own{' '}
                <span className="font-mono text-xs text-teal-300">z-secure/</span> folder.
              </p>

              <div className="mt-7">
                <button
                  type="button"
                  onClick={handleLaunchVault}
                  className="min-h-[46px] px-5 inline-flex items-center gap-2 rounded-xl bg-teal-400/15 hover:bg-teal-400/25 border border-teal-400/35 text-teal-200 text-sm font-semibold transition-colors"
                >
                  {primaryCtaLabel} with Gmail
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="rounded-2xl obsidian-glass p-6 hover:border-teal-400/35 transition-colors">
                <HardDrive className="w-5 h-5 text-teal-300" />
                <h3 className="mt-4 font-display font-semibold text-base text-white">
                  Automatic 3-Snapshot Rotation
                </h3>
                <p className="mt-2 text-sm text-slate-300/80 leading-relaxed">
                  Before updating{' '}
                  <span className="font-mono text-xs text-teal-200">vault.json</span>, z-secure
                  archives the prior encrypted revision inside{' '}
                  <span className="font-mono text-xs text-teal-200">backups/</span> and retains the
                  latest 3 snapshots.
                </p>
              </div>

              <div className="rounded-2xl obsidian-glass p-6 hover:border-emerald-400/35 transition-colors">
                <Share2 className="w-5 h-5 text-emerald-300" />
                <h3 className="mt-4 font-display font-semibold text-base text-white">
                  Leak-Proof Safe Share
                </h3>
                <p className="mt-2 text-sm text-slate-300/80 leading-relaxed">
                  Share account number, IFSC, and branch details cleanly in one tap while strictly
                  excluding passwords, transaction credentials, CVVs, and ATM PINs.
                </p>
              </div>

              <div className="rounded-2xl obsidian-glass p-6 hover:border-cyan-400/35 transition-colors">
                <Lock className="w-5 h-5 text-cyan-300" />
                <h3 className="mt-4 font-display font-semibold text-base text-white">
                  Multi-Account Gmail Clarity
                </h3>
                <p className="mt-2 text-sm text-slate-300/80 leading-relaxed">
                  Pick between personal and Workspace Gmail accounts using Google’s account chooser,
                  with clear visibility into which Drive owns your vault.
                </p>
              </div>

              <div className="rounded-2xl obsidian-glass p-6 hover:border-emerald-400/35 transition-colors">
                <ShieldCheck className="w-5 h-5 text-emerald-300" />
                <h3 className="mt-4 font-display font-semibold text-base text-white">
                  Safe Quota-Full &amp; Offline Recovery
                </h3>
                <p className="mt-2 text-sm text-slate-300/80 leading-relaxed">
                  If Drive fills up or your device drops offline, encrypted edits remain safe in
                  IndexedDB and remote backups are never deleted while you recover.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 5 (TRUST, FAQ & FOOTER): Slate Obsidian + Warm Silver        */}
      {/* =================================================================== */}
      <section
        id="faq"
        className="relative scroll-mt-16 py-24 bg-[#08090F] border-t border-white/[0.08]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Honest Trust & Limitation Comparison */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl obsidian-glass p-6 sm:p-7">
              <div className="flex items-center gap-2.5 text-emerald-400">
                <ShieldCheck className="w-5 h-5" />
                <h3 className="font-display font-semibold text-base text-white">
                  What z-secure Verifiably Does
                </h3>
              </div>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-300/90 leading-relaxed">
                <li>Encrypts banking &amp; card records with Web Crypto AES-256-GCM before storage.</li>
                <li>Keeps OAuth access tokens and unwrapped encryption keys strictly in RAM.</li>
                <li>Excludes CVV and ATM PIN fields by default unless explicitly opted in.</li>
                <li>Separates local-only saves from API-confirmed Google Drive syncs honestly.</li>
              </ul>
            </div>

            <div className="rounded-2xl obsidian-glass p-6 sm:p-7">
              <div className="flex items-center gap-2.5 text-amber-300">
                <Shield className="w-5 h-5" />
                <h3 className="font-display font-semibold text-base text-white">
                  Honest Security Boundaries
                </h3>
              </div>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-300/90 leading-relaxed">
                <li>A 6-digit PIN has lower entropy against offline cracking; switch to Passphrase Mode for maximum offline defense.</li>
                <li>No browser app can defeat a compromised OS, keylogger, or malicious browser extension.</li>
                <li>Clipboard auto-clearing is best-effort; OS clipboard history tools may retain copies.</li>
                <li>z-secure is a personal encrypted vault, not a PCI DSS-certified payment processor.</li>
              </ul>
            </div>
          </div>

          {/* FAQ Accordion */}
          <div className="mt-20 max-w-3xl mx-auto">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-metallic">
              Frequently asked questions
            </h2>
            <div className="mt-8 divide-y divide-white/[0.08] border-y border-white/[0.08]">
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
                      <span className="font-medium text-sm sm:text-base text-slate-100">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 text-slate-400 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-emerald-400' : ''
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <p className="pb-5 text-sm leading-relaxed text-slate-400">{item.a}</p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Luxury Footer */}
      <footer className="border-t border-white/[0.08] bg-[#050508]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <p className="font-display font-bold tracking-[-0.02em] text-white">z-secure</p>
            <p className="mt-1 text-xs text-slate-500">
              z-secure.info · Client-side encrypted personal banking credential vault
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-400">
            <Link to="/privacy" className="hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-white transition-colors">
              Terms of Service
            </Link>
            <button
              type="button"
              onClick={handleLaunchVault}
              className="hover:text-emerald-300 transition-colors"
            >
              {primaryCtaLabel}
            </button>
          </div>
        </div>
      </footer>

      {/* In-Page Obsidian Glass Auth Modal with Rotating Conic-Gradient Rim */}
      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
};
