// Isolated development preview for Fencer's "Piercing Elegance" exclusive gacha transition.
// Uses Lanternhood's crypt altar and real Fencer spritesheets without touching production gacha.

import roomUrl from '../assets/generated/crypt-room-empty-world.png';
import pedestalUrl from '../assets/crypt/props/lantern-pedestal.png';
import fencerIdleUrl from '../assets/characters/fencer/source/blender/out/fencer-preview-idle-4dir.png';
import fencerEnGardeUrl from '../assets/characters/fencer/source/blender/out/fencer-preview-en-garde-4dir.png';
import fencerLungeUrl from '../assets/characters/fencer/source/blender/out/fencer-preview-piercing-lunge-4dir.png';
import fencerRiposteUrl from '../assets/characters/fencer/source/blender/out/fencer-preview-riposte-4dir.png';

import { GachaTransitionRenderer } from '../src/vfx/gacha/shared/transitionRenderer';
import type { VfxQuality } from '../src/vfx/gacha/shared/particleSystem';
import {
  DEFAULT_FENCER_CONFIG,
  DEFAULT_FENCER_LAYERS,
  FENCER_PHASES,
  FencerConfig,
  FencerLayerVisibility,
} from '../src/vfx/gacha/fencer/fencerConfig';
import { extractFencerSilhouetteMask } from '../src/vfx/gacha/fencer/precisionLunge';
import { FencerTransition } from '../src/vfx/gacha/fencer/fencerTransition';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

const canvas = document.getElementById('stage-canvas') as HTMLCanvasElement;
const btnPlay = document.getElementById('btn-play') as HTMLButtonElement;
const btnReplay = document.getElementById('btn-replay') as HTMLButtonElement;
const btnSkip = document.getElementById('btn-skip') as HTMLButtonElement;
const btnDesktop = document.getElementById('btn-desktop') as HTMLButtonElement;
const btnTablet = document.getElementById('btn-tablet') as HTMLButtonElement;
const btnMobile = document.getElementById('btn-mobile') as HTMLButtonElement;
const btnRandSeed = document.getElementById('btn-rand-seed') as HTMLButtonElement;
const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
const inpSeed = document.getElementById('inp-seed') as HTMLInputElement;
const selQuality = document.getElementById('sel-quality') as HTMLSelectElement;
const selThrust = document.getElementById('sel-thrust') as HTMLSelectElement;
const chkReduced = document.getElementById('chk-reduced') as HTMLInputElement;
const chkLoop = document.getElementById('chk-loop') as HTMLInputElement;
const chkDebug = document.getElementById('chk-debug') as HTMLInputElement;
const timeline = document.getElementById('timeline') as HTMLInputElement;
const timeReadout = document.getElementById('time-readout') as HTMLSpanElement;
const phaseStatus = document.getElementById('phase-status') as HTMLSpanElement;
const fanStatus = document.getElementById('fan-status') as HTMLSpanElement;
const sceneStatus = document.getElementById('scene-status') as HTMLSpanElement;
const phasePillsEl = document.getElementById('phase-pills') as HTMLDivElement;
const layersGridEl = document.getElementById('layers-grid') as HTMLDivElement;
const slidersColEl = document.getElementById('sliders-col') as HTMLDivElement;
const resultBanner = document.getElementById('result-banner') as HTMLDivElement;

let roomImg: HTMLImageElement | null = null;
let pedestalImg: HTMLImageElement | null = null;
let fencerImg: HTMLImageElement | null = null;

Promise.allSettled([
  loadImage(roomUrl),
  loadImage(pedestalUrl),
  loadImage(fencerIdleUrl),
  loadImage(fencerEnGardeUrl),
  loadImage(fencerLungeUrl),
  loadImage(fencerRiposteUrl),
]).then(([roomRes, pedRes, idleRes, guardRes, lungeRes, ripRes]) => {
  if (roomRes.status === 'fulfilled') roomImg = roomRes.value;
  if (pedRes.status === 'fulfilled') pedestalImg = pedRes.value;
  if (idleRes.status === 'fulfilled') fencerImg = idleRes.value;
  if (guardRes.status === 'fulfilled') {
    const m = extractFencerSilhouetteMask(guardRes.value, 96, 96, 0, 0, 48, 70);
    if (m) transition.setSilhouetteMasks({ enGarde: m });
  }
  if (lungeRes.status === 'fulfilled') {
    const m = extractFencerSilhouetteMask(lungeRes.value, 96, 96, 2, 0, 48, 70);
    if (m) transition.setSilhouetteMasks({ lunge: m });
  }
  if (ripRes.status === 'fulfilled') {
    const m = extractFencerSilhouetteMask(ripRes.value, 96, 96, 2, 0, 48, 70);
    if (m) transition.setSilhouetteMasks({ riposte: m });
  }
  renderer.renderNow();
});

const prefersReduced =
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
chkReduced.checked = Boolean(prefersReduced);

const transition = new FencerTransition(640, 360, {
  reducedMotion: chkReduced.checked,
});

const hooks = {
  drawSummonScene(ctx: CanvasRenderingContext2D, w: number, h: number, time: number) {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#07080d';
    ctx.fillRect(0, 0, w, h);
    if (roomImg) {
      const rx = Math.round((w - roomImg.width) * 0.5);
      const ry = Math.round((h - roomImg.height) * 0.5 + 10);
      ctx.drawImage(roomImg, rx, ry);
    }
    if (pedestalImg) {
      const pedW = Math.round(Math.min(w, h) * 0.24);
      const pedH = Math.round(pedW * (887 / 560));
      const px = Math.round(w * 0.5 - pedW * 0.5);
      const py = Math.round(h * 0.58 - pedH * 0.72);
      ctx.drawImage(pedestalImg, 600, 0, 560, 887, px, py, pedW, pedH);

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
  drawCharacter(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    scale: number,
    time: number,
  ) {
    // Fencer preview idle sheet: 96x96 per frame, groundAnchor (48, 70), row 0 = SE
    if (!fencerImg) return;
    const fw = 96;
    const fh = 96;
    const anchorX = 48;
    const anchorY = 70;
    const frameCount = Math.max(1, Math.floor(fencerImg.width / fw));
    const frame = Math.floor(time * 6) % frameCount;
    const dw = Math.round(fw * scale);
    const dh = Math.round(fh * scale);
    const dx = Math.round(cx - anchorX * scale);
    const dy = Math.round(cy - anchorY * scale);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(fencerImg, frame * fw, 0, fw, fh, dx, dy, dw, dh);
    ctx.restore();
  },
};

function syncHud(time: number): void {
  const dur = transition.duration;
  const clamped = Math.min(dur, time);
  timeline.max = dur.toFixed(2);
  timeline.value = clamped.toFixed(2);
  timeReadout.textContent = `${clamped.toFixed(2)}s / ${dur.toFixed(2)}s`;
  phaseStatus.textContent = `Phase: ${transition.lastPhaseLabel}`;
  fanStatus.textContent = `Fan Cover: ${Math.round(transition.lastFanCoverage * 100)}%`;
  sceneStatus.textContent = `Scene: ${transition.lastSceneSwitched ? 'Dueling Salon' : 'Summon Altar'}`;

  const revealStart = transition.getConfig().phases[6]?.start ?? 3.9;
  resultBanner.classList.toggle('visible', time >= revealStart - 0.12);

  const pills = phasePillsEl.querySelectorAll<HTMLButtonElement>('.phase-pill');
  const phases = transition.getConfig().phases;
  pills.forEach((pill, i) => {
    const ph = phases[i];
    if (!ph) return;
    const active = time >= ph.start && (i === phases.length - 1 ? true : time < ph.end);
    pill.classList.toggle('active', active);
  });
}

const renderer = new GachaTransitionRenderer(canvas, transition, hooks, {
  vfxFps: 30,
  loop: false,
  holdIdle: true,
  onFrame: (time, completed) => {
    syncHud(time);
    if (completed && chkLoop.checked && renderer.isPlaying) {
      renderer.replay();
    }
  },
});

for (const ph of FENCER_PHASES) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'phase-pill';
  btn.textContent = ph.label;
  btn.addEventListener('click', () => {
    const currentPhases = transition.getConfig().phases;
    const match = currentPhases.find((p) => p.id === ph.id) ?? ph;
    const targetT = match.start + (match.end - match.start) * 0.5;
    renderer.pause();
    btnPlay.textContent = 'Play';
    renderer.seek(targetT);
  });
  phasePillsEl.appendChild(btn);
}

const LAYER_LABELS: [keyof FencerLayerVisibility, string][] = [
  ['summonScene', 'Summon Scene'],
  ['atmosphere', 'Navy Atmo'],
  ['duelistSeal', 'Duelist Seal'],
  ['rapier', 'Rapier Salute'],
  ['silhouettes', 'Fencer Lunges'],
  ['thrusts', 'Precision Thrusts'],
  ['punctures', 'Punctures'],
  ['connections', 'Triangle Crest'],
  ['riposte', 'Final Riposte'],
  ['fanReveal', 'Fan Flourish'],
  ['fencerAura', 'Salon Aura'],
  ['fencerSprite', 'Fencer Sprite'],
];

const layerCheckboxes = new Map<keyof FencerLayerVisibility, HTMLInputElement>();
for (const [key, label] of LAYER_LABELS) {
  const wrap = document.createElement('label');
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.checked = DEFAULT_FENCER_LAYERS[key];
  cb.addEventListener('change', () => {
    transition.updateConfig({
      layers: { ...transition.getConfig().layers, [key]: cb.checked },
    });
    renderer.renderNow();
  });
  wrap.append(cb, document.createTextNode(label));
  layersGridEl.appendChild(wrap);
  layerCheckboxes.set(key, cb);
}

interface SliderDef {
  key: keyof FencerConfig;
  label: string;
  min: number;
  max: number;
  step: number;
}

const SLIDERS: SliderDef[] = [
  { key: 'duration', label: 'Total duration (s)', min: 2.5, max: 8.0, step: 0.1 },
  { key: 'sealScale', label: 'Duelist seal size', min: 0.6, max: 1.5, step: 0.05 },
  { key: 'rapierScale', label: 'Rapier scale', min: 0.6, max: 1.5, step: 0.05 },
  { key: 'lungeSpeed', label: 'Lunge speed', min: 0.5, max: 2.0, step: 0.05 },
  { key: 'thrustTrailLength', label: 'Thrust trail', min: 0.5, max: 1.8, step: 0.05 },
  { key: 'punctureRadius', label: 'Puncture size', min: 0.6, max: 1.8, step: 0.1 },
  { key: 'connectionSpeed', label: 'Connection speed', min: 0.5, max: 2.0, step: 0.1 },
  { key: 'riposteIntensity', label: 'Riposte glow', min: 0.5, max: 1.8, step: 0.1 },
  { key: 'fanSectionCount', label: 'Fan sections', min: 8, max: 18, step: 2 },
  { key: 'fanOpenAngle', label: 'Fan fold angle', min: 0.3, max: 1.8, step: 0.1 },
  { key: 'fanOpenSpeed', label: 'Fan open speed', min: 0.6, max: 1.6, step: 0.05 },
  { key: 'edgeBrightness', label: 'Edge silver glow', min: 0.4, max: 1.8, step: 0.1 },
  { key: 'cameraMove', label: 'Camera movement', min: 0, max: 2.0, step: 0.1 },
  { key: 'ambientDensity', label: 'Ambient motes', min: 0.2, max: 1.8, step: 0.1 },
];

const sliderInputs = new Map<keyof FencerConfig, { input: HTMLInputElement; val: HTMLSpanElement }>();
for (const def of SLIDERS) {
  const row = document.createElement('div');
  row.className = 'control';
  const head = document.createElement('div');
  head.className = 'control-head';
  const name = document.createElement('span');
  name.textContent = def.label;
  const val = document.createElement('span');
  val.textContent = String(DEFAULT_FENCER_CONFIG[def.key]);
  head.append(name, val);

  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(def.min);
  input.max = String(def.max);
  input.step = String(def.step);
  input.value = String(DEFAULT_FENCER_CONFIG[def.key]);
  input.addEventListener('input', () => {
    const n = Number(input.value);
    val.textContent = String(n);
    transition.updateConfig({ [def.key]: n } as Partial<FencerConfig>);
    renderer.renderNow();
  });

  row.append(head, input);
  slidersColEl.appendChild(row);
  sliderInputs.set(def.key, { input, val });
}

function setViewport(mode: 'desktop' | 'tablet' | 'mobile'): void {
  btnDesktop.classList.toggle('active', mode === 'desktop');
  btnTablet.classList.toggle('active', mode === 'tablet');
  btnMobile.classList.toggle('active', mode === 'mobile');
  canvas.classList.toggle('portrait', mode === 'mobile');
  canvas.classList.toggle('tablet', mode === 'tablet');

  if (mode === 'desktop') renderer.setResolution(640, 360);
  else if (mode === 'tablet') renderer.setResolution(512, 384);
  else renderer.setResolution(360, 640);
}

btnPlay.addEventListener('click', () => {
  if (renderer.isPlaying) {
    renderer.pause();
    btnPlay.textContent = 'Play';
  } else {
    renderer.play();
    btnPlay.textContent = 'Pause';
  }
});

btnReplay.addEventListener('click', () => {
  renderer.replay();
  btnPlay.textContent = 'Pause';
});

btnSkip.addEventListener('click', () => {
  renderer.skip();
  btnPlay.textContent = 'Play';
});

btnDesktop.addEventListener('click', () => setViewport('desktop'));
btnTablet.addEventListener('click', () => setViewport('tablet'));
btnMobile.addEventListener('click', () => setViewport('mobile'));

timeline.addEventListener('input', () => {
  renderer.pause();
  btnPlay.textContent = 'Play';
  renderer.seek(Number(timeline.value));
});

inpSeed.addEventListener('change', () => {
  transition.updateConfig({ seed: Number(inpSeed.value) || 52917 });
  renderer.renderNow();
});

btnRandSeed.addEventListener('click', () => {
  const s = Math.floor(Math.random() * 999999);
  inpSeed.value = String(s);
  transition.updateConfig({ seed: s });
  renderer.renderNow();
});

selQuality.addEventListener('change', () => {
  transition.updateConfig({ quality: selQuality.value as VfxQuality });
  renderer.renderNow();
});

selThrust.addEventListener('change', () => {
  transition.updateConfig({ testThrustIndex: Number(selThrust.value) || 0 });
  renderer.renderNow();
});

chkReduced.addEventListener('change', () => {
  transition.updateConfig({ reducedMotion: chkReduced.checked });
  renderer.renderNow();
});

chkLoop.addEventListener('change', () => {
  if (chkLoop.checked && renderer.time >= transition.duration) {
    renderer.replay();
    btnPlay.textContent = 'Pause';
  }
});

chkDebug.addEventListener('change', () => {
  transition.updateConfig({ debugOverlay: chkDebug.checked });
  renderer.renderNow();
});

btnReset.addEventListener('click', () => {
  inpSeed.value = String(DEFAULT_FENCER_CONFIG.seed);
  selQuality.value = DEFAULT_FENCER_CONFIG.quality;
  selThrust.value = '0';
  chkReduced.checked = false;
  chkDebug.checked = false;
  transition.updateConfig({ ...DEFAULT_FENCER_CONFIG, layers: { ...DEFAULT_FENCER_LAYERS } });
  for (const [k, cb] of layerCheckboxes) cb.checked = DEFAULT_FENCER_LAYERS[k];
  for (const [k, pair] of sliderInputs) {
    pair.input.value = String(DEFAULT_FENCER_CONFIG[k]);
    pair.val.textContent = String(DEFAULT_FENCER_CONFIG[k]);
  }
  renderer.renderNow();
});

renderer.play();
