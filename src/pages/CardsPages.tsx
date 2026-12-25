import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CreditCard,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { BANK_CARD_THEMES } from '../data/indianBanks';
import { WalletPaymentCard } from '../components/WalletCards';
import { ConfirmModal, SensitiveFieldRow } from '../components/CommonUI';
import {
  CardRecordSchema,
  type CardNetwork,
  type CardRecord,
  type CardType,
} from '../types/vault';

export const CardsListPage: React.FC = () => {
  const { vaultPayload, copySensitiveWithAutoClear, recordItemAccess } = useVault();
  const navigate = useNavigate();
  const [selectedCard, setSelectedCard] = useState<CardRecord | null>(null);

  const cards = (vaultPayload?.cards ?? []).filter((c) => !c.isArchived);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold">Debit &amp; Credit Cards</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Card numbers are stored encrypted and masked by default. High-risk CVV and ATM PIN
            fields are excluded unless explicitly opted in.
          </p>
        </div>
        <Link
          to="/vault/cards/new"
          className="min-h-[44px] px-4 inline-flex items-center gap-1.5 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Card
        </Link>
      </div>

      {cards.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#10141D] p-10 text-center">
          <CreditCard className="w-8 h-8 text-emerald-500 mx-auto" />
          <h3 className="mt-4 font-display text-base font-semibold">No cards saved yet</h3>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Store debit, credit, or prepaid cards linked to a bank account or independently.
          </p>
          <Link
            to="/vault/cards/new"
            className="mt-5 min-h-[44px] px-5 inline-flex items-center gap-2 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            Add Your First Card
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {cards.map((card) => (
            <WalletPaymentCard
              key={card.id}
              card={card}
              onClick={() => {
                recordItemAccess('card', card.id);
                setSelectedCard(card);
              }}
            />
          ))}
        </div>
      )}

      {/* Masked Card Credential Inspection Modal */}
      {selectedCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="inspect-card-title"
          onClick={() => setSelectedCard(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] max-h-[92dvh] rounded-2xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0E1525] shadow-2xl overflow-hidden flex flex-col p-4 sm:p-5"
          >
            <div className="flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 id="inspect-card-title" className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                  {selectedCard.nickname}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {selectedCard.cardType} · {selectedCard.network} · {selectedCard.cardholderName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCard(null)}
                aria-label="Close card details"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.07] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3 flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
              <SensitiveFieldRow
                label="Card Number"
                value={selectedCard.cardNumber}
                maskedPreview={`•••• •••• •••• ${selectedCard.last4}`}
                onCopy={(l, v) => void copySensitiveWithAutoClear(l, v)}
              />
              <div className="py-3 border-b border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between text-sm">
                <span className="text-xs text-slate-500 dark:text-slate-400">Expiry</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {String(selectedCard.expiryMonth).padStart(2, '0')}/{selectedCard.expiryYear}
                </span>
              </div>
              {selectedCard.cvv && (
                <SensitiveFieldRow
                  label="CVV (Opt-In High Risk)"
                  value={selectedCard.cvv}
                  maskedPreview="•••"
                  onCopy={(l, v) => void copySensitiveWithAutoClear(l, v)}
                />
              )}
              {selectedCard.atmPin && (
                <SensitiveFieldRow
                  label="ATM PIN (Opt-In High Risk)"
                  value={selectedCard.atmPin}
                  maskedPreview="••••"
                  onCopy={(l, v) => void copySensitiveWithAutoClear(l, v)}
                />
              )}
              {selectedCard.notes && (
                <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                  {selectedCard.notes}
                </p>
              )}
            </div>

            <div className="mt-4 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedCard(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-white/[0.12] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const cid = selectedCard.id;
                  setSelectedCard(null);
                  navigate(`/vault/cards/${cid}/edit`);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
              >
                Edit Card
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const CardFormPage: React.FC = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { vaultPayload, commitVaultUpdate, notify } = useVault();
  const navigate = useNavigate();

  const existing = useMemo(
    () => (id ? vaultPayload?.cards.find((c) => c.id === id) ?? null : null),
    [id, vaultPayload?.cards]
  );

  const [linkedAccountId, setLinkedAccountId] = useState<string>(
    existing?.linkedAccountId ?? searchParams.get('accountId') ?? ''
  );
  const [cardholderName, setCardholderName] = useState(existing?.cardholderName ?? '');
  const [nickname, setNickname] = useState(existing?.nickname ?? '');
  const [cardType, setCardType] = useState<CardType>(existing?.cardType ?? 'Debit');
  const [network, setNetwork] = useState<CardNetwork>(existing?.network ?? 'Visa');
  const [cardNumber, setCardNumber] = useState(existing?.cardNumber ?? '');
  const [expiryMonth, setExpiryMonth] = useState(existing?.expiryMonth ?? 12);
  const [expiryYear, setExpiryYear] = useState(existing?.expiryYear ?? 2029);
  const [cardThemeColor, setCardThemeColor] = useState(existing?.cardThemeColor ?? 'royal');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [isFavorite] = useState(existing?.isFavorite ?? false);

  // High-risk CVV/PIN strictly excluded by default unless user explicitly opts in
  const [optInHighRisk, setOptInHighRisk] = useState(
    Boolean(existing?.highRiskConsentAccepted && (existing?.cvv || existing?.atmPin))
  );
  const [cvv, setCvv] = useState(existing?.cvv ?? '');
  const [atmPin, setAtmPin] = useState(existing?.atmPin ?? '');

  const [showDelete, setShowDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanDigits = cardNumber.replace(/\D+/g, '');
  const previewLast4 = cleanDigits.length >= 4 ? cleanDigits.slice(-4) : '0000';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const digits = cardNumber.replace(/\D+/g, '');
    if (digits.length < 12 || digits.length > 19) {
      setError('Card number must contain between 12 and 19 digits.');
      return;
    }

    const now = new Date().toISOString();
    const candidate: CardRecord = {
      id: existing?.id ?? crypto.randomUUID(),
      linkedAccountId: linkedAccountId || null,
      cardholderName: cardholderName.trim(),
      nickname: nickname.trim(),
      cardType,
      network,
      cardNumber: digits,
      last4: digits.slice(-4),
      expiryMonth: Number(expiryMonth),
      expiryYear: Number(expiryYear),
      highRiskConsentAccepted: optInHighRisk,
      cvv: optInHighRisk && cvv.trim() ? cvv.trim() : null,
      atmPin: optInHighRisk && atmPin.trim() ? atmPin.trim() : null,
      cardThemeColor,
      notes,
      isFavorite,
      isArchived: existing?.isArchived ?? false,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    const parsed = CardRecordSchema.safeParse(candidate);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid card fields.');
      return;
    }

    setBusy(true);
    try {
      await commitVaultUpdate((prev) => ({
        ...prev,
        cards: existing
          ? prev.cards.map((c) => (c.id === existing.id ? parsed.data : c))
          : [parsed.data, ...prev.cards],
      }));
      notify(existing ? 'Card updated and encrypted.' : 'Card saved and encrypted.', 'success');
      navigate('/vault/cards', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save card.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!existing) return;
    await commitVaultUpdate((prev) => ({
      ...prev,
      cards: prev.cards.filter((c) => c.id !== existing.id),
    }));
    setShowDelete(false);
    notify('Card removed from vault.', 'info');
    navigate('/vault/cards', { replace: true });
  };

  const inputClass =
    'mt-1.5 w-full min-h-[44px] rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] px-3.5 text-sm text-slate-900 dark:text-white';

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/vault/cards"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Cards
        </Link>
        {existing && (
          <button
            type="button"
            onClick={() => setShowDelete(true)}
            className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-[10px] border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-medium"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete Card
          </button>
        )}
      </div>

      {/* Live Preview */}
      <div className="max-w-sm">
        <WalletPaymentCard
          card={{
            id: 'preview',
            linkedAccountId: null,
            cardholderName: cardholderName || 'CARDHOLDER NAME',
            nickname: nickname || 'Card Nickname',
            cardType,
            network,
            cardNumber: cleanDigits || '0000000000000000',
            last4: previewLast4,
            expiryMonth,
            expiryYear,
            highRiskConsentAccepted: false,
            cvv: null,
            atmPin: null,
            cardThemeColor,
            notes: '',
            isFavorite,
            isArchived: false,
            createdAt: '',
            updatedAt: '',
          }}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Card Nickname *
            </label>
            <input
              type="text"
              required
              maxLength={60}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="e.g., Platinum Travel Card"
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Cardholder Name *
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={cardholderName}
              onChange={(e) => setCardholderName(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Card Type
            </label>
            <select
              value={cardType}
              onChange={(e) => setCardType(e.target.value as CardType)}
              className={inputClass}
            >
              <option value="Debit">Debit</option>
              <option value="Credit">Credit</option>
              <option value="Prepaid">Prepaid</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Network
            </label>
            <select
              value={network}
              onChange={(e) => setNetwork(e.target.value as CardNetwork)}
              className={inputClass}
            >
              {(['Visa', 'Mastercard', 'RuPay', 'Amex', 'Diners', 'Other'] as const).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Linked Bank Account (Optional)
            </label>
            <select
              value={linkedAccountId}
              onChange={(e) => setLinkedAccountId(e.target.value)}
              className={inputClass}
            >
              <option value="">Standalone Card (Not Linked)</option>
              {(vaultPayload?.accounts ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nickname || a.bankName} — {a.bankName}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Card Number * (Stored Encrypted, Masked on Display)
            </label>
            <input
              type="text"
              required
              autoComplete="off"
              inputMode="numeric"
              value={cardNumber}
              onChange={(e) => setCardNumber(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Expiry Month (1–12) *
            </label>
            <input
              type="number"
              min={1}
              max={12}
              required
              value={expiryMonth}
              onChange={(e) => setExpiryMonth(Number(e.target.value))}
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Expiry Year *
            </label>
            <input
              type="number"
              min={2024}
              max={2099}
              required
              value={expiryYear}
              onChange={(e) => setExpiryYear(Number(e.target.value))}
              className={`${inputClass} font-mono`}
            />
          </div>
        </div>

        {/* Theme Picker */}
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
            Card Theme
          </label>
          <div className="flex flex-wrap gap-2">
            {Object.entries(BANK_CARD_THEMES).map(([k, t]) => (
              <button
                key={k}
                type="button"
                onClick={() => setCardThemeColor(k)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium border ${
                  cardThemeColor === k
                    ? 'border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* High-Risk Optional CVV & ATM PIN Gate (Excluded by Default) */}
        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/8 p-5 space-y-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed text-amber-900 dark:text-amber-200">
              <p className="font-semibold">High-Risk Card Fields (CVV &amp; ATM PIN) — Excluded by Default</p>
              <p className="mt-1">
                Storing CVV or ATM PINs significantly increases fraud impact if your device or vault
                key is compromised. z-secure is a personal encrypted credential vault and is{' '}
                <strong>not PCI DSS certified</strong>.
              </p>
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-xs font-medium text-slate-900 dark:text-slate-100 cursor-pointer">
            <input
              type="checkbox"
              checked={optInHighRisk}
              onChange={(e) => {
                setOptInHighRisk(e.target.checked);
                if (!e.target.checked) {
                  setCvv('');
                  setAtmPin('');
                }
              }}
              className="mt-0.5 rounded border-slate-300 text-amber-600"
            />
            <span>I understand the risk and explicitly opt in to store CVV or ATM PIN for this card</span>
          </label>

          {optInHighRisk && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  CVV (3–4 digits, optional)
                </label>
                <input
                  type="password"
                  maxLength={4}
                  inputMode="numeric"
                  autoComplete="off"
                  value={cvv}
                  onChange={(e) => setCvv(e.target.value.replace(/\D+/g, ''))}
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  ATM PIN (4–6 digits, optional)
                </label>
                <input
                  type="password"
                  maxLength={6}
                  inputMode="numeric"
                  autoComplete="off"
                  value={atmPin}
                  onChange={(e) => setAtmPin(e.target.value.replace(/\D+/g, ''))}
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>
          )}
        </section>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Card Notes
          </label>
          <textarea
            rows={2}
            maxLength={1000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-1.5 w-full rounded-[10px] border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#161C28] p-3 text-sm"
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-white/8">
          <Link
            to="/vault/cards"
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
            {busy ? 'Encrypting...' : existing ? 'Save Card' : 'Add Card'}
          </button>
        </div>
      </form>

      <ConfirmModal
        open={showDelete}
        title={`Delete ${existing?.nickname ?? 'this card'}?`}
        description="This permanently removes the card from your encrypted vault."
        confirmLabel="Delete Card"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setShowDelete(false)}
      />
    </div>
  );
};
