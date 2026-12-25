/**
 * Pure error-message sanitizer for ErrorBoundary fallback UI.
 *
 * Ensures temporary diagnostic banners NEVER expose OAuth tokens, JWTs,
 * Bearer headers, email addresses, query strings, long secret blobs,
 * or multi-line stack traces.
 */

const DEFAULT_MAX_LENGTH = 240;

const REDACT_BEARER = /Bearer\s+[A-Za-z0-9._~+/=-]+/gi;
const REDACT_GOOGLE_OAUTH = /\bya29\.[A-Za-z0-9._-]+/g;
const REDACT_JWT = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;
const REDACT_EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const REDACT_URL_PARAMS = /(https?:\/\/[^\s?#]+)(?:\?[^\s#]*)?(?:#[^\s]*)?/gi;
const REDACT_LONG_SECRET = /\b(?=[A-Za-z0-9+/_-]*[A-Za-z])(?=[A-Za-z0-9+/_-]*[0-9])[A-Za-z0-9+/_-]{24,}={0,2}\b/g;

function extractFirstLine(raw: string): string {
  const lines = raw.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed) return trimmed;
  }
  return '';
}

export function sanitizeErrorMessage(raw: unknown, maxLength = DEFAULT_MAX_LENGTH): string {
  let text = '';
  if (typeof raw === 'string') {
    text = raw;
  } else if (raw instanceof Error) {
    text = raw.message || '';
  } else if (raw && typeof raw === 'object' && 'message' in raw) {
    const candidate = (raw as { message?: unknown }).message;
    if (typeof candidate === 'string') {
      text = candidate;
    }
  }

  const firstLine = extractFirstLine(text);
  if (!firstLine) {
    return 'Unexpected runtime error.';
  }

  const sanitized = firstLine
    .replace(REDACT_BEARER, 'Bearer [redacted]')
    .replace(REDACT_GOOGLE_OAUTH, '[redacted-token]')
    .replace(REDACT_JWT, '[redacted-jwt]')
    .replace(REDACT_EMAIL, '[redacted-email]')
    .replace(REDACT_URL_PARAMS, '$1')
    .replace(REDACT_LONG_SECRET, '[redacted-secret]')
    .replace(/\s+/g, ' ')
    .trim();

  if (!sanitized) {
    return 'Unexpected runtime error.';
  }

  if (sanitized.length > maxLength) {
    return `${sanitized.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
  }

  return sanitized;
}

export function formatBoundaryError(error: unknown, maxLength = DEFAULT_MAX_LENGTH): string {
  let name = '';
  if (error instanceof Error && typeof error.name === 'string') {
    const cleaned = error.name.replace(/[^A-Za-z0-9_]/g, '').slice(0, 40);
    if (cleaned && cleaned !== 'Error') {
      name = cleaned;
    }
  }
  const message = sanitizeErrorMessage(error, maxLength);
  if (!name) return message;
  const combined = `${name}: ${message}`;
  if (combined.length > maxLength) {
    return `${combined.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
  }
  return combined;
}
