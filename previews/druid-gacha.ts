// Isolated development preview for Druid's "Heart of the Wilds" exclusive gacha transition.
// Uses Lanternhood's crypt altar and real Druid spritesheet without touching production gacha.

import roomUrl from '../assets/generated/crypt-room-empty-world.png';
import pedestalUrl from '../assets/crypt/props/lantern-pedestal.png';
import druidIdleUrl from '../assets/characters/druid/source/blender/out/druid-preview-idle-4dir.png';

import { GachaTransitionRenderer } from '../src/vfx/gacha/shared/transitionRenderer';
import type { VfxQuality } from '../src/vfx/gacha/shared/particleSystem';
import {
  DEFAULT_DRUID_CONFIG,
  DEFAULT_DRUID_LAYERS,
  DRUID_PHASES,
  DruidConfig,
  DruidLayerVisibility,
} from '../src/vfx/gacha/druid/druidConfig';
import { DruidTransition } from '../src/vfx/gacha/druid/druidTransition';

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
let druidImg: HTMLImageElement | null = null;

const prefersReduced =
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
chkReduced.checked = Boolean(prefersReduced);

const transition = new DruidTransition(640, 360, {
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
    // Druid preview idle sheet: 64x64 per frame, groundAnchor (32, 53), row 0 = SE
    if (!druidImg) return;
    const fw = 64;
    const fh = 64;
    const cols = Math.max(1, Math.floor(druidImg.width / fw));
    const frameIdx = Math.floor(time * 6) % cols;
    const dw = Math.round(fw * scale);
    const dh = Math.round(fh * scale);
    const dx = Math.round(cx - 32 * scale);
    const dy = Math.round(cy - 53 * scale);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(druidImg, frameIdx * fw, 0, fw, fh, dx, dy, dw, dh);
  },
};

const renderer = new GachaTransitionRenderer(canvas, transition, hooks, {
  vfxFps: 30,
  loop: false,
  holdIdle: true,
  onFrame: (t, completed) => {
    syncReadout(t);
    if (completed) {
      if (chkLoop.checked && renderer.isPlaying) {
        renderer.replay();
      } else {
        btnPlay.textContent = 'Play';
      }
    }
  },
});

Promise.allSettled([
  loadImage(roomUrl),
  loadImage(pedestalUrl),
  loadImage(druidIdleUrl),
]).then(([roomRes, pedRes, druidRes]) => {
  if (roomRes.status === 'fulfilled') roomImg = roomRes.value;
  if (pedRes.status === 'fulfilled') pedestalImg = pedRes.value;
  if (druidRes.status === 'fulfilled') druidImg = druidRes.value;
  renderer.renderNow();
});

const pillEls: HTMLButtonElement[] = [];
for (const p of DRUID_PHASES) {
  const b = document.createElement('button');
  b.className = 'phase-pill';
  b.textContent = p.label;
  b.addEventListener('click', () => {
    renderer.pause();
    btnPlay.textContent = 'Play';
    const mid = p.start + (p.end - p.start) * 0.55;
    renderer.seek(mid);
    syncReadout(mid);
  });
  phasePillsEl.appendChild(b);
  pillEls.push(b);
}

function syncReadout(t: number): void {
  timeline.value = t.toFixed(2);
  timeReadout.textContent = `${t.toFixed(2)}s / ${transition.duration.toFixed(2)}s`;
  phaseStatus.textContent = transition.lastPhaseLabel;
  maskStatus.textContent = `${Math.round(transition.lastFoliageCover * 100)}%`;
  sceneStatus.textContent = transition.lastSceneSwitched ? 'Living Sanctuary' : 'Summon Altar';
  resultBanner.classList.toggle('visible', t >= 4.55);

  const phases = transition.getConfig().phases;
  phases.forEach((p, idx) => {
    const active = t >= p.start && (t < p.end || idx === phases.length - 1);
    pillEls[idx]?.classList.toggle('active', active);
  });
}

btnPlay.addEventListener('click', () => {
  if (renderer.isPlaying) {
    renderer.pause();
    btnPlay.textContent = 'Play';
  } else {
    if (renderer.currentTime >= transition.duration - 0.02) {
      renderer.replay();
    } else {
      renderer.play();
    }
    btnPlay.textContent = 'Pause';
  }
});

btnReplay.addEventListener('click', () => {
  renderer.replay();
  btnPlay.textContent = 'Pause';
});

btnSkip.addEventListener('click', () => {
  renderer.pause();
  btnPlay.textContent = 'Play';
  renderer.seek(4.85);
  syncReadout(4.85);
});

timeline.addEventListener('input', () => {
  renderer.pause();
  btnPlay.textContent = 'Play';
  const t = parseFloat(timeline.value);
  renderer.seek(t);
  syncReadout(t);
});

function setViewport(mode: 'desktop' | 'tablet' | 'mobile'): void {
  btnDesktop.classList.toggle('active', mode === 'desktop');
  btnTablet.classList.toggle('active', mode === 'tablet');
  btnMobile.classList.toggle('active', mode === 'mobile');
  canvas.classList.toggle('tablet', mode === 'tablet');
  canvas.classList.toggle('portrait', mode === 'mobile');
  if (mode === 'desktop') renderer.setResolution(640, 360);
  else if (mode === 'tablet') renderer.setResolution(540, 405);
  else renderer.setResolution(360, 640);
  renderer.renderNow();
}

btnDesktop.addEventListener('click', () => setViewport('desktop'));
btnTablet.addEventListener('click', () => setViewport('tablet'));
btnMobile.addEventListener('click', () => setViewport('mobile'));

inpSeed.addEventListener('change', () => {
  const s = parseInt(inpSeed.value, 10);
  if (!Number.isNaN(s)) {
    transition.updateConfig({ seed: s });
    renderer.renderNow();
  }
});

btnRandSeed.addEventListener('click', () => {
  const s = Math.floor(Math.random() * 99999);
  inpSeed.value = String(s);
  transition.updateConfig({ seed: s });
  renderer.renderNow();
});

selQuality.addEventListener('change', () => {
  transition.updateConfig({ quality: selQuality.value as VfxQuality });
  renderer.renderNow();
});

chkReduced.addEventListener('change', () => {
  transition.updateConfig({ reducedMotion: chkReduced.checked });
  renderer.renderNow();
});

chkDebug.addEventListener('change', () => {
  transition.updateConfig({ debugOverlay: chkDebug.checked });
  renderer.renderNow();
});

const layerKeys = Object.keys(DEFAULT_DRUID_LAYERS) as (keyof DruidLayerVisibility)[];
const layerCheckboxes = new Map<keyof DruidLayerVisibility, HTMLInputElement>();
for (const key of layerKeys) {
  const lbl = document.createElement('label');
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.checked = true;
  cb.addEventListener('change', () => {
    const layers = { ...transition.getConfig().layers, [key]: cb.checked };
    transition.updateConfig({ layers });
    renderer.renderNow();
  });
  lbl.append(cb, document.createTextNode(key));
  layersGridEl.appendChild(lbl);
  layerCheckboxes.set(key, cb);
}

interface SliderSpec {
  key: keyof DruidConfig;
  label: string;
  min: number;
  max: number;
  step: number;
}

const SLIDERS: SliderSpec[] = [
  { key: 'rootCount', label: 'Root Count', min: 4, max: 10, step: 1 },
  { key: 'trunkScale', label: 'Worldtree Scale', min: 0.7, max: 1.4, step: 0.05 },
  { key: 'energySpeed', label: 'Energy Speed', min: 0.5, max: 1.8, step: 0.05 },
  { key: 'leafDensity', label: 'Leaf Density', min: 0.5, max: 1.5, step: 0.05 },
  { key: 'flowerCount', label: 'Flower Count', min: 8, max: 28, step: 2 },
  { key: 'vineCount', label: 'Hanging Vines', min: 4, max: 14, step: 1 },
  { key: 'sunlightIntensity', label: 'Sunlight Intensity', min: 0.4, max: 1.6, step: 0.05 },
  { key: 'fireflyCount', label: 'Fireflies', min: 8, max: 40, step: 2 },
];

const sliderInputs = new Map<keyof DruidConfig, { input: HTMLInputElement; valEl: HTMLSpanElement }>();
for (const spec of SLIDERS) {
  const wrap = document.createElement('div');
  wrap.className = 'slider-row';
  const hdr = document.createElement('header');
  const nameEl = document.createElement('span');
  nameEl.textContent = spec.label;
  const valEl = document.createElement('span');
  const initVal = Number(DEFAULT_DRUID_CONFIG[spec.key]);
  valEl.textContent = String(initVal);
  hdr.append(nameEl, valEl);

  const inp = document.createElement('input');
  inp.type = 'range';
  inp.min = String(spec.min);
  inp.max = String(spec.max);
  inp.step = String(spec.step);
  inp.value = String(initVal);
  inp.addEventListener('input', () => {
    const v = parseFloat(inp.value);
    valEl.textContent = String(v);
    transition.updateConfig({ [spec.key]: v } as Partial<DruidConfig>);
    renderer.renderNow();
  });

  wrap.append(hdr, inp);
  slidersColEl.appendChild(wrap);
  sliderInputs.set(spec.key, { input: inp, valEl });
}

btnReset.addEventListener('click', () => {
  transition.updateConfig({ ...DEFAULT_DRUID_CONFIG, layers: { ...DEFAULT_DRUID_LAYERS } });
  inpSeed.value = String(DEFAULT_DRUID_CONFIG.seed);
  selQuality.value = DEFAULT_DRUID_CONFIG.quality;
  chkReduced.checked = false;
  chkDebug.checked = false;
  for (const [k, cb] of layerCheckboxes) cb.checked = DEFAULT_DRUID_LAYERS[k];
  for (const [k, pair] of sliderInputs) {
    const v = String(DEFAULT_DRUID_CONFIG[k]);
    pair.input.value = v;
    pair.valEl.textContent = v;
  }
  renderer.renderNow();
});

renderer.play();
