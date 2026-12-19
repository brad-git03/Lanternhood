import type { AdventurerRankDef, RankTaskDef, RankTaskReward, TaskGoTarget } from './adventurerRank';
import type { Progression } from './progression';
import beats from './worldOneDialogue.json';

export const SCOUT_INTRO = 'w1-c1-01';
export const STEPPE_BRIEFING = 'w1-c3-01';
export const LAST_DEFENSE = 'w1-c6-02';
export const CITADEL_BRIEFING = 'w1-c6-05';
export const ALDREN_VICTORY = 'w1-c6-09';
export const WORLD_ONE_FINISH = 'w1-c6-10';

export const WORLD_ONE_RECORDS = [
  ['Gate Scout’s Patrol Report', 'The missing caravans lead the Scout’s investigation to Gloamroot.'],
  ['Gloamroot’s Black Ember', 'Cold fire leaking from the sanctuary proves that a protective seal is failing.'],
  ['Shattered Sunscar Seal', 'The seal cracked from within and bears the original Lanternbearer order’s mark.'],
  ['Memory of the Forgotten', 'Mycelion’s memories reveal Aldren’s echoes and the principle of shared seals.'],
  ['Heart of Frostveil', 'Skarr’s final warning reveals the prison and the cost of containing the Hollowing.'],
  ['Flame of Remembrance', 'The regional seals share the burden and the light returns to Lanternhold.'],
] as const;

const flag = (name: keyof Progression['journalFlags']) => (p: Progression) => Boolean(p.journalFlags[name]);
const visited = (map: string) => (p: Progression) => p.visitedLocations.includes(map as Progression['visitedLocations'][number]);
const cleared = (map: string, stage: number) => (p: Progression) => (p.fieldStagesCleared[map] ?? 0) >= stage;
const claimed = (p: Progression, id: string) => p.claimedRankTasks.includes(id);

export function canEnterHollowCitadel(p: Progression): boolean {
  return p.journalChapter >= 6 && claimed(p, CITADEL_BRIEFING) && !claimed(p, WORLD_ONE_FINISH)
    && !p.journalFlags.worldOneAldrenDefeated && p.activeParty.length > 0;
}

export function worldOneComplete(p: Progression): boolean {
  return claimed(p, WORLD_ONE_FINISH);
}

export function createWorldOneChapters(legacy: readonly AdventurerRankDef[]): AdventurerRankDef[] {
  const old = new Map(legacy.flatMap((chapter) => chapter.tasks).map((task) => [task.id, task]));
  const task = (
    chapter: AdventurerRankDef['rank'], beat: number, end: number, description: string,
    goTarget: TaskGoTarget, goLabel: string, done: (p: Progression) => boolean,
    legacyIds: string[] = [], extra: Partial<RankTaskDef> = {},
  ): RankTaskDef => {
    const id = 'w1-c' + chapter + '-' + String(beat).padStart(2, '0');
    const story = beats[chapter - 1].slice(beat - 1, end);
    return {
      id, rank: chapter, kind: 'chapter', title: story[0].title,
      description, goTarget, goLabel, storyBeats: story,
      progress: (p) => ({ current: Number(done(p)), target: 1 }),
      reward: { marks: 0, rankXp: 0 },
      legacyRewards: legacyIds.map((key) => ({ id: key, reward: old.get(key)!.reward })),
      ...extra,
    };
  };

  const patrol = old.get('c1-fields-05')!;
  const scoutDone = (p: Progression) => patrol.progress(p).current >= 1 || claimed(p, patrol.id);
  const region = (
    chapter: 3 | 4 | 5, map: 'steppe' | 'mirewood' | 'frostveil', intro: (p: Progression) => boolean,
    introTarget: TaskGoTarget, introLabel: string, boss: string, credits: string[][],
  ) => [
    task(chapter, 1, 1, 'Receive the expedition briefing.', introTarget, introLabel, intro, credits[0]),
    ...[1, 2, 3, 4, 5].map((stage) => {
      const first = chapter === 4 ? [2, 4, 5, 7, 8][stage - 1] : [2, 3, 5, 7, 8][stage - 1];
      const end = chapter === 4 ? [3, 4, 6, 7, 10][stage - 1] : [2, 4, 6, 7, 10][stage - 1];
      return task(chapter, first, end, stage === 5 ? 'Defeat ' + boss + ' in Stage 05.' : 'Clear Stage 0' + stage + '.',
        (map + '-0' + stage) as TaskGoTarget, 'Go to Stage 0' + stage, cleared(map, stage), credits[stage]);
    }),
  ];

  return [
    { ...legacy[0], title: 'The Emberstead Road', chapter: 'Chapter I · The Emberstead Road',
      summary: 'Find the Gate Scout in Lanternhold and reopen the road to Emberstead.',
      unlocksText: ['Scout introduction: Emberstead, Shop, Summon and Monster Album', 'Emberstead 02: Party Slot 2', 'Chapter II: Gloamroot Forest and Workers'],
      tasks: [
        task(1, 1, 2, 'Speak to the Gate Scout in Lanternhold.', 'town', 'Visit Gate Scout',
          (p) => flag('worldOneScoutMet')(p) || claimed(p, 'c1-visit-town'),
          ['c1-visit-town', 'r1-hunt-fields-01', 'r1-equip-weapon', 'r1-level-and-point'], { questNpc: 'lantern-scout' }),
        task(1, 3, 3, 'Clear Emberstead Stage 01.', 'fields-01', 'Go to Emberstead 01', cleared('fields', 1),
          ['c1-fields-01', 'r1-learn-skill', 'r1-sell-market']),
        task(1, 4, 4, 'Clear Emberstead Stage 02.', 'fields-02', 'Go to Emberstead 02', cleared('fields', 2), ['c1-fields-02']),
        task(1, 5, 5, 'Deploy two heroes.', 'deploy-party', 'Manage party',
          (p) => p.activeParty.length >= 2 || claimed(p, 'c1-recruit-second'), ['c1-recruit-second'],
          { resolveGo: old.get('c1-recruit-second')!.resolveGo }),
        task(1, 6, 6, 'Clear Emberstead Stage 03.', 'fields-03', 'Go to Emberstead 03', cleared('fields', 3), ['c1-fields-03']),
        task(1, 7, 7, 'Clear Emberstead Stage 04.', 'fields-04', 'Go to Emberstead 04', cleared('fields', 4), ['c1-fields-04']),
        task(1, 8, 10, 'Complete The Scout’s Last Patrol in Emberstead 03–04 and report back.',
          'town', 'Visit Gate Scout', scoutDone, ['c1-fields-05'], { questNpc: 'lantern-scout' }),
      ],
    },
    { ...legacy[1], title: 'Whispers of Gloamroot', chapter: 'Chapter II · Whispers of Gloamroot',
      summary: 'Follow the missing caravans into Gloamroot Forest and investigate the failing seal.',
      unlocksText: ['Party Slot 3 at Rank 10', 'Sunscar Steppe, Steppe Town and Boss Raid'],
      tasks: [
        task(2, 1, 2, 'Enter Gloamroot Forest.', 'forest-01', 'Go to Gloamroot', visited('forest'), ['c2-crypt-1']),
        task(2, 3, 4, 'Defeat a Briarstalker in Gloamroot to recover the caravan badge.', 'forest-01', 'Track Briarstalker',
          (p) => flag('worldOneBriarClue')(p) || (p.monsterAlbum.kills.briarstalker ?? 0) > 0, ['c2-first-mine', 'c2-first-worker']),
        task(2, 5, 7, 'Clear Gloamroot Stages 01–03 to uncover the sanctuary near the Giant Gloamwood Tree.', 'forest-02', 'Follow the forest trail',
          cleared('forest', 3), ['c2-skill-upgrade', 'c2-crypt-2', 'c2-temper-gear'], {
            resolveGo: (p) => {
              const stage = Math.min(3, (p.fieldStagesCleared.forest ?? 0) + 1);
              return { target: ('forest-0' + stage) as TaskGoTarget, label: 'Go to Gloamroot 0' + stage };
            },
          }),
        task(2, 8, 10, 'Defeat Vaelthorn in Gloamroot Stage 05 and recover the Black Ember.', 'forest-05', 'Face Vaelthorn',
          cleared('forest', 5), ['c2-crypt-3', 'c2-hero-lv5', 'c2-crypt-4', 'c2-crypt-5'], {
            resolveGo: (p) => (p.fieldStagesCleared.forest ?? 0) >= 4
              ? { target: 'forest-05', label: 'Face Vaelthorn' }
              : { target: 'forest-04', label: 'Go to Gloamroot 04' },
          }),
      ],
    },
    { ...legacy[2], title: 'The Fallen Guardian', chapter: 'Chapter III · The Fallen Guardian',
      summary: 'Trace the damaged seals across Sunscar and face the guardian that turned on its people.',
      unlocksText: ['Steppe Town briefing: Enchanting, Alchemy and Home Raids', 'Party Slot 4 at Rank 15', 'Mirewood Fen'],
      tasks: region(3, 'steppe', visited('steppetown'), 'steppetown', 'Go to Steppe Town', 'Kharok', [
        ['c3-recruit-third', 'c3-visit-steppetown'], ['c3-steppe-01'], ['c3-steppe-02', 'c3-first-enchant'],
        ['c3-steppe-03', 'c3-first-alchemy'], ['c3-steppe-04', 'c3-home-raid'], ['c3-steppe-05'],
      ]),
    },
    { ...legacy[3], title: 'The Kingdom Beneath the Roots', chapter: 'Chapter IV · The Kingdom Beneath the Roots',
      summary: 'Recover the memories of Mirewood and learn who is reaching through the lanterns.',
      unlocksText: ['Frostveil Field and Frostveil Town'],
      tasks: region(4, 'mirewood', visited('mirewood'), 'mirewood-01', 'Go to Mirewood', 'Mycelion', [
        ['c4-recruit-fourth'], ['c4-mirewood-01', 'c4-crypt-6'], ['c4-mirewood-02', 'c4-boss-raid'],
        ['c4-mirewood-03', 'c4-hero-lv10'], ['c4-mirewood-04', 'c4-crypt-8'], ['c4-mirewood-05'],
      ]),
    },
    { ...legacy[4], title: 'The Silence of Frostveil', chapter: 'Chapter V · The Silence of Frostveil',
      summary: 'Read Skarr’s warning and uncover the prison beneath the ice.',
      unlocksText: ['Party Slot 5 at Rank 20', 'Guild War and Chapter VI', 'Master of the Lantern title'],
      tasks: region(5, 'frostveil', visited('frostveiltown'), 'frostveiltown', 'Go to Frostveil Town', 'Skarr', [
        ['c5-visit-frostveiltown'], ['c5-frostveil-01'], ['c5-frostveil-02', 'c5-skill-lv5'],
        ['c5-frostveil-03', 'c5-crypt-9'], ['c5-frostveil-04', 'c5-hero-lv15', 'c5-temper-3'], ['c5-frostveil-05'],
      ]),
    },
    { rank: 6, title: 'The Last Light', chapter: 'Chapter VI · The Last Light',
      summary: 'Return to Lanternhold, unite the seals, and free Aldren from the Hollowing.',
      unlocksText: ['Protector of the Last Light title'],
      tasks: [
        task(6, 1, 1, 'Speak to the Gate Scout in Lanternhold.', 'town', 'Visit Gate Scout', flag('worldOneFinalBriefing'),
          [], { questNpc: 'lantern-scout' }),
        task(6, 2, 2, 'Defeat a monster on the Emberstead outskirts to protect the evacuation.', 'fields-01',
          'Defend the road', flag('worldOneDefended')),
        task(6, 3, 4, 'Review the Keeper’s account and unite the five records in the Flame of Remembrance.',
          'town', 'Review the seals', (p) => claimed(p, LAST_DEFENSE)),
        task(6, 5, 5, 'Read the Scout’s briefing and prepare for the final expedition.',
          'deploy-party', 'Manage party', (p) => claimed(p, 'w1-c6-03') && p.activeParty.length > 0),
        task(6, 6, 9, 'Defeat Aldren and sever his link to the Hollowing in the Hollow Citadel.',
          'hollow-citadel', 'Enter Hollow Citadel', flag('worldOneAldrenDefeated'), [], {
            id: ALDREN_VICTORY, title: 'The Extinguished King',
          }),
        task(6, 10, 10, 'Return to Lanternhold to restore the light.', 'town', 'Return to Lanternhold',
          flag('worldOneReturned'), [], { reward: { marks: 0, rankXp: 0, title: 'Protector of the Last Light' } }),
      ],
    },
  ];
}

export function remainingStoryReward(task: RankTaskDef, p: Progression): RankTaskReward {
  if (!task.legacyRewards?.length) return task.reward;
  const reward: RankTaskReward = { marks: 0, rankXp: 0 };
  const extraItems: Record<string, number> = {};
  for (const credit of task.legacyRewards) {
    if (claimed(p, credit.id)) continue;
    const old = credit.reward;
    reward.marks += old.marks;
    reward.rankXp += old.rankXp;
    const guideAlreadyGrantedSupplies = credit.id === 'r1-hunt-fields-01' && claimed(p, 'guide:r1-hunt-fields-01');
    if (old.itemId && !guideAlreadyGrantedSupplies) reward.itemId = old.itemId;
    if (old.title) reward.title = old.title;
    if (old.cyanCrystals) reward.cyanCrystals = (reward.cyanCrystals ?? 0) + old.cyanCrystals;
    if (old.purpleCrystals) reward.purpleCrystals = (reward.purpleCrystals ?? 0) + old.purpleCrystals;
    for (const [id, count] of Object.entries(guideAlreadyGrantedSupplies ? {} : old.extraItems ?? {})) extraItems[id] = (extraItems[id] ?? 0) + count;
  }
  if (Object.keys(extraItems).length) reward.extraItems = extraItems;
  return reward;
}

