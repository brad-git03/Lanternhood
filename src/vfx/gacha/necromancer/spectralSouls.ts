// Effect D: Spectral Soul Generator (Phases 4–5).
// Deterministic spectral spirits with rounded glowing pale-green heads, wispy trailing tails,
// soft pixel trails, and explicit capture/draining/dissolution states (never cartoon ghosts).

import { clamp, SeededRandom } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  drawPixelLine,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledNecroPalette } from './necromancerConfig';

export type SoulState = 'roaming' | 'targeted' | 'captured' | 'draining' | 'dissolved';

export interface SpectralSoulSpec {
  readonly id: number;
  /** Spawn anchor in normalized viewport coordinates (0..1). */
  readonly xNorm: number;
  readonly yNorm: number;
  readonly driftVx: number;
  readonly driftVy: number;
  readonly bobAmp: number;
  readonly bobFreq: number;
  readonly phase: number;
  readonly size: number;
  readonly opacity: number;
}

export interface EvaluatedSoul {
  readonly spec: SpectralSoulSpec;
  readonly x: number;
  readonly y: number;
  readonly state: SoulState;
  readonly captureProgress: number;
  readonly drainProgress: number;
  readonly alpha: number;
  readonly brightness: number;
}

export function generateSpectralSouls(
  count: number,
  seed: number,
): SpectralSoulSpec[] {
  const rng = new SeededRandom(seed ^ 0x2a9f41);
  const out: SpectralSoulSpec[] = [];
  for (let i = 0; i < count; i++) {
    // Distribute souls around the mid-field ring so tendrils from every edge have clear targets
    const angle = (i / Math.max(1, count)) * Math.PI * 2 + rng.range(-0.24, 0.24);
    const radiusX = rng.range(0.20, 0.42);
    const radiusY = rng.range(0.18, 0.39);
    out.push({
      id: i,
      xNorm: clamp(0.5 + Math.cos(angle) * radiusX, 0.1, 0.9),
      yNorm: clamp(0.5 + Math.sin(angle) * radiusY, 0.12, 0.88),
      driftVx: rng.range(-12, 12),
      driftVy: rng.range(-10, 6),
      bobAmp: rng.range(4, 10),
      bobFreq: rng.range(1.6, 3.1),
      phase: rng.range(0, Math.PI * 2),
      size: rng.range(2.4, 4.2),
      opacity: rng.range(0.75, 1.0),
    });
  }
  return out;
}

/** Evaluate a soul's free-roaming position at time `t` (in virtual pixels). */
export function evalSoulFreePosition(
  spec: SpectralSoulSpec,
  width: number,
  height: number,
  t: number,
  speed: number,
): { x: number; y: number } {
  const s = clamp(speed, 0.2, 2.2);
  const x =
    spec.xNorm * width +
    Math.sin(t * 0.9 * s + spec.phase) * 14 +
    spec.driftVx * t * 0.22 * s;
  const y =
    spec.yNorm * height +
    Math.sin(t * spec.bobFreq * s + spec.phase) * spec.bobAmp +
    spec.driftVy * t * 0.18 * s;
  return {
    x: clamp(x, 14, width - 14),
    y: clamp(y, 14, height - 14),
  };
}

/** Render a single evaluated spectral soul (rounded glowing head + wispy tail + trail sparks). */
export function renderSpectralSoul(
  surface: PixelSurface,
  palette: CompiledNecroPalette,
  soul: EvaluatedSoul,
  time: number,
  glowIntensity: number,
): void {
  if (soul.state === 'dissolved' || soul.alpha <= 0.03) return;

  const { x, y, spec, alpha, brightness } = soul;
  const r = spec.size * (1 - soul.drainProgress * 0.55) * (1 + 0.25 * brightness);
  const glow = clamp(glowIntensity, 0.2, 1.8) * alpha;

  // Soft spectral halo (brightens noticeably upon tendril capture)
  addRadialGlow(
    surface,
    x,
    y,
    r * (2.6 + 1.4 * brightness),
    brightness > 0.45 ? palette.soulLight : palette.spectralGreen,
    (0.32 + 0.52 * brightness) * glow,
  );

  // Wispy translucent tail curving beneath/behind the spirit head
  const tailLen = r * 3.1;
  let prevX = x;
  let prevY = y;
  for (let seg = 1; seg <= 4; seg++) {
    const u = seg / 4;
    const sway = Math.sin(time * 7 + spec.phase - u * 2.8) * (2.4 * u);
    const nx = x + sway;
    const ny = y + tailLen * u;
    const col = u < 0.45 ? palette.spectralGreen : palette.necroEnergy;
    drawPixelLine(surface, prevX, prevY, nx, ny, col, alpha * (1 - u * 0.65), palette.spectralGreen, 0.24 * glow);
    prevX = nx;
    prevY = ny;
  }

  // Rounded glowing spectral core head
  const ir = Math.max(1, Math.ceil(r));
  for (let dy = -ir; dy <= ir; dy++) {
    for (let dx = -ir; dx <= ir; dx++) {
      const d = Math.hypot(dx, dy) / Math.max(0.8, r);
      if (d > 1) continue;
      const col =
        d < 0.42
          ? palette.peakImpact
          : d < 0.72
            ? palette.soulLight
            : palette.spectralGreen;
      putPixel(surface, x + dx, y + dy, col, alpha);
      addLight(surface, x + dx, y + dy, palette.soulLight, (0.35 + 0.45 * brightness) * (1 - d * 0.5) * glow);
    }
  }
}
