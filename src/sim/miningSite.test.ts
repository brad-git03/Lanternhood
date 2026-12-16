import { describe, expect, it } from 'vitest';
import { DEFAULT_DEV_CONFIG } from './devConfig';
import { resolveFeatureVisibility } from './featureGates';
import {
  buildMiningSiteMap,
  cartFillStateFor,
  computeMiningSiteVisuals,
  MINING_SITE_CART,
  MINING_SITE_CRYSTALS,
  MINING_SITE_ENTRANCE,
  MINING_SITE_SIZE,
} from './miningSite';
import { findPath } from './pathing';
import { claimMiningSiteCrystals, createProgression } from './progression';
import { cellKey } from './room';
import {
  activateMiningSite,
  assignWorker,
  isWorkerPaused,
  RAID_MINING_SITE_ID,
  rentWorker,
  tickWorkers,
  workerRemainingMs,
} from './workers';

describe('Mining Site map & simulation', () => {
  it('builds a 24x24 cavern map with walkable stand & drop cells and reachable paths', () => {
    const map = buildMiningSiteMap();
    expect(map.id).toBe('miningsite');
    expect(map.size).toBe(MINING_SITE_SIZE);
    expect(map.props.has(cellKey(MINING_SITE_ENTRANCE))).toBe(false);
    // Central cart cells are blocked.
    expect(map.props.has(cellKey({ gx: 12, gy: 12 }))).toBe(true);
    // Every crystal stand cell & cart drop-off cell is open and connected.
    for (const drop of MINING_SITE_CART.dropCells) {
      expect(map.props.has(cellKey(drop))).toBe(false);
    }
    for (const c of MINING_SITE_CRYSTALS) {
      expect(map.props.has(cellKey(c.cell))).toBe(true);
      expect(map.props.has(cellKey(c.stand))).toBe(false);
      const path = findPath(map.grid, c.stand, MINING_SITE_CART.dropCells[0]);
      expect(path).not.toBeNull();
      expect(path!.length).toBeGreaterThan(1);
    }
  });

  it('pauses miner contract time when no site is open, starts site timer on first deploy, and reserves remaining time on close', () => {
    const t0 = 1_000_000;
    let p = { ...createProgression(), marks: 500 };

    // 1. Rent an 8h Miner with no active Mining Site -> starts in Standby (Paused).
    const hired = rentWorker(p, 'miner', t0, [0.9, 0.5], 'standard');
    expect(hired.ok).toBe(true);
    if (!hired.ok) return;
    p = hired.state;
    const minerId = hired.worker!.id;
    expect(p.town.workers[minerId].siteId).toBeNull();
    expect(isWorkerPaused(p.town.workers[minerId])).toBe(true);
    const initialRem = workerRemainingMs(p.town.workers[minerId], t0);
    expect(initialRem).toBe(8 * 60 * 60_000);

    // 2. Advance 5 hours while no site is open -> Miner contract does NOT tick down or expire.
    const t1 = t0 + 5 * 60 * 60_000;
    const tickedIdle = tickWorkers(p, t1);
    expect(tickedIdle.changed).toBe(false);
    expect(workerRemainingMs(tickedIdle.state.town.workers[minerId], t1)).toBe(initialRem);

    // 3. Activate a 1-hour Raid Mining Site -> status is 'ready', timer hasn't started yet.
    const act = activateMiningSite(p, t1, { durationMs: 60 * 60_000, intervalMs: 180_000 });
    expect(act.ok).toBe(true);
    if (!act.ok) return;
    p = act.state;
    expect(p.town.miningSite?.status).toBe('ready');
    expect(p.town.miningSite?.endsAtMs).toBeNull();

    // 4. Deploy Miner -> starts the 1h site timer and resumes the Miner's 8h contract.
    const dep = assignWorker(p, minerId, 'miningsite', RAID_MINING_SITE_ID, t1);
    expect(dep.ok).toBe(true);
    if (!dep.ok) return;
    p = dep.state;
    expect(p.town.miningSite?.status).toBe('active');
    expect(p.town.miningSite?.startedAtMs).toBe(t1);
    expect(p.town.miningSite?.endsAtMs).toBe(t1 + 60 * 60_000);
    expect(isWorkerPaused(p.town.workers[minerId])).toBe(false);

    // 5. Advance 2 hours (past the 1h site close) -> site closes, crystals banked, 7h of Miner contract reserved!
    const t2 = t1 + 2 * 60 * 60_000;
    const tickedEnd = tickWorkers(p, t2);
    expect(tickedEnd.changed).toBe(true);
    expect(tickedEnd.siteClosed).toBe(true);
    p = tickedEnd.state;
    expect(p.town.miningSite?.status).toBe('closed');
    expect(p.town.workers[minerId].siteId).toBeNull();
    expect(isWorkerPaused(p.town.workers[minerId])).toBe(true);
    expect(workerRemainingMs(p.town.workers[minerId], t2)).toBe(7 * 60 * 60_000);

    // 6. Claim crystals early / post-close via Storage Cart claim helper.
    const pending = p.town.pendingGoods[minerId];
    expect((pending?.cyanCrystal ?? 0) + (pending?.purpleCrystal ?? 0)).toBe(20); // 60m / 3m = 20 crystals
    const claimed = claimMiningSiteCrystals(p);
    expect(claimed.ok).toBe(true);
    if (!claimed.ok) return;
    expect(claimed.state.materials.cyanCrystal + claimed.state.materials.purpleCrystal).toBe(20);
    expect(claimed.state.town.pendingGoods[minerId]).toBeUndefined();
  });

  it('derives crystal depletion stages, cart fill states, and deposit progress deterministically', () => {
    const map = buildMiningSiteMap();
    const t0 = 2_000_000;
    let p = { ...createProgression(), marks: 500 };
    const act = activateMiningSite(p, t0, { durationMs: 60 * 60_000, intervalMs: 60_000 });
    if (!act.ok) throw new Error('activate failed');
    p = act.state;
    const hired = rentWorker(p, 'miner', t0, [0.9, 0.5], 'short');
    if (!hired.ok) throw new Error('rent failed');
    p = hired.state;

    // Early in gather -> crystal is 'full', cart is 'empty'.
    const snap1 = computeMiningSiteVisuals(map, p.town.miningSite, Object.values(p.town.workers), p.town.pendingGoods, t0 + 1000);
    expect(snap1.cartFill).toBe('empty');
    expect(snap1.miners.length).toBe(1);
    expect(snap1.miners[0].phase).toBe('work');
    expect(snap1.crystalStages.get(snap1.miners[0].nodeId)).toBe('full');

    // Cart fill thresholds.
    expect(cartFillStateFor(0)).toBe('empty');
    expect(cartFillStateFor(3)).toBe('low');
    expect(cartFillStateFor(12)).toBe('mid');
    expect(cartFillStateFor(30)).toBe('full');
  });

  it('gates Mining Site behind admin-only until miningSiteOpenToAll is enabled', () => {
    const ctx = createProgression();
    const closedCfg = { ...DEFAULT_DEV_CONFIG, miningSiteOpenToAll: false };
    const openCfg = { ...DEFAULT_DEV_CONFIG, miningSiteOpenToAll: true };

    expect(resolveFeatureVisibility('miningsite', ctx, closedCfg, false)).toBe('hidden');
    expect(resolveFeatureVisibility('miningsite', ctx, closedCfg, true)).toBe('unlocked');
    expect(resolveFeatureVisibility('miningsite', ctx, openCfg, false)).toBe('unlocked');
  });
});
