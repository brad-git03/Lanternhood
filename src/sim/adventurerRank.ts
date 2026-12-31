// Adventurer's Journal (Main Chapters I–V · 52 steps, Crypt Milestone, Optional Achievements),
// Daily Bounty Board, and Adventurer Rank EXP ladder (Ranks 1–30).
// See CHAPTER_PROGRESSION.md for the living chapter/feature/XP specification.
// Pure simulation module (no Phaser).

import { applyMarksRate, getDevConfig, type DevConfig } from './devConfig';
import type { Progression, StarterHeroId } from './progression';
import type { LanternQuestNpc } from './lanternQuests';
import { createWorldOneChapters, remainingStoryReward, worldOneComplete } from './worldOne';

export const MIN_ADVENTURER_RANK = 1;
export const MAX_ADVENTURER_RANK = 30;
export type AdventurerRank = number;

export const MIN_JOURNAL_CHAPTER = 1;
export const MAX_JOURNAL_CHAPTER = 5;
export const CHAPTER_ONE_NPC_QUEST_ID = 'chapter-one-last-patrol';
/** 1..5 = active chapter in progress; 6 = all 5 main chapters completed. */
export const JOURNAL_ALL_CHAPTERS_DONE = 6;
export type JournalChapterNum = 1 | 2 | 3 | 4 | 5 | 6;

/** Active party slot unlock ranks (1-indexed slots: Slot 1 = R1, Slot 2 = R5, Slot 3 = R10, Slot 4 = R15, Slot 5 = R20). */
export const PARTY_SLOT_UNLOCK_RANKS: readonly number[] = [1, 5, 10, 15, 20];
/** Rank 25 unlocks the final Mythic hero tier (Samurai) and the Lantern Paragon prestige milestone. */
export const PRESTIGE_ADVENTURER_RANK = 25;

/** Return how many active party slots (1..5) are unlocked at a given Adventurer Rank. */
export function partySlotsForRank(rank: number): number {
  const r = clampAdventurerRank(rank);
  let slots = 1;
  for (let i = 1; i < PARTY_SLOT_UNLOCK_RANKS.length; i++) {
    if (r >= PARTY_SLOT_UNLOCK_RANKS[i]) slots = i + 1;
  }
  return slots;
}

/** Return the Adventurer Rank required to unlock the given 1-indexed party slot (1..5), or null if beyond cap. */
export function rankRequiredForSlot(slotNumber: number): number | null {
  if (slotNumber < 1 || slotNumber > PARTY_SLOT_UNLOCK_RANKS.length) return null;
  return PARTY_SLOT_UNLOCK_RANKS[slotNumber - 1];
}

export interface AdventurerRankTier {
  rank: AdventurerRank;
  name: string;
  /** Cumulative Adventurer Rank EXP required to reach this rank. */
  cumulativeXp: number;
  /** EXP needed from this rank to the next rank (0 at max rank). */
  xpToNext: number;
  /** Optional headline milestone unlocked upon reaching this rank. */
  milestoneLabel?: string;
}

/**
 * 30-Rank Adventurer Rank EXP Ladder.
 * - Ch 1 (Emberstead & Lanternhold): 700 XP → Rank 5 mid-chapter (Slot 2), finishes Rank 6.
 * - Ch 2 (Lanternhold Preparations): 1,100 XP → cumulative 1,800 XP (Rank 10, Slot 3).
 * - Ch 3 (Sunscar Steppe & Steppe Town): 2,500 XP → cumulative 4,300 XP (Rank 15, Slot 4).
 * - Ch 4 (Mirewood Fen): 2,300 XP → cumulative 6,600 XP (Rank 18).
 * - Ch 5 (Frostveil Field & Town): 1,900 XP → cumulative 8,500 XP (Rank 20, Slot 5).
 * - Crypt Lv 10 Milestone (200 XP) + Optional Achievements (600 XP) + chapter-scaled Daily Bounties
 *   drive the endgame climb through Ranks 21–30 (8,500 → 26,000 XP).
 */
export const ADVENTURER_RANK_TIERS: readonly AdventurerRankTier[] = [
  { rank: 1, name: 'Lantern Initiate', cumulativeXp: 0, xpToNext: 100, milestoneLabel: 'Party Slot 1 · Starter Hero' },
  { rank: 2, name: 'Ember Scout', cumulativeXp: 100, xpToNext: 120 },
  { rank: 3, name: 'Hearth Seeker', cumulativeXp: 220, xpToNext: 130, milestoneLabel: 'Shop: Starters & Common Heroes' },
  { rank: 4, name: 'Pathwalker', cumulativeXp: 350, xpToNext: 150 },
  { rank: 5, name: 'Lantern Recruit', cumulativeXp: 500, xpToNext: 200, milestoneLabel: 'Party Slot 2 · Uncommon Heroes' },
  { rank: 6, name: 'Crypt Delver', cumulativeXp: 700, xpToNext: 230 },
  { rank: 7, name: 'Tomb Raider', cumulativeXp: 930, xpToNext: 270 },
  { rank: 8, name: 'Ash Runner', cumulativeXp: 1200, xpToNext: 290 },
  { rank: 9, name: 'Frontier Scout', cumulativeXp: 1490, xpToNext: 310 },
  { rank: 10, name: 'Frontier Warden', cumulativeXp: 1800, xpToNext: 400, milestoneLabel: 'Party Slot 3 · Rare Tier I Heroes' },
  { rank: 11, name: 'Steppe Strider', cumulativeXp: 2200, xpToNext: 450 },
  { rank: 12, name: 'Sunscar Tracker', cumulativeXp: 2650, xpToNext: 500 },
  { rank: 13, name: 'Mire Stalker', cumulativeXp: 3150, xpToNext: 550 },
  { rank: 14, name: 'Bog Walker', cumulativeXp: 3700, xpToNext: 600 },
  { rank: 15, name: 'Vanguard Captain', cumulativeXp: 4300, xpToNext: 700, milestoneLabel: 'Party Slot 4 · Rare Tier II Specialists' },
  { rank: 16, name: 'Shadowbane Adept', cumulativeXp: 5000, xpToNext: 750 },
  { rank: 17, name: 'Shadowbane Knight', cumulativeXp: 5750, xpToNext: 850 },
  { rank: 18, name: 'Frostveil Ranger', cumulativeXp: 6600, xpToNext: 900 },
  { rank: 19, name: 'Frostveil Champion', cumulativeXp: 7500, xpToNext: 1000 },
  { rank: 20, name: 'Soul Reaper', cumulativeXp: 8500, xpToNext: 1200, milestoneLabel: 'Party Slot 5 · Mythic I (Reaper)' },
  { rank: 21, name: 'Lantern Commander', cumulativeXp: 9700, xpToNext: 1300 },
  { rank: 22, name: 'Citadel Marshal', cumulativeXp: 11000, xpToNext: 1400 },
  { rank: 23, name: 'High Sentinel', cumulativeXp: 12400, xpToNext: 1500 },
  { rank: 24, name: 'Oathkeeper', cumulativeXp: 13900, xpToNext: 1600 },
  { rank: 25, name: 'Lantern Paragon', cumulativeXp: 15500, xpToNext: 1800, milestoneLabel: 'Prestige Tier · Mythic II (Samurai)' },
  { rank: 26, name: 'Abyssal Warden', cumulativeXp: 17300, xpToNext: 1900 },
  { rank: 27, name: 'Eternal Torchbearer', cumulativeXp: 19200, xpToNext: 2000 },
  { rank: 28, name: 'Dawn Sovereign', cumulativeXp: 21200, xpToNext: 2200 },
  { rank: 29, name: 'Grand Luminary', cumulativeXp: 23400, xpToNext: 2600 },
  { rank: 30, name: 'Master of the Lantern', cumulativeXp: 26000, xpToNext: 0, milestoneLabel: 'Max Adventurer Rank' },
];

export interface RankXpStatus {
  rank: AdventurerRank;
  tier: AdventurerRankTier;
  totalXp: number;
  xpIntoRank: number;
  xpForNextRank: number;
  isMax: boolean;
}

export function clampAdventurerRank(rank: number): AdventurerRank {
  const n = Math.floor(Number.isFinite(rank) ? rank : 1);
  if (n <= MIN_ADVENTURER_RANK) return 1;
  if (n >= MAX_ADVENTURER_RANK) return MAX_ADVENTURER_RANK;
  return n as AdventurerRank;
}

export function clampJournalChapter(chapter: number): number {
  const n = Math.floor(Number.isFinite(chapter) ? chapter : 1);
  if (n <= MIN_JOURNAL_CHAPTER) return 1;
  if (n >= JOURNAL_ALL_CHAPTERS_DONE) return JOURNAL_ALL_CHAPTERS_DONE;
  return n;
}

export function getRankTier(rank: number): AdventurerRankTier {
  return ADVENTURER_RANK_TIERS[clampAdventurerRank(rank) - 1];
}

export function minXpForRank(rank: number): number {
  return getRankTier(rank).cumulativeXp;
}

export function adventurerRankFromXp(totalXp: number, floorRank = 1): RankXpStatus {
  const safeXp = Math.max(0, Math.floor(Number.isFinite(totalXp) ? totalXp : 0));
  let derived: AdventurerRank = 1;
  for (const tier of ADVENTURER_RANK_TIERS) {
    if (safeXp >= tier.cumulativeXp) derived = tier.rank;
  }
  const rank = clampAdventurerRank(Math.max(derived, floorRank));
  const tier = getRankTier(rank);
  const isMax = rank >= MAX_ADVENTURER_RANK;
  const effectiveXp = Math.max(safeXp, tier.cumulativeXp);
  const xpIntoRank = isMax ? 0 : Math.min(tier.xpToNext, effectiveXp - tier.cumulativeXp);
  return {
    rank,
    tier,
    totalXp: effectiveXp,
    xpIntoRank,
    xpForNextRank: tier.xpToNext,
    isMax,
  };
}

export type TaskGoTarget =
  | 'tutorial'
  | 'market'
  | 'deploy-party'
  | 'fields-01'
  | 'fields-02'
  | 'fields-03'
  | 'fields-04'
  | 'fields-05'
  | 'forest-01'
  | 'forest-02'
  | 'forest-03'
  | 'forest-04'
  | 'forest-05'
  | 'hollow-citadel'
  | 'steppe-01'
  | 'steppe-02'
  | 'steppe-03'
  | 'steppe-04'
  | 'steppe-05'
  | 'mirewood-01'
  | 'mirewood-02'
  | 'mirewood-03'
  | 'mirewood-04'
  | 'mirewood-05'
  | 'frostveil-01'
  | 'frostveil-02'
  | 'frostveil-03'
  | 'frostveil-04'
  | 'frostveil-05'
  | 'town'
  | 'steppetown'
  | 'frostveiltown'
  | 'crypt'
  | 'bag'
  | 'troops'
  | 'shop'
  | 'summon'
  | 'workers'
  | 'enchanting'
  | 'raids'
  | 'boss-raid'
  | 'guild-war';

export type JournalTaskKind = 'chapter' | 'milestone' | 'achievement' | 'tutorial';

export interface RankTaskReward {
  marks: number;
  /** Adventurer Rank EXP granted upon claiming this quest/achievement. */
  rankXp: number;
  /** Optional guaranteed starter weapon (resolved per starter hero class if `'starter-weapon'`). */
  itemId?: string | 'starter-weapon';
  /** Optional extra guaranteed items (e.g. starter monster drops for the Market tutorial). */
  extraItems?: Readonly<Record<string, number>>;
  /** Optional crystal rewards (e.g. early skill upgrade crystals). */
  cyanCrystals?: number;
  purpleCrystals?: number;
  /** Optional lightweight title badge earned on claim. */
  title?: string;
}

export interface TaskRequirementProgress {
  label: string;
  current: number;
  target: number;
  /** True when claiming the quest consumes this item from the player's bag. */
  consumes?: boolean;
}

export interface RankTaskDef {
  /** Optional shortcut to a quest giver in Lanternhold. */
  questNpc?: LanternQuestNpc;
  id: string;
  kind: JournalTaskKind;
  /** Chapter number (1..5) for main chapter tasks; 0 for milestones and optional achievements. */
  rank: number;
  /** Display step code for main chapter tasks (e.g. '1-1'..'5-10'). */
  stepCode?: string;
  title: string;
  description: string;
  goTarget: TaskGoTarget;
  goLabel: string;
  /** Optional dynamic CTA override based on current Progression (e.g. Deploy Hero when Reserve already has heroes). */
  resolveGo?: (p: Progression) => { target: TaskGoTarget; label: string };
  reward: RankTaskReward;
  storyBeats?: readonly { id: string; title: string; text: string }[];
  legacyRewards?: readonly { id: string; reward: RankTaskReward }[];
  /** Optional unlock note shown alongside the reward. */
  unlockNote?: string;
  /** Optional items consumed from `p.items` when claiming this task. */
  consumeItems?: Readonly<Record<string, number>>;
  /** Optional explicit sub-requirements displayed as a checklist in the HUD & Journal. */
  requirements?: (p: Progression) => TaskRequirementProgress[];
  /** For optional achievements/milestones: whether the underlying activity is unlocked/visible yet. */
  isAvailable?: (p: Progression) => boolean;
  /** Evaluate current / target progress directly from Progression. */
  progress: (p: Progression) => { current: number; target: number };
}

export interface AdventurerRankDef {
  /** Chapter number (1..5). */
  rank: JournalChapterNum;
  title: string;
  chapter: string;
  summary: string;
  unlocksText: string[];
  tasks: readonly RankTaskDef[];
}

export function starterWeaponForHero(heroId: StarterHeroId | null): string {
  if (heroId === 'archer') return 'yew-shortbow';
  if (heroId === 'wizard') return 'ashwood-wand';
  if (heroId === 'priest') return 'birch-prayer-staff';
  if (heroId === 'rogue') return 'iron-parrying-dagger';
  return 'watchmans-shortsword';
}

function ownedTroopTotal(p: Progression): number {
  const hired = Object.values(p.hiredTroops ?? {}).reduce((sum, n) => sum + Math.max(0, Math.floor(n ?? 0)), 0);
  if (p.rosterOwnershipV2) {
    return (p.starterHeroId ? 1 : 0) + hired;
  }
  return Math.max(p.activeParty.length, 3 + hired);
}

function partyDeployOrShopGo(needed: number): (p: Progression) => { target: TaskGoTarget; label: string } {
  return (p) => (ownedTroopTotal(p) >= needed
    ? { target: 'deploy-party', label: 'Deploy Hero' }
    : { target: 'shop', label: 'Open Shop' });
}

function hasAnyWeaponEquipped(p: Progression): boolean {
  return Object.values(p.equipped).some((slots) => Boolean(slots?.weapon));
}

function hasLearnedAnySkill(p: Progression): boolean {
  if (p.journalFlags?.skillUpgraded) return true;
  return Object.values(p.skillLevels).some((lvl) => lvl >= 1);
}

function hasLevel2AndStatPoint(p: Progression): { current: number; target: number } {
  let reachedLv2 = false;
  let spentStat = false;
  for (const prog of Object.values(p.troopProgress)) {
    if (prog.level >= 2) reachedLv2 = true;
    const totalAttrs = Object.values(prog.attributes).reduce((sum, n) => sum + n, 0);
    if (totalAttrs > 0) spentStat = true;
  }
  return { current: (reachedLv2 ? 1 : 0) + (spentStat ? 1 : 0), target: 2 };
}

function maxHeroLevel(p: Progression): number {
  let best = 1;
  for (const prog of Object.values(p.troopProgress)) {
    if (prog.level > best) best = prog.level;
  }
  return best;
}

function maxTemperLevel(p: Progression): number {
  let best = 0;
  for (const lvl of Object.values(p.itemTemper)) {
    if (lvl > best) best = lvl;
  }
  return best;
}

function hasWorkerDelivery(p: Progression): boolean {
  if (p.journalFlags?.workerDelivered) return true;
  const goods = p.town?.goods;
  if (!goods) return false;
  return Object.values(goods).some((qty) => (qty ?? 0) > 0);
}

function hasUpgradedSkill(p: Progression): boolean {
  return Object.values(p.skillLevels).some((lvl) => lvl >= 2);
}

function hasEnchantedWeapon(p: Progression): boolean {
  return Object.keys(p.weaponEnchants ?? {}).length > 0;
}

function hasUsedAlchemy(p: Progression): boolean {
  if (p.activeElixir || p.activeTonic) return true;
  return Object.entries(p.items ?? {}).some(([id, qty]) => id.startsWith('potion-') && (qty ?? 0) > 0);
}

function hasHomeRaidWin(p: Progression): boolean {
  return p.raidLogs.some((r) => r.outcome === 'victory');
}

function hasBossRaidWin(p: Progression): boolean {
  if (p.journalFlags?.bossRaidWon) return true;
  return p.claimedRuns.some((id) => id.startsWith('boss-raid'));
}

function hasDefeatedIroncrest(p: Progression): boolean {
  return p.guildWarRank >= 2 || p.claimedGuildWars.some((id) => id.startsWith('guild-war-t1'));
}

function hasDefeatedSovereignsChosen(p: Progression): boolean {
  return p.claimedGuildWars.some((id) => id.startsWith('guild-war-t5'));
}

/**
 * Main Chapters I–V (50 sequential steps, 8,500 total Rank XP → Rank 20):
 * - Ch 1 (700 XP): Emberstead & Lanternhold → Rank 5 at 1-6 (Slot 2), Rank 6 at 1-10 (Two-Headed Serpent)
 * - Ch 2 (1,100 XP): Lanternhold Preparations → cumulative 1,800 XP (Rank 10, Slot 3) at 2-10
 * - Ch 3 (2,500 XP): Sunscar Steppe & Steppe Town → cumulative 4,300 XP (Rank 15, Slot 4) at 3-10 (Kharok)
 * - Ch 4 (2,300 XP): Mirewood Fen → cumulative 6,600 XP (Rank 18) at 4-10 (Mycelion)
 * - Ch 5 (1,900 XP): Frostveil Field & Town → cumulative 8,500 XP (Rank 20, Slot 5) at 5-10 (Skarr)
 */
const LEGACY_CHAPTERS: readonly AdventurerRankDef[] = [
  {
    rank: 1,
    title: 'Emberstead & Lanternhold',
    chapter: 'Chapter I · Emberstead & Lanternhold',
    summary: 'Begin in Tutorial Field, clear Emberstead 01–04, and complete the Gate Scout’s last patrol.',
    unlocksText: ['Emberstead Fields, Lanternhold & Monster Album (1-5)', 'Party Slot 2 (Rank 5 at 1-8)', 'Workers & Gloamroot Forest'],
    tasks: [
      {
        id: 'r1-hunt-fields-01',
        kind: 'chapter',
        rank: 1,
        stepCode: '1-1',
        title: 'First Hunt',
        description: 'Defeat 5 monsters in Tutorial Field.',
        goTarget: 'tutorial',
        goLabel: 'Go to Tutorial Field',
        reward: { marks: 25, rankXp: 50, itemId: 'starter-weapon', extraItems: { 'rich-loam': 2 } },
        progress: (p) => {
          const cleared = (p.fieldStagesCleared?.tutorial ?? 0) >= 1 || (p.fieldStagesCleared?.fields ?? 0) >= 1;
          const kills = (p.fieldStageKills?.['tutorial:1'] ?? 0) + (p.fieldStageKills?.['fields:1'] ?? 0);
          return { current: cleared ? 5 : Math.min(5, kills), target: 5 };
        },
      },
      {
        id: 'r1-equip-weapon',
        kind: 'chapter',
        rank: 1,
        stepCode: '1-2',
        title: 'Armed and Ready',
        description: 'Open Troops or Bag and equip a weapon on your starter hero.',
        goTarget: 'troops',
        goLabel: 'Open Troops',
        reward: { marks: 15, rankXp: 45 },
        progress: (p) => ({ current: hasAnyWeaponEquipped(p) ? 1 : 0, target: 1 }),
      },
      {
        id: 'r1-learn-skill',
        kind: 'chapter',
        rank: 1,
        stepCode: '1-3',
        title: 'Learn Your First Skill',
        description: 'Open Troops → Skills and spend your Skill Point to learn an active skill.',
        goTarget: 'troops',
        goLabel: 'Open Skills',
        reward: { marks: 15, rankXp: 45 },
        progress: (p) => ({ current: hasLearnedAnySkill(p) ? 1 : 0, target: 1 }),
      },
      {
        id: 'r1-sell-market',
        kind: 'chapter',
        rank: 1,
        stepCode: '1-4',
        title: 'Sell Loot at the Market',
        description: 'Open the Tool Shop Market, switch to Sell, and sell a monster drop for Gold.',
        goTarget: 'market',
        goLabel: 'Open Market',
        reward: { marks: 15, rankXp: 45 },
        progress: (p) => ({ current: p.journalFlags?.soldDropInMarket ? 1 : 0, target: 1 }),
      },
      {
        id: 'r1-level-and-point',
        kind: 'chapter',
        rank: 1,
        stepCode: '1-5',
        title: 'A Little Stronger',
        description: 'Reach Hero Level 2 in Tutorial Field, then spend a Stat point in Troops → Stats.',
        goTarget: 'troops',
        goLabel: 'Upgrade Hero',
        reward: { marks: 30, rankXp: 55 },
        unlockNote: 'Emberstead Fields, Shop, Summon & Lanternhold Town',
        progress: hasLevel2AndStatPoint,
      },
      {
        id: 'c1-visit-town',
        kind: 'chapter',
        rank: 1,
        stepCode: '1-6',
        title: 'Visit Lanternhold Town',
        description: 'Travel to Lanternhold Town to explore the Blacksmith and Tool Shop.',
        goTarget: 'town',
        goLabel: 'Go to Town',
        reward: { marks: 20, rankXp: 60 },
        progress: (p) => {
          const visited = (p.visitedLocations ?? []).includes('town');
          const tempered = Object.values(p.itemTemper).some((v) => v > 0);
          return { current: visited || tempered ? 1 : 0, target: 1 };
        },
      },
      {
        id: 'c1-fields-01',
        kind: 'chapter',
        rank: 1,
        stepCode: '1-7',
        title: 'Patrol Emberstead 01',
        description: 'Clear Emberstead Fields Stage 01.',
        goTarget: 'fields-01',
        goLabel: 'Go to Fields 01',
        reward: { marks: 20, rankXp: 70 },
        progress: (p) => ({ current: (p.fieldStagesCleared?.fields ?? 0) >= 1 ? 1 : 0, target: 1 }),
      },
      {
        id: 'c1-fields-02',
        kind: 'chapter',
        rank: 1,
        stepCode: '1-8',
        title: 'Push into Emberstead 02',
        description: 'Clear Emberstead Fields Stage 02 to reach Rank 5 and unlock Party Slot 2.',
        goTarget: 'fields-02',
        goLabel: 'Go to Fields 02',
        reward: { marks: 25, rankXp: 130 },
        unlockNote: 'Party Slot 2 (Rank 5)',
        progress: (p) => ({ current: (p.fieldStagesCleared?.fields ?? 0) >= 2 ? 1 : 0, target: 1 }),
      },
      {
        id: 'c1-recruit-second',
        kind: 'chapter',
        rank: 1,
        stepCode: '1-9',
        title: 'Deploy a 2nd Hero',
        description: 'Return Home/Town and deploy a 2nd hero into Party Slot 2 (hire one in Shop if needed).',
        goTarget: 'shop',
        goLabel: 'Open Shop',
        resolveGo: partyDeployOrShopGo(2),
        reward: { marks: 20, rankXp: 40 },
        progress: (p) => ({ current: Math.min(2, p.activeParty.length), target: 2 }),
      },
      {
        id: 'c1-fields-03',
        kind: 'chapter',
        rank: 1,
        stepCode: '1-10',
        title: 'Clear Emberstead 03',
        description: 'Clear Emberstead Fields Stage 03.',
        goTarget: 'fields-03',
        goLabel: 'Go to Fields 03',
        reward: { marks: 25, rankXp: 50 },
        progress: (p) => ({ current: (p.fieldStagesCleared?.fields ?? 0) >= 3 ? 1 : 0, target: 1 }),
      },
      {
        id: 'c1-fields-04',
        kind: 'chapter',
        rank: 1,
        stepCode: '1-11',
        title: 'Clear Emberstead 04',
        description: 'Clear Emberstead Fields Stage 04 to open the boss clearing.',
        goTarget: 'fields-04',
        goLabel: 'Go to Fields 04',
        reward: { marks: 30, rankXp: 50 },
        progress: (p) => ({ current: (p.fieldStagesCleared?.fields ?? 0) >= 4 ? 1 : 0, target: 1 }),
      },
      {
        id: 'c1-fields-05',
        kind: 'chapter',
        rank: 1,
        stepCode: '1-12',
        title: 'Report to the Gate Scout',
        description: 'After clearing Emberstead 04, accept The Scout’s Last Patrol in Lanternhold. Defeat 4 Crypt Skeletons in Emberstead 03–04 and report back to the Scout.',
        goTarget: 'town',
        goLabel: 'Visit the Gate Scout',
        questNpc: 'lantern-scout',
        reward: { marks: 50, rankXp: 60 },
        unlockNote: 'Chapter I checkpoint',
        progress: (p) => ({ current: p.lanternQuests[CHAPTER_ONE_NPC_QUEST_ID]?.claimed ? 1 : 0, target: 1 }),
      },
    ],
  },
  {
    rank: 2,
    title: 'Lanternhold Preparations',
    chapter: 'Chapter II · Lanternhold Preparations',
    summary: 'Put Lanternhold’s Workers to work, help the town, and ready a two-hero party for Sunscar Steppe.',
    unlocksText: ['Workers', 'Party Slot 3 (Rank 10)', 'Boss Raid, Sunscar Steppe & Steppe Town'],
    tasks: [
      {
        id: 'c2-crypt-1',
        kind: 'chapter',
        rank: 2,
        stepCode: '2-1',
        title: 'Put Workers to Work',
        description: 'Assign a worker to a work site in Lanternhold.',
        goTarget: 'workers',
        goLabel: 'Open Workers',
        reward: { marks: 30, rankXp: 100 },
        progress: (p) => ({
          current: Object.values(p.town.workers).some((worker) => worker.mapId === 'town' && worker.siteId !== null && !worker.departed)
            || hasWorkerDelivery(p) ? 1 : 0,
          target: 1,
        }),
      },
      {
        id: 'c2-first-mine',
        kind: 'chapter',
        rank: 2,
        stepCode: '2-2',
        title: 'First Delivery',
        description: 'Collect the first batch of gathered materials from Workers.',
        goTarget: 'workers',
        goLabel: 'Open Workers',
        reward: { marks: 20, rankXp: 90, cyanCrystals: 3, purpleCrystals: 2 },
        progress: (p) => ({ current: hasWorkerDelivery(p) ? 1 : 0, target: 1 }),
      },
      {
        id: 'c2-first-worker',
        kind: 'chapter',
        rank: 2,
        stepCode: '2-3',
        title: 'Supplies for the Kitchen',
        description: 'Deliver the requested herbs to the Herb Field Apothecary and claim The Kitchen’s Herb Basket.',
        goTarget: 'town',
        goLabel: 'Visit the Apothecary',
        questNpc: 'lanternhold-apothecary',
        reward: { marks: 20, rankXp: 90 },
        progress: (p) => ({ current: p.lanternQuests['easy-herb-basket']?.claimed ? 1 : 0, target: 1 }),
      },
      {
        id: 'c2-skill-upgrade',
        kind: 'chapter',
        rank: 2,
        stepCode: '2-4',
        title: 'Ready Your Skills',
        description: 'Equip an active skill on a deployed hero.',
        goTarget: 'troops',
        goLabel: 'Open Skills',
        reward: { marks: 20, rankXp: 100 },
        progress: (p) => ({ current: p.activeParty.filter((id) => p.troopProgress[id]?.activeSkillSlots.some(Boolean)).length, target: 1 }),
      },
      {
        id: 'c2-crypt-2',
        kind: 'chapter',
        rank: 2,
        stepCode: '2-5',
        title: 'Arms for Two',
        description: 'Equip a weapon on two deployed heroes.',
        goTarget: 'troops',
        goLabel: 'Open Equipment',
        reward: { marks: 30, rankXp: 110 },
        progress: (p) => ({ current: p.activeParty.filter((id) => Boolean(p.equipped[id]?.weapon)).length, target: 2 }),
      },
      {
        id: 'c2-temper-gear',
        kind: 'chapter',
        rank: 2,
        stepCode: '2-6',
        title: 'Tempered Steel',
        description: 'Visit the Blacksmith in Lanternhold Town and temper any equipment to +1.',
        goTarget: 'town',
        goLabel: 'Go to Town',
        reward: { marks: 25, rankXp: 100 },
        progress: (p) => ({ current: maxTemperLevel(p) >= 1 ? 1 : 0, target: 1 }),
      },
      {
        id: 'c2-crypt-3',
        kind: 'chapter',
        rank: 2,
        stepCode: '2-7',
        title: 'Lumber for the Bridge',
        description: 'Deliver three Wood Logs to the Bridge Lantern Keeper and claim Crates for the Bridge.',
        goTarget: 'town',
        goLabel: 'Visit the Lantern Keeper',
        questNpc: 'lanternhold-lantern-keeper',
        reward: { marks: 35, rankXp: 120 },
        progress: (p) => ({ current: p.lanternQuests['easy-bridge-crates']?.claimed ? 1 : 0, target: 1 }),
      },
      {
        id: 'c2-hero-lv5',
        kind: 'chapter',
        rank: 2,
        stepCode: '2-8',
        title: 'Battle-Hardened',
        description: 'Train any hero to Level 5.',
        goTarget: 'troops',
        goLabel: 'Open Troops',
        reward: { marks: 30, rankXp: 110 },
        progress: (p) => ({ current: Math.min(5, maxHeroLevel(p)), target: 5 }),
      },
      {
        id: 'c2-crypt-4',
        kind: 'chapter',
        rank: 2,
        stepCode: '2-9',
        title: 'Armor for the Road',
        description: 'Equip a helm or body armor on a deployed hero.',
        goTarget: 'troops',
        goLabel: 'Open Equipment',
        reward: { marks: 40, rankXp: 130 },
        progress: (p) => ({ current: p.activeParty.some((id) => p.equipped[id]?.helm || p.equipped[id]?.armor) ? 1 : 0, target: 1 }),
      },
      {
        id: 'c2-crypt-5',
        kind: 'chapter',
        rank: 2,
        stepCode: '2-10',
        title: 'Ready for Sunscar',
        description: 'Raise two deployed heroes to Level 5.',
        goTarget: 'troops',
        goLabel: 'Open Troops',
        reward: { marks: 60, rankXp: 150 },
        unlockNote: 'Rank 10, Boss Raid, Sunscar Steppe & Steppe Town',
        progress: (p) => ({ current: p.activeParty.filter((id) => (p.troopProgress[id]?.level ?? 1) >= 5).length, target: 2 }),
      },
    ],
  },
  {
    rank: 3,
    title: 'Sunscar Steppe & Steppe Town',
    chapter: 'Chapter III · Sunscar Steppe & Steppe Town',
    summary: 'Assemble a 3-hero squad, unlock Enchanting & Alchemy in Steppe Town, and defeat Kharok in Sunscar Steppe 05.',
    unlocksText: ['Enchanting, Alchemy & Home Raids (3-2)', 'Party Slot 4 · Rare Tier II (Rank 15)', 'Mirewood Fen (3-10)'],
    tasks: [
      {
        id: 'c3-recruit-third',
        kind: 'chapter',
        rank: 3,
        stepCode: '3-1',
        title: 'Build a 3-Hero Party',
        description: 'Use your new Rank 10 slot to deploy 3 active heroes in your party.',
        goTarget: 'shop',
        goLabel: 'Open Shop',
        resolveGo: partyDeployOrShopGo(3),
        reward: { marks: 35, rankXp: 180 },
        progress: (p) => ({ current: Math.min(3, p.activeParty.length), target: 3 }),
      },
      {
        id: 'c3-visit-steppetown',
        kind: 'chapter',
        rank: 3,
        stepCode: '3-2',
        title: 'Arrive in Steppe Town',
        description: 'Travel to Steppe Town to unlock Enchanting, Alchemy, and Home Raids.',
        goTarget: 'steppetown',
        goLabel: 'Go to Steppe Town',
        reward: { marks: 30, rankXp: 180 },
        unlockNote: 'Enchanting, Alchemy & Home Raids',
        progress: (p) => ({ current: (p.visitedLocations ?? []).includes('steppetown') ? 1 : 0, target: 1 }),
      },
      {
        id: 'c3-steppe-01',
        kind: 'chapter',
        rank: 3,
        stepCode: '3-3',
        title: 'Sunscar Outskirts',
        description: 'Clear Sunscar Steppe Stage 01.',
        goTarget: 'steppe-01',
        goLabel: 'Go to Steppe 01',
        reward: { marks: 35, rankXp: 220 },
        progress: (p) => ({ current: (p.fieldStagesCleared?.steppe ?? 0) >= 1 ? 1 : 0, target: 1 }),
      },
      {
        id: 'c3-first-enchant',
        kind: 'chapter',
        rank: 3,
        stepCode: '3-4',
        title: 'Arcane Infusion',
        description: 'Open the Arcane Enchanting Altar and enchant any weapon.',
        goTarget: 'enchanting',
        goLabel: 'Open Enchanting',
        reward: { marks: 35, rankXp: 220 },
        progress: (p) => ({ current: hasEnchantedWeapon(p) ? 1 : 0, target: 1 }),
      },
      {
        id: 'c3-first-alchemy',
        kind: 'chapter',
        rank: 3,
        stepCode: '3-5',
        title: 'Desert Remedies',
        description: 'Visit the Alchemy House in Steppe Town and brew or activate a potion.',
        goTarget: 'steppetown',
        goLabel: 'Go to Steppe Town',
        reward: { marks: 35, rankXp: 220 },
        progress: (p) => ({ current: hasUsedAlchemy(p) ? 1 : 0, target: 1 }),
      },
      {
        id: 'c3-steppe-02',
        kind: 'chapter',
        rank: 3,
        stepCode: '3-6',
        title: 'Shifting Sands',
        description: 'Clear Sunscar Steppe Stage 02.',
        goTarget: 'steppe-02',
        goLabel: 'Go to Steppe 02',
        reward: { marks: 40, rankXp: 250 },
        progress: (p) => ({ current: (p.fieldStagesCleared?.steppe ?? 0) >= 2 ? 1 : 0, target: 1 }),
      },
      {
        id: 'c3-steppe-03',
        kind: 'chapter',
        rank: 3,
        stepCode: '3-7',
        title: 'Scorched Ruins',
        description: 'Clear Sunscar Steppe Stage 03.',
        goTarget: 'steppe-03',
        goLabel: 'Go to Steppe 03',
        reward: { marks: 45, rankXp: 270 },
        progress: (p) => ({ current: (p.fieldStagesCleared?.steppe ?? 0) >= 3 ? 1 : 0, target: 1 }),
      },
      {
        id: 'c3-home-raid',
        kind: 'chapter',
        rank: 3,
        stepCode: '3-8',
        title: 'Light at the Gate',
        description: 'Successfully defend your Town Hall from a Home Raid.',
        goTarget: 'raids',
        goLabel: 'Home Raids',
        reward: { marks: 45, rankXp: 280 },
        progress: (p) => ({ current: hasHomeRaidWin(p) ? 1 : 0, target: 1 }),
      },
      {
        id: 'c3-steppe-04',
        kind: 'chapter',
        rank: 3,
        stepCode: '3-9',
        title: 'Colossus’s Domain',
        description: 'Clear Sunscar Steppe Stage 04 to challenge Kharok.',
        goTarget: 'steppe-04',
        goLabel: 'Go to Steppe 04',
        reward: { marks: 50, rankXp: 310 },
        progress: (p) => ({ current: (p.fieldStagesCleared?.steppe ?? 0) >= 4 ? 1 : 0, target: 1 }),
      },
      {
        id: 'c3-steppe-05',
        kind: 'chapter',
        rank: 3,
        stepCode: '3-10',
        title: 'Slay Kharok, the Sunscarred Colossus',
        description: 'Clear Sunscar Steppe Stage 05 and defeat Kharok to open Mirewood Fen.',
        goTarget: 'steppe-05',
        goLabel: 'Go to Steppe 05',
        reward: { marks: 80, rankXp: 370 },
        unlockNote: 'Mirewood Fen & Party Slot 4 (Rank 15)',
        progress: (p) => ({ current: (p.fieldStagesCleared?.steppe ?? 0) >= 5 ? 1 : 0, target: 1 }),
      },
    ],
  },
  {
    rank: 4,
    title: 'Mirewood Fen',
    chapter: 'Chapter IV · Mirewood Fen',
    summary: 'Field a 4-hero vanguard, conquer the bog stages, push deeper into The Crypt, and vanquish Mycelion in Mirewood 05.',
    unlocksText: ['Frostveil Field & Frostveil Town (4-10)'],
    tasks: [
      {
        id: 'c4-recruit-fourth',
        kind: 'chapter',
        rank: 4,
        stepCode: '4-1',
        title: 'Four-Hero Vanguard',
        description: 'Use your Rank 15 slot to deploy 4 active heroes in your party.',
        goTarget: 'shop',
        goLabel: 'Open Shop',
        resolveGo: partyDeployOrShopGo(4),
        reward: { marks: 40, rankXp: 180 },
        progress: (p) => ({ current: Math.min(4, p.activeParty.length), target: 4 }),
      },
      {
        id: 'c4-mirewood-01',
        kind: 'chapter',
        rank: 4,
        stepCode: '4-2',
        title: 'Into the Fen',
        description: 'Clear Mirewood Fen Stage 01.',
        goTarget: 'mirewood-01',
        goLabel: 'Go to Mirewood 01',
        reward: { marks: 45, rankXp: 200 },
        progress: (p) => ({ current: (p.fieldStagesCleared?.mirewood ?? 0) >= 1 ? 1 : 0, target: 1 }),
      },
      {
        id: 'c4-crypt-6',
        kind: 'chapter',
        rank: 4,
        stepCode: '4-3',
        title: 'Fen Veterans',
        description: 'Raise two deployed heroes to Level 8.',
        goTarget: 'troops',
        goLabel: 'Open Troops',
        reward: { marks: 50, rankXp: 200 },
        progress: (p) => ({ current: p.activeParty.filter((id) => (p.troopProgress[id]?.level ?? 1) >= 8).length, target: 2 }),
      },
      {
        id: 'c4-mirewood-02',
        kind: 'chapter',
        rank: 4,
        stepCode: '4-4',
        title: 'Boardwalk Ambush',
        description: 'Clear Mirewood Fen Stage 02.',
        goTarget: 'mirewood-02',
        goLabel: 'Go to Mirewood 02',
        reward: { marks: 50, rankXp: 220 },
        progress: (p) => ({ current: (p.fieldStagesCleared?.mirewood ?? 0) >= 2 ? 1 : 0, target: 1 }),
      },
      {
        id: 'c4-boss-raid',
        kind: 'chapter',
        rank: 4,
        stepCode: '4-5',
        title: 'Titan Hunter',
        description: 'Win a Boss Raid encounter.',
        goTarget: 'boss-raid',
        goLabel: 'Boss Raid',
        reward: { marks: 55, rankXp: 230 },
        progress: (p) => ({ current: hasBossRaidWin(p) ? 1 : 0, target: 1 }),
      },
      {
        id: 'c4-mirewood-03',
        kind: 'chapter',
        rank: 4,
        stepCode: '4-6',
        title: 'Spore Marsh',
        description: 'Clear Mirewood Fen Stage 03.',
        goTarget: 'mirewood-03',
        goLabel: 'Go to Mirewood 03',
        reward: { marks: 55, rankXp: 240 },
        progress: (p) => ({ current: (p.fieldStagesCleared?.mirewood ?? 0) >= 3 ? 1 : 0, target: 1 }),
      },
      {
        id: 'c4-hero-lv10',
        kind: 'chapter',
        rank: 4,
        stepCode: '4-7',
        title: 'Seasoned Veterans',
        description: 'Train any hero to Level 10.',
        goTarget: 'troops',
        goLabel: 'Open Troops',
        reward: { marks: 50, rankXp: 230 },
        progress: (p) => ({ current: Math.min(10, maxHeroLevel(p)), target: 10 }),
      },
      {
        id: 'c4-mirewood-04',
        kind: 'chapter',
        rank: 4,
        stepCode: '4-8',
        title: 'Heart of the Bog',
        description: 'Clear Mirewood Fen Stage 04 to face Mycelion.',
        goTarget: 'mirewood-04',
        goLabel: 'Go to Mirewood 04',
        reward: { marks: 60, rankXp: 250 },
        progress: (p) => ({ current: (p.fieldStagesCleared?.mirewood ?? 0) >= 4 ? 1 : 0, target: 1 }),
      },
      {
        id: 'c4-crypt-8',
        kind: 'chapter',
        rank: 4,
        stepCode: '4-9',
        title: 'Reinforce the Vanguard',
        description: 'Temper any equipment to +2 at the Blacksmith.',
        goTarget: 'town',
        goLabel: 'Go to Lanternhold',
        reward: { marks: 65, rankXp: 250 },
        progress: (p) => ({ current: maxTemperLevel(p), target: 2 }),
      },
      {
        id: 'c4-mirewood-05',
        kind: 'chapter',
        rank: 4,
        stepCode: '4-10',
        title: 'Slay Mycelion, the Bog Sovereign',
        description: 'Clear Mirewood Fen Stage 05 and defeat Mycelion to open Frostveil Tundra.',
        goTarget: 'mirewood-05',
        goLabel: 'Go to Mirewood 05',
        reward: { marks: 100, rankXp: 300 },
        unlockNote: 'Frostveil Field & Frostveil Town',
        progress: (p) => ({ current: (p.fieldStagesCleared?.mirewood ?? 0) >= 5 ? 1 : 0, target: 1 }),
      },
    ],
  },
  {
    rank: 5,
    title: 'Frostveil Field & Frostveil Town',
    chapter: 'Chapter V · Frostveil Field & Frostveil Town',
    summary: 'March into Frostveil Town, conquer the frozen frontier, and defeat Skarr, the Glacial Monarch, to unlock Guild War and Rank 20.',
    unlocksText: ['Party Slot 5 · Mythic I (Rank 20)', 'Guild War (5-10)', 'Title: Master of the Lantern'],
    tasks: [
      {
        id: 'c5-visit-frostveiltown',
        kind: 'chapter',
        rank: 5,
        stepCode: '5-1',
        title: 'Citadel in the Snow',
        description: 'Travel to Frostveil Town to rally your northern expedition.',
        goTarget: 'frostveiltown',
        goLabel: 'Go to Frostveil Town',
        reward: { marks: 45, rankXp: 140 },
        progress: (p) => ({ current: (p.visitedLocations ?? []).includes('frostveiltown') ? 1 : 0, target: 1 }),
      },
      {
        id: 'c5-frostveil-01',
        kind: 'chapter',
        rank: 5,
        stepCode: '5-2',
        title: 'Frozen Frontier',
        description: 'Clear Frostveil Field Stage 01.',
        goTarget: 'frostveil-01',
        goLabel: 'Go to Frostveil 01',
        reward: { marks: 50, rankXp: 160 },
        progress: (p) => ({ current: (p.fieldStagesCleared?.frostveil ?? 0) >= 1 ? 1 : 0, target: 1 }),
      },
      {
        id: 'c5-frostveil-02',
        kind: 'chapter',
        rank: 5,
        stepCode: '5-3',
        title: 'Permafrost Trail',
        description: 'Clear Frostveil Field Stage 02.',
        goTarget: 'frostveil-02',
        goLabel: 'Go to Frostveil 02',
        reward: { marks: 55, rankXp: 170 },
        progress: (p) => ({ current: (p.fieldStagesCleared?.frostveil ?? 0) >= 2 ? 1 : 0, target: 1 }),
      },
      {
        id: 'c5-skill-lv5',
        kind: 'chapter',
        rank: 5,
        stepCode: '5-4',
        title: 'Mastered Arts',
        description: 'Equip active skills on three deployed heroes.',
        goTarget: 'troops',
        goLabel: 'Open Skills',
        reward: { marks: 55, rankXp: 180 },
        progress: (p) => ({ current: p.activeParty.filter((id) => p.troopProgress[id]?.activeSkillSlots.some(Boolean)).length, target: 3 }),
      },
      {
        id: 'c5-frostveil-03',
        kind: 'chapter',
        rank: 5,
        stepCode: '5-5',
        title: 'Glacial Ruins',
        description: 'Clear Frostveil Field Stage 03.',
        goTarget: 'frostveil-03',
        goLabel: 'Go to Frostveil 03',
        reward: { marks: 60, rankXp: 190 },
        progress: (p) => ({ current: (p.fieldStagesCleared?.frostveil ?? 0) >= 3 ? 1 : 0, target: 1 }),
      },
      {
        id: 'c5-crypt-9',
        kind: 'chapter',
        rank: 5,
        stepCode: '5-6',
        title: 'Winter Veterans',
        description: 'Raise three deployed heroes to Level 10.',
        goTarget: 'troops',
        goLabel: 'Open Troops',
        reward: { marks: 65, rankXp: 190 },
        progress: (p) => ({ current: p.activeParty.filter((id) => (p.troopProgress[id]?.level ?? 1) >= 10).length, target: 3 }),
      },
      {
        id: 'c5-frostveil-04',
        kind: 'chapter',
        rank: 5,
        stepCode: '5-7',
        title: 'Monarch’s Approach',
        description: 'Clear Frostveil Field Stage 04 to unlock Skarr’s arena.',
        goTarget: 'frostveil-04',
        goLabel: 'Go to Frostveil 04',
        reward: { marks: 70, rankXp: 200 },
        progress: (p) => ({ current: (p.fieldStagesCleared?.frostveil ?? 0) >= 4 ? 1 : 0, target: 1 }),
      },
      {
        id: 'c5-hero-lv15',
        kind: 'chapter',
        rank: 5,
        stepCode: '5-8',
        title: 'Champions of the Lantern',
        description: 'Train any hero to Level 15.',
        goTarget: 'troops',
        goLabel: 'Open Troops',
        reward: { marks: 70, rankXp: 200 },
        progress: (p) => ({ current: Math.min(15, maxHeroLevel(p)), target: 15 }),
      },
      {
        id: 'c5-temper-3',
        kind: 'chapter',
        rank: 5,
        stepCode: '5-9',
        title: 'The Winter Armory',
        description: 'Equip a helm or body armor on three deployed heroes.',
        goTarget: 'troops',
        goLabel: 'Open Equipment',
        reward: { marks: 75, rankXp: 210 },
        progress: (p) => ({
          current: p.activeParty.filter((id) => p.equipped[id]?.helm || p.equipped[id]?.armor).length,
          target: 3,
        }),
      },
      {
        id: 'c5-frostveil-05',
        kind: 'chapter',
        rank: 5,
        stepCode: '5-10',
        title: 'Slay Skarr, the Glacial Monarch',
        description: 'Clear Frostveil Field Stage 05 and defeat Skarr to unlock Guild War and Rank 20.',
        goTarget: 'frostveil-05',
        goLabel: 'Go to Frostveil 05',
        reward: { marks: 125, rankXp: 260, title: 'Master of the Lantern' },
        unlockNote: 'Guild War & Party Slot 5 (Rank 20)',
        progress: (p) => ({ current: (p.fieldStagesCleared?.frostveil ?? 0) >= 5 ? 1 : 0, target: 1 }),
      },
    ],
  },
];

/** Independent Endgame Crypt Milestone (200 Rank XP; legacy clears remain claimable). */
export const CRYPT_MILESTONES: readonly RankTaskDef[] = [
  {
    id: 'ms-crypt-10',
    kind: 'milestone',
    rank: 0,
    title: 'Fall of the Sovereign',
    description: 'Defeat The Crypt Sovereign on Level 10.',
    goTarget: 'crypt',
    goLabel: 'Enter Crypt',
    reward: { marks: 100, rankXp: 200 },
    isAvailable: (p) => p.cryptHighestCleared >= 10,
    progress: (p) => ({ current: Math.min(10, p.cryptHighestCleared), target: 10 }),
  },
];

/** Optional Achievements (600 total Rank XP — modest chapter-gated bonus so players cannot skip Ranks early). */
export const JOURNAL_ACHIEVEMENTS: readonly RankTaskDef[] = [
  {
    id: 'ach-right-element',
    kind: 'achievement',
    rank: 0,
    title: 'The Right Element',
    description: 'Hit an enemy with an element it’s weak to.',
    goTarget: 'fields-01',
    goLabel: 'Go to Fields',
    reward: { marks: 15, rankXp: 35 },
    isAvailable: (p) => p.journalChapter >= 2 || (p.fieldStagesCleared?.fields ?? 0) >= 1 || Boolean(p.journalFlags?.elementalAdvantageHit),
    progress: (p) => ({ current: p.journalFlags?.elementalAdvantageHit ? 1 : 0, target: 1 }),
  },
  {
    id: 'ach-first-delivery',
    kind: 'achievement',
    rank: 0,
    title: 'First Delivery',
    description: 'Assign a worker and collect their first batch of materials.',
    goTarget: 'workers',
    goLabel: 'Open Workers',
    reward: { marks: 10, rankXp: 40 },
    isAvailable: (p) => p.journalChapter >= 2 || hasWorkerDelivery(p),
    progress: (p) => ({ current: hasWorkerDelivery(p) ? 1 : 0, target: 1 }),
  },
  {
    id: 'ach-down-in-the-dark',
    kind: 'achievement',
    rank: 0,
    title: 'Down in the Dark',
    description: 'Win a Crypt fight, then deploy a miner and finish the expedition.',
    goTarget: 'crypt',
    goLabel: 'Enter Crypt',
    reward: { marks: 0, rankXp: 50, cyanCrystals: 3, purpleCrystals: 2 },
    isAvailable: (p) => p.claimedMiningRuns.length > 0,
    progress: (p) => ({ current: p.claimedMiningRuns.length >= 1 ? 1 : 0, target: 1 }),
  },
  {
    id: 'ach-skill-of-your-own',
    kind: 'achievement',
    rank: 0,
    title: 'A Skill of Your Own',
    description: 'Upgrade any troop skill to Level 2.',
    goTarget: 'troops',
    goLabel: 'Open Troops',
    reward: { marks: 15, rankXp: 45 },
    isAvailable: (p) => p.journalChapter >= 2 || hasUpgradedSkill(p),
    progress: (p) => ({ current: hasUpgradedSkill(p) ? 1 : 0, target: 1 }),
  },
  {
    id: 'ach-light-at-the-gate',
    kind: 'achievement',
    rank: 0,
    title: 'Light at the Gate',
    description: 'Defend the Town Hall from a Home Raid.',
    goTarget: 'raids',
    goLabel: 'Home Raids',
    reward: { marks: 25, rankXp: 60 },
    isAvailable: (p) => p.journalChapter >= 3 || p.raidLogs.length > 0,
    progress: (p) => ({ current: hasHomeRaidWin(p) ? 1 : 0, target: 1 }),
  },
  {
    id: 'ach-raid-breaker',
    kind: 'achievement',
    rank: 0,
    title: 'Raid Breaker',
    description: 'Win a Boss Raid.',
    goTarget: 'boss-raid',
    goLabel: 'Boss Raid',
    reward: { marks: 40, rankXp: 90, title: 'Raid Breaker' },
    isAvailable: (p) => p.journalChapter >= 3 || hasBossRaidWin(p),
    progress: (p) => ({ current: hasBossRaidWin(p) ? 1 : 0, target: 1 }),
  },
  {
    id: 'ach-banner-breaker',
    kind: 'achievement',
    rank: 0,
    title: 'Banner Breaker',
    description: 'Defeat Ironcrest Vanguard in Guild War.',
    goTarget: 'guild-war',
    goLabel: 'Guild War',
    reward: { marks: 50, rankXp: 130 },
    isAvailable: (p) => p.journalChapter >= JOURNAL_ALL_CHAPTERS_DONE || p.claimedGuildWars.length > 0,
    progress: (p) => ({ current: hasDefeatedIroncrest(p) ? 1 : 0, target: 1 }),
  },
  {
    id: 'ach-war-of-the-lantern',
    kind: 'achievement',
    rank: 0,
    title: 'War of the Lantern',
    description: 'Defeat Sovereign’s Chosen in Guild War.',
    goTarget: 'guild-war',
    goLabel: 'Guild War',
    reward: { marks: 75, rankXp: 150, title: 'Lantern War Champion' },
    isAvailable: (p) => p.journalChapter >= JOURNAL_ALL_CHAPTERS_DONE || p.claimedGuildWars.length > 0,
    progress: (p) => ({ current: hasDefeatedSovereignsChosen(p) ? 1 : 0, target: 1 }),
  },
];

export const JOURNAL_CHAPTERS: readonly AdventurerRankDef[] = createWorldOneChapters(LEGACY_CHAPTERS);

export const TUTORIAL_TASKS: readonly RankTaskDef[] = LEGACY_CHAPTERS[0].tasks.slice(0, 5).map((task) => ({
  ...task, kind: 'tutorial', reward: { marks: 0, rankXp: 0 },
}));

/** Backwards-compatible alias for the main chapters list. */
export const ADVENTURER_RANKS = JOURNAL_CHAPTERS;

export const ALL_JOURNAL_TASKS: readonly RankTaskDef[] = [
  ...JOURNAL_CHAPTERS.flatMap((c) => c.tasks),
  ...TUTORIAL_TASKS,
  ...CRYPT_MILESTONES,
  ...JOURNAL_ACHIEVEMENTS,
];

export const RANK_TASK_BY_ID: Readonly<Record<string, RankTaskDef>> = Object.fromEntries(
  ALL_JOURNAL_TASKS.map((t) => [t.id, t]),
);

export function getChapterDef(chapter: number): AdventurerRankDef {
  const idx = Math.max(1, Math.min(JOURNAL_ALL_CHAPTERS_DONE, Math.floor(chapter))) - 1;
  return JOURNAL_CHAPTERS[idx];
}

/** Backwards-compatible helper returning the Chapter definition for 1..5. */
export function getRankDef(chapter: number): AdventurerRankDef {
  return getChapterDef(chapter);
}

export interface EvaluatedTask {
  def: RankTaskDef;
  current: number;
  target: number;
  requirements?: TaskRequirementProgress[];
  completed: boolean;
  claimed: boolean;
  canClaim: boolean;
  available: boolean;
}

function evaluateTaskList(p: Progression, list: readonly RankTaskDef[]): EvaluatedTask[] {
  const claimedSet = new Set(p.claimedRankTasks ?? []);
  return list.map((task) => {
    const rawReqs = task.requirements?.(p);
    const requirements = rawReqs?.map((r) => ({
      ...r,
      current: Math.min(r.target, Math.max(0, Math.floor(r.current))),
    }));
    const { current, target } = requirements
      ? {
          current: requirements.reduce((sum, r) => sum + r.current, 0),
          target: Math.max(1, requirements.reduce((sum, r) => sum + r.target, 0)),
        }
      : task.progress(p);
    const completed = requirements
      ? requirements.every((r) => r.current >= r.target)
      : current >= target;
    const claimed = claimedSet.has(task.id) || (task.kind === 'tutorial' && claimedSet.has('guide:' + task.id));
    const available = task.isAvailable ? task.isAvailable(p) : true;
    return {
      def: task.legacyRewards ? { ...task, reward: remainingStoryReward(task, p) } : task,
      current: Math.min(target, Math.max(0, current)),
      target,
      ...(requirements ? { requirements } : {}),
      completed,
      claimed,
      canClaim: completed && !claimed,
      available,
    };
  });
}

export function evaluateRankTasks(p: Progression, chapter: number = p.journalChapter): EvaluatedTask[] {
  const tasks = evaluateTaskList(p, getChapterDef(chapter).tasks);
  let previousClaimed = true;
  return tasks.map((task) => {
    const ready = previousClaimed;
    previousClaimed &&= task.claimed;
    return { ...task, available: ready || task.claimed, canClaim: ready && task.canClaim };
  });
}

export function evaluateTutorialTasks(p: Progression): EvaluatedTask[] {
  return evaluateTaskList(p, TUTORIAL_TASKS).map((t) => {
    if (t.def.id !== 'r1-hunt-fields-01' || t.claimed || p.journalChapter > 1 || p.claimedRankTasks.includes('w1-c1-01')) return t;
    const supplies = LEGACY_CHAPTERS[0].tasks[0].reward;
    return { ...t, def: { ...t.def, reward: { ...t.def.reward, itemId: supplies.itemId, extraItems: supplies.extraItems } } };
  });
}

export function evaluateCryptMilestones(p: Progression): EvaluatedTask[] {
  return evaluateTaskList(p, CRYPT_MILESTONES).filter((task) => task.available || task.claimed);
}

export function evaluateAchievements(p: Progression): EvaluatedTask[] {
  return evaluateTaskList(p, JOURNAL_ACHIEVEMENTS);
}

/** Count total claimable rewards across Chapters, Crypt Milestones, Achievements, and Daily Bounties. */
export function countClaimableJournalTasks(p: Progression, nowMs = Date.now()): {
  chapters: number;
  milestones: number;
  achievements: number;
  bounties: number;
  total: number;
} {
  const chapters = evaluateRankTasks(p, p.journalChapter).filter((t) => t.canClaim).length;
  const milestones = evaluateCryptMilestones(p).filter((t) => t.canClaim).length;
  const achievements = evaluateAchievements(p).filter((t) => t.canClaim && t.available).length;
  const bounties = evaluateDailyBounties(p, localDateKey(nowMs)).filter((b) => b.canClaim).length;
  return { chapters, milestones, achievements, bounties, total: chapters + milestones + achievements + bounties };
}

/** Return the primary active objective for the compact HUD tracker (prioritizing claimable tasks). */
export function getActiveObjective(p: Progression): EvaluatedTask | null {
  const chapterTasks = worldOneComplete(p) ? [] : evaluateRankTasks(p, p.journalChapter);
  const claimableChapter = chapterTasks.find((t) => t.canClaim);
  if (claimableChapter) return claimableChapter;

  const nextChapter = chapterTasks.find((t) => !t.claimed);
  if (nextChapter) return nextChapter;

  // Once all 5 main chapters are done, surface claimable or active Crypt Milestones, then Achievements.
  const milestones = evaluateCryptMilestones(p);
  const claimableMilestone = milestones.find((t) => t.canClaim);
  if (claimableMilestone) return claimableMilestone;
  const nextMilestone = milestones.find((t) => !t.claimed);
  if (nextMilestone) return nextMilestone;

  const achievements = evaluateAchievements(p).filter((t) => t.available);
  const claimableAch = achievements.find((t) => t.canClaim);
  if (claimableAch) return claimableAch;
  return achievements.find((t) => !t.claimed) ?? null;
}

export function canPromoteAdventurerRank(p: Progression): boolean {
  if (p.journalChapter >= JOURNAL_ALL_CHAPTERS_DONE) return false;
  const tasks = evaluateRankTasks(p, p.journalChapter);
  return tasks.length > 0 && tasks.every((t) => t.claimed);
}

/** Compute the effective Marks reward for a task, applying the Dev Control Panel marks rate. */
export function taskMarksReward(task: RankTaskDef, devConfig: DevConfig = getDevConfig()): number {
  return applyMarksRate(task.reward.marks, devConfig);
}

// =============================================================================
// Daily Bounty Board (3 rotating daily bounties resetting at local midnight)
// =============================================================================

export type DailyBountyMetric =
  | 'fieldKills'
  | 'cryptClears'
  | 'miningRuns'
  | 'workerClaims'
  | 'skillUpgrades'
  | 'bossRaidWins'
  | 'guildWarWins';

export interface DailyBountyState {
  /** Local calendar date key YYYY-MM-DD. */
  dateKey: string;
  /** Daily progress counts keyed by DailyBountyMetric. */
  progress: Partial<Record<DailyBountyMetric, number>>;
  /** Bounty IDs already claimed today. */
  claimedIds: string[];
}

export interface DailyBountyDef {
  id: string;
  title: string;
  description: string;
  metric: DailyBountyMetric;
  target: number;
  goTarget: TaskGoTarget;
  goLabel: string;
  reward: { gold: number; rankXp: number };
  /** Minimum Journal chapter or condition for this bounty to enter rotation. */
  isEligible?: (p: Progression) => boolean;
}

export interface EvaluatedDailyBounty {
  def: DailyBountyDef;
  current: number;
  target: number;
  completed: boolean;
  claimed: boolean;
  canClaim: boolean;
}

export const DAILY_BOUNTY_SLOTS = 3;

export const DAILY_BOUNTY_POOL: readonly DailyBountyDef[] = [
  {
    id: 'bounty-wild-patrol',
    title: 'Wild Patrol',
    description: 'Defeat 10 monsters in any wild field.',
    metric: 'fieldKills',
    target: 10,
    goTarget: 'fields-01',
    goLabel: 'Go to Fields',
    reward: { gold: 200, rankXp: 30 },
  },
  {
    id: 'bounty-beast-slayer',
    title: 'Beast Slayer',
    description: 'Defeat 20 monsters in any wild field.',
    metric: 'fieldKills',
    target: 20,
    goTarget: 'fields-01',
    goLabel: 'Go to Fields',
    reward: { gold: 300, rankXp: 40 },
  },
  {
    id: 'bounty-combat-drills',
    title: 'Combat Drills',
    description: 'Upgrade or invest in any hero skill once.',
    metric: 'skillUpgrades',
    target: 1,
    goTarget: 'troops',
    goLabel: 'Open Troops',
    reward: { gold: 200, rankXp: 25 },
  },
  {
    id: 'bounty-crypt-sweep',
    title: 'Crypt Sweep',
    description: 'Clear 1 floor of The Crypt.',
    metric: 'cryptClears',
    target: 1,
    goTarget: 'crypt',
    goLabel: 'Enter Crypt',
    reward: { gold: 250, rankXp: 35 },
    isEligible: (p) => p.journalChapter >= 2 || p.cryptHighestCleared >= 1,
  },
  {
    id: 'bounty-crystal-extraction',
    title: 'Crystal Extraction',
    description: 'Complete 1 Crypt mining expedition.',
    metric: 'miningRuns',
    target: 1,
    goTarget: 'crypt',
    goLabel: 'Enter Crypt',
    reward: { gold: 200, rankXp: 30 },
    isEligible: (p) => p.journalChapter >= 2 || p.claimedMiningRuns.length > 0,
  },
  {
    id: 'bounty-supply-run',
    title: 'Supply Run',
    description: 'Collect gathered materials from your Workers.',
    metric: 'workerClaims',
    target: 1,
    goTarget: 'workers',
    goLabel: 'Open Workers',
    reward: { gold: 150, rankXp: 25 },
    isEligible: (p) => p.journalChapter >= 2 || hasWorkerDelivery(p),
  },
  {
    id: 'bounty-titan-hunter',
    title: 'Titan Hunter',
    description: 'Win 1 Boss Raid encounter.',
    metric: 'bossRaidWins',
    target: 1,
    goTarget: 'boss-raid',
    goLabel: 'Boss Raid',
    reward: { gold: 350, rankXp: 45 },
    isEligible: (p) => p.journalChapter >= 3,
  },
  {
    id: 'bounty-banner-clash',
    title: 'Banner Clash',
    description: 'Win 1 Guild War battle.',
    metric: 'guildWarWins',
    target: 1,
    goTarget: 'guild-war',
    goLabel: 'Guild War',
    reward: { gold: 350, rankXp: 45 },
    isEligible: (p) => p.journalChapter >= JOURNAL_ALL_CHAPTERS_DONE || p.claimedGuildWars.length > 0,
  },
];

export const DAILY_BOUNTY_BY_ID: Readonly<Record<string, DailyBountyDef>> = Object.fromEntries(
  DAILY_BOUNTY_POOL.map((b) => [b.id, b]),
);

/** Scale Daily Bounty Rank XP by Journal Chapter so early play stays tight while Ranks 21–30 feel rewarding. */
export function bountyRankXpMultiplier(journalChapter: number): number {
  if (journalChapter >= JOURNAL_ALL_CHAPTERS_DONE) return 3;
  if (journalChapter >= 5) return 2;
  if (journalChapter >= 3) return 1.5;
  return 1;
}

/** Compute the effective Adventurer Rank XP reward for a Daily Bounty at the player's current chapter. */
export function bountyRankXpReward(bounty: DailyBountyDef, journalChapter = 1): number {
  return Math.round(bounty.reward.rankXp * bountyRankXpMultiplier(journalChapter));
}

/** Local calendar date string YYYY-MM-DD (resets at local midnight). */
export function localDateKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministically select 3 daily bounties for the given local dateKey and player unlocks. */
export function getDailyBountiesForDate(p: Progression, dateKey: string): DailyBountyDef[] {
  const eligible = DAILY_BOUNTY_POOL.filter((b) => b.goTarget !== 'crypt' && (!b.isEligible || b.isEligible(p)));
  if (eligible.length <= DAILY_BOUNTY_SLOTS) return eligible;

  // Deterministic seeded shuffle by dateKey so all 3 slots rotate cleanly each day.
  let seed = hashDateKey(dateKey);
  const nextRand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const copy = [...eligible];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  // Prefer distinct metrics where possible so the player doesn't get two identical wild-kill bounties.
  const picked: DailyBountyDef[] = [];
  const usedMetrics = new Set<DailyBountyMetric>();
  for (const b of copy) {
    if (picked.length >= DAILY_BOUNTY_SLOTS) break;
    if (!usedMetrics.has(b.metric)) {
      picked.push(b);
      usedMetrics.add(b.metric);
    }
  }
  for (const b of copy) {
    if (picked.length >= DAILY_BOUNTY_SLOTS) break;
    if (!picked.includes(b)) picked.push(b);
  }
  return picked;
}

export function evaluateDailyBounties(
  p: Progression,
  dateKey: string = localDateKey(),
): EvaluatedDailyBounty[] {
  const active = getDailyBountiesForDate(p, dateKey);
  const state = p.dailyBounties?.dateKey === dateKey ? p.dailyBounties : null;
  const claimedSet = new Set(state?.claimedIds ?? []);
  return active.map((def) => {
    const raw = state?.progress?.[def.metric] ?? 0;
    const current = Math.min(def.target, Math.max(0, raw));
    const completed = current >= def.target;
    const claimed = claimedSet.has(def.id);
    return {
      def,
      current,
      target: def.target,
      completed,
      claimed,
      canClaim: completed && !claimed,
    };
  });
}

export function bountyGoldReward(bounty: DailyBountyDef, devConfig: DevConfig = getDevConfig()): number {
  return applyMarksRate(bounty.reward.gold, devConfig);
}
