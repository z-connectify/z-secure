import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, Save } from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { BANK_CARD_THEMES, VERIFIED_INDIAN_BANKS } from '../data/indianBanks';
import {
  BankAccountRecordSchema,
  type AccountCategory,
  type AccountType,
  type BankAccountRecord,
} from '../types/vault';

const ACCOUNT_TYPES: AccountType[] = [
  'Savings',
  'Current',
  'Salary',
  'NRE',
  'NRO',
  'FD',
  'RD',
  'Loan',
  'Other',
];

export const AccountFormPage: React.FC = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { vaultPayload, commitVaultUpdate, notify } = useVault();
  const navigate = useNavigate();

  const existing = useMemo(
    () => (id ? vaultPayload?.accounts.find((a) => a.id === id) ?? null : null),
    [id, vaultPayload?.accounts]
  );

  const preselectedBank = useMemo(() => {
    const bankParam = searchParams.get('bankId');
    return bankParam ? VERIFIED_INDIAN_BANKS.find((b) => b.bankId === bankParam) ?? null : null;
  }, [searchParams]);

  const [bankId, setBankId] = useState<string | null>(existing?.bankId ?? preselectedBank?.bankId ?? null);
  const [bankName, setBankName] = useState(existing?.bankName ?? preselectedBank?.name ?? '');
  const [bankThemeColor, setBankThemeColor] = useState(
    existing?.bankThemeColor ?? preselectedBank?.themeColor ?? 'emerald'
  );
  const [accountHolderName, setAccountHolderName] = useState(existing?.accountHolderName ?? '');
  const [nickname, setNickname] = useState(existing?.nickname ?? '');
  const [accountType, setAccountType] = useState<AccountType>(existing?.accountType ?? 'Savings');
  const [accountNumber, setAccountNumber] = useState(existing?.accountNumber ?? '');
  const [ifscCode, setIfscCode] = useState(existing?.ifscCode ?? '');
  const [branchName, setBranchName] = useState(existing?.branchName ?? '');
  const [internetBankingUrl, setInternetBankingUrl] = useState(
    existing?.internetBankingUrl ?? preselectedBank?.internetBankingUrl ?? ''
  );
  const [bankingUserId, setBankingUserId] = useState(existing?.bankingUserId ?? '');
  const [loginPassword, setLoginPassword] = useState(existing?.loginPassword ?? '');
  const [transactionCredential, setTransactionCredential] = useState(
    existing?.transactionCredential ?? ''
  );
  const [customerId, setCustomerId] = useState(existing?.customerId ?? '');
  const [registeredPhone, setRegisteredPhone] = useState(existing?.registeredPhone ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [category, setCategory] = useState<AccountCategory>(existing?.category ?? 'Personal');
  const [tagsRaw, setTagsRaw] = useState(existing?.tags.join(', ') ?? '');
  const [isFavorite, setIsFavorite] = useState(existing?.isFavorite ?? false);

  const [showLoginPwd, setShowLoginPwd] = useState(false);
  const [showTxnPwd, setShowTxnPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleBankSelect = (selectedId: string) => {
    const found = VERIFIED_INDIAN_BANKS.find((b) => b.bankId === selectedId);
    if (!found) {
      setBankId(null);
      return;
    }
    setBankId(found.bankId);
    setBankName(found.name);
    setBankThemeColor(found.themeColor);
    setInternetBankingUrl(found.internetBankingUrl);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const now = new Date().toISOString();
    const tags = tagsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);

    const candidate: BankAccountRecord = {
      id: existing?.id ?? crypto.randomUUID(),
      bankId,
      bankName: bankName.trim(),
      bankThemeColor,
      accountHolderName: accountHolderName.trim(),
      nickname: nickname.trim(),
      accountType,
      accountNumber: accountNumber.trim(),
      ifscCode: ifscCode.trim().toUpperCase(),
      branchName: branchName.trim(),
      internetBankingUrl: internetBankingUrl.trim(),
      bankingUserId: bankingUserId.trim(),
      loginPassword,
      transactionCredential,
      customerId: customerId.trim(),
      registeredPhone: registeredPhone.trim(),
      notes,
      category,
      tags,
      isFavorite,
      isArchived: existing?.isArchived ?? false,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    const parsed = BankAccountRecordSchema.safeParse(candidate);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please check the highlighted fields.');
      return;
    }

    setBusy(true);
    try {
      await commitVaultUpdate((prev) => ({
        ...prev,
        accounts: existing
          ? prev.accounts.map((a) => (a.id === existing.id ? parsed.data : a))
          : [parsed.data, ...prev.accounts],
      }));
      notify(
        existing ? 'Bank account updated and encrypted.' : 'Bank account added and encrypted.',
        'success'
      );
      navigate(`/vault/accounts/${parsed.data.id}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save bank account.');
    } finally {
      setBusy(false);
    }
  };

  const inputClass =
    'mt-1.5 w-full min-h-[44px] rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] px-3.5 text-sm text-slate-900 dark:text-white';

  return (
    <div className="max-w-3xl">
      <Link
        to={existing ? `/vault/accounts/${existing.id}` : '/vault'}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        {existing ? 'Back to Account Details' : 'Back to Vault'}
      </Link>

      <h2 className="mt-3 font-display text-2xl font-bold">
        {existing ? 'Edit Bank Account' : 'Add Bank Account'}
      </h2>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        All credentials are encrypted client-side with AES-256-GCM before local or Google Drive storage.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-8">
        {/* Section 1: Bank Identity */}
        <section className="space-y-4">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white pb-2 border-b border-slate-200 dark:border-white/8">
            Bank Identity &amp; Organization
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Pick from Verified Indian Bank Directory
              </label>
              <select
                value={bankId ?? ''}
                onChange={(e) => handleBankSelect(e.target.value)}
                className={inputClass}
              >
                <option value="">Custom / Other Bank</option>
                {VERIFIED_INDIAN_BANKS.map((b) => (
                  <option key={b.bankId} value={b.bankId}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Bank Name *
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="e.g., State Bank of India"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Account Nickname
              </label>
              <input
                type="text"
                maxLength={60}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="e.g., Primary Salary Account"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AccountCategory)}
                className={inputClass}
              >
                <option value="Personal">Personal</option>
                <option value="Family">Family</option>
                <option value="Business">Business</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
              Wallet Card Theme
            </label>
            <div className="flex flex-wrap gap-2">
              {Object.entries(BANK_CARD_THEMES).map(([key, theme]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setBankThemeColor(key)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                    bankThemeColor === key
                      ? 'border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {theme.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Section 2: Account Identifiers */}
        <section className="space-y-4">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white pb-2 border-b border-slate-200 dark:border-white/8">
            Account Details
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Account Holder Name *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={accountHolderName}
                onChange={(e) => setAccountHolderName(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Account Type *
              </label>
              <select
                value={accountType}
                onChange={(e) => setAccountType(e.target.value as AccountType)}
                className={inputClass}
              >
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Account Number *
              </label>
              <input
                type="text"
                required
                maxLength={34}
                autoComplete="off"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                className={`${inputClass} font-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                IFSC Code
              </label>
              <input
                type="text"
                maxLength={20}
                value={ifscCode}
                onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                placeholder="e.g., SBIN0000300"
                className={`${inputClass} font-mono uppercase`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Branch Name
              </label>
              <input
                type="text"
                maxLength={120}
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Customer ID / CIF
              </label>
              <input
                type="text"
                maxLength={60}
                autoComplete="off"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className={`${inputClass} font-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Registered Phone (Optional)
              </label>
              <input
                type="tel"
                maxLength={20}
                value={registeredPhone}
                onChange={(e) => setRegisteredPhone(e.target.value)}
                className={`${inputClass} font-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Tags (comma-separated, max 10)
              </label>
              <input
                type="text"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="salary, tax, joint"
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* Section 3: Internet Banking Credentials */}
        <section className="space-y-4">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white pb-2 border-b border-slate-200 dark:border-white/8">
            Internet Banking Credentials (Masked by Default)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Official Internet Banking URL (https:// only)
              </label>
              <input
                type="url"
                value={internetBankingUrl}
                onChange={(e) => setInternetBankingUrl(e.target.value)}
                placeholder="https://..."
                className={`${inputClass} font-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Banking User ID
              </label>
              <input
                type="text"
                maxLength={100}
                autoComplete="off"
                value={bankingUserId}
                onChange={(e) => setBankingUserId(e.target.value)}
                className={`${inputClass} font-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Login Password
              </label>
              <div className="mt-1.5 relative">
                <input
                  type={showLoginPwd ? 'text' : 'password'}
                  maxLength={256}
                  autoComplete="new-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] pl-3.5 pr-11 text-sm font-mono text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPwd((s) => !s)}
                  aria-label={showLoginPwd ? 'Hide login password' : 'Show login password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500"
                >
                  {showLoginPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Transaction Password / Credential
              </label>
              <div className="mt-1.5 relative">
                <input
                  type={showTxnPwd ? 'text' : 'password'}
                  maxLength={256}
                  autoComplete="new-password"
                  value={transactionCredential}
                  onChange={(e) => setTransactionCredential(e.target.value)}
                  className="w-full min-h-[44px] rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] pl-3.5 pr-11 text-sm font-mono text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowTxnPwd((s) => !s)}
                  aria-label={showTxnPwd ? 'Hide transaction credential' : 'Show transaction credential'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500"
                >
                  {showTxnPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Encrypted Notes
              </label>
              <textarea
                rows={3}
                maxLength={2000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1.5 w-full rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] p-3.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isFavorite}
              onChange={(e) => setIsFavorite(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600"
            />
            Pin this account as a favorite on the dashboard
          </label>
        </section>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-white/8">
          <Link
            to={existing ? `/vault/accounts/${existing.id}` : '/vault'}
            className="min-h-[44px] px-4 inline-flex items-center rounded-[10px] border border-slate-200 dark:border-white/10 text-sm font-medium"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] px-5 inline-flex items-center gap-2 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {busy ? 'Encrypting & Saving...' : existing ? 'Save Changes' : 'Save Account'}
          </button>
        </div>
      </form>
    </div>
  );
};
