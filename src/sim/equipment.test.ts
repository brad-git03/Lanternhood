import { describe, expect, it, vi } from 'vitest';
import { CHARACTERS, type CharacterId } from './characters';
import { EQUIP_RARITIES, EQUIPMENT, EQUIPMENT_BY_ID, formatEquipStats, parseEquipmentBonuses } from './equipment';
import * as equipment from './equipment';
import { EQUIPMENT_BY_RARITY } from './equipmentDrops';
import {
  availableEquipCount,
  createProgression,
  equipItem,
  normalizeProgression,
  resetCustomEquipStats,
  setCustomEquipStats,
  unequipItem,
} from './progression';
import { deriveStats, GUNNER_TROOP, WARDEN_TROOP } from './troops';

describe('troop equipment system', () => {
  it('loads elemental damage bonuses and stores valid AutoCast entries without showing them as active bonuses', () => {
    const item = parseEquipmentBonuses('test-wand', [
      ['damageVsElementPct', 'undead', 10], ['damageOfElementPct', 'fire', 8],
      ['AutoCastOnSkill', 'wizard-firebolt', 'wizard-jupitel-blast', 5, 10],
    ]);
    expect(item.damageVsElementPct).toEqual({ undead: 10 });
    expect(item.damageOfElementPct).toEqual({ fire: 8 });
    expect(item.autoCastOnSkill).toEqual([['wizard-firebolt', 'wizard-jupitel-blast', 5, 10]]);
    expect(formatEquipStats(item.stats, item)).toBe('+8% Fire Damage · +10% Damage vs. Undead Targets');
    expect(() => parseEquipmentBonuses('test-wand', [
      ['AutoCastOnSkill', 'wizard-firebolt', 'wizard-jupitel-blast', 5, 101],
    ])).toThrow('test-wand');
  });

  it('derives percentage stats after flat gear and adds rolled HP and ranged bonuses', () => {
    const id = 'iron-signet';
    const item = parseEquipmentBonuses(id, [
      ['maxHp', 10], ['maxHpPct', 10], ['magicAttack', 2], ['magicAttackPct', 20],
      ['critDefensePct', 60], ['healingPowerPct', 30], ['defensePenetrationPct', 40], ['rangedDamagePct', 6],
    ]);
    const catalog = vi.spyOn(equipment, 'getEquipmentDef').mockReturnValue({ ...EQUIPMENT_BY_ID[id], ...item });
    try {
      const { attributes } = createProgression();
      const base = deriveStats(WARDEN_TROOP, attributes);
      const stats = deriveStats(WARDEN_TROOP, attributes, { accessory1: 'inst:1' }, undefined, undefined, {
        equipInstances: {
          'inst:1': { id: 'inst:1', itemId: id, options: [
            { stat: 'maxHpPct', value: 5, tier: 'green' }, { stat: 'rangedDamagePct', value: 4, tier: 'green' },
          ] },
        },
      });
      expect(stats).toMatchObject({
        maxHp: Math.round((base.maxHp + 10) * 1.15), magicAttack: Math.round((base.magicAttack + 2) * 1.2),
        critDefensePct: 50, healingPowerPct: 25, defensePenetrationPct: 30, rangedDamagePct: 10,
      });
    } finally {
      catalog.mockRestore();
    }
  });

  it('parses flat and conditional bonuses together, preserving zero, negative and fractional stats', () => {
    const item = parseEquipmentBonuses('test-armor', [
      ['castSpeedPct', 0], ['recoveryMs', -30], ['moveSpeed', 0.25],
      ['damageTakenFromElementPct', 'fire', 8], ['damageTakenFromElementPct', 'water', 5],
      ['damageBySkillPct', 'wizard-firebolt', 10], ['damageBySkillPct', 'wizard-jupitel-blast', 5],
    ]);
    expect(item).toEqual({
      stats: { castSpeedPct: 0, recoveryMs: -30, moveSpeed: 0.25 },
      elementResistancePct: { fire: 8, water: 5 },
      damageBySkillPct: { 'wizard-firebolt': 10, 'wizard-jupitel-blast': 5 },
    });
    const tooltip = formatEquipStats({}, item);
    expect(tooltip).toContain('−8% Fire damage taken');
    expect(tooltip).toContain('+10% Firebolt Damage');
  });

  it.each([
    { name: 'an unknown stat', bonuses: [['invalidStat', 5]] },
    { name: 'a duplicate flat stat', bonuses: [['armorFlat', 3], ['armorFlat', 2]] },
    { name: 'an invalid element', bonuses: [['damageTakenFromElementPct', 'Fire', 8]] },
    { name: 'a resistance above the cap', bonuses: [['damageTakenFromElementPct', 'fire', 21]] },
    { name: 'a duplicate resistance', bonuses: [['damageTakenFromElementPct', 'fire', 8], ['damageTakenFromElementPct', 'fire', 5]] },
    { name: 'an unknown skill ID', bonuses: [['damageBySkillPct', 'wizard-missing-skill', 10]] },
    { name: 'a negative skill damage bonus', bonuses: [['damageBySkillPct', 'wizard-firebolt', -10]] },
    { name: 'a duplicate skill ID', bonuses: [['damageBySkillPct', 'wizard-firebolt', 10], ['damageBySkillPct', 'wizard-firebolt', 0]] },
  ])('rejects $name and identifies the item', ({ bonuses }) => {
    expect(() => parseEquipmentBonuses('test-armor', bonuses)).toThrow('Equipment test-armor bonus');
  });

  it('equips compatible items, tracks spare inventory, and rejects ammo on melee troops', () => {
    const p = createProgression();
    // Watchman's Shortsword starts with 1 in starter bag
    expect(availableEquipCount(p, 'watchmans-shortsword')).toBe(1);

    const eqWarden = equipItem(p, 'warden', 'weapon', 'watchmans-shortsword');
    expect(eqWarden.ok).toBe(true);
    if (!eqWarden.ok) return;
    expect(availableEquipCount(eqWarden.state, 'watchmans-shortsword')).toBe(0);

    // Ammo is rejected for Warden (melee)
    const badAmmo = equipItem(eqWarden.state, 'warden', 'ammo', 'silver-bolts');
    expect(badAmmo).toEqual({ ok: false, reason: 'incompatible-slot-or-troop' });

    // Ammo is accepted for Gunner (ember-shells is allowed for both gunner and archer, qty 1)
    const goodAmmo = equipItem(eqWarden.state, 'gunner', 'ammo', 'ember-shells');
    expect(goodAmmo.ok).toBe(true);
    if (!goodAmmo.ok) return;

    // Cannot equip a second Ember Shells when only 1 is owned
    const noSpare = equipItem(goodAmmo.state, 'archer', 'ammo', 'ember-shells');
    expect(noSpare).toEqual({ ok: false, reason: 'none-available' });
  });

  it('supports 2 accessory slots and unequipping', () => {
    let p = createProgression();
    const r1 = equipItem(p, 'warden', 'accessory1', 'ruby-ring');
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    p = r1.state;

    const r2 = equipItem(p, 'warden', 'accessory2', 'lantern-charm');
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    p = r2.state;

    const stats = deriveStats(WARDEN_TROOP, p.attributes, p.equipped.warden, p.customEquipStats);
    const base = deriveStats(WARDEN_TROOP, p.attributes);
    expect(stats.critChancePct).toBe(base.critChancePct + 6);
    expect(stats.attackSpeedPct).toBe(base.attackSpeedPct + 10);

    const un = unequipItem(p, 'warden', 'accessory1');
    expect(un.ok).toBe(true);
    if (!un.ok) return;
    expect(un.state.equipped.warden?.accessory1).toBeUndefined();
    expect(availableEquipCount(un.state, 'ruby-ring')).toBe(2);
  });

  it('applies custom equipment stat overrides and resets cleanly', () => {
    let p = createProgression();
    const eq = equipItem(p, 'gunner', 'weapon', 'brass-carbine');
    expect(eq.ok).toBe(true);
    if (!eq.ok) return;
    p = eq.state;

    const custom = setCustomEquipStats(p, 'brass-carbine', { damage: 25, critChancePct: 30 });
    expect(custom.ok).toBe(true);
    if (!custom.ok) return;
    p = custom.state;

    const withCustom = deriveStats(GUNNER_TROOP, p.attributes, p.equipped.gunner, p.customEquipStats);
    const base = deriveStats(GUNNER_TROOP, p.attributes);
    expect(withCustom.damage).toBe(base.damage + 26); // +25 override + 1 from +2 STR
    expect(withCustom.critChancePct).toBe(base.critChancePct + 30);

    const reset = resetCustomEquipStats(p, 'brass-carbine');
    expect(reset.ok).toBe(true);
    if (!reset.ok) return;
    const restored = deriveStats(GUNNER_TROOP, reset.state.attributes, reset.state.equipped.gunner, reset.state.customEquipStats);
    expect(restored.damage).toBe(base.damage + 16); // +15 weapon + 1 from +2 STR
  });

  it('normalizes older saves without equipped or customEquipStats', () => {
    const migrated = normalizeProgression({ marks: 50, level: 2 });
    expect(migrated.equipped).toEqual({});
    expect(migrated.customEquipStats).toEqual({});
    expect(migrated.items['iron-cap']).toBeGreaterThan(0);
  });

  it('wires all 57 class base items into the common wild field equipment drop pool', () => {
    const baseItemIds = [
      'apprentice-lantern-hood', 'riveted-leather-brigandine', 'watchmans-shortsword', 'scuffed-iron-greaves', 'tin-wick-charm',
      'cloth-apprentice-hat', 'linen-scholar-robe', 'ashwood-wand', 'soft-felt-slippers', 'glass-ember-ring',
      'hemp-acolyte-cowl', 'white-linen-vestment', 'birch-prayer-staff', 'woven-cloth-sandals', 'brass-rosary-bead',
      'feathered-felt-cap', 'dyed-traveler-tunic', 'pinewood-lute', 'buckled-stage-boots', 'copper-tuning-fork',
      'wool-peddler-cap', 'padded-apron-coat', 'iron-scale-mace', 'sturdy-cobbler-boots', 'tarnished-coin-pendant',
      'darkened-cloth-hood', 'stitched-leather-jerkin', 'iron-parrying-dagger', 'soft-sole-boots', 'lead-weighted-die',
      'linen-shinobi-mask', 'charcoal-wrap-gi', 'steel-kunai', 'split-toe-tabi', 'hemp-smoke-pouch',
      'cloth-headband', 'sleeveless-hide-vest', 'wrapped-knuckle-wraps', 'strapped-shin-guards', 'iron-grip-band',
      'open-face-iron-helm', 'chainmail-hauberk', 'templar-broadsword', 'steel-sabatons', 'bronze-cross-medallion',
      'brass-rimmed-goggles', 'oiled-trench-coat', 'flintlock-pistol', 'lead-shot-pouch', 'iron-toed-jackboots', 'brass-powder-horn',
      'forest-hood', 'boiled-leather-vest', 'yew-shortbow', 'fletched-wood-arrows', 'quiet-stalker-boots', 'leather-archer-bracer',
    ];

    const commonIds = new Set(EQUIPMENT_BY_RARITY.common.map((e) => e.id));
    for (const id of baseItemIds) {
      expect(EQUIPMENT_BY_ID[id], `missing equipment def for ${id}`).toBeDefined();
      expect(commonIds.has(id), `missing ${id} from common field drop pool`).toBe(true);
    }
  });

  it('wires all 22 new class weapons with matching item icons and supports admin equip', () => {
    const newWeaponIds = [
      'fenwood-longbow', 'sunscar-hornbow',
      'gilded-oasis-lute', 'hollowbone-lute',
      'blood-bracers', 'rimeclaw-wraps',
      'dawnbreaker-mace-aegis', 'permafrost-morning-star-bulwark',
      'brassfire-carbine', 'cryo-lock-rifle',
      'emberglass-blade', 'frostbite-gladius',
      'gilded-ledger-cleaver', 'ironwood-woodsman-axe',
      'crimson-crescent-star', 'gloomspore-kunai-star',
      'mirebloom-staff-wand', 'sunpetal-scepter',
      'frostglass-shivs', 'venomfang-twin-daggers',
      'cinderheart-rod', 'glacial-spire-wand',
    ];
    for (const id of newWeaponIds) {
      const def = EQUIPMENT_BY_ID[id];
      expect(def, `missing equipment def for ${id}`).toBeDefined();
      expect(def.kind).toBe('weapon');
    }

    const p = createProgression();
    // Non-admin cannot equip an unowned weapon.
    expect(equipItem(p, 'warden', 'weapon', 'emberglass-blade').ok).toBe(false);
    // Admin can equip unowned signature weapons for their own class, but NEVER cross-class.
    const adminWarden = equipItem(p, 'warden', 'weapon', 'emberglass-blade', { admin: true });
    expect(adminWarden.ok).toBe(true);
    if (adminWarden.ok) {
      expect(adminWarden.state.equipped.warden?.weapon).toBe('emberglass-blade');
      const crossClass = equipItem(adminWarden.state, 'wizard', 'weapon', 'emberglass-blade', { admin: true });
      expect(crossClass).toEqual({ ok: false, reason: 'incompatible-slot-or-troop' });
      const priestSword = equipItem(adminWarden.state, 'priest', 'weapon', 'watchmans-shortsword', { admin: true });
      expect(priestSword).toEqual({ ok: false, reason: 'incompatible-slot-or-troop' });
      const necroSword = equipItem(adminWarden.state, 'necromancer', 'weapon', 'watchmans-shortsword', { admin: true });
      expect(necroSword).toEqual({ ok: false, reason: 'incompatible-slot-or-troop' });
    }
  });

  it('locks every weapon in the catalog strictly to signature classes and migrates legacy weapons on load', () => {
    for (const item of EQUIPMENT) {
      if (item.kind !== 'weapon') continue;
      expect(item.allowedTroops?.length, `weapon ${item.id} must specify allowedTroops`).toBeGreaterThan(0);
    }

    const legacy = normalizeProgression({
      items: { 'copper-shortsword': 2, 'ember-staff': 1 },
      equipped: {
        warden: { weapon: 'copper-shortsword' },
        priest: { weapon: 'ember-staff' },
      },
      itemTemper: { 'copper-shortsword': 3 },
      equipInstances: {
        'inst:1': {
          id: 'inst:1',
          itemId: 'grave-iron-broadsword',
          options: [{ stat: 'damage', value: 4, tier: 'blue' }],
        },
      },
    });
    expect(legacy.items['copper-shortsword']).toBeUndefined();
    expect(legacy.items['ember-staff']).toBeUndefined();
    expect(legacy.equipped.warden?.weapon).toBe('watchmans-shortsword');
    expect(legacy.equipped.priest?.weapon).toBe('mirebloom-staff-wand');
    expect(legacy.itemTemper['watchmans-shortsword']).toBe(3);
    expect(legacy.equipInstances['inst:1']?.itemId).toBe('frostbite-gladius');
  });

  it('assigns valid rarities and at least 6 class-specific weapons per character', () => {
    for (const item of EQUIPMENT) {
      expect(EQUIP_RARITIES).toContain(item.rarity);
    }

    const characterIds = Object.keys(CHARACTERS) as CharacterId[];
    for (const cid of characterIds) {
      const classWeapons = EQUIPMENT.filter(
        (item) => item.kind === 'weapon' && item.allowedTroops?.includes(cid),
      );
      expect(classWeapons.length, `${cid} weapon count`).toBeGreaterThanOrEqual(6);
      const rarities = new Set(classWeapons.map((w) => w.rarity));
      expect(rarities.has('common'), `${cid} missing common weapon`).toBe(true);
      expect(rarities.has('rare'), `${cid} missing rare weapon`).toBe(true);
      expect(rarities.has('legendary'), `${cid} missing legendary weapon`).toBe(true);
      expect(rarities.has('mythic'), `${cid} missing mythic weapon`).toBe(true);
    }
  });
});
