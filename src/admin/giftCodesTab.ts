import { deactivateGiftCode, fetchGiftCodes, publishGiftCode, type GiftCode } from '../auth/mailService';
import { mailAttachmentLabel } from '../ui/mailMessage';
import { mountMailAttachmentEditor } from './mailAttachmentEditor';

export function mountGiftCodesTab(root: HTMLElement, demo: boolean) {
  root.innerHTML = `
    <div class="section-header"><h2>Gift Codes</h2></div>
    <section class="table-card admin-mail-card">
      <h3>Publish a shared code</h3>
      <form>
        <fieldset disabled>
          <label>Gift code <input class="input" name="code" required maxlength="40" autocomplete="off" spellcheck="false">
            <small>Use letters, numbers, hyphens or underscores. Each account can redeem the code once.</small>
          </label>
          <label>Redeem by <input class="input" name="expiresAt" type="datetime-local" required>
            <small>Enter your local time. Redeemed rewards have no collection deadline.</small>
          </label>
          <fieldset>
            <legend>Rewards</legend>
            <div id="gift-code-rewards"></div>
            <button class="btn btn-secondary" type="button" id="gift-code-add-reward" disabled>Add attachment</button>
          </fieldset>
          <button class="btn btn-primary" type="submit">Publish code</button>
        </fieldset>
      </form>
      <p class="admin-mail-status" role="status"></p>
    </section>
    <section class="table-card admin-mail-card admin-mail-sent">
      <div class="admin-mail-history-heading">
        <h3>Published codes</h3><button class="btn btn-secondary" type="button" id="gift-codes-refresh">Refresh</button>
      </div>
      <p class="admin-mail-history-status" role="status"></p>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Code</th><th>Rewards</th><th>Redeem by</th><th>Redemptions</th><th>Status</th><th>Action</th></tr></thead>
          <tbody></tbody>
        </table>
      </div>
    </section>`;
  const form = root.querySelector<HTMLFormElement>('form')!;
  const fields = form.querySelector<HTMLFieldSetElement>('fieldset')!;
  const code = form.elements.namedItem('code') as HTMLInputElement;
  const expiry = form.elements.namedItem('expiresAt') as HTMLInputElement;
  const status = root.querySelector<HTMLElement>('.admin-mail-status')!;
  const historyStatus = root.querySelector<HTMLElement>('.admin-mail-history-status')!;
  const table = root.querySelector<HTMLTableSectionElement>('tbody')!;
  const refresh = root.querySelector<HTMLButtonElement>('#gift-codes-refresh')!;
  const editor = mountMailAttachmentEditor(
    root.querySelector<HTMLElement>('#gift-code-rewards')!,
    root.querySelector<HTMLButtonElement>('#gift-code-add-reward')!,
  );
  let allowed = false;
  let busy = false;

  function setBusy(value: boolean) {
    busy = value;
    fields.disabled = busy || !allowed;
    refresh.disabled = busy || demo;
    editor.setEnabled(!fields.disabled);
    for (const button of table.querySelectorAll('button')) button.disabled = busy;
  }

  function renderCodes(codes: GiftCode[]) {
    table.replaceChildren();
    for (const entry of codes) {
      const state = entry.deactivated_at ? 'Deactivated' : Date.parse(entry.expires_at) <= Date.now() ? 'Expired' : 'Active';
      const row = table.insertRow();
      for (const value of [
        entry.code,
        entry.attachments.map((reward) => `${reward.qty.toLocaleString()} ${mailAttachmentLabel(reward)}`).join(' · '),
        new Date(entry.expires_at).toLocaleString(),
        entry.redemption_count.toLocaleString(),
        state,
      ]) row.insertCell().textContent = value;
      const action = row.insertCell();
      if (state !== 'Active') continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-sm btn-secondary';
      button.textContent = 'Deactivate';
      button.setAttribute('aria-label', `Deactivate ${entry.code}`);
      button.addEventListener('click', async () => {
        if (busy || !window.confirm(`Deactivate ${entry.code}? Players who redeemed it can still collect their reward.`)) return;
        setBusy(true);
        const result = await deactivateGiftCode(entry.code);
        if (result.ok) await loadCodes();
        else historyStatus.textContent = result.error;
        setBusy(false);
      });
      action.append(button);
    }
  }

  async function loadCodes() {
    historyStatus.textContent = 'Loading gift codes…';
    const result = await fetchGiftCodes();
    if (result.ok) {
      allowed = true;
      renderCodes(result.data);
      historyStatus.textContent = result.data.length ? '' : 'No gift codes published.';
    } else {
      historyStatus.textContent = result.error;
    }
  }

  async function refreshCodes() {
    if (busy || demo) return;
    setBusy(true);
    await loadCodes();
    setBusy(false);
  }

  refresh.addEventListener('click', () => void refreshCodes());
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy || !allowed) return;
    const attachments = editor.read();
    if (!attachments?.length) {
      status.textContent = 'Add at least one valid reward.';
      return;
    }
    const expiresAt = new Date(expiry.value);
    if (!Number.isFinite(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
      status.textContent = 'Choose an expiry in the future.';
      return;
    }
    setBusy(true);
    status.textContent = 'Publishing…';
    const result = await publishGiftCode(code.value, attachments, expiresAt.toISOString());
    if (result.ok) {
      status.textContent = 'Gift code published.';
      form.reset();
      editor.clear();
      await loadCodes();
    } else {
      status.textContent = result.error;
    }
    setBusy(false);
  });

  setBusy(false);
  if (demo) status.textContent = 'Gift codes require a signed-in superadmin.';
  else void refreshCodes();
}
