import { HOME_PIECE_ART, HOME_TERRAIN_ART, type HomePreview } from '../game/HomeView';
import type { OverworldScene } from '../game/OverworldScene';
import type { ProgressionStore } from '../game/save';
import {
  canBuyLot, canTurn, editHome, HOME_CATALOG, HOME_LOTS, HOME_RALLY, HOME_SIZE,
  HOME_TILE_ROWS, homeLotAt, inventoryCount, ownsLot, pieceAt, totalInventoryCount,
  type Facing, type HomeEdit, type HomePiece, type PieceKind,
} from '../sim/home';
import type { Cell } from '../sim/room';

type Tab = 'inventory' | 'shop' | 'lots';
type Filter = 'all' | 'building' | 'fence' | 'tile';
type Mode = 'idle' | 'place' | 'move' | 'delete' | 'expand';

const descriptions: Record<string, string> = {
  'occupied-cell': 'That footprint overlaps another piece on the same layer.',
  'unowned-cell': 'The whole footprint must fit on owned land.',
  'rally-cell': 'Keep the center rally tile open for your troops.',
  'hall-exists': 'Emberstead can have one Main Town Hall.',
  'lot-unavailable': 'Buy a neighboring lot first.',
  'insufficient-marks': 'Earn more Grave Marks in the Crypt.',
  'missing-piece': 'That piece is no longer on the lot.',
  'not-in-inventory': 'Buy this piece in the Shop first.',
};

const ICONS = {
  move: `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2v16M2 10h16M10 2l-2.5 2.5M10 2l2.5 2.5M10 18l-2.5-2.5M10 18l2.5-2.5M2 10l2.5-2.5M2 10l2.5 2.5M18 10l-2.5-2.5M18 10l-2.5 2.5"/></svg>`,
  rotate: `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.5 10a6.5 6.5 0 1 1-1.9-4.6"/><path d="M16.5 2.8v3.6h-3.6"/></svg>`,
  delete: `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5h12M7.5 5.5V3.8c0-.5.4-.8.8-.8h3.4c.4 0 .8.3.8.8v1.7M6 5.5l.7 10.6c0 .5.4.9.9.9h4.8c.5 0 .9-.4.9-.9L14 5.5"/><path d="M8.5 9v4.5M11.5 9v4.5"/></svg>`,
  cancel: `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg>`,
};

function artStyle(kind: PieceKind, facing: Facing = 0): { cls: string; style: string } {
  const tile = HOME_TILE_ROWS[kind];
  const image = tile !== undefined ? HOME_TERRAIN_ART : HOME_PIECE_ART[canTurn(kind) && facing === 1 ? `${kind}-turn` : kind];
  const cls = tile !== undefined ? 'builder-card-art builder-tile-art' : 'builder-card-art';
  const pos = tile !== undefined ? `0 -${tile * 16}px` : 'center';
  return { cls, style: `background-image:url("${image}");background-position:${pos}` };
}

export function mountHomeBuilder(
  root: HTMLElement,
  scene: OverworldScene,
  store: ProgressionStore,
  onClose?: () => void,
) {
  const kinds = Object.keys(HOME_CATALOG) as PieceKind[];
  root.innerHTML = `
    <aside class="builder-sidebar" aria-label="Builder menu">
      <div class="builder-head">
        <div>
          <strong>Builder</strong>
          <small class="builder-marks-pill" id="builder-marks"></small>
        </div>
        <button type="button" class="builder-close" aria-label="Close builder" title="Close builder">×</button>
      </div>
      <nav class="builder-tabs" role="tablist" aria-label="Builder sections">
        <button type="button" role="tab" data-tab="inventory" aria-selected="false">Inventory <span class="builder-badge" id="builder-inv-count">0</span></button>
        <button type="button" role="tab" data-tab="shop" aria-selected="true">Shop</button>
        <button type="button" role="tab" data-tab="lots" aria-selected="false">Lots</button>
      </nav>
      <div class="builder-filters" role="group" aria-label="Filter items">
        <button type="button" data-filter="all" aria-pressed="true">All</button>
        <button type="button" data-filter="building" aria-pressed="false">Buildings</button>
        <button type="button" data-filter="fence" aria-pressed="false">Fences</button>
        <button type="button" data-filter="tile" aria-pressed="false">Tiles</button>
      </div>
      <div class="builder-list" id="builder-list"></div>
      <p class="builder-note" role="status" id="builder-note"></p>
    </aside>
    <div class="builder-floatbar" role="toolbar" aria-label="Builder actions">
      <button type="button" class="float-btn" data-float="move" aria-pressed="false" title="Move placed piece">
        ${ICONS.move}<span>Move</span>
      </button>
      <button type="button" class="float-btn" data-float="rotate" title="Rotate piece (R)" disabled>
        ${ICONS.rotate}<span>Rotate</span>
      </button>
      <button type="button" class="float-btn float-danger" data-float="delete" aria-pressed="false" title="Delete placed piece">
        ${ICONS.delete}<span>Delete</span>
      </button>
      <button type="button" class="float-btn" data-float="cancel" title="Cancel active tool (Esc)" disabled>
        ${ICONS.cancel}<span>Cancel</span>
      </button>
    </div>`;

  const el = <T extends HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const marksEl = el('#builder-marks');
  const invBadge = el('#builder-inv-count');
  const filtersBar = el('.builder-filters');
  const listEl = el('#builder-list');
  const noteEl = el('#builder-note');
  const tabBtns = [...root.querySelectorAll<HTMLButtonElement>('[data-tab]')];
  const filterBtns = [...root.querySelectorAll<HTMLButtonElement>('[data-filter]')];
  const floatBtns = {
    move: el<HTMLButtonElement>('[data-float="move"]'),
    rotate: el<HTMLButtonElement>('[data-float="rotate"]'),
    delete: el<HTMLButtonElement>('[data-float="delete"]'),
    cancel: el<HTMLButtonElement>('[data-float="cancel"]'),
  };

  let active = false;
  let tab: Tab = 'shop';
  let filter: Filter = 'all';
  let mode: Mode = 'idle';
  let placingKind: PieceKind = 'watchtower';
  let facing: Facing = 0;
  let sourceId: number | undefined;
  let hoverCell: Cell | undefined;
  let hoverPieceId: number | undefined;
  let pending = false;
  let message = '';

  function source(): HomePiece | undefined {
    return store.state.home.pieces.find((p) => p.id === sourceId);
  }

  function hoveredPiece(): HomePiece | undefined {
    if (!hoverCell) return undefined;
    const home = store.state.home;
    if (hoverPieceId !== undefined) {
      const hit = home.pieces.find((p) => p.id === hoverPieceId);
      if (hit) return hit;
    }
    return pieceAt(home, hoverCell, false) ?? pieceAt(home, hoverCell, true);
  }

  function clearTool(): void {
    mode = 'idle';
    sourceId = undefined;
    facing = 0;
  }

  function currentPreview(): HomePreview {
    const selected = source();
    const hovered = hoveredPiece();
    const lot = hoverCell && homeLotAt(hoverCell);

    if (mode === 'place' && hoverCell) {
      const res = editHome(store.state, { type: 'place-from-inventory', kind: placingKind, at: hoverCell, facing });
      return {
        grid: true,
        expand: false,
        valid: res.ok,
        cell: hoverCell,
        piece: { kind: placingKind, at: hoverCell, facing },
      };
    }

    if (mode === 'move') {
      if (selected && hoverCell) {
        const res = editHome(store.state, { type: 'move', id: selected.id, at: hoverCell, facing });
        return {
          grid: true,
          expand: false,
          valid: res.ok,
          cell: hoverCell,
          source: selected,
          piece: { kind: selected.kind, at: hoverCell, facing },
        };
      }
      return {
        grid: true,
        expand: false,
        valid: !!hovered,
        cell: hoverCell,
        source: selected ?? hovered,
      };
    }

    if (mode === 'delete') {
      return {
        grid: true,
        expand: false,
        valid: !!hovered,
        remove: !!hovered,
        cell: hoverCell,
        source: hovered,
      };
    }

    if (mode === 'expand') {
      const canExpandHere = !!lot && !ownsLot(lot, store.state.home) && canBuyLot(lot, store.state.home);
      return {
        grid: true,
        expand: true,
        valid: canExpandHere,
        lot: lot && !ownsLot(lot, store.state.home) ? lot.id : undefined,
        cell: hoverCell,
      };
    }

    return {
      grid: true,
      expand: false,
      valid: true,
      cell: hoverCell,
    };
  }

  function renderList(): void {
    const { home, marks } = store.state;
    if (tab === 'lots') {
      const expandActive = mode === 'expand';
      listEl.innerHTML = `
        <div class="builder-lot-banner">
          <span>${home.lots.length + 1} / ${HOME_LOTS.length} lots owned</span>
          <button type="button" class="builder-btn ${expandActive ? 'highlight' : ''}" data-lot-map>
            ${expandActive ? 'Picking on map…' : 'Pick on map'}
          </button>
        </div>
        ${HOME_LOTS.map((lot) => {
          const owned = ownsLot(lot, home);
          const available = canBuyLot(lot, home);
          const affordable = marks >= lot.price;
          const status = owned ? 'Owned' : available ? `${lot.price} Marks` : 'Locked';
          return `
            <div class="builder-card ${owned ? 'is-owned' : ''}">
              <div class="builder-card-info">
                <strong>${lot.name}</strong>
                <small>36 tiles · ${status}</small>
              </div>
              <div class="builder-card-actions">
                ${owned
                  ? '<span class="builder-tag">Owned</span>'
                  : `<button type="button" class="builder-btn highlight" data-buy-lot="${lot.id}" ${!available || !affordable || pending ? 'disabled' : ''}>Buy</button>`}
              </div>
            </div>`;
        }).join('')}`;
      return;
    }

    const visibleKinds = kinds.filter((k) => {
      if (filter !== 'all' && HOME_CATALOG[k].group !== filter) return false;
      if (tab === 'inventory') return inventoryCount(home, k) > 0;
      return true;
    });

    if (!visibleKinds.length) {
      listEl.innerHTML = `<div class="builder-empty">
        <p>${tab === 'inventory' ? 'Your inventory is empty.' : 'No items match this filter.'}</p>
        ${tab === 'inventory' ? '<button type="button" class="builder-btn highlight" data-go-shop>Browse Shop</button>' : ''}
      </div>`;
      return;
    }

    listEl.innerHTML = visibleKinds.map((k) => {
      const def = HOME_CATALOG[k];
      const owned = inventoryCount(home, k);
      const art = artStyle(k, mode === 'place' && placingKind === k ? facing : 0);
      const isPlacingThis = mode === 'place' && placingKind === k;
      const hallOwned = k === 'hall' && (home.pieces.some((p) => p.kind === 'hall') || owned > 0);
      const canBuy = !pending && !hallOwned && marks >= def.cost;
      const meta = [
        `${def.w}×${def.h}`,
        def.recruits ? `+${def.recruits} ${def.recruits === 1 ? 'troop' : 'troops'}` : '',
        tab === 'shop' ? `${def.cost} Marks` : '',
      ].filter(Boolean).join(' · ');

      return `
        <div class="builder-card ${isPlacingThis ? 'is-active' : ''}">
          <span class="${art.cls}" style='${art.style}' aria-hidden="true"></span>
          <div class="builder-card-info">
            <strong>${def.name} ${owned > 0 ? `<span class="builder-count">×${owned}</span>` : ''}</strong>
            <small>${meta}</small>
          </div>
          <div class="builder-card-actions">
            ${owned > 0
              ? `<button type="button" class="builder-btn highlight" data-add="${k}" aria-pressed="${isPlacingThis}" ${pending ? 'disabled' : ''}>${isPlacingThis ? 'Adding' : 'Add'}</button>`
              : ''}
            ${tab === 'shop'
              ? `<button type="button" class="builder-btn ${owned > 0 ? 'builder-btn-sub' : 'highlight'}" data-buy="${k}" ${!canBuy ? 'disabled' : ''} title="${hallOwned ? 'Emberstead can have one Main Town Hall' : `Buy for ${def.cost} Marks`}">${owned > 0 ? `+${def.cost}` : `Buy · ${def.cost}`}</button>`
              : ''}
          </div>
        </div>`;
    }).join('');
  }

  function render(): void {
    root.hidden = !active;
    if (!active) {
      scene.previewHome();
      return;
    }

    const { home, marks } = store.state;
    marksEl.textContent = `${marks} Marks`;
    invBadge.textContent = String(totalInventoryCount(home));

    for (const b of tabBtns) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    filtersBar.hidden = tab === 'lots';
    for (const b of filterBtns) b.setAttribute('aria-pressed', String(b.dataset.filter === filter));

    const selected = source();
    const activeKind = mode === 'place' ? placingKind : mode === 'move' ? selected?.kind : undefined;
    const rotatable = !!activeKind && canTurn(activeKind);

    floatBtns.move.setAttribute('aria-pressed', String(mode === 'move'));
    floatBtns.delete.setAttribute('aria-pressed', String(mode === 'delete'));
    floatBtns.rotate.disabled = pending || !rotatable;
    floatBtns.cancel.disabled = pending || mode === 'idle';
    floatBtns.move.disabled = pending;
    floatBtns.delete.disabled = pending;

    const preview = currentPreview();
    scene.previewHome(preview);

    let hint = message;
    if (!hint) {
      if (mode === 'place') {
        const def = HOME_CATALOG[placingKind];
        if (hoverCell) {
          const check = editHome(store.state, { type: 'place-from-inventory', kind: placingKind, at: hoverCell, facing });
          hint = check.ok ? `Click to place ${def.name}.` : (descriptions[check.reason] ?? 'Choose a valid tile.');
        } else {
          hint = `Move cursor over land to place ${def.name}.`;
        }
      } else if (mode === 'move') {
        hint = selected
          ? `Moving ${HOME_CATALOG[selected.kind].name}. Click a valid destination.`
          : 'Click any placed piece on the map to pick it up.';
      } else if (mode === 'delete') {
        hint = 'Click any placed piece on the map to delete it.';
      } else if (mode === 'expand') {
        hint = 'Click an adjacent dark lot on the map to buy it.';
      } else {
        hint = totalInventoryCount(home) > 0
          ? 'Click Add on an inventory item to place it.'
          : 'Buy a building in the Shop, then click Add to place it.';
      }
    }
    noteEl.textContent = hint;
    renderList();
  }

  async function commitEdit(edit: HomeEdit, successMsg: string, onSuccess?: () => void): Promise<void> {
    if (pending) return;
    pending = true;
    message = '';
    render();
    try {
      const result = await store.commit((p) => editHome(p, edit));
      if (result.ok) {
        message = successMsg;
        onSuccess?.();
      } else {
        message = descriptions[result.reason] ?? 'That action is unavailable.';
      }
    } catch {
      message = 'Couldn’t save the edit. Try again.';
    } finally {
      pending = false;
      render();
    }
  }

  async function handleMapClick(at: Cell, pieceId?: number): Promise<void> {
    if (!active || pending) return;
    hoverCell = at;
    hoverPieceId = pieceId;
    message = '';

    if (mode === 'place') {
      const name = HOME_CATALOG[placingKind].name;
      await commitEdit(
        { type: 'place-from-inventory', kind: placingKind, at, facing },
        `${name} placed.`,
        () => {
          if (inventoryCount(store.state.home, placingKind) <= 0) clearTool();
        },
      );
      return;
    }

    if (mode === 'move') {
      const selected = source();
      if (!selected) {
        const home = store.state.home;
        const piece = (pieceId !== undefined ? home.pieces.find((p) => p.id === pieceId) : undefined)
          ?? pieceAt(home, at, false) ?? pieceAt(home, at, true);
        if (piece) {
          sourceId = piece.id;
          facing = piece.facing;
        } else {
          message = 'Choose a placed piece to move.';
        }
        render();
        return;
      }
      const name = HOME_CATALOG[selected.kind].name;
      await commitEdit({ type: 'move', id: selected.id, at, facing }, `${name} moved.`, () => {
        sourceId = undefined;
        facing = 0;
      });
      return;
    }

    if (mode === 'delete') {
      const home = store.state.home;
      const piece = (pieceId !== undefined ? home.pieces.find((p) => p.id === pieceId) : undefined)
        ?? pieceAt(home, at, false) ?? pieceAt(home, at, true);
      if (!piece) {
        message = 'Choose a placed piece to delete.';
        render();
        return;
      }
      const name = HOME_CATALOG[piece.kind].name;
      await commitEdit({ type: 'remove', id: piece.id }, `${name} removed.`);
      return;
    }

    if (mode === 'expand') {
      const lot = homeLotAt(at);
      if (!lot || ownsLot(lot, store.state.home)) {
        message = 'Select an unowned dark lot.';
        render();
        return;
      }
      await commitEdit({ type: 'expand', lot: lot.id }, `${lot.name} unlocked.`);
    }
  }

  let keyboardCell = HOME_RALLY;
  const deltas: Record<string, [number, number]> = {
    ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1],
  };

  scene.onHomeInput(
    (at, id) => {
      if (!active) return false;
      keyboardCell = at;
      void handleMapClick(at, id);
      return true;
    },
    (event) => {
      if (!active || event.shiftKey) return false;
      if (event.key === 'Escape') {
        if (mode !== 'idle') {
          clearTool();
          message = '';
          render();
          event.preventDefault();
          return true;
        }
        return false;
      }
      if ((event.key === 'r' || event.key === 'R') && !floatBtns.rotate.disabled) {
        facing = facing === 0 ? 1 : 0;
        render();
        event.preventDefault();
        return true;
      }
      const delta = deltas[event.key];
      if (delta) {
        keyboardCell = {
          gx: Math.min(HOME_SIZE - 1, Math.max(0, keyboardCell.gx + delta[0])),
          gy: Math.min(HOME_SIZE - 1, Math.max(0, keyboardCell.gy + delta[1])),
        };
        hoverCell = keyboardCell;
        scene.focusHomeCell(keyboardCell);
        render();
      } else if (event.key === 'Enter' || event.key === ' ') {
        void handleMapClick(keyboardCell);
      } else {
        return false;
      }
      event.preventDefault();
      return true;
    },
    (at, id) => {
      if (!active || pending) return;
      if (hoverCell?.gx === at?.gx && hoverCell?.gy === at?.gy && hoverPieceId === id) return;
      hoverCell = at;
      hoverPieceId = id;
      render();
    },
  );

  el('.builder-close').addEventListener('click', () => {
    clearTool();
    onClose?.();
  });

  for (const b of tabBtns) {
    b.addEventListener('click', () => {
      tab = b.dataset.tab as Tab;
      message = '';
      if (tab !== 'lots' && mode === 'expand') clearTool();
      render();
    });
  }

  for (const b of filterBtns) {
    b.addEventListener('click', () => {
      filter = b.dataset.filter as Filter;
      render();
    });
  }

  listEl.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!target || pending) return;

    if (target.dataset.goShop !== undefined) {
      tab = 'shop';
      message = '';
      render();
      return;
    }

    if (target.dataset.lotMap !== undefined) {
      mode = mode === 'expand' ? 'idle' : 'expand';
      sourceId = undefined;
      message = '';
      render();
      return;
    }

    const lotId = target.dataset.buyLot;
    if (lotId) {
      const lot = HOME_LOTS.find((l) => l.id === lotId);
      if (lot) void commitEdit({ type: 'expand', lot: lot.id }, `${lot.name} unlocked.`);
      return;
    }

    const buyKind = target.dataset.buy as PieceKind | undefined;
    if (buyKind) {
      const name = HOME_CATALOG[buyKind].name;
      void commitEdit({ type: 'buy', kind: buyKind }, `${name} added to inventory.`);
      return;
    }

    const addKind = target.dataset.add as PieceKind | undefined;
    if (addKind) {
      if (mode === 'place' && placingKind === addKind) {
        clearTool();
      } else {
        mode = 'place';
        placingKind = addKind;
        sourceId = undefined;
        facing = 0;
      }
      message = '';
      render();
    }
  });

  floatBtns.move.addEventListener('click', () => {
    if (pending) return;
    mode = mode === 'move' ? 'idle' : 'move';
    sourceId = undefined;
    facing = 0;
    message = '';
    render();
  });

  floatBtns.rotate.addEventListener('click', () => {
    if (pending || floatBtns.rotate.disabled) return;
    facing = facing === 0 ? 1 : 0;
    render();
  });

  floatBtns.delete.addEventListener('click', () => {
    if (pending) return;
    mode = mode === 'delete' ? 'idle' : 'delete';
    sourceId = undefined;
    facing = 0;
    message = '';
    render();
  });

  floatBtns.cancel.addEventListener('click', () => {
    if (pending) return;
    clearTool();
    message = '';
    render();
  });

  store.onChange(() => {
    if (active) render();
  });
  render();

  return (open: boolean) => {
    if (open === active) return;
    active = open;
    message = '';
    clearTool();
    hoverCell = undefined;
    hoverPieceId = undefined;
    if (open) tab = totalInventoryCount(store.state.home) > 0 ? 'inventory' : 'shop';
    render();
  };
}
