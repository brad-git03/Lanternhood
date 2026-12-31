// Ninja Exclusive Gacha Transition ("Phantom Veil", 4.50s one-shot cinematic).
// Orchestrates all 7 phases & 15 ordered rendering layers using PixelFX's dual-buffer
// (color + additive light) architecture and registers 'ninja' in the shared registry.

import { composite, type FxFrame } from '../../../vendor/pixelfx/core/index.js';
import { clamp, easeInOutCubic, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  BAYER4,
  PixelSurface,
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
  NinjaConfig,
  NinjaPaletteU32,
  createNinjaConfig,
  packNinjaPalette,
  resolveNinjaPhase,
} from './ninjaConfig';
import {
  NinjaSilhouetteMaskSet,
  getShadowCloneSchedule,
  renderShadowClones,
} from './shadowClones';
import { evalDashPoint, getPhantomDashSpecs, renderPhantomDashes } from './phantomDash';
import { evalStarPoint, getThrowingStarSpecs, renderThrowingStars } from './throwingStar';
import { renderShadowSubstitution } from './shadowSubstitution';
import { SmokeCluster, buildSmokeClusters } from './smokeSimulator';
import { renderSmokeConcealment } from './smokeConcealment';
import { renderWindGust } from './windGust';
import { renderNinjaBackdrop, renderNinjaForegroundAura } from './ninjaAura';

export class NinjaTransition implements GachaTransitionInstance {
  readonly id = 'ninja';
  private w: number;
  private h: number;
  private cfg: NinjaConfig;
  private pal: NinjaPaletteU32;
  private smokeClusters: SmokeCluster[];
  private silhouetteMasks: NinjaSilhouetteMaskSet = {};

  private backSurface: PixelSurface;
  private vfxSurface: PixelSurface;
  private backCanvas: HTMLCanvasElement | null = null;
  private backCtx: CanvasRenderingContext2D | null = null;
  private vfxCanvas: HTMLCanvasElement | null = null;
  private vfxCtx: CanvasRenderingContext2D | null = null;
  private backImageData: ImageData | null = null;
  private vfxImageData: ImageData | null = null;

  public lastSmokeCoverage = 0;
  public lastPhaseLabel = '';
  public lastSceneSwitched = false;

  constructor(width = 640, height = 360, overrides?: Partial<NinjaConfig>) {
    this.w = Math.max(160, width | 0);
    this.h = Math.max(120, height | 0);
    this.cfg = createNinjaConfig(overrides);
    this.pal = packNinjaPalette(this.cfg.palette);
    this.smokeClusters = buildSmokeClusters(this.cfg);

    this.backSurface = createPixelSurface(this.w, this.h);
    this.vfxSurface = createPixelSurface(this.w, this.h);
  }

  get duration(): number {
    return this.cfg.duration;
  }

  getConfig(): NinjaConfig {
    return this.cfg;
  }

  /** Attach real Ninja sprite alpha masks for clones, dashes, afterimages, and substitution. */
  setSilhouetteMasks(masks: NinjaSilhouetteMaskSet): void {
    this.silhouetteMasks = { ...this.silhouetteMasks, ...masks };
  }

  updateConfig(overrides: Partial<NinjaConfig>): void {
    const prevSeed = this.cfg.seed;
    const prevCount = this.cfg.smokeClusterCount;
    const prevQual = this.cfg.quality;

    this.cfg = createNinjaConfig({
      ...this.cfg,
      ...overrides,
      palette: { ...this.cfg.palette, ...(overrides.palette ?? {}) },
      layers: { ...this.cfg.layers, ...(overrides.layers ?? {}) },
    });
    this.pal = packNinjaPalette(this.cfg.palette);

    if (
      this.cfg.seed !== prevSeed ||
      this.cfg.smokeClusterCount !== prevCount ||
      this.cfg.quality !== prevQual
    ) {
      this.smokeClusters = buildSmokeClusters(this.cfg);
    }
  }

  resize(width: number, height: number): void {
    const nw = Math.max(160, width | 0);
    const nh = Math.max(120, height | 0);
    if (nw === this.w && nh === this.h) return;
    this.w = nw;
    this.h = nh;
    this.backSurface = createPixelSurface(nw, nh);
    this.vfxSurface = createPixelSurface(nw, nh);
    this.resetCanvases();
  }

  private resetCanvases(): void {
    this.backCanvas = null;
    this.backCtx = null;
    this.vfxCanvas = null;
    this.vfxCtx = null;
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
    return Boolean(this.backCtx && this.vfxCtx);
  }

  private flushSurface(
    surface: PixelSurface,
    ctx: CanvasRenderingContext2D,
    imgData: ImageData,
  ): void {
    composite(surface as unknown as FxFrame, imgData.data, null, 1);
    ctx.putImageData(imgData, 0, 0);
  }

  /** Render Phase 1–2 low nocturnal ground mist & faint wind streaks. */
  private renderNocturnalMist(surface: PixelSurface, time: number, intensity: number): void {
    if (intensity <= 0.02) return;
    const { w, h } = surface;
    const mistY = Math.round(h * 0.80);
    const drift = time * 24;

    for (let y = mistY - 16; y < h; y += 2) {
      const ny = clamp(1 - Math.abs(y - mistY) / 28);
      for (let x = 0; x < w; x += 2) {
        const wave = 0.5 + 0.5 * Math.sin((x + drift) * 0.026 + y * 0.05);
        const a = ny * wave * 0.34 * intensity;
        if (a <= BAYER4[((y & 3) << 2) | (x & 3)]) continue;
        putPixel(surface, x, y, wave > 0.6 ? this.pal.silhouette : this.pal.midnight, 1);
      }
    }

    // Subtle passing nighttime wind streaks
    const streakCount = this.cfg.quality === 'low' ? 4 : 8;
    for (let i = 0; i < streakCount; i++) {
      const cycle = (time * 0.9 + randHash(this.cfg.seed + 301 + i * 29)) % 1;
      const sx = (cycle * (w + 90)) - 45;
      const sy = h * (0.18 + randHash(this.cfg.seed + 301 + i * 47) * 0.65);
      const len = 18 + randHash(this.cfg.seed + 301 + i * 71) * 26;
      const a = Math.sin(cycle * Math.PI) * 0.42 * intensity;
      drawLine(surface, sx, sy, sx + len, sy - 2, this.pal.steel, 1, a);
    }
  }

  /** Developer debug visualization (clone spawns, dash paths, shuriken curves, wind). */
  private renderDebugOverlay(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.lineWidth = 1;

    // Clone spawn points
    ctx.strokeStyle = '#65e6a5';
    for (const c of getShadowCloneSchedule(this.cfg)) {
      ctx.beginPath();
      ctx.arc(c.nx * this.w, c.ny * this.h, 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Dash trajectories
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = '#b4c8e5';
    for (const d of getPhantomDashSpecs()) {
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) {
        const pt = evalDashPoint(d, i / 16, this.w, this.h);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }

    // Shuriken paths
    ctx.strokeStyle = '#778cb8';
    for (const s of getThrowingStarSpecs(this.cfg)) {
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) {
        const pt = evalStarPoint(s, i / 16, this.w, this.h);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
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
    const p3 = phases[2];
    const p4 = phases[3];
    const p5 = phases[4];
    const p6 = phases[5];
    const p7 = phases[6];

    const phaseInfo = resolveNinjaPhase(phases, time);
    this.lastPhaseLabel = `${phaseInfo.phase.label} (${Math.round(phaseInfo.localT * 100)}%)`;

    // Scene switch happens cleanly under 100% volumetric smoke coverage near the end of Phase 5 (~3.42s)
    const switchTime = p5.end - 0.08;
    const isRevealed = time >= switchTime;
    this.lastSceneSwitched = isRevealed;
    if (isRevealed) {
      hooks?.onSceneSwitch?.();
    }

    const p1T = clamp((time - p1.start) / Math.max(0.01, p1.end - p1.start));
    const revealAlpha = isRevealed
      ? easeOutCubic(clamp((time - switchTime) / Math.max(0.15, p7.end - switchTime)))
      : 0;

    // 1. Render Moonlit Ninja Backdrop (Layer 3)
    clearPixelSurface(this.backSurface);
    if (isRevealed && layers.ninjaAura) {
      renderNinjaBackdrop(this.backSurface, time, Math.max(0.75, revealAlpha), this.cfg, this.pal);
    }

    // 2. Render main VFX pixel surface (Layers 6–14)
    clearPixelSurface(this.vfxSurface);

    // Subtle ground mist & wind streaks before full smoke concealment
    if (layers.atmosphere && time < p5.end) {
      const mistInt = clamp(0.45 + p1T * 0.55) * (time > p5.start ? clamp(1 - (time - p5.start) / 0.4) : 1);
      this.renderNocturnalMist(this.vfxSurface, time, mistInt);
    }

    // Layer 6: Background Shadow Clones (Phases 1–2)
    if (layers.shadowClones && time < p3.start + 0.3) {
      renderShadowClones(this.vfxSurface, time, 'back', this.cfg, this.pal, this.silhouetteMasks);
    }

    // Layer 7: Foreground Shadow Clones (Phases 1–2)
    if (layers.shadowClones && time < p3.start + 0.35) {
      renderShadowClones(this.vfxSurface, time, 'front', this.cfg, this.pal, this.silhouetteMasks);
    }

    // Layers 8–9: Phantom Dashes & Afterimage Trails (Phase 3)
    if ((layers.dashTrails || layers.afterimages) && time >= p3.start - 0.02 && time < p4.end) {
      renderPhantomDashes(
        this.vfxSurface,
        time,
        this.cfg,
        this.pal,
        layers.afterimages,
        layers.dashTrails,
        this.silhouetteMasks,
      );
    }

    // Layer 10: Coordinated Throwing Star Assault (Phase 4)
    if (layers.throwingStars && time >= p4.start - 0.02 && time < p5.end) {
      renderThrowingStars(this.vfxSurface, time, this.cfg, this.pal);
    }

    // Layer 11: Shadow Substitution Decoy Dissolve (Phase 5)
    if (layers.substitution && time >= p5.start - 0.04 && time < p5.end + 0.1) {
      renderShadowSubstitution(
        this.vfxSurface,
        time,
        p5.start,
        p5.end,
        this.cfg,
        this.pal,
        this.silhouetteMasks,
      );
    }

    // Post-reveal ambient Ninja foreground aura (Phase 6–7 & idle)
    if (isRevealed && layers.ninjaAura) {
      renderNinjaForegroundAura(this.vfxSurface, time, revealAlpha, this.cfg, this.pal);
    }

    // Layer 12–13: Volumetric Smoke Concealment Mask (Phase 5 expansion -> Phase 6 parting reveal)
    if (layers.smokeMask && time >= p5.start && time <= p6.end + 0.15) {
      const state = renderSmokeConcealment(
        this.vfxSurface,
        this.smokeClusters,
        time,
        p5.start,
        p5.end,
        p6.end,
        this.cfg,
        this.pal,
      );
      this.lastSmokeCoverage = state.coverage;
    } else {
      this.lastSmokeCoverage = 0;
    }

    // Layer 14: Directional Wind Gust Sweeping Away Smoke (Phase 6)
    if (layers.windGust && time >= p6.start - 0.04 && time <= p6.end + 0.16) {
      renderWindGust(this.vfxSurface, time, p6.start, p6.end, this.cfg, this.pal);
    }

    // Composite to targetCtx (safe no-op in headless Node unit tests)
    if (!targetCtx || !this.ensureCanvases()) return;

    const camMul = this.cfg.reducedMotion ? 0.15 : this.cfg.cameraMove;
    const zoom =
      time < p5.start
        ? 1 + 0.04 * easeInOutCubic(clamp(time / p5.start)) * camMul
        : 1 + 0.04 * (1 - easeOutCubic(clamp((time - p5.start) / 1.2))) * camMul;

    const { w, h } = this;
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.fillStyle = this.cfg.palette.dark;
    targetCtx.fillRect(0, 0, w, h);

    targetCtx.translate(w * 0.5, h * 0.5);
    targetCtx.scale(zoom, zoom);
    targetCtx.translate(-w * 0.5, -h * 0.5);

    if (!isRevealed) {
      // Layers 1–2: Existing Summon Scene + Midnight-Blue Night Vignette
      if (layers.summonScene && hooks?.drawSummonScene) {
        hooks.drawSummonScene(targetCtx, w, h, time);
      }
      if (layers.atmosphere) {
        const darkA = time < p1.end ? 0.28 + p1T * 0.44 : 0.78;
        targetCtx.fillStyle = `rgba(8, 12, 23, ${darkA.toFixed(3)})`;
        targetCtx.fillRect(0, 0, w, h);

        const vig = targetCtx.createRadialGradient(
          w * 0.5,
          h * 0.5,
          Math.min(w, h) * 0.18,
          w * 0.5,
          h * 0.5,
          Math.hypot(w, h) * 0.58,
        );
        vig.addColorStop(0, 'rgba(23, 37, 63, 0.06)');
        vig.addColorStop(1, 'rgba(8, 12, 23, 0.88)');
        targetCtx.fillStyle = vig;
        targetCtx.fillRect(0, 0, w, h);
      }
    } else {
      // Layer 3: Moonlit Ninja Manifestation Environment
      if (this.backCtx && this.backImageData && this.backCanvas) {
        this.flushSurface(this.backSurface, this.backCtx, this.backImageData);
        targetCtx.drawImage(this.backCanvas, 0, 0);
      }

      // Layer 4: Actual Ninja Character Sprite
      if (layers.ninjaSprite && hooks?.drawCharacter) {
        const spriteScale = (Math.min(w, h) / 360) * 3.15;
        hooks.drawCharacter(targetCtx, w * 0.5, h * 0.69, spriteScale, time);
      }
    }

    // Composite PixelFX dual-buffer VFX layer (clones, dashes, afterimages, shuriken, smoke, wind)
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

export function createNinjaTransition(
  width: number,
  height: number,
  config?: Partial<NinjaConfig>,
): NinjaTransition {
  return new NinjaTransition(width, height, config);
}

registerExclusiveTransition<NinjaConfig>('ninja', createNinjaTransition);
