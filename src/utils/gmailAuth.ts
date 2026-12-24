export interface SmartGmailAutocompleteResult {
  value: string;
  didAutocomplete: boolean;
  selectionStart?: number;
  selectionEnd?: number;
}

export type GoogleEmailKind = 'empty' | 'incomplete' | 'gmail' | 'workspace' | 'invalid';

export interface GoogleEmailValidation {
  valid: boolean;
  normalized: string;
  kind: GoogleEmailKind;
  message: string;
}

const GMAIL_DOMAINS = new Set(['gmail.com', 'googlemail.com']);

const EMAIL_FORMAT_RE =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+)$/;

/**
 * Smart '@' -> '@gmail.com' auto-complete helper.
 *
 * Rules:
 * - Only triggers on forward insertion (nextValue.length > previousValue.length),
 *   so backspace, delete, or trimming NEVER re-inserts 'gmail.com'.
 * - Only triggers when there was no '@' previously and the newly entered string
 *   ends with '@' after a non-empty local part with no whitespace.
 * - Returns selectionStart/selectionEnd highlighting 'gmail.com' so Workspace users
 *   can immediately overwrite the domain by continuing to type, while Gmail users
 *   can submit right away.
 */
export function applySmartGmailAutocomplete(
  previousValue: string,
  nextValue: string
): SmartGmailAutocompleteResult {
  if (nextValue.length <= previousValue.length) {
    return { value: nextValue, didAutocomplete: false };
  }

  if (
    !previousValue.includes('@') &&
    nextValue.endsWith('@') &&
    nextValue.length > 1 &&
    !/\s/.test(nextValue)
  ) {
    const localPart = nextValue.slice(0, -1);
    if (localPart.length > 0 && !localPart.includes('@')) {
      const completed = `${nextValue}gmail.com`;
      return {
        value: completed,
        didAutocomplete: true,
        selectionStart: nextValue.length,
        selectionEnd: completed.length,
      };
    }
  }

  return { value: nextValue, didAutocomplete: false };
}

/**
 * Validates consumer @gmail.com / @googlemail.com addresses as well as
 * custom Google Workspace domains required for Google Drive vault storage.
 */
export function validateGoogleEmail(rawInput: string): GoogleEmailValidation {
  const normalized = rawInput.trim().toLowerCase();

  if (!normalized) {
    return {
      valid: false,
      normalized: '',
      kind: 'empty',
      message: '',
    };
  }

  if (!normalized.includes('@') || normalized.endsWith('@')) {
    return {
      valid: false,
      normalized,
      kind: 'incomplete',
      message: 'Type "@" to auto-complete @gmail.com, or enter your Google Workspace email.',
    };
  }

  const match = EMAIL_FORMAT_RE.exec(normalized);
  if (!match) {
    return {
      valid: false,
      normalized,
      kind: 'invalid',
      message: 'Enter a valid @gmail.com or Google Workspace email to connect Google Drive.',
    };
  }

  const [localPart] = normalized.split('@');
  const domain = match[1];

  if (/^\.|\.$|\.\./.test(localPart) || !/\.[a-z]{2,}$/.test(domain)) {
    return {
      valid: false,
      normalized,
      kind: 'invalid',
      message: 'Enter a valid @gmail.com or Google Workspace email to connect Google Drive.',
    };
  }

  if (GMAIL_DOMAINS.has(domain)) {
    return {
      valid: true,
      normalized,
      kind: 'gmail',
      message: 'Gmail verified — your encrypted vault will sync with this account’s Google Drive.',
    };
  }

  return {
    valid: true,
    normalized,
    kind: 'workspace',
    message: 'Google Workspace domain — make sure Google Drive is enabled for this account.',
  };
}
