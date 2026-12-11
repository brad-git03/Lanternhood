import { describe, expect, it } from 'vitest';
import { findPath } from './pathing';
import { cellKey, cellOf, type Cell } from './room';
import { nextRandom } from './rng';
import { addTownGoods, createProgression, normalizeProgression } from './progression';
import { BRIDGE_LANE_GX, HERB_FIELD, OAK_GROVE, RIVER_BANK, RIVER_GY, TOWN, TOWN_GATE, TOWN_PLAZA, TOWN_SIZE, townWalkerGround } from './town';
import { assignFarmer, createTownWork, FARMER_HOME, stepTownWork, WORK_RULES, type TownWork, type WorkEvent } from './townWork';

const grid = { bounds: { minGx: 0, maxGx: TOWN_SIZE - 1, minGy: 0, maxGy: TOWN_SIZE - 1 }, walls: [] };
const reach = (a: Cell, b: Cell) => findPath(grid, a, b, (c) => TOWN.blocked.has(cellKey(c)));
const run = (w: TownWork, ms: number) => { for (let t = 0; t < ms; t += 1000 / 60) stepTownWork(w, 1000 / 60); };
const ofType = <T extends WorkEvent['type']>(w: TownWork, type: T) =>
  w.events.filter((e): e is Extract<WorkEvent, { type: T }> => e.type === type);

describe('Lanternhold layout', () => {
  it('is fully open: one authored map, no districts', () => {
    expect(TOWN.size).toBe(44);
    expect(TOWN.features.length).toBeGreaterThan(60);
    expect(TOWN.features.filter((f) => f.kind === 'tool-shop')).toHaveLength(1);
    expect(TOWN.features.filter((f) => f.kind === 'blacksmith-forgery')).toHaveLength(1);
    expect(TOWN.features.filter((f) => f.kind === 'alchemy-house')).toHaveLength(1);
  });

  it('keeps every building, fence and prop on its own cells', () => {
    const seen = new Map<string, string>();
    for (const f of TOWN.features) {
      if (f.kind === 'river' || f.kind === 'river-bridge' || f.kind === 'pond') continue;
      for (let x = f.at.gx; x < f.at.gx + f.w; x++) for (let y = f.at.gy; y < f.at.gy + f.h; y++) {
        const k = cellKey({ gx: x, gy: y });
        expect(seen.has(k), `${f.kind} overlaps ${seen.get(k)} at ${k}`).toBe(false);
        seen.set(k, f.kind);
        expect(x >= 0 && y >= 0 && x < TOWN_SIZE && y < TOWN_SIZE).toBe(true);
      }
    }
  });

  it('fences are single-cell pieces running along one axis', () => {
    const fences = TOWN.features.filter((f) => f.kind.endsWith('fence'));
    expect(fences.length).toBeGreaterThan(40);
    for (const f of fences) expect([f.w, f.h, f.facing !== undefined]).toEqual([1, 1, true]);
  });

  it('the river blocks its water rows; only the bridge crosses it', () => {
    for (let gy = RIVER_GY + 1; gy <= RIVER_GY + 3; gy++) {
      for (let gx = 0; gx < TOWN_SIZE; gx++) {
        expect(TOWN.blocked.has(cellKey({ gx, gy }))).toBe(gx !== BRIDGE_LANE_GX);
      }
    }
    for (const lot of [HERB_FIELD, OAK_GROVE]) {
      const path = reach(TOWN_PLAZA, lot.gate)!;
      const crossing = path.filter(({ gy }) => gy >= RIVER_GY + 1 && gy < RIVER_GY + 4);
      expect(crossing).toHaveLength(3);
      expect(crossing.every(({ gx }) => gx === BRIDGE_LANE_GX + 0.5)).toBe(true);
    }
    const entrance = { gx: BRIDGE_LANE_GX + 0.5, gy: RIVER_GY };
    expect(townWalkerGround(entrance)).toEqual(entrance);
    expect(townWalkerGround({ ...entrance, gy: entrance.gy + 2 }).gx).toBeCloseTo(BRIDGE_LANE_GX + 0.78);
  });

  it('the gate, plaza, storage yard and both lot gates connect by road', () => {
    for (const goal of [HERB_FIELD.gate, OAK_GROVE.gate, FARMER_HOME, { gx: FARMER_HOME.gx + 1, gy: FARMER_HOME.gy }]) {
      expect(reach(TOWN_GATE, goal)).not.toBeNull();
    }
  });
});

describe('farmers at work', () => {
  it('an unassigned farmer stays home; assigned, it plants the herb field and harvests herbs', () => {
    const w = createTownWork();
    run(w, 5000);
    expect(ofType(w, 'plant')).toHaveLength(0);
    assignFarmer(w, 'farmer-1', HERB_FIELD.id);
    run(w, 2 * WORK_RULES.growStageMs + 60_000);
    expect(ofType(w, 'plant').length).toBeGreaterThan(3);
    const goods = ofType(w, 'goods');
    expect(goods.length).toBeGreaterThan(0);
    expect(goods.every((g) => g.item === 'redHerb' || g.item === 'blueHerb')).toBe(true);
    // Each harvest follows a full grow cycle.
    const firstPlant = ofType(w, 'plant')[0];
    const firstGoods = goods.find((g) => g.spot === firstPlant.spot)!;
    expect(firstGoods.t - firstPlant.t).toBeGreaterThanOrEqual(2 * WORK_RULES.growStageMs);
  });

  it('a farmer in the oak grove chops 3 + 3 swings for logs, and the oak regrows', () => {
    const w = createTownWork({ 'farmer-1': OAK_GROVE.id });
    run(w, 40_000);
    const chops = ofType(w, 'chop');
    const firstTree = chops[0].spot;
    const onTree = chops.filter((c) => c.spot === firstTree).slice(0, 6).map((c) => c.stateAfter);
    expect(onTree).toEqual(['full', 'full', 'half-cut', 'half-cut', 'half-cut', 'logs']);
    expect(ofType(w, 'pickup').some((g) => g.item === 'woodLog' || g.item === 'oakLog')).toBe(true);
    // Watch the felled oak: it regrows to full after the regrow time.
    let regrew = false;
    for (let t = 0; t < WORK_RULES.regrowMs + 30_000 && !regrew; t += 1000 / 60) {
      const before = w.trees[OAK_GROVE.id][firstTree].state;
      stepTownWork(w, 1000 / 60);
      if (before === 'regrowing' && w.trees[OAK_GROVE.id][firstTree].state === 'full') regrew = true;
    }
    expect(regrew).toBe(true);
    run(w, 45_000);
    expect(ofType(w, 'goods').some((g) => g.item === 'woodLog' || g.item === 'oakLog')).toBe(true);
  });

  it('two farmers on one lot work different spots', () => {
    const w = createTownWork({ 'farmer-1': HERB_FIELD.id, 'farmer-2': HERB_FIELD.id });
    let clash = false;
    for (let t = 0; t < 30_000; t += 1000 / 60) {
      stepTownWork(w, 1000 / 60);
      const [a, b] = w.farmers;
      if (a.target !== null && a.target === b.target) clash = true;
    }
    expect(clash).toBe(false);
  });

  it('is deterministic', () => {
    const go = () => { const w = createTownWork({ 'farmer-1': HERB_FIELD.id, 'farmer-2': OAK_GROVE.id }); run(w, 45_000); return w.events; };
    expect(go()).toEqual(go());
  });

  it('fisherman walks to the river bank, casts, catches, and reels in salmon', () => {
    const w = createTownWork({ 'fisherman-1': RIVER_BANK.id });
    run(w, 25_000);
    expect(ofType(w, 'pickup').length).toBeGreaterThan(0);
    expect(ofType(w, 'goods')).toHaveLength(0);
    run(w, 50_000);
    const fishGoods = ofType(w, 'goods').filter((g) => g.lotId === RIVER_BANK.id);
    expect(fishGoods.length).toBeGreaterThan(0);
    expect(fishGoods.every((g) => g.item === 'salmon' || g.item === 'goldSalmon')).toBe(true);
  });

  it('banks a full load at storage before rolling a rest, restores the rest, and resumes on expiry', () => {
    const seed = Array.from({ length: 100 }, (_, i) => i).find((id) => nextRandom(id).value < WORK_RULES.restChance)!;
    const assignments = { 'farmer-1': OAK_GROVE.id };
    const w = createTownWork(assignments, TOWN, { seed, nowMs: 1_000_000 });
    for (let tick = 0; tick < 6000 && !w.farmers[0].rest; tick++) {
      stepTownWork(w, 1000 / 60, TOWN, 1_000_000 + Math.floor(tick * 1000 / 60));
    }
    const farmer = w.farmers[0];
    const rest = farmer.rest!;
    expect(rest).not.toBeNull();
    expect(cellOf(farmer.pos)).toEqual(FARMER_HOME);
    expect(farmer.carried).toHaveLength(0);
    expect(ofType(w, 'goods')).toHaveLength(WORK_RULES.carryLimit);
    expect(ofType(w, 'goods').at(-1)?.t).toBe(ofType(w, 'rest')[0].t);
    expect(rest.endsAtMs - rest.startedAtMs).toBeGreaterThanOrEqual(WORK_RULES.restMinMs);
    expect(rest.endsAtMs - rest.startedAtMs).toBeLessThanOrEqual(WORK_RULES.restMaxMs);
    const saved = addTownGoods(createProgression(), { woodLog: 1 }, { [farmer.id]: rest });
    if (!saved.ok) throw new Error(saved.reason);
    const reloaded = normalizeProgression(saved.state);
    expect(reloaded.town.goods.woodLog).toBe(1);
    const resumed = createTownWork(assignments, TOWN, { rests: reloaded.town.rests, nowMs: rest.endsAtMs - 1 });
    const worker = resumed.farmers[0];
    stepTownWork(resumed, 1000 / 60, TOWN, rest.endsAtMs - 1);
    expect(worker.rest).toEqual(rest);
    expect(worker.action).toBe('idle');
    expect(resumed.events).toHaveLength(0);
    stepTownWork(resumed, 1000 / 60, TOWN, rest.endsAtMs);
    expect(worker.rest).toBeNull();
    expect(worker.action).toBe('walk');
    expect(worker.lotId).toBe(OAK_GROVE.id);
  });
});
