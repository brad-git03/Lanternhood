import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT } from './equipment';
import { ALCHEMIST_TROOP, deriveStats } from './troops';
import {
  ALCHEMICAL_OVERREACTION,
  GRAND_CATALYTIC_REACTION,
  createEncounter,
  queueManualSkill,
  stepEncounter,
  STEP_MS,
  type Encounter,
} from './encounter';
import { cellCenter } from './room';
import { CATASTROPHIC_REACTION } from './catastrophicReaction';

const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };

const ALCHEMIST_WEAPON_IDS = [
  'cork-and-twine-sling',
  'brass-sling-cradle',
  'glass-vial-projector',
  'copper-coil-launcher',
  'alembic-bandolier',
  'volatile-flask-cannon',
  'philosophers-crucible',
  'elixir-of-the-last-lantern',
] as const;

function makeAlchEnc(opts: {
  weaponId?: string;
  skillLevels?: Record<string, number>;
  activeSkills?: string[];
  alchMatk?: number;
  foeCount?: number;
} = {}): Encounter {
  const count = opts.foeCount ?? 1;
  return createEncounter(
    {
      id: 'alchemist-weapon-test',
      label: 'Alchemist Weapon Test',
      seed: 77,
      warden: {
        pos: cellCenter(-1, 0),
        facing: 'se',
        stats: { maxHp: 2000, damage: 0, moveSpeed: 0, aggroRange: 0 },
      },
      troops: [{
        id: 'alchemist',
        pos: cellCenter(-3, 0),
        facing: 'se',
        stats: { maxHp: 2000, maxMp: 500, magicAttack: opts.alchMatk ?? 100, damage: 50, critChancePct: 0, moveSpeed: 0, aggroRange: 99 },
      }],
      waves: [Array.from({ length: count }, (_, i) => ({
        id: `foe-${i}`,
        kind: 'skeleton' as const,
        pos: cellCenter(1, i * 0.4),
        facing: 'nw' as const,
        stats: { maxHp: 20000, damage: 0, def: 0, mdef: 0, flee: 0, element: 'neutral' as const, moveSpeed: 0, aggroRange: 0 },
      }))],
    },
    {
      skillLevels: opts.skillLevels ?? { 'alchemist-catalytic-reaction': 1, 'alchemist-tonic-toss': 1 },
      troopWeapons: opts.weaponId ? { alchemist: opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { alchemist: opts.activeSkills } : undefined,
      skillMode: 'manual',
    },
  );
}

function advance(enc: Encounter, ms: number): void {
  const steps = Math.ceil(ms / STEP_MS);
  for (let i = 0; i < steps; i++) stepEncounter(enc, STEP_MS);
}

describe('Alchemist Weapon Refactor V2', () => {
  it('maintains exactly 8 obtainable Alchemist weapons with exact rarity distribution and chest membership', () => {
    const weapons = Object.values(EQUIPMENT).filter(
      (i) => i.kind === 'weapon' && (i.allowedTroops ?? []).includes('alchemist'),
    );
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...ALCHEMIST_WEAPON_IDS].sort());

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) byRarity[w.rarity]++;
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of ALCHEMIST_WEAPON_IDS) {
      expect(chestIds.has(id), `${id} should be in treasure chest pool`).toBe(true);
    }
  });

  it('derives all base bonuses accurately', () => {
    const bare = deriveStats(ALCHEMIST_TROOP, ZERO_ATTRS, {});
    const cork = deriveStats(ALCHEMIST_TROOP, ZERO_ATTRS, { weapon: 'cork-and-twine-sling' });
    expect(cork.damage).toBe(bare.damage + 14);
    expect(cork.range).toBeCloseTo(bare.range + 0.2, 2);

    const brass = deriveStats(ALCHEMIST_TROOP, ZERO_ATTRS, { weapon: 'brass-sling-cradle' });
    expect(brass.damage).toBe(bare.damage + 7);
    expect(brass.magicAttack).toBe(bare.magicAttack + 7);
    expect(brass.castSpeedPct).toBe(bare.castSpeedPct + 6);

    const glass = deriveStats(ALCHEMIST_TROOP, ZERO_ATTRS, { weapon: 'glass-vial-projector' });
    expect(glass.magicAttack).toBeGreaterThan(bare.magicAttack + 15); // +15 MATK + +2 INT
    expect(glass.castSpeedPct).toBe(bare.castSpeedPct + 8);

    const copper = deriveStats(ALCHEMIST_TROOP, ZERO_ATTRS, { weapon: 'copper-coil-launcher' });
    expect(copper.damage).toBe(bare.damage + 32);
    expect(copper.attackSpeedPct).toBe(bare.attackSpeedPct + 10);
    expect(copper.defensePenetrationPct).toBe(8);
    expect(copper.damageBySkillPct).toEqual({ 'alchemist-flask-toss': 20 });

    const alembic = deriveStats(ALCHEMIST_TROOP, ZERO_ATTRS, { weapon: 'alembic-bandolier' });
    expect(alembic.healingPowerPct).toBe(8);

    const volatile = deriveStats(ALCHEMIST_TROOP, ZERO_ATTRS, { weapon: 'volatile-flask-cannon' });
    expect(volatile.magicAttack).toBe(Math.round((bare.magicAttack + 30) * 1.04));
    expect(volatile.damageBySkillPct).toEqual({ 'alchemist-miasma-pool': 20 });

    const crucible = deriveStats(ALCHEMIST_TROOP, ZERO_ATTRS, { weapon: 'philosophers-crucible' });
    expect(crucible.damage).toBe(bare.damage + 25);
    expect(crucible.magicAttack).toBe(bare.magicAttack + 25);
    expect(crucible.afterSkillDelayReductionPct).toBe(10);

    const elixir = deriveStats(ALCHEMIST_TROOP, ZERO_ATTRS, { weapon: 'elixir-of-the-last-lantern' });
    expect(elixir.damage).toBe(bare.damage + 36);
    expect(elixir.magicAttack).toBe(bare.magicAttack + 36);
    expect(elixir.healingPowerPct).toBe(12);
    expect(elixir.afterSkillDelayReductionPct).toBe(15);
  });

  it('Alembic Bandolier multiplies Tonic Toss outgoing healing by 1.15', () => {
    const bare = makeAlchEnc({ activeSkills: ['alchemist-tonic-toss'], alchMatk: 100 });
    const alembic = makeAlchEnc({ weaponId: 'alembic-bandolier', activeSkills: ['alchemist-tonic-toss'], alchMatk: 100 });
    bare.actors.find((a) => a.id === 'warden')!.hp = 500;
    alembic.actors.find((a) => a.id === 'warden')!.hp = 500;
    queueManualSkill(bare, 'alchemist', 'alchemist-tonic-toss');
    queueManualSkill(alembic, 'alchemist', 'alchemist-tonic-toss');
    advance(bare, 2000);
    advance(alembic, 2000);
    const bHeal = bare.events.find((e) => e.type === 'heal' && e.skillId === 'alchemist-tonic-toss');
    const aHeal = alembic.events.find((e) => e.type === 'heal' && e.skillId === 'alchemist-tonic-toss');
    expect(bHeal?.type).toBe('heal');
    expect(aHeal?.type).toBe('heal');
    if (bHeal?.type === 'heal' && aHeal?.type === 'heal') {
      expect(aHeal.amount).toBe(Math.round(bHeal.amount * 1.15));
    }
  });

  it("Philosopher's Crucible triggers Alchemical Overreaction 400ms after Catalytic Reaction for 35% damage", () => {
    const enc = makeAlchEnc({
      weaponId: ALCHEMICAL_OVERREACTION.weaponId,
      activeSkills: ['alchemist-catalytic-reaction'],
      alchMatk: 100,
    });
    queueManualSkill(enc, 'alchemist', 'alchemist-catalytic-reaction');
    advance(enc, 2500);
    const impact = enc.events.find((e) => e.type === 'catalytic-impact');
    const over = enc.events.find((e) => e.type === 'alchemical-overreaction');
    expect(impact).toBeDefined();
    expect(over).toBeDefined();
    expect(over!.t - impact!.t).toBeGreaterThanOrEqual(ALCHEMICAL_OVERREACTION.delayMs);
    expect(over!.t - impact!.t).toBeLessThanOrEqual(ALCHEMICAL_OVERREACTION.delayMs + STEP_MS);

    const primaryHit = enc.events.find((e) => e.type === 'hit' && e.skillId === 'alchemist-catalytic-reaction');
    const overHit = enc.events.find((e) => e.type === 'hit' && e.skillId === 'alchemist-overreaction');
    expect(primaryHit?.type).toBe('hit');
    expect(overHit?.type).toBe('hit');
    if (primaryHit?.type === 'hit' && overHit?.type === 'hit') {
      expect(overHit.damage).toBe(Math.round(primaryHit.damage * ALCHEMICAL_OVERREACTION.damagePct));
    }
  });

  it('Elixir of the Last Lantern marks up to 3 enemies and hits each at most once after 800ms', () => {
    const enc = makeAlchEnc({
      weaponId: GRAND_CATALYTIC_REACTION.weaponId,
      skillLevels: { [CATASTROPHIC_REACTION]: 1, 'alchemist-volatile-brew': 5 },
      activeSkills: [CATASTROPHIC_REACTION],
      alchMatk: 100,
      foeCount: 4,
    });
    queueManualSkill(enc, 'alchemist', CATASTROPHIC_REACTION);
    advance(enc, 5000);
    const marks = enc.events.filter((e) => e.type === 'grand-reaction-mark');
    expect(marks.length).toBeLessThanOrEqual(GRAND_CATALYTIC_REACTION.maxTargets);
    expect(marks.length).toBeGreaterThanOrEqual(1);

    const blasts = enc.events.filter((e) => e.type === 'grand-reaction-blast');
    expect(blasts).toHaveLength(marks.length);

    const hitsByTarget = new Map<string, number>();
    for (const ev of enc.events) {
      if (ev.type === 'hit' && ev.skillId === 'alchemist-grand-reaction') {
        hitsByTarget.set(ev.target, (hitsByTarget.get(ev.target) ?? 0) + 1);
      }
    }
    for (const count of hitsByTarget.values()) {
      expect(count).toBe(1);
    }
  });
});
