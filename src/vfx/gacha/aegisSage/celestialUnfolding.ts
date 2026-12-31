// Celestial Unfolding Controller (Phase 6 — 3.80s–4.50s).
// The signature transition moment: intact hexagonal panels unlock from center
// outward and gracefully unfold like an enormous celestial lotus—rotating around
// their own pivots, foreshortening in perspective, gliding outward symmetrically,
// and fading only after clearing the Aegis Sage reveal area.

import { clamp, easeInOutCubic, easeOutCubic } from '../shared/seededRandom';
import type { AegisSageConfig } from './aegisSageConfig';
import type { BarrierAssembly } from './barrierAssembly';
import type { ProjectedPanel } from './sanctuaryExpansion';

export function applyCelestialUnfolding(
  panels: ProjectedPanel[],
  assembly: BarrierAssembly,
  w: number,
  h: number,
  time: number,
  p6Start: number,
  p6End: number,
  cfg: AegisSageConfig,
): number {
  if (time <= p6Start) return 0;

  const diag = Math.hypot(w, h) * 0.62;
  const dur = Math.max(0.15, p6End - p6Start);
  const globalU = clamp(((time - p6Start) / dur) * cfg.unfoldSpeed);
  const angleMul = cfg.reducedMotion ? 0.25 : cfg.unfoldAngle;

  for (let i = 0; i < panels.length; i++) {
    const p = panels[i];
    const node = assembly.panels[i];

    // Staggered lotus opening: center keystone unlocks first, then inner ring, then outer ring
    const ringDelay = node.ring === 0 ? 0.0 : node.ring === 1 ? 0.12 : 0.24;
    const localU = clamp((globalU - ringDelay) / Math.max(0.2, 1 - ringDelay));
    if (localU <= 0) continue;

    const ease = easeInOutCubic(localU);
    const outAng = node.ring === 0 ? -Math.PI * 0.5 : node.angle;

    // Graceful outward lotus glide (panels stay intact, never shatter!)
    const push = ease * diag * (node.ring === 0 ? 0.65 : node.ring === 1 ? 0.78 : 0.92);
    p.x = p.x + Math.cos(outAng) * push;
    p.y = p.y + Math.sin(outAng) * push;

    // Rotate around panel's own pivot + simulate perspective foreshortening as petals fold open
    p.rotation += ease * (node.ring === 1 ? 1.15 : -0.95) * angleMul;
    const fold = clamp(1 - ease * 0.58 * angleMul, 0.26, 1);
    p.scaleX *= fold;
    p.scaleY *= clamp(1 - ease * 0.22, 0.55, 1);

    // Fade only after moving away from the central reveal area
    const fade = localU < 0.55 ? 1 : clamp(1 - (localU - 0.55) / 0.45);
    p.opacity *= fade;
  }

  return easeOutCubic(globalU);
}
