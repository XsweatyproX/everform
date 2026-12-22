/**
 * Habimora authentication, username, and password validation primitives.
 * Portable across browser, Node.js server, and React Native.
 */

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;
export const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/;

export const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'support',
  'official',
  'habimora',
  'everform',
  'system',
  'root',
  'guest',
  'anonymous',
  'moderator',
  'mod',
  'help',
  'security',
  'staff',
  'owner',
  'api',
  'auth',
  'null',
  'undefined',
  'dashboard',
  'settings',
  'account',
  'profile',
  'explore',
  'terms',
  'privacy',
]);

export type UsernameValidationErrorCode =
  | 'too_short'
  | 'too_long'
  | 'invalid_characters'
  | 'reserved';

export interface UsernameValidationResult {
  valid: boolean;
  normalized: string;
  error?: UsernameValidationErrorCode;
  message?: string;
}

export function normalizeUsername(input: string): string {
  return (input || '').trim().toLowerCase();
}

export function validateUsername(input: string): UsernameValidationResult {
  const trimmed = (input || '').trim();
  const normalized = normalizeUsername(trimmed);

  if (trimmed.length < USERNAME_MIN_LENGTH) {
    return {
      valid: false,
      normalized,
      error: 'too_short',
      message: 'Username is too short (min 3 characters).',
    };
  }

  if (trimmed.length > USERNAME_MAX_LENGTH) {
    return {
      valid: false,
      normalized,
      error: 'too_long',
      message: 'Username is too long (max 20 characters).',
    };
  }

  if (!USERNAME_REGEX.test(trimmed)) {
    return {
      valid: false,
      normalized,
      error: 'invalid_characters',
      message: 'Username contains invalid characters. Use letters, numbers, and underscores only.',
    };
  }

  if (RESERVED_USERNAMES.has(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'reserved',
      message: 'This username is reserved and cannot be registered.',
    };
  }

  return {
    valid: true,
    normalized,
  };
}

export interface PasswordStrengthResult {
  valid: boolean;
  score: 0 | 1 | 2 | 3 | 4; // 0=very weak, 1=weak, 2=fair, 3=good, 4=strong
  label: 'Too weak' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  feedback: string[];
}

export function validatePasswordStrength(password: string): PasswordStrengthResult {
  const p = password || '';
  const feedback: string[] = [];

  if (p.length < 8) {
    feedback.push('Must be at least 8 characters long');
  }

  const hasLetters = /[a-zA-Z]/.test(p);
  const hasDigits = /[0-9]/.test(p);
  const hasSymbols = /[^a-zA-Z0-9]/.test(p);

  if (!hasLetters) {
    feedback.push('Add at least one letter');
  }
  if (!hasDigits && !hasSymbols) {
    feedback.push('Add at least one number or symbol');
  }

  let score: 0 | 1 | 2 | 3 | 4 = 0;
  if (p.length >= 8) score = 1;
  if (p.length >= 8 && hasLetters && (hasDigits || hasSymbols)) score = 2;
  if (p.length >= 10 && hasLetters && hasDigits && hasSymbols) score = 3;
  if (p.length >= 14 && hasLetters && hasDigits && hasSymbols && /[A-Z]/.test(p) && /[a-z]/.test(p)) score = 4;

  const labels: Record<number, PasswordStrengthResult['label']> = {
    0: 'Too weak',
    1: 'Weak',
    2: 'Fair',
    3: 'Good',
    4: 'Strong',
  };

  return {
    valid: p.length >= 8 && hasLetters && (hasDigits || hasSymbols),
    score,
    label: labels[score],
    feedback,
  };
}

/**
 * Format a user-friendly 16-character recovery key (4x4 alphanumeric).
 * Example: HBM-8K2A-9M3F-7X4W
 */
export function formatRecoveryKey(rawHex: string): string {
  const clean = rawHex.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const chars = clean.padEnd(12, '9').slice(0, 12);
  return `HBM-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

export function normalizeRecoveryKey(input: string): string {
  return (input || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}
