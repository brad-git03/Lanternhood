// Procedural Ice Fracture Generator (Phase 5 — Fracture of Eternity).
// Builds a watertight clipped Voronoi shard tessellation around the central impact point,
// displaces shared edges into jagged crystalline cracks, and orders crack propagation
// radially from center outward so Phase 6's shatter shards match the exact fracture geometry.

import { clamp, easeOutQuad, randHash, SeededRandom } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  drawPixelLine,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledCryoPalette, CryomancerTransitionConfig } from './cryomancerConfig';

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface FractureShardPolygon {
  readonly id: number;
  /** Jagged clockwise/CCW polygon vertices in virtual viewport coordinates. */
  readonly vertices: readonly Vec2[];
  /** Polygon centroid in virtual viewport coordinates. */
  readonly cx: number;
  readonly cy: number;
  /** Polygon area in square virtual pixels. */
  readonly area: number;
  /** Radial distance of centroid from impact center. */
  readonly distFromCenter: number;
  /** Ring tier: 0 = inner impact shards, 1 = mid shards, 2 = outer shards. */
  readonly ring: number;
}

export interface FractureCrackEdge {
  readonly points: readonly Vec2[];
  /** Propagation start/end in normalized Phase 5 progress [0, 1]. */
  readonly startT: number;
  readonly endT: number;
  /** 0 = primary radial crack, 1 = secondary branch, 2 = tertiary cross-fracture. */
  readonly rank: 0 | 1 | 2;
}

interface PrematureChip {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly triggerT: number;
  readonly size: number;
}

/** Clip a convex polygon against half-plane (p - mid) · normal <= 0. */
function clipPolygonHalfPlane(poly: Vec2[], mx: number, my: number, nx: number, ny: number): Vec2[] {
  if (poly.length === 0) return [];
  const out: Vec2[] = [];
  const len = poly.length;
  for (let i = 0; i < len; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % len];
    const da = (a.x - mx) * nx + (a.y - my) * ny;
    const db = (b.x - mx) * nx + (b.y - my) * ny;
    const inA = da <= 0;
    const inB = db <= 0;
    if (inA && inB) {
      out.push(b);
    } else if (inA && !inB) {
      const t = da / (da - db || 1e-6);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    } else if (!inA && inB) {
      const t = da / (da - db || 1e-6);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      out.push(b);
    }
  }
  return out;
}

function quantKey(x: number, y: number): string {
  return `${Math.round(x * 2)},${Math.round(y * 2)}`;
}

function edgeKey(a: Vec2, b: Vec2): { key: string; reversed: boolean } {
  const ka = quantKey(a.x, a.y);
  const kb = quantKey(b.x, b.y);
  if (ka <= kb) return { key: `${ka}|${kb}`, reversed: false };
  return { key: `${kb}|${ka}`, reversed: true };
}

/** Deterministically subdivide a shared edge into a jagged crystalline polyline. */
function jaggedEdgePoints(a: Vec2, b: Vec2, seed: number, jagScale: number): Vec2[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 12) return [a, b];

  const nx = -dy / len;
  const ny = dx / len;
  const segs = len > 72 ? 4 : len > 34 ? 3 : 2;
  const pts: Vec2[] = [a];
  for (let i = 1; i < segs; i++) {
    const u = i / segs;
    const h = randHash(seed, i, Math.round(a.x + b.x), Math.round(a.y + b.y)) * 2 - 1;
    // Taper jag near endpoints so vertices stay locked cleanly
    const amp = Math.min(11, len * 0.11 * jagScale) * Math.sin(u * Math.PI);
    pts.push({
      x: a.x + dx * u + nx * h * amp,
      y: a.y + dy * u + ny * h * amp,
    });
  }
  pts.push(b);
  return pts;
}

export class IceFractureField {
  readonly width: number;
  readonly height: number;
  readonly impactX: number;
  readonly impactY: number;
  readonly shards: readonly FractureShardPolygon[];
  readonly cracks: readonly FractureCrackEdge[];
  private readonly chips: readonly PrematureChip[];

  constructor(
    width: number,
    height: number,
    config: Pick<CryomancerTransitionConfig, 'seed' | 'largeShardCount' | 'crackDensity'>,
  ) {
    this.width = width;
    this.height = height;
    this.impactX = width * 0.5;
    this.impactY = height * 0.5;

    const rng = new SeededRandom(config.seed ^ 0x9b2e41);
    const totalSites = clamp(Math.round(config.largeShardCount), 12, 80);
    const jagScale = clamp(config.crackDensity, 0.5, 1.8);
    const maxR = Math.hypot(this.impactX, this.impactY);

    // 1. Place radial-organic Voronoi shard sites in 3 rings around the central impact point.
    const sites: { x: number; y: number; ring: number }[] = [];
    const innerCount = Math.max(5, Math.round(totalSites * 0.22));
    const midCount = Math.max(6, Math.round(totalSites * 0.34));
    const outerCount = Math.max(6, totalSites - innerCount - midCount);

    const addRing = (count: number, rMin: number, rMax: number, ring: number) => {
      const baseRot = rng.range(0, Math.PI * 2);
      for (let i = 0; i < count; i++) {
        const a = baseRot + ((i + rng.range(-0.28, 0.28)) / count) * Math.PI * 2;
        const r = rng.range(rMin, rMax);
        const sx = clamp(this.impactX + Math.cos(a) * r * (width / (2 * Math.min(width, height) * 0.68)), 6, width - 6);
        const sy = clamp(this.impactY + Math.sin(a) * r * (height / (2 * Math.min(width, height) * 0.68)), 6, height - 6);
        sites.push({ x: sx, y: sy, ring });
      }
    };

    const minDim = Math.min(width, height);
    addRing(innerCount, minDim * 0.08, minDim * 0.21, 0);
    addRing(midCount, minDim * 0.24, minDim * 0.44, 1);
    addRing(outerCount, minDim * 0.46, minDim * 0.72, 2);

    // 2. Compute exact clipped Voronoi polygons inside [0, width] x [0, height].
    const sharedEdges = new Map<string, Vec2[]>();
    const rawCracks = new Map<string, { pts: Vec2[]; d0: number; d1: number; border: boolean }>();
    const shards: FractureShardPolygon[] = [];

    const isOnViewportBorder = (a: Vec2, b: Vec2): boolean => {
      const eps = 1.5;
      return (
        (a.x <= eps && b.x <= eps) ||
        (a.x >= width - eps && b.x >= width - eps) ||
        (a.y <= eps && b.y <= eps) ||
        (a.y >= height - eps && b.y >= height - eps)
      );
    };

    for (let i = 0; i < sites.length; i++) {
      const si = sites[i];
      let poly: Vec2[] = [
        { x: 0, y: 0 },
        { x: width, y: 0 },
        { x: width, y: height },
        { x: 0, y: height },
      ];

      for (let j = 0; j < sites.length; j++) {
        if (i === j) continue;
        const sj = sites[j];
        const mx = (si.x + sj.x) * 0.5;
        const my = (si.y + sj.y) * 0.5;
        const nx = sj.x - si.x;
        const ny = sj.y - si.y;
        poly = clipPolygonHalfPlane(poly, mx, my, nx, ny);
        if (poly.length < 3) break;
      }

      if (poly.length < 3) continue;

      // Replace each internal Voronoi edge with its shared jagged crystalline polyline
      const jaggedVerts: Vec2[] = [];
      for (let e = 0; e < poly.length; e++) {
        const a = poly[e];
        const b = poly[(e + 1) % poly.length];
        const border = isOnViewportBorder(a, b);
        if (border) {
          jaggedVerts.push(a);
          continue;
        }
        const { key, reversed } = edgeKey(a, b);
        let pts = sharedEdges.get(key);
        if (!pts) {
          const canonicalA = reversed ? b : a;
          const canonicalB = reversed ? a : b;
          pts = jaggedEdgePoints(canonicalA, canonicalB, config.seed + sharedEdges.size * 37, jagScale);
          sharedEdges.set(key, pts);

          const da = Math.hypot(canonicalA.x - this.impactX, canonicalA.y - this.impactY);
          const db = Math.hypot(canonicalB.x - this.impactX, canonicalB.y - this.impactY);
          // Orient crack edge outward from impact center
          const outwardPts = da <= db ? pts : [...pts].reverse();
          rawCracks.set(key, {
            pts: outwardPts,
            d0: Math.min(da, db),
            d1: Math.max(da, db),
            border: false,
          });
        }
        if (reversed) {
          for (let k = pts.length - 1; k >= 1; k--) jaggedVerts.push(pts[k]);
        } else {
          for (let k = 0; k < pts.length - 1; k++) jaggedVerts.push(pts[k]);
        }
      }

      // Compute polygon area and centroid
      let area2 = 0;
      let cx = 0;
      let cy = 0;
      for (let k = 0; k < jaggedVerts.length; k++) {
        const p0 = jaggedVerts[k];
        const p1 = jaggedVerts[(k + 1) % jaggedVerts.length];
        const cross = p0.x * p1.y - p1.x * p0.y;
        area2 += cross;
        cx += (p0.x + p1.x) * cross;
        cy += (p0.y + p1.y) * cross;
      }
      const area = Math.abs(area2) * 0.5;
      if (area < 8) continue;
      cx /= 3 * area2;
      cy /= 3 * area2;

      shards.push({
        id: shards.length,
        vertices: jaggedVerts,
        cx,
        cy,
        area,
        distFromCenter: Math.hypot(cx - this.impactX, cy - this.impactY),
        ring: si.ring,
      });
    }

    // 3. Build progressive crack propagation schedule from the impact center outward.
    const cracks: FractureCrackEdge[] = [];
    const chips: PrematureChip[] = [];

    // First, add 5-7 dramatic primary radial stress cracks right from exact (impactX, impactY)
    // to nearby Voronoi vertices so the impact visibly originates at the snowflake's core.
    const radialCount = clamp(Math.round(6 * jagScale), 4, 10);
    for (let i = 0; i < radialCount; i++) {
      const baseAngle = (i / radialCount) * Math.PI * 2 + rng.range(-0.18, 0.18);
      const reach = maxR * rng.range(0.65, 1.05);
      const endPt = {
        x: this.impactX + Math.cos(baseAngle) * reach,
        y: this.impactY + Math.sin(baseAngle) * reach,
      };
      const pts = jaggedEdgePoints({ x: this.impactX, y: this.impactY }, endPt, config.seed + 700 + i * 19, jagScale * 1.15);
      const startT = i * 0.03;
      const endT = clamp(startT + rng.range(0.28, 0.44), 0.15, 0.72);
      cracks.push({ points: pts, startT, endT, rank: 0 });
    }

    // Next, schedule all Voronoi shard boundaries by radial distance + angular alignment.
    for (const c of rawCracks.values()) {
      const pStart = c.pts[0];
      const pEnd = c.pts[c.pts.length - 1];
      const vx = pEnd.x - pStart.x;
      const vy = pEnd.y - pStart.y;
      const vLen = Math.hypot(vx, vy) || 1;
      const rx = pStart.x - this.impactX;
      const ry = pStart.y - this.impactY;
      const rLen = Math.hypot(rx, ry) || 1;
      // Radial alignment: 1 = pointing straight outward, 0 = tangential cross-crack
      const radialAlign = Math.abs((vx * rx + vy * ry) / (vLen * rLen));

      const normD0 = clamp(c.d0 / maxR);
      const normD1 = clamp(c.d1 / maxR);

      let rank: 0 | 1 | 2;
      let startT: number;
      let endT: number;

      if (radialAlign > 0.65 && normD0 < 0.5) {
        rank = 0;
        startT = 0.05 + normD0 * 0.42;
        endT = clamp(startT + 0.12 + (normD1 - normD0) * 0.48, startT + 0.08, 0.85);
      } else if (radialAlign > 0.35) {
        rank = 1;
        startT = 0.22 + normD0 * 0.48;
        endT = clamp(startT + 0.1 + (normD1 - normD0) * 0.36, startT + 0.08, 0.94);
      } else {
        rank = 2;
        startT = 0.44 + normD0 * 0.40;
        endT = clamp(startT + 0.12, startT + 0.06, 0.98);
      }

      cracks.push({ points: c.pts, startT, endT, rank });

      // Spawn a premature flaking ice chip at some crack junctions
      if (rng.chance(0.32)) {
        const ang = Math.atan2(pStart.y - this.impactY, pStart.x - this.impactX) + rng.range(-0.6, 0.6);
        const spd = rng.range(18, 55);
        chips.push({
          x: pStart.x,
          y: pStart.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - rng.range(10, 28),
          triggerT: startT + 0.04,
          size: rng.chance(0.35) ? 2 : 1,
        });
      }
    }

    this.shards = shards;
    this.cracks = cracks;
    this.chips = chips;
  }

  /**
   * Render progressive fracture propagation onto the dual-buffer PixelSurface.
   * @param progress 0..1 across Phase 5 (Fracture of Eternity)
   */
  render(
    surface: PixelSurface,
    palette: CompiledCryoPalette,
    progress: number,
    glowIntensity: number,
  ): void {
    const p = clamp(progress);
    if (p <= 0.005) return;

    const glow = clamp(glowIntensity, 0, 1.8);

    // Increasing bright cyan-white light leaking from the central impact core
    const impactLight = easeOutQuad(p);
    addRadialGlow(
      surface,
      this.impactX,
      this.impactY,
      18 + 68 * impactLight,
      p > 0.72 ? palette.frostWhite : palette.glowCyan,
      (0.35 + 0.95 * impactLight) * glow,
    );

    // Draw each crack edge up to its current propagation progress
    for (let i = 0; i < this.cracks.length; i++) {
      const crack = this.cracks[i];
      if (p <= crack.startT) continue;
      const localT = clamp((p - crack.startT) / (crack.endT - crack.startT || 0.01));
      const pts = crack.points;
      const totalSegs = pts.length - 1;
      const exactSeg = localT * totalSegs;
      const fullSegs = Math.floor(exactSeg);
      const frac = exactSeg - fullSegs;

      const isPrimary = crack.rank === 0;
      const leakStrength = (isPrimary ? 0.62 : crack.rank === 1 ? 0.42 : 0.28) * (0.6 + 0.55 * p) * glow;
      const edgeCol = isPrimary && p > 0.5 ? palette.frostWhite : palette.crystalLight;

      for (let s = 0; s <= fullSegs && s < totalSegs; s++) {
        const a = pts[s];
        const b = pts[s + 1];
        const ex = s === fullSegs ? a.x + (b.x - a.x) * frac : b.x;
        const ey = s === fullSegs ? a.y + (b.y - a.y) * frac : b.y;

        // Dark shadowed crack interior offset by 1px for glass depth
        drawPixelLine(surface, a.x + 1, a.y + 1, ex + 1, ey + 1, palette.deepDark, 0.95);
        if (isPrimary) {
          drawPixelLine(surface, a.x - 1, a.y, ex - 1, ey, palette.bgNavy, 0.75);
        }

        // Thin bright crystalline edge + cyan light leak
        drawPixelLine(
          surface,
          a.x,
          a.y,
          ex,
          ey,
          edgeCol,
          0.98,
          palette.glowCyan,
          leakStrength,
        );

        // Bright white-cyan spark right at the advancing fracture tip
        if (s === fullSegs && localT < 0.99) {
          putPixel(surface, ex, ey, palette.peakWhite, 1);
          addLight(surface, ex, ey, palette.frostWhite, 0.85 * glow);
        }
      }
    }

    // Premature tiny ice chips flaking off newly formed junctions
    for (let i = 0; i < this.chips.length; i++) {
      const chip = this.chips[i];
      if (p < chip.triggerT) continue;
      const dt = (p - chip.triggerT) * 0.8; // approximate seconds in Phase 5
      const cx = chip.x + chip.vx * dt;
      const cy = chip.y + chip.vy * dt + 120 * dt * dt;
      const alpha = clamp(1 - dt * 1.4);
      if (alpha <= 0.05) continue;
      putPixel(surface, cx, cy, palette.frostWhite, alpha);
      if (chip.size > 1) {
        putPixel(surface, cx + 1, cy, palette.crystalLight, alpha * 0.8);
        putPixel(surface, cx, cy + 1, palette.glowCyan, alpha * 0.8);
      }
      addLight(surface, cx, cy, palette.crystalLight, 0.4 * alpha * glow);
    }
  }
}
