// Barrier Assembly System (Phase 3 — Formation of the Aegis, 1.40s–2.30s).
// Assembles 19 interconnected hexagonal panels (1 center + 6 inner dome + 12 outer dome)
// on a projected spherical dome with precomputed neighbor adjacency, depth ordering,
// and staggered neighbor-propagated construction.

import { clamp } from '../shared/seededRandom';
import type { AegisSageConfig } from './aegisSageConfig';

export interface DomePanelNode {
  readonly id: number;
  /** 0 = center keystone, 1 = inner dome ring (6 panels), 2 = outer dome ring (12 panels). */
  readonly ring: 0 | 1 | 2;
  /** Polar angle around dome center. */
  readonly angle: number;
  /** Normalized radial offset on dome (0 = center, 0.45 = inner, 0.88 = outer). */
  readonly domeDist: number;
  /** Simulated dome depth (1.0 front-most center -> 0.58 receding outer edges). */
  readonly depth: number;
  /** Staggered spawn timestamp during Phase 3. */
  readonly spawnAt: number;
  /** Adjacent connected panel IDs for energy propagation. */
  readonly neighbors: number[];
  readonly runeKind: number;
}

export interface BarrierAssembly {
  readonly panels: readonly DomePanelNode[];
  /** BFS shortest hop distance from any panel `a` to `b` for staggered propagation. */
  hopDistance(fromId: number, toId: number): number;
}

export function buildBarrierAssembly(cfg: AegisSageConfig): BarrierAssembly {
  const panels: DomePanelNode[] = [];
  const adj: number[][] = [];

  // Panel 0: Central front-facing keystone
  panels.push({
    id: 0,
    ring: 0,
    angle: 0,
    domeDist: 0,
    depth: 1.0,
    spawnAt: 1.42,
    neighbors: [],
    runeKind: 0,
  });
  adj.push([]);

  // Panels 1..6: Inner hexagonal ring surrounding center
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    panels.push({
      id: 1 + i,
      ring: 1,
      angle: a,
      domeDist: 0.44,
      depth: 0.88,
      spawnAt: 1.54 + i * 0.045,
      neighbors: [],
      runeKind: (i + 1) % 4,
    });
    adj.push([]);
  }

  // Panels 7..18: Outer receding dome ring (12 panels)
  const outerCount = cfg.quality === 'low' ? 6 : 12;
  for (let i = 0; i < outerCount; i++) {
    const a = (i / outerCount) * Math.PI * 2 + Math.PI / outerCount;
    panels.push({
      id: 7 + i,
      ring: 2,
      angle: a,
      domeDist: 0.86,
      depth: 0.66,
      spawnAt: 1.78 + i * 0.032,
      neighbors: [],
      runeKind: (i + 2) % 4,
    });
    adj.push([]);
  }

  const link = (a: number, b: number) => {
    if (!adj[a].includes(b)) adj[a].push(b);
    if (!adj[b].includes(a)) adj[b].push(a);
  };

  // Connect center <-> inner ring + inner ring cycle
  for (let i = 0; i < 6; i++) {
    const curr = 1 + i;
    const next = 1 + ((i + 1) % 6);
    link(0, curr);
    link(curr, next);
  }

  // Connect outer ring cycle + outer <-> nearest inner ring panels
  for (let i = 0; i < outerCount; i++) {
    const curr = 7 + i;
    const next = 7 + ((i + 1) % outerCount);
    link(curr, next);
    const innerIdx = 1 + (Math.floor((i * 6) / outerCount) % 6);
    const innerNext = 1 + ((Math.floor((i * 6) / outerCount) + 1) % 6);
    link(curr, innerIdx);
    link(curr, innerNext);
  }

  // Write final neighbor arrays into panel specs
  for (let i = 0; i < panels.length; i++) {
    (panels[i].neighbors as number[]).push(...adj[i]);
  }

  // Precompute all-pairs BFS hop distances
  const n = panels.length;
  const distTable = new Int8Array(n * n).fill(99);
  for (let src = 0; src < n; src++) {
    distTable[src * n + src] = 0;
    const queue = [src];
    let head = 0;
    while (head < queue.length) {
      const u = queue[head++];
      const du = distTable[src * n + u];
      for (const v of adj[u]) {
        if (distTable[src * n + v] > du + 1) {
          distTable[src * n + v] = du + 1;
          queue.push(v);
        }
      }
    }
  }

  return {
    panels,
    hopDistance(fromId: number, toId: number): number {
      const a = clamp(fromId, 0, n - 1) | 0;
      const b = clamp(toId, 0, n - 1) | 0;
      return distTable[a * n + b];
    },
  };
}
