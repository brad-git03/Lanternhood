// Magical Seed Generator (Phase 1 Sleeping Seed & Phase 2 Awakening of Life).
// Renders an organic sculpted dark-bark seed with golden-green inner life glow,
// descending to the ground, splitting its shell, sprouting a curved green stem,
// unfolding two young leaves, and awakening nearby grass blades & pollen.

import { clamp, easeInOutCubic, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { DruidConfig, DruidPaletteU32 } from './druidConfig';

export function renderMagicalSeed(
  surface: PixelSurface,
  time: number,
  p1End: number,
  p2End: number,
  cfg: DruidConfig,
  pal: DruidPaletteU32,
): void {
  if (time > p2End + 0.35) return;
  const { w, h } = surface;
  const minDim = Math.min(w, h);
  const s = (minDim / 360) * 1.18 * cfg.seedScale;
  const fadeOut = time <= p2End ? 1 : clamp(1 - (time - p2End) / 0.35);

  const p1T = clamp(time / Math.max(0.1, p1End));
  const p2T = time <= p1End ? 0 : clamp((time - p1End) / Math.max(0.1, p2End - p1End));

  // Phase 1: Gently rotates & descends from center (0.44h) to ground bed (0.72h)
  const cx = w * 0.5;
  const groundY = h * 0.72;
  const cy = h * 0.44 + easeInOutCubic(p1T) * (groundY - h * 0.44);
  const tilt = (1 - p1T) * Math.sin(time * 3.2) * 0.22;

  // Phase 2: Shell splits open (0..0.42), young stem rises (0.20..0.85), two leaves unfold (0.48..1.0)
  const splitT = easeOutCubic(clamp(p2T / 0.42));
  const stemT = easeOutCubic(clamp((p2T - 0.16) / 0.62));
  const leafT = easeOutCubic(clamp((p2T - 0.44) / 0.48));

  // 1. Soft restorative ground pulse upon settling at p1End
  if (p2T > 0 && p2T < 0.55) {
    const pu = p2T / 0.55;
    const rx = (10 + easeOutCubic(pu) * 76) * s;
    const ry = rx * 0.30;
    const pa = (1 - pu) * 0.78 * fadeOut;
    const steps = 40;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const px = Math.round(cx + Math.cos(a) * rx);
      const py = Math.round(groundY + 6 * s + Math.sin(a) * ry);
      putPixel(surface, px, py, pal.nature, pa);
      addLight(surface, px, py, pal.sunlight, pa * 0.5);
    }
  }

  // 2. Small blades of fresh grass awakening around the settling seed (Phase 2)
  if (p2T > 0.15) {
    const gT = easeOutCubic(clamp((p2T - 0.15) / 0.65));
    const grassCount = 14;
    for (let i = 0; i < grassCount; i++) {
      const off = (randHash(cfg.seed + 101 + i * 29) - 0.5) * 110 * s;
      const gh = (6 + randHash(cfg.seed + 101 + i * 47) * 12) * s * gT;
      const sway = Math.sin(time * 3 + i) * 2.5 * s;
      const gx = cx + off;
      const gy = groundY + 7 * s;
      drawLine(surface, gx, gy, gx + sway, gy - gh, i % 2 === 0 ? pal.foliage : pal.forest, 1, fadeOut * 0.9);
      if (i % 4 === 0 && gT > 0.6) {
        putPixel(surface, gx + sway, gy - gh - 1, pal.sunlight, fadeOut);
      }
    }
  }

  // 3. Sculpted organic dark-bark seed pod (splits into left & right halves during germination!)
  const rx = 8.5 * s;
  const ry = 11.5 * s;
  const cos = Math.cos(tilt);

  // Warm golden-green core glow shining from inside the splitting seed
  addRadialGlow(surface, cx, cy, (24 + splitT * 18) * s, pal.nature, (0.48 + splitT * 0.35) * fadeOut);

  for (const side of [-1, 1] as const) {
    const openShift = side * splitT * 4.5 * s;
    const halfTilt = tilt + side * splitT * 0.38;
    const hc = Math.cos(halfTilt);
    const hs = Math.sin(halfTilt);

    for (let ly = Math.floor(-ry); ly <= Math.ceil(ry); ly++) {
      const ny = ly / ry;
      // Tapered teardrop seed profile (pointed top, rounded base)
      const maxNx = Math.sqrt(Math.max(0, 1 - ny * ny)) * (ny < 0 ? 1 + ny * 0.38 : 1);
      for (let lx = Math.floor(-rx); lx <= Math.ceil(rx); lx++) {
        const nx = lx / rx;
        if (Math.abs(nx) > maxNx) continue;
        if (side === -1 && lx > 0) continue;
        if (side === 1 && lx < 0) continue;

        const sx = Math.round(cx + openShift + lx * hc - ly * hs);
        const sy = Math.round(cy + lx * hs + ly * hc);
        const isRim = Math.abs(nx) > maxNx - 0.22 || Math.abs(ny) > 0.85;
        const isSeam = Math.abs(lx) <= 1.5;

        let col: number;
        if (isSeam) {
          col = mixU32(pal.nature, pal.sunlight, 0.55 + splitT * 0.45);
          addLight(surface, sx, sy, pal.sunlight, (0.55 + splitT * 0.4) * fadeOut);
        } else if (isRim) {
          col = pal.dark;
        } else {
          col = nx < 0 ? mixU32(pal.bark, pal.sunlight, 0.22) : pal.bark;
        }
        putPixel(surface, sx, sy, col, fadeOut);
      }
    }
  }

  // 4. Young curved green stem + two unfolding sprout leaves (Phase 2)
  if (stemT > 0.02) {
    const stemH = 38 * s * stemT;
    const segs = 10;
    let prevX = cx;
    let prevY = cy - 4 * s;
    for (let i = 1; i <= segs; i++) {
      const u = i / segs;
      const sx = cx + Math.sin(u * Math.PI * 0.9) * 5 * s * cos - Math.sin(time * 2.5) * 1.5 * u;
      const sy = cy - 4 * s - u * stemH;
      drawLine(surface, prevX, prevY, sx, sy, u > 0.5 ? pal.nature : pal.foliage, Math.max(1, Math.round(2.4 * s * (1 - u * 0.45))), fadeOut);
      addLight(surface, sx, sy, pal.nature, 0.32 * fadeOut);
      prevX = sx;
      prevY = sy;
    }

    // Two fresh young sprout leaves unfolding gracefully from the stem tip
    if (leafT > 0.04) {
      for (const side of [-1, 1] as const) {
        const len = 14 * s * leafT;
        const ang = -Math.PI * 0.5 + side * (0.35 + leafT * 0.65);
        const tipX = prevX + Math.cos(ang) * len;
        const tipY = prevY + Math.sin(ang) * len;
        drawLine(surface, prevX, prevY, tipX, tipY, pal.foliage, Math.max(2, Math.round(3.5 * s * leafT)), fadeOut);
        drawLine(surface, prevX, prevY - 1, tipX, tipY - 1, pal.highlight, 1, fadeOut);
        addLight(surface, tipX, tipY, pal.sunlight, 0.45 * fadeOut);
      }
    }
  }

  // 5. Floating golden pollen around the awakening seed
  const pCount = cfg.quality === 'low' ? 6 : 12;
  for (let i = 0; i < pCount; i++) {
    const ang = randHash(cfg.seed + 300 + i * 23) * Math.PI * 2 + time * 1.1;
    const rad = (12 + randHash(cfg.seed + 300 + i * 41) * 26) * s;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad * 0.7 - (time * 12) % 24;
    putPixel(surface, px, py, i % 2 === 0 ? pal.sunlight : pal.highlight, fadeOut * 0.85);
    addLight(surface, px, py, pal.sunlight, 0.4 * fadeOut);
  }
}
