import {
  EncryptedVaultEnvelope,
  EncryptedVaultEnvelopeSchema,
  VaultAuthMode,
  VaultPayload,
  VaultPayloadSchema,
} from '../types/vault';

export const DEFAULT_PBKDF2_ITERATIONS = 600_000;
const IV_BYTES = 12;
const SALT_BYTES = 32;
const MEK_BYTES = 32;
const RECOVERY_BYTES = 32;
const RECOVERY_INFO = 'z-secure-recovery-wrap-v1';
const ENVELOPE_MAC_INFO = 'z-secure-envelope-mac-v1';

// Exact 32-character Crockford Base32 alphabet (avoids ambiguous I, L, O, U)
const BASE32_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function getSubtle(): SubtleCrypto {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new Error(
      'Web Crypto API is unavailable in this browser context. z-secure requires a secure HTTPS context.'
    );
  }
  return globalThis.crypto.subtle;
}

export function isWebCryptoSupported(): boolean {
  return typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.subtle !== 'undefined';
}

export function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(length);
  const view = new Uint8Array(buf);
  globalThis.crypto.getRandomValues(view);
  return view;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buf = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function encodeUtf8(str: string): Uint8Array<ArrayBuffer> {
  const encoded = new TextEncoder().encode(str);
  const buf = new ArrayBuffer(encoded.byteLength);
  const out = new Uint8Array(buf);
  out.set(encoded);
  return out;
}

function decodeUtf8(bytes: ArrayBuffer): string {
  return new TextDecoder().decode(bytes);
}

function canonicalAadBytes(obj: Record<string, string | number>): Uint8Array<ArrayBuffer> {
  const keys = Object.keys(obj).sort();
  const sorted: Record<string, string | number> = {};
  for (const k of keys) sorted[k] = obj[k];
  return encodeUtf8(JSON.stringify(sorted));
}

async function computeEnvelopeDigest(
  wrappers: EncryptedVaultEnvelope['wrappers'],
  payload: EncryptedVaultEnvelope['payload']
): Promise<string> {
  const subtle = getSubtle();
  const canonical = JSON.stringify({ wrappers, payload });
  const digest = await subtle.digest('SHA-256', encodeUtf8(canonical));
  return bytesToBase64(new Uint8Array(digest));
}

type EnvelopeMacFields = Omit<EncryptedVaultEnvelope, 'envelopeSha256B64' | 'envelopeMacB64'>;

function canonicalEnvelopeMacBytes(env: EnvelopeMacFields): Uint8Array<ArrayBuffer> {
  return encodeUtf8(
    JSON.stringify({
      format: env.format,
      cryptoVersion: env.cryptoVersion,
      schemaVersion: env.schemaVersion,
      vaultId: env.vaultId,
      revision: env.revision,
      keyVersion: env.keyVersion,
      paranoidMode: env.paranoidMode,
      authMode: env.authMode,
      updatedAt: env.updatedAt,
      wrappers: env.wrappers,
      payload: env.payload,
    })
  );
}

async function deriveEnvelopeMacKey(
  rawMek: Uint8Array<ArrayBuffer>,
  vaultId: string
): Promise<CryptoKey> {
  const subtle = getSubtle();
  const baseKey = await subtle.importKey('raw', rawMek, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: encodeUtf8(vaultId),
      info: encodeUtf8(ENVELOPE_MAC_INFO),
    },
    baseKey,
    { name: 'HMAC', hash: 'SHA-256', length: 256 },
    false,
    ['sign', 'verify']
  );
}

async function computeEnvelopeMac(
  env: EnvelopeMacFields,
  macKey: CryptoKey
): Promise<string> {
  const sig = await getSubtle().sign('HMAC', macKey, canonicalEnvelopeMacBytes(env));
  return bytesToBase64(new Uint8Array(sig));
}

async function verifyEnvelopeMac(
  envelope: EncryptedVaultEnvelope,
  macKey: CryptoKey
): Promise<boolean> {
  const macBytes = base64ToBytes(envelope.envelopeMacB64);
  return getSubtle().verify('HMAC', macKey, macBytes, canonicalEnvelopeMacBytes(envelope));
}

/**
 * Generates an independent 256-bit CSPRNG Recovery Secret formatted into
 * 13 groups of 4 unambiguous Base32 characters plus a 4-character SHA-256 checksum group.
 */
export async function generateRecoverySecret(): Promise<{
  formatted: string;
  groups: string[];
}> {
  const raw = randomBytes(RECOVERY_BYTES);
  const chars = encodeBase32(raw); // 256 bits -> 52 Base32 chars
  const checksumBytes = new Uint8Array(await getSubtle().digest('SHA-256', raw));
  const checkChars = encodeBase32(checksumBytes.subarray(0, 3)).slice(0, 4);
  const allChars = chars + checkChars; // 56 chars = 14 groups of 4
  const groups: string[] = [];
  for (let i = 0; i < allChars.length; i += 4) {
    groups.push(allChars.slice(i, i + 4));
  }
  return {
    formatted: groups.join('-'),
    groups,
  };
}

function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function normalizeCrockfordBase32(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
}

function decodeBase32(input: string, expectedBytes: number): Uint8Array<ArrayBuffer> {
  const clean = normalizeCrockfordBase32(input);
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) {
      throw new Error('Invalid recovery key character');
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  const buf = new ArrayBuffer(expectedBytes);
  const bytes = new Uint8Array(buf);
  bytes.set(out.slice(0, expectedBytes));
  return bytes;
}

function constantTimeEqualStrings(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const codeA = i < a.length ? a.charCodeAt(i) : 0;
    const codeB = i < b.length ? b.charCodeAt(i) : 0;
    diff |= codeA ^ codeB;
  }
  return diff === 0;
}

export async function parseAndValidateRecoverySecret(
  formattedInput: string
): Promise<Uint8Array<ArrayBuffer>> {
  const clean = normalizeCrockfordBase32(formattedInput);
  if (clean.length !== 56) {
    throw new Error('Recovery key format is invalid.');
  }
  const keyPart = clean.slice(0, 52);
  const providedCheck = clean.slice(52, 56);
  const raw = decodeBase32(keyPart, RECOVERY_BYTES);
  const digest = new Uint8Array(await getSubtle().digest('SHA-256', raw));
  const expectedCheck = encodeBase32(digest.subarray(0, 3)).slice(0, 4);
  if (!constantTimeEqualStrings(providedCheck, expectedCheck)) {
    raw.fill(0);
    throw new Error('Recovery key checksum mismatch. Please double-check each group.');
  }
  return raw;
}

async function derivePrimaryKek(
  secret: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<CryptoKey> {
  const subtle = getSubtle();
  const baseKey = await subtle.importKey('raw', encodeUtf8(secret), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function deriveRecoveryKek(
  recoveryRaw: Uint8Array<ArrayBuffer>,
  salt: Uint8Array<ArrayBuffer>
): Promise<CryptoKey> {
  const subtle = getSubtle();
  const baseKey = await subtle.importKey('raw', recoveryRaw, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt,
      info: encodeUtf8(RECOVERY_INFO),
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function importMekForPayload(rawMek: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  return getSubtle().importKey('raw', rawMek, { name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
}

async function wrapRawMek(
  rawMek: Uint8Array<ArrayBuffer>,
  kek: CryptoKey,
  aad: Record<string, string | number>
): Promise<{ wrapIvB64: string; wrappedMekB64: string }> {
  const iv = randomBytes(IV_BYTES);
  const cipherBuf = await getSubtle().encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: canonicalAadBytes(aad),
      tagLength: 128,
    },
    kek,
    rawMek
  );
  return {
    wrapIvB64: bytesToBase64(iv),
    wrappedMekB64: bytesToBase64(new Uint8Array(cipherBuf)),
  };
}

async function unwrapRawMek(
  wrappedMekB64: string,
  wrapIvB64: string,
  kek: CryptoKey,
  aad: Record<string, string | number>
): Promise<Uint8Array<ArrayBuffer>> {
  const iv = base64ToBytes(wrapIvB64);
  const wrapped = base64ToBytes(wrappedMekB64);
  const plainBuf = await getSubtle().decrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: canonicalAadBytes(aad),
      tagLength: 128,
    },
    kek,
    wrapped
  );
  const out = new Uint8Array(plainBuf);
  if (out.byteLength !== MEK_BYTES) {
    out.fill(0);
    throw new Error('Invalid unwrapped key length');
  }
  return out;
}

export interface VaultCryptoSession {
  mekKey: CryptoKey;
  envelopeMacKey: CryptoKey;
  vaultId: string;
}

/**
 * Initializes a brand-new encrypted vault envelope with a random 256-bit MEK,
 * primary PIN/Passphrase wrapper, independent 256-bit Recovery Key wrapper,
 * and a keyed HKDF-derived HMAC-SHA-256 envelope MAC.
 */
export async function createEncryptedVault(params: {
  payload: VaultPayload;
  secret: string;
  authMode: VaultAuthMode;
  recoverySecretFormatted: string | null;
  iterations?: number;
}): Promise<{ envelope: EncryptedVaultEnvelope; session: VaultCryptoSession }> {
  const iterations = params.iterations ?? DEFAULT_PBKDF2_ITERATIONS;
  const rawMek = randomBytes(MEK_BYTES);
  const primaryWrapperVersion = 1;
  const recoveryWrapperVersion = 1;
  const vaultId = params.payload.vaultId;

  try {
    // 1. Primary wrapper
    const primarySalt = randomBytes(SALT_BYTES);
    const primaryKek = await derivePrimaryKek(params.secret, primarySalt, iterations);
    const primaryWrap = await wrapRawMek(rawMek, primaryKek, {
      cryptoVersion: 1,
      vaultId,
      wrapperKeyVersion: primaryWrapperVersion,
      wrapperType: 'primary',
    });

    // 2. Optional Recovery wrapper
    let recoveryWrapper: EncryptedVaultEnvelope['wrappers']['recovery'] = null;
    if (params.recoverySecretFormatted) {
      const recoveryRaw = await parseAndValidateRecoverySecret(params.recoverySecretFormatted);
      try {
        const recoverySalt = randomBytes(SALT_BYTES);
        const recoveryKek = await deriveRecoveryKek(recoveryRaw, recoverySalt);
        const recWrap = await wrapRawMek(rawMek, recoveryKek, {
          cryptoVersion: 1,
          vaultId,
          wrapperKeyVersion: recoveryWrapperVersion,
          wrapperType: 'recovery',
        });
        recoveryWrapper = {
          wrapperKeyVersion: recoveryWrapperVersion,
          kdf: {
            algorithm: 'HKDF-SHA256',
            saltB64: bytesToBase64(recoverySalt),
            info: RECOVERY_INFO,
          },
          cipher: 'AES-256-GCM',
          wrapIvB64: recWrap.wrapIvB64,
          wrappedMekB64: recWrap.wrappedMekB64,
        };
      } finally {
        recoveryRaw.fill(0);
      }
    }

    // 3. Import non-extractable MEK + derive non-extractable envelope HMAC key
    const mekKey = await importMekForPayload(rawMek);
    const envelopeMacKey = await deriveEnvelopeMacKey(rawMek, vaultId);
    const payloadEncrypted = await encryptPayloadWithMek(params.payload, mekKey);

    const wrappers: EncryptedVaultEnvelope['wrappers'] = {
      primary: {
        wrapperKeyVersion: primaryWrapperVersion,
        kdf: {
          algorithm: 'PBKDF2-HMAC-SHA256',
          iterations,
          saltB64: bytesToBase64(primarySalt),
        },
        cipher: 'AES-256-GCM',
        wrapIvB64: primaryWrap.wrapIvB64,
        wrappedMekB64: primaryWrap.wrappedMekB64,
      },
      recovery: recoveryWrapper,
    };

    const envelopeBase: EnvelopeMacFields = {
      format: 'z-secure-vault-envelope',
      cryptoVersion: 1,
      schemaVersion: 1,
      vaultId,
      revision: 1,
      keyVersion: primaryWrapperVersion,
      paranoidMode: recoveryWrapper === null,
      authMode: params.authMode,
      updatedAt: params.payload.updatedAt,
      wrappers,
      payload: payloadEncrypted,
    };

    const envelopeSha256B64 = await computeEnvelopeDigest(wrappers, payloadEncrypted);
    const envelopeMacB64 = await computeEnvelopeMac(envelopeBase, envelopeMacKey);

    const envelope: EncryptedVaultEnvelope = {
      ...envelopeBase,
      envelopeSha256B64,
      envelopeMacB64,
    };

    return {
      envelope,
      session: { mekKey, envelopeMacKey, vaultId },
    };
  } finally {
    rawMek.fill(0);
  }
}

export async function encryptPayloadWithMek(
  payload: VaultPayload,
  mekKey: CryptoKey
): Promise<EncryptedVaultEnvelope['payload']> {
  const validated = VaultPayloadSchema.parse(payload);
  const iv = randomBytes(IV_BYTES);
  const aadObj = {
    cryptoVersion: 1 as const,
    schemaVersion: 1 as const,
    vaultId: validated.vaultId,
  };
  const cipherBuf = await getSubtle().encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: canonicalAadBytes(aadObj),
      tagLength: 128,
    },
    mekKey,
    encodeUtf8(JSON.stringify(validated))
  );
  return {
    cipher: 'AES-256-GCM',
    ivB64: bytesToBase64(iv),
    aad: aadObj,
    ciphertextB64: bytesToBase64(new Uint8Array(cipherBuf)),
  };
}

/**
 * Re-encrypts an updated VaultPayload using the already-unwrapped in-memory MEK
 * with a fresh 96-bit IV, incrementing the envelope revision.
 */
export async function updateEncryptedVaultPayload(params: {
  previousEnvelope: EncryptedVaultEnvelope;
  updatedPayload: VaultPayload;
  mekKey: CryptoKey;
  macKey: CryptoKey;
  nextRevision?: number;
}): Promise<EncryptedVaultEnvelope> {
  const payloadEncrypted = await encryptPayloadWithMek(params.updatedPayload, params.mekKey);
  const envelopeBase: EnvelopeMacFields = {
    format: params.previousEnvelope.format,
    cryptoVersion: params.previousEnvelope.cryptoVersion,
    schemaVersion: params.previousEnvelope.schemaVersion,
    vaultId: params.previousEnvelope.vaultId,
    revision: params.nextRevision ?? params.previousEnvelope.revision + 1,
    keyVersion: params.previousEnvelope.keyVersion,
    paranoidMode: params.previousEnvelope.paranoidMode,
    authMode: params.previousEnvelope.authMode,
    updatedAt: params.updatedPayload.updatedAt,
    wrappers: params.previousEnvelope.wrappers,
    payload: payloadEncrypted,
  };
  const envelopeSha256B64 = await computeEnvelopeDigest(
    envelopeBase.wrappers,
    envelopeBase.payload
  );
  const envelopeMacB64 = await computeEnvelopeMac(envelopeBase, params.macKey);
  return {
    ...envelopeBase,
    envelopeSha256B64,
    envelopeMacB64,
  };
}

export async function validateEnvelopeStructure(raw: unknown): Promise<EncryptedVaultEnvelope> {
  const parsed = EncryptedVaultEnvelopeSchema.parse(raw);
  if (parsed.payload.aad.vaultId !== parsed.vaultId) {
    throw new Error('Vault envelope AAD mismatch');
  }
  const expectedDigest = await computeEnvelopeDigest(parsed.wrappers, parsed.payload);
  if (expectedDigest !== parsed.envelopeSha256B64) {
    throw new Error('Vault envelope integrity digest mismatch (tampered or corrupted file)');
  }
  return parsed;
}

async function decryptPayloadWithMek(
  envelope: EncryptedVaultEnvelope,
  mekKey: CryptoKey
): Promise<VaultPayload> {
  const iv = base64ToBytes(envelope.payload.ivB64);
  const ciphertext = base64ToBytes(envelope.payload.ciphertextB64);
  const plainBuf = await getSubtle().decrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: canonicalAadBytes(envelope.payload.aad),
      tagLength: 128,
    },
    mekKey,
    ciphertext
  );
  const parsedJson = JSON.parse(decodeUtf8(plainBuf));
  return VaultPayloadSchema.parse(parsedJson);
}

/**
 * Unlocks an encrypted vault envelope using the user's Master PIN or Passphrase.
 */
export async function unlockVaultWithPrimarySecret(
  rawEnvelope: unknown,
  secret: string
): Promise<{ payload: VaultPayload; envelope: EncryptedVaultEnvelope; session: VaultCryptoSession }> {
  const envelope = await validateEnvelopeStructure(rawEnvelope);
  const primary = envelope.wrappers.primary;
  const salt = base64ToBytes(primary.kdf.saltB64);
  const kek = await derivePrimaryKek(secret, salt, primary.kdf.iterations);

  const rawMek = await unwrapRawMek(primary.wrappedMekB64, primary.wrapIvB64, kek, {
    cryptoVersion: envelope.cryptoVersion,
    vaultId: envelope.vaultId,
    wrapperKeyVersion: primary.wrapperKeyVersion,
    wrapperType: 'primary',
  });

  try {
    const envelopeMacKey = await deriveEnvelopeMacKey(rawMek, envelope.vaultId);
    const macValid = await verifyEnvelopeMac(envelope, envelopeMacKey);
    if (!macValid) {
      throw new Error('Vault envelope MAC verification failed (possible metadata tampering or rollback).');
    }
    const mekKey = await importMekForPayload(rawMek);
    const payload = await decryptPayloadWithMek(envelope, mekKey);
    return {
      payload,
      envelope,
      session: { mekKey, envelopeMacKey, vaultId: envelope.vaultId },
    };
  } finally {
    rawMek.fill(0);
  }
}

/**
 * Unlocks an encrypted vault envelope using the 256-bit Recovery Secret.
 */
export async function unlockVaultWithRecoverySecret(
  rawEnvelope: unknown,
  recoverySecretFormatted: string
): Promise<{ payload: VaultPayload; envelope: EncryptedVaultEnvelope; session: VaultCryptoSession }> {
  const envelope = await validateEnvelopeStructure(rawEnvelope);
  if (envelope.paranoidMode || !envelope.wrappers.recovery) {
    throw new Error('Recovery is disabled for this vault (Paranoid Mode is active).');
  }
  const recoveryRaw = await parseAndValidateRecoverySecret(recoverySecretFormatted);
  try {
    const rec = envelope.wrappers.recovery;
    const salt = base64ToBytes(rec.kdf.saltB64);
    const kek = await deriveRecoveryKek(recoveryRaw, salt);
    const rawMek = await unwrapRawMek(rec.wrappedMekB64, rec.wrapIvB64, kek, {
      cryptoVersion: envelope.cryptoVersion,
      vaultId: envelope.vaultId,
      wrapperKeyVersion: rec.wrapperKeyVersion,
      wrapperType: 'recovery',
    });
    try {
      const envelopeMacKey = await deriveEnvelopeMacKey(rawMek, envelope.vaultId);
      const macValid = await verifyEnvelopeMac(envelope, envelopeMacKey);
      if (!macValid) {
        throw new Error('Vault envelope MAC verification failed (possible metadata tampering or rollback).');
      }
      const mekKey = await importMekForPayload(rawMek);
      const payload = await decryptPayloadWithMek(envelope, mekKey);
      return {
        payload,
        envelope,
        session: { mekKey, envelopeMacKey, vaultId: envelope.vaultId },
      };
    } finally {
      rawMek.fill(0);
    }
  } finally {
    recoveryRaw.fill(0);
  }
}

export type RecoveryVerificationFailure =
  | 'paranoid_mode'
  | 'invalid_format'
  | 'checksum_mismatch'
  | 'unwrap_failed'
  | 'mac_failed';

export interface RecoveryVerificationResult {
  valid: boolean;
  reason?: RecoveryVerificationFailure;
}

/**
 * Verifies a user-entered Recovery Secret against the active envelope WITHOUT
 * decrypting the financial payload into browser memory: validates envelope structure,
 * performs constant-time Base32 checksum verification, unwraps the MEK via HKDF + AES-256-GCM
 * AAD, verifies the keyed HMAC-SHA-256 envelope MAC, and zeroizes key buffers in finally.
 */
export async function verifyRecoverySecretForEnvelope(
  envelopeInput: EncryptedVaultEnvelope,
  recoverySecretFormatted: string
): Promise<RecoveryVerificationResult> {
  let envelope: EncryptedVaultEnvelope;
  try {
    envelope = await validateEnvelopeStructure(envelopeInput);
  } catch {
    return { valid: false, reason: 'mac_failed' };
  }

  if (envelope.paranoidMode || !envelope.wrappers.recovery) {
    return { valid: false, reason: 'paranoid_mode' };
  }

  let recoveryRaw: Uint8Array<ArrayBuffer>;
  try {
    recoveryRaw = await parseAndValidateRecoverySecret(recoverySecretFormatted);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    return {
      valid: false,
      reason: /checksum/i.test(msg) ? 'checksum_mismatch' : 'invalid_format',
    };
  }

  try {
    const rec = envelope.wrappers.recovery;
    const salt = base64ToBytes(rec.kdf.saltB64);
    const kek = await deriveRecoveryKek(recoveryRaw, salt);
    let rawMek: Uint8Array<ArrayBuffer>;
    try {
      rawMek = await unwrapRawMek(rec.wrappedMekB64, rec.wrapIvB64, kek, {
        cryptoVersion: envelope.cryptoVersion,
        vaultId: envelope.vaultId,
        wrapperKeyVersion: rec.wrapperKeyVersion,
        wrapperType: 'recovery',
      });
    } catch {
      return { valid: false, reason: 'unwrap_failed' };
    }

    try {
      const envelopeMacKey = await deriveEnvelopeMacKey(rawMek, envelope.vaultId);
      const macValid = await verifyEnvelopeMac(envelope, envelopeMacKey);
      return macValid ? { valid: true } : { valid: false, reason: 'mac_failed' };
    } finally {
      rawMek.fill(0);
    }
  } finally {
    recoveryRaw.fill(0);
  }
}

/**
 * Tests whether a user-entered Recovery Secret validly unwraps the current vault MEK
 * and passes envelope MAC verification without decrypting the payload or changing state.
 */
export async function testRecoverySecret(
  envelope: EncryptedVaultEnvelope,
  recoverySecretFormatted: string
): Promise<boolean> {
  const result = await verifyRecoverySecretForEnvelope(envelope, recoverySecretFormatted);
  return result.valid;
}

/**
 * Changes Master PIN or Passphrase by rewrapping the existing MEK ONLY
 * (does NOT decrypt or rewrite the vault payload ciphertext).
 * Uses independent per-wrapper wrapperKeyVersion values so changing the Master PIN
 * increments wrappers.primary.wrapperKeyVersion without invalidating an offline Recovery Key.
 */
export async function rewrapPrimarySecret(params: {
  envelope: EncryptedVaultEnvelope;
  currentAuth: { type: 'primary'; secret: string } | { type: 'recovery'; recoverySecret: string };
  newSecret: string;
  newAuthMode: VaultAuthMode;
  newRecoverySecretFormatted?: string | null; // undefined = keep existing recovery wrapper; null = remove (Paranoid Mode); string = set/rotate recovery
  iterations?: number;
}): Promise<{ envelope: EncryptedVaultEnvelope; session: VaultCryptoSession }> {
  const envelope = await validateEnvelopeStructure(params.envelope);
  const iterations = params.iterations ?? DEFAULT_PBKDF2_ITERATIONS;

  // 1. Unwrap raw MEK using current valid credential
  let rawMek: Uint8Array<ArrayBuffer>;
  if (params.currentAuth.type === 'primary') {
    const salt = base64ToBytes(envelope.wrappers.primary.kdf.saltB64);
    const currentKek = await derivePrimaryKek(
      params.currentAuth.secret,
      salt,
      envelope.wrappers.primary.kdf.iterations
    );
    rawMek = await unwrapRawMek(
      envelope.wrappers.primary.wrappedMekB64,
      envelope.wrappers.primary.wrapIvB64,
      currentKek,
      {
        cryptoVersion: envelope.cryptoVersion,
        vaultId: envelope.vaultId,
        wrapperKeyVersion: envelope.wrappers.primary.wrapperKeyVersion,
        wrapperType: 'primary',
      }
    );
  } else {
    if (!envelope.wrappers.recovery || envelope.paranoidMode) {
      throw new Error('Recovery is disabled for this vault.');
    }
    const recRaw = await parseAndValidateRecoverySecret(params.currentAuth.recoverySecret);
    try {
      const salt = base64ToBytes(envelope.wrappers.recovery.kdf.saltB64);
      const recKek = await deriveRecoveryKek(recRaw, salt);
      rawMek = await unwrapRawMek(
        envelope.wrappers.recovery.wrappedMekB64,
        envelope.wrappers.recovery.wrapIvB64,
        recKek,
        {
          cryptoVersion: envelope.cryptoVersion,
          vaultId: envelope.vaultId,
          wrapperKeyVersion: envelope.wrappers.recovery.wrapperKeyVersion,
          wrapperType: 'recovery',
        }
      );
    } finally {
      recRaw.fill(0);
    }
  }

  try {
    const envelopeMacKey = await deriveEnvelopeMacKey(rawMek, envelope.vaultId);
    const macValid = await verifyEnvelopeMac(envelope, envelopeMacKey);
    if (!macValid) {
      throw new Error('Vault envelope MAC verification failed (possible metadata tampering or rollback).');
    }

    // Independent per-wrapper version increment: primary rotates cleanly without touching recovery
    const nextPrimaryVersion = envelope.wrappers.primary.wrapperKeyVersion + 1;

    // 2. Rewrap primary KEK with brand-new salt + IV
    const newPrimarySalt = randomBytes(SALT_BYTES);
    const newPrimaryKek = await derivePrimaryKek(params.newSecret, newPrimarySalt, iterations);
    const newPrimaryWrap = await wrapRawMek(rawMek, newPrimaryKek, {
      cryptoVersion: envelope.cryptoVersion,
      vaultId: envelope.vaultId,
      wrapperKeyVersion: nextPrimaryVersion,
      wrapperType: 'primary',
    });

    // 3. Handle recovery wrapper independently
    let nextRecoveryWrapper = envelope.wrappers.recovery;
    if (params.newRecoverySecretFormatted === null) {
      nextRecoveryWrapper = null;
    } else if (typeof params.newRecoverySecretFormatted === 'string') {
      const nextRecoveryVersion = (envelope.wrappers.recovery?.wrapperKeyVersion ?? 0) + 1;
      const recRaw = await parseAndValidateRecoverySecret(params.newRecoverySecretFormatted);
      try {
        const recSalt = randomBytes(SALT_BYTES);
        const recKek = await deriveRecoveryKek(recRaw, recSalt);
        const recWrap = await wrapRawMek(rawMek, recKek, {
          cryptoVersion: envelope.cryptoVersion,
          vaultId: envelope.vaultId,
          wrapperKeyVersion: nextRecoveryVersion,
          wrapperType: 'recovery',
        });
        nextRecoveryWrapper = {
          wrapperKeyVersion: nextRecoveryVersion,
          kdf: {
            algorithm: 'HKDF-SHA256',
            saltB64: bytesToBase64(recSalt),
            info: RECOVERY_INFO,
          },
          cipher: 'AES-256-GCM',
          wrapIvB64: recWrap.wrapIvB64,
          wrappedMekB64: recWrap.wrappedMekB64,
        };
      } finally {
        recRaw.fill(0);
      }
    }

    const nextWrappers: EncryptedVaultEnvelope['wrappers'] = {
      primary: {
        wrapperKeyVersion: nextPrimaryVersion,
        kdf: {
          algorithm: 'PBKDF2-HMAC-SHA256',
          iterations,
          saltB64: bytesToBase64(newPrimarySalt),
        },
        cipher: 'AES-256-GCM',
        wrapIvB64: newPrimaryWrap.wrapIvB64,
        wrappedMekB64: newPrimaryWrap.wrappedMekB64,
      },
      recovery: nextRecoveryWrapper,
    };

    // Payload ciphertext is untouched! Only wrappers + integrity digest + keyed MAC update.
    const envelopeBase: EnvelopeMacFields = {
      format: envelope.format,
      cryptoVersion: envelope.cryptoVersion,
      schemaVersion: envelope.schemaVersion,
      vaultId: envelope.vaultId,
      revision: envelope.revision + 1,
      keyVersion: nextPrimaryVersion,
      paranoidMode: nextRecoveryWrapper === null,
      authMode: params.newAuthMode,
      updatedAt: new Date().toISOString(),
      wrappers: nextWrappers,
      payload: envelope.payload,
    };

    const envelopeSha256B64 = await computeEnvelopeDigest(nextWrappers, envelope.payload);
    const envelopeMacB64 = await computeEnvelopeMac(envelopeBase, envelopeMacKey);
    const mekKey = await importMekForPayload(rawMek);

    const updatedEnvelope: EncryptedVaultEnvelope = {
      ...envelopeBase,
      envelopeSha256B64,
      envelopeMacB64,
    };

    return {
      envelope: updatedEnvelope,
      session: { mekKey, envelopeMacKey, vaultId: updatedEnvelope.vaultId },
    };
  } finally {
    rawMek.fill(0);
  }
}

/**
 * Full Master Encryption Key (MEK) rotation for suspected compromise recovery (CRYPTO-005).
 * Generates a brand-new 256-bit MEK, re-encrypts the entire VaultPayload with a fresh 96-bit IV,
 * wraps the new MEK under a fresh PBKDF2 salt/IV (and optional new 256-bit Recovery Key),
 * and recomputes the keyed HKDF HMAC-SHA-256 envelope MAC so prior MEKs/wrappers can never
 * decrypt the rotated revision.
 */
export async function rotateMasterEncryptionKey(params: {
  envelope: EncryptedVaultEnvelope;
  currentSecret: string;
  newSecret?: string;
  newAuthMode?: VaultAuthMode;
  newRecoverySecretFormatted: string | null; // null = Paranoid Mode; string = fresh Recovery Key wrapping the NEW MEK
  iterations?: number;
}): Promise<{ envelope: EncryptedVaultEnvelope; payload: VaultPayload; session: VaultCryptoSession }> {
  const envelope = await validateEnvelopeStructure(params.envelope);
  const iterations = params.iterations ?? DEFAULT_PBKDF2_ITERATIONS;
  const nextSecret = params.newSecret ?? params.currentSecret;
  const nextAuthMode = params.newAuthMode ?? envelope.authMode;

  // 1. Verify current credential, MAC, and decrypt payload using old MEK
  const unlocked = await unlockVaultWithPrimarySecret(envelope, params.currentSecret);
  const rotatedPayload: VaultPayload = {
    ...unlocked.payload,
    updatedAt: new Date().toISOString(),
  };

  // 2. Generate brand-new 256-bit MEK
  const newRawMek = randomBytes(MEK_BYTES);
  const nextPrimaryVersion = envelope.wrappers.primary.wrapperKeyVersion + 1;

  try {
    const newPrimarySalt = randomBytes(SALT_BYTES);
    const newPrimaryKek = await derivePrimaryKek(nextSecret, newPrimarySalt, iterations);
    const newPrimaryWrap = await wrapRawMek(newRawMek, newPrimaryKek, {
      cryptoVersion: envelope.cryptoVersion,
      vaultId: envelope.vaultId,
      wrapperKeyVersion: nextPrimaryVersion,
      wrapperType: 'primary',
    });

    let nextRecoveryWrapper: EncryptedVaultEnvelope['wrappers']['recovery'] = null;
    if (typeof params.newRecoverySecretFormatted === 'string') {
      const nextRecoveryVersion = (envelope.wrappers.recovery?.wrapperKeyVersion ?? 0) + 1;
      const recRaw = await parseAndValidateRecoverySecret(params.newRecoverySecretFormatted);
      try {
        const recSalt = randomBytes(SALT_BYTES);
        const recKek = await deriveRecoveryKek(recRaw, recSalt);
        const recWrap = await wrapRawMek(newRawMek, recKek, {
          cryptoVersion: envelope.cryptoVersion,
          vaultId: envelope.vaultId,
          wrapperKeyVersion: nextRecoveryVersion,
          wrapperType: 'recovery',
        });
        nextRecoveryWrapper = {
          wrapperKeyVersion: nextRecoveryVersion,
          kdf: {
            algorithm: 'HKDF-SHA256',
            saltB64: bytesToBase64(recSalt),
            info: RECOVERY_INFO,
          },
          cipher: 'AES-256-GCM',
          wrapIvB64: recWrap.wrapIvB64,
          wrappedMekB64: recWrap.wrappedMekB64,
        };
      } finally {
        recRaw.fill(0);
      }
    }

    const mekKey = await importMekForPayload(newRawMek);
    const envelopeMacKey = await deriveEnvelopeMacKey(newRawMek, envelope.vaultId);
    const reencryptedPayload = await encryptPayloadWithMek(rotatedPayload, mekKey);

    const nextWrappers: EncryptedVaultEnvelope['wrappers'] = {
      primary: {
        wrapperKeyVersion: nextPrimaryVersion,
        kdf: {
          algorithm: 'PBKDF2-HMAC-SHA256',
          iterations,
          saltB64: bytesToBase64(newPrimarySalt),
        },
        cipher: 'AES-256-GCM',
        wrapIvB64: newPrimaryWrap.wrapIvB64,
        wrappedMekB64: newPrimaryWrap.wrappedMekB64,
      },
      recovery: nextRecoveryWrapper,
    };

    const envelopeBase: EnvelopeMacFields = {
      format: envelope.format,
      cryptoVersion: envelope.cryptoVersion,
      schemaVersion: envelope.schemaVersion,
      vaultId: envelope.vaultId,
      revision: envelope.revision + 1,
      keyVersion: nextPrimaryVersion,
      paranoidMode: nextRecoveryWrapper === null,
      authMode: nextAuthMode,
      updatedAt: rotatedPayload.updatedAt,
      wrappers: nextWrappers,
      payload: reencryptedPayload,
    };

    const envelopeSha256B64 = await computeEnvelopeDigest(nextWrappers, reencryptedPayload);
    const envelopeMacB64 = await computeEnvelopeMac(envelopeBase, envelopeMacKey);

    const rotatedEnvelope: EncryptedVaultEnvelope = {
      ...envelopeBase,
      envelopeSha256B64,
      envelopeMacB64,
    };

    return {
      envelope: rotatedEnvelope,
      payload: rotatedPayload,
      session: { mekKey, envelopeMacKey, vaultId: rotatedEnvelope.vaultId },
    };
  } finally {
    newRawMek.fill(0);
  }
}

export function validatePinFormat(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

export function validatePassphraseStrength(passphrase: string): {
  valid: boolean;
  reason?: string;
} {
  if (passphrase.length < 12) {
    return { valid: false, reason: 'Passphrase must be at least 12 characters long.' };
  }
  const hasLower = /[a-z]/.test(passphrase);
  const hasUpper = /[A-Z]/.test(passphrase);
  const hasDigit = /\d/.test(passphrase);
  const hasSymbol = /[^a-zA-Z0-9]/.test(passphrase);
  const variety = [hasLower, hasUpper, hasDigit, hasSymbol].filter(Boolean).length;
  if (variety < 3) {
    return {
      valid: false,
      reason: 'Include at least 3 character types (uppercase, lowercase, numbers, symbols).',
    };
  }
  return { valid: true };
}
