import React from 'react';
import { Monitor, Moon, Smartphone, Sun, Tablet } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';

const MODE_LABELS = {
  dark: 'Dark',
  light: 'Light',
  system: 'System',
} as const;

const NEXT_LABELS = {
  dark: 'Light',
  light: 'System',
  system: 'Dark',
} as const;

interface ThemeToggleButtonProps {
  className?: string;
}

export const ThemeToggleButton: React.FC<ThemeToggleButtonProps> = ({ className = '' }) => {
  const { theme, cycleTheme } = useTheme();
  const label = `Toggle color theme (current: ${MODE_LABELS[theme]}, next: ${NEXT_LABELS[theme]})`;

  return (
    <button
      type="button"
      onClick={cycleTheme}
      aria-label={label}
      title={`Theme: ${MODE_LABELS[theme]} (click for ${NEXT_LABELS[theme]})`}
      className={`relative min-h-[38px] min-w-[38px] h-10 w-10 inline-flex items-center justify-center rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/90 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:border-emerald-500/45 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-emerald-50/60 dark:hover:bg-emerald-500/10 transition-colors duration-200 shrink-0 ${className}`}
    >
      <span
        key={theme}
        className="inline-flex items-center justify-center transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] animate-[z-theme-spin_180ms_ease-out]"
        aria-hidden="true"
      >
        {theme === 'dark' ? (
          <Moon className="w-[18px] h-[18px]" />
        ) : theme === 'light' ? (
          <Sun className="w-[18px] h-[18px] text-amber-600 dark:text-amber-400" />
        ) : (
          <>
            <Smartphone className="w-[18px] h-[18px] text-cyan-600 dark:text-cyan-400 md:hidden" />
            <Tablet className="w-[18px] h-[18px] text-cyan-600 dark:text-cyan-400 hidden md:block lg:hidden" />
            <Monitor className="w-[18px] h-[18px] text-cyan-600 dark:text-cyan-400 hidden lg:block" />
          </>
        )}
      </span>
    </button>
  );
};
