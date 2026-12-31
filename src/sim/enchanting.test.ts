import { describe, expect, it } from 'vitest';
import {
  AFFIX_NAMES, affixBonuses, affixProc, applyEnchantStats, canEnchant, ENCHANT_CYAN_COST,
  ENCHANT_LOCK_COST, ENCHANT_RARITIES, ENCHANT_STONES, resolveWeaponEnchant, rollEnchantRarity,
  rollWeaponEnchant, type AffixId,
} from './enchanting';
import { createEncounter, createSkillDemo, resolveEnemyAreaHit, SETUPS, stepEncounter } from './encounter';
import mapConfig from './maps.config.json';
import { MONSTERS, type MonsterKind } from './monsters';
import { createProgression, normalizeProgression } from './progression';
import { cellCenter } from './room';
import { deriveStats, WARDEN_TROOP } from './troops';

const weapon = 'watchmans-shortsword';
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

  it('uses all ten passive and combat-effect rarity tables', () => {
    const passives = {
      blazing: { damagePct: [3, 5, 8, 11, 15] },
      frostbite: { damagePct: [2, 4, 6, 9, 12] },
      vampiric: { damagePct: [2, 3, 5, 7, 10] },
      tempest: { speedPct: [4, 7, 10, 14, 19] },
      executioner: { critChancePct: [2, 3, 5, 7, 10], critDamagePct: [5, 8, 12, 17, 24] },
      aegis: { maxHpPct: [2, 4, 6, 8, 10], armorPct: [1, 2, 3, 4, 5] },
      arcane: { activeDamagePct: [3, 5, 8, 11, 15] },
      radiance: { supportPct: [3, 5, 8, 12, 16] },
      rupture: { damagePct: [2, 3, 5, 7, 10] },
      momentum: { basicDamagePct: [4, 6, 9, 13, 18] },
    };
    const procs = {
      blazing: [[18, 23, 30], [12, 16, 22], 4000],
      frostbite: [[20, 26, 33], [16, 22, 30], 4000],
      vampiric: [[100, 100, 100], [4, 6, 9], 0],
      tempest: [[14, 20, 27], [30, 42, 55], 3000],
      executioner: [[100, 100, 100], [12, 20, 30], 0],
      aegis: [[15, 21, 28], [8, 12, 17], 5000],
      arcane: [[10, 15, 20], [1000, 1000, 1000], 6000],
      radiance: [[100, 100, 100], [4, 6, 8], 8000],
      rupture: [[15, 20, 25], [5, 8, 12], 5000],
      momentum: [[100, 100, 100], [5, 8, 12], 8000],
    } as const;
    expect(Object.keys(AFFIX_NAMES)).toEqual(Object.keys(passives));
    for (const id of Object.keys(passives) as AffixId[]) {
      for (const [i, { id: rarity }] of ENCHANT_RARITIES.entries()) {
        const rune = { id, rarity };
        expect(affixBonuses(rune)).toEqual(Object.fromEntries(
          Object.entries(passives[id]).map(([stat, values]) => [stat, values[i]]),
        ));
        const [chance, power, cooldownMs] = procs[id];
        if (i < 2) expect(affixProc(rune)).toBeNull();
        else expect(affixProc(rune)).toMatchObject({ chance: chance[i - 2], power: power[i - 2], cooldownMs });
      }
    }
    expect(applyEnchantStats({ ...WARDEN_TROOP.base, def: 100 }, [{ id: 'aegis', rarity: 'mythic' }, null]).def).toBe(105);
  });

  it('draws every zone family and all ten global runes without duplicates', () => {
    expect(ENCHANT_STONES.map(({ focus }) => focus)).toEqual([
      ['tempest', 'aegis', 'executioner', 'momentum'],
      ['blazing', 'executioner', 'tempest', 'arcane'],
      ['vampiric', 'aegis', 'blazing', 'rupture'],
      ['frostbite', 'aegis', 'tempest', 'radiance'],
    ]);
    for (const entry of ENCHANT_STONES) {
      const first = new Set<AffixId>();
      const second = new Set<AffixId>();
      const p = { ...funded(), items: { [weapon]: 1, [entry.id]: 1 } };
      for (let seed = 0; seed < 150; seed++) {
        const roll = rollWeaponEnchant(p, weapon, entry.id, null, seed, 'test');
        if (!roll.ok) throw new Error(roll.reason);
        const [one, two] = roll.draft.next;
        expect(one!.id).not.toBe(two!.id);
        first.add(one!.id);
        second.add(two!.id);
      }
      expect(first).toEqual(new Set(entry.focus));
      expect(second).toEqual(new Set(Object.keys(AFFIX_NAMES)));
    }
  });

  it('keeps legacy rune IDs and rarities while normalizing duplicate runes', () => {
    const p = funded();
    const legacy = { id: 'aegis', rarity: 'mythic' } as const;
    p.weaponEnchants[weapon] = [legacy, { id: 'aegis', rarity: 'common' }];
    expect(normalizeProgression(JSON.parse(JSON.stringify(p))).weaponEnchants[weapon]).toEqual([legacy, null]);
  });

  it('configures the correct rare material on every wild roster and boss', () => {
    const zones = ['fields', 'steppe', 'mirewood', 'frostveil'] as const;
    for (const [i, zone] of zones.entries()) {
      const entry = mapConfig[zone];
      for (const monster of [...entry.monsters, ...entry.bosses]) {
        const drops = MONSTERS[monster.kind as MonsterKind].drops.filter((drop) => drop.wildOnly);
        expect(drops).toEqual([expect.objectContaining({
          itemId: ENCHANT_STONES[i].id, rarity: 'rare',
          dropRate: 0.0075,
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
    expect(stone.focus).toContain(offer.draft.next[1 - slot]?.id);
    expect(offer.state.materials.purpleCrystal).toBe(p.materials.purpleCrystal - ENCHANT_LOCK_COST);
    const worn = { weapon };
    const stats = deriveStats(WARDEN_TROOP, p.attributes, worn, {}, {}, offer.state);
    const plain = deriveStats(WARDEN_TROOP, p.attributes, worn);
    expect(stats).toMatchObject({
      maxHp: Math.round(plain.maxHp * 1.10), def: Math.round((plain.def ?? 0) * 1.05),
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

  it.each(['blazing', 'frostbite', 'tempest'] as const)('applies %s on a seeded hit', (id) => {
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
    }
  });

  it('uses HP lost for lifesteal, applies execute only at low HP, and skips Common procs', () => {
    const vamp = fight('vampiric');
    vamp.target.hp = 4;
    vamp.hero.lifestealRemainder = 64;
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

  it('triggers Aegis only after incoming HP damage and respects its ICD after shield break', () => {
    const { enc, hero, target } = fight('aegis');
    const hit = (source = target, recipient = hero, damage = 20) => {
      enc.rngState = 7;
      resolveEnemyAreaHit(enc, source, recipient, 'warden-sword-swing', enc.nextAttackId++, damage);
    };
    hit(hero, target);
    expect(hero.enchantShield).toBeUndefined();
    hero.shield = { amount: 25, untilMs: 1000, skillId: 'warden-lantern-guard' };
    hit();
    expect(hero.enchantReadyAt?.aegis).toBeUndefined();
    hero.shield = null;
    hit();
    expect(hero.enchantShield?.amount).toBe(68);
    expect(hero.enchantReadyAt?.aegis).toBe(5000);
    hero.hp = 400;
    hit(target, hero, 100);
    expect(hero.enchantShield).toBeUndefined();
    expect(enc.events.filter((ev) => ev.type === 'enchant-proc' && ev.affix === 'aegis')).toHaveLength(1);
  });

  it('keeps later enchantments from proccing on secondary lightning damage', () => {
    const { enc, hero, target } = fight('tempest');
    hero.stats.weaponAffixes = [{ id: 'tempest', rarity: 'mythic' }, { id: 'vampiric', rarity: 'mythic' }];
    const nearby = { ...target, id: 'nearby', stats: applyEnchantStats(target.stats, [{ id: 'aegis', rarity: 'mythic' }, null]) };
    enc.actors.push(nearby);
    enc.rngState = 0;
    resolveEnemyAreaHit(enc, hero, target, 'warden-sword-swing', enc.nextAttackId++, 100);
    const procs = enc.events.filter((ev) => ev.type === 'enchant-proc' && ev.affix === 'tempest');
    expect(procs).toHaveLength(1);
    expect(procs[0]).toMatchObject({ target: nearby.id });
    expect(nearby.hp).toBeLessThan(target.stats.maxHp);
    expect(nearby.enchantReadyAt?.aegis).toBeUndefined();
    const heal = enc.events.find((ev) => ev.type === 'heal' && ev.skillId === 'enchant-vampiric');
    const primary = enc.events.find((ev) => ev.type === 'hit' && ev.skillId === 'warden-sword-swing');
    expect(primary?.type).toBe('hit');
    if (primary?.type === 'hit') expect(heal).toMatchObject({ amount: Math.floor(primary.hpLost * .09) });
  });

  it('gives separate attackers separate Burns and enforces their own cooldowns', () => {
    const { enc, hero, target } = fight('blazing');
    const ally = { ...hero, id: 'burning-ally' };
    enc.actors.push(ally);
    const hit = (source: typeof hero, damage: number) => {
      enc.rngState = 7;
      resolveEnemyAreaHit(enc, source, target, 'warden-sword-swing', enc.nextAttackId++, damage);
    };
    hit(hero, 50);
    const first = target.enchantBurn!.get(hero.id);
    hit(hero, 100);
    expect(target.enchantBurn!.get(hero.id)).toBe(first);
    hit(ally, 100);
    expect(target.enchantBurn!.size).toBe(2);
    expect(hero.enchantReadyAt?.blazing).toBe(4000);
    expect(ally.enchantReadyAt?.blazing).toBe(4000);
  });

  it('caps Frostbite against bosses and rejects a weaker slow while a stronger one is active', () => {
    const { enc, hero, target } = fight('frostbite');
    const hit = () => {
      enc.rngState = 7;
      resolveEnemyAreaHit(enc, hero, target, 'warden-sword-swing', enc.nextAttackId++, 50);
    };
    target.enchantFrost = { slowPct: 35, untilMs: 1000 };
    hit();
    expect(target.enchantFrost.slowPct).toBe(35);
    expect(hero.enchantReadyAt?.frostbite).toBeUndefined();
    target.boss = 'mini';
    enc.timeMs = 1000;
    hit();
    expect(target.enchantFrost).toEqual({ slowPct: 10, untilMs: 3200 });
  });

  it('reduces the longest eligible cooldown once and leaves ultimate cooldowns alone', () => {
    const { enc } = fight('arcane');
    const demo = createSkillDemo('warden', 'warden-tempered-strike', enc.room);
    const sim = demo.encounter;
    const hero = sim.actors[0];
    hero.stats.weaponAffixes = [{ id: 'arcane', rarity: 'mythic' }, null];
    const other = { skillId: 'warden-sword-slash', cooldownMs: 30_000, remainingMs: 25_000, lastActivationMs: 0 };
    const ultimate = { ...other, skillId: 'warden-trinity-severance', remainingMs: 40_000 };
    hero.skillStates!.push(other, ultimate);
    sim.rngState = 7;
    demo.play();
    expect(other.remainingMs).toBe(24_000);
    expect(ultimate.remainingMs).toBe(40_000);
    expect(hero.enchantReadyAt?.arcane).toBe(6000);
    sim.rngState = 7;
    demo.play();
    expect(other.remainingMs).toBe(24_000);
  });

  it('applies the Arcane damage passive to active skills only', () => {
    const hit = (skillId: string, enchanted: boolean) => {
      const { enc, hero, target } = fight('arcane');
      if (!enchanted) hero.stats.weaponAffixes = undefined;
      resolveEnemyAreaHit(enc, hero, target, skillId, enc.nextAttackId++, 100);
      return target.stats.maxHp - target.hp;
    };
    expect(hit('warden-sword-swing', true)).toBe(hit('warden-sword-swing', false));
    expect(hit('warden-tempered-strike', true)).toBeGreaterThan(hit('warden-tempered-strike', false));
  });

  it('boosts outgoing heals and protects only the first successfully healed ally during the ICD', () => {
    const { enc, hero, target } = fight('radiance');
    const ally = { ...hero, id: 'ally', hp: 200 };
    const second = { ...ally, id: 'ally-2' };
    enc.actors.push(ally, second);
    for (const [i, recipient] of [hero, ally, second].entries()) {
      enc.pendingHeals.push({ id: i, source: hero.id, target: recipient.id, amount: 25, dueMs: 0 });
    }
    stepEncounter(enc);
    expect(hero.hp).toBe(129);
    expect(ally.hp).toBe(229);
    expect(second.hp).toBe(229);
    expect(ally.enchantRadiance).toEqual({ power: 8, untilMs: enc.timeMs + 3000 });
    expect(hero.enchantRadiance).toBeUndefined();
    expect(second.enchantRadiance).toBeUndefined();
    const unprotected = fight('radiance').hero;
    unprotected.id = 'unprotected';
    enc.actors.push(unprotected);
    const hit = (recipient: typeof hero) => resolveEnemyAreaHit(enc, target, recipient, 'warden-sword-swing', enc.nextAttackId++, 100);
    const allyHp = ally.hp;
    const rawHp = unprotected.hp;
    hit(ally);
    hit(unprotected);
    expect(allyHp - ally.hp).toBeLessThan(rawHp - unprotected.hp);
  });

  it('boosts a ward projectile and grants protection to the allied recipient', () => {
    const { enc } = fight('radiance');
    function ward(enchanted: boolean) {
      const demo = createSkillDemo('aegis-sage', 'aegis-sage-aegis-ward', enc.room);
      const [sage, ally] = demo.encounter.actors;
      if (enchanted) sage.stats.weaponAffixes = [{ id: 'radiance', rarity: 'mythic' }, null];
      demo.play();
      while (!ally.shield && demo.encounter.timeMs < 2500) stepEncounter(demo.encounter);
      return ally;
    }
    const base = ward(false);
    const radiant = ward(true);
    expect(base.shield?.amount).toBeGreaterThan(0);
    expect(radiant.shield?.amount).toBeGreaterThan(base.shield!.amount);
    expect(radiant.enchantRadiance?.power).toBe(8);
  });

  it('fractures only the matching defense and increases an ally’s damage until expiry', () => {
    const { enc, hero, target } = fight('rupture');
    target.stats = { ...target.stats, def: 100, mdef: 100 };
    const ally = { ...hero, id: 'ally', stats: WARDEN_TROOP.base };
    enc.actors.push(ally);
    const hit = (source: typeof hero, skill: string) => {
      enc.rngState = 7;
      const before = target.hp;
      resolveEnemyAreaHit(enc, source, target, skill, enc.nextAttackId++, 150);
      return before - target.hp;
    };
    const physical = 'warden-sword-swing';
    const magical = 'wizard-firebolt';
    const plain = hit(ally, physical);
    hit(hero, physical);
    expect(target.enchantRupture?.def).toEqual({ power: 12, untilMs: 4000 });
    expect(hit(ally, physical)).toBeGreaterThan(plain);
    hit(hero, magical);
    expect(target.enchantRupture?.mdef).toBeUndefined();
    enc.timeMs = 5000;
    expect(hit(ally, physical)).toBe(plain);
    hit(hero, magical);
    expect(target.enchantRupture?.mdef).toEqual({ power: 12, untilMs: 9000 });
  });

  it('counts Momentum once per basic action and ignores skill hits and contacts during the ICD', () => {
    const { enc, hero, target } = fight('momentum');
    const basic = 'warden-sword-swing';
    const hit = (id: number, skill = basic) =>
      resolveEnemyAreaHit(enc, hero, target, skill, id, 40);
    const first = enc.nextAttackId++;
    for (let i = 0; i < 5; i++) hit(first);
    hit(enc.nextAttackId++, 'warden-tempered-strike');
    expect(hero.enchantMomentum?.attacks.size).toBe(1);
    for (let i = 0; i < 4; i++) hit(enc.nextAttackId++);
    expect(hero.enchantReadyAt?.momentum).toBe(8000);
    expect(hero.enchantMomentum?.untilMs).toBe(4000);
    const before = target.hp;
    hit(enc.nextAttackId++);
    const empowered = before - target.hp;
    expect(hero.enchantMomentum?.attacks.size).toBe(0);
    enc.timeMs = 4000;
    const after = target.hp;
    hit(enc.nextAttackId++);
    expect(after - target.hp).toBeLessThan(empowered);
    enc.timeMs = 8000;
    hit(enc.nextAttackId++);
    expect(hero.enchantMomentum?.attacks.size).toBe(1);
  });
});
