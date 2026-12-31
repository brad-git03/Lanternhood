// Celestial Sanctuary Expansion (Phase 3–5 panel projection & expansion math).
// Projects the 19 hexagonal dome panels onto screen coordinates with spherical
// foreshortening in Phase 3–4, then smoothly expands them outward to enclose the
// full viewport in Phase 5 while preserving crisp hexagonal proportions.

import { clamp, easeInOutCubic } from '../shared/seededRandom';
import type { AegisSageConfig } from './aegisSageConfig';
import type { BarrierAssembly } from './barrierAssembly';

export interface ProjectedPanel {
  id: number;
  x: number;
  y: number;
  radius: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  depth: number;
  buildT: number;
  opacity: number;
  runeKind: number;
}

export function projectSanctuaryPanels(
  assembly: BarrierAssembly,
  w: number,
  h: number,
  time: number,
  p5Start: number,
  p5End: number,
  cfg: AegisSageConfig,
): ProjectedPanel[] {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const minDim = Math.min(w, h);
  const maxDim = Math.max(w, h);

  // Expansion factor: 0 during Phase 3–4, 0 -> 1 across Phase 5
  const expDur = Math.max(0.15, p5End - p5Start);
  const expRaw = time <= p5Start ? 0 : clamp(((time - p5Start) / expDur) * cfg.expansionSpeed);
  const expandT = easeInOutCubic(expRaw);

  // Base dome radius grows smoothly outward to enclose the entire viewport
  const domeR = (minDim * 0.36 * cfg.domeRadius) + expandT * (maxDim * 0.42);
  const basePanelR = (minDim * 0.088 * cfg.panelScale) * (1 + expandT * 0.42);
  const slowSpin = (cfg.reducedMotion ? 0.04 : 0.14) * time;

  const out: ProjectedPanel[] = [];
  for (const node of assembly.panels) {
    const buildAge = time - node.spawnAt;
    const buildT = clamp(buildAge / 0.32);
    const ang = node.angle + (node.ring === 0 ? 0 : slowSpin * (node.ring === 1 ? 1 : -0.6));
    const r = node.domeDist * domeR;
    const x = cx + Math.cos(ang) * r;
    const y = cy + Math.sin(ang) * r;

    // Spherical foreshortening: outer panels angle gently away from camera
    const tiltFactor = node.ring === 0 ? 1 : node.ring === 1 ? 0.90 : 0.78;
    const scaleX = tiltFactor + (1 - tiltFactor) * expandT * 0.5;
    const scaleY = tiltFactor + (1 - tiltFactor) * expandT * 0.5;

    out.push({
      id: node.id,
      x,
      y,
      radius: basePanelR * (node.ring === 2 ? 0.92 : 1),
      rotation: ang * 0.15,
      scaleX,
      scaleY,
      depth: node.depth,
      buildT,
      opacity: buildT > 0 ? 0.92 : 0,
      runeKind: node.runeKind,
    });
  }

  return out;
}
