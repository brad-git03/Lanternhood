// Effect D: Precision Straight Katana Slash Generator (Phase 4 & Phase 5 lingering cuts).
// Defines the exact straight-line CutLine geometry shared 1:1 with ScreenPolygonSlice so
// every visible katana strike aligns pixel-for-pixel with the resulting polygonal screen cut.

import { clamp, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  addLight,
  drawPixelLine,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledSamuraiPalette } from './samuraiConfig';

export interface CutLine {
  readonly id: number;
  readonly label: string;
  /** Start and end coordinates extending well beyond viewport bounds. */
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  /** Pivot point on the line inside the viewport. */
  readonly px: number;
  readonly py: number;
  /** Unit tangent along strike travel direction. */
  readonly tx: number;
  readonly ty: number;
  /** Unit normal perpendicular to the cut line. */
  readonly nx: number;
  readonly ny: number;
  /** Strike activation timestamp in seconds (relative to Phase 4 start). */
  readonly localStartSec: number;
  /** Peak sharpness / thickness weight (Strike 3 Horizon is the sharpest/most decisive). */
  readonly weight: number;
}

/** Construct a straight CutLine passing through (px, py) at `angleRad`, extending past viewport edges. */
export function buildCutLine(
  id: number,
  label: string,
  width: number,
  height: number,
  px: number,
  py: number,
  angleRad: number,
  localStartSec: number,
  weight = 1.0,
): CutLine {
  const reach = Math.hypot(width, height) * 0.72;
  const tx = Math.cos(angleRad);
  const ty = Math.sin(angleRad);
  const nx = -ty;
  const ny = tx;
  return {
    id,
    label,
    x0: px - tx * reach,
    y0: py - ty * reach,
    x1: px + tx * reach,
    y1: py + ty * reach,
    px,
    py,
    tx,
    ty,
    nx,
    ny,
    localStartSec,
    weight,
  };
}

export interface PrecisionSlashRenderParams {
  /** Seconds elapsed since this specific strike fired. */
  elapsed: number;
  /** Active flash trail duration in seconds. */
  trailDuration: number;
  /** Slash thickness multiplier. */
  thickness: number;
  /** Slash travel speed multiplier. */
  speed: number;
  /** Spark intensity multiplier. */
  sparkIntensity: number;
  /** Lingering scar glow intensity (0..1, slowly fades during Phase 5 Delayed Severance). */
  scarGlow: number;
  /** Deterministic seed. */
  seed: number;
}

export function renderPrecisionSlash(
  surface: PixelSurface,
  line: CutLine,
  palette: CompiledSamuraiPalette,
  p: PrecisionSlashRenderParams,
): void {
  if (p.elapsed < 0) return;

  const sweepDur = 0.085 / clamp(p.speed, 0.4, 2.2);
  const sweepT = easeOutCubic(clamp(p.elapsed / sweepDur));
  const trailT = clamp(p.elapsed / Math.max(0.08, p.trailDuration));
  const flashFade = 1 - trailT;

  const curX = line.x0 + (line.x1 - line.x0) * sweepT;
  const curY = line.y0 + (line.y1 - line.y0) * sweepT;

  // 1. Lingering razor-sharp cut scar (remains crisp & straight through Phase 5!)
  const scarA = clamp(p.scarGlow);
  if (scarA > 0.02) {
    // Thin dark seam + glowing crimson border + razor-white center
    drawPixelLine(
      surface,
      line.x0 + line.nx,
      line.y0 + line.ny,
      curX + line.nx,
      curY + line.ny,
      palette.katanaEnergy,
      scarA * 0.85,
      palette.katanaEnergy,
      0.38 * scarA,
    );
    drawPixelLine(
      surface,
      line.x0 - line.nx,
      line.y0 - line.ny,
      curX - line.nx,
      curY - line.ny,
      palette.katanaEnergy,
      scarA * 0.85,
      palette.katanaEnergy,
      0.38 * scarA,
    );
    drawPixelLine(
      surface,
      line.x0,
      line.y0,
      curX,
      curY,
      scarA > 0.45 ? palette.peakEdge : palette.bladeReflect,
      scarA,
      palette.slashHighlight,
      0.65 * scarA,
    );
  }

  // 2. Active blazing katana flash ribbon (narrow, crisp, never bloated)
  if (flashFade > 0.02) {
    const halfW = Math.max(1.5, 3.6 * line.weight * clamp(p.thickness, 0.4, 2.0) * flashFade);
    const layers = Math.ceil(halfW);
    for (let off = -layers; off <= layers; off++) {
      const distNorm = Math.abs(off) / (layers + 0.5);
      const col =
        distNorm < 0.25
          ? palette.peakEdge
          : distNorm < 0.55
            ? palette.bladeReflect
            : distNorm < 0.8
              ? palette.slashHighlight
              : palette.katanaEnergy;
      const a = flashFade * (1 - distNorm * 0.55);
      drawPixelLine(
        surface,
        line.x0 + line.nx * off,
        line.y0 + line.ny * off,
        curX + line.nx * off,
        curY + line.ny * off,
        col,
        a,
        palette.slashHighlight,
        (1 - distNorm) * 0.85 * flashFade,
      );
    }
  }

  // 3. Directional metallic sparks flying off the blade path
  const sparkA = clamp(1 - p.elapsed / Math.max(0.18, p.trailDuration * 1.15)) * clamp(p.sparkIntensity, 0, 2);
  if (sparkA > 0.04) {
    const count = Math.round(14 * line.weight);
    for (let i = 0; i < count; i++) {
      const u = 0.12 + randHash(p.seed, line.id, i, 3) * 0.76;
      if (u > sweepT) continue;
      const bx = line.x0 + (line.x1 - line.x0) * u;
      const by = line.y0 + (line.y1 - line.y0) * u;
      const side = i % 2 === 0 ? 1 : -1;
      const spd = 45 + randHash(p.seed, line.id, i, 9) * 110;
      const dt = Math.max(0, p.elapsed - u * sweepDur);
      const sx = bx + (line.tx * 0.7 + line.nx * side * 0.65) * spd * dt;
      const sy = by + (line.ty * 0.7 + line.ny * side * 0.65) * spd * dt + 40 * dt * dt;
      const tailX = sx - line.tx * 4;
      const tailY = sy - line.ty * 4;
      drawPixelLine(
        surface,
        tailX,
        tailY,
        sx,
        sy,
        i % 3 === 0 ? palette.peakEdge : palette.slashHighlight,
        sparkA,
        palette.katanaEnergy,
        0.5 * sparkA,
      );
      putPixel(surface, sx, sy, palette.peakEdge, sparkA);
      addLight(surface, sx, sy, palette.bladeReflect, 0.45 * sparkA);
    }
  }
}
