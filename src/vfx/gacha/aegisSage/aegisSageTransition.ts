// Aegis Sage Exclusive Gacha Transition ("Celestial Sanctuary", 5.00s one-shot cinematic).
// Orchestrates all 7 phases & 18 ordered rendering layers using PixelFX's dual-buffer
// (color + additive light) architecture and registers 'aegis-sage' in the shared registry.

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
  AegisPaletteU32,
  AegisSageConfig,
  createAegisSageConfig,
  packAegisPalette,
  resolveAegisPhase,
} from './aegisSageConfig';
import { ArcaneNode, buildArcaneConstellation, renderArcaneConstellation } from './arcaneConstellation';
import { renderRuneSeal } from './runeSeal';
import { BarrierAssembly, buildBarrierAssembly } from './barrierAssembly';
import { renderBarrierPanel } from './barrierPanel';
import {
  evaluateBarrierEnergyNetwork,
  renderEnergyNetworkEffects,
} from './barrierEnergyNetwork';
import { renderAdaptiveReinforcement } from './adaptiveReinforcement';
import { ProjectedPanel, projectSanctuaryPanels } from './sanctuaryExpansion';
import { applyCelestialUnfolding } from './celestialUnfolding';
import { renderCelestialMask } from './celestialMask';
import {
  renderAegisBackdrop,
  renderAegisForegroundParticles,
  renderOrbitingAegisPanels,
} from './orbitingAegis';

export class AegisSageTransition implements GachaTransitionInstance {
  readonly id = 'aegis-sage';
  private w: number;
  private h: number;
  private cfg: AegisSageConfig;
  private pal: AegisPaletteU32;
  private constellation: ArcaneNode[];
  private assembly: BarrierAssembly;

  private backSurface: PixelSurface;
  private vfxSurface: PixelSurface;
  private backCanvas: HTMLCanvasElement | null = null;
  private backCtx: CanvasRenderingContext2D | null = null;
  private vfxCanvas: HTMLCanvasElement | null = null;
  private vfxCtx: CanvasRenderingContext2D | null = null;
  private backImageData: ImageData | null = null;
  private vfxImageData: ImageData | null = null;

  public lastMaskCoverage = 0;
  public lastPhaseLabel = '';
  public lastSceneSwitched = false;

  constructor(width = 640, height = 360, overrides?: Partial<AegisSageConfig>) {
    this.w = Math.max(160, width | 0);
    this.h = Math.max(120, height | 0);
    this.cfg = createAegisSageConfig(overrides);
    this.pal = packAegisPalette(this.cfg.palette);
    this.constellation = buildArcaneConstellation(this.w, this.h, this.cfg);
    this.assembly = buildBarrierAssembly(this.cfg);

    this.backSurface = createPixelSurface(this.w, this.h);
    this.vfxSurface = createPixelSurface(this.w, this.h);
  }

  get duration(): number {
    return this.cfg.duration;
  }

  getConfig(): AegisSageConfig {
    return this.cfg;
  }

  getAssembly(): BarrierAssembly {
    return this.assembly;
  }

  updateConfig(overrides: Partial<AegisSageConfig>): void {
    const prevSeed = this.cfg.seed;
    const prevNodes = this.cfg.nodeCount;
    const prevQual = this.cfg.quality;

    this.cfg = createAegisSageConfig({
      ...this.cfg,
      ...overrides,
      palette: { ...this.cfg.palette, ...(overrides.palette ?? {}) },
      layers: { ...this.cfg.layers, ...(overrides.layers ?? {}) },
    });
    this.pal = packAegisPalette(this.cfg.palette);

    if (
      this.cfg.seed !== prevSeed ||
      this.cfg.nodeCount !== prevNodes ||
      this.cfg.quality !== prevQual
    ) {
      this.constellation = buildArcaneConstellation(this.w, this.h, this.cfg);
      this.assembly = buildBarrierAssembly(this.cfg);
    }
  }

  resize(width: number, height: number): void {
    const nw = Math.max(160, width | 0);
    const nh = Math.max(120, height | 0);
    if (nw === this.w && nh === this.h) return;
    this.w = nw;
    this.h = nh;
    this.constellation = buildArcaneConstellation(nw, nh, this.cfg);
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

  /** Subtle early celestial dust particles (Phases 1–5). */
  private renderCelestialDust(surface: PixelSurface, time: number, intensity: number): void {
    if (intensity <= 0.02) return;
    const { w, h } = surface;
    const count = this.cfg.quality === 'low' ? 14 : 26;
    for (let i = 0; i < count; i++) {
      const px = (randHash(this.cfg.seed + 501 + i * 29) * w + Math.sin(time + i) * 6 + w) % w;
      const py = (randHash(this.cfg.seed + 501 + i * 47) * h - time * 9 + h * 4) % h;
      const col = i % 3 === 0 ? this.pal.gold : this.pal.highlight;
      putPixel(surface, px, py, col, intensity * 0.68);
      if (i % 2 === 0) addLight(surface, px, py, this.pal.highlight, intensity * 0.3);
    }
  }

  /** Developer debug overlay (panel IDs, pivot markers, neighbor edges, mask contour). */
  private renderDebugOverlay(ctx: CanvasRenderingContext2D, panels: readonly ProjectedPanel[]): void {
    ctx.save();
    ctx.lineWidth = 1;
    ctx.font = '8px monospace';

    // Neighbor adjacency lines
    ctx.strokeStyle = 'rgba(242, 230, 183, 0.5)';
    for (const node of this.assembly.panels) {
      const a = panels[node.id];
      if (!a || a.opacity <= 0.02) continue;
      for (const nb of node.neighbors) {
        if (nb <= node.id) continue;
        const b = panels[nb];
        if (!b || b.opacity <= 0.02) continue;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    // Panel pivot dots & numeric IDs
    for (const p of panels) {
      if (p.opacity <= 0.02) continue;
      ctx.fillStyle = '#9ddcff';
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      ctx.fillStyle = '#f5faff';
      ctx.fillText(String(p.id), p.x + 4, p.y - 3);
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

    const phaseInfo = resolveAegisPhase(phases, time);
    this.lastPhaseLabel = `${phaseInfo.phase.label} (${Math.round(phaseInfo.localT * 100)}%)`;

    const p1T = clamp((time - p1.start) / Math.max(0.01, p1.end - p1.start));
    const p2T = clamp((time - p2.start) / Math.max(0.01, p2.end - p2.start));
    const p5T = clamp((time - p5.start) / Math.max(0.01, p5.end - p5.start));

    // Precompute dome panels + Phase 4 hop-by-hop energy propagation + Phase 6 lotus unfolding
    const projected = projectSanctuaryPanels(this.assembly, this.w, this.h, time, p5.start, p5.end, this.cfg);
    const net = evaluateBarrierEnergyNetwork(this.assembly, time, this.cfg);
    if (time > p6.start) {
      applyCelestialUnfolding(projected, this.assembly, this.w, this.h, time, p6.start, p6.end, this.cfg);
    }

    // 1. Main VFX pixel surface (Layers 8–17)
    clearPixelSurface(this.vfxSurface);

    // Layer 14 (underneath unfolding panels): Celestial Concealment Mask (Phase 5 -> Phase 6 lotus)
    let maskState = { coverage: 0, readyForSceneSwitch: time >= p5.end - 0.15, openProgress: time > p6.end ? 1 : 0 };
    if (layers.celestialMask && time >= p5.start && time <= p6.end + 0.12) {
      maskState = renderCelestialMask(
        this.vfxSurface,
        time,
        p5.start,
        p5.end,
        p6.end,
        this.cfg,
        this.pal,
      );
    }
    this.lastMaskCoverage = maskState.coverage;
    const isRevealed = maskState.readyForSceneSwitch;
    this.lastSceneSwitched = isRevealed;
    if (isRevealed) {
      hooks?.onSceneSwitch?.();
    }

    const revealAlpha = isRevealed
      ? easeOutCubic(clamp((time - p6.start) / Math.max(0.2, p7.end - p6.start)))
      : 0;

    // 2. Sanctuary Backdrop + Rear Orbiting Barriers (Layers 3, 4, 6)
    clearPixelSurface(this.backSurface);
    if (isRevealed) {
      renderAegisBackdrop(this.backSurface, time, Math.max(0.75, revealAlpha), this.cfg, this.pal);
      if (layers.orbitingAegis) {
        renderOrbitingAegisPanels(this.backSurface, time, 'back', revealAlpha, this.cfg, this.pal);
      }
    }

    // Subtle early celestial dust
    if (layers.atmosphere && time < p6.start) {
      this.renderCelestialDust(this.vfxSurface, time, clamp(0.45 + p1T * 0.55));
    }

    // Layer 8: Arcane Constellation (Phase 1 -> softly fades out during Phase 3)
    if (layers.constellation && time < p3.end) {
      const constFade = time <= p2.end ? 1 : clamp(1 - (time - p2.end) / 0.55);
      renderArcaneConstellation(this.vfxSurface, this.constellation, time, constFade, this.cfg, this.pal);
    }

    // Layer 9: Multi-Layer Celestial Rune Seal (Phase 2 -> expands in Phase 5 -> fades in Phase 6)
    if (layers.runeSeal && time >= p2.start && time < p6.end) {
      const sealScale = 1 + easeInOutCubic(p5T) * 0.48;
      const sealFade = time <= p6.start ? 1 : clamp(1 - (time - p6.start) / 0.42);
      const stopSpin = time >= p6.start - 0.12 ? 0.12 : 1;
      renderRuneSeal(this.vfxSurface, this.w * 0.5, this.h * 0.5, time, this.cfg, this.pal, {
        buildT: p2T,
        scaleMul: sealScale,
        opacity: sealFade * 0.92,
        spinFactor: stopSpin,
        corePulse: clamp(net.panelEnergies[0] + (time >= p5.start ? p5T * 0.65 : 0)),
      });
    }

    // Layer 13 (behind primary dome panels): Adaptive Reinforcement Panels (Phase 4)
    if (layers.reinforcement && time >= p4.start - 0.04 && time < p5.start + 0.1) {
      renderAdaptiveReinforcement(this.vfxSurface, this.assembly, projected, time, this.cfg, this.pal);
    }

    // Layer 10 & 15: Interconnected Hexagonal Barrier Dome (Phases 3–6)
    if (layers.barrierDome && time >= p3.start && time < p6.end + 0.08) {
      // Golden connector lines between adjacent assembled panels (detach during Phase 6 unfolding)
      const connFade = time <= p6.start ? 1 : clamp(1 - (time - p6.start) / 0.25);
      if (connFade > 0.04) {
        for (const node of this.assembly.panels) {
          const a = projected[node.id];
          if (!a || a.buildT < 0.35) continue;
          for (const nb of node.neighbors) {
            if (nb <= node.id) continue;
            const b = projected[nb];
            if (!b || b.buildT < 0.35) continue;
            const e = Math.max(net.panelEnergies[node.id], net.panelEnergies[nb]);
            const ca = Math.min(a.opacity, b.opacity) * connFade * (0.32 + e * 0.62);
            drawLine(this.vfxSurface, a.x, a.y, b.x, b.y, e > 0.25 ? this.pal.gold : this.pal.illum, 1, ca);
          }
        }
      }

      // Draw panels sorted back-to-front by dome depth
      const sorted = [...projected].sort((a, b) => a.depth - b.depth);
      for (const p of sorted) {
        if (p.buildT <= 0.01 || p.opacity <= 0.02) continue;
        // Brief coordinated golden-cyan sync shimmer during Phase 5 expansion
        const expGlow = time >= p5.start && time < p6.start ? Math.sin(p5T * Math.PI) * 0.45 : 0;
        renderBarrierPanel(
          this.vfxSurface,
          {
            cx: p.x,
            cy: p.y,
            radius: p.radius,
            rotation: p.rotation,
            scaleX: p.scaleX,
            scaleY: p.scaleY,
            buildT: p.buildT,
            energy: clamp(net.panelEnergies[p.id] + expGlow),
            opacity: p.opacity,
            runeKind: p.runeKind,
          },
          this.cfg,
          this.pal,
        );
      }
    }

    // Layers 11–12: Incoming Energy Disturbances & Hop-by-Hop Traveling Pulses (Phase 4)
    if (layers.energyNetwork && time >= p4.start - 0.02 && time < p5.start + 0.15) {
      renderEnergyNetworkEffects(this.vfxSurface, this.assembly, projected, net, time, this.cfg, this.pal);
    }

    // Layers 16–17: Front Orbiting Barrier Panels & Floating Celestial Particles (Phase 6–7 & idle)
    if (isRevealed) {
      if (layers.orbitingAegis) {
        renderOrbitingAegisPanels(this.vfxSurface, time, 'front', revealAlpha, this.cfg, this.pal);
      }
      renderAegisForegroundParticles(this.vfxSurface, time, revealAlpha, this.cfg, this.pal);
    }

    // Composite to targetCtx (safe no-op in headless Node unit tests)
    if (!targetCtx || !this.ensureCanvases()) return;

    const camMul = this.cfg.reducedMotion ? 0.15 : this.cfg.cameraMove;
    const zoom =
      time < p5.end
        ? 1 + 0.04 * easeInOutCubic(clamp(time / p5.end)) * camMul
        : 1 + 0.04 * (1 - easeOutCubic(clamp((time - p5.end) / 1.2))) * camMul;

    const { w, h } = this;
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.fillStyle = this.cfg.palette.dark;
    targetCtx.fillRect(0, 0, w, h);

    targetCtx.translate(w * 0.5, h * 0.5);
    targetCtx.scale(zoom, zoom);
    targetCtx.translate(-w * 0.5, -h * 0.5);

    if (!isRevealed) {
      // Layers 1–2: Existing Summon Scene + Deep Sapphire Celestial Vignette
      if (layers.summonScene && hooks?.drawSummonScene) {
        hooks.drawSummonScene(targetCtx, w, h, time);
      }
      if (layers.atmosphere) {
        const darkA = time < p1.end ? 0.25 + p1T * 0.48 : 0.80;
        targetCtx.fillStyle = `rgba(12, 24, 50, ${darkA.toFixed(3)})`;
        targetCtx.fillRect(0, 0, w, h);

        const vig = targetCtx.createRadialGradient(
          w * 0.5,
          h * 0.5,
          Math.min(w, h) * 0.18,
          w * 0.5,
          h * 0.5,
          Math.hypot(w, h) * 0.58,
        );
        vig.addColorStop(0, 'rgba(32, 69, 121, 0.08)');
        vig.addColorStop(1, 'rgba(12, 24, 50, 0.88)');
        targetCtx.fillStyle = vig;
        targetCtx.fillRect(0, 0, w, h);
      }
    } else {
      // Layers 3, 4, 6: Celestial Sanctuary Backdrop + Rear Orbiting Panels + Ground Seal
      if (this.backCtx && this.backImageData && this.backCanvas) {
        this.flushSurface(this.backSurface, this.backCtx, this.backImageData);
        targetCtx.drawImage(this.backCanvas, 0, 0);
      }

      // Layer 5: Actual Lanternhood Aegis Sage Sprite
      if (layers.aegisSprite && hooks?.drawCharacter) {
        const spriteScale = (Math.min(w, h) / 360) * 2.85;
        hooks.drawCharacter(targetCtx, w * 0.5, h * 0.69, spriteScale, time);
      }
    }

    // Composite PixelFX dual-buffer foreground VFX (constellation, seal, dome, unfolding panels, front orbiting barriers)
    if (this.vfxCtx && this.vfxImageData && this.vfxCanvas) {
      this.flushSurface(this.vfxSurface, this.vfxCtx, this.vfxImageData);
      targetCtx.drawImage(this.vfxCanvas, 0, 0);
    }

    if (this.cfg.debugOverlay) {
      this.renderDebugOverlay(targetCtx, projected);
    }

    targetCtx.restore();
  }

  dispose(): void {
    this.resetCanvases();
  }
}

export function createAegisSageTransition(
  width: number,
  height: number,
  config?: Partial<AegisSageConfig>,
): AegisSageTransition {
  return new AegisSageTransition(width, height, config);
}

registerExclusiveTransition<AegisSageConfig>('aegis-sage', createAegisSageTransition);
registerExclusiveTransition<AegisSageConfig>('aegisSage', createAegisSageTransition);
