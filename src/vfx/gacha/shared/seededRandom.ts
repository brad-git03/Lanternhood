// Deterministic PRNG & noise helpers for procedural gacha transitions.
// Wraps the same mulberry32 + hash + value noise math used by vendored pixelfx.

export function hashInt(...ns: number[]): number {
  let h = 0x9e3779b9;
  for (let i = 0; i < ns.length; i++) {
    h = Math.imul(h ^ (ns[i] | 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return h >>> 0;
}

export function randHash(...ns: number[]): number {
  return hashInt(...ns) / 4294967296;
}

export class SeededRandom {
  private s: number;

  constructor(seed = 1) {
    this.s = (seed >>> 0) || 1;
  }

  /** Uniform float in [0, 1). */
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Uniform float in [min, max). */
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  /** Inclusive integer in [min, max]. */
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }

  chance(p: number): boolean {
    return this.next() < p;
  }

  sign(): -1 | 1 {
    return this.next() < 0.5 ? -1 : 1;
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)];
  }

  /** Approximate Gaussian centered at 0. */
  gauss(): number {
    return (this.next() + this.next() + this.next() + this.next() - 2) * 1.732;
  }

  /** Derive a deterministic child stream without mutating this stream's sequence. */
  fork(salt: number): SeededRandom {
    return new SeededRandom(hashInt(this.s, salt));
  }
}

export function clamp(x: number, min = 0, max = 1): number {
  return x < min ? min : x > max ? max : x;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0 || 1));
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(t: number): number {
  const u = 1 - clamp(t);
  return 1 - u * u * u;
}

export function easeInCubic(t: number): number {
  const u = clamp(t);
  return u * u * u;
}

export function easeInOutCubic(t: number): number {
  const u = clamp(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

export function easeOutQuart(t: number): number {
  const u = 1 - clamp(t);
  return 1 - u * u * u * u;
}

export function easeOutQuad(t: number): number {
  const u = 1 - clamp(t);
  return 1 - u * u;
}

/** Smooth 2D value noise in [-1, 1]. */
export function valueNoise2D(x: number, y: number, seed = 0): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = randHash(ix, iy, seed);
  const b = randHash(ix + 1, iy, seed);
  const c = randHash(ix, iy + 1, seed);
  const d = randHash(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy) * 2 - 1;
}

/** Fractal Brownian Motion 2D value noise in roughly [-1, 1]. */
export function fbm2D(x: number, y: number, seed = 0, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = x;
  let py = y;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise2D(px, py, seed + o * 101) * amp;
    norm += amp;
    px *= 2.03;
    py *= 2.03;
    amp *= 0.5;
  }
  return sum / norm;
}
