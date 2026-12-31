import { describe, expect, it } from 'vitest';
import { SKILL_TUNING } from './combatSkills';
import { createClassCombatant, createSkillDemo, queueManualSkill, stepEncounter, type Combatant, type Encounter } from './encounter';
import { CRYPT_ROOM } from './room';
import { SKILL_BY_ID } from './skills';

const room = { ...CRYPT_ROOM, walls: [] };
const catalytic = 'alchemist-catalytic-reaction';
const elixir = 'alchemist-experimental-elixir';
const tonic = 'alchemist-tonic-toss';
const run = (enc: Encounter, ms: number) => { while (enc.timeMs < ms) stepEncounter(enc); };
const grant = (actor: Combatant, id: string) => {
  actor.skillPower[id] = 1;
  actor.skillStates!.push({ skillId: id, cooldownMs: SKILL_BY_ID[id].cooldownMs, remainingMs: 0, lastActivationMs: null });
};

describe('Alchemist active skills', () => {
  it('targets the strongest Poison and applies the bonus and refresh per enemy', () => {
    const { encounter: enc } = createSkillDemo('alchemist', catalytic, room);
    const [hero, weak, strong] = enc.actors;
    const clean = createSkillDemo('alchemist', catalytic, room).encounter.actors[1];
    clean.id = 'clean';
    weak.pos = { gx: hero.pos.gx + 1.2, gy: hero.pos.gy };
    strong.pos = { gx: hero.pos.gx + 2.35, gy: hero.pos.gy };
    clean.pos = { gx: hero.pos.gx + 2.35, gy: hero.pos.gy + 1 };
    enc.actors.push(clean);
    hero.stats.magicAttack = 100;
    hero.stats.critChancePct = 0;
    hero.stats.aggroRange = 10;
    hero.cooldownMs = 0;
    for (const foe of [weak, strong, clean]) {
      foe.stats.element = 'neutral';
      foe.stats.mdef = 0;
    }
    weak.poison = { source: hero.id, skillId: 'alchemist-miasma-pool', damage: 3, untilMs: 1200, nextTickMs: 1800 };
    strong.bleed = { source: hero.id, skillId: 'rogue-venom-coating', damage: 7, untilMs: 1300, nextTickMs: 1800 };
    expect(queueManualSkill(enc, hero.id, catalytic)).toBe(true);
    run(enc, 1200);
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'skill-cast', skillId: catalytic, target: strong.id }));
    const impact = enc.events.find((event) => event.type === 'catalytic-impact')!;
    expect(impact.poisoned).toHaveLength(2);
    for (const [foe, damage] of [[weak, 182], [strong, 182], [clean, 140]] as const) {
      expect(enc.events).toContainEqual(expect.objectContaining({ type: 'hit', skillId: catalytic, target: foe.id, damage }));
    }
    expect(weak.poison).toMatchObject({ untilMs: impact.t + 2000, nextTickMs: 1800 });
    expect(strong.bleed).toMatchObject({ untilMs: impact.t + 4000, nextTickMs: 1800 });
    expect(clean.poison).toBeNull();
    expect(SKILL_BY_ID[catalytic].cooldownMs).toBe(14000);
  });

  it('applies the MATK, MP cost and outgoing healing bonuses for eight seconds', () => {
    const demo = createSkillDemo('alchemist', elixir, room);
    const enc = demo.encounter;
    const hero = enc.actors[0];
    const ally = createClassCombatant({
      id: 'ally', classId: 'warden', team: 'hero', pos: { gx: hero.pos.gx + 1, gy: hero.pos.gy }, facing: 'se',
      stats: { maxHp: 300, aggroRange: 0 },
    });
    const foe = createSkillDemo('alchemist', catalytic, room).encounter.actors[1];
    foe.pos = { gx: hero.pos.gx + 2, gy: hero.pos.gy };
    enc.actors.push(ally, foe);
    ally.hp = 50;
    hero.stats.magicAttack = 100;
    hero.stats.aggroRange = 10;
    hero.stats.mpRegenPerSec = 0;
    hero.stats.maxMp = 200;
    hero.mp = 200;
    demo.play();
    run(enc, 700);
    const release = enc.events.find((event) => event.type === 'experimental-elixir')!;
    expect(release.untilMs - release.t).toBeCloseTo(8000);
    grant(hero, tonic);
    while (hero.attack && enc.timeMs < 2500) stepEncounter(enc);
    expect(hero.attack).toBeNull();
    hero.cooldownMs = 0;
    expect(queueManualSkill(enc, hero.id, tonic)).toBe(true);
    run(enc, enc.timeMs + 2000);
    const tune = SKILL_TUNING.tonicToss;
    expect(enc.events).toContainEqual(expect.objectContaining({
      type: 'heal', skillId: tonic, target: ally.id, amount: Math.round((tune.base + 120 * tune.matkMul) * 1.1),
    }));
    expect(hero.mp).toBe(200 - Math.round(SKILL_BY_ID[tonic].manaCost * 0.85));
    run(enc, release.untilMs + 50);
    expect(hero.experimentalElixirUntilMs).toBeUndefined();
    expect(SKILL_BY_ID[elixir].cooldownMs).toBe(25000);
  });
});
