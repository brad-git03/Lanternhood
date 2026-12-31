// Effect B: Living Tendril Simulator (Phases 3–7).
// Procedural spline-based shadow tendrils with independent organic wave oscillation,
// coiling tips, secondary branches, target-seeking soul capture, Dominion fullscreen expansion,
// Ascension charge contraction, and organic curling retraction.

import { QUALITY_PARTICLE_SCALE } from '../shared/particleSystem';
import { clamp, easeInOutCubic, easeOutCubic, lerp, randHash, SeededRandom } from '../shared/seededRandom';
import {
  BAYER4,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledNecroPalette, NecromancerTransitionConfig } from './necromancerConfig';
import type { SoulCaptureScheduler, TendrilAnchor } from './soulCapture';
import type { EvaluatedSoul } from './spectralSouls';

export interface SpinePoint {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly nx: number;
  readonly ny: number;
}

export interface EvaluatedTendril {
  readonly id: number;
  readonly layer: 'back' | 'front';
  readonly spine: readonly SpinePoint[];
  readonly activeLengthFrac: number;
  readonly pulseBoost: number;
}

interface BranchDef {
  /** Attachment point along parent spine (0.25..0.75). */
  readonly uAttach: number;
  readonly side: -1 | 1;
  readonly lenFrac: number;
  readonly thickFrac: number;
  readonly angleOffset: number;
  readonly phase: number;
}

interface TendrilDef {
  readonly id: number;
  readonly layer: 'back' | 'front';
  readonly rootX: number;
  readonly rootY: number;
  readonly baseAngle: number;
  readonly length: number;
  readonly baseThickness: number;
  readonly curvature: number;
  readonly waveAmp: number;
  readonly waveFreq: number;
  readonly waveSpeed: number;
  readonly phase: number;
  readonly coilDir: -1 | 1;
  readonly emergeDelay: number;
  readonly branches: readonly BranchDef[];
}

export interface TendrilEvalContext {
  /** 0..1 emergence during Phase 3 (1 afterward). */
  emerge: number;
  /** Seconds elapsed since Phase 4 (Harvest) started (negative before Phase 4). */
  harvestElapsed: number;
  /** 0..1 fullscreen Dominion takeover during Phase 5. */
  dominion: number;
  /** 0..1 charge contraction right before Ascension shockwave (Phase 6). */
  ascensionCharge: number;
  /** 0..1 organic retraction during Phase 7. */
  retract: number;
  /** Current timestamp for living oscillation. */
  time: number;
  /** Evaluated spectral souls for target-seeking & coiling. */
  souls: readonly EvaluatedSoul[];
  /** Capture scheduler assigning souls 1:1 to tendrils. */
  capture: SoulCaptureScheduler;
}

export class LivingTendrilSimulator {
  readonly width: number;
  readonly height: number;
  private readonly defs: readonly TendrilDef[];
  private readonly config: Pick<
    NecromancerTransitionConfig,
    'tendrilSpeed' | 'tendrilCurvature' | 'quality' | 'seed'
  >;

  constructor(
    width: number,
    height: number,
    config: Pick<
      NecromancerTransitionConfig,
      | 'seed'
      | 'tendrilCount'
      | 'tendrilLength'
      | 'tendrilThickness'
      | 'tendrilSpeed'
      | 'tendrilBranchDensity'
      | 'tendrilCurvature'
      | 'quality'
    >,
  ) {
    this.width = width;
    this.height = height;
    this.config = config;

    const rng = new SeededRandom(config.seed ^ 0x6f2d8b);
    const qScale = QUALITY_PARTICLE_SCALE[config.quality];
    const count = Math.max(8, Math.round(clamp(config.tendrilCount, 8, 28) * Math.max(0.6, qScale)));
    const cx = width * 0.5;
    const cy = height * 0.5;
    const diag = Math.hypot(width, height);
    const lenMul = clamp(config.tendrilLength, 0.5, 1.6);
    const thickMul = clamp(config.tendrilThickness, 0.5, 1.8);
    const branchDens = clamp(config.tendrilBranchDensity, 0, 1.8);

    const defs: TendrilDef[] = [];

    for (let i = 0; i < count; i++) {
      let rx = 0;
      let ry = 0;
      // Guarantee strong spawns from all 4 corners first, then perimeter edges
      if (i < 4) {
        rx = i % 2 === 0 ? -6 : width + 6;
        ry = i < 2 ? height + 6 : -6;
      } else {
        const edge = i % 4;
        if (edge === 0) {
          rx = rng.range(width * 0.08, width * 0.92);
          ry = height + 6;
        } else if (edge === 1) {
          rx = rng.range(width * 0.08, width * 0.92);
          ry = -6;
        } else if (edge === 2) {
          rx = -6;
          ry = rng.range(height * 0.1, height * 0.9);
        } else {
          rx = width + 6;
          ry = rng.range(height * 0.1, height * 0.9);
        }
      }

      const toCenter = Math.atan2(cy - ry, cx - rx);
      const baseAngle = toCenter + rng.range(-0.42, 0.42);
      const length = diag * rng.range(0.36, 0.56) * lenMul;
      const baseThickness = Math.max(4, Math.min(width, height) * rng.range(0.022, 0.044) * thickMul);

      // Secondary branches
      const bCount = Math.min(3, Math.round(rng.range(0.6, 2.2) * branchDens * qScale));
      const branches: BranchDef[] = [];
      for (let b = 0; b < bCount; b++) {
        branches.push({
          uAttach: rng.range(0.3, 0.72),
          side: b % 2 === 0 ? 1 : -1,
          lenFrac: rng.range(0.24, 0.42),
          thickFrac: rng.range(0.38, 0.58),
          angleOffset: rng.range(0.45, 0.85),
          phase: rng.range(0, Math.PI * 2),
        });
      }

      defs.push({
        id: i,
        layer: i % 3 === 0 ? 'front' : 'back',
        rootX: rx,
        rootY: ry,
        baseAngle,
        length,
        baseThickness,
        curvature: rng.sign() * rng.range(0.35, 0.95),
        waveAmp: rng.range(7, 17),
        waveFreq: rng.range(2.2, 4.0),
        waveSpeed: rng.range(1.8, 3.2),
        phase: rng.range(0, Math.PI * 2),
        coilDir: rng.sign(),
        emergeDelay: (i / count) * 0.32,
        branches,
      });
    }

    this.defs = defs;
  }

  getAnchors(): TendrilAnchor[] {
    return this.defs.map((d) => ({ id: d.id, rootX: d.rootX, rootY: d.rootY }));
  }

  /** Evaluate all tendrils' curved spines at the current timeline state. */
  evaluateAll(ctx: TendrilEvalContext): EvaluatedTendril[] {
    const segCount = this.config.quality === 'low' ? 14 : 20;
    const speed = clamp(this.config.tendrilSpeed, 0.4, 2.0);
    const curvMul = clamp(this.config.tendrilCurvature, 0.3, 1.8);
    const cx = this.width * 0.5;
    const cy = this.height * 0.5;
    const out: EvaluatedTendril[] = [];

    for (let i = 0; i < this.defs.length; i++) {
      const def = this.defs[i];
      const localEmerge = easeOutCubic(
        clamp((ctx.emerge - def.emergeDelay) / Math.max(0.15, 1 - def.emergeDelay)),
      );
      const retractEase = easeInOutCubic(clamp(ctx.retract));
      const growFactor = localEmerge * (1 - retractEase);
      if (growFactor <= 0.02) {
        out.push({ id: def.id, layer: def.layer, spine: [], activeLengthFrac: 0, pulseBoost: 0 });
        continue;
      }

      // Check if this tendril is currently reaching for / capturing / draining a spectral soul
      const assign = ctx.capture.getForTendril(def.id);
      let targetSoul: EvaluatedSoul | undefined;
      let seekWeight = 0;
      let coilAroundSoul = 0;
      let pulseBoost = 0;

      if (assign && ctx.harvestElapsed >= assign.reachStart && ctx.dominion < 0.7) {
        targetSoul = ctx.souls[assign.soulId];
        if (targetSoul && targetSoul.state !== 'dissolved') {
          if (ctx.harvestElapsed < assign.captureAt) {
            seekWeight = easeOutCubic(
              clamp((ctx.harvestElapsed - assign.reachStart) / Math.max(0.01, assign.captureAt - assign.reachStart)),
            );
          } else if (ctx.harvestElapsed < assign.drainEnd) {
            seekWeight = 1;
            const dt = (ctx.harvestElapsed - assign.captureAt) / Math.max(0.01, assign.drainEnd - assign.captureAt);
            coilAroundSoul = Math.sin(clamp(dt * 2.2) * Math.PI * 0.5);
            pulseBoost = Math.sin(dt * Math.PI);
          }
          seekWeight *= 1 - ctx.dominion;
        }
      }

      // Dominion (Phase 5) extends tendrils aggressively across the viewport toward the central core
      const dominionBoost = 1 + 0.55 * easeInOutCubic(ctx.dominion) - 0.14 * ctx.ascensionCharge;
      const curLen = def.length * growFactor * dominionBoost;
      const curThick = def.baseThickness * (0.85 + 0.45 * ctx.dominion) * (1 - 0.45 * retractEase);

      // Compute baseline target point (or soul target, or central core during Dominion)
      let dirAngle = def.baseAngle;
      if (ctx.dominion > 0.01) {
        const toCenter = Math.atan2(cy - def.rootY, cx - def.rootX);
        dirAngle = lerp(def.baseAngle, toCenter, clamp(ctx.dominion * 0.85));
      }

      let endX = def.rootX + Math.cos(dirAngle) * curLen;
      let endY = def.rootY + Math.sin(dirAngle) * curLen;
      if (targetSoul && seekWeight > 0.01) {
        endX = lerp(endX, targetSoul.x, seekWeight);
        endY = lerp(endY, targetSoul.y, seekWeight);
      }

      // Organic curved quadratic Bezier control point with living oscillation
      const dx = endX - def.rootX;
      const dy = endY - def.rootY;
      const dist = Math.hypot(dx, dy) || 1;
      const perpX = -dy / dist;
      const perpY = dx / dist;
      const bend =
        def.curvature * curvMul * dist * 0.28 +
        Math.sin(ctx.time * def.waveSpeed * speed + def.phase) * def.waveAmp * (1.2 - 0.4 * ctx.dominion);
      const ctrlX = (def.rootX + endX) * 0.5 + perpX * bend;
      const ctrlY = (def.rootY + endY) * 0.5 + perpY * bend;

      const spine: SpinePoint[] = [];
      for (let s = 0; s <= segCount; s++) {
        const u = s / segCount;
        const inv = 1 - u;
        let px = inv * inv * def.rootX + 2 * inv * u * ctrlX + u * u * endX;
        let py = inv * inv * def.rootY + 2 * inv * u * ctrlY + u * u * endY;

        // Traveling sinuous living wave along the body
        const wave =
          Math.sin(u * def.waveFreq * Math.PI - ctx.time * def.waveSpeed * speed * 1.6 + def.phase) *
          def.waveAmp *
          0.45 *
          u *
          (1 - seekWeight * 0.55);
        px += perpX * wave;
        py += perpY * wave;

        // Tip curling: coils tightly around captured soul OR curls backward during retraction
        const curlStrength =
          coilAroundSoul > 0.05
            ? coilAroundSoul * 0.9
            : retractEase > 0.05
              ? retractEase * 1.25
              : 0.35;
        if (u > 0.72) {
          const tipU = (u - 0.72) / 0.28;
          const coilA = def.coilDir * tipU * Math.PI * (1.25 + curlStrength * 1.1) + ctx.time * 1.8 * speed;
          const coilR = (coilAroundSoul > 0.05 ? 6.5 : 8.5 * curlStrength) * tipU * (1 - tipU * 0.35);
          px += Math.cos(coilA) * coilR;
          py += Math.sin(coilA) * coilR;
        }

        // Tapered organic thickness: thick at root, sleek whip-like tapered tip
        const r = Math.max(1.0, curThick * Math.pow(1 - u * 0.88, 0.75));
        spine.push({ x: px, y: py, r, nx: perpX, ny: perpY });
      }

      // Refine segment normals from adjacent spine points
      for (let s = 0; s < spine.length; s++) {
        const prev = spine[Math.max(0, s - 1)];
        const next = spine[Math.min(spine.length - 1, s + 1)];
        const tx = next.x - prev.x;
        const ty = next.y - prev.y;
        const tl = Math.hypot(tx, ty) || 1;
        (spine[s] as { nx: number; ny: number }).nx = -ty / tl;
        (spine[s] as { nx: number; ny: number }).ny = tx / tl;
      }

      out.push({
        id: def.id,
        layer: def.layer,
        spine,
        activeLengthFrac: growFactor,
        pulseBoost: Math.max(pulseBoost, ctx.ascensionCharge * 0.85),
      });
    }

    return out;
  }

  /** Render all tendrils belonging to `layer` ('back' or 'front') onto a PixelSurface. */
  renderLayer(
    surface: PixelSurface,
    palette: CompiledNecroPalette,
    evaluated: readonly EvaluatedTendril[],
    layer: 'back' | 'front',
    time: number,
    glowIntensity: number,
  ): void {
    const lowQ = this.config.quality === 'low';
    const glow = clamp(glowIntensity, 0.2, 1.8);

    for (let i = 0; i < evaluated.length; i++) {
      const ev = evaluated[i];
      if (ev.layer !== layer || ev.spine.length < 2) continue;
      const def = this.defs[ev.id];

      // 1. Render main continuous tendril body
      this.rasterizeSpine(surface, palette, ev.spine, ev.pulseBoost, lowQ, glow, def.id);

      // 2. Render secondary branching tendrils
      if (!lowQ && ev.activeLengthFrac > 0.25) {
        for (let b = 0; b < def.branches.length; b++) {
          const br = def.branches[b];
          const attachIdx = Math.min(
            ev.spine.length - 2,
            Math.max(1, Math.floor(br.uAttach * (ev.spine.length - 1))),
          );
          const root = ev.spine[attachIdx];
          const next = ev.spine[attachIdx + 1];
          const parentA = Math.atan2(next.y - root.y, next.x - root.x);
          const brA = parentA + br.side * br.angleOffset;
          const brLen = def.length * br.lenFrac * ev.activeLengthFrac;
          const brSpine: SpinePoint[] = [];
          const bSegs = 7;
          for (let k = 0; k <= bSegs; k++) {
            const u = k / bSegs;
            const bendA = brA + br.side * u * 0.55 + Math.sin(time * 3.2 + br.phase - u * 3) * 0.22;
            const bx = root.x + Math.cos(bendA) * brLen * u;
            const by = root.y + Math.sin(bendA) * brLen * u;
            const brR = Math.max(0.8, root.r * br.thickFrac * (1 - u * 0.85));
            brSpine.push({ x: bx, y: by, r: brR, nx: -Math.sin(bendA), ny: Math.cos(bendA) });
          }
          this.rasterizeSpine(surface, palette, brSpine, ev.pulseBoost * 0.65, true, glow * 0.8, def.id * 17 + b);
        }
      }

      // 3. Shadow particles leaking off the tendril surface
      if (!lowQ) {
        const leakCount = 5;
        for (let k = 0; k < leakCount; k++) {
          const sIdx = Math.floor(randHash(this.config.seed, def.id, k, 3) * ev.spine.length);
          const pt = ev.spine[sIdx];
          const cycle = (time * 1.4 + randHash(this.config.seed, def.id, k, 9)) % 1;
          const lx = pt.x + pt.nx * (pt.r + cycle * 9) * (k % 2 === 0 ? 1 : -1);
          const ly = pt.y - cycle * 12;
          const a = Math.sin(cycle * Math.PI) * 0.78;
          putPixel(surface, lx, ly, cycle < 0.4 ? palette.tendrilHi : palette.absShadow, a);
        }
      }
    }
  }

  /** Rasterize a continuous tapered pixel-art tendril spine with dark body + emerald edge highlight. */
  private rasterizeSpine(
    s: PixelSurface,
    pal: CompiledNecroPalette,
    spine: readonly SpinePoint[],
    pulseBoost: number,
    simple: boolean,
    glow: number,
    salt: number,
  ): void {
    const w = s.w;
    const h = s.h;
    const colBuf = s.color;
    const lightBuf = s.light;
    const hiR = pal.spectralGreen & 255;
    const hiG = (pal.spectralGreen >>> 8) & 255;
    const hiB = (pal.spectralGreen >>> 16) & 255;

    for (let i = 0; i < spine.length - 1; i++) {
      const a = spine[i];
      const b = spine[i + 1];
      const segDist = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(1, Math.ceil(segDist / Math.max(1.2, Math.min(a.r, b.r) * 0.55)));

      for (let st = 0; st <= steps; st++) {
        const f = st / steps;
        const cx = a.x + (b.x - a.x) * f;
        const cy = a.y + (b.y - a.y) * f;
        const r = a.r + (b.r - a.r) * f;
        const nx = a.nx + (b.nx - a.nx) * f;
        const ny = a.ny + (b.ny - a.ny) * f;

        const ir = Math.ceil(r + 1);
        const x0 = Math.max(0, Math.floor(cx - ir));
        const x1 = Math.min(w - 1, Math.ceil(cx + ir));
        const y0 = Math.max(0, Math.floor(cy - ir));
        const y1 = Math.min(h - 1, Math.ceil(cy + ir));
        if (x0 > x1 || y0 > y1) continue;

        const r2 = r * r;
        for (let y = y0; y <= y1; y++) {
          const dy = y - cy;
          const dy2 = dy * dy;
          const row = y * w;
          const bayerRow = (y & 3) << 2;
          for (let x = x0; x <= x1; x++) {
            const dx = x - cx;
            const d2 = dx * dx + dy2;
            if (d2 > r2) continue;

            const dNorm = Math.sqrt(d2) / (r || 1);
            // Subtle jagged pixel-art silhouette on outer rim
            if (dNorm > 0.86 && randHash(x, y, salt) < 0.28) continue;

            // Directional rim side (illuminated on one edge of the tendril)
            const sideDot = (dx * nx + dy * ny) / (r || 1);
            let col = pal.absShadow;
            let lk = 0;

            if (!simple && dNorm > 0.72 && sideDot > 0.25) {
              // Thin spectral emerald edge highlight
              col = pulseBoost > 0.35 ? pal.spectralGreen : pal.necroEnergy;
              lk = (0.24 + 0.45 * pulseBoost) * glow;
            } else if (dNorm > 0.56 && sideDot > -0.15) {
              // Deep living-darkness secondary shading
              col = pulseBoost > 0.45 ? pal.tendrilHi : pal.livingDark;
              if (pulseBoost > 0.45) lk = 0.16 * pulseBoost * glow;
            } else if (dNorm < 0.3 && pulseBoost > 0.55 && BAYER4[bayerRow | (x & 3)] < pulseBoost) {
              // Faint inner emerald vein glow when surging with soul energy
              col = pal.tendrilHi;
              lk = 0.18 * pulseBoost * glow;
            }

            const idx = row + x;
            colBuf[idx] = col;
            if (lk > 0.01) {
              const l = lightBuf[idx];
              const lr = Math.min(255, (l & 255) + hiR * lk) | 0;
              const lg = Math.min(255, ((l >>> 8) & 255) + hiG * lk) | 0;
              const lb = Math.min(255, ((l >>> 16) & 255) + hiB * lk) | 0;
              lightBuf[idx] = (255 << 24) | (lb << 16) | (lg << 8) | lr;
            }
          }
        }
      }
    }
  }
}
