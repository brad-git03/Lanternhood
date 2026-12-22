// Pure helpers for detecting newly acquired equipment upgrades and tracking
// one-time "new stronger equipment" indicators for active-party troops.
import { combatStatsPower, heroGearEffectsPower } from './combatPower';
import {
  EQUIP_SLOTS,
  EQUIP_STAT_KEYS,
  EQUIP_STAT_LABELS,
  EQUIPMENT,
  EQUIPMENT_BY_ID,
  canTroopEquip,
  effectiveItemStats,
  isAmmoSlotSupported,
  type EquipSlot,
  type EquipStatKey,
  type EquipStats,
} from './equipment';
import { availableEquipCount, equipItem, getTroopProgress, type Applied, type Progression, type Rejection } from './progression';
import { resolveEquipDef } from './randomOptions';
import { ROSTER, deriveStats, type TroopDef } from './troops';

const ROSTER_BY_ID: Readonly<Record<string, TroopDef>> = Object.fromEntries(
  ROSTER.map((t) => [t.id, t]),
);

const LOWER_IS_BETTER: ReadonlySet<EquipStatKey> = new Set(['recoveryMs']);

export interface EquipUpgradeTarget {
  troopId: string;
  troopName: string;
  slot: EquipSlot;
  currentItemId: string | null;
  currentCp: number;
  nextCp: number;
  cpDelta: number;
  isEmptySlot: boolean;
  /** Concise positive/negative stat deltas vs currently equipped item (e.g. "+4 DMG"). */
  statDeltas: string[];
}

export interface UnseenUpgradeSummary {
  hasAny: boolean;
  /** Active-party troop IDs that have at least one unseen upgrade. */
  troopIds: Set<string>;
  /** Map from troopId -> set of slots with unseen upgrades. */
  slotsByTroop: Map<string, Set<EquipSlot>>;
  /** Map from `${troopId}:${slot}` -> unseen upgrade item IDs for that slot. */
  itemsByTroopSlot: Map<string, string[]>;
  /** All currently valid unseen upgrade item IDs. */
  validItemIds: Set<string>;
}

function fmtNum(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}

function buildStatDeltas(nextStats: EquipStats, currentStats: EquipStats): string[] {
  const entries: Array<{ label: string; score: number }> = [];
  for (const key of EQUIP_STAT_KEYS) {
    const nextVal = nextStats[key] ?? 0;
    const curVal = currentStats[key] ?? 0;
    const diff = Number((nextVal - curVal).toFixed(2));
    if (diff === 0) continue;
    const meta = EQUIP_STAT_LABELS[key];
    const sign = diff > 0 ? '+' : '−';
    const isGood = LOWER_IS_BETTER.has(key) ? diff < 0 : diff > 0;
    entries.push({
      label: `${sign}${fmtNum(Math.abs(diff))}${meta.suffix ?? ''} ${meta.short}`,
      score: (isGood ? 1000 : 0) + Math.abs(diff),
    });
  }
  entries.sort((a, b) => b.score - a.score);
  return entries.slice(0, 3).map((e) => e.label);
}

/** Return every equipment item ID whose bag quantity increased from `prevItems` to `nextItems`. */
export function detectNewlyAcquiredEquipment(
  prevItems: Readonly<Record<string, number>>,
  nextItems: Readonly<Record<string, number>>,
): string[] {
  const gained: string[] = [];
  for (const [itemId, nextRaw] of Object.entries(nextItems)) {
    if (!EQUIPMENT_BY_ID[itemId]) continue;
    const nextQty = Math.max(0, Math.floor(nextRaw ?? 0));
    const prevQty = Math.max(0, Math.floor(prevItems[itemId] ?? 0));
    if (nextQty > prevQty) gained.push(itemId);
  }
  return gained;
}

/**
 * Find all active-party troops for whom `itemId` is compatible and either fills an
 * empty slot or strictly increases total Combat Power (including temper, enchants,
 * and monster album bonuses). Sorted best upgrade first.
 */
export function findEquipUpgradesForItem(
  p: Progression,
  itemRef: string,
): EquipUpgradeTarget[] {
  const item = resolveEquipDef(itemRef, p.equipInstances);
  if (!item) return [];
  if (availableEquipCount(p, itemRef) <= 0) return [];

  const candidateSlots: EquipSlot[] = item.kind === 'accessory'
    ? ['accessory1', 'accessory2']
    : [item.kind];

  const seenTroops = new Set<string>();
  const targets: Array<{ target: EquipUpgradeTarget; partyIdx: number }> = [];

  for (let partyIdx = 0; partyIdx < p.activeParty.length; partyIdx++) {
    const troopId = p.activeParty[partyIdx];
    if (seenTroops.has(troopId)) continue;
    seenTroops.add(troopId);
    const troop = ROSTER_BY_ID[troopId];
    if (!troop) continue;

    const prog = getTroopProgress(p, troop.id);
    const equipped = p.equipped[troop.id];
    const currentCp = combatStatsPower(
      deriveStats(troop, prog.attributes, equipped, p.customEquipStats, p.itemTemper, p, prog.level),
      troop.role,
    ) + heroGearEffectsPower(troop.id, equipped, p.weaponEnchants, p.monsterAlbum, p.equipInstances);

    let bestForTroop: EquipUpgradeTarget | null = null;
    for (const slot of candidateSlots) {
      if (!canTroopEquip(troop.id, troop.role, slot, item)) continue;
      const currentItemId = equipped?.[slot] ?? null;
      if (currentItemId === itemRef) continue;

      const nextEquipped = { ...equipped, [slot]: itemRef };
      const nextCp = combatStatsPower(
        deriveStats(troop, prog.attributes, nextEquipped, p.customEquipStats, p.itemTemper, p, prog.level),
        troop.role,
      ) + heroGearEffectsPower(troop.id, nextEquipped, p.weaponEnchants, p.monsterAlbum, p.equipInstances);
      const cpDelta = nextCp - currentCp;
      const isEmptySlot = currentItemId === null;
      if (!isEmptySlot && cpDelta <= 0) continue;

      const currentDef = currentItemId ? resolveEquipDef(currentItemId, p.equipInstances) : undefined;
      const nextStats = effectiveItemStats(item, p.customEquipStats);
      const curStats = currentDef ? effectiveItemStats(currentDef, p.customEquipStats) : {};

      const candidate: EquipUpgradeTarget = {
        troopId: troop.id,
        troopName: troop.name,
        slot,
        currentItemId,
        currentCp,
        nextCp,
        cpDelta,
        isEmptySlot,
        statDeltas: buildStatDeltas(nextStats, curStats),
      };

      if (
        !bestForTroop
        || (candidate.isEmptySlot && !bestForTroop.isEmptySlot)
        || (candidate.isEmptySlot === bestForTroop.isEmptySlot && candidate.cpDelta > bestForTroop.cpDelta)
      ) {
        bestForTroop = candidate;
      }
    }

    if (bestForTroop) {
      targets.push({ target: bestForTroop, partyIdx });
    }
  }

  targets.sort((a, b) => {
    if (b.target.cpDelta !== a.target.cpDelta) return b.target.cpDelta - a.target.cpDelta;
    if (a.target.isEmptySlot !== b.target.isEmptySlot) return a.target.isEmptySlot ? -1 : 1;
    return a.partyIdx - b.partyIdx;
  });

  return targets.map((t) => t.target);
}

/**
 * Summarize currently valid unseen upgrade indicators across the active party.
 * Items that are no longer spare or no longer an upgrade are excluded automatically.
 */
export function summarizeUnseenEquipUpgrades(p: Progression): UnseenUpgradeSummary {
  const troopIds = new Set<string>();
  const slotsByTroop = new Map<string, Set<EquipSlot>>();
  const itemsByTroopSlot = new Map<string, string[]>();
  const validItemIds = new Set<string>();

  for (const itemId of p.unseenEquipUpgrades ?? []) {
    const upgrades = findEquipUpgradesForItem(p, itemId);
    if (upgrades.length === 0) continue;
    validItemIds.add(itemId);
    for (const u of upgrades) {
      troopIds.add(u.troopId);
      let slots = slotsByTroop.get(u.troopId);
      if (!slots) {
        slots = new Set<EquipSlot>();
        slotsByTroop.set(u.troopId, slots);
      }
      slots.add(u.slot);
      const key = `${u.troopId}:${u.slot}`;
      let list = itemsByTroopSlot.get(key);
      if (!list) {
        list = [];
        itemsByTroopSlot.set(key, list);
      }
      if (!list.includes(itemId)) list.push(itemId);
    }
  }

  return {
    hasAny: validItemIds.size > 0,
    troopIds,
    slotsByTroop,
    itemsByTroopSlot,
    validItemIds,
  };
}

/**
 * Equip the highest Combat Power spare gear into every compatible slot for `troopId`.
 * Never steals equipped gear from other troops and respects ammo slot restrictions.
 */
export function autoEquipBestItems(p: Progression, troopId: string): Applied | Rejection {
  const troop = ROSTER_BY_ID[troopId];
  if (!troop) return { ok: false, reason: 'unknown-troop' };

  const prog = getTroopProgress(p, troop.id);
  let state = p;
  let changed = false;

  for (const slot of EQUIP_SLOTS) {
    if (slot === 'ammo' && !isAmmoSlotSupported(troop.id)) continue;
    const equipped = state.equipped[troop.id];
    const currentId = equipped?.[slot] ?? null;
    const baseCp = combatStatsPower(
      deriveStats(troop, prog.attributes, equipped, state.customEquipStats, state.itemTemper, state, prog.level),
      troop.role,
    ) + heroGearEffectsPower(troop.id, equipped, state.weaponEnchants, state.monsterAlbum, state.equipInstances);

    let bestId: string | null = null;
    let bestCp = baseCp;

    const candidates: Array<{ ref: string; item: (typeof EQUIPMENT)[number] }> = EQUIPMENT.map((item) => ({
      ref: item.id,
      item,
    }));
    for (const inst of Object.values(state.equipInstances ?? {})) {
      const def = EQUIPMENT_BY_ID[inst.itemId];
      if (def) candidates.push({ ref: inst.id, item: def });
    }

    for (const { ref, item } of candidates) {
      if (ref === currentId) continue;
      if (!canTroopEquip(troop.id, troop.role, slot, item)) continue;
      if (availableEquipCount(state, ref) <= 0) continue;

      const candidateEquipped = { ...equipped, [slot]: ref };
      const candidateCp = combatStatsPower(
        deriveStats(troop, prog.attributes, candidateEquipped, state.customEquipStats, state.itemTemper, state, prog.level),
        troop.role,
      ) + heroGearEffectsPower(troop.id, candidateEquipped, state.weaponEnchants, state.monsterAlbum, state.equipInstances);
      const isBetter = currentId === null ? candidateCp >= bestCp : candidateCp > bestCp;
      if (isBetter) {
        bestCp = candidateCp;
        bestId = ref;
      }
    }

    if (bestId) {
      const res = equipItem(state, troop.id, slot, bestId);
      if (res.ok) {
        state = res.state;
        changed = true;
      }
    }
  }

  return { ok: true, state: changed ? state : p };
}
