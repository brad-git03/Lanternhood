// Effect B: Atmospheric Cherry Blossom Petal & Wind Trail Simulator (Phases 1–7).
// Natural multi-depth drifting petals with independent rotation, wind streaks, cinematic
// freeze during Phase 3 concentration, and automatic splitting when a petal crosses an
// active katana slash line in Phase 5!

import { QUALITY_PARTICLE_SCALE, type VfxQuality } from '../shared/particleSystem';
import { clamp, SeededRandom } from '../shared/seededRandom';
import {
  addLight,
  drawPixelLine,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CutLine } from './precisionSlash';
import type { CompiledSamuraiPalette } from './samuraiConfig';

interface PetalSpec {
  readonly x0: number;
  readonly y0: number;
  readonly vx: number;
  readonly vy: number;
  readonly swayAmp: number;
  readonly swayFreq: number;
  readonly rot0: number;
  readonly omega: number;
  readonly phase: number;
  readonly depth: number; // 0.6..1.4
  readonly bright: boolean;
}

interface WindStreakSpec {
  readonly yNorm: number;
  readonly speed: number;
  readonly len: number;
  readonly phase: number;
}

export class CherryBlossomSystem {
  readonly width: number;
  readonly height: number;
  private readonly petals: readonly PetalSpec[];
  private readonly winds: readonly WindStreakSpec[];

  constructor(
    width: number,
    height: number,
    seed: number,
    count: number,
    quality: VfxQuality,
  ) {
    this.width = width;
    this.height = height;
    const rng = new SeededRandom(seed ^ 0x5d1e83);
    const qScale = QUALITY_PARTICLE_SCALE[quality];
    const actualCount = Math.max(12, Math.round(clamp(count, 10, 90) * qScale));

    const petals: PetalSpec[] = [];
    for (let i = 0; i < actualCount; i++) {
      const depth = rng.range(0.6, 1.45);
      petals.push({
        x0: rng.range(0, width),
        y0: rng.range(0, height),
        vx: -rng.range(26, 62) * depth,
        vy: rng.range(10, 26) * depth,
        swayAmp: rng.range(4, 14),
        swayFreq: rng.range(1.6, 3.2),
        rot0: rng.range(0, Math.PI * 2),
        omega: rng.sign() * rng.range(2.2, 5.8),
        phase: rng.range(0, Math.PI * 2),
        depth,
        bright: rng.chance(0.45),
      });
    }
    this.petals = petals;

    const windCount = Math.max(4, Math.round(9 * qScale));
    const winds: WindStreakSpec[] = [];
    for (let i = 0; i < windCount; i++) {
      winds.push({
        yNorm: rng.range(0.14, 0.88),
        speed: rng.range(110, 210),
        len: rng.range(28, 74),
        phase: rng.range(0, 1),
      });
    }
    this.winds = winds;
  }

  /**
   * Render drifting cherry blossom petals and thin wind trails.
   * @param driftTime Integrated petal clock (halts smoothly during Phase 3 concentration).
   * @param cutLines Active cut lines (in Phase 5, petals near a cut line split into two halves!).
   * @param splitElapsed Seconds elapsed since petals resumed in Phase 5 (0 before Phase 5).
   */
  render(
    surface: PixelSurface,
    palette: CompiledSamuraiPalette,
    driftTime: number,
    windSpeed: number,
    rotSpeed: number,
    opacity: number,
    windOpacity: number,
    cutLines: readonly CutLine[] = [],
    splitElapsed = 0,
  ): void {
    const a = clamp(opacity);
    if (a <= 0.01) return;

    const w = this.width;
    const h = this.height;
    const ws = clamp(windSpeed, 0.2, 2.2);
    const rs = clamp(rotSpeed, 0.2, 2.2);

    // 1. Thin atmospheric wind streaks
    const wa = clamp(windOpacity) * a * 0.42;
    if (wa > 0.02) {
      for (let i = 0; i < this.winds.length; i++) {
        const wd = this.winds[i];
        const cycle = (wd.phase + driftTime * (wd.speed * ws / (w + wd.len * 2))) % 1;
        const x1 = w + wd.len - cycle * (w + wd.len * 2);
        const y = wd.yNorm * h + Math.sin(driftTime * 1.4 + i) * 4;
        drawPixelLine(
          surface,
          x1,
          y,
          x1 + wd.len,
          y - 2,
          palette.bladeReflect,
          wa,
          palette.katanaEnergy,
          wa * 0.25,
        );
      }
    }

    // 2. Drifting cherry blossom petals (with split-in-half reaction along cut lines in Phase 5)
    for (let i = 0; i < this.petals.length; i++) {
      const pt = this.petals[i];
      const rawX = pt.x0 + pt.vx * ws * driftTime;
      const rawY = pt.y0 + pt.vy * ws * driftTime + Math.sin(driftTime * pt.swayFreq + pt.phase) * pt.swayAmp;
      const x = ((rawX % w) + w) % w;
      const y = ((rawY % h) + h) % h;
      const ang = pt.rot0 + pt.omega * rs * driftTime;
      const sz = pt.depth > 1.1 ? 2.6 : 1.7;
      const colMain = pt.bright ? palette.bladeReflect : palette.slashHighlight;
      const colTip = pt.bright ? palette.slashHighlight : palette.katanaEnergy;

      // Check if petal is intersected by any active katana cut line during Phase 5
      let slicedBy: CutLine | null = null;
      if (splitElapsed > 0 && cutLines.length > 0) {
        for (let c = 0; c < cutLines.length; c++) {
          const ln = cutLines[c];
          const dist = Math.abs((x - ln.x0) * ln.nx + (y - ln.y0) * ln.ny);
          if (dist < 10) {
            slicedBy = ln;
            break;
          }
        }
      }

      if (slicedBy) {
        // Split petal cleanly into two tiny halves drifting apart across the cut line!
        const sep = Math.min(9, splitElapsed * 22);
        const ax = x + slicedBy.nx * sep;
        const ay = y + slicedBy.ny * sep;
        const bx = x - slicedBy.nx * sep;
        const by = y - slicedBy.ny * sep;
        putPixel(surface, ax, ay, palette.peakEdge, a);
        putPixel(surface, ax + 1, ay, colMain, a * 0.85);
        putPixel(surface, bx, by, colMain, a);
        putPixel(surface, bx - 1, by + 1, colTip, a * 0.85);
        addLight(surface, ax, ay, palette.slashHighlight, 0.35 * a);
      } else {
        const dx = Math.cos(ang) * sz;
        const dy = Math.sin(ang) * sz * 0.7;
        drawPixelLine(surface, x - dx, y - dy, x + dx, y + dy, colMain, a * 0.92);
        if (pt.depth > 1.0) {
          putPixel(surface, x, y + 1, colTip, a * 0.75);
        }
        if (pt.bright) {
          addLight(surface, x, y, palette.katanaEnergy, 0.18 * a);
        }
      }
    }
  }
}
