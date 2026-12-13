// Tutorial Field: a compact 24 × 24 Emberstead-style beginner clearing (smaller than
// Emberstead Home Village's 36 × 36). Reuses Emberstead Fields' grass/earth/forest tileset,
// oaks/pines, and woodland pond, with a wide-open meadow center and super-weak starter monsters.
import waterCells from '../../assets/generated/town/water-cells.json';
import { rng, trail, type FieldsMap } from './fields';
import { seedFromString } from './rng';
import { cellKey, type Cell } from './room';
import type { MapFeature, MapTile } from './overworld';

export const TUTORIAL_FIELD_SIZE = 24;
export const TUTORIAL_FIELD_ENTRANCE: Cell = { gx: 2, gy: 12 };
const POND_SIZE = 6;

export function generateTutorialField(worldSeed: number): FieldsMap {
  const size = TUTORIAL_FIELD_SIZE;
  const random = rng(seedFromString(`tutorial-field:${worldSeed}`));
  const features: MapFeature[] = [];
  const blocked = new Set<string>();
  const pondArea = new Set<string>();
  const pathCells = new Set<string>();

  // Gentle dirt trail from the west entrance across the clearing.
  for (const c of trail(size, random, { gx: 0, gy: TUTORIAL_FIELD_ENTRANCE.gy }, true)) {
    for (const dy of [0, 1]) {
      const gy = Math.max(2, Math.min(size - 3, c.gy + dy));
      pathCells.add(cellKey({ gx: c.gx, gy }));
    }
  }

  // One cozy woodland pond tucked in the northeast corner, well clear of the entrance and trail.
  const pondX = 15;
  const pondY = 3;
  features.push({ kind: 'pond', at: { gx: pondX, gy: pondY }, w: POND_SIZE, h: POND_SIZE });
  for (let dy = 0; dy < POND_SIZE; dy++) {
    for (let dx = 0; dx < POND_SIZE; dx++) {
      pondArea.add(cellKey({ gx: pondX + dx, gy: pondY + dy }));
    }
  }
  for (const [dx, dy] of waterCells.pond.water) {
    blocked.add(cellKey({ gx: pondX + dx, gy: pondY + dy }));
  }

  const nearEntrance = (gx: number, gy: number) =>
    Math.hypot(gx - TUTORIAL_FIELD_ENTRANCE.gx, gy - TUTORIAL_FIELD_ENTRANCE.gy) < 3.5;

  const tiles: MapTile[] = [];
  const props = new Set<string>();
  const walls: Cell[] = [];

  for (let gy = 0; gy < size; gy++) {
    for (let gx = 0; gx < size; gx++) {
      const c = { gx, gy };
      const key = cellKey(c);
      const edge = Math.min(gx, gy, size - 1 - gx, size - 1 - gy);
      const variant = Math.floor(random() * 4);
      const flipped = random() < 0.5;
      const onTrail = pathCells.has(key);
      const isBorder = edge === 0 || (edge === 1 && random() < 0.72);
      const ground: MapTile['ground'] = onTrail ? 'earth' : isBorder ? 'moss' : 'grass';

      let prop: MapTile['prop'];
      const free = !blocked.has(key) && !onTrail && !pondArea.has(key) && !nearEntrance(gx, gy);
      if (free) {
        if (edge === 0 && ((gx + gy) % 2 === 0 || random() < 0.55)) {
          prop = random() < 0.7 ? 'pine' : 'oak';
        } else if (edge === 1 && random() < 0.35) {
          prop = random() < 0.6 ? 'pine' : 'oak';
        } else if (edge >= 2 && edge <= 4 && (gx + gy) % 2 === 0 && random() < 0.04) {
          prop = 'oak';
        }
      }

      if (prop) props.add(key);
      if (prop || blocked.has(key)) walls.push(c);
      tiles.push({ ...c, ground, variant, flipped, ...(prop ? { prop } : {}) });
    }
  }
  for (const k of blocked) props.add(k);

  // Open clearing spawn spots at least 4 tiles from the entrance with clear 3×3 surroundings.
  const spawnCells: Cell[] = [];
  for (const t of tiles) {
    if (t.ground !== 'grass' || props.has(cellKey(t)) || pondArea.has(cellKey(t))) continue;
    if (Math.hypot(t.gx - TUTORIAL_FIELD_ENTRANCE.gx, t.gy - TUTORIAL_FIELD_ENTRANCE.gy) < 4) continue;
    let clear = true;
    for (let dx = -1; clear && dx <= 1; dx++) {
      for (let dy = -1; clear && dy <= 1; dy++) {
        if (props.has(cellKey({ gx: t.gx + dx, gy: t.gy + dy }))) clear = false;
      }
    }
    if (clear) spawnCells.push({ gx: t.gx, gy: t.gy });
  }

  return {
    id: 'tutorial',
    size,
    tiles,
    props,
    features,
    spawnCells,
    entrance: TUTORIAL_FIELD_ENTRANCE,
    grid: { bounds: { minGx: 0, maxGx: size - 1, minGy: 0, maxGy: size - 1 }, walls },
  };
}
