// Generic fullscreen gacha transition renderer and registry.
// Exclusive characters register their own transition factories here so future characters
// can plug into the gacha presentation layer without modifying Cryomancer effects.

export interface TransitionBackdropHooks {
  /** Render the existing summoning scene (Layer 1) before full freeze coverage. */
  drawSummonScene?: (ctx: CanvasRenderingContext2D, w: number, h: number, time: number) => void;
  /** Render the revealed character sprite (Layer 5) once the underlying scene switches. */
  drawCharacter?: (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    scale: number,
    time: number,
  ) => void;
  /** Called once when the frozen overlay fully obscures the screen and the reveal scene prepares. */
  onSceneSwitch?: () => void;
  /** Called once when the transition reaches completion (or is skipped). */
  onComplete?: () => void;
}

export interface GachaTransitionInstance {
  readonly id: string;
  readonly duration: number;
  /** Resize the virtual pixel-art render target. */
  resize(width: number, height: number): void;
  /** Render a deterministic frame at exact timestamp `time` (seconds) into `targetCtx`. */
  renderAt(targetCtx: CanvasRenderingContext2D, time: number, hooks?: TransitionBackdropHooks): void;
  /** Clean up internal buffers and cached canvases. */
  dispose(): void;
}

export type TransitionFactory<TConfig = unknown> = (
  width: number,
  height: number,
  config?: Partial<TConfig>,
) => GachaTransitionInstance;

const registry = new Map<string, TransitionFactory>();

export function registerExclusiveTransition<TConfig = unknown>(
  characterId: string,
  factory: TransitionFactory<TConfig>,
): void {
  registry.set(characterId, factory as TransitionFactory);
}

export function hasExclusiveTransition(characterId: string): boolean {
  return registry.has(characterId);
}

export function createExclusiveTransition(
  characterId: string,
  width: number,
  height: number,
  config?: Record<string, unknown>,
): GachaTransitionInstance | null {
  const factory = registry.get(characterId);
  return factory ? factory(width, height, config) : null;
}

export interface TransitionPlayerOptions {
  /** VFX frame rate (default 30 FPS). */
  vfxFps?: number;
  /** Loop playback (development preview) vs one-shot (production). */
  loop?: boolean;
  /** Keep running ambient idle after completion in one-shot mode. */
  holdIdle?: boolean;
  /** Callback invoked on every rendered frame with current time. */
  onFrame?: (time: number, completed: boolean) => void;
}

/**
 * Dedicated Canvas2D player for exclusive fullscreen gacha transitions.
 * - Keeps nearest-neighbor pixel sharpness
 * - Quantizes VFX updates to 30 FPS while displaying smoothly up to 60 FPS
 * - Automatically pauses when document.hidden is true
 * - Supports safe skip() that completes presentation without double-firing onComplete
 */
export class GachaTransitionRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private transition: GachaTransitionInstance;
  private hooks: TransitionBackdropHooks;
  private options: Required<Omit<TransitionPlayerOptions, 'onFrame'>> & {
    onFrame?: (time: number, completed: boolean) => void;
  };

  private rafId = 0;
  private playing = false;
  private lastPerf = 0;
  private currentTime = 0;
  private lastRenderedQuantized = -1;
  private completeFired = false;
  private switchFired = false;
  private disposed = false;

  private readonly onVisibilityChange = () => {
    if (document.hidden) {
      this.lastPerf = 0;
    } else if (this.playing) {
      this.lastPerf = performance.now();
    }
  };

  constructor(
    canvas: HTMLCanvasElement,
    transition: GachaTransitionInstance,
    hooks: TransitionBackdropHooks = {},
    options: TransitionPlayerOptions = {},
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Could not initialize 2D context for GachaTransitionRenderer');
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;
    this.transition = transition;
    this.hooks = hooks;
    this.options = {
      vfxFps: options.vfxFps ?? 30,
      loop: options.loop ?? false,
      holdIdle: options.holdIdle ?? true,
      onFrame: options.onFrame,
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  get time(): number {
    return this.currentTime;
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  setTransition(transition: GachaTransitionInstance, preserveTime = true): void {
    this.transition.dispose();
    this.transition = transition;
    this.lastRenderedQuantized = -1;
    if (!preserveTime) {
      this.currentTime = 0;
      this.completeFired = false;
      this.switchFired = false;
    }
    this.renderNow();
  }

  setResolution(width: number, height: number): void {
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.ctx.imageSmoothingEnabled = false;
    this.transition.resize(width, height);
    this.lastRenderedQuantized = -1;
    this.renderNow();
  }

  play(): void {
    if (this.disposed) return;
    if (this.currentTime >= this.transition.duration && !this.options.holdIdle) {
      this.currentTime = 0;
      this.completeFired = false;
      this.switchFired = false;
    }
    this.playing = true;
    this.lastPerf = performance.now();
    this.schedule();
  }

  pause(): void {
    this.playing = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  replay(): void {
    this.currentTime = 0;
    this.completeFired = false;
    this.switchFired = false;
    this.lastRenderedQuantized = -1;
    this.renderNow();
    this.play();
  }

  seek(timeSeconds: number): void {
    this.currentTime = Math.max(0, timeSeconds);
    this.lastRenderedQuantized = -1;
    this.renderNow();
  }

  /** Safely jump to completed state and invoke onComplete at most once. */
  skip(): void {
    this.currentTime = this.transition.duration;
    this.lastRenderedQuantized = -1;
    if (!this.switchFired) {
      this.switchFired = true;
      this.hooks.onSceneSwitch?.();
    }
    this.renderNow();
    if (!this.completeFired) {
      this.completeFired = true;
      this.hooks.onComplete?.();
    }
  }

  renderNow(): void {
    if (this.disposed) return;
    const fps = Math.max(1, this.options.vfxFps);
    const quantized = Math.floor(this.currentTime * fps) / fps;
    this.ctx.imageSmoothingEnabled = false;
    this.transition.renderAt(this.ctx, quantized, {
      ...this.hooks,
      onSceneSwitch: () => {
        if (!this.switchFired) {
          this.switchFired = true;
          this.hooks.onSceneSwitch?.();
        }
      },
    });
    this.lastRenderedQuantized = quantized;
    this.options.onFrame?.(this.currentTime, this.currentTime >= this.transition.duration);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.pause();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    this.transition.dispose();
  }

  private schedule(): void {
    if (this.rafId) return;
    this.rafId = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number) => {
    this.rafId = 0;
    if (!this.playing || this.disposed) return;
    if (typeof document !== 'undefined' && document.hidden) {
      this.lastPerf = 0;
      this.schedule();
      return;
    }

    const dt = this.lastPerf > 0 ? Math.min(0.1, (now - this.lastPerf) / 1000) : 0;
    this.lastPerf = now;
    this.currentTime += dt;

    const dur = this.transition.duration;
    if (this.currentTime >= dur) {
      if (this.options.loop) {
        this.currentTime %= dur;
        this.switchFired = false;
        this.completeFired = false;
      } else {
        if (!this.completeFired) {
          this.completeFired = true;
          this.hooks.onComplete?.();
        }
        if (!this.options.holdIdle) {
          this.currentTime = dur;
          this.playing = false;
        }
      }
    }

    const fps = Math.max(1, this.options.vfxFps);
    const quantized = Math.floor(this.currentTime * fps) / fps;
    if (quantized !== this.lastRenderedQuantized) {
      this.renderNow();
    } else {
      this.options.onFrame?.(this.currentTime, this.currentTime >= dur);
    }

    if (this.playing) {
      this.schedule();
    }
  };
}
