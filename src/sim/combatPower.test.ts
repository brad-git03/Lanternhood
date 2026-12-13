import { describe, expect, it } from 'vitest';
import { combatPower, combatPowerBreakdown } from './combatPower';
import { ATTRIBUTES, addXp, createProgression, spendPoint, upgradeSkill } from './progression';

describe('combatPower', () => {
  it('computes a positive baseline from starting party with no building bonus', () => {
    const p = createProgression();
    const cp = combatPowerBreakdown(p);
    expect(cp.stats).toBeGreaterThan(0);
    expect(cp.troops).toBe(0);
    expect(cp.buildings).toBe(0);
    expect(cp.total).toBe(cp.stats + cp.skills);
    expect(combatPower(p)).toBe(cp.total);
  });

  it('increases when leveling up and spending points on any attribute', () => {
    const base = createProgression();
    const leveled = addXp(base, 100).state;
    expect(combatPower(leveled)).toBeGreaterThan(combatPower(base));

    for (const attr of ATTRIBUTES) {
      const spent = spendPoint(leveled, attr);
      expect(spent.ok).toBe(true);
      if (!spent.ok) continue;
      expect(combatPowerBreakdown(spent.state).stats).toBeGreaterThan(combatPowerBreakdown(leveled).stats);
      expect(combatPower(spent.state)).toBeGreaterThan(combatPower(leveled));
    }
  });

  it('increases when unlocking or upgrading a troop skill', () => {
    const p = createProgression();
    const before = combatPowerBreakdown(p);
    const up = upgradeSkill(p, 'warden-tempered-strike');
    expect(up.ok).toBe(true);
    if (!up.ok) return;
    expect(combatPowerBreakdown(up.state).skills).toBe(before.skills + 15);
    expect(combatPower(up.state)).toBe(before.total + 15);
  });
});
