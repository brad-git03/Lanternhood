import { describe, expect, it } from 'vitest';
import {
  looksLikeEmail,
  TERMS_VERSION,
  validateConfirmPassword,
  validateEmail,
  validatePassword,
  validateResetPasswordForm,
  validateSignUpForm,
  validateUsername,
} from './validation';

describe('auth validation', () => {
  it('validates usernames (3–20 chars, alphanumeric/_/-)', () => {
    expect(validateUsername('ab')).toEqual({ ok: false, error: 'Username must be 3–20 characters.' });
    expect(validateUsername('a'.repeat(21))).toEqual({ ok: false, error: 'Username must be 3–20 characters.' });
    expect(validateUsername('bad name!')).toEqual({
      ok: false,
      error: 'Use only letters, numbers, underscores (_), or hyphens (-).',
    });
    expect(validateUsername('  Lantern_01-K  ')).toEqual({ ok: true, value: 'Lantern_01-K' });
  });

  it('validates and normalizes emails', () => {
    expect(validateEmail('')).toEqual({ ok: false, error: 'Email address is required.' });
    expect(validateEmail('not-an-email')).toEqual({ ok: false, error: 'Please enter a valid email address.' });
    expect(validateEmail('  Hero@LanternHold.GG ')).toEqual({ ok: true, value: 'hero@lanternhold.gg' });
  });

  it('validates passwords (8+ chars, letter and number)', () => {
    expect(validatePassword('short1')).toEqual({ ok: false, error: 'Password must be at least 8 characters.' });
    expect(validatePassword('onlyletters')).toEqual({
      ok: false,
      error: 'Password must include at least one letter and one number.',
    });
    expect(validatePassword('12345678')).toEqual({
      ok: false,
      error: 'Password must include at least one letter and one number.',
    });
    expect(validatePassword('Lantern99')).toEqual({ ok: true });
  });

  it('validates confirm password matching', () => {
    expect(validateConfirmPassword('Lantern99', '')).toEqual({ ok: false, error: 'Please confirm your password.' });
    expect(validateConfirmPassword('Lantern99', 'Lantern98')).toEqual({ ok: false, error: 'Passwords do not match.' });
    expect(validateConfirmPassword('Lantern99', 'Lantern99')).toEqual({ ok: true });
  });

  it('validates full sign-up form including Terms & Conditions', () => {
    const bad = validateSignUpForm({
      username: 'x',
      email: 'bad',
      password: 'abc',
      confirmPassword: 'xyz',
      acceptedTerms: false,
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errors.username).toBeTruthy();
      expect(bad.errors.email).toBeTruthy();
      expect(bad.errors.password).toBeTruthy();
      expect(bad.errors.confirmPassword).toBeTruthy();
      expect(bad.errors.acceptedTerms).toBeTruthy();
    }

    const good = validateSignUpForm({
      username: '  Aldric_9 ',
      email: ' ALDRIC@Example.com ',
      password: 'Password1',
      confirmPassword: 'Password1',
      acceptedTerms: true,
    });
    expect(good).toEqual({
      ok: true,
      normalized: {
        username: 'Aldric_9',
        email: 'aldric@example.com',
        password: 'Password1',
        termsVersion: TERMS_VERSION,
      },
    });
  });

  it('validates reset password form and identifier detection', () => {
    expect(validateResetPasswordForm('abc', 'def').ok).toBe(false);
    expect(validateResetPasswordForm('NewPass12', 'NewPass12')).toEqual({ ok: true });
    expect(looksLikeEmail('player@test.com')).toBe(true);
    expect(looksLikeEmail('LanternKeeper')).toBe(false);
  });
});
