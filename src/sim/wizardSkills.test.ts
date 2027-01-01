import { describe, expect, it, vi } from 'vitest';
import { createEncounter, queueManualSkill, stepEncounter, type Encounter } from './encounter';
import { SKILL_COMBAT_BY_ID, skillCastMs, wizardArcaneConduitMp } from './combatSkills';
import * as equipment from './equipment';
import { createProgression } from './progression';
import { SKILL_BY_ID, skillHitCount } from './skills';
import { deriveStats, WIZARD_TROOP } from './troops';

const cellCenter = (gx: number, gy: number) => ({ gx: gx + 0.5, gy: gy + 0.5 });

function advance(enc: Encounter, ms: number): void {
  const end = enc.timeMs + ms;
  while (enc.timeMs < end) stepEncounter(enc);
}

describe('Wizard Rebalance', () => {
  it('adds equipment Firebolt damage to general rolled skill damage on both hits', () => {
    const firebolt = 'wizard-firebolt';
    const otherSkill = 'wizard-jupitel-blast';
    const catalog = vi.spyOn(equipment, 'getEquipmentDef').mockImplementation((id) => {
      const item = equipment.EQUIPMENT_BY_ID[id];
      if (id !== 'ashwood-wand' && id !== 'lantern-charm') return item;
      const amount = id === 'ashwood-wand' ? 6 : 4;
      const bonus = equipment.parseEquipmentBonuses(id, [['damageBySkillPct', firebolt, amount]]);
      return { ...item, damageBySkillPct: bonus.damageBySkillPct };
    });
    try {
      const stats = deriveStats(WIZARD_TROOP, createProgression().attributes, {
        weapon: 'ashwood-wand', accessory1: 'inst:1',
      }, undefined, undefined, {
        equipInstances: {
          'inst:1': { id: 'inst:1', itemId: 'lantern-charm', options: [{ stat: 'skillDamagePct', value: 5, tier: 'green' }] },
        },
      });
      expect(stats.skillDamagePct).toBe(5);
      expect(stats.damageBySkillPct).toEqual({ [firebolt]: 10 });
      const enc = createEncounter({
        id: 'skill-bonus-test', label: 'Skill bonus test',
        warden: { pos: cellCenter(-8, 0), facing: 'se' },
        troops: [{ id: 'wizard', pos: cellCenter(0, 2), facing: 'se' }],
        waves: [[{ id: 'foe', kind: 'skeleton', pos: cellCenter(1, 2), facing: 'nw',
          stats: { element: 'neutral', maxHp: 5000, mdef: 0, damage: 0, moveSpeed: 0 } }]],
      }, {
        seed: 17, skillMode: 'manual', equippedActiveSkills: { wizard: [firebolt, otherSkill] },
        troopStats: { wizard: { ...stats, magicAttack: 100, critChancePct: 0, maxMp: 200 } },
      });
      enc.actors = enc.actors.filter((actor) => actor.id !== 'warden');
      const wizard = enc.actors.find((actor) => actor.id === 'wizard')!;
      wizard.skillPower[firebolt] = 1;
      wizard.skillPower[otherSkill] = 1;
      const damage = (id: string) => enc.events.flatMap((event) =>
        event.type === 'hit' && event.skillId === id ? [event.damage] : []);

      expect(queueManualSkill(enc, wizard.id, firebolt)).toBe(true);
      advance(enc, 1200);
      expect(damage(firebolt)).toEqual([102, 102]); // round(89 × 1.15), once per hit

      expect(queueManualSkill(enc, wizard.id, otherSkill)).toBe(true);
      advance(enc, 2400);
      expect(damage(otherSkill)).toEqual([105, 105, 105]);
    } finally {
      catalog.mockRestore();
    }
  });

  it('validates fixed hit counts (Firebolt 2, Jupitel Blast 3), Meteor Storm 0.9s min cast, Arcane Conduit 6-12 MP, and config values', () => {
    // Hit-count progression removed on Firebolt (fixed 2) and Jupitel Blast (fixed 3)
    expect(skillHitCount('wizard-firebolt', 1)).toBe(2);
    expect(skillHitCount('wizard-firebolt', 10)).toBe(2);
    expect(SKILL_BY_ID['wizard-firebolt'].cooldownMs).toBe(2000);
    expect(SKILL_BY_ID['wizard-firebolt'].manaCost).toBe(8);
    expect(skillCastMs('wizard-firebolt', 1, 0)).toBe(250);

    expect(skillHitCount('wizard-jupitel-blast', 1)).toBe(3);
    expect(skillHitCount('wizard-jupitel-blast', 10)).toBe(3);
    expect(SKILL_BY_ID['wizard-jupitel-blast'].cooldownMs).toBe(9000);
    expect(SKILL_BY_ID['wizard-jupitel-blast'].manaCost).toBe(14);
    expect(SKILL_COMBAT_BY_ID['wizard-jupitel-blast'].range).toBe(6);

    // Storm Rain 1.5s cast, 8s CD, 16 MP
    expect(SKILL_BY_ID['wizard-storm-rain'].cooldownMs).toBe(8000);
    expect(SKILL_BY_ID['wizard-storm-rain'].manaCost).toBe(16);
    expect(skillCastMs('wizard-storm-rain', 1, 0)).toBe(1500);

    // Meteor Storm 4x4 area, 10s CD, 20 MP, min cast time 0.9s (900ms) even with extreme cast speed
    expect(SKILL_BY_ID['wizard-meteor-storm'].cooldownMs).toBe(10000);
    expect(SKILL_BY_ID['wizard-meteor-storm'].manaCost).toBe(20);
    expect(SKILL_COMBAT_BY_ID['wizard-meteor-storm'].spread).toMatchObject({ width: 4, length: 4 });
    expect(skillCastMs('wizard-meteor-storm', 1, 500)).toBe(900);
    expect(skillCastMs('wizard-meteor-storm', 10, 500)).toBeGreaterThanOrEqual(900);

    // Arcane Conduit 6 at Lv.1 -> 12 at Lv.10
    expect(wizardArcaneConduitMp(1)).toBe(6);
    expect(wizardArcaneConduitMp(10)).toBe(12);
  });

  it('Firebolt deals 2x(4+85% MATK), Jupitel Blast deals 3x100% MATK ignoring 15% MDEF, and Frost Nova slows 25% (10% bosses)', () => {
    const enc = createEncounter(
      {
        id: 'wizard-spells-test',
        label: 'Wizard Spells Test',
        warden: { pos: cellCenter(-8, 0), facing: 'se' },
        troops: [{ id: 'wizard', pos: cellCenter(0, 2), facing: 'se' }],
        waves: [[
          { id: 'reg', kind: 'skeleton', pos: cellCenter(1, 2), facing: 'nw' },
          { id: 'boss', kind: 'skeleton', pos: cellCenter(0, 1), facing: 'sw', boss: 'mini' },
        ]],
      },
      {
        seed: 17,
        skillLevels: {
          'wizard-firebolt': 1,
          'wizard-jupitel-blast': 1,
          'wizard-frost-nova': 1,
        },
        equippedActiveSkills: {
          wizard: ['wizard-firebolt', 'wizard-jupitel-blast', 'wizard-frost-nova'],
          warden: [],
        },
      },
    );
    enc.actors = enc.actors.filter((a) => a.id !== 'warden');
    const wiz = enc.actors.find((a) => a.id === 'wizard')!;
    const reg = enc.actors.find((a) => a.id === 'reg')!;
    const boss = enc.actors.find((a) => a.id === 'boss')!;
    wiz.stats.magicAttack = 100; wiz.stats.maxMp = 200; wiz.mp = 200;
    wiz.stats.hit = 999; wiz.stats.critChancePct = 0; wiz.stats.castSpeedPct = 0; wiz.stats.skillDamagePct = 0;
    // Give reg 100 MDEF to test Jupitel Blast's 15% MDEF penetration (effective MDEF = 85 -> 100 - 85 = 15 dmg/hit).
    for (const f of [reg, boss]) {
      f.stats.maxHp = 50000; f.hp = 50000; f.stats.mdef = 0; f.stats.flee = 0;
      f.stats.element = 'neutral'; f.stats.damage = 0; f.cooldownMs = 999999; f.stats.moveSpeed = 0;
    }

    enc.skillMode = 'manual';
    // 1. Firebolt: 2 hits of 4 + 85% MATK = 89 each
    queueManualSkill(enc, wiz.id, 'wizard-firebolt');
    advance(enc, 1200);
    const fbHits = enc.events.filter((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === 'wizard-firebolt');
    expect(fbHits).toHaveLength(2);
    expect(fbHits.every((h) => h.damage === 89)).toBe(true);

    // 2. Jupitel Blast: 3 hits of 100% MATK ignoring 15% MDEF (100 MDEF -> 85 MDEF -> 15 hpLost per hit)
    reg.stats.mdef = 100;
    wiz.cooldownMs = 0; wiz.attack = null;
    queueManualSkill(enc, wiz.id, 'wizard-jupitel-blast');
    advance(enc, 1200);
    const jbHits = enc.events.filter((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === 'wizard-jupitel-blast');
    expect(jbHits).toHaveLength(3);
    expect(jbHits.every((h) => h.hpLost === 15)).toBe(true);

    // 3. Frost Nova: 2 + 90% MATK = 92 damage; 25% slow on reg, 10% slow on boss
    reg.stats.mdef = 0;
    wiz.cooldownMs = 0; wiz.attack = null;
    queueManualSkill(enc, wiz.id, 'wizard-frost-nova');
    advance(enc, 1000);
    const fnHits = enc.events.filter((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === 'wizard-frost-nova');
    expect(fnHits.map((h) => h.target).sort()).toEqual(['boss', 'reg']);
    expect(fnHits.every((h) => h.damage === 92)).toBe(true);
    expect(reg.enchantFrost?.slowPct).toBe(25);
    expect(boss.enchantFrost?.slowPct).toBe(10);
  });

  it('prioritizes Ignite before Meteor Storm (+15% vs own Ignite), caps Arcane Ward at 20% Max HP, and triggers Arcane Conduit on 4 regular casts with 4s ICD', () => {
    const enc = createEncounter(
      {
        id: 'wizard-combo-test',
        label: 'Wizard Combo Test',
        warden: { pos: cellCenter(-8, 0), facing: 'se' },
        troops: [{ id: 'wizard', pos: cellCenter(-2, 2), facing: 'se' }],
        waves: [[
          { id: 'f1', kind: 'skeleton', pos: cellCenter(1, 2), facing: 'nw' },
          { id: 'f2', kind: 'skeleton', pos: cellCenter(2, 2), facing: 'nw' },
        ]],
      },
      {
        seed: 23,
        skillLevels: {
          'wizard-ignite': 1,
          'wizard-meteor-storm': 1,
          'wizard-firebolt': 1,
          'wizard-arcane-conduit': 10, // 12 MP
          'wizard-arcane-ward': 1,
        },
        equippedActiveSkills: {
          wizard: ['wizard-ignite', 'wizard-meteor-storm', 'wizard-firebolt'],
          warden: [],
        },
      },
    );
    enc.actors = enc.actors.filter((a) => a.id !== 'warden');
    const wiz = enc.actors.find((a) => a.id === 'wizard')!;
    const f1 = enc.actors.find((a) => a.id === 'f1')!;
    const f2 = enc.actors.find((a) => a.id === 'f2')!;
    wiz.stats.magicAttack = 100; wiz.stats.maxHp = 200; wiz.hp = 200; wiz.stats.maxMp = 200; wiz.mp = 150;
    wiz.stats.hit = 999; wiz.stats.critChancePct = 0; wiz.stats.castSpeedPct = 0; wiz.stats.skillDamagePct = 0;
    for (const f of [f1, f2]) {
      f.stats.maxHp = 50000; f.hp = 50000; f.stats.mdef = 0; f.stats.flee = 0;
      f.stats.element = 'neutral'; f.stats.damage = 0; f.cooldownMs = 999999; f.stats.moveSpeed = 0;
    }

    // 1. Auto-combat prioritizes Ignite BEFORE Meteor Storm when cluster is present!
    for (let i = 0; i < 60; i++) {
      stepEncounter(enc);
      if (enc.events.some((e) => e.type === 'skill-cast' && e.actor === wiz.id)) break;
    }
    const firstCast = enc.events.find((e) => e.type === 'skill-cast' && e.actor === wiz.id);
    expect(firstCast && firstCast.type === 'skill-cast' && firstCast.skillId).toBe('wizard-ignite');

    // Wait for Ignite to hit f1: 3 + 90% MATK = 93 initial, 25 MATK/s burn.
    enc.skillMode = 'manual';
    advance(enc, 1000);
    const ignHit = enc.events.find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === 'wizard-ignite')!;
    expect(ignHit.damage).toBe(93);
    expect(f1.bleed?.damage).toBe(25);
    expect((f1.ignitedBy?.get(wiz.id) ?? 0) > enc.timeMs).toBe(true);

    // 2. Meteor Storm: f1 (ignited) takes round(118 * 1.15) = 136 per meteor; f2 (not ignited) takes 118 per meteor!
    wiz.cooldownMs = 0; wiz.attack = null;
    queueManualSkill(enc, wiz.id, 'wizard-meteor-storm');
    advance(enc, 4000);
    const msF1 = enc.events.filter((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === 'wizard-meteor-storm' && e.target === 'f1');
    const msF2 = enc.events.filter((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === 'wizard-meteor-storm' && e.target === 'f2');
    expect(msF1).toHaveLength(2);
    expect(msF2).toHaveLength(2);
    expect(msF1[0].damage).toBe(Math.round(118 * 1.15));
    expect(msF2[0].damage).toBe(118);

    // 3. Arcane Conduit: 2 regular casts done (Ignite + Meteor Storm). Two more Firebolts -> 4th cast restores 12 MP (Lv.10) with 4s ICD.
    wiz.skillStates!.find((s) => s.skillId === 'wizard-firebolt')!.remainingMs = 0;
    wiz.cooldownMs = 0; wiz.attack = null;
    queueManualSkill(enc, wiz.id, 'wizard-firebolt');
    stepEncounter(enc); // 3rd regular cast
    wiz.skillStates!.find((s) => s.skillId === 'wizard-firebolt')!.remainingMs = 0;
    wiz.cooldownMs = 0; wiz.attack = null;
    wiz.mp = 100;
    queueManualSkill(enc, wiz.id, 'wizard-firebolt');
    stepEncounter(enc); // 4th regular cast: -8 MP + 12 MP = 104 MP
    expect(wiz.mp).toBe(104);
    expect(wiz.wizardConduitReadyAtMs).toBeGreaterThan(enc.timeMs);

    // 4. Arcane Ward below 50% HP: min(5 + 70% MATK = 75, 20% of 200 Max HP = 40) = 40 shield!
    wiz.hp = 110;
    wiz.shield = null;
    f1.pos = cellCenter(-1, 2);
    f1.stats.damage = 20; f1.stats.hit = 999; f1.stats.critChancePct = 0; f1.cooldownMs = 0;
    advance(enc, 700);
    const wardEv = enc.events.find((e): e is Extract<typeof e, { type: 'shield' }> => e.type === 'shield' && e.skillId === 'wizard-arcane-ward');
    expect(wardEv?.amount).toBe(40);
  });
});
