// Configuration, palette, and phase definitions for the Gunner exclusive gacha transition
// ("Final Bullet", 4.50s one-shot fullscreen pixel-art cinematic).

import { clamp } from '../shared/seededRandom';
import { hexToU32 } from '../shared/screenEffects';
import type { VfxQuality } from '../shared/particleSystem';

export interface GunnerPhaseDef {
  id: GunnerPhaseId;
  label: string;
  start: number;
  end: number;
}

export interface GunnerPalette {
  dark: string;      // #101116 — Cinematic darkness
  gunmetal: string;  // #25272E — Gunmetal shadows
  steel: string;     // #41434A — Metallic surfaces
  bronze: string;    // #634A35 — Dark bronze
  brass: string;     // #C98C40 — Brass highlights
  muzzle: string;    // #FFB54A — Muzzle flash
  energy: string;    // #FFCF75 — Projectile energy
  peak: string;      // #FFF1C9 — Peak impact
}

export interface GunnerPaletteU32 {
  dark: number;
  gunmetal: number;
  steel: number;
  bronze: number;
  brass: number;
  muzzle: number;
  energy: number;
  peak: number;
}

export const GUNNER_PALETTE: GunnerPalette = {
  dark: '#101116',
  gunmetal: '#25272E',
  steel: '#41434A',
  bronze: '#634A35',
  brass: '#C98C40',
  muzzle: '#FFB54A',
  energy: '#FFCF75',
  peak: '#FFF1C9',
};

export interface GunnerLayerVisibility {
  summonScene: boolean;
  atmosphere: boolean;
  weaponSilhouette: boolean;
  targeting: boolean;
  projectiles: boolean;
  impactMarks: boolean;
  finalProjectile: boolean;
  ballisticRupture: boolean;
  pressureShockwave: boolean;
  smokeMask: boolean;
  gunnerAura: boolean;
  gunnerSprite: boolean;
}

export const DEFAULT_GUNNER_LAYERS: GunnerLayerVisibility = {
  summonScene: true,
  atmosphere: true,
  weaponSilhouette: true,
  targeting: true,
  projectiles: true,
  impactMarks: true,
  finalProjectile: true,
  ballisticRupture: true,
  pressureShockwave: true,
  smokeMask: true,
  gunnerAura: true,
  gunnerSprite: true,
};

export type GunnerPhaseId =
  | 'targetAcquisition'
  | 'chamberOfSteel'
  | 'precisionBarrage'
  | 'finalRound'
  | 'ballisticBreakthrough'
  | 'gunnerManifestation';

export const GUNNER_PHASES: readonly GunnerPhaseDef[] = [
  { id: 'targetAcquisition', label: '01 · Target Acquisition', start: 0.0, end: 0.6 },
  { id: 'chamberOfSteel', label: '02 · Chamber of Steel', start: 0.6, end: 1.4 },
  { id: 'precisionBarrage', label: '03 · Precision Barrage', start: 1.4, end: 2.4 },
  { id: 'finalRound', label: '04 · The Final Round', start: 2.4, end: 3.1 },
  { id: 'ballisticBreakthrough', label: '05 · Ballistic Breakthrough', start: 3.1, end: 3.8 },
  { id: 'gunnerManifestation', label: '06 · Gunner Manifestation', start: 3.8, end: 4.5 },
];

export interface GunnerConfig {
  seed: number;
  quality: VfxQuality;
  reducedMotion: boolean;
  duration: number;
  phases: GunnerPhaseDef[];
  palette: GunnerPalette;
  layers: GunnerLayerVisibility;
  /** Developer debug overlay (targets, trajectories, impact coords, fractures, rupture). */
  debugOverlay: boolean;
  /** Optional isolated shot test (0 = all, 1..3 = emphasize shot N). */
  testShotIndex: number;

  // Targeting
  reticleScale: number;
  reticleRotationSpeed: number;

  // Weapon silhouette
  weaponManifestSpeed: number;
  weaponScale: number;

  // Precision barrage & ricochet
  shotCount: number;
  projectileSpeed: number;
  trailThickness: number;
  trailLifetime: number;
  impactRadius: number;
  fractureDensity: number;

  // Slow-motion final projectile
  finalBulletScale: number;
  finalBulletAccel: number;

  // Ballistic rupture & smoke
  ruptureSize: number;
  fragmentCount: number;
  fragmentSpeed: number;
  smokeDensity: number;
  smokeDispersalSpeed: number;

  // Camera
  cameraZoom: number;
  cameraShake: number;
}

export const DEFAULT_GUNNER_CONFIG: GunnerConfig = {
  seed: 44109,
  quality: 'high',
  reducedMotion: false,
  duration: 4.5,
  phases: GUNNER_PHASES.map((p) => ({ ...p })),
  palette: { ...GUNNER_PALETTE },
  layers: { ...DEFAULT_GUNNER_LAYERS },
  debugOverlay: false,
  testShotIndex: 0,

  reticleScale: 1.0,
  reticleRotationSpeed: 1.0,

  weaponManifestSpeed: 1.0,
  weaponScale: 1.0,

  shotCount: 3,
  projectileSpeed: 1.0,
  trailThickness: 1.0,
  trailLifetime: 1.0,
  impactRadius: 1.0,
  fractureDensity: 1.0,

  finalBulletScale: 1.0,
  finalBulletAccel: 1.0,

  ruptureSize: 1.0,
  fragmentCount: 22,
  fragmentSpeed: 1.0,
  smokeDensity: 1.0,
  smokeDispersalSpeed: 1.0,

  cameraZoom: 1.0,
  cameraShake: 1.0,
};

export function createGunnerConfig(overrides?: Partial<GunnerConfig>): GunnerConfig {
  const base: GunnerConfig = {
    ...DEFAULT_GUNNER_CONFIG,
    palette: { ...DEFAULT_GUNNER_CONFIG.palette, ...(overrides?.palette ?? {}) },
    layers: { ...DEFAULT_GUNNER_CONFIG.layers, ...(overrides?.layers ?? {}) },
    phases: overrides?.phases
      ? overrides.phases.map((p) => ({ ...p }))
      : GUNNER_PHASES.map((p) => ({ ...p })),
    ...overrides,
  };
  if (overrides?.duration !== undefined && overrides.phases === undefined) {
    const rawTotal = GUNNER_PHASES[GUNNER_PHASES.length - 1].end;
    const scale = rawTotal > 0 ? overrides.duration / rawTotal : 1;
    base.phases = GUNNER_PHASES.map((p) => ({
      ...p,
      start: p.start * scale,
      end: p.end * scale,
    }));
  }
  return base;
}

export function packGunnerPalette(pal: GunnerPalette): GunnerPaletteU32 {
  return {
    dark: hexToU32(pal.dark),
    gunmetal: hexToU32(pal.gunmetal),
    steel: hexToU32(pal.steel),
    bronze: hexToU32(pal.bronze),
    brass: hexToU32(pal.brass),
    muzzle: hexToU32(pal.muzzle),
    energy: hexToU32(pal.energy),
    peak: hexToU32(pal.peak),
  };
}

export function resolveGunnerPhase(phases: readonly GunnerPhaseDef[], time: number) {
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
