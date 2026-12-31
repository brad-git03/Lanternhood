// Effect C: Gravitational Particle System (Phases 2–4).
// Simulates dark & spectral purple particles orbiting and accelerating inward toward the
// Black Eclipse along curved spiral paths, stretching into streaks near the event horizon.
// Deterministic for exact timeline scrubbing.

import { QUALITY_PARTICLE_SCALE, type VfxQuality } from '../shared/particleSystem';
import { clamp, SeededRandom } from '../shared/seededRandom';
import { addLight, drawPixelLine, putPixel, type PixelSurface } from '../shared/screenEffects';
import type { CompiledReaperPalette } from './reaperConfig';

interface OrbitParticleSpec {
  readonly baseAngle: number;
  readonly rMax: number;
  readonly phase0: number;
  readonly speed: number;
  readonly swirl: number;
  readonly dir: -1 | 1;
  readonly size: 1 | 2;
  readonly colorTier: 0 | 1 | 2;
}

export class GravityParticleField {
  readonly width: number;
  readonly height: number;
  private readonly particles: readonly OrbitParticleSpec[];

  constructor(
    width: number,
    height: number,
    seed: number,
    count: number,
    quality: VfxQuality,
  ) {
    this.width = width;
    this.height = height;
    const rng = new SeededRandom(seed ^ 0x8e3b19);
    const maxR = Math.hypot(width * 0.5, height * 0.5) * 1.15;
    const actualCount = Math.max(20, Math.round(count * QUALITY_PARTICLE_SCALE[quality]));

    const particles: OrbitParticleSpec[] = [];
    for (let i = 0; i < actualCount; i++) {
      particles.push({
        baseAngle: rng.range(0, Math.PI * 2),
        rMax: rng.range(maxR * 0.42, maxR),
        phase0: rng.range(0, 1),
        speed: rng.range(0.32, 0.78),
        swirl: rng.range(1.1, 2.8),
        dir: rng.chance(0.82) ? 1 : -1, // mostly coherent vortex rotation
        size: rng.chance(0.28) ? 2 : 1,
        colorTier: rng.chance(0.22) ? 2 : rng.chance(0.55) ? 1 : 0,
      });
    }
    this.particles = particles;
  }

  render(
    surface: PixelSurface,
    palette: CompiledReaperPalette,
    cx: number,
    cy: number,
    eclipseRadius: number,
    time: number,
    attractionStrength: number,
    orbitalSpeed: number,
    opacity: number,
  ): void {
    const aMax = clamp(opacity);
    if (aMax <= 0.01 || eclipseRadius < 2) return;

    const pull = clamp(attractionStrength, 0.2, 2.2);
    const orbit = clamp(orbitalSpeed, 0.2, 2.2);
    const colors = [palette.darkSpectral, palette.reaperEnergy, palette.spectralLight] as const;

    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      // Cycle u in [0, 1): 0 = outer spawn, 1 = consumed at eclipse event horizon
      const u = ((pt.phase0 + time * pt.speed * pull) % 1 + 1) % 1;
      // Non-linear inward acceleration: slow when distant, rapidly accelerating near core
      const infall = Math.pow(u, 1.85);
      const r = pt.rMax * (1 - infall) + eclipseRadius * 0.96 * infall;
      const angle = pt.baseAngle + pt.dir * pt.swirl * orbit * (u * 1.4 + infall * 1.6);

      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;

      // Fade in smoothly at spawn, disintegrate right at eclipse boundary
      const alpha =
        (u < 0.14 ? u / 0.14 : u > 0.88 ? (1 - u) / 0.12 : 1) * aMax;
      if (alpha <= 0.04) continue;

      const col = u > 0.72 ? palette.dimEdge : colors[pt.colorTier];
      const lightK = u > 0.65 ? 0.45 * alpha : 0.22 * alpha;

      // Stretch into a curved streak as the particle accelerates near the eclipse boundary
      if (u > 0.45) {
        const prevU = Math.max(0, u - 0.045 * (0.6 + infall));
        const prevInfall = Math.pow(prevU, 1.85);
        const prevR = pt.rMax * (1 - prevInfall) + eclipseRadius * 0.96 * prevInfall;
        const prevA = pt.baseAngle + pt.dir * pt.swirl * orbit * (prevU * 1.4 + prevInfall * 1.6);
        const px = cx + Math.cos(prevA) * prevR;
        const py = cy + Math.sin(prevA) * prevR;
        drawPixelLine(surface, px, py, x, y, col, alpha, palette.dimEdge, lightK);
      } else {
        putPixel(surface, x, y, col, alpha);
        if (pt.size === 2) {
          putPixel(surface, x + 1, y, palette.reaperEnergy, alpha * 0.7);
        }
        addLight(surface, x, y, palette.reaperEnergy, lightK);
      }
    }
  }
}
