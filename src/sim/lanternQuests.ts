import { applyMarksRate } from './devConfig';
import { CHAPTER_ONE_NPC_QUEST_ID } from './adventurerRank';
import { isFeatureUnlocked } from './featureGates';
import { maxUnlockedFieldStage, type FieldStage } from './fieldStages';
import type { MonsterKind } from './monsters';
import type { WildMapId } from './overworld';
import type { Progression } from './progression';
import type { WorkMaterial } from './workers';

export const LANTERN_QUEST_NPCS = {
  'lantern-scout': { name: 'Lanternhold Gate Scout', landmark: 'Inside the north gate' },
  'lanternhold-apothecary': { name: 'Herb Field Apothecary', landmark: 'Beside the Herb Field entrance' },
  'lanternhold-lantern-keeper': { name: 'Bridge Lantern Keeper', landmark: 'Beside the south bridge landing' },
  'lanternhold-blacksmith': { name: 'Lanternhold Blacksmith', landmark: 'Outside the forge' },
} as const;

export type LanternQuestNpc = keyof typeof LANTERN_QUEST_NPCS;

type QuestObjective =
  | { kind: 'hunt'; map: WildMapId; stages: readonly FieldStage[]; monster: MonsterKind; target: number; label: string }
  | { kind: 'delivery'; cryptLevel?: number; goods: readonly { id: WorkMaterial; target: number; label: string }[] };

export type LanternQuestRewardChoice = 'equipment' | 'crystals';

interface LanternQuest {
  id: string;
  title: string;
  npc: LanternQuestNpc;
  description: string;
  category?: 'Hard';
  requiresQuest?: string;
  requiresFieldClear?: FieldStage;
  objective: QuestObjective;
  reward: { marks: number; cyan?: number; equipment?: string; item?: string; choice?: { equipment: string; purple: number } };
}

export const LANTERN_QUESTS: readonly LanternQuest[] = [
  {
    id: 'easy-meadow-patrol', title: 'Trouble at the Trailhead', npc: 'lantern-scout',
    description: 'Clear the trail so Lanternhold’s travelers can reach the fields safely.',
    objective: { kind: 'hunt', map: 'fields', stages: [1, 2], monster: 'earthlime', target: 3,
      label: 'Earthlimes · Emberstead Fields 01–02' },
    reward: { marks: 12 },
  },
  {
    id: CHAPTER_ONE_NPC_QUEST_ID, title: 'The Scout’s Last Patrol', npc: 'lantern-scout',
    description: 'Defeat four Crypt Skeletons on the Emberstead roads, then report back to the Gate Scout.',
    requiresFieldClear: 4,
    objective: { kind: 'hunt', map: 'fields', stages: [3, 4], monster: 'skeleton', target: 4,
      label: 'Crypt Skeletons · Emberstead Fields 03–04' },
    reward: { marks: 12 },
  },
  {
    id: 'easy-herb-basket', title: 'The Kitchen’s Herb Basket', npc: 'lanternhold-apothecary',
    description: 'Bring the kitchen a basket from the Herb Field or your banked supplies.',
    objective: { kind: 'delivery', goods: [
      { id: 'redHerb', target: 2, label: 'Red Herbs' },
      { id: 'blueHerb', target: 2, label: 'Blue Herbs' },
    ] },
    reward: { marks: 15, cyan: 1 },
  },
  {
    id: 'easy-bridge-crates', title: 'Crates for the Bridge', npc: 'lanternhold-lantern-keeper',
    description: 'Gather lumber from the Oak Grove or your banked supplies for the bridge crew.',
    objective: { kind: 'delivery', goods: [{ id: 'woodLog', target: 3, label: 'Wood Logs' }] },
    reward: { marks: 8, equipment: 'iron-cap' },
  },
  {
    id: 'easy-apothecary-ward', title: 'A Ward for the Road', npc: 'lanternhold-apothecary',
    requiresQuest: 'easy-herb-basket',
    description: 'Bring a Red Herb from the Herb Field and a Salmon from the River Bank so the Apothecary can brew a ward for travelers.',
    objective: { kind: 'delivery', goods: [
      { id: 'redHerb', target: 1, label: 'Red Herb' },
      { id: 'salmon', target: 1, label: 'Salmon' },
    ] },
    reward: { marks: 18, item: 'potion-healing-vial' },
  },
  {
    id: 'hard-lantern-keeper-watch', title: 'Keep the Crossing Lit', npc: 'lanternhold-lantern-keeper',
    category: 'Hard', requiresQuest: 'easy-bridge-crates',
    description: 'Clear the road of Crypt Skeletons for travelers crossing at dusk.',
    objective: { kind: 'hunt', map: 'fields', stages: [3, 4], monster: 'skeleton', target: 4,
      label: 'Crypt Skeletons · Emberstead Fields 03–04' },
    reward: { marks: 30, cyan: 2 },
  },
  {
    id: 'hard-blacksmith-watch-mail', title: 'Mail for the Watch', npc: 'lanternhold-blacksmith',
    category: 'Hard',
    description: 'Clear Normal Crypt floor 1-2 after accepting, then bring two Cyan Crystals from Crypt clears or banked stock.',
    objective: { kind: 'delivery', cryptLevel: 2, goods: [{ id: 'cyanCrystal', target: 2, label: 'Cyan Crystals' }] },
    reward: { marks: 35, choice: { equipment: 'crypt-mail', purple: 2 } },
  },
];

export interface LanternQuestEntry {
  kills: number;
  claimed: boolean;
  cryptCleared?: true;
}

export type LanternQuestLog = Record<string, LanternQuestEntry>;

export function normalizeLanternQuests(raw: unknown): LanternQuestLog {
  const log: LanternQuestLog = {};
  if (!raw || typeof raw !== 'object') return log;
  for (const quest of LANTERN_QUESTS) {
    const entry = (raw as Record<string, Partial<LanternQuestEntry> | undefined>)[quest.id];
    if (!entry || typeof entry !== 'object') continue;
    const max = quest.objective.kind === 'hunt' ? quest.objective.target : 0;
    const kills = typeof entry.kills === 'number' && Number.isSafeInteger(entry.kills) ? entry.kills : 0;
    log[quest.id] = { kills: Math.min(max, Math.max(0, kills)), claimed: entry.claimed === true };
    if (quest.objective.kind === 'delivery' && quest.objective.cryptLevel && entry.cryptCleared === true) {
      log[quest.id].cryptCleared = true;
    }
  }
  return log;
}

export function evaluateLanternQuest(p: Progression, quest: LanternQuest) {
  const { objective } = quest;
  const entry = p.lanternQuests[quest.id];
  let lockReason = '';
  if (!isFeatureUnlocked('town', p)) lockReason = 'Unlock Lanternhold in Chapter I.';
  else if (quest.requiresFieldClear && (p.fieldStagesCleared.fields ?? 0) < quest.requiresFieldClear) {
    lockReason = `Clear Emberstead Fields Stage 0${quest.requiresFieldClear} first.`;
  }
  else if (quest.requiresQuest && !p.lanternQuests[quest.requiresQuest]?.claimed) {
    const required = LANTERN_QUESTS.find(({ id }) => id === quest.requiresQuest);
    lockReason = `Claim ${required?.title ?? 'the previous quest'} first.`;
  } else if (objective.kind === 'hunt') {
    if (!isFeatureUnlocked(objective.map, p)) lockReason = 'Unlock Emberstead Fields in Chapter I.';
    else if (maxUnlockedFieldStage(objective.map, p.adventurerRank, p.fieldStagesCleared) < objective.stages[0]) {
      lockReason = `Unlock Emberstead Fields Stage 0${objective.stages[0]}.`;
    }
  } else if (objective.cryptLevel) {
    if (!entry?.cryptCleared && !isFeatureUnlocked('crypt', p)) lockReason = 'This quest opens with The Crypt in Chapter III.';
  } else if (!isFeatureUnlocked('workers', p)) lockReason = 'Unlock Workers in Chapter II.';

  const counts = objective.kind === 'hunt' ? [{ label: objective.label, target: objective.target, current: entry?.kills ?? 0 }]
    : objective.goods.map(({ id, label, target }) => ({ label, target, current: lanternQuestMaterial(p, id) }));
  if (objective.kind === 'delivery' && objective.cryptLevel) {
    counts.unshift({ label: `Normal Crypt floor 1-${objective.cryptLevel} clear`, target: 1, current: entry?.cryptCleared ? 1 : 0 });
  }
  const status = entry?.claimed ? 'claimed'
    : objective.kind === 'delivery' && objective.cryptLevel && lockReason && !entry?.cryptCleared ? 'locked'
    : entry ? (counts.every(({ current, target }) => current >= target) ? 'ready' : 'active')
    : lockReason ? 'locked' : 'available';
  return { quest, counts, status, lockReason, marks: applyMarksRate(quest.reward.marks) } as const;
}

export function lanternQuestMaterial(p: Progression, id: WorkMaterial): number {
  return id === 'cyanCrystal' || id === 'purpleCrystal' ? p.materials[id] : p.town.goods[id];
}
