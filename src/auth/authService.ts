import type { User } from '@supabase/supabase-js';
import { getAuthRedirectUrl, getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
import {
  looksLikeEmail,
  TERMS_VERSION,
  validateEmail,
  validateResetPasswordForm,
  validateSignUpForm,
  validateUsername,
  type SignUpField,
  type SignUpInput,
} from './validation';

export interface AuthAccount {
  userId: string;
  email: string;
  username: string;
  emailConfirmed: boolean;
}

export type SignUpResult =
  | { ok: true; needsEmailVerification: boolean; email: string; username: string }
  | { ok: false; error: string; fieldErrors?: Partial<Record<SignUpField, string>> };

export type SignInResult =
  | { ok: true; account: AuthAccount }
  | { ok: false; error: string; unverifiedEmail?: string };

export type SimpleAuthResult = { ok: true; message?: string } | { ok: false; error: string };

export type AuthCallbackOutcome =
  | { kind: 'none' }
  | { kind: 'verified'; account: AuthAccount | null; message: string }
  | { kind: 'recovery'; email: string | null }
  | { kind: 'error'; message: string };

export { isSupabaseConfigured };

async function resolveAccountFromUser(user: User): Promise<AuthAccount> {
  const client = getSupabaseClient();
  let username = typeof user.user_metadata?.username === 'string' ? user.user_metadata.username.trim() : '';

  if (client) {
    try {
      const { data } = await client
        .from('profiles')
        .select('username')
        .eq('id', user.id)
        .maybeSingle();
      if (data && typeof data.username === 'string' && data.username.trim()) {
        username = data.username.trim();
      }
    } catch {
      // Fall back to user metadata or email prefix if profile table is unreachable.
    }
  }

  if (!username) {
    username = (user.email ?? 'Adventurer').split('@')[0].slice(0, 20) || 'Adventurer';
  }

  return {
    userId: user.id,
    email: user.email ?? '',
    username,
    emailConfirmed: Boolean(user.email_confirmed_at),
  };
}

export async function getCurrentAccount(): Promise<AuthAccount | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client.auth.getSession();
    if (error || !data.session?.user) return null;
    return await resolveAccountFromUser(data.session.user);
  } catch {
    return null;
  }
}

/**
 * Verifies whether the currently signed-in Supabase user is listed in `public.admin_users`.
 * Fail-closed: guests, unconfigured builds, and RPC errors always resolve to `false`.
 */
export async function checkIsCurrentUserAdmin(): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError || !sessionData.session?.user) return false;
    const { data, error } = await client.rpc('is_current_user_admin');
    if (error) return false;
    return Boolean(data);
  } catch {
    return false;
  }
}

export async function checkUsernameAvailable(username: string): Promise<{ available: boolean; error?: string }> {
  const valid = validateUsername(username);
  if (!valid.ok) return { available: false, error: valid.error };

  const client = getSupabaseClient();
  if (!client) return { available: false, error: 'Account service is not configured.' };

  try {
    const { data, error } = await client.rpc('is_username_available', { p_username: valid.value });
    if (error) {
      return { available: true }; // Let signup trigger enforce uniqueness if RPC isn't deployed yet.
    }
    return { available: Boolean(data) };
  } catch {
    return { available: true };
  }
}

export async function signUpWithEmail(input: SignUpInput): Promise<SignUpResult> {
  const validation = validateSignUpForm(input);
  if (!validation.ok) {
    const firstError = Object.values(validation.errors)[0] ?? 'Please check the highlighted fields.';
    return { ok: false, error: firstError, fieldErrors: validation.errors };
  }

  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Account registration is not configured on this build yet.' };
  }

  const { username, email, password } = validation.normalized;

  // Pre-check username availability for instant feedback.
  const availability = await checkUsernameAvailable(username);
  if (!availability.available) {
    const msg = availability.error ?? 'That username is already taken. Please choose another.';
    return { ok: false, error: msg, fieldErrors: { username: msg } };
  }

  try {
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: getAuthRedirectUrl({ auth: 'verified' }),
        data: {
          username,
          terms_accepted_at: new Date().toISOString(),
          terms_version: TERMS_VERSION,
        },
      },
    });

    if (error) {
      const msg = mapAuthError(error.message);
      const lower = error.message.toLowerCase();
      if (lower.includes('profiles_username') || lower.includes('username')) {
        return { ok: false, error: 'That username is already taken.', fieldErrors: { username: 'That username is already taken.' } };
      }
      if (lower.includes('already registered') || lower.includes('user already exists')) {
        return { ok: false, error: msg, fieldErrors: { email: msg } };
      }
      return { ok: false, error: msg };
    }

    // Supabase returns an empty identities array when an email already exists (anti-enumeration).
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      const msg = 'An account with this email already exists. Try signing in instead.';
      return { ok: false, error: msg, fieldErrors: { email: msg } };
    }

    const needsEmailVerification = !data.session;
    return {
      ok: true,
      needsEmailVerification,
      email,
      username,
    };
  } catch {
    return { ok: false, error: 'Could not reach the account server. Please check your connection and try again.' };
  }
}

export async function signInWithIdentifier(identifier: string, password: string): Promise<SignInResult> {
  const cleanId = identifier.trim();
  if (!cleanId) {
    return { ok: false, error: 'Please enter your username or email.' };
  }
  if (!password) {
    return { ok: false, error: 'Please enter your password.' };
  }

  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Account sign-in is not configured on this build yet.' };
  }

  let emailToUse = cleanId.toLowerCase();
  if (!looksLikeEmail(cleanId)) {
    try {
      const { data, error } = await client.rpc('get_email_by_username', { p_username: cleanId });
      if (error || !data || typeof data !== 'string') {
        return { ok: false, error: 'Invalid username/email or password.' };
      }
      emailToUse = data.trim().toLowerCase();
    } catch {
      return { ok: false, error: 'Could not reach the account server. Please try again.' };
    }
  }

  try {
    const { data, error } = await client.auth.signInWithPassword({
      email: emailToUse,
      password,
    });

    if (error) {
      if (error.message.toLowerCase().includes('email not confirmed')) {
        return {
          ok: false,
          error: 'Please verify your email address before signing in. Check your inbox for the confirmation link.',
          unverifiedEmail: emailToUse,
        };
      }
      return { ok: false, error: mapAuthError(error.message) };
    }

    if (!data.user) {
      return { ok: false, error: 'Sign in did not return a user session. Please try again.' };
    }

    const account = await resolveAccountFromUser(data.user);
    return { ok: true, account };
  } catch {
    return { ok: false, error: 'Could not reach the account server. Please check your connection.' };
  }
}

export async function resendVerificationEmail(email: string): Promise<SimpleAuthResult> {
  const valid = validateEmail(email);
  if (!valid.ok) return { ok: false, error: valid.error };

  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Account service is not configured.' };

  try {
    const { error } = await client.auth.resend({
      type: 'signup',
      email: valid.value,
      options: {
        emailRedirectTo: getAuthRedirectUrl({ auth: 'verified' }),
      },
    });
    if (error) return { ok: false, error: mapAuthError(error.message) };
    return { ok: true, message: `Confirmation email resent to ${valid.value}.` };
  } catch {
    return { ok: false, error: 'Could not resend confirmation email. Please try again.' };
  }
}

export async function requestPasswordReset(email: string): Promise<SimpleAuthResult> {
  const valid = validateEmail(email);
  if (!valid.ok) return { ok: false, error: valid.error };

  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Account service is not configured.' };

  try {
    const { error } = await client.auth.resetPasswordForEmail(valid.value, {
      redirectTo: getAuthRedirectUrl({ auth: 'recovery' }),
    });
    if (error) return { ok: false, error: mapAuthError(error.message) };
    return {
      ok: true,
      message: `If an account exists for ${valid.value}, a password reset link has been sent.`,
    };
  } catch {
    return { ok: false, error: 'Could not send reset email. Please try again.' };
  }
}

export async function updatePassword(newPassword: string, confirmPassword: string): Promise<SimpleAuthResult> {
  const validation = validateResetPasswordForm(newPassword, confirmPassword);
  if (!validation.ok) {
    return { ok: false, error: Object.values(validation.errors)[0] ?? 'Invalid password.' };
  }

  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Account service is not configured.' };

  try {
    const { error } = await client.auth.updateUser({ password: newPassword });
    if (error) return { ok: false, error: mapAuthError(error.message) };
    return { ok: true, message: 'Password updated! You can now continue into Lanternhold.' };
  } catch {
    return { ok: false, error: 'Could not update password. Please try again.' };
  }
}

export async function signOutAccount(scope: 'global' | 'local' = 'global'): Promise<SimpleAuthResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: true };
  try {
    const { error } = await client.auth.signOut({ scope });
    if (error) {
      // Local sign-out can clear this device's session before server revocation fails.
      if (scope === 'local') {
        const current = await client.auth.getSession();
        if (!current.error && !current.data.session) return { ok: true };
      }
      return { ok: false, error: mapAuthError(error.message) };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not sign out right now.' };
  }
}

/**
 * Handles Supabase email verification and password recovery redirect URLs on app boot.
 * Cleans auth query/hash parameters from the address bar once processed.
 */
export async function handleAuthUrlCallback(): Promise<AuthCallbackOutcome> {
  if (typeof window === 'undefined') return { kind: 'none' };
  const client = getSupabaseClient();
  if (!client) return { kind: 'none' };

  const url = new URL(window.location.href);
  const query = url.searchParams;
  const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''));

  const errorDesc = query.get('error_description') || hashParams.get('error_description');
  const errorCode = query.get('error') || hashParams.get('error');
  const authMode = query.get('auth') || hashParams.get('type');
  const code = query.get('code');
  const hasHashToken = Boolean(hashParams.get('access_token') || hashParams.get('type'));

  if (!errorDesc && !errorCode && !authMode && !code && !hasHashToken) {
    return { kind: 'none' };
  }

  const cleanUrl = () => {
    try {
      window.history.replaceState({}, document.title, url.pathname);
    } catch {
      // Ignore in restricted environments.
    }
  };

  if (errorDesc || errorCode) {
    cleanUrl();
    return {
      kind: 'error',
      message: mapAuthError(errorDesc || errorCode || 'Verification link is invalid or expired.'),
    };
  }

  if (code) {
    try {
      const { error } = await client.auth.exchangeCodeForSession(code);
      if (error) {
        const lower = error.message.toLowerCase();
        const isPkceMismatch = lower.includes('code verifier') || lower.includes('pkce');
        // For email verification links opened in a different browser/device (e.g. desktop app -> Chrome),
        // Supabase already confirmed the email before redirecting; treat it as verified instead of an error.
        if (isPkceMismatch && (authMode === 'verified' || authMode === 'signup')) {
          cleanUrl();
          return {
            kind: 'verified',
            account: null,
            message: 'Email verified! You can now sign in with your username or email.',
          };
        }
        cleanUrl();
        return { kind: 'error', message: mapAuthError(error.message) };
      }
    } catch {
      cleanUrl();
      return { kind: 'error', message: 'Verification link could not be processed. Please request a new one.' };
    }
  }

  const account = await getCurrentAccount();
  cleanUrl();

  if (authMode === 'recovery') {
    return { kind: 'recovery', email: account?.email ?? null };
  }

  if (authMode === 'verified' || authMode === 'signup' || code || hasHashToken) {
    return {
      kind: 'verified',
      account,
      message: account
        ? `Email verified! Welcome, ${account.username}.`
        : 'Email verified! You can now sign in with your username or email.',
    };
  }

  return { kind: 'none' };
}

function mapAuthError(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Invalid username/email or password.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please verify your email address before signing in.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests') || lower.includes('for security purposes')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (lower.includes('code verifier') || lower.includes('pkce')) {
    return 'This link was opened in a different browser or app than where it was requested. Please request a new link from here or sign in directly.';
  }
  if (lower.includes('expired') || lower.includes('otp_expired') || lower.includes('invalid token')) {
    return 'This verification or reset link has expired. Please request a new one.';
  }
  if (lower.includes('already registered') || lower.includes('already exists')) {
    return 'An account with this email already exists.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password must be at least 8 characters with a letter and a number.';
  }
  return raw;
}
