// Gunner Ambient Aura & Manifestation Environment (Phase 6 + post-completion idle).
// Dark gunmetal chamber atmosphere, faint bronze rim lighting, faded rotating targeting
// reticle behind the Gunner, lingering gun smoke wisps, falling brass dust, and weapon glint.

import { clamp, randHash } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  addRadialGlow,
  blendPixel,
  drawLine,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { GunnerConfig, GunnerPaletteU32 } from './gunnerConfig';
import { renderTargetingSystem } from './targetingSystem';

/** Render the dark gunmetal + bronze reveal backdrop (Layer 3) behind the Gunner sprite. */
export function renderGunnerBackdrop(
  surface: PixelSurface,
  time: number,
  revealAlpha: number,
  cfg: GunnerConfig,
  pal: GunnerPaletteU32,
): void {
  if (revealAlpha <= 0.01) return;
  const { w, h } = surface;
  const cx = w * 0.5;
  const cy = h * 0.52;
  const maxD = Math.hypot(w * 0.55, h * 0.55);

  // Dark gunmetal atmospheric gradient with warm bronze center-floor glow
  for (let y = 0; y < h; y++) {
    const row = y * w;
    const ny = y / h;
    for (let x = 0; x < w; x++) {
      const dist = Math.hypot(x - cx, (y - cy) * 1.15) / maxD;
      const radial = clamp(1 - dist);
      let col = pal.dark;
      if (radial > 0.35) {
        col = mixU32(pal.dark, pal.gunmetal, (radial - 0.35) / 0.65);
      }
      if (ny > 0.62 && radial > 0.25) {
        const floorGlow = clamp(((ny - 0.62) / 0.38) * radial * 0.55);
        col = mixU32(col, pal.bronze, floorGlow);
      }
      surface.color[row + x] = col;
    }
  }

  // Subtle golden-bronze rim backlight halo behind the Gunner silhouette
  addRadialGlow(surface, cx, cy - 8, Math.min(w, h) * 0.34, pal.bronze, 0.38 * revealAlpha);
  addRadialGlow(surface, cx, cy - 14, Math.min(w, h) * 0.18, pal.brass, 0.28 * revealAlpha);

  // Faded rotating brass targeting reticle behind the character
  renderTargetingSystem(surface, time, cfg, pal, {
    opacity: 0.42 * revealAlpha,
    backgroundOnly: true,
    contraction: 0,
    lockPulse: 0,
  });

  // Ground horizon line & faint metallic floor reflection
  const floorY = Math.round(h * 0.69);
  drawLine(surface, w * 0.18, floorY, w * 0.82, floorY, pal.bronze, 1, 0.45 * revealAlpha);
  addRadialGlow(surface, cx, floorY + 2, 46, pal.brass, 0.22 * revealAlpha);
}

/** Render lightweight post-reveal foreground ambient effects around the Gunner. */
export function renderGunnerForegroundAura(
  surface: PixelSurface,
  time: number,
  revealAlpha: number,
  cfg: GunnerConfig,
  pal: GunnerPaletteU32,
): void {
  if (revealAlpha <= 0.01) return;
  const { w, h } = surface;
  const cx = w * 0.5;
  const cy = h * 0.54;

  // 1. Slowly falling brass/metallic dust particles
  const count = cfg.quality === 'low' ? 16 : cfg.quality === 'medium' ? 28 : 42;
  for (let i = 0; i < count; i++) {
    const sx = randHash(cfg.seed + 6100 + i * 19) * w;
    const baseY = randHash(cfg.seed + 6100 + i * 37) * h;
    const spd = 8 + randHash(cfg.seed + 6100 + i * 53) * 16;
    const y = (baseY + time * spd) % h;
    const x = sx + Math.sin(time * 1.4 + i) * 6;
    const twinkle = 0.5 + 0.5 * Math.sin(time * 4.5 + i * 2.1);
    const col = i % 3 === 0 ? pal.energy : i % 3 === 1 ? pal.brass : pal.steel;
    putPixel(surface, x, y, col, revealAlpha * (0.45 + twinkle * 0.45));
    if (i % 3 === 0) {
      addLight(surface, x, y, pal.muzzle, revealAlpha * twinkle * 0.35);
    }
  }

  // 2. Lingering gun-smoke wisps rising gently near the Gunner's carbine
  const wispCount = cfg.quality === 'low' ? 5 : 10;
  for (let i = 0; i < wispCount; i++) {
    const cycle = ((time * 0.55 + i / wispCount) % 1);
    const wx = cx + 18 + Math.sin(cycle * 5 + i * 1.3) * 8 + cycle * 12;
    const wy = cy - 4 - cycle * 38;
    const wa = Math.sin(cycle * Math.PI) * 0.36 * revealAlpha;
    blendPixel(surface, wx, wy, pal.steel, wa);
    blendPixel(surface, wx + 1, wy, pal.gunmetal, wa * 0.8);
    blendPixel(surface, wx, wy - 1, pal.steel, wa * 0.7);
  }

  // 3. Occasional subtle metallic glint sweep near the Gunner's weapon
  const glintCycle = (time * 0.75) % 1;
  const glint = Math.exp(-Math.pow((glintCycle - 0.32) / 0.06, 2)) * revealAlpha;
  if (glint > 0.05) {
    const gx = cx + 18;
    const gy = cy - 4;
    const arm = 4 + glint * 9;
    drawLine(surface, gx - arm, gy, gx + arm, gy, pal.peak, 1, glint);
    drawLine(surface, gx, gy - arm * 0.7, gx, gy + arm * 0.7, pal.energy, 1, glint);
    addRadialGlow(surface, gx, gy, 14, pal.muzzle, glint * 0.55);
  }
}
