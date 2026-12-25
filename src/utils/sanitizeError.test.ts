import { describe, expect, it } from 'vitest';
import { formatBoundaryError, sanitizeErrorMessage } from './sanitizeError';

describe('sanitizeErrorMessage', () => {
  it('preserves readable React minified error messages and base URLs', () => {
    const msg =
      'Minified React error #185; visit https://react.dev/errors/185?args[]=foo&bar=baz for the full message.';
    const out = sanitizeErrorMessage(new Error(msg));
    expect(out).toBe(
      'Minified React error #185; visit https://react.dev/errors/185 for the full message.'
    );
    expect(out).not.toContain('args=');
    expect(out).not.toContain('bar=baz');
  });

  it('strips Google OAuth tokens, Bearer headers, and JWTs', () => {
    const raw =
      'Failed with ya29.a0AfH6SMB_secretToken12345 and Bearer super.secret.value plus eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sig_abc';
    const out = sanitizeErrorMessage(raw);
    expect(out).not.toContain('ya29.');
    expect(out).not.toContain('super.secret.value');
    expect(out).not.toContain('eyJhbGciOi');
    expect(out).toContain('[redacted-token]');
    expect(out).toContain('Bearer [redacted]');
    expect(out).toContain('[redacted-jwt]');
  });

  it('strips email addresses and long secret-like blobs', () => {
    const raw = 'User alice.smith@gmail.com failed key a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6';
    const out = sanitizeErrorMessage(raw);
    expect(out).not.toContain('alice.smith@gmail.com');
    expect(out).not.toContain('a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6');
    expect(out).toContain('[redacted-email]');
    expect(out).toContain('[redacted-secret]');
  });

  it('retains only the first line and strips stack traces', () => {
    const raw = 'Cannot read properties of undefined\n    at VaultShell (bundle.js:10:20)\n    at render';
    expect(sanitizeErrorMessage(raw)).toBe('Cannot read properties of undefined');
  });

  it('truncates long messages to the configured maximum length', () => {
    const longMsg = `Error detail ${'word '.repeat(80)}`;
    const out = sanitizeErrorMessage(longMsg, 120);
    expect(out.length).toBeLessThanOrEqual(120);
    expect(out.endsWith('…')).toBe(true);
  });

  it('falls back cleanly for empty or non-Error inputs', () => {
    expect(sanitizeErrorMessage(null)).toBe('Unexpected runtime error.');
    expect(sanitizeErrorMessage('')).toBe('Unexpected runtime error.');
    expect(sanitizeErrorMessage('   \n  ')).toBe('Unexpected runtime error.');
  });
});

describe('formatBoundaryError', () => {
  it('prefixes non-generic error names cleanly', () => {
    const err = new TypeError('reading settings failed');
    expect(formatBoundaryError(err)).toBe('TypeError: reading settings failed');
  });

  it('omits generic Error prefix', () => {
    expect(formatBoundaryError(new Error('Plain failure'))).toBe('Plain failure');
  });
});
