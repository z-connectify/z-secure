import type { VerifiedBankEntry } from '../types/vault';

/**
 * Curated Indian Banking Directory (PROD-004).
 * Every entry records an official verified HTTPS URL, customer support number,
 * source reference, and explicit verification date. Zero fabricated details.
 */
export const VERIFIED_INDIAN_BANKS: VerifiedBankEntry[] = [
  {
    bankId: 'sbi',
    name: 'State Bank of India',
    shortName: 'SBI',
    monogram: 'SBI',
    themeColor: 'royal',
    officialWebsite: 'https://sbi.bank.in',
    internetBankingUrl: 'https://retail.onlinesbi.sbi',
    customerSupportPhone: '1800 1234 / 1800 2100',
    sourceUrl: 'https://sbi.bank.in',
    lastVerifiedDate: '2026-12-17',
    operationalStatus: 'verified_active',
  },
  {
    bankId: 'hdfc',
    name: 'HDFC Bank',
    shortName: 'HDFC Bank',
    monogram: 'HD',
    themeColor: 'obsidian-blue',
    officialWebsite: 'https://hdfc.bank.in',
    internetBankingUrl: 'https://netbanking.hdfcbank.com/netbanking/',
    customerSupportPhone: '1800 1600 / 1800 2600',
    sourceUrl: 'https://hdfc.bank.in',
    lastVerifiedDate: '2026-12-17',
    operationalStatus: 'verified_active',
  },
  {
    bankId: 'icici',
    name: 'ICICI Bank',
    shortName: 'ICICI Bank',
    monogram: 'IC',
    themeColor: 'amber-bronze',
    officialWebsite: 'https://www.icicibank.com',
    internetBankingUrl: 'https://www.icicibank.com',
    customerSupportPhone: '1800 1080',
    sourceUrl: 'https://icici.bank.in',
    lastVerifiedDate: '2026-12-17',
    operationalStatus: 'verified_active',
  },
  {
    bankId: 'axis',
    name: 'Axis Bank',
    shortName: 'Axis Bank',
    monogram: 'AX',
    themeColor: 'amethyst',
    officialWebsite: 'https://axis.bank.in',
    internetBankingUrl: 'https://nbi.axisbank.co.in',
    customerSupportPhone: '1800 4030 / 1800 4080',
    sourceUrl: 'https://axis.bank.in',
    lastVerifiedDate: '2026-12-17',
    operationalStatus: 'verified_active',
  },
  {
    bankId: 'kotak',
    name: 'Kotak Mahindra Bank',
    shortName: 'Kotak',
    monogram: 'KM',
    themeColor: 'crimson-slate',
    officialWebsite: 'https://kotak.bank.in',
    internetBankingUrl: 'https://netbanking.kotak.com',
    customerSupportPhone: '1800 4100',
    sourceUrl: 'https://kotak.bank.in',
    lastVerifiedDate: '2026-12-17',
    operationalStatus: 'verified_active',
  },
  {
    bankId: 'bob',
    name: 'Bank of Baroda',
    shortName: 'Bank of Baroda',
    monogram: 'BoB',
    themeColor: 'gold',
    officialWebsite: 'https://bankofbaroda.bank.in',
    internetBankingUrl: 'https://www.bobworld.com',
    customerSupportPhone: '1800 5000 / 1800 5700',
    sourceUrl: 'https://bankofbaroda.bank.in',
    lastVerifiedDate: '2026-12-17',
    operationalStatus: 'verified_active',
  },
  {
    bankId: 'pnb',
    name: 'Punjab National Bank',
    shortName: 'PNB',
    monogram: 'PNB',
    themeColor: 'teal',
    officialWebsite: 'https://pnb.bank.in',
    internetBankingUrl: 'https://ibanking.pnb.bank.in',
    customerSupportPhone: '1800 1800 / 1800 2021',
    sourceUrl: 'https://pnb.bank.in',
    lastVerifiedDate: '2026-12-17',
    operationalStatus: 'verified_active',
  },
  {
    bankId: 'canara',
    name: 'Canara Bank',
    shortName: 'Canara Bank',
    monogram: 'CB',
    themeColor: 'emerald',
    officialWebsite: 'https://canarabank.com',
    internetBankingUrl: 'https://netbanking.canarabank.in',
    customerSupportPhone: '1800 1030',
    sourceUrl: 'https://netbanking.canarabank.in',
    lastVerifiedDate: '2026-12-17',
    operationalStatus: 'verified_active',
  },
];

export const BANK_CARD_THEMES: Record<
  string,
  { label: string; gradient: string; accent: string; border: string }
> = {
  emerald: {
    label: 'Emerald Obsidian',
    gradient: 'from-[#091A16] via-[#0D2820] to-[#081214]',
    accent: 'text-emerald-300',
    border: 'border-emerald-500/25',
  },
  royal: {
    label: 'Royal Sapphire',
    gradient: 'from-[#0B1426] via-[#132447] to-[#090F1D]',
    accent: 'text-blue-300',
    border: 'border-blue-500/25',
  },
  'obsidian-blue': {
    label: 'Midnight Slate',
    gradient: 'from-[#0D111C] via-[#172136] to-[#0A0D14]',
    accent: 'text-sky-300',
    border: 'border-sky-500/25',
  },
  teal: {
    label: 'Deep Teal',
    gradient: 'from-[#08191C] via-[#0E2E33] to-[#071114]',
    accent: 'text-teal-300',
    border: 'border-teal-500/25',
  },
  amethyst: {
    label: 'Deep Amethyst',
    gradient: 'from-[#160F24] via-[#261842] to-[#0D0A16]',
    accent: 'text-violet-300',
    border: 'border-violet-500/25',
  },
  gold: {
    label: 'Champagne Gold',
    gradient: 'from-[#1B160B] via-[#2E2412] to-[#110E08]',
    accent: 'text-amber-200',
    border: 'border-amber-400/30',
  },
  'amber-bronze': {
    label: 'Burnished Bronze',
    gradient: 'from-[#1C120B] via-[#311E11] to-[#120C08]',
    accent: 'text-orange-200',
    border: 'border-orange-400/25',
  },
  'crimson-slate': {
    label: 'Oxblood Graphite',
    gradient: 'from-[#1B0E12] via-[#30161D] to-[#110A0C]',
    accent: 'text-rose-200',
    border: 'border-rose-400/25',
  },
};

export function getBankTheme(themeKey?: string) {
  if (themeKey && BANK_CARD_THEMES[themeKey]) {
    return BANK_CARD_THEMES[themeKey];
  }
  return BANK_CARD_THEMES.emerald;
}
