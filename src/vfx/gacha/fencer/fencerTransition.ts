// Fencer Exclusive Gacha Transition ("Piercing Elegance", 4.50s one-shot cinematic).
// Orchestrates all 7 phases & 17 ordered rendering layers using PixelFX's dual-buffer
// (color + additive light) architecture and registers 'fencer' in the shared registry.

import { composite, type FxFrame } from '../../../vendor/pixelfx/core/index.js';
import { clamp, easeInOutCubic, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  clearPixelSurface,
  createPixelSurface,
  drawLine,
  putPixel,
} from '../shared/screenEffects';
import {
  GachaTransitionInstance,
  TransitionBackdropHooks,
  registerExclusiveTransition,
} from '../shared/transitionRenderer';
import {
  FencerConfig,
  FencerPaletteU32,
  createFencerConfig,
  packFencerPalette,
  resolveFencerPhase,
} from './fencerConfig';
import { renderDuelistSeal } from './duelistSeal';
import { renderRapierManifestation } from './rapierManifestation';
import { FencerSilhouetteMaskSet, renderPrecisionLunges } from './precisionLunge';
import { getPrecisionThrustSpecs, renderPrecisionThrusts } from './thrustRenderer';
import { PuncturePoint, getPuncturePoints, renderPersistentPunctures } from './punctureSystem';
import { computeCrestCentroid, renderGeometricConnections } from './geometricConnections';
import { renderFinalRiposte } from './finalRiposte';
import { FanRevealModel, buildFanRevealModel } from './fanReveal';
import { renderFanSectionsCanvas } from './sectionAnimation';
import { renderFencerBackdrop, renderFencerForegroundAura } from './fencerAura';

export class FencerTransition implements GachaTransitionInstance {
  readonly id = 'fencer';
  private w: number;
  private h: number;
  private cfg: FencerConfig;
  private pal: FencerPaletteU32;
  private silhouetteMasks: FencerSilhouetteMaskSet = {};
  private punctures: PuncturePoint[];
  private fanModel: FanRevealModel;

  private backSurface: PixelSurface;
  private vfxSurface: PixelSurface;
  private backCanvas: HTMLCanvasElement | null = null;
  private backCtx: CanvasRenderingContext2D | null = null;
  private vfxCanvas: HTMLCanvasElement | null = null;
  private vfxCtx: CanvasRenderingContext2D | null = null;
  /** Captured dark-navy dueling foreground sliced into the 12-section folding fan. */
  private fgCanvas: HTMLCanvasElement | null = null;
  private fgCtx: CanvasRenderingContext2D | null = null;
  private backImageData: ImageData | null = null;
  private vfxImageData: ImageData | null = null;

  public lastFanCoverage = 0;
  public lastPhaseLabel = '';
  public lastSceneSwitched = false;

  constructor(width = 640, height = 360, overrides?: Partial<FencerConfig>) {
    this.w = Math.max(160, width | 0);
    this.h = Math.max(120, height | 0);
    this.cfg = createFencerConfig(overrides);
    this.pal = packFencerPalette(this.cfg.palette);
    this.punctures = getPuncturePoints(this.w, this.h, this.cfg);
    const centroid = computeCrestCentroid(this.punctures);
    this.fanModel = buildFanRevealModel(this.w, this.h, centroid.x, centroid.y, this.cfg);

    this.backSurface = createPixelSurface(this.w, this.h);
    this.vfxSurface = createPixelSurface(this.w, this.h);
  }

  get duration(): number {
    return this.cfg.duration;
  }

  getConfig(): FencerConfig {
    return this.cfg;
  }

  setSilhouetteMasks(masks: FencerSilhouetteMaskSet): void {
    this.silhouetteMasks = { ...this.silhouetteMasks, ...masks };
  }

  updateConfig(overrides: Partial<FencerConfig>): void {
    const prevFanCount = this.cfg.fanSectionCount;
    const prevLungeSpd = this.cfg.lungeSpeed;

    this.cfg = createFencerConfig({
      ...this.cfg,
      ...overrides,
      palette: { ...this.cfg.palette, ...(overrides.palette ?? {}) },
      layers: { ...this.cfg.layers, ...(overrides.layers ?? {}) },
    });
    this.pal = packFencerPalette(this.cfg.palette);

    if (this.cfg.fanSectionCount !== prevFanCount || this.cfg.lungeSpeed !== prevLungeSpd) {
      this.punctures = getPuncturePoints(this.w, this.h, this.cfg);
      const centroid = computeCrestCentroid(this.punctures);
      this.fanModel = buildFanRevealModel(this.w, this.h, centroid.x, centroid.y, this.cfg);
    }
  }

  resize(width: number, height: number): void {
    const nw = Math.max(160, width | 0);
    const nh = Math.max(120, height | 0);
    if (nw === this.w && nh === this.h) return;
    this.w = nw;
    this.h = nh;
    this.punctures = getPuncturePoints(nw, nh, this.cfg);
    const centroid = computeCrestCentroid(this.punctures);
    this.fanModel = buildFanRevealModel(nw, nh, centroid.x, centroid.y, this.cfg);
    this.backSurface = createPixelSurface(nw, nh);
    this.vfxSurface = createPixelSurface(nw, nh);
    this.resetCanvases();
  }

  private resetCanvases(): void {
    this.backCanvas = null;
    this.backCtx = null;
    this.vfxCanvas = null;
    this.vfxCtx = null;
    this.fgCanvas = null;
    this.fgCtx = null;
    this.backImageData = null;
    this.vfxImageData = null;
  }

  private ensureCanvases(): boolean {
    if (typeof document === 'undefined') return false;
    if (!this.backCanvas) {
      this.backCanvas = document.createElement('canvas');
      this.backCanvas.width = this.w;
      this.backCanvas.height = this.h;
      this.backCtx = this.backCanvas.getContext('2d');
      if (this.backCtx) {
        this.backCtx.imageSmoothingEnabled = false;
        this.backImageData = this.backCtx.createImageData(this.w, this.h);
      }
    }
    if (!this.vfxCanvas) {
      this.vfxCanvas = document.createElement('canvas');
      this.vfxCanvas.width = this.w;
      this.vfxCanvas.height = this.h;
      this.vfxCtx = this.vfxCanvas.getContext('2d');
      if (this.vfxCtx) {
        this.vfxCtx.imageSmoothingEnabled = false;
        this.vfxImageData = this.vfxCtx.createImageData(this.w, this.h);
      }
    }
    if (!this.fgCanvas) {
      this.fgCanvas = document.createElement('canvas');
      this.fgCanvas.width = this.w;
      this.fgCanvas.height = this.h;
      this.fgCtx = this.fgCanvas.getContext('2d');
      if (this.fgCtx) this.fgCtx.imageSmoothingEnabled = false;
    }
    return Boolean(this.backCtx && this.vfxCtx && this.fgCtx);
  }

  private flushSurface(
    surface: PixelSurface,
    ctx: CanvasRenderingContext2D,
    imgData: ImageData,
  ): void {
    composite(surface as unknown as FxFrame, imgData.data, null, 1);
    ctx.putImageData(imgData, 0, 0);
  }

  /** Subtle floating silver motes & narrow metallic reflection in Phase 1–3. */
  private renderStageAtmosphere(surface: PixelSurface, time: number, p1T: number): void {
    const { w, h } = surface;
    const count = this.cfg.quality === 'low' ? 12 : 22;
    for (let i = 0; i < count; i++) {
      const px = (randHash(this.cfg.seed + 401 + i * 23) * w + Math.sin(time + i) * 5 + w) % w;
      const py = (randHash(this.cfg.seed + 401 + i * 41) * h - time * 7 + h * 4) % h;
      const col = i % 3 === 0 ? this.pal.gold : this.pal.silver;
      putPixel(surface, px, py, col, 0.55);
      if (i % 3 === 0) addLight(surface, px, py, this.pal.blade, 0.25);
    }

    // Subtle soft vertical silver sheen sweep during Phase 1 (replaces steep dotted line)
    if (p1T > 0.14 && p1T < 0.88) {
      const u = (p1T - 0.14) / 0.74;
      const sx = -w * 0.05 + u * w * 1.1;
      const a = Math.sin(u * Math.PI) * 0.32;
      drawLine(surface, sx - 16, h * 0.15, sx + 16, h * 0.85, this.pal.steel, 1, a);
    }
  }

  /** Developer debug overlay (thrust trajectories, punctures, triangle, fan sections & pivots). */
  private renderDebugOverlay(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.lineWidth = 1;

    // Thrust paths
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = '#c9d4df';
    for (const s of getPrecisionThrustSpecs()) {
      ctx.beginPath();
      ctx.moveTo(s.startNx * this.w, s.startNy * this.h);
      ctx.lineTo(s.endNx * this.w, s.endNy * this.h);
      ctx.stroke();
    }

    // Fan section boundaries & pivot markers
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(214, 183, 122, 0.55)';
    for (const sec of this.fanModel.sections) {
      ctx.beginPath();
      ctx.moveTo(sec.points[0].x, sec.points[0].y);
      ctx.lineTo(sec.points[1].x, sec.points[1].y);
      ctx.lineTo(sec.points[2].x, sec.points[2].y);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = '#fff0d4';
      ctx.fillRect(sec.pivotX - 2, sec.pivotY - 2, 4, 4);
    }

    ctx.restore();
  }

  renderAt(
    targetCtx: CanvasRenderingContext2D,
    rawTime: number,
    hooks?: TransitionBackdropHooks,
  ): void {
    const time = Math.max(0, rawTime);
    const { phases, layers } = this.cfg;
    const p1 = phases[0];
    const p2 = phases[1];
    const p3 = phases[2];
    const p4 = phases[3];
    const p5 = phases[4];
    const p6 = phases[5];
    const p7 = phases[6];

    const phaseInfo = resolveFencerPhase(phases, time);
    this.lastPhaseLabel = `${phaseInfo.phase.label} (${Math.round(phaseInfo.localT * 100)}%)`;

    const p1T = clamp((time - p1.start) / Math.max(0.01, p1.end - p1.start));
    const p2T = clamp((time - p2.start) / Math.max(0.01, p2.end - p2.start));

    // Scene switch occurs at exact start of Phase 6 while all 12 fan sections are 100% sealed!
    const switchTime = p6.start - 0.02;
    const isRevealed = time >= switchTime;
    this.lastSceneSwitched = isRevealed;
    if (isRevealed) {
      hooks?.onSceneSwitch?.();
    }

    const fanDur = Math.max(0.15, p6.end - p6.start);
    const fanOpenT = time <= p6.start
      ? 0
      : clamp(((time - p6.start) / fanDur) * this.cfg.fanOpenSpeed);
    const revealAlpha = isRevealed
      ? easeOutCubic(clamp((time - p6.start) / Math.max(0.15, p7.end - p6.start)))
      : 0;

    // Estimated fan coverage (1.0 when sealed right at switchTime, 0.0 once open)
    if (time >= switchTime && time <= p6.end) {
      this.lastFanCoverage = clamp(1 - fanOpenT);
    } else {
      this.lastFanCoverage = 0;
    }

    // 1. Render Fencer Manifestation Salon Backdrop (Layers 3 & 5)
    clearPixelSurface(this.backSurface);
    if (isRevealed && layers.fencerAura) {
      renderFencerBackdrop(this.backSurface, time, Math.max(0.75, revealAlpha), this.cfg, this.pal);
    }

    // 2. Render main VFX pixel surface (Layers 7–16)
    clearPixelSurface(this.vfxSurface);

    if (layers.atmosphere && time < p6.start) {
      this.renderStageAtmosphere(this.vfxSurface, time, p1T);
    }

    // Layer 7a: Ornamental Duelist Seal (Phase 1 -> softly persists behind rapier & fades in Phase 4)
    if (layers.duelistSeal && time < p4.end) {
      const sealFade = time <= p3.end ? 1 : clamp(1 - (time - p3.end) / 0.6);
      renderDuelistSeal(this.vfxSurface, this.w * 0.5, this.h * 0.5, time, p1T, this.cfg, this.pal, {
        opacity: sealFade * 0.72,
      });
    }

    // Layer 7b: Spectral Rapier Salute (Phase 2 -> fades gracefully into Phase 3)
    if (layers.rapier && time >= p2.start && time < p3.start + 0.35) {
      const fadeOut = time <= p2.end ? 1 : clamp(1 - (time - p2.end) / 0.35);
      renderRapierManifestation(this.vfxSurface, p2T, fadeOut, this.cfg, this.pal);
    }

    // Layers 8–9: Real Fencer Sprite Silhouettes (Phase 3 feint + Phase 4 lunges)
    if (layers.silhouettes && time >= p3.start && time < p5.start + 0.1) {
      renderPrecisionLunges(
        this.vfxSurface,
        time,
        p3.start,
        p3.end,
        this.cfg,
        this.pal,
        this.silhouetteMasks,
      );
    }

    // Layer 10: Three Precision Rapier Thrusts (Phase 4)
    if (layers.thrusts && time >= p4.start - 0.02 && time < p5.start + 0.25) {
      renderPrecisionThrusts(this.vfxSurface, time, this.cfg, this.pal);
    }

    // Layer 13: Final Riposte Lunge & Compact Ripple (Phase 5)
    let riposteGlow = 0;
    if (layers.riposte && time >= p5.start && time < p6.start + 0.18) {
      const rip = renderFinalRiposte(
        this.vfxSurface,
        time,
        p5.start,
        p5.end,
        this.fanModel.centerX,
        this.fanModel.centerY,
        this.cfg,
        this.pal,
        this.silhouetteMasks,
      );
      riposteGlow = rip.resonanceGlow;
    }

    // Layer 12: Geometric Triangle Connections (Phase 5)
    if (layers.connections && time >= p5.start && time < p6.start + 0.16) {
      const connFade = time <= p6.start ? 1 : clamp(1 - (time - p6.start) / 0.16);
      renderGeometricConnections(
        this.vfxSurface,
        this.punctures,
        time,
        p5.start,
        riposteGlow,
        connFade,
        this.cfg,
        this.pal,
      );
    }

    // Layer 11: Persistent Triangular Punctures (Phases 4–5)
    if (layers.punctures && time >= p4.start && time < p6.start + 0.16) {
      const pFade = time <= p6.start ? 1 : clamp(1 - (time - p6.start) / 0.16);
      renderPersistentPunctures(
        this.vfxSurface,
        this.punctures,
        time,
        riposteGlow,
        pFade,
        this.cfg,
        this.pal,
      );
    }

    // Layer 16: Post-reveal Fencer Ambient Dust & Rapier Glint (Phase 6–7 & idle)
    if (isRevealed && layers.fencerAura) {
      renderFencerForegroundAura(this.vfxSurface, time, revealAlpha, this.cfg, this.pal);
    }

    // Composite to targetCtx (safe no-op in headless Node unit tests)
    if (!targetCtx || !this.ensureCanvases()) return;

    const camMul = this.cfg.reducedMotion ? 0.15 : this.cfg.cameraMove;
    const zoom =
      time < p5.end
        ? 1 + 0.035 * easeInOutCubic(clamp(time / p5.end)) * camMul
        : 1 + 0.035 * (1 - easeOutCubic(clamp((time - p5.end) / 1.1))) * camMul;

    const { w, h } = this;
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.fillStyle = this.cfg.palette.dark;
    targetCtx.fillRect(0, 0, w, h);

    targetCtx.translate(w * 0.5, h * 0.5);
    targetCtx.scale(zoom, zoom);
    targetCtx.translate(-w * 0.5, -h * 0.5);

    if (!isRevealed) {
      // Layers 1–2: Existing Summon Scene + Refined Dark Navy Dueling Vignette
      if (layers.summonScene && hooks?.drawSummonScene) {
        hooks.drawSummonScene(targetCtx, w, h, time);
      }
      if (layers.atmosphere) {
        const darkA = time < p1.end ? 0.25 + p1T * 0.45 : 0.84;
        targetCtx.fillStyle = `rgba(17, 24, 39, ${darkA.toFixed(3)})`;
        targetCtx.fillRect(0, 0, w, h);

        const vig = targetCtx.createRadialGradient(
          w * 0.5,
          h * 0.5,
          Math.min(w, h) * 0.18,
          w * 0.5,
          h * 0.5,
          Math.hypot(w, h) * 0.58,
        );
        vig.addColorStop(0, 'rgba(36, 48, 65, 0.08)');
        vig.addColorStop(1, 'rgba(17, 24, 39, 0.90)');
        targetCtx.fillStyle = vig;
        targetCtx.fillRect(0, 0, w, h);
      }

      // Prepare crisp dark-navy ornamental foreground canvas for the Phase 6 folding fan
      if (this.fgCtx && time >= p5.start) {
        this.fgCtx.clearRect(0, 0, w, h);
        this.fgCtx.fillStyle = this.cfg.palette.dark;
        this.fgCtx.fillRect(0, 0, w, h);
        if (layers.summonScene && hooks?.drawSummonScene) {
          this.fgCtx.save();
          this.fgCtx.globalAlpha = 0.16;
          hooks.drawSummonScene(this.fgCtx, w, h, time);
          this.fgCtx.restore();
        }
        // Subtle ornamental navy silk-and-silver sheen on the fan blades
        const grad = this.fgCtx.createRadialGradient(
          this.fanModel.centerX,
          this.fanModel.centerY,
          8,
          this.fanModel.centerX,
          this.fanModel.centerY,
          Math.hypot(w, h) * 0.55,
        );
        grad.addColorStop(0, 'rgba(53, 66, 84, 0.88)');
        grad.addColorStop(0.55, 'rgba(36, 48, 65, 0.95)');
        grad.addColorStop(1, 'rgba(17, 24, 39, 0.98)');
        this.fgCtx.fillStyle = grad;
        this.fgCtx.fillRect(0, 0, w, h);
      }
    } else {
      // Layers 3 & 5: Grand Dueling Salon Backdrop & Floor Motif
      if (this.backCtx && this.backImageData && this.backCanvas) {
        this.flushSurface(this.backSurface, this.backCtx, this.backImageData);
        targetCtx.drawImage(this.backCanvas, 0, 0);
      }

      // Layer 4: Actual Lanternhood Fencer Sprite
      if (layers.fencerSprite && hooks?.drawCharacter) {
        const spriteScale = (Math.min(w, h) / 360) * 2.35;
        hooks.drawCharacter(targetCtx, w * 0.5, h * 0.69, spriteScale, time);
      }
    }

    // Layer 14–15: Ornamental Fan-Shaped Foreground Sections (cover Fencer until unfolded!)
    if (layers.fanReveal && this.fgCanvas && isRevealed && fanOpenT < 0.995) {
      // Ensure fgCanvas has valid dark-navy texture even when scrubbing directly into Phase 6
      if (this.fgCtx) {
        this.fgCtx.fillStyle = this.cfg.palette.navy;
        this.fgCtx.fillRect(0, 0, w, h);
        const grad = this.fgCtx.createRadialGradient(
          this.fanModel.centerX,
          this.fanModel.centerY,
          8,
          this.fanModel.centerX,
          this.fanModel.centerY,
          Math.hypot(w, h) * 0.55,
        );
        grad.addColorStop(0, '#354254');
        grad.addColorStop(0.55, '#243041');
        grad.addColorStop(1, '#111827');
        this.fgCtx.fillStyle = grad;
        this.fgCtx.fillRect(0, 0, w, h);
      }
      const fanState = renderFanSectionsCanvas(targetCtx, this.fgCanvas, this.fanModel, fanOpenT, this.cfg);
      this.lastFanCoverage = fanState.coverage;
    }

    // Composite PixelFX dual-buffer VFX layer (seal, rapier, silhouettes, thrusts, punctures, riposte, ambient)
    if (this.vfxCtx && this.vfxImageData && this.vfxCanvas) {
      this.flushSurface(this.vfxSurface, this.vfxCtx, this.vfxImageData);
      targetCtx.drawImage(this.vfxCanvas, 0, 0);
    }

    if (this.cfg.debugOverlay) {
      this.renderDebugOverlay(targetCtx);
    }

    targetCtx.restore();
  }

  dispose(): void {
    this.resetCanvases();
  }
}

export function createFencerTransition(
  width: number,
  height: number,
  config?: Partial<FencerConfig>,
): FencerTransition {
  return new FencerTransition(width, height, config);
}

registerExclusiveTransition<FencerConfig>('fencer', createFencerTransition);
