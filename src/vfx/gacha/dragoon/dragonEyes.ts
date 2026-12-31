// Effect A: Draconic Eye Generator (Phase 2 — Eyes of the Ancient).
// Two gigantic bilateral fierce reptilian dragon eyes (\  /) slowly opening in the darkness:
//   - Inner corners dip sharply toward the snout bridge, outer brow corners sweep high
//   - Truly vertical razor-sharp slit pupils with specular catchlight glint
//   - Pixelated radial iris fibers + heavy upper eyelid shadow
//   - Overlapping pixelated dark dragon scales along the brow ridge and snout bridge catching orange rim light

import { clamp, easeInOutCubic, easeOutCubic, fbm2D, randHash } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  BAYER4,
  drawShockwaveRing,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledDragoonPalette } from './dragoonConfig';

export interface DragonEyesParams {
  /** 0..1 across Phase 2 (Eyes of the Ancient). */
  progress: number;
  /** Eye size multiplier. */
  eyeSize: number;
  /** Awakening speed multiplier. */
  awakenSpeed: number;
  /** Current timestamp for subtle iris flicker & ember drift. */
  time: number;
  /** Deterministic seed. */
  seed: number;
}

export function renderDragonEyes(
  surface: PixelSurface,
  palette: CompiledDragoonPalette,
  p: DragonEyesParams,
): void {
  const prog = clamp(p.progress * clamp(p.awakenSpeed, 0.5, 1.8));
  if (prog <= 0.005) return;

  const w = surface.w;
  const h = surface.h;
  const cx = w * 0.5;
  const cy = h * 0.48;
  const minDim = Math.min(w, h);

  const fade = prog < 0.14 ? prog / 0.14 : prog > 0.86 ? (1 - prog) / 0.14 : 1;
  if (fade <= 0.02) return;

  const lidOpen = easeInOutCubic(clamp((prog - 0.08) / 0.44));
  const intensity = 0.35 + 0.65 * easeOutCubic(clamp((prog - 0.18) / 0.55));
  const pulseT = clamp((prog - 0.62) / 0.34);

  const eyeW = minDim * 0.24 * clamp(p.eyeSize, 0.5, 1.5);
  const eyeH = eyeW * 0.46;
  // Clean armored snout-bridge spacing between the two eyes (adapts cleanly to portrait/landscape)
  const eyeOffsetX = Math.min(w * 0.28, eyeW * 1.32);

  const colBuf = surface.color;
  const lightBuf = surface.light;
  const fireR = palette.dragonfire & 255;
  const fireG = (palette.dragonfire >>> 8) & 255;
  const fireB = (palette.dragonfire >>> 16) & 255;

  // 1. Subtle dark armored snout-bridge scales between the eyes so they feel embedded in a real dragon face
  const bridgeRx = eyeOffsetX * 1.65;
  const bridgeRy = eyeH * 2.25;
  const bx0 = Math.max(0, Math.floor(cx - bridgeRx));
  const bx1 = Math.min(w - 1, Math.ceil(cx + bridgeRx));
  const by0 = Math.max(0, Math.floor(cy - bridgeRy));
  const by1 = Math.min(h - 1, Math.ceil(cy + bridgeRy));
  const scaleSize = Math.max(5, Math.round(minDim * 0.024));

  for (let y = by0; y <= by1; y++) {
    const row = y * w;
    const bayerRow = (y & 3) << 2;
    const py = Math.floor(y / 2) * 2; // 2x2 pixel-art texel snap for chunky realism
    for (let x = bx0; x <= bx1; x++) {
      const px = Math.floor(x / 2) * 2;
      const distL = Math.hypot((px - (cx - eyeOffsetX)) / (eyeW * 1.35), (py - cy) / (eyeH * 1.85));
      const distR = Math.hypot((px - (cx + eyeOffsetX)) / (eyeW * 1.35), (py - cy) / (eyeH * 1.85));
      const nearest = Math.min(distL, distR);
      if (nearest > 1.35) continue;

      const falloff = clamp(1 - (nearest - 0.55) / 0.8);
      if (falloff <= 0.05) continue;

      // Overlapping staggered hexagonal/diamond dragon scale grid
      const sy = py / scaleSize;
      const rowIdx = Math.floor(sy);
      const sx = px / scaleSize + (rowIdx & 1) * 0.5;
      const fx = sx - Math.floor(sx) - 0.5;
      const fy = sy - Math.floor(sy) - 0.5;
      const cellDist = Math.hypot(fx * 1.15, fy * 1.25);

      const scaleFade = falloff * fade * (0.45 + 0.55 * lidOpen);
      if (scaleFade <= BAYER4[bayerRow | (x & 3)]) continue;

      // Scale rim catches warm orange-red light from the nearby glowing eye!
      if (cellDist > 0.44 && cellDist < 0.56) {
        const rimHeat = falloff * intensity;
        colBuf[row + x] = rimHeat > 0.62 ? palette.emberShadow : palette.draconicRed;
      } else if (cellDist <= 0.44) {
        const grain = randHash(Math.floor(sx), rowIdx, p.seed + 19);
        colBuf[row + x] = grain > 0.72 && falloff > 0.5 ? palette.volcanicBg : palette.darkness;
      }
    }
  }

  // 2. Render both fierce eyes:
  //    Left eye (side = -1): outer left high, inner right low  ->  \
  //    Right eye (side = +1): inner left low, outer right high ->   /
  for (const side of [-1, 1] as const) {
    const ex = cx + side * eyeOffsetX;
    const ey = cy;
    // POSITIVE side * 0.25 tilts left eye clockwise (\) and right eye counter-clockwise (/)!
    const slant = side * 0.25;
    const cos = Math.cos(slant);
    const sin = Math.sin(slant);

    addRadialGlow(surface, ex, ey, eyeW * (0.95 + 0.45 * lidOpen), palette.dragonfire, 0.55 * intensity * fade);

    const pad = Math.ceil(eyeW * 1.3);
    const x0 = Math.max(0, Math.floor(ex - pad));
    const x1 = Math.min(w - 1, Math.ceil(ex + pad));
    const y0 = Math.max(0, Math.floor(ey - pad * 0.75));
    const y1 = Math.min(h - 1, Math.ceil(ey + pad * 0.75));

    for (let y = y0; y <= y1; y++) {
      const row = y * w;
      const bayerRow = (y & 3) << 2;
      // Snap texture sampling to 2x2 pixel blocks for authentic HD pixel-art texture
      const ty = Math.floor(y / 2) * 2;
      for (let x = x0; x <= x1; x++) {
        const tx = Math.floor(x / 2) * 2;
        const dx = x - ex;
        const dy = y - ey;

        // Rotate into fierce slanted eye coordinates:
        // Screen-space rotation by `slant`: for side=-1 (slant=-0.25), lx<0 (outer) maps up (ly<0)
        // Wait: to lift outer corner (dx < 0 for side=-1 -> dy < 0), we want ly = (dx * sin + dy * cos)
        // Let's verify: when side = -1, slant = +0.25 (sin > 0):
        //   At outer left (dx = -eyeW, dy = -0.25*eyeW):
        //   ly_check = dx * (-sin) + dy * cos -> (-eyeW)*(-0.25) + (-0.25*eyeW)*1 = 0!
        //   So using (dx * cos + dy * sin, -dx * sin + dy * cos) with slant = -side * 0.25:
        //   For side = -1, outer left (dx < 0) has center at dy = -0.25 * eyeW (HIGH!)
        //   and inner right (dx > 0) has center at dy = +0.25 * eyeW (LOW toward snout!).
        const lx = (dx * cos - dy * sin) / eyeW;
        const ly = (dx * sin + dy * cos) / eyeH;

        const absX = Math.abs(lx);
        if (absX > 1.24 || Math.abs(ly) > 1.6) continue;

        // Fierce angular reptilian eyelid shape: sharper pointed inner snout corner, heavy curved upper brow
        const upperLid = Math.max(0, 1 - absX * absX) * (0.10 + 0.84 * lidOpen) * (1 - 0.12 * (lx * side));
        const lowerLid = Math.max(0, 1 - absX * absX) * (0.12 + 0.90 * lidOpen);
        const bayer = BAYER4[bayerRow | (x & 3)];

        // Heavy dark-crimson scaly eyelid rim right outside the eye opening
        if (ly < -upperLid || ly > lowerLid) {
          const rimDist = ly < -upperLid ? -upperLid - ly : ly - lowerLid;
          if (absX < 1.12 && rimDist < 0.36) {
            const rimTex = fbm2D(tx * 0.16, ty * 0.16, p.seed + 53, 2);
            if (rimDist < 0.14) {
              if (fade > bayer) colBuf[row + x] = palette.darkness;
            } else if (rimTex > 0.05 && (1 - rimDist / 0.36) * fade > bayer) {
              colBuf[row + x] = rimDist < 0.24 ? palette.draconicRed : palette.volcanicBg;
            }
          }
          continue;
        }

        if (fade < 1 && fade <= bayer) continue;

        // Truly vertical slit pupil in screen space (stays razor-vertical even though the eye is fiercely slanted!)
        const pnx = dx / (eyeW * 0.92);
        const pny = dy / (eyeH * 0.92);
        const slitHalfW = 0.088 * (1 - 0.24 * intensity) * Math.max(0, 1 - pny * pny * 0.82);
        const isPupil = Math.abs(pnx) < slitHalfW && Math.abs(pny) < 0.92 * lidOpen;

        // Crisp bright pixel specular catchlight reflection on upper-left of each iris
        const catchDx = (dx + eyeW * 0.22) / (eyeW * 0.12);
        const catchDy = (dy + eyeH * 0.24) / (eyeH * 0.18);
        const isCatchlight = catchDx * catchDx + catchDy * catchDy < 0.65 && lidOpen > 0.45;

        let col: number;
        let lk = 0;

        if (isCatchlight) {
          col = palette.peakImpact;
          lk = 0.9;
        } else if (isPupil) {
          // Deep pitch-black slit pupil with thin molten rim
          col = Math.abs(pnx) > slitHalfW * 0.78 ? palette.draconicRed : palette.darkness;
        } else {
          // Pixelated radial reptilian iris fibers (sampled on 2x2 texel grid!)
          const tdx = tx - ex;
          const tdy = ty - ey;
          const irisAngle = Math.atan2(tdy, tdx);
          const irisDist = Math.hypot(tdx / eyeW, tdy / eyeH);

          // Radial striated fiber texture + fine pixelated organic turbulence
          const fibers =
            Math.sin(irisAngle * 22 + fbm2D(tdx * 0.08, tdy * 0.08, p.seed + 7, 2) * 3.2) * 0.5 + 0.5;
          const grain = fbm2D(tdx * 0.14, tdy * 0.14 + p.time * 0.6, p.seed + 91, 2);

          // Heavy upper eyelid casts a dramatic dark crimson shadow over the top 25% of the eyeball!
          const lidShadow = ly < -upperLid * 0.58 ? clamp((-ly - upperLid * 0.58) / (upperLid * 0.42)) : 0;
          const heat = clamp(
            (1 - irisDist * 0.78) * intensity +
              (fibers - 0.5) * 0.26 +
              grain * 0.18 -
              lidShadow * 0.52,
          );

          // Quantized pixel-art color banding with subtle Bayer dither between bands
          const band = heat + (bayer - 0.5) * 0.09;
          if (lidShadow > 0.72 || irisDist > 0.96) {
            col = palette.draconicRed;
          } else if (band > 0.80) {
            col = palette.peakImpact;
            lk = 0.85;
          } else if (band > 0.62) {
            col = palette.energyHighlight;
            lk = 0.65;
          } else if (band > 0.42) {
            col = palette.goldenFlame;
            lk = 0.48;
          } else if (band > 0.24) {
            col = palette.dragonfire;
            lk = 0.30;
          } else {
            col = palette.emberShadow;
            lk = 0.12;
          }
        }

        const idx = row + x;
        colBuf[idx] = col;
        if (lk > 0.01) {
          const k = lk * fade;
          const l = lightBuf[idx];
          const lr = Math.min(255, (l & 255) + fireR * k) | 0;
          const lg = Math.min(255, ((l >>> 8) & 255) + fireG * k) | 0;
          const lb = Math.min(255, ((l >>> 16) & 255) + fireB * k) | 0;
          lightBuf[idx] = (255 << 24) | (lb << 16) | (lg << 8) | lr;
        }
      }
    }
  }

  // 3. Draconic awakening pulse & powerful exhalation pushing embers outward from center
  if (pulseT > 0.02 && pulseT < 0.98) {
    const r = minDim * (0.18 + 0.75 * easeOutCubic(pulseT));
    const pFade = (1 - pulseT) * fade;
    drawShockwaveRing(
      surface,
      cx,
      cy,
      r,
      4 + 8 * pFade,
      palette.emberShadow,
      palette.goldenFlame,
      pFade * 0.65,
      0.5 * pFade,
    );

    for (let i = 0; i < 24; i++) {
      const a = randHash(p.seed, i, 7) * Math.PI * 2;
      const dist = r * (0.55 + 0.55 * randHash(p.seed, i, 11));
      const px = cx + Math.cos(a) * dist;
      const py = cy + Math.sin(a) * dist;
      putPixel(surface, px, py, i % 2 === 0 ? palette.goldenFlame : palette.dragonfire, pFade);
      addLight(surface, px, py, palette.dragonfire, 0.45 * pFade);
    }
  }
}
