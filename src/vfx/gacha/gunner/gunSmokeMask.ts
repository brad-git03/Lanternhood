// Gun Smoke Transition Mask (Phase 1–2 atmospheric drift, Phase 5 full-screen veil
// for clean scene switching, Phase 6 directional left/right dispersal reveal).

import { clamp, easeInOutCubic, easeOutCubic, randHash } from '../shared/seededRandom';
import { BAYER4, PixelSurface, mixU32 } from '../shared/screenEffects';
import type { GunnerConfig, GunnerPaletteU32 } from './gunnerConfig';

interface SmokePuff {
  nx: number;
  ny: number;
  radFrac: number;
  side: -1 | 1;
  speed: number;
  shade: number;
}

export interface GunSmokeState {
  /** 0..1 estimated fullscreen opacity coverage (reaches 1.0 at peak switch). */
  coverage: number;
}

function buildSmokePuffs(seed: number, quality: GunnerConfig['quality']): SmokePuff[] {
  const count = quality === 'low' ? 18 : quality === 'medium' ? 28 : 40;
  const puffs: SmokePuff[] = [];
  for (let i = 0; i < count; i++) {
    const nx = randHash(seed + 4100 + i * 17);
    const ny = randHash(seed + 4100 + i * 31);
    puffs.push({
      nx,
      ny,
      radFrac: 0.16 + randHash(seed + 4100 + i * 53) * 0.22,
      side: nx < 0.5 ? -1 : 1,
      speed: 0.65 + randHash(seed + 4100 + i * 71) * 0.7,
      shade: randHash(seed + 4100 + i * 97),
    });
  }
  return puffs;
}

/** Render light drifting horizontal gun smoke in Phases 1–2 & 6. */
export function renderAmbientGunSmoke(
  surface: PixelSurface,
  time: number,
  intensity: number,
  cfg: GunnerConfig,
  pal: GunnerPaletteU32,
): void {
  if (intensity <= 0.01) return;
  const { w, h } = surface;
  const bands = cfg.quality === 'low' ? 4 : 7;
  const density = clamp(cfg.smokeDensity, 0.3, 1.8) * intensity;

  for (let b = 0; b < bands; b++) {
    const baseY = h * (0.28 + (b / bands) * 0.68);
    const amp = 10 + (b % 3) * 6;
    const drift = time * (16 + b * 5);
    const thick = 14 + (b % 2) * 10;

    for (let y = Math.max(0, Math.floor(baseY - thick)); y < Math.min(h, Math.ceil(baseY + thick)); y += 2) {
      for (let x = 0; x < w; x += 2) {
        const wave = Math.sin((x + drift) * 0.022 + b * 1.9) * amp;
        const dy = Math.abs(y - (baseY + wave));
        if (dy > thick) continue;
        const v = (1 - dy / thick) * (0.5 + 0.5 * Math.sin((x - drift * 0.6) * 0.038 + b));
        const a = v * 0.28 * density;
        if (a <= BAYER4[((y & 3) << 2) | (x & 3)]) continue;

        const col = v > 0.62 ? pal.steel : pal.gunmetal;
        surface.color[y * w + x] = col;
      }
    }
  }
}

/**
 * Render the procedural fullscreen gun-smoke veil that billows from the center impact
 * in Phase 5 (guaranteeing 100% fullscreen coverage for the scene switch at ~3.55s),
 * then splits and disperses left & right in Phase 6 to reveal the Gunner.
 */
export function renderGunSmokeMask(
  surface: PixelSurface,
  time: number,
  phase5Start: number,
  phase5End: number,
  phase6End: number,
  cfg: GunnerConfig,
  pal: GunnerPaletteU32,
): GunSmokeState {
  const { w, h } = surface;
  if (time < phase5Start + 0.08 || time > phase6End + 0.15) {
    return { coverage: 0 };
  }

  const puffs = buildSmokePuffs(cfg.seed, cfg.quality);
  const density = clamp(cfg.smokeDensity, 0.4, 1.8);
  const dispSpeed = clamp(cfg.smokeDispersalSpeed, 0.4, 2.0);
  const cx = w * 0.5;
  const cy = h * 0.49;
  const maxDist = Math.hypot(w * 0.55, h * 0.55);

  // Expansion during Phase 5: rises smoothly to full opaque coverage around 3.45s..3.78s
  const expandT = easeOutCubic(clamp((time - (phase5Start + 0.10)) / 0.36));
  // Dispersal during Phase 6: clears cleanly from the center outward, parting left & right
  const disperseT = time <= phase5End
    ? 0
    : easeInOutCubic(clamp(((time - phase5End) / Math.max(0.15, phase6End - phase5End)) * dispSpeed));

  // Solid peak coverage window for completely hiding the scene switch
  const solidFill = time >= phase5Start + 0.36 && time <= phase5End + 0.04
    ? clamp(1 - Math.abs(time - (phase5Start + 0.52)) / 0.24)
    : 0;

  if (solidFill >= 0.85) {
    // Fullscreen opaque gunmetal smoke cloud with subtle billowing texture
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const n =
          Math.sin(x * 0.035 + time * 1.4) * Math.cos(y * 0.04 - time * 1.1) * 0.5 + 0.5;
        const col = n > 0.68 ? pal.steel : n > 0.32 ? pal.gunmetal : pal.dark;
        surface.color[row + x] = col;
      }
    }
    return { coverage: 1 };
  }

  // Opening radius in Phase 6 (center clears first so Gunner emerges through parting smoke)
  const openR = disperseT * maxDist * 1.12;
  const outerR = expandT * maxDist * 1.25;
  let coveredPixels = 0;
  const totalSampled = Math.ceil(w / 2) * Math.ceil(h / 2);

  for (let y = 0; y < h; y += 2) {
    const dy = y - cy;
    for (let x = 0; x < w; x += 2) {
      const dx = x - cx;
      const dist = Math.hypot(dx, dy);
      if (dist > outerR) continue;

      // Billowing smoke edge noise
      const swirl =
        Math.sin(x * 0.042 + time * 2.2) * 14 +
        Math.cos(y * 0.048 - time * 1.8) * 12 +
        Math.sin((x + y) * 0.025) * 10;

      // In Phase 6, smoke drifts left & right away from the center
      const effectiveOpen = openR + swirl * 0.85;
      if (disperseT > 0 && dist < effectiveOpen) continue;

      const edgeFeather =
        disperseT > 0
          ? clamp((dist - effectiveOpen) / 36)
          : clamp((outerR - dist + swirl * 0.7) / 34);

      const alpha = clamp(edgeFeather * density * (1 - disperseT * 0.35));
      if (alpha <= 0.04) continue;
      if (alpha < 0.96 && alpha <= BAYER4[((y & 3) << 2) | (x & 3)]) continue;

      // Shade from dark gunmetal core to lighter steel/warm bronze rim
      const isRim = disperseT > 0 && dist < effectiveOpen + 18;
      const col = isRim
        ? mixU32(pal.steel, pal.bronze, 0.35)
        : swirl > 8
          ? pal.steel
          : swirl > -8
            ? pal.gunmetal
            : pal.dark;

      const idx = y * w + x;
      surface.color[idx] = col;
      if (x + 1 < w) surface.color[idx + 1] = col;
      if (y + 1 < h) {
        surface.color[idx + w] = col;
        if (x + 1 < w) surface.color[idx + w + 1] = col;
      }
      coveredPixels++;
    }
  }

  // Extra directional drifting smoke puffs parting left and right
  if (disperseT > 0.02 && disperseT < 0.95) {
    const puffA = (1 - disperseT) * 0.75;
    for (const p of puffs) {
      const px = p.nx * w + p.side * disperseT * w * 0.55 * p.speed;
      const py = p.ny * h - disperseT * 24 * p.speed;
      const r = p.radFrac * Math.min(w, h) * (0.75 + 0.35 * (1 - disperseT));
      const r2 = r * r;
      const col = p.shade > 0.55 ? pal.steel : pal.gunmetal;

      const x0 = Math.max(0, Math.floor(px - r));
      const x1 = Math.min(w - 1, Math.ceil(px + r));
      const y0 = Math.max(0, Math.floor(py - r));
      const y1 = Math.min(h - 1, Math.ceil(py + r));

      for (let y = y0; y <= y1; y += 2) {
        const dy = y - py;
        for (let x = x0; x <= x1; x += 2) {
          const dx = x - px;
          const d2 = dx * dx + dy * dy;
          if (d2 > r2) continue;
          const a = (1 - Math.sqrt(d2) / r) * puffA;
          if (a <= BAYER4[((y & 3) << 2) | (x & 3)]) continue;
          surface.color[y * w + x] = col;
        }
      }
    }
  }

  return { coverage: clamp(coveredPixels / Math.max(1, totalSampled)) };
}
