// Configuration, palette, and phase definitions for the Aegis Sage exclusive gacha transition
// ("Celestial Sanctuary", 5.00s one-shot fullscreen pixel-art cinematic).

import { clamp } from '../shared/seededRandom';
import { hexToU32 } from '../shared/screenEffects';
import type { VfxQuality } from '../shared/particleSystem';

export interface AegisPalette {
  dark: string;      // #0C1832 — Deep celestial darkness
  shadow: string;    // #16305B — Arcane shadows
  sapphire: string;  // #204579 — Sapphire magic
  barrier: string;   // #3874B7 — Barrier energy
  illum: string;     // #558DD3 — Magical illumination
  highlight: string; // #9DDCFF — Celestial highlights
  gold: string;      // #F2E6B7 — Sacred golden inscriptions
  peak: string;      // #F5FAFF — Peak magical illumination
}

export interface AegisPaletteU32 {
  dark: number;
  shadow: number;
  sapphire: number;
  barrier: number;
  illum: number;
  highlight: number;
  gold: number;
  peak: number;
}

export const AEGIS_PALETTE: AegisPalette = {
  dark: '#0C1832',
  shadow: '#16305B',
  sapphire: '#204579',
  barrier: '#3874B7',
  illum: '#558DD3',
  highlight: '#9DDCFF',
  gold: '#F2E6B7',
  peak: '#F5FAFF',
};

export type AegisPhaseId =
  | 'arcaneCalibration'
  | 'celestialSeal'
  | 'formationOfAegis'
  | 'absoluteProtection'
  | 'sanctuaryExpansion'
  | 'celestialUnfolding'
  | 'aegisSageManifestation';

export interface AegisPhaseDef {
  id: AegisPhaseId;
  label: string;
  start: number;
  end: number;
}

export const AEGIS_PHASES: readonly AegisPhaseDef[] = [
  { id: 'arcaneCalibration', label: '01 · Arcane Calibration', start: 0.0, end: 0.7 },
  { id: 'celestialSeal', label: '02 · Celestial Seal', start: 0.7, end: 1.4 },
  { id: 'formationOfAegis', label: '03 · Formation of Aegis', start: 1.4, end: 2.3 },
  { id: 'absoluteProtection', label: '04 · Absolute Protection', start: 2.3, end: 3.1 },
  { id: 'sanctuaryExpansion', label: '05 · Sanctuary Expansion', start: 3.1, end: 3.8 },
  { id: 'celestialUnfolding', label: '06 · Celestial Unfolding', start: 3.8, end: 4.5 },
  { id: 'aegisSageManifestation', label: '07 · Aegis Manifestation', start: 4.5, end: 5.0 },
];

export interface AegisLayerVisibility {
  summonScene: boolean;
  atmosphere: boolean;
  constellation: boolean;
  runeSeal: boolean;
  barrierDome: boolean;
  energyNetwork: boolean;
  reinforcement: boolean;
  celestialMask: boolean;
  orbitingAegis: boolean;
  aegisSprite: boolean;
}

export const DEFAULT_AEGIS_LAYERS: AegisLayerVisibility = {
  summonScene: true,
  atmosphere: true,
  constellation: true,
  runeSeal: true,
  barrierDome: true,
  energyNetwork: true,
  reinforcement: true,
  celestialMask: true,
  orbitingAegis: true,
  aegisSprite: true,
};

export interface AegisSageConfig {
  seed: number;
  quality: VfxQuality;
  reducedMotion: boolean;
  duration: number;
  phases: AegisPhaseDef[];
  palette: AegisPalette;
  layers: AegisLayerVisibility;
  debugOverlay: boolean;
  /** Optional isolated disturbance test (0 = all 3, 1..3 = focus disturbance N). */
  testDisturbanceIndex: number;

  // Constellation & Rune Seal
  nodeCount: number;
  runeSealScale: number;
  runeSpinSpeed: number;

  // Barrier dome & panels
  panelScale: number;
  panelOpacity: number;
  domeRadius: number;

  // Energy propagation & reinforcement
  propagationSpeed: number;
  reinforceIntensity: number;

  // Expansion & unfolding
  expansionSpeed: number;
  unfoldAngle: number;
  unfoldSpeed: number;

  // Orbiting ambient Aegis
  orbitCount: number;
  orbitSpeed: number;
  glowIntensity: number;
  cameraMove: number;
}

export const DEFAULT_AEGIS_CONFIG: AegisSageConfig = {
  seed: 60419,
  quality: 'high',
  reducedMotion: false,
  duration: 5.0,
  phases: AEGIS_PHASES.map((p) => ({ ...p })),
  palette: { ...AEGIS_PALETTE },
  layers: { ...DEFAULT_AEGIS_LAYERS },
  debugOverlay: false,
  testDisturbanceIndex: 0,

  nodeCount: 14,
  runeSealScale: 1.0,
  runeSpinSpeed: 1.0,

  panelScale: 1.0,
  panelOpacity: 0.72,
  domeRadius: 1.0,

  propagationSpeed: 1.0,
  reinforceIntensity: 1.0,

  expansionSpeed: 1.0,
  unfoldAngle: 1.0,
  unfoldSpeed: 1.0,

  orbitCount: 4,
  orbitSpeed: 1.0,
  glowIntensity: 1.0,
  cameraMove: 1.0,
};

export function createAegisSageConfig(overrides?: Partial<AegisSageConfig>): AegisSageConfig {
  const base: AegisSageConfig = {
    ...DEFAULT_AEGIS_CONFIG,
    palette: { ...DEFAULT_AEGIS_CONFIG.palette, ...(overrides?.palette ?? {}) },
    layers: { ...DEFAULT_AEGIS_CONFIG.layers, ...(overrides?.layers ?? {}) },
    phases: overrides?.phases
      ? overrides.phases.map((p) => ({ ...p }))
      : AEGIS_PHASES.map((p) => ({ ...p })),
    ...overrides,
  };
  if (overrides?.duration !== undefined && overrides.phases === undefined) {
    const rawTotal = AEGIS_PHASES[AEGIS_PHASES.length - 1].end;
    const scale = rawTotal > 0 ? overrides.duration / rawTotal : 1;
    base.phases = AEGIS_PHASES.map((p) => ({
      ...p,
      start: p.start * scale,
      end: p.end * scale,
    }));
  }
  return base;
}

export function packAegisPalette(pal: AegisPalette): AegisPaletteU32 {
  return {
    dark: hexToU32(pal.dark),
    shadow: hexToU32(pal.shadow),
    sapphire: hexToU32(pal.sapphire),
    barrier: hexToU32(pal.barrier),
    illum: hexToU32(pal.illum),
    highlight: hexToU32(pal.highlight),
    gold: hexToU32(pal.gold),
    peak: hexToU32(pal.peak),
  };
}

export function resolveAegisPhase(phases: readonly AegisPhaseDef[], time: number) {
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
