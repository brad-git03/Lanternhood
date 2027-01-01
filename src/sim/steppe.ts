// Sunscar Steppe: a seeded 40 × 40 sun-baked savanna, the same size as Emberstead Fields.
// Layered value noise decides where scrub grows (thicker toward the edges), where sandstone
// outcrops break the ground, and where the earth cracks. Two sandy trails cross the map,
// desert oases sit in open ground, and a few weathered ruin sites hold the old archways.
// Open savanna cells away from obstacles are listed as monster spawn spots.
import oasis from '../../assets/maps/sunscar-steppe/water/desert-oasis-pond.json';
import { rng, trail, valueNoise, type FieldsMap } from './fields';
import { seedFromString } from './rng';
import { cellKey, type Cell } from './room';
import type { MapFeature, MapTile } from './overworld';

export const STEPPE_SIZE = 40;
export const STEPPE_ENTRANCE: Cell = { gx: 2, gy: 20 };
const OASIS = oasis.footprint[0];
/** Lowers the scrub field so most of the steppe stays open savanna. */
const SCRUB_SHIFT = 0.12;
/** Scrub field level where dense thornbrush and acacia stands begin. */
const THICKET_AT = 0.58;
/** Rock field level where sandstone boulders gather. */
const ROCKS_AT = 0.7;

/** Scenery that blocks walking. Tall savanna grass is decoration only. */
export const STEPPE_BLOCKING_PROPS = new Set<NonNullable<MapTile['prop']>>([
  'acacia-tree', 'dry-thornbush', 'desert-agave', 'deadwood-stump',
  'sandstone-boulders-a', 'sandstone-boulders-b', 'weathered-sandstone-ruin',
  'ancient-sandstone-archway', 'stone-cairn',
]);

export function generateSteppe(worldSeed: number, size = STEPPE_SIZE): FieldsMap {
  const seed = seedFromString(`${worldSeed}:steppe`);
  const random = rng(seed);
  const broad = valueNoise(size, 9, random);
  const fine = valueNoise(size, 4, random);
  const rockNoise = valueNoise(size, 6, random);
  const crackNoise = valueNoise(size, 7, random);
  const edgeOf = (gx: number, gy: number) => Math.min(gx, gy, size - 1 - gx, size - 1 - gy);
  const scrub = (gx: number, gy: number) => {
    const border = Math.max(0, 1 - edgeOf(gx, gy) / 4) * 0.5;
    return Math.max(0, Math.min(1, 0.7 * broad(gx, gy) + 0.3 * fine(gx, gy) - SCRUB_SHIFT + border));
  };
  const rock = (gx: number, gy: number) => rockNoise(gx, gy) + Math.max(0, 1 - edgeOf(gx, gy) / 4) * 0.25;

  // Trails: one west-to-east from the entrance, one north-to-south.
  const trails = new Set<string>();
  for (const c of trail(size, random, STEPPE_ENTRANCE, true)) trails.add(cellKey(c));
  for (const c of trail(size, random, { gx: 9 + Math.floor(random() * (size - 18)), gy: 0 }, false)) trails.add(cellKey(c));
  const nearTrail = (gx: number, gy: number) =>
    [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => trails.has(cellKey({ gx: gx + dx, gy: gy + dy })));
  const nearEntrance = (gx: number, gy: number) =>
    Math.abs(gx - STEPPE_ENTRANCE.gx) <= 3 && Math.abs(gy - STEPPE_ENTRANCE.gy) <= 3;

  // Oases in open savanna, clear of trails, the entrance and each other.
  const features: MapFeature[] = [];
  const reserved = new Set<string>();
  const water = new Set<string>();
  const areaFree = (gx: number, gy: number, w: number, h: number, pad: number) => {
    for (let x = gx - pad; x < gx + w + pad; x++) for (let y = gy - pad; y < gy + h + pad; y++) {
      const k = cellKey({ gx: x, gy: y });
      if (trails.has(k) || reserved.has(k) || nearEntrance(x, y)) return false;
    }
    return true;
  };
  for (let tries = 0; tries < 200 && features.length < 2; tries++) {
    const gx = 3 + Math.floor(random() * (size - OASIS - 6));
    const gy = 3 + Math.floor(random() * (size - OASIS - 6));
    if (scrub(gx + 3, gy + 3) >= 0.5 || !areaFree(gx, gy, OASIS, OASIS, 1)) continue;
    features.push({ kind: 'oasis', at: { gx, gy }, w: OASIS, h: OASIS });
    for (let x = gx; x < gx + OASIS; x++) for (let y = gy; y < gy + OASIS; y++) reserved.add(cellKey({ gx: x, gy: y }));
    for (const [x, y] of oasis.water) water.add(cellKey({ gx: gx + x, gy: gy + y }));
  }

  // Ruin sites: a weathered archway ringed by broken sandstone and a cairn or two.
  const placed = new Map<string, NonNullable<MapTile['prop']>>();
  // Isolated weathered sandstone ruin & boulders near the entrance clearing for Draven, the Dragonbound.
  if (size >= 30) {
    placed.set(cellKey({ gx: STEPPE_ENTRANCE.gx, gy: STEPPE_ENTRANCE.gy - 4 }), 'sandstone-boulders-a');
    placed.set(cellKey({ gx: STEPPE_ENTRANCE.gx + 1, gy: STEPPE_ENTRANCE.gy - 4 }), 'weathered-sandstone-ruin');
    for (let x = STEPPE_ENTRANCE.gx; x <= STEPPE_ENTRANCE.gx + 2; x++) {
      for (let y = STEPPE_ENTRANCE.gy - 4; y <= STEPPE_ENTRANCE.gy - 3; y++) reserved.add(cellKey({ gx: x, gy: y }));
    }
    // Isolated sandstone rock formation south of the entrance clearing for Takeshi, the Wandering Blade.
    placed.set(cellKey({ gx: STEPPE_ENTRANCE.gx, gy: STEPPE_ENTRANCE.gy + 4 }), 'sandstone-boulders-b');
    placed.set(cellKey({ gx: STEPPE_ENTRANCE.gx + 1, gy: STEPPE_ENTRANCE.gy + 4 }), 'stone-cairn');
    for (let x = STEPPE_ENTRANCE.gx; x <= STEPPE_ENTRANCE.gx + 2; x++) {
      for (let y = STEPPE_ENTRANCE.gy + 3; y <= STEPPE_ENTRANCE.gy + 4; y++) reserved.add(cellKey({ gx: x, gy: y }));
    }
  }
  for (let tries = 0, sites = 0; tries < 200 && sites < 2; tries++) {
    const gx = 4 + Math.floor(random() * (size - 12));
    const gy = 4 + Math.floor(random() * (size - 12));
    if (!areaFree(gx, gy, 5, 5, 1) || scrub(gx + 2, gy + 2) >= THICKET_AT) continue;
    sites++;
    for (let x = gx; x < gx + 5; x++) for (let y = gy; y < gy + 5; y++) reserved.add(cellKey({ gx: x, gy: y }));
    placed.set(cellKey({ gx: gx + 2, gy: gy + 2 }), 'ancient-sandstone-archway');
    const ring: Cell[] = [{ gx, gy }, { gx: gx + 4, gy }, { gx, gy: gy + 4 }, { gx: gx + 4, gy: gy + 4 },
      { gx: gx + 2, gy }, { gx, gy: gy + 2 }, { gx: gx + 4, gy: gy + 2 }, { gx: gx + 2, gy: gy + 4 }];
    for (const c of ring) {
      const roll = random();
      if (roll < 0.45) placed.set(cellKey(c), 'weathered-sandstone-ruin');
      else if (roll < 0.6) placed.set(cellKey(c), 'stone-cairn');
      else if (roll < 0.75) placed.set(cellKey(c), random() < 0.5 ? 'sandstone-boulders-a' : 'sandstone-boulders-b');
    }
  }

  const tiles: MapTile[] = [];
  const props = new Set<string>();
  const walls: Cell[] = [];
  for (let gy = 0; gy < size; gy++) {
    for (let gx = 0; gx < size; gx++) {
      const c = { gx, gy };
      const key = cellKey(c);
      const s = scrub(gx, gy);
      const r = rock(gx, gy);
      const variant = Math.floor(random() * 4);
      const flipped = random() < 0.5;
      const roll = random();
      const pick = random();
      const onTrail = trails.has(key);
      // Golden savanna grass, sandy trails, and cracked red earth around outcrops and scrub.
      const ground: MapTile['ground'] = onTrail ? 'earth'
        : r >= ROCKS_AT - 0.02 || s >= THICKET_AT + 0.1 || crackNoise(gx, gy) > 0.84 ? 'moss' : 'grass';
      let prop = placed.get(key);
      const open = !onTrail && !reserved.has(key) && !nearEntrance(gx, gy);
      if (!prop && open && (gx + gy) % 2 === 0) {
        let chance = r >= ROCKS_AT ? 0.4 : s >= THICKET_AT ? 0.38 + (s - THICKET_AT) * 1.2 : s >= THICKET_AT - 0.12 ? 0.09 : 0.025;
        if (nearTrail(gx, gy)) chance *= 0.3;
        if (roll < chance) {
          if (r >= ROCKS_AT) prop = pick < 0.5 ? 'sandstone-boulders-a' : pick < 0.9 ? 'sandstone-boulders-b' : 'stone-cairn';
          else if (s >= THICKET_AT) prop = pick < 0.4 ? 'dry-thornbush' : pick < 0.75 ? 'acacia-tree' : pick < 0.9 ? 'desert-agave' : 'deadwood-stump';
          else prop = pick < 0.35 ? 'acacia-tree' : pick < 0.55 ? 'desert-agave' : pick < 0.75 ? 'dry-thornbush' : pick < 0.88 ? 'deadwood-stump' : 'stone-cairn';
        }
      }
      // Tall grass tufts sway across the open savanna; they don't block walking.
      if (!prop && !onTrail && !reserved.has(key) && ground === 'grass' && roll > 1 - (0.05 + s * 0.12)) {
        prop = 'tall-savanna-grass';
      }
      const blocks = prop !== undefined && STEPPE_BLOCKING_PROPS.has(prop);
      if (blocks) props.add(key);
      if (blocks || water.has(key)) walls.push(c);
      tiles.push({ ...c, ground, variant, flipped, ...(prop ? { prop } : {}) });
    }
  }
  for (const k of water) props.add(k);

  // Spawn spots: open savanna with no obstacle next to it, away from the entrance.
  const spawnCells: Cell[] = [];
  for (const t of tiles) {
    const k = cellKey(t);
    if (t.ground === 'earth' || props.has(k) || reserved.has(k)) continue;
    if (Math.abs(t.gx - STEPPE_ENTRANCE.gx) + Math.abs(t.gy - STEPPE_ENTRANCE.gy) < 8) continue;
    let clear = true;
    for (let dx = -1; clear && dx <= 1; dx++) for (let dy = -1; clear && dy <= 1; dy++) {
      if (props.has(cellKey({ gx: t.gx + dx, gy: t.gy + dy }))) clear = false;
    }
    if (clear) spawnCells.push({ gx: t.gx, gy: t.gy });
  }

  return {
    id: 'steppe', size, tiles, props, features, spawnCells, entrance: STEPPE_ENTRANCE,
    grid: { bounds: { minGx: 0, maxGx: size - 1, minGy: 0, maxGy: size - 1 }, walls },
  };
}
