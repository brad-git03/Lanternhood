// Isolated development preview for Gunner's "Final Bullet" exclusive gacha transition.
// Does NOT touch production gacha logic, pity, currency, or inventory.

import { GachaTransitionRenderer } from '../src/vfx/gacha/shared/transitionRenderer';
import {
  DEFAULT_GUNNER_CONFIG,
  DEFAULT_GUNNER_LAYERS,
  GUNNER_PHASES,
  GunnerConfig,
  GunnerLayerVisibility,
} from '../src/vfx/gacha/gunner/gunnerConfig';
import { GunnerTransition } from '../src/vfx/gacha/gunner/gunnerTransition';
import type { VfxQuality } from '../src/vfx/gacha/shared/particleSystem';

import roomUrl from '../assets/generated/crypt-room-empty-world.png';
import pedestalUrl from '../assets/crypt/props/lantern-pedestal.png';
import gunnerBodyIdleUrl from '../assets/characters/gunner/modular/gunner-body-idle-4dir.png';
import gunnerWeaponIdleUrl from '../assets/characters/gunner/modular/gunner-hand-carbine-idle-4dir.png';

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
const selShot = document.getElementById('sel-shot') as HTMLSelectElement;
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
let gunnerBodyImg: HTMLImageElement | null = null;
let gunnerWeaponImg: HTMLImageElement | null = null;

Promise.allSettled([
  loadImage(roomUrl),
  loadImage(pedestalUrl),
  loadImage(gunnerBodyIdleUrl),
  loadImage(gunnerWeaponIdleUrl),
]).then(([roomRes, pedRes, bodyRes, weaponRes]) => {
  if (roomRes.status === 'fulfilled') roomImg = roomRes.value;
  if (pedRes.status === 'fulfilled') pedestalImg = pedRes.value;
  if (bodyRes.status === 'fulfilled') gunnerBodyImg = bodyRes.value;
  if (weaponRes.status === 'fulfilled') gunnerWeaponImg = weaponRes.value;
});

const prefersReduced =
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
chkReduced.checked = Boolean(prefersReduced);

const transition = new GunnerTransition(640, 360, {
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
    // Gunner modular idle sheet: 64x56 per frame, groundAnchor (32, 49), row 0 = SE
    const fw = 64;
    const fh = 56;
    const anchorX = 32;
    const anchorY = 49;
    const frameCount = gunnerBodyImg ? Math.max(1, Math.floor(gunnerBodyImg.width / fw)) : 4;
    const frame = Math.floor(time * 6) % frameCount;
    const dw = Math.round(fw * scale);
    const dh = Math.round(fh * scale);
    const dx = Math.round(cx - anchorX * scale);
    const dy = Math.round(cy - anchorY * scale);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (gunnerBodyImg) {
      ctx.drawImage(gunnerBodyImg, frame * fw, 0, fw, fh, dx, dy, dw, dh);
    }
    if (gunnerWeaponImg) {
      ctx.drawImage(gunnerWeaponImg, frame * fw, 0, fw, fh, dx, dy, dw, dh);
    }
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
  sceneStatus.textContent = `Scene: ${transition.lastSceneSwitched ? 'Gunner Reveal' : 'Summon Altar'}`;

  const revealStart = transition.getConfig().phases[5]?.start ?? 3.8;
  resultBanner.classList.toggle('visible', time >= revealStart + 0.15);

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

// Phase jump buttons
for (const ph of GUNNER_PHASES) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'phase-pill';
  btn.textContent = ph.label;
  btn.addEventListener('click', () => {
    const currentPhases = transition.getConfig().phases;
    const match = currentPhases.find((p) => p.id === ph.id) ?? ph;
    const targetT = match.start + (match.end - match.start) * 0.45;
    renderer.pause();
    btnPlay.textContent = 'Play';
    renderer.seek(targetT);
  });
  phasePillsEl.appendChild(btn);
}

// Layer visibility toggles
const LAYER_LABELS: [keyof GunnerLayerVisibility, string][] = [
  ['summonScene', 'Summon Scene'],
  ['atmosphere', 'Gunmetal Atmo'],
  ['weaponSilhouette', 'Carbine Silhouette'],
  ['targeting', 'Targeting Reticles'],
  ['projectiles', 'Barrage & Ricochet'],
  ['impactMarks', 'Impact Marks'],
  ['finalProjectile', 'Final Round'],
  ['ballisticRupture', 'Ballistic Rupture'],
  ['pressureShockwave', 'Pressure Wave'],
  ['smokeMask', 'Gun Smoke Mask'],
  ['gunnerAura', 'Gunner Aura'],
  ['gunnerSprite', 'Gunner Sprite'],
];

const layerCheckboxes = new Map<keyof GunnerLayerVisibility, HTMLInputElement>();
for (const [key, label] of LAYER_LABELS) {
  const wrap = document.createElement('label');
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.checked = DEFAULT_GUNNER_LAYERS[key];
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

// Effect tuning sliders
interface SliderDef {
  key: keyof GunnerConfig;
  label: string;
  min: number;
  max: number;
  step: number;
}

const SLIDERS: SliderDef[] = [
  { key: 'duration', label: 'Total duration (s)', min: 2.5, max: 8.0, step: 0.1 },
  { key: 'reticleScale', label: 'Reticle size', min: 0.6, max: 1.5, step: 0.05 },
  { key: 'reticleRotationSpeed', label: 'Reticle spin', min: 0, max: 2.5, step: 0.1 },
  { key: 'weaponScale', label: 'Weapon scale', min: 0.6, max: 1.5, step: 0.05 },
  { key: 'projectileSpeed', label: 'Projectile speed', min: 0.5, max: 2.0, step: 0.05 },
  { key: 'trailThickness', label: 'Trail thickness', min: 0.5, max: 2.2, step: 0.1 },
  { key: 'impactRadius', label: 'Impact radius', min: 0.6, max: 1.8, step: 0.1 },
  { key: 'fractureDensity', label: 'Fracture density', min: 0.5, max: 1.8, step: 0.1 },
  { key: 'finalBulletScale', label: 'Final bullet scale', min: 0.6, max: 1.6, step: 0.05 },
  { key: 'finalBulletAccel', label: 'Final bullet accel', min: 0.4, max: 2.0, step: 0.1 },
  { key: 'ruptureSize', label: 'Rupture size', min: 0.6, max: 1.6, step: 0.05 },
  { key: 'fragmentCount', label: 'Fragment count', min: 10, max: 32, step: 2 },
  { key: 'fragmentSpeed', label: 'Fragment speed', min: 0.5, max: 1.8, step: 0.05 },
  { key: 'smokeDensity', label: 'Smoke density', min: 0.5, max: 1.6, step: 0.05 },
  { key: 'smokeDispersalSpeed', label: 'Smoke dispersal', min: 0.5, max: 1.8, step: 0.05 },
  { key: 'cameraZoom', label: 'Camera zoom', min: 0, max: 2.0, step: 0.1 },
  { key: 'cameraShake', label: 'Camera shake', min: 0, max: 2.0, step: 0.1 },
];

const sliderInputs = new Map<keyof GunnerConfig, { input: HTMLInputElement; val: HTMLSpanElement }>();
for (const def of SLIDERS) {
  const row = document.createElement('div');
  row.className = 'control';
  const head = document.createElement('div');
  head.className = 'control-head';
  const name = document.createElement('span');
  name.textContent = def.label;
  const val = document.createElement('span');
  val.textContent = String(DEFAULT_GUNNER_CONFIG[def.key]);
  head.append(name, val);

  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(def.min);
  input.max = String(def.max);
  input.step = String(def.step);
  input.value = String(DEFAULT_GUNNER_CONFIG[def.key]);
  input.addEventListener('input', () => {
    const n = Number(input.value);
    val.textContent = String(n);
    transition.updateConfig({ [def.key]: n } as Partial<GunnerConfig>);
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
  transition.updateConfig({ seed: Number(inpSeed.value) || 44109 });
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

selShot.addEventListener('change', () => {
  transition.updateConfig({ testShotIndex: Number(selShot.value) || 0 });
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
  inpSeed.value = String(DEFAULT_GUNNER_CONFIG.seed);
  selQuality.value = DEFAULT_GUNNER_CONFIG.quality;
  selShot.value = '0';
  chkReduced.checked = false;
  chkDebug.checked = false;
  transition.updateConfig({ ...DEFAULT_GUNNER_CONFIG, layers: { ...DEFAULT_GUNNER_LAYERS } });
  for (const [k, cb] of layerCheckboxes) cb.checked = DEFAULT_GUNNER_LAYERS[k];
  for (const [k, pair] of sliderInputs) {
    pair.input.value = String(DEFAULT_GUNNER_CONFIG[k]);
    pair.val.textContent = String(DEFAULT_GUNNER_CONFIG[k]);
  }
  renderer.renderNow();
});

// Start playing on load
renderer.play();
