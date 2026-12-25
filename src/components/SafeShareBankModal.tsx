import React, { useEffect, useState } from 'react';
import { Check, Copy, MessageCircle, Share2, ShieldCheck, X } from 'lucide-react';
import {
  buildSafeShareSummary,
  DEFAULT_SAFE_SHARE_SELECTION,
  type SafeShareFieldSelection,
} from '../services/backupService';
import type { BankAccountRecord } from '../types/vault';

interface SafeShareBankModalProps {
  account: BankAccountRecord | null;
  onClose: () => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'warning' | 'danger') => void;
}

const SHARE_FIELD_OPTIONS: Array<{
  key: keyof SafeShareFieldSelection;
  label: string;
}> = [
  { key: 'accountHolderName', label: 'Account Holder Name' },
  { key: 'bankName', label: 'Bank Name' },
  { key: 'accountNumber', label: 'Account Number' },
  { key: 'ifscCode', label: 'IFSC / Routing / SWIFT' },
  { key: 'branchName', label: 'Branch Name' },
  { key: 'accountType', label: 'Account Type' },
  { key: 'internetBankingUrl', label: 'Official Portal URL' },
];

export const SafeShareBankModal: React.FC<SafeShareBankModalProps> = ({
  account,
  onClose,
  onNotify,
}) => {
  if (!account) return null;
  return (
    <SafeShareBankModalInner
      key={account.id}
      account={account}
      onClose={onClose}
      onNotify={onNotify}
    />
  );
};

const SafeShareBankModalInner: React.FC<{
  account: BankAccountRecord;
  onClose: () => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'warning' | 'danger') => void;
}> = ({ account, onClose, onNotify }) => {
  const [selection, setSelection] = useState<SafeShareFieldSelection>(DEFAULT_SAFE_SHARE_SELECTION);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const summary = buildSafeShareSummary(account, selection);
  const canSystemShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopy = async () => {
    if (!summary) {
      onNotify('Select at least one receiving field to share.', 'warning');
      return;
    }
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      onNotify('Safe receiving details copied (no secrets included).', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('Clipboard access blocked. Please select and copy from the preview box.', 'warning');
    }
  };

  const handleWhatsAppShare = () => {
    if (!summary) {
      onNotify('Select at least one receiving field to share.', 'warning');
      return;
    }
    const url = `https://wa.me/?text=${encodeURIComponent(summary)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    onNotify('Opened WhatsApp share with safe receiving details only.', 'info');
  };

  const handleSystemShare = async () => {
    if (!summary || !canSystemShare) return;
    try {
      await navigator.share({
        title: `${account.bankName} — Bank Receiving Details`,
        text: summary,
      });
    } catch {
      // User cancelled native share sheet
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="safe-share-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md no-print"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] sm:max-w-[480px] max-h-[92dvh] rounded-2xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0E1525] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2
              id="safe-share-modal-title"
              className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate"
            >
              Share Receive Details
            </h2>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
              {account.nickname || account.bankName} · Zero sensitive credentials included
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.07] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] p-4 sm:p-5 space-y-3">
          {/* Explicit Zero-Leak Guarantee */}
          <div className="rounded-xl border border-emerald-600/25 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 p-2.5 flex items-start gap-2 text-[11px] text-emerald-900 dark:text-emerald-100">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Strictly stripped: Login Password, Transaction PIN, Customer/User ID, Registered Phone,
              Private Notes, Cards, CVV, and ATM PIN are never read or included.
            </p>
          </div>

          {/* Field Selection Checkboxes */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Include receiving fields
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {SHARE_FIELD_OPTIONS.map(({ key, label }) => {
                const rawValue = account[key];
                const hasValue = Boolean(rawValue && String(rawValue).trim());
                return (
                  <label
                    key={key}
                    className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border flex items-center gap-2 text-[11px] cursor-pointer transition-colors ${
                      !hasValue
                        ? 'opacity-45 cursor-not-allowed border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-white/[0.02] text-slate-500'
                        : selection[key]
                          ? 'border-emerald-600/40 dark:border-emerald-500/45 bg-emerald-50/70 dark:bg-emerald-500/10 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0B111E] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={!hasValue}
                      checked={hasValue && selection[key]}
                      onChange={(e) =>
                        setSelection((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="accent-emerald-600 dark:accent-emerald-500 shrink-0"
                    />
                    <span className="truncate">{label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Live Outbound Preview */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
              Exact text preview before sending
            </p>
            <pre className="rounded-xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090D16] p-3 text-[11px] font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed min-h-[84px]">
              {summary || 'No fields selected.'}
            </pre>
          </div>
        </div>

        {/* Actions */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopy()}
            disabled={!summary}
            className="min-h-[40px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-white/[0.14] bg-white dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors disabled:opacity-45"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy Text'}</span>
          </button>

          <button
            type="button"
            onClick={handleWhatsAppShare}
            disabled={!summary}
            className="min-h-[40px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors disabled:opacity-45"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>WhatsApp</span>
          </button>

          {canSystemShare && (
            <button
              type="button"
              onClick={() => void handleSystemShare()}
              disabled={!summary}
              aria-label="Share using device share sheet"
              className="min-h-[40px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors disabled:opacity-45"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
