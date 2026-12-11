import kit from '../assets/characters/bard/modular/animation-and-equipment.json';
import { frameAt } from '../src/sim/clips';

const { width, height } = kit.frameSize;
const comparison = document.querySelector('#comparisons');
const clipSelect = document.querySelector('#clip');
const equipped = document.querySelector('#equipped');
const pause = document.querySelector('#pause');
const newCanvas = () => Object.assign(document.createElement('canvas'), { width, height });
const body = newCanvas().getContext('2d', { willReadFrequently: true });
const lute = newCanvas().getContext('2d', { willReadFrequently: true });

const rows = [['se', 'Front right'], ['ne', 'Back right']].map(([direction, label]) => {
  const section = document.createElement('section');
  section.innerHTML = `<h2>${label}</h2><div class="pair"></div>`;
  const variants = ['Current Bard', 'Refined outline'].map(name => {
    const card = document.createElement('figure');
    card.innerHTML = `<figcaption>${name}</figcaption><div class="sprites"></div>`;
    const canvases = [newCanvas(), newCanvas()];
    canvases[1].className = 'game';
    card.lastElementChild.append(...canvases);
    section.lastElementChild.append(card);
    return canvases.map(canvas => canvas.getContext('2d'));
  });
  comparison.append(section);
  return { row: kit.rowOrder.indexOf(direction), variants };
});

function framePixels(ctx, image, row, frame) {
  ctx.clearRect(0, 0, width, height);
  if (image) ctx.drawImage(image, frame * width, row * height, width, height, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height);
}

function outlined(frame, bodyPixels, lutePixels) {
  const original = frame.data;
  const result = new ImageData(new Uint8ClampedArray(original), width, height);
  const alpha = (pixels, x, y) => x >= 0 && x < width && y >= 0 && y < height
    ? pixels[(y * width + x) * 4 + 3] : 0;
  const edge = (pixels, x, y) => [[1,0],[-1,0],[0,1],[0,-1]]
    .some(([dx, dy]) => alpha(pixels, x + dx, y + dy) < 128);
  const ink = [21, 16, 24];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      if (original[p + 3] < 128) continue;
      const contour = edge(original, x, y);
      const luteSeam = bodyPixels[p + 3] && lutePixels[p + 3] >= 128 && edge(lutePixels, x, y);
      // Keep bright pixels on the overlapping hand and brass highlights.
      const strength = contour ? 0.83 : luteSeam && original[p] < 150 ? 0.61 : 0;
      for (let c = 0; c < 3; c++) {
        result.data[p + c] = original[p + c] * (1 - strength) + ink[c] * strength;
      }
    }
  }
  return result;
}

const images = new Map();
function load(pattern, action) {
  const file = pattern.replace('{action}', action);
  if (!images.has(file)) {
    const image = new Image();
    images.set(file, new Promise((resolve, reject) => {
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(`Could not load ${file}`));
      image.src = new URL(`../assets/characters/bard/modular/${file}`, import.meta.url);
    }));
  }
  return images.get(file);
}

let active;
let elapsed = 0;
let previousTime;
let lastFrame = -1;
let loadNumber = 0;
async function pickClip() {
  const request = ++loadNumber;
  const action = clipSelect.value;
  const pattern = equipped.checked ? kit.equippedBodySheetPattern : kit.bodySheetPattern;
  try {
    const [base, gear] = await Promise.all([
      load(pattern, action),
      equipped.checked && load(kit.weaponOverlaySheetPattern, action),
    ]);
    if (request !== loadNumber) return;
    active = { base, gear, clip: kit.clips[action] };
    elapsed = 0;
    lastFrame = -1;
  } catch (error) {
    document.querySelector('#error').textContent = error.message;
  }
}

function tick(now) {
  if (previousTime !== undefined && pause.getAttribute('aria-pressed') === 'false') elapsed += now - previousTime;
  previousTime = now;
  if (active) {
    const { base, gear, clip } = active;
    const duration = clip.durationMs.reduce((sum, ms) => sum + ms, 0);
    const frame = frameAt(clip, elapsed % (duration + (clip.playback === 'loop' ? 0 : 650)));
    if (frame !== lastFrame) {
      lastFrame = frame;
      for (const { row, variants } of rows) {
        const basePixels = framePixels(body, base, row, frame);
        const lutePixels = framePixels(lute, gear, row, frame);
        body.drawImage(lute.canvas, 0, 0);
        const current = body.getImageData(0, 0, width, height);
        const refined = outlined(current, basePixels.data, lutePixels.data);
        variants.forEach((canvases, i) => {
          for (const ctx of canvases) ctx.putImageData(i ? refined : current, 0, 0);
        });
      }
    }
  }
  requestAnimationFrame(tick);
}
clipSelect.addEventListener('change', pickClip);
equipped.addEventListener('change', pickClip);
pause.addEventListener('click', () => {
  const paused = pause.getAttribute('aria-pressed') === 'true';
  pause.setAttribute('aria-pressed', String(!paused));
  pause.textContent = paused ? 'Pause' : 'Play';
});
void pickClip();
requestAnimationFrame(tick);
