// Types for the parts of the vendored pixelfx core the game uses (see LICENSE.txt).
export interface FxFrame { readonly w: number; readonly h: number }
export interface Fx {
  readonly t: number;
  readonly options: Record<string, unknown> & { x?: number; y?: number };
  update(dt: number): void;
  draw(frame: FxFrame, layer?: 'back' | 'front'): void;
  stop(): void;
  done(): boolean;
}
export type FxModule = object;
export function createFrame(w: number, h: number, ox?: number, oy?: number): FxFrame;
export function clearFrame(frame: FxFrame): void;
export function createFx(mod: FxModule, options?: Record<string, unknown>): Fx;
export function composite(frame: FxFrame, out: Uint8ClampedArray, bg?: number | Uint32Array | null, lightK?: number): void;
