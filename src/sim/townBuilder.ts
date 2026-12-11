import waterCells from '../../assets/generated/town/water-cells.json';
import type { Applied, Progression, Rejection } from './progression';
import { cellKey, type Cell } from './room';
import {
  BRIDGE_LANE_GX, TOWN, TOWN_CATALOG, TOWN_SIZE, WORK_LOTS,
  type TownFeature, type TownFeatureKind, type TownGround, type TownLayout, type WorkLot,
} from './town';

export interface TownLayoutOverride {
  ground?: TownGround[][];
  features?: TownFeature[];
  nextId?: number;
}

export type TownEdit =
  | { type: 'place'; kind: TownFeatureKind; at: Cell; w?: number; h?: number; facing?: 0 | 1; flipped?: boolean; scale?: number }
  | { type: 'paint-ground'; ground: TownGround; at: Cell; size?: number }
  | { type: 'move'; id: number; at: Cell; facing?: 0 | 1; flipped?: boolean }
  | { type: 'resize'; id: number; w?: number; h?: number; scale?: number }
  | { type: 'remove'; id: number }
  | { type: 'reset' };

export interface TownCellCheck {
  cell: Cell;
  ok: boolean;
  reason?: 'out-of-bounds' | 'occupied';
}

export const MIN_ASSET_SCALE = 0.5;
export const MAX_ASSET_SCALE = 2.5;
export const ASSET_SCALE_STEP = 0.25;
export const MIN_FOOTPRINT = 1;
export const MAX_FOOTPRINT = 8;

const isWaterKind = (kind: TownFeatureKind) => TOWN_CATALOG[kind].group === 'water';

export function clampScale(scale: number | undefined): number {
  if (typeof scale !== 'number' || !Number.isFinite(scale)) return 1;
  return Math.round(Math.min(MAX_ASSET_SCALE, Math.max(MIN_ASSET_SCALE, scale)) * 100) / 100;
}

export function clampFootprint(n: number | undefined, fallback: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  return Math.min(MAX_FOOTPRINT, Math.max(MIN_FOOTPRINT, Math.round(n)));
}

export function townFootprint(at: Cell, w: number, h: number): Cell[] {
  const cells: Cell[] = [];
  for (let y = at.gy; y < at.gy + h; y++) {
    for (let x = at.gx; x < at.gx + w; x++) {
      cells.push({ gx: x, gy: y });
    }
  }
  return cells;
}

export function rebuildTownSets(features: readonly TownFeature[], lots: readonly WorkLot[] = WORK_LOTS): {
  blocked: Set<string>;
  waterArt: Set<string>;
} {
  const blocked = new Set<string>();
  const waterArt = new Set<string>();

  for (const f of features) {
    if (f.kind === 'river' || f.kind === 'river-bridge') {
      const bridgeGx = f.kind === 'river-bridge' ? f.at.gx + (BRIDGE_LANE_GX % 8) : -1;
      for (let x = f.at.gx; x < f.at.gx + f.w && x < TOWN_SIZE; x++) {
        for (let y = f.at.gy; y < f.at.gy + f.h && y < TOWN_SIZE; y++) {
          if (x < 0 || y < 0) continue;
          waterArt.add(cellKey({ gx: x, gy: y }));
          const deck = f.kind === 'river-bridge' && x === bridgeGx;
          if (y > f.at.gy && y < f.at.gy + f.h - 1 && !deck) {
            blocked.add(cellKey({ gx: x, gy: y }));
          }
        }
      }
      continue;
    }
    if (f.kind === 'pond') {
      for (const [wx, wy] of waterCells.pond.water) {
        const gx = f.at.gx + Math.round((wx * f.w) / 6);
        const gy = f.at.gy + Math.round((wy * f.h) / 6);
        if (gx >= 0 && gy >= 0 && gx < TOWN_SIZE && gy < TOWN_SIZE) {
          blocked.add(cellKey({ gx, gy }));
        }
      }
      continue;
    }
    for (const c of townFootprint(f.at, f.w, f.h)) {
      if (c.gx >= 0 && c.gy >= 0 && c.gx < TOWN_SIZE && c.gy < TOWN_SIZE) {
        blocked.add(cellKey(c));
      }
    }
  }

  for (const lot of lots) {
    if (lot.kind === 'wood') {
      for (const t of lot.spots) blocked.add(cellKey(t));
    }
  }

  return { blocked, waterArt };
}

export function resolveTownLayout(override?: TownLayoutOverride): TownLayout {
  if (!override?.features && !override?.ground) return TOWN;
  const ground = override.ground
    ? override.ground.map((row) => [...row])
    : TOWN.ground.map((row) => [...row]);
  const features = (override.features ?? TOWN.features).map((f, idx) => ({
    ...f,
    id: f.id ?? idx + 1,
    at: { ...f.at },
  }));
  const { blocked, waterArt } = rebuildTownSets(features, WORK_LOTS);
  return {
    size: TOWN_SIZE,
    ground,
    features,
    lots: WORK_LOTS,
    blocked,
    waterArt,
  };
}

export function townFeatureAt(layout: TownLayout, cell: Cell): TownFeature | undefined {
  for (let i = layout.features.length - 1; i >= 0; i--) {
    const f = layout.features[i];
    if (cell.gx >= f.at.gx && cell.gx < f.at.gx + f.w && cell.gy >= f.at.gy && cell.gy < f.at.gy + f.h) {
      return f;
    }
  }
  return undefined;
}

export function townCellChecks(
  layout: TownLayout,
  at: Cell,
  w: number,
  h: number,
  options: { ignoreId?: number; kind?: TownFeatureKind } = {},
): TownCellCheck[] {
  const water = options.kind ? isWaterKind(options.kind) : false;
  const occupiedKeys = new Set<string>();

  for (const f of layout.features) {
    if (f.id !== undefined && f.id === options.ignoreId) continue;
    if (water !== isWaterKind(f.kind)) continue;
    for (const c of townFootprint(f.at, f.w, f.h)) {
      occupiedKeys.add(cellKey(c));
    }
  }

  return townFootprint(at, w, h).map((cell) => {
    if (cell.gx < 0 || cell.gy < 0 || cell.gx >= layout.size || cell.gy >= layout.size) {
      return { cell, ok: false, reason: 'out-of-bounds' };
    }
    if (occupiedKeys.has(cellKey(cell))) {
      return { cell, ok: false, reason: 'occupied' };
    }
    return { cell, ok: true };
  });
}

function ensureEditable(override?: TownLayoutOverride): {
  ground: TownGround[][];
  features: TownFeature[];
  nextId: number;
} {
  const ground = (override?.ground ?? TOWN.ground).map((row) => [...row]);
  const features = (override?.features ?? TOWN.features).map((f, idx) => ({
    ...f,
    id: f.id ?? idx + 1,
    at: { ...f.at },
  }));
  const maxId = features.reduce((m, f) => Math.max(m, f.id ?? 0), 0);
  return { ground, features, nextId: Math.max(override?.nextId ?? 1, maxId + 1) };
}

export function editTown(p: Progression, edit: TownEdit): Applied | Rejection {
  if (edit.type === 'reset') {
    const { customLayout: _, ...restTown } = p.town;
    return { ok: true, state: { ...p, town: restTown } };
  }

  const currentLayout = resolveTownLayout(p.town.customLayout);
  const { ground, features, nextId } = ensureEditable(p.town.customLayout);

  if (edit.type === 'paint-ground') {
    const size = Math.max(1, Math.min(4, Math.round(edit.size ?? 1)));
    let painted = false;
    for (const c of townFootprint(edit.at, size, size)) {
      if (c.gx >= 0 && c.gy >= 0 && c.gx < TOWN_SIZE && c.gy < TOWN_SIZE) {
        ground[c.gy][c.gx] = edit.ground;
        painted = true;
      }
    }
    if (!painted) return { ok: false, reason: 'out-of-bounds' };
    return {
      ok: true,
      state: { ...p, town: { ...p.town, customLayout: { ground, features, nextId } } },
    };
  }

  if (edit.type === 'place') {
    const def = TOWN_CATALOG[edit.kind];
    if (!def) return { ok: false, reason: 'invalid-piece' };
    const w = clampFootprint(edit.w, def.w);
    const h = clampFootprint(edit.h, def.h);
    const checks = townCellChecks(currentLayout, edit.at, w, h, { kind: edit.kind });
    const bad = checks.find((c) => !c.ok);
    if (bad) return { ok: false, reason: bad.reason === 'out-of-bounds' ? 'out-of-bounds' : 'occupied-cell' };
    const feature: TownFeature = {
      id: nextId,
      kind: edit.kind,
      at: { gx: edit.at.gx, gy: edit.at.gy },
      w,
      h,
      ...(edit.scale !== undefined && clampScale(edit.scale) !== 1 ? { scale: clampScale(edit.scale) } : {}),
      ...(edit.facing !== undefined ? { facing: edit.facing } : {}),
      ...(edit.flipped !== undefined ? { flipped: edit.flipped } : {}),
    };
    return {
      ok: true,
      state: {
        ...p,
        town: { ...p.town, customLayout: { ground, features: [...features, feature], nextId: nextId + 1 } },
      },
    };
  }

  const idx = features.findIndex((f) => f.id === edit.id);
  if (idx < 0) return { ok: false, reason: 'missing-piece' };
  const target = features[idx];

  if (edit.type === 'remove') {
    return {
      ok: true,
      state: {
        ...p,
        town: {
          ...p.town,
          customLayout: { ground, features: features.filter((f) => f.id !== edit.id), nextId },
        },
      },
    };
  }

  if (edit.type === 'move') {
    const checks = townCellChecks(currentLayout, edit.at, target.w, target.h, {
      ignoreId: target.id,
      kind: target.kind,
    });
    const bad = checks.find((c) => !c.ok);
    if (bad) return { ok: false, reason: bad.reason === 'out-of-bounds' ? 'out-of-bounds' : 'occupied-cell' };
    const updated: TownFeature = {
      ...target,
      at: { gx: edit.at.gx, gy: edit.at.gy },
      ...(edit.facing !== undefined ? { facing: edit.facing } : {}),
      ...(edit.flipped !== undefined ? { flipped: edit.flipped } : {}),
    };
    const nextFeatures = features.map((f, i) => (i === idx ? updated : f));
    return {
      ok: true,
      state: { ...p, town: { ...p.town, customLayout: { ground, features: nextFeatures, nextId } } },
    };
  }

  if (edit.type === 'resize') {
    const w = clampFootprint(edit.w, target.w);
    const h = clampFootprint(edit.h, target.h);
    const scale = edit.scale !== undefined ? clampScale(edit.scale) : target.scale;
    const checks = townCellChecks(currentLayout, target.at, w, h, {
      ignoreId: target.id,
      kind: target.kind,
    });
    const bad = checks.find((c) => !c.ok);
    if (bad) return { ok: false, reason: bad.reason === 'out-of-bounds' ? 'out-of-bounds' : 'occupied-cell' };
    const updated: TownFeature = {
      ...target,
      w,
      h,
      ...(scale !== undefined && scale !== 1 ? { scale } : {}),
    };
    if (scale === 1) delete updated.scale;
    const nextFeatures = features.map((f, i) => (i === idx ? updated : f));
    return {
      ok: true,
      state: { ...p, town: { ...p.town, customLayout: { ground, features: nextFeatures, nextId } } },
    };
  }

  return { ok: false, reason: 'invalid-edit' };
}

export function normalizeTownOverride(raw: unknown): TownLayoutOverride | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<TownLayoutOverride>;
  const validGround = (g: unknown): g is TownGround => g === 'road' || g === 'grass' || g === 'earth';
  const ground = Array.isArray(r.ground) && r.ground.length === TOWN_SIZE &&
    r.ground.every((row) => Array.isArray(row) && row.length === TOWN_SIZE && row.every(validGround))
    ? r.ground.map((row) => [...row])
    : undefined;
  const features = Array.isArray(r.features)
    ? r.features
        .filter((f): f is TownFeature =>
          !!f && typeof f === 'object' &&
          typeof f.kind === 'string' && Object.hasOwn(TOWN_CATALOG, f.kind) &&
          !!f.at && Number.isInteger(f.at.gx) && Number.isInteger(f.at.gy))
        .map((f, idx) => ({
          id: typeof f.id === 'number' && Number.isInteger(f.id) && f.id > 0 ? f.id : idx + 1,
          kind: f.kind,
          at: { gx: f.at.gx, gy: f.at.gy },
          w: clampFootprint(f.w, TOWN_CATALOG[f.kind].w),
          h: clampFootprint(f.h, TOWN_CATALOG[f.kind].h),
          ...(typeof f.scale === 'number' && clampScale(f.scale) !== 1 ? { scale: clampScale(f.scale) } : {}),
          ...(f.facing === 0 || f.facing === 1 ? { facing: f.facing } : {}),
          ...(typeof f.flipped === 'boolean' ? { flipped: f.flipped } : {}),
        }))
    : undefined;
  if (!ground && !features) return undefined;
  const maxId = (features ?? []).reduce((m, f) => Math.max(m, f.id ?? 0), 0);
  const nextId = typeof r.nextId === 'number' && Number.isInteger(r.nextId) && r.nextId > maxId ? r.nextId : maxId + 1;
  return { ...(ground ? { ground } : {}), ...(features ? { features } : {}), nextId };
}
