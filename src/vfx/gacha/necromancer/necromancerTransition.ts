// "Dominion of the Dead" — Necromancer Exclusive Fullscreen Gacha Transition.
// Orchestrates all 7 phases and 14 ordered layers using the shared transition infrastructure
// and PixelFX dual-buffer (color + additive light) compositing.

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
import { LivingTendrilSimulator } from './livingTendrils';
import { NecromancerAuraSystem } from './necromancerAura';
import {
  buildNecroPhaseDefinitions,
  compileNecroPalette,
  mergeNecromancerConfig,
  type CompiledNecroPalette,
  type NecromancerPhaseId,
  type NecromancerTransitionConfig,
} from './necromancerConfig';
import { renderNecromancySeal } from './necromancySeal';
import { ShadowCorruptionMask } from './shadowCorruption';
import { renderShadowRetraction } from './shadowRetraction';
import { SoulAscensionEffect } from './soulAscension';
import { SoulCaptureScheduler } from './soulCapture';
import { renderSoulEnergyTransfers } from './soulEnergyTransfer';
import {
  generateSpectralSouls,
  renderSpectralSoul,
  type SpectralSoulSpec,
} from './spectralSouls';

export interface NecromancerInspectState {
  readonly sample: TimelineSample<NecromancerPhaseId>;
  readonly sceneSwitched: boolean;
  readonly shadowCoverage: number;
  readonly capturedSouls: number;
  readonly corePower: number;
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

export class NecromancerTransition implements GachaTransitionInstance {
  readonly id = 'necromancer';
  private config: NecromancerTransitionConfig;
  private palette: CompiledNecroPalette;
  private timeline: TransitionTimeline<NecromancerPhaseId>;

  private width: number;
  private height: number;

  private tendrils!: LivingTendrilSimulator;
  private corruption!: ShadowCorruptionMask;
  private souls!: SpectralSoulSpec[];
  private capture!: SoulCaptureScheduler;
  private ascension!: SoulAscensionEffect;
  private aura!: NecromancerAuraSystem;

  // Reusable pixel buffers & offscreen canvases
  private bgCanvas!: HTMLCanvasElement;
  private bgCtx!: CanvasRenderingContext2D;
  private compCanvas!: HTMLCanvasElement;
  private compCtx!: CanvasRenderingContext2D;
  private compImage!: ImageData;

  private backFxSurface!: PixelSurface;
  private overlaySurface!: PixelSurface;

  constructor(width: number, height: number, overrides?: Partial<NecromancerTransitionConfig>) {
    this.width = Math.max(64, Math.round(width));
    this.height = Math.max(64, Math.round(height));
    this.config = mergeNecromancerConfig(overrides);
    this.palette = compileNecroPalette(this.config.palette);
    this.timeline = new TransitionTimeline(
      buildNecroPhaseDefinitions(this.config.phaseDurations),
      this.config.totalDuration,
    );
    this.allocateBuffers();
    this.rebuildProceduralFields();
  }

  get duration(): number {
    return this.timeline.duration;
  }

  getTimeline(): TransitionTimeline<NecromancerPhaseId> {
    return this.timeline;
  }

  getConfig(): Readonly<NecromancerTransitionConfig> {
    return this.config;
  }

  getCorruptionMask(): ShadowCorruptionMask {
    return this.corruption;
  }

  getCaptureScheduler(): SoulCaptureScheduler {
    return this.capture;
  }

  updateConfig(overrides: Partial<NecromancerTransitionConfig>): void {
    const prev = this.config;
    this.config = mergeNecromancerConfig({ ...prev, ...overrides });
    this.palette = compileNecroPalette(this.config.palette);
    this.timeline = new TransitionTimeline(
      buildNecroPhaseDefinitions(this.config.phaseDurations),
      this.config.totalDuration,
    );

    const needsRebuild =
      prev.seed !== this.config.seed ||
      prev.tendrilCount !== this.config.tendrilCount ||
      prev.tendrilLength !== this.config.tendrilLength ||
      prev.tendrilThickness !== this.config.tendrilThickness ||
      prev.tendrilBranchDensity !== this.config.tendrilBranchDensity ||
      prev.soulCount !== this.config.soulCount ||
      prev.captureFrequency !== this.config.captureFrequency ||
      prev.soulDrainDuration !== this.config.soulDrainDuration ||
      prev.ambientParticleDensity !== this.config.ambientParticleDensity ||
      prev.quality !== this.config.quality ||
      prev.totalDuration !== this.config.totalDuration;

    if (needsRebuild) {
      this.rebuildProceduralFields();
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

  inspectAt(time: number): NecromancerInspectState {
    const sample = this.timeline.sample(time);
    const t = sample.time;
    const winHarv = this.timeline.getPhase('harvest');
    const winDom = this.timeline.getPhase('dominion');
    const pTend = this.timeline.progressOf('tendrils', t);
    const pHarv = this.timeline.progressOf('harvest', t);
    const pDom = this.timeline.progressOf('dominion', t);

    const corruptLevel = this.computeCorruptionLevel(pTend, pHarv, pDom);
    const harvestElapsed = t - winHarv.start;
    let captured = 0;
    for (let i = 0; i < this.capture.assignments.length; i++) {
      if (harvestElapsed >= this.capture.assignments[i].captureAt) captured++;
    }

    return {
      sample,
      sceneSwitched: t >= winDom.start + winDom.duration * 0.72,
      shadowCoverage: this.corruption.coverageAt(corruptLevel),
      capturedSouls: captured,
      corePower: this.capture.accumulatedCoreEnergy(harvestElapsed),
    };
  }

  private computeCorruptionLevel(pTend: number, pHarv: number, pDom: number): number {
    const spd = clamp(this.config.shadowCorruptionSpeed, 0.5, 1.8);
    // Creeps steadily during Tendrils & Harvest (~0.55), then surges to >= 1.15 (100% covered) by Dominion 70%
    return pTend * 0.34 * spd + pHarv * 0.24 * spd + easeInOutCubic(pDom) * 0.85;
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
  }

  private rebuildProceduralFields(): void {
    this.tendrils = new LivingTendrilSimulator(this.width, this.height, this.config);
    this.corruption = new ShadowCorruptionMask(this.width, this.height, this.config.seed);
    this.souls = generateSpectralSouls(
      clamp(Math.round(this.config.soulCount), 4, 24),
      this.config.seed,
    );
    const harvestWin = this.timeline.getPhase('harvest');
    this.capture = new SoulCaptureScheduler(
      this.souls,
      this.tendrils.getAnchors(),
      this.width,
      this.height,
      harvestWin.duration,
      this.config.captureFrequency,
      this.config.soulDrainDuration,
    );
    this.ascension = new SoulAscensionEffect(
      this.width,
      this.height,
      this.config.seed,
      this.config.quality,
    );
    this.aura = new NecromancerAuraSystem(
      this.width,
      this.height,
      this.config.seed,
      this.config.ambientParticleDensity,
      this.config.quality,
    );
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

    const pWhisp = this.timeline.progressOf('whisper', t);
    const pRit = this.timeline.progressOf('ritual', t);
    const pTend = this.timeline.progressOf('tendrils', t);
    const pHarv = this.timeline.progressOf('harvest', t);
    const pDom = this.timeline.progressOf('dominion', t);
    const pAsc = this.timeline.progressOf('ascension', t);
    const pMan = this.timeline.progressOf('manifestation', t);

    const winHarv = this.timeline.getPhase('harvest');
    const winDom = this.timeline.getPhase('dominion');
    const winAsc = this.timeline.getPhase('ascension');
    const winMan = this.timeline.getPhase('manifestation');

    // Underlying scene switches only once Dominion of Darkness has 100% obscured the viewport
    const sceneSwitched = t >= winDom.start + winDom.duration * 0.72;
    if (sceneSwitched) {
      hooks.onSceneSwitch?.();
    }

    // Subtle vibration in Whisper, controlled shockwave shake in Ascension
    let shakeAmp = 0;
    if (pWhisp > 0.3 && pWhisp < 1 && !this.config.reducedMotion) {
      shakeAmp = 0.65 * Math.sin(pWhisp * Math.PI);
    } else if (pAsc > 0.32 && pAsc < 0.85) {
      const k = 1 - clamp((pAsc - 0.32) / 0.53);
      shakeAmp = this.config.cameraShakeIntensity * k * k;
    }
    const shake = computeCameraShake(t, shakeAmp, this.config.seed, 36, this.config.reducedMotion);

    const zoomMax = this.config.reducedMotion ? 0.02 : 0.065;
    const zoom = !sceneSwitched
      ? 1 + zoomMax * (smoothstep(0, 1, pWhisp) * 0.4 + smoothstep(0, 1, pDom) * 0.6)
      : 1 + zoomMax * 0.75 * easeOutCubic(pMan);

    // Evaluate spectral souls & living tendrils for the current timestamp
    const harvestElapsed = t - winHarv.start;
    const evaluatedSouls =
      harvestElapsed >= -0.05 && t < winAsc.start + winAsc.duration * 0.38
        ? this.capture.evaluateSouls(
            this.souls,
            w,
            h,
            Math.max(0, harvestElapsed),
            this.config.soulSpeed,
          )
        : [];
    const corePower =
      (this.capture.accumulatedCoreEnergy(harvestElapsed) * 0.75 +
        pDom * 0.35 +
        clamp(pAsc / 0.34) * 0.4) *
      this.config.centralCoreIntensity;

    const ascensionCharge = pAsc > 0 && pAsc < 0.36 ? pAsc / 0.36 : 0;
    // Tendrils begin organic curling retraction right after Soul Ascension release!
    const retractProgress =
      pAsc > 0.62
        ? clamp(((pAsc - 0.62) / 0.38) * 0.25 + pMan * 0.85) * this.config.retractionSpeed
        : pMan > 0
          ? clamp(0.25 + pMan * 0.85) * this.config.retractionSpeed
          : 0;

    const evaluatedTendrils =
      pTend > 0
        ? this.tendrils.evaluateAll({
            emerge: pTend,
            harvestElapsed,
            dominion: pDom,
            ascensionCharge,
            retract: retractProgress,
            time: t,
            souls: evaluatedSouls,
            capture: this.capture,
          })
        : [];

    // -------------------------------------------------------------------------
    // LAYERS 1–5: Summon Scene -> Dark Atmo -> Necromancer Background -> Character & Iso Seal
    // -------------------------------------------------------------------------
    this.bgCtx.imageSmoothingEnabled = false;
    clearPixelSurface(this.backFxSurface);

    if (!sceneSwitched) {
      // Layer 1: Existing summoning scene
      this.bgCtx.fillStyle = this.config.palette.absShadow;
      this.bgCtx.fillRect(0, 0, w, h);
      if (L.summonScene && hooks.drawSummonScene) {
        hooks.drawSummonScene(this.bgCtx, w, h, t);
      }

      // Layer 2: Dark emerald atmosphere & vignette corruption
      if (L.darkAtmosphere) {
        const desat = 0.2 + 0.58 * easeInOutCubic(pWhisp) + 0.2 * pRit;
        const darken = 0.1 + 0.48 * easeInOutCubic(pWhisp) + 0.24 * pRit;
        const vig = 0.22 + 0.65 * pWhisp + 0.25 * pRit;
        const img = this.bgCtx.getImageData(0, 0, w, h);
        applyColdGradeAndVignette(
          img.data,
          w,
          h,
          desat,
          darken,
          vig,
          this.palette.atmoRgb,
        );
        this.bgCtx.putImageData(img, 0, 0);

        // Creeping bottom mist & early spectral whispers during Phase 1–2
        this.aura.renderMistAndMotes(
          this.backFxSurface,
          this.palette,
          t,
          smoothstep(0.05, 0.85, pWhisp) * 0.8,
          this.config.runeIntensity,
        );
        this.compositeSurfaceOver(this.backFxSurface, this.bgCtx);
      }
    } else {
      // Layer 3 & 5: Dark ancient ritual chamber + isometric ground ritual + small ground tendrils
      const revealTime = Math.max(0, rawTime - winAsc.start);
      if (L.necromancerAura) {
        this.aura.renderBackground(
          this.backFxSurface,
          this.palette,
          revealTime,
          this.config.ritualSize,
          this.config.runeIntensity,
        );
        composite(
          this.backFxSurface as unknown as FxFrame,
          this.compImage.data,
          this.palette.absShadow,
          1,
        );
        this.bgCtx.putImageData(this.compImage, 0, 0);
      } else {
        this.bgCtx.fillStyle = this.config.palette.absShadow;
        this.bgCtx.fillRect(0, 0, w, h);
      }

      // Layer 4: Real Necromancer sprite standing calmly at center of the isometric ritual
      if (L.character && hooks.drawCharacter) {
        const charCy = Math.round(h * 0.70);
        const charScale = Math.max(2, Math.round((Math.min(w, h) / 180) * 1.15));
        hooks.drawCharacter(this.bgCtx, cx, charCy, charScale, Math.max(0, rawTime - winMan.start));
      }
    }

    // -------------------------------------------------------------------------
    // LAYERS 6–13: Bg Tendrils -> Shadow Mask -> Ritual Seal -> Fg Tendrils -> Souls -> Energy -> Ascension -> Mist
    // -------------------------------------------------------------------------
    clearPixelSurface(this.overlaySurface);
    const sealR = Math.min(w, h) * 0.36 * this.config.ritualSize;

    // Layer 6: Background living shadow tendrils (behind the ritual seal)
    if (L.backgroundTendrils && evaluatedTendrils.length > 0 && retractProgress < 0.99) {
      this.tendrils.renderLayer(
        this.overlaySurface,
        this.palette,
        evaluatedTendrils,
        'back',
        t,
        this.config.runeIntensity,
      );
    }

    // Layer 7: Fullscreen Shadow Corruption Mask (Phases 3–6) OR Organic Retraction (Phase 7)
    if (L.shadowCorruption) {
      if (pAsc < 0.55 && pMan <= 0) {
        const level = this.computeCorruptionLevel(pTend, pHarv, pDom);
        const hands = pDom > 0.15 && pAsc < 0.35 ? Math.sin(clamp((pDom - 0.15) / 0.85) * Math.PI) * 0.82 : 0;
        this.corruption.render(
          this.overlaySurface,
          this.palette,
          level,
          this.config.shadowOpacity,
          hands,
          t,
        );
      } else if (retractProgress < 0.99) {
        renderShadowRetraction(
          this.overlaySurface,
          this.corruption,
          this.palette,
          retractProgress,
          1.0,
          this.config.shadowOpacity,
          this.config.runeIntensity,
        );
      }
    }

    // Layer 8: Front-facing Ancient Necromancy Seal (Phases 2–6, disperses on Soul Ascension)
    if (L.ritualSeal && pRit > 0 && pAsc < 0.65) {
      const sealFade = pAsc > 0.34 ? 1 - (pAsc - 0.34) / 0.31 : 1;
      renderNecromancySeal(this.overlaySurface, this.palette, {
        cx,
        cy,
        radius: sealR,
        construct: pRit,
        corePower,
        pulse: smoothstep(0.75, 1.0, pRit) * (pTend > 0.25 ? 0 : 1),
        opacity: clamp(sealFade),
        runeIntensity: this.config.runeIntensity,
        time: t,
        yScale: 1.0,
      });
    }

    // Layer 9: Foreground living shadow tendrils (crossing in front of the ritual seal!)
    if (L.foregroundTendrils && evaluatedTendrils.length > 0 && retractProgress < 0.99) {
      this.tendrils.renderLayer(
        this.overlaySurface,
        this.palette,
        evaluatedTendrils,
        'front',
        t,
        this.config.runeIntensity,
      );
    }

    // Layer 10: Spectral Souls & Capture effects (Phase 4)
    if (L.spectralSouls && evaluatedSouls.length > 0) {
      for (let i = 0; i < evaluatedSouls.length; i++) {
        renderSpectralSoul(
          this.overlaySurface,
          this.palette,
          evaluatedSouls[i],
          t,
          this.config.centralCoreIntensity,
        );
      }
    }

    // Layer 11: Soul Energy Transfers flowing strictly along tendril curves into the core
    if (L.energyTransfer && evaluatedTendrils.length > 0 && pAsc < 0.4) {
      renderSoulEnergyTransfers(
        this.overlaySurface,
        this.palette,
        evaluatedTendrils,
        this.capture,
        {
          cx,
          cy,
          harvestElapsed,
          ascensionCharge,
          transferSpeed: this.config.energyTransferSpeed,
          glowIntensity: this.config.centralCoreIntensity,
        },
      );
    }

    // Layer 12: Soul Ascension Shockwave (Phase 6)
    if (L.soulAscension && pAsc > 0) {
      this.ascension.render(
        this.overlaySurface,
        this.palette,
        pAsc,
        this.config.shockwaveSize,
        this.config.centralCoreIntensity,
        this.config.reducedMotion,
      );
    }

    // Layer 13: Foreground green shadow mist & ambient motes (Phase 7 + post-reveal idle)
    if (L.necromancerAura && sceneSwitched && pAsc > 0.45) {
      const idleClock = Math.max(0, rawTime - winAsc.start);
      this.aura.renderMistAndMotes(
        this.overlaySurface,
        this.palette,
        idleClock,
        0.72 * clamp(this.config.ambientParticleDensity, 0.2, 1.5),
        this.config.runeIntensity,
      );
    }

    // Composite overlaySurface onto bgCtx
    this.compositeSurfaceOver(this.overlaySurface, this.bgCtx);

    // Final nearest-neighbor presentation blit with camera zoom & shake
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.fillStyle = this.config.palette.absShadow;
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
    // No external DOM/GPU handles to leak
  }
}

// Register Necromancer in the shared exclusive transition registry
registerExclusiveTransition<NecromancerTransitionConfig>(
  'necromancer',
  (width, height, config) => new NecromancerTransition(width, height, config),
);
