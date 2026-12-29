import { describe, expect, it } from 'vitest';
import { SKILL_TUNING } from './combatSkills';
import { createSkillDemo, queueManualSkill, stepEncounter, type Combatant, type Encounter } from './encounter';
import { SHADOW_CLONE_TECHNIQUE, THUNDER_SEAL } from './ninjaSkills';
import { CRYPT_ROOM } from './room';
import { SKILL_BY_ID } from './skills';

const room = { ...CRYPT_ROOM, walls: [] };
const run = (enc: Encounter, ms: number) => { while (enc.timeMs < ms) stepEncounter(enc); };
const hitEvents = (enc: Encounter) =>
  enc.events.filter((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit');
const grant = (actor: Combatant, id: string, power = 1) => {
  actor.skillPower[id] = power;
  if (!actor.skillStates!.some((s) => s.skillId === id)) {
    actor.skillStates!.push({ skillId: id, cooldownMs: SKILL_BY_ID[id].cooldownMs, remainingMs: 0, lastActivationMs: null });
  }
};

describe('Ninja rebalance — Physical Assassin / Magical Ninpou', () => {
  it('verifies updated cooldowns, MP costs, and Smoke Veil retreat/Shadow Reflex buffs', () => {
    expect(SKILL_BY_ID['ninja-caltrops'].cooldownMs).toBe(8000);
    expect(SKILL_BY_ID['ninja-caltrops'].manaCost).toBe(8);
    expect(SKILL_BY_ID[SHADOW_CLONE_TECHNIQUE].cooldownMs).toBe(14000);
    expect(SKILL_BY_ID[SHADOW_CLONE_TECHNIQUE].manaCost).toBe(14);
    expect(SKILL_BY_ID['ninja-ninpou-flame'].cooldownMs).toBe(9000);
    expect(SKILL_BY_ID['ninja-ninpou-flame'].manaCost).toBe(8);
    expect(SKILL_BY_ID['ninja-shadow-star'].cooldownMs).toBe(7000);
    expect(SKILL_BY_ID['ninja-shadow-star'].manaCost).toBe(10);
    expect(SKILL_BY_ID['ninja-shuriken-fan'].cooldownMs).toBe(6500);
    expect(SKILL_BY_ID['ninja-shuriken-fan'].manaCost).toBe(12);
    expect(SKILL_BY_ID[THUNDER_SEAL].cooldownMs).toBe(10000);
    expect(SKILL_BY_ID[THUNDER_SEAL].manaCost).toBe(12);
    expect(SKILL_BY_ID['ninja-phantom-clone-ambush'].cooldownMs).toBe(45000);
    expect(SKILL_BY_ID['ninja-phantom-clone-ambush'].manaCost).toBe(28);
    expect(SKILL_BY_ID['ninja-smoke-veil'].cooldownMs).toBe(9000);
    expect(SKILL_BY_ID['ninja-smoke-veil'].manaCost).toBe(6);
    expect(SKILL_TUNING.smokeVeil.retreatTiles).toBe(1.5);
    expect(SKILL_TUNING.smokeVeil.triggerRange).toBe(1.35);
    expect(SKILL_TUNING.shadowReflex.speedPct).toBe(20);
    expect(SKILL_TUNING.shadowReflex.castSpeedPct).toBe(15);
    expect(SKILL_TUNING.shadowReflex.durationMs).toBe(3000);
  });

  it('Ninpou: Thunder Seal deals 135% MATK Wind magic vs MDEF, applies 6s seal and 20% move slow', () => {
    const demo = createSkillDemo('ninja', THUNDER_SEAL, room);
    const enc = demo.encounter;
    const [hero, foe] = enc.actors;
    hero.stats.damage = 20;
    hero.stats.magicAttack = 100;
    hero.stats.critChancePct = 0;
    hero.stats.hit = 1000;
    foe.stats.maxHp = foe.hp = 3000;
    foe.stats.def = 80;
    foe.stats.mdef = 15;
    foe.stats.element = 'neutral';
    foe.pos = { gx: hero.pos.gx + 4.5, gy: hero.pos.gy };
    demo.play();
    run(enc, 900);
    const sealHit = hitEvents(enc).find((h) => h.skillId === THUNDER_SEAL);
    expect(sealHit?.damage).toBe(135);
    expect(sealHit?.hpLost).toBe(120); // 135 - 15 MDEF (ignores 80 DEF)
    expect(foe.thunderSeal?.untilMs).toBeGreaterThan(enc.timeMs + 5000);
    expect(foe.thunderSealSlowUntilMs).toBeGreaterThan(enc.timeMs + 2000);
  });

  it('Ninpou Flame deals 165% MATK Fire magic and triggers fixed 90% MATK Overload AoE on Thunder Seal', () => {
    const demo = createSkillDemo('ninja', 'ninja-ninpou-flame', room);
    const enc = demo.encounter;
    const [hero, target] = enc.actors;
    enc.actors = [hero, target];
    const nearby = createSkillDemo('ninja', 'ninja-ninpou-flame', room).encounter.actors[1];
    nearby.id = 'nearby';
    nearby.stats.maxHp = nearby.hp = 3000;
    nearby.stats.mdef = 0;
    nearby.stats.element = 'neutral';
    nearby.pos = { gx: target.pos.gx + 1.2, gy: target.pos.gy };
    enc.actors.push(nearby);

    hero.stats.damage = 10;
    hero.stats.magicAttack = 100;
    hero.stats.critChancePct = 0;
    hero.skillPower['ninja-ninpou-flame'] = 1.45; // +45% flame damage only
    target.stats.maxHp = target.hp = 3000;
    target.stats.def = 90;
    target.stats.mdef = 0;
    target.stats.element = 'neutral';
    target.thunderSeal = { sourceId: hero.id, untilMs: 10_000, power: 2.0 }; // power must NOT scale Overload

    demo.play();
    run(enc, 1800);
    const flameHit = hitEvents(enc).find((h) => h.skillId === 'ninja-ninpou-flame' && h.target === target.id);
    expect(flameHit?.damage).toBe(239); // round(100 * 1.65 * 1.45)
    expect(target.thunderSeal).toBeNull();
    const overloadHits = hitEvents(enc).filter((h) => h.skillId === THUNDER_SEAL);
    expect(overloadHits).toHaveLength(2); // target + nearby within 1.5 tiles
    expect(overloadHits.every((h) => h.damage === 90 && !h.critical)).toBe(true);
  });

  it('Shadow Star deals 190% ATK Shadow physical and triggers fixed 110% MATK Shadow Discharge magic on Thunder Seal', () => {
    const demo = createSkillDemo('ninja', 'ninja-shadow-star', room);
    const enc = demo.encounter;
    const [hero, target] = enc.actors;
    hero.stats.damage = 100;
    hero.stats.magicAttack = 80;
    hero.stats.hit = 1000;
    hero.stats.critChancePct = 0;
    target.stats.maxHp = target.hp = 3000;
    target.stats.def = 20;
    target.stats.mdef = 10;
    target.stats.element = 'neutral';
    target.thunderSeal = { sourceId: hero.id, untilMs: 10_000, power: 2.0 };

    demo.play();
    run(enc, 1400);
    const starHit = hitEvents(enc).find((h) => h.skillId === 'ninja-shadow-star' && h.target === target.id);
    expect(starHit?.damage).toBe(190);
    expect(starHit?.hpLost).toBe(170); // 190 - 20 DEF
    expect(target.thunderSeal).toBeNull();
    const dischargeHit = hitEvents(enc).find((h) => h.skillId === THUNDER_SEAL && h.target === target.id);
    expect(dischargeHit?.damage).toBe(88); // round(80 * 1.1), fixed
    expect(dischargeHit?.hpLost).toBe(78); // 88 - 10 MDEF
    expect(dischargeHit?.critical).toBe(false);
  });

  it('Shadow Clone Technique matches physical/magical trigger type, stays fixed across levels, and caps at 5 echoes (1 per cast)', () => {
    // Physical trigger
    const phys = createSkillDemo('ninja', 'ninja-caltrops', room);
    const pEnc = phys.encounter;
    const [pHero, pFoe1] = pEnc.actors;
    const pFoe2 = createSkillDemo('ninja', 'ninja-caltrops', room).encounter.actors[1];
    pFoe2.id = 'foe-2';
    pFoe2.stats.maxHp = pFoe2.hp = 3000;
    pFoe2.stats.def = 10;
    pFoe2.stats.mdef = 90;
    pFoe2.stats.element = 'neutral';
    pFoe2.pos = { gx: pFoe1.pos.gx + 0.5, gy: pFoe1.pos.gy };
    pEnc.actors.push(pFoe2);
    pHero.stats.damage = 100;
    pHero.stats.magicAttack = 200;
    pHero.stats.hit = 1000;
    pHero.stats.critChancePct = 0;
    pFoe1.stats.maxHp = pFoe1.hp = 3000;
    pFoe1.stats.def = 10;
    pFoe1.stats.mdef = 90;
    pFoe1.stats.element = 'neutral';
    pHero.shadowClones = { startedAt: 0, untilMs: 6000, charges: 5, power: 2.0, echoedAttackIds: new Set() };
    phys.play();
    run(pEnc, 1200);
    const physCloneHits = hitEvents(pEnc).filter((h) => h.skillId === SHADOW_CLONE_TECHNIQUE);
    expect(physCloneHits).toHaveLength(2); // 1 trigger for multi-target AoE -> 2 clone hits
    expect(physCloneHits.every((h) => h.damage === 25 && h.hpLost === 15 && !h.critical)).toBe(true); // 25% ATK vs 10 DEF, fixed
    expect(pHero.shadowClones.charges).toBe(4);
    expect(pFoe1.caltropsSlowUntilMs).toBeGreaterThan(pEnc.timeMs);

    // Magical trigger
    const mag = createSkillDemo('ninja', THUNDER_SEAL, room);
    const mEnc = mag.encounter;
    const [mHero, mFoe] = mEnc.actors;
    mHero.stats.damage = 40;
    mHero.stats.magicAttack = 120;
    mHero.stats.critChancePct = 0;
    mFoe.stats.maxHp = mFoe.hp = 3000;
    mFoe.stats.def = 90;
    mFoe.stats.mdef = 5;
    mFoe.stats.element = 'neutral';
    mHero.shadowClones = { startedAt: 0, untilMs: 6000, charges: 5, power: 2.0, echoedAttackIds: new Set() };
    mag.play();
    run(mEnc, 900);
    const magCloneHits = hitEvents(mEnc).filter((h) => h.skillId === SHADOW_CLONE_TECHNIQUE);
    expect(magCloneHits).toHaveLength(2);
    expect(magCloneHits.every((h) => h.damage === 30 && h.hpLost === 25 && !h.critical)).toBe(true); // 25% MATK vs 5 MDEF, fixed
    expect(mHero.shadowClones.charges).toBe(4);
  });

  it('Shadow Reflex restores 3 MP on 4th basic attack and 3rd offensive Ninpou cast with shared 2s ICD, ignoring clone/reaction hits', () => {
    const demo = createSkillDemo('ninja', 'ninja-shuriken-throw', room);
    const enc = demo.encounter;
    const [hero, foe] = enc.actors;
    hero.stats.damage = 40;
    hero.stats.magicAttack = 100;
    hero.stats.hit = 1000;
    hero.stats.maxMp = 50;
    hero.stats.mpRegenPerSec = 0;
    hero.stats.attackSpeedPct = 80;
    hero.mp = 10;
    hero.skillPower['ninja-shadow-reflex'] = 1;
    // Active clones must NOT count toward basic hit counter
    hero.shadowClones = { startedAt: 0, untilMs: 6000, charges: 5, power: 1, echoedAttackIds: new Set() };
    foe.stats.maxHp = foe.hp = 5000;
    foe.stats.def = 0;
    foe.stats.moveSpeed = 0;
    foe.stats.damage = 0;
    foe.cooldownMs = 99999;
    hero.stats.aggroRange = 10;
    hero.cooldownMs = 0;

    // Wait until exactly 4 basic hits have landed; record MP right before the 4th hit
    let mpBeforeFourth = hero.mp;
    while (enc.timeMs < 6000) {
      const prevCount = hitEvents(enc).filter((h) => h.attacker === hero.id && !h.skillId).length;
      const prevMp = hero.mp;
      stepEncounter(enc);
      const basics = hitEvents(enc).filter((h) => h.attacker === hero.id && !h.skillId);
      if (prevCount === 3 && basics.length === 4) {
        mpBeforeFourth = prevMp;
        break;
      }
    }
    // 4th basic hit restores exactly +3 MP via Shadow Reflex
    expect(hero.mp - mpBeforeFourth).toBe(3);
    expect(hero.shadowReflex?.mpReadyAtMs).toBeGreaterThan(enc.timeMs);

    // 3rd offensive Ninpou cast restores 3 MP after 2s ICD
    hero.mp = 40;
    grant(hero, THUNDER_SEAL);
    hero.shadowReflex!.mpReadyAtMs = 0;
    for (let i = 0; i < 3; i++) {
      hero.skillStates!.find((s) => s.skillId === THUNDER_SEAL)!.remainingMs = 0;
      hero.cooldownMs = 0;
      hero.mp = 20;
      expect(queueManualSkill(enc, hero.id, THUNDER_SEAL)).toBe(true);
      run(enc, enc.timeMs + 700);
    }
    // 3rd cast spent 12 MP (20 -> 8) and restored 3 MP -> 11
    expect(hero.mp).toBe(11);
  });

  it('auto-combat prioritizes Shadow Clone before offensive skills and Thunder Seal before Ninpou Flame / Shadow Star', () => {
    const demo = createSkillDemo('ninja', SHADOW_CLONE_TECHNIQUE, room);
    const enc = demo.encounter;
    const [hero, foe] = enc.actors;
    enc.actors = [hero, foe];
    enc.skillMode = 'auto';
    hero.cooldownMs = 0;
    hero.stats.maxMp = 100;
    hero.mp = 100;
    hero.stats.magicAttack = 100;
    hero.stats.damage = 100;
    hero.stats.hit = 1000;
    hero.stats.aggroRange = 10;
    hero.stats.recoveryMs = 300;
    hero.stats.attackSpeedPct = 80;
    foe.stats.maxHp = foe.hp = 5000;
    foe.stats.moveSpeed = 0;
    foe.cooldownMs = 99999;
    foe.pos = { gx: hero.pos.gx + 3, gy: hero.pos.gy };
    grant(hero, SHADOW_CLONE_TECHNIQUE);
    grant(hero, THUNDER_SEAL);
    grant(hero, 'ninja-ninpou-flame');
    grant(hero, 'ninja-shadow-star');

    run(enc, 4000);
    const casts = enc.events
      .filter((e): e is Extract<typeof e, { type: 'skill-cast' }> => e.type === 'skill-cast' && e.actor === hero.id)
      .map((e) => e.skillId);
    expect(casts[0]).toBe(SHADOW_CLONE_TECHNIQUE);
    expect(casts[1]).toBe(THUNDER_SEAL);
    expect(casts[2]).toBe('ninja-shadow-star'); // Single target -> prefers Shadow Discharge
  });
});
