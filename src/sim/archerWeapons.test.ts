import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT } from './equipment';
import { ARCHER_TROOP, deriveStats } from './troops';
import {
  CELESTIAL_ARROWFALL,
  FROSTVEIL_RICOCHET,
  createEncounter,
  queueManualSkill,
  stepEncounter,
  STEP_MS,
  type Encounter,
} from './encounter';
import { cellCenter } from './room';
import { HORIZON_PIERCER } from './archerSkills';
import { GALE_PRISM, GALE_PRISM_BARRAGE } from './galePrismBarrage';

const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };

const ARCHER_WEAPON_IDS = [
  'oak-longbow',
  'yew-shortbow',
  'hunters-recurve',
  'fenwood-longbow',
  'windrunner-shortbow',
  'sunscar-hornbow',
  'frostveil-sinew-recurve',
  'eagle-eye-composite-greatbow',
] as const;

function makeArcherEnc(opts: {
  weaponId?: string;
  skillLevels?: Record<string, number>;
  activeSkills?: string[];
  secondFoeOffset?: [number, number];
  archerDamage?: number;
} = {}): Encounter {
  const enemies = [
    {
      id: 'foe-0',
      kind: 'skeleton' as const,
      pos: cellCenter(1, 0),
      facing: 'nw' as const,
      stats: { maxHp: 20000, damage: 0, def: 0, flee: 0, element: 'neutral' as const, moveSpeed: 0, aggroRange: 0 },
    },
  ];
  if (opts.secondFoeOffset) {
    enemies.push({
      id: 'foe-1',
      kind: 'skeleton' as const,
      pos: cellCenter(opts.secondFoeOffset[0], opts.secondFoeOffset[1]),
      facing: 'nw' as const,
      stats: { maxHp: 20000, damage: 0, def: 0, flee: 0, element: 'neutral' as const, moveSpeed: 0, aggroRange: 0 },
    });
  }
  const enc = createEncounter(
    {
      id: 'archer-weapon-test',
      label: 'Archer Weapon Test',
      seed: 99,
      warden: { pos: cellCenter(-8, 0), facing: 'se', stats: { maxHp: 2000, damage: 0, moveSpeed: 0, aggroRange: 0 } },
      troops: [{
        id: 'archer',
        pos: cellCenter(-2, 0),
        facing: 'se',
        stats: { maxHp: 2000, maxMp: 500, damage: opts.archerDamage ?? 100, critChancePct: 0, hit: 999, moveSpeed: 0, aggroRange: 99 },
      }],
      waves: [enemies],
    },
    {
      skillLevels: opts.skillLevels ?? { [HORIZON_PIERCER]: 1, [GALE_PRISM_BARRAGE]: 1 },
      troopWeapons: opts.weaponId ? { archer: opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { archer: opts.activeSkills } : undefined,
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

describe('Archer Weapon Refactor V2', () => {
  it('maintains exactly 8 obtainable Archer weapons with exact rarity distribution and chest membership', () => {
    const weapons = Object.values(EQUIPMENT).filter(
      (i) => i.kind === 'weapon' && (i.allowedTroops ?? []).includes('archer'),
    );
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...ARCHER_WEAPON_IDS].sort());

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) byRarity[w.rarity]++;
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of ARCHER_WEAPON_IDS) {
      expect(chestIds.has(id), `${id} should be in treasure chest pool`).toBe(true);
    }
  });

  it('derives all base bonuses accurately', () => {
    const bare = deriveStats(ARCHER_TROOP, ZERO_ATTRS, {});
    const oak = deriveStats(ARCHER_TROOP, ZERO_ATTRS, { weapon: 'oak-longbow' });
    expect(oak.damage).toBeGreaterThan(bare.damage + 15); // +15 DMG + +2 DEX
    expect(oak.range).toBeCloseTo(bare.range + 0.4, 2);

    const yew = deriveStats(ARCHER_TROOP, ZERO_ATTRS, { weapon: 'yew-shortbow' });
    expect(yew.damage).toBe(bare.damage + 12);
    expect(yew.attackSpeedPct).toBeGreaterThan(bare.attackSpeedPct + 8); // +8% ASPD + +2 AGI

    const recurve = deriveStats(ARCHER_TROOP, ZERO_ATTRS, { weapon: 'hunters-recurve' });
    expect(recurve.damage).toBe(bare.damage + 13);
    expect(recurve.critChancePct).toBe(bare.critChancePct + 5);
    expect(recurve.critDamagePct).toBe(bare.critDamagePct + 10);

    const fen = deriveStats(ARCHER_TROOP, ZERO_ATTRS, { weapon: 'fenwood-longbow' });
    expect(fen.rangedDamagePct).toBe(8);
    expect(fen.damageBySkillPct).toEqual({ 'archer-horizon-piercer': 25 });

    const wind = deriveStats(ARCHER_TROOP, ZERO_ATTRS, { weapon: 'windrunner-shortbow' });
    expect(wind.afterSkillDelayReductionPct).toBe(10);
    expect(wind.damageBySkillPct).toEqual({ 'archer-double-strafing': 20 });

    const sun = deriveStats(ARCHER_TROOP, ZERO_ATTRS, { weapon: 'sunscar-hornbow' });
    expect(sun.defensePenetrationPct).toBe(6);
    expect(sun.damageBySkillPct).toEqual({ 'archer-skyfall-arrowstorm': 20 });

    const frost = deriveStats(ARCHER_TROOP, ZERO_ATTRS, { weapon: 'frostveil-sinew-recurve' });
    expect(frost.rangedDamagePct).toBe(10);
    expect(frost.attackSpeedPct).toBe(bare.attackSpeedPct + 14);

    const eagle = deriveStats(ARCHER_TROOP, ZERO_ATTRS, { weapon: 'eagle-eye-composite-greatbow' });
    expect(eagle.damage).toBe(bare.damage + 75);
    expect(eagle.rangedDamagePct).toBe(12);
    expect(eagle.damageVsBossPct).toBe(10);
  });

  it('Frostveil Sinew Recurve ricochets once within 2.5 tiles for 40% Water damage and 20% slow', () => {
    const enc = makeArcherEnc({
      weaponId: FROSTVEIL_RICOCHET.weaponId,
      activeSkills: [HORIZON_PIERCER],
      secondFoeOffset: [1, 1.5],
      archerDamage: 100,
    });
    const foe1 = enc.actors.find((a) => a.id === 'foe-1')!;
    queueManualSkill(enc, 'archer', HORIZON_PIERCER);
    advance(enc, 2000);
    const ricos = enc.events.filter((e) => e.type === 'frostveil-ricochet');
    expect(ricos).toHaveLength(1);
    const ricoHit = enc.events.find((e) => e.type === 'hit' && e.skillId === 'archer-frostveil-ricochet');
    expect(ricoHit?.type).toBe('hit');
    expect(foe1.enchantFrost?.slowPct).toBe(FROSTVEIL_RICOCHET.slowPct);

    // No ricochet when no secondary target is within 2.5 tiles
    const solo = makeArcherEnc({
      weaponId: FROSTVEIL_RICOCHET.weaponId,
      activeSkills: [HORIZON_PIERCER],
      archerDamage: 100,
    });
    queueManualSkill(solo, 'archer', HORIZON_PIERCER);
    advance(solo, 2000);
    expect(solo.events.filter((e) => e.type === 'frostveil-ricochet')).toHaveLength(0);
  });

  it('Eagle-Eye Composite Greatbow triggers Celestial Arrowfall (4 ticks × 500ms) for 12% Ultimate base coefficient', () => {
    const enc = makeArcherEnc({
      weaponId: CELESTIAL_ARROWFALL.weaponId,
      activeSkills: [GALE_PRISM_BARRAGE],
      archerDamage: 100,
    });
    queueManualSkill(enc, 'archer', GALE_PRISM_BARRAGE);
    advance(enc, 5000);
    const falls = enc.events.filter((e) => e.type === 'celestial-arrowfall');
    expect(falls).toHaveLength(1);
    const hits = enc.events.filter((e) => e.type === 'hit' && e.skillId === 'archer-celestial-arrowfall');
    expect(hits).toHaveLength(CELESTIAL_ARROWFALL.ticks);
    for (const h of hits) {
      if (h.type === 'hit') {
        expect(h.damage).toBe(Math.round(100 * GALE_PRISM.totalAtk * CELESTIAL_ARROWFALL.baseCoefPct));
      }
    }
    expect(enc.celestialArrowfalls).toBeUndefined();
  });
});
