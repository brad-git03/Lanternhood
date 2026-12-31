// Crusader Exclusive Gacha Transition ("Oath of the Dawn", 5.00s one-shot cinematic).
// Orchestrates all 6 phases & 17 ordered rendering layers using PixelFX's dual-buffer
// (color + additive light) architecture and registers 'crusader' in the shared registry.

import { composite, type FxFrame } from '../../../vendor/pixelfx/core/index.js';
import { clamp, easeInOutCubic, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  clearPixelSurface,
  createPixelSurface,
  putPixel,
} from '../shared/screenEffects';
import {
  GachaTransitionInstance,
  TransitionBackdropHooks,
  registerExclusiveTransition,
} from '../shared/transitionRenderer';
import {
  CrusaderConfig,
  CrusaderPaletteU32,
  createCrusaderConfig,
  packCrusaderPalette,
  resolveCrusaderPhase,
} from './crusaderConfig';
import { renderSacredCrest } from './sacredCrest';
import { ShieldRenderState, renderSpectralShield } from './spectralShield';
import {
  evaluateShieldDefense,
  getDarkWaveSpecs,
  renderShieldDefenseWaves,
} from './shieldDefense';
import { renderDivineEnergyTransfer } from './divineEnergy';
import { renderHolySword } from './holySword';
import { renderPurificationShockwave } from './purificationShockwave';
import { evaluateGateOpening } from './gateOpening';
import { renderSacredGate } from './sacredGate';
import { renderDivineLightRays } from './divineLightRays';
import { renderCrusaderBackdrop, renderCrusaderForegroundAura } from './crusaderAura';

export class CrusaderTransition implements GachaTransitionInstance {
  readonly id = 'crusader';
  private w: number;
  private h: number;
  private cfg: CrusaderConfig;
  private pal: CrusaderPaletteU32;

  private backSurface: PixelSurface;
  private vfxSurface: PixelSurface;
  private backCanvas: HTMLCanvasElement | null = null;
  private backCtx: CanvasRenderingContext2D | null = null;
  private vfxCanvas: HTMLCanvasElement | null = null;
  private vfxCtx: CanvasRenderingContext2D | null = null;
  private backImageData: ImageData | null = null;
  private vfxImageData: ImageData | null = null;

  public lastGateCoverage = 0;
  public lastPhaseLabel = '';
  public lastSceneSwitched = false;

  constructor(width = 640, height = 360, overrides?: Partial<CrusaderConfig>) {
    this.w = Math.max(160, width | 0);
    this.h = Math.max(120, height | 0);
    this.cfg = createCrusaderConfig(overrides);
    this.pal = packCrusaderPalette(this.cfg.palette);

    this.backSurface = createPixelSurface(this.w, this.h);
    this.vfxSurface = createPixelSurface(this.w, this.h);
  }

  get duration(): number {
    return this.cfg.duration;
  }

  getConfig(): CrusaderConfig {
    return this.cfg;
  }

  updateConfig(overrides: Partial<CrusaderConfig>): void {
    this.cfg = createCrusaderConfig({
      ...this.cfg,
      ...overrides,
      palette: { ...this.cfg.palette, ...(overrides.palette ?? {}) },
      layers: { ...this.cfg.layers, ...(overrides.layers ?? {}) },
    });
    this.pal = packCrusaderPalette(this.cfg.palette);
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

  /** Gentle floating golden motes during Phases 1–4. */
  private renderEarlyGoldenMotes(surface: PixelSurface, time: number, intensity: number): void {
    if (intensity <= 0.02) return;
    const { w, h } = surface;
    const count = this.cfg.quality === 'low' ? 12 : 24;
    for (let i = 0; i < count; i++) {
      const px = (randHash(this.cfg.seed + 211 + i * 23) * w + Math.sin(time + i) * 8 + w) % w;
      const py = (randHash(this.cfg.seed + 211 + i * 41) * h - time * 12 + h * 4) % h;
      const col = i % 2 === 0 ? this.pal.divine : this.pal.metal;
      putPixel(surface, px, py, col, intensity * 0.72);
      if (i % 2 === 0) addLight(surface, px, py, this.pal.divine, intensity * 0.35);
    }
  }

  /** Developer debug overlay (wave paths, contact points, sword impact, shockwave, gate gap). */
  private renderDebugOverlay(ctx: CanvasRenderingContext2D, shield: ShieldRenderState, gapHalfFrac: number): void {
    ctx.save();
    ctx.lineWidth = 1;

    // Incoming wave trajectories & exact shield contact points
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = '#ffdc81';
    for (const wv of getDarkWaveSpecs(this.cfg)) {
      const hitX = shield.cx + wv.hitOffX * shield.halfW;
      const hitY = shield.cy + wv.hitOffY * shield.halfH;
      ctx.beginPath();
      ctx.moveTo(wv.startNx * this.w, wv.startNy * this.h);
      ctx.lineTo(hitX, hitY);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.strokeStyle = '#65e6a5';
      ctx.beginPath();
      ctx.arc(hitX, hitY, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#ffdc81';
    }

    // Sword impact & elliptical shockwave bounds
    ctx.setLineDash([]);
    ctx.strokeStyle = '#fff8e7';
    const impY = this.h * 0.72;
    const maxRx = this.w * 0.48 * this.cfg.shockwaveRadius;
    ctx.beginPath();
    ctx.ellipse(this.w * 0.5, impY, maxRx, maxRx * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Gate opening gap vertical lines
    if (gapHalfFrac > 0.005) {
      const gx = gapHalfFrac * this.w;
      ctx.strokeStyle = '#c39a41';
      ctx.beginPath();
      ctx.moveTo(this.w * 0.5 - gx, 0);
      ctx.lineTo(this.w * 0.5 - gx, this.h);
      ctx.moveTo(this.w * 0.5 + gx, 0);
      ctx.lineTo(this.w * 0.5 + gx, this.h);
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
    const p2 = phases[1];
    const p3 = phases[2];
    const p4 = phases[3];
    const p5 = phases[4];
    const p6 = phases[5];

    const phaseInfo = resolveCrusaderPhase(phases, time);
    this.lastPhaseLabel = `${phaseInfo.phase.label} (${Math.round(phaseInfo.localT * 100)}%)`;

    const p1T = clamp((time - p1.start) / Math.max(0.01, p1.end - p1.start));
    const p2T = clamp((time - p2.start) / Math.max(0.01, p2.end - p2.start));

    // Gate opening & scene-switch timing (Phase 5 seals screen 100% before switching)
    const gate = evaluateGateOpening(time, p5.start, p5.end, this.cfg);
    this.lastGateCoverage = gate.coverage;
    const isRevealed = gate.readyForSceneSwitch;
    this.lastSceneSwitched = isRevealed;
    if (isRevealed) {
      hooks?.onSceneSwitch?.();
    }

    const revealAlpha = isRevealed
      ? easeOutCubic(clamp((time - (p5.start + 0.35)) / Math.max(0.2, p6.end - (p5.start + 0.35))))
      : 0;

    // 1. Sanctuary Backdrop pixel surface (Layer 3 + Layer 5 ground blessing)
    clearPixelSurface(this.backSurface);
    if (isRevealed && layers.crusaderAura) {
      renderCrusaderBackdrop(this.backSurface, time, Math.max(0.75, revealAlpha), this.cfg, this.pal);
    }

    // 2. Main VFX pixel surface (Layers 6–16)
    clearPixelSurface(this.vfxSurface);

    // Pre-gate floating golden motes
    if (layers.atmosphere && time < p5.start + 0.35) {
      this.renderEarlyGoldenMotes(this.vfxSurface, time, clamp(0.45 + p1T * 0.55));
    }

    // Early Phase 1 & Phase 4 descending light rays
    if (layers.lightRays && time < p5.start + 0.25) {
      const rayInt =
        time < p1.end
          ? 0.45 * p1T
          : time >= p4.start
            ? 0.72 * clamp((time - p4.start) / 0.3)
            : 0.32;
      renderDivineLightRays(this.vfxSurface, time, rayInt, 0.72, this.cfg, this.pal);
    }

    // Layer 7: Sacred Crest (Phase 1 construction -> fades softly behind manifesting shield)
    if (layers.sacredCrest && time < p2.end) {
      const crestFade = time <= p1.end ? 1 : clamp(1 - (time - p1.end) / 0.45);
      const pulseT = time > p1.end - 0.18 ? clamp((time - (p1.end - 0.18)) / 0.4) : 0;
      renderSacredCrest(this.vfxSurface, this.w * 0.5, this.h * 0.5, p1T, this.cfg, this.pal, {
        opacity: crestFade,
        pulseT,
      });
    }

    // Evaluate shield defense reactions (Phase 3–4)
    const minDim = Math.min(this.w, this.h);
    const approxShield: ShieldRenderState = {
      cx: this.w * 0.5,
      cy: this.h * 0.50,
      halfW: minDim * 0.255 * this.cfg.shieldScale,
      halfH: minDim * 0.345 * this.cfg.shieldScale,
    };
    const defense = evaluateShieldDefense(time, approxShield, this.cfg);

    // Layer 8: Monumental Spectral Shield (Phases 2–4, dissolves into light as Gate solidifies)
    let renderedShield = approxShield;
    if (layers.spectralShield && time >= p2.start && time < p5.start + 0.36) {
      const shieldFade = time <= p5.start ? 1 : clamp(1 - (time - p5.start) / 0.32);
      renderedShield = renderSpectralShield(
        this.vfxSurface,
        p2T,
        defense.chargeLevel,
        defense.yawTilt,
        defense.recoilX,
        defense.recoilY,
        shieldFade,
        this.cfg,
        this.pal,
        time,
      );
    }

    // Layers 9–10: Incoming Dark Energy Waves & Shield Defensive Pulses (Phase 3)
    if (layers.darkWaves && time >= p3.start - 0.02 && time < p4.start + 0.35) {
      renderShieldDefenseWaves(this.vfxSurface, time, renderedShield, this.cfg, this.pal);
    }

    // Layer 11: Accumulated Divine Energy Transfer (Phase 3 -> Phase 4 upward surge)
    if (layers.divineEnergy && time >= p3.start && time < p4.end) {
      renderDivineEnergyTransfer(
        this.vfxSurface,
        time,
        renderedShield,
        defense,
        p4.start,
        this.cfg,
        this.pal,
      );
    }

    // Layer 12–13: Holy Sword Descent & Purification Shockwave (Phase 4)
    let swordImpactElapsed = -1;
    if ((layers.holySword || layers.shockwave) && time >= p4.start && time < p5.start + 0.35) {
      const swordFade = time <= p5.start ? 1 : clamp(1 - (time - p5.start) / 0.26);
      const sw = renderHolySword(
        this.vfxSurface,
        time,
        p4.start,
        p4.end,
        layers.holySword ? swordFade : 0,
        this.cfg,
        this.pal,
      );
      swordImpactElapsed = time - sw.impactTime;
      if (layers.shockwave && swordImpactElapsed >= 0) {
        renderPurificationShockwave(
          this.vfxSurface,
          swordImpactElapsed,
          sw.impactX,
          sw.impactY,
          this.cfg,
          this.pal,
        );
      }
    }

    // Post-reveal Crusader foreground ambient aura (Phase 5 opening -> Phase 6 & idle)
    if (isRevealed && layers.crusaderAura) {
      renderCrusaderForegroundAura(this.vfxSurface, time, revealAlpha, this.cfg, this.pal);
    }

    // Layer 14: Monumental Sacred Gate Foreground (Phase 5 — remains ABOVE Crusader until doors swing away!)
    if (layers.sacredGate && time >= p5.start && gate.openProgress < 0.99) {
      renderSacredGate(this.vfxSurface, gate, this.cfg, this.pal, time);
    }

    // Layer 15: Expanding Golden Dawn Light Rays pouring through the opening gate & sanctuary (Phases 5–6)
    if (layers.lightRays && time >= p5.start + 0.28) {
      const spread = time < p5.end ? 0.16 + gate.openProgress * 0.84 : 0.92;
      const rayA = time < p5.end ? 0.35 + gate.openProgress * 0.52 : 0.42;
      renderDivineLightRays(this.vfxSurface, time, rayA, spread, this.cfg, this.pal);
    }

    // Composite to targetCtx (safe no-op in headless Node unit tests)
    if (!targetCtx || !this.ensureCanvases()) return;

    const camMul = this.cfg.reducedMotion ? 0.18 : this.cfg.cameraMove;
    const zoom =
      time < p4.end
        ? 1 + 0.04 * easeInOutCubic(clamp(time / p4.end)) * camMul
        : 1 + 0.04 * (1 - easeOutCubic(clamp((time - p4.end) / 1.4))) * camMul;

    // Brief weighted ground-slam camera dip when Holy Sword strikes
    let shakeY = 0;
    if (swordImpactElapsed >= 0 && swordImpactElapsed < 0.22 && !this.cfg.reducedMotion) {
      shakeY = Math.sin(swordImpactElapsed * 75) * (1 - swordImpactElapsed / 0.22) * 4.5 * camMul;
    }

    const { w, h } = this;
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.fillStyle = this.cfg.palette.dark;
    targetCtx.fillRect(0, 0, w, h);

    targetCtx.translate(w * 0.5, h * 0.5 + shakeY);
    targetCtx.scale(zoom, zoom);
    targetCtx.translate(-w * 0.5, -h * 0.5);

    if (!isRevealed) {
      // Layers 1–2: Existing Summon Scene + Warm Dark Bronze Sanctuary Vignette
      if (layers.summonScene && hooks?.drawSummonScene) {
        hooks.drawSummonScene(targetCtx, w, h, time);
      }
      if (layers.atmosphere) {
        const darkA = time < p1.end ? 0.25 + p1T * 0.45 : 0.78;
        targetCtx.fillStyle = `rgba(22, 19, 14, ${darkA.toFixed(3)})`;
        targetCtx.fillRect(0, 0, w, h);

        const vig = targetCtx.createRadialGradient(
          w * 0.5,
          h * 0.5,
          Math.min(w, h) * 0.18,
          w * 0.5,
          h * 0.5,
          Math.hypot(w, h) * 0.58,
        );
        vig.addColorStop(0, 'rgba(109, 81, 35, 0.08)');
        vig.addColorStop(1, 'rgba(22, 19, 14, 0.88)');
        targetCtx.fillStyle = vig;
        targetCtx.fillRect(0, 0, w, h);
      }
    } else {
      // Layer 3–5: Ancient Sanctuary Environment & Ground Blessing
      if (this.backCtx && this.backImageData && this.backCanvas) {
        this.flushSurface(this.backSurface, this.backCtx, this.backImageData);
        targetCtx.drawImage(this.backCanvas, 0, 0);
      }

      // Layer 4: Actual Crusader Character Sprite (armor, mace, shield)
      if (layers.crusaderSprite && hooks?.drawCharacter) {
        const spriteScale = (Math.min(w, h) / 360) * 2.95;
        hooks.drawCharacter(targetCtx, w * 0.5, h * 0.69, spriteScale, time);
      }
    }

    // Composite PixelFX dual-buffer VFX layer (crest, shield, waves, sword, sacred gate, rays)
    if (this.vfxCtx && this.vfxImageData && this.vfxCanvas) {
      this.flushSurface(this.vfxSurface, this.vfxCtx, this.vfxImageData);
      targetCtx.drawImage(this.vfxCanvas, 0, 0);
    }

    if (this.cfg.debugOverlay) {
      this.renderDebugOverlay(targetCtx, renderedShield, gate.gapHalfFrac);
    }

    targetCtx.restore();
  }

  dispose(): void {
    this.resetCanvases();
  }
}

export function createCrusaderTransition(
  width: number,
  height: number,
  config?: Partial<CrusaderConfig>,
): CrusaderTransition {
  return new CrusaderTransition(width, height, config);
}

registerExclusiveTransition<CrusaderConfig>('crusader', createCrusaderTransition);
