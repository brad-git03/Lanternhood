// Orbiting Aegis System & Celestial Sanctuary Backdrop (Phase 7 + post-idle).
// Renders the deep sapphire sanctuary backdrop, large faded rotating rune seal,
// flattened isometric ground seal beneath Aegis Sage's feet, floating celestial core
// orb, and 3–4 translucent hexagonal barrier panels orbiting in true depth order
// (rear panels behind the sprite, front panels in front without blocking the face).

import { clamp, randHash } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  addRadialGlow,
  fillDisc,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { AegisPaletteU32, AegisSageConfig } from './aegisSageConfig';
import { renderRuneSeal } from './runeSeal';
import { renderBarrierPanel } from './barrierPanel';

/** Render the deep sapphire celestial sanctuary backdrop (Layer 3 + Layer 6 ground seal). */
export function renderAegisBackdrop(
  surface: PixelSurface,
  time: number,
  revealAlpha: number,
  cfg: AegisSageConfig,
  pal: AegisPaletteU32,
): void {
  if (revealAlpha <= 0.01) return;
  const { w, h } = surface;
  const cx = w * 0.5;
  const cy = h * 0.48;
  const maxD = Math.hypot(w * 0.55, h * 0.55);

  // 1. Deep sapphire celestial gradient with subtle starfield
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - cx, (y - cy) * 1.08) / maxD;
      const g = clamp(1 - d);
      let col = pal.dark;
      if (g > 0.30) col = mixU32(pal.dark, pal.shadow, (g - 0.30) / 0.70);
      if (g > 0.65) col = mixU32(col, pal.sapphire, (g - 0.65) / 0.35);
      surface.color[row + x] = col;
    }
  }

  // 2. Large faded celestial rune seal rotating calmly behind the Aegis Sage
  renderRuneSeal(surface, cx, h * 0.45, time, cfg, pal, {
    buildT: 1,
    flatAspect: 1,
    scaleMul: 1.25,
    opacity: 0.38 * revealAlpha,
    spinFactor: 0.42,
    corePulse: 0.25,
  });

  // 3. Soft sapphire rim backlight halo behind the character
  addRadialGlow(surface, cx, cy + 4, Math.min(w, h) * 0.30, pal.barrier, 0.42 * revealAlpha * cfg.glowIntensity);
  addRadialGlow(surface, cx, cy, Math.min(w, h) * 0.16, pal.highlight, 0.32 * revealAlpha * cfg.glowIntensity);

  // 4. Flattened isometric arcane ground seal beneath the Aegis Sage's feet (Layer 6)
  renderRuneSeal(surface, cx, h * 0.69, time, cfg, pal, {
    buildT: 1,
    flatAspect: 0.32,
    scaleMul: 0.92,
    opacity: 0.78 * revealAlpha,
    spinFactor: 0.65,
    corePulse: 0.35,
  });
}

/**
 * Render the orbiting translucent hexagonal barrier panels for either the 'back'
 * (behind the Aegis Sage sprite) or 'front' (in front of the lower body) depth pass.
 */
export function renderOrbitingAegisPanels(
  surface: PixelSurface,
  time: number,
  pass: 'back' | 'front',
  revealAlpha: number,
  cfg: AegisSageConfig,
  pal: AegisPaletteU32,
): void {
  if (revealAlpha <= 0.02) return;
  const { w, h } = surface;
  const cx = w * 0.5;
  // Orbit slightly below face level so front panels NEVER obscure the Aegis Sage's face
  const orbitCy = h * 0.57;
  const minDim = Math.min(w, h);
  const rx = minDim * 0.26;
  const ry = minDim * 0.085;
  const count = clamp(Math.round(cfg.orbitCount), 2, 6);
  const speed = 0.85 * cfg.orbitSpeed * (cfg.reducedMotion ? 0.25 : 1);

  for (let i = 0; i < count; i++) {
    const ang = time * speed + (i / count) * Math.PI * 2;
    const z = Math.sin(ang); // -1 = rear (behind sprite), +1 = front (in front of sprite)
    if (pass === 'back' && z >= 0) continue;
    if (pass === 'front' && z < 0) continue;

    const px = cx + Math.cos(ang) * rx;
    const py = orbitCy + z * ry + Math.sin(time * 2.2 + i) * 3;
    const depthScale = 0.78 + (z + 1) * 0.16;
    const panelR = minDim * 0.052 * depthScale;
    const foreshorten = clamp(0.48 + Math.abs(Math.sin(ang)) * 0.52, 0.45, 1);

    renderBarrierPanel(
      surface,
      {
        cx: px,
        cy: py,
        radius: panelR,
        rotation: time * 0.4 * (i % 2 === 0 ? 1 : -1),
        scaleX: foreshorten,
        scaleY: 0.92,
        buildT: 1,
        energy: 0.28 + 0.22 * Math.sin(time * 3 + i * 1.4),
        opacity: revealAlpha * (pass === 'back' ? 0.65 : 0.85),
        runeKind: i % 4,
      },
      cfg,
      pal,
    );
  }
}

/** Render floating celestial core orb + delicate golden & sapphire dust particles. */
export function renderAegisForegroundParticles(
  surface: PixelSurface,
  time: number,
  revealAlpha: number,
  cfg: AegisSageConfig,
  pal: AegisPaletteU32,
): void {
  if (revealAlpha <= 0.02) return;
  const { w, h } = surface;
  const cx = w * 0.5;

  // Small floating celestial core orb hovering serenely above the Aegis Sage
  const orbX = cx;
  const orbY = h * 0.26 + Math.sin(time * 2.6) * 3.5;
  fillDisc(surface, orbX, orbY, 3.2, pal.highlight, revealAlpha * 0.9);
  fillDisc(surface, orbX, orbY, 1.6, pal.peak, revealAlpha);
  addRadialGlow(surface, orbX, orbY, 18, pal.highlight, 0.58 * revealAlpha * cfg.glowIntensity);

  // Floating celestial dust (soft blue and golden-ivory motes)
  const count = cfg.quality === 'low' ? 16 : 32;
  for (let i = 0; i < count; i++) {
    const sx = randHash(cfg.seed + 9100 + i * 23) * w;
    const baseY = randHash(cfg.seed + 9100 + i * 41) * h;
    const spd = 7 + randHash(cfg.seed + 9100 + i * 67) * 14;
    const y = (baseY - time * spd + h * 4) % h;
    const x = sx + Math.sin(time * 1.4 + i) * 5;
    const tw = 0.45 + 0.55 * Math.sin(time * 4.2 + i * 1.8);
    const col = i % 3 === 0 ? pal.gold : i % 2 === 0 ? pal.peak : pal.highlight;
    putPixel(surface, x, y, col, revealAlpha * tw * 0.8);
    if (i % 2 === 0) addLight(surface, x, y, pal.highlight, revealAlpha * tw * 0.34 * cfg.glowIntensity);
  }
}
