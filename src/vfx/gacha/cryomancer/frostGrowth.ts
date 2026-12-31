// Procedural Frost Growth Generator (Phase 2 & Phase 3 closure).
// Precomputes a deterministic dendritic ice crystal field growing organically from all four
// corners and viewport edges toward the center, leaving a ragged central opening (~65-72%
// coverage at Phase 2 end) that freezes completely during Phase 3's frost pulse.

import {
  clamp,
  fbm2D,
  randHash,
  SeededRandom,
} from '../shared/seededRandom';
import {
  addLight,
  BAYER4,
  drawSparkle,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledCryoPalette, CryomancerTransitionConfig } from './cryomancerConfig';

interface FrostSparklePoint {
  readonly x: number;
  readonly y: number;
  readonly arrival: number;
  readonly size: number;
  readonly seed: number;
}

interface BranchSeg {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t0: number;
  t1: number;
  width: number;
  depth: number;
}

export class FrostGrowthField {
  readonly width: number;
  readonly height: number;
  /** Normalized arrival time: 0..1 during Phase 2, 1..1.42 for central closure in Phase 3. */
  readonly arrival: Float32Array;
  /** Crystalline facet ridge height (0..1) for ice veins, ridges, and frost highlights. */
  readonly ridge: Float32Array;
  /** Fine crystalline texture hash per pixel. */
  readonly grain: Float32Array;
  /** Sparkle points placed along the dendritic growth fronts. */
  readonly sparkles: readonly FrostSparklePoint[];

  constructor(
    width: number,
    height: number,
    config: Pick<
      CryomancerTransitionConfig,
      'seed' | 'frostBranchDensity' | 'iceThickness' | 'quality'
    >,
  ) {
    this.width = width;
    this.height = height;
    const total = width * height;
    this.arrival = new Float32Array(total);
    this.ridge = new Float32Array(total);
    this.grain = new Float32Array(total);

    const rng = new SeededRandom(config.seed ^ 0x51a7c3);
    const cx = width * 0.5;
    const cy = height * 0.5;
    const maxR = Math.hypot(cx, cy);
    const density = clamp(config.frostBranchDensity, 0.4, 1.8);
    const thickness = clamp(config.iceThickness, 0.5, 1.8);

    // 1. Initialize base arrival from viewport edges/corners modulated by anisotropic crystal noise.
    //    Corners start earliest (t ~ 0.0), edges around 0.06..0.22, center around 1.15..1.38.
    const noiseScale = 1 / Math.max(24, Math.min(width, height) * 0.095);
    const fineScale = noiseScale * 3.1;
    const seedA = config.seed + 17;
    const seedB = config.seed + 97;

    for (let y = 0; y < height; y++) {
      const ny = (y - cy) / (cy || 1);
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const nx = (x - cx) / (cx || 1);
        const radial = Math.hypot(nx, ny); // 0 at center, ~1.414 at corners
        // Edge proximity: 0 at border, 1 at center
        const edgeDist = Math.min(
          Math.min(x, width - 1 - x) / (width * 0.5),
          Math.min(y, height - 1 - y) / (height * 0.5),
        );
        // Anisotropic crystal-angled fBm for fern-like crystal edges
        const ang = Math.atan2(ny, nx);
        const sector = Math.cos(ang * 6) * 0.035;
        const n1 = fbm2D(x * noiseScale, y * noiseScale, seedA, 3);
        const n2 = fbm2D(x * fineScale, y * fineScale, seedB, 2);

        // Combine corner priority + radial/edge creep + organic crystalline fBm
        // (radial weighting keeps the central opening organic on both 16:9 and 9:16 viewports)
        const cornerBias = clamp(1.42 - radial * 0.96, 0, 1.42);
        const edgeBias = clamp(edgeDist * 1.32, 0, 1.42);
        const baseT = cornerBias * 0.65 + edgeBias * 0.35 + n1 * 0.25 + n2 * 0.11 + sector;

        const idx = row + x;
        this.arrival[idx] = clamp(baseT, 0.01, 1.42);
        // Subtle crystalline facet texture (dark atmospheric interior with delicate veins)
        const vein = 1 - Math.min(1, Math.abs(n2) * 3.8);
        const facet = clamp(0.45 + n1 * 0.55);
        this.ridge[idx] = clamp(vein * 0.42 + facet * 0.38);
        this.grain[idx] = randHash(x, y, config.seed + 313);
      }
    }

    // 2. Generate recursive dendritic ice branches from all 4 corners and perimeter edges.
    const segments: BranchSeg[] = [];
    const sparkles: FrostSparklePoint[] = [];

    const spawnBranch = (
      x: number,
      y: number,
      angle: number,
      len: number,
      startT: number,
      speed: number,
      widthPx: number,
      depth: number,
    ) => {
      const steps = depth === 0 ? 5 : depth === 1 ? 4 : 3;
      const stepLen = len / steps;
      let px = x;
      let py = y;
      let curA = angle;
      let curT = startT;
      let curW = widthPx;

      for (let s = 0; s < steps; s++) {
        // Subtle angular crystal bend
        curA += rng.range(-0.24, 0.24);
        const nx = px + Math.cos(curA) * stepLen;
        const ny = py + Math.sin(curA) * stepLen;
        const nextT = curT + (stepLen / (maxR * 0.68)) / speed;

        segments.push({
          x0: px,
          y0: py,
          x1: nx,
          y1: ny,
          t0: curT,
          t1: nextT,
          width: curW,
          depth,
        });

        // Sparkles along crystal tips and midpoints
        if (rng.chance(depth === 0 ? 0.55 : 0.35)) {
          sparkles.push({
            x: nx + rng.range(-2, 2),
            y: ny + rng.range(-2, 2),
            arrival: nextT,
            size: depth === 0 ? 2 : 1,
            seed: rng.int(1, 99999),
          });
        }

        // Recursive crystalline side fronds (±32° to ±54° like real ice dendrites)
        if (depth < 2 && s >= 0 && nextT < 1.05) {
          const branchProb = depth === 0 ? 0.85 : 0.62;
          if (rng.chance(branchProb)) {
            const side = rng.sign();
            const forkAngle = curA + side * rng.range(0.55, 0.92);
            spawnBranch(
              nx,
              ny,
              forkAngle,
              len * rng.range(0.42, 0.62),
              nextT,
              speed * rng.range(0.95, 1.2),
              Math.max(1.8, curW * 0.62),
              depth + 1,
            );
            // Often grow a symmetric paired needle on the opposite side
            if (depth === 0 && rng.chance(0.65)) {
              const oppAngle = curA - side * rng.range(0.55, 0.92);
              spawnBranch(
                nx,
                ny,
                oppAngle,
                len * rng.range(0.36, 0.54),
                nextT + 0.03,
                speed * rng.range(0.95, 1.18),
                Math.max(1.6, curW * 0.56),
                depth + 1,
              );
            }
          }
        }

        px = nx;
        py = ny;
        curT = nextT;
        curW = Math.max(1.5, curW * 0.82);
        if (px < -10 || px > width + 10 || py < -10 || py > height + 10) break;
      }
    };

    // Corner clusters (all 4 corners shoot strong dendritic fronds inward)
    const corners: [number, number][] = [
      [0, 0],
      [width - 1, 0],
      [0, height - 1],
      [width - 1, height - 1],
    ];
    const branchesPerCorner = Math.max(2, Math.round(3.5 * density));
    for (const [kx, ky] of corners) {
      const toCenter = Math.atan2(cy - ky, cx - kx);
      for (let i = 0; i < branchesPerCorner; i++) {
        const spread = (i - (branchesPerCorner - 1) * 0.5) * 0.34 + rng.range(-0.12, 0.12);
        const speed = rng.range(0.88, 1.38);
        const len = maxR * rng.range(0.54, 0.78);
        spawnBranch(
          kx,
          ky,
          toCenter + spread,
          len,
          rng.range(0.0, 0.08),
          speed,
          rng.range(9.5, 14.5) * thickness,
          0,
        );
      }
    }

    // Perimeter edge seeds (top, bottom, left, right)
    const edgeSeeds = Math.max(8, Math.round(18 * density));
    for (let i = 0; i < edgeSeeds; i++) {
      const side = i % 4;
      let sx = 0;
      let sy = 0;
      if (side === 0) {
        sx = rng.range(width * 0.12, width * 0.88);
        sy = 0;
      } else if (side === 1) {
        sx = rng.range(width * 0.12, width * 0.88);
        sy = height - 1;
      } else if (side === 2) {
        sx = 0;
        sy = rng.range(height * 0.14, height * 0.86);
      } else {
        sx = width - 1;
        sy = rng.range(height * 0.14, height * 0.86);
      }
      const toCenter = Math.atan2(cy - sy, cx - sx) + rng.range(-0.38, 0.38);
      const speed = rng.range(0.8, 1.32);
      const len = Math.min(width, height) * rng.range(0.36, 0.56);
      spawnBranch(
        sx,
        sy,
        toCenter,
        len,
        rng.range(0.06, 0.24),
        speed,
        rng.range(6.5, 11.0) * thickness,
        0,
      );
    }

    // 3. Carve dendritic branch arrival & crystalline ridges into the field.
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const dx = seg.x1 - seg.x0;
      const dy = seg.y1 - seg.y0;
      const len2 = dx * dx + dy * dy || 1;
      const pad = Math.ceil(seg.width + 2);
      const minX = Math.max(0, Math.floor(Math.min(seg.x0, seg.x1) - pad));
      const maxX = Math.min(width - 1, Math.ceil(Math.max(seg.x0, seg.x1) + pad));
      const minY = Math.max(0, Math.floor(Math.min(seg.y0, seg.y1) - pad));
      const maxY = Math.min(height - 1, Math.ceil(Math.max(seg.y0, seg.y1) + pad));
      const r2 = seg.width * seg.width;

      for (let y = minY; y <= maxY; y++) {
        const row = y * width;
        for (let x = minX; x <= maxX; x++) {
          const u = clamp(((x - seg.x0) * dx + (y - seg.y0) * dy) / len2);
          const px = seg.x0 + dx * u;
          const py = seg.y0 + dy * u;
          const dist2 = (x - px) * (x - px) + (y - py) * (y - py);
          if (dist2 > r2) continue;
          const dNorm = Math.sqrt(dist2) / seg.width; // 0 on spine, 1 at edge
          // Keep central opening protected during Phase 2 (so snowflake sits in an open heart)
          const centerDist = Math.hypot((x - cx) / (width * 0.31), (y - cy) / (height * 0.35));
          const centerGuard = centerDist < 1 ? (1 - centerDist) * 0.48 : 0;

          const segT = seg.t0 + (seg.t1 - seg.t0) * u + dNorm * 0.18 + centerGuard;
          const idx = row + x;
          if (segT < this.arrival[idx]) {
            this.arrival[idx] = segT;
          }
          // Subtle dendritic ridge modulated by crystal grain so it reads as frosted glass, not laser lines
          const spineRidge =
            (1 - dNorm) *
            (seg.depth === 0 ? 0.68 : seg.depth === 1 ? 0.58 : 0.5) *
            (0.65 + 0.35 * this.grain[idx]);
          if (spineRidge > this.ridge[idx]) {
            this.ridge[idx] = spineRidge;
          }
        }
      }
    }

    this.sparkles = sparkles;
  }

  /**
   * Estimate fraction of viewport pixels frozen at a given combined progress.
   * Useful for automated tests verifying 60-75% Phase 2 coverage and 100% Phase 3 closure.
   */
  coverageAt(phase2Progress: number, closureProgress: number, speed = 1): number {
    const threshold = this.computeThreshold(phase2Progress, closureProgress, speed);
    let frozen = 0;
    const n = this.arrival.length;
    for (let i = 0; i < n; i++) {
      if (this.arrival[i] <= threshold) frozen++;
    }
    return frozen / n;
  }

  private computeThreshold(phase2Progress: number, closureProgress: number, speed: number): number {
    // At phase2Progress = 1.0, closureProgress = 0.0 -> ~65-72% coverage, leaving an organic central opening
    // At closureProgress = 1.0 -> threshold >= 1.55 (guarantees 100% opaque coverage)
    const p2 = clamp(phase2Progress) * 0.64 * clamp(speed, 0.5, 1.8);
    const p3 = clamp(closureProgress) * 1.12;
    return p2 + p3;
  }

  /**
   * Render the frost overlay onto a dual-buffer PixelSurface.
   * @param phase2Progress 0..1 during Phase 2 (1 afterward)
   * @param closureProgress 0..1 during Phase 3's final freeze closure (1 in Phase 4-5)
   */
  render(
    surface: PixelSurface,
    palette: CompiledCryoPalette,
    phase2Progress: number,
    closureProgress: number,
    config: Pick<CryomancerTransitionConfig, 'frostGrowthSpeed' | 'glowIntensity'>,
    time: number,
  ): void {
    const threshold = this.computeThreshold(phase2Progress, closureProgress, config.frostGrowthSpeed);
    if (threshold <= 0.005) return;

    const w = this.width;
    const h = this.height;
    const arr = this.arrival;
    const rdg = this.ridge;
    const grn = this.grain;
    const colBuf = surface.color;
    const lightBuf = surface.light;
    const glowK = clamp(config.glowIntensity, 0, 1.8);

    const cDeep = palette.deepDark;
    const cNavy = palette.bgNavy;
    const cDark = palette.darkIce;
    const cMid = palette.midIce;
    const cCyan = palette.glowCyan;
    const cCrystal = palette.crystalLight;
    const cFrost = palette.frostWhite;

    const frontWidth = 0.085;
    const solidDepth = 0.24;
    const fullClosed = closureProgress >= 0.98;

    const cyanR = cCyan & 255;
    const cyanG = (cCyan >>> 8) & 255;
    const cyanB = (cCyan >>> 16) & 255;

    for (let y = 0; y < h; y++) {
      const row = y * w;
      const bayerRow = (y & 3) << 2;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        const delta = threshold - arr[i];
        if (delta <= 0) continue;

        const bayer = BAYER4[bayerRow | (x & 3)];
        // Leading edge feathered with ordered pixel dithering; fully opaque once closed
        if (!fullClosed && delta < frontWidth) {
          const edgeAlpha = delta / frontWidth;
          if (edgeAlpha < bayer * 0.92) continue;
        }

        const r = rdg[i];
        const g = grn[i];
        const thicknessT = clamp(delta / solidDepth);

        let pixelColor: number;
        let lightBoost = 0;

        if (!fullClosed && delta < frontWidth * 0.6) {
          // Glowing cyan leading crystallization rim
          pixelColor = r > 0.55 ? cFrost : r > 0.34 ? cCrystal : cCyan;
          lightBoost = (0.52 + r * 0.38) * glowK;
        } else if (r > 0.74 && g > 0.42) {
          // Delicate crystalline frost highlight vein
          pixelColor = thicknessT > 0.65 ? cMid : cCrystal;
          lightBoost = (thicknessT > 0.65 ? 0.08 : 0.22) * glowK;
        } else if (r > 0.54) {
          // Medium ice crystal facet
          pixelColor = thicknessT > 0.55 ? cDark : cMid;
          lightBoost = 0.04 * glowK;
        } else if (r > 0.32) {
          // Dark frozen ice body
          pixelColor = thicknessT > 0.65 && g < 0.55 ? cNavy : cDark;
        } else {
          // Deep dark frozen glass interior (keeps dark atmospheric tone so snowflake & cracks pop)
          pixelColor = g < 0.42 ? cDeep : cNavy;
        }

        colBuf[i] = pixelColor;

        if (lightBoost > 0.01) {
          const d = lightBuf[i];
          const lr = Math.min(255, (d & 255) + cyanR * lightBoost) | 0;
          const lg = Math.min(255, ((d >>> 8) & 255) + cyanG * lightBoost) | 0;
          const lb = Math.min(255, ((d >>> 16) & 255) + cyanB * lightBoost) | 0;
          lightBuf[i] = (255 << 24) | (lb << 16) | (lg << 8) | lr;
        }
      }
    }

    // Active crystallization sparkles along the growing frost fronts
    if (!fullClosed && phase2Progress > 0.02) {
      for (let i = 0; i < this.sparkles.length; i++) {
        const sp = this.sparkles[i];
        const age = threshold - sp.arrival;
        if (age < -0.02 || age > 0.24) continue;
        const twinkle = 0.5 + 0.5 * Math.sin(time * 18 + sp.seed);
        if (twinkle < 0.25) continue;
        const rad = age < 0.1 ? sp.size + 1 : sp.size;
        drawSparkle(
          surface,
          sp.x,
          sp.y,
          rad,
          cFrost,
          cCyan,
          0.55 * glowK * (1 - clamp(age / 0.24)),
        );
      }
    } else if (closureProgress > 0.5) {
      // Subtle dormant crystalline glints on the frozen glass
      for (let i = 0; i < this.sparkles.length; i += 3) {
        const sp = this.sparkles[i];
        const glint = Math.sin(time * 4 + sp.seed);
        if (glint > 0.88) {
          addLight(surface, sp.x, sp.y, cCrystal, 0.35 * glowK);
        }
      }
    }
  }
}
