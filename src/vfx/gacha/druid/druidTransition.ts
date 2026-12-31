// Druid Exclusive Gacha Transition ("Heart of the Wilds", 5.00s one-shot cinematic).
// Orchestrates all 7 phases & 20 layered procedural pixel-art systems using PixelFX's
// dual-buffer (color + additive light) architecture, registering 'druid' in the
// shared gacha transition registry.

import { composite, type FxFrame } from '../../../vendor/pixelfx/core/index.js';
import { clamp, easeInOutCubic, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  PixelSurface,
  clearPixelSurface,
  createPixelSurface,
  drawLine,
  fillDisc,
  putPixel,
} from '../shared/screenEffects';
import {
  GachaTransitionInstance,
  TransitionBackdropHooks,
  registerExclusiveTransition,
} from '../shared/transitionRenderer';
import {
  DruidConfig,
  DruidPaletteU32,
  createDruidConfig,
  packDruidPalette,
  resolveDruidPhase,
} from './druidConfig';
import { renderMagicalSeed } from './magicalSeed';
import { RootSegment, buildProceduralRoots, renderProceduralRoots } from './rootGrowth';
import { WorldtreeModel, buildAncientWorldtree, renderAncientWorldtree } from './ancientTreeGrowth';
import { getBranchEnergyAt, renderNatureEnergyCirculation } from './natureEnergyCirculation';
import { LeafCluster, buildLeafClusters, renderDynamicLeaves } from './dynamicLeaves';
import { Wildflower, buildWildflowers, renderWildflowers } from './flowerBloom';
import { HangingVine, buildHangingVines, renderHangingVines } from './vineGrowth';
import { getBloomWaveRadius, renderRestorativeBloomWave } from './restorativeBloomWave';
import {
  FoliageMaskModel,
  buildFoliageMask,
  getFoliageMaskState,
  renderFoliageConcealment,
} from './foliageConcealment';
import { renderSanctuaryOpening } from './sanctuaryOpening';
import {
  renderDruidFireflies,
  renderDruidGroundSeal,
  renderDruidSanctuaryBackdrop,
} from './druidAura';

export class DruidTransition implements GachaTransitionInstance {
  readonly id = 'druid';
  private w: number;
  private h: number;
  private cfg: DruidConfig;
  private pal: DruidPaletteU32;

  private roots: RootSegment[];
  private tree: WorldtreeModel;
  private leafClusters: LeafCluster[];
  private flowers: Wildflower[];
  private vines: HangingVine[];
  private foliageMask: FoliageMaskModel;

  private backSurface: PixelSurface;
  private vfxSurface: PixelSurface;
  private backCanvas: HTMLCanvasElement | null = null;
  private backCtx: CanvasRenderingContext2D | null = null;
  private vfxCanvas: HTMLCanvasElement | null = null;
  private vfxCtx: CanvasRenderingContext2D | null = null;
  private backImageData: ImageData | null = null;
  private vfxImageData: ImageData | null = null;

  public lastPhaseLabel = '';
  public lastFoliageCover = 0;
  public lastSceneSwitched = false;

  constructor(width = 640, height = 360, overrides?: Partial<DruidConfig>) {
    this.w = Math.max(160, width | 0);
    this.h = Math.max(120, height | 0);
    this.cfg = createDruidConfig(overrides);
    this.pal = packDruidPalette(this.cfg.palette);

    this.roots = buildProceduralRoots(this.w, this.h, this.cfg);
    this.tree = buildAncientWorldtree(this.w, this.h, this.cfg);
    this.leafClusters = buildLeafClusters(this.tree, this.cfg);
    this.flowers = buildWildflowers(this.w, this.h, this.roots, this.tree, this.cfg);
    this.vines = buildHangingVines(this.w, this.h, this.cfg);
    this.foliageMask = buildFoliageMask(this.w, this.h, this.cfg);

    this.backSurface = createPixelSurface(this.w, this.h);
    this.vfxSurface = createPixelSurface(this.w, this.h);
  }

  get duration(): number {
    return this.cfg.duration;
  }

  getConfig(): DruidConfig {
    return this.cfg;
  }

  getWorldtree(): WorldtreeModel {
    return this.tree;
  }

  getRoots(): readonly RootSegment[] {
    return this.roots;
  }

  updateConfig(overrides: Partial<DruidConfig>): void {
    this.cfg = createDruidConfig({
      ...this.cfg,
      ...overrides,
      palette: { ...this.cfg.palette, ...(overrides.palette ?? {}) },
      layers: { ...this.cfg.layers, ...(overrides.layers ?? {}) },
    });
    this.pal = packDruidPalette(this.cfg.palette);
    this.rebuildGeometry();
  }

  resize(width: number, height: number): void {
    const nw = Math.max(160, width | 0);
    const nh = Math.max(120, height | 0);
    if (nw === this.w && nh === this.h) return;
    this.w = nw;
    this.h = nh;
    this.backSurface = createPixelSurface(this.w, this.h);
    this.vfxSurface = createPixelSurface(this.w, this.h);
    this.backImageData = null;
    this.vfxImageData = null;
    if (this.backCanvas) {
      this.backCanvas.width = this.w;
      this.backCanvas.height = this.h;
    }
    if (this.vfxCanvas) {
      this.vfxCanvas.width = this.w;
      this.vfxCanvas.height = this.h;
    }
    this.rebuildGeometry();
  }

  private rebuildGeometry(): void {
    this.roots = buildProceduralRoots(this.w, this.h, this.cfg);
    this.tree = buildAncientWorldtree(this.w, this.h, this.cfg);
    this.leafClusters = buildLeafClusters(this.tree, this.cfg);
    this.flowers = buildWildflowers(this.w, this.h, this.roots, this.tree, this.cfg);
    this.vines = buildHangingVines(this.w, this.h, this.cfg);
    this.foliageMask = buildFoliageMask(this.w, this.h, this.cfg);
  }

  private ensureCanvases(): boolean {
    if (typeof document === 'undefined') return false;
    if (!this.backCanvas) {
      this.backCanvas = document.createElement('canvas');
      this.backCanvas.width = this.w;
      this.backCanvas.height = this.h;
      this.backCtx = this.backCanvas.getContext('2d');
    }
    if (!this.vfxCanvas) {
      this.vfxCanvas = document.createElement('canvas');
      this.vfxCanvas.width = this.w;
      this.vfxCanvas.height = this.h;
      this.vfxCtx = this.vfxCanvas.getContext('2d');
    }
    if (this.backCtx && !this.backImageData) {
      this.backImageData = this.backCtx.createImageData(this.w, this.h);
    }
    if (this.vfxCtx && !this.vfxImageData) {
      this.vfxImageData = this.vfxCtx.createImageData(this.w, this.h);
    }
    return Boolean(this.backCtx && this.vfxCtx && this.backImageData && this.vfxImageData);
  }

  renderAt(
    ctx: CanvasRenderingContext2D,
    time: number,
    hooks?: TransitionBackdropHooks,
  ): void {
    const t = clamp(time, 0, this.cfg.duration);
    const phaseInfo = resolveDruidPhase(this.cfg.phases, t);
    this.lastPhaseLabel = phaseInfo.phase.label;

    const p1 = this.cfg.phases[0]; // 0.00–0.65 Sleeping Seed
    const p2 = this.cfg.phases[1]; // 0.65–1.40 Awakening of Life
    const p3 = this.cfg.phases[2]; // 1.40–2.50 Ancient Worldtree
    const p4 = this.cfg.phases[3]; // 2.50–3.30 The Wilds Awaken
    const p5 = this.cfg.phases[4]; // 3.30–4.00 Bloom of the Wilds
    const p6 = this.cfg.phases[5]; // 4.00–4.60 Sanctuary Opening
    const p7 = this.cfg.phases[6]; // 4.60–5.00 Druid Reveal

    // Scene switch happens strictly while the organic foliage mask is 100% opaque (~3.80s)
    const switchAt = p5.start + (p5.end - p5.start) * 0.72;
    const sceneSwitched = t >= switchAt;
    this.lastSceneSwitched = sceneSwitched;

    const maskState = getFoliageMaskState(t, p5.start, p5.end, p6.end, this.cfg);
    this.lastFoliageCover = maskState.cover;
    const partingT = maskState.open;
    const revealT = sceneSwitched
      ? easeOutCubic(clamp((t - p6.start) / Math.max(0.1, p6.end - p6.start)))
      : 0;

    // Gentle organic camera zoom during Phase 1–5, settling into Sanctuary framing in Phase 6–7
    const camMul = this.cfg.reducedMotion ? 0 : this.cfg.cameraMove;
    const camZoom = sceneSwitched
      ? 1 + (1 - revealT) * 0.03 * camMul
      : 1 + easeInOutCubic(clamp(t / p5.end)) * 0.05 * camMul;

    // Compute expanding Phase 5 restorative bloom wave radius
    const waveRadius = getBloomWaveRadius(t, p5.start, p5.end, this.w, this.h, this.cfg);

    // ─── Layer 0: Base Backdrop (Summoning Scene before switch / Living Sanctuary after) ───
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = this.cfg.palette.dark;
    ctx.fillRect(0, 0, this.w, this.h);

    if (camZoom !== 1) {
      ctx.translate(this.w * 0.5, this.h * 0.5);
      ctx.scale(camZoom, camZoom);
      ctx.translate(-this.w * 0.5, -this.h * 0.5);
    }

    if (!sceneSwitched && this.cfg.layers.summonScene) {
      hooks?.drawSummonScene?.(ctx, this.w, this.h, t);
      // Natural darkening & warm forest-green atmosphere tint across Phase 1–4
      const darken = easeOutCubic(clamp(t / p3.end)) * 0.74;
      ctx.fillStyle = `rgba(17, 28, 19, ${darken.toFixed(3)})`;
      ctx.fillRect(0, 0, this.w, this.h);
    }

    // ─── Layer 1: Back PixelFX Surface (Sanctuary Backdrop, Persistent Worldtree, Roots, Seal) ───
    clearPixelSurface(this.backSurface);

    if (sceneSwitched && this.cfg.layers.druidAura) {
      renderDruidSanctuaryBackdrop(this.backSurface, t, Math.max(0.35, revealT), this.cfg, this.pal);
    }

    // Soft forest mist & drifting leaves in Phase 1–4
    if (!sceneSwitched && this.cfg.layers.atmosphere) {
      this.renderForestAtmosphere(this.backSurface, t, p5.start);
    }

    // Persistent Ancient Worldtree & Roots grow in Phase 2–5 and remain seamlessly behind the Druid!
    if (this.cfg.layers.roots) {
      renderProceduralRoots(this.backSurface, this.roots, t, this.pal, sceneSwitched ? 0.94 : 1);
    }
    if (this.cfg.layers.worldtree) {
      renderAncientWorldtree(this.backSurface, this.tree, t, this.pal, {
        opacity: sceneSwitched ? 0.92 : 1,
        partingT: sceneSwitched ? partingT * 0.85 : 0,
        windAmp: this.cfg.reducedMotion ? 0.25 : this.cfg.windIntensity,
      });
    }

    // Attached Worldtree leaves flourish progressively with branch energy & persist into Phase 7
    if (this.cfg.layers.leaves) {
      renderDynamicLeaves(this.backSurface, this.leafClusters, t, p4.start, this.cfg, this.pal, {
        opacity: sceneSwitched ? 0.95 : 1,
        partingT: sceneSwitched ? partingT * 0.85 : 0,
      });
    }

    // Ground & branch wildflowers bloom along the roots and canopy
    if (this.cfg.layers.flowers) {
      renderWildflowers(
        this.backSurface,
        this.flowers,
        t,
        waveRadius,
        this.tree.heartX,
        this.tree.heartY,
        this.cfg,
        this.pal,
        {
          opacity: 1,
          partingT: sceneSwitched ? partingT * 0.85 : 0,
        },
      );
    }

    // Isometric nature-magic seal beneath the Druid's feet in Phase 6–7
    if (sceneSwitched && this.cfg.layers.druidAura) {
      renderDruidGroundSeal(
        this.backSurface,
        this.w * 0.5,
        this.h * 0.72,
        t,
        revealT,
        this.cfg,
        this.pal,
      );
    }

    const canComposite = this.ensureCanvases();
    if (canComposite && this.backCtx && this.backImageData && this.backCanvas) {
      composite(this.backSurface as unknown as FxFrame, this.backImageData.data, null, 1);
      this.backCtx.putImageData(this.backImageData, 0, 0);
      ctx.drawImage(this.backCanvas, 0, 0);
    }

    // ─── Layer 2: Revealed Lanternhood Druid Character Sprite (Phase 6–7) ───
    if (sceneSwitched && this.cfg.layers.druidSprite && revealT > 0.04) {
      const charScale = (Math.min(this.w, this.h) / 360) * 2.35;
      const footY = this.h * 0.72;
      const enterDrop = (1 - easeOutCubic(clamp((t - p6.start) / 0.55))) * 10;
      ctx.save();
      ctx.globalAlpha = easeOutCubic(clamp((t - p6.start) / 0.45));
      hooks?.drawCharacter?.(ctx, this.w * 0.5, footY - enterDrop, charScale, t);
      ctx.restore();
    }

    // ─── Layer 3: Foreground PixelFX Surface (Seed, Energy Pulses, Vines, Bloom Wave, Concealment, Opening, Fireflies) ───
    clearPixelSurface(this.vfxSurface);

    // Phase 1–2: Sleeping Seed descending, splitting, and sprouting young leaves
    if (this.cfg.layers.magicalSeed && !sceneSwitched) {
      renderMagicalSeed(this.vfxSurface, t, p1.end, p2.end, this.cfg, this.pal);
    }

    // Phase 4–5: Golden-green nature energy streaming strictly along roots -> trunk -> branches
    if (this.cfg.layers.energyCirculation) {
      const energyFade = t <= p5.end ? 1 : clamp(1 - (t - p5.end) / 0.5);
      renderNatureEnergyCirculation(
        this.vfxSurface,
        this.roots,
        this.tree,
        t,
        p4.start,
        energyFade,
        this.cfg,
        this.pal,
      );
    }

    // Phase 3–7: Hanging canopy vines draping & parting gracefully around the Druid
    if (this.cfg.layers.vines) {
      const energyGlow = getBranchEnergyAt(1, t, p4.start, this.cfg);
      renderHangingVines(this.vfxSurface, this.vines, t, this.cfg, this.pal, {
        opacity: 1,
        partingT: sceneSwitched ? partingT : 0,
        energyGlow,
      });
    }

    // Phase 5: Expanding restorative bloom wave from the Worldtree's heart
    if (this.cfg.layers.bloomWave) {
      renderRestorativeBloomWave(
        this.vfxSurface,
        this.tree.heartX,
        this.tree.heartY,
        t,
        p5.start,
        p5.end,
        this.cfg,
        this.pal,
      );
    }

    // Phase 5–6: Organic foliage concealment mask (100% fullscreen at switch, parting gracefully in Phase 6)
    if (this.cfg.layers.foliageMask) {
      renderFoliageConcealment(
        this.vfxSurface,
        this.foliageMask,
        t,
        p5.start,
        p5.end,
        p6.end,
        this.cfg,
        this.pal,
      );
    }

    // Phase 6: Warm golden sunlight shafts & detached leaves pouring through the parting sanctuary
    if (this.cfg.layers.druidAura) {
      renderSanctuaryOpening(this.vfxSurface, t, p6.start, p6.end, this.cfg, this.pal);
    }

    // Ambient golden fireflies across all 7 phases (drawn toward the sprouting seed in Phase 2!)
    if (this.cfg.layers.atmosphere || this.cfg.layers.druidAura) {
      const ffIntensity = t < p1.end ? easeOutCubic(t / p1.end) * 0.85 : t >= p7.start ? 1 : 0.92;
      const attract =
        t >= p1.end && t <= p2.end
          ? { x: this.w * 0.5, y: this.h * 0.72, pull: Math.sin(((t - p1.end) / (p2.end - p1.end)) * Math.PI) }
          : undefined;
      renderDruidFireflies(this.vfxSurface, t, ffIntensity, this.cfg, this.pal, attract);
    }

    // Optional Debug Overlay: Root paths, Branch hierarchy, Flower anchors, Worldtree heart
    if (this.cfg.debugOverlay) {
      this.renderDebugOverlay(this.vfxSurface);
    }

    if (canComposite && this.vfxCtx && this.vfxImageData && this.vfxCanvas) {
      composite(this.vfxSurface as unknown as FxFrame, this.vfxImageData.data, null, 1);
      this.vfxCtx.putImageData(this.vfxImageData, 0, 0);
      ctx.drawImage(this.vfxCanvas, 0, 0);
    }

    ctx.restore();
  }

  private renderForestAtmosphere(surface: PixelSurface, time: number, fadeAt: number): void {
    const env = easeOutCubic(clamp(time / 0.5)) * (time > fadeAt ? clamp(1 - (time - fadeAt) / 0.4) : 1);
    if (env <= 0.02) return;
    const { w, h } = surface;
    // Soft organic forest mist puffs drifting near the lower ground
    const puffCount = 6;
    for (let i = 0; i < puffCount; i++) {
      const y = h * (0.80 + (i % 3) * 0.06);
      const drift = ((time * (10 + i * 3) + i * 117) % (w + 120)) - 60;
      fillDisc(surface, drift, y, 22 + (i % 3) * 8, this.pal.shadow, 0.22 * env);
    }
    // Occasional gentle drifting forest leaves
    const leafCount = this.cfg.quality === 'low' ? 6 : 12;
    for (let i = 0; i < leafCount; i++) {
      const sx = randHash(this.cfg.seed + 19 + i * 31) * w;
      const sy = randHash(this.cfg.seed + 19 + i * 47) * h;
      const lx = (sx + time * 18 + Math.sin(time * 2.5 + i) * 10) % w;
      const ly = (sy + time * 12) % h;
      putPixel(surface, lx, ly, i % 2 === 0 ? this.pal.foliage : this.pal.forest, 0.72 * env);
      putPixel(surface, lx + 1, ly, this.pal.nature, 0.5 * env);
    }
  }

  private renderDebugOverlay(surface: PixelSurface): void {
    // Draw root skeletons
    for (const r of this.roots) {
      for (let i = 0; i < r.points.length - 1; i++) {
        drawLine(surface, r.points[i].x, r.points[i].y, r.points[i + 1].x, r.points[i + 1].y, this.pal.sunlight, 1, 0.85);
      }
    }
    // Draw branch hierarchy
    for (const b of this.tree.branches) {
      const col = b.depth === 0 ? this.pal.sunlight : b.depth === 1 ? this.pal.highlight : this.pal.nature;
      for (let i = 0; i < b.points.length - 1; i++) {
        drawLine(surface, b.points[i].x, b.points[i].y, b.points[i + 1].x, b.points[i + 1].y, col, 1, 0.8);
      }
    }
    // Mark Worldtree heart & flower anchors
    fillDisc(surface, this.tree.heartX, this.tree.heartY, 3, this.pal.sunlight, 1);
    for (const f of this.flowers) {
      putPixel(surface, f.x, f.y, this.pal.sunlight, 1);
    }
  }

  dispose(): void {
    this.backCanvas = null;
    this.backCtx = null;
    this.vfxCanvas = null;
    this.vfxCtx = null;
    this.backImageData = null;
    this.vfxImageData = null;
  }
}

registerExclusiveTransition('druid', (width, height, overrides) => {
  return new DruidTransition(width, height, overrides as Partial<DruidConfig> | undefined);
});
