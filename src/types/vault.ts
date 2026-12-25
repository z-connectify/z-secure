import { z } from 'zod';

export type AccountCategory = 'Personal' | 'Family' | 'Business';

export type AccountType =
  | 'Savings'
  | 'Current'
  | 'Salary'
  | 'NRE'
  | 'NRO'
  | 'FD'
  | 'RD'
  | 'Loan'
  | 'Other';

export type CardType = 'Debit' | 'Credit' | 'Prepaid';
export type CardNetwork = 'Visa' | 'Mastercard' | 'RuPay' | 'Amex' | 'Diners' | 'Other';
export type VaultAuthMode = 'pin6' | 'passphrase';
export type ThemePreference = 'dark' | 'light' | 'system';

export type StorageHealthState =
  | 'HEALTHY'
  | 'LOW_STORAGE'
  | 'STORAGE_FULL'
  | 'PERMISSION_REQUIRED'
  | 'AUTHENTICATION_EXPIRED'
  | 'NETWORK_UNAVAILABLE'
  | 'RATE_LIMITED'
  | 'SYNC_PENDING'
  | 'SYNC_CONFLICT'
  | 'SYNC_FAILED'
  | 'UNKNOWN';

export const SafeHttpsUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const u = new URL(val);
        return u.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'URL must start with https://' }
  );

export const BankAccountRecordSchema = z.object({
  id: z.string().min(1).max(64),
  bankId: z.string().max(64).nullable(),
  bankName: z.string().trim().min(1, 'Bank name is required').max(100),
  bankThemeColor: z.string().min(1).max(40),
  accountHolderName: z.string().trim().min(1, 'Account holder name is required').max(120),
  nickname: z.string().trim().max(60),
  accountType: z.enum(['Savings', 'Current', 'Salary', 'NRE', 'NRO', 'FD', 'RD', 'Loan', 'Other']),
  accountNumber: z.string().trim().min(4, 'Account number must be at least 4 characters').max(34),
  ifscCode: z
    .string()
    .trim()
    .max(20)
    .transform((s) => s.toUpperCase()),
  branchName: z.string().trim().max(120),
  internetBankingUrl: SafeHttpsUrlSchema,
  bankingUserId: z.string().trim().max(100),
  loginPassword: z.string().max(256),
  transactionCredential: z.string().max(256),
  customerId: z.string().trim().max(60),
  registeredPhone: z.string().trim().max(20),
  notes: z.string().max(2000),
  category: z.enum(['Personal', 'Family', 'Business']),
  tags: z.array(z.string().trim().min(1).max(30)).max(10),
  isFavorite: z.boolean(),
  isArchived: z.boolean(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export type BankAccountRecord = z.infer<typeof BankAccountRecordSchema>;

export const CardRecordSchema = z.object({
  id: z.string().min(1).max(64),
  linkedAccountId: z.string().max(64).nullable(),
  cardholderName: z.string().trim().min(1, 'Cardholder name is required').max(120),
  nickname: z.string().trim().min(1, 'Card nickname is required').max(60),
  cardType: z.enum(['Debit', 'Credit', 'Prepaid']),
  network: z.enum(['Visa', 'Mastercard', 'RuPay', 'Amex', 'Diners', 'Other']),
  cardNumber: z
    .string()
    .trim()
    .refine((v) => v.replace(/\s+/g, '').length >= 12 && v.replace(/\s+/g, '').length <= 19, {
      message: 'Card number must be 12–19 digits',
    }),
  last4: z.string().length(4),
  expiryMonth: z.number().int().min(1).max(12),
  expiryYear: z.number().int().min(2024).max(2099),
  highRiskConsentAccepted: z.boolean(),
  cvv: z.string().max(4).nullable(),
  atmPin: z.string().max(6).nullable(),
  cardThemeColor: z.string().min(1).max(40),
  notes: z.string().max(1000),
  isFavorite: z.boolean(),
  isArchived: z.boolean(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
}).transform((rec) =>
  rec.highRiskConsentAccepted ? rec : { ...rec, cvv: null, atmPin: null }
);

export type CardRecord = z.infer<typeof CardRecordSchema>;

export const VaultEncryptedSettingsSchema = z.object({
  inactivityTimeoutMinutes: z.union([
    z.literal(1),
    z.literal(5),
    z.literal(10),
    z.literal(15),
    z.literal(30),
  ]),
  clipboardClearSeconds: z.union([z.literal(0), z.literal(15), z.literal(30), z.literal(60)]),
  allowHighRiskCardFields: z.boolean(),
  expiryReminderDays: z.union([z.literal(30), z.literal(60), z.literal(90)]),
  lockOnTabHidden: z.boolean(),
});

export type VaultEncryptedSettings = z.infer<typeof VaultEncryptedSettingsSchema>;

export const PasswordRecordSchema = z.object({
  id: z.string().min(1).max(64),
  serviceName: z.string().trim().min(1, 'Service or ID name is required').max(100),
  username: z.string().trim().max(150),
  password: z.string().max(256),
  url: SafeHttpsUrlSchema,
  category: z.enum(['Login', 'Identity', 'Government ID', 'Work', 'Other']).default('Login'),
  notes: z.string().max(1500),
  isFavorite: z.boolean().default(false),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export type PasswordRecord = z.infer<typeof PasswordRecordSchema>;

export const SecureNoteRecordSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().trim().min(1, 'Note title is required').max(100),
  content: z.string().max(5000),
  category: z.enum(['General', 'Recovery', 'Financial', 'Personal']).default('General'),
  isFavorite: z.boolean().default(false),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export type SecureNoteRecord = z.infer<typeof SecureNoteRecordSchema>;

export const RecentAccessEntrySchema = z.object({
  itemType: z.enum(['account', 'card', 'login', 'note']),
  itemId: z.string().min(1).max(64),
  accessedAt: z.string().min(1),
});

export type RecentAccessEntry = z.infer<typeof RecentAccessEntrySchema>;

export const VaultPayloadSchema = z.object({
  schemaVersion: z.literal(1),
  vaultId: z.string().min(8).max(64),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  settings: VaultEncryptedSettingsSchema,
  accounts: z.array(BankAccountRecordSchema),
  cards: z.array(CardRecordSchema),
  logins: z.array(PasswordRecordSchema).default([]),
  notes: z.array(SecureNoteRecordSchema).default([]),
  recentlyAccessed: z.array(RecentAccessEntrySchema).max(10),
});

export type VaultPayload = z.infer<typeof VaultPayloadSchema>;

export const PrimaryWrapperSchema = z.object({
  wrapperKeyVersion: z.number().int().min(1).default(1),
  kdf: z.object({
    algorithm: z.literal('PBKDF2-HMAC-SHA256'),
    iterations: z.number().int().min(100000).max(5000000),
    saltB64: z.string().min(32),
  }),
  cipher: z.literal('AES-256-GCM'),
  wrapIvB64: z.string().min(12),
  wrappedMekB64: z.string().min(32),
});

export const RecoveryWrapperSchema = z.object({
  wrapperKeyVersion: z.number().int().min(1).default(1),
  kdf: z.object({
    algorithm: z.literal('HKDF-SHA256'),
    saltB64: z.string().min(32),
    info: z.literal('z-secure-recovery-wrap-v1'),
  }),
  cipher: z.literal('AES-256-GCM'),
  wrapIvB64: z.string().min(12),
  wrappedMekB64: z.string().min(32),
});

export const EncryptedVaultEnvelopeSchema = z.object({
  format: z.literal('z-secure-vault-envelope'),
  cryptoVersion: z.literal(1),
  schemaVersion: z.literal(1),
  vaultId: z.string().min(8).max(64),
  revision: z.number().int().min(1),
  keyVersion: z.number().int().min(1),
  paranoidMode: z.boolean(),
  authMode: z.enum(['pin6', 'passphrase']),
  updatedAt: z.string().min(1),
  wrappers: z.object({
    primary: PrimaryWrapperSchema,
    recovery: RecoveryWrapperSchema.nullable(),
  }),
  payload: z.object({
    cipher: z.literal('AES-256-GCM'),
    ivB64: z.string().min(12),
    aad: z.object({
      cryptoVersion: z.literal(1),
      schemaVersion: z.literal(1),
      vaultId: z.string().min(8).max(64),
    }),
    ciphertextB64: z.string().min(16),
  }),
  envelopeSha256B64: z.string().min(32),
  envelopeMacB64: z.string().min(32),
});

export type EncryptedVaultEnvelope = z.infer<typeof EncryptedVaultEnvelopeSchema>;

export interface VaultMetaFile {
  format: 'z-secure-vault-meta';
  schemaVersion: 1;
  vaultId: string;
  revision: number;
  keyVersion: number;
  updatedAt: string;
  envelopeSha256B64: string;
  lastDeviceLabel: string;
  backupCount: number;
}

export interface DriveQuotaInfo {
  usageBytes: number | null;
  limitBytes: number | null;
  usageInDriveBytes: number | null;
}

export interface SyncDiagnostics {
  health: StorageHealthState;
  lastConfirmedSyncAt: string | null;
  pendingCount: number;
  driveOwnerEmail: string | null;
  quota: DriveQuotaInfo | null;
  lastErrorMessage: string | null;
  lastCheckedAt: string | null;
  remoteRevision: number | null;
  localRevision: number | null;
}

export interface DriveBackupSnapshot {
  fileId: string;
  name: string;
  createdTime: string;
  sizeBytes: number | null;
}

export interface VerifiedBankEntry {
  bankId: string;
  name: string;
  shortName: string;
  monogram: string;
  themeColor: string;
  officialWebsite: string;
  internetBankingUrl: string;
  customerSupportPhone: string | null;
  sourceUrl: string;
  lastVerifiedDate: string;
  operationalStatus: 'verified_active' | 'needs_reverification';
}

export interface MemberDirectoryRow {
  uid: string;
  displayName: string;
  email: string | null;
  joinedAt: Date | null;
  lastActiveAt: Date | null;
  status: 'active' | 'inactive';
}

export const DEFAULT_VAULT_SETTINGS: VaultEncryptedSettings = {
  inactivityTimeoutMinutes: 5,
  clipboardClearSeconds: 30,
  allowHighRiskCardFields: false,
  expiryReminderDays: 60,
  lockOnTabHidden: false,
};

export function createEmptyVaultPayload(vaultId: string): VaultPayload {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    vaultId,
    createdAt: now,
    updatedAt: now,
    settings: { ...DEFAULT_VAULT_SETTINGS },
    accounts: [],
    cards: [],
    logins: [],
    notes: [],
    recentlyAccessed: [],
  };
}
