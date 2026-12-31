// Lazy-loaded catalog wiring all 11 exclusive PixelFX gacha transitions into production
// Class Box openings. Imported dynamically only when an exclusive class is rolled.

import roomUrl from '../../../assets/generated/crypt-room-empty-world.png';
import pedestalUrl from '../../../assets/crypt/props/lantern-pedestal.png';
import { GACHA_CLASS_BY_ID, type GachaClassArt } from '../../sim/gacha';
import { gachaArtUrl } from '../../game/summonRite';
import {
  GachaTransitionRenderer,
  createExclusiveTransition,
  type TransitionBackdropHooks,
} from './shared/transitionRenderer';

// Side-effect imports register all 11 exclusive transitions in the shared registry.
import './cryomancer/cryomancerTransition';
import './reaper/reaperTransition';
import './necromancer/necromancerTransition';
import './samurai/samuraiTransition';
import './dragoon/dragoonTransition';
import './gunner/gunnerTransition';
import './ninja/ninjaTransition';
import './crusader/crusaderTransition';
import './aegisSage/aegisSageTransition';
import './fencer/fencerTransition';
import './druid/druidTransition';

const EXTRA_EXCLUSIVE_ART: Readonly<Record<string, GachaClassArt>> = {
  cryomancer: {
    layers: ['characters/cryomancer/source/blender/out/cryomancer-preview-idle-4dir.png'],
    frame: [64, 64], anchor: [32, 53], idleMs: [180, 180, 180, 180, 180, 180],
  },
  necromancer: {
    layers: ['characters/necromancer/source/blender/out/necromancer-preview-idle-4dir.png'],
    frame: [64, 64], anchor: [32, 53], idleMs: [180, 180, 180, 180, 180, 180],
  },
  druid: {
    layers: ['characters/druid/source/blender/out/druid-preview-idle-4dir.png'],
    frame: [64, 64], anchor: [32, 53], idleMs: [180, 180, 180, 180, 180, 180],
  },
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

let sharedBackdropPromise: Promise<{ room: HTMLImageElement; ped: HTMLImageElement }> | null = null;
function loadSharedBackdrop() {
  sharedBackdropPromise ??= Promise.all([loadImage(roomUrl), loadImage(pedestalUrl)]).then(
    ([room, ped]) => ({ room, ped }),
  );
  return sharedBackdropPromise;
}

function pickFrameIndex(timeSec: number, idleMs: readonly number[], maxFrames: number): number {
  if (maxFrames <= 1) return 0;
  const total = idleMs.reduce((a, b) => a + b, 0) || maxFrames * 160;
  let ms = (Math.max(0, timeSec) * 1000) % total;
  for (let i = 0; i < idleMs.length; i++) {
    if (ms < idleMs[i]) return i % maxFrames;
    ms -= idleMs[i];
  }
  return 0;
}

export interface ExclusivePlaybackHandle {
  readonly running: boolean;
  skip(): void;
  dispose(): void;
}

export async function startExclusiveClassTransition(
  canvas: HTMLCanvasElement,
  classId: string,
  opts: {
    reducedMotion: boolean;
    onComplete: () => void;
  },
): Promise<ExclusivePlaybackHandle | null> {
  const isPortrait = typeof window !== 'undefined' && window.innerHeight > window.innerWidth * 1.15;
  const vw = isPortrait ? 360 : 640;
  const vh = isPortrait ? 640 : 360;

  const transition = createExclusiveTransition(classId, vw, vh, {
    reducedMotion: opts.reducedMotion,
  });
  if (!transition) return null;

  const art = GACHA_CLASS_BY_ID[classId]?.art ?? EXTRA_EXCLUSIVE_ART[classId];
  const layerUrls = (art?.layers ?? [])
    .map((p) => gachaArtUrl(p))
    .filter((u): u is string => Boolean(u));

  const [backdrop, ...spriteLayers] = await Promise.all([
    loadSharedBackdrop().catch(() => null),
    ...layerUrls.map((u) => loadImage(u).catch(() => null)),
  ]);
  const validSprites = spriteLayers.filter((im): im is HTMLImageElement => Boolean(im));

  const hooks: TransitionBackdropHooks = {
    drawSummonScene(ctx, w, h, time) {
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#07080d';
      ctx.fillRect(0, 0, w, h);
      if (backdrop) {
        const rx = Math.round((w - backdrop.room.width) * 0.5);
        const ry = Math.round((h - backdrop.room.height) * 0.5 + 10);
        ctx.drawImage(backdrop.room, rx, ry);

        const pedW = Math.round(Math.min(w, h) * 0.24);
        const pedH = Math.round(pedW * (887 / 560));
        const px = Math.round(w * 0.5 - pedW * 0.5);
        const py = Math.round(h * 0.58 - pedH * 0.72);
        ctx.drawImage(backdrop.ped, 600, 0, 560, 887, px, py, pedW, pedH);

        const flicker = 0.85 + 0.15 * Math.sin(time * 9.5);
        const grad = ctx.createRadialGradient(
          w * 0.5,
          py + pedH * 0.34,
          4,
          w * 0.5,
          py + pedH * 0.34,
          pedW * 1.45,
        );
        grad.addColorStop(0, `rgba(255, 214, 118, ${0.44 * flicker})`);
        grad.addColorStop(1, 'rgba(255, 160, 60, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }
    },
    drawCharacter(ctx, cx, cy, scale, time) {
      if (!art || validSprites.length === 0) return;
      const [fw, fh] = art.frame;
      const [ax, ay] = art.anchor;
      const maxFrames = Math.max(1, Math.floor(validSprites[0].width / fw));
      const frame = pickFrameIndex(time, art.idleMs, maxFrames);
      const dw = Math.round(fw * scale);
      const dh = Math.round(fh * scale);
      const dx = Math.round(cx - ax * scale);
      const dy = Math.round(cy - ay * scale);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      for (const img of validSprites) {
        ctx.drawImage(img, frame * fw, 0, fw, fh, dx, dy, dw, dh);
      }
      ctx.restore();
    },
  };

  let finished = false;
  const markDone = () => {
    if (finished) return;
    finished = true;
    opts.onComplete();
  };

  const renderer = new GachaTransitionRenderer(canvas, transition, hooks, {
    vfxFps: 30,
    loop: false,
    holdIdle: true,
    onFrame: (_t, completed) => {
      if (completed) markDone();
    },
  });
  renderer.setResolution(vw, vh);
  renderer.play();

  return {
    get running() {
      return !finished;
    },
    skip() {
      renderer.skip();
      markDone();
    },
    dispose() {
      renderer.dispose();
    },
  };
}
