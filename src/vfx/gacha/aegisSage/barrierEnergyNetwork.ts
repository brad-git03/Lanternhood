// Barrier Energy Network (Phase 4 — Absolute Protection, 2.30s–3.10s).
// The Aegis Sage's defining visual feature: incoming energy disturbances strike
// specific dome panels and visibly propagate hop-by-hop across connected neighbor
// panels with traveling golden-cyan energy pulses before redirecting to the core.

import { clamp, easeOutCubic } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  fillDisc,
  mixU32,
} from '../shared/screenEffects';
import type { AegisPaletteU32, AegisSageConfig } from './aegisSageConfig';
import type { BarrierAssembly } from './barrierAssembly';

export interface EnergyDisturbanceSpec {
  index: number;
  startAt: number;
  contactAt: number;
  /** Normalized spawn position outside the dome. */
  startNx: number;
  startNy: number;
  /** Target panel ID in the BarrierAssembly that receives direct contact. */
  targetPanelId: number;
  strength: number;
  /** Whether this disturbance triggers adaptive secondary reinforcement panels. */
  triggersReinforcement: boolean;
}

export function getEnergyDisturbances(assembly: BarrierAssembly): EnergyDisturbanceSpec[] {
  const maxId = assembly.panels.length - 1;
  return [
    // 1. Left flank disturbance -> hits left inner panel (id 4, angle ~PI)
    {
      index: 1,
      startAt: 2.30,
      contactAt: 2.42,
      startNx: 0.02,
      startNy: 0.48,
      targetPanelId: Math.min(4, maxId),
      strength: 0.9,
      triggersReinforcement: false,
    },
    // 2. Upper-right disturbance -> hits upper-right panel (id 6) + triggers adaptive reinforcement
    {
      index: 2,
      startAt: 2.54,
      contactAt: 2.66,
      startNx: 0.98,
      startNy: 0.24,
      targetPanelId: Math.min(6, maxId),
      strength: 1.05,
      triggersReinforcement: true,
    },
    // 3. Final strong central disturbance -> hits center keystone (id 0), synchronizes entire network
    {
      index: 3,
      startAt: 2.78,
      contactAt: 2.90,
      startNx: 0.50,
      startNy: 0.96,
      targetPanelId: 0,
      strength: 1.3,
      triggersReinforcement: true,
    },
  ];
}

export interface NetworkEnergyState {
  /** Per-panel energy level [0..1] indexed by panel.id. */
  panelEnergies: Float32Array;
  /** Active traveling energy pulses along edges (fromId -> toId, progress 0..1). */
  edgePulses: { fromId: number; toId: number; t: number; strength: number }[];
  /** Controlled central defensive shockwave progress (0..1) after Disturbance 3. */
  finalWaveProgress: number;
}

export function evaluateBarrierEnergyNetwork(
  assembly: BarrierAssembly,
  time: number,
  cfg: AegisSageConfig,
): NetworkEnergyState {
  const n = assembly.panels.length;
  const panelEnergies = new Float32Array(n);
  const edgePulses: { fromId: number; toId: number; t: number; strength: number }[] = [];
  const propSpeed = clamp(cfg.propagationSpeed, 0.5, 2.0);
  const hopDelay = 0.065 / propSpeed;
  const decayDur = 0.34;
  const disturbances = getEnergyDisturbances(assembly);

  let finalWaveProgress = 0;

  for (const dist of disturbances) {
    if (cfg.testDisturbanceIndex > 0 && dist.index !== cfg.testDisturbanceIndex) continue;
    const age = time - dist.contactAt;
    if (age < 0) continue;

    if (dist.index === 3) {
      finalWaveProgress = clamp(age / 0.36);
    }

    // Propagate hop-by-hop through the actual neighbor adjacency graph!
    for (let id = 0; id < n; id++) {
      const hops = assembly.hopDistance(dist.targetPanelId, id);
      const arrival = hops * hopDelay;
      const localAge = age - arrival;
      if (localAge < 0 || localAge > decayDur) continue;

      const atten = Math.pow(0.78, hops);
      const env = Math.sin(clamp(localAge / decayDur) * Math.PI);
      const e = clamp(env * dist.strength * atten);
      if (e > panelEnergies[id]) panelEnergies[id] = e;

      // Emit visible traveling pulse from this panel to any farther neighbor
      if (localAge < hopDelay * 1.15) {
        const pt = clamp(localAge / hopDelay);
        for (const nb of assembly.panels[id].neighbors) {
          if (assembly.hopDistance(dist.targetPanelId, nb) === hops + 1) {
            edgePulses.push({ fromId: id, toId: nb, t: pt, strength: e });
          }
        }
      }
    }
  }

  return { panelEnergies, edgePulses, finalWaveProgress };
}

/** Render incoming controlled disturbances, traveling edge pulses, and final defensive ripple. */
export function renderEnergyNetworkEffects(
  surface: PixelSurface,
  assembly: BarrierAssembly,
  panelCoords: readonly { x: number; y: number }[],
  net: NetworkEnergyState,
  time: number,
  cfg: AegisSageConfig,
  pal: AegisPaletteU32,
): void {
  const { w, h } = surface;
  const glow = cfg.glowIntensity;
  const disturbances = getEnergyDisturbances(assembly);

  // 1. Approaching controlled energy waves before contact
  for (const d of disturbances) {
    if (cfg.testDisturbanceIndex > 0 && d.index !== cfg.testDisturbanceIndex) continue;
    if (time < d.startAt || time > d.contactAt + 0.08) continue;

    const target = panelCoords[d.targetPanelId];
    if (!target) continue;
    const sx = d.startNx * w;
    const sy = d.startNy * h;
    const u = clamp((time - d.startAt) / Math.max(0.04, d.contactAt - d.startAt));
    const hx = sx + (target.x - sx) * u;
    const hy = sy + (target.y - sy) * u;
    const tx = sx + (target.x - sx) * clamp(u - 0.38);
    const ty = sy + (target.y - sy) * clamp(u - 0.38);

    drawLine(surface, tx, ty, hx, hy, pal.illum, 3, 0.85);
    drawLine(surface, tx, ty, hx, hy, pal.peak, 1, 0.95);
    fillDisc(surface, hx, hy, 4, pal.peak, 0.95);
    addRadialGlow(surface, hx, hy, 18, pal.highlight, 0.72 * glow);
  }

  // 2. Traveling golden-cyan energy pulses moving hop-by-hop between neighboring panels!
  for (const pulse of net.edgePulses) {
    const a = panelCoords[pulse.fromId];
    const b = panelCoords[pulse.toId];
    if (!a || !b) continue;
    const px = a.x + (b.x - a.x) * pulse.t;
    const py = a.y + (b.y - a.y) * pulse.t;
    const col = mixU32(pal.gold, pal.peak, pulse.strength);
    drawLine(surface, a.x, a.y, b.x, b.y, pal.gold, 1, pulse.strength * 0.65);
    fillDisc(surface, px, py, 2.2, col, pulse.strength);
    addRadialGlow(surface, px, py, 10, pal.highlight, pulse.strength * 0.6 * glow);
  }

  // 3. Controlled circular defensive shockwave after Final Disturbance synchronizes the dome
  if (net.finalWaveProgress > 0.02 && net.finalWaveProgress < 0.98) {
    const p = easeOutCubic(net.finalWaveProgress);
    const a = (1 - net.finalWaveProgress) * 0.85;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rad = 16 + p * Math.min(w, h) * 0.52;
    const steps = Math.max(48, Math.ceil(rad * 4.5));
    for (let i = 0; i < steps; i++) {
      const ang = (i / steps) * Math.PI * 2;
      const rx = Math.round(cx + Math.cos(ang) * rad);
      const ry = Math.round(cy + Math.sin(ang) * rad);
      addLight(surface, rx, ry, pal.highlight, a * 0.72 * glow);
      drawLine(surface, rx, ry, rx, ry, pal.peak, 1, a * 0.9);
    }
  }
}
