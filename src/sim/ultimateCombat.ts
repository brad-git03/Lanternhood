import { soulHealing } from './soulburst/combat';
import { CAROUSEL, DEATH_CAROUSEL, carouselFacingAt } from './deathCarousel';
import { HEAVEN_FIST, HEAVEN_SHATTERING_FIST } from './heavenShatteringFist';
import { LAST_REAPING, REAPING } from './lastReaping';
import { FORTUNE, RUNAWAY_FORTUNE } from './runawayFortune';
import { CUTS, THOUSAND_CUTS } from './thousandCuts';
import { PETAL_TEMPEST, PETAL_WOUND_MS, TEMPEST_DURATION, TEMPEST_FINAL_ATK, TEMPEST_FINISH_MS, TEMPEST_HITS,
  TEMPEST_NORMAL_ATK, TEMPEST_RADIUS, TEMPEST_TOTAL_ATK } from './petalTempest';
import { DIRECTIONS } from './clips';
import { CATASTROPHIC_REACTION, REACTION_BLASTS, REACTION_BURST_MATK_MUL, REACTION_BURN,
  REACTION_FINALE_MS, REACTION_MDEF, REACTION_RESIDUE_MS } from './catastrophicReaction';
import { SKILL_COMBAT_BY_ID, UNDEAD, skillCastMs } from './combatSkills';
import type { Combatant, Encounter } from './encounter';
import type { Direction } from './clips';
import { facingFromGridDelta, type GridPoint } from './iso';
import { cellCenter, cellKey, cellOf } from './room';
import { GOLDEN_VERDICT, VERDICT_CONTACT_HOLD_MS, VERDICT_REACH, goldenVerdictPattern } from './goldenVerdict';
import { SKILL_BY_ID, skillHitCount, skillPowerPct } from './skills';
import { activeExperimentalElixir } from './statusEffects';
import { FENCER_SKILL_CLIPS, THOUSANDFOLD_HIT_OFFSETS_MS } from './class/fencer';
import { BARD_SKILL_CLIPS } from './class/bard';
import { clipLengthMs, impactTimeMs, strikeTimings } from './clips';

const ULTIMATE_RUNTIME_IDS = [
  THOUSAND_CUTS, CATASTROPHIC_REACTION, HEAVEN_SHATTERING_FIST,
  RUNAWAY_FORTUNE, 'wizard-thunderstorm', 'ninja-shuriken-overthrow',
  'priest-renovatio', PETAL_TEMPEST, 'crusader-devotion',
  'dragoon-dragon-dash', LAST_REAPING, DEATH_CAROUSEL,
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
  reachScale?: number;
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
  verdict?: ReturnType<typeof goldenVerdictPattern>;
  carouselFacing?: Direction;
  dashPos?: GridPoint;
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
  hit(cast: UltimateCast, source: Combatant, target: Combatant, damage: number, projectile?: boolean): { immune: boolean; hpLost: number } | undefined;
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
  'wizard-thunderstorm', 'ninja-shuriken-overthrow', 'priest-renovatio',
]);
const IMPACT_ULTIMATES: ReadonlySet<UltimateId> = new Set([]);
const thousandfoldCount = skillHitCount('fencer-thousandfold-thrust');
const THOUSANDFOLD_STRIKES = thousandfoldCount === 1 ? [THOUSANDFOLD_HIT_OFFSETS_MS.at(-1)!]
  : strikeTimings(THOUSANDFOLD_HIT_OFFSETS_MS, thousandfoldCount);
/** Thousandfold Thrust holds the Fencer in place for its whole 12-frame clip. */
export const THOUSANDFOLD_LOCK_MS = clipLengthMs(FENCER_SKILL_CLIPS['thousandfold-thrust']);
/** Ground point of the Thousandfold field, forward of the caster along the aim. */
const THOUSANDFOLD_FIELD_FORWARD = 1.4;
const SYMPHONY_CLIP = BARD_SKILL_CLIPS['battle-song'];

export function ultimateDurationMs(id: UltimateId, level: number): number {
  if (id === DEATH_CAROUSEL) return CAROUSEL.durationMs;
  if (id === PETAL_TEMPEST) return TEMPEST_DURATION;
  if (id === LAST_REAPING) return REAPING.totalMs;
  if (id === HEAVEN_SHATTERING_FIST) return HEAVEN_FIST.totalMs;
  if (id === THOUSAND_CUTS) return CUTS.totalMs;
  if (id === RUNAWAY_FORTUNE) return FORTUNE.totalMs;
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

export function grimReaperBonus(_hp: number, _atk: number, _level: number): number {
  return 0;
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
  if (id === CATASTROPHIC_REACTION && !enemy(actor, focus)) return;
  if (id === DEATH_CAROUSEL) {
    if (!enc.actors.some(a => enemy(actor,a) && dist(actor.pos,a.pos) <= CAROUSEL.radius + EPS)) return;
    return { target: focus, center: { ...actor.pos } };
  }
  if (id === HEAVEN_SHATTERING_FIST) {
    if (!enc.actors.some(a => enemy(actor, a) && dist(actor.pos, a.pos) <= HEAVEN_FIST.waves[2].radius + EPS)) return;
    return { target: focus, center: { ...actor.pos } };
  }
  if (id === LAST_REAPING) {
    if (!enemy(actor, focus) || dist(actor.pos, focus.pos) > REAPING.range + EPS) return;
    return { target: focus, center: { ...focus.pos } };
  }
  if (id === THOUSAND_CUTS) {
    if (!enemy(actor, focus) || dist(actor.pos, focus.pos) > CUTS.range + EPS) return;
    return { target: focus, center: { ...focus.pos } };
  }
  if (id === RUNAWAY_FORTUNE) {
    if (!enemy(actor, focus) || dist(actor.pos, focus.pos) > FORTUNE.range + EPS) return;
    return { target: focus, center: { ...focus.pos } };
  }
  if (id === PETAL_TEMPEST) {
    if (!enc.actors.some(a => enemy(actor,a) && dist(actor.pos,a.pos) <= TEMPEST_RADIUS + EPS)) return;
    return { target: focus, center: { ...actor.pos } };
  }
  if (id === GOLDEN_VERDICT) {
    const { cells } = goldenVerdictPattern(enc.room, actor.pos, focus.pos, actor.facing);
    const affected = new Set(cells.map(cellKey));
    if (enc.actors.some(a => enemy(actor, a) && affected.has(cellKey(cellOf(a.pos))))) {
      return { target: focus, center: { ...actor.pos } };
    }
    return;
  }
  const c = config(id);
  const range = c.range ?? actor.stats.range;
  let target = focus;
  let center: GridPoint | undefined;
  if (id === 'wizard-thunderstorm') {
    center = bestCluster(enc,actor,focus,range);
    if (!center) return;
  } else if (id === 'crusader-devotion') {
    if (actor.hp / actor.stats.maxHp < status(id).modifiers.breakBelowHpPct / 100 || !enc.actors.some((a) =>
      a !== actor && a.team === actor.team && living(a) && dist(a.pos,actor.pos) <= range)) return;
  } else if (range === 0) {
    center = actor.pos;
    if (id === 'priest-renovatio') {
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
  const lock = id === THOUSAND_CUTS ? CUTS.returnMs : id === RUNAWAY_FORTUNE ? FORTUNE.launchMs : id === DEATH_CAROUSEL ? release + CAROUSEL.durationMs + CAROUSEL.recoveryMs
    : id === 'dragoon-dragon-dash' ? c.extra.dashMs
    : id === HEAVEN_SHATTERING_FIST ? HEAVEN_FIST.lockMs
    : id === LAST_REAPING ? REAPING.lockMs
    : id === PETAL_TEMPEST ? release + TEMPEST_DURATION
    : id === CATASTROPHIC_REACTION ? release + 150
    : id === GOLDEN_VERDICT ? release + VERDICT_CONTACT_HOLD_MS
    : id === 'archer-sharpshoot' ? end
    : id === 'fencer-thousandfold-thrust' ? THOUSANDFOLD_LOCK_MS
    : id === 'bard-grand-symphony' ? clipLengthMs(SYMPHONY_CLIP)
    : id === 'priest-renovatio' ? RENOVATIO_GROWTH_MS : id === 'ninja-shuriken-overthrow' || id === 'wizard-thunderstorm' ? release : 360;
  const now = enc.timeMs;
  return {
    id:enc.nextAttackId++,skillId:id,source:actor.id,target:target.id,origin:from,center:{ ...center },aim,
    verdict: id === GOLDEN_VERDICT ? goldenVerdictPattern(enc.room, from, target.pos, actor.facing) : undefined,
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

export function announceUltimate(enc: Encounter, cast: UltimateCast, actor: Combatant, target: Combatant) {
  const at = cast.center;
  switch (cast.skillId) {
    case THOUSAND_CUTS:
      fx(enc, cast, 'cuts-arena', cast.center, { untilMs: cast.started + CUTS.totalMs });
      break;
    case RUNAWAY_FORTUNE:
      fx(enc, cast, 'fortune-summon', cast.origin, {
        facing: facingFromGridDelta(cast.aim.gx, cast.aim.gy, actor.facing),
        follow: actor.id,
        untilMs: cast.started + FORTUNE.launchMs,
      });
      break;
    case GOLDEN_VERDICT: {
      const verdict = cast.verdict!;
      fx(enc, cast, 'verdict-seal', cast.origin, { untilMs: cast.releaseAt });
      fx(enc, cast, 'verdict-blade', cast.origin, {
        facing: verdict.facing, reachScale: verdict.bladeReach / VERDICT_REACH, untilMs: cast.ends,
      });
      for (const { gx, gy } of verdict.cells) {
        fx(enc, cast, 'verdict-warning', cellCenter(gx, gy), { untilMs: cast.releaseAt });
      }
      break;
    }
    case DEATH_CAROUSEL:
      cast.carouselFacing = actor.facing;
      fx(enc, cast, 'carousel-charge', cast.origin, { facing: actor.facing, follow: actor.id, untilMs: cast.releaseAt });
      break;
    case PETAL_TEMPEST:
      fx(enc, cast, 'tempest-charge', cast.origin, { facing: actor.facing, untilMs: cast.releaseAt });
      break;
    case CATASTROPHIC_REACTION:
      fx(enc, cast, 'reaction-mix', cast.origin, { follow: actor.id, untilMs: cast.releaseAt });
      break;
    case LAST_REAPING:
      fx(enc, cast, 'reaping-sigil', cast.center, { untilMs: cast.started + REAPING.dissolveMs });
      break;
    case HEAVEN_SHATTERING_FIST:
      actor.heavenFistUntilMs = cast.started + HEAVEN_FIST.totalMs;
      fx(enc, cast, 'fist-charge', cast.origin, { follow: actor.id, untilMs: cast.started + HEAVEN_FIST.castMs });
      break;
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
  }
}

function knock(enc: Encounter, hooks: UltimateHooks, target: Combatant, direction: GridPoint, tiles: number) {
  if (target.boss || target.trainingDummy || !living(target) || (target.deathCarouselUntilMs ?? 0) > enc.timeMs || (target.heavenFistUntilMs ?? 0) > enc.timeMs) return;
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
      knock(enc,hooks,target,{gx:-cast.aim.gy*side,gy:cast.aim.gx*side},c.statusEffect.value);
      fx(enc,cast,'landing-embers',target.pos);
    }
  }
}

function thunderstormStrikes(cast: UltimateCast): GridPoint[] {
  const cell = cellOf(cast.center);
  return [0, -1, 1].map((dx, i) => cellCenter(cell.gx + dx, cell.gy + (i + cast.count) % 3 - 1));
}

function hitTick(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const id = cast.skillId, c = config(id), s = c.statusEffect;
  const center = cast.center;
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
  for (const foe of enc.actors) {
    if (!enemy(actor,foe) || !inside(id,foe.pos,center)) continue;
    if (id === 'priest-renovatio' && !undead(foe)) continue;
    const result = hooks.hit(cast,actor,foe,cast.damage);
    if (id === 'wizard-thunderstorm') {
      fx(enc,cast,'scorch-spark',foe.pos);
      if (result && !result.immune && !foe.boss && (foe.stunResistUntilMs ?? 0) <= enc.timeMs && hooks.chance(s.value)) hooks.stun(foe,s.durationMs,id);
    } else if (id === 'ninja-shuriken-overthrow') fx(enc,cast,'grinding-sparks',foe.pos,{offsetY:-10});
    else if (id === 'priest-renovatio') fx(enc,cast,'undead-flare',foe.pos);
    if (!living(actor)) break;
  }
}

function preImpactFx(enc: Encounter, cast: UltimateCast) {
  if (cast.previewed === cast.count || !Number.isFinite(cast.next) || enc.timeMs+EPS < cast.next-40) return;
  cast.previewed = cast.count;
  if (cast.skillId === 'wizard-thunderstorm' && cast.next <= cast.ends+EPS) {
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
      case DEATH_CAROUSEL: actor.deathCarouselUntilMs = undefined; break;
      case THOUSAND_CUTS:
        actor.thousandCutsUntilMs = undefined;
        actor.thousandCutsHiddenUntilMs = undefined;
        break;
      case HEAVEN_SHATTERING_FIST: actor.heavenFistUntilMs = undefined; break;
      case 'dragoon-dragon-dash': fx(enc,cast,'landing-embers',actor.pos); break;
      case PETAL_TEMPEST: actor.petalTempestUntilMs = undefined; break;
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

function stepCatastrophicReaction(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const now = enc.timeMs;
  if (!cast.released) {
    if (!living(actor) || (actor.stunUntilMs ?? 0) > now || (actor.freezeUntilMs ?? 0) > now
      || (actor.newSkillStatus?.silenceUntil ?? 0) > now) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (now + EPS < cast.releaseAt) return true;
    const target = enc.actors.find(a => a.id === cast.target && enemy(actor, a));
    if (!target || dist(actor.pos, target.pos) > config(cast.skillId).range! + EPS
      || !hooks.clearShot(actor.pos, target.pos)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    cast.released = true;
    cast.releaseAt = now;
    cast.lockUntil = now + 150;
    cast.center = { ...target.pos };
    cast.ends = now + REACTION_BLASTS[2].afterReleaseMs + REACTION_FINALE_MS + REACTION_RESIDUE_MS;
    const travelMs = REACTION_BLASTS[0].afterReleaseMs;
    actor.facing = facingFromGridDelta(target.pos.gx - actor.pos.gx, target.pos.gy - actor.pos.gy, actor.facing);
    fx(enc, cast, 'reaction-flask', actor.pos, { to: cast.center, travelMs,
      arcPx: 66, fromSocket: true, mode: 'aim', facing: actor.facing });
    fx(enc, cast, 'reaction-warning', cast.center, { untilMs: now + travelMs });
  }

  for (let blast = REACTION_BLASTS[cast.count]; blast && now + EPS >= cast.releaseAt + blast.afterReleaseMs;
       blast = REACTION_BLASTS[++cast.count]) {
    fx(enc, cast, blast.effect, cast.center);
    for (const foe of enc.actors.filter(a => enemy(actor, a) && dist(a.pos, cast.center) <= blast.radius + EPS)) {
      const result = hooks.hit(cast, actor, foe, cast.damage * blast.matkMul / REACTION_BURST_MATK_MUL);
      if (!result || result.hpLost <= 0 || !living(foe) || cast.touched.has(foe.id)) continue;
      cast.touched.add(foe.id);
      foe.chemicalMdefUntilMs = Math.max(foe.chemicalMdefUntilMs ?? 0, now + REACTION_MDEF.durationMs);
      const untilMs = now + REACTION_BURN.ticks * REACTION_BURN.tickMs;
      (foe.chemicalBurns ??= []).push({ source: actor.id, skillId: CATASTROPHIC_REACTION,
        damage: cast.damage * REACTION_BURN.matkMul / REACTION_BURST_MATK_MUL,
        nextTickMs: now + REACTION_BURN.tickMs, untilMs });
      fx(enc, cast, 'reaction-burn', foe.pos, { follow: foe.id, untilMs });
    }
    if (blast === REACTION_BLASTS[2]) fx(enc, cast, 'reaction-residue', cast.center, { t: now + REACTION_FINALE_MS });
  }
  if (now + EPS >= cast.lockUntil) hooks.endPose(actor, cast.id);
  if (now + EPS < cast.ends) return true;
  finish(enc, cast, actor, hooks);
  return false;
}

function tempestInterrupted(actor: Combatant, now: number) {
  return !living(actor) || (actor.stunUntilMs ?? 0) > now || (actor.freezeUntilMs ?? 0) > now
    || (actor.newSkillStatus?.sleepUntil ?? 0) > now || (actor.newSkillStatus?.airborneUntil ?? 0) > now;
}

export function petalTempestMoveFactor(enc: Encounter, actor: Combatant): number {
  for (const cast of enc.ultimates ?? []) {
    if (cast.skillId !== PETAL_TEMPEST || !cast.released || enc.timeMs >= cast.ends
      || dist(cast.center, actor.pos) > TEMPEST_RADIUS + EPS) continue;
    const source = enc.actors.find(a => a.id === cast.source);
    if (source && enemy(source, actor) && !tempestInterrupted(source, enc.timeMs)) {
      return actor.boss ? .8 : .7;
    }
  }
  return 1;
}

function stepPetalTempest(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const now = enc.timeMs;
  if (tempestInterrupted(actor, now) || dist(actor.pos, cast.origin) > EPS) {
    finish(enc, cast, actor, hooks, true);
    return false;
  }
  if (!cast.released) {
    if (now + EPS < cast.releaseAt) return true;
    cast.released = true;
    cast.releaseAt = now;
    cast.ends = now + TEMPEST_DURATION;
    actor.petalTempestUntilMs = cast.ends;
    fx(enc, cast, 'tempest-cyclone', cast.center, { untilMs: cast.ends });
  }
  while (cast.count < TEMPEST_HITS.length && now + EPS >= cast.releaseAt + TEMPEST_HITS[cast.count]) {
    const final = cast.count === TEMPEST_HITS.length - 1;
    const facing = DIRECTIONS[(DIRECTIONS.indexOf(actor.facing) + cast.count) % DIRECTIONS.length];
    fx(enc, cast, final ? 'tempest-finisher' : 'tempest-slash', cast.center, { facing });
    if (final) fx(enc, cast, 'tempest-motes', cast.center, { t: now + TEMPEST_FINISH_MS });
    const damage = cast.damage * (final ? TEMPEST_FINAL_ATK : TEMPEST_NORMAL_ATK) / TEMPEST_TOTAL_ATK;
    for (const foe of enc.actors.filter(a => enemy(actor,a) && dist(a.pos,cast.center) <= TEMPEST_RADIUS + EPS)) {
      const result = hooks.hit(cast, actor, foe, damage);
      if (!result || result.immune || !living(foe)) continue;
      if (result.hpLost > 0) foe.petalWoundUntilMs = now + PETAL_WOUND_MS;
      if (final && result.hpLost > 0) {
        const d = dist(foe.pos, cast.center);
        const outward = d > EPS ? { gx: (foe.pos.gx-cast.center.gx)/d, gy: (foe.pos.gy-cast.center.gy)/d } : cast.aim;
        knock(enc, hooks, foe, outward, 1);
      }
    }
    cast.count++;
    if (final) break;
    if (tempestInterrupted(actor, now)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
  }
  if (now + EPS >= cast.ends + TEMPEST_FINISH_MS) {
    finish(enc, cast, actor, hooks);
    return false;
  }
  return true;
}

function stepDeathCarousel(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const now = enc.timeMs;
  if (tempestInterrupted(actor, now)) {
    finish(enc, cast, actor, hooks, true);
    return false;
  }
  if (!cast.released) {
    if (now + EPS < cast.releaseAt) return true;
    cast.released = true;
    cast.releaseAt = now;
    actor.deathCarouselUntilMs = now + CAROUSEL.durationMs;
    cast.ends = actor.deathCarouselUntilMs + CAROUSEL.recoveryMs;
    fx(enc, cast, 'carousel-overdrive', actor.pos, { follow: actor.id, untilMs: actor.deathCarouselUntilMs });
  }
  while (cast.count <= CAROUSEL.bursts && now + EPS >= cast.releaseAt + cast.count * CAROUSEL.intervalMs) {
    const final = cast.count === CAROUSEL.bursts;
    const center = { ...actor.pos };
    const facing = carouselFacingAt(cast.carouselFacing ?? actor.facing, cast.count * CAROUSEL.intervalMs);
    fx(enc, cast, final ? 'carousel-shockwave' : 'carousel-burst', center,
      final ? {} : { facing, follow: actor.id });
    if (final) fx(enc, cast, 'carousel-casings', center, { t: now + 400 });
    const damage = cast.damage * (final ? CAROUSEL.finaleAtk : CAROUSEL.burstAtk) / CAROUSEL.totalAtk;
    for (const foe of enc.actors.filter(a => enemy(actor,a) && dist(a.pos,center) <= CAROUSEL.radius + EPS)) {
      const result = hooks.hit(cast, actor, foe, damage, !final);
      if (!result || result.hpLost <= 0 || !living(foe)) continue;
      if (!final) foe.carouselAccuracyUntilMs = now + CAROUSEL.accuracyMs;
      else {
        const d = dist(foe.pos, center);
        const outward = d > EPS ? { gx: (foe.pos.gx-center.gx)/d, gy: (foe.pos.gy-center.gy)/d } : cast.aim;
        knock(enc, hooks, foe, outward, CAROUSEL.knockback);
      }
    }
    cast.count++;
    if (tempestInterrupted(actor, now)) {
      finish(enc, cast, actor, hooks, !final);
      return false;
    }
  }
  if (now + EPS < cast.ends) return true;
  finish(enc, cast, actor, hooks);
  return false;
}

function stepLastReaping(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const now = enc.timeMs;
  const elapsed = now - cast.started;
  if (!cast.released) {
    if (tempestInterrupted(actor, now)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (elapsed + EPS < REAPING.castMs) return true;
    cast.released = true;
    fx(enc, cast, 'reaping-avatar', cast.center);
  }
  if (cast.count === 0 && elapsed + EPS >= REAPING.soulStrikeMs) {
    fx(enc, cast, 'reaping-soul-strike', cast.center);
    const initDamage = cast.damage * REAPING.initialAtk / REAPING.baseTotalAtk;
    for (const foe of enc.actors.filter(a => enemy(actor, a) && dist(a.pos, cast.center) <= REAPING.radius + EPS)) {
      const wasAlive = living(foe);
      hooks.hit(cast, actor, foe, initDamage);
      if (wasAlive && !living(foe)) {
        cast.touched.add(foe.id);
        fx(enc, cast, 'reaping-soul-orb', foe.pos, {
          to: { ...actor.pos }, travelMs: 420, t: cast.started + REAPING.shockwaveMs, offsetY: -18,
        });
      } else if (living(foe) && foe.hp / foe.stats.maxHp < REAPING.executeThreshold + EPS) {
        fx(enc, cast, 'reaping-mark', foe.pos, {
          follow: foe.id, untilMs: cast.started + REAPING.shockwaveMs, offsetY: -44,
        });
      }
    }
    cast.count = 1;
  }
  if (cast.count === 1 && elapsed + EPS >= REAPING.executeMs) {
    fx(enc, cast, 'reaping-slash', cast.center);
    const baseExec = cast.damage * REAPING.finalAtk / REAPING.baseTotalAtk;
    for (const foe of enc.actors.filter(a => enemy(actor, a) && dist(a.pos, cast.center) <= REAPING.radius + EPS)) {
      const execute = foe.hp / foe.stats.maxHp < REAPING.executeThreshold + EPS;
      const dmg = execute ? baseExec * REAPING.executeBonusMul : baseExec;
      const wasAlive = living(foe);
      const res = hooks.hit(cast, actor, foe, dmg);
      if (wasAlive && !living(foe)) {
        cast.touched.add(foe.id);
        fx(enc, cast, 'reaping-soul-orb', foe.pos, {
          to: { ...actor.pos }, travelMs: 420, t: cast.started + REAPING.shockwaveMs, offsetY: -18,
        });
      } else if (living(foe) && res && !res.immune) {
        foe.deathsCurseUntilMs = Math.max(foe.deathsCurseUntilMs ?? 0, now + REAPING.curseMs);
      }
    }
    cast.count = 2;
  }
  if (cast.count === 2 && elapsed + EPS >= REAPING.shockwaveMs) {
    fx(enc, cast, 'reaping-shockwave', cast.center);
    hooks.endPose(actor, cast.id);
    if (cast.touched.size > 0 && living(actor)) {
      const healPct = Math.min(REAPING.healCapPct, cast.touched.size * REAPING.healPerKillPct);
      const healAmt = soulHealing(enc, actor, Math.round(actor.stats.maxHp * healPct));
      const before = actor.hp;
      actor.hp = Math.min(actor.stats.maxHp, actor.hp + healAmt);
      if (actor.hp > before) {
        enc.events.push({
          t: now, type: 'heal', healId: enc.nextEffectId++, source: actor.id, target: actor.id,
          skillId: LAST_REAPING, amount: actor.hp - before, hpAfter: actor.hp,
        });
      }
      const refund = Math.min(REAPING.cdRefundCapMs, cast.touched.size * REAPING.cdRefundPerKillMs);
      const st = actor.skillStates?.find(s => s.skillId === LAST_REAPING);
      if (st) st.remainingMs = Math.max(0, st.remainingMs - refund);
    }
    cast.count = 3;
  }
  if (elapsed + EPS < REAPING.totalMs) return true;
  finish(enc, cast, actor, hooks);
  return false;
}

function stepHeavenShatteringFist(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const now = enc.timeMs;
  const elapsed = now - cast.started;
  if (!cast.released) {
    if (elapsed < HEAVEN_FIST.castMs && tempestInterrupted(actor, now)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (!living(actor)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
  }
  while (cast.count < HEAVEN_FIST.waves.length && elapsed + EPS >= HEAVEN_FIST.waves[cast.count].atMs) {
    const wave = HEAVEN_FIST.waves[cast.count];
    if (cast.count === 0) {
      cast.released = true;
      cast.center = { ...actor.pos };
      fx(enc, cast, 'fist-cracks', cast.center, { untilMs: cast.started + HEAVEN_FIST.totalMs });
    }
    fx(enc, cast, wave.effect, cast.center);
    const dmg = cast.damage * wave.atk / HEAVEN_FIST.totalAtk;
    for (const foe of enc.actors.filter(a => enemy(actor, a) && dist(a.pos, cast.center) <= wave.radius + EPS)) {
      const res = hooks.hit(cast, actor, foe, dmg);
      if (!res || res.immune || !living(foe)) continue;
      foe.fracturedArmorUntilMs = Math.max(foe.fracturedArmorUntilMs ?? 0, now + HEAVEN_FIST.defMs);
      if (cast.count === 0) hooks.stun(foe, HEAVEN_FIST.stunMs, HEAVEN_SHATTERING_FIST);
      if (cast.count === 2) foe.heavenFistSlowUntilMs = Math.max(foe.heavenFistSlowUntilMs ?? 0, now + HEAVEN_FIST.slowMs);
    }
    cast.count++;
  }
  if (elapsed + EPS < HEAVEN_FIST.totalMs) return true;
  finish(enc, cast, actor, hooks);
  return false;
}

function applyDeepWound(actor: Combatant, cast: UltimateCast, foe: Combatant, now: number) {
  const dmg = Math.max(1, Math.round(actor.stats.damage * CUTS.bleedAtkPerSec * cast.power));
  foe.ultimateBleed = {
    source: actor.id,
    skillId: THOUSAND_CUTS,
    damage: dmg,
    nextTickMs: foe.ultimateBleed?.skillId === THOUSAND_CUTS ? foe.ultimateBleed.nextTickMs : now + CUTS.bleedTickMs,
    untilMs: now + CUTS.bleedMs,
    ultimateProcs: cast.procs,
  };
  foe.deepWoundUntilMs = Math.max(foe.deepWoundUntilMs ?? 0, now + CUTS.bleedMs);
}

function stepThousandCuts(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const now = enc.timeMs;
  const elapsed = now - cast.started;
  if (!cast.released) {
    if (tempestInterrupted(actor, now)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (elapsed + EPS < CUTS.castMs) return true;
    cast.released = true;
    actor.thousandCutsUntilMs = cast.started + CUTS.returnMs;
    actor.thousandCutsHiddenUntilMs = cast.started + CUTS.finisherMs;
    cast.dashPos = { ...cast.origin };
    fx(enc, cast, 'cuts-vanish', cast.origin);
    if (hooks.stand(actor, cast.center)) actor.pos = { ...cast.center };
  }
  if (!living(actor)) {
    finish(enc, cast, actor, hooks, true);
    return false;
  }
  while (cast.count < CUTS.slashCount && elapsed + EPS >= CUTS.vanishMs + cast.count * CUTS.slashIntervalMs) {
    const foes = enc.actors.filter(a => enemy(actor, a) && dist(a.pos, cast.center) <= CUTS.radius + EPS);
    const primary = foes.length ? foes[cast.count % foes.length] : undefined;
    const from = cast.dashPos ?? cast.origin;
    const focus = primary ? primary.pos : {
      gx: cast.center.gx + Math.cos(cast.count * 2.15) * 2.0,
      gy: cast.center.gy + Math.sin(cast.count * 2.15) * 2.0,
    };
    let dx = focus.gx - from.gx;
    let dy = focus.gy - from.gy;
    let len = Math.hypot(dx, dy);
    // Against a solo target (or close overlap), zigzag across the target from alternating angles.
    let start = from;
    if (len < 0.7) {
      const ang = cast.count * 2.35;
      dx = Math.cos(ang);
      dy = Math.sin(ang);
      len = 1;
      start = { gx: focus.gx - dx * 1.4, gy: focus.gy - dy * 1.4 };
    }
    const ux = dx / len, uy = dy / len;
    let to = { gx: focus.gx + ux * 1.15, gy: focus.gy + uy * 1.15 };
    const offC = dist(to, cast.center);
    if (offC > CUTS.radius - 0.2) {
      const s = (CUTS.radius - 0.2) / offC;
      to = { gx: cast.center.gx + (to.gx - cast.center.gx) * s, gy: cast.center.gy + (to.gy - cast.center.gy) * s };
    }
    const facing = facingFromGridDelta(to.gx - start.gx, to.gy - start.gy, actor.facing);
    fx(enc, cast, 'cuts-dash-line', start, { to, mode: 'aim', offsetY: -18 });
    // Streaking crimson Rogue silhouette + 2 staggered afterimage echoes
    fx(enc, cast, 'cuts-dash-phantom', start, { to, travelMs: 175, facing });
    fx(enc, cast, 'cuts-dash-phantom', start, { to, travelMs: 165, facing, t: now + 35 });
    fx(enc, cast, 'cuts-dash-phantom', start, { to, travelMs: 155, facing, t: now + 70 });
    fx(enc, cast, 'cuts-hit-slash', focus, { t: now + 65, offsetY: -18 });
    cast.dashPos = to;

    const dmg = cast.damage * CUTS.slashAtk / CUTS.totalAtk;
    for (const foe of foes) {
      const res = hooks.hit(cast, actor, foe, dmg);
      if (res && !res.immune && living(foe)) applyDeepWound(actor, cast, foe, now);
    }
    cast.count++;
  }
  if (cast.count === CUTS.slashCount && elapsed + EPS >= CUTS.finisherMs) {
    actor.thousandCutsHiddenUntilMs = undefined;
    fx(enc, cast, 'cuts-finisher', cast.center);
    const dmg = cast.damage * CUTS.finisherAtk / CUTS.totalAtk;
    for (const foe of enc.actors.filter(a => enemy(actor, a) && dist(a.pos, cast.center) <= CUTS.radius + EPS)) {
      const res = hooks.hit(cast, actor, foe, dmg);
      if (res && !res.immune && living(foe)) applyDeepWound(actor, cast, foe, now);
    }
    cast.count++;
  }
  if (cast.count === CUTS.slashCount + 1 && elapsed + EPS >= CUTS.returnMs) {
    actor.thousandCutsUntilMs = undefined;
    actor.thousandCutsHiddenUntilMs = undefined;
    actor.pos = { ...cast.origin };
    fx(enc, cast, 'cuts-vanish', cast.origin);
    hooks.endPose(actor, cast.id);
    cast.count++;
  }
  if (elapsed + EPS < CUTS.totalMs) return true;
  finish(enc, cast, actor, hooks);
  return false;
}

function stepRunawayFortune(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const now = enc.timeMs;
  const elapsed = now - cast.started;
  if (!cast.released) {
    if (elapsed < FORTUNE.castMs && tempestInterrupted(actor, now)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (!living(actor)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (elapsed + EPS < FORTUNE.launchMs) return true;
    cast.released = true;
    hooks.endPose(actor, cast.id);
    // Clip cart travel against room walls so hitting a wall crashes and explodes early.
    let dest = { ...cast.origin };
    const steps = 28;
    for (let i = 1; i <= steps; i++) {
      const d = FORTUNE.range * i / steps;
      const pt = { gx: cast.origin.gx + cast.aim.gx * d, gy: cast.origin.gy + cast.aim.gy * d };
      if (!hooks.stand(actor, pt)) break;
      dest = pt;
    }
    cast.center = dest;
    const travelDist = dist(cast.origin, dest);
    const travelMs = Math.max(120, Math.round(FORTUNE.travelMs * (travelDist / FORTUNE.range)));
    cast.next = now + travelMs;
    cast.ends = cast.next + 900;
    const facing = facingFromGridDelta(cast.aim.gx, cast.aim.gy, actor.facing);
    fx(enc, cast, 'fortune-cart', cast.origin, { facing, to: dest, travelMs });
    fx(enc, cast, 'fortune-dust', cast.origin, { facing, to: dest, travelMs });
  }
  if (cast.count === 0) {
    const launchAt = cast.started + FORTUNE.launchMs;
    const travelMs = Math.max(1, cast.next - launchAt);
    const u = Math.min(1, Math.max(0, (now - launchAt) / travelMs));
    const totalLen = dist(cast.origin, cast.center);
    const curLen = totalLen * u;
    const cartDmg = cast.damage * FORTUNE.cartAtk / FORTUNE.totalAtk;
    for (const foe of enc.actors) {
      if (!enemy(actor, foe) || cast.touched.has(foe.id)) continue;
      const rx = foe.pos.gx - cast.origin.gx, ry = foe.pos.gy - cast.origin.gy;
      const along = rx * cast.aim.gx + ry * cast.aim.gy;
      const perp = Math.abs(rx * -cast.aim.gy + ry * cast.aim.gx);
      if (along >= -0.25 && along <= curLen + 0.45 && perp <= FORTUNE.cartHalfWidth + EPS) {
        cast.touched.add(foe.id);
        const res = hooks.hit(cast, actor, foe, cartDmg);
        if (res && !res.immune && living(foe)) {
          foe.brokenEquipmentUntilMs = Math.max(foe.brokenEquipmentUntilMs ?? 0, now + FORTUNE.defMs);
          knock(enc, hooks, foe, cast.aim, FORTUNE.pushTiles);
        }
      }
    }
    if (now + EPS >= cast.next) {
      fx(enc, cast, 'fortune-explosion', cast.center);
      fx(enc, cast, 'fortune-coins', cast.center, { t: now + 400 });
      const expDmg = cast.damage * FORTUNE.explosionAtk / FORTUNE.totalAtk;
      for (const foe of enc.actors.filter(a => enemy(actor, a) && dist(a.pos, cast.center) <= FORTUNE.explosionRadius + EPS)) {
        const res = hooks.hit(cast, actor, foe, expDmg);
        if (!res || res.immune || !living(foe)) continue;
        foe.brokenEquipmentUntilMs = Math.max(foe.brokenEquipmentUntilMs ?? 0, now + FORTUNE.defMs);
        hooks.stun(foe, FORTUNE.stunMs, RUNAWAY_FORTUNE);
      }
      cast.count = 1;
    }
  }
  if (now + EPS < cast.ends) return true;
  finish(enc, cast, actor, hooks);
  return false;
}

export function stepUltimates(enc: Encounter, hooks: UltimateHooks) {
  if (!enc.ultimates?.length) return;
  enc.ultimates = enc.ultimates.filter((cast) => {
    const actor = enc.actors.find((a) => a.id === cast.source);
    if (actor && cast.skillId === THOUSAND_CUTS) return stepThousandCuts(enc, cast, actor, hooks);
    if (actor && cast.skillId === RUNAWAY_FORTUNE) return stepRunawayFortune(enc, cast, actor, hooks);
    if (actor && cast.skillId === LAST_REAPING) return stepLastReaping(enc, cast, actor, hooks);
    if (actor && cast.skillId === HEAVEN_SHATTERING_FIST) return stepHeavenShatteringFist(enc, cast, actor, hooks);
    if (actor && cast.skillId === DEATH_CAROUSEL) return stepDeathCarousel(enc, cast, actor, hooks);
    if (actor && cast.skillId === PETAL_TEMPEST) return stepPetalTempest(enc, cast, actor, hooks);
    if (actor && cast.skillId === CATASTROPHIC_REACTION) return stepCatastrophicReaction(enc, cast, actor, hooks);
    if (!actor || !living(actor)) {
      const releasedSymphony = cast.skillId === 'bard-grand-symphony' && cast.released;
      if (releasedSymphony && enc.timeMs + EPS < cast.ends) return true;
      finish(enc,cast,actor,hooks,!releasedSymphony);
      return false;
    }
    const id = cast.skillId, c = config(id);
    if (id === 'archer-sharpshoot') return stepSharpshoot(enc, cast, actor, hooks);
    if (id === GOLDEN_VERDICT) {
      if (!cast.released && ((actor.stunUntilMs ?? 0) > enc.timeMs || (actor.freezeUntilMs ?? 0) > enc.timeMs)) {
        finish(enc, cast, actor, hooks, true);
        return false;
      }
      if (!cast.released && enc.timeMs + EPS >= cast.releaseAt) {
        cast.released = true;
        const cells = cast.verdict!.cells;
        const affected = new Set(cells.map(cellKey));
        for (const { gx, gy } of cells) fx(enc, cast, 'verdict-impact', cellCenter(gx, gy));
        for (const foe of enc.actors.filter(a => enemy(actor, a) && affected.has(cellKey(cellOf(a.pos))))) {
          hooks.hit(cast, actor, foe, cast.damage);
        }
      }
      if (enc.timeMs + EPS < cast.ends) return true;
      finish(enc, cast, actor, hooks);
      return false;
    }
    if (!cast.released && enc.timeMs+EPS >= cast.releaseAt) { cast.released = true; release(enc,cast,actor); }
    if (id === 'crusader-devotion' && cast.released) checkLinks(enc,cast,actor);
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
