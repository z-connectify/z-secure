import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Delete, Eye, EyeOff } from 'lucide-react';

interface PinKeypadProps {
  value: string;
  onChange: (next: string) => void;
  onComplete?: (pin: string) => void;
  disabled?: boolean;
  label?: string;
}

export const PinKeypad: React.FC<PinKeypadProps> = ({
  value,
  onChange,
  onComplete,
  disabled = false,
  label = 'Enter 6-digit Master PIN',
}) => {
  const [showDigits, setShowDigits] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (disabled) return;
      // Avoid hijacking keyboard when focused in another text input
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (/^\d$/.test(e.key) && value.length < 6) {
        const next = value + e.key;
        onChange(next);
        if (next.length === 6 && onComplete) onComplete(next);
      } else if (e.key === 'Backspace' && value.length > 0) {
        onChange(value.slice(0, -1));
      } else if (e.key === 'Enter' && value.length === 6 && onComplete) {
        onComplete(value);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disabled, onChange, onComplete, value]);

  const handleDigit = (digit: string) => {
    if (disabled || value.length >= 6) return;
    const next = value + digit;
    onChange(next);
    if (next.length === 6 && onComplete) onComplete(next);
  };

  const handleBackspace = () => {
    if (disabled || value.length === 0) return;
    onChange(value.slice(0, -1));
  };

  const handleClear = () => {
    if (disabled) return;
    onChange('');
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="w-full max-w-[260px] sm:max-w-[280px] mx-auto select-none" aria-label={label}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate pr-2">
          {label}
        </span>
        <button
          type="button"
          onClick={() => setShowDigits((s) => !s)}
          className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          {showDigits ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          {showDigits ? 'Hide' : 'Show'}
        </button>
      </div>

      {/* 6-slot glowing PIN indicators centered and aligned with keypad */}
      <div
        className="flex items-center justify-center gap-1.5 sm:gap-2 mb-3 sm:mb-4"
        role="status"
        aria-label={`${value.length} of 6 digits entered`}
      >
        {[0, 1, 2, 3, 4, 5].map((idx) => {
          const filled = idx < value.length;
          const isCurrent = idx === value.length && !disabled;
          return (
            <motion.div
              key={idx}
              animate={filled ? { scale: [0.92, 1.06, 1] } : { scale: 1 }}
              transition={{ type: 'spring', stiffness: 450, damping: 22 }}
              className={`w-9 h-10 sm:w-10 sm:h-11 rounded-xl border flex items-center justify-center font-mono text-base sm:text-lg font-semibold tabular-nums transition-all ${
                filled
                  ? 'border-emerald-500/70 bg-emerald-500/12 text-slate-900 dark:text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.22)]'
                  : isCurrent
                    ? 'border-slate-400 dark:border-white/25 bg-white dark:bg-[#171C29]'
                    : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#131722] text-slate-400'
              }`}
            >
              {filled ? (
                showDigits ? (
                  value[idx]
                ) : (
                  <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-emerald-500 dark:bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.65)]" />
                )
              ) : (
                ''
              )}
            </motion.div>
          );
        })}
      </div>

      {/* Tactile 3x4 metallic/frosted numeric keypad */}
      <div className="grid grid-cols-3 gap-2">
        {keys.map((digit) => (
          <motion.button
            key={digit}
            type="button"
            disabled={disabled}
            whileHover={!disabled ? { y: -1 } : undefined}
            whileTap={!disabled ? { scale: 0.93 } : undefined}
            transition={{ type: 'spring', stiffness: 500, damping: 28 }}
            onClick={() => handleDigit(digit)}
            className="h-10 sm:h-11 rounded-xl border border-slate-200/90 dark:border-white/[0.11] bg-gradient-to-b from-white to-slate-50 dark:from-[#1A2030] dark:to-[#131722] text-sm sm:text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 shadow-[0_3px_10px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.08)] hover:border-emerald-500/40 dark:hover:border-emerald-400/35 transition-colors disabled:opacity-40"
          >
            {digit}
          </motion.button>
        ))}

        <motion.button
          type="button"
          disabled={disabled || value.length === 0}
          whileTap={!(disabled || value.length === 0) ? { scale: 0.94 } : undefined}
          onClick={handleClear}
          className="h-10 sm:h-11 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-100/80 dark:bg-[#0F121B] text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.07] transition-colors disabled:opacity-35"
        >
          Clear
        </motion.button>

        <motion.button
          type="button"
          disabled={disabled}
          whileHover={!disabled ? { y: -1 } : undefined}
          whileTap={!disabled ? { scale: 0.93 } : undefined}
          transition={{ type: 'spring', stiffness: 500, damping: 28 }}
          onClick={() => handleDigit('0')}
          className="h-10 sm:h-11 rounded-xl border border-slate-200/90 dark:border-white/[0.11] bg-gradient-to-b from-white to-slate-50 dark:from-[#1A2030] dark:to-[#131722] text-sm sm:text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 shadow-[0_3px_10px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.08)] hover:border-emerald-500/40 dark:hover:border-emerald-400/35 transition-colors disabled:opacity-40"
        >
          0
        </motion.button>

        <motion.button
          type="button"
          disabled={disabled || value.length === 0}
          whileTap={!(disabled || value.length === 0) ? { scale: 0.94 } : undefined}
          onClick={handleBackspace}
          aria-label="Delete last digit"
          className="h-10 sm:h-11 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-100/80 dark:bg-[#0F121B] inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.07] transition-colors disabled:opacity-35"
        >
          <Delete className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
        </motion.button>
      </div>
    </div>
  );
};
