// Effect D: Spectral Death Scythe Manifestation (Phase 3 & Phase 4 windup).
// Materializes a gigantic, oversized dark metallic crescent scythe emerging from behind
// the Black Eclipse, inspired by Lanternhood's Reaper crescent scythe silhouette.

import { clamp, easeInOutCubic, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  BAYER4,
  drawPixelLine,
  drawSparkle,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledReaperPalette } from './reaperConfig';

export interface SpectralScytheParams {
  cx: number;
  cy: number;
  /** Scale multiplier (1.0 fills a dominant portion of the viewport). */
  size: number;
  /** 0..1 progressive manifestation across Phase 3. */
  manifest: number;
  /** 0..1 attack windup pull-back during Phase 4 (The Last Moment). */
  windup: number;
  /** Base attack angle offset in radians. */
  attackAngle: number;
  /** Current timestamp for spectral flames & flowing energy. */
  time: number;
  /** Glow multiplier. */
  glowIntensity: number;
  /** Deterministic seed. */
  seed: number;
}

/** Rasterize a filled pixel polygon into color + optional light buffer with Bayer fade. */
function fillPixelPoly(
  s: PixelSurface,
  pts: readonly [number, number][],
  fillFn: (x: number, y: number, minX: number, maxX: number, minY: number, maxY: number) => {
    c: number;
    a: number;
    l?: number;
    lk?: number;
  } | null,
): void {
  let minX = s.w - 1;
  let maxX = 0;
  let minY = s.h - 1;
  let maxY = 0;
  for (let i = 0; i < pts.length; i++) {
    const [px, py] = pts[i];
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  const x0 = Math.max(0, Math.floor(minX));
  const x1 = Math.min(s.w - 1, Math.ceil(maxX));
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(s.h - 1, Math.ceil(maxY));
  const n = pts.length;

  for (let y = y0; y <= y1; y++) {
    const py = y + 0.5;
    const xs: number[] = [];
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      if ((yi <= py && yj > py) || (yj <= py && yi > py)) {
        xs.push(xi + ((py - yi) / (yj - yi)) * (xj - xi));
      }
    }
    if (xs.length < 2) continue;
    xs.sort((a, b) => a - b);
    const bayerRow = (y & 3) << 2;
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const sx0 = Math.max(x0, Math.ceil(xs[k] - 0.5));
      const sx1 = Math.min(x1, Math.floor(xs[k + 1] - 0.5));
      for (let x = sx0; x <= sx1; x++) {
        const res = fillFn(x, y, minX, maxX, minY, maxY);
        if (!res || res.a <= 0) continue;
        if (res.a < 1 && res.a <= BAYER4[bayerRow | (x & 3)]) continue;
        s.color[y * s.w + x] = res.c;
        if (res.l && res.lk && res.lk > 0.01) {
          addLight(s, x, y, res.l, res.lk);
        }
      }
    }
  }
}

export function renderSpectralScythe(
  surface: PixelSurface,
  palette: CompiledReaperPalette,
  p: SpectralScytheParams,
): void {
  const manifest = clamp(p.manifest);
  if (manifest <= 0.005) return;

  const minDim = Math.min(surface.w, surface.h);
  const scale = (minDim / 360) * clamp(p.size, 0.5, 1.6);
  const wind = easeInOutCubic(clamp(p.windup));
  const glow = clamp(p.glowIntensity, 0.2, 1.8);

  // Construction stages:
  // 1. Dark energy gathers near upper eclipse rim (0.00..0.22)
  const gatherT = easeOutCubic(clamp(manifest / 0.22));
  // 2. Long shaft manifests from shadow particles (0.12..0.46)
  const shaftT = easeOutCubic(clamp((manifest - 0.12) / 0.34));
  // 3. Curved crescent blade manifests from collar to razor tip (0.36..0.76)
  const bladeT = easeOutCubic(clamp((manifest - 0.36) / 0.40));
  // 4. Spectral energy wave travels along weapon (0.52..0.90)
  const waveT = clamp((manifest - 0.52) / 0.38);
  // 5. Blade cutting edge ignites (0.64..1.00 + windup boost)
  const edgeIgnite = clamp((manifest - 0.64) / 0.36) * 0.7 + wind * 0.55;

  // Transform pivot: centered-left over the eclipse so the huge crescent blade sweeps across
  // the viewport without clipping its tip off-screen on Desktop 16:9 or Mobile 9:16
  const pivotX = p.cx + (-26 + 22 * wind) * scale;
  const pivotY = p.cy - (22 + 12 * wind) * scale;
  const rot = p.attackAngle + 0.16 * (1 - manifest) + 0.24 * wind;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);

  const toWorld = (lx: number, ly: number): [number, number] => [
    pivotX + (lx * cos - ly * sin) * scale,
    pivotY + (lx * sin + ly * cos) * scale,
  ];

  // Stage 1: Gathering dark-violet energy vortex at the scythe head collar
  if (gatherT > 0.01 && manifest < 0.75) {
    const [gx, gy] = toWorld(0, 0);
    const fade = manifest < 0.45 ? gatherT : 1 - (manifest - 0.45) / 0.3;
    addRadialGlow(surface, gx, gy, 34 * scale * gatherT, palette.reaperEnergy, 0.55 * fade * glow);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + p.time * 2.4;
      const dist = (48 * (1 - gatherT * 0.75) + randHash(p.seed, i, 2) * 14) * scale;
      const px = gx + Math.cos(a) * dist;
      const py = gy + Math.sin(a) * dist;
      putPixel(surface, px, py, i % 2 === 0 ? palette.dimEdge : palette.absDark, fade * 0.85);
      if (i % 2 === 0) addLight(surface, px, py, palette.reaperEnergy, 0.35 * fade * glow);
    }
  }

  // Stage 2: Long metallic scythe shaft (extends diagonally down-left & up-right past collar)
  if (shaftT > 0.01) {
    const topEnd = -26 * shaftT;
    const botEnd = 248 * shaftT;
    const halfW = 5.5;
    const shaftPoly: [number, number][] = [
      toWorld(-halfW * 0.8, topEnd),
      toWorld(halfW * 0.8, topEnd),
      toWorld(halfW, botEnd),
      toWorld(-halfW, botEnd),
    ];

    fillPixelPoly(surface, shaftPoly, (x, y) => {
      // Subtle specular metallic sheen along shaft + traveling energy pulse
      const h = randHash(x, y, p.seed + 19);
      const pulse =
        waveT > 0 && waveT < 1
          ? Math.exp(-Math.pow((y - (pivotY + (1 - waveT) * 180 * scale)) / (26 * scale), 2))
          : 0;
      const c =
        pulse > 0.45
          ? palette.dimEdge
          : h > 0.72
            ? palette.deepVoid
            : palette.absDark;
      return {
        c,
        a: clamp(shaftT * 1.25),
        l: pulse > 0.3 ? palette.reaperEnergy : undefined,
        lk: pulse * 0.45 * glow,
      };
    });

    // Rim outlines on both sides of the shaft
    const [s0x, s0y] = toWorld(-halfW, topEnd);
    const [s1x, s1y] = toWorld(-halfW, botEnd);
    const [s2x, s2y] = toWorld(halfW, topEnd);
    const [s3x, s3y] = toWorld(halfW, botEnd);
    drawPixelLine(surface, s0x, s0y, s1x, s1y, palette.darkSpectral, 0.9, palette.reaperEnergy, 0.18 * glow);
    drawPixelLine(surface, s2x, s2y, s3x, s3y, palette.reaperEnergy, 0.85, palette.dimEdge, 0.24 * glow);

    // Ornate scythe collar / joint spike where blade meets shaft
    const collarPoly: [number, number][] = [
      toWorld(-14, -10),
      toWorld(16, -14),
      toWorld(20, 6),
      toWorld(-12, 12),
    ];
    fillPixelPoly(surface, collarPoly, () => ({
      c: palette.shadowBg,
      a: shaftT,
    }));
  }

  // Stage 3–5: Huge sweeping crescent scythe blade!
  if (bladeT > 0.01) {
    // Parametric crescent blade: outer spine arc + inner razor cutting edge arc
    const segs = 22;
    const maxSegs = Math.max(2, Math.round(segs * bladeT));
    const outerPts: [number, number][] = [];
    const innerPts: [number, number][] = [];

    for (let i = 0; i <= maxSegs; i++) {
      const u = i / segs; // 0 at collar -> 1 at razor tip
      // Wide sweeping crescent arching dramatically over the Black Eclipse
      const sweepA = -Math.PI * 0.66 + u * Math.PI * 0.86;
      const outerR = 126 + Math.sin(u * Math.PI) * 16;
      // Bold, menacing crescent blade tapering cleanly to a needle tip at u = 1
      const thickness = (44 * (1 - u * 0.86) + 3) * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.82 + 0.18);
      const innerR = outerR - thickness;

      // Center of the crescent curvature sits below-right of the collar
      const arcCx = 46;
      const arcCy = 86;
      const ox = arcCx + Math.cos(sweepA) * outerR;
      const oy = arcCy + Math.sin(sweepA) * outerR;
      const ix = arcCx + Math.cos(sweepA) * innerR;
      const iy = arcCy + Math.sin(sweepA) * innerR;

      outerPts.push(toWorld(ox, oy));
      innerPts.push(toWorld(ix, iy));
    }

    const bladePoly: [number, number][] = [...outerPts, ...innerPts.slice().reverse()];

    // Fill dark spectral metallic silhouette of the crescent blade with subtle violet sheen
    fillPixelPoly(surface, bladePoly, (x, y) => {
      const grain = randHash(x, y, p.seed + 77);
      const c = grain > 0.72 ? palette.darkSpectral : grain > 0.38 ? palette.deepVoid : palette.shadowBg;
      return {
        c,
        a: clamp(bladeT * 1.3),
        l: grain > 0.78 ? palette.reaperEnergy : undefined,
        lk: grain > 0.78 ? 0.16 * glow : 0,
      };
    });

    // Glowing spectral outer spine rim
    for (let i = 1; i < outerPts.length; i++) {
      drawPixelLine(
        surface,
        outerPts[i - 1][0],
        outerPts[i - 1][1],
        outerPts[i][0],
        outerPts[i][1],
        palette.reaperEnergy,
        0.95,
        palette.dimEdge,
        0.34 * glow,
      );
    }

    // Glowing violet -> spectral white razor cutting edge along the inner arc!
    const edgeGlow = (0.48 + 0.95 * edgeIgnite) * glow;
    for (let i = 1; i < innerPts.length; i++) {
      const u = i / segs;
      const waveBoost =
        waveT > 0 && waveT < 1 ? Math.exp(-Math.pow((u - waveT) / 0.16, 2)) : 0;
      const hot = edgeIgnite > 0.45 || waveBoost > 0.45;
      const rimCol = hot ? palette.peakImpact : edgeIgnite > 0.2 ? palette.spectralLight : palette.dimEdge;

      const ox = outerPts[i][0];
      const oy = outerPts[i][1];
      const ix = innerPts[i][0];
      const iy = innerPts[i][1];
      const ixPrev = innerPts[i - 1][0];
      const iyPrev = innerPts[i - 1][1];
      const oxPrev = outerPts[i - 1][0];
      const oyPrev = outerPts[i - 1][1];

      // Broad glowing spectral bevel along the inner half of the blade
      drawPixelLine(
        surface,
        ixPrev + (oxPrev - ixPrev) * 0.34,
        iyPrev + (oyPrev - iyPrev) * 0.34,
        ix + (ox - ix) * 0.34,
        iy + (oy - iy) * 0.34,
        palette.reaperEnergy,
        0.92,
        palette.reaperEnergy,
        edgeGlow * 0.42,
      );
      drawPixelLine(
        surface,
        ixPrev + (oxPrev - ixPrev) * 0.16,
        iyPrev + (oyPrev - iyPrev) * 0.16,
        ix + (ox - ix) * 0.16,
        iy + (oy - iy) * 0.16,
        palette.dimEdge,
        0.96,
        palette.dimEdge,
        edgeGlow * 0.65,
      );

      // Razor-bright cutting edge
      drawPixelLine(
        surface,
        ixPrev,
        iyPrev,
        ix,
        iy,
        rimCol,
        1,
        palette.spectralLight,
        edgeGlow * (0.8 + 0.5 * waveBoost),
      );
    }

    // Gleaming star glint at the crescent tip during Phase 4 anticipation!
    const tip = outerPts[outerPts.length - 1];
    if (edgeIgnite > 0.2) {
      drawSparkle(
        surface,
        tip[0],
        tip[1],
        Math.round(3 + 5 * wind),
        palette.peakImpact,
        palette.dimEdge,
        (0.55 + 0.65 * wind) * glow,
      );
      addRadialGlow(
        surface,
        tip[0],
        tip[1],
        (16 + 24 * wind) * scale,
        palette.dimEdge,
        (0.35 + 0.55 * wind) * glow,
      );
    }

    // Stage 6: Pixelated spectral flames & shadow wisps drifting off the scythe blade
    const wispCount = 26;
    for (let i = 0; i < wispCount; i++) {
      const idx = Math.floor(randHash(p.seed, i, 31) * innerPts.length);
      if (idx >= innerPts.length) continue;
      const [bx, by] = innerPts[idx];
      const cycle = (p.time * 1.35 + randHash(p.seed, i, 47)) % 1;
      const wx = bx + (randHash(p.seed, i, 53) * 2 - 1) * 14 * cycle * scale;
      const wy = by - cycle * 26 * scale;
      const a = Math.sin(cycle * Math.PI) * 0.85 * bladeT;
      const col = cycle < 0.35 ? palette.dimEdge : cycle < 0.7 ? palette.reaperEnergy : palette.absDark;
      putPixel(surface, wx, wy, col, a);
      putPixel(surface, wx + 1, wy, col, a * 0.6);
      if (cycle < 0.5) addLight(surface, wx, wy, palette.reaperEnergy, 0.35 * a * glow);
    }
  }
}
