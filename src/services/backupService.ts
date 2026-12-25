import {
  VaultPayloadSchema,
  type BankAccountRecord,
  type CardRecord,
  type EncryptedVaultEnvelope,
  type VaultPayload,
} from '../types/vault';
import { validateEnvelopeStructure } from './cryptoService';

const MAX_BACKUP_FILE_BYTES = 10 * 1024 * 1024; // 10 MB hard cap (T-08)

export interface SafeShareFieldSelection {
  bankName: boolean;
  accountHolderName: boolean;
  accountNumber: boolean;
  ifscCode: boolean;
  branchName: boolean;
  accountType: boolean;
  internetBankingUrl: boolean;
}

export const DEFAULT_SAFE_SHARE_SELECTION: SafeShareFieldSelection = {
  bankName: true,
  accountHolderName: true,
  accountNumber: true,
  ifscCode: true,
  branchName: true,
  accountType: false,
  internetBankingUrl: false,
};

/**
 * Generates a strictly sanitized account summary for Safe Share (PROD-007).
 * NEVER includes loginPassword, transactionCredential, bankingUserId, customerId,
 * registeredPhone, notes, full card numbers, CVVs, card PINs, or recovery secrets.
 */
export function buildSafeShareSummary(
  account: BankAccountRecord,
  selection: SafeShareFieldSelection
): string {
  const lines: string[] = [];
  if (selection.bankName && account.bankName) {
    lines.push(`Bank: ${account.bankName}`);
  }
  if (selection.accountHolderName && account.accountHolderName) {
    lines.push(`Account Holder: ${account.accountHolderName}`);
  }
  if (selection.accountNumber && account.accountNumber) {
    lines.push(`Account Number: ${account.accountNumber}`);
  }
  if (selection.ifscCode && account.ifscCode) {
    lines.push(`IFSC Code: ${account.ifscCode}`);
  }
  if (selection.branchName && account.branchName) {
    lines.push(`Branch: ${account.branchName}`);
  }
  if (selection.accountType && account.accountType) {
    lines.push(`Account Type: ${account.accountType}`);
  }
  if (selection.internetBankingUrl && account.internetBankingUrl) {
    lines.push(`Official Portal: ${account.internetBankingUrl}`);
  }
  return lines.join('\n');
}

export function triggerEncryptedBackupDownload(envelope: EncryptedVaultEnvelope): string {
  const now = new Date();
  const stamp = now.toISOString().replace(/[:T]/g, '-').slice(0, 16);
  const filename = `z-secure-backup-${stamp}.zsecure`;
  const blob = new Blob([JSON.stringify(envelope, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}

export async function parseAndValidateBackupFile(file: File): Promise<EncryptedVaultEnvelope> {
  if (file.size > MAX_BACKUP_FILE_BYTES) {
    throw new Error('Backup file exceeds the 10 MB maximum size limit.');
  }
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Selected file is not valid JSON.');
  }
  return validateEnvelopeStructure(parsed);
}

export interface CardExpiryReminder {
  cardId: string;
  nickname: string;
  network: string;
  last4: string;
  expiryLabel: string;
  daysRemaining: number;
  isExpired: boolean;
}

/**
 * Computes privacy-preserving card expiry reminders using strictly non-secret metadata
 * (nickname, network, last 4 digits, MM/YY). Never exposes full card numbers, CVV, or PIN.
 */
export function computeCardExpiryReminders(
  cards: CardRecord[],
  thresholdDays = 60,
  now = new Date()
): CardExpiryReminder[] {
  const reminders: CardExpiryReminder[] = [];
  for (const card of cards) {
    if (card.isArchived) continue;
    // Card expires at end of expiryMonth
    const expiryEnd = new Date(card.expiryYear, card.expiryMonth, 0, 23, 59, 59);
    const diffMs = expiryEnd.getTime() - now.getTime();
    const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    if (daysRemaining <= thresholdDays) {
      reminders.push({
        cardId: card.id,
        nickname: card.nickname,
        network: card.network,
        last4: card.last4,
        expiryLabel: `${String(card.expiryMonth).padStart(2, '0')}/${String(card.expiryYear).slice(-2)}`,
        daysRemaining,
        isExpired: daysRemaining < 0,
      });
    }
  }
  return reminders.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

export function maskAccountNumber(num: string): string {
  const clean = num.replace(/\s+/g, '');
  if (clean.length <= 4) return '••••';
  return `•••• ${clean.slice(-4)}`;
}

export function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return 'Unavailable';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let val = bytes / 1024;
  let u = 0;
  while (val >= 1024 && u < units.length - 1) {
    val /= 1024;
    u++;
  }
  return `${val.toFixed(1)} ${units[u]}`;
}

export interface VaultMergeSummary {
  addedAccounts: number;
  updatedAccountsFromIncoming: number;
  keptLocalAccounts: number;
  addedCards: number;
  updatedCardsFromIncoming: number;
  keptLocalCards: number;
  addedLogins?: number;
  updatedLoginsFromIncoming?: number;
  keptLocalLogins?: number;
  addedNotes?: number;
  updatedNotesFromIncoming?: number;
  keptLocalNotes?: number;
  totalAccounts: number;
  totalCards: number;
  totalLogins?: number;
  totalNotes?: number;
}

function mergeRecordCollection<T extends { id: string; updatedAt: string }>(
  localItems: T[],
  incomingItems: T[]
): {
  merged: T[];
  addedFromIncoming: number;
  updatedFromIncoming: number;
  keptLocal: number;
} {
  const byId = new Map<string, T>();
  for (const item of localItems) {
    byId.set(item.id, item);
  }

  let addedFromIncoming = 0;
  let updatedFromIncoming = 0;
  let keptLocal = localItems.length;

  for (const incoming of incomingItems) {
    const existing = byId.get(incoming.id);
    if (!existing) {
      byId.set(incoming.id, incoming);
      addedFromIncoming++;
    } else {
      const existingTs = Date.parse(existing.updatedAt) || 0;
      const incomingTs = Date.parse(incoming.updatedAt) || 0;
      if (incomingTs > existingTs) {
        byId.set(incoming.id, incoming);
        updatedFromIncoming++;
        keptLocal = Math.max(0, keptLocal - 1);
      }
    }
  }

  const merged = Array.from(byId.values()).sort((a, b) =>
    (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')
  );

  return { merged, addedFromIncoming, updatedFromIncoming, keptLocal };
}

/**
 * Deterministically merges an incoming VaultPayload (from Drive conflict or .zsecure backup)
 * into the active local VaultPayload without dropping unique records from either side.
 * Records sharing an `id` keep whichever version has the newer `updatedAt` timestamp
 * (ties keep local). Re-validates through VaultPayloadSchema to enforce all invariants.
 */
export function mergeVaultPayloads(
  local: VaultPayload,
  incoming: VaultPayload
): { merged: VaultPayload; summary: VaultMergeSummary } {
  const accResult = mergeRecordCollection(local.accounts, incoming.accounts);
  const cardResult = mergeRecordCollection(local.cards, incoming.cards);
  const loginResult = mergeRecordCollection(local.logins ?? [], incoming.logins ?? []);
  const noteResult = mergeRecordCollection(local.notes ?? [], incoming.notes ?? []);

  const recentMap = new Map<string, VaultPayload['recentlyAccessed'][number]>();
  for (const entry of [...local.recentlyAccessed, ...incoming.recentlyAccessed]) {
    const key = `${entry.itemType}:${entry.itemId}`;
    const existing = recentMap.get(key);
    if (!existing || (Date.parse(entry.accessedAt) || 0) > (Date.parse(existing.accessedAt) || 0)) {
      recentMap.set(key, entry);
    }
  }
  const recentlyAccessed = Array.from(recentMap.values())
    .sort((a, b) => b.accessedAt.localeCompare(a.accessedAt))
    .slice(0, 10);

  const merged = VaultPayloadSchema.parse({
    ...local,
    updatedAt: new Date().toISOString(),
    accounts: accResult.merged,
    cards: cardResult.merged,
    logins: loginResult.merged,
    notes: noteResult.merged,
    recentlyAccessed,
  });

  return {
    merged,
    summary: {
      addedAccounts: accResult.addedFromIncoming,
      updatedAccountsFromIncoming: accResult.updatedFromIncoming,
      keptLocalAccounts: accResult.keptLocal,
      addedCards: cardResult.addedFromIncoming,
      updatedCardsFromIncoming: cardResult.updatedFromIncoming,
      keptLocalCards: cardResult.keptLocal,
      addedLogins: loginResult.addedFromIncoming,
      updatedLoginsFromIncoming: loginResult.updatedFromIncoming,
      keptLocalLogins: loginResult.keptLocal,
      addedNotes: noteResult.addedFromIncoming,
      updatedNotesFromIncoming: noteResult.updatedFromIncoming,
      keptLocalNotes: noteResult.keptLocal,
      totalAccounts: merged.accounts.length,
      totalCards: merged.cards.length,
      totalLogins: merged.logins.length,
      totalNotes: merged.notes.length,
    },
  };
}

