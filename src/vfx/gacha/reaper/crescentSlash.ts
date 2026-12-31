// Effect E: Crescent Slash Generator (Phase 5 — Reality Severance).
// Defines the shared quadratic-Bezier crescent slash geometry sweeping from upper-right
// through center to lower-left (extending beyond viewport bounds). Exports curve queries
// so DimensionalRupture cuts the screen along the EXACT same curved path.

import { clamp, easeOutCubic, easeOutQuad, fbm2D, randHash } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  BAYER4,
  drawPixelLine,
  drawShockwaveRing,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledReaperPalette } from './reaperConfig';

export interface SlashCurve {
  readonly p0x: number;
  readonly p0y: number;
  readonly p1x: number;
  readonly p1y: number;
  readonly p2x: number;
  readonly p2y: number;
  /** Pre-sampled polyline along the curve for fast closest-point & signed-distance queries. */
  readonly samples: readonly { x: number; y: number; tx: number; ty: number; nx: number; ny: number; u: number }[];
}

/**
 * Build the single colossal curved scythe slash path spanning upper-right -> center -> lower-left,
 * extending past viewport boundaries so the cut spans the entire screen on any aspect ratio.
 */
export function buildSlashCurve(
  width: number,
  height: number,
  curvature = 1.0,
  attackAngleOffset = 0,
): SlashCurve {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const diag = Math.hypot(width, height);
  const reach = diag * 0.66;

  // Default diagonal runs upper-right (-32 deg) -> lower-left (+148 deg)
  const baseAngle = Math.atan2(height * 0.72, -width * 0.88) + attackAngleOffset * 0.35;
  const dx = Math.cos(baseAngle);
  const dy = Math.sin(baseAngle);
  // Perpendicular normal pointing upper-left
  const nx = dy;
  const ny = -dx;

  const p0x = cx - dx * reach;
  const p0y = cy - dy * reach;
  const p2x = cx + dx * reach;
  const p2y = cy + dy * reach;

  // Wide crescent bow arching gracefully through the center
  const bow = Math.min(width, height) * 0.34 * clamp(curvature, 0.2, 2.0);
  const p1x = cx + nx * bow;
  const p1y = cy + ny * bow;

  const count = 48;
  const samples: { x: number; y: number; tx: number; ty: number; nx: number; ny: number; u: number }[] = [];
  for (let i = 0; i <= count; i++) {
    const u = i / count;
    const inv = 1 - u;
    const x = inv * inv * p0x + 2 * inv * u * p1x + u * u * p2x;
    const y = inv * inv * p0y + 2 * inv * u * p1y + u * u * p2y;
    const dtx = 2 * inv * (p1x - p0x) + 2 * u * (p2x - p1x);
    const dty = 2 * inv * (p1y - p0y) + 2 * u * (p2y - p1y);
    const tLen = Math.hypot(dtx, dty) || 1;
    const tx = dtx / tLen;
    const ty = dty / tLen;
    // Normal pointing to the upper-left side of the cut
    samples.push({ x, y, tx, ty, nx: ty, ny: -tx, u });
  }

  return { p0x, p0y, p1x, p1y, p2x, p2y, samples };
}

/** Evaluate point on the quadratic Bezier slash curve at u in [0, 1]. */
export function evalSlashPoint(c: SlashCurve, u: number): { x: number; y: number } {
  const inv = 1 - u;
  return {
    x: inv * inv * c.p0x + 2 * inv * u * c.p1x + u * u * c.p2x,
    y: inv * inv * c.p0y + 2 * inv * u * c.p1y + u * u * c.p2y,
  };
}

/**
 * Compute closest curve parameter `u` and signed perpendicular distance `signedDist`
 * (positive = upper-left side of the cut, negative = lower-right side).
 */
export function projectOntoSlash(
  curve: SlashCurve,
  x: number,
  y: number,
): { u: number; signedDist: number; absDist: number; nx: number; ny: number } {
  const s = curve.samples;
  let bestIdx = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < s.length; i++) {
    const dx = x - s[i].x;
    const dy = y - s[i].y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestIdx = i;
    }
  }
  // Refine between neighboring samples
  const cur = s[bestIdx];
  const dx = x - cur.x;
  const dy = y - cur.y;
  const signedDist = dx * cur.nx + dy * cur.ny;
  return {
    u: cur.u,
    signedDist,
    absDist: Math.abs(signedDist),
    nx: cur.nx,
    ny: cur.ny,
  };
}

export interface CrescentSlashRenderParams {
  /** 0..1 across Phase 5 (Reality Severance). */
  progress: number;
  /** Thickness multiplier. */
  thickness: number;
  /** Glow multiplier. */
  glowIntensity: number;
  /** Deterministic seed. */
  seed: number;
  /** Reduced-motion mode softens localized flash. */
  reducedMotion: boolean;
}

export function renderCrescentSlash(
  surface: PixelSurface,
  curve: SlashCurve,
  palette: CompiledReaperPalette,
  p: CrescentSlashRenderParams,
): void {
  const prog = clamp(p.progress);
  if (prog <= 0.005) return;

  const w = surface.w;
  const h = surface.h;
  const glow = clamp(p.glowIntensity, 0.2, 1.8);
  const maxHalfWidth = Math.min(w, h) * 0.14 * clamp(p.thickness, 0.4, 2.0);

  // Leading edge sweeps rapidly across 0.00..0.52, then holds and sharpens into the dimensional scar 0.52..1.00
  const headU = easeOutCubic(clamp(prog / 0.52));
  const tailU = clamp((prog - 0.12) / 0.72) * 0.22;
  const fade = prog < 0.65 ? 1 : 1 - (prog - 0.65) / 0.35 * 0.45;

  const colBuf = surface.color;
  const lightBuf = surface.light;
  const edgeR = palette.dimEdge & 255;
  const edgeG = (palette.dimEdge >>> 8) & 255;
  const edgeB = (palette.dimEdge >>> 16) & 255;

  // 1. Expanding dark energy shockwave at center impact (prog ~ 0.25..0.85)
  if (prog > 0.22 && prog < 0.95) {
    const swT = clamp((prog - 0.22) / 0.68);
    const centerPt = evalSlashPoint(curve, 0.5);
    const maxR = Math.hypot(w * 0.5, h * 0.5) * 1.1;
    drawShockwaveRing(
      surface,
      centerPt.x,
      centerPt.y,
      16 + maxR * easeOutQuad(swT),
      5 + 12 * (1 - swT),
      palette.darkSpectral,
      palette.dimEdge,
      (1 - swT) * 0.75,
      0.55 * (1 - swT) * glow,
    );
  }

  // 2. Render the 6 crescent slash layers along the curved trajectory
  //    Sample in a bounding band around active curve segments for crisp, fast pixel rendering
  const s = curve.samples;
  const activeMaxIdx = Math.min(s.length - 1, Math.ceil(headU * (s.length - 1)));
  const activeMinIdx = Math.max(0, Math.floor(tailU * (s.length - 1)));

  // Compute bounding box of active slash band
  let minX = w - 1;
  let maxX = 0;
  let minY = h - 1;
  let maxY = 0;
  const pad = Math.ceil(maxHalfWidth * 1.7 + 8);
  for (let i = activeMinIdx; i <= activeMaxIdx; i++) {
    const pt = s[i];
    if (pt.x - pad < minX) minX = pt.x - pad;
    if (pt.x + pad > maxX) maxX = pt.x + pad;
    if (pt.y - pad < minY) minY = pt.y - pad;
    if (pt.y + pad > maxY) maxY = pt.y + pad;
  }
  const x0 = Math.max(0, Math.floor(minX));
  const x1 = Math.min(w - 1, Math.ceil(maxX));
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(h - 1, Math.ceil(maxY));

  for (let y = y0; y <= y1; y++) {
    const row = y * w;
    const bayerRow = (y & 3) << 2;
    for (let x = x0; x <= x1; x++) {
      const proj = projectOntoSlash(curve, x, y);
      if (proj.u > headU || proj.u < tailU) continue;

      // Taper both endpoints smoothly into a razor-sharp crescent
      const alongFrac = clamp((proj.u - tailU) / Math.max(0.05, headU - tailU));
      const taper = Math.sin(alongFrac * Math.PI);
      const localHalfW = maxHalfWidth * (0.18 + 0.92 * taper) * (1 - 0.35 * clamp((prog - 0.52) / 0.48));
      if (localHalfW < 1) continue;

      // Asymmetric crescent cross-section: razor-sharp leading edge (signedDist >= 0),
      // wide trailing spectral wake (signedDist < 0)
      const jag = fbm2D(x * 0.08, y * 0.08, p.seed + 111, 2) * localHalfW * 0.28;
      const sd = proj.signedDist + jag * (proj.signedDist < 0 ? 1 : 0.2);

      const leadLimit = localHalfW * 0.24;
      const trailLimit = localHalfW * 1.45;
      if (sd > leadLimit || sd < -trailLimit) continue;

      const bayer = BAYER4[bayerRow | (x & 3)];
      let col = 0;
      let alpha = fade;
      let lk = 0;

      if (sd >= -leadLimit * 0.35 && sd <= leadLimit) {
        // Layer 1: Razor-bright leading blade edge
        col = sd > 0 ? palette.peakImpact : palette.spectralLight;
        lk = 0.85;
      } else if (sd >= -localHalfW * 0.62) {
        // Layer 2: Thick spectral purple slash body
        const v = (-sd) / (localHalfW * 0.62);
        col = v < 0.45 ? palette.dimEdge : palette.reaperEnergy;
        lk = 0.48 * (1 - v * 0.4);
      } else if (sd >= -localHalfW * 1.08) {
        // Layer 3: Dark secondary void energy trail
        const v = (-sd - localHalfW * 0.62) / (localHalfW * 0.46);
        col = v < 0.55 ? palette.darkSpectral : palette.deepVoid;
        alpha *= 1 - v * 0.4;
        lk = 0.18 * (1 - v);
      } else {
        // Layer 4: Thin glowing outer highlight & pixelated wake
        const v = (-sd - localHalfW * 1.08) / (trailLimit - localHalfW * 1.08 || 1);
        col = v < 0.28 ? palette.dimEdge : palette.absDark;
        alpha *= (1 - v) * 0.8;
        lk = v < 0.28 ? 0.28 : 0;
      }

      if (alpha < 1 && alpha <= bayer) continue;
      colBuf[row + x] = col;
      if (lk > 0.01) {
        const k = lk * fade * glow;
        const idx = row + x;
        const l = lightBuf[idx];
        const lr = Math.min(255, (l & 255) + edgeR * k) | 0;
        const lg = Math.min(255, ((l >>> 8) & 255) + edgeG * k) | 0;
        const lb = Math.min(255, ((l >>> 16) & 255) + edgeB * k) | 0;
        lightBuf[idx] = (255 << 24) | (lb << 16) | (lg << 8) | lr;
      }
    }
  }

  // 3. Layer 6: Curved magical afterimage arc slightly behind the primary slash
  if (prog > 0.18) {
    const afterAlpha = clamp(1 - (prog - 0.18) / 0.82) * 0.72;
    for (let i = Math.max(1, activeMinIdx + 1); i <= activeMaxIdx; i++) {
      const a = s[i - 1];
      const b = s[i];
      const off = -maxHalfWidth * 1.25;
      drawPixelLine(
        surface,
        a.x + a.nx * off,
        a.y + a.ny * off,
        b.x + b.nx * off,
        b.y + b.ny * off,
        palette.dimEdge,
        afterAlpha,
        palette.reaperEnergy,
        0.35 * afterAlpha * glow,
      );
    }
  }

  // 4. Layer 5: Scattered shadow & violet spark particles flung along the slash tangent
  const sparkCount = 42;
  for (let i = 0; i < sparkCount; i++) {
    const su = randHash(p.seed, i, 3) * 0.92 + 0.04;
    if (su > headU) continue;
    const age = (headU - su) * 1.4 + Math.max(0, prog - 0.52);
    if (age > 0.95) continue;
    const pt = evalSlashPoint(curve, su);
    const spread = (randHash(p.seed, i, 9) * 2 - 1) * maxHalfWidth * 1.5;
    const speed = 35 + randHash(p.seed, i, 17) * 95;
    const ang = randHash(p.seed, i, 23) * Math.PI * 2;
    const px = pt.x + Math.cos(ang) * (spread * 0.35 + speed * age * 0.45);
    const py = pt.y + Math.sin(ang) * (spread * 0.35 + speed * age * 0.45);
    const a = clamp(1 - age / 0.95);
    const bright = i % 3 === 0;
    putPixel(surface, px, py, bright ? palette.peakImpact : i % 2 === 0 ? palette.dimEdge : palette.absDark, a);
    if (bright) addLight(surface, px, py, palette.dimEdge, 0.5 * a * glow);
  }

  // 5. Short localized impact flash along the center of the slash (never a prolonged white screen)
  const flashWin = p.reducedMotion ? 0.14 : 0.24;
  const flashT = prog - 0.24;
  if (flashT >= 0 && flashT < flashWin) {
    const k = Math.sin((flashT / flashWin) * Math.PI);
    const centerPt = evalSlashPoint(curve, 0.5);
    addRadialGlow(
      surface,
      centerPt.x,
      centerPt.y,
      Math.min(w, h) * (p.reducedMotion ? 0.24 : 0.38),
      palette.peakImpact,
      (p.reducedMotion ? 0.45 : 1.05) * k * glow,
    );
  }
}
