import { describe, expect, it } from 'vitest';
import { getSkillCombatConfig } from './combatSkills';
import {
  createEncounter, SETUPS, stepEncounter, type Encounter, type EncounterEvent, type EncounterSetup,
} from './encounter';
import { ELEMENTS, ELEMENT_TABLE, elementPct, isElement, isSkillElement, resolveAttackElement } from './elements';
import { EQUIPMENT, getEquipmentDef } from './equipment';
import { MONSTERS } from './monsters';
import { cellCenter } from './room';
import { SKILLS } from './skills';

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
    for (const id of ['crusader-judgement-smite', 'priest-consecrated-nova', 'crusader-consecrated-ground']) {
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
