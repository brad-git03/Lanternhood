import './authModals.css';
import {
  checkUsernameAvailable,
  requestPasswordReset,
  resendVerificationEmail,
  signInWithIdentifier,
  signUpWithEmail,
  updatePassword,
  type AuthAccount,
} from '../auth/authService';
import type { SaveSummary } from '../auth/cloudSave';
import {
  TERMS_VERSION,
  validateConfirmPassword,
  validateEmail,
  validatePassword,
  validateUsername,
  type SignUpField,
} from '../auth/validation';

export type AuthModalView = 'signup' | 'signin' | 'verify-pending' | 'forgot' | 'reset-password';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatUpdatedAt(iso?: string): string {
  if (!iso) return 'On this device';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Saved in cloud';
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function openTermsModal(host: HTMLElement, onAccept?: () => void): void {
  document.getElementById('terms-conditions-modal')?.remove();

  const dialog = document.createElement('dialog');
  dialog.id = 'terms-conditions-modal';
  dialog.className = 'auth-dialog is-wide';
  dialog.setAttribute('aria-labelledby', 'terms-modal-title');

  dialog.innerHTML = `
    <div class="auth-frame">
      <header class="auth-header">
        <span class="auth-eyebrow">THE LAST LANTERN · VERSION ${escapeHtml(TERMS_VERSION)}</span>
        <h2 id="terms-modal-title" class="auth-title">Terms &amp; Conditions</h2>
        <button id="terms-close-x" type="button" class="auth-close" aria-label="Close Terms & Conditions">×</button>
      </header>
      <div class="auth-body">
        <div class="auth-terms-doc">
          <p>Welcome to <strong>The Last Lantern</strong>. By creating an account, you agree to the following terms:</p>

          <h3>1. Account &amp; Eligibility</h3>
          <ul>
            <li>You must provide a valid email address and confirm it via the verification link to activate your account.</li>
            <li>You are responsible for keeping your password confidential and for activity under your account.</li>
            <li>Usernames must be respectful and may not impersonate others or contain offensive language.</li>
          </ul>

          <h3>2. Cloud Saves &amp; Game Progress</h3>
          <ul>
            <li>When signed in, your progression is backed up to our cloud database so you can play across devices.</li>
            <li>The game is under active development; balance, features, and save schemas may evolve over time.</li>
          </ul>

          <h3>3. Fair Play</h3>
          <ul>
            <li>Do not attempt to disrupt, exploit, or interfere with other players or game services.</li>
            <li>We reserve the right to suspend accounts that abuse the service or violate these terms.</li>
          </ul>

          <h3>4. Privacy &amp; Email</h3>
          <ul>
            <li>Your email address is used strictly for account verification, sign-in, and password recovery.</li>
            <li>We do not sell your personal information or send unsolicited marketing emails.</li>
          </ul>
        </div>
      </div>
      <footer class="auth-terms-footer">
        <button id="terms-close-btn" type="button" class="auth-secondary-btn">Close</button>
        <button id="terms-accept-btn" type="button" class="auth-submit-btn">I Agree</button>
      </footer>
    </div>
  `;

  host.appendChild(dialog);
  const close = () => {
    dialog.close();
    dialog.remove();
  };

  dialog.querySelector('#terms-close-x')?.addEventListener('click', close);
  dialog.querySelector('#terms-close-btn')?.addEventListener('click', close);
  dialog.querySelector('#terms-accept-btn')?.addEventListener('click', () => {
    onAccept?.();
    close();
  });
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });

  dialog.showModal();
}

export interface OpenAuthModalOptions {
  host: HTMLElement;
  initialView: AuthModalView;
  initialEmail?: string;
  initialBanner?: { text: string; tone: 'ok' | 'error' };
  onSignedIn: (account: AuthAccount) => void;
  onPasswordUpdated?: () => void;
}

export function openAuthModal(opts: OpenAuthModalOptions): void {
  document.getElementById('lantern-auth-modal')?.remove();

  const dialog = document.createElement('dialog');
  dialog.id = 'lantern-auth-modal';
  dialog.className = 'auth-dialog';
  dialog.setAttribute('aria-labelledby', 'auth-modal-title');

  let view: AuthModalView = opts.initialView;
  let pendingEmail = opts.initialEmail ?? '';
  let resendCooldown = 0;
  let cooldownTimer: number | null = null;

  const close = () => {
    if (cooldownTimer !== null) {
      window.clearInterval(cooldownTimer);
      cooldownTimer = null;
    }
    dialog.close();
    dialog.remove();
  };

  const wirePasswordToggle = (btnId: string, inputId: string) => {
    const btn = dialog.querySelector<HTMLButtonElement>(`#${btnId}`);
    const input = dialog.querySelector<HTMLInputElement>(`#${inputId}`);
    if (!btn || !input) return;
    btn.addEventListener('click', () => {
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.textContent = showing ? 'Show' : 'Hide';
      btn.setAttribute('aria-pressed', String(!showing));
    });
  };

  const render = (banner?: { text: string; tone: 'ok' | 'error' }) => {
    if (cooldownTimer !== null) {
      window.clearInterval(cooldownTimer);
      cooldownTimer = null;
    }

    if (view === 'signup') {
      dialog.innerHTML = `
        <div class="auth-frame">
          <header class="auth-header">
            <span class="auth-eyebrow">LANTERNHOLD ACCOUNT</span>
            <h2 id="auth-modal-title" class="auth-title">Create Account</h2>
            <button id="auth-close-btn" type="button" class="auth-close" aria-label="Close">×</button>
          </header>
          <div class="auth-body">
            <div id="auth-banner" class="auth-banner" role="alert"${banner ? ` data-tone="${banner.tone}"` : ''}>${banner ? escapeHtml(banner.text) : ''}</div>
            <form id="auth-signup-form" class="auth-form" novalidate>
              <div class="auth-field">
                <label class="auth-label" for="signup-username">
                  <span>Username</span>
                  <span class="auth-label-hint">3–20 chars</span>
                </label>
                <input id="signup-username" class="auth-input" type="text" maxlength="20" autocomplete="username" placeholder="e.g. LanternKeeper" required>
                <p id="signup-username-note" class="auth-field-note"></p>
                <p id="signup-username-err" class="auth-field-error"></p>
              </div>

              <div class="auth-field">
                <label class="auth-label" for="signup-email">
                  <span>Email Address</span>
                  <span class="auth-label-hint">For verification</span>
                </label>
                <input id="signup-email" class="auth-input" type="email" autocomplete="email" placeholder="you@example.com" value="${escapeHtml(pendingEmail)}" required>
                <p id="signup-email-err" class="auth-field-error"></p>
              </div>

              <div class="auth-field">
                <label class="auth-label" for="signup-password">
                  <span>Password</span>
                  <span class="auth-label-hint">8+ chars, letter &amp; number</span>
                </label>
                <div class="auth-input-wrap">
                  <input id="signup-password" class="auth-input" type="password" autocomplete="new-password" placeholder="Create a password" required>
                  <button id="signup-pw-toggle" type="button" class="auth-toggle-pw" aria-pressed="false">Show</button>
                </div>
                <p id="signup-password-err" class="auth-field-error"></p>
              </div>

              <div class="auth-field">
                <label class="auth-label" for="signup-confirm">
                  <span>Confirm Password</span>
                </label>
                <div class="auth-input-wrap">
                  <input id="signup-confirm" class="auth-input" type="password" autocomplete="new-password" placeholder="Re-enter your password" required>
                  <button id="signup-confirm-toggle" type="button" class="auth-toggle-pw" aria-pressed="false">Show</button>
                </div>
                <p id="signup-confirm-err" class="auth-field-error"></p>
              </div>

              <div class="auth-field">
                <label class="auth-terms-row" for="signup-terms">
                  <input id="signup-terms" type="checkbox">
                  <span>
                    I agree to the
                    <button id="signup-open-terms" type="button" class="auth-link-btn">Terms &amp; Conditions</button>
                    and understand I must verify my email address to activate my account.
                  </span>
                </label>
                <p id="signup-terms-err" class="auth-field-error"></p>
              </div>

              <button id="signup-submit" type="submit" class="auth-submit-btn">Create Account</button>
            </form>
          </div>
          <footer class="auth-footer">
            <span>Already have an account?</span>
            <button id="auth-switch-signin" type="button" class="auth-link-btn">Sign In</button>
          </footer>
        </div>
      `;

      dialog.querySelector('#auth-close-btn')?.addEventListener('click', close);
      dialog.querySelector('#auth-switch-signin')?.addEventListener('click', () => {
        view = 'signin';
        render();
      });

      wirePasswordToggle('signup-pw-toggle', 'signup-password');
      wirePasswordToggle('signup-confirm-toggle', 'signup-confirm');

      const form = dialog.querySelector<HTMLFormElement>('#auth-signup-form')!;
      const bannerEl = dialog.querySelector<HTMLElement>('#auth-banner')!;
      const usernameInput = dialog.querySelector<HTMLInputElement>('#signup-username')!;
      const usernameNote = dialog.querySelector<HTMLElement>('#signup-username-note')!;
      const emailInput = dialog.querySelector<HTMLInputElement>('#signup-email')!;
      const pwInput = dialog.querySelector<HTMLInputElement>('#signup-password')!;
      const confirmInput = dialog.querySelector<HTMLInputElement>('#signup-confirm')!;
      const termsInput = dialog.querySelector<HTMLInputElement>('#signup-terms')!;
      const submitBtn = dialog.querySelector<HTMLButtonElement>('#signup-submit')!;

      const errEls: Record<SignUpField, HTMLElement> = {
        username: dialog.querySelector('#signup-username-err')!,
        email: dialog.querySelector('#signup-email-err')!,
        password: dialog.querySelector('#signup-password-err')!,
        confirmPassword: dialog.querySelector('#signup-confirm-err')!,
        acceptedTerms: dialog.querySelector('#signup-terms-err')!,
      };
      const fieldInputs: Record<SignUpField, HTMLInputElement> = {
        username: usernameInput,
        email: emailInput,
        password: pwInput,
        confirmPassword: confirmInput,
        acceptedTerms: termsInput,
      };

      const setFieldError = (field: SignUpField, msg = '') => {
        errEls[field].textContent = msg;
        fieldInputs[field].setAttribute('aria-invalid', msg ? 'true' : 'false');
      };

      dialog.querySelector('#signup-open-terms')?.addEventListener('click', () => {
        openTermsModal(opts.host, () => {
          termsInput.checked = true;
          setFieldError('acceptedTerms', '');
        });
      });

      let checkSeq = 0;
      usernameInput.addEventListener('blur', async () => {
        const val = usernameInput.value.trim();
        if (!val) {
          usernameNote.textContent = '';
          return;
        }
        const v = validateUsername(val);
        if (!v.ok) {
          usernameNote.textContent = '';
          setFieldError('username', v.error);
          return;
        }
        setFieldError('username', '');
        const seq = ++checkSeq;
        usernameNote.textContent = 'Checking availability…';
        usernameNote.dataset.tone = '';
        const res = await checkUsernameAvailable(v.value);
        if (seq !== checkSeq) return;
        if (res.available) {
          usernameNote.textContent = `${v.value} is available`;
          usernameNote.dataset.tone = 'ok';
        } else {
          usernameNote.textContent = '';
          setFieldError('username', res.error ?? 'That username is already taken.');
        }
      });

      usernameInput.addEventListener('input', () => {
        setFieldError('username', '');
        usernameNote.textContent = '';
      });
      emailInput.addEventListener('input', () => setFieldError('email', ''));
      pwInput.addEventListener('input', () => {
        setFieldError('password', '');
        if (confirmInput.value) {
          const c = validateConfirmPassword(pwInput.value, confirmInput.value);
          setFieldError('confirmPassword', c.ok ? '' : c.error);
        }
      });
      confirmInput.addEventListener('input', () => setFieldError('confirmPassword', ''));
      termsInput.addEventListener('change', () => setFieldError('acceptedTerms', ''));

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        bannerEl.textContent = '';
        bannerEl.dataset.tone = '';
        (Object.keys(errEls) as SignUpField[]).forEach((f) => setFieldError(f, ''));

        submitBtn.disabled = true;
        submitBtn.textContent = 'Creating Account…';

        const res = await signUpWithEmail({
          username: usernameInput.value,
          email: emailInput.value,
          password: pwInput.value,
          confirmPassword: confirmInput.value,
          acceptedTerms: termsInput.checked,
        });

        if (!res.ok) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Create Account';
          if (res.fieldErrors) {
            for (const [k, msg] of Object.entries(res.fieldErrors)) {
              setFieldError(k as SignUpField, msg ?? '');
            }
          }
          bannerEl.textContent = res.error;
          bannerEl.dataset.tone = 'error';
          return;
        }

        pendingEmail = res.email;
        if (res.needsEmailVerification) {
          view = 'verify-pending';
          resendCooldown = 60;
          render();
        } else {
          // If email confirmation is disabled in Supabase dev settings, sign in directly.
          const signInRes = await signInWithIdentifier(res.email, pwInput.value);
          if (signInRes.ok) {
            close();
            opts.onSignedIn(signInRes.account);
          } else {
            view = 'signin';
            render({ text: 'Account created! Please sign in.', tone: 'ok' });
          }
        }
      });

      window.setTimeout(() => usernameInput.focus(), 20);
      return;
    }

    if (view === 'verify-pending') {
      dialog.innerHTML = `
        <div class="auth-frame">
          <header class="auth-header">
            <span class="auth-eyebrow">EMAIL VERIFICATION</span>
            <h2 id="auth-modal-title" class="auth-title">Confirm Your Email</h2>
            <button id="auth-close-btn" type="button" class="auth-close" aria-label="Close">×</button>
          </header>
          <div class="auth-body">
            <div id="auth-banner" class="auth-banner" role="status"${banner ? ` data-tone="${banner.tone}"` : ''}>${banner ? escapeHtml(banner.text) : ''}</div>
            <div class="auth-verify-card">
              <div class="auth-verify-badge" aria-hidden="true">✉</div>
              <p class="auth-verify-copy">
                We sent a confirmation link to<br>
                <span class="auth-verify-email">${escapeHtml(pendingEmail)}</span>
              </p>
              <p class="auth-verify-copy">
                Open your inbox and click the verification link to activate your account. Check your spam folder if you don't see it within a minute.
              </p>
              <div class="auth-verify-actions">
                <button id="verify-resend-btn" type="button" class="auth-secondary-btn">Resend Confirmation Email</button>
                <button id="verify-goto-signin" type="button" class="auth-submit-btn">I Verified — Go to Sign In</button>
              </div>
            </div>
          </div>
          <footer class="auth-footer">
            <span>Wrong email?</span>
            <button id="verify-back-signup" type="button" class="auth-link-btn">Create with another email</button>
          </footer>
        </div>
      `;

      dialog.querySelector('#auth-close-btn')?.addEventListener('click', close);
      const bannerEl = dialog.querySelector<HTMLElement>('#auth-banner')!;
      const resendBtn = dialog.querySelector<HTMLButtonElement>('#verify-resend-btn')!;

      const syncCooldownBtn = () => {
        if (resendCooldown > 0) {
          resendBtn.disabled = true;
          resendBtn.textContent = `Resend Confirmation Email (${resendCooldown}s)`;
        } else {
          resendBtn.disabled = false;
          resendBtn.textContent = 'Resend Confirmation Email';
        }
      };

      const startCooldown = (seconds: number) => {
        resendCooldown = seconds;
        syncCooldownBtn();
        if (cooldownTimer !== null) window.clearInterval(cooldownTimer);
        cooldownTimer = window.setInterval(() => {
          resendCooldown = Math.max(0, resendCooldown - 1);
          syncCooldownBtn();
          if (resendCooldown === 0 && cooldownTimer !== null) {
            window.clearInterval(cooldownTimer);
            cooldownTimer = null;
          }
        }, 1000);
      };

      if (resendCooldown > 0) startCooldown(resendCooldown);
      else syncCooldownBtn();

      resendBtn.addEventListener('click', async () => {
        if (!pendingEmail || resendCooldown > 0) return;
        resendBtn.disabled = true;
        resendBtn.textContent = 'Sending…';
        const res = await resendVerificationEmail(pendingEmail);
        if (res.ok) {
          bannerEl.textContent = res.message ?? 'Confirmation email resent!';
          bannerEl.dataset.tone = 'ok';
          startCooldown(60);
        } else {
          bannerEl.textContent = res.error;
          bannerEl.dataset.tone = 'error';
          resendBtn.disabled = false;
          syncCooldownBtn();
        }
      });

      dialog.querySelector('#verify-goto-signin')?.addEventListener('click', () => {
        view = 'signin';
        render();
      });
      dialog.querySelector('#verify-back-signup')?.addEventListener('click', () => {
        view = 'signup';
        render();
      });
      return;
    }

    if (view === 'signin') {
      dialog.innerHTML = `
        <div class="auth-frame">
          <header class="auth-header">
            <span class="auth-eyebrow">LANTERNHOLD ACCOUNT</span>
            <h2 id="auth-modal-title" class="auth-title">Sign In</h2>
            <button id="auth-close-btn" type="button" class="auth-close" aria-label="Close">×</button>
          </header>
          <div class="auth-body">
            <div id="auth-banner" class="auth-banner" role="alert"${banner ? ` data-tone="${banner.tone}"` : ''}>${banner ? escapeHtml(banner.text) : ''}</div>
            <div id="signin-resend-wrap" hidden>
              <button id="signin-resend-btn" type="button" class="auth-secondary-btn">Resend Verification Email</button>
            </div>
            <form id="auth-signin-form" class="auth-form" novalidate>
              <div class="auth-field">
                <label class="auth-label" for="signin-identifier">
                  <span>Username or Email</span>
                </label>
                <input id="signin-identifier" class="auth-input" type="text" autocomplete="username" placeholder="Username or you@example.com" value="${escapeHtml(pendingEmail)}" required>
              </div>

              <div class="auth-field">
                <label class="auth-label" for="signin-password">
                  <span>Password</span>
                </label>
                <div class="auth-input-wrap">
                  <input id="signin-password" class="auth-input" type="password" autocomplete="current-password" placeholder="Enter your password" required>
                  <button id="signin-pw-toggle" type="button" class="auth-toggle-pw" aria-pressed="false">Show</button>
                </div>
              </div>

              <div class="auth-inline-row">
                <button id="signin-forgot-btn" type="button" class="auth-link-btn">Forgot password?</button>
              </div>

              <button id="signin-submit" type="submit" class="auth-submit-btn">Sign In</button>
            </form>
          </div>
          <footer class="auth-footer">
            <span>New to Lanternhold?</span>
            <button id="auth-switch-signup" type="button" class="auth-link-btn">Create Account</button>
          </footer>
        </div>
      `;

      dialog.querySelector('#auth-close-btn')?.addEventListener('click', close);
      dialog.querySelector('#auth-switch-signup')?.addEventListener('click', () => {
        view = 'signup';
        render();
      });
      dialog.querySelector('#signin-forgot-btn')?.addEventListener('click', () => {
        view = 'forgot';
        render();
      });
      wirePasswordToggle('signin-pw-toggle', 'signin-password');

      const form = dialog.querySelector<HTMLFormElement>('#auth-signin-form')!;
      const bannerEl = dialog.querySelector<HTMLElement>('#auth-banner')!;
      const resendWrap = dialog.querySelector<HTMLElement>('#signin-resend-wrap')!;
      const resendBtn = dialog.querySelector<HTMLButtonElement>('#signin-resend-btn')!;
      const idInput = dialog.querySelector<HTMLInputElement>('#signin-identifier')!;
      const pwInput = dialog.querySelector<HTMLInputElement>('#signin-password')!;
      const submitBtn = dialog.querySelector<HTMLButtonElement>('#signin-submit')!;

      let unverifiedEmail = '';
      resendBtn.addEventListener('click', async () => {
        if (!unverifiedEmail) return;
        resendBtn.disabled = true;
        resendBtn.textContent = 'Sending…';
        const res = await resendVerificationEmail(unverifiedEmail);
        if (res.ok) {
          pendingEmail = unverifiedEmail;
          view = 'verify-pending';
          resendCooldown = 60;
          render({ text: res.message ?? 'Confirmation email resent!', tone: 'ok' });
        } else {
          bannerEl.textContent = res.error;
          bannerEl.dataset.tone = 'error';
          resendBtn.disabled = false;
          resendBtn.textContent = 'Resend Verification Email';
        }
      });

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        bannerEl.textContent = '';
        bannerEl.dataset.tone = '';
        resendWrap.hidden = true;
        submitBtn.disabled = true;
        submitBtn.textContent = 'Signing In…';

        const res = await signInWithIdentifier(idInput.value, pwInput.value);
        if (!res.ok) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Sign In';
          bannerEl.textContent = res.error;
          bannerEl.dataset.tone = 'error';
          if (res.unverifiedEmail) {
            unverifiedEmail = res.unverifiedEmail;
            resendWrap.hidden = false;
          }
          return;
        }

        close();
        opts.onSignedIn(res.account);
      });

      window.setTimeout(() => (idInput.value ? pwInput.focus() : idInput.focus()), 20);
      return;
    }

    if (view === 'forgot') {
      dialog.innerHTML = `
        <div class="auth-frame">
          <header class="auth-header">
            <span class="auth-eyebrow">ACCOUNT RECOVERY</span>
            <h2 id="auth-modal-title" class="auth-title">Reset Password</h2>
            <button id="auth-close-btn" type="button" class="auth-close" aria-label="Close">×</button>
          </header>
          <div class="auth-body">
            <div id="auth-banner" class="auth-banner" role="status"${banner ? ` data-tone="${banner.tone}"` : ''}>${banner ? escapeHtml(banner.text) : ''}</div>
            <p class="auth-verify-copy">Enter your account email address and we'll send you a link to set a new password.</p>
            <form id="auth-forgot-form" class="auth-form" novalidate>
              <div class="auth-field">
                <label class="auth-label" for="forgot-email"><span>Email Address</span></label>
                <input id="forgot-email" class="auth-input" type="email" autocomplete="email" placeholder="you@example.com" value="${escapeHtml(pendingEmail)}" required>
              </div>
              <button id="forgot-submit" type="submit" class="auth-submit-btn">Send Reset Link</button>
            </form>
          </div>
          <footer class="auth-footer">
            <button id="forgot-back-signin" type="button" class="auth-link-btn">Back to Sign In</button>
          </footer>
        </div>
      `;

      dialog.querySelector('#auth-close-btn')?.addEventListener('click', close);
      dialog.querySelector('#forgot-back-signin')?.addEventListener('click', () => {
        view = 'signin';
        render();
      });

      const form = dialog.querySelector<HTMLFormElement>('#auth-forgot-form')!;
      const bannerEl = dialog.querySelector<HTMLElement>('#auth-banner')!;
      const emailInput = dialog.querySelector<HTMLInputElement>('#forgot-email')!;
      const submitBtn = dialog.querySelector<HTMLButtonElement>('#forgot-submit')!;

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const v = validateEmail(emailInput.value);
        if (!v.ok) {
          bannerEl.textContent = v.error;
          bannerEl.dataset.tone = 'error';
          return;
        }
        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending…';
        const res = await requestPasswordReset(v.value);
        submitBtn.disabled = false;
        submitBtn.textContent = 'Send Reset Link';
        if (res.ok) {
          pendingEmail = v.value;
          bannerEl.textContent = res.message ?? 'Password reset link sent.';
          bannerEl.dataset.tone = 'ok';
        } else {
          bannerEl.textContent = res.error;
          bannerEl.dataset.tone = 'error';
        }
      });

      window.setTimeout(() => emailInput.focus(), 20);
      return;
    }

    // view === 'reset-password'
    dialog.innerHTML = `
      <div class="auth-frame">
        <header class="auth-header">
          <span class="auth-eyebrow">ACCOUNT RECOVERY</span>
          <h2 id="auth-modal-title" class="auth-title">Set New Password</h2>
          <button id="auth-close-btn" type="button" class="auth-close" aria-label="Close">×</button>
        </header>
        <div class="auth-body">
          <div id="auth-banner" class="auth-banner" role="alert"${banner ? ` data-tone="${banner.tone}"` : ''}>${banner ? escapeHtml(banner.text) : ''}</div>
          <form id="auth-reset-form" class="auth-form" novalidate>
            <div class="auth-field">
              <label class="auth-label" for="reset-password">
                <span>New Password</span>
                <span class="auth-label-hint">8+ chars, letter &amp; number</span>
              </label>
              <div class="auth-input-wrap">
                <input id="reset-password" class="auth-input" type="password" autocomplete="new-password" placeholder="Enter new password" required>
                <button id="reset-pw-toggle" type="button" class="auth-toggle-pw" aria-pressed="false">Show</button>
              </div>
              <p id="reset-password-err" class="auth-field-error"></p>
            </div>

            <div class="auth-field">
              <label class="auth-label" for="reset-confirm"><span>Confirm New Password</span></label>
              <div class="auth-input-wrap">
                <input id="reset-confirm" class="auth-input" type="password" autocomplete="new-password" placeholder="Re-enter new password" required>
                <button id="reset-confirm-toggle" type="button" class="auth-toggle-pw" aria-pressed="false">Show</button>
              </div>
              <p id="reset-confirm-err" class="auth-field-error"></p>
            </div>

            <button id="reset-submit" type="submit" class="auth-submit-btn">Update Password</button>
          </form>
        </div>
        <footer class="auth-footer">
          <button id="reset-cancel-btn" type="button" class="auth-link-btn">Cancel</button>
        </footer>
      </div>
    `;

    dialog.querySelector('#auth-close-btn')?.addEventListener('click', close);
    dialog.querySelector('#reset-cancel-btn')?.addEventListener('click', close);
    wirePasswordToggle('reset-pw-toggle', 'reset-password');
    wirePasswordToggle('reset-confirm-toggle', 'reset-confirm');

    const form = dialog.querySelector<HTMLFormElement>('#auth-reset-form')!;
    const bannerEl = dialog.querySelector<HTMLElement>('#auth-banner')!;
    const pwInput = dialog.querySelector<HTMLInputElement>('#reset-password')!;
    const confirmInput = dialog.querySelector<HTMLInputElement>('#reset-confirm')!;
    const pwErr = dialog.querySelector<HTMLElement>('#reset-password-err')!;
    const confirmErr = dialog.querySelector<HTMLElement>('#reset-confirm-err')!;
    const submitBtn = dialog.querySelector<HTMLButtonElement>('#reset-submit')!;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      pwErr.textContent = '';
      confirmErr.textContent = '';
      bannerEl.textContent = '';
      bannerEl.dataset.tone = '';

      const pv = validatePassword(pwInput.value);
      if (!pv.ok) {
        pwErr.textContent = pv.error;
        return;
      }
      const cv = validateConfirmPassword(pwInput.value, confirmInput.value);
      if (!cv.ok) {
        confirmErr.textContent = cv.error;
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Updating…';
      const res = await updatePassword(pwInput.value, confirmInput.value);
      if (!res.ok) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Update Password';
        bannerEl.textContent = res.error;
        bannerEl.dataset.tone = 'error';
        return;
      }
      close();
      opts.onPasswordUpdated?.();
    });

    window.setTimeout(() => pwInput.focus(), 20);
  };

  opts.host.appendChild(dialog);
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  render(opts.initialBanner);
  dialog.showModal();
}

export type SaveResolutionChoice = 'cloud' | 'local' | 'fresh';

type SaveConflictOptions = {
  host: HTMLElement;
  mode: 'conflict' | 'link-guest';
  username: string;
  local: SaveSummary;
  cloud?: SaveSummary;
};

export function openSaveConflictModal(opts: SaveConflictOptions & { fromSettings: true }): Promise<'cloud' | 'local' | 'cancel'>;
export function openSaveConflictModal(opts: SaveConflictOptions): Promise<SaveResolutionChoice>;
export function openSaveConflictModal(opts: SaveConflictOptions & { fromSettings?: true }): Promise<SaveResolutionChoice | 'cancel'> {
  return new Promise((resolve) => {
    document.getElementById('save-conflict-modal')?.remove();

    const dialog = document.createElement('dialog');
    dialog.id = 'save-conflict-modal';
    dialog.className = 'auth-dialog is-wide';
    dialog.setAttribute('aria-labelledby', 'save-conflict-title');

    const isConflict = opts.mode === 'conflict' && opts.cloud;

    dialog.innerHTML = `
      <div class="auth-frame">
        <header class="auth-header">
          <span class="auth-eyebrow">CLOUD SAVE SYNC · @${escapeHtml(opts.username)}</span>
          <h2 id="save-conflict-title" class="auth-title">
            ${isConflict ? 'Choose Which Save to Keep' : 'Link Local Guest Save?'}
          </h2>
        </header>
        <div class="auth-body">
          <p class="auth-verify-copy">
            ${isConflict
              ? 'We found both a Cloud Save on your account and a different Local Save on this device. Choose which progress to keep:'
              : opts.fromSettings
                ? 'This account has no cloud save yet. You can upload the save from this device or cancel sign-in.'
                : 'Your new account has no cloud save yet, and this device has an existing Local Guest Save. Would you like to upload it to your account or start fresh?'}
          </p>

          <div class="save-choice-grid">
            ${isConflict && opts.cloud ? `
              <button id="choose-cloud-save" type="button" class="save-choice-card">
                <span class="save-choice-tag">CLOUD SAVE</span>
                <strong class="save-choice-name">${escapeHtml(opts.cloud.playerName)}</strong>
                <div class="save-choice-stats">
                  <span>Level ${opts.cloud.level} · ${opts.cloud.marks} Grave Marks</span>
                  <span>Crypt Floor ${opts.cloud.cryptHighestCleared}</span>
                  <span>Updated: ${escapeHtml(formatUpdatedAt(opts.cloud.updatedAt))}</span>
                </div>
                <span class="save-choice-cta">Load Cloud Save ▸</span>
              </button>
            ` : ''}

            <button id="choose-local-save" type="button" class="save-choice-card">
              <span class="save-choice-tag">THIS DEVICE (LOCAL)</span>
              <strong class="save-choice-name">${escapeHtml(opts.local.playerName)}</strong>
              <div class="save-choice-stats">
                <span>Level ${opts.local.level} · ${opts.local.marks} Grave Marks</span>
                <span>Crypt Floor ${opts.local.cryptHighestCleared}</span>
                <span>UID #${escapeHtml(opts.local.playerUid)}</span>
              </div>
              <span class="save-choice-cta">${isConflict ? 'Keep Local & Overwrite Cloud ▸' : 'Link & Upload Local Save ▸'}</span>
            </button>

            ${!isConflict && !opts.fromSettings ? `
              <button id="choose-fresh-save" type="button" class="save-choice-card">
                <span class="save-choice-tag">NEW ADVENTURE</span>
                <strong class="save-choice-name">${escapeHtml(opts.username)}</strong>
                <div class="save-choice-stats">
                  <span>Start at Level 1</span>
                  <span>Choose your Starter Hero</span>
                  <span>Syncs fresh to your account</span>
                </div>
                <span class="save-choice-cta">Start Fresh ▸</span>
              </button>
            ` : ''}
          </div>
          ${opts.fromSettings ? '<button id="cancel-save-choice" type="button" class="auth-link-btn" autofocus>Cancel sign-in</button>' : ''}
        </div>
      </div>
    `;

    opts.host.appendChild(dialog);
    const finish = (choice: SaveResolutionChoice | 'cancel') => {
      dialog.close();
      dialog.remove();
      resolve(choice);
    };

    dialog.querySelector('#choose-cloud-save')?.addEventListener('click', () => finish('cloud'));
    dialog.querySelector('#choose-local-save')?.addEventListener('click', () => finish('local'));
    dialog.querySelector('#choose-fresh-save')?.addEventListener('click', () => finish('fresh'));
    dialog.querySelector('#cancel-save-choice')?.addEventListener('click', () => finish('cancel'));
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      if (opts.fromSettings) finish('cancel');
    });

    dialog.showModal();
  });
}
