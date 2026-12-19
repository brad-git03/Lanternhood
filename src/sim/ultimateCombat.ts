import { soulHealing } from './soulburst/combat';
import { SKILL_COMBAT_BY_ID, UNDEAD, skillCastMs } from './combatSkills';
import type { Combatant, Encounter } from './encounter';
import type { Direction } from './clips';
import { facingFromGridDelta, type GridPoint } from './iso';
import { cellCenter, cellOf } from './room';
import { SKILL_BY_ID, skillHitCount, skillPowerPct } from './skills';
import { activeExperimentalElixir } from './statusEffects';
import { FENCER_SKILL_CLIPS, THOUSANDFOLD_HIT_OFFSETS_MS } from './class/fencer';
import { BARD_SKILL_CLIPS } from './class/bard';
import { clipLengthMs, impactTimeMs, strikeTimings } from './clips';

const ULTIMATE_RUNTIME_IDS = [
  'rogue-sonic-slash', 'alchemist-acid-juggling', 'brawler-final-fist',
  'merchant-power-swing', 'wizard-thunderstorm', 'ninja-shuriken-overthrow',
  'priest-renovatio', 'samurai-samurai-will', 'crusader-devotion',
  'dragoon-dragon-dash', 'reaper-grims-reaper', 'gunner-lead-hail',
  'warden-sword-spin', 'archer-sharpshoot', 'fencer-thousandfold-thrust',
  'bard-grand-symphony',
] as const;

export type UltimateId = typeof ULTIMATE_RUNTIME_IDS[number];

/** Checks for skills handled by this runtime. Other classes resolve their own ultimate cues. */
export function isUltimate(id: string | null | undefined): id is UltimateId {
  return !!id && (ULTIMATE_RUNTIME_IDS as readonly string[]).includes(id);
}

export interface UltimateProcs {
  hit: boolean;
  crit: boolean;
  countered: Set<string>;
}

export interface UltimateFxCue {
  t: number;
  type: 'ultimate-fx';
  castId: number;
  skillId: UltimateId;
  effect: string;
  source: string;
  at: GridPoint;
  target?: string;
  follow?: string;
  facing?: Direction;
  to?: GridPoint;
  travelMs?: number;
  fromSocket?: boolean;
  arcPx?: number;
  offsetY?: number;
  untilMs?: number;
  rotation?: number;
  frameOffset?: number;
  frames?: number;
  mode?: 'link' | 'orbit' | 'aim';
}

export interface UltimateCast {
  id: number;
  skillId: UltimateId;
  source: string;
  target: string;
  origin: GridPoint;
  center: GridPoint;
  aim: GridPoint;
  powerSwingFacing?: Direction;
  finalFistFacing?: Direction;
  sonicSlashFacing?: Direction;
  thunderstormFacing?: Direction;
  renovatioFacing?: Direction;
  sharpshootFacing?: Direction;
  fencerFacing?: Direction;
  started: number;
  released: boolean;
  releaseAt: number;
  lockUntil: number;
  ends: number;
  next: number;
  count: number;
  previewed: number;
  level: number;
  power: number;
  damage: number;
  procs: UltimateProcs;
  links: Set<string>;
  touched: Set<string>;
  lastTravel: number;
}

export interface UltimateHooks {
  hit(cast: UltimateCast, source: Combatant, target: Combatant, damage: number, projectile?: boolean): { immune: boolean } | undefined;
  stun(actor: Combatant, duration: number, skillId: string): boolean;
  chance(pct: number): boolean;
  stand(actor: Combatant, at: GridPoint): boolean;
  clearShot(from: GridPoint, to: GridPoint): boolean;
  blink(actor: Combatant, target: Combatant): void;
  endPose(actor: Combatant, id: number): void;
}

const dist = (a: GridPoint, b: GridPoint) => Math.hypot(a.gx - b.gx, a.gy - b.gy);
const living = (a: Combatant) => a.hp > 0 && a.state !== 'dead' && a.state !== 'gone' && a.state !== 'leaving';
const config = (id: UltimateId) => SKILL_COMBAT_BY_ID[id];
const status = (id: UltimateId) => config(id).statusEffect;
const enemy = (source: Combatant, target: Combatant) => source.team !== target.team && living(target);
const byId = (a: Combatant, b: Combatant) => a.id < b.id ? -1 : a.id === b.id ? 0 : 1;
const byHp = (a: Combatant, b: Combatant) => a.hp - b.hp || byId(a,b);
const EPS = 1e-6;
const RENOVATIO_GROWTH_MS = 600;
const PULSE_ULTIMATES: ReadonlySet<UltimateId> = new Set([
  'wizard-thunderstorm', 'ninja-shuriken-overthrow', 'priest-renovatio', 'gunner-lead-hail', 'warden-sword-spin',
]);
const IMPACT_ULTIMATES: ReadonlySet<UltimateId> = new Set([
  'rogue-sonic-slash', 'brawler-final-fist', 'merchant-power-swing', 'alchemist-acid-juggling',
]);
const thousandfoldCount = skillHitCount('fencer-thousandfold-thrust');
const THOUSANDFOLD_STRIKES = thousandfoldCount === 1 ? [THOUSANDFOLD_HIT_OFFSETS_MS.at(-1)!]
  : strikeTimings(THOUSANDFOLD_HIT_OFFSETS_MS, thousandfoldCount);
/** Thousandfold Thrust holds the Fencer in place for its whole 12-frame clip. */
export const THOUSANDFOLD_LOCK_MS = clipLengthMs(FENCER_SKILL_CLIPS['thousandfold-thrust']);
/** Ground point of the Thousandfold field, forward of the caster along the aim. */
const THOUSANDFOLD_FIELD_FORWARD = 1.4;
const SYMPHONY_CLIP = BARD_SKILL_CLIPS['battle-song'];

export function ultimateDurationMs(id: UltimateId, level: number): number {
  const s = status(id);
  return (s.activeMs ?? s.durationMs) + (s.modifiers.durationPerLevelMs ?? 0) * (level - 1);
}

export function devotionLinkCount(level: number): number {
  const m = status('crusader-devotion').modifiers;
  return Math.min(m.maxLinks, m.baseLinks + Math.floor(level / m.levelsPerExtraLink));
}

export function renovatioHeal(maxHp: number, matk: number, level: number): number {
  const s = status('priest-renovatio');
  const power = skillPowerPct(level, 'priest-renovatio') / 100;
  return maxHp * Math.min(s.modifiers.maxHpHealCapPct, s.value * power) / 100 + s.modifiers.healMatkMul * matk * power;
}

export function samuraiWillStats(level: number) {
  const m = status('samurai-samurai-will').modifiers;
  return {
    haste: Math.min(m.maxAttackSpeedPct, m.attackSpeedPct + m.attackSpeedPerLevelPct * (level - 1)),
    crit: Math.min(m.maxCritChancePct, m.critChancePct + m.critChancePerLevelPct * (level - 1)), taken: m.damageTakenPct,
  };
}

export function grimReaperBonus(hp: number, atk: number, level: number): number {
  const s = status('reaper-grims-reaper');
  return Math.min(atk * s.modifiers.bonusAtkCapMul,
    hp * Math.min(s.modifiers.maxBonusCurrentHpPct, s.value + s.modifiers.bonusCurrentHpPerLevelPct * (level - 1)) / 100);
}

function inside(id: UltimateId, point: GridPoint, center: GridPoint) {
  const spread = config(id).spread;
  if (!spread) return false;
  const x = Math.abs(point.gx - center.gx) * 2 / spread.width, y = Math.abs(point.gy - center.gy) * 2 / spread.length;
  return spread.shape === 'circle' ? x*x + y*y <= 1 + EPS : x <= 1 + EPS && y <= 1 + EPS;
}

function bestCluster(enc: Encounter, source: Combatant, focus: Combatant, range: number): GridPoint | undefined {
  const foes = enc.actors.filter((a) => enemy(source,a));
  const spread = config('wizard-thunderstorm').spread!;
  const tried = new Set<string>();
  let best: { point: GridPoint; count: number } | undefined;
  for (const foe of foes) {
    const cell = cellOf(foe.pos);
    for (let x = -Math.floor(spread.width/2); x <= Math.floor(spread.width/2); x++) {
      for (let y = -Math.floor(spread.length/2); y <= Math.floor(spread.length/2); y++) {
        const point = cellCenter(cell.gx+x,cell.gy+y);
        const key = `${point.gx},${point.gy}`;
        if (tried.has(key) || dist(source.pos,point) > range + EPS) continue;
        tried.add(key);
        const count = foes.filter((a) => inside('wizard-thunderstorm',a.pos,point)).length;
        if (!count) continue;
        const rank = best ? dist(point,focus.pos) - dist(best.point,focus.pos) : 0;
        if (!best || count > best.count || (count === best.count && (rank < -EPS ||
          (Math.abs(rank) < EPS && (point.gx < best.point.gx || (point.gx === best.point.gx && point.gy < best.point.gy)))))) best = { point, count };
      }
    }
  }
  return best?.point;
}

export function ultimateTarget(enc: Encounter, actor: Combatant, focus: Combatant, id: UltimateId) {
  if (id === 'bard-grand-symphony') return { target: actor, center: { ...actor.pos } };
  const c = config(id);
  const range = c.range ?? actor.stats.range;
  const foes = enc.actors.filter((a) => enemy(actor,a));
  let target = focus;
  let center: GridPoint | undefined;
  if (id === 'rogue-sonic-slash') {
    target = foes.filter((a) => a.stats.range >= c.extra.preferredEnemyMinAttackRange && dist(actor.pos,a.pos) <= range).sort(byHp)[0] ?? focus;
  }
  if (id === 'wizard-thunderstorm') {
    center = bestCluster(enc,actor,focus,range);
    if (!center) return;
  } else if (id === 'crusader-devotion') {
    if (actor.hp / actor.stats.maxHp < status(id).modifiers.breakBelowHpPct / 100 || !enc.actors.some((a) =>
      a !== actor && a.team === actor.team && living(a) && dist(a.pos,actor.pos) <= range)) return;
  } else if (range === 0) {
    center = actor.pos;
    if (id === 'merchant-power-swing') {
      const inRange = foes.filter((a) => inside(id,a.pos,actor.pos));
      if (inRange.length < (c.trigger.minTargets ?? 2) && !inRange.some((a) => a.boss || a.trainingDummy)) return;
    } else if (id === 'warden-sword-spin') {
      if (!foes.some((a) => inside(id,a.pos,actor.pos))) return;
    } else if (id === 'priest-renovatio') {
      if (!enc.actors.some((a) => living(a) && inside(id,a.pos,actor.pos) &&
        ((a.team === actor.team && a.hp < a.stats.maxHp) || (a.team !== actor.team && undead(a))))) return;
    } else if (dist(actor.pos,focus.pos) > actor.stats.range + EPS) return;
  } else if (dist(actor.pos,target.pos) > range + EPS) return;
  if (id === 'ninja-shuriken-overthrow') { const c = cellOf(target.pos); center = cellCenter(c.gx,c.gy); }
  return { target, center: { ...(center ?? target.pos) } };
}

function undead(a: Combatant): boolean { return !!(a.monster && UNDEAD.has(a.monster)) || a.stats.element === 'undead'; }

export function makeUltimate(enc: Encounter, actor: Combatant, target: Combatant, id: UltimateId, center: GridPoint): UltimateCast {
  const c = config(id);
  const level = Math.min(SKILL_BY_ID[id].maxLevel,Math.max(1,enc.skillLevels[id] ?? 1));
  const power = skillPowerPct(level,id)/100;
  const from = { ...actor.pos };
  const angleTarget = id === 'wizard-thunderstorm' ? center : target.pos;
  const length = dist(from,angleTarget);
  const aim = length > EPS ? { gx:(angleTarget.gx-from.gx)/length,gy:(angleTarget.gy-from.gy)/length } : { gx:1,gy:0 };
  const castMs = skillCastMs(id,level,actor.stats.castSpeedPct + (actor.songBuff?.castSpeedPct ?? 0));
  const release = id === 'bard-grand-symphony' ? impactTimeMs(SYMPHONY_CLIP)
    : id === 'ninja-shuriken-overthrow' ? c.extra.travelMs : castMs;
  const duration = ultimateDurationMs(id,level);
  const flight = id === 'archer-sharpshoot' ? c.extra.travelMs : 0;
  const next = castMs + c.multiHit.warningMs;
  const lastImpact = id === 'fencer-thousandfold-thrust' ? THOUSANDFOLD_STRIKES.at(-1)!
    : next + (skillHitCount(id, level) - 1) * c.multiHit.intervalMs;
  const end = Math.max(release + flight + duration, lastImpact, release + flight);
  const lock = id === 'rogue-sonic-slash' ? end + 40 : id === 'gunner-lead-hail' ? end
    : id === 'dragoon-dragon-dash' ? c.extra.dashMs : id === 'brawler-final-fist' ? c.multiHit.warningMs + 100
    : id === 'archer-sharpshoot' ? end
    : id === 'fencer-thousandfold-thrust' ? THOUSANDFOLD_LOCK_MS
    : id === 'bard-grand-symphony' ? clipLengthMs(SYMPHONY_CLIP)
    : id === 'priest-renovatio' ? RENOVATIO_GROWTH_MS : id === 'ninja-shuriken-overthrow' || id === 'wizard-thunderstorm' ? release : 360;
  const now = enc.timeMs;
  return {
    id:enc.nextAttackId++,skillId:id,source:actor.id,target:target.id,origin:from,center:{ ...center },aim,
    started:now,released:false,releaseAt:now+release,lockUntil:now+lock,
    ends:now+Math.max(end,lock), next:now + next,count:0,previewed:-1,level,power,
    damage:(c.damage.base + c.damage.atkMul*actor.stats.damage + c.damage.matkMul*actor.stats.magicAttack*(1 + (activeExperimentalElixir(actor, now)?.value ?? 0)/100)) *
      (id === 'priest-renovatio' ? 1 : power),
    procs:{hit:false,crit:false,countered:new Set()},links:new Set(),touched:new Set(),lastTravel:0,
  };
}

function fx(enc: Encounter, cast: UltimateCast, effect: string, at: GridPoint, extra: Partial<UltimateFxCue> = {}) {
  const facing = cast.skillId === 'dragoon-dragon-dash'
    ? facingFromGridDelta(cast.aim.gx, cast.aim.gy, 'se') : cast.thunderstormFacing ?? cast.renovatioFacing;
  enc.events.push({t:enc.timeMs,type:'ultimate-fx',castId:cast.id,skillId:cast.skillId,source:cast.source,effect,at:{...at},
    ...(facing ? { facing } : {}), ...extra});
}

function startHop(enc: Encounter, cast: UltimateCast, from: GridPoint, target: Combatant) {
  const travelMs = config(cast.skillId).multiHit.intervalMs;
  const travel = { target:target.id,to:{...target.pos},travelMs,arcPx:24,fromSocket:cast.count===0 && enc.timeMs===cast.started };
  fx(enc,cast,'hop-trail',from,travel);
  fx(enc,cast,'flask',from,travel);
  fx(enc,cast,'acid-splash',target.pos,{follow:target.id,t:enc.timeMs+travelMs-60});
  cast.target = target.id;
}

export function announceUltimate(enc: Encounter, cast: UltimateCast, actor: Combatant, target: Combatant) {
  const at = cast.center;
  switch (cast.skillId) {
    case 'rogue-sonic-slash':
      cast.sonicSlashFacing = actor.facing;
      fx(enc, cast, 'dash-afterimage', cast.origin, {
        to: { ...target.pos }, travelMs: 150, facing: cast.sonicSlashFacing,
      });
      break;
    case 'alchemist-acid-juggling': startHop(enc,cast,cast.origin,target); break;
    case 'brawler-final-fist': {
      const facing = actor.facing;
      cast.finalFistFacing = facing;
      fx(enc, cast, 'cast-flare', actor.pos, { facing, follow: actor.id, untilMs: cast.next });
      fx(enc, cast, 'ground-shadow', actor.pos, { facing, follow: actor.id, untilMs: cast.next });
      break;
    }
    case 'archer-sharpshoot':
      cast.sharpshootFacing = actor.facing;
      fx(enc, cast, 'bow-charge', actor.pos, { follow: actor.id, untilMs: cast.releaseAt, facing: cast.sharpshootFacing });
      fx(enc, cast, 'target-lock', target.pos, { follow: target.id, untilMs: cast.releaseAt, facing: cast.sharpshootFacing });
      break;
    case 'priest-renovatio':
      cast.renovatioFacing = actor.facing;
      break;
    case 'wizard-thunderstorm':
      cast.thunderstormFacing = actor.facing;
      fx(enc,cast,'ground-runes',at,{untilMs:cast.releaseAt}); break;
    case 'merchant-power-swing':
      cast.powerSwingFacing = actor.facing;
      fx(enc, cast, 'greataxe-spin', actor.pos, {
        follow: actor.id, facing: cast.powerSwingFacing, frames: 3, untilMs: cast.next,
      });
      break;
    case 'ninja-shuriken-overthrow':
      fx(enc,cast,'steel-shuriken',cast.origin,{to:at,travelMs:cast.releaseAt-cast.started,offsetY:-22});
      fx(enc,cast,'blade-shadow',cast.origin,{to:at,travelMs:cast.releaseAt-cast.started}); break;
    case 'dragoon-dragon-dash':
      fx(enc,cast,'spectral-dragon',cast.origin,{follow:actor.id}); break;
    case 'fencer-thousandfold-thrust': {
      const facing = actor.facing;
      cast.fencerFacing = facing;
      const field = { gx: cast.origin.gx + cast.aim.gx * THOUSANDFOLD_FIELD_FORWARD, gy: cast.origin.gy + cast.aim.gy * THOUSANDFOLD_FIELD_FORWARD };
      cast.center = field;
      fx(enc, cast, 'charge-tip', actor.pos, { follow: actor.id, facing, offsetY: -30 });
      fx(enc, cast, 'initiation-ring', actor.pos, { follow: actor.id, facing, offsetY: -24, t: cast.started + 250 });
      fx(enc, cast, 'cross-rain-field', field, { facing, t: cast.started + 250 });
      fx(enc, cast, 'sword-barrage', field, { facing, t: cast.started + 350 });
      fx(enc, cast, 'final-thrust', field, { facing, t: cast.started + 1380 });
      break;
    }
  }
}

function release(enc: Encounter, cast: UltimateCast, actor: Combatant) {
  const at = cast.center;
  const untilMs = PULSE_ULTIMATES.has(cast.skillId) ? cast.ends : cast.releaseAt + ultimateDurationMs(cast.skillId,cast.level);
  switch (cast.skillId) {
    case 'wizard-thunderstorm':
      fx(enc,cast,'ground-runes',at,{untilMs}); fx(enc,cast,'cloud-ring',at,{untilMs,offsetY:-28}); break;
    case 'ninja-shuriken-overthrow':
      fx(enc,cast,'blade-shadow',at,{untilMs}); fx(enc,cast,'steel-shuriken',at,{untilMs,offsetY:-22}); break;
    case 'priest-renovatio': {
      const grownAt = cast.releaseAt + RENOVATIO_GROWTH_MS;
      fx(enc, cast, 'ground-halo', at, { untilMs });
      fx(enc, cast, 'tree-growth', at, { t: cast.releaseAt, untilMs: grownAt });
      fx(enc, cast, 'tree-sway', at, { t: grownAt, untilMs });
      break;
    }
    case 'bard-grand-symphony': {
      const { value, tickMs, modifiers } = status(cast.skillId);
      fx(enc, cast, 'golden-spiral', actor.pos, { follow: actor.id, offsetY: -18 });
      fx(enc, cast, 'prismatic-waves', actor.pos, { follow: actor.id, untilMs });
      for (const ally of enc.actors) {
        if (ally.team !== actor.team || !living(ally)) continue;
        ally.grandSymphony = {
          castId: cast.id, untilMs, nextTickMs: cast.releaseAt + tickMs, tickMs,
          damagePct: value, reductionPct: modifiers.damageReductionPct, manaPerTick: modifiers.manaPerTick,
        };
        fx(enc, cast, 'ally-emblem', ally.pos, { follow: ally.id, untilMs, offsetY: -39 });
      }
      break;
    }
    case 'samurai-samurai-will':
      actor.samuraiWill = {...samuraiWillStats(cast.level),untilMs};
      fx(enc,cast,'crimson-activation',actor.pos,{follow:actor.id}); fx(enc,cast,'eyes-and-katana',actor.pos,{follow:actor.id});
      fx(enc,cast,'aura-loop',actor.pos,{follow:actor.id,untilMs,t:enc.timeMs+360});
      fx(enc,cast,'cracked-shield',actor.pos,{follow:actor.id,untilMs,offsetY:-55}); break;
    case 'crusader-devotion': {
      const range = config(cast.skillId).range!;
      const targets = enc.actors.filter((a) => a !== actor && a.team === actor.team && living(a) && dist(a.pos,actor.pos)<=range)
        .sort(byHp).slice(0,devotionLinkCount(cast.level));
      for (const ally of targets) {
        cast.links.add(ally.id);
        fx(enc,cast,'gold-chain',at,{target:ally.id,mode:'link',untilMs,offsetY:-20});
        fx(enc,cast,'holy-sigil',ally.pos,{target:ally.id,follow:ally.id,untilMs,offsetY:-49});
      }
      break;
    }
    case 'reaper-grims-reaper':
      actor.grimReaper = { level:cast.level, untilMs, spent:new Set(), carry:0, castId:cast.id };
      fx(enc,cast,'ghost-scythe',actor.pos,{follow:actor.id}); fx(enc,cast,'blood-mist',actor.pos,{follow:actor.id});
      fx(enc,cast,'foot-smoke',actor.pos,{follow:actor.id,untilMs}); break;
    case 'gunner-lead-hail': {
      const endpoint = {gx:actor.pos.gx+cast.aim.gx*7,gy:actor.pos.gy+cast.aim.gy*7};
      fx(enc,cast,'cone-tint',actor.pos,{follow:actor.id,untilMs,to:endpoint,mode:'aim'});
      fx(enc,cast,'muzzle-flash',actor.pos,{follow:actor.id,untilMs,to:endpoint,mode:'aim'}); break;
    }
    case 'warden-sword-spin':
      fx(enc,cast,'amber-orbit-trail',actor.pos,{follow:actor.id,untilMs,mode:'orbit'});
      fx(enc,cast,'copper-sword',actor.pos,{follow:actor.id,untilMs,mode:'orbit'}); break;
  }
}

function knock(hooks: UltimateHooks, target: Combatant, direction: GridPoint, tiles: number) {
  if (target.boss || target.trainingDummy || !living(target)) return;
  const start = target.pos;
  for (let i=1;i<=6;i++) {
    const at = {gx:start.gx+direction.gx*tiles*i/6,gy:start.gy+direction.gy*tiles*i/6};
    if (!hooks.stand(target,at)) break;
    target.pos = at;
  }
}

function linearDash(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const c = config(cast.skillId), spread = c.spread!;
  const to = spread.length*Math.min(1,(enc.timeMs-cast.started)/c.extra.dashMs);
  const from = cast.lastTravel;
  for (let d=from;d<to-EPS;) {
    d = Math.min(d+.10,to);
    const p = {gx:cast.origin.gx+cast.aim.gx*d,gy:cast.origin.gy+cast.aim.gy*d};
    if (!hooks.stand(actor,p)) { cast.ends = enc.timeMs; cast.lockUntil = enc.timeMs; break; }
    actor.pos = p;
    cast.lastTravel = d;
  }
  // Stamp the wake only on terrain that the dash actually traversed.
  if (cast.lastTravel > from + EPS) {
    const spacing = .5;
    const first = from <= EPS ? 0 : Math.floor((from + EPS) / spacing) + 1;
    for (let i = first; i * spacing <= cast.lastTravel + EPS; i++) {
      fx(enc, cast, 'fire-streak', {
        gx: cast.origin.gx + cast.aim.gx * i * spacing,
        gy: cast.origin.gy + cast.aim.gy * i * spacing,
      }, { t: cast.started + i * spacing / spread.length * c.extra.dashMs });
    }
  }
  for (const target of enc.actors) {
    if (!enemy(actor,target) || cast.touched.has(target.id)) continue;
    const dx = target.pos.gx-cast.origin.gx,dy = target.pos.gy-cast.origin.gy;
    const forward = dx*cast.aim.gx+dy*cast.aim.gy;
    const across = -dx*cast.aim.gy+dy*cast.aim.gx;
    if (forward < from-EPS || forward > cast.lastTravel+EPS || Math.abs(across) > spread.width/2) continue;
    cast.touched.add(target.id);
    fx(enc,cast,'flame-impact',target.pos,{target:target.id,offsetY:-10});
    if (hitUltimateContact(cast, actor, target, hooks) && !target.boss) {
      const side = Math.sign(across) || 1;
      knock(hooks,target,{gx:-cast.aim.gy*side,gy:cast.aim.gx*side},c.statusEffect.value);
      fx(enc,cast,'landing-embers',target.pos);
    }
  }
}

function inHail(cast: UltimateCast, target: Combatant): boolean {
  const c = config(cast.skillId), spread = c.spread!;
  const dx = target.pos.gx-cast.origin.gx, dy = target.pos.gy-cast.origin.gy;
  const forward = dx*cast.aim.gx+dy*cast.aim.gy, length = Math.hypot(dx,dy);
  return forward >= 0 && forward <= spread.length && forward >= length*c.extra.coneDotMin &&
    Math.abs(-dx*cast.aim.gy+dy*cast.aim.gx) <= spread.width/2;
}

function thunderstormStrikes(cast: UltimateCast): GridPoint[] {
  const cell = cellOf(cast.center);
  return [0, -1, 1].map((dx, i) => cellCenter(cell.gx + dx, cell.gy + (i + cast.count) % 3 - 1));
}

function hitTick(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const id = cast.skillId, c = config(id), s = c.statusEffect;
  const target = enc.actors.find((a) => a.id === cast.target && living(a));
  if (id === 'rogue-sonic-slash' || id === 'brawler-final-fist' || id === 'alchemist-acid-juggling') {
    if (!target) { cast.next = Infinity; return; }
    if (id === 'rogue-sonic-slash') {
      const final = cast.count === c.multiHit.count-1;
      if (final) fx(enc, cast, 'finisher', target.pos, { offsetY: -20, facing: cast.sonicSlashFacing });
      const result = hooks.hit(cast,actor,target,cast.damage);
      if (final && result && !result.immune && living(target)) {
        target.ultimateBleed = {source:actor.id,skillId:id,damage:s.value*cast.power,nextTickMs:enc.timeMs+s.tickMs,
          untilMs:enc.timeMs+s.durationMs,ultimateProcs:cast.procs};
      }
    } else if (id === 'brawler-final-fist') {
      const facing = cast.finalFistFacing ?? actor.facing;
      if (actor.attack?.id === cast.id) {
        actor.attack.elapsedMs = actor.attack.castMs;
      }
      fx(enc, cast, 'spirit-fist', actor.pos, { facing, to: { ...target.pos } });
      fx(enc, cast, 'ground-slam', target.pos, { facing });
      if (hooks.hit(cast,actor,target,cast.damage)) {
        const d = dist(actor.pos,target.pos);
        if (d > EPS) knock(hooks,target,{gx:(target.pos.gx-actor.pos.gx)/d,gy:(target.pos.gy-actor.pos.gy)/d},s.modifiers.knockbackTiles);
        hooks.stun(target,s.durationMs,id);
      }
    } else {
      fx(enc,cast,'acid-stain',target.pos,{untilMs:enc.timeMs+1000});
      const result = hooks.hit(cast,actor,target,cast.damage*(1-cast.count*c.extra.bounceFalloffPctPerHop/100),true);
      if (result && !result.immune && living(target)) target.corrodeUntilMs = enc.timeMs+s.durationMs;
      const radius = c.spread!.width/2;
      const next = cast.count+1 < c.multiHit.count ? enc.actors.filter((a) => a !== target && enemy(actor,a) && dist(a.pos,target.pos)<=radius+EPS)
        .sort((a,b) => dist(a.pos,target.pos)-dist(b.pos,target.pos) || byId(a,b))[0] : undefined;
      if (next) startHop(enc,cast,target.pos,next); else cast.next = Infinity;
    }
    return;
  }

  const center = id === 'warden-sword-spin' || id === 'merchant-power-swing' ? actor.pos : cast.center;
  if (id === 'merchant-power-swing') {
    const facing = cast.powerSwingFacing ?? actor.facing;
    fx(enc, cast, 'greataxe-spin', center, { facing, frameOffset: 3, frames: 5 });
    fx(enc, cast, 'coin-crack', center, { facing });
  }
  if (id === 'wizard-thunderstorm') {
    fx(enc, cast, 'field-pulse', center);
    for (const strike of thunderstormStrikes(cast)) {
      fx(enc, cast, 'lightning-bolt', strike, { frameOffset: 1, frames: 4 });
      fx(enc, cast, 'scorch-spark', strike);
    }
  }
  if (id === 'priest-renovatio') {
    fx(enc, cast, 'healing-pulse', center);
    for (const ally of enc.actors.filter((a) => a.team === actor.team && living(a) && inside(id,a.pos,center))) {
      const before = ally.hp;
      ally.hp = Math.min(ally.stats.maxHp,ally.hp + soulHealing(enc, ally, Math.round(renovatioHeal(ally.stats.maxHp,actor.stats.magicAttack,cast.level))));
      if (ally.hp > before) enc.events.push({t:enc.timeMs,type:'heal',healId:enc.nextEffectId++,source:actor.id,target:ally.id,skillId:id,amount:ally.hp-before,hpAfter:ally.hp});
      fx(enc,cast,'healing-mote',ally.pos,{target:ally.id});
    }
  }
  if (id === 'gunner-lead-hail') fx(enc,cast,'brass-casing',actor.pos,{follow:actor.id,offsetY:-29});
  for (const foe of enc.actors) {
    if (!enemy(actor,foe) || (id === 'gunner-lead-hail' ? !inHail(cast,foe) : !inside(id,foe.pos,center))) continue;
    if (id === 'priest-renovatio' && !undead(foe)) continue;
    const result = hooks.hit(cast,actor,foe,cast.damage,id === 'gunner-lead-hail');
    if (id === 'merchant-power-swing' && result && hooks.stun(foe,s.durationMs,id)) {
      fx(enc,cast,'stun-stars',foe.pos,{follow:foe.id,untilMs:foe.stunUntilMs!,offsetY:-50});
    } else if (id === 'wizard-thunderstorm') {
      fx(enc,cast,'scorch-spark',foe.pos);
      if (result && !result.immune && !foe.boss && (foe.stunResistUntilMs ?? 0) <= enc.timeMs && hooks.chance(s.value)) hooks.stun(foe,s.durationMs,id);
    } else if (id === 'ninja-shuriken-overthrow') fx(enc,cast,'grinding-sparks',foe.pos,{offsetY:-10});
    else if (id === 'priest-renovatio') fx(enc,cast,'undead-flare',foe.pos);
    else if (id === 'gunner-lead-hail') {
      fx(enc,cast,'tracer',actor.pos,{to:foe.pos,mode:'aim',offsetY:-22}); fx(enc,cast,'dirt-sparks',foe.pos);
    } else if (id === 'warden-sword-spin') fx(enc,cast,'cut-spark',foe.pos,{offsetY:-10});
    if (!living(actor)) break;
  }
}

function preImpactFx(enc: Encounter, cast: UltimateCast) {
  if (cast.previewed === cast.count || !Number.isFinite(cast.next) || enc.timeMs+EPS < cast.next-40) return;
  cast.previewed = cast.count;
  if (cast.skillId === 'rogue-sonic-slash') {
    const target = enc.actors.find((a)=>a.id===cast.target && living(a));
    if (!target) return;
    const final = cast.count === config(cast.skillId).multiHit.count - 1;
    const first = final ? 6 : cast.count % 2 * 3;
    fx(enc, cast, 'crescent-atlas', target.pos, {
      follow: target.id, offsetY: -20, t: cast.next - 40,
      facing: cast.sonicSlashFacing, frameOffset: first, frames: 3,
    });
  } else if (cast.skillId === 'wizard-thunderstorm' && cast.next <= cast.ends+EPS) {
    for (const strike of thunderstormStrikes(cast)) {
      fx(enc, cast, 'lightning-bolt', strike, { t: cast.next - 40, frames: 1 });
    }
  }
}

function breakLink(enc: Encounter, cast: UltimateCast, source: Combatant, target: Combatant | undefined, id: string) {
  cast.links.delete(id);
  if (!target) return;
  fx(enc,cast,'chain-break',{gx:(source.pos.gx+target.pos.gx)/2,gy:(source.pos.gy+target.pos.gy)/2},{offsetY:-20});
}

function checkLinks(enc: Encounter, cast: UltimateCast, source: Combatant) {
  const range = config('crusader-devotion').range!;
  const healthy = living(source) && source.hp*100/source.stats.maxHp >= status('crusader-devotion').modifiers.breakBelowHpPct;
  for (const id of cast.links) {
    const target = enc.actors.find((a) => a.id === id);
    if (!healthy || !target || !living(target) || dist(source.pos,target.pos)>range+EPS) breakLink(enc,cast,source,target,id);
  }
}

export function devotionRedirect(enc: Encounter, target: Combatant, damage: number) {
  for (const cast of enc.ultimates ?? []) {
    if (cast.skillId !== 'crusader-devotion' || !cast.links.has(target.id) || enc.timeMs > cast.ends) continue;
    const source = enc.actors.find((a) => a.id === cast.source);
    if (!source) continue;
    checkLinks(enc,cast,source);
    if (!cast.links.has(target.id)) continue;
    const redirected = Math.floor(damage*status(cast.skillId).value/100);
    if (!redirected) return;
    fx(enc,cast,'transfer-pulse',target.pos,{to:source.pos,travelMs:150,offsetY:-20});
    return { source, redirected };
  }
}

function finish(enc: Encounter, cast: UltimateCast, actor: Combatant | undefined, hooks: UltimateHooks, cancelled = false) {
  if (actor) {
    hooks.endPose(actor,cast.id);
    switch (cast.skillId) {
      case 'crusader-devotion': for (const id of cast.links) breakLink(enc,cast,actor,enc.actors.find((a)=>a.id===id),id); break;
      case 'wizard-thunderstorm': if (cast.released) fx(enc,cast,'cloud-dissipate',cast.center,{offsetY:-28}); break;
      case 'ninja-shuriken-overthrow': if (cast.released) fx(enc,cast,'steel-shuriken',cast.center,{to:actor.pos,travelMs:250,offsetY:-22}); break;
      case 'priest-renovatio':
        if (cast.released && enc.timeMs + EPS >= cast.releaseAt + RENOVATIO_GROWTH_MS) {
          fx(enc, cast, 'tree-wither', cast.center);
        }
        break;
      case 'gunner-lead-hail': fx(enc,cast,'muzzle-smoke',actor.pos,{offsetY:-26}); break;
      case 'dragoon-dragon-dash': fx(enc,cast,'landing-embers',actor.pos); break;
      case 'warden-sword-spin':
        fx(enc,cast,'orbit-fade',actor.pos,{follow:actor.id,mode:'orbit'});
        fx(enc,cast,'trail-fade',actor.pos,{follow:actor.id,mode:'orbit'}); break;
      case 'samurai-samurai-will': actor.samuraiWill = undefined; break;
      case 'reaper-grims-reaper': actor.grimReaper = undefined; break;
      case 'fencer-thousandfold-thrust':
        if (!cancelled) fx(enc, cast, 'recovery-wisps', actor.pos, { follow: actor.id, facing: cast.fencerFacing, offsetY: -30 });
        break;
    }
  }
  enc.events.push({t:enc.timeMs,type:'ultimate-end',castId:cast.id,skillId:cast.skillId,cancelled});
}

function stepSharpshoot(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks): boolean {
  const target = enc.actors.find((foe) => foe.id === cast.target && enemy(actor, foe));
  const now = enc.timeMs;
  const shot = config(cast.skillId);
  if (!target || (!cast.released && ((actor.stunUntilMs ?? 0) > now || (actor.freezeUntilMs ?? 0) > now))) {
    finish(enc, cast, actor, hooks, true);
    return false;
  }
  if (!cast.released && now + EPS >= cast.releaseAt) {
    if (dist(actor.pos, target.pos) > (shot.range ?? actor.stats.range) + EPS || !hooks.clearShot(actor.pos, target.pos)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    cast.released = true;
    cast.origin = { ...actor.pos };
    cast.ends = now + shot.extra.travelMs;
    const facing = facingFromGridDelta(target.pos.gx - actor.pos.gx, target.pos.gy - actor.pos.gy,
      cast.sharpshootFacing ?? actor.facing);
    cast.sharpshootFacing = facing;
    actor.facing = facing;
    fx(enc, cast, 'release-shock', cast.origin, { facing });
    fx(enc, cast, 'aimed-arrow', cast.origin, {
      facing, target: target.id, to: { ...target.pos }, travelMs: shot.extra.travelMs,
    });
  }
  if (now + EPS < cast.ends) return true;
  if (!hooks.clearShot(cast.origin, target.pos)) {
    finish(enc, cast, actor, hooks, true);
    return false;
  }
  fx(enc, cast, 'impact-star', target.pos, { offsetY: -23, facing: cast.sharpshootFacing });
  hitUltimateContact(cast, actor, target, hooks, true);
  finish(enc, cast, actor, hooks);
  return false;
}

function hitUltimateContact(cast: UltimateCast, actor: Combatant, target: Combatant, hooks: UltimateHooks, projectile = false) {
  const count = skillHitCount(cast.skillId, cast.level);
  let result: ReturnType<UltimateHooks['hit']>;
  for (let hit = 0; hit < count && living(actor) && living(target); hit++) {
    result = (projectile ? hooks.hit(cast, actor, target, cast.damage, true)
      : hooks.hit(cast, actor, target, cast.damage)) ?? result;
  }
  return result;
}

/** Thousandfold Thrust: the last configured strike is the finisher. */
function stepThousandfold(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const offsets = THOUSANDFOLD_STRIKES;
  const m = status(cast.skillId).modifiers;
  const reach = actor.stats.range + 0.6;
  while (cast.count < offsets.length && enc.timeMs + EPS >= cast.started + offsets[cast.count]) {
    const final = cast.count === offsets.length - 1;
    let target = enc.actors.find((a) => a.id === cast.target && enemy(actor, a) && dist(actor.pos, a.pos) <= reach + EPS);
    if (!target) {
      target = enc.actors.filter((a) => enemy(actor, a) && dist(actor.pos, a.pos) <= reach + EPS)
        .sort((a, b) => dist(actor.pos, a.pos) - dist(actor.pos, b.pos) || byId(a, b))[0];
      if (target) cast.target = target.id;
    }
    cast.count++;
    if (!target) continue;
    const facing = cast.fencerFacing ?? actor.facing;
    if (final) {
      const exposed = target.exposed?.sourceId === actor.id && enc.timeMs <= target.exposed.untilMs;
      const damage = actor.stats.damage * m.finisherAtkMul * cast.power * (exposed ? 1 + m.exposedFinisherBonusPct / 100 : 1);
      fx(enc, cast, 'finishing-thrust', actor.pos, { facing, to: { ...target.pos }, mode: 'aim', offsetY: -22 });
      fx(enc, cast, 'final-starburst', target.pos, { facing, target: target.id, offsetY: -20 });
      hooks.hit(cast, actor, target, damage);
    } else {
      fx(enc, cast, 'needle-thrust', actor.pos, { facing, to: { ...target.pos }, mode: 'aim', offsetY: -22 - (cast.count % 3) * 4 });
      hooks.hit(cast, actor, target, cast.damage);
    }
    if (!living(actor)) break;
  }
}

export function stepUltimates(enc: Encounter, hooks: UltimateHooks) {
  if (!enc.ultimates?.length) return;
  enc.ultimates = enc.ultimates.filter((cast) => {
    const actor = enc.actors.find((a) => a.id === cast.source);
    if (!actor || !living(actor) || (cast.skillId === 'gunner-lead-hail' && (actor.stunUntilMs ?? 0) > enc.timeMs)) {
      const releasedSymphony = cast.skillId === 'bard-grand-symphony' && cast.released;
      if (releasedSymphony && enc.timeMs + EPS < cast.ends) return true;
      finish(enc,cast,actor,hooks,!releasedSymphony);
      return false;
    }
    const id = cast.skillId, c = config(id);
    if (id === 'archer-sharpshoot') return stepSharpshoot(enc, cast, actor, hooks);
    if (id === 'brawler-final-fist' && cast.count === 0 &&
        !enc.actors.some((target) => target.id === cast.target && enemy(actor, target))) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (!cast.released && enc.timeMs+EPS >= cast.releaseAt) { cast.released = true; release(enc,cast,actor); }
    if (id === 'crusader-devotion' && cast.released) checkLinks(enc,cast,actor);
    if (id === 'rogue-sonic-slash' && !cast.touched.has(actor.id) && enc.timeMs+EPS >= cast.started+150) {
      const target = enc.actors.find((a) => a.id === cast.target && living(a));
      if (target) hooks.blink(actor,target);
      cast.touched.add(actor.id);
    }
    if (id === 'dragoon-dragon-dash') linearDash(enc,cast,actor,hooks);
    if (id === 'fencer-thousandfold-thrust') stepThousandfold(enc,cast,actor,hooks);
    if (id === 'ninja-shuriken-overthrow' && cast.released && enc.timeMs <= cast.ends+EPS) {
      for (const foe of enc.actors) if (enemy(actor,foe) && inside(id,foe.pos,cast.center)) foe.ultimateChillUntilMs = enc.timeMs + c.statusEffect.durationMs;
    }
    const usesHit = PULSE_ULTIMATES.has(id) || IMPACT_ULTIMATES.has(id);
    const hitCount = skillHitCount(id, cast.level);
    if (usesHit && cast.released) preImpactFx(enc,cast);
    while (usesHit && cast.released && cast.count < hitCount && cast.next <= enc.timeMs+EPS && cast.next <= cast.ends+EPS) {
      hitTick(enc,cast,actor,hooks);
      cast.count++;
      cast.next = cast.count < hitCount ? cast.next + c.multiHit.intervalMs : Infinity;
      if (!living(actor)) break;
    }
    if (enc.timeMs+EPS >= cast.lockUntil) hooks.endPose(actor,cast.id);
    if (enc.timeMs+EPS < cast.ends) return true;
    finish(enc,cast,actor,hooks);
    return false;
  });
}

export function clearUltimates(enc: Encounter, hooks: UltimateHooks) {
  if (!enc.ultimates?.length) return;
  for (const cast of enc.ultimates) finish(enc,cast,enc.actors.find((a)=>a.id===cast.source),hooks,true);
  enc.ultimates = [];
}

export function refreshUltimate(enc: Encounter, actor: Combatant, skillId: UltimateId, hooks: UltimateHooks) {
  if (!enc.ultimates?.length) return;
  enc.ultimates = enc.ultimates.filter((cast) => {
    if (cast.source !== actor.id || cast.skillId !== skillId) return true;
    finish(enc,cast,actor,hooks,true);
    return false;
  });
}
