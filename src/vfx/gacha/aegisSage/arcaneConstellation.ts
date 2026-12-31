// Arcane Constellation Generator (Phase 1 — Arcane Calibration, 0.00s–0.70s).
// Spawns luminous celestial-blue and golden arcane nodes that drift intentionally
// onto a sacred astrolabe lattice and link via thin geometric energy threads.

import { clamp, easeInOutCubic, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  fillDisc,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { AegisPaletteU32, AegisSageConfig } from './aegisSageConfig';

export interface ArcaneNode {
  id: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  activateAt: number;
  ring: number;
  neighbors: number[];
}

export function buildArcaneConstellation(
  w: number,
  h: number,
  cfg: AegisSageConfig,
): ArcaneNode[] {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const minDim = Math.min(w, h);
  const count = clamp(Math.round(cfg.nodeCount), 8, 18);
  const nodes: ArcaneNode[] = [];

  // Node 0: Central celestial anchor
  nodes.push({
    id: 0,
    startX: cx,
    startY: cy,
    targetX: cx,
    targetY: cy,
    activateAt: 0.04,
    ring: 0,
    neighbors: [],
  });

  // Inner hexagon (6 nodes) + outer astrolabe ring (remaining nodes)
  const innerN = Math.min(6, count - 1);
  const outerN = Math.max(0, count - 1 - innerN);
  const r1 = minDim * 0.21;
  const r2 = minDim * 0.38;

  for (let i = 0; i < innerN; i++) {
    const a = (i / innerN) * Math.PI * 2 - Math.PI * 0.5;
    const tx = cx + Math.cos(a) * r1;
    const ty = cy + Math.sin(a) * r1;
    const driftAng = a + (randHash(cfg.seed + 100 + i * 23) - 0.5) * 0.9;
    const driftD = 26 + randHash(cfg.seed + 100 + i * 41) * 32;
    nodes.push({
      id: nodes.length,
      startX: tx + Math.cos(driftAng) * driftD,
      startY: ty + Math.sin(driftAng) * driftD,
      targetX: tx,
      targetY: ty,
      activateAt: 0.08 + i * 0.045,
      ring: 1,
      neighbors: [0],
    });
  }

  for (let i = 0; i < outerN; i++) {
    const a = (i / outerN) * Math.PI * 2 - Math.PI * 0.5 + Math.PI / Math.max(1, outerN);
    const tx = cx + Math.cos(a) * r2;
    const ty = cy + Math.sin(a) * r2;
    const driftAng = a + (randHash(cfg.seed + 250 + i * 31) - 0.5) * 0.8;
    const driftD = 30 + randHash(cfg.seed + 250 + i * 53) * 38;
    const nearestInner = 1 + (i % innerN);
    nodes.push({
      id: nodes.length,
      startX: tx + Math.cos(driftAng) * driftD,
      startY: ty + Math.sin(driftAng) * driftD,
      targetX: tx,
      targetY: ty,
      activateAt: 0.20 + i * 0.04,
      ring: 2,
      neighbors: [nearestInner],
    });
  }

  // Ring-to-ring cyclic connections
  for (let i = 0; i < innerN; i++) {
    const curr = 1 + i;
    const next = 1 + ((i + 1) % innerN);
    nodes[curr].neighbors.push(next);
  }
  for (let i = 0; i < outerN; i++) {
    const curr = 1 + innerN + i;
    const next = 1 + innerN + ((i + 1) % outerN);
    nodes[curr].neighbors.push(next);
  }

  return nodes;
}

export function renderArcaneConstellation(
  surface: PixelSurface,
  nodes: readonly ArcaneNode[],
  time: number,
  fade: number,
  cfg: AegisSageConfig,
  pal: AegisPaletteU32,
): void {
  if (fade <= 0.02 || nodes.length === 0) return;
  const glow = cfg.glowIntensity * fade;

  // Compute current calibrated position for every node
  const pos: { x: number; y: number; alpha: number }[] = [];
  for (const n of nodes) {
    const age = time - n.activateAt;
    if (age <= 0) {
      pos.push({ x: n.startX, y: n.startY, alpha: 0 });
      continue;
    }
    const moveT = easeInOutCubic(clamp(age / 0.36));
    const a = easeOutCubic(clamp(age / 0.14)) * fade;
    pos.push({
      x: n.startX + (n.targetX - n.startX) * moveT,
      y: n.startY + (n.targetY - n.startY) * moveT,
      alpha: a,
    });
  }

  // 1. Thin golden-ivory & celestial-blue constellation connection lines
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const p0 = pos[i];
    if (p0.alpha <= 0.05) continue;

    for (const nb of n.neighbors) {
      const p1 = pos[nb];
      if (!p1 || p1.alpha <= 0.05) continue;
      const lineAge = time - Math.max(n.activateAt, nodes[nb].activateAt) - 0.06;
      if (lineAge <= 0) continue;

      const drawT = easeOutCubic(clamp(lineAge / 0.22));
      const ex = p0.x + (p1.x - p0.x) * drawT;
      const ey = p0.y + (p1.y - p0.y) * drawT;
      const la = Math.min(p0.alpha, p1.alpha) * 0.72;
      const isGoldEdge = n.ring === 2 || nb === 0;
      const col = isGoldEdge ? pal.gold : pal.highlight;
      drawLine(surface, p0.x, p0.y, ex, ey, col, 1, la);
      addLight(surface, (p0.x + ex) * 0.5, (p0.y + ey) * 0.5, pal.illum, la * 0.28 * glow);
    }
  }

  // 2. Luminous arcane nodes with 4-point star glints
  for (let i = 0; i < nodes.length; i++) {
    const p = pos[i];
    if (p.alpha <= 0.04) continue;
    const isCore = i === 0;
    const r = isCore ? 3.5 : 2.2;
    const col = isCore || nodes[i].ring === 1 ? pal.gold : pal.highlight;
    fillDisc(surface, p.x, p.y, r, col, p.alpha);
    putPixel(surface, p.x, p.y, pal.peak, p.alpha);
    const arm = isCore ? 7 : 4;
    drawLine(surface, p.x - arm, p.y, p.x + arm, p.y, mixU32(col, pal.peak, 0.5), 1, p.alpha * 0.8);
    drawLine(surface, p.x, p.y - arm, p.x, p.y + arm, mixU32(col, pal.peak, 0.5), 1, p.alpha * 0.8);
    addRadialGlow(surface, p.x, p.y, isCore ? 18 : 10, pal.highlight, p.alpha * 0.5 * glow);
  }
}
