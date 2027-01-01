// Frostveil Field: a seeded 40 × 40 frozen tundra, the same size as Emberstead Fields.
// Layered value noise grows snow-laden pine forest on dark permafrost (thicker toward the
// edges, with 4 × 4 dense groves deep inside) and leaves open deep snowfield between.
// Two packed frost trails cross the map; trail braziers and cairns mark their bends and
// crossing, and frost-carved archways straddle straight north–south stretches. Small ruin
// landmarks (a frozen ruin with boulders, a fallen log or a cairn) dot the snowfield, and one
// or two 12 × 12 frozen lakes sit in open ground. Every prop uses its manifest footprint
// (one 64 × 32 cell per tile) and is drawn at its ground anchor, the footprint centre.
import flora from '../../assets/maps/frostveil-tundra/flora/flora.json';
import landmarks from '../../assets/maps/frostveil-tundra/landmarks/landmarks.json';
import lake from '../../assets/maps/frostveil-tundra/water/frozen-ice-lake.json';
import { rng, trail, valueNoise, type FieldsMap } from './fields';
import { seedFromString } from './rng';
import { cellKey, type Cell } from './room';
import type { MapFeature, MapStructure, MapTile } from './overworld';

export const FROSTVEIL_SIZE = 40;
export const FROSTVEIL_ENTRANCE: Cell = { gx: 2, gy: 20 };
/** Forest field level where pine forest (on permafrost) begins. */
const FOREST_AT = 0.56;
/** Forest field level for 4 × 4 dense pine groves. */
const DEEP_AT = 0.68;
const LAKE = lake.footprint[0];

export type FrostveilArt = keyof typeof flora | keyof typeof landmarks;
const FOOTPRINT: Record<string, number[]> = Object.fromEntries(
  Object.entries({ ...flora, ...landmarks }).map(([id, d]) => [id, d.footprint]),
);
/** Scenery art ids are namespaced by map folder (several maps share prop names). */
export const frostveilArt = (id: FrostveilArt) => `frostveil-tundra/${id}`;
/** The archway's walkable centre; its pillars (columns 0 and 3) block. */
const ARCH_OPENING = new Set(landmarks['frost-carved-archway'].centerOpeningTiles.map(([x, y]) => `${x},${y}`));

export function generateFrostveil(worldSeed: number, size = FROSTVEIL_SIZE): FieldsMap {
  const seed = seedFromString(`${worldSeed}:frostveil`);
  const random = rng(seed);
  const broad = valueNoise(size, 8, random);
  const fine = valueNoise(size, 4, random);
  const frost = valueNoise(size, 6, random);
  const edgeOf = (gx: number, gy: number) => Math.min(gx, gy, size - 1 - gx, size - 1 - gy);
  const forest = (gx: number, gy: number) => Math.max(0, Math.min(1,
    0.7 * broad(gx, gy) + 0.3 * fine(gx, gy) - 0.12 + Math.max(0, 1 - edgeOf(gx, gy) / 4) * 0.55));
  const nearEntrance = (gx: number, gy: number) =>
    Math.abs(gx - FROSTVEIL_ENTRANCE.gx) <= 3 && Math.abs(gy - FROSTVEIL_ENTRANCE.gy) <= 3;

  // ---- Trails: west → east from the entrance, and north → south.
  const ew = trail(size, random, FROSTVEIL_ENTRANCE, true);
  const ns = trail(size, random, { gx: 9 + Math.floor(random() * (size - 18)), gy: 0 }, false);
  const trails = new Set<string>([...ew, ...ns].map(cellKey));
  const nearTrail = (gx: number, gy: number, r = 1) => {
    for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) if (trails.has(cellKey({ gx: gx + dx, gy: gy + dy }))) return true;
    return false;
  };

  const structures: MapStructure[] = [];
  const features: MapFeature[] = [];
  const reserved = new Set<string>();
  const blocked = new Set<string>();
  const inside = (gx: number, gy: number) => gx >= 0 && gy >= 0 && gx < size && gy < size;
  const fits = (gx: number, gy: number, w: number, h: number, ok: (c: Cell) => boolean = () => true) => {
    for (let x = gx; x < gx + w; x++) for (let y = gy; y < gy + h; y++) {
      const k = cellKey({ gx: x, gy: y });
      if (!inside(x, y) || reserved.has(k) || trails.has(k) || nearEntrance(x, y) || !ok({ gx: x, gy: y })) return false;
    }
    return true;
  };
  const place = (art: FrostveilArt, gx: number, gy: number, extra: Partial<MapStructure> = {}) => {
    const [w, h] = FOOTPRINT[art];
    for (let x = gx; x < gx + w; x++) for (let y = gy; y < gy + h; y++) {
      const k = cellKey({ gx: x, gy: y });
      reserved.add(k);
      const open = art === 'frost-carved-archway' && ARCH_OPENING.has(`${x - gx},${y - gy}`);
      if (!open) blocked.add(k);
    }
    structures.push({ kind: 'scenery', art: frostveilArt(art), at: { gx, gy }, w, h, ...extra });
  };

  // ---- Abandoned frozen sanctuary beside the entrance clearing for Cedric, the Dawn Sentinel.
  if (size >= 30) {
    place('frozen-stone-ruin', FROSTVEIL_ENTRANCE.gx, FROSTVEIL_ENTRANCE.gy - 5);
    reserved.add(cellKey({ gx: FROSTVEIL_ENTRANCE.gx + 2, gy: FROSTVEIL_ENTRANCE.gy - 3 }));
  }

  // ---- Frozen lake: one in open snowfield, clear of trails and the entrance.
  for (let tries = 0; tries < 300 && features.length < 1; tries++) {
    const gx = 2 + Math.floor(random() * (size - LAKE - 4));
    const gy = 2 + Math.floor(random() * (size - LAKE - 4));
    if (forest(gx + LAKE / 2, gy + LAKE / 2) >= 0.5) continue;
    let ok = true;
    for (let x = gx - 1; ok && x <= gx + LAKE; x++) for (let y = gy - 1; ok && y <= gy + LAKE; y++) {
      if (trails.has(cellKey({ gx: x, gy: y })) || reserved.has(cellKey({ gx: x, gy: y })) || nearEntrance(x, y)) ok = false;
    }
    if (!ok) continue;
    features.push({ kind: 'ice-lake', at: { gx, gy }, w: LAKE, h: LAKE });
    for (let x = gx; x < gx + LAKE; x++) for (let y = gy; y < gy + LAKE; y++) reserved.add(cellKey({ gx: x, gy: y }));
    // The ice is walkable; only the open water hole blocks.
    for (const [x, y] of lake.water) blocked.add(cellKey({ gx: gx + x, gy: gy + y }));
  }

  // ---- Frost-carved archway straddling a straight north–south trail stretch.
  let arches = 0;
  for (let i = 4; i < ns.length - 4 && arches < 1; i++) {
    const c = ns[i];
    const next = ns[i + 1];
    if (next.gx !== c.gx || next.gy !== c.gy + 1 || Math.abs(c.gy - FROSTVEIL_ENTRANCE.gy) < 6) continue;
    if (ns[i - 1].gx !== c.gx || ns[i + 2]?.gx !== c.gx) continue;
    const at = { gx: c.gx - 1, gy: c.gy };
    const pillarsFree = [[0, 0], [0, 1], [3, 0], [3, 1]].every(([dx, dy]) => fits(at.gx + dx, at.gy + dy, 1, 1));
    const openingFree = [[2, 0], [2, 1]].every(([dx, dy]) => !reserved.has(cellKey({ gx: at.gx + dx, gy: at.gy + dy })));
    if (!pillarsFree || !openingFree) continue;
    place('frost-carved-archway', at.gx, at.gy);
    arches++;
    i += 18;
  }

  // ---- Trail braziers and cairns at bends (sparingly) and beside the crossing.
  const beside = (c: Cell, art: FrostveilArt) => {
    for (const [dx, dy] of [[1, 1], [-2, -2], [1, -2], [-2, 1], [2, 0], [-3, 0], [0, 2], [0, -3]]) {
      if (fits(c.gx + dx, c.gy + dy, 2, 2, (q) => !nearTrail(q.gx, q.gy, 0))) { place(art, c.gx + dx, c.gy + dy); return true; }
    }
    return false;
  };
  const crossing = ew.find((c) => ns.some((n) => n.gx === c.gx && n.gy === c.gy));
  if (crossing) beside(crossing, 'trail-brazier');
  let bends = 0;
  for (const path of [ew, ns]) {
    for (let i = 1; i < path.length; i++) {
      const sidestep = path[i].gx === path[i - 1].gx && path[i].gy !== path[i - 1].gy && path === ew
        || path[i].gy === path[i - 1].gy && path[i].gx !== path[i - 1].gx && path === ns;
      if (!sidestep || nearEntrance(path[i].gx, path[i].gy)) continue;
      if (bends++ % 3 !== 0) continue;
      beside(path[i], bends % 2 === 0 ? 'stone-cairn' : 'trail-brazier');
    }
  }

  // ---- Ruin landmarks on the snowfield: a frozen ruin with boulders, a log or a cairn.
  for (let tries = 0, sites = 0; tries < 400 && sites < 2; tries++) {
    const gx = 3 + Math.floor(random() * (size - 8));
    const gy = 3 + Math.floor(random() * (size - 8));
    if (forest(gx, gy) >= FOREST_AT || nearTrail(gx, gy, 3) || !fits(gx, gy, 2, 2)) continue;
    place('frozen-stone-ruin', gx, gy);
    sites++;
    const around: [FrostveilArt, number, number][] = [
      ['snow-capped-boulder-a', 3, 0], ['snow-capped-boulder-b', -3, 1], ['frost-rimed-fallen-log', -1, 3],
      ['stone-cairn', 1, -3], ['frozen-stone-ruin', 3, 3], ['snow-capped-boulder-b', -3, -2],
    ];
    for (const [art, dx, dy] of around) {
      const [w, h] = FOOTPRINT[art];
      if (random() < 0.55 && fits(gx + dx, gy + dy, w, h, (q) => !nearTrail(q.gx, q.gy, 1))) place(art, gx + dx, gy + dy, { flipped: random() < 0.5 });
    }
  }

  // ---- Forest, scrub and scattered snowfield props.
  for (let gy = 0; gy < size; gy++) for (let gx = 0; gx < size; gx++) {
    const roll = random();
    const pick = random();
    const flipped = random() < 0.5;
    const f = forest(gx + 1, gy + 1);
    const clear = (q: Cell) => !nearTrail(q.gx, q.gy, 1);
    if (f >= DEEP_AT && roll < 0.3 && fits(gx, gy, 4, 4, clear)) { place('dense-pine-grove', gx, gy, { flipped }); continue; }
    if (f >= FOREST_AT) {
      if (roll < 0.34 + (f - FOREST_AT) && fits(gx, gy, 2, 2, clear)) {
        place(pick < 0.82 ? 'snow-laden-pine' : 'frost-bitten-dead-tree', gx, gy, { flipped });
      }
      continue;
    }
    if (f >= FOREST_AT - 0.12) {
      if (roll < 0.06 && fits(gx, gy, 2, 2, clear)) place(pick < 0.6 ? 'snow-laden-pine' : 'snow-capped-scrub', gx, gy, { flipped });
      continue;
    }
    if (roll < 0.012 && fits(gx, gy, 2, 2, clear)) {
      place(pick < 0.35 ? 'frost-bitten-dead-tree' : pick < 0.7 ? 'snow-capped-scrub' : pick < 0.85 ? 'snow-capped-boulder-a' : 'snow-capped-boulder-b', gx, gy, { flipped });
    } else if (roll > 0.9985 && fits(gx, gy, 4, 2, clear)) {
      place('frost-rimed-fallen-log', gx, gy);
    }
  }

  // ---- Tiles: deep snowfield, packed trail, and permafrost under the forest.
  const tiles: MapTile[] = [];
  const props = new Set<string>(blocked);
  const walls: Cell[] = [];
  for (let gy = 0; gy < size; gy++) for (let gx = 0; gx < size; gx++) {
    const key = cellKey({ gx, gy });
    const ground: MapTile['ground'] = trails.has(key) ? 'earth'
      : forest(gx, gy) >= FOREST_AT - 0.04 || frost(gx, gy) > 0.82 ? 'moss' : 'grass';
    if (props.has(key)) walls.push({ gx, gy });
    tiles.push({ gx, gy, ground, variant: Math.floor(random() * 4), flipped: random() < 0.5 });
  }

  // Spawn spots: open snowfield, nothing blocking around it, reachable, ≥ 8 steps from the entrance.
  const isBlocked = (c: Cell) => props.has(cellKey(c));
  const reachable = new Set<string>([cellKey(FROSTVEIL_ENTRANCE)]);
  const queue: Cell[] = [FROSTVEIL_ENTRANCE];
  for (let i = 0; i < queue.length; i++) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = { gx: queue[i].gx + dx, gy: queue[i].gy + dy };
      const k = cellKey(n);
      if (!inside(n.gx, n.gy) || reachable.has(k) || isBlocked(n)) continue;
      reachable.add(k);
      queue.push(n);
    }
  }
  const spawnCells: Cell[] = [];
  for (const t of tiles) {
    const k = cellKey(t);
    if (t.ground !== 'grass' || !reachable.has(k) || reserved.has(k)) continue;
    if (Math.abs(t.gx - FROSTVEIL_ENTRANCE.gx) + Math.abs(t.gy - FROSTVEIL_ENTRANCE.gy) < 8) continue;
    let open = true;
    for (let dx = -1; open && dx <= 1; dx++) {
      for (let dy = -1; open && dy <= 1; dy++) {
        const gx = t.gx + dx, gy = t.gy + dy;
        if (!inside(gx, gy) || isBlocked({ gx, gy })) open = false;
      }
    }
    if (open) spawnCells.push({ gx: t.gx, gy: t.gy });
  }

  return {
    id: 'frostveil', size, tiles, props, features, structures, spawnCells, entrance: FROSTVEIL_ENTRANCE,
    grid: { bounds: { minGx: 0, maxGx: size - 1, minGy: 0, maxGy: size - 1 }, walls },
  };
}
