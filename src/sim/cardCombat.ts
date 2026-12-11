import { CARD_STATUS, receivedHealing } from './statusEffects';
import type { Combatant, Encounter } from './encounter';
import type { MonsterCardId } from './monsterCards';

export interface CardCombatState {
  readyAt: Partial<Record<MonsterCardId, number>>;
  lastHpLossAt?: number;
  lastTarget?: string;
  stationarySince: number;
  gx: number;
  gy: number;
  veilUntil?: number;
  barbUntil?: number;
  quickRecovery?: boolean;
  challenges?: Map<string, number>;
  renewal?: number;
}

function active(actor: Combatant | undefined, card: MonsterCardId): boolean {
  return actor?.stats.monsterCardPassives?.includes(card) ?? false;
}

function state(actor: Combatant, now: number): CardCombatState {
  return actor.cardCombat ??= { readyAt: {}, stationarySince: now, gx: actor.pos.gx, gy: actor.pos.gy };
}

function living(actor: Combatant): boolean {
  return actor.hp > 0 && actor.state !== 'leaving' && actor.state !== 'gone';
}

function distance(a: Combatant, b: Combatant): number {
  return Math.hypot(a.pos.gx - b.pos.gx, a.pos.gy - b.pos.gy);
}

function ready(actor: Combatant, card: MonsterCardId, now: number): boolean {
  return (actor.cardCombat?.readyAt[card] ?? 0) <= now;
}

interface CardHit {
  magic: boolean;
  projectile: boolean;
  melee: boolean;
  critical?: boolean;
}

export function cardAttackMultiplier(enc: Encounter, attacker: Combatant, target: Combatant, hit: CardHit): number {
  if (!attacker.stats.monsterCardPassives) return 1;
  let percent = 0;
  const now = enc.timeMs;
  const runtime = state(attacker, now);
  if (active(attacker, 'dune-stalker') && target.hp >= target.stats.maxHp) percent += 12;
  if (active(attacker, 'two-headed-serpent') && runtime.lastTarget && runtime.lastTarget !== target.id &&
    ready(attacker, 'two-headed-serpent', now)) {
    percent += 12;
    runtime.readyAt['two-headed-serpent'] = now + 4000;
  }
  runtime.lastTarget = target.id;
  if (!hit.magic && active(attacker, 'sunscale-scorpion') && (runtime.barbUntil ?? 0) > now) {
    percent += CARD_STATUS.scorpionBarb.bonusPct;
    runtime.barbUntil = 0;
  }
  if (active(attacker, 'rimefang-wolf') && enc.actors.some((ally) =>
    ally !== attacker && ally.team === attacker.team && living(ally) && distance(ally, target) <= 1.5)) percent += 8;
  if (hit.magic && hit.projectile && active(attacker, 'cryowisp') && distance(attacker, target) >= 3) percent += 10;
  if (active(attacker, 'skarr') && (runtime.challenges?.get(target.id) ?? 0) > now) percent += CARD_STATUS.skarrChallenge.bonusPct;
  return 1 + percent / 100;
}

export function cardDefenseMultiplier(enc: Encounter, target: Combatant, hit: CardHit): number {
  if (!target.stats.monsterCardPassives) return 1;
  const now = enc.timeMs;
  const runtime = state(target, now);
  let percent = 0;
  if (hit.critical && active(target, 'earthliar')) percent += 12;
  if (hit.melee && active(target, 'treant') && now - runtime.stationarySince >= 2000) percent += 10;
  if (hit.projectile && active(target, 'dustwisp') && (runtime.veilUntil ?? 0) > now) percent += CARD_STATUS.dustwispVeil.reductionPct;
  if (hit.magic && active(target, 'blightcap-brute') && target.hp > target.stats.maxHp / 2) percent += 10;
  if (active(target, 'frostback-brute') && enc.actors.filter((enemy) =>
    enemy.team !== target.team && living(enemy) && distance(enemy, target) <= 1.75).length >= 2) percent += 12;
  return 1 - percent / 100;
}

export function cardArmorPierce(attacker: Combatant, hit: CardHit): number {
  return !hit.magic && active(attacker, 'skeleton') ? 2 : 0;
}

export function cardHeavyHitReduction(enc: Encounter, target: Combatant, taken: number): number {
  const now = enc.timeMs;
  if (!active(target, 'kharok') || taken < target.stats.maxHp / 4 || !ready(target, 'kharok', now)) return taken;
  state(target, now).readyAt.kharok = now + 8000;
  return Math.round(taken * 0.8);
}

function heal(enc: Encounter, source: Combatant, target: Combatant, amount: number, card: MonsterCardId): void {
  const before = target.hp;
  target.hp = Math.min(target.stats.maxHp, target.hp + receivedHealing(target, amount, enc.timeMs));
  if (before < target.hp) enc.events.push({
    t: enc.timeMs, type: 'heal', healId: enc.nextEffectId++, source: source.id, target: target.id,
    amount: target.hp - before, hpAfter: target.hp, skillId: card,
  });
}

export function onCardDamageTaken(enc: Encounter, target: Combatant, hit?: CardHit): void {
  const passives = target.stats.monsterCardPassives;
  if (!passives) return;
  const now = enc.timeMs;
  const runtime = state(target, now);
  runtime.lastHpLossAt = now;
  runtime.renewal = 0;
  if (!hit || !living(target)) return;
  if (hit.projectile && active(target, 'dustwisp') && ready(target, 'dustwisp', now)) {
    runtime.veilUntil = now + CARD_STATUS.dustwispVeil.durationMs;
    runtime.readyAt.dustwisp = now + 8000;
  }
  if (hit.melee && active(target, 'sunscale-scorpion') && ready(target, 'sunscale-scorpion', now)) {
    runtime.barbUntil = now + CARD_STATUS.scorpionBarb.durationMs;
    runtime.readyAt['sunscale-scorpion'] = now + 6000;
  }
}

export function onCardDamageDealt(enc: Encounter, attacker: Combatant, target: Combatant, hit: CardHit): void {
  if (!attacker.stats.monsterCardPassives || !living(attacker)) return;
  const now = enc.timeMs;
  const runtime = state(attacker, now);
  if (!living(target) && active(attacker, 'sporeling-dasher') && ready(attacker, 'sporeling-dasher', now)) {
    if (attacker.attack) runtime.quickRecovery = true;
    else attacker.cooldownMs *= 0.75;
    runtime.readyAt['sporeling-dasher'] = now + 5000;
  }
  if (hit.magic && hit.critical && active(attacker, 'gloomspore-puffball') && ready(attacker, 'gloomspore-puffball', now)) {
    const max = attacker.stats.maxMp ?? 0;
    attacker.mp = Math.min(max, attacker.mp + max * 0.06);
    runtime.readyAt['gloomspore-puffball'] = now + 6000;
  }
  if (hit.magic && active(attacker, 'mycelion') && ready(attacker, 'mycelion', now)) {
    let nearest: Combatant | undefined;
    let closest = Infinity;
    for (const ally of enc.actors) {
      if (ally === attacker || ally.team !== attacker.team || !living(ally) || ally.hp >= ally.stats.maxHp) continue;
      const dist = distance(attacker, ally);
      if (dist <= 3 && dist < closest) { closest = dist; nearest = ally; }
    }
    if (nearest) {
      heal(enc, attacker, nearest, Math.max(1, Math.round(nearest.stats.maxHp * 0.04)), 'mycelion');
      runtime.readyAt.mycelion = now + 8000;
    }
  }
  if (target.boss && living(target) && active(attacker, 'skarr')) {
    const challenges = runtime.challenges ??= new Map();
    if (!challenges.has(target.id)) challenges.set(target.id, now + CARD_STATUS.skarrChallenge.durationMs);
  }
}

export function stepCardPassives(enc: Encounter, actor: Combatant, dt: number): void {
  if (!actor.stats.monsterCardPassives || !living(actor) || enc.winner !== null) return;
  const runtime = state(actor, enc.timeMs);
  if (runtime.gx !== actor.pos.gx || runtime.gy !== actor.pos.gy) {
    runtime.gx = actor.pos.gx;
    runtime.gy = actor.pos.gy;
    runtime.stationarySince = enc.timeMs;
  }
  if (!active(actor, 'earthlime') || actor.hp >= actor.stats.maxHp / 2 ||
    enc.timeMs - (runtime.lastHpLossAt ?? 0) < 5000) return;
  runtime.renewal = (runtime.renewal ?? 0) + actor.stats.maxHp * 0.02 * dt / 1000;
  const amount = Math.floor(runtime.renewal + 1e-9);
  if (amount < 1) return;
  runtime.renewal -= amount;
  heal(enc, actor, actor, amount, 'earthlime');
}
