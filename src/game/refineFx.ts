// PixelFX Refine Ritual canvas controller for the Blacksmith Refine pedestal.
// Runs a ~3.0 s fixed-60 Hz sequence (3 escalating anvil strikes: Clang! Clang! Clang!!!
// followed by a Success or Failed reveal) using the vendored pixelfx engine.
// Visual only: progression commit happens before play() is called.

import {
  clearFrame,
  composite,
  createFrame,
  createFx,
  type Fx,
  type FxFrame,
} from '../vendor/pixelfx/core/index.js';
import * as spiritFlame from '../vendor/pixelfx/fx/fire/spirit-flame.js';
import * as impactFrame from '../vendor/pixelfx/fx/impacts/impact-frame.js';
import * as holyPillar from '../vendor/pixelfx/fx/holy/holy-pillar.js';
import * as darkBurst from '../vendor/pixelfx/fx/shadow/dark-explosion.js';
import { sound } from './audio';

const FW = 180;
const FH = 156;
const CX = FW / 2;
const CY = FH / 2;
const DT = 1 / 60;

const STRIKE_TIMES = [0.15, 0.85, 1.55] as const;
const REVEAL_AT = 2.2;
const FINISH_AT = 3.05;

const EMBER_RAMP_1 = ['#040308', '#2a0d06', '#5e1c0a', '#9c360e', '#d65e14', '#f79526', '#ffd26a', '#fff4c4', '#ffffff'];
const EMBER_RAMP_2 = ['#040308', '#331405', '#732e08', '#b8540d', '#eb8418', '#ffb838', '#ffe47a', '#fff7cc', '#ffffff'];
const GOLD_RAMP = ['#040308', '#261805', '#5c3c0a', '#9c6a12', '#d69c1e', '#f5c842', '#ffe57a', '#fff7cc', '#ffffff'];
const HOLY_RAMP = ['#261805', '#5c3c0a', '#9c6a12', '#d69c1e', '#f5c842', '#ffe57a', '#fff7cc', '#ffffff'];
const ASH_RAMP = ['#0b0910', '#1d1824', '#382a33', '#5c3834', '#8f4736', '#c26842', '#e89862', '#ffd2a8'];

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface RefineRitualRequest {
  succeeded: boolean;
  guaranteed: boolean;
  newLevel: number;
  reducedMotion?: boolean;
  onStrike?: (strikeIndex: 1 | 2 | 3) => void;
  onReveal?: () => void;
  onComplete?: () => void;
}

export class RefineFxCanvas {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly fxFrame: FxFrame = createFrame(FW, FH);
  private readonly fxImage = new ImageData(FW, FH);
  private readonly fxScratch: HTMLCanvasElement;
  private readonly fxScratchCtx: CanvasRenderingContext2D;

  private raf = 0;
  private lastTs = 0;
  private acc = 0;
  private elapsed = 0;
  private active: RefineRitualRequest | null = null;
  private firedStrikes = 0;
  private revealed = false;

  private flame: Fx | null = null;
  private impact: Fx | null = null;
  private revealFx: Fx[] = [];
  private sparks: Spark[] = [];
  private flashAlpha = 0;
  private flashColor = '#ffe5b4';

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.canvas.width = FW;
    this.canvas.height = FH;
    this.ctx = canvas.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;

    this.fxScratch = document.createElement('canvas');
    this.fxScratch.width = FW;
    this.fxScratch.height = FH;
    this.fxScratchCtx = this.fxScratch.getContext('2d')!;
    this.fxScratchCtx.imageSmoothingEnabled = false;
  }

  get isPlaying(): boolean {
    return this.active !== null;
  }

  play(req: RefineRitualRequest): void {
    this.stop();
    this.active = req;
    this.elapsed = 0;
    this.acc = 0;
    this.firedStrikes = 0;
    this.revealed = false;
    this.flame = null;
    this.impact = null;
    this.revealFx = [];
    this.sparks = [];
    this.flashAlpha = 0;

    this.lastTs = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  /** Jump straight to the reveal and finish cleanly (used when user clicks pedestal / Skip). */
  skip(): void {
    if (!this.active) return;
    if (!this.revealed) {
      this.triggerReveal(true);
    }
    this.finish();
  }

  stop(): void {
    if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    this.active = null;
    this.flame = null;
    this.impact = null;
    this.revealFx = [];
    this.sparks = [];
    this.flashAlpha = 0;
    this.ctx.clearRect(0, 0, FW, FH);
  }

  private tick = (now: number): void => {
    if (!this.active) return;
    const rawDt = Math.min(0.1, Math.max(0, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.acc += rawDt;

    while (this.acc >= DT) {
      this.acc -= DT;
      this.step();
      if (!this.active) return;
    }

    this.render();
    if (this.active) {
      this.raf = requestAnimationFrame(this.tick);
    }
  };

  private step(): void {
    const req = this.active;
    if (!req) return;
    this.elapsed += DT;

    // 3 escalating anvil strikes: Clang! Clang! Clang!!!
    while (this.firedStrikes < STRIKE_TIMES.length && this.elapsed >= STRIKE_TIMES[this.firedStrikes]) {
      const idx = (this.firedStrikes + 1) as 1 | 2 | 3;
      this.firedStrikes++;
      this.triggerStrike(idx, req.guaranteed);
    }

    // Reveal at ~2.2s
    if (!this.revealed && this.elapsed >= REVEAL_AT) {
      this.triggerReveal(false);
    }

    // Update active pixelfx
    this.flame?.update(DT);
    if (this.impact) {
      this.impact.update(DT);
      if (this.impact.done()) this.impact = null;
    }
    for (let i = this.revealFx.length - 1; i >= 0; i--) {
      this.revealFx[i].update(DT);
      if (this.revealFx[i].done()) this.revealFx.splice(i, 1);
    }

    // Update flying ember/gold sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life += DT;
      if (s.life >= s.maxLife) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * DT;
      s.y += s.vy * DT;
      s.vy += 120 * DT;
    }

    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - DT * 2.4);
    }

    if (this.elapsed >= FINISH_AT) {
      this.finish();
    }
  }

  private triggerStrike(idx: 1 | 2 | 3, guaranteed: boolean): void {
    const req = this.active;
    if (!req) return;

    const palette = guaranteed
      ? GOLD_RAMP
      : idx === 1
        ? EMBER_RAMP_1
        : idx === 2
          ? EMBER_RAMP_2
          : GOLD_RAMP;

    const prevT = this.flame ? this.flame.t : 0;
    this.flame = createFx(spiritFlame, {
      x: CX,
      y: CY + 36,
      palette,
      seed: 11 + idx * 7,
    });
    if (prevT > 0) this.flame.update(prevT);

    if (!req.reducedMotion) {
      const ink = guaranteed || idx === 3 ? ['#1e1206', '#fff3c8'] : ['#241108', '#ffd28a'];
      this.impact = createFx(impactFrame, {
        x: CX,
        y: CY,
        palette: ink,
        seed: 40 + idx * 19,
      });
    }

    this.flashColor = guaranteed || idx === 3 ? '#ffe89e' : '#ffb966';
    const rawFlash = idx === 1 ? 0.28 : idx === 2 ? 0.42 : 0.62;
    this.flashAlpha = req.reducedMotion ? rawFlash * 0.35 : rawFlash;

    const sparkCount = idx === 1 ? 14 : idx === 2 ? 22 : 30;
    this.spawnSparks(sparkCount, guaranteed || idx === 3 ? ['#fff7cc', '#ffe066', '#f5b836'] : ['#ffe08a', '#ff9f38', '#e65c20'], idx * 16 + 52);

    const rates = [0.9, 1.06, 1.24] as const;
    sound.play('combat_hit-armor', { category: 'ui', volume: 0.65 + idx * 0.08, rate: rates[idx - 1] });
    req.onStrike?.(idx);
  }

  private triggerReveal(quietVisual: boolean): void {
    const req = this.active;
    if (!req || this.revealed) return;
    this.revealed = true;
    this.flame = null;

    if (!quietVisual) {
      if (req.succeeded) {
        const pillar = createFx(holyPillar, {
          x: CX,
          y: FH - 8,
          palette: HOLY_RAMP,
          seed: 7,
          shafts: req.newLevel >= 5 ? 9 : 7,
        });
        pillar.update(0.62);
        this.revealFx.push(pillar);
        if (!req.reducedMotion) {
          this.impact = createFx(impactFrame, {
            x: CX,
            y: CY,
            palette: ['#241706', '#fff8d6'],
            seed: 91,
          });
        }
        this.flashColor = '#fff2b2';
        this.flashAlpha = req.reducedMotion ? 0.25 : 0.72;
        this.spawnSparks(36, ['#ffffff', '#fff2a6', '#f5c451', '#7ce39c'], 105);
      } else {
        const burst = createFx(darkBurst, {
          x: CX,
          y: CY + 54,
          palette: ASH_RAMP,
          seed: 13,
        });
        burst.update(0.55);
        this.revealFx.push(burst);
        this.flashColor = '#ff7b6b';
        this.flashAlpha = req.reducedMotion ? 0.18 : 0.42;
        this.spawnSparks(22, ['#8a7c87', '#5c4b52', '#d96b43', '#ff9e78'], 72);
      }
    }

    if (req.succeeded) {
      sound.play(req.newLevel >= 5 ? 'ui_enchant-mythic' : 'ui_enchant-success', { category: 'ui', volume: 0.85 });
    } else {
      sound.play('ui_enchant-failed', { category: 'ui', volume: 0.8 });
    }

    req.onReveal?.();
  }

  private spawnSparks(count: number, colors: readonly string[], speed: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const mag = speed * (0.45 + Math.random() * 0.75);
      this.sparks.push({
        x: CX + (Math.random() - 0.5) * 14,
        y: CY + (Math.random() - 0.5) * 14,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - 24,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.35,
        color: colors[i % colors.length],
        size: i % 3 === 0 ? 3 : 2,
      });
    }
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, FW, FH);

    const activeFx: Fx[] = [];
    if (this.flame) activeFx.push(this.flame);
    for (const fx of this.revealFx) activeFx.push(fx);
    if (this.impact) activeFx.push(this.impact);

    if (activeFx.length > 0) {
      clearFrame(this.fxFrame);
      for (const fx of activeFx) fx.draw(this.fxFrame);
      composite(this.fxFrame, this.fxImage.data, null);
      this.fxScratchCtx.putImageData(this.fxImage, 0, 0);
      ctx.drawImage(this.fxScratch, 0, 0);
    }

    for (const s of this.sparks) {
      const alpha = Math.max(0, 1 - s.life / s.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.color;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), s.size, s.size);
    }
    ctx.globalAlpha = 1;

    if (this.flashAlpha > 0.01) {
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, FW, FH);
      ctx.globalAlpha = 1;
    }
  }

  private finish(): void {
    const req = this.active;
    this.stop();
    req?.onComplete?.();
  }
}
