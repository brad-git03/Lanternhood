// Interactive Storage Cart modal opened by clicking the central Storage Cart in the Mining Site.
// Shows gathered Cyan/Purple crystals, live site timer, deployed/standby miners with one-click
// deploy/recall, and an Early Claim button.
import type { ProgressionStore } from '../game/save';
import { cartFillStateFor, miningSiteStoredCrystals } from '../sim/miningSite';
import { claimMiningSiteCrystals } from '../sim/progression';
import {
  activeWorkers,
  assignWorker,
  isMiningSiteOpen,
  isWorkerPaused,
  RAID_MINING_SITE_ID,
  tickWorkers,
  workerRemainingMs,
} from '../sim/workers';

export interface MiningSiteModalHandle {
  open: () => void;
  close: () => void;
  refresh: () => void;
}

function fmtDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s`;
  return `${m}m ${String(sec).padStart(2, '0')}s`;
}

const FILL_LABEL = {
  empty: 'Empty',
  low: 'Light Load',
  mid: 'Half Full',
  full: 'Overflowing',
} as const;

export function mountMiningSiteModal(
  appRoot: HTMLElement,
  store: ProgressionStore,
  onChanged: () => void,
): MiningSiteModalHandle {
  const dialog = document.createElement('dialog');
  dialog.id = 'mining-site-cart-modal';
  dialog.className = 'dungeon-dialog';
  dialog.setAttribute('aria-labelledby', 'ms-cart-title');
  dialog.innerHTML = `
    <div class="scroll-sheet" style="max-width:440px;width:min(92vw,440px);padding:16px 18px;display:flex;flex-direction:column;gap:12px;">
      <header style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
        <div>
          <span style="font-size:10px;letter-spacing:0.12em;text-transform:uppercase;color:#8cc8e8;display:block;">STORAGE CART</span>
          <h2 id="ms-cart-title" style="margin:2px 0 0;font-size:16px;color:#f5e4b8;">Mining Site</h2>
        </div>
        <button type="button" id="ms-cart-close" class="rj-close-btn" aria-label="Close storage cart">×</button>
      </header>

      <div id="ms-cart-status-bar" style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-radius:8px;background:rgba(12,18,28,0.8);border:1px solid rgba(130,175,215,0.22);font-size:12px;">
        <span id="ms-cart-status-label">—</span>
        <strong id="ms-cart-timer" style="font-family:monospace;color:#8cf0ff;">—</strong>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <div style="padding:10px;border-radius:8px;background:rgba(12,24,36,0.75);border:1px solid rgba(88,216,240,0.3);display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:12px;color:#9ee8f8;">Cyan Crystals</span>
          <strong id="ms-cart-cyan" style="font-size:16px;color:#58d8f0;">0</strong>
        </div>
        <div style="padding:10px;border-radius:8px;background:rgba(24,14,38,0.75);border:1px solid rgba(176,124,255,0.3);display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:12px;color:#d6b8ff;">Purple Crystals</span>
          <strong id="ms-cart-purple" style="font-size:16px;color:#c294ff;">0</strong>
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#b8c6d8;">
        <span>Cart Capacity Visual: <strong id="ms-cart-fill" style="color:#f5e4b8;">Empty</strong></span>
        <button type="button" id="ms-cart-claim" class="dev-btn" style="padding:6px 12px;font-size:12px;">Claim Early</button>
      </div>

      <div style="border-top:1px solid rgba(255,255,255,0.08);padding-top:10px;">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#9ab0c8;margin-bottom:6px;">Miners</div>
        <div id="ms-cart-miners" style="display:flex;flex-direction:column;gap:6px;max-height:170px;overflow:auto;"></div>
      </div>

      <p id="ms-cart-msg" style="margin:0;min-height:16px;font-size:11px;color:#9fe8b0;" aria-live="polite"></p>
    </div>
  `;
  appRoot.append(dialog);

  const titleEl = dialog.querySelector<HTMLElement>('#ms-cart-title')!;
  const statusEl = dialog.querySelector<HTMLElement>('#ms-cart-status-label')!;
  const timerEl = dialog.querySelector<HTMLElement>('#ms-cart-timer')!;
  const cyanEl = dialog.querySelector<HTMLElement>('#ms-cart-cyan')!;
  const purpleEl = dialog.querySelector<HTMLElement>('#ms-cart-purple')!;
  const fillEl = dialog.querySelector<HTMLElement>('#ms-cart-fill')!;
  const claimBtn = dialog.querySelector<HTMLButtonElement>('#ms-cart-claim')!;
  const minersEl = dialog.querySelector<HTMLElement>('#ms-cart-miners')!;
  const msgEl = dialog.querySelector<HTMLElement>('#ms-cart-msg')!;
  let tickTimer: number | null = null;

  const setMsg = (text: string) => { msgEl.textContent = text; };

  const render = () => {
    const now = Date.now();
    const p = store.state;
    const site = p.town.miningSite ?? null;
    const stored = miningSiteStoredCrystals(p.town.pendingGoods);
    const fill = cartFillStateFor(stored.total);

    titleEl.textContent = site ? site.name : 'Mining Site';
    if (!site || site.status === 'closed') {
      statusEl.textContent = 'Closed · Clear a Dungeon Raid to open a new site';
      timerEl.textContent = 'Closed';
    } else if (site.status === 'ready') {
      statusEl.textContent = 'Ready · Deploy a Miner to start timer';
      timerEl.textContent = fmtDuration(site.durationMs);
    } else {
      const rem = site.endsAtMs !== null ? Math.max(0, site.endsAtMs - now) : 0;
      statusEl.textContent = `Active · Tier ${site.tier}`;
      timerEl.textContent = rem > 0 ? fmtDuration(rem) : 'Closing…';
    }

    cyanEl.textContent = String(stored.cyanCrystal);
    purpleEl.textContent = String(stored.purpleCrystal);
    fillEl.textContent = `${FILL_LABEL[fill]} (${stored.total})`;
    claimBtn.disabled = stored.total <= 0;

    const miners = activeWorkers(p.town.workers).filter((w) => w.kind === 'miner');
    const siteOpen = isMiningSiteOpen(site, now);
    if (miners.length === 0) {
      minersEl.innerHTML = `<div style="font-size:12px;color:#8b9bb0;padding:6px 0;">No rented Miners yet. Rent Miners in the Shop → Workers tab.</div>`;
    } else {
      minersEl.innerHTML = miners.map((m) => {
        const deployed = m.siteId === RAID_MINING_SITE_ID;
        const paused = isWorkerPaused(m);
        const remText = fmtDuration(workerRemainingMs(m, now));
        const badge = deployed
          ? `<span style="color:#7ef0a8;">Mining</span>`
          : paused
            ? `<span style="color:#f5cf74;">Standby (Paused)</span>`
            : `<span style="color:#9ab0c8;">Idle</span>`;
        const btnLabel = deployed ? 'Recall' : 'Deploy';
        const disabled = !deployed && !siteOpen ? 'disabled' : '';
        return `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 8px;border-radius:6px;background:rgba(15,20,30,0.75);border:1px solid rgba(255,255,255,0.08);font-size:12px;">
            <div>
              <strong>${m.name}</strong> · ${badge}
              <div style="font-size:11px;color:#9ab0c8;">Contract: ${remText}</div>
            </div>
            <button type="button" class="dev-btn-ghost" data-ms-toggle="${m.id}" data-ms-deploy="${deployed ? '0' : '1'}" ${disabled} style="padding:4px 10px;font-size:11px;">${btnLabel}</button>
          </div>
        `;
      }).join('');
    }
  };

  dialog.querySelector('#ms-cart-close')!.addEventListener('click', () => close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });

  claimBtn.addEventListener('click', async () => {
    const now = Date.now();
    await store.commit((p) => {
      const ticked = tickWorkers(p, now);
      const res = claimMiningSiteCrystals(ticked.state);
      return res.ok ? res : { ok: true, state: ticked.state };
    });
    setMsg('Claimed stored crystals into your materials!');
    onChanged();
    render();
  });

  minersEl.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-ms-toggle]');
    if (!btn || btn.disabled) return;
    const workerId = btn.dataset.msToggle!;
    const deploy = btn.dataset.msDeploy === '1';
    const now = Date.now();
    await store.commit((p) => {
      const ticked = tickWorkers(p, now);
      const res = assignWorker(ticked.state, workerId, 'miningsite', deploy ? RAID_MINING_SITE_ID : null, now);
      return res.ok ? { ok: true, state: res.state } : { ok: true, state: ticked.state };
    });
    setMsg(deploy ? 'Miner deployed to Mining Site!' : 'Miner recalled — contract time paused.');
    onChanged();
    render();
  });

  const open = () => {
    setMsg('');
    render();
    if (!dialog.open) dialog.showModal();
    if (tickTimer !== null) window.clearInterval(tickTimer);
    tickTimer = window.setInterval(() => {
      if (dialog.open) render();
    }, 1000);
  };

  const close = () => {
    if (tickTimer !== null) {
      window.clearInterval(tickTimer);
      tickTimer = null;
    }
    if (dialog.open) dialog.close();
  };

  return { open, close, refresh: () => { if (dialog.open) render(); } };
}
