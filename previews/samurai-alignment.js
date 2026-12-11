const $ = (id) => document.getElementById(id);
const base = '/assets/characters/samurai/modular/';
const storageKey = 'lantern-samurai-alignment-v1';
const hands = ['main', 'off'];
const mirrorOf = { se: 'sw', sw: 'se', nw: 'ne', ne: 'nw' };
const scale = 4;
const sample = 3;
const radians = (deg) => deg * Math.PI / 180;
const degrees = (rad) => rad * 180 / Math.PI;
const normalize = (angle) => (angle + 540) % 360 - 180;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const keyOf = ({ clip, facing, frame, hand }) => [clip, facing, frame, hand].join('/');
const status = (message) => { $('status').textContent = message; };
const ctx = $('preview').getContext('2d');
const original = document.createElement('canvas');
const piece = document.createElement('canvas');
const high = document.createElement('canvas');
const scene = document.createElement('canvas');
const scratch = document.createElement('canvas');
const clips = new Map();
const placements = new Map();
let manifest;
let width, height;
let weapons;
let clipArt;
let running = false;
let elapsed = 0;
let lastTick = 0;
let dragging = null;
let loadId = 0;

function image(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load ' + url));
    img.src = base + url;
  });
}
function pick() {
  return { clip: $('clip').value, facing: $('facing').value, frame: Number($('frame').value) - 1, hand: $('hand').value };
}
function clipFor(selection) {
  return manifest.clips[selection.clip];
}
function socket(selection) {
  return clipFor(selection)?.sockets?.[selection.facing]?.[selection.frame];
}
function swordAngle(hand) {
  const { pivot, tip } = manifest.weapon[hand];
  return degrees(Math.atan2(tip.y - pivot.y, tip.x - pivot.x));
}
function defaultPosition(selection) {
  const s = socket(selection);
  const entry = s?.[selection.hand];
  if (!entry?.grip || entry.weaponDropped) return null;
  const isMirrored = s.artFacing === 'sw' || s.artFacing === 'nw';
  const localAngle = swordAngle(selection.hand);
  const rotation = entry.rotationDeg ?? degrees(entry.angleRadians) - (isMirrored ? -localAngle : localAngle);
  return { ...selection, ...entry.grip, rotationDeg: normalize(rotation), depth: entry.depth ?? 'auto' };
}
function displayPosition(selection) {
  return placements.get(keyOf(selection)) ?? defaultPosition(selection);
}
function remember() {
  try {
    localStorage.setItem(storageKey, JSON.stringify([...placements.values()]));
  } catch {
    status('Browser storage is unavailable. Export your placements to keep them.');
  }
}
function setPosition(selection, patch) {
  const previous = displayPosition(selection);
  if (!previous) return;
  const value = { ...previous, ...patch };
  value.x = clamp(Math.round(value.x), 2, width - 3);
  value.y = clamp(Math.round(value.y), 2, height - 3);
  value.rotationDeg = normalize(value.rotationDeg);
  placements.set(keyOf(selection), value);
  if ($('mirror').checked) {
    const opposite = { ...selection, facing: mirrorOf[selection.facing] };
    const oppositeBase = defaultPosition(opposite);
    if (oppositeBase) {
      const restored = displayPosition(opposite);
      const mirrored = { ...restored };
      if ('x' in patch) mirrored.x = width - 1 - value.x;
      if ('y' in patch) mirrored.y = value.y;
      if ('rotationDeg' in patch) mirrored.rotationDeg = normalize(180 - value.rotationDeg);
      if ('depth' in patch) mirrored.depth = value.depth;
      placements.set(keyOf(opposite), mirrored);
    }
  }
  remember();
  updateControls();
  render();
}
function updateControls() {
  const sel = pick();
  const position = displayPosition(sel);
  $('frame-number').textContent = (sel.frame + 1) + ' / ' + clipFor(sel).framesPerDirection;
  for (const id of ['x', 'y', 'angle', 'front', 'reset']) $(id).disabled = !position;
  if (!position) {
    for (const id of ['x', 'y', 'angle']) $(id).value = '';
    $('front').checked = false;
    return;
  }
  $('x').value = position.x;
  $('y').value = position.y;
  $('angle').value = Math.round(position.rotationDeg);
  $('front').checked = position.depth === 'front';
}
function drawTile(c, sheet, row, frame) {
  c.drawImage(sheet, frame * width, row * height, width, height, 0, 0, width, height);
}
function drawEditedSword(result, hand, position, s, row, frame) {
  const src = weapons[hand];
  const { pivot } = manifest.weapon[hand];
  const flipped = s.artFacing === 'sw' || s.artFacing === 'nw';
  const big = high.getContext('2d');
  big.clearRect(0, 0, high.width, high.height);
  big.save();
  big.imageSmoothingEnabled = false;
  big.translate(position.x * sample, position.y * sample);
  big.rotate(radians(position.rotationDeg));
  if (flipped) big.scale(1, -1);
  big.drawImage(src, -pivot.x * sample, -pivot.y * sample, src.width * sample, src.height * sample);
  big.restore();

  const part = piece.getContext('2d', { willReadFrequently: true });
  part.clearRect(0, 0, width, height);
  part.imageSmoothingEnabled = true;
  part.drawImage(high, 0, 0, width, height);
  const bitmap = part.getImageData(0, 0, width, height);
  for (let i = 3; i < bitmap.data.length; i += 4) bitmap.data[i] = bitmap.data[i] >= 112 ? 255 : 0;
  part.putImageData(bitmap, 0, 0);
  const rear = s.artFacing === 'nw' || s.artFacing === 'ne';
  if (rear && position.depth !== 'front') {
    part.globalCompositeOperation = 'destination-out';
    part.drawImage(original, 0, 0);
    part.globalCompositeOperation = 'source-over';
  }

  const g = s[hand].grip;
  const caps = scratch.getContext('2d');
  caps.clearRect(0, 0, width, height);
  drawTile(caps, clipArt[hand], row, frame);
  part.drawImage(scratch, g.x - 1, g.y - 2, 3, 4, position.x - 1, position.y - 2, 3, 4);
  result.drawImage(piece, 0, 0);
}
function tipFor(selection, position) {
  if (!placements.has(keyOf(selection))) return socket(selection)[selection.hand].tip;
  const { pivot, tip } = manifest.weapon[selection.hand];
  const theta = radians(position.rotationDeg);
  const mirrored = ['sw','nw'].includes(socket(selection).artFacing);
  const ox = tip.x - pivot.x;
  const oy = (tip.y - pivot.y) * (mirrored ? -1 : 1);
  return { x: position.x + ox * Math.cos(theta) - oy * Math.sin(theta),
           y: position.y + ox * Math.sin(theta) + oy * Math.cos(theta) };
}
function render() {
  ctx.clearRect(0, 0, $('preview').width, $('preview').height);
  if (!clipArt) return;
  const sel = pick();
  const row = manifest.rowOrder.indexOf(sel.facing);
  const s = socket(sel);
  const body = original.getContext('2d');
  body.clearRect(0, 0, width, height);
  drawTile(body, clipArt.body, row, sel.frame);
  const composition = scene.getContext('2d');
  composition.clearRect(0, 0, width, height);
  composition.drawImage(original, 0, 0);
  for (const hand of s.drawOrder) {
    const placement = placements.get(keyOf({ ...sel, hand }));
    if (placement) drawEditedSword(composition, hand, placement, s, row, sel.frame);
    else drawTile(composition, clipArt[hand], row, sel.frame);
  }
  const ground = manifest.groundAnchor;
  ctx.save();
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#465873';
  ctx.lineWidth = .3;
  ctx.beginPath();
  ctx.moveTo(ground.x - 32, ground.y);
  ctx.lineTo(ground.x, ground.y - 16);
  ctx.lineTo(ground.x + 32, ground.y);
  ctx.lineTo(ground.x, ground.y + 16);
  ctx.closePath();
  ctx.stroke();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(scene, 0, 0);
  const position = displayPosition(sel);
  if ($('markers').checked && position) {
    const tip = tipFor(sel, position);
    ctx.strokeStyle = '#91e8ed';
    ctx.lineWidth = .6;
    ctx.strokeRect(position.x - 2.3, position.y - 2.3, 4.6, 4.6);
    ctx.strokeStyle = '#ffc97a';
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 2.1, 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}
function pause() {
  running = false;
  $('play').textContent = 'Play';
}
function chooseFrame(frame) {
  $('frame').value = frame + 1;
  updateControls();
  render();
}
function tick(now) {
  if (!running) return;
  const spec = clipFor(pick());
  elapsed += now - lastTick;
  lastTick = now;
  let frame = pick().frame;
  while (elapsed >= spec.durationMs[frame]) {
    const dwell = spec.durationMs[frame];
    if (!dwell || frame === spec.framesPerDirection - 1 && spec.playback !== 'loop') {
      pause();
      break;
    }
    elapsed -= dwell;
    frame = (frame + 1) % spec.framesPerDirection;
  }
  if (frame !== pick().frame) chooseFrame(frame);
  if (running) requestAnimationFrame(tick);
}
async function changeClip() {
  pause();
  clipArt = null;
  render();
  const name = $('clip').value;
  const id = ++loadId;
  $('frame').max = clipFor(pick()).framesPerDirection;
  $('frame').value = 1;
  const patterns = { body: manifest.bodySheetPattern, ...manifest.handWeaponSheetPatterns };
  if (!clips.has(name)) {
    const entries = await Promise.all(Object.entries(patterns)
      .map(async ([k, pattern]) => [k, await image(pattern.replace('{action}', name))]));
    clips.set(name, Object.fromEntries(entries));
  }
  if (id !== loadId) return;
  clipArt = clips.get(name);
  updateControls();
  render();
  status(placements.size ? placements.size + ' placements in your draft.' : 'Ready to align both katanas.');
}
function readPlacements(entries) {
  if (!Array.isArray(entries)) throw new Error('Expected a list of Samurai placements.');
  const result = new Map();
  for (const entry of entries) {
    if (!entry || !Object.hasOwn(manifest.clips,entry.clip) || !manifest.rowOrder.includes(entry.facing)
      || !hands.includes(entry.hand) || !Number.isInteger(entry.frame) || !defaultPosition(entry)
      || !Number.isInteger(entry.x) || entry.x < 2 || entry.x > width - 3
      || !Number.isInteger(entry.y) || entry.y < 2 || entry.y > height - 3
      || !Number.isFinite(entry.rotationDeg) || Math.abs(entry.rotationDeg) > 360
      || !['auto','front'].includes(entry.depth)) throw new Error('An entry has an invalid frame, position or angle.');
    const key = keyOf(entry);
    if (result.has(key)) throw new Error('The file has duplicate placements.');
    result.set(key, entry);
  }
  return result;
}
function reloadDraft(entries) {
  const restored = readPlacements(entries);
  placements.clear();
  for (const [key,value] of restored) placements.set(key,value);
}
function pointer(event) {
  const rect = $('preview').getBoundingClientRect();
  return { x: (event.clientX - rect.left) * width / rect.width,
           y: (event.clientY - rect.top) * height / rect.height };
}
function bind() {
  $('clip').onchange = () => changeClip().catch((error) => status(error.message));
  for (const id of ['facing','hand','frame','markers']) $(id).oninput = () => { pause(); updateControls(); render(); };
  for (const [id,delta] of [['prev',-1],['next',1]]) $(id).onclick = () => {
    pause();
    const sel=pick();
    chooseFrame(clamp(sel.frame+delta,0,clipFor(sel).framesPerDirection-1));
  };
  $('play').onclick = () => {
    if (running) { pause(); return; }
    if (pick().frame === clipFor(pick()).framesPerDirection - 1) chooseFrame(0);
    running = true;
    elapsed = 0;
    lastTick = performance.now();
    $('play').textContent = 'Pause';
    requestAnimationFrame(tick);
  };
  for (const [id,name] of [['x','x'],['y','y'],['angle','rotationDeg']]) $(id).onchange = (event) => {
    const v = event.target.valueAsNumber;
    if (Number.isFinite(v)) setPosition(pick(), { [name]: v });
    else updateControls();
  };
  $('front').onchange = () => setPosition(pick(), { depth: $('front').checked ? 'front' : 'auto' });
  $('reset').onclick = () => {
    const sel = pick();
    placements.delete(keyOf(sel));
    if ($('mirror').checked) placements.delete(keyOf({ ...sel, facing:mirrorOf[sel.facing] }));
    remember(); updateControls(); render();
  };
  $('preview').onpointerdown = (event) => {
    if (!$('markers').checked) return;
    const sel = pick();
    const position = displayPosition(sel);
    if (!position) return;
    const p = pointer(event);
    const tip = tipFor(sel, position);
    if (Math.hypot(p.x-position.x, p.y-position.y) <= 5) dragging = 'grip';
    else if (Math.hypot(p.x-tip.x, p.y-tip.y) <= 6) dragging = 'tip';
    else return;
    pause();
    $('preview').setPointerCapture(event.pointerId);
  };
  $('preview').onpointermove = (event) => {
    if (!dragging) return;
    const sel = pick();
    const p = pointer(event);
    if (dragging === 'grip') setPosition(sel,p);
    else {
      const grip = displayPosition(sel);
      const flipped = ['sw','nw'].includes(socket(sel).artFacing);
      const aim = degrees(Math.atan2(p.y-grip.y,p.x-grip.x));
      setPosition(sel,{ rotationDeg:aim-(flipped ? -1 : 1)*swordAngle(sel.hand) });
    }
  };
  $('preview').onlostpointercapture = () => { dragging = null; };
  $('save').onclick = () => {
    const file = { version:1, character:'samurai', frames:[...placements.values()] };
    const url = URL.createObjectURL(new Blob([JSON.stringify(file,null,2)+'\n'],{ type:'application/json' }));
    const link = document.createElement('a');
    link.href=url;
    link.download='samurai-alignment.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status('Exported ' + placements.size + ' placements.');
  };
  $('load').onclick = () => $('file').click();
  $('file').onchange = async () => {
    try {
      const file = $('file').files[0];
      if (!file) return;
      const data = JSON.parse(await file.text());
      if (data?.version !== 1 || data.character !== 'samurai') throw new Error('Choose a Samurai alignment JSON export.');
      reloadDraft(data.frames);
      remember(); updateControls(); render();
      status('Imported ' + placements.size + ' placements.');
    } catch (error) {
      status(error.message);
    } finally {
      $('file').value = '';
    }
  };
}

try {
  const response = await fetch(base + 'animation-and-equipment.json');
  if (!response.ok) throw new Error('Could not open the Samurai animation manifest.');
  manifest = await response.json();
  ({ width,height } = manifest.frameSize);
  for (const canvas of [original,piece,scene,scratch]) { canvas.width=width; canvas.height=height; }
  high.width=width*sample; high.height=height*sample;
  $('preview').width=width*scale; $('preview').height=height*scale;
  $('x').min=2; $('x').max=width-3;
  $('y').min=2; $('y').max=height-3;
  for (const name of Object.keys(manifest.clips)) $('clip').add(new Option(name.replaceAll('-', ' '),name));
  for (const facing of manifest.rowOrder) $('facing').add(new Option(facing.toUpperCase(),facing));
  weapons = Object.fromEntries(await Promise.all(hands.map(async (hand) => [hand,await image(manifest.weapon[hand].file)])));
  try { reloadDraft(JSON.parse(localStorage.getItem(storageKey) || '[]')); } catch { /* invalid drafts can be replaced */ }
  await changeClip();
  bind();
} catch (error) {
  status(error.message);
}
