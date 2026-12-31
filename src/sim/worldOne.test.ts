import { describe, expect, it } from 'vitest';
import { MONSTERS } from './monsters';
import { ProgressionStore } from '../game/save';
import { evaluateRankTasks, evaluateTutorialTasks } from './adventurerRank';
import { createBossRaid, recordHollowCitadelVictory, startBossRaidFight, stepBossRaid } from './bossRaid';
import { FIELD_STAGE_DEFS, getFieldStageClearKills, maxUnlockedFieldStage, type FieldStage } from './fieldStages';
import { createFieldsEncounter, FIELDS_STEP_MS, stepFieldsEncounter } from './fieldsEncounter';
import { isFeatureUnlocked } from './featureGates';
import { isWildMap, generateMap, type WildMapId } from './overworld';
import type { MonsterKind } from './monsters';
import type { FieldsMap } from './fields';
import {
  acceptLanternQuest, addPartyCombatXp, claimLanternQuest, claimRankTask, completeGuestOnboarding,
  continueToChapterTwo, createProgression, equipItem, normalizeProgression,
  recordVisitedLocation, recordWildFieldCombat, recordWorldOneScoutMeeting, resetTutorialForReplay,
  attributeAllocationCost, getTroopProgress, MAX_BASE_ATTRIBUTE, spendAttributes, type Progression,
} from './progression';
import { activePartyLimit, buyShopTroop, isShopHeroUnlocked } from './shop';
import { canEnterHollowCitadel, WORLD_ONE_FINISH, worldOneComplete } from './worldOne';

function saved(result: { ok: true; state: Progression } | { ok: false; reason: string }): Progression {
  if (!result.ok) throw new Error(result.reason);
  return normalizeProgression(JSON.parse(JSON.stringify(result.state)));
}

function fresh(): Progression {
  return saved(completeGuestOnboarding(createProgression(), 'warden', 'World I QA'));
}

function claimReady(p: Progression): Progression {
  const chapter = p.journalChapter;
  while (p.journalChapter === chapter) {
    const step = evaluateRankTasks(p).find((task) => task.canClaim);
    if (!step) break;
    p = saved(claimRankTask(p, step.def.id));
  }
  return p;
}

const worldSeed = 42;

function finishStage(
  p: Progression,
  map: WildMapId,
  stage: FieldStage,
  monsterKills: Partial<Record<MonsterKind, number>>,
  rareDrops?: Readonly<Record<string, number>>,
): Progression {
  expect(maxUnlockedFieldStage(map, p.adventurerRank, p.fieldStagesCleared)).toBeGreaterThanOrEqual(stage);
  const visit = recordVisitedLocation(p, map);
  if (visit.ok) p = saved(visit);
  if (rareDrops) {
    const items = { ...p.items };
    for (const [id, qty] of Object.entries(rareDrops)) items[id] = (items[id] ?? 0) + qty;
    p = { ...p, items };
  }
  const def = FIELD_STAGE_DEFS[stage];
  const required = getFieldStageClearKills(map, stage);
  const sumKills = Object.values(monsterKills).reduce((s, n) => s + (n ?? 0), 0);
  const kills = def.clearRequiresBoss ? Math.max(1, sumKills) : Math.max(required, sumKills);
  p = saved(recordWildFieldCombat(p, map, stage, kills, monsterKills, def.clearRequiresBoss));
  return claimReady(p);
}

function recruit(p: Progression, id: string): Progression {
  const result = buyShopTroop(p, id);
  if (!result.ok) throw new Error(`Could not recruit ${id}: ${result.reason}`);
  return saved(result);
}

function scoutOpening(): Progression {
  let p = fresh();
  expect(isFeatureUnlocked('town', p)).toBe(true);
  expect(isFeatureUnlocked('fields', p)).toBe(false);
  p = saved(recordVisitedLocation(p, 'town'));
  p = saved(recordWorldOneScoutMeeting(p));
  p = saved(claimRankTask(p, 'w1-c1-01'));
  expect(p.adventurerRankXp).toBe(210);
  expect(p.items['watchmans-shortsword']).toBe(fresh().items['watchmans-shortsword'] + 1);
  expect(isFeatureUnlocked('fields', p)).toBe(true);
  return p;
}

describe('World I campaign save flow', () => {
  it('plays the Journal from fresh onboarding through A New Dawn with scoped field evidence and a simulated Citadel victory', () => {
    let p = scoutOpening();
    const initialMarks = fresh().marks;
    let hireSpend = 0;
    function hire(id: string) {
      const before = p.marks;
      p = recruit(p, id);
      hireSpend += before - p.marks;
    }
    const equipped = saved(equipItem(p, 'warden', 'weapon', 'watchmans-shortsword'));
    p = equipped;
    const fieldMap = generateMap('fields', worldSeed) as FieldsMap;
    p = { ...p, fieldStageKills: { ...p.fieldStageKills, 'fields:1': getFieldStageClearKills('fields', 1) - 5 } };
    for (let attempt = 0; attempt < 5 && (p.fieldStagesCleared.fields ?? 0) < 1; attempt++) {
      const deployed = createFieldsEncounter(p, fieldMap, 42, 42 + attempt, 1);
      for (let i = 0; i < 4800 && deployed.pendingKills < 5 && !deployed.defeated; i++) {
        stepFieldsEncounter(deployed, FIELDS_STEP_MS);
      }
      expect(deployed.pendingKills).toBeGreaterThan(0);
      p = saved(recordWildFieldCombat(p, 'fields', 1, deployed.pendingKills, deployed.pendingMonsterKills, false));
    }
    expect(p.fieldStagesCleared.fields).toBe(1);
    p = claimReady(p);
    expect(p.adventurerRankXp).toBe(370);
    p = finishStage(p, 'fields', 2, { earthlime: 50 });
    expect(activePartyLimit(p)).toBe(2);
    hire('priest');
    p = claimReady(p);
    p = finishStage(p, 'fields', 3, { 'field-boar': 50, 'bramble-hare': 50 });
    p = finishStage(p, 'fields', 4, { 'moss-beetle': 120 }, { 'verdant-rune-stone': 1 });
    expect(p.items['verdant-rune-stone']).toBeUndefined();
    expect(continueToChapterTwo(p).ok).toBe(false);
    p = saved(acceptLanternQuest(p, 'chapter-one-last-patrol', 'lantern-scout'));
    p = saved(recordWildFieldCombat(p, 'fields', 4, 4, { skeleton: 4 }, false));
    p = saved(claimLanternQuest(p, 'chapter-one-last-patrol', 'lantern-scout'));
    p = claimReady(p);
    expect(p.adventurerRankXp).toBe(700);
    expect(p.fieldStagesCleared.fields).toBe(4);

    p = saved(continueToChapterTwo(p));
    expect(isFeatureUnlocked('forest', p)).toBe(true);
    expect(isFeatureUnlocked('workers', p)).toBe(true);
    p = finishStage(p, 'forest', 1, { briarstalker: 100 });
    expect(p.journalFlags.worldOneBriarClue).toBe(true);
    p = finishStage(p, 'forest', 2, { 'gnarlroot-sentinel': 150 });
    p = finishStage(p, 'forest', 3, { 'spore-moth': 100, 'hollow-hound': 100 });
    p = finishStage(p, 'forest', 4, { 'root-creeper': 250 });
    p = finishStage(p, 'forest', 5, { 'wisp-owl': 200, vaelthorn: 1 }, { 'gloamroot-dusk-stone': 1 });
    expect(p.items['gloamroot-dusk-stone']).toBeUndefined();
    expect(p.adventurerRankXp).toBe(1800);
    expect(activePartyLimit(p)).toBe(3);
    expect(isFeatureUnlocked('bossRaid', p)).toBe(true);
    hire('wizard');

    p = claimReady(saved(recordVisitedLocation(p, 'steppetown')));
    expect(isFeatureUnlocked('alchemy', p)).toBe(true);
    p = finishStage(p, 'steppe', 1, { 'dune-stalker': 200 });
    p = finishStage(p, 'steppe', 2, { 'sunscale-scorpion': 300 });
    p = finishStage(p, 'steppe', 3, { 'sand-viper': 200, 'mirage-jackal': 200 });
    p = finishStage(p, 'steppe', 4, { 'cactus-golem': 450 }, { 'sunscar-ember-stone': 2 });
    p = finishStage(p, 'steppe', 5, { 'sun-scarab': 350, kharok: 1 }, { 'amber-touched-core': 1 });
    expect(p.adventurerRankXp).toBe(4300);
    expect(activePartyLimit(p)).toBe(4);
    hire('archer');

    p = finishStage(p, 'mirewood', 1, { 'sporeling-dasher': 350 });
    p = finishStage(p, 'mirewood', 2, { 'blightcap-brute': 500 });
    p = finishStage(p, 'mirewood', 3, { 'bog-toad': 300, 'leech-crawler': 300 });
    p = finishStage(p, 'mirewood', 4, { 'fen-wraith': 700 }, { 'mirewood-bog-stone': 2 });
    p = finishStage(p, 'mirewood', 5, { 'mire-snapper': 500, mycelion: 1 }, { 'amber-touched-core': 1 });
    expect(p.adventurerRankXp).toBe(6600);
    p = claimReady(saved(recordVisitedLocation(p, 'frostveiltown')));
    p = finishStage(p, 'frostveil', 1, { 'rimefang-wolf': 500 });
    p = finishStage(p, 'frostveil', 2, { 'frostback-brute': 700 });
    p = finishStage(p, 'frostveil', 3, { 'icicle-bat': 400, 'frost-fox': 400 });
    p = finishStage(p, 'frostveil', 4, { 'glacier-beetle': 1000 }, { 'frostveil-glacial-stone': 3 });
    p = finishStage(p, 'frostveil', 5, { 'frost-yeti': 600, skarr: 1 }, { 'amber-touched-core': 1 });
    expect(p.journalChapter).toBe(6);
    expect(p.adventurerRankXp).toBe(8500);
    expect(activePartyLimit(p)).toBe(5);
    expect(isShopHeroUnlocked(p, 'reaper')).toBe(true);
    expect(isShopHeroUnlocked(p, 'samurai')).toBe(false);
    expect(isFeatureUnlocked('guildWar', p)).toBe(true);
    expect(p.earnedTitles).toContain('Master of the Lantern');
    expect(p.cryptHighestCleared).toBe(0);
    hire('merchant');

    p = claimReady(saved(recordWorldOneScoutMeeting(p)));
    expect(canEnterHollowCitadel(p)).toBe(false);
    p = claimReady(saved(recordWildFieldCombat(p, 'fields', 5, 100, { 'cinder-crow': 100 }, false)));
    expect(canEnterHollowCitadel(p)).toBe(true);
    const raid = createBossRaid('hollow-regent', p, { seed: 42, storyFinale: true });
    expect(recordHollowCitadelVictory(p, raid).ok).toBe(false);
    expect(startBossRaidFight(raid)).toBe(true);
    expect(raid.encounter.actors.some((actor) => actor.id === 'citadel-forgotten-guard')).toBe(true);

    // The progression run uses recorded stage clears. A separate earned-XP loadout
    // exercises the real finale fight without minting any account Rank XP or loot.
    let prepared = addPartyCombatXp(p, p.activeParty, 2_000_000).state;
    prepared = saved(equipItem(prepared, 'warden', 'weapon', 'frostbite-gladius'));
    prepared = saved(equipItem(prepared, 'warden', 'armor', 'crypt-mail'));
    prepared = saved(equipItem(prepared, 'priest', 'weapon', 'birch-prayer-staff'));
    prepared = saved(equipItem(prepared, 'wizard', 'weapon', 'ashwood-wand'));
    for (const id of prepared.activeParty) {
      const caster = id === 'wizard' || id === 'priest';
      const offense = caster ? 'int' : 'str';
      const troop = getTroopProgress(prepared, id);
      let vit = MAX_BASE_ATTRIBUTE - troop.attributes.vit;
      let power = MAX_BASE_ATTRIBUTE - troop.attributes[offense];
      while (attributeAllocationCost(troop.attributes.vit, vit)
        + attributeAllocationCost(troop.attributes[offense], power) > troop.unspentPoints) {
        if (power >= vit) power--;
        else vit--;
      }
      prepared = saved(spendAttributes(prepared, { vit, [offense]: power }, id));
    }
    const finale = createBossRaid('hollow-regent', prepared, { seed: 42, storyFinale: true });
    startBossRaidFight(finale);
    for (let i = 0; i < 18000 && finale.phase === 'fighting'; i++) stepBossRaid(finale);
    expect(finale.phase, JSON.stringify({ phase: finale.bossPhase, clock: finale.encounter.timeMs, actors: finale.encounter.actors.map((a) => [a.id,a.hp,a.stats.maxHp,a.stats.damage]) })).toBe('victory');
    expect(finale.drops).toHaveLength(0);
    p = claimReady(saved(recordHollowCitadelVictory(p, finale)));
    expect(worldOneComplete(p)).toBe(false);
    expect(claimRankTask(p, WORLD_ONE_FINISH).ok).toBe(false);
    p = claimReady(saved(recordVisitedLocation(p, 'town')));
    expect(worldOneComplete(p)).toBe(true);
    expect(claimRankTask(p, WORLD_ONE_FINISH).ok).toBe(false);
    expect(p.adventurerRankXp).toBe(8500);
    expect(p.adventurerRank).toBe(20);
    expect(p.marks - initialMarks + hireSpend).toBe(2282);
    expect(p.materials).toMatchObject({ cyanCrystal: 3, purpleCrystal: 2 });
    expect(p.items['rich-loam']).toBe(2);
    expect(p.earnedTitles).toContain('Protector of the Last Light');
  }, 90000);

  it('uses a chapter-scaled first clear for Mycelion and restores the replay encounter after victory', () => {
    const p = saved(completeGuestOnboarding(createProgression(), 'warden', 'Mirewood QA'));
    const mirewood = generateMap('mirewood', worldSeed) as FieldsMap;
    const before = { ...p, journalChapter: 4, fieldStagesCleared: { mirewood: 4 } };
    const after = { ...before, fieldStagesCleared: { mirewood: 5 } };
    const trail = createFieldsEncounter({ ...before, fieldStagesCleared: { mirewood: 2 } }, mirewood, 42, 42, 3);
    const replayTrail = createFieldsEncounter(after, mirewood, 42, 42, 3);
    expect(trail.config.maxMonsters).toBe(12);
    expect(replayTrail.config.maxMonsters).toBeGreaterThan(12);
    expect(trail.encounter.actors.some((actor) => actor.monster === 'blightcap-brute'
      && actor.stats.maxHp === Math.round(140 * FIELD_STAGE_DEFS[3].hpScale * 0.9))).toBe(true);
    expect(replayTrail.encounter.actors.some((actor) => actor.monster === 'blightcap-brute'
      && actor.stats.maxHp > 140)).toBe(true);
    const story = createFieldsEncounter(before, mirewood, 42, 42, 5);
    const replay = createFieldsEncounter(after, mirewood, 42, 42, 5);
    const boss = (field: ReturnType<typeof createFieldsEncounter>) =>
      field.encounter.actors.find((actor) => actor.monster === 'mycelion' && actor.boss === 'field');
    expect(story.config.maxMonsters).toBe(8);
    expect(boss(story)?.stats.maxHp).toBe(25450);
    expect(replay.config.maxMonsters).toBeGreaterThan(8);
    expect(boss(replay)?.stats.maxHp).toBe(Math.round(MONSTERS.mycelion.base.maxHp * FIELD_STAGE_DEFS[5].hpScale));
  });

  it('credits legacy early claims exactly once and preserves tutorial history on replay', () => {
    let p = normalizeProgression({
      ...fresh(), adventurerRankXp: 110, marks: 88, items: { 'watchmans-shortsword': 1 },
      claimedRankTasks: ['r1-hunt-fields-01', 'c1-visit-town'],
      seenContextualSpotlights: ['market'], fieldStagesCleared: { fields: 1 },
    });
    p = claimReady(p);
    expect(p.adventurerRankXp).toBe(370);
    expect(p.items['watchmans-shortsword']).toBe(1);
    expect(p.fieldStagesCleared.fields).toBe(1);
    expect(claimRankTask(p, 'w1-c1-01').ok).toBe(false);
    p = saved(resetTutorialForReplay(p));
    expect(evaluateTutorialTasks(p)[0].claimed).toBe(true);
    expect(p.seenContextualSpotlights).toContain('market');
  });

  it('retains a partial Chapter II save and pays only the remaining story rewards', () => {
    let p = normalizeProgression({
      ...fresh(), journalChapter: 2, adventurerRankXp: 890,
      claimedRankTasks: ['c2-crypt-1', 'c2-first-mine'],
      materials: { cyanCrystal: 8, purpleCrystal: 7 }, marks: 301,
      fieldStagesCleared: { fields: 4, forest: 2 }, visitedLocations: ['forest'],
    });
    p = claimReady(p);
    expect(p.adventurerRankXp).toBe(890);
    p = claimReady(saved(recordWildFieldCombat(p, 'forest', 1, 1, { 'gnarlroot-sentinel': 1 }, false)));
    expect(p.adventurerRankXp).toBe(890);
    p = claimReady(saved(recordWildFieldCombat(p, 'forest', 1, 25, { briarstalker: 25 }, false)));
    expect(p.adventurerRankXp).toBe(980);
    expect(p.materials).toEqual({ cyanCrystal: 8, purpleCrystal: 7 });
    p = finishStage(p, 'forest', 3, { 'spore-moth': 100, 'hollow-hound': 100 });
    p = finishStage(p, 'forest', 4, { 'root-creeper': 250 });
    p = finishStage(p, 'forest', 5, { 'wisp-owl': 200, vaelthorn: 1 }, { 'gloamroot-dusk-stone': 1 });
    expect(p.journalChapter).toBe(3);
    expect(p.adventurerRankXp).toBe(1800);
    expect(p.marks).toBe(561);
    expect(p.materials).toEqual({ cyanCrystal: 8, purpleCrystal: 7 });
    expect(p.fieldStagesCleared).toMatchObject({ fields: 4, forest: 5 });
    expect(p.claimedRankTasks).toEqual(expect.arrayContaining(['c2-crypt-1', 'c2-first-mine']));
  });

  it('keeps a previously completed save at Chapter VI with its unlocks, gear, bank and titles', () => {
    const prior = { ...fresh(), journalChapter: 6, adventurerRank: 22, adventurerRankXp: 11000,
      cryptHighestCleared: 7, marks: 204, items: { 'watchmans-shortsword': 2 },
      claimedRankTasks: ['c5-frostveil-05'], fieldStagesCleared: { fields: 4, frostveil: 5 },
      earnedTitles: ['Master of the Lantern'], activeTitle: 'Master of the Lantern' };
    const p = normalizeProgression(JSON.parse(JSON.stringify(prior)));
    expect(p).toMatchObject({ journalChapter: 6, adventurerRank: 22, adventurerRankXp: 11000,
      cryptHighestCleared: 7, marks: 204, activeTitle: 'Master of the Lantern' });
    expect(p.items['watchmans-shortsword']).toBe(2);
    expect(p.fieldStagesCleared).toMatchObject(prior.fieldStagesCleared);
    expect(isFeatureUnlocked('guildWar', p)).toBe(true);
    expect(worldOneComplete(p)).toBe(false);
    expect(isWildMap('forest')).toBe(true);
  });
  it('can retry the final claim after a failed save and applies the title once', async () => {
    const store = new ProgressionStore();
    const campaign = { ...fresh(), journalChapter: 6, adventurerRank: 20, adventurerRankXp: 8500,
      claimedRankTasks: ['w1-c6-01','w1-c6-02','w1-c6-03','w1-c6-05','w1-c6-09'],
      journalFlags: { worldOneAldrenDefeated: true, worldOneReturned: true },
    };
    await store.commit(() => ({ ok: true, state: campaign }));
    store.failNextWrites = 1;
    await expect(store.commit((p) => claimRankTask(p, WORLD_ONE_FINISH))).rejects.toThrow('Simulated save failure');
    expect(worldOneComplete(store.state)).toBe(false);
    const results = await Promise.all([
      store.commit((p) => claimRankTask(p, WORLD_ONE_FINISH)),
      store.commit((p) => claimRankTask(p, WORLD_ONE_FINISH)),
    ]);
    expect(results).toMatchObject([{ ok: true }, { ok: false, reason: 'already-claimed' }]);
    expect(store.state.earnedTitles.filter((title) => title === 'Protector of the Last Light')).toHaveLength(1);
    expect(store.state.adventurerRankXp).toBe(8500);
  });

  it('tracks explicit monster & rare-item requirements and consumes rare items on claim', () => {
    let p = scoutOpening();
    p = {
      ...p,
      fieldStagesCleared: { fields: 4 },
      claimedRankTasks: [...p.claimedRankTasks, 'w1-c1-03', 'w1-c1-04', 'w1-c1-05', 'w1-c1-06'],
    };
    const before = evaluateRankTasks(p).find((t) => t.def.id === 'w1-c1-07')!;
    expect(before.requirements).toEqual([
      { label: 'Moss Beetles', current: 0, target: 120 },
      { label: 'Verdant Rune Stone (Rare)', current: 0, target: 1, consumes: true },
    ]);
    expect(before.canClaim).toBe(false);

    // Killing all 120 Moss Beetles without the rare item still blocks claim.
    p = saved(recordWildFieldCombat(p, 'fields', 4, 120, { 'moss-beetle': 120 }, false));
    const missingItem = evaluateRankTasks(p).find((t) => t.def.id === 'w1-c1-07')!;
    expect(missingItem.canClaim).toBe(false);
    expect(claimRankTask(p, 'w1-c1-07').ok).toBe(false);

    // Obtaining 2 Verdant Rune Stones allows claiming and consumes exactly 1.
    p = { ...p, items: { ...p.items, 'verdant-rune-stone': 2 } };
    const ready = evaluateRankTasks(p).find((t) => t.def.id === 'w1-c1-07')!;
    expect(ready.canClaim).toBe(true);
    p = saved(claimRankTask(p, 'w1-c1-07'));
    expect(p.items['verdant-rune-stone']).toBe(1);
  });

});

