import { describe, expect, it } from 'vitest';
import {
  claimAllTownGoods, createProgression, ensureStarterCrew, normalizeProgression, stageTownGoods, type Progression,
} from './progression';
import { buyShopOffer } from './shopCatalog';
import { createTownWork, syncTownRoster } from './townWork';
import { HERB_FIELD } from './town';
import {
  activateMiningSite, activeWorkers, assignWorker, CARRY_LIMIT, fireWorker, isMapUnlocked, liveAssignments,
  RAID_MINING_SITE_ID, RENTAL_OFFERS, rentWorker, rollTrait, SITE_BY_ID, siteItem, STARTER_CONTRACT_MS,
  tickWorkers, TIERED_RENTAL_OFFERS, TRAIT_CHANCE, workerCapacity,
} from './workers';

const T0 = 1_000_000;
const unlocked = (chapter = 5): Progression => {
  const base: Progression = {
    ...createProgression(),
    marks: 500,
    journalChapter: chapter,
    adventurerRank: chapter,
    cryptHighestCleared: chapter >= 2 ? 1 : 0,
  };
  return ensureStarterCrew(base, T0).state;
};
const ok = <S>(r: { ok: true; state: S } | { ok: false; reason: string }): S => {
  if (!r.ok) throw new Error(r.reason);
  return r.state;
};

describe('rented workers', () => {
  it('defers the free 24h starter crew until Workers unlocks at Chapter III and auto-assigns them', () => {
    const ch1 = createProgression();
    expect(activeWorkers(ch1.town.workers)).toEqual([]);
    expect(ensureStarterCrew(ch1, T0).changed).toBe(false);

    const ch3 = { ...ch1, journalChapter: 3, adventurerRank: 3 };
    const granted = ensureStarterCrew(ch3, T0);
    expect(granted.changed).toBe(true);
    const crew = activeWorkers(granted.state.town.workers);
    expect(crew.map((w) => w.id).sort()).toEqual(['farmer-1', 'farmer-2', 'fisherman-1']);
    for (const w of crew) {
      expect(w.expiresAtMs - w.hiredAtMs).toBe(STARTER_CONTRACT_MS);
      expect(w.siteId).not.toBeNull();
    }
    // Idempotent once granted.
    expect(ensureStarterCrew(granted.state, T0 + 5000).changed).toBe(false);
  });

  it('scales worker capacity with unlocked towns (4 -> 6 -> 8)', () => {
    expect(workerCapacity({ journalChapter: 2, cryptHighestCleared: 1 })).toBe(4);
    expect(workerCapacity({ journalChapter: 3, cryptHighestCleared: 1 })).toBe(6);
    expect(workerCapacity({ journalChapter: 5, cryptHighestCleared: 1 })).toBe(8);
  });

  it('renting debits Grave Marks, supports tiered shifts, auto-assigns, respects capacity, and rolls traits', () => {
    let p = ok(activateMiningSite(unlocked(2), T0));
    const r = rentWorker(p, 'miner', T0, [0.99, 0], 'standard');
    p = ok(r);
    expect(p.marks).toBe(500 - TIERED_RENTAL_OFFERS.miner.standard.price);
    const miner = Object.values(p.town.workers).find((w) => w.kind === 'miner')!;
    expect(miner.traitId).toBeNull();
    expect(miner.expiresAtMs - miner.hiredAtMs).toBe(TIERED_RENTAL_OFFERS.miner.standard.durationMs);
    expect(miner.siteId).toBe(RAID_MINING_SITE_ID);
    expect(rollTrait('miner', TRAIT_CHANCE - 0.01, 0)).not.toBeNull();
    expect(rollTrait('miner', TRAIT_CHANCE, 0)).toBeNull();
    // Chapter II capacity is 4 (3 starter + 1 miner = full).
    expect(rentWorker(p, 'farmer', T0, [0.5, 0.5])).toEqual({ ok: false, reason: 'worker-limit-reached' });
    expect(rentWorker({ ...unlocked(3), marks: 0 }, 'farmer', T0, [0.5, 0.5])).toEqual({ ok: false, reason: 'insufficient-marks' });
  });

  it('the shop rents tiered non-renewable worker contracts through the Workers category', () => {
    const p = ok(buyShopOffer(unlocked(5), 'rent-fisherman-fullday', 1, undefined, { nowMs: T0, rolls: [0, 0] }));
    const hired = Object.values(p.town.workers).find((w) => w.kind === 'fisherman' && w.id !== 'fisherman-1')!;
    expect(hired.traitId).not.toBeNull();
    expect(hired.expiresAtMs - hired.hiredAtMs).toBe(TIERED_RENTAL_OFFERS.fisherman.fullday.durationMs);
    expect(hired.siteId).toBe('frost-pond');
    expect(p.marks).toBe(500 - TIERED_RENTAL_OFFERS.fisherman.fullday.price);
  });

  it('gates worker maps by featureGates and validates map, unlock, and site kind', () => {
    const ch2 = unlocked(2);
    expect(isMapUnlocked(ch2, 'town')).toBe(true);
    expect(isMapUnlocked(ch2, 'miningsite')).toBe(false);
    expect(isMapUnlocked(ch2, 'steppetown')).toBe(false);
    expect(isMapUnlocked(ch2, 'frostveiltown')).toBe(false);
    expect(assignWorker(ch2, 'farmer-1', 'steppetown', 'steppe-sunroot', T0)).toEqual({ ok: false, reason: 'map-locked' });

    const p = ok(rentWorker(unlocked(5), 'miner', T0, [0.99, 0]));
    const miner = Object.values(p.town.workers).find((w) => w.kind === 'miner')!;
    expect(assignWorker(p, miner.id, 'town', null, T0)).toEqual({ ok: false, reason: 'unknown-map' });
    expect(assignWorker(p, miner.id, 'miningsite', RAID_MINING_SITE_ID, T0)).toEqual({ ok: false, reason: 'map-locked' });
    expect(assignWorker(p, 'farmer-1', 'frostveiltown', 'frost-pond', T0)).toEqual({ ok: false, reason: 'incompatible-lot' });
    expect(ok(assignWorker(p, 'farmer-1', 'frostveiltown', 'frost-grove', T0)).town.workers['farmer-1'].siteId).toBe('frost-grove');
  });

  it('unifies Lanternhold onto real-time/offline gathering with site specialties', () => {
    const p = unlocked(6);
    const interval = SITE_BY_ID['herb-field'].intervalMs;
    // Storage towns count full loads of CARRY_LIMIT (3) while under contract.
    expect(tickWorkers(p, T0 + interval * (CARRY_LIMIT - 1)).state.town.pendingGoods['farmer-1']).toBeUndefined();
    const afterLoad = tickWorkers(p, T0 + interval * CARRY_LIMIT);
    expect(afterLoad.changed).toBe(true);
    expect(afterLoad.state.town.pendingGoods['farmer-1']).toEqual({ redHerb: 2, blueHerb: 1 });

    // Verify site specialization patterns differ across regions.
    const sunroot = [0, 1, 2, 3].map((n) => siteItem(SITE_BY_ID['steppe-sunroot'], n));
    expect(sunroot.filter((x) => x === 'redHerb')).toHaveLength(3);
    const frostGrove = [0, 1, 2, 3].map((n) => siteItem(SITE_BY_ID['frost-grove'], n));
    expect(frostGrove.filter((x) => x === 'oakLog')).toHaveLength(3);
  });

  it('gathers on elapsed time, deterministically, and stops at the contract end', () => {
    let p = ok(activateMiningSite(unlocked(6), T0, { durationMs: 4 * 60 * 60_000 }));
    p = ok(rentWorker(p, 'miner', T0, [0.99, 0]));
    const id = Object.values(p.town.workers).find((w) => w.kind === 'miner')!.id;
    const interval = SITE_BY_ID[RAID_MINING_SITE_ID].intervalMs;
    expect(tickWorkers(p, T0 + interval - 1).state.town.pendingGoods[id]).toBeUndefined();
    const a = tickWorkers(p, T0 + interval * 3);
    expect(a.state.town.pendingGoods[id]).toEqual({ cyanCrystal: 2, purpleCrystal: 1 });
    // Far past the contract: capped at the contract length, then the worker leaves.
    const end = tickWorkers(a.state, T0 + RENTAL_OFFERS.miner.durationMs * 5);
    const total = Object.values(end.state.town.pendingGoods[id]!).reduce((s, q) => s + (q ?? 0), 0);
    expect(total).toBe(Math.floor(RENTAL_OFFERS.miner.durationMs / interval));
    expect(end.expired.map((w) => w.id)).toContain(id);
    expect(end.state.town.workers[id].departed).toBe(true);
  });

  it('expired workers vanish but keep their materials claimable; claiming routes crystals and clears them', () => {
    let p = ok(activateMiningSite(unlocked(6), T0, { durationMs: 4 * 60 * 60_000 }));
    p = ok(rentWorker(p, 'miner', T0, [0.99, 0]));
    const id = Object.values(p.town.workers).find((w) => w.kind === 'miner')!.id;
    p = tickWorkers(p, T0 + RENTAL_OFFERS.miner.durationMs + 1).state;
    expect(activeWorkers(p.town.workers).some((w) => w.id === id)).toBe(false);
    const before = p.materials;
    const claimed = ok(claimAllTownGoods(p));
    expect(claimed.materials.cyanCrystal + claimed.materials.purpleCrystal)
      .toBeGreaterThan(before.cyanCrystal + before.purpleCrystal);
    expect(claimed.town.workers[id]).toBeUndefined();
  });

  it('firing removes the worker and their unclaimed materials', () => {
    let p = ok(stageTownGoods(unlocked(3), { 'farmer-1': { redHerb: 3 } }, {}, T0));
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
    expect(p.town.workers['farmer-2'].siteId).toBeNull();
    expect(p.town.workers['fisherman-1'].siteId).toBe('river-bank');
    expect(p.town.goods.redHerb).toBe(4);
    expect(p.town.starterCrewGranted).toBe(true);
    expect(normalizeProgression(p).town.workers).toEqual(p.town.workers);
  });

  it('the live Lanternhold sim adds hires and drops departures', () => {
    const start = unlocked(3);
    let p = ok(rentWorker(start, 'farmer', T0, [0.99, 0]));
    const hire = Object.values(p.town.workers).find((w) => w.id.startsWith('farmer-') && w.id !== 'farmer-1' && w.id !== 'farmer-2')!.id;
    p = ok(assignWorker(p, hire, 'town', HERB_FIELD.id, T0));
    const work = createTownWork(liveAssignments(start.town.workers), undefined, { roster: Object.keys(liveAssignments(start.town.workers)) });
    syncTownRoster(work, liveAssignments(p.town.workers));
    expect(work.farmers.find((f) => f.id === hire)?.lotId).toBe(HERB_FIELD.id);
    p = ok(fireWorker(p, 'farmer-2'));
    syncTownRoster(work, liveAssignments(p.town.workers));
    expect(work.farmers.map((f) => f.id)).not.toContain('farmer-2');
  });
});
