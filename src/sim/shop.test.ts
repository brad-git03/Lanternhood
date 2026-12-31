import { beforeEach, describe, expect, it } from 'vitest';
import { resetDevConfig, updateDevConfig } from './devConfig';
import { completeGuestOnboarding, createProgression, normalizeProgression, setAdventurerRank } from './progression';
import {
  activePartyLimit, addTroopToParty, BASE_TROOP_LIMIT, buyShopTroop, currentTroopCount, currentTroopRoster,
  isShopHeroUnlocked, offerStock, ownedTroopCounts, removeTroopFromParty, reserveTroopRoster, SHOP_TROOPS, troopLimit,
  unlockAllCharacters,
} from './shop';

describe('troop shop', () => {
  beforeEach(() => {
    resetDevConfig();
  });

  it('starts with default sandbox party count and full limited stock', () => {
    const p = createProgression();
    expect(currentTroopCount(p)).toBe(14);
    expect(troopLimit(p)).toBe(BASE_TROOP_LIMIT);
    expect(offerStock(p, 'archer')).toBe(1);
    expect(offerStock(p, 'aegis-sage')).toBe(1);
    expect(currentTroopRoster(p)).toHaveLength(14);
  });

  it('buys a troop, decrements stock, deducts marks, and adds to roster', () => {
    const p = { ...createProgression(), marks: 100 };
    const res = buyShopTroop(p, 'archer');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.stockLeft).toBe(0);
    expect(res.troopCount).toBe(15);
    expect(res.state.marks).toBe(50);
    expect(offerStock(res.state, 'archer')).toBe(0);
    expect(currentTroopCount(res.state)).toBe(15);
    expect(currentTroopRoster(res.state).some((t) => t.id === 'archer' && t.count === 1)).toBe(true);
  });

  it('refuses purchase when out of stock or insufficient marks', () => {
    const poor = { ...createProgression(), marks: 5 };
    expect(buyShopTroop(poor, 'archer')).toEqual({ ok: false, reason: 'insufficient-marks' });

    const rich = { ...createProgression(), marks: 200 };
    const first = buyShopTroop(rich, 'archer');
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(buyShopTroop(first.state, 'archer')).toEqual({ ok: false, reason: 'out-of-stock' });
  });

  it('refuses purchase with troop-limit-reached when at or above troop limit', () => {
    updateDevConfig({ exclusiveClassShopOpen: true });
    let p = { ...createProgression(), marks: 5000 };
    const order = ['archer', 'bard', 'brawler', 'crusader', 'ninja', 'aegis-sage', 'fencer', 'druid', 'necromancer', 'cryomancer'];
    for (const id of order) {
      const res = buyShopTroop(p, id);
      expect(res.ok).toBe(true);
      if (res.ok) p = res.state;
    }
    expect(currentTroopCount(p)).toBe(BASE_TROOP_LIMIT);
    expect(buyShopTroop(p, 'reaper')).toEqual({ ok: false, reason: 'troop-limit-reached' });
  });

  it('normalizes shopStock and hiredTroops safely (including legacy clones)', () => {
    const norm = normalizeProgression({
      shopStock: { archer: 1, druid: 99, unknown: 3, fencer: -1 },
      hiredTroops: { vanguard: 1, archer: 1, unknown: 5, bard: 0 },
    });
    expect(norm.shopStock).toEqual({ archer: 1, druid: SHOP_TROOPS.find((o) => o.id === 'druid')!.initialStock });
    expect(norm.hiredTroops).toEqual({ vanguard: 1, archer: 1 });
  });

  it('adds and removes troops between activeParty and reserve, keeping at least 1 active and at most 5', () => {
    const p = createProgression();
    expect(p.activeParty).toEqual(['warden', 'wizard', 'priest', 'bard', 'merchant']);
    expect(reserveTroopRoster(p).map((e) => e.info.id)).toEqual([
      'rogue', 'ninja', 'brawler', 'crusader', 'gunner', 'reaper', 'dragoon', 'samurai', 'alchemist',
    ]);
    expect(addTroopToParty(p, 'rogue')).toEqual({ ok: false, reason: 'party-full' });

    const r1 = removeTroopFromParty(p, 'wizard');
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.state.activeParty).toEqual(['warden', 'priest', 'bard', 'merchant']);
    expect(reserveTroopRoster(r1.state).some((e) => e.info.id === 'wizard' && e.available === 1)).toBe(true);

    let cur = r1.state;
    for (const id of ['priest', 'bard', 'merchant']) {
      const r = removeTroopFromParty(cur, id);
      expect(r.ok).toBe(true);
      if (r.ok) cur = r.state;
    }
    expect(cur.activeParty).toEqual(['warden']);
    expect(removeTroopFromParty(cur, 'warden')).toEqual({ ok: false, reason: 'minimum-one-troop' });

    const a1 = addTroopToParty(cur, 'wizard');
    expect(a1.ok).toBe(true);
    if (!a1.ok) return;
    expect(a1.state.activeParty).toEqual(['warden', 'wizard']);
    expect(addTroopToParty(a1.state, 'wizard')).toEqual({ ok: false, reason: 'none-in-reserve' });
  });

  it('sends newly bought troops to reserve when party is full or autoAddToParty is false', () => {
    const full = { ...createProgression(), marks: 100 };
    const resFull = buyShopTroop(full, 'archer');
    expect(resFull.ok).toBe(true);
    if (resFull.ok) {
      expect(resFull.state.activeParty).toHaveLength(5);
      expect(resFull.state.activeParty).not.toContain('archer');
      expect(reserveTroopRoster(resFull.state).some((e) => e.info.id === 'archer')).toBe(true);
    }

    const small = { ...createProgression(), marks: 100, activeParty: ['warden'] };
    const resLocked = buyShopTroop(small, 'archer', false);
    expect(resLocked.ok).toBe(true);
    if (resLocked.ok) {
      expect(resLocked.state.activeParty).toEqual(['warden']);
      expect(reserveTroopRoster(resLocked.state).some((e) => e.info.id === 'archer')).toBe(true);
    }

    const resUnlocked = buyShopTroop(small, 'archer', true);
    expect(resUnlocked.ok).toBe(true);
    if (resUnlocked.ok) {
      expect(resUnlocked.state.activeParty).toEqual(['warden', 'archer']);
    }
  });

  it('enforces true starter ownership, Rank-gated party slots (1/5/10/15/20), and Rank-gated Shop heroes', () => {
    const onboard = completeGuestOnboarding(createProgression(), 'warden', 'Kazen');
    expect(onboard.ok).toBe(true);
    if (!onboard.ok) return;
    let p = { ...onboard.state, marks: 5000 };

    // Rank 1: owns only chosen starter, 1 active slot, Rank 3+ Shop heroes locked
    expect(ownedTroopCounts(p)).toEqual({ warden: 1 });
    expect(currentTroopCount(p)).toBe(1);
    expect(offerStock(p, 'warden')).toBe(0);
    expect(activePartyLimit(p)).toBe(1);
    expect(isShopHeroUnlocked(p, 'wizard')).toBe(false);
    expect(buyShopTroop(p, 'wizard')).toEqual({ ok: false, reason: 'rank-locked' });

    // Rank 3: Starters & Commons unlock in Shop, but party limit is still 1 (goes to reserve)
    p = (setAdventurerRank(p, 3) as { ok: true; state: typeof p }).state;
    expect(activePartyLimit(p)).toBe(1);
    expect(isShopHeroUnlocked(p, 'wizard')).toBe(true);
    expect(isShopHeroUnlocked(p, 'crusader')).toBe(false);
    const buyWiz = buyShopTroop(p, 'wizard');
    expect(buyWiz.ok).toBe(true);
    if (!buyWiz.ok) return;
    p = buyWiz.state;
    expect(p.activeParty).toEqual(['warden']);
    expect(addTroopToParty(p, 'wizard')).toEqual({ ok: false, reason: 'party-full' });

    // Rank 5: Slot 2 unlocks + Uncommons unlock
    p = (setAdventurerRank(p, 5) as { ok: true; state: typeof p }).state;
    expect(activePartyLimit(p)).toBe(2);
    expect(isShopHeroUnlocked(p, 'crusader')).toBe(true);
    expect(isShopHeroUnlocked(p, 'druid')).toBe(false);
    const addWiz = addTroopToParty(p, 'wizard');
    expect(addWiz.ok).toBe(true);
    if (addWiz.ok) p = addWiz.state;
    expect(p.activeParty).toEqual(['warden', 'wizard']);

    // Ranks 10, 15, 20, 25 unlock Slots 3, 4, 5 and higher hero brackets
    const r10 = (setAdventurerRank(p, 10) as { ok: true; state: typeof p }).state;
    expect(activePartyLimit(r10)).toBe(3);
    expect(isShopHeroUnlocked(r10, 'druid')).toBe(true);
    expect(isShopHeroUnlocked(r10, 'dragoon')).toBe(false);

    const r15 = (setAdventurerRank(p, 15) as { ok: true; state: typeof p }).state;
    expect(activePartyLimit(r15)).toBe(4);
    expect(isShopHeroUnlocked(r15, 'dragoon')).toBe(true);
    expect(isShopHeroUnlocked(r15, 'reaper')).toBe(false);

    const r20 = (setAdventurerRank(p, 20) as { ok: true; state: typeof p }).state;
    expect(activePartyLimit(r20)).toBe(5);
    expect(isShopHeroUnlocked(r20, 'reaper')).toBe(true);
    expect(isShopHeroUnlocked(r20, 'samurai')).toBe(false);

    const r25 = (setAdventurerRank(p, 25) as { ok: true; state: typeof p }).state;
    expect(activePartyLimit(r25)).toBe(5);
    expect(isShopHeroUnlocked(r25, 'samurai')).toBe(true);

    // Dev override bypasses all slot & hero gates even at Rank 1
    updateDevConfig({ bypassRankHeroGates: true });
    expect(activePartyLimit(onboard.state)).toBe(5);
    expect(isShopHeroUnlocked(onboard.state, 'samurai')).toBe(true);
  });

  it('unlockAllCharacters grants all unowned heroes for v2 starter saves without duplicating the starter or altering party slots', () => {
    const onboard = completeGuestOnboarding(createProgression(), 'warden', 'Aldric');
    expect(onboard.ok).toBe(true);
    if (!onboard.ok) return;

    const res = unlockAllCharacters(onboard.state);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.unlockedIds).toHaveLength(SHOP_TROOPS.length - 1);
    expect(res.unlockedIds).not.toContain('warden');
    expect(res.troopCount).toBe(SHOP_TROOPS.length);
    expect(res.state.activeParty).toEqual(['warden']);
    expect(activePartyLimit(res.state)).toBe(1);

    const owned = ownedTroopCounts(res.state);
    for (const offer of SHOP_TROOPS) {
      expect(owned[offer.id]).toBe(1);
      expect(offerStock(res.state, offer.id)).toBe(0);
    }

    // Calling again is a clean no-op rejection.
    const repeat = unlockAllCharacters(res.state);
    expect(repeat.ok).toBe(false);
  });

  it('unlockAllCharacters only grants missing heroes on legacy saves', () => {
    const legacy = createProgression();
    const res = unlockAllCharacters(legacy);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.unlockedIds).toHaveLength(SHOP_TROOPS.length - 14);
    expect(res.troopCount).toBe(SHOP_TROOPS.length);
    const owned = ownedTroopCounts(res.state);
    for (const offer of SHOP_TROOPS) {
      expect(owned[offer.id]).toBe(1);
    }
  });
});
