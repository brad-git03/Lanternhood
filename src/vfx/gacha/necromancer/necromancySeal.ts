// Effect A: Necromancy Seal Generator (Phase 2–6 front-facing & Phase 7 isometric ground ritual).
// Ancient forbidden ritual circle with progressive 6-step construction, independent rotating
// rings, original angular necromantic runes, geometric star divisions, soul-shaped central core,
// and an expanding dark-emerald ritual pulse.

import { clamp, easeOutCubic } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  drawPixelLine,
  drawShockwaveRing,
  drawSparkle,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledNecroPalette } from './necromancerConfig';

export interface NecromancySealParams {
  cx: number;
  cy: number;
  /** Outer circle radius in virtual pixels (derived from min(w, h)). */
  radius: number;
  /** 0..1 progressive construction in Phase 2 (1 afterward). */
  construct: number;
  /** Accumulated soul core power (0..1.5, rises during Harvest -> Dominion -> Ascension). */
  corePower: number;
  /** 0..1 expanding ritual pulse wave at end of Phase 2. */
  pulse: number;
  /** Overall opacity (0..1). */
  opacity: number;
  /** Rune glow multiplier. */
  runeIntensity: number;
  /** Current timestamp for ring rotation & rune shimmer. */
  time: number;
  /** Vertical squash factor: 1.0 = front-facing fullscreen, ~0.34 = isometric ground seal. */
  yScale?: number;
}

function drawEllipticalArc(
  s: PixelSurface,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  a0: number,
  a1: number,
  color: number,
  alpha: number,
  lightColor: number,
  lightK: number,
): void {
  if (rx < 2 || a1 <= a0 || alpha <= 0.02) return;
  const steps = Math.max(16, Math.ceil((a1 - a0) * rx * 1.45));
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    const px = Math.round(cx + Math.cos(a) * rx);
    const py = Math.round(cy + Math.sin(a) * ry);
    putPixel(s, px, py, color, alpha);
    if (lightK > 0) addLight(s, px, py, lightColor, lightK);
  }
}

/** Original angular ancient necromancy rune glyph. */
function drawAncientRune(
  s: PixelSurface,
  gx: number,
  gy: number,
  angle: number,
  size: number,
  variant: number,
  yScale: number,
  color: number,
  alpha: number,
  lightColor: number,
  lightK: number,
): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const pt = (lx: number, ly: number): [number, number] => [
    gx + (lx * cos - ly * sin),
    gy + (lx * sin + ly * cos) * yScale,
  ];
  const h = size;
  const w = size * 0.62;

  const [t0, t1] = pt(0, -h);
  const [b0, b1] = pt(0, h);
  drawPixelLine(s, t0, t1, b0, b1, color, alpha, lightColor, lightK);

  if (variant === 0) {
    // Broken trident rune
    const [l0, l1] = pt(-w, -h * 0.4);
    const [r0, r1] = pt(w, -h * 0.4);
    const [m0, m1] = pt(0, 0);
    drawPixelLine(s, l0, l1, m0, m1, color, alpha, lightColor, lightK);
    drawPixelLine(s, r0, r1, m0, m1, color, alpha, lightColor, lightK);
  } else if (variant === 1) {
    // Hourglass soul seal
    const [tl0, tl1] = pt(-w, -h * 0.7);
    const [tr0, tr1] = pt(w, -h * 0.7);
    const [bl0, bl1] = pt(-w, h * 0.7);
    const [br0, br1] = pt(w, h * 0.7);
    drawPixelLine(s, tl0, tl1, br0, br1, color, alpha, lightColor, lightK);
    drawPixelLine(s, tr0, tr1, bl0, bl1, color, alpha, lightColor, lightK);
  } else if (variant === 2) {
    // Hooked scythe-sigil
    const [c0, c1] = pt(w, -h * 0.25);
    const [d0, d1] = pt(-w * 0.7, h * 0.5);
    drawPixelLine(s, t0, t1, c0, c1, color, alpha, lightColor, lightK);
    drawPixelLine(s, c0, c1, d0, d1, color, alpha, lightColor, lightK);
  } else {
    // Twin bone-notch glyph
    const [a0, a1] = pt(-w, -h * 0.2);
    const [e0, e1] = pt(w, -h * 0.2);
    const [f0, f1] = pt(-w * 0.7, h * 0.45);
    const [g0, g1] = pt(w * 0.7, h * 0.45);
    drawPixelLine(s, a0, a1, e0, e1, color, alpha, lightColor, lightK);
    drawPixelLine(s, f0, f1, g0, g1, color, alpha, lightColor, lightK);
  }
}

export function renderNecromancySeal(
  surface: PixelSurface,
  palette: CompiledNecroPalette,
  p: NecromancySealParams,
): void {
  const construct = clamp(p.construct);
  const opacity = clamp(p.opacity);
  if (construct <= 0.005 || opacity <= 0.005) return;

  const { cx, cy, radius, corePower, pulse, time } = p;
  const yScale = p.yScale ?? 1.0;
  const glow = clamp(p.runeIntensity, 0.2, 2.0) * opacity * (1 + 0.55 * clamp(corePower, 0, 1.5));

  // 6 progressive construction stages:
  // 1. Central soul core appears (0.00..0.18)
  const coreT = easeOutCubic(clamp(construct / 0.18));
  // 2. Inner circle draws itself (0.10..0.40)
  const innerT = easeOutCubic(clamp((construct - 0.10) / 0.30));
  // 3. Outer concentric circles expand (0.28..0.64)
  const outerT = easeOutCubic(clamp((construct - 0.28) / 0.36));
  // 4. Individual runes illuminate sequentially (0.44..0.82)
  const runeT = clamp((construct - 0.44) / 0.38);
  // 5. Angular geometric star divisions connect markings (0.60..0.92)
  const geoT = easeOutCubic(clamp((construct - 0.60) / 0.32));

  const rotInner = time * 0.24;
  const rotOuter = -time * 0.15;

  // Ambient emerald ritual backlight
  addRadialGlow(
    surface,
    cx,
    cy,
    radius * (0.42 + 0.55 * outerT + 0.22 * corePower),
    palette.necroEnergy,
    (0.24 + 0.38 * corePower) * glow,
  );

  // Stage 2: Inner ritual ring
  if (innerT > 0.01) {
    const rIn = radius * 0.52;
    drawEllipticalArc(
      surface,
      cx,
      cy,
      rIn,
      rIn * yScale,
      rotInner,
      rotInner + Math.PI * 2 * innerT,
      palette.spectralGreen,
      opacity * 0.9,
      palette.necroEnergy,
      0.34 * glow,
    );
    drawEllipticalArc(
      surface,
      cx,
      cy,
      rIn * 0.93,
      rIn * 0.93 * yScale,
      rotInner + 0.2,
      rotInner + 0.2 + Math.PI * 2 * innerT,
      palette.tendrilHi,
      opacity * 0.75,
      palette.necroEnergy,
      0.16 * glow,
    );
  }

  // Stage 3: Twin outer concentric ritual circles
  if (outerT > 0.01) {
    const rOut = radius * (0.82 + 0.18 * outerT);
    const rMid = radius * 0.84;
    const sweep = Math.PI * 2 * outerT;
    drawEllipticalArc(
      surface,
      cx,
      cy,
      rOut,
      rOut * yScale,
      rotOuter,
      rotOuter + sweep,
      palette.necroEnergy,
      opacity * 0.88,
      palette.spectralGreen,
      0.28 * glow,
    );
    drawEllipticalArc(
      surface,
      cx,
      cy,
      rMid,
      rMid * yScale,
      rotOuter - 0.15,
      rotOuter - 0.15 + sweep,
      palette.spectralGreen,
      opacity * 0.78,
      palette.necroEnergy,
      0.24 * glow,
    );
  }

  // Stage 5: Angular geometric star & hexagram connections
  if (geoT > 0.01) {
    const rStar = radius * 0.83;
    // Twin overlapping counter-rotated triangles (ancient 6-point ritual star)
    for (let tri = 0; tri < 2; tri++) {
      const baseA = rotInner * (tri === 0 ? 1 : -1) + (tri * Math.PI) / 3;
      for (let i = 0; i < 3; i++) {
        const a0 = baseA + (i * Math.PI * 2) / 3;
        const a1 = baseA + ((i + 1) * Math.PI * 2) / 3;
        const x0 = cx + Math.cos(a0) * rStar;
        const y0 = cy + Math.sin(a0) * rStar * yScale;
        const x1 = cx + Math.cos(a1) * rStar;
        const y1 = cy + Math.sin(a1) * rStar * yScale;
        const ex = x0 + (x1 - x0) * geoT;
        const ey = y0 + (y1 - y0) * geoT;
        drawPixelLine(
          surface,
          x0,
          y0,
          ex,
          ey,
          corePower > 0.65 ? palette.soulLight : palette.necroEnergy,
          opacity * 0.82,
          palette.spectralGreen,
          0.26 * glow,
        );
      }
    }
  }

  // Stage 4: 12 original necromantic runes illuminating one by one around the outer ring
  if (runeT > 0.01) {
    const runeCount = 12;
    const runeR = radius * 0.92;
    const runeSize = Math.max(3, radius * 0.055);
    for (let i = 0; i < runeCount; i++) {
      const frac = i / runeCount;
      const lit = clamp((runeT - frac * 0.78) / 0.22);
      if (lit <= 0.02) continue;
      const a = rotOuter + frac * Math.PI * 2;
      const gx = cx + Math.cos(a) * runeR;
      const gy = cy + Math.sin(a) * runeR * yScale;
      const bright = lit > 0.85 && (corePower > 0.4 || Math.sin(time * 5 + i) > 0.4);
      drawAncientRune(
        surface,
        gx,
        gy,
        a + Math.PI * 0.5,
        runeSize,
        i % 4,
        yScale,
        bright ? palette.soulLight : palette.spectralGreen,
        lit * opacity * 0.95,
        palette.spectralGreen,
        (bright ? 0.45 : 0.24) * lit * glow,
      );
    }
  }

  // Stage 1: Central soul-shaped energy core (grows and brightens as souls are harvested!)
  if (coreT > 0.01 && yScale > 0.6) {
    const coreR = radius * (0.11 + 0.14 * clamp(corePower, 0, 1.4)) * coreT;
    const pulseWave = 1 + 0.08 * Math.sin(time * 9);
    const r = coreR * pulseWave;
    const x0 = Math.max(0, Math.floor(cx - r - 1));
    const x1 = Math.min(surface.w - 1, Math.ceil(cx + r + 1));
    const y0 = Math.max(0, Math.floor(cy - r * 1.3 - 1));
    const y1 = Math.min(surface.h - 1, Math.ceil(cy + r * 1.1 + 1));

    for (let y = y0; y <= y1; y++) {
      const dy = (y - cy) / (r || 1);
      for (let x = x0; x <= x1; x++) {
        // Tapered soul-flame teardrop silhouette
        const taper = dy < 0 ? 1 + dy * 0.45 : 1;
        const dx = (x - cx) / Math.max(0.25, r * taper);
        const d = Math.hypot(dx, dy * 0.92);
        if (d > 1) continue;
        const c =
          d < 0.36
            ? palette.peakImpact
            : d < 0.62
              ? palette.soulLight
              : d < 0.85
                ? palette.spectralGreen
                : palette.necroEnergy;
        putPixel(surface, x, y, c, opacity);
        addLight(surface, x, y, palette.spectralGreen, (1 - d * 0.5) * (0.48 + 0.55 * corePower) * glow);
      }
    }

    drawSparkle(
      surface,
      cx,
      cy,
      Math.max(3, Math.round(r * 0.75)),
      palette.peakImpact,
      palette.soulLight,
      (0.55 + 0.65 * corePower) * glow,
    );
  }

  // Stage 6: Circular dark-emerald energy pulse expanding outward upon ritual completion
  if (pulse > 0.01 && pulse < 0.99 && yScale > 0.6) {
    const maxR = Math.hypot(surface.w * 0.5, surface.h * 0.5) * 1.05;
    const pr = radius * 0.45 + (maxR - radius * 0.45) * easeOutCubic(pulse);
    const fade = 1 - pulse;
    drawShockwaveRing(
      surface,
      cx,
      cy,
      pr,
      5 + 10 * fade,
      palette.necroEnergy,
      palette.soulLight,
      fade * 0.78 * opacity,
      0.58 * fade * glow,
    );
  }
}
