import type { Element } from '../elements';
import { deathsCurseHealMultiplier } from '../lastReaping';
import { deepWoundHealMultiplier } from '../thousandCuts';
import { receivedHealing } from '../statusEffects';
import type { Combatant, Encounter } from '../encounter';
import { cellKey } from '../room';
import {
  inSoulBurst, SOUL_BURSTS, SOUL_BURST_CHARGE_MS, SOUL_BURST_COOLDOWN,
  SOUL_BURST_DURATION, SOUL_BURST_HITS, soulBurstCells, type SoulBurstCast, type SoulBurstClass,
} from './catalog';

interface Hooks {
  element: (source: Combatant) => Element;
  enemy: (source: Combatant, target: Combatant) => boolean;
  hit: (source: Combatant, target: Combatant, cast: SoulBurstCast, damage: number, final: boolean) => number;
  stun: (target: Combatant, duration: number) => void;
  freeze: (source: Combatant, target: Combatant) => void;
  chance: (pct: number) => boolean;
  heal: (source: Combatant, target: Combatant, amount: number, cap?: number) => number;
  shield: (source: Combatant, target: Combatant, amount: number) => void;
  startPose: (source: Combatant) => void;
}

export const soulAlive = (actor: Combatant) =>
  actor.hp > 0 && actor.state !== 'dead' && actor.state !== 'gone' && actor.state !== 'leaving' && !actor.exitPath;

export function soulBurstReady(enc: Encounter, actor: Combatant): boolean {
  const state = actor.soulBurst;
  return !!state && state.energy >= 100 && enc.timeMs + 1e-6 >= state.readyAt && !state.cast
    && soulAlive(actor) && enc.winner === null && enc.waveClearedAt === null;
}

export function soulDomain(
  enc: Encounter, actor: Combatant, classId: SoulBurstClass, friendly: boolean,
): boolean {
  return enc.soulBurstCasters?.some((source) => {
    const cast = source.soulBurst?.cast;
    return cast?.classId === classId && soulAlive(source) && (source.team === actor.team) === friendly
      && enc.actors.includes(source) && inSoulBurst(cast, actor.pos);
  }) ?? false;
}

export function soulHealing(enc: Encounter, target: Combatant, amount: number, applyHealingBuffs = true): number {
  const healed = applyHealingBuffs ? receivedHealing(target, amount, enc.timeMs) : amount;
  const domainMul = soulDomain(enc, target, 'alchemist', false) ? 0.6 : 1;
  const brandHealMul = target.lantern?.curse && target.lantern.curse.until > enc.timeMs && target.lantern.curse.healCutPct
    ? 1 - target.lantern.curse.healCutPct / 100 : 1;
  const antiHealMul = Math.min(
    deathsCurseHealMultiplier(target.deathsCurseUntilMs, enc.timeMs),
    deepWoundHealMultiplier(target.deepWoundUntilMs, enc.timeMs),
    brandHealMul,
  );
  return domainMul === 1 && antiHealMul === 1 ? healed : Math.round(healed * domainMul * antiHealMul);
}

export function soulSlow(enc: Encounter, actor: Combatant): number {
  if (actor.soulBurst?.cast || actor.boss) return 0;
  if (soulDomain(enc, actor, 'cryomancer', false)) return 0.5;
  if (soulDomain(enc, actor, 'druid', false)) return 0.4;
  if (soulDomain(enc, actor, 'ninja', false)) return 0.3;
  return soulDomain(enc, actor, 'archer', false) ? 0.25 : 0;
}

function cleanse(ally: Combatant, time: number): void {
  if ((ally.freezeUntilMs ?? 0) > time) {
    ally.freezeUntilMs = null;
    ally.freezeSkillId = undefined;
  } else if ((ally.stunUntilMs ?? 0) > time) ally.stunUntilMs = null;
  else if ((ally.newSkillStatus?.sleepUntil ?? 0) > time) ally.newSkillStatus!.sleepUntil = 0;
  else if (ally.enchantBurn) ally.enchantBurn = undefined;
  else if (ally.soulBurstDot?.size) {
    const first = ally.soulBurstDot.keys().next();
    if (!first.done) ally.soulBurstDot.delete(first.value);
  }
  else if (ally.poison) ally.poison = null;
  else if (ally.bleed) ally.bleed = null;
  else if (ally.ultimateBleed) ally.ultimateBleed = null;
  else if (ally.enchantFrost) ally.enchantFrost = undefined;
  else if (ally.runicSlow) ally.runicSlow = undefined;
  else if (ally.discordDebuff) ally.discordDebuff = null;
  else if (ally.miasmaDebuff) ally.miasmaDebuff = undefined;
}

function pulse(enc: Encounter, hooks: Hooks, source: Combatant, cast: SoulBurstCast, index: number): void {
  const kind = cast.classId;
  const def = SOUL_BURSTS[kind];
  const final = index === SOUL_BURST_HITS.length - 1;
  const base = cast.attack * def.attackWeight + cast.magicAttack * (1 - def.attackWeight);
  const power = def.coefficients[final ? 2 : index < 6 ? 0 : 1] / 100;
  for (const target of enc.actors) {
    if (!soulAlive(source)) break;
    if (!soulAlive(target) || !inSoulBurst(cast, target.pos)) continue;
    if (!hooks.enemy(source, target)) {
      if (target.team === source.team && target.sealOwner === undefined && (kind === 'priest' || kind === 'druid')) {
        hooks.heal(source, target, cast.magicAttack * (kind === 'priest' ? 0.3 : 0.2));
      }
      continue;
    }
    const execute = kind === 'reaper' && target.hp < target.stats.maxHp * 0.3 ? 1.25 : 1;
    const lost = hooks.hit(source, target, cast, base * power * execute, final);
    if (kind === 'reaper' && soulAlive(source)) {
      const cap = source.stats.maxHp * 0.3;
      cast.healed += hooks.heal(source, source, lost * 0.08, Math.floor(cap - cast.healed));
    }
    if (!soulAlive(target)) continue;
    if (kind === 'merchant' && hooks.chance(15)) hooks.stun(target, 500);
    if (kind === 'brawler' && final) hooks.stun(target, 1000);
    if (kind === 'cryomancer') {
      const old = cast.frost.get(target.id) ?? 0;
      if (old < 5) {
        cast.frost.set(target.id, old + 1);
        if (old === 4) hooks.freeze(source, target);
      }
    }
    if (lost <= 0 || (kind !== 'rogue' && kind !== 'dragoon' && kind !== 'alchemist')) continue;
    const previous = target.soulBurstDot?.get(kind);
    const active = previous && previous.untilMs >= enc.timeMs ? previous : undefined;
    const stacks = kind === 'rogue' ? Math.min(3, (active?.stacks ?? 0) + 1) : 1;
    const damage = Math.max(active?.damage ?? 0, Math.round(base * (kind === 'rogue' ? 0.06 : 0.1) * stacks));
    (target.soulBurstDot ??= new Map()).set(kind, {
      source: source.id, damage, stacks, untilMs: enc.timeMs + 3000,
      nextTickMs: active?.nextTickMs ?? enc.timeMs + 1000,
    });
  }
}

export interface SoulBurstDot {
  source: string;
  damage: number;
  stacks: number;
  untilMs: number;
  nextTickMs: number;
}

export function clearSoulBursts(enc: Encounter): void {
  for (const actor of enc.actors) {
    if (actor.soulBurst) {
      actor.soulBurst.cast = undefined;
      actor.soulBurst.queued = false;
    }
    actor.soulBurstDot = undefined;
    if (actor.shield?.soulBurstSource) actor.shield = null;
  }
  enc.soulBurstCasters = undefined;
}

export function stepSoulBursts(enc: Encounter, dt: number, hooks: Hooks): void {
  if (enc.winner !== null || enc.waveClearedAt !== null) return;
  const now = enc.timeMs;
  for (const source of enc.actors) {
    const state = source.soulBurst;
    if (!state) continue;
    if (!soulAlive(source)) {
      state.cast = undefined;
      state.queued = false;
      continue;
    }
    if (state.cast) {
      const cast = state.cast;
      const age = now - cast.startedAt + 1e-6;
      if (cast.classId === 'priest' && age >= cast.nextCleanse && cast.nextCleanse <= 6000) {
        for (const ally of enc.actors) {
          if (ally.team === source.team && soulAlive(ally) && inSoulBurst(cast, ally.pos)) cleanse(ally, now);
        }
        cast.nextCleanse += 2000;
      }
      while (soulAlive(source) && cast.nextHit < SOUL_BURST_HITS.length && age >= SOUL_BURST_HITS[cast.nextHit]) {
        pulse(enc, hooks, source, cast, cast.nextHit++);
      }
      if (age >= SOUL_BURST_DURATION || !soulAlive(source)) state.cast = undefined;
      continue;
    }
    const def = SOUL_BURSTS[state.classId];
    const engaging = enc.actors.some((target) => soulAlive(target) && hooks.enemy(source, target)
      && Math.abs(target.pos.gx - source.pos.gx) <= def.size / 2
      && Math.abs(target.pos.gy - source.pos.gy) <= def.size / 2);
    if (engaging) state.energy = Math.min(100, state.energy + dt * 100 / SOUL_BURST_CHARGE_MS + 1e-12);
    if (!soulBurstReady(enc, source) || source.attack || source.ultimatePoseId !== undefined
      || source.archerRetreat || source.emergencyRetreat || source.trainingDummy
      || (source.stunUntilMs ?? 0) > now || (source.freezeUntilMs ?? 0) > now
      || (source.newSkillStatus?.sleepUntil ?? 0) > now || (source.newSkillStatus?.airborneUntil ?? 0) > now
      || (source.team === 'hero' && enc.skillMode === 'manual' && !state.queued)
      || !engaging) continue;
    const cells = soulBurstCells(enc.room, source.pos, def);
    const cast: SoulBurstCast = {
      classId: state.classId, origin: { ...source.pos }, cells, keys: new Set(cells.map(cellKey)), startedAt: now,
      attack: source.stats.damage, magicAttack: source.stats.magicAttack,
      critChancePct: source.stats.critChancePct, critDamagePct: source.stats.critDamagePct, element: hooks.element(source),
      nextHit: 0, nextCleanse: 2000, healed: 0, frost: new Map(),
    };
    if (!enc.actors.some((target) => soulAlive(target) && hooks.enemy(source, target) && inSoulBurst(cast, target.pos))) continue;
    state.cast = cast;
    state.energy = 0;
    state.queued = false;
    state.readyAt = now + SOUL_BURST_COOLDOWN;
    if (!(enc.soulBurstCasters ??= []).includes(source)) enc.soulBurstCasters.push(source);
    hooks.startPose(source);
    if (cast.classId === 'aegis-sage') {
      for (const ally of enc.actors) {
        if (ally.team === source.team && soulAlive(ally) && ally.sealOwner === undefined && inSoulBurst(cast, ally.pos)) {
          hooks.shield(source, ally, cast.magicAttack * 1.5);
        }
      }
    }
  }
}
