import { beforeEach, describe, expect, it } from 'vitest';
import {
  ADVENTURER_RANK_TIERS,
  adventurerRankFromXp,
  bountyRankXpReward,
  CRYPT_MILESTONES,
  evaluateAchievements,
  evaluateCryptMilestones,
  evaluateDailyBounties,
  evaluateRankTasks,
  evaluateTutorialTasks,
  getActiveObjective,
  JOURNAL_ACHIEVEMENTS,
  JOURNAL_ALL_CHAPTERS_DONE,
  JOURNAL_CHAPTERS,
  localDateKey,
  MAX_ADVENTURER_RANK,
} from './adventurerRank';
import {
  applyDropRate,
  applyExpRate,
  applyMarksRate,
  getDevConfig,
  resetDevConfig,
  setFeatureOverride,
  updateDevConfig,
} from './devConfig';
import {
  featureLockTooltip,
  isFeatureUnlocked,
  resolveFeatureVisibility,
} from './featureGates';
import {
  applyStageToMapConfig,
  FIELD_STAGE_DEFS,
  hasFieldStages,
  maxUnlockedFieldStage,
} from './fieldStages';
import { createFieldsEncounter } from './fieldsEncounter';
import { getMapConfig } from './maps';
import { MONSTERS } from './monsters';
import { generateMap } from './overworld';
import { generateTutorialField, TUTORIAL_FIELD_SIZE } from './tutorialField';
import {
  claimDailyBounty,
  claimRankTask,
  completeGuestOnboarding,
  createProgression,
  equipItem,
  markContextualSpotlightSeen,
  normalizeProgression,
  recordDailyBountyProgress,
  recordFieldKill,
  recordJournalFlag,
  recordVisitedLocation,
  recordWorldOneScoutMeeting,
  resetTutorialForReplay,
  setActiveTitle,
  setAdventurerRank,
  spendPoint,
  type Progression,
  upgradeSkill,
} from './progression';
import { sellToolShopItems } from './toolShop';

describe('devConfig', () => {
  beforeEach(() => {
    resetDevConfig();
  });

  it('clamps and applies live EXP, Drop, and Grave Marks multipliers', () => {
    const cfg = updateDevConfig({ expRate: 5, dropRate: 2.5, marksRate: 3 });
    expect(cfg.expRate).toBe(5);
    expect(applyExpRate(12, cfg)).toBe(60);
    expect(applyDropRate(0.2, cfg)).toBeCloseTo(0.5);
    expect(applyDropRate(0.8, cfg)).toBe(1);
    expect(applyMarksRate(25, cfg)).toBe(75);
  });

  it('supports master feature-gating disable and per-feature overrides', () => {
    expect(resolveFeatureVisibility('bossRaid', 1, getDevConfig())).toBe('hidden');
    expect(resolveFeatureVisibility('shop', 1, getDevConfig())).toBe('locked');

    setFeatureOverride('bossRaid', 'unlocked');
    expect(resolveFeatureVisibility('bossRaid', 1, getDevConfig())).toBe('unlocked');

    updateDevConfig({ featureGatingEnabled: false });
    expect(resolveFeatureVisibility('guildWar', 1, getDevConfig())).toBe('unlocked');
  });
});

describe('fieldStages', () => {
  beforeEach(() => {
    resetDevConfig();
  });

  it('makes Stage 01 beginner-friendly with fewer monsters and no boss, and Stage 05 includes the boss', () => {
    const base = getMapConfig('fields');
    const s1 = applyStageToMapConfig(base, 1);
    const s5 = applyStageToMapConfig(base, 5);
    expect(s1.maxMonsters).toBe(Math.min(base.maxMonsters, FIELD_STAGE_DEFS[1].maxMonsters));
    expect(s1.monsters.length).toBe(2);
    expect(s1.bosses.length).toBe(0);
    expect(s5.maxMonsters).toBeGreaterThan(s1.maxMonsters);
    expect(s5.bosses.length).toBeGreaterThan(0);
  });

  it('unlocks Emberstead Fields stages 01–05 sequentially by stage clears inside Chapter I', () => {
    expect(maxUnlockedFieldStage('fields', 1, {})).toBe(1);
    expect(maxUnlockedFieldStage('fields', 1, { fields: 1 })).toBe(2);
    expect(maxUnlockedFieldStage('fields', 1, { fields: 2 })).toBe(3);
    expect(maxUnlockedFieldStage('fields', 1, { fields: 3 })).toBe(4);
    expect(maxUnlockedFieldStage('fields', 1, { fields: 4 })).toBe(5);
    expect(maxUnlockedFieldStage('fields', 1, {}, { featureGatingEnabled: true, unlockAllFieldStages: true })).toBe(5);
  });
});

describe('featureGates', () => {
  beforeEach(() => {
    resetDevConfig();
  });

  it('hides endgame modes at Chapter 1 while unlocking mid-chapter features at their matching steps', () => {
    const ch1Start = createProgression();
    expect(resolveFeatureVisibility('tutorial', ch1Start)).toBe('unlocked');
    expect(resolveFeatureVisibility('fields', ch1Start)).toBe('locked');
    expect(resolveFeatureVisibility('shop', ch1Start)).toBe('locked');
    expect(resolveFeatureVisibility('summon', ch1Start)).toBe('locked');
    expect(resolveFeatureVisibility('town', ch1Start)).toBe('unlocked');
    expect(resolveFeatureVisibility('crypt', ch1Start)).toBe('hidden');
    expect(resolveFeatureVisibility('raids', ch1Start)).toBe('hidden');
    expect(resolveFeatureVisibility('alchemy', ch1Start)).toBe('hidden');
    expect(resolveFeatureVisibility('bossRaid', ch1Start)).toBe('hidden');
    expect(resolveFeatureVisibility('guildWar', ch1Start)).toBe('hidden');

    const ch1AfterStep5 = { ...ch1Start, claimedRankTasks: ['r1-level-and-point'] };
    expect(resolveFeatureVisibility('fields', ch1AfterStep5)).toBe('unlocked');
    expect(resolveFeatureVisibility('shop', ch1AfterStep5)).toBe('unlocked');
    expect(resolveFeatureVisibility('town', ch1AfterStep5)).toBe('unlocked');
    expect(resolveFeatureVisibility('crypt', ch1AfterStep5)).toBe('hidden');

    // Chapter II opens Workers for a party with no Crypt progress.
    const ch2 = { ...ch1Start, journalChapter: 2 };
    expect(resolveFeatureVisibility('crypt', ch2)).toBe('hidden');
    expect(resolveFeatureVisibility('workers', ch2)).toBe('unlocked');

    // Chapter 3 unlocks Steppe & Steppe Town; Step 3-2 unlocks Enchanting, Alchemy & Raids
    const ch3 = { ...ch1Start, journalChapter: 3 };
    expect(isFeatureUnlocked('steppetown', ch3)).toBe(true);
    expect(isFeatureUnlocked('enchanting', ch3)).toBe(false);
    expect(isFeatureUnlocked('alchemy', ch3)).toBe(false);
    expect(isFeatureUnlocked('raids', ch3)).toBe(false);
    const ch3AfterStep2 = { ...ch3, claimedRankTasks: ['c3-visit-steppetown'] };
    expect(isFeatureUnlocked('enchanting', ch3AfterStep2)).toBe(true);
    expect(isFeatureUnlocked('alchemy', ch3AfterStep2)).toBe(true);
    expect(isFeatureUnlocked('raids', ch3AfterStep2)).toBe(true);

    expect(isFeatureUnlocked('guildWar', JOURNAL_ALL_CHAPTERS_DONE)).toBe(true);
    expect(featureLockTooltip('mirewood')).toBe('Defeat Kharok in Sunscar Steppe 05 (Chapter III) to unlock Mirewood Fen');
  });

  it('opens Boss Raid in Chapter III and preserves earlier access from old Crypt clears', () => {
    const base = createProgression();
    const ch2NoCrypt5 = { ...base, journalChapter: 2, cryptHighestCleared: 2 };
    expect(resolveFeatureVisibility('bossRaid', ch2NoCrypt5)).toBe('locked');
    expect(isFeatureUnlocked('mirewood', ch2NoCrypt5)).toBe(false);

    const ch2Crypt5 = { ...base, journalChapter: 2, cryptHighestCleared: 5 };
    expect(isFeatureUnlocked('bossRaid', ch2Crypt5)).toBe(true);
    expect(isFeatureUnlocked('mirewood', ch2Crypt5)).toBe(false);

    expect(isFeatureUnlocked('bossRaid', { ...base, journalChapter: 3 })).toBe(true);
    const ch4 = { ...base, journalChapter: 4 };
    expect(isFeatureUnlocked('mirewood', ch4)).toBe(true);
  });

  it('requires both the Crypt preview toggle and verified admin access', () => {
    const lateSave = { ...createProgression(), journalChapter: 5, cryptHighestCleared: 10 };
    updateDevConfig({ featureGatingEnabled: false });
    setFeatureOverride('crypt', 'unlocked');
    expect(resolveFeatureVisibility('crypt', lateSave, getDevConfig(), true)).toBe('hidden');
    updateDevConfig({ cryptAdminPreview: true });
    expect(resolveFeatureVisibility('crypt', lateSave, getDevConfig(), false)).toBe('hidden');
    expect(resolveFeatureVisibility('crypt', createProgression(), getDevConfig(), true)).toBe('unlocked');
  });

  it('opens the public Crypt at Chapter III when public access is enabled', () => {
    const base = createProgression();
    updateDevConfig({ cryptPublicAccess: true });
    expect(resolveFeatureVisibility('crypt', { ...base, journalChapter: 2 })).toBe('hidden');
    expect(resolveFeatureVisibility('crypt', { ...base, journalChapter: 3 })).toBe('unlocked');
  });

  it('keeps Dummy Test and Battle Arena strictly admin-only regardless of progression or devConfig overrides', () => {
    const maxed = {
      ...createProgression(),
      journalChapter: JOURNAL_ALL_CHAPTERS_DONE,
      cryptHighestCleared: 10,
      claimedRankTasks: ['c2-crypt-5', 'c3-visit-steppetown'],
    };
    const ch1 = createProgression();

    // Non-admin: always hidden even at max progression or with devConfig overrides
    expect(resolveFeatureVisibility('dummyTest', maxed)).toBe('hidden');
    expect(resolveFeatureVisibility('battleArena', maxed)).toBe('hidden');
    expect(isFeatureUnlocked('dummyTest', maxed)).toBe(false);
    expect(isFeatureUnlocked('battleArena', maxed)).toBe(false);

    updateDevConfig({ featureGatingEnabled: false });
    setFeatureOverride('dummyTest', 'unlocked');
    setFeatureOverride('battleArena', 'unlocked');
    expect(resolveFeatureVisibility('dummyTest', maxed, getDevConfig(), false)).toBe('hidden');
    expect(resolveFeatureVisibility('battleArena', maxed, getDevConfig(), false)).toBe('hidden');

    // Verified admin: immediately unlocked even at Chapter 1
    resetDevConfig();
    expect(resolveFeatureVisibility('dummyTest', ch1, getDevConfig(), true)).toBe('unlocked');
    expect(resolveFeatureVisibility('battleArena', ch1, getDevConfig(), true)).toBe('unlocked');
    expect(isFeatureUnlocked('dummyTest', ch1, getDevConfig(), true)).toBe(true);
    expect(isFeatureUnlocked('battleArena', ch1, getDevConfig(), true)).toBe(true);
  });
});

describe('adventurerRank & progression', () => {
  it('opens Sunscar and Boss Raid after the public Chapter II objectives with zero Crypt progress', () => {
    const start = createProgression();
    const ready: Progression = {
      ...start,
      journalChapter: 2,
      adventurerRank: 6,
      adventurerRankXp: 700,
      activeParty: ['warden', 'wizard'],
      visitedLocations: ['forest'],
      journalFlags: { worldOneBriarClue: true },
      fieldStagesCleared: { forest: 5 },
      items: { ...start.items, 'gloamroot-dusk-stone': 1 },
      monsterAlbum: {
        ...start.monsterAlbum,
        kills: {
          ...start.monsterAlbum.kills,
          briarstalker: 25,
          'spore-moth': 100,
          'hollow-hound': 100,
          'root-creeper': 250,
          'wisp-owl': 200,
        },
      },
    };
    expect(isFeatureUnlocked('workers', ready)).toBe(true);
    expect(evaluateRankTasks(ready).filter((task) => task.canClaim)).toHaveLength(1);
    let progress = ready;
    for (const { def } of evaluateRankTasks(ready)) {
      const result = claimRankTask(progress, def.id);
      if (!result.ok) throw new Error(result.reason);
      progress = result.state;
    }
    expect(progress.journalChapter).toBe(3);
    expect(progress.adventurerRank).toBe(10);
    expect(progress.cryptHighestCleared).toBe(0);
    expect(progress.materials).toMatchObject({ cyanCrystal: 3, purpleCrystal: 2 });
    expect(isFeatureUnlocked('steppe', progress)).toBe(true);
    expect(isFeatureUnlocked('bossRaid', progress)).toBe(true);
    expect(evaluateDailyBounties({ ...progress, cryptHighestCleared: 10, claimedMiningRuns: ['old'] }, '2026-12-16')
      .every(({ def }) => def.goTarget !== 'crypt')).toBe(true);
  });
  beforeEach(() => {
    resetDevConfig();
  });

  it('completes the five optional lessons without duplicating story Rank XP or starter supplies', () => {
    const start = completeGuestOnboarding(createProgression(), 'warden', 'Kazen');
    expect(start.ok).toBe(true);
    if (!start.ok) return;
    let p = start.state;
    expect(p.adventurerRank).toBe(1);
    expect(p.tutorialCompleted).toBe(false);
    expect(getActiveObjective(p)?.def.id).toBe('w1-c1-01');
    expect(evaluateTutorialTasks(p)[0].def.id).toBe('r1-hunt-fields-01');

    // Task 1: Kill 5 monsters in Tutorial Field
    const killed = recordFieldKill(p, 'tutorial', 1, 5, false);
    expect(killed.ok).toBe(true);
    if (!killed.ok) return;
    p = killed.state;
    expect(p.fieldStagesCleared.tutorial).toBe(1);

    const c1 = claimRankTask(p, 'r1-hunt-fields-01');
    expect(c1.ok).toBe(true);
    if (!c1.ok) return;
    p = c1.state;
    expect(p.marks).toBe(start.state.marks);
    expect(p.items['rich-loam']).toBeGreaterThanOrEqual(2);
    // Duplicate claim rejected
    expect(claimRankTask(p, 'r1-hunt-fields-01').ok).toBe(false);

    // Task 2: Equip starter weapon
    const eq = equipItem(p, 'warden', 'weapon', 'watchmans-shortsword');
    expect(eq.ok).toBe(true);
    if (!eq.ok) return;
    p = eq.state;
    const c2 = claimRankTask(p, 'r1-equip-weapon');
    expect(c2.ok).toBe(true);
    if (!c2.ok) return;
    p = c2.state;
    expect(p.marks).toBe(start.state.marks);

    // Task 3: Learn Your First Skill (using starter Skill Point)
    const learned = upgradeSkill(p, 'warden-tempered-strike');
    expect(learned.ok).toBe(true);
    if (!learned.ok) return;
    p = learned.state;
    const c3 = claimRankTask(p, 'r1-learn-skill');
    expect(c3.ok).toBe(true);
    if (!c3.ok) return;
    p = c3.state;
    expect(p.marks).toBe(start.state.marks);

    // Task 4: Sell Loot at the Market
    const sold = sellToolShopItems(p, { 'rich-loam': 1 });
    expect(sold.ok).toBe(true);
    if (!sold.ok) return;
    p = sold.state;
    expect(p.journalFlags.soldDropInMarket).toBe(true);
    const marksAfterSale = p.marks;
    const c4 = claimRankTask(p, 'r1-sell-market');
    expect(c4.ok).toBe(true);
    if (!c4.ok) return;
    p = c4.state;
    expect(p.marks).toBe(marksAfterSale);

    // Task 5: Reach Level 2 & spend a Stat point
    p = {
      ...p,
      troopProgress: {
        ...p.troopProgress,
        warden: { ...p.troopProgress.warden, level: 2, unspentPoints: 3 },
      },
    };
    const spent = spendPoint(p, 'str', 'warden');
    expect(spent.ok).toBe(true);
    if (!spent.ok) return;
    p = spent.state;

    const c5 = claimRankTask(p, 'r1-level-and-point');
    expect(c5.ok).toBe(true);
    if (!c5.ok) return;
    p = c5.state;
    expect(p.marks).toBe(marksAfterSale);
    expect(p.journalChapter).toBe(1);
    expect(p.adventurerRankXp).toBe(0);
    expect(p.tutorialCompleted).toBe(true);
    expect(isFeatureUnlocked('fields', p)).toBe(false);
    const meeting = recordWorldOneScoutMeeting(p);
    if (!meeting.ok) throw new Error(meeting.reason);
    const opening = claimRankTask(meeting.state, 'w1-c1-01');
    if (!opening.ok) throw new Error(opening.reason);
    expect(opening.state.adventurerRankXp).toBe(210);
    expect(opening.state.items['watchmans-shortsword']).toBe(p.items['watchmans-shortsword']);
    expect(opening.state.items['rich-loam']).toBe(p.items['rich-loam']);
    expect(isFeatureUnlocked('fields', opening.state)).toBe(true);
  });

  it('balances World I Rank XP so Rank 10 lands at Chapter 2 end and Achievements cannot overshoot early', () => {
    expect(JOURNAL_CHAPTERS.map((chapter) => chapter.tasks.length)).toEqual([7, 4, 6, 6, 6, 6]);
    const start = createProgression();
    const chTotals = JOURNAL_CHAPTERS.map(({ rank }) =>
      evaluateRankTasks(start, rank).reduce((total, task) => total + task.def.reward.rankXp, 0));
    expect(chTotals).toEqual([700, 1100, 2500, 2300, 1900, 0]);
    const mainTotal = chTotals.reduce((s, n) => s + n, 0);
    expect(mainTotal).toBe(8500);
    expect(adventurerRankFromXp(700).rank).toBe(6);      // End of Ch 1 (safely below Rank 10)
    expect(adventurerRankFromXp(1800).rank).toBe(10);    // End of Ch 2 (Slot 3)
    expect(adventurerRankFromXp(4300).rank).toBe(15);    // End of Ch 3 (Slot 4)
    expect(adventurerRankFromXp(6600).rank).toBe(18);    // End of Ch 4
    expect(adventurerRankFromXp(mainTotal).rank).toBe(20); // End of Ch 5 (Slot 5)
    expect(adventurerRankFromXp(mainTotal).tier.name).toBe('Soul Reaper');

    const achTotal = JOURNAL_ACHIEVEMENTS.reduce((s, t) => s + t.reward.rankXp, 0);
    const msTotal = CRYPT_MILESTONES.reduce((s, t) => s + t.reward.rankXp, 0);
    expect(achTotal).toBe(600);
    expect(msTotal).toBe(200);
    expect(mainTotal + achTotal + msTotal).toBe(9300);

    const maxTier = ADVENTURER_RANK_TIERS[ADVENTURER_RANK_TIERS.length - 1];
    expect(adventurerRankFromXp(maxTier.cumulativeXp).rank).toBe(MAX_ADVENTURER_RANK);
    expect(adventurerRankFromXp(maxTier.cumulativeXp).tier.name).toBe('Master of the Lantern');

    let p = createProgression();
    p = { ...p, onboarded: true, journalChapter: 3, cryptHighestCleared: 10, claimedMiningRuns: ['mine-1'] };
    const flagged = recordJournalFlag(p, 'elementalAdvantageHit');
    expect(flagged.ok).toBe(true);
    if (!flagged.ok) return;
    p = flagged.state;

    // Claim elemental achievement (+35 Rank XP, +15 Marks -> stays Rank 1, modest bonus)
    const ach = claimRankTask(p, 'ach-right-element');
    expect(ach.ok).toBe(true);
    if (!ach.ok) return;
    p = ach.state;
    expect(p.marks).toBe(15);
    expect(p.adventurerRankXp).toBe(35);
    expect(p.adventurerRank).toBe(1);
    expect(claimRankTask(p, 'ach-right-element').ok).toBe(false);

    // Claim Down in the Dark (+50 Rank XP -> 85 XP, still Rank 1)
    const mineAch = claimRankTask(p, 'ach-down-in-the-dark');
    expect(mineAch.ok).toBe(true);
    if (!mineAch.ok) return;
    p = mineAch.state;
    expect(p.materials.cyanCrystal).toBe(3);
    expect(p.materials.purpleCrystal).toBe(2);
    expect(p.adventurerRankXp).toBe(85);
    expect(p.adventurerRank).toBe(1);

    // Claim Fall of the Sovereign Crypt L10 milestone (+200 Rank XP -> 285 XP -> Rank 3)
    expect(evaluateCryptMilestones(p)[0].canClaim).toBe(true);
    const ms = claimRankTask(p, 'ms-crypt-10');
    expect(ms.ok).toBe(true);
    if (!ms.ok) return;
    p = ms.state;
    expect(p.marks).toBe(115);
    expect(p.adventurerRankXp).toBe(285);
    expect(p.adventurerRank).toBe(3);

    // Title grant & activeTitle selection on Boss Raid achievement
    const brFlag = recordJournalFlag(p, 'bossRaidWon');
    if (brFlag.ok) p = brFlag.state;
    expect(evaluateAchievements(p).find((a) => a.def.id === 'ach-raid-breaker')?.canClaim).toBe(true);
    const brClaim = claimRankTask(p, 'ach-raid-breaker');
    expect(brClaim.ok).toBe(true);
    if (!brClaim.ok) return;
    p = brClaim.state;
    expect(p.earnedTitles).toContain('Raid Breaker');
    expect(p.activeTitle).toBe('Raid Breaker');
    const clearTitle = setActiveTitle(p, null);
    expect(clearTitle.ok).toBe(true);
  });

  it('supports contextual spotlight tracking and tutorial replay reset', () => {
    let p = createProgression();
    const s1 = markContextualSpotlightSeen(p, 'ch2-shop-recruit');
    expect(s1.ok).toBe(true);
    if (!s1.ok) return;
    p = s1.state;
    expect(p.seenContextualSpotlights).toContain('ch2-shop-recruit');

    const replay = resetTutorialForReplay(p, true);
    expect(replay.ok).toBe(true);
    if (!replay.ok) return;
    expect(replay.state.tutorialCompleted).toBe(false);
    expect(replay.state.seenContextualSpotlights).toEqual([]);
    expect(replay.state.journalChapter).toBe(1);
  });

  it('tracks visited locations and allows Dev Panel Rank override', () => {
    let p = createProgression();
    const v = recordVisitedLocation(p, 'town');
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    p = v.state;
    expect(p.visitedLocations).toContain('town');

    const r = setAdventurerRank(p, 5);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.adventurerRank).toBe(5);
    expect(r.state.journalChapter).toBe(5);
    expect(evaluateRankTasks(r.state, 5).length).toBe(6);
  });

  it('migrates pre-existing onboarded saves to full unlocks so returning players keep access', () => {
    const legacy = normalizeProgression({
      version: 1,
      onboarded: true,
      playerName: 'Veteran',
      marks: 100,
    });
    expect(legacy.adventurerRank).toBe(MAX_ADVENTURER_RANK);
    expect(legacy.journalChapter).toBe(JOURNAL_ALL_CHAPTERS_DONE);
    expect(legacy.tutorialCompleted).toBe(true);
    expect(isFeatureUnlocked('guildWar', legacy)).toBe(true);
    expect(isFeatureUnlocked('bossRaid', legacy)).toBe(true);

    const fresh = normalizeProgression({ version: 1, onboarded: false });
    expect(fresh.adventurerRank).toBe(1);
    expect(fresh.journalChapter).toBe(1);
    expect(fresh.adventurerRankXp).toBe(0);
    expect(fresh.tutorialCompleted).toBe(false);
  });

  it('generates a compact 24x24 Tutorial Field with super-weak starter monsters and no stages', () => {
    const map = generateTutorialField(42);
    expect(generateMap('tutorial', 42).size).toBe(TUTORIAL_FIELD_SIZE);
    expect(map.id).toBe('tutorial');
    expect(map.size).toBe(TUTORIAL_FIELD_SIZE);
    expect(map.size).toBeLessThan(36);
    expect(map.spawnCells.length).toBeGreaterThan(20);
    expect(hasFieldStages('tutorial')).toBe(false);

    const start = completeGuestOnboarding(createProgression(), 'warden', 'Kazen');
    expect(start.ok).toBe(true);
    if (!start.ok) return;
    const enc = createFieldsEncounter(start.state, map, 42, 42, 1);
    expect(enc.stage).toBeNull();
    const monsters = enc.encounter.actors.filter((a) => a.team === 'crypt');
    expect(monsters.length).toBe(getMapConfig('tutorial').maxMonsters);
    for (const m of monsters) {
      expect(m.boss).toBeNull();
      expect(['tutorial-earthlime', 'tutorial-earthliar']).toContain(m.monster);
      const base = MONSTERS[m.monster!].base;
      expect(m.stats.maxHp).toBe(base.maxHp);
      expect(m.stats.damage).toBe(base.damage);
    }
  });

  it('rotates 3 Daily Bounties per local day, tracks progress, awards Rank EXP + Gold, and resets next day', () => {
    const day1 = new Date(2026, 11, 13, 10, 0, 0).getTime();
    const day2 = new Date(2026, 11, 14, 10, 0, 0).getTime();
    const key1 = localDateKey(day1);
    const key2 = localDateKey(day2);
    expect(key1).not.toBe(key2);

    let p = { ...createProgression(), onboarded: true, journalChapter: 4, cryptHighestCleared: 5 };
    const bountiesDay1 = evaluateDailyBounties(p, key1);
    expect(bountiesDay1).toHaveLength(3);
    const first = bountiesDay1[0];
    expect(first.canClaim).toBe(false);

    // Record enough progress for the first bounty and claim it
    const prog = recordDailyBountyProgress(p, first.def.metric, first.target, day1);
    expect(prog.ok).toBe(true);
    if (!prog.ok) return;
    p = prog.state;

    const afterProg = evaluateDailyBounties(p, key1).find((b) => b.def.id === first.def.id)!;
    expect(afterProg.canClaim).toBe(true);

    const claim = claimDailyBounty(p, first.def.id, day1);
    expect(claim.ok).toBe(true);
    if (!claim.ok) return;
    p = claim.state;
    expect(p.gold).toBe(first.def.reward.gold);
    expect(p.marks).toBe(0);
    expect(p.adventurerRankXp).toBe(bountyRankXpReward(first.def, p.journalChapter));
    // Duplicate claim on same day rejected
    expect(claimDailyBounty(p, first.def.id, day1)).toEqual({ ok: false, reason: 'already-claimed' });

    // Next local day resets progress & claims
    const nextDayEval = evaluateDailyBounties(p, key2);
    expect(nextDayEval).toHaveLength(3);
    expect(nextDayEval.every((b) => b.current === 0 && !b.claimed)).toBe(true);
  });
});
