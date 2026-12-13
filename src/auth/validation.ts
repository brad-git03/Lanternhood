export const TERMS_VERSION = '2026-12-13';

export type SignUpField = 'username' | 'email' | 'password' | 'confirmPassword' | 'acceptedTerms';

export interface SignUpInput {
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
}

export interface NormalizedSignUp {
  username: string;
  email: string;
  password: string;
  termsVersion: string;
}

export type ValidationResult<T = void> =
  | (T extends void ? { ok: true } : { ok: true; value: T })
  | { ok: false; error: string };

const USERNAME_RE = /^[A-Za-z0-9_-]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateUsername(raw: string): ValidationResult<string> {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Username is required.' };
  }
  if (trimmed.length < 3 || trimmed.length > 20) {
    return { ok: false, error: 'Username must be 3–20 characters.' };
  }
  if (!USERNAME_RE.test(trimmed)) {
    return { ok: false, error: 'Use only letters, numbers, underscores (_), or hyphens (-).' };
  }
  return { ok: true, value: trimmed };
}

export function validateEmail(raw: string): ValidationResult<string> {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) {
    return { ok: false, error: 'Email address is required.' };
  }
  if (normalized.length > 254 || !EMAIL_RE.test(normalized)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  return { ok: true, value: normalized };
}

export function validatePassword(raw: string): ValidationResult {
  if (!raw) {
    return { ok: false, error: 'Password is required.' };
  }
  if (raw.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters.' };
  }
  if (!/[A-Za-z]/.test(raw) || !/[0-9]/.test(raw)) {
    return { ok: false, error: 'Password must include at least one letter and one number.' };
  }
  return { ok: true };
}

export function validateConfirmPassword(password: string, confirm: string): ValidationResult {
  if (!confirm) {
    return { ok: false, error: 'Please confirm your password.' };
  }
  if (password !== confirm) {
    return { ok: false, error: 'Passwords do not match.' };
  }
  return { ok: true };
}

export function validateSignUpForm(
  input: SignUpInput,
): { ok: true; normalized: NormalizedSignUp } | { ok: false; errors: Partial<Record<SignUpField, string>> } {
  const errors: Partial<Record<SignUpField, string>> = {};

  const u = validateUsername(input.username);
  if (!u.ok) errors.username = u.error;

  const e = validateEmail(input.email);
  if (!e.ok) errors.email = e.error;

  const p = validatePassword(input.password);
  if (!p.ok) errors.password = p.error;

  const c = validateConfirmPassword(input.password, input.confirmPassword);
  if (!c.ok) errors.confirmPassword = c.error;

  if (!input.acceptedTerms) {
    errors.acceptedTerms = 'You must agree to the Terms & Conditions to create an account.';
  }

  if (Object.keys(errors).length > 0 || !u.ok || !e.ok) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    normalized: {
      username: u.value,
      email: e.value,
      password: input.password,
      termsVersion: TERMS_VERSION,
    },
  };
}

export function validateResetPasswordForm(
  password: string,
  confirmPassword: string,
): { ok: true } | { ok: false; errors: Partial<Record<'password' | 'confirmPassword', string>> } {
  const errors: Partial<Record<'password' | 'confirmPassword', string>> = {};
  const p = validatePassword(password);
  if (!p.ok) errors.password = p.error;
  const c = validateConfirmPassword(password, confirmPassword);
  if (!c.ok) errors.confirmPassword = c.error;
  return Object.keys(errors).length === 0 ? { ok: true } : { ok: false, errors };
}

export function looksLikeEmail(identifier: string): boolean {
  return identifier.trim().includes('@');
}
