import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT, getEquipmentDef } from './equipment';
import { REAPER_TROOP, deriveStats } from './troops';
import {
  BLOOD_DOMINION,
  FROZEN_HARVEST,
  createEncounter,
  queueManualSkill,
  stepEncounter,
  STEP_MS,
  type Encounter,
} from './encounter';
import { cellCenter } from './room';
import { LAST_REAPING, REAPING } from './lastReaping';
import { SKILL_TUNING } from './combatSkills';

const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };

const REAPER_WEAPON_IDS = [
  'rusted-field-scythe',
  'grave-iron-crescent-scythe',
  'bonehook-scythe',
  'bog-moss-bone-harvester',
  'sunbleached-executioner-scythe',
  'soulrend-crescent',
  'frostveil-pale-reaper',
  'crimson-eclipse-greatscythe',
] as const;

function reaperWeapons() {
  return Object.values(EQUIPMENT).filter(
    (item) => item.kind === 'weapon' && (item.allowedTroops ?? []).includes('reaper'),
  );
}

function makeReaperEnc(opts: {
  weaponId?: string;
  skillLevels?: Record<string, number>;
  activeSkills?: string[];
  boss?: 'mini' | 'mvp';
  foeHp?: number;
  foeDamage?: number;
  reaperDamage?: number;
  reaperMaxHp?: number;
  seed?: number;
} = {}): Encounter {
  const enc = createEncounter(
    {
      id: 'reaper-weapon-test',
      label: 'Reaper Weapon Test',
      seed: opts.seed ?? 12345,
      warden: { pos: cellCenter(-8, 0), facing: 'se', stats: { maxHp: 9999, damage: 0, moveSpeed: 0 } },
      troops: [{
        id: 'reaper',
        pos: cellCenter(0, 0),
        facing: 'se',
        stats: {
          maxHp: opts.reaperMaxHp ?? 1000,
          damage: opts.reaperDamage ?? 100,
          critChancePct: 0,
          def: 0,
          aggroRange: 99,
        },
      }],
      waves: [[{
        id: 'foe',
        kind: 'skeleton',
        ...(opts.boss ? { boss: opts.boss } : {}),
        pos: cellCenter(1, 0),
        facing: 'nw',
        stats: {
          maxHp: opts.foeHp ?? 10000,
          damage: opts.foeDamage ?? 0,
          def: 0,
          flee: 0,
          hit: 999,
          element: 'neutral',
          aggroRange: 99,
        },
      }]],
    },
    {
      skillLevels: opts.skillLevels ?? { 'reaper-crimson-eclipse': 1, 'reaper-grim-momentum': 5 },
      troopWeapons: opts.weaponId ? { reaper: opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { reaper: opts.activeSkills } : undefined,
      skillMode: 'manual',
    },
  );
  const warden = enc.actors.find((a) => a.id === 'warden')!;
  warden.hp = 0;
  warden.state = 'dead';
  return enc;
}

function advance(enc: Encounter, ms: number): void {
  const steps = Math.ceil(ms / STEP_MS);
  for (let i = 0; i < steps; i++) stepEncounter(enc, STEP_MS);
}

describe('Reaper Weapon Refactor V2', () => {
  it('maintains exactly 8 obtainable Reaper weapons with exact rarity distribution and chest membership', () => {
    const weapons = reaperWeapons();
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...REAPER_WEAPON_IDS].sort());

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) byRarity[w.rarity]++;
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    expect(getEquipmentDef('frostveil-pale-reaper')?.element).toBe('water');
    expect(getEquipmentDef('crimson-eclipse-greatscythe')?.element).toBeUndefined();

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of REAPER_WEAPON_IDS) {
      expect(chestIds.has(id), `${id} should be in treasure chest pool`).toBe(true);
    }
  });

  it('derives base stats accurately including maxHpPct, vit, agi, damageBySkillPct, and afterSkillDelayReductionPct', () => {
    const bare = deriveStats(REAPER_TROOP, ZERO_ATTRS, {});
    const rusted = deriveStats(REAPER_TROOP, ZERO_ATTRS, { weapon: 'rusted-field-scythe' });
    expect(rusted.damage).toBe(bare.damage + 10);
    expect(rusted.maxHp).toBeGreaterThan(bare.maxHp + 20); // +20 flat + +2 VIT scaling

    const bonehook = deriveStats(REAPER_TROOP, ZERO_ATTRS, { weapon: 'bonehook-scythe' });
    expect(bonehook.damage).toBe(bare.damage + 12);
    expect(bonehook.attackSpeedPct).toBeGreaterThan(bare.attackSpeedPct + 8); // +8% ASPD + +2 AGI scaling

    const bog = deriveStats(REAPER_TROOP, ZERO_ATTRS, { weapon: 'bog-moss-bone-harvester' });
    expect(bog.maxHp).toBe(Math.round((bare.maxHp + 45) * 1.04));
    expect(bog.def).toBe((bare.def ?? 0) + 3);
    expect(bog.damageBySkillPct).toEqual({ 'reaper-blood-harvest': 18 });

    const exec = deriveStats(REAPER_TROOP, ZERO_ATTRS, { weapon: 'sunbleached-executioner-scythe' });
    expect(exec.damageVsBossPct).toBe(8);
    expect(exec.damageBySkillPct).toEqual({ 'reaper-crimson-eclipse': 20 });

    const soulrend = deriveStats(REAPER_TROOP, ZERO_ATTRS, { weapon: 'soulrend-crescent' });
    expect(soulrend.afterSkillDelayReductionPct).toBe(10);
    expect(soulrend.damageBySkillPct).toEqual({ 'reaper-scythe-sweep': 15 });

    const pale = deriveStats(REAPER_TROOP, ZERO_ATTRS, { weapon: 'frostveil-pale-reaper' });
    expect(pale.maxHp).toBe(Math.round((bare.maxHp + 65) * 1.06));
    expect(pale.critDefensePct).toBe(6);

    const mythic = deriveStats(REAPER_TROOP, ZERO_ATTRS, { weapon: 'crimson-eclipse-greatscythe' });
    expect(mythic.maxHp).toBe(Math.round((bare.maxHp + 90) * 1.08));
    expect(mythic.afterSkillDelayReductionPct).toBe(15);
  });

  it('Frozen Harvest triggers 400ms after normal Crimson Eclipse cast for 35% Water damage and 20% slow (10% on bosses)', () => {
    const enc = makeReaperEnc({
      weaponId: FROZEN_HARVEST.weaponId,
      skillLevels: { 'reaper-crimson-eclipse': 1, 'reaper-grim-momentum': 5 },
      activeSkills: ['reaper-crimson-eclipse'],
    });
    const foe = enc.actors.find((a) => a.id === 'foe')!;
    queueManualSkill(enc, 'reaper', 'reaper-crimson-eclipse');

    advance(enc, 1500);
    const eclipseEv = enc.events.find((e) => e.type === 'crimson-eclipse' && e.source === 'reaper');
    expect(eclipseEv).toBeDefined();

    const frozenEv = enc.events.find((e) => e.type === 'frozen-harvest' && e.source === 'reaper');
    expect(frozenEv).toBeDefined();
    expect(frozenEv!.t - eclipseEv!.t).toBeGreaterThanOrEqual(FROZEN_HARVEST.delayMs);
    expect(frozenEv!.t - eclipseEv!.t).toBeLessThanOrEqual(FROZEN_HARVEST.delayMs + STEP_MS);

    const frozenHit = enc.events.find((e) => e.type === 'hit' && e.skillId === 'reaper-frozen-harvest');
    expect(frozenHit).toBeDefined();
    if (frozenHit?.type === 'hit') {
      // Base eclipse: 100 * 1.55 + min(1000 * 0.04, 100 * 0.75) = 195 -> 35% = 68
      expect(frozenHit.damage).toBe(Math.round(195 * 0.35));
    }
    expect(foe.enchantFrost?.slowPct).toBe(FROZEN_HARVEST.slowPct);
    expect(foe.grimDebuffs?.get('reaper')?.stacks ?? 0).toBeLessThanOrEqual(1); // secondary hit didn't add extra Grim stack

    // Boss slow resistance cap
    const bossEnc = makeReaperEnc({
      weaponId: FROZEN_HARVEST.weaponId,
      boss: 'mvp',
      skillLevels: { 'reaper-crimson-eclipse': 1, 'reaper-grim-momentum': 0 },
      activeSkills: ['reaper-crimson-eclipse'],
    });
    const bossFoe = bossEnc.actors.find((a) => a.id === 'foe')!;
    queueManualSkill(bossEnc, 'reaper', 'reaper-crimson-eclipse');
    advance(bossEnc, 1500);
    expect(bossFoe.enchantFrost?.slowPct).toBe(SKILL_TUNING.frostNova.bossSlowPct);
  });

  it('Blood Dominion ticks 4 times over 4s for 10% of Ultimate base damage coefficient without stacking', () => {
    const enc = makeReaperEnc({
      weaponId: BLOOD_DOMINION.weaponId,
      skillLevels: { [LAST_REAPING]: 1, 'reaper-grim-momentum': 5 },
      activeSkills: [LAST_REAPING],
      reaperDamage: 100,
    });
    queueManualSkill(enc, 'reaper', LAST_REAPING);
    // Advance past cast + execute (2200ms) + 4 ticks (4000ms) + buffer
    advance(enc, REAPING.executeMs + BLOOD_DOMINION.durationMs + 1200);

    const spawnEvs = enc.events.filter((e) => e.type === 'blood-dominion' && e.source === 'reaper');
    expect(spawnEvs).toHaveLength(1);
    const ticks = enc.events.filter((e) => e.type === 'bleed-tick' && e.skillId === 'reaper-blood-dominion');
    expect(ticks).toHaveLength(BLOOD_DOMINION.ticks);
    for (const tick of ticks) {
      if (tick.type === 'bleed-tick') {
        // 10% of baseTotalAtkMul (7.0) * 100 ATK = 70
        expect(tick.damage).toBe(Math.round(100 * REAPING.baseTotalAtkMul * BLOOD_DOMINION.baseCoefPct));
      }
    }
    expect(enc.bloodDominions).toBeUndefined();
  });
});
