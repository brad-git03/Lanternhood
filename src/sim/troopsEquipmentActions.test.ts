import { describe, expect, it } from 'vitest';
import { EQUIPMENT, canTroopEquip } from './equipment';
import { autoEquipBestItems } from './equipUpgrade';
import { availableEquipCount, createProgression, equipItem, unequipAllItems } from './progression';

describe('autoEquipBestItems & unequipAllItems', () => {
  it('equips the strongest compatible spare gear for a troop without stealing from allies', () => {
    const wardenWeapons = EQUIPMENT.filter((item) => canTroopEquip('warden', 'melee', 'weapon', item));
    expect(wardenWeapons.length).toBeGreaterThanOrEqual(2);
    const [firstWep, secondWep] = wardenWeapons;
    const helm = EQUIPMENT.find((item) => canTroopEquip('warden', 'melee', 'helm', item));
    expect(helm).toBeDefined();

    let p = createProgression();
    p = {
      ...p,
      items: {
        [firstWep.id]: 1,
        [secondWep.id]: 1,
        [helm!.id]: 1,
      },
      equipped: {},
    };

    const res = autoEquipBestItems(p, 'warden');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.equipped.warden?.weapon).toBeDefined();
    expect(res.state.equipped.warden?.helm).toBe(helm!.id);
    // Melee troop should never get an ammo item equipped.
    expect(res.state.equipped.warden?.ammo).toBeUndefined();
  });

  it('does not steal an equipped item from another troop', () => {
    const helm = EQUIPMENT.find((item) => canTroopEquip('warden', 'melee', 'helm', item) && canTroopEquip('wizard', 'mage', 'helm', item));
    expect(helm).toBeDefined();

    let p = createProgression();
    p = {
      ...p,
      items: { [helm!.id]: 1 },
      equipped: {},
    };
    const eqWizard = equipItem(p, 'wizard', 'helm', helm!.id);
    expect(eqWizard.ok).toBe(true);
    if (!eqWizard.ok) return;

    const autoWarden = autoEquipBestItems(eqWizard.state, 'warden');
    expect(autoWarden.ok).toBe(true);
    if (!autoWarden.ok) return;
    expect(autoWarden.state.equipped.wizard?.helm).toBe(helm!.id);
    expect(autoWarden.state.equipped.warden?.helm).toBeUndefined();
  });

  it('unequipAllItems clears all slots and returns items to the spare pool', () => {
    const helm = EQUIPMENT.find((item) => canTroopEquip('warden', 'melee', 'helm', item))!;
    const armor = EQUIPMENT.find((item) => canTroopEquip('warden', 'melee', 'armor', item))!;

    let p = createProgression();
    p = {
      ...p,
      items: { [helm.id]: 1, [armor.id]: 1 },
      equipped: { warden: { helm: helm.id, armor: armor.id } },
    };
    expect(availableEquipCount(p, helm.id)).toBe(0);

    const res = unequipAllItems(p, 'warden');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.equipped.warden).toBeUndefined();
    expect(availableEquipCount(res.state, helm.id)).toBe(1);
    expect(availableEquipCount(res.state, armor.id)).toBe(1);
  });
});
