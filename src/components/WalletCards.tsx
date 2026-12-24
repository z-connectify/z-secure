import React from 'react';
import { motion } from 'framer-motion';
import { CreditCard, Landmark, Star, Wifi } from 'lucide-react';
import type { BankAccountRecord, CardRecord } from '../types/vault';
import { getBankTheme } from '../data/indianBanks';
import { maskAccountNumber } from '../services/backupService';

const CardEmvChip: React.FC<{ idSuffix: string }> = ({ idSuffix }) => (
  <svg
    viewBox="0 0 42 30"
    className="w-9 h-[26px] shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)]"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id={`chip-grad-${idSuffix}`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="48%" stopColor="#D6A243" />
        <stop offset="100%" stopColor="#8F6722" />
      </linearGradient>
    </defs>
    <rect
      x="0.75"
      y="0.75"
      width="40.5"
      height="28.5"
      rx="5.5"
      fill={`url(#chip-grad-${idSuffix})`}
      stroke="#FEF9C3"
      strokeOpacity="0.45"
      strokeWidth="0.9"
    />
    <path
      d="M13.5 1v28M28.5 1v28M1 10.5h12.5M28.5 10.5H41M1 19.5h12.5M28.5 19.5H41M13.5 15h15"
      stroke="#5C4012"
      strokeOpacity="0.5"
      strokeWidth="1.1"
      fill="none"
    />
  </svg>
);

export const WalletBankCard: React.FC<{
  account: BankAccountRecord;
  onClick?: () => void;
  compact?: boolean;
  isFocused?: boolean;
  style?: React.CSSProperties;
  className?: string;
}> = ({ account, onClick, compact = false, isFocused = false, style, className = '' }) => {
  const theme = getBankTheme(account.bankThemeColor);
  return (
    <motion.button
      type="button"
      onClick={onClick}
      style={style}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.99 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      className={`group relative w-full text-left p-[1px] rounded-[22px] bg-gradient-to-br from-white/25 via-white/10 to-white/5 shadow-[0_18px_45px_rgba(0,0,0,0.28)] dark:shadow-[0_22px_55px_rgba(0,0,0,0.62)] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
        isFocused ? 'ring-1 ring-emerald-400/60' : ''
      } ${className}`}
    >
      <div
        className={`relative w-full rounded-[21px] border ${theme.border} bg-gradient-to-br ${theme.gradient} text-white overflow-hidden ${
          compact ? 'p-5' : 'p-5 sm:p-6 aspect-[1.586/1] flex flex-col justify-between'
        }`}
      >
        {/* Razor-thin specular top edge highlight */}
        <div
          className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
          aria-hidden="true"
        />
        {/* Metallic foil shimmer sweep on hover */}
        <div className="card-foil-sweep" aria-hidden="true" />
        {/* Frosted metallic radial ambient sheen */}
        <div
          className="pointer-events-none absolute inset-0 opacity-40 group-hover:opacity-55 transition-opacity duration-300 bg-[radial-gradient(circle_at_85%_12%,rgba(255,255,255,0.26),transparent_52%)]"
          aria-hidden="true"
        />
        {/* Subtle micro-etched bank card pattern */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06] bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:18px_18px]"
          aria-hidden="true"
        />
        {/* Subtle bottom frosted sheen band */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/30 to-transparent"
          aria-hidden="true"
        />

        {/* Top row */}
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={`text-[11px] font-mono uppercase tracking-[0.12em] ${theme.accent} truncate`}>
              {account.bankName}
            </p>
            <h3 className="mt-1 text-base font-display font-semibold text-white truncate">
              {account.nickname || account.accountHolderName}
            </h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {account.isFavorite && (
              <Star className="w-4 h-4 fill-amber-400 text-amber-400 drop-shadow" />
            )}
            <span className="w-9 h-9 rounded-xl bg-white/[0.09] backdrop-blur-md border border-white/15 inline-flex items-center justify-center">
              <Landmark className="w-4 h-4 text-white/90" />
            </span>
          </div>
        </div>

        {/* Middle row: metallic chip & category glass badge */}
        {!compact && (
          <div className="relative flex items-center justify-between my-1">
            <CardEmvChip idSuffix={`acc-${account.id.slice(0, 8)}`} />
            <div className="flex items-center gap-2">
              <Wifi className="w-3.5 h-3.5 rotate-90 text-white/40" aria-hidden="true" />
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-md bg-black/25 backdrop-blur-md border border-white/10 text-white/75">
                {account.category}
              </span>
            </div>
          </div>
        )}

        {/* Bottom row: masked account number & IFSC */}
        <div className={`relative ${compact ? 'mt-5' : ''}`}>
          <p className="font-mono text-base sm:text-lg tracking-[0.18em] tabular-nums text-white/95">
            {maskAccountNumber(account.accountNumber)}
          </p>
          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-white/70">
            <span className="truncate">
              {account.accountType}
              {compact ? ` · ${account.category}` : ''}
            </span>
            {account.ifscCode && (
              <span className="font-mono tabular-nums text-white/85 shrink-0">
                {account.ifscCode}
              </span>
            )}
          </div>
        </div>
      </div>
    </motion.button>
  );
};

export const WalletPaymentCard: React.FC<{
  card: CardRecord;
  onClick?: () => void;
  className?: string;
}> = ({ card, onClick, className = '' }) => {
  const theme = getBankTheme(card.cardThemeColor);
  const exp = `${String(card.expiryMonth).padStart(2, '0')}/${String(card.expiryYear).slice(-2)}`;
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.99 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      className={`group relative w-full text-left p-[1px] rounded-[22px] bg-gradient-to-br from-white/25 via-white/10 to-white/5 shadow-[0_18px_45px_rgba(0,0,0,0.28)] dark:shadow-[0_22px_55px_rgba(0,0,0,0.62)] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${className}`}
    >
      <div
        className={`relative w-full rounded-[21px] border ${theme.border} bg-gradient-to-br ${theme.gradient} text-white p-5 sm:p-6 aspect-[1.586/1] flex flex-col justify-between overflow-hidden`}
      >
        {/* Razor-thin specular top edge highlight */}
        <div
          className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
          aria-hidden="true"
        />
        {/* Metallic foil shimmer sweep on hover */}
        <div className="card-foil-sweep" aria-hidden="true" />
        <div
          className="pointer-events-none absolute inset-0 opacity-35 group-hover:opacity-50 transition-opacity duration-300 bg-[radial-gradient(circle_at_85%_12%,rgba(255,255,255,0.26),transparent_52%)]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06] bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:18px_18px]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/30 to-transparent"
          aria-hidden="true"
        />

        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={`text-[11px] font-mono uppercase tracking-[0.12em] ${theme.accent}`}>
              {card.cardType} · {card.network}
            </p>
            <h3 className="mt-1 text-base font-display font-semibold text-white truncate">
              {card.nickname}
            </h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {card.isFavorite && <Star className="w-4 h-4 fill-amber-400 text-amber-400" />}
            <span className="w-9 h-9 rounded-xl bg-white/[0.09] backdrop-blur-md border border-white/15 inline-flex items-center justify-center">
              <CreditCard className="w-4 h-4 text-white/90" />
            </span>
          </div>
        </div>

        <div className="relative flex items-center justify-between my-1">
          <CardEmvChip idSuffix={`crd-${card.id.slice(0, 8)}`} />
          <Wifi className="w-4 h-4 rotate-90 text-white/45" aria-hidden="true" />
        </div>

        <div className="relative">
          <p className="font-mono text-base sm:text-lg tracking-[0.2em] tabular-nums text-white/95">
            •••• •••• •••• {card.last4}
          </p>
          <div className="mt-2.5 flex items-center justify-between gap-3 text-xs text-white/75">
            <span className="truncate">{card.cardholderName}</span>
            <span className="font-mono tabular-nums text-white/90 shrink-0">EXP {exp}</span>
          </div>
        </div>
      </div>
    </motion.button>
  );
};
