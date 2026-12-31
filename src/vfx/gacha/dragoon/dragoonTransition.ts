// "Wrath of the Dragon" — Dragoon Exclusive Fullscreen Gacha Transition.
// Orchestrates all 7 phases (6.00s) and 16 ordered layers using the shared transition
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
import { CombustionMask } from './combustionMask';
import { renderDraconicFireTrail } from './draconicFireTrail';
import { renderDragonEnergyConvergence } from './dragonEnergyConvergence';
import { renderDragonEyes } from './dragonEyes';
import { renderDragonRoarFlame } from './dragonRoar';
import { DragoonAuraSystem } from './dragoonAura';
import {
  buildDragoonPhaseDefinitions,
  compileDragoonPalette,
  mergeDragoonConfig,
  type CompiledDragoonPalette,
  type DragoonPhaseId,
  type DragoonTransitionConfig,
} from './dragoonConfig';
import { GroundImpactSimulator } from './groundImpact';
import { renderSpearDescent } from './spearDescent';
import { evalDragonFlightPoint, renderSpectralDragon } from './spectralDragon';
import { renderSpectralSpear } from './spectralSpear';

export interface DragoonInspectState {
  readonly sample: TimelineSample<DragoonPhaseId>;
  readonly sceneSwitched: boolean;
  readonly combustionCoverage: number;
  readonly impactX: number;
  readonly impactY: number;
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

export class DragoonTransition implements GachaTransitionInstance {
  readonly id = 'dragoon';
  private config: DragoonTransitionConfig;
  private palette: CompiledDragoonPalette;
  private timeline: TransitionTimeline<DragoonPhaseId>;

  private width: number;
  private height: number;
  private impactX = 320;
  private impactY = 260;

  private impact!: GroundImpactSimulator;
  private combustion!: CombustionMask;
  private aura!: DragoonAuraSystem;

  // Reusable pixel buffers & offscreen canvases
  private bgCanvas!: HTMLCanvasElement;
  private bgCtx!: CanvasRenderingContext2D;
  private compCanvas!: HTMLCanvasElement;
  private compCtx!: CanvasRenderingContext2D;
  private compImage!: ImageData;

  private backFxSurface!: PixelSurface;
  private overlaySurface!: PixelSurface;

  constructor(width: number, height: number, overrides?: Partial<DragoonTransitionConfig>) {
    this.width = Math.max(64, Math.round(width));
    this.height = Math.max(64, Math.round(height));
    this.config = mergeDragoonConfig(overrides);
    this.palette = compileDragoonPalette(this.config.palette);
    this.timeline = new TransitionTimeline(
      buildDragoonPhaseDefinitions(this.config.phaseDurations),
      this.config.totalDuration,
    );
    this.allocateBuffers();
    this.rebuildProceduralFields();
  }

  get duration(): number {
    return this.timeline.duration;
  }

  getTimeline(): TransitionTimeline<DragoonPhaseId> {
    return this.timeline;
  }

  getConfig(): Readonly<DragoonTransitionConfig> {
    return this.config;
  }

  getImpactCoords(): { x: number; y: number } {
    return { x: this.impactX, y: this.impactY };
  }

  getCombustionMask(): CombustionMask {
    return this.combustion;
  }

  updateConfig(overrides: Partial<DragoonTransitionConfig>): void {
    const prev = this.config;
    this.config = mergeDragoonConfig({ ...prev, ...overrides });
    this.palette = compileDragoonPalette(this.config.palette);
    this.timeline = new TransitionTimeline(
      buildDragoonPhaseDefinitions(this.config.phaseDurations),
      this.config.totalDuration,
    );

    const needsRebuild =
      prev.seed !== this.config.seed ||
      prev.fractureDensity !== this.config.fractureDensity ||
      prev.emberDensity !== this.config.emberDensity ||
      prev.quality !== this.config.quality;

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

  inspectAt(time: number): DragoonInspectState {
    const sample = this.timeline.sample(time);
    const t = sample.time;
    const pCat = this.timeline.progressOf('cataclysm', t);
    const winCat = this.timeline.getPhase('cataclysm');
    const expandProg = clamp(((pCat - 0.36) / 0.56) * this.config.combustionSpeed);
    const expandLevel = easeInOutCubic(expandProg) * 1.18;

    return {
      sample,
      sceneSwitched: t >= winCat.start + winCat.duration * 0.88,
      combustionCoverage: this.combustion.coverageAt(expandLevel),
      impactX: this.impactX,
      impactY: this.impactY,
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
  }

  private rebuildProceduralFields(): void {
    this.impactX = Math.round(this.width * 0.5);
    this.impactY = Math.round(this.height * 0.72);
    this.impact = new GroundImpactSimulator(
      this.width,
      this.height,
      this.impactX,
      this.impactY,
      this.config.seed,
      this.config.fractureDensity,
      this.config.quality,
    );
    this.combustion = new CombustionMask(
      this.width,
      this.height,
      this.impactX,
      this.impactY,
      this.config.seed,
    );
    this.aura = new DragoonAuraSystem(
      this.width,
      this.height,
      this.config.seed,
      this.config.emberDensity,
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
    const cx = this.impactX;
    const L = this.config.layers;

    const pSleep = this.timeline.progressOf('sleeping-dragon', t);
    const pEyes = this.timeline.progressOf('ancient-eyes', t);
    const pDrag = this.timeline.progressOf('dragon-manifest', t);
    const pConv = this.timeline.progressOf('convergence', t);
    const pDesc = this.timeline.progressOf('descent', t);
    const pCat = this.timeline.progressOf('cataclysm', t);
    const pMan = this.timeline.progressOf('manifestation', t);

    const winCat = this.timeline.getPhase('cataclysm');
    const winMan = this.timeline.getPhase('manifestation');

    // Switch underlying scene only while the Fullscreen Combustion Mask covers 100% of viewport
    const sceneSwitched = t >= winCat.start + winCat.duration * 0.88;
    if (sceneSwitched) {
      hooks.onSceneSwitch?.();
    }

    // Camera rumble, downward impact slam shake, and subtle descent zoom
    const camMul = this.config.reducedMotion ? 0.2 : clamp(this.config.cameraMovement, 0, 1.8);
    let shakeAmp = 0;
    let slamOffsetY = 0;
    if (pSleep > 0.2 && pSleep < 1) {
      shakeAmp = 0.8 * Math.sin(pSleep * Math.PI) * camMul;
    } else if (pCat > 0 && pCat < 0.48) {
      const k = 1 - pCat / 0.48;
      shakeAmp = 8.5 * k * k * this.config.impactStrength * camMul;
      // Distinct downward physical slam recoil
      slamOffsetY = Math.round(Math.sin(clamp(pCat / 0.14) * Math.PI) * 9 * camMul);
    }
    const shake = computeCameraShake(t, shakeAmp, this.config.seed, 38, this.config.reducedMotion);
    const zoom =
      t < winCat.start
        ? 1 + 0.055 * camMul * (smoothstep(0, 1, pSleep) * 0.35 + smoothstep(0.3, 1, pDesc) * 0.65)
        : 1 + 0.05 * camMul * easeOutCubic(pMan);

    // -------------------------------------------------------------------------
    // LAYERS 1–5: Summon Scene -> Volcanic Grade -> Dragoon Arena -> Dragoon Sprite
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

      // Layer 2: Oppressive dark volcanic bronze/orange atmosphere & vignette
      if (L.volcanicAtmo) {
        const desat = 0.12 + 0.38 * easeInOutCubic(pSleep) + 0.35 * pEyes;
        const darken = 0.15 + 0.55 * easeInOutCubic(pSleep) + 0.30 * pEyes;
        const vig = 0.25 + 0.65 * pSleep + 0.35 * pEyes;
        const img = this.bgCtx.getImageData(0, 0, w, h);
        applyColdGradeAndVignette(img.data, w, h, desat, darken, vig, [41, 16, 11]);
        this.bgCtx.putImageData(img, 0, 0);

        // Once Eyes open fully, dark volcanic sky obscures the altar cleanly
        if (pEyes > 0.3) {
          this.bgCtx.save();
          this.bgCtx.globalAlpha = smoothstep(0.3, 0.9, pEyes) * 0.88;
          this.bgCtx.fillStyle = this.config.palette.darkness;
          this.bgCtx.fillRect(0, 0, w, h);
          this.bgCtx.restore();
        }
      }
    } else {
      // Layer 3 & 4: Dark volcanic arena, glowing ground fractures & spectral dragon wings
      const revealTime = Math.max(0, rawTime - winMan.start);
      if (L.dragoonAura) {
        this.aura.renderBackground(this.backFxSurface, this.palette, this.impact, revealTime);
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

      // Layer 5: Real Dragoon character sprite standing on the fractured volcanic impact site
      if (L.character && hooks.drawCharacter) {
        const charScale = Math.max(2, Math.round((Math.min(w, h) / 200) * 1.15));
        hooks.drawCharacter(this.bgCtx, cx, this.impactY, charScale, Math.max(0, rawTime - winMan.start));
      }
    }

    // -------------------------------------------------------------------------
    // LAYERS 6–15: Smoke -> Eyes -> Dragon -> Fire Trail -> Convergence -> Spear -> Descent -> Impact -> Roar -> Combustion -> Embers
    // -------------------------------------------------------------------------
    clearPixelSurface(this.overlaySurface);

    // Layer 6: Atmospheric volcanic smoke & rising embers (Phases 1–5)
    if (L.volcanicAtmo && !sceneSwitched) {
      this.aura.renderEmbersAndSmoke(
        this.overlaySurface,
        this.palette,
        t,
        smoothstep(0.05, 0.85, pSleep) * 0.85,
        smoothstep(0.05, 0.75, pSleep) * this.config.smokeIntensity,
      );
    }

    // Layer 7: Eyes of the Ancient (Phase 2)
    if (L.dragonEyes && pEyes > 0 && pDrag <= 0.12) {
      renderDragonEyes(this.overlaySurface, this.palette, {
        progress: pEyes,
        eyeSize: this.config.eyeSize,
        awakenSpeed: this.config.eyeAwakenSpeed,
        time: t,
        seed: this.config.seed,
      });
    }

    // Layer 8 & 9: Spectral Dragon soaring diagonally + curved Draconic Fire Trail (Phase 3 & early Phase 4)
    const dragonActive = pDrag > 0 && pConv < 0.72;
    let dragonPos = evalDragonFlightPoint(w, h, 0.86);
    if (dragonActive) {
      const flightU =
        pConv <= 0
          ? clamp(pDrag * this.config.dragonFlightSpeed, 0, 1.0) * 0.92
          : 0.92 + pConv * 0.08;
      const dissolve = pConv > 0 ? clamp((pConv / 0.65) * this.config.transformSpeed) : 0;

      if (L.fireTrail) {
        renderDraconicFireTrail(this.overlaySurface, this.palette, {
          headU: flightU,
          trailSpan: 0.56,
          thickness: this.config.fireTrailThickness,
          opacity: 1 - dissolve,
          time: t,
          seed: this.config.seed,
        });
      }

      if (L.spectralDragon) {
        dragonPos = renderSpectralDragon(this.overlaySurface, this.palette, {
          flightU,
          scale: this.config.dragonScale,
          wingFlapSpeed: this.config.wingFlapSpeed,
          tailIntensity: this.config.tailIntensity,
          dissolve,
          time: t,
          seed: this.config.seed,
        });
      }
    }

    // Layer 10 & 11: Dragon-to-Energy Convergence -> Oversized Spectral Spear (Phase 4)
    const spearHoverY = h * (0.34 - 0.14 * clamp(this.config.spearStartHeight - 1, -0.5, 0.6));
    if (pConv > 0 && pDesc <= 0) {
      if (L.convergence) {
        renderDragonEnergyConvergence(this.overlaySurface, this.palette, {
          sourceX: dragonPos.x,
          sourceY: dragonPos.y,
          targetX: cx,
          targetY: spearHoverY,
          progress: pConv,
          intensity: this.config.convergenceIntensity,
          time: t,
          seed: this.config.seed,
        });
      }
      if (L.spectralSpear && pConv > 0.22) {
        renderSpectralSpear(this.overlaySurface, this.palette, {
          cx,
          tipY: spearHoverY,
          scale: this.config.spearScale,
          construct: clamp((pConv - 0.22) / 0.78),
          charge: clamp((pConv - 0.5) / 0.5) * 0.5,
          time: t,
          opacity: 1,
        });
      }
    }

    // Layer 11 & 12: Heaven-Piercing Accelerated Spear Descent (Phase 5)
    if (L.spectralSpear && pDesc > 0 && pCat <= 0) {
      renderSpearDescent(this.overlaySurface, this.palette, {
        cx,
        impactY: this.impactY,
        progress: pDesc,
        spearScale: this.config.spearScale,
        startHeightScale: this.config.spearStartHeight,
        accelPower: this.config.spearDescentAccel,
        time: t,
        seed: this.config.seed,
      });
    }

    // Layer 13: Dragonfall Ground Impact + Spectral Dragon-Head Roar Flame (Phase 6)
    if (pCat > 0 && !sceneSwitched) {
      // Briefly show embedded spear dissipating into golden light on impact
      if (L.spectralSpear && pCat < 0.24) {
        renderSpectralSpear(this.overlaySurface, this.palette, {
          cx,
          tipY: this.impactY,
          scale: this.config.spearScale,
          construct: 1,
          charge: 1,
          time: t,
          opacity: 1 - pCat / 0.24,
        });
      }
      if (L.groundImpact) {
        this.impact.render(
          this.overlaySurface,
          this.palette,
          pCat,
          this.config.shockwaveRadius,
          this.config.impactStrength,
          this.config.reducedMotion,
        );
      }
      if (L.dragonRoar && pCat > 0.06) {
        const roarProg = clamp(((pCat - 0.06) / 0.62) / clamp(this.config.roarDuration, 0.5, 1.8));
        renderDragonRoarFlame(this.overlaySurface, this.palette, {
          impactX: cx,
          impactY: this.impactY,
          progress: roarProg,
          seed: this.config.seed,
        });
      }
    }

    // Layer 14: Fullscreen Combustion Mask (expands to 100% in Phase 6, burns away organically in Phase 7)
    if (L.combustionMask && (pCat > 0.36 || pMan > 0)) {
      const expandProg =
        pMan > 0 ? 1 : clamp(((pCat - 0.36) / 0.52) * this.config.combustionSpeed);
      const revealProg =
        pMan > 0 ? clamp(pMan * 1.15 * this.config.flameRevealSpeed) : 0;
      this.combustion.render(this.overlaySurface, this.palette, expandProg, revealProg, t);
    }

    // Layer 15: Post-reveal floating embers & gentle volcanic smoke (Phase 7 + idle)
    if (L.dragoonAura && sceneSwitched) {
      const idleClock = Math.max(0, rawTime - winMan.start);
      this.aura.renderEmbersAndSmoke(
        this.overlaySurface,
        this.palette,
        idleClock,
        0.85,
        this.config.smokeIntensity * 0.65,
      );
    }

    // Composite overlaySurface onto bgCtx
    this.compositeSurfaceOver(this.overlaySurface, this.bgCtx);

    // Optional developer debug visualization (flight curve, impact point, shockwave ellipse)
    if (this.config.debugOverlay) {
      this.drawDebugOverlay(this.bgCtx);
    }

    // Final nearest-neighbor presentation blit with camera zoom, slam recoil & shake
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.fillStyle = this.config.palette.darkness;
    targetCtx.fillRect(0, 0, w, h);

    if (zoom !== 1 || shake.x !== 0 || shake.y !== 0 || slamOffsetY !== 0) {
      const dw = Math.round(w * zoom);
      const dh = Math.round(h * zoom);
      const dx = Math.round((w - dw) * 0.5 + shake.x);
      const dy = Math.round((h - dh) * 0.5 + shake.y + slamOffsetY);
      targetCtx.drawImage(this.bgCanvas, 0, 0, w, h, dx, dy, dw, dh);
    } else {
      targetCtx.drawImage(this.bgCanvas, 0, 0);
    }
    targetCtx.restore();
  }

  private drawDebugOverlay(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    // Dragon flight curve
    ctx.strokeStyle = '#ffaa33';
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const pt = evalDragonFlightPoint(this.width, this.height, i / 24);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Spear impact crosshair & ground shockwave ellipse
    ctx.strokeStyle = '#fff5da';
    ctx.beginPath();
    ctx.moveTo(this.impactX - 14, this.impactY);
    ctx.lineTo(this.impactX + 14, this.impactY);
    ctx.moveTo(this.impactX, this.impactY - 14);
    ctx.lineTo(this.impactX, this.impactY + 14);
    ctx.stroke();

    const maxRx = Math.min(this.width, this.height) * 0.78 * this.config.shockwaveRadius;
    ctx.strokeStyle = 'rgba(255, 91, 0, 0.7)';
    ctx.beginPath();
    ctx.ellipse(this.impactX, this.impactY, maxRx, maxRx * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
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
    // No external DOM/GPU handles to leak
  }
}

// Register Dragoon in the shared exclusive transition registry
registerExclusiveTransition<DragoonTransitionConfig>(
  'dragoon',
  (width, height, config) => new DragoonTransition(width, height, config),
);
