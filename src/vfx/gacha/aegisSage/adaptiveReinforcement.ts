// Adaptive Reinforcement Controller (Phase 4 — Absolute Protection).
// Materializes secondary translucent hexagonal barrier shields behind contacted
// dome panels during Disturbance 2 & 3, visibly thickening the defensive network
// before smoothly deactivating once the disturbance dissipates.

import { clamp } from '../shared/seededRandom';
import type { PixelSurface } from '../shared/screenEffects';
import type { AegisPaletteU32, AegisSageConfig } from './aegisSageConfig';
import type { BarrierAssembly } from './barrierAssembly';
import { getEnergyDisturbances } from './barrierEnergyNetwork';
import { renderBarrierPanel } from './barrierPanel';

export function renderAdaptiveReinforcement(
  surface: PixelSurface,
  assembly: BarrierAssembly,
  panelCoords: readonly { x: number; y: number; radius: number }[],
  time: number,
  cfg: AegisSageConfig,
  pal: AegisPaletteU32,
): void {
  if (cfg.reinforceIntensity <= 0.05) return;
  const disturbances = getEnergyDisturbances(assembly);

  for (const d of disturbances) {
    if (!d.triggersReinforcement) continue;
    if (cfg.testDisturbanceIndex > 0 && d.index !== cfg.testDisturbanceIndex) continue;

    const age = time - d.contactAt;
    const dur = 0.48;
    if (age < -0.02 || age > dur) continue;

    const env = Math.sin(clamp((age + 0.02) / (dur + 0.02)) * Math.PI);
    const center = panelCoords[d.targetPanelId];
    if (!center) continue;

    // 2 overlapping secondary reinforcement hexes behind/around the contacted panel
    const offsets = [
      { ox: -center.radius * 0.42, oy: -center.radius * 0.24, rot: 0.14 },
      { ox: center.radius * 0.42, oy: center.radius * 0.24, rot: -0.14 },
    ];

    for (let i = 0; i < offsets.length; i++) {
      const off = offsets[i];
      renderBarrierPanel(
        surface,
        {
          cx: center.x + off.ox,
          cy: center.y + off.oy,
          radius: center.radius * 1.12,
          rotation: off.rot,
          scaleX: 0.94,
          scaleY: 0.94,
          buildT: clamp((age + 0.04) / 0.14),
          energy: env * 0.85,
          opacity: env * 0.78 * cfg.reinforceIntensity,
          runeKind: (d.targetPanelId + i + 1) % 4,
          isReinforcement: true,
        },
        cfg,
        pal,
      );
    }
  }
}
