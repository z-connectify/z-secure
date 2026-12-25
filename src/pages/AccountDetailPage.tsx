import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  Check,
  Copy,
  CopyPlus,
  CreditCard,
  ExternalLink,
  Pencil,
  Share2,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { ConfirmModal, SensitiveFieldRow } from '../components/CommonUI';
import { WalletBankCard, WalletPaymentCard } from '../components/WalletCards';
import {
  buildSafeShareSummary,
  DEFAULT_SAFE_SHARE_SELECTION,
  maskAccountNumber,
  type SafeShareFieldSelection,
} from '../services/backupService';

export const AccountDetailPage: React.FC = () => {
  const { id } = useParams();
  const { vaultPayload, commitVaultUpdate, copySensitiveWithAutoClear, notify } = useVault();
  const navigate = useNavigate();

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showSafeShare, setShowSafeShare] = useState(false);
  const [shareSelection, setShareSelection] = useState<SafeShareFieldSelection>(
    DEFAULT_SAFE_SHARE_SELECTION
  );
  const [copiedSafeShare, setCopiedSafeShare] = useState(false);

  useEffect(() => {
    if (!showSafeShare) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSafeShare(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showSafeShare]);

  const account = useMemo(
    () => vaultPayload?.accounts.find((a) => a.id === id) ?? null,
    [id, vaultPayload?.accounts]
  );

  const linkedCards = useMemo(
    () => (vaultPayload?.cards ?? []).filter((c) => c.linkedAccountId === id && !c.isArchived),
    [id, vaultPayload?.cards]
  );

  if (!account) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#10141D] p-8 text-center">
        <p className="font-display font-semibold">Bank account not found</p>
        <Link
          to="/vault"
          className="mt-4 inline-flex items-center gap-1.5 text-sm text-emerald-600 dark:text-emerald-400 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Return to Vault
        </Link>
      </div>
    );
  }

  const safeShareText = buildSafeShareSummary(account, shareSelection);

  const handleToggleFavorite = async () => {
    await commitVaultUpdate((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === account.id ? { ...a, isFavorite: !a.isFavorite, updatedAt: new Date().toISOString() } : a
      ),
    }));
  };

  const handleToggleArchive = async () => {
    await commitVaultUpdate((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === account.id ? { ...a, isArchived: !a.isArchived, updatedAt: new Date().toISOString() } : a
      ),
    }));
    notify(account.isArchived ? 'Account restored from archive.' : 'Account archived.', 'info');
  };

  const handleDuplicate = async () => {
    const now = new Date().toISOString();
    const dupId = crypto.randomUUID();
    await commitVaultUpdate((prev) => ({
      ...prev,
      accounts: [
        {
          ...account,
          id: dupId,
          nickname: `${account.nickname || account.bankName} (Copy)`,
          isFavorite: false,
          createdAt: now,
          updatedAt: now,
        },
        ...prev.accounts,
      ],
    }));
    notify('Account duplicated.', 'success');
    navigate(`/vault/accounts/${dupId}/edit`);
  };

  const handleDelete = async () => {
    await commitVaultUpdate((prev) => ({
      ...prev,
      accounts: prev.accounts.filter((a) => a.id !== account.id),
      cards: prev.cards.map((c) =>
        c.linkedAccountId === account.id ? { ...c, linkedAccountId: null } : c
      ),
    }));
    setShowDeleteConfirm(false);
    notify('Bank account deleted from vault.', 'info');
    navigate('/vault', { replace: true });
  };

  const handleCopySafeShare = async () => {
    if (!safeShareText) return;
    await navigator.clipboard.writeText(safeShareText);
    setCopiedSafeShare(true);
    notify('Sanitized account summary copied (passwords & credentials excluded).', 'success');
    window.setTimeout(() => setCopiedSafeShare(false), 2000);
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/vault"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Vault
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleToggleFavorite()}
            className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs font-medium"
          >
            <Star
              className={`w-3.5 h-3.5 ${account.isFavorite ? 'fill-amber-400 text-amber-400' : ''}`}
            />
            {account.isFavorite ? 'Favorited' : 'Favorite'}
          </button>
          <button
            type="button"
            onClick={() => setShowSafeShare(true)}
            className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
          >
            <Share2 className="w-3.5 h-3.5" />
            Safe Share
          </button>
          <Link
            to={`/vault/accounts/${account.id}/edit`}
            className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs font-medium"
          >
            <Pencil className="w-3.5 h-3.5" />
            Edit
          </Link>
          <button
            type="button"
            onClick={() => void handleDuplicate()}
            className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs font-medium"
          >
            <CopyPlus className="w-3.5 h-3.5" />
            Duplicate
          </button>
          <button
            type="button"
            onClick={() => void handleToggleArchive()}
            className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-[10px] border border-slate-200 dark:border-white/10 text-xs font-medium"
          >
            <Archive className="w-3.5 h-3.5" />
            {account.isArchived ? 'Unarchive' : 'Archive'}
          </button>
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-[10px] border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-xs font-medium"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>
      </div>

      {/* Top Split: Wallet Card + Quick Metadata */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5">
          <WalletBankCard account={account} />
          {account.internetBankingUrl && (
            <a
              href={account.internetBankingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 w-full min-h-[46px] px-4 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/90 dark:bg-[#11131C]/85 backdrop-blur-xl text-sm font-medium hover:border-emerald-500/45 transition-colors"
            >
              <span>Open Official Internet Banking</span>
              <ExternalLink className="w-4 h-4 text-emerald-500" />
            </a>
          )}
        </div>

        {/* Sensitive Credentials Bento Card */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200/90 dark:border-white/[0.09] bg-white/90 dark:bg-[#11131C]/85 backdrop-blur-xl p-5 sm:p-6 shadow-[0_10px_32px_rgba(15,23,42,0.05)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.45)]">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-white/8">
            <h2 className="font-display text-base font-semibold">Account &amp; Access Credentials</h2>
            <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300">
              {account.category} · {account.accountType}
            </span>
          </div>

          <div className="mt-1">
            <div className="py-3 border-b border-slate-200/80 dark:border-white/8 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Account Holder</p>
                <p className="mt-0.5 text-sm font-medium">{account.accountHolderName}</p>
              </div>
              {account.branchName && (
                <div className="text-right">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Branch</p>
                  <p className="mt-0.5 text-sm">{account.branchName}</p>
                </div>
              )}
            </div>

            <SensitiveFieldRow
              label="Account Number"
              value={account.accountNumber}
              maskedPreview={maskAccountNumber(account.accountNumber)}
              onCopy={(l, v) => void copySensitiveWithAutoClear(l, v)}
            />
            {account.ifscCode && (
              <div className="py-3.5 border-b border-slate-200/80 dark:border-white/8 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">IFSC Code</p>
                  <p className="mt-0.5 font-mono text-sm font-medium">{account.ifscCode}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void copySensitiveWithAutoClear('IFSC Code', account.ifscCode)}
                  aria-label="Copy IFSC Code"
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-[10px] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
            )}
            <SensitiveFieldRow
              label="Customer ID / CIF"
              value={account.customerId}
              onCopy={(l, v) => void copySensitiveWithAutoClear(l, v)}
            />
            <SensitiveFieldRow
              label="Banking User ID"
              value={account.bankingUserId}
              onCopy={(l, v) => void copySensitiveWithAutoClear(l, v)}
            />
            <SensitiveFieldRow
              label="Login Password"
              value={account.loginPassword}
              onCopy={(l, v) => void copySensitiveWithAutoClear(l, v)}
            />
            <SensitiveFieldRow
              label="Transaction Password / Credential"
              value={account.transactionCredential}
              onCopy={(l, v) => void copySensitiveWithAutoClear(l, v)}
            />
            <SensitiveFieldRow
              label="Registered Phone"
              value={account.registeredPhone}
              onCopy={(l, v) => void copySensitiveWithAutoClear(l, v)}
            />
          </div>

          {account.notes && (
            <div className="mt-4 pt-4 border-t border-slate-200/80 dark:border-white/8">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Notes</p>
              <p className="mt-1.5 text-sm whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                {account.notes}
              </p>
            </div>
          )}

          <div className="mt-4 pt-4 border-t border-slate-200/80 dark:border-white/8 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              {account.tags.length > 0 ? `Tags: ${account.tags.join(' · ')}` : 'No tags'}
            </span>
            <span className="tabular-nums">
              Updated {new Date(account.updatedAt).toLocaleDateString()}
            </span>
          </div>
        </div>
      </div>

      {/* Linked Debit & Credit Cards */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold">Linked Debit &amp; Credit Cards</h2>
          <Link
            to={`/vault/cards/new?accountId=${account.id}`}
            className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
          >
            <CreditCard className="w-3.5 h-3.5" />
            Add Linked Card
          </Link>
        </div>

        {linkedCards.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No cards linked to this bank account yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {linkedCards.map((card) => (
              <WalletPaymentCard
                key={card.id}
                card={card}
                onClick={() => navigate(`/vault/cards/${card.id}/edit`)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Safe Share Modal (PROD-007) */}
      {showSafeShare && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="safe-share-title"
          onClick={() => setShowSafeShare(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] sm:max-w-[480px] rounded-2xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0E1525] shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-white/[0.08] flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <h3 id="safe-share-title" className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                    Safe Share Account Summary
                  </h3>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  Passwords, PINs, user IDs, cards, CVVs, and notes are strictly excluded.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSafeShare(false)}
                aria-label="Close Safe Share"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.07] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] p-4 sm:p-5 space-y-3">
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {(
                  [
                    ['bankName', 'Bank Name'],
                    ['accountHolderName', 'Account Holder'],
                    ['accountNumber', 'Account Number'],
                    ['ifscCode', 'IFSC Code'],
                    ['branchName', 'Branch Name'],
                    ['accountType', 'Account Type'],
                    ['internetBankingUrl', 'Official Portal URL'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/[0.1] px-2.5 py-2 cursor-pointer text-slate-700 dark:text-slate-200"
                  >
                    <input
                      type="checkbox"
                      checked={shareSelection[key]}
                      onChange={(e) =>
                        setShareSelection((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="rounded border-slate-300 accent-emerald-600 shrink-0"
                    />
                    <span className="truncate">{label}</span>
                  </label>
                ))}
              </div>

              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Review exact output before copying
                </p>
                <pre className="rounded-xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090D16] p-3 font-mono text-[11px] whitespace-pre-wrap text-slate-800 dark:text-slate-200 min-h-[88px]">
                  {safeShareText || 'Select at least one field above.'}
                </pre>
              </div>
            </div>

            <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowSafeShare(false)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-white/[0.12] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                Close
              </button>
              <button
                type="button"
                disabled={!safeShareText}
                onClick={() => void handleCopySafeShare()}
                className="min-h-[40px] px-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-45"
              >
                {copiedSafeShare ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedSafeShare ? 'Copied' : 'Copy Safe Summary'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={showDeleteConfirm}
        title={`Delete ${account.nickname || account.bankName}?`}
        description="This permanently removes this bank account record from your encrypted vault and syncs the deletion to Google Drive (a prior encrypted snapshot remains in Drive backups)."
        confirmLabel="Delete Account"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setShowDeleteConfirm(false)}
      />
    </div>
  );
};
