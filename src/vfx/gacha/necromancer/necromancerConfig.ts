// Configuration and dark-emerald palette for the Necromancer exclusive gacha transition
// ("Dominion of the Dead").

import type { VfxQuality } from '../shared/particleSystem';
import { hexToU32 } from '../shared/screenEffects';
import type { PhaseDefinition } from '../shared/transitionTimeline';

export type NecromancerPhaseId =
  | 'whisper'
  | 'ritual'
  | 'tendrils'
  | 'harvest'
  | 'dominion'
  | 'ascension'
  | 'manifestation';

export interface NecromancerPalette {
  /** #050B09 — Absolute shadow */
  absShadow: string;
  /** #0B1B15 — Dark necromantic atmosphere */
  darkAtmo: string;
  /** #123629 — Living darkness */
  livingDark: string;
  /** #205C42 — Shadow tendril highlights */
  tendrilHi: string;
  /** #369C6B — Necromantic energy */
  necroEnergy: string;
  /** #65E6A5 — Spectral green */
  spectralGreen: string;
  /** #B2FFDB — Soul highlights */
  soulLight: string;
  /** #E8FFF1 — Peak magical impact */
  peakImpact: string;
}

export interface CompiledNecroPalette {
  readonly absShadow: number;
  readonly darkAtmo: number;
  readonly livingDark: number;
  readonly tendrilHi: number;
  readonly necroEnergy: number;
  readonly spectralGreen: number;
  readonly soulLight: number;
  readonly peakImpact: number;
  readonly ramp: readonly number[];
  readonly atmoRgb: readonly [number, number, number];
}

export interface NecromancerPhaseDurations {
  whisper: number;
  ritual: number;
  tendrils: number;
  harvest: number;
  dominion: number;
  ascension: number;
  manifestation: number;
}

export interface NecromancerLayerVisibility {
  summonScene: boolean;
  darkAtmosphere: boolean;
  ritualSeal: boolean;
  backgroundTendrils: boolean;
  shadowCorruption: boolean;
  foregroundTendrils: boolean;
  spectralSouls: boolean;
  energyTransfer: boolean;
  soulAscension: boolean;
  necromancerAura: boolean;
  character: boolean;
}

export interface NecromancerTransitionConfig {
  totalDuration: number;
  phaseDurations: NecromancerPhaseDurations;
  ritualSize: number;
  runeIntensity: number;
  tendrilCount: number;
  tendrilLength: number;
  tendrilThickness: number;
  tendrilSpeed: number;
  tendrilBranchDensity: number;
  tendrilCurvature: number;
  shadowCorruptionSpeed: number;
  shadowOpacity: number;
  soulCount: number;
  soulSpeed: number;
  captureFrequency: number;
  soulDrainDuration: number;
  energyTransferSpeed: number;
  centralCoreIntensity: number;
  shockwaveSize: number;
  retractionSpeed: number;
  cameraShakeIntensity: number;
  ambientParticleDensity: number;
  palette: NecromancerPalette;
  seed: number;
  quality: VfxQuality;
  reducedMotion: boolean;
  layers: NecromancerLayerVisibility;
}

export const DEFAULT_NECROMANCER_PALETTE: Readonly<NecromancerPalette> = {
  absShadow: '#050B09',
  darkAtmo: '#0B1B15',
  livingDark: '#123629',
  tendrilHi: '#205C42',
  necroEnergy: '#369C6B',
  spectralGreen: '#65E6A5',
  soulLight: '#B2FFDB',
  peakImpact: '#E8FFF1',
};

export const DEFAULT_NECROMANCER_PHASE_DURATIONS: Readonly<NecromancerPhaseDurations> = {
  whisper: 0.70,
  ritual: 0.90,
  tendrils: 1.20,
  harvest: 0.90,
  dominion: 0.60,
  ascension: 0.70,
  manifestation: 1.00,
};

export const DEFAULT_NECROMANCER_LAYERS: Readonly<NecromancerLayerVisibility> = {
  summonScene: true,
  darkAtmosphere: true,
  ritualSeal: true,
  backgroundTendrils: true,
  shadowCorruption: true,
  foregroundTendrils: true,
  spectralSouls: true,
  energyTransfer: true,
  soulAscension: true,
  necromancerAura: true,
  character: true,
};

export const DEFAULT_NECROMANCER_CONFIG: Readonly<NecromancerTransitionConfig> = {
  totalDuration: 6.0,
  phaseDurations: { ...DEFAULT_NECROMANCER_PHASE_DURATIONS },
  ritualSize: 1.0,
  runeIntensity: 1.0,
  tendrilCount: 16,
  tendrilLength: 1.0,
  tendrilThickness: 1.0,
  tendrilSpeed: 1.0,
  tendrilBranchDensity: 1.0,
  tendrilCurvature: 1.0,
  shadowCorruptionSpeed: 1.0,
  shadowOpacity: 1.0,
  soulCount: 12,
  soulSpeed: 1.0,
  captureFrequency: 1.0,
  soulDrainDuration: 0.42,
  energyTransferSpeed: 1.0,
  centralCoreIntensity: 1.0,
  shockwaveSize: 1.0,
  retractionSpeed: 1.0,
  cameraShakeIntensity: 6.5,
  ambientParticleDensity: 1.0,
  palette: { ...DEFAULT_NECROMANCER_PALETTE },
  seed: 77419,
  quality: 'high',
  reducedMotion: false,
  layers: { ...DEFAULT_NECROMANCER_LAYERS },
};

export function mergeNecromancerConfig(
  overrides?: Partial<NecromancerTransitionConfig>,
): NecromancerTransitionConfig {
  if (!overrides) {
    return {
      ...DEFAULT_NECROMANCER_CONFIG,
      phaseDurations: { ...DEFAULT_NECROMANCER_PHASE_DURATIONS },
      palette: { ...DEFAULT_NECROMANCER_PALETTE },
      layers: { ...DEFAULT_NECROMANCER_LAYERS },
    };
  }
  return {
    ...DEFAULT_NECROMANCER_CONFIG,
    ...overrides,
    phaseDurations: {
      ...DEFAULT_NECROMANCER_PHASE_DURATIONS,
      ...(overrides.phaseDurations ?? {}),
    },
    palette: {
      ...DEFAULT_NECROMANCER_PALETTE,
      ...(overrides.palette ?? {}),
    },
    layers: {
      ...DEFAULT_NECROMANCER_LAYERS,
      ...(overrides.layers ?? {}),
    },
  };
}

export function buildNecroPhaseDefinitions(
  d: NecromancerPhaseDurations,
): PhaseDefinition<NecromancerPhaseId>[] {
  return [
    { id: 'whisper', label: '01 · Forbidden Whisper', duration: d.whisper },
    { id: 'ritual', label: '02 · Ritual of the Damned', duration: d.ritual },
    { id: 'tendrils', label: '03 · Living Shadows', duration: d.tendrils },
    { id: 'harvest', label: '04 · Harvest of Souls', duration: d.harvest },
    { id: 'dominion', label: '05 · Dominion of Darkness', duration: d.dominion },
    { id: 'ascension', label: '06 · Soul Ascension', duration: d.ascension },
    { id: 'manifestation', label: '07 · Necromancer', duration: d.manifestation },
  ];
}

export function compileNecroPalette(pal: NecromancerPalette): CompiledNecroPalette {
  const absShadow = hexToU32(pal.absShadow);
  const darkAtmo = hexToU32(pal.darkAtmo);
  const livingDark = hexToU32(pal.livingDark);
  const tendrilHi = hexToU32(pal.tendrilHi);
  const necroEnergy = hexToU32(pal.necroEnergy);
  const spectralGreen = hexToU32(pal.spectralGreen);
  const soulLight = hexToU32(pal.soulLight);
  const peakImpact = hexToU32(pal.peakImpact);
  return {
    absShadow,
    darkAtmo,
    livingDark,
    tendrilHi,
    necroEnergy,
    spectralGreen,
    soulLight,
    peakImpact,
    ramp: [
      absShadow,
      darkAtmo,
      livingDark,
      tendrilHi,
      necroEnergy,
      spectralGreen,
      soulLight,
      peakImpact,
    ],
    atmoRgb: [darkAtmo & 255, (darkAtmo >>> 8) & 255, (darkAtmo >>> 16) & 255],
  };
}
