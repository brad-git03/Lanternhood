import { SKELETON_WARRIOR_ANIM, lanternAction, type LanternClass } from './class/lanternhood';
import { clipLengthMs, type Direction } from './clips';
import { SKILL_COMBAT_BY_ID } from './combatSkills';
import type { CombatStats } from './characters';
import { applyOutgoingHeal, radianceShieldAmount, tryRadiance, type AttackInProgress, type Combatant, type Encounter } from './encounter';
import { facingFromGridDelta, type GridPoint } from './iso';
import { DREAD_SKULL, DREAD_SKULL_COMBAT, dreadSkullContact, dreadSkullDestination } from './dreadSkull';
import { GRAVEBIND_FIELD, NECROMANCER_REWORK, SOULBOUND_LEGION, WITHERING_BRAND } from './necromancerSkills';
import { cellCenter, cellOf, isFloor } from './room';

export type LanternFx = {
  type: 'lantern-fx'; t: number; classId: LanternClass; effect: string; at: GridPoint;
  actor?: string; source?: string; attackId?: number; target?: string; groundDestination?: boolean; socket?: { x: number; y: number }; destination?: GridPoint; travelMs?: number;
  facing?: Direction; duration?: number; delayMs?: number; replace?: string; weaponId?: string | null;
};

type Timed = { until: number };
type Chill = Timed & { count: number };
export const LANTERN_CAPS = {
  frozenHeartIceDmgPct: 25,
  frozenHeartCastSpeedPct: 35,
  frozenHeartCritPct: 14,
  permafrostIceDmgPct: 18,
  coldEfficiencyMp: 8,
  barkskinDrPct: 30,
  barkskinHealRecvPct: 18,
  blessingHealPct: 32,
  blessingCastSpeedPct: 25,
  blessingMpReducePct: 18,
  flourishingLifePerStackPct: 7,
  druidHealBonusTotalPct: 45,
  naturalRecoveryMp: 8,
  raiseSkeletonPowerMul: 1.80,
  soulCurseMdefPct: 25,
  soulCurseBossMdefPct: 16,
  empowermentDmgPct: 35,
  empowermentAtkSpeedPct: 25,
  empowermentDrPct: 18,
  soulCollectorPerFragPct: 5,
  deathsServantMp: 9,
} as const;
const scaledPct = (base: number, power: number | undefined, cap: number) =>
  Math.min(cap, Math.round(base * (power ?? 1)));
const scaledFloat = (base: number, power: number | undefined, cap: number) =>
  Math.min(cap, base * (power ?? 1));

export type DecayEntry = { stacks: number; until: number; nextTick: number; sourceId: string; matk: number };
export type LanternState = {
  growth?: number; heals?: number; healingResources?: number; growthReady?: number; manaReady?: number;
  fragments?: number; soulReady?: number; summonManaReady?: number; decayManaReady?: number; shardHits?: number;
  blessing?: Timed & { healPct: number; castSpeedPct: number; mpReducePct: number };
  frozenHeart?: Timed & { iceDmgPct: number; castSpeedPct: number; critPct: number };
  bark?: Timed & { drPct: number; healRecvPct: number };
  curse?: Timed & { pct: number; healCutPct?: number };
  decay?: DecayEntry;
  decays?: Record<string, DecayEntry>;
  soulBoltHits?: number;
  decayFragmentReady?: number;
  legionSummonHits?: number;
  legionDecayReady?: number;
  gravebindWeaken?: Timed;
  rootedUntil?: number; prisonSlow?: Timed; slows?: Record<string, Timed & { pct: number }>;
  chill?: Record<string, Chill>;
  empowerment?: Timed & { dmgPct: number; atkSpeedPct: number; drPct: number };
  rootedFx?: string;
};
export type SkeletonSummon = {
  owner: string; ultimate: boolean; until: number; power: number; retired?: boolean;
  deathguard?: boolean; hits?: number; commander?: boolean; cleaveReady?: number;
};
type Flight = { actor: Combatant; id: string; attackId: number; start: GridPoint; end: GridPoint; target?: Combatant; primary?: string;
  from: number; until: number; damage: number; hit: Set<string>; position?: GridPoint };
type Field = { actor: Combatant; id: string; at: GridPoint; attackId: number; next: number; last: number;
  damage: number; target?: Combatant; inside: Map<string, number>; frozen: Set<string>;
  decayApplied?: Map<string, number>; radius?: number;
  weaponId?: string | null; noResource?: boolean };
type Aftershock = { actor: Combatant; id: string; at: GridPoint; attackId: number; atMs: number; damage: number; weaponId: string };
export type LanternEncounter = {
  flights: Flight[]; fields: Field[]; souls: { at: GridPoint; team: Combatant['team']; until: number }[];
  aftershocks?: Aftershock[];
};

const hasWeapon = (a: Combatant, id: string) => a.equippedWeaponId === id;

type Hooks = {
  canAttack: (a: Combatant, b: Combatant) => boolean;
  clear: (enc: Encounter, a: GridPoint, b: GridPoint) => boolean;
  damage: (enc: Encounter, actor: Combatant, id: string | undefined, attackId: number, target: Combatant, value: number, crit: boolean) => boolean;
  decayDamage?: (enc: Encounter, sourceId: string, target: Combatant, value: number) => void;
  freeze: (enc: Encounter, source: string, target: Combatant, duration: number, skill: string) => boolean;
  summon: (owner: Combatant, id: string, at: GridPoint, facing: Direction, stats: CombatStats) => Combatant;
};

const dist = (a: GridPoint, b: GridPoint) => Math.hypot(a.gx-b.gx,a.gy-b.gy);
const live = (a: Combatant) => a.hp>0 && a.state!=='gone' && a.state!=='dead' && !a.exitPath;
const party = (enc: Encounter, a: Combatant) => enc.actors.filter(b=>b.team===a.team && !b.summon && b.sealOwner===undefined && live(b));
const opponents = (enc: Encounter, a: Combatant, h: Hooks) => enc.actors.filter(b=>live(b) && h.canAttack(a,b));
const state = (a: Combatant) => a.lantern ??= {};
const world = (enc: Encounter) => enc.lantern ??= { flights:[], fields:[], souls:[] };
const active = (a: Timed | undefined, now: number) => a !== undefined && a.until>now;
const gridCenter = (p: GridPoint) => cellCenter(cellOf(p).gx,cellOf(p).gy);
const square = (p: GridPoint, at: GridPoint, size: number) =>
  Math.abs(cellOf(p).gx-cellOf(at).gx)<=Math.floor(size/2) && Math.abs(cellOf(p).gy-cellOf(at).gy)<=Math.floor(size/2);
const skillsByClass: Record<LanternClass, readonly string[]> = {
  druid: ['natures-blessing','bloom','rejuvenation','barkskin','entangling-roots'],
  necromancer: ['raise-skeleton','soulbound-legion','withering-brand','gravebind-field','corpse-explosion','bone-prison'],
  cryomancer: ['frozen-heart','glacial-burst','frozen-ground','ice-prison','frost-lance'],
};

export const LANTERN_ULTIMATES = new Set<string>();
export const LANTERN_AREAS = ['druid-entangling-roots','necromancer-corpse-explosion','necromancer-bone-prison',
  WITHERING_BRAND, GRAVEBIND_FIELD,
  'cryomancer-frozen-ground','cryomancer-glacial-burst'];

export function chooseLanternSkill(enc: Encounter, caster: Combatant, focus: Combatant,
  h: Hooks, pick: (eligible: (id: string) => boolean) => string | null,
  ready: (id: string) => boolean, manual = enc.skillMode === 'manual' && caster.team === 'hero') {
  const cls = caster.anim.id as LanternClass;
  const aims = new Map<string, Combatant>();
  const allies = party(enc,caster);
  const foe = opponents(enc,caster,h);
  for (const action of skillsByClass[cls]) {
    const id = cls+'-'+action;
    if (!ready(id)) continue;
    const range = SKILL_COMBAT_BY_ID[id].range ?? 0;
    const reachable = (a: Combatant) => dist(caster.pos,a.pos)<=range && h.clear(enc,caster.pos,a.pos);
    let aim: Combatant | undefined;
    switch (action) {
      case 'garden-of-eden':
      case 'bloom':
      case 'rejuvenation':
      case 'barkskin':
        aim=allies.filter(a=>reachable(a) && (manual || a.hp/a.stats.maxHp<(action==='barkskin'?.8:.9)))
          .sort((a,b)=>a.hp/a.stats.maxHp-b.hp/b.stats.maxHp)[0];
        break;
      case 'natures-blessing':
        if (foe.length && (manual || allies.some(a=>a.hp<a.stats.maxHp*.9))) aim=caster;
        break;
      case 'undead-empowerment':
      case 'soulbound-legion':
        if (enc.actors.some(a=>a.summon?.owner===caster.id && !a.summon.ultimate && live(a))) aim=caster;
        break;
      case 'frozen-heart':
        aim=caster;
        break;
      case 'army-of-the-dead': {
        const facing = facingFromGridDelta(focus.pos.gx - caster.pos.gx, focus.pos.gy - caster.pos.gy, caster.facing);
        const end = dreadSkullDestination(enc.room, caster.pos, facing);
        if (manual || foe.some(enemy => {
          const contact = dreadSkullContact(caster.pos, end, enemy.pos);
          return contact && h.clear(enc, contact, enemy.pos);
        })) aim=focus;
        break;
      }
      case 'raise-skeleton': {
        const owned = enc.actors.filter(a=>a.summon?.owner===caster.id && !a.summon.ultimate && live(a));
        const needsSummon = owned.length < 2
          || owned.some(a => a.hp < a.stats.maxHp * 0.35 || a.summon!.until - enc.timeMs <= 4000);
        if (manual || (foe.some(a=>dist(caster.pos,a.pos)<6) && needsSummon)) aim=caster;
        break;
      }
      default:
        if (reachable(focus)) aim=focus;
    }
    if (aim) aims.set(id,aim);
  }
  let id: string | null | undefined;
  if (manual) {
    id = pick(k=>aims.has(k));
  } else if (cls === 'necromancer') {
    const graveTarget = aims.get(GRAVEBIND_FIELD);
    const graveCluster = graveTarget
      ? foe.filter(e => dist(e.pos, graveTarget.pos) <= NECROMANCER_REWORK.gravebindRadius).length >= 2
      : false;
    const hasResidualSoul = (enc.lantern?.souls ?? []).some(
      v => v.team !== caster.team && v.until > enc.timeMs && dist(caster.pos, v.at) <= 5 && h.clear(enc, caster.pos, v.at),
    );
    const order: string[] = [
      'necromancer-raise-skeleton',
      SOULBOUND_LEGION,
      WITHERING_BRAND,
      ...(graveCluster ? [GRAVEBIND_FIELD] : []),
      ...(hasResidualSoul ? ['necromancer-corpse-explosion'] : []),
      GRAVEBIND_FIELD,
      'necromancer-bone-prison',
      'necromancer-corpse-explosion',
    ];
    id = order.find(k => aims.has(k));
  } else if (cls === 'cryomancer') {
    const fgTarget = aims.get('cryomancer-frozen-ground');
    const fgCluster = fgTarget
      ? foe.filter(e => square(e.pos, fgTarget.pos, 3)).length >= 2
      : false;
    const gbTarget = aims.get('cryomancer-glacial-burst');
    const gbHighChill = gbTarget ? getChillStacks(gbTarget, caster.id, enc.timeMs) >= 3 : false;
    const ipTarget = aims.get('cryomancer-ice-prison');
    const ipEligible = ipTarget
      ? (ipTarget.boss !== null
        ? !lanternPrisonSlow(ipTarget, enc.timeMs)
        : (ipTarget.freezeUntilMs ?? 0) <= enc.timeMs && (ipTarget.stunResistUntilMs ?? 0) <= enc.timeMs)
      : false;
    const order: string[] = [
      'cryomancer-frozen-heart',
      ...(fgCluster ? ['cryomancer-frozen-ground'] : []),
      ...(gbHighChill ? ['cryomancer-glacial-burst'] : []),
      ...(ipEligible ? ['cryomancer-ice-prison'] : []),
      'cryomancer-frost-lance',
      'cryomancer-frozen-ground',
      'cryomancer-glacial-burst',
    ];
    id = order.find(k => aims.has(k));
  } else {
    id = aims.keys().next().value;
  }
  return id ? {skillId:id,target:aims.get(id)!} : {skillId:null,target:focus};
}

export function lanternFx(enc: Encounter, classId: LanternClass, effect: string, at: GridPoint,
  extra: Omit<Partial<LanternFx>,'type'|'t'|'effect'|'classId'|'at'> = {}) {
  enc.events.push({type:'lantern-fx',t:enc.timeMs,classId,effect,at:{...at},...extra});
}

export function lanternChill(a: Combatant, now: number): number {
  const count=Math.max(0,...Object.values(a.lantern?.chill ?? {}).filter(c=>active(c,now)).map(c=>c.count));
  const cap=a.boss===null ? 50 : 20;
  const applied=Math.max(count*(a.boss===null?4:2),0,...Object.values(a.lantern?.slows??{}).filter(s=>active(s,now)).map(s=>s.pct));
  return 1-Math.min(cap,applied)/100;
}
export const lanternRooted = (a: Combatant, now:number) => (a.lantern?.rootedUntil??0)>now;
export const lanternBlessed = (a: Combatant, now:number) => active(a.lantern?.blessing,now);
export const lanternBlessedHealPct = (a: Combatant, now:number) => active(a.lantern?.blessing,now) ? a.lantern!.blessing!.healPct : 0;
export const lanternBlessedCastSpeedPct = (a: Combatant, now:number) => active(a.lantern?.blessing,now) ? a.lantern!.blessing!.castSpeedPct : 0;
export const lanternBlessedMpReducePct = (a: Combatant, now:number) => active(a.lantern?.blessing,now) ? a.lantern!.blessing!.mpReducePct : 0;
export const lanternFrozenHeart = (a: Combatant, now:number) => active(a.lantern?.frozenHeart,now);
export const lanternFrozenHeartIcePct = (a: Combatant, now:number) => active(a.lantern?.frozenHeart,now) ? a.lantern!.frozenHeart!.iceDmgPct : 0;
export const lanternFrozenHeartCastSpeedPct = (a: Combatant, now:number) => active(a.lantern?.frozenHeart,now) ? a.lantern!.frozenHeart!.castSpeedPct : 0;
export const lanternFrozenHeartCritPct = (a: Combatant, now:number) => active(a.lantern?.frozenHeart,now) ? a.lantern!.frozenHeart!.critPct : 0;
export const lanternCastSpeedBonusPct = (a: Combatant, now:number) => lanternBlessedCastSpeedPct(a, now) + lanternFrozenHeartCastSpeedPct(a, now);
export const lanternBark = (a: Combatant, now:number) => active(a.lantern?.bark,now);
export const lanternBarkDrPct = (a: Combatant, now:number) => active(a.lantern?.bark,now) ? a.lantern!.bark!.drPct : 0;
export const lanternPrisonSlow = (a: Combatant, now:number) => active(a.lantern?.prisonSlow,now);
export const lanternCurse = (a: Combatant, now:number) => active(a.lantern?.curse,now) ? a.lantern!.curse!.pct : 0;
export const lanternWitheringHealCutPct = (a: Combatant, now: number) => active(a.lantern?.curse, now) ? (a.lantern!.curse!.healCutPct ?? 0) : 0;
export const lanternGravebindWeakenPct = (a: Combatant, now: number) => active(a.lantern?.gravebindWeaken, now) ? NECROMANCER_REWORK.gravebindOutgoingCutPct : 0;

function syncPrimaryDecay(s: LanternState, now: number) {
  let best: DecayEntry | undefined;
  if (s.decays) {
    for (const [ownerId, entry] of Object.entries(s.decays)) {
      if (entry.until <= now) {
        delete s.decays[ownerId];
        continue;
      }
      if (!best || entry.stacks > best.stacks || (entry.stacks === best.stacks && entry.until > best.until)) {
        best = entry;
      }
    }
  }
  s.decay = best;
}

export function getDecayStacks(target: Combatant, ownerId: string, now: number): number {
  const d = target.lantern?.decays?.[ownerId];
  return d && d.until > now ? d.stacks : 0;
}

export function applyDecay(enc: Encounter, necro: Combatant, target: Combatant, count: number) {
  if (!live(target) || count <= 0) return;
  const now = enc.timeMs;
  const s = state(target);
  const map = (s.decays ??= {});
  const prev = map[necro.id] && map[necro.id].until > now ? map[necro.id] : undefined;
  const stacks = Math.min(NECROMANCER_REWORK.decayMaxStacks, (prev?.stacks ?? 0) + count);
  map[necro.id] = {
    stacks,
    until: now + NECROMANCER_REWORK.decayDurationMs,
    nextTick: prev ? prev.nextTick : now + NECROMANCER_REWORK.decayTickMs,
    sourceId: necro.id,
    matk: necro.stats.magicAttack,
  };
  syncPrimaryDecay(s, now);
}

function restore(enc: Encounter, actor: Combatant, amount: number, effect: string, at: GridPoint) {
  actor.mp=Math.min(actor.stats.maxMp??35, actor.mp+amount);
  lanternFx(enc,actor.anim.id as LanternClass,effect,at,{destination:actor.pos,travelMs:220});
}

function heal(enc: Encounter, actor: Combatant, target: Combatant, amount: number, id: string, noResource = false) {
  if (!live(target)) return;
  const perStack = scaledFloat(4, actor.skillPower['druid-flourishing-life'], LANTERN_CAPS.flourishingLifePerStackPct);
  const bonus=Math.min(LANTERN_CAPS.druidHealBonusTotalPct,((actor.lantern?.growth??0)*perStack)+lanternBlessedHealPct(actor,enc.timeMs));
  const healed = applyOutgoingHeal(enc, actor, target, Math.round(amount * (1 + bonus / 100)));
  if (healed <= 0) return;
  enc.events.push({t:enc.timeMs,type:'heal',healId:enc.nextEffectId++,source:actor.id,target:target.id,
    skillId:id,amount:healed,hpAfter:target.hp});
  if (noResource) return;
  const s=state(actor);
  if (actor.skillPower['druid-flourishing-life']) {
    s.heals=Math.min(3,(s.heals??0)+1);
    if (s.heals===3 && (s.growthReady??0)<=enc.timeMs && (s.growth??0)<3) {
      s.heals=0;s.growthReady=enc.timeMs+1000;s.growth=(s.growth??0)+1;
      lanternFx(enc,'druid','growth-leaf',actor.pos,{actor:actor.id,duration:520});
    }
  }
  if (actor.skillPower['druid-natural-recovery']) {
    s.healingResources=Math.min(4,(s.healingResources??0)+1);
    if (s.healingResources===4 && (s.manaReady??0)<=enc.timeMs) {
      s.healingResources=0;s.manaReady=enc.timeMs+3000;
      const mp = scaledPct(4, actor.skillPower['druid-natural-recovery'], LANTERN_CAPS.naturalRecoveryMp);
      restore(enc,actor,mp,'natural-recovery',target.pos);
    }
  }
}

export function getChillStacks(target: Combatant, ownerId: string, now: number): number {
  const c = target.lantern?.chill?.[ownerId];
  return active(c, now) ? c!.count : 0;
}

export function applyLanternSlow(target: Combatant, id: string, pct: number, until: number) {
  slow(target, id, pct, until);
}

export function applyBossPrisonSlow(target: Combatant, until: number) {
  const s = state(target);
  s.prisonSlow = { until: Math.max(s.prisonSlow?.until ?? 0, until) };
}

function triggerColdEfficiency(enc: Encounter, actor: Combatant, at: GridPoint) {
  if (!actor.skillPower['cryomancer-cold-efficiency']) return;
  if ((actor.lantern?.manaReady ?? 0) > enc.timeMs) return;
  state(actor).manaReady = enc.timeMs + 4000;
  restore(enc, actor, 5, 'cold-efficiency', at);
}

function slow(target: Combatant, id: string, pct: number, until: number) {
  (state(target).slows ??= {})[id]={pct,until};
}

export function applyChill(enc: Encounter, actor: Combatant, target: Combatant, n: number) {
  addChill(enc, actor, target, n);
}

function addChill(enc: Encounter, actor: Combatant, target: Combatant, n: number) {
  if (!live(target)) return;
  const list=state(target).chill ??= {};
  const old=active(list[actor.id],enc.timeMs)?list[actor.id].count:0;
  list[actor.id]={count:Math.min(5,old+n),until:enc.timeMs+5000};
  lanternFx(enc,'cryomancer','chill-stack',target.pos,{actor:target.id,duration:5000,replace:'chill:'+actor.id});
  if (old<5 && list[actor.id].count===5) {
    lanternFx(enc,'cryomancer','frostbitten',target.pos,{actor:target.id});
    triggerColdEfficiency(enc, actor, target.pos);
  }
}

function deal(enc:Encounter,h:Hooks,actor:Combatant,id:string,attackId:number,target:Combatant,value:number) {
  const frost=active(target.lantern?.chill?.[actor.id],enc.timeMs) && target.lantern!.chill![actor.id].count===5;
  const icy=actor.anim.id==='cryomancer';
  const frostBonus = icy && frost ? 0.10 : 0;
  const heartBonus = icy ? lanternFrozenHeartIcePct(actor,enc.timeMs) / 100 : 0;
  return h.damage(enc,actor,id,attackId,target,value*(1+frostBonus)*(1+heartBonus),SKILL_COMBAT_BY_ID[id].critical);
}

function root(enc:Encounter, caster:Combatant, target:Combatant, ms:number, id:string) {
  if (!live(target)) return;
  if (target.boss!==null) slow(target,id,20,enc.timeMs+2000);
  else state(target).rootedUntil=Math.max(target.lantern!.rootedUntil??0,enc.timeMs+ms);
  lanternFx(enc,caster.anim.id as LanternClass,id,target.pos,{actor:target.id,duration:target.boss!==null?2000:ms,replace:id});
}

function finishSummon(enc: Encounter, actor: Combatant, mode: 'expired'|'killed'|'replaced'|'clear') {
  const info=actor.summon!;
  if (info.retired) return;
  info.retired=true;
  actor.attack=null;
  actor.hp=0;
  actor.state=mode==='killed' || mode==='expired' ? 'dead' : 'gone';
  actor.stateMs=0;
  if (mode==='expired' || mode==='killed') {
    const owner=enc.actors.find(a=>a.id===info.owner);
    if (info.ultimate) lanternFx(enc,'necromancer','army-skeleton-expire',actor.pos);
    else if (owner && live(owner) && owner.skillPower['necromancer-deaths-servant']
      && (owner.lantern?.summonManaReady??0)<=enc.timeMs) {
      state(owner).summonManaReady=enc.timeMs+NECROMANCER_REWORK.deathsServantSharedIcdMs;
      restore(enc,owner,NECROMANCER_REWORK.deathsServantSummonMp,'deaths-servant',actor.pos);
    }
  }
}

export function lanternDeath(enc: Encounter, actor: Combatant, attacker?: Combatant) {
  actor.lantern = undefined;
  if (actor.summon) {
    finishSummon(enc,actor,'killed');
    return;
  }
  for (const minion of enc.actors) {
    if (minion.summon?.owner===actor.id) finishSummon(enc,minion,'clear');
  }
  if (actor.sealOwner!==undefined || !enc.actors.some(a=>a.anim.id==='necromancer' && a.team!==actor.team && live(a))) return;
  world(enc).souls.push({at:{...actor.pos},team:actor.team,until:enc.timeMs+8000});
  // A summoned attacker cannot generate resources through allied passives.
  if (attacker?.summon) return;
  for (const necro of enc.actors) {
    if (necro.anim.id!=='necromancer' || necro.team===actor.team || !live(necro)
      || !necro.skillPower['necromancer-soul-collector'] || dist(necro.pos,actor.pos)>5) continue;
    const s=state(necro);
    if ((s.soulReady??0)>enc.timeMs || (s.fragments??0)>=5) continue;
    s.fragments=(s.fragments??0)+1;s.soulReady=enc.timeMs+1000;
    lanternFx(enc,'necromancer','soul-collector',actor.pos,{destination:necro.pos,travelMs:260});
    lanternFx(enc,'necromancer','soul-fragments',necro.pos,{actor:necro.id,replace:'souls',duration:1200});
  }
}

function raise(enc:Encounter,h:Hooks,actor:Combatant,focus:GridPoint) {
  const normal=enc.actors.filter(a=>a.summon?.owner===actor.id && live(a));
  const center=gridCenter(focus);
  const tiles=[center,...[-1,0,1].flatMap(x=>[-1,0,1].filter(y=>x||y).map(y=>({gx:center.gx+x,gy:center.gy+y})))];
  const spot=tiles.find(p=>dist(actor.pos,p)<=3 && isFloor(enc.room,cellOf(p)) && h.clear(enc,actor.pos,p)
    && !enc.actors.some(a=>live(a) && dist(a.pos,p)<.62));
  if (!spot) return;
  for (const old of normal.slice(0,Math.max(0,normal.length-1))) finishSummon(enc,old,'replaced');
  const s=state(actor);
  const deathguard = hasWeapon(actor, 'codex-of-the-fallen');
  const summonScale = Math.min(LANTERN_CAPS.raiseSkeletonPowerMul, actor.skillPower['necromancer-raise-skeleton'] ?? 1);
  const hpMul = (deathguard ? .32 : .25) * summonScale;
  const atkMul = (deathguard ? .42 : .35) * summonScale;
  const stats:CombatStats={...actor.stats,maxHp:Math.max(1,Math.round(actor.stats.maxHp*hpMul)),
    damage:actor.stats.magicAttack*atkMul,def:(actor.stats.def??0)*(deathguard ? .4 : .3),mdef:(actor.stats.mdef??0)*(deathguard ? .35 : .3),
    range:1,moveSpeed:actor.stats.moveSpeed*.9,maxMp:0,mpRegenPerSec:0,critChancePct:0,
    attackSpeedPct:0,castSpeedPct:0,hit:100,magicAttack:0,recoveryMs:1500-clipLengthMs(SKELETON_WARRIOR_ANIM.clips.attack),
    weaponAffixes:undefined,monsterCardPassives:undefined,weaponElement:'neutral',element:'undead'};
  const minion=h.summon(actor,(deathguard?'deathguard-':'skeleton-warrior-')+enc.nextEffectId++,spot,actor.facing,stats);
  minion.summon={owner:actor.id,ultimate:false,until:enc.timeMs+NECROMANCER_REWORK.raiseSkeletonDurationMs,power:1,deathguard:deathguard || undefined,hits:0};
  enc.actors.push(minion);
  lanternFx(enc,'necromancer','raise-skeleton',spot,{weaponId:deathguard ? actor.equippedWeaponId : undefined});
  if (active(s.empowerment, enc.timeMs)) lanternFx(enc, 'necromancer', 'undead-empowerment', spot,
    { actor: minion.id, duration: s.empowerment!.until - enc.timeMs });
}

export function summonAttack(enc:Encounter,h:Hooks,actor:Combatant,target:Combatant,attackId:number) {
  const info=actor.summon!;
  const owner=enc.actors.find(a=>a.id===info.owner);
  const maxRange = info.commander ? 1.65 : 1.18;
  if (!owner || !live(owner) || dist(actor.pos,target.pos)>maxRange || !h.clear(enc,actor.pos,target.pos)) return;
  const emp = !info.ultimate && active(owner.lantern?.empowerment,enc.timeMs) ? owner.lantern!.empowerment! : undefined;
  const buff=emp ? 1 + emp.dmgPct / 100 : 1;
  const fragPct = scaledFloat(3, owner.skillPower['necromancer-soul-collector'], LANTERN_CAPS.soulCollectorPerFragPct);
  const soul=info.ultimate ? info.power : 1 + (fragPct / 100) * (owner.lantern?.fragments??0);
  // Mythic Abyssal Commander: Abyssal Cleave every 4s replaces basic attack
  if (info.commander && (info.cleaveReady ?? 0) <= enc.timeMs) {
    info.cleaveReady = enc.timeMs + 4000;
    const cleaveDmg = owner.stats.magicAttack * .85 * buff * soul;
    lanternFx(enc, 'necromancer', 'abyssal-cleave', actor.pos, { weaponId: owner.equippedWeaponId });
    for (const e of area(enc, h, actor, actor.pos, 1.5)) {
      if (h.damage(enc, actor, undefined, attackId, e, cleaveDmg, false) && live(e)) {
        const cur = state(e).curse;
        if (!cur || cur.until < enc.timeMs + 2000) state(e).curse = { until: enc.timeMs + 2000, pct: Math.max(cur?.pct ?? 0, 10) };
      }
    }
    return;
  }
  const hit = h.damage(enc,actor,undefined,attackId,target,actor.stats.damage*buff*soul,false);
  // Soulbound Legion: every 3rd successful normal summon attack applies 1 Decay (2s shared ICD)
  if (hit && !info.ultimate && emp && live(target)) {
    const os = state(owner);
    os.legionSummonHits = (os.legionSummonHits ?? 0) + 1;
    if (os.legionSummonHits >= NECROMANCER_REWORK.legionSummonHitsPerDecay && (os.legionDecayReady ?? 0) <= enc.timeMs) {
      os.legionSummonHits = 0;
      os.legionDecayReady = enc.timeMs + NECROMANCER_REWORK.legionSummonDecayIcdMs;
      applyDecay(enc, owner, target, 1);
      enc.events.push({ t: enc.timeMs, type: 'necromancer-decay-tick', source: owner.id, target: target.id, stacks: target.lantern?.decay?.stacks ?? 1, at: { ...target.pos } });
    }
  }
  // Legendary Deathguard: every 3rd successful basic attack cleaves up to 2 extra enemies within 1 tile
  if (hit && info.deathguard) {
    info.hits = (info.hits ?? 0) + 1;
    if (info.hits % 3 === 0) {
      const cleaveDmg = owner.stats.magicAttack * .25 * buff * soul;
      let extra = 0;
      for (const e of area(enc, h, actor, actor.pos, 1)) {
        if (e === target) continue;
        h.damage(enc, actor, undefined, attackId, e, cleaveDmg, false);
        if (++extra >= 2) break;
      }
    }
  }
}

export function lanternDr(enc:Encounter,a:Combatant):number {
  const gardenField=enc.lantern?.fields.find(f=>f.id==='druid-garden-of-eden' && f.last>=enc.timeMs
    && f.actor.team===a.team && square(a.pos,f.at,5));
  const gardenMul = gardenField ? (gardenField.weaponId === 'everbloom-root-of-creation' ? .85 : .90) : 1;
  const empOwner=a.summon && !a.summon.ultimate ? enc.actors.find(o=>o.id===a.summon!.owner && active(o.lantern?.empowerment,enc.timeMs)) : undefined;
  const barkMul = 1 - lanternBarkDrPct(a,enc.timeMs) / 100;
  const empMul = empOwner ? 1 - empOwner.lantern!.empowerment!.drPct / 100 : 1;
  return barkMul*gardenMul*empMul;
}
export function summonHaste(enc:Encounter,a:Combatant):number {
  const empOwner = a.summon && !a.summon.ultimate ? enc.actors.find(o=>o.id===a.summon!.owner && active(o.lantern?.empowerment,enc.timeMs)) : undefined;
  return empOwner ? empOwner.lantern!.empowerment!.atkSpeedPct : 0;
}

function area(enc:Encounter,h:Hooks,actor:Combatant,at:GridPoint,radius:number,sized=false) {
  return opponents(enc,actor,h).filter(a=>(sized?square(a.pos,at,radius):dist(a.pos,at)<=radius)
    && h.clear(enc,at,a.pos));
}

const PROJECTILES: Record<string,string> = {
  'nature-bolt':'nature-bolt','rejuvenation':'rejuvenation-stream','entangling-roots':'roots-pulse','bloom':'bloom-seed',
  'soul-bolt':'soul-bolt','soul-curse':'soul-curse-stream','ice-shard':'ice-shard',
  'frost-lance':'frost-lance','frozen-ground':'frozen-ground-pulse',
};

export function releaseLantern(enc:Encounter,h:Hooks,actor:Combatant,target:Combatant,attack:AttackInProgress,
  socket?:{x:number;y:number}) {
  const cls=actor.anim.id as LanternClass;
  const id=attack.skillId??actor.basicSkillId!;
  const action=lanternAction(cls,id);
  const damage=actor.stats.magicAttack*(actor.skillPower[id]??1)*SKILL_COMBAT_BY_ID[id].damage.matkMul;
  const start={...actor.pos};
  if (id === DREAD_SKULL && attack.dreadSkull) {
    const { origin, facing } = attack.dreadSkull;
    const end = dreadSkullDestination(enc.room, origin, facing);
    const duration = Math.max(1, dist(origin, end) * 1000 / DREAD_SKULL_COMBAT.speed.projectileSpeed);
    const soul = state(actor);
    const empoweredDamage = damage * (1 + .04 * Math.min(5, soul.fragments ?? 0));
    soul.fragments = 0;
    world(enc).flights.push({ actor, id, attackId: attack.id, start: origin, end,
      from: enc.timeMs, until: enc.timeMs + duration, damage: empoweredDamage, hit: new Set(), position: origin });
    for (const effect of ['dread-skull-flight', 'dread-skull-field']) {
      lanternFx(enc, 'necromancer', effect, origin, { facing, destination: end, travelMs: duration });
    }
    return;
  }
  let at=attack.lanternCenter??target.pos;
  if (action==='raise-skeleton') at=dist(actor.pos,target.pos)<=3?target.pos:actor.pos;
  if (action==='frost-lance') {
    const len=dist(start,at)||1;
    const dir={gx:(at.gx-start.gx)/len,gy:(at.gy-start.gy)/len};
    let end=start;
    for(let i=1;i<=20;i++){
      const next={gx:start.gx+dir.gx*i/4,gy:start.gy+dir.gy*i/4};
      if (!h.clear(enc,start,next)) break;
      end=next;
    }
    at=end;
  }
  const projectile = id === WITHERING_BRAND ? undefined : PROJECTILES[action];
  if (projectile) {
    const travelsToActor=['nature-bolt','soul-bolt','ice-shard','rejuvenation','soul-curse'].includes(action);
    const duration=Math.max(70,1000*dist(start,at)/(action==='frost-lance'?12:8));
    const flight:Flight={actor,id,attackId:attack.id,start,end:{...at},target:travelsToActor?target:undefined, primary: action==='frost-lance' && !attack.fieldAim ? target.id : undefined,
      from:enc.timeMs,until:enc.timeMs+duration,damage,hit:new Set()};
    world(enc).flights.push(flight);
    lanternFx(enc,cls,projectile,start,{actor:actor.id,socket,destination:at,travelMs:duration,
      target:travelsToActor?target.id:undefined,groundDestination:action==='bloom' || action==='frozen-ground'});
    return;
  }
  resolve(enc,h,actor,target,at,id,attack.id,damage,!!attack.fieldAim);
}

function resolve(enc:Encounter,h:Hooks,actor:Combatant,target:Combatant,at:GridPoint,id:string,attackId:number,damage:number,manualGround=false) {
  const cls=actor.anim.id as LanternClass;
  const action=lanternAction(cls,id);
  const now=enc.timeMs;
  const s=state(actor);
  const hit=(victim:Combatant,d=damage)=>deal(enc,h,actor,id,attackId,victim,d);
  const fx=(effect:string,p=at,extra:Omit<Partial<LanternFx>,'type'|'t'|'effect'|'classId'|'at'>={})=>lanternFx(enc,cls,effect,p,extra);
  const field=(length:number, followed?:Combatant)=>world(enc).fields.push({
    actor,id,at:gridCenter(at),attackId,next:now+1000,last:now+length,damage,target:followed,inside:new Map(),frozen:new Set(),
  });
  const matk=actor.stats.magicAttack*(actor.skillPower[id]??1);
  if (id === WITHERING_BRAND) {
    const center = { ...target.pos };
    const victims = area(enc, h, actor, center, NECROMANCER_REWORK.brandRadius);
    const dmg = matk * NECROMANCER_REWORK.brandMatkMul;
    for (const e of victims) {
      if (hit(e, dmg) && live(e)) {
        applyDecay(enc, actor, e, NECROMANCER_REWORK.brandDecayStacks);
        const pct = e.boss !== null ? NECROMANCER_REWORK.brandBossMdefCutPct : NECROMANCER_REWORK.brandMdefCutPct;
        state(e).curse = { until: now + NECROMANCER_REWORK.brandDurationMs, pct, healCutPct: NECROMANCER_REWORK.brandHealCutPct };
      }
    }
    enc.events.push({ t: now, type: 'withering-brand-cast', source: actor.id, center, targets: victims.map((v) => v.id) });
    return;
  }
  if (id === GRAVEBIND_FIELD) {
    const center = gridCenter(at);
    const dmg = matk * NECROMANCER_REWORK.gravebindMatkMul;
    for (const e of area(enc, h, actor, center, NECROMANCER_REWORK.gravebindRadius)) {
      hit(e, dmg);
    }
    const durMul = actor.equippedWeaponId === 'testament-of-bones' ? 1.25 : 1;
    const untilMs = now + Math.round(NECROMANCER_REWORK.gravebindDurationMs * durMul);
    world(enc).fields.push({
      actor, id, at: center, attackId, next: now + 999999, last: untilMs,
      damage: 0, inside: new Map(), frozen: new Set(), decayApplied: new Map(),
      radius: NECROMANCER_REWORK.gravebindRadius,
    });
    enc.events.push({ t: now, type: 'gravebind-field-spawn', id: enc.nextEffectId++, source: actor.id, center, untilMs });
    return;
  }
  if (id === SOULBOUND_LEGION) {
    const frags = s.fragments ?? 0;
    const empowered = frags >= NECROMANCER_REWORK.legionEmpowerCost;
    if (empowered) s.fragments = frags - NECROMANCER_REWORK.legionEmpowerCost;
    const untilMs = now + NECROMANCER_REWORK.legionDurationMs;
    s.empowerment = {
      until: untilMs,
      dmgPct: empowered ? NECROMANCER_REWORK.legionEmpoweredDmgPct : NECROMANCER_REWORK.legionNormalDmgPct,
      atkSpeedPct: empowered ? NECROMANCER_REWORK.legionEmpoweredAspdPct : NECROMANCER_REWORK.legionNormalAspdPct,
      drPct: NECROMANCER_REWORK.legionDrPct,
    };
    enc.events.push({ t: now, type: 'soulbound-legion-cast', actor: actor.id, untilMs, empowered, fragmentsLeft: s.fragments ?? 0 });
    for (const a of enc.actors) {
      if (a.summon?.owner === actor.id && live(a)) {
        fx('undead-empowerment-stream', actor.pos, { destination: a.pos, travelMs: 230 });
      }
    }
    return;
  }
  switch(action) {
    case 'nature-bolt': case 'soul-bolt': case 'ice-shard':
      if (live(target)) {
        fx(action+'-impact',target.pos,{actor:target.id});
        const landed=hit(target);
        if (action==='soul-bolt' && landed && live(target)) {
          s.soulBoltHits = (s.soulBoltHits ?? 0) + 1;
          if (s.soulBoltHits % NECROMANCER_REWORK.soulBoltsPerDecay === 0) {
            applyDecay(enc, actor, target, 1);
          }
        }
        if (action==='ice-shard' && landed && live(target)) {
          s.shardHits=(s.shardHits??0)+1;
          if (s.shardHits%2===0) addChill(enc,actor,target,1);
        }
      }
      break;
    case 'rejuvenation':
      heal(enc,actor,target,matk*.6,id);
      world(enc).fields=world(enc).fields.filter(f=>f.id!==id || f.target!==target);
      field(6000,target);
      fx('rejuvenation-flower',target.pos,{actor:target.id,replace:id,duration:6000});
      break;
    case 'entangling-roots': case 'bone-prison': {
      const r = action === 'bone-prison' ? NECROMANCER_REWORK.bonePrisonRadius : 1;
      const rootMs = action === 'bone-prison' ? NECROMANCER_REWORK.bonePrisonRootMs : 1500;
      const primaryIds = new Set<string>();
      for (const e of area(enc,h,actor,at,r)) {
        primaryIds.add(e.id);
        const landed = hit(e);
        root(enc,actor,e,rootMs,action);
        if (action === 'bone-prison' && landed && live(e)) {
          applyDecay(enc, actor, e, NECROMANCER_REWORK.bonePrisonDecayStacks);
        }
      }
      if (action === 'entangling-roots' && hasWeapon(actor, 'heart-of-yggdrasil')) {
        const extra = area(enc, h, actor, at, r + 2)
          .filter((e) => !primaryIds.has(e.id))
          .slice(0, 3);
        for (const e of extra) {
          hit(e, Math.max(1, Math.round(damage * 0.25)));
          root(enc, actor, e, 1500, action);
          enc.events.push({ type: 'lantern-fx', t: now, classId: 'druid', effect: 'entangling-roots', at: { ...e.pos }, actor: e.id });
        }
      }
      break;
    }
    case 'bloom': {
      const stacks=s.growth??0;
      s.growth=0;
      if(stacks) fx('growth-consume');
      const eternal = hasWeapon(actor, 'heart-of-yggdrasil');
      fx(action,gridCenter(at), eternal ? { duration: 3000, weaponId: actor.equippedWeaponId } : {});
      for(const a of party(enc,actor)) if(square(a.pos,at,3)) heal(enc,actor,a,matk*(1.3+.2*stacks),id);
      if (eternal) {
        world(enc).fields.push({
          actor, id, at: gridCenter(at), attackId, next: now + 1000, last: now + 3000,
          damage: matk * .2, inside: new Map(), frozen: new Set(), weaponId: actor.equippedWeaponId, noResource: true,
        });
      }
      break;
    }
    case 'barkskin': {
      const p = actor.skillPower[id];
      const dur = hasWeapon(actor, 'ancient-oak') ? Math.round(5000 * 1.25) : 5000;
      state(target).bark = {
        until: now + dur,
        drPct: scaledPct(18, p, LANTERN_CAPS.barkskinDrPct),
        healRecvPct: scaledPct(10, p, LANTERN_CAPS.barkskinHealRecvPct),
      };
      fx(action,target.pos,{actor:target.id,replace:id,duration:dur});
      break;
    }
    case 'natures-blessing': {
      const p = actor.skillPower[id];
      s.blessing = {
        until: now + 8000,
        healPct: scaledPct(20, p, LANTERN_CAPS.blessingHealPct),
        castSpeedPct: scaledPct(15, p, LANTERN_CAPS.blessingCastSpeedPct),
        mpReducePct: scaledPct(10, p, LANTERN_CAPS.blessingMpReducePct),
      };
      fx(action,actor.pos,{actor:actor.id,replace:id,duration:8000});
      break;
    }
    case 'frozen-heart': {
      const p = actor.skillPower[id];
      s.frozenHeart = {
        until: now + 8000,
        iceDmgPct: scaledPct(15, p, LANTERN_CAPS.frozenHeartIceDmgPct),
        castSpeedPct: scaledPct(20, p, LANTERN_CAPS.frozenHeartCastSpeedPct),
        critPct: scaledPct(8, p, LANTERN_CAPS.frozenHeartCritPct),
      };
      fx(action,actor.pos,{actor:actor.id,replace:id,duration:8000});
      break;
    }
    case 'garden-of-eden': case 'absolute-zero': case 'frozen-ground': {
      const length=action==='frozen-ground'?5000:8000;
      const sanctuary = action === 'garden-of-eden' && hasWeapon(actor, 'everbloom-root-of-creation');
      const eternalWinter = action === 'absolute-zero' && hasWeapon(actor, 'borealis-heart-of-eternal-winter');
      const tickDamage = sanctuary ? matk * .45 : eternalWinter ? matk * .60 : damage;
      const wId = (sanctuary || eternalWinter) ? actor.equippedWeaponId : undefined;
      world(enc).fields.push({
        actor, id, at: gridCenter(at), attackId, next: now + 1000, last: now + length,
        damage: tickDamage, inside: new Map(), frozen: new Set(), weaponId: wId,
      });
      if (sanctuary) {
        fx('sanctuary-seed-orbit', actor.pos, { actor: actor.id, duration: 900, weaponId: wId });
        for (const ally of party(enc, actor)) {
          if (!square(ally.pos, at, 5)) continue;
          const amount = radianceShieldAmount(actor, ally, Math.max(1, Math.round(ally.stats.maxHp * .06)));
          const untilMs = now + 5000;
          const current = ally.shield;
          ally.shield = { amount: Math.max(ally.shield?.amount ?? 0, amount), untilMs, skillId: id };
          enc.events.push({ t: now, type: 'shield', source: actor.id, target: ally.id, skillId: id, amount, untilMs });
          if (!current || current.untilMs <= now || amount > current.amount || untilMs > current.untilMs) {
            tryRadiance(enc, actor, ally);
          }
        }
      }
      fx(action,gridCenter(at),{duration:length, weaponId: wId});
      break;
    }
    case 'raise-skeleton':
      raise(enc,h,actor,at);
      break;
    case 'corpse-explosion': {
      const all=world(enc).souls;
      const soul=all.filter(v=>(!manualGround || dist(gridCenter(v.at),at)<1e-6) && v.team!==actor.team && v.until>now && dist(actor.pos,v.at)<=5 && h.clear(enc,actor.pos,v.at))
        .sort((a,b)=>dist(a.at,at)-dist(b.at,at))[0];
      const center=gridCenter(soul?.at??at);
      if(soul) all.splice(all.indexOf(soul),1);
      fx(action,center);
      const baseDmg = soul ? damage : matk * NECROMANCER_REWORK.corpseExplosionFallbackMatkMul;
      for(const e of area(enc,h,actor,center,3,true)) {
        const decayStacks = getDecayStacks(e, actor.id, now);
        const decayBonus = Math.min(
          NECROMANCER_REWORK.corpseExplosionDecayBonusCap,
          decayStacks * NECROMANCER_REWORK.corpseExplosionDecayBonusPerStack,
        ) * actor.stats.magicAttack;
        hit(e, baseDmg + decayBonus);
      }
      break;
    }
    case 'soul-curse':
      if (live(target)) {
        hit(target);
        if (!live(target)) break;
        const pct = target.boss !== null
          ? scaledPct(10, actor.skillPower[id], LANTERN_CAPS.soulCurseBossMdefPct)
          : scaledPct(15, actor.skillPower[id], LANTERN_CAPS.soulCurseMdefPct);
        state(target).curse={until:now+5000,pct};
        fx(action,target.pos,{actor:target.id,replace:id,duration:5000});
      }
      break;
    case 'undead-empowerment': {
      const p = actor.skillPower[id];
      s.empowerment = {
        until: now + 6000,
        dmgPct: scaledPct(20, p, LANTERN_CAPS.empowermentDmgPct),
        atkSpeedPct: scaledPct(15, p, LANTERN_CAPS.empowermentAtkSpeedPct),
        drPct: scaledPct(10, p, LANTERN_CAPS.empowermentDrPct),
      };
      for(const a of enc.actors) if(a.summon?.owner===actor.id && live(a)) {
        fx('undead-empowerment-stream',actor.pos,{destination:a.pos,travelMs:230});
        fx(action,a.pos,{actor:a.id,replace:id,duration:6000});
      }
      break;
    }
    case 'ice-prison': {
      const wasFrostbitten = getChillStacks(target, actor.id, now) >= 5;
      if (hit(target) && live(target)) {
        addChill(enc,actor,target,2);
        const baseFreezeMs = wasFrostbitten ? 2000 : 1500;
        const freezeMs = hasWeapon(actor, 'snowveil') ? Math.round(baseFreezeMs * 1.2) : baseFreezeMs;
        const length = target.boss !== null ? 3000 : freezeMs;
        if (target.boss !== null) applyBossPrisonSlow(target, now + 3000);
        else if (!h.freeze(enc, actor.id, target, freezeMs, id)) break;
        fx(action,target.pos,{actor:target.id,replace:id,duration:length});
        enc.events.push({type:'lantern-fx',t:now,delayMs:length,classId:'cryomancer',effect:'ice-prison-break',
          at:{...target.pos},actor:target.id});
      }
      break;
    }
    case 'glacial-burst': {
      const c=target.lantern?.chill?.[actor.id];
      const count=active(c,now)?c!.count:0;
      if(target.lantern?.chill) delete target.lantern.chill[actor.id];
      const rupture = hasWeapon(actor, 'shard-of-permafrost');
      fx(action,at, rupture ? { weaponId: actor.equippedWeaponId } : {});
      const primaryDmg = damage + actor.stats.magicAttack * 0.25 * count;
      const primaryLanded = live(target) && hit(target, primaryDmg);
      if (primaryLanded && count >= 3) triggerColdEfficiency(enc, actor, target.pos);
      for (const e of area(enc,h,actor,at,1.5)) if(e!==target && hit(e,matk*.80)) addChill(enc,actor,e,1);
      if (rupture) {
        (enc.pendingPermafrostShatters ??= []).push({
          source: actor.id,
          attackId,
          center: { ...at },
          radius: 1.5,
          dueMs: now + 400,
          baseDamage: primaryDmg,
        });
      }
      break;
    }
  }
}

export function stepLantern(enc:Encounter,h:Hooks) {
  const now=enc.timeMs;
  for (const a of enc.actors) {
    if (!a.summon) continue;
    if (a.summon.retired) {
      if(a.state==='dead' && a.stateMs>=clipLengthMs(a.anim.clips.death)) a.state='gone';
    } else if (a.summon.until<=now) finishSummon(enc,a,'expired');
  }
  for (let i = enc.actors.length - 1; i >= 0; i--) {
    const a = enc.actors[i];
    if (a.summon && a.state === 'gone') enc.actors.splice(i, 1);
  }
  // Decay DoT ticks per Necromancer owner (Shadow magic, non-crit, no secondary procs)
  for (const a of enc.actors) {
    if (!live(a) || !a.lantern?.decays) continue;
    for (const [ownerId, d] of Object.entries(a.lantern.decays)) {
      if (now >= d.until) {
        delete a.lantern.decays[ownerId];
        continue;
      }
      while (now + 1e-6 >= d.nextTick && d.nextTick <= d.until) {
        const dmg = Math.max(1, Math.round(d.matk * NECROMANCER_REWORK.decayMatkPerStack * d.stacks));
        h.decayDamage?.(enc, d.sourceId, a, dmg);
        enc.events.push({ t: now, type: 'necromancer-decay-tick', source: d.sourceId, target: a.id, stacks: d.stacks, at: { ...a.pos } });
        // Death's Servant: restore 4 MP every 5s when a 5-stack Decay target takes Decay damage (shared 4s ICD)
        if (d.stacks >= NECROMANCER_REWORK.decayMaxStacks) {
          const owner = enc.actors.find((o) => o.id === d.sourceId);
          if (owner && live(owner) && owner.skillPower['necromancer-deaths-servant']) {
            const os = state(owner);
            if ((os.decayManaReady ?? 0) <= now && (os.summonManaReady ?? 0) <= now) {
              os.decayManaReady = now + NECROMANCER_REWORK.deathsServantDecayIntervalMs;
              os.summonManaReady = now + NECROMANCER_REWORK.deathsServantSharedIcdMs;
              restore(enc, owner, NECROMANCER_REWORK.deathsServantDecayMp, 'deaths-servant', a.pos);
            }
          }
        }
        d.nextTick += NECROMANCER_REWORK.decayTickMs;
        if (!live(a)) break;
      }
      if (!live(a)) break;
    }
    if (a.lantern) syncPrimaryDecay(a.lantern, now);
  }
  // Soul Collector enhancement: +1 Soul Fragment every 6s while >=1 living enemy has 5 owner-applied Decay stacks (global limit 1/interval)
  for (const necro of enc.actors) {
    if (necro.anim.id !== 'necromancer' || !live(necro) || !necro.skillPower['necromancer-soul-collector']) continue;
    const hasFiveStack = enc.actors.some((e) => {
      if (!live(e) || e.team === necro.team) return false;
      const d = e.lantern?.decays?.[necro.id];
      return !!d && d.stacks >= NECROMANCER_REWORK.soulCollectorDecayRequiredStacks && d.until > now;
    });
    const ns = state(necro);
    if (!hasFiveStack) {
      ns.decayFragmentReady = 0;
    } else if (!ns.decayFragmentReady) {
      ns.decayFragmentReady = now + NECROMANCER_REWORK.soulCollectorDecayIntervalMs;
    } else if (now + 1e-6 >= ns.decayFragmentReady) {
      ns.decayFragmentReady = now + NECROMANCER_REWORK.soulCollectorDecayIntervalMs;
      if ((ns.fragments ?? 0) < NECROMANCER_REWORK.soulCollectorMaxFragments) {
        ns.fragments = (ns.fragments ?? 0) + 1;
        lanternFx(enc, 'necromancer', 'soul-fragments', necro.pos, { actor: necro.id, replace: 'souls', duration: 1200 });
      }
    }
  }
  const w=enc.lantern;
  if (!w) return;
  w.souls=w.souls.filter(s=>s.until>now);
  w.flights=w.flights.filter(p=>{
    if (p.id === DREAD_SKULL) {
      if (enc.winner || enc.waveClearedAt !== null) return false;
      const ratio = Math.min(1, (now - p.from) / (p.until - p.from));
      const next = { gx: p.start.gx + (p.end.gx - p.start.gx) * ratio,
        gy: p.start.gy + (p.end.gy - p.start.gy) * ratio };
      for (const enemy of opponents(enc, p.actor, h)) {
        if (p.hit.has(enemy.id)) continue;
        const contact = dreadSkullContact(p.position ?? p.start, next, enemy.pos);
        if (!contact || !h.clear(enc, contact, enemy.pos)) continue;
        p.hit.add(enemy.id);
        const hp = enemy.hp;
        if (deal(enc, h, p.actor, p.id, p.attackId, enemy, p.damage) && enemy.hp < hp) {
          const { slowPct, slowMs } = DREAD_SKULL_COMBAT.extra;
          if (live(enemy)) {
            slow(enemy, DREAD_SKULL + ':' + p.actor.id, slowPct, now + slowMs);
            lanternFx(enc, 'necromancer', 'dread-skull-slow', enemy.pos,
              { actor: enemy.id, duration: slowMs, replace: 'dread-skull-slow' });
          }
          lanternFx(enc, 'necromancer', 'dread-skull-contact', enemy.pos);
        }
      }
      p.position = next;
      if (ratio === 1) lanternFx(enc, 'necromancer', 'dread-skull-dissipate', p.end);
      return ratio < 1;
    }
    if(!live(p.actor) || p.target&&!live(p.target)) return false;
    if(p.id==='cryomancer-frost-lance'){
      const total=dist(p.start,p.end)||1e-6;
      const dx=(p.end.gx-p.start.gx)/total,dy=(p.end.gy-p.start.gy)/total;
      const current=total*Math.min(1,(now-p.from)/(p.until-p.from));
      const aim=opponents(enc,p.actor,h).map(a=>{
        const x=a.pos.gx-p.start.gx,y=a.pos.gy-p.start.gy;
        return {a,along:x*dx+y*dy,off:Math.abs(-x*dy+y*dx)};
      }).filter(v=>v.along>=0 && v.along<=current && v.off<=.4 && !p.hit.has(v.a.id))
        .sort((a,b)=>a.along-b.along);
      for(const {a} of aim){
        const count=p.hit.size;
        const primary = p.primary ? a.id === p.primary : count === 0;
        if (count >= 4) break;
        if (!primary && count === 3 && p.primary && !p.hit.has(p.primary) &&
          opponents(enc,p.actor,h).some(candidate => candidate.id === p.primary)) continue;
        p.hit.add(a.id);
        if(deal(enc,h,p.actor,p.id,p.attackId,a,p.damage*(primary ? 1 : 1.25/1.80))) addChill(enc,p.actor,a,2);
        lanternFx(enc,'cryomancer','frost-lance-impact',a.pos,{actor:a.id});
      }
      if(now+1e-6>=p.until) lanternFx(enc,'cryomancer','frost-lance-impact',p.end);
      return now+1e-6<p.until;
    }
    if(now+1e-6<p.until) return true;
    if(!p.target || h.clear(enc,p.start,p.target.pos)) {
      resolve(enc,h,p.actor,p.target??p.actor,p.target?.pos??p.end,p.id,p.attackId,p.damage);
    }
    return false;
  });
  if (w.aftershocks?.length) {
    w.aftershocks = w.aftershocks.filter((as) => {
      if (!live(as.actor)) return false;
      if (now + 1e-6 < as.atMs) return true;
      lanternFx(enc, 'cryomancer', 'frost-aftershock', as.at, { weaponId: as.weaponId });
      for (const e of area(enc, h, as.actor, as.at, 1.5)) {
        if (deal(enc, h, as.actor, as.id, as.attackId, e, as.damage) && live(e)) {
          slow(e, 'frost-aftershock', e.boss !== null ? 10 : 20, now + 2000);
        }
      }
      return false;
    });
  }
  w.fields=w.fields.filter(f=>{
    if(!live(f.actor) || (f.target && !live(f.target))) return false;
    if (f.id === GRAVEBIND_FIELD) {
      const enemies = area(enc, h, f.actor, f.at, f.radius ?? NECROMANCER_REWORK.gravebindRadius);
      const was = [...f.inside.keys()];
      for (const id of was) if (!enemies.some((a) => a.id === id)) f.inside.delete(id);
      const applied = (f.decayApplied ??= new Map());
      for (const a of enemies) {
        if (!f.inside.has(a.id)) f.inside.set(a.id, now);
        const slowPct = a.boss !== null ? NECROMANCER_REWORK.gravebindBossSlowPct : NECROMANCER_REWORK.gravebindSlowPct;
        slow(a, f.id, slowPct, Math.min(f.last, now + 45));
        state(a).gravebindWeaken = { until: Math.min(f.last, now + 45) };
        const count = applied.get(a.id) ?? 0;
        if (count === 0) {
          applyDecay(enc, f.actor, a, 1);
          applied.set(a.id, 1);
        } else if (count < NECROMANCER_REWORK.gravebindMaxDecayPerField && now - f.inside.get(a.id)! >= NECROMANCER_REWORK.gravebindSecondDecayMs) {
          applyDecay(enc, f.actor, a, 1);
          applied.set(a.id, count + 1);
        }
      }
      return now + 1e-6 < f.last;
    }
    const size=f.id==='cryomancer-frozen-ground' || f.id==='druid-bloom' ? 3 : 5;
    const isHealField = f.id === 'druid-garden-of-eden' || f.id === 'druid-bloom';
    const fieldTargets=f.target?[f.target]:isHealField?
      party(enc,f.actor).filter(a=>square(a.pos,f.at,size)):area(enc,h,f.actor,f.at,size,true);
    if(!f.target && f.id !== 'druid-bloom') {
      const enemies=f.id==='druid-garden-of-eden'?area(enc,h,f.actor,f.at,5,true):fieldTargets;
      const was=[...f.inside.keys()];
      for(const id of was) if(!enemies.some(a=>a.id===id)) f.inside.delete(id);
      const eternalWinter = f.id === 'cryomancer-absolute-zero' && f.weaponId === 'borealis-heart-of-eternal-winter';
      for(const a of enemies) {
        if(!f.inside.has(a.id)) f.inside.set(a.id,now);
        const pct=f.id==='cryomancer-absolute-zero'
          ? (eternalWinter ? (a.boss!==null?20:40) : (a.boss!==null?15:35))
          : a.boss!==null?10:30;
        slow(a,f.id,pct,Math.min(f.last,now+45));
        if(f.id==='cryomancer-absolute-zero' && a.boss===null && now-f.inside.get(a.id)!>=3000 &&
          !f.frozen.has(a.id) && h.freeze(enc,f.actor.id,a,1000,f.id)) {
          f.frozen.add(a.id);
          lanternFx(enc,'cryomancer','ice-prison',a.pos,{actor:a.id,duration:1000});
        }
      }
    }
    while(f.next<=f.last && now+1e-6>=f.next) {
      for(const a of fieldTargets) {
        if(f.id.startsWith('druid-')) {
          heal(enc,f.actor,a,f.target?f.actor.stats.magicAttack*.35*(f.actor.skillPower[f.id]??1):f.damage,f.id,!!f.noResource);
          lanternFx(enc,'druid','garden-heal-tick',a.pos,{actor:a.id});
        } else {
          if(deal(enc,h,f.actor,f.id,f.attackId,a,f.damage)) addChill(enc,f.actor,a,1);
          if(f.id==='cryomancer-absolute-zero') lanternFx(enc,'cryomancer','absolute-zero-tick',a.pos);
        }
      }
      f.next+=1000;
    }
    if (now + 1e-6 >= f.last) {
      if (f.id === 'cryomancer-absolute-zero' && f.weaponId === 'borealis-heart-of-eternal-winter') {
        const collapseDmg = f.actor.stats.magicAttack * (f.actor.skillPower[f.id] ?? 1) * 1.20;
        lanternFx(enc, 'cryomancer', 'glacial-collapse', f.at, { weaponId: f.weaponId });
        for (const a of area(enc, h, f.actor, f.at, 5, true)) {
          if (deal(enc, h, f.actor, f.id, f.attackId, a, collapseDmg)) addChill(enc, f.actor, a, 2);
        }
      }
      return false;
    }
    return true;
  });
}

export function clearLantern(enc:Encounter) {
  enc.lantern=undefined;
  for(const a of enc.actors){
    a.lantern=undefined;
    if(a.summon) finishSummon(enc,a,'clear');
  }
}
