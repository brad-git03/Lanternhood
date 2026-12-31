// Ballistic Screen Rupture (Phase 5–6 — 3.10s–4.50s).
// Connects the final central impact to the earlier barrage impact points with
// radial fractures, then blasts irregular angular foreground shards outward while
// preserving the captured cinematic foreground texture inside each fragment.

import { SeededRandom, clamp, easeOutCubic } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  drawLine,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { GunnerConfig, GunnerPaletteU32 } from './gunnerConfig';
import type { PersistentImpact } from './screenImpactController';

export interface BallisticShard {
  id: number;
  /** Polygon vertices in screen space (pre-explosion). */
  points: { x: number; y: number }[];
  cx: number;
  cy: number;
  /** Outward ballistic velocity (px/s). */
  vx: number;
  vy: number;
  /** Angular velocity (rad/s). */
  omega: number;
  /** Delay before fragment breaks free (inner shards fly first). */
  delay: number;
  /** True for inner core fragments that blast out rapidly. */
  isInner: boolean;
}

export interface BallisticRuptureModel {
  centerX: number;
  centerY: number;
  /** Primary fracture lines connecting center -> earlier barrage impacts -> screen edges. */
  connectingCracks: { x: number; y: number }[][];
  shards: BallisticShard[];
}

export function buildBallisticRuptureModel(
  w: number,
  h: number,
  impacts: readonly PersistentImpact[],
  cfg: GunnerConfig,
): BallisticRuptureModel {
  const rng = new SeededRandom(cfg.seed ^ 0x9e3779b1);
  const cx = w * 0.5;
  const cy = h * 0.49;
  const diag = Math.hypot(w, h) * 0.65;
  const innerR = Math.min(w, h) * 0.22 * cfg.ruptureSize;

  // Build radial spoke angles anchored through earlier non-center impact points first
  const angles: number[] = [];
  for (const imp of impacts) {
    if (!imp.isCenter) {
      angles.push(Math.atan2(imp.y - cy, imp.x - cx));
    }
  }

  const desiredSectors = clamp(Math.round(cfg.fragmentCount * 0.5), 6, 16);
  while (angles.length < desiredSectors) {
    const candidate = (angles.length / desiredSectors) * Math.PI * 2 + rng.range(-0.18, 0.18);
    angles.push(Math.atan2(Math.sin(candidate), Math.cos(candidate)));
  }
  angles.sort((a, b) => a - b);

  // Deduplicate overly narrow wedges
  const spokes: number[] = [];
  for (const a of angles) {
    if (spokes.length === 0 || a - spokes[spokes.length - 1] > 0.22) {
      spokes.push(a);
    }
  }
  if (spokes.length < 6) {
    spokes.length = 0;
    for (let i = 0; i < 8; i++) {
      spokes.push(-Math.PI + (i / 8) * Math.PI * 2 + rng.range(-0.12, 0.12));
    }
    spokes.sort((a, b) => a - b);
  }

  const connectingCracks: { x: number; y: number }[][] = [];
  const innerRingPts: { x: number; y: number }[] = [];
  const outerRingPts: { x: number; y: number }[] = [];

  for (let i = 0; i < spokes.length; i++) {
    const a = spokes[i];
    const rMid = innerR * rng.range(0.82, 1.24);
    const aJitter = a + rng.range(-0.08, 0.08);
    const midPt = { x: cx + Math.cos(aJitter) * rMid, y: cy + Math.sin(aJitter) * rMid };
    const outPt = { x: cx + Math.cos(a) * diag * 1.15, y: cy + Math.sin(a) * diag * 1.15 };

    innerRingPts.push(midPt);
    outerRingPts.push(outPt);

    // Jagged polyline for connecting crack visual
    const p1 = {
      x: cx + (midPt.x - cx) * 0.48 + rng.range(-5, 5),
      y: cy + (midPt.y - cy) * 0.48 + rng.range(-5, 5),
    };
    const p2 = {
      x: midPt.x + (outPt.x - midPt.x) * 0.42 + rng.range(-8, 8),
      y: midPt.y + (outPt.y - midPt.y) * 0.42 + rng.range(-8, 8),
    };
    connectingCracks.push([{ x: cx, y: cy }, p1, midPt, p2, outPt]);
  }

  const shards: BallisticShard[] = [];
  let shardId = 0;
  const speedMul = clamp(cfg.fragmentSpeed, 0.35, 2.2);

  for (let i = 0; i < spokes.length; i++) {
    const j = (i + 1) % spokes.length;
    const midAngle = Math.atan2(
      Math.sin(spokes[i]) + Math.sin(spokes[j]),
      Math.cos(spokes[i]) + Math.cos(spokes[j]),
    );

    // 1. Inner triangular/wedge shard right around the bullet hole
    const innerPts = [{ x: cx, y: cy }, innerRingPts[i], innerRingPts[j]];
    const icx = (innerPts[0].x + innerPts[1].x + innerPts[2].x) / 3;
    const icy = (innerPts[0].y + innerPts[1].y + innerPts[2].y) / 3;
    const innerSpd = rng.range(240, 380) * speedMul;
    shards.push({
      id: shardId++,
      points: innerPts,
      cx: icx,
      cy: icy,
      vx: Math.cos(midAngle) * innerSpd,
      vy: Math.sin(midAngle) * innerSpd,
      omega: rng.range(-2.6, 2.6),
      delay: rng.range(0.0, 0.05),
      isInner: true,
    });

    // 2. Outer large polygonal plate that blasts away from the center
    const outerPts = [innerRingPts[i], outerRingPts[i], outerRingPts[j], innerRingPts[j]];
    const ocx = (outerPts[0].x + outerPts[1].x + outerPts[2].x + outerPts[3].x) / 4;
    const ocy = (outerPts[0].y + outerPts[1].y + outerPts[2].y + outerPts[3].y) / 4;
    const outerSpd = rng.range(165, 275) * speedMul;
    shards.push({
      id: shardId++,
      points: outerPts,
      cx: ocx,
      cy: ocy,
      vx: Math.cos(midAngle) * outerSpd,
      vy: Math.sin(midAngle) * outerSpd,
      omega: rng.range(-0.95, 0.95),
      delay: rng.range(0.04, 0.14),
      isInner: false,
    });
  }

  return { centerX: cx, centerY: cy, connectingCracks, shards };
}

/** Render the connecting fracture network right at impact (before shards fully fly out). */
export function renderConnectingFractures(
  surface: PixelSurface,
  model: BallisticRuptureModel,
  growT: number,
  pal: GunnerPaletteU32,
  alpha = 1,
): void {
  if (growT <= 0.01 || alpha <= 0.01) return;
  const g = easeOutCubic(clamp(growT));
  for (const line of model.connectingCracks) {
    const segs = line.length - 1;
    const active = g * segs;
    for (let s = 0; s < segs; s++) {
      const st = clamp(active - s);
      if (st <= 0) break;
      const p0 = line[s];
      const p1 = line[s + 1];
      const ex = p0.x + (p1.x - p0.x) * st;
      const ey = p0.y + (p1.y - p0.y) * st;
      drawLine(surface, p0.x + 1, p0.y + 1, ex + 1, ey + 1, pal.dark, 2, alpha * 0.9);
      const col = s < 2 ? pal.peak : pal.energy;
      drawLine(surface, p0.x, p0.y, ex, ey, col, s === 0 ? 2 : 1, alpha);
      addLight(surface, (p0.x + ex) * 0.5, (p0.y + ey) * 0.5, pal.muzzle, alpha * 0.55);
    }
  }
}

/**
 * Render the actual shattered foreground polygons onto a 2D canvas, preserving the
 * captured foreground texture inside every shard as they blast outward radially.
 */
export function renderBallisticShardsCanvas(
  ctx: CanvasRenderingContext2D,
  foregroundCanvas: HTMLCanvasElement,
  model: BallisticRuptureModel,
  elapsed: number, // seconds since breakthrough impact (3.10s)
  cfg: GunnerConfig,
): void {
  if (elapsed < 0) return;

  for (const shard of model.shards) {
    const t = Math.max(0, elapsed - shard.delay);
    const fadeStart = shard.isInner ? 0.35 : 0.65;
    const fadeDur = shard.isInner ? 0.40 : 0.55;
    const alpha = clamp(1 - Math.max(0, t - fadeStart) / fadeDur);
    if (alpha <= 0.01) continue;

    // Decisive ballistic kick with gentle gravity pull on smaller inner shards
    const ease = t <= 0 ? 0 : Math.pow(t, 0.88);
    const dx = shard.vx * ease;
    const dy = shard.vy * ease + (shard.isInner ? t * t * 95 : t * t * 28);
    const rot = cfg.reducedMotion ? 0 : shard.omega * ease;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(shard.cx + dx, shard.cy + dy);
    ctx.rotate(rot);
    ctx.translate(-shard.cx, -shard.cy);

    ctx.beginPath();
    ctx.moveTo(shard.points[0].x, shard.points[0].y);
    for (let i = 1; i < shard.points.length; i++) {
      ctx.lineTo(shard.points[i].x, shard.points[i].y);
    }
    ctx.closePath();
    ctx.clip();

    // Draw the exact captured foreground cinematic texture inside this shard
    ctx.drawImage(foregroundCanvas, 0, 0);

    // Metallic sheared-edge highlight (hot brass/ivory fading into gunmetal)
    const edgeGlow = clamp(1 - t / 0.55);
    ctx.lineWidth = 2;
    ctx.strokeStyle = edgeGlow > 0.35 ? cfg.palette.peak : cfg.palette.brass;
    ctx.globalAlpha = alpha * (0.45 + edgeGlow * 0.55);
    ctx.stroke();

    ctx.restore();
  }
}

/** Scatter fine metallic splinters & sparks along the rupture edges onto the pixel surface. */
export function renderRuptureSplinters(
  surface: PixelSurface,
  model: BallisticRuptureModel,
  elapsed: number,
  cfg: GunnerConfig,
  pal: GunnerPaletteU32,
): void {
  if (elapsed <= 0 || elapsed > 1.15) return;
  const count = cfg.quality === 'low' ? 28 : cfg.quality === 'medium' ? 52 : 84;
  const speedMul = clamp(cfg.fragmentSpeed, 0.35, 2.2);

  for (let i = 0; i < count; i++) {
    const ang = ((i * 137.508) % 360) * (Math.PI / 180);
    const spd = (95 + ((i * 53) % 190)) * speedMul;
    const life = 0.55 + ((i * 17) % 10) * 0.055;
    if (elapsed > life) continue;

    const k = 1 - elapsed / life;
    const x = model.centerX + Math.cos(ang) * spd * elapsed;
    const y = model.centerY + Math.sin(ang) * spd * elapsed + elapsed * elapsed * 110;
    const c = i % 3 === 0 ? pal.peak : i % 3 === 1 ? pal.energy : pal.steel;

    putPixel(surface, x, y, c, k);
    if (i % 4 === 0) {
      putPixel(surface, x + 1, y, mixU32(c, pal.brass, 0.5), k * 0.85);
    }
    if (i % 3 !== 2) {
      addLight(surface, x, y, pal.muzzle, k * 0.45);
    }
  }
}
