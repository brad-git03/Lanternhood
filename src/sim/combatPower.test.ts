import { describe, expect, it } from 'vitest';
import {
  adventurerRankCpModifiers,
  combatPower,
  combatPowerBreakdown,
  combatStatsPower,
  heroGearEffectsPower,
} from './combatPower';
import {
  ATTRIBUTES,
  addXp,
  createProgression,
  spendPoint,
  upgradeSkill,
  type Progression,
} from './progression';
import { WARDEN_TROOP, WIZARD_TROOP } from './troops';

function starterState(heroId: 'warden' | 'wizard' | 'priest' = 'warden'): Progression {
  const base = createProgression();
  return {
    ...base,
    activeParty: [heroId],
    adventurerRank: 1,
    equipped: {},
    itemTemper: {},
    weaponEnchants: {},
    skillLevels: {},
    activeElixir: null,
    activeTonic: null,
  };
}

describe('combatPower', () => {
  it('computes ~550–585 baseline CP for a fresh Lv 1 starter hero and satisfies breakdown invariant', () => {
    const warden = starterState('warden');
    const cpWarden = combatPowerBreakdown(warden);
    expect(cpWarden.stats).toBe(465);
    expect(cpWarden.gearEffects).toBe(0);
    expect(cpWarden.skills).toBe(120); // innate Emergency Retreat
    expect(cpWarden.adventurerRank).toBe(0);
    expect(cpWarden.total).toBe(585);
    expect(cpWarden.buffDelta).toBe(0);
    expect(cpWarden.troops).toBe(0);
    expect(cpWarden.buildings).toBe(0);
    expect(cpWarden.byHero).toHaveLength(1);
    expect(cpWarden.stats + cpWarden.gearEffects + cpWarden.skills + cpWarden.adventurerRank).toBe(cpWarden.total);
    expect(combatPower(warden)).toBe(cpWarden.total);

    const wizard = starterState('wizard');
    expect(combatPower(wizard)).toBe(577);

    const priest = starterState('priest');
    expect(combatPower(priest)).toBe(557);
  });

  it('excludes reserve/unowned heroes from headline Active Party CP', () => {
    const solo = starterState('warden');
    const withReserveProgress: Progression = {
      ...solo,
      equipped: {
        wizard: { weapon: 'glacial-spire-wand' },
      },
      skillLevels: {
        'wizard-firebolt': 10,
      },
    };
    expect(combatPower(withReserveProgress)).toBe(combatPower(solo));
  });

  it('uses role-aware stat weights (MATK favors mages; ATK favors physical roles)', () => {
    const baseWarden = combatStatsPower(WARDEN_TROOP.base, 'melee');
    const wardenPlusAtk = combatStatsPower({ ...WARDEN_TROOP.base, damage: WARDEN_TROOP.base.damage + 10 }, 'melee');
    const wardenPlusMatk = combatStatsPower({ ...WARDEN_TROOP.base, magicAttack: WARDEN_TROOP.base.magicAttack + 10 }, 'melee');
    expect(wardenPlusAtk - baseWarden).toBe(160);
    expect(wardenPlusMatk - baseWarden).toBe(30);

    const baseWizard = combatStatsPower(WIZARD_TROOP.base, 'mage');
    const wizardPlusMatk = combatStatsPower({ ...WIZARD_TROOP.base, magicAttack: WIZARD_TROOP.base.magicAttack + 10 }, 'mage');
    const wizardPlusAtk = combatStatsPower({ ...WIZARD_TROOP.base, damage: WIZARD_TROOP.base.damage + 10 }, 'mage');
    expect(wizardPlusMatk - baseWizard).toBe(160);
    expect(wizardPlusAtk - baseWizard).toBe(30);
  });

  it('increases when leveling up and spending points on attributes', () => {
    const base = createProgression();
    const leveled = addXp(base, 100).state;
    expect(combatPower(leveled)).toBeGreaterThan(combatPower(base));

    for (const attr of ATTRIBUTES) {
      if (attr === 'luk') continue; // LUK grants Crit Chance at 10-point milestones
      const spent = spendPoint(leveled, attr);
      expect(spent.ok).toBe(true);
      if (!spent.ok) continue;
      expect(combatPowerBreakdown(spent.state).stats).toBeGreaterThan(combatPowerBreakdown(leveled).stats);
      expect(combatPower(spent.state)).toBeGreaterThan(combatPower(leveled));
    }

    // LUK increases CP upon reaching its 10-point crit milestone
    const withLukMilestone: Progression = {
      ...leveled,
      troopProgress: {
        ...leveled.troopProgress,
        warden: {
          ...leveled.troopProgress.warden,
          attributes: { ...leveled.troopProgress.warden.attributes, luk: 10 },
        },
      },
    };
    expect(combatPowerBreakdown(withLukMilestone).stats).toBeGreaterThan(combatPowerBreakdown(leveled).stats);
  });

  it('scores gear rarity, temper, enchant stats/procs, elemental endowments, and socketed card passives', () => {
    const base = starterState('warden');
    const withGladius: Progression = {
      ...base,
      equipped: { warden: { weapon: 'frostbite-gladius' } }, // rare (+45) + water element (+25) = +70 gearEffects
    };
    const cpWeapon = combatPowerBreakdown(withGladius);
    expect(cpWeapon.gearEffects).toBe(70);
    expect(cpWeapon.stats).toBeGreaterThan(combatPowerBreakdown(base).stats);

    // Blacksmith temper increases derived stats CP
    const tempered: Progression = {
      ...withGladius,
      itemTemper: { 'frostbite-gladius': 5 },
    };
    expect(combatPowerBreakdown(tempered).stats).toBeGreaterThan(cpWeapon.stats);

    // Weapon enchant with Rare proc (+80) + Mythic proc (+350) = +430 gearEffects
    const enchanted: Progression = {
      ...withGladius,
      weaponEnchants: {
        'frostbite-gladius': [
          { id: 'blazing', rarity: 'rare' },
          { id: 'tempest', rarity: 'mythic' },
        ],
      },
    };
    const cpEnch = combatPowerBreakdown(enchanted);
    expect(cpEnch.gearEffects).toBe(70 + 80 + 350);
    expect(cpEnch.stats).toBeGreaterThan(cpWeapon.stats);

    // Socketed card counts only when an item is equipped in that slot
    const cardInEmptySlot = heroGearEffectsPower('wizard', {}, undefined, {
      ...base.monsterAlbum,
      sockets: { wizard: { armor: { monsterId: 'zombie', rank: 2 } } },
    });
    expect(cardInEmptySlot).toBe(0);

    const cardInEquippedSlot = heroGearEffectsPower('wizard', { armor: 'arcane-robe' }, undefined, {
      ...base.monsterAlbum,
      sockets: { wizard: { armor: { monsterId: 'zombie', rank: 2 } } },
    });
    // arcane-robe common (+15) + zombie rare rank 2 (40 * 1.5 = 60) = 75
    expect(cardInEquippedSlot).toBe(75);
  });

  it('counts only slotted active skills, passives, and retreat — unslotted actives add 0', () => {
    const base = starterState('warden');
    const before = combatPowerBreakdown(base);

    // Upgrade a skill that is NOT slotted in activeSkillSlots
    const unslottedState: Progression = {
      ...base,
      troopProgress: {
        ...base.troopProgress,
        warden: {
          ...base.troopProgress.warden,
          unspentSkillPoints: 5,
          activeSkillSlots: [null, null, null],
        },
      },
    };
    const up = upgradeSkill(unslottedState, 'warden-tempered-strike');
    expect(up.ok).toBe(true);
    if (!up.ok) return;

    // Clear activeSkillSlots to verify unslotted active contributes 0 (leaving only innate retreat = 120)
    const unslottedAfter: Progression = {
      ...up.state,
      troopProgress: {
        ...up.state.troopProgress,
        warden: {
          ...up.state.troopProgress.warden,
          activeSkillSlots: [null, null, null],
        },
      },
    };
    expect(combatPowerBreakdown(unslottedAfter).skills).toBe(before.skills);

    // Now slot that active skill (Lv 1 normal active = +90 on top of retreat 120 = 210)
    const slotted: Progression = {
      ...up.state,
      troopProgress: {
        ...up.state.troopProgress,
        warden: {
          ...up.state.troopProgress.warden,
          activeSkillSlots: ['warden-tempered-strike', null, null],
        },
      },
    };
    expect(combatPowerBreakdown(slotted).skills).toBe(210);

    // Learned passive (+75 per level) counts on top of slotted active (90) + innate retreat (120)
    const withPassive: Progression = {
      ...slotted,
      skillLevels: {
        ...slotted.skillLevels,
        'warden-ember-resolve': 2, // passive: 2 * 75 = 150
      },
    };
    expect(combatPowerBreakdown(withPassive).skills).toBe(90 + 150 + 120);
  });

  it('applies Adventurer Rank flat, milestone, and aura bonuses cleanly', () => {
    expect(adventurerRankCpModifiers(1)).toEqual({ rank: 1, flatCp: 0, auraMult: 1, auraBonusPct: 0 });
    expect(adventurerRankCpModifiers(15)).toEqual({ rank: 15, flatCp: 1290, auraMult: 1.14, auraBonusPct: 14 });
    expect(adventurerRankCpModifiers(30)).toEqual({ rank: 30, flatCp: 2640, auraMult: 1.29, auraBonusPct: 29 });

    const r1 = starterState('warden');
    const r15: Progression = { ...r1, adventurerRank: 15 };
    const cp15 = combatPowerBreakdown(r15);
    expect(cp15.adventurerRank).toBeGreaterThan(0);
    expect(cp15.stats + cp15.gearEffects + cp15.skills + cp15.adventurerRank).toBe(cp15.total);
    expect(cp15.total).toBe(Math.round((585 + 1290) * 1.14));
  });

  it('keeps permanent headline CP stable with active Alchemy potions and reports buffDelta', () => {
    const base = starterState('warden');
    const buffed: Progression = {
      ...base,
      activeElixir: 'potion-fury-elixir',
    };
    const cpBase = combatPowerBreakdown(base);
    const cpBuffed = combatPowerBreakdown(buffed);
    expect(cpBuffed.total).toBe(cpBase.total);
    expect(cpBuffed.buffDelta).toBeGreaterThan(0);
  });
});
