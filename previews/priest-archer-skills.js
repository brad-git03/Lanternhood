import priest from '../assets/characters/priest/modular/animation-and-equipment.json';
import archer from '../assets/characters/archer/archer-modular-animation.json';
import priestFX from '../assets/characters/priest/modular/skills/skill-effects.json';
import archerFX from '../assets/characters/archer/skills/skill-effects.json';
import roomUrl from '../assets/generated/crypt-room-empty-world.png';
import wardenUrl from '../assets/characters/lantern-warden/four-directions/lantern-warden-idle-4dir.png';
import skeletonUrl from '../assets/monsters/crypt-skeleton/crypt-skeleton-idle-4dir.png';
import skeletonAttackUrl from '../assets/monsters/crypt-skeleton/crypt-skeleton-attack-4dir.png';
import { CRYPT_ROOM } from '../src/sim/room';
import { project } from '../src/sim/iso';
import { frameAt as clipFrameAt } from '../src/sim/clips';
import { projectilePath } from '../src/game/projectilePath';

const urls = import.meta.glob([
  '../assets/characters/priest/modular/*cuff-{cast,idle}-4dir.png',
  '../assets/characters/priest/modular/*wand-with-grip.png',
  '../assets/characters/priest/modular/skills/*.png',
  '../assets/characters/archer/archer-{body,cuff,hand-bow}-{idle,walk,attack}-4dir.png',
  '../assets/characters/archer/skills/*.png',
  '../assets/characters/archer/weapons/*/archer-hand-bow-{idle,walk,attack}-4dir.png',
], { eager: true, query: '?url', import: 'default' });

const namedBows = {
  'fenwood-longbow': { name: 'Fenwood Longbow', sheetPattern: 'weapons/fenwood-longbow/archer-hand-bow-{action}-4dir.png' },
  'sunscar-hornbow': { name: 'Sunscar Hornbow', sheetPattern: 'weapons/sunscar-hornbow/archer-hand-bow-{action}-4dir.png' },
};
const skill = document.querySelector('#skill');
const facing = document.querySelector('#facing');
const weapon = document.querySelector('#weapon');
const play = document.querySelector('#play');
const slider = document.querySelector('#timeline');
const phase = document.querySelector('#phase');
const ctx = document.querySelector('canvas').getContext('2d');
const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const projection = CRYPT_ROOM.projection;
const clamp = value => Math.max(0, Math.min(1, value));
const lerp = (from, to, t) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
const angleTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);
const chest = at => ({ x: at.x, y: at.y - 41 });
const starts = durations => durations.map((_, i) => durations.slice(0, i).reduce((a, b) => a + b, 0));
const duration = durations => durations.reduce((a, b) => a + b, 0);
const castDuration = priest.clips.cast.durationMs;
const shotDuration = archer.clips.attack.durationMs;
const stepDuration = archerFX.quickstep.poses.map(pose => pose.ms);
const castStarts = starts(castDuration);
const shotStarts = starts(shotDuration);
const stepStarts = starts(stepDuration);
const castEnd = duration(castDuration);
const shotEnd = duration(shotDuration);
const castRelease = castStarts[priestFX.cast.releaseIndex];
const shotRelease = shotStarts[archerFX.shot.releaseIndex];
const frameAt = (timeline, time) => timeline.findLastIndex(start => start <= time);

async function load(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

async function start() {
  const [room, warden, skeleton, skeletonAttack, entries] = await Promise.all([
    load(roomUrl), load(wardenUrl), load(skeletonUrl), load(skeletonAttackUrl),
    Promise.all(Object.entries(urls).map(async ([path, url]) => [
      path.includes('/archer/weapons/') ? path.split('/archer/')[1] : path.split('/').pop(),
      await load(url),
    ])),
  ]);
  const images = Object.fromEntries(entries);
  let time = 0;
  let previous;
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  ctx.imageSmoothingEnabled = false;

  function body(image, ground, row, frame = 0) {
    ctx.drawImage(image, frame * 48, row * 48, 48, 48,
      Math.round(ground.x) - 48, Math.round(ground.y) - 90, 96, 96);
  }

  function framePoint(point, ground) {
    return { x: Math.round(ground.x) + 2 * (point.x - 24), y: Math.round(ground.y) + 2 * (point.y - 45) };
  }

  function castPose(ground, row, frame, draw) {
    const action = frame < 0 ? 'idle' : 'cast';
    const index = frame < 0 ? clipFrameAt(priest.clips.idle, time) : frame;
    const grip = priest.frames[priest.rowOrder[row]][action][index];
    const anchor = framePoint(grip, ground);
    const pivot = priest.weapon.cuffPivot;
    const flip = grip.flipX ? -1 : 1;
    const angle = grip.angleDegrees * Math.PI / 180;
    if (draw) {
      body(images[priest.equippedBodySheetPattern.replace('{action}', action)], ground, row, index);
      ctx.save();
      ctx.translate(anchor.x, anchor.y);
      ctx.rotate(angle);
      ctx.scale(2 * flip, 2);
      ctx.drawImage(images[priest.weapon.file], -pivot.x, -pivot.y);
      ctx.restore();
    }
    const ox = 2 * flip * (priest.weapon.spellOrigin.x - pivot.x);
    const oy = 2 * (priest.weapon.spellOrigin.y - pivot.y);
    return { x: anchor.x + ox * Math.cos(angle) - oy * Math.sin(angle),
      y: anchor.y + ox * Math.sin(angle) + oy * Math.cos(angle) };
  }

  function archerPose(at, row, action, index, gear) {
    if (action === 'idle') index = clipFrameAt(archer.clips.idle, time);
    const pattern = gear.sheetPattern ? archer.equippedBodySheetPattern : archer.bodySheetPattern;
    body(images[pattern.replace('{action}', action)], at, row, index);
    if (gear.sheetPattern) {
      const file = gear.sheetPattern.replace('{action}', action);
      body(images[file] ?? images[file.split('/').pop()], at, row, index);
    }
  }

  function effect(spec, age, at, options = {}) {
    if (age < 0) return;
    const { angle = 0, loop = false, scale = 1, origin = spec.origin } = options;
    const index = Math.floor(age / spec.frameMs);
    if (!loop && index >= spec.frameCount) return;
    const { width, height } = spec.frameSize;
    ctx.save();
    ctx.translate(Math.round(at.x), Math.round(at.y));
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.drawImage(images[spec.file], (index % spec.frameCount) * width, 0, width, height,
      -origin.x, -origin.y, width, height);
    ctx.restore();
  }

  function piercingTrail(from, tip, spec, fade) {
    const length = Math.hypot(tip.x - from.x, tip.y - from.y);
    if (length < 2 || fade >= 1) return;
    const width = spec.widthPx * (1 - fade * 0.68);
    ctx.save();
    ctx.translate(from.x, from.y);
    ctx.rotate(angleTo(from, tip));
    ctx.globalAlpha = 1 - fade;
    for (const [color, fraction, start] of [
      [spec.edgeColor, 1, 0], [spec.bodyColor, 0.68, 0.05], [spec.coreColor, 0.27, 0.22],
    ]) {
      const radius = width * fraction / 2;
      ctx.beginPath();
      ctx.moveTo(length * start, 0);
      ctx.lineTo(length * 0.35, -radius * 0.65);
      ctx.lineTo(length * 0.87, -radius);
      ctx.lineTo(length, 0);
      ctx.lineTo(length * 0.87, radius);
      ctx.lineTo(length * 0.35, radius * 0.65);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.restore();
  }

  function renderPriest(id, row, point, opposite) {
    const spec = priestFX[id];
    const age = time - castRelease;
    const ground = point(-2.6);
    const target = point(0);
    const castFrame = time < castEnd ? frameAt(castStarts, time) : -1;
    const actors = [{ at: ground, draw: () => castPose(ground, row, castFrame, true) }];
    const isBolt = id === 'radiant-bolt';
    const isSanctuary = id === 'sanctuary';
    actors.push({ at: target, draw: () => body(isBolt ? skeleton : warden, target, opposite) });
    if (isSanctuary) {
      const threat = point(1.15);
      const swingAge = age - spec.previewBlockMs;
      const swingFrame = swingAge < 0 ? Math.max(0, Math.floor((swingAge + 250) / 125))
        : Math.min(4, 2 + Math.floor(swingAge / 105));
      const swinging = swingAge >= -250 && swingAge < 300;
      actors.push({ at: threat, draw: () => body(swinging ? skeletonAttack : skeleton, threat, opposite, swinging ? swingFrame : 0) });
    }
    drawActors(actors);
    if (isBolt) {
      const mark = spec.targetMark;
      const markAge = time - castStarts[mark.startIndex];
      const impactAge = age - spec.travelMs;
      if (markAge >= 0) {
        const markTime = impactAge < 0 ? markAge % (mark.impactIndex * mark.frameMs)
          : mark.impactIndex * mark.frameMs + impactAge;
        effect(mark, markTime, { x: target.x, y: target.y - mark.heightAboveGroundPx });
      }
    }
    if (age < 0) return 'Casting';
    if (isSanctuary) {
      if (age >= spec.holdMs) return 'Ready';
      const blockAge = age - spec.previewBlockMs;
      const { frameMs } = spec.shield;
      const frame = blockAge >= 0 && blockAge < frameMs ? spec.blockFlashIndex
        : age >= spec.holdMs - frameMs ? spec.fadeIndex : Math.floor(age / frameMs) % spec.blockFlashIndex;
      effect(spec.shield, frame * frameMs, target);
      return frame === spec.blockFlashIndex ? 'Heavy hit blocked' : 'Shield active';
    }
    const from = castPose(ground, row, priestFX.cast.releaseIndex, false);
    const to = chest(target);
    if (age < spec.travelMs) {
      effect(isBolt ? spec.projectile : spec.mote, age, lerp(from, to, age / spec.travelMs),
        { loop: true, angle: angleTo(from, to), scale: 1.25 });
      return isBolt ? 'Radiant Bolt in flight' : 'Healing mote in flight';
    }
    const impact = isBolt ? spec.impact : spec.heal;
    const impactAge = age - spec.travelMs;
    effect(impact, impactAge, isBolt ? to : target, { scale: isBolt ? 1.25 : 1 });
    return impactAge >= impact.frameCount * impact.frameMs ? 'Ready' : isBolt ? 'Radiant impact' : 'Ally healed';
  }

  function drawActors(actors) {
    actors.sort((a, b) => a.at.y - b.at.y).forEach(actor => actor.draw());
  }

  function renderQuickstep(row, point, opposite, gear) {
    const spec = archerFX.quickstep;
    const start = stepStarts[spec.moveStartIndex];
    const end = stepStarts[spec.moveEndIndex];
    const progress = clamp((time - start) / (end - start));
    const distance = spec.distanceTiles * (1 - (1 - progress) ** 2);
    const from = point(-0.85);
    const at = point(-0.85 - distance);
    const enemy = point(0.22);
    const pose = spec.poses[frameAt(stepStarts, time)];
    const dustAge = time - start;
    if (time >= start && time < end + 55) {
      ctx.save();
      ctx.globalAlpha = 0.27 * clamp((end + 55 - time) / 100);
      archerPose(point(-0.85 - Math.max(0, distance - 0.54)), row, pose.action, pose.index, gear);
      ctx.restore();
    }
    drawActors([{ at, draw: () => archerPose(at, row, pose.action, pose.index, gear) },
      { at: enemy, draw: () => body(skeleton, enemy, opposite) }]);
    effect(spec.dust, dustAge, from);
    return time < start ? 'Enemy in melee range' : time < end ? 'Quickstep' : 'Ready';
  }

  function renderShot(id, row, point, opposite, gear) {
    const spec = archerFX[id];
    const age = time - shotRelease;
    const piercing = id === 'piercing-shot';
    const ground = point(-2.6);
    const closing = piercing ? 0 : 0.65 * (1 - clamp(time / (shotRelease + spec.travelMs)));
    const enemies = piercing ? [point(0), point(1.25)] : [point(-0.35 + closing)];
    const direction = archer.rowOrder[row];
    const sockets = archer.projectile.sockets[direction];
    const launch = framePoint(sockets.launch, ground);
    const nock = framePoint(sockets.nock, ground);
    const drawTip = framePoint(sockets.drawTip, ground);
    const launchAngle = angleTo(nock, drawTip);
    const scale = Math.hypot(drawTip.x - nock.x, drawTip.y - nock.y)
      / (spec.projectile.origin.x - spec.nockPivot.x);
    const aim = chest(enemies.at(-1));
    const vector = angleTo(launch, aim);
    const beyond = piercing ? 42 : 0;
    const to = { x: aim.x + Math.cos(vector) * beyond, y: aim.y + Math.sin(vector) * beyond };
    const marks = enemies.map(at => lerp(launch, to, (at.x - launch.x) / (to.x - launch.x)));
    const inFlight = age >= 0 && age < spec.travelMs;
    const progress = clamp(age / spec.travelMs);
    const tip = projectilePath(launch, to, progress, { angle: launchAngle, length: 20 });
    const frame = time < shotEnd ? frameAt(shotStarts, time) : -1;
    const { first, last } = archerFX.shot.weaponFrameRange;
    const equipped = weapon.value !== 'skill' || (frame >= first && frame <= last);
    const shownGear = equipped ? gear : archerFX.weapons.none;
    const actors = [{ at: ground, draw: () => archerPose(ground, row, frame < 0 ? 'idle' : 'attack', Math.max(frame, 0), shownGear) },
      ...enemies.map(at => ({ at, draw: () => body(skeleton, at, opposite) }))];
    drawActors(actors);
    if (piercing && age >= 0) {
      const fade = clamp((age - spec.travelMs) / spec.trail.fadeMs);
      piercingTrail(launch, tip, spec.trail, fade);
    }
    if (frame === archerFX.shot.drawIndex && shownGear.sheetPattern) {
      effect(spec.projectile, 0, nock, { angle: launchAngle, origin: spec.nockPivot, scale });
    }
    if (inFlight) effect(spec.projectile, age, tip, { angle: tip.angle, scale, loop: true });
    let hits = 0;
    marks.forEach((mark, index) => {
      const hitTime = spec.travelMs * (mark.x - launch.x) / (to.x - launch.x);
      const hitAge = age - hitTime;
      if (hitAge >= -0.001) hits++;
      effect(spec.impact, hitAge, mark);
      if (!piercing) effect(spec.slow, hitAge, enemies[index]);
    });
    if (age < 0) return piercing ? 'Aiming' : 'Enemy closing in';
    if (piercing && hits > 0 && age < spec.travelMs + spec.impact.frameCount * spec.impact.frameMs) {
      return hits === 1 ? 'Pierced first target' : 'Pierced both targets';
    }
    if (inFlight) return piercing ? 'Piercing arrow in flight' : 'Pinning arrow in flight';
    if (!piercing && age < spec.travelMs + spec.slow.frameCount * spec.slow.frameMs) return 'Target slowed';
    return 'Ready';
  }

  function render() {
    slider.value = time;
    const row = facing.selectedIndex;
    const [gx, gy] = dirs[row];
    const point = offset => project(projection, { gx: 0.5 + gx * offset, gy: 0.5 + gy * offset });
    const opposite = (row + 2) % dirs.length;
    const id = skill.value;
    ctx.drawImage(room, 0, 0);
    const caster = Object.hasOwn(priestFX, id);
    weapon.disabled = caster;
    if (caster) {
      phase.textContent = renderPriest(id, row, point, opposite);
      return;
    }
    const weaponId = weapon.value === 'skill' ? archerFX[id].weapon : weapon.value;
    const gear = archerFX.weapons[weaponId] ?? namedBows[weaponId];
    const status = id === 'quickstep' ? renderQuickstep(row, point, opposite, gear)
      : renderShot(id, row, point, opposite, gear);
    phase.textContent = status + (gear.sheetPattern ? ' · ' + gear.name : ' · Weaponless');
  }

  function setPlaying(value) {
    playing = value;
    play.textContent = playing ? 'Pause' : 'Play';
    previous = undefined;
  }
  function reset() {
    time = 0;
    previous = undefined;
    render();
  }
  skill.addEventListener('change', reset);
  facing.addEventListener('change', reset);
  weapon.addEventListener('change', render);
  document.querySelector('#replay').addEventListener('click', () => { reset(); setPlaying(true); });
  play.addEventListener('click', () => setPlaying(!playing));
  slider.addEventListener('input', () => { setPlaying(false); time = Number(slider.value); render(); });
  function tick(now) {
    if (playing) {
      time = (time + Math.min(100, now - (previous ?? now))) % Number(slider.max);
      previous = now;
      render();
    }
    requestAnimationFrame(tick);
  }
  setPlaying(playing);
  reset();
  requestAnimationFrame(tick);
}

start().catch(error => {
  phase.textContent = 'Could not load the skill sprites.';
  console.error(error);
});
