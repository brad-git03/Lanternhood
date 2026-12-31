// Effect E: Oversized Spectral Dragoon Spear/Halberd Generator (Phases 4–5).
// Progressive 6-stage weapon construction from concentrated draconic energy:
// vertical energy beam -> shaft -> ornate winged draconic spearhead -> golden energy channels
// -> spiraling flames around the hovering weapon.

import { clamp, easeOutCubic } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  drawPixelLine,
  drawSparkle,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledDragoonPalette } from './dragoonConfig';

export interface SpectralSpearParams {
  /** Center X and spearhead tip Y in virtual pixels. */
  cx: number;
  tipY: number;
  /** Scale multiplier. */
  scale: number;
  /** 0..1 progressive manifestation during Phase 4 (1 during Phase 5 descent). */
  construct: number;
  /** 0..1 blazing charge intensity around spearhead before/during descent. */
  charge: number;
  /** Current timestamp for spiraling flames & energy flow. */
  time: number;
  /** Overall opacity (dissolves cleanly after impact). */
  opacity: number;
}

export function renderSpectralSpear(
  surface: PixelSurface,
  palette: CompiledDragoonPalette,
  p: SpectralSpearParams,
): void {
  const construct = clamp(p.construct);
  const op = clamp(p.opacity);
  if (construct <= 0.01 || op <= 0.01) return;

  const minDim = Math.min(surface.w, surface.h);
  const sc = (minDim / 360) * clamp(p.scale, 0.5, 1.6);
  const { cx, tipY, charge, time } = p;

  // Construction stages:
  // 1. Narrow vertical energy beam (0.00..0.28)
  const beamT = easeOutCubic(clamp(construct / 0.28));
  // 2. Shaft materializes (0.16..0.55)
  const shaftT = easeOutCubic(clamp((construct - 0.16) / 0.39));
  // 3. Winged draconic spearhead forms (0.40..0.82)
  const headT = easeOutCubic(clamp((construct - 0.40) / 0.42));
  // 4. Spiraling flames wrap around the completed spear (0.62..1.00)
  const spiralT = clamp((construct - 0.62) / 0.38);

  const shaftLen = Math.round(175 * sc);
  const headLen = Math.round(58 * sc);
  const topY = tipY - shaftLen - headLen;

  // Stage 1: Initial vertical energy column
  if (beamT > 0.01 && construct < 0.72) {
    const fade = construct < 0.42 ? beamT : 1 - (construct - 0.42) / 0.30;
    drawPixelLine(
      surface,
      cx,
      topY,
      cx,
      tipY,
      palette.energyHighlight,
      fade * op,
      palette.goldenFlame,
      0.85 * fade * op,
    );
  }

  // Stage 2: Dark-bronze & gold metallic spear shaft
  if (shaftT > 0.01) {
    const curTop = tipY - headLen - shaftLen * shaftT;
    const halfW = Math.max(2, Math.round(3.5 * sc));
    for (let dx = -halfW; dx <= halfW; dx++) {
      const isEdge = Math.abs(dx) === halfW;
      const isCenter = dx === 0;
      const col = isCenter
        ? palette.energyHighlight
        : isEdge
          ? palette.dragonfire
          : palette.darkness;
      drawPixelLine(
        surface,
        cx + dx,
        curTop,
        cx + dx,
        tipY - headLen,
        col,
        op,
        isCenter || isEdge ? palette.goldenFlame : 0,
        isCenter ? 0.55 * op : isEdge ? 0.35 * op : 0,
      );
    }
  }

  // Stage 3: Ornate Winged Draconic Spearhead pointing downward at tipY!
  if (headT > 0.01) {
    const curHeadH = headLen * headT;
    const baseY = tipY - headLen;
    const curTipY = baseY + curHeadH;
    const maxWingW = 24 * sc * headT;

    // Scanline-fill the sculpted symmetrical winged draconic spearhead
    const y0 = Math.max(0, Math.floor(baseY - 6 * sc));
    const y1 = Math.min(surface.h - 1, Math.ceil(curTipY));
    for (let y = y0; y <= y1; y++) {
      const u = clamp((y - baseY) / Math.max(1, curHeadH)); // 0 at collar -> 1 at razor tip
      // Sculpted horned crossguard flare near u = 0.22, then tapering to needle point at u = 1
      let halfW: number;
      if (y < baseY) {
        // Swept-up draconic guard barbs above collar
        const bu = clamp((baseY - y) / Math.max(1, 6 * sc));
        halfW = maxWingW * (0.45 + 0.55 * bu);
      } else if (u < 0.24) {
        halfW = maxWingW * (0.45 + (u / 0.24) * 0.55);
      } else {
        halfW = maxWingW * Math.pow(1 - (u - 0.24) / 0.76, 1.15);
      }

      const ix0 = Math.max(0, Math.floor(cx - halfW));
      const ix1 = Math.min(surface.w - 1, Math.ceil(cx + halfW));
      for (let x = ix0; x <= ix1; x++) {
        const dNorm = Math.abs(x - cx) / Math.max(0.8, halfW);
        // Dark metallic recessed fuller with blazing golden-white outer bevel & center spine
        let col: number;
        let lk = 0;
        if (dNorm > 0.78 || u > 0.85) {
          col = charge > 0.35 ? palette.peakImpact : palette.energyHighlight;
          lk = 0.75 + 0.45 * charge;
        } else if (dNorm < 0.22) {
          col = palette.goldenFlame;
          lk = 0.55 + 0.35 * charge;
        } else if (dNorm > 0.5) {
          col = palette.dragonfire;
          lk = 0.32;
        } else {
          col = palette.darkness;
        }
        putPixel(surface, x, y, col, op);
        if (lk > 0.01) addLight(surface, x, y, palette.goldenFlame, lk * op);
      }
    }

    // Blazing halo at the spearhead tip
    addRadialGlow(
      surface,
      cx,
      curTipY - 8 * sc,
      (22 + 26 * charge) * sc,
      charge > 0.4 ? palette.energyHighlight : palette.dragonfire,
      (0.5 + 0.65 * charge) * op,
    );
    drawSparkle(
      surface,
      cx,
      curTipY,
      Math.round((4 + 6 * charge) * sc),
      palette.peakImpact,
      palette.goldenFlame,
      (0.65 + 0.55 * charge) * op,
    );
  }

  // Stage 4: Spiraling golden-orange flames coiling around the shaft & spearhead
  if (spiralT > 0.02) {
    const steps = 28;
    for (let strand = 0; strand < 2; strand++) {
      let prevX = 0;
      let prevY = 0;
      let hasPrev = false;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const a = u * Math.PI * 5.5 - time * 11 + strand * Math.PI;
        const r = (9 + 14 * (1 - u * 0.45)) * sc * spiralT;
        const x = cx + Math.cos(a) * r;
        const y = topY + (tipY - topY) * u;
        if (hasPrev) {
          const col = strand === 0 ? palette.goldenFlame : palette.dragonfire;
          drawPixelLine(surface, prevX, prevY, x, y, col, spiralT * op * 0.85, palette.dragonfire, 0.45 * spiralT * op);
        }
        prevX = x;
        prevY = y;
        hasPrev = true;
      }
    }
  }
}
