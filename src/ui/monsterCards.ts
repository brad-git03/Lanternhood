import type { ProgressionStore } from '../game/save';
import { ELEMENTS, ELEMENT_LABELS, ELEMENT_TABLE, type Element } from '../sim/elements';
import { elementLabelHtml } from './elementPill';
import { EQUIP_STAT_LABELS } from '../sim/equipment';
import {
  availableCardCount,
  cardCodexPercent,
  cardSalvage,
  claimAllMonsterMilestones,
  claimMonsterMilestone,
  computeAlbumCodexTotals,
  countClaimableMilestones,
  dismantleMonsterCard,
  fuseMonsterCards,
  getCardHighestRank,
  getClaimableMilestones,
  getZoneMasteryProgress,
  isMonsterDiscovered,
  type CardCopy,
  type MonsterAlbumSave,
} from '../sim/monsterAlbum';
import {
  ALBUM_ZONES,
  ALBUM_ZONE_BY_ID,
  BOSS_RAID_CARD_DROP_CHANCE,
  CARD_DROP_CHANCE,
  CARD_FUSION_COST,
  CARD_RANKS,
  MONSTER_CARDS,
  getKillMilestones,
  getMonsterCard,
  getZoneCards,
  type AlbumZoneId,
  type CardRank,
  type CodexStat,
  type MonsterCardDef,
  type MonsterCardId,
} from '../sim/monsterCards';
import { MONSTERS } from '../sim/monsters';
import { CODEX_LEVELS, CODEX_MAX_LEVEL, getCodexLevelInfo, getCodexPartyBonuses } from '../sim/monsterCodex';
import type { Applied, Progression, Rejection } from '../sim/progression';
import './monsterCards.css';

const illustrations = import.meta.glob<string>('../../assets/cards/*.{webp,png}', {
  eager: true,
  import: 'default',
  query: '?url',
});
const idleSheets = import.meta.glob<string>('../../assets/monsters/*/*-idle-4dir.png', {
  eager: true,
  import: 'default',
  query: '?url',
});

export interface AlbumNotificationBatch {
  newlyDiscovered: MonsterCardId[];
  newlyReachedMilestones: Array<{ monsterId: MonsterCardId; kills: number }>;
  cards: Array<{ id: MonsterCardId; isNew: boolean }>;
}

function formatPct(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function formatCodexStat(stat: CodexStat, percent: number): string {
  const val = formatPct(percent);
  if (stat === 'recoveryMs') return `−${val}% Recovery`;
  const unit = stat === 'attackSpeedPct' || stat === 'castSpeedPct' ? ' pp' : '%';
  return `+${val}${unit} ${EQUIP_STAT_LABELS[stat].name}`;
}

function formatDropRate(rate: number): string {
  const pct = rate * 100;
  if (pct >= 1) return `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`;
  if (pct >= 0.1) return `${pct.toFixed(2)}%`;
  return `${pct.toFixed(3)}%`;
}

function monsterSpriteUrl(monsterId: MonsterCardId): string | undefined {
  const folder = monsterId === 'skeleton' ? 'crypt-skeleton' : monsterId;
  const stem = folder === 'two-headed-serpent' ? 'serpent' : folder;
  return idleSheets[`../../assets/monsters/${folder}/${stem}-idle-4dir.png`];
}

function cardIllustrationUrl(monsterId: MonsterCardId): string | undefined {
  return illustrations[`../../assets/cards/${monsterId}.webp`]
    ?? illustrations[`../../assets/cards/${monsterId}.png`];
}

function renderSpriteCanvas(card: MonsterCardDef): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const anim = MONSTERS[card.monsterId].anim;
  const { width, height } = anim.frameSize;
  canvas.width = width;
  canvas.height = height;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', card.name);
  const url = monsterSpriteUrl(card.monsterId);
  if (url) {
    const sprite = new Image();
    sprite.onload = () => canvas.getContext('2d')?.drawImage(sprite, 0, 0, width, height, 0, 0, width, height);
    sprite.src = url;
  }
  return canvas;
}

type CardVisualTier = 'undiscovered' | 'discovered' | 'collected';

function getVisualTier(album: MonsterAlbumSave, id: MonsterCardId): CardVisualTier {
  if (album.unlocked.includes(id)) return 'collected';
  if (isMonsterDiscovered(album, id)) return 'discovered';
  return 'undiscovered';
}

function renderCardVisual(card: MonsterCardDef, tier: CardVisualTier): HTMLElement {
  const url = cardIllustrationUrl(card.monsterId);
  if (tier === 'collected' && url) {
    const wrap = document.createElement('div');
    wrap.className = `ma-card-visual is-collected is-rarity-${card.rarity}`;
    const img = new Image();
    img.className = 'monster-card-art';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = card.name;
    img.src = url;
    wrap.append(img);
    return wrap;
  }

  const frame = document.createElement('div');
  frame.className = [
    'ma-card-visual',
    'ma-card-frame',
    `is-${tier}`,
    `is-zone-${card.zone}`,
    `is-rarity-${card.rarity}`,
    card.isBoss ? 'is-boss' : '',
  ].filter(Boolean).join(' ');

  const backdrop = document.createElement('div');
  backdrop.className = 'ma-card-frame-bg';
  backdrop.setAttribute('aria-hidden', 'true');

  const spriteWrap = document.createElement('div');
  spriteWrap.className = 'ma-card-frame-sprite';
  spriteWrap.append(renderSpriteCanvas(card));

  const filigree = document.createElement('div');
  filigree.className = 'ma-card-frame-filigree';
  filigree.setAttribute('aria-hidden', 'true');

  frame.append(backdrop, spriteWrap, filigree);
  if (tier === 'undiscovered') {
    const mark = document.createElement('span');
    mark.className = 'ma-unknown-mark';
    mark.textContent = '?';
    mark.setAttribute('aria-hidden', 'true');
    frame.append(mark);
  }
  return frame;
}

function starString(rank: CardRank | 0): string {
  if (!rank) return '';
  return '★'.repeat(rank) + '☆'.repeat(3 - rank);
}

function getElementMatchups(targetEl: Element): { weak: Array<{ el: Element; pct: number }>; resist: Array<{ el: Element; pct: number }> } {
  const row = ELEMENT_TABLE[targetEl];
  const weak: Array<{ el: Element; pct: number }> = [];
  const resist: Array<{ el: Element; pct: number }> = [];
  for (const atk of ELEMENTS) {
    const pct = row[atk];
    if (pct > 100) weak.push({ el: atk, pct });
    else if (pct < 100) resist.push({ el: atk, pct });
  }
  weak.sort((a, b) => b.pct - a.pct);
  resist.sort((a, b) => a.pct - b.pct);
  return { weak, resist };
}

function attachCardTilt(el: HTMLElement): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const reset = () => {
    el.style.setProperty('--tilt-x', '0deg');
    el.style.setProperty('--tilt-y', '0deg');
    el.style.setProperty('--glare-x', '50%');
    el.style.setProperty('--glare-y', '50%');
  };
  el.addEventListener('pointermove', (e) => {
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * 14;
    const ry = (px - 0.5) * 16;
    el.style.setProperty('--tilt-x', `${rx.toFixed(2)}deg`);
    el.style.setProperty('--tilt-y', `${ry.toFixed(2)}deg`);
    el.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`);
  });
  el.addEventListener('pointerleave', reset);
  el.addEventListener('pointercancel', reset);
}

export function mountCardReveal(root: HTMLElement): (id: MonsterCardId) => void {
  const dialog = document.createElement('dialog');
  dialog.className = 'monster-card-reveal';
  dialog.setAttribute('aria-labelledby', 'monster-reveal-title');
  dialog.innerHTML = `
    <div class="monster-reveal-content">
      <div class="monster-reveal-gallery">
        <div class="monster-reveal-rays" aria-hidden="true"></div>
        <div class="monster-reveal-art"></div>
      </div>
      <p class="monster-reveal-eyebrow">NEW MONSTER CARD</p>
      <h2 id="monster-reveal-title"></h2>
      <p class="monster-card-badge"></p>
      <p class="monster-reveal-codex"></p>
      <p class="monster-reveal-lore"></p>
      <button type="button" autofocus>Collect Card</button>
    </div>`;
  root.append(dialog);
  const queue: MonsterCardId[] = [];
  function showNext(): void {
    if (dialog.open) return;
    const id = queue.shift();
    const card = id && getMonsterCard(id);
    if (!card) return;
    dialog.querySelector('.monster-reveal-art')!.replaceChildren(renderCardVisual(card, 'collected'));
    dialog.querySelector('h2')!.textContent = card.name;
    dialog.querySelector('.monster-card-badge')!.textContent = `${ALBUM_ZONE_BY_ID[card.zone].name} · ${card.rarity} · 1★`;
    dialog.querySelector('.monster-reveal-codex')!.textContent = `Permanent Codex Bonus: ${formatCodexStat(card.codex.stat, cardCodexPercent(card.monsterId, 1))}`;
    dialog.querySelector('.monster-reveal-lore')!.textContent = card.lore;
    dialog.showModal();
  }
  dialog.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', showNext);
  return (id) => { queue.push(id); showNext(); };
}

export function mountAlbumNotifications(root: HTMLElement): (batch: AlbumNotificationBatch) => void {
  const revealCard = mountCardReveal(root);
  const stack = document.createElement('div');
  stack.className = 'ma-toast-stack';
  stack.setAttribute('aria-live', 'polite');
  root.append(stack);

  function pushToast(kind: 'discovery' | 'milestone' | 'duplicate', title: string, detail: string): void {
    const toast = document.createElement('div');
    toast.className = `ma-toast is-${kind}`;
    const label = document.createElement('strong');
    label.textContent = title;
    const sub = document.createElement('span');
    sub.textContent = detail;
    toast.append(label, sub);
    stack.append(toast);
    // Keep at most 4 stacked toasts visible at once.
    while (stack.children.length > 4) stack.firstElementChild?.remove();
    window.setTimeout(() => {
      toast.classList.add('is-leaving');
      window.setTimeout(() => toast.remove(), 280);
    }, 4200);
  }

  return (batch) => {
    for (const id of batch.newlyDiscovered) {
      const card = getMonsterCard(id);
      if (card) pushToast('discovery', 'Bestiary Discovered', `${card.name} added to Monster Album.`);
    }
    for (const m of batch.newlyReachedMilestones) {
      const card = getMonsterCard(m.monsterId);
      if (card) pushToast('milestone', 'Kill Milestone Ready!', `${card.name} · ${m.kills} kills — Claim in Album.`);
    }
    for (const c of batch.cards) {
      const card = getMonsterCard(c.id);
      if (!card) continue;
      if (c.isNew) revealCard(c.id);
      else pushToast('duplicate', 'Card Obtained', `${card.name} (1★) — spare copy added for Fusion.`);
    }
  };
}

function btn(label: string, onClick: () => void, opts?: { disabled?: boolean; className?: string }): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = label;
  if (opts?.disabled) el.disabled = true;
  if (opts?.className) el.className = opts.className;
  el.onclick = onClick;
  return el;
}

type ZoneFilter = 'all' | AlbumZoneId;
type QuickFilter = 'all' | 'collected' | 'discovered' | 'claimable' | 'bosses';

export function mountMonsterAlbum(root: HTMLElement, store: ProgressionStore, opener: HTMLButtonElement): void {
  const dialog = document.createElement('dialog');
  dialog.id = 'monster-album';
  dialog.className = 'monster-album';
  dialog.setAttribute('aria-labelledby', 'monster-album-title');
  dialog.innerHTML = `
    <header class="ma-header">
      <div class="ma-title-group">
        <h2 id="monster-album-title">Monster Album</h2>
        <p class="ma-subtitle">Bestiary, Album Level &amp; Card Collection</p>
      </div>
      <div class="ma-header-actions">
        <button type="button" class="ma-bonuses-toggle" aria-expanded="false">Total Bonuses</button>
        <button type="button" class="ma-claim-all-btn" hidden>Claim All</button>
        <button type="button" class="ma-close-btn" autofocus>Close</button>
      </div>
    </header>
    <div class="ma-level-strip" aria-label="Monster Album Level"></div>
    <div class="ma-progress-bar-strip"></div>
    <section class="ma-bonuses-drawer" hidden aria-label="Active Codex and Zone Mastery bonuses"></section>
    <div class="ma-controls">
      <div class="ma-zone-tabs" role="tablist" aria-label="Zones"></div>
      <div class="ma-quick-filters" aria-label="Quick filters"></div>
    </div>
    <div class="ma-binder-scroll"></div>
    <p class="monster-album-status" role="status"></p>
    <div class="ma-detail-overlay" hidden>
      <div class="ma-detail-sheet" role="dialog" aria-modal="true" aria-labelledby="ma-detail-name"></div>
    </div>`;
  root.append(dialog);

  const levelStrip = dialog.querySelector<HTMLElement>('.ma-level-strip')!;
  const progressStrip = dialog.querySelector<HTMLElement>('.ma-progress-bar-strip')!;
  const bonusesToggle = dialog.querySelector<HTMLButtonElement>('.ma-bonuses-toggle')!;
  const bonusesDrawer = dialog.querySelector<HTMLElement>('.ma-bonuses-drawer')!;
  const claimAllBtn = dialog.querySelector<HTMLButtonElement>('.ma-claim-all-btn')!;
  const closeBtn = dialog.querySelector<HTMLButtonElement>('.ma-close-btn')!;
  const zoneTabsEl = dialog.querySelector<HTMLElement>('.ma-zone-tabs')!;
  const quickFiltersEl = dialog.querySelector<HTMLElement>('.ma-quick-filters')!;
  const binderEl = dialog.querySelector<HTMLElement>('.ma-binder-scroll')!;
  const statusEl = dialog.querySelector<HTMLElement>('.monster-album-status')!;
  const detailOverlay = dialog.querySelector<HTMLElement>('.ma-detail-overlay')!;
  const detailSheet = dialog.querySelector<HTMLElement>('.ma-detail-sheet')!;

  // Notification badge dot on the floating dock Monster Album button
  const openerBadge = document.createElement('span');
  openerBadge.className = 'ma-opener-badge';
  openerBadge.hidden = true;
  opener.append(openerBadge);

  let zoneFilter: ZoneFilter = 'all';
  let quickFilter: QuickFilter = 'all';
  let showBonuses = false;
  let inspectedId: MonsterCardId | null = null;
  let selectedRank: CardRank = 1;
  let confirmDismantleKey = '';
  let saving = false;
  let snapshot = '';

  function updateOpenerBadge(album: MonsterAlbumSave): void {
    const claimable = countClaimableMilestones(album);
    openerBadge.hidden = claimable === 0;
    openerBadge.textContent = claimable > 9 ? '9+' : String(claimable);
    opener.classList.toggle('has-album-badge', claimable > 0);
  }

  async function commit(op: (p: Progression) => Applied | Rejection, okText = 'Saved.'): Promise<void> {
    if (saving) return;
    saving = true;
    try {
      const result = await store.commit(op);
      statusEl.textContent = result.ok ? okText : result.reason;
      confirmDismantleKey = '';
    } catch {
      statusEl.textContent = 'Save failed. Try again.';
    } finally {
      saving = false;
    }
  }

  closeBtn.onclick = () => dialog.close();
  bonusesToggle.onclick = () => {
    showBonuses = !showBonuses;
    bonusesToggle.setAttribute('aria-expanded', String(showBonuses));
    bonusesDrawer.hidden = !showBonuses;
  };
  claimAllBtn.onclick = () => void commit((p) => claimAllMonsterMilestones(p), 'All milestones claimed!');

  detailOverlay.addEventListener('click', (e) => {
    if (e.target === detailOverlay) {
      inspectedId = null;
      confirmDismantleKey = '';
      renderDetail();
    }
  });

  dialog.addEventListener('keydown', (e) => {
    if (!inspectedId) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      inspectedId = null;
      confirmDismantleKey = '';
      renderDetail();
    } else if (e.key === 'ArrowLeft') {
      stepInspected(-1);
    } else if (e.key === 'ArrowRight') {
      stepInspected(1);
    }
  });

  function visibleCardsForFilter(album: MonsterAlbumSave): MonsterCardDef[] {
    return MONSTER_CARDS.filter((card) => {
      if (zoneFilter !== 'all' && card.zone !== zoneFilter) return false;
      const tier = getVisualTier(album, card.monsterId);
      if (quickFilter === 'collected') return tier === 'collected';
      if (quickFilter === 'discovered') return tier !== 'undiscovered';
      if (quickFilter === 'claimable') return getClaimableMilestones(album, card.monsterId).length > 0;
      if (quickFilter === 'bosses') return card.isBoss;
      return true;
    });
  }

  function stepInspected(delta: -1 | 1): void {
    if (!inspectedId) return;
    const list = visibleCardsForFilter(store.state.monsterAlbum);
    const idx = list.findIndex((c) => c.monsterId === inspectedId);
    if (idx === -1 || list.length <= 1) return;
    const next = list[(idx + delta + list.length) % list.length];
    inspectedId = next.monsterId;
    selectedRank = 1;
    confirmDismantleKey = '';
    renderDetail();
    detailSheet.scrollTop = 0;
  }

  function renderBonuses(p: Progression): void {
    const album = p.monsterAlbum;
    bonusesDrawer.hidden = !showBonuses;
    bonusesToggle.setAttribute('aria-expanded', String(showBonuses));
    const totals = computeAlbumCodexTotals(album);
    const partyBonus = getCodexPartyBonuses(p.monsterCodex);
    const chips: HTMLSpanElement[] = [];
    const flatEntries: Array<[string, number]> = [
      ['HP', partyBonus.maxHp],
      ['ATK', partyBonus.damage],
      ['MATK', partyBonus.magicAttack],
      ['DEF', partyBonus.def],
      ['MDEF', partyBonus.mdef],
      ['CRIT%', partyBonus.critChancePct],
    ];
    for (const [label, val] of flatEntries) {
      if (!val) continue;
      const chip = document.createElement('span');
      chip.className = 'ma-bonus-chip is-level';
      chip.textContent = label === 'CRIT%' ? `+${val}% CRIT` : `+${val} ${label}`;
      chips.push(chip);
    }
    for (const [stat, pct] of totals.entries()) {
      const chip = document.createElement('span');
      chip.className = 'ma-bonus-chip';
      chip.textContent = formatCodexStat(stat, pct);
      chips.push(chip);
    }
    const completedZones = ALBUM_ZONES.filter((z) => getZoneMasteryProgress(album, z.id).complete).length;
    const lvInfo = getCodexLevelInfo(p.monsterCodex?.xp ?? 0);
    const header = document.createElement('div');
    header.className = 'ma-bonuses-head';
    header.textContent = `Active Account-Wide Bonuses (Album Lv. ${lvInfo.level} · ${album.unlocked.length}/${MONSTER_CARDS.length} Cards · ${completedZones}/${ALBUM_ZONES.length} Zone Sets)`;
    const list = document.createElement('div');
    list.className = 'ma-bonuses-chips';
    if (chips.length) list.append(...chips);
    else {
      const empty = document.createElement('span');
      empty.className = 'ma-muted';
      empty.textContent = 'Claim Kill Milestones to raise your Album Level and collect Monster Cards for permanent Codex & Zone Mastery bonuses.';
      list.append(empty);
    }
    bonusesDrawer.replaceChildren(header, list);
  }

  function renderDetail(): void {
    if (!inspectedId) {
      detailOverlay.hidden = true;
      detailSheet.replaceChildren();
      return;
    }
    const p = store.state;
    const album = p.monsterAlbum;
    const card = getMonsterCard(inspectedId)!;
    const tier = getVisualTier(album, card.monsterId);
    const highestRank = getCardHighestRank(album, card.monsterId);
    const kills = album.kills[card.monsterId] ?? 0;
    const monsterDef = MONSTERS[card.monsterId];
    const zoneDef = ALBUM_ZONE_BY_ID[card.zone];
    const list = visibleCardsForFilter(album);
    const navDisabled = list.length <= 1;

    detailOverlay.hidden = false;
    detailSheet.replaceChildren();

    // Top bar
    const top = document.createElement('div');
    top.className = 'ma-detail-topbar';
    const navGroup = document.createElement('div');
    navGroup.className = 'ma-detail-nav';
    navGroup.append(
      btn('← Prev', () => stepInspected(-1), { disabled: navDisabled, className: 'ma-detail-nav-btn' }),
      btn('Next →', () => stepInspected(1), { disabled: navDisabled, className: 'ma-detail-nav-btn' }),
    );
    const backBtn = btn('✕ Close', () => {
      inspectedId = null;
      confirmDismantleKey = '';
      renderDetail();
    }, { className: 'ma-detail-close-btn' });
    top.append(navGroup, backBtn);

    const body = document.createElement('div');
    body.className = 'ma-detail-body';

    // Left column: 3D tilt card showcase + badges + lore
    const left = document.createElement('div');
    left.className = 'ma-detail-left';
    const showcase = document.createElement('div');
    showcase.className = `ma-card-showcase is-${tier} is-rarity-${card.rarity}`;
    const visual = renderCardVisual(card, tier);
    const glare = document.createElement('div');
    glare.className = 'ma-card-glare';
    glare.setAttribute('aria-hidden', 'true');
    showcase.append(visual, glare);
    if (tier !== 'undiscovered') attachCardTilt(showcase);

    const heading = document.createElement('h3');
    heading.id = 'ma-detail-name';
    heading.textContent = tier === 'undiscovered' ? '???' : card.name;

    const badges = document.createElement('div');
    badges.className = 'ma-detail-badges';
    const zoneBadge = document.createElement('span');
    zoneBadge.className = 'ma-pill';
    zoneBadge.textContent = zoneDef.name;
    const rarityBadge = document.createElement('span');
    rarityBadge.className = `ma-pill is-rarity-${card.rarity}`;
    rarityBadge.textContent = card.isBoss ? `${card.rarity} · Boss` : card.rarity;
    badges.append(zoneBadge, rarityBadge);
    if (tier === 'collected') {
      const rankBadge = document.createElement('span');
      rankBadge.className = 'ma-pill is-stars';
      rankBadge.textContent = starString(highestRank);
      badges.append(rankBadge);
    }

    const lore = document.createElement('p');
    lore.className = 'ma-detail-lore';
    lore.textContent = tier === 'undiscovered'
      ? `An uncharted creature lurking in ${zoneDef.name}. Defeat it in combat to record its Bestiary entry.`
      : card.lore;

    left.append(showcase, heading, badges, lore);

    // Right column: Bestiary intel, milestones, Codex scaling, and Fusion/Dismantle
    const right = document.createElement('div');
    right.className = 'ma-detail-right';

    if (tier === 'undiscovered') {
      const mystery = document.createElement('div');
      mystery.className = 'ma-section ma-mystery-box';
      mystery.innerHTML = `
        <h4>Undiscovered Monster</h4>
        <p>Defeat this monster in <strong>${zoneDef.name}</strong> to unlock its Element, Combat Stats, Drop Table, and Kill Milestones.</p>
        <p class="ma-muted">Obtain its Monster Card to unlock its full illustration and permanent Codex bonus.</p>`;
      right.append(mystery);
    } else {
      // 1. Element & Matchups + Base Stats
      const intelSection = document.createElement('section');
      intelSection.className = 'ma-section';
      const el: Element = monsterDef.base.element ?? 'neutral';
      const matchups = getElementMatchups(el);
      const weakText = matchups.weak.length
        ? matchups.weak.map((m) => elementLabelHtml(m.el, `${ELEMENT_LABELS[m.el]} ${m.pct}%`)).join(', ')
        : 'None';
      const resistText = matchups.resist.length
        ? matchups.resist.map((m) => elementLabelHtml(m.el, `${ELEMENT_LABELS[m.el]} ${m.pct === 0 ? 'Immune' : `${m.pct}%`}`)).join(', ')
        : 'None';
      const st = monsterDef.base;
      intelSection.innerHTML = `
        <h4>Bestiary Intel</h4>
        <div class="ma-element-row">
          <span class="ma-element-pill is-el-${el}">${elementLabelHtml(el)}</span>
          <span class="ma-matchup-weak">▲ Weak: ${weakText}</span>
          <span class="ma-matchup-resist">▼ Resists: ${resistText}</span>
        </div>
        <div class="ma-stat-grid">
          <div class="ma-stat-cell"><span>HP</span><strong>${st.maxHp}</strong></div>
          <div class="ma-stat-cell"><span>DMG</span><strong>${st.damage}</strong></div>
          <div class="ma-stat-cell"><span>Base EXP</span><strong>${monsterDef.exp}</strong></div>
          <div class="ma-stat-cell"><span>Range</span><strong>${st.range.toFixed(2)}</strong></div>
          <div class="ma-stat-cell"><span>Move</span><strong>${st.moveSpeed.toFixed(1)}</strong></div>
          <div class="ma-stat-cell"><span>Recovery</span><strong>${st.recoveryMs} ms</strong></div>
          <div class="ma-stat-cell"><span>Defeated</span><strong>${kills}</strong></div>
        </div>`;
      right.append(intelSection);

      // 2. Drop Table
      const dropSection = document.createElement('section');
      dropSection.className = 'ma-section';
      const dropTitle = document.createElement('h4');
      dropTitle.textContent = 'Drop Table';
      const dropList = document.createElement('ul');
      dropList.className = 'ma-drop-list';

      const cardRate = card.zone === 'crypt' && card.isBoss
        ? BOSS_RAID_CARD_DROP_CHANCE
        : CARD_DROP_CHANCE[card.rarity];
      const cardRow = document.createElement('li');
      cardRow.className = `ma-drop-item is-card is-rarity-${card.rarity}`;
      cardRow.innerHTML = `<span class="ma-drop-name">★ ${card.name} Card</span><span class="ma-drop-rate">${formatDropRate(cardRate)}</span>`;
      dropList.append(cardRow);

      for (const drop of monsterDef.drops) {
        const li = document.createElement('li');
        li.className = `ma-drop-item is-drop-${drop.rarity}`;
        const qty = drop.minQty === drop.maxQty ? '' : ` (${drop.minQty}–${drop.maxQty})`;
        li.innerHTML = `<span class="ma-drop-name">${drop.name}${qty}</span><span class="ma-drop-rate">${formatDropRate(drop.dropRate)}</span>`;
        dropList.append(li);
      }
      dropSection.append(dropTitle, dropList);
      right.append(dropSection);

      // 3. Kill Milestones
      const msSection = document.createElement('section');
      msSection.className = 'ma-section';
      const msTitle = document.createElement('h4');
      msTitle.textContent = `Kill Milestones (${kills} defeated)`;
      const msGrid = document.createElement('div');
      msGrid.className = 'ma-milestone-grid';
      const claimed = album.claimedMilestones[card.monsterId] ?? [];
      for (const m of getKillMilestones(card)) {
        const isClaimed = claimed.includes(m.kills);
        const isReady = !isClaimed && kills >= m.kills;
        const pct = Math.min(100, Math.round((kills / m.kills) * 100));
        const item = document.createElement('div');
        item.className = `ma-milestone-card ${isClaimed ? 'is-claimed' : isReady ? 'is-ready' : ''}`;
        const rewardParts = [`+${m.codexXp} Album EXP`, `${m.graveMarks} Marks`];
        if (m.cyanCrystal) rewardParts.push(`${m.cyanCrystal} Cyan`);
        if (m.purpleCrystal) rewardParts.push(`${m.purpleCrystal} Purple`);
        item.innerHTML = `
          <div class="ma-ms-top"><strong>${m.kills} Kills</strong><span>${Math.min(kills, m.kills)}/${m.kills}</span></div>
          <div class="ma-ms-bar"><div style="width:${pct}%"></div></div>
          <div class="ma-ms-reward">${rewardParts.join(' · ')}</div>`;
        if (isClaimed) {
          const done = document.createElement('span');
          done.className = 'ma-ms-done';
          done.textContent = 'Claimed ✓';
          item.append(done);
        } else {
          const claimBtn = btn(isReady ? 'Claim' : 'Locked', () => {
            void commit((state) => claimMonsterMilestone(state, card.monsterId, m.kills), 'Milestone claimed!');
          }, { disabled: !isReady, className: isReady ? 'ma-btn-gold' : '' });
          claimBtn.dataset.albumClaim = `${card.monsterId}:${m.kills}`;
          item.append(claimBtn);
        }
        msGrid.append(item);
      }
      msSection.append(msTitle, msGrid);
      right.append(msSection);

      // 4. Codex Bonus (1★ -> 2★ -> 3★)
      const codexSection = document.createElement('section');
      codexSection.className = 'ma-section';
      const codexTitle = document.createElement('h4');
      codexTitle.textContent = tier === 'collected'
        ? `Permanent Codex Bonus (Active: ${highestRank}★)`
        : 'Permanent Codex Bonus (Locked — Obtain Card)';
      const codexTiers = document.createElement('div');
      codexTiers.className = 'ma-codex-tiers';
      for (const r of CARD_RANKS) {
        const pill = document.createElement('div');
        const activeTier = highestRank >= r;
        const isCurrent = highestRank === r;
        pill.className = `ma-codex-tier ${isCurrent ? 'is-current' : activeTier ? 'is-passed' : ''}`;
        pill.innerHTML = `<span>${r}★</span><strong>${formatCodexStat(card.codex.stat, cardCodexPercent(card.monsterId, r))}</strong>`;
        codexTiers.append(pill);
      }
      codexSection.append(codexTitle, codexTiers);
      right.append(codexSection);

      // 5. Card Fusion & Dismantle (when collected)
      if (tier === 'collected') {
        const manageSection = document.createElement('section');
        manageSection.className = 'ma-section';
        const manageTitle = document.createElement('h4');
        manageTitle.textContent = 'Card Copies · Fusion & Dismantle';
        const rankTabs = document.createElement('div');
        rankTabs.className = 'ma-rank-tabs';
        for (const r of CARD_RANKS) {
          const free = availableCardCount(album, { monsterId: card.monsterId, rank: r });
          const owned = album.counts[card.monsterId]?.[r] ?? 0;
          const tab = btn(`${r}★ · ${free}/${owned} free`, () => {
            selectedRank = r;
            confirmDismantleKey = '';
            renderDetail();
          }, { className: selectedRank === r ? 'is-active' : '' });
          tab.setAttribute('aria-pressed', String(selectedRank === r));
          rankTabs.append(tab);
        }

        const copy: CardCopy = { monsterId: card.monsterId, rank: selectedRank };
        const free = availableCardCount(album, copy);
        const salvage = cardSalvage(copy);
        const actions = document.createElement('div');
        actions.className = 'ma-manage-actions';

        if (selectedRank < 3) {
          actions.append(btn(
            `Fuse ${CARD_FUSION_COST} → ${selectedRank + 1}★`,
            () => void commit((state) => fuseMonsterCards(state, copy), `Fused ${card.name} ${selectedRank + 1}★!`),
            { disabled: free < CARD_FUSION_COST, className: free >= CARD_FUSION_COST ? 'ma-btn-gold' : '' },
          ));
        }

        const salvageLabel = `Dismantle → ${salvage.cyanCrystal} Cyan${salvage.purpleCrystal ? ` + ${salvage.purpleCrystal} Purple` : ''}`;
        const key = `${card.monsterId}:${selectedRank}`;
        const needsWarn = highestRank < 3;
        const armed = confirmDismantleKey === key;
        const dismantleBtn = btn(
          armed ? 'Confirm Dismantle (Not 3★ yet!)' : salvageLabel,
          () => {
            if (needsWarn && !armed) {
              confirmDismantleKey = key;
              renderDetail();
              return;
            }
            void commit((state) => dismantleMonsterCard(state, copy), 'Card dismantled.');
          },
          { disabled: free < 1, className: armed ? 'ma-btn-danger' : '' },
        );
        actions.append(dismantleBtn);

        const note = document.createElement('p');
        note.className = 'ma-muted ma-manage-note';
        note.textContent = highestRank === 3
          ? '3★ Codex bonus is permanently locked in. Spare copies can be dismantled safely.'
          : 'Fusing 3 copies permanently upgrades your Codex bonus even if copies are dismantled later.';

        manageSection.append(manageTitle, rankTabs, actions, note);
        right.append(manageSection);
      }
    }

    body.append(left, right);
    detailSheet.append(top, body);
  }

  function render(): void {
    const p = store.state;
    const album = p.monsterAlbum;
    snapshot = JSON.stringify([album, p.monsterCodex?.xp ?? 0, p.materials, p.marks]);
    updateOpenerBadge(album);

    const lvInfo = getCodexLevelInfo(p.monsterCodex?.xp ?? 0);
    const nextLvDef = CODEX_LEVELS.find((d) => d.level === lvInfo.level + 1);
    levelStrip.innerHTML = `
      <div class="ma-level-top">
        <strong>Album Lv. ${lvInfo.level} / ${CODEX_MAX_LEVEL}</strong>
        <span>${lvInfo.isMax ? 'Max Level Reached' : `${lvInfo.expIntoLevel} / ${lvInfo.expNeededForNext} EXP${nextLvDef ? ` · Next: ${nextLvDef.label}` : ''}`}</span>
      </div>
      <div class="ma-level-bar"><div style="width:${lvInfo.progressPct}%"></div></div>`;

    const discoveredCount = MONSTER_CARDS.filter((c) => isMonsterDiscovered(album, c.monsterId)).length;
    const collectedCount = album.unlocked.length;
    const claimableTotal = countClaimableMilestones(album);

    progressStrip.innerHTML = `
      <span class="ma-stat-pill"><strong>${discoveredCount}</strong> / ${MONSTER_CARDS.length} Discovered</span>
      <span class="ma-stat-pill is-gold"><strong>${collectedCount}</strong> / ${MONSTER_CARDS.length} Cards</span>
      <span class="ma-stat-pill"><strong>${p.materials.cyanCrystal}</strong> Cyan · <strong>${p.materials.purpleCrystal}</strong> Purple</span>`;

    claimAllBtn.hidden = claimableTotal === 0;
    claimAllBtn.textContent = `Claim All (${claimableTotal})`;

    renderBonuses(p);

    // Zone Tabs
    const tabItems: Array<{ id: ZoneFilter; label: string; count: string; hasClaimable: boolean }> = [
      {
        id: 'all',
        label: 'All Zones',
        count: `${collectedCount}/${MONSTER_CARDS.length}`,
        hasClaimable: claimableTotal > 0,
      },
      ...ALBUM_ZONES.map((z) => {
        const prog = getZoneMasteryProgress(album, z.id);
        const zoneClaimable = getZoneCards(z.id).some((c) => getClaimableMilestones(album, c.monsterId).length > 0);
        return {
          id: z.id as ZoneFilter,
          label: z.name.replace(' & Dungeons', '').replace(' Field', '').replace(' Fields', ''),
          count: `${prog.collected}/${prog.total}`,
          hasClaimable: zoneClaimable,
        };
      }),
    ];
    zoneTabsEl.replaceChildren(...tabItems.map((t) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.role = 'tab';
      el.className = `ma-zone-tab ${zoneFilter === t.id ? 'is-active' : ''}`;
      el.setAttribute('aria-selected', String(zoneFilter === t.id));
      el.innerHTML = `<span>${t.label}</span><small>${t.count}</small>${t.hasClaimable ? '<i class="ma-dot" aria-label="Claimable milestone"></i>' : ''}`;
      el.onclick = () => {
        zoneFilter = t.id;
        render();
      };
      return el;
    }));

    // Quick filters
    const filterDefs: Array<{ id: QuickFilter; label: string }> = [
      { id: 'all', label: 'All' },
      { id: 'collected', label: 'Collected' },
      { id: 'discovered', label: 'Discovered' },
      { id: 'claimable', label: `Claimable${claimableTotal ? ` (${claimableTotal})` : ''}` },
      { id: 'bosses', label: 'Bosses' },
    ];
    quickFiltersEl.replaceChildren(...filterDefs.map((f) => {
      const el = btn(f.label, () => {
        quickFilter = f.id;
        render();
      }, { className: `ma-filter-pill ${quickFilter === f.id ? 'is-active' : ''}` });
      el.setAttribute('aria-pressed', String(quickFilter === f.id));
      return el;
    }));

    // Binder Sections
    const zonesToShow = zoneFilter === 'all' ? ALBUM_ZONES : [ALBUM_ZONE_BY_ID[zoneFilter]];
    const sections: HTMLElement[] = [];

    for (const zone of zonesToShow) {
      const cards = getZoneCards(zone.id).filter((card) => {
        const tier = getVisualTier(album, card.monsterId);
        if (quickFilter === 'collected') return tier === 'collected';
        if (quickFilter === 'discovered') return tier !== 'undiscovered';
        if (quickFilter === 'claimable') return getClaimableMilestones(album, card.monsterId).length > 0;
        if (quickFilter === 'bosses') return card.isBoss;
        return true;
      });
      if (!cards.length && quickFilter !== 'all') continue;

      const prog = getZoneMasteryProgress(album, zone.id);
      const section = document.createElement('section');
      section.className = 'ma-zone-section';

      const banner = document.createElement('div');
      banner.className = `ma-zone-banner ${prog.complete ? 'is-complete' : ''}`;
      const masteryText = zone.masteryBonuses.map((b) => formatCodexStat(b.stat, b.percent)).join(' · ');
      const pct = Math.round((prog.collected / Math.max(1, prog.total)) * 100);
      banner.innerHTML = `
        <div class="ma-zone-banner-main">
          <h3>${zone.name}</h3>
          <span class="ma-zone-sub">${zone.subtitle}</span>
        </div>
        <div class="ma-zone-banner-meta">
          <span class="ma-zone-mastery-pill ${prog.complete ? 'is-active' : ''}">
            Set Bonus: ${masteryText} · ${prog.complete ? 'Active ✓' : `${prog.collected}/${prog.total}`}
          </span>
          <div class="ma-zone-bar"><div style="width:${pct}%"></div></div>
        </div>`;

      const grid = document.createElement('div');
      grid.className = 'ma-card-grid';

      for (const card of cards) {
        const tier = getVisualTier(album, card.monsterId);
        const highestRank = getCardHighestRank(album, card.monsterId);
        const kills = album.kills[card.monsterId] ?? 0;
        const claimable = getClaimableMilestones(album, card.monsterId).length;
        const totalCopies = CARD_RANKS.reduce((sum, r) => sum + (album.counts[card.monsterId]?.[r] ?? 0), 0);

        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = `ma-card-tile is-${tier} is-rarity-${card.rarity} ${card.isBoss ? 'is-boss' : ''}`;
        tile.onclick = () => {
          inspectedId = card.monsterId;
          selectedRank = 1;
          confirmDismantleKey = '';
          statusEl.textContent = '';
          renderDetail();
          detailSheet.scrollTop = 0;
        };

        const artBox = document.createElement('div');
        artBox.className = 'ma-tile-art';
        artBox.append(renderCardVisual(card, tier));

        if (claimable > 0) {
          const badge = document.createElement('span');
          badge.className = 'ma-tile-claim-badge';
          badge.textContent = '!';
          badge.title = `${claimable} kill milestone ready`;
          artBox.append(badge);
        }

        if (tier === 'collected' && totalCopies > 0) {
          const copies = document.createElement('span');
          copies.className = 'ma-tile-copies';
          copies.textContent = `×${totalCopies}`;
          artBox.append(copies);
        }

        const caption = document.createElement('div');
        caption.className = 'ma-tile-caption';
        const nameEl = document.createElement('strong');
        nameEl.textContent = tier === 'undiscovered' ? '???' : card.name;
        const metaEl = document.createElement('span');
        if (tier === 'collected') {
          metaEl.className = 'ma-tile-stars';
          metaEl.textContent = starString(highestRank);
        } else if (tier === 'discovered') {
          metaEl.className = 'ma-tile-kills';
          metaEl.textContent = `${kills} defeated`;
        } else {
          metaEl.className = 'ma-tile-locked';
          metaEl.textContent = 'Undiscovered';
        }
        caption.append(nameEl, metaEl);
        tile.append(artBox, caption);
        grid.append(tile);
      }

      section.append(banner, grid);
      sections.push(section);
    }

    if (!sections.length) {
      const empty = document.createElement('p');
      empty.className = 'ma-empty-state';
      empty.textContent = 'No monsters match this filter yet.';
      binderEl.replaceChildren(empty);
    } else {
      binderEl.replaceChildren(...sections);
    }

    if (inspectedId) renderDetail();
  }

  opener.onclick = () => {
    statusEl.textContent = '';
    inspectedId = null;
    confirmDismantleKey = '';
    render();
    dialog.showModal();
  };

  updateOpenerBadge(store.state.monsterAlbum);
  store.onChange((p) => {
    updateOpenerBadge(p.monsterAlbum);
    if (dialog.open && snapshot !== JSON.stringify([p.monsterAlbum, p.monsterCodex?.xp ?? 0, p.materials, p.marks])) {
      render();
    }
  });
}
