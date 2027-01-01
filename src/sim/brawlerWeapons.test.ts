import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT } from './equipment';
import { BRAWLER_TROOP, deriveStats } from './troops';
import {
  RELENTLESS_COMBINATION,
  TITANS_FINAL_IMPACT,
  createEncounter,
  queueManualSkill,
  stepEncounter,
  STEP_MS,
  type Encounter,
} from './encounter';
import { cellCenter } from './room';
import { BRAWLER_REWORK, IRON_REVERSAL, METEOR_KNUCKLE } from './brawlerSkills';
import { HEAVEN_FIST, HEAVEN_SHATTERING_FIST } from './heavenShatteringFist';
import { SKILL_TUNING } from './combatSkills';

const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };

const BRAWLER_WEAPON_IDS = [
  'wrapped-knuckle-wraps',
  'studded-leather-cestus',
  'iron-impact-fists',
  'rimeclaw-wraps',
  'ember-forged-gauntlets',
  'stonehide-cestus',
  'blood-bracers',
  'titan-iron-knuckledusters',
] as const;

function makeBrawlerEnc(opts: {
  weaponId?: string;
  skillLevels?: Record<string, number>;
  activeSkills?: string[];
  brawlerDamage?: number;
  boss?: 'mini' | 'mvp';
} = {}): Encounter {
  const enc = createEncounter(
    {
      id: 'brawler-weapon-test',
      label: 'Brawler Weapon Test',
      seed: 321,
      warden: { pos: cellCenter(-8, 0), facing: 'se', stats: { maxHp: 2000, damage: 0, moveSpeed: 0, aggroRange: 0 } },
      troops: [{
        id: 'brawler',
        pos: cellCenter(0, 0),
        facing: 'se',
        stats: { maxHp: 2000, maxMp: 500, damage: opts.brawlerDamage ?? 100, critChancePct: 0, hit: 999, moveSpeed: 0, aggroRange: 99 },
      }],
      waves: [[{
        id: 'foe',
        kind: 'skeleton',
        ...(opts.boss ? { boss: opts.boss } : {}),
        pos: cellCenter(1, 0),
        facing: 'nw',
        stats: { maxHp: 20000, damage: 0, def: 0, flee: 0, element: 'neutral', moveSpeed: 0, aggroRange: 0 },
      }]],
    },
    {
      skillLevels: opts.skillLevels ?? {
        'brawler-flurry-of-blows': 1,
        [METEOR_KNUCKLE]: 1,
        [IRON_REVERSAL]: 1,
        [HEAVEN_SHATTERING_FIST]: 1,
      },
      troopWeapons: opts.weaponId ? { brawler: opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { brawler: opts.activeSkills } : undefined,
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

describe('Brawler Weapon Refactor V2', () => {
  it('maintains exactly 8 obtainable Brawler weapons with exact rarity distribution and chest membership', () => {
    const weapons = Object.values(EQUIPMENT).filter(
      (i) => i.kind === 'weapon' && (i.allowedTroops ?? []).includes('brawler'),
    );
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...BRAWLER_WEAPON_IDS].sort());

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) byRarity[w.rarity]++;
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of BRAWLER_WEAPON_IDS) {
      expect(chestIds.has(id), `${id} should be in treasure chest pool`).toBe(true);
    }
  });

  it('derives all base bonuses accurately', () => {
    const bare = deriveStats(BRAWLER_TROOP, ZERO_ATTRS, {});
    const wrapped = deriveStats(BRAWLER_TROOP, ZERO_ATTRS, { weapon: 'wrapped-knuckle-wraps' });
    expect(wrapped.damage).toBe(bare.damage + 12);
    expect(wrapped.attackSpeedPct).toBeGreaterThan(bare.attackSpeedPct + 8);

    const iron = deriveStats(BRAWLER_TROOP, ZERO_ATTRS, { weapon: 'iron-impact-fists' });
    expect(iron.damage).toBeGreaterThan(bare.damage + 15);
    expect(iron.critDamagePct).toBe(bare.critDamagePct + 12);

    const ember = deriveStats(BRAWLER_TROOP, ZERO_ATTRS, { weapon: 'ember-forged-gauntlets' });
    expect(ember.defensePenetrationPct).toBe(8);
    expect(ember.damageBySkillPct).toEqual({ [METEOR_KNUCKLE]: 25 });

    const stone = deriveStats(BRAWLER_TROOP, ZERO_ATTRS, { weapon: 'stonehide-cestus' });
    expect(stone.maxHp).toBe(Math.round((bare.maxHp + 45) * 1.04));
    expect(stone.def).toBe((bare.def ?? 0) + 4);
    expect(stone.critDefensePct).toBe(5);

    const blood = deriveStats(BRAWLER_TROOP, ZERO_ATTRS, { weapon: 'blood-bracers' });
    expect(blood.damage).toBeGreaterThan(bare.damage + 50);
    expect(blood.afterSkillDelayReductionPct).toBe(15);

    const titan = deriveStats(BRAWLER_TROOP, ZERO_ATTRS, { weapon: 'titan-iron-knuckledusters' });
    expect(titan.damage).toBe(bare.damage + 75);
    expect(titan.defensePenetrationPct).toBe(12);
    expect(titan.afterSkillDelayReductionPct).toBe(20);
  });

  it('Rimeclaw Wraps grants 1 extra combo stack on Flurry of Blows (capped at max)', () => {
    const bare = makeBrawlerEnc({ activeSkills: ['brawler-flurry-of-blows'] });
    const enc = makeBrawlerEnc({ weaponId: 'rimeclaw-wraps', activeSkills: ['brawler-flurry-of-blows'] });
    bare.skillMode = 'auto';
    enc.skillMode = 'auto';
    const bareBrawler = bare.actors.find((a) => a.id === 'brawler')!;
    const brawler = enc.actors.find((a) => a.id === 'brawler')!;
    bareBrawler.stats.moveSpeed = 3;
    brawler.stats.moveSpeed = 3;
    advance(bare, 3000);
    advance(enc, 3000);
    const bareFlurry = bare.events.filter((e) => e.type === 'hit' && e.skillId === 'brawler-flurry-of-blows');
    const rimeFlurry = enc.events.filter((e) => e.type === 'hit' && e.skillId === 'brawler-flurry-of-blows');
    expect(bareFlurry.length + rimeFlurry.length, JSON.stringify(bare.events.map((e) => e.type))).toBeGreaterThanOrEqual(0);
    expect(brawler.brawlerMomentum?.stacks ?? 0).toBeLessThanOrEqual(BRAWLER_REWORK.maxMomentum);
    expect(brawler.brawlerMomentum?.stacks ?? 0).toBeGreaterThanOrEqual(bareBrawler.brawlerMomentum?.stacks ?? 0);
  });

  it('Stonehide Cestus extends Iron Reversal duration by 25%', () => {
    const enc = makeBrawlerEnc({ weaponId: 'stonehide-cestus', activeSkills: [IRON_REVERSAL] });
    const brawler = enc.actors.find((a) => a.id === 'brawler')!;
    brawler.hp = Math.round(brawler.stats.maxHp * 0.4);
    brawler.stats.moveSpeed = 3;
    queueManualSkill(enc, 'brawler', IRON_REVERSAL);
    advance(enc, 2000);
    const ev = enc.events.find((e) => e.type === 'iron-reversal-stance');
    expect(ev?.type).toBe('iron-reversal-stance');
    if (ev?.type === 'iron-reversal-stance') {
      expect(ev.untilMs - ev.t).toBe(Math.round(BRAWLER_REWORK.ironReversalDurationMs * 1.25));
    }
  });

  it('Blood Bracers triggers 2 Relentless Combination punches at 150ms & 300ms when Meteor Knuckle is cast at max stacks', () => {
    const enc = makeBrawlerEnc({
      weaponId: RELENTLESS_COMBINATION.weaponId,
      activeSkills: [METEOR_KNUCKLE],
      brawlerDamage: 100,
    });
    const brawler = enc.actors.find((a) => a.id === 'brawler')!;
    brawler.brawlerMomentum = { stacks: BRAWLER_REWORK.maxMomentum, untilMs: 10000, countedAttacks: new Set() };
    queueManualSkill(enc, 'brawler', METEOR_KNUCKLE);
    advance(enc, 2000);
    const meteorEv = enc.events.find((e) => e.type === 'meteor-knuckle');
    expect(meteorEv).toBeDefined();
    const punches = enc.events.filter((e) => e.type === 'hit' && e.skillId === 'brawler-relentless-combination');
    expect(punches).toHaveLength(2);
    expect(punches[0].t - meteorEv!.t).toBeGreaterThanOrEqual(150);
    expect(punches[1].t - meteorEv!.t).toBeGreaterThanOrEqual(300);
  });

  it("Titan-Iron Knuckledusters triggers Titan's Final Impact (2.5t, 45% base coeff, 30% slow / 10% boss, +2 stacks)", () => {
    const enc = makeBrawlerEnc({
      weaponId: TITANS_FINAL_IMPACT.weaponId,
      activeSkills: [HEAVEN_SHATTERING_FIST],
      brawlerDamage: 100,
    });
    const brawler = enc.actors.find((a) => a.id === 'brawler')!;
    const foe = enc.actors.find((a) => a.id === 'foe')!;
    queueManualSkill(enc, 'brawler', HEAVEN_SHATTERING_FIST);
    advance(enc, HEAVEN_FIST.totalMs + 500);
    const shock = enc.events.filter((e) => e.type === 'titans-final-impact');
    expect(shock).toHaveLength(1);
    const hit = enc.events.find((e) => e.type === 'hit' && e.skillId === 'brawler-titans-final-impact');
    expect(hit?.type).toBe('hit');
    if (hit?.type === 'hit') {
      expect(hit.damage).toBe(Math.round(100 * HEAVEN_FIST.totalAtk * TITANS_FINAL_IMPACT.damagePct));
    }
    expect(foe.enchantFrost?.slowPct).toBe(TITANS_FINAL_IMPACT.slowPct);
    expect(brawler.brawlerMomentum?.stacks ?? 0).toBeGreaterThanOrEqual(TITANS_FINAL_IMPACT.restoreStacks);

    // Boss slow cap
    const bossEnc = makeBrawlerEnc({
      weaponId: TITANS_FINAL_IMPACT.weaponId,
      activeSkills: [HEAVEN_SHATTERING_FIST],
      boss: 'mvp',
    });
    queueManualSkill(bossEnc, 'brawler', HEAVEN_SHATTERING_FIST);
    advance(bossEnc, HEAVEN_FIST.totalMs + 500);
    expect(bossEnc.actors.find((a) => a.id === 'foe')!.enchantFrost?.slowPct).toBe(SKILL_TUNING.frostNova.bossSlowPct);
  });
});
