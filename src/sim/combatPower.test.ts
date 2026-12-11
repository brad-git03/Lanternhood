import { describe, expect, it } from 'vitest';
import { combatPower, combatPowerBreakdown } from './combatPower';
import { editHome } from './home';
import { ATTRIBUTES, addXp, createProgression, spendPoint, upgradeSkill } from './progression';

describe('combatPower', () => {
  it('computes a positive baseline from starting party and Main Town Hall', () => {
    const p = createProgression();
    const cp = combatPowerBreakdown(p);
    expect(cp.stats).toBe(1576);
    expect(cp.troops).toBe(0);
    expect(cp.skills).toBe(0);
    expect(cp.buildings).toBe(60);
    expect(cp.total).toBe(1636);
    expect(combatPower(p)).toBe(1636);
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
    const up = upgradeSkill(p, 'warden-tempered-strike');
    expect(up.ok).toBe(true);
    if (!up.ok) return;
    expect(combatPowerBreakdown(up.state).skills).toBe(15);
    expect(combatPower(up.state)).toBe(combatPower(p) + 15);
  });

  it('increases when buying buildings and recruiting troops, ignoring non-building pieces', () => {
    const p = { ...createProgression(), marks: 100 };
    const before = combatPowerBreakdown(p);

    const buyFence = editHome(p, { type: 'buy', kind: 'wood-fence' });
    expect(buyFence.ok).toBe(true);
    if (!buyFence.ok) return;
    expect(combatPower(buyFence.state)).toBe(before.total);

    const buyTower = editHome(p, { type: 'buy', kind: 'watchtower' });
    expect(buyTower.ok).toBe(true);
    if (!buyTower.ok) return;
    const afterBuy = combatPowerBreakdown(buyTower.state);
    expect(afterBuy.buildings).toBe(before.buildings + 20);
    expect(afterBuy.troops).toBe(0);

    const placeTower = editHome(buyTower.state, {
      type: 'place-from-inventory',
      kind: 'watchtower',
      at: { gx: 6, gy: 6 },
      facing: 0,
    });
    expect(placeTower.ok).toBe(true);
    if (!placeTower.ok) return;
    const afterPlace = combatPowerBreakdown(placeTower.state);
    expect(afterPlace.buildings).toBe(afterBuy.buildings);
    expect(afterPlace.troops).toBeGreaterThan(0);
    expect(afterPlace.total).toBeGreaterThan(afterBuy.total);
  });
});
