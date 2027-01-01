import atlasArt from '../../assets/ui/world-map/world-1.webp?url';
import type { ProgressionStore } from '../game/save';
import { DUNGEON_NAME, LEVELS } from '../sim/dungeon';
import type { Element } from '../sim/elements';
import { featureLockTooltip, resolveFeatureVisibility, type MapFeatureId } from '../sim/featureGates';
import {
  FIELD_STAGES,
  fieldStageKey,
  formatFieldStageName,
  getFieldStageClearKills,
  getFieldStageDef,
  hasFieldStages,
  maxUnlockedFieldStage,
  type FieldStage,
} from '../sim/fieldStages';
import { fieldStageMonsterLevelRange } from '../sim/fieldsEncounter';
import { HOME_NAME } from '../sim/home';
import { DROP_LEVEL_FACTOR_TOOLTIP, levelGapDropPct } from '../sim/levelDifference';
import mapsConfigJson from '../sim/maps.config.json';
import { MONSTERS, type MonsterKind } from '../sim/monsters';
import { isWildMap, MAP_NAMES, type WildMapId } from '../sim/overworld';
import { getTroopProgress } from '../sim/progression';
import { elementPillHtml } from './elementPill';
import { isVerifiedAdmin, onAdminAccessChange } from './admin';
import type { Location } from './overworld';

const kindLabels = { home: 'Home', town: 'Town', wilds: 'Outdoor area', dungeon: 'Dungeon' };
type Destination = {
  kind: keyof typeof kindLabels;
  x: number;
  y: number;
  outline: string;
  description: string;
};

type RosterEntry = {
  key: string;
  kind: MonsterKind;
  name: string;
  element: Element;
  isBoss: boolean;
};

type RawMapRoster = {
  monsters?: { kind: MonsterKind }[];
  bosses?: { kind: MonsterKind }[];
};

const MAPS_CONFIG = mapsConfigJson as Record<string, RawMapRoster>;

const idleSheets = import.meta.glob<string>('../../assets/monsters/*/*-idle-4dir.png', {
  eager: true, import: 'default', query: '?url',
});
const spriteCache = new Map<string, HTMLImageElement>();

function idleSheetUrl(kind: MonsterKind): string | undefined {
  const folder = kind === 'skeleton' ? 'crypt-skeleton'
    : kind === 'bat' ? 'bat-familiar'
      : kind === 'tutorial-earthlime' ? 'earthlime'
        : kind === 'tutorial-earthliar' ? 'earthliar'
          : kind;
  const stem = folder === 'two-headed-serpent' ? 'serpent' : folder;
  return idleSheets[`../../assets/monsters/${folder}/${stem}-idle-4dir.png`];
}

function drawMonsterSprite(canvas: HTMLCanvasElement, kind: MonsterKind): void {
  const def = MONSTERS[kind];
  const { width, height } = def.anim.frameSize;
  canvas.width = width;
  canvas.height = height;
  const url = idleSheetUrl(kind);
  if (!url) return;

  const paint = (img: HTMLImageElement) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height, 0, 0, width, height);
  };

  let img = spriteCache.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    spriteCache.set(url, img);
  }
  if (img.complete && img.naturalWidth > 0) {
    paint(img);
  } else {
    img.addEventListener('load', () => paint(img!), { once: true });
  }
}

function getLocationRoster(id: AtlasLocation): RosterEntry[] {
  if (id === 'crypt') {
    const regularKinds: MonsterKind[] = ['skeleton', 'zombie', 'slime', 'bat'];
    const mvp = LEVELS[LEVELS.length - 1].boss;
    const entries: RosterEntry[] = regularKinds.map((kind) => ({
      key: `crypt:${kind}`,
      kind,
      name: MONSTERS[kind].name,
      element: MONSTERS[kind].base.element ?? 'neutral',
      isBoss: false,
    }));
    entries.push({
      key: `crypt:boss:${mvp.kind}`,
      kind: mvp.kind,
      name: mvp.name,
      element: MONSTERS[mvp.kind].base.element ?? 'neutral',
      isBoss: true,
    });
    return entries;
  }

  const cfg = MAPS_CONFIG[id];
  if (!cfg) return [];
  const entries: RosterEntry[] = [];
  const seen = new Set<string>();
  for (const m of cfg.monsters ?? []) {
    if (!MONSTERS[m.kind] || seen.has(m.kind)) continue;
    seen.add(m.kind);
    entries.push({
      key: `${id}:${m.kind}`,
      kind: m.kind,
      name: MONSTERS[m.kind].name,
      element: MONSTERS[m.kind].base.element ?? 'neutral',
      isBoss: false,
    });
  }
  for (const b of cfg.bosses ?? []) {
    if (!MONSTERS[b.kind]) continue;
    entries.push({
      key: `${id}:boss:${b.kind}`,
      kind: b.kind,
      name: MONSTERS[b.kind].name,
      element: MONSTERS[b.kind].base.element ?? 'neutral',
      isBoss: true,
    });
  }
  return entries;
}

// Labels use percentages. Outlines trace the original 1536 × 1024 artwork.
const worldOne = {
  name: 'World 1',
  art: atlasArt,
  destinations: {
    home: {
      kind: 'home', x: 38.5, y: 57.1,
      outline: 'M473 538 L500 526 L543 519 L560 510 L575 490 L583 499 L603 499 L610 507 L630 514 L640 505 L648 520 L666 526 L678 535 L688 537 L714 550 L708 559 L687 553 L688 569 L652 578 L614 576 L577 564 L536 565 L536 577 L497 571 L472 558 Z',
      description: 'Your homestead and builder grounds.',
    },
    tutorial: {
      kind: 'wilds', x: 47.2, y: 63.5,
      outline: 'M655 606 L695 594 L745 596 L782 616 L776 648 L735 668 L684 666 L648 644 Z',
      description: 'A small, gentle Emberstead meadow for brand-new adventurers. Super-weak monsters and fast EXP.',
    },
    town: {
      kind: 'town', x: 50.4, y: 45.3,
      outline: 'M617 348 L627 341 L633 318 L646 333 L660 331 L674 318 L681 326 L691 326 L701 342 L713 337 L730 337 L741 348 L750 332 L764 343 L776 344 L784 335 L805 344 L814 321 L828 329 L834 342 L839 310 L852 281 L867 308 L868 350 L884 340 L889 324 L905 337 L916 329 L928 355 L941 354 L941 382 L929 401 L912 410 L873 422 L816 429 L792 430 L796 462 L827 463 L859 470 L870 480 L864 510 L846 519 L800 518 L778 514 L741 520 L708 518 L686 507 L682 476 L707 466 L752 461 L756 426 L715 425 L675 418 L648 413 L624 402 L615 385 Z',
      description: 'A walled river town with farms, work lots, and a stone bridge.',
    },
    forest: {
      kind: 'wilds', x: 18.5, y: 31.8,
      outline: 'M17 211 L23 184 L10 164 L40 148 L67 143 L83 118 L107 106 L147 113 L166 99 L200 98 L235 114 L278 114 L302 130 L325 153 L353 151 L379 169 L418 165 L447 185 L465 215 L472 249 L488 271 L482 295 L474 312 L482 337 L473 370 L447 394 L415 409 L381 415 L352 411 L321 425 L287 417 L275 401 L244 398 L213 381 L193 382 L177 364 L144 353 L114 350 L89 330 L53 322 L42 294 L27 283 L32 259 L17 247 Z',
      description: 'Deep evergreen woods and winding forest trails.',
    },
    fields: {
      kind: 'wilds', x: 63.5, y: 55.1,
      outline: 'M757 550 L783 534 L831 529 L869 512 L909 507 L952 488 L993 470 L1039 484 L1078 482 L1129 493 L1156 505 L1191 511 L1213 538 L1199 571 L1167 598 L1131 605 L1092 616 L1060 610 L1031 621 L985 628 L950 622 L920 619 L876 632 L848 629 L819 601 L787 610 L754 598 L745 574 Z',
      description: 'Open meadows, scattered woods, and roaming monsters.',
    },
    steppe: {
      kind: 'wilds', x: 35, y: 84.4,
      outline: 'M344 741 L382 745 L411 734 L426 718 L413 699 L431 673 L471 660 L505 665 L533 681 L585 685 L619 697 L651 692 L687 704 L704 728 L705 754 L722 778 L743 794 L749 827 L690 854 L668 872 L625 875 L598 900 L552 907 L502 895 L461 907 L414 903 L394 886 L359 878 L339 852 L323 828 L325 787 Z',
      description: 'Sun-baked savanna, sandstone ruins, and roaming monsters.',
    },
    steppetown: {
      kind: 'town', x: 16.4, y: 71.8,
      outline: 'M89 646 L105 646 L108 625 L119 614 L130 624 L141 622 L154 609 L165 612 L180 607 L189 573 L200 571 L200 606 L213 604 L223 612 L238 590 L246 599 L256 612 L271 595 L269 583 L279 581 L288 589 L304 590 L319 608 L313 624 L339 623 L354 628 L360 645 L350 655 L371 651 L383 659 L387 674 L370 674 L363 702 L353 714 L318 715 L302 721 L267 714 L227 724 L196 720 L171 728 L136 720 L119 708 L104 699 L96 682 Z',
      description: 'A walled desert town with a market, oases, and farms.',
    },
    mirewood: {
      kind: 'wilds', x: 83, y: 40.7,
      outline: 'M1015 343 L1022 303 L1047 280 L1083 272 L1110 253 L1147 255 L1176 244 L1220 224 L1260 226 L1290 211 L1311 229 L1348 232 L1372 253 L1414 258 L1448 273 L1466 289 L1492 296 L1507 330 L1494 351 L1515 372 L1528 401 L1504 421 L1504 450 L1463 464 L1434 471 L1388 481 L1350 491 L1315 510 L1280 499 L1251 479 L1224 477 L1187 468 L1153 449 L1117 446 L1081 429 L1050 407 L1031 381 Z',
      description: 'A swamp forest with wooden boardwalks through the bog.',
    },
    frostveil: {
      kind: 'wilds', x: 76.6, y: 18,
      outline: 'M964 87 L988 71 L1028 77 L1055 57 L1093 54 L1118 46 L1153 51 L1183 36 L1217 49 L1244 46 L1261 64 L1317 65 L1345 79 L1395 85 L1434 105 L1464 134 L1472 164 L1445 178 L1410 188 L1379 215 L1349 218 L1326 214 L1291 202 L1266 220 L1232 218 L1203 227 L1178 235 L1136 237 L1107 219 L1074 229 L1053 211 L1016 214 L991 193 L973 170 L960 153 L971 132 Z',
      description: 'Frozen tundra, snow-laden pines, and ice lakes.',
    },
    frostveiltown: {
      kind: 'town', x: 52, y: 17.2,
      outline: 'M649 76 L657 69 L670 72 L684 65 L705 60 L719 45 L736 55 L746 54 L753 36 L761 44 L777 39 L786 50 L806 48 L815 31 L825 5 L835 27 L844 48 L865 51 L886 48 L891 64 L910 62 L923 74 L936 75 L941 95 L936 110 L923 114 L917 144 L892 152 L863 154 L834 151 L811 155 L785 152 L755 154 L727 151 L703 153 L679 147 L663 135 L648 110 Z',
      description: 'A walled winter town with a market plaza and snowy lanes.',
    },
    crypt: {
      kind: 'dungeon', x: 60, y: 76.2,
      outline: 'M744 686 L760 677 L777 674 L785 639 L799 649 L805 627 L820 603 L834 639 L839 649 L846 635 L863 643 L873 655 L882 644 L901 633 L920 631 L936 643 L947 652 L960 656 L967 670 L984 660 L997 666 L1003 647 L1012 644 L1021 673 L1039 681 L1052 680 L1056 703 L1071 710 L1072 745 L1060 766 L1030 775 L1004 795 L967 793 L947 809 L921 803 L888 805 L860 795 L829 786 L810 771 L785 765 L763 749 L748 722 Z',
      description: 'A ten-level dungeon with crystal mining after a clear.',
    },
    miningsite: {
      kind: 'dungeon', x: 72.5, y: 74.5,
      outline: 'M1050 715 L1115 685 L1180 715 L1165 785 L1095 805 L1045 770 Z',
      description: 'A cleared raid cavern where rented Miners extract respawning crystals into the central Storage Cart.',
    },
  } satisfies Record<Exclude<Location, 'bossraid' | 'guildwar' | 'dummytest' | 'battlearena' | 'duel'>, Destination>,
};
type AtlasLocation = keyof typeof worldOne.destinations;
const destinations = (Object.keys(worldOne.destinations) as AtlasLocation[]).map((id) => ({
  id,
  name: id === 'home' ? HOME_NAME : id === 'crypt' ? DUNGEON_NAME : MAP_NAMES[id],
  ...worldOne.destinations[id],
}));

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEPS = [1, 1.5, 2, 3] as const;
const ART_ASPECT = 1536 / 1024;

export function mountWorldMap(
  root: HTMLElement,
  opener: HTMLButtonElement,
  getLocation: () => Location,
  onTravel: (id: Location, stage?: FieldStage) => void,
  store?: ProgressionStore,
  getActiveFieldStage?: () => FieldStage,
) {
  const dialog = document.createElement('dialog');
  dialog.id = 'travel-modal';
  dialog.className = 'world-map-dialog';
  dialog.setAttribute('aria-labelledby', 'travel-title');
  dialog.innerHTML = `
    <header class="world-map-header">
      <h2 id="travel-title">World Map <span>· ${worldOne.name}</span></h2>
      <div class="world-map-header-actions">
        <div class="world-map-switch" role="group" aria-label="World map view">
          <button type="button" data-view="map" aria-controls="world-atlas-view" aria-pressed="true" autofocus>Map</button>
          <button type="button" data-view="list" aria-controls="world-destination-list" aria-pressed="false">Destinations</button>
        </div>
        <button type="button" id="travel-dummy-test" hidden>Dummy Test</button>
        <button type="button" id="travel-close">Close</button>
      </div>
    </header>
    <div class="world-map-body">
      <div class="world-map-content">
        <div id="world-atlas-view" class="world-atlas-view">
          <div class="world-map-viewport" role="group" aria-label="World 1 atlas" tabindex="0">
            <div class="world-map-art">
              <img src="${worldOne.art}" width="1536" height="1024" draggable="false" loading="lazy" alt="">
              <svg class="world-map-regions" viewBox="0 0 1536 1024" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <image id="world-map-highlight-art" width="1536" height="1024" />
                  ${destinations.map(({ id, outline }) => `
                    <clipPath id="world-map-clip-${id}"><path d="${outline}" /></clipPath>`).join('')}
                </defs>
                ${destinations.map(({ id, name, kind, outline }) => `
                  <g class="world-map-site">
                    <g class="world-map-cutout" clip-path="url(#world-map-clip-${id})" aria-hidden="true">
                      <use href="#world-map-highlight-art" />
                    </g>
                    <path class="world-map-region" d="${outline}" data-destination="${id}"
                      role="button" tabindex="0" aria-label="${name}, ${kindLabels[kind]}" />
                  </g>`).join('')}
              </svg>
              ${destinations.map(({ id, name, kind, x, y }) => `
                <span class="world-map-label" data-label-for="${id}" data-kind="${kind}"
                  style="--label-x:${x}%;--label-y:${y}%" aria-hidden="true">
                  <span class="world-map-label-name">${name}</span>
                  <span class="world-map-label-here">You are here</span>
                </span>`).join('')}
            </div>
          </div>
          <div class="world-map-tools" role="group" aria-label="Atlas zoom">
            <button type="button" data-zoom="out" aria-label="Zoom out">−</button>
            <button type="button" data-zoom="in" aria-label="Zoom in">+</button>
            <button type="button" data-zoom="fit">Fit map</button>
            <output class="world-map-scale" aria-label="Atlas zoom level">100%</output>
          </div>
        </div>
        <div id="world-destination-list" class="world-map-list" role="group" aria-label="Destinations" hidden>
          ${destinations.map(({ id, name, kind }) => `
            <button type="button" class="world-map-row" data-destination="${id}" data-kind="${kind}">
              <span class="world-map-pin-symbol" aria-hidden="true"></span>
              <span><strong>${name}</strong><small>${kindLabels[kind]}</small></span>
            </button>`).join('')}
        </div>
      </div>
      <aside class="world-map-detail" aria-label="Selected destination">
        <div class="world-map-detail-text" aria-live="polite">
          <span class="world-map-kind"></span>
          <h3></h3>
          <p></p>
        </div>
        <section class="world-map-stages" aria-label="Field stage" hidden>
          <div class="world-map-stages-head">
            <span class="world-map-monsters-label">Field Stage</span>
            <span class="world-map-stage-goal"></span>
          </div>
          <div class="world-map-stage-pills" role="group" aria-label="Select field stage"></div>
          <p class="world-map-stage-sub"></p>
          <div class="world-map-stage-drop-factor" hidden></div>
        </section>
        <button type="button" class="world-map-travel"></button>
        <section class="world-map-monsters" aria-label="Area monsters" hidden>
          <div class="world-map-monsters-head">
            <span class="world-map-monsters-label">Monsters</span>
          </div>
          <div class="world-map-monster-grid" role="group" aria-label="Monsters in this area"></div>
          <div class="world-map-monster-info" aria-live="polite"></div>
        </section>
      </aside>
    </div>`;
  root.append(dialog);
  opener.setAttribute('aria-controls', dialog.id);

  const find = <T extends HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!;
  const mapView = find('#world-atlas-view');
  const listView = find('#world-destination-list');
  const viewport = find('.world-map-viewport');
  const art = find('.world-map-art');
  const highlightArt = dialog.querySelector<SVGImageElement>('#world-map-highlight-art')!;
  const mapToggle = find<HTMLButtonElement>('[data-view="map"]');
  const listToggle = find<HTMLButtonElement>('[data-view="list"]');
  const zoomIn = find<HTMLButtonElement>('[data-zoom="in"]');
  const zoomOut = find<HTMLButtonElement>('[data-zoom="out"]');
  const fit = find<HTMLButtonElement>('[data-zoom="fit"]');
  const scale = find<HTMLOutputElement>('.world-map-scale');
  const travel = find<HTMLButtonElement>('.world-map-travel');
  const detail = find('.world-map-detail-text');
  const kind = find('.world-map-kind');
  const title = find('.world-map-detail h3');
  const description = find('.world-map-detail p');
  const stagesSection = find<HTMLElement>('.world-map-stages');
  const stageGoalEl = find<HTMLElement>('.world-map-stage-goal');
  const stagePills = find<HTMLElement>('.world-map-stage-pills');
  const stageSubEl = find<HTMLElement>('.world-map-stage-sub');
  const stageDropFactorEl = find<HTMLElement>('.world-map-stage-drop-factor');
  const dummyTestBtn = find<HTMLButtonElement>('#travel-dummy-test');
  const monstersSection = find<HTMLElement>('.world-map-monsters');
  let selectedStage: FieldStage = 1;
  const monsterGrid = find<HTMLElement>('.world-map-monster-grid');
  const monsterInfo = find<HTMLElement>('.world-map-monster-info');
  const regions = [...dialog.querySelectorAll<SVGPathElement>('.world-map-region')];
  const buttons = [...dialog.querySelectorAll<HTMLButtonElement>('.world-map-row'), ...regions];
  const labels = [...dialog.querySelectorAll<HTMLElement>('[data-label-for]')];

  const defaultSelection = (): AtlasLocation => {
    const current = getLocation();
    return current === 'bossraid' || current === 'guildwar' || current === 'dummytest' || current === 'battlearena' || current === 'duel' ? 'home' : current;
  };
  let selected = defaultSelection();
  let selectedMonsterKey: string | undefined;
  let currentRoster: RosterEntry[] = [];
  let zoom = MIN_ZOOM;

  const activePointers = new Map<number, { clientX: number; clientY: number; pointerType: string }>();
  let drag: { id: number; localX: number; localY: number; left: number; top: number; moved: boolean } | undefined;
  let pinch: { startDist: number; startZoom: number; lastMidX: number; lastMidY: number } | undefined;
  let suppressClick = false;
  let lastTap: { time: number; x: number; y: number } | undefined;

  function toViewportLocal(clientX: number, clientY: number): { x: number; y: number } {
    const rect = viewport.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  }

  function fittedArtWidth(): number {
    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;
    if (vw <= 0 || vh <= 0) return 0;
    return Math.min(vw, vh * ART_ASPECT);
  }

  function renderMonsterInfo(): void {
    const active = currentRoster.find((m) => m.key === selectedMonsterKey) ?? currentRoster[0];
    if (!active) {
      monsterInfo.innerHTML = '';
      return;
    }
    selectedMonsterKey = active.key;
    for (const btn of monsterGrid.querySelectorAll<HTMLButtonElement>('.world-map-monster-box')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.monsterKey === active.key));
    }
    const bossTag = active.isBoss ? '<span class="world-map-boss-pill">BOSS</span>' : '';
    monsterInfo.innerHTML = `
      <span class="world-map-monster-name">${active.name}</span>
      <span class="world-map-monster-tags">${bossTag}${elementPillHtml(active.element)}</span>`;
  }

  function renderMonsters(id: AtlasLocation): void {
    currentRoster = getLocationRoster(id);
    if (currentRoster.length === 0) {
      monstersSection.hidden = true;
      monsterGrid.replaceChildren();
      monsterInfo.innerHTML = '';
      selectedMonsterKey = undefined;
      return;
    }
    monstersSection.hidden = false;
    const defaultEntry = currentRoster.find((m) => m.isBoss) ?? currentRoster[0];
    if (!currentRoster.some((m) => m.key === selectedMonsterKey)) {
      selectedMonsterKey = defaultEntry.key;
    }

    const fragment = document.createDocumentFragment();
    for (const entry of currentRoster) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = entry.isBoss ? 'world-map-monster-box is-boss' : 'world-map-monster-box';
      btn.dataset.monsterKey = entry.key;
      btn.setAttribute('aria-label', entry.isBoss ? `${entry.name} (Boss)` : entry.name);
      btn.title = entry.isBoss ? `${entry.name} · Boss` : entry.name;
      btn.setAttribute('aria-pressed', String(entry.key === selectedMonsterKey));

      const canvas = document.createElement('canvas');
      canvas.className = 'world-map-monster-sprite';
      canvas.setAttribute('aria-hidden', 'true');
      drawMonsterSprite(canvas, entry.kind);
      btn.append(canvas);

      if (entry.isBoss) {
        const badge = document.createElement('span');
        badge.className = 'world-map-boss-badge';
        badge.textContent = 'BOSS';
        btn.append(badge);
      }

      btn.addEventListener('click', () => {
        selectedMonsterKey = entry.key;
        renderMonsterInfo();
      });
      fragment.append(btn);
    }
    monsterGrid.replaceChildren(fragment);
    renderMonsterInfo();
  }

  function destinationVisibility(id: AtlasLocation): 'unlocked' | 'locked' | 'hidden' {
    if (id === 'home' || !store) return 'unlocked';
    return resolveFeatureVisibility(id as MapFeatureId, store.state, undefined, isVerifiedAdmin());
  }

  function renderFieldStages(mapId: WildMapId): void {
    const p = store?.state;
    const chapter = p?.journalChapter ?? 7;
    const clearedMap = p?.fieldStagesCleared ?? {};
    const killsMap = p?.fieldStageKills ?? {};
    const maxStage = maxUnlockedFieldStage(mapId, chapter, clearedMap);
    if (selectedStage > maxStage) selectedStage = maxStage;

    const clearedHighest = clearedMap[mapId] ?? 0;
    const stageDef = getFieldStageDef(selectedStage);
    const key = fieldStageKey(mapId, selectedStage);
    const kills = killsMap[key] ?? 0;
    const isCleared = clearedHighest >= selectedStage;

    stagesSection.hidden = false;
    if (isCleared) {
      stageGoalEl.textContent = 'Cleared ✓';
      stageGoalEl.className = 'world-map-stage-goal is-cleared';
    } else if (stageDef.clearRequiresBoss) {
      stageGoalEl.textContent = 'Goal: Defeat Field Boss';
      stageGoalEl.className = 'world-map-stage-goal';
    } else {
      const requiredKills = getFieldStageClearKills(mapId, selectedStage);
      stageGoalEl.textContent = `Hunt: ${Math.min(requiredKills, kills).toLocaleString()} / ${requiredKills.toLocaleString()}`;
      stageGoalEl.className = 'world-map-stage-goal';
    }
    stageSubEl.textContent = `${stageDef.label} — ${stageDef.subtitle}`;

    const levelRange = fieldStageMonsterLevelRange(mapId, selectedStage);
    if (p && levelRange) {
      const partyLevel = p.activeParty.reduce((max, id) => Math.max(max, getTroopProgress(p, id).level), 1);
      const pctAtMin = levelGapDropPct(partyLevel - levelRange.min);
      const pctAtMax = levelGapDropPct(partyLevel - levelRange.max);
      const lowPct = Math.min(pctAtMin, pctAtMax);
      const highPct = Math.max(pctAtMin, pctAtMax);
      const lvlText = levelRange.min === levelRange.max
        ? `Lv. ${levelRange.min}`
        : `Lv. ${levelRange.min}–${levelRange.max}`;
      const pctText = lowPct === highPct ? `${lowPct}%` : `${lowPct}–${highPct}%`;
      stageDropFactorEl.hidden = false;
      stageDropFactorEl.dataset.tier = lowPct <= 60 ? 'low' : lowPct < 100 ? 'warn' : 'ok';
      stageDropFactorEl.textContent = `Monsters ${lvlText} · Normal Drop Rate: ${pctText}`;
      stageDropFactorEl.title = `Your highest active hero is Lv. ${partyLevel}.\n${DROP_LEVEL_FACTOR_TOOLTIP}`;
    } else {
      stageDropFactorEl.hidden = true;
    }

    const frag = document.createDocumentFragment();
    for (const st of FIELD_STAGES) {
      const def = getFieldStageDef(st);
      const locked = st > maxStage;
      const done = clearedHighest >= st;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'world-map-stage-pill';
      if (st === selectedStage) btn.classList.add('is-selected');
      if (done) btn.classList.add('is-cleared');
      if (locked) btn.classList.add('is-locked');
      btn.disabled = locked;
      btn.dataset.stage = String(st);
      btn.setAttribute('aria-pressed', String(st === selectedStage));
      btn.textContent = locked ? `🔒 ${def.code}` : done ? `${def.code} ✓` : def.code;
      btn.title = locked
        ? `Clear Stage 0${st - 1} (and reach required Rank) to unlock`
        : `${def.label} · ${def.subtitle}`;
      btn.addEventListener('click', () => {
        selectedStage = st;
        renderSelection();
      });
      frag.append(btn);
    }
    stagePills.replaceChildren(frag);
  }

  function renderSelection(): void {
    const admin = isVerifiedAdmin();
    const dummyVis = store ? resolveFeatureVisibility('dummyTest', store.state, undefined, admin) : (admin ? 'unlocked' : 'hidden');
    dummyTestBtn.hidden = dummyVis === 'hidden';
    dummyTestBtn.disabled = dummyVis === 'locked';
    dummyTestBtn.title = dummyVis === 'locked' ? featureLockTooltip('dummyTest') : '';

    for (const site of dialog.querySelectorAll<SVGGElement>('.world-map-site')) {
      const reg = site.querySelector<SVGPathElement>('.world-map-region');
      const id = reg?.dataset.destination as AtlasLocation | undefined;
      if (!id) continue;
      const vis = destinationVisibility(id);
      site.style.display = vis === 'hidden' ? 'none' : '';
      site.classList.toggle('is-locked', vis === 'locked');
    }
    for (const label of labels) {
      const id = label.dataset.labelFor as AtlasLocation | undefined;
      if (!id) continue;
      const vis = destinationVisibility(id);
      label.hidden = vis === 'hidden';
      label.classList.toggle('is-locked', vis === 'locked');
    }
    for (const row of dialog.querySelectorAll<HTMLButtonElement>('.world-map-row')) {
      const id = row.dataset.destination as AtlasLocation | undefined;
      if (!id) continue;
      const vis = destinationVisibility(id);
      row.hidden = vis === 'hidden';
      row.classList.toggle('is-locked', vis === 'locked');
    }

    if (destinationVisibility(selected) === 'hidden') {
      selected = 'tutorial';
    }

    const destination = destinations.find(({ id }) => id === selected)!;
    const current = getLocation();
    const vis = destinationVisibility(destination.id);

    for (const button of buttons) {
      const id = button.dataset.destination;
      button.setAttribute('aria-pressed', String(id === selected));
      button.setAttribute('aria-current', id === current ? 'location' : 'false');
    }
    for (const label of labels) {
      label.toggleAttribute('data-selected', label.dataset.labelFor === selected);
      label.toggleAttribute('data-current', label.dataset.labelFor === current);
    }
    detail.dataset.kind = destination.kind;
    if (vis === 'locked') {
      kind.textContent = `🔒 ${featureLockTooltip(destination.id as MapFeatureId)}`;
    } else {
      kind.textContent = destination.id === current ? `${kindLabels[destination.kind]} · You are here` : kindLabels[destination.kind];
    }
    title.textContent = destination.name;
    description.textContent = vis === 'locked'
      ? `${destination.description} ${featureLockTooltip(destination.id as MapFeatureId)}.`
      : destination.description;

    const wild = isWildMap(destination.id);
    if (wild && vis === 'unlocked' && hasFieldStages(destination.id as WildMapId)) {
      renderFieldStages(destination.id as WildMapId);
      const activeStage = getActiveFieldStage?.() ?? 1;
      const sameLocationAndStage = destination.id === current && selectedStage === activeStage;
      travel.disabled = sameLocationAndStage;
      const stageLabel = formatFieldStageName(destination.name, selectedStage);
      travel.textContent = sameLocationAndStage ? `Currently in ${stageLabel}` : `Travel to ${stageLabel}`;
    } else {
      stagesSection.hidden = true;
      travel.disabled = vis === 'locked' || destination.id === current;
      travel.textContent = vis === 'locked'
        ? 'Locked'
        : destination.id === current
          ? 'Currently here'
          : `Travel to ${destination.name}`;
    }
    renderMonsters(destination.id);
  }

  function showView(view: 'map' | 'list'): void {
    const showMap = view === 'map';
    mapToggle.setAttribute('aria-pressed', String(showMap));
    listToggle.setAttribute('aria-pressed', String(!showMap));
    mapView.hidden = !showMap;
    listView.hidden = showMap;
    if (showMap) {
      requestAnimationFrame(() => applyZoomLayout(zoom));
    }
  }

  function applyZoomLayout(nextZoom: number, anchorX?: number, anchorY?: number): void {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(nextZoom * 100) / 100));
    const baseW = fittedArtWidth();
    const prevW = Math.max(1, art.offsetWidth);
    const prevH = Math.max(1, art.offsetHeight);
    const ax = anchorX ?? viewport.clientWidth / 2;
    const ay = anchorY ?? viewport.clientHeight / 2;
    const relX = (viewport.scrollLeft + ax) / prevW;
    const relY = (viewport.scrollTop + ay) / prevH;

    zoom = clamped;
    if (baseW > 0) {
      art.style.width = `${Math.round(baseW * zoom * 100) / 100}px`;
    } else {
      art.style.width = `${zoom * 100}%`;
    }

    const zoomed = zoom > MIN_ZOOM + 0.005;
    viewport.classList.toggle('is-zoomed', zoomed);
    if (zoomed) {
      const nextW = art.offsetWidth;
      const nextH = art.offsetHeight;
      viewport.scrollLeft = Math.max(0, relX * nextW - ax);
      viewport.scrollTop = Math.max(0, relY * nextH - ay);
    } else {
      viewport.scrollLeft = 0;
      viewport.scrollTop = 0;
    }

    zoomOut.setAttribute('aria-disabled', String(zoom <= MIN_ZOOM + 0.005));
    zoomIn.setAttribute('aria-disabled', String(zoom >= MAX_ZOOM - 0.005));
    fit.setAttribute('aria-disabled', String(zoom <= MIN_ZOOM + 0.005));
    scale.value = `${Math.round(zoom * 100)}%`;
  }

  function stepZoom(direction: 1 | -1): void {
    const next = direction > 0
      ? ZOOM_STEPS.find((s) => s > zoom + 0.05) ?? MAX_ZOOM
      : [...ZOOM_STEPS].reverse().find((s) => s < zoom - 0.05) ?? MIN_ZOOM;
    applyZoomLayout(next);
  }

  function getPinchMetrics(): { dist: number; midX: number; midY: number } | undefined {
    if (activePointers.size < 2) return undefined;
    const [a, b] = [...activePointers.values()];
    const la = toViewportLocal(a.clientX, a.clientY);
    const lb = toViewportLocal(b.clientX, b.clientY);
    return {
      dist: Math.hypot(lb.x - la.x, lb.y - la.y),
      midX: (la.x + lb.x) / 2,
      midY: (la.y + lb.y) / 2,
    };
  }

  function endDrag(): void {
    drag = undefined;
    viewport.classList.remove('is-dragging');
  }

  viewport.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    activePointers.set(event.pointerId, {
      clientX: event.clientX,
      clientY: event.clientY,
      pointerType: event.pointerType,
    });

    if (activePointers.size === 2) {
      endDrag();
      const m = getPinchMetrics();
      if (m && m.dist > 4) {
        pinch = { startDist: m.dist, startZoom: zoom, lastMidX: m.midX, lastMidY: m.midY };
        suppressClick = true;
      }
      return;
    }

    if (activePointers.size === 1 && zoom > MIN_ZOOM + 0.005) {
      const local = toViewportLocal(event.clientX, event.clientY);
      drag = {
        id: event.pointerId,
        localX: local.x,
        localY: local.y,
        left: viewport.scrollLeft,
        top: viewport.scrollTop,
        moved: false,
      };
    }
  });

  viewport.addEventListener('pointermove', (event) => {
    const tracked = activePointers.get(event.pointerId);
    if (tracked) {
      tracked.clientX = event.clientX;
      tracked.clientY = event.clientY;
    }

    if (pinch && activePointers.size >= 2) {
      const m = getPinchMetrics();
      if (!m || m.dist <= 4) return;
      const panDx = m.midX - pinch.lastMidX;
      const panDy = m.midY - pinch.lastMidY;
      pinch.lastMidX = m.midX;
      pinch.lastMidY = m.midY;
      const targetZoom = pinch.startZoom * (m.dist / pinch.startDist);
      applyZoomLayout(targetZoom, m.midX, m.midY);
      if (zoom > MIN_ZOOM + 0.005) {
        viewport.scrollLeft = Math.max(0, viewport.scrollLeft - panDx);
        viewport.scrollTop = Math.max(0, viewport.scrollTop - panDy);
      }
      return;
    }

    if (!drag || event.pointerId !== drag.id) return;
    const local = toViewportLocal(event.clientX, event.clientY);
    const dx = local.x - drag.localX;
    const dy = local.y - drag.localY;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      suppressClick = true;
      if (!viewport.hasPointerCapture(event.pointerId)) {
        try { viewport.setPointerCapture(event.pointerId); } catch { /* synthetic events */ }
      }
      viewport.classList.add('is-dragging');
    }
    viewport.scrollLeft = drag.left - dx;
    viewport.scrollTop = drag.top - dy;
  });

  function onPointerRelease(event: PointerEvent): void {
    const wasTouch = activePointers.get(event.pointerId)?.pointerType === 'touch';
    const wasDragging = drag?.id === event.pointerId && drag.moved;
    const wasPinching = Boolean(pinch);
    activePointers.delete(event.pointerId);

    if (activePointers.size < 2) {
      pinch = undefined;
    }
    if (drag?.id === event.pointerId) {
      endDrag();
    }

    // Double-tap on touch toggles between 100% Fit and 200% zoom at the tap point.
    if (wasTouch && !wasDragging && !wasPinching && activePointers.size === 0 && event.type === 'pointerup') {
      const now = performance.now();
      const local = toViewportLocal(event.clientX, event.clientY);
      if (lastTap && now - lastTap.time < 300 && Math.hypot(local.x - lastTap.x, local.y - lastTap.y) < 28) {
        lastTap = undefined;
        suppressClick = true;
        applyZoomLayout(zoom > MIN_ZOOM + 0.1 ? MIN_ZOOM : 2, local.x, local.y);
      } else {
        lastTap = { time: now, x: local.x, y: local.y };
      }
    }
  }

  viewport.addEventListener('pointerup', onPointerRelease);
  viewport.addEventListener('pointercancel', onPointerRelease);
  viewport.addEventListener('lostpointercapture', () => {
    if (drag) endDrag();
  });
  viewport.addEventListener('click', (event) => {
    if (!suppressClick) return;
    suppressClick = false;
    event.stopPropagation();
    event.preventDefault();
  }, true);

  // Wheel zoom on desktop over the atlas viewport
  viewport.addEventListener('wheel', (event) => {
    if (event.deltaY === 0) return;
    event.preventDefault();
    const local = toViewportLocal(event.clientX, event.clientY);
    const next = event.deltaY < 0
      ? ZOOM_STEPS.find((s) => s > zoom + 0.05) ?? MAX_ZOOM
      : [...ZOOM_STEPS].reverse().find((s) => s < zoom - 0.05) ?? MIN_ZOOM;
    applyZoomLayout(next, local.x, local.y);
  }, { passive: false });

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      if (dialog.open && !mapView.hidden) {
        applyZoomLayout(zoom);
      }
    }).observe(viewport);
  }

  mapToggle.addEventListener('click', () => showView('map'));
  listToggle.addEventListener('click', () => showView('list'));
  zoomIn.addEventListener('click', () => stepZoom(1));
  zoomOut.addEventListener('click', () => stepZoom(-1));
  fit.addEventListener('click', () => applyZoomLayout(MIN_ZOOM));

  function selectLocation(id: AtlasLocation): void {
    selected = id;
    renderSelection();
  }

  for (const button of buttons) {
    button.addEventListener('click', () => selectLocation(button.dataset.destination as AtlasLocation));
  }
  for (const region of regions) {
    region.addEventListener('keydown', (event) => {
      if (event.key === ' ') event.preventDefault();
      if (event.key === 'Enter' && !event.repeat) selectLocation(region.dataset.destination as AtlasLocation);
    });
    region.addEventListener('keyup', (event) => {
      if (event.key === ' ') selectLocation(region.dataset.destination as AtlasLocation);
    });
  }

  function open() {
    if (dialog.open) return;
    selected = defaultSelection();
    showView('map');
    renderSelection();
    highlightArt.setAttribute('href', worldOne.art);
    activePointers.clear();
    pinch = undefined;
    drag = undefined;
    suppressClick = false;
    dialog.showModal();
    applyZoomLayout(MIN_ZOOM);
    requestAnimationFrame(() => applyZoomLayout(MIN_ZOOM));
  }
  opener.addEventListener('click', open);
  find('#travel-close').addEventListener('click', () => dialog.close());
  find('#travel-dummy-test').addEventListener('click', () => {
    if (!isVerifiedAdmin()) return;
    dialog.close();
    if (getLocation() !== 'dummytest') onTravel('dummytest');
  });
  onAdminAccessChange(() => {
    if (dialog.open) renderSelection();
  });
  travel.addEventListener('click', () => {
    if (destinationVisibility(selected) !== 'unlocked') return;
    const staged = isWildMap(selected) && hasFieldStages(selected as WildMapId);
    const activeStage = getActiveFieldStage?.() ?? 1;
    if (selected === getLocation() && (!staged || selectedStage === activeStage)) return;
    // Close synchronously so the loading screen can take focus.
    dialog.close();
    onTravel(selected, staged ? selectedStage : undefined);
  });

  return {
    open,
    dialogId: dialog.id,
    refresh() {
      if (dialog.open) renderSelection();
    },
  };
}
