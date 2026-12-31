// Live Developer Control Panel configuration.
// Controls global gameplay rates (EXP, Drops, Grave Marks) and feature-gating overrides.
// Safe to import in both browser and Node/Vitest environments.

export type FeatureOverride = 'auto' | 'unlocked' | 'locked' | 'hidden';

export interface DevConfig {
  /** Global combat & quest EXP multiplier (default 1). */
  expRate: number;
  /** Global monster loot drop-chance multiplier (default 1). */
  dropRate: number;
  /** Global Grave Marks reward multiplier (default 1). */
  marksRate: number;
  /** When false, all Rank-gated HUD buttons and World Map regions are immediately unlocked. */
  featureGatingEnabled: boolean;
  /** When true, Field Stages 01–05 are all unlocked on every wild map. */
  unlockAllFieldStages: boolean;
  /** When true, bypasses Adventurer Rank gates on Active Party Slots (1–5) and Shop Hero unlocks. */
  bypassRankHeroGates: boolean;
  /** When true, the standalone Mining Site feature is open to all players; when false, admin-only. */
  miningSiteOpenToAll: boolean;
  /** Allows verified admins to enter the Crypt while it is being redesigned. */
  cryptAdminPreview: boolean;
  /** Opens the Crypt to players from Chapter III. */
  cryptPublicAccess: boolean;
  /** Enables direct purchases of exclusive classes in the shop. */
  exclusiveClassShopOpen: boolean;
  /** Per-feature visibility overrides keyed by FeatureId. */
  featureOverrides: Record<string, FeatureOverride>;
}

const STORAGE_KEY = 'lantern.devConfig.v1';
const CHANGE_EVENT = 'lantern:dev-config-changed';

export const DEFAULT_DEV_CONFIG: Readonly<DevConfig> = Object.freeze({
  expRate: 1,
  dropRate: 1,
  marksRate: 1,
  featureGatingEnabled: true,
  unlockAllFieldStages: false,
  bypassRankHeroGates: false,
  miningSiteOpenToAll: false,
  cryptAdminPreview: false,
  cryptPublicAccess: false,
  exclusiveClassShopOpen: false,
  featureOverrides: {},
});

function clampRate(value: unknown, fallback = 1): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0.1, Math.min(50, Math.round(n * 100) / 100));
}

function normalizeOverride(value: unknown): FeatureOverride {
  if (value === 'unlocked' || value === 'locked' || value === 'hidden' || value === 'auto') {
    return value;
  }
  return 'auto';
}

export function normalizeDevConfig(raw: unknown): DevConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_DEV_CONFIG, featureOverrides: {} };
  }
  const obj = raw as Partial<DevConfig>;
  const overrides: Record<string, FeatureOverride> = {};
  if (obj.featureOverrides && typeof obj.featureOverrides === 'object') {
    for (const [k, v] of Object.entries(obj.featureOverrides)) {
      const norm = normalizeOverride(v);
      if (norm !== 'auto') overrides[k] = norm;
    }
  }
  return {
    expRate: clampRate(obj.expRate, 1),
    dropRate: clampRate(obj.dropRate, 1),
    marksRate: clampRate(obj.marksRate, 1),
    featureGatingEnabled: typeof obj.featureGatingEnabled === 'boolean' ? obj.featureGatingEnabled : true,
    unlockAllFieldStages: typeof obj.unlockAllFieldStages === 'boolean' ? obj.unlockAllFieldStages : false,
    bypassRankHeroGates: typeof obj.bypassRankHeroGates === 'boolean' ? obj.bypassRankHeroGates : false,
    miningSiteOpenToAll: typeof obj.miningSiteOpenToAll === 'boolean' ? obj.miningSiteOpenToAll : false,
    cryptAdminPreview: obj.cryptAdminPreview === true,
    cryptPublicAccess: obj.cryptPublicAccess === true,
    exclusiveClassShopOpen: obj.exclusiveClassShopOpen === true,
    featureOverrides: overrides,
  };
}

let cachedConfig: DevConfig | null = null;
const listeners = new Set<(cfg: DevConfig) => void>();

function readFromStorage(): DevConfig {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) return normalizeDevConfig(JSON.parse(raw));
    }
  } catch { /* ignore storage errors */ }
  return { ...DEFAULT_DEV_CONFIG, featureOverrides: {} };
}

function writeToStorage(cfg: DevConfig): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
    }
  } catch { /* ignore storage errors */ }
}

function notify(cfg: DevConfig): void {
  for (const fn of listeners) fn(cfg);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: cfg }));
  }
}

export function getDevConfig(): DevConfig {
  if (!cachedConfig) cachedConfig = readFromStorage();
  return cachedConfig;
}

export function updateDevConfig(patch: Partial<DevConfig>): DevConfig {
  const prev = getDevConfig();
  const next = normalizeDevConfig({
    ...prev,
    ...patch,
    featureOverrides: patch.featureOverrides !== undefined ? patch.featureOverrides : prev.featureOverrides,
  });
  cachedConfig = next;
  writeToStorage(next);
  notify(next);
  return next;
}

export function setFeatureOverride(featureId: string, override: FeatureOverride): DevConfig {
  const prev = getDevConfig();
  const nextOverrides = { ...prev.featureOverrides };
  if (override === 'auto') delete nextOverrides[featureId];
  else nextOverrides[featureId] = override;
  return updateDevConfig({ featureOverrides: nextOverrides });
}

export function resetDevConfig(): DevConfig {
  cachedConfig = { ...DEFAULT_DEV_CONFIG, featureOverrides: {} };
  writeToStorage(cachedConfig);
  notify(cachedConfig);
  return cachedConfig;
}

export function onDevConfigChange(fn: (cfg: DevConfig) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Scale an integer XP reward by the live global EXP rate. */
export function applyExpRate(baseXp: number, cfg: DevConfig = getDevConfig()): number {
  if (baseXp <= 0) return 0;
  return Math.max(1, Math.round(baseXp * cfg.expRate));
}

/** Scale a drop chance (0..1) by the live global Drop rate. */
export function applyDropRate(baseChance: number, cfg: DevConfig = getDevConfig()): number {
  if (baseChance <= 0) return 0;
  return Math.min(1, baseChance * cfg.dropRate);
}

/** Scale a Grave Marks reward by the live global Marks rate. */
export function applyMarksRate(baseMarks: number, cfg: DevConfig = getDevConfig()): number {
  if (baseMarks <= 0) return 0;
  return Math.max(1, Math.round(baseMarks * cfg.marksRate));
}
