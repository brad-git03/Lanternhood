import townTiles from '../../assets/maps/lanternhold/tileset-detail.png';
import storageIdle from '../../assets/buildings/storage-house/storage-house-idle.png';
import pondUrl from '../../assets/maps/water-features/woodland-pond.png';
import riverBridge from '../../assets/generated/town/river-bridge.png';
import riverStraight from '../../assets/generated/town/river-straight.png';
import { HOME_PIECE_ART } from '../game/HomeView';
import type { OverworldScene } from '../game/OverworldScene';
import type { ProgressionStore } from '../game/save';
import type { TownPreview } from '../game/TownView';
import type { Cell } from '../sim/room';
import { TOWN_CATALOG, type TownFeature, type TownFeatureKind, type TownGround } from '../sim/town';
import {
  ASSET_SCALE_STEP, clampFootprint, clampScale, editTown, MAX_ASSET_SCALE, MAX_FOOTPRINT,
  MIN_ASSET_SCALE, MIN_FOOTPRINT, resolveTownLayout, townCellChecks, townFeatureAt, type TownEdit,
} from '../sim/townBuilder';

const propUrls = import.meta.glob<string>('../../assets/maps/*/props-detail/*.png', { eager: true, import: 'default', query: '?url' });
const PROP_ART: Record<string, string> = Object.fromEntries(
  Object.entries(propUrls).map(([p, u]) => [p.split('/').pop()!.replace('.png', ''), u]),
);

type Filter = 'all' | 'building' | 'prop' | 'fence' | 'water' | 'ground';
type Mode = 'idle' | 'place' | 'paint' | 'move' | 'resize' | 'delete';

const GROUND_ITEMS: { id: TownGround; name: string; row: number }[] = [
  { id: 'road', name: 'Cobble Road', row: 0 },
  { id: 'grass', name: 'Meadow Grass', row: 1 },
  { id: 'earth', name: 'Dirt Path', row: 2 },
];

const ICONS = {
  move: `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2v16M2 10h16M10 2l-2.5 2.5M10 2l2.5 2.5M10 18l-2.5-2.5M10 18l2.5-2.5M2 10l2.5-2.5M2 10l2.5 2.5M18 10l-2.5-2.5M18 10l-2.5 2.5"/></svg>`,
  resize: `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8V3h5M17 12v5h-5M3 3l5.5 5.5M17 17l-5.5-5.5"/></svg>`,
  rotate: `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.5 10a6.5 6.5 0 1 1-1.9-4.6"/><path d="M16.5 2.8v3.6h-3.6"/></svg>`,
  delete: `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5h12M7.5 5.5V3.8c0-.5.4-.8.8-.8h3.4c.4 0 .8.3.8.8v1.7M6 5.5l.7 10.6c0 .5.4.9.9.9h4.8c.5 0 .9-.4.9-.9L14 5.5"/><path d="M8.5 9v4.5M11.5 9v4.5"/></svg>`,
  cancel: `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg>`,
};

const ERROR_TEXT: Record<string, string> = {
  'occupied-cell': 'One or more tiles are occupied by another asset.',
  'out-of-bounds': 'That footprint extends outside Lanternhold.',
  'missing-piece': 'That asset is no longer on the map.',
};

function artForKind(kind: TownFeatureKind, facing: 0 | 1 = 0): string {
  if (kind === 'storage') return storageIdle;
  if (kind === 'pond') return pondUrl;
  if (kind === 'river') return riverStraight;
  if (kind === 'river-bridge') return riverBridge;
  if (kind === 'wood-fence' || kind === 'stone-fence') {
    return HOME_PIECE_ART[facing === 1 ? `${kind}-turn` : kind] ?? '';
  }
  if (HOME_PIECE_ART[kind]) return HOME_PIECE_ART[kind];
  return PROP_ART[kind] ?? '';
}

export function mountTownBuilder(
  root: HTMLElement,
  scene: OverworldScene,
  store: ProgressionStore,
  onClose?: () => void,
) {
  const kinds = Object.keys(TOWN_CATALOG) as TownFeatureKind[];
  root.innerHTML = `
    <aside class="builder-sidebar" aria-label="Lanternhold admin builder">
      <div class="builder-head">
        <div>
          <strong>Admin Builder</strong>
          <small class="builder-marks-pill">Lanternhold</small>
        </div>
        <button type="button" class="builder-close" aria-label="Close admin builder" title="Close builder">×</button>
      </div>
      <div class="builder-filters" role="group" aria-label="Filter assets">
        <button type="button" data-filter="all" aria-pressed="true">All</button>
        <button type="button" data-filter="building" aria-pressed="false">Buildings</button>
        <button type="button" data-filter="prop" aria-pressed="false">Props</button>
        <button type="button" data-filter="fence" aria-pressed="false">Fences</button>
        <button type="button" data-filter="ground" aria-pressed="false">Terrain</button>
      </div>
      <div class="builder-resize-panel" id="tb-resize-panel" hidden>
        <div class="tb-resize-head">
          <strong id="tb-sel-name">Selected Asset</strong>
          <small id="tb-sel-coords"></small>
        </div>
        <div class="tb-resize-row">
          <span>Scale</span>
          <div class="tb-steppers">
            <button type="button" class="builder-btn" data-scale="-1" aria-label="Decrease scale">−</button>
            <b id="tb-scale-val">1×</b>
            <button type="button" class="builder-btn" data-scale="1" aria-label="Increase scale">+</button>
            <button type="button" class="builder-btn builder-btn-sub" data-scale="reset">1×</button>
          </div>
        </div>
        <div class="tb-resize-row">
          <span>Tiles (W×H)</span>
          <div class="tb-steppers">
            <button type="button" class="builder-btn" data-dim="w-" aria-label="Decrease width">W−</button>
            <b id="tb-w-val">1</b>
            <button type="button" class="builder-btn" data-dim="w+" aria-label="Increase width">W+</button>
            <button type="button" class="builder-btn" data-dim="h-" aria-label="Decrease height">H−</button>
            <b id="tb-h-val">1</b>
            <button type="button" class="builder-btn" data-dim="h+" aria-label="Increase height">H+</button>
          </div>
        </div>
      </div>
      <div class="builder-list" id="tb-list"></div>
      <div class="tb-admin-actions">
        <button type="button" class="builder-btn" id="tb-export">Export JSON</button>
        <button type="button" class="builder-btn builder-btn-sub" id="tb-reset">Reset Map</button>
      </div>
      <p class="builder-note" role="status" id="tb-note"></p>
    </aside>
    <div class="builder-floatbar" role="toolbar" aria-label="Admin builder actions">
      <button type="button" class="float-btn" data-float="move" aria-pressed="false" title="Move or drag placed asset">
        ${ICONS.move}<span>Move</span>
      </button>
      <button type="button" class="float-btn" data-float="resize" aria-pressed="false" title="Select and resize asset">
        ${ICONS.resize}<span>Resize</span>
      </button>
      <button type="button" class="float-btn" data-float="rotate" title="Rotate or flip asset (R)" disabled>
        ${ICONS.rotate}<span>Turn</span>
      </button>
      <button type="button" class="float-btn float-danger" data-float="delete" aria-pressed="false" title="Delete placed asset">
        ${ICONS.delete}<span>Delete</span>
      </button>
      <button type="button" class="float-btn" data-float="cancel" title="Cancel active tool (Esc)" disabled>
        ${ICONS.cancel}<span>Cancel</span>
      </button>
    </div>`;

  const el = <T extends HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const listEl = el('#tb-list');
  const noteEl = el('#tb-note');
  const resizePanel = el('#tb-resize-panel');
  const selNameEl = el('#tb-sel-name');
  const selCoordsEl = el('#tb-sel-coords');
  const scaleValEl = el('#tb-scale-val');
  const wValEl = el('#tb-w-val');
  const hValEl = el('#tb-h-val');
  const filterBtns = [...root.querySelectorAll<HTMLButtonElement>('[data-filter]')];
  const floatBtns = {
    move: el<HTMLButtonElement>('[data-float="move"]'),
    resize: el<HTMLButtonElement>('[data-float="resize"]'),
    rotate: el<HTMLButtonElement>('[data-float="rotate"]'),
    delete: el<HTMLButtonElement>('[data-float="delete"]'),
    cancel: el<HTMLButtonElement>('[data-float="cancel"]'),
  };

  let active = false;
  let filter: Filter = 'all';
  let mode: Mode = 'idle';
  let placingKind: TownFeatureKind = 'cottage';
  let placingW = 1;
  let placingH = 1;
  let placingScale = 1;
  let facing: 0 | 1 = 0;
  let flipped = false;
  let paintGround: TownGround = 'road';
  let brushSize = 1;
  let selectedId: number | undefined;
  let hoverCell: Cell | undefined;
  let hoverFeatureId: number | undefined;
  let pending = false;
  let message = '';

  function layout() {
    return resolveTownLayout(store.state.town.customLayout);
  }

  function selectedFeature(): TownFeature | undefined {
    if (selectedId === undefined) return undefined;
    return layout().features.find((f) => f.id === selectedId);
  }

  function hoveredFeature(): TownFeature | undefined {
    if (!hoverCell) return undefined;
    const current = layout();
    if (hoverFeatureId !== undefined) {
      const hit = current.features.find((f) => f.id === hoverFeatureId);
      if (hit) return hit;
    }
    return townFeatureAt(current, hoverCell);
  }

  function clearTool(): void {
    mode = 'idle';
    selectedId = undefined;
    facing = 0;
    flipped = false;
  }

  function currentPreview(): TownPreview {
    const current = layout();
    const selected = selectedFeature();
    const hovered = hoveredFeature();

    if (mode === 'place' && hoverCell) {
      const checks = townCellChecks(current, hoverCell, placingW, placingH, { kind: placingKind });
      return {
        grid: true,
        valid: checks.every((c) => c.ok),
        cell: hoverCell,
        feature: { kind: placingKind, at: hoverCell, w: placingW, h: placingH, scale: placingScale, facing, flipped },
      };
    }

    if (mode === 'paint' && hoverCell) {
      return {
        grid: true,
        valid: true,
        cell: hoverCell,
        ground: paintGround,
        brushSize,
      };
    }

    if (mode === 'move') {
      if (selected && hoverCell) {
        const checks = townCellChecks(current, hoverCell, selected.w, selected.h, {
          ignoreId: selected.id,
          kind: selected.kind,
        });
        return {
          grid: true,
          valid: checks.every((c) => c.ok),
          cell: hoverCell,
          source: selected,
          feature: {
            kind: selected.kind,
            at: hoverCell,
            w: selected.w,
            h: selected.h,
            scale: selected.scale,
            facing,
            flipped,
          },
        };
      }
      return {
        grid: true,
        valid: !!hovered,
        cell: hoverCell,
        source: selected ?? hovered,
      };
    }

    if (mode === 'resize') {
      const target = selected ?? hovered;
      return {
        grid: true,
        valid: !!target,
        cell: hoverCell,
        source: target,
      };
    }

    if (mode === 'delete') {
      return {
        grid: true,
        valid: !!hovered,
        remove: !!hovered,
        cell: hoverCell,
        source: hovered,
      };
    }

    return { grid: true, valid: true, cell: hoverCell, source: selected };
  }

  function renderResizePanel(): void {
    const selected = selectedFeature();
    const isPlace = mode === 'place';
    const show = isPlace || (!!selected && (mode === 'resize' || mode === 'move' || mode === 'idle'));
    resizePanel.hidden = !show;
    if (!show) return;

    if (isPlace) {
      selNameEl.textContent = `Placing: ${TOWN_CATALOG[placingKind].name}`;
      selCoordsEl.textContent = hoverCell ? `(${hoverCell.gx}, ${hoverCell.gy})` : 'Hover map';
      scaleValEl.textContent = `${placingScale}×`;
      wValEl.textContent = String(placingW);
      hValEl.textContent = String(placingH);
    } else if (selected) {
      selNameEl.textContent = TOWN_CATALOG[selected.kind].name;
      selCoordsEl.textContent = `(${selected.at.gx}, ${selected.at.gy})`;
      scaleValEl.textContent = `${selected.scale ?? 1}×`;
      wValEl.textContent = String(selected.w);
      hValEl.textContent = String(selected.h);
    }
  }

  function renderList(): void {
    if (filter === 'ground') {
      listEl.innerHTML = GROUND_ITEMS.map((g) => {
        const activePaint = mode === 'paint' && paintGround === g.id;
        return `
          <div class="builder-card ${activePaint ? 'is-active' : ''}">
            <span class="builder-card-art builder-tile-art" style='background-image:url("${townTiles}");background-position:0 -${g.row * 16}px' aria-hidden="true"></span>
            <div class="builder-card-info">
              <strong>${g.name}</strong>
              <small>${brushSize}×${brushSize} brush</small>
            </div>
            <div class="builder-card-actions">
              <button type="button" class="builder-btn highlight" data-paint="${g.id}" aria-pressed="${activePaint}">${activePaint ? 'Painting' : 'Paint'}</button>
            </div>
          </div>`;
      }).join('');
      return;
    }

    const visibleKinds = kinds.filter((k) => filter === 'all' || TOWN_CATALOG[k].group === filter);
    listEl.innerHTML = visibleKinds.map((k) => {
      const def = TOWN_CATALOG[k];
      const activePlace = mode === 'place' && placingKind === k;
      const art = artForKind(k, activePlace ? facing : 0);
      return `
        <div class="builder-card ${activePlace ? 'is-active' : ''}">
          <span class="builder-card-art" style='background-image:url("${art}");background-position:center' aria-hidden="true"></span>
          <div class="builder-card-info">
            <strong>${def.name}</strong>
            <small>${def.w}×${def.h} tiles</small>
          </div>
          <div class="builder-card-actions">
            <button type="button" class="builder-btn highlight" data-add="${k}" aria-pressed="${activePlace}">${activePlace ? 'Adding' : 'Add'}</button>
          </div>
        </div>`;
    }).join('');
  }

  function render(): void {
    root.hidden = !active;
    scene.setTownBuilding(active);
    if (!active) {
      scene.previewTown(undefined);
      return;
    }

    for (const b of filterBtns) b.setAttribute('aria-pressed', String(b.dataset.filter === filter));
    const selected = selectedFeature();
    const activeKind = mode === 'place' ? placingKind : selected?.kind;
    const turnable = !!activeKind && (TOWN_CATALOG[activeKind].group === 'fence' || TOWN_CATALOG[activeKind].group === 'prop');

    floatBtns.move.setAttribute('aria-pressed', String(mode === 'move'));
    floatBtns.resize.setAttribute('aria-pressed', String(mode === 'resize'));
    floatBtns.delete.setAttribute('aria-pressed', String(mode === 'delete'));
    floatBtns.rotate.disabled = pending || !turnable;
    floatBtns.cancel.disabled = pending || mode === 'idle';
    floatBtns.move.disabled = pending;
    floatBtns.resize.disabled = pending;
    floatBtns.delete.disabled = pending;

    const preview = currentPreview();
    scene.previewTown(preview);
    renderResizePanel();

    let hint = message;
    if (!hint) {
      if (mode === 'place') {
        hint = `Click to place ${TOWN_CATALOG[placingKind].name} (${placingW}×${placingH}, ${placingScale}×).`;
      } else if (mode === 'paint') {
        hint = `Click tiles to paint ${paintGround}.`;
      } else if (mode === 'move') {
        hint = selected
          ? `Holding ${TOWN_CATALOG[selected.kind].name} (${selected.w}×${selected.h}). Hover or drag to see occupied tiles.`
          : 'Click or drag any asset on Lanternhold to move it.';
      } else if (mode === 'resize') {
        hint = selected
          ? `Resizing ${TOWN_CATALOG[selected.kind].name}. Use Scale & Tiles controls on the left.`
          : 'Click any placed asset to select and resize it.';
      } else if (mode === 'delete') {
        hint = 'Click any placed asset on Lanternhold to delete it.';
      } else {
        hint = 'Pick an asset to Add, or choose Move / Resize / Delete below.';
      }
    }
    noteEl.textContent = hint;
    renderList();
  }

  async function commitEdit(edit: TownEdit, successMsg: string, onSuccess?: () => void): Promise<void> {
    if (pending) return;
    pending = true;
    message = '';
    render();
    try {
      const result = await store.commit((p) => editTown(p, edit));
      if (result.ok) {
        message = successMsg;
        onSuccess?.();
      } else {
        message = ERROR_TEXT[result.reason] ?? 'Could not apply that edit.';
      }
    } catch {
      message = 'Failed to save map edit.';
    } finally {
      pending = false;
      render();
    }
  }

  async function handleMapClick(at: Cell, featureId?: number): Promise<void> {
    if (!active || pending) return;
    hoverCell = at;
    hoverFeatureId = featureId;
    message = '';

    if (mode === 'place') {
      await commitEdit(
        { type: 'place', kind: placingKind, at, w: placingW, h: placingH, facing, flipped, scale: placingScale },
        `Placed ${TOWN_CATALOG[placingKind].name}.`,
      );
      return;
    }

    if (mode === 'paint') {
      await commitEdit({ type: 'paint-ground', ground: paintGround, at, size: brushSize }, `Painted ${paintGround}.`);
      return;
    }

    if (mode === 'move') {
      const selected = selectedFeature();
      if (!selected) {
        const target = hoveredFeature();
        if (!target || target.id === undefined) {
          message = 'Click an asset to pick it up.';
          render();
          return;
        }
        selectedId = target.id;
        facing = target.facing ?? 0;
        flipped = !!target.flipped;
        render();
        return;
      }
      await commitEdit(
        { type: 'move', id: selected.id!, at, facing, flipped },
        `Moved ${TOWN_CATALOG[selected.kind].name}.`,
        () => { selectedId = undefined; },
      );
      return;
    }

    if (mode === 'resize') {
      const target = hoveredFeature();
      if (!target || target.id === undefined) {
        message = 'Click an asset to select it for resizing.';
        render();
        return;
      }
      selectedId = target.id;
      facing = target.facing ?? 0;
      flipped = !!target.flipped;
      render();
      return;
    }

    if (mode === 'delete') {
      const target = hoveredFeature();
      if (!target || target.id === undefined) {
        message = 'Click an asset to delete it.';
        render();
        return;
      }
      await commitEdit(
        { type: 'remove', id: target.id },
        `Deleted ${TOWN_CATALOG[target.kind].name}.`,
        () => { if (selectedId === target.id) selectedId = undefined; },
      );
    }
  }

  async function handleDragDrop(at: Cell): Promise<void> {
    if (!active || pending || mode !== 'move') return;
    const selected = selectedFeature();
    if (!selected || selected.id === undefined) return;
    hoverCell = at;
    await commitEdit(
      { type: 'move', id: selected.id, at, facing, flipped },
      `Moved ${TOWN_CATALOG[selected.kind].name}.`,
      () => { selectedId = undefined; },
    );
  }

  function handleKey(event: KeyboardEvent): boolean {
    if (!active) return false;
    if (event.key === 'Escape') {
      if (mode === 'idle' && selectedId === undefined) return false;
      clearTool();
      message = 'Cancelled.';
      render();
      return true;
    }
    if ((event.key === 'r' || event.key === 'R') && !floatBtns.rotate.disabled) {
      facing = facing === 0 ? 1 : 0;
      flipped = !flipped;
      render();
      return true;
    }
    return false;
  }

  scene.onTownInput(
    (c, fid) => { void handleMapClick(c, fid); },
    handleKey,
    (c, fid) => {
      if (!active) return;
      hoverCell = c;
      hoverFeatureId = fid;
      scene.previewTown(currentPreview());
    },
    (c) => { void handleDragDrop(c); },
    () => mode === 'move',
  );

  root.querySelector('.builder-close')!.addEventListener('click', () => {
    clearTool();
    onClose?.();
  });

  for (const b of filterBtns) {
    b.addEventListener('click', () => {
      filter = b.dataset.filter as Filter;
      render();
    });
  }

  listEl.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!btn || pending) return;
    message = '';
    if (btn.dataset.add) {
      const kind = btn.dataset.add as TownFeatureKind;
      const def = TOWN_CATALOG[kind];
      mode = 'place';
      placingKind = kind;
      placingW = def.w;
      placingH = def.h;
      placingScale = 1;
      selectedId = undefined;
      facing = 0;
      flipped = false;
      render();
    } else if (btn.dataset.paint) {
      mode = 'paint';
      paintGround = btn.dataset.paint as TownGround;
      selectedId = undefined;
      render();
    }
  });

  resizePanel.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!btn || pending) return;
    const selected = selectedFeature();

    if (btn.dataset.scale) {
      const delta = btn.dataset.scale;
      if (mode === 'place') {
        placingScale = delta === 'reset' ? 1 : clampScale(placingScale + Number(delta) * ASSET_SCALE_STEP);
        render();
        return;
      }
      if (selected?.id !== undefined) {
        const nextScale = delta === 'reset' ? 1 : clampScale((selected.scale ?? 1) + Number(delta) * ASSET_SCALE_STEP);
        if (nextScale < MIN_ASSET_SCALE || nextScale > MAX_ASSET_SCALE) return;
        void commitEdit({ type: 'resize', id: selected.id, scale: nextScale }, `Scale set to ${nextScale}×.`);
      }
    } else if (btn.dataset.dim) {
      const d = btn.dataset.dim;
      const dw = d === 'w+' ? 1 : d === 'w-' ? -1 : 0;
      const dh = d === 'h+' ? 1 : d === 'h-' ? -1 : 0;
      if (mode === 'place') {
        placingW = clampFootprint(placingW + dw, placingW);
        placingH = clampFootprint(placingH + dh, placingH);
        render();
        return;
      }
      if (selected?.id !== undefined) {
        const nextW = Math.min(MAX_FOOTPRINT, Math.max(MIN_FOOTPRINT, selected.w + dw));
        const nextH = Math.min(MAX_FOOTPRINT, Math.max(MIN_FOOTPRINT, selected.h + dh));
        void commitEdit({ type: 'resize', id: selected.id, w: nextW, h: nextH }, `Footprint set to ${nextW}×${nextH}.`);
      }
    }
  });

  el('#tb-export').addEventListener('click', async () => {
    const json = JSON.stringify(store.state.town.customLayout ?? { features: layout().features }, null, 2);
    try {
      await navigator.clipboard.writeText(json);
      message = 'Copied Lanternhold layout JSON to clipboard.';
    } catch {
      message = 'Layout JSON logged to browser console.';
      console.info(json);
    }
    render();
  });

  el('#tb-reset').addEventListener('click', () => {
    clearTool();
    void commitEdit({ type: 'reset' }, 'Reset Lanternhold to default layout.');
  });

  floatBtns.move.addEventListener('click', () => {
    mode = mode === 'move' ? 'idle' : 'move';
    selectedId = undefined;
    message = '';
    render();
  });
  floatBtns.resize.addEventListener('click', () => {
    mode = mode === 'resize' ? 'idle' : 'resize';
    message = '';
    render();
  });
  floatBtns.rotate.addEventListener('click', () => {
    if (floatBtns.rotate.disabled) return;
    facing = facing === 0 ? 1 : 0;
    flipped = !flipped;
    render();
  });
  floatBtns.delete.addEventListener('click', () => {
    mode = mode === 'delete' ? 'idle' : 'delete';
    selectedId = undefined;
    message = '';
    render();
  });
  floatBtns.cancel.addEventListener('click', () => {
    clearTool();
    message = 'Cancelled.';
    render();
  });

  store.onChange(() => { if (active) render(); });

  return (show: boolean) => {
    active = show;
    if (!show) clearTool();
    render();
  };
}
