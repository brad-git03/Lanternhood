// Configuration and dark-violet color palette for the Reaper exclusive gacha transition
// ("Eclipse of Oblivion").

import type { VfxQuality } from '../shared/particleSystem';
import { hexToU32 } from '../shared/screenEffects';
import type { PhaseDefinition } from '../shared/transitionTimeline';

export type ReaperPhaseId =
  | 'extinction'
  | 'eclipse'
  | 'scythe'
  | 'last-moment'
  | 'severance'
  | 'rupture'
  | 'manifestation';

export interface ReaperPalette {
  /** #050408 — Absolute darkness */
  absDark: string;
  /** #100B1C — Shadow background */
  shadowBg: string;
  /** #211332 — Deep void */
  deepVoid: string;
  /** #432066 — Dark spectral purple */
  darkSpectral: string;
  /** #763BB3 — Reaper energy */
  reaperEnergy: string;
  /** #B46BFF — Dimensional edges */
  dimEdge: string;
  /** #DAB2FF — Spectral highlights */
  spectralLight: string;
  /** #F5E9FF — Peak impact */
  peakImpact: string;
}

export interface CompiledReaperPalette {
  readonly absDark: number;
  readonly shadowBg: number;
  readonly deepVoid: number;
  readonly darkSpectral: number;
  readonly reaperEnergy: number;
  readonly dimEdge: number;
  readonly spectralLight: number;
  readonly peakImpact: number;
  readonly ramp: readonly number[];
  readonly voidRgb: readonly [number, number, number];
}

export interface ReaperPhaseDurations {
  extinction: number;
  eclipse: number;
  scythe: number;
  lastMoment: number;
  severance: number;
  rupture: number;
  manifestation: number;
}

export interface ReaperLayerVisibility {
  summonScene: boolean;
  lightExtinction: boolean;
  eclipse: boolean;
  gravityParticles: boolean;
  spectralScythe: boolean;
  crescentSlash: boolean;
  dimensionalRupture: boolean;
  shadowDisintegration: boolean;
  reaperAura: boolean;
  character: boolean;
}

export interface ReaperTransitionConfig {
  totalDuration: number;
  phaseDurations: ReaperPhaseDurations;
  eclipseSize: number;
  eclipseGrowthSpeed: number;
  coronaIntensity: number;
  gravityStrength: number;
  particleCount: number;
  orbitalSpeed: number;
  scytheSize: number;
  scytheManifestSpeed: number;
  scytheAttackAngle: number;
  slashCurvature: number;
  slashThickness: number;
  riftOpeningSpeed: number;
  riftEdgeIrregularity: number;
  disintegrationRate: number;
  cameraZoom: number;
  cameraShake: number;
  ambientAuraDensity: number;
  palette: ReaperPalette;
  seed: number;
  quality: VfxQuality;
  reducedMotion: boolean;
  layers: ReaperLayerVisibility;
}

export const DEFAULT_REAPER_PALETTE: Readonly<ReaperPalette> = {
  absDark: '#050408',
  shadowBg: '#100B1C',
  deepVoid: '#211332',
  darkSpectral: '#432066',
  reaperEnergy: '#763BB3',
  dimEdge: '#B46BFF',
  spectralLight: '#DAB2FF',
  peakImpact: '#F5E9FF',
};

export const DEFAULT_REAPER_PHASE_DURATIONS: Readonly<ReaperPhaseDurations> = {
  extinction: 0.80,
  eclipse: 1.00,
  scythe: 1.00,
  lastMoment: 0.50,
  severance: 0.50,
  rupture: 1.00,
  manifestation: 1.20,
};

export const DEFAULT_REAPER_LAYERS: Readonly<ReaperLayerVisibility> = {
  summonScene: true,
  lightExtinction: true,
  eclipse: true,
  gravityParticles: true,
  spectralScythe: true,
  crescentSlash: true,
  dimensionalRupture: true,
  shadowDisintegration: true,
  reaperAura: true,
  character: true,
};

export const DEFAULT_REAPER_CONFIG: Readonly<ReaperTransitionConfig> = {
  totalDuration: 6.0,
  phaseDurations: { ...DEFAULT_REAPER_PHASE_DURATIONS },
  eclipseSize: 1.0,
  eclipseGrowthSpeed: 1.0,
  coronaIntensity: 1.0,
  gravityStrength: 1.0,
  particleCount: 110,
  orbitalSpeed: 1.0,
  scytheSize: 1.0,
  scytheManifestSpeed: 1.0,
  scytheAttackAngle: -0.62,
  slashCurvature: 1.0,
  slashThickness: 1.0,
  riftOpeningSpeed: 1.0,
  riftEdgeIrregularity: 1.0,
  disintegrationRate: 1.0,
  cameraZoom: 0.09,
  cameraShake: 7.0,
  ambientAuraDensity: 1.0,
  palette: { ...DEFAULT_REAPER_PALETTE },
  seed: 66613,
  quality: 'high',
  reducedMotion: false,
  layers: { ...DEFAULT_REAPER_LAYERS },
};

export function mergeReaperConfig(
  overrides?: Partial<ReaperTransitionConfig>,
): ReaperTransitionConfig {
  if (!overrides) {
    return {
      ...DEFAULT_REAPER_CONFIG,
      phaseDurations: { ...DEFAULT_REAPER_PHASE_DURATIONS },
      palette: { ...DEFAULT_REAPER_PALETTE },
      layers: { ...DEFAULT_REAPER_LAYERS },
    };
  }
  return {
    ...DEFAULT_REAPER_CONFIG,
    ...overrides,
    phaseDurations: {
      ...DEFAULT_REAPER_PHASE_DURATIONS,
      ...(overrides.phaseDurations ?? {}),
    },
    palette: {
      ...DEFAULT_REAPER_PALETTE,
      ...(overrides.palette ?? {}),
    },
    layers: {
      ...DEFAULT_REAPER_LAYERS,
      ...(overrides.layers ?? {}),
    },
  };
}

export function buildReaperPhaseDefinitions(
  d: ReaperPhaseDurations,
): PhaseDefinition<ReaperPhaseId>[] {
  return [
    { id: 'extinction', label: '01 · Extinction of Light', duration: d.extinction },
    { id: 'eclipse', label: '02 · The Black Eclipse', duration: d.eclipse },
    { id: 'scythe', label: '03 · Death Scythe', duration: d.scythe },
    { id: 'last-moment', label: '04 · The Last Moment', duration: d.lastMoment },
    { id: 'severance', label: '05 · Reality Severance', duration: d.severance },
    { id: 'rupture', label: '06 · Dimensional Rupture', duration: d.rupture },
    { id: 'manifestation', label: '07 · Reaper Manifestation', duration: d.manifestation },
  ];
}

export function compileReaperPalette(pal: ReaperPalette): CompiledReaperPalette {
  const absDark = hexToU32(pal.absDark);
  const shadowBg = hexToU32(pal.shadowBg);
  const deepVoid = hexToU32(pal.deepVoid);
  const darkSpectral = hexToU32(pal.darkSpectral);
  const reaperEnergy = hexToU32(pal.reaperEnergy);
  const dimEdge = hexToU32(pal.dimEdge);
  const spectralLight = hexToU32(pal.spectralLight);
  const peakImpact = hexToU32(pal.peakImpact);
  return {
    absDark,
    shadowBg,
    deepVoid,
    darkSpectral,
    reaperEnergy,
    dimEdge,
    spectralLight,
    peakImpact,
    ramp: [
      absDark,
      shadowBg,
      deepVoid,
      darkSpectral,
      reaperEnergy,
      dimEdge,
      spectralLight,
      peakImpact,
    ],
    voidRgb: [shadowBg & 255, (shadowBg >>> 8) & 255, (shadowBg >>> 16) & 255],
  };
}
