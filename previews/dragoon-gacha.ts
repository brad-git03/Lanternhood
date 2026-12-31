// Isolated development preview for the Dragoon exclusive gacha transition ("Wrath of the Dragon").
// Uses Lanternhood's crypt altar and real 2-layer modular Dragoon idle sheets without touching production gacha.

import roomUrl from '../assets/generated/crypt-room-empty-world.png';
import pedestalUrl from '../assets/crypt/props/lantern-pedestal.png';
import dragBodyUrl from '../assets/characters/dragoon/modular/dragoon-body-idle-4dir.png';
import dragHalberdUrl from '../assets/characters/dragoon/modular/dragoon-hand-halberd-idle-4dir.png';
import {
  DEFAULT_DRAGOON_CONFIG,
  DEFAULT_DRAGOON_LAYERS,
  type DragoonLayerVisibility,
  type DragoonPhaseId,
  type DragoonTransitionConfig,
} from '../src/vfx/gacha/dragoon/dragoonConfig';
import { DragoonTransition } from '../src/vfx/gacha/dragoon/dragoonTransition';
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

const DRAG_IDLE_MS = [210, 190, 180, 220];
const DRAG_IDLE_TOTAL = DRAG_IDLE_MS.reduce((a, b) => a + b, 0);

function pickDragoonIdleFrame(elapsedSec: number): number {
  let ms = ((elapsedSec * 1000) % DRAG_IDLE_TOTAL + DRAG_IDLE_TOTAL) % DRAG_IDLE_TOTAL;
  for (let i = 0; i < DRAG_IDLE_MS.length; i++) {
    if (ms < DRAG_IDLE_MS[i]) return i;
    ms -= DRAG_IDLE_MS[i];
  }
  return 0;
}

interface SliderSpec {
  key: keyof DragoonTransitionConfig;
  label: string;
  min: number;
  max: number;
  step: number;
}

const SLIDER_SPECS: readonly SliderSpec[] = [
  { key: 'totalDuration', label: 'Total duration (s)', min: 3.0, max: 10.0, step: 0.1 },
  { key: 'eyeSize', label: 'Dragon eye size', min: 0.6, max: 1.4, step: 0.05 },
  { key: 'eyeAwakenSpeed', label: 'Eye awaken speed', min: 0.6, max: 1.6, step: 0.05 },
  { key: 'dragonScale', label: 'Dragon scale', min: 0.6, max: 1.5, step: 0.05 },
  { key: 'dragonFlightSpeed', label: 'Flight speed', min: 0.6, max: 1.5, step: 0.05 },
  { key: 'wingFlapSpeed', label: 'Wing flap speed', min: 0.5, max: 1.8, step: 0.05 },
  { key: 'tailIntensity', label: 'Tail intensity', min: 0.3, max: 1.8, step: 0.05 },
  { key: 'fireTrailThickness', label: 'Fire trail width', min: 0.5, max: 1.8, step: 0.05 },
  { key: 'transformSpeed', label: 'Transform speed', min: 0.6, max: 1.6, step: 0.05 },
  { key: 'convergenceIntensity', label: 'Convergence glow', min: 0.4, max: 1.8, step: 0.05 },
  { key: 'spearScale', label: 'Spear scale', min: 0.6, max: 1.5, step: 0.05 },
  { key: 'spearStartHeight', label: 'Spear height', min: 0.5, max: 1.5, step: 0.05 },
  { key: 'spearDescentAccel', label: 'Descent accel', min: 0.5, max: 1.8, step: 0.05 },
  { key: 'impactStrength', label: 'Impact strength', min: 0.4, max: 1.8, step: 0.05 },
  { key: 'fractureDensity', label: 'Fracture density', min: 0.5, max: 1.6, step: 0.1 },
  { key: 'shockwaveRadius', label: 'Shockwave radius', min: 0.6, max: 1.5, step: 0.05 },
  { key: 'roarDuration', label: 'Roar duration', min: 0.6, max: 1.6, step: 0.05 },
  { key: 'combustionSpeed', label: 'Combustion speed', min: 0.6, max: 1.6, step: 0.05 },
  { key: 'flameRevealSpeed', label: 'Burn-away speed', min: 0.6, max: 1.6, step: 0.05 },
  { key: 'emberDensity', label: 'Ember density', min: 0.3, max: 1.8, step: 0.1 },
  { key: 'smokeIntensity', label: 'Smoke intensity', min: 0, max: 1.0, step: 0.05 },
  { key: 'cameraMovement', label: 'Camera movement', min: 0, max: 1.6, step: 0.05 },
];

const LAYER_LABELS: readonly [keyof DragoonLayerVisibility, string][] = [
  ['summonScene', 'Summon Scene'],
  ['volcanicAtmo', 'Volcanic Atmo'],
  ['dragonEyes', 'Dragon Eyes'],
  ['spectralDragon', 'Spectral Dragon'],
  ['fireTrail', 'Fire Trail'],
  ['convergence', 'Convergence'],
  ['spectralSpear', 'Spectral Spear'],
  ['groundImpact', 'Ground Impact'],
  ['dragonRoar', 'Dragon Roar'],
  ['combustionMask', 'Combustion Mask'],
  ['dragoonAura', 'Dragoon Aura'],
  ['character', 'Dragoon Sprite'],
];

async function main(): Promise<void> {
  const [roomImg, pedImg, dragBody, dragHalberd] = await Promise.all([
    loadImage(roomUrl),
    loadImage(pedestalUrl),
    loadImage(dragBodyUrl),
    loadImage(dragHalberdUrl),
  ]);
  const dragLayers = [dragBody, dragHalberd];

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
  const stCombust = document.getElementById('st-combust')!;
  const stImpact = document.getElementById('st-impact')!;
  const stScene = document.getElementById('st-scene')!;
  const inpSeed = document.getElementById('inp-seed') as HTMLInputElement;
  const btnRandSeed = document.getElementById('btn-rand-seed') as HTMLButtonElement;
  const selQuality = document.getElementById('sel-quality') as HTMLSelectElement;
  const chkReduced = document.getElementById('chk-reduced') as HTMLInputElement;
  const chkLoop = document.getElementById('chk-loop') as HTMLInputElement;
  const chkDebug = document.getElementById('chk-debug') as HTMLInputElement;
  const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
  const slidersHost = document.getElementById('sliders')!;
  const layerHost = document.getElementById('layer-toggles')!;

  const cfg: DragoonTransitionConfig = {
    ...DEFAULT_DRAGOON_CONFIG,
    phaseDurations: { ...DEFAULT_DRAGOON_CONFIG.phaseDurations },
    palette: { ...DEFAULT_DRAGOON_CONFIG.palette },
    layers: { ...DEFAULT_DRAGOON_LAYERS },
  };
  chkReduced.checked = matchMedia('(prefers-reduced-motion: reduce)').matches;
  cfg.reducedMotion = chkReduced.checked;

  const transition = new DragoonTransition(640, 360, cfg);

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
    // Real 2-layer Dragoon idle sprite (SE facing, 112x96, anchor [56, 72])
    drawCharacter: (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      scale: number,
      time: number,
    ) => {
      const frame = pickDragoonIdleFrame(time);
      const fw = 112;
      const fh = 96;
      const dw = fw * scale;
      const dh = fh * scale;
      const dx = Math.round(cx - 56 * scale);
      const dy = Math.round(cy - 72 * scale);
      ctx.imageSmoothingEnabled = false;
      for (const layer of dragLayers) {
        ctx.drawImage(layer, frame * fw, 0, fw, fh, dx, dy, dw, dh);
      }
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
        const target = p.start + p.duration * 0.55;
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
    stCombust.textContent = `${Math.round(info.combustionCoverage * 100)}%`;
    stImpact.textContent = `${info.impactX}, ${info.impactY}`;
    stScene.textContent = info.sceneSwitched ? 'Volcanic Arena' : 'Summon Altar';

    for (const b of pillButtons) {
      b.classList.toggle('current', b.dataset.phase === info.sample.phase.id);
    }

    const showUi = info.sample.phase.id === 'manifestation' && info.sample.phaseProgress >= 0.3;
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

  chkDebug.addEventListener('change', () => {
    cfg.debugOverlay = chkDebug.checked;
    transition.updateConfig(cfg);
    renderer.renderNow();
  });

  const layerChecks = new Map<keyof DragoonLayerVisibility, HTMLInputElement>();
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

  const sliderInputs = new Map<keyof DragoonTransitionConfig, { input: HTMLInputElement; val: HTMLElement }>();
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
    Object.assign(cfg, DEFAULT_DRAGOON_CONFIG, {
      phaseDurations: { ...DEFAULT_DRAGOON_CONFIG.phaseDurations },
      palette: { ...DEFAULT_DRAGOON_CONFIG.palette },
      layers: { ...DEFAULT_DRAGOON_LAYERS },
    });
    inpSeed.value = String(cfg.seed);
    selQuality.value = cfg.quality;
    chkReduced.checked = cfg.reducedMotion;
    chkDebug.checked = cfg.debugOverlay;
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

  (window as unknown as Record<string, unknown>).__dragoonPreview = {
    seek: (t: number) => {
      renderer.pause();
      renderer.seek(t);
      syncPlayButton();
    },
    jumpPhase: (id: DragoonPhaseId, frac = 0.55) => {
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
