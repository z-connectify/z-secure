import { describe, expect, it } from 'vitest';
import { applySmartGmailAutocomplete, validateGoogleEmail } from './gmailAuth';

describe('applySmartGmailAutocomplete', () => {
  it('auto-completes gmail.com immediately when typing @ after a username', () => {
    const res = applySmartGmailAutocomplete('avijit', 'avijit@');
    expect(res.didAutocomplete).toBe(true);
    expect(res.value).toBe('avijit@gmail.com');
    expect(res.selectionStart).toBe(7);
    expect(res.selectionEnd).toBe(16);
  });

  it('does NOT re-insert gmail.com when backspacing characters', () => {
    const step1 = applySmartGmailAutocomplete('avijit@gmail.com', 'avijit@gmail.co');
    expect(step1.didAutocomplete).toBe(false);
    expect(step1.value).toBe('avijit@gmail.co');

    const backToAt = applySmartGmailAutocomplete('avijit@g', 'avijit@');
    expect(backToAt.didAutocomplete).toBe(false);
    expect(backToAt.value).toBe('avijit@');
  });

  it('allows overwriting selected gmail.com with a custom Workspace domain', () => {
    const replaced = applySmartGmailAutocomplete('avijit@gmail.com', 'avijit@c');
    expect(replaced.didAutocomplete).toBe(false);
    expect(replaced.value).toBe('avijit@c');

    const continued = applySmartGmailAutocomplete('avijit@c', 'avijit@company.io');
    expect(continued.didAutocomplete).toBe(false);
    expect(continued.value).toBe('avijit@company.io');
  });

  it('does not auto-complete when @ is typed with an empty username or whitespace', () => {
    expect(applySmartGmailAutocomplete('', '@').didAutocomplete).toBe(false);
    expect(applySmartGmailAutocomplete('avi jit', 'avi jit@').didAutocomplete).toBe(false);
  });

  it('does not trigger a second time if an @ already exists', () => {
    const res = applySmartGmailAutocomplete('avijit@company', 'avijit@company@');
    expect(res.didAutocomplete).toBe(false);
    expect(res.value).toBe('avijit@company@');
  });
});

describe('validateGoogleEmail', () => {
  it('validates consumer @gmail.com and @googlemail.com addresses', () => {
    const res = validateGoogleEmail('  Avijit.Connectify@Gmail.com ');
    expect(res.valid).toBe(true);
    expect(res.kind).toBe('gmail');
    expect(res.normalized).toBe('avijit.connectify@gmail.com');

    const alt = validateGoogleEmail('user@googlemail.com');
    expect(alt.valid).toBe(true);
    expect(alt.kind).toBe('gmail');
  });

  it('validates custom Google Workspace domains', () => {
    const res = validateGoogleEmail('finance@z-secure.info');
    expect(res.valid).toBe(true);
    expect(res.kind).toBe('workspace');
    expect(res.normalized).toBe('finance@z-secure.info');
  });

  it('flags incomplete and malformed addresses cleanly', () => {
    expect(validateGoogleEmail('').kind).toBe('empty');
    expect(validateGoogleEmail('avijit').kind).toBe('incomplete');
    expect(validateGoogleEmail('avijit@').kind).toBe('incomplete');
    expect(validateGoogleEmail('avijit@localhost').valid).toBe(false);
    expect(validateGoogleEmail('avijit..test@gmail.com').valid).toBe(false);
    expect(validateGoogleEmail('.avijit@gmail.com').valid).toBe(false);
  });
});
