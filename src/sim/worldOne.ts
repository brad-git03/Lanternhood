import type { AdventurerRankDef, RankTaskDef, RankTaskReward, TaskGoTarget, TaskRequirementProgress } from './adventurerRank';
import { fieldStageKey, getFieldStageClearKills, type FieldStage } from './fieldStages';
import type { MonsterKind } from './monsters';
import type { WildMapId } from './overworld';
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

function stageKillsReq(map: WildMapId, stage: FieldStage, label: string): (p: Progression) => TaskRequirementProgress {
  const target = getFieldStageClearKills(map, stage);
  const key = fieldStageKey(map, stage);
  return (p) => ({
    label,
    current: cleared(map, stage)(p) ? target : (p.fieldStageKills[key] ?? 0),
    target,
  });
}

function monsterKillsReq(kind: MonsterKind, target: number, label: string): (p: Progression) => TaskRequirementProgress {
  return (p) => ({ label, current: p.monsterAlbum.kills[kind] ?? 0, target });
}

function itemHuntReq(itemId: string, target: number, label: string): (p: Progression) => TaskRequirementProgress {
  return (p) => ({ label, current: p.items[itemId] ?? 0, target, consumes: true });
}

function bossDefeatReq(map: WildMapId, bossName: string): (p: Progression) => TaskRequirementProgress {
  return (p) => ({ label: `Defeat ${bossName}`, current: cleared(map, 5)(p) ? 1 : 0, target: 1 });
}

function reqTask(
  reqs: readonly ((p: Progression) => TaskRequirementProgress)[],
  consumeItems?: Readonly<Record<string, number>>,
): Pick<RankTaskDef, 'requirements' | 'consumeItems'> {
  return {
    requirements: (p) => reqs.map((fn) => fn(p)),
    ...(consumeItems ? { consumeItems } : {}),
  };
}

interface RegionStorySpec {
  mapName: string;
  stage3Monsters: readonly [MonsterKind, string, number, MonsterKind, string, number];
  stage4Monster: readonly [MonsterKind, string, number];
  stage4Rare: readonly [string, string, number];
  stage5Monster: readonly [MonsterKind, string, number];
  stage5Rare: readonly [string, string, number];
}

const REGION_STORY_SPECS: Readonly<Record<'steppe' | 'mirewood' | 'frostveil', RegionStorySpec>> = {
  steppe: {
    mapName: 'Sunscar Steppe',
    stage3Monsters: ['sand-viper', 'Sand Vipers', 200, 'mirage-jackal', 'Mirage Jackals', 200],
    stage4Monster: ['cactus-golem', 'Cactus Golems', 450],
    stage4Rare: ['sunscar-ember-stone', 'Sunscar Ember Stone (Rare)', 2],
    stage5Monster: ['sun-scarab', 'Sun Scarabs', 350],
    stage5Rare: ['amber-touched-core', 'Amber-Touched Core (Epic)', 1],
  },
  mirewood: {
    mapName: 'Mirewood Fen',
    stage3Monsters: ['bog-toad', 'Bog Toads', 300, 'leech-crawler', 'Leech Crawlers', 300],
    stage4Monster: ['fen-wraith', 'Fen Wraiths', 700],
    stage4Rare: ['mirewood-bog-stone', 'Mirewood Bog Stone (Rare)', 2],
    stage5Monster: ['mire-snapper', 'Mire Snappers', 500],
    stage5Rare: ['amber-touched-core', 'Amber-Touched Core (Epic)', 1],
  },
  frostveil: {
    mapName: 'Frostveil Field',
    stage3Monsters: ['icicle-bat', 'Icicle Bats', 400, 'frost-fox', 'Frost Foxes', 400],
    stage4Monster: ['glacier-beetle', 'Glacier Beetles', 1000],
    stage4Rare: ['frostveil-glacial-stone', 'Frostveil Glacial Stone (Rare)', 3],
    stage5Monster: ['frost-yeti', 'Frost Yetis', 600],
    stage5Rare: ['amber-touched-core', 'Amber-Touched Core (Epic)', 1],
  },
};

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
  ) => {
    const spec = REGION_STORY_SPECS[map];
    const [m3a, m3aLabel, m3aCount, m3b, m3bLabel, m3bCount] = spec.stage3Monsters;
    const [m4, m4Label, m4Count] = spec.stage4Monster;
    const [r4Id, r4Label, r4Count] = spec.stage4Rare;
    const [m5, m5Label, m5Count] = spec.stage5Monster;
    const [r5Id, r5Label, r5Count] = spec.stage5Rare;
    return [
      task(chapter, 1, 1, 'Receive the expedition briefing.', introTarget, introLabel, intro, credits[0]),
      ...[1, 2, 3, 4, 5].map((stage) => {
        const first = chapter === 4 ? [2, 4, 5, 7, 8][stage - 1] : [2, 3, 5, 7, 8][stage - 1];
        const end = chapter === 4 ? [3, 4, 6, 7, 10][stage - 1] : [2, 4, 6, 7, 10][stage - 1];
        const target = (map + '-0' + stage) as TaskGoTarget;
        const goLabel = 'Go to Stage 0' + stage;
        if (stage === 1 || stage === 2) {
          const kills = getFieldStageClearKills(map, stage);
          return task(
            chapter, first, end,
            `Defeat ${kills.toLocaleString()} monsters in ${spec.mapName} 0${stage}.`,
            target, goLabel, cleared(map, stage), credits[stage],
            reqTask([stageKillsReq(map, stage, `${spec.mapName} 0${stage} Monsters`)]),
          );
        }
        if (stage === 3) {
          return task(
            chapter, first, end,
            `Hunt ${m3aCount.toLocaleString()} ${m3aLabel} and ${m3bCount.toLocaleString()} ${m3bLabel} in ${spec.mapName} 03.`,
            target, goLabel, cleared(map, 3), credits[stage],
            reqTask([
              monsterKillsReq(m3a, m3aCount, m3aLabel),
              monsterKillsReq(m3b, m3bCount, m3bLabel),
            ]),
          );
        }
        if (stage === 4) {
          return task(
            chapter, first, end,
            `Defeat ${m4Count.toLocaleString()} ${m4Label} and hunt ${r4Count} ${r4Label} in ${spec.mapName} 04.`,
            target, goLabel, cleared(map, 4), credits[stage],
            reqTask([
              monsterKillsReq(m4, m4Count, m4Label),
              itemHuntReq(r4Id, r4Count, r4Label),
            ], { [r4Id]: r4Count }),
          );
        }
        return task(
          chapter, first, end,
          `Defeat ${m5Count.toLocaleString()} ${m5Label}, ${boss}, and recover ${r5Count} ${r5Label} in ${spec.mapName} 05.`,
          target, goLabel, cleared(map, 5), credits[stage],
          reqTask([
            monsterKillsReq(m5, m5Count, m5Label),
            bossDefeatReq(map, boss),
            itemHuntReq(r5Id, r5Count, r5Label),
          ], { [r5Id]: r5Count }),
        );
      }),
    ];
  };

  return [
    { ...legacy[0], title: 'The Emberstead Road', chapter: 'Chapter I · The Emberstead Road',
      summary: 'Find the Gate Scout in Lanternhold and reopen the road to Emberstead.',
      unlocksText: ['Scout introduction: Emberstead, Shop, Summon and Monster Album', 'Emberstead 02: Party Slot 2', 'Chapter II: Gloamroot Forest and Workers'],
      tasks: [
        task(1, 1, 2, 'Speak to the Gate Scout in Lanternhold.', 'town', 'Visit Gate Scout',
          (p) => flag('worldOneScoutMet')(p) || claimed(p, 'c1-visit-town'),
          ['c1-visit-town', 'r1-hunt-fields-01', 'r1-equip-weapon', 'r1-level-and-point'], { questNpc: 'lantern-scout' }),
        task(1, 3, 3, 'Defeat 30 monsters in Emberstead Stage 01.', 'fields-01', 'Go to Emberstead 01', cleared('fields', 1),
          ['c1-fields-01', 'r1-learn-skill', 'r1-sell-market'],
          reqTask([stageKillsReq('fields', 1, 'Emberstead 01 Monsters')])),
        task(1, 4, 4, 'Defeat 50 monsters in Emberstead Stage 02.', 'fields-02', 'Go to Emberstead 02', cleared('fields', 2), ['c1-fields-02'],
          reqTask([stageKillsReq('fields', 2, 'Emberstead 02 Monsters')])),
        task(1, 5, 5, 'Deploy two heroes.', 'deploy-party', 'Manage party',
          (p) => p.activeParty.length >= 2 || claimed(p, 'c1-recruit-second'), ['c1-recruit-second'],
          { resolveGo: old.get('c1-recruit-second')!.resolveGo }),
        task(1, 6, 6, 'Hunt 50 Field Boars and 50 Bramble Hares in Emberstead Stage 03.', 'fields-03', 'Go to Emberstead 03', cleared('fields', 3), ['c1-fields-03'],
          reqTask([
            monsterKillsReq('field-boar', 50, 'Field Boars'),
            monsterKillsReq('bramble-hare', 50, 'Bramble Hares'),
          ])),
        task(1, 7, 7, 'Defeat 120 Moss Beetles and hunt 1 Verdant Rune Stone in Emberstead Stage 04.', 'fields-04', 'Go to Emberstead 04', cleared('fields', 4), ['c1-fields-04'],
          reqTask([
            monsterKillsReq('moss-beetle', 120, 'Moss Beetles'),
            itemHuntReq('verdant-rune-stone', 1, 'Verdant Rune Stone (Rare)'),
          ], { 'verdant-rune-stone': 1 })),
        task(1, 8, 10, 'Complete The Scout’s Last Patrol in Emberstead 03–04 and report back.',
          'town', 'Visit Gate Scout', scoutDone, ['c1-fields-05'], { questNpc: 'lantern-scout' }),
      ],
    },
    { ...legacy[1], title: 'Whispers of Gloamroot', chapter: 'Chapter II · Whispers of Gloamroot',
      summary: 'Follow the missing caravans into Gloamroot Forest and investigate the failing seal.',
      unlocksText: ['Party Slot 3 at Rank 10', 'Sunscar Steppe, Steppe Town and Boss Raid'],
      tasks: [
        task(2, 1, 2, 'Enter Gloamroot Forest.', 'forest-01', 'Go to Gloamroot', visited('forest'), ['c2-crypt-1']),
        task(2, 3, 4, 'Defeat 100 monsters in Gloamroot 01, including 25 Briarstalkers, to recover the caravan badge.', 'forest-01', 'Track Briarstalker',
          (p) => flag('worldOneBriarClue')(p) || (p.monsterAlbum.kills.briarstalker ?? 0) > 0, ['c2-first-mine', 'c2-first-worker'],
          reqTask([
            stageKillsReq('forest', 1, 'Gloamroot 01 Monsters'),
            monsterKillsReq('briarstalker', 25, 'Briarstalkers'),
          ])),
        task(2, 5, 7, 'Clear Gloamroot 02 (150 monsters) and hunt 100 Spore Moths & 100 Hollow Hounds in Gloamroot 03.', 'forest-02', 'Follow the forest trail',
          cleared('forest', 3), ['c2-skill-upgrade', 'c2-crypt-2', 'c2-temper-gear'], {
            ...reqTask([
              stageKillsReq('forest', 2, 'Gloamroot 02 Monsters'),
              monsterKillsReq('spore-moth', 100, 'Spore Moths'),
              monsterKillsReq('hollow-hound', 100, 'Hollow Hounds'),
            ]),
            resolveGo: (p) => {
              const stage = (p.fieldStagesCleared.forest ?? 0) < 2 ? 2 : 3;
              return { target: ('forest-0' + stage) as TaskGoTarget, label: 'Go to Gloamroot 0' + stage };
            },
          }),
        task(2, 8, 10, 'Defeat 250 Root Creepers (04), 200 Wisp Owls & Vaelthorn (05), and recover 1 Gloamroot Dusk Stone.', 'forest-05', 'Face Vaelthorn',
          cleared('forest', 5), ['c2-crypt-3', 'c2-hero-lv5', 'c2-crypt-4', 'c2-crypt-5'], {
            ...reqTask([
              monsterKillsReq('root-creeper', 250, 'Root Creepers'),
              monsterKillsReq('wisp-owl', 200, 'Wisp Owls'),
              bossDefeatReq('forest', 'Vaelthorn'),
              itemHuntReq('gloamroot-dusk-stone', 1, 'Gloamroot Dusk Stone (Rare)'),
            ], { 'gloamroot-dusk-stone': 1 }),
            resolveGo: (p) => (p.fieldStagesCleared.forest ?? 0) >= 4 && (p.monsterAlbum.kills['root-creeper'] ?? 0) >= 250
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
        task(6, 2, 2, 'Defeat 100 Cinder Crows in Emberstead Stage 05 to protect the evacuation.', 'fields-05',
          'Defend Emberstead 05', flag('worldOneDefended'), [],
          reqTask([monsterKillsReq('cinder-crow', 100, 'Cinder Crows')])),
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

