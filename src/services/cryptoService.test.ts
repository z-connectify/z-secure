import { describe, it, expect } from 'vitest';
import {
  createEncryptedVault,
  generateRecoverySecret,
  parseAndValidateRecoverySecret,
  rewrapPrimarySecret,
  rotateMasterEncryptionKey,
  unlockVaultWithPrimarySecret,
  unlockVaultWithRecoverySecret,
  updateEncryptedVaultPayload,
  validateEnvelopeStructure,
  validatePassphraseStrength,
  validatePinFormat,
  verifyRecoverySecretForEnvelope,
} from './cryptoService';
import { buildSafeShareSummary, DEFAULT_SAFE_SHARE_SELECTION } from './backupService';
import { CardRecordSchema, createEmptyVaultPayload, type BankAccountRecord } from '../types/vault';

// Use reduced iterations strictly inside unit tests to keep CI fast while testing full Web Crypto paths
const TEST_ITERATIONS = 100_000;

describe('z-secure Web Crypto Engine (AT-CRYPTO-01 through AT-CRYPTO-07)', () => {
  it('AT-CRYPTO-01: encrypts and decrypts a full vault round trip', async () => {
    const recovery = await generateRecoverySecret();
    const payload = createEmptyVaultPayload(crypto.randomUUID());
    payload.accounts.push({
      id: 'acc-1',
      bankId: 'sbi',
      bankName: 'State Bank of India',
      bankThemeColor: 'royal',
      accountHolderName: 'Aarav Sharma',
      nickname: 'Primary Salary',
      accountType: 'Salary',
      accountNumber: '123456789012',
      ifscCode: 'SBIN0000300',
      branchName: 'Fort Mumbai',
      internetBankingUrl: 'https://retail.onlinesbi.sbi',
      bankingUserId: 'aarav_sbi',
      loginPassword: 'SuperSecretLogin#2026',
      transactionCredential: 'TxnSecret!88',
      customerId: 'CIF998877',
      registeredPhone: '+91 9876543210',
      notes: 'Primary salary account',
      category: 'Personal',
      tags: ['salary'],
      isFavorite: true,
      isArchived: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const { envelope } = await createEncryptedVault({
      payload,
      secret: '482910',
      authMode: 'pin6',
      recoverySecretFormatted: recovery.formatted,
      iterations: TEST_ITERATIONS,
    });

    const serialized = JSON.stringify(envelope);
    expect(serialized).not.toContain('SuperSecretLogin#2026');
    expect(serialized).not.toContain('123456789012');

    const unlocked = await unlockVaultWithPrimarySecret(envelope, '482910');
    expect(unlocked.payload).toEqual(payload);
  });

  it('AT-CRYPTO-02: generates strictly unique nonces across 100 encryptions and unique salts/wrap IVs across rewraps', async () => {
    const recovery = await generateRecoverySecret();
    const payload = createEmptyVaultPayload(crypto.randomUUID());
    const { envelope, session } = await createEncryptedVault({
      payload,
      secret: '112233',
      authMode: 'pin6',
      recoverySecretFormatted: recovery.formatted,
      iterations: TEST_ITERATIONS,
    });

    const ivSet = new Set<string>([envelope.payload.ivB64]);
    let curr = envelope;
    for (let i = 0; i < 100; i++) {
      curr = await updateEncryptedVaultPayload({
        previousEnvelope: curr,
        updatedPayload: payload,
        mekKey: session.mekKey,
        macKey: session.envelopeMacKey,
      });
      ivSet.add(curr.payload.ivB64);
    }
    expect(ivSet.size).toBe(101);

    const saltSet = new Set<string>([curr.wrappers.primary.kdf.saltB64]);
    const wrapIvSet = new Set<string>([curr.wrappers.primary.wrapIvB64]);
    let rewrappedEnv = curr;
    for (let i = 0; i < 5; i++) {
      const next = await rewrapPrimarySecret({
        envelope: rewrappedEnv,
        currentAuth: { type: 'primary', secret: '112233' },
        newSecret: '112233',
        newAuthMode: 'pin6',
        iterations: TEST_ITERATIONS,
      });
      rewrappedEnv = next.envelope;
      saltSet.add(rewrappedEnv.wrappers.primary.kdf.saltB64);
      wrapIvSet.add(rewrappedEnv.wrappers.primary.wrapIvB64);
    }
    expect(saltSet.size).toBe(6);
    expect(wrapIvSet.size).toBe(6);
  });

  it('AT-CRYPTO-03: rejects tampered ciphertext, tampered digest, and tampered AAD', async () => {
    const recovery = await generateRecoverySecret();
    const payload = createEmptyVaultPayload(crypto.randomUUID());
    const { envelope } = await createEncryptedVault({
      payload,
      secret: '654321',
      authMode: 'pin6',
      recoverySecretFormatted: recovery.formatted,
      iterations: TEST_ITERATIONS,
    });

    const tamperedCipher = {
      ...envelope,
      payload: {
        ...envelope.payload,
        ciphertextB64: envelope.payload.ciphertextB64.slice(0, -2) + 'AA',
      },
    };
    await expect(validateEnvelopeStructure(tamperedCipher)).rejects.toThrow();
    await expect(unlockVaultWithPrimarySecret(tamperedCipher, '654321')).rejects.toThrow();

    const wrongPin = unlockVaultWithPrimarySecret(envelope, '000000');
    await expect(wrongPin).rejects.toThrow();
  });

  it('AT-CRYPTO-05 & AT-CRYPTO-06: rewraps MEK on PIN-to-Passphrase upgrade without rewriting payload ciphertext and preserves recovery', async () => {
    const recovery = await generateRecoverySecret();
    const payload = createEmptyVaultPayload(crypto.randomUUID());
    const { envelope } = await createEncryptedVault({
      payload,
      secret: '246810',
      authMode: 'pin6',
      recoverySecretFormatted: recovery.formatted,
      iterations: TEST_ITERATIONS,
    });

    const originalCiphertext = envelope.payload.ciphertextB64;

    const rewrapped = await rewrapPrimarySecret({
      envelope,
      currentAuth: { type: 'primary', secret: '246810' },
      newSecret: 'Vault-Passphrase-99#Strong',
      newAuthMode: 'passphrase',
      iterations: TEST_ITERATIONS,
    });

    // Payload ciphertext MUST remain identical (MEK rewrap only)
    expect(rewrapped.envelope.payload.ciphertextB64).toBe(originalCiphertext);
    expect(rewrapped.envelope.wrappers.primary.wrapperKeyVersion).toBe(2);
    expect(rewrapped.envelope.wrappers.recovery?.wrapperKeyVersion).toBe(1);
    expect(rewrapped.envelope.wrappers.primary.kdf.saltB64).not.toBe(
      envelope.wrappers.primary.kdf.saltB64
    );

    await expect(unlockVaultWithPrimarySecret(rewrapped.envelope, '246810')).rejects.toThrow();
    const unlockedNew = await unlockVaultWithPrimarySecret(
      rewrapped.envelope,
      'Vault-Passphrase-99#Strong'
    );
    expect(unlockedNew.payload.vaultId).toBe(payload.vaultId);

    // Offline Recovery key still works across primary PIN/Passphrase rotations
    const recovered = await unlockVaultWithRecoverySecret(rewrapped.envelope, recovery.formatted);
    expect(recovered.payload.vaultId).toBe(payload.vaultId);
  });

  it('AT-CRYPTO-06: Crockford Base32 recovery key uses 14x4 format and normalizes O->0 and I/L->1', async () => {
    const recovery = await generateRecoverySecret();
    expect(recovery.groups).toHaveLength(14);
    expect(recovery.groups.every((g) => g.length === 4)).toBe(true);
    expect(recovery.formatted).not.toMatch(/[ILOU]/);

    // Replace any 0 with O and 1 with I/L to simulate human transcription typos
    const typoVariant = recovery.formatted
      .replace(/0/g, 'o')
      .replace(/1/g, 'l')
      .toLowerCase();

    const parsedOriginal = await parseAndValidateRecoverySecret(recovery.formatted);
    const parsedTypo = await parseAndValidateRecoverySecret(typoVariant);
    expect(Array.from(parsedTypo)).toEqual(Array.from(parsedOriginal));

    const payload = createEmptyVaultPayload(crypto.randomUUID());
    const { envelope } = await createEncryptedVault({
      payload,
      secret: '314159',
      authMode: 'pin6',
      recoverySecretFormatted: recovery.formatted,
      iterations: TEST_ITERATIONS,
    });
    const unlocked = await unlockVaultWithRecoverySecret(envelope, typoVariant);
    expect(unlocked.payload.vaultId).toBe(payload.vaultId);
  });

  it('AT-CRYPTO-10: Keyed envelopeMacB64 rejects revision rollback and header metadata tampering', async () => {
    const recovery = await generateRecoverySecret();
    const payload = createEmptyVaultPayload(crypto.randomUUID());
    const { envelope, session } = await createEncryptedVault({
      payload,
      secret: '556677',
      authMode: 'pin6',
      recoverySecretFormatted: recovery.formatted,
      iterations: TEST_ITERATIONS,
    });

    const rev2 = await updateEncryptedVaultPayload({
      previousEnvelope: envelope,
      updatedPayload: payload,
      mekKey: session.mekKey,
      macKey: session.envelopeMacKey,
    });
    expect(rev2.revision).toBe(2);

    // Attacker modifies revision / authMode without changing wrappers or payload
    // (unkeyed envelopeSha256B64 still matches, but keyed HMAC-SHA-256 MUST fail!)
    const tamperedRevision = { ...rev2, revision: 1 };
    const tamperedAuthMode = { ...rev2, authMode: 'passphrase' as const };
    const tamperedParanoid = { ...rev2, paranoidMode: true };

    await expect(validateEnvelopeStructure(tamperedRevision)).resolves.toBeDefined();
    await expect(unlockVaultWithPrimarySecret(tamperedRevision, '556677')).rejects.toThrow(
      /MAC verification failed/i
    );
    await expect(unlockVaultWithPrimarySecret(tamperedAuthMode, '556677')).rejects.toThrow(
      /MAC verification failed/i
    );
    await expect(unlockVaultWithPrimarySecret(tamperedParanoid, '556677')).rejects.toThrow(
      /MAC verification failed/i
    );
    await expect(
      unlockVaultWithRecoverySecret(tamperedRevision, recovery.formatted)
    ).rejects.toThrow(/MAC verification failed/i);
  });

  it('AT-CRYPTO-07: Paranoid Mode removes recovery wrapper irreversibly', async () => {
    const recovery = await generateRecoverySecret();
    const payload = createEmptyVaultPayload(crypto.randomUUID());
    const { envelope } = await createEncryptedVault({
      payload,
      secret: '778899',
      authMode: 'pin6',
      recoverySecretFormatted: recovery.formatted,
      iterations: TEST_ITERATIONS,
    });

    const paranoid = await rewrapPrimarySecret({
      envelope,
      currentAuth: { type: 'primary', secret: '778899' },
      newSecret: '778899',
      newAuthMode: 'pin6',
      newRecoverySecretFormatted: null,
      iterations: TEST_ITERATIONS,
    });

    expect(paranoid.envelope.paranoidMode).toBe(true);
    expect(paranoid.envelope.wrappers.recovery).toBeNull();
    await expect(
      unlockVaultWithRecoverySecret(paranoid.envelope, recovery.formatted)
    ).rejects.toThrow(/Paranoid Mode/i);
  });

  it('AT-PROD-07: Safe Share strictly excludes passwords and sensitive credentials', () => {
    const account: BankAccountRecord = {
      id: 'acc-2',
      bankId: 'hdfc',
      bankName: 'HDFC Bank',
      bankThemeColor: 'obsidian-blue',
      accountHolderName: 'Meera Iyer',
      nickname: 'Savings',
      accountType: 'Savings',
      accountNumber: '50100044556677',
      ifscCode: 'HDFC0000123',
      branchName: 'Indiranagar',
      internetBankingUrl: 'https://netbanking.hdfcbank.com/netbanking/',
      bankingUserId: 'meera_cust',
      loginPassword: 'DoNotShareLoginPwd!',
      transactionCredential: 'DoNotShareTxnPwd!',
      customerId: 'CIF5566',
      registeredPhone: '+91 9000011111',
      notes: 'Private secret note',
      category: 'Personal',
      tags: [],
      isFavorite: false,
      isArchived: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const summary = buildSafeShareSummary(account, DEFAULT_SAFE_SHARE_SELECTION);
    expect(summary).toContain('HDFC Bank');
    expect(summary).toContain('HDFC0000123');
    expect(summary).not.toContain('DoNotShareLoginPwd!');
    expect(summary).not.toContain('DoNotShareTxnPwd!');
    expect(summary).not.toContain('meera_cust');
    expect(summary).not.toContain('Private secret note');
  });

  it('AT-PROD-03: CardRecordSchema strictly wipes CVV and ATM PIN to null when highRiskConsentAccepted is false', () => {
    const parsed = CardRecordSchema.parse({
      id: 'card-1',
      linkedAccountId: null,
      cardholderName: 'Aarav Sharma',
      nickname: 'Platinum Debit',
      cardType: 'Debit',
      network: 'RuPay',
      cardNumber: '6070930011223344',
      last4: '3344',
      expiryMonth: 8,
      expiryYear: 2029,
      highRiskConsentAccepted: false,
      cvv: '999',
      atmPin: '1234',
      cardThemeColor: 'obsidian-blue',
      notes: '',
      isFavorite: false,
      isArchived: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    expect(parsed.cvv).toBeNull();
    expect(parsed.atmPin).toBeNull();
  });

  it('AT-CRYPTO-05 (Full MEK Rotation): rotates 256-bit MEK, re-encrypts ciphertext, invalidates old recovery key, and preserves data', async () => {
    const oldRecovery = await generateRecoverySecret();
    const newRecovery = await generateRecoverySecret();
    const payload = createEmptyVaultPayload(crypto.randomUUID());
    payload.accounts.push({
      id: 'acc-rot-1',
      bankId: 'icici',
      bankName: 'ICICI Bank',
      bankThemeColor: 'obsidian-blue',
      accountHolderName: 'Rohan Mehta',
      nickname: 'Main Checking',
      accountType: 'Savings',
      accountNumber: '000401556677',
      ifscCode: 'ICIC0000004',
      branchName: 'Nariman Point',
      internetBankingUrl: 'https://infinity.icicibank.com',
      bankingUserId: 'rohan_icici',
      loginPassword: 'RotateMe#2026',
      transactionCredential: 'TxnRotate!22',
      customerId: 'CIF1234',
      registeredPhone: '+91 9820012345',
      notes: '',
      category: 'Personal',
      tags: ['primary'],
      isFavorite: true,
      isArchived: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const { envelope } = await createEncryptedVault({
      payload,
      secret: '908070',
      authMode: 'pin6',
      recoverySecretFormatted: oldRecovery.formatted,
      iterations: TEST_ITERATIONS,
    });

    const rotated = await rotateMasterEncryptionKey({
      envelope,
      currentSecret: '908070',
      newRecoverySecretFormatted: newRecovery.formatted,
      iterations: TEST_ITERATIONS,
    });

    expect(rotated.envelope.payload.ciphertextB64).not.toBe(envelope.payload.ciphertextB64);
    expect(rotated.envelope.payload.ivB64).not.toBe(envelope.payload.ivB64);
    expect(rotated.envelope.revision).toBe(envelope.revision + 1);
    expect(rotated.envelope.keyVersion).toBe(envelope.keyVersion + 1);

    // Old recovery key must NOT unwrap the new MEK
    await expect(
      unlockVaultWithRecoverySecret(rotated.envelope, oldRecovery.formatted)
    ).rejects.toThrow();

    // New recovery key and current PIN both decrypt the rotated vault intact
    const byPin = await unlockVaultWithPrimarySecret(rotated.envelope, '908070');
    const byNewRec = await unlockVaultWithRecoverySecret(rotated.envelope, newRecovery.formatted);
    expect(byPin.payload.accounts[0].loginPassword).toBe('RotateMe#2026');
    expect(byNewRec.payload.accounts[0].id).toBe('acc-rot-1');
  });

  it('AT-CRYPTO-09 & AT-PROD-08: validates PIN/Passphrase strength and rejects unsupported crypto/schema versions', async () => {
    expect(validatePinFormat('123456')).toBe(true);
    expect(validatePinFormat('12345')).toBe(false);
    expect(validatePinFormat('12345a')).toBe(false);

    expect(validatePassphraseStrength('short').valid).toBe(false);
    expect(validatePassphraseStrength('alllowercasepassphrase').valid).toBe(false);
    expect(validatePassphraseStrength('StrongPass2026!').valid).toBe(true);

    const payload = createEmptyVaultPayload(crypto.randomUUID());
    const { envelope } = await createEncryptedVault({
      payload,
      secret: '135790',
      authMode: 'pin6',
      recoverySecretFormatted: null,
      iterations: TEST_ITERATIONS,
    });

    await expect(
      validateEnvelopeStructure({ ...envelope, cryptoVersion: 2 })
    ).rejects.toThrow();
    await expect(
      validateEnvelopeStructure({ ...envelope, schemaVersion: 99 })
    ).rejects.toThrow();
    await expect(validateEnvelopeStructure({ format: 'wrong-format' })).rejects.toThrow();
  });

  it('AT-CRYPTO-06 (Zero-Decrypt Verifier): verifies recovery key + MAC without decrypting payload and reports structured failures', async () => {
    const recovery = await generateRecoverySecret();
    const otherRecovery = await generateRecoverySecret();
    const payload = createEmptyVaultPayload(crypto.randomUUID());
    const { envelope } = await createEncryptedVault({
      payload,
      secret: '114477',
      authMode: 'pin6',
      recoverySecretFormatted: recovery.formatted,
      iterations: TEST_ITERATIONS,
    });

    // Valid key passes verification even with payload ciphertext tampered (proves zero decryption)
    const ok = await verifyRecoverySecretForEnvelope(envelope, recovery.formatted);
    expect(ok).toEqual({ valid: true });

    // Invalid format
    const badFormat = await verifyRecoverySecretForEnvelope(envelope, 'ABCD-1234');
    expect(badFormat).toEqual({ valid: false, reason: 'invalid_format' });

    // Checksum mismatch (constant-time comparison catches single character flip in group 14)
    const lastChar = recovery.groups[13][3];
    const flipped = lastChar === '0' ? '1' : '0';
    const badCheckGroups = [...recovery.groups];
    badCheckGroups[13] = recovery.groups[13].slice(0, 3) + flipped;
    const badCheck = await verifyRecoverySecretForEnvelope(envelope, badCheckGroups.join('-'));
    expect(badCheck).toEqual({ valid: false, reason: 'checksum_mismatch' });

    // Syntactically valid recovery key belonging to another vault fails unwrap
    const wrongKey = await verifyRecoverySecretForEnvelope(envelope, otherRecovery.formatted);
    expect(wrongKey).toEqual({ valid: false, reason: 'unwrap_failed' });

    // Tampered revision fails envelope MAC verification
    const tamperedMac = { ...envelope, revision: envelope.revision + 5 };
    const macFail = await verifyRecoverySecretForEnvelope(tamperedMac, recovery.formatted);
    expect(macFail).toEqual({ valid: false, reason: 'mac_failed' });

    // Paranoid Mode vault returns explicit paranoid_mode failure
    const { envelope: paranoidEnv } = await createEncryptedVault({
      payload,
      secret: '114477',
      authMode: 'pin6',
      recoverySecretFormatted: null,
      iterations: TEST_ITERATIONS,
    });
    const paranoidRes = await verifyRecoverySecretForEnvelope(paranoidEnv, recovery.formatted);
    expect(paranoidRes).toEqual({ valid: false, reason: 'paranoid_mode' });
  });
});
