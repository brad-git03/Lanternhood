// Isolated development preview for Aegis Sage's "Celestial Sanctuary" exclusive gacha transition.
// Uses Lanternhood's crypt altar and real Aegis Sage idle spritesheet without touching production gacha.

import roomUrl from '../assets/generated/crypt-room-empty-world.png';
import pedestalUrl from '../assets/crypt/props/lantern-pedestal.png';
import aegisIdleUrl from '../assets/characters/aegis-sage/source/blender/out/aegis-sage-preview-idle-4dir.png';

import { GachaTransitionRenderer } from '../src/vfx/gacha/shared/transitionRenderer';
import type { VfxQuality } from '../src/vfx/gacha/shared/particleSystem';
import {
  AEGIS_PHASES,
  AegisLayerVisibility,
  AegisSageConfig,
  DEFAULT_AEGIS_CONFIG,
  DEFAULT_AEGIS_LAYERS,
} from '../src/vfx/gacha/aegisSage/aegisSageConfig';
import { AegisSageTransition } from '../src/vfx/gacha/aegisSage/aegisSageTransition';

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
const selDist = document.getElementById('sel-dist') as HTMLSelectElement;
const chkReduced = document.getElementById('chk-reduced') as HTMLInputElement;
const chkLoop = document.getElementById('chk-loop') as HTMLInputElement;
const chkDebug = document.getElementById('chk-debug') as HTMLInputElement;
const timeline = document.getElementById('timeline') as HTMLInputElement;
const timeReadout = document.getElementById('time-readout') as HTMLSpanElement;
const phaseStatus = document.getElementById('phase-status') as HTMLSpanElement;
const maskStatus = document.getElementById('mask-status') as HTMLSpanElement;
const sceneStatus = document.getElementById('scene-status') as HTMLSpanElement;
const phasePillsEl = document.getElementById('phase-pills') as HTMLDivElement;
const layersGridEl = document.getElementById('layers-grid') as HTMLDivElement;
const slidersColEl = document.getElementById('sliders-col') as HTMLDivElement;
const resultBanner = document.getElementById('result-banner') as HTMLDivElement;

let roomImg: HTMLImageElement | null = null;
let pedestalImg: HTMLImageElement | null = null;
let aegisImg: HTMLImageElement | null = null;

Promise.allSettled([
  loadImage(roomUrl),
  loadImage(pedestalUrl),
  loadImage(aegisIdleUrl),
]).then(([roomRes, pedRes, aegisRes]) => {
  if (roomRes.status === 'fulfilled') roomImg = roomRes.value;
  if (pedRes.status === 'fulfilled') pedestalImg = pedRes.value;
  if (aegisRes.status === 'fulfilled') aegisImg = aegisRes.value;
  renderer.renderNow();
});

const prefersReduced =
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
chkReduced.checked = Boolean(prefersReduced);

const transition = new AegisSageTransition(640, 360, {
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
    // Aegis Sage preview idle sheet: 64x64 per frame, groundAnchor (32, 51), row 0 = SE
    if (!aegisImg) return;
    const fw = 64;
    const fh = 64;
    const anchorX = 32;
    const anchorY = 51;
    const frameCount = Math.max(1, Math.floor(aegisImg.width / fw));
    const frame = Math.floor(time * 6) % frameCount;
    const dw = Math.round(fw * scale);
    const dh = Math.round(fh * scale);
    const dx = Math.round(cx - anchorX * scale);
    const dy = Math.round(cy - anchorY * scale);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(aegisImg, frame * fw, 0, fw, fh, dx, dy, dw, dh);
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
  maskStatus.textContent = `Mask: ${Math.round(transition.lastMaskCoverage * 100)}%`;
  sceneStatus.textContent = `Scene: ${transition.lastSceneSwitched ? 'Celestial Sanctuary' : 'Summon Altar'}`;

  const revealStart = transition.getConfig().phases[6]?.start ?? 4.5;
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

for (const ph of AEGIS_PHASES) {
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

const LAYER_LABELS: [keyof AegisLayerVisibility, string][] = [
  ['summonScene', 'Summon Scene'],
  ['atmosphere', 'Sapphire Atmo'],
  ['constellation', 'Constellation'],
  ['runeSeal', 'Rune Seal'],
  ['barrierDome', 'Barrier Dome'],
  ['energyNetwork', 'Energy Network'],
  ['reinforcement', 'Reinforcement'],
  ['celestialMask', 'Celestial Mask'],
  ['orbitingAegis', 'Orbiting Aegis'],
  ['aegisSprite', 'Aegis Sprite'],
];

const layerCheckboxes = new Map<keyof AegisLayerVisibility, HTMLInputElement>();
for (const [key, label] of LAYER_LABELS) {
  const wrap = document.createElement('label');
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.checked = DEFAULT_AEGIS_LAYERS[key];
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
  key: keyof AegisSageConfig;
  label: string;
  min: number;
  max: number;
  step: number;
}

const SLIDERS: SliderDef[] = [
  { key: 'duration', label: 'Total duration (s)', min: 3.0, max: 8.0, step: 0.1 },
  { key: 'nodeCount', label: 'Arcane nodes', min: 8, max: 18, step: 1 },
  { key: 'runeSealScale', label: 'Rune seal size', min: 0.6, max: 1.5, step: 0.05 },
  { key: 'runeSpinSpeed', label: 'Rune spin speed', min: 0, max: 2.0, step: 0.1 },
  { key: 'panelScale', label: 'Panel size', min: 0.6, max: 1.5, step: 0.05 },
  { key: 'panelOpacity', label: 'Panel translucency', min: 0.3, max: 1.0, step: 0.05 },
  { key: 'domeRadius', label: 'Dome radius', min: 0.6, max: 1.4, step: 0.05 },
  { key: 'propagationSpeed', label: 'Propagation speed', min: 0.5, max: 2.0, step: 0.1 },
  { key: 'reinforceIntensity', label: 'Reinforcement', min: 0, max: 1.6, step: 0.1 },
  { key: 'expansionSpeed', label: 'Expansion speed', min: 0.6, max: 1.6, step: 0.05 },
  { key: 'unfoldAngle', label: 'Unfold angle', min: 0.3, max: 1.8, step: 0.1 },
  { key: 'unfoldSpeed', label: 'Unfold speed', min: 0.6, max: 1.6, step: 0.05 },
  { key: 'orbitCount', label: 'Orbiting panels', min: 2, max: 6, step: 1 },
  { key: 'orbitSpeed', label: 'Orbit speed', min: 0.2, max: 2.0, step: 0.1 },
  { key: 'glowIntensity', label: 'Glow intensity', min: 0.4, max: 1.8, step: 0.1 },
];

const sliderInputs = new Map<keyof AegisSageConfig, { input: HTMLInputElement; val: HTMLSpanElement }>();
for (const def of SLIDERS) {
  const row = document.createElement('div');
  row.className = 'control';
  const head = document.createElement('div');
  head.className = 'control-head';
  const name = document.createElement('span');
  name.textContent = def.label;
  const val = document.createElement('span');
  val.textContent = String(DEFAULT_AEGIS_CONFIG[def.key]);
  head.append(name, val);

  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(def.min);
  input.max = String(def.max);
  input.step = String(def.step);
  input.value = String(DEFAULT_AEGIS_CONFIG[def.key]);
  input.addEventListener('input', () => {
    const n = Number(input.value);
    val.textContent = String(n);
    transition.updateConfig({ [def.key]: n } as Partial<AegisSageConfig>);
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
  transition.updateConfig({ seed: Number(inpSeed.value) || 60419 });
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

selDist.addEventListener('change', () => {
  transition.updateConfig({ testDisturbanceIndex: Number(selDist.value) || 0 });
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
  inpSeed.value = String(DEFAULT_AEGIS_CONFIG.seed);
  selQuality.value = DEFAULT_AEGIS_CONFIG.quality;
  selDist.value = '0';
  chkReduced.checked = false;
  chkDebug.checked = false;
  transition.updateConfig({ ...DEFAULT_AEGIS_CONFIG, layers: { ...DEFAULT_AEGIS_LAYERS } });
  for (const [k, cb] of layerCheckboxes) cb.checked = DEFAULT_AEGIS_LAYERS[k];
  for (const [k, pair] of sliderInputs) {
    pair.input.value = String(DEFAULT_AEGIS_CONFIG[k]);
    pair.val.textContent = String(DEFAULT_AEGIS_CONFIG[k]);
  }
  renderer.renderNow();
});

renderer.play();
