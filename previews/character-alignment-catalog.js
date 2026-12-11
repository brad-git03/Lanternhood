const fill = (pattern, action) => typeof pattern === 'string' ? pattern.replaceAll('{action}', action) : undefined;
const compact = (values) => values.filter(Boolean);
const join = (folder, name) => folder ? folder + '/' + name : name;
const basename = (file) => file.slice(file.lastIndexOf('/') + 1);
const folderOf = (file) => file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '';
const relativePath = (folder, name) => {
  const parts = [];
  for (const part of join(folder, name).split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
};
const point = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null;
const roleName = (slot) => slot === 'off' ? 'Off hand' : 'Main hand';
const options = (data) => data && typeof data === 'object' ? Object.entries(data) : [];

export function assetUrl(id, path) {
  return '/assets/characters/' + encodeURIComponent(id) + '/' + path.split('/').map(encodeURIComponent).join('/');
}

function resolver(files, relativeTo) {
  const available = new Set(files);
  return (...candidates) => {
    for (const name of compact(candidates)) {
      const relative = relativePath(relativeTo,name);
      if (available.has(relative)) return relative;
      if (available.has(name)) return name;
    }
    return null;
  };
}

function looseFor(manifest, resolve, hand = 'main') {
  const equip = hand === 'off' ? manifest.weapons?.offhand ?? manifest.weapons?.off ?? {}
    : manifest.weapons?.main ?? manifest.weapon ?? manifest.weaponTemplate ?? manifest.optionalEquipment ?? {};
  const pivot = point(equip.pivot ?? equip.cuffPivot ?? equip.gripPivot ?? equip.leadGrip ?? equip.wristPivot);
  const file = resolve(equip.withHandsFile, equip.file);
  return file && pivot ? { file, pivot } : null;
}

function beforeFirstRow(manifest) {
  return manifest.frames?.[(manifest.rowOrder ?? manifest.directionOrder ?? ['se'])[0]] ?? {};
}

function clipsOf(manifest) {
  const clips = { ...manifest.clips };
  for (const [action,frames] of options(beforeFirstRow(manifest))) {
    if (clips[action] || !Array.isArray(frames) || !frames.length) continue;
    clips[action] = { framesPerDirection:frames.length, durationMs:frames.map(() => 100),
      playback: action === 'walk' || action === 'idle' ? 'loop' : action === 'death' ? 'hold-last' : 'once' };
  }
  return clips;
}

function defaultLayers(manifest, definition, action, resolve) {
  const patterns = manifest.handWeaponSheetPatterns ?? manifest.weaponOverlaySlots ?? {};
  const main = resolve(definition.maceSheet, definition.weaponOverlaySheet, definition.equipmentSheet, definition.optionalBracerSheet,
    fill(patterns.main,action),fill(manifest.weaponSheetPattern,action),fill(manifest.equipmentSheetPattern,action),
    fill(manifest.equipment?.sheetPattern,action),fill(manifest.weaponOverlaySheetPattern,action),fill(manifest.optionalBracerSheetPattern,action));
  const off = resolve(definition.shieldSheet,fill(patterns.off ?? patterns.offhand,action));
  return {
    ...(main ? { main:{file:main} } : {}),
    ...(off ? { off:{file:off} } : {}),
  };
}

function silhouetteFallback(description, weapon) {
  const first = description.defaults.main?.file ? description.defaults.main.file : null;
  if (!first && description.defaults.main?.loose && weapon.loose) {
    return { main:{ loose:weapon.loose } };
  }
  return description.defaults;
}

export function describeKit(entry, manifest, file, named, skills = []) {
  const bodyImages = entry.images.filter((f)=>!f.split('/').includes('weapons'));
  const resolve = resolver(bodyImages,folderOf(file));
  const clips = {};
  for (const [action, definition] of options(clipsOf(manifest))) {
    const body = resolve(definition.equippedBodySheet,fill(manifest.equippedBodySheetPattern,action),
      definition.bodySheet,fill(manifest.bodySheetPattern,action),fill(manifest.sheetPattern,action));
    const bare = resolve(definition.bodySheet,fill(manifest.bodySheetPattern,action),fill(manifest.sheetPattern,action)) ?? body;
    const count = definition.framesPerDirection ?? definition.durationMs?.length;
    if (!body || !Number.isInteger(count) || count < 1) continue;
    const defaults = defaultLayers(manifest,definition,action,resolve);
    if (!defaults.main && !defaults.off && definition.grips === undefined) {
      const loose = looseFor(manifest,resolve);
      if (loose) defaults.main = { loose };
    }
    const durations = Array.from({length:count}, (_,i) => {
      const duration = definition.durationMs?.[i];
      return Number.isFinite(duration) && duration >= 0 ? duration : 100;
    });
    for (const [hand, layer] of options(defaults)) {
      if (layer.file && manifest.weapons && (hand === 'main' ? manifest.frames : manifest.offhandFrames)) {
        layer.unmasked = looseFor(manifest,resolve,hand);
      }
    }
    clips[action] = { body, bare, defaults, count, definition, durations };
  }
  for (const [skillFile, skillManifest] of skills) {
    if (skillManifest.frameSize?.width !== manifest.frameSize.width
      || skillManifest.frameSize?.height !== manifest.frameSize.height
      || String(skillManifest.rowOrder) !== String(manifest.rowOrder)) continue;
    const get = resolver(bodyImages,folderOf(skillFile));
    for (const [action, definition] of options(skillManifest.clips)) {
      const body = get(definition.bodySheet);
      if (clips[action] || !body || !definition.durationMs?.length) continue;
      const defaults = {};
      for (const [hand, item] of [['main',skillManifest.sword],['off',skillManifest.shield]]) {
        const art = get(item?.file);
        const pivot = point(item?.pivot);
        const grip = hand === 'main' ? 'sword' : 'shield';
        if (art && pivot && Object.values(definition.frames ?? {}).some((row) => row.some((frame) => frame[grip]))) {
          defaults[hand] = {loose:{file:art,pivot}};
        }
      }
      clips[action] = {body,bare:body,defaults,count:definition.durationMs.length,definition,durations:definition.durationMs};
    }
  }
  const weapons = [{ id:'default', name:'Default equipment', overlays:{} }];
  for (const [weaponFile, spec] of named) {
    const get = resolver(entry.images,folderOf(weaponFile));
    const overlays = {};
    for (const [action, value] of options(spec.overlays)) {
      const pair = typeof value === 'string' ? { file:value } : value;
      const main = get(pair.files?.main,pair.main,pair.files?.combined,pair.file);
      const off = get(pair.files?.offhand,pair.offhand,pair.files?.off,pair.off);
      if (main || off) overlays[action] = { ...(main ? {main:{file:main}} : {}), ...(off ? {off:{file:off}} : {}) };
    }
    const art = get(spec.art?.main,spec.file);
    const pivot = point(spec.sockets?.main?.gripPivot) ?? looseFor(manifest,resolve)?.pivot;
    const loose = art && pivot ? { file:art,pivot } : null;
    const offArt = get(spec.art?.offhand,spec.art?.off);
    const offPivot = point(spec.sockets?.offhand?.gripPivot ?? spec.sockets?.off?.gripPivot)
      ?? looseFor(manifest,resolve,'off')?.pivot;
    if (manifest.weapons) for (const overlay of Object.values(overlays)) {
      if (overlay.main && loose) overlay.main.unmasked = loose;
      if (overlay.off && offArt && offPivot) overlay.off.unmasked = {file:offArt,pivot:offPivot};
    }
    if (!Object.keys(overlays).length && !loose && !art) continue;
    weapons.push({ id:spec.id ?? basename(folderOf(weaponFile)), name:spec.name ?? basename(folderOf(weaponFile)), overlays, loose, art });
  }
  return { ...entry, manifest, size:manifest.frameSize,
    ground:manifest.groundAnchor ?? {x:manifest.frameSize.width/2,y:manifest.frameSize.height-3},
    rows: manifest.rowOrder ?? manifest.directionOrder ?? ['se','sw','nw','ne'],
    clips,weapons };
}

export function layersFor(kit, clipName, weapon) {
  const clip = kit.clips[clipName];
  if (!clip) return {};
  if (!weapon || weapon.id === 'default') return clip.defaults;
  const authored = weapon.overlays[clipName];
  return authored ? { ...clip.defaults,...authored } : silhouetteFallback(clip,weapon);
}

export function getSocket(kit, clip, frame, direction, hand) {
  const m = kit.manifest;
  const def = kit.clips[clip].definition;
  const socket = def.sockets?.[direction]?.[frame];
  const grip = def.grips?.[direction]?.[frame];
  const stored = (hand === 'off' ? m.offhandFrames : m.frames)?.[direction]?.[clip]?.[frame];
  const skillFrame = def.frames?.[direction]?.[frame];
  const skillGrip = hand === 'main' ? 'sword' : 'shield';
  const part = socket?.[hand] ?? (hand === 'main' ? grip?.mace : grip?.shield) ?? skillFrame?.[skillGrip];
  const authored = part ?? grip ?? stored ?? m.equipment?.wrist?.[direction]?.[clip]?.[frame];
  const attachment = point(part?.grip) ?? point(authored) ?? point(authored?.grip)
    ?? point(authored?.leadGrip) ?? point(authored?.trigger)
    ?? point(socket?.forwardGrip) ?? point(socket?.rightPalm)
    ?? point(def.wrists?.[direction]?.[frame]?.[hand === 'off' ? 1 : 0]);
  const tip = point(part?.tip) ?? point(authored?.muzzle) ?? point(authored?.bladeTip)
    ?? point(authored?.strikeTip) ?? point(authored?.head) ?? point(socket?.spearTip);
  return {
    point: attachment, tip,
    angle: authored?.angleDegrees ?? 0,
    flip: authored?.flipX === true,
    hidden: authored?.visible === false || (skillFrame && skillFrame[skillGrip] === null),
    behind: authored?.behindBody === true || authored?.layer === 'behind-body',
  };
}

export { roleName };
