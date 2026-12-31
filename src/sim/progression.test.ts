import { describe, expect, it } from 'vitest';
import { createEncounter, runToCompletion, SETUPS, stepEncounter, attackCycleMs, type Encounter, type EncounterEvent } from './encounter';
import { resolvePose } from './animation';
import {
  addXp, attributeAllocationCost, attributePointCost, autoEquipActiveSkills, claimDungeonReward, claimGuildWarReward,
  claimMiningReward, createProgression, cryptKillGoldReward, downgradeSkill, equipActiveSkill, equippedActiveSkillsMap, fieldKillGoldReward, getActiveSkillSlots,
  getTroopProgress, HUD_SCALE_DEFAULT, HUD_SCALE_MAX, HUD_SCALE_MIN, MAX_BASE_ATTRIBUTE, normalizeProgression,
  recordWildFieldCombat, respecSkills, setActiveSkillSlot, setHidePartyCards, setHudScale, skillLevel, skillPrereqMet, spendAttributes,
  spendPoint, statPointsForLevelUp, totalStatPointsForLevel, unlockAllTroopSkills, upgradeSkill, xpToNext, type Progression,
} from './progression';
import { CHARACTERS, type CharacterId } from './characters';
import { ownedTroopCounts } from './shop';
import { isInnateSkill, SKILL_BY_ID, SKILLS, skillUpgradeCost } from './skills';
import { seedFromString } from './rng';
import {
  CLASS_STAT_BONUS_PER_LEVEL, classLevelBonusAttributes, deriveStats, effectiveAttributes, effectiveCastMs,
  ARCHER_TROOP, LEVEL_BONUS_CAP_LEVEL, spellDamage, troopCycleMs, WARDEN_TROOP, WIZARD_TROOP, type TroopDef,
} from './troops';

const setup = (id: string) => SETUPS.find((s) => s.id === id)!;
const ok = <T extends { ok: boolean }>(r: T) => {
  if (!r.ok) throw new Error(`rejected: ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
};
const zero = createProgression().attributes;
const withAttr = (a: Partial<Progression['attributes']>) => ({ ...zero, ...a });
const ranged = ARCHER_TROOP;
const mage = WIZARD_TROOP;
type HitEvent = Extract<EncounterEvent, { type: 'hit' }>;
const wardenHits = (enc: Encounter) =>
  enc.events.filter((e): e is HitEvent => e.type === 'hit' && e.attacker === 'warden');

describe('Troop progression and rewards', () => {
  it('starts at level 1 with an empty wallet and no points', () => {
    expect(createProgression()).toMatchObject({ marks: 0, level: 1, xp: 0, unspentPoints: 0, claimedRuns: [] });
  });

  it('a dungeon clear credits 10 Marks once per run and leaves XP intact', () => {
    const p0 = { ...createProgression(), xp: 40 };
    const first = ok(claimDungeonReward(p0, 'run-a'));
    expect(first.state).toMatchObject({ marks: 10, xp: 40, level: 1 });
    expect(claimDungeonReward(first.state, 'run-a')).toEqual({ ok: false, reason: 'already-claimed' });
    const second = ok(claimDungeonReward(first.state, 'run-b'));
    expect(second.state.marks).toBe(20);
  });

  it('reaching 100 XP at level 1 grants RO stat points and carries the overflow', () => {
    const p0 = { ...addXp(createProgression(), 90).state, marks: 10 };
    const p = addXp(p0, 25);
    expect(p.levelsGained).toBe(1);
    expect(p.state).toMatchObject({ level: 2, xp: 15, unspentPoints: statPointsForLevelUp(2), marks: 10 });
  });

  it('uses the power-law xpToNext curve (round(100 * level^1.6))', () => {
    expect(xpToNext(1)).toBe(100);
    expect(xpToNext(2)).toBe(303);
    expect(xpToNext(10)).toBe(3981);
    expect(xpToNext(20)).toBe(12068);
    expect(xpToNext(30)).toBe(23088);
    expect(xpToNext(50)).toBe(52282);
  });

  it('one XP award resolves several level-ups', () => {
    const { state, levelsGained } = addXp(createProgression(), xpToNext(1) + xpToNext(2) + 50);
    expect(levelsGained).toBe(2);
    expect(state).toMatchObject({ level: 3, xp: 50, unspentPoints: totalStatPointsForLevel(3) });
  });

  it('spends RO stat points on one attribute and refuses when below cost', () => {
    const p = addXp(createProgression(), 100).state; // Lv 2 -> 3 unspent points; 0->1 costs 2
    const spent = ok(spendPoint(p, 'str'));
    expect(spent.state.attributes.str).toBe(1);
    expect(spent.state.unspentPoints).toBe(1);
    // 1 point left is not enough for 1->2 (costs 2)
    expect(spendPoint(spent.state, 'str')).toEqual({ ok: false, reason: 'no-points' });
  });

  it('levels each character independently and migrates legacy saves with free RO stat reset', () => {
    const p = addXp(createProgression(), 25, 'wizard').state;
    expect(p.troopProgress.wizard.xp).toBe(25);
    expect(p.troopProgress.warden.xp).toBe(0);

    const partyXp = addXp(p, 100, 'wizard').state;
    const wizSpent = ok(spendPoint(partyXp, 'int', 'wizard'));
    expect(wizSpent.state.troopProgress.wizard.attributes.int).toBe(1);
    expect(wizSpent.state.troopProgress.warden.attributes.int).toBe(0);

    // Pre-RO save resets invested attributes to 0 and grants full RO points for the hero's level
    const migrated = normalizeProgression({
      level: 3, xp: 40, unspentPoints: 2,
      attributes: { str: 4, agi: 2, vit: 1, dex: 0, int: 0, luk: 0 },
    });
    expect(migrated.roStatSystemMigrated).toBe(true);
    expect(migrated.troopProgress.wizard).toMatchObject({
      level: 3, xp: 40, unspentPoints: totalStatPointsForLevel(3),
      attributes: { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 },
    });

    // Already-migrated save preserves invested attributes and unspent points
    const preserved = normalizeProgression({
      roStatSystemMigrated: true,
      level: 3, xp: 40, unspentPoints: 2,
      attributes: { str: 2, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 },
    });
    expect(preserved.troopProgress.wizard).toMatchObject({
      level: 3, xp: 40, unspentPoints: 2,
      attributes: { str: 2, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 },
    });
  });

  it('credits mining crystals once per run, separately from the Grave Marks claim', () => {
    const p0 = ok(claimDungeonReward(createProgression(), 'run-a')).state;
    const mined = ok(claimMiningReward(p0, 'run-a', { cyan: 2, purple: 1 }));
    expect(mined.state).toMatchObject({ marks: 10, materials: { cyanCrystal: 2, purpleCrystal: 1 }, claimedMiningRuns: ['run-a'] });
    expect(claimMiningReward(mined.state, 'run-a', { cyan: 2, purple: 1 })).toEqual({ ok: false, reason: 'already-claimed' });
    expect(ok(claimMiningReward(mined.state, 'run-b', { cyan: 0, purple: 0 })).state.materials)
      .toEqual({ cyanCrystal: 2, purpleCrystal: 1 });
  });

  it('upgrades an older save with zero crystals and no mining claims', () => {
    const p = normalizeProgression({ version: 1, marks: 30, level: 2, xp: 5, unspentPoints: 0, claimedRuns: ['r1'] });
    expect(p).toMatchObject({ marks: 30, materials: { cyanCrystal: 0, purpleCrystal: 0 }, claimedMiningRuns: [], claimedRuns: ['r1'] });
  });

  it('names the player Xynezak by default and keeps a saved name', () => {
    expect(createProgression().playerName).toBe('Xynezak');
    expect(normalizeProgression({ marks: 5 }).playerName).toBe('Xynezak');
    expect(normalizeProgression({ playerName: '  Rook ' }).playerName).toBe('Rook');
    expect(normalizeProgression({ playerName: '' }).playerName).toBe('Xynezak');
  });

  it('normalizes damaged saves', () => {
    const p = normalizeProgression({
      roStatSystemMigrated: true,
      marks: -3, level: 0, attributes: { str: 2, agi: 'x' }, claimedRuns: ['a', 5],
    });
    expect(p).toMatchObject({ marks: 0, level: 1, attributes: { str: 2, agi: 0 }, claimedRuns: ['a'] });
  });
});

describe('troop attributes by role', () => {
  const d = (t: TroopDef, a: Partial<Progression['attributes']>) => deriveStats(t, withAttr(a));

  it('unmodified Warden matches the base combat stats', () => {
    const s = d(WARDEN_TROOP, {});
    expect(s).toMatchObject({ maxHp: 40, damage: 7, critChancePct: 0, critDamagePct: 175, attackSpeedPct: -45 });
    expect(troopCycleMs(WARDEN_TROOP, s)).toBeCloseTo(1250 / 0.55);
  });

  it('STR boosts physical damage universally (+1 melee, +0.5 ranged/mage)', () => {
    expect(d(WARDEN_TROOP, { str: 1 }).damage).toBe(8);
    expect(d(ranged, { str: 2 }).damage).toBe(ranged.base.damage + 1);
    expect(d(mage, { str: 2 }).damage).toBe(mage.base.damage + 1);
  });

  it('DEX boosts ranged damage, cast speed, and Hit universally', () => {
    expect(d(ranged, { dex: 1 }).damage).toBe(ranged.base.damage + 1);
    expect(d(mage, { dex: 1 })).toMatchObject({ damage: mage.base.damage, castSpeedPct: 1, hit: (mage.base.hit ?? 10) + 1 });
    expect(d(WARDEN_TROOP, { dex: 1 })).toMatchObject({ damage: 7, castSpeedPct: 1, hit: (WARDEN_TROOP.base.hit ?? 10) + 1 });
  });

  it('INT boosts MATK, Max MP, and MP regen universally', () => {
    const mageMp = mage.base.maxMp ?? 35;
    const wardenMp = WARDEN_TROOP.base.maxMp ?? 35;
    expect(d(mage, { int: 1 })).toMatchObject({
      magicAttack: mage.base.magicAttack + 1,
      maxMp: Math.round(mageMp * 1.01 + 2),
      mpRegenPerSec: (mage.base.mpRegenPerSec ?? 2.5) + 0.5,
    });
    expect(d(WARDEN_TROOP, { int: 1 })).toMatchObject({
      magicAttack: 1,
      maxMp: Math.round(wardenMp * 1.01 + 2),
      mpRegenPerSec: (WARDEN_TROOP.base.mpRegenPerSec ?? 2.5) + 0.5,
    });
  });

  it('AGI adds Flee and +0.5% ASPD per point plus attack speed at each 10-point milestone', () => {
    for (const t of [WARDEN_TROOP, ranged, mage]) {
      expect(d(t, { agi: 9 })).toMatchObject({
        attackSpeedPct: t.base.attackSpeedPct + 4.5,
        flee: (t.base.flee ?? 6) + 9,
      });
      expect(d(t, { agi: 10 }).attackSpeedPct).toBe(t.base.attackSpeedPct + 6.5);
      expect(d(t, { agi: 25 }).attackSpeedPct).toBe(t.base.attackSpeedPct + 15.5);
    }
  });

  it('adds 3 percentage points of crit chance per 10 LUK for every role', () => {
    for (const t of [WARDEN_TROOP, ranged, mage]) {
      expect(d(t, { luk: 9 }).critChancePct).toBe(t.base.critChancePct);
      expect(d(t, { luk: 10 })).toMatchObject({ critChancePct: t.base.critChancePct + 3, critDamagePct: 175 });
      expect(d(t, { luk: 21 }).critChancePct).toBe(t.base.critChancePct + 6);
    }
  });

  it('adds permanent 5-point STR, INT, role-specific DEX, and 10-point VIT % milestones', () => {
    for (const [str, damage] of [[4, 11], [5, 22], [6, 23], [10, 37], [25, 82]]) {
      expect(d(WARDEN_TROOP, { str }).damage).toBe(damage);
    }
    for (const t of [ranged, mage]) {
      expect(d(t, { str: 6 }).damage).toBe(t.base.damage + 8);
      // 10 VIT => +10% + 2% milestone (+12%) of base HP + 20 flat
      expect(d(t, { vit: 10 }).maxHp).toBe(Math.round(t.base.maxHp * 1.12 + 20));
      expect(d(t, { int: 5 }).magicAttack).toBe(t.base.magicAttack + 15);
    }
    expect(d(ranged, { dex: 5 }).damage).toBe(ranged.base.damage + 15);
    expect(d(mage, { dex: 5 }).castSpeedPct).toBe(mage.base.castSpeedPct + 15);
    expect(d(WARDEN_TROOP, { dex: 10 }).hit).toBe((WARDEN_TROOP.base.hit ?? 10) + 10);
  });

  it('spell formulas: 13 damage at 6 MATK and an 800 ms cast at +25%', () => {
    expect(spellDamage({ id: 'example', baseDamage: 4, matkCoefficient: 1.5, baseCastMs: 1000 }, 6)).toBe(13);
    expect(effectiveCastMs(1000, 25)).toBe(800);
  });
});

describe('critical hits and attack speed in the encounter', () => {
  it('0% chance gives normal damage and the default fight is unchanged', () => {
    const enc = runToCompletion(createEncounter(setup('vein-guard'), { skillMode: 'manual' }));
    expect(enc.events.some((e) => e.type === 'hit' && e.critical)).toBe(false);
    expect(wardenHits(enc).map((e) => e.type === 'hit' && e.hpAfter)).toEqual([14, 7, 0]);
  });

  it('100% chance makes every Warden hit critical: 7 resolves to 12 before the clamp', () => {
    const enc = runToCompletion(createEncounter(setup('crit-check'), { skillMode: 'manual' }));
    const hits = wardenHits(enc);
    expect(hits.map((e) => e.type === 'hit' && [e.critical, e.damage, e.hpLost, e.hpAfter]))
      .toEqual([[true, 12, 12, 9], [true, 12, 9, 0]]);
    // One event per hit.
    expect(new Set(hits.map((e) => e.attackId)).size).toBe(hits.length);
    expect(enc.winner).toBe('hero');
  });

  it('crit rolls are seeded: same seed, same fight; LUK snapshot feeds the roll', () => {
    const heroStats = deriveStats(WARDEN_TROOP, withAttr({ luk: 170 }));
    const run = (seed: number) => runToCompletion(createEncounter(setup('vein-guard'), { seed, heroStats, skillMode: 'manual' })).events;
    const a = run(seedFromString('run-1'));
    expect(run(seedFromString('run-1'))).toEqual(a);
    const crits = a.filter((e) => e.type === 'hit' && e.attacker === 'warden' && e.critical);
    expect(crits.length).toBeGreaterThan(0);
    for (const c of crits) if (c.type === 'hit') expect(c.damage).toBe(Math.round(7 * 1.75));
    expect(run(seedFromString('run-2'))).not.toEqual(a);
  });

  it('AGI scales windup, impact and recovery in the simulation and the visuals', () => {
    const heroStats = deriveStats(WARDEN_TROOP, withAttr({ agi: 25 }));
    const enc = createEncounter(setup('vein-guard'), { heroStats, skillMode: 'manual' });
    expect(attackCycleMs(enc.actors[0])).toBeCloseTo(1250 / 0.705);
    while (!enc.events.some((e) => e.type === 'hit' && e.attacker === 'warden')) stepEncounter(enc);
    const hit = wardenHits(enc)[0];
    const start = enc.events.find((e) => e.type === 'attack-start' && e.attackId === hit.attackId)!;
    expect(hit.t - start.t).toBeGreaterThanOrEqual(200 / 0.705);
    expect(hit.t - start.t).toBeLessThan(200 / 0.705 + 17);
    // The impact frame (index 2) shows when the scaled impact lands.
    expect(resolvePose(enc.actors[0])).toMatchObject({ action: 'attack', index: 2 });
  });

  it('VIT raises the snapshotted max HP and the encounter starts at full health', () => {
    const enc = createEncounter(setup('vein-guard'), { heroStats: deriveStats(WARDEN_TROOP, withAttr({ vit: 3 })) });
    // 40 * 1.03 + 6 = 47.2 => 47
    expect(enc.actors[0]).toMatchObject({ hp: 47, stats: { maxHp: 47 } });
  });
});

describe('skill points, respec, and migration', () => {
  it('starts basic and emergency retreat skills at Lv 1 (max 1), other skills at Lv 0, and grants 1 SP per character', () => {
    const p = createProgression();
    expect(p.troopProgress.warden.unspentSkillPoints).toBe(1);
    for (const s of SKILLS) {
      expect(skillLevel(p, s.id)).toBe(isInnateSkill(s) ? 1 : 0);
    }
    expect(upgradeSkill(p, 'warden-sword-swing')).toEqual({ ok: false, reason: 'max-level' });
    expect(upgradeSkill(p, 'warden-iron-backslide')).toEqual({ ok: false, reason: 'max-level' });
    expect(downgradeSkill(p, 'warden-iron-backslide')).toEqual({ ok: false, reason: 'cannot-downgrade' });
    expect(setActiveSkillSlot(p, 'warden', 0, 'warden-iron-backslide').ok).toBe(false);
  });

  it('clamps Ultimates above the Lv 5 cap and refunds the extra paid ranks to their troop', () => {
    const base = createProgression();
    const migrated = normalizeProgression({
      ...base,
      skillSystemMigrated: true,
      skillLevels: { 'warden-oathblade-flurry': 5, 'warden-trinity-severance': 10, 'wizard-storm-rain': 5, 'wizard-heavens-wrath': 8 },
      adminSkillRanks: { 'wizard-heavens-wrath': 7 },
      troopProgress: {
        ...base.troopProgress,
        warden: { ...base.troopProgress.warden, unspentSkillPoints: 0 },
        wizard: { ...base.troopProgress.wizard, unspentSkillPoints: 0 },
      },
    });
    expect(skillLevel(migrated, 'warden-trinity-severance')).toBe(5);
    expect(skillLevel(migrated, 'wizard-heavens-wrath')).toBe(5);
    expect(migrated.troopProgress.warden.unspentSkillPoints).toBe(5);
    // 8 ranks with 7 admin-granted: only the 1 paid rank above the cap is refunded.
    expect(migrated.troopProgress.wizard.unspentSkillPoints).toBe(1);
    // A second load of the clamped save refunds nothing more.
    expect(normalizeProgression(migrated).troopProgress.warden.unspentSkillPoints).toBe(5);
  });

  it('refunds spent SP and clears active slots when migrating saves with emergency retreat ranks', () => {
    const base = createProgression();
    const migrated = normalizeProgression({
      ...base,
      skillSystemMigrated: true,
      skillLevels: { 'warden-iron-backslide': 1, 'warden-tempered-strike': 1 },
      troopProgress: {
        ...base.troopProgress,
        warden: {
          ...base.troopProgress.warden,
          unspentSkillPoints: 0,
          activeSkillSlots: ['warden-iron-backslide', 'warden-tempered-strike', null],
        },
      },
    });
    expect(migrated.troopProgress.warden.unspentSkillPoints).toBe(1);
    expect(migrated.troopProgress.warden.activeSkillSlots).toEqual([null, 'warden-tempered-strike', null]);
    expect(migrated.skillLevels['warden-iron-backslide']).toBeUndefined();
    expect(skillLevel(migrated, 'warden-iron-backslide')).toBe(1);
  });

  it('spends Skill Points to unlock (0 -> 1) and upgrade skills, and grants +1 SP on level-up', () => {
    const skill = SKILL_BY_ID['warden-tempered-strike'];
    const p0 = createProgression();
    const up1 = ok(upgradeSkill(p0, skill.id));
    expect(up1.newLevel).toBe(1);
    expect(skillLevel(up1.state, skill.id)).toBe(1);
    expect(up1.state.troopProgress.warden.unspentSkillPoints).toBe(0);
    // Out of skill points until next level-up.
    expect(upgradeSkill(up1.state, skill.id)).toEqual({ ok: false, reason: 'insufficient-skill-points' });

    const leveled = addXp(up1.state, 100, 'warden').state;
    expect(leveled.troopProgress.warden.level).toBe(2);
    expect(leveled.troopProgress.warden.unspentSkillPoints).toBe(1);
    const up2 = ok(upgradeSkill(leveled, skill.id));
    expect(up2.newLevel).toBe(2);
    expect(up2.state.troopProgress.warden.unspentSkillPoints).toBe(0);
  });

  it('respecs non-basic skills for Gold and restores level Skill Points', () => {
    let p = { ...createProgression(), marks: 50, gold: 500 };
    p = addXp(p, 100, 'warden').state; // Lv 2 -> 2 SP total
    p = ok(upgradeSkill(p, 'warden-tempered-strike')).state;
    p = ok(upgradeSkill(p, 'warden-lantern-guard')).state;
    expect(p.troopProgress.warden.unspentSkillPoints).toBe(0);

    const respec = ok(respecSkills(p, 'warden'));
    expect(respec.state.gold).toBe(250);
    expect(respec.state.marks).toBe(50);
    expect(respec.state.troopProgress.warden.unspentSkillPoints).toBe(2);
    expect(skillLevel(respec.state, 'warden-tempered-strike')).toBe(0);
    expect(skillLevel(respec.state, 'warden-lantern-guard')).toBe(0);
  });

  it('migrates legacy saves without gold cleanly to 0 gold while preserving Grave Marks', () => {
    const migrated = normalizeProgression({ marks: 175 });
    expect(migrated.marks).toBe(175);
    expect(migrated.gold).toBe(0);
  });

  it('awards Gold from wild field kills and Crypt monster kills without modifying Grave Marks', () => {
    expect(fieldKillGoldReward('fields', 1, 3, false)).toBe(24);
    expect(fieldKillGoldReward('fields', 5, 1, true)).toBe(44);
    expect(cryptKillGoldReward(1, false)).toBe(8);
    expect(cryptKillGoldReward(10, true)).toBe(70);

    const base = { ...createProgression(), marks: 40, gold: 10 };
    const afterField = ok(recordWildFieldCombat(base, 'fields', 1, 2, { slime: 2 }, false)).state;
    expect(afterField.gold).toBe(10 + fieldKillGoldReward('fields', 1, 2, false));
    expect(afterField.marks).toBe(40);
  });

  it('migrates legacy saves by resetting non-basic skills to 0, granting level SP, and refunding spent crystals', () => {
    const c1 = skillUpgradeCost(SKILL_BY_ID['wizard-firebolt'], 1)!;
    const p = normalizeProgression({
      level: 3,
      materials: { cyanCrystal: 2, purpleCrystal: 1 },
      skillLevels: {
        'warden-sword-swing': 4,
        'wizard-firebolt': 2,
      },
    });
    expect(p.skillSystemMigrated).toBe(true);
    expect(p.skillLevels).toEqual({});
    expect(p.troopProgress.warden.unspentSkillPoints).toBe(3);
    expect(p.materials).toEqual({
      cyanCrystal: 2 + c1.cyan,
      purpleCrystal: 1 + c1.purple,
    });
  });

  it('normalizes saved skill levels for migrated saves and drops basic or invalid entries', () => {
    const p = normalizeProgression({
      skillSystemMigrated: true,
      skillLevels: {
        'warden-sword-swing': 4,
        'wizard-firebolt': 999,
        'priest-mend': 0,
        'unknown-skill': 5,
      },
    });
    expect(p.skillLevels).toEqual({
      'wizard-firebolt': SKILL_BY_ID['wizard-firebolt'].maxLevel,
    });
  });

  it('persists hidePartyCards toggle', () => {
    const base = createProgression();
    expect(base.hidePartyCards).toBe(false);
    const hidden = ok(setHidePartyCards(base, true)).state;
    expect(hidden.hidePartyCards).toBe(true);
    expect(normalizeProgression(hidden).hidePartyCards).toBe(true);
  });

  it('grows base stats by role when level increases', () => {
    const lv1Warden = deriveStats(WARDEN_TROOP, zero, undefined, undefined, undefined, undefined, 1);
    const lv5Warden = deriveStats(WARDEN_TROOP, zero, undefined, undefined, undefined, undefined, 5);
    expect(lv5Warden.maxHp).toBeGreaterThan(lv1Warden.maxHp);
    expect(lv5Warden.damage).toBeGreaterThan(lv1Warden.damage);

    const lv1Wizard = deriveStats(WIZARD_TROOP, zero, undefined, undefined, undefined, undefined, 1);
    const lv5Wizard = deriveStats(WIZARD_TROOP, zero, undefined, undefined, undefined, undefined, 5);
    expect(lv5Wizard.magicAttack).toBeGreaterThan(lv1Wizard.magicAttack);
    expect(lv5Wizard.maxMp).toBeGreaterThan(lv1Wizard.maxMp ?? 0);
  });

  it('uses the Lv 1–99 HP/MP table with hybrid VIT/INT scaling and accelerates offense through level 30', () => {
    const atLevel = (troop: TroopDef, level: number, attrs = zero) =>
      deriveStats(troop, attrs, undefined, undefined, undefined, undefined, level);
    // Lv 2: Warden class bonus is floor(0.6*1)=0 STR/VIT
    expect(atLevel(WARDEN_TROOP, 2)).toMatchObject({ maxHp: 45, damage: 8 });
    expect(atLevel(WIZARD_TROOP, 2).maxHp).toBe(28);
    // Lv 20: Warden gets +11 STR (+11 dmg +20 milestone = +31)
    expect(atLevel(WARDEN_TROOP, 20).damage).toBe(31 + 31);
    // Lv 30: Warden gets +17 STR (+17 +30 = +47)
    const lv30 = atLevel(WARDEN_TROOP, 30);
    expect(lv30.damage).toBe(46 + 47);
    // Lv 50 → Lv 100: class bonus caps at Lv 50 (49 steps); offense grows linearly, HP follows Lv 1–99 table
    const lv50 = atLevel(WARDEN_TROOP, 50);
    const lv100 = atLevel(WARDEN_TROOP, 100);
    expect(lv100.maxHp).toBeGreaterThan(lv50.maxHp);
    expect(lv100.damage - lv50.damage).toBe(149 - 75);
    expect(atLevel(WARDEN_TROOP, 30, withAttr({ str: 5, vit: 5 })))
      .toMatchObject({ damage: lv30.damage + 15 });
    expect(atLevel(WARDEN_TROOP, 30, withAttr({ vit: 5 })).maxHp).toBeGreaterThan(lv30.maxHp);
  });

  it('sets, clamps, and normalizes hudScale', () => {
    const base = createProgression();
    expect(base.hudScale).toBe(HUD_SCALE_DEFAULT);

    expect(ok(setHudScale(base, 0.75)).state.hudScale).toBe(0.75);
    expect(ok(setHudScale(base, 0.1)).state.hudScale).toBe(HUD_SCALE_MIN);
    expect(ok(setHudScale(base, 3)).state.hudScale).toBe(HUD_SCALE_MAX);
    expect(setHudScale(base, Number.NaN)).toEqual({ ok: false, reason: 'invalid-hud-scale' });

    expect(normalizeProgression({}).hudScale).toBe(HUD_SCALE_DEFAULT);
    expect(normalizeProgression({ hudScale: 0.8 }).hudScale).toBe(0.8);
    expect(normalizeProgression({ hudScale: 99 }).hudScale).toBe(HUD_SCALE_MAX);
  });

  it('claimGuildWarReward credits rewards idempotently and advances guildWarRank', () => {
    const base = createProgression();
    expect(base.guildWarRank).toBe(1);
    expect(base.guildWarTrophies).toBe(0);

    const res = claimGuildWarReward(base, {
      warId: 'war-1',
      tier: 1,
      marks: 15,
      cyanCrystals: 6,
      purpleCrystals: 2,
      items: ['iron-ingot'],
      trophies: 10,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.marks).toBe(base.marks + 15);
    expect(res.state.materials.cyanCrystal).toBe(6);
    expect(res.state.materials.purpleCrystal).toBe(2);
    expect(res.state.items['iron-ingot']).toBe((base.items['iron-ingot'] ?? 0) + 1);
    expect(res.state.guildWarTrophies).toBe(10);
    expect(res.state.guildWarRank).toBe(2);

    const dup = claimGuildWarReward(res.state, {
      warId: 'war-1',
      tier: 1,
      marks: 15,
      cyanCrystals: 6,
      purpleCrystals: 2,
      items: ['iron-ingot'],
      trophies: 10,
    });
    expect(dup).toEqual({ ok: false, reason: 'already-claimed' });
  });

  it('unlocks skills and their prerequisites for all owned troops in one grant', () => {
    const initial = createProgression();
    const withHire = { ...initial, hiredTroops: { ...initial.hiredTroops, fencer: 1 } };
    const p = ok(upgradeSkill(withHire, 'warden-tempered-strike')).state;
    const unlocked = normalizeProgression(ok(unlockAllTroopSkills(p)).state);
    const owned = ownedTroopCounts(p);
    for (const def of SKILLS.filter((skill) => skill.enabled && !isInnateSkill(skill))) {
      expect(skillLevel(unlocked, def.id) > 0).toBe(Boolean(owned[def.troopId]));
      if (owned[def.troopId]) expect(skillPrereqMet(unlocked, def.id)).toBe(true);
    }
    expect(unlocked.troopProgress).toEqual(p.troopProgress);
    expect(unlockAllTroopSkills(unlocked).ok).toBe(false);

    const freeSkill = 'warden-oathblade-flurry';
    const downgraded = ok(downgradeSkill(unlocked, freeSkill)).state;
    expect(skillLevel(downgraded, freeSkill)).toBe(skillLevel(unlocked, freeSkill) - 1);
    expect(getTroopProgress(downgraded, 'warden').unspentSkillPoints)
      .toBe(getTroopProgress(p, 'warden').unspentSkillPoints);
  });

  it('upgradeSkill and downgradeSkill enforce tree prerequisites and refund skill points', () => {
    let p = createProgression();
    p = addXp(p, 500, 'warden').state;
    const initialSp = p.troopProgress.warden.unspentSkillPoints;
    expect(initialSp).toBeGreaterThanOrEqual(2);

    // Cannot unlock child when parent is Lv 0
    expect(upgradeSkill(p, 'warden-oathblade-flurry', 'warden-tempered-strike')).toEqual({
      ok: false,
      reason: 'parent-skill-locked',
    });

    // Unlock parent to Lv 1 (child requires Lv 2), then Lv 2, then child
    p = ok(upgradeSkill(p, 'warden-tempered-strike', 'warden-sword-swing')).state;
    expect(upgradeSkill(p, 'warden-oathblade-flurry', 'warden-tempered-strike')).toEqual({
      ok: false,
      reason: 'prerequisite-not-met',
    });
    p = ok(upgradeSkill(p, 'warden-tempered-strike', 'warden-sword-swing')).state;
    p = ok(upgradeSkill(p, 'warden-oathblade-flurry', 'warden-tempered-strike')).state;
    expect(skillLevel(p, 'warden-tempered-strike')).toBe(2);
    expect(skillLevel(p, 'warden-oathblade-flurry')).toBe(1);

    // Cannot downgrade parent below Lv 1 while child has points
    expect(downgradeSkill(p, 'warden-tempered-strike', ['warden-oathblade-flurry'])).toEqual({
      ok: false,
      reason: 'child-skill-active',
    });

    // Downgrade child, then parent (2 -> 1 -> 0), and verify full SP refund
    p = ok(downgradeSkill(p, 'warden-oathblade-flurry')).state;
    p = ok(downgradeSkill(p, 'warden-tempered-strike', ['warden-oathblade-flurry'])).state;
    p = ok(downgradeSkill(p, 'warden-tempered-strike', ['warden-oathblade-flurry'])).state;
    expect(skillLevel(p, 'warden-oathblade-flurry')).toBe(0);
    expect(skillLevel(p, 'warden-tempered-strike')).toBe(0);
    expect(p.troopProgress.warden.unspentSkillPoints).toBe(initialSp);
    expect(downgradeSkill(p, 'warden-sword-swing')).toEqual({ ok: false, reason: 'cannot-downgrade' });
  });

  it('manages up to 3 active skill hotkey slots per character and filters combat skills', () => {
    let p = createProgression();
    p = addXp(p, 500, 'warden').state;

    // Unlocking active skills auto-equips into empty slots
    p = ok(upgradeSkill(p, 'warden-tempered-strike', 'warden-sword-swing')).state;
    expect(getActiveSkillSlots(p, 'warden')).toEqual(['warden-tempered-strike', null, null]);

    p = ok(upgradeSkill(p, 'warden-tempered-strike', 'warden-sword-swing')).state;
    p = ok(upgradeSkill(p, 'warden-oathblade-flurry', 'warden-tempered-strike')).state;
    expect(getActiveSkillSlots(p, 'warden')).toEqual(['warden-tempered-strike', 'warden-oathblade-flurry', null]);

    // Clearing slot 0 removes warden-tempered-strike from combat active skills
    p = ok(setActiveSkillSlot(p, 'warden', 0, null)).state;
    expect(getActiveSkillSlots(p, 'warden')).toEqual([null, 'warden-oathblade-flurry', null]);

    const enc = createEncounter(SETUPS[0], {
      skillLevels: p.skillLevels,
      requireUnlockedSkills: true,
      equippedActiveSkills: equippedActiveSkillsMap(p),
    });
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    const activeIds = (warden.skillStates ?? []).map((s) => s.skillId);
    expect(activeIds).toContain('warden-oathblade-flurry');
    expect(activeIds).not.toContain('warden-tempered-strike');

    // Re-equipping fills the first empty slot (0)
    p = ok(equipActiveSkill(p, 'warden', 'warden-tempered-strike')).state;
    expect(getActiveSkillSlots(p, 'warden')).toEqual(['warden-tempered-strike', 'warden-oathblade-flurry', null]);

    // Clearing all slots then auto-equipping fills them again
    p = ok(setActiveSkillSlot(p, 'warden', 0, null)).state;
    p = ok(setActiveSkillSlot(p, 'warden', 1, null)).state;
    expect(getActiveSkillSlots(p, 'warden')).toEqual([null, null, null]);
    p = ok(autoEquipActiveSkills(p, 'warden')).state;
    expect(getActiveSkillSlots(p, 'warden')).toEqual(['warden-tempered-strike', 'warden-oathblade-flurry', null]);

    // Respec clears all active skill slots
    p = { ...p, gold: 500 };
    p = ok(respecSkills(p, 'warden')).state;
    expect(getActiveSkillSlots(p, 'warden')).toEqual([null, null, null]);
  });
});

it('allocates a draft atomically to the selected troop and rejects overspending', () => {
  // Lv 3 grants 3 + 3 = 6 stat points; 0->1 costs 2, 1->2 costs 2, so int:2 + dex:2 = 8 pts (over budget)
  const initial = addXp(createProgression(), xpToNext(1) + xpToNext(2), 'wizard').state;
  expect(spendAttributes(initial, { int: 2, dex: 2 }, 'wizard')).toEqual({ ok: false, reason: 'no-points' });
  expect(spendAttributes(initial, { int: -1 }, 'wizard')).toEqual({ ok: false, reason: 'invalid-amount' });
  const saved = ok(spendAttributes(initial, { int: 2, dex: 1 }, 'wizard')).state;
  expect(getTroopProgress(saved, 'wizard')).toMatchObject({ unspentPoints: 0, attributes: { int: 2, dex: 1 } });
  expect(getTroopProgress(initial, 'wizard')).toMatchObject({ unspentPoints: 6, attributes: { int: 0, dex: 0 } });
  expect(saved.troopProgress.warden).toEqual(initial.troopProgress.warden);
});

it('derives DEF from VIT and MDEF from INT independently', () => {
  const stats = deriveStats(WARDEN_TROOP, withAttr({ vit: 6, int: 8 }));
  expect(stats).toMatchObject({ def: 3, mdef: 4, critDamagePct: 175 });
});

describe('RO stat curve, class per-level bonuses, and item attribute bonuses', () => {
  it('follows the RO stat point gain and incremental cost curve with a 99 base cap', () => {
    expect(statPointsForLevelUp(1)).toBe(0);
    expect(statPointsForLevelUp(2)).toBe(3);
    expect(statPointsForLevelUp(5)).toBe(4);
    expect(statPointsForLevelUp(10)).toBe(5);
    expect(statPointsForLevelUp(50)).toBe(13);

    expect(attributePointCost(0)).toBe(2);
    expect(attributePointCost(9)).toBe(2);
    expect(attributePointCost(10)).toBe(3);
    expect(attributePointCost(19)).toBe(3);
    expect(attributePointCost(20)).toBe(4);
    expect(attributePointCost(98)).toBe(11);
    expect(attributePointCost(MAX_BASE_ATTRIBUTE)).toBe(Infinity);

    // 9 -> 11 crosses the 10-point tier: 2 + 3 = 5
    expect(attributeAllocationCost(9, 2)).toBe(5);

    const capped: Progression = {
      ...createProgression(),
      troopProgress: {
        ...createProgression().troopProgress,
        warden: {
          ...createProgression().troopProgress.warden,
          unspentPoints: 500,
          attributes: { str: MAX_BASE_ATTRIBUTE, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 },
        },
      },
    };
    expect(spendAttributes(capped, { str: 1 }, 'warden')).toEqual({ ok: false, reason: 'max-attribute' });
  });

  it('gives every class an equal 1.5/level bonus budget capped at Lv 50 and counts toward milestones', () => {
    for (const id of Object.keys(CHARACTERS) as CharacterId[]) {
      const rates = CLASS_STAT_BONUS_PER_LEVEL[id];
      expect(rates).toBeDefined();
      const sum = Object.values(rates).reduce((a, b) => a + b, 0);
      expect(sum).toBeCloseTo(1.5, 6);
    }

    expect(classLevelBonusAttributes('warden', 1)).toEqual({ str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 });
    expect(classLevelBonusAttributes('warden', 6)).toEqual({ str: 3, agi: 0, vit: 3, dex: 1, int: 0, luk: 0 });
    expect(classLevelBonusAttributes('warden', LEVEL_BONUS_CAP_LEVEL)).toEqual(
      classLevelBonusAttributes('warden', LEVEL_BONUS_CAP_LEVEL + 25),
    );

    // Wizard at Lv 6 gets +4 INT from class level bonus; investing 1 base INT reaches 5 total INT milestone (+10 MATK)
    const lv6Base0 = deriveStats(WIZARD_TROOP, withAttr({ int: 0 }), undefined, undefined, undefined, undefined, 6);
    const lv6Base1 = deriveStats(WIZARD_TROOP, withAttr({ int: 1 }), undefined, undefined, undefined, undefined, 6);
    expect(lv6Base1.magicAttack - lv6Base0.magicAttack).toBe(11);
  });

  it('aggregates item + random-option attribute bonuses into effectiveAttributes and deriveStats', () => {
    const equipped = { helm: 'inst:1' } as const;
    const equipInstances = {
      'inst:1': {
        id: 'inst:1',
        itemId: 'iron-cap',
        options: [{ stat: 'str' as const, value: 3, tier: 'gold' as const }],
      },
    };
    const customEquipStats = { 'iron-cap': { str: 2 } };
    const eff = effectiveAttributes('warden', withAttr({ str: 0 }), 1, equipped, customEquipStats, {}, equipInstances);
    expect(eff.item.str).toBe(5);
    expect(eff.total.str).toBe(5);

    const bare = deriveStats(WARDEN_TROOP, zero);
    const geared = deriveStats(WARDEN_TROOP, zero, equipped, customEquipStats, {}, { equipInstances });
    // +5 STR from item + random option triggers +5 ATK per point AND +10 ATK milestone = +15 ATK
    expect(geared.damage - bare.damage).toBe(15);
  });
});

it('migrates Acid Juggling learned, equipped, and admin-granted ranks to Catastrophic Reaction', () => {
  const legacy = 'alchemist-acid-juggling';
  const current = 'alchemist-catastrophic-reaction';
  const base = createProgression();
  const migrated = normalizeProgression({
    ...base, skillSystemMigrated: true,
    skillLevels: { [legacy]: 6, [current]: 4, 'alchemist-volatile-brew': 5 },
    adminSkillRanks: { [legacy]: 2 },
    troopProgress: { ...base.troopProgress,
      alchemist: { ...base.troopProgress.alchemist, activeSkillSlots: [null, legacy, null] } },
  });
  expect(migrated.skillLevels[current]).toBe(5);
  expect(migrated.troopProgress.alchemist.unspentSkillPoints).toBe(base.troopProgress.alchemist.unspentSkillPoints + 1);
  expect(migrated.skillLevels[legacy]).toBeUndefined();
  expect(migrated.adminSkillRanks?.[current]).toBe(2);
  expect(migrated.troopProgress.alchemist.activeSkillSlots[1]).toBe(current);
  expect(normalizeProgression(migrated).skillLevels).toEqual(migrated.skillLevels);
});


it('migrates Samurai Will ranks and loadout to Thousand Petal Tempest', () => {
  const old = 'samurai-samurai-will', id = 'samurai-thousand-petal-tempest';
  const base = createProgression();
  const saved = normalizeProgression({ ...base, skillSystemMigrated: true,
    skillLevels: { [old]: 6, [id]: 3, 'samurai-blade-rhythm': 5 }, adminSkillRanks: { [old]: 2 },
    troopProgress: { ...base.troopProgress, samurai: { ...base.troopProgress.samurai, activeSkillSlots: [null, old, null] } },
  });
  expect(saved.skillLevels).toMatchObject({ [id]: 5 });
  expect(saved.troopProgress.samurai.unspentSkillPoints).toBe(base.troopProgress.samurai.unspentSkillPoints + 1);
  expect(saved.skillLevels[old]).toBeUndefined();
  expect(saved.adminSkillRanks?.[id]).toBe(2);
  expect(saved.troopProgress.samurai.activeSkillSlots[1]).toBe(id);
});

it('migrates Lead Hail ranks and equipped slots to Death Carousel', () => {
  const old = 'gunner-lead-hail', id = 'gunner-death-carousel';
  const base = createProgression();
  const saved = normalizeProgression({ ...base, skillSystemMigrated: true,
    skillLevels: { [old]: 6, [id]: 3, 'gunner-armor-piercing-round': 5 }, adminSkillRanks: { [old]: 2 },
    troopProgress: { ...base.troopProgress, gunner: { ...base.troopProgress.gunner, activeSkillSlots: [null, old, null] } },
  });
  expect(saved.skillLevels).toMatchObject({ [id]: 5 });
  expect(saved.troopProgress.gunner.unspentSkillPoints).toBe(base.troopProgress.gunner.unspentSkillPoints + 1);
  expect(saved.skillLevels[old]).toBeUndefined();
  expect(saved.adminSkillRanks?.[id]).toBe(2);
  expect(saved.troopProgress.gunner.activeSkillSlots[1]).toBe(id);
});

it('migrates Grim’s Reaper and Final Fist ranks and equipped slots to Last Reaping and Heaven-Shattering Fist', () => {
  const base = createProgression();
  const saved = normalizeProgression({
    ...base,
    skillSystemMigrated: true,
    skillLevels: {
      'reaper-grims-reaper': 5,
      'reaper-grim-momentum': 5,
      'brawler-final-fist': 4,
      'brawler-concussive-blow': 5,
    },
    troopProgress: {
      ...base.troopProgress,
      reaper: { ...base.troopProgress.reaper, activeSkillSlots: ['reaper-grims-reaper', null, null] },
      brawler: { ...base.troopProgress.brawler, activeSkillSlots: [null, 'brawler-final-fist', null] },
    },
  });
  expect(saved.skillLevels['reaper-last-reaping']).toBe(5);
  expect(saved.skillLevels['reaper-grims-reaper']).toBeUndefined();
  expect(saved.troopProgress.reaper.activeSkillSlots[0]).toBe('reaper-last-reaping');
  expect(saved.skillLevels['brawler-heaven-shattering-fist']).toBe(4);
  expect(saved.skillLevels['brawler-final-fist']).toBeUndefined();
  expect(saved.troopProgress.brawler.activeSkillSlots[1]).toBe('brawler-heaven-shattering-fist');
});

it('migrates Sonic Slash and Power Swing ranks and equipped slots to Thousand Cuts and Runaway Fortune', () => {
  const base = createProgression();
  const saved = normalizeProgression({
    ...base,
    skillSystemMigrated: true,
    skillLevels: {
      'rogue-sonic-slash': 6,
      'rogue-backstab': 5,
      'merchant-power-swing': 4,
      'merchant-heavy-overhead': 5,
    },
    troopProgress: {
      ...base.troopProgress,
      rogue: { ...base.troopProgress.rogue, activeSkillSlots: ['rogue-sonic-slash', null, null] },
      merchant: { ...base.troopProgress.merchant, activeSkillSlots: [null, 'merchant-power-swing', null] },
    },
  });
  expect(saved.skillLevels['rogue-thousand-cuts']).toBe(5);
  expect(saved.troopProgress.rogue.unspentSkillPoints).toBe(base.troopProgress.rogue.unspentSkillPoints + 1);
  expect(saved.skillLevels['rogue-sonic-slash']).toBeUndefined();
  expect(saved.troopProgress.rogue.activeSkillSlots[0]).toBe('rogue-thousand-cuts');
  expect(saved.skillLevels['merchant-runaway-fortune']).toBe(4);
  expect(saved.skillLevels['merchant-power-swing']).toBeUndefined();
  expect(saved.troopProgress.merchant.activeSkillSlots[1]).toBe('merchant-runaway-fortune');
});

it('migrates Sharpshoot and Thousandfold Thrust ranks and equipped slots to Gale-Prism Barrage and Starpoint Constellation', () => {
  const base = createProgression();
  const saved = normalizeProgression({
    ...base,
    skillSystemMigrated: true,
    skillLevels: {
      'archer-sharpshoot': 5,
      'archer-piercing-shot': 5,
      'fencer-thousandfold-thrust': 7,
      'fencer-exploit-weakness': 5,
    },
    troopProgress: {
      ...base.troopProgress,
      archer: { ...base.troopProgress.archer, activeSkillSlots: ['archer-sharpshoot', null, null] },
      fencer: { ...base.troopProgress.fencer, activeSkillSlots: [null, 'fencer-thousandfold-thrust', null] },
    },
  });
  expect(saved.skillLevels['archer-gale-prism-barrage']).toBe(5);
  expect(saved.skillLevels['archer-sharpshoot']).toBeUndefined();
  expect(saved.troopProgress.archer.activeSkillSlots[0]).toBe('archer-gale-prism-barrage');
  expect(saved.skillLevels['fencer-starpoint-constellation']).toBe(5);
  expect(saved.troopProgress.fencer.unspentSkillPoints).toBe(base.troopProgress.fencer.unspentSkillPoints + 2);
  expect(saved.skillLevels['fencer-thousandfold-thrust']).toBeUndefined();
  expect(saved.troopProgress.fencer.activeSkillSlots[1]).toBe('fencer-starpoint-constellation');
});
