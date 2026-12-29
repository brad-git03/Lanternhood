import { describe, expect, it } from 'vitest';
import { createEncounter, stepEncounter, type Encounter, type EncounterEvent } from './encounter';
import { createTroopProgress } from './progression';
import { AEGIS_REPRISAL, GUARDIANS_COVENANT, SANCTIFIED_BASTION } from './crusaderSkills';
import { GRAND_CROSS_CATHEDRAL } from './grandCrossCathedral';
import { SKILL_BY_ID } from './skills';
import { SKILL_TUNING } from './combatSkills';

const cellCenter = (gx: number, gy: number) => ({ gx: gx + 0.5, gy: gy + 0.5 });
const advance = (e: Encounter, ms: number) => {
  const end = e.timeMs + ms;
  while (e.timeMs < end) stepEncounter(e);
};

function makeCrusaderEncounter(
  activeSkills: string[],
  opts: { withAlly?: boolean; enemyDamage?: number; enemyElement?: 'neutral' | 'undead'; crusaderHpFrac?: number; storedRetribution?: number } = {},
) {
  const troops: Array<{ id: 'crusader' | 'wizard'; pos: { gx: number; gy: number }; facing: 'se' }> = [
    { id: 'crusader', pos: cellCenter(0, -1), facing: 'se' },
  ];
  if (opts.withAlly) troops.push({ id: 'wizard', pos: cellCenter(-1, -1), facing: 'se' });
  const enc = createEncounter(
    {
      id: 'test-crusader-rework',
      label: 'crusader rework test',
      warden: { pos: cellCenter(-3, 3), facing: 'ne' },
      troops,
      waves: [[{
        id: 'foe-1',
        kind: 'skeleton' as const,
        pos: cellCenter(1, -1),
        facing: 'sw' as const,
        stats: { maxHp: 8000, def: 0, mdef: 0, flee: 0, moveSpeed: 0, damage: opts.enemyDamage ?? 100, aggroRange: 9 },
      }]],
    },
    {
      seed: 31,
      skillLevels: Object.fromEntries(activeSkills.map((s) => [s, 1])),
      equippedActiveSkills: { crusader: activeSkills, ...(opts.withAlly ? { wizard: [] } : {}) },
    },
  );
  enc.actors = enc.actors.filter((a) => a.id !== 'warden');
  const crusader = enc.actors.find((a) => a.id === 'crusader')!;
  const ally = enc.actors.find((a) => a.id === 'wizard');
  const foe = enc.actors.find((a) => a.team !== crusader.team)!;
  crusader.stats.maxHp = 2000;
  crusader.hp = opts.crusaderHpFrac !== undefined ? Math.round(2000 * opts.crusaderHpFrac) : 2000;
  crusader.stats.damage = 100;
  crusader.stats.magicAttack = 100;
  crusader.stats.critChancePct = 0;
  crusader.stats.hit = 999;
  crusader.stats.skillDamagePct = 0;
  crusader.mp = 200;
  crusader.stats.maxMp = 200;
  if (opts.storedRetribution !== undefined) {
    crusader.crusaderRetribution = { amount: opts.storedRetribution, untilMs: enc.timeMs + 8000 };
  }
  if (ally) {
    ally.stats.maxHp = 1000;
    ally.hp = 1000;
    ally.stats.def = 0;
    ally.stats.flee = 0;
    ally.pos = cellCenter(0.5, -1); // closer to enemy so enemy targets ally
  }
  foe.stats.element = opts.enemyElement ?? 'neutral';
  foe.stats.def = 0;
  foe.stats.mdef = 0;
  foe.stats.hit = 999;
  return { enc, crusader, ally, foe };
}

describe('Crusader skill rework (Guardian’s Covenant, Aegis Reprisal, Sanctified Bastion)', () => {
  it('auto-migrates Divine Retribution, Shield Slam, and Consecrated Ground saves', () => {
    const prog = createTroopProgress({
      activeSkillSlots: ['crusader-divine-retribution', 'crusader-shield-slam', 'crusader-consecrated-ground', null],
    });
    expect(prog.activeSkillSlots[0]).toBe(GUARDIANS_COVENANT);
    expect(prog.activeSkillSlots[1]).toBe(AEGIS_REPRISAL);
    expect(prog.activeSkillSlots[2]).toBe(SANCTIFIED_BASTION);
  });

  it('raises Guardian’s Covenant, shields nearby ally (6% Crusader Max HP), intercepts 25% HP damage, and stores Retribution once', () => {
    const { enc, crusader, ally } = makeCrusaderEncounter([GUARDIANS_COVENANT], { withAlly: true, enemyDamage: 300 });
    advance(enc, 3200);

    expect(enc.events.some((e) => e.type === 'covenant-cast' && e.actor === crusader.id)).toBe(true);
    // Ally received 6% of Crusader Max HP = 120 shield (<= 15% of ally 1000 HP = 150)
    const shieldEv = enc.events.find(
      (e): e is Extract<EncounterEvent, { type: 'shield' }> =>
        e.type === 'shield' && e.skillId === GUARDIANS_COVENANT && e.target === ally!.id,
    );
    expect(shieldEv?.amount).toBe(120);

    const intercept = enc.events.find((e) => e.type === 'covenant-intercept' && e.crusader === crusader.id && e.ally === ally!.id);
    expect(intercept).toBeDefined();
    expect(crusader.crusaderRetribution?.amount ?? 0).toBeGreaterThan(0);
    // Crusader never drops below 20% HP floor from interception
    expect(crusader.hp).toBeGreaterThanOrEqual(400);
  });

  it('consumes Stored Retribution on Aegis Reprisal (capped at 200% ATK), weakens enemy physical damage by 15%, and does not knock back', () => {
    // 100 ATK, 2000 Max HP (4% = 80), 200 Stored Retribution (35% = 70) -> bonus 150 capped at 90% ATK (90) -> 110 + 90 = 200!
    const { enc, crusader, foe } = makeCrusaderEncounter([AEGIS_REPRISAL], { storedRetribution: 200 });
    const foePosBefore = { ...foe.pos };
    advance(enc, 1500);

    expect(enc.events.some((e) => e.type === 'aegis-reprisal' && e.source === crusader.id)).toBe(true);
    const hit = enc.events.find(
      (e): e is Extract<EncounterEvent, { type: 'hit' }> =>
        e.type === 'hit' && e.skillId === AEGIS_REPRISAL && e.target === foe.id,
    );
    expect(hit?.element).toBe('holy');
    expect(hit?.hpLost).toBe(200);
    expect(crusader.crusaderRetribution).toBeNull();
    expect(foe.aegisPhysWeakenUntilMs ?? 0).toBeGreaterThan(enc.timeMs);
    expect(foe.pos).toEqual(foePosBefore); // No knockback!
  });

  it('consecrates Sanctified Bastion for 3 Holy magic pulses (40% MATK each, strong vs Undead) and cleanses 1 debuff on ally first entry', () => {
    const { enc, crusader, ally, foe } = makeCrusaderEncounter([SANCTIFIED_BASTION], { withAlly: true, enemyElement: 'undead' });
    crusader.stats.damage = 20;
    crusader.stats.magicAttack = 100;
    ally!.bleed = { source: foe.id, damage: 5, nextTickMs: enc.timeMs + 1000, untilMs: enc.timeMs + 5000 };
    advance(enc, 4600);

    const pulses = enc.events.filter((e) => e.type === 'sanctified-bastion-pulse');
    expect(pulses).toHaveLength(3);
    const hits = enc.events.filter(
      (e): e is Extract<EncounterEvent, { type: 'hit' }> =>
        e.type === 'hit' && e.skillId === SANCTIFIED_BASTION && e.target === foe.id,
    );
    expect(hits).toHaveLength(3);
    expect(hits.every((h) => h.element === 'holy' && h.hpLost >= 40)).toBe(true);
    // Debuff cleansed on first entry!
    expect(ally!.bleed).toBeNull();
  });

  it('verifies updated cooldowns, MP costs, Divine Intervention cap, Judgement Smite MATK, and Bastion of Faith re-arm', () => {
    expect(SKILL_BY_ID['crusader-enrage-call'].cooldownMs).toBe(8000);
    expect(SKILL_BY_ID['crusader-enrage-call'].manaCost).toBe(10);
    expect(SKILL_TUNING.enrageCall.durationMs).toBe(4000);
    expect(SKILL_TUNING.enrageCall.damageReduction).toBe(0.3);
    expect(SKILL_TUNING.enrageCall.radiusTiles).toBe(3);
    expect(SKILL_BY_ID['crusader-judgement-smite'].cooldownMs).toBe(5500);
    expect(SKILL_BY_ID['crusader-judgement-smite'].manaCost).toBe(10);
    expect(SKILL_TUNING.judgementSmite.damageMul).toBe(1.8);
    expect(SKILL_BY_ID['crusader-divine-intervention'].cooldownMs).toBe(10000);
    expect(SKILL_BY_ID['crusader-divine-intervention'].manaCost).toBe(12);
    expect(SKILL_TUNING.divineIntervention.hpBelow).toBe(0.6);
    expect(SKILL_TUNING.divineIntervention.shieldFraction).toBe(0.22);
    expect(SKILL_TUNING.divineIntervention.recipientCapFraction).toBe(0.25);
    expect(SKILL_TUNING.divineIntervention.durationMs).toBe(6000);
    expect(SKILL_BY_ID['crusader-bastion-of-faith'].cooldownMs).toBe(12000);
    expect(SKILL_BY_ID['crusader-bastion-of-faith'].manaCost).toBe(0);
    expect(SKILL_TUNING.bastionOfFaith.shieldFraction).toBe(0.25);
    expect(SKILL_TUNING.bastionOfFaith.durationMs).toBe(5000);

    // Divine Intervention: 22% of 2000 = 440, capped at 25% of 1000 ally Max HP = 250
    const di = makeCrusaderEncounter(['crusader-divine-intervention'], { withAlly: true, enemyDamage: 0 });
    di.ally!.hp = 550; // 55% < 60% trigger
    advance(di.enc, 900);
    expect(di.ally!.shield?.amount).toBe(250);

    // Judgement Smite uses MATK vs MDEF (ignores DEF)
    const smite = makeCrusaderEncounter(['crusader-judgement-smite'], { enemyDamage: 0 });
    smite.crusader.stats.damage = 10;
    smite.crusader.stats.magicAttack = 100;
    smite.foe.monster = null;
    smite.foe.stats.def = 90;
    smite.foe.stats.mdef = 10;
    advance(smite.enc, 2200);
    const smiteHit = smite.enc.events.find(
      (e): e is Extract<EncounterEvent, { type: 'hit' }> => e.type === 'hit' && e.skillId === 'crusader-judgement-smite',
    );
    expect(smiteHit?.damage).toBe(180);
    expect(smiteHit?.hpLost).toBe(170);

    // Bastion of Faith: triggers < 40% HP (25% Max HP = 500, 0 MP), stays disarmed until HP > 45%
    const bof = makeCrusaderEncounter([], { enemyDamage: 10, crusaderHpFrac: 0.39 });
    bof.crusader.skillPower['crusader-bastion-of-faith'] = 1;
    bof.crusader.skillStates!.push({ skillId: 'crusader-bastion-of-faith', cooldownMs: 12000, remainingMs: 0, lastActivationMs: null });
    bof.crusader.stats.mpRegenPerSec = 0;
    bof.crusader.mp = 0;
    advance(bof.enc, 1500);
    expect(bof.crusader.shield?.amount).toBeGreaterThan(0);
    expect(bof.crusader.bastionOfFaithDisarmed).toBe(true);
    // Re-arms once HP rises above 45%
    bof.crusader.hp = Math.round(bof.crusader.stats.maxHp * 0.46);
    advance(bof.enc, 50);
    expect(bof.crusader.bastionOfFaithDisarmed).toBe(false);
  });

  it('Retribution retaliates with capped ATK+MaxHP Holy physical (1s ICD, no crit) and restores 3 MP on shield absorb (3s ICD)', () => {
    const { enc, crusader, foe } = makeCrusaderEncounter([], { enemyDamage: 50 });
    crusader.skillPower['crusader-retribution'] = 1;
    crusader.stats.damage = 100;
    crusader.stats.maxHp = 2000; // 25% ATK (25) + 3% Max HP (60) = 85, capped at 60% ATK = 60
    crusader.stats.critChancePct = 100; // must NOT crit
    crusader.stats.mpRegenPerSec = 0;
    crusader.mp = 10;
    crusader.cooldownMs = 99999;
    crusader.shield = { amount: 500, untilMs: 10_000, skillId: 'crusader-bastion-of-faith' };
    foe.stats.attackSpeedPct = 100;
    advance(enc, 1500);
    const retHits = enc.events.filter(
      (e): e is Extract<EncounterEvent, { type: 'hit' }> => e.type === 'hit' && e.skillId === 'crusader-retribution',
    );
    expect(retHits.length).toBeGreaterThanOrEqual(1);
    expect(retHits[0].damage).toBe(60);
    expect(retHits[0].critical).toBe(false);
    expect(retHits[0].element).toBe('holy');
    // Shield absorption restored +3 MP once (3s ICD blocks second restore within 1.5s)
    expect(crusader.mp).toBe(13);
  });

  it('uses strongest Crusader DR instead of stacking and keeps Aegis Reprisal bonus fixed across levels', () => {
    // Non-stacking DR: Enrage Call (30%) + Sanctified Bastion (10%) -> 30% only (100 -> 70, not 63)
    const { enc, crusader, foe } = makeCrusaderEncounter([SANCTIFIED_BASTION], { enemyDamage: 100 });
    crusader.stats.def = 0;
    crusader.stats.flee = 0;
    crusader.crusaderDr = { reduction: 0.3, untilMs: 10_000 };
    crusader.cooldownMs = 99999;
    enc.sanctifiedBastions = [{
      id: 1, sourceId: crusader.id, team: crusader.team, center: { ...crusader.pos },
      startedAt: 0, untilMs: 10_000, power: 1, pulsesFired: 3, cleansedAllies: new Set(),
    }];
    advance(enc, 1600);
    const hitOnCrusader = enc.events.find(
      (e): e is Extract<EncounterEvent, { type: 'hit' }> => e.type === 'hit' && e.attacker === foe.id && e.target === crusader.id,
    );
    expect(hitOnCrusader?.hpLost).toBe(70);

    // Aegis Reprisal Lv.4 (power 1.45): base 110% * 1.45 = 159.5 + fixed capped 90 = 250
    const rep = makeCrusaderEncounter([AEGIS_REPRISAL], { storedRetribution: 200 });
    rep.crusader.skillPower[AEGIS_REPRISAL] = 1.45;
    advance(rep.enc, 1500);
    const repHit = rep.enc.events.find(
      (e): e is Extract<EncounterEvent, { type: 'hit' }> => e.type === 'hit' && e.skillId === AEGIS_REPRISAL,
    );
    expect(repHit?.hpLost).toBe(250);
  });

  it('Grand Cross Cathedral uses adaptive max(ATK, MATK) and shields/protects nearby allies', () => {
    const { enc, crusader, ally, foe } = makeCrusaderEncounter([GRAND_CROSS_CATHEDRAL], { withAlly: true, enemyDamage: 0 });
    crusader.stats.damage = 40;
    crusader.stats.magicAttack = 100; // MATK > ATK -> magical
    foe.stats.def = 90;
    foe.stats.mdef = 10;
    advance(enc, 2700);
    const hits = enc.events.filter(
      (e): e is Extract<EncounterEvent, { type: 'hit' }> => e.type === 'hit' && e.skillId === GRAND_CROSS_CATHEDRAL && e.target === foe.id,
    );
    expect(hits).toHaveLength(4);
    // 180 MATK * 1.4 vs skeleton (undead) = 252 - 10 MDEF = 242 (ignores 90 DEF)
    expect(hits.every((h) => h.hpLost === 242)).toBe(true);
    // Ally received 8% of Crusader 2000 Max HP = 160, capped at 15% of ally 1000 Max HP = 150
    const allyShield = enc.events.find(
      (e): e is Extract<EncounterEvent, { type: 'shield' }> => e.type === 'shield' && e.skillId === GRAND_CROSS_CATHEDRAL && e.target === ally!.id,
    );
    expect(allyShield?.amount).toBe(150);
    expect(ally!.grandCrossAllyDrUntilMs ?? 0).toBeGreaterThan(enc.timeMs);
  });
});
