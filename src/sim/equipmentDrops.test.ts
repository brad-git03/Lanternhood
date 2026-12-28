import { describe, expect, it } from 'vitest';
import { RAID_BOSSES } from './bossRaid';
import { cryptRewardTable, rollCryptLoot } from './dungeonRewards';
import { EQUIPMENT_BY_ID } from './equipment';
import {
  EQUIPMENT_BY_RARITY,
  FIELD_BOSS_EQUIP_MULT,
  FIELD_EQUIP_BASE_RATES,
  FIELD_REGION_DROP_SCALE,
  fieldEquipDropRates,
  formatDropRatePct,
  rollFieldEquipmentDrops,
} from './equipmentDrops';
import { applyStageToMapConfig } from './fieldStages';
import { MAPS } from './maps';
import { MONSTERS } from './monsters';
import { rollToolShopOffers } from './toolShop';

describe('equipmentDrops (wild fields, boss raid, crypt, tool shop)', () => {
  it('gates Legendary drops to Stages 04–05 and applies region & 5x boss multipliers', () => {
    // Tutorial field never drops staged gear
    expect(fieldEquipDropRates('tutorial', 1, false, 1)).toEqual({ common: 0, rare: 0, legendary: 0 });

    // Stages 01–03 on Emberstead: Common 0.08%, Rare 0.015%, Legendary 0%
    for (const stage of [1, 2, 3] as const) {
      const r = fieldEquipDropRates('fields', stage, false, 1);
      expect(r.common).toBeCloseTo(FIELD_EQUIP_BASE_RATES.common, 10);
      expect(r.rare).toBeCloseTo(FIELD_EQUIP_BASE_RATES.rare, 10);
      expect(r.legendary).toBe(0);
    }

    // Stages 04–05 unlock Legendary 0.003%
    const s4 = fieldEquipDropRates('fields', 4, false, 1);
    expect(s4.legendary).toBeCloseTo(FIELD_EQUIP_BASE_RATES.legendary, 10);

    // Region scaling Emberstead (1.0x) -> Frostveil (1.4x) and Boss 5x
    const frostBoss = fieldEquipDropRates('frostveil', 5, true, 1);
    expect(frostBoss.common).toBeCloseTo(FIELD_EQUIP_BASE_RATES.common * FIELD_REGION_DROP_SCALE.frostveil * FIELD_BOSS_EQUIP_MULT, 10);
    expect(frostBoss.rare).toBeCloseTo(FIELD_EQUIP_BASE_RATES.rare * FIELD_REGION_DROP_SCALE.frostveil * FIELD_BOSS_EQUIP_MULT, 10);
    expect(frostBoss.legendary).toBeCloseTo(FIELD_EQUIP_BASE_RATES.legendary * FIELD_REGION_DROP_SCALE.frostveil * FIELD_BOSS_EQUIP_MULT, 10);
  });

  it('never drops Legendary gear on Stage 03 even at high drop multipliers, and drops Common/Rare/Legendary on Stage 04+', () => {
    let seed = 42;
    let sawCommon = false;
    let sawRare = false;
    for (let i = 0; i < 400; i++) {
      const res = rollFieldEquipmentDrops('fields', 3, false, 500, seed);
      seed = res.rngState;
      for (const d of res.drops) {
        const eq = EQUIPMENT_BY_ID[d.itemId];
        expect(eq).toBeDefined();
        expect(eq.rarity).not.toBe('legendary');
        expect(eq.rarity).not.toBe('mythic');
        if (eq.rarity === 'common') sawCommon = true;
        if (eq.rarity === 'rare') sawRare = true;
      }
    }
    expect(sawCommon).toBe(true);
    expect(sawRare).toBe(true);

    let sawLegendary = false;
    for (let i = 0; i < 400; i++) {
      const res = rollFieldEquipmentDrops('frostveil', 4, false, 1000, seed);
      seed = res.rngState;
      for (const d of res.drops) {
        const eq = EQUIPMENT_BY_ID[d.itemId];
        expect(eq).toBeDefined();
        expect(eq.rarity).not.toBe('mythic');
        if (eq.rarity === 'legendary') sawLegendary = true;
      }
    }
    expect(sawLegendary).toBe(true);
  });

  it('removes hardcoded equipment drops from monsters.config.json while keeping materials', () => {
    for (const def of Object.values(MONSTERS)) {
      for (const drop of def.drops) {
        expect(EQUIPMENT_BY_ID[drop.itemId]).toBeUndefined();
      }
    }
  });

  it('formats sub-0.1% drop rates accurately', () => {
    expect(formatDropRatePct(0.0008)).toBe('0.08%');
    expect(formatDropRatePct(0.00015)).toBe('0.015%');
    expect(formatDropRatePct(0.00003)).toBe('0.003%');
    expect(formatDropRatePct(0.55)).toBe('55%');
  });

  it('configures Boss Raid Legendary (1%–2%) and Mythic (0.1%–0.3%) chances scaling across bosses', () => {
    expect(RAID_BOSSES[0].legendaryChance).toBe(0.01);
    expect(RAID_BOSSES[0].mythicChance).toBe(0.001);
    const last = RAID_BOSSES[RAID_BOSSES.length - 1];
    expect(last.legendaryChance).toBe(0.02);
    expect(last.mythicChance).toBe(0.003);
    for (let i = 1; i < RAID_BOSSES.length; i++) {
      expect(RAID_BOSSES[i].legendaryChance).toBeGreaterThanOrEqual(RAID_BOSSES[i - 1].legendaryChance);
      expect(RAID_BOSSES[i].mythicChance).toBeGreaterThanOrEqual(RAID_BOSSES[i - 1].mythicChance);
    }
  });

  it('resolves Crypt Hard/Nightmare equipment pool drops to real items of the matching rarity', () => {
    const hardF10 = cryptRewardTable('Hard', 10).drops;
    expect(hardF10.find((d) => d.id === 'equip-pool:rare')?.percent).toBe(5);
    expect(hardF10.find((d) => d.id === 'equip-pool:legendary')?.percent).toBe(0.5);
    expect(hardF10.find((d) => d.id === 'equip-pool:mythic')).toBeUndefined();

    const nmF10 = cryptRewardTable('Nightmare', 10).drops;
    expect(nmF10.find((d) => d.id === 'equip-pool:rare')?.percent).toBe(10);
    expect(nmF10.find((d) => d.id === 'equip-pool:legendary')?.percent).toBe(1.5);
    expect(nmF10.find((d) => d.id === 'equip-pool:mythic')?.percent).toBe(0.25);

    // Ensure rolled Crypt loot never leaks raw 'equip-pool:*' keys and produces real equipment IDs
    let sawRare = false;
    let sawLegendary = false;
    let sawMythic = false;
    for (let i = 0; i < 2000; i++) {
      const loot = rollCryptLoot('Nightmare', 10, `run-${i}`);
      for (const id of Object.keys(loot.items)) {
        expect(id.startsWith('equip-pool:')).toBe(false);
        const eq = EQUIPMENT_BY_ID[id];
        if (eq?.rarity === 'rare') sawRare = true;
        if (eq?.rarity === 'legendary') sawLegendary = true;
        if (eq?.rarity === 'mythic') sawMythic = true;
      }
      if (sawRare && sawLegendary && sawMythic) break;
    }
    expect(sawRare).toBe(true);
    expect(sawLegendary).toBe(true);
    expect(sawMythic).toBe(true);
  });

  it('restricts Tool Shop Market gear offers to Common (90%) and Rare (10%) only', () => {
    expect(EQUIPMENT_BY_RARITY.legendary.length).toBeGreaterThan(0);
    expect(EQUIPMENT_BY_RARITY.mythic.length).toBeGreaterThan(0);
    let commonCount = 0;
    let rareCount = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const offers = rollToolShopOffers(seed, 6);
      for (const o of offers) {
        if (o.category !== 'gear') continue;
        const eq = EQUIPMENT_BY_ID[o.itemId];
        expect(eq).toBeDefined();
        expect(eq.rarity === 'common' || eq.rarity === 'rare').toBe(true);
        if (eq.rarity === 'common') commonCount++;
        if (eq.rarity === 'rare') rareCount++;
      }
    }
    expect(commonCount).toBeGreaterThan(rareCount);
    expect(rareCount).toBeGreaterThan(0);
  });

  it('staggers the 20 new wild monsters across Stages 03–05 and targets all 20 classes 1-to-1', () => {
    const targeted = Object.values(MONSTERS).filter((m) => Boolean(m.equipDropClass));
    expect(targeted).toHaveLength(20);
    expect(new Set(targeted.map((m) => m.equipDropClass)).size).toBe(20);

    for (const mapId of ['fields', 'forest', 'steppe', 'mirewood', 'frostveil'] as const) {
      const base = MAPS[mapId];
      const s1 = applyStageToMapConfig(base, 1).monsters.map((m) => m.kind);
      const s2 = applyStageToMapConfig(base, 2).monsters.map((m) => m.kind);
      const s3 = applyStageToMapConfig(base, 3).monsters.map((m) => m.kind);
      const s4 = applyStageToMapConfig(base, 4).monsters.map((m) => m.kind);
      const s5 = applyStageToMapConfig(base, 5).monsters.map((m) => m.kind);

      for (const k of [...s1, ...s2]) {
        expect(MONSTERS[k].equipDropClass).toBeUndefined();
      }
      expect(s3.filter((k) => MONSTERS[k].equipDropClass)).toHaveLength(2);
      expect(s4.filter((k) => MONSTERS[k].equipDropClass)).toHaveLength(3);
      expect(s5.filter((k) => MONSTERS[k].equipDropClass)).toHaveLength(4);
    }

    // Verify class-targeted equipment rolls only return equipment usable by that monster's class
    let state = 1337;
    let hits = 0;
    for (let i = 0; i < 400; i++) {
      const res = rollFieldEquipmentDrops('frostveil', 5, false, 50, state, 100, 1, 'dragoon');
      state = res.rngState;
      for (const d of res.drops) {
        const eq = EQUIPMENT_BY_ID[d.itemId];
        expect(eq).toBeDefined();
        expect(eq.allowedTroops).toContain('dragoon');
        expect(eq.rarity).not.toBe('mythic');
        hits++;
      }
    }
    expect(hits).toBeGreaterThan(0);
  });
});
