import { describe, expect, it } from 'vitest';
import {
  bestResultIndex, COMMON_EQUIPMENT, GACHA_BANNERS, GACHA_RULES, GACHA_TIERS, SKIN_BANNER_REWARDS, SKIN_BANNER_TIERS,
  summonClasses, tierRank, validateGachaConfig, type SkinBanner,
} from './gacha';
import { createProgression, equipSkin, normalizeProgression, type Progression } from './progression';
import { currentTroopCount, troopLimit } from './shop';

const assetFiles = new Set(Object.keys(import.meta.glob([
  '../../assets/characters/**/*.png', '../../assets/generated/character-outlines/**/*.png', '../../assets/ui/loading/maps/*.png', '../../assets/ui/gacha/*',
])).map((k) => k.replace('../../assets/', '')));
const banner = GACHA_BANNERS.find((b) => b.kind === 'class')!;
const skinBanner = GACHA_BANNERS.find((b): b is SkinBanner => b.kind === 'skin')!;
const rich = (marks = 100_000): Progression => ({ ...createProgression(), marks });

describe('gacha config', () => {
  it('is valid and every art file exists', () => {
    expect(validateGachaConfig((path) => assetFiles.has(path))).toEqual([]);
  });
});

describe('summonClasses', () => {
  it('charges the banner cost and refuses without enough Grave Marks', () => {
    const one = summonClasses(rich(), banner.id, 1, 1);
    expect(one.ok && one.state.marks).toBe(100_000 - banner.cost.single);
    const ten = summonClasses(rich(), banner.id, GACHA_RULES.multiCount, 1);
    expect(ten.ok && ten.state.marks).toBe(100_000 - banner.cost.multi);
    expect(summonClasses(rich(banner.cost.single - 1), banner.id, 1, 1)).toEqual({ ok: false, reason: 'insufficient-marks' });
    expect(summonClasses(rich(), 'nope', 1, 1)).toEqual({ ok: false, reason: 'unknown-banner' });
    expect(summonClasses(rich(), banner.id, 3, 1)).toEqual({ ok: false, reason: 'invalid-count' });
  });

  it('is deterministic for a seed', () => {
    const a = summonClasses(rich(), banner.id, 10, 42);
    const b = summonClasses(rich(), banner.id, 10, 42);
    expect(a.ok && a.results).toEqual(b.ok && b.results);
  });

  it('recruits a new class once and gives shards for a repeat', () => {
    let p = rich();
    let recruited = 0;
    let shards = 0;
    for (let seed = 0; seed < 60; seed++) {
      const r = summonClasses(p, banner.id, 10, seed);
      if (!r.ok) throw new Error(r.reason);
      p = r.state;
      for (const x of r.results) {
        if (x.outcome === 'recruited') recruited++;
        else shards += x.shards;
      }
    }
    for (const n of Object.values(p.hiredTroops)) expect(n).toBeLessThanOrEqual(1);
    expect(recruited).toBe(Object.values(p.hiredTroops).reduce((s, n) => s + n, 0));
    expect(p.gacha.shards).toBe(shards);
    expect(currentTroopCount(p)).toBeLessThanOrEqual(troopLimit(p));
    expect(p.gacha.summons).toBe(600);
  });

  it('gives shards when the roster is full', () => {
    const p = rich();
    // fill every spare slot up to troopLimit (24)
    const fillers = ['archer', 'rogue', 'bard', 'brawler', 'aegis-sage', 'fencer', 'druid', 'necromancer', 'cryomancer', 'crusader'];
    const full = { ...p, hiredTroops: Object.fromEntries(fillers.map((id) => [id, 1])) };
    expect(currentTroopCount(full)).toBe(troopLimit(full));
    const r = summonClasses(full, banner.id, 10, 7);
    if (!r.ok) throw new Error(r.reason);
    expect(r.results.every((x) => x.outcome === 'shards' && x.shards === GACHA_TIERS[x.tier].shards)).toBe(true);
    expect(r.state.hiredTroops).toEqual(full.hiredTroops);
  });

  it('guarantees a Sworn Hero or better when the lantern fills, then resets', () => {
    const p = { ...rich(), gacha: { pity: GACHA_RULES.pityAt - 1, skinPity: 0, shards: 0, summons: 0 } };
    for (let seed = 0; seed < 50; seed++) {
      const r = summonClasses(p, banner.id, 1, seed);
      if (!r.ok) throw new Error(r.reason);
      expect(r.results[0].pity).toBe(true);
      expect(tierRank(r.results[0].tier)).toBeGreaterThanOrEqual(tierRank('rare'));
      expect(r.state.gacha.pity).toBe(0);
    }
  });

  it('counts pity up on lower tiers', () => {
    const r = summonClasses(rich(), banner.id, 1, 3);
    if (!r.ok) throw new Error(r.reason);
    expect(r.state.gacha.pity).toBe(tierRank(r.results[0].tier) >= tierRank('rare') ? 0 : 1);
  });

  it('always includes a Bound Spirit or better in a multi summon', () => {
    for (let seed = 0; seed < 300; seed++) {
      const r = summonClasses(rich(), banner.id, 10, seed);
      if (!r.ok) throw new Error(r.reason);
      expect(r.results.some((x) => tierRank(x.tier) >= tierRank(GACHA_RULES.multiFloor))).toBe(true);
    }
  });

  it('roughly matches the configured rates and the featured rate-up', () => {
    const counts: Record<string, number> = { common: 0, uncommon: 0, rare: 0, mythic: 0 };
    let featuredHits = 0;
    let featuredTier = 0;
    const n = 20_000;
    for (let seed = 0; seed < n; seed++) {
      const r = summonClasses(rich(), banner.id, 1, seed * 7919 + 1);
      if (!r.ok) throw new Error(r.reason);
      const x = r.results[0];
      counts[x.tier]++;
      if (x.tier === 'mythic') {
        featuredTier++;
        if (x.id === banner.featured) featuredHits++;
      }
    }
    for (const [t, c] of Object.entries(counts)) {
      expect(c / n * 100).toBeCloseTo(GACHA_TIERS[t as keyof typeof GACHA_TIERS].rate, -0.5);
    }
    // 50% rate-up, plus an even share of the rest among two mythics: about 75%
    expect(featuredHits / featuredTier).toBeGreaterThan(0.6);
  });

  it('reveals the highest tier first', () => {
    const r = summonClasses(rich(), banner.id, 10, 11);
    if (!r.ok) throw new Error(r.reason);
    const best = r.results[bestResultIndex(r.results)];
    expect(r.results.every((x) => tierRank(x.tier) <= tierRank(best.tier))).toBe(true);
  });
});

describe('gacha save', () => {
  it('starts at zero and normalizes older or broken saves', () => {
    expect(createProgression().gacha).toEqual({ pity: 0, skinPity: 0, shards: 0, summons: 0 });
    const old = { ...createProgression() } as Partial<Progression>;
    delete old.gacha;
    expect(normalizeProgression(old).gacha).toEqual({ pity: 0, skinPity: 0, shards: 0, summons: 0 });
    expect(normalizeProgression({ ...createProgression(), gacha: { pity: -2, shards: 12, summons: 'x' } }).gacha)
      .toEqual({ pity: 0, skinPity: 0, shards: 12, summons: 0 });
  });
});

describe('skin banners', () => {
  it('gives the skin on mythic, the banner weapon on rare, and wild loot below', { timeout: 20_000 }, () => {
    const counts: Record<string, number> = { common: 0, uncommon: 0, rare: 0, mythic: 0 };
    const n = 8_000;
    const base = rich();
    for (let seed = 0; seed < n; seed++) {
      const r = summonClasses(base, skinBanner.id, 1, seed * 7919 + 1);
      if (!r.ok) throw new Error(r.reason);
      const x = r.results[0];
      counts[x.tier]++;
      if (x.tier === 'mythic') {
        expect(x).toMatchObject({ kind: 'skin', id: skinBanner.featured, outcome: 'unlocked', featured: true });
        expect(r.state.skins.owned).toEqual([skinBanner.featured]);
      } else {
        expect(x.kind).toBe('item');
        expect(x.outcome).toBe('item');
        expect(r.state.items[x.id]).toBe((base.items[x.id] ?? 0) + x.qty);
        if (x.tier === 'rare') expect(x.id).toBe(skinBanner.rareWeapon);
        if (x.tier === 'uncommon') expect([...SKIN_BANNER_REWARDS.stones, ...COMMON_EQUIPMENT]).toContain(x.id);
        if (x.tier === 'common') expect(SKIN_BANNER_REWARDS.materials).toContain(x.id);
      }
      expect(r.state.hiredTroops).toBe(base.hiredTroops);
    }
    for (const [t, c] of Object.entries(counts)) {
      expect(c / n * 100).toBeCloseTo(SKIN_BANNER_TIERS[t as keyof typeof SKIN_BANNER_TIERS].rate, -0.5);
    }
  });

  it('keeps its own pity and gives shards for an owned skin', () => {
    const owned = { ...rich(), skins: { owned: [skinBanner.featured], equipped: {} } };
    const p = { ...owned, gacha: { pity: 5, skinPity: GACHA_RULES.pityAt - 1, shards: 0, summons: 0 } };
    let sawMythic = false;
    for (let seed = 0; seed < 60; seed++) {
      const r = summonClasses(p, skinBanner.id, 1, seed);
      if (!r.ok) throw new Error(r.reason);
      const x = r.results[0];
      expect(x.pity).toBe(true);
      expect(tierRank(x.tier)).toBeGreaterThanOrEqual(tierRank('rare'));
      expect(r.state.gacha.skinPity).toBe(0);
      expect(r.state.gacha.pity).toBe(5);
      if (x.tier === 'mythic') {
        sawMythic = true;
        expect(x.outcome).toBe('shards');
        expect(r.state.gacha.shards).toBe(GACHA_TIERS.mythic.shards);
      }
    }
    expect(sawMythic).toBe(true);
  });

  it('equips only owned skins, and normalizes the save', () => {
    const p = rich();
    expect(equipSkin(p, 'samurai', 'raijin-samurai')).toEqual({ ok: false, reason: 'skin-not-owned' });
    const owned = { ...p, skins: { owned: ['raijin-samurai'], equipped: {} } };
    const on = equipSkin(owned, 'samurai', 'raijin-samurai');
    if (!on.ok) throw new Error(on.reason);
    expect(on.state.skins.equipped).toEqual({ samurai: 'raijin-samurai' });
    const off = equipSkin(on.state, 'samurai', null);
    expect(off.ok && off.state.skins.equipped).toEqual({});
    expect(normalizeProgression({ ...p, skins: { owned: ['a', 'a', 3], equipped: { samurai: 'a', reaper: 'b' } } }).skins)
      .toEqual({ owned: ['a'], equipped: { samurai: 'a' } });
  });
});
