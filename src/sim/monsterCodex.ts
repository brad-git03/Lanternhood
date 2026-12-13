// Pure Monster Codex (Wild Field Bestiary) simulation module (no Phaser/DOM).
// Tracks kills exclusively on the 4 Wild Field maps (Emberstead Fields, Sunscar Steppe,
// Mirewood Fen, Frostveil Field), manages kill milestones that grant Monster Codex EXP,
// keeps monsters silhouetted until their 1-kill milestone is claimed, and computes
// cumulative party-wide bonus stats from Monster Codex Level (Lv 1..20).

import type { CombatStats } from './characters';
import type { MonsterKind } from './monsters';
import type { Applied, Progression, Rejection } from './progression';

export const CODEX_WILD_MAP_IDS = ['fields', 'steppe', 'mirewood', 'frostveil'] as const;
export type CodexMapId = (typeof CODEX_WILD_MAP_IDS)[number];

export interface CodexMapDef {
  id: CodexMapId;
  name: string;
  subtitle: string;
  monsters: readonly CodexMonsterId[];
}

export interface CodexMilestoneDef {
  kills: number;
  exp: number;
}

export const NORMAL_CODEX_MILESTONES: readonly CodexMilestoneDef[] = [
  { kills: 1, exp: 50 },
  { kills: 500, exp: 150 },
  { kills: 1000, exp: 250 },
  { kills: 5000, exp: 450 },
  { kills: 10000, exp: 700 },
  { kills: 20000, exp: 1000 },
];

export const BOSS_CODEX_MILESTONES: readonly CodexMilestoneDef[] = [
  { kills: 1, exp: 150 },
  { kills: 50, exp: 300 },
  { kills: 100, exp: 500 },
  { kills: 250, exp: 850 },
  { kills: 1000, exp: 1400 },
];

export interface CodexMonsterDef {
  monsterId: CodexMonsterId;
  mapId: CodexMapId;
  isBoss: boolean;
}

export const CODEX_MONSTERS = [
  // Emberstead Fields
  { monsterId: 'earthlime', mapId: 'fields', isBoss: false },
  { monsterId: 'earthliar', mapId: 'fields', isBoss: false },
  { monsterId: 'treant', mapId: 'fields', isBoss: false },
  { monsterId: 'skeleton', mapId: 'fields', isBoss: false },
  { monsterId: 'two-headed-serpent', mapId: 'fields', isBoss: true },
  // Sunscar Steppe
  { monsterId: 'dune-stalker', mapId: 'steppe', isBoss: false },
  { monsterId: 'sunscale-scorpion', mapId: 'steppe', isBoss: false },
  { monsterId: 'dustwisp', mapId: 'steppe', isBoss: false },
  { monsterId: 'kharok', mapId: 'steppe', isBoss: true },
  // Mirewood Fen
  { monsterId: 'sporeling-dasher', mapId: 'mirewood', isBoss: false },
  { monsterId: 'blightcap-brute', mapId: 'mirewood', isBoss: false },
  { monsterId: 'gloomspore-puffball', mapId: 'mirewood', isBoss: false },
  { monsterId: 'mycelion', mapId: 'mirewood', isBoss: true },
  // Frostveil Field
  { monsterId: 'rimefang-wolf', mapId: 'frostveil', isBoss: false },
  { monsterId: 'frostback-brute', mapId: 'frostveil', isBoss: false },
  { monsterId: 'cryowisp', mapId: 'frostveil', isBoss: false },
  { monsterId: 'skarr', mapId: 'frostveil', isBoss: true },
] as const;

export type CodexMonsterId = (typeof CODEX_MONSTERS)[number]['monsterId'];

export const CODEX_MAPS: readonly CodexMapDef[] = [
  {
    id: 'fields',
    name: 'Emberstead Fields',
    subtitle: 'Meadows & Woods',
    monsters: ['earthlime', 'earthliar', 'treant', 'skeleton', 'two-headed-serpent'],
  },
  {
    id: 'steppe',
    name: 'Sunscar Steppe',
    subtitle: 'Scorched Savanna',
    monsters: ['dune-stalker', 'sunscale-scorpion', 'dustwisp', 'kharok'],
  },
  {
    id: 'mirewood',
    name: 'Mirewood Fen',
    subtitle: 'Spore Marshland',
    monsters: ['sporeling-dasher', 'blightcap-brute', 'gloomspore-puffball', 'mycelion'],
  },
  {
    id: 'frostveil',
    name: 'Frostveil Field',
    subtitle: 'Frozen Tundra',
    monsters: ['rimefang-wolf', 'frostback-brute', 'cryowisp', 'skarr'],
  },
];

const CODEX_MONSTER_BY_ID: ReadonlyMap<string, CodexMonsterDef> = new Map(
  CODEX_MONSTERS.map((entry) => [entry.monsterId, entry]),
);

const CODEX_WILD_MAP_SET: ReadonlySet<string> = new Set(CODEX_WILD_MAP_IDS);

export function isCodexWildMap(mapId: string): mapId is CodexMapId {
  return CODEX_WILD_MAP_SET.has(mapId);
}

export function isCodexMonsterId(id: string): id is CodexMonsterId {
  return CODEX_MONSTER_BY_ID.has(id);
}

export function getCodexMonsterDef(id: string): CodexMonsterDef | undefined {
  return CODEX_MONSTER_BY_ID.get(id);
}

export function getCodexMilestones(monsterId: CodexMonsterId): readonly CodexMilestoneDef[] {
  const def = CODEX_MONSTER_BY_ID.get(monsterId);
  return def?.isBoss ? BOSS_CODEX_MILESTONES : NORMAL_CODEX_MILESTONES;
}

export interface CodexPartyBonuses {
  maxHp: number;
  damage: number;
  magicAttack: number;
  def: number;
  mdef: number;
  critChancePct: number;
}

export interface CodexLevelDef {
  level: number;
  requiredXp: number;
  bonus: Partial<CodexPartyBonuses>;
  label: string;
}

export const CODEX_MAX_LEVEL = 20;

export const CODEX_LEVELS: readonly CodexLevelDef[] = [
  { level: 1, requiredXp: 0, bonus: {}, label: 'Codex Unlocked' },
  { level: 2, requiredXp: 150, bonus: { maxHp: 25 }, label: '+25 HP' },
  { level: 3, requiredXp: 400, bonus: { damage: 2, magicAttack: 2 }, label: '+2 ATK · +2 MATK' },
  { level: 4, requiredXp: 750, bonus: { def: 2, mdef: 2 }, label: '+2 DEF · +2 MDEF' },
  { level: 5, requiredXp: 1200, bonus: { critChancePct: 1 }, label: '+1% CRIT' },
  { level: 6, requiredXp: 1800, bonus: { maxHp: 25 }, label: '+25 HP' },
  { level: 7, requiredXp: 2600, bonus: { damage: 2, magicAttack: 2 }, label: '+2 ATK · +2 MATK' },
  { level: 8, requiredXp: 3600, bonus: { def: 2, mdef: 2 }, label: '+2 DEF · +2 MDEF' },
  { level: 9, requiredXp: 4800, bonus: { critChancePct: 1 }, label: '+1% CRIT' },
  { level: 10, requiredXp: 6300, bonus: { maxHp: 35 }, label: '+35 HP' },
  { level: 11, requiredXp: 8100, bonus: { damage: 3, magicAttack: 3 }, label: '+3 ATK · +3 MATK' },
  { level: 12, requiredXp: 10200, bonus: { def: 3, mdef: 3 }, label: '+3 DEF · +3 MDEF' },
  { level: 13, requiredXp: 12600, bonus: { critChancePct: 1 }, label: '+1% CRIT' },
  { level: 14, requiredXp: 15400, bonus: { maxHp: 35 }, label: '+35 HP' },
  { level: 15, requiredXp: 18600, bonus: { damage: 3, magicAttack: 3 }, label: '+3 ATK · +3 MATK' },
  { level: 16, requiredXp: 22200, bonus: { def: 3, mdef: 3 }, label: '+3 DEF · +3 MDEF' },
  { level: 17, requiredXp: 26300, bonus: { critChancePct: 1 }, label: '+1% CRIT' },
  { level: 18, requiredXp: 31000, bonus: { maxHp: 45 }, label: '+45 HP' },
  { level: 19, requiredXp: 36500, bonus: { damage: 4, magicAttack: 4 }, label: '+4 ATK · +4 MATK' },
  { level: 20, requiredXp: 43000, bonus: { def: 4, mdef: 4 }, label: '+4 DEF · +4 MDEF' },
];

export interface MonsterCodexSave {
  kills: Partial<Record<CodexMonsterId, number>>;
  claimedMilestones: Partial<Record<CodexMonsterId, number[]>>;
  xp: number;
}

export function createMonsterCodex(): MonsterCodexSave {
  return { kills: {}, claimedMilestones: {}, xp: 0 };
}

export function normalizeMonsterCodex(raw: unknown): MonsterCodexSave {
  const codex = createMonsterCodex();
  if (!raw || typeof raw !== 'object') return codex;
  const saved = raw as Partial<MonsterCodexSave>;

  let computedXp = 0;
  for (const entry of CODEX_MONSTERS) {
    const id = entry.monsterId;
    const rawKills = saved.kills?.[id];
    if (typeof rawKills === 'number' && Number.isSafeInteger(rawKills) && rawKills > 0) {
      codex.kills[id] = rawKills;
    }

    const rawClaimed = saved.claimedMilestones?.[id];
    if (Array.isArray(rawClaimed) && rawClaimed.length > 0) {
      const milestones = getCodexMilestones(id);
      const validByKills = new Map(milestones.map((m) => [m.kills, m.exp]));
      const deduped = Array.from(
        new Set(rawClaimed.filter((k): k is number => typeof k === 'number' && validByKills.has(k))),
      ).sort((a, b) => a - b);
      if (deduped.length > 0) {
        codex.claimedMilestones[id] = deduped;
        for (const k of deduped) computedXp += validByKills.get(k) ?? 0;
      }
    }
  }

  // Trust saved xp if valid and >= computedXp, otherwise derive from claimed milestones so older/repaired saves stay consistent.
  const rawXp = saved.xp;
  codex.xp =
    typeof rawXp === 'number' && Number.isSafeInteger(rawXp) && rawXp >= computedXp
      ? rawXp
      : computedXp;

  return codex;
}

/** A monster's silhouette unlocks only after the player claims its 1-kill milestone. */
export function isCodexMonsterUnlocked(codex: MonsterCodexSave, monsterId: CodexMonsterId): boolean {
  return (codex.claimedMilestones[monsterId] ?? []).includes(1);
}

export function getCodexKills(codex: MonsterCodexSave, monsterId: CodexMonsterId): number {
  return codex.kills[monsterId] ?? 0;
}

export function getClaimableCodexMilestones(
  codex: MonsterCodexSave,
  monsterId: CodexMonsterId,
): CodexMilestoneDef[] {
  const kills = codex.kills[monsterId] ?? 0;
  if (kills <= 0) return [];
  const claimed = codex.claimedMilestones[monsterId] ?? [];
  return getCodexMilestones(monsterId).filter(
    (m) => kills >= m.kills && !claimed.includes(m.kills),
  );
}

export function countClaimableCodexMilestones(codex: MonsterCodexSave): number {
  let total = 0;
  for (const entry of CODEX_MONSTERS) {
    total += getClaimableCodexMilestones(codex, entry.monsterId).length;
  }
  return total;
}

export function countClaimableCodexMilestonesForMap(
  codex: MonsterCodexSave,
  mapId: CodexMapId,
): number {
  const map = CODEX_MAPS.find((m) => m.id === mapId);
  if (!map) return 0;
  let total = 0;
  for (const id of map.monsters) {
    total += getClaimableCodexMilestones(codex, id).length;
  }
  return total;
}

export function countUnlockedCodexMonsters(codex: MonsterCodexSave, mapId?: CodexMapId): number {
  let count = 0;
  for (const entry of CODEX_MONSTERS) {
    if (mapId && entry.mapId !== mapId) continue;
    if (isCodexMonsterUnlocked(codex, entry.monsterId)) count++;
  }
  return count;
}

export interface CodexLevelInfo {
  level: number;
  maxLevel: number;
  xp: number;
  currentLevelXp: number;
  nextLevelXp: number | null;
  expIntoLevel: number;
  expNeededForNext: number;
  progressPct: number;
  isMax: boolean;
}

export function getCodexLevelInfo(xpInput: number): CodexLevelInfo {
  const xp = Math.max(0, Math.floor(Number.isFinite(xpInput) ? xpInput : 0));
  let current = CODEX_LEVELS[0];
  for (const def of CODEX_LEVELS) {
    if (xp >= def.requiredXp) current = def;
    else break;
  }
  const next = CODEX_LEVELS.find((d) => d.level === current.level + 1) ?? null;
  if (!next) {
    return {
      level: current.level,
      maxLevel: CODEX_MAX_LEVEL,
      xp,
      currentLevelXp: current.requiredXp,
      nextLevelXp: null,
      expIntoLevel: 0,
      expNeededForNext: 0,
      progressPct: 100,
      isMax: true,
    };
  }
  const expIntoLevel = xp - current.requiredXp;
  const expNeededForNext = next.requiredXp - current.requiredXp;
  const progressPct = Math.max(0, Math.min(100, Math.floor((expIntoLevel / expNeededForNext) * 100)));
  return {
    level: current.level,
    maxLevel: CODEX_MAX_LEVEL,
    xp,
    currentLevelXp: current.requiredXp,
    nextLevelXp: next.requiredXp,
    expIntoLevel,
    expNeededForNext,
    progressPct,
    isMax: false,
  };
}

export function getCodexPartyBonuses(codexOrXp: MonsterCodexSave | number): CodexPartyBonuses {
  const xp = typeof codexOrXp === 'number' ? codexOrXp : codexOrXp.xp;
  const { level } = getCodexLevelInfo(xp);
  const total: CodexPartyBonuses = {
    maxHp: 0,
    damage: 0,
    magicAttack: 0,
    def: 0,
    mdef: 0,
    critChancePct: 0,
  };
  for (const def of CODEX_LEVELS) {
    if (def.level > level) break;
    if (def.bonus.maxHp) total.maxHp += def.bonus.maxHp;
    if (def.bonus.damage) total.damage += def.bonus.damage;
    if (def.bonus.magicAttack) total.magicAttack += def.bonus.magicAttack;
    if (def.bonus.def) total.def += def.bonus.def;
    if (def.bonus.mdef) total.mdef += def.bonus.mdef;
    if (def.bonus.critChancePct) total.critChancePct += def.bonus.critChancePct;
  }
  return total;
}

export function applyMonsterCodexStats(stats: CombatStats, codex: MonsterCodexSave): void {
  const b = getCodexPartyBonuses(codex);
  if (b.maxHp) stats.maxHp += b.maxHp;
  if (b.damage) stats.damage += b.damage;
  if (b.magicAttack) stats.magicAttack += b.magicAttack;
  if (b.def) stats.def = (stats.def ?? 0) + b.def;
  if (b.mdef) stats.mdef = (stats.mdef ?? 0) + b.mdef;
  if (b.critChancePct) stats.critChancePct += b.critChancePct;
}

/**
 * Records monster kills into the Monster Codex ONLY when the kill happened on one
 * of the 4 Wild Field maps (Emberstead Fields, Sunscar Steppe, Mirewood Fen, Frostveil Field).
 */
export function recordCodexWildKills(
  p: Progression,
  mapId: string,
  killsByKind: Partial<Record<MonsterKind, number>>,
): Applied {
  if (!isCodexWildMap(mapId)) return { ok: true, state: p };
  const entries = Object.entries(killsByKind).filter(
    ([id, count]) =>
      isCodexMonsterId(id) &&
      typeof count === 'number' &&
      Number.isSafeInteger(count) &&
      count > 0,
  ) as [CodexMonsterId, number][];
  if (!entries.length) return { ok: true, state: p };

  const kills = { ...p.monsterCodex.kills };
  for (const [monsterId, count] of entries) {
    kills[monsterId] = (kills[monsterId] ?? 0) + count;
  }
  return {
    ok: true,
    state: {
      ...p,
      monsterCodex: {
        ...p.monsterCodex,
        kills,
      },
    },
  };
}

export function claimCodexMilestone(
  p: Progression,
  monsterId: CodexMonsterId,
  milestoneKills: number,
): Applied | Rejection {
  if (!isCodexMonsterId(monsterId)) return { ok: false, reason: 'Unknown codex monster.' };
  const milestone = getCodexMilestones(monsterId).find((m) => m.kills === milestoneKills);
  if (!milestone) return { ok: false, reason: 'Invalid codex milestone.' };

  const kills = p.monsterCodex.kills[monsterId] ?? 0;
  if (kills < milestone.kills) return { ok: false, reason: 'Kill goal not reached yet.' };

  const prevClaimed = p.monsterCodex.claimedMilestones[monsterId] ?? [];
  if (prevClaimed.includes(milestone.kills)) return { ok: false, reason: 'Milestone already claimed.' };

  const claimedMilestones = {
    ...p.monsterCodex.claimedMilestones,
    [monsterId]: [...prevClaimed, milestone.kills].sort((a, b) => a - b),
  };

  return {
    ok: true,
    state: {
      ...p,
      monsterCodex: {
        ...p.monsterCodex,
        claimedMilestones,
        xp: p.monsterCodex.xp + milestone.exp,
      },
    },
  };
}

export function claimAllCodexMilestones(p: Progression): Applied | Rejection {
  let gainedXp = 0;
  let claimedCount = 0;
  const claimedMilestones = { ...p.monsterCodex.claimedMilestones };

  for (const entry of CODEX_MONSTERS) {
    const claimable = getClaimableCodexMilestones(p.monsterCodex, entry.monsterId);
    if (!claimable.length) continue;
    const prev = claimedMilestones[entry.monsterId] ?? [];
    const newlyClaimed: number[] = [];
    for (const m of claimable) {
      gainedXp += m.exp;
      newlyClaimed.push(m.kills);
      claimedCount++;
    }
    claimedMilestones[entry.monsterId] = [...prev, ...newlyClaimed].sort((a, b) => a - b);
  }

  if (claimedCount === 0) return { ok: false, reason: 'No codex milestones ready to claim.' };

  return {
    ok: true,
    state: {
      ...p,
      monsterCodex: {
        ...p.monsterCodex,
        claimedMilestones,
        xp: p.monsterCodex.xp + gainedXp,
      },
    },
  };
}
