// Isolated development preview for the Cryomancer exclusive gacha transition ("Frozen Eternity").
// Uses real Lanternhood crypt altar + Cryomancer idle sprite assets without touching production gacha logic.

import roomUrl from '../assets/generated/crypt-room-empty-world.png';
import pedestalUrl from '../assets/crypt/props/lantern-pedestal.png';
import cryoIdleUrl from '../assets/characters/cryomancer/source/blender/out/cryomancer-preview-idle-4dir.png';
import {
  DEFAULT_CRYOMANCER_CONFIG,
  type CryomancerPhaseId,
  type CryomancerTransitionConfig,
} from '../src/vfx/gacha/cryomancer/cryomancerConfig';
import { CryomancerTransition } from '../src/vfx/gacha/cryomancer/cryomancerTransition';
import type { VfxQuality } from '../src/vfx/gacha/shared/particleSystem';
import { GachaTransitionRenderer } from '../src/vfx/gacha/shared/transitionRenderer';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

const ASPECT_PRESETS = {
  desktop: { w: 640, h: 360, cls: '' },
  tablet: { w: 480, h: 360, cls: 'tablet' },
  mobile: { w: 270, h: 480, cls: 'mobile' },
} as const;

type AspectKey = keyof typeof ASPECT_PRESETS;

const CRYO_IDLE_MS = [190, 155, 185, 155, 185, 155];
const CRYO_IDLE_TOTAL = CRYO_IDLE_MS.reduce((a, b) => a + b, 0);

function pickCryoIdleFrame(elapsedSec: number): number {
  let ms = ((elapsedSec * 1000) % CRYO_IDLE_TOTAL + CRYO_IDLE_TOTAL) % CRYO_IDLE_TOTAL;
  for (let i = 0; i < CRYO_IDLE_MS.length; i++) {
    if (ms < CRYO_IDLE_MS[i]) return i;
    ms -= CRYO_IDLE_MS[i];
  }
  return 0;
}

interface SliderSpec {
  key: keyof CryomancerTransitionConfig;
  label: string;
  min: number;
  max: number;
  step: number;
}

const SLIDER_SPECS: readonly SliderSpec[] = [
  { key: 'totalDuration', label: 'Total duration (s)', min: 3.0, max: 10.0, step: 0.1 },
  { key: 'frostGrowthSpeed', label: 'Frost growth speed', min: 0.6, max: 1.6, step: 0.05 },
  { key: 'frostBranchDensity', label: 'Frost branch density', min: 0.4, max: 1.8, step: 0.1 },
  { key: 'iceThickness', label: 'Ice thickness', min: 0.5, max: 1.8, step: 0.1 },
  { key: 'snowflakeSize', label: 'Snowflake size', min: 0.6, max: 1.4, step: 0.05 },
  { key: 'snowflakeConstructionSpeed', label: 'Snowflake build speed', min: 0.6, max: 1.6, step: 0.05 },
  { key: 'crackDensity', label: 'Crack density', min: 0.5, max: 1.8, step: 0.1 },
  { key: 'largeShardCount', label: 'Large shard count', min: 14, max: 60, step: 2 },
  { key: 'smallShardCount', label: 'Small shard count', min: 20, max: 140, step: 4 },
  { key: 'fragmentVelocity', label: 'Fragment velocity', min: 0.5, max: 1.8, step: 0.05 },
  { key: 'fragmentGravity', label: 'Fragment gravity', min: 80, max: 560, step: 20 },
  { key: 'cameraShakeIntensity', label: 'Camera shake', min: 0, max: 12, step: 0.5 },
  { key: 'cameraZoomIntensity', label: 'Camera zoom', min: 0, max: 0.2, step: 0.01 },
  { key: 'snowParticleDensity', label: 'Snow density', min: 0.2, max: 2.0, step: 0.1 },
  { key: 'mistOpacity', label: 'Mist opacity', min: 0, max: 1.0, step: 0.05 },
  { key: 'glowIntensity', label: 'Glow intensity', min: 0.2, max: 1.6, step: 0.05 },
];

async function main(): Promise<void> {
  const [roomImg, pedImg, cryoImg] = await Promise.all([
    loadImage(roomUrl),
    loadImage(pedestalUrl),
    loadImage(cryoIdleUrl),
  ]);

  const stageWrap = document.getElementById('stage-wrap')!;
  const canvas = document.getElementById('vfx-canvas') as HTMLCanvasElement;
  const nameplate = document.getElementById('nameplate')!;
  const quoteEl = document.getElementById('reveal-quote')!;
  const btnPlay = document.getElementById('btn-play') as HTMLButtonElement;
  const btnReplay = document.getElementById('btn-replay') as HTMLButtonElement;
  const btnSkip = document.getElementById('btn-skip') as HTMLButtonElement;
  const scrubber = document.getElementById('scrubber') as HTMLInputElement;
  const timeReadout = document.getElementById('time-readout')!;
  const phasePills = document.getElementById('phase-pills')!;
  const stPhase = document.getElementById('st-phase')!;
  const stFrost = document.getElementById('st-frost')!;
  const stShards = document.getElementById('st-shards')!;
  const stScene = document.getElementById('st-scene')!;
  const inpSeed = document.getElementById('inp-seed') as HTMLInputElement;
  const btnRandSeed = document.getElementById('btn-rand-seed') as HTMLButtonElement;
  const selQuality = document.getElementById('sel-quality') as HTMLSelectElement;
  const chkReduced = document.getElementById('chk-reduced') as HTMLInputElement;
  const chkLoop = document.getElementById('chk-loop') as HTMLInputElement;
  const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
  const slidersHost = document.getElementById('sliders')!;

  const cfg: CryomancerTransitionConfig = {
    ...DEFAULT_CRYOMANCER_CONFIG,
    phaseDurations: { ...DEFAULT_CRYOMANCER_CONFIG.phaseDurations },
    palette: { ...DEFAULT_CRYOMANCER_CONFIG.palette },
  };
  chkReduced.checked = matchMedia('(prefers-reduced-motion: reduce)').matches;
  cfg.reducedMotion = chkReduced.checked;

  const transition = new CryomancerTransition(640, 360, cfg);

  const hooks = {
    // Layer 1: Existing Lantern Rite crypt altar summoning scene
    drawSummonScene: (ctx: CanvasRenderingContext2D, w: number, h: number, time: number) => {
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#07080d';
      ctx.fillRect(0, 0, w, h);
      // Draw crypt room centered
      const rx = Math.round((w - roomImg.width) * 0.5);
      const ry = Math.round((h - roomImg.height) * 0.5 + 10);
      ctx.drawImage(roomImg, rx, ry);

      // Warm golden lantern pedestal glow (makes the transition to absolute cold dramatic)
      const pedW = Math.round(Math.min(w, h) * 0.24);
      const pedH = Math.round(pedW * (887 / 560));
      const px = Math.round(w * 0.5 - pedW * 0.5);
      const py = Math.round(h * 0.58 - pedH * 0.72);
      ctx.drawImage(pedImg, 600, 0, 560, 887, px, py, pedW, pedH);

      // Warm flickering lantern halo before winter arrives
      const flicker = 0.85 + 0.15 * Math.sin(time * 9.5);
      const grad = ctx.createRadialGradient(
        w * 0.5,
        py + pedH * 0.34,
        4,
        w * 0.5,
        py + pedH * 0.34,
        pedW * 1.4,
      );
      grad.addColorStop(0, `rgba(255, 214, 118, ${0.42 * flicker})`);
      grad.addColorStop(1, 'rgba(255, 160, 60, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
    // Layer 5: Real Cryomancer idle sprite (SE facing, 64x64, anchor [32, 53])
    drawCharacter: (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      scale: number,
      time: number,
    ) => {
      const frame = pickCryoIdleFrame(time);
      const fw = 64;
      const fh = 64;
      const dw = fw * scale;
      const dh = fh * scale;
      const dx = Math.round(cx - 32 * scale);
      const dy = Math.round(cy - 53 * scale);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(cryoImg, frame * fw, 0, fw, fh, dx, dy, dw, dh);
    },
  };

  let pillButtons: HTMLButtonElement[] = [];

  function rebuildPhasePills(): void {
    const phases = transition.getTimeline().phases;
    phasePills.innerHTML = '';
    pillButtons = phases.map((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'phase-pill';
      b.textContent = p.label;
      b.dataset.phase = p.id;
      b.addEventListener('click', () => {
        // Jump slightly past the midpoint of the selected phase to inspect it clearly
        const target = p.start + p.duration * 0.62;
        renderer.pause();
        renderer.seek(target);
        syncPlayButton();
      });
      phasePills.append(b);
      return b;
    });
  }

  function updateHud(time: number): void {
    const info = transition.inspectAt(time);
    const dur = transition.duration;
    scrubber.max = String(dur);
    scrubber.value = String(Math.min(time, dur));
    timeReadout.textContent = `${Math.min(time, dur).toFixed(2)}s / ${dur.toFixed(2)}s`;
    stPhase.textContent = `${info.sample.phase.label} (${Math.round(info.sample.phaseProgress * 100)}%)`;
    stFrost.textContent = `${Math.round(info.frostCoverageApprox * 100)}%`;
    stShards.textContent = String(info.shardCount);
    stScene.textContent = info.sceneSwitched ? 'Cryomancer Reveal' : 'Summon Altar';

    for (const b of pillButtons) {
      b.classList.toggle('current', b.dataset.phase === info.sample.phase.id);
    }

    // Layer 11: Show Lanternhood nameplate & quote during Phase 7 (Cryomancer Manifestation)
    const showUi = info.sample.phase.id === 'manifestation' && info.sample.phaseProgress >= 0.18;
    nameplate.classList.toggle('show', showUi);
    quoteEl.classList.toggle('show', showUi);
    btnSkip.hidden = info.sample.completed;
  }

  const renderer = new GachaTransitionRenderer(canvas, transition, hooks, {
    vfxFps: 30,
    loop: false,
    holdIdle: true,
    onFrame: (time) => updateHud(time),
  });

  function syncPlayButton(): void {
    btnPlay.textContent = renderer.isPlaying ? 'Pause' : 'Play';
  }

  // Build parameter sliders
  const sliderInputs = new Map<keyof CryomancerTransitionConfig, { input: HTMLInputElement; val: HTMLElement }>();
  for (const spec of SLIDER_SPECS) {
    const row = document.createElement('div');
    row.className = 'ctrl-row';
    const label = document.createElement('label');
    const valSpan = document.createElement('span');
    valSpan.textContent = String(cfg[spec.key]);
    label.textContent = spec.label;
    label.append(valSpan);
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(spec.min);
    input.max = String(spec.max);
    input.step = String(spec.step);
    input.value = String(cfg[spec.key]);
    input.addEventListener('input', () => {
      const v = Number(input.value);
      (cfg as unknown as Record<string, unknown>)[spec.key] = v;
      valSpan.textContent = spec.step < 1 ? v.toFixed(2) : String(v);
      transition.updateConfig(cfg);
      rebuildPhasePills();
      renderer.renderNow();
    });
    row.append(label, input);
    slidersHost.append(row);
    sliderInputs.set(spec.key, { input, val: valSpan });
  }

  // Aspect ratio switching
  const aspectButtons: Record<AspectKey, HTMLButtonElement> = {
    desktop: document.getElementById('btn-aspect-desktop') as HTMLButtonElement,
    tablet: document.getElementById('btn-aspect-tablet') as HTMLButtonElement,
    mobile: document.getElementById('btn-aspect-mobile') as HTMLButtonElement,
  };
  function setAspect(key: AspectKey): void {
    const preset = ASPECT_PRESETS[key];
    stageWrap.className = `stage-wrap ${preset.cls}`.trim();
    for (const [k, btn] of Object.entries(aspectButtons)) {
      btn.classList.toggle('active', k === key);
    }
    renderer.setResolution(preset.w, preset.h);
  }
  aspectButtons.desktop.addEventListener('click', () => setAspect('desktop'));
  aspectButtons.tablet.addEventListener('click', () => setAspect('tablet'));
  aspectButtons.mobile.addEventListener('click', () => setAspect('mobile'));

  // Transport controls
  btnPlay.addEventListener('click', () => {
    if (renderer.isPlaying) renderer.pause();
    else renderer.play();
    syncPlayButton();
  });
  btnReplay.addEventListener('click', () => {
    renderer.replay();
    syncPlayButton();
  });
  btnSkip.addEventListener('click', () => {
    renderer.skip();
    syncPlayButton();
  });
  scrubber.addEventListener('input', () => {
    renderer.pause();
    renderer.seek(Number(scrubber.value));
    syncPlayButton();
  });

  // Seed, quality, reduced-motion, loop, reset
  const applySeed = (s: number) => {
    cfg.seed = s | 0;
    inpSeed.value = String(cfg.seed);
    transition.updateConfig(cfg);
    renderer.renderNow();
  };
  inpSeed.addEventListener('change', () => applySeed(Number(inpSeed.value) || 1));
  btnRandSeed.addEventListener('click', () => applySeed(Math.floor(Math.random() * 900000) + 10000));
  selQuality.addEventListener('change', () => {
    cfg.quality = selQuality.value as VfxQuality;
    transition.updateConfig(cfg);
    renderer.renderNow();
  });
  chkReduced.addEventListener('change', () => {
    cfg.reducedMotion = chkReduced.checked;
    transition.updateConfig(cfg);
    renderer.renderNow();
  });
  chkLoop.addEventListener('change', () => {
    // Recreate player loop flag by seeking/replaying cleanly
    (renderer as unknown as { options: { loop: boolean } }).options.loop = chkLoop.checked;
  });
  btnReset.addEventListener('click', () => {
    Object.assign(cfg, DEFAULT_CRYOMANCER_CONFIG, {
      phaseDurations: { ...DEFAULT_CRYOMANCER_CONFIG.phaseDurations },
      palette: { ...DEFAULT_CRYOMANCER_CONFIG.palette },
    });
    inpSeed.value = String(cfg.seed);
    selQuality.value = cfg.quality;
    chkReduced.checked = cfg.reducedMotion;
    for (const spec of SLIDER_SPECS) {
      const entry = sliderInputs.get(spec.key)!;
      entry.input.value = String(cfg[spec.key]);
      entry.val.textContent = String(cfg[spec.key]);
    }
    transition.updateConfig(cfg);
    rebuildPhasePills();
    renderer.replay();
    syncPlayButton();
  });

  rebuildPhasePills();
  renderer.play();
  syncPlayButton();

  // Inspection handle for automated browser QA
  (window as unknown as Record<string, unknown>).__cryoPreview = {
    seek: (t: number) => {
      renderer.pause();
      renderer.seek(t);
      syncPlayButton();
    },
    jumpPhase: (id: CryomancerPhaseId, frac = 0.6) => {
      const p = transition.getTimeline().getPhase(id);
      renderer.pause();
      renderer.seek(p.start + p.duration * frac);
      syncPlayButton();
    },
    setAspect,
    skip: () => renderer.skip(),
    replay: () => renderer.replay(),
    inspect: () => transition.inspectAt(renderer.time),
  };
}

main().catch((err) => {
  console.error(err);
});
