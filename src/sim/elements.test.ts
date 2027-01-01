import { describe, expect, it, vi } from 'vitest';
import { getSkillCombatConfig } from './combatSkills';
import {
  applyOutgoingHeal, createEncounter, resolveEnemyAreaHit, SETUPS, stepEncounter, type Encounter, type EncounterEvent, type EncounterSetup,
} from './encounter';
import { ELEMENTS, ELEMENT_TABLE, elementPct, isElement, isSkillElement, resolveAttackElement } from './elements';
import { EQUIPMENT, getEquipmentDef } from './equipment';
import * as equipment from './equipment';
import { MONSTERS } from './monsters';
import { createProgression } from './progression';
import { cellCenter } from './room';
import { SKILLS } from './skills';
import { deriveStats, WARDEN_TROOP } from './troops';

type Hit = Extract<EncounterEvent, { type: 'hit' }>;
const hits = (enc: Encounter) => enc.events.filter((e): e is Hit => e.type === 'hit');
const party = SETUPS.find((s) => s.id === 'crypt-party')!;

function partyVs(kind: 'skeleton' | 'slime', maxHp = 400): Encounter {
  const enemies: NonNullable<EncounterSetup['waves']>[number] = [
    { id: 'foe', kind, pos: cellCenter(2, -1), facing: 'sw', stats: { aggroRange: 99, maxHp } },
  ];
  return createEncounter({ ...party, waves: [enemies] }, { seed: 4 });
}

function runUntil(enc: Encounter, until: (e: Encounter) => boolean, limitMs = 60_000): Encounter {
  while (!until(enc) && enc.timeMs < limitMs) stepEncounter(enc);
  return enc;
}

describe('element table', () => {
  it('covers every attack × target pair', () => {
    for (const target of ELEMENTS) {
      for (const attack of ELEMENTS) expect(typeof ELEMENT_TABLE[target][attack]).toBe('number');
    }
  });

  it('matches the reference cells (attack → target)', () => {
    const cases: [typeof ELEMENTS[number], typeof ELEMENTS[number], number][] = [
      ['ghost', 'neutral', 70], ['neutral', 'ghost', 70], ['ghost', 'ghost', 125],
      ['water', 'water', 25], ['fire', 'water', 90], ['wind', 'water', 175],
      ['earth', 'earth', 25], ['fire', 'earth', 150], ['wind', 'earth', 90], ['poison', 'earth', 125],
      ['water', 'fire', 150], ['earth', 'fire', 90], ['fire', 'fire', 25], ['poison', 'fire', 125],
      ['water', 'wind', 90], ['earth', 'wind', 150], ['wind', 'wind', 25], ['poison', 'wind', 125],
      ['poison', 'poison', 0], ['shadow', 'poison', 50], ['undead', 'poison', 50],
      ['water', 'holy', 75], ['poison', 'holy', 75], ['holy', 'holy', 0], ['shadow', 'holy', 125], ['ghost', 'holy', 75], ['undead', 'holy', 100],
      ['poison', 'shadow', 50], ['holy', 'shadow', 125], ['shadow', 'shadow', 0], ['ghost', 'shadow', 75], ['undead', 'shadow', 0],
      ['fire', 'undead', 125], ['poison', 'undead', 0], ['holy', 'undead', 150], ['shadow', 'undead', 0], ['undead', 'undead', 0],
      ['neutral', 'neutral', 100], ['holy', 'neutral', 100],
    ];
    for (const [attack, target, pct] of cases) expect(elementPct(attack, target), `${attack} → ${target}`).toBe(pct);
  });

  it('endows Neutral attacks with the weapon element, never Forced Neutral ones', () => {
    expect(resolveAttackElement('neutral', 'fire')).toBe('fire');
    expect(resolveAttackElement(undefined, 'holy')).toBe('holy');
    expect(resolveAttackElement('neutral')).toBe('neutral');
    expect(resolveAttackElement('forcedNeutral', 'fire')).toBe('neutral');
    expect(resolveAttackElement('fire', 'water')).toBe('fire');
  });
});

describe('config elements', () => {
  it('gives every skill a valid element and tags damaging skills explicitly', () => {
    for (const s of SKILLS) expect(isSkillElement(s.element), s.id).toBe(true);
    expect(SKILLS.find((s) => s.id === 'wizard-firebolt')!.element).toBe('fire');
    expect(SKILLS.find((s) => s.id === 'merchant-coin-burst')!.element).toBe('forcedNeutral');
    expect(SKILLS.find((s) => s.id === 'warden-sword-swing')!.element).toBe('neutral');
  });

  it('retires the per-skill undead bonus in favour of Holy → Undead', () => {
    for (const id of ['crusader-judgement-smite', 'priest-consecrated-nova', 'crusader-sanctified-bastion']) {
      expect(getSkillCombatConfig(id)!.damage.undeadMul, id).toBe(1);
      expect(SKILLS.find((s) => s.id === id)!.element, id).toBe('holy');
    }
  });

  it('gives every monster an element', () => {
    for (const m of Object.values(MONSTERS)) expect(isElement(m.base.element), m.kind).toBe(true);
    expect(MONSTERS.skeleton.base.element).toBe('undead');
    expect(MONSTERS.slime.base.element).toBe('water');
    expect(MONSTERS['hollow-regent'].base.element).toBe('ghost');
  });

  it('keeps equipment elements only on weapons, ammo and armor', () => {
    expect(getEquipmentDef('emberglass-blade')!.element).toBe('fire');
    expect(getEquipmentDef('white-linen-vestment')!.element).toBe('holy');
    for (const item of EQUIPMENT) {
      if (item.element) expect(['weapon', 'ammo', 'armor'], item.id).toContain(item.kind);
    }
  });
});

describe('element damage in combat', () => {
  it('checks outgoing and target elements separately and includes boss damage within the matchup cap', () => {
    const enc = partyVs('skeleton', 2000);
    const warden = enc.actors.find((actor) => actor.id === 'warden')!;
    const foe = enc.actors.find((actor) => actor.id === 'foe')!;
    Object.assign(warden.stats, { weaponElement: 'fire', damageOfElementPct: { fire: 8 }, damageVsElementPct: { undead: 10 }, damageVsBossPct: 20 });
    Object.assign(foe.stats, { element: 'undead', def: 0, mdef: 0 });
    resolveEnemyAreaHit(enc, warden, foe, 'test-attack', 100, 100);
    expect(hits(enc).at(-1)).toMatchObject({ element: 'fire', hpLost: 148 }); // 100 × 1.18 × 1.25
    foe.boss = 'mini';
    resolveEnemyAreaHit(enc, warden, foe, 'test-attack', 101, 100);
    expect(hits(enc).at(-1)).toMatchObject({ element: 'fire', hpLost: 163 }); // 30% matchup cap
    warden.stats.weaponElement = undefined;
    foe.boss = null;
    resolveEnemyAreaHit(enc, warden, foe, 'test-attack', 102, 100);
    expect(hits(enc).at(-1)).toMatchObject({ element: 'neutral', hpLost: 110 });
  });

  it('penetrates physical DEF and adds healing power before the target HP cap', () => {
    const enc = partyVs('skeleton', 2000);
    const warden = enc.actors.find((actor) => actor.id === 'warden')!;
    const priest = enc.actors.find((actor) => actor.id === 'priest')!;
    const foe = enc.actors.find((actor) => actor.id === 'foe')!;
    Object.assign(foe.stats, { element: 'neutral', def: 100, mdef: 100 });
    warden.stats.defensePenetrationPct = 20;
    resolveEnemyAreaHit(enc, warden, foe, 'test-attack', 100, 200);
    expect(hits(enc).at(-1)?.hpLost).toBe(120);
    priest.stats.defensePenetrationPct = 20;
    resolveEnemyAreaHit(enc, priest, foe, 'priest-fireball', 101, 200);
    expect(hits(enc).at(-1)?.hpLost).toBe(100);

    priest.stats.healingPowerPct = 20;
    warden.hp = warden.stats.maxHp - 20;
    expect(applyOutgoingHeal(enc, priest, warden, 10)).toBe(12);
    expect(applyOutgoingHeal(enc, priest, warden, 10)).toBe(8);
  });

  it('subtracts critical defense from the critical multiplier with a normal-hit floor', () => {
    function firstSwing(critChancePct: number, critDamagePct: number, critDefensePct: number) {
      const enc = partyVs('skeleton', 2000);
      const warden = enc.actors.find((actor) => actor.id === 'warden')!;
      const foe = enc.actors.find((actor) => actor.id === 'foe')!;
      enc.actors = [warden, foe];
      warden.skillStates = [];
      Object.assign(warden.stats, { damage: 100, hit: 999, critChancePct, critDamagePct });
      Object.assign(foe.stats, { element: 'neutral', def: 0, damage: 0, critDefensePct });
      runUntil(enc, (e) => hits(e).some((hit) => hit.attacker === warden.id), 5000);
      return hits(enc).find((hit) => hit.attacker === warden.id)!;
    }
    const normal = firstSwing(0, 175, 25);
    expect(firstSwing(100, 175, 25)).toMatchObject({ critical: true, damage: Math.round(normal.damage * 1.5) });
    expect(firstSwing(100, 120, 50)).toMatchObject({ critical: true, damage: normal.damage });
  });

  it('stacks gear resistance per incoming element, caps it at 20%, and applies it after the elemental matchup', () => {
    const armor = getEquipmentDef('crypt-mail')!;
    const accessory = getEquipmentDef('iron-signet')!;
    const catalog = vi.spyOn(equipment, 'getEquipmentDef').mockImplementation((id) => {
      if (id !== armor.id && id !== accessory.id) return equipment.EQUIPMENT_BY_ID[id];
      const item = id === armor.id ? armor : accessory;
      const amount = id === armor.id ? 8 : 15;
      return { ...item, ...equipment.parseEquipmentBonuses(id, [['damageTakenFromElementPct', 'fire', amount]]) };
    });
    try {
      const stats = deriveStats(WARDEN_TROOP, createProgression().attributes, { armor: armor.id, accessory1: accessory.id });
      expect(stats.elementResistancePct).toEqual({ fire: 20 });
      const enc = partyVs('skeleton');
      const warden = enc.actors.find((actor) => actor.id === 'warden')!;
      const foe = enc.actors.find((actor) => actor.id === 'foe')!;
      warden.stats = { ...stats, element: 'water', maxHp: 500, def: 0, mdef: 0 };
      warden.hp = 500;

      resolveEnemyAreaHit(enc, foe, warden, 'serpent-fire', 100, 100);
      expect(hits(enc).at(-1)).toMatchObject({ element: 'fire', elementPct: 90, damage: 90, hpLost: 72 });
      resolveEnemyAreaHit(enc, foe, warden, 'serpent-ice', 101, 100);
      expect(hits(enc).at(-1)).toMatchObject({ element: 'water', elementPct: 25, damage: 25, hpLost: 25 });
    } finally {
      catalog.mockRestore();
    }
  });

  it('Holy Sacred Spark deals 150% to an undead skeleton; neutral swings stay at 100%', () => {
    const fight = partyVs('skeleton');
    const priest = fight.actors.find((actor) => actor.id === 'priest')!;
    priest.pos = cellCenter(3, -1);
    priest.skillStates = [];
    const enc = runUntil(fight, (e) => hits(e).some((h) => h.attacker === 'priest') && hits(e).some((h) => h.attacker === 'warden'));
    const spark = hits(enc).find((h) => h.attacker === 'priest')!;
    expect(spark).toMatchObject({ element: 'holy', elementPct: 150 });
    const swing = hits(enc).find((h) => h.attacker === 'warden')!;
    expect(swing.element).toBe('neutral');
    expect(swing.elementPct).toBeUndefined();
  });

  it('Fire Fireball deals 90% to a water slime', () => {
    const enc = runUntil(partyVs('slime'), (e) => hits(e).some((h) => h.attacker === 'wizard'));
    expect(hits(enc).find((h) => h.attacker === 'wizard')).toMatchObject({ element: 'fire', elementPct: 90 });
  });

  it('a poison-endowed weapon is immune-blocked by undead and deals 0', () => {
    const enc = partyVs('skeleton');
    enc.actors.find((a) => a.id === 'warden')!.stats.weaponElement = 'poison';
    runUntil(enc, (e) => hits(e).some((h) => h.attacker === 'warden'));
    const swing = hits(enc).find((h) => h.attacker === 'warden')!;
    expect(swing).toMatchObject({ element: 'poison', elementPct: 0, hpLost: 0, critical: false });
  });

  it('an armor element changes incoming damage (undead armor ignores undead attacks)', () => {
    const enc = partyVs('skeleton');
    for (const a of enc.actors) if (a.team === 'hero') a.stats.element = 'undead';
    runUntil(enc, (e) => hits(e).some((h) => h.attacker === 'foe'));
    const bite = hits(enc).find((h) => h.attacker === 'foe')!;
    expect(bite).toMatchObject({ element: 'undead', elementPct: 0, hpLost: 0 });
  });
});
