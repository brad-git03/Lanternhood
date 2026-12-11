// Animation Viewer: four-direction playback and QA for every character and monster kit.
// Kits, layers and clips are discovered from the asset folders, so new kits show up without edits here.

const DIRS = ['se', 'sw', 'nw', 'ne'];
const DIR_NAMES = { se: 'SE', sw: 'SW', nw: 'NW', ne: 'NE' };
// Room scale: tiles are 71 × 37 world px and actors draw at 2×, so one tile is 35.5 × 18.5 sprite px.
const TILE = { hw: 17.75, hh: 9.25 };
// Facing as a grid axis: SE is +gx (screen down-right), SW is +gy (down-left).
const MOVE_GRID = { se: [1, 0], sw: [0, 1], nw: [-1, 0], ne: [0, -1] };
const BASE_ORDER = ['idle', 'walk', 'attack', 'cast', 'mine', 'plant', 'chop', 'fish', 'reel', 'caught'];
const CUE_KEYS = ['impactIndex', 'releaseIndex', 'drawIndex', 'launchIndex', 'equipmentDropIndex', 'castReleaseIndex', 'moveStartIndex'];

const jsonFiles = import.meta.glob(
  ['/assets/characters/**/*.json', '/assets/monsters/**/*.json', '!**/source/**', '!**/originals/**', '!**/variants/**'],
  { eager: true, import: 'default' },
);
const pngFiles = new Set(Object.keys(import.meta.glob(
  ['/assets/characters/**/*.png', '/assets/monsters/**/*.png', '!**/source/**', '!**/originals/**', '!**/variants/**'],
  { query: '?url', import: 'default' },
)));

const dirOf = (p) => p.slice(0, p.lastIndexOf('/'));
const baseOf = (p) => p.slice(p.lastIndexOf('/') + 1);
const titleCase = (s) => s.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const resolve = (dir, file) => {
  const parts = (dir + '/' + file).split('/');
  const out = [];
  for (const part of parts) {
    if (part === '..') out.pop();
    else if (part !== '.') out.push(part);
  }
  return out.join('/');
};

// ---------------------------------------------------------------- discovery

function discoverKits() {
  const kits = new Map();
  const variantDirs = new Map();
  for (const path of pngFiles) {
    if (!path.endsWith('-4dir.png')) continue;
    let dir = dirOf(path);
    const w = dir.match(/^(.*)\/weapons\/([^/]+)$/);
    if (w) {
      if (!variantDirs.has(dir)) variantDirs.set(dir, { dir, id: w[2], owner: w[1], sheets: [] });
      variantDirs.get(dir).sheets.push(path);
      continue;
    }
    if (dir.endsWith('/skills')) dir = dirOf(dir);
    if (!kits.has(dir)) kits.set(dir, { dir, sheets: [], variants: [] });
    kits.get(dir).sheets.push(path);
  }
  for (const v of variantDirs.values()) {
    const owner = kits.get(v.owner + '/modular') ?? kits.get(v.owner);
    if (!owner) continue;
    const meta = jsonFiles[v.dir + '/weapon.json'];
    v.name = meta?.name ?? titleCase(v.id);
    owner.variants.push(v);
  }
  const list = [];
  for (const kit of kits.values()) {
    const m = kit.dir.match(/^\/assets\/(characters|monsters)\/([^/]+)(?:\/(.+))?$/);
    if (!m) continue;
    kit.group = m[1] === 'characters' ? 'Characters' : 'Monsters';
    kit.label = titleCase(m[2]) + (m[3] && m[3] !== 'modular' ? ` · ${m[3]}` : '');
    kit.id = kit.dir.replace('/assets/', '');
    list.push(kit);
  }
  list.sort((a, b) => a.group.localeCompare(b.group) || a.label.localeCompare(b.label));
  return list;
}

function jsonsIn(dir) {
  return Object.entries(jsonFiles).filter(([p]) => dirOf(p) === dir).map(([path, data]) => ({ path, data }));
}

// Builds the playable description of a kit from its manifests and sheet names.
function buildKit(kit) {
  if (kit.built) return kit.built;
  const own = jsonsIn(kit.dir);
  const skills = jsonsIn(kit.dir + '/skills');
  const score = (j) => (j.clips || j.frames ? 10 : 0) + (j.frameSize ? 5 : 0) + Object.keys(j).length / 100;
  const manifest = own.map((j) => j.data).filter((j) => j && typeof j === 'object' && !Array.isArray(j))
    .sort((a, b) => score(b) - score(a))[0] ?? {};
  const skillManifest = skills.map((j) => j.data).find((j) => j?.clips) ?? null;

  const clipOf = (action) => manifest.clips?.[action] ?? skillManifest?.clips?.[action] ?? null;
  const rows = manifest.rowOrder ?? manifest.directionOrder ?? DIRS;
  const known = new Set(BASE_ORDER.concat('death'));
  for (const k of Object.keys(manifest.clips ?? {})) known.add(k);
  for (const d of rows) for (const k of Object.keys(manifest.frames?.[d] ?? {})) known.add(k);
  for (const k of Object.keys(skillManifest?.clips ?? {})) known.add(k);

  const split = (path) => {
    const stem = baseOf(path).replace(/-4dir\.png$/, '');
    let best = null;
    for (const k of known) if (stem.endsWith('-' + k) && (!best || k.length > best.length)) best = k;
    if (!best) return null;
    return { prefix: stem.slice(0, -best.length - 1), action: best };
  };
  const group = (sheets) => {
    const layers = new Map();
    for (const path of sheets) {
      const s = split(path);
      if (!s) continue;
      if (!layers.has(s.prefix)) layers.set(s.prefix, { prefix: s.prefix, files: {} });
      layers.get(s.prefix).files[s.action] = path;
    }
    for (const l of layers.values()) l.skillsOnly = Object.values(l.files).every((p) => p.includes('/skills/'));
    return layers;
  };

  const layerMap = group(kit.sheets);
  const prefixes = [...layerMap.keys()];
  let kitPrefix = prefixes.length ? commonTokens(prefixes) : '';
  if (prefixes.length === 1) kitPrefix = prefixes[0].replace(/-body$/, '');
  const layers = [...layerMap.values()].map((l) => describeLayer(l, kitPrefix));

  const frameSize = manifest.frameSize ?? skillManifest?.frameSize ?? null;
  const groundAnchor = manifest.groundAnchor ?? skillManifest?.groundAnchor ?? null;
  const effectOffset = manifest.effectOffset ?? skillManifest?.effectOffset ?? null;

  // Runtime weapons that the game rotates per frame (Warden family, Wizard, Priest, Miner).
  let runtime = null;
  const hasOverlay = layers.some((l) => l.kind === 'overlay');
  if (manifest.weaponTemplate) {
    const t = manifest.weaponTemplate;
    runtime = {
      label: 'Sword (runtime grip)', url: resolve(kit.dir, t.file), pivot: t.pivot,
      grip: (action, dir, i) => {
        const sc = skillManifest?.clips?.[action];
        if (sc) return sc.frames?.[dir]?.[i]?.sword ?? null;
        return manifest.frames?.[dir]?.[action]?.[i] ?? null;
      },
    };
  } else if (manifest.weapon?.cuffPivot && !hasOverlay) {
    const w = manifest.weapon;
    runtime = {
      label: `${titleCase(baseOf(w.file).replace(/\.png$/, '').replace(/-with-grip$/, ''))} (runtime grip)`,
      url: resolve(kit.dir, w.file), pivot: w.cuffPivot,
      grip: (action, dir, i) => manifest.frames?.[dir]?.[action]?.[i] ?? null,
    };
  }
  let shield = null;
  if (skillManifest?.shield?.file) {
    const skillsDir = kit.dir + '/skills';
    shield = {
      url: resolve(skillsDir, skillManifest.shield.file), pivot: skillManifest.shield.pivot,
      grip: (action, dir, i) => skillManifest.clips?.[action]?.frames?.[dir]?.[i]?.shield ?? null,
    };
  }

  const actionSet = new Set();
  for (const l of layers) for (const a of Object.keys(l.files)) actionSet.add(a);
  for (const [name, clip] of Object.entries(manifest.clips ?? {})) {
    if (clip?.bodyAction && actionSet.has(clip.bodyAction)) actionSet.add(name);
  }
  const clipOrder = Object.keys(manifest.clips ?? {}).concat(Object.keys(skillManifest?.clips ?? {}));
  const rank = (a) => {
    if (a === 'death') return 1000;
    const b = BASE_ORDER.indexOf(a);
    if (b >= 0) return b;
    const c = clipOrder.indexOf(a);
    return 100 + (c >= 0 ? c : 50);
  };
  const actions = [...actionSet].sort((a, b) => rank(a) - rank(b));
  const isSkill = (a) => !BASE_ORDER.includes(a) && a !== 'death';

  const effects = collectEffects([...own, ...skills]);
  const variants = kit.variants.map((v) => {
    const vLayers = [...group(v.sheets).values()].map((l) => ({ ...describeLayer(l, kitPrefix), variant: true }));
    const vEffects = collectEffects(jsonsIn(v.dir), `${v.name}: `);
    return { ...v, layers: vLayers, effects: vEffects };
  });

  kit.built = {
    manifest, skillManifest, clipOf, rows, layers, frameSize, groundAnchor, effectOffset,
    runtime, shield, actions, isSkill, effects, variants,
    moveSpeed: manifest.movement?.tilesPerSecond ?? manifest.combat?.moveSpeedTilesPerSecond
      ?? manifest.moveSpeedTilesPerSecond ?? 1.6,
  };
  return kit.built;
}

function commonTokens(list) {
  const split = list.map((s) => s.split('-'));
  const out = [];
  for (let i = 0; ; i++) {
    const t = split[0][i];
    if (t === undefined || !split.every((s) => s[i] === t)) break;
    out.push(t);
  }
  return out.join('-');
}

function describeLayer(l, kitPrefix) {
  let label = l.prefix.startsWith(kitPrefix) ? l.prefix.slice(kitPrefix.length).replace(/^-/, '') : l.prefix;
  if (!label) label = 'sprite';
  let kind = 'overlay';
  if (label === 'sprite') kind = 'baked';
  else if (label === 'body') kind = 'body';
  else if (label === 'cuff') kind = 'cuff';
  else if (/(^|-)(fx|glow|effect)/.test(label)) kind = 'fx';
  return { ...l, label, kind };
}

// Effect sheets come in a few manifest shapes; accept any object that names a PNG and a frame size.
function collectEffects(jsons, namePrefix = '') {
  const out = [];
  const seen = new Set();
  const visit = (obj, dir, path) => {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) { obj.forEach((v, i) => visit(v, dir, path)); return; }
    const img = typeof obj.image === 'string' ? obj.image : typeof obj.file === 'string' ? obj.file : null;
    const hasSize = obj.frameSize?.width || obj.frameWidth;
    if (img && /\.png$/.test(img) && hasSize) {
      const url = resolve(dir, img);
      if (pngFiles.has(url) && !url.endsWith('-4dir.png')) {
        const key = url + '|' + path.join('.');
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ name: namePrefix + (path.length ? path.join(' · ') : titleCase(baseOf(url).replace(/\.png$/, ''))), url, spec: obj });
        }
      }
      return;
    }
    for (const [k, v] of Object.entries(obj)) {
      if (v && typeof v === 'object') visit(v, dir, path.concat(k));
    }
  };
  for (const j of jsons) {
    const stem = baseOf(j.path).replace(/\.json$/, '');
    const generic = /animation|equipment|skill-effects|effects|weapon-grips|skill-animations|weapon$/.test(stem);
    visit(j.data, dirOf(j.path), generic ? [] : [titleCase(stem)]);
  }
  return out;
}

// ---------------------------------------------------------------- images

const imageCache = new Map();
function loadImage(url) {
  if (!imageCache.has(url)) {
    imageCache.set(url, new Promise((ok) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => ok(null);
      img.src = url;
    }));
  }
  return imageCache.get(url);
}

// ---------------------------------------------------------------- state

const $ = (id) => document.getElementById(id);
const kits = discoverKits();
const state = {
  kit: null, built: null, variant: '', action: 'walk', effect: null,
  layerOn: new Map(), runtimeOn: true, shieldOn: true,
  playing: true, t: 0, last: performance.now(),
  clip: null, // resolved clip for the current selection
  zoom: 2,
};

function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  return { kit: p.get('kit'), action: p.get('action'), variant: p.get('weapon') ?? '', effect: p.get('effect') };
}
function writeHash() {
  const p = new URLSearchParams();
  if (state.kit) p.set('kit', state.kit.id);
  if (state.effect) p.set('effect', state.effect.name);
  else p.set('action', state.action);
  if (state.variant) p.set('weapon', state.variant);
  history.replaceState(null, '', '#' + p.toString());
}

// ---------------------------------------------------------------- selection

function populateKits() {
  const sel = $('kit');
  sel.innerHTML = '';
  for (const groupName of ['Characters', 'Monsters']) {
    const og = document.createElement('optgroup');
    og.label = groupName;
    for (const k of kits.filter((x) => x.group === groupName)) {
      const o = document.createElement('option');
      o.value = k.id;
      o.textContent = k.label;
      og.append(o);
    }
    sel.append(og);
  }
  $('title').textContent = `${kits.length} kits found in assets/characters and assets/monsters`;
}

function activeLayers() {
  const b = state.built;
  const v = b.variants.find((x) => x.id === state.variant);
  if (!v) return b.layers;
  const replaced = new Set(v.layers.map((l) => l.prefix));
  return b.layers.filter((l) => !replaced.has(l.prefix)).concat(v.layers);
}

function defaultLayerVisibility() {
  const b = state.built;
  const layers = activeLayers();
  const v = b.variants.find((x) => x.id === state.variant);
  state.layerOn = new Map();
  const has = (kind) => layers.some((l) => l.kind === kind && !l.variant);
  const equipped = has('cuff') && (layers.some((l) => l.kind === 'overlay') || b.runtime || v);
  const base = equipped ? 'cuff' : has('body') ? 'body' : has('cuff') ? 'cuff' : 'baked';
  let variantMatches = false;
  if (v) variantMatches = v.layers.some((l) => b.layers.some((k) => k.prefix === l.prefix));
  for (const l of layers) {
    let on;
    if (l.kind === 'fx') on = true;
    else if (l.kind === 'overlay') {
      if (l.variant) on = !variantMatches || b.layers.some((k) => k.prefix === l.prefix);
      else if (l.skillsOnly && layers.some((x) => x.kind === 'overlay' && !x.skillsOnly)) on = false;
      else on = !v || v.layers.some((x) => x.prefix === l.prefix);
    } else on = l.kind === base && !l.variant;
    state.layerOn.set(l.prefix, on);
  }
  state.runtimeOn = !v;
}

function selectKit(id, opts = {}) {
  const kit = kits.find((k) => k.id === id) ?? kits[0];
  state.kit = kit;
  state.built = buildKit(kit);
  $('kit').value = kit.id;
  const vs = $('variant');
  vs.innerHTML = '<option value="">Default</option>' +
    state.built.variants.map((v) => `<option value="${v.id}">${escapeHtml(v.name)}</option>`).join('');
  state.variant = state.built.variants.some((v) => v.id === opts.variant) ? opts.variant : '';
  vs.value = state.variant;
  vs.disabled = state.built.variants.length === 0;
  defaultLayerVisibility();
  $('tread').value = String(state.built.moveSpeed);
  const effects = allEffects();
  const fx = opts.effect ? effects.find((e) => e.name === opts.effect) : null;
  const action = opts.action && state.built.actions.includes(opts.action) ? opts.action
    : state.built.actions.includes(state.action) ? state.action
    : state.built.actions.includes('walk') ? 'walk' : state.built.actions[0];
  if (fx) selectEffect(fx); else selectAction(action);
}

function allEffects() {
  const v = state.built.variants.find((x) => x.id === state.variant);
  return state.built.effects.concat(v ? v.effects : []);
}

function selectAction(action) {
  state.effect = null;
  state.action = action;
  state.t = 0;
  refresh();
}

function selectEffect(fx) {
  state.effect = fx;
  state.t = 0;
  refresh();
}

let refreshToken = 0;
let refreshDone = 0;
async function refresh() {
  const token = ++refreshToken;
  writeHash();
  renderChips();
  renderLayerControls();
  $('status').textContent = 'Loading sheets…';
  const clip = state.effect ? await prepareEffect(state.effect) : await prepareClip(state.action);
  if (token !== refreshToken) return;
  state.clip = clip;
  refreshDone = token;
  $('status').textContent = clip.status ?? '';
  layoutPanels();
  renderSheet();
  renderIssues();
}

// ---------------------------------------------------------------- clip preparation

async function prepareClip(action) {
  const b = state.built;
  const clipDef = b.clipOf(action) ?? {};
  const layers = activeLayers().filter((l) => state.layerOn.get(l.prefix));
  const fileFor = (l) => l.files[action] ?? (clipDef.bodyAction && (l.kind === 'body' || l.kind === 'cuff' || l.kind === 'baked') ? l.files[clipDef.bodyAction] : null)
    ?? (clipDef.gearAction ? l.files[clipDef.gearAction] : null) ?? (clipDef.bodyAction ? l.files[clipDef.bodyAction] : null);
  const sheetLayers = [];
  for (const l of layers) {
    const url = fileFor(l);
    if (!url) continue;
    sheetLayers.push({ layer: l, url, img: await loadImage(url) });
  }
  const loaded = sheetLayers.filter((s) => s.img);
  if (!loaded.length) {
    return { empty: true, status: 'No visible layer has a sheet for this clip. Turn on a layer.', frames: 0, durations: [] };
  }
  const ref = loaded.find((s) => s.layer.kind !== 'fx') ?? loaded[0];
  const fh = b.frameSize?.height ?? ref.img.height / 4;
  let count = clipDef.framesPerDirection ?? clipDef.durationMs?.length ?? null;
  const fw = b.frameSize?.width ?? (count ? ref.img.width / count : fh);
  if (!count) count = Math.round(ref.img.width / fw);
  const anchor = b.groundAnchor ?? { x: fw / 2, y: fh - 3 };

  let durations = clipDef.durationMs?.slice(0, count);
  if (!durations || durations.length < count) durations = Array.from({ length: count }, (_, i) => durations?.[i] ?? 100);
  const playback = clipDef.playback ?? (action === 'death' ? 'hold-last' : ['idle', 'walk'].includes(action) ? 'loop' : 'once');

  const cues = {};
  for (const k of CUE_KEYS) if (Number.isInteger(clipDef[k])) cues[clipDef[k]] = (cues[clipDef[k]] ? cues[clipDef[k]] + ' · ' : '') + k.replace(/Index$/, '');
  if (clipDef.cue && Number.isInteger(clipDef.cue.index)) cues[clipDef.cue.index] = clipDef.cue.type ?? 'cue';
  for (const i of clipDef.impactIndices ?? []) cues[i] = cues[i] ?? 'impact';

  const runtime = b.runtime && state.runtimeOn ? { ...b.runtime, img: await loadImage(b.runtime.url) } : null;
  const shield = b.shield && state.shieldOn ? { ...b.shield, img: await loadImage(b.shield.url) } : null;
  const frameData = b.manifest.frames ?? {};

  // Pad the composite so rotated weapons and wider effect cells stay visible.
  const pad = Math.max(24, Math.round(Math.max(fw, fh) * 0.5));
  const cw = fw + pad * 2, ch = fh + pad * 2;
  const compose = (dir, i, onlyBase = false) => {
    const row = b.rows.indexOf(dir);
    const c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    const entry = frameData[dir]?.[action]?.[i];
    const grip = runtime?.grip(action, dir, i);
    const sh = shield?.grip(action, dir, i);
    const drawSheet = (s) => {
      const img = s.img;
      const cellH = img.height / 4;
      const cellW = Math.abs(cellH - fh) < 0.5 ? fw : img.width / count;
      if (i * cellW >= img.width) return;
      let ox = (fw - cellW) / 2, oy = (fh - cellH) / 2;
      if (s.layer.kind === 'fx' && b.effectOffset && Math.abs(cellH - fh) > 0.5) { ox = b.effectOffset.x; oy = b.effectOffset.y; }
      ctx.drawImage(img, i * cellW, row * cellH, cellW, cellH, pad + ox, pad + oy, cellW, cellH);
    };
    const drawGrip = (w, g) => {
      if (!w?.img || !g || g.visible === false) return;
      ctx.save();
      ctx.translate(pad + g.x, pad + g.y);
      ctx.rotate(((g.angleDegrees ?? 0) * Math.PI) / 180);
      if (g.flipX) ctx.scale(-1, 1);
      ctx.drawImage(w.img, -w.pivot.x, -w.pivot.y);
      ctx.restore();
    };
    const bases = loaded.filter((s) => ['body', 'cuff', 'baked'].includes(s.layer.kind));
    if (onlyBase) { bases.forEach(drawSheet); return c; }
    const overlays = loaded.filter((s) => s.layer.kind === 'overlay');
    const fx = loaded.filter((s) => s.layer.kind === 'fx');
    const behind = entry?.behindBody === true;
    if (behind) overlays.forEach(drawSheet);
    if (grip?.behindBody) drawGrip(runtime, grip);
    if (sh?.behindBody) drawGrip(shield, sh);
    bases.forEach(drawSheet);
    if (!behind) overlays.forEach(drawSheet);
    if (grip && !grip.behindBody) drawGrip(runtime, grip);
    if (sh && !sh.behindBody) drawGrip(shield, sh);
    fx.forEach(drawSheet);
    return c;
  };

  const frames = {};
  const stats = {};
  for (const dir of DIRS) {
    if (!b.rows.includes(dir)) continue;
    frames[dir] = [];
    stats[dir] = [];
    for (let i = 0; i < count; i++) {
      frames[dir].push(compose(dir, i));
      stats[dir].push(measure(compose(dir, i, true), pad, anchor));
    }
  }
  return {
    kind: 'clip', action, frames, stats, durations, playback, cues, count,
    cell: { w: fw, h: fh }, anchor, pad, cw, ch,
    note: `${count} frames · ${durations.reduce((a, c) => a + c, 0)} ms · ${playback}${clipDef.bodyAction ? ` · reuses ${clipDef.bodyAction} body` : ''}`,
    status: missingNote(layers, fileFor),
  };
}

function missingNote(layers, fileFor) {
  const missing = layers.filter((l) => l.kind !== 'fx' && !fileFor(l)).map((l) => l.label);
  return missing.length ? `No sheet for this clip in: ${missing.join(', ')}` : '';
}

// Measures the opaque body pixels: lowest row (feet), horizontal centre, and alpha mask for mirror checks.
function measure(canvas, pad, anchor) {
  const { width: w, height: h } = canvas;
  const data = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  let low = -1, sx = 0, n = 0, minX = w, maxX = -1, top = h;
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 16) {
        mask[y * w + x] = 1;
        low = y; sx += x; n++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < top) top = y;
      }
    }
  }
  if (!n) return { empty: true, mask, w, h };
  return {
    feet: low - (pad + anchor.y), // 0 means the lowest pixel sits on the anchor row
    cx: sx / n - (pad + anchor.x),
    height: low - top + 1,
    width: maxX - minX + 1,
    mask, w, h,
  };
}

async function prepareEffect(fx) {
  const img = await loadImage(fx.url);
  if (!img) return { empty: true, status: `Could not load ${fx.url}`, frames: 0, durations: [] };
  const s = fx.spec;
  const rows = [];
  const scale = typeof s.scale === 'number' ? s.scale : 1;
  if (Array.isArray(s.rows)) {
    for (const r of s.rows) {
      rows.push({
        dir: r.direction ?? null, origin: r.origin ?? s.origin,
        rects: r.frames.map((f) => ({ x: f.x, y: f.y, w: f.w, h: f.h, ms: f.durationMs ?? 80 })),
      });
    }
  } else if (Array.isArray(s.frames) && typeof s.frames[0] === 'object') {
    rows.push({ dir: null, origin: s.origin, rects: s.frames.map((f) => ({ x: f.x, y: f.y, w: f.w, h: f.h, ms: f.durationMs ?? (s.fps ? 1000 / s.fps : 80) })) });
  } else {
    const w = s.frameSize?.width ?? s.frameWidth;
    const h = s.frameSize?.height ?? s.frameHeight;
    const cols = s.columns ?? Math.max(1, Math.floor(img.width / w));
    const count = s.frameCount ?? (typeof s.frames === 'number' ? s.frames : null) ?? s.durationMs?.length ?? cols;
    const msOf = (i) => (Array.isArray(s.durationMs) ? s.durationMs[i] : null) ?? s.frameMs ?? 80;
    const directional = !s.columns && img.height >= h * 4 && count <= cols && Math.round(img.height / h) === 4;
    const origin = s.origin ?? s.groundAnchor ?? { x: w / 2, y: h / 2 };
    if (directional) {
      DIRS.forEach((dir, r) => rows.push({ dir, origin, rects: Array.from({ length: count }, (_, i) => ({ x: i * w, y: r * h, w, h, ms: msOf(i) })) }));
    } else {
      rows.push({ dir: null, origin, rects: Array.from({ length: count }, (_, i) => ({ x: (i % cols) * w, y: Math.floor(i / cols) * h, w, h, ms: msOf(i) })) });
    }
  }
  const count = Math.max(...rows.map((r) => r.rects.length));
  const maxW = Math.max(...rows.flatMap((r) => r.rects.map((f) => f.w))) * scale;
  const maxH = Math.max(...rows.flatMap((r) => r.rects.map((f) => f.h))) * scale;

  // Character idle frame for scale reference.
  const b = state.built;
  let body = null;
  if ($('optFxBody').checked) {
    const base = activeLayers().find((l) => state.layerOn.get(l.prefix) && ['body', 'cuff', 'baked'].includes(l.kind) && l.files.idle);
    if (base) body = await loadImage(base.files.idle);
  }
  const fw = b.frameSize?.width ?? (body ? body.height / 4 : 48);
  const fh = b.frameSize?.height ?? fw;
  const anchor = b.groundAnchor ?? { x: fw / 2, y: fh - 3 };
  const pad = Math.ceil(Math.max(maxW, maxH, fw));
  const cw = fw + pad * 2, ch = fh + pad * 2;
  const directional = rows.length === 4 && rows.every((r) => r.dir);
  const frames = {};
  const durations = rows[0].rects.map((f) => f.ms || 80);
  for (const dir of directional ? DIRS : ['se']) {
    const r = directional ? rows.find((x) => x.dir === dir) ?? rows[0] : rows[0];
    frames[dir] = [];
    for (let i = 0; i < count; i++) {
      const c = document.createElement('canvas');
      c.width = cw; c.height = ch;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      if (body) {
        ctx.globalAlpha = 0.45;
        const row = b.rows.indexOf(dir);
        ctx.drawImage(body, 0, row * fh, fw, fh, pad, pad, fw, fh);
        ctx.globalAlpha = 1;
      }
      const f = r.rects[i];
      if (f) {
        const o = r.origin ?? { x: f.w / 2, y: f.h / 2 };
        ctx.drawImage(img, f.x, f.y, f.w, f.h,
          Math.round(pad + anchor.x - o.x * scale), Math.round(pad + anchor.y - o.y * scale), f.w * scale, f.h * scale);
      }
      frames[dir].push(c);
    }
  }
  return {
    kind: 'effect', frames, stats: null, durations, playback: s.playback === 'loop' ? 'loop' : 'once', cues: {}, count,
    cell: { w: fw, h: fh }, anchor, pad, cw, ch, directional,
    viewMargin: Math.min(pad, Math.ceil(Math.max(maxW, maxH) * 0.6)),
    note: `${count} frames · ${durations.reduce((a, c) => a + c, 0)} ms · ${baseOf(fx.url)}${scale !== 1 ? ` · drawn at ${scale}×` : ''} · origin on the ground anchor`,
    status: '',
  };
}

// ---------------------------------------------------------------- UI

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function renderChips() {
  const b = state.built;
  const box = $('actions');
  box.innerHTML = '';
  for (const a of b.actions) {
    const btn = document.createElement('button');
    btn.textContent = a;
    if (b.isSkill(a)) { btn.classList.add('skill'); btn.title = 'Skill or extra clip'; }
    btn.classList.toggle('on', !state.effect && state.action === a);
    btn.setAttribute('aria-pressed', String(!state.effect && state.action === a));
    btn.onclick = () => selectAction(a);
    box.append(btn);
  }
  const effects = allEffects();
  if (effects.length) {
    const sel = document.createElement('select');
    sel.setAttribute('aria-label', 'Effect sheets');
    sel.style.marginTop = '6px';
    sel.style.flex = '1 1 100%';
    sel.innerHTML = `<option value="">Effects (${effects.length})…</option>` +
      effects.map((e, i) => `<option value="${i}">${escapeHtml(e.name)}</option>`).join('');
    if (state.effect) sel.value = String(effects.indexOf(state.effect));
    sel.onchange = () => { if (sel.value !== '') selectEffect(effects[Number(sel.value)]); };
    box.append(sel);
  }
}

function renderLayerControls() {
  const b = state.built;
  const box = $('layers');
  box.innerHTML = '';
  const add = (labelText, kind, checked, onChange) => {
    const l = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = checked;
    cb.onchange = () => onChange(cb.checked);
    l.append(cb, document.createTextNode(' ' + labelText));
    const small = document.createElement('small');
    small.textContent = kind;
    l.append(small);
    box.append(l);
  };
  for (const l of activeLayers()) {
    add((l.variant ? '★ ' : '') + l.label, l.kind, state.layerOn.get(l.prefix), (on) => { state.layerOn.set(l.prefix, on); refresh(); });
  }
  if (b.runtime) add(b.runtime.label, 'weapon', state.runtimeOn, (on) => { state.runtimeOn = on; refresh(); });
  if (b.shield) add('Lantern shield (skills)', 'weapon', state.shieldOn, (on) => { state.shieldOn = on; refresh(); });
}

const panelEls = {};
function layoutPanels() {
  const box = $('panels');
  box.innerHTML = '';
  const clip = state.clip;
  if (clip.empty) return;
  const dirs = clip.kind === 'effect' && !clip.directional ? ['se'] : DIRS.filter((d) => clip.frames[d]);
  box.classList.toggle('single', dirs.length === 1);
  // Panel shows the cell with a margin, plus room for wide weapons/effects.
  const margin = clip.kind === 'effect' ? clip.viewMargin : Math.round(Math.max(clip.cell.w, clip.cell.h) * 0.35);
  const vw = clip.cell.w + margin * 2;
  const vh = clip.cell.h + Math.round(margin * 1.4);
  const avail = Math.max(200, box.parentElement.clientWidth - 40);
  const perRow = dirs.length === 1 || window.innerWidth <= 760 ? 1 : 2;
  let zoom = $('zoom').value === 'auto'
    ? Math.max(1, Math.min(6, Math.floor((avail / perRow - 22) / vw)))
    : Number($('zoom').value);
  if ($('zoom').value === 'auto' && clip.kind !== 'effect') zoom = Math.max(1, Math.min(zoom, Math.floor(520 / vh)));
  state.zoom = zoom;
  for (const d of dirs) {
    const wrap = document.createElement('div');
    wrap.className = 'panel';
    const c = document.createElement('canvas');
    c.width = vw * zoom; c.height = vh * zoom;
    c.style.width = c.width + 'px';
    c.style.height = c.height + 'px';
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', `${DIR_NAMES[d]} facing`);
    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.textContent = clip.kind === 'effect' && !clip.directional ? 'Effect' : DIR_NAMES[d];
    const info = document.createElement('div');
    info.className = 'info';
    wrap.append(c, tag, info);
    box.append(wrap);
    panelEls[d] = { canvas: c, info, vw, vh, margin, ax: margin + clip.anchor.x, ay: margin + clip.anchor.y };
  }
  for (const d of DIRS) if (!dirs.includes(d)) delete panelEls[d];
  $('sheetNote').textContent = '· ' + clip.note;
}

const BG = {
  slate: ['#3a4152', '#5b6377'], dark: ['#121318', '#2c3040'], light: ['#d9d4cc', '#a39d95'],
  checker: ['#9a9a9a', '#6f7580'], magenta: ['#ff00ff', '#ffffff'],
};

function timeline(clip) {
  const gap = Number($('gap').value);
  const d = clip.durations.map((ms, i) => ms > 0 ? ms : (i === clip.durations.length - 1 ? Math.max(gap, 300) : 100));
  const total = d.reduce((a, c) => a + c, 0) + (clip.playback === 'loop' ? 0 : gap);
  return { d, total };
}

function frameAtTime(clip, t) {
  if (clip.count <= 1) return 0;
  const { d, total } = timeline(clip);
  let clock = ((t % total) + total) % total;
  for (let i = 0; i < d.length; i++) {
    if (clock < d[i]) return i;
    clock -= d[i];
  }
  return d.length - 1; // end hold
}

function step(dir) {
  const clip = state.clip;
  if (!clip || clip.empty) return;
  state.playing = false;
  updatePlayButton();
  const { d } = timeline(clip);
  const cur = frameAtTime(clip, state.t);
  const next = (cur + dir + clip.count) % clip.count;
  state.t = d.slice(0, next).reduce((a, c) => a + c, 0);
}

function jumpTo(i) {
  const { d } = timeline(state.clip);
  state.t = d.slice(0, i).reduce((a, c) => a + c, 0);
  state.playing = false;
  updatePlayButton();
}

function updatePlayButton() {
  $('play').textContent = state.playing ? '❚❚' : '▶';
  $('play').classList.toggle('on', !state.playing);
}

function drawGround(ctx, p, dir, offsetTiles, zoom) {
  const { hw, hh } = TILE;
  const u = [hw * zoom, hh * zoom]; // +gx: screen down-right (SE)
  const v = [-hw * zoom, hh * zoom]; // +gy: screen down-left (SW)
  // Ground slides opposite to the facing direction so planted feet should stay still on it.
  const ox = -MOVE_GRID[dir][0] * offsetTiles;
  const oy = -MOVE_GRID[dir][1] * offsetTiles;
  const fx = ((ox % 1) + 1) % 1, fy = ((oy % 1) + 1) % 1;
  const cx = p.ax * zoom + fx * u[0] + fy * v[0];
  const cy = p.ay * zoom + fx * u[1] + fy * v[1];
  const W = p.canvas.width, H = p.canvas.height;
  const n = Math.ceil((W + H) / (hh * zoom)) + 2;
  ctx.beginPath();
  for (let k = -n; k <= n; k++) {
    for (const [a, bvec] of [[u, v], [v, u]]) {
      const sx = cx + k * bvec[0], sy = cy + k * bvec[1];
      ctx.moveTo(sx - a[0] * n, sy - a[1] * n);
      ctx.lineTo(sx + a[0] * n, sy + a[1] * n);
    }
  }
  ctx.stroke();
}

function render(now) {
  const dt = now - state.last;
  state.last = now;
  if (state.playing) state.t += dt * Number($('speed').value);
  const clip = state.clip;
  if (clip && !clip.empty) {
    const i = frameAtTime(clip, state.t);
    const [bg, line] = BG[$('bg').value];
    const zoom = state.zoom;
    const walking = clip.kind === 'clip' && clip.action === 'walk' && $('optTread').checked;
    const tiles = walking ? (state.t / 1000) * Number($('tread').value) : 0;
    for (const [dir, p] of Object.entries(panelEls)) {
      const ctx = p.canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      if ($('bg').value === 'checker') {
        const s = 4 * zoom;
        for (let y = 0; y < p.canvas.height; y += s) for (let x = 0; x < p.canvas.width; x += s) {
          ctx.fillStyle = ((x + y) / s) % 2 ? '#8a8a8a' : '#b0b0b0';
          ctx.fillRect(x, y, s, s);
        }
      } else {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, p.canvas.width, p.canvas.height);
      }
      if ($('optGrid').checked) {
        ctx.strokeStyle = line;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1;
        drawGround(ctx, p, dir, tiles, zoom);
        ctx.globalAlpha = 1;
      }
      const frames = clip.frames[dir] ?? clip.frames.se;
      const dx = (p.ax - clip.pad - clip.anchor.x) * zoom;
      const dy = (p.ay - clip.pad - clip.anchor.y) * zoom;
      if ($('optOnion').checked && clip.count > 1) {
        ctx.globalAlpha = 0.3;
        ctx.drawImage(frames[(i - 1 + clip.count) % clip.count], dx, dy, clip.cw * zoom, clip.ch * zoom);
        ctx.globalAlpha = 1;
      }
      ctx.drawImage(frames[i], dx, dy, clip.cw * zoom, clip.ch * zoom);
      if ($('optAnchor').checked) {
        const ax = p.ax * zoom, ay = p.ay * zoom;
        ctx.strokeStyle = 'rgba(240,179,90,.55)';
        ctx.setLineDash([3, 3]);
        ctx.strokeRect((p.ax - clip.anchor.x) * zoom + 0.5, (p.ay - clip.anchor.y) * zoom + 0.5, clip.cell.w * zoom - 1, clip.cell.h * zoom - 1);
        ctx.setLineDash([]);
        ctx.fillStyle = '#f0b35a';
        ctx.fillRect(ax - 4 * zoom, ay, 9 * zoom, Math.max(1, zoom / 2));
        ctx.fillRect(ax, ay - 2 * zoom, Math.max(1, zoom / 2), 5 * zoom);
      }
      const cue = clip.cues[i];
      p.info.innerHTML = `${i + 1}/${clip.count} · ${clip.durations[i] || 'hold'}${clip.durations[i] ? 'ms' : ''}` +
        (cue ? `<br><span class="cue">◆ ${escapeHtml(cue)}</span>` : '');
    }
    document.querySelectorAll('.cell').forEach((el) => el.classList.toggle('cur', Number(el.dataset.i) === i));
  }
  requestAnimationFrame(render);
}

function renderSheet() {
  const clip = state.clip;
  const box = $('sheet');
  box.innerHTML = '';
  if (clip.empty) return;
  const z = clip.kind === 'effect' ? 1 : Math.max(1, Math.min(2, Math.floor(130 / Math.max(clip.cell.w, clip.cell.h))));
  const table = document.createElement('table');
  const dirs = Object.keys(clip.frames);
  for (const dir of dirs) {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.textContent = clip.kind === 'effect' && !clip.directional ? 'FX' : DIR_NAMES[dir];
    tr.append(th);
    const stats = clip.stats?.[dir];
    const feetMedian = stats ? median(stats.filter((s) => !s.empty).map((s) => s.feet)) : 0;
    clip.frames[dir].forEach((frame, i) => {
      const td = document.createElement('td');
      const cell = document.createElement('span');
      cell.className = 'cell';
      cell.dataset.i = String(i);
      cell.title = 'Jump to this frame';
      // Crop to the cell plus a small margin so the sheet stays compact.
      const m = clip.kind === 'effect' ? clip.viewMargin : Math.round(clip.pad * 0.4);
      const sx = clip.pad - m, sw = clip.cell.w + m * 2, sh = clip.cell.h + m * 2;
      const c = document.createElement('canvas');
      c.width = sw * z; c.height = sh * z;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#3a4152';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = 'rgba(240,179,90,.6)';
      ctx.fillRect(0, (m + clip.anchor.y) * z, c.width, 1);
      ctx.drawImage(frame, sx, sx, sw, sh, 0, 0, sw * z, sh * z);
      cell.append(c);
      cell.onclick = () => jumpTo(i);
      const meta = document.createElement('div');
      meta.className = 'meta';
      const cue = clip.cues[i] ? ` <span class="cue">◆</span>` : '';
      let diag = '';
      const s = stats?.[i];
      if (s && !s.empty && clip.action !== 'death') {
        const prev = stats[(i - 1 + stats.length) % stats.length];
        const feetBad = Math.abs(s.feet - feetMedian) >= 2;
        const jump = prev && !prev.empty && stats.length > 1 ? Math.abs(s.cx - prev.cx) : 0;
        diag = `<br><span class="${feetBad ? 'bad' : ''}" title="Lowest opaque row relative to the ground anchor">feet ${fmt(s.feet)}</span>` +
          ` <span class="${jump >= 3 ? 'bad' : ''}" title="Body centre shift from the previous frame">Δx ${fmt(Math.round(jump * 10) / 10)}</span>`;
      }
      meta.innerHTML = `#${i} · ${clip.durations[i] || 'hold'}${cue}${diag}`;
      td.append(cell, meta);
      tr.append(td);
    });
    table.append(tr);
  }
  box.append(table);
}

const median = (a) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
};
const fmt = (n) => (n > 0 ? '+' : '') + n;

// Automated checks that flag the usual sources of sloppy playback.
function renderIssues() {
  const ul = $('issues');
  ul.innerHTML = '';
  const add = (cls, text) => {
    const li = document.createElement('li');
    li.className = cls;
    li.textContent = text;
    ul.append(li);
  };
  const clip = state.clip;
  if (clip.empty) { add('warn', clip.status); return; }
  if (clip.kind === 'effect') { add('info', 'Effect sheets have no body checks. Use the contact sheet to review frame order and timing.'); return; }
  let warnings = 0;
  const b = state.built;
  const counts = Object.values(clip.frames).map((f) => f.length);
  if (b.manifest.clips?.[clip.action]?.durationMs === undefined && !b.skillManifest?.clips?.[clip.action]) {
    add('info', 'This clip has no durations in its manifest, so it plays at 100 ms per frame.');
  }
  // Idle and walk should stay planted; attacks and skills lunge and stretch on purpose, so those are only notes.
  const strict = ['idle', 'walk'].includes(clip.action);
  const flagged = [];
  const flag = (text) => flagged.push(text);
  for (const dir of Object.keys(clip.stats)) {
    const stats = clip.stats[dir];
    const live = stats.filter((s) => !s.empty);
    if (live.length < stats.length) { add('warn', `${DIR_NAMES[dir]}: ${stats.length - live.length} empty frame(s) in the body layer.`); warnings++; }
    if (!live.length || clip.action === 'death') continue;
    const med = median(live.map((s) => s.feet));
    const medH = median(live.map((s) => s.height));
    const hLimit = Math.max(4, Math.round(medH * 0.12));
    if (Math.abs(med) >= 2) flag(`${DIR_NAMES[dir]}: feet sit ${Math.abs(med)} px ${med < 0 ? 'above' : 'below'} the ground anchor on most frames.`);
    stats.forEach((s, i) => {
      if (s.empty) return;
      if (Math.abs(s.feet - med) >= 2) flag(`${DIR_NAMES[dir]} #${i}: feet ${Math.abs(s.feet - med)} px ${s.feet < med ? 'higher' : 'lower'} than the rest of the clip (bob, hop or float).`);
      const pi = (i - 1 + stats.length) % stats.length;
      const prev = stats[pi];
      if (stats.length > 1 && (i > 0 || clip.playback === 'loop') && !prev.empty && Math.abs(s.cx - prev.cx) >= 3) {
        flag(`${DIR_NAMES[dir]} #${i}: body centre jumps ${Math.abs(s.cx - prev.cx).toFixed(1)} px sideways from #${pi}${i === 0 ? ' (loop seam)' : ''}.`);
      }
      if (Math.abs(s.height - medH) >= hLimit) flag(`${DIR_NAMES[dir]} #${i}: silhouette is ${Math.abs(s.height - medH)} px ${s.height < medH ? 'shorter' : 'taller'} than usual (squash, or a missing part?).`);
    });
  }
  const shown = flagged.slice(0, 16);
  for (const text of shown) add(strict ? 'warn' : 'info', text);
  if (flagged.length > shown.length) add(strict ? 'warn' : 'info', `…and ${flagged.length - shown.length} more.`);
  if (strict) warnings += flagged.length;
  else if (flagged.length) add('info', 'Notes above are expected for lunges, hops and big swings. Check them by eye in the contact sheet.');
  // West rows usually mirror the east rows in these kits; report how closely they match.
  for (const [west, east] of [['sw', 'se'], ['nw', 'ne']]) {
    const W = clip.stats[west], E = clip.stats[east];
    if (!W || !E) continue;
    const scores = W.map((s, i) => mirrorScore(s, E[i], clip.pad + clip.anchor.x));
    const valid = scores.filter((x) => x !== null);
    if (!valid.length) continue;
    const avg = valid.reduce((a, c) => a + c, 0) / valid.length;
    const worst = Math.min(...valid);
    const wi = scores.indexOf(worst);
    const cls = avg >= 0.97 ? 'ok' : 'info';
    add(cls, `${DIR_NAMES[west]} vs mirrored ${DIR_NAMES[east]}: ${(avg * 100).toFixed(0)}% body match (lowest #${wi} at ${(worst * 100).toFixed(0)}%).${avg < 0.97 ? ' Fine if the west art is drawn on purpose.' : ''}`);
  }
  if (new Set(counts).size > 1) { add('warn', 'Directions have different frame counts.'); warnings++; }
  if (!warnings && (strict || !flagged.length)) add('ok', `No feet, drift or height problems detected in ${clip.action}.`);
}

function mirrorScore(a, b, axis) {
  if (!a || !b || a.empty || b.empty) return null;
  let inter = 0, union = 0;
  const { w, h } = a;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const mx = Math.round(2 * axis - x - 1);
      const pa = a.mask[y * w + x];
      const pb = mx >= 0 && mx < w ? b.mask[y * w + mx] : 0;
      if (pa || pb) union++;
      if (pa && pb) inter++;
    }
  }
  return union ? inter / union : null;
}

// ---------------------------------------------------------------- wiring

function wire() {
  $('kit').onchange = () => selectKit($('kit').value);
  $('variant').onchange = () => {
    state.variant = $('variant').value;
    defaultLayerVisibility();
    if (state.effect && !allEffects().includes(state.effect)) state.effect = null;
    refresh();
  };
  $('play').onclick = () => { state.playing = !state.playing; updatePlayButton(); };
  $('prev').onclick = () => step(-1);
  $('next').onclick = () => step(1);
  $('restart').onclick = () => { state.t = 0; };
  $('zoom').onchange = () => layoutPanels();
  $('optFxBody').onchange = () => { if (state.effect) refresh(); };
  const treadLabel = () => { $('treadVal').textContent = `${Number($('tread').value).toFixed(2)} t/s`; };
  $('tread').oninput = treadLabel;
  setInterval(treadLabel, 500);
  window.addEventListener('resize', () => { if (state.clip) layoutPanels(); });
  window.addEventListener('hashchange', () => {
    const h = readHash();
    if (h.kit && h.kit !== state.kit?.id) selectKit(h.kit, h);
    else if (h.effect && h.effect !== state.effect?.name) selectKit(state.kit.id, h);
    else if (h.action && (state.effect || h.action !== state.action)) selectAction(h.action);
  });
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
    if (e.key === ' ') { e.preventDefault(); state.playing = !state.playing; updatePlayButton(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const list = state.built.actions;
      const i = list.indexOf(state.action);
      selectAction(list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]);
    } else if (e.key === '[' || e.key === ']') {
      const i = kits.indexOf(state.kit);
      selectKit(kits[(i + (e.key === ']' ? 1 : -1) + kits.length) % kits.length].id);
    }
  });
}

populateKits();
wire();
updatePlayButton();
const initial = readHash();
selectKit(initial.kit ?? 'characters/reaper/modular', initial);
requestAnimationFrame((t) => { state.last = t; render(t); });

// Expose for quick checks in the browser console.
window.__viewer = { state, kits, buildKit, selectKit, selectAction, selectEffect, allEffects, ready: () => refreshDone };
