// Spectral Shield Manifestation (Phase 2–4).
// Renders a monumental, heavily textured dark-bronze & antique-gold Crusader tower/kite
// shield with hammered metal pixel grain, battle-worn micro-scratches, riveted beveled
// gold trim, animated diagonal metallic sheen, glowing central sacred cross with pulsing
// veins, and subtle perspective tilt during blocks. The shield NEVER cracks or breaks.

import { clamp, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  BAYER4,
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { CrusaderConfig, CrusaderPaletteU32 } from './crusaderConfig';

export interface ShieldRenderState {
  cx: number;
  cy: number;
  halfW: number;
  halfH: number;
}

function shieldHalfWidthAt(ny: number): number {
  if (ny < -0.78) {
    const u = (ny + 1) / 0.22;
    return 0.78 + 0.22 * u;
  }
  if (ny < 0.05) {
    const u = (ny + 0.78) / 0.83;
    return 1.0 - 0.12 * u;
  }
  const u = clamp((ny - 0.05) / 0.95);
  return 0.88 * Math.pow(1 - u * u, 0.72);
}

export function renderSpectralShield(
  surface: PixelSurface,
  buildT: number,
  chargeLevel: number,
  yawTilt: number,
  recoilX: number,
  recoilY: number,
  fadeOut: number,
  cfg: CrusaderConfig,
  pal: CrusaderPaletteU32,
  time = 0,
): ShieldRenderState {
  const { w, h } = surface;
  const minDim = Math.min(w, h);
  const halfW = minDim * 0.255 * cfg.shieldScale;
  const halfH = minDim * 0.345 * cfg.shieldScale;
  const cx = w * 0.5 + recoilX;
  const cy = h * 0.50 + recoilY;

  if (buildT <= 0.01 || fadeOut <= 0.01) {
    return { cx, cy, halfW, halfH };
  }

  const appear = easeOutCubic(clamp(buildT));
  const yaw = clamp(yawTilt, -0.45, 0.45) * (cfg.reducedMotion ? 0.25 : cfg.shieldMoveIntensity);
  const foreshorten = 1 - Math.abs(yaw) * 0.22;
  const effW = halfW * foreshorten;
  const effH = halfH;

  const revealLimitY = 1 - appear * 2.15;
  // Animated diagonal specular sheen sweeping periodically across the armored face
  const sheenPhase = ((time * 0.85) % 1.4) * 2.4 - 1.2;

  const x0 = Math.max(0, Math.floor(cx - effW - 2));
  const x1 = Math.min(w - 1, Math.ceil(cx + effW + 2));
  const y0 = Math.max(0, Math.floor(cy - effH - 2));
  const y1 = Math.min(h - 1, Math.ceil(cy + effH + 2));

  const auraStrength = (0.24 + chargeLevel * 0.62) * cfg.divineGlow * appear * fadeOut;
  addRadialGlow(surface, cx, cy, Math.max(effW, effH) * 1.28, pal.divine, auraStrength * 0.65);

  for (let y = y0; y <= y1; y++) {
    const ny = (y - cy) / effH;
    if (ny < -1 || ny > 1) continue;
    if (ny < revealLimitY) continue;
    const matFeather = clamp((ny - revealLimitY) / 0.20);

    const maxNx = shieldHalfWidthAt(ny);
    if (maxNx <= 0.01) continue;

    // 2x2 quantized texture coordinate for crisp chunky pixel-art hammered metal
    const qy = (y >> 1) * 73;

    for (let x = x0; x <= x1; x++) {
      const nx = (x - cx) / effW;
      const absNx = Math.abs(nx);
      if (absNx > maxNx) continue;

      const alpha = matFeather * fadeOut;
      if (alpha < 0.96 && alpha <= BAYER4[((y & 3) << 2) | (x & 3)]) continue;

      const qx = x >> 1;
      const hammerGrain = randHash(cfg.seed + qx * 31 + qy) * 0.24 - 0.12;
      const bayer = BAYER4[((y & 3) << 2) | (x & 3)];

      const edgeDist = Math.min(maxNx - absNx, 1 - Math.abs(ny));
      const isOutline = edgeDist < 0.028;
      const isOuterTrim = edgeDist >= 0.028 && edgeDist < 0.145;
      const isBevelGroove = edgeDist >= 0.145 && edgeDist < 0.175;
      const isInnerTrim = edgeDist >= 0.175 && edgeDist < 0.22;

      // Rivet studs spaced cleanly around the antique-gold rim
      const rivetSpacing = Math.abs(((ny * 8.5) % 1 + 1) % 1 - 0.5) < 0.14;
      const isRivet = isOuterTrim && Math.abs(edgeDist - 0.085) < 0.024 && rivetSpacing;

      // Central sacred cross + glowing sun-boss hub
      const crossVert = absNx < 0.115 && ny > -0.64 && ny < 0.66;
      const crossHoriz = Math.abs(ny + 0.12) < 0.098 && absNx < 0.54;
      const isCross = crossVert || crossHoriz;
      const crossEdge =
        isCross &&
        ((crossVert && absNx > 0.088) ||
          (crossHoriz && Math.abs(ny + 0.12) > 0.072));
      const isCrossCore =
        (absNx < 0.052 && ny > -0.56 && ny < 0.58) ||
        (Math.abs(ny + 0.12) < 0.042 && absNx < 0.45);
      const bossDist = Math.hypot(nx * 1.1, (ny + 0.12) * 1.35);
      const isSunBoss = bossDist < 0.17;

      // Engraved Gothic diamond & sunburst filigree inside the four armored quadrants
      const qfx = Math.abs(absNx - 0.41);
      const qfy = Math.abs(Math.abs(ny + 0.12) - 0.34);
      const isFiligree = Math.abs(qfx + qfy - 0.15) < 0.022 && absNx < maxNx - 0.23;

      // Subtle veteran battle-wear scratch marks across the dark bronze plate
      const scratchVal = Math.abs((nx * 1.7 + ny * 0.85) - 0.38);
      const isScratch = !isCross && !isOuterTrim && scratchVal < 0.009 && ny > -0.25 && ny < 0.35;

      // Diagonal animated metallic sheen sweep
      const sheenDist = Math.abs(nx * 0.7 + ny * 0.5 - sheenPhase);
      const sheen = sheenDist < 0.16 ? Math.pow(1 - sheenDist / 0.16, 2) * 0.55 : 0;

      // Directional 3D curved-shield bevel lighting + hammered grain
      const lightBias = clamp(0.56 - nx * 0.48 - ny * 0.20 + yaw * 0.55 + hammerGrain + sheen);

      let col: number;
      let lightK = 0;

      if (isOutline) {
        col = pal.dark;
      } else if (isSunBoss) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 6.5);
        col = bossDist < 0.08 ? pal.peak : bossDist < 0.13 ? pal.divine : pal.metal;
        lightK = (0.45 + chargeLevel * 0.5 + pulse * 0.15) * cfg.divineGlow;
      } else if (isCrossCore) {
        // Animated energy pulse flowing outward along the cross arms
        const vein = 0.5 + 0.5 * Math.sin(bossDist * 18 - time * 9);
        col = mixU32(pal.divine, pal.peak, clamp(0.35 + chargeLevel * 0.5 + vein * 0.25));
        lightK = (0.38 + chargeLevel * 0.55 + vein * 0.18) * cfg.divineGlow;
      } else if (isCross) {
        col = crossEdge ? pal.gold : mixU32(pal.metal, pal.divine, 0.35 + chargeLevel * 0.55);
        lightK = (0.18 + chargeLevel * 0.42) * cfg.divineGlow;
      } else if (isRivet) {
        col = lightBias > 0.45 ? pal.peak : pal.divine;
        lightK = 0.35;
      } else if (isOuterTrim) {
        // Beveled antique-gold forged rim with dithered highlight bands
        if (lightBias > 0.68 + bayer * 0.14) col = pal.radiant;
        else if (lightBias > 0.46 + bayer * 0.14) col = pal.metal;
        else if (lightBias > 0.28 + bayer * 0.12) col = pal.gold;
        else col = pal.bronze;
        lightK = (lightBias > 0.66 ? 0.28 : 0.08) + chargeLevel * 0.2 + sheen * 0.4;
      } else if (isBevelGroove) {
        col = pal.dark;
      } else if (isInnerTrim) {
        col = lightBias > 0.5 ? pal.metal : pal.gold;
        lightK = 0.12 + chargeLevel * 0.25;
      } else if (isFiligree) {
        col = mixU32(pal.gold, pal.divine, 0.35 + chargeLevel * 0.65);
        lightK = (0.14 + chargeLevel * 0.45) * cfg.divineGlow;
      } else if (isScratch) {
        col = pal.metal;
        lightK = 0.12;
      } else {
        // Hammered dark-bronze & aged iron shield plate with Bayer-dithered shading
        if (lightBias > 0.72 + bayer * 0.15) col = pal.gold;
        else if (lightBias > 0.48 + bayer * 0.15) col = pal.bronze;
        else if (lightBias > 0.26 + bayer * 0.14) col = pal.stone;
        else col = pal.dark;
        lightK = sheen * 0.35;
      }

      putPixel(surface, x, y, col, 1);
      if (lightK > 0.04) {
        addLight(surface, x, y, pal.divine, lightK * alpha);
      }
    }
  }

  const crestY = cy - effH * 0.12;
  if (chargeLevel > 0.05) {
    const arm = (10 + chargeLevel * 22) * cfg.shieldScale;
    drawLine(surface, cx - arm, crestY, cx + arm, crestY, pal.peak, 1, chargeLevel * fadeOut);
    drawLine(surface, cx, crestY - arm, cx, crestY + arm, pal.peak, 1, chargeLevel * fadeOut);
    addRadialGlow(surface, cx, crestY, 26 + chargeLevel * 28, pal.radiant, chargeLevel * 0.78 * fadeOut);
  }

  return { cx, cy, halfW: effW, halfH: effH };
}
