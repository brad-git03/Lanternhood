import { describe, expect, it } from 'vitest';
import {
  addLootItems,
  clearUnseenEquipUpgrades,
  createProgression,
  equipItem,
  markUnseenEquipUpgrades,
  unequipItem,
  type Applied,
  type Progression,
  type Rejection,
} from './progression';
import {
  detectNewlyAcquiredEquipment,
  findEquipUpgradesForItem,
  summarizeUnseenEquipUpgrades,
} from './equipUpgrade';

function ok(res: Applied | Rejection): Progression {
  expect(res.ok).toBe(true);
  if (!res.ok) throw new Error(res.reason);
  return res.state;
}

describe('equipUpgrade', () => {
  it('detects only newly gained equipment IDs and ignores non-equipment or unchanged counts', () => {
    const prev = { 'iron-cap': 1, 'bone-shard': 3 };
    const next = { 'iron-cap': 1, 'bone-shard': 5, 'frostbite-gladius': 1, 'ruby-ring': 2 };
    expect(detectNewlyAcquiredEquipment(prev, next).sort()).toEqual([
      'frostbite-gladius',
      'ruby-ring',
    ]);
    // Unequipping never changes `items`, so nothing is detected.
    expect(detectNewlyAcquiredEquipment(next, next)).toEqual([]);
  });

  it('checks only active party members and respects compatibility + empty slots', () => {
    let p = createProgression();
    p = { ...p, activeParty: ['warden', 'wizard'], items: { 'watchmans-shortsword': 1, 'silver-bolts': 1, 'iron-cap': 1 } };

    // Watchman's Shortsword is Warden-only: Warden (empty weapon slot) qualifies, Wizard does not.
    const swordTargets = findEquipUpgradesForItem(p, 'watchmans-shortsword');
    expect(swordTargets.map((t) => t.troopId)).toEqual(['warden']);
    expect(swordTargets[0].slot).toBe('weapon');
    expect(swordTargets[0].isEmptySlot).toBe(true);

    // Silver bolts are ammo (Archer/Gunner only): neither Warden nor Wizard qualifies.
    expect(findEquipUpgradesForItem(p, 'silver-bolts')).toEqual([]);

    // Iron cap is usable by both Warden and Wizard.
    const helmTargets = findEquipUpgradesForItem(p, 'iron-cap');
    expect(helmTargets.map((t) => t.troopId).sort()).toEqual(['warden', 'wizard']);
  });

  it('requires strictly higher total CP (including temper) when a slot is occupied', () => {
    let p = createProgression();
    p = {
      ...p,
      activeParty: ['warden'],
      items: { 'watchmans-shortsword': 2, 'frostbite-gladius': 1 },
    };
    p = ok(equipItem(p, 'warden', 'weapon', 'watchmans-shortsword'));

    // Duplicate of the same item is NOT an upgrade.
    expect(findEquipUpgradesForItem(p, 'watchmans-shortsword')).toEqual([]);

    // Stronger sword IS an upgrade.
    const stronger = findEquipUpgradesForItem(p, 'frostbite-gladius');
    expect(stronger).toHaveLength(1);
    expect(stronger[0].cpDelta).toBeGreaterThan(0);
    expect(stronger[0].isEmptySlot).toBe(false);

    // If watchmans-shortsword is heavily tempered above frostbite-gladius, frostbite-gladius is a smaller delta or excluded.
    const tempered = { ...p, itemTemper: { 'watchmans-shortsword': 5 } };
    const afterTemper = findEquipUpgradesForItem(tempered, 'frostbite-gladius');
    // Verify it respects temper in CP calculation (either smaller delta or excluded if CP <= 0).
    if (afterTemper.length > 0) {
      expect(afterTemper[0].cpDelta).toBeLessThan(stronger[0].cpDelta);
    }
  });

  it('prefers empty accessory slot before replacing an occupied accessory slot', () => {
    let p = createProgression();
    p = {
      ...p,
      activeParty: ['warden'],
      items: { 'ruby-ring': 1, 'lantern-charm': 1 },
    };
    p = ok(equipItem(p, 'warden', 'accessory1', 'ruby-ring'));

    const targets = findEquipUpgradesForItem(p, 'lantern-charm');
    expect(targets).toHaveLength(1);
    expect(targets[0].slot).toBe('accessory2');
    expect(targets[0].isEmptySlot).toBe(true);
  });

  it('tracks one-time unseen red dots: clears on equip or view and never reappears on unequip', () => {
    let p = createProgression();
    p = { ...p, activeParty: ['warden'], items: { 'watchmans-shortsword': 1 } };
    p = ok(equipItem(p, 'warden', 'weapon', 'watchmans-shortsword'));

    // Acquire stronger sword and mark as unseen.
    p = ok(addLootItems(p, { 'frostbite-gladius': 1 }));
    p = ok(markUnseenEquipUpgrades(p, ['frostbite-gladius']));

    const beforeEquip = summarizeUnseenEquipUpgrades(p);
    expect(beforeEquip.hasAny).toBe(true);
    expect(beforeEquip.troopIds.has('warden')).toBe(true);
    expect(beforeEquip.slotsByTroop.get('warden')?.has('weapon')).toBe(true);
    expect(beforeEquip.itemsByTroopSlot.get('warden:weapon')).toEqual(['frostbite-gladius']);

    // Equipping clears the red dot.
    p = ok(equipItem(p, 'warden', 'weapon', 'frostbite-gladius'));
    expect(summarizeUnseenEquipUpgrades(p).hasAny).toBe(false);

    // Unequipping does NOT bring the red dot back.
    p = ok(unequipItem(p, 'warden', 'weapon'));
    expect(p.unseenEquipUpgrades).toEqual([]);
    expect(summarizeUnseenEquipUpgrades(p).hasAny).toBe(false);

    // Viewing/clearing explicitly also removes the red dot.
    p = ok(markUnseenEquipUpgrades(p, ['frostbite-gladius']));
    expect(summarizeUnseenEquipUpgrades(p).hasAny).toBe(true);
    p = ok(clearUnseenEquipUpgrades(p, ['frostbite-gladius']));
    expect(summarizeUnseenEquipUpgrades(p).hasAny).toBe(false);
  });
});
