import type { Direction } from './clips';
import { SKILL_COMBAT_BY_ID } from './combatSkills';
import type { AttackInProgress, Combatant, Encounter } from './encounter';
import type { GridPoint } from './iso';
import { applyChill, applyLanternSlow, getChillStacks } from './lanternhoodCombat';
import { artCue, artDuration, newSkillManifests } from './newSkillArt';
import { skillHitCount } from './skills';

export interface NewSkillFx {
  t: number;
  type: 'new-skill-fx';
  key: string;
  at: GridPoint;
  source?: string;
  follow?: string;
  facing?: Direction;
  height?: number;
  socket?: { x: number; y: number };
  to?: GridPoint;
  toActor?: string;
  toHeight?: number;
  travelMs?: number;
  lobHeight?: number;
  untilMs?: number;
  attackId?: number;
  loop?: boolean;
  firstFrame?: number;
  frameCount?: number;
  fadeMs?: number;
  strength?: number;
}

export interface NewSkillStatus {
  sleepUntil?: number;
  silenceUntil?: number;
  disarmUntil?: number;
  exposedUntil?: number;
  airborneUntil?: number;
  determinationUntil?: number;
  thorns?: { owner: string; until: number; damage: number; retaliatedAttacks: Set<number> };
}

type Delayed = { at: number; run: () => void };
export interface NewSkillQueue {
  wave: number;
  cues: Delayed[];
}

export interface NewSkillHooks {
  alive: (actor: Combatant) => boolean;
  enemy: (actor: Combatant, other: Combatant) => boolean;
  clear: (from: GridPoint, to: GridPoint) => boolean;
  hit: (actor: Combatant, attackId: number, target: Combatant, id: string, damage: number, projectile?: boolean, secondary?: boolean) => boolean;
  heal: (actor: Combatant, target: Combatant, amount: number, id: string) => boolean;
  tryFreeze: (actor: Combatant, target: Combatant, duration: number, id: string, chancePct: number) => boolean;
  launch: (target: Combatant, duration: number, id: string) => boolean;
  interrupt: (target: Combatant) => void;
  isSpell: (actor: Combatant, id: string | null) => boolean;
  spellSocket: (actor: Combatant) => ArtSocket | undefined;
}

const dist = (a: GridPoint, b: GridPoint) => Math.hypot(a.gx - b.gx, a.gy - b.gy);
const chest = 25;
const head = 55;
const sleepMs = newSkillManifests.lullaby.effects['crescent-sleep-glyph'].maxActiveMs;
const silenceMs = newSkillManifests.silenctum.effects['crossed-speech-rune'].activeMs;
const disarmMs = newSkillManifests['disarming-thrust'].effects['broken-sword-mark'].activeMs;
const determinationMs = newSkillManifests.determination.effects['amber-weapon-glint'].activeMs;
const dragonBlood = 'dragoon-dragons-blood';
const thorns = 'druid-guardian-of-thorns';

export const GRAND_SLAM_RADIUS = 1.4;
export const POTION_PITCHER_WIDTH = 2.5;
export const POTION_PITCHER_AUTO_HP = 0.8;
export const GRAVE_ERUPTION_WIDTH = 3;
export const THORN_GUARD_MELEE_REDUCTION = 0.10;
const THORN_GUARD_RETALIATIONS = 3;
const FROSTBITE_BOUNCE_COEFFICIENTS = [.70, .55, .45] as const;

export function inCenteredSquare(center: GridPoint, point: GridPoint, width: number): boolean {
  return Math.abs(center.gx - point.gx) <= width / 2 && Math.abs(center.gy - point.gy) <= width / 2;
}

export function newSkillBaseAmount(actor: Combatant, id: string, matkMul = SKILL_COMBAT_BY_ID[id].damage.matkMul): number {
  const { base, atkMul } = SKILL_COMBAT_BY_ID[id].damage;
  return Math.round((base + actor.stats.damage * atkMul + actor.stats.magicAttack * matkMul) * (actor.skillPower[id] ?? 1));
}

export function newStatus(actor: Combatant): NewSkillStatus {
  return actor.newSkillStatus ??= {};
}

export function emitNewSkillFx(enc: Encounter, key: string, at: GridPoint, extras: Partial<NewSkillFx> = {}): void {
  enc.events.push({ ...extras, t: extras.t ?? enc.timeMs, type: 'new-skill-fx', key, at: { ...at } });
}

export function newSkillAt(enc: Encounter, delay: number, run: () => void): void {
  if (delay <= 0) { run(); return; }
  if (enc.newSkillQueue?.wave !== enc.waveIndex) enc.newSkillQueue = { wave: enc.waveIndex, cues: [] };
  enc.newSkillQueue.cues.push({ at: enc.timeMs + delay, run });
}

export function stepNewSkills(enc: Encounter): void {
  const queue = enc.newSkillQueue;
  if (!queue) return;
  if (enc.winner || enc.waveClearedAt !== null || enc.waveIndex !== queue.wave) {
    enc.newSkillQueue = undefined;
    return;
  }
  const ready = queue.cues.filter((cue) => cue.at <= enc.timeMs + 1e-6);
  queue.cues = queue.cues.filter((cue) => cue.at > enc.timeMs + 1e-6);
  ready.sort((a, b) => a.at - b.at);
  for (const cue of ready) cue.run();
}

export function dragonsBloodBonuses(actor: Combatant | undefined): { skillDamageBonus: number; drPct: number } {
  if (!actor || !actor.skillPower[dragonBlood] || actor.stats.maxHp <= 0 || actor.hp * 2 > actor.stats.maxHp) {
    return { skillDamageBonus: 0, drPct: 0 };
  }
  const ratio = Math.max(0, Math.min(0.5, actor.hp / actor.stats.maxHp));
  const t = (0.5 - ratio) / 0.5;
  return { skillDamageBonus: 0.05 + 0.2 * t, drPct: 5 + 10 * t };
}

function strength(actor: Combatant): number {
  return dragonsBloodBonuses(actor).skillDamageBonus / 0.25;
}

export function newSkillDamageMultiplier(actor: Combatant | undefined, target: Combatant, now: number,
  skill: string | undefined, melee: boolean): number {
  const dragoon = actor && skill ? 1 + dragonsBloodBonuses(actor).skillDamageBonus : 1;
  const marked = melee && (target.newSkillStatus?.exposedUntil ?? 0) > now ? 1.05 : 1;
  return dragoon * marked;
}

export function newSkillHealthChanged(enc: Encounter, target: Combatant, previous: number): void {
  if (target.hp > 0 && target.skillPower[dragonBlood] && previous * 2 > target.stats.maxHp && target.hp * 2 <= target.stats.maxHp) {
    emitNewSkillFx(enc, 'dragons-blood/scarlet-scale-flare', target.pos, { strength: strength(target), follow: target.id });
  }
}

export function newSkillAfterHit(enc: Encounter, hooks: Pick<NewSkillHooks, 'alive' | 'hit'>, source: Combatant, target: Combatant,
  attackId: number, skillId: string | undefined, melee: boolean): void {
  const state = target.newSkillStatus;
  if ((state?.sleepUntil ?? 0) > enc.timeMs) {
    state!.sleepUntil = undefined;
    emitNewSkillFx(enc, 'lullaby/sharp-wake-note', target.pos, { height: chest, follow: target.id });
  }
  if (skillId && strength(source) > 0) {
    emitNewSkillFx(enc, 'dragons-blood/red-afterstroke', target.pos, { height: chest, strength: strength(source) });
  }
  const guard = state?.thorns;
  if (!melee || !guard || guard.until <= enc.timeMs || guard.retaliatedAttacks.size >= THORN_GUARD_RETALIATIONS
    || guard.retaliatedAttacks.has(attackId) || !hooks.alive(source)) return;
  const owner = enc.actors.find((actor) => actor.id === guard.owner);
  if (!owner || !hooks.alive(owner)) return;
  guard.retaliatedAttacks.add(attackId);
  emitNewSkillFx(enc, 'guardian-of-thorns/retaliation-thorn-flick', target.pos,
    { to: source.pos, height: chest, toHeight: chest });
  if (hooks.hit(owner, enc.nextAttackId++, source, thorns, guard.damage, false, true)) {
    emitNewSkillFx(enc, 'guardian-of-thorns/thorn-contact-spark', source.pos, { height: chest });
  }
}

type ArtSocket = { x: number; y: number };
const socket = (map: Partial<Record<Direction, ArtSocket>>, actor: Combatant) => map[actor.facing];
const shotInterval = newSkillManifests['double-strafing'].timing.previewReleaseIntervalMs;

export function releaseNewSkill(enc: Encounter, hooks: NewSkillHooks, actor: Combatant, atk: AttackInProgress,
  target: Combatant, id: string): void {
  const rule = SKILL_COMBAT_BY_ID[id];
  const power = actor.skillPower[id] ?? 1;
  const damage = newSkillBaseAmount(actor, id);
  const initial = { ...(atk.fieldAim ?? target.pos) };
  const atSource = actor.pos;
  const hit = (foe: Combatant, projectile = false, attackId = atk.id) =>
    hooks.alive(foe) && hooks.hit(actor, attackId, foe, id, damage, projectile);
  const inField = (center: GridPoint, radius: number) => enc.actors.filter((foe) => hooks.alive(foe)
    && hooks.enemy(actor, foe) && dist(center, foe.pos) <= radius && hooks.clear(center, foe.pos));
  const cueAt = (key: string, at: GridPoint, offset = 0) =>
    emitNewSkillFx(enc, key, at, { height: offset });
  const castFx = (key: string, point?: ArtSocket) =>
    emitNewSkillFx(enc, key, actor.pos, { source: actor.id, follow: actor.id, facing: actor.facing, height: chest, socket: point });
  const flight = (key: string, from: GridPoint, end: GridPoint, ms: number,
    options: Partial<NewSkillFx> = {}) => emitNewSkillFx(enc, key, from,
    { to: end, travelMs: ms, height: chest, toHeight: chest, loop: true, ...options });
  const lock = (foe: Combatant) => hooks.alive(foe) && hooks.enemy(actor, foe);
  const shotContact = (foe: Combatant, aim: GridPoint, key: string, useId: number) => {
    if (lock(foe) && dist(aim, foe.pos) <= .85 && hit(foe, true, useId)) {
      emitNewSkillFx(enc, key, foe.pos, { height: chest, attackId: useId });
    }
  };

  switch (id) {
    case 'ninja-ninpou-flame': {
      const warning = 'ninpou-flame/ember-warning';
      const pillar = 'ninpou-flame/fire-pillar';
      cueAt(warning, initial);
      newSkillAt(enc, artDuration(warning), () => {
        cueAt(pillar, initial);
        newSkillAt(enc, artCue(pillar, 'impact'), () => {
          for (const foe of inField(initial, 1.45)) hit(foe);
        });
      });
      return;
    }
    case 'gunner-gunners-determination': {
      const meta = newSkillManifests.determination.effects['brass-charge-flash'];
      castFx('determination/brass-charge-flash', socket(Object.fromEntries(Object.entries(meta.reference.anglesAndSockets)
        .map(([key, value]) => [key, value.muzzle])), actor));
      newSkillAt(enc, artDuration('determination/brass-charge-flash'), () => {
        if (!hooks.alive(actor)) return;
        const untilMs = enc.timeMs + determinationMs;
        newStatus(actor).determinationUntil = untilMs;
        emitNewSkillFx(enc, 'determination/amber-weapon-glint', actor.pos,
          { source: actor.id, follow: actor.id, untilMs, loop: true });
      });
      return;
    }
    case 'bard-lullaby': {
      const ripple = 'lullaby/lavender-note-ripple';
      cueAt(ripple, initial);
      newSkillAt(enc, artCue(ripple, 'sleepCheck'), () => {
        const sleepers = inField(initial, 1.7);
        if (sleepers.includes(target) && hit(target) && hooks.alive(target)) {
          const status = rule.statusEffect;
          target.discordDebuff = { reductionPct: Math.min(status.modifiers.maxReductionPct, Math.round(status.value * power)),
            untilMs: enc.timeMs + status.durationMs };
        }
        for (const foe of sleepers) {
          if (foe.boss || !hooks.alive(foe)) continue;
          hooks.interrupt(foe);
          const untilMs = enc.timeMs + sleepMs;
          newStatus(foe).sleepUntil = untilMs;
          emitNewSkillFx(enc, 'lullaby/crescent-sleep-glyph', foe.pos,
            { follow: foe.id, height: head, untilMs, loop: true,
              fadeMs: newSkillManifests.lullaby.effects['crescent-sleep-glyph'].naturalExpiry.fadeMs });
        }
      });
      return;
    }
    case 'priest-silenctum': {
      const seal = 'silenctum/ivory-blue-seal';
      const dmg = Math.max(1, Math.round(actor.stats.magicAttack * (rule?.damage.matkMul ?? 1.3) * power));
      const markMs = rule?.extra.sacredMarkDurationMs ?? 6000;
      cueAt(seal, initial);
      newSkillAt(enc, artCue(seal, 'interruptCheck'), () => {
        for (const foe of inField(initial, 1.55)) {
          hooks.hit(actor, atk.id, foe, id, dmg);
          if (!hooks.alive(foe)) continue;
          // Apply Sacred Mark (+15% Holy damage from this Priest for 6s; refreshes without stacking), including bosses.
          (foe.sacredMarks ??= new Map()).set(actor.id, enc.timeMs + markMs);
          if (foe.boss) continue;
          if (foe.attack && !foe.attack.hitApplied && hooks.isSpell(foe, foe.attack.skillId)) {
            emitNewSkillFx(enc, 'silenctum/snapped-rune', foe.pos,
              { source: foe.id, height: chest, socket: hooks.spellSocket(foe) });
            hooks.interrupt(foe);
          }
          const untilMs = enc.timeMs + silenceMs;
          newStatus(foe).silenceUntil = untilMs;
          emitNewSkillFx(enc, 'silenctum/crossed-speech-rune', foe.pos, { follow: foe.id, height: head, untilMs, loop: true });
        }
      });
      return;
    }
    case 'aegis-sage-volcano':
    case 'aegis-sage-deluge':
    case 'aegis-sage-gale': {
      const pulse = 'fields/' + id.slice('aegis-sage-'.length) + '-pulse';
      const aura = 'fields/shared-field-aura';
      const meta = newSkillManifests.fields;
      const loop = meta.effects['shared-field-aura'].loop;
      const activeAt = meta.timing.fieldDrawMs;
      const fadeAt = activeAt + loop.activeMs;
      emitNewSkillFx(enc, aura, initial, { firstFrame: 0, frameCount: loop.first });
      newSkillAt(enc, activeAt, () => emitNewSkillFx(enc, aura, initial,
        { firstFrame: loop.first, frameCount: loop.last - loop.first + 1, loop: true, untilMs: enc.timeMs + loop.activeMs }));
      newSkillAt(enc, fadeAt, () => emitNewSkillFx(enc, aura, initial,
        { firstFrame: loop.last + 1, frameCount: 4 }));
      for (const offset of meta.timing.pulseStartOffsetsFromActiveMs) {
        newSkillAt(enc, activeAt + offset, () => {
          cueAt(pulse, initial);
          newSkillAt(enc, artCue(pulse, 'hit'), () => {
            const hitId = enc.nextAttackId++;
            for (const foe of inField(initial, 1.65)) hit(foe, false, hitId);
          });
        });
      }
      return;
    }
    case 'archer-double-strafing': {
      const bow = newSkillManifests['double-strafing'].effects['bow-socket-glint'].reference;
      if (!lock(target) || !hooks.clear(actor.pos, target.pos)) return;
      const secondDelay = atk.timeScale > 1
        ? Math.round(shotInterval * Math.max(0, 1 - (atk.timeScale - 1)))
        : shotInterval;
      for (const delay of [0, secondDelay]) {
        newSkillAt(enc, delay, () => {
          if (!hooks.alive(actor)) return;
          const from = { ...actor.pos };
          const aim = lock(target) && hooks.clear(from, target.pos) ? { ...target.pos } : initial;
          const launch = bow.sockets[actor.facing].launch;
          // Commit both releases before a point-blank lethal hit can end the encounter.
          const duration = Math.max(secondDelay + 10, Math.round(dist(from, aim) * 55));
          const shotId = delay === 0 ? atk.id : enc.nextAttackId++;
          castFx('double-strafing/bow-socket-glint', launch);
          flight('double-strafing/aimed-arrow', from, aim, duration, { source: actor.id, socket: launch, attackId: shotId });
          newSkillAt(enc, duration, () => {
            if (dist(aim, target.pos) <= .48 && hooks.clear(from, target.pos)) {
              shotContact(target, aim, 'double-strafing/impact-spark', shotId);
            }
          });
        });
      }
      return;
    }
    case 'wizard-jupitel-blast': {
      const launch = socket(newSkillManifests['jupitel-blast'].effects['staff-cast-flash'].reference.sockets, actor);
      const height = launch ? 2 * (actor.anim.groundAnchor.y - launch.y) : chest;
      const duration = Math.max(110, Math.round(dist(atSource, initial) * 55));
      const hits = skillHitCount(id, enc.skillLevels[id] ?? 1);
      castFx('jupitel-blast/staff-cast-flash', launch);
      flight('jupitel-blast/lightning-orb', atSource, initial, duration, { socket: launch, source: actor.id, height, toHeight: height });
      newSkillAt(enc, duration, () => {
        if (!lock(target) || dist(initial, target.pos) > .85) return;
        let landed = false;
        for (let i = 0; i < hits && lock(target); i++) {
          if (hit(target, true, atk.id)) landed = true;
        }
        if (landed) emitNewSkillFx(enc, 'jupitel-blast/fork-lightning-contact', target.pos, { height: chest, attackId: atk.id });
      });
      return;
    }
    case 'brawler-grand-slam': {
      const pack = newSkillManifests['grand-slam'].effects;
      const strike = 'grand-slam/downward-strike';
      castFx(strike, socket(pack['downward-strike'].reference.sockets, actor));
      newSkillAt(enc, artCue(strike, 'fistContact'), () => {
        cueAt('grand-slam/ground-slam-dust', initial);
        for (const foe of inField(initial, GRAND_SLAM_RADIUS)) {
          if (!hit(foe) || !hooks.alive(foe)) continue;
          const untilMs = enc.timeMs + 5000;
          newStatus(foe).exposedUntil = untilMs;
          emitNewSkillFx(enc, 'grand-slam/cracked-fist-mark', foe.pos,
            { follow: foe.id, height: head, untilMs, loop: true });
        }
      });
      return;
    }
    case 'alchemist-potion-pitcher': {
      const launch = socket(newSkillManifests['potion-pitcher'].effects['flask-release-glint'].reference.sockets, actor);
      const duration = 280;
      castFx('potion-pitcher/flask-release-glint', launch);
      flight('potion-pitcher/spinning-tonic-flask', atSource, initial, duration,
        { socket: launch, source: actor.id, toActor: atk.fieldAim ? undefined : target.id, toHeight: 0, lobHeight: 31 });
      newSkillAt(enc, duration, () => {
        const center = !atk.fieldAim && hooks.alive(target) ? target.pos : initial;
        cueAt('potion-pitcher/flask-shatter', center);
        cueAt('potion-pitcher/healing-ripple', center);
        for (const ally of enc.actors) {
          if (ally.team !== actor.team || !hooks.alive(ally) || !inCenteredSquare(center, ally.pos, POTION_PITCHER_WIDTH)) continue;
          if (hooks.heal(actor, ally, damage, id)) {
            emitNewSkillFx(enc, 'potion-pitcher/rising-heal-motes', ally.pos, { height: chest, follow: ally.id });
          }
        }
      });
      return;
    }
    case 'fencer-disarming-thrust': {
      castFx('disarming-thrust/rapier-tip-streak',
        socket(newSkillManifests['disarming-thrust'].effects['rapier-tip-streak'].reference.sockets, actor));
      if (!lock(target) || dist(actor.pos, target.pos) > (rule.range ?? 2.1) + .4 || !hit(target)) return;
      cueAt('disarming-thrust/silver-contact', target.pos, chest);
      if (!hooks.alive(target)) return;
      const untilMs = enc.timeMs + disarmMs;
      newStatus(target).disarmUntil = untilMs;
      emitNewSkillFx(enc, 'disarming-thrust/broken-sword-mark', target.pos, { follow: target.id, height: head, untilMs, loop: true });
      return;
    }
    case thorns: {
      if (!hooks.alive(target)) return;
      const until = enc.timeMs + 5000;
      newStatus(target).thorns = { owner: actor.id, until, damage, retaliatedAttacks: new Set() };
      for (const side of ['back', 'front']) {
        const raise = 'guardian-of-thorns/thorn-guard-raise-' + side;
        emitNewSkillFx(enc, raise, target.pos, { follow: target.id });
        newSkillAt(enc, artDuration(raise), () => {
          if (target.newSkillStatus?.thorns?.until === until && hooks.alive(target)) {
            emitNewSkillFx(enc, 'guardian-of-thorns/thorn-guard-loop-' + side, target.pos,
              { follow: target.id, loop: true, untilMs: until });
          }
        });
      }
      return;
    }
    case 'necromancer-grave-eruption': {
      const cracks = 'grave-eruption/grave-cracks';
      const eruption = 'grave-eruption/vertical-bone-eruption';
      cueAt(cracks, initial);
      newSkillAt(enc, artDuration(cracks), () => {
        cueAt(eruption, initial);
        newSkillAt(enc, artCue(eruption, 'launch'), () => {
          cueAt('grave-eruption/low-grave-dust', initial);
          for (const foe of enc.actors) {
            if (!hooks.enemy(actor, foe) || !inCenteredSquare(initial, foe.pos, GRAVE_ERUPTION_WIDTH)
              || !hooks.clear(initial, foe.pos) || !hit(foe) || !hooks.launch(foe, 300, id)) continue;
            emitNewSkillFx(enc, 'grave-eruption/airborne-lift-streak', foe.pos, { follow: foe.id });
          }
        });
      });
      return;
    }
    case 'cryomancer-frostbite-chain': {
      const launch = socket(newSkillManifests['frostbite-chain'].effects['frost-cast-flash'].reference.sockets, actor);
      const visited = new Set<string>();
      const damageByContact = [damage, ...FROSTBITE_BOUNCE_COEFFICIENTS.map((coefficient) =>
        newSkillBaseAmount(actor, id, coefficient))];
      castFx('frostbite-chain/frost-cast-flash', launch);
      const hop = (from: GridPoint, foe: Combatant, first: boolean) => {
        if (!lock(foe)) return;
        const aim = { ...foe.pos };
        const ms = Math.max(90, Math.round(dist(from, aim) * 53));
        const contactDamage = damageByContact[visited.size];
        visited.add(foe.id);
        flight('frostbite-chain/aimed-ice-shard', from, aim, ms, first ? { source: actor.id, socket: launch } : {});
        newSkillAt(enc, ms, () => {
          if (!lock(foe) || dist(aim, foe.pos) > .85) return;
          const hitId = first ? atk.id : enc.nextAttackId++;
          const preChill = getChillStacks(foe, actor.id, enc.timeMs);
          if (hooks.hit(actor, hitId, foe, id, contactDamage, true)) {
            cueAt('frostbite-chain/frost-contact-burst', foe.pos, chest);
            if (hooks.alive(foe)) {
              applyChill(enc, actor, foe, 1);
              const freezeChance = preChill >= 5 ? 100 : preChill >= 3 ? 60 : 40;
              if (first && hooks.tryFreeze(actor, foe, 1000, id, freezeChance)) {
                for (const side of ['back', 'front']) emitNewSkillFx(enc, 'frostbite-chain/freeze-shell-' + side, foe.pos,
                  { follow: foe.id, loop: true, untilMs: foe.freezeUntilMs ?? enc.timeMs });
              } else if (!foe.boss) {
                const untilMs = enc.timeMs + 2000;
                applyLanternSlow(foe, id, 25, untilMs);
                emitNewSkillFx(enc, 'frostbite-chain/slow-frost-drift', foe.pos, { follow: foe.id, untilMs, loop: true });
              }
            }
          }
          if (visited.size >= damageByContact.length) return;
          const next = inField(foe.pos, 3).filter((candidate) => !visited.has(candidate.id))
            .sort((a, b) => dist(a.pos, foe.pos) - dist(b.pos, foe.pos))[0];
          if (next) hop({ ...foe.pos }, next, false);
        });
      };
      hop(atSource, target, true);
      return;
    }
  }
}
