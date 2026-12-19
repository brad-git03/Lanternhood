import { redeemGiftCode, type GiftCodeOutcome } from '../auth/mailService';
import './inventory.css';
import './giftCodePanel.css';

const messages: Record<Exclude<GiftCodeOutcome, 'redeemed'>, string> = {
  'already-redeemed': 'You’ve already redeemed this code.',
  expired: 'This gift code has expired.',
  inactive: 'This gift code is no longer available.',
  invalid: 'We couldn’t find that code. Check it and try again.',
  'sign-in': 'Sign in to redeem a gift code.',
};

export function mountGiftCodePanel(
  opener: HTMLButtonElement,
  getUserId: () => string | undefined,
  refreshMail: () => void,
  focusFallback: HTMLButtonElement,
) {
  const dialog = document.createElement('dialog');
  dialog.id = 'gift-code-modal';
  dialog.className = 'inventory-dialog';
  dialog.setAttribute('aria-labelledby', 'gift-code-title');
  dialog.innerHTML = `
    <div class="inventory-frame">
      <header class="inventory-header">
        <span class="gift-dock-glyph" aria-hidden="true">🎁</span>
        <h2 id="gift-code-title">Redeem a Code</h2>
        <button type="button" class="inventory-close" aria-label="Close Redeem a Code">×</button>
      </header>
      <form class="gift-code-form">
        <label for="gift-code-input">Gift code</label>
        <input id="gift-code-input" type="text" name="code" autocomplete="off"
          autocapitalize="characters" spellcheck="false" maxlength="80" required
          aria-describedby="gift-code-status">
        <p id="gift-code-status" role="status"></p>
        <button class="preset-btn-primary" type="submit">Redeem</button>
      </form>
    </div>`;
  const toast = document.createElement('div');
  toast.className = 'gift-code-toast';
  toast.setAttribute('role', 'status');
  opener.closest('#app')!.append(dialog, toast);

  const close = dialog.querySelector<HTMLButtonElement>('.inventory-close')!;
  const form = dialog.querySelector<HTMLFormElement>('form')!;
  const input = dialog.querySelector<HTMLInputElement>('input')!;
  const redeem = dialog.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const status = dialog.querySelector<HTMLElement>('#gift-code-status')!;
  let pending = false;
  let toastTimer: ReturnType<typeof setTimeout> | undefined;

  function updateForm() {
    const signedIn = Boolean(getUserId());
    input.disabled = redeem.disabled = !signedIn || pending;
    redeem.textContent = pending ? 'Redeeming…' : 'Redeem';
    if (!signedIn) status.textContent = messages['sign-in'];
  }

  opener.addEventListener('click', () => {
    if (!pending) {
      form.reset();
      status.textContent = '';
      input.removeAttribute('aria-invalid');
    }
    updateForm();
    dialog.showModal();
    (input.disabled ? close : input).focus();
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    (opener.getClientRects().length ? opener : focusFallback).focus();
  });
  input.addEventListener('input', () => {
    input.removeAttribute('aria-invalid');
    status.textContent = '';
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (pending) return;
    const userId = getUserId();
    if (!userId) {
      updateForm();
      return;
    }
    const code = input.value.trim();
    if (!code) {
      status.textContent = 'Enter a gift code.';
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    pending = true;
    status.textContent = 'Checking your gift code…';
    updateForm();
    const result = await redeemGiftCode(code);
    pending = false;
    if (userId !== getUserId()) {
      form.reset();
      status.textContent = '';
      updateForm();
      return;
    }
    updateForm();
    const outcome = result.ok ? result.data : undefined;
    if (outcome === 'redeemed') {
      if (dialog.open) dialog.close();
      clearTimeout(toastTimer);
      toast.textContent = 'Code redeemed! Check Mail for your reward.';
      toastTimer = setTimeout(() => { toast.textContent = ''; }, 5000);
      refreshMail();
      return;
    }
    status.textContent = outcome && Object.hasOwn(messages, outcome)
      ? messages[outcome]
      : 'We couldn’t confirm your redemption. Please try again.';
    if (outcome === 'already-redeemed') refreshMail();
    if (outcome && outcome !== 'sign-in') input.setAttribute('aria-invalid', 'true');
    if (dialog.open && !input.disabled) input.focus();
  });
}
