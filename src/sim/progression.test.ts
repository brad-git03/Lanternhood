import { describe, expect, it } from 'vitest';
import { createEncounter, runToCompletion, SETUPS, stepEncounter, attackCycleMs, type Encounter, type EncounterEvent } from './encounter';
import { resolvePose } from './animation';
import {
  addXp, autoEquipActiveSkills, claimDungeonReward, claimGuildWarReward, claimMiningReward, createProgression,
  downgradeSkill, equipActiveSkill, equippedActiveSkillsMap, getActiveSkillSlots, getTroopProgress, HUD_SCALE_DEFAULT, HUD_SCALE_MAX,
  HUD_SCALE_MIN, normalizeProgression, respecSkills, setActiveSkillSlot, setHidePartyCards, setHudScale,
  skillLevel, skillPrereqMet, spendAttributes, spendPoint, unlockAllTroopSkills, upgradeSkill, type Progression,
} from './progression';
import { ownedTroopCounts } from './shop';
import { isInnateSkill, SKILL_BY_ID, SKILLS, skillUpgradeCost } from './skills';
import { seedFromString } from './rng';
import {
  deriveStats, effectiveCastMs, ARCHER_TROOP, spellDamage, troopCycleMs, WARDEN_TROOP, WIZARD_TROOP, type TroopDef,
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

  it('reaching 100 XP at level 1 grants one point and carries the overflow', () => {
    const p0 = { ...addXp(createProgression(), 90).state, marks: 10 };
    const p = addXp(p0, 25);
    expect(p.levelsGained).toBe(1);
    expect(p.state).toMatchObject({ level: 2, xp: 15, unspentPoints: 1, marks: 10 });
  });

  it('one XP award resolves several level-ups', () => {
    const { state, levelsGained } = addXp(createProgression(), 100 + 200 + 50);
    expect(levelsGained).toBe(2);
    expect(state).toMatchObject({ level: 3, xp: 50, unspentPoints: 2 });
  });

  it('spends whole points on one attribute and refuses at zero', () => {
    const p = addXp(createProgression(), 100).state;
    const spent = ok(spendPoint(p, 'str'));
    expect(spent.state.attributes.str).toBe(1);
    expect(spent.state.unspentPoints).toBe(0);
    expect(spendPoint(spent.state, 'str')).toEqual({ ok: false, reason: 'no-points' });
  });

  it('levels each character independently and migrates legacy saves', () => {
    const p = addXp(createProgression(), 25, 'wizard').state;
    expect(p.troopProgress.wizard.xp).toBe(25);
    expect(p.troopProgress.warden.xp).toBe(0);

    const partyXp = addXp(p, 100, 'wizard').state;
    const wizSpent = ok(spendPoint(partyXp, 'int', 'wizard'));
    expect(wizSpent.state.troopProgress.wizard.attributes.int).toBe(1);
    expect(wizSpent.state.troopProgress.warden.attributes.int).toBe(0);

    const migrated = normalizeProgression({
      level: 3, xp: 40, unspentPoints: 2,
      attributes: { str: 4, agi: 2, vit: 1, dex: 0, int: 0, luk: 0 },
    });
    expect(migrated.troopProgress.wizard).toMatchObject({
      level: 3, xp: 40, unspentPoints: 2,
      attributes: { str: 4, agi: 2, vit: 1, dex: 0, int: 0, luk: 0 },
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
    const p = normalizeProgression({ marks: -3, level: 0, attributes: { str: 2, agi: 'x' }, claimedRuns: ['a', 5] });
    expect(p).toMatchObject({ marks: 0, level: 1, attributes: { str: 2, agi: 0 }, claimedRuns: ['a'] });
  });
});

describe('troop attributes by role', () => {
  const d = (t: TroopDef, a: Partial<Progression['attributes']>) => deriveStats(t, withAttr(a));

  it('unmodified Warden matches the base combat stats', () => {
    const s = d(WARDEN_TROOP, {});
    expect(s).toMatchObject({ maxHp: 40, damage: 7, critChancePct: 0, critDamagePct: 175, attackSpeedPct: -50 });
    expect(troopCycleMs(WARDEN_TROOP, s)).toBeCloseTo(1250 / 0.5);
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
    expect(d(mage, { int: 1 })).toMatchObject({
      magicAttack: mage.base.magicAttack + 1,
      maxMp: (mage.base.maxMp ?? 35) + 5,
      mpRegenPerSec: (mage.base.mpRegenPerSec ?? 2.5) + 0.5,
    });
    expect(d(WARDEN_TROOP, { int: 1 })).toMatchObject({
      magicAttack: 1,
      maxMp: (WARDEN_TROOP.base.maxMp ?? 35) + 5,
      mpRegenPerSec: (WARDEN_TROOP.base.mpRegenPerSec ?? 2.5) + 0.5,
    });
  });

  it('AGI adds Flee per point and attack speed at each 10-point milestone', () => {
    for (const t of [WARDEN_TROOP, ranged, mage]) {
      expect(d(t, { agi: 9 })).toMatchObject({
        attackSpeedPct: t.base.attackSpeedPct,
        flee: (t.base.flee ?? 6) + 9,
      });
      expect(d(t, { agi: 10 }).attackSpeedPct).toBe(t.base.attackSpeedPct + 1.5);
      expect(d(t, { agi: 25 }).attackSpeedPct).toBe(t.base.attackSpeedPct + 3);
    }
  });

  it('adds 3 percentage points of crit chance per 10 LUK for every role', () => {
    for (const t of [WARDEN_TROOP, ranged, mage]) {
      expect(d(t, { luk: 9 }).critChancePct).toBe(t.base.critChancePct);
      expect(d(t, { luk: 10 })).toMatchObject({ critChancePct: t.base.critChancePct + 3, critDamagePct: 175 });
      expect(d(t, { luk: 21 }).critChancePct).toBe(t.base.critChancePct + 6);
    }
  });

  it('adds permanent 5-point STR, VIT, INT and role-specific DEX milestones', () => {
    for (const [str, damage] of [[4, 11], [5, 22], [6, 23], [10, 37], [25, 82]]) {
      expect(d(WARDEN_TROOP, { str }).damage).toBe(damage);
    }
    for (const t of [ranged, mage]) {
      expect(d(t, { str: 6 }).damage).toBe(t.base.damage + 8);
      expect(d(t, { vit: 5 }).maxHp).toBe(t.base.maxHp + 30);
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
    const enc = runToCompletion(createEncounter(setup('vein-guard')));
    expect(enc.events.some((e) => e.type === 'hit' && e.critical)).toBe(false);
    expect(wardenHits(enc).map((e) => e.type === 'hit' && e.hpAfter)).toEqual([14, 7, 0]);
  });

  it('100% chance makes every Warden hit critical: 7 resolves to 12 before the clamp', () => {
    const enc = runToCompletion(createEncounter(setup('crit-check')));
    const hits = wardenHits(enc);
    expect(hits.map((e) => e.type === 'hit' && [e.critical, e.damage, e.hpLost, e.hpAfter]))
      .toEqual([[true, 12, 12, 9], [true, 12, 9, 0]]);
    // One event per hit.
    expect(new Set(hits.map((e) => e.attackId)).size).toBe(hits.length);
    expect(enc.winner).toBe('hero');
  });

  it('crit rolls are seeded: same seed, same fight; LUK snapshot feeds the roll', () => {
    const heroStats = deriveStats(WARDEN_TROOP, withAttr({ luk: 170 }));
    const run = (seed: number) => runToCompletion(createEncounter(setup('vein-guard'), { seed, heroStats })).events;
    const a = run(seedFromString('run-1'));
    expect(run(seedFromString('run-1'))).toEqual(a);
    const crits = a.filter((e) => e.type === 'hit' && e.attacker === 'warden' && e.critical);
    expect(crits.length).toBeGreaterThan(0);
    for (const c of crits) if (c.type === 'hit') expect(c.damage).toBe(Math.round(7 * 1.75));
    expect(run(seedFromString('run-2'))).not.toEqual(a);
  });

  it('AGI scales windup, impact and recovery in the simulation and the visuals', () => {
    const heroStats = deriveStats(WARDEN_TROOP, withAttr({ agi: 25 }));
    const enc = createEncounter(setup('vein-guard'), { heroStats });
    expect(attackCycleMs(enc.actors[0])).toBeCloseTo(1250 / 0.53);
    while (!enc.events.some((e) => e.type === 'hit' && e.attacker === 'warden')) stepEncounter(enc);
    const hit = wardenHits(enc)[0];
    const start = enc.events.find((e) => e.type === 'attack-start' && e.attackId === hit.attackId)!;
    expect(hit.t - start.t).toBeGreaterThanOrEqual(200 / 0.53);
    expect(hit.t - start.t).toBeLessThan(200 / 0.53 + 17);
    // The impact frame (index 2) shows when the scaled impact lands.
    expect(resolvePose(enc.actors[0])).toMatchObject({ action: 'attack', index: 2 });
  });

  it('VIT raises the snapshotted max HP and the encounter starts at full health', () => {
    const enc = createEncounter(setup('vein-guard'), { heroStats: deriveStats(WARDEN_TROOP, withAttr({ vit: 3 })) });
    expect(enc.actors[0]).toMatchObject({ hp: 46, stats: { maxHp: 46 } });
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

  it('respecs non-basic skills for Grave Marks and restores level Skill Points', () => {
    let p = { ...createProgression(), marks: 50 };
    p = addXp(p, 100, 'warden').state; // Lv 2 -> 2 SP total
    p = ok(upgradeSkill(p, 'warden-tempered-strike')).state;
    p = ok(upgradeSkill(p, 'warden-lantern-guard')).state;
    expect(p.troopProgress.warden.unspentSkillPoints).toBe(0);

    const respec = ok(respecSkills(p, 'warden'));
    expect(respec.state.marks).toBe(25);
    expect(respec.state.troopProgress.warden.unspentSkillPoints).toBe(2);
    expect(skillLevel(respec.state, 'warden-tempered-strike')).toBe(0);
    expect(skillLevel(respec.state, 'warden-lantern-guard')).toBe(0);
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

  it('accelerates native HP and offense through level 30 and continues with fixed gains afterward', () => {
    const atLevel = (troop: TroopDef, level: number, attrs = zero) =>
      deriveStats(troop, attrs, undefined, undefined, undefined, undefined, level);
    expect(atLevel(WARDEN_TROOP, 2)).toMatchObject({ maxHp: 44, damage: 8 });
    expect(atLevel(WIZARD_TROOP, 2).maxHp).toBe(Math.round(WIZARD_TROOP.base.maxHp + 2.5));
    expect(atLevel(WARDEN_TROOP, 20)).toMatchObject({ maxHp: 127, damage: 31 });
    const lv30 = atLevel(WARDEN_TROOP, 30);
    expect(lv30).toMatchObject({ maxHp: 184, damage: 46 });
    expect(atLevel(WIZARD_TROOP, 30).magicAttack).toBe(47);
    expect(atLevel(WARDEN_TROOP, 31)).toMatchObject({ maxHp: 190, damage: 47 });
    expect(atLevel(WARDEN_TROOP, 50)).toMatchObject({ maxHp: 305, damage: 75 });
    expect(atLevel(WARDEN_TROOP, 100)).toMatchObject({ maxHp: 609, damage: 149 });
    expect(atLevel(WARDEN_TROOP, 30, withAttr({ str: 5, vit: 5 })))
      .toMatchObject({ maxHp: lv30.maxHp + 30, damage: lv30.damage + 15 });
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

    const freeSkill = 'warden-sweeping-cut';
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
    expect(upgradeSkill(p, 'warden-sweeping-cut', 'warden-tempered-strike')).toEqual({
      ok: false,
      reason: 'parent-skill-locked',
    });

    // Unlock parent to Lv 1 (child requires Lv 2), then Lv 2, then child
    p = ok(upgradeSkill(p, 'warden-tempered-strike', 'warden-sword-swing')).state;
    expect(upgradeSkill(p, 'warden-sweeping-cut', 'warden-tempered-strike')).toEqual({
      ok: false,
      reason: 'prerequisite-not-met',
    });
    p = ok(upgradeSkill(p, 'warden-tempered-strike', 'warden-sword-swing')).state;
    p = ok(upgradeSkill(p, 'warden-sweeping-cut', 'warden-tempered-strike')).state;
    expect(skillLevel(p, 'warden-tempered-strike')).toBe(2);
    expect(skillLevel(p, 'warden-sweeping-cut')).toBe(1);

    // Cannot downgrade parent below Lv 1 while child has points
    expect(downgradeSkill(p, 'warden-tempered-strike', ['warden-sweeping-cut'])).toEqual({
      ok: false,
      reason: 'child-skill-active',
    });

    // Downgrade child, then parent (2 -> 1 -> 0), and verify full SP refund
    p = ok(downgradeSkill(p, 'warden-sweeping-cut')).state;
    p = ok(downgradeSkill(p, 'warden-tempered-strike', ['warden-sweeping-cut'])).state;
    p = ok(downgradeSkill(p, 'warden-tempered-strike', ['warden-sweeping-cut'])).state;
    expect(skillLevel(p, 'warden-sweeping-cut')).toBe(0);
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
    p = ok(upgradeSkill(p, 'warden-sweeping-cut', 'warden-tempered-strike')).state;
    expect(getActiveSkillSlots(p, 'warden')).toEqual(['warden-tempered-strike', 'warden-sweeping-cut', null]);

    // Clearing slot 0 removes warden-tempered-strike from combat active skills
    p = ok(setActiveSkillSlot(p, 'warden', 0, null)).state;
    expect(getActiveSkillSlots(p, 'warden')).toEqual([null, 'warden-sweeping-cut', null]);

    const enc = createEncounter(SETUPS[0], {
      skillLevels: p.skillLevels,
      requireUnlockedSkills: true,
      equippedActiveSkills: equippedActiveSkillsMap(p),
    });
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    const activeIds = (warden.skillStates ?? []).map((s) => s.skillId);
    expect(activeIds).toContain('warden-sweeping-cut');
    expect(activeIds).not.toContain('warden-tempered-strike');

    // Re-equipping fills the first empty slot (0)
    p = ok(equipActiveSkill(p, 'warden', 'warden-tempered-strike')).state;
    expect(getActiveSkillSlots(p, 'warden')).toEqual(['warden-tempered-strike', 'warden-sweeping-cut', null]);

    // Clearing all slots then auto-equipping fills them again
    p = ok(setActiveSkillSlot(p, 'warden', 0, null)).state;
    p = ok(setActiveSkillSlot(p, 'warden', 1, null)).state;
    expect(getActiveSkillSlots(p, 'warden')).toEqual([null, null, null]);
    p = ok(autoEquipActiveSkills(p, 'warden')).state;
    expect(getActiveSkillSlots(p, 'warden')).toEqual(['warden-tempered-strike', 'warden-sweeping-cut', null]);

    // Respec clears all active skill slots
    p = { ...p, marks: 50 };
    p = ok(respecSkills(p, 'warden')).state;
    expect(getActiveSkillSlots(p, 'warden')).toEqual([null, null, null]);
  });
});

it('allocates a draft atomically to the selected troop and rejects overspending', () => {
  const initial = addXp(createProgression(), 300, 'wizard').state;
  expect(spendAttributes(initial, { int: 2, dex: 1 }, 'wizard')).toEqual({ ok: false, reason: 'no-points' });
  expect(spendAttributes(initial, { int: -1 }, 'wizard')).toEqual({ ok: false, reason: 'invalid-amount' });
  const saved = ok(spendAttributes(initial, { int: 1, dex: 1 }, 'wizard')).state;
  expect(getTroopProgress(saved, 'wizard')).toMatchObject({ unspentPoints: 0, attributes: { int: 1, dex: 1 } });
  expect(getTroopProgress(initial, 'wizard')).toMatchObject({ unspentPoints: 2, attributes: { int: 0, dex: 0 } });
  expect(saved.troopProgress.warden).toEqual(initial.troopProgress.warden);
});

it('derives DEF from VIT and MDEF from INT independently', () => {
  const stats = deriveStats(WARDEN_TROOP, withAttr({ vit: 6, int: 8 }));
  expect(stats).toMatchObject({ def: 3, mdef: 4, critDamagePct: 175 });
});
