import { assetUrl, describeKit, getSocket, layersFor } from './character-alignment-catalog.js';
import { bindEquippedPreview, combatClass, poseAction } from './equipped-weapon-preview.js';

const byId = (id) => document.getElementById(id);
const ui = (id) => byId('wse-' + id);
const title = (name) => name.replace(/[-_]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const imported = new Map();
const projectKits = new Map();
const editor = ui('editor');
const preview = ui('preview');
const draftCache = new Map();
let characters = [];
let libraryRequest;
let selection = 0;
let clips = imported;
let clip;
let row = 0;
let frame = 0;
let tool = 'pencil';
let clipboard;
let stroke;
let playback = 0;
let previewFrame = 0;
const unexported = new Set();

function status(message, error = false) {
  ui('status').textContent = message;
  ui('status').classList.toggle('error', error);
}

function options(select, values, selected) {
  select.replaceChildren(...values.map(([value, name]) => new Option(name, value)));
  if (values.some(([value]) => value === selected)) select.value = selected;
}

async function json(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not load ' + url);
  return response.json();
}

async function loadLibrary() {
  try {
    characters = await json('/__tools/character-alignment');
    options(ui('character'), [
      ['imported', 'Imported sheets'],
      ...characters.map(({ id, name }) => [id, name]),
    ], imported.size ? 'imported' : 'gunner');
    options(ui('combat-character'), [
      ['', 'Choose a project character'],
      ...characters.filter(({ id }) => combatClass(id)).map(({ id, name }) => [id, name]),
    ]);
    await selectCharacter();
  } catch (error) {
    libraryRequest = undefined;
    status('Project characters could not load. You can still attach PNGs. ' + error.message, true);
  }
}

async function loadCharacter(entry) {
  if (!projectKits.has(entry.id)) {
    const read = (file) => json(assetUrl(entry.id, file));
    const [manifest, weapons, skills] = await Promise.all([
      read(entry.manifests[0]),
      Promise.all(entry.weapons.map(async (file) => [file, await read(file)])),
      Promise.all(entry.skillManifests.map(async (file) => [file, await read(file)])),
    ]);
    projectKits.set(entry.id, describeKit(entry, manifest, entry.manifests[0], weapons, skills));
  }
  return projectKits.get(entry.id);
}

function image(url) {
  const img = new Image();
  img.src = url;
  return img.decode().then(() => img);
}

function makeClip({ name, body, guide, width, height, rows, durations, socket, hand }) {
  const main = body ?? guide;
  const count = main.naturalWidth / width;
  if (!Number.isInteger(count) || count < 1 || main.naturalHeight !== rows.length * height) {
    throw new Error(`${title(name)} must fit a ${width} × ${height} grid with ${rows.length} rows.`);
  }
  if (body && guide && (guide.naturalWidth !== body.naturalWidth || guide.naturalHeight !== body.naturalHeight)) {
    throw new Error(`${title(name)} body and guide sheets must have matching dimensions.`);
  }
  return { name, body, guide, width, height, rows, durations, socket, hand, count,
    art: new Map(), history: new Map(), revision: 0 };
}

async function selectCharacter(keepReference = false) {
  const request = ++selection;
  stop();
  ui('workspace').hidden = true;
  ui('reference-field').hidden = true;
  const id = ui('character').value;
  ui('combat-character-field').hidden = id !== 'imported' || !imported.size || !characters.length;
  if (id === 'imported') {
    showClips(imported);
    return;
  }
  status('Loading character sheets…');
  try {
    const kit = await loadCharacter(characters.find((entry) => entry.id === id));
    if (request !== selection) return;
    const refs = kit.weapons.filter((weapon) => weapon.id === 'default'
      || Object.values(weapon.overlays).some((layers) => layers.main?.file || layers.off?.file));
    options(ui('reference'), refs.map((weapon) => [weapon.id, weapon.name]),
      keepReference ? ui('reference').value : id === 'gunner' ? 'brassfire-carbine' : 'default');
    ui('reference-field').hidden = refs.length < 2;
    const weapon = refs.find((ref) => ref.id === ui('reference').value);
    const cacheKey = id + '/' + weapon.id;
    if (!draftCache.has(cacheKey)) {
      const get = (path) => image(assetUrl(id, path));
      const results = await Promise.allSettled(Object.entries(kit.clips).map(async ([name, definition]) => {
        const layers = layersFor(kit, name, weapon);
        const hand = layers.main?.file || !layers.off?.file ? 'main' : 'off';
        const guide = layers[hand]?.file;
        const [body, reference] = await Promise.all([
          get(guide ? definition.body : definition.bare),
          guide ? get(guide) : undefined,
        ]);
        const item = makeClip({ name, body, guide: reference, width: kit.size.width,
          height: kit.size.height, rows: kit.rows, durations: definition.durations, hand,
          socket: (index, direction) => getSocket(kit, name, index, direction, hand) });
        return [name, item];
      }));
      if (request !== selection) return;
      const ready = results.filter((result) => result.status === 'fulfilled').map((result) => result.value);
      const errors = results.filter((result) => result.status === 'rejected').map((result) => result.reason.message);
      draftCache.set(cacheKey, { clips: new Map(ready), errors });
    }
    const draft = draftCache.get(cacheKey);
    showClips(draft.clips);
    if (draft.errors.length) status(draft.errors.join(' '), true);
  } catch (error) {
    if (request === selection) status(error.message, true);
  }
}

function showClips(next) {
  clips = next;
  options(ui('clip'), [...clips.keys()].map((name) => [name, title(name)]), 'idle');
  ui('workspace').hidden = !clips.size;
  status(clips.size ? '' : 'Attach a body or weapon guide PNG to start drawing.');
  updateCombatButton();
  if (clips.size) selectClip();
}

function selectedCombatCharacter() {
  const id = ui('character').value;
  return id === 'imported' ? ui('combat-character').value : id;
}

function updateCombatButton() {
  byId('sheet-equipped-preview').disabled = !combatClass(selectedCombatCharacter());
}

function selectClip() {
  stop();
  const selectedRow = ui('row').selectedOptions[0]?.textContent;
  clip = clips.get(ui('clip').value);
  options(ui('row'), clip.rows.map((direction, index) => [String(index), direction.toUpperCase()]),
    String(clip.rows.findIndex((direction) => direction.toUpperCase() === selectedRow)));
  row = Number(ui('row').value);
  frame = 0;
  for (const [canvas, zoom] of [[editor, Number(ui('zoom').value)], [preview, 4]]) {
    canvas.width = clip.width;
    canvas.height = clip.height;
    canvas.style.width = canvas.width * zoom + 'px';
  }
  ui('size').textContent = `${clip.width} × ${clip.height} px · ${clip.count} frames per direction`;
  ui('frames').replaceChildren(...Array.from({ length: clip.count }, (_, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = index + 1;
    button.setAttribute('aria-label', 'Edit frame ' + (index + 1));
    button.onclick = () => goTo(index);
    return button;
  }));
  render();
}

function importName(file, kind, bodyNames) {
  const name = slug(file.name.replace(/\.png$/i, '').replace(/-\d+dir$/i, ''));
  if (kind === 'body') {
    const marker = name.match(/(?:^|-)body-(.+)$/);
    if (marker) return marker[1];
  }
  const known = ['armor-piercing', 'quick-reload', ...bodyNames].sort((a, b) => b.length - a.length);
  return known.find((action) => name === action || name.endsWith('-' + action))
    ?? name.split('-').at(-1);
}

async function importSheets() {
  const width = ui('width').valueAsNumber;
  const height = ui('height').valueAsNumber;
  const duration = 1000 / ui('fps').valueAsNumber;
  const rows = ui('rows').value.split(',').map((value) => value.trim().toLowerCase());
  if (rows.some((value) => !value) || new Set(rows).size !== rows.length) {
    throw new Error('Enter distinct, comma-separated directions in sheet order.');
  }
  const bodyFiles = [...ui('body-files').files];
  const guideFiles = [...ui('guide-files').files];
  const explicit = slug(ui('import-name').value);
  if (!bodyFiles.length && !guideFiles.length) throw new Error('Choose at least one PNG.');
  if (explicit && (bodyFiles.length > 1 || guideFiles.length > 1)) {
    throw new Error('Leave the animation name blank when importing a batch.');
  }
  const group = new Map();
  for (const [kind, files] of [['body', bodyFiles], ['guide', guideFiles]]) {
    for (const file of files) {
      const name = explicit || importName(file, kind, [...group.keys(), ...imported.keys()]);
      if (!name) throw new Error('Enter an animation name for ' + file.name + '.');
      const item = group.get(name) ?? {};
      if (item[kind]) throw new Error('Two ' + kind + ' sheets resolve to ' + title(name) + '. Import them individually with distinct names.');
      item[kind] = file;
      group.set(name, item);
    }
  }
  const ready = await Promise.all([...group].map(async ([name, files]) => {
    const old = imported.get(name);
    const read = async (file, fallback) => {
      if (!file) return fallback;
      const url = URL.createObjectURL(file);
      try { return await image(url); }
      catch { throw new Error('Could not open ' + file.name + ' as a PNG.'); }
      finally { URL.revokeObjectURL(url); }
    };
    const [body, guide] = await Promise.all([read(files.body, old?.body), read(files.guide, old?.guide)]);
    const next = makeClip({ name, body, guide, width, height, rows, durations: [duration] });
    if (old?.art.size) {
      if (width !== old.width || height !== old.height || next.count !== old.count || String(rows) !== String(old.rows)) {
        throw new Error(`${title(name)} already has artwork on a different grid. Import with a new animation name to keep that artwork.`);
      }
      next.art = old.art;
      next.history = old.history;
      next.revision = old.revision;
    }
    return [name, next];
  }));
  for (const [name, next] of ready) {
    if (unexported.delete(imported.get(name))) unexported.add(next);
    imported.set(name, next);
  }
  ui('character').value = 'imported';
  await selectCharacter();
  ui('clip').value = ready[0][0];
  selectClip();
  ui('import').reset();
  ui('width').value = width;
  ui('height').value = height;
  ui('rows').value = rows.map((value) => value.toUpperCase()).join(', ');
  ui('fps').value = Math.round(1000 / duration);
  status(`Imported ${ready.length} ${ready.length === 1 ? 'animation' : 'animations'}.`);
}

function frameKey(index = frame) {
  return row * clip.count + index;
}

function surface() {
  const canvas = document.createElement('canvas');
  canvas.width = clip.width;
  canvas.height = clip.height;
  return canvas.getContext('2d', { willReadFrequently: true });
}

function tile(ctx, sheet, index, direction = row) {
  if (!sheet) return;
  const { width, height } = clip;
  ctx.drawImage(sheet, index * width, direction * height, width, height, 0, 0, width, height);
}

function renderCanvas(canvas, index, drawing) {
  const ctx = canvas.getContext('2d', { willReadFrequently: drawing });
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const socket = clip.socket?.(index, clip.rows[row]);
  const bodyVisible = ui('body').checked;
  if (bodyVisible && !socket?.behind) tile(ctx, clip.body, index);
  if (drawing && ui('guide').checked) {
    ctx.globalAlpha = Number(ui('opacity').value) / 100;
    tile(ctx, clip.guide, index);
    ctx.globalAlpha = 1;
  }
  if (drawing && ui('onion').checked) {
    const previous = clip.art.get(frameKey((index + clip.count - 1) % clip.count));
    if (previous) {
      ctx.globalAlpha = .25;
      ctx.drawImage(previous.canvas, 0, 0);
      ctx.globalAlpha = 1;
    }
  }
  const art = clip.art.get(frameKey(index));
  if (art) ctx.drawImage(art.canvas, 0, 0);
  if (bodyVisible && socket?.behind) tile(ctx, clip.body, index);
  if (drawing && ui('grip').checked && socket?.point && !socket.hidden) {
    ctx.strokeStyle = '#a9f4ff';
    ctx.strokeRect(Math.round(socket.point.x) - .5, Math.round(socket.point.y) - .5, 2, 2);
  }
}

function render() {
  renderCanvas(editor, frame, true);
  if (!playback) renderPreview(frame);
  const history = clip.history.get(frameKey());
  const buttons = ui('frames').children;
  for (let index = 0; index < buttons.length; index++) {
    buttons[index].setAttribute('aria-pressed', String(index === frame));
  }
  ui('prev').disabled = ui('next').disabled = ui('play').disabled = clip.count < 2;
  ui('undo').disabled = !history?.undo.length;
  ui('redo').disabled = !history?.redo.length;
  ui('trace').disabled = !clip.guide;
  ui('guide').disabled = ui('opacity').disabled = !clip.guide;
  ui('body').disabled = !clip.body;
  ui('grip').disabled = !clip.socket;
  ui('paste').disabled = clipboard?.width !== clip.width || clipboard?.height !== clip.height;
}

function renderPreview(index) {
  previewFrame = index;
  renderCanvas(preview, index, false);
  ui('position').textContent = `Frame ${index + 1} of ${clip.count}`;
}

function stop() {
  cancelAnimationFrame(playback);
  playback = 0;
  ui('play').textContent = 'Play';
}

function goTo(index) {
  stop();
  frame = (index + clip.count) % clip.count;
  render();
}

function play() {
  if (playback) {
    goTo(previewFrame);
    return;
  }
  let index = frame;
  let start = performance.now();
  const advance = (now) => {
    const duration = clip.durations[index] || clip.durations[0] || 100;
    if (now - start >= duration) {
      start = now;
      index = (index + 1) % clip.count;
    }
    renderPreview(index);
    playback = requestAnimationFrame(advance);
  };
  renderPreview(index);
  playback = requestAnimationFrame(advance);
  ui('play').textContent = 'Pause';
}

function beginEdit() {
  const key = frameKey();
  const art = clip.art.get(key) ?? surface();
  const history = clip.history.get(key) ?? { undo: [], redo: [] };
  history.undo.push(art.getImageData(0, 0, clip.width, clip.height));
  if (history.undo.length > 20) history.undo.shift();
  history.redo.length = 0;
  clip.art.set(key, art);
  clip.history.set(key, history);
  unexported.add(clip);
  clip.revision++;
  return art;
}

function editFrame(change) {
  change(beginEdit());
  render();
}

function changeHistory(from, to) {
  const history = clip.history.get(frameKey());
  const pixels = history?.[from].pop();
  if (!pixels) return;
  const art = clip.art.get(frameKey());
  history[to].push(art.getImageData(0, 0, clip.width, clip.height));
  art.putImageData(pixels, 0, 0);
  unexported.add(clip);
  clip.revision++;
  render();
}

function pointerPixel(event) {
  const bounds = editor.getBoundingClientRect();
  return {
    x: Math.floor((event.clientX - bounds.left) * editor.width / bounds.width),
    y: Math.floor((event.clientY - bounds.top) * editor.height / bounds.height),
  };
}

function paintLine(art, from, to, erase) {
  let { x, y } = from;
  const dx = Math.abs(to.x - x), dy = -Math.abs(to.y - y);
  const sx = Math.sign(to.x - x), sy = Math.sign(to.y - y);
  let error = dx + dy;
  art.fillStyle = ui('color').value;
  for (;;) {
    if (erase) art.clearRect(x, y, 1, 1);
    else art.fillRect(x, y, 1, 1);
    if (x === to.x && y === to.y) break;
    const doubled = 2 * error;
    if (doubled >= dy) { error += dy; x += sx; }
    if (doubled <= dx) { error += dx; y += sy; }
  }
}

function setTool(next) {
  tool = next;
  for (const button of document.querySelectorAll('[data-sheet-tool]')) {
    button.setAttribute('aria-pressed', String(button.dataset.sheetTool === tool));
  }
}

editor.oncontextmenu = (event) => event.preventDefault();
editor.onpointerdown = (event) => {
  if (stroke || ![0, 2].includes(event.button)) return;
  const pixel = pointerPixel(event);
  if (tool === 'picker' && event.button === 0) {
    const sample = surface();
    if (ui('body').checked) tile(sample, clip.body, frame);
    if (ui('guide').checked) tile(sample, clip.guide, frame);
    const art = clip.art.get(frameKey());
    if (art) sample.drawImage(art.canvas, 0, 0);
    const rgba = sample.getImageData(pixel.x, pixel.y, 1, 1).data;
    if (rgba[3]) ui('color').value = '#' + Array.from(rgba.slice(0, 3), (v) => v.toString(16).padStart(2, '0')).join('');
    setTool('pencil');
    return;
  }
  const erase = event.button === 2 || tool === 'eraser';
  const art = beginEdit();
  stroke = { pointer: event.pointerId, art, erase, pixel };
  editor.setPointerCapture(event.pointerId);
  paintLine(art, pixel, pixel, erase);
  render();
};
editor.onpointermove = (event) => {
  if (event.pointerId !== stroke?.pointer) return;
  const pixel = pointerPixel(event);
  paintLine(stroke.art, stroke.pixel, pixel, stroke.erase);
  stroke.pixel = pixel;
  render();
};
editor.onlostpointercapture = (event) => {
  if (event.pointerId === stroke?.pointer) stroke = undefined;
};

async function downloadSheet() {
  const exported = clip;
  const revision = clip.revision;
  const canvas = document.createElement('canvas');
  canvas.width = clip.width * clip.count;
  canvas.height = clip.height * clip.rows.length;
  const ctx = canvas.getContext('2d');
  for (const [key, art] of clip.art) {
    ctx.drawImage(art.canvas, (key % clip.count) * clip.width, Math.floor(key / clip.count) * clip.height);
  }
  const name = `${slug(ui('name').value) || 'new-weapon'}-${clip.name}-${clip.rows.length}dir.png`;
  const blob = await new Promise((resolve) => canvas.toBlob(resolve));
  if (!blob) throw new Error('Could not export ' + name + '.');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  if (exported.revision === revision) unexported.delete(exported);
  status('Downloaded ' + name + '.');
}

function switchMode(draw) {
  byId('weapon-sprite-mode').hidden = draw;
  byId('weapon-sheet-mode').hidden = !draw;
  byId('weapon-mode-sprite').setAttribute('aria-pressed', String(!draw));
  byId('weapon-mode-sheets').setAttribute('aria-pressed', String(draw));
  if (draw) libraryRequest ??= loadLibrary();
  else if (playback) goTo(previewFrame);
}

byId('weapon-mode-sprite').onclick = () => switchMode(false);
byId('weapon-mode-sheets').onclick = () => switchMode(true);
ui('character').onchange = () => selectCharacter();
ui('combat-character').onchange = updateCombatButton;
ui('reference').onchange = () => selectCharacter(true);
ui('clip').onchange = selectClip;
ui('row').onchange = () => { row = Number(ui('row').value); render(); };
ui('play').onclick = play;
ui('prev').onclick = () => goTo(previewFrame - 1);
ui('next').onclick = () => goTo(previewFrame + 1);
ui('zoom').onchange = () => { editor.style.width = editor.width * Number(ui('zoom').value) + 'px'; };
for (const id of ['body', 'guide', 'onion', 'opacity', 'grip']) {
  ui(id).oninput = render;
}
for (const button of document.querySelectorAll('[data-sheet-tool]')) {
  button.onclick = () => setTool(button.dataset.sheetTool);
}
ui('undo').onclick = () => changeHistory('undo', 'redo');
ui('redo').onclick = () => changeHistory('redo', 'undo');
ui('copy').onclick = () => {
  const art = clip.art.get(frameKey()) ?? surface();
  clipboard = art.getImageData(0, 0, clip.width, clip.height);
  status('Frame copied. Select a frame and paste.');
  render();
};
ui('paste').onclick = () => editFrame((art) => art.putImageData(clipboard, 0, 0));
ui('clear').onclick = () => editFrame((art) => art.clearRect(0, 0, clip.width, clip.height));
ui('trace').onclick = () => editFrame((art) => {
  art.globalCompositeOperation = 'destination-over';
  tile(art, clip.guide, frame);
  art.globalCompositeOperation = 'source-over';
});
ui('import').onsubmit = async (event) => {
  event.preventDefault();
  const submit = ui('import').querySelector('button[type="submit"]');
  submit.disabled = true;
  try { await importSheets(); }
  catch (error) { status(error.message, true); }
  finally { submit.disabled = false; }
};
ui('export').onclick = () => downloadSheet().catch((error) => status(error.message, true));
bindEquippedPreview(byId('sheet-equipped-preview'), () => {
  const id = selectedCombatCharacter();
  const character = characters.find((entry) => entry.id === id);
  const drafts = clips;
  const custom = ui('name').value.trim();
  const isImported = ui('character').value === 'imported';
  const weaponName = isImported ? 'Imported weapon' : ui('reference').selectedOptions[0]?.textContent;
  return {
    classId: id,
    label: [character?.name, custom || weaponName].filter(Boolean).join(' · '),
    preferred: clip.name,
    weaponId: isImported ? undefined : ui('reference').value,
    note: isImported
      ? 'Imported art uses matching animation names, directions, and frame sizes. Other frames use the default weapon.'
      : 'Unpainted frames use the equipped reference.',
    weaponFrame: (pose, actor) => {
      const action = poseAction(pose);
      const draft = drafts.get(action) ?? (action === 'attack' ? drafts.get('cast') : undefined);
      const size = actor.anim.frameSize;
      if (!draft || draft.width !== size.width || draft.height !== size.height || pose.index >= draft.count) return;
      const direction = draft.rows.indexOf(pose.direction);
      if (direction < 0) return;
      const art = draft.art.get(direction * draft.count + pose.index);
      return art && { canvas: art.canvas, x: 0, y: 0, offhand: draft.hand === 'off' };
    },
  };
});
document.addEventListener('keydown', (event) => {
  if (byId('weapon-sheet-mode').hidden || ui('workspace').hidden || byId('equipped-preview').open
    || event.target.closest('input, select, textarea')) return;
  const key = event.key.toLowerCase();
  if ((event.ctrlKey || event.metaKey) && ['z', 'y'].includes(key)) {
    event.preventDefault();
    if (key === 'y' || event.shiftKey) changeHistory('redo', 'undo');
    else changeHistory('undo', 'redo');
  }
});
window.addEventListener('beforeunload', (event) => {
  if (!unexported.size) return;
  event.preventDefault();
  event.returnValue = '';
});
