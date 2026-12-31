// Slow-Motion Final Projectile (Phase 4 — The Final Round, 2.40s–3.10s).
// The Gunner's signature moment: an oversized, sculpted pixel-art golden/bronze bullet
// with rotating rifling specular highlights, drifting golden particle wake, and nonlinear
// slow-motion-to-sudden-acceleration flight directly into the center target.

import { clamp, easeInOutCubic, randHash } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  fillDisc,
  putPixel,
} from '../shared/screenEffects';
import type { GunnerConfig, GunnerPaletteU32 } from './gunnerConfig';

export interface FinalBulletState {
  active: boolean;
  /** 0..1 phase progress. */
  t: number;
  /** Current projectile nose position in screen coords. */
  x: number;
  y: number;
  /** Current velocity factor (low during slow-mo, high on final surge). */
  speedFactor: number;
  /** Scale factor for depth perception. */
  scale: number;
}

export function renderFinalProjectile(
  surface: PixelSurface,
  phaseT: number,
  cfg: GunnerConfig,
  pal: GunnerPaletteU32,
): FinalBulletState {
  const { w, h } = surface;
  const targetX = w * 0.5;
  const targetY = h * 0.49;

  if (phaseT <= 0 || phaseT >= 1) {
    return { active: false, t: clamp(phaseT), x: targetX, y: targetY, speedFactor: 0, scale: 1 };
  }

  // Nonlinear slow-motion curve:
  // 0.00..0.72 -> slow, tense, deliberate glide (~38% of travel)
  // 0.72..1.00 -> sudden ballistic surge into the center target
  const accelExp = 2.4 + cfg.finalBulletAccel * 1.4;
  const slowPortion = 0.72;
  let travel: number;
  let speedFactor: number;
  if (phaseT < slowPortion) {
    const u = phaseT / slowPortion;
    travel = 0.38 * easeInOutCubic(u);
    speedFactor = 0.18 + 0.16 * u;
  } else {
    const u = (phaseT - slowPortion) / (1 - slowPortion);
    const surge = Math.pow(u, accelExp * 0.65);
    travel = 0.38 + 0.62 * surge;
    speedFactor = 0.34 + 0.66 * surge;
  }

  const startX = w * 0.14;
  const startY = h * 0.50;
  const x = startX + (targetX - startX) * travel;
  const y = startY + (targetY - startY) * travel;
  const angle = Math.atan2(targetY - startY, targetX - startX);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  const minDim = Math.min(w, h);
  // Subtle depth zoom: swells slightly as it charges, then stretches tightly on final surge
  const depthScale = (minDim / 360) * cfg.finalBulletScale * (0.92 + 0.32 * Math.sin(phaseT * Math.PI * 0.85));
  const energyCharge = clamp(phaseT * 1.15);

  // 1. Dense golden-brass spark wake trailing behind the bullet (matches storyboard 04)
  const wakeLen = (55 + energyCharge * 110 + speedFactor * 95) * depthScale;
  const wakeSpread = (16 + energyCharge * 22) * depthScale;
  const sparkCount = cfg.quality === 'low' ? 65 : cfg.quality === 'medium' ? 115 : 170;

  for (let i = 0; i < sparkCount; i++) {
    const u = randHash(cfg.seed + 7100 + i * 17); // 0 near bullet base, 1 far tail
    const spreadPhase = randHash(cfg.seed + 7100 + i * 31) * 2 - 1;
    const spin = randHash(cfg.seed + 7100 + i * 53) * Math.PI * 2 + phaseT * 3.5;

    // Slight drift backward in slow motion
    const distBack = (16 * depthScale) + Math.pow(u, 0.82) * wakeLen;
    const cone = (0.28 + u * 0.95) * wakeSpread;
    const lat = spreadPhase * cone + Math.sin(spin) * 2.5 * depthScale;

    const px = x - cos * distBack - sin * lat;
    const py = y - sin * distBack + cos * lat;

    const a = clamp((1 - u * 0.88) * (0.45 + energyCharge * 0.55));
    const heat = clamp((1 - u) * 0.75 + randHash(cfg.seed + 7100 + i * 89) * 0.35);
    const col = heat > 0.72 ? pal.peak : heat > 0.42 ? pal.energy : heat > 0.2 ? pal.muzzle : pal.brass;
    const sz = u < 0.25 && randHash(cfg.seed + 7100 + i * 101) > 0.55 ? 2 : 1;

    if (sz === 2) {
      putPixel(surface, px, py, col, a);
      putPixel(surface, px + 1, py, col, a * 0.85);
      putPixel(surface, px, py + 1, col, a * 0.85);
    } else {
      putPixel(surface, px, py, col, a);
    }
    if (heat > 0.35) {
      addLight(surface, px, py, pal.muzzle, a * 0.42);
    }
  }

  // 2. Concentrated horizontal speed streaks during the surge
  if (phaseT > 0.58) {
    const surgeA = clamp((phaseT - 0.58) / 0.42);
    for (let k = -2; k <= 2; k++) {
      const off = k * 5.5 * depthScale;
      const len = (28 + surgeA * 88) * depthScale * (1 - Math.abs(k) * 0.18);
      const sx = x - sin * off;
      const sy = y + cos * off;
      const col = k === 0 ? pal.peak : Math.abs(k) === 1 ? pal.energy : pal.brass;
      drawLine(surface, sx - cos * len, sy - sin * len, sx, sy, col, k === 0 ? 2 : 1, surgeA * 0.75);
    }
  }

  // 3. Sculpted pixel-art metallic golden/bronze bullet silhouette
  // Nose at local lx = +len/2, base at lx = -len/2
  const bulletLen = (52 + speedFactor * 14) * depthScale;
  const bulletRad = 11.5 * depthScale;
  const halfLen = bulletLen * 0.5;
  const spinOffset = phaseT * (cfg.reducedMotion ? 1.5 : 5.5);

  const minLx = Math.floor(-halfLen);
  const maxLx = Math.ceil(halfLen);
  const minLy = Math.floor(-bulletRad - 1);
  const maxLy = Math.ceil(bulletRad + 1);

  for (let ly = minLy; ly <= maxLy; ly++) {
    for (let lx = minLx; lx <= maxLx; lx++) {
      // Normalized axial coord u: -1 (base) .. +1 (pointed nose)
      const u = lx / halfLen;
      // Ogive bullet profile: flat/slightly tapered base, cylindrical body, sleek pointed nose
      let profileR: number;
      if (u < -0.78) {
        // Casing rim groove
        profileR = bulletRad * (0.86 + ((u + 1) / 0.22) * 0.14);
      } else if (u < 0.08) {
        profileR = bulletRad;
      } else {
        const noseU = clamp((u - 0.08) / 0.92);
        profileR = bulletRad * Math.pow(1 - noseU * noseU, 0.58);
      }

      if (Math.abs(ly) > profileR) continue;

      const sx = Math.round(x + lx * cos - ly * sin);
      const sy = Math.round(y + lx * sin + ly * cos);
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;

      // Cylindrical lighting normal + rotating rifling band highlight
      const ny = profileR > 0.1 ? ly / profileR : 0;
      const rifling = Math.sin(u * 14 + ny * 3.2 - spinOffset) * 0.12;
      const spec = Math.exp(-Math.pow((ny + 0.36) / 0.26, 2)) + rifling;

      // Cannelure (engraved dark bronze band around bullet waist)
      const isBand = Math.abs(u + 0.22) < 0.065 || Math.abs(u + 0.65) < 0.04;

      let col: number;
      if (isBand) {
        col = spec > 0.55 ? pal.brass : pal.bronze;
      } else if (u > 0.62) {
        // Superheated golden-white nose tip
        col = spec > 0.45 || u > 0.82 ? pal.peak : pal.energy;
      } else if (spec > 0.72) {
        col = pal.peak;
      } else if (spec > 0.42) {
        col = pal.energy;
      } else if (ny < 0.25) {
        col = pal.brass;
      } else if (ny < 0.68) {
        col = pal.bronze;
      } else {
        col = pal.gunmetal;
      }

      // Crisp metallic outline
      if (Math.abs(ly) >= profileR - 1.15) {
        col = ny < 0 ? pal.energy : pal.dark;
      }

      putPixel(surface, sx, sy, col, 1);
      if (u > 0.4 || spec > 0.62) {
        addLight(surface, sx, sy, pal.muzzle, (0.32 + energyCharge * 0.42) * clamp(spec + (u > 0.5 ? 0.5 : 0)));
      }
    }
  }

  // 4. Nose shock-cone halo + core glow
  const noseX = x + cos * halfLen;
  const noseY = y + sin * halfLen;
  fillDisc(surface, noseX, noseY, 3 * depthScale, pal.peak, 0.9);
  addRadialGlow(surface, noseX, noseY, (22 + energyCharge * 18) * depthScale, pal.muzzle, 0.55 + energyCharge * 0.35);
  addRadialGlow(surface, x, y, 36 * depthScale, pal.brass, 0.28 + energyCharge * 0.2);

  return { active: true, t: phaseT, x: noseX, y: noseY, speedFactor, scale: depthScale };
}
