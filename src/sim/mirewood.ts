// Mirewood Fen: a seeded 40 × 40 swamp forest, the same size as Emberstead Fields.
// Layered value noise floods low ground into shallow bog (impassable, except on boardwalks)
// and grows a canopy of gnarled willows and mangrove thickets that thickens toward the edges.
// Two muddy peat trails cross the fen, laid on wooden boardwalks wherever they meet the bog,
// with lantern posts along the way. Reeds fringe the water, toadstools glow under the trees,
// and overgrown archways, sunken idols and mossy boulders mark old ruins. Open moss cells
// reachable from the entrance are listed as monster spawn spots.
import flora from '../../assets/maps/mirewood-fen/flora/flora.json';
import landmarks from '../../assets/maps/mirewood-fen/landmarks/landmarks.json';
import { rng, valueNoise, type FieldsMap } from './fields';
import { seedFromString } from './rng';
import { cellKey, type Cell } from './room';
import type { MapStructure, MapTile } from './overworld';

export const MIREWOOD_SIZE = 40;
export const MIREWOOD_ENTRANCE: Cell = { gx: 2, gy: 20 };
/** Bog field level where ground floods into shallow bog. */
const BOG_AT = 0.59;
/** Canopy field level where dense swamp woods begin. */
const WOODS_AT = 0.55;

export type MirewoodArt = keyof typeof flora | keyof typeof landmarks;
const MANIFEST: Record<string, { footprint: number[] }> = { ...flora, ...landmarks };

/**
 * Cells each scenery piece actually blocks, as offsets inside its footprint. The manifests'
 * footprints are clearance reservations: a willow's roots only fill its centre cell, and the
 * archway only blocks its two pillars (anchors one cell either side of centre along gx).
 */
const BLOCKS: Record<MirewoodArt, 'all' | 'none' | [number, number][]> = {
  'gnarled-swamp-tree': [[1, 1]],
  'mangrove-thicket': 'all',
  'cattail-reed-clump': 'all',
  'glowing-toadstools': 'none',
  'mossy-rotting-log': 'all',
  'moss-draped-boulder-a': 'all',
  'moss-draped-boulder-b': 'all',
  'sunken-stone-idol': [[1, 1]],
  'overgrown-stone-archway': [[1, 2], [3, 2]],
  'wooden-swamp-boardwalk': 'none',
  'swamp-lantern-post': 'all',
};

export function generateMirewood(worldSeed: number, size = MIREWOOD_SIZE): FieldsMap {
  const seed = seedFromString(`${worldSeed}:mirewood`);
  const random = rng(seed);
  const broad = valueNoise(size, 8, random);
  const fine = valueNoise(size, 4, random);
  const wetBroad = valueNoise(size, 7, random);
  const wetFine = valueNoise(size, 3, random);
  const edgeOf = (gx: number, gy: number) => Math.min(gx, gy, size - 1 - gx, size - 1 - gy);
  const woods = (gx: number, gy: number) =>
    0.65 * broad(gx, gy) + 0.35 * fine(gx, gy) + Math.max(0, 1 - edgeOf(gx, gy) / 4) * 0.5;
  const nearEntrance = (gx: number, gy: number) =>
    Math.abs(gx - MIREWOOD_ENTRANCE.gx) <= 3 && Math.abs(gy - MIREWOOD_ENTRANCE.gy) <= 3;
  const bogAt = (gx: number, gy: number) =>
    !nearEntrance(gx, gy) && edgeOf(gx, gy) > 0 && 0.7 * wetBroad(gx, gy) + 0.3 * wetFine(gx, gy) >= BOG_AT;

  // ---- Trails: they hold a straight line across bog so boardwalks can carry them.
  const trails = new Set<string>();
  const trailCells: Cell[] = [];
  const layTrail = (start: Cell, alongX: boolean) => {
    let { gx, gy } = start;
    let drift = 0;
    const ahead = (n: number) => {
      for (let i = -1; i <= n; i++) {
        if (alongX ? bogAt(gx + i, gy) || bogAt(gx + i, gy + drift) : bogAt(gx, gy + i) || bogAt(gx + drift, gy + i)) return true;
      }
      return false;
    };
    while (alongX ? gx < size : gy < size) {
      trails.add(cellKey({ gx, gy })); trailCells.push({ gx, gy });
      if (random() < 0.35 && !ahead(3)) {
        drift = Math.max(-1, Math.min(1, drift + (random() < 0.5 ? -1 : 1)));
        if (alongX) gy = Math.max(4, Math.min(size - 5, gy + drift)); else gx = Math.max(4, Math.min(size - 5, gx + drift));
        trails.add(cellKey({ gx, gy })); trailCells.push({ gx, gy });
      }
      if (alongX) gx++; else gy++;
    }
  };
  layTrail(MIREWOOD_ENTRANCE, true);
  const northSouthX = 10 + Math.floor(random() * (size - 20));
  layTrail({ gx: northSouthX, gy: 0 }, false);

  const structures: MapStructure[] = [];
  const reserved = new Set<string>();
  const blocked = new Set<string>();
  const walkway = new Set<string>();
  const fits = (gx: number, gy: number, w: number, h: number, ok: (c: Cell) => boolean) => {
    for (let x = gx; x < gx + w; x++) for (let y = gy; y < gy + h; y++) {
      if (x < 0 || y < 0 || x >= size || y >= size || reserved.has(cellKey({ gx: x, gy: y })) || !ok({ gx: x, gy: y })) return false;
    }
    return true;
  };
  const place = (art: MirewoodArt, gx: number, gy: number, extra: Partial<MapStructure> = {}) => {
    const [w, h] = MANIFEST[art].footprint;
    for (let x = gx; x < gx + w; x++) for (let y = gy; y < gy + h; y++) reserved.add(cellKey({ gx: x, gy: y }));
    const b = BLOCKS[art];
    const cells = b === 'none' ? [] : b === 'all'
      ? Array.from({ length: w * h }, (_, i) => [i % w, Math.floor(i / w)] as [number, number]) : b;
    for (const [dx, dy] of cells) blocked.add(cellKey({ gx: gx + dx, gy: gy + dy }));
    structures.push({ kind: 'scenery', art, at: { gx, gy }, w, h, ...extra });
  };

  // ---- Boardwalks: runs of trail over bog, widened onto the bank at each end, in 2-cell planks.
  // A plank runs down-right along gx; flipped, it runs down-left along gy.
  const isBogTrail = (c: Cell) => trails.has(cellKey(c)) && bogAt(c.gx, c.gy);
  for (const alongX of [true, false]) {
    const step = (c: Cell, n: number): Cell => alongX ? { gx: c.gx + n, gy: c.gy } : { gx: c.gx, gy: c.gy + n };
    for (const c of trailCells) {
      // Only start at the first bog cell of a run along this axis.
      if (!isBogTrail(c) || isBogTrail(step(c, -1)) || !isBogTrail(step(c, 1))) continue;
      let len = 1;
      while (isBogTrail(step(c, len))) len++;
      const start = step(c, -1);
      const total = (len + 2) % 2 === 0 ? len + 2 : len + 3;
      for (let i = 0; i < total; i += 2) {
        const a = step(start, i);
        const b = step(a, 1);
        if ([a, b].some((x) => x.gx < 0 || x.gy < 0 || x.gx >= size || x.gy >= size || walkway.has(cellKey(x)))) continue;
        for (const x of [a, b]) { walkway.add(cellKey(x)); reserved.add(cellKey(x)); trails.add(cellKey(x)); }
        structures.push({ kind: 'scenery', art: 'wooden-swamp-boardwalk', at: a, w: alongX ? 2 : 1, h: alongX ? 1 : 2, flipped: !alongX });
      }
    }
  }
  // Any trail cell still in bog (a sidestep) gets walked over on a short plank of its own axis.
  for (const c of trailCells) {
    const k = cellKey(c);
    if (!bogAt(c.gx, c.gy) || walkway.has(k)) continue;
    // Run the plank the way the trail runs here, onto the next cell (usually its bank).
    const alongY = trails.has(cellKey({ gx: c.gx, gy: c.gy + 1 })) || trails.has(cellKey({ gx: c.gx, gy: c.gy - 1 }));
    // Lay it forward onto the next cell, or backward if a plank already covers that one.
    const free = (x: Cell) => x.gx >= 0 && x.gy >= 0 && x.gx < size && x.gy < size && !walkway.has(cellKey(x));
    const next = alongY ? { gx: c.gx, gy: c.gy + 1 } : { gx: c.gx + 1, gy: c.gy };
    const prev = alongY ? { gx: c.gx, gy: c.gy - 1 } : { gx: c.gx - 1, gy: c.gy };
    const at = free(next) ? c : free(prev) ? prev : null;
    walkway.add(k); reserved.add(k);
    if (!at) continue; // both neighbours are already planked: the gap is a single walkable cell
    const other = at === c ? next : prev;
    walkway.add(cellKey(other)); reserved.add(cellKey(other));
    structures.push({ kind: 'scenery', art: 'wooden-swamp-boardwalk', at, w: alongY ? 1 : 2, h: alongY ? 2 : 1, flipped: alongY });
  }
  for (const k of trails) reserved.add(k);
  const nearTrail = (gx: number, gy: number, r = 1) => {
    for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) if (trails.has(cellKey({ gx: gx + dx, gy: gy + dy }))) return true;
    return false;
  };
  for (let gx = 0; gx < size; gx++) for (let gy = 0; gy < size; gy++) if (nearEntrance(gx, gy)) reserved.add(cellKey({ gx, gy }));

  // ---- Ruins: overgrown archway straddling the north–south trail where it runs straight.
  let arches = 0;
  for (let gy = 6; gy < size - 6 && arches < 1; gy++) {
    const x = trailCells.find((c) => c.gy === gy && c.gx >= 4 && c.gx < size - 4 && c.gx !== MIREWOOD_ENTRANCE.gx)?.gx;
    if (x === undefined || [-2, -1, 1, 2].some((d) => !trails.has(cellKey({ gx: x, gy: gy + d })))) continue;
    const at = { gx: x - 2, gy: gy - 2 };
    if (Math.abs(gy - MIREWOOD_ENTRANCE.gy) < 6 || bogAt(x - 1, gy) || bogAt(x + 1, gy)) continue;
    // The trail itself is reserved; verify no boardwalk or other scenery occupies the 5 × 5 footprint.
    let free = true;
    for (let dx = 0; free && dx < 5; dx++) {
      for (let dy = 0; free && dy < 5; dy++) {
        const cx = at.gx + dx, cy = at.gy + dy;
        const k = cellKey({ gx: cx, gy: cy });
        if (cx < 0 || cy < 0 || cx >= size || cy >= size || walkway.has(k)) { free = false; break; }
        if (cx !== x && reserved.has(k)) { free = false; break; }
      }
    }
    if (!free) continue;
    place('overgrown-stone-archway', at.gx, at.gy);
    arches++;
    gy += 20;
  }
  // Lantern posts beside the trails, roughly every nine steps.
  trailCells.forEach((c, i) => {
    if (i % 9 !== 4) return;
    for (const [dx, dy] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const p = { gx: c.gx + dx, gy: c.gy + dy };
      if (fits(p.gx, p.gy, 1, 1, (q) => !bogAt(q.gx, q.gy) && !trails.has(cellKey(q)))) { place('swamp-lantern-post', p.gx, p.gy); break; }
    }
  });
  // Sunken idols half-drowned in the bog, mossy boulders on the banks.
  for (let tries = 0, n = 0; tries < 400 && n < 3; tries++) {
    const gx = 2 + Math.floor(random() * (size - 5));
    const gy = 2 + Math.floor(random() * (size - 5));
    if (!bogAt(gx + 1, gy + 1) || nearTrail(gx + 1, gy + 1, 2) || !fits(gx, gy, 3, 3, () => true)) continue;
    place('sunken-stone-idol', gx, gy, { flipped: random() < 0.5 });
    n++;
  }
  for (let tries = 0, n = 0; tries < 600 && n < 10; tries++) {
    const gx = 1 + Math.floor(random() * (size - 3));
    const gy = 1 + Math.floor(random() * (size - 3));
    if (nearTrail(gx, gy, 1) || !fits(gx, gy, 2, 2, (c) => !bogAt(c.gx, c.gy))) continue;
    place(random() < 0.5 ? 'moss-draped-boulder-a' : 'moss-draped-boulder-b', gx, gy, { flipped: random() < 0.5 });
    n++;
  }

  // ---- Swamp woods: willows and mangroves (denser deep in the woods and at the edges),
  // rotting logs on the forest floor, reeds fringing the water, glowing toadstools in the shade.
  for (let gy = 0; gy < size; gy++) for (let gx = 0; gx < size; gx++) {
    const roll = random();
    const pick = random();
    const flipped = random() < 0.5;
    const f = woods(gx, gy);
    const dry = (c: Cell) => !bogAt(c.gx, c.gy);
    if (!bogAt(gx, gy)) {
      const dense = f >= WOODS_AT;
      const willowChance = (dense ? 0.3 + (f - WOODS_AT) * 0.8 : 0.04) * (nearTrail(gx + 1, gy + 1, 1) ? 0.2 : 1);
      // A willow's art is barely wider than one tile, so canopies may crowd together: only its
      // root cell and the four cells around it must be clear, not the whole 3 × 3 reservation.
      const root = { gx: gx + 1, gy: gy + 1 };
      const crown = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ gx: root.gx + dx, gy: root.gy + dy }));
      if (roll < willowChance && dry(root) && crown.every((c) => fits(c.gx, c.gy, 1, 1, () => true))) {
        for (const c of crown) reserved.add(cellKey(c));
        blocked.add(cellKey(root));
        structures.push({ kind: 'scenery', art: 'gnarled-swamp-tree', at: { gx, gy }, w: 3, h: 3, flipped });
        continue;
      }
      if (roll < willowChance + (dense ? 0.05 : 0.008) && !nearTrail(gx, gy, 1) && fits(gx, gy, 2, 2, dry)) {
        place('mangrove-thicket', gx, gy, { flipped }); continue;
      }
      if (roll > 0.993 && !nearTrail(gx, gy, 1) && fits(gx, gy, 2, 1, dry)) {
        place('mossy-rotting-log', gx, gy); continue;
      }
      if (pick < (dense ? 0.07 : 0.02) && fits(gx, gy, 1, 1, () => true)) place('glowing-toadstools', gx, gy, { flipped });
    } else {
      // Reeds stand in the bog's shallow fringe beside dry land.
      const shore = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => dry({ gx: gx + dx, gy: gy + dy }));
      if (shore && roll < 0.32 && fits(gx, gy, 1, 1, () => true)) place('cattail-reed-clump', gx, gy, { flipped });
      else if (!shore && roll < 0.012 && fits(gx, gy, 2, 2, () => true)) place('mangrove-thicket', gx, gy, { flipped });
    }
  }

  // ---- Tiles, walls and props.
  const tiles: MapTile[] = [];
  const props = new Set<string>();
  const walls: Cell[] = [];
  for (let gy = 0; gy < size; gy++) for (let gx = 0; gx < size; gx++) {
    const key = cellKey({ gx, gy });
    const bog = bogAt(gx, gy);
    // Damp moss (grass), peat trails (earth), shallow bog (moss row 2 of the fen tileset).
    const ground: MapTile['ground'] = bog ? 'moss' : trails.has(key) ? 'earth' : 'grass';
    if ((bog && !walkway.has(key)) || blocked.has(key)) { props.add(key); walls.push({ gx, gy }); }
    tiles.push({ gx, gy, ground, variant: Math.floor(random() * 4), flipped: random() < 0.5 });
  }

  // Spawn spots: open moss with nothing blocking around it, reachable from the entrance.
  const isBlocked = (c: Cell) => props.has(cellKey(c));
  const grid = { bounds: { minGx: 0, maxGx: size - 1, minGy: 0, maxGy: size - 1 }, walls };
  const reachable = new Set<string>([cellKey(MIREWOOD_ENTRANCE)]);
  const queue: Cell[] = [MIREWOOD_ENTRANCE];
  for (let i = 0; i < queue.length; i++) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = { gx: queue[i].gx + dx, gy: queue[i].gy + dy };
      const k = cellKey(n);
      if (n.gx < 0 || n.gy < 0 || n.gx >= size || n.gy >= size || reachable.has(k) || isBlocked(n)) continue;
      reachable.add(k); queue.push(n);
    }
  }
  const spawnCells: Cell[] = [];
  for (const t of tiles) {
    if (t.ground !== 'grass' || !reachable.has(cellKey(t))) continue;
    if (Math.abs(t.gx - MIREWOOD_ENTRANCE.gx) + Math.abs(t.gy - MIREWOOD_ENTRANCE.gy) < 8) continue;
    let clear = true;
    for (let dx = -1; clear && dx <= 1; dx++) for (let dy = -1; clear && dy <= 1; dy++) if (isBlocked({ gx: t.gx + dx, gy: t.gy + dy })) clear = false;
    if (clear) spawnCells.push({ gx: t.gx, gy: t.gy });
  }

  return { id: 'mirewood', size, tiles, props, structures, spawnCells, entrance: MIREWOOD_ENTRANCE, grid, features: [] };
}
