/**
 * Cryptographically strong password & PIN generator using Web Crypto CSPRNG
 * (`crypto.getRandomValues`) with rejection sampling to eliminate modulo bias.
 */

export interface PasswordGeneratorOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  digits: boolean;
  symbols: boolean;
}

export const DEFAULT_PASSWORD_GENERATOR_OPTIONS: PasswordGeneratorOptions = {
  length: 20,
  uppercase: true,
  lowercase: true,
  digits: true,
  symbols: true,
};

const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '0123456789';
const SYMBOLS = '!@#$%^&*()-_=+[]{}';

function secureRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new Error('Range upper bound must be a positive integer.');
  }
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues) {
    throw new Error('Web Crypto CSPRNG is unavailable in this environment.');
  }
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  const buf = new Uint32Array(1);
  let value: number;
  do {
    cryptoApi.getRandomValues(buf);
    value = buf[0]!;
  } while (value >= limit);
  return value % maxExclusive;
}

function secureShuffle(chars: string[]): string[] {
  const out = [...chars];
  for (let i = out.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

export function generateSecurePassword(options: PasswordGeneratorOptions): string {
  const safeLength = Math.min(64, Math.max(8, Math.floor(options.length)));
  const pools: string[] = [];
  if (options.uppercase) pools.push(UPPER);
  if (options.lowercase) pools.push(LOWER);
  if (options.digits) pools.push(DIGITS);
  if (options.symbols) pools.push(SYMBOLS);

  if (pools.length === 0) {
    throw new Error('Select at least one character type.');
  }

  const combined = pools.join('');
  const chars: string[] = [];

  // Guarantee at least one character from each selected character class
  for (const pool of pools) {
    chars.push(pool[secureRandomInt(pool.length)]!);
  }

  while (chars.length < safeLength) {
    chars.push(combined[secureRandomInt(combined.length)]!);
  }

  return secureShuffle(chars).join('').slice(0, safeLength);
}

export function generateNumericPin(digits: 4 | 6 | 8 = 6): string {
  const chars: string[] = [];
  for (let i = 0; i < digits; i++) {
    chars.push(DIGITS[secureRandomInt(DIGITS.length)]!);
  }
  return chars.join('');
}
