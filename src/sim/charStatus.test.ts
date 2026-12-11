import { describe, expect, it } from 'vitest';
import { CHARACTERS, getCharacterStatus, type CharacterId } from './characters';
import { SKILL_BY_ID } from './skills';
import { PARTY, ROSTER } from './troops';

const ALL_CHARACTERS: CharacterId[] = [
  'warden',
  'wizard',
  'priest',
  'bard',
  'merchant',
  'rogue',
  'ninja',
  'brawler',
  'crusader',
  'gunner',
  'archer',
];

describe('char_status DB config', () => {
  it('loads valid base stats, roles, and skill IDs for every troop', () => {
    for (const id of ALL_CHARACTERS) {
      const def = getCharacterStatus(id);
      expect(def.id).toBe(id);
      expect(def.name.length).toBeGreaterThan(0);
      expect(['melee', 'ranged', 'mage']).toContain(def.role);
      expect(def.base.maxHp).toBeGreaterThan(0);
      expect(def.base.damage).toBeGreaterThan(0);
      expect(def.base.range).toBeGreaterThan(0);
      expect(def.base.moveSpeed).toBeGreaterThan(0);
      expect(def.base.recoveryMs).toBeGreaterThan(0);
      for (const skillId of def.skillIds) {
        expect(SKILL_BY_ID[skillId]).toBeDefined();
      }
    }
  });

  it('keeps PARTY and ROSTER synced with CHARACTERS', () => {
    for (const troop of PARTY) {
      expect(troop.base).toEqual(CHARACTERS[troop.id as CharacterId].base);
    }
    expect(ROSTER.some((t) => t.id === 'archer')).toBe(true);
  });
});
