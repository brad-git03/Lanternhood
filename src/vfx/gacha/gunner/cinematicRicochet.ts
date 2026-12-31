// Cinematic Ricochet Effect (Phase 3 — Second Shot, ~1.75s).
// Renders a two-segment golden projectile path that deflects off an intermediate
// ricochet contact point with a sharp metallic spark burst and brief contact flash.

import { clamp, randHash } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  fillDisc,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { GunnerConfig, GunnerPaletteU32 } from './gunnerConfig';
import {
  BallisticShotSpec,
  renderBallisticSegment,
  renderMuzzleFlash,
} from './ballisticProjectile';

export function renderRicochetShot(
  surface: PixelSurface,
  shot: BallisticShotSpec,
  time: number,
  cfg: GunnerConfig,
  pal: GunnerPaletteU32,
): { impacted: boolean; impactTime: number; ricochetTime: number } {
  const totalDur = shot.travelDuration / clamp(cfg.projectileSpeed, 0.4, 2.5);
  const split = shot.ricochetFrac ?? 0.48;
  const seg1Dur = totalDur * split;
  const seg2Dur = totalDur * (1 - split);
  const ricochetTime = shot.fireAt + seg1Dur;
  const impactTime = shot.fireAt + totalDur;

  const age = time - shot.fireAt;
  if (age < 0) return { impacted: false, impactTime, ricochetTime };

  const x0 = shot.startNx * surface.w;
  const y0 = shot.startNy * surface.h;
  const rx = (shot.ricochetNx ?? 0.67) * surface.w;
  const ry = (shot.ricochetNy ?? 0.72) * surface.h;
  const x1 = shot.endNx * surface.w;
  const y1 = shot.endNy * surface.h;

  // Entry muzzle flash on first segment
  const ang1 = Math.atan2(ry - y0, rx - x0);
  renderMuzzleFlash(surface, x0 + Math.cos(ang1) * 6, y0 + Math.sin(ang1) * 6, ang1, age, pal, 0.9);

  // Segment 1: entry -> ricochet point
  const p1 = clamp(age / seg1Dur);
  const trail1Age = Math.max(0, time - ricochetTime);
  renderBallisticSegment(surface, x0, y0, rx, ry, age <= seg1Dur ? p1 : 1.05, trail1Age, cfg, pal, cfg.seed + 1301);

  // Ricochet metallic contact flash + directional deflection sparks
  const rAge = time - ricochetTime;
  if (rAge >= 0) {
    const flash = Math.exp(-rAge / 0.08);
    if (flash > 0.03) {
      const arm = 8 + flash * 16;
      drawLine(surface, rx - arm, ry, rx + arm, ry, pal.peak, 1.5, flash);
      drawLine(surface, rx, ry - arm * 0.8, rx, ry + arm * 0.8, pal.energy, 1.5, flash);
      fillDisc(surface, rx, ry, 2.5 + flash * 3, pal.peak, flash);
      addRadialGlow(surface, rx, ry, 22, pal.muzzle, flash * 0.85);
    }

    const sparkLife = 0.36;
    if (rAge < sparkLife) {
      const sk = 1 - rAge / sparkLife;
      const count = cfg.quality === 'low' ? 8 : 16;
      const deflectBisector = Math.atan2(y1 - ry, x1 - rx) + 0.75;
      for (let i = 0; i < count; i++) {
        const spread = (randHash(cfg.seed + 1700 + i * 19) - 0.5) * 2.2;
        const spd = 48 + randHash(cfg.seed + 1700 + i * 37) * 92;
        const a = deflectBisector + spread;
        const sx = rx + Math.cos(a) * spd * rAge;
        const sy = ry + Math.sin(a) * spd * rAge + rAge * rAge * 85;
        const tailX = sx - Math.cos(a) * 5 * sk;
        const tailY = sy - Math.sin(a) * 5 * sk;
        const c = mixU32(pal.muzzle, pal.peak, sk);
        drawLine(surface, tailX, tailY, sx, sy, c, 1, sk);
        putPixel(surface, sx, sy, pal.peak, sk);
        addLight(surface, sx, sy, pal.muzzle, sk * 0.55);
      }
    }

    // Segment 2: ricochet point -> final target
    const p2 = clamp(rAge / seg2Dur);
    const trail2Age = Math.max(0, time - impactTime);
    renderBallisticSegment(surface, rx, ry, x1, y1, rAge <= seg2Dur ? p2 : 1.05, trail2Age, cfg, pal, cfg.seed + 1307);
  }

  return { impacted: time >= impactTime, impactTime, ricochetTime };
}
