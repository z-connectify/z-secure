import type {
  BankAccountRecord,
  CardRecord,
  EncryptedVaultEnvelope,
  PasswordRecord,
  VaultPayload,
} from '../types/vault';
import { computeCardExpiryReminders } from '../services/backupService';

export interface PasswordStrengthResult {
  bits: number;
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Very Weak' | 'Weak' | 'Fair' | 'Strong' | 'Very Strong';
}

export interface VaultHealthIssue {
  id: string;
  severity: 'warning' | 'danger' | 'info';
  title: string;
  detail: string;
  action: 'logins' | 'cards' | 'recovery' | 'accounts';
}

export interface VaultHealthReport {
  score: number;
  grade: 'Strong' | 'Good' | 'Needs Attention';
  tone: 'emerald' | 'amber' | 'red';
  weakPasswordCount: number;
  reusedPasswordCount: number;
  expiringCardCount: number;
  recoveryEnabled: boolean;
  totalItems: number;
  issues: VaultHealthIssue[];
}

/**
 * Estimates character-pool entropy in bits strictly in browser RAM.
 * Applies a small penalty for obvious repeated characters or sequences.
 */
export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const value = password ?? '';
  if (!value.length) {
    return { bits: 0, score: 0, label: 'Very Weak' };
  }

  let pool = 0;
  if (/[a-z]/.test(value)) pool += 26;
  if (/[A-Z]/.test(value)) pool += 26;
  if (/[0-9]/.test(value)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(value)) pool += 32;

  const baseBits = value.length * Math.log2(Math.max(pool, 2));
  const uniqueRatio = new Set(value).size / value.length;
  const repetitionPenalty = uniqueRatio < 0.5 ? 0.72 : uniqueRatio < 0.75 ? 0.88 : 1;
  const bits = Math.round(baseBits * repetitionPenalty);

  if (bits < 28 || value.length < 6) return { bits, score: 0, label: 'Very Weak' };
  if (bits < 45 || value.length < 9) return { bits, score: 1, label: 'Weak' };
  if (bits < 62 || value.length < 12) return { bits, score: 2, label: 'Fair' };
  if (bits < 84) return { bits, score: 3, label: 'Strong' };
  return { bits, score: 4, label: 'Very Strong' };
}

/**
 * Computes a privacy-preserving 0–100 Vault Security Health report strictly in RAM.
 * Never logs, transmits, or exposes any secret values—only aggregate counts.
 */
export function computeVaultHealthReport(
  payload: VaultPayload | null,
  envelope: EncryptedVaultEnvelope | null
): VaultHealthReport {
  const accounts: BankAccountRecord[] = payload?.accounts?.filter((a) => !a.isArchived) ?? [];
  const cards: CardRecord[] = payload?.cards?.filter((c) => !c.isArchived) ?? [];
  const logins: PasswordRecord[] = payload?.logins ?? [];
  const notes = payload?.notes ?? [];
  const totalItems = accounts.length + cards.length + logins.length + notes.length;

  const recoveryEnabled = Boolean(envelope && !envelope.paranoidMode && envelope.wrappers.recovery);

  const secretOccurrences = new Map<string, number>();
  let weakPasswordCount = 0;

  for (const login of logins) {
    if (!login.password) continue;
    const strength = evaluatePasswordStrength(login.password);
    if (strength.score <= 1) weakPasswordCount += 1;
    secretOccurrences.set(login.password, (secretOccurrences.get(login.password) ?? 0) + 1);
  }

  for (const acc of accounts) {
    if (!acc.loginPassword) continue;
    const strength = evaluatePasswordStrength(acc.loginPassword);
    if (strength.score <= 1) weakPasswordCount += 1;
    secretOccurrences.set(acc.loginPassword, (secretOccurrences.get(acc.loginPassword) ?? 0) + 1);
  }

  let reusedPasswordCount = 0;
  for (const count of secretOccurrences.values()) {
    if (count > 1) reusedPasswordCount += count;
  }

  const reminderDays = payload?.settings?.expiryReminderDays ?? 60;
  const expiringCards = computeCardExpiryReminders(cards, reminderDays);
  const expiringCardCount = expiringCards.length;

  let score = 100;
  const issues: VaultHealthIssue[] = [];

  if (!recoveryEnabled && envelope) {
    score -= 20;
    issues.push({
      id: 'recovery-disabled',
      severity: 'warning',
      title: 'Recovery Key disabled (Paranoid Mode)',
      detail: 'If you forget your Master credential, encrypted vault access cannot be recovered.',
      action: 'recovery',
    });
  }

  if (weakPasswordCount > 0) {
    score -= Math.min(35, weakPasswordCount * 12);
    issues.push({
      id: 'weak-passwords',
      severity: 'danger',
      title: `${weakPasswordCount} weak password${weakPasswordCount > 1 ? 's' : ''}`,
      detail: 'Replace short or low-entropy passwords using the built-in CSPRNG generator.',
      action: 'logins',
    });
  }

  if (reusedPasswordCount > 0) {
    score -= Math.min(25, Math.ceil(reusedPasswordCount / 2) * 10);
    issues.push({
      id: 'reused-passwords',
      severity: 'warning',
      title: `${reusedPasswordCount} reused credential${reusedPasswordCount > 1 ? 's' : ''}`,
      detail: 'Use unique passwords across every bank and login to limit breach exposure.',
      action: 'logins',
    });
  }

  if (expiringCardCount > 0) {
    score -= Math.min(15, expiringCardCount * 5);
    issues.push({
      id: 'expiring-cards',
      severity: 'info',
      title: `${expiringCardCount} payment card${expiringCardCount > 1 ? 's' : ''} expiring soon`,
      detail: `${expiringCards[0]!.nickname} (•••• ${expiringCards[0]!.last4}) expires ${expiringCards[0]!.expiryLabel}.`,
      action: 'cards',
    });
  }

  score = Math.max(0, Math.min(100, score));
  const grade: VaultHealthReport['grade'] =
    score >= 85 ? 'Strong' : score >= 65 ? 'Good' : 'Needs Attention';
  const tone: VaultHealthReport['tone'] =
    score >= 85 ? 'emerald' : score >= 65 ? 'amber' : 'red';

  return {
    score,
    grade,
    tone,
    weakPasswordCount,
    reusedPasswordCount,
    expiringCardCount,
    recoveryEnabled,
    totalItems,
    issues,
  };
}

/**
 * Extracts a clean display hostname for favicon-free monogram display on login/bank cards.
 */
export function getSafeDomainLabel(url: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return null;
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

/**
 * Builds deterministic initials (1–2 chars) for bank or login monogram tiles.
 */
export function getItemMonogram(name: string): string {
  const words = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'Z';
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0]!}${words[1]![0]!}`.toUpperCase();
}
