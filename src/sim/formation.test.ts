import { describe, expect, it } from 'vitest';
import { LOBBY_SETUP } from './dungeon';
import { createEncounter } from './encounter';
import { generateFields } from './fields';
import { createFieldsEncounter, stepFieldsEncounter } from './fieldsEncounter';
import { FORMATION_SPACING, FormationTrail, editFormationPreset, placeFormationFollower, setFormation } from './formation';
import { FormationFollower, marchGoals } from './formationMarch';
import { FORMATION_DEPTH, formationTemplate } from './formationPattern';
import { advanceWalker, createWalker, isPartyEditLocked } from './overworld';
import { createProgression, normalizeProgression } from './progression';
import { cellKey, cellOf, isFloor } from './room';

describe('party formations', () => {
  it('loads a saved leader and lineup after normalization, including two copies of one class', () => {
    const oldSave = normalizeProgression({ ...createProgression(), formationPresets: undefined });
    expect(oldSave.formationPresets).toEqual([]);
    const state = { ...oldSave, hiredTroops: { rogue: 1 }, activeParty: ['wizard', 'rogue', 'warden', 'rogue'] };
    const saved = editFormationPreset(state, 'save', '', ' Ambush ');
    if (!saved.ok) throw new Error(saved.reason);
    const reloaded = normalizeProgression(JSON.parse(JSON.stringify(saved.state)));
    expect(reloaded.activeParty).toEqual(state.activeParty);
    const changed = { ...reloaded, activeParty: ['warden'] };
    expect(editFormationPreset(changed, 'load', 'Ambush', '')).toMatchObject({
      ok: true, state: { activeParty: state.activeParty },
    });
    expect(setFormation(changed, ['rogue', 'rogue', 'rogue']).ok).toBe(false);
  });

  it('samples the leader’s floor path through a right-angle turn', () => {
    const leader = createWalker({ gx: 0, gy: 0 }, 4);
    leader.route = [{ gx: 2.5, gy: 0.5 }, { gx: 2.5, gy: 2.5 }];
    const trail = new FormationTrail(leader.pos);
    advanceWalker(leader, 650, (point) => trail.record(point, 2));
    const first = trail.position(1);
    const last = trail.position(2);
    expect(leader.pos.gy).toBeCloseTo(1.1);
    expect(first.gy).toBe(0.5);
    expect(first.gx).toBeCloseTo(3.1 - FORMATION_SPACING);
    expect(last.gx).toBeCloseTo(3.1 - 2 * FORMATION_SPACING);
    expect(last.gy).toBe(0.5);
  });

  it('spawns a reordered Crypt lineup with its leader in front and no overlapping slots', () => {
    const activeParty = ['priest', 'wizard', 'warden', 'bard', 'merchant', 'ninja', 'brawler', 'crusader', 'gunner', 'rogue'];
    const encounter = createEncounter(LOBBY_SETUP, { activeParty, formationEntry: true });
    expect(encounter.actors.map((actor) => actor.id)).toEqual(activeParty);
    const cells = encounter.actors.map((actor) => cellOf(actor.pos));
    expect(cells[0]).toEqual(cellOf(LOBBY_SETUP.warden.pos));
    expect(new Set(cells.map(cellKey)).size).toBe(activeParty.length);
    expect(cells.every((cell) => isFloor(encounter.room, cell))).toBe(true);
    expect(cells.map((cell) => cell.gy)).toEqual(cells.map((cell) => cell.gy).sort((a, b) => a - b));
  });

  it('marches a wild deployment behind the chosen leader with the last troop furthest down the trail', () => {
    const progression = { ...createProgression(), activeParty: ['priest', 'warden', 'rogue'] };
    const field = createFieldsEncounter(progression, generateFields(99), 99);
    const heroes = field.encounter.actors.filter((actor) => actor.team === 'hero');
    field.encounter.actors = heroes;
    expect(cellOf(heroes[0].pos)).toEqual(field.entrance);
    for (let step = 0; step < 250; step++) stepFieldsEncounter(field);
    const { leaderId, trail } = field.march!;
    expect(leaderId).toBe('priest');
    expect(heroes.map((hero) => hero.id)).toEqual(progression.activeParty);
    expect(heroes[2].pos).toEqual(trail.position(2));
    expect(heroes[1].pos).toEqual(trail.position(1));
    expect(new Set(heroes.map((hero) => cellKey(hero.pos))).size).toBe(3);
  });

  it('migrates old presets and restores custom boxes with a named lineup', () => {
    const oldPreset = { name: 'Old', party: ['warden', 'wizard', 'rogue'] };
    const p = normalizeProgression({ ...createProgression(), activeParty: oldPreset.party, formationPresets: [oldPreset] });
    expect(p.formationPresets[0].pattern).toEqual(formationTemplate('Single File', 2));
    const formed = setFormation(p, p.activeParty, formationTemplate('Two Columns', 2));
    if (!formed.ok) throw new Error(formed.reason);
    const moved = placeFormationFollower(formed.state, 2, { side: -2, row: 4 });
    if (!moved.ok) throw new Error(moved.reason);
    const swapped = placeFormationFollower(moved.state, 1, { side: -2, row: 4 });
    if (!swapped.ok) throw new Error(swapped.reason);
    const custom = [{ side: -2, row: 4 }, { side: -1, row: 1 }];
    expect(swapped.state.formationPattern).toEqual(custom);
    const saved = editFormationPreset(swapped.state, 'save', '', 'Custom');
    if (!saved.ok) throw new Error(saved.reason);
    const reloaded = normalizeProgression(JSON.parse(JSON.stringify(saved.state)));
    const old = editFormationPreset(reloaded, 'load', 'Old', '');
    if (!old.ok) throw new Error(old.reason);
    expect(old.state.formationPattern).toEqual(formationTemplate('Single File', 2));
    expect(editFormationPreset(old.state, 'load', 'Custom', '')).toMatchObject({
      ok: true, state: { activeParty: oldPreset.party, formationPattern: custom },
    });
    expect(placeFormationFollower(reloaded, 0, { side: 0, row: 1 }).ok).toBe(false);
  });

  it('turns the boxes with the leader and files onto a one-cell crossing before spreading out again', () => {
    const grid = {
      bounds: { minGx: 0, maxGx: 11, minGy: 0, maxGy: 8 },
      walls: [5, 6].flatMap((gx) => Array.from({ length: 9 }, (_, gy) => ({ gx, gy })).filter(({ gy }) => gy !== 4)),
    };
    const pattern = [{ side: -1, row: 2 }, { side: 1, row: 1 }];
    const trail = new FormationTrail({ gx: 3.5, gy: 4.5 });
    expect(marchGoals(trail, { gx: 3.5, gy: 4.5 }, 'sw', pattern, grid)).toEqual([
      { gx: 4.5, gy: 2.5 }, { gx: 2.5, gy: 3.5 },
    ]);
    const followers = [new FormationFollower(), new FormationFollower()];
    let positions = [{ gx: 1.5, gy: 3.5 }, { gx: 2.5, gy: 5.5 }];
    for (let i = 1; i <= 140; i++) {
      const leader = { gx: Math.min(10.5, 3.5 + i / 15), gy: 4.5 };
      trail.record(leader, 2);
      const goals = marchGoals(trail, leader, 'se', pattern, grid, undefined, { gx: leader.gx + 1, gy: leader.gy });
      if (cellOf(leader).gx === 6) expect(goals).toEqual([trail.position(2), trail.position(1)]);
      positions = positions.map((pos, index) => followers[index].step(pos, goals[index], 0.18, grid));
      expect(positions.every((pos) => isFloor(grid, cellOf(pos)))).toBe(true);
    }
    expect(positions).toEqual([{ gx: 8.5, gy: 3.5 }, { gx: 9.5, gy: 5.5 }]);
  });

  it('places Crypt troops in requested boxes that fit and finds an open cell for the rest', () => {
    const activeParty = ['warden', 'wizard', 'rogue'];
    const encounter = createEncounter(LOBBY_SETUP, {
      activeParty, formationEntry: true, formationPattern: [{ side: 1, row: 1 }, { side: 2, row: 13 }],
    });
    const cells = encounter.actors.map((actor) => cellOf(actor.pos));
    expect(cells[1]).toEqual({ gx: cells[0].gx + 1, gy: cells[0].gy + 1 });
    expect(cells.every((cell) => isFloor(encounter.room, cell))).toBe(true);
    expect(new Set(cells.map(cellKey)).size).toBe(3);
  });

  it('tucks only the obstructed follower around a single obstacle while keeping other boxes intact', () => {
    const grid = {
      bounds: { minGx: 0, maxGx: 10, minGy: 0, maxGy: 10 },
      walls: [{ gx: 4, gy: 4 }],
    };
    const leader = { gx: 5.5, gy: 5.5 };
    const trail = FormationTrail.seeded(leader, 'se', 2);
    const pattern = [{ side: -1, row: 1 }, { side: 1, row: 1 }];
    const goals = marchGoals(trail, leader, 'se', pattern, grid);
    expect(goals[1]).toEqual({ gx: 4.5, gy: 6.5 });
    expect(cellOf(goals[0])).not.toEqual({ gx: 4, gy: 4 });
    expect(isFloor(grid, cellOf(goals[0]))).toBe(true);
    expect(new Set([cellKey(cellOf(leader)), ...goals.map((g) => cellKey(cellOf(g)))]).size).toBe(3);
  });

  it('seeds a trailing path behind the leader so post-combat followers do not collapse onto the leader', () => {
    const leader = { gx: 10.5, gy: 10.5 };
    const trail = FormationTrail.seeded(leader, 'se', 3);
    const p1 = trail.position(1);
    const p2 = trail.position(2);
    const p3 = trail.position(3);
    expect(p1.gx).toBeLessThan(leader.gx);
    expect(p2.gx).toBeLessThan(p1.gx);
    expect(p3.gx).toBeLessThan(p2.gx);
    expect(p1.gy).toBe(leader.gy);
  });

  it('clamps unwalkable follower targets instead of freezing and never teleports', () => {
    const grid = {
      bounds: { minGx: 0, maxGx: 10, minGy: 0, maxGy: 10 },
      walls: [{ gx: 5, gy: 5 }],
    };
    const follower = new FormationFollower();
    let pos = { gx: 2.5, gy: 5.5 };
    const maxStep = 0.2;
    for (let i = 0; i < 20; i++) {
      const next = follower.step(pos, { gx: 5.5, gy: 5.5 }, maxStep, grid);
      expect(Math.hypot(next.gx - pos.gx, next.gy - pos.gy)).toBeLessThanOrEqual(maxStep + 1e-6);
      expect(isFloor(grid, cellOf(next))).toBe(true);
      pos = next;
    }
    expect(Math.hypot(pos.gx - 5.5, pos.gy - 5.5)).toBeLessThan(1.6);
  });

  it('enforces a maximum of 5 active troops, trims legacy presets, and uses a 4-row formation grid', () => {
    const p = createProgression();
    expect(FORMATION_DEPTH).toBe(4);
    expect(setFormation(p, ['warden', 'wizard', 'priest', 'bard', 'merchant', 'rogue']).ok).toBe(false);
    expect(setFormation(p, ['warden', 'wizard', 'priest', 'bard', 'merchant']).ok).toBe(true);
    expect(placeFormationFollower(p, 1, { side: 0, row: 5 }).ok).toBe(false);

    const legacy = normalizeProgression({
      ...p,
      activeParty: ['warden', 'wizard', 'priest', 'bard', 'merchant', 'rogue', 'ninja'],
      formationPattern: [{ side: 0, row: 1 }, { side: 0, row: 10 }, { side: 1, row: 2 }, { side: -1, row: 12 }],
      formationPresets: [{
        name: 'Big Squad',
        party: ['warden', 'wizard', 'priest', 'bard', 'merchant', 'rogue'],
        pattern: [{ side: 0, row: 1 }, { side: 0, row: 9 }],
      }],
    });
    expect(legacy.activeParty).toEqual(['warden', 'wizard', 'priest', 'bard', 'merchant']);
    expect(legacy.formationPattern.every((cell) => cell.row >= 1 && cell.row <= FORMATION_DEPTH)).toBe(true);
    expect(legacy.formationPresets[0].party).toEqual(['warden', 'wizard', 'priest', 'bard', 'merchant']);
    expect(legacy.formationPresets[0].pattern).toHaveLength(4);
    expect(legacy.formationPresets[0].pattern.every((cell) => cell.row >= 1 && cell.row <= FORMATION_DEPTH)).toBe(true);
  });

  it('locks party edits in wild fields and combat instances, and unlocks in safe hubs', () => {
    for (const loc of ['fields', 'forest', 'steppe', 'mirewood', 'frostveil', 'crypt', 'bossraid', 'guildwar']) {
      expect(isPartyEditLocked(loc)).toBe(true);
    }
    for (const loc of ['home', 'town', 'steppetown', 'frostveiltown', 'dummytest', 'battlearena']) {
      expect(isPartyEditLocked(loc)).toBe(false);
    }
  });

  it('routes followers diagonally around obstacles without cutting corners', () => {
    const grid = {
      bounds: { minGx: 0, maxGx: 10, minGy: 0, maxGy: 10 },
      walls: [{ gx: 4, gy: 4 }, { gx: 4, gy: 5 }, { gx: 4, gy: 6 }],
    };
    const follower = new FormationFollower();
    let pos = { gx: 1.5, gy: 5.5 };
    const target = { gx: 8.5, gy: 5.5 };
    let diagonalSteps = 0;
    for (let i = 0; i < 80; i++) {
      const next = follower.step(pos, target, 0.2, grid);
      expect(isFloor(grid, cellOf(next))).toBe(true);
      if (Math.abs(next.gx - pos.gx) > 1e-4 && Math.abs(next.gy - pos.gy) > 1e-4) diagonalSteps++;
      pos = next;
    }
    expect(diagonalSteps).toBeGreaterThan(5);
    expect(pos.gx).toBeCloseTo(target.gx, 4);
    expect(pos.gy).toBeCloseTo(target.gy, 4);
  });
});
