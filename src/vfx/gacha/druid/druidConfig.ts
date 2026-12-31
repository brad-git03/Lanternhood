// Configuration, palette, and phase definitions for the Druid exclusive gacha transition
// ("Heart of the Wilds", 5.00s one-shot fullscreen pixel-art cinematic).

import { clamp } from '../shared/seededRandom';
import { hexToU32 } from '../shared/screenEffects';
import type { VfxQuality } from '../shared/particleSystem';

export interface DruidPalette {
  dark: string;      // #111C13 — Deep forest darkness
  shadow: string;    // #233C24 — Shadowed vegetation
  bark: string;      // #493525 — Ancient tree bark
  forest: string;    // #36572A — Natural forest green
  foliage: string;   // #72A64D — Living foliage
  nature: string;    // #A5CC68 — Nature magic
  highlight: string; // #D6E9A0 — Restorative highlights
  sunlight: string;  // #F5E6B2 — Warm sunlight
}

export interface DruidPaletteU32 {
  dark: number;
  shadow: number;
  bark: number;
  forest: number;
  foliage: number;
  nature: number;
  highlight: number;
  sunlight: number;
}

export const DRUID_PALETTE: DruidPalette = {
  dark: '#111C13',
  shadow: '#233C24',
  bark: '#493525',
  forest: '#36572A',
  foliage: '#72A64D',
  nature: '#A5CC68',
  highlight: '#D6E9A0',
  sunlight: '#F5E6B2',
};

export type DruidPhaseId =
  | 'sleepingSeed'
  | 'awakeningOfLife'
  | 'ancientWorldtree'
  | 'wildsAwaken'
  | 'bloomOfWilds'
  | 'sanctuaryOpening'
  | 'druidManifestation';

export interface DruidPhaseDef {
  id: DruidPhaseId;
  label: string;
  start: number;
  end: number;
}

export const DRUID_PHASES: readonly DruidPhaseDef[] = [
  { id: 'sleepingSeed', label: '01 · Sleeping Seed', start: 0.0, end: 0.65 },
  { id: 'awakeningOfLife', label: '02 · Awakening of Life', start: 0.65, end: 1.40 },
  { id: 'ancientWorldtree', label: '03 · Ancient Worldtree', start: 1.40, end: 2.50 },
  { id: 'wildsAwaken', label: '04 · The Wilds Awaken', start: 2.50, end: 3.30 },
  { id: 'bloomOfWilds', label: '05 · Bloom of the Wilds', start: 3.30, end: 4.00 },
  { id: 'sanctuaryOpening', label: '06 · Sanctuary Opening', start: 4.00, end: 4.60 },
  { id: 'druidManifestation', label: '07 · Druid Reveal', start: 4.60, end: 5.00 },
];

export interface DruidLayerVisibility {
  summonScene: boolean;
  atmosphere: boolean;
  magicalSeed: boolean;
  roots: boolean;
  worldtree: boolean;
  energyCirculation: boolean;
  leaves: boolean;
  flowers: boolean;
  vines: boolean;
  bloomWave: boolean;
  foliageMask: boolean;
  druidAura: boolean;
  druidSprite: boolean;
}

export const DEFAULT_DRUID_LAYERS: DruidLayerVisibility = {
  summonScene: true,
  atmosphere: true,
  magicalSeed: true,
  roots: true,
  worldtree: true,
  energyCirculation: true,
  leaves: true,
  flowers: true,
  vines: true,
  bloomWave: true,
  foliageMask: true,
  druidAura: true,
  druidSprite: true,
};

export interface DruidConfig {
  seed: number;
  quality: VfxQuality;
  reducedMotion: boolean;
  duration: number;
  phases: DruidPhaseDef[];
  palette: DruidPalette;
  layers: DruidLayerVisibility;
  debugOverlay: boolean;

  // Seed & roots
  seedScale: number;
  rootCount: number;
  rootGrowthSpeed: number;

  // Worldtree & energy
  trunkScale: number;
  branchCurvature: number;
  energySpeed: number;

  // Foliage, flowers & vines
  leafDensity: number;
  flowerCount: number;
  vineCount: number;

  // Bloom wave, concealment & sanctuary opening
  waveRadius: number;
  openSpeed: number;
  windIntensity: number;
  sunlightIntensity: number;
  fireflyCount: number;
  cameraMove: number;
}

export const DEFAULT_DRUID_CONFIG: DruidConfig = {
  seed: 28415,
  quality: 'high',
  reducedMotion: false,
  duration: 5.0,
  phases: DRUID_PHASES.map((p) => ({ ...p })),
  palette: { ...DRUID_PALETTE },
  layers: { ...DEFAULT_DRUID_LAYERS },
  debugOverlay: false,

  seedScale: 1.0,
  rootCount: 6,
  rootGrowthSpeed: 1.0,

  trunkScale: 1.0,
  branchCurvature: 1.0,
  energySpeed: 1.0,

  leafDensity: 1.0,
  flowerCount: 16,
  vineCount: 8,

  waveRadius: 1.0,
  openSpeed: 1.0,
  windIntensity: 1.0,
  sunlightIntensity: 1.0,
  fireflyCount: 24,
  cameraMove: 1.0,
};

export function createDruidConfig(overrides?: Partial<DruidConfig>): DruidConfig {
  const base: DruidConfig = {
    ...DEFAULT_DRUID_CONFIG,
    palette: { ...DEFAULT_DRUID_CONFIG.palette, ...(overrides?.palette ?? {}) },
    layers: { ...DEFAULT_DRUID_CONFIG.layers, ...(overrides?.layers ?? {}) },
    phases: overrides?.phases
      ? overrides.phases.map((p) => ({ ...p }))
      : DRUID_PHASES.map((p) => ({ ...p })),
    ...overrides,
  };
  if (overrides?.duration !== undefined && overrides.phases === undefined) {
    const rawTotal = DRUID_PHASES[DRUID_PHASES.length - 1].end;
    const scale = rawTotal > 0 ? overrides.duration / rawTotal : 1;
    base.phases = DRUID_PHASES.map((p) => ({
      ...p,
      start: p.start * scale,
      end: p.end * scale,
    }));
  }
  return base;
}

export function packDruidPalette(pal: DruidPalette): DruidPaletteU32 {
  return {
    dark: hexToU32(pal.dark),
    shadow: hexToU32(pal.shadow),
    bark: hexToU32(pal.bark),
    forest: hexToU32(pal.forest),
    foliage: hexToU32(pal.foliage),
    nature: hexToU32(pal.nature),
    highlight: hexToU32(pal.highlight),
    sunlight: hexToU32(pal.sunlight),
  };
}

export function resolveDruidPhase(phases: readonly DruidPhaseDef[], time: number) {
  for (let i = 0; i < phases.length; i++) {
    const p = phases[i];
    if (time < p.end || i === phases.length - 1) {
      const dur = Math.max(0.001, p.end - p.start);
      return { phase: p, index: i, localT: clamp((time - p.start) / dur) };
    }
  }
  const last = phases[phases.length - 1];
  return { phase: last, index: phases.length - 1, localT: 1 };
}
