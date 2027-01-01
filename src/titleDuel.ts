import Phaser from 'phaser';
import { OverworldScene } from './game/OverworldScene';
import { mountDuel } from './ui/duel';
import type { MapLoadingHandle } from './ui/mapLoading';

export function mountTitleDuel(mapLoading: MapLoadingHandle) {
  const app = document.getElementById('app')!;
  const stage = document.getElementById('stage')!;
  const host = document.getElementById('game')!;
  let renderer: { world: OverworldScene; game: Phaser.Game; ready: Promise<void>; resize: () => void; destroy: () => void } | undefined;

  function prepare() {
    if (renderer) return renderer.ready;
    let onReady: () => void;
    let cancel: () => void;
    const ready = new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('Arena assets took too long to load. Try Ready again.')), 60_000);
      onReady = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      cancel = () => {
        window.clearTimeout(timeout);
        reject(new Error('Arena loading was cancelled.'));
      };
    }).catch((error: unknown) => {
      if (renderer?.game === game) clearRenderer();
      throw error;
    });
    const world = new OverworldScene(() => onReady());
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host,
      width: Math.max(1, stage.clientWidth),
      height: Math.max(1, stage.clientHeight),
      pixelArt: true,
      roundPixels: true,
      backgroundColor: '#090b12',
      loader: { maxParallelDownloads: 64 },
      scale: { mode: Phaser.Scale.NONE },
      scene: [world],
    });
    const resize = () => {
      const scale = world.renderScale;
      const width = Math.max(1, Math.round(stage.clientWidth * scale));
      const height = Math.max(1, Math.round(stage.clientHeight * scale));
      game.scale.resize(width, height);
      world.resize(width, height);
      if (game.scale.zoom !== 1 / scale) game.scale.setZoom(1 / scale);
    };
    const observer = new ResizeObserver(() => { if (game.canvas) resize(); });
    observer.observe(stage);
    renderer = {
      world, game, ready, resize,
      destroy: () => {
        cancel();
        observer.disconnect();
        game.destroy(true);
      },
    };
    return ready;
  }

  function clearRenderer() {
    const previous = renderer;
    renderer = undefined;
    previous?.destroy();
  }

  function returnToTitle() {
    document.body.classList.remove('title-duel-playing');
    app.classList.remove('duel-playing');
    stage.classList.remove('overworld-stage');
    stage.removeAttribute('tabindex');
    stage.removeAttribute('aria-label');
    clearRenderer();
    document.getElementById('login-duel-btn')?.focus();
  }

  const duel = mountDuel({
    stage,
    world: {
      duelPoint: (x, y) => renderer?.world.duelPoint(x, y),
      duelAimOffset: (x, y) => renderer?.world.duelAimOffset(x, y),
      syncDuelArena: (frame) => renderer?.world.syncDuelArena(frame),
    },
    prepare,
    enter: async (settings, seed, entrants, side) => {
      await mapLoading.show('duel', 'Free for All Duel', async () => {
        await prepare();
        if (!renderer) throw new Error('Arena closed.');
        document.body.classList.add('title-duel-playing');
        app.classList.add('duel-playing');
        stage.classList.add('overworld-stage');
        stage.tabIndex = 0;
        stage.setAttribute('aria-label', 'Free for All Duel arena');
        renderer.resize();
        renderer.world.enterDuelArena(settings.theme, seed, entrants, side);
      }, { realProgress: true, initialStatus: 'Loading arena…' });
    },
    exit: returnToTitle,
    returnLabel: 'Return to Title',
  });
  return {
    open: duel.open,
    resume: duel.resume,
    destroy() {
      duel.destroy();
      clearRenderer();
    },
  };
}
