// Effect G: Shadow Disintegration (Phase 6 & early Phase 7).
// Breaks the torn boundaries of the separating void sections into irregular dark pixel
// clusters with glowing purple edges that drift upward/laterally and dissolve into nothingness.

import { QUALITY_PARTICLE_SCALE, type VfxQuality } from '../shared/particleSystem';
import { clamp, easeInOutCubic, SeededRandom } from '../shared/seededRandom';
import { addLight, putPixel, type PixelSurface } from '../shared/screenEffects';
import { evalSlashPoint, type SlashCurve } from './crescentSlash';
import type { CompiledReaperPalette } from './reaperConfig';

interface ShadowClusterSpec {
  readonly u: number;
  readonly side: -1 | 1;
  readonly spawnT: number;
  readonly life: number;
  readonly driftVx: number;
  readonly driftVy: number;
  readonly width: number;
  readonly height: number;
  readonly hasRim: boolean;
}

export class ShadowDisintegrationSystem {
  private readonly clusters: readonly ShadowClusterSpec[];
  private readonly sepNx: number;
  private readonly sepNy: number;
  private readonly curve: SlashCurve;
  private readonly maxShift: number;

  constructor(
    width: number,
    height: number,
    curve: SlashCurve,
    seed: number,
    rate: number,
    quality: VfxQuality,
  ) {
    this.curve = curve;
    this.maxShift = Math.hypot(width, height) * 0.62;
    const mid = curve.samples[Math.floor(curve.samples.length * 0.5)];
    this.sepNx = mid.nx;
    this.sepNy = mid.ny;

    const rng = new SeededRandom(seed ^ 0xa91c7d);
    const count = Math.max(24, Math.round(96 * clamp(rate, 0.3, 2.0) * QUALITY_PARTICLE_SCALE[quality]));
    const clusters: ShadowClusterSpec[] = [];
    for (let i = 0; i < count; i++) {
      const side: -1 | 1 = i % 2 === 0 ? 1 : -1;
      clusters.push({
        u: rng.range(0.08, 0.92),
        side,
        spawnT: rng.range(0.02, 0.62),
        life: rng.range(0.45, 0.95),
        driftVx: rng.range(-26, 26) + mid.nx * side * rng.range(18, 56),
        driftVy: -rng.range(18, 62) + mid.ny * side * rng.range(8, 34),
        width: rng.int(2, 6),
        height: rng.int(2, 5),
        hasRim: rng.chance(0.75),
      });
    }
    this.clusters = clusters;
  }

  /**
   * Render disintegrating dark matter clusters peeling off the separating curved edges.
   * @param elapsed Seconds elapsed since Phase 6 (Dimensional Rupture) began.
   * @param ruptureDuration Duration of Phase 6 in seconds.
   */
  render(
    surface: PixelSurface,
    palette: CompiledReaperPalette,
    elapsed: number,
    ruptureDuration: number,
    openingSpeed: number,
    glowIntensity: number,
  ): void {
    if (elapsed < 0 || elapsed > ruptureDuration + 0.9) return;
    const glow = clamp(glowIntensity, 0.2, 1.8);
    const openScale = clamp(openingSpeed, 0.5, 1.8);

    for (let i = 0; i < this.clusters.length; i++) {
      const c = this.clusters[i];
      const spawnSec = c.spawnT * ruptureDuration;
      const dt = elapsed - spawnSec;
      if (dt < 0 || dt > c.life) continue;

      const lifeT = dt / c.life;
      const alpha = lifeT < 0.15 ? lifeT / 0.15 : 1 - (lifeT - 0.15) / 0.85;
      if (alpha <= 0.04) continue;

      // Anchor spawn point on the exact separating tear edge at spawnT
      const base = evalSlashPoint(this.curve, c.u);
      const shiftAtSpawn = easeInOutCubic(clamp(c.spawnT * openScale)) * this.maxShift;
      const x0 = base.x + this.sepNx * shiftAtSpawn * c.side;
      const y0 = base.y + this.sepNy * shiftAtSpawn * c.side;

      // Unstable matter dissolves upward and slightly inward/outward as it shrinks
      const px = Math.round(x0 + c.driftVx * dt);
      const py = Math.round(y0 + c.driftVy * dt);
      const shrink = 1 - lifeT * 0.55;
      const cw = Math.max(1, Math.round(c.width * shrink));
      const ch = Math.max(1, Math.round(c.height * shrink));

      for (let dy = 0; dy < ch; dy++) {
        for (let dx = 0; dx < cw; dx++) {
          const isEdge = dx === 0 || dy === 0 || dx === cw - 1 || dy === ch - 1;
          const col =
            isEdge && c.hasRim
              ? lifeT < 0.35
                ? palette.dimEdge
                : palette.reaperEnergy
              : palette.absDark;
          putPixel(surface, px + dx, py + dy, col, alpha);
          if (isEdge && c.hasRim && lifeT < 0.55) {
            addLight(surface, px + dx, py + dy, palette.dimEdge, 0.32 * alpha * glow);
          }
        }
      }
    }
  }
}
