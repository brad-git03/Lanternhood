import { describe, expect, it } from 'vitest';
import { CHARACTERS, type CharacterId } from './characters';
import { baseHpAtLevel, baseMpAtLevel, HP_MP_TABLE, HP_MP_TABLE_MAX_LEVEL } from './hpMpTable';
import { CRUSADER_TROOP, deriveStats, WARDEN_TROOP, WIZARD_TROOP } from './troops';

const ZERO = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };

describe('RO-style Lv 1–99 HP & MP lookup table', () => {
  it('defines 99 strictly increasing HP and MP entries for every class matching char_status Lv 1', () => {
    const ids = Object.keys(CHARACTERS) as CharacterId[];
    expect(ids.length).toBe(20);
    for (const id of ids) {
      const entry = HP_MP_TABLE[id];
      expect(entry).toBeDefined();
      expect(entry.hp.length).toBe(HP_MP_TABLE_MAX_LEVEL);
      expect(entry.mp.length).toBe(HP_MP_TABLE_MAX_LEVEL);
      expect(entry.hp[0]).toBe(CHARACTERS[id].base.maxHp);
      expect(entry.mp[0]).toBe(CHARACTERS[id].base.maxMp ?? 35);
      for (let i = 1; i < HP_MP_TABLE_MAX_LEVEL; i++) {
        expect(entry.hp[i]).toBeGreaterThan(entry.hp[i - 1]);
        expect(entry.mp[i]).toBeGreaterThan(entry.mp[i - 1]);
      }
    }
  });

  it('preserves tank vs squishy HP spread and caster vs physical MP spread at Lv 99', () => {
    expect(baseHpAtLevel('crusader', 99)).toBe(2500);
    expect(baseHpAtLevel('warden', 99)).toBe(2300);
    expect(baseHpAtLevel('wizard', 99)).toBe(1000);
    expect(baseHpAtLevel('crusader', 99)).toBeGreaterThan(baseHpAtLevel('rogue', 99));
    expect(baseHpAtLevel('rogue', 99)).toBeGreaterThan(baseHpAtLevel('wizard', 99));

    expect(baseMpAtLevel('wizard', 99)).toBe(1000);
    expect(baseMpAtLevel('priest', 99)).toBe(950);
    expect(baseMpAtLevel('warden', 99)).toBe(340);
  });

  it('extrapolates linearly above Lv 99, clamps below Lv 1, and preserves recruit aliases & base overrides', () => {
    const step99 = HP_MP_TABLE.crusader.hp[98] - HP_MP_TABLE.crusader.hp[97];
    expect(baseHpAtLevel('crusader', 100)).toBe(2500 + step99);
    expect(baseHpAtLevel('crusader', 0)).toBe(48);
    expect(baseHpAtLevel('vanguard', 50)).toBe(baseHpAtLevel('warden', 50));
    expect(baseHpAtLevel('vanguard', 50, 42)).toBe(baseHpAtLevel('warden', 50) + 2);
  });

  it('applies hybrid VIT (% + 10-VIT milestone + flat) and INT (% + flat) scaling in deriveStats', () => {
    // Lv 1 Crusader (48 HP): 10 VIT => +10% + 2% milestone = +12% => 48 * 1.12 + 20 = 73.76 => 74
    expect(deriveStats(CRUSADER_TROOP, { ...ZERO, vit: 10 }, undefined, undefined, undefined, undefined, 1).maxHp)
      .toBe(Math.round(48 * 1.12 + 20));
    // Lv 99 Wizard (1000 HP, 1000 MP) with 0 invested attrs (has +4 VIT, +39 INT class bonus at Lv 50 cap):
    // VIT 4 => 1000 * 1.04 + 8 = 1048 HP; INT 39 => 1000 * 1.39 + 78 = 1468 MP
    const lv99Wiz = deriveStats(WIZARD_TROOP, ZERO, undefined, undefined, undefined, undefined, 99);
    expect(lv99Wiz.maxHp).toBe(1048);
    expect(lv99Wiz.maxMp).toBe(1468);
    // Lv 99 Warden (2300 HP) with 0 invested attrs (has +29 VIT class bonus => +29% + 4% = +33%):
    // 2300 * 1.33 + 58 = 3117 HP
    const lv99Warden = deriveStats(WARDEN_TROOP, ZERO, undefined, undefined, undefined, undefined, 99);
    expect(lv99Warden.maxHp).toBe(Math.round(2300 * 1.33 + 58));
  });
});
