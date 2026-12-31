// Configuration and cold color palette for the Cryomancer exclusive gacha transition
// ("Frozen Eternity").

import type { VfxQuality } from '../shared/particleSystem';
import { hexToU32 } from '../shared/screenEffects';
import type { PhaseDefinition } from '../shared/transitionTimeline';

export type CryomancerPhaseId =
  | 'arrival'
  | 'frost'
  | 'snowflake'
  | 'absolute-zero'
  | 'fracture'
  | 'shatter'
  | 'manifestation';

export interface CryomancerPalette {
  /** #050C17 — Deep frozen darkness */
  deepDark: string;
  /** #0B1D35 — Background navy */
  bgNavy: string;
  /** #164671 — Dark ice */
  darkIce: string;
  /** #287EB5 — Medium ice */
  midIce: string;
  /** #56BDEB — Glowing cyan */
  glowCyan: string;
  /** #A4E9FF — Crystal highlights */
  crystalLight: string;
  /** #E5F7FF — Frost highlights */
  frostWhite: string;
  /** #FFFFFF — Peak magical impact */
  peakWhite: string;
}

export interface CompiledCryoPalette {
  readonly deepDark: number;
  readonly bgNavy: number;
  readonly darkIce: number;
  readonly midIce: number;
  readonly glowCyan: number;
  readonly crystalLight: number;
  readonly frostWhite: number;
  readonly peakWhite: number;
  readonly ramp: readonly number[];
  readonly navyRgb: readonly [number, number, number];
}

export interface CryomancerPhaseDurations {
  arrival: number;
  frost: number;
  snowflake: number;
  absoluteZero: number;
  fracture: number;
  shatter: number;
  manifestation: number;
}

export interface CryomancerTransitionConfig {
  /** Total transition duration in seconds (default 6.0). */
  totalDuration: number;
  /** Individual phase durations (scaled proportionally if totalDuration differs from sum). */
  phaseDurations: CryomancerPhaseDurations;
  /** Frost growth speed multiplier (0.5..2.0). */
  frostGrowthSpeed: number;
  /** Frost branching density multiplier (0.4..1.8). */
  frostBranchDensity: number;
  /** Ice crystal thickness multiplier (0.5..1.8). */
  iceThickness: number;
  /** Snowflake radius scale relative to viewport short side (0.5..1.5). */
  snowflakeSize: number;
  /** Snowflake construction speed multiplier (0.6..1.8). */
  snowflakeConstructionSpeed: number;
  /** Fracture crack density multiplier (0.5..1.8). */
  crackDensity: number;
  /** Number of large Voronoi shards generated from the fracture network. */
  largeShardCount: number;
  /** Number of small high-velocity ice shards during shatter. */
  smallShardCount: number;
  /** Shatter outward velocity multiplier. */
  fragmentVelocity: number;
  /** Shatter gravity acceleration (virtual px/s^2). */
  fragmentGravity: number;
  /** Camera shake intensity (virtual pixels). */
  cameraShakeIntensity: number;
  /** Subtle camera zoom intensity (0..0.25). */
  cameraZoomIntensity: number;
  /** Snow particle density multiplier (0.2..2.0). */
  snowParticleDensity: number;
  /** Cold mist opacity (0..1). */
  mistOpacity: number;
  /** Additive cyan/frost glow intensity (0..1.8). */
  glowIntensity: number;
  /** Cold fantasy palette. */
  palette: CryomancerPalette;
  /** Deterministic procedural seed. */
  seed: number;
  /** Performance quality tier. */
  quality: VfxQuality;
  /** Reduced-motion mode: removes strong camera shake and softens intense flashes. */
  reducedMotion: boolean;
}

export const DEFAULT_CRYOMANCER_PALETTE: Readonly<CryomancerPalette> = {
  deepDark: '#050C17',
  bgNavy: '#0B1D35',
  darkIce: '#164671',
  midIce: '#287EB5',
  glowCyan: '#56BDEB',
  crystalLight: '#A4E9FF',
  frostWhite: '#E5F7FF',
  peakWhite: '#FFFFFF',
};

export const DEFAULT_CRYOMANCER_PHASE_DURATIONS: Readonly<CryomancerPhaseDurations> = {
  arrival: 0.70,
  frost: 1.10,
  snowflake: 0.90,
  absoluteZero: 0.50,
  fracture: 0.80,
  shatter: 0.80,
  manifestation: 1.20,
};

export const DEFAULT_CRYOMANCER_CONFIG: Readonly<CryomancerTransitionConfig> = {
  totalDuration: 6.0,
  phaseDurations: { ...DEFAULT_CRYOMANCER_PHASE_DURATIONS },
  frostGrowthSpeed: 1.0,
  frostBranchDensity: 1.0,
  iceThickness: 1.0,
  snowflakeSize: 1.0,
  snowflakeConstructionSpeed: 1.0,
  crackDensity: 1.0,
  largeShardCount: 34,
  smallShardCount: 72,
  fragmentVelocity: 1.0,
  fragmentGravity: 320,
  cameraShakeIntensity: 6.0,
  cameraZoomIntensity: 0.08,
  snowParticleDensity: 1.0,
  mistOpacity: 0.65,
  glowIntensity: 1.0,
  palette: { ...DEFAULT_CRYOMANCER_PALETTE },
  seed: 42079,
  quality: 'high',
  reducedMotion: false,
};

export function mergeCryomancerConfig(
  overrides?: Partial<CryomancerTransitionConfig>,
): CryomancerTransitionConfig {
  if (!overrides) {
    return {
      ...DEFAULT_CRYOMANCER_CONFIG,
      phaseDurations: { ...DEFAULT_CRYOMANCER_PHASE_DURATIONS },
      palette: { ...DEFAULT_CRYOMANCER_PALETTE },
    };
  }
  return {
    ...DEFAULT_CRYOMANCER_CONFIG,
    ...overrides,
    phaseDurations: {
      ...DEFAULT_CRYOMANCER_PHASE_DURATIONS,
      ...(overrides.phaseDurations ?? {}),
    },
    palette: {
      ...DEFAULT_CRYOMANCER_PALETTE,
      ...(overrides.palette ?? {}),
    },
  };
}

export function buildCryoPhaseDefinitions(
  d: CryomancerPhaseDurations,
): PhaseDefinition<CryomancerPhaseId>[] {
  return [
    { id: 'arrival', label: '01 · Arrival of Winter', duration: d.arrival },
    { id: 'frost', label: '02 · Frost Corruption', duration: d.frost },
    { id: 'snowflake', label: '03 · Ancient Snowflake', duration: d.snowflake },
    { id: 'absolute-zero', label: '04 · Absolute Zero', duration: d.absoluteZero },
    { id: 'fracture', label: '05 · Fracture of Eternity', duration: d.fracture },
    { id: 'shatter', label: '06 · Glacial Cataclysm', duration: d.shatter },
    { id: 'manifestation', label: '07 · Cryomancer Manifestation', duration: d.manifestation },
  ];
}

export function compileCryoPalette(pal: CryomancerPalette): CompiledCryoPalette {
  const deepDark = hexToU32(pal.deepDark);
  const bgNavy = hexToU32(pal.bgNavy);
  const darkIce = hexToU32(pal.darkIce);
  const midIce = hexToU32(pal.midIce);
  const glowCyan = hexToU32(pal.glowCyan);
  const crystalLight = hexToU32(pal.crystalLight);
  const frostWhite = hexToU32(pal.frostWhite);
  const peakWhite = hexToU32(pal.peakWhite);
  return {
    deepDark,
    bgNavy,
    darkIce,
    midIce,
    glowCyan,
    crystalLight,
    frostWhite,
    peakWhite,
    ramp: [deepDark, bgNavy, darkIce, midIce, glowCyan, crystalLight, frostWhite, peakWhite],
    navyRgb: [bgNavy & 255, (bgNavy >>> 8) & 255, (bgNavy >>> 16) & 255],
  };
}
