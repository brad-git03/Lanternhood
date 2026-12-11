import { elapseManuals, type ActiveManuals } from '../sim/manuals';
import type { ProgressionStore } from './save';

/** Real playing time, checkpointed in the existing save queue. No wall time is saved. */
export function createManualClock(store: ProgressionStore, canTick: () => boolean) {
  let elapsed = 0;
  let lastFrame: number | undefined;
  let saving: Promise<void> | undefined;

  const current = (): ActiveManuals => elapseManuals(store.state.manuals, Math.floor(elapsed));

  function checkpointElapsed(): Promise<void> {
    if (saving) return saving;
    const checkpoint = Math.floor(elapsed);
    if (checkpoint === 0) return Promise.resolve();

    saving = store.commit((p) => ({
      ok: true,
      state: { ...p, manuals: elapseManuals(p.manuals, checkpoint) },
    })).then(() => { elapsed -= checkpoint; }).finally(() => { saving = undefined; });
    return saving;
  }

  async function flush(): Promise<void> {
    do {
      await checkpointElapsed();
    } while (elapsed >= 1);
  }

  function pause(): void {
    lastFrame = undefined;
    if (elapsed >= 1 && !saving) void checkpointElapsed().catch(() => {});
  }

  function step(now: number): void {
    if (!canTick() || document.hidden || document.querySelector('dialog[open]')) {
      // Flush once on the transition. Failed checkpoints remain pending for retry.
      if (lastFrame !== undefined) pause();
      return;
    }
    if (lastFrame !== undefined && Object.keys(store.state.manuals).length > 0) {
      elapsed += Math.min(250, Math.max(0, now - lastFrame));
      if (!saving && elapsed >= 5_000) void checkpointElapsed().catch(() => {});
    }
    lastFrame = now;
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('pagehide', pause);
  // Background combat can continue behind menus at its normal reward rates.
  const activeForCombat = (): ActiveManuals => lastFrame === undefined ? {} : current();
  return { current, activeForCombat, flush, step, pause };
}
