// Shield Defense Controller (Phase 3 — Unbreakable Conviction, 1.60s–2.50s).
// Renders three progressively stronger dark-shadow energy waves striking the Crusader's
// shield (left flank, right flank, then massive frontal surge). The shield repels every
// wave intact with golden spark bursts, circular divine counter-pulses, and dark disintegration.

import { clamp, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  fillDisc,
  mixU32,
  packRgb,
  putPixel,
} from '../shared/screenEffects';
import type { CrusaderConfig, CrusaderPaletteU32 } from './crusaderConfig';
import type { ShieldRenderState } from './spectralShield';

export interface DarkWaveSpec {
  index: number;
  startAt: number;
  impactAt: number;
  /** Normalized spawn position. */
  startNx: number;
  startNy: number;
  /** Offset on the shield in fractions of (halfW, halfH). */
  hitOffX: number;
  hitOffY: number;
  /** Progressive impact intensity (1.0 -> 1.35 -> 1.85). */
  strength: number;
  /** Shield yaw tilt direction on impact (-1 left, +1 right, 0 square front). */
  yawDir: number;
}

export function getDarkWaveSpecs(cfg: CrusaderConfig): DarkWaveSpec[] {
  const all: DarkWaveSpec[] = [
    {
      index: 1,
      startAt: 1.60,
      impactAt: 1.76,
      startNx: -0.04,
      startNy: 0.42,
      hitOffX: -0.56,
      hitOffY: -0.10,
      strength: 1.0,
      yawDir: -0.32,
    },
    {
      index: 2,
      startAt: 1.88,
      impactAt: 2.04,
      startNx: 1.04,
      startNy: 0.44,
      hitOffX: 0.56,
      hitOffY: -0.06,
      strength: 1.38,
      yawDir: 0.34,
    },
    {
      index: 3,
      startAt: 2.16,
      impactAt: 2.32,
      startNx: 0.50,
      startNy: 0.96,
      hitOffX: 0.0,
      hitOffY: -0.12,
      strength: 1.85,
      yawDir: 0.0,
    },
  ];
  return all.slice(0, clamp(Math.round(cfg.waveCount), 1, 3));
}

export interface DefenseReaction {
  yawTilt: number;
  recoilX: number;
  recoilY: number;
  /** 0..1 accumulated charge from completed impacts. */
  chargeLevel: number;
  /** Active impact points for energy transfer into the central crest. */
  activeContacts: { x: number; y: number; age: number; strength: number }[];
}

export function evaluateShieldDefense(
  time: number,
  shield: ShieldRenderState,
  cfg: CrusaderConfig,
): DefenseReaction {
  const waves = getDarkWaveSpecs(cfg);
  let yawTilt = 0;
  let recoilX = 0;
  let recoilY = 0;
  let charge = 0;
  const activeContacts: { x: number; y: number; age: number; strength: number }[] = [];

  for (const w of waves) {
    if (cfg.testWaveIndex > 0 && w.index !== cfg.testWaveIndex) continue;
    const hitX = shield.cx + w.hitOffX * shield.halfW;
    const hitY = shield.cy + w.hitOffY * shield.halfH;

    // Anticipatory slight tilt toward incoming wave, then crisp recoil & hold on impact
    if (time >= w.startAt && time < w.impactAt + 0.24) {
      const env =
        time < w.impactAt
          ? clamp((time - w.startAt) / Math.max(0.05, w.impactAt - w.startAt))
          : clamp(1 - (time - w.impactAt) / 0.24);
      yawTilt += w.yawDir * env;
    }

    const age = time - w.impactAt;
    if (age >= 0) {
      const impStr = w.strength * cfg.impactStrength;
      if (age < 0.16) {
        const k = 1 - age / 0.16;
        const vib = Math.sin(age * 95) * k * 2.5 * impStr;
        recoilX += (w.hitOffX === 0 ? vib : -Math.sign(w.hitOffX) * k * 4.5 * impStr);
        recoilY += (w.hitOffX === 0 ? -k * 4.2 * impStr : vib * 0.5);
      }
      charge += (0.28 + 0.08 * w.index) * clamp(age / 0.14) * cfg.energyAccumRate;
      if (age < 0.42) {
        activeContacts.push({ x: hitX, y: hitY, age, strength: impStr });
      }
    }
  }

  return {
    yawTilt: clamp(yawTilt, -0.42, 0.42),
    recoilX: cfg.reducedMotion ? recoilX * 0.2 : recoilX,
    recoilY: cfg.reducedMotion ? recoilY * 0.2 : recoilY,
    chargeLevel: clamp(charge),
    activeContacts,
  };
}

export function renderShieldDefenseWaves(
  surface: PixelSurface,
  time: number,
  shield: ShieldRenderState,
  cfg: CrusaderConfig,
  pal: CrusaderPaletteU32,
): void {
  const { w, h } = surface;
  const waves = getDarkWaveSpecs(cfg);
  // Dark abyssal shadow-indigo color that contrasts unmistakably against antique gold
  const darkCore = packRgb(16, 12, 24);
  const darkRim = packRgb(64, 48, 92);

  for (const wave of waves) {
    if (cfg.testWaveIndex > 0 && wave.index !== cfg.testWaveIndex) continue;
    const hitX = shield.cx + wave.hitOffX * shield.halfW;
    const hitY = shield.cy + wave.hitOffY * shield.halfH;
    const sx = wave.startNx * w;
    const sy = wave.startNy * h;

    // 1. Approaching dark energy wave before impact
    if (time >= wave.startAt && time <= wave.impactAt + 0.06) {
      const u = clamp((time - wave.startAt) / Math.max(0.05, wave.impactAt - wave.startAt));
      const hx = sx + (hitX - sx) * u;
      const hy = sy + (hitY - sy) * u;
      const tx = sx + (hitX - sx) * clamp(u - 0.45);
      const ty = sy + (hitY - sy) * clamp(u - 0.45);

      const thick = Math.round((6 + wave.strength * 5) * (0.6 + 0.4 * u));
      drawLine(surface, tx, ty, hx, hy, darkCore, thick + 3, 0.92);
      drawLine(surface, tx, ty, hx, hy, darkRim, Math.max(2, thick - 2), 0.85);
      fillDisc(surface, hx, hy, thick * 0.85, darkCore, 0.96);
      // Crackling dark wisps around the incoming surge
      for (let i = 0; i < 6; i++) {
        const ang = randHash(cfg.seed + wave.index * 211 + i * 29) * Math.PI * 2 + time * 8;
        const rx = hx + Math.cos(ang) * (thick + 5);
        const ry = hy + Math.sin(ang) * (thick + 5);
        drawLine(surface, hx, hy, rx, ry, darkRim, 1, 0.78);
      }
    }

    // 2. Divine deflection ring + golden sparks + dark particle disintegration on impact
    const age = time - wave.impactAt;
    if (age >= 0 && age < 0.48) {
      const k = 1 - age / 0.48;
      const str = wave.strength * cfg.impactStrength;

      // Expanding circular divine ward ring centered on the exact shield contact point
      const maxR = (26 + str * 28) * (wave.index === 3 ? 2.1 : 1.0);
      const ringR = 6 + easeOutCubic(clamp(age / 0.36)) * maxR;
      const steps = Math.max(28, Math.ceil(ringR * 4));
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const rx = Math.round(hitX + Math.cos(a) * ringR);
        const ry = Math.round(hitY + Math.sin(a) * ringR);
        putPixel(surface, rx, ry, mixU32(pal.divine, pal.peak, k), k * 0.92);
        addLight(surface, rx, ry, pal.radiant, k * 0.65 * cfg.divineGlow);
      }

      // Brief contact flash on shield surface
      if (age < 0.14) {
        const fk = 1 - age / 0.14;
        fillDisc(surface, hitX, hitY, 5 + fk * 9 * str, pal.peak, fk);
        addRadialGlow(surface, hitX, hitY, 24 * str, pal.divine, fk * 0.85 * cfg.divineGlow);
      }

      // Golden deflection sparks + disintegrating dark flecks repelled outward
      const sparkCount = cfg.quality === 'low' ? 10 : 20;
      const repelDir = Math.atan2(sy - hitY, sx - hitX);
      for (let i = 0; i < sparkCount; i++) {
        const spread = (randHash(cfg.seed + wave.index * 503 + i * 31) - 0.5) * 2.5;
        const spd = (48 + randHash(cfg.seed + wave.index * 503 + i * 59) * 115) * str;
        const ang = repelDir + spread;
        const px = hitX + Math.cos(ang) * spd * age;
        const py = hitY + Math.sin(ang) * spd * age;
        const isDark = i % 3 === 0;
        const c = isDark ? darkRim : i % 2 === 0 ? pal.peak : pal.divine;
        putPixel(surface, px, py, c, k);
        if (!isDark) {
          addLight(surface, px, py, pal.divine, k * 0.52);
        }
      }
    }
  }
}
