import { describe, expect, it } from 'vitest';
import { DIVINE_RETRIBUTION, divineWardProtection } from './divineRetribution';
import { createSkillDemo, queueManualSkill, resolveEnemyAreaHit, stepEncounter, type Combatant, type Encounter } from './encounter';
import { CRYPT_ROOM } from './room';

const room = { ...CRYPT_ROOM, walls: [] };
const tickTo = (enc: Encounter, ms: number) => { while (enc.timeMs < ms) stepEncounter(enc); };

function ready(actor: Combatant) {
  actor.hp = 1000;
  actor.stats = { ...actor.stats, maxHp: 1000, def: 0, mdef: 0, element: 'neutral', moveSpeed: 0 };
  actor.cooldownMs = 20000;
  actor.attack = null;
  actor.guard = null;
}

function hitWithProjectile(enc: Encounter, shooter: Combatant, ally: Combatant, ignoreDefense = false) {
  const hitFrom = { gx: ally.pos.gx + .01, gy: ally.pos.gy };
  enc.projectiles.push({
    id: enc.nextProjectileId++, attackId: enc.nextAttackId++, source: shooter.id, target: ally.id,
    kind: 'wizard', visual: 'firebolt', skillId: 'wizard-firebolt', speed: 10, undeadMul: 1,
    pos: hitFrom, travelled: 0, lifetimeMs: 1000, damage: 100, critChancePct: 0, critDamagePct: 100, ignoreDefense,
  });
  const hp = ally.hp;
  stepEncounter(enc);
  return hp - ally.hp;
}

describe('Divine Retribution', () => {
  it('can be queued as a self-centered ward with no enemy target', () => {
    const { encounter: enc } = createSkillDemo('crusader', DIVINE_RETRIBUTION, room);
    const caster = enc.actors[0];
    caster.cooldownMs = 0;
    expect(queueManualSkill(enc, caster.id, DIVINE_RETRIBUTION)).toBe(true);
    tickTo(enc, 700);
    expect(caster.divineWard).toBeDefined();
    expect(enc.events).toContainEqual(expect.objectContaining({
      type: 'skill-cast', actor: caster.id, target: caster.id, skillId: DIVINE_RETRIBUTION,
    }));
  });

  it('casts for six seconds and tracks the caster, corners, and boundary exits', () => {
    const demo = createSkillDemo('crusader', DIVINE_RETRIBUTION, room);
    const { encounter: enc } = demo;
    const [caster, ally] = enc.actors;
    demo.play();
    tickTo(enc, 700);
    expect(caster.divineWard).toBeDefined();
    const ward = caster.divineWard!;
    expect(ward.endsAt - ward.startedAt).toBeCloseTo(6000);
    expect(caster.skillStates?.find((entry) => entry.skillId === DIVINE_RETRIBUTION)?.cooldownMs).toBe(24000);
    caster.pos = { gx: .5, gy: .5 };
    ally.pos = { gx: 1.99, gy: 1.99 };
    expect(divineWardProtection(enc, ally)).toBe(ward);
    ally.pos.gx = 2;
    expect(divineWardProtection(enc, ally)).toBeUndefined();
    caster.pos = { gx: 1.5, gy: 1.5 };
    expect(divineWardProtection(enc, ally)).toBe(ward);
    caster.hp = 0;
    expect(divineWardProtection(enc, ally)).toBeUndefined();
    caster.hp = caster.stats.maxHp;
    enc.timeMs = ward.endsAt;
    expect(divineWardProtection(enc, ally)).toBeUndefined();
  });

  it('only cues flashes for actual ranged mitigation and leaves shielded, piercing, and outside hits alone', () => {
    const demo = createSkillDemo('crusader', DIVINE_RETRIBUTION, room);
    const { encounter: enc } = demo;
    const [caster, ally] = enc.actors;
    demo.play();
    tickTo(enc, 700);
    const shooter = createSkillDemo('crusader', 'crusader-shield-slam', room).encounter.actors[1];
    for (const actor of [caster, ally, shooter]) ready(actor);
    enc.actors.push(shooter);
    caster.pos = { gx: .5, gy: .5 };
    ally.pos = { gx: 1, gy: .5 };
    shooter.pos = { gx: 3, gy: .5 };

    expect(hitWithProjectile(enc, shooter, ally)).toBe(75);
    expect(enc.events.find((event) => event.type === 'divine-ward-block')).toMatchObject({ target: ally.id, prevented: 25 });
    const hp = ally.hp;
    resolveEnemyAreaHit(enc, shooter, ally, 'raid-slam', enc.nextAttackId++, 100);
    expect(hp - ally.hp).toBe(100);
    expect(hitWithProjectile(enc, shooter, ally, true)).toBe(100);
    ally.shield = { amount: 100, untilMs: 5000, skillId: 'test' };
    expect(hitWithProjectile(enc, shooter, ally)).toBe(0);
    expect(ally.shield).toBeNull();
    ally.pos.gx = 2.01;
    expect(hitWithProjectile(enc, shooter, ally)).toBe(100);
    expect(enc.events.filter((event) => event.type === 'divine-ward-block')).toHaveLength(1);
  });

  it('mitigates the ranged hit before the active Devotion link redirects it', () => {
    const demo = createSkillDemo('crusader', 'crusader-devotion', room);
    const { encounter: enc } = demo;
    const caster = enc.actors[0];
    const ally = enc.actors.find((actor) => actor !== caster && actor.team === caster.team)!;
    const shooter = enc.actors.find((actor) => actor.team !== caster.team)!;
    demo.play();
    for (const actor of [ally, shooter]) ready(actor);
    ally.skillStates = [];
    ally.skillPower = {};
    shooter.pos = { gx: 3, gy: .5 };
    tickTo(enc, 700);
    for (const actor of [caster, ally]) ready(actor);
    expect(enc.ultimates?.some((cast) => cast.skillId === 'crusader-devotion' && cast.links.has(ally.id))).toBe(true);
    caster.divineWard = { startedAt: enc.timeMs, endsAt: enc.timeMs + 6000, reductionPct: 25 };
    expect(hitWithProjectile(enc, shooter, ally)).toBe(38);
    expect(caster.hp).toBe(963);
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'ultimate-cost', cost: 'redirect', amount: 37 }));
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'divine-ward-block', prevented: 25 }));
  });
});
