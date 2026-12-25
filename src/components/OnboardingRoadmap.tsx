import React, { useEffect, useRef, useState } from 'react';
import { Cloud, KeyRound, Lock, Smartphone } from 'lucide-react';

interface RoadmapStep {
  number: string;
  title: string;
  description: string;
  detail: string;
  Icon: React.FC<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
  metallicClass: string;
  metallicGlow: string;
  glowHaloClass: string;
  metallicIconColor: string;
  metallicLabelColor: string;
}

const ONBOARDING_STEPS: readonly RoadmapStep[] = [
  {
    number: '01',
    title: 'Authenticate & Grant drive.file Access',
    description:
      'Sign in with Google or Email and tick the mandatory Google Drive permission box. Under the narrow drive.file scope, z-secure can only access the single encrypted vault file it creates—never your personal Drive files.',
    detail: 'Google OAuth · drive.file only',
    Icon: Cloud,
    metallicClass:
      'bg-gradient-to-br from-sky-200 via-cyan-500 to-sky-900 border-sky-200/60',
    metallicGlow:
      'shadow-[0_0_30px_rgba(6,182,212,0.58),0_0_12px_rgba(125,211,252,0.45),inset_0_1px_1px_rgba(255,255,255,0.75)]',
    glowHaloClass: 'bg-cyan-400/35',
    metallicIconColor: 'text-[#04121D]',
    metallicLabelColor: 'text-sky-700 dark:text-cyan-300',
  },
  {
    number: '02',
    title: 'Set Local Master PIN / Passphrase',
    description:
      'Choose a 6-digit Master PIN or a strong 12+ character passphrase. Key derivation runs locally in your browser using PBKDF2-SHA256 (600,000 iterations), and your unlock credential never leaves your device.',
    detail: 'Device-only key derivation',
    Icon: Lock,
    metallicClass:
      'bg-gradient-to-br from-emerald-200 via-emerald-500 to-teal-900 border-emerald-200/60',
    metallicGlow:
      'shadow-[0_0_30px_rgba(16,185,129,0.6),0_0_12px_rgba(167,243,208,0.45),inset_0_1px_1px_rgba(255,255,255,0.75)]',
    glowHaloClass: 'bg-emerald-400/35',
    metallicIconColor: 'text-[#03140E]',
    metallicLabelColor: 'text-emerald-700 dark:text-emerald-300',
  },
  {
    number: '03',
    title: 'Generate 256-Bit Recovery Key',
    description:
      'Before your vault is sealed, z-secure generates an independent 256-bit emergency recovery key. Save it offline so you can always recover access if you forget your Master PIN or passphrase.',
    detail: 'Independent offline backup key',
    Icon: KeyRound,
    metallicClass:
      'bg-gradient-to-br from-amber-100 via-amber-400 to-amber-800 border-amber-100/65',
    metallicGlow:
      'shadow-[0_0_30px_rgba(245,158,11,0.56),0_0_12px_rgba(254,240,138,0.45),inset_0_1px_1px_rgba(255,255,255,0.8)]',
    glowHaloClass: 'bg-amber-400/35',
    metallicIconColor: 'text-[#1C1202]',
    metallicLabelColor: 'text-amber-700 dark:text-amber-300',
  },
  {
    number: '04',
    title: 'Instant Cross-Device Encrypted Sync',
    description:
      'Store bank accounts, payment cards, passwords, and secure notes with instant search, 30-second clipboard auto-clear, and automatic idle locking across Mobile and Desktop PWA.',
    detail: 'Encrypted IndexedDB + Drive sync',
    Icon: Smartphone,
    metallicClass:
      'bg-gradient-to-br from-violet-200 via-indigo-400 to-cyan-700 border-violet-200/60',
    metallicGlow:
      'shadow-[0_0_30px_rgba(139,92,246,0.56),0_0_12px_rgba(103,232,249,0.42),inset_0_1px_1px_rgba(255,255,255,0.75)]',
    glowHaloClass: 'bg-violet-400/35',
    metallicIconColor: 'text-[#0E0720]',
    metallicLabelColor: 'text-violet-700 dark:text-violet-300',
  },
] as const;

const getPrefersReducedMotion = (): boolean => {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

export const OnboardingRoadmap: React.FC = () => {
  const [reducedMotion, setReducedMotion] = useState<boolean>(getPrefersReducedMotion);
  const [activeStep, setActiveStep] = useState<number>(() =>
    getPrefersReducedMotion() ? ONBOARDING_STEPS.length - 1 : -1,
  );

  const listRef = useRef<HTMLDivElement | null>(null);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);
  const verticalTrackRef = useRef<HTMLDivElement | null>(null);
  const verticalFillRef = useRef<HTMLDivElement | null>(null);
  const verticalDotRef = useRef<HTMLDivElement | null>(null);

  // Sync live with prefers-reduced-motion media query
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
      if (event.matches) {
        setActiveStep(ONBOARDING_STEPS.length - 1);
      }
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Scroll-linked compositor transforms (rAF-batched, zero per-pixel React re-renders)
  useEffect(() => {
    const applyTrackTransforms = (progress: number) => {
      const clamped = clamp01(progress);

      if (verticalFillRef.current) {
        verticalFillRef.current.style.transform = `scaleY(${clamped})`;
      }
      if (verticalDotRef.current && verticalTrackRef.current) {
        const trackH = verticalTrackRef.current.clientHeight;
        verticalDotRef.current.style.transform = `translate3d(-50%, ${clamped * trackH}px, 0)`;
        verticalDotRef.current.style.opacity = clamped > 0.01 ? '1' : '0';
      }
    };

    if (reducedMotion) {
      const syncReduced = () => applyTrackTransforms(1);
      syncReduced();
      window.addEventListener('resize', syncReduced, { passive: true });
      return () => window.removeEventListener('resize', syncReduced);
    }

    let rafId: number | null = null;

    const computeScrollState = () => {
      rafId = null;
      const trackEl = verticalTrackRef.current;
      if (!trackEl) return;

      const viewportHeight = window.innerHeight || 800;
      const triggerY = viewportHeight * 0.62;
      const trackRect = trackEl.getBoundingClientRect();
      const rawProgress =
        trackRect.height > 0 ? (triggerY - trackRect.top) / trackRect.height : 0;
      const progress = clamp01(rawProgress);

      applyTrackTransforms(progress);

      // Activate icons reached by the glowing scroll line; deactivate on reverse scroll
      let highestReached = -1;

      stepRefs.current.forEach((el, idx) => {
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const nodeCenterY = rect.top + 30;
        if (nodeCenterY <= triggerY) {
          highestReached = idx;
        }
      });

      setActiveStep((prev) => (prev === highestReached ? prev : highestReached));
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(computeScrollState);
    };

    // Initial pass so direct #how-it-works hash loads illuminate immediately
    scheduleUpdate();

    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && listRef.current) {
      resizeObserver = new ResizeObserver(scheduleUpdate);
      resizeObserver.observe(listRef.current);
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      resizeObserver?.disconnect();
    };
  }, [reducedMotion]);

  return (
    <section
      id="how-it-works"
      className="scroll-mt-16 border-t border-slate-200/80 dark:border-white/10 bg-slate-100/70 dark:bg-[#070B15]/70 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-24">
        <div className="max-w-2xl">
          <p className="text-xs font-mono text-emerald-700 dark:text-emerald-300 tracking-wide">
            Transparent Onboarding
          </p>
          <h2
            className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-metallic"
            style={{ textWrap: 'balance' }}
          >
            How your vault works
          </h2>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            Four clear steps from sign-in to encrypted cross-device access—so there are zero
            surprises when Google Drive asks for file permission.
          </p>
        </div>

        {/* Scroll-Linked Vertical Timeline */}
        <div ref={listRef} className="relative mt-12 max-w-4xl mx-auto">
          {/* 2px Vertical Base Track + Animated Emerald-to-Cyan Fill + Leading Glow Dot */}
          <div
            ref={verticalTrackRef}
            aria-hidden="true"
            className="pointer-events-none absolute left-[21px] sm:left-[25px] top-6 bottom-6 w-[2px] bg-slate-300/80 dark:bg-white/10 rounded-full"
          >
            <div
              ref={verticalFillRef}
              className="absolute inset-0 origin-top rounded-full bg-gradient-to-b from-emerald-500 via-emerald-500 to-cyan-500 dark:from-emerald-400 dark:via-emerald-500 dark:to-cyan-400 shadow-[0_0_14px_rgba(16,185,129,0.45)] dark:shadow-[0_0_14px_rgba(16,185,129,0.55)]"
              style={{
                transform: reducedMotion ? 'scaleY(1)' : 'scaleY(0)',
                willChange: 'transform',
              }}
            />
            <div
              ref={verticalDotRef}
              className="absolute left-1/2 top-0 w-3.5 h-3.5 -mt-[7px] rounded-full bg-gradient-to-br from-emerald-300 to-cyan-500 dark:from-emerald-200 dark:to-cyan-400 shadow-[0_0_16px_rgba(6,182,212,0.8),0_0_8px_rgba(16,185,129,0.85)] ring-2 ring-[#F1F5F9] dark:ring-[#070B15]"
              style={{
                transform: 'translate3d(-50%, 0, 0)',
                opacity: reducedMotion ? 1 : 0,
                willChange: 'transform, opacity',
              }}
            />
          </div>

          <ol className="space-y-6 sm:space-y-8">
            {ONBOARDING_STEPS.map(
              (
                {
                  number,
                  title,
                  description,
                  detail,
                  Icon,
                  metallicClass,
                  metallicGlow,
                  glowHaloClass,
                  metallicIconColor,
                  metallicLabelColor,
                },
                idx,
              ) => {
                const isReached = reducedMotion || idx <= activeStep;
                const isCurrent = isReached && activeStep === idx;

                return (
                  <li
                    key={number}
                    ref={(el) => {
                      stepRefs.current[idx] = el;
                    }}
                    data-step-index={idx}
                    className="relative grid grid-cols-[44px_1fr] sm:grid-cols-[52px_1fr] gap-4 sm:gap-7 items-start scroll-mt-24"
                  >
                    {/* Colorful Metallic Icon Timeline Node (inactive by default, glows when reached) */}
                    <div className="relative z-10 flex justify-center pt-1">
                      {/* Soft outer ambient bloom activated strictly on reach */}
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 w-11 h-11 sm:w-[52px] sm:h-[52px] rounded-2xl blur-xl transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${glowHaloClass} ${
                          isReached
                            ? isCurrent
                              ? 'opacity-100 scale-125'
                              : 'opacity-70 scale-110'
                            : 'opacity-0 scale-75'
                        }`}
                        style={{ willChange: 'transform, opacity' }}
                      />
                      <span
                        aria-hidden="true"
                        className={`relative w-11 h-11 sm:w-[52px] sm:h-[52px] rounded-2xl border flex items-center justify-center transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                          isReached
                            ? `${metallicClass} ${metallicGlow} opacity-100 scale-100`
                            : 'bg-slate-200/90 dark:bg-[#101624] border-slate-300 dark:border-white/15 opacity-100 scale-95 shadow-none'
                        } ${
                          isCurrent && !reducedMotion
                            ? 'ring-2 ring-emerald-500/45 dark:ring-white/45 ring-offset-2 ring-offset-[#F1F5F9] dark:ring-offset-[#070B15]'
                            : ''
                        }`}
                        style={{ willChange: 'transform, opacity' }}
                      >
                        <Icon
                          className={`w-5 h-5 sm:w-[22px] sm:h-[22px] transition-colors duration-300 ${
                            isReached ? metallicIconColor : 'text-slate-500'
                          }`}
                        />
                      </span>
                    </div>

                    {/* GPU-Accelerated Content Card Reveal (<= 300ms) */}
                    <article
                      className={`rounded-2xl border backdrop-blur-xl p-5 sm:p-7 transition-all duration-[260ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        isReached
                          ? 'opacity-100 translate-y-0 border-slate-200/90 dark:border-white/15 bg-white dark:bg-[#0B111E]/90 shadow-sm dark:shadow-[0_20px_50px_rgba(0,0,0,0.45)]'
                          : 'opacity-70 translate-y-2 border-slate-200/70 dark:border-white/[0.08] bg-white/75 dark:bg-[#0B111E]/55'
                      } ${
                        isCurrent
                          ? 'border-emerald-500/50 dark:border-emerald-500/45 shadow-[0_14px_38px_rgba(5,150,105,0.12)] dark:shadow-[0_20px_55px_rgba(16,185,129,0.12)]'
                          : ''
                      }`}
                      style={{ willChange: 'transform, opacity' }}
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <p
                          className={`font-mono text-xs font-medium tabular-nums ${
                            isReached ? metallicLabelColor : 'text-slate-500'
                          }`}
                        >
                          Step {number}
                        </p>
                      </div>
                      <h3 className="mt-1.5 font-display text-lg sm:text-xl font-semibold leading-snug text-slate-900 dark:text-white">
                        {title}
                      </h3>

                      <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
                        {description}
                      </p>

                      <p className="mt-5 pt-4 border-t border-slate-200/80 dark:border-white/[0.07] font-mono text-[11px] text-sky-700 dark:text-cyan-300/90">
                        {detail}
                      </p>
                    </article>
                  </li>
                );
              },
            )}
          </ol>
        </div>
      </div>
    </section>
  );
};
