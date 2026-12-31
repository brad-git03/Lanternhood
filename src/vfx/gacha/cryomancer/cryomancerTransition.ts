// "Frozen Eternity" — Cryomancer Exclusive Fullscreen Gacha Transition.
// Orchestrates all 7 phases and 11 ordered rendering layers on a virtual pixel-art canvas
// using PixelFX-style dual-buffer (color + additive light) compositing.

import { composite, type FxFrame } from '../../../vendor/pixelfx/core/index.js';
import { clamp, easeInOutCubic, easeOutCubic, smoothstep } from '../shared/seededRandom';
import {
  applyColdGradeAndVignette,
  clearPixelSurface,
  computeCameraShake,
  createPixelSurface,
  type PixelSurface,
} from '../shared/screenEffects';
import {
  registerExclusiveTransition,
  type GachaTransitionInstance,
  type TransitionBackdropHooks,
} from '../shared/transitionRenderer';
import { TransitionTimeline, type TimelineSample } from '../shared/transitionTimeline';
import { ColdAtmosphereSystem } from './coldAtmosphere';
import {
  buildCryoPhaseDefinitions,
  compileCryoPalette,
  mergeCryomancerConfig,
  type CompiledCryoPalette,
  type CryomancerPhaseId,
  type CryomancerTransitionConfig,
} from './cryomancerConfig';
import { FrostGrowthField } from './frostGrowth';
import { IceFractureField } from './iceFracture';
import { IceShatterSimulator } from './iceShatter';
import { renderAncientSnowflake } from './snowflakeSigil';

export interface CryomancerInspectState {
  readonly sample: TimelineSample<CryomancerPhaseId>;
  readonly sceneSwitched: boolean;
  readonly frostCoverageApprox: number;
  readonly shardCount: number;
}

function makeOffscreenCanvas(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

/**
 * Integrated drift clock that slows smoothly to a complete freeze during Phase 4 (Absolute Zero),
 * then resumes when the shatter explodes in Phase 6.
 */
function computeEffectiveDriftTime(
  time: number,
  tFreezeStart: number,
  tFreezeEnd: number,
  tShatterStart: number,
): number {
  const rampIn = 0.25;
  const rampStart = Math.max(0, tFreezeStart - rampIn);
  if (time <= rampStart) return time;
  if (time <= tFreezeStart) {
    // Decelerate linearly from speed 1 -> 0
    const u = (time - rampStart) / (tFreezeStart - rampStart || 0.01);
    return rampStart + (tFreezeStart - rampStart) * (u - 0.5 * u * u);
  }
  const frozenTime = rampStart + 0.5 * (tFreezeStart - rampStart);
  if (time <= tShatterStart) {
    // Completely frozen during Absolute Zero and Fracture (tiny micro-creep after freeze end)
    if (time <= tFreezeEnd) return frozenTime;
    return frozenTime + (time - tFreezeEnd) * 0.05;
  }
  // Resume snow/mist motion cleanly on shatter
  const baseAtShatter = frozenTime + (tShatterStart - tFreezeEnd) * 0.05;
  return baseAtShatter + (time - tShatterStart);
}

export class CryomancerTransition implements GachaTransitionInstance {
  readonly id = 'cryomancer';
  private config: CryomancerTransitionConfig;
  private palette: CompiledCryoPalette;
  private timeline: TransitionTimeline<CryomancerPhaseId>;

  private width: number;
  private height: number;

  private frost!: FrostGrowthField;
  private fracture!: IceFractureField;
  private shatter!: IceShatterSimulator;
  private atmosphere!: ColdAtmosphereSystem;

  // Reusable pixel buffers & offscreen canvases (zero per-frame allocations)
  private bgCanvas!: HTMLCanvasElement;
  private bgCtx!: CanvasRenderingContext2D;
  private compCanvas!: HTMLCanvasElement;
  private compCtx!: CanvasRenderingContext2D;
  private compImage!: ImageData;

  private backFxSurface!: PixelSurface;
  private overlaySurface!: PixelSurface;
  private frozenSnapshot!: Uint32Array;
  private frozenSnapshotReady = false;

  constructor(width: number, height: number, overrides?: Partial<CryomancerTransitionConfig>) {
    this.width = Math.max(64, Math.round(width));
    this.height = Math.max(64, Math.round(height));
    this.config = mergeCryomancerConfig(overrides);
    this.palette = compileCryoPalette(this.config.palette);
    this.timeline = new TransitionTimeline(
      buildCryoPhaseDefinitions(this.config.phaseDurations),
      this.config.totalDuration,
    );
    this.allocateBuffers();
    this.rebuildProceduralFields();
  }

  get duration(): number {
    return this.timeline.duration;
  }

  getTimeline(): TransitionTimeline<CryomancerPhaseId> {
    return this.timeline;
  }

  getConfig(): Readonly<CryomancerTransitionConfig> {
    return this.config;
  }

  getFrostField(): FrostGrowthField {
    return this.frost;
  }

  getFractureField(): IceFractureField {
    return this.fracture;
  }

  updateConfig(overrides: Partial<CryomancerTransitionConfig>): void {
    const prev = this.config;
    this.config = mergeCryomancerConfig({ ...prev, ...overrides });
    this.palette = compileCryoPalette(this.config.palette);
    this.timeline = new TransitionTimeline(
      buildCryoPhaseDefinitions(this.config.phaseDurations),
      this.config.totalDuration,
    );

    const needsRebuild =
      prev.seed !== this.config.seed ||
      prev.frostBranchDensity !== this.config.frostBranchDensity ||
      prev.iceThickness !== this.config.iceThickness ||
      prev.crackDensity !== this.config.crackDensity ||
      prev.largeShardCount !== this.config.largeShardCount ||
      prev.smallShardCount !== this.config.smallShardCount ||
      prev.fragmentVelocity !== this.config.fragmentVelocity ||
      prev.fragmentGravity !== this.config.fragmentGravity ||
      prev.snowParticleDensity !== this.config.snowParticleDensity ||
      prev.quality !== this.config.quality;

    if (needsRebuild) {
      this.rebuildProceduralFields();
    } else {
      this.frozenSnapshotReady = false;
    }
  }

  resize(width: number, height: number): void {
    const nw = Math.max(64, Math.round(width));
    const nh = Math.max(64, Math.round(height));
    if (nw === this.width && nh === this.height) return;
    this.width = nw;
    this.height = nh;
    this.allocateBuffers();
    this.rebuildProceduralFields();
  }

  inspectAt(time: number): CryomancerInspectState {
    const sample = this.timeline.sample(time);
    const pAbs = this.timeline.getPhase('absolute-zero');
    const p2 = this.timeline.progressOf('frost', sample.time);
    const p3 = this.timeline.progressOf('snowflake', sample.time);
    const closure = smoothstep(0.68, 0.98, p3);
    return {
      sample,
      sceneSwitched: sample.time >= pAbs.start + pAbs.duration * 0.35,
      frostCoverageApprox: this.frost.coverageAt(p2, closure, this.config.frostGrowthSpeed),
      shardCount: this.shatter.shardCount,
    };
  }

  private allocateBuffers(): void {
    if (typeof document !== 'undefined') {
      const bg = makeOffscreenCanvas(this.width, this.height);
      this.bgCanvas = bg.canvas;
      this.bgCtx = bg.ctx;
      const comp = makeOffscreenCanvas(this.width, this.height);
      this.compCanvas = comp.canvas;
      this.compCtx = comp.ctx;
      this.compImage = comp.ctx.createImageData(this.width, this.height);
    }
    this.backFxSurface = createPixelSurface(this.width, this.height);
    this.overlaySurface = createPixelSurface(this.width, this.height);
    this.frozenSnapshot = new Uint32Array(this.width * this.height);
    this.frozenSnapshotReady = false;
  }

  private rebuildProceduralFields(): void {
    this.frost = new FrostGrowthField(this.width, this.height, this.config);
    this.fracture = new IceFractureField(this.width, this.height, this.config);
    this.shatter = new IceShatterSimulator(this.fracture, this.config);
    this.atmosphere = new ColdAtmosphereSystem(
      this.width,
      this.height,
      this.config.seed,
      this.config.snowParticleDensity,
      this.config.quality,
    );
    this.frozenSnapshotReady = false;
  }

  /**
   * Pre-render the exact fully frozen surface (frost + completed snowflake + final fracture network)
   * into `frozenSnapshot` so every shattering shard in Phase 6 inherits its real frozen pixels.
   */
  private ensureFrozenSnapshot(): void {
    if (this.frozenSnapshotReady) return;
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const snowR = Math.min(w, h) * 0.34 * this.config.snowflakeSize;

    clearPixelSurface(this.overlaySurface);
    this.frost.render(this.overlaySurface, this.palette, 1, 1, this.config, 3.0);
    renderAncientSnowflake(this.overlaySurface, this.palette, {
      cx,
      cy,
      radius: snowR,
      construct: 1,
      rotation: 0.32,
      coreCharge: 0.85,
      frostPulse: 0,
      opacity: 1,
      glowIntensity: this.config.glowIntensity,
      time: 3.0,
      seed: this.config.seed,
      showRuneCircle: true,
    });
    this.fracture.render(this.overlaySurface, this.palette, 1, this.config.glowIntensity);

    // Composite color + additive light directly into Uint32Array frozenSnapshot
    const tmp = new Uint8ClampedArray(w * h * 4);
    composite(
      this.overlaySurface as unknown as FxFrame,
      tmp,
      this.palette.deepDark,
      1,
    );
    const u32View = new Uint32Array(tmp.buffer);
    this.frozenSnapshot.set(u32View);
    this.frozenSnapshotReady = true;
  }

  renderAt(
    targetCtx: CanvasRenderingContext2D,
    rawTime: number,
    hooks: TransitionBackdropHooks = {},
  ): void {
    const sample = this.timeline.sample(rawTime);
    const t = sample.time;
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.5;

    const pArrival = this.timeline.progressOf('arrival', t);
    const pFrost = this.timeline.progressOf('frost', t);
    const pSnowflake = this.timeline.progressOf('snowflake', t);
    const pAbsZero = this.timeline.progressOf('absolute-zero', t);
    const pFracture = this.timeline.progressOf('fracture', t);
    const pShatter = this.timeline.progressOf('shatter', t);
    const pManifest = this.timeline.progressOf('manifestation', t);

    const winAbs = this.timeline.getPhase('absolute-zero');
    const winShatter = this.timeline.getPhase('shatter');
    const winManifest = this.timeline.getPhase('manifestation');

    // Scene switch happens safely while the frozen overlay completely hides the viewport (Phase 4)
    const sceneSwitched = t >= winAbs.start + winAbs.duration * 0.35;
    if (sceneSwitched) {
      hooks.onSceneSwitch?.();
    }

    // Effective drift time (freezes cleanly during Phase 4, resumes on Shatter & idle)
    const driftTime =
      sample.completed
        ? computeEffectiveDriftTime(this.duration, winAbs.start, winAbs.end, winShatter.start) +
          sample.idleTime
        : computeEffectiveDriftTime(t, winAbs.start, winAbs.end, winShatter.start);

    // -------------------------------------------------------------------------
    // Camera zoom & shake computation
    // -------------------------------------------------------------------------
    const zoomMax = this.config.reducedMotion
      ? this.config.cameraZoomIntensity * 0.3
      : this.config.cameraZoomIntensity;
    let zoom = 1;
    if (!sceneSwitched) {
      // Subtle zoom inward during Arrival -> Frost -> Snowflake, then completely still in Absolute Zero
      const preFreezeZoom = smoothstep(0, 1, pArrival) * 0.5 + smoothstep(0, 1, pFrost) * 0.5;
      zoom = 1 + zoomMax * preFreezeZoom;
    } else if (t >= winShatter.start) {
      // Gentle cinematic reveal zoom during Manifestation
      const revealZoom = easeOutCubic(pManifest) * (zoomMax * 0.85);
      zoom = 1 + revealZoom;
    }

    let shakeIntensity = 0;
    if (pAbsZero > 0 && pAbsZero < 1 && !this.config.reducedMotion) {
      // Subtle low-frequency anticipation tremor at end of Absolute Zero
      shakeIntensity = 0.7 * smoothstep(0.45, 1, pAbsZero);
    } else if (pFracture > 0 && pFracture < 1) {
      shakeIntensity = (0.8 + 1.4 * pFracture) * (this.config.cameraShakeIntensity / 6);
    } else if (pShatter > 0 && pShatter < 0.55) {
      // Controlled impact punch right on shatter
      const decay = 1 - pShatter / 0.55;
      shakeIntensity = this.config.cameraShakeIntensity * decay * decay;
    }
    const shake = computeCameraShake(
      t,
      shakeIntensity,
      this.config.seed,
      pAbsZero > 0 && pAbsZero < 1 ? 16 : 38,
      this.config.reducedMotion,
    );

    // -------------------------------------------------------------------------
    // LAYERS 1–5: Background scene -> Desaturation -> Bg Snow -> Reveal Env -> Character
    // -------------------------------------------------------------------------
    this.bgCtx.imageSmoothingEnabled = false;
    clearPixelSurface(this.backFxSurface);

    if (!sceneSwitched) {
      // Layer 1: Existing gacha summoning scene
      this.bgCtx.fillStyle = this.config.palette.deepDark;
      this.bgCtx.fillRect(0, 0, w, h);
      if (hooks.drawSummonScene) {
        hooks.drawSummonScene(this.bgCtx, w, h, t);
      }

      // Layer 2: Scene-darkening, cold desaturation, and subtle blue vignette
      const coldRamp = easeInOutCubic(pArrival);
      const desat = 0.15 + 0.65 * coldRamp + 0.15 * pFrost;
      const darken = 0.08 + 0.44 * coldRamp + 0.22 * pFrost;
      const vignette = 0.18 + 0.62 * coldRamp + 0.18 * pFrost;
      const bgImg = this.bgCtx.getImageData(0, 0, w, h);
      applyColdGradeAndVignette(
        bgImg.data,
        w,
        h,
        desat,
        darken,
        vignette,
        this.palette.navyRgb,
      );
      this.bgCtx.putImageData(bgImg, 0, 0);

      // Layer 3: Background falling snow
      this.atmosphere.renderSnow(
        this.backFxSurface,
        this.palette,
        'back',
        driftTime,
        smoothstep(0.05, 0.75, pArrival) * 0.85,
        this.config.glowIntensity,
      );
      this.compositeSurfaceOver(this.backFxSurface, this.bgCtx);
    } else {
      // Layer 4: Dark frozen Cryomancer reveal environment
      const revealTime = Math.max(0, rawTime - winShatter.start);
      this.atmosphere.renderRevealEnvironment(
        this.backFxSurface,
        this.palette,
        revealTime,
        this.config.glowIntensity,
      );

      // Large, faded magical snowflake watermark slowly rotating behind the Cryomancer
      const bgSnowR = Math.min(w, h) * 0.43 * this.config.snowflakeSize;
      renderAncientSnowflake(this.backFxSurface, this.palette, {
        cx,
        cy: cy - h * 0.04,
        radius: bgSnowR,
        construct: 1,
        rotation: revealTime * 0.14,
        coreCharge: 0.18 + 0.08 * Math.sin(revealTime * 2.2),
        frostPulse: 0,
        opacity: 0.24,
        glowIntensity: this.config.glowIntensity * 0.65,
        time: revealTime,
        seed: this.config.seed,
        showRuneCircle: true,
      });

      // Layer 3: Background falling snow in reveal environment
      this.atmosphere.renderSnow(
        this.backFxSurface,
        this.palette,
        'back',
        driftTime,
        0.78,
        this.config.glowIntensity,
      );

      // Character back aura + back orbiting crystals
      const charCy = Math.round(h * 0.68);
      const auraRadius = Math.min(w, h) * 0.22;
      const auraStrength = smoothstep(0, 0.55, pShatter) * 0.6 + smoothstep(0, 0.5, pManifest) * 0.4;
      this.atmosphere.renderCharacterAura(
        this.backFxSurface,
        this.palette,
        cx,
        charCy - auraRadius * 0.45,
        auraRadius,
        revealTime,
        'back',
        auraStrength,
        this.config.glowIntensity,
      );

      // Blit reveal environment to bgCtx
      composite(
        this.backFxSurface as unknown as FxFrame,
        this.compImage.data,
        this.palette.deepDark,
        1,
      );
      this.bgCtx.putImageData(this.compImage, 0, 0);

      // Layer 5: Cryomancer sprite (crisp nearest-neighbor, centered, clear silhouette)
      if (hooks.drawCharacter) {
        const charScale = Math.max(2, Math.round((Math.min(w, h) / 180) * 1.15));
        hooks.drawCharacter(this.bgCtx, cx, charCy, charScale, Math.max(0, rawTime - winManifest.start));
      }

      // Front orbiting crystals & foot cold mist (drawn cleanly in front of character feet)
      clearPixelSurface(this.backFxSurface);
      this.atmosphere.renderCharacterAura(
        this.backFxSurface,
        this.palette,
        cx,
        charCy - auraRadius * 0.45,
        auraRadius,
        revealTime,
        'front',
        auraStrength,
        this.config.glowIntensity,
      );
      this.atmosphere.renderColdMist(
        this.backFxSurface,
        this.palette,
        driftTime,
        this.config.mistOpacity * 0.72,
        0.28,
        0,
      );
      this.compositeSurfaceOver(this.backFxSurface, this.bgCtx);
    }

    // -------------------------------------------------------------------------
    // LAYERS 6–10: Frost Overlay -> Ancient Snowflake -> Fractures -> Shatter -> Foreground Mist
    // -------------------------------------------------------------------------
    clearPixelSurface(this.overlaySurface);
    const snowR = Math.min(w, h) * 0.34 * this.config.snowflakeSize;

    if (t < winShatter.start) {
      // Layer 6: Fullscreen organic frost growth overlay (Phases 2–5)
      if (pFrost > 0) {
        const closure = smoothstep(0.68, 0.98, pSnowflake);
        this.frost.render(
          this.overlaySurface,
          this.palette,
          pFrost,
          closure,
          this.config,
          t,
        );
      }

      // Layer 7: Ancient Snowflake & rotating rune seal (Phases 3–5)
      if (pSnowflake > 0) {
        const construct = clamp(pSnowflake * this.config.snowflakeConstructionSpeed);
        // Slow rotation during Phase 3, stops completely in Phase 4 (Absolute Zero)
        const rotAngle = easeOutCubic(pSnowflake) * 0.32;
        const frostPulse = smoothstep(0.76, 1.0, pSnowflake);
        const coreCharge =
          pAbsZero > 0
            ? 0.25 + 0.75 * smoothstep(0, 0.9, pAbsZero)
            : pFracture > 0
              ? 1.0
              : 0.15 * construct;

        renderAncientSnowflake(this.overlaySurface, this.palette, {
          cx,
          cy,
          radius: snowR,
          construct,
          rotation: rotAngle,
          coreCharge,
          frostPulse: pAbsZero > 0 ? 0 : frostPulse,
          opacity: 1,
          glowIntensity: this.config.glowIntensity,
          time: pAbsZero > 0 ? winAbs.start : t,
          seed: this.config.seed,
          showRuneCircle: true,
        });
      }

      // Layer 8: Progressive ice fracture network (Phase 5)
      if (pFracture > 0) {
        this.fracture.render(
          this.overlaySurface,
          this.palette,
          pFracture,
          this.config.glowIntensity,
        );
      }
    } else {
      // Layer 9: Ice shatter fragments inheriting the exact frozen screen (Phase 6 & early Phase 7)
      const shatterElapsed = rawTime - winShatter.start;
      if (shatterElapsed < 1.35) {
        this.ensureFrozenSnapshot();
        this.shatter.render(
          this.overlaySurface,
          this.frozenSnapshot,
          this.palette,
          shatterElapsed,
          this.config,
        );
      }
    }

    // Layer 10: Foreground snow & drifting cold mist
    const mistAlpha =
      t < winAbs.start
        ? smoothstep(0.1, 0.9, pArrival) * this.config.mistOpacity * (1 - 0.5 * pSnowflake)
        : t < winShatter.start
          ? this.config.mistOpacity * 0.28
          : this.config.mistOpacity * (0.45 + 0.45 * (1 - pShatter));
    const shatterMistBoost = pShatter > 0 && pShatter < 1 ? Math.sin(pShatter * Math.PI) : 0;

    if (mistAlpha > 0.02) {
      this.atmosphere.renderColdMist(
        this.overlaySurface,
        this.palette,
        driftTime,
        mistAlpha,
        0.30,
        shatterMistBoost,
      );
    }

    this.atmosphere.renderSnow(
      this.overlaySurface,
      this.palette,
      'front',
      driftTime,
      t < winAbs.start ? smoothstep(0.15, 0.85, pArrival) * 0.72 : 0.65,
      this.config.glowIntensity,
    );

    // Composite overlaySurface onto bgCtx
    this.compositeSurfaceOver(this.overlaySurface, this.bgCtx);

    // -------------------------------------------------------------------------
    // Final presentation blit to targetCtx with camera zoom & shake (nearest-neighbor)
    // -------------------------------------------------------------------------
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.fillStyle = this.config.palette.deepDark;
    targetCtx.fillRect(0, 0, w, h);

    if (zoom !== 1 || shake.x !== 0 || shake.y !== 0) {
      const dw = Math.round(w * zoom);
      const dh = Math.round(h * zoom);
      const dx = Math.round((w - dw) * 0.5 + shake.x);
      const dy = Math.round((h - dh) * 0.5 + shake.y);
      targetCtx.drawImage(this.bgCanvas, 0, 0, w, h, dx, dy, dw, dh);
    } else {
      targetCtx.drawImage(this.bgCanvas, 0, 0);
    }
    targetCtx.restore();
  }

  /** Composite a transparent PixelSurface (color + additive light) over a target Canvas2D. */
  private compositeSurfaceOver(surface: PixelSurface, destCtx: CanvasRenderingContext2D): void {
    const w = this.width;
    const h = this.height;
    composite(surface as unknown as FxFrame, this.compImage.data, null, 1);
    this.compCtx.putImageData(this.compImage, 0, 0);
    destCtx.imageSmoothingEnabled = false;
    destCtx.drawImage(this.compCanvas, 0, 0, w, h);
  }

  dispose(): void {
    this.frozenSnapshotReady = false;
  }
}

// Register Cryomancer in the exclusive transition registry so future exclusive characters
// can follow the same pattern without modifying Cryomancer's modules.
registerExclusiveTransition<CryomancerTransitionConfig>(
  'cryomancer',
  (width, height, config) => new CryomancerTransition(width, height, config),
);
