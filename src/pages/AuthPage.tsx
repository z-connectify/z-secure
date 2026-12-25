import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { AuthCenterpiece } from '../components/AuthCenterpiece';
import { ThemeToggleButton } from '../components/ThemeToggleButton';

export const AuthPage: React.FC = () => {
  return (
    <div className="min-h-screen relative overflow-hidden bg-[#F8FAFC] dark:bg-[#050810] text-slate-900 dark:text-slate-100 flex flex-col selection:bg-emerald-500/25 dark:selection:bg-emerald-500/30 selection:text-emerald-900 dark:selection:text-emerald-200 transition-colors duration-200">
      {/* Ambient Emerald & Cyan/Royal Aurora */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-44 -left-32 w-[560px] h-[560px] rounded-full bg-emerald-400/[0.14] dark:bg-emerald-500/[0.12] blur-[140px]" />
        <div className="absolute top-1/3 -right-32 w-[540px] h-[540px] rounded-full bg-sky-400/[0.12] dark:bg-cyan-500/[0.1] blur-[145px]" />
        <div className="absolute -bottom-44 left-1/3 w-[520px] h-[520px] rounded-full bg-blue-400/[0.1] dark:bg-blue-600/[0.1] blur-[150px]" />
      </div>

      <header className="relative z-10 px-4 sm:px-6 h-16 flex items-center justify-between max-w-5xl w-full mx-auto">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to z-secure
        </Link>
        <div className="flex items-center gap-3">
          <Link
            to="/privacy"
            className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
          >
            Privacy Policy
          </Link>
          <ThemeToggleButton />
        </div>
      </header>

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-8 sm:py-12">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 280, damping: 28 }}
          className="w-full max-w-[448px]"
        >
          <AuthCenterpiece mode="page" />
          <p className="mt-5 text-center text-[11px] text-slate-600 dark:text-slate-500">
            Encrypted locally in your browser before leaving your device. Requests narrow{' '}
            <span className="font-mono text-slate-800 dark:text-slate-400">drive.file</span> permission only.
          </p>
        </motion.div>
      </main>
    </div>
  );
};
