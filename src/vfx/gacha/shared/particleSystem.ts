// Reusable pooled particle system & analytical particle helpers for pixel-art VFX.
// Supports both deterministic time-evaluated bursts/drifts (for exact timeline scrubbing)
// and pooled live emitters with quality-based particle caps.

import { clamp, SeededRandom } from './seededRandom';

export type VfxQuality = 'low' | 'medium' | 'high';

export const QUALITY_PARTICLE_SCALE: Readonly<Record<VfxQuality, number>> = {
  low: 0.45,
  medium: 0.75,
  high: 1.0,
};

export interface PixelParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  age: number;
  life: number;
  size: number;
  color: number;
  light: number;
  lightK: number;
  alpha: number;
  shape: 'dot' | 'cross' | 'diamond' | 'shard';
  seed: number;
}

export class ParticlePool {
  readonly items: PixelParticle[];
  private cursor = 0;

  constructor(capacity: number) {
    this.items = Array.from({ length: Math.max(1, capacity) }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      ax: 0,
      ay: 0,
      age: 0,
      life: 1,
      size: 1,
      color: 0,
      light: 0,
      lightK: 0,
      alpha: 1,
      shape: 'dot',
      seed: 0,
    }));
  }

  clear(): void {
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].active = false;
    }
    this.cursor = 0;
  }

  spawn(init: Partial<Omit<PixelParticle, 'active'>>): PixelParticle {
    const len = this.items.length;
    let slot = this.items[this.cursor];
    for (let i = 0; i < len; i++) {
      const idx = (this.cursor + i) % len;
      if (!this.items[idx].active) {
        slot = this.items[idx];
        this.cursor = (idx + 1) % len;
        break;
      }
    }
    slot.active = true;
    slot.x = init.x ?? 0;
    slot.y = init.y ?? 0;
    slot.vx = init.vx ?? 0;
    slot.vy = init.vy ?? 0;
    slot.ax = init.ax ?? 0;
    slot.ay = init.ay ?? 0;
    slot.age = init.age ?? 0;
    slot.life = Math.max(0.01, init.life ?? 1);
    slot.size = init.size ?? 1;
    slot.color = init.color ?? 0xffffffff;
    slot.light = init.light ?? slot.color;
    slot.lightK = init.lightK ?? 0;
    slot.alpha = init.alpha ?? 1;
    slot.shape = init.shape ?? 'dot';
    slot.seed = init.seed ?? 0;
    return slot;
  }

  step(dt: number, drag = 0): void {
    const damp = drag > 0 ? Math.exp(-drag * dt) : 1;
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }
      p.vx = (p.vx + p.ax * dt) * damp;
      p.vy = (p.vy + p.ay * dt) * damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }
}

/** Deterministic burst particle spec (evaluated analytically at any elapsed dt for exact scrubbing). */
export interface BurstParticleSpec {
  readonly x0: number;
  readonly y0: number;
  readonly vx: number;
  readonly vy: number;
  readonly gravity: number;
  readonly drag: number;
  readonly delay: number;
  readonly life: number;
  readonly size: number;
  readonly colorIndex: number;
  readonly sparkle: boolean;
  readonly depth: number;
}

export function generateBurstSpecs(
  count: number,
  seed: number,
  originX: number,
  originY: number,
  speedRange: [number, number],
  gravity: number,
  lifeRange: [number, number],
): BurstParticleSpec[] {
  const rng = new SeededRandom(seed);
  const out: BurstParticleSpec[] = [];
  for (let i = 0; i < count; i++) {
    const angle = rng.range(0, Math.PI * 2);
    const speed = rng.range(speedRange[0], speedRange[1]);
    const depth = rng.range(0.55, 1.55);
    out.push({
      x0: originX + rng.range(-10, 10),
      y0: originY + rng.range(-10, 10),
      vx: Math.cos(angle) * speed * depth,
      vy: Math.sin(angle) * speed * depth - rng.range(8, 34),
      gravity: gravity * (0.7 + 0.5 * depth),
      drag: rng.range(0.6, 1.6),
      delay: rng.range(0, 0.14),
      life: rng.range(lifeRange[0], lifeRange[1]),
      size: rng.chance(0.28) ? 2 : 1,
      colorIndex: rng.int(0, 3),
      sparkle: rng.chance(0.45),
      depth,
    });
  }
  return out;
}

/** Evaluate analytical damped ballistic position at elapsed time dt. */
export function evalBurstParticle(
  spec: BurstParticleSpec,
  elapsed: number,
): { x: number; y: number; lifeT: number; alpha: number } | null {
  const dt = elapsed - spec.delay;
  if (dt < 0 || dt > spec.life) return null;
  const k = spec.drag;
  const expTerm = k > 0.001 ? (1 - Math.exp(-k * dt)) / k : dt;
  const x = spec.x0 + spec.vx * expTerm;
  const y = spec.y0 + spec.vy * expTerm + 0.5 * spec.gravity * dt * dt;
  const lifeT = clamp(dt / spec.life);
  const alpha = lifeT < 0.12 ? lifeT / 0.12 : 1 - (lifeT - 0.12) / 0.88;
  return { x, y, lifeT, alpha: clamp(alpha) };
}
