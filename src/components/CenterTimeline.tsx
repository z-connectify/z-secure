import React, { useRef } from 'react';
import { motion, useInView, useScroll, useSpring } from 'framer-motion';
import { CreditCard, HardDrive, KeyRound, Lock, Share2, type LucideIcon } from 'lucide-react';

interface TimelineMilestone {
  index: string;
  title: string;
  headline: string;
  description: string;
  proofLine: string;
  themeLabel: string;
  hex: string;
  haloRgba: string;
  borderActive: string;
  topSheen: string;
  textAccent: string;
  iconBg: string;
  Icon: LucideIcon;
}

const TIMELINE_MILESTONES: TimelineMilestone[] = [
  {
    index: '01',
    title: '01 • Client-Side AES-256 Encryption',
    headline: 'Every credential seals inside your browser before touching disk or cloud.',
    description:
      'A freshly generated 256-bit Master Encryption Key encrypts your entire banking vault with Web Crypto AES-256-GCM and a unique 96-bit nonce on every commit. Plaintext passwords, account numbers, and card details never leave browser memory.',
    proofLine: 'AES-256-GCM · Unique 96-bit IV per save · Keyed HMAC envelope verification',
    themeLabel: 'Active Vault Protection',
    hex: '#10B981',
    haloRgba: 'rgba(16, 185, 129, 0.34)',
    borderActive: 'rgba(16, 185, 129, 0.48)',
    topSheen: 'from-transparent via-emerald-400/70 to-transparent',
    textAccent: 'text-emerald-300',
    iconBg: 'from-emerald-500/25 to-emerald-600/10',
    Icon: Lock,
  },
  {
    index: '02',
    title: '02 • PBKDF2 Key-Wrapping & Recovery',
    headline: 'Separate key wrapping lets you upgrade secrets or recover without losing custody.',
    description:
      'Your Master PIN or stronger 12+ character Passphrase derives a key-encryption key through 600,000 PBKDF2-HMAC-SHA-256 iterations. An independent 256-bit HKDF Recovery Key wraps your MEK separately—or remove it permanently in Paranoid Mode.',
    proofLine: 'PBKDF2 600,000 iterations · 256-bit Recovery Secret · Full MEK rotation',
    themeLabel: 'Cryptographic Engineering',
    hex: '#3B82F6',
    haloRgba: 'rgba(59, 130, 246, 0.36)',
    borderActive: 'rgba(59, 130, 246, 0.5)',
    topSheen: 'from-transparent via-blue-400/75 to-transparent',
    textAccent: 'text-blue-300',
    iconBg: 'from-blue-500/25 to-indigo-600/10',
    Icon: KeyRound,
  },
  {
    index: '03',
    title: '03 • Multi-Bank Apple Wallet Stack',
    headline: 'Private-banking visual clarity across every Indian bank account and card.',
    description:
      'Browse Personal, Family, and Business accounts inside an interactive Apple Wallet card stack with realistic bank-themed metallic finishes, masked previews by default, instant privacy-safe search, and automated card expiry alerts.',
    proofLine: 'Masked previews by default · 20s auto-remask · Card expiry reminders',
    themeLabel: 'Luxury Private Banking',
    hex: '#8B5CF6',
    haloRgba: 'rgba(139, 92, 246, 0.36)',
    borderActive: 'rgba(139, 92, 246, 0.52)',
    topSheen: 'from-transparent via-violet-400/75 to-transparent',
    textAccent: 'text-violet-300',
    iconBg: 'from-violet-500/25 to-amber-500/15',
    Icon: CreditCard,
  },
  {
    index: '04',
    title: '04 • Your Own Google Drive Vault & 3 Snapshots',
    headline: 'Sovereign cloud sync stored exclusively in your personal Google Drive.',
    description:
      'Using Google’s narrow drive.file permission, z-secure creates a dedicated z-secure/ folder it can solely access. Before writing a new revision, it archives your previous encrypted vault into backups/ with automatic 3-snapshot rotation and record-level merge.',
    proofLine: 'drive.file scope only · 3-backup rotation · Interactive conflict merge',
    themeLabel: 'Cloud Sovereignty',
    hex: '#F59E0B',
    haloRgba: 'rgba(245, 158, 11, 0.34)',
    borderActive: 'rgba(245, 158, 11, 0.5)',
    topSheen: 'from-transparent via-amber-400/75 to-transparent',
    textAccent: 'text-amber-300',
    iconBg: 'from-amber-500/25 to-orange-500/10',
    Icon: HardDrive,
  },
  {
    index: '05',
    title: '05 • Offline IndexedDB Speed & Safe Share',
    headline: 'Instant offline access paired with leak-proof account detail sharing.',
    description:
      'Encrypted edits commit locally to IndexedDB in milliseconds so your vault works on flights or spotty mobile networks. Need to send bank details for a transfer? Safe Share strips passwords, CIFs, CVVs, and PINs automatically before copying.',
    proofLine: 'Local-first IndexedDB PWA · Sanitized Safe Share · Verified .zsecure exports',
    themeLabel: 'Speed & Safe Sharing',
    hex: '#06B6D4',
    haloRgba: 'rgba(6, 182, 212, 0.36)',
    borderActive: 'rgba(6, 182, 212, 0.52)',
    topSheen: 'from-transparent via-cyan-400/75 to-transparent',
    textAccent: 'text-cyan-300',
    iconBg: 'from-cyan-500/25 to-teal-500/10',
    Icon: Share2,
  },
];

const TimelineRow: React.FC<{
  milestone: TimelineMilestone;
  index: number;
}> = ({ milestone, index }) => {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const isInView = useInView(rowRef, { amount: 0.42, margin: '-70px 0px -70px 0px' });
  const isLeftOnDesktop = index % 2 === 0;
  const Icon = milestone.Icon;

  return (
    <div
      ref={rowRef}
      className="relative grid grid-cols-1 lg:grid-cols-2 items-center gap-6 lg:gap-16 pl-16 lg:pl-0"
    >
      {/* Precision Diamond Colorful Glowing Notch centered on the spine */}
      <div className="absolute left-6 lg:left-1/2 top-8 lg:top-1/2 -translate-x-1/2 lg:-translate-y-1/2 z-20">
        {/* Radial ambient halo behind diamond */}
        <motion.div
          aria-hidden="true"
          animate={{
            opacity: isInView ? 0.95 : 0.28,
            scale: isInView ? 1.25 : 0.9,
          }}
          transition={{ type: 'spring', stiffness: 240, damping: 24 }}
          style={{
            background: `radial-gradient(circle, ${milestone.haloRgba} 0%, transparent 70%)`,
          }}
          className="pointer-events-none absolute -inset-5 rounded-full blur-md"
        />

        {/* Rotated Precision Diamond Shell */}
        <motion.div
          animate={{
            scale: isInView ? 1.08 : 0.96,
            borderColor: isInView ? milestone.hex : 'rgba(255, 255, 255, 0.16)',
            boxShadow: isInView
              ? `0 0 24px ${milestone.haloRgba}, inset 0 0 12px ${milestone.haloRgba}`
              : '0 6px 20px rgba(0, 0, 0, 0.5)',
          }}
          transition={{ type: 'spring', stiffness: 280, damping: 24 }}
          className="relative w-11 h-11 rounded-[11px] rotate-45 border bg-[#0A0B12] flex items-center justify-center"
        >
          {/* Inner faceted accent glaze */}
          <div
            className={`absolute inset-1 rounded-[7px] bg-gradient-to-br ${milestone.iconBg} transition-opacity duration-300 ${
              isInView ? 'opacity-100' : 'opacity-45'
            }`}
          />
          <Icon
            style={{ color: isInView ? milestone.hex : '#94A3B8' }}
            className="relative z-10 w-4 h-4 -rotate-45 transition-colors duration-300"
          />
        </motion.div>
      </div>

      {/* Alternating Feature Card Column */}
      <div
        className={`${
          isLeftOnDesktop ? 'lg:col-start-1 lg:pr-8' : 'lg:col-start-2 lg:pl-8'
        }`}
      >
        <motion.article
          initial={{ opacity: 0.45, y: 18 }}
          animate={{
            opacity: isInView ? 1 : 0.62,
            y: isInView ? 0 : 8,
            borderColor: isInView ? milestone.borderActive : 'rgba(255, 255, 255, 0.09)',
          }}
          transition={{ type: 'spring', stiffness: 250, damping: 26 }}
          className="relative rounded-2xl bg-[#12131C]/65 backdrop-blur-2xl border p-6 sm:p-7 overflow-hidden shadow-[0_22px_60px_rgba(0,0,0,0.52)]"
        >
          {/* Active Top-Edge Specular Highlight */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r ${milestone.topSheen} transition-opacity duration-500 ${
              isInView ? 'opacity-100' : 'opacity-25'
            }`}
          />

          {/* Subtle Inner Corner Aura when Active */}
          <div
            aria-hidden="true"
            style={{
              background: `radial-gradient(360px circle at ${
                isLeftOnDesktop ? '100% 0%' : '0% 0%'
              }, ${milestone.haloRgba}, transparent 65%)`,
            }}
            className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
              isInView ? 'opacity-30' : 'opacity-0'
            }`}
          />

          <div className="relative z-10">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className={`font-mono font-semibold tracking-tight ${milestone.textAccent}`}>
                {milestone.title}
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                {milestone.themeLabel}
              </span>
            </div>

            <h3 className="mt-3.5 font-display text-lg sm:text-xl font-bold tracking-[-0.025em] text-white leading-snug">
              {milestone.headline}
            </h3>

            <p className="mt-3 text-sm leading-relaxed text-slate-300/90">
              {milestone.description}
            </p>

            <div className="mt-5 pt-4 border-t border-white/[0.08] text-[11px] font-mono text-slate-400">
              {milestone.proofLine}
            </div>
          </div>
        </motion.article>
      </div>

      {/* Subtle Desktop Counterbalance Descriptor on Opposite Side */}
      <div
        className={`hidden lg:flex flex-col justify-center ${
          isLeftOnDesktop
            ? 'lg:col-start-2 lg:row-start-1 lg:pl-10 text-left'
            : 'lg:col-start-1 lg:row-start-1 lg:pr-10 text-right'
        }`}
      >
        <motion.div
          animate={{ opacity: isInView ? 1 : 0.25 }}
          transition={{ duration: 0.35 }}
        >
          <span
            style={{ color: milestone.hex }}
            className="font-mono text-xs tracking-wider font-semibold"
          >
            Stage {milestone.index}
          </span>
          <p className="mt-1.5 font-display text-2xl font-bold tracking-[-0.03em] text-white/90">
            {milestone.themeLabel}
          </p>
        </motion.div>
      </div>
    </div>
  );
};

export const CenterTimeline: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start 72%', 'end 68%'],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 26,
    restDelta: 0.001,
  });

  return (
    <div ref={containerRef} className="relative py-6">
      {/* Vertical 2px Track (Centered on desktop, Left-aligned on mobile) */}
      <div
        aria-hidden="true"
        className="absolute left-6 lg:left-1/2 top-0 bottom-0 w-[2px] -translate-x-1/2 bg-white/10 rounded-full"
      />

      {/* Scroll-Linked Multi-Color Luminous Progress Beam */}
      <motion.div
        aria-hidden="true"
        style={{ scaleY: smoothProgress }}
        className="origin-top absolute left-6 lg:left-1/2 top-0 bottom-0 w-[2px] -translate-x-1/2 rounded-full bg-gradient-to-b from-emerald-400 via-blue-500 via-violet-500 via-amber-400 to-cyan-400 shadow-[0_0_18px_rgba(16,185,129,0.55)]"
      />

      <div className="space-y-12 lg:space-y-20">
        {TIMELINE_MILESTONES.map((milestone, idx) => (
          <TimelineRow key={milestone.index} milestone={milestone} index={idx} />
        ))}
      </div>
    </div>
  );
};
