export type GameCursorState = 'default' | 'hover' | 'pressed' | 'attack' | 'pan' | 'disabled';

/**
 * Updates the active pixel cursor state on the Phaser canvas for PC mouse users.
 * CSS `@media (pointer: fine)` maps `data-cursor` to the sliced 32x32 cursor assets.
 */
export function setCanvasCursor(canvas: HTMLCanvasElement | null | undefined, state: GameCursorState): void {
  if (!canvas) return;
  if (canvas.dataset.cursor !== state) {
    canvas.dataset.cursor = state;
  }
}
