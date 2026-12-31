// Configuration, palette, and phase definitions for the Crusader exclusive gacha transition
// ("Oath of the Dawn", 5.00s one-shot fullscreen pixel-art cinematic).

import { clamp } from '../shared/seededRandom';
import { hexToU32 } from '../shared/screenEffects';
import type { VfxQuality } from '../shared/particleSystem';

export interface CrusaderPalette {
  dark: string;    // #16130E — Sacred darkness
  stone: string;   // #302719 — Ancient stone shadows
  bronze: string;  // #46391F — Dark bronze
  gold: string;    // #6D5123 — Antique gold
  metal: string;   // #C39A41 — Sacred metallic highlights
  divine: string;  // #FFDC81 — Divine energy
  radiant: string; // #FFEBC1 — Radiant light
  peak: string;    // #FFF8E7 — Peak holy impact
}

export interface CrusaderPaletteU32 {
  dark: number;
  stone: number;
  bronze: number;
  gold: number;
  metal: number;
  divine: number;
  radiant: number;
  peak: number;
}

export const CRUSADER_PALETTE: CrusaderPalette = {
  dark: '#16130E',
  stone: '#302719',
  bronze: '#46391F',
  gold: '#6D5123',
  metal: '#C39A41',
  divine: '#FFDC81',
  radiant: '#FFEBC1',
  peak: '#FFF8E7',
};

export type CrusaderPhaseId =
  | 'sacredCalling'
  | 'guardianManifest'
  | 'unbreakableConviction'
  | 'divineJudgment'
  | 'gatesOfSalvation'
  | 'crusaderManifestation';

export interface CrusaderPhaseDef {
  id: CrusaderPhaseId;
  label: string;
  start: number;
  end: number;
}

export const CRUSADER_PHASES: readonly CrusaderPhaseDef[] = [
  { id: 'sacredCalling', label: '01 · Sacred Calling', start: 0.0, end: 0.7 },
  { id: 'guardianManifest', label: '02 · Guardian Shield', start: 0.7, end: 1.6 },
  { id: 'unbreakableConviction', label: '03 · Unbreakable Conviction', start: 1.6, end: 2.5 },
  { id: 'divineJudgment', label: '04 · Divine Judgment', start: 2.5, end: 3.3 },
  { id: 'gatesOfSalvation', label: '05 · Gates of Salvation', start: 3.3, end: 4.3 },
  { id: 'crusaderManifestation', label: '06 · Crusader Manifestation', start: 4.3, end: 5.0 },
];

export interface CrusaderLayerVisibility {
  summonScene: boolean;
  atmosphere: boolean;
  sacredCrest: boolean;
  spectralShield: boolean;
  darkWaves: boolean;
  divineEnergy: boolean;
  holySword: boolean;
  shockwave: boolean;
  sacredGate: boolean;
  lightRays: boolean;
  crusaderAura: boolean;
  crusaderSprite: boolean;
}

export const DEFAULT_CRUSADER_LAYERS: CrusaderLayerVisibility = {
  summonScene: true,
  atmosphere: true,
  sacredCrest: true,
  spectralShield: true,
  darkWaves: true,
  divineEnergy: true,
  holySword: true,
  shockwave: true,
  sacredGate: true,
  lightRays: true,
  crusaderAura: true,
  crusaderSprite: true,
};

export interface CrusaderConfig {
  seed: number;
  quality: VfxQuality;
  reducedMotion: boolean;
  duration: number;
  phases: CrusaderPhaseDef[];
  palette: CrusaderPalette;
  layers: CrusaderLayerVisibility;
  debugOverlay: boolean;
  /** Optional isolated wave test (0 = all 3, 1..3 = focus wave N). */
  testWaveIndex: number;

  // Sacred crest
  crestScale: number;
  runeSpeed: number;

  // Spectral shield & defense
  shieldScale: number;
  shieldMoveIntensity: number;
  waveCount: number;
  impactStrength: number;
  energyAccumRate: number;

  // Holy sword & shockwave
  swordScale: number;
  swordDescentSpeed: number;
  shockwaveRadius: number;

  // Sacred gate & light rays
  gateScale: number;
  gateOpenSpeed: number;
  lightRayWidth: number;
  divineGlow: number;

  // Camera & ambient
  cameraMove: number;
  ambientDensity: number;
}

export const DEFAULT_CRUSADER_CONFIG: CrusaderConfig = {
  seed: 31804,
  quality: 'high',
  reducedMotion: false,
  duration: 5.0,
  phases: CRUSADER_PHASES.map((p) => ({ ...p })),
  palette: { ...CRUSADER_PALETTE },
  layers: { ...DEFAULT_CRUSADER_LAYERS },
  debugOverlay: false,
  testWaveIndex: 0,

  crestScale: 1.0,
  runeSpeed: 1.0,

  shieldScale: 1.0,
  shieldMoveIntensity: 1.0,
  waveCount: 3,
  impactStrength: 1.0,
  energyAccumRate: 1.0,

  swordScale: 1.0,
  swordDescentSpeed: 1.0,
  shockwaveRadius: 1.0,

  gateScale: 1.0,
  gateOpenSpeed: 1.0,
  lightRayWidth: 1.0,
  divineGlow: 1.0,

  cameraMove: 1.0,
  ambientDensity: 1.0,
};

export function createCrusaderConfig(overrides?: Partial<CrusaderConfig>): CrusaderConfig {
  const base: CrusaderConfig = {
    ...DEFAULT_CRUSADER_CONFIG,
    palette: { ...DEFAULT_CRUSADER_CONFIG.palette, ...(overrides?.palette ?? {}) },
    layers: { ...DEFAULT_CRUSADER_CONFIG.layers, ...(overrides?.layers ?? {}) },
    phases: overrides?.phases
      ? overrides.phases.map((p) => ({ ...p }))
      : CRUSADER_PHASES.map((p) => ({ ...p })),
    ...overrides,
  };
  if (overrides?.duration !== undefined && overrides.phases === undefined) {
    const rawTotal = CRUSADER_PHASES[CRUSADER_PHASES.length - 1].end;
    const scale = rawTotal > 0 ? overrides.duration / rawTotal : 1;
    base.phases = CRUSADER_PHASES.map((p) => ({
      ...p,
      start: p.start * scale,
      end: p.end * scale,
    }));
  }
  return base;
}

export function packCrusaderPalette(pal: CrusaderPalette): CrusaderPaletteU32 {
  return {
    dark: hexToU32(pal.dark),
    stone: hexToU32(pal.stone),
    bronze: hexToU32(pal.bronze),
    gold: hexToU32(pal.gold),
    metal: hexToU32(pal.metal),
    divine: hexToU32(pal.divine),
    radiant: hexToU32(pal.radiant),
    peak: hexToU32(pal.peak),
  };
}

export function resolveCrusaderPhase(phases: readonly CrusaderPhaseDef[], time: number) {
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
