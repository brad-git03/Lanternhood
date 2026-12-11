import { describe, expect, it } from 'vitest';
import {
  canEnchant, ENCHANT_CYAN_COST, ENCHANT_LOCK_COST, ENCHANT_STONES,
  resolveWeaponEnchant, rollEnchantRarity, rollWeaponEnchant, type AffixId,
} from './enchanting';
import { createEncounter, SETUPS, stepEncounter } from './encounter';
import mapConfig from './maps.config.json';
import { MONSTERS, type MonsterKind } from './monsters';
import { createProgression, normalizeProgression } from './progression';
import { cellCenter } from './room';
import { deriveStats, WARDEN_TROOP } from './troops';

const weapon = 'copper-shortsword';
const stone = ENCHANT_STONES[0];
const funded = () => ({
  ...createProgression(),
  items: { [weapon]: 1, [stone.id]: 2, 'iron-cap': 1 },
  materials: { cyanCrystal: 9, purpleCrystal: 4 },
});

describe('weapon enchanting', () => {
  it('uses precise tier boundaries for each slot', () => {
    expect([0, .599999, .6, .85, .95, .99, .999999].map(rollEnchantRarity))
      .toEqual(['common', 'common', 'uncommon', 'rare', 'epic', 'mythic', 'mythic']);
  });

  it('configures the correct rare material on every wild roster and boss', () => {
    const zones = ['fields', 'steppe', 'mirewood', 'frostveil'] as const;
    for (const [i, zone] of zones.entries()) {
      const entry = mapConfig[zone];
      for (const monster of [...entry.monsters, ...entry.bosses]) {
        const drops = MONSTERS[monster.kind as MonsterKind].drops.filter((drop) => drop.wildOnly);
        expect(drops).toEqual([expect.objectContaining({
          itemId: ENCHANT_STONES[i].id, rarity: 'rare',
          dropRate: 'count' in monster ? .25 : .04,
        })]);
      }
    }
  });

  it('charges once, round-trips a paid offer, and keeps or equips it exactly once', () => {
    const p = funded();
    expect(canEnchant(p, 'iron-cap', stone.id, null)).toBe('weapon-required');
    expect(canEnchant(p, weapon, stone.id, 0)).toBe('invalid-lock');
    expect(canEnchant(p, weapon, 'bog-slime-gland', null)).toBe('missing-stone');
    const offer = rollWeaponEnchant(p, weapon, stone.id, null, 12, 'offer');
    if (!offer.ok) throw new Error(offer.reason);
    expect(offer.draft.next[0]?.id).toBeOneOf([...stone.focus]);
    expect(offer.draft.next[0]?.id).not.toBe(offer.draft.next[1]?.id);
    const restored = normalizeProgression(JSON.parse(JSON.stringify(offer.state)));
    expect(restored.enchantDraft).toEqual(offer.draft);
    expect(restored.weaponEnchants).toEqual({});
    expect(restored.materials.cyanCrystal).toBe(p.materials.cyanCrystal - ENCHANT_CYAN_COST);
    expect(restored.items[stone.id]).toBe(1);
    expect(rollWeaponEnchant(restored, weapon, stone.id, null, 12, 'second')).toMatchObject({ reason: 'pending-roll' });
    expect(resolveWeaponEnchant(restored, 'stale', 'equip')).toMatchObject({ reason: 'stale-roll' });
    const equipped = resolveWeaponEnchant(restored, 'offer', 'equip');
    if (!equipped.ok) throw new Error(equipped.reason);
    expect(equipped.state.weaponEnchants[weapon]).toEqual(offer.draft.next);
    expect(resolveWeaponEnchant(equipped.state, 'offer', 'equip')).toMatchObject({ reason: 'stale-roll' });
    const kept = resolveWeaponEnchant(restored, 'offer', 'keep');
    if (!kept.ok) throw new Error(kept.reason);
    expect(kept.state.weaponEnchants).toEqual({});
    expect(kept.state.materials).toEqual(restored.materials);
  });

  it.each([0, 1] as const)('locks slot %s and derives bonuses only from accepted affixes', (slot) => {
    const p = funded();
    p.weaponEnchants[weapon] = [{ id: 'aegis', rarity: 'mythic' }, { id: 'tempest', rarity: 'epic' }];
    expect(canEnchant({ ...p, materials: { cyanCrystal: 9, purpleCrystal: 0 } }, weapon, stone.id, slot)).toBe('missing-purple');
    const offer = rollWeaponEnchant(p, weapon, stone.id, slot, 15, 'locked');
    if (!offer.ok) throw new Error(offer.reason);
    expect(offer.draft.next[slot]).toEqual(p.weaponEnchants[weapon][slot]);
    expect(offer.draft.next[1 - slot]?.id).not.toBe(offer.draft.next[slot]?.id);
    expect(offer.state.materials.purpleCrystal).toBe(p.materials.purpleCrystal - ENCHANT_LOCK_COST);
    const worn = { weapon };
    const stats = deriveStats(WARDEN_TROOP, p.attributes, worn, {}, {}, offer.state);
    const plain = deriveStats(WARDEN_TROOP, p.attributes, worn);
    expect(stats).toMatchObject({
      maxHp: plain.maxHp + 22, def: (plain.def ?? 0) + 2,
      attackSpeedPct: plain.attackSpeedPct + 14, castSpeedPct: plain.castSpeedPct + 14,
      weaponAffixes: p.weaponEnchants[weapon],
    });
    expect(deriveStats(WARDEN_TROOP, p.attributes, {}, {}, {}, offer.state).weaponAffixes).toBeUndefined();
  });
});

describe('live enchant procs', () => {
  function fight(id: AffixId, rarity: 'common' | 'mythic' = 'mythic') {
    const base = SETUPS.find((setup) => setup.id === 'vein-guard')!;
    const stats = { ...WARDEN_TROOP.base, maxHp: 400, damage: 50, weaponAffixes: [{ id, rarity }, null] } as const;
    const enc = createEncounter({
      ...base,
      warden: { ...base.warden, pos: cellCenter(0, 0) },
      skeleton: { ...base.skeleton!, pos: cellCenter(1, 0), stats: { maxHp: 2600, damage: 0, moveSpeed: .2 } },
    }, { heroStats: stats, seed: 142 });
    const [hero, target] = enc.actors;
    hero.hp = 100;
    return { enc, hero, target };
  }

  it.each(['blazing', 'frostbite', 'tempest', 'aegis'] as const)('applies %s on a seeded hit', (id) => {
    const { enc, hero, target } = fight(id);
    const proc = () => enc.events.find((ev) => ev.type === 'enchant-proc' && ev.affix === id);
    while (!proc() && enc.timeMs < 20_000) stepEncounter(enc);
    expect(proc()).toBeDefined();
    switch (id) {
      case 'blazing': {
        hero.stunUntilMs = enc.timeMs + 5000;
        while (target.enchantBurn) stepEncounter(enc);
        expect(enc.events.filter((event) => event.type === 'hit' && event.skillId === 'enchant-blazing')).toHaveLength(3);
        break;
      }
      case 'frostbite': {
        expect(target.enchantFrost?.slowPct).toBe(30);
        target.cooldownMs = 1000;
        stepEncounter(enc, 100);
        expect(target.cooldownMs).toBeCloseTo(930);
        break;
      }
      case 'tempest':
        expect(enc.events.find((event) => event.type === 'hit' && event.skillId === 'enchant-tempest')).toMatchObject({ target: target.id, critical: false });
        break;
      case 'aegis':
        expect(hero.enchantShield?.amount).toBe(68);
        break;
    }
  });

  it('uses HP lost for lifesteal, applies execute only at low HP, and skips Common procs', () => {
    const vamp = fight('vampiric');
    vamp.target.hp = 4;
    vamp.hero.lifestealRemainder = 60;
    while (vamp.enc.winner === null && vamp.enc.timeMs < 5000) stepEncounter(vamp.enc);
    expect(vamp.enc.events.find((event) => event.type === 'heal')).toMatchObject({ amount: 1, skillId: 'enchant-vampiric' });

    const execute = fight('executioner');
    execute.target.hp = 780;
    while (!execute.enc.events.some((event) => event.type === 'enchant-proc') && execute.enc.timeMs < 5000) stepEncounter(execute.enc);
    expect(execute.enc.events.some((event) => event.type === 'enchant-proc' && event.affix === 'executioner')).toBe(true);

    const common = fight('aegis', 'common');
    while (common.enc.timeMs < 20_000) stepEncounter(common.enc);
    expect(common.enc.events.some((event) => event.type === 'enchant-proc')).toBe(false);
  });
});
