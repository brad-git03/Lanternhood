// Gunner Exclusive Gacha Transition ("Final Bullet", 4.50s one-shot cinematic).
// Orchestrates all 6 phases & 15 ordered rendering layers using PixelFX's dual-buffer
// (color + additive light) architecture and registers 'gunner' in the shared registry.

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
  GunnerConfig,
  GunnerPaletteU32,
  createGunnerConfig,
  packGunnerPalette,
  resolveGunnerPhase,
} from './gunnerConfig';
import { getGunnerTargetMarkers, renderTargetingSystem } from './targetingSystem';
import { renderWeaponManifestation } from './weaponManifestation';
import {
  GunnerBarrageModel,
  buildGunnerBarrageModel,
  renderBarrageProjectiles,
  renderPersistentImpacts,
} from './screenImpactController';
import { renderFinalProjectile } from './finalProjectile';
import {
  BallisticRuptureModel,
  buildBallisticRuptureModel,
  renderBallisticShardsCanvas,
  renderConnectingFractures,
  renderRuptureSplinters,
} from './ballisticRupture';
import { renderPressureShockwave } from './pressureShockwave';
import { renderAmbientGunSmoke, renderGunSmokeMask } from './gunSmokeMask';
import { renderGunnerBackdrop, renderGunnerForegroundAura } from './gunnerAura';

export class GunnerTransition implements GachaTransitionInstance {
  readonly id = 'gunner';
  private w: number;
  private h: number;
  private cfg: GunnerConfig;
  private pal: GunnerPaletteU32;

  private backSurface: PixelSurface;
  private vfxSurface: PixelSurface;
  private backCanvas: HTMLCanvasElement | null = null;
  private backCtx: CanvasRenderingContext2D | null = null;
  private vfxCanvas: HTMLCanvasElement | null = null;
  private vfxCtx: CanvasRenderingContext2D | null = null;
  /** Captured dark cinematic foreground (with weapon/impacts) sliced into ballistic shards. */
  private fgCanvas: HTMLCanvasElement | null = null;
  private fgCtx: CanvasRenderingContext2D | null = null;
  private backImageData: ImageData | null = null;
  private vfxImageData: ImageData | null = null;

  private barrageModel: GunnerBarrageModel;
  private ruptureModel: BallisticRuptureModel;

  public lastSmokeCoverage = 0;
  public lastPhaseLabel = '';
  public lastSceneSwitched = false;

  constructor(width = 640, height = 360, overrides?: Partial<GunnerConfig>) {
    this.w = Math.max(160, width | 0);
    this.h = Math.max(120, height | 0);
    this.cfg = createGunnerConfig(overrides);
    this.pal = packGunnerPalette(this.cfg.palette);

    this.backSurface = createPixelSurface(this.w, this.h);
    this.vfxSurface = createPixelSurface(this.w, this.h);
    this.barrageModel = buildGunnerBarrageModel(this.w, this.h, this.cfg);
    this.ruptureModel = buildBallisticRuptureModel(this.w, this.h, this.barrageModel.impacts, this.cfg);
  }

  get duration(): number {
    return this.cfg.duration;
  }

  getConfig(): GunnerConfig {
    return this.cfg;
  }

  updateConfig(overrides: Partial<GunnerConfig>): void {
    const prevSeed = this.cfg.seed;
    const prevCount = this.cfg.shotCount;
    const prevFrag = this.cfg.fragmentCount;
    const prevRupture = this.cfg.ruptureSize;
    const prevImpactRad = this.cfg.impactRadius;
    const prevFrac = this.cfg.fractureDensity;
    const prevSpd = this.cfg.projectileSpeed;
    const prevFragSpd = this.cfg.fragmentSpeed;

    this.cfg = createGunnerConfig({
      ...this.cfg,
      ...overrides,
      palette: { ...this.cfg.palette, ...(overrides.palette ?? {}) },
      layers: { ...this.cfg.layers, ...(overrides.layers ?? {}) },
    });
    this.pal = packGunnerPalette(this.cfg.palette);

    if (
      this.cfg.seed !== prevSeed ||
      this.cfg.shotCount !== prevCount ||
      this.cfg.fragmentCount !== prevFrag ||
      this.cfg.ruptureSize !== prevRupture ||
      this.cfg.impactRadius !== prevImpactRad ||
      this.cfg.fractureDensity !== prevFrac ||
      this.cfg.projectileSpeed !== prevSpd ||
      this.cfg.fragmentSpeed !== prevFragSpd
    ) {
      this.barrageModel = buildGunnerBarrageModel(this.w, this.h, this.cfg);
      this.ruptureModel = buildBallisticRuptureModel(this.w, this.h, this.barrageModel.impacts, this.cfg);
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
    this.barrageModel = buildGunnerBarrageModel(nw, nh, this.cfg);
    this.ruptureModel = buildBallisticRuptureModel(nw, nh, this.barrageModel.impacts, this.cfg);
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

  /** Render subtle floating brass dust & narrow metallic reflection sweep in Phase 1. */
  private renderPhase1Details(surface: PixelSurface, time: number, p1T: number): void {
    const { w, h } = surface;
    const a = clamp(1 - Math.max(0, time - 1.3) / 0.4);
    if (a <= 0.02) return;

    // Floating brass motes
    const count = this.cfg.quality === 'low' ? 12 : 24;
    for (let i = 0; i < count; i++) {
      const px = (randHash(this.cfg.seed + 101 + i * 23) * w + time * 14) % w;
      const py = (randHash(this.cfg.seed + 101 + i * 41) * h - time * 8 + h) % h;
      const col = i % 2 === 0 ? this.pal.brass : this.pal.energy;
      putPixel(surface, px, py, col, a * 0.65);
      if (i % 3 === 0) addLight(surface, px, py, this.pal.muzzle, a * 0.25);
    }

    // Narrow diagonal metallic reflection sweep passing across the screen in Phase 1
    if (p1T > 0.15 && p1T < 0.95) {
      const sweep = (p1T - 0.15) / 0.80;
      const sx = -w * 0.15 + sweep * w * 1.3;
      const glintA = Math.sin(sweep * Math.PI) * 0.55;
      drawLine(surface, sx - 28, 0, sx + 28, h, this.pal.steel, 2, glintA);
      drawLine(surface, sx - 26, 0, sx + 30, h, this.pal.energy, 1, glintA * 0.7);
    }
  }

  /** Compute camera zoom & shake for the current timestamp. */
  private computeCamera(time: number, p4Start: number, p4End: number, p5Start: number): {
    zoom: number;
    shakeX: number;
    shakeY: number;
  } {
    const zoomMul = this.cfg.reducedMotion ? 0.22 : this.cfg.cameraZoom;
    const shakeMul = this.cfg.reducedMotion ? 0.12 : this.cfg.cameraShake;

    // Gentle tension zoom during Phase 1–3, tighter zoom on Final Round, calm settle in Phase 6
    let zoom = 1;
    if (time < p4Start) {
      zoom = 1 + 0.03 * easeInOutCubic(clamp(time / p4Start)) * zoomMul;
    } else if (time < p4End) {
      const u = clamp((time - p4Start) / Math.max(0.01, p4End - p4Start));
      zoom = 1 + (0.03 + 0.08 * easeInOutCubic(u)) * zoomMul;
    } else if (time < p5Start + 0.7) {
      const u = clamp((time - p5Start) / 0.7);
      zoom = 1 + (0.11 - 0.07 * easeOutCubic(u)) * zoomMul;
    } else {
      const u = clamp((time - (p5Start + 0.7)) / 0.7);
      zoom = 1 + (0.04 - 0.04 * easeOutCubic(u)) * zoomMul;
    }

    let shakeMag = 0;
    // Small micro-recoil on barrage shots
    for (const imp of this.barrageModel.impacts) {
      const dt = time - imp.activateAt;
      if (dt >= 0 && dt < 0.12) {
        shakeMag = Math.max(shakeMag, (1 - dt / 0.12) * (imp.isCenter ? 2.4 : 1.4));
      }
    }
    // Decisive directional impact shake at 3.10s
    const bt = time - p5Start;
    if (bt >= 0 && bt < 0.34) {
      shakeMag = Math.max(shakeMag, (1 - bt / 0.34) * 6.5);
    }

    const shakeX = Math.sin(time * 95 + 1.2) * shakeMag * shakeMul;
    const shakeY = Math.cos(time * 83 + 2.7) * shakeMag * shakeMul;
    return { zoom, shakeX, shakeY };
  }

  /** Developer debug visualization (targets, trajectories, impacts, fractures, rupture). */
  private renderDebugOverlay(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.lineWidth = 1;

    // Target markers
    for (const m of getGunnerTargetMarkers()) {
      const x = m.nx * this.w;
      const y = m.ny * this.h;
      ctx.strokeStyle = '#65e6a5';
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Projectile paths
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = '#ffcf75';
    for (const s of this.barrageModel.shots) {
      ctx.beginPath();
      ctx.moveTo(s.startNx * this.w, s.startNy * this.h);
      if (s.ricochetNx !== undefined && s.ricochetNy !== undefined) {
        ctx.lineTo(s.ricochetNx * this.w, s.ricochetNy * this.h);
      }
      ctx.lineTo(s.endNx * this.w, s.endNy * this.h);
      ctx.stroke();
    }

    // Rupture shard polygons
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255, 181, 74, 0.55)';
    for (const shard of this.ruptureModel.shards) {
      ctx.beginPath();
      ctx.moveTo(shard.points[0].x, shard.points[0].y);
      for (let i = 1; i < shard.points.length; i++) {
        ctx.lineTo(shard.points[i].x, shard.points[i].y);
      }
      ctx.closePath();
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

    const phaseInfo = resolveGunnerPhase(phases, time);
    this.lastPhaseLabel = `${phaseInfo.phase.label} (${Math.round(phaseInfo.localT * 100)}%)`;

    // Scene switch happens cleanly under full gun-smoke cover (~3.48s inside Phase 5)
    const switchTime = p5.start + (p5.end - p5.start) * 0.54;
    const isRevealed = time >= switchTime;
    this.lastSceneSwitched = isRevealed;
    if (isRevealed) {
      hooks?.onSceneSwitch?.();
    }

    const p1T = clamp((time - p1.start) / Math.max(0.01, p1.end - p1.start));
    const p2T = clamp((time - p2.start) / Math.max(0.01, p2.end - p2.start));
    const p4T = clamp((time - p4.start) / Math.max(0.01, p4.end - p4.start));
    const p5Elapsed = time - p5.start;
    const revealAlpha = isRevealed
      ? easeOutCubic(clamp((time - switchTime) / Math.max(0.15, p6.end - switchTime)))
      : 0;

    // 1. Prepare Gunner reveal backdrop pixel surface (Layer 3)
    clearPixelSurface(this.backSurface);
    if (isRevealed && layers.gunnerAura) {
      renderGunnerBackdrop(this.backSurface, time, Math.max(0.65, revealAlpha), this.cfg, this.pal);
    }

    // 2. Prepare main VFX pixel surface (Layers 6–14)
    clearPixelSurface(this.vfxSurface);

    // Ambient gun smoke & brass flecks (Phases 1–2)
    if (layers.atmosphere && time < p5.start + 0.2) {
      const smokeInt = time < p4.start ? 0.85 : clamp(1 - p4T * 0.75);
      renderAmbientGunSmoke(this.vfxSurface, time, smokeInt, this.cfg, this.pal);
      this.renderPhase1Details(this.vfxSurface, time, p1T);
    }

    // Layer 6: Weapon Silhouette (Phase 2, fades smoothly into Phase 3)
    if (layers.weaponSilhouette && time >= p2.start && time < p3.start + 0.45) {
      const fadeOut = time <= p2.end ? 1 : clamp(1 - (time - p2.end) / 0.45);
      renderWeaponManifestation(this.vfxSurface, p2T, this.cfg, this.pal, fadeOut);
    }

    // Layer 7: Targeting Reticles (Phases 1–4, contracts tightly around center in Phase 4)
    if (layers.targeting && time < p5.start + 0.06) {
      const lockPulse =
        Math.exp(-Math.pow((time - (p2.end - 0.14)) / 0.08, 2)) +
        Math.exp(-Math.pow((time - (p3.end - 0.18)) / 0.08, 2));
      const contraction = time >= p4.start ? easeInOutCubic(p4T) : 0;
      const retFade = time > p5.start ? clamp(1 - (time - p5.start) / 0.06) : 1;
      renderTargetingSystem(this.vfxSurface, time, this.cfg, this.pal, {
        opacity: retFade,
        contraction,
        lockPulse: clamp(lockPulse),
      });
    }

    // Layer 8: Barrage Projectiles & Ricochet (Phase 3)
    if (layers.projectiles && time >= p3.start - 0.02 && time < p5.start + 0.1) {
      renderBarrageProjectiles(this.vfxSurface, this.barrageModel, time, this.cfg, this.pal);
    }

    // Layer 9: Persistent Impact Marks (Phases 3–5, resonate right before breakthrough)
    if (layers.impactMarks && time >= p3.start && time < p5.start + 0.22) {
      const resonance = time >= p4.start ? easeInOutCubic(p4T) * 0.85 : 0;
      const impFade = time > p5.start ? clamp(1 - p5Elapsed / 0.22) : 1;
      renderPersistentImpacts(this.vfxSurface, this.barrageModel, time, this.cfg, this.pal, resonance, impFade);
    }

    // Layer 10: Slow-Motion Final Projectile (Phase 4)
    if (layers.finalProjectile && time >= p4.start && time < p4.end + 0.03) {
      renderFinalProjectile(this.vfxSurface, p4T, this.cfg, this.pal);
    }

    // Layer 11a: Connecting Fractures & Ballistic Splinters (Phase 5)
    if (layers.ballisticRupture && p5Elapsed >= 0) {
      if (p5Elapsed < 0.28) {
        const crackAlpha = clamp(1 - Math.max(0, p5Elapsed - 0.16) / 0.12);
        renderConnectingFractures(
          this.vfxSurface,
          this.ruptureModel,
          clamp(p5Elapsed / 0.12),
          this.pal,
          crackAlpha,
        );
      }
      renderRuptureSplinters(this.vfxSurface, this.ruptureModel, p5Elapsed, this.cfg, this.pal);
    }

    // Layer 12: Pressure Shockwave (Phase 5)
    if (layers.pressureShockwave && p5Elapsed >= 0 && p5Elapsed < 0.72) {
      renderPressureShockwave(
        this.vfxSurface,
        p5Elapsed,
        this.ruptureModel.centerX,
        this.ruptureModel.centerY,
        this.cfg,
        this.pal,
      );
    }

    // Layer 14 (pre-smoke): Gunner Foreground Ambient Aura (Phase 6 & post-idle)
    if (isRevealed && layers.gunnerAura) {
      renderGunnerForegroundAura(this.vfxSurface, time, revealAlpha, this.cfg, this.pal);
    }

    // Layer 13: Fullscreen Gun Smoke Transition Mask (Phase 5 cover -> Phase 6 parting reveal)
    if (layers.smokeMask && time >= p5.start + 0.06 && time <= p6.end + 0.15) {
      const smokeState = renderGunSmokeMask(
        this.vfxSurface,
        time,
        p5.start,
        p5.end,
        p6.end,
        this.cfg,
        this.pal,
      );
      this.lastSmokeCoverage = smokeState.coverage;
    } else {
      this.lastSmokeCoverage = 0;
    }

    // Composite to targetCtx (safe no-op in headless Node unit tests)
    if (!targetCtx || !this.ensureCanvases()) return;

    const cam = this.computeCamera(time, p4.start, p4.end, p5.start);
    const { w, h } = this;

    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.fillStyle = this.cfg.palette.dark;
    targetCtx.fillRect(0, 0, w, h);

    // Apply cinematic camera zoom & recoil shake
    targetCtx.translate(w * 0.5 + cam.shakeX, h * 0.5 + cam.shakeY);
    targetCtx.scale(cam.zoom, cam.zoom);
    targetCtx.translate(-w * 0.5, -h * 0.5);

    if (!isRevealed) {
      // Layers 1–2: Existing Summon Scene + Dark Gunmetal Vignette
      if (layers.summonScene && hooks?.drawSummonScene) {
        hooks.drawSummonScene(targetCtx, w, h, time);
      }
      if (layers.atmosphere) {
        const darkAlpha =
          time < p1.end
            ? 0.25 + p1T * 0.42
            : time < p2.end
              ? 0.67 + p2T * 0.23
              : 0.90;
        targetCtx.fillStyle = `rgba(16, 17, 22, ${darkAlpha.toFixed(3)})`;
        targetCtx.fillRect(0, 0, w, h);

        // Metallic gray vignette
        const vig = targetCtx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.2, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.58);
        vig.addColorStop(0, 'rgba(37, 39, 46, 0)');
        vig.addColorStop(1, 'rgba(16, 17, 22, 0.85)');
        targetCtx.fillStyle = vig;
        targetCtx.fillRect(0, 0, w, h);
      }

      // Capture the pre-breakthrough foreground into fgCanvas so Phase 5–6 shards
      // carry the exact dark gunmetal foreground texture!
      if (this.fgCtx && p5Elapsed < 0.04) {
        this.fgCtx.clearRect(0, 0, w, h);
        this.fgCtx.fillStyle = this.cfg.palette.dark;
        this.fgCtx.fillRect(0, 0, w, h);
        if (layers.summonScene && hooks?.drawSummonScene) {
          this.fgCtx.save();
          this.fgCtx.globalAlpha = 0.22;
          hooks.drawSummonScene(this.fgCtx, w, h, time);
          this.fgCtx.restore();
        }
        // Subtle brushed gunmetal texture so flying shards read clearly as broken steel plate
        this.fgCtx.fillStyle = 'rgba(37, 39, 46, 0.68)';
        this.fgCtx.fillRect(0, 0, w, h);
        this.fgCtx.strokeStyle = 'rgba(201, 140, 64, 0.28)';
        this.fgCtx.lineWidth = 1;
        this.fgCtx.beginPath();
        this.fgCtx.arc(w * 0.5, h * 0.49, Math.min(w, h) * 0.24, 0, Math.PI * 2);
        this.fgCtx.stroke();
      }
    } else {
      // Layer 3: Gunner Manifestation Background
      if (this.backCtx && this.backImageData && this.backCanvas) {
        this.flushSurface(this.backSurface, this.backCtx, this.backImageData);
        targetCtx.drawImage(this.backCanvas, 0, 0);
      }

      // Layer 4: Actual Gunner Character Sprite & Weapon
      if (layers.gunnerSprite && hooks?.drawCharacter) {
        const spriteScale = (Math.min(w, h) / 360) * 2.85;
        hooks.drawCharacter(targetCtx, w * 0.5, h * 0.69, spriteScale, time);
      }
    }

    // Layer 11b: Flying Ballistic Foreground Shards (above the Gunner during rupture!)
    if (layers.ballisticRupture && this.fgCanvas && p5Elapsed >= 0.03 && p5Elapsed < 1.32) {
      renderBallisticShardsCanvas(targetCtx, this.fgCanvas, this.ruptureModel, p5Elapsed, this.cfg);
    }

    // Composite PixelFX dual-buffer VFX layer (reticles, weapon, tracers, final bullet, shockwave, smoke)
    if (this.vfxCtx && this.vfxImageData && this.vfxCanvas) {
      this.flushSurface(this.vfxSurface, this.vfxCtx, this.vfxImageData);
      targetCtx.drawImage(this.vfxCanvas, 0, 0);
    }

    // Optional developer debug overlay (hidden in production)
    if (this.cfg.debugOverlay) {
      this.renderDebugOverlay(targetCtx);
    }

    targetCtx.restore();
  }

  dispose(): void {
    this.resetCanvases();
  }
}

export function createGunnerTransition(
  width: number,
  height: number,
  config?: Partial<GunnerConfig>,
): GunnerTransition {
  return new GunnerTransition(width, height, config);
}

registerExclusiveTransition<GunnerConfig>('gunner', createGunnerTransition);
