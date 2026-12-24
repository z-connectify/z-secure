import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'full' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-[10px] border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161C28] text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 font-medium ${
          variant === 'full' ? 'w-full px-4 py-2.5 text-sm' : 'px-3 py-2 text-xs'
        }`}
      >
        <Download className="w-4 h-4 text-emerald-500" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-[10px] border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161C28] text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 font-medium ${
            variant === 'full' ? 'w-full px-4 py-2.5 text-sm' : 'px-3 py-2 text-xs'
          }`}
        >
          <Smartphone className="w-4 h-4 text-emerald-500" />
          Install on iOS
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-6">
              <div className="flex items-center justify-between">
                <h3 id="ios-install-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Install z-secure on iPhone or iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-300 list-decimal pl-5">
                <li>Tap the <strong>Share</strong> icon in the Safari toolbar.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>Confirm <strong>Add</strong> to launch z-secure as a standalone app.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full min-h-[44px] rounded-[10px] bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-500 transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
