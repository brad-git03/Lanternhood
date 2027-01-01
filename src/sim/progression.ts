// Persistent player progression: the Grave Marks wallet, shared XP and level, unspent
// stat points, invested attributes, and the record of claimed dungeon rewards.
// Pure functions only. Each operation returns a new state or a rejection, so a caller can
// validate against the saved state and commit the whole change at once.

import { isRandomClassBox } from './classBoxCatalog';
import { isFeatureUnlocked } from './featureGates';
import { fieldPreferences, normalizeFieldPreferences, type FieldControlPreferences } from './fieldControls';
import { cryptFloorStatus, highestCryptClear, LEVEL_COUNT, type Difficulty } from './dungeon';
import { CRYPT_MARKS_PER_CLEAR, type DungeonLoot } from './dungeonRewards';
import { canExpand, DISTRICTS, isOpen } from './overworld';
import { fitFormationPattern, type FormationCell } from './formationPattern';
import { createHome, normalizeHome, type Home } from './home';
import { normalizeClassLegacies, recordLegacyKills, type ClassLegacyLog } from './classLegacy';
import { WORK_LOTS } from './town';
import { WORK_RULES, type GoodsId, type WorkerRest } from './townWork';
import { assignWorker, normalizeMiningSite, normalizeWorker, starterCrew, WORK_MATERIALS, type MiningSiteState, type RentedWorker, type WorkMaterial } from './workers';
import { MAX_ACTIVE_PARTY, ownedTroopCounts, SHOP_OFFER_BY_ID } from './shop';
import { BLESSING_ID, LEGACY_RADIANT_BOLT } from './priestBlessing';
import { CATASTROPHIC_REACTION, LEGACY_ACID_JUGGLING } from './catastrophicReaction';
import { PETAL_TEMPEST, LEGACY_SAMURAI_WILL } from './petalTempest';
import { DEATH_CAROUSEL, LEGACY_LEAD_HAIL } from './deathCarousel';
import { LAST_REAPING, LEGACY_GRIMS_REAPER } from './lastReaping';
import { HEAVEN_SHATTERING_FIST, LEGACY_FINAL_FIST } from './heavenShatteringFist';
import { THOUSAND_CUTS, LEGACY_SONIC_SLASH } from './thousandCuts';
import { RUNAWAY_FORTUNE, LEGACY_POWER_SWING } from './runawayFortune';
import { GALE_PRISM_BARRAGE, LEGACY_SHARPSHOOT } from './galePrismBarrage';
import { STARPOINT_CONSTELLATION, LEGACY_THOUSANDFOLD } from './starpointConstellation';
import { PHANTOM_CLONE_AMBUSH, LEGACY_SHURIKEN_OVERTHROW } from './phantomCloneAmbush';
import { TWIN_BREATH_CATACLYSM, LEGACY_DRAGON_DASH } from './twinBreathCataclysm';
import { SERAPHIM_SANCTUARY, LEGACY_RENOVATIO } from './seraphimSanctuary';
import { BRIAR_THORN_MAELSTROM, LEGACY_GARDEN_OF_EDEN } from './briarThornMaelstrom';
import { GRAND_CROSS_CATHEDRAL, LEGACY_DEVOTION } from './grandCrossCathedral';
import { RUNIC_CONVERGENCE, LEGACY_ARCANE_BARRIER } from './runicConvergence';
import { ABYSSAL_DAMNATION, LEGACY_ARMY_OF_THE_DEAD, LEGACY_ETERNAL_DAMNATION, LEGACY_SOVEREIGN_OSSUARY } from './abyssalDamnation';
import { LEGACY_KUNAI_BARRAGE, LEGACY_SHURIKEN_SPARKS, SHADOW_CLONE_TECHNIQUE, THUNDER_SEAL } from './ninjaSkills';
import { COMET_DRIVE, IRON_REVERSAL, LEGACY_CHARGING_WAVE, LEGACY_GRAND_SLAM, LEGACY_IRON_GUARD, METEOR_KNUCKLE } from './brawlerSkills';
import { AEGIS_REPRISAL, GUARDIANS_COVENANT, LEGACY_CONSECRATED_GROUND, LEGACY_DIVINE_RETRIBUTION, LEGACY_SHIELD_SLAM, SANCTIFIED_BASTION } from './crusaderSkills';
import { DEADEYE_CANNON, LEGACY_ARMOR_PIERCING_ROUND, LEGACY_BULLET_RAIN, TRIGGER_RUSH } from './gunnerSkills';
import { GRAVEBIND_FIELD, LEGACY_GRAVE_ERUPTION, LEGACY_SOUL_CURSE, LEGACY_UNDEAD_EMPOWERMENT, SOULBOUND_LEGION, WITHERING_BRAND } from './necromancerSkills';
import { HORIZON_PIERCER, LEGACY_PIERCING_SHOT, LEGACY_PINNING_SHOT, LEGACY_VOLLEY, PREDATORS_TETHER, SKYFALL_ARROWSTORM } from './archerSkills';
import { LANTERN_BULWARK, LEGACY_LANTERN_FLARE, LEGACY_SWEEPING_CUT, OATHBLADE_FLURRY } from './wardenSkills';
import { LEGACY_YOUMUUS_STRIKE, STILLWATER_DRAW } from './samuraiSkills';
import { LEGACY_LULLABY, TEMPO_BREAK } from './bardSkills';
import { GLACIAL_CATACLYSM, LEGACY_ABSOLUTE_ZERO, LEGACY_ETERNAL_GLACIER } from './glacialCataclysm';
import { TRINITY_SEVERANCE, LEGACY_SWORD_SPIN } from './trinitySeverance';
import { HEAVENS_WRATH, LEGACY_THUNDERSTORM } from './heavensWrath';
import { normalizeManuals, type ActiveManuals } from './manuals';
import { isEmergencyRetreatSkill, isInnateSkill, SKILL_BY_ID, SKILL_MIN_LEVEL, SKILLS, skillUpgradeCost } from './skills';
import { RECRUIT_KIT } from './troops';
import { CHARACTERS, type CharacterId } from './characters';
import { normalizeEnchantDraft, normalizeWeaponEnchants, type AffixPair, type EnchantDraft } from './enchanting';
import {
  hashSeed,
  isRandomOptionEligible,
  nextEquipInstanceId,
  normalizeEquipInstances,
  resolveEquipDef,
  rollRandomOptionsForItem,
  type EquipInstance,
} from './randomOptions';
import { createMonsterAlbum, normalizeMonsterAlbum, recordMonsterKills, type MonsterAlbumSave } from './monsterAlbum';
import { createMonsterCodex, normalizeMonsterCodex, recordCodexWildKills, type MonsterCodexSave } from './monsterCodex';
import {
  adventurerRankFromXp,
  bountyGoldReward,
  bountyRankXpReward,
  clampAdventurerRank,
  canPromoteAdventurerRank,
  clampJournalChapter,
  DAILY_BOUNTY_BY_ID,
  evaluateAchievements,
  evaluateCryptMilestones,
  evaluateDailyBounties,
  evaluateRankTasks,
  JOURNAL_ALL_CHAPTERS_DONE,
  localDateKey,
  MAX_ADVENTURER_RANK,
  minXpForRank,
  PARTY_SLOT_UNLOCK_RANKS,
  PRESTIGE_ADVENTURER_RANK,
  RANK_TASK_BY_ID,
  starterWeaponForHero,
  taskMarksReward,
  evaluateTutorialTasks,
  type AdventurerRank,
  type DailyBountyMetric,
  type DailyBountyState,
} from './adventurerRank';
import { getDevConfig, type DevConfig } from './devConfig';
import {
  evaluateLanternQuest, LANTERN_QUESTS, normalizeLanternQuests,
  type LanternQuestLog, type LanternQuestNpc, type LanternQuestRewardChoice,
} from './lanternQuests';
import { clampFieldStage, fieldStageKey, getFieldStageClearKills, getFieldStageDef, type FieldStage } from './fieldStages';
import type { WildMapId } from './overworld';
import type { MonsterKind } from './monsters';
import { LAST_DEFENSE } from './worldOne';
import {
  EQUIP_SLOTS,
  EQUIP_STAT_KEYS,
  EQUIPMENT_BY_ID,
  LEGACY_WEAPON_FALLBACK,
  STARTER_EQUIPMENT_BAG,
  canTroopEquip,
  migrateLegacyWeaponId,
  type EquipSlot,
  type EquipStats,
} from './equipment';

export const ATTRIBUTES = ['str', 'agi', 'vit', 'dex', 'int', 'luk'] as const;
export type Attribute = (typeof ATTRIBUTES)[number];
export const MAX_ACTIVE_SKILL_SLOTS = 3;

export interface TroopProgress {
  level: number;
  xp: number;
  unspentPoints: number;
  unspentSkillPoints: number;
  attributes: Record<Attribute, number>;
  activeSkillSlots: (string | null)[];
}

export const DEFAULT_TROOP_ID = 'warden';
export const STARTER_HERO_IDS = ['warden', 'wizard', 'archer', 'rogue'] as const;
export type CampHeroId = (typeof STARTER_HERO_IDS)[number];
// Priest remains a valid owner and party leader in pre-Archer saves.
export type StarterHeroId = CampHeroId | 'priest';

export interface Progression {
  monsterAlbum: MonsterAlbumSave;
  monsterCodex: MonsterCodexSave;
  version: 1;
  /** True once the player has completed first-time guest onboarding (character + name). */
  onboarded: boolean;
  /** True for saves using true starter ownership (1 starter hero + recruited/summoned heroes only). */
  rosterOwnershipV2?: boolean;
  /** First starter hero chosen during onboarding. */
  starterHeroId: StarterHeroId | null;
  /** The player's name, shown in the top HUD instead of a single hero. */
  playerName: string;
  /** Stable 6-digit player UID shown alongside playerName in the HUD. */
  playerUid: string;
  marks: number;
  /** Everyday RPG currency (10× scale) earned from combat kills, bounties, selling, and salvaging. */
  gold: number;
  level: number;
  /** XP toward the next level. */
  xp: number;
  unspentPoints: number;
  attributes: Record<Attribute, number>;
  /** Individual level, XP, unspent points, and attributes per character ID. */
  troopProgress: Record<string, TroopProgress>;
  /** Gameplay run IDs whose dungeon reward has already been credited. */
  claimedRuns: string[];
  /** Mail IDs credited to this save. */
  claimedMail: string[];
  classBoxOpenings: Record<string, number>;
  treasureChestOpenings: Record<string, number>;
  /** Material inventory. */
  materials: Materials;
  /** Gameplay run IDs whose mining reward has already been credited. */
  claimedMiningRuns: string[];
  worldSeed: number | null;
  townDistricts: string[];
  home: Home;
  /** Highest Crypt level cleared (0 = none). Levels up to this + 1 are unlocked. */
  cryptHighestCleared: number;
  cryptHardCleared: number;
  cryptNightmareCleared: number;
  /** Upgraded skill levels keyed by skill ID (basic skills are always 1; non-basic start at 0 when omitted). */
  skillLevels: Record<string, number>;
  /** Free ranks granted by Admin Mode, which do not refund Skill Points. */
  adminSkillRanks?: Record<string, number>;
  /** True once saves have been migrated to the skill-point system (non-basic skills start at 0, crystals refunded). */
  skillSystemMigrated?: boolean;
  /** True once saves have been migrated to the RO incremental stat-point system (free attribute reset + RO points). */
  roStatSystemMigrated?: boolean;
  /** Raid IDs whose victory reward or defeat deduction has already been committed. */
  claimedRaids: string[];
  /** Unix timestamp (ms) until which Emberstead is safe from raids. */
  raidSafeUntil: number;
  /** Whether automatic Home Raids are disabled by the player. */
  raidsDisabled: boolean;
  /** Whether the in-game FPS counter is shown in the HUD. */
  showFps: boolean;
  /**
   * Render in-between map zooms (125%, 150%, 250%) at the next whole zoom and shrink the canvas,
   * so every art pixel is the same size. Sharper, but draws up to 2.6× the pixels. Off by default.
   */
  crispZoom: boolean;
  /** Sound volumes (0–100) and mute. `effects` covers the world (combat, workers); `music` the background music. */
  sound: SoundSettings;
  /** UI scale multiplier for HUD party cards and skill bar (0.5 to 1.4, default 1). */
  hudScale: number;
  /** Whether the HUD party cards panel is collapsed to a compact pill. */
  hidePartyCards: boolean;
  /** Remaining limited stock per shop troop offer ID. */
  shopStock: Record<string, number>;
  manuals: ActiveManuals;
  /** Number of troops hired from the shop, keyed by offer ID. */
  hiredTroops: Record<string, number>;
  /** Lantern Rite (gacha) counters. */
  gacha: GachaSave;
  /** Troop skins: the ones owned, and the one each class wears. */
  skins: SkinSave;
  /** Active party troop IDs (for gameplay runs). */
  activeParty: string[];
  fieldControls: FieldControlPreferences;
  formationPattern: FormationCell[];
  formationPresets: { name: string; party: string[]; pattern: FormationCell[] }[];
  /** History of completed Home Raids (newest first, capped at 30). */
  raidLogs: RaidLogEntry[];
  /** Lanternhold: which work lot each farmer is assigned to, and goods harvested. */
  town: TownSave;
  /** Monster drop / loot / equipment item quantities keyed by itemId. */
  items: Record<string, number>;
  /** Individual gear copies that rolled 1–3 random options, keyed by `inst:<n>`. */
  equipInstances: Record<string, EquipInstance>;
  /** Equipped item IDs (or `inst:<n>` refs) per troopId and slot. */
  equipped: Record<string, Partial<Record<EquipSlot, string>>>;
  /** Newly acquired equipment item IDs that have not yet been viewed or equipped in Troops > Equipment. */
  unseenEquipUpgrades: string[];
  /** Newly acquired item IDs (or `inst:<n>` refs) not yet inspected, equipped, or used. */
  newItems: string[];
  /** Monotonic acquisition timestamp/sequence per owned item ID or `inst:<n>` ref for newest-first bag sorting. */
  itemAcquiredAt: Record<string, number>;
  /** Custom player/QA stat overrides per equipment item ID. */
  customEquipStats: Record<string, EquipStats>;
  /** Items marked as favorites (protected from selling in Tool Shop). */
  favoriteItems: Record<string, boolean>;
  /** Blacksmith temper levels (0..5) per equipment itemId (+10% stats per level). */
  itemTemper: Record<string, number>;
  /** Blacksmith guaranteed-refine pity progress (0..100) per equipment itemId. */
  temperPity: Record<string, number>;
  weaponEnchants: Record<string, AffixPair>;
  enchantDraft: EnchantDraft | null;
  /** Blacksmith failed-forge pity bonus (%) per recipeId. */
  forgePity: Record<string, number>;
  /** Active Alchemy combat elixir itemId (at most 1). */
  activeElixir: string | null;
  /** Active Alchemy utility tonic itemId (at most 1). */
  activeTonic: string | null;
  /** Highest Rival Guild tier unlocked (1..5). */
  guildWarRank: number;
  /** Cumulative Guild War trophies earned. */
  guildWarTrophies: number;
  /** Guild War IDs whose victory reward has already been claimed. */
  claimedGuildWars: string[];
  /** Current Adventurer Rank (1..9), leveled by Adventurer Rank EXP from Journal quests & achievements. */
  adventurerRank: AdventurerRank;
  /** Cumulative Adventurer Rank EXP earned from claiming Journal tasks, milestones, and achievements. */
  adventurerRankXp: number;
  /** Current Adventurer's Journal main chapter (1..6 in progress; 7 = all 6 chapters completed). */
  journalChapter: number;
  /** Claimed Journal task / milestone / achievement IDs. */
  claimedRankTasks: string[];
  /** Lightweight display titles earned from Journal chapters and achievements. */
  earnedTitles: string[];
  /** Currently displayed title badge (or null). */
  activeTitle: string | null;
  /** True once the beginner spotlight tutorial has been finished or skipped. */
  tutorialCompleted: boolean;
  /** IDs of contextual Ch II / Ch III unlock spotlights already dismissed or completed. */
  seenContextualSpotlights: string[];
  /** Gameplay achievement event flags (excluding Animation QA and Replay). */
  journalFlags: JournalFlags;
  /** Highest Field Stage (0..5) cleared per wild map ID. */
  fieldStagesCleared: Record<string, number>;
  /** Cumulative kills per `${mapId}:${stage}` key. */
  fieldStageKills: Record<string, number>;
  /** Locations the player has visited (e.g. 'town'). */
  visitedLocations: string[];
  /** Daily Bounty Board progress & claims for the current local calendar day. */
  dailyBounties?: DailyBountyState;
  lanternQuests: LanternQuestLog;
  classLegacies: ClassLegacyLog;
}

export interface JournalFlags {
  worldOneScoutMet?: boolean;
  worldOneBriarClue?: boolean;
  worldOneFinalBriefing?: boolean;
  worldOneDefended?: boolean;
  worldOneAldrenDefeated?: boolean;
  worldOneReturned?: boolean;
  elementalAdvantageHit?: boolean;
  workerDelivered?: boolean;
  bossRaidWon?: boolean;
  skillUpgraded?: boolean;
  soldDropInMarket?: boolean;
}

export const GOODS: readonly GoodsId[] = ['redHerb', 'blueHerb', 'woodLog', 'oakLog', 'salmon', 'goldSalmon'];
export interface TownSave {
  /** Rented workers by id, including departed ones that still hold unclaimed materials. */
  workers: Record<string, RentedWorker>;
  /** Next number used for a rented worker's id. */
  workerSeq: number;
  goods: Record<GoodsId, number>;
  /** Unclaimed gathered materials per worker id, waiting for Claim All. */
  pendingGoods: Record<string, Partial<Record<WorkMaterial, number>>>;
  /** Epoch ms when the current unclaimed accumulation began, or null if empty. */
  pendingStartedAtMs: number | null;
  rests: Record<string, WorkerRest>;
  /** True once the free 24-hour starter crew has been granted (when Workers unlocks at Chapter III). */
  starterCrewGranted?: boolean;
  /** Currently active/ready/closed Raid Mining Site instance, or null if none opened. */
  miningSite?: MiningSiteState | null;
}

export function createTownSave(): TownSave {
  return {
    workers: {},
    workerSeq: 1,
    goods: { redHerb: 0, blueHerb: 0, woodLog: 0, oakLog: 0, salmon: 0, goldSalmon: 0 },
    pendingGoods: {},
    pendingStartedAtMs: null,
    rests: {},
    starterCrewGranted: false,
    miningSite: null,
  };
}

/**
 * Grant the free 24-hour starter crew once Workers unlocks (Chapter III+), starting their
 * contract timer at unlock instead of Chapter I save creation.
 */
export function ensureStarterCrew(
  p: Progression,
  nowMs = Date.now(),
): { changed: boolean; state: Progression } {
  if (p.town.starterCrewGranted) return { changed: false, state: p };
  if (!isFeatureUnlocked('workers', p)) return { changed: false, state: p };
  const crew = starterCrew(nowMs);
  const workers = { ...p.town.workers };
  for (const w of crew) {
    if (!workers[w.id]) workers[w.id] = w;
  }
  return {
    changed: true,
    state: {
      ...p,
      town: {
        ...p.town,
        workers,
        workerSeq: Math.max(p.town.workerSeq, crew.length + 1),
        starterCrewGranted: true,
      },
    },
  };
}

/** Assign a worker to a Lanternhold work lot, or rest them there with null. */
export function assignTownFarmer(p: Progression, farmerId: string, lotId: string | null, nowMs = Date.now()): Applied | Rejection {
  const result = assignWorker(p, farmerId, 'town', lotId, nowMs);
  return result.ok ? { ok: true, state: result.state } : { ok: false, reason: result.reason };
}

/** Bank harvested goods from the work lots. */
export function addTownGoods(
  p: Progression, items: Partial<Record<GoodsId, number>>, rests: Record<string, WorkerRest> = {},
): Applied | Rejection {
  const goods = { ...p.town.goods };
  for (const g of GOODS) goods[g] += Math.max(0, Math.floor(items[g] ?? 0));
  return { ok: true, state: { ...p, town: { ...p.town, goods, rests: { ...p.town.rests, ...rests } } } };
}

/** Stage delivered goods per worker into the unclaimed stash until Claim All. */
export function stageTownGoods(
  p: Progression,
  workerItems: Record<string, Partial<Record<WorkMaterial, number>>>,
  rests: Record<string, WorkerRest> = {},
  nowMs = Date.now(),
): Applied | Rejection {
  const pendingGoods: Record<string, Partial<Record<WorkMaterial, number>>> = {};
  for (const [id, map] of Object.entries(p.town.pendingGoods)) {
    pendingGoods[id] = { ...map };
  }
  let addedAny = false;
  for (const [workerId, items] of Object.entries(workerItems)) {
    if (!p.town.workers[workerId]) continue;
    const prev = pendingGoods[workerId] ?? {};
    const next: Partial<Record<WorkMaterial, number>> = { ...prev };
    for (const g of WORK_MATERIALS) {
      const qty = Math.max(0, Math.floor(items[g] ?? 0));
      if (qty > 0) {
        next[g] = (next[g] ?? 0) + qty;
        addedAny = true;
      }
    }
    if (Object.keys(next).length > 0) pendingGoods[workerId] = next;
  }
  const pendingStartedAtMs = p.town.pendingStartedAtMs ?? (addedAny ? nowMs : null);
  const knownRests: Record<string, WorkerRest> = {};
  for (const [id, rest] of Object.entries(rests)) if (p.town.workers[id]) knownRests[id] = rest;
  return {
    ok: true,
    state: {
      ...p,
      town: {
        ...p.town,
        pendingGoods,
        pendingStartedAtMs,
        rests: { ...p.town.rests, ...knownRests },
      },
    },
  };
}

/**
 * Claim all staged worker materials: goods into town storage, crystals into materials.
 * Departed workers are cleared once their materials are claimed.
 */
export function claimAllTownGoods(p: Progression): Applied | Rejection {
  const goods = { ...p.town.goods };
  let cyan = 0;
  let purple = 0;
  let claimed = 0;
  for (const items of Object.values(p.town.pendingGoods)) {
    for (const g of WORK_MATERIALS) {
      const qty = Math.max(0, Math.floor(items[g] ?? 0));
      if (qty <= 0) continue;
      claimed += qty;
      if (g === 'cyanCrystal') cyan += qty;
      else if (g === 'purpleCrystal') purple += qty;
      else goods[g] += qty;
    }
  }
  if (claimed === 0) return { ok: false, reason: 'nothing-to-claim' };
  const workers: Record<string, RentedWorker> = {};
  for (const [id, w] of Object.entries(p.town.workers)) if (!w.departed) workers[id] = w;
  return {
    ok: true,
    state: {
      ...p,
      materials: {
        ...p.materials,
        cyanCrystal: p.materials.cyanCrystal + cyan,
        purpleCrystal: p.materials.purpleCrystal + purple,
      },
      town: {
        ...p.town,
        workers,
        goods,
        pendingGoods: {},
        pendingStartedAtMs: null,
      },
      journalFlags: p.journalFlags?.workerDelivered
        ? p.journalFlags
        : { ...p.journalFlags, workerDelivered: true },
      dailyBounties: bumpDailyBountyState(p.dailyBounties, 'workerClaims', 1),
    },
  };
}

/**
 * Claim only the crystals currently staged in the Mining Site Storage Cart (early claim or post-close),
 * leaving farmers' and fishermen's town goods untouched.
 */
export function claimMiningSiteCrystals(p: Progression): Applied | Rejection {
  let cyan = 0;
  let purple = 0;
  const pendingGoods: Record<string, Partial<Record<WorkMaterial, number>>> = {};
  for (const [workerId, items] of Object.entries(p.town.pendingGoods)) {
    const rest: Partial<Record<WorkMaterial, number>> = {};
    for (const g of WORK_MATERIALS) {
      const qty = Math.max(0, Math.floor(items[g] ?? 0));
      if (qty <= 0) continue;
      if (g === 'cyanCrystal') cyan += qty;
      else if (g === 'purpleCrystal') purple += qty;
      else rest[g] = qty;
    }
    if (Object.keys(rest).length > 0) pendingGoods[workerId] = rest;
  }
  if (cyan + purple === 0) return { ok: false, reason: 'nothing-to-claim' };
  const workers: Record<string, RentedWorker> = {};
  for (const [id, w] of Object.entries(p.town.workers)) {
    if (w.departed && !pendingGoods[id]) continue;
    workers[id] = w;
  }
  const hasPending = Object.keys(pendingGoods).length > 0;
  return {
    ok: true,
    state: {
      ...p,
      materials: {
        ...p.materials,
        cyanCrystal: p.materials.cyanCrystal + cyan,
        purpleCrystal: p.materials.purpleCrystal + purple,
      },
      town: {
        ...p.town,
        workers,
        pendingGoods,
        pendingStartedAtMs: hasPending ? p.town.pendingStartedAtMs : null,
      },
      journalFlags: p.journalFlags?.workerDelivered
        ? p.journalFlags
        : { ...p.journalFlags, workerDelivered: true },
      dailyBounties: bumpDailyBountyState(p.dailyBounties, 'workerClaims', 1),
    },
  };
}

/** Bank monster drop / loot items into the player's bag inventory. */
export function addLootItems(
  p: Progression,
  drops: Record<string, number>,
  opts?: { rollRandomOptions?: boolean; seed?: number },
): Applied<{ newInstanceIds: string[] }> | Rejection {
  const next = { ...p.items };
  const nextInstances = { ...(p.equipInstances ?? {}) };
  const newInstanceIds: string[] = [];
  let added = false;
  let rng = (opts?.seed ?? hashSeed(Object.keys(nextInstances).length, Object.keys(drops).join(','))) >>> 0;

  for (const [id, rawQty] of Object.entries(drops)) {
    const qty = Math.max(0, Math.floor(rawQty));
    if (qty <= 0) continue;
    const def = opts?.rollRandomOptions ? EQUIPMENT_BY_ID[id] : undefined;
    if (def && isRandomOptionEligible(def)) {
      for (let i = 0; i < qty; i++) {
        const rolled = rollRandomOptionsForItem(def, rng);
        rng = rolled.rngState;
        if (rolled.options.length > 0) {
          const instId = nextEquipInstanceId(nextInstances);
          nextInstances[instId] = { id: instId, itemId: id, options: rolled.options };
          newInstanceIds.push(instId);
        } else {
          next[id] = (next[id] ?? 0) + 1;
        }
      }
    } else {
      next[id] = (next[id] ?? 0) + qty;
    }
    added = true;
  }
  if (!added) return { ok: false, reason: 'nothing-to-add' };
  return {
    ok: true,
    newInstanceIds,
    state: {
      ...p,
      items: next,
      equipInstances: newInstanceIds.length > 0 ? nextInstances : (p.equipInstances ?? {}),
    },
  };
}

function normalizeTownSave(raw: unknown, nowMs = Date.now()): TownSave {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<TownSave> & {
    assignments?: Record<string, unknown>;
    workerBonuses?: Record<string, { yieldPct?: unknown; speedPct?: unknown }>;
  };
  const base = createTownSave();
  base.miningSite = normalizeMiningSite(r.miningSite);
  if (r.workers && typeof r.workers === 'object') {
    base.workers = {};
    for (const rawWorker of Object.values(r.workers)) {
      const w = normalizeWorker(rawWorker, nowMs);
      if (w) base.workers[w.id] = w;
    }
    base.workerSeq = Math.max(nonNegInt(r.workerSeq, 0), Object.keys(base.workers).length + 1);
    base.starterCrewGranted = typeof r.starterCrewGranted === 'boolean'
      ? r.starterCrewGranted
      : Object.keys(base.workers).length > 0;
  } else if (r.assignments && typeof r.assignments === 'object') {
    // Older saves had three permanent workers: keep them as starter contracts on their lots.
    const crew = starterCrew(nowMs);
    base.workers = Object.fromEntries(crew.map((w) => [w.id, w]));
    base.workerSeq = crew.length + 1;
    base.starterCrewGranted = true;
    for (const w of Object.values(base.workers)) {
      const lot = r.assignments[w.id];
      if (lot === null) {
        base.workers[w.id] = { ...w, siteId: null };
      } else if (typeof lot === 'string' && WORK_LOTS.some((l) => l.id === lot)) {
        const assigned = assignWorker({ ...base, marks: 0, cryptHighestCleared: 0, journalChapter: 3, town: base }, w.id, 'town', lot, nowMs);
        if (assigned.ok) base.workers = assigned.state.town.workers;
      }
    }
  }
  for (const id of Object.keys(base.workers)) {
    const rest = r.rests?.[id];
    if (rest && Number.isSafeInteger(rest.startedAtMs) && Number.isSafeInteger(rest.endsAtMs) && rest.startedAtMs >= 0) {
      const duration = rest.endsAtMs - rest.startedAtMs;
      if (duration >= WORK_RULES.restMinMs && duration <= WORK_RULES.restMaxMs) base.rests[id] = rest;
    }
  }
  for (const g of GOODS) base.goods[g] = nonNegInt(r.goods?.[g], 0);
  if (r.pendingGoods && typeof r.pendingGoods === 'object') {
    for (const id of Object.keys(base.workers)) {
      const rawWorker = r.pendingGoods[id];
      if (!rawWorker || typeof rawWorker !== 'object') continue;
      const clean: Partial<Record<WorkMaterial, number>> = {};
      for (const g of WORK_MATERIALS) {
        const qty = nonNegInt(rawWorker[g], 0);
        if (qty > 0) clean[g] = qty;
      }
      if (Object.keys(clean).length > 0) base.pendingGoods[id] = clean;
    }
  }
  // A departed worker with nothing left to claim is gone.
  for (const [id, w] of Object.entries(base.workers)) if (w.departed && !base.pendingGoods[id]) delete base.workers[id];
  const hasPending = Object.keys(base.pendingGoods).length > 0;
  if (hasPending && typeof r.pendingStartedAtMs === 'number' && Number.isFinite(r.pendingStartedAtMs) && r.pendingStartedAtMs > 0) {
    base.pendingStartedAtMs = r.pendingStartedAtMs;
  } else {
    base.pendingStartedAtMs = null;
  }
  return base;
}

export interface RaidLogEntry {
  id: string;
  timestamp: number;
  kind: 'monster' | 'rival';
  title: string;
  outcome: 'victory' | 'defeat';
  marksDelta: number;
  cyanDelta: number;
  purpleDelta: number;
  defendersStanding: number;
  defendersTotal: number;
  raidersDefeated: number;
  raidersTotal: number;
}

export interface RaidLogMeta {
  timestamp: number;
  kind: 'monster' | 'rival';
  title: string;
  defendersStanding: number;
  defendersTotal: number;
  raidersDefeated: number;
  raidersTotal: number;
}

export interface Materials { cyanCrystal: number; purpleCrystal: number }

/** Provisional balance defaults from COMBAT_AND_UI.md. */
export const DUNGEON_REWARD_MARKS = CRYPT_MARKS_PER_CLEAR;
export const DEFAULT_PLAYER_NAME = 'Xynezak';
export const POINTS_PER_LEVEL = 1;
export const MAX_BASE_ATTRIBUTE = 99;
export const SKILL_POINTS_PER_LEVEL = 1;
export const SKILL_RESPEC_COST = 250;

/** RO-style stat points earned upon reaching `newLevel` (Lv 2 → 3, Lv 5 → 4, Lv 10 → 5, ...). */
export function statPointsForLevelUp(newLevel: number): number {
  const lv = Math.floor(newLevel);
  if (lv < 2) return 0;
  return Math.floor(lv / 5) + 3;
}

/** Total stat points a troop has earned cumulatively by `level` under the RO curve. */
export function totalStatPointsForLevel(level: number): number {
  const lv = Math.max(1, Math.floor(level));
  let total = 0;
  for (let l = 2; l <= lv; l++) total += statPointsForLevelUp(l);
  return total;
}

/** RO-style stat point cost to raise an attribute from `currentBase` to `currentBase + 1`. */
export function attributePointCost(currentBase: number): number {
  const base = Math.max(0, Math.floor(currentBase));
  if (base >= MAX_BASE_ATTRIBUTE) return Infinity;
  return Math.floor(base / 10) + 2;
}

/** Total stat points required to raise an attribute from `currentBase` by `amount` points. */
export function attributeAllocationCost(currentBase: number, amount: number): number {
  if (!Number.isSafeInteger(amount) || amount < 0) return Infinity;
  const base = Math.max(0, Math.floor(currentBase));
  if (base + amount > MAX_BASE_ATTRIBUTE) return Infinity;
  let cost = 0;
  for (let i = 0; i < amount; i++) cost += attributePointCost(base + i);
  return cost;
}

/** Crypt levels (Dungeon_progression.md). Kept here so saves validate without the catalog. */
export const CRYPT_LEVELS = LEVEL_COUNT;

export function xpToNext(level: number): number {
  return Math.round(100 * Math.pow(Math.max(1, level), 1.6));
}

function canonicalSavedSkillId(id: string): string {
  if (id === LEGACY_LEAD_HAIL) return DEATH_CAROUSEL;
  if (id === LEGACY_SAMURAI_WILL) return PETAL_TEMPEST;
  if (id === LEGACY_RADIANT_BOLT) return BLESSING_ID;
  if (id === LEGACY_ACID_JUGGLING) return CATASTROPHIC_REACTION;
  if (id === LEGACY_GRIMS_REAPER) return LAST_REAPING;
  if (id === LEGACY_FINAL_FIST) return HEAVEN_SHATTERING_FIST;
  if (id === LEGACY_SONIC_SLASH) return THOUSAND_CUTS;
  if (id === LEGACY_POWER_SWING) return RUNAWAY_FORTUNE;
  if (id === LEGACY_SHARPSHOOT) return GALE_PRISM_BARRAGE;
  if (id === LEGACY_THOUSANDFOLD) return STARPOINT_CONSTELLATION;
  if (id === LEGACY_SHURIKEN_OVERTHROW) return PHANTOM_CLONE_AMBUSH;
  if (id === LEGACY_DRAGON_DASH) return TWIN_BREATH_CATACLYSM;
  if (id === LEGACY_RENOVATIO) return SERAPHIM_SANCTUARY;
  if (id === LEGACY_GARDEN_OF_EDEN) return BRIAR_THORN_MAELSTROM;
  if (id === LEGACY_DEVOTION) return GRAND_CROSS_CATHEDRAL;
  if (id === LEGACY_ARCANE_BARRIER) return RUNIC_CONVERGENCE;
  if (id === LEGACY_ARMY_OF_THE_DEAD || id === LEGACY_SOVEREIGN_OSSUARY || id === LEGACY_ETERNAL_DAMNATION) return ABYSSAL_DAMNATION;
  if (id === LEGACY_ABSOLUTE_ZERO || id === LEGACY_ETERNAL_GLACIER) return GLACIAL_CATACLYSM;
  if (id === LEGACY_SWORD_SPIN) return TRINITY_SEVERANCE;
  if (id === LEGACY_THUNDERSTORM) return HEAVENS_WRATH;
  if (id === LEGACY_KUNAI_BARRAGE) return SHADOW_CLONE_TECHNIQUE;
  if (id === LEGACY_SHURIKEN_SPARKS) return THUNDER_SEAL;
  if (id === LEGACY_GRAND_SLAM) return METEOR_KNUCKLE;
  if (id === LEGACY_IRON_GUARD) return IRON_REVERSAL;
  if (id === LEGACY_CHARGING_WAVE) return COMET_DRIVE;
  if (id === LEGACY_DIVINE_RETRIBUTION) return GUARDIANS_COVENANT;
  if (id === LEGACY_SHIELD_SLAM) return AEGIS_REPRISAL;
  if (id === LEGACY_CONSECRATED_GROUND) return SANCTIFIED_BASTION;
  if (id === LEGACY_BULLET_RAIN) return TRIGGER_RUSH;
  if (id === LEGACY_ARMOR_PIERCING_ROUND) return DEADEYE_CANNON;
  if (id === LEGACY_SOUL_CURSE) return WITHERING_BRAND;
  if (id === LEGACY_GRAVE_ERUPTION) return GRAVEBIND_FIELD;
  if (id === LEGACY_UNDEAD_EMPOWERMENT) return SOULBOUND_LEGION;
  if (id === LEGACY_PIERCING_SHOT) return HORIZON_PIERCER;
  if (id === LEGACY_VOLLEY) return SKYFALL_ARROWSTORM;
  if (id === LEGACY_PINNING_SHOT) return PREDATORS_TETHER;
  if (id === LEGACY_LANTERN_FLARE) return LANTERN_BULWARK;
  if (id === LEGACY_SWEEPING_CUT) return OATHBLADE_FLURRY;
  if (id === LEGACY_YOUMUUS_STRIKE) return STILLWATER_DRAW;
  if (id === LEGACY_LULLABY) return TEMPO_BREAK;
  return id;
}

export function createTroopProgress(
  seed?: Partial<TroopProgress>,
): TroopProgress {
  const attributes: Record<Attribute, number> = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };
  if (seed?.attributes) {
    for (const a of ATTRIBUTES) attributes[a] = Math.min(MAX_BASE_ATTRIBUTE, nonNegInt(seed.attributes[a], 0));
  }
  const level = Math.max(1, nonNegInt(seed?.level, 1));
  const rawSlots = Array.isArray(seed?.activeSkillSlots) ? seed.activeSkillSlots : [];
  const activeSkillSlots: (string | null)[] = Array.from({ length: MAX_ACTIVE_SKILL_SLOTS }, (_, i) => {
    const val = rawSlots[i];
    return typeof val === 'string' && val.length > 0 ? canonicalSavedSkillId(val) : null;
  });
  return {
    level,
    xp: nonNegInt(seed?.xp, 0),
    unspentPoints: nonNegInt(seed?.unspentPoints, 0),
    unspentSkillPoints: nonNegInt(seed?.unspentSkillPoints, 1),
    attributes,
    activeSkillSlots,
  };
}

function createAllTroopProgress(seed?: Partial<TroopProgress>): Record<string, TroopProgress> {
  const out: Record<string, TroopProgress> = {};
  for (const id of Object.keys(CHARACTERS)) {
    out[id] = createTroopProgress(seed);
  }
  return out;
}

export function getTroopProgress(p: Progression, troopId: string = DEFAULT_TROOP_ID): TroopProgress {
  return p.troopProgress?.[troopId] ?? createTroopProgress({
    level: p.level,
    xp: p.xp,
    unspentPoints: p.unspentPoints,
    attributes: p.attributes,
  });
}

/** Troop ids whose character level increased between two progression snapshots. */
export function leveledUpTroopIds(prev: Progression, next: Progression): string[] {
  const ids = new Set<string>([
    ...Object.keys(prev.troopProgress ?? {}),
    ...Object.keys(next.troopProgress ?? {}),
  ]);
  const out: string[] = [];
  for (const id of ids) {
    if (getTroopProgress(next, id).level > getTroopProgress(prev, id).level) out.push(id);
  }
  if (out.length === 0 && next.level > prev.level) out.push(DEFAULT_TROOP_ID);
  return out;
}

export function createProgression(): Progression {
  return {
    version: 1,
    onboarded: false,
    starterHeroId: null,
    playerName: DEFAULT_PLAYER_NAME,
    playerUid: String(Math.floor(100000 + Math.random() * 900000)),
    marks: 0,
    gold: 0,
    level: 1,
    xp: 0,
    unspentPoints: 0,
    attributes: { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 },
    troopProgress: createAllTroopProgress(),
    claimedRuns: [],
    claimedMail: [],
    classBoxOpenings: {},
    treasureChestOpenings: {},
    materials: { cyanCrystal: 0, purpleCrystal: 0 },
    claimedMiningRuns: [],
    worldSeed: null,
    townDistricts: [],
    home: createHome(),
    cryptHighestCleared: 0,
    cryptHardCleared: 0,
    cryptNightmareCleared: 0,
    skillLevels: {},
    skillSystemMigrated: true,
    roStatSystemMigrated: true,
    claimedRaids: [],
    guildWarRank: 1,
    guildWarTrophies: 0,
    claimedGuildWars: [],
    raidSafeUntil: 0,
    raidsDisabled: false,
    showFps: true,
    crispZoom: false,
    sound: { ...DEFAULT_SOUND },
    hudScale: 1,
    hidePartyCards: false,
    shopStock: {},
    manuals: {},
    hiredTroops: {},
    gacha: { pity: 0, skinPity: 0, shards: 0, summons: 0 },
    skins: { owned: [], equipped: {} },
    activeParty: [...DEFAULT_ACTIVE_PARTY],
    fieldControls: fieldPreferences('hybrid'),
    formationPattern: fitFormationPattern(undefined, DEFAULT_ACTIVE_PARTY.length - 1),
    formationPresets: [],
    raidLogs: [],
    town: createTownSave(),
    items: { ...STARTER_EQUIPMENT_BAG },
    equipInstances: {},
    equipped: {},
    unseenEquipUpgrades: [],
    newItems: [],
    itemAcquiredAt: {},
    customEquipStats: {},
    favoriteItems: {},
    itemTemper: {},
    temperPity: {},
    weaponEnchants: {},
    enchantDraft: null,
    monsterAlbum: createMonsterAlbum(),
    monsterCodex: createMonsterCodex(),
    forgePity: {},
    activeElixir: null,
    activeTonic: null,
    adventurerRank: 1,
    adventurerRankXp: 0,
    journalChapter: 1,
    claimedRankTasks: [],
    earnedTitles: [],
    activeTitle: null,
    tutorialCompleted: false,
    seenContextualSpotlights: [],
    journalFlags: {},
    fieldStagesCleared: {},
    fieldStageKills: {},
    visitedLocations: [],
    rosterOwnershipV2: false,
    dailyBounties: { dateKey: '', progress: {}, claimedIds: [] },
    lanternQuests: {},
    classLegacies: {},
  };
}

export type Rejection = { ok: false; reason: string };

export function acceptLanternQuest(p: Progression, id: string, npc: LanternQuestNpc): Applied | Rejection {
  const quest = LANTERN_QUESTS.find((def) => def.id === id && def.npc === npc);
  if (!quest) return { ok: false, reason: 'wrong-quest-giver' };
  if (evaluateLanternQuest(p, quest).status !== 'available') return { ok: false, reason: 'quest-unavailable' };
  return { ok: true, state: { ...p, lanternQuests: { ...p.lanternQuests, [id]: { kills: 0, claimed: false } } } };
}

export function recordLanternQuestHunt(
  p: Progression, map: WildMapId, stage: FieldStage, killsByKind: Partial<Record<MonsterKind, number>>,
): Progression {
  let next = p;
  for (const { id, objective } of LANTERN_QUESTS) {
    if (objective.kind !== 'hunt' || objective.map !== map || !objective.stages.includes(stage)) continue;
    const entry = p.lanternQuests[id];
    const count = killsByKind[objective.monster] ?? 0;
    if (!entry || entry.claimed || entry.kills >= objective.target || !Number.isSafeInteger(count) || count < 1) continue;
    const kills = Math.min(entry.kills + count, objective.target);
    next = { ...next, lanternQuests: { ...next.lanternQuests, [id]: { ...entry, kills } } };
  }
  return next;
}

export function claimLanternQuest(
  p: Progression, id: string, npc: LanternQuestNpc, choice?: LanternQuestRewardChoice,
): Applied | Rejection {
  const quest = LANTERN_QUESTS.find((def) => def.id === id && def.npc === npc);
  if (!quest) return { ok: false, reason: 'wrong-quest-giver' };
  const { status, marks } = evaluateLanternQuest(p, quest);
  if (status !== 'ready') return { ok: false, reason: status === 'claimed' ? 'already-claimed' : 'quest-not-ready' };
  if (quest.reward.choice && choice !== 'equipment' && choice !== 'crystals') {
    return { ok: false, reason: 'quest-reward-choice-required' };
  }

  const goods = { ...p.town.goods };
  const materials = { ...p.materials };
  if (quest.objective.kind === 'delivery') {
    for (const { id: materialId, target } of quest.objective.goods) {
      if (materialId === 'cyanCrystal' || materialId === 'purpleCrystal') materials[materialId] -= target;
      else goods[materialId] -= target;
    }
  }
  materials.cyanCrystal += quest.reward.cyan ?? 0;
  if (choice === 'crystals') materials.purpleCrystal += quest.reward.choice?.purple ?? 0;
  let next: Progression = {
    ...p,
    marks: p.marks + marks,
    materials,
    town: { ...p.town, goods },
    lanternQuests: { ...p.lanternQuests, [id]: { ...p.lanternQuests[id], claimed: true } },
  };
  const equipment = quest.reward.equipment ?? (choice === 'equipment' ? quest.reward.choice?.equipment : undefined);
  const item = equipment ?? quest.reward.item;
  if (item) {
    const loot = addLootItems(next, { [item]: 1 });
    if (!loot.ok) return loot;
    next = loot.state;
    if (equipment) {
      const marked = markUnseenEquipUpgrades(next, [equipment]);
      if (marked.ok) next = marked.state;
    }
  }
  return { ok: true, state: next };
}

export interface GachaSave {
  /** Class-banner summons since the last Sworn Hero or better. */
  pity: number;
  /** Skin-banner summons since the last Sworn Hero or better. */
  skinPity: number;
  /** Soul Shards from summons of classes already recruited. */
  shards: number;
  /** Lifetime summons. */
  summons: number;
}

export interface SkinSave {
  owned: string[];
  /** Class id → skin id it wears. */
  equipped: Record<string, string>;
}

/** Put on a skin the player owns (or `null` for the class's own look). */
export function equipSkin(p: Progression, classId: string, skinId: string | null): Applied | Rejection {
  const equipped = { ...p.skins.equipped };
  if (skinId === null) delete equipped[classId];
  else {
    if (!p.skins.owned.includes(skinId)) return { ok: false, reason: 'skin-not-owned' };
    equipped[classId] = skinId;
  }
  return { ok: true, state: { ...p, skins: { ...p.skins, equipped } } };
}
export type Applied<T = object> = { ok: true; state: Progression } & T;

export function buyTownDistrict(p: Progression, id: string): Applied | Rejection {
  const district = DISTRICTS.find((d) => d.id === id);
  if (!district) return { ok: false, reason: 'unknown-district' };
  if (isOpen(district, p.townDistricts)) return { ok: false, reason: 'already-owned' };
  if (!canExpand(district, p.townDistricts)) return { ok: false, reason: 'district-not-adjacent' };
  if (p.marks < district.price) return { ok: false, reason: 'insufficient-marks' };
  return {
    ok: true,
    state: { ...p, marks: p.marks - district.price, townDistricts: [...p.townDistricts, id] },
  };
}

/** Credit a completed gameplay dungeon once per run ID. XP is left untouched. */
export function claimDungeonReward(
  p: Progression, runId: string, marks: number = DUNGEON_REWARD_MARKS,
): Applied<{ marks: number }> | Rejection {
  if (p.claimedRuns.includes(runId)) return { ok: false, reason: 'already-claimed' };
  return {
    ok: true,
    marks,
    state: { ...p, marks: p.marks + marks, claimedRuns: [...p.claimedRuns, runId] },
  };
}

/** Credit a finished mining run's crystals once per run ID, together with its claim. */
/**
 * Credit a level clear: Grave Marks, the run claim, and the Crypt unlock together.
 * A repeated claim for the same run is refused. Rerunning a lower level never lowers the
 * highest clear.
 */
export function claimLevelClear(
  p: Progression, runId: string, level: number, marks: number = DUNGEON_REWARD_MARKS,
): Applied<{ marks: number; unlocked: number | null }> | Rejection {
  return claimDungeonClear(p, runId, 'Normal', level, { marks, items: {} });
}

export function claimDungeonClear(
  p: Progression, runId: string, difficulty: Difficulty, level: number, loot: DungeonLoot,
): Applied<{ marks: number; unlocked: number | null }> | Rejection {
  if (!Number.isInteger(level) || level < 1 || level > CRYPT_LEVELS) return { ok: false, reason: 'unknown-level' };
  if (p.claimedRuns.includes(runId)) return { ok: false, reason: 'already-claimed' };
  if (cryptFloorStatus(p, difficulty, level) === 'locked') return { ok: false, reason: 'locked' };
  const previous = highestCryptClear(p, difficulty);
  const highest = Math.max(previous, level);
  let lanternQuests = p.lanternQuests;
  for (const { id, objective } of difficulty === 'Normal' ? LANTERN_QUESTS : []) {
    if (objective.kind !== 'delivery' || objective.cryptLevel !== level) continue;
    const entry = lanternQuests[id];
    if (!entry || entry.claimed || entry.cryptCleared) continue;
    lanternQuests = { ...lanternQuests, [id]: { ...entry, cryptCleared: true } };
  }
  const { cyanCrystal = 0, purpleCrystal = 0, ...items } = loot.items;
  const added = addLootItems(p, items);
  const marks = loot.marks;
  return {
    ok: true,
    marks,
    unlocked: highest > previous && highest < CRYPT_LEVELS ? highest + 1 : null,
    state: {
      ...(added.ok ? added.state : p),
      marks: p.marks + marks,
      materials: {
        cyanCrystal: p.materials.cyanCrystal + cyanCrystal,
        purpleCrystal: p.materials.purpleCrystal + purpleCrystal,
      },
      claimedRuns: [...p.claimedRuns, runId],
      cryptHighestCleared: difficulty === 'Normal' ? highest : p.cryptHighestCleared,
      cryptHardCleared: difficulty === 'Hard' ? highest : p.cryptHardCleared,
      cryptNightmareCleared: difficulty === 'Nightmare' ? highest : p.cryptNightmareCleared,
      dailyBounties: bumpDailyBountyState(p.dailyBounties, 'cryptClears', 1),
      lanternQuests,
    },
  };
}

export function claimMiningReward(
  p: Progression, runId: string, crystals: { cyan: number; purple: number },
): Applied<{ crystals: { cyan: number; purple: number } }> | Rejection {
  if (p.claimedMiningRuns.includes(runId)) return { ok: false, reason: 'already-claimed' };
  return {
    ok: true,
    crystals: { ...crystals },
    state: {
      ...p,
      materials: {
        cyanCrystal: p.materials.cyanCrystal + crystals.cyan,
        purpleCrystal: p.materials.purpleCrystal + crystals.purple,
      },
      claimedMiningRuns: [...p.claimedMiningRuns, runId],
      dailyBounties: bumpDailyBountyState(p.dailyBounties, 'miningRuns', 1),
    },
  };
}

export interface BossRaidReward {
  marks: number;
  cyan: number;
  purple: number;
  items: Record<string, number>;
}

/**
 * Commit a Boss Raid victory's item-shower rewards once per runId.
 * Prevents duplicate claims on reload or retry.
 */
export function claimBossRaidReward(
  p: Progression,
  runId: string,
  reward: BossRaidReward,
): Applied<BossRaidReward> | Rejection {
  if (p.claimedRuns.includes(runId)) return { ok: false, reason: 'already-claimed' };
  const nextItems = { ...p.items };
  const nextInstances = { ...(p.equipInstances ?? {}) };
  let rng = hashSeed(runId, Object.keys(nextInstances).length);
  for (const [id, rawQty] of Object.entries(reward.items)) {
    const qty = Math.floor(rawQty);
    if (qty <= 0) continue;
    const def = EQUIPMENT_BY_ID[id];
    if (def && isRandomOptionEligible(def)) {
      for (let i = 0; i < qty; i++) {
        const rolled = rollRandomOptionsForItem(def, rng);
        rng = rolled.rngState;
        if (rolled.options.length > 0) {
          const instId = nextEquipInstanceId(nextInstances);
          nextInstances[instId] = { id: instId, itemId: id, options: rolled.options };
        } else {
          nextItems[id] = (nextItems[id] ?? 0) + 1;
        }
      }
    } else {
      nextItems[id] = (nextItems[id] ?? 0) + qty;
    }
  }
  const marks = Math.max(0, Math.floor(reward.marks));
  const cyan = Math.max(0, Math.floor(reward.cyan));
  const purple = Math.max(0, Math.floor(reward.purple));
  return {
    ok: true,
    marks,
    cyan,
    purple,
    items: { ...reward.items },
    state: {
      ...p,
      marks: p.marks + marks,
      materials: {
        cyanCrystal: p.materials.cyanCrystal + cyan,
        purpleCrystal: p.materials.purpleCrystal + purple,
      },
      items: nextItems,
      equipInstances: nextInstances,
      claimedRuns: [...p.claimedRuns, runId],
      journalFlags: p.journalFlags?.bossRaidWon
        ? p.journalFlags
        : { ...p.journalFlags, bossRaidWon: true },
      dailyBounties: bumpDailyBountyState(p.dailyBounties, 'bossRaidWins', 1),
    },
  };
}

export interface RaidOutcomeDelta {
  outcome: 'victory' | 'defeat';
  marksDelta: number;
  cyanDelta: number;
  purpleDelta: number;
  raidSafeUntil: number;
}

/**
 * Commit a finished Home Raid's reward (victory) or plunder deduction (defeat)
 * along with the raid-safe cooldown timestamp, once per raid ID.
 */
export function claimRaidOutcome(
  p: Progression,
  raidId: string,
  outcome: 'victory' | 'defeat',
  reward: { marks: number; cyan: number; purple: number },
  plunder: { marks: number; cyan: number; purple: number },
  raidSafeUntil: number,
  meta?: RaidLogMeta,
): Applied<RaidOutcomeDelta> | Rejection {
  if (p.claimedRaids.includes(raidId)) return { ok: false, reason: 'already-claimed' };
  const safeUntil = Math.max(p.raidSafeUntil, Math.max(0, Math.floor(raidSafeUntil)));
  const appendLog = (marksDelta: number, cyanDelta: number, purpleDelta: number): RaidLogEntry[] => {
    if (!meta) return p.raidLogs;
    const entry: RaidLogEntry = {
      id: raidId,
      timestamp: Math.max(0, Math.floor(meta.timestamp)),
      kind: meta.kind,
      title: meta.title,
      outcome,
      marksDelta,
      cyanDelta,
      purpleDelta,
      defendersStanding: meta.defendersStanding,
      defendersTotal: meta.defendersTotal,
      raidersDefeated: meta.raidersDefeated,
      raidersTotal: meta.raidersTotal,
    };
    return [entry, ...p.raidLogs].slice(0, 30);
  };
  if (outcome === 'victory') {
    const marksDelta = Math.max(0, Math.floor(reward.marks));
    const cyanDelta = Math.max(0, Math.floor(reward.cyan));
    const purpleDelta = Math.max(0, Math.floor(reward.purple));
    return {
      ok: true,
      outcome,
      marksDelta,
      cyanDelta,
      purpleDelta,
      raidSafeUntil: safeUntil,
      state: {
        ...p,
        marks: p.marks + marksDelta,
        materials: {
          cyanCrystal: p.materials.cyanCrystal + cyanDelta,
          purpleCrystal: p.materials.purpleCrystal + purpleDelta,
        },
        claimedRaids: [...p.claimedRaids, raidId],
        raidSafeUntil: safeUntil,
        raidLogs: appendLog(marksDelta, cyanDelta, purpleDelta),
      },
    };
  }
  const marksLost = Math.min(p.marks, Math.max(0, Math.floor(plunder.marks)));
  const cyanLost = Math.min(p.materials.cyanCrystal, Math.max(0, Math.floor(plunder.cyan)));
  const purpleLost = Math.min(p.materials.purpleCrystal, Math.max(0, Math.floor(plunder.purple)));
  const marksDelta = marksLost ? -marksLost : 0;
  const cyanDelta = cyanLost ? -cyanLost : 0;
  const purpleDelta = purpleLost ? -purpleLost : 0;
  return {
    ok: true,
    outcome,
    marksDelta,
    cyanDelta,
    purpleDelta,
    raidSafeUntil: safeUntil,
    state: {
      ...p,
      marks: p.marks - marksLost,
      materials: {
        cyanCrystal: p.materials.cyanCrystal - cyanLost,
        purpleCrystal: p.materials.purpleCrystal - purpleLost,
      },
      claimedRaids: [...p.claimedRaids, raidId],
      raidSafeUntil: safeUntil,
      raidLogs: appendLog(marksDelta, cyanDelta, purpleDelta),
    },
  };
}

/** Add XP to one character, resolving every level-up it causes and keeping the overflow. */
export function addXp(
  p: Progression,
  amount: number,
  troopId: string = DEFAULT_TROOP_ID,
): { state: Progression; levelsGained: number } {
  const cur = getTroopProgress(p, troopId);
  let { level, xp, unspentPoints, unspentSkillPoints } = cur;
  xp += Math.max(0, Math.floor(amount));
  let levelsGained = 0;
  while (xp >= xpToNext(level)) {
    xp -= xpToNext(level);
    level++;
    unspentPoints += statPointsForLevelUp(level);
    unspentSkillPoints += SKILL_POINTS_PER_LEVEL;
    levelsGained++;
  }
  const nextTroop: TroopProgress = { ...cur, level, xp, unspentPoints, unspentSkillPoints };
  const nextProgress = { ...p.troopProgress, [troopId]: nextTroop };
  const syncLegacy = troopId === DEFAULT_TROOP_ID
    ? { level, xp, unspentPoints, attributes: nextTroop.attributes }
    : {};
  return {
    state: { ...p, ...syncLegacy, troopProgress: nextProgress },
    levelsGained,
  };
}

/** Award combat XP to every unique character in `troopIds` (active party). */
export function addPartyCombatXp(
  p: Progression,
  troopIds: readonly string[],
  xpPerTroop: number,
): { state: Progression; leveledUp: string[] } {
  const xp = Math.max(0, Math.floor(xpPerTroop));
  if (xp <= 0 || troopIds.length === 0) return { state: p, leveledUp: [] };
  let state = p;
  const leveledUp: string[] = [];
  const seen = new Set<string>();
  for (const id of troopIds) {
    if (seen.has(id) || !(id in CHARACTERS)) continue;
    seen.add(id);
    const res = addXp(state, xp, id);
    state = res.state;
    if (res.levelsGained > 0) leveledUp.push(id);
  }
  return { state, leveledUp };
}

/** Award per-character XP from a troopId -> XP map (ignoring unknown troops and non-positive amounts). */
export function addTroopXpMap(
  p: Progression,
  xpByTroop: Readonly<Record<string, number>>,
): { state: Progression; leveledUp: string[] } {
  let state = p;
  const leveledUp: string[] = [];
  for (const [id, rawXp] of Object.entries(xpByTroop)) {
    if (!(id in CHARACTERS)) continue;
    const xp = Math.max(0, Math.floor(rawXp));
    if (xp <= 0) continue;
    const res = addXp(state, xp, id);
    state = res.state;
    if (res.levelsGained > 0) leveledUp.push(id);
  }
  return { state, leveledUp };
}

export type AttributeAllocation = Partial<Record<Attribute, number>>;

/** Invest the entire allocation in one progression transaction. */
export function spendAttributes(
  p: Progression,
  allocation: AttributeAllocation,
  troopId: string = DEFAULT_TROOP_ID,
): Applied | Rejection {
  if (!Object.prototype.hasOwnProperty.call(CHARACTERS, troopId)) return { ok: false, reason: 'unknown-troop' };
  const cur = getTroopProgress(p, troopId);
  const nextAttrs = { ...cur.attributes };
  let totalCost = 0;
  let totalLevels = 0;
  for (const [key, amount] of Object.entries(allocation)) {
    const attr = key as Attribute;
    if (!ATTRIBUTES.includes(attr)) return { ok: false, reason: 'unknown-attribute' };
    if (!Number.isSafeInteger(amount) || amount < 0) return { ok: false, reason: 'invalid-amount' };
    if (amount === 0) continue;
    if (cur.attributes[attr] + amount > MAX_BASE_ATTRIBUTE) return { ok: false, reason: 'max-attribute' };
    const cost = attributeAllocationCost(cur.attributes[attr], amount);
    if (cost > cur.unspentPoints - totalCost) return { ok: false, reason: 'no-points' };
    totalCost += cost;
    totalLevels += amount;
    nextAttrs[attr] += amount;
  }
  if (totalLevels === 0) return { ok: false, reason: 'no-allocation' };
  const nextTroop: TroopProgress = { ...cur, unspentPoints: cur.unspentPoints - totalCost, attributes: nextAttrs };
  const syncLegacy = troopId === DEFAULT_TROOP_ID
    ? { unspentPoints: nextTroop.unspentPoints, attributes: nextAttrs }
    : {};
  return {
    ok: true,
    state: {
      ...p,
      ...syncLegacy,
      troopProgress: { ...p.troopProgress, [troopId]: nextTroop },
    },
  };
}

export function spendPoint(p: Progression, attr: Attribute, troopId?: string): Applied | Rejection {
  return spendAttributes(p, { [attr]: 1 }, troopId);
}

export const HUD_SCALE_MIN = 0.5;
export const HUD_SCALE_MAX = 1.4;
export const HUD_SCALE_DEFAULT = 1;

export function clampHudScale(scale: number): number {
  if (typeof scale !== 'number' || !Number.isFinite(scale)) return HUD_SCALE_DEFAULT;
  const clamped = Math.min(HUD_SCALE_MAX, Math.max(HUD_SCALE_MIN, scale));
  return Math.round(clamped * 100) / 100;
}

/** Enable or disable automatic Home Raids. */
export function setRaidsDisabled(p: Progression, disabled: boolean): Applied {
  return { ok: true, state: { ...p, raidsDisabled: disabled } };
}

/** Toggle sharp pixels at in-between map zooms (costs frame rate). */
export function setCrispZoom(p: Progression, crisp: boolean): Applied {
  return { ok: true, state: { ...p, crispZoom: crisp } };
}

/** Show or hide the in-game FPS counter. */
export interface SoundSettings { master: number; effects: number; music: number; ui: number; muted: boolean }
export const DEFAULT_SOUND: SoundSettings = { master: 80, effects: 100, music: 60, ui: 70, muted: false };

function normalizeSound(raw: unknown): SoundSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof SoundSettings, unknown>>;
  const vol = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : d);
  return {
    master: vol(r.master, DEFAULT_SOUND.master),
    effects: vol(r.effects, DEFAULT_SOUND.effects),
    music: vol(r.music, DEFAULT_SOUND.music),
    ui: vol(r.ui, DEFAULT_SOUND.ui),
    muted: Boolean(r.muted),
  };
}

export function setSound(p: Progression, patch: Partial<SoundSettings>): Applied {
  return { ok: true, state: { ...p, sound: normalizeSound({ ...p.sound, ...patch }) } };
}

export function setShowFps(p: Progression, show: boolean): Applied {
  return { ok: true, state: { ...p, showFps: show } };
}

/** Set the HUD scale multiplier for party cards and skill bar. */
export function setHudScale(p: Progression, scale: number): Applied | Rejection {
  if (typeof scale !== 'number' || !Number.isFinite(scale)) {
    return { ok: false, reason: 'invalid-hud-scale' };
  }
  return { ok: true, state: { ...p, hudScale: clampHudScale(scale) } };
}

export function setHidePartyCards(p: Progression, hidden: boolean): Applied {
  return { ok: true, state: { ...p, hidePartyCards: Boolean(hidden) } };
}

/** Current level of a troop skill (basic and emergency retreat skills are always 1; others start at 0). */
export function skillLevel(p: Progression, skillId: string): number {
  const def = SKILL_BY_ID[skillId];
  if (!def) return 0;
  if (isInnateSkill(def)) return SKILL_MIN_LEVEL;
  const raw = p.skillLevels[skillId];
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1) return 0;
  return Math.min(def.maxLevel, raw);
}

/** Returns true when `skillId`'s prerequisite (if any) is satisfied in `p`. */
export function skillPrereqMet(p: Progression, skillId: string): boolean {
  const def = SKILL_BY_ID[skillId];
  if (!def?.prereq) return true;
  return skillLevel(p, def.prereq.skillId) >= def.prereq.level;
}

/** Grant enough ranks to unlock every enabled skill for the owned troop kits. */
export function unlockAllTroopSkills(p: Progression): Applied | Rejection {
  const kits = new Set(Object.keys(ownedTroopCounts(p)).map((id) => RECRUIT_KIT[id] ?? id));
  const skills = SKILLS.filter((def) => def.enabled && !isInnateSkill(def) && kits.has(def.troopId));
  const minimumRanks = new Map(skills.map((def) => [def.id, SKILL_MIN_LEVEL]));
  for (const { prereq } of skills) {
    if (prereq && minimumRanks.has(prereq.skillId)) {
      minimumRanks.set(prereq.skillId, Math.max(minimumRanks.get(prereq.skillId)!, prereq.level));
    }
  }

  const skillLevels = { ...p.skillLevels };
  const adminSkillRanks = { ...p.adminSkillRanks };
  let changed = false;
  for (const [id, minimum] of minimumRanks) {
    const current = skillLevel(p, id);
    if (current >= minimum) continue;
    skillLevels[id] = minimum;
    adminSkillRanks[id] = (adminSkillRanks[id] ?? 0) + minimum - current;
    changed = true;
  }
  if (!changed) return { ok: false, reason: 'All owned troop skills are already unlocked.' };
  return { ok: true, state: { ...p, skillLevels, adminSkillRanks } };
}

/** Spend 1 Skill Point from the skill's character to unlock (0 -> 1) or upgrade (1 -> maxLevel) a skill. */
export function upgradeSkill(
  p: Progression,
  skillId: string,
  parentSkillId?: string,
): Applied<{ skillId: string; newLevel: number; troopId: string; remainingSkillPoints: number }> | Rejection {
  const def = SKILL_BY_ID[skillId];
  if (!def) return { ok: false, reason: 'unknown-skill' };
  if (!def.enabled) return { ok: false, reason: 'skill-unavailable' };
  if (isInnateSkill(def)) return { ok: false, reason: 'max-level' };
  if (parentSkillId && skillLevel(p, parentSkillId) < 1) {
    return { ok: false, reason: 'parent-skill-locked' };
  }
  if (!skillPrereqMet(p, skillId)) {
    return { ok: false, reason: 'prerequisite-not-met' };
  }
  const current = skillLevel(p, skillId);
  if (current >= def.maxLevel) return { ok: false, reason: 'max-level' };
  const cur = getTroopProgress(p, def.troopId);
  if (cur.unspentSkillPoints < 1) return { ok: false, reason: 'insufficient-skill-points' };
  const newLevel = current + 1;
  const remainingSkillPoints = cur.unspentSkillPoints - 1;
  let nextSlots = cur.activeSkillSlots;
  if (current === 0 && def.kind === 'active' && !nextSlots.includes(skillId)
    && (!def.ultimate || !hasEquippedUltimate(nextSlots))) {
    const emptyIdx = nextSlots.indexOf(null);
    if (emptyIdx !== -1) {
      nextSlots = [...nextSlots];
      nextSlots[emptyIdx] = skillId;
    }
  }
  const nextTroop: TroopProgress = {
    ...cur,
    unspentSkillPoints: remainingSkillPoints,
    activeSkillSlots: nextSlots,
  };
  return {
    ok: true,
    skillId,
    newLevel,
    troopId: def.troopId,
    remainingSkillPoints,
    state: {
      ...p,
      troopProgress: { ...p.troopProgress, [def.troopId]: nextTroop },
      skillLevels: { ...p.skillLevels, [skillId]: newLevel },
      journalFlags: p.journalFlags?.skillUpgraded
        ? p.journalFlags
        : { ...p.journalFlags, skillUpgraded: true },
      dailyBounties: bumpDailyBountyState(p.dailyBounties, 'skillUpgrades', 1),
    },
  };
}

/** Refund 1 Skill Point from a non-basic skill (min Lv 0), unless a child skill requires it at Lv 1+. */
export function downgradeSkill(
  p: Progression,
  skillId: string,
  childSkillIds: readonly string[] = [],
): Applied<{ skillId: string; newLevel: number; troopId: string; remainingSkillPoints: number }> | Rejection {
  const def = SKILL_BY_ID[skillId];
  if (!def) return { ok: false, reason: 'unknown-skill' };
  if (isInnateSkill(def)) return { ok: false, reason: 'cannot-downgrade' };
  const current = skillLevel(p, skillId);
  if (current <= 0) return { ok: false, reason: 'cannot-downgrade' };
  const newLevel = current - 1;
  if (childSkillIds.some((childId) => {
    if (skillLevel(p, childId) < 1) return false;
    const reqLv = SKILL_BY_ID[childId]?.prereq?.skillId === skillId ? SKILL_BY_ID[childId]!.prereq!.level : 1;
    return newLevel < reqLv;
  })) {
    return { ok: false, reason: 'child-skill-active' };
  }
  const cur = getTroopProgress(p, def.troopId);
  const adminRanks = p.adminSkillRanks?.[skillId] ?? 0;
  const refundsPoint = current > adminRanks;
  const remainingSkillPoints = cur.unspentSkillPoints + Number(refundsPoint);
  const adminSkillRanks = { ...p.adminSkillRanks };
  if (!refundsPoint) {
    if (newLevel === 0) delete adminSkillRanks[skillId];
    else adminSkillRanks[skillId] = newLevel;
  }
  const nextSlots = newLevel === 0
    ? cur.activeSkillSlots.map((id) => (id === skillId ? null : id))
    : cur.activeSkillSlots;
  const nextTroop: TroopProgress = {
    ...cur,
    unspentSkillPoints: remainingSkillPoints,
    activeSkillSlots: nextSlots,
  };
  const nextSkills = { ...p.skillLevels };
  if (newLevel === 0) delete nextSkills[skillId];
  else nextSkills[skillId] = newLevel;
  return {
    ok: true,
    skillId,
    newLevel,
    troopId: def.troopId,
    remainingSkillPoints,
    state: {
      ...p,
      troopProgress: { ...p.troopProgress, [def.troopId]: nextTroop },
      skillLevels: nextSkills,
      adminSkillRanks,
    },
  };
}

/** Credit non-negative Gold to the player's wallet. */
export function addGold(p: Progression, amount: number): Progression {
  const delta = Math.max(0, Math.floor(amount));
  if (delta <= 0) return p;
  return { ...p, gold: (p.gold ?? 0) + delta };
}

/** Reset all non-basic skills for `troopId` to Lv 0 and restore `level` Skill Points for a Gold fee. */
export function respecSkills(
  p: Progression,
  troopId: string = DEFAULT_TROOP_ID,
  costGold: number = SKILL_RESPEC_COST,
): Applied<{ troopId: string; skillPoints: number; costGold: number }> | Rejection {
  if (!(troopId in CHARACTERS)) return { ok: false, reason: 'unknown-troop' };
  const fee = Math.max(0, Math.floor(costGold));
  if (p.gold < fee) return { ok: false, reason: 'insufficient-gold' };
  const cur = getTroopProgress(p, troopId);
  const nextSkills = { ...p.skillLevels };
  const adminSkillRanks = { ...p.adminSkillRanks };
  let hadAllocated = false;
  for (const [id, def] of Object.entries(SKILL_BY_ID)) {
    if (def.troopId === troopId && !isInnateSkill(def) && (nextSkills[id] ?? 0) > 0) {
      delete nextSkills[id];
      delete adminSkillRanks[id];
      hadAllocated = true;
    }
  }
  if (!hadAllocated) return { ok: false, reason: 'nothing-to-respec' };
  const nextTroop: TroopProgress = {
    ...cur,
    unspentSkillPoints: cur.level,
    activeSkillSlots: [null, null, null],
  };
  return {
    ok: true,
    troopId,
    skillPoints: cur.level,
    costGold: fee,
    state: {
      ...p,
      gold: p.gold - fee,
      troopProgress: { ...p.troopProgress, [troopId]: nextTroop },
      skillLevels: nextSkills,
      adminSkillRanks,
    },
  };
}

/** Return the 3-slot active skill hotkey array for `troopId`. */
export function getActiveSkillSlots(p: Progression, troopId: string = DEFAULT_TROOP_ID): (string | null)[] {
  const raw = getTroopProgress(p, troopId).activeSkillSlots ?? [];
  return Array.from({ length: MAX_ACTIVE_SKILL_SLOTS }, (_, i) => raw[i] ?? null);
}

function hasEquippedUltimate(slots: readonly (string | null)[], excludedIndex = -1): boolean {
  return slots.some((id, index) => index !== excludedIndex && id !== null && SKILL_BY_ID[id]?.ultimate);
}

/** Assign or clear a specific active skill hotkey slot (0..2) for `troopId`. */
export function setActiveSkillSlot(
  p: Progression,
  troopId: string,
  slotIndex: number,
  skillId: string | null,
): Applied<{ troopId: string; slots: (string | null)[] }> | Rejection {
  if (!(troopId in CHARACTERS)) return { ok: false, reason: 'unknown-troop' };
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= MAX_ACTIVE_SKILL_SLOTS) {
    return { ok: false, reason: 'invalid-slot' };
  }
  const cur = getTroopProgress(p, troopId);
  const nextSlots = Array.from({ length: MAX_ACTIVE_SKILL_SLOTS }, (_, i) => cur.activeSkillSlots[i] ?? null);

  if (skillId !== null) {
    const def = SKILL_BY_ID[skillId];
    if (!def || def.troopId !== troopId) return { ok: false, reason: 'unknown-skill' };
    if (!def.enabled) return { ok: false, reason: 'skill-unavailable' };
    if (isEmergencyRetreatSkill(skillId)) return { ok: false, reason: 'Emergency Retreat is always active and does not need a slot.' };
    if (def.kind !== 'active') return { ok: false, reason: 'Only active skills can be placed in hotkeys.' };
    if (skillLevel(p, skillId) < 1) return { ok: false, reason: 'Unlock this skill before equipping it.' };
    // Clear from any other slot if already equipped so each skill appears once
    for (let i = 0; i < nextSlots.length; i++) {
      if (nextSlots[i] === skillId) nextSlots[i] = null;
    }
    if (def.ultimate && hasEquippedUltimate(nextSlots, slotIndex)) {
      return { ok: false, reason: 'Only one Ultimate can be equipped per troop.' };
    }
  }

  nextSlots[slotIndex] = skillId;
  const nextTroop: TroopProgress = { ...cur, activeSkillSlots: nextSlots };
  return {
    ok: true,
    troopId,
    slots: nextSlots,
    state: {
      ...p,
      troopProgress: { ...p.troopProgress, [troopId]: nextTroop },
    },
  };
}

/** Equip an unlocked active skill into the first open hotkey slot for `troopId`. */
export function equipActiveSkill(
  p: Progression,
  troopId: string,
  skillId: string,
): Applied<{ troopId: string; slots: (string | null)[] }> | Rejection {
  const slots = getActiveSkillSlots(p, troopId);
  if (slots.includes(skillId)) return { ok: true, troopId, slots, state: p };
  const emptyIdx = slots.indexOf(null);
  if (emptyIdx === -1) {
    return { ok: false, reason: 'All 3 Active Skill Hotkeys are full. Click a slot to replace or clear it.' };
  }
  return setActiveSkillSlot(p, troopId, emptyIdx, skillId);
}

/** Auto-fill empty active skill hotkey slots for `troopId` with unlocked active skills. */
export function autoEquipActiveSkills(
  p: Progression,
  troopId: string,
): Applied<{ troopId: string; slots: (string | null)[]; added: number }> | Rejection {
  if (!(troopId in CHARACTERS)) return { ok: false, reason: 'unknown-troop' };
  const unlocked = Object.values(SKILL_BY_ID)
    .filter((def) => def.enabled && def.troopId === troopId && def.kind === 'active' && !isInnateSkill(def) && skillLevel(p, def.id) >= 1)
    .sort((a, b) => skillLevel(p, b.id) - skillLevel(p, a.id));
  if (unlocked.length === 0) {
    return { ok: false, reason: 'Unlock at least one active skill first.' };
  }
  const cur = getTroopProgress(p, troopId);
  const nextSlots = Array.from({ length: MAX_ACTIVE_SKILL_SLOTS }, (_, i) => cur.activeSkillSlots[i] ?? null);
  const equipped = new Set(nextSlots.filter((s): s is string => s !== null));
  let added = 0;
  for (let i = 0; i < nextSlots.length; i++) {
    if (nextSlots[i] !== null) continue;
    const candidate = unlocked.find((def) => !equipped.has(def.id) && (!def.ultimate || !hasEquippedUltimate(nextSlots)));
    if (!candidate) break;
    nextSlots[i] = candidate.id;
    equipped.add(candidate.id);
    added++;
  }
  if (added === 0) {
    return { ok: false, reason: 'Active Skill Hotkeys are already filled.' };
  }
  const nextTroop: TroopProgress = { ...cur, activeSkillSlots: nextSlots };
  return {
    ok: true,
    troopId,
    slots: nextSlots,
    added,
    state: {
      ...p,
      troopProgress: { ...p.troopProgress, [troopId]: nextTroop },
    },
  };
}

/** Build a troopId -> activeSkillSlots map for passing into combat encounters. */
export function equippedActiveSkillsMap(p: Progression): Record<string, (string | null)[]> {
  const out: Record<string, (string | null)[]> = {};
  for (const id of Object.keys(CHARACTERS)) {
    out[id] = getActiveSkillSlots(p, id);
  }
  return out;
}

const nonNegInt = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : fallback;

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];

function normalizeItems(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [id, qty] of Object.entries(raw as Record<string, unknown>)) {
    const n = nonNegInt(qty, 0);
    if (n > 0) out[id] = n;
  }
  return out;
}

/** Accept a saved record, filling anything missing or malformed with defaults. */
export function setPlayerName(p: Progression, rawName: string): Applied | Rejection {
  const name = rawName.trim().slice(0, 24);
  if (!name) return { ok: false, reason: 'empty-name' };
  return { ok: true, state: { ...p, playerName: name } };
}

export function completeGuestOnboarding(
  p: Progression,
  heroId: CampHeroId,
  rawName: string,
): Applied | Rejection {
  if (!STARTER_HERO_IDS.includes(heroId)) {
    return { ok: false, reason: 'invalid-starter' };
  }
  const name = rawName.trim().slice(0, 24);
  if (!name) return { ok: false, reason: 'empty-name' };
  return {
    ok: true,
    state: {
      ...p,
      onboarded: true,
      rosterOwnershipV2: true,
      starterHeroId: heroId,
      playerName: name,
      activeParty: [heroId],
      formationPattern: fitFormationPattern(undefined, 0),
      adventurerRank: 1,
      adventurerRankXp: 0,
      journalChapter: 1,
      claimedRankTasks: [],
      earnedTitles: [],
      activeTitle: null,
      tutorialCompleted: false,
      seenContextualSpotlights: [],
      journalFlags: {},
      fieldStagesCleared: {},
      fieldStageKills: {},
      visitedLocations: [],
      dailyBounties: { dateKey: '', progress: {}, claimedIds: [] },
    },
  };
}

function normalizeTroopProgress(
  raw: unknown,
  legacySeed: TroopProgress,
): Record<string, TroopProgress> {
  const rec = (raw && typeof raw === 'object' && !Array.isArray(raw))
    ? (raw as Record<string, unknown>)
    : null;
  const out: Record<string, TroopProgress> = {};
  for (const id of Object.keys(CHARACTERS)) {
    const entry = rec?.[id];
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      out[id] = createTroopProgress(entry as Partial<TroopProgress>);
    } else {
      out[id] = createTroopProgress(legacySeed);
    }
  }
  return out;
}

export function normalizeProgression(raw: unknown): Progression {
  const base = createProgression();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<Progression>;
  const ownedItems = normalizeItems(r.items);
  const attrs = { ...base.attributes };
  for (const a of ATTRIBUTES) attrs[a] = nonNegInt(r.attributes?.[a], 0);
  const legacySeed = createTroopProgress({
    level: Math.max(1, nonNegInt(r.level, 1)),
    xp: nonNegInt(r.xp, 0),
    unspentPoints: nonNegInt(r.unspentPoints, 0),
    attributes: attrs,
  });
  const troopProgress = normalizeTroopProgress(r.troopProgress, legacySeed);
  if (r.roStatSystemMigrated !== true) {
    for (const id of Object.keys(troopProgress)) {
      troopProgress[id] = {
        ...troopProgress[id],
        attributes: { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 },
        unspentPoints: totalStatPointsForLevel(troopProgress[id].level),
      };
    }
  }
  const wardenProgress = troopProgress[DEFAULT_TROOP_ID] ?? legacySeed;
  const name = typeof r.playerName === 'string' ? r.playerName.trim().slice(0, 24) : '';
  const uid = typeof r.playerUid === 'string' && /^\d{6}$/.test(r.playerUid.trim()) ? r.playerUid.trim() : base.playerUid;
  const starterHeroId = typeof r.starterHeroId === 'string'
    && (r.starterHeroId === 'priest' || (STARTER_HERO_IDS as readonly string[]).includes(r.starterHeroId))
    ? (r.starterHeroId as StarterHeroId)
    : null;
  const rosterOwnershipV2 = Boolean(r.rosterOwnershipV2);
  const hiredTroops = normalizeHiredTroops(r.hiredTroops);
  const activeParty = normalizeActiveParty(r.activeParty, hiredTroops, rosterOwnershipV2, starterHeroId);
  let materials = {
    cyanCrystal: nonNegInt(r.materials?.cyanCrystal, 0),
    purpleCrystal: nonNegInt(r.materials?.purpleCrystal, 0),
  };
  let skillLevels = normalizeSkillLevels(r.skillLevels);
  if (r.skillSystemMigrated !== true) {
    const refund = computeSkillCrystalRefund(r.skillLevels);
    materials = {
      cyanCrystal: materials.cyanCrystal + refund.cyan,
      purpleCrystal: materials.purpleCrystal + refund.purple,
    };
    skillLevels = {};
    for (const id of Object.keys(troopProgress)) {
      troopProgress[id] = {
        ...troopProgress[id],
        unspentSkillPoints: troopProgress[id].level,
        activeSkillSlots: [null, null, null],
      };
    }
  } else {
    const rawRec = (r.troopProgress && typeof r.troopProgress === 'object' && !Array.isArray(r.troopProgress))
      ? (r.troopProgress as unknown as Record<string, Record<string, unknown>>)
      : null;
    if (r.skillLevels && typeof r.skillLevels === 'object') {
      const rawAdmin = (r.adminSkillRanks && typeof r.adminSkillRanks === 'object')
        ? (r.adminSkillRanks as Record<string, unknown>)
        : {};
      for (const [sid, val] of Object.entries(r.skillLevels as Record<string, unknown>)) {
        if (sid === LEGACY_RADIANT_BOLT && typeof val === 'number' && Number.isInteger(val)) {
          const cap = SKILL_BY_ID[BLESSING_ID].maxLevel;
          const admin = nonNegInt(rawAdmin[sid], 0);
          const refund = Math.max(0, Math.min(10, val) - Math.max(cap, admin));
          if (refund > 0) troopProgress.priest.unspentSkillPoints += refund;
        }
        if ((sid === 'reaper-grim-momentum' || sid === 'reaper-crimson-eclipse') && typeof val === 'number' && Number.isInteger(val)) {
          const cap = SKILL_BY_ID[sid].maxLevel;
          const admin = nonNegInt(rawAdmin[sid], 0);
          const refund = Math.max(0, Math.min(10, val) - Math.max(cap, admin));
          if (refund > 0 && troopProgress.reaper) {
            troopProgress.reaper = {
              ...troopProgress.reaper,
              unspentSkillPoints: troopProgress.reaper.unspentSkillPoints + refund,
            };
          }
        }
        if (!isEmergencyRetreatSkill(sid)) continue;
        const def = SKILL_BY_ID[sid];
        if (!def || typeof val !== 'number' || !Number.isInteger(val) || val < 1) continue;
        const adminRanks = typeof rawAdmin[sid] === 'number' && Number.isInteger(rawAdmin[sid]) ? Math.max(0, rawAdmin[sid] as number) : 0;
        const refundPoints = Math.max(0, Math.min(def.maxLevel, val) - adminRanks);
        if (refundPoints > 0 && troopProgress[def.troopId]) {
          troopProgress[def.troopId] = {
            ...troopProgress[def.troopId],
            unspentSkillPoints: troopProgress[def.troopId].unspentSkillPoints + refundPoints,
          };
        }
      }
      // Ultimates were capped at Lv 10 before the Lv 5 cap. Refund paid ranks above the cap,
      // grouping legacy ids with their current Ultimate and keeping the highest saved rank.
      const ultimateRanks = new Map<string, { rank: number; admin: number }>();
      for (const [sid, val] of Object.entries(r.skillLevels as Record<string, unknown>)) {
        const id = canonicalSavedSkillId(sid);
        if (!SKILL_BY_ID[id]?.ultimate || typeof val !== 'number' || !Number.isInteger(val)) continue;
        const prev = ultimateRanks.get(id) ?? { rank: 0, admin: 0 };
        ultimateRanks.set(id, { rank: Math.max(prev.rank, val), admin: Math.max(prev.admin, nonNegInt(rawAdmin[sid], 0)) });
      }
      for (const [id, { rank, admin }] of ultimateRanks) {
        const def = SKILL_BY_ID[id];
        const refund = Math.max(0, Math.min(10, rank) - Math.max(def.maxLevel, admin));
        if (refund > 0 && troopProgress[def.troopId]) {
          troopProgress[def.troopId] = {
            ...troopProgress[def.troopId],
            unspentSkillPoints: troopProgress[def.troopId].unspentSkillPoints + refund,
          };
        }
      }
    }
    for (const id of Object.keys(troopProgress)) {
      const hasRawSlots = Array.isArray(rawRec?.[id]?.activeSkillSlots);
      const seen = new Set<string>();
      const cleaned: (string | null)[] = troopProgress[id].activeSkillSlots.map((sid) => {
        if (!sid || seen.has(sid)) return null;
        const def = SKILL_BY_ID[sid];
        if (!def || def.troopId !== id || def.kind !== 'active' || isInnateSkill(def) || (skillLevels[sid] ?? 0) < 1) return null;
        seen.add(sid);
        return sid;
      });
      if (!hasRawSlots) {
        const unlockedActives = Object.values(SKILL_BY_ID)
          .filter((def) => def.troopId === id && def.kind === 'active' && !isInnateSkill(def) && (skillLevels[def.id] ?? 0) >= 1)
          .map((def) => def.id);
        for (let i = 0; i < MAX_ACTIVE_SKILL_SLOTS && unlockedActives.length > 0; i++) {
          if (cleaned[i] === null) {
            const next = unlockedActives.shift()!;
            if (!seen.has(next)) {
              cleaned[i] = next;
              seen.add(next);
            }
          }
        }
      }
      troopProgress[id] = { ...troopProgress[id], activeSkillSlots: cleaned };
    }
  }
  const marks = nonNegInt(r.marks, 0);
  const gold = nonNegInt(r.gold, 0);
  const claimedRuns = strings(r.claimedRuns);
  const cryptHighestCleared = Math.min(CRYPT_LEVELS, nonNegInt(r.cryptHighestCleared, 0));
  const cryptHardCleared = cryptHighestCleared === CRYPT_LEVELS ? Math.min(CRYPT_LEVELS, nonNegInt(r.cryptHardCleared, 0)) : 0;
  const cryptNightmareCleared = cryptHardCleared === CRYPT_LEVELS ? Math.min(CRYPT_LEVELS, nonNegInt(r.cryptNightmareCleared, 0)) : 0;
  const legacyPlayed = marks > 0 || gold > 0 || claimedRuns.length > 0 || cryptHighestCleared > 0
    || (name.length > 0 && name !== DEFAULT_PLAYER_NAME);
  const onboarded = typeof r.onboarded === 'boolean' ? r.onboarded : legacyPlayed;

  return {
    version: 1,
    onboarded,
    rosterOwnershipV2,
    starterHeroId,
    playerName: name || DEFAULT_PLAYER_NAME,
    playerUid: uid,
    marks,
    gold,
    level: wardenProgress.level,
    xp: wardenProgress.xp,
    unspentPoints: wardenProgress.unspentPoints,
    attributes: { ...wardenProgress.attributes },
    troopProgress,
    claimedRuns,
    claimedMail: [...new Set(strings(r.claimedMail))],
    classBoxOpenings: Object.fromEntries(Object.entries(r.classBoxOpenings ?? {}).filter(
      ([id, value]) => isRandomClassBox(id) && Number.isInteger(value) && value > 0 && value <= 2_147_483_647,
    )),
    treasureChestOpenings: Object.fromEntries(Object.entries(r.treasureChestOpenings ?? {}).filter(
      ([, value]) => Number.isSafeInteger(value) && value > 0,
    )),
    // Older saves have no materials or mining claims yet.
    materials,
    claimedMiningRuns: strings(r.claimedMiningRuns),
    worldSeed: typeof r.worldSeed === 'number' && Number.isInteger(r.worldSeed) &&
      r.worldSeed >= 0 && r.worldSeed <= 0xffffffff ? r.worldSeed : null,
    townDistricts: [...new Set(strings(r.townDistricts))]
      .filter((id) => DISTRICTS.some((d) => d.id === id && d.price > 0)),
    home: normalizeHome(r.home),
    // Older saves start with no Crypt clears; everything else above is preserved.
    cryptHighestCleared,
    cryptHardCleared,
    cryptNightmareCleared,
    skillLevels,
    adminSkillRanks: Object.fromEntries(Object.entries(normalizeSkillLevels(r.adminSkillRanks))
      .filter(([id]) => skillLevels[id] > 0)
      .map(([id, ranks]) => [id, Math.min(ranks, skillLevels[id])])),
    skillSystemMigrated: true,
    roStatSystemMigrated: true,
    claimedRaids: strings(r.claimedRaids),
    guildWarRank: Math.max(1, nonNegInt(r.guildWarRank, 1)),
    guildWarTrophies: nonNegInt(r.guildWarTrophies, 0),
    claimedGuildWars: strings(r.claimedGuildWars),
    raidSafeUntil: nonNegInt(r.raidSafeUntil, 0),
    raidsDisabled: Boolean(r.raidsDisabled),
    showFps: r.showFps === undefined ? true : Boolean(r.showFps),
    crispZoom: Boolean(r.crispZoom),
    sound: normalizeSound(r.sound),
    hudScale: clampHudScale(typeof r.hudScale === 'number' ? r.hudScale : HUD_SCALE_DEFAULT),
    hidePartyCards: Boolean(r.hidePartyCards),
    shopStock: normalizeShopStock(r.shopStock),
    manuals: normalizeManuals(r.manuals),
    hiredTroops,
    gacha: normalizeGacha(r.gacha),
    skins: normalizeSkins(r.skins),
    activeParty,
    fieldControls: normalizeFieldPreferences(r.fieldControls),
    formationPattern: fitFormationPattern(r.formationPattern, activeParty.length - 1),
    formationPresets: normalizeFormationPresets(r.formationPresets),
    raidLogs: normalizeRaidLogs(r.raidLogs),
    // Older saves start with resting farmers and no goods.
    town: normalizeTownSave(r.town),
    ...(() => {
      // Map equipped instance refs -> troopId so legacy rolled weapons migrate to that troop's signature weapon.
      const equippedOwnerByRef: Record<string, string> = {};
      if (r.equipped && typeof r.equipped === 'object') {
        for (const [troopId, slots] of Object.entries(r.equipped as Record<string, unknown>)) {
          if (!slots || typeof slots !== 'object') continue;
          for (const slot of EQUIP_SLOTS) {
            const ref = (slots as Record<string, unknown>)[slot];
            if (typeof ref === 'string') equippedOwnerByRef[ref] = troopId;
          }
        }
      }

      const equipInstances = normalizeEquipInstances(r.equipInstances, equippedOwnerByRef);

      // Migrate legacy role-wide weapons in equipped slots & bag items while preserving counts/temper/enchants.
      const migratedItems: Record<string, number> = { ...ownedItems };
      const migratedTargetsByLegacy: Record<string, Set<string>> = {};
      const recordLegacyTarget = (oldId: string, newId: string) => {
        (migratedTargetsByLegacy[oldId] ??= new Set()).add(newId);
      };

      let rawEquipped: unknown = r.equipped;
      if (r.equipped && typeof r.equipped === 'object') {
        const nextEquipped: Record<string, Record<string, unknown>> = {};
        for (const [troopId, slots] of Object.entries(r.equipped as Record<string, unknown>)) {
          if (!slots || typeof slots !== 'object') continue;
          const copy: Record<string, unknown> = { ...(slots as Record<string, unknown>) };
          const wRef = copy.weapon;
          if (typeof wRef === 'string' && wRef in LEGACY_WEAPON_FALLBACK) {
            const nextId = migrateLegacyWeaponId(wRef, troopId);
            copy.weapon = nextId;
            recordLegacyTarget(wRef, nextId);
            if ((migratedItems[wRef] ?? 0) > 0) {
              migratedItems[wRef] -= 1;
              if (migratedItems[wRef] <= 0) delete migratedItems[wRef];
            }
            migratedItems[nextId] = (migratedItems[nextId] ?? 0) + 1;
          }
          nextEquipped[troopId] = copy;
        }
        rawEquipped = nextEquipped;
      }

      for (const [oldId, fallbackId] of Object.entries(LEGACY_WEAPON_FALLBACK)) {
        const qty = migratedItems[oldId] ?? 0;
        if (qty > 0) {
          delete migratedItems[oldId];
          migratedItems[fallbackId] = (migratedItems[fallbackId] ?? 0) + qty;
          recordLegacyTarget(oldId, fallbackId);
        }
      }

      const remapNumericRecord = (rawRec: unknown, min: number, max: number): Record<string, number> => {
        const out = normalizeIntRecord(rawRec, min, max);
        for (const [oldId, fallbackId] of Object.entries(LEGACY_WEAPON_FALLBACK)) {
          const val = out[oldId];
          if (val === undefined) continue;
          delete out[oldId];
          const targets = migratedTargetsByLegacy[oldId] ?? new Set([fallbackId]);
          for (const targetId of targets) {
            out[targetId] = Math.max(out[targetId] ?? 0, val);
          }
        }
        return out;
      };

      const remapObjRecord = <T>(rawRec: unknown): unknown => {
        if (!rawRec || typeof rawRec !== 'object' || Array.isArray(rawRec)) return rawRec;
        const next: Record<string, T> = { ...(rawRec as Record<string, T>) };
        for (const [oldId, fallbackId] of Object.entries(LEGACY_WEAPON_FALLBACK)) {
          if (!(oldId in next)) continue;
          const val = next[oldId];
          delete next[oldId];
          const targets = migratedTargetsByLegacy[oldId] ?? new Set([fallbackId]);
          for (const targetId of targets) {
            if (!(targetId in next)) next[targetId] = val;
          }
        }
        return next;
      };

      const remapDraft = (rawDraft: unknown): unknown => {
        if (!rawDraft || typeof rawDraft !== 'object') return rawDraft;
        const d = rawDraft as Record<string, unknown>;
        if (typeof d.itemId === 'string' && d.itemId in LEGACY_WEAPON_FALLBACK) {
          return { ...d, itemId: migrateLegacyWeaponId(d.itemId) };
        }
        return rawDraft;
      };

      const equipped = normalizeEquipped(rawEquipped, equipInstances);
      const items = seedStarterEquipmentIfEmpty(migratedItems, equipped, equipInstances);
      const ownsRef = (id: string) => (items[id] ?? 0) > 0 || Boolean(equipInstances[id]);
      const newItems = [...new Set(strings(r.newItems).map((id) => migrateLegacyWeaponId(id)))].filter(ownsRef);
      const rawAcquiredAt = r.itemAcquiredAt && typeof r.itemAcquiredAt === 'object'
        ? (r.itemAcquiredAt as Record<string, unknown>)
        : {};
      const itemAcquiredAt: Record<string, number> = {};
      for (const [rawId, val] of Object.entries(rawAcquiredAt)) {
        if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) continue;
        const id = migrateLegacyWeaponId(rawId);
        if (!ownsRef(id)) continue;
        itemAcquiredAt[id] = Math.max(itemAcquiredAt[id] ?? 0, Math.floor(val));
      }
      return {
        items,
        equipInstances,
        equipped,
        unseenEquipUpgrades: [...new Set(strings(r.unseenEquipUpgrades).map((id) => migrateLegacyWeaponId(id)))].filter(
          (id) => Boolean(EQUIPMENT_BY_ID[id] || equipInstances[id]),
        ),
        newItems,
        itemAcquiredAt,
        customEquipStats: normalizeCustomEquipStats(remapObjRecord(r.customEquipStats)),
        favoriteItems: normalizeFavoriteItems(
          Array.isArray(r.favoriteItems)
            ? r.favoriteItems.map((id) => (typeof id === 'string' ? migrateLegacyWeaponId(id) : id))
            : r.favoriteItems,
        ),
        itemTemper: remapNumericRecord(r.itemTemper, 0, 5),
        temperPity: remapNumericRecord(r.temperPity, 0, 100),
        weaponEnchants: normalizeWeaponEnchants(remapObjRecord(r.weaponEnchants), items, equipInstances),
        enchantDraft: normalizeEnchantDraft(remapDraft(r.enchantDraft), items, equipInstances),
      };
    })(),
    ...(() => {
      const monsterCodex = normalizeMonsterCodex(r.monsterCodex);
      const monsterAlbum = normalizeMonsterAlbum(r.monsterAlbum);
      // Merge any legacy Monster Codex kills into the unified Monster Album.
      for (const [id, count] of Object.entries(monsterCodex.kills)) {
        if (!count || count <= 0) continue;
        const key = id as keyof typeof monsterAlbum.kills;
        if ((monsterAlbum.kills[key] ?? 0) < count) {
          monsterAlbum.kills[key] = count;
        }
      }
      return { monsterAlbum, monsterCodex };
    })(),
    forgePity: normalizeIntRecord(r.forgePity, 0, 100),
    activeElixir: typeof r.activeElixir === 'string' && r.activeElixir ? r.activeElixir : null,
    activeTonic: typeof r.activeTonic === 'string' && r.activeTonic ? r.activeTonic : null,
    // Pre-existing onboarded saves without an explicit journalChapter/adventurerRank preserve all unlocks.
    ...(() => {
      const hasExplicitRank = typeof r.adventurerRank === 'number';
      const hasExplicitChapter = typeof r.journalChapter === 'number';
      const rawRank = hasExplicitRank
        ? clampAdventurerRank(r.adventurerRank as number)
        : (onboarded ? MAX_ADVENTURER_RANK : 1);
      // Safe migration: never shrink an existing onboarded save below the rank needed for its saved party size.
      const partyFloorRank = onboarded && !rosterOwnershipV2 && activeParty.length > 1
        ? (PARTY_SLOT_UNLOCK_RANKS[Math.min(activeParty.length, PARTY_SLOT_UNLOCK_RANKS.length) - 1] ?? 1)
        : 1;
      const effectiveFloorRank = Math.max(rawRank, partyFloorRank);
      const journalChapter = hasExplicitChapter
        ? clampJournalChapter(r.journalChapter as number)
        : hasExplicitRank
          ? clampJournalChapter((r.adventurerRank as number) >= 6 ? JOURNAL_ALL_CHAPTERS_DONE : (r.adventurerRank as number))
          : (onboarded ? JOURNAL_ALL_CHAPTERS_DONE : 1);
      const rawXp = typeof r.adventurerRankXp === 'number' && Number.isFinite(r.adventurerRankXp)
        ? Math.max(0, Math.floor(r.adventurerRankXp))
        : minXpForRank(effectiveFloorRank);
      const xpStatus = adventurerRankFromXp(rawXp, effectiveFloorRank);
      const earnedTitles = [...new Set(strings(r.earnedTitles))];
      const activeTitle = typeof r.activeTitle === 'string' && earnedTitles.includes(r.activeTitle)
        ? r.activeTitle
        : (earnedTitles[0] ?? null);
      const rawFlags = (r.journalFlags && typeof r.journalFlags === 'object' && !Array.isArray(r.journalFlags))
        ? r.journalFlags as Record<string, unknown>
        : {};
      const journalFlags: JournalFlags = {
        ...(rawFlags.worldOneScoutMet === true ? { worldOneScoutMet: true } : {}),
        ...(rawFlags.worldOneBriarClue === true ? { worldOneBriarClue: true } : {}),
        ...(rawFlags.worldOneFinalBriefing === true ? { worldOneFinalBriefing: true } : {}),
        ...(rawFlags.worldOneDefended === true ? { worldOneDefended: true } : {}),
        ...(rawFlags.worldOneAldrenDefeated === true ? { worldOneAldrenDefeated: true } : {}),
        ...(rawFlags.worldOneReturned === true ? { worldOneReturned: true } : {}),
        ...(rawFlags.elementalAdvantageHit === true ? { elementalAdvantageHit: true } : {}),
        ...(rawFlags.workerDelivered === true ? { workerDelivered: true } : {}),
        ...(rawFlags.bossRaidWon === true ? { bossRaidWon: true } : {}),
        ...(rawFlags.skillUpgraded === true ? { skillUpgraded: true } : {}),
        ...(rawFlags.soldDropInMarket === true ? { soldDropInMarket: true } : {}),
      };
      return {
        adventurerRank: xpStatus.rank,
        adventurerRankXp: xpStatus.totalXp,
        journalChapter,
        earnedTitles,
        activeTitle,
        seenContextualSpotlights: [...new Set(strings(r.seenContextualSpotlights))],
        journalFlags,
      };
    })(),
    claimedRankTasks: [...new Set(strings(r.claimedRankTasks))],
    tutorialCompleted: typeof r.tutorialCompleted === 'boolean' ? r.tutorialCompleted : onboarded,
    fieldStagesCleared: normalizeIntRecord(r.fieldStagesCleared, 0, 5),
    fieldStageKills: normalizeIntRecord(r.fieldStageKills, 0, 1_000_000),
    visitedLocations: [...new Set(strings(r.visitedLocations))],
    dailyBounties: normalizeDailyBounties(r.dailyBounties),
    lanternQuests: normalizeLanternQuests(r.lanternQuests),
    classLegacies: normalizeClassLegacies(r.classLegacies),
  };
}

/** Pure helper to increment a Daily Bounty metric for the current local dateKey. */
export function bumpDailyBountyState(
  prev: DailyBountyState | undefined,
  metric: DailyBountyMetric,
  delta = 1,
  nowMs = Date.now(),
): DailyBountyState {
  const dateKey = localDateKey(nowMs);
  const add = Math.max(0, Math.floor(delta));
  const sameDay = prev?.dateKey === dateKey;
  const progress: Partial<Record<DailyBountyMetric, number>> = sameDay ? { ...(prev?.progress ?? {}) } : {};
  if (add > 0) progress[metric] = (progress[metric] ?? 0) + add;
  return {
    dateKey,
    progress,
    claimedIds: sameDay ? [...(prev?.claimedIds ?? [])] : [],
  };
}

/** Record progress toward today's Daily Bounties for a given metric. */
export function recordDailyBountyProgress(
  p: Progression,
  metric: DailyBountyMetric,
  delta = 1,
  nowMs = Date.now(),
): Applied | Rejection {
  const add = Math.max(0, Math.floor(delta));
  if (add <= 0) return { ok: false, reason: 'invalid-delta' };
  return {
    ok: true,
    state: {
      ...p,
      dailyBounties: bumpDailyBountyState(p.dailyBounties, metric, add, nowMs),
    },
  };
}

/** Claim a completed Daily Bounty for today's rotation, granting Marks and Adventurer Rank EXP. */
export function claimDailyBounty(
  p: Progression,
  bountyId: string,
  nowMs = Date.now(),
  devConfig: DevConfig = getDevConfig(),
): Applied | Rejection {
  const dateKey = localDateKey(nowMs);
  const evaluated = evaluateDailyBounties(p, dateKey).find((b) => b.def.id === bountyId);
  if (!evaluated) return { ok: false, reason: 'unknown-bounty' };
  if (evaluated.claimed) return { ok: false, reason: 'already-claimed' };
  if (!evaluated.completed) return { ok: false, reason: 'not-completed' };

  const goldDelta = bountyGoldReward(evaluated.def, devConfig);
  const nextRankXp = p.adventurerRankXp + bountyRankXpReward(evaluated.def, p.journalChapter);
  const xpStatus = adventurerRankFromXp(nextRankXp, p.adventurerRank);
  const earnedTitles = xpStatus.rank >= PRESTIGE_ADVENTURER_RANK && !p.earnedTitles.includes('Lantern Paragon')
    ? [...p.earnedTitles, 'Lantern Paragon']
    : p.earnedTitles;
  const activeTitle = p.activeTitle ?? (xpStatus.rank >= PRESTIGE_ADVENTURER_RANK ? 'Lantern Paragon' : null);

  const sameDay = p.dailyBounties?.dateKey === dateKey;
  const nextDaily: DailyBountyState = {
    dateKey,
    progress: sameDay ? { ...(p.dailyBounties?.progress ?? {}) } : {},
    claimedIds: sameDay ? [...(p.dailyBounties?.claimedIds ?? []), bountyId] : [bountyId],
  };

  return {
    ok: true,
    state: {
      ...p,
      gold: p.gold + goldDelta,
      adventurerRank: xpStatus.rank,
      adventurerRankXp: xpStatus.totalXp,
      earnedTitles,
      activeTitle,
      dailyBounties: nextDaily,
    },
  };
}

/** Record one or more monster kills on a wild map stage and advance stage clears if the goal is met. */
export function recordFieldKill(
  p: Progression,
  mapId: WildMapId,
  stage: FieldStage,
  kills = 1,
  bossDefeated = false,
): Applied | Rejection {
  const safeStage = clampFieldStage(stage);
  const add = Math.max(0, Math.floor(kills));
  if (add === 0 && !bossDefeated) return { ok: false, reason: 'no-kills' };
  const key = fieldStageKey(mapId, safeStage);
  const nextKills = (p.fieldStageKills[key] ?? 0) + add;
  const fieldStageKills = { ...p.fieldStageKills, [key]: nextKills };
  const def = getFieldStageDef(safeStage);
  const requiredKills = getFieldStageClearKills(mapId, safeStage);
  const clearedNow = def.clearRequiresBoss
    ? bossDefeated
    : nextKills >= requiredKills;
  const prevCleared = p.fieldStagesCleared[mapId] ?? 0;
  const fieldStagesCleared = clearedNow && safeStage > prevCleared
    ? { ...p.fieldStagesCleared, [mapId]: safeStage }
    : p.fieldStagesCleared;
  const dailyKills = add > 0 ? add : (bossDefeated ? 1 : 0);
  return {
    ok: true,
    state: {
      ...p,
      fieldStageKills,
      fieldStagesCleared,
      dailyBounties: bumpDailyBountyState(p.dailyBounties, 'fieldKills', dailyKills),
    },
  };
}

const WILD_MAP_BASE_GOLD: Record<WildMapId, number> = {
  tutorial: 5,
  fields: 8,
  forest: 12,
  steppe: 16,
  mirewood: 20,
  frostveil: 25,
};

/** Gold earned per resolved wild-field combat batch (scales by map tier, stage, and boss kill). */
export function fieldKillGoldReward(
  map: WildMapId,
  stage: FieldStage,
  kills: number,
  bossDefeated = false,
): number {
  const safeKills = Math.max(0, Math.floor(kills));
  const safeStage = clampFieldStage(stage);
  const base = WILD_MAP_BASE_GOLD[map] ?? 8;
  const perKill = base + (safeStage - 1) * 3;
  const bossBonus = bossDefeated ? base * 3 : 0;
  return safeKills * perKill + bossBonus;
}

/** Gold earned per defeated Crypt monster (scales by floor level and boss status). */
export function cryptKillGoldReward(level: number, boss = false): number {
  const lvl = Math.max(1, Math.floor(level));
  return boss ? 25 + (lvl - 1) * 5 : 8 + (lvl - 1) * 2;
}

/** Apply the field simulation's resolved kills and quest evidence in one save transaction. */
export function recordWildFieldCombat(
  p: Progression, map: WildMapId, stage: FieldStage, kills: number,
  monsterKills: Partial<Record<MonsterKind, number>>, bossDefeated: boolean,
  eligibleLegacies: readonly string[] = [],
): Applied | Rejection {
  const field = recordFieldKill(p, map, stage, kills, bossDefeated);
  if (!field.ok) return field;
  const goldEarned = fieldKillGoldReward(map, stage, kills, bossDefeated);
  let next = addGold(field.state, goldEarned);
  next = recordLanternQuestHunt(next, map, stage, monsterKills);
  next = recordLegacyKills(next, map, monsterKills, eligibleLegacies);
  next = recordCodexWildKills(next, map, monsterKills).state;
  if (map === 'forest' && (monsterKills.briarstalker ?? 0) > 0 && next.journalChapter === 2) {
    next = { ...next, journalFlags: { ...next.journalFlags, worldOneBriarClue: true } };
  }
  if (map === 'fields' && stage === 1 && kills > 0 && next.journalChapter === 6
    && next.claimedRankTasks.includes('w1-c6-01') && !next.claimedRankTasks.includes(LAST_DEFENSE)) {
    next = { ...next, journalFlags: { ...next.journalFlags, worldOneDefended: true } };
  }
  return recordMonsterKills(next, monsterKills);
}

export function recordWorldOneScoutMeeting(p: Progression): Applied | Rejection {
  if (p.journalChapter === 1 && !p.claimedRankTasks.includes('c1-visit-town')) {
    return recordJournalFlag(p, 'worldOneScoutMet');
  }
  if (p.journalChapter === 6) return recordJournalFlag(p, 'worldOneFinalBriefing');
  return { ok: false, reason: 'wrong-rank' };
}

/** Record that the player visited a location (used by Rank tasks such as visiting Lanternhold). */
export function recordVisitedLocation(p: Progression, loc: string): Applied | Rejection {
  if (!loc) return { ok: false, reason: 'already-visited' };
  const visited = p.visitedLocations.includes(loc);
  const returnsAfterAldren = loc === 'town' && p.journalFlags.worldOneAldrenDefeated && !p.journalFlags.worldOneReturned;
  if (visited && !returnsAfterAldren) return { ok: false, reason: 'already-visited' };
  return {
    ok: true,
    state: {
      ...p,
      visitedLocations: visited ? p.visitedLocations : [...p.visitedLocations, loc],
      journalFlags: returnsAfterAldren ? { ...p.journalFlags, worldOneReturned: true } : p.journalFlags,
    },
  };
}

/**
 * Claim a completed Adventurer's Journal task, Crypt milestone, or Achievement reward.
 * Grants Grave Marks, Crystals, Items, Titles, and Adventurer Rank EXP atomically,
 * auto-advancing Journal Chapter and Adventurer Rank when thresholds are reached.
 */
export function claimRankTask(
  p: Progression,
  taskId: string,
  devConfig: DevConfig = getDevConfig(),
): Applied | Rejection {
  const definition = RANK_TASK_BY_ID[taskId];
  if (!definition) return { ok: false, reason: 'unknown-task' };
  const claimId = definition.kind === 'tutorial' ? 'guide:' + taskId : taskId;
  if (p.claimedRankTasks.includes(claimId) || p.claimedRankTasks.includes(taskId)) {
    return { ok: false, reason: 'already-claimed' };
  }
  let task = definition;

  if (task.kind === 'chapter') {
    if (task.rank !== p.journalChapter) return { ok: false, reason: 'wrong-rank' };
    const evaluated = evaluateRankTasks(p, p.journalChapter).find((t) => t.def.id === taskId);
    if (!evaluated?.canClaim) return { ok: false, reason: 'not-completed' };
    task = evaluated.def;
  } else if (task.kind === 'tutorial') {
    const evaluated = evaluateTutorialTasks(p).find((t) => t.def.id === taskId && t.canClaim);
    if (!evaluated) return { ok: false, reason: 'not-completed' };
    task = evaluated.def;
  } else if (task.kind === 'milestone') {
    const evaluated = evaluateCryptMilestones(p).find((t) => t.def.id === taskId);
    if (!evaluated || !evaluated.completed) return { ok: false, reason: 'not-completed' };
  } else {
    const evaluated = evaluateAchievements(p).find((t) => t.def.id === taskId);
    if (!evaluated || !evaluated.completed) return { ok: false, reason: 'not-completed' };
  }

  const marksDelta = taskMarksReward(task, devConfig);
  const items = { ...p.items };
  if (task.consumeItems) {
    for (const [reqId, rawQty] of Object.entries(task.consumeItems)) {
      const qty = Math.max(0, Math.floor(rawQty));
      if (!reqId || qty <= 0) continue;
      if ((items[reqId] ?? 0) < qty) return { ok: false, reason: 'not-completed' };
      const left = (items[reqId] ?? 0) - qty;
      if (left > 0) items[reqId] = left;
      else delete items[reqId];
    }
  }
  if (task.reward.itemId) {
    const resolvedItem = task.reward.itemId === 'starter-weapon'
      ? starterWeaponForHero(p.starterHeroId)
      : task.reward.itemId;
    items[resolvedItem] = (items[resolvedItem] ?? 0) + 1;
  }
  if (task.reward.extraItems) {
    for (const [extraId, rawQty] of Object.entries(task.reward.extraItems)) {
      const qty = Math.max(0, Math.floor(rawQty));
      if (extraId && qty > 0) items[extraId] = (items[extraId] ?? 0) + qty;
    }
  }
  const cyanDelta = Math.max(0, Math.floor(task.reward.cyanCrystals ?? 0));
  const purpleDelta = Math.max(0, Math.floor(task.reward.purpleCrystals ?? 0));
  const rankXpDelta = Math.max(0, Math.floor(task.reward.rankXp ?? 0));
  const nextRankXp = p.adventurerRankXp + rankXpDelta;
  const xpStatus = adventurerRankFromXp(nextRankXp, p.adventurerRank);

  const earnedTitles = task.reward.title && !p.earnedTitles.includes(task.reward.title)
    ? [...p.earnedTitles, task.reward.title]
    : p.earnedTitles;
  const activeTitle = p.activeTitle ?? (task.reward.title ?? null);

  const claimedRankTasks = [...p.claimedRankTasks, claimId];
  let next: Progression = {
    ...p,
    marks: p.marks + marksDelta,
    materials: (cyanDelta > 0 || purpleDelta > 0)
      ? {
          cyanCrystal: p.materials.cyanCrystal + cyanDelta,
          purpleCrystal: p.materials.purpleCrystal + purpleDelta,
        }
      : p.materials,
    items,
    claimedRankTasks,
    adventurerRank: xpStatus.rank,
    adventurerRankXp: xpStatus.totalXp,
    earnedTitles,
    activeTitle,
  };

  if (task.kind === 'tutorial' && evaluateTutorialTasks(next).every((t) => t.claimed)) {
    next = { ...next, tutorialCompleted: true };
  }
  if (task.kind === 'chapter') {
    const afterTasks = evaluateRankTasks(next, next.journalChapter);
    if (
      next.journalChapter > 1 && next.journalChapter < JOURNAL_ALL_CHAPTERS_DONE
      && afterTasks.length > 0
      && afterTasks.every((t) => t.claimed)
    ) {
      next = {
        ...next,
        journalChapter: clampJournalChapter(next.journalChapter + 1),
      };
    }
  }
  return { ok: true, state: next };
}

export function continueToChapterTwo(p: Progression): Applied | Rejection {
  if (p.journalChapter !== 1) return { ok: false, reason: 'wrong-rank' };
  if (!canPromoteAdventurerRank(p) || p.activeParty.length < 2) {
    return { ok: false, reason: 'not-completed' };
  }
  return { ok: true, state: { ...p, journalChapter: 2, tutorialCompleted: true } };
}

export function setTutorialCompleted(p: Progression, completed: boolean): Applied | Rejection {
  if (p.tutorialCompleted === completed) return { ok: false, reason: 'unchanged' };
  return { ok: true, state: { ...p, tutorialCompleted: completed } };
}

export function markContextualSpotlightSeen(p: Progression, spotlightId: string): Applied | Rejection {
  if (!spotlightId || p.seenContextualSpotlights.includes(spotlightId)) {
    return { ok: false, reason: 'already-seen' };
  }
  return {
    ok: true,
    state: {
      ...p,
      seenContextualSpotlights: [...p.seenContextualSpotlights, spotlightId],
    },
  };
}

export function recordJournalFlag(p: Progression, flag: keyof JournalFlags): Applied | Rejection {
  if (p.journalFlags?.[flag]) return { ok: false, reason: 'already-set' };
  return {
    ok: true,
    state: {
      ...p,
      journalFlags: { ...p.journalFlags, [flag]: true },
    },
  };
}

export function setActiveTitle(p: Progression, title: string | null): Applied | Rejection {
  if (title !== null && !p.earnedTitles.includes(title)) {
    return { ok: false, reason: 'title-not-earned' };
  }
  if (p.activeTitle === title) return { ok: false, reason: 'unchanged' };
  return { ok: true, state: { ...p, activeTitle: title } };
}

export function resetTutorialForReplay(p: Progression, resetToChapter1 = false): Applied | Rejection {
  return {
    ok: true,
    state: {
      ...p,
      tutorialCompleted: false,
      ...(resetToChapter1 ? { seenContextualSpotlights: [] } : {}),
      ...(resetToChapter1 ? { journalChapter: 1, adventurerRank: 1, adventurerRankXp: 0 } : {}),
    },
  };
}

export function setAdventurerRank(p: Progression, rank: number): Applied | Rejection {
  const nextRank = clampAdventurerRank(rank);
  const nextChapter = nextRank >= MAX_ADVENTURER_RANK ? JOURNAL_ALL_CHAPTERS_DONE : clampJournalChapter(nextRank);
  const nextXp = minXpForRank(nextRank);
  if (p.adventurerRank === nextRank && p.journalChapter === nextChapter && p.adventurerRankXp === nextXp) {
    return { ok: false, reason: 'unchanged' };
  }
  return {
    ok: true,
    state: {
      ...p,
      adventurerRank: nextRank,
      adventurerRankXp: nextXp,
      journalChapter: nextChapter,
    },
  };
}

function normalizeRaidLogs(raw: unknown): RaidLogEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: RaidLogEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Partial<RaidLogEntry>;
    if (typeof e.id !== 'string' || (e.outcome !== 'victory' && e.outcome !== 'defeat')) continue;
    if (e.kind !== 'monster' && e.kind !== 'rival') continue;
    out.push({
      id: e.id,
      timestamp: nonNegInt(e.timestamp, 0),
      kind: e.kind,
      title: typeof e.title === 'string' ? e.title.slice(0, 60) : 'Raid',
      outcome: e.outcome,
      marksDelta: typeof e.marksDelta === 'number' && Number.isInteger(e.marksDelta) ? e.marksDelta : 0,
      cyanDelta: typeof e.cyanDelta === 'number' && Number.isInteger(e.cyanDelta) ? e.cyanDelta : 0,
      purpleDelta: typeof e.purpleDelta === 'number' && Number.isInteger(e.purpleDelta) ? e.purpleDelta : 0,
      defendersStanding: nonNegInt(e.defendersStanding, 0),
      defendersTotal: nonNegInt(e.defendersTotal, 0),
      raidersDefeated: nonNegInt(e.raidersDefeated, 0),
      raidersTotal: nonNegInt(e.raidersTotal, 0),
    });
    if (out.length >= 30) break;
  }
  return out;
}

function normalizeShopStock(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [id, val] of Object.entries(raw as Record<string, unknown>)) {
    const offerId = id === 'ranger' ? 'archer' : id;
    const offer = SHOP_OFFER_BY_ID[offerId];
    if (!offer) continue;
    if (typeof val === 'number' && Number.isInteger(val) && val >= 0) {
      out[offerId] = Math.min(offer.initialStock, val);
    }
  }
  return out;
}

const LEGACY_CLONE_IDS = new Set(['vanguard', 'pyromancer', 'cleric']);

function normalizeHiredTroops(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [id, val] of Object.entries(raw as Record<string, unknown>)) {
    const offerId = id === 'ranger' ? 'archer' : id;
    if (!SHOP_OFFER_BY_ID[offerId] && !LEGACY_CLONE_IDS.has(offerId)) continue;
    if (typeof val === 'number' && Number.isInteger(val) && val > 0) {
      out[offerId] = (out[offerId] ?? 0) + val;
    }
  }
  return out;
}

function normalizeDailyBounties(raw: unknown): DailyBountyState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { dateKey: '', progress: {}, claimedIds: [] };
  }
  const r = raw as Partial<DailyBountyState>;
  const dateKey = typeof r.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.dateKey) ? r.dateKey : '';
  const progress: Partial<Record<DailyBountyMetric, number>> = {};
  if (r.progress && typeof r.progress === 'object' && !Array.isArray(r.progress)) {
    for (const [k, v] of Object.entries(r.progress)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        progress[k as DailyBountyMetric] = Math.floor(v);
      }
    }
  }
  const claimedIds = [...new Set(strings(r.claimedIds))].filter((id) => Boolean(DAILY_BOUNTY_BY_ID[id]));
  return { dateKey, progress, claimedIds };
}

const BASE_PARTY_IDS = ['warden', 'wizard', 'priest', 'bard', 'merchant', 'rogue', 'ninja', 'brawler', 'crusader', 'gunner', 'reaper', 'dragoon', 'samurai', 'alchemist'] as const;
const DEFAULT_ACTIVE_PARTY = BASE_PARTY_IDS.slice(0, MAX_ACTIVE_PARTY);

function normalizeFormationPresets(raw: unknown): Progression['formationPresets'] {
  if (!Array.isArray(raw)) return [];
  const presets: Progression['formationPresets'] = [];
  for (const entry of raw) {
    if (!entry || typeof entry.name !== 'string' || !Array.isArray(entry.party)) continue;
    const name = entry.name.trim().slice(0, 32);
    if (!name || presets.some((preset) => preset.name === name)) continue;
    if (entry.party.length < 1 || !entry.party.every((id: unknown) => typeof id === 'string')) continue;
    const party = entry.party
      .slice(0, MAX_ACTIVE_PARTY)
      .map((id: string) => (id === 'ranger' ? 'archer' : id));
    presets.push({
      name,
      party,
      pattern: fitFormationPattern(entry.pattern, party.length - 1),
    });
  }
  return presets;
}

function normalizeActiveParty(
  raw: unknown,
  hired: Record<string, number>,
  rosterOwnershipV2 = false,
  starterHeroId: StarterHeroId | null = null,
): string[] {
  const fallback = rosterOwnershipV2 && starterHeroId ? [starterHeroId] : [...DEFAULT_ACTIVE_PARTY];
  if (!Array.isArray(raw)) return fallback;
  const available: Record<string, number> = rosterOwnershipV2
    ? (starterHeroId ? { [starterHeroId]: 1 } : {})
    : {
        warden: 1, wizard: 1, priest: 1, bard: 1, merchant: 1, rogue: 1,
        ninja: 1, brawler: 1, crusader: 1, gunner: 1, reaper: 1, dragoon: 1, samurai: 1, alchemist: 1,
      };
  for (const [id, count] of Object.entries(hired)) available[id] = (available[id] ?? 0) + count;
  const out: string[] = [];
  for (const rawId of raw) {
    if (typeof rawId !== 'string') continue;
    const id = rawId === 'ranger' ? 'archer' : rawId;
    const rem = available[id] ?? 0;
    // Cap active party at MAX_ACTIVE_PARTY; any extra owned troops remain in Reserve.
    if (rem > 0 && out.length < MAX_ACTIVE_PARTY) {
      out.push(id);
      available[id] = rem - 1;
    }
  }
  return out.length > 0 ? out : fallback;
}

function computeSkillCrystalRefund(raw: unknown): { cyan: number; purple: number } {
  const refund = { cyan: 0, purple: 0 };
  if (!raw || typeof raw !== 'object') return refund;
  for (const [id, val] of Object.entries(raw as Record<string, unknown>)) {
    const def = SKILL_BY_ID[canonicalSavedSkillId(id)];
    if (!def || def.kind === 'basic') continue;
    if (typeof val !== 'number' || !Number.isInteger(val) || val <= SKILL_MIN_LEVEL) continue;
    const capped = Math.min(id === LEGACY_RADIANT_BOLT ? 10 : def.maxLevel, val);
    for (let lvl = SKILL_MIN_LEVEL; lvl < capped; lvl++) {
      const cost = skillUpgradeCost(id === LEGACY_RADIANT_BOLT ? { ...def, maxLevel: 10 } : def, lvl);
      if (cost) {
        refund.cyan += cost.cyan;
        refund.purple += cost.purple;
      }
    }
  }
  return refund;
}

function normalizeSkillLevels(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [savedId, val] of Object.entries(raw as Record<string, unknown>)) {
    const id = canonicalSavedSkillId(savedId);
    const def = SKILL_BY_ID[id];
    if (!def || isInnateSkill(def)) continue;
    if (typeof val === 'number' && Number.isInteger(val) && val >= 1) {
      out[id] = Math.max(out[id] ?? 0, Math.min(def.maxLevel, val));
    }
  }
  return out;
}

function seedStarterEquipmentIfEmpty(
  items: Record<string, number>,
  equipped: Record<string, Partial<Record<EquipSlot, string>>>,
  equipInstances: Readonly<Record<string, EquipInstance>> = {},
): Record<string, number> {
  const hasAnyGear = Object.keys(items).some((id) => id in EQUIPMENT_BY_ID)
    || Object.keys(equipInstances).length > 0
    || Object.keys(equipped).length > 0;
  if (hasAnyGear) return items;
  return { ...STARTER_EQUIPMENT_BAG, ...items };
}

function normalizeEquipped(
  raw: unknown,
  equipInstances: Readonly<Record<string, EquipInstance>> = {},
): Record<string, Partial<Record<EquipSlot, string>>> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, Partial<Record<EquipSlot, string>>> = {};
  for (const [troopId, slots] of Object.entries(raw as Record<string, unknown>)) {
    const troop = CHARACTERS[troopId as CharacterId];
    if (!troop || !slots || typeof slots !== 'object') continue;
    const cleanSlots: Partial<Record<EquipSlot, string>> = {};
    for (const slot of EQUIP_SLOTS) {
      const ref = (slots as Record<string, unknown>)[slot];
      if (typeof ref !== 'string') continue;
      const item = resolveEquipDef(ref, equipInstances);
      if (!item || !canTroopEquip(troopId, troop.role, slot, item)) continue;
      cleanSlots[slot] = ref;
    }
    if (Object.keys(cleanSlots).length > 0) out[troopId] = cleanSlots;
  }
  return out;
}

function normalizeCustomEquipStats(raw: unknown): Record<string, EquipStats> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, EquipStats> = {};
  for (const [itemId, stats] of Object.entries(raw as Record<string, unknown>)) {
    if (!EQUIPMENT_BY_ID[itemId] || !stats || typeof stats !== 'object') continue;
    const clean: EquipStats = {};
    for (const key of EQUIP_STAT_KEYS) {
      const v = (stats as Record<string, unknown>)[key];
      if (typeof v === 'number' && Number.isFinite(v)) clean[key] = v;
    }
    if (Object.keys(clean).length > 0) out[itemId] = clean;
  }
  return out;
}

/** Count how many copies of `itemId` are currently equipped across all troops. */
export function equippedCountOf(p: Progression, itemId: string): number {
  let count = 0;
  for (const slots of Object.values(p.equipped)) {
    if (!slots) continue;
    for (const slot of EQUIP_SLOTS) {
      if (slots[slot] === itemId) count++;
    }
  }
  return count;
}

/** Spare unequipped copies of `itemRef` (plain itemId or `inst:<n>`) available to equip. */
export function availableEquipCount(p: Progression, itemRef: string): number {
  if (p.equipInstances && itemRef in p.equipInstances) {
    return equippedCountOf(p, itemRef) === 0 ? 1 : 0;
  }
  const owned = Math.max(0, Math.floor(p.items[itemRef] ?? 0));
  return Math.max(0, owned - equippedCountOf(p, itemRef));
}

/** Equip `itemRef` (plain itemId or `inst:<n>`) into `slot` for `troopId`, validating compatibility and available inventory. */
export function equipItem(
  p: Progression,
  troopId: string,
  slot: EquipSlot,
  itemRef: string,
  opts?: { admin?: boolean },
): Applied | Rejection {
  const troop = CHARACTERS[troopId as CharacterId];
  if (!troop) return { ok: false, reason: 'unknown-troop' };
  const item = resolveEquipDef(itemRef, p.equipInstances);
  if (!item) return { ok: false, reason: 'unknown-item' };
  if (!canTroopEquip(troopId, troop.role, slot, item)) {
    return { ok: false, reason: 'incompatible-slot-or-troop' };
  }
  const adminWeapon = Boolean(opts?.admin && slot === 'weapon' && item.kind === 'weapon');

  const currentInSlot = p.equipped[troopId]?.[slot];
  if (currentInSlot === itemRef) return { ok: true, state: p };
  if (!adminWeapon && availableEquipCount(p, itemRef) <= 0) return { ok: false, reason: 'none-available' };

  const nextUnseen = (p.unseenEquipUpgrades ?? []).filter((id) => id !== itemRef);
  const nextNewItems = (p.newItems ?? []).filter((id) => id !== itemRef);
  return {
    ok: true,
    state: {
      ...p,
      unseenEquipUpgrades: nextUnseen,
      newItems: nextNewItems,
      equipped: {
        ...p.equipped,
        [troopId]: {
          ...p.equipped[troopId],
          [slot]: itemRef,
        },
      },
    },
  };
}

/**
 * Reconcile `newItems` and `itemAcquiredAt` between `previous` and `next`.
 * Marks brand-new stackable items (`0 → 1+`) and newly created rolled gear instances
 * (`equipInstances`) as NEW with strictly increasing acquisition order, and prunes
 * entries that are no longer owned.
 */
export function trackNewlyAcquiredItems(
  previous: Progression,
  next: Progression,
  now = Date.now(),
): Progression {
  const prevItems = previous.items ?? {};
  const nextItems = next.items ?? {};
  const prevInstances = previous.equipInstances ?? {};
  const nextInstances = next.equipInstances ?? {};

  const ownsNext = (id: string) => (nextItems[id] ?? 0) > 0 || id in nextInstances;
  const acquired: string[] = [];

  for (const [id, qty] of Object.entries(nextItems)) {
    if (qty > 0 && (prevItems[id] ?? 0) <= 0) {
      acquired.push(id);
    }
  }
  for (const instId of Object.keys(nextInstances)) {
    if (!(instId in prevInstances)) {
      acquired.push(instId);
    }
  }

  const baseNew = next.newItems ?? [];
  const prunedNew = baseNew.filter(ownsNext);
  const baseAcquiredAt = next.itemAcquiredAt ?? {};
  let prunedAcquired = false;
  let maxSeq = 0;
  for (const val of Object.values(previous.itemAcquiredAt ?? {})) {
    if (val > maxSeq) maxSeq = val;
  }
  const nextAcquiredAt: Record<string, number> = {};
  for (const [id, val] of Object.entries(baseAcquiredAt)) {
    if (!ownsNext(id)) {
      prunedAcquired = true;
      continue;
    }
    nextAcquiredAt[id] = val;
    if (val > maxSeq) maxSeq = val;
  }

  const prunedNewChanged = prunedNew.length !== baseNew.length;
  if (acquired.length === 0 && !prunedNewChanged && !prunedAcquired) {
    return next;
  }

  const nextNewSet = new Set(prunedNew);
  let seq = Math.max(Math.floor(now) - 1, maxSeq);
  for (const id of acquired) {
    seq += 1;
    nextAcquiredAt[id] = seq;
    nextNewSet.add(id);
  }

  return {
    ...next,
    newItems: [...nextNewSet],
    itemAcquiredAt: nextAcquiredAt,
  };
}

/** Clear one or more item IDs / instance refs from the NEW badge list. */
export function clearNewItems(p: Progression, itemIds: readonly string[]): Applied | Rejection {
  const cur = p.newItems ?? [];
  if (cur.length === 0 || itemIds.length === 0) return { ok: false, reason: 'nothing-to-clear' };
  const drop = new Set(itemIds);
  const next = cur.filter((id) => !drop.has(id));
  if (next.length === cur.length) return { ok: false, reason: 'nothing-to-clear' };
  return { ok: true, state: { ...p, newItems: next } };
}

/** Stable-sort bag entries newest-acquired first using `itemAcquiredAt`. */
export function sortNewestFirst<T>(
  entries: readonly T[],
  getRef: (entry: T) => string | null,
  itemAcquiredAt: Readonly<Record<string, number>> = {},
): T[] {
  return entries
    .map((entry, index) => {
      const ref = getRef(entry);
      const seq = ref ? (itemAcquiredAt[ref] ?? 0) : 0;
      return { entry, index, seq };
    })
    .sort((a, b) => (b.seq - a.seq) || (a.index - b.index))
    .map((x) => x.entry);
}

/** Register newly acquired equipment IDs or instance refs as unseen upgrades (one-time red dot). */
export function markUnseenEquipUpgrades(p: Progression, itemIds: readonly string[]): Applied | Rejection {
  const cur = p.unseenEquipUpgrades ?? [];
  const next = [...cur];
  let added = false;
  for (const id of itemIds) {
    if (!EQUIPMENT_BY_ID[id] && !p.equipInstances?.[id]) continue;
    if (!next.includes(id)) {
      next.push(id);
      added = true;
    }
  }
  if (!added) return { ok: false, reason: 'already-marked' };
  return { ok: true, state: { ...p, unseenEquipUpgrades: next } };
}

/** Clear one or more equipment IDs from the unseen upgrade red dot list. */
export function clearUnseenEquipUpgrades(p: Progression, itemIds: readonly string[]): Applied | Rejection {
  const cur = p.unseenEquipUpgrades ?? [];
  if (cur.length === 0 || itemIds.length === 0) return { ok: false, reason: 'nothing-to-clear' };
  const drop = new Set(itemIds);
  const next = cur.filter((id) => !drop.has(id));
  if (next.length === cur.length) return { ok: false, reason: 'nothing-to-clear' };
  return { ok: true, state: { ...p, unseenEquipUpgrades: next } };
}

/** Clear `slot` on `troopId`. */
export function unequipItem(p: Progression, troopId: string, slot: EquipSlot): Applied | Rejection {
  const troop = CHARACTERS[troopId as CharacterId];
  if (!troop) return { ok: false, reason: 'unknown-troop' };
  const current = p.equipped[troopId];
  if (!current?.[slot]) return { ok: true, state: p };
  const nextTroopSlots = { ...current };
  delete nextTroopSlots[slot];
  const nextEquipped = { ...p.equipped };
  if (Object.keys(nextTroopSlots).length === 0) delete nextEquipped[troopId];
  else nextEquipped[troopId] = nextTroopSlots;
  return { ok: true, state: { ...p, equipped: nextEquipped } };
}

/** Clear every equipped slot on `troopId`, returning all items to the spare pool. */
export function unequipAllItems(p: Progression, troopId: string): Applied | Rejection {
  const troop = CHARACTERS[troopId as CharacterId];
  if (!troop) return { ok: false, reason: 'unknown-troop' };
  const current = p.equipped[troopId];
  if (!current || Object.keys(current).length === 0) return { ok: true, state: p };
  const nextEquipped = { ...p.equipped };
  delete nextEquipped[troopId];
  return { ok: true, state: { ...p, equipped: nextEquipped } };
}

/** Save custom stat overrides for an equipment item. */
export function setCustomEquipStats(
  p: Progression,
  itemId: string,
  stats: EquipStats,
): Applied | Rejection {
  if (!EQUIPMENT_BY_ID[itemId]) return { ok: false, reason: 'unknown-item' };
  const clean: EquipStats = {};
  for (const key of EQUIP_STAT_KEYS) {
    const v = stats[key];
    if (typeof v === 'number' && Number.isFinite(v)) clean[key] = v;
  }
  const nextCustom = { ...p.customEquipStats };
  if (Object.keys(clean).length === 0) delete nextCustom[itemId];
  else nextCustom[itemId] = clean;
  return { ok: true, state: { ...p, customEquipStats: nextCustom } };
}

/** Reset an equipment item's stats back to its default JSON config values. */
export function resetCustomEquipStats(p: Progression, itemId: string): Applied | Rejection {
  if (!EQUIPMENT_BY_ID[itemId]) return { ok: false, reason: 'unknown-item' };
  if (!(itemId in p.customEquipStats)) return { ok: true, state: p };
  const nextCustom = { ...p.customEquipStats };
  delete nextCustom[itemId];
  return { ok: true, state: { ...p, customEquipStats: nextCustom } };
}

function normalizeGacha(raw: unknown): GachaSave {
  const r = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  return {
    pity: nonNegInt(r.pity, 0), skinPity: nonNegInt(r.skinPity, 0),
    shards: nonNegInt(r.shards, 0), summons: nonNegInt(r.summons, 0),
  };
}

function normalizeSkins(raw: unknown): SkinSave {
  const r = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const owned = [...new Set(strings(r.owned))];
  const equipped: Record<string, string> = {};
  if (r.equipped && typeof r.equipped === 'object') {
    for (const [cls, skin] of Object.entries(r.equipped)) if (typeof skin === 'string' && owned.includes(skin)) equipped[cls] = skin;
  }
  return { owned, equipped };
}

function normalizeIntRecord(raw: unknown, min: number, max: number): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const clamped = Math.min(max, Math.max(min, Math.floor(v)));
    if (clamped > 0 && k.trim()) out[k] = clamped;
  }
  return out;
}

function normalizeFavoriteItems(raw: unknown): Record<string, boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v === true && k.trim()) out[k] = true;
  }
  return out;
}

/** Toggle whether `itemId` is marked as a favorite (protected from selling). */
export function toggleFavoriteItem(p: Progression, itemId: string): Applied | Rejection {
  if (!itemId) return { ok: false, reason: 'unknown-item' };
  const next = { ...p.favoriteItems };
  if (next[itemId]) delete next[itemId];
  else next[itemId] = true;
  return { ok: true, state: { ...p, favoriteItems: next } };
}

export interface GuildWarClaim {
  warId: string;
  tier: number;
  marks: number;
  cyanCrystals: number;
  purpleCrystals: number;
  items: readonly string[];
  trophies: number;
}

/** Credit Guild War victory rewards once per warId and advance guildWarRank when clearing the highest unlocked tier. */
export function claimGuildWarReward(p: Progression, claim: GuildWarClaim): Applied | Rejection {
  if (!claim.warId || p.claimedGuildWars.includes(claim.warId)) {
    return { ok: false, reason: 'already-claimed' };
  }
  const nextItems = { ...p.items };
  for (const itemId of claim.items) {
    if (!itemId) continue;
    nextItems[itemId] = (nextItems[itemId] ?? 0) + 1;
  }
  const nextRank = claim.tier >= p.guildWarRank ? Math.min(5, p.guildWarRank + 1) : p.guildWarRank;
  return {
    ok: true,
    state: {
      ...p,
      marks: p.marks + Math.max(0, Math.floor(claim.marks)),
      materials: {
        cyanCrystal: p.materials.cyanCrystal + Math.max(0, Math.floor(claim.cyanCrystals)),
        purpleCrystal: p.materials.purpleCrystal + Math.max(0, Math.floor(claim.purpleCrystals)),
      },
      items: nextItems,
      guildWarTrophies: p.guildWarTrophies + Math.max(0, Math.floor(claim.trophies)),
      guildWarRank: nextRank,
      claimedGuildWars: [...p.claimedGuildWars, claim.warId],
      dailyBounties: bumpDailyBountyState(p.dailyBounties, 'guildWarWins', 1),
    },
  };
}
