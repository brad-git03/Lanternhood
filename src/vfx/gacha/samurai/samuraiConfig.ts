// Configuration and charcoal-crimson palette for the Samurai exclusive gacha transition
// ("Severed Moon").

import type { VfxQuality } from '../shared/particleSystem';
import { hexToU32 } from '../shared/screenEffects';
import type { PhaseDefinition } from '../shared/transitionTimeline';

export type SamuraiPhaseId =
  | 'silent-wind'
  | 'crimson-moon'
  | 'unsheathe'
  | 'swordsmanship'
  | 'delayed-severance'
  | 'severed-world'
  | 'manifestation';

export interface SamuraiPalette {
  /** #09070B — Cinematic darkness */
  darkness: string;
  /** #1A1018 — Dark atmosphere */
  darkAtmo: string;
  /** #42101D — Deep crimson */
  deepCrimson: string;
  /** #8C1D32 — Crimson moon */
  crimsonMoon: string;
  /** #D3324C — Katana energy */
  katanaEnergy: string;
  /** #F76A7C — Slash highlights */
  slashHighlight: string;
  /** #FFD1D6 — Blade reflections */
  bladeReflect: string;
  /** #FFF5F5 — Peak cutting edge */
  peakEdge: string;
}

export interface CompiledSamuraiPalette {
  readonly darkness: number;
  readonly darkAtmo: number;
  readonly deepCrimson: number;
  readonly crimsonMoon: number;
  readonly katanaEnergy: number;
  readonly slashHighlight: number;
  readonly bladeReflect: number;
  readonly peakEdge: number;
  readonly ramp: readonly number[];
  readonly atmoRgb: readonly [number, number, number];
}

export interface SamuraiPhaseDurations {
  silentWind: number;
  crimsonMoon: number;
  unsheathe: number;
  swordsmanship: number;
  delayedSeverance: number;
  severedWorld: number;
  manifestation: number;
}

export interface SamuraiLayerVisibility {
  summonScene: boolean;
  crimsonMoon: boolean;
  cloudsAndMist: boolean;
  silhouette: boolean;
  petals: boolean;
  unsheathe: boolean;
  slashes: boolean;
  slicedSections: boolean;
  samuraiAura: boolean;
  character: boolean;
}

export interface SamuraiTransitionConfig {
  totalDuration: number;
  phaseDurations: SamuraiPhaseDurations;
  moonSize: number;
  mistDensity: number;
  petalCount: number;
  petalWindSpeed: number;
  petalRotation: number;
  unsheatheSpeed: number;
  /** Angles in degrees for the 3 strikes: Ascending (-28), Descending (+28), Horizon (0). */
  strike1AngleDeg: number;
  strike2AngleDeg: number;
  strike3AngleDeg: number;
  /** Vertical offset of Strike 3 relative to center (0.08 = slightly below center). */
  strike3OffsetY: number;
  slashThickness: number;
  slashSpeed: number;
  slashTrailDuration: number;
  sparkIntensity: number;
  separationSpeed: number;
  sectionRotation: number;
  cutEdgeGlow: number;
  cameraShake: number;
  cameraZoom: number;
  palette: SamuraiPalette;
  seed: number;
  quality: VfxQuality;
  reducedMotion: boolean;
  /** Developer-only visualization of slash lines, intersections, polygons, and movement vectors. */
  debugGeometry: boolean;
  layers: SamuraiLayerVisibility;
}

export const DEFAULT_SAMURAI_PALETTE: Readonly<SamuraiPalette> = {
  darkness: '#09070B',
  darkAtmo: '#1A1018',
  deepCrimson: '#42101D',
  crimsonMoon: '#8C1D32',
  katanaEnergy: '#D3324C',
  slashHighlight: '#F76A7C',
  bladeReflect: '#FFD1D6',
  peakEdge: '#FFF5F5',
};

export const DEFAULT_SAMURAI_PHASE_DURATIONS: Readonly<SamuraiPhaseDurations> = {
  silentWind: 0.70,
  crimsonMoon: 0.90,
  unsheathe: 0.80,
  swordsmanship: 0.80,
  delayedSeverance: 0.50,
  severedWorld: 0.80,
  manifestation: 1.00,
};

export const DEFAULT_SAMURAI_LAYERS: Readonly<SamuraiLayerVisibility> = {
  summonScene: true,
  crimsonMoon: true,
  cloudsAndMist: true,
  silhouette: true,
  petals: true,
  unsheathe: true,
  slashes: true,
  slicedSections: true,
  samuraiAura: true,
  character: true,
};

export const DEFAULT_SAMURAI_CONFIG: Readonly<SamuraiTransitionConfig> = {
  totalDuration: 5.5,
  phaseDurations: { ...DEFAULT_SAMURAI_PHASE_DURATIONS },
  moonSize: 1.0,
  mistDensity: 0.7,
  petalCount: 44,
  petalWindSpeed: 1.0,
  petalRotation: 1.0,
  unsheatheSpeed: 1.0,
  strike1AngleDeg: -28,
  strike2AngleDeg: 28,
  strike3AngleDeg: 0,
  strike3OffsetY: 0.08,
  slashThickness: 1.0,
  slashSpeed: 1.0,
  slashTrailDuration: 0.34,
  sparkIntensity: 1.0,
  separationSpeed: 1.0,
  sectionRotation: 1.0,
  cutEdgeGlow: 1.0,
  cameraShake: 4.5,
  cameraZoom: 0.07,
  palette: { ...DEFAULT_SAMURAI_PALETTE },
  seed: 88217,
  quality: 'high',
  reducedMotion: false,
  debugGeometry: false,
  layers: { ...DEFAULT_SAMURAI_LAYERS },
};

export function mergeSamuraiConfig(
  overrides?: Partial<SamuraiTransitionConfig>,
): SamuraiTransitionConfig {
  if (!overrides) {
    return {
      ...DEFAULT_SAMURAI_CONFIG,
      phaseDurations: { ...DEFAULT_SAMURAI_PHASE_DURATIONS },
      palette: { ...DEFAULT_SAMURAI_PALETTE },
      layers: { ...DEFAULT_SAMURAI_LAYERS },
    };
  }
  return {
    ...DEFAULT_SAMURAI_CONFIG,
    ...overrides,
    phaseDurations: {
      ...DEFAULT_SAMURAI_PHASE_DURATIONS,
      ...(overrides.phaseDurations ?? {}),
    },
    palette: {
      ...DEFAULT_SAMURAI_PALETTE,
      ...(overrides.palette ?? {}),
    },
    layers: {
      ...DEFAULT_SAMURAI_LAYERS,
      ...(overrides.layers ?? {}),
    },
  };
}

export function buildSamuraiPhaseDefinitions(
  d: SamuraiPhaseDurations,
): PhaseDefinition<SamuraiPhaseId>[] {
  return [
    { id: 'silent-wind', label: '01 · The Silent Wind', duration: d.silentWind },
    { id: 'crimson-moon', label: '02 · The Crimson Moon', duration: d.crimsonMoon },
    { id: 'unsheathe', label: '03 · Unsheathed Blade', duration: d.unsheathe },
    { id: 'swordsmanship', label: '04 · Unseen Swordsmanship', duration: d.swordsmanship },
    { id: 'delayed-severance', label: '05 · Delayed Severance', duration: d.delayedSeverance },
    { id: 'severed-world', label: '06 · The Severed World', duration: d.severedWorld },
    { id: 'manifestation', label: '07 · Samurai Manifestation', duration: d.manifestation },
  ];
}

export function compileSamuraiPalette(pal: SamuraiPalette): CompiledSamuraiPalette {
  const darkness = hexToU32(pal.darkness);
  const darkAtmo = hexToU32(pal.darkAtmo);
  const deepCrimson = hexToU32(pal.deepCrimson);
  const crimsonMoon = hexToU32(pal.crimsonMoon);
  const katanaEnergy = hexToU32(pal.katanaEnergy);
  const slashHighlight = hexToU32(pal.slashHighlight);
  const bladeReflect = hexToU32(pal.bladeReflect);
  const peakEdge = hexToU32(pal.peakEdge);
  return {
    darkness,
    darkAtmo,
    deepCrimson,
    crimsonMoon,
    katanaEnergy,
    slashHighlight,
    bladeReflect,
    peakEdge,
    ramp: [
      darkness,
      darkAtmo,
      deepCrimson,
      crimsonMoon,
      katanaEnergy,
      slashHighlight,
      bladeReflect,
      peakEdge,
    ],
    atmoRgb: [darkAtmo & 255, (darkAtmo >>> 8) & 255, (darkAtmo >>> 16) & 255],
  };
}
