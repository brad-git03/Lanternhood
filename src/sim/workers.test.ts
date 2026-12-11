import { describe, expect, it } from 'vitest';
import { claimAllTownGoods, createProgression, normalizeProgression, stageTownGoods, type Progression } from './progression';
import { buyShopOffer } from './shopCatalog';
import { createTownWork, syncTownRoster } from './townWork';
import { HERB_FIELD } from './town';
import {
  activeWorkers, assignWorker, fireWorker, liveAssignments, RENTAL_OFFERS, rentWorker, rollTrait, SITE_BY_ID,
  STARTER_CONTRACT_MS, tickWorkers, TRAIT_CHANCE, WORKER_CAPACITY,
} from './workers';

const T0 = 1_000_000;
const rich = (): Progression => ({ ...createProgression(), marks: 500, cryptHighestCleared: 1 });
const ok = <S>(r: { ok: true; state: S } | { ok: false; reason: string }): S => {
  if (!r.ok) throw new Error(r.reason);
  return r.state;
};

describe('rented workers', () => {
  it('new saves start with a free starter crew under contract', () => {
    const p = createProgression();
    const crew = activeWorkers(p.town.workers);
    expect(crew.map((w) => w.id).sort()).toEqual(['farmer-1', 'farmer-2', 'fisherman-1']);
    for (const w of crew) expect(w.expiresAtMs - w.hiredAtMs).toBe(STARTER_CONTRACT_MS);
  });

  it('renting debits Grave Marks, respects capacity, and rolls traits by chance', () => {
    let p = rich();
    const r = rentWorker(p, 'miner', T0, [0.99, 0]);
    p = ok(r);
    expect(p.marks).toBe(500 - RENTAL_OFFERS.miner.price);
    const miner = Object.values(p.town.workers).find((w) => w.kind === 'miner')!;
    expect(miner.traitId).toBeNull();
    expect(miner.expiresAtMs - miner.hiredAtMs).toBe(RENTAL_OFFERS.miner.durationMs);
    expect(rollTrait('miner', TRAIT_CHANCE - 0.01, 0)).not.toBeNull();
    expect(rollTrait('miner', TRAIT_CHANCE, 0)).toBeNull();
    while (activeWorkers(p.town.workers).length < WORKER_CAPACITY) p = ok(rentWorker(p, 'farmer', T0, [0.5, 0.5]));
    expect(rentWorker(p, 'farmer', T0, [0.5, 0.5])).toEqual({ ok: false, reason: 'worker-limit-reached' });
    expect(rentWorker({ ...rich(), marks: 0 }, 'farmer', T0, [0.5, 0.5])).toEqual({ ok: false, reason: 'insufficient-marks' });
  });

  it('the shop rents workers through the Workers category', () => {
    const p = ok(buyShopOffer(rich(), 'rent-fisherman', 1, undefined, { nowMs: T0, rolls: [0, 0] }));
    const hired = Object.values(p.town.workers).find((w) => w.kind === 'fisherman' && w.id !== 'fisherman-1')!;
    expect(hired.traitId).not.toBeNull();
    expect(p.marks).toBe(500 - RENTAL_OFFERS.fisherman.price);
  });

  it('assignments validate the map, unlock and site kind', () => {
    const p = ok(rentWorker(rich(), 'miner', T0, [0.99, 0]));
    const miner = Object.values(p.town.workers).find((w) => w.kind === 'miner')!;
    expect(assignWorker(p, miner.id, 'town', null, T0)).toEqual({ ok: false, reason: 'unknown-map' });
    expect(assignWorker({ ...p, cryptHighestCleared: 0 }, miner.id, 'crypt', 'crypt-vein', T0)).toEqual({ ok: false, reason: 'map-locked' });
    expect(assignWorker(p, 'farmer-1', 'frostveiltown', 'frost-pond', T0)).toEqual({ ok: false, reason: 'incompatible-lot' });
    expect(ok(assignWorker(p, 'farmer-1', 'frostveiltown', 'frost-grove', T0)).town.workers['farmer-1'].siteId).toBe('frost-grove');
  });

  it('time-based sites gather on elapsed time, deterministically, and stop at the contract end', () => {
    let p = ok(rentWorker(rich(), 'miner', T0, [0.99, 0]));
    const id = Object.values(p.town.workers).find((w) => w.kind === 'miner')!.id;
    p = ok(assignWorker(p, id, 'crypt', 'crypt-vein', T0));
    const interval = SITE_BY_ID['crypt-vein'].intervalMs;
    expect(tickWorkers(p, T0 + interval - 1).changed).toBe(false);
    const a = tickWorkers(p, T0 + interval * 3);
    expect(a.state.town.pendingGoods[id]).toEqual({ cyanCrystal: 2, purpleCrystal: 1 });
    expect(tickWorkers(p, T0 + interval * 3)).toEqual(a);
    // Far past the contract: capped at the contract length, then the worker leaves.
    const end = tickWorkers(a.state, T0 + RENTAL_OFFERS.miner.durationMs * 5);
    const total = Object.values(end.state.town.pendingGoods[id]!).reduce((s, q) => s + (q ?? 0), 0);
    expect(total).toBe(Math.floor(RENTAL_OFFERS.miner.durationMs / interval));
    expect(end.expired.map((w) => w.id)).toEqual([id]);
    expect(end.state.town.workers[id].departed).toBe(true);
  });

  it('expired workers vanish but keep their materials claimable; claiming routes crystals and clears them', () => {
    let p = ok(rentWorker(rich(), 'miner', T0, [0.99, 0]));
    const id = Object.values(p.town.workers).find((w) => w.kind === 'miner')!.id;
    p = ok(assignWorker(p, id, 'crypt', 'crypt-vein', T0));
    p = tickWorkers(p, T0 + RENTAL_OFFERS.miner.durationMs + 1).state;
    expect(activeWorkers(p.town.workers).some((w) => w.id === id)).toBe(false);
    const before = p.materials;
    const claimed = ok(claimAllTownGoods(p));
    expect(claimed.materials.cyanCrystal + claimed.materials.purpleCrystal)
      .toBeGreaterThan(before.cyanCrystal + before.purpleCrystal);
    expect(claimed.town.workers[id]).toBeUndefined();
  });

  it('firing removes the worker and their unclaimed materials', () => {
    let p = ok(stageTownGoods(createProgression(), { 'farmer-1': { redHerb: 3 } }, {}, T0));
    expect(p.town.pendingGoods['farmer-1']).toEqual({ redHerb: 3 });
    p = ok(fireWorker(p, 'farmer-1'));
    expect(p.town.workers['farmer-1']).toBeUndefined();
    expect(p.town.pendingGoods['farmer-1']).toBeUndefined();
    expect(p.town.pendingStartedAtMs).toBeNull();
  });

  it('migrates older saves: the permanent crew becomes starter contracts on their lots', () => {
    const old = { ...createProgression(), town: { assignments: { 'farmer-1': 'oak-grove', 'farmer-2': null, 'fisherman-1': 'river-bank' }, goods: { redHerb: 4 } } };
    const p = normalizeProgression(old);
    expect(p.town.workers['farmer-1'].siteId).toBe('oak-grove');
    expect(p.town.workers['fisherman-1'].siteId).toBe('river-bank');
    expect(p.town.goods.redHerb).toBe(4);
    expect(normalizeProgression(p).town.workers).toEqual(p.town.workers);
  });

  it('the live Lanternhold sim adds hires and drops departures', () => {
    let p = ok(rentWorker(rich(), 'farmer', T0, [0.99, 0]));
    const hire = Object.values(p.town.workers).find((w) => w.id.startsWith('farmer-') && w.id !== 'farmer-1' && w.id !== 'farmer-2')!.id;
    p = ok(assignWorker(p, hire, 'town', HERB_FIELD.id, T0));
    const work = createTownWork(liveAssignments(createProgression().town.workers), undefined, { roster: Object.keys(liveAssignments(createProgression().town.workers)) });
    syncTownRoster(work, liveAssignments(p.town.workers));
    expect(work.farmers.find((f) => f.id === hire)?.lotId).toBe(HERB_FIELD.id);
    p = ok(fireWorker(p, 'farmer-2'));
    syncTownRoster(work, liveAssignments(p.town.workers));
    expect(work.farmers.map((f) => f.id)).not.toContain('farmer-2');
  });
});
