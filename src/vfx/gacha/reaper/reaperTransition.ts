// "Eclipse of Oblivion" — Reaper Exclusive Fullscreen Gacha Transition.
// Orchestrates all 7 phases and 12 ordered layers using shared transition infrastructure
// and PixelFX-style dual-buffer (color + additive light) compositing.

import { composite, type FxFrame } from '../../../vendor/pixelfx/core/index.js';
import { clamp, easeInOutCubic, easeOutCubic, smoothstep } from '../shared/seededRandom';
import {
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
import { buildSlashCurve, renderCrescentSlash, type SlashCurve } from './crescentSlash';
import { DimensionalRuptureField } from './dimensionalRupture';
import { renderBlackEclipse } from './eclipsePortal';
import { GravityParticleField } from './gravityParticles';
import { LightExtinctionController } from './lightExtinction';
import { ReaperAuraSystem } from './reaperAura';
import {
  buildReaperPhaseDefinitions,
  compileReaperPalette,
  mergeReaperConfig,
  type CompiledReaperPalette,
  type ReaperPhaseId,
  type ReaperTransitionConfig,
} from './reaperConfig';
import { ShadowDisintegrationSystem } from './shadowDisintegration';
import { renderSpectralScythe } from './spectralScythe';

export interface ReaperInspectState {
  readonly sample: TimelineSample<ReaperPhaseId>;
  readonly sceneSwitched: boolean;
  readonly darknessLevel: number;
  readonly eclipseRadiusPx: number;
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
 * Integrated orbital clock that slows dramatically during Phase 4 (The Last Moment)
 * to create tense stillness right before the scythe strike.
 */
function computeGravityTime(time: number, tLastStart: number, tLastEnd: number): number {
  if (time <= tLastStart) return time;
  if (time <= tLastEnd) {
    return tLastStart + (time - tLastStart) * 0.16;
  }
  return tLastStart + (tLastEnd - tLastStart) * 0.16 + (time - tLastEnd);
}

export class ReaperTransition implements GachaTransitionInstance {
  readonly id = 'reaper';
  private config: ReaperTransitionConfig;
  private palette: CompiledReaperPalette;
  private timeline: TransitionTimeline<ReaperPhaseId>;

  private width: number;
  private height: number;

  private extinction!: LightExtinctionController;
  private gravity!: GravityParticleField;
  private slashCurve!: SlashCurve;
  private rupture!: DimensionalRuptureField;
  private disintegration!: ShadowDisintegrationSystem;
  private aura!: ReaperAuraSystem;

  // Reusable pixel buffers & offscreen canvases (zero per-frame allocations)
  private bgCanvas!: HTMLCanvasElement;
  private bgCtx!: CanvasRenderingContext2D;
  private compCanvas!: HTMLCanvasElement;
  private compCtx!: CanvasRenderingContext2D;
  private compImage!: ImageData;
  private charCanvas!: HTMLCanvasElement;
  private charCtx!: CanvasRenderingContext2D;

  private backFxSurface!: PixelSurface;
  private overlaySurface!: PixelSurface;
  private severedSnapshot!: Uint32Array;
  private severedSnapshotReady = false;

  constructor(width: number, height: number, overrides?: Partial<ReaperTransitionConfig>) {
    this.width = Math.max(64, Math.round(width));
    this.height = Math.max(64, Math.round(height));
    this.config = mergeReaperConfig(overrides);
    this.palette = compileReaperPalette(this.config.palette);
    this.timeline = new TransitionTimeline(
      buildReaperPhaseDefinitions(this.config.phaseDurations),
      this.config.totalDuration,
    );
    this.allocateBuffers();
    this.rebuildProceduralFields();
  }

  get duration(): number {
    return this.timeline.duration;
  }

  getTimeline(): TransitionTimeline<ReaperPhaseId> {
    return this.timeline;
  }

  getConfig(): Readonly<ReaperTransitionConfig> {
    return this.config;
  }

  getSlashCurve(): SlashCurve {
    return this.slashCurve;
  }

  getRuptureField(): DimensionalRuptureField {
    return this.rupture;
  }

  updateConfig(overrides: Partial<ReaperTransitionConfig>): void {
    const prev = this.config;
    this.config = mergeReaperConfig({ ...prev, ...overrides });
    this.palette = compileReaperPalette(this.config.palette);
    this.timeline = new TransitionTimeline(
      buildReaperPhaseDefinitions(this.config.phaseDurations),
      this.config.totalDuration,
    );

    const needsRebuild =
      prev.seed !== this.config.seed ||
      prev.particleCount !== this.config.particleCount ||
      prev.slashCurvature !== this.config.slashCurvature ||
      prev.scytheAttackAngle !== this.config.scytheAttackAngle ||
      prev.riftEdgeIrregularity !== this.config.riftEdgeIrregularity ||
      prev.disintegrationRate !== this.config.disintegrationRate ||
      prev.ambientAuraDensity !== this.config.ambientAuraDensity ||
      prev.quality !== this.config.quality;

    if (needsRebuild) {
      this.rebuildProceduralFields();
    } else {
      this.severedSnapshotReady = false;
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

  inspectAt(time: number): ReaperInspectState {
    const sample = this.timeline.sample(time);
    const t = sample.time;
    const pExt = this.timeline.progressOf('extinction', t);
    const pEcl = this.timeline.progressOf('eclipse', t);
    const winLast = this.timeline.getPhase('last-moment');
    const eclipseR =
      Math.min(this.width, this.height) *
      0.27 *
      this.config.eclipseSize *
      easeOutCubic(clamp(pEcl * this.config.eclipseGrowthSpeed));
    return {
      sample,
      sceneSwitched: t >= winLast.start + winLast.duration * 0.45,
      darknessLevel: clamp(0.15 + 0.45 * pExt + 0.40 * pEcl),
      eclipseRadiusPx: Math.round(eclipseR),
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
      const ch = makeOffscreenCanvas(this.width, this.height);
      this.charCanvas = ch.canvas;
      this.charCtx = ch.ctx;
    }
    this.backFxSurface = createPixelSurface(this.width, this.height);
    this.overlaySurface = createPixelSurface(this.width, this.height);
    this.severedSnapshot = new Uint32Array(this.width * this.height);
    this.severedSnapshotReady = false;
  }

  private rebuildProceduralFields(): void {
    this.extinction = new LightExtinctionController(
      this.width,
      this.height,
      this.config.seed,
      this.config.quality,
    );
    this.gravity = new GravityParticleField(
      this.width,
      this.height,
      this.config.seed,
      this.config.particleCount,
      this.config.quality,
    );
    this.slashCurve = buildSlashCurve(
      this.width,
      this.height,
      this.config.slashCurvature,
      this.config.scytheAttackAngle - -0.62,
    );
    this.rupture = new DimensionalRuptureField(
      this.width,
      this.height,
      this.slashCurve,
      this.config.riftEdgeIrregularity,
      this.config.seed,
    );
    this.disintegration = new ShadowDisintegrationSystem(
      this.width,
      this.height,
      this.slashCurve,
      this.config.seed,
      this.config.disintegrationRate,
      this.config.quality,
    );
    this.aura = new ReaperAuraSystem(
      this.width,
      this.height,
      this.config.seed,
      this.config.ambientAuraDensity,
      this.config.quality,
    );
    this.severedSnapshotReady = false;
  }

  /**
   * Capture the dark eclipse void screen right before Phase 6 splits it along the curved slash,
   * so both separating halves visibly carry the severed dark void & eclipse corona!
   */
  private ensureSeveredSnapshot(): void {
    if (this.severedSnapshotReady) return;
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const eclipseR = Math.min(w, h) * 0.27 * this.config.eclipseSize;

    clearPixelSurface(this.overlaySurface);
    this.overlaySurface.color.fill(this.palette.absDark);

    if (this.config.layers.eclipse) {
      renderBlackEclipse(this.overlaySurface, this.palette, {
        cx,
        cy,
        radius: eclipseR,
        coronaIntensity: this.config.coronaIntensity * 0.9,
        pulse: 0.25,
        time: 3.3,
        opacity: 1,
        seed: this.config.seed,
        showRings: true,
      });
    }

    const tmp = new Uint8ClampedArray(w * h * 4);
    composite(this.overlaySurface as unknown as FxFrame, tmp, this.palette.absDark, 1);
    this.severedSnapshot.set(new Uint32Array(tmp.buffer));
    this.severedSnapshotReady = true;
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
    const L = this.config.layers;

    const pExt = this.timeline.progressOf('extinction', t);
    const pEcl = this.timeline.progressOf('eclipse', t);
    const pScythe = this.timeline.progressOf('scythe', t);
    const pLast = this.timeline.progressOf('last-moment', t);
    const pSev = this.timeline.progressOf('severance', t);
    const pRupt = this.timeline.progressOf('rupture', t);
    const pMan = this.timeline.progressOf('manifestation', t);

    const winLast = this.timeline.getPhase('last-moment');
    const winSev = this.timeline.getPhase('severance');
    const winRupt = this.timeline.getPhase('rupture');
    const winMan = this.timeline.getPhase('manifestation');

    // Underlying scene switches while the screen is completely obscured in darkness (Phase 4)
    const sceneSwitched = t >= winLast.start + winLast.duration * 0.45;
    if (sceneSwitched) {
      hooks.onSceneSwitch?.();
    }

    // Camera zoom & shake
    const zoomMax = this.config.reducedMotion
      ? this.config.cameraZoom * 0.25
      : this.config.cameraZoom;
    let zoom = 1;
    if (t < winSev.start) {
      const pullIn = smoothstep(0, 1, pExt) * 0.35 + smoothstep(0, 1, pEcl) * 0.35 + smoothstep(0, 1, pLast) * 0.55;
      zoom = 1 + zoomMax * pullIn;
    } else if (t >= winRupt.start) {
      zoom = 1 + zoomMax * 0.85 * easeOutCubic(pMan);
    }

    let shakeAmp = 0;
    if (pSev > 0.14 && pSev < 0.78) {
      const k = Math.sin(clamp((pSev - 0.14) / 0.64) * Math.PI);
      shakeAmp = this.config.cameraShake * k;
    } else if (pRupt > 0 && pRupt < 0.35) {
      shakeAmp = this.config.cameraShake * 0.38 * (1 - pRupt / 0.35);
    }
    const shake = computeCameraShake(t, shakeAmp, this.config.seed, 40, this.config.reducedMotion);

    // -------------------------------------------------------------------------
    // LAYERS 1–4: Summon Scene -> Light Extinction -> Reaper Background -> Character
    // -------------------------------------------------------------------------
    this.bgCtx.imageSmoothingEnabled = false;
    clearPixelSurface(this.backFxSurface);

    if (!sceneSwitched) {
      // Layer 1: Existing summoning scene
      this.bgCtx.fillStyle = this.config.palette.absDark;
      this.bgCtx.fillRect(0, 0, w, h);
      if (L.summonScene && hooks.drawSummonScene) {
        hooks.drawSummonScene(this.bgCtx, w, h, t);
      }

      // Layer 2: Light Extinction (desaturation, darkening, dark vignette, edge distortion)
      if (L.lightExtinction) {
        const desat = easeInOutCubic(pExt) * 0.92 + 0.08 * pEcl;
        const dark = easeInOutCubic(pExt) * 0.52 + easeInOutCubic(pEcl) * 0.48;
        const vig = 0.2 + 0.72 * pExt + 0.45 * pEcl;
        const edgeDist =
          this.config.quality === 'low' || this.config.reducedMotion
            ? 0
            : smoothstep(0.2, 0.9, pExt) * (1 - 0.6 * pEcl);

        const img = this.bgCtx.getImageData(0, 0, w, h);
        this.extinction.applyToBuffer(
          img.data,
          desat,
          dark,
          vig,
          edgeDist,
          t,
          this.palette.voidRgb,
        );
        this.bgCtx.putImageData(img, 0, 0);

        // Upward-drifting shadow particles as warmth dies
        this.extinction.renderRisingShadows(
          this.backFxSurface,
          this.palette,
          t,
          smoothstep(0.08, 0.85, pExt) * (1 - 0.6 * pScythe),
          this.config.coronaIntensity,
        );
        this.compositeSurfaceOver(this.backFxSurface, this.bgCtx);
      }
    } else {
      // Layer 3: Reaper Manifestation background + calm rotating giant eclipse
      const revealTime = Math.max(0, rawTime - winRupt.start);
      if (L.reaperAura) {
        this.aura.renderBackground(
          this.backFxSurface,
          this.palette,
          revealTime,
          this.config.eclipseSize,
          this.config.coronaIntensity,
          L.eclipse,
        );
        composite(
          this.backFxSurface as unknown as FxFrame,
          this.compImage.data,
          this.palette.absDark,
          1,
        );
        this.bgCtx.putImageData(this.compImage, 0, 0);
      } else {
        this.bgCtx.fillStyle = this.config.palette.absDark;
        this.bgCtx.fillRect(0, 0, w, h);
      }

      // Layer 4: Reaper character sprite (emerges from dark silhouette -> purple rim -> full detail)
      if (L.character && hooks.drawCharacter && t >= winRupt.start) {
        const charCy = Math.round(h * 0.72);
        const charScale = Math.max(2, Math.round((Math.min(w, h) / 210) * 1.15));
        const charTime = Math.max(0, rawTime - winMan.start);
        const detailReveal = smoothstep(0.0, 0.62, pMan);
        const entranceAlpha = smoothstep(0.18, 0.75, pRupt);

        if (entranceAlpha > 0.02) {
          this.charCtx.clearRect(0, 0, w, h);
          this.charCtx.imageSmoothingEnabled = false;
          hooks.drawCharacter(this.charCtx, cx, charCy, charScale, charTime);

          if (detailReveal < 0.99) {
            // Silhouette -> purple-rim-lit -> full detail transition
            const cImg = this.charCtx.getImageData(0, 0, w, h);
            const d = cImg.data;
            for (let i = 0; i < d.length; i += 4) {
              if (d[i + 3] === 0) continue;
              // Dark shadow silhouette tinted deep violet at 0 -> real pixel colors at 1
              d[i] = Math.round(16 * (1 - detailReveal) + d[i] * detailReveal);
              d[i + 1] = Math.round(8 * (1 - detailReveal) + d[i + 1] * detailReveal);
              d[i + 2] = Math.round(28 * (1 - detailReveal) + d[i + 2] * detailReveal);
              d[i + 3] = Math.round(d[i + 3] * entranceAlpha);
            }
            this.charCtx.putImageData(cImg, 0, 0);
          }
          this.bgCtx.drawImage(this.charCanvas, 0, 0);
        }
      }
    }

    // -------------------------------------------------------------------------
    // LAYERS 5–11: Eclipse -> Gravity -> Spectral Scythe -> Slash -> Rupture -> Disintegration -> Mist
    // -------------------------------------------------------------------------
    clearPixelSurface(this.overlaySurface);
    const eclipseMaxR = Math.min(w, h) * 0.27 * this.config.eclipseSize;

    if (t < winRupt.start) {
      // Fullscreen darkness mask once Phase 3–5 is active (guarantees 100% obscuration before Phase 4 switch)
      if (t >= winLast.start * 0.85) {
        const maskAlpha = smoothstep(0.65, 1.0, pEcl);
        if (maskAlpha >= 0.99) {
          this.overlaySurface.color.fill(this.palette.absDark);
        }
      }

      // Layer 5: Fullscreen Black Eclipse (Phases 2–5)
      if (L.eclipse && pEcl > 0) {
        const grow = easeOutCubic(clamp(pEcl * this.config.eclipseGrowthSpeed));
        const pulse = pLast > 0.15 && pLast < 0.85 ? Math.sin(clamp((pLast - 0.15) / 0.7) * Math.PI) : 0;
        const dimFactor = pLast > 0 ? 1 - 0.25 * pLast : 1;
        renderBlackEclipse(this.overlaySurface, this.palette, {
          cx,
          cy,
          radius: 4 + (eclipseMaxR - 4) * grow,
          coronaIntensity: this.config.coronaIntensity * dimFactor,
          pulse,
          time: t,
          opacity: clamp(pEcl * 2.2),
          seed: this.config.seed,
          showRings: true,
        });
      }

      // Layer 6: Gravitational particles spiraling into the Black Eclipse
      if (L.gravityParticles && pEcl > 0.05 && t < winSev.start) {
        const gTime = computeGravityTime(t, winLast.start, winLast.end);
        const curR = 4 + (eclipseMaxR - 4) * easeOutCubic(clamp(pEcl * this.config.eclipseGrowthSpeed));
        const gAlpha = smoothstep(0.05, 0.4, pEcl) * (1 - 0.5 * pLast);
        this.gravity.render(
          this.overlaySurface,
          this.palette,
          cx,
          cy,
          curR,
          gTime,
          this.config.gravityStrength,
          this.config.orbitalSpeed,
          gAlpha,
        );
      }

      // Layer 7: Gigantic Spectral Death Scythe (Phases 3–4, disappears as it swings in Phase 5)
      if (L.spectralScythe && pScythe > 0 && pSev < 0.18) {
        const scytheFade = pSev > 0 ? 1 - pSev / 0.18 : 1;
        renderSpectralScythe(this.overlaySurface, this.palette, {
          cx,
          cy,
          size: this.config.scytheSize,
          manifest: clamp(pScythe * this.config.scytheManifestSpeed),
          windup: pLast,
          attackAngle: this.config.scytheAttackAngle,
          time: t,
          glowIntensity: this.config.coronaIntensity * scytheFade,
          seed: this.config.seed,
        });
      }

      // Layer 8: Single Colossal Crescent Slash (Phase 5 — Reality Severance)
      if (L.crescentSlash && pSev > 0) {
        renderCrescentSlash(this.overlaySurface, this.slashCurve, this.palette, {
          progress: pSev,
          thickness: this.config.slashThickness,
          glowIntensity: this.config.coronaIntensity,
          seed: this.config.seed,
          reducedMotion: this.config.reducedMotion,
        });
      }
    } else {
      // Layer 9: Curved Dimensional Rupture separating the severed dark eclipse screen (Phase 6)
      if (L.dimensionalRupture && pRupt < 0.995) {
        this.ensureSeveredSnapshot();
        this.rupture.render(this.overlaySurface, this.severedSnapshot, this.palette, {
          progress: pRupt,
          openingSpeed: this.config.riftOpeningSpeed,
          glowIntensity: this.config.coronaIntensity,
          time: t,
          seed: this.config.seed,
          reducedMotion: this.config.reducedMotion,
        });
      }

      // Layer 10: Shadow Disintegration clusters dissolving off the torn boundaries
      if (L.shadowDisintegration) {
        const ruptElapsed = rawTime - winRupt.start;
        this.disintegration.render(
          this.overlaySurface,
          this.palette,
          ruptElapsed,
          winRupt.duration,
          this.config.riftOpeningSpeed,
          this.config.coronaIntensity,
        );
      }

      // Layer 11: Foreground ground-level shadow mist & ambient dark energy motes
      if (L.reaperAura) {
        const mistTime = Math.max(0, rawTime - winRupt.start);
        const mistAlpha = smoothstep(0.15, 0.85, pRupt) * clamp(this.config.ambientAuraDensity, 0.2, 1.5);
        this.aura.renderForegroundMist(
          this.overlaySurface,
          this.palette,
          mistTime,
          mistAlpha,
          this.config.coronaIntensity,
        );
      }
    }

    // Composite overlaySurface onto bgCtx
    this.compositeSurfaceOver(this.overlaySurface, this.bgCtx);

    // Final nearest-neighbor presentation blit with camera zoom & shake
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.fillStyle = this.config.palette.absDark;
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

  private compositeSurfaceOver(surface: PixelSurface, destCtx: CanvasRenderingContext2D): void {
    const w = this.width;
    const h = this.height;
    composite(surface as unknown as FxFrame, this.compImage.data, null, 1);
    this.compCtx.putImageData(this.compImage, 0, 0);
    destCtx.imageSmoothingEnabled = false;
    destCtx.drawImage(this.compCanvas, 0, 0, w, h);
  }

  dispose(): void {
    this.severedSnapshotReady = false;
  }
}

// Register Reaper in the shared exclusive transition registry
registerExclusiveTransition<ReaperTransitionConfig>(
  'reaper',
  (width, height, config) => new ReaperTransition(width, height, config),
);
