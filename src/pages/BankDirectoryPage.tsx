import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Phone, Plus, Search, ShieldCheck } from 'lucide-react';
import { getBankTheme, VERIFIED_INDIAN_BANKS } from '../data/indianBanks';

export const BankDirectoryPage: React.FC = () => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return VERIFIED_INDIAN_BANKS;
    return VERIFIED_INDIAN_BANKS.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.shortName.toLowerCase().includes(q) ||
        (b.customerSupportPhone ?? '').toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold">Verified Indian Banking Directory</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Official Internet Banking portals and toll-free customer support numbers verified
            against official bank sources. Always check the HTTPS padlock before signing in.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search bank name..."
            className="w-full min-h-[44px] rounded-[10px] border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] pl-10 pr-4 text-sm"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((bank) => {
          const theme = getBankTheme(bank.themeColor);
          return (
            <div
              key={bank.bankId}
              className="rounded-2xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#10141D] p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-11 h-11 rounded-xl border ${theme.border} bg-gradient-to-br ${theme.gradient} text-white font-display font-bold text-xs inline-flex items-center justify-center shrink-0`}
                  >
                    {bank.monogram}
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display font-semibold text-base truncate">{bank.name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>Verified {bank.lastVerifiedDate}</span>
                    </p>
                  </div>
                </div>
                <Link
                  to={`/vault/accounts/new?bankId=${bank.bankId}`}
                  className="min-h-[36px] px-3 inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium hover:bg-slate-50 dark:hover:bg-white/5 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </Link>
              </div>

              <div className="space-y-2 text-xs">
                {bank.customerSupportPhone && (
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                    <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="font-mono">{bank.customerSupportPhone}</span>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <a
                    href={bank.internetBankingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    Internet Banking
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={bank.officialWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  >
                    Official Website
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
