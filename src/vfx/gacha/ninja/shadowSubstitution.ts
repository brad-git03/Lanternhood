// Shadow Substitution Controller (Phase 5 — 2.90s–3.50s).
// The converged center decoy holds a ready pose briefly, then organically dissolves
// from its outer pixels inward while emitting dark shadow fragments and triggering
// the erupting volumetric smoke cloud from the exact body silhouette.

import { clamp, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  fillDisc,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { NinjaConfig, NinjaPaletteU32 } from './ninjaConfig';
import { NinjaSilhouetteMaskSet, renderNinjaSilhouette } from './shadowClones';

export interface SubstitutionState {
  /** 0 before dissolution, 0..1 during edge dissolve, 1 once fully turned into smoke. */
  dissolveProgress: number;
  /** 0..1 smoke eruption progress driven by the substitution. */
  eruptionProgress: number;
}

export function renderShadowSubstitution(
  surface: PixelSurface,
  time: number,
  p5Start: number,
  p5End: number,
  cfg: NinjaConfig,
  pal: NinjaPaletteU32,
  masks?: NinjaSilhouetteMaskSet,
): SubstitutionState {
  if (time < p5Start - 0.04 || time > p5End + 0.12) {
    return { dissolveProgress: time >= p5End ? 1 : 0, eruptionProgress: time >= p5End ? 1 : 0 };
  }

  const { w, h } = surface;
  const cx = w * 0.5;
  const cy = h * 0.56;
  const scale = (Math.min(w, h) / 360) * 1.92;
  const dur = Math.max(0.1, p5End - p5Start);
  const localT = clamp((time - p5Start) / dur);

  // 0.00..0.32 -> decoy holds calm ready pose (deception beat!)
  // 0.32..0.78 -> outer pixels dissolve into shadow flecks & erupting smoke puffs
  const speed = clamp(cfg.dissolutionSpeed, 0.5, 2.0);
  const dissolve = clamp(((localT - 0.28) / 0.44) * speed);
  const eruption = easeOutCubic(clamp((localT - 0.30) / 0.65));

  // Render the decoy silhouette until it has completely dissolved into smoke
  if (dissolve < 0.98) {
    renderNinjaSilhouette(surface, cx, cy, scale, 1, 'ready', 0.96, pal, {
      tintColor: pal.dark,
      rimColor: mixU32(pal.moonlit, pal.peak, dissolve * 0.6),
      dissolve,
      seed: cfg.seed + 5501,
      time,
      masks,
    });
  }

  // Emit dark shadow fragments + crisp silver-blue substitution sparks from dissolving edges
  if (dissolve > 0.02 && localT < 0.95) {
    const fragCount = cfg.quality === 'low' ? 24 : cfg.quality === 'medium' ? 44 : 68;
    const expand = Math.max(0, localT - 0.28);
    for (let i = 0; i < fragCount; i++) {
      const ox = (randHash(cfg.seed + 5800 + i * 19) - 0.5) * 26 * scale;
      const oy = (randHash(cfg.seed + 5800 + i * 37) - 0.65) * 42 * scale;
      const ang = Math.atan2(oy, ox) + (randHash(cfg.seed + 5800 + i * 53) - 0.5) * 0.7;
      const spd = (42 + randHash(cfg.seed + 5800 + i * 71) * 115) * (scale * 0.65);

      const px = cx + ox + Math.cos(ang) * spd * expand;
      const py = cy + oy + Math.sin(ang) * spd * expand - expand * 28;
      const fade = clamp(1 - expand / 0.58);
      if (fade <= 0.04) continue;

      const isSpark = i % 5 === 0;
      const col = isSpark ? pal.moonlit : i % 2 === 0 ? pal.midnight : pal.silhouette;
      if (isSpark) {
        putPixel(surface, px, py, pal.peak, fade);
        addLight(surface, px, py, pal.steel, fade * 0.55);
      } else {
        fillDisc(surface, px, py, 1.4 + (1 - fade) * 2.5, col, fade * 0.9);
      }
    }
  }

  return { dissolveProgress: dissolve, eruptionProgress: eruption };
}
