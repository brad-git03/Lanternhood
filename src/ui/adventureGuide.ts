// Adventure Guide (Beginner-Friendly In-Game Archive & Mini-Wiki)
// Visual Icon-Tile Archive Grid + Lantern Tome Showcase Pedestal matching My Troops.
// Desktop modal, Mobile Landscape fullscreen, Mobile Portrait drill-down, & cross-links.

import { getItemIconUrl, MENU_ICON_URLS, SKILL_ICONS } from '../game/assets';
import { LANTERN_NPC_ART } from '../game/lanternNpcArt';
import type { ProgressionStore } from '../game/save';
import {
  filterGuideEquipment,
  getAllElementMatchups,
  getGuideAttributes,
  getGuideClasses,
  getGuideEquipment,
  getGuideMaps,
  getGuideMonsters,
  getGuideNpcs,
  GUIDE_BASICS,
  GUIDE_TABS,
  type GuideBasicTopic,
  type GuideClassEntry,
  type GuideEquipmentEntry,
  type GuideMapEntry,
  type GuideMonsterEntry,
  type GuideNpcEntry,
  type GuideTabId,
} from '../sim/adventureGuide';
import { CHARACTERS, type CharacterId, type Role } from '../sim/characters';
import { blenderLoop, hasBlenderKit } from '../sim/class/blender';
import { DIRECTIONS } from '../sim/clips';
import { ELEMENT_LABELS } from '../sim/elements';
import {
  EQUIP_RARITIES,
  EQUIP_RARITY_LABELS,
  EQUIP_STAT_KEYS,
  EQUIP_STAT_LABELS,
  type EquipKind,
  type EquipRarity,
} from '../sim/equipment';
import { resolveFeatureVisibility } from '../sim/featureGates';
import { MONSTERS, type MonsterKind } from '../sim/monsters';
import { RECRUIT_KIT } from '../sim/troops';
import { isVerifiedAdmin } from './admin';
import { elementLabelHtml, elementPillHtml } from './elementPill';
import type { Location } from './overworld';
import './adventureGuide.css';

export interface AdventureGuideOptions {
  root: HTMLElement;
  store: ProgressionStore;
  opener: HTMLButtonElement;
  isWorldReady: () => boolean;
  onTravel: (loc: Location) => void;
  onOpenDungeons: (trigger: HTMLElement) => void;
}

export interface AdventureGuideHandle {
  dialog: HTMLDialogElement;
  open: (tab?: GuideTabId, itemId?: string) => void;
}

const TAB_ICONS: Record<GuideTabId, string> = {
  basics:
    '<svg class="guide-tab-ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5a4.5 4.5 0 0 0-2.5 8.2V12h5V9.7A4.5 4.5 0 0 0 8 1.5zM6 13h4v1.5H6z"/></svg>',
  npcs:
    '<svg class="guide-tab-ico" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="4.8" r="2.6"/><path d="M3 13.5c.5-3 2.4-4.5 5-4.5s4.5 1.5 5 4.5z"/></svg>',
  monsters:
    '<svg class="guide-tab-ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 5l2-3 2 2h2l2-2 2 3v5c0 2.5-2.2 4.2-5 4.2S3 12.5 3 10V5zm3 3a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm4 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/></svg>',
  equipment:
    '<svg class="guide-tab-ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5l5.5 2.2v4.6c0 3.1-2.3 5.3-5.5 6.3C4.8 13.6 2.5 11.4 2.5 8.3V3.7z"/></svg>',
  maps:
    '<svg class="guide-tab-ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 3.2L5.5 2l5 1.5 4-1.3v10.6l-4 1.2-5-1.5-4 1.3V3.2zm4 .6v8.4l5 1.4V5.2L5.5 3.8z"/></svg>',
  classes:
    '<svg class="guide-tab-ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5l1.8 4.4 4.7.5-3.5 3.1 1 4.7L8 11.7l-4 2.5 1-4.7-3.5-3.1 4.7-.5z"/></svg>',
};

/** Warm parchment & dark-wood open tome pedestal SVG matching The Last Lantern palette */
const OPEN_TOME_SVG = `
<svg class="guide-pedestal-book" viewBox="0 0 200 46" aria-hidden="true">
  <defs>
    <linearGradient id="tomeCover" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#6b4436"/>
      <stop offset="100%" stop-color="#3a231e"/>
    </linearGradient>
    <linearGradient id="tomePageL" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#d5b894"/>
      <stop offset="78%" stop-color="#f3dec0"/>
      <stop offset="100%" stop-color="#b8936a"/>
    </linearGradient>
    <linearGradient id="tomePageR" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#b8936a"/>
      <stop offset="22%" stop-color="#f3dec0"/>
      <stop offset="100%" stop-color="#d5b894"/>
    </linearGradient>
  </defs>
  <!-- Leather cover -->
  <path d="M8 31 L100 41 L192 31 L186 38 L100 45 L14 38 Z" fill="url(#tomeCover)" stroke="#241513" stroke-width="1.5"/>
  <!-- Stacked page edges -->
  <path d="M14 27 Q56 17 100 32 Q144 17 186 27 L186 32 Q144 23 100 38 Q56 23 14 32 Z" fill="#9f7f5d"/>
  <!-- Left open page -->
  <path d="M18 23 Q58 10 100 28 L100 35 Q58 19 16 28 Z" fill="url(#tomePageL)" stroke="#7b5c43" stroke-width="1"/>
  <!-- Right open page -->
  <path d="M182 23 Q142 10 100 28 L100 35 Q142 19 184 28 Z" fill="url(#tomePageR)" stroke="#7b5c43" stroke-width="1"/>
  <!-- Spine gold clasp glow -->
  <ellipse cx="100" cy="34" rx="8" ry="3.5" fill="#d5a676" stroke="#55372d" stroke-width="1"/>
</svg>
`;

// Sprite sheets reused from troopsPanel.ts & worldMap.ts
const renderedWalk = import.meta.glob<string>(
  '../../assets/characters/*/source/blender/out/*-preview-walk-4dir.png',
  { eager: true, import: 'default' },
);
const walkSheets = import.meta.glob<string>('../../assets/characters/*/modular/*-body-walk-4dir.png', {
  eager: true,
  query: '?url',
  import: 'default',
});
const flatWalkSheets = import.meta.glob<string>('../../assets/characters/*/*-body-walk-4dir.png', {
  eager: true,
  query: '?url',
  import: 'default',
});
const monsterIdleSheets = import.meta.glob<string>('../../assets/monsters/*/*-idle-4dir.png', {
  eager: true,
  import: 'default',
  query: '?url',
});
const spriteCache = new Map<string, HTMLImageElement>();
const cropBoundsCache = new Map<string, { x: number; y: number; w: number; h: number }>();
let scanCanvas: HTMLCanvasElement | null = null;

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function loadCachedImage(url: string, onReady: (img: HTMLImageElement) => void): void {
  let img = spriteCache.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    spriteCache.set(url, img);
  }
  if (img.complete && img.naturalWidth > 0) onReady(img);
  else img.addEventListener('load', () => onReady(img!), { once: true });
}

/** Measure & cache the tight non-transparent pixel bounding box of a single spritesheet frame. */
function getTightBounds(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  cacheKey: string,
): { x: number; y: number; w: number; h: number } {
  const cached = cropBoundsCache.get(cacheKey);
  if (cached) return cached;

  const fallback = { x: sx, y: sy, w: sw, h: sh };
  if (sw <= 0 || sh <= 0) return fallback;

  if (!scanCanvas) scanCanvas = document.createElement('canvas');
  scanCanvas.width = sw;
  scanCanvas.height = sh;
  const ctx = scanCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return fallback;

  ctx.clearRect(0, 0, sw, sh);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, sw, sh).data;
  } catch {
    cropBoundsCache.set(cacheKey, fallback);
    return fallback;
  }

  let minX = sw;
  let minY = sh;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < sh; y++) {
    const rowOff = y * sw * 4;
    for (let x = 0; x < sw; x++) {
      if (data[rowOff + x * 4 + 3] > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const bounds =
    maxX >= minX && maxY >= minY
      ? { x: sx + minX, y: sy + minY, w: maxX - minX + 1, h: maxY - minY + 1 }
      : fallback;
  cropBoundsCache.set(cacheKey, bounds);
  return bounds;
}

/** Draw a cropped spritesheet frame uniformly scaled to fill `targetSize` while keeping crisp pixels. */
function paintAutoFramed(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  cacheKey: string,
  targetSize: number,
): void {
  const bounds = getTightBounds(img, sx, sy, sw, sh, cacheKey);
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, targetSize, targetSize);

  const pad = Math.max(2, Math.round(targetSize * 0.06));
  const avail = targetSize - pad * 2;
  const scale = Math.min(avail / bounds.w, avail / bounds.h);
  const drawW = Math.max(1, Math.round(bounds.w * scale));
  const drawH = Math.max(1, Math.round(bounds.h * scale));
  const dx = Math.floor((targetSize - drawW) / 2);
  const dy = Math.floor((targetSize - drawH) / 2);

  ctx.drawImage(img, bounds.x, bounds.y, bounds.w, bounds.h, dx, dy, drawW, drawH);
}

function resolveClassSheet(id: string): { url: string; frames: number } | null {
  const base = RECRUIT_KIT[id] ?? id;
  const kit = base === 'warden' ? (id === 'warden' ? 'lantern-warden' : 'crimson-knight') : base;
  const previewUrl = renderedWalk[`../../assets/characters/${kit}/source/blender/out/${kit}-preview-walk-4dir.png`];
  const url =
    previewUrl ??
    walkSheets[`../../assets/characters/${kit}/modular/${kit}-body-walk-4dir.png`] ??
    flatWalkSheets[`../../assets/characters/${kit}/${kit}-body-walk-4dir.png`];
  if (!url) return null;
  const loop = hasBlenderKit(kit) ? blenderLoop(kit, 'walk') : null;
  const frames = loop ? loop.framesPerDirection : 8;
  return { url, frames };
}

function classSpriteHtml(id: string, isPedestal = false): string {
  return `<canvas data-class-sprite="${id}" data-pedestal="${isPedestal ? '1' : '0'}" aria-hidden="true"></canvas>`;
}

function paintClassCanvas(canvas: HTMLCanvasElement, id: string, isPedestal: boolean): void {
  const sheet = resolveClassSheet(id);
  if (!sheet) return;
  const row = DIRECTIONS.indexOf('sw');
  const targetSize = isPedestal ? 72 : 52;
  loadCachedImage(sheet.url, (img) => {
    const frameW = Math.floor(img.naturalWidth / sheet.frames);
    const frameH = Math.floor(img.naturalHeight / 4);
    paintAutoFramed(canvas, img, 0, row * frameH, frameW, frameH, `cls:${id}`, targetSize);
  });
}

function monsterIdleUrl(kind: MonsterKind): string | undefined {
  const folder =
    kind === 'skeleton'
      ? 'crypt-skeleton'
      : kind === 'bat'
        ? 'bat-familiar'
        : kind === 'tutorial-earthlime'
          ? 'earthlime'
          : kind === 'tutorial-earthliar'
            ? 'earthliar'
            : kind;
  const stem = folder === 'two-headed-serpent' ? 'serpent' : folder;
  return monsterIdleSheets[`../../assets/monsters/${folder}/${stem}-idle-4dir.png`];
}

function paintMonsterCanvas(canvas: HTMLCanvasElement, kind: MonsterKind, isPedestal: boolean): void {
  const def = MONSTERS[kind];
  if (!def) return;
  const { width, height } = def.anim.frameSize;
  const url = monsterIdleUrl(kind);
  if (!url) return;
  const targetSize = isPedestal ? 72 : 52;
  loadCachedImage(url, (img) => {
    paintAutoFramed(canvas, img, 0, 0, width, height, `mon:${kind}`, targetSize);
  });
}

function paintNpcCanvas(canvas: HTMLCanvasElement, artId: keyof typeof LANTERN_NPC_ART, isPedestal: boolean): void {
  const art = LANTERN_NPC_ART[artId];
  if (!art) return;
  const { width, height } = art.frameSize;
  const targetSize = isPedestal ? 72 : 52;
  loadCachedImage(art.idle, (img) => {
    paintAutoFramed(canvas, img, 0, 0, width, height, `npc:${artId}`, targetSize);
  });
}

function npcArtHtml(artKey: GuideNpcEntry['artKey'], size: 'sm' | 'lg'): string {
  const ped = size === 'lg' ? '1' : '0';
  if (artKey === 'apothecary') return `<canvas data-npc-art="lanternhold-apothecary" data-pedestal="${ped}" aria-hidden="true"></canvas>`;
  if (artKey === 'keeper') return `<canvas data-npc-art="lanternhold-lantern-keeper" data-pedestal="${ped}" aria-hidden="true"></canvas>`;
  if (artKey === 'blacksmith') return `<canvas data-npc-art="lanternhold-blacksmith" data-pedestal="${ped}" aria-hidden="true"></canvas>`;
  if (artKey === 'scout') return classSpriteHtml('warden', size === 'lg');
  if (artKey === 'enchant') return `<img src="${getItemIconUrl('verdant-rune-stone')}" alt="">`;
  if (artKey === 'alchemy') return `<img src="${getItemIconUrl('red-herb')}" alt="">`;
  if (artKey === 'shop') return `<img src="${MENU_ICON_URLS.shop}" alt="">`;
  if (artKey === 'summon') return `<img src="${MENU_ICON_URLS.summon}" alt="">`;
  return `<img src="${MENU_ICON_URLS.bag}" alt="">`;
}

function mapIconGlyph(kind: GuideMapEntry['kind']): string {
  if (kind === 'town') return '🏰';
  if (kind === 'dungeon') return '💀';
  if (kind === 'gathering') return '⛏️';
  return '🗺️';
}

function basicIconGlyph(kind: GuideBasicTopic['kind']): string {
  if (kind === 'overview') return '🧭';
  if (kind === 'roles') return '⚔️';
  if (kind === 'attributes') return '📊';
  if (kind === 'elements') return '🔥';
  return '🛠️';
}

const EQUIP_KIND_FALLBACK_GLYPH: Record<EquipKind, string> = {
  weapon: '⚔️',
  ammo: '🏹',
  helm: '🪖',
  armor: '🛡️',
  boots: '🥾',
  accessory: '💍',
};

function equipIconHtml(item: GuideEquipmentEntry): string {
  const url = getItemIconUrl(item.id);
  if (url) return `<img src="${url}" alt="${esc(item.name)}">`;
  return `<span aria-hidden="true">${EQUIP_KIND_FALLBACK_GLYPH[item.kind]}</span>`;
}

function dropIconHtml(itemId: string): string {
  const url = getItemIconUrl(itemId);
  if (url) return `<img class="guide-row-ico" src="${url}" alt="">`;
  return `<span class="guide-row-ico" style="display:grid;place-items:center;font-size:14px" aria-hidden="true">📦</span>`;
}

function equipStatLines(item: GuideEquipmentEntry): readonly { label: string; value: string }[] {
  const lines: { label: string; value: string }[] = [];
  for (const key of EQUIP_STAT_KEYS) {
    const val = item.def.stats[key];
    if (typeof val !== 'number' || val === 0) continue;
    const meta = EQUIP_STAT_LABELS[key];
    const sign = val > 0 ? '+' : '';
    const num = Number.isInteger(val) ? String(val) : val.toFixed(2).replace(/\.?0+$/, '');
    lines.push({ label: meta.name, value: `${sign}${num}${meta.suffix ?? ''}` });
  }
  return lines;
}

export function mountAdventureGuide({
  root,
  store,
  opener,
  isWorldReady,
  onTravel,
  onOpenDungeons,
}: AdventureGuideOptions): AdventureGuideHandle {
  const dialog = document.createElement('dialog');
  dialog.id = 'adventure-guide-modal';
  dialog.className = 'inventory-dialog troops-dialog guide-dialog';
  dialog.setAttribute('aria-labelledby', 'adventure-guide-title');

  dialog.innerHTML = `
    <div class="inventory-frame troops-frame">
      <header class="inventory-header">
        <span class="guide-header-icon" aria-hidden="true">📘</span>
        <h2 id="adventure-guide-title">Adventure Guide</h2>
        <span class="guide-header-sub">Lantern Archive</span>
        <button id="adventure-guide-close" class="inventory-close" type="button" aria-label="Close Adventure Guide">×</button>
      </header>
      <div class="guide-shell">
        <nav class="guide-tabs" role="tablist" aria-label="Adventure Guide sections">
          ${GUIDE_TABS.map(
            (t, idx) => `
            <button type="button" role="tab" class="guide-tab${idx === 0 ? ' active' : ''}"
              id="guide-tab-${t.id}" data-guide-tab="${t.id}"
              aria-selected="${idx === 0}" tabindex="${idx === 0 ? '0' : '-1'}">
              ${TAB_ICONS[t.id]}<span>${t.label}</span>
            </button>
          `,
          ).join('')}
        </nav>
        <div id="guide-body" class="guide-body">
          <aside class="guide-master" aria-label="Archive entries">
            <div id="guide-controls" class="guide-controls"></div>
            <div id="guide-list" class="guide-list" role="listbox" aria-label="Guide entries"></div>
          </aside>
          <section id="guide-detail" class="guide-detail" aria-live="polite"></section>
        </div>
      </div>
    </div>
  `;

  root.appendChild(dialog);

  const closeBtn = dialog.querySelector<HTMLButtonElement>('#adventure-guide-close')!;
  const tabButtons = Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-guide-tab]'));
  const bodyEl = dialog.querySelector<HTMLElement>('#guide-body')!;
  const controlsEl = dialog.querySelector<HTMLElement>('#guide-controls')!;
  const listEl = dialog.querySelector<HTMLElement>('#guide-list')!;
  const detailEl = dialog.querySelector<HTMLElement>('#guide-detail')!;

  const allNpcs = getGuideNpcs();
  const allMonsters = getGuideMonsters();
  const allEquipment = getGuideEquipment();
  const allMaps = getGuideMaps();
  const allClasses = getGuideClasses();
  const allAttributes = getGuideAttributes();
  const allElements = getAllElementMatchups();

  let activeTab: GuideTabId = 'equipment';
  let activeSubTab: 0 | 1 = 0;
  let sheetOpen = false;

  const selectedId: Record<GuideTabId, string> = {
    basics: GUIDE_BASICS[0].id,
    npcs: allNpcs[0]?.id ?? '',
    monsters: allMonsters[0]?.id ?? '',
    equipment: allEquipment.find((e) => Boolean(getItemIconUrl(e.id)))?.id ?? allEquipment[0]?.id ?? '',
    maps: allMaps[0]?.id ?? '',
    classes: allClasses[0]?.id ?? '',
  };

  let searchQuery = '';
  let npcFilter: 'all' | 'quest' | 'service' = 'all';
  let monsterFilter: 'all' | 'field' | 'crypt' | 'boss' = 'all';
  let equipClassFilter: CharacterId | 'all' = 'all';
  let equipKindFilter: EquipKind | 'all' = 'all';
  let equipRarityFilter: EquipRarity | 'all' = 'all';
  let mapFilter: 'all' | 'town' | 'wilds' | 'dungeon' | 'gathering' = 'all';
  let classRoleFilter: 'all' | Role = 'all';

  function hydrateCanvases(container: HTMLElement): void {
    container.querySelectorAll<HTMLCanvasElement>('canvas[data-class-sprite]').forEach((c) => {
      const id = c.dataset.classSprite;
      if (id) paintClassCanvas(c, id, c.dataset.pedestal === '1');
    });
    container.querySelectorAll<HTMLCanvasElement>('canvas[data-monster-kind]').forEach((c) => {
      const kind = c.dataset.monsterKind as MonsterKind | undefined;
      if (kind) paintMonsterCanvas(c, kind, c.dataset.pedestal === '1');
    });
    container.querySelectorAll<HTMLCanvasElement>('canvas[data-npc-art]').forEach((c) => {
      const artId = c.dataset.npcArt as keyof typeof LANTERN_NPC_ART | undefined;
      if (artId) paintNpcCanvas(c, artId, c.dataset.pedestal === '1');
    });
  }

  function setActiveTab(tab: GuideTabId, selectItemId?: string, openDetailMobile = false): void {
    activeTab = tab;
    activeSubTab = 0;
    sheetOpen = false;
    searchQuery = '';
    if (selectItemId) selectedId[tab] = selectItemId;

    for (const btn of tabButtons) {
      const isAct = btn.dataset.guideTab === tab;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
      btn.tabIndex = isAct ? 0 : -1;
    }
    bodyEl.classList.toggle('is-basics-mode', tab === 'basics');
    bodyEl.classList.toggle('is-detail-open', openDetailMobile);
    detailEl.classList.toggle('is-scrollable-basics', tab === 'basics');
    detailEl.scrollTop = 0;
    renderControls();
    renderListAndDetail();
  }

  function renderControls(): void {
    if (activeTab === 'basics') {
      controlsEl.innerHTML = `<span class="guide-list-count">Beginner Essentials · ${GUIDE_BASICS.length} topics</span>`;
      return;
    }

    if (activeTab === 'npcs') {
      controlsEl.innerHTML = `
        <div class="guide-filter-row">
          ${(['all', 'quest', 'service'] as const)
            .map(
              (f) => `<button type="button" class="guide-chip-btn${npcFilter === f ? ' active' : ''}" data-npc-filter="${f}">
                ${f === 'all' ? 'All' : f === 'quest' ? 'Quest NPCs' : 'Services'}
              </button>`,
            )
            .join('')}
        </div>
        <input id="guide-search-input" class="guide-search" type="search" placeholder="Search NPCs..." value="${esc(searchQuery)}">
        <span id="guide-list-count" class="guide-list-count"></span>
      `;
    } else if (activeTab === 'monsters') {
      controlsEl.innerHTML = `
        <div class="guide-filter-row">
          ${(['all', 'field', 'crypt', 'boss'] as const)
            .map(
              (f) => `<button type="button" class="guide-chip-btn${monsterFilter === f ? ' active' : ''}" data-monster-filter="${f}">
                ${f === 'all' ? 'All' : f === 'field' ? 'Fields' : f === 'crypt' ? 'Crypt' : 'Bosses'}
              </button>`,
            )
            .join('')}
        </div>
        <input id="guide-search-input" class="guide-search" type="search" placeholder="Search monsters..." value="${esc(searchQuery)}">
        <span id="guide-list-count" class="guide-list-count"></span>
      `;
    } else if (activeTab === 'equipment') {
      const slotOptions: readonly [EquipKind | 'all', string][] = [
        ['all', 'All Slots'],
        ['weapon', 'Weapon'],
        ['ammo', 'Ammo'],
        ['helm', 'Helm'],
        ['armor', 'Armor'],
        ['boots', 'Boots'],
        ['accessory', 'Accessory'],
      ];
      const classOptions = [
        `<option value="all"${equipClassFilter === 'all' ? ' selected' : ''}>All Classes</option>`,
        ...allClasses.map(
          (c) => `<option value="${c.id}"${equipClassFilter === c.id ? ' selected' : ''}>${esc(c.name)}</option>`,
        ),
      ].join('');
      const rarityOptions = [
        `<option value="all"${equipRarityFilter === 'all' ? ' selected' : ''}>All Rarities</option>`,
        ...EQUIP_RARITIES.map(
          (r) => `<option value="${r}"${equipRarityFilter === r ? ' selected' : ''}>${EQUIP_RARITY_LABELS[r]}</option>`,
        ),
      ].join('');
      controlsEl.innerHTML = `
        <select id="guide-equip-slot" class="guide-select" aria-label="Filter by slot">
          ${slotOptions.map(([v, l]) => `<option value="${v}"${equipKindFilter === v ? ' selected' : ''}>${l}</option>`).join('')}
        </select>
        <select id="guide-equip-class" class="guide-select" aria-label="Filter by class">${classOptions}</select>
        <select id="guide-equip-rarity" class="guide-select" aria-label="Filter by rarity">${rarityOptions}</select>
        <input id="guide-search-input" class="guide-search" type="search" placeholder="Search gear..." value="${esc(searchQuery)}">
        <span id="guide-list-count" class="guide-list-count"></span>
      `;
    } else if (activeTab === 'maps') {
      controlsEl.innerHTML = `
        <div class="guide-filter-row">
          ${(['all', 'town', 'wilds', 'dungeon', 'gathering'] as const)
            .map(
              (f) => `<button type="button" class="guide-chip-btn${mapFilter === f ? ' active' : ''}" data-map-filter="${f}">
                ${f === 'all' ? 'All' : f === 'town' ? 'Towns' : f === 'wilds' ? 'Fields' : f === 'dungeon' ? 'Crypt' : 'Sites'}
              </button>`,
            )
            .join('')}
        </div>
        <input id="guide-search-input" class="guide-search" type="search" placeholder="Search maps..." value="${esc(searchQuery)}">
        <span id="guide-list-count" class="guide-list-count"></span>
      `;
    } else if (activeTab === 'classes') {
      controlsEl.innerHTML = `
        <div class="guide-filter-row">
          ${(['all', 'melee', 'ranged', 'mage'] as const)
            .map(
              (r) => `<button type="button" class="guide-chip-btn${classRoleFilter === r ? ' active' : ''}" data-role-filter="${r}">
                ${r === 'all' ? 'All Roles' : r === 'melee' ? 'Melee' : r === 'ranged' ? 'Ranged' : 'Mage'}
              </button>`,
            )
            .join('')}
        </div>
        <input id="guide-search-input" class="guide-search" type="search" placeholder="Search classes..." value="${esc(searchQuery)}">
        <span id="guide-list-count" class="guide-list-count"></span>
      `;
    }

    const searchInput = controlsEl.querySelector<HTMLInputElement>('#guide-search-input');
    searchInput?.addEventListener('input', () => {
      searchQuery = searchInput.value;
      renderListAndDetail();
    });

    controlsEl.querySelectorAll<HTMLButtonElement>('[data-npc-filter]').forEach((b) =>
      b.addEventListener('click', () => {
        npcFilter = b.dataset.npcFilter as typeof npcFilter;
        renderControls();
        renderListAndDetail();
      }),
    );
    controlsEl.querySelectorAll<HTMLButtonElement>('[data-monster-filter]').forEach((b) =>
      b.addEventListener('click', () => {
        monsterFilter = b.dataset.monsterFilter as typeof monsterFilter;
        renderControls();
        renderListAndDetail();
      }),
    );
    controlsEl.querySelectorAll<HTMLButtonElement>('[data-map-filter]').forEach((b) =>
      b.addEventListener('click', () => {
        mapFilter = b.dataset.mapFilter as typeof mapFilter;
        renderControls();
        renderListAndDetail();
      }),
    );
    controlsEl.querySelectorAll<HTMLButtonElement>('[data-role-filter]').forEach((b) =>
      b.addEventListener('click', () => {
        classRoleFilter = b.dataset.roleFilter as typeof classRoleFilter;
        renderControls();
        renderListAndDetail();
      }),
    );

    controlsEl.querySelector<HTMLSelectElement>('#guide-equip-class')?.addEventListener('change', (e) => {
      equipClassFilter = (e.currentTarget as HTMLSelectElement).value as CharacterId | 'all';
      renderListAndDetail();
    });
    controlsEl.querySelector<HTMLSelectElement>('#guide-equip-slot')?.addEventListener('change', (e) => {
      equipKindFilter = (e.currentTarget as HTMLSelectElement).value as EquipKind | 'all';
      renderListAndDetail();
    });
    controlsEl.querySelector<HTMLSelectElement>('#guide-equip-rarity')?.addEventListener('change', (e) => {
      equipRarityFilter = (e.currentTarget as HTMLSelectElement).value as EquipRarity | 'all';
      renderListAndDetail();
    });
  }

  function renderGroupedTiles<T extends { id: string; name: string }>(
    groups: readonly { title: string; items: readonly T[] }[],
    selected: string,
    opts: {
      captions?: boolean;
      tileClass?: (item: T) => string;
      artHtml: (item: T) => string;
      badge?: (item: T) => string | undefined;
    },
  ): string {
    const nonEmpty = groups.filter((g) => g.items.length > 0);
    if (nonEmpty.length === 0) return `<div class="guide-empty">No matching entries found.</div>`;

    return nonEmpty
      .map(
        (g) => `
      <div class="guide-group">
        <div class="guide-group-divider">${esc(g.title)}</div>
        <div class="guide-tile-grid${opts.captions ? ' has-captions' : ''}">
          ${g.items
            .map((item) => {
              const isSel = item.id === selected;
              const badge = opts.badge?.(item);
              const extra = opts.tileClass?.(item) ?? '';
              return `
              <button type="button" role="option"
                class="guide-tile ${extra}${isSel ? ' selected' : ''}"
                data-entry-id="${item.id}" aria-selected="${isSel}" title="${esc(item.name)}">
                ${badge ? `<span class="guide-tile-badge">${esc(badge)}</span>` : ''}
                <span class="guide-tile-art">${opts.artHtml(item)}</span>
                ${opts.captions ? `<span class="guide-tile-caption">${esc(item.name)}</span>` : ''}
              </button>
            `;
            })
            .join('')}
        </div>
      </div>
    `,
      )
      .join('');
  }

  function renderListAndDetail(): void {
    const q = searchQuery.trim().toLowerCase();
    const countEl = controlsEl.querySelector<HTMLElement>('#guide-list-count');

    if (activeTab === 'basics') {
      const items = GUIDE_BASICS;
      if (!items.some((i) => i.id === selectedId.basics)) selectedId.basics = items[0].id;
      listEl.innerHTML = items
        .map(
          (item) => `
          <button type="button" role="option" class="guide-list-item${selectedId.basics === item.id ? ' selected' : ''}"
            data-entry-id="${item.id}" aria-selected="${selectedId.basics === item.id}">
            <span class="guide-list-thumb" aria-hidden="true">${basicIconGlyph(item.kind)}</span>
            <span class="guide-list-meta">
              <span class="guide-list-title">${esc(item.title)}</span>
              <span class="guide-list-sub">${esc(item.subtitle)}</span>
            </span>
          </button>
        `,
        )
        .join('');
      const current = items.find((i) => i.id === selectedId.basics) ?? items[0];
      renderBasicDetail(current);
    } else if (activeTab === 'equipment') {
      const items = filterGuideEquipment({
        classId: equipClassFilter,
        kind: equipKindFilter,
        rarity: equipRarityFilter,
        query: searchQuery,
      });
      if (countEl) countEl.textContent = `${items.length} items`;
      if (items.length > 0 && !items.some((i) => i.id === selectedId.equipment)) selectedId.equipment = items[0].id;

      const groups = EQUIP_RARITIES.map((r) => ({
        title: `${EQUIP_RARITY_LABELS[r]} Gear`,
        items: items.filter((i) => i.rarity === r),
      }));
      listEl.innerHTML = renderGroupedTiles(groups, selectedId.equipment, {
        captions: false,
        tileClass: (item) => `tile-${item.rarity}`,
        artHtml: (item) => equipIconHtml(item),
        badge: (item) => (item.element ? ELEMENT_LABELS[item.element].slice(0, 3) : undefined),
      });
      const current = items.find((i) => i.id === selectedId.equipment);
      if (current) renderEquipmentShowcase(current);
      else detailEl.innerHTML = `<div class="guide-empty">Select an item from the archive to inspect it.</div>`;
    } else if (activeTab === 'monsters') {
      const items = allMonsters.filter((m) => {
        if (monsterFilter !== 'all' && m.category !== monsterFilter) return false;
        if (q) {
          const drops = m.drops.map((d) => d.name).join(' ');
          const locs = m.locations.map((l) => l.mapName).join(' ');
          if (!`${m.name} ${m.element} ${drops} ${locs}`.toLowerCase().includes(q)) return false;
        }
        return true;
      });
      if (countEl) countEl.textContent = `${items.length} monsters`;
      if (items.length > 0 && !items.some((i) => i.id === selectedId.monsters)) selectedId.monsters = items[0].id;

      const groups = [
        { title: 'Wild Field Monsters', items: items.filter((m) => m.category === 'field') },
        { title: 'The Crypt Monsters', items: items.filter((m) => m.category === 'crypt') },
        { title: 'Field & Dungeon Bosses', items: items.filter((m) => m.category === 'boss') },
      ];
      listEl.innerHTML = renderGroupedTiles(groups, selectedId.monsters, {
        captions: false,
        tileClass: (m) => (m.isBoss ? 'tile-boss' : ''),
        artHtml: (m) => `<canvas data-monster-kind="${m.id}" aria-hidden="true"></canvas>`,
        badge: (m) => (m.isBoss ? 'BOSS' : undefined),
      });
      const current = items.find((i) => i.id === selectedId.monsters);
      if (current) renderMonsterShowcase(current);
      else detailEl.innerHTML = `<div class="guide-empty">Select a monster from the archive to inspect it.</div>`;
    } else if (activeTab === 'classes') {
      const items = allClasses.filter((c) => {
        if (classRoleFilter !== 'all' && c.role !== classRoleFilter) return false;
        if (q) {
          const skills = c.skills.map((s) => s.name).join(' ');
          if (!`${c.name} ${c.roleLabel} ${c.playstyle} ${skills}`.toLowerCase().includes(q)) return false;
        }
        return true;
      });
      if (countEl) countEl.textContent = `${items.length} classes`;
      if (items.length > 0 && !items.some((i) => i.id === selectedId.classes)) selectedId.classes = items[0].id;

      const groups = [
        { title: 'Melee Frontline', items: items.filter((c) => c.role === 'melee') },
        { title: 'Ranged Marksmen', items: items.filter((c) => c.role === 'ranged') },
        { title: 'Mage Casters', items: items.filter((c) => c.role === 'mage') },
      ];
      listEl.innerHTML = renderGroupedTiles(groups, selectedId.classes, {
        captions: false,
        tileClass: (c) => `tile-${c.role}`,
        artHtml: (c) => classSpriteHtml(c.id, false),
      });
      const current = items.find((i) => i.id === selectedId.classes);
      if (current) renderClassShowcase(current);
      else detailEl.innerHTML = `<div class="guide-empty">Select a class from the archive to inspect it.</div>`;
    } else if (activeTab === 'npcs') {
      const items = allNpcs.filter((n) => {
        if (npcFilter !== 'all' && n.category !== npcFilter) return false;
        if (q && !`${n.name} ${n.roleLabel} ${n.locationName} ${n.summary}`.toLowerCase().includes(q)) return false;
        return true;
      });
      if (countEl) countEl.textContent = `${items.length} entries`;
      if (items.length > 0 && !items.some((i) => i.id === selectedId.npcs)) selectedId.npcs = items[0].id;

      const groups = [
        { title: 'Quest NPCs', items: items.filter((n) => n.category === 'quest') },
        { title: 'Town Services & Shops', items: items.filter((n) => n.category === 'service') },
      ];
      listEl.innerHTML = renderGroupedTiles(groups, selectedId.npcs, {
        captions: true,
        artHtml: (n) => npcArtHtml(n.artKey, 'sm'),
        badge: (n) => (n.quests.length > 0 ? `${n.quests.length}Q` : undefined),
      });
      const current = items.find((i) => i.id === selectedId.npcs);
      if (current) renderNpcShowcase(current);
      else detailEl.innerHTML = `<div class="guide-empty">Select an NPC or town service to inspect it.</div>`;
    } else if (activeTab === 'maps') {
      const items = allMaps.filter((m) => {
        if (mapFilter !== 'all' && m.kind !== mapFilter) return false;
        if (q) {
          const mons = m.monsters.map((x) => x.name).join(' ');
          if (!`${m.name} ${m.kindLabel} ${m.summary} ${mons}`.toLowerCase().includes(q)) return false;
        }
        return true;
      });
      if (countEl) countEl.textContent = `${items.length} maps`;
      if (items.length > 0 && !items.some((i) => i.id === selectedId.maps)) selectedId.maps = items[0].id;

      const groups = [
        { title: 'Safe Towns', items: items.filter((m) => m.kind === 'town') },
        { title: 'Wild Fields', items: items.filter((m) => m.kind === 'wilds') },
        { title: 'Dungeons & Gathering', items: items.filter((m) => m.kind === 'dungeon' || m.kind === 'gathering') },
      ];
      listEl.innerHTML = renderGroupedTiles(groups, selectedId.maps, {
        captions: true,
        tileClass: (m) => (m.kind === 'dungeon' ? 'tile-boss' : ''),
        artHtml: (m) => `<span aria-hidden="true">${mapIconGlyph(m.kind)}</span>`,
      });
      const current = items.find((i) => i.id === selectedId.maps);
      if (current) renderMapShowcase(current);
      else detailEl.innerHTML = `<div class="guide-empty">Select a map to inspect its roster and travel options.</div>`;
    }

    listEl.querySelectorAll<HTMLButtonElement>('[data-entry-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedId[activeTab] = btn.dataset.entryId!;
        activeSubTab = 0;
        sheetOpen = false;
        bodyEl.classList.add('is-detail-open');
        renderListAndDetail();
      });
    });

    hydrateCanvases(listEl);
    hydrateCanvases(detailEl);
    wireDetailInteractions();
  }

  function backButtonHtml(): string {
    return `<button type="button" class="guide-back-btn" data-guide-back>← Back to archive</button>`;
  }

  interface ShowcaseConfig {
    title: string;
    subtitleHtml: string;
    pedestalArtHtml: string;
    specs: readonly [string, string][];
    subTabs: readonly [string, string];
    subPanels: readonly [string, string];
    ctaHtml: string;
    sheetTitle?: string;
    sheetBodyHtml?: string;
  }

  function renderShowcase(cfg: ShowcaseConfig): void {
    detailEl.innerHTML = `
      ${backButtonHtml()}
      <header class="guide-showcase-head">
        <h3 class="guide-banner-title">${esc(cfg.title)}</h3>
        <div class="guide-banner-sub">${cfg.subtitleHtml}</div>
      </header>
      <div class="guide-pedestal">
        <div class="guide-pedestal-glow" aria-hidden="true"></div>
        <div class="guide-pedestal-art">${cfg.pedestalArtHtml}</div>
        ${OPEN_TOME_SVG}
      </div>
      <div class="guide-spec-strip">
        ${cfg.specs
          .map(
            ([label, val]) => `
          <div class="guide-spec-col">
            <span class="guide-spec-label">${esc(label)}</span>
            <span class="guide-spec-val">${val}</span>
          </div>
        `,
          )
          .join('')}
      </div>
      <div class="guide-subcard">
        <div class="guide-subtabs" role="tablist">
          <button type="button" role="tab" class="guide-subtab${activeSubTab === 0 ? ' active' : ''}"
            data-subtab="0" aria-selected="${activeSubTab === 0}">${esc(cfg.subTabs[0])}</button>
          <button type="button" role="tab" class="guide-subtab${activeSubTab === 1 ? ' active' : ''}"
            data-subtab="1" aria-selected="${activeSubTab === 1}">${esc(cfg.subTabs[1])}</button>
        </div>
        <div class="guide-subpanel">${cfg.subPanels[activeSubTab]}</div>
      </div>
      <div class="guide-cta-wrap">${cfg.ctaHtml}</div>
      ${
        cfg.sheetTitle && cfg.sheetBodyHtml
          ? `
        <div class="guide-sheet-backdrop" data-sheet-backdrop${sheetOpen ? '' : ' hidden'}>
          <div class="guide-sheet" role="dialog" aria-label="${esc(cfg.sheetTitle)}">
            <div class="guide-sheet-head">
              <h4 class="guide-sheet-title">${esc(cfg.sheetTitle)}</h4>
              <button type="button" class="guide-sheet-close" data-sheet-close aria-label="Close">×</button>
            </div>
            <div class="guide-sheet-body">${cfg.sheetBodyHtml}</div>
          </div>
        </div>
      `
          : ''
      }
    `;
  }

  function renderEquipmentShowcase(item: GuideEquipmentEntry): void {
    const statLines = equipStatLines(item);
    const statsPanel = `
      <div class="guide-stat-lines">
        ${
          statLines.length > 0
            ? statLines
                .map(
                  (s) => `
              <div class="guide-stat-line">
                <span class="guide-stat-k">${esc(s.label)}</span>
                <span class="guide-stat-v">${esc(s.value)}</span>
              </div>
            `,
                )
                .join('')
            : `<div class="guide-desc">No base stat bonuses.</div>`
        }
      </div>
      <p class="guide-desc">${esc(item.description)}</p>
    `;

    const recommendPanel = `
      <div class="guide-tip-box">
        <strong>Usable By:</strong> ${esc(item.restrictionLabel)}
      </div>
      <div class="guide-link-grid">
        ${item.usableByClasses
          .slice(0, 12)
          .map(
            (cid) => `
          <button type="button" class="guide-link-btn" data-jump-tab="classes" data-jump-id="${cid}">
            ${esc(CHARACTERS[cid].name)}
          </button>
        `,
          )
          .join('')}
        ${item.usableByClasses.length > 12 ? `<span class="guide-badge">+${item.usableByClasses.length - 12} more</span>` : ''}
      </div>
    `;

    const sheetBody = `
      <div class="guide-rows">
        ${item.sources
          .map(
            (s) => `
          <div class="guide-row-card">
            <div class="guide-row-main">
              <div class="guide-row-head">
                <span class="guide-row-title">${esc(s.label)}</span>
                <span class="guide-row-meta">${esc(s.detail)}</span>
              </div>
              ${
                s.targetTab && s.targetId
                  ? `<div><button type="button" class="guide-link-btn" data-jump-tab="${s.targetTab}" data-jump-id="${s.targetId}">Go to ${esc(s.label)} →</button></div>`
                  : ''
              }
            </div>
          </div>
        `,
          )
          .join('')}
      </div>
    `;

    renderShowcase({
      title: item.name,
      subtitleHtml: `<span class="guide-badge guide-rarity-${item.rarity}">${esc(item.rarityLabel)}</span>${item.element ? elementPillHtml(item.element) : ''}`,
      pedestalArtHtml: equipIconHtml(item),
      specs: [
        ['Type', esc(item.kindLabel)],
        ['Rarity', esc(item.rarityLabel)],
        ['Element', elementLabelHtml(item.element ?? 'neutral')],
      ],
      subTabs: ['Stats', 'Recommend'],
      subPanels: [statsPanel, recommendPanel],
      ctaHtml: `<button type="button" class="guide-cta-btn" data-open-sheet>How to Obtain</button>`,
      sheetTitle: `How to Obtain · ${item.name}`,
      sheetBodyHtml: sheetBody,
    });
  }

  function renderMonsterShowcase(m: GuideMonsterEntry): void {
    const weakHtml = m.weakTo.map((w) => elementLabelHtml(w.element, `${ELEMENT_LABELS[w.element]} ${w.pct}%`)).join(', ') || 'None';
    const resHtml = m.resists.map((r) => elementLabelHtml(r.element, `${ELEMENT_LABELS[r.element]} ${r.pct}%`)).join(', ') || 'None';

    const statsPanel = `
      <div class="guide-stat-lines">
        <div class="guide-stat-line"><span class="guide-stat-k">ATK / MATK</span><span class="guide-stat-v">${m.damage} / ${m.magicAttack}</span></div>
        <div class="guide-stat-line"><span class="guide-stat-k">DEF / MDEF</span><span class="guide-stat-v">${m.def} / ${m.mdef}</span></div>
        <div class="guide-stat-line"><span class="guide-stat-k">Range / Speed</span><span class="guide-stat-v">${m.range} tiles / ${m.moveSpeed}</span></div>
        <div class="guide-stat-line"><span class="guide-stat-k">Weak To</span><span class="guide-stat-v guide-weak">${weakHtml}</span></div>
        <div class="guide-stat-line"><span class="guide-stat-k">Resists</span><span class="guide-stat-v guide-resist">${resHtml}</span></div>
      </div>
    `;

    const dropsPanel = `
      <div class="guide-rows">
        ${
          m.drops.length > 0
            ? m.drops
                .map(
                  (d) => `
            <div class="guide-row-card">
              ${dropIconHtml(d.itemId)}
              <div class="guide-row-main">
                <div class="guide-row-head">
                  <span class="guide-row-title">${esc(d.name)} ${esc(d.qtyLabel)}</span>
                  <span class="guide-row-meta">${esc(d.dropRatePct)}</span>
                </div>
                ${
                  d.isEquipment
                    ? `<div><button type="button" class="guide-link-btn" data-jump-tab="equipment" data-jump-id="${d.itemId}">Inspect Gear →</button></div>`
                    : `<div class="guide-row-sub">Material (${esc(d.rarity)})</div>`
                }
              </div>
            </div>
          `,
                )
                .join('')
            : `<div class="guide-desc">No direct material drops listed.</div>`
        }
      </div>
      ${
        m.hasFieldEquipPool
          ? `<div class="guide-tip-box"><strong>Wild Drop Pool:</strong> Can also drop Common/Rare gear (Stages 01–05) and Legendary gear (Stages 04–05).</div>`
          : ''
      }
    `;

    const sheetBody = `
      <div class="guide-rows">
        ${
          m.locations.length > 0
            ? m.locations
                .map(
                  (loc) => `
            <div class="guide-row-card">
              <div class="guide-row-main">
                <div class="guide-row-head">
                  <span class="guide-row-title">${esc(loc.mapName)}</span>
                  <span class="guide-row-meta">${esc(loc.detail)}</span>
                </div>
                <div><button type="button" class="guide-link-btn" data-jump-tab="maps" data-jump-id="${loc.mapId}">Open Map Info →</button></div>
              </div>
            </div>
          `,
                )
                .join('')
            : `<div class="guide-desc">Special event / raid encounter.</div>`
        }
      </div>
    `;

    renderShowcase({
      title: m.name,
      subtitleHtml: `${m.isBoss ? '<span class="guide-badge guide-badge-boss">Boss</span>' : ''}${elementPillHtml(m.element)}`,
      pedestalArtHtml: `<canvas data-monster-kind="${m.id}" data-pedestal="1" aria-hidden="true"></canvas>`,
      specs: [
        ['Element', elementLabelHtml(m.element)],
        ['Max HP', String(m.maxHp)],
        ['Base EXP', String(m.exp)],
      ],
      subTabs: ['Stats', `Drops (${m.drops.length})`],
      subPanels: [statsPanel, dropsPanel],
      ctaHtml: `<button type="button" class="guide-cta-btn" data-open-sheet>Where to Find</button>`,
      sheetTitle: `Where to Find · ${m.name}`,
      sheetBodyHtml: sheetBody,
    });
  }

  function renderClassShowcase(cls: GuideClassEntry): void {
    const statsPanel = `
      <div class="guide-tip-box">
        <strong>Build ${esc(cls.recommendedStats)}:</strong> ${esc(cls.recommendedStatsTip)}
      </div>
      <div class="guide-stat-lines">
        <div class="guide-stat-line"><span class="guide-stat-k">Base HP</span><span class="guide-stat-v">${cls.base.maxHp}</span></div>
        <div class="guide-stat-line"><span class="guide-stat-k">ATK / MATK</span><span class="guide-stat-v">${cls.base.damage} / ${cls.base.magicAttack}</span></div>
        <div class="guide-stat-line"><span class="guide-stat-k">Crit Chance</span><span class="guide-stat-v">${cls.base.critChancePct}%</span></div>
        <div class="guide-stat-line"><span class="guide-stat-k">Move Speed</span><span class="guide-stat-v">${cls.base.moveSpeed}</span></div>
      </div>
      <p class="guide-desc">${esc(cls.playstyle)}</p>
    `;

    const skillsPanel = `
      <div class="guide-rows">
        ${
          cls.skills.length > 0
            ? cls.skills
                .map((s) => {
                  const iconUrl = SKILL_ICONS[s.id as keyof typeof SKILL_ICONS];
                  return `
                <div class="guide-row-card">
                  ${iconUrl ? `<img class="guide-row-ico" src="${iconUrl}" alt="">` : ''}
                  <div class="guide-row-main">
                    <div class="guide-row-head">
                      <span class="guide-row-title">${esc(s.name)}</span>
                      <span class="guide-row-meta">${esc(s.cooldownLabel)}</span>
                    </div>
                    <div class="guide-row-sub">${esc(s.description)}</div>
                  </div>
                </div>
              `;
                })
                .join('')
            : `<div class="guide-desc">Uses standard class basic attacks.</div>`
        }
      </div>
    `;

    renderShowcase({
      title: cls.name,
      subtitleHtml: `<span class="guide-badge guide-badge-${cls.role}">${esc(cls.roleLabel)}</span>${cls.usesAmmo ? '<span class="guide-badge guide-badge-gold">Ammo Slot</span>' : ''}`,
      pedestalArtHtml: classSpriteHtml(cls.id, true),
      specs: [
        ['Role', esc(cls.roleLabel)],
        ['Range', `${cls.base.range} tiles`],
        ['Build', esc(cls.recommendedStats)],
      ],
      subTabs: ['Stats & Build', `Skills (${cls.skills.length})`],
      subPanels: [statsPanel, skillsPanel],
      ctaHtml: `<button type="button" class="guide-cta-btn" data-view-class-gear="${cls.id}">View Equipment (${cls.usableEquipCount})</button>`,
    });
  }

  function renderNpcShowcase(npc: GuideNpcEntry): void {
    const infoPanel = `
      <p class="guide-desc">${esc(npc.summary)}</p>
      <div class="guide-badges">
        ${npc.services.map((s) => `<span class="guide-badge">${esc(s)}</span>`).join('')}
      </div>
      ${npc.tips.length > 0 ? `<div class="guide-tip-box"><strong>Tip:</strong> ${esc(npc.tips.join(' '))}</div>` : ''}
    `;

    const questsPanel = `
      ${
        npc.quests.length > 0
          ? `<div class="guide-rows">
              ${npc.quests
                .map(
                  (q) => `
                <div class="guide-row-card">
                  <div class="guide-row-main">
                    <div class="guide-row-head">
                      <span class="guide-row-title">${esc(q.title)}${q.isHard ? ' · [Hard]' : ''}</span>
                      <span class="guide-row-meta">${esc(q.rewardLabel)}</span>
                    </div>
                    <div class="guide-row-sub">${esc(q.objectiveLabel)}</div>
                  </div>
                </div>
              `,
                )
                .join('')}
            </div>`
          : `<div class="guide-desc">Town service station — no separate quests required. Visit anytime!</div>`
      }
    `;

    renderShowcase({
      title: npc.name,
      subtitleHtml: `<span class="guide-badge guide-badge-gold">${npc.category === 'quest' ? 'Quest NPC' : 'Town Service'}</span>`,
      pedestalArtHtml: npcArtHtml(npc.artKey, 'lg'),
      specs: [
        ['Location', esc(npc.locationName)],
        ['Quests', npc.quests.length > 0 ? String(npc.quests.length) : 'Service'],
        ['Landmark', esc(npc.landmark)],
      ],
      subTabs: ['Overview', npc.quests.length > 0 ? `Quests (${npc.quests.length})` : 'Services'],
      subPanels: [infoPanel, questsPanel],
      ctaHtml: `<button type="button" class="guide-cta-btn" data-jump-tab="maps" data-jump-id="${npc.locationMapId}">View ${esc(npc.locationName)}</button>`,
    });
  }

  function renderMapShowcase(map: GuideMapEntry): void {
    const progress = store.state;
    const vis = resolveFeatureVisibility(map.featureId, progress, undefined, isVerifiedAdmin());
    const unlocked = vis === 'unlocked';
    const canTravelNow = unlocked && (map.id === 'crypt' || isWorldReady());

    const overviewPanel = `
      <p class="guide-desc">${esc(map.summary)}</p>
      <div class="guide-stat-lines">
        <div class="guide-stat-line"><span class="guide-stat-k">Unlock</span><span class="guide-stat-v">${esc(map.unlockRequirement)}</span></div>
      </div>
      ${map.tips.length > 0 ? `<div class="guide-tip-box"><strong>Tip:</strong> ${esc(map.tips.join(' '))}</div>` : ''}
    `;

    const rosterPanel = `
      ${
        map.monsters.length > 0
          ? `<div class="guide-link-grid">
              ${map.monsters
                .map(
                  (mon) => `
                <button type="button" class="guide-link-btn" data-jump-tab="monsters" data-jump-id="${mon.id}">
                  ${mon.isBoss ? '👑 ' : ''}${esc(mon.name)} (Lv.${mon.level})
                </button>
              `,
                )
                .join('')}
            </div>`
          : ''
      }
      ${
        map.npcs.length > 0
          ? `<div class="guide-link-grid">
              ${map.npcs
                .map(
                  (n) => `
                <button type="button" class="guide-link-btn" data-jump-tab="npcs" data-jump-id="${n.id}">
                  👤 ${esc(n.name)}
                </button>
              `,
                )
                .join('')}
            </div>`
          : ''
      }
      ${map.monsters.length === 0 && map.npcs.length === 0 ? `<div class="guide-desc">Safe resting and gathering area.</div>` : ''}
    `;

    renderShowcase({
      title: map.name,
      subtitleHtml: `<span class="guide-badge guide-badge-gold">${esc(map.kindLabel)}</span>`,
      pedestalArtHtml: `<span aria-hidden="true">${mapIconGlyph(map.kind)}</span>`,
      specs: [
        ['Type', esc(map.kindLabel.split(' · ')[0])],
        ['Level', esc(map.recommendedLevel)],
        ['Roster', map.monsters.length > 0 ? `${map.monsters.length} foes` : `${map.npcs.length} NPCs`],
      ],
      subTabs: ['Overview', 'Monsters & NPCs'],
      subPanels: [overviewPanel, rosterPanel],
      ctaHtml: `<button type="button" class="guide-cta-btn" data-travel-map="${map.id}" ${canTravelNow ? '' : 'disabled'}>
        ${unlocked ? `Travel to ${esc(map.name)}` : 'Locked · Check Journal'}
      </button>`,
    });
  }

  function renderBasicDetail(topic: GuideBasicTopic): void {
    let extraSection = '';
    if (topic.kind === 'attributes') {
      extraSection = `
        <section class="guide-card">
          <h4 class="guide-card-title">All 6 Attributes &amp; Milestones</h4>
          <div class="guide-rows">
            ${allAttributes
              .map(
                (a) => `
              <div class="guide-row-card">
                <div class="guide-row-main">
                  <div class="guide-row-head">
                    <span class="guide-row-title">${esc(a.short)} · ${esc(a.name)}</span>
                    <span class="guide-row-meta">${esc(a.milestoneSummary)}</span>
                  </div>
                  <div class="guide-row-sub">${esc(a.effect)}</div>
                </div>
              </div>
            `,
              )
              .join('')}
          </div>
        </section>
      `;
    } else if (topic.kind === 'elements') {
      extraSection = `
        <section class="guide-card">
          <h4 class="guide-card-title">Elemental Weakness Quick Chart</h4>
          <div class="guide-rows">
            ${allElements
              .map((el) => {
                const weakHtml =
                  el.weakTo.map((w) => elementLabelHtml(w.element, `${ELEMENT_LABELS[w.element]} (${w.pct}%)`)).join(', ') || 'None';
                const resHtml =
                  el.resists.map((r) => elementLabelHtml(r.element, `${ELEMENT_LABELS[r.element]} (${r.pct}%)`)).join(', ') || 'None';
                return `
                  <div class="guide-row-card">
                    <div class="guide-row-main">
                      <div class="guide-row-head"><span>${elementPillHtml(el.element)}</span></div>
                      <div class="guide-row-sub">
                        <span class="guide-weak">Weak to:</span> ${weakHtml}
                        &nbsp;·&nbsp;
                        <span class="guide-resist">Resists:</span> ${resHtml}
                      </div>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </section>
      `;
    }

    detailEl.innerHTML = `
      ${backButtonHtml()}
      <header class="guide-hero">
        <div class="guide-hero-art" aria-hidden="true">${basicIconGlyph(topic.kind)}</div>
        <div class="guide-hero-text">
          <h3 class="guide-hero-title">${esc(topic.title)}</h3>
          <p class="guide-hero-summary">${esc(topic.summary)}</p>
        </div>
      </header>
      <section class="guide-card">
        <h4 class="guide-card-title">Key Takeaways</h4>
        <ul class="guide-bullets">
          ${topic.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}
        </ul>
      </section>
      ${extraSection}
    `;
  }

  function wireDetailInteractions(): void {
    detailEl.querySelector<HTMLButtonElement>('[data-guide-back]')?.addEventListener('click', () => {
      bodyEl.classList.remove('is-detail-open');
    });

    detailEl.querySelectorAll<HTMLButtonElement>('[data-subtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSubTab = Number(btn.dataset.subtab) === 1 ? 1 : 0;
        renderListAndDetail();
      });
    });

    detailEl.querySelector<HTMLButtonElement>('[data-open-sheet]')?.addEventListener('click', () => {
      sheetOpen = true;
      detailEl.querySelector<HTMLElement>('[data-sheet-backdrop]')?.removeAttribute('hidden');
    });

    const closeSheet = () => {
      sheetOpen = false;
      detailEl.querySelector<HTMLElement>('[data-sheet-backdrop]')?.setAttribute('hidden', '');
    };
    detailEl.querySelector<HTMLButtonElement>('[data-sheet-close]')?.addEventListener('click', closeSheet);
    detailEl.querySelector<HTMLElement>('[data-sheet-backdrop]')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeSheet();
    });

    detailEl.querySelectorAll<HTMLButtonElement>('[data-jump-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetTab = btn.dataset.jumpTab as GuideTabId;
        const targetId = btn.dataset.jumpId;
        if (targetTab === 'equipment') {
          equipClassFilter = 'all';
          equipKindFilter = 'all';
          equipRarityFilter = 'all';
        } else if (targetTab === 'monsters') monsterFilter = 'all';
        else if (targetTab === 'npcs') npcFilter = 'all';
        else if (targetTab === 'maps') mapFilter = 'all';
        else if (targetTab === 'classes') classRoleFilter = 'all';
        setActiveTab(targetTab, targetId, true);
      });
    });

    detailEl.querySelector<HTMLButtonElement>('[data-view-class-gear]')?.addEventListener('click', (e) => {
      const cid = (e.currentTarget as HTMLButtonElement).dataset.viewClassGear as CharacterId;
      equipClassFilter = cid;
      equipKindFilter = 'all';
      equipRarityFilter = 'all';
      setActiveTab('equipment', undefined, false);
    });

    detailEl.querySelector<HTMLButtonElement>('[data-travel-map]')?.addEventListener('click', (e) => {
      const mapId = (e.currentTarget as HTMLButtonElement).dataset.travelMap as GuideMapEntry['id'];
      dialog.close();
      if (mapId === 'crypt') onOpenDungeons(opener);
      else onTravel(mapId as Location);
    });
  }

  tabButtons.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      setActiveTab(btn.dataset.guideTab as GuideTabId, undefined, false);
    });
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        const next = tabButtons[(idx + 1) % tabButtons.length];
        next.focus();
        setActiveTab(next.dataset.guideTab as GuideTabId, undefined, false);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = tabButtons[(idx - 1 + tabButtons.length) % tabButtons.length];
        prev.focus();
        setActiveTab(prev.dataset.guideTab as GuideTabId, undefined, false);
      }
    });
  });

  function open(tab?: GuideTabId, itemId?: string): void {
    setActiveTab(tab ?? activeTab, itemId, Boolean(itemId));
    if (!dialog.open) dialog.showModal();
  }

  opener.addEventListener('click', () => open());
  closeBtn.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    opener.focus();
  });

  return { dialog, open };
}
