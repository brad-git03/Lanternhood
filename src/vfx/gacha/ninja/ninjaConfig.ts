// Configuration, palette, and phase definitions for the Ninja exclusive gacha transition
// ("Phantom Veil", 4.50s one-shot fullscreen pixel-art cinematic).

import { clamp } from '../shared/seededRandom';
import { hexToU32 } from '../shared/screenEffects';
import type { VfxQuality } from '../shared/particleSystem';

export interface NinjaPalette {
  dark: string;       // #080C17 — Absolute darkness
  shadow: string;     // #10192B — Dark atmospheric shadow
  midnight: string;   // #17253F — Midnight blue
  silhouette: string; // #283A5C — Shadow silhouette
  phantom: string;    // #344873 — Phantom energy
  steel: string;      // #778CB8 — Metallic blue-gray
  moonlit: string;    // #B4C8E5 — Moonlit highlights
  peak: string;       // #E0EBFF — Peak weapon reflections
}

export interface NinjaPaletteU32 {
  dark: number;
  shadow: number;
  midnight: number;
  silhouette: number;
  phantom: number;
  steel: number;
  moonlit: number;
  peak: number;
}

export const NINJA_PALETTE: NinjaPalette = {
  dark: '#080C17',
  shadow: '#10192B',
  midnight: '#17253F',
  silhouette: '#283A5C',
  phantom: '#344873',
  steel: '#778CB8',
  moonlit: '#B4C8E5',
  peak: '#E0EBFF',
};

export type NinjaPhaseId =
  | 'vanishingPresence'
  | 'shadowReplication'
  | 'phantomMovement'
  | 'phantomAssault'
  | 'shadowSubstitution'
  | 'phantomVeilReveal'
  | 'ninjaManifestation';

export interface NinjaPhaseDef {
  id: NinjaPhaseId;
  label: string;
  start: number;
  end: number;
}

export const NINJA_PHASES: readonly NinjaPhaseDef[] = [
  { id: 'vanishingPresence', label: '01 · Vanishing Presence', start: 0.0, end: 0.6 },
  { id: 'shadowReplication', label: '02 · Shadow Replication', start: 0.6, end: 1.4 },
  { id: 'phantomMovement', label: '03 · Phantom Movement', start: 1.4, end: 2.2 },
  { id: 'phantomAssault', label: '04 · Phantom Assault', start: 2.2, end: 2.9 },
  { id: 'shadowSubstitution', label: '05 · Shadow Substitution', start: 2.9, end: 3.5 },
  { id: 'phantomVeilReveal', label: '06 · Phantom Veil Reveal', start: 3.5, end: 4.1 },
  { id: 'ninjaManifestation', label: '07 · Ninja Manifestation', start: 4.1, end: 4.5 },
];

export interface NinjaLayerVisibility {
  summonScene: boolean;
  atmosphere: boolean;
  shadowClones: boolean;
  dashTrails: boolean;
  afterimages: boolean;
  throwingStars: boolean;
  substitution: boolean;
  smokeMask: boolean;
  windGust: boolean;
  ninjaAura: boolean;
  ninjaSprite: boolean;
}

export const DEFAULT_NINJA_LAYERS: NinjaLayerVisibility = {
  summonScene: true,
  atmosphere: true,
  shadowClones: true,
  dashTrails: true,
  afterimages: true,
  throwingStars: true,
  substitution: true,
  smokeMask: true,
  windGust: true,
  ninjaAura: true,
  ninjaSprite: true,
};

export interface NinjaConfig {
  seed: number;
  quality: VfxQuality;
  reducedMotion: boolean;
  duration: number;
  phases: NinjaPhaseDef[];
  palette: NinjaPalette;
  layers: NinjaLayerVisibility;
  debugOverlay: boolean;
  /** Optional isolated dash test (0 = all, 1..5 = focus dash N). */
  testDashIndex: number;

  // Shadow clones
  cloneCount: number;
  cloneOpacity: number;

  // Phantom dashes & afterimages
  dashSpeed: number;
  afterimageCount: number;
  afterimageSpacing: number;

  // Throwing stars
  starCount: number;
  starSpinSpeed: number;

  // Smoke substitution & wind dispersal
  dissolutionSpeed: number;
  smokeClusterCount: number;
  smokeDensity: number;
  smokeExpansionSpeed: number;
  windIntensity: number;

  // Camera & ambient
  cameraMove: number;
  ambientDensity: number;
}

export const DEFAULT_NINJA_CONFIG: NinjaConfig = {
  seed: 77421,
  quality: 'high',
  reducedMotion: false,
  duration: 4.5,
  phases: NINJA_PHASES.map((p) => ({ ...p })),
  palette: { ...NINJA_PALETTE },
  layers: { ...DEFAULT_NINJA_LAYERS },
  debugOverlay: false,
  testDashIndex: 0,

  cloneCount: 5,
  cloneOpacity: 0.92,

  dashSpeed: 1.0,
  afterimageCount: 5,
  afterimageSpacing: 1.0,

  starCount: 6,
  starSpinSpeed: 1.0,

  dissolutionSpeed: 1.0,
  smokeClusterCount: 34,
  smokeDensity: 1.0,
  smokeExpansionSpeed: 1.0,
  windIntensity: 1.0,

  cameraMove: 1.0,
  ambientDensity: 1.0,
};

export function createNinjaConfig(overrides?: Partial<NinjaConfig>): NinjaConfig {
  const base: NinjaConfig = {
    ...DEFAULT_NINJA_CONFIG,
    palette: { ...DEFAULT_NINJA_CONFIG.palette, ...(overrides?.palette ?? {}) },
    layers: { ...DEFAULT_NINJA_CONFIG.layers, ...(overrides?.layers ?? {}) },
    phases: overrides?.phases
      ? overrides.phases.map((p) => ({ ...p }))
      : NINJA_PHASES.map((p) => ({ ...p })),
    ...overrides,
  };
  if (overrides?.duration !== undefined && overrides.phases === undefined) {
    const rawTotal = NINJA_PHASES[NINJA_PHASES.length - 1].end;
    const scale = rawTotal > 0 ? overrides.duration / rawTotal : 1;
    base.phases = NINJA_PHASES.map((p) => ({
      ...p,
      start: p.start * scale,
      end: p.end * scale,
    }));
  }
  return base;
}

export function packNinjaPalette(pal: NinjaPalette): NinjaPaletteU32 {
  return {
    dark: hexToU32(pal.dark),
    shadow: hexToU32(pal.shadow),
    midnight: hexToU32(pal.midnight),
    silhouette: hexToU32(pal.silhouette),
    phantom: hexToU32(pal.phantom),
    steel: hexToU32(pal.steel),
    moonlit: hexToU32(pal.moonlit),
    peak: hexToU32(pal.peak),
  };
}

export function resolveNinjaPhase(phases: readonly NinjaPhaseDef[], time: number) {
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
