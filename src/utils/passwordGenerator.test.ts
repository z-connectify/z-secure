import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PASSWORD_GENERATOR_OPTIONS,
  generateNumericPin,
  generateSecurePassword,
} from './passwordGenerator';
import { VaultPayloadSchema } from '../types/vault';

describe('passwordGenerator', () => {
  it('generates passwords matching requested length and all selected classes', () => {
    const pw = generateSecurePassword({
      ...DEFAULT_PASSWORD_GENERATOR_OPTIONS,
      length: 24,
    });
    expect(pw).toHaveLength(24);
    expect(/[A-Z]/.test(pw)).toBe(true);
    expect(/[a-z]/.test(pw)).toBe(true);
    expect(/[0-9]/.test(pw)).toBe(true);
    expect(/[!@#$%^&*()\-_=+[\]{}]/.test(pw)).toBe(true);
  });

  it('respects class exclusions and clamps minimum length', () => {
    const pw = generateSecurePassword({
      length: 4,
      uppercase: false,
      lowercase: true,
      digits: true,
      symbols: false,
    });
    expect(pw).toHaveLength(8);
    expect(/[A-Z]/.test(pw)).toBe(false);
    expect(/^[a-z0-9]+$/.test(pw)).toBe(true);
  });

  it('throws if no character class is selected', () => {
    expect(() =>
      generateSecurePassword({
        length: 12,
        uppercase: false,
        lowercase: false,
        digits: false,
        symbols: false,
      })
    ).toThrow(/at least one/i);
  });

  it('generates numeric PINs of exact requested length', () => {
    expect(generateNumericPin(4)).toMatch(/^\d{4}$/);
    expect(generateNumericPin(6)).toMatch(/^\d{6}$/);
    expect(generateNumericPin(8)).toMatch(/^\d{8}$/);
  });

  it('parses legacy VaultPayload JSON without logins/notes cleanly', () => {
    const legacy = {
      schemaVersion: 1,
      vaultId: '12345678-1234-1234-1234-1234567890ab',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      settings: {
        inactivityTimeoutMinutes: 5,
        clipboardClearSeconds: 30,
        allowHighRiskCardFields: false,
        expiryReminderDays: 60,
        lockOnTabHidden: false,
      },
      accounts: [],
      cards: [],
      recentlyAccessed: [],
    };
    const parsed = VaultPayloadSchema.parse(legacy);
    expect(parsed.logins).toEqual([]);
    expect(parsed.notes).toEqual([]);
  });
});
