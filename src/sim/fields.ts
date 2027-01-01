// Emberstead Fields: a large seeded wilderness of open meadows and woods, with no
// buildings and no fences. Layered value noise decides where woods grow (thicker toward
// the map's edges); dirt trails wind across; woodland ponds sit in the meadows. Open
// meadow cells away from trees are listed as spawn spots for monsters to be added later.
import waterCells from '../../assets/generated/town/water-cells.json';
import { nextRandom, seedFromString } from './rng';
import { cellKey, type Cell } from './room';
import type { MapFeature, MapTile, OverworldMap, WildMapId } from './overworld';

/** Matches Gloamroot Forest (40 × 40). */
export const FIELDS_SIZE = 40;
export const FIELDS_ENTRANCE: Cell = { gx: 2, gy: 20 };
const POND = 6;
/** Lowers the woods field so roughly 60% of the map is open meadow. */
const WOODS_SHIFT = 0.14;
/** Woods field level where dense forest (and forest floor) begins. */
const FOREST_AT = 0.56;

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => { const r = nextRandom(s); s = r.state; return r.value; };
}

/** Smooth value noise on a lattice of the given spacing. */
export function valueNoise(size: number, spacing: number, random: () => number): (gx: number, gy: number) => number {
  const n = Math.ceil(size / spacing) + 2;
  const lattice = Array.from({ length: n * n }, () => random());
  const at = (x: number, y: number) => lattice[y * n + x];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  return (gx, gy) => {
    const x = gx / spacing, y = gy / spacing;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const tx = smooth(x - x0), ty = smooth(y - y0);
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
    return a + (b - a) * ty;
  };
}

/** A meandering trail from one edge to the opposite one. */
export function trail(size: number, random: () => number, start: Cell, alongX: boolean): Cell[] {
  const out: Cell[] = [];
  let { gx, gy } = start;
  let drift = 0;
  while (alongX ? gx < size : gy < size) {
    out.push({ gx, gy });
    if (random() < 0.35) {
      drift = Math.max(-1, Math.min(1, drift + (random() < 0.5 ? -1 : 1)));
      if (alongX) gy = Math.max(3, Math.min(size - 4, gy + drift)); else gx = Math.max(3, Math.min(size - 4, gx + drift));
      out.push({ gx, gy });
    }
    if (alongX) gx++; else gy++;
  }
  return out;
}

export interface FieldsMap extends OverworldMap {
  id: WildMapId;
  /** Open meadow cells, clear of trees and water, for monster spawns. */
  spawnCells: Cell[];
  entrance: Cell;
  storyField?: {
    earlySpawns: Cell[];
    sanctuarySpawns: Cell[];
    lairSpawns: Cell[];
    lairTrailhead: Cell;
    bossSpawn: Cell;
    bossApproach: Cell;
  };
}

export function generateFields(worldSeed: number, size = FIELDS_SIZE): FieldsMap {
  const seed = seedFromString(`${worldSeed}:fields`);
  const random = rng(seed);
  const broad = valueNoise(size, 8, random);
  const fine = valueNoise(size, 4, random);
  const soil = valueNoise(size, 5, random);
  const woods = (gx: number, gy: number) => {
    const edge = Math.min(gx, gy, size - 1 - gx, size - 1 - gy);
    const border = Math.max(0, 1 - edge / 4) * 0.55;
    // Shifted down so open meadow dominates; woods form groves and a ring at the edges.
    return Math.max(0, Math.min(1, 0.7 * broad(gx, gy) + 0.3 * fine(gx, gy) - WOODS_SHIFT + border));
  };

  // Trails: one west-to-east from the entrance, one north-to-south, crossing the meadows.
  const trails = new Set<string>();
  for (const c of trail(size, random, FIELDS_ENTRANCE, true)) trails.add(cellKey(c));
  for (const c of trail(size, random, { gx: 8 + Math.floor(random() * (size - 16)), gy: 0 }, false)) trails.add(cellKey(c));
  const nearTrail = (gx: number, gy: number) =>
    [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => trails.has(cellKey({ gx: gx + dx, gy: gy + dy })));
  const nearEntrance = (gx: number, gy: number) => Math.abs(gx - FIELDS_ENTRANCE.gx) <= 3 && Math.abs(gy - FIELDS_ENTRANCE.gy) <= 3;

  // Ponds in open meadow, clear of trails, the entrance and each other.
  const features: MapFeature[] = [];
  const pondArea = new Set<string>();
  const blocked = new Set<string>();
  for (let tries = 0; tries < 200 && features.length < 3; tries++) {
    const gx = 2 + Math.floor(random() * (size - POND - 4));
    const gy = 2 + Math.floor(random() * (size - POND - 4));
    let ok = woods(gx + 3, gy + 3) < 0.5;
    for (let x = gx - 1; ok && x <= gx + POND; x++) for (let y = gy - 1; ok && y <= gy + POND; y++) {
      if (trails.has(cellKey({ gx: x, gy: y })) || pondArea.has(cellKey({ gx: x, gy: y })) || nearEntrance(x, y)) ok = false;
    }
    if (!ok) continue;
    features.push({ kind: 'pond', at: { gx, gy }, w: POND, h: POND });
    for (let x = gx; x < gx + POND; x++) for (let y = gy; y < gy + POND; y++) pondArea.add(cellKey({ gx: x, gy: y }));
    for (const [x, y] of waterCells.pond.water) blocked.add(cellKey({ gx: gx + x, gy: gy + y }));
  }

  const tiles: MapTile[] = [];
  const props = new Set<string>();
  const walls: Cell[] = [];
  for (let gy = 0; gy < size; gy++) {
    for (let gx = 0; gx < size; gx++) {
      const c = { gx, gy };
      const key = cellKey(c);
      const f = woods(gx, gy);
      const variant = Math.floor(random() * 4);
      const flipped = random() < 0.5;
      const roll = random();
      const onTrail = trails.has(key);
      // Ragnor's packed-earth training clearing sits within the entrance buffer.
      const trainingGround = gx >= 3 && gx <= 5 && gy >= 17 && gy <= 18;
      // Meadow grass, bare earth patches, and darker forest floor under the woods.
      const ground: MapTile['ground'] = onTrail || trainingGround ? 'earth' : f >= FOREST_AT - 0.03 ? 'moss' : soil(gx, gy) > 0.84 ? 'earth' : 'grass';
      let prop: MapTile['prop'];
      const free = !onTrail && !pondArea.has(key) && !nearEntrance(gx, gy) && (gx + gy) % 2 === 0;
      if (free) {
        let chance = f >= FOREST_AT ? 0.5 + (f - FOREST_AT) * 1.4 : f >= FOREST_AT - 0.12 ? 0.1 : 0.015;
        if (nearTrail(gx, gy)) chance *= 0.3;
        if (roll < chance) {
          const pick = random();
          prop = f >= FOREST_AT ? (pick < 0.62 ? 'pine' : 'grove') : (pick < 0.6 ? 'oak' : 'pine');
        }
      }
      if (prop) props.add(key);
      if (prop || blocked.has(key)) walls.push(c);
      tiles.push({ ...c, ground, variant, flipped, ...(prop ? { prop } : {}) });
    }
  }
  for (const k of blocked) props.add(k);

  // Spawn spots: open meadow with no tree or water next to it, away from the entrance.
  const spawnCells: Cell[] = [];
  for (const t of tiles) {
    if (t.ground !== 'grass' || props.has(cellKey(t)) || pondArea.has(cellKey(t))) continue;
    if (Math.abs(t.gx - FIELDS_ENTRANCE.gx) + Math.abs(t.gy - FIELDS_ENTRANCE.gy) < 8) continue;
    let clear = true;
    for (let dx = -1; clear && dx <= 1; dx++) for (let dy = -1; clear && dy <= 1; dy++) {
      if (props.has(cellKey({ gx: t.gx + dx, gy: t.gy + dy }))) clear = false;
    }
    if (clear) spawnCells.push({ gx: t.gx, gy: t.gy });
  }

  return {
    id: 'fields', size, tiles, props, features, spawnCells, entrance: FIELDS_ENTRANCE,
    grid: { bounds: { minGx: 0, maxGx: size - 1, minGy: 0, maxGy: size - 1 }, walls },
  };
}
