import { EQUIP_STAT_KEYS, EQUIP_STAT_LABELS, type EquipKind, type EquipStatKey, type EquipStats } from '../sim/equipment';
import { UI_ICONS } from './icons';

export const KIND_ICONS: Record<EquipKind, string> = {
  helm: UI_ICONS.equipHelm,
  armor: UI_ICONS.equipArmor,
  weapon: UI_ICONS.equipWeapon,
  ammo: UI_ICONS.equipAmmo,
  boots: UI_ICONS.equipBoots,
  accessory: UI_ICONS.equipAccessory,
};

export const ITEM_COLORS: Record<EquipKind, string> = {
  helm: '#9fb4d8',
  armor: '#c69a6b',
  weapon: '#efc883',
  ammo: '#8fd4a4',
  boots: '#b7afac',
  accessory: '#e88b9c',
};

const LOWER_IS_BETTER: ReadonlySet<EquipStatKey> = new Set(['recoveryMs']);

interface StatCompareRow {
  key: EquipStatKey;
  label: string;
  suffix: string;
  value: number;
  diff: number;
  better: number;
}

function fmtNum(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}

export function fmtSigned(n: number): string {
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmtNum(Math.abs(n))}`;
}

export function compareStats(stats: EquipStats, other: EquipStats): StatCompareRow[] {
  const rows: StatCompareRow[] = [];
  for (const key of EQUIP_STAT_KEYS) {
    const value = stats[key] ?? 0;
    const otherVal = other[key] ?? 0;
    if (value === 0 && otherVal === 0) continue;
    const diff = Number((value - otherVal).toFixed(2));
    const sign = Math.sign(diff);
    rows.push({
      key,
      label: EQUIP_STAT_LABELS[key].name,
      suffix: EQUIP_STAT_LABELS[key].suffix ?? '',
      value,
      diff,
      better: LOWER_IS_BETTER.has(key) ? -sign : sign,
    });
  }
  return rows;
}

export function compareVerdict(rows: readonly StatCompareRow[]): { cls: 'up' | 'down' | 'mixed' | 'same'; label: string; icon: string } {
  const ups = rows.some((r) => r.better > 0);
  const downs = rows.some((r) => r.better < 0);
  if (ups && !downs) return { cls: 'up', label: 'Upgrade', icon: '▲' };
  if (downs && !ups) return { cls: 'down', label: 'Downgrade', icon: '▼' };
  if (ups && downs) return { cls: 'mixed', label: 'Trade-off', icon: '◆' };
  return { cls: 'same', label: 'Same stats', icon: '' };
}
