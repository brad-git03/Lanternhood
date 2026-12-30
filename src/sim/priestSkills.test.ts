import { describe, expect, it } from 'vitest';
import { createEncounter, queueManualSkill, stepEncounter, type Encounter } from './encounter';
import { priestDevotionMp, SKILL_COMBAT_BY_ID } from './combatSkills';
import { BLESSING_DURATION_MS, BLESSING_ID, blessingAtRank } from './priestBlessing';
import { SKILL_BY_ID } from './skills';

const cellCenter = (gx: number, gy: number) => ({ gx: gx + 0.5, gy: gy + 0.5 });

function advance(enc: Encounter, ms: number): void {
  const end = enc.timeMs + ms;
  while (enc.timeMs < end) stepEncounter(enc);
}

describe('Priest Rebalance', () => {
  it('validates Blessing (6-10% phys & mag dmg Lv1-5, 10% move speed, 12s dur, 18s CD, 12 MP), Mend (2.5s CD), Consecrated Nova (3+120% MATK, 2.5t, 7.5s CD, 14 MP), and Devotion formula', () => {
    expect(BLESSING_DURATION_MS).toBe(12000);
    expect(SKILL_BY_ID[BLESSING_ID].cooldownMs).toBe(18000);
    expect(SKILL_BY_ID[BLESSING_ID].manaCost).toBe(12);
    expect(blessingAtRank(1)).toEqual({ damagePct: 6, movePct: 10 });
    expect(blessingAtRank(3)).toEqual({ damagePct: 8, movePct: 10 });
    expect(blessingAtRank(5)).toEqual({ damagePct: 10, movePct: 10 });

    expect(SKILL_BY_ID['priest-mend'].cooldownMs).toBe(2500);
    expect(SKILL_BY_ID['priest-mend'].manaCost).toBe(12);

    expect(SKILL_BY_ID['priest-consecrated-nova'].cooldownMs).toBe(7500);
    expect(SKILL_BY_ID['priest-consecrated-nova'].manaCost).toBe(14);
    expect(SKILL_COMBAT_BY_ID['priest-consecrated-nova'].damage.matkMul).toBeCloseTo(1.2);
    expect(SKILL_COMBAT_BY_ID['priest-consecrated-nova'].aoeRange).toBeCloseTo(2.5);

    expect(SKILL_BY_ID['priest-silenctum'].cooldownMs).toBe(12000);
    expect(SKILL_BY_ID['priest-silenctum'].manaCost).toBe(9);
    expect(SKILL_COMBAT_BY_ID['priest-silenctum'].range).toBe(5);

    expect(priestDevotionMp(1)).toBe(2);
    expect(priestDevotionMp(2)).toBe(2);
    expect(priestDevotionMp(3)).toBe(3);
    expect(priestDevotionMp(5)).toBe(4);
    expect(priestDevotionMp(9)).toBe(6);
    expect(priestDevotionMp(10)).toBe(6);

    // Blessing boosts BOTH physical (Warden) and magic (Wizard) damage by +10% at Lv.5.
    const enc = createEncounter(
      {
        id: 'priest-blessing-test',
        label: 'Priest Blessing Test',
        warden: { pos: cellCenter(0, 2), facing: 'se' },
        troops: [
          { id: 'priest', pos: cellCenter(-2, 2), facing: 'se' },
          { id: 'wizard', pos: cellCenter(-1, 1), facing: 'se' },
        ],
        waves: [[{ id: 'f1', kind: 'skeleton', pos: cellCenter(1, 2), facing: 'nw' }]],
      },
      {
        seed: 12,
        skillLevels: { [BLESSING_ID]: 5, 'warden-sword-swing': 1, 'wizard-fireball': 1 },
        equippedActiveSkills: { priest: [BLESSING_ID], warden: [], wizard: [] },
      },
    );
    const priest = enc.actors.find((a) => a.id === 'priest')!;
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    const wizard = enc.actors.find((a) => a.id === 'wizard')!;
    const foe = enc.actors.find((a) => a.id === 'f1')!;
    priest.stats.maxMp = 200; priest.mp = 200;
    warden.stats.damage = 100; warden.stats.hit = 999; warden.stats.critChancePct = 0;
    wizard.stats.magicAttack = 100; wizard.stats.hit = 999; wizard.stats.critChancePct = 0;
    foe.stats.maxHp = 50000; foe.hp = 50000; foe.stats.def = 0; foe.stats.mdef = 0; foe.stats.flee = 0;
    foe.stats.element = 'neutral'; foe.stats.damage = 0; foe.cooldownMs = 999999; foe.stats.moveSpeed = 0;

    enc.skillMode = 'manual';
    queueManualSkill(enc, priest.id, BLESSING_ID);
    advance(enc, 600);
    expect(warden.blessing?.damagePct).toBe(10);
    expect(wizard.blessing?.damagePct).toBe(10);

    warden.cooldownMs = 0; warden.attack = null;
    wizard.cooldownMs = 0; wizard.attack = null;
    const before = enc.events.length;
    advance(enc, 1600);
    const warHit = enc.events.slice(before).find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.attacker === warden.id && !e.skillId)!;
    const wizHit = enc.events.slice(before).find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.attacker === wizard.id && !e.skillId)!;
    expect(warHit.damage).toBe(110); // 100 * 1.10
    // Wizard fireball base = round(3 + 100 * 0.5) = 53 -> * 1.10 = 58
    expect(wizHit.damage).toBe(Math.round(53 * 1.1));
  });

  it('Silenctum deals 130% MATK Holy damage, applies Sacred Mark (+15% Holy from owning Priest only), and respects boss silence immunity', () => {
    const enc = createEncounter(
      {
        id: 'priest-silenctum-test',
        label: 'Priest Silenctum Test',
        warden: { pos: cellCenter(-8, 0), facing: 'se' },
        troops: [{ id: 'priest', pos: cellCenter(-2, 2), facing: 'se' }],
        waves: [[
          { id: 'reg', kind: 'skeleton', pos: cellCenter(1, 2), facing: 'nw' },
          { id: 'boss', kind: 'skeleton', pos: cellCenter(2, 2), facing: 'nw', boss: 'mini' },
        ]],
      },
      {
        seed: 21,
        skillLevels: { 'priest-silenctum': 1, 'priest-consecrated-nova': 1 },
        equippedActiveSkills: { priest: ['priest-silenctum', 'priest-consecrated-nova'], warden: [] },
      },
    );
    enc.actors = enc.actors.filter((a) => a.id !== 'warden');
    const priest = enc.actors.find((a) => a.id === 'priest')!;
    const reg = enc.actors.find((a) => a.id === 'reg')!;
    const boss = enc.actors.find((a) => a.id === 'boss')!;
    priest.stats.magicAttack = 100; priest.stats.maxMp = 200; priest.mp = 200;
    priest.stats.hit = 999; priest.stats.critChancePct = 0; priest.stats.skillDamagePct = 0;
    for (const f of [reg, boss]) {
      f.stats.maxHp = 50000; f.hp = 50000; f.stats.mdef = 0; f.stats.flee = 0;
      f.stats.element = 'neutral'; f.stats.damage = 0; f.cooldownMs = 999999; f.stats.moveSpeed = 0;
    }

    enc.skillMode = 'manual';
    queueManualSkill(enc, priest.id, 'priest-silenctum');
    advance(enc, 1200);

    const silHits = enc.events.filter((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === 'priest-silenctum');
    expect(silHits.map((h) => h.target).sort()).toEqual(['boss', 'reg']);
    expect(silHits.every((h) => h.damage === 130)).toBe(true);
    // Regular enemy silenced, boss immune to silence; BOTH receive Sacred Mark.
    expect((reg.newSkillStatus?.silenceUntil ?? 0) > enc.timeMs).toBe(true);
    expect(boss.newSkillStatus?.silenceUntil).toBeUndefined();
    expect((reg.sacredMarks?.get(priest.id) ?? 0) > enc.timeMs).toBe(true);
    expect((boss.sacredMarks?.get(priest.id) ?? 0) > enc.timeMs).toBe(true);

    // Consecrated Nova (3 + 120% MATK = 123) gets +15% Holy damage from Sacred Mark -> Math.round(123 * 1.15) = 141.
    priest.cooldownMs = 0; priest.attack = null;
    queueManualSkill(enc, priest.id, 'priest-consecrated-nova');
    advance(enc, 1000);
    const novaHit = enc.events.find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === 'priest-consecrated-nova' && e.target === 'reg')!;
    expect(novaHit.damage).toBe(Math.round(123 * 1.15));
  });

  it('Purifying Light cleanses up to 2 debuffs above 75% HP, heals 4+85% MATK, grants 15% DR, triggers Devotion once (no overheal), and Sanctuary triggers below 50% ally HP with strongest-wins Priest DR', () => {
    const enc = createEncounter(
      {
        id: 'priest-support-test',
        label: 'Priest Support Test',
        warden: { pos: cellCenter(-1, 2), facing: 'se' },
        troops: [{ id: 'priest', pos: cellCenter(-2, 2), facing: 'se' }],
        waves: [[{ id: 'f1', kind: 'skeleton', pos: cellCenter(0, 2), facing: 'nw' }]],
      },
      {
        seed: 31,
        skillLevels: {
          'priest-purifying-light': 1,
          'priest-devotion': 5, // 2 + floor(4/2) = 4 MP
          'priest-sanctuary': 1,
          'priest-guardian-angel': 1,
        },
        equippedActiveSkills: {
          priest: ['priest-purifying-light'],
          warden: [],
        },
      },
    );
    const priest = enc.actors.find((a) => a.id === 'priest')!;
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    const foe = enc.actors.find((a) => a.id === 'f1')!;

    priest.stats.magicAttack = 100; priest.stats.maxMp = 200; priest.mp = 100;
    priest.stats.skillDamagePct = 0;
    warden.stats.maxHp = 1000; warden.hp = 950; // 95% HP (> 75%!)
    warden.stats.def = 0; warden.stats.flee = 0; warden.stats.damage = 0; warden.cooldownMs = 999999;
    // Apply 3 debuffs: Purifying Light should activate above 75% HP and cleanse 2 of them!
    warden.bleed = { source: 'f1', damage: 1, nextTickMs: 99999, untilMs: 20000 };
    warden.poison = { source: 'f1', damage: 1, nextTickMs: 99999, untilMs: 20000 };
    warden.discordDebuff = { reductionPct: 10, untilMs: 20000 };
    foe.stats.maxHp = 50000; foe.hp = 50000; foe.stats.damage = 0; foe.cooldownMs = 999999; foe.stats.moveSpeed = 0;

    // Auto-combat activates Purifying Light even though Warden is at 95% HP because debuffs exist.
    advance(enc, 900);
    const purifyHeal = enc.events.find((e): e is Extract<typeof e, { type: 'heal' }> => e.type === 'heal' && e.skillId === 'priest-purifying-light');
    expect(purifyHeal).toBeDefined();
    expect(warden.hp).toBe(1000); // healed 50 (clamped at 1000 from 4 + 85 = 89)
    // Cleansed 2 debuffs (bleed + poison), 1 remains (discordDebuff)
    expect(warden.bleed).toBeNull();
    expect(warden.poison).toBeNull();
    expect(warden.discordDebuff).not.toBeNull();
    expect((warden.purifyingDrUntilMs ?? 0) > enc.timeMs).toBe(true);
    // Devotion Lv.5 restored +4 MP after paying 14 MP (plus small regen)
    expect(priest.devotionReadyAtMs).toBeGreaterThan(enc.timeMs);

    // Sanctuary triggers when Warden drops below 50% HP, creates 1 healing field (15% MATK/s = 15/s, 10% DR), and does NOT trigger Devotion.
    warden.hp = 520;
    warden.purifyingDrUntilMs = 0;
    foe.stats.damage = 100; foe.stats.hit = 999; foe.stats.critChancePct = 0; foe.stats.element = 'neutral';
    foe.cooldownMs = 0;
    advance(enc, 700);
    expect(enc.sanctuaryFields.length).toBe(1);
    const sancHeal = enc.events.find((e): e is Extract<typeof e, { type: 'heal' }> => e.type === 'heal' && e.skillId === 'priest-sanctuary');
    expect(sancHeal?.amount).toBe(15); // 15% of 100 MATK

    // Strongest-wins Priest DR: with Guardian Angel (20%) + Purifying Light (15%) + Sanctuary (10%), damage reduction is 20% (NOT 45%).
    warden.guardianAngelUntilMs = enc.timeMs + 5000;
    warden.purifyingDrUntilMs = enc.timeMs + 4000;
    foe.stats.damage = 100;
    foe.cooldownMs = 0; foe.attack = null;
    const beforeDrHit = enc.events.length;
    advance(enc, 800);
    const drHit = enc.events.slice(beforeDrHit).find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.target === warden.id)!;
    expect(drHit.hpLost).toBe(80); // 100 * (1 - 0.20) = 80
  });
});
