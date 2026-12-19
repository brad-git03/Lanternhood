import { cloudSync } from '../auth/cloudSave';
import { claimMail, deleteReadMail, fetchInbox, markMailRead, type InboxMail } from '../auth/mailService';
import type { ProgressionStore } from '../game/save';
import { creditMail, MAIL_CATEGORIES, type MailAttachment, type MailCategory } from '../sim/mail';
import { mailAttachmentLabel, mailMessage, mailTag } from './mailMessage';
import './inventory.css';
import './troopsPanel.css';

const MAIL_POLL_MS = 5 * 60_000;
type Filter = 'all' | 'rewards' | MailCategory;

export function mountMailInbox(
  opener: HTMLButtonElement,
  badge: HTMLElement,
  mobileBadge: HTMLElement,
  store: ProgressionStore,
  getUserId: () => string | undefined,
) {
  const dialog = document.createElement('dialog');
  dialog.id = 'mail-inbox';
  dialog.className = 'inventory-dialog troops-dialog mail-dialog';
  dialog.setAttribute('aria-labelledby', 'mail-title');
  dialog.innerHTML = `
    <div class="inventory-frame troops-frame">
      <header class="inventory-header">
        <span class="mail-dock-glyph" aria-hidden="true">✉</span>
        <h2 id="mail-title">Mail</h2>
        <button type="button" class="inventory-close mail-close" aria-label="Close mail" autofocus>×</button>
      </header>
      <div class="troops-shell mail-shell">
        <nav class="troops-sidebar mail-filters" aria-label="Filter mail">
          <button type="button" class="troops-tab" data-filter="all">All</button>
          <button type="button" class="troops-tab" data-filter="rewards">Rewards</button>
          ${Object.entries(MAIL_CATEGORIES).map(([id, category]) => `<button type="button" class="troops-tab" data-filter="${id}">${category.label}</button>`).join('')}
        </nav>
        <div class="troops-main troops-content mail-main">
          <div class="mail-layout">
            <section class="troops-card mail-list" aria-label="Messages"></section>
            <section class="troops-card mail-detail" aria-label="Selected message" tabindex="-1"></section>
          </div>
          <footer class="troops-card mail-footer">
            <p class="mail-status" role="status"></p>
            <div class="mail-actions">
              <button type="button" class="mail-action" data-action="refresh" hidden>Retry refresh</button>
              <button type="button" class="mail-action" data-action="delete-read">Delete read</button>
              <button type="button" class="mail-action mail-primary" data-action="claim-all">Claim all</button>
            </div>
          </footer>
          <div class="mail-toast" role="status" hidden></div>
        </div>
      </div>
    </div>`;
  document.body.append(dialog);

  const list = dialog.querySelector<HTMLElement>('.mail-list')!;
  const detail = dialog.querySelector<HTMLElement>('.mail-detail')!;
  const status = dialog.querySelector<HTMLElement>('.mail-status')!;
  const toast = dialog.querySelector<HTMLElement>('.mail-toast')!;
  const filterBar = dialog.querySelector<HTMLElement>('.mail-filters')!;
  const filters = Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-filter]'));
  const layout = dialog.querySelector<HTMLElement>('.mail-layout')!;
  const actions = dialog.querySelector<HTMLElement>('.mail-actions')!;
  const claimAll = dialog.querySelector<HTMLButtonElement>('[data-action="claim-all"]')!;
  const deleteRead = dialog.querySelector<HTMLButtonElement>('[data-action="delete-read"]')!;
  const retryRefresh = dialog.querySelector<HTMLButtonElement>('[data-action="refresh"]')!;

  let userId: string | undefined;
  let mails: InboxMail[] = [];
  let selected: string | undefined;
  let filter: Filter = 'all';
  let busy = false;
  let loading = false;
  let refreshFailed = false;
  let refreshQueued = false;
  let lastFetch = 0;
  let revision = 0;
  let pollTimer: ReturnType<typeof setTimeout> | undefined;
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  const claimFailures = new Set<string>();
  // Track visual completion separately from credit, so the stamp follows the fly-in.
  const animatingClaims = new Set<string>();

  const isClaimed = (mail: InboxMail) => mail.credited || store.state.claimedMail.includes(mail.id);
  const canClaim = (mail: InboxMail) => mail.attachments.length > 0 && !isClaimed(mail);

  function updateBadge() {
    const count = mails.reduce((total, mail) => total + Number(!mail.read_at) + Number(canClaim(mail)), 0);
    for (const indicator of [badge, mobileBadge]) {
      indicator.hidden = count === 0;
      indicator.textContent = count > 99 ? '99+' : String(count);
    }
    opener.setAttribute('aria-label', count ? `Mail (${count} unread or unclaimed)` : 'Mail');
  }

  function render() {
    updateBadge();
    if (!dialog.open) return;
    const activeRow = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.mailId : undefined;
    const activeClaim = document.activeElement instanceof HTMLElement && document.activeElement.dataset.action === 'claim';
    const previousScroll = list.scrollTop;
    const focusWasInList = list.contains(document.activeElement);
    list.replaceChildren();
    detail.replaceChildren();
    layout.hidden = actions.hidden = !userId;
    filterBar.hidden = !userId;
    for (const button of filters) {
      button.disabled = busy;
      const active = button.dataset.filter === filter;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    if (!userId) {
      status.textContent = 'Sign in to receive mail';
      return;
    }

    const shown = mails.filter((m) => filter === 'all' || (filter === 'rewards' ? m.attachments.length : m.category === filter));
    const mail = shown.find((m) => m.id === selected);
    let focusRow: HTMLButtonElement | undefined;
    for (const entry of shown) {
      const row = document.createElement('button');
      row.type = 'button';
      row.dataset.mailId = entry.id;
      row.className = 'mail-row';
      row.classList.toggle('unread', !entry.read_at);
      row.disabled = busy;
      row.setAttribute('aria-pressed', String(entry.id === selected));
      const subject = document.createElement('strong');
      subject.textContent = entry.title;
      row.append(subject, mailTag(entry.category));
      const state = [entry.read_at ? '' : 'Unread', canClaim(entry) ? 'Reward' : ''].filter(Boolean);
      if (state.length) {
        const label = document.createElement('small');
        label.textContent = state.join(' · ');
        row.append(label);
      }
      if (entry.id === activeRow) focusRow = row;
      row.addEventListener('click', () => {
        selected = entry.id;
        render();
        if (!entry.read_at) void read(entry);
      });
      list.append(row);
    }
    if (!shown.length) list.textContent = loading ? 'Loading messages…' : refreshFailed ? 'Mail is unavailable.' : 'No messages.';
    list.scrollTop = previousScroll;
    if (focusWasInList && focusRow) focusRow.focus({ preventScroll: true });
    if (mail) {
      detail.append(mailMessage(mail));
      const dates = document.createElement('p');
      dates.className = 'mail-dates';
      dates.textContent = new Date(mail.send_at).toLocaleDateString();
      if (mail.expires_at && !isClaimed(mail) && !mail.claimed_at) {
        dates.textContent += ` · Expires ${new Date(mail.expires_at).toLocaleString()}`;
      }
      detail.append(dates);
      if (animatingClaims.has(mail.id)) {
        const pending = document.createElement('span');
        pending.className = 'mail-stamp';
        pending.textContent = 'Reward received';
        detail.append(pending);
      } else if (mail.attachments.length && isClaimed(mail)) {
        const stamp = document.createElement('strong');
        stamp.className = 'mail-stamp';
        stamp.textContent = 'Claimed';
        detail.append(stamp);
      } else if (canClaim(mail)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'mail-action mail-primary';
        button.dataset.action = 'claim';
        button.disabled = busy;
        button.textContent = claimFailures.has(mail.id) ? 'Retry claim' : 'Claim';
        button.addEventListener('click', () => void claim([mail]));
        detail.append(button);
        if (activeClaim && !busy) button.focus({ preventScroll: true });
      }
    } else {
      detail.textContent = shown.length ? 'Select a message.' : '';
    }
    claimAll.disabled = busy || !mails.some(canClaim);
    deleteRead.disabled = busy || !mails.some((m) => m.read_at && (!m.attachments.length || m.credited));
    retryRefresh.hidden = !refreshFailed;
    retryRefresh.disabled = busy || loading;
  }

  function syncAccount() {
    const next = getUserId();
    if (userId === next) return;
    userId = next;
    revision++;
    mails = [];
    selected = undefined;
    filter = 'all';
    busy = false;
    loading = false;
    refreshFailed = false;
    refreshQueued = false;
    lastFetch = 0;
    status.textContent = '';
    delete status.dataset.refreshError;
    claimFailures.clear();
    animatingClaims.clear();
    clearTimeout(toastTimer);
    clearTimeout(pollTimer);
    toast.hidden = true;
    render();
    if (userId) void refresh();
  }

  async function refresh() {
    if (!userId || loading || busy) return;
    refreshQueued = false;
    const requested = revision;
    loading = true;
    lastFetch = Date.now();
    clearTimeout(pollTimer);
    pollTimer = setTimeout(poll, MAIL_POLL_MS);
    render();
    const result = await fetchInbox();
    if (requested !== revision) return;
    loading = false;
    refreshFailed = !result.ok;
    if (result.ok) {
      mails = result.data;
      if (!mails.some((m) => m.id === selected)) selected = undefined;
      if (status.dataset.refreshError) status.textContent = '';
      delete status.dataset.refreshError;
    } else if (!status.textContent || status.dataset.refreshError) {
      status.textContent = result.error;
      status.dataset.refreshError = 'true';
    }
    render();
    if (refreshQueued) void refresh();
  }

  function refreshAfterDelivery() {
    refreshQueued = true;
    void refresh();
  }

  async function read(mail: InboxMail) {
    const requested = revision;
    const result = await markMailRead(mail.id);
    if (requested !== revision) return;
    if (result.ok) {
      mail.read_at ??= new Date().toISOString();
      const current = mails.find((entry) => entry.id === mail.id);
      if (current) current.read_at = mail.read_at;
    } else {
      status.textContent = 'Could not mark this message as read. Open it again to retry.';
    }
    render();
  }

  function flyIn(rewards: MailAttachment[], claimedIds: string[]) {
    for (const id of claimedIds) animatingClaims.add(id);
    clearTimeout(toastTimer);
    toast.hidden = false;
    toast.textContent = rewards.map((item) => `+${item.qty.toLocaleString()} ${mailAttachmentLabel(item)}`).join(' · ');
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260;
    toast.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'translateY(0)' }], duration);
    toastTimer = setTimeout(() => {
      animatingClaims.clear();
      render();
      toastTimer = setTimeout(() => { toast.hidden = true; }, 2400);
    }, duration);
  }

  async function claim(entries: InboxMail[]) {
    if (busy || !userId) return;
    const fromDetail = detail.contains(document.activeElement);
    const requested = ++revision;
    loading = false;
    busy = true;
    status.textContent = '';
    delete status.dataset.refreshError;
    render();
    const rewards: MailAttachment[] = [];
    const claimedIds: string[] = [];
    let failed = 0;
    for (const mail of entries) {
      const result = await claimMail(mail.id);
      if (requested !== revision) return;
      if (result.ok) {
        mail.read_at ??= result.data.claimed_at;
        mail.claimed_at = result.data.claimed_at;
        mail.credited = result.data.credited;
        try {
          if (!mail.credited) {
            const saved = await store.commit((p) => requested === revision
              ? creditMail(p, mail.id, result.data.attachments)
              : { ok: false, reason: 'account-changed' });
            if (requested !== revision) return;
            if (!saved.ok) throw new Error(saved.reason);
            if (saved.credited) {
              rewards.push(...result.data.attachments);
              claimedIds.push(mail.id);
            }
          }
          claimFailures.delete(mail.id);
          continue;
        } catch {
          if (requested !== revision) return;
        }
      }
      claimFailures.add(mail.id);
      failed++;
    }

    if (rewards.length) flyIn(rewards, claimedIds);
    busy = false;
    if (failed) status.textContent = failed === 1 ? 'A reward could not be claimed. Select the message to retry.' : `${failed} rewards could not be claimed. Try Claim all again.`;
    render();
    if (fromDetail && dialog.open) (detail.querySelector<HTMLButtonElement>('[data-action="claim"]') ?? detail).focus();
    const uploaded = rewards.length ? await cloudSync.syncNow() : null;
    if (requested !== revision) return;
    if (uploaded && !uploaded.ok) {
      const note = 'Rewards saved on this device. Cloud sync will retry.';
      status.textContent = failed ? `${status.textContent} ${note}` : note;
    }
    void refresh();
  }

  async function deleteReadMessages() {
    if (busy) return;
    const requested = ++revision;
    loading = false;
    busy = true;
    status.textContent = '';
    delete status.dataset.refreshError;
    render();
    const result = await deleteReadMail();
    if (requested !== revision) return;
    busy = false;
    status.textContent = result.ok ? `${result.data} read ${result.data === 1 ? 'message' : 'messages'} deleted.` : result.error;
    render();
    void refresh();
  }

  for (const button of filters) button.addEventListener('click', () => {
    filter = button.dataset.filter as Filter;
    render();
  });
  opener.addEventListener('click', () => {
    dialog.showModal();
    if (userId !== getUserId()) syncAccount();
    else {
      render();
      void refresh();
    }
  });
  dialog.querySelector('.mail-close')!.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (opener.getClientRects().length) opener.focus();
    else document.querySelector<HTMLButtonElement>('#mobile-menu-toggle')?.focus();
  });
  claimAll.addEventListener('click', () => void claim(mails.filter(canClaim)));
  deleteRead.addEventListener('click', () => void deleteReadMessages());
  retryRefresh.addEventListener('click', () => void refresh());
  function poll() {
    if (!userId || document.visibilityState !== 'visible') return;
    const remaining = MAIL_POLL_MS - (Date.now() - lastFetch);
    if (remaining <= 0) {
      // An action refreshes the inbox after it finishes.
      void refresh();
    } else {
      clearTimeout(pollTimer);
      pollTimer = setTimeout(poll, remaining);
    }
  }
  document.addEventListener('visibilitychange', poll);
  window.addEventListener('online', () => {
    if (refreshFailed && document.visibilityState === 'visible') void refresh();
    else poll();
  });
  syncAccount();
  return { syncAccount, refreshAfterDelivery };
}
