import { fetchMailAdminRole, fetchSentMail, recallMail, sendMail, type MailDraft, type SentMail } from '../auth/mailService';
import {
  MAIL_ATTACHMENT_KINDS, MAIL_CATEGORIES, MAIL_MATERIALS, MATERIAL_LABELS,
  MAX_MAIL_ATTACHMENTS, MAX_MAIL_QUANTITY, parseMailAttachments, type MailAttachment, type MailCategory,
} from '../sim/mail';
import { mailMessage } from '../ui/mailMessage';
import type { AdminPlayerRecord } from './types';

export function mountAdminMail(root: HTMLElement, players: AdminPlayerRecord[], demo: boolean): void {
  root.innerHTML = `
    <div class="section-header"><div><h2>Mail</h2></div></div>
    <div class="admin-mail-columns">
      <form class="table-card admin-mail-card" id="admin-mail-compose">
        <h3>Compose</h3>
        <label>Category <select name="category" class="select">${Object.entries(MAIL_CATEGORIES).map(([id, c]) => `<option value="${id}">${c.label}</option>`).join('')}</select></label>
        <label>Title <input name="title" class="input" required maxlength="120"></label>
        <label>Message <textarea name="body" class="input" required maxlength="10000" rows="5"></textarea></label>
        <fieldset>
          <legend>Attachments</legend>
          <p id="admin-mail-reward-access">Checking reward permissions…</p>
          <div id="admin-mail-attachments"></div>
          <button class="btn btn-secondary" type="button" id="admin-mail-add" disabled>Add attachment</button>
        </fieldset>
        <label>Audience <select name="audience" class="select"><option value="broadcast">Everyone</option><option value="targeted">Selected players</option></select></label>
        <label id="admin-mail-future"><input name="includeFuture" type="checkbox"> Include future players</label>
        <fieldset id="admin-mail-targeted" hidden>
          <legend>Recipients</legend>
          <label>Find players <input class="input" name="playerSearch" type="search" placeholder="Username or UID"></label>
          <label>Select players <select name="recipients" class="select" multiple size="6"></select></label>
          <div id="admin-mail-selected" aria-live="polite"></div>
          <label>Paste usernames or UIDs <textarea name="recipientList" class="input" rows="3" placeholder="Separated by commas, spaces or new lines"></textarea></label>
        </fieldset>
        <div class="admin-mail-schedule">
          <label>Send at <input name="sendAt" class="input" type="datetime-local"><small>Leave blank to send now.</small></label>
          <label>Expires at <input name="expiresAt" class="input" type="datetime-local"><small>Rewards expire after 30 days by default.</small></label>
        </div>
        <button class="btn btn-primary" type="submit" disabled>Send mail</button>
        <p class="admin-mail-status" role="status"></p>
      </form>
      <section class="table-card admin-mail-card">
        <h3>Preview</h3>
        <div class="admin-mail-preview"></div>
      </section>
    </div>
    <section class="table-card admin-mail-card admin-mail-sent">
      <div class="admin-mail-history-heading"><h3>Sent mail</h3><button type="button" class="btn btn-secondary" id="admin-mail-refresh">Refresh</button></div>
      <p class="admin-mail-history-status" role="status"></p>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Title</th><th>Audience</th><th>Send at</th><th>Expiry</th><th>Claims</th><th>Action</th></tr></thead>
          <tbody></tbody>
        </table>
      </div>
    </section>`;
  const form = root.querySelector<HTMLFormElement>('form')!;
  const text = (name: string) => (form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
  const field = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const slots = field<HTMLElement>('#admin-mail-attachments');
  const preview = field<HTMLElement>('.admin-mail-preview');
  const targetGroup = field<HTMLElement>('#admin-mail-targeted');
  const future = field<HTMLElement>('#admin-mail-future');
  const list = field<HTMLSelectElement>('[name="recipients"]');
  const selected = field<HTMLElement>('#admin-mail-selected');
  const status = field<HTMLElement>('.admin-mail-status');
  const historyStatus = field<HTMLElement>('.admin-mail-history-status');
  const rewardAccess = field<HTMLElement>('#admin-mail-reward-access');
  const add = field<HTMLButtonElement>('#admin-mail-add');
  const submit = field<HTMLButtonElement>('[type="submit"]');
  const refresh = field<HTMLButtonElement>('#admin-mail-refresh');
  const sentTable = field<HTMLTableSectionElement>('tbody');
  const selectedPlayers = new Set<string>();
  let role: string | null = demo ? 'superadmin' : null;
  let sending = false;
  let loadingHistory = false;
  let recipientMatchCount = 0;

  function readAttachments(): MailAttachment[] | null {
    return parseMailAttachments([...slots.children].map((row) => {
      const kind = row.querySelector<HTMLSelectElement>('select[name="kind"]')!.value;
      const qty = row.querySelector<HTMLInputElement>('input[name="qty"]')!.valueAsNumber;
      if (kind === 'marks' || kind === 'shards') return { kind, qty };
      const id = kind === 'material'
        ? row.querySelector<HTMLSelectElement>('select[name="material"]')!.value
        : row.querySelector<HTMLInputElement>('input[name="itemId"]')!.value.trim();
      return { kind, qty, id };
    }));
  }

  function updatePreview() {
    targetGroup.hidden = text('audience') !== 'targeted';
    future.hidden = !targetGroup.hidden;
    add.disabled = role !== 'superadmin' || slots.children.length >= MAX_MAIL_ATTACHMENTS;
    preview.replaceChildren(mailMessage({
      category: text('category') as MailCategory,
      title: text('title').trim() || 'Message title',
      body: text('body') || 'Your message will appear here.',
      attachments: readAttachments() ?? [],
    }));
  }

  function updateRecipients() {
    const query = text('playerSearch').trim().replace(/^[@#]/, '').toLowerCase();
    const matches = players.filter((p) => !query || [p.username, p.playerUid, p.userId].some((v) => v?.toLowerCase().includes(query)));
    recipientMatchCount = matches.length;
    list.replaceChildren();
    for (const p of matches.slice(0, 150)) {
      const option = new Option(`@${p.username || p.userId}${p.playerUid ? ` · #${p.playerUid}` : ''}`, p.userId);
      option.selected = selectedPlayers.has(p.userId);
      list.add(option);
    }
    updateRecipientCount();
  }

  function updateRecipientCount() {
    selected.textContent = `${selectedPlayers.size} selected${recipientMatchCount > 150 ? ' · Search to see more players' : ''}`;
  }

  function addAttachment() {
    const row = document.createElement('div');
    row.className = 'admin-mail-reward-row';
    row.innerHTML = `
      <label>Type <select name="kind" class="select">${Object.entries(MAIL_ATTACHMENT_KINDS).map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
      <label>Material <select name="material" class="select">${MAIL_MATERIALS.map((id) => `<option value="${id}">${MATERIAL_LABELS[id]}</option>`).join('')}</select></label>
      <label>Item ID <input name="itemId" class="input" maxlength="120"></label>
      <label>Quantity <input name="qty" class="input" type="number" required min="1" max="${MAX_MAIL_QUANTITY}" value="1"></label>
      <button type="button" class="btn btn-secondary">Remove</button>`;
    const kind = row.querySelector<HTMLSelectElement>('[name="kind"]')!;
    const material = row.querySelector<HTMLSelectElement>('[name="material"]')!;
    const item = row.querySelector<HTMLInputElement>('[name="itemId"]')!;
    const updateFields = () => {
      material.parentElement!.hidden = kind.value !== 'material';
      item.parentElement!.hidden = ['material', 'marks', 'shards'].includes(kind.value);
      item.required = !item.parentElement!.hidden;
    };
    kind.addEventListener('change', updateFields);
    row.querySelector('button')!.addEventListener('click', () => {
      row.remove();
      add.focus();
      updatePreview();
    });
    slots.append(row);
    updateFields();
    updatePreview();
    kind.focus();
  }

  function renderSent(mails: SentMail[]) {
    sentTable.replaceChildren();
    for (const mail of mails) {
      const row = sentTable.insertRow();
      const values = [
        mail.title, mail.audience === 'targeted' ? 'Selected players' : mail.include_future ? 'Everyone + future players' : 'Everyone',
        new Date(mail.send_at).toLocaleString(), mail.expires_at ? new Date(mail.expires_at).toLocaleString() : '—', String(mail.claim_count),
      ];
      for (const value of values) row.insertCell().textContent = value;
      const action = row.insertCell();
      if (mail.recalled) {
        action.textContent = 'Recalled';
      } else {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn btn-sm btn-secondary';
        button.textContent = 'Recall';
        button.setAttribute('aria-label', `Recall ${mail.title}`);
        button.addEventListener('click', async () => {
          if (!window.confirm(`Recall “${mail.title}” for players who have not claimed it?`)) return;
          button.disabled = true;
          const result = await recallMail(mail.id);
          if (result.ok) void loadSent();
          else {
            historyStatus.textContent = result.error;
            button.disabled = false;
          }
        });
        action.append(button);
      }
    }
  }

  async function loadSent() {
    if (loadingHistory || demo) return;
    loadingHistory = refresh.disabled = true;
    historyStatus.textContent = 'Loading sent mail…';
    const result = await fetchSentMail();
    if (result.ok) {
      renderSent(result.data);
      historyStatus.textContent = result.data.length ? '' : 'No mail sent.';
    } else {
      historyStatus.textContent = result.error;
    }
    loadingHistory = refresh.disabled = false;
  }

  function updateRole() {
    rewardAccess.textContent = role === 'superadmin' ? '' : 'Only superadmins can attach rewards.';
    submit.disabled = !role || demo || sending;
    updatePreview();
  }

  form.addEventListener('input', updatePreview);
  form.addEventListener('change', updatePreview);
  field<HTMLInputElement>('[name="playerSearch"]').addEventListener('input', updateRecipients);
  list.addEventListener('change', () => {
    for (const option of list.options) {
      if (option.selected) selectedPlayers.add(option.value);
      else selectedPlayers.delete(option.value);
    }
    updateRecipientCount();
  });
  add.addEventListener('click', addAttachment);
  refresh.addEventListener('click', () => void loadSent());
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!role || demo || sending) return;
    const attachments = readAttachments();
    if (!attachments) {
      status.textContent = 'Check the attachment quantities and item IDs.';
      return;
    }
    const audience = text('audience') as MailDraft['audience'];
    const identifiers = audience === 'targeted' ? text('recipientList').trim().split(/[\s,;]+/).filter(Boolean) : [];
    const recipients = audience === 'targeted' ? [...selectedPlayers] : [];
    if (audience === 'targeted' && !recipients.length && !identifiers.length) {
      status.textContent = 'Choose at least one recipient.';
      return;
    }
    const sendAt = text('sendAt');
    const expiresAt = text('expiresAt');
    const draft: MailDraft = {
      category: text('category') as MailCategory, title: text('title').trim(), body: text('body'),
      attachments, audience, recipients, sendAt: sendAt ? new Date(sendAt).toISOString() : null,
      expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
      includeFuture: field<HTMLInputElement>('[name="includeFuture"]').checked,
    };
    if (!draft.title || !draft.body.trim()) {
      status.textContent = 'Enter a title and a message.';
      return;
    }

    sending = submit.disabled = true;
    status.textContent = 'Sending…';
    const result = await sendMail(draft, identifiers);
    sending = submit.disabled = false;
    if (!result.ok) {
      status.textContent = result.error;
      return;
    }
    status.textContent = sendAt && new Date(sendAt).getTime() > Date.now() ? 'Mail scheduled.' : 'Mail sent.';
    form.reset();
    selectedPlayers.clear();
    slots.replaceChildren();
    updateRecipients();
    updatePreview();
    void loadSent();
  });
  updateRecipients();
  if (demo) {
    refresh.disabled = true;
    status.textContent = 'Sending mail requires a signed-in administrator.';
    updateRole();
  } else {
    updatePreview();
    void fetchMailAdminRole().then((result) => {
      if (result.ok) {
        role = result.data;
        updateRole();
      } else {
        rewardAccess.textContent = result.error;
      }
    });
    void loadSent();
  }
}
