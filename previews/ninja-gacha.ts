// Isolated development preview for Ninja's "Phantom Veil" exclusive gacha transition.
// Uses Lanternhood's crypt altar and real Ninja idle spritesheet without touching production gacha.

import roomUrl from '../assets/generated/crypt-room-empty-world.png';
import pedestalUrl from '../assets/crypt/props/lantern-pedestal.png';
import ninjaIdleUrl from '../assets/characters/ninja/source/blender/out/ninja-preview-idle-4dir.png';
import ninjaAttackUrl from '../assets/characters/ninja/source/blender/out/ninja-preview-attack-4dir.png';
import ninjaWalkUrl from '../assets/characters/ninja/source/blender/out/ninja-preview-walk-4dir.png';

import { GachaTransitionRenderer } from '../src/vfx/gacha/shared/transitionRenderer';
import type { VfxQuality } from '../src/vfx/gacha/shared/particleSystem';
import {
  DEFAULT_NINJA_CONFIG,
  DEFAULT_NINJA_LAYERS,
  NINJA_PHASES,
  NinjaConfig,
  NinjaLayerVisibility,
} from '../src/vfx/gacha/ninja/ninjaConfig';
import { extractNinjaSilhouetteMask } from '../src/vfx/gacha/ninja/shadowClones';
import { NinjaTransition } from '../src/vfx/gacha/ninja/ninjaTransition';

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
const selDash = document.getElementById('sel-dash') as HTMLSelectElement;
const chkReduced = document.getElementById('chk-reduced') as HTMLInputElement;
const chkLoop = document.getElementById('chk-loop') as HTMLInputElement;
const chkDebug = document.getElementById('chk-debug') as HTMLInputElement;
const timeline = document.getElementById('timeline') as HTMLInputElement;
const timeReadout = document.getElementById('time-readout') as HTMLSpanElement;
const phaseStatus = document.getElementById('phase-status') as HTMLSpanElement;
const smokeStatus = document.getElementById('smoke-status') as HTMLSpanElement;
const sceneStatus = document.getElementById('scene-status') as HTMLSpanElement;
const phasePillsEl = document.getElementById('phase-pills') as HTMLDivElement;
const layersGridEl = document.getElementById('layers-grid') as HTMLDivElement;
const slidersColEl = document.getElementById('sliders-col') as HTMLDivElement;
const resultBanner = document.getElementById('result-banner') as HTMLDivElement;

let roomImg: HTMLImageElement | null = null;
let pedestalImg: HTMLImageElement | null = null;
let ninjaImg: HTMLImageElement | null = null;

Promise.allSettled([
  loadImage(roomUrl),
  loadImage(pedestalUrl),
  loadImage(ninjaIdleUrl),
  loadImage(ninjaAttackUrl),
  loadImage(ninjaWalkUrl),
]).then(([roomRes, pedRes, ninjaRes, attackRes, walkRes]) => {
  if (roomRes.status === 'fulfilled') roomImg = roomRes.value;
  if (pedRes.status === 'fulfilled') pedestalImg = pedRes.value;
  if (ninjaRes.status === 'fulfilled') {
    ninjaImg = ninjaRes.value;
    const readyMask = extractNinjaSilhouetteMask(ninjaRes.value, 48, 48, 0, 0, 24, 45);
    if (readyMask) transition.setSilhouetteMasks({ ready: readyMask });
  }
  if (attackRes.status === 'fulfilled') {
    const crouchMask = extractNinjaSilhouetteMask(attackRes.value, 48, 48, 1, 0, 24, 45);
    if (crouchMask) transition.setSilhouetteMasks({ crouch: crouchMask });
  }
  if (walkRes.status === 'fulfilled') {
    const dashMask = extractNinjaSilhouetteMask(walkRes.value, 48, 48, 1, 0, 24, 45);
    if (dashMask) transition.setSilhouetteMasks({ dash: dashMask });
  }
  renderer.renderNow();
});

const prefersReduced =
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
chkReduced.checked = Boolean(prefersReduced);

const transition = new NinjaTransition(640, 360, {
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
    // Ninja preview idle sheet: 48x48 per frame, groundAnchor (24, 45), row 0 = SE
    if (!ninjaImg) return;
    const fw = 48;
    const fh = 48;
    const anchorX = 24;
    const anchorY = 45;
    const frameCount = Math.max(1, Math.floor(ninjaImg.width / fw));
    const frame = Math.floor(time * 6) % frameCount;
    const dw = Math.round(fw * scale);
    const dh = Math.round(fh * scale);
    const dx = Math.round(cx - anchorX * scale);
    const dy = Math.round(cy - anchorY * scale);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(ninjaImg, frame * fw, 0, fw, fh, dx, dy, dw, dh);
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
  smokeStatus.textContent = `Smoke: ${Math.round(transition.lastSmokeCoverage * 100)}%`;
  sceneStatus.textContent = `Scene: ${transition.lastSceneSwitched ? 'Ninja Reveal' : 'Summon Altar'}`;

  const revealStart = transition.getConfig().phases[6]?.start ?? 4.1;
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

for (const ph of NINJA_PHASES) {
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

const LAYER_LABELS: [keyof NinjaLayerVisibility, string][] = [
  ['summonScene', 'Summon Scene'],
  ['atmosphere', 'Night Atmo'],
  ['shadowClones', 'Shadow Clones'],
  ['dashTrails', 'Dash Trails'],
  ['afterimages', 'Afterimages'],
  ['throwingStars', 'Throwing Stars'],
  ['substitution', 'Substitution'],
  ['smokeMask', 'Smoke Mask'],
  ['windGust', 'Wind Gust'],
  ['ninjaAura', 'Ninja Aura'],
  ['ninjaSprite', 'Ninja Sprite'],
];

const layerCheckboxes = new Map<keyof NinjaLayerVisibility, HTMLInputElement>();
for (const [key, label] of LAYER_LABELS) {
  const wrap = document.createElement('label');
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.checked = DEFAULT_NINJA_LAYERS[key];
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
  key: keyof NinjaConfig;
  label: string;
  min: number;
  max: number;
  step: number;
}

const SLIDERS: SliderDef[] = [
  { key: 'duration', label: 'Total duration (s)', min: 2.5, max: 8.0, step: 0.1 },
  { key: 'cloneCount', label: 'Shadow clone count', min: 1, max: 5, step: 1 },
  { key: 'cloneOpacity', label: 'Clone opacity', min: 0.3, max: 1.0, step: 0.05 },
  { key: 'dashSpeed', label: 'Dash speed', min: 0.5, max: 2.0, step: 0.05 },
  { key: 'afterimageCount', label: 'Afterimage count', min: 1, max: 8, step: 1 },
  { key: 'afterimageSpacing', label: 'Afterimage spacing', min: 0.5, max: 1.8, step: 0.05 },
  { key: 'starCount', label: 'Throwing stars', min: 1, max: 6, step: 1 },
  { key: 'starSpinSpeed', label: 'Star spin speed', min: 0.4, max: 2.2, step: 0.1 },
  { key: 'dissolutionSpeed', label: 'Dissolve speed', min: 0.5, max: 1.8, step: 0.05 },
  { key: 'smokeClusterCount', label: 'Smoke clusters', min: 14, max: 44, step: 2 },
  { key: 'smokeDensity', label: 'Smoke density', min: 0.5, max: 1.6, step: 0.05 },
  { key: 'smokeExpansionSpeed', label: 'Smoke expansion', min: 0.5, max: 1.8, step: 0.05 },
  { key: 'windIntensity', label: 'Wind gust power', min: 0.5, max: 2.0, step: 0.05 },
  { key: 'cameraMove', label: 'Camera movement', min: 0, max: 2.0, step: 0.1 },
  { key: 'ambientDensity', label: 'Ambient density', min: 0.2, max: 1.8, step: 0.1 },
];

const sliderInputs = new Map<keyof NinjaConfig, { input: HTMLInputElement; val: HTMLSpanElement }>();
for (const def of SLIDERS) {
  const row = document.createElement('div');
  row.className = 'control';
  const head = document.createElement('div');
  head.className = 'control-head';
  const name = document.createElement('span');
  name.textContent = def.label;
  const val = document.createElement('span');
  val.textContent = String(DEFAULT_NINJA_CONFIG[def.key]);
  head.append(name, val);

  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(def.min);
  input.max = String(def.max);
  input.step = String(def.step);
  input.value = String(DEFAULT_NINJA_CONFIG[def.key]);
  input.addEventListener('input', () => {
    const n = Number(input.value);
    val.textContent = String(n);
    transition.updateConfig({ [def.key]: n } as Partial<NinjaConfig>);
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
  transition.updateConfig({ seed: Number(inpSeed.value) || 77421 });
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

selDash.addEventListener('change', () => {
  transition.updateConfig({ testDashIndex: Number(selDash.value) || 0 });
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
  inpSeed.value = String(DEFAULT_NINJA_CONFIG.seed);
  selQuality.value = DEFAULT_NINJA_CONFIG.quality;
  selDash.value = '0';
  chkReduced.checked = false;
  chkDebug.checked = false;
  transition.updateConfig({ ...DEFAULT_NINJA_CONFIG, layers: { ...DEFAULT_NINJA_LAYERS } });
  for (const [k, cb] of layerCheckboxes) cb.checked = DEFAULT_NINJA_LAYERS[k];
  for (const [k, pair] of sliderInputs) {
    pair.input.value = String(DEFAULT_NINJA_CONFIG[k]);
    pair.val.textContent = String(DEFAULT_NINJA_CONFIG[k]);
  }
  renderer.renderNow();
});

renderer.play();
