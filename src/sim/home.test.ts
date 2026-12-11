import { describe, expect, it } from 'vitest';
import { LOBBY_SETUP } from './dungeon';
import { createEncounter, troopHealth } from './encounter';
import { editHome, homeObstacles, homeRecruits, inventoryCount, totalInventoryCount, type HomeEdit } from './home';
import { normalizeProgression, type Progression } from './progression';
import { cellKey, cellOf } from './room';

const apply = (p: Progression, edit: HomeEdit) => {
  const result = editHome(p, edit);
  if (!result.ok) throw new Error(result.reason);
  return result.state;
};

describe('Emberstead builder', () => {
  it('migrates existing progression to the starter lot and restores an intentionally empty lot', () => {
    const p = normalizeProgression({ marks: 45, townDistricts: ['trade-row'] });
    expect(p.townDistricts).toEqual(['trade-row']);
    expect(p.home.lots).toEqual([]);
    expect(p.home.pieces.some((piece) => piece.kind === 'hall')).toBe(true);
    expect(normalizeProgression({ ...p, home: { lots: [], pieces: [], nextId: 9 } }).home.pieces).toEqual([]);
  });

  it('buys adjacent lots once, then validates the whole footprint across lot boundaries', () => {
    const p = normalizeProgression({ marks: 100 });
    const tower = { type: 'place', kind: 'training', at: { gx: 11, gy: 10 }, facing: 0 } as const;
    expect(editHome(p, tower)).toMatchObject({ reason: 'unowned-cell' });
    expect(editHome(p, { type: 'expand', lot: 'lower' })).toMatchObject({ reason: 'lot-unavailable' });
    const expanded = apply(p, { type: 'expand', lot: 'lower-right' });
    expect(expanded.marks).toBe(90);
    expect(editHome(expanded, { type: 'expand', lot: 'lower-right' })).toMatchObject({ reason: 'lot-unavailable' });
    const trained = apply(expanded, tower);
    expect(trained.marks).toBe(70);
    expect(homeObstacles(trained.home).has(cellKey({ gx: 12, gy: 11 }))).toBe(true);
    expect(homeRecruits(trained.home)).toBe(2);
  });

  it('moves and removes layered pieces without a fee or a refund', () => {
    const p = normalizeProgression({ marks: 30 });
    const at = { gx: 10, gy: 9 };
    const tower = apply(p, { type: 'place', kind: 'watchtower', at, facing: 0 });
    expect(tower.marks).toBe(20);
    expect(editHome(tower, { type: 'place', kind: 'wood-fence', at, facing: 1 })).toMatchObject({ reason: 'occupied-cell' });
    const id = tower.home.nextId - 1;
    const destination = { gx: 11, gy: 11 };
    const moved = apply(tower, { type: 'move', id, at: destination, facing: 0 });
    expect(moved.home.pieces.find((piece) => piece.id === id)).toMatchObject(destination);
    expect(homeObstacles(moved.home).has(cellKey(at))).toBe(false);
    const cleared = apply(moved, { type: 'remove', id });
    expect(cleared.marks).toBe(20);
    expect(homeRecruits(cleared.home)).toBe(0);
    expect(cleared.home.pieces.some((piece) => piece.kind === 'flagstone' && piece.gx === at.gx && piece.gy === at.gy)).toBe(true);
  });

  it('rejects insufficient funds and protects the rally tile', () => {
    const p = normalizeProgression({});
    expect(editHome(p, { type: 'place', kind: 'watchtower', at: { gx: 11, gy: 11 }, facing: 0 }))
      .toMatchObject({ reason: 'insufficient-marks' });
    expect(editHome(p, { type: 'place', kind: 'wood-fence', at: { gx: 9, gy: 9 }, facing: 0 }))
      .toMatchObject({ reason: 'rally-cell' });
  });

  it('adds distinct guards to a new expedition roster at valid unique spawns', () => {
    const enc = createEncounter(LOBBY_SETUP, { recruits: 3 });
    expect(troopHealth(enc).deployed).toBe(6);
    expect(new Set(enc.actors.map((a) => cellKey(cellOf(a.pos)))).size).toBe(6);
    expect(enc.actors.filter((a) => a.name === 'Emberstead Guard').map((a) => a.id))
      .toEqual(['ember-guard-1', 'ember-guard-2', 'ember-guard-3']);
  });

  it('buys pieces into inventory and places them from inventory without extra cost', () => {
    const p = normalizeProgression({ marks: 25 });
    expect(editHome(p, { type: 'buy', kind: 'hall' })).toMatchObject({ reason: 'hall-exists' });
    const bought = apply(p, { type: 'buy', kind: 'watchtower' });
    expect(bought.marks).toBe(15);
    expect(inventoryCount(bought.home, 'watchtower')).toBe(1);
    expect(totalInventoryCount(bought.home)).toBe(1);

    const placed = apply(bought, { type: 'place-from-inventory', kind: 'watchtower', at: { gx: 10, gy: 10 }, facing: 0 });
    expect(placed.marks).toBe(15);
    expect(inventoryCount(placed.home, 'watchtower')).toBe(0);
    expect(homeRecruits(placed.home)).toBe(1);
    expect(editHome(placed, { type: 'place-from-inventory', kind: 'watchtower', at: { gx: 11, gy: 10 }, facing: 0 }))
      .toMatchObject({ reason: 'not-in-inventory' });

    const saved = normalizeProgression(bought);
    expect(inventoryCount(saved.home, 'watchtower')).toBe(1);
  });
});
