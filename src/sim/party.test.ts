import { describe, expect, it } from 'vitest';
import { resolvePose } from './animation';
import { CASTER_KITS } from './class';
import { impactTimeMs } from './clips';
import {
  attackCycleMs, bodyRadius, createClassCombatant, createEncounter, effectiveAttackRange, runToCompletion, SETUPS, stepEncounter, troopHealth, type Encounter, type EncounterEvent,
} from './encounter';
import { defenseElement } from './encounter';
import { elementMultiplier } from './elements';
import { createProgression } from './progression';
import { deriveStats, PRIEST_TROOP, troopCycleMs, WIZARD_TROOP } from './troops';

const party = SETUPS.find((s) => s.id === 'crypt-party')!;
/** A tougher skeleton so every troop gets to act before the fight ends. */
const sturdy = { ...party, skeleton: { ...party.skeleton!, stats: { maxHp: 300 } } };
type Ev<T extends EncounterEvent['type']> = Extract<EncounterEvent, { type: T }>;
const ofType = <T extends EncounterEvent['type']>(enc: Encounter, type: T) =>
  enc.events.filter((e): e is Ev<T> => e.type === type);

describe('party of three', () => {
  it('fields the Warden, Wizard and Priest against the skeleton and wins', () => {
    const enc = runToCompletion(createEncounter(party));
    expect(enc.actors.map((a) => [a.id, a.team])).toEqual([
      ['warden', 'hero'], ['wizard', 'hero'], ['priest', 'hero'], ['skeleton', 'crypt'],
    ]);
    expect(enc.winner).toBe('hero');
    const attackers = new Set(ofType(enc, 'hit').filter((h) => h.target === 'skeleton').map((h) => h.attacker));
    expect(attackers.size).toBeGreaterThanOrEqual(2);
  });

  it('troops keep their spacing instead of stacking on one another', () => {
    const enc = createEncounter(party);
    let min = Infinity;
    while (!enc.winner && enc.timeMs < 120_000) {
      stepEncounter(enc);
      const live = enc.actors.filter((a) => a.team === 'hero' && a.state !== 'dead');
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
        min = Math.min(min, Math.hypot(live[i].pos.gx - live[j].pos.gx, live[i].pos.gy - live[j].pos.gy));
      }
    }
    expect(min).toBeGreaterThanOrEqual(0.74);
  });

  it('global troop health sums all three troops', () => {
    expect(troopHealth(createEncounter(party))).toEqual({ hp: 96, maxHp: 96, deployed: 3 });
  });

  it('every troop walks out after a gameplay victory', () => {
    const enc = createEncounter(party, { withdrawOnVictory: true });
    while (enc.actors.some((a) => a.team === 'hero' && a.state !== 'gone' && a.state !== 'dead') && enc.timeMs < 90_000) {
      stepEncounter(enc);
    }
    expect(enc.actors.filter((a) => a.team === 'hero').every((a) => a.state === 'gone' || a.state === 'dead')).toBe(true);
    expect(troopHealth(enc).deployed).toBe(0);
  });
});

describe('caster projectiles', () => {
  it('release once at the cast cue, leave HP intact in flight, and hit once on contact', () => {
    const enc = createEncounter(party);
    while (ofType(enc, 'cast-release').length === 0 && enc.timeMs < 60_000) stepEncounter(enc);
    const rel = ofType(enc, 'cast-release')[0];
    const start = ofType(enc, 'attack-start').find((e) => e.attackId === rel.attackId)!;
    const kit = CASTER_KITS[rel.caster as 'wizard' | 'priest'];
    expect(rel.t - start.t).toBeGreaterThanOrEqual(impactTimeMs(kit.anim.clips.attack));
    expect(rel.t - start.t).toBeLessThan(impactTimeMs(kit.anim.clips.attack) + 17);
    // While the fireball flies, no hit for that attack exists yet.
    const hpAtRelease = enc.actors.find((a) => a.id === 'skeleton')!.hp;
    stepEncounter(enc);
    if (enc.projectiles.some((p) => p.id === rel.projectileId)) {
      expect(ofType(enc, 'hit').some((h) => h.attackId === rel.attackId)).toBe(false);
      expect(enc.actors.find((a) => a.id === 'skeleton')!.hp).toBeLessThanOrEqual(hpAtRelease);
    }
    runToCompletion(enc);
    const hits = ofType(enc, 'hit').filter((h) => h.projectileId === rel.projectileId);
    const expired = ofType(enc, 'projectile-expire').filter((e) => e.projectileId === rel.projectileId);
    expect(hits.length + expired.length).toBe(1);
    if (hits[0]) expect(hits[0].t).toBeGreaterThan(rel.t);
  });

  it('basic caster projectiles use the class ratio and the elemental matchup', () => {
    const enc = runToCompletion(createEncounter(sturdy, { skillMode: 'manual' }));
    for (const id of ['wizard', 'priest'] as const) {
      const caster = enc.actors.find((actor) => actor.id === id)!;
      const hit = ofType(enc, 'hit').find((event) => event.attacker === id && event.projectileId !== undefined)!;
      expect(hit).toBeDefined();
      const { baseDamage, matkCoefficient } = CASTER_KITS[id].spell;
      const target = enc.actors.find((actor) => actor.id === hit.target)!;
      const base = Math.round(baseDamage + caster.stats.magicAttack * matkCoefficient);
      expect(hit.damage).toBe(Math.round(base * elementMultiplier(hit.element ?? 'neutral', defenseElement(target))));
    }
  });

  it('a projectile whose target dies in flight fizzles instead of hitting', () => {
    const enc = createEncounter(sturdy, { skillMode: 'manual' });
    for (let step = 0; step < 600 && enc.projectiles.length === 0; step++) stepEncounter(enc);
    const projectile = enc.projectiles[0];
    expect(projectile).toBeDefined();
    const target = enc.actors.find((actor) => actor.id === projectile.target)!;
    target.hp = 0;
    target.state = 'dead';
    stepEncounter(enc);
    expect(ofType(enc, 'hit').some((event) => event.projectileId === projectile.id)).toBe(false);
    const expired = ofType(enc, 'projectile-expire').filter((event) => event.projectileId === projectile.id);
    expect(expired).toMatchObject([{ reason: 'target-lost' }]);
    expect(enc.projectiles).toHaveLength(0);
  });

  it('replays identically with the same seed', () => {
    const a = runToCompletion(createEncounter(party, { seed: 42 })).events;
    const b = runToCompletion(createEncounter(party, { seed: 42 })).events;
    expect(b).toEqual(a);
  });

  it('Cast Speed shortens the windup to release; the cast pose still reaches the release frame', () => {
    const attrs = { ...createProgression().attributes, dex: 25 };
    const wiz = deriveStats(WIZARD_TROOP, attrs);
    expect(wiz.castSpeedPct).toBe(12.5);
    const enc = createEncounter(sturdy, { troopStats: { wizard: wiz } });
    // Put Firebolt on cooldown so the Wizard casts its basic fireball here.
    const wizard = enc.actors.find((a) => a.id === 'wizard')!;
    for (const s of wizard.skillStates ?? []) s.remainingMs = 60_000;
    while (!ofType(enc, 'cast-release').some((e) => e.caster === 'wizard') && enc.timeMs < 60_000) stepEncounter(enc);
    const rel = ofType(enc, 'cast-release').find((e) => e.caster === 'wizard')!;
    const start = ofType(enc, 'attack-start').find((e) => e.attackId === rel.attackId)!;
    const base = impactTimeMs(CASTER_KITS.wizard.anim.clips.attack);
    expect(rel.t - start.t).toBeGreaterThanOrEqual(base / 1.125 - 1e-6);
    expect(rel.t - start.t).toBeLessThan(base / 1.125 + 17);
    expect(resolvePose(wizard)).toMatchObject({ action: 'attack', index: 2 });
    expect(wizard.lastAttackActivationMs).toBe(rel.t);
    expect(attackCycleMs(wizard)).toBeCloseTo(troopCycleMs(WIZARD_TROOP, wiz));
    expect(troopCycleMs(WIZARD_TROOP, wiz)).toBeLessThan(troopCycleMs(WIZARD_TROOP, deriveStats(WIZARD_TROOP, createProgression().attributes)));
  });

  it('Priest and Wizard get milestone crit chance and INT adds MATK', () => {
    const attrs = { ...createProgression().attributes, luk: 10, int: 2 };
    for (const t of [WIZARD_TROOP, PRIEST_TROOP]) {
      const s = deriveStats(t, attrs);
      expect(s).toMatchObject({ critChancePct: 3, critDamagePct: 175, magicAttack: t.base.magicAttack + 2 });
    }
  });
});

describe('melee crowd collision and flanking', () => {
  it('lets a 5-melee party (including 0.5-range Rogue, Brawler, Crusader) surround and all hit a single enemy', () => {
    const enc = createEncounter({
      id: 'melee-crowd',
      label: 'Melee Crowd',
      warden: { pos: { gx: -2, gy: 0 }, facing: 'se', stats: { maxHp: 500 } },
      troops: [
        { id: 'rogue', pos: { gx: -2.4, gy: 0.2 }, facing: 'se', stats: { maxHp: 500 } },
        { id: 'brawler', pos: { gx: -2.6, gy: -0.2 }, facing: 'se', stats: { maxHp: 500 } },
        { id: 'crusader', pos: { gx: -2.8, gy: 0 }, facing: 'se', stats: { maxHp: 500 } },
        { id: 'merchant', pos: { gx: -3.0, gy: 0.1 }, facing: 'se', stats: { maxHp: 500 } },
      ],
      skeleton: { pos: { gx: 1.5, gy: 0 }, facing: 'nw', stats: { maxHp: 1200, damage: 1 } },
    });
    for (let i = 0; i < 60 * 6 && !enc.winner; i++) stepEncounter(enc);
    const attackers = new Set(ofType(enc, 'hit').filter((h) => h.target === 'skeleton').map((h) => h.attacker));
    expect(attackers.size).toBe(5);
  });

  it('gives 0.5-range melee classes enough edge-to-edge reach to hit normal and 2x2 monsters cleanly', () => {
    const rogue = createClassCombatant({ id: 'rogue', classId: 'rogue', team: 'hero', pos: { gx: 0, gy: 0 }, facing: 'se' });
    const normalTarget = createClassCombatant({ id: 'warden', classId: 'warden', team: 'crypt', pos: { gx: 1, gy: 0 }, facing: 'nw' });
    const bigTarget = {
      ...normalTarget,
      anim: { ...normalTarget.anim, footprintTiles: 2 },
    };
    const minSepNormal = bodyRadius(rogue) + bodyRadius(normalTarget);
    const minSepBig = bodyRadius(rogue) + bodyRadius(bigTarget);
    expect(effectiveAttackRange(rogue, normalTarget)).toBeGreaterThan(minSepNormal + 0.15);
    expect(effectiveAttackRange(rogue, bigTarget)).toBeGreaterThan(minSepBig + 0.15);
  });
});
