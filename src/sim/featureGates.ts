// Progressive feature & map unlocking by Journal Chapter, mid-chapter steps, and Crypt clears,
// with Developer Control Panel overrides and backwards-compatible rank support.
// See CHAPTER_PROGRESSION.md for the living Feature Unlock Matrix.
// Pure simulation module (no Phaser).

import { JOURNAL_ALL_CHAPTERS_DONE } from './adventurerRank';
import { getDevConfig, type DevConfig, type FeatureOverride } from './devConfig';
import type { Progression } from './progression';

export type DockFeatureId =
  | 'shop'
  | 'summon'
  | 'workers'
  | 'monsterCodex'
  | 'monsterAlbum'
  | 'raids'
  | 'dummyTest'
  | 'enchanting'
  | 'alchemy'
  | 'bossRaid'
  | 'battleArena'
  | 'guildWar';

export type MapFeatureId =
  | 'tutorial'
  | 'town'
  | 'fields'
  | 'crypt'
  | 'forest'
  | 'steppe'
  | 'steppetown'
  | 'mirewood'
  | 'frostveil'
  | 'frostveiltown';

export type FeatureId = DockFeatureId | MapFeatureId;

export type FeatureVisibility = 'unlocked' | 'locked' | 'hidden';

export interface FeatureGateDef {
  id: FeatureId;
  label: string;
  category: 'dock' | 'map';
  /** Journal Chapter (1..6, where 6 = all 5 chapters done) that unlocks this feature. */
  unlockRank: number;
  /** Optional mid-chapter Journal task ID that unlocks this feature inside `unlockRank`. */
  requiresTaskId?: string;
  /** Optional Crypt level requirement (unlocks early if Crypt level is already cleared). */
  requiresCryptLevel?: number;
  /** When true, feature is visible & unlocked ONLY for verified admin accounts (hidden for everyone else). */
  adminOnly?: boolean;
  /** Exact player-facing requirement shown when locked. */
  unlockRequirement: string;
}

export const FEATURE_GATES: readonly FeatureGateDef[] = [
  // Chapter 1 (1-1) — Starter beginner clearing
  {
    id: 'tutorial',
    label: 'Tutorial Field',
    category: 'map',
    unlockRank: 1,
    unlockRequirement: 'Available from the start',
  },

  // Chapter 1 (Step 1-3 claimed) — Emberstead Fields, Shop, Summon & Lanternhold Town
  {
    id: 'fields',
    label: 'Emberstead Fields',
    category: 'map',
    unlockRank: 1,
    requiresTaskId: 'r1-level-and-point',
    unlockRequirement: 'Complete Step 1-3 (A Little Stronger) to unlock Emberstead Fields',
  },
  {
    id: 'shop',
    label: 'Shop',
    category: 'dock',
    unlockRank: 1,
    requiresTaskId: 'r1-level-and-point',
    unlockRequirement: 'Complete Step 1-3 (A Little Stronger) to unlock Shop',
  },
  {
    id: 'summon',
    label: 'Summon',
    category: 'dock',
    unlockRank: 1,
    requiresTaskId: 'r1-level-and-point',
    unlockRequirement: 'Complete Step 1-3 (A Little Stronger) to unlock Summon',
  },
  {
    id: 'town',
    label: 'Lanternhold Town',
    category: 'map',
    unlockRank: 1,
    requiresTaskId: 'r1-level-and-point',
    unlockRequirement: 'Complete Step 1-3 (A Little Stronger) to unlock Lanternhold Town',
  },
  {
    id: 'monsterAlbum',
    label: 'Monster Album',
    category: 'dock',
    unlockRank: 1,
    requiresTaskId: 'r1-level-and-point',
    unlockRequirement: 'Complete Step 1-3 (A Little Stronger) to unlock Monster Album',
  },
  {
    id: 'monsterCodex',
    label: 'Monster Album',
    category: 'dock',
    unlockRank: 1,
    requiresTaskId: 'r1-level-and-point',
    unlockRequirement: 'Complete Step 1-3 (A Little Stronger) to unlock Monster Album',
  },

  // Chapter 2 — The Crypt & Gloamroot Forest (after Emberstead 05 boss)
  {
    id: 'crypt',
    label: 'The Crypt',
    category: 'map',
    unlockRank: 2,
    unlockRequirement: 'Defeat the Two-Headed Serpent in Emberstead Fields 05 (Chapter I) to unlock The Crypt',
  },
  {
    id: 'forest',
    label: 'Gloamroot Forest',
    category: 'map',
    unlockRank: 2,
    unlockRequirement: 'Complete Chapter I · Emberstead & Lanternhold to unlock Gloamroot Forest',
  },

  // Chapter 2 (Step 2-1 claimed or Crypt Lv 1 cleared) — Workers
  {
    id: 'workers',
    label: 'Workers',
    category: 'dock',
    unlockRank: 2,
    requiresTaskId: 'c2-crypt-1',
    requiresCryptLevel: 1,
    unlockRequirement: 'Clear The Crypt Level 1 (Step 2-1) to unlock Workers',
  },

  // Chapter 3 (or Crypt Lv 5 cleared) — Boss Raid, Battle Arena, Sunscar Steppe & Steppe Town
  {
    id: 'bossRaid',
    label: 'Boss Raid',
    category: 'dock',
    unlockRank: 3,
    requiresCryptLevel: 5,
    unlockRequirement: 'Clear The Crypt Level 5 (Step 2-10) to unlock Boss Raid',
  },
  {
    id: 'battleArena',
    label: 'Battle Arena',
    category: 'dock',
    unlockRank: 1,
    adminOnly: true,
    unlockRequirement: 'Admin only',
  },
  {
    id: 'steppe',
    label: 'Sunscar Steppe',
    category: 'map',
    unlockRank: 3,
    unlockRequirement: 'Complete Chapter II · The Crypt & Workers (Crypt Level 5) to unlock Sunscar Steppe',
  },
  {
    id: 'steppetown',
    label: 'Steppe Town',
    category: 'map',
    unlockRank: 3,
    unlockRequirement: 'Complete Chapter II · The Crypt & Workers (Crypt Level 5) to unlock Steppe Town',
  },

  // Chapter 3 (Step 3-2 claimed) — Enchanting, Alchemy, Home Raids, Dummy Test
  {
    id: 'enchanting',
    label: 'Enchanting',
    category: 'dock',
    unlockRank: 3,
    requiresTaskId: 'c3-visit-steppetown',
    unlockRequirement: 'Visit Steppe Town (Step 3-2) to unlock Enchanting',
  },
  {
    id: 'alchemy',
    label: 'Alchemy',
    category: 'dock',
    unlockRank: 3,
    requiresTaskId: 'c3-visit-steppetown',
    unlockRequirement: 'Visit Steppe Town (Step 3-2) to unlock Alchemy',
  },
  {
    id: 'raids',
    label: 'Home Raids',
    category: 'dock',
    unlockRank: 3,
    requiresTaskId: 'c3-visit-steppetown',
    unlockRequirement: 'Visit Steppe Town (Step 3-2) to unlock Home Raids',
  },
  {
    id: 'dummyTest',
    label: 'Dummy Test',
    category: 'dock',
    unlockRank: 1,
    adminOnly: true,
    unlockRequirement: 'Admin only',
  },

  // Chapter 4 — Mirewood Fen (driven by Sunscar Steppe 05 boss clear)
  {
    id: 'mirewood',
    label: 'Mirewood Fen',
    category: 'map',
    unlockRank: 4,
    unlockRequirement: 'Defeat Kharok in Sunscar Steppe 05 (Chapter III) to unlock Mirewood Fen',
  },

  // Chapter 5 — Frostveil Field & Frostveil Town (driven by Mirewood Fen 05 boss clear)
  {
    id: 'frostveil',
    label: 'Frostveil Field',
    category: 'map',
    unlockRank: 5,
    unlockRequirement: 'Defeat Mycelion in Mirewood Fen 05 (Chapter IV) to unlock Frostveil Field',
  },
  {
    id: 'frostveiltown',
    label: 'Frostveil Town',
    category: 'map',
    unlockRank: 5,
    unlockRequirement: 'Defeat Mycelion in Mirewood Fen 05 (Chapter IV) to unlock Frostveil Town',
  },

  // Chapter 5 Complete (journalChapter = 6) — Guild War (driven by Frostveil Field 05 boss clear)
  {
    id: 'guildWar',
    label: 'Guild War',
    category: 'dock',
    unlockRank: JOURNAL_ALL_CHAPTERS_DONE,
    unlockRequirement: 'Defeat Skarr in Frostveil Field 05 (Chapter V) to unlock Guild War',
  },
];

export const FEATURE_GATE_BY_ID: Readonly<Record<FeatureId, FeatureGateDef>> = Object.fromEntries(
  FEATURE_GATES.map((g) => [g.id, g]),
) as Record<FeatureId, FeatureGateDef>;

export type GateContext =
  | number
  | Pick<Progression, 'journalChapter' | 'cryptHighestCleared' | 'claimedRankTasks' | 'adventurerRank'>;

function extractGateContext(ctx: GateContext): {
  chapter: number;
  cryptHighestCleared: number;
  claimedTasks: readonly string[];
} {
  if (typeof ctx === 'number') {
    // Numeric fallback: treat as chapter level (and if >= 3, assume matching crypt clear).
    return {
      chapter: ctx,
      cryptHighestCleared: ctx >= 3 ? 5 : 0,
      claimedTasks: [],
    };
  }
  return {
    chapter: ctx.journalChapter,
    cryptHighestCleared: ctx.cryptHighestCleared,
    claimedTasks: ctx.claimedRankTasks ?? [],
  };
}

/**
 * Determine whether a gated feature is unlocked, shown with a lock badge (near-term preview),
 * or hidden completely (far-away endgame mode).
 */
export function resolveFeatureVisibility(
  featureId: FeatureId,
  ctx: GateContext,
  devConfig: DevConfig = getDevConfig(),
  isAdmin = false,
): FeatureVisibility {
  const def = FEATURE_GATE_BY_ID[featureId];
  if (def?.adminOnly) {
    return isAdmin ? 'unlocked' : 'hidden';
  }

  if (!devConfig.featureGatingEnabled) return 'unlocked';
  const override: FeatureOverride | undefined = devConfig.featureOverrides[featureId];
  if (override && override !== 'auto') return override;

  if (!def) return 'unlocked';

  const { chapter, cryptHighestCleared, claimedTasks } = extractGateContext(ctx);

  // Mid-chapter step gate (e.g. Shop/Town at Step 1-3, Workers at Step 2-1, Enchanting/Alchemy at Step 3-2).
  if (def.requiresTaskId) {
    if (
      chapter > def.unlockRank
      || (chapter === def.unlockRank && claimedTasks.includes(def.requiresTaskId))
      || (def.requiresCryptLevel !== undefined && cryptHighestCleared >= def.requiresCryptLevel)
    ) {
      return 'unlocked';
    }
    if (chapter === def.unlockRank) return 'locked';
    return 'hidden';
  }

  // Crypt-clear milestone gate (Boss Raid & Battle Arena: Crypt Lv 5 or Chapter 3+).
  if (def.requiresCryptLevel !== undefined) {
    if (
      cryptHighestCleared >= def.requiresCryptLevel
      || claimedTasks.includes('c2-crypt-5')
      || claimedTasks.includes('ms-crypt-5')
      || chapter >= def.unlockRank
    ) {
      return 'unlocked';
    }
    if (chapter === def.unlockRank - 1) return 'locked';
    return 'hidden';
  }

  if (chapter >= def.unlockRank) return 'unlocked';
  if (chapter === def.unlockRank - 1) return 'locked';
  return 'hidden';
}

export function isFeatureUnlocked(
  featureId: FeatureId,
  ctx: GateContext,
  devConfig: DevConfig = getDevConfig(),
  isAdmin = false,
): boolean {
  return resolveFeatureVisibility(featureId, ctx, devConfig, isAdmin) === 'unlocked';
}

export function featureLockTooltip(featureId: FeatureId, devConfig: DevConfig = getDevConfig()): string {
  const def = FEATURE_GATE_BY_ID[featureId];
  if (devConfig.featureOverrides[featureId] === 'locked') {
    return def ? `${def.label} — Coming Soon` : 'Coming Soon';
  }
  if (!def) return 'Locked';
  return def.unlockRequirement;
}
