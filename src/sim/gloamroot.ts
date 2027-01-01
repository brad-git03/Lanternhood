// Gloamroot Forest: a seeded 40 × 40 cursed ancient woodland anchored around a
// 4 × 4 Giant Ancient Gloamwood Tree centerpiece, dusk pines, twisted deadwood trees,
// mossy hollow logs, briar scrub, and root-ribbed peat trails.
import floraManifest from '../../assets/maps/gloamroot-forest/flora/flora.json';
import landmarksManifest from '../../assets/maps/gloamroot-forest/landmarks/landmarks.json';
import poolManifest from '../../assets/maps/gloamroot-forest/water/shadow-mirror-pool.json';
import { rng, valueNoise, type FieldsMap } from './fields';
import type { MapFeature, MapStructure, MapTile } from './overworld';
import { seedFromString } from './rng';
import { cellKey, type Cell } from './room';

export const GLOAMROOT_SIZE = 40;

function forestEntrance(size: number): Cell {
  return { gx: Math.floor(size / 2), gy: 2 };
}

export const GLOAMROOT_ENTRANCE = forestEntrance(GLOAMROOT_SIZE);

type GloamrootFloraArt = keyof typeof floraManifest;
type GloamrootLandmarkArt = keyof typeof landmarksManifest;
type GloamrootArt = GloamrootFloraArt | GloamrootLandmarkArt;
const gloamrootArt = (art: GloamrootArt) => `gloamroot-forest/${art}` as const;

export function generateGloamroot(worldSeed: number, size = GLOAMROOT_SIZE): FieldsMap {
  const entrance = forestEntrance(size);
  const seed = seedFromString(`${worldSeed}:forest`);
  const random = rng(seed);
  const woodsNoise = valueNoise(size, 6, random);
  const litterNoise = valueNoise(size, 4, random);

  const structures: MapStructure[] = [];
  const features: MapFeature[] = [];
  const reserved = new Set<string>();
  const blocked = new Set<string>();
  const trails = new Set<string>();

  // 1. Place the 4×4 Giant Ancient Gloamwood Tree centerpiece near the glade heart.
  const giantGx = entrance.gx - 3 + Math.floor(random() * 3);
  const giantGy = Math.floor(size / 2) - 3 + Math.floor(random() * 3);
  const giantInfo = floraManifest['giant-gloamwood-tree'];
  structures.push({
    kind: 'scenery',
    art: gloamrootArt('giant-gloamwood-tree'),
    at: { gx: giantGx, gy: giantGy },
    w: giantInfo.footprint[0],
    h: giantInfo.footprint[1],
  });
  for (let dy = 0; dy < giantInfo.footprint[1]; dy++) {
    for (let dx = 0; dx < giantInfo.footprint[0]; dx++) {
      const k = cellKey({ gx: giantGx + dx, gy: giantGy + dy });
      reserved.add(k);
      blocked.add(k);
    }
  }
  // Keep a 1-tile ring around the giant tree clear of other structures so the glade stays readable.
  for (let dy = -1; dy <= giantInfo.footprint[1]; dy++) {
    for (let dx = -1; dx <= giantInfo.footprint[0]; dx++) {
      reserved.add(cellKey({ gx: giantGx + dx, gy: giantGy + dy }));
    }
  }

  // Both sanctuary paths share an entrance and a southern junction. Reserve
  // these lanes and the combat glade before placing any secondary scenery.
  const forkNorth = giantGy - 3;
  const forkSouth = giantGy + giantInfo.footprint[1] + 2;
  const west = giantGx - 2;
  const east = giantGx + giantInfo.footprint[0] + 1;
  const gladeTop = forkSouth + 2;
  const gladeBottom = Math.min(size - 2, gladeTop + 9);
  const gladeLeft = entrance.gx - 6;
  const gladeRight = gladeLeft + 11;
  const trailLine = (left: number, top: number, right: number, bottom: number) => {
    for (let gy = top; gy <= bottom; gy++) {
      for (let gx = left; gx <= right; gx++) trails.add(cellKey({ gx, gy }));
    }
  };
  trailLine(entrance.gx, 0, entrance.gx, forkNorth);
  trailLine(west, forkNorth, east, forkNorth);
  trailLine(west, forkNorth, west, forkSouth);
  trailLine(east, forkNorth, east, forkSouth);
  trailLine(west, forkSouth, east, forkSouth);
  trailLine(entrance.gx, forkSouth, entrance.gx, size - 1);
  for (const gx of [west - 1, west + 1, east - 1, east + 1]) {
    for (let gy = forkNorth; gy <= forkSouth; gy++) reserved.add(cellKey({ gx, gy }));
  }
  for (let gy = gladeTop; gy <= gladeBottom; gy++) {
    for (let gx = gladeLeft; gx <= gladeRight; gx++) reserved.add(cellKey({ gx, gy }));
  }
  // Reserve a secluded tree-ringed grove east of the entrance for Kage, the Crimson Phantom.
  const kageGrove = size >= 30;
  if (kageGrove) {
    for (let gy = 0; gy <= 5; gy++) {
      for (let gx = entrance.gx + 3; gx <= entrance.gx + 8; gx++) reserved.add(cellKey({ gx, gy }));
    }
  }

  const nearTrail = (gx: number, gy: number, pad = 1) => {
    for (let dy = -pad; dy <= pad; dy++) {
      for (let dx = -pad; dx <= pad; dx++) {
        if (trails.has(cellKey({ gx: gx + dx, gy: gy + dy }))) return true;
      }
    }
    return false;
  };
  const nearEntrance = (gx: number, gy: number) =>
    Math.hypot(gx - entrance.gx, gy - entrance.gy) < 3.5;

  const fits = (gx: number, gy: number, w: number, h: number) => {
    if (gx < 0 || gy < 0 || gx + w > size || gy + h > size) return false;
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const c = { gx: gx + dx, gy: gy + dy };
        const k = cellKey(c);
        if (reserved.has(k) || trails.has(k) || nearEntrance(c.gx, c.gy)) return false;
      }
    }
    return true;
  };

  const placeFlora = (art: GloamrootFloraArt, gx: number, gy: number, blocking = true, flipped = random() < 0.5) => {
    const [w, h] = floraManifest[art].footprint;
    structures.push({
      kind: 'scenery',
      art: gloamrootArt(art),
      at: { gx, gy },
      w,
      h,
      flipped,
    });
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const k = cellKey({ gx: gx + dx, gy: gy + dy });
        reserved.add(k);
        if (blocking) blocked.add(k);
      }
    }
  };

  const placeLandmark = (art: GloamrootLandmarkArt, gx: number, gy: number, allowFlip = true) => {
    const [w, h] = landmarksManifest[art].footprint;
    structures.push({
      kind: 'scenery',
      art: gloamrootArt(art),
      at: { gx, gy },
      w,
      h,
      flipped: allowFlip && random() < 0.5,
    });
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const k = cellKey({ gx: gx + dx, gy: gy + dy });
        reserved.add(k);
        blocked.add(k);
      }
    }
  };

  // 2b. Place Shadow-Mirror Pool (6×6) in an open glade clearing.
  const [poolW, poolH] = poolManifest.footprint;
  const poolSites = [{ gx: east + 2, gy: giantGy - 1 }, { gx: west - poolW - 1, gy: giantGy - 1 }];
  for (const { gx, gy } of poolSites) {
    if (!fits(gx, gy, poolW, poolH)) continue;
    features.push({ kind: 'gloam-pool', at: { gx, gy }, w: poolW, h: poolH });
    for (let dy = 0; dy < poolH; dy++) {
      for (let dx = 0; dx < poolW; dx++) {
        reserved.add(cellKey({ gx: gx + dx, gy: gy + dy }));
      }
    }
    for (const [wx, wy] of poolManifest.water) {
      blocked.add(cellKey({ gx: gx + wx, gy: gy + wy }));
    }
    break;
  }

  // 2c. Place Stag-Rune Archway (4×2) straddling the north-south trail with a 2-tile walkable center.
  const archInfo = landmarksManifest['stag-rune-archway'];
  for (const gy of [6, 5, 4]) {
    if (gy < 3 || gy + 2 >= size) continue;
    const ax = entrance.gx - 1;
    if (ax < 1 || ax + 4 >= size) continue;
    let ok = true;
    for (let dy = 0; dy < 2 && ok; dy++) {
      for (let dx = 0; dx < 4; dx++) {
        const c = { gx: ax + dx, gy: gy + dy };
        const k = cellKey(c);
        const isCenter = dx === 1 || dx === 2;
        if (reserved.has(k) || (!isCenter && trails.has(k))) {
          ok = false;
          break;
        }
      }
    }
    if (!ok) continue;
    structures.push({
      kind: 'scenery',
      art: gloamrootArt('stag-rune-archway'),
      at: { gx: ax, gy },
      w: archInfo.footprint[0],
      h: archInfo.footprint[1],
    });
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 4; dx++) {
        const k = cellKey({ gx: ax + dx, gy: gy + dy });
        reserved.add(k);
        if (dx === 0 || dx === 3) blocked.add(k);
      }
    }
    break;
  }

  // 2d. Place 2×2 landmarks (Bone-Totem Shrine, Crumbling Moss Ruin, Gloam Boulders A & B).
  const placeRandomLandmark = (art: GloamrootLandmarkArt, target: number) => {
    const [w, h] = landmarksManifest[art].footprint;
    let placed = 0;
    for (let tries = 0; tries < 80 && placed < target; tries++) {
      const gx = 2 + Math.floor(random() * (size - w - 3));
      const gy = 3 + Math.floor(random() * (size - h - 4));
      if (!fits(gx, gy, w, h)) continue;
      placeLandmark(art, gx, gy);
      placed++;
    }
  };
  placeRandomLandmark('bone-totem-shrine', 1);
  placeRandomLandmark('crumbling-moss-ruin', 2);
  placeRandomLandmark('gloam-boulder-a', 2);
  placeRandomLandmark('gloam-boulder-b', 2);

  // 2e. Place 1×1 Amber Lantern Posts beside trails.
  let lanterns = 0;
  for (const gy of [3, forkNorth - 2, forkSouth + 1, gladeBottom + 1]) {
    const gx = entrance.gx + 1;
    if (!fits(gx, gy, 1, 1)) continue;
    placeLandmark('amber-lantern-post', gx, gy);
    lanterns++;
  }
  for (let tries = 0; tries < 100 && lanterns < 6; tries++) {
    const gx = 2 + Math.floor(random() * (size - 4));
    const gy = 4 + Math.floor(random() * (size - 6));
    if (!nearTrail(gx, gy, 1) || !fits(gx, gy, 1, 1)) continue;
    placeLandmark('amber-lantern-post', gx, gy);
    lanterns++;
  }

  // 3. Place 2×2 Dusk Pines and Twisted Deadwood Trees around the perimeter and deep woods.
  for (let gy = 0; gy <= size - 2; gy++) {
    for (let gx = 0; gx <= size - 2; gx++) {
      if ((gx + gy) % 2 !== 0) continue;
      const edge = Math.min(gx, gy, size - 2 - gx, size - 2 - gy);
      const density = edge === 0 ? 0.68 : edge <= 2 ? 0.34 : 0.14 * woodsNoise(gx, gy);
      if (random() >= density || !fits(gx, gy, 2, 2)) continue;
      const art: GloamrootArt = random() < 0.62 ? 'dusk-pine' : 'twisted-deadwood-tree';
      placeFlora(art, gx, gy, true);
    }
  }

  // 4. Place 2×1 Mossy Hollow Logs in clearings away from the entrance.
  let logs = 0;
  for (let tries = 0; tries < 60 && logs < 3; tries++) {
    const gx = 3 + Math.floor(random() * (size - 7));
    const gy = 3 + Math.floor(random() * (size - 6));
    if (nearTrail(gx, gy, 0) || !fits(gx, gy, 2, 1)) continue;
    placeFlora('mossy-hollow-log', gx, gy, true);
    logs++;
  }

  // 5. Scatter walkable 1×1 Briar Scrub & Ferns across non-trail glade & woods edges.
  for (let gy = 1; gy < size - 1; gy++) {
    for (let gx = 1; gx < size - 1; gx++) {
      if (random() < 0.085 && fits(gx, gy, 1, 1)) {
        placeFlora('briar-scrub', gx, gy, false);
      }
    }
  }

  // Nyx stands behind this pine in the entrance clearing, west of the main trail.
  placeFlora('dusk-pine', entrance.gx - 3, entrance.gy, true, false);
  // Kage stands in an isolated tree-ringed grove east of the entrance trail (at entrance.gx + 6, entrance.gy + 1).
  if (kageGrove) {
    placeFlora('dusk-pine', entrance.gx + 5, 0, true, false);
    placeFlora('twisted-deadwood-tree', entrance.gx + 7, 0, true, false);
    placeFlora('dusk-pine', entrance.gx + 7, 2, true, false);
    placeFlora('dusk-pine', entrance.gx + 5, 4, true, false);
    placeFlora('twisted-deadwood-tree', entrance.gx + 7, 4, true, false);
  }

  // 6. Build tile grid & walls.
  const tiles: MapTile[] = [];
  const props = new Set<string>(blocked);
  const walls: Cell[] = [];
  const wallKeys = new Set<string>();

  for (let gy = 0; gy < size; gy++) {
    for (let gx = 0; gx < size; gx++) {
      const c = { gx, gy };
      const key = cellKey(c);
      const variant = Math.floor(random() * 4);
      const flipped = random() < 0.5;
      const onTrail = trails.has(key);
      const nearGiant = Math.hypot(gx - (giantGx + 1.5), gy - (giantGy + 1.5)) <= 3.6;
      const inGlade = gx >= gladeLeft && gx <= gladeRight && gy >= gladeTop && gy <= gladeBottom;
      const edge = gx === 0 || gy === 0 || gx === size - 1 || gy === size - 1;

      let ground: MapTile['ground'] = 'grass';
      if (onTrail) {
        ground = 'earth';
      } else if (nearGiant || inGlade || edge || litterNoise(gx, gy) > 0.58) {
        ground = 'moss';
      }

      // Ground tiles only; ruins are now crumbling-moss-ruin structures.
      if (blocked.has(key) && !wallKeys.has(key)) {
        wallKeys.add(key);
        walls.push(c);
      }
      tiles.push({ ...c, ground, variant, flipped });
    }
  }

  // 7. Find reachable spawn cells with clear space around the actor.
  const reachable = new Set<string>();
  const queue: Cell[] = [entrance];
  reachable.add(cellKey(entrance));
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const n = { gx: cur.gx + dx, gy: cur.gy + dy };
      const k = cellKey(n);
      if (n.gx < 0 || n.gy < 0 || n.gx >= size || n.gy >= size || props.has(k) || reachable.has(k)) continue;
      reachable.add(k);
      queue.push(n);
    }
  }

  const spawnCells: Cell[] = [];
  for (let gy = 2; gy < size - 2; gy++) {
    for (let gx = 2; gx < size - 2; gx++) {
      if (Math.hypot(gx - entrance.gx, gy - entrance.gy) < 5) continue;
      if (!reachable.has(cellKey({ gx, gy }))) continue;
      let clear3x3 = true;
      for (let dy = -1; dy <= 1 && clear3x3; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (props.has(cellKey({ gx: gx + dx, gy: gy + dy }))) {
            clear3x3 = false;
            break;
          }
        }
      }
      if (clear3x3) spawnCells.push({ gx, gy });
    }
  }

  return {
    id: 'forest',
    size,
    tiles,
    props,
    structures,
    features,
    grid: { bounds: { minGx: 0, maxGx: size - 1, minGy: 0, maxGy: size - 1 }, walls },
    entrance,
    spawnCells,
    storyField: {
      earlySpawns: spawnCells.filter(({ gx, gy }) => gy < forkNorth + 2 && Math.abs(gx - entrance.gx) <= 7),
      sanctuarySpawns: spawnCells.filter(({ gx, gy }) => gy <= forkSouth + 2 && gx >= west - 4 && gx <= east + 4),
      lairSpawns: spawnCells.filter(({ gx, gy }) =>
        gx >= gladeLeft + 1 && gx <= gladeRight - 1 && gy >= gladeTop + 1 && gy <= gladeBottom - 1),
      lairTrailhead: { gx: entrance.gx, gy: forkSouth },
      bossSpawn: { gx: entrance.gx, gy: Math.floor((gladeTop + gladeBottom) / 2) },
      bossApproach: { gx: entrance.gx, gy: gladeTop + 1 },
    },
  };
}
