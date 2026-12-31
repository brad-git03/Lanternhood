// Isolated development preview for the Reaper exclusive gacha transition ("Eclipse of Oblivion").
// Uses Lanternhood's real crypt altar and Reaper idle sprite assets without touching production gacha.

import roomUrl from '../assets/generated/crypt-room-empty-world.png';
import pedestalUrl from '../assets/crypt/props/lantern-pedestal.png';
import reaperIdleUrl from '../assets/characters/reaper/source/blender/out/reaper-preview-idle-4dir.png';
import {
  DEFAULT_REAPER_CONFIG,
  DEFAULT_REAPER_LAYERS,
  type ReaperLayerVisibility,
  type ReaperPhaseId,
  type ReaperTransitionConfig,
} from '../src/vfx/gacha/reaper/reaperConfig';
import { ReaperTransition } from '../src/vfx/gacha/reaper/reaperTransition';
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

const REAPER_IDLE_MS = [200, 150, 190, 150, 190, 150];
const REAPER_IDLE_TOTAL = REAPER_IDLE_MS.reduce((a, b) => a + b, 0);

function pickReaperIdleFrame(elapsedSec: number): number {
  let ms = ((elapsedSec * 1000) % REAPER_IDLE_TOTAL + REAPER_IDLE_TOTAL) % REAPER_IDLE_TOTAL;
  for (let i = 0; i < REAPER_IDLE_MS.length; i++) {
    if (ms < REAPER_IDLE_MS[i]) return i;
    ms -= REAPER_IDLE_MS[i];
  }
  return 0;
}

interface SliderSpec {
  key: keyof ReaperTransitionConfig;
  label: string;
  min: number;
  max: number;
  step: number;
}

const SLIDER_SPECS: readonly SliderSpec[] = [
  { key: 'totalDuration', label: 'Total duration (s)', min: 3.0, max: 10.0, step: 0.1 },
  { key: 'eclipseSize', label: 'Eclipse size', min: 0.5, max: 1.5, step: 0.05 },
  { key: 'eclipseGrowthSpeed', label: 'Eclipse growth speed', min: 0.5, max: 1.8, step: 0.05 },
  { key: 'coronaIntensity', label: 'Corona intensity', min: 0.2, max: 1.8, step: 0.05 },
  { key: 'gravityStrength', label: 'Gravity attraction', min: 0.2, max: 2.0, step: 0.05 },
  { key: 'particleCount', label: 'Gravity particles', min: 20, max: 200, step: 10 },
  { key: 'orbitalSpeed', label: 'Orbital speed', min: 0.2, max: 2.0, step: 0.05 },
  { key: 'scytheSize', label: 'Scythe size', min: 0.6, max: 1.5, step: 0.05 },
  { key: 'scytheManifestSpeed', label: 'Scythe build speed', min: 0.6, max: 1.8, step: 0.05 },
  { key: 'scytheAttackAngle', label: 'Scythe angle (rad)', min: -1.2, max: 0.2, step: 0.05 },
  { key: 'slashCurvature', label: 'Slash curvature', min: 0.2, max: 1.8, step: 0.05 },
  { key: 'slashThickness', label: 'Slash thickness', min: 0.5, max: 1.8, step: 0.05 },
  { key: 'riftOpeningSpeed', label: 'Rift opening speed', min: 0.6, max: 1.6, step: 0.05 },
  { key: 'riftEdgeIrregularity', label: 'Rift irregularity', min: 0.2, max: 1.8, step: 0.05 },
  { key: 'disintegrationRate', label: 'Disintegration rate', min: 0.3, max: 1.8, step: 0.05 },
  { key: 'cameraZoom', label: 'Camera zoom', min: 0, max: 0.2, step: 0.01 },
  { key: 'cameraShake', label: 'Camera shake', min: 0, max: 12, step: 0.5 },
  { key: 'ambientAuraDensity', label: 'Ambient aura density', min: 0.2, max: 1.8, step: 0.05 },
];

const LAYER_LABELS: readonly [keyof ReaperLayerVisibility, string][] = [
  ['summonScene', 'Summon Scene'],
  ['lightExtinction', 'Light Extinction'],
  ['eclipse', 'Black Eclipse'],
  ['gravityParticles', 'Gravity Particles'],
  ['spectralScythe', 'Spectral Scythe'],
  ['crescentSlash', 'Crescent Slash'],
  ['dimensionalRupture', 'Rupture Mask'],
  ['shadowDisintegration', 'Disintegration'],
  ['reaperAura', 'Reaper Aura'],
  ['character', 'Reaper Sprite'],
];

async function main(): Promise<void> {
  const [roomImg, pedImg, reaperImg] = await Promise.all([
    loadImage(roomUrl),
    loadImage(pedestalUrl),
    loadImage(reaperIdleUrl),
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
  const stDark = document.getElementById('st-dark')!;
  const stEclipse = document.getElementById('st-eclipse')!;
  const stScene = document.getElementById('st-scene')!;
  const inpSeed = document.getElementById('inp-seed') as HTMLInputElement;
  const btnRandSeed = document.getElementById('btn-rand-seed') as HTMLButtonElement;
  const selQuality = document.getElementById('sel-quality') as HTMLSelectElement;
  const chkReduced = document.getElementById('chk-reduced') as HTMLInputElement;
  const chkLoop = document.getElementById('chk-loop') as HTMLInputElement;
  const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
  const slidersHost = document.getElementById('sliders')!;
  const layerHost = document.getElementById('layer-toggles')!;

  const cfg: ReaperTransitionConfig = {
    ...DEFAULT_REAPER_CONFIG,
    phaseDurations: { ...DEFAULT_REAPER_CONFIG.phaseDurations },
    palette: { ...DEFAULT_REAPER_CONFIG.palette },
    layers: { ...DEFAULT_REAPER_LAYERS },
  };
  chkReduced.checked = matchMedia('(prefers-reduced-motion: reduce)').matches;
  cfg.reducedMotion = chkReduced.checked;

  const transition = new ReaperTransition(640, 360, cfg);

  const hooks = {
    drawSummonScene: (ctx: CanvasRenderingContext2D, w: number, h: number, time: number) => {
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#07080d';
      ctx.fillRect(0, 0, w, h);
      const rx = Math.round((w - roomImg.width) * 0.5);
      const ry = Math.round((h - roomImg.height) * 0.5 + 10);
      ctx.drawImage(roomImg, rx, ry);

      const pedW = Math.round(Math.min(w, h) * 0.24);
      const pedH = Math.round(pedW * (887 / 560));
      const px = Math.round(w * 0.5 - pedW * 0.5);
      const py = Math.round(h * 0.58 - pedH * 0.72);
      ctx.drawImage(pedImg, 600, 0, 560, 887, px, py, pedW, pedH);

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
    },
    // Real Reaper idle sprite (SE facing, 88x88, anchor [44, 66])
    drawCharacter: (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      scale: number,
      time: number,
    ) => {
      const frame = pickReaperIdleFrame(time);
      const fw = 88;
      const fh = 88;
      const dw = fw * scale;
      const dh = fh * scale;
      const dx = Math.round(cx - 44 * scale);
      const dy = Math.round(cy - 66 * scale);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(reaperImg, frame * fw, 0, fw, fh, dx, dy, dw, dh);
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
        const target = p.start + p.duration * 0.6;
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
    stDark.textContent = `${Math.round(info.darknessLevel * 100)}%`;
    stEclipse.textContent = `${info.eclipseRadiusPx} px`;
    stScene.textContent = info.sceneSwitched ? 'Reaper Realm' : 'Summon Altar';

    for (const b of pillButtons) {
      b.classList.toggle('current', b.dataset.phase === info.sample.phase.id);
    }

    const showUi = info.sample.phase.id === 'manifestation' && info.sample.phaseProgress >= 0.22;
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

  // Layer visibility toggles
  const layerChecks = new Map<keyof ReaperLayerVisibility, HTMLInputElement>();
  for (const [key, label] of LAYER_LABELS) {
    const lbl = document.createElement('label');
    lbl.className = 'check-label';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = cfg.layers[key];
    cb.addEventListener('change', () => {
      cfg.layers[key] = cb.checked;
      transition.updateConfig(cfg);
      renderer.renderNow();
    });
    lbl.append(cb, document.createTextNode(label));
    layerHost.append(lbl);
    layerChecks.set(key, cb);
  }

  // Parameter sliders
  const sliderInputs = new Map<keyof ReaperTransitionConfig, { input: HTMLInputElement; val: HTMLElement }>();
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
    (renderer as unknown as { options: { loop: boolean } }).options.loop = chkLoop.checked;
  });
  btnReset.addEventListener('click', () => {
    Object.assign(cfg, DEFAULT_REAPER_CONFIG, {
      phaseDurations: { ...DEFAULT_REAPER_CONFIG.phaseDurations },
      palette: { ...DEFAULT_REAPER_CONFIG.palette },
      layers: { ...DEFAULT_REAPER_LAYERS },
    });
    inpSeed.value = String(cfg.seed);
    selQuality.value = cfg.quality;
    chkReduced.checked = cfg.reducedMotion;
    for (const [k, cb] of layerChecks.entries()) cb.checked = cfg.layers[k];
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

  (window as unknown as Record<string, unknown>).__reaperPreview = {
    seek: (t: number) => {
      renderer.pause();
      renderer.seek(t);
      syncPlayButton();
    },
    jumpPhase: (id: ReaperPhaseId, frac = 0.6) => {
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
