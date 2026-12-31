// Configuration and dark-bronze/dragonfire palette for the Dragoon exclusive gacha transition
// ("Wrath of the Dragon").

import type { VfxQuality } from '../shared/particleSystem';
import { hexToU32 } from '../shared/screenEffects';
import type { PhaseDefinition } from '../shared/transitionTimeline';

export type DragoonPhaseId =
  | 'sleeping-dragon'
  | 'ancient-eyes'
  | 'dragon-manifest'
  | 'convergence'
  | 'descent'
  | 'cataclysm'
  | 'manifestation';

export interface DragoonPalette {
  /** #100706 — Absolute darkness */
  darkness: string;
  /** #29100B — Dark volcanic atmosphere */
  volcanicBg: string;
  /** #631B0D — Deep draconic red */
  draconicRed: string;
  /** #AE3512 — Burning orange shadows */
  emberShadow: string;
  /** #FF5B00 — Primary dragonfire */
  dragonfire: string;
  /** #FFAA33 — Golden flames */
  goldenFlame: string;
  /** #FFE19A — Draconic energy highlights */
  energyHighlight: string;
  /** #FFF5DA — Peak impact */
  peakImpact: string;
}

export interface CompiledDragoonPalette {
  readonly darkness: number;
  readonly volcanicBg: number;
  readonly draconicRed: number;
  readonly emberShadow: number;
  readonly dragonfire: number;
  readonly goldenFlame: number;
  readonly energyHighlight: number;
  readonly peakImpact: number;
  readonly ramp: readonly number[];
  readonly volcanicRgb: readonly [number, number, number];
}

export interface DragoonPhaseDurations {
  sleepingDragon: number;
  ancientEyes: number;
  dragonManifest: number;
  convergence: number;
  descent: number;
  cataclysm: number;
  manifestation: number;
}

export interface DragoonLayerVisibility {
  summonScene: boolean;
  volcanicAtmo: boolean;
  dragonEyes: boolean;
  spectralDragon: boolean;
  fireTrail: boolean;
  convergence: boolean;
  spectralSpear: boolean;
  groundImpact: boolean;
  dragonRoar: boolean;
  combustionMask: boolean;
  dragoonAura: boolean;
  character: boolean;
}

export interface DragoonTransitionConfig {
  totalDuration: number;
  phaseDurations: DragoonPhaseDurations;
  eyeSize: number;
  eyeAwakenSpeed: number;
  dragonScale: number;
  dragonFlightSpeed: number;
  wingFlapSpeed: number;
  tailIntensity: number;
  fireTrailThickness: number;
  transformSpeed: number;
  convergenceIntensity: number;
  spearScale: number;
  spearStartHeight: number;
  spearDescentAccel: number;
  impactStrength: number;
  fractureDensity: number;
  shockwaveRadius: number;
  roarDuration: number;
  combustionSpeed: number;
  flameRevealSpeed: number;
  emberDensity: number;
  smokeIntensity: number;
  cameraMovement: number;
  palette: DragoonPalette;
  seed: number;
  quality: VfxQuality;
  reducedMotion: boolean;
  /** Developer-only visualization of flight trajectory, impact point, and shockwave rings. */
  debugOverlay: boolean;
  layers: DragoonLayerVisibility;
}

export const DEFAULT_DRAGOON_PALETTE: Readonly<DragoonPalette> = {
  darkness: '#100706',
  volcanicBg: '#29100B',
  draconicRed: '#631B0D',
  emberShadow: '#AE3512',
  dragonfire: '#FF5B00',
  goldenFlame: '#FFAA33',
  energyHighlight: '#FFE19A',
  peakImpact: '#FFF5DA',
};

export const DEFAULT_DRAGOON_PHASE_DURATIONS: Readonly<DragoonPhaseDurations> = {
  sleepingDragon: 0.70,
  ancientEyes: 0.90,
  dragonManifest: 1.10,
  convergence: 0.80,
  descent: 0.60,
  cataclysm: 0.90,
  manifestation: 1.00,
};

export const DEFAULT_DRAGOON_LAYERS: Readonly<DragoonLayerVisibility> = {
  summonScene: true,
  volcanicAtmo: true,
  dragonEyes: true,
  spectralDragon: true,
  fireTrail: true,
  convergence: true,
  spectralSpear: true,
  groundImpact: true,
  dragonRoar: true,
  combustionMask: true,
  dragoonAura: true,
  character: true,
};

export const DEFAULT_DRAGOON_CONFIG: Readonly<DragoonTransitionConfig> = {
  totalDuration: 6.0,
  phaseDurations: { ...DEFAULT_DRAGOON_PHASE_DURATIONS },
  eyeSize: 1.0,
  eyeAwakenSpeed: 1.0,
  dragonScale: 1.0,
  dragonFlightSpeed: 1.0,
  wingFlapSpeed: 1.0,
  tailIntensity: 1.0,
  fireTrailThickness: 1.0,
  transformSpeed: 1.0,
  convergenceIntensity: 1.0,
  spearScale: 1.0,
  spearStartHeight: 1.0,
  spearDescentAccel: 1.0,
  impactStrength: 1.0,
  fractureDensity: 1.0,
  shockwaveRadius: 1.0,
  roarDuration: 1.0,
  combustionSpeed: 1.0,
  flameRevealSpeed: 1.0,
  emberDensity: 1.0,
  smokeIntensity: 0.75,
  cameraMovement: 1.0,
  palette: { ...DEFAULT_DRAGOON_PALETTE },
  seed: 91307,
  quality: 'high',
  reducedMotion: false,
  debugOverlay: false,
  layers: { ...DEFAULT_DRAGOON_LAYERS },
};

export function mergeDragoonConfig(
  overrides?: Partial<DragoonTransitionConfig>,
): DragoonTransitionConfig {
  if (!overrides) {
    return {
      ...DEFAULT_DRAGOON_CONFIG,
      phaseDurations: { ...DEFAULT_DRAGOON_PHASE_DURATIONS },
      palette: { ...DEFAULT_DRAGOON_PALETTE },
      layers: { ...DEFAULT_DRAGOON_LAYERS },
    };
  }
  return {
    ...DEFAULT_DRAGOON_CONFIG,
    ...overrides,
    phaseDurations: {
      ...DEFAULT_DRAGOON_PHASE_DURATIONS,
      ...(overrides.phaseDurations ?? {}),
    },
    palette: {
      ...DEFAULT_DRAGOON_PALETTE,
      ...(overrides.palette ?? {}),
    },
    layers: {
      ...DEFAULT_DRAGOON_LAYERS,
      ...(overrides.layers ?? {}),
    },
  };
}

export function buildDragoonPhaseDefinitions(
  d: DragoonPhaseDurations,
): PhaseDefinition<DragoonPhaseId>[] {
  return [
    { id: 'sleeping-dragon', label: '01 · Sleeping Dragon', duration: d.sleepingDragon },
    { id: 'ancient-eyes', label: '02 · Eyes of the Ancient', duration: d.ancientEyes },
    { id: 'dragon-manifest', label: '03 · Dragon Manifest', duration: d.dragonManifest },
    { id: 'convergence', label: '04 · Draconic Convergence', duration: d.convergence },
    { id: 'descent', label: '05 · Heaven-Piercing', duration: d.descent },
    { id: 'cataclysm', label: '06 · Dragonfall Cataclysm', duration: d.cataclysm },
    { id: 'manifestation', label: '07 · Dragoon', duration: d.manifestation },
  ];
}

export function compileDragoonPalette(pal: DragoonPalette): CompiledDragoonPalette {
  const darkness = hexToU32(pal.darkness);
  const volcanicBg = hexToU32(pal.volcanicBg);
  const draconicRed = hexToU32(pal.draconicRed);
  const emberShadow = hexToU32(pal.emberShadow);
  const dragonfire = hexToU32(pal.dragonfire);
  const goldenFlame = hexToU32(pal.goldenFlame);
  const energyHighlight = hexToU32(pal.energyHighlight);
  const peakImpact = hexToU32(pal.peakImpact);
  return {
    darkness,
    volcanicBg,
    draconicRed,
    emberShadow,
    dragonfire,
    goldenFlame,
    energyHighlight,
    peakImpact,
    ramp: [
      darkness,
      volcanicBg,
      draconicRed,
      emberShadow,
      dragonfire,
      goldenFlame,
      energyHighlight,
      peakImpact,
    ],
    volcanicRgb: [volcanicBg & 255, (volcanicBg >>> 8) & 255, (volcanicBg >>> 16) & 255],
  };
}
