// Explicit RO-style Lv 1–99 Base Max HP & Max MP lookup table per character class.
// Loaded from `hp_mp_table.config.json` (index 0 = Lv 1, index 98 = Lv 99).
import hpMpTableJson from './hp_mp_table.config.json';
import type { CharacterId } from './characters';

export const HP_MP_TABLE_MAX_LEVEL = 99;

export interface ClassHpMpTable {
  readonly hp: readonly number[];
  readonly mp: readonly number[];
}

export const HP_MP_TABLE: Readonly<Record<CharacterId, ClassHpMpTable>> =
  hpMpTableJson as Readonly<Record<CharacterId, ClassHpMpTable>>;

const RECRUIT_CLASS_ALIAS: Readonly<Record<string, CharacterId>> = {
  vanguard: 'warden',
  pyromancer: 'wizard',
  cleric: 'priest',
};

function resolveClassTable(troopId: string): ClassHpMpTable | undefined {
  const id = (RECRUIT_CLASS_ALIAS[troopId] ?? troopId) as CharacterId;
  return HP_MP_TABLE[id];
}

function lookupSeries(series: readonly number[], level: number): number {
  const lv = Math.max(1, Math.floor(level));
  if (lv <= series.length) return series[lv - 1];
  const last = series[series.length - 1];
  const prev = series.length >= 2 ? series[series.length - 2] : last;
  const step = Math.max(1, last - prev);
  return last + (lv - series.length) * step;
}

/**
 * Look up a class's Base Max HP at `level` (Lv 1–99 from table; linear Lv 98→99 step above 99).
 * If a caller passes a custom `baseOverride` (e.g., recruit +2 HP or QA troop), preserves the Lv 1 delta.
 */
export function baseHpAtLevel(troopId: string, level: number, baseOverride?: number): number {
  const table = resolveClassTable(troopId);
  if (!table) {
    const lv1 = baseOverride ?? 30;
    const lvls = Math.max(0, Math.floor(level) - 1);
    return Math.round(lv1 + lvls * 4);
  }
  const delta = baseOverride !== undefined ? baseOverride - table.hp[0] : 0;
  return lookupSeries(table.hp, level) + delta;
}

/**
 * Look up a class's Base Max MP at `level` (Lv 1–99 from table; linear Lv 98→99 step above 99).
 * Preserves any custom Lv 1 `baseOverride` delta if provided.
 */
export function baseMpAtLevel(troopId: string, level: number, baseOverride?: number): number {
  const table = resolveClassTable(troopId);
  if (!table) {
    const lv1 = baseOverride ?? 35;
    const lvls = Math.max(0, Math.floor(level) - 1);
    return Math.round(lv1 + lvls * 1);
  }
  const delta = baseOverride !== undefined ? baseOverride - table.mp[0] : 0;
  return lookupSeries(table.mp, level) + delta;
}
