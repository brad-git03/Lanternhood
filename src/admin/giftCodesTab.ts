import { deactivateGiftCode, fetchGiftCodes, publishGiftCode, type GiftCode } from '../auth/mailService';
import { mailAttachmentLabel } from '../ui/mailMessage';
import { mountMailAttachmentEditor } from './mailAttachmentEditor';

const expiryPresets = [
  { hours: 24, label: '24 hours' },
  { hours: 168, label: '7 days' },
  { hours: 720, label: '30 days' },
];
const expiryFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short', year: 'numeric', month: 'short', day: 'numeric',
  hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
});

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
          <fieldset class="gift-code-expiry" aria-describedby="gift-expiry-help">
            <legend>Redemption deadline</legend>
            <div class="gift-expiry-options">
              ${expiryPresets.map(({ hours, label }) => `
                <label><input type="radio" name="expiryChoice" value="${hours}" ${hours === 168 ? 'checked' : ''}> ${label}</label>
              `).join('')}
              <label><input type="radio" name="expiryChoice" value="custom" aria-controls="gift-expiry-custom"> Custom date</label>
            </div>
            <div class="gift-expiry-custom" id="gift-expiry-custom" hidden>
              <label>End date <input class="input" type="date" name="expiryDate" aria-describedby="gift-expiry-preview"></label>
              <label>End time <input class="input" type="time" name="expiryTime" value="23:59" aria-describedby="gift-expiry-preview"></label>
            </div>
            <p class="gift-expiry-preview" id="gift-expiry-preview" role="status"></p>
            <small id="gift-expiry-help">Quick choices start when you publish. Custom dates use your local time. Players can collect rewards they’ve already redeemed after the deadline.</small>
          </fieldset>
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
          <thead><tr><th>Code</th><th>Rewards</th><th>Redemption deadline</th><th>Redemptions</th><th>Status</th><th>Action</th></tr></thead>
          <tbody></tbody>
        </table>
      </div>
    </section>`;
  const form = root.querySelector<HTMLFormElement>('form')!;
  const fields = form.querySelector<HTMLFieldSetElement>('fieldset')!;
  const code = form.elements.namedItem('code') as HTMLInputElement;
  const expiryChoice = form.elements.namedItem('expiryChoice') as RadioNodeList;
  const expiryDate = form.elements.namedItem('expiryDate') as HTMLInputElement;
  const expiryTime = form.elements.namedItem('expiryTime') as HTMLInputElement;
  const customExpiry = root.querySelector<HTMLElement>('#gift-expiry-custom')!;
  const expiryPreview = root.querySelector<HTMLElement>('#gift-expiry-preview')!;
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

  function showExpiryMessage(message: string, invalidField?: HTMLInputElement) {
    expiryPreview.textContent = message;
    expiryPreview.classList.toggle('has-error', Boolean(invalidField));
    for (const input of [expiryDate, expiryTime]) {
      if (input === invalidField) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }
  }

  function updateExpiry(reportMissing = false): Date | null {
    const now = new Date();
    const choice = expiryChoice.value;
    customExpiry.hidden = choice !== 'custom';
    if (choice !== 'custom') {
      const expiresAt = new Date(now.getTime() + Number(choice) * 3_600_000);
      showExpiryMessage(`If published now, redemption closes ${expiryFormat.format(expiresAt)}.`);
      return expiresAt;
    }

    if (!expiryDate.value || !expiryTime.value) {
      const missing = expiryDate.value ? expiryTime : expiryDate;
      showExpiryMessage('Choose an end date and time.', reportMissing ? missing : undefined);
      if (reportMissing) missing.focus();
      return null;
    }

    const expiresAt = new Date(`${expiryDate.value}T${expiryTime.value}`);
    // Local times skipped by daylight saving are normalized by Date. Ask the admin to choose a real time.
    const [hours, minutes] = expiryTime.value.split(':').map(Number);
    if (!Number.isFinite(expiresAt.getTime()) || expiresAt.getHours() !== hours || expiresAt.getMinutes() !== minutes) {
      showExpiryMessage('That local time is unavailable. Choose another time.', expiryTime);
      if (reportMissing) expiryTime.focus();
      return null;
    }
    if (expiresAt <= now) {
      showExpiryMessage('This deadline has passed. Choose a later date or time.', expiryDate);
      if (reportMissing) expiryDate.focus();
      return null;
    }
    showExpiryMessage(`Redemption closes ${expiryFormat.format(expiresAt)}.`);
    return expiresAt;
  }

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
        expiryFormat.format(new Date(entry.expires_at)),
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
  form.addEventListener('input', (event) => {
    if (event.target instanceof HTMLInputElement && event.target.name.startsWith('expiry')) updateExpiry();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy || !allowed) return;
    status.textContent = '';
    const expiresAt = updateExpiry(true);
    if (!expiresAt) return;
    const attachments = editor.read();
    if (!attachments?.length) {
      status.textContent = 'Add at least one valid reward.';
      return;
    }
    setBusy(true);
    status.textContent = 'Publishing…';
    const result = await publishGiftCode(code.value, attachments, expiresAt.toISOString());
    if (result.ok) {
      status.textContent = 'Gift code published.';
      form.reset();
      updateExpiry();
      editor.clear();
      await loadCodes();
    } else {
      status.textContent = result.error;
    }
    setBusy(false);
  });

  updateExpiry();
  setBusy(false);
  if (demo) status.textContent = 'Gift codes require a signed-in superadmin.';
  else void refreshCodes();
}
