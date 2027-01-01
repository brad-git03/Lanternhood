import { soulHealing } from './soulburst/combat';
import { bodyRadius } from './bodyRadius';
import { CAROUSEL, DEATH_CAROUSEL, carouselFacingAt } from './deathCarousel';
import { HEAVEN_FIST, HEAVEN_SHATTERING_FIST } from './heavenShatteringFist';
import { LAST_REAPING, REAPING } from './lastReaping';
import { FORTUNE, RUNAWAY_FORTUNE } from './runawayFortune';
import { CUTS, THOUSAND_CUTS } from './thousandCuts';
import { GALE_PRISM, GALE_PRISM_BARRAGE } from './galePrismBarrage';
import { STARPOINT, STARPOINT_CONSTELLATION, starVertices } from './starpointConstellation';
import { AMBUSH_CLONE_OFFSETS, PHANTOM_AMBUSH, PHANTOM_CLONE_AMBUSH } from './phantomCloneAmbush';
import { TWIN_BREATH, TWIN_BREATH_CATACLYSM } from './twinBreathCataclysm';
import { SERAPHIM, SERAPHIM_SANCTUARY } from './seraphimSanctuary';
import { BRIAR_MAELSTROM, BRIAR_THORN_MAELSTROM } from './briarThornMaelstrom';
import { GRAND_CROSS, GRAND_CROSS_CATHEDRAL } from './grandCrossCathedral';
import { CONVERGENCE, RUNIC_CONVERGENCE } from './runicConvergence';
import { ABYSSAL, ABYSSAL_DAMNATION, NECROMANCER_MYTHIC_WEAPONS } from './abyssalDamnation';
import { applyBossPrisonSlow, applyChill, applyDecay } from './lanternhoodCombat';
import { NECROMANCER_REWORK } from './necromancerSkills';
import { GLACIAL, GLACIAL_CATACLYSM, glacialSnowflakeCells, SNOWFLAKE_CRYSTAL_OFFSETS } from './glacialCataclysm';
import { TRINITY, TRINITY_SEVERANCE, relativeSweepAngle, slash1AngleAt, slash2AngleAt, trinityBodyFacing } from './trinitySeverance';
import { WARDEN_REWORK } from './wardenSkills';
import { HEAVENS_WRATH, WIZARD_MYTHIC_WEAPON, WRATH } from './heavensWrath';
import { PETAL_TEMPEST, PETAL_WOUND_MS, TEMPEST_DURATION, TEMPEST_FINAL_ATK, TEMPEST_FINISH_MS, TEMPEST_HITS,
  TEMPEST_NORMAL_ATK, TEMPEST_RADIUS, TEMPEST_TOTAL_ATK } from './petalTempest';
import { DIRECTIONS } from './clips';
import { CATASTROPHIC_REACTION, REACTION_BLASTS, REACTION_BURST_MATK_MUL, REACTION_BURN,
  REACTION_FINALE_MS, REACTION_MDEF, REACTION_RESIDUE_MS } from './catastrophicReaction';
import { SKILL_COMBAT_BY_ID, UNDEAD, fencerExploitWeaknessScaling, skillCastMs } from './combatSkills';
import { castSpeedWithHaste } from './troops';
import { applyOutgoingHeal, radianceShieldAmount, scaleOutgoingHealing, tryRadiance, type Combatant, type Encounter } from './encounter';
import type { Direction } from './clips';
import { facingFromGridDelta, type GridPoint } from './iso';
import { cellCenter, cellKey, cellOf } from './room';
import { SKILL_BY_ID, skillHitCount, skillPowerPct } from './skills';
import { activeExperimentalElixir } from './statusEffects';
import { FENCER_SKILL_CLIPS } from './class/fencer';
import { BARD_SKILL_CLIPS } from './class/bard';
import { clipLengthMs, impactTimeMs } from './clips';

const ULTIMATE_RUNTIME_IDS = [
  THOUSAND_CUTS, CATASTROPHIC_REACTION, HEAVEN_SHATTERING_FIST,
  RUNAWAY_FORTUNE, HEAVENS_WRATH, PHANTOM_CLONE_AMBUSH,
  SERAPHIM_SANCTUARY, PETAL_TEMPEST, GRAND_CROSS_CATHEDRAL,
  TWIN_BREATH_CATACLYSM, LAST_REAPING, DEATH_CAROUSEL,
  TRINITY_SEVERANCE, GALE_PRISM_BARRAGE, STARPOINT_CONSTELLATION,
  'bard-grand-symphony', BRIAR_THORN_MAELSTROM, RUNIC_CONVERGENCE,
  ABYSSAL_DAMNATION, GLACIAL_CATACLYSM,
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
  carouselFacing?: Direction;
  trinityFacing?: Direction;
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
  adaptiveMagic?: boolean;
  empoweredHeavenFist?: boolean;
  procs: UltimateProcs;
  links: Set<string>;
  touched: Set<string>;
  lastTravel: number;
}

export interface UltimateHooks {
  hit(cast: UltimateCast, source: Combatant, target: Combatant, damage: number, projectile?: boolean,
    extra?: { skipExposed?: boolean; exposedBonusDamage?: number }): { immune: boolean; hpLost: number } | undefined;
  stun(actor: Combatant, duration: number, skillId: string): boolean;
  chance(pct: number): boolean;
  stand(actor: Combatant, at: GridPoint): boolean;
  clearShot(from: GridPoint, to: GridPoint): boolean;
  blink(actor: Combatant, target: Combatant): void;
  endPose(actor: Combatant, id: number): void;
  bloodDominion?(source: Combatant, center: GridPoint, tickDamage: number): void;
  eternalSanctuary?(source: Combatant, center: GridPoint): void;
  grandCatalyticReaction?(source: Combatant, touchedIds: string[], baseDamage: number): void;
  celestialArrowfall?(source: Combatant, origin: GridPoint, aim: GridPoint, baseDamage: number): void;
  eternalSymphony?(source: Combatant, center: GridPoint): void;
  titansFinalImpact?(source: Combatant, center: GridPoint, baseDamage: number): void;
  divineBastion?(source: Combatant): void;
  borealCollapse?(source: Combatant, center: GridPoint, baseDamage: number): void;
  sovereignDragonfall?(source: Combatant, origin: GridPoint, aim: GridPoint, baseDamage: number): void;
  primordialForest?(source: Combatant, center: GridPoint, baseDamage: number): void;
  thousandfoldExecution?(source: Combatant, targetId: string, baseDamage: number): void;
  sovereignArtillery?(source: Combatant, center: GridPoint, baseDamage: number): void;
  bullionCataclysm?(source: Combatant, center: GridPoint, baseDamage: number): void;
  covenantOfTheAbyss?(source: Combatant, center: GridPoint, baseDamage: number): void;
  eclipseShurikenStorm?(source: Combatant, center: GridPoint, baseDamage: number): void;
  seraphicSanctuary?(source: Combatant, center: GridPoint): void;
  nightshadeMassacre?(source: Combatant, targetIds: string[], baseDamage: number): void;
  sovereignsJudgment?(source: Combatant, baseDamage: number): void;
  astralConvergence?(source: Combatant, center: GridPoint, baseDamage: number): void;
}

const dist = (a: GridPoint, b: GridPoint) => Math.hypot(a.gx - b.gx, a.gy - b.gy);
const inRadius = (actor: Combatant, center: GridPoint, radius: number) => dist(actor.pos, center) <= radius + bodyRadius(actor) + EPS;
const living = (a: Combatant) => a.hp > 0 && a.state !== 'dead' && a.state !== 'gone' && a.state !== 'leaving';
const config = (id: UltimateId) => SKILL_COMBAT_BY_ID[id];
const status = (id: UltimateId) => config(id).statusEffect;
const enemy = (source: Combatant, target: Combatant) => source.team !== target.team && living(target);
const EPS = 1e-6;
const PULSE_ULTIMATES: ReadonlySet<UltimateId> = new Set([]);
const IMPACT_ULTIMATES: ReadonlySet<UltimateId> = new Set([]);
export const THOUSANDFOLD_LOCK_MS = clipLengthMs(FENCER_SKILL_CLIPS['thousandfold-thrust']);
const SYMPHONY_CLIP = BARD_SKILL_CLIPS['battle-song'];

export function ultimateDurationMs(id: UltimateId, level: number): number {
  if (id === DEATH_CAROUSEL) return CAROUSEL.durationMs;
  if (id === PETAL_TEMPEST) return TEMPEST_DURATION;
  if (id === LAST_REAPING) return REAPING.totalMs;
  if (id === HEAVEN_SHATTERING_FIST) return HEAVEN_FIST.totalMs;
  if (id === THOUSAND_CUTS) return CUTS.totalMs;
  if (id === RUNAWAY_FORTUNE) return FORTUNE.totalMs;
  if (id === GALE_PRISM_BARRAGE) return GALE_PRISM.totalMs;
  if (id === STARPOINT_CONSTELLATION) return STARPOINT.totalMs;
  if (id === PHANTOM_CLONE_AMBUSH) return PHANTOM_AMBUSH.totalMs;
  if (id === TWIN_BREATH_CATACLYSM) return TWIN_BREATH.totalMs;
  if (id === SERAPHIM_SANCTUARY) return SERAPHIM.totalMs;
  if (id === BRIAR_THORN_MAELSTROM) return BRIAR_MAELSTROM.totalMs;
  if (id === GRAND_CROSS_CATHEDRAL) return GRAND_CROSS.totalMs;
  if (id === RUNIC_CONVERGENCE) return CONVERGENCE.totalMs;
  if (id === ABYSSAL_DAMNATION) return ABYSSAL.mythicTotalMs;
  if (id === GLACIAL_CATACLYSM) return GLACIAL.totalMs;
  if (id === TRINITY_SEVERANCE) return TRINITY.totalMs;
  if (id === HEAVENS_WRATH) return WRATH.totalMs;
  const s = status(id);
  return (s.activeMs ?? s.durationMs) + (s.modifiers.durationPerLevelMs ?? 0) * (level - 1);
}

/** Grand Symphony's ally damage bonus (%) at `level`: 20% at Lv 1, +5 points per level. */
export function grandSymphonyDamagePct(level: number): number {
  const s = status('bard-grand-symphony');
  const lvl = Math.min(SKILL_BY_ID['bard-grand-symphony'].maxLevel, Math.max(1, Math.floor(level)));
  return s.value + (s.modifiers.damagePctPerLevel ?? 0) * (lvl - 1);
}

export function devotionLinkCount(_level: number): number {
  return 0;
}

export function renovatioHeal(maxHp: number, matk: number, level: number): number {
  const power = skillPowerPct(level, SERAPHIM_SANCTUARY) / 100;
  return (maxHp * SERAPHIM.totalMaxHpHealPct / 100 + matk * SERAPHIM.totalMatkHealMul) * power / SERAPHIM.pulseCount;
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

export function ultimateTarget(enc: Encounter, actor: Combatant, focus: Combatant, id: UltimateId) {
  if (id === 'bard-grand-symphony') return { target: actor, center: { ...actor.pos } };
  if (id === CATASTROPHIC_REACTION && !enemy(actor, focus)) return;
  if (id === DEATH_CAROUSEL) {
    if (!enc.actors.some(a => enemy(actor,a) && inRadius(a, actor.pos, CAROUSEL.radius))) return;
    return { target: focus, center: { ...actor.pos } };
  }
  if (id === HEAVEN_SHATTERING_FIST) {
    if (!enc.actors.some(a => enemy(actor, a) && inRadius(a, actor.pos, HEAVEN_FIST.waves[2].radius))) return;
    return { target: focus, center: { ...actor.pos } };
  }
  if (id === LAST_REAPING) {
    if (!enemy(actor, focus) || dist(actor.pos, focus.pos) > REAPING.range + EPS) return;
    return { target: focus, center: { ...focus.pos } };
  }
  if (id === THOUSAND_CUTS) {
    if (!enc.actors.some(a => enemy(actor, a) && inRadius(a, actor.pos, CUTS.radius))) return;
    return { target: focus, center: { ...actor.pos } };
  }
  if (id === RUNAWAY_FORTUNE) {
    if (!enemy(actor, focus) || dist(actor.pos, focus.pos) > FORTUNE.range + EPS) return;
    return { target: focus, center: { ...focus.pos } };
  }
  if (id === GALE_PRISM_BARRAGE) {
    if (!enemy(actor, focus) || dist(actor.pos, focus.pos) > GALE_PRISM.range + EPS) return;
    return { target: focus, center: { ...actor.pos } };
  }
  if (id === STARPOINT_CONSTELLATION) {
    if (!enemy(actor, focus) || dist(actor.pos, focus.pos) > STARPOINT.range + EPS) return;
    return { target: focus, center: { ...focus.pos } };
  }
  if (id === PETAL_TEMPEST) {
    if (!enc.actors.some(a => enemy(actor,a) && inRadius(a, actor.pos, TEMPEST_RADIUS))) return;
    return { target: focus, center: { ...actor.pos } };
  }
  if (id === TRINITY_SEVERANCE) {
    if (!enemy(actor, focus) || dist(actor.pos, focus.pos) > TRINITY.finalRange + EPS) return;
    return { target: focus, center: { ...actor.pos } };
  }
  if (id === HEAVENS_WRATH) {
    if (!enemy(actor, focus) || dist(actor.pos, focus.pos) > WRATH.range + EPS) return;
    return { target: focus, center: { ...focus.pos } };
  }
  const c = config(id);
  const range = c.range ?? actor.stats.range;
  let target = focus;
  let center: GridPoint | undefined;
  if (range === 0) {
    center = actor.pos;
    if (id === GRAND_CROSS_CATHEDRAL) {
      if (!inRadius(focus, actor.pos, GRAND_CROSS.radius)) return;
    } else if (dist(actor.pos,focus.pos) > actor.stats.range + EPS) return;
  } else if (dist(actor.pos,target.pos) > range + EPS) return;
  return { target, center: { ...(center ?? target.pos) } };
}

function undead(a: Combatant): boolean { return !!(a.monster && UNDEAD.has(a.monster)) || a.stats.element === 'undead'; }

export function makeUltimate(enc: Encounter, actor: Combatant, target: Combatant, id: UltimateId, center: GridPoint): UltimateCast {
  const c = config(id);
  const level = Math.min(SKILL_BY_ID[id].maxLevel,Math.max(1,enc.skillLevels[id] ?? 1));
  const power = skillPowerPct(level,id)/100;
  const from = { ...actor.pos };
  const angleTarget = id === HEAVENS_WRATH || actor === target ? center : target.pos;
  const length = dist(from,angleTarget);
  const aim = length > EPS ? { gx:(angleTarget.gx-from.gx)/length,gy:(angleTarget.gy-from.gy)/length } : { gx:1,gy:0 };
  const castMs = skillCastMs(id,level,castSpeedWithHaste(actor.stats.castSpeedPct, actor.songBuff?.castSpeedPct ?? 0));
  const release = id === 'bard-grand-symphony' ? impactTimeMs(SYMPHONY_CLIP) : castMs;
  const duration = ultimateDurationMs(id,level);
  const flight = 0;
  const next = castMs + c.multiHit.warningMs;
  const lastImpact = next + (skillHitCount(id, level) - 1) * c.multiHit.intervalMs;
  const end = Math.max(release + flight + duration, lastImpact, release + flight);
  const lock = id === THOUSAND_CUTS ? CUTS.returnMs : id === RUNAWAY_FORTUNE ? FORTUNE.launchMs : id === DEATH_CAROUSEL ? release + CAROUSEL.durationMs + CAROUSEL.recoveryMs
    : id === TWIN_BREATH_CATACLYSM ? TWIN_BREATH.lockMs
    : id === PHANTOM_CLONE_AMBUSH ? PHANTOM_AMBUSH.castMs
    : id === SERAPHIM_SANCTUARY ? SERAPHIM.castMs
    : id === BRIAR_THORN_MAELSTROM ? BRIAR_MAELSTROM.castMs
    : id === GRAND_CROSS_CATHEDRAL ? GRAND_CROSS.castMs
    : id === RUNIC_CONVERGENCE ? CONVERGENCE.castMs
    : id === ABYSSAL_DAMNATION ? ABYSSAL.castMs
    : id === GLACIAL_CATACLYSM ? GLACIAL.castMs
    : id === TRINITY_SEVERANCE ? TRINITY.totalMs
    : id === HEAVENS_WRATH ? WRATH.castMs
    : id === HEAVEN_SHATTERING_FIST ? HEAVEN_FIST.lockMs
    : id === LAST_REAPING ? REAPING.lockMs
    : id === GALE_PRISM_BARRAGE ? GALE_PRISM.lockMs
    : id === STARPOINT_CONSTELLATION ? STARPOINT.returnMs
    : id === PETAL_TEMPEST ? release + TEMPEST_DURATION
    : id === CATASTROPHIC_REACTION ? release + 150
    : id === 'bard-grand-symphony' ? clipLengthMs(SYMPHONY_CLIP)
    : 360;
  const now = enc.timeMs;
  const adaptiveMagic = id === PHANTOM_CLONE_AMBUSH || id === GRAND_CROSS_CATHEDRAL
    ? actor.stats.magicAttack > actor.stats.damage : undefined;
  const baseDamage = id === PHANTOM_CLONE_AMBUSH
    ? Math.max(actor.stats.damage, actor.stats.magicAttack) * PHANTOM_AMBUSH.totalAtk * power
    : id === GRAND_CROSS_CATHEDRAL
      ? Math.max(actor.stats.damage, actor.stats.magicAttack) * GRAND_CROSS.totalAtk * power
      : (c.damage.base + c.damage.atkMul*actor.stats.damage + (c.damage.maxHpPct ?? 0)/100*actor.stats.maxHp + c.damage.matkMul*actor.stats.magicAttack*(1 + (activeExperimentalElixir(actor, now)?.value ?? 0)/100)) * power;
  return {
    id:enc.nextAttackId++,skillId:id,source:actor.id,target:target.id,origin:from,center:{ ...center },aim,
    started:now,released:false,releaseAt:now+release,lockUntil:now+lock,
    ends:now+Math.max(end,lock), next:now + next,count:0,previewed:-1,level,power,
    damage:baseDamage,
    ...(adaptiveMagic !== undefined ? { adaptiveMagic } : {}),
    procs:{hit:false,crit:false,countered:new Set()},links:new Set(),touched:new Set(),lastTravel:0,
  };
}

function fx(enc: Encounter, cast: UltimateCast, effect: string, at: GridPoint, extra: Partial<UltimateFxCue> = {}) {
  const facing = cast.thunderstormFacing ?? cast.renovatioFacing;
  enc.events.push({t:enc.timeMs,type:'ultimate-fx',castId:cast.id,skillId:cast.skillId,source:cast.source,effect,at:{...at},
    ...(facing ? { facing } : {}), ...extra});
}

export function announceUltimate(enc: Encounter, cast: UltimateCast, actor: Combatant, _target: Combatant) {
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
    case TRINITY_SEVERANCE: {
      const locked = facingFromGridDelta(cast.aim.gx, cast.aim.gy, actor.facing);
      cast.trinityFacing = locked;
      actor.facing = trinityBodyFacing(locked, 0);
      actor.trinityDrUntilMs = cast.started + TRINITY.totalMs;
      fx(enc, cast, 'trinity-charge', cast.origin, { facing: locked, follow: actor.id, untilMs: cast.started + TRINITY.slash1StartMs });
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
      actor.lastReapingDrUntilMs = cast.started + REAPING.lockMs;
      fx(enc, cast, 'reaping-sigil', cast.center, { untilMs: cast.started + REAPING.dissolveMs });
      break;
    case HEAVEN_SHATTERING_FIST:
      actor.heavenFistUntilMs = cast.started + HEAVEN_FIST.totalMs;
      fx(enc, cast, 'fist-charge', cast.origin, { follow: actor.id, untilMs: cast.started + HEAVEN_FIST.castMs });
      break;
    case GALE_PRISM_BARRAGE:
      fx(enc, cast, 'gale-charge', cast.origin, { follow: actor.id, untilMs: cast.started + GALE_PRISM.castMs });
      break;
    case STARPOINT_CONSTELLATION:
      fx(enc, cast, 'star-ring', cast.center, { untilMs: cast.started + STARPOINT.totalMs });
      break;
    case SERAPHIM_SANCTUARY:
      fx(enc, cast, 'sanctuary-halo', cast.center, { untilMs: cast.started + SERAPHIM.totalMs });
      break;
    case BRIAR_THORN_MAELSTROM:
      fx(enc, cast, 'maelstrom-vortex', cast.center, { untilMs: cast.started + BRIAR_MAELSTROM.totalMs });
      break;
    case GRAND_CROSS_CATHEDRAL:
      fx(enc, cast, 'grand-cross-field', cast.center, { untilMs: cast.started + GRAND_CROSS.totalMs });
      break;
    case RUNIC_CONVERGENCE:
      fx(enc, cast, 'runic-astrolabe', cast.center, { untilMs: cast.started + CONVERGENCE.totalMs });
      break;
    case ABYSSAL_DAMNATION:
      break;
      break;
    case GLACIAL_CATACLYSM: {
      const cells = glacialSnowflakeCells(cast.center);
      for (const { gx, gy } of cells) {
        fx(enc, cast, 'cataclysm-tile-telegraph', cellCenter(gx, gy), { untilMs: cast.started + GLACIAL.shatterMs });
      }
      break;
    }
    case HEAVENS_WRATH:
      fx(enc, cast, 'wrath-charge', cast.origin, { follow: actor.id, untilMs: cast.started + WRATH.castMs });
      break;
    case PHANTOM_CLONE_AMBUSH:
      fx(enc, cast, 'ambush-ring', cast.center, { untilMs: cast.started + PHANTOM_AMBUSH.totalMs });
      break;
    case TWIN_BREATH_CATACLYSM:
      actor.twinBreathUntilMs = cast.started + TWIN_BREATH.lockMs;
      fx(enc, cast, 'cataclysm-charge', cast.origin, { follow: actor.id, untilMs: cast.started + TWIN_BREATH.castMs });
      break;
  }
}

function release(enc: Encounter, cast: UltimateCast, actor: Combatant) {
  const untilMs = PULSE_ULTIMATES.has(cast.skillId) ? cast.ends : cast.releaseAt + ultimateDurationMs(cast.skillId,cast.level);
  switch (cast.skillId) {
    case 'bard-grand-symphony': {
      const { tickMs, modifiers } = status(cast.skillId);
      const value = grandSymphonyDamagePct(cast.level);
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
  }
}

function knock(enc: Encounter, hooks: UltimateHooks, target: Combatant, direction: GridPoint, tiles: number) {
  if (target.boss || target.trainingDummy || !living(target) || (target.deathCarouselUntilMs ?? 0) > enc.timeMs || (target.heavenFistUntilMs ?? 0) > enc.timeMs || (target.twinBreathUntilMs ?? 0) > enc.timeMs) return;
  const start = target.pos;
  for (let i=1;i<=6;i++) {
    const at = {gx:start.gx+direction.gx*tiles*i/6,gy:start.gy+direction.gy*tiles*i/6};
    if (!hooks.stand(target,at)) break;
    target.pos = at;
  }
}

function hitTick(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const id = cast.skillId;
  const center = cast.center;
  for (const foe of enc.actors) {
    if (!enemy(actor,foe) || !inside(id,foe.pos,center)) continue;
    hooks.hit(cast,actor,foe,cast.damage);
    if (!living(actor)) break;
  }
}

function preImpactFx(_enc: Encounter, _cast: UltimateCast) {
  // Handled by per-ultimate steppers
}

export function devotionRedirect(_enc: Encounter, _target: Combatant, _damage: number): { source: Combatant; redirected: number } | undefined {
  return undefined;
}

function finish(enc: Encounter, cast: UltimateCast, actor: Combatant | undefined, hooks: UltimateHooks, cancelled = false) {
  if (actor) {
    hooks.endPose(actor,cast.id);
    switch (cast.skillId) {
      case DEATH_CAROUSEL: actor.deathCarouselUntilMs = undefined; break;
      case THOUSAND_CUTS:
        actor.thousandCutsUntilMs = undefined;
        actor.thousandCutsHiddenUntilMs = undefined;
        break;
      case HEAVEN_SHATTERING_FIST: actor.heavenFistUntilMs = undefined; break;
      case LAST_REAPING: actor.lastReapingDrUntilMs = undefined; break;
      case TWIN_BREATH_CATACLYSM: actor.twinBreathUntilMs = undefined; break;
      case PETAL_TEMPEST: actor.petalTempestUntilMs = undefined; break;
      case STARPOINT_CONSTELLATION:
        actor.starpointUntilMs = undefined;
        actor.starpointHiddenUntilMs = undefined;
        break;
      case TRINITY_SEVERANCE:
        actor.trinityDrUntilMs = undefined;
        if (cast.trinityFacing) actor.facing = cast.trinityFacing;
        break;
    }
  }
  enc.events.push({t:enc.timeMs,type:'ultimate-end',castId:cast.id,skillId:cast.skillId,cancelled});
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
    const target = cast.target === actor.id ? { pos: cast.center }
      : enc.actors.find(a => a.id === cast.target && enemy(actor, a));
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
    for (const foe of enc.actors.filter(a => enemy(actor, a) && inRadius(a, cast.center, blast.radius))) {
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
    if (blast === REACTION_BLASTS[2]) {
      fx(enc, cast, 'reaction-residue', cast.center, { t: now + REACTION_FINALE_MS });
      if (actor.equippedWeaponId === 'elixir-of-the-last-lantern') {
        hooks.grandCatalyticReaction?.(actor, [...cast.touched], cast.damage);
      }
    }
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
      || !inRadius(actor, cast.center, TEMPEST_RADIUS)) continue;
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
    for (const foe of enc.actors.filter(a => enemy(actor,a) && inRadius(a, cast.center, TEMPEST_RADIUS))) {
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
    if (final) {
      fx(enc, cast, 'carousel-casings', center, { t: now + 400 });
      hooks.sovereignArtillery?.(actor, center, cast.damage);
    }
    const damage = cast.damage * (final ? CAROUSEL.finaleAtk : CAROUSEL.burstAtk) / CAROUSEL.totalAtk;
    for (const foe of enc.actors.filter(a => enemy(actor,a) && inRadius(a, center, CAROUSEL.radius))) {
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
    const initAtk = cast.damage * REAPING.initialAtkMul / REAPING.baseTotalAtkMul;
    const initHpBonus = Math.min(actor.stats.maxHp * REAPING.initialMaxHpFrac, actor.stats.damage * REAPING.initialAtkCapMul);
    const initDamage = Math.max(1, Math.round(initAtk + initHpBonus));
    for (const foe of enc.actors.filter(a => enemy(actor, a) && inRadius(a, cast.center, REAPING.radius))) {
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
    const finalHpBonus = Math.min(actor.stats.maxHp * REAPING.finalMaxHpFrac, actor.stats.damage * REAPING.finalAtkCapMul);
    for (const foe of enc.actors.filter(a => enemy(actor, a) && inRadius(a, cast.center, REAPING.radius))) {
      const execute = foe.hp / foe.stats.maxHp < REAPING.executeThreshold + EPS;
      const finalAtk = cast.damage * (execute ? REAPING.executeAtkMul : REAPING.finalAtkMul) / REAPING.baseTotalAtkMul;
      const dmg = Math.max(1, Math.round(finalAtk + finalHpBonus));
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
    if (actor.equippedWeaponId === 'crimson-eclipse-greatscythe') {
      hooks.bloodDominion?.(actor, cast.center, Math.max(1, Math.round(cast.damage * 0.1)));
    }
    cast.count = 2;
  }
  if (cast.count === 2 && elapsed + EPS >= REAPING.shockwaveMs) {
    fx(enc, cast, 'reaping-shockwave', cast.center);
    actor.lastReapingDrUntilMs = undefined;
    hooks.endPose(actor, cast.id);
    if (cast.touched.size > 0 && living(actor)) {
      const healPct = Math.min(REAPING.healCapPct, cast.touched.size * REAPING.healPerKillPct);
      const healAmt = soulHealing(enc, actor, scaleOutgoingHealing(actor, Math.round(actor.stats.maxHp * healPct)));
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
    const baseDmg = cast.damage * wave.atk / HEAVEN_FIST.totalAtk;
    const bonusDmg = cast.empoweredHeavenFist && cast.count === 2
      ? actor.stats.damage * HEAVEN_FIST.empoweredFinalBonusAtk
      : 0;
    const dmg = Math.round(baseDmg + bonusDmg);
    for (const foe of enc.actors.filter(a => enemy(actor, a) && inRadius(a, cast.center, wave.radius))) {
      const res = hooks.hit(cast, actor, foe, dmg);
      if (!res || res.immune || !living(foe)) continue;
      foe.fracturedArmorUntilMs = Math.max(foe.fracturedArmorUntilMs ?? 0, now + HEAVEN_FIST.defMs);
      if (cast.count === 0) hooks.stun(foe, HEAVEN_FIST.stunMs, HEAVEN_SHATTERING_FIST);
      if (cast.count === 2) foe.heavenFistSlowUntilMs = Math.max(foe.heavenFistSlowUntilMs ?? 0, now + HEAVEN_FIST.slowMs);
    }
    if (cast.count === 2 && actor.equippedWeaponId === 'titan-iron-knuckledusters') {
      hooks.titansFinalImpact?.(actor, cast.center, cast.damage);
    }
    cast.count++;
  }
  if (elapsed + EPS < HEAVEN_FIST.totalMs) return true;
  finish(enc, cast, actor, hooks);
  return false;
}

function applyDeepWound(actor: Combatant, cast: UltimateCast, foe: Combatant, now: number) {
  if (cast.links.has(foe.id)) return;
  cast.links.add(foe.id);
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
    const foes = enc.actors.filter(a => enemy(actor, a) && inRadius(a, cast.center, CUTS.radius));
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
    for (const foe of enc.actors.filter(a => enemy(actor, a) && inRadius(a, cast.center, CUTS.radius))) {
      cast.touched.add(foe.id);
      const res = hooks.hit(cast, actor, foe, dmg);
      if (res && !res.immune && living(foe)) applyDeepWound(actor, cast, foe, now);
    }
    hooks.nightshadeMassacre?.(actor, [...cast.touched], cast.damage);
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
      for (const foe of enc.actors.filter(a => enemy(actor, a) && inRadius(a, cast.center, FORTUNE.explosionRadius))) {
        const res = hooks.hit(cast, actor, foe, expDmg);
        if (!res || res.immune || !living(foe)) continue;
        foe.brokenEquipmentUntilMs = Math.max(foe.brokenEquipmentUntilMs ?? 0, now + FORTUNE.defMs);
        hooks.stun(foe, FORTUNE.stunMs, RUNAWAY_FORTUNE);
      }
      hooks.bullionCataclysm?.(actor, cast.center, cast.damage);
      cast.count = 1;
    }
  }
  if (now + EPS < cast.ends) return true;
  finish(enc, cast, actor, hooks);
  return false;
}

function stepGalePrismBarrage(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const now = enc.timeMs;
  const elapsed = now - cast.started;
  if (!cast.released) {
    if (tempestInterrupted(actor, now)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (elapsed + EPS < GALE_PRISM.castMs) return true;
  }
  if (!living(actor)) {
    finish(enc, cast, actor, hooks, !cast.released);
    return false;
  }
  const facing = facingFromGridDelta(cast.aim.gx, cast.aim.gy, actor.facing);
  while (cast.count < GALE_PRISM.waveTimes.length && elapsed + EPS >= GALE_PRISM.waveTimes[cast.count]) {
    if (cast.count === 0) {
      cast.released = true;
      fx(enc, cast, 'gale-cone', cast.origin, { facing });
    }
    fx(enc, cast, 'gale-wave', cast.origin, { facing });
    const baseDmg = cast.damage * GALE_PRISM.waveAtk / GALE_PRISM.totalAtk;
    const isFinal = cast.count === GALE_PRISM.waveTimes.length - 1;
    for (const foe of enc.actors) {
      if (!enemy(actor, foe)) continue;
      const rx = foe.pos.gx - cast.origin.gx, ry = foe.pos.gy - cast.origin.gy;
      const along = rx * cast.aim.gx + ry * cast.aim.gy;
      const perp = Math.abs(rx * -cast.aim.gy + ry * cast.aim.gx);
      if (along < -0.25 || along > GALE_PRISM.length + EPS) continue;
      const hw = GALE_PRISM.nearHalfWidth + (GALE_PRISM.farHalfWidth - GALE_PRISM.nearHalfWidth) * Math.max(0, along) / GALE_PRISM.length;
      if (perp > hw + EPS) continue;
      const d = dist(cast.origin, foe.pos);
      const dmg = d > GALE_PRISM.longRangeDist + EPS ? baseDmg * GALE_PRISM.longRangeBonusMul : baseDmg;
      const res = hooks.hit(cast, actor, foe, dmg, true);
      if (res && !res.immune) {
        fx(enc, cast, 'gale-burst', foe.pos, { offsetY: -18 });
        if (isFinal && living(foe)) knock(enc, hooks, foe, cast.aim, GALE_PRISM.knockbackTiles);
      }
    }
    if (isFinal && actor.equippedWeaponId === 'eagle-eye-composite-greatbow') {
      hooks.celestialArrowfall?.(actor, cast.origin, cast.aim, cast.damage);
    }
    cast.count++;
  }
  if (elapsed + EPS >= GALE_PRISM.lockMs) hooks.endPose(actor, cast.id);
  if (elapsed + EPS < GALE_PRISM.totalMs) return true;
  finish(enc, cast, actor, hooks);
  return false;
}

function stepStarpointConstellation(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const now = enc.timeMs;
  const elapsed = now - cast.started;
  if (!cast.released) {
    if (tempestInterrupted(actor, now)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (elapsed + EPS < STARPOINT.castMs) return true;
    cast.released = true;
    actor.starpointUntilMs = cast.started + STARPOINT.returnMs;
    actor.starpointHiddenUntilMs = cast.started + STARPOINT.detonationMs;
    if (hooks.stand(actor, cast.center)) actor.pos = { ...cast.center };
  }
  if (!living(actor)) {
    finish(enc, cast, actor, hooks, true);
    return false;
  }
  const verts = starVertices(cast.center);
  while (cast.count < STARPOINT.lungeCount && elapsed + EPS >= STARPOINT.lungeStartMs + cast.count * STARPOINT.lungeIntervalMs) {
    const from = verts[cast.count];
    const to = verts[(cast.count + 1) % STARPOINT.lungeCount];
    const facing = facingFromGridDelta(to.gx - from.gx, to.gy - from.gy, actor.facing);
    fx(enc, cast, 'star-line', from, { to, mode: 'aim', offsetY: -16, untilMs: cast.started + STARPOINT.detonationMs + 250 });
    fx(enc, cast, 'star-phantom', from, { to, travelMs: 190, facing });
    fx(enc, cast, 'star-phantom', from, { to, travelMs: 170, facing, t: now + 45 });
    const dmg = cast.damage * STARPOINT.lungeAtk / STARPOINT.totalAtk;
    const exp = fencerExploitWeaknessScaling(Math.max(1, actor.fencerSkillLevels?.exploit ?? 1));
    for (const foe of enc.actors.filter(a => enemy(actor, a) && inRadius(a, cast.center, STARPOINT.radius))) {
      const res = hooks.hit(cast, actor, foe, dmg, false, { skipExposed: true });
      if (res && !res.immune && living(foe)) {
        foe.exposed = { sourceId: actor.id, untilMs: Math.max(foe.exposed?.untilMs ?? 0, now + STARPOINT.exposedMs), ...exp };
      }
    }
    cast.count++;
  }
  if (cast.count === STARPOINT.lungeCount && elapsed + EPS >= STARPOINT.detonationMs) {
    actor.starpointHiddenUntilMs = undefined;
    fx(enc, cast, 'star-detonation', cast.center);
    const baseDet = cast.damage * STARPOINT.detonationAtk / STARPOINT.totalAtk;
    const exp = fencerExploitWeaknessScaling(Math.max(1, actor.fencerSkillLevels?.exploit ?? 1));
    for (const foe of enc.actors.filter(a => enemy(actor, a) && inRadius(a, cast.center, STARPOINT.radius))) {
      const alreadyExposed = !!(foe.exposed && foe.exposed.sourceId === actor.id && foe.exposed.untilMs > now);
      const exposedBonusDamage = alreadyExposed
        ? Math.round(Math.min(foe.stats.maxHp * STARPOINT.exposedMaxHpPct, actor.stats.damage * STARPOINT.exposedAtkCapMul))
        : 0;
      const res = hooks.hit(cast, actor, foe, baseDet, false, { skipExposed: true, exposedBonusDamage });
      if (res && !res.immune && living(foe)) {
        foe.exposed = { sourceId: actor.id, untilMs: Math.max(foe.exposed?.untilMs ?? 0, now + STARPOINT.exposedMs), ...exp };
      }
    }
    if (actor.equippedWeaponId === 'thousandfold-starpoint') {
      hooks.thousandfoldExecution?.(actor, cast.target, cast.damage);
    }
    cast.count++;
  }
  if (cast.count === STARPOINT.lungeCount + 1 && elapsed + EPS >= STARPOINT.returnMs) {
    actor.starpointUntilMs = undefined;
    actor.starpointHiddenUntilMs = undefined;
    actor.pos = { ...cast.origin };
    hooks.endPose(actor, cast.id);
    cast.count++;
  }
  if (elapsed + EPS < STARPOINT.totalMs) return true;
  finish(enc, cast, actor, hooks);
  return false;
}

function stepPhantomCloneAmbush(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const now = enc.timeMs;
  const elapsed = now - cast.started;
  if (!cast.released) {
    if (tempestInterrupted(actor, now)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (elapsed + EPS < PHANTOM_AMBUSH.castMs) return true;
    cast.released = true;
    hooks.endPose(actor, cast.id);
    // Summon 4 Shadow Clones around the 4-tile ambush ring (persist until Shadow Seal Burst)
    const cloneUntil = cast.started + PHANTOM_AMBUSH.burstMs;
    for (const off of AMBUSH_CLONE_OFFSETS) {
      fx(enc, cast, 'ambush-clone', { gx: cast.center.gx + off.gx, gy: cast.center.gy + off.gy }, {
        facing: off.facing,
        untilMs: cloneUntil,
      });
    }
  }
  // 6 converging shuriken waves (6 x 90% ATK)
  while (cast.count < PHANTOM_AMBUSH.waveCount && elapsed + EPS >= PHANTOM_AMBUSH.waveStartMs + cast.count * PHANTOM_AMBUSH.waveIntervalMs) {
    fx(enc, cast, 'ambush-shuriken-wave', cast.center);
    const waveDmg = cast.damage * PHANTOM_AMBUSH.waveAtk / PHANTOM_AMBUSH.totalAtk;
    for (const foe of enc.actors.filter(a => enemy(actor, a) && inRadius(a, cast.center, PHANTOM_AMBUSH.radius))) {
      const res = hooks.hit(cast, actor, foe, waveDmg, true);
      if (res && !res.immune && living(foe)) {
        fx(enc, cast, 'ambush-hit', foe.pos, { offsetY: -16 });
        foe.phantomAmbushAccuracyUntilMs = Math.max(foe.phantomAmbushAccuracyUntilMs ?? 0, now + PHANTOM_AMBUSH.accuracyMs);
        foe.phantomAmbushSlowUntilMs = Math.max(foe.phantomAmbushSlowUntilMs ?? 0, now + PHANTOM_AMBUSH.slowMs);
      }
    }
    cast.count++;
  }
  // Shadow Seal Burst detonation (260% ATK)
  if (cast.count === PHANTOM_AMBUSH.waveCount && elapsed + EPS >= PHANTOM_AMBUSH.burstMs) {
    fx(enc, cast, 'ambush-seal-burst', cast.center);
    const burstDmg = cast.damage * PHANTOM_AMBUSH.burstAtk / PHANTOM_AMBUSH.totalAtk;
    for (const foe of enc.actors.filter(a => enemy(actor, a) && inRadius(a, cast.center, PHANTOM_AMBUSH.radius))) {
      const res = hooks.hit(cast, actor, foe, burstDmg);
      if (res && !res.immune && living(foe)) {
        foe.phantomAmbushAccuracyUntilMs = Math.max(foe.phantomAmbushAccuracyUntilMs ?? 0, now + PHANTOM_AMBUSH.accuracyMs);
        foe.phantomAmbushSlowUntilMs = Math.max(foe.phantomAmbushSlowUntilMs ?? 0, now + PHANTOM_AMBUSH.slowMs);
      }
    }
    hooks.eclipseShurikenStorm?.(actor, cast.center, cast.damage);
    cast.count++;
  }
  if (elapsed + EPS < PHANTOM_AMBUSH.totalMs) return true;
  finish(enc, cast, actor, hooks);
  return false;
}

function stepTwinBreathCataclysm(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const now = enc.timeMs;
  const elapsed = now - cast.started;
  if (!cast.released) {
    if (tempestInterrupted(actor, now)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (elapsed + EPS < TWIN_BREATH.castMs) return true;
  }
  if (!living(actor)) {
    finish(enc, cast, actor, hooks, !cast.released);
    return false;
  }
  const facing = facingFromGridDelta(cast.aim.gx, cast.aim.gy, actor.facing);
  // 5 searing fire-and-gale breath pulses down the 8x3 lane (5 x 160% ATK = 800% ATK)
  while (cast.count < TWIN_BREATH.pulseCount && elapsed + EPS >= TWIN_BREATH.pulseStartMs + cast.count * TWIN_BREATH.pulseIntervalMs) {
    if (cast.count === 0) {
      cast.released = true;
      fx(enc, cast, 'cataclysm-lane', cast.origin, { facing });
      // Towering spectral Crimson Wyvern behind Dragoon
      const wyvPos = { gx: cast.origin.gx - cast.aim.gx * 0.65, gy: cast.origin.gy - cast.aim.gy * 0.65 };
      fx(enc, cast, 'cataclysm-wyvern', wyvPos, { facing, untilMs: cast.started + TWIN_BREATH.totalMs - 150 });
    }
    fx(enc, cast, 'cataclysm-breath', cast.origin, { facing });
    const basePulseDmg = cast.damage * TWIN_BREATH.pulseAtk / TWIN_BREATH.totalAtk;
    const isFinalPulse = cast.count === TWIN_BREATH.pulseCount - 1;
    const finalHpBonus = isFinalPulse
      ? Math.round(Math.min(actor.stats.maxHp * TWIN_BREATH.finalMaxHpPct, actor.stats.damage * TWIN_BREATH.finalAtkCapMul))
      : 0;
    const pulseDmg = Math.round(basePulseDmg) + finalHpBonus;
    for (const foe of enc.actors) {
      if (!enemy(actor, foe)) continue;
      const rx = foe.pos.gx - cast.origin.gx, ry = foe.pos.gy - cast.origin.gy;
      const along = rx * cast.aim.gx + ry * cast.aim.gy;
      const perp = Math.abs(rx * -cast.aim.gy + ry * cast.aim.gx);
      if (along < -0.25 || along > TWIN_BREATH.length + EPS || perp > TWIN_BREATH.halfWidth + EPS) continue;
      const res = hooks.hit(cast, actor, foe, pulseDmg);
      if (res && !res.immune) {
        fx(enc, cast, 'cataclysm-hit', foe.pos, { offsetY: -18 });
        if (living(foe)) {
          foe.scorchedArmorUntilMs = Math.max(foe.scorchedArmorUntilMs ?? 0, now + TWIN_BREATH.scorchedMs);
          if (!foe.boss) knock(enc, hooks, foe, cast.aim, TWIN_BREATH.pushbackPerPulse);
        }
      }
    }
    if (isFinalPulse && actor.equippedWeaponId === 'skyrend-sovereign-halberd') {
      hooks.sovereignDragonfall?.(actor, cast.origin, cast.aim, cast.damage);
    }
    cast.count++;
  }
  if (elapsed + EPS >= TWIN_BREATH.lockMs) {
    actor.twinBreathUntilMs = undefined;
    hooks.endPose(actor, cast.id);
  }
  if (elapsed + EPS < TWIN_BREATH.totalMs) return true;
  finish(enc, cast, actor, hooks);
  return false;
}

function cleanseOneDebuff(ally: Combatant, now: number): boolean {
  if ((ally.stunUntilMs ?? 0) > now) { ally.stunUntilMs = undefined; return true; }
  if ((ally.freezeUntilMs ?? 0) > now) { ally.freezeUntilMs = undefined; return true; }
  if ((ally.rootUntilMs ?? 0) > now) { ally.rootUntilMs = undefined; return true; }
  if ((ally.deathsCurseUntilMs ?? 0) > now) { ally.deathsCurseUntilMs = undefined; return true; }
  if ((ally.deepWoundUntilMs ?? 0) > now) { ally.deepWoundUntilMs = undefined; return true; }
  if ((ally.fracturedArmorUntilMs ?? 0) > now) { ally.fracturedArmorUntilMs = undefined; return true; }
  if ((ally.brokenEquipmentUntilMs ?? 0) > now) { ally.brokenEquipmentUntilMs = undefined; return true; }
  if ((ally.scorchedArmorUntilMs ?? 0) > now) { ally.scorchedArmorUntilMs = undefined; return true; }
  if ((ally.heavenFistSlowUntilMs ?? 0) > now) { ally.heavenFistSlowUntilMs = undefined; return true; }
  if ((ally.phantomAmbushAccuracyUntilMs ?? 0) > now) { ally.phantomAmbushAccuracyUntilMs = undefined; return true; }
  if ((ally.phantomAmbushSlowUntilMs ?? 0) > now) { ally.phantomAmbushSlowUntilMs = undefined; return true; }
  if ((ally.briarSlowAspdUntilMs ?? 0) > now) { ally.briarSlowAspdUntilMs = undefined; return true; }
  if ((ally.petalWoundUntilMs ?? 0) > now) { ally.petalWoundUntilMs = undefined; return true; }
  if (ally.exposed && ally.exposed.untilMs > now) { ally.exposed = undefined; return true; }
  return false;
}

function stepSeraphimSanctuary(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const now = enc.timeMs;
  const elapsed = now - cast.started;
  if (!cast.released) {
    if (tempestInterrupted(actor, now)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (elapsed + EPS < SERAPHIM.castMs) return true;
    cast.released = true;
    hooks.endPose(actor, cast.id);
    fx(enc, cast, 'sanctuary-wings', cast.center, { untilMs: cast.started + SERAPHIM.totalMs });
  }
  // 5 radiant sanctuary pulses (800, 1600, 2400, 3200, 4000 ms)
  while (cast.count < SERAPHIM.pulseCount && elapsed + EPS >= SERAPHIM.pulseStartMs + cast.count * SERAPHIM.pulseIntervalMs) {
    fx(enc, cast, 'sanctuary-pulse', cast.center);
    // Heal, cleanse 1 debuff, and grant 15% DR to allies inside
    for (const ally of enc.actors) {
      if (ally.team !== actor.team || !living(ally) || !inRadius(ally, cast.center, SERAPHIM.radius)) continue;
      if (cast.count === 0) cleanseOneDebuff(ally, now);
      ally.seraphimDrUntilMs = Math.max(ally.seraphimDrUntilMs ?? 0, now + SERAPHIM.allyDrWindowMs);
      const rawHeal = Math.round(renovatioHeal(ally.stats.maxHp, actor.stats.magicAttack, cast.level));
      const healed = applyOutgoingHeal(enc, actor, ally, rawHeal);
      if (healed > 0) {
        enc.events.push({
          t: now, type: 'heal', healId: enc.nextEffectId++, source: actor.id,
          target: ally.id, skillId: SERAPHIM_SANCTUARY, amount: healed, hpAfter: ally.hp,
        });
        // Devotion: at most once per Seraphim Sanctuary cast (respecting 2s ICD, no overhealing).
        if (actor.caster === 'priest' && now >= (actor.devotionReadyAtMs ?? 0)) {
          const devLevel = (actor.priestDevotionLevel ?? 0) > 0
            ? actor.priestDevotionLevel!
            : (actor.skillPower['priest-devotion'] ? 1 : 0);
          if (devLevel > 0) {
            const seen = (actor.devotionTriggeredCasts ??= new Set());
            if (!seen.has(cast.id)) {
              seen.add(cast.id);
              actor.devotionReadyAtMs = now + 2000;
              const mpGain = 2 + Math.floor((devLevel - 1) / 2);
              actor.mp = Math.min(actor.stats.maxMp ?? 60, actor.mp + mpGain);
            }
          }
        }
      }
      fx(enc, cast, 'sanctuary-heal', ally.pos, { target: ally.id });
    }
    // Smite enemies inside for 140% MATK Holy (Holy element table applies the single 1.5x Undead/Shadow advantage; no double application).
    const basePulseDmg = cast.damage * SERAPHIM.pulseMatkMul / SERAPHIM.totalMatkMul;
    for (const foe of enc.actors.filter(a => enemy(actor, a) && inRadius(a, cast.center, SERAPHIM.radius))) {
      const res = hooks.hit(cast, actor, foe, basePulseDmg);
      if (res && !res.immune) {
        fx(enc, cast, 'sanctuary-smite', foe.pos);
      }
    }
    cast.count++;
  }
  if (elapsed + EPS < SERAPHIM.totalMs) return true;
  hooks.seraphicSanctuary?.(actor, actor.pos);
  finish(enc, cast, actor, hooks);
  return false;
}

function applyVenomousThorns(actor: Combatant, cast: UltimateCast, foe: Combatant, now: number) {
  const dmg = Math.max(1, Math.round(actor.stats.magicAttack * BRIAR_MAELSTROM.dotMatkPerSec * cast.power));
  foe.ultimateBleed = {
    source: actor.id,
    skillId: BRIAR_THORN_MAELSTROM,
    damage: dmg,
    nextTickMs: foe.ultimateBleed?.skillId === BRIAR_THORN_MAELSTROM ? foe.ultimateBleed.nextTickMs : now + BRIAR_MAELSTROM.dotTickMs,
    untilMs: now + BRIAR_MAELSTROM.dotDurationMs,
    ultimateProcs: cast.procs,
  };
  foe.briarSlowAspdUntilMs = Math.max(foe.briarSlowAspdUntilMs ?? 0, now + BRIAR_MAELSTROM.aspdSlowMs);
}

function stepBriarThornMaelstrom(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const now = enc.timeMs;
  const elapsed = now - cast.started;
  if (!cast.released) {
    if (tempestInterrupted(actor, now)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (elapsed + EPS < BRIAR_MAELSTROM.castMs) return true;
    cast.released = true;
    hooks.endPose(actor, cast.id);
  }
  // 6 swirling briar-thorn pulses (6 x 100% MATK Earth)
  while (cast.count < BRIAR_MAELSTROM.pulseCount && elapsed + EPS >= BRIAR_MAELSTROM.pulseStartMs + cast.count * BRIAR_MAELSTROM.pulseIntervalMs) {
    fx(enc, cast, 'maelstrom-thorns', cast.center);
    const pulseDmg = cast.damage * BRIAR_MAELSTROM.pulseMatkMul / BRIAR_MAELSTROM.totalMatkMul;
    for (const foe of enc.actors.filter(a => enemy(actor, a) && inRadius(a, cast.center, BRIAR_MAELSTROM.radius))) {
      const res = hooks.hit(cast, actor, foe, pulseDmg);
      if (res && !res.immune) {
        fx(enc, cast, 'maelstrom-hit', foe.pos, { offsetY: -16 });
        if (living(foe)) applyVenomousThorns(actor, cast, foe, now);
      }
    }
    cast.count++;
  }
  // Final Briar Shatter explosion (200% MATK Earth)
  if (cast.count === BRIAR_MAELSTROM.pulseCount && elapsed + EPS >= BRIAR_MAELSTROM.shatterMs) {
    fx(enc, cast, 'maelstrom-shatter', cast.center);
    const shatterDmg = cast.damage * BRIAR_MAELSTROM.shatterMatkMul / BRIAR_MAELSTROM.totalMatkMul;
    for (const foe of enc.actors.filter(a => enemy(actor, a) && inRadius(a, cast.center, BRIAR_MAELSTROM.radius))) {
      const res = hooks.hit(cast, actor, foe, shatterDmg);
      if (res && !res.immune && living(foe)) {
        applyVenomousThorns(actor, cast, foe, now);
      }
    }
    if (actor.equippedWeaponId === 'everbloom-root-of-creation') {
      hooks.primordialForest?.(actor, cast.center, cast.damage);
    }
    cast.count++;
  }
  if (elapsed + EPS < BRIAR_MAELSTROM.totalMs) return true;
  finish(enc, cast, actor, hooks);
  return false;
}

function inGrandCross(center: GridPoint, target: Combatant): boolean {
  const dx = Math.abs(target.pos.gx - center.gx);
  const dy = Math.abs(target.pos.gy - center.gy);
  const r = bodyRadius(target);
  return (dx <= GRAND_CROSS.radius + r + EPS && dy <= GRAND_CROSS.armHalfWidth + r + EPS)
    || (dy <= GRAND_CROSS.radius + r + EPS && dx <= GRAND_CROSS.armHalfWidth + r + EPS);
}

function stepGrandCrossCathedral(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const now = enc.timeMs;
  const elapsed = now - cast.started;
  if (!cast.released) {
    if (tempestInterrupted(actor, now)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (elapsed + EPS < GRAND_CROSS.castMs) return true;
    cast.released = true;
    hooks.endPose(actor, cast.id);
    // Grant Crusader 25% Max HP Radiant Shield + 30% DR, and nearby allies 8% caster Max HP shield (cap 15% ally Max HP) + 10% DR for 5 s (once per cast)
    const shieldAmt = Math.max(1, Math.round(actor.stats.maxHp * GRAND_CROSS.shieldMaxHpPct / 100));
    const untilMs = now + GRAND_CROSS.buffMs;
    if (!actor.shield || actor.shield.untilMs <= now || shieldAmt > actor.shield.amount || (shieldAmt === actor.shield.amount && untilMs > actor.shield.untilMs)) {
      actor.shield = { amount: shieldAmt, untilMs, skillId: GRAND_CROSS_CATHEDRAL };
      enc.events.push({ t: now, type: 'shield', source: actor.id, target: actor.id, skillId: GRAND_CROSS_CATHEDRAL, amount: shieldAmt, untilMs });
    }
    actor.grandCrossDrUntilMs = Math.max(actor.grandCrossDrUntilMs ?? 0, untilMs);
    if (actor.equippedWeaponId === 'sanctified-tower-shield-mace') {
      hooks.divineBastion?.(actor);
    }
    fx(enc, cast, 'grand-cross-shield', actor.pos, { follow: actor.id, untilMs });
    for (const ally of enc.actors) {
      if (!living(ally) || ally.team !== actor.team || ally.id === actor.id || ally.summon) continue;
      if (dist(cast.center, ally.pos) <= GRAND_CROSS.radius + EPS) {
        const allyRaw = Math.round(actor.stats.maxHp * GRAND_CROSS.allyShieldCrusaderPct / 100);
        const allyCap = Math.round(ally.stats.maxHp * GRAND_CROSS.allyShieldRecipientCapPct / 100);
        const allyShieldAmt = Math.max(1, Math.min(radianceShieldAmount(actor, ally, allyRaw), allyCap));
        if (!ally.shield || ally.shield.untilMs <= now || allyShieldAmt > ally.shield.amount || (allyShieldAmt === ally.shield.amount && untilMs > ally.shield.untilMs)) {
          ally.shield = { amount: allyShieldAmt, untilMs, skillId: GRAND_CROSS_CATHEDRAL };
          enc.events.push({ t: now, type: 'shield', source: actor.id, target: ally.id, skillId: GRAND_CROSS_CATHEDRAL, amount: allyShieldAmt, untilMs });
          tryRadiance(enc, actor, ally);
        }
        ally.grandCrossAllyDrUntilMs = Math.max(ally.grandCrossAllyDrUntilMs ?? 0, untilMs);
      }
    }
  }
  // 4 rhythmic Holy Cross shockwaves (4 x 180% ATK = 720% ATK, +40% vs Undead/Shadow)
  while (cast.count < GRAND_CROSS.waveCount && elapsed + EPS >= GRAND_CROSS.waveStartMs + cast.count * GRAND_CROSS.waveIntervalMs) {
    fx(enc, cast, 'grand-cross-pillars', cast.center);
    const baseDmg = cast.damage * GRAND_CROSS.waveAtk / GRAND_CROSS.totalAtk;
    const isFirst = cast.count === 0;
    for (const foe of enc.actors.filter(a => enemy(actor, a) && inGrandCross(cast.center, a))) {
      const bonus = undead(foe) || foe.stats.element === 'shadow';
      const dmg = bonus ? baseDmg * GRAND_CROSS.undeadShadowMul : baseDmg;
      const res = hooks.hit(cast, actor, foe, dmg);
      if (res && !res.immune) {
        fx(enc, cast, 'grand-cross-hit', foe.pos, { offsetY: -18 });
        if (isFirst && living(foe) && !foe.boss) hooks.stun(foe, GRAND_CROSS.stunMs, GRAND_CROSS_CATHEDRAL);
      }
    }
    cast.count++;
  }
  if (elapsed + EPS < GRAND_CROSS.totalMs) return true;
  finish(enc, cast, actor, hooks);
  return false;
}

const CONVERGENCE_WAVE_FX = ['runic-fire-wave', 'runic-water-wave', 'runic-wind-wave'] as const;

function stepRunicConvergence(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const now = enc.timeMs;
  const elapsed = now - cast.started;
  if (!cast.released) {
    if (tempestInterrupted(actor, now)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (elapsed + EPS < CONVERGENCE.castMs) return true;
    cast.released = true;
    hooks.endPose(actor, cast.id);
    // Grant nearby allies a 15% Max HP Aegis Ward for 5 s
    for (const ally of enc.actors) {
      if (ally.team !== actor.team || !living(ally)) continue;
      if (!inRadius(ally, cast.center, CONVERGENCE.radius) && !inRadius(ally, actor.pos, CONVERGENCE.radius)) continue;
      const ward = radianceShieldAmount(actor, ally, Math.max(1, Math.round(ally.stats.maxHp * CONVERGENCE.allyShieldMaxHpPct / 100)));
      const current = ally.shield;
      ally.shield = { amount: Math.max(ally.shield?.amount ?? 0, ward), untilMs: now + CONVERGENCE.allyShieldMs, skillId: RUNIC_CONVERGENCE };
      if (!current || current.untilMs <= now || ward > current.amount || ally.shield.untilMs > current.untilMs) {
        tryRadiance(enc, actor, ally);
      }
    }
  }
  // 3 Tri-Elemental waves (Fire -> Water -> Wind: 3 x 180% MATK)
  while (cast.count < CONVERGENCE.waveTimes.length && elapsed + EPS >= CONVERGENCE.waveTimes[cast.count]) {
    fx(enc, cast, CONVERGENCE_WAVE_FX[cast.count], cast.center);
    const waveDmg = cast.damage * CONVERGENCE.waveMatkMul / CONVERGENCE.totalMatkMul;
    for (const foe of enc.actors.filter(a => enemy(actor, a) && inRadius(a, cast.center, CONVERGENCE.radius))) {
      const res = hooks.hit(cast, actor, foe, waveDmg);
      if (res && !res.immune) {
        fx(enc, cast, 'runic-hit', foe.pos, { offsetY: -18 });
        if (living(foe)) foe.runicMdefShredUntilMs = Math.max(foe.runicMdefShredUntilMs ?? 0, now + CONVERGENCE.mdefShredMs);
      }
    }
    cast.count++;
  }
  // Golden Runic Supernova finale (260% MATK)
  if (cast.count === CONVERGENCE.waveTimes.length && elapsed + EPS >= CONVERGENCE.supernovaMs) {
    fx(enc, cast, 'runic-supernova', cast.center);
    const novaDmg = cast.damage * CONVERGENCE.supernovaMatkMul / CONVERGENCE.totalMatkMul;
    for (const foe of enc.actors.filter(a => enemy(actor, a) && inRadius(a, cast.center, CONVERGENCE.radius))) {
      const res = hooks.hit(cast, actor, foe, novaDmg);
      if (res && !res.immune && living(foe)) {
        foe.runicMdefShredUntilMs = Math.max(foe.runicMdefShredUntilMs ?? 0, now + CONVERGENCE.mdefShredMs);
      }
    }
    if (actor.equippedWeaponId === 'eternal-aegis-grimoire') {
      hooks.eternalSanctuary?.(actor, cast.center);
    }
    cast.count++;
  }
  if (elapsed + EPS < CONVERGENCE.totalMs) return true;
  finish(enc, cast, actor, hooks);
  return false;
}

function hasNecroMythic(caster: Combatant | undefined, level: number): boolean {
  if (!caster) return false;
  if (level >= SKILL_BY_ID[ABYSSAL_DAMNATION].maxLevel) return true;
  return !!caster.equippedWeaponId && (NECROMANCER_MYTHIC_WEAPONS as readonly string[]).includes(caster.equippedWeaponId);
}

function stepAbyssalDamnation(enc: Encounter, cast: UltimateCast, actor: Combatant | undefined, hooks: UltimateHooks) {
  const now = enc.timeMs;
  const elapsed = now - cast.started;
  if (!cast.released) {
    if (!actor || tempestInterrupted(actor, now)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (elapsed + EPS < ABYSSAL.castMs) return true;
    cast.released = true;
    // 1,000 ms: Necromancer finishes cast windup and resumes normal combat while shadow pool expands!
    hooks.endPose(actor, cast.id);
    fx(enc, cast, 'abyssal-pool-spawn', cast.center, { untilMs: cast.started + ABYSSAL.emergeMs });
  }
  const caster = actor;
  const mythic = hasNecroMythic(caster, cast.level);
  const totalMs = mythic ? ABYSSAL.mythicTotalMs : ABYSSAL.baseTotalMs;

  // 1,400 ms: Pool settles into bubbling idle + 10 giant tendrils erupt (back behind units, front in front) + 150% MATK
  if (cast.previewed < 1 && elapsed + EPS >= ABYSSAL.emergeMs) {
    cast.previewed = 1;
    fx(enc, cast, 'abyssal-pool-idle', cast.center, { untilMs: cast.started + ABYSSAL.implosionMs });
    fx(enc, cast, 'shadow-tendrils-back', cast.center, { untilMs: cast.started + ABYSSAL.retractMs });
    fx(enc, cast, 'shadow-tendrils-front', cast.center, { untilMs: cast.started + ABYSSAL.retractMs });
    if (caster) {
      const initDmg = cast.damage * ABYSSAL.initialMatkMul / ABYSSAL.baseTotalMatkMul;
      for (const foe of enc.actors.filter(a => enemy(caster, a) && inRadius(a, cast.center, ABYSSAL.radius))) {
        const res = hooks.hit(cast, caster, foe, initDmg);
        if (res && !res.immune && living(foe)) {
          applyDecay(enc, caster, foe, NECROMANCER_REWORK.abyssalInitialDecayStacks);
        }
      }
    }
  }

  // 1,800 ms: Shadow Entanglement -> Root 3.0 s (can still attack/cast) + dynamic per-enemy bind tendrils
  if (cast.previewed < 2 && elapsed + EPS >= ABYSSAL.entangleMs) {
    cast.previewed = 2;
    if (caster) {
      for (const foe of enc.actors.filter(a => enemy(caster, a) && inRadius(a, cast.center, ABYSSAL.radius))) {
        cast.links.add(foe.id);
        if (!foe.boss) {
          foe.rootUntilMs = Math.max(foe.rootUntilMs ?? 0, now + ABYSSAL.rootMs);
        }
        fx(enc, cast, 'shadow-tendril-bind', foe.pos, { untilMs: cast.started + ABYSSAL.retractMs });
      }
    }
  }

  // 2,300 .. 4,800 ms: 6 x 50% MATK periodic Soul Extraction every 500 ms
  while (cast.count < ABYSSAL.extractTicks.length && elapsed + EPS >= ABYSSAL.extractTicks[cast.count]) {
    if (caster) {
      const tickDmg = cast.damage * ABYSSAL.extractMatkMul / ABYSSAL.baseTotalMatkMul;
      for (const foe of enc.actors.filter(a => enemy(caster, a) && inRadius(a, cast.center, ABYSSAL.radius))) {
        hooks.hit(cast, caster, foe, tickDmg);
      }
    }
    cast.count++;
  }

  // 4,800 ms: Violent Retraction & Inward Pull (up to 1.5 tiles toward center) + Singularity Compression
  if (cast.previewed < 3 && elapsed + EPS >= ABYSSAL.retractMs) {
    cast.previewed = 3;
    fx(enc, cast, 'shadow-tendrils-retract', cast.center, { untilMs: cast.started + ABYSSAL.implosionMs });
    if (caster) {
      for (const foe of enc.actors.filter(a => enemy(caster, a) && inRadius(a, cast.center, ABYSSAL.radius))) {
        if (!foe.boss) {
          const d = dist(foe.pos, cast.center);
          if (d > 0.5) {
            const pull = Math.min(ABYSSAL.pullTiles, d - 0.4);
            const nx = foe.pos.gx + ((cast.center.gx - foe.pos.gx) / d) * pull;
            const ny = foe.pos.gy + ((cast.center.gy - foe.pos.gy) / d) * pull;
            hooks.stand(foe, { gx: nx, gy: ny });
          }
        }
      }
    }
  }

  // 5,300 ms: Abyssal Implosion -> 450% MATK + MDEF -20% for 5 s
  if (cast.count === ABYSSAL.extractTicks.length && elapsed + EPS >= ABYSSAL.implosionMs) {
    fx(enc, cast, 'abyssal-implosion', cast.center);
    if (caster) {
      const impDmg = cast.damage * ABYSSAL.implosionMatkMul / ABYSSAL.baseTotalMatkMul;
      for (const foe of enc.actors.filter(a => enemy(caster, a) && inRadius(a, cast.center, ABYSSAL.radius))) {
        const res = hooks.hit(cast, caster, foe, impDmg);
        if (res && !res.immune && living(foe)) {
          foe.runicMdefShredUntilMs = Math.max(foe.runicMdefShredUntilMs ?? 0, now + ABYSSAL.mdefShredMs);
        }
      }
    }
    cast.count++;
  }

  // 5,750 ms: Mythic visual spawn (4 spectral tendrils erupting at 11/1/5/7 o'clock)
  if (mythic && cast.previewed < 4 && elapsed + EPS >= ABYSSAL.tormentVisualMs) {
    cast.previewed = 4;
    fx(enc, cast, 'eternal-torment-slam', cast.center);
  }

  // 6,100 ms (+800 ms after 5,300 ms impact): Mythic Eternal Torment -> +200% MATK & -25% healing for 5 s (no extra Root)
  if (cast.count === ABYSSAL.extractTicks.length + 1 && elapsed + EPS >= ABYSSAL.tormentImpactMs) {
    if (mythic && caster) {
      const tormentDmg = cast.damage * ABYSSAL.tormentMatkMul / ABYSSAL.baseTotalMatkMul;
      if (caster) hooks.covenantOfTheAbyss?.(caster, cast.center, cast.damage);
      for (const foe of enc.actors.filter(a => enemy(caster, a) && inRadius(a, cast.center, ABYSSAL.radius))) {
        const res = hooks.hit(cast, caster, foe, tormentDmg);
        if (res && !res.immune && living(foe)) {
          foe.deathsCurseUntilMs = Math.max(foe.deathsCurseUntilMs ?? 0, now + ABYSSAL.tormentHealCutMs);
        }
      }
    }
    cast.count++;
  }

  if (elapsed + EPS < totalMs) return true;
  finish(enc, cast, actor, hooks);
  return false;
}

function stepGlacialCataclysm(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const now = enc.timeMs;
  const elapsed = now - cast.started;
  if (!cast.released) {
    if (tempestInterrupted(actor, now)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (elapsed + EPS < GLACIAL.eruptMs) return true;
    cast.released = true;
    hooks.endPose(actor, cast.id);
    // 1,500 ms: Massive ice crystals erupt simultaneously on snowflake pattern (450% MATK + 3 s Freeze + -20% MDEF)
    const cells = glacialSnowflakeCells(cast.center);
    const affected = new Set(cells.map(cellKey));
    const hub = cellOf(cast.center);
    for (const [dx, dy] of SNOWFLAKE_CRYSTAL_OFFSETS) {
      fx(enc, cast, 'cataclysm-crystal', cellCenter(hub.gx + dx, hub.gy + dy), { untilMs: cast.started + GLACIAL.shatterMs });
    }
    fx(enc, cast, 'cataclysm-mist', cast.center, { untilMs: cast.started + GLACIAL.shatterMs });
    const eruptDmg = cast.damage * GLACIAL.eruptMatkMul / GLACIAL.totalMatkMul;
    for (const foe of enc.actors.filter(a => enemy(actor, a) && affected.has(cellKey(cellOf(a.pos))))) {
      const res = hooks.hit(cast, actor, foe, eruptDmg);
      if (res && !res.immune && living(foe)) {
        applyChill(enc, actor, foe, GLACIAL.eruptChillStacks);
        foe.runicMdefShredUntilMs = Math.max(foe.runicMdefShredUntilMs ?? 0, now + GLACIAL.fractureMs);
        if (foe.boss) {
          applyBossPrisonSlow(foe, now + GLACIAL.bossSlowMs);
        } else if (hooks.stun(foe, GLACIAL.freezeMs, GLACIAL_CATACLYSM)) {
          foe.freezeUntilMs = Math.max(foe.freezeUntilMs ?? 0, now + GLACIAL.freezeMs);
        }
      }
    }
  }
  // 4,500 ms (3 s later): All ice crystals shatter simultaneously (350% MATK)
  if (cast.count === 0 && elapsed + EPS >= GLACIAL.shatterMs) {
    const cells = glacialSnowflakeCells(cast.center);
    const affected = new Set(cells.map(cellKey));
    const hub = cellOf(cast.center);
    for (const [dx, dy] of SNOWFLAKE_CRYSTAL_OFFSETS) {
      fx(enc, cast, 'cataclysm-shatter', cellCenter(hub.gx + dx, hub.gy + dy));
    }
    const shatterDmg = cast.damage * GLACIAL.shatterMatkMul / GLACIAL.totalMatkMul;
    for (const foe of enc.actors.filter(a => enemy(actor, a) && affected.has(cellKey(cellOf(a.pos))))) {
      const res = hooks.hit(cast, actor, foe, shatterDmg);
      if (res && !res.immune && living(foe)) {
        foe.runicMdefShredUntilMs = Math.max(foe.runicMdefShredUntilMs ?? 0, now + GLACIAL.fractureMs);
      }
    }
    if (actor.equippedWeaponId === 'borealis-heart-of-eternal-winter') {
      hooks.borealCollapse?.(actor, cast.center, cast.damage);
    }
    cast.count = 1;
  }
  if (elapsed + EPS < GLACIAL.totalMs) return true;
  finish(enc, cast, actor, hooks);
  return false;
}

function stepTrinitySeverance(enc: Encounter, cast: UltimateCast, actor: Combatant, hooks: UltimateHooks) {
  const now = enc.timeMs;
  const elapsed = now - cast.started;
  if (!living(actor)) {
    finish(enc, cast, actor, hooks, true);
    return false;
  }
  const locked = cast.trinityFacing ?? actor.facing;
  actor.facing = trinityBodyFacing(locked, elapsed);

  // 0-500 ms: Charge windup (can be interrupted before Stage 1 begins)
  if (!cast.released) {
    if (tempestInterrupted(actor, now)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (elapsed + EPS < TRINITY.slash1StartMs) return true;
    cast.released = true;
    fx(enc, cast, 'trinity-slash-1', cast.origin, { facing: locked, follow: actor.id });
  }

  // Stage 1 (500-1400 ms): Clockwise 270 deg sweep (Back -PI -> Left -PI/2 -> Front 0 -> Right +PI/2), 3t, 200% ATK, -20% slow 4s
  if (elapsed + EPS >= TRINITY.slash1StartMs && elapsed <= TRINITY.slash1EndMs + 40) {
    const u1 = (elapsed - TRINITY.slash1StartMs) / (TRINITY.slash1EndMs - TRINITY.slash1StartMs);
    const curA = slash1AngleAt(u1);
    const dmg1 = cast.damage * TRINITY.slash1AtkMul / TRINITY.totalAtkMul;
    for (const foe of enc.actors) {
      if (!enemy(actor, foe) || dist(actor.pos, foe.pos) > TRINITY.slash1Radius + EPS) continue;
      const key = 's1:' + foe.id;
      if (cast.touched.has(key)) continue;
      let relA = relativeSweepAngle(actor.pos, foe.pos, locked);
      if (relA > Math.PI - 0.18) relA = -Math.PI;
      if (relA > Math.PI / 2 + 0.12) continue; // Outside 270 deg sweep arc
      if (curA + 0.18 >= relA) {
        cast.touched.add(key);
        const res = hooks.hit(cast, actor, foe, dmg1);
        if (res && !res.immune) {
          fx(enc, cast, 'trinity-hit', foe.pos, { offsetY: -18 });
          if (living(foe)) foe.trinitySlowUntilMs = Math.max(foe.trinitySlowUntilMs ?? 0, now + TRINITY.slowMs);
        }
      }
    }
  }

  // Stage 2 (1400-2100 ms): Reverse 270 deg sweep (Back +PI -> Right +PI/2 -> Front 0 -> Left -PI/2), 3.5t, 250% ATK, -15% DEF 5s
  if (elapsed + EPS >= TRINITY.slash2StartMs) {
    if (cast.count < 1) {
      cast.count = 1;
      fx(enc, cast, 'trinity-slash-2', cast.origin, { facing: locked, follow: actor.id });
    }
    if (elapsed <= TRINITY.slash2EndMs + 40) {
      const u2 = (elapsed - TRINITY.slash2StartMs) / (TRINITY.slash2EndMs - TRINITY.slash2StartMs);
      const curA = slash2AngleAt(u2);
      const dmg2 = cast.damage * TRINITY.slash2AtkMul / TRINITY.totalAtkMul;
      for (const foe of enc.actors) {
        if (!enemy(actor, foe) || dist(actor.pos, foe.pos) > TRINITY.slash2Radius + EPS) continue;
        const key = 's2:' + foe.id;
        if (cast.touched.has(key)) continue;
        let relA = relativeSweepAngle(actor.pos, foe.pos, locked);
        if (relA < -Math.PI + 0.18) relA = Math.PI;
        if (relA < -Math.PI / 2 - 0.12) continue; // Outside reverse 270 deg sweep arc
        if (curA - 0.18 <= relA) {
          cast.touched.add(key);
          const res = hooks.hit(cast, actor, foe, dmg2);
          if (res && !res.immune) {
            fx(enc, cast, 'trinity-hit', foe.pos, { offsetY: -18 });
            if (living(foe)) foe.trinityDefShredUntilMs = Math.max(foe.trinityDefShredUntilMs ?? 0, now + TRINITY.defShredMs);
          }
        }
      }
    }
  }

  // Stage 3 Gather (2100-2500 ms)
  if (cast.count < 2 && elapsed + EPS >= TRINITY.gatherStartMs) {
    cast.count = 2;
    fx(enc, cast, 'trinity-gather', cast.origin, { facing: locked, follow: actor.id, untilMs: cast.started + TRINITY.finalStartMs });
  }

  // Stage 3 Forward Execution Slash (2500-3100 ms): 120 deg forward cone, 5t traveling crescent, 400% ATK + 1.5s Stun
  if (elapsed + EPS >= TRINITY.finalStartMs) {
    if (cast.count < 3) {
      cast.count = 3;
      fx(enc, cast, 'trinity-final-slash', cast.origin, { facing: locked });
      fx(enc, cast, 'trinity-cracks', cast.origin, { facing: locked, untilMs: cast.started + TRINITY.totalMs });
    }
    if (elapsed <= TRINITY.finalEndMs + 40) {
      const u3 = Math.min(1, (elapsed - TRINITY.finalStartMs) / TRINITY.finalWaveMs);
      const waveR = TRINITY.finalRange * u3;
      const defBonus = Math.min((actor.stats.def ?? 0) * WARDEN_REWORK.trinityFinalDefMul, actor.stats.damage * WARDEN_REWORK.trinityFinalDefCapAtkMul);
      const dmg3 = (cast.damage * TRINITY.finalAtkMul / TRINITY.totalAtkMul) + defBonus;
      for (const foe of enc.actors) {
        const d = dist(actor.pos, foe.pos);
        if (!enemy(actor, foe) || d > TRINITY.finalRange + EPS || d > waveR + 0.35) continue;
        const key = 's3:' + foe.id;
        if (cast.touched.has(key)) continue;
        const relA = Math.abs(relativeSweepAngle(actor.pos, foe.pos, locked));
        if (relA > TRINITY.finalHalfAngleRad + 0.05) continue;
        cast.touched.add(key);
        const res = hooks.hit(cast, actor, foe, dmg3);
        if (res && !res.immune) {
          fx(enc, cast, 'trinity-hit', foe.pos, { offsetY: -18 });
          if (living(foe) && !foe.boss) hooks.stun(foe, TRINITY.stunMs, TRINITY_SEVERANCE);
        }
      }
    }
  }

  if (elapsed + EPS < TRINITY.totalMs) return true;
  hooks.sovereignsJudgment?.(actor, cast.damage);
  finish(enc, cast, actor, hooks);
  return false;
}

function stepHeavensWrath(enc: Encounter, cast: UltimateCast, actor: Combatant | undefined, hooks: UltimateHooks) {
  const now = enc.timeMs;
  const elapsed = now - cast.started;
  if (!cast.released) {
    if (!actor || tempestInterrupted(actor, now)) {
      finish(enc, cast, actor, hooks, true);
      return false;
    }
    if (elapsed + EPS < WRATH.castMs) return true;
    cast.released = true;
    // Wizard resumes normal combat immediately after summoning the thunderstorm!
    hooks.endPose(actor, cast.id);
    fx(enc, cast, 'wrath-clouds', cast.center, { offsetY: -36, untilMs: cast.started + WRATH.totalMs });
    fx(enc, cast, 'wrath-field', cast.center, { untilMs: cast.started + WRATH.totalMs });
  }
  const caster = actor;
  // 1800-4800 ms: 8 consecutive lightning waves (8 x 80% MATK) + Electrocution (-25% ASPD, 5 s)
  while (cast.count < WRATH.waveTimes.length && elapsed + EPS >= WRATH.waveTimes[cast.count]) {
    const wi = cast.count;
    const waveDmg = cast.damage * WRATH.waveMatkMul / WRATH.baseTotalMatkMul;
    for (let b = 0; b < 3; b++) {
      const ang = ((wi * 3 + b) * 2.399963) % (Math.PI * 2);
      const rad = 0.8 + ((wi * 7 + b * 3) % 5) * 0.72;
      fx(enc, cast, 'wrath-bolt', { gx: cast.center.gx + Math.cos(ang) * rad, gy: cast.center.gy + Math.sin(ang) * rad });
    }
    if (caster) {
      for (const foe of enc.actors.filter(a => enemy(caster, a) && dist(a.pos, cast.center) <= WRATH.radius + EPS)) {
        const res = hooks.hit(cast, caster, foe, waveDmg);
        if (res && !res.immune && living(foe)) {
          foe.wrathElectrocuteUntilMs = Math.max(foe.wrathElectrocuteUntilMs ?? 0, now + WRATH.electrocuteMs);
        }
      }
    }
    cast.count++;
  }
  // 4800-5400 ms: Electrical energy converges overhead
  if (cast.previewed < 1 && elapsed + EPS >= WRATH.convergeStartMs) {
    cast.previewed = 1;
    fx(enc, cast, 'wrath-converge', cast.center, { untilMs: cast.started + WRATH.finalStrikeMs });
  }
  // 5400 ms: Colossal central divine lightning strike (400% MATK, ignores 25% MDEF, 1.0 s Stun)
  if (cast.count === WRATH.waveTimes.length && elapsed + EPS >= WRATH.finalStrikeMs) {
    fx(enc, cast, 'wrath-divine-strike', cast.center);
    const finalDmg = cast.damage * WRATH.finalMatkMul / WRATH.baseTotalMatkMul;
    if (caster) {
      for (const foe of enc.actors.filter(a => enemy(caster, a) && dist(a.pos, cast.center) <= WRATH.radius + EPS)) {
        foe.wrathMdefIgnoreOnce = true;
        const res = hooks.hit(cast, caster, foe, finalDmg);
        foe.wrathMdefIgnoreOnce = false;
        if (res && !res.immune && living(foe)) {
          foe.wrathElectrocuteUntilMs = Math.max(foe.wrathElectrocuteUntilMs ?? 0, now + WRATH.electrocuteMs);
          if (!foe.boss) hooks.stun(foe, WRATH.finalStunMs, HEAVENS_WRATH);
        }
      }
    }
    cast.count++;
  }
  // 5460 ms: Mythic Enhancement (Astral Sovereign Scepter or Lv.5): 6 branching bolts dealing 180% MATK combined (30% MATK per bolt; single activation).
  if (cast.count === WRATH.waveTimes.length + 1 && elapsed + EPS >= WRATH.retributionMs) {
    const mythic = !!(caster && (caster.equippedWeaponId === WIZARD_MYTHIC_WEAPON || cast.level >= SKILL_BY_ID[HEAVENS_WRATH].maxLevel));
    if (mythic && caster && !cast.touched.has('ret:fired')) {
      cast.touched.add('ret:fired');
      fx(enc, cast, 'wrath-retribution', cast.center);
      const boltDmg = (cast.damage * WRATH.retributionMatkMul / WRATH.baseTotalMatkMul) / WRATH.retributionBoltCount;
      const foes = enc.actors
        .filter(a => enemy(caster, a) && dist(a.pos, cast.center) <= WRATH.retributionRadius + EPS)
        .slice(0, WRATH.retributionBoltCount);
      for (const foe of foes) {
        if (cast.touched.has('ret:' + foe.id)) continue;
        cast.touched.add('ret:' + foe.id);
        hooks.hit(cast, caster, foe, boltDmg);
      }
      hooks.astralConvergence?.(caster, cast.center, cast.damage);
    }
    cast.count++;
  }
  if (elapsed + EPS < WRATH.totalMs) return true;
  finish(enc, cast, actor, hooks);
  return false;
}

export function stepUltimates(enc: Encounter, hooks: UltimateHooks) {
  if (!enc.ultimates?.length) return;
  enc.ultimates = enc.ultimates.filter((cast) => {
    const actor = enc.actors.find((a) => a.id === cast.source);
    if (cast.skillId === HEAVENS_WRATH) return stepHeavensWrath(enc, cast, actor, hooks);
    if (actor && cast.skillId === TRINITY_SEVERANCE) return stepTrinitySeverance(enc, cast, actor, hooks);
    if (actor && cast.skillId === GRAND_CROSS_CATHEDRAL) return stepGrandCrossCathedral(enc, cast, actor, hooks);
    if (actor && cast.skillId === RUNIC_CONVERGENCE) return stepRunicConvergence(enc, cast, actor, hooks);
    if (cast.skillId === ABYSSAL_DAMNATION) return stepAbyssalDamnation(enc, cast, actor, hooks);
    if (actor && cast.skillId === GLACIAL_CATACLYSM) return stepGlacialCataclysm(enc, cast, actor, hooks);
    if (actor && cast.skillId === SERAPHIM_SANCTUARY) return stepSeraphimSanctuary(enc, cast, actor, hooks);
    if (actor && cast.skillId === BRIAR_THORN_MAELSTROM) return stepBriarThornMaelstrom(enc, cast, actor, hooks);
    if (actor && cast.skillId === PHANTOM_CLONE_AMBUSH) return stepPhantomCloneAmbush(enc, cast, actor, hooks);
    if (actor && cast.skillId === TWIN_BREATH_CATACLYSM) return stepTwinBreathCataclysm(enc, cast, actor, hooks);
    if (actor && cast.skillId === GALE_PRISM_BARRAGE) return stepGalePrismBarrage(enc, cast, actor, hooks);
    if (actor && cast.skillId === STARPOINT_CONSTELLATION) return stepStarpointConstellation(enc, cast, actor, hooks);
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
    if (!cast.released && enc.timeMs+EPS >= cast.releaseAt) {
      cast.released = true;
      release(enc,cast,actor);
      if (id === 'bard-grand-symphony' && actor.equippedWeaponId === 'resonant-sovereign-lyre') {
        hooks.eternalSymphony?.(actor, actor.pos);
      }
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
