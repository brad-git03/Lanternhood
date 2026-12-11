import { describe, expect, it } from 'vitest';
import { STEP_MS } from './encounter';
import {
  carried, createMining, crystalState, deployMiners, MINE_IMPACT_MS, MINE_SWING_MS, MINING_RULES, remainingMs,
  spawnCandidates, stepMining, type MiningEvent, type MiningRun,
} from './mining';
import { cellKey, CRYPT_ROOM, type Cell } from './room';

const SEED = 12345;
const newRun = (opts: Partial<Parameters<typeof createMining>[1]> = {}) =>
  createMining(CRYPT_ROOM, { seed: SEED, ...opts });

function stepUntil(run: MiningRun, pred: (r: MiningRun) => boolean, limitMs = 400_000): void {
  const start = run.timeMs;
  while (!pred(run)) {
    if (run.finished || run.timeMs - start > limitMs) throw new Error(`condition not met by t=${run.timeMs}`);
    stepMining(run, STEP_MS);
  }
}
const ofType = <T extends MiningEvent['type']>(run: MiningRun, type: T) =>
  run.events.filter((e): e is Extract<MiningEvent, { type: T }> => e.type === type);
const worker = (run: MiningRun) => run.workers[0];

describe('mining clip timing', () => {
  it('reads the miner kit: impact at frame 3, 490 ms into a 760 ms swing', () => {
    expect(MINE_IMPACT_MS).toBe(490);
    expect(MINE_SWING_MS).toBe(760);
  });
});

describe('deployment', () => {
  it('starts with one cyan and one purple node and no timer until deployed', () => {
    const run = newRun();
    expect(run.nodes.map((n) => [n.color, n.hp])).toEqual([['cyan', 12], ['purple', 12]]);
    stepMining(run, 1000);
    expect(run.timeMs).toBe(0);
    expect(remainingMs(run)).toBe(180_000);
  });

  it('deploying twice starts only one miner and one countdown', () => {
    const run = newRun();
    expect(deployMiners(run)).toBe(true);
    expect(deployMiners(run)).toBe(false);
    expect(run.workers).toHaveLength(1);
    expect(ofType(run, 'deploy')).toHaveLength(1);
  });

  it('the miner enters through the doorway onto the entrance cell', () => {
    const run = newRun();
    deployMiners(run);
    expect(worker(run).pos).toEqual(CRYPT_ROOM.mining.doorway);
    stepUntil(run, (r) => worker(r).task !== 'entering');
    expect(worker(run).task).toBe('to-node');
  });
});

describe('breaking a crystal', () => {
  it('goes 12 → 8 → 4 → 0 on three impacts, switches art, and credits one crystal on destruction', () => {
    const run = newRun();
    deployMiners(run);
    const states: string[] = [];
    stepUntil(run, (r) => ofType(r, 'node-destroyed').length === 1);
    const hits = ofType(run, 'mine-hit');
    expect(hits.map((h) => h.hpAfter)).toEqual([8, 4, 0]);
    for (const hp of [12, 8, 4]) states.push(crystalState({ hp, maxHp: 12 }));
    expect(states).toEqual(['full', 'medium', 'fragments']);
    const destroyed = ofType(run, 'node-destroyed');
    expect(destroyed).toHaveLength(1);
    expect(carried(worker(run))).toBe(1);
    expect(run.nodes.some((n) => n.id === destroyed[0].nodeId)).toBe(false);
    // One hit per swing, on the impact frame.
    expect(Math.abs(hits[1].t - hits[0].t - MINE_SWING_MS)).toBeLessThanOrEqual(STEP_MS + 1e-6);
  });

  it('mines the nearest reachable node first and faces it while swinging', () => {
    const run = newRun();
    deployMiners(run);
    stepUntil(run, (r) => worker(r).action === 'mine');
    const w = worker(run);
    const goal = w.goal!;
    expect(goal.kind).toBe('node');
    // Purple at (-2,-2) is closer to the entrance (-5,0) than cyan at (1,3).
    const node = run.nodes.find((n) => goal.kind === 'node' && n.id === goal.nodeId)!;
    expect(node.color).toBe('purple');
    const dgx = node.cell.gx + 0.5 - w.pos.gx;
    const dgy = node.cell.gy + 0.5 - w.pos.gy;
    expect(Math.abs(dgx) + Math.abs(dgy)).toBeCloseTo(1);
    const expected = dgx > 0 ? 'se' : dgx < 0 ? 'nw' : dgy > 0 ? 'sw' : 'ne';
    expect(w.facing).toBe(expected);
  });
});

describe('walking', () => {
  it('routes around the Warden and the corpse when there is a way past', () => {
    // Block the direct line from the entrance toward the purple node.
    const occupied = [{ gx: -3.5, gy: -0.5 }, { gx: -2.5, gy: -0.5 }];
    const run = newRun({ occupied });
    deployMiners(run);
    const visited = new Set<string>();
    while (!run.finished && run.timeMs < 120_000) {
      stepMining(run, STEP_MS);
      const w = worker(run);
      visited.add(cellKey({ gx: Math.floor(w.pos.gx), gy: Math.floor(w.pos.gy) }));
    }
    expect(ofType(run, 'node-destroyed').length).toBeGreaterThan(0);
    for (const o of occupied) expect(visited.has(cellKey({ gx: Math.floor(o.gx), gy: Math.floor(o.gy) }))).toBe(false);
  });
});

describe('walls', () => {
  it('never walks, stands, unloads or spawns a crystal on a wall cell', () => {
    const walls = new Set(CRYPT_ROOM.walls.map(cellKey));
    expect(walls.has(cellKey(CRYPT_ROOM.mining.entrance))).toBe(false);
    for (const n of CRYPT_ROOM.mining.startNodes) expect(walls.has(cellKey(n.cell))).toBe(false);
    for (const seed of [1, 2, 3]) {
      const run = createMining(CRYPT_ROOM, { seed });
      deployMiners(run);
      let entered = false;
      while (!run.finished) {
        stepMining(run, STEP_MS);
        const w = worker(run);
        const c = cellKey({ gx: Math.floor(w.pos.gx), gy: Math.floor(w.pos.gy) });
        // Ignore the doorway walk-in, which starts inside the arch outside the room grid.
        if (w.task !== 'entering') entered = true;
        if (entered) expect(walls.has(c)).toBe(false);
      }
      for (const e of ofType(run, 'respawn')) expect(walls.has(cellKey(e.cell))).toBe(false);
    }
  }, 20_000);
});

describe('carry, return and unload', () => {
  it('waits with no targets, resumes after a respawn, fills the bag, returns, unloads ≥5 s and keeps colours', () => {
    const run = newRun();
    deployMiners(run);
    stepUntil(run, (r) => ofType(r, 'node-destroyed').length === 2);
    stepUntil(run, (r) => worker(r).task === 'waiting');
    expect(run.nodes).toHaveLength(0);
    const waitT = run.timeMs;
    stepUntil(run, (r) => ofType(r, 'respawn').length === 1);
    expect(run.timeMs - waitT).toBeGreaterThan(0);
    stepUntil(run, (r) => worker(r).task === 'to-node');
    stepUntil(run, (r) => carried(worker(r)) === MINING_RULES.capacity);
    const carry = { ...worker(run).carry };
    // A full miner never starts another swing.
    const hitsAtFull = ofType(run, 'mine-hit').length;
    stepUntil(run, (r) => worker(r).task === 'returning');
    expect(ofType(run, 'mine-hit')).toHaveLength(hitsAtFull);
    stepUntil(run, (r) => ofType(r, 'unload-start').length === 1);
    const start = ofType(run, 'unload-start')[0];
    expect(worker(run).pos).toEqual({ gx: CRYPT_ROOM.mining.entrance.gx + 0.5, gy: CRYPT_ROOM.mining.entrance.gy + 0.5 });
    stepUntil(run, (r) => ofType(r, 'unload-complete').length === 1);
    const done = ofType(run, 'unload-complete')[0];
    expect(done.t - start.t).toBeGreaterThanOrEqual(5000);
    expect(done.delivered).toEqual(carry);
    expect(run.delivered).toEqual(carry);
    expect(carried(worker(run))).toBe(0);
  });
});

describe('respawns', () => {
  it('a destroyed node respawns once, 60 s later, with its colour, on an eligible cell', () => {
    const run = newRun();
    deployMiners(run);
    stepUntil(run, (r) => ofType(r, 'respawn').length === 1);
    const destroyed = ofType(run, 'node-destroyed')[0];
    const respawn = ofType(run, 'respawn')[0];
    expect(respawn.t - destroyed.t).toBeGreaterThanOrEqual(60_000);
    expect(respawn.t - destroyed.t).toBeLessThan(60_000 + 2 * STEP_MS);
    expect(respawn.color).toBe(destroyed.color);
    const banned = [CRYPT_ROOM.mining.entrance, ...CRYPT_ROOM.mining.blocked].map(cellKey);
    expect(banned).not.toContain(cellKey(respawn.cell));
  });

  it('the same seed gives the same placement sequence', () => {
    const cells = (seed: number) => {
      const run = createMining(CRYPT_ROOM, { seed });
      deployMiners(run);
      stepUntil(run, (r) => r.finished, 400_000);
      return ofType(run, 'respawn').map((e) => cellKey(e.cell));
    };
    const a = cells(SEED);
    expect(a.length).toBeGreaterThanOrEqual(2);
    expect(cells(SEED)).toEqual(a);
    expect(cells(SEED + 1)).not.toEqual(a);
  }, 20_000);

  it('excludes the entrance, props, occupied cells, nodes and the miner', () => {
    const run = newRun({ occupied: [{ gx: 0.4, gy: 0.6 }] });
    deployMiners(run);
    stepUntil(run, (r) => worker(r).action === 'mine');
    const keys = spawnCandidates(run).map(cellKey);
    for (const c of [CRYPT_ROOM.mining.entrance, ...CRYPT_ROOM.mining.blocked, { gx: 0, gy: 0 },
      ...run.nodes.map((n) => n.cell)] as Cell[]) {
      expect(keys).not.toContain(cellKey(c));
    }
    expect(keys).not.toContain(cellKey({ gx: Math.floor(worker(run).pos.gx), gy: Math.floor(worker(run).pos.gy) }));
  });

  it('keeps a respawn pending while no cell is eligible', () => {
    const run = newRun();
    // Fill the floor with "occupied" cells so nothing can spawn.
    const b = CRYPT_ROOM.bounds;
    for (let gx = b.minGx; gx <= b.maxGx; gx++) for (let gy = b.minGy; gy <= b.maxGy; gy++) run.occupied.push({ gx, gy });
    deployMiners(run);
    run.respawns.push({ color: 'cyan', dueMs: 0, sourceId: 'test' });
    stepMining(run, STEP_MS);
    expect(run.respawns).toHaveLength(1);
    expect(ofType(run, 'respawn')).toHaveLength(0);
    run.occupied = [];
    stepMining(run, STEP_MS);
    expect(run.respawns).toHaveLength(0);
    expect(ofType(run, 'respawn')).toHaveLength(1);
  });
});

describe('timer expiry', () => {
  it('ends after 3 minutes of active time; nothing happens after expiry', () => {
    const run = newRun();
    deployMiners(run);
    stepUntil(run, (r) => r.finished, 200_000);
    expect(run.timeMs).toBe(180_000);
    const n = run.events.length;
    const snapshot = JSON.stringify(run);
    for (let i = 0; i < 600; i++) stepMining(run, STEP_MS);
    expect(run.events).toHaveLength(n);
    expect(JSON.stringify(run)).toBe(snapshot);
    expect(ofType(run, 'expired')).toHaveLength(1);
  });

  it('with nothing collected the reward is zero for both colours', () => {
    const run = newRun({ durationMs: 1000 });
    deployMiners(run);
    stepUntil(run, (r) => r.finished);
    expect(run.reward).toEqual({ cyan: 0, purple: 0 });
  });

  it('a partially damaged node yields zero when time runs out mid-swing', () => {
    const run = newRun();
    deployMiners(run);
    stepUntil(run, (r) => ofType(r, 'mine-hit').length === 1);
    run.durationMs = run.timeMs + 300; // expire during the next swing, before its impact
    stepUntil(run, (r) => r.finished);
    expect(ofType(run, 'mine-hit')).toHaveLength(1);
    expect(run.reward).toEqual({ cyan: 0, purple: 0 });
  });

  it('a crystal still in the pickup flight counts: credited on destruction', () => {
    const run = newRun();
    deployMiners(run);
    stepUntil(run, (r) => ofType(r, 'node-destroyed').length === 1);
    run.durationMs = run.timeMs + STEP_MS; // the very next tick expires
    stepUntil(run, (r) => r.finished);
    expect(run.reward).toEqual({ cyan: 0, purple: 1 });
  });

  it('a load being unloaded counts once, together with earlier deliveries', () => {
    const run = newRun();
    deployMiners(run);
    stepUntil(run, (r) => ofType(r, 'unload-start').length === 1);
    const carry = { ...worker(run).carry };
    stepMining(run, 2000);
    run.durationMs = run.timeMs + STEP_MS; // expires mid-unload
    stepUntil(run, (r) => r.finished);
    expect(ofType(run, 'unload-complete')).toHaveLength(0);
    expect(run.delivered).toEqual({ cyan: 0, purple: 0 });
    expect(run.reward).toEqual(carry);
  });

  it('expiry takes priority over an unload due on the same tick', () => {
    const run = newRun();
    deployMiners(run);
    stepUntil(run, (r) => ofType(r, 'unload-start').length === 1);
    const carry = { ...worker(run).carry };
    const remaining = MINING_RULES.unloadMs - worker(run).unloadMs;
    run.durationMs = run.timeMs + remaining; // the unload would complete on this exact tick
    stepMining(run, remaining);
    expect(run.finished).toBe(true);
    expect(ofType(run, 'unload-complete')).toHaveLength(0);
    expect(run.reward).toEqual(carry);
  });

  it('a full default run delivers at least one load and counts each crystal once', () => {
    const run = newRun();
    deployMiners(run);
    stepUntil(run, (r) => r.finished, 200_000);
    const destroyed = ofType(run, 'node-destroyed');
    const byColour = { cyan: 0, purple: 0 };
    for (const d of destroyed) byColour[d.color]++;
    expect(run.reward).toEqual(byColour);
    expect(ofType(run, 'unload-complete').length).toBeGreaterThanOrEqual(1);
  });
});
