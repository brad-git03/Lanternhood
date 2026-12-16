// Workers panel: rented workers in the My Party frame style, with a sidebar for Active Workers,
// Gather Materials and Bonus, a fire confirmation, and a ticker that advances time-based
// gathering and ends expired contracts.
import { CRYSTAL_FRAGMENT_URLS, MENU_ICON_URLS } from '../game/assets';
import { ITEM_ICONS, ITEM_NAMES } from '../game/TownView';
import { playWorkerIdle, workerPortrait } from '../game/workerArt';
import type { OverworldScene } from '../game/OverworldScene';
import type { ProgressionStore } from '../game/save';
import { claimAllTownGoods, ensureStarterCrew } from '../sim/progression';
import { WORK_LOTS } from '../sim/town';
import {
  activeWorkers, assignWorker, CONTRACT_TIER_LABELS, fireWorker, isMapUnlocked, isWorkerPaused, liveAssignments, liveBonuses,
  mapsForKind, nextItemProgress, rentWorker, SITE_BY_ID, siteRatePerHour, sitesFor, tickWorkers,
  TIERED_RENTAL_OFFERS, TRAIT_BY_ID, TRAIT_CHANCE, usesStorage, WORK_MAPS, WORK_MATERIALS,
  workerBonus, workerCapacity, workerRemainingMs, WORKER_KIND_LABELS, type ContractTier, type RentedWorker, type WorkerKind,
  type WorkMapId, type WorkMaterial,
} from '../sim/workers';
import type { Location } from './overworld';
import './workersPanel.css';

type Tab = 'active' | 'gather' | 'bonus';
const TABS: { id: Tab; label: string }[] = [
  { id: 'active', label: 'Active Workers' },
  { id: 'gather', label: 'Gather Materials' },
  { id: 'bonus', label: 'Bonus' },
];

const MATERIAL_ICONS: Record<WorkMaterial, string> = {
  ...ITEM_ICONS, cyanCrystal: CRYSTAL_FRAGMENT_URLS.cyan, purpleCrystal: CRYSTAL_FRAGMENT_URLS.purple,
};
const MATERIAL_NAMES: Record<WorkMaterial, string> = {
  ...ITEM_NAMES, cyanCrystal: 'Cyan crystal', purpleCrystal: 'Purple crystal',
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function materialChips(items: Partial<Record<WorkMaterial, number>>, emptyText: string, size = 28): string {
  const entries = WORK_MATERIALS.filter((g) => (items[g] ?? 0) > 0);
  if (entries.length === 0) return `<span class="wk-mat-empty">${emptyText}</span>`;
  return entries.map((g) => `
    <span class="wk-mat-chip" title="${MATERIAL_NAMES[g]}">
      <img src="${MATERIAL_ICONS[g]}" width="${size}" height="${size}" alt="${MATERIAL_NAMES[g]}">
      <strong>×${items[g]}</strong>
    </span>`).join('');
}

function siteLabel(w: RentedWorker): string {
  const map = WORK_MAPS.find((m) => m.id === w.mapId)?.name ?? w.mapId;
  const site = w.siteId ? SITE_BY_ID[w.siteId]?.name : null;
  return site ? `${map} · ${site}` : `${map} · Resting`;
}

function traitChips(w: RentedWorker): string {
  const b = workerBonus(w);
  const chips: string[] = [];
  if (b.yieldPct) chips.push(`+${b.yieldPct}% Yield`);
  if (b.speedPct) chips.push(`+${b.speedPct}% Speed`);
  return chips.map((c) => `<span class="wk-bonus-tag">${c}</span>`).join('');
}

export function mountWorkersPanel(button: HTMLButtonElement, scene: OverworldScene, store: ProgressionStore): (location: Location) => void {
  const dialog = document.createElement('dialog');
  dialog.className = 'inventory-dialog troops-dialog workers-dialog';
  dialog.id = 'workers-modal';
  dialog.setAttribute('aria-labelledby', 'workers-title');
  dialog.innerHTML = `<div class="inventory-frame troops-frame">
    <header class="inventory-header">
      <img src="${MENU_ICON_URLS.worker}" width="40" height="40" alt="">
      <h2 id="workers-title">Workers</h2>
      <div class="wk-stored-strip" aria-label="Town storage" data-stored-strip></div>
      <span class="troops-header-pill" data-cap-pill></span>
      <button class="inventory-close" type="button" data-close aria-label="Close Workers">×</button>
    </header>
    <div class="troops-shell">
      <nav class="troops-sidebar" role="tablist" aria-label="Workers sections">
        ${TABS.map((t, i) => `<button type="button" role="tab" class="troops-tab" id="workers-tab-${t.id}" data-tab="${t.id}"
          aria-selected="${i === 0}" aria-controls="workers-panel-${t.id}" tabindex="${i === 0 ? 0 : -1}"><span>${t.label}</span></button>`).join('')}
        <button type="button" class="wk-rent-btn" data-rent>+ Rent workers</button>
      </nav>
      <main class="troops-main">
        <section id="workers-panel-active" class="troops-panel troops-content" role="tabpanel" aria-labelledby="workers-tab-active" data-panel="active">
          <div class="wk-section-head">
            <h3>Active Workers</h3>
            <span class="wk-meta" data-active-meta></span>
          </div>
          <div class="wk-active-list" data-active-list></div>
        </section>
        <section id="workers-panel-gather" class="troops-panel troops-content" role="tabpanel" aria-labelledby="workers-tab-gather" data-panel="gather" hidden>
          <div class="wk-section-head"><h3>Gather Materials</h3><span class="wk-meta">Per worker</span></div>
          <div class="wk-carousel" data-carousel></div>
          <div class="wk-thumbs" data-thumbs role="group" aria-label="Choose a worker"></div>
          <section class="troops-card wk-total-card">
            <div class="wk-section-head">
              <h4>Total Accumulated Materials</h4>
              <span class="wk-timer-pill" data-accum-timer>Time: 00:00</span>
            </div>
            <div class="wk-total-row" data-total-row></div>
            <div class="wk-claim-bar">
              <span class="wk-claim-hint" data-claim-hint></span>
              <button type="button" class="wk-claim-btn" data-claim-all disabled>Claim All</button>
            </div>
          </section>
        </section>
        <section id="workers-panel-bonus" class="troops-panel troops-content" role="tabpanel" aria-labelledby="workers-tab-bonus" data-panel="bonus" hidden>
          <div class="wk-section-head"><h3>Bonus</h3><span class="wk-meta">${Math.round(TRAIT_CHANCE * 100)}% of rentals arrive with a unique trait</span></div>
          <div class="wk-bonus-grid" data-bonus-grid></div>
        </section>
      </main>
    </div>
    <footer class="inventory-wallet">
      <span>Contracts run in real time. When one ends the worker leaves, and their materials wait here to be claimed.</span>
      <p class="workers-notice" role="status" data-notice></p>
    </footer>
  </div>`;

  const fireDialog = document.createElement('dialog');
  fireDialog.className = 'inventory-dialog wk-fire-dialog';
  fireDialog.setAttribute('aria-labelledby', 'wk-fire-title');
  fireDialog.innerHTML = `<div class="wk-fire-frame">
    <header><h3 id="wk-fire-title">Fire worker?</h3></header>
    <div class="wk-fire-body" data-fire-body></div>
    <footer class="wk-fire-actions">
      <button type="button" data-fire-cancel autofocus>Cancel</button>
      <button type="button" class="wk-claim-btn" data-fire-claim hidden>Claim first</button>
      <button type="button" class="wk-danger-btn" data-fire-confirm>Fire</button>
    </footer>
  </div>`;
  document.body.append(dialog, fireDialog);

  const $ = <T extends HTMLElement>(sel: string, root: ParentNode = dialog) => root.querySelector<T>(sel)!;
  const capPill = $('[data-cap-pill]');
  const storedStrip = $('[data-stored-strip]');
  const activeMeta = $('[data-active-meta]');
  const activeList = $('[data-active-list]');
  const carousel = $('[data-carousel]');
  const thumbs = $('[data-thumbs]');
  const accumTimer = $('[data-accum-timer]');
  const totalRow = $('[data-total-row]');
  const claimHint = $('[data-claim-hint]');
  const claimBtn = $<HTMLButtonElement>('[data-claim-all]');
  const bonusGrid = $('[data-bonus-grid]');
  const notice = $('[data-notice]');
  const badgeEl = button.querySelector<HTMLElement>('#floating-workers-badge');

  let tab: Tab = 'active';
  let gatherIdx = 0;
  let town: Location = 'home';
  let pending = false;
  let fireTarget: string | null = null;
  let stopIdle: (() => void) | null = null;

  const workersSorted = () => activeWorkers(store.state.town.workers).sort((a, b) => a.hiredAtMs - b.hiredAtMs);
  /** Workers shown in Gather Materials: active ones, then departed ones still holding materials. */
  const gatherList = () => {
    const all = Object.values(store.state.town.workers);
    return [...all.filter((w) => !w.departed), ...all.filter((w) => w.departed)].sort((a, b) =>
      Number(a.departed) - Number(b.departed) || a.hiredAtMs - b.hiredAtMs);
  };

  function setNotice(text: string): void {
    notice.textContent = text;
  }

  function pendingTotal(): number {
    let total = 0;
    for (const items of Object.values(store.state.town.pendingGoods)) {
      for (const g of WORK_MATERIALS) total += Math.max(0, Math.floor(items[g] ?? 0));
    }
    return total;
  }

  function updateBadge(): void {
    if (!badgeEl) return;
    const total = pendingTotal();
    badgeEl.textContent = String(total);
    badgeEl.hidden = total <= 0;
  }

  function liveStatus(w: RentedWorker, now: number): { label: string; cls: string } {
    if (isWorkerPaused(w)) return { label: 'Standby (Paused)', cls: 'is-resting' };
    if (!w.siteId) return { label: 'Resting', cls: 'is-resting' };
    const site = SITE_BY_ID[w.siteId];
    const pct = Math.floor(nextItemProgress(w, now, store.state.town.miningSite) * 100);
    // At towns with a storage house (and the Mining Site Storage Cart), items count once a load is stored.
    if (site && usesStorage(site)) return { label: `Next delivery · ${pct}%`, cls: 'is-working' };
    return { label: `Gathering · ${pct}%`, cls: 'is-working' };
  }

  // ---------- Header ----------
  function renderHeader(): void {
    const p = store.state;
    const count = activeWorkers(p.town.workers).length;
    const cap = workerCapacity(p);
    capPill.textContent = `${count} / ${cap} hired`;
    const stored: Partial<Record<WorkMaterial, number>> = {
      ...p.town.goods, cyanCrystal: p.materials.cyanCrystal, purpleCrystal: p.materials.purpleCrystal,
    };
    storedStrip.innerHTML = WORK_MATERIALS.map((g) => `
      <span class="worker-good-chip" title="${MATERIAL_NAMES[g]} (stored)">
        <img src="${MATERIAL_ICONS[g]}" width="22" height="22" alt="${MATERIAL_NAMES[g]}"><strong>${stored[g] ?? 0}</strong>
      </span>`).join('');
  }

  // ---------- Active Workers ----------
  function mapOptions(w: RentedWorker): string {
    return mapsForKind(w.kind).map((m) => {
      const locked = !isMapUnlocked(store.state, m.id);
      return `<option value="${m.id}" ${m.id === w.mapId ? 'selected' : ''} ${locked ? 'disabled' : ''}>${esc(m.name)}${locked ? ` (Locked · ${esc(m.unlockHint ?? '')})` : ''}</option>`;
    }).join('');
  }

  function siteOptions(w: RentedWorker): string {
    const bonus = workerBonus(w);
    return `<option value="">Rest (Unassigned)</option>${sitesFor(w.kind, w.mapId).map((s) => {
      const rate = siteRatePerHour(s, bonus).toFixed(1).replace(/\.0$/, '');
      return `<option value="${s.id}" ${s.id === w.siteId ? 'selected' : ''}>${esc(s.name)} (${rate}/hr · ${esc(s.specialty)})</option>`;
    }).join('')}`;
  }

  function renderActive(): void {
    const list = workersSorted();
    const cap = workerCapacity(store.state);
    activeMeta.textContent = `${list.length} / ${cap} hired`;
    if (list.length === 0) {
      activeList.innerHTML = `<div class="troops-card wk-empty">
        <strong>No workers under contract.</strong>
        <span>Rent farmers, fishermen and miners in the Shop (2h, 8h, or 24h shifts). Each rental has a chance of a unique trait.</span>
        <button type="button" class="wk-claim-btn" data-rent>Open Shop</button>
      </div>`;
      return;
    }
    const now = Date.now();
    activeList.innerHTML = list.map((w) => {
      const trait = w.traitId ? TRAIT_BY_ID[w.traitId] : undefined;
      const site = w.siteId ? SITE_BY_ID[w.siteId] : undefined;
      const st = liveStatus(w, now);
      const rateText = site ? `${siteRatePerHour(site, workerBonus(w)).toFixed(1).replace(/\.0$/, '')}/hr · ${site.specialty}` : '';
      return `<article class="troops-card wk-card" data-worker="${w.id}">
        <div class="wk-card-portrait">${workerPortrait(w.kind, 72)}</div>
        <div class="wk-card-info">
          <div class="wk-card-title">
            <strong>${esc(w.name)}</strong>
            <span class="wk-kind">${WORKER_KIND_LABELS[w.kind]}</span>
            ${trait ? `<span class="wk-trait-badge" title="${esc(trait.description)}">★ ${esc(trait.name)}</span>` : ''}
          </div>
          <div class="wk-card-status">
            <span class="wk-status-badge ${st.cls}" data-status>${st.label}</span>
            <span class="wk-where">${esc(siteLabel(w))}${rateText ? ` · ${esc(rateText)}` : ''}</span>
          </div>
          <div class="wk-contract" title="Contract time remaining">
            <span>Contract</span>
            <span class="wk-bar"><i data-contract-bar></i></span>
            <time data-remaining></time>
          </div>
        </div>
        <div class="wk-card-controls">
          <label class="wk-field"><span>Map</span><select data-map aria-label="${esc(w.name)} map">${mapOptions(w)}</select></label>
          <label class="wk-field"><span>Work site</span><select data-site aria-label="${esc(w.name)} work site">${siteOptions(w)}</select></label>
          <div class="wk-card-actions">
            ${site?.mapId === 'town' ? `<button type="button" class="wk-icon-btn" data-locate ${town === 'town' ? '' : 'disabled'}
              title="${town === 'town' ? 'Show lot on the map' : 'Travel to Lanternhold to see this lot'}" aria-label="Show ${esc(w.name)}'s lot on the map">⌖</button>` : ''}
            <button type="button" class="wk-danger-btn" data-fire>Fire</button>
          </div>
        </div>
      </article>`;
    }).join('');
    updateTimers();
  }

  // ---------- Gather Materials ----------
  function renderGather(): void {
    stopIdle?.();
    stopIdle = null;
    const list = gatherList();
    if (list.length === 0) {
      carousel.innerHTML = `<div class="troops-card wk-empty"><strong>No workers yet.</strong><span>Rent workers in the Shop to start gathering.</span></div>`;
      thumbs.innerHTML = '';
    } else {
      gatherIdx = ((gatherIdx % list.length) + list.length) % list.length;
      const w = list[gatherIdx];
      const items = store.state.town.pendingGoods[w.id] ?? {};
      const st = w.departed ? { label: 'Contract ended', cls: 'is-ended' } : liveStatus(w, Date.now());
      const trait = w.traitId ? TRAIT_BY_ID[w.traitId] : undefined;
      carousel.innerHTML = `
        <button type="button" class="wk-nav-btn" data-gather-step="-1" aria-label="Previous worker" ${list.length < 2 ? 'disabled' : ''}>&laquo;</button>
        <article class="troops-card wk-gather-card${w.departed ? ' is-departed' : ''}">
          <div class="wk-gather-stage">
            <canvas width="200" height="200" data-idle aria-label="${esc(w.name)} idle preview"></canvas>
          </div>
          <div class="wk-gather-info">
            <div class="wk-card-title">
              <strong class="wk-gather-name">${esc(w.name)}</strong>
              <span class="wk-kind">${WORKER_KIND_LABELS[w.kind]}</span>
              ${trait ? `<span class="wk-trait-badge">★ ${esc(trait.name)}</span>` : ''}
            </div>
            <div class="wk-card-status">
              <span class="wk-status-badge ${st.cls}" data-gather-status>${st.label}</span>
              <span class="wk-where">${w.departed ? 'Left town' : esc(siteLabel(w))}</span>
            </div>
            <h4>Gathered materials</h4>
            <div class="wk-gather-mats">${materialChips(items, 'Nothing gathered yet', 40)}</div>
            ${w.departed ? (() => {
              const offer = TIERED_RENTAL_OFFERS[w.kind].short;
              const full = activeWorkers(store.state.town.workers).length >= workerCapacity(store.state);
              const poor = store.state.marks < offer.price;
              return `<div class="wk-rehire-row">
                <button type="button" class="wk-claim-btn" data-rehire-kind="${w.kind}" data-rehire-tier="short" ${full || poor ? 'disabled' : ''}>
                  Hire new ${WORKER_KIND_LABELS[w.kind]} (${CONTRACT_TIER_LABELS.short} · ${offer.price} Marks)
                </button>
              </div>`;
            })() : ''}
            <span class="wk-gather-index">${gatherIdx + 1} / ${list.length}</span>
          </div>
        </article>
        <button type="button" class="wk-nav-btn" data-gather-step="1" aria-label="Next worker" ${list.length < 2 ? 'disabled' : ''}>&raquo;</button>`;
      const canvas = carousel.querySelector<HTMLCanvasElement>('[data-idle]');
      if (canvas) stopIdle = playWorkerIdle(canvas, w.kind);
      thumbs.innerHTML = list.map((x, i) => {
        const has = Object.values(store.state.town.pendingGoods[x.id] ?? {}).some((q) => (q ?? 0) > 0);
        return `<button type="button" class="wk-thumb${i === gatherIdx ? ' active' : ''}${x.departed ? ' is-departed' : ''}" data-gather-pick="${i}"
          aria-label="${esc(x.name)}" aria-pressed="${i === gatherIdx}">${workerPortrait(x.kind, 40)}${has ? '<i class="wk-thumb-dot" aria-hidden="true"></i>' : ''}</button>`;
      }).join('');
    }

    const totals: Partial<Record<WorkMaterial, number>> = {};
    for (const items of Object.values(store.state.town.pendingGoods)) {
      for (const g of WORK_MATERIALS) {
        const q = Math.max(0, Math.floor(items[g] ?? 0));
        if (q > 0) totals[g] = (totals[g] ?? 0) + q;
      }
    }
    const total = pendingTotal();
    totalRow.innerHTML = materialChips(totals, 'No accumulated materials yet', 32);
    claimBtn.disabled = pending || total === 0;
    claimHint.textContent = total > 0
      ? `${total} material${total === 1 ? '' : 's'} ready to claim into storage`
      : 'Assign workers to work sites to gather materials';
    updateTimers();
  }

  // ---------- Bonus ----------
  function renderBonus(): void {
    const list = workersSorted();
    if (list.length === 0) {
      bonusGrid.innerHTML = '<p class="wk-mat-empty">No workers under contract.</p>';
      return;
    }
    bonusGrid.innerHTML = list.map((w) => {
      const trait = w.traitId ? TRAIT_BY_ID[w.traitId] : undefined;
      return `<article class="troops-card wk-bonus-card${trait ? ' has-trait' : ''}">
        ${workerPortrait(w.kind, 64)}
        <div class="wk-bonus-info">
          <div class="wk-card-title"><strong>${esc(w.name)}</strong><span class="wk-kind">${WORKER_KIND_LABELS[w.kind]}</span></div>
          ${trait
            ? `<span class="wk-trait-name">★ ${esc(trait.name)}</span><p>${esc(trait.description)}</p><div class="wk-bonus-tags">${traitChips(w)}</div>`
            : '<span class="wk-trait-none">No unique trait</span><p>A steady, ordinary worker.</p>'}
        </div>
      </article>`;
    }).join('');
  }

  function updateTimers(): void {
    if (!dialog.open) return;
    const now = Date.now();
    const p = store.state;
    accumTimer.textContent = `Time: ${p.town.pendingStartedAtMs !== null ? clock(now - p.town.pendingStartedAtMs) : '00:00'}`;
    for (const card of activeList.querySelectorAll<HTMLElement>('[data-worker]')) {
      const w = p.town.workers[card.dataset.worker!];
      if (!w) continue;
      const left = workerRemainingMs(w, now);
      const span = Math.max(1, w.expiresAtMs - w.hiredAtMs);
      card.querySelector('[data-remaining]')!.textContent = isWorkerPaused(w)
        ? `${clock(left)} saved`
        : `${clock(left)} left`;
      const bar = card.querySelector<HTMLElement>('[data-contract-bar]')!;
      bar.style.width = `${Math.round((left / span) * 100)}%`;
      bar.classList.toggle('is-low', left < 10 * 60_000);
      const st = liveStatus(w, now);
      const badge = card.querySelector<HTMLElement>('[data-status]')!;
      badge.textContent = st.label;
      badge.className = `wk-status-badge ${st.cls}`;
    }
    const list = gatherList();
    const gw = list[gatherIdx];
    const gBadge = carousel.querySelector<HTMLElement>('[data-gather-status]');
    if (gw && gBadge && !gw.departed) {
      const st = liveStatus(gw, now);
      gBadge.textContent = st.label;
      gBadge.className = `wk-status-badge ${st.cls}`;
    }
  }

  function render(): void {
    renderHeader();
    if (tab === 'active') renderActive();
    else if (tab === 'gather') renderGather();
    else renderBonus();
    updateBadge();
  }

  function selectTab(next: Tab, focus = false): void {
    tab = next;
    for (const b of dialog.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
      const on = b.dataset.tab === next;
      b.setAttribute('aria-selected', String(on));
      b.classList.toggle('active', on);
      b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
    }
    for (const panel of dialog.querySelectorAll<HTMLElement>('[data-panel]')) panel.hidden = panel.dataset.panel !== next;
    if (next !== 'gather') { stopIdle?.(); stopIdle = null; }
    render();
  }

  // ---------- Save + live sim ----------
  function applySave(): void {
    const { workers, rests, miningSite, pendingGoods } = store.state.town;
    scene.setTownAssignments(liveAssignments(workers), rests, liveBonuses(workers));
    scene.setSiteWorkers(Object.values(workers));
    scene.setMiningSiteData(miningSite, pendingGoods);
    updateBadge();
    if (dialog.open) render();
  }

  async function runCommit(op: Parameters<ProgressionStore['commit']>[0], failText: string): Promise<boolean> {
    if (pending) return false;
    pending = true;
    try {
      const result = await store.commit(op);
      if (!result.ok) setNotice(failText);
      return result.ok;
    } catch {
      setNotice('Could not save. Try again.');
      return false;
    } finally {
      pending = false;
      if (dialog.open) render();
    }
  }

  let ticking = false;
  async function tick(): Promise<void> {
    if (ticking) return;
    const now = Date.now();
    const needsStarter = ensureStarterCrew(store.state, now).changed;
    const needsTick = tickWorkers(store.state, now).changed;
    if (!needsStarter && !needsTick) return;
    ticking = true;
    try {
      let ended: RentedWorker[] = [];
      await store.commit((p) => {
        const s = ensureStarterCrew(p, Date.now());
        const t = tickWorkers(s.state, Date.now());
        ended = t.expired;
        return (s.changed || t.changed) ? { ok: true, state: t.state } : { ok: false, reason: 'no-change' };
      });
      if (ended.length) {
        setNotice(`${ended.map((w) => w.name).join(', ')} ${ended.length === 1 ? 'has' : 'have'} finished ${ended.length === 1 ? 'their contract' : 'their contracts'}. Claim what they gathered in Gather Materials.`);
      }
    } catch {
      // Try again on the next tick.
    } finally {
      ticking = false;
    }
  }

  // ---------- Fire confirmation ----------
  function openFire(id: string): void {
    const w = store.state.town.workers[id];
    if (!w) return;
    fireTarget = id;
    const items = store.state.town.pendingGoods[id] ?? {};
    const hasGoods = Object.values(items).some((q) => (q ?? 0) > 0);
    $('#wk-fire-title', fireDialog).textContent = `Fire ${w.name}?`;
    $('[data-fire-body]', fireDialog).innerHTML = `
      <div class="wk-fire-who">${workerPortrait(w.kind, 64)}<div><strong>${esc(w.name)}</strong><span>${WORKER_KIND_LABELS[w.kind]} · ${clock(workerRemainingMs(w, Date.now()))} left on contract</span></div></div>
      <p>${esc(w.name)} will leave immediately. The rental fee is not refunded.</p>
      ${hasGoods
        ? `<div class="wk-fire-warning"><strong>⚠ Unclaimed materials will vanish:</strong><div class="wk-gather-mats">${materialChips(items, '', 28)}</div><span>Claim them first to keep them.</span></div>`
        : ''}`;
    $<HTMLButtonElement>('[data-fire-claim]', fireDialog).hidden = !hasGoods;
    $<HTMLButtonElement>('[data-fire-confirm]', fireDialog).textContent = hasGoods ? 'Fire anyway' : 'Fire';
    fireDialog.showModal();
  }

  fireDialog.addEventListener('click', async (event) => {
    const t = (event.target as HTMLElement).closest('button');
    if (event.target === fireDialog) { fireDialog.close(); return; }
    if (!t) return;
    if (t.matches('[data-fire-cancel]')) fireDialog.close();
    else if (t.matches('[data-fire-claim]')) {
      if (await runCommit((p) => claimAllTownGoods(p), 'Nothing to claim.')) setNotice('Materials claimed into storage.');
      if (fireTarget) openFire(fireTarget);
    } else if (t.matches('[data-fire-confirm]') && fireTarget) {
      const id = fireTarget;
      const name = store.state.town.workers[id]?.name ?? 'Worker';
      fireDialog.close();
      if (await runCommit((p) => fireWorker(p, id), 'Could not fire this worker.')) setNotice(`${name} was let go.`);
    }
  });
  fireDialog.addEventListener('close', () => { fireTarget = null; });

  // ---------- Events ----------
  let timerHandle: number | undefined;
  button.addEventListener('click', () => {
    setNotice('');
    void tick();
    if (!dialog.open) dialog.showModal();
    selectTab(tab);
    timerHandle ??= window.setInterval(updateTimers, 1000);
  });
  dialog.addEventListener('close', () => {
    if (timerHandle !== undefined) window.clearInterval(timerHandle);
    timerHandle = undefined;
    stopIdle?.();
    stopIdle = null;
    if (!button.hidden) button.focus();
  });

  dialog.addEventListener('keydown', (event) => {
    const t = event.target as HTMLElement;
    if (!t.matches('[data-tab]')) return;
    const idx = TABS.findIndex((x) => x.id === tab);
    let next = -1;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (idx + 1) % TABS.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (idx - 1 + TABS.length) % TABS.length;
    if (next >= 0) { event.preventDefault(); selectTab(TABS[next].id, true); }
  });

  dialog.addEventListener('click', async (event) => {
    if (event.target === dialog) { dialog.close(); return; }
    const el = (event.target as HTMLElement).closest<HTMLElement>('button');
    if (!el || (el as HTMLButtonElement).disabled) return;
    if (el.matches('[data-close]')) dialog.close();
    else if (el.dataset.tab) selectTab(el.dataset.tab as Tab);
    else if (el.matches('[data-rent]')) {
      dialog.close();
      document.querySelector<HTMLButtonElement>('#floating-shop-btn')?.click();
      document.querySelector<HTMLButtonElement>('#shop-modal [data-category="Workers"]')?.click();
    } else if (el.dataset.gatherStep) { gatherIdx += Number(el.dataset.gatherStep); renderGather(); }
    else if (el.dataset.gatherPick) { gatherIdx = Number(el.dataset.gatherPick); renderGather(); }
    else if (el.matches('[data-claim-all]')) {
      if (await runCommit((p) => claimAllTownGoods(p), 'Nothing to claim.')) setNotice('Materials claimed into storage.');
    } else if (el.dataset.rehireKind) {
      const kind = el.dataset.rehireKind as WorkerKind;
      const tier = (el.dataset.rehireTier as ContractTier) ?? 'short';
      const ok = await runCommit((p) => {
        const res = rentWorker(p, kind, Date.now(), [Math.random(), Math.random()], tier);
        return res.ok ? { ok: true, state: res.state } : { ok: false, reason: res.reason };
      }, 'Could not hire a replacement worker.');
      if (ok) setNotice(`Hired a new ${WORKER_KIND_LABELS[kind]} (${CONTRACT_TIER_LABELS[tier]}) and auto-assigned to work.`);
    } else {
      const id = el.closest<HTMLElement>('[data-worker]')?.dataset.worker;
      if (!id) return;
      if (el.matches('[data-fire]')) openFire(id);
      else if (el.matches('[data-locate]') && town === 'town') {
        const lot = WORK_LOTS.find((entry) => entry.id === store.state.town.workers[id]?.siteId);
        if (lot) { dialog.close(); scene.focusWorkLot(lot); }
      }
    }
  });

  activeList.addEventListener('change', async (event) => {
    const select = event.target as HTMLSelectElement;
    const id = select.closest<HTMLElement>('[data-worker]')?.dataset.worker;
    const w = id ? store.state.town.workers[id] : undefined;
    if (!id || !w) return;
    setNotice('');
    const mapId = select.matches('[data-map]') ? select.value as WorkMapId : w.mapId;
    const siteId = select.matches('[data-site]') ? (select.value || null) : null;
    const ok = await runCommit((p) => assignWorker(p, id, mapId, siteId, Date.now()), 'Assignment unavailable.');
    if (ok && siteId && SITE_BY_ID[siteId]?.mapId === 'town' && town === 'town') {
      scene.selectLot(WORK_LOTS.find((lot) => lot.id === siteId));
    }
  });

  scene.onLotSelected((lot) => scene.selectLot(lot));
  // Lanternhold gathering runs on the unified real-time/offline clock in `tickWorkers`;
  // the live town simulation is visual only so goods are never double-counted.
  scene.onTownGoods(async () => {});
  store.onChange(applySave);
  applySave();
  void tick();
  window.setInterval(() => void tick(), 2000);

  return (location) => {
    if (location !== town && dialog.open) dialog.close();
    town = location;
    button.hidden = town !== 'town' && town !== 'steppetown' && town !== 'frostveiltown' && town !== 'miningsite';
    updateBadge();
  };
}
