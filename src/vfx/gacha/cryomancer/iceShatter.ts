// Procedural Ice Shatter Simulator (Phase 6 — Glacial Cataclysm).
// Converts the exact Voronoi polygons from IceFractureField into flying physical ice shards
// that inherit their frozen surface pixels from the pre-shatter frozen buffer, plus
// high-velocity small crystalline shards, ice dust bursts, frost shockwave, and impact flash.

import {
  evalBurstParticle,
  generateBurstSpecs,
  QUALITY_PARTICLE_SCALE,
  type BurstParticleSpec,
} from '../shared/particleSystem';
import { clamp, easeOutCubic, SeededRandom } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  BAYER4,
  drawPixelLine,
  drawShockwaveRing,
  drawSparkle,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledCryoPalette, CryomancerTransitionConfig } from './cryomancerConfig';
import type { FractureShardPolygon, IceFractureField, Vec2 } from './iceFracture';

interface SimulatedShard {
  readonly poly: FractureShardPolygon;
  /** Local polygon vertices relative to (cx, cy). */
  readonly localVerts: readonly Vec2[];
  /** Local bounding radius for fast culling. */
  readonly boundR: number;
  /** Initial velocity in virtual px/s. */
  readonly vx: number;
  readonly vy: number;
  /** Depth velocity: positive flies toward camera (scales up), negative recedes. */
  readonly vz: number;
  /** Gravity multiplier. */
  readonly gravityScale: number;
  /** Angular velocity in rad/s. */
  readonly omega: number;
  /** Tumble glint frequency and phase. */
  readonly glintSpeed: number;
  readonly glintPhase: number;
  /** Slight delay (0..0.07s) so center shards blow out fractionally before outer corners. */
  readonly delay: number;
  /** Lifetime in seconds. */
  readonly life: number;
}

interface SmallShardSpec {
  readonly x0: number;
  readonly y0: number;
  readonly vx: number;
  readonly vy: number;
  readonly omega: number;
  readonly angle0: number;
  readonly size: number;
  readonly delay: number;
  readonly life: number;
  readonly depth: number;
  readonly bright: boolean;
}

export class IceShatterSimulator {
  readonly width: number;
  readonly height: number;
  readonly impactX: number;
  readonly impactY: number;
  private readonly shards: readonly SimulatedShard[];
  private readonly smallShards: readonly SmallShardSpec[];
  private readonly dust: readonly BurstParticleSpec[];
  private readonly gravity: number;

  constructor(
    fracture: IceFractureField,
    config: Pick<
      CryomancerTransitionConfig,
      'seed' | 'smallShardCount' | 'fragmentVelocity' | 'fragmentGravity' | 'quality'
    >,
  ) {
    this.width = fracture.width;
    this.height = fracture.height;
    this.impactX = fracture.impactX;
    this.impactY = fracture.impactY;
    this.gravity = config.fragmentGravity;

    const rng = new SeededRandom(config.seed ^ 0x3d8a17);
    const velScale = clamp(config.fragmentVelocity, 0.4, 2.2);
    const qScale = QUALITY_PARTICLE_SCALE[config.quality];
    const maxR = Math.hypot(this.impactX, this.impactY) || 1;
    const avgArea = (this.width * this.height) / Math.max(1, fracture.shards.length);

    // 1. Convert every fracture polygon into a physical shard (1:1 correspondence).
    const shards: SimulatedShard[] = [];
    for (let i = 0; i < fracture.shards.length; i++) {
      const poly = fracture.shards[i];
      const localVerts: Vec2[] = poly.vertices.map((v) => ({
        x: v.x - poly.cx,
        y: v.y - poly.cy,
      }));
      let boundR = 4;
      for (let k = 0; k < localVerts.length; k++) {
        const d = Math.hypot(localVerts[k].x, localVerts[k].y);
        if (d > boundR) boundR = d;
      }

      const dx = poly.cx - this.impactX;
      const dy = poly.cy - this.impactY;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;

      // Smaller shards fly faster; center shards explode outward more violently
      const areaFactor = clamp(Math.sqrt(avgArea / Math.max(30, poly.area)), 0.72, 1.55);
      const centerBoost = 1.25 - 0.35 * clamp(dist / maxR);
      const baseSpeed = rng.range(180, 320) * velScale * areaFactor * centerBoost;

      // ~32% of shards fly toward the camera (scaling up dramatically), others tumble downward
      const towardCamera = rng.chance(0.32);
      const vz = towardCamera ? rng.range(0.55, 1.25) : rng.range(-0.22, 0.14);

      shards.push({
        poly,
        localVerts,
        boundR,
        vx: nx * baseSpeed + rng.range(-38, 38),
        vy: ny * baseSpeed - rng.range(24, 95),
        vz,
        gravityScale: towardCamera ? rng.range(0.45, 0.85) : rng.range(0.85, 1.35),
        omega: rng.sign() * rng.range(1.4, 5.2) * areaFactor,
        glintSpeed: rng.range(6, 14),
        glintPhase: rng.range(0, Math.PI * 2),
        delay: clamp(dist / maxR) * 0.055 + rng.range(0, 0.02),
        life: rng.range(0.76, 1.12),
      });
    }

    // Sort back-to-front by vz so shards flying toward the camera draw over receding ones
    shards.sort((a, b) => a.vz - b.vz);
    this.shards = shards;

    // 2. High-velocity small crystalline splinters
    const smallCount = Math.max(12, Math.round(config.smallShardCount * qScale));
    const smallShards: SmallShardSpec[] = [];
    for (let i = 0; i < smallCount; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r0 = rng.range(0, Math.min(this.width, this.height) * 0.32);
      const speed = rng.range(240, 520) * velScale;
      const depth = rng.range(0.65, 1.75);
      smallShards.push({
        x0: this.impactX + Math.cos(a) * r0,
        y0: this.impactY + Math.sin(a) * r0,
        vx: Math.cos(a) * speed * depth,
        vy: Math.sin(a) * speed * depth - rng.range(20, 80),
        omega: rng.sign() * rng.range(6, 18),
        angle0: rng.range(0, Math.PI * 2),
        size: rng.range(2.2, 5.2),
        delay: rng.range(0, 0.09),
        life: rng.range(0.55, 1.0),
        depth,
        bright: rng.chance(0.55),
      });
    }
    this.smallShards = smallShards;

    // 3. Explosive crystalline ice dust burst
    const dustCount = Math.max(24, Math.round(110 * qScale));
    this.dust = generateBurstSpecs(
      dustCount,
      config.seed ^ 0x77b12,
      this.impactX,
      this.impactY,
      [90 * velScale, 340 * velScale],
      this.gravity * 0.32,
      [0.45, 1.15],
    );
  }

  get shardCount(): number {
    return this.shards.length;
  }

  /**
   * Render the shattering shards and impact effects at `elapsed` seconds after Phase 6 start.
   * @param frozenSnapshot Pre-shatter frozen viewport Uint32Array (width * height) that each shard inherits.
   */
  render(
    surface: PixelSurface,
    frozenSnapshot: Uint32Array,
    palette: CompiledCryoPalette,
    elapsed: number,
    config: Pick<CryomancerTransitionConfig, 'glowIntensity' | 'reducedMotion'>,
  ): void {
    if (elapsed < 0) return;

    const w = this.width;
    const h = this.height;
    const colBuf = surface.color;
    const lightBuf = surface.light;
    const glow = clamp(config.glowIntensity, 0, 1.8);

    // 1. Expanding circular frost shockwave (0.00s..0.46s of shatter)
    if (elapsed < 0.5) {
      const shockT = clamp(elapsed / 0.46);
      const maxR = Math.hypot(w * 0.5, h * 0.5) * 1.18;
      const r = 14 + (maxR - 14) * easeOutCubic(shockT);
      const fade = 1 - shockT;
      drawShockwaveRing(
        surface,
        this.impactX,
        this.impactY,
        r,
        4 + 14 * fade,
        palette.glowCyan,
        palette.frostWhite,
        fade * 0.85,
        0.75 * fade * glow,
      );
    }

    // 2. Render every Voronoi shard inheriting its exact pixels from frozenSnapshot
    const txBuf: number[] = [];
    const tyBuf: number[] = [];

    for (let i = 0; i < this.shards.length; i++) {
      const sh = this.shards[i];
      const dt = Math.max(0, elapsed - sh.delay);
      if (dt > sh.life) continue;

      const lifeT = dt / sh.life;
      const alpha = lifeT < 0.72 ? 1 : 1 - (lifeT - 0.72) / 0.28;
      if (alpha <= 0.03) continue;

      const scale = Math.max(0.25, 1 + sh.vz * dt);
      const posX = sh.poly.cx + sh.vx * dt;
      const posY = sh.poly.cy + sh.vy * dt + 0.5 * this.gravity * sh.gravityScale * dt * dt;
      const angle = sh.omega * dt;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const maxExtent = sh.boundR * scale + 2;

      // Frustum cull off-screen shards
      if (
        posX + maxExtent < 0 ||
        posX - maxExtent >= w ||
        posY + maxExtent < 0 ||
        posY - maxExtent >= h
      ) {
        continue;
      }

      const verts = sh.localVerts;
      const n = verts.length;
      txBuf.length = n;
      tyBuf.length = n;

      let minX = w - 1;
      let maxX = 0;
      let minY = h - 1;
      let maxY = 0;

      for (let v = 0; v < n; v++) {
        const lx = verts[v].x * scale;
        const ly = verts[v].y * scale;
        const wx = posX + lx * cos - ly * sin;
        const wy = posY + lx * sin + ly * cos;
        txBuf[v] = wx;
        tyBuf[v] = wy;
        if (wx < minX) minX = wx;
        if (wx > maxX) maxX = wx;
        if (wy < minY) minY = wy;
        if (wy > maxY) maxY = wy;
      }

      const x0 = Math.max(0, Math.floor(minX));
      const x1 = Math.min(w - 1, Math.ceil(maxX));
      const y0 = Math.max(0, Math.floor(minY));
      const y1 = Math.min(h - 1, Math.ceil(maxY));
      if (x0 > x1 || y0 > y1) continue;

      const invScale = 1 / scale;
      const glint = Math.max(0, Math.sin(elapsed * sh.glintSpeed + sh.glintPhase));
      const glintBoost = glint > 0.72 ? (glint - 0.72) * 1.4 : 0;

      // Scanline-bounded polygon fill with inverse nearest-neighbor texture sampling
      const srcCx = sh.poly.cx;
      const srcCy = sh.poly.cy;

      for (let y = y0; y <= y1; y++) {
        const py = y + 0.5;
        const row = y * w;
        const bayerRow = (y & 3) << 2;

        // Collect scanline edge intersections
        let interCount = 0;
        // Small stack-like scanline intersection array (polygons have <= ~20 verts)
        const xs: number[] = [];
        for (let a = 0, b = n - 1; a < n; b = a++) {
          const yA = tyBuf[a];
          const yB = tyBuf[b];
          if ((yA <= py && yB > py) || (yB <= py && yA > py)) {
            const t = (py - yA) / (yB - yA);
            xs.push(txBuf[a] + t * (txBuf[b] - txBuf[a]));
            interCount++;
          }
        }
        if (interCount < 2) continue;
        xs.sort((a, b) => a - b);

        for (let k = 0; k + 1 < interCount; k += 2) {
          const sx0 = Math.max(x0, Math.ceil(xs[k] - 0.5));
          const sx1 = Math.min(x1, Math.floor(xs[k + 1] - 0.5));
          for (let x = sx0; x <= sx1; x++) {
            if (alpha < 1 && alpha <= BAYER4[bayerRow | (x & 3)]) continue;

            // Inverse transform screen pixel -> original frozen texture coordinate
            const dx = (x + 0.5 - posX) * invScale;
            const dy = (py - posY) * invScale;
            const ox = Math.round(srcCx + dx * cos + dy * sin);
            const oy = Math.round(srcCy - dx * sin + dy * cos);

            let sampleColor: number;
            if (ox >= 0 && oy >= 0 && ox < w && oy < h) {
              sampleColor = frozenSnapshot[oy * w + ox] || palette.darkIce;
            } else {
              sampleColor = palette.darkIce;
            }

            const idx = row + x;
            colBuf[idx] = sampleColor;

            if (glintBoost > 0.04) {
              const l = lightBuf[idx];
              const addV = (180 * glintBoost * glow) | 0;
              const r = Math.min(255, (l & 255) + (addV * 0.65) | 0);
              const g = Math.min(255, ((l >>> 8) & 255) + (addV * 0.9) | 0);
              const b = Math.min(255, ((l >>> 16) & 255) + addV);
              lightBuf[idx] = (255 << 24) | (b << 16) | (g << 8) | r;
            }
          }
        }
      }

      // Crisp crystalline broken-edge highlights around the shard perimeter
      const edgeCol = glint > 0.55 ? palette.frostWhite : palette.crystalLight;
      const edgeLight = (0.32 + 0.45 * glint) * alpha * glow;
      for (let v = 0; v < n; v++) {
        const next = (v + 1) % n;
        drawPixelLine(
          surface,
          txBuf[v],
          tyBuf[v],
          txBuf[next],
          tyBuf[next],
          edgeCol,
          alpha * 0.92,
          palette.glowCyan,
          edgeLight,
        );
      }
    }

    // 3. High-velocity small crystalline splinters
    for (let i = 0; i < this.smallShards.length; i++) {
      const s = this.smallShards[i];
      const dt = elapsed - s.delay;
      if (dt < 0 || dt > s.life) continue;
      const lifeT = dt / s.life;
      const alpha = 1 - lifeT * lifeT;
      const x = s.x0 + s.vx * dt;
      const y = s.y0 + s.vy * dt + 0.5 * this.gravity * 0.8 * dt * dt;
      const a = s.angle0 + s.omega * dt;
      const r = s.size * (0.7 + 0.5 * s.depth);
      const x1 = x + Math.cos(a) * r;
      const y1 = y + Math.sin(a) * r;
      const x2 = x - Math.cos(a) * r * 0.7;
      const y2 = y - Math.sin(a) * r * 0.7;
      drawPixelLine(
        surface,
        x2,
        y2,
        x1,
        y1,
        s.bright ? palette.frostWhite : palette.crystalLight,
        alpha,
        palette.glowCyan,
        0.5 * alpha * glow,
      );
      putPixel(surface, x, y, palette.peakWhite, alpha * 0.85);
    }

    // 4. Fading ice dust & sparkling crystalline particles
    const dustColors = [palette.frostWhite, palette.crystalLight, palette.glowCyan, palette.midIce];
    for (let i = 0; i < this.dust.length; i++) {
      const spec = this.dust[i];
      const st = evalBurstParticle(spec, elapsed);
      if (!st) continue;
      const col = dustColors[spec.colorIndex];
      if (spec.sparkle && st.lifeT < 0.45) {
        drawSparkle(surface, st.x, st.y, spec.size, palette.peakWhite, col, 0.45 * st.alpha * glow);
      } else {
        putPixel(surface, st.x, st.y, col, st.alpha);
        if (spec.size > 1) {
          putPixel(surface, st.x + 1, st.y, col, st.alpha * 0.7);
        }
        addLight(surface, st.x, st.y, palette.glowCyan, 0.3 * st.alpha * glow);
      }
    }

    // 5. Brief, localized cyan-white impact flash (never prolonged; softened in reducedMotion)
    const flashWindow = config.reducedMotion ? 0.14 : 0.22;
    if (elapsed < flashWindow) {
      const f = 1 - elapsed / flashWindow;
      const strength = (config.reducedMotion ? 0.45 : 1.15) * f * f * glow;
      addRadialGlow(
        surface,
        this.impactX,
        this.impactY,
        Math.min(w, h) * (0.28 + 0.32 * (1 - f)),
        palette.frostWhite,
        strength,
      );
      if (!config.reducedMotion && elapsed < 0.08) {
        addRadialGlow(
          surface,
          this.impactX,
          this.impactY,
          Math.min(w, h) * 0.16,
          palette.peakWhite,
          0.95 * (1 - elapsed / 0.08) * glow,
        );
      }
    }
  }
}
