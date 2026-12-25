import { describe, it, expect } from 'vitest';
import {
  computeCardExpiryReminders,
  mergeVaultPayloads,
  parseAndValidateBackupFile,
} from './backupService';
import { createEncryptedVault } from './cryptoService';
import {
  createEmptyVaultPayload,
  SafeHttpsUrlSchema,
  type BankAccountRecord,
  type CardRecord,
} from '../types/vault';
import { VERIFIED_INDIAN_BANKS } from '../data/indianBanks';

const TEST_ITERATIONS = 100_000;

function makeAccount(overrides: Partial<BankAccountRecord> = {}): BankAccountRecord {
  const now = '2026-06-01T10:00:00.000Z';
  return {
    id: 'acc-1',
    bankId: 'sbi',
    bankName: 'State Bank of India',
    bankThemeColor: 'royal',
    accountHolderName: 'Aarav Sharma',
    nickname: 'Salary',
    accountType: 'Salary',
    accountNumber: '123456789012',
    ifscCode: 'SBIN0000300',
    branchName: 'Fort',
    internetBankingUrl: 'https://retail.onlinesbi.sbi',
    bankingUserId: 'aarav',
    loginPassword: 'Pwd#1',
    transactionCredential: 'Txn#1',
    customerId: 'CIF1',
    registeredPhone: '+91 9876543210',
    notes: '',
    category: 'Personal',
    tags: [],
    isFavorite: false,
    isArchived: false,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeCard(overrides: Partial<CardRecord> = {}): CardRecord {
  const now = '2026-06-01T10:00:00.000Z';
  return {
    id: 'card-1',
    linkedAccountId: null,
    cardholderName: 'Aarav Sharma',
    nickname: 'Platinum Debit',
    cardType: 'Debit',
    network: 'Visa',
    cardNumber: '4532015112830366',
    last4: '0366',
    expiryMonth: 7,
    expiryYear: 2026,
    highRiskConsentAccepted: true,
    cvv: '842',
    atmPin: '4321',
    cardThemeColor: 'obsidian-blue',
    notes: '',
    isFavorite: false,
    isArchived: false,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('z-secure Backup, Merge, URL Safety, Reminders & Bank Directory (AT-PROD-04, 08, 10, AT-SEC-02, AT-SYNC-02)', () => {
  it('AT-SEC-02: SafeHttpsUrlSchema strictly allows https:// or empty and blocks javascript:/http:/data: XSS vectors', () => {
    expect(SafeHttpsUrlSchema.safeParse('').success).toBe(true);
    expect(SafeHttpsUrlSchema.safeParse('https://netbanking.hdfcbank.com').success).toBe(true);
    expect(SafeHttpsUrlSchema.safeParse('javascript:alert(1)').success).toBe(false);
    expect(SafeHttpsUrlSchema.safeParse('http://insecure-bank.example').success).toBe(false);
    expect(SafeHttpsUrlSchema.safeParse('data:text/html,<script>alert(1)</script>').success).toBe(false);
  });

  it('AT-PROD-08: parseAndValidateBackupFile rejects >10 MB, invalid JSON, and tampered archives while accepting valid .zsecure files', async () => {
    const oversizedFile = {
      size: 10 * 1024 * 1024 + 1,
      text: async () => '{}',
    } as unknown as File;
    await expect(parseAndValidateBackupFile(oversizedFile)).rejects.toThrow(/10 MB/i);

    const invalidJsonFile = {
      size: 20,
      text: async () => '{not-valid-json',
    } as unknown as File;
    await expect(parseAndValidateBackupFile(invalidJsonFile)).rejects.toThrow(/valid JSON/i);

    const payload = createEmptyVaultPayload(crypto.randomUUID());
    const { envelope } = await createEncryptedVault({
      payload,
      secret: '654321',
      authMode: 'pin6',
      recoverySecretFormatted: null,
      iterations: TEST_ITERATIONS,
    });

    const validJson = JSON.stringify(envelope);
    const validFile = {
      size: validJson.length,
      text: async () => validJson,
    } as unknown as File;
    const parsed = await parseAndValidateBackupFile(validFile);
    expect(parsed.vaultId).toBe(envelope.vaultId);

    const tamperedJson = JSON.stringify({
      ...envelope,
      envelopeSha256B64: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
    });
    const tamperedFile = {
      size: tamperedJson.length,
      text: async () => tamperedJson,
    } as unknown as File;
    await expect(parseAndValidateBackupFile(tamperedFile)).rejects.toThrow(/digest mismatch/i);
  });

  it('AT-PROD-10: computeCardExpiryReminders emits strictly non-secret fields and excludes archived cards', () => {
    const expiringCard = makeCard({
      id: 'c-exp',
      nickname: 'Regalia Gold',
      expiryMonth: 7,
      expiryYear: 2026,
      cardNumber: '4532999988887777',
      last4: '7777',
      cvv: '919',
      atmPin: '8899',
    });
    const archivedCard = makeCard({
      id: 'c-arch',
      isArchived: true,
      expiryMonth: 7,
      expiryYear: 2026,
    });
    const farCard = makeCard({
      id: 'c-far',
      expiryMonth: 12,
      expiryYear: 2030,
    });

    const reminders = computeCardExpiryReminders(
      [expiringCard, archivedCard, farCard],
      60,
      new Date('2026-07-05T00:00:00Z')
    );

    expect(reminders).toHaveLength(1);
    expect(reminders[0]).toMatchObject({
      cardId: 'c-exp',
      nickname: 'Regalia Gold',
      network: 'Visa',
      last4: '7777',
      expiryLabel: '07/26',
      isExpired: false,
    });
    const serialized = JSON.stringify(reminders);
    expect(serialized).not.toContain('4532999988887777');
    expect(serialized).not.toContain('919');
    expect(serialized).not.toContain('8899');
  });

  it('AT-PROD-04: VERIFIED_INDIAN_BANKS entries strictly contain verified https:// URLs and metadata', () => {
    expect(VERIFIED_INDIAN_BANKS.length).toBeGreaterThanOrEqual(8);
    for (const bank of VERIFIED_INDIAN_BANKS) {
      expect(bank.officialWebsite.startsWith('https://')).toBe(true);
      expect(bank.internetBankingUrl.startsWith('https://')).toBe(true);
      expect(bank.sourceUrl.startsWith('https://')).toBe(true);
      expect(bank.lastVerifiedDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('AT-SYNC-02 & AT-PROD-08: mergeVaultPayloads combines unique records, prefers newer updatedAt, and preserves local on tie', () => {
    const vaultId = crypto.randomUUID();
    const local = createEmptyVaultPayload(vaultId);
    local.accounts = [
      makeAccount({ id: 'shared-local-newer', nickname: 'Local Newer', updatedAt: '2026-06-05T10:00:00.000Z' }),
      makeAccount({ id: 'shared-remote-newer', nickname: 'Local Older', updatedAt: '2026-06-01T10:00:00.000Z' }),
      makeAccount({ id: 'local-only', nickname: 'Local Only', updatedAt: '2026-06-02T10:00:00.000Z' }),
    ];
    local.cards = [
      makeCard({ id: 'card-local', nickname: 'Local Card', updatedAt: '2026-06-02T10:00:00.000Z' }),
    ];

    local.logins = [
      {
        id: 'login-local',
        serviceName: 'GitHub',
        url: 'https://github.com',
        username: 'aarav',
        password: 'OldPassword#1',
        category: 'Work',
        notes: '',
        isFavorite: false,
        createdAt: '2026-06-01T10:00:00.000Z',
        updatedAt: '2026-06-05T10:00:00.000Z',
      },
      {
        id: 'login-shared',
        serviceName: 'Gmail',
        url: 'https://mail.google.com',
        username: 'aarav@example.com',
        password: 'OldMailPassword#1',
        category: 'Login',
        notes: '',
        isFavorite: false,
        createdAt: '2026-06-01T10:00:00.000Z',
        updatedAt: '2026-06-01T10:00:00.000Z',
      },
    ];
    local.notes = [
      {
        id: 'note-local',
        title: 'Local Tax Note',
        content: 'PAN reference',
        category: 'Financial',
        isFavorite: false,
        createdAt: '2026-06-01T10:00:00.000Z',
        updatedAt: '2026-06-02T10:00:00.000Z',
      },
    ];

    const incoming = createEmptyVaultPayload(crypto.randomUUID());
    incoming.accounts = [
      makeAccount({ id: 'shared-local-newer', nickname: 'Remote Older', updatedAt: '2026-06-03T10:00:00.000Z' }),
      makeAccount({ id: 'shared-remote-newer', nickname: 'Remote Newer', updatedAt: '2026-06-06T10:00:00.000Z' }),
      makeAccount({ id: 'remote-only', nickname: 'Remote Only', updatedAt: '2026-06-04T10:00:00.000Z' }),
    ];
    incoming.cards = [
      makeCard({
        id: 'card-remote',
        nickname: 'Remote Card',
        highRiskConsentAccepted: false,
        cvv: '111',
        atmPin: '2222',
        updatedAt: '2026-06-04T10:00:00.000Z',
      }),
    ];
    incoming.logins = [
      {
        id: 'login-shared',
        serviceName: 'Gmail',
        url: 'https://mail.google.com',
        username: 'aarav@example.com',
        password: 'NewMailPassword#2',
        category: 'Login',
        notes: '',
        isFavorite: false,
        createdAt: '2026-06-01T10:00:00.000Z',
        updatedAt: '2026-06-07T10:00:00.000Z',
      },
      {
        id: 'login-remote',
        serviceName: 'AWS',
        url: 'https://aws.amazon.com',
        username: 'aarav-admin',
        password: 'AwsPassword#3',
        category: 'Work',
        notes: '',
        isFavorite: false,
        createdAt: '2026-06-04T10:00:00.000Z',
        updatedAt: '2026-06-04T10:00:00.000Z',
      },
    ];
    incoming.notes = [
      {
        id: 'note-remote',
        title: 'Remote Locker Code',
        content: 'Locker #14',
        category: 'Personal',
        isFavorite: false,
        createdAt: '2026-06-04T10:00:00.000Z',
        updatedAt: '2026-06-04T10:00:00.000Z',
      },
    ];

    const { merged, summary } = mergeVaultPayloads(local, incoming);
    expect(summary).toEqual({
      addedAccounts: 1,
      updatedAccountsFromIncoming: 1,
      keptLocalAccounts: 2,
      addedCards: 1,
      updatedCardsFromIncoming: 0,
      keptLocalCards: 1,
      addedLogins: 1,
      updatedLoginsFromIncoming: 1,
      keptLocalLogins: 1,
      addedNotes: 1,
      updatedNotesFromIncoming: 0,
      keptLocalNotes: 1,
      totalAccounts: 4,
      totalCards: 2,
      totalLogins: 3,
      totalNotes: 2,
    });

    const byId = new Map(merged.accounts.map((a) => [a.id, a]));
    expect(byId.get('shared-local-newer')?.nickname).toBe('Local Newer');
    expect(byId.get('shared-remote-newer')?.nickname).toBe('Remote Newer');
    expect(byId.get('local-only')?.nickname).toBe('Local Only');
    expect(byId.get('remote-only')?.nickname).toBe('Remote Only');

    const loginsById = new Map(merged.logins.map((l) => [l.id, l]));
    expect(loginsById.get('login-local')?.password).toBe('OldPassword#1');
    expect(loginsById.get('login-shared')?.password).toBe('NewMailPassword#2');
    expect(loginsById.get('login-remote')?.serviceName).toBe('AWS');
    expect(merged.notes.map((n) => n.id).sort()).toEqual(['note-local', 'note-remote']);

    // Schema re-validation must still wipe opt-out CVV/ATM PIN on merged incoming cards
    const remoteCard = merged.cards.find((c) => c.id === 'card-remote');
    expect(remoteCard?.cvv).toBeNull();
    expect(remoteCard?.atmPin).toBeNull();
  });
});
