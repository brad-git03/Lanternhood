// Divine Energy Accumulation (Phase 3–4).
// Channels golden energy ribbons from each shield impact point into the central crest,
// then streams the stored sacred power upward at 2.50s to forge the Holy Sword.

import { clamp, easeInOutCubic, randHash } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  fillDisc,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { CrusaderConfig, CrusaderPaletteU32 } from './crusaderConfig';
import type { ShieldRenderState } from './spectralShield';
import type { DefenseReaction } from './shieldDefense';

export function renderDivineEnergyTransfer(
  surface: PixelSurface,
  time: number,
  shield: ShieldRenderState,
  defense: DefenseReaction,
  p4Start: number,
  cfg: CrusaderConfig,
  pal: CrusaderPaletteU32,
): void {
  const crestX = shield.cx;
  const crestY = shield.cy - shield.halfH * 0.12;

  // 1. Phase 3: Curved golden energy ribbons flowing from each contact point -> central crest
  for (let i = 0; i < defense.activeContacts.length; i++) {
    const c = defense.activeContacts[i];
    const flowT = clamp(c.age / 0.34);
    if (flowT >= 1) continue;
    const fade = Math.sin(flowT * Math.PI);
    const ctrlX = (c.x + crestX) * 0.5;
    const ctrlY = Math.min(c.y, crestY) - 24;

    const segs = 12;
    for (let s = 0; s < segs; s++) {
      const u0 = s / segs;
      const u1 = (s + 1) / segs;
      if (u0 > flowT) break;
      const a0 = 1 - u0;
      const a1 = 1 - u1;
      const x0 = a0 * a0 * c.x + 2 * a0 * u0 * ctrlX + u0 * u0 * crestX;
      const y0 = a0 * a0 * c.y + 2 * a0 * u0 * ctrlY + u0 * u0 * crestY;
      const x1 = a1 * a1 * c.x + 2 * a1 * u1 * ctrlX + u1 * u1 * crestX;
      const y1 = a1 * a1 * c.y + 2 * a1 * u1 * ctrlY + u1 * u1 * crestY;

      const col = mixU32(pal.metal, pal.peak, u1);
      drawLine(surface, x0, y0, x1, y1, col, 2, fade * 0.92);
      addLight(surface, x1, y1, pal.divine, fade * 0.55 * cfg.divineGlow);
    }

    // Leading golden orb arriving at crest
    const u = easeInOutCubic(flowT);
    const inv = 1 - u;
    const ox = inv * inv * c.x + 2 * inv * u * ctrlX + u * u * crestX;
    const oy = inv * inv * c.y + 2 * inv * u * ctrlY + u * u * crestY;
    fillDisc(surface, ox, oy, 3.2, pal.peak, fade);
    addRadialGlow(surface, ox, oy, 14, pal.divine, fade * 0.72 * cfg.divineGlow);
  }

  // 2. Phase 4 start (2.50s..2.92s): Stored sacred power streams upward from crest to forge Holy Sword
  const riseAge = time - p4Start;
  if (riseAge >= 0 && riseAge < 0.46) {
    const u = clamp(riseAge / 0.46);
    const fade = Math.sin(u * Math.PI);
    const targetY = surface.h * 0.18;
    const headY = crestY + (targetY - crestY) * easeInOutCubic(u);

    // Central ascending sacred beam
    drawLine(surface, crestX, crestY, crestX, headY, pal.divine, 3, fade * 0.85);
    drawLine(surface, crestX, crestY, crestX, headY, pal.peak, 1, fade);
    addRadialGlow(surface, crestX, headY, 22, pal.radiant, fade * 0.75 * cfg.divineGlow);

    // Spiraling golden motes ascending into the sword hilt
    const count = cfg.quality === 'low' ? 12 : 24;
    for (let i = 0; i < count; i++) {
      const f = (u + randHash(cfg.seed + 3300 + i * 23) * 0.5) % 1;
      const py = crestY + (targetY - crestY) * f;
      const px = crestX + Math.sin(f * Math.PI * 4 + i * 1.3) * (18 * (1 - f * 0.65));
      putPixel(surface, px, py, i % 2 === 0 ? pal.peak : pal.divine, fade * 0.9);
      addLight(surface, px, py, pal.divine, fade * 0.48 * cfg.divineGlow);
    }
  }
}
