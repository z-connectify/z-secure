import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowUp } from 'lucide-react';

const VISIBILITY_THRESHOLD_PX = 350;
const RING_RADIUS = 19;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const ScrollToTopButton: React.FC = () => {
  const { pathname } = useLocation();
  const [visible, setVisible] = useState(false);
  const progressCircleRef = useRef<SVGCircleElement | null>(null);

  // Lift above the mobile bottom dock inside /vault routes
  const isVaultRoute = pathname.startsWith('/vault');

  useEffect(() => {
    let rafId: number | null = null;

    const updateScroll = () => {
      rafId = null;
      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const progress = Math.min(1, Math.max(0, scrollY / maxScroll));

      if (progressCircleRef.current) {
        progressCircleRef.current.style.strokeDashoffset = String(
          RING_CIRCUMFERENCE * (1 - progress),
        );
      }

      const shouldShow = scrollY > VISIBILITY_THRESHOLD_PX;
      setVisible((prev) => (prev === shouldShow ? prev : shouldShow));
    };

    const schedule = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateScroll);
    };

    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [pathname]);

  const handleScrollToTop = () => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
  };

  return (
    <button
      type="button"
      onClick={handleScrollToTop}
      aria-label="Scroll back to top"
      title="Back to top"
      className={`fixed right-5 z-40 w-11 h-11 rounded-full inline-flex items-center justify-center border border-slate-200/90 dark:border-white/15 bg-white/85 dark:bg-[#0B111E]/85 backdrop-blur-xl text-slate-700 dark:text-slate-100 hover:text-emerald-700 dark:hover:text-emerald-300 hover:border-emerald-500/50 shadow-[0_10px_30px_rgba(15,23,42,0.12)] dark:shadow-[0_14px_38px_rgba(0,0,0,0.65)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] no-print ${
        isVaultRoute ? 'bottom-24 lg:bottom-5' : 'bottom-5'
      } ${
        visible
          ? 'opacity-100 translate-y-0 pointer-events-auto'
          : 'opacity-0 translate-y-3 pointer-events-none'
      }`}
    >
      {/* Thin Circular Scroll Progress Ring */}
      <svg
        viewBox="0 0 44 44"
        className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="z-scroll-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#06B6D4" />
          </linearGradient>
        </defs>
        <circle
          cx="22"
          cy="22"
          r={RING_RADIUS}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.12"
          strokeWidth="2"
        />
        <circle
          ref={progressCircleRef}
          cx="22"
          cy="22"
          r={RING_RADIUS}
          fill="none"
          stroke="url(#z-scroll-ring-grad)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={RING_CIRCUMFERENCE}
        />
      </svg>
      <ArrowUp className="relative w-4 h-4 shrink-0" />
    </button>
  );
};
