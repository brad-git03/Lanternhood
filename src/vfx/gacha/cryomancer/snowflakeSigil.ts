// Ancient Snowflake & Magical Rune Seal Generator (Phase 3, Phase 4, and Phase 7 watermark).
// Six-fold symmetrical crystalline mandala constructed progressively from center outward.

import { clamp, easeOutCubic, easeOutQuad, randHash } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  drawPixelLine,
  drawShockwaveRing,
  drawSparkle,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledCryoPalette } from './cryomancerConfig';

export interface SnowflakeRenderParams {
  cx: number;
  cy: number;
  /** Base outer radius in virtual pixels (derived from min(w, h) to avoid oval stretching). */
  radius: number;
  /** 0..1 progressive construction during Phase 3 (1 afterward). */
  construct: number;
  /** Current rotation angle in radians (freezes completely in Phase 4). */
  rotation: number;
  /** 0..1 concentrated core charge during Phase 4 (Absolute Zero). */
  coreCharge: number;
  /** 0..1 radial frost pulse emitted at the end of Phase 3. */
  frostPulse: number;
  /** Overall opacity (e.g. 1.0 in Phase 3-4, ~0.22 as faded background watermark in Phase 7). */
  opacity: number;
  /** Glow multiplier. */
  glowIntensity: number;
  /** Current timestamp for shimmer / inward particle motion. */
  time: number;
  /** Deterministic seed. */
  seed: number;
  /** Show the outer rotating rune circle. */
  showRuneCircle?: boolean;
}

/** Draw a filled pixel diamond/rhombus rotated along an axis. */
function drawCrystalDiamond(
  s: PixelSurface,
  cx: number,
  cy: number,
  angle: number,
  halfLen: number,
  halfWid: number,
  fillColor: number,
  rimColor: number,
  alpha: number,
  lightK: number,
): void {
  if (halfLen < 1 || halfWid < 0.8 || alpha <= 0.02) return;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const pad = Math.ceil(Math.max(halfLen, halfWid) + 1);
  const x0 = Math.max(0, Math.floor(cx - pad));
  const x1 = Math.min(s.w - 1, Math.ceil(cx + pad));
  const y0 = Math.max(0, Math.floor(cy - pad));
  const y1 = Math.min(s.h - 1, Math.ceil(cy + pad));

  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const u = Math.abs(dx * cos + dy * sin) / halfLen;
      const v = Math.abs(-dx * sin + dy * cos) / halfWid;
      const d = u + v;
      if (d > 1) continue;
      const isRim = d > 0.72;
      putPixel(s, x, y, isRim ? rimColor : fillColor, alpha);
      if (lightK > 0) {
        addLight(s, x, y, rimColor, lightK * (isRim ? 1 : 0.45));
      }
    }
  }
}

/** Draw a crisp pixel-art arc segment of a circle. */
function drawRuneArc(
  s: PixelSurface,
  cx: number,
  cy: number,
  radius: number,
  a0: number,
  a1: number,
  thickness: number,
  color: number,
  alpha: number,
  lightColor: number,
  lightK: number,
): void {
  if (radius < 2 || a1 <= a0 || alpha <= 0.02) return;
  const steps = Math.max(12, Math.ceil((a1 - a0) * radius * 1.4));
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    for (let t = 0; t < thickness; t++) {
      const r = radius - t * 0.85;
      const px = Math.round(cx + ca * r);
      const py = Math.round(cy + sa * r);
      putPixel(s, px, py, color, alpha);
      if (lightK > 0) addLight(s, px, py, lightColor, lightK);
    }
  }
}

/** Draw a miniature geometric pixel rune glyph on the outer magical seal. */
function drawRuneGlyph(
  s: PixelSurface,
  gx: number,
  gy: number,
  angle: number,
  size: number,
  variant: number,
  color: number,
  alpha: number,
  lightK: number,
): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const pt = (lx: number, ly: number): [number, number] => [
    gx + lx * cos - ly * sin,
    gy + lx * sin + ly * cos,
  ];
  const h = size;
  const w = size * 0.65;

  // Vertical spine
  const [t0, t1] = pt(0, -h);
  const [b0, b1] = pt(0, h);
  drawPixelLine(s, t0, t1, b0, b1, color, alpha, color, lightK);

  if (variant === 0) {
    // Ice chevron rune
    const [l0, l1] = pt(-w, -h * 0.25);
    const [r0, r1] = pt(w, -h * 0.25);
    drawPixelLine(s, t0, t1, l0, l1, color, alpha, color, lightK);
    drawPixelLine(s, t0, t1, r0, r1, color, alpha, color, lightK);
  } else if (variant === 1) {
    // Diamond seal rune
    const [l0, l1] = pt(-w, 0);
    const [r0, r1] = pt(w, 0);
    drawPixelLine(s, t0, t1, l0, l1, color, alpha, color, lightK);
    drawPixelLine(s, l0, l1, b0, b1, color, alpha, color, lightK);
    drawPixelLine(s, b0, b1, r0, r1, color, alpha, color, lightK);
    drawPixelLine(s, r0, r1, t0, t1, color, alpha, color, lightK);
  } else {
    // Forked frost glyph
    const [m0, m1] = pt(0, 0);
    const [r0, r1] = pt(w, -h * 0.55);
    const [l0, l1] = pt(-w, h * 0.55);
    drawPixelLine(s, m0, m1, r0, r1, color, alpha, color, lightK);
    drawPixelLine(s, m0, m1, l0, l1, color, alpha, color, lightK);
  }
}

export function renderAncientSnowflake(
  surface: PixelSurface,
  palette: CompiledCryoPalette,
  p: SnowflakeRenderParams,
): void {
  const construct = clamp(p.construct);
  const opacity = clamp(p.opacity);
  if (construct <= 0.005 || opacity <= 0.005) return;

  const { cx, cy, radius, rotation, coreCharge, frostPulse, glowIntensity, time, seed } = p;
  const showRuneCircle = p.showRuneCircle ?? true;
  const glow = clamp(glowIntensity, 0, 1.8) * opacity;

  // Construction order stages:
  // 1. Magical core forms (0.00..0.18)
  const coreT = easeOutCubic(clamp(construct / 0.18));
  // 2. Six primary branches extend outward (0.12..0.48)
  const primaryT = easeOutCubic(clamp((construct - 0.12) / 0.36));
  // 3. Secondary angular branches & tertiary needles grow simultaneously (0.34..0.76)
  const secondaryT = easeOutCubic(clamp((construct - 0.34) / 0.42));
  // 4. Outer magical rune seal constructs & rotates (0.48..0.88)
  const sealT = easeOutCubic(clamp((construct - 0.48) / 0.40));
  // 5. Inward-converging ice particles (0.35..0.94)
  const pullT = construct > 0.35 && construct < 0.98 ? Math.sin(clamp((construct - 0.35) / 0.63) * Math.PI) : 0;

  // Ambient cyan backlight behind the snowflake
  if (glow > 0.05) {
    const auraR = radius * (0.55 + 0.55 * primaryT + 0.25 * coreCharge);
    addRadialGlow(surface, cx, cy, auraR, palette.glowCyan, (0.28 + 0.42 * coreCharge) * glow);
  }

  // Stage 4: Outer magical circular seal & runes
  if (showRuneCircle && sealT > 0.01) {
    const outerR = radius * 1.08;
    const innerR = radius * 0.92;
    const sweep = Math.PI * 2 * sealT;
    const sealRot = -rotation * 1.35;

    // Twin concentric seal rings
    drawRuneArc(
      surface,
      cx,
      cy,
      outerR,
      sealRot,
      sealRot + sweep,
      2,
      palette.glowCyan,
      opacity * 0.85,
      palette.glowCyan,
      0.32 * glow,
    );
    drawRuneArc(
      surface,
      cx,
      cy,
      innerR,
      sealRot + 0.12,
      sealRot + 0.12 + sweep,
      1,
      palette.crystalLight,
      opacity * 0.72,
      palette.crystalLight,
      0.24 * glow,
    );

    // 12 arcane rune glyphs positioned between the rings
    const glyphCount = 12;
    const midR = (outerR + innerR) * 0.5;
    const glyphSize = Math.max(3, radius * 0.048);
    for (let i = 0; i < glyphCount; i++) {
      const frac = i / glyphCount;
      if (frac > sealT) break;
      const a = sealRot + frac * Math.PI * 2;
      const gx = cx + Math.cos(a) * midR;
      const gy = cy + Math.sin(a) * midR;
      drawRuneGlyph(
        surface,
        gx,
        gy,
        a + Math.PI * 0.5,
        glyphSize,
        i % 3,
        palette.crystalLight,
        opacity * 0.88,
        0.26 * glow,
      );
    }

    // Subtle inner hexagon connecting the 6 primary axes
    if (sealT > 0.35) {
      const hexR = radius * 0.42;
      const hexA = clamp((sealT - 0.35) / 0.45) * opacity * 0.78;
      for (let i = 0; i < 6; i++) {
        const a0 = rotation + (i * Math.PI) / 3;
        const a1 = rotation + ((i + 1) * Math.PI) / 3;
        drawPixelLine(
          surface,
          cx + Math.cos(a0) * hexR,
          cy + Math.sin(a0) * hexR,
          cx + Math.cos(a1) * hexR,
          cy + Math.sin(a1) * hexR,
          palette.glowCyan,
          hexA,
          palette.glowCyan,
          0.25 * glow,
        );
      }
    }
  }

  // Stage 2 & 3: Six symmetrical primary branches + angular secondary chevrons
  if (primaryT > 0.01) {
    const branchLen = radius * 0.88 * primaryT;
    for (let i = 0; i < 6; i++) {
      const a = rotation + (i * Math.PI) / 3;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const px = -sin;
      const py = cos;

      const tipX = cx + cos * branchLen;
      const tipY = cy + sin * branchLen;

      // Dark ice backing edge for crisp silhouette contrast
      drawPixelLine(
        surface,
        cx + px * 2,
        cy + py * 2,
        tipX + px * 1,
        tipY + py * 1,
        palette.darkIce,
        opacity * 0.85,
      );
      drawPixelLine(
        surface,
        cx - px * 2,
        cy - py * 2,
        tipX - px * 1,
        tipY - py * 1,
        palette.darkIce,
        opacity * 0.85,
      );

      // Glowing cyan outline flanking the spine
      drawPixelLine(
        surface,
        cx + px,
        cy + py,
        tipX + px * 0.6,
        tipY + py * 0.6,
        palette.glowCyan,
        opacity * 0.95,
        palette.glowCyan,
        0.35 * glow,
      );
      drawPixelLine(
        surface,
        cx - px,
        cy - py,
        tipX - px * 0.6,
        tipY - py * 0.6,
        palette.glowCyan,
        opacity * 0.95,
        palette.glowCyan,
        0.35 * glow,
      );

      // Crisp bright crystalline center spine
      drawPixelLine(
        surface,
        cx,
        cy,
        tipX,
        tipY,
        coreCharge > 0.4 ? palette.peakWhite : palette.frostWhite,
        opacity,
        palette.crystalLight,
        (0.45 + 0.35 * coreCharge) * glow,
      );

      // Spearhead diamond crystal near the tip
      if (primaryT > 0.55) {
        const tipScale = clamp((primaryT - 0.55) / 0.45);
        const sx = cx + cos * (branchLen * 0.86);
        const sy = cy + sin * (branchLen * 0.86);
        drawCrystalDiamond(
          surface,
          sx,
          sy,
          a,
          radius * 0.14 * tipScale,
          radius * 0.055 * tipScale,
          palette.midIce,
          palette.crystalLight,
          opacity,
          0.35 * glow,
        );
      }

      // Stage 3: Angular secondary chevron branches (3 tiers per axis)
      if (secondaryT > 0.01) {
        const tiers: readonly [number, number, number][] = [
          [0.34, 0.28, 0.0],
          [0.56, 0.32, 0.18],
          [0.74, 0.20, 0.36],
        ];
        for (let tIdx = 0; tIdx < tiers.length; tIdx++) {
          const [distFrac, lenFrac, delay] = tiers[tIdx];
          const localT = easeOutQuad(clamp((secondaryT - delay) / (1 - delay)));
          if (localT <= 0.01) continue;
          const bx = cx + cos * (radius * 0.88 * distFrac);
          const by = cy + sin * (radius * 0.88 * distFrac);
          const subLen = radius * lenFrac * localT;

          for (const side of [-1, 1] as const) {
            const subA = a + side * (Math.PI / 3); // 60° crystalline angle
            const ex = bx + Math.cos(subA) * subLen;
            const ey = by + Math.sin(subA) * subLen;
            const spx = -Math.sin(subA);
            const spy = Math.cos(subA);

            drawPixelLine(
              surface,
              bx + spx,
              by + spy,
              ex + spx * 0.5,
              ey + spy * 0.5,
              palette.glowCyan,
              opacity * 0.9,
              palette.glowCyan,
              0.28 * glow,
            );
            drawPixelLine(
              surface,
              bx,
              by,
              ex,
              ey,
              palette.frostWhite,
              opacity,
              palette.crystalLight,
              0.38 * glow,
            );

            // Tertiary crystal needle off the middle tier
            if (tIdx === 1 && localT > 0.55) {
              const tertT = (localT - 0.55) / 0.45;
              const mx = bx + Math.cos(subA) * (subLen * 0.55);
              const my = by + Math.sin(subA) * (subLen * 0.55);
              const tLen = subLen * 0.42 * tertT;
              drawPixelLine(
                surface,
                mx,
                my,
                mx + cos * tLen,
                my + sin * tLen,
                palette.crystalLight,
                opacity * 0.9,
                palette.glowCyan,
                0.22 * glow,
              );
            }
          }
        }
      }
    }
  }

  // Stage 1: Crystalline hexagonal central core
  if (coreT > 0.01) {
    const coreR = radius * 0.17 * coreT;
    for (let i = 0; i < 6; i++) {
      const a = rotation + (i * Math.PI) / 3;
      drawCrystalDiamond(
        surface,
        cx + Math.cos(a) * (coreR * 0.5),
        cy + Math.sin(a) * (coreR * 0.5),
        a,
        coreR * 0.65,
        coreR * 0.34,
        coreCharge > 0.5 ? palette.crystalLight : palette.midIce,
        palette.frostWhite,
        opacity,
        (0.45 + 0.5 * coreCharge) * glow,
      );
    }
    // Bright pixel core highlight + Absolute Zero concentrated glow
    drawSparkle(
      surface,
      cx,
      cy,
      Math.max(3, Math.round(coreR * (0.55 + 0.45 * coreCharge))),
      palette.peakWhite,
      palette.crystalLight,
      (0.65 + 0.65 * coreCharge) * glow,
    );
    if (coreCharge > 0.02) {
      addRadialGlow(
        surface,
        cx,
        cy,
        radius * (0.28 + 0.22 * coreCharge),
        palette.crystalLight,
        0.75 * coreCharge * glow,
      );
    }
  }

  // Stage 5: Ice particles converging inward toward the core
  if (pullT > 0.02 && opacity > 0.5) {
    const pCount = 24;
    for (let i = 0; i < pCount; i++) {
      const baseAngle = (i / pCount) * Math.PI * 2 + randHash(seed, i, 1) * 0.4;
      const phase = (time * 1.45 + randHash(seed, i, 2)) % 1;
      const dist = radius * (1.28 * (1 - phase) + 0.08);
      const swirlAngle = baseAngle + phase * 0.65;
      const px = cx + Math.cos(swirlAngle) * dist;
      const py = cy + Math.sin(swirlAngle) * dist;
      const a = Math.sin(phase * Math.PI) * pullT * opacity;
      putPixel(surface, px, py, i % 2 === 0 ? palette.frostWhite : palette.crystalLight, a);
      addLight(surface, px, py, palette.glowCyan, 0.5 * a * glow);
    }
  }

  // Stage 6: Subtle frost pulse wave emitted upon completion
  if (frostPulse > 0.01 && frostPulse < 0.99) {
    const maxR = Math.hypot(surface.w * 0.5, surface.h * 0.5) * 1.05;
    const pulseR = radius * 0.35 + (maxR - radius * 0.35) * easeOutCubic(frostPulse);
    const fade = 1 - frostPulse;
    drawShockwaveRing(
      surface,
      cx,
      cy,
      pulseR,
      6 + 10 * fade,
      palette.glowCyan,
      palette.frostWhite,
      fade * 0.8 * opacity,
      0.65 * fade * glow,
    );
  }
}
