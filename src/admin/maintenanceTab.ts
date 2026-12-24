import { fetchAdminProgressResets, resetAllPlayerProgress } from './adminService';
import type { AdminPlayerRecord, AdminProgressResetRecord } from './types';

export const GLOBAL_RESET_PHRASE = 'RESET ALL PROGRESS';

export interface MaintenanceTabOptions {
  players: AdminPlayerRecord[];
  isSuperadmin: boolean;
  isDemoMode: boolean;
  demoHistory: AdminProgressResetRecord[];
  onGlobalWipeCompleted: (record: AdminProgressResetRecord) => void | Promise<void>;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderImpactSummary(rec: AdminProgressResetRecord): string {
  if (rec.scope === 'account') {
    return `${rec.deletedSaves} save cleared`;
  }
  const parts = [
    `${rec.deletedAccounts} account${rec.deletedAccounts === 1 ? '' : 's'}`,
    `${rec.deletedSaves} save${rec.deletedSaves === 1 ? '' : 's'}`,
    `${rec.deletedMail} mail`,
    `${rec.deletedGiftCodes} code${rec.deletedGiftCodes === 1 ? '' : 's'}`,
  ];
  return parts.join(' · ');
}

export function mountMaintenanceTab(root: HTMLElement, options: MaintenanceTabOptions): void {
  const nonAdminCount = options.players.filter((p) => !p.isAdmin).length;
  const adminCount = options.players.filter((p) => p.isAdmin).length;
  const saveCount = options.players.filter((p) => p.hasSave).length;
  const canReset = options.isSuperadmin || options.isDemoMode;

  root.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Maintenance &amp; Progress Reset</h2>
        <p class="muted">Wipe test data between Alpha, Beta, and Launch phases. All resets are logged below.</p>
      </div>
    </div>

    <section class="table-card danger-card">
      <div class="danger-card-head">
        <div>
          <span class="badge badge-danger">Danger Zone</span>
          <h3>Global Progress Wipe</h3>
        </div>
        <button
          type="button"
          class="btn btn-danger"
          id="btn-open-global-wipe"
          ${canReset ? '' : 'disabled'}
        >Reset All Progress…</button>
      </div>

      <p class="danger-description">
        Permanently deletes all non-admin accounts, wipes every cloud save (including admin saves),
        clears all sent mail &amp; gift codes, and increments the global wipe epoch so returning browsers
        automatically clear their local IndexedDB save instead of re-uploading old progress.
      </p>

      <div class="maintenance-preview-grid">
        <div class="mini-stat">
          <span class="mini-label">Non-Admin Accounts Deleted</span>
          <strong class="mono danger-num">${nonAdminCount.toLocaleString()}</strong>
        </div>
        <div class="mini-stat">
          <span class="mini-label">Cloud Saves Wiped (All)</span>
          <strong class="mono danger-num">${saveCount.toLocaleString()}</strong>
        </div>
        <div class="mini-stat">
          <span class="mini-label">Admin Logins Preserved</span>
          <strong class="mono">${adminCount.toLocaleString()}</strong>
        </div>
        <div class="mini-stat">
          <span class="mini-label">Live Game Config</span>
          <strong>Preserved</strong>
        </div>
      </div>

      ${
        !canReset
          ? '<p class="alert-warn">Only accounts with the <strong>superadmin</strong> role in <code>public.admin_users</code> can run a global progress wipe.</p>'
          : ''
      }
      <p class="maintenance-status" id="maintenance-wipe-status" role="status"></p>
    </section>

    <section class="table-card admin-mail-card admin-mail-sent">
      <div class="admin-mail-history-heading">
        <h3>Wipe &amp; Reset History</h3>
        <button type="button" class="btn btn-sm btn-secondary" id="btn-refresh-reset-history">Refresh</button>
      </div>
      <p class="admin-mail-history-status" id="reset-history-status" role="status"></p>
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Scope</th>
              <th>Epoch</th>
              <th>Phase / Reason</th>
              <th>Target</th>
              <th>Impact</th>
              <th>Triggered By</th>
            </tr>
          </thead>
          <tbody id="reset-history-tbody"></tbody>
        </table>
      </div>
    </section>

    <dialog class="confirm-dialog" id="global-wipe-dialog" aria-labelledby="global-wipe-dialog-title">
      <form method="dialog" class="confirm-dialog-form" id="global-wipe-form">
        <div class="confirm-dialog-head">
          <span class="badge badge-danger">Irreversible Action</span>
          <h3 id="global-wipe-dialog-title">Confirm Global Progress Wipe</h3>
        </div>
        <p class="muted">
          This will permanently delete <strong>${nonAdminCount.toLocaleString()}</strong> non-admin
          account${nonAdminCount === 1 ? '' : 's'}, wipe <strong>${saveCount.toLocaleString()}</strong>
          cloud save${saveCount === 1 ? '' : 's'}, clear all mail &amp; gift codes, and force local
          client saves to reset on next launch.
        </p>

        <label class="confirm-field">
          <span>Phase / Reset Label <span class="muted">(optional, shown to returning players)</span></span>
          <input
            type="text"
            class="input"
            id="wipe-label-input"
            maxlength="120"
            placeholder="e.g. Beta Test Wipe"
            autocomplete="off"
          />
        </label>

        <label class="confirm-field">
          <span>Type <code class="mono">${GLOBAL_RESET_PHRASE}</code> to confirm</span>
          <input
            type="text"
            class="input mono"
            id="wipe-phrase-input"
            placeholder="${GLOBAL_RESET_PHRASE}"
            autocomplete="off"
            spellcheck="false"
            required
          />
        </label>

        <p class="alert-error" id="wipe-dialog-error" hidden></p>

        <div class="confirm-dialog-actions">
          <button type="button" class="btn btn-secondary" id="btn-cancel-global-wipe">Cancel</button>
          <button type="submit" class="btn btn-danger" id="btn-confirm-global-wipe" disabled>
            Execute Global Wipe
          </button>
        </div>
      </form>
    </dialog>
  `;

  const statusEl = root.querySelector<HTMLElement>('#maintenance-wipe-status')!;
  const historyStatusEl = root.querySelector<HTMLElement>('#reset-history-status')!;
  const historyTbody = root.querySelector<HTMLTableSectionElement>('#reset-history-tbody')!;
  const refreshBtn = root.querySelector<HTMLButtonElement>('#btn-refresh-reset-history')!;
  const openBtn = root.querySelector<HTMLButtonElement>('#btn-open-global-wipe')!;
  const dialog = root.querySelector<HTMLDialogElement>('#global-wipe-dialog')!;
  const form = root.querySelector<HTMLFormElement>('#global-wipe-form')!;
  const labelInput = root.querySelector<HTMLInputElement>('#wipe-label-input')!;
  const phraseInput = root.querySelector<HTMLInputElement>('#wipe-phrase-input')!;
  const dialogError = root.querySelector<HTMLElement>('#wipe-dialog-error')!;
  const cancelBtn = root.querySelector<HTMLButtonElement>('#btn-cancel-global-wipe')!;
  const confirmBtn = root.querySelector<HTMLButtonElement>('#btn-confirm-global-wipe')!;

  let busy = false;

  function renderHistory(records: AdminProgressResetRecord[]): void {
    if (records.length === 0) {
      historyTbody.innerHTML = '<tr><td colspan="7" class="empty-cell">No progress resets recorded yet.</td></tr>';
      return;
    }
    historyTbody.innerHTML = records
      .map((rec) => {
        const scopeBadge =
          rec.scope === 'global'
            ? '<span class="badge badge-danger">Global Wipe</span>'
            : '<span class="badge badge-warn">Account Reset</span>';
        const target =
          rec.scope === 'global'
            ? '<span class="muted">All Players</span>'
            : `<span>${escapeHtml(rec.targetUsername ? `@${rec.targetUsername}` : rec.targetEmail || rec.targetUserId || '—')}</span>`;
        return `
          <tr>
            <td class="mono">${escapeHtml(formatDateTime(rec.createdAt))}</td>
            <td>${scopeBadge}</td>
            <td class="mono">#${rec.wipeEpoch}</td>
            <td>${rec.label ? escapeHtml(rec.label) : '<span class="muted">—</span>'}</td>
            <td>${target}</td>
            <td class="mono">${escapeHtml(renderImpactSummary(rec))}</td>
            <td class="mono muted">${escapeHtml(rec.triggeredByEmail || '—')}</td>
          </tr>
        `;
      })
      .join('');
  }

  async function loadHistory(): Promise<void> {
    if (options.isDemoMode) {
      historyStatusEl.textContent = '';
      renderHistory(options.demoHistory);
      return;
    }
    historyStatusEl.textContent = 'Loading reset history…';
    refreshBtn.disabled = true;
    const res = await fetchAdminProgressResets();
    refreshBtn.disabled = false;
    if (!res.ok) {
      historyStatusEl.textContent = res.error;
      historyTbody.innerHTML = '';
      return;
    }
    historyStatusEl.textContent = '';
    renderHistory(res.resets);
  }

  refreshBtn.addEventListener('click', () => {
    void loadHistory();
  });

  openBtn.addEventListener('click', () => {
    if (!canReset || busy) return;
    labelInput.value = '';
    phraseInput.value = '';
    dialogError.hidden = true;
    dialogError.textContent = '';
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Execute Global Wipe';
    dialog.showModal();
    labelInput.focus();
  });

  cancelBtn.addEventListener('click', () => {
    if (!busy) dialog.close();
  });

  phraseInput.addEventListener('input', () => {
    confirmBtn.disabled = busy || phraseInput.value.trim() !== GLOBAL_RESET_PHRASE;
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy || phraseInput.value.trim() !== GLOBAL_RESET_PHRASE) return;

    busy = true;
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Wiping…';
    cancelBtn.disabled = true;
    dialogError.hidden = true;
    dialogError.textContent = '';

    const label = labelInput.value.trim();

    let record: AdminProgressResetRecord;
    if (options.isDemoMode) {
      const nextEpoch = (options.demoHistory[0]?.wipeEpoch ?? 0) + 1;
      record = {
        id: `demo-reset-${Date.now()}`,
        scope: 'global',
        wipeEpoch: nextEpoch,
        label,
        targetUserId: null,
        targetUsername: null,
        targetEmail: null,
        triggeredByEmail: 'demo-admin@local',
        deletedAccounts: nonAdminCount,
        deletedSaves: saveCount,
        deletedMail: 0,
        deletedGiftCodes: 0,
        createdAt: new Date().toISOString(),
      };
    } else {
      const res = await resetAllPlayerProgress(label);
      if (!res.ok) {
        busy = false;
        confirmBtn.disabled = phraseInput.value.trim() !== GLOBAL_RESET_PHRASE;
        confirmBtn.textContent = 'Execute Global Wipe';
        cancelBtn.disabled = false;
        dialogError.textContent = res.error;
        dialogError.hidden = false;
        return;
      }
      record = res.record;
    }

    busy = false;
    cancelBtn.disabled = false;
    dialog.close();

    statusEl.textContent = `Global wipe #${record.wipeEpoch} complete: deleted ${record.deletedAccounts} non-admin account(s) and ${record.deletedSaves} cloud save(s).`;
    await options.onGlobalWipeCompleted(record);
  });

  void loadHistory();
}
