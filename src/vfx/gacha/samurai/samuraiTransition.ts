// "Severed Moon" — Samurai Exclusive Fullscreen Gacha Transition.
// Orchestrates all 7 phases (5.50s) and 13 ordered layers using the shared transition
// infrastructure and PixelFX dual-buffer (color + additive light) compositing.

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
import { CherryBlossomSystem } from './cherryBlossoms';
import { renderCrimsonMoon } from './crimsonMoon';
import { evaluateDelayedImpact } from './delayedImpact';
import { renderKatanaUnsheathing, renderSheathingCue } from './katanaUnsheathing';
import { buildSamuraiStrikes } from './multiStrikeTimeline';
import { renderPrecisionSlash, type CutLine } from './precisionSlash';
import { SamuraiAuraSystem } from './samuraiAura';
import {
  buildSamuraiPhaseDefinitions,
  compileSamuraiPalette,
  mergeSamuraiConfig,
  type CompiledSamuraiPalette,
  type SamuraiPhaseId,
  type SamuraiTransitionConfig,
} from './samuraiConfig';
import { sliceScreenByLines, type ScreenSliceResult } from './screenPolygonSlice';
import { renderSeparatedSections } from './sectionSeparation';

export interface SamuraiInspectState {
  readonly sample: TimelineSample<SamuraiPhaseId>;
  readonly sceneSwitched: boolean;
  readonly activeStrikes: number;
  readonly sectionCount: number;
  readonly separated: boolean;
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

export class SamuraiTransition implements GachaTransitionInstance {
  readonly id = 'samurai';
  private config: SamuraiTransitionConfig;
  private palette: CompiledSamuraiPalette;
  private timeline: TransitionTimeline<SamuraiPhaseId>;

  private width: number;
  private height: number;

  private petals!: CherryBlossomSystem;
  private aura!: SamuraiAuraSystem;
  private strikes!: CutLine[];
  private sliceResult!: ScreenSliceResult;

  // Reusable pixel buffers & offscreen canvases
  private bgCanvas!: HTMLCanvasElement;
  private bgCtx!: CanvasRenderingContext2D;
  private compCanvas!: HTMLCanvasElement;
  private compCtx!: CanvasRenderingContext2D;
  private compImage!: ImageData;
  private silCanvas!: HTMLCanvasElement;
  private silCtx!: CanvasRenderingContext2D;

  private backFxSurface!: PixelSurface;
  private overlaySurface!: PixelSurface;
  private foregroundSnapshot!: Uint32Array;
  private foregroundSnapshotReady = false;

  constructor(width: number, height: number, overrides?: Partial<SamuraiTransitionConfig>) {
    this.width = Math.max(64, Math.round(width));
    this.height = Math.max(64, Math.round(height));
    this.config = mergeSamuraiConfig(overrides);
    this.palette = compileSamuraiPalette(this.config.palette);
    this.timeline = new TransitionTimeline(
      buildSamuraiPhaseDefinitions(this.config.phaseDurations),
      this.config.totalDuration,
    );
    this.allocateBuffers();
    this.rebuildProceduralFields();
  }

  get duration(): number {
    return this.timeline.duration;
  }

  getTimeline(): TransitionTimeline<SamuraiPhaseId> {
    return this.timeline;
  }

  getConfig(): Readonly<SamuraiTransitionConfig> {
    return this.config;
  }

  getStrikes(): readonly CutLine[] {
    return this.strikes;
  }

  getSliceResult(): ScreenSliceResult {
    return this.sliceResult;
  }

  updateConfig(overrides: Partial<SamuraiTransitionConfig>): void {
    const prev = this.config;
    this.config = mergeSamuraiConfig({ ...prev, ...overrides });
    this.palette = compileSamuraiPalette(this.config.palette);
    this.timeline = new TransitionTimeline(
      buildSamuraiPhaseDefinitions(this.config.phaseDurations),
      this.config.totalDuration,
    );

    const needsRebuild =
      prev.seed !== this.config.seed ||
      prev.petalCount !== this.config.petalCount ||
      prev.strike1AngleDeg !== this.config.strike1AngleDeg ||
      prev.strike2AngleDeg !== this.config.strike2AngleDeg ||
      prev.strike3AngleDeg !== this.config.strike3AngleDeg ||
      prev.strike3OffsetY !== this.config.strike3OffsetY ||
      prev.quality !== this.config.quality ||
      prev.totalDuration !== this.config.totalDuration;

    if (needsRebuild) {
      this.rebuildProceduralFields();
    } else {
      this.foregroundSnapshotReady = false;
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

  inspectAt(time: number): SamuraiInspectState {
    const sample = this.timeline.sample(time);
    const t = sample.time;
    const winStrikes = this.timeline.getPhase('swordsmanship');
    const winDelay = this.timeline.getPhase('delayed-severance');
    const delayState = evaluateDelayedImpact(this.timeline, t);

    let activeStrikes = 0;
    const strikeElapsed = t - winStrikes.start;
    for (let i = 0; i < this.strikes.length; i++) {
      if (strikeElapsed >= this.strikes[i].localStartSec) activeStrikes++;
    }

    return {
      sample,
      sceneSwitched: t >= winDelay.start + winDelay.duration * 0.4,
      activeStrikes,
      sectionCount: this.sliceResult.sections.length,
      separated: delayState.separated,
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
      const sil = makeOffscreenCanvas(this.width, this.height);
      this.silCanvas = sil.canvas;
      this.silCtx = sil.ctx;
    }
    this.backFxSurface = createPixelSurface(this.width, this.height);
    this.overlaySurface = createPixelSurface(this.width, this.height);
    this.foregroundSnapshot = new Uint32Array(this.width * this.height);
    this.foregroundSnapshotReady = false;
  }

  private rebuildProceduralFields(): void {
    this.petals = new CherryBlossomSystem(
      this.width,
      this.height,
      this.config.seed,
      this.config.petalCount,
      this.config.quality,
    );
    this.aura = new SamuraiAuraSystem(this.width, this.height, this.config.seed);
    const winStrikes = this.timeline.getPhase('swordsmanship');
    this.strikes = buildSamuraiStrikes(this.width, this.height, winStrikes.duration, this.config);
    this.sliceResult = sliceScreenByLines(this.width, this.height, this.strikes);
    this.foregroundSnapshotReady = false;
  }

  /** Draw the real Samurai sprite tinted as a dark charcoal silhouette beneath the Crimson Moon. */
  private drawSamuraiSilhouette(
    destCtx: CanvasRenderingContext2D,
    hooks: TransitionBackdropHooks,
    alpha: number,
  ): void {
    if (!hooks.drawCharacter || alpha <= 0.02) return;
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = Math.round(h * 0.72);
    const scale = Math.max(2, Math.round((Math.min(w, h) / 210) * 1.15));

    this.silCtx.clearRect(0, 0, w, h);
    this.silCtx.imageSmoothingEnabled = false;
    hooks.drawCharacter(this.silCtx, cx, cy, scale, 0);

    // Convert sprite to dark charcoal silhouette with subtle crimson rim
    this.silCtx.globalCompositeOperation = 'source-in';
    this.silCtx.fillStyle = this.config.palette.darkness;
    this.silCtx.fillRect(0, 0, w, h);
    this.silCtx.globalCompositeOperation = 'source-over';

    destCtx.save();
    destCtx.globalAlpha = clamp(alpha);
    destCtx.drawImage(this.silCanvas, 0, 0);
    destCtx.restore();
  }

  /**
   * Capture the intact Crimson Moon + Samurai silhouette foreground right before Phase 6
   * so every sliced polygon section inherits its exact visual pixels!
   */
  private ensureForegroundSnapshot(hooks: TransitionBackdropHooks): void {
    if (this.foregroundSnapshotReady) return;
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.45;
    const moonR = Math.min(w, h) * 0.30 * clamp(this.config.moonSize, 0.5, 1.5);

    clearPixelSurface(this.overlaySurface);
    this.overlaySurface.color.fill(this.palette.darkness);
    if (this.config.layers.crimsonMoon) {
      renderCrimsonMoon(this.overlaySurface, this.palette, {
        cx,
        cy,
        radius: moonR,
        opacity: 1,
        brightBoost: 0.16,
        cloudTime: 2.0,
        mistDensity: this.config.mistDensity,
        seed: this.config.seed,
        showClouds: this.config.layers.cloudsAndMist,
      });
    }

    composite(this.overlaySurface as unknown as FxFrame, this.compImage.data, this.palette.darkness, 1);
    this.compCtx.putImageData(this.compImage, 0, 0);
    if (this.config.layers.silhouette) {
      this.drawSamuraiSilhouette(this.compCtx, hooks, 1);
    }

    const snapImg = this.compCtx.getImageData(0, 0, w, h);
    this.foregroundSnapshot.set(new Uint32Array(snapImg.data.buffer));
    this.foregroundSnapshotReady = true;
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
    const L = this.config.layers;

    const pWind = this.timeline.progressOf('silent-wind', t);
    const pMoon = this.timeline.progressOf('crimson-moon', t);
    const pUnsh = this.timeline.progressOf('unsheathe', t);
    const pStrikes = this.timeline.progressOf('swordsmanship', t);
    const pSep = this.timeline.progressOf('severed-world', t);
    const pMan = this.timeline.progressOf('manifestation', t);

    const winStrikes = this.timeline.getPhase('swordsmanship');
    const winDelay = this.timeline.getPhase('delayed-severance');
    const winSep = this.timeline.getPhase('severed-world');
    const winMan = this.timeline.getPhase('manifestation');

    const delay = evaluateDelayedImpact(this.timeline, rawTime);

    // Switch underlying scene cleanly while the Crimson Moon foreground is still 100% intact (Phase 5)
    const sceneSwitched = t >= winDelay.start + winDelay.duration * 0.4;
    if (sceneSwitched) {
      hooks.onSceneSwitch?.();
    }

    // Minimal localized camera shake only on the 3 sharp strikes & initial separation
    let shakeAmp = 0;
    const strikeElapsed = t - winStrikes.start;
    if (pStrikes > 0 && pStrikes < 1) {
      for (let i = 0; i < this.strikes.length; i++) {
        const dt = strikeElapsed - this.strikes[i].localStartSec;
        if (dt >= 0 && dt < 0.09) {
          shakeAmp = Math.max(shakeAmp, this.config.cameraShake * 0.55 * (1 - dt / 0.09) * this.strikes[i].weight);
        }
      }
    } else if (pSep > 0 && pSep < 0.25) {
      shakeAmp = this.config.cameraShake * 0.65 * (1 - pSep / 0.25);
    }
    const shake = computeCameraShake(t, shakeAmp, this.config.seed, 42, this.config.reducedMotion);

    const zoomMax = this.config.reducedMotion ? this.config.cameraZoom * 0.25 : this.config.cameraZoom;
    const zoom = !delay.separated
      ? 1 + zoomMax * (smoothstep(0, 1, pWind) * 0.35 + smoothstep(0, 1, pMoon) * 0.4)
      : 1 + zoomMax * 0.85 * easeOutCubic(pMan);

    // -------------------------------------------------------------------------
    // LAYERS 1–4: Summon Scene -> Dark Crimson Grade -> Final Samurai Env & Sprite
    // -------------------------------------------------------------------------
    this.bgCtx.imageSmoothingEnabled = false;
    clearPixelSurface(this.backFxSurface);

    if (!sceneSwitched) {
      // Layer 1: Existing summoning scene
      this.bgCtx.fillStyle = this.config.palette.darkness;
      this.bgCtx.fillRect(0, 0, w, h);
      if (L.summonScene && hooks.drawSummonScene) {
        hooks.drawSummonScene(this.bgCtx, w, h, t);
      }

      // Layer 2: Scene darkening & subtle crimson vignette
      const desat = 0.15 + 0.55 * easeInOutCubic(pWind) + 0.3 * pMoon;
      const darken = 0.12 + 0.45 * easeInOutCubic(pWind) + 0.45 * pMoon;
      const vig = 0.22 + 0.62 * pWind + 0.3 * pMoon;
      const img = this.bgCtx.getImageData(0, 0, w, h);
      applyColdGradeAndVignette(img.data, w, h, desat, darken, vig, [46, 12, 22]);
      this.bgCtx.putImageData(img, 0, 0);
    } else {
      // Layer 3: Final Samurai nocturnal Crimson Moon mountain environment
      const revealTime = Math.max(0, rawTime - winSep.start);
      if (L.samuraiAura) {
        this.aura.renderBackground(
          this.backFxSurface,
          this.palette,
          revealTime,
          this.config.moonSize,
          this.config.mistDensity,
          L.crimsonMoon,
          L.cloudsAndMist,
        );
        composite(
          this.backFxSurface as unknown as FxFrame,
          this.compImage.data,
          this.palette.darkness,
          1,
        );
        this.bgCtx.putImageData(this.compImage, 0, 0);
      } else {
        this.bgCtx.fillStyle = this.config.palette.darkness;
        this.bgCtx.fillRect(0, 0, w, h);
      }

      // Layer 4: Real Samurai character sprite (calm & centered)
      if (L.character && hooks.drawCharacter) {
        const charCy = Math.round(h * 0.72);
        const charScale = Math.max(2, Math.round((Math.min(w, h) / 210) * 1.15));
        hooks.drawCharacter(this.bgCtx, cx, charCy, charScale, Math.max(0, rawTime - winMan.start));
      }
    }

    // -------------------------------------------------------------------------
    // LAYERS 5–12: Crimson Moon FG -> Silhouette -> Unsheathe -> Petals -> Slashes -> Sliced Sections -> Mist
    // -------------------------------------------------------------------------
    clearPixelSurface(this.overlaySurface);
    const moonR = Math.min(w, h) * 0.30 * clamp(this.config.moonSize, 0.5, 1.5);

    if (!delay.separated) {
      // Layer 5 & 6: Foreground Crimson Moon cinematic covering the summon scene (Phases 2–5)
      if (pMoon > 0) {
        const moonCover = easeInOutCubic(pMoon);
        // Solidify dark background behind the Crimson Moon by end of Phase 2
        if (moonCover > 0.02) {
          this.bgCtx.save();
          this.bgCtx.globalAlpha = moonCover;
          this.bgCtx.fillStyle = this.config.palette.darkness;
          this.bgCtx.fillRect(0, 0, w, h);
          this.bgCtx.restore();
        }
        if (L.crimsonMoon) {
          renderCrimsonMoon(this.overlaySurface, this.palette, {
            cx,
            cy: h * 0.45,
            radius: moonR * (0.85 + 0.15 * moonCover),
            opacity: moonCover,
            brightBoost: pUnsh > 0 ? 0.22 * smoothstep(0.2, 0.9, pUnsh) : 0,
            cloudTime: delay.petalDriftTime,
            mistDensity: this.config.mistDensity,
            seed: this.config.seed,
            showClouds: L.cloudsAndMist,
          });
          this.compositeSurfaceOver(this.overlaySurface, this.bgCtx);
          clearPixelSurface(this.overlaySurface);
        }

        // Layer 7: Lone Samurai silhouette beneath the Crimson Moon
        if (L.silhouette && pMoon > 0.3) {
          this.drawSamuraiSilhouette(this.bgCtx, hooks, smoothstep(0.3, 0.9, pMoon));
        }
      }

      // Layer 7b: Horizontal Katana Unsheathing close-up (Phase 3)
      if (L.unsheathe && pUnsh > 0 && pStrikes <= 0) {
        renderKatanaUnsheathing(this.overlaySurface, this.palette, {
          progress: pUnsh,
          speed: this.config.unsheatheSpeed,
          glowIntensity: this.config.cutEdgeGlow,
          reducedMotion: this.config.reducedMotion,
        });
      }

      // Layer 8: Drifting / frozen / split cherry blossom petals
      if (L.petals) {
        const activeCutLines =
          strikeElapsed >= 0
            ? this.strikes.filter((s) => strikeElapsed >= s.localStartSec)
            : [];
        const windVis = pUnsh > 0.35 && pStrikes <= 0 ? 0 : 1 - 0.5 * pMoon;
        this.petals.render(
          this.overlaySurface,
          this.palette,
          delay.petalDriftTime,
          this.config.petalWindSpeed,
          this.config.petalRotation,
          smoothstep(0.05, 0.55, pWind),
          windVis,
          activeCutLines,
          delay.petalSplitElapsed,
        );
      }

      // Layer 9: Three Precision Straight Katana Strikes (Phase 4 & lingering in Phase 5)
      if (L.slashes && strikeElapsed >= 0) {
        for (let i = 0; i < this.strikes.length; i++) {
          const st = this.strikes[i];
          const dt = strikeElapsed - st.localStartSec;
          if (dt < 0) continue;
          renderPrecisionSlash(this.overlaySurface, st, this.palette, {
            elapsed: dt,
            trailDuration: this.config.slashTrailDuration,
            thickness: this.config.slashThickness,
            speed: this.config.slashSpeed,
            sparkIntensity: this.config.sparkIntensity,
            scarGlow: delay.lingeringCutGlow,
            seed: this.config.seed,
          });
        }
      }

      // Layer 9b: Decisive Sword-Sheathing "Click" Cue near silhouette (end of Phase 5)
      if (L.unsheathe && delay.sheathingCue > 0.01) {
        renderSheathingCue(
          this.overlaySurface,
          this.palette,
          cx + 12,
          Math.round(h * 0.64),
          delay.sheathingCue,
          this.config.cutEdgeGlow,
          this.config.reducedMotion,
        );
      }
    } else {
      // Layer 10 & 11: Sliced Foreground Screen Sections sliding cleanly apart (Phase 6)
      if (L.slicedSections && pSep < 0.995) {
        this.ensureForegroundSnapshot(hooks);
        renderSeparatedSections(
          this.overlaySurface,
          this.foregroundSnapshot,
          this.sliceResult.sections,
          this.palette,
          {
            progress: pSep,
            separationSpeed: this.config.separationSpeed,
            rotationIntensity: this.config.sectionRotation,
            cutEdgeGlow: this.config.cutEdgeGlow,
            sparkIntensity: this.config.sparkIntensity,
            seed: this.config.seed,
            reducedMotion: this.config.reducedMotion,
          },
        );
      }

      // Layer 8 & 12: Ambient drifting cherry blossoms, ground mist, and calm katana glint (Phase 6–7 & idle)
      const idleClock = Math.max(0, rawTime - winSep.start);
      if (L.samuraiAura) {
        this.aura.renderForegroundMistAndGlint(
          this.overlaySurface,
          this.palette,
          idleClock,
          this.config.mistDensity,
          pMan > 0.25,
        );
      }
      if (L.petals) {
        this.petals.render(
          this.overlaySurface,
          this.palette,
          delay.petalDriftTime,
          this.config.petalWindSpeed * 0.72,
          this.config.petalRotation,
          0.9,
          0.55,
        );
      }
    }

    // Composite overlaySurface onto bgCtx
    this.compositeSurfaceOver(this.overlaySurface, this.bgCtx);

    // Optional developer polygon & trajectory debug overlay (always off in production)
    if (this.config.debugGeometry) {
      this.drawDebugGeometry(this.bgCtx);
    }

    // Final nearest-neighbor presentation blit with camera zoom & shake
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.fillStyle = this.config.palette.darkness;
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

  /** Developer-only visualization of slash lines, intersection points, polygons, and slide vectors. */
  private drawDebugGeometry(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    // 1. Sliced polygon outlines & movement vectors
    for (const sec of this.sliceResult.sections) {
      ctx.strokeStyle = 'rgba(255, 209, 214, 0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      sec.vertices.forEach((v, i) => {
        if (i === 0) ctx.moveTo(v.x, v.y);
        else ctx.lineTo(v.x, v.y);
      });
      ctx.closePath();
      ctx.stroke();

      // Movement vector arrow from centroid
      ctx.strokeStyle = '#65e6a5';
      ctx.beginPath();
      ctx.moveTo(sec.cx, sec.cy);
      ctx.lineTo(sec.cx + sec.dirX * 26, sec.cy + sec.dirY * 26);
      ctx.stroke();
    }

    // 2. Slash trajectories
    ctx.strokeStyle = '#f76a7c';
    ctx.setLineDash([4, 3]);
    for (const st of this.strikes) {
      ctx.beginPath();
      ctx.moveTo(st.x0, st.y0);
      ctx.lineTo(st.x1, st.y1);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 3. Exact line-line intersection points
    ctx.fillStyle = '#fff5f5';
    for (const pt of this.sliceResult.intersections) {
      ctx.fillRect(Math.round(pt.x) - 3, Math.round(pt.y) - 3, 6, 6);
    }
    ctx.restore();
  }

  private compositeSurfaceOver(surface: PixelSurface, destCtx: CanvasRenderingContext2D): void {
    const w = this.width;
    const h = this.height;
    composite(surface as unknown as FxFrame, this.compImage.data, null, 1);
    this.compCtx.putImageData(this.compImage, 0, 0);
    destCtx.imageSmoothingEnabled = false;
    destCtx.drawImage(this.compCanvas, 0, 0, w, h);
  }

  dispose(): void {
    this.foregroundSnapshotReady = false;
  }
}

// Register Samurai in the shared exclusive transition registry
registerExclusiveTransition<SamuraiTransitionConfig>(
  'samurai',
  (width, height, config) => new SamuraiTransition(width, height, config),
);
