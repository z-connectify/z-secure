import React, { useEffect, useState } from 'react';
import {
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Landmark,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { evaluatePasswordStrength } from '../utils/vaultHealth';
import {
  BankAccountRecordSchema,
  CardRecordSchema,
  PasswordRecordSchema,
  SecureNoteRecordSchema,
  type AccountCategory,
  type AccountType,
  type BankAccountRecord,
  type CardNetwork,
  type CardRecord,
  type CardType,
  type PasswordRecord,
  type SecureNoteRecord,
} from '../types/vault';
import {
  DEFAULT_PASSWORD_GENERATOR_OPTIONS,
  generateNumericPin,
  generateSecurePassword,
  type PasswordGeneratorOptions,
} from '../utils/passwordGenerator';

export type VaultItemKind = 'account' | 'card' | 'login' | 'note';

export type EditableVaultItem =
  | { kind: 'account'; record: BankAccountRecord }
  | { kind: 'card'; record: CardRecord }
  | { kind: 'login'; record: PasswordRecord }
  | { kind: 'note'; record: SecureNoteRecord };

interface VaultItemModalProps {
  open: boolean;
  initialKind?: VaultItemKind;
  editing?: EditableVaultItem | null;
  onClose: () => void;
  onSave: (item: EditableVaultItem, isEdit: boolean) => Promise<void>;
}

const KIND_TABS: Array<{ kind: VaultItemKind; label: string; Icon: React.FC<{ className?: string }> }> = [
  { kind: 'account', label: 'Bank Account', Icon: Landmark },
  { kind: 'card', label: 'Payment Card', Icon: CreditCard },
  { kind: 'login', label: 'Password / ID', Icon: KeyRound },
  { kind: 'note', label: 'Secure Note', Icon: FileText },
];

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-300 dark:border-white/[0.12] bg-slate-50 dark:bg-[#0B111E] px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/35 focus:border-emerald-600 dark:focus:border-emerald-500/60';
const LABEL_CLASS = 'block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 truncate';

export const VaultItemModal: React.FC<VaultItemModalProps> = ({
  open,
  initialKind = 'account',
  editing = null,
  onClose,
  onSave,
}) => {
  if (!open) return null;
  const resetKey = editing ? `${editing.kind}:${editing.record.id}` : `new:${initialKind}`;
  return (
    <VaultItemModalInner
      key={resetKey}
      initialKind={initialKind}
      editing={editing}
      onClose={onClose}
      onSave={onSave}
    />
  );
};

const VaultItemModalInner: React.FC<{
  initialKind: VaultItemKind;
  editing: EditableVaultItem | null;
  onClose: () => void;
  onSave: (item: EditableVaultItem, isEdit: boolean) => Promise<void>;
}> = ({ initialKind, editing, onClose, onSave }) => {
  const isEdit = Boolean(editing);
  const [kind, setKind] = useState<VaultItemKind>(editing?.kind ?? initialKind);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSecret, setShowSecret] = useState(false);

  // Built-in CSPRNG Password / PIN generator
  const [showGenerator, setShowGenerator] = useState(false);
  const [genMode, setGenMode] = useState<'password' | 'pin'>('password');
  const [genOptions, setGenOptions] = useState<PasswordGeneratorOptions>(
    DEFAULT_PASSWORD_GENERATOR_OPTIONS
  );
  const [pinLength, setPinLength] = useState<4 | 6 | 8>(6);
  const [generatedValue, setGeneratedValue] = useState<string>(() =>
    generateSecurePassword(DEFAULT_PASSWORD_GENERATOR_OPTIONS)
  );

  // Bank Account state
  const accInit = editing?.kind === 'account' ? editing.record : null;
  const [bankName, setBankName] = useState(accInit?.bankName ?? '');
  const [accountHolderName, setAccountHolderName] = useState(accInit?.accountHolderName ?? '');
  const [accNickname, setAccNickname] = useState(accInit?.nickname ?? '');
  const [accountType, setAccountType] = useState<AccountType>(accInit?.accountType ?? 'Savings');
  const [accountNumber, setAccountNumber] = useState(accInit?.accountNumber ?? '');
  const [ifscCode, setIfscCode] = useState(accInit?.ifscCode ?? '');
  const [branchName, setBranchName] = useState(accInit?.branchName ?? '');
  const [bankingUserId, setBankingUserId] = useState(accInit?.bankingUserId ?? '');
  const [loginPassword, setLoginPassword] = useState(accInit?.loginPassword ?? '');
  const [transactionCredential, setTransactionCredential] = useState(
    accInit?.transactionCredential ?? ''
  );
  const [bankingUrl, setBankingUrl] = useState(accInit?.internetBankingUrl ?? '');
  const [accCategory, setAccCategory] = useState<AccountCategory>(accInit?.category ?? 'Personal');
  const [accNotes, setAccNotes] = useState(accInit?.notes ?? '');

  // Card state
  const cardInit = editing?.kind === 'card' ? editing.record : null;
  const [cardNickname, setCardNickname] = useState(cardInit?.nickname ?? '');
  const [cardholderName, setCardholderName] = useState(cardInit?.cardholderName ?? '');
  const [cardType, setCardType] = useState<CardType>(cardInit?.cardType ?? 'Credit');
  const [cardNetwork, setCardNetwork] = useState<CardNetwork>(cardInit?.network ?? 'Visa');
  const [cardNumber, setCardNumber] = useState(cardInit?.cardNumber ?? '');
  const [expiryMonth, setExpiryMonth] = useState(
    cardInit ? String(cardInit.expiryMonth) : '12'
  );
  const [expiryYear, setExpiryYear] = useState(
    cardInit ? String(cardInit.expiryYear) : '2029'
  );
  const [highRiskConsent, setHighRiskConsent] = useState(
    Boolean(cardInit?.highRiskConsentAccepted)
  );
  const [cvv, setCvv] = useState(cardInit?.cvv ?? '');
  const [atmPin, setAtmPin] = useState(cardInit?.atmPin ?? '');
  const [cardNotes, setCardNotes] = useState(cardInit?.notes ?? '');

  // Login / Password state
  const loginInit = editing?.kind === 'login' ? editing.record : null;
  const [serviceName, setServiceName] = useState(loginInit?.serviceName ?? '');
  const [username, setUsername] = useState(loginInit?.username ?? '');
  const [password, setPassword] = useState(loginInit?.password ?? '');
  const [loginUrl, setLoginUrl] = useState(loginInit?.url ?? '');
  const [loginCategory, setLoginCategory] = useState<PasswordRecord['category']>(
    loginInit?.category ?? 'Login'
  );
  const [loginNotes, setLoginNotes] = useState(loginInit?.notes ?? '');

  // Note state
  const noteInit = editing?.kind === 'note' ? editing.record : null;
  const [noteTitle, setNoteTitle] = useState(noteInit?.title ?? '');
  const [noteCategory, setNoteCategory] = useState<SecureNoteRecord['category']>(
    noteInit?.category ?? 'General'
  );
  const [noteContent, setNoteContent] = useState(noteInit?.content ?? '');

  // Shared Favorite / Pin state
  const [isFavorite, setIsFavorite] = useState<boolean>(() =>
    Boolean(editing?.record.isFavorite)
  );

  const handleRequestClose = () => {
    setKind('account');
    setError(null);
    setShowSecret(false);
    setShowGenerator(false);
    setBankName('');
    setAccountHolderName('');
    setAccNickname('');
    setAccountNumber('');
    setIfscCode('');
    setBranchName('');
    setBankingUserId('');
    setLoginPassword('');
    setTransactionCredential('');
    setBankingUrl('');
    setAccNotes('');
    setCardNickname('');
    setCardholderName('');
    setCardNumber('');
    setCvv('');
    setAtmPin('');
    setCardNotes('');
    setServiceName('');
    setUsername('');
    setPassword('');
    setLoginUrl('');
    setLoginNotes('');
    setNoteTitle('');
    setNoteContent('');
    setIsFavorite(false);
    onClose();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) handleRequestClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const regenerate = (
    nextMode: 'password' | 'pin' = genMode,
    nextOpts: PasswordGeneratorOptions = genOptions,
    nextPinLen: 4 | 6 | 8 = pinLength
  ) => {
    try {
      const value =
        nextMode === 'pin' ? generateNumericPin(nextPinLen) : generateSecurePassword(nextOpts);
      setGeneratedValue(value);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate value.');
    }
  };

  const applyGenerated = () => {
    if (kind === 'login') setPassword(generatedValue);
    else if (kind === 'account') {
      if (genMode === 'pin') setTransactionCredential(generatedValue);
      else setLoginPassword(generatedValue);
    } else if (kind === 'card' && highRiskConsent) {
      setAtmPin(generatedValue.replace(/\D/g, '').slice(0, 6));
    }
    setShowSecret(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const now = new Date().toISOString();

    try {
      let item: EditableVaultItem;
      if (kind === 'account') {
        const parsed = BankAccountRecordSchema.parse({
          id: accInit?.id ?? crypto.randomUUID(),
          bankId: accInit?.bankId ?? null,
          bankName,
          bankThemeColor: accInit?.bankThemeColor ?? 'emerald',
          accountHolderName,
          nickname: accNickname,
          accountType,
          accountNumber,
          ifscCode,
          branchName,
          internetBankingUrl: bankingUrl,
          bankingUserId,
          loginPassword,
          transactionCredential,
          customerId: accInit?.customerId ?? '',
          registeredPhone: accInit?.registeredPhone ?? '',
          notes: accNotes,
          category: accCategory,
          tags: accInit?.tags ?? [],
          isFavorite,
          isArchived: accInit?.isArchived ?? false,
          createdAt: accInit?.createdAt ?? now,
          updatedAt: now,
        });
        item = { kind: 'account', record: parsed };
      } else if (kind === 'card') {
        const digitsOnly = cardNumber.replace(/\D/g, '');
        if (digitsOnly.length < 12 || digitsOnly.length > 19) {
          throw new Error('Card number must contain 12 to 19 digits.');
        }
        const parsed = CardRecordSchema.parse({
          id: cardInit?.id ?? crypto.randomUUID(),
          linkedAccountId: cardInit?.linkedAccountId ?? null,
          cardholderName,
          nickname: cardNickname,
          cardType,
          network: cardNetwork,
          cardNumber: digitsOnly.replace(/(.{4})/g, '$1 ').trim(),
          last4: digitsOnly.slice(-4),
          expiryMonth: Number(expiryMonth),
          expiryYear: Number(expiryYear),
          highRiskConsentAccepted: highRiskConsent,
          cvv: highRiskConsent ? cvv.replace(/\D/g, '').slice(0, 4) || null : null,
          atmPin: highRiskConsent ? atmPin.replace(/\D/g, '').slice(0, 6) || null : null,
          cardThemeColor: cardInit?.cardThemeColor ?? 'obsidian-blue',
          notes: cardNotes,
          isFavorite,
          isArchived: cardInit?.isArchived ?? false,
          createdAt: cardInit?.createdAt ?? now,
          updatedAt: now,
        });
        item = { kind: 'card', record: parsed };
      } else if (kind === 'login') {
        const parsed = PasswordRecordSchema.parse({
          id: loginInit?.id ?? crypto.randomUUID(),
          serviceName,
          username,
          password,
          url: loginUrl,
          category: loginCategory,
          notes: loginNotes,
          isFavorite,
          createdAt: loginInit?.createdAt ?? now,
          updatedAt: now,
        });
        item = { kind: 'login', record: parsed };
      } else {
        const parsed = SecureNoteRecordSchema.parse({
          id: noteInit?.id ?? crypto.randomUUID(),
          title: noteTitle,
          content: noteContent,
          category: noteCategory,
          isFavorite,
          createdAt: noteInit?.createdAt ?? now,
          updatedAt: now,
        });
        item = { kind: 'note', record: parsed };
      }

      setBusy(true);
      await onSave(item, isEdit);
      handleRequestClose();
    } catch (err) {
      if (err && typeof err === 'object' && 'issues' in err && Array.isArray(err.issues)) {
        const first = err.issues[0] as { message?: string } | undefined;
        setError(first?.message ?? 'Please check the entered fields.');
      } else {
        setError(err instanceof Error ? err.message : 'Could not save encrypted item.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vault-item-modal-title"
      onClick={() => {
        if (!busy) handleRequestClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] sm:max-w-[480px] max-h-[92dvh] rounded-2xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0E1525] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2
              id="vault-item-modal-title"
              className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate"
            >
              {isEdit ? 'Edit Encrypted Item' : 'Add New Encrypted Item'}
            </h2>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
              Encrypted with AES-256-GCM locally before saving.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsFavorite((f) => !f)}
              aria-pressed={isFavorite}
              aria-label={isFavorite ? 'Remove from favorites' : 'Pin to favorites'}
              title={isFavorite ? 'Pinned to top' : 'Pin to favorites'}
              className={`min-h-[36px] px-2.5 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium border transition-colors ${
                isFavorite
                  ? 'border-amber-500/45 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
              <span className="hidden sm:inline">{isFavorite ? 'Pinned' : 'Pin'}</span>
            </button>
            <button
              type="button"
              onClick={handleRequestClose}
              disabled={busy}
              aria-label="Close modal"
              className="min-h-[36px] min-w-[36px] rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.07] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] p-4 sm:p-5 space-y-3"
        >
          {!isEdit && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#090D16] border border-slate-200 dark:border-white/[0.08]">
              {KIND_TABS.map(({ kind: tKind, label, Icon }) => {
                const active = kind === tKind;
                return (
                  <button
                    key={tKind}
                    type="button"
                    onClick={() => {
                      setKind(tKind);
                      setError(null);
                    }}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-300 dark:border-red-500/35 bg-red-50 dark:bg-red-500/12 px-3 py-2.5 text-xs text-red-800 dark:text-red-200"
            >
              {error}
            </div>
          )}

          {/* Bank Account Fields */}
          {kind === 'account' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className={LABEL_CLASS}>Bank Name *</label>
                <input
                  type="text"
                  required
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="HDFC Bank"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Nickname</label>
                <input
                  type="text"
                  value={accNickname}
                  onChange={(e) => setAccNickname(e.target.value)}
                  placeholder="Primary Salary"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Holder Name *</label>
                <input
                  type="text"
                  required
                  value={accountHolderName}
                  onChange={(e) => setAccountHolderName(e.target.value)}
                  placeholder="Full legal name"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Account Number *</label>
                <input
                  type="text"
                  required
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="Min 4 digits"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>IFSC / Routing</label>
                <input
                  type="text"
                  value={ifscCode}
                  onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                  placeholder="HDFC0000123"
                  className={`${INPUT_CLASS} font-mono uppercase`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Branch Name</label>
                <input
                  type="text"
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="Optional"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Account Type</label>
                <select
                  value={accountType}
                  onChange={(e) => setAccountType(e.target.value as AccountType)}
                  className={INPUT_CLASS}
                >
                  {(['Savings', 'Current', 'Salary', 'NRE', 'NRO', 'FD', 'RD', 'Loan', 'Other'] as const).map(
                    (t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Category</label>
                <select
                  value={accCategory}
                  onChange={(e) => setAccCategory(e.target.value as AccountCategory)}
                  className={INPUT_CLASS}
                >
                  {(['Personal', 'Family', 'Business'] as const).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>NetBanking User ID</label>
                <input
                  type="text"
                  value={bankingUserId}
                  onChange={(e) => setBankingUserId(e.target.value)}
                  placeholder="Customer ID"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Login Password</label>
                <div className="relative">
                  <input
                    type={showSecret ? 'text' : 'password'}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Optional"
                    className={`${INPUT_CLASS} font-mono pr-9`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((s) => !s)}
                    aria-label={showSecret ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  >
                    {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <div>
                <label className={LABEL_CLASS}>Txn Password / PIN</label>
                <input
                  type={showSecret ? 'text' : 'password'}
                  value={transactionCredential}
                  onChange={(e) => setTransactionCredential(e.target.value)}
                  placeholder="Optional"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Banking URL</label>
                <input
                  type="url"
                  value={bankingUrl}
                  onChange={(e) => setBankingUrl(e.target.value)}
                  placeholder="https://netbanking..."
                  className={INPUT_CLASS}
                />
              </div>
              <div className="col-span-2">
                <label className={LABEL_CLASS}>Notes</label>
                <textarea
                  rows={1}
                  value={accNotes}
                  onChange={(e) => setAccNotes(e.target.value)}
                  placeholder="Optional encrypted notes..."
                  className={`${INPUT_CLASS} resize-none`}
                />
              </div>
            </div>
          )}

          {/* Payment Card Fields */}
          {kind === 'card' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className={LABEL_CLASS}>Card Nickname *</label>
                <input
                  type="text"
                  required
                  value={cardNickname}
                  onChange={(e) => setCardNickname(e.target.value)}
                  placeholder="Regalia Platinum"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Cardholder Name *</label>
                <input
                  type="text"
                  required
                  value={cardholderName}
                  onChange={(e) => setCardholderName(e.target.value)}
                  placeholder="Name on card"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Card Type</label>
                <select
                  value={cardType}
                  onChange={(e) => setCardType(e.target.value as CardType)}
                  className={INPUT_CLASS}
                >
                  {(['Credit', 'Debit', 'Prepaid'] as const).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Network</label>
                <select
                  value={cardNetwork}
                  onChange={(e) => setCardNetwork(e.target.value as CardNetwork)}
                  className={INPUT_CLASS}
                >
                  {(['Visa', 'Mastercard', 'RuPay', 'Amex', 'Diners', 'Other'] as const).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className={LABEL_CLASS}>Card Number *</label>
                <input
                  type={showSecret ? 'text' : 'password'}
                  required
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  placeholder="12–19 digits"
                  inputMode="numeric"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Expiry Month (MM)</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  required
                  value={expiryMonth}
                  onChange={(e) => setExpiryMonth(e.target.value)}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Expiry Year (YYYY)</label>
                <input
                  type="number"
                  min={2024}
                  max={2099}
                  required
                  value={expiryYear}
                  onChange={(e) => setExpiryYear(e.target.value)}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>

              {/* Strict Opt-In High-Risk Consent (AUD-03) */}
              <div className="col-span-2 rounded-xl border border-amber-400/50 dark:border-amber-500/25 bg-amber-50 dark:bg-amber-500/[0.06] p-2.5 space-y-2">
                <label className="flex items-start gap-2 cursor-pointer text-[11px] text-amber-900 dark:text-amber-100 leading-snug">
                  <input
                    type="checkbox"
                    checked={highRiskConsent}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setHighRiskConsent(next);
                      if (!next) {
                        setCvv('');
                        setAtmPin('');
                      }
                    }}
                    className="mt-0.5 accent-emerald-600 dark:accent-emerald-500 shrink-0"
                  />
                  <span>
                    <ShieldAlert className="inline w-3.5 h-3.5 mr-1 text-amber-600 dark:text-amber-400" />
                    Opt in to store CVV &amp; ATM PIN (unchecking wipes both on save).
                  </span>
                </label>

                {highRiskConsent && (
                  <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                    <div>
                      <label className={LABEL_CLASS}>CVV (3–4 digits)</label>
                      <input
                        type={showSecret ? 'text' : 'password'}
                        value={cvv}
                        onChange={(e) => setCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="•••"
                        inputMode="numeric"
                        className={`${INPUT_CLASS} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>ATM PIN (4–6 digits)</label>
                      <input
                        type={showSecret ? 'text' : 'password'}
                        value={atmPin}
                        onChange={(e) => setAtmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="••••"
                        inputMode="numeric"
                        className={`${INPUT_CLASS} font-mono tabular-nums`}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="col-span-2">
                <label className={LABEL_CLASS}>Notes</label>
                <textarea
                  rows={1}
                  value={cardNotes}
                  onChange={(e) => setCardNotes(e.target.value)}
                  placeholder="Optional billing or reward notes..."
                  className={`${INPUT_CLASS} resize-none`}
                />
              </div>
            </div>
          )}

          {/* Password / ID Fields */}
          {kind === 'login' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className={LABEL_CLASS}>Service / ID Name *</label>
                <input
                  type="text"
                  required
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  placeholder="Income Tax Portal"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Category</label>
                <select
                  value={loginCategory}
                  onChange={(e) =>
                    setLoginCategory(e.target.value as PasswordRecord['category'])
                  }
                  className={INPUT_CLASS}
                >
                  {(['Login', 'Identity', 'Government ID', 'Work', 'Other'] as const).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Username / Email</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ID or email"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Password / PIN</label>
                <div className="relative">
                  <input
                    type={showSecret ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password or PIN"
                    className={`${INPUT_CLASS} font-mono pr-9`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((s) => !s)}
                    aria-label={showSecret ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  >
                    {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <div className="col-span-2">
                <label className={LABEL_CLASS}>Website URL (https://)</label>
                <input
                  type="url"
                  value={loginUrl}
                  onChange={(e) => setLoginUrl(e.target.value)}
                  placeholder="https://example.com"
                  className={INPUT_CLASS}
                />
              </div>
              <div className="col-span-2">
                <label className={LABEL_CLASS}>Notes</label>
                <textarea
                  rows={2}
                  value={loginNotes}
                  onChange={(e) => setLoginNotes(e.target.value)}
                  placeholder="Security hints or reference numbers..."
                  className={`${INPUT_CLASS} resize-none`}
                />
              </div>
            </div>
          )}

          {/* Secure Note Fields */}
          {kind === 'note' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2">
                  <label className={LABEL_CLASS}>Note Title *</label>
                  <input
                    type="text"
                    required
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Locker Key Reference"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Category</label>
                  <select
                    value={noteCategory}
                    onChange={(e) =>
                      setNoteCategory(e.target.value as SecureNoteRecord['category'])
                    }
                    className={INPUT_CLASS}
                  >
                    {(['General', 'Recovery', 'Financial', 'Personal'] as const).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className={LABEL_CLASS}>Encrypted Content</label>
                <textarea
                  rows={5}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Write sensitive information here — encrypted strictly on this device..."
                  className={`${INPUT_CLASS} font-mono text-xs leading-relaxed resize-none`}
                />
              </div>
            </div>
          )}

          {/* Built-in Cryptographic Password / PIN Generator */}
          {kind !== 'note' && (
            <div className="rounded-xl border border-emerald-500/30 dark:border-emerald-500/25 bg-emerald-50/50 dark:bg-[#090D16] p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowGenerator((g) => !g)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 dark:hover:text-emerald-200 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{showGenerator ? 'Hide' : 'Open'} Cryptographic Password / PIN Generator</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSecret((s) => !s)}
                  className="text-[11px] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  {showSecret ? 'Mask fields' : 'Reveal fields'}
                </button>
              </div>

              {showGenerator && (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center gap-1.5">
                    {(['password', 'pin'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setGenMode(m);
                          regenerate(m, genOptions, pinLength);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                          genMode === m
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200/80 dark:bg-white/[0.06] text-slate-700 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {m === 'password' ? 'Strong Password' : 'Numeric PIN'}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#0E1525] border border-slate-200 dark:border-white/[0.08] font-mono text-xs text-emerald-700 dark:text-emerald-300 break-all">
                      {generatedValue}
                    </code>
                    <button
                      type="button"
                      onClick={() => regenerate()}
                      aria-label="Regenerate value"
                      className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.1]"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={applyGenerated}
                      className="min-h-[40px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium whitespace-nowrap"
                    >
                      Use {genMode === 'pin' ? 'PIN' : 'Password'}
                    </button>
                  </div>

                  {/* Real-time Entropy Strength Meter */}
                  {(() => {
                    const entropyBits =
                      genMode === 'pin'
                        ? Math.round(pinLength * Math.log2(10))
                        : evaluatePasswordStrength(generatedValue).bits;
                    const pct = Math.min(100, Math.round((entropyBits / 128) * 100));
                    const label =
                      genMode === 'pin'
                        ? `${pinLength}-digit CSPRNG PIN`
                        : evaluatePasswordStrength(generatedValue).label;
                    const barColor =
                      entropyBits >= 80
                        ? 'bg-emerald-500'
                        : entropyBits >= 50
                          ? 'bg-cyan-500'
                          : entropyBits >= 24
                            ? 'bg-amber-500'
                            : 'bg-red-500';
                    return (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-600 dark:text-slate-400">
                            Entropy strength: <strong className="text-slate-900 dark:text-white">{label}</strong>
                          </span>
                          <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                            ~{entropyBits} bits
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-white/[0.1] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-200 ${barColor}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })()}

                  {genMode === 'password' ? (
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-700 dark:text-slate-300">
                      <label className="flex items-center gap-2">
                        <span>Length: {genOptions.length}</span>
                        <input
                          type="range"
                          min={12}
                          max={40}
                          value={genOptions.length}
                          onChange={(e) => {
                            const next = { ...genOptions, length: Number(e.target.value) };
                            setGenOptions(next);
                            regenerate('password', next, pinLength);
                          }}
                          className="accent-emerald-600 dark:accent-emerald-500 w-24"
                        />
                      </label>
                      {(
                        [
                          ['uppercase', 'A-Z'],
                          ['lowercase', 'a-z'],
                          ['digits', '0-9'],
                          ['symbols', '!@#'],
                        ] as const
                      ).map(([key, label]) => (
                        <label key={key} className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={genOptions[key]}
                            onChange={(e) => {
                              const next = { ...genOptions, [key]: e.target.checked };
                              if (
                                next.uppercase ||
                                next.lowercase ||
                                next.digits ||
                                next.symbols
                              ) {
                                setGenOptions(next);
                                regenerate('password', next, pinLength);
                              }
                            }}
                            className="accent-emerald-600 dark:accent-emerald-500"
                          />
                          <span className="font-mono">{label}</span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300">
                      <span>Digits:</span>
                      {([4, 6, 8] as const).map((len) => (
                        <button
                          key={len}
                          type="button"
                          onClick={() => {
                            setPinLength(len);
                            regenerate('pin', genOptions, len);
                          }}
                          className={`px-2.5 py-1 rounded-md font-mono transition-colors ${
                            pinLength === len
                              ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-600/40 dark:border-emerald-500/40'
                              : 'bg-slate-200/80 dark:bg-white/[0.05] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
                          }`}
                        >
                          {len}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-2.5 border-t border-slate-200 dark:border-white/[0.08]">
            <button
              type="button"
              onClick={handleRequestClose}
              disabled={busy}
              className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-white/[0.12] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[40px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              {busy ? 'Encrypting & Saving...' : isEdit ? 'Save Encrypted Changes' : 'Seal in Vault'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
