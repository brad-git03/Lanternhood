import {
  project,
  screenDeltaToGrid,
  sortIsoDepths,
  type GridPoint,
  type IsoBox,
  type IsoProjection,
} from '../src/sim/iso';
import { cellCenter, type Cell } from '../src/sim/room';
import { buildHomeTown, HOME_RALLY } from '../src/sim/home';
import { buildTown, TOWN_PLAZA, WORK_LOTS } from '../src/sim/town';
import { buildSteppeTown, STEPPE_TOWN_PLAZA } from '../src/sim/steppeTown';
import { buildFrostveilTown, FROSTVEIL_TOWN_PLAZA } from '../src/sim/frostveilTown';
import type { MapTile, OverworldMap } from '../src/sim/overworld';
import type { EditableTownId, SavedMapItem, SavedTownLayout, SavedTownMarkers } from '../src/sim/townOverride';

// Tilesets
import homeTilesUrl from '../assets/maps/emberstead/tileset-detail.png';
import townTilesUrl from '../assets/maps/lanternhold/tileset-detail.png';
import steppeTownTilesUrl from '../assets/generated/steppe-town/tileset.png';
import frostveilTownTilesUrl from '../assets/generated/frostveil-town/tileset.png';

// Water & Gathering
import pondUrl from '../assets/maps/water-features/woodland-pond.png';
import riverStraightUrl from '../assets/generated/town/river-straight.png';
import riverBridgeUrl from '../assets/generated/town/river-bridge.png';
import steppeOasisUrl from '../assets/maps/sunscar-steppe/water/desert-oasis-pond.png';
import frostveilLakeUrl from '../assets/maps/frostveil-tundra/water/frozen-ice-lake.png';
import oakFullUrl from '../assets/gathering/oak-tree/full.png';
import herbSheetUrl from '../assets/gathering/herb-crop/idle-sheet.png';
import resourceKit from '../assets/gathering/resource-animation.json';

// Manifests & images via Vite glob
interface BuildingManifest {
  pixelsPerWorldPixel?: number;
  frameSize: { width: number; height: number };
  groundAnchor: { x: number; y: number };
}
interface PropManifestEntry {
  frameSize: { width: number; height: number };
  groundAnchor: { x: number; y: number };
  footprint?: [number, number];
}

const buildingManifests = import.meta.glob<BuildingManifest>(
  '../assets/buildings/*/*-animation.json',
  { eager: true, import: 'default' },
);
const buildingSheets = import.meta.glob<string>(
  '../assets/buildings/*/*-idle.png',
  { eager: true, import: 'default', query: '?url' },
);
const embersteadPieces = import.meta.glob<string>(
  '../assets/maps/emberstead/pieces-detail/*.png',
  { eager: true, import: 'default', query: '?url' },
);
const classicProps = import.meta.glob<string>(
  '../assets/maps/*/props-detail/*.png',
  { eager: true, import: 'default', query: '?url' },
);
const steppeManifests = import.meta.glob<Record<string, PropManifestEntry>>(
  '../assets/maps/sunscar-steppe/{flora,landmarks}/*.json',
  { eager: true, import: 'default' },
);
const steppeImages = import.meta.glob<string>(
  '../assets/maps/sunscar-steppe/{flora,landmarks}/*.png',
  { eager: true, import: 'default', query: '?url' },
);
const mirewoodManifests = import.meta.glob<Record<string, PropManifestEntry>>(
  '../assets/maps/mirewood-fen/{flora,landmarks}/*.json',
  { eager: true, import: 'default' },
);
const mirewoodImages = import.meta.glob<string>(
  '../assets/maps/mirewood-fen/{flora,landmarks}/*.png',
  { eager: true, import: 'default', query: '?url' },
);
const frostManifests = import.meta.glob<Record<string, PropManifestEntry>>(
  '../assets/maps/{frostveil-tundra,frostveil-town}/{flora,landmarks,props,buildings}/*.json',
  { eager: true, import: 'default' },
);
const frostImages = import.meta.glob<string>(
  '../assets/maps/{frostveil-tundra,frostveil-town}/{flora,landmarks,props}/*.png',
  { eager: true, import: 'default', query: '?url' },
);
const frostIdleStrips = import.meta.glob<string>(
  '../assets/maps/frostveil-town/buildings/*-idle.png',
  { eager: true, import: 'default', query: '?url' },
);

type TownChoice = EditableTownId | 'blank';
type ToolMode = 'select' | 'tile' | 'place' | 'erase';
type AssetCategory = 'building' | 'prop' | 'fence' | 'nature' | 'water';

interface SpriteSpec {
  url: string;
  frameW?: number;
  frameH?: number;
  srcY?: number;
  originX: number;
  originY: number;
  baseScale: number;
  offsetY: number;
  anchorMode?: 'center' | 'top';
  waterLayer?: boolean;
}

interface CatalogEntry {
  id: string;
  name: string;
  category: AssetCategory;
  biomes: TownChoice[];
  layer: SavedMapItem['layer'];
  kind: string;
  art?: string;
  w: number;
  h: number;
  defaultScale: number;
  facing?: 0 | 1;
  rotatable?: boolean;
}

interface EditorItem extends SavedMapItem {
  uid: number;
}

interface EditorState {
  townId: TownChoice;
  biome: EditableTownId;
  size: number;
  ground: MapTile['ground'][][];
  variants: number[][];
  items: EditorItem[];
  markers: SavedTownMarkers;
}

const TILE_SETS: Record<
  EditableTownId,
  {
    url: string;
    bg: string;
    rows: Partial<Record<MapTile['ground'], number>>;
    grounds: { id: MapTile['ground']; label: string }[];
  }
> = {
  home: {
    url: homeTilesUrl,
    bg: '#0c1118',
    rows: { grass: 0, road: 1, plaza: 1, moss: 2, earth: 3 },
    grounds: [
      { id: 'grass', label: 'Meadow Grass' },
      { id: 'road', label: 'Flagstone Road' },
      { id: 'moss', label: 'Woodland Moss' },
      { id: 'earth', label: 'Gravel Path' },
    ],
  },
  town: {
    url: townTilesUrl,
    bg: '#080a0e',
    rows: { road: 0, grass: 1, earth: 2, moss: 1, plaza: 3, meadow: 4 },
    grounds: [
      { id: 'grass', label: 'Town Grass' },
      { id: 'road', label: 'Cobblestone' },
      { id: 'earth', label: 'Dirt Trail' },
      { id: 'plaza', label: 'Plaza Flagstone' },
      { id: 'meadow', label: 'Wildflower Meadow' },
    ],
  },
  steppetown: {
    url: steppeTownTilesUrl,
    bg: '#17110a',
    rows: { grass: 0, earth: 1, moss: 2, road: 3 },
    grounds: [
      { id: 'grass', label: 'Golden Steppe' },
      { id: 'earth', label: 'Sand Yard' },
      { id: 'moss', label: 'Cracked Earth' },
      { id: 'road', label: 'Sandstone Road' },
    ],
  },
  frostveiltown: {
    url: frostveilTownTilesUrl,
    bg: '#0c1218',
    rows: { grass: 0, earth: 1, moss: 2, road: 3, plaza: 4 },
    grounds: [
      { id: 'grass', label: 'Deep Snow' },
      { id: 'earth', label: 'Packed Frost' },
      { id: 'moss', label: 'Permafrost' },
      { id: 'road', label: 'Frost Cobble' },
      { id: 'plaza', label: 'Market Flagstone' },
    ],
  },
};

const hashCell = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
const prettyName = (s: string) =>
  s
    .replace(/^frostveil-town\/|^frostveil-tundra\//, '')
    .replace(/^frostveil-/, '')
    .split('-')
    .map((p) => (p ? p[0].toUpperCase() + p.slice(1) : ''))
    .join(' ');

// ---- Build Sprite Registry & Asset Catalog ----

const spriteSpecs = new Map<string, SpriteSpec>();
const imageCache = new Map<string, HTMLImageElement>();
const catalog: CatalogEntry[] = [];

function registerSpec(key: string, spec: SpriteSpec): void {
  spriteSpecs.set(key, spec);
}

function loadImage(url: string): Promise<HTMLImageElement> {
  const existing = imageCache.get(url);
  if (existing && existing.complete) return Promise.resolve(existing);
  return new Promise((resolve) => {
    const img = existing ?? new Image();
    img.src = url;
    imageCache.set(url, img);
    if (img.complete && img.naturalWidth > 0) {
      resolve(img);
      return;
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(img);
  });
}

function initCatalog(): void {
  // 1. Buildings (Emberstead / Lanternhold / Steppe Town)
  const buildingDefs: { kind: string; name: string; w: number; h: number; scale?: number; biomes: TownChoice[] }[] = [
    { kind: 'hall', name: 'Town Hall', w: 4, h: 3, scale: 1.35, biomes: ['home', 'town', 'steppetown'] },
    { kind: 'guild-hall', name: 'Guild Hall', w: 4, h: 4, scale: 1, biomes: ['home', 'steppetown'] },
    { kind: 'storage-house', name: 'Storage House', w: 3, h: 3, scale: 1, biomes: ['home', 'town', 'steppetown'] },
    { kind: 'workshop', name: 'Workshop', w: 3, h: 3, scale: 1.35, biomes: ['home', 'town', 'steppetown'] },
    { kind: 'training', name: 'Training Yard', w: 3, h: 3, scale: 1.35, biomes: ['home', 'town', 'steppetown'] },
    { kind: 'tool-shop', name: 'Tool Shop', w: 4, h: 4, scale: 1, biomes: ['home', 'town', 'steppetown'] },
    { kind: 'blacksmith-forgery', name: 'Blacksmith Forgery', w: 4, h: 4, scale: 1, biomes: ['home', 'town', 'steppetown'] },
    { kind: 'alchemy-house', name: 'Alchemy House', w: 4, h: 4, scale: 1, biomes: ['home', 'town', 'steppetown'] },
    { kind: 'watchtower', name: 'Watchtower', w: 1, h: 1, scale: 1.15, biomes: ['home', 'town', 'steppetown'] },
    { kind: 'cottage', name: 'Cottage', w: 2, h: 2, scale: 1.65, biomes: ['home', 'town', 'steppetown'] },
    { kind: 'cottage-townhouse', name: 'Timber Townhouse', w: 2, h: 2, scale: 1.65, biomes: ['home', 'town', 'steppetown'] },
    { kind: 'cottage-thatch', name: 'Thatch Cottage', w: 2, h: 2, scale: 1.65, biomes: ['home', 'town', 'steppetown'] },
  ];
  for (const b of buildingDefs) {
    const manifest = buildingManifests[`../assets/buildings/${b.kind}/${b.kind}-animation.json`];
    const url = buildingSheets[`../assets/buildings/${b.kind}/${b.kind}-idle.png`];
    if (!manifest || !url) continue;
    const spec: SpriteSpec = {
      url,
      frameW: manifest.frameSize.width,
      frameH: manifest.frameSize.height,
      originX: manifest.groundAnchor.x / manifest.frameSize.width,
      originY: manifest.groundAnchor.y / manifest.frameSize.height,
      baseScale: 1 / (manifest.pixelsPerWorldPixel ?? 1),
      offsetY: 0,
    };
    registerSpec(`building:${b.kind}`, spec);
    if (b.kind === 'storage-house') registerSpec('building:storage', spec);
    catalog.push({
      id: `building:${b.kind}`,
      name: b.name,
      category: 'building',
      biomes: b.biomes,
      layer: 'structure',
      kind: b.kind,
      w: b.w,
      h: b.h,
      defaultScale: b.scale ?? 1,
    });
  }

  // 2. Fences (Wood & Stone)
  for (const kind of ['wood-fence', 'stone-fence'] as const) {
    const u0 = embersteadPieces[`../assets/maps/emberstead/pieces-detail/${kind}.png`];
    const u1 = embersteadPieces[`../assets/maps/emberstead/pieces-detail/${kind}-turn.png`];
    if (u0) {
      registerSpec(`fence:${kind}:0`, { url: u0, originX: 0.5, originY: 1, baseScale: 1, offsetY: 9 });
    }
    if (u1) {
      registerSpec(`fence:${kind}:1`, { url: u1, originX: 0.5, originY: 1, baseScale: 1, offsetY: 9 });
    }
    catalog.push({
      id: `fence:${kind}`,
      name: kind === 'wood-fence' ? 'Wood Fence' : 'Stone Fence',
      category: 'fence',
      biomes: ['home', 'town', 'steppetown', 'frostveiltown'],
      layer: 'structure',
      kind,
      w: 1,
      h: 1,
      defaultScale: 1,
      facing: 0,
      rotatable: true,
    });
  }

  // 3. Classic props (stall, well, pine, grove, arch, ruin)
  const classicUrlByName = new Map<string, string>();
  for (const [p, url] of Object.entries(classicProps)) {
    const name = p.split('/').pop()!.slice(0, -4);
    classicUrlByName.set(name, url);
  }
  const classicDefs: { kind: string; name: string; cat: AssetCategory; biomes: TownChoice[]; layer: SavedMapItem['layer']; art?: string; w?: number; h?: number; offsetY?: number }[] = [
    { kind: 'stall', name: 'Market Stall', cat: 'prop', biomes: ['home', 'town', 'steppetown'], layer: 'structure' },
    { kind: 'well', name: 'Stone Well', cat: 'prop', biomes: ['home', 'town', 'steppetown'], layer: 'structure' },
    { kind: 'plaza-fountain', name: 'Plaza Fountain', cat: 'prop', biomes: ['home', 'town', 'steppetown'], layer: 'structure', w: 2, h: 2, offsetY: 22 },
    { kind: 'lantern-post', name: 'Lantern Post', cat: 'prop', biomes: ['home', 'town', 'steppetown'], layer: 'structure' },
    { kind: 'wooden-bench', name: 'Wooden Bench', cat: 'prop', biomes: ['home', 'town', 'steppetown'], layer: 'structure' },
    { kind: 'notice-board', name: 'Notice Board', cat: 'prop', biomes: ['home', 'town', 'steppetown'], layer: 'structure' },
    { kind: 'crates-barrels', name: 'Crates & Barrels', cat: 'prop', biomes: ['home', 'town', 'steppetown'], layer: 'structure' },
    { kind: 'flower-bed', name: 'Flower Bed', cat: 'nature', biomes: ['home', 'town'], layer: 'structure', offsetY: 14 },
    { kind: 'signpost', name: 'Signpost', cat: 'prop', biomes: ['home', 'town', 'steppetown'], layer: 'structure' },
    { kind: 'hay-log-pile', name: 'Hay & Log Pile', cat: 'prop', biomes: ['home', 'town', 'steppetown'], layer: 'structure' },
    { kind: 'pine', name: 'Pine Tree', cat: 'nature', biomes: ['home', 'town'], layer: 'structure', art: 'pine' },
    { kind: 'grove', name: 'Pine Grove', cat: 'nature', biomes: ['town'], layer: 'structure', art: 'grove' },
    { kind: 'arch', name: 'Forest Arch', cat: 'prop', biomes: [], layer: 'structure', art: 'arch' },
    { kind: 'ruin', name: 'Stone Ruin', cat: 'prop', biomes: [], layer: 'structure', art: 'ruin' },
  ];
  for (const c of classicDefs) {
    const url = classicUrlByName.get(c.kind);
    if (!url) continue;
    registerSpec(`prop:${c.kind}`, { url, originX: 0.5, originY: 1, baseScale: 1, offsetY: c.offsetY ?? 7 });
    catalog.push({
      id: `prop:${c.kind}`,
      name: c.name,
      category: c.cat,
      biomes: c.biomes,
      layer: c.layer,
      kind: c.art ? 'scenery' : c.kind,
      art: c.art,
      w: c.w ?? 1,
      h: c.h ?? 1,
      defaultScale: 1,
    });
  }

  // 4. Oak & Herb Crop
  registerSpec('prop:oak', { url: oakFullUrl, originX: 0.5, originY: 1, baseScale: 1, offsetY: 15 });
  catalog.push({
    id: 'prop:oak',
    name: 'Oak Tree',
    category: 'nature',
    biomes: ['home', 'town', 'frostveiltown'],
    layer: 'structure',
    kind: 'oak',
    w: 1,
    h: 1,
    defaultScale: 1,
  });

  const herbMeta = resourceKit['herb-crop'];
  const herbRow = (herbMeta.rowOrder as string[]).indexOf('large-sprout');
  registerSpec('prop:crop', {
    url: herbSheetUrl,
    frameW: 24,
    frameH: 24,
    srcY: Math.max(0, herbRow) * 24,
    originX: herbMeta.groundAnchor.x / 24,
    originY: herbMeta.groundAnchor.y / 24,
    baseScale: 1,
    offsetY: 4,
  });
  catalog.push({
    id: 'prop:crop',
    name: 'Herb Crop',
    category: 'nature',
    biomes: ['steppetown', 'frostveiltown'],
    layer: 'structure',
    kind: 'crop',
    w: 1,
    h: 1,
    defaultScale: 1.5,
  });

  // 5. Water features
  registerSpec('water:pond', { url: pondUrl, originX: 0.5, originY: 0.5, baseScale: 1, offsetY: 0, waterLayer: true });
  registerSpec('water:river', { url: riverStraightUrl, originX: 160 / 416, originY: 0, baseScale: 1, offsetY: 0, anchorMode: 'top', waterLayer: true });
  registerSpec('water:river-bridge', { url: riverBridgeUrl, originX: 160 / 416, originY: 0, baseScale: 1, offsetY: 0, anchorMode: 'top', waterLayer: true });
  registerSpec('water:oasis', { url: steppeOasisUrl, originX: 0.5, originY: 0.5, baseScale: 1, offsetY: 0, waterLayer: true });
  registerSpec('water:ice-lake', { url: frostveilLakeUrl, originX: 0.5, originY: 0.5, baseScale: 1, offsetY: 0, waterLayer: true });

  catalog.push(
    { id: 'water:pond', name: 'Woodland Pond', category: 'water', biomes: ['town', 'home'], layer: 'feature', kind: 'pond', w: 6, h: 6, defaultScale: 1 },
    { id: 'water:river', name: 'River Segment', category: 'water', biomes: ['town'], layer: 'town-feature', kind: 'river', w: 8, h: 5, defaultScale: 1 },
    { id: 'water:river-bridge', name: 'River Bridge', category: 'water', biomes: ['town'], layer: 'town-feature', kind: 'river-bridge', w: 8, h: 5, defaultScale: 1 },
    { id: 'water:oasis', name: 'Desert Oasis', category: 'water', biomes: ['steppetown'], layer: 'feature', kind: 'oasis', w: 6, h: 6, defaultScale: 1 },
    { id: 'water:ice-lake', name: 'Frozen Pond (6×6)', category: 'water', biomes: ['frostveiltown'], layer: 'feature', kind: 'ice-lake', w: 6, h: 6, defaultScale: 0.5 },
  );

  // 6. Sunscar Steppe flora & landmarks
  const steppeImgByName = new Map<string, string>();
  for (const [p, url] of Object.entries(steppeImages)) {
    steppeImgByName.set(p.split('/').pop()!.slice(0, -4), url);
  }
  for (const manifest of Object.values(steppeManifests)) {
    for (const [id, d] of Object.entries(manifest)) {
      const url = steppeImgByName.get(id);
      if (!url) continue;
      registerSpec(`tileprop:${id}`, {
        url,
        originX: d.groundAnchor.x / d.frameSize.width,
        originY: d.groundAnchor.y / d.frameSize.height,
        baseScale: 1,
        offsetY: 0,
      });
      const isLandmark = id.includes('ruin') || id.includes('archway') || id.includes('cairn') || id.includes('boulder');
      catalog.push({
        id: `tileprop:${id}`,
        name: prettyName(id),
        category: isLandmark ? 'prop' : 'nature',
        biomes: ['steppetown'],
        layer: 'tile-prop',
        kind: id,
        w: 1,
        h: 1,
        defaultScale: 1,
      });
    }
  }

  // 7. Mirewood Fen flora & landmarks (available in All Assets)
  const mireImgByName = new Map<string, string>();
  for (const [p, url] of Object.entries(mirewoodImages)) {
    mireImgByName.set(p.split('/').pop()!.slice(0, -4), url);
  }
  for (const manifest of Object.values(mirewoodManifests)) {
    for (const [id, d] of Object.entries(manifest)) {
      const url = mireImgByName.get(id);
      if (!url) continue;
      const [w, h] = d.footprint ?? [1, 1];
      registerSpec(`scenery:${id}`, {
        url,
        originX: d.groundAnchor.x / d.frameSize.width,
        originY: d.groundAnchor.y / d.frameSize.height,
        baseScale: 1,
        offsetY: 0,
      });
      catalog.push({
        id: `scenery:${id}`,
        name: prettyName(id),
        category: id.includes('boardwalk') || id.includes('idol') || id.includes('lantern') || id.includes('arch') ? 'prop' : 'nature',
        biomes: [],
        layer: 'structure',
        kind: 'scenery',
        art: id,
        w,
        h,
        defaultScale: 1,
      });
    }
  }

  // 8. Frostveil Tundra & Frostveil Town scenery & buildings
  const frostImgByKey = new Map<string, string>();
  for (const [p, url] of Object.entries(frostImages)) {
    const parts = p.split('/');
    const folder = parts[parts.length - 3];
    const id = parts[parts.length - 1].slice(0, -4);
    frostImgByKey.set(`${folder}/${id}`, url);
  }
  const frostStripByKey = new Map<string, string>();
  for (const [p, url] of Object.entries(frostIdleStrips)) {
    const id = p.split('/').pop()!.replace(/-idle\.png$/, '');
    frostStripByKey.set(`frostveil-town/${id}`, url);
  }
  for (const [p, manifest] of Object.entries(frostManifests)) {
    const parts = p.split('/');
    const folder = parts[parts.length - 3];
    const group = parts[parts.length - 2];
    for (const [id, d] of Object.entries(manifest)) {
      const artKey = `${folder}/${id}`;
      const stripUrl = frostStripByKey.get(artKey);
      const staticUrl = frostImgByKey.get(artKey);
      const url = stripUrl ?? staticUrl;
      if (!url) continue;
      const [w, h] = d.footprint ?? [1, 1];
      registerSpec(`scenery:${artKey}`, {
        url,
        frameW: stripUrl ? d.frameSize.width : undefined,
        frameH: stripUrl ? d.frameSize.height : undefined,
        originX: d.groundAnchor.x / d.frameSize.width,
        originY: d.groundAnchor.y / d.frameSize.height,
        baseScale: 1,
        offsetY: 0,
      });
      const isWallOrGate = id.includes('wall') || id.includes('gate');
      const category: AssetCategory =
        group === 'buildings'
          ? 'building'
          : isWallOrGate
            ? 'fence'
            : group === 'flora'
              ? 'nature'
              : 'prop';
      catalog.push({
        id: `scenery:${artKey}`,
        name: `${folder === 'frostveil-town' ? 'Frost ' : ''}${prettyName(id)}`,
        category,
        biomes: ['frostveiltown'],
        layer: 'structure',
        kind: 'scenery',
        art: artKey,
        w,
        h,
        defaultScale: 1,
        rotatable: w !== h,
      });
    }
  }
}

function specForItem(item: SavedMapItem): SpriteSpec | undefined {
  if (item.layer === 'feature' || item.kind === 'pond' || item.kind === 'river' || item.kind === 'river-bridge' || item.kind === 'oasis' || item.kind === 'ice-lake') {
    return spriteSpecs.get(`water:${item.kind}`);
  }
  if (item.layer === 'tile-prop') {
    return spriteSpecs.get(`tileprop:${item.kind}`);
  }
  if (item.kind === 'wood-fence' || item.kind === 'stone-fence') {
    return spriteSpecs.get(`fence:${item.kind}:${item.facing === 1 ? 1 : 0}`);
  }
  if (item.kind === 'scenery' && item.art) {
    return spriteSpecs.get(`scenery:${item.art}`) ?? spriteSpecs.get(`prop:${item.art}`);
  }
  const bSpec = spriteSpecs.get(`building:${item.kind}`);
  if (bSpec) return bSpec;
  return spriteSpecs.get(`prop:${item.kind}`);
}

// ---- Town Conversion Helpers ----

let nextUid = 1;

function extractOverworldState(townId: EditableTownId, map: OverworldMap, plaza?: Cell): EditorState {
  const N = map.size;
  const ground: MapTile['ground'][][] = Array.from({ length: N }, () => Array<MapTile['ground']>(N).fill('grass'));
  const variants: number[][] = Array.from({ length: N }, () => Array<number>(N).fill(-1));
  const items: EditorItem[] = [];

  for (const t of map.tiles) {
    ground[t.gy][t.gx] = t.ground;
    if (t.prop) {
      items.push({
        uid: nextUid++,
        layer: 'tile-prop',
        kind: t.prop,
        at: { gx: t.gx, gy: t.gy },
        w: 1,
        h: 1,
        flipped: t.flipped || undefined,
      });
    }
  }
  for (const f of map.features ?? []) {
    items.push({
      uid: nextUid++,
      layer: 'feature',
      kind: f.kind,
      at: { gx: f.at.gx, gy: f.at.gy },
      w: f.w,
      h: f.h,
      scale: f.scale,
    });
  }
  for (const s of map.structures ?? []) {
    items.push({
      uid: nextUid++,
      layer: 'structure',
      kind: s.kind,
      art: s.art,
      at: { gx: s.at.gx, gy: s.at.gy },
      w: s.w,
      h: s.h,
      scale: s.scale,
      facing: s.facing,
      flipped: s.flipped,
      stage: s.stage,
    });
  }

  return {
    townId,
    biome: townId,
    size: N,
    ground,
    variants,
    items,
    markers: {
      plaza: plaza ? { ...plaza } : undefined,
      labels: map.labels ? map.labels.map((l) => ({ text: l.text, at: { ...l.at } })) : undefined,
    },
  };
}

function buildDefaultState(townId: TownChoice, blankBiome: EditableTownId = 'home', blankSize = 36): EditorState {
  if (townId === 'blank') {
    const ground: MapTile['ground'][][] = Array.from({ length: blankSize }, () =>
      Array<MapTile['ground']>(blankSize).fill('grass'),
    );
    const variants: number[][] = Array.from({ length: blankSize }, () => Array<number>(blankSize).fill(-1));
    return {
      townId: 'blank',
      biome: blankBiome,
      size: blankSize,
      ground,
      variants,
      items: [],
      markers: { plaza: { gx: Math.floor(blankSize / 2), gy: Math.floor(blankSize / 2) } },
    };
  }
  if (townId === 'home') {
    return extractOverworldState('home', buildHomeTown({ ignoreOverride: true }), HOME_RALLY);
  }
  if (townId === 'steppetown') {
    return extractOverworldState('steppetown', buildSteppeTown({ ignoreOverride: true }), STEPPE_TOWN_PLAZA);
  }
  if (townId === 'frostveiltown') {
    return extractOverworldState('frostveiltown', buildFrostveilTown({ ignoreOverride: true }), FROSTVEIL_TOWN_PLAZA);
  }
  // Lanternhold ('town')
  const layout = buildTown({ ignoreOverride: true });
  const ground: MapTile['ground'][][] = layout.ground.map((row) => [...row]);
  const variants: number[][] = Array.from({ length: layout.size }, () => Array<number>(layout.size).fill(-1));
  const items: EditorItem[] = layout.features.map((f) => ({
    uid: nextUid++,
    layer: f.kind === 'pond' ? 'feature' : 'town-feature',
    kind: f.kind === 'storage' ? 'storage-house' : f.kind,
    at: { gx: f.at.gx, gy: f.at.gy },
    w: f.w,
    h: f.h,
    scale: f.scale,
    facing: f.facing,
    flipped: f.flipped,
  }));
  return {
    townId: 'town',
    biome: 'town',
    size: layout.size,
    ground,
    variants,
    items,
    markers: {
      plaza: { ...TOWN_PLAZA },
      lots: WORK_LOTS.map((l) => ({
        ...l,
        min: { ...l.min },
        max: { ...l.max },
        gate: { ...l.gate },
        spots: l.spots.map((s) => ({ ...s })),
      })),
    },
  };
}

function hydrateSavedLayout(townId: TownChoice, saved: SavedTownLayout, fallbackBiome: EditableTownId): EditorState {
  const N = saved.size;
  const variants: number[][] = saved.variants
    ? saved.variants.map((r) => [...r])
    : Array.from({ length: N }, () => Array<number>(N).fill(-1));
  const biome: EditableTownId = townId === 'blank' ? fallbackBiome : townId;
  return {
    townId,
    biome,
    size: N,
    ground: saved.ground.map((r) => [...r]),
    variants,
    items: saved.items.map((it) => ({ ...it, at: { ...it.at }, uid: nextUid++ })),
    markers: saved.markers ? JSON.parse(JSON.stringify(saved.markers)) : {},
  };
}

function serializeState(st: EditorState): SavedTownLayout {
  const hasVariants = st.variants.some((r) => r.some((v) => v >= 0));
  return {
    version: 1,
    townId: st.townId,
    size: st.size,
    ground: st.ground.map((r) => [...r]),
    ...(hasVariants ? { variants: st.variants.map((r) => [...r]) } : {}),
    items: st.items.map(({ uid: _uid, ...rest }) => ({
      ...rest,
      at: { gx: rest.at.gx, gy: rest.at.gy },
    })),
    markers: st.markers,
  };
}

// ---- Editor App ----

initCatalog();

const canvas = document.getElementById('editor-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const topbar = document.getElementById('topbar')!;
const drawer = document.getElementById('drawer')!;
const inspector = document.getElementById('inspector')!;
const restoreUiBtn = document.getElementById('restore-ui-btn')!;
const toastEl = document.getElementById('toast')!;
const coordPill = document.getElementById('coord-pill')!;
const townSelect = document.getElementById('town-select') as HTMLSelectElement;
const customBadge = document.getElementById('custom-badge')!;
const assetGridEl = document.getElementById('asset-grid')!;
const tilePaletteEl = document.getElementById('tile-palette')!;
const blankSettingsEl = document.getElementById('blank-settings')!;
const blankBiomeSelect = document.getElementById('blank-biome-select') as HTMLSelectElement;
const blankSizeSelect = document.getElementById('blank-size-select') as HTMLSelectElement;
const assetSearchInput = document.getElementById('asset-search') as HTMLInputElement;
const undoBtn = document.getElementById('undo-btn') as HTMLButtonElement;
const redoBtn = document.getElementById('redo-btn') as HTMLButtonElement;
const saveBtn = document.getElementById('save-btn') as HTMLButtonElement;
const moreBtn = document.getElementById('more-btn')!;
const moreMenu = document.getElementById('more-menu')!;
const importFileInput = document.getElementById('import-file-input') as HTMLInputElement;

let state: EditorState = buildDefaultState('home');
let savedTowns = new Set<string>();
let tool: ToolMode = 'select';
let drawerOpen = true;
let uiHidden = false;
let showGrid = false;
let showFootprints = false;
let showMarkers = false;

let assetScope: 'biome' | 'all' = 'biome';
let assetCategory: 'all' | AssetCategory = 'all';
let assetSearch = '';
let selectedCatalogId: string | null = null;
let ghostFlipped = false;
let ghostFacing: 0 | 1 = 0;
let ghostSwapSize = false;

let activeGround: MapTile['ground'] = 'grass';
let tileBrush: '1' | '2' | '3' | 'fill' = '1';
let tileVariant = -1;

let selectedUid: number | null = null;
let hoverCell: Cell | null = null;

// Camera (world coordinates -> screen)
let camX = 0;
let camY = 0;
let camZoom = 1;

// Interaction state
let panning = false;
let panStartScreen = { x: 0, y: 0 };
let panStartCam = { x: 0, y: 0 };
let spaceDown = false;

let draggingItem: { uid: number; grabOffsetGx: number; grabOffsetGy: number; moved: boolean } | null = null;
let draggingMarker: { kind: 'plaza' | 'label'; index?: number; moved: boolean } | null = null;
let paintingTiles = false;
let erasingAssets = false;
let paintSnapshotTaken = false;

// Undo / Redo stacks
const undoStack: string[] = [];
const redoStack: string[] = [];
const MAX_HISTORY = 60;

// Cached render order for accurate front-to-back picking
interface RenderedItemBox {
  item: EditorItem;
  screenX: number;
  screenY: number;
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
  waterLayer: boolean;
}
let lastRenderedItems: RenderedItemBox[] = [];

function getProjection(): IsoProjection {
  return { originX: state.size * 32, originY: 0, halfW: 32, halfH: 16 };
}

function screenToWorld(sx: number, sy: number): { x: number; y: number } {
  return {
    x: (sx - canvas.width / 2) / camZoom + camX,
    y: (sy - canvas.height / 2) / camZoom + camY,
  };
}

function worldToGrid(wx: number, wy: number): GridPoint {
  const proj = getProjection();
  return screenDeltaToGrid(proj, wx - proj.originX, wy - proj.originY);
}

function screenToCell(sx: number, sy: number): Cell {
  const w = screenToWorld(sx, sy);
  const g = worldToGrid(w.x, w.y);
  return { gx: Math.floor(g.gx), gy: Math.floor(g.gy) };
}

function inBounds(c: Cell): boolean {
  return c.gx >= 0 && c.gy >= 0 && c.gx < state.size && c.gy < state.size;
}

function centerCamera(): void {
  const proj = getProjection();
  const center = project(proj, { gx: state.size / 2, gy: state.size / 2 });
  camX = center.x;
  camY = center.y;
  const mapW = state.size * 64;
  const mapH = state.size * 32;
  const fit = Math.min((window.innerWidth * 0.9) / mapW, (window.innerHeight * 0.85) / mapH);
  camZoom = Math.max(0.45, Math.min(2, fit));
}

let toastTimer = 0;
function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.add('hidden'), 2400);
}

// ---- History & Local Backup ----

function draftKey(townId: TownChoice): string {
  return `last-lantern-map-editor-draft:${townId}`;
}

function pushUndo(): void {
  undoStack.push(JSON.stringify(serializeState(state)));
  if (undoStack.length > MAX_HISTORY) undoStack.shift();
  redoStack.length = 0;
  updateHistoryButtons();
}

function saveDraft(): void {
  try {
    localStorage.setItem(draftKey(state.townId), JSON.stringify(serializeState(state)));
  } catch {
    // Ignore storage quota errors
  }
}

function updateHistoryButtons(): void {
  undoBtn.disabled = undoStack.length === 0;
  redoBtn.disabled = redoStack.length === 0;
}

function undo(): void {
  const prev = undoStack.pop();
  if (!prev) return;
  redoStack.push(JSON.stringify(serializeState(state)));
  state = hydrateSavedLayout(state.townId, JSON.parse(prev), state.biome);
  selectedUid = null;
  updateInspector();
  updateHistoryButtons();
  saveDraft();
  render();
}

function redo(): void {
  const next = redoStack.pop();
  if (!next) return;
  undoStack.push(JSON.stringify(serializeState(state)));
  state = hydrateSavedLayout(state.townId, JSON.parse(next), state.biome);
  selectedUid = null;
  updateInspector();
  updateHistoryButtons();
  saveDraft();
  render();
}

// ---- Load / Save via Vite Plugin ----

async function refreshSavedStatus(): Promise<void> {
  try {
    const res = await fetch('/__tools/map-editor/status');
    if (res.ok) {
      const data = (await res.json()) as { saved: string[] };
      savedTowns = new Set(data.saved);
      updateCustomBadge();
    }
  } catch {
    // Offline / static preview
  }
}

function updateCustomBadge(): void {
  const hasCustom = state.townId !== 'blank' && savedTowns.has(state.townId);
  customBadge.classList.toggle('hidden', !hasCustom);
  saveBtn.disabled = state.townId === 'blank';
  saveBtn.title =
    state.townId === 'blank'
      ? 'Use Export JSON for Blank Canvas, or pick a town to save directly to the game'
      : 'Save directly to live game JSON (Ctrl+S)';
}

async function loadTown(townId: TownChoice): Promise<void> {
  undoStack.length = 0;
  redoStack.length = 0;
  selectedUid = null;

  let loaded: EditorState | null = null;

  // 1. Try local draft first if user has unsaved edits in browser
  const rawDraft = localStorage.getItem(draftKey(townId));
  if (rawDraft) {
    try {
      const parsed = JSON.parse(rawDraft) as SavedTownLayout;
      if (parsed.version === 1 && Array.isArray(parsed.ground)) {
        loaded = hydrateSavedLayout(townId, parsed, blankBiomeSelect.value as EditableTownId);
      }
    } catch {
      // Ignore corrupt draft
    }
  }

  // 2. Otherwise check saved custom JSON on disk
  if (!loaded && townId !== 'blank') {
    try {
      const res = await fetch(`/__tools/map-editor/load?town=${encodeURIComponent(townId)}`);
      if (res.ok) {
        const data = (await res.json()) as { exists: boolean; layout?: SavedTownLayout };
        if (data.exists && data.layout) {
          loaded = hydrateSavedLayout(townId, data.layout, townId);
        }
      }
    } catch {
      // Ignore
    }
  }

  // 3. Fallback to default authored town
  if (!loaded) {
    loaded = buildDefaultState(
      townId,
      blankBiomeSelect.value as EditableTownId,
      Number(blankSizeSelect.value) || 36,
    );
  }

  state = loaded;
  blankSettingsEl.classList.toggle('hidden', townId !== 'blank');
  activeGround = TILE_SETS[state.biome].grounds[0].id;
  updateCustomBadge();
  updateHistoryButtons();
  updateInspector();
  await preloadActiveImages();
  renderTilePalette();
  renderAssetPalette();
  centerCamera();
  render();
}

async function saveToGame(): Promise<void> {
  if (state.townId === 'blank') {
    showToast('Use Export JSON for Blank Canvas');
    return;
  }
  const payload = serializeState(state);
  try {
    const res = await fetch(`/__tools/map-editor/save?town=${encodeURIComponent(state.townId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { ok?: boolean; path?: string; error?: string };
    if (!res.ok || !data.ok) throw new Error(data.error ?? 'Save failed');
    savedTowns.add(state.townId);
    localStorage.removeItem(draftKey(state.townId));
    updateCustomBadge();
    showToast(`Saved to ${data.path} — live game updated!`);
  } catch (err) {
    showToast(`Save error: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function resetToDefault(): Promise<void> {
  const name = townSelect.options[townSelect.selectedIndex]?.text ?? state.townId;
  if (!window.confirm(`Reset ${name} back to its original default layout?`)) return;
  localStorage.removeItem(draftKey(state.townId));
  if (state.townId !== 'blank') {
    try {
      await fetch(`/__tools/map-editor/reset?town=${encodeURIComponent(state.townId)}`, { method: 'DELETE' });
      savedTowns.delete(state.townId);
    } catch {
      // Ignore
    }
  }
  pushUndo();
  state = buildDefaultState(
    state.townId,
    blankBiomeSelect.value as EditableTownId,
    Number(blankSizeSelect.value) || 36,
  );
  selectedUid = null;
  updateCustomBadge();
  updateInspector();
  render();
  showToast('Restored default layout');
}

// ---- Preloading ----

async function preloadActiveImages(): Promise<void> {
  const urls = new Set<string>();
  urls.add(TILE_SETS[state.biome].url);
  for (const spec of spriteSpecs.values()) urls.add(spec.url);
  await Promise.all([...urls].map(loadImage));
}

// ---- UI Rendering: Tile Palette & Asset Palette ----

function renderTilePalette(): void {
  const ts = TILE_SETS[state.biome];
  const img = imageCache.get(ts.url);
  tilePaletteEl.innerHTML = '';

  for (const g of ts.grounds) {
    const row = ts.rows[g.id] ?? 0;
    const btn = document.createElement('button');
    btn.className = `tile-swatch${activeGround === g.id ? ' selected' : ''}`;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 32;
    const cctx = c.getContext('2d')!;
    cctx.imageSmoothingEnabled = false;
    if (img && img.complete && img.naturalWidth > 0) {
      cctx.drawImage(img, 0, row * 32, 64, 32, 0, 0, 64, 32);
    }
    const label = document.createElement('span');
    label.className = 'asset-name';
    label.textContent = g.label;
    btn.append(c, label);
    btn.addEventListener('click', () => {
      activeGround = g.id;
      setTool('tile');
      renderTilePalette();
    });
    tilePaletteEl.appendChild(btn);
  }
}

function renderAssetPalette(): void {
  const q = assetSearch.trim().toLowerCase();
  const filtered = catalog.filter((entry) => {
    if (assetScope === 'biome' && state.townId !== 'blank' && !entry.biomes.includes(state.townId)) {
      return false;
    }
    if (assetCategory !== 'all' && entry.category !== assetCategory) return false;
    if (q && !entry.name.toLowerCase().includes(q) && !entry.kind.toLowerCase().includes(q)) return false;
    return true;
  });

  assetGridEl.innerHTML = '';
  for (const entry of filtered) {
    const card = document.createElement('button');
    card.className = `asset-card${selectedCatalogId === entry.id && tool === 'place' ? ' selected' : ''}`;
    card.title = `${entry.name} (${entry.w}×${entry.h})`;

    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'asset-thumb';
    const tc = document.createElement('canvas');
    tc.width = 72;
    tc.height = 60;
    drawCatalogThumb(tc, entry);
    thumbWrap.appendChild(tc);

    const meta = document.createElement('div');
    meta.className = 'asset-meta';
    meta.innerHTML = `<div class="asset-name">${entry.name}</div><div class="asset-size">${entry.w}×${entry.h}</div>`;

    card.append(thumbWrap, meta);
    card.addEventListener('click', () => {
      selectedCatalogId = entry.id;
      ghostFlipped = false;
      ghostFacing = entry.facing ?? 0;
      ghostSwapSize = false;
      setTool('place');
      renderAssetPalette();
    });
    assetGridEl.appendChild(card);
  }
}

function drawCatalogThumb(tc: HTMLCanvasElement, entry: CatalogEntry): void {
  const spec = specForItem({
    layer: entry.layer,
    kind: entry.kind,
    art: entry.art,
    at: { gx: 0, gy: 0 },
    w: entry.w,
    h: entry.h,
    facing: entry.facing,
  });
  if (!spec) return;
  const img = imageCache.get(spec.url);
  if (!img || !img.complete || img.naturalWidth === 0) return;

  const tctx = tc.getContext('2d')!;
  tctx.imageSmoothingEnabled = false;
  const sw = spec.frameW ?? img.naturalWidth;
  const sh = spec.frameH ?? img.naturalHeight;
  const sy = spec.srcY ?? 0;
  const scale = Math.min((tc.width - 6) / sw, (tc.height - 6) / sh, 2);
  const dw = Math.round(sw * scale);
  const dh = Math.round(sh * scale);
  const dx = Math.round((tc.width - dw) / 2);
  const dy = Math.round((tc.height - dh) / 2);
  tctx.drawImage(img, 0, sy, sw, sh, dx, dy, dw, dh);
}

// ---- Tool & Inspector Helpers ----

function setTool(next: ToolMode): void {
  tool = next;
  if (tool !== 'select') {
    selectedUid = null;
    updateInspector();
  }
  document.querySelectorAll<HTMLButtonElement>('#tool-group .tool-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tool === tool);
  });
  canvas.style.cursor =
    tool === 'tile' || tool === 'place' ? 'crosshair' : tool === 'erase' ? 'not-allowed' : 'default';
  render();
}

function getSelectedItem(): EditorItem | undefined {
  if (selectedUid === null) return undefined;
  return state.items.find((i) => i.uid === selectedUid);
}

function updateInspector(): void {
  const item = getSelectedItem();
  if (!item || uiHidden) {
    inspector.classList.add('hidden');
    return;
  }
  inspector.classList.remove('hidden');
  document.getElementById('insp-name')!.textContent = prettyName(item.art ?? item.kind);
  document.getElementById('insp-coords')!.textContent = `(${item.at.gx}, ${item.at.gy}) · ${item.w}×${item.h}`;
  document.getElementById('insp-scale-val')!.textContent = `${(item.scale ?? 1).toFixed(2).replace(/\.00$/, '.0')}×`;
}

// ---- Canvas Rendering ----

function resizeCanvas(): void {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  render();
}

function computeOverlapCells(): Set<string> {
  const counts = new Map<string, number>();
  const overlaps = new Set<string>();
  for (const item of state.items) {
    const spec = specForItem(item);
    if (spec?.waterLayer || item.kind === 'crop' || item.kind === 'tall-savanna-grass' || item.kind === 'flower-bed') continue;
    for (let x = item.at.gx; x < item.at.gx + item.w; x++) {
      for (let y = item.at.gy; y < item.at.gy + item.h; y++) {
        const k = `${x},${y}`;
        const n = (counts.get(k) ?? 0) + 1;
        counts.set(k, n);
        if (n > 1) overlaps.add(k);
      }
    }
  }
  return overlaps;
}

function drawIsoDiamond(proj: IsoProjection, gx: number, gy: number, w = 1, h = 1): void {
  const p0 = project(proj, { gx, gy });
  const p1 = project(proj, { gx: gx + w, gy });
  const p2 = project(proj, { gx: gx + w, gy: gy + h });
  const p3 = project(proj, { gx, gy: gy + h });
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p3.x, p3.y);
  ctx.closePath();
}

function drawItemSprite(
  item: SavedMapItem,
  proj: IsoProjection,
  alpha = 1,
): { drawX: number; drawY: number; drawW: number; drawH: number; waterLayer: boolean } | null {
  const spec = specForItem(item);
  if (!spec) return null;
  const img = imageCache.get(spec.url);
  if (!img || !img.complete || img.naturalWidth === 0) return null;

  const sw = spec.frameW ?? img.naturalWidth;
  const sh = spec.frameH ?? img.naturalHeight;
  const sy = spec.srcY ?? 0;
  const totalScale = (item.scale ?? 1) * spec.baseScale;
  const dw = sw * totalScale;
  const dh = sh * totalScale;

  const anchorPt =
    spec.anchorMode === 'top'
      ? project(proj, item.at)
      : project(proj, { gx: item.at.gx + item.w / 2, gy: item.at.gy + item.h / 2 });

  const ax = Math.round(anchorPt.x);
  const ay = Math.round(anchorPt.y + spec.offsetY);
  const drawX = ax - dw * spec.originX;
  const drawY = ay - dh * spec.originY;

  ctx.save();
  ctx.globalAlpha = alpha;
  if (item.flipped) {
    ctx.translate(ax, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(img, 0, sy, sw, sh, -dw * spec.originX, drawY, dw, dh);
  } else {
    ctx.drawImage(img, 0, sy, sw, sh, drawX, drawY, dw, dh);
  }
  ctx.restore();

  return {
    drawX: item.flipped ? ax - dw * (1 - spec.originX) : drawX,
    drawY,
    drawW: dw,
    drawH: dh,
    waterLayer: !!spec.waterLayer,
  };
}

function render(): void {
  const ts = TILE_SETS[state.biome];
  ctx.save();
  ctx.fillStyle = ts.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;

  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(camZoom, camZoom);
  ctx.translate(-camX, -camY);

  const proj = getProjection();
  const tilesImg = imageCache.get(ts.url);

  // 1. Ground tiles (skip cells covered by river art on Lanternhold)
  const riverMask = new Set<string>();
  for (const it of state.items) {
    if (it.kind === 'river' || it.kind === 'river-bridge') {
      for (let x = it.at.gx; x < it.at.gx + it.w; x++) {
        for (let y = it.at.gy; y < it.at.gy + it.h; y++) {
          riverMask.add(`${x},${y}`);
        }
      }
    }
  }

  if (tilesImg && tilesImg.complete && tilesImg.naturalWidth > 0) {
    for (let gy = 0; gy < state.size; gy++) {
      for (let gx = 0; gx < state.size; gx++) {
        if (riverMask.has(`${gx},${gy}`)) continue;
        const g = state.ground[gy][gx];
        const row = ts.rows[g] ?? 0;
        const explicitV = state.variants[gy]?.[gx];
        const variant = explicitV >= 0 && explicitV <= 3 ? explicitV : hashCell(gx, gy) % 4;
        const pt = project(proj, cellCenter(gx, gy));
        ctx.drawImage(tilesImg, variant * 64, row * 32, 64, 32, pt.x - 32, pt.y - 16, 64, 32);
      }
    }
  }

  // 2. Water features (under buildings/props)
  const waterItems: EditorItem[] = [];
  const depthItems: EditorItem[] = [];
  for (const item of state.items) {
    const spec = specForItem(item);
    if (spec?.waterLayer) waterItems.push(item);
    else depthItems.push(item);
  }

  lastRenderedItems = [];
  for (const item of waterItems) {
    const box = drawItemSprite(item, proj, 1);
    if (box) {
      lastRenderedItems.push({ item, screenX: 0, screenY: 0, ...box });
    }
  }

  // 3. Optional Grid overlay (OFF by default)
  if (showGrid) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1 / camZoom;
    for (let i = 0; i <= state.size; i++) {
      const a = project(proj, { gx: i, gy: 0 });
      const b = project(proj, { gx: i, gy: state.size });
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      const c = project(proj, { gx: 0, gy: i });
      const d = project(proj, { gx: state.size, gy: i });
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Optional Footprints & Overlap Warnings (OFF by default)
  if (showFootprints) {
    const overlaps = computeOverlapCells();
    ctx.save();
    for (const item of depthItems) {
      drawIsoDiamond(proj, item.at.gx, item.at.gy, item.w, item.h);
      ctx.fillStyle = item.uid === selectedUid ? 'rgba(229, 184, 105, 0.24)' : 'rgba(92, 200, 255, 0.14)';
      ctx.fill();
      ctx.strokeStyle = item.uid === selectedUid ? 'rgba(229, 184, 105, 0.9)' : 'rgba(92, 200, 255, 0.45)';
      ctx.lineWidth = 1.2 / camZoom;
      ctx.stroke();
    }
    for (const k of overlaps) {
      const [gx, gy] = k.split(',').map(Number);
      drawIsoDiamond(proj, gx, gy, 1, 1);
      ctx.fillStyle = 'rgba(239, 95, 95, 0.36)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 110, 110, 0.95)';
      ctx.lineWidth = 1.5 / camZoom;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 5. Depth-sorted buildings, fences, props, trees, crops
  const isoBoxes: IsoBox[] = depthItems.map((it) => {
    const center = project(proj, { gx: it.at.gx + it.w / 2, gy: it.at.gy + it.h / 2 });
    return {
      minGx: it.at.gx,
      maxGx: it.at.gx + it.w,
      minGy: it.at.gy,
      maxGy: it.at.gy + it.h,
      tieY: center.y + ((it.w + it.h) * proj.halfH) / 2,
    };
  });
  const ranks = sortIsoDepths(isoBoxes);
  const ordered = depthItems
    .map((item, idx) => ({ item, rank: ranks[idx] }))
    .sort((a, b) => a.rank - b.rank);

  for (const { item } of ordered) {
    const box = drawItemSprite(item, proj, 1);
    if (box) {
      lastRenderedItems.push({ item, screenX: 0, screenY: 0, ...box });
    }
  }

  // 6. Selected asset highlight (subtle golden footprint diamond)
  const sel = getSelectedItem();
  if (sel) {
    ctx.save();
    drawIsoDiamond(proj, sel.at.gx, sel.at.gy, sel.w, sel.h);
    ctx.fillStyle = 'rgba(229, 184, 105, 0.16)';
    ctx.fill();
    ctx.strokeStyle = '#f3cb78';
    ctx.lineWidth = 2 / camZoom;
    ctx.stroke();
    ctx.restore();
  }

  // 7. Live ghost preview for Place or Tile brush
  if (hoverCell && inBounds(hoverCell)) {
    if (tool === 'tile') {
      const sz = tileBrush === 'fill' ? 1 : Number(tileBrush);
      const half = Math.floor(sz / 2);
      ctx.save();
      drawIsoDiamond(proj, hoverCell.gx - half, hoverCell.gy - half, sz, sz);
      ctx.fillStyle = 'rgba(229, 184, 105, 0.22)';
      ctx.fill();
      ctx.strokeStyle = '#f3cb78';
      ctx.lineWidth = 1.6 / camZoom;
      ctx.stroke();
      ctx.restore();
    } else if (tool === 'place' && selectedCatalogId) {
      const entry = catalog.find((c) => c.id === selectedCatalogId);
      if (entry) {
        const w = ghostSwapSize ? entry.h : entry.w;
        const h = ghostSwapSize ? entry.w : entry.h;
        const ghost: SavedMapItem = {
          layer: entry.layer,
          kind: entry.kind,
          art: entry.art,
          at: { gx: hoverCell.gx, gy: hoverCell.gy },
          w,
          h,
          scale: entry.defaultScale,
          facing: entry.facing !== undefined ? ghostFacing : undefined,
          flipped: ghostFlipped || ghostSwapSize || undefined,
        };
        ctx.save();
        drawIsoDiamond(proj, ghost.at.gx, ghost.at.gy, ghost.w, ghost.h);
        ctx.fillStyle = 'rgba(130, 230, 175, 0.2)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(130, 230, 175, 0.85)';
        ctx.lineWidth = 1.5 / camZoom;
        ctx.stroke();
        ctx.restore();
        drawItemSprite(ghost, proj, 0.72);
      }
    }
  }

  // 8. Optional Gameplay Markers overlay (OFF by default)
  if (showMarkers) {
    ctx.save();
    // Work lots (Lanternhold)
    for (const lot of state.markers.lots ?? []) {
      drawIsoDiamond(proj, lot.min.gx, lot.min.gy, lot.max.gx - lot.min.gx + 1, lot.max.gy - lot.min.gy + 1);
      ctx.fillStyle = 'rgba(229, 184, 105, 0.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(229, 184, 105, 0.85)';
      ctx.lineWidth = 2 / camZoom;
      ctx.stroke();
      const c = project(proj, { gx: (lot.min.gx + lot.max.gx + 1) / 2, gy: lot.min.gy - 0.2 });
      ctx.font = 'bold 14px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#08090d';
      ctx.fillText(lot.name, c.x + 1, c.y + 1);
      ctx.fillStyle = '#f5dc9d';
      ctx.fillText(lot.name, c.x, c.y);
    }
    // Labels (Steppe / Frostveil farms)
    for (const label of state.markers.labels ?? []) {
      const c = project(proj, label.at);
      ctx.font = 'bold 14px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#08090d';
      ctx.fillText(label.text, c.x + 1, c.y + 1);
      ctx.fillStyle = '#f5dc9d';
      ctx.fillText(label.text, c.x, c.y);
    }
    // Plaza / Spawn point
    if (state.markers.plaza) {
      const p = project(proj, cellCenter(state.markers.plaza.gx, state.markers.plaza.gy));
      drawIsoDiamond(proj, state.markers.plaza.gx, state.markers.plaza.gy, 1, 1);
      ctx.fillStyle = 'rgba(110, 230, 165, 0.35)';
      ctx.fill();
      ctx.strokeStyle = '#79f0b0';
      ctx.lineWidth = 2 / camZoom;
      ctx.stroke();
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#79f0b0';
      ctx.fillText('SPAWN / PLAZA', p.x, p.y - 12);
    }
    ctx.restore();
  }

  ctx.restore();
}

// ---- Picking & Editing Operations ----

function pickItemAtWorld(wx: number, wy: number): EditorItem | undefined {
  // Iterate front-to-back (depthItems are at the end, waterItems at the start)
  for (let i = lastRenderedItems.length - 1; i >= 0; i--) {
    const r = lastRenderedItems[i];
    if (wx >= r.drawX && wx <= r.drawX + r.drawW && wy >= r.drawY && wy <= r.drawY + r.drawH) {
      return r.item;
    }
  }
  // Fallback: check footprint diamond under cell
  const cell = { gx: Math.floor(worldToGrid(wx, wy).gx), gy: Math.floor(worldToGrid(wx, wy).gy) };
  for (let i = lastRenderedItems.length - 1; i >= 0; i--) {
    const it = lastRenderedItems[i].item;
    if (cell.gx >= it.at.gx && cell.gx < it.at.gx + it.w && cell.gy >= it.at.gy && cell.gy < it.at.gy + it.h) {
      return it;
    }
  }
  return undefined;
}

function paintTileAt(c: Cell): void {
  if (!inBounds(c)) return;
  if (!paintSnapshotTaken) {
    pushUndo();
    paintSnapshotTaken = true;
  }

  if (tileBrush === 'fill') {
    const targetGround = state.ground[c.gy][c.gx];
    if (targetGround === activeGround && tileVariant < 0) return;
    const queue: Cell[] = [c];
    const visited = new Set<string>([`${c.gx},${c.gy}`]);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      state.ground[cur.gy][cur.gx] = activeGround;
      state.variants[cur.gy][cur.gx] = tileVariant;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cur.gx + dx;
        const ny = cur.gy + dy;
        const k = `${nx},${ny}`;
        if (nx >= 0 && ny >= 0 && nx < state.size && ny < state.size && !visited.has(k) && state.ground[ny][nx] === targetGround) {
          visited.add(k);
          queue.push({ gx: nx, gy: ny });
        }
      }
    }
    saveDraft();
    render();
    return;
  }

  const sz = Number(tileBrush);
  const half = Math.floor(sz / 2);
  let changed = false;
  for (let dy = -half; dy < -half + sz; dy++) {
    for (let dx = -half; dx < -half + sz; dx++) {
      const gx = c.gx + dx;
      const gy = c.gy + dy;
      if (gx < 0 || gy < 0 || gx >= state.size || gy >= state.size) continue;
      if (state.ground[gy][gx] !== activeGround || state.variants[gy][gx] !== tileVariant) {
        state.ground[gy][gx] = activeGround;
        state.variants[gy][gx] = tileVariant;
        changed = true;
      }
    }
  }
  if (changed) {
    saveDraft();
    render();
  }
}

function placeCatalogAssetAt(c: Cell): void {
  if (!selectedCatalogId || !inBounds(c)) return;
  const entry = catalog.find((e) => e.id === selectedCatalogId);
  if (!entry) return;
  pushUndo();
  const w = ghostSwapSize ? entry.h : entry.w;
  const h = ghostSwapSize ? entry.w : entry.h;
  const item: EditorItem = {
    uid: nextUid++,
    layer: state.townId === 'town' && entry.layer === 'structure' ? 'town-feature' : entry.layer,
    kind: entry.kind,
    art: entry.art,
    at: { gx: c.gx, gy: c.gy },
    w,
    h,
    scale: entry.defaultScale !== 1 ? entry.defaultScale : undefined,
    facing: entry.facing !== undefined ? ghostFacing : undefined,
    flipped: ghostFlipped || ghostSwapSize || undefined,
  };
  state.items.push(item);
  selectedUid = item.uid;
  updateInspector();
  saveDraft();
  render();
}

function flipSelected(): void {
  if (tool === 'place') {
    ghostFlipped = !ghostFlipped;
    render();
    return;
  }
  const item = getSelectedItem();
  if (!item) return;
  pushUndo();
  item.flipped = !item.flipped || undefined;
  saveDraft();
  render();
}

function rotateSelected(): void {
  if (tool === 'place') {
    const entry = catalog.find((c) => c.id === selectedCatalogId);
    if (entry?.facing !== undefined) ghostFacing = ghostFacing === 0 ? 1 : 0;
    else if (entry && entry.w !== entry.h) ghostSwapSize = !ghostSwapSize;
    render();
    return;
  }
  const item = getSelectedItem();
  if (!item) return;
  pushUndo();
  if (item.kind === 'wood-fence' || item.kind === 'stone-fence') {
    item.facing = item.facing === 1 ? 0 : 1;
  } else if (item.w !== item.h) {
    const tmp = item.w;
    item.w = item.h;
    item.h = tmp;
    item.flipped = !item.flipped || undefined;
  } else {
    item.flipped = !item.flipped || undefined;
  }
  updateInspector();
  saveDraft();
  render();
}

function scaleSelected(delta: number): void {
  const item = getSelectedItem();
  if (!item) return;
  pushUndo();
  const cur = item.scale ?? 1;
  const next = Math.max(0.25, Math.min(3, Math.round((cur + delta) * 20) / 20));
  item.scale = next === 1 ? undefined : next;
  updateInspector();
  saveDraft();
  render();
}

function duplicateSelected(): void {
  const item = getSelectedItem();
  if (!item) return;
  pushUndo();
  const copy: EditorItem = {
    ...item,
    uid: nextUid++,
    at: { gx: Math.min(state.size - item.w, item.at.gx + 1), gy: item.at.gy },
  };
  state.items.push(copy);
  selectedUid = copy.uid;
  updateInspector();
  saveDraft();
  render();
}

function deleteSelected(): void {
  if (selectedUid === null) return;
  const idx = state.items.findIndex((i) => i.uid === selectedUid);
  if (idx < 0) return;
  pushUndo();
  state.items.splice(idx, 1);
  selectedUid = null;
  updateInspector();
  saveDraft();
  render();
}

// ---- Pointer & Keyboard Events ----

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('pointerdown', (e) => {
  moreMenu.classList.add('hidden');
  canvas.setPointerCapture(e.pointerId);

  // Panning: middle mouse, right mouse, or Space + left mouse
  if (e.button === 1 || e.button === 2 || (e.button === 0 && spaceDown)) {
    panning = true;
    panStartScreen = { x: e.clientX, y: e.clientY };
    panStartCam = { x: camX, y: camY };
    canvas.style.cursor = 'grabbing';
    return;
  }

  if (e.button !== 0) return;
  const cell = screenToCell(e.clientX, e.clientY);
  const world = screenToWorld(e.clientX, e.clientY);

  // Alt+Click eyedropper for ground tiles
  if (e.altKey && inBounds(cell)) {
    activeGround = state.ground[cell.gy][cell.gx];
    setTool('tile');
    renderTilePalette();
    showToast(`Picked tile: ${activeGround}`);
    return;
  }

  if (tool === 'tile') {
    paintingTiles = true;
    paintSnapshotTaken = false;
    paintTileAt(cell);
    return;
  }

  if (tool === 'place') {
    placeCatalogAssetAt(cell);
    return;
  }

  if (tool === 'erase') {
    erasingAssets = true;
    paintSnapshotTaken = false;
    const hit = pickItemAtWorld(world.x, world.y);
    if (hit) {
      pushUndo();
      paintSnapshotTaken = true;
      state.items = state.items.filter((i) => i.uid !== hit.uid);
      saveDraft();
      render();
    }
    return;
  }

  // Select / Move mode
  if (showMarkers && state.markers.plaza && cell.gx === state.markers.plaza.gx && cell.gy === state.markers.plaza.gy) {
    draggingMarker = { kind: 'plaza', moved: false };
    return;
  }

  const hit = pickItemAtWorld(world.x, world.y);
  if (hit) {
    selectedUid = hit.uid;
    updateInspector();
    draggingItem = {
      uid: hit.uid,
      grabOffsetGx: cell.gx - hit.at.gx,
      grabOffsetGy: cell.gy - hit.at.gy,
      moved: false,
    };
    render();
  } else {
    selectedUid = null;
    updateInspector();
    // Left-drag on empty space pans smoothly!
    panning = true;
    panStartScreen = { x: e.clientX, y: e.clientY };
    panStartCam = { x: camX, y: camY };
    canvas.style.cursor = 'grabbing';
    render();
  }
});

canvas.addEventListener('pointermove', (e) => {
  const cell = screenToCell(e.clientX, e.clientY);
  hoverCell = cell;
  if (inBounds(cell) && !uiHidden) {
    coordPill.textContent = `${cell.gx}, ${cell.gy}`;
    coordPill.classList.remove('hidden');
  } else {
    coordPill.classList.add('hidden');
  }

  if (panning) {
    camX = panStartCam.x - (e.clientX - panStartScreen.x) / camZoom;
    camY = panStartCam.y - (e.clientY - panStartScreen.y) / camZoom;
    render();
    return;
  }

  if (paintingTiles && tool === 'tile') {
    paintTileAt(cell);
    return;
  }

  if (erasingAssets && tool === 'erase') {
    const world = screenToWorld(e.clientX, e.clientY);
    const hit = pickItemAtWorld(world.x, world.y);
    if (hit) {
      if (!paintSnapshotTaken) {
        pushUndo();
        paintSnapshotTaken = true;
      }
      state.items = state.items.filter((i) => i.uid !== hit.uid);
      saveDraft();
      render();
    }
    return;
  }

  if (draggingMarker && inBounds(cell)) {
    if (draggingMarker.kind === 'plaza' && state.markers.plaza) {
      if (state.markers.plaza.gx !== cell.gx || state.markers.plaza.gy !== cell.gy) {
        if (!draggingMarker.moved) {
          pushUndo();
          draggingMarker.moved = true;
        }
        state.markers.plaza = { gx: cell.gx, gy: cell.gy };
        saveDraft();
        render();
      }
    }
    return;
  }

  if (draggingItem) {
    const item = state.items.find((i) => i.uid === draggingItem!.uid);
    if (!item) return;
    const nextGx = Math.max(0, Math.min(state.size - item.w, cell.gx - draggingItem.grabOffsetGx));
    const nextGy = Math.max(0, Math.min(state.size - item.h, cell.gy - draggingItem.grabOffsetGy));
    if (nextGx !== item.at.gx || nextGy !== item.at.gy) {
      if (!draggingItem.moved) {
        pushUndo();
        draggingItem.moved = true;
      }
      item.at = { gx: nextGx, gy: nextGy };
      updateInspector();
      saveDraft();
      render();
    }
    return;
  }

  if (tool === 'tile' || tool === 'place') render();
});

canvas.addEventListener('pointerup', (e) => {
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  panning = false;
  paintingTiles = false;
  erasingAssets = false;
  paintSnapshotTaken = false;
  draggingItem = null;
  draggingMarker = null;
  canvas.style.cursor =
    tool === 'tile' || tool === 'place' ? 'crosshair' : tool === 'erase' ? 'not-allowed' : 'default';
});

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const before = screenToWorld(e.clientX, e.clientY);
    const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
    camZoom = Math.max(0.35, Math.min(4, camZoom * factor));
    const after = screenToWorld(e.clientX, e.clientY);
    camX += before.x - after.x;
    camY += before.y - after.y;
    render();
  },
  { passive: false },
);

window.addEventListener('keydown', (e) => {
  if (document.activeElement === assetSearchInput) {
    if (e.key === 'Escape') assetSearchInput.blur();
    return;
  }

  if (e.code === 'Space') {
    spaceDown = true;
    canvas.style.cursor = 'grab';
    return;
  }

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) redo();
    else undo();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    redo();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    void saveToGame();
    return;
  }

  const key = e.key.toLowerCase();
  if (key === 'v' || e.key === 'Escape') setTool('select');
  else if (key === 'b') {
    setTool('tile');
    switchDrawerTab('tiles');
  } else if (key === 'p') {
    setTool('place');
    switchDrawerTab('assets');
  } else if (key === 'e') setTool('erase');
  else if (key === 'g') toggleGrid();
  else if (key === 'o') toggleFootprints();
  else if (key === 'm') toggleMarkers();
  else if (key === 'x') flipSelected();
  else if (key === 'r') rotateSelected();
  else if (key === 'd') duplicateSelected();
  else if (key === 'delete' || key === 'backspace') deleteSelected();
  else if (key === '0') {
    centerCamera();
    render();
  } else if (key === 'h') togglePureView();
  else if (e.key === 'Tab') {
    e.preventDefault();
    toggleDrawer();
  } else if (selectedUid !== null && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
    e.preventDefault();
    const item = getSelectedItem();
    if (!item) return;
    pushUndo();
    const dgx = key === 'arrowright' ? 1 : key === 'arrowleft' ? -1 : 0;
    const dgy = key === 'arrowdown' ? 1 : key === 'arrowup' ? -1 : 0;
    item.at = {
      gx: Math.max(0, Math.min(state.size - item.w, item.at.gx + dgx)),
      gy: Math.max(0, Math.min(state.size - item.h, item.at.gy + dgy)),
    };
    updateInspector();
    saveDraft();
    render();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    spaceDown = false;
    canvas.style.cursor =
      tool === 'tile' || tool === 'place' ? 'crosshair' : tool === 'erase' ? 'not-allowed' : 'default';
  }
});

// ---- UI Controls Wiring ----

function toggleDrawer(): void {
  drawerOpen = !drawerOpen;
  drawer.classList.toggle('collapsed', !drawerOpen);
  document.getElementById('toggle-drawer-btn')!.classList.toggle('active', drawerOpen);
}

function togglePureView(): void {
  uiHidden = !uiHidden;
  topbar.classList.toggle('hidden', uiHidden);
  drawer.classList.toggle('hidden', uiHidden);
  restoreUiBtn.classList.toggle('hidden', !uiHidden);
  if (uiHidden) coordPill.classList.add('hidden');
  updateInspector();
}

function toggleGrid(): void {
  showGrid = !showGrid;
  document.getElementById('toggle-grid-btn')!.classList.toggle('active', showGrid);
  render();
}

function toggleFootprints(): void {
  showFootprints = !showFootprints;
  document.getElementById('toggle-footprints-btn')!.classList.toggle('active', showFootprints);
  render();
}

function toggleMarkers(): void {
  showMarkers = !showMarkers;
  document.getElementById('toggle-markers-btn')!.classList.toggle('active', showMarkers);
  render();
}

function switchDrawerTab(tab: 'assets' | 'tiles'): void {
  document.querySelectorAll<HTMLButtonElement>('.drawer-tab').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  document.getElementById('tab-assets')!.classList.toggle('hidden', tab !== 'assets');
  document.getElementById('tab-tiles')!.classList.toggle('hidden', tab !== 'tiles');
}

document.getElementById('toggle-drawer-btn')!.addEventListener('click', toggleDrawer);
document.getElementById('hide-ui-btn')!.addEventListener('click', togglePureView);
restoreUiBtn.addEventListener('click', togglePureView);
document.getElementById('toggle-grid-btn')!.addEventListener('click', toggleGrid);
document.getElementById('toggle-footprints-btn')!.addEventListener('click', toggleFootprints);
document.getElementById('toggle-markers-btn')!.addEventListener('click', toggleMarkers);
document.getElementById('zoom-fit-btn')!.addEventListener('click', () => {
  centerCamera();
  render();
});
undoBtn.addEventListener('click', undo);
redoBtn.addEventListener('click', redo);
saveBtn.addEventListener('click', () => void saveToGame());

townSelect.addEventListener('change', () => void loadTown(townSelect.value as TownChoice));

document.querySelectorAll<HTMLButtonElement>('#tool-group .tool-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const t = btn.dataset.tool as ToolMode;
    setTool(t);
    if (t === 'tile') switchDrawerTab('tiles');
    else if (t === 'place') switchDrawerTab('assets');
  });
});

document.querySelectorAll<HTMLButtonElement>('.drawer-tab').forEach((btn) => {
  btn.addEventListener('click', () => switchDrawerTab(btn.dataset.tab as 'assets' | 'tiles'));
});

document.getElementById('scope-biome-btn')!.addEventListener('click', () => {
  assetScope = 'biome';
  document.getElementById('scope-biome-btn')!.classList.add('active');
  document.getElementById('scope-all-btn')!.classList.remove('active');
  renderAssetPalette();
});
document.getElementById('scope-all-btn')!.addEventListener('click', () => {
  assetScope = 'all';
  document.getElementById('scope-all-btn')!.classList.add('active');
  document.getElementById('scope-biome-btn')!.classList.remove('active');
  renderAssetPalette();
});

assetSearchInput.addEventListener('input', () => {
  assetSearch = assetSearchInput.value;
  renderAssetPalette();
});

document.querySelectorAll<HTMLButtonElement>('#cat-pills .cat-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    assetCategory = btn.dataset.cat as 'all' | AssetCategory;
    document.querySelectorAll('#cat-pills .cat-pill').forEach((b) => b.classList.toggle('active', b === btn));
    renderAssetPalette();
  });
});

document.querySelectorAll<HTMLButtonElement>('#brush-size-row .brush-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    tileBrush = btn.dataset.brush as '1' | '2' | '3' | 'fill';
    document.querySelectorAll('#brush-size-row .brush-btn').forEach((b) => b.classList.toggle('active', b === btn));
    setTool('tile');
  });
});

document.querySelectorAll<HTMLButtonElement>('#variant-row .brush-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    tileVariant = Number(btn.dataset.variant);
    document.querySelectorAll('#variant-row .brush-btn').forEach((b) => b.classList.toggle('active', b === btn));
    setTool('tile');
  });
});

blankBiomeSelect.addEventListener('change', async () => {
  if (state.townId !== 'blank') return;
  state.biome = blankBiomeSelect.value as EditableTownId;
  activeGround = TILE_SETS[state.biome].grounds[0].id;
  await preloadActiveImages();
  renderTilePalette();
  render();
});

blankSizeSelect.addEventListener('change', () => {
  if (state.townId !== 'blank') return;
  const newSize = Number(blankSizeSelect.value) || 36;
  pushUndo();
  state = buildDefaultState('blank', state.biome, newSize);
  centerCamera();
  saveDraft();
  render();
});

// Inspector buttons
document.getElementById('insp-flip')!.addEventListener('click', flipSelected);
document.getElementById('insp-rotate')!.addEventListener('click', rotateSelected);
document.getElementById('insp-scale-down')!.addEventListener('click', () => scaleSelected(-0.1));
document.getElementById('insp-scale-up')!.addEventListener('click', () => scaleSelected(0.1));
document.getElementById('insp-dup')!.addEventListener('click', duplicateSelected);
document.getElementById('insp-del')!.addEventListener('click', deleteSelected);

// More menu
moreBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  moreMenu.classList.toggle('hidden');
});
window.addEventListener('click', () => moreMenu.classList.add('hidden'));

document.getElementById('export-json-btn')!.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(serializeState(state), null, 2) + '\n'], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${state.townId}-layout.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast(`Exported ${state.townId}-layout.json`);
});

document.getElementById('import-json-btn')!.addEventListener('click', () => importFileInput.click());
importFileInput.addEventListener('change', async () => {
  const file = importFileInput.files?.[0];
  importFileInput.value = '';
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text()) as SavedTownLayout;
    if (parsed.version !== 1 || !Array.isArray(parsed.ground) || !Array.isArray(parsed.items)) {
      throw new Error('Not a valid town layout JSON');
    }
    pushUndo();
    state = hydrateSavedLayout(state.townId, parsed, state.biome);
    selectedUid = null;
    updateInspector();
    saveDraft();
    centerCamera();
    render();
    showToast(`Imported ${file.name}`);
  } catch (err) {
    showToast(`Import error: ${err instanceof Error ? err.message : String(err)}`);
  }
});

document.getElementById('clear-assets-btn')!.addEventListener('click', () => {
  if (!window.confirm('Remove all placed assets from this map? (Ground tiles stay.)')) return;
  pushUndo();
  state.items = [];
  selectedUid = null;
  updateInspector();
  saveDraft();
  render();
});

document.getElementById('reset-default-btn')!.addEventListener('click', () => void resetToDefault());

window.addEventListener('resize', resizeCanvas);

// Boot
void (async () => {
  resizeCanvas();
  await refreshSavedStatus();
  await loadTown('home');
})();
