import type { GridPoint } from './iso';
import type { MapFeature, MapStructure, MapTile, OverworldMap, StructureKind } from './overworld';
import { cellKey, type Cell } from './room';
import type { TownFeature, TownFeatureKind, TownGround, TownLayout, WorkLot } from './town';

const NON_BLOCKING_TOWN_KINDS: ReadonlySet<string> = new Set(['flower-bed']);

export type EditableTownId = 'home' | 'town' | 'steppetown' | 'frostveiltown';

export interface SavedMapItem {
  /** Which rendering/sim layer this item belongs to. */
  layer: 'structure' | 'feature' | 'tile-prop' | 'town-feature';
  kind: string;
  art?: string;
  at: Cell;
  w: number;
  h: number;
  scale?: number;
  facing?: 0 | 1;
  flipped?: boolean;
  stage?: 'small-sprout' | 'large-sprout';
}

export interface SavedTownMarkers {
  plaza?: Cell;
  lots?: WorkLot[];
  labels?: { text: string; at: GridPoint }[];
}

export interface SavedTownLayout {
  version: 1;
  townId: EditableTownId | 'blank';
  size: number;
  /** Row-major ground terrain [gy][gx]. */
  ground: MapTile['ground'][][];
  /** Optional explicit tile variants [gy][gx] (0..3). -1 or omitted uses deterministic hash. */
  variants?: number[][];
  items: SavedMapItem[];
  markers?: SavedTownMarkers;
}

const customLayouts = import.meta.glob<SavedTownLayout>(
  '../../assets/maps/custom/*.json',
  { eager: true, import: 'default' },
);

export function getSavedTownLayout(townId: EditableTownId): SavedTownLayout | undefined {
  const layout = customLayouts[`../../assets/maps/custom/${townId}.json`];
  if (!layout || layout.version !== 1 || !Array.isArray(layout.ground) || !Array.isArray(layout.items)) {
    return undefined;
  }
  return layout;
}

const hashCell = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

function groundAt(layout: SavedTownLayout, gx: number, gy: number, fallback: MapTile['ground'] = 'grass'): MapTile['ground'] {
  return layout.ground[gy]?.[gx] ?? fallback;
}

function variantAt(layout: SavedTownLayout, gx: number, gy: number): number {
  const v = layout.variants?.[gy]?.[gx];
  if (typeof v === 'number' && v >= 0 && v <= 3) return v;
  return hashCell(gx, gy) % 4;
}

/**
 * Apply a saved layout JSON onto an OverworldMap (used by Emberstead, Steppe Town, Frostveil Town).
 * Preserves non-edited metadata (like `plaza`, `farms`, `lots`) unless overridden in `markers`.
 */
export function applySavedOverworldLayout<T extends OverworldMap>(
  base: T,
  saved: SavedTownLayout,
  opts: {
    nonBlockingTileProps?: ReadonlySet<string>;
    waterBlockedCells?: (feature: MapFeature) => Cell[];
    openStructureCells?: (s: MapStructure) => ((dx: number, dy: number) => boolean) | undefined;
  } = {},
): T {
  const N = saved.size;
  const inside = (gx: number, gy: number) => gx >= 0 && gy >= 0 && gx < N && gy < N;
  const structures: MapStructure[] = [];
  const features: MapFeature[] = [];
  const tilePropMap = new Map<string, { prop: MapTile['prop']; flipped?: boolean }>();
  const blocked = new Set<string>();

  for (const item of saved.items) {
    if (item.layer === 'feature') {
      const f: MapFeature = {
        kind: item.kind as MapFeature['kind'],
        at: { gx: item.at.gx, gy: item.at.gy },
        w: item.w,
        h: item.h,
        ...(item.scale !== undefined && item.scale !== 1 ? { scale: item.scale } : {}),
      };
      features.push(f);
      if (opts.waterBlockedCells) {
        for (const c of opts.waterBlockedCells(f)) {
          if (inside(c.gx, c.gy)) blocked.add(cellKey(c));
        }
      }
      continue;
    }

    if (item.layer === 'tile-prop') {
      const k = cellKey(item.at);
      tilePropMap.set(k, { prop: item.kind as MapTile['prop'], flipped: item.flipped });
      if (!opts.nonBlockingTileProps?.has(item.kind) && inside(item.at.gx, item.at.gy)) {
        blocked.add(k);
      }
      continue;
    }

    // Treat both 'structure' and 'town-feature' as MapStructure on OverworldMap towns.
    const kind = (item.kind === 'storage' ? 'storage-house' : item.kind) as StructureKind;
    const s: MapStructure = {
      kind,
      at: { gx: item.at.gx, gy: item.at.gy },
      w: Math.max(1, item.w),
      h: Math.max(1, item.h),
      ...(item.scale !== undefined && item.scale !== 1 ? { scale: item.scale } : {}),
      ...(item.flipped ? { flipped: true } : {}),
      ...(item.facing !== undefined ? { facing: item.facing } : {}),
      ...(item.art ? { art: item.art } : {}),
      ...(item.stage ? { stage: item.stage } : {}),
    };
    structures.push(s);

    const walkable = s.kind === 'crop' || s.kind === 'flower-bed' || s.art === 'wooden-swamp-boardwalk' || s.art === 'glowing-toadstools';
    if (!walkable) {
      const isOpen = opts.openStructureCells?.(s);
      for (let x = s.at.gx; x < s.at.gx + s.w; x++) {
        for (let y = s.at.gy; y < s.at.gy + s.h; y++) {
          if (!inside(x, y)) continue;
          if (isOpen && isOpen(x - s.at.gx, y - s.at.gy)) continue;
          blocked.add(cellKey({ gx: x, gy: y }));
        }
      }
    }
  }

  const tiles: MapTile[] = [];
  const walls: Cell[] = [];
  for (let gy = 0; gy < N; gy++) {
    for (let gx = 0; gx < N; gx++) {
      const k = cellKey({ gx, gy });
      const h = hashCell(gx, gy);
      const tp = tilePropMap.get(k);
      tiles.push({
        gx,
        gy,
        ground: groundAt(saved, gx, gy, 'grass'),
        variant: variantAt(saved, gx, gy),
        flipped: tp?.flipped ?? ((h >> 3) % 2 === 1),
        ...(tp?.prop ? { prop: tp.prop } : {}),
      });
      if (blocked.has(k)) walls.push({ gx, gy });
    }
  }

  return {
    ...base,
    size: N,
    tiles,
    props: blocked,
    features,
    structures,
    labels: saved.markers?.labels ?? base.labels,
    ...('plaza' in base && saved.markers?.plaza ? { plaza: saved.markers.plaza } : {}),
    grid: { bounds: { minGx: 0, maxGx: N - 1, minGy: 0, maxGy: N - 1 }, walls },
  };
}

/**
 * Apply a saved layout JSON onto Lanternhold's TownLayout.
 */
export function applySavedTownLayout(
  base: TownLayout,
  saved: SavedTownLayout,
  waterHelper: {
    pondWater: readonly (readonly [number, number])[];
    bridgeLaneOffset: number;
  },
): TownLayout {
  const N = saved.size;
  const inside = (gx: number, gy: number) => gx >= 0 && gy >= 0 && gx < N && gy < N;
  const ground: TownGround[][] = Array.from({ length: N }, (_, gy) =>
    Array.from({ length: N }, (_, gx) => {
      const g = groundAt(saved, gx, gy, 'grass');
      return g === 'road' || g === 'earth' || g === 'plaza' || g === 'meadow' ? g : 'grass';
    }),
  );

  const features: TownFeature[] = [];
  const blocked = new Set<string>();
  const waterArt = new Set<string>();
  let nextId = 1;

  for (const item of saved.items) {
    const kind = (item.kind === 'storage-house' ? 'storage' : item.kind) as TownFeatureKind;
    const f: TownFeature = {
      id: nextId++,
      kind,
      at: { gx: item.at.gx, gy: item.at.gy },
      w: Math.max(1, item.w),
      h: Math.max(1, item.h),
      ...(item.scale !== undefined && item.scale !== 1 ? { scale: item.scale } : {}),
      ...(item.facing !== undefined ? { facing: item.facing } : {}),
      ...(item.flipped ? { flipped: true } : {}),
    };
    features.push(f);

    if (kind === 'pond') {
      for (const [dx, dy] of waterHelper.pondWater) {
        const c = { gx: f.at.gx + dx, gy: f.at.gy + dy };
        if (inside(c.gx, c.gy)) blocked.add(cellKey(c));
      }
    } else if (kind === 'river' || kind === 'river-bridge') {
      for (let dy = 0; dy < f.h; dy++) {
        for (let dx = 0; dx < f.w; dx++) {
          const c = { gx: f.at.gx + dx, gy: f.at.gy + dy };
          if (!inside(c.gx, c.gy)) continue;
          waterArt.add(cellKey(c));
          const isDeck = kind === 'river-bridge' && dx === waterHelper.bridgeLaneOffset;
          if (dy > 0 && dy < f.h - 1 && !isDeck) blocked.add(cellKey(c));
        }
      }
    } else if (!NON_BLOCKING_TOWN_KINDS.has(kind)) {
      for (let x = f.at.gx; x < f.at.gx + f.w; x++) {
        for (let y = f.at.gy; y < f.at.gy + f.h; y++) {
          if (inside(x, y)) blocked.add(cellKey({ gx: x, gy: y }));
        }
      }
    }
  }

  const lots = saved.markers?.lots ?? base.lots;
  for (const lot of lots) {
    if (lot.kind === 'wood') {
      for (const t of lot.spots) {
        if (inside(t.gx, t.gy)) blocked.add(cellKey(t));
      }
    }
  }

  return { size: N, ground, features, lots, blocked, waterArt };
}
