import { describe, expect, it } from 'vitest';
import {
  computeVaultHealthReport,
  evaluatePasswordStrength,
  getItemMonogram,
  getSafeDomainLabel,
} from './vaultHealth';
import { createEmptyVaultPayload } from '../types/vault';

describe('vaultHealth utilities', () => {
  it('scores password strength accurately across empty, weak, fair, and strong inputs', () => {
    expect(evaluatePasswordStrength('').score).toBe(0);
    expect(evaluatePasswordStrength('1234').score).toBe(0);
    expect(evaluatePasswordStrength('password').score).toBeLessThanOrEqual(1);
    expect(evaluatePasswordStrength('Tr0ub4dor&3!xK9#pQ2').score).toBe(4);
  });

  it('computes a local security health report flagging weak and reused passwords', () => {
    const payload = createEmptyVaultPayload('vault-test-123456');
    payload.logins.push(
      {
        id: 'l1',
        serviceName: 'Alpha Mail',
        username: 'a@example.com',
        password: 'weak',
        url: 'https://mail.example.com',
        category: 'Login',
        notes: '',
        isFavorite: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'l2',
        serviceName: 'Beta Portal',
        username: 'b@example.com',
        password: 'weak',
        url: '',
        category: 'Login',
        notes: '',
        isFavorite: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
    );

    const report = computeVaultHealthReport(payload, null);
    expect(report.weakPasswordCount).toBe(2);
    expect(report.reusedPasswordCount).toBe(2);
    expect(report.score).toBeLessThan(80);
    expect(report.issues.some((i) => i.id === 'weak-passwords')).toBe(true);
    expect(report.issues.some((i) => i.id === 'reused-passwords')).toBe(true);
  });

  it('extracts safe HTTPS hostnames and monograms cleanly', () => {
    expect(getSafeDomainLabel('https://www.hdfcbank.com/login')).toBe('hdfcbank.com');
    expect(getSafeDomainLabel('http://insecure.example.com')).toBeNull();
    expect(getSafeDomainLabel('javascript:alert(1)')).toBeNull();
    expect(getItemMonogram('HDFC Bank')).toBe('HB');
    expect(getItemMonogram('GitHub')).toBe('GI');
  });
});
