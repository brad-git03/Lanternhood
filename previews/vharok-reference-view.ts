import { LegacyVharok, loadLocalLegacyVharok } from '../src/game/legacyVharok';
import { generateBossArena, RAID_BOSS_SPAWN } from '../src/sim/bossRaidArena';
import { clipLengthMs, frameAt, type Action, type ClipDef, type Direction } from '../src/sim/clips';
import { project } from '../src/sim/iso';
import manifest from '../assets/monsters/abyssal-reaper/abyssal-reaper-animation.json';
import floorUrl from '../assets/maps/gloamroot-forest/tileset-detail.png';
import idleUrl from '../assets/monsters/abyssal-reaper/abyssal-reaper-idle-4dir.png';
import walkUrl from '../assets/monsters/abyssal-reaper/abyssal-reaper-walk-4dir.png';
import attackUrl from '../assets/monsters/abyssal-reaper/abyssal-reaper-attack-4dir.png';
import deathUrl from '../assets/monsters/abyssal-reaper/abyssal-reaper-death-4dir.png';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const motion = element<HTMLSelectElement>('motion');
const facing = element<HTMLSelectElement>('direction');
const scale = element<HTMLSelectElement>('scale');
const pause = element<HTMLButtonElement>('pause');
const status = element('status');
const sources = {
  spr: element<HTMLInputElement>('spr'),
  act: element<HTMLInputElement>('act'),
};
const refs = {
  current: { ctx: element<HTMLCanvasElement>('current').getContext('2d')!, label: element('current-frame') },
  original: { ctx: element<HTMLCanvasElement>('reference').getContext('2d')!, label: element('reference-frame') },
};
const sheets = { idle: idleUrl, walk: walkUrl, attack: attackUrl, death: deathUrl };
const background = document.createElement('canvas');
background.width = refs.current.ctx.canvas.width;
background.height = refs.current.ctx.canvas.height;
const backdrop = background.getContext('2d')!;
const anchor = { x: background.width / 2, y: 288 };
const arena = generateBossArena('forest', 4242);
let original: LegacyVharok | undefined;
let playing = true;
let elapsed = 0;
let revision = 0;
let images: Record<Action, HTMLImageElement> | undefined;
let floor: HTMLImageElement | undefined;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not load arena artwork.'));
    image.src = src;
  });
}

function drawFloor(zoom: number) {
  backdrop.fillStyle = '#0d1718';
  backdrop.fillRect(0, 0, background.width, background.height);
  if (!floor) return;
  backdrop.imageSmoothingEnabled = false;
  const spawnX = RAID_BOSS_SPAWN.gx + 0.5;
  const spawnY = RAID_BOSS_SPAWN.gy + 0.5;
  const projection = { originX: anchor.x, originY: anchor.y, halfW: 32 * zoom, halfH: 16 * zoom };
  for (const tile of arena.tiles) {
    const { x, y } = project(projection, { gx: tile.gx + 0.5 - spawnX, gy: tile.gy + 0.5 - spawnY });
    const row = tile.ground === 'grass' ? 1 : tile.ground === 'moss' ? 2 : 0;
    const w = 64 * zoom;
    const h = 32 * zoom;
    if (x < -w / 2 || x > background.width + w / 2 || y < -h / 2 || y > background.height + h / 2) continue;
    backdrop.save();
    backdrop.translate(x, y);
    if (tile.flipped) backdrop.scale(-1, 1);
    backdrop.drawImage(floor, tile.variant * 64, row * 32, 64, 32, -w / 2, -h / 2, w, h);
    backdrop.restore();
  }
}

function draw() {
  const action = motion.value as Action;
  const direction = facing.value as Direction;
  const zoom = Number(scale.value);
  for (const { ctx } of Object.values(refs)) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(background, 0, 0);
    ctx.fillStyle = 'rgba(0, 0, 0, .35)';
    ctx.beginPath();
    ctx.ellipse(anchor.x, anchor.y, 6.5 * zoom, 2.5 * zoom, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const { width, height } = manifest.frameSize;
  if (images) {
    const clip = manifest.clips[action] as ClipDef;
    const frame = frameAt(clip, elapsed);
    refs.current.ctx.drawImage(images[action], frame * width, manifest.rowOrder.indexOf(direction) * height,
      width, height, anchor.x - manifest.groundAnchor.x * zoom, anchor.y - manifest.groundAnchor.y * zoom,
      width * zoom, height * zoom);
    refs.current.label.textContent = 'Frame ' + (frame + 1) + ' of ' + clip.framesPerDirection;
  }
  if (original) {
    const index = original.frameAt(action, direction, elapsed);
    original.draw(refs.original.ctx, action, direction, index, anchor.x, anchor.y, zoom);
    const clip = original.clip(action, direction);
    refs.original.label.textContent = 'Frame ' + (index + 1) + ' of ' + clip.frames.length + ' · ' + clip.intervalMs + ' ms per frame';
  } else {
    refs.original.label.textContent = 'Waiting for the local ACT and SPR';
  }
}

async function selectFiles() {
  const spr = sources.spr.files?.[0];
  const act = sources.act.files?.[0];
  if (!spr || !act) return;
  const request = ++revision;
  try {
    const [sprite, actions] = await Promise.all([spr.arrayBuffer(), act.arrayBuffer()]);
    if (request !== revision) return;
    original = LegacyVharok.decode(sprite, actions);
    status.textContent = 'Local files loaded.';
    elapsed = 0;
    draw();
  } catch (error) {
    if (request === revision) status.textContent = error instanceof Error ? error.message : 'Could not read the reference.';
  }
}

sources.spr.addEventListener('change', selectFiles);
sources.act.addEventListener('change', selectFiles);
const setPlaying = (next: boolean) => { playing = next; pause.textContent = next ? 'Pause' : 'Play'; };
pause.onclick = () => setPlaying(!playing);
element('replay').onclick = () => { elapsed = 0; setPlaying(true); draw(); };
element('step').onclick = () => {
  const action = motion.value as Action;
  const direction = facing.value as Direction;
  const interval = original?.clip(action, direction).intervalMs ?? manifest.clips[action].durationMs[0];
  elapsed = (Math.floor(elapsed / interval) + 1) * interval;
  setPlaying(false);
  draw();
};
for (const select of [motion, facing]) select.onchange = () => { elapsed = 0; draw(); };
scale.onchange = () => { drawFloor(Number(scale.value)); draw(); };

async function setupImages() {
  const [terrain, idle, walk, attack, death] = await Promise.all([
    loadImage(floorUrl), loadImage(sheets.idle), loadImage(sheets.walk), loadImage(sheets.attack), loadImage(sheets.death),
  ]);
  floor = terrain;
  images = { idle, walk, attack, death };
  drawFloor(Number(scale.value));
  draw();
}
void setupImages().catch(() => { status.textContent = 'Could not load the game comparison assets.'; });
void loadLocalLegacyVharok().then((value) => {
  if (revision !== 0) return;
  original = value;
  status.textContent = 'Original ACT and SPR loaded from the local reference folder.';
  element('raid').hidden = false;
  elapsed = 0;
  draw();
}).catch(() => {
  if (revision !== 0) return;
  status.textContent = 'Choose the Baphomet ACT and SPR files from your computer.';
  element<HTMLDetailsElement>('files').open = true;
});

let last = performance.now();
const tick = (now: number) => {
  if (playing) {
    const action = motion.value as Action;
    const direction = facing.value as Direction;
    const clip = original?.clip(action, direction);
    const referenceDuration = clip ? clip.frames.length * clip.intervalMs : 0;
    const currentDuration = clipLengthMs(manifest.clips[action] as ClipDef);
    elapsed += Math.min(now - last, 100);
    if ((action === 'attack' || action === 'death') && elapsed >= Math.max(currentDuration, referenceDuration)) {
      setPlaying(false);
    }
    draw();
  }
  last = now;
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);
