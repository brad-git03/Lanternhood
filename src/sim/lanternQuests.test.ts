import { describe, expect, it } from 'vitest';
import { evaluateLanternQuest, LANTERN_QUESTS } from './lanternQuests';
import { CHAPTER_ONE_NPC_QUEST_ID, getChapterDef } from './adventurerRank';
import { getDevConfig, updateDevConfig } from './devConfig';
import { rollCryptLoot } from './dungeonRewards';
import { acceptLanternQuest, claimDungeonClear, claimLanternQuest, claimLevelClear, claimRankTask, continueToChapterTwo, createProgression, normalizeProgression, recordLanternQuestHunt } from './progression';

const byId = (id: string) => LANTERN_QUESTS.find((quest) => quest.id === id)!;
const hunt = byId('easy-meadow-patrol');
const herbs = byId('easy-herb-basket');
const crates = byId('easy-bridge-crates');
const ward = byId('easy-apothecary-ward');
const crossing = byId('hard-lantern-keeper-watch');
const mail = byId('hard-blacksmith-watch-mail');
const openLanternhold = () => ({ ...createProgression(), claimedRankTasks: ['r1-level-and-point'] });
const openWorkers = () => ({ ...openLanternhold(), journalChapter: 2 });

function saved<T>(result: { ok: true; state: T } | { ok: false; reason: string }): T {
  if (!result.ok) throw new Error(result.reason);
  return result.state;
}

describe('Lanternhold NPC quests', () => {
  it('requires the correct NPC and the existing map and worker unlocks', () => {
    expect(acceptLanternQuest(createProgression(), hunt.id, hunt.npc)).toMatchObject({ reason: 'quest-unavailable' });
    expect(acceptLanternQuest(openLanternhold(), hunt.id, herbs.npc)).toMatchObject({ reason: 'wrong-quest-giver' });
    expect(acceptLanternQuest(openLanternhold(), herbs.id, herbs.npc)).toMatchObject({ reason: 'quest-unavailable' });
    expect(evaluateLanternQuest(saved(acceptLanternQuest(openWorkers(), herbs.id, herbs.npc)), herbs).status).toBe('active');
  });

  it('counts only accepted Emberstead 01–02 Earthlime kills and awards the hunt once after reload', () => {
    const fresh = openLanternhold();
    expect(recordLanternQuestHunt(fresh, 'fields', 1, { earthlime: 3 })).toBe(fresh);
    const accepted = saved(acceptLanternQuest(fresh, hunt.id, hunt.npc));
    expect(recordLanternQuestHunt(accepted, 'tutorial', 1, { earthlime: 3 })).toBe(accepted);
    expect(recordLanternQuestHunt(accepted, 'fields', 3, { earthlime: 3 })).toBe(accepted);
    expect(recordLanternQuestHunt(accepted, 'fields', 1, { earthliar: 3 })).toBe(accepted);
    const partial = recordLanternQuestHunt(accepted, 'fields', 1, { earthlime: 1 });
    expect(claimLanternQuest(partial, hunt.id, hunt.npc)).toMatchObject({ reason: 'quest-not-ready' });
    const ready = recordLanternQuestHunt(partial, 'fields', 2, { earthlime: 4 });
    expect(ready.lanternQuests[hunt.id].kills).toBe(3);
    const claimed = saved(claimLanternQuest(normalizeProgression(ready), hunt.id, hunt.npc));
    expect(claimed.marks).toBe(12);
    expect(claimed.adventurerRankXp).toBe(fresh.adventurerRankXp);
    expect(claimLanternQuest(normalizeProgression(claimed), hunt.id, hunt.npc)).toMatchObject({ reason: 'already-claimed' });
  });

  it('rechecks banked supplies and commits spending, Marks, crystal and gear exactly once', () => {
    const start = openWorkers();
    start.town.goods = { ...start.town.goods, redHerb: 4, blueHerb: 1, woodLog: 4 };
    start.town.pendingGoods = { 'farmer-1': { blueHerb: 3 } };
    let p = saved(acceptLanternQuest(start, herbs.id, herbs.npc));
    p = saved(acceptLanternQuest(p, crates.id, crates.npc));
    expect(claimLanternQuest(p, herbs.id, herbs.npc)).toMatchObject({ reason: 'quest-not-ready' });
    const gathered = { ...p, town: { ...p.town, goods: { ...p.town.goods, blueHerb: 3 } } };
    const herbsClaimed = saved(claimLanternQuest(gathered, herbs.id, herbs.npc));
    const bothClaimed = saved(claimLanternQuest(herbsClaimed, crates.id, crates.npc));
    expect(bothClaimed.town.goods).toMatchObject({ redHerb: 2, blueHerb: 1, woodLog: 1 });
    expect(bothClaimed.town.pendingGoods).toEqual(start.town.pendingGoods);
    expect(bothClaimed.materials.cyanCrystal).toBe(start.materials.cyanCrystal + 1);
    expect(bothClaimed.items['iron-cap']).toBe((start.items['iron-cap'] ?? 0) + 1);
    expect(bothClaimed.unseenEquipUpgrades).toContain('iron-cap');
    expect(bothClaimed.marks).toBe(23);
    expect(acceptLanternQuest(bothClaimed, crates.id, crates.npc)).toMatchObject({ reason: 'quest-unavailable' });
  });

  it('starts older saves with an empty quest log and ignores unknown or malformed entries', () => {
    expect(normalizeProgression({}).lanternQuests).toEqual({});
    expect(normalizeProgression({ lanternQuests: {
      unrelated: { kills: 99, claimed: true }, [hunt.id]: { kills: 99, claimed: 'true' },
    } }).lanternQuests).toEqual({ [hunt.id]: { kills: 3, claimed: false } });
  });

  it('moves an accepted herb delivery to the authored Apothecary and unlocks the ward once', () => {
    const legacy = openWorkers();
    legacy.lanternQuests[herbs.id] = { kills: 0, claimed: false };
    legacy.town.goods = { ...legacy.town.goods, redHerb: 3, blueHerb: 2, salmon: 1 };
    const migrated = normalizeProgression(legacy);
    expect(evaluateLanternQuest(migrated, ward).status).toBe('locked');
    const herbsClaimed = saved(claimLanternQuest(migrated, herbs.id, ward.npc));
    const accepted = saved(acceptLanternQuest(herbsClaimed, ward.id, ward.npc));
    const claimed = saved(claimLanternQuest(accepted, ward.id, ward.npc));
    expect(claimed.town.goods).toMatchObject({ redHerb: 0, blueHerb: 0, salmon: 0 });
    expect(claimed.items['potion-healing-vial']).toBe(1);
    expect(claimed.marks - herbsClaimed.marks).toBe(18);
  });

  it('unlocks the Keeper hunt after the delivery and counts only Crypt Skeletons in Emberstead 03–04', () => {
    const p = openWorkers();
    p.lanternQuests[crates.id] = { kills: 0, claimed: true };
    expect(evaluateLanternQuest(p, crossing).status).toBe('locked');
    p.fieldStagesCleared.fields = 2;
    const accepted = saved(acceptLanternQuest(p, crossing.id, crossing.npc));
    expect(recordLanternQuestHunt(accepted, 'fields', 2, { skeleton: 4 })).toBe(accepted);
    expect(recordLanternQuestHunt(accepted, 'fields', 3, { earthlime: 4 })).toBe(accepted);
    const partial = recordLanternQuestHunt(accepted, 'fields', 3, { skeleton: 2 });
    const ready = recordLanternQuestHunt(partial, 'fields', 4, { skeleton: 2 });
    const claimed = saved(claimLanternQuest(ready, crossing.id, crossing.npc));
    expect(claimed.marks).toBe(30);
    expect(claimed.materials.cyanCrystal).toBe(2);
  });

  it('pauses new forge quests and honors a saved Crypt run objective and its reward choices', () => {
    const p = { ...openWorkers(), journalChapter: 2, cryptHighestCleared: 2 };
    p.materials.cyanCrystal = 3;
    expect(acceptLanternQuest(p, mail.id, mail.npc)).toMatchObject({ reason: 'quest-unavailable' });
    const accepted = { ...p, lanternQuests: { [mail.id]: { kills: 0, claimed: false } } };
    expect(claimLanternQuest(accepted, mail.id, mail.npc, 'equipment')).toMatchObject({ reason: 'quest-not-ready' });
    const levelThree = saved(claimLevelClear(accepted, 'wrong-level', 3));
    expect(evaluateLanternQuest(levelThree, mail).status).toBe('locked');
    const ready = normalizeProgression(saved(claimLevelClear(levelThree, 'correct-level', 2)));
    expect(evaluateLanternQuest(ready, mail).status).toBe('ready');
    expect(claimLanternQuest(ready, mail.id, mail.npc)).toMatchObject({ reason: 'quest-reward-choice-required' });

    const gear = saved(claimLanternQuest(ready, mail.id, mail.npc, 'equipment'));
    const crystals = saved(claimLanternQuest(ready, mail.id, mail.npc, 'crystals'));
    expect(gear.items['crypt-mail']).toBe((ready.items['crypt-mail'] ?? 0) + 1);
    expect(gear.unseenEquipUpgrades).toContain('crypt-mail');
    expect(gear.materials).toMatchObject({ cyanCrystal: 1, purpleCrystal: 0 });
    expect(crystals.items['crypt-mail']).toBe(ready.items['crypt-mail']);
    expect(crystals.materials).toMatchObject({ cyanCrystal: 1, purpleCrystal: 2 });
    expect(crystals.marks - ready.marks).toBe(35);
    expect(claimLanternQuest(gear, mail.id, mail.npc, 'crystals')).toMatchObject({ reason: 'already-claimed' });
  });

  it('reopens Mail for the Watch with the public Crypt and accepts crystals from combat clears', () => {
    const original = getDevConfig();
    updateDevConfig({ cryptPublicAccess: true });
    try {
      const p = { ...openWorkers(), journalChapter: 3, cryptHighestCleared: 1 };
      const accepted = saved(acceptLanternQuest(p, mail.id, mail.npc));
      const cleared = saved(claimDungeonClear(accepted, 'one', 'Normal', 2, rollCryptLoot('Normal', 2, 'one')));
      expect(evaluateLanternQuest(cleared, mail).status).toBe('active');
      const ready = saved(claimDungeonClear(cleared, 'two', 'Normal', 2, rollCryptLoot('Normal', 2, 'two')));
      expect(evaluateLanternQuest(ready, mail).status).toBe('ready');
    } finally {
      updateDevConfig(original);
    }
  });

  it('finishes Chapter I with the Scout patrol, a second deployed hero, and a manual handoff', () => {
    const patrol = byId(CHAPTER_ONE_NPC_QUEST_ID);
    const finale = getChapterDef(1).tasks.at(-1)!;
    let p = {
      ...openLanternhold(),
      onboarded: true,
      adventurerRank: 5,
      activeParty: ['warden', 'wizard'],
      fieldStagesCleared: { fields: 3 },
      claimedRankTasks: getChapterDef(1).tasks.slice(0, -1).map(({ id }) => id),
    };
    expect(acceptLanternQuest(p, patrol.id, patrol.npc)).toMatchObject({ reason: 'quest-unavailable' });
    expect(claimRankTask({ ...p, fieldStagesCleared: { fields: 5 } }, finale.id)).toMatchObject({ reason: 'not-completed' });
    p = { ...p, fieldStagesCleared: { fields: 4 } };
    const accepted = saved(acceptLanternQuest(p, patrol.id, patrol.npc));
    const partial = recordLanternQuestHunt(accepted, 'fields', 3, { skeleton: 3 });
    expect(recordLanternQuestHunt(partial, 'fields', 5, { skeleton: 1 })).toBe(partial);
    const ready = recordLanternQuestHunt(partial, 'fields', 4, { skeleton: 1 });
    expect(claimRankTask(ready, finale.id)).toMatchObject({ reason: 'not-completed' });
    const finished = saved(claimLanternQuest(ready, patrol.id, patrol.npc));
    const checkpoint = normalizeProgression(saved(claimRankTask(finished, finale.id)));
    expect(checkpoint.journalChapter).toBe(1);
    expect(checkpoint.fieldStagesCleared.fields).toBe(4);
    expect(continueToChapterTwo({ ...checkpoint, activeParty: ['warden'] })).toMatchObject({ reason: 'not-completed' });
    const next = saved(continueToChapterTwo({ ...checkpoint, activeParty: ['warden', 'wizard'] }));
    expect(next.journalChapter).toBe(2);
    expect(next.cryptHighestCleared).toBe(0);
    expect(next.marks).toBe(checkpoint.marks);
    expect(continueToChapterTwo(next)).toMatchObject({ reason: 'wrong-rank' });
  });
});
