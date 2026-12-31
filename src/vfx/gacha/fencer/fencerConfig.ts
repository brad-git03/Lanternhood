// Configuration, palette, and phase definitions for the Fencer exclusive gacha transition
// ("Piercing Elegance", 4.50s one-shot fullscreen pixel-art cinematic).

import { clamp } from '../shared/seededRandom';
import { hexToU32 } from '../shared/screenEffects';
import type { VfxQuality } from '../shared/particleSystem';

export interface FencerPalette {
  dark: string;   // #111827 — Dark dueling atmosphere
  navy: string;   // #243041 — Deep navy
  shadow: string; // #354254 — Metallic shadows
  steel: string;  // #7790A7 — Steel blue
  silver: string; // #C9D4DF — Polished silver
  blade: string;  // #E8EAF0 — Blade highlights
  gold: string;   // #D6B77A — Champagne gold
  peak: string;   // #FFF0D4 — Peak piercing impact
}

export interface FencerPaletteU32 {
  dark: number;
  navy: number;
  shadow: number;
  steel: number;
  silver: number;
  blade: number;
  gold: number;
  peak: number;
}

export const FENCER_PALETTE: FencerPalette = {
  dark: '#111827',
  navy: '#243041',
  shadow: '#354254',
  steel: '#7790A7',
  silver: '#C9D4DF',
  blade: '#E8EAF0',
  gold: '#D6B77A',
  peak: '#FFF0D4',
};

export type FencerPhaseId =
  | 'duelistStage'
  | 'gentleSalute'
  | 'duelistFeint'
  | 'threePoints'
  | 'perfectRiposte'
  | 'finalFlourish'
  | 'fencerManifestation';

export interface FencerPhaseDef {
  id: FencerPhaseId;
  label: string;
  start: number;
  end: number;
}

export const FENCER_PHASES: readonly FencerPhaseDef[] = [
  { id: 'duelistStage', label: '01 · Duelist Stage', start: 0.0, end: 0.6 },
  { id: 'gentleSalute', label: '02 · Gentle Salute', start: 0.6, end: 1.3 },
  { id: 'duelistFeint', label: '03 · Duelist Feint', start: 1.3, end: 1.8 },
  { id: 'threePoints', label: '04 · Three Points', start: 1.8, end: 2.7 },
  { id: 'perfectRiposte', label: '05 · Perfect Riposte', start: 2.7, end: 3.3 },
  { id: 'finalFlourish', label: '06 · Final Flourish', start: 3.3, end: 3.9 },
  { id: 'fencerManifestation', label: '07 · Fencer Reveal', start: 3.9, end: 4.5 },
];

export interface FencerLayerVisibility {
  summonScene: boolean;
  atmosphere: boolean;
  duelistSeal: boolean;
  rapier: boolean;
  silhouettes: boolean;
  thrusts: boolean;
  punctures: boolean;
  connections: boolean;
  riposte: boolean;
  fanReveal: boolean;
  fencerAura: boolean;
  fencerSprite: boolean;
}

export const DEFAULT_FENCER_LAYERS: FencerLayerVisibility = {
  summonScene: true,
  atmosphere: true,
  duelistSeal: true,
  rapier: true,
  silhouettes: true,
  thrusts: true,
  punctures: true,
  connections: true,
  riposte: true,
  fanReveal: true,
  fencerAura: true,
  fencerSprite: true,
};

export interface FencerConfig {
  seed: number;
  quality: VfxQuality;
  reducedMotion: boolean;
  duration: number;
  phases: FencerPhaseDef[];
  palette: FencerPalette;
  layers: FencerLayerVisibility;
  debugOverlay: boolean;
  /** Optional isolated thrust test (0 = all 3, 1..3 = focus thrust N). */
  testThrustIndex: number;

  // Duelist seal & rapier
  sealScale: number;
  rapierScale: number;
  rapierSpeed: number;

  // Lunge & precision thrusts
  lungeSpeed: number;
  thrustTrailLength: number;
  punctureRadius: number;

  // Connections & riposte
  connectionSpeed: number;
  riposteIntensity: number;

  // Fan-shaped flourish reveal
  fanSectionCount: number;
  fanOpenAngle: number;
  fanOpenSpeed: number;
  edgeBrightness: number;

  // Camera & ambient
  cameraMove: number;
  ambientDensity: number;
}

export const DEFAULT_FENCER_CONFIG: FencerConfig = {
  seed: 52917,
  quality: 'high',
  reducedMotion: false,
  duration: 4.5,
  phases: FENCER_PHASES.map((p) => ({ ...p })),
  palette: { ...FENCER_PALETTE },
  layers: { ...DEFAULT_FENCER_LAYERS },
  debugOverlay: false,
  testThrustIndex: 0,

  sealScale: 1.0,
  rapierScale: 1.0,
  rapierSpeed: 1.0,

  lungeSpeed: 1.0,
  thrustTrailLength: 1.0,
  punctureRadius: 1.0,

  connectionSpeed: 1.0,
  riposteIntensity: 1.0,

  fanSectionCount: 12,
  fanOpenAngle: 1.0,
  fanOpenSpeed: 1.0,
  edgeBrightness: 1.0,

  cameraMove: 1.0,
  ambientDensity: 1.0,
};

export function createFencerConfig(overrides?: Partial<FencerConfig>): FencerConfig {
  const base: FencerConfig = {
    ...DEFAULT_FENCER_CONFIG,
    palette: { ...DEFAULT_FENCER_CONFIG.palette, ...(overrides?.palette ?? {}) },
    layers: { ...DEFAULT_FENCER_CONFIG.layers, ...(overrides?.layers ?? {}) },
    phases: overrides?.phases
      ? overrides.phases.map((p) => ({ ...p }))
      : FENCER_PHASES.map((p) => ({ ...p })),
    ...overrides,
  };
  if (overrides?.duration !== undefined && overrides.phases === undefined) {
    const rawTotal = FENCER_PHASES[FENCER_PHASES.length - 1].end;
    const scale = rawTotal > 0 ? overrides.duration / rawTotal : 1;
    base.phases = FENCER_PHASES.map((p) => ({
      ...p,
      start: p.start * scale,
      end: p.end * scale,
    }));
  }
  return base;
}

export function packFencerPalette(pal: FencerPalette): FencerPaletteU32 {
  return {
    dark: hexToU32(pal.dark),
    navy: hexToU32(pal.navy),
    shadow: hexToU32(pal.shadow),
    steel: hexToU32(pal.steel),
    silver: hexToU32(pal.silver),
    blade: hexToU32(pal.blade),
    gold: hexToU32(pal.gold),
    peak: hexToU32(pal.peak),
  };
}

export function resolveFencerPhase(phases: readonly FencerPhaseDef[], time: number) {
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
