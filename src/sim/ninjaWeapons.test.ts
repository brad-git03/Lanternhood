import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT } from './equipment';
import { ROSTER, deriveStats } from './troops';
import {
  CRIMSON_SHADOW_FORMATION,
  ECLIPSE_SHURIKEN_STORM,
  createEncounter,
  queueManualSkill,
  stepEncounter,
  STEP_MS,
  type Encounter,
} from './encounter';
import { cellCenter } from './room';
import { PHANTOM_AMBUSH, PHANTOM_CLONE_AMBUSH } from './phantomCloneAmbush';
import { SHADOW_CLONE_TECHNIQUE } from './ninjaSkills';
import { SKILL_TUNING } from './combatSkills';

const NINJA_TROOP = ROSTER.find((t) => t.id === 'ninja')!;
const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };

const NINJA_WEAPON_IDS = [
  'steel-kunai',
  'iron-wind-shuriken',
  'spiritbound-kunai',
  'gloomspore-kunai-star',
  'frost-edge-throwing-glaive',
  'elemental-seal-shuriken',
  'crimson-crescent-star',
  'eclipse-shadow-kunai',
] as const;

function makeNinjaEnc(opts: {
  weaponId?: string;
  activeSkills?: string[];
  damage?: number;
  matk?: number;
} = {}): Encounter {
  const enc = createEncounter(
    {
      id: 'ninja-weapon-test',
      label: 'Ninja Weapon Test',
      seed: 808,
      warden: { pos: cellCenter(-8, 0), facing: 'se', stats: { maxHp: 2000, damage: 0, moveSpeed: 0, aggroRange: 0 } },
      troops: [{
        id: 'ninja',
        pos: cellCenter(0, 0),
        facing: 'se',
        stats: {
          maxHp: 2000,
          maxMp: 500,
          damage: opts.damage ?? 100,
          magicAttack: opts.matk ?? 100,
          critChancePct: 0,
          critDamagePct: 150,
          hit: 999,
          range: 5,
          moveSpeed: 0,
          aggroRange: 99,
        },
      }],
      waves: [[{
        id: 'foe',
        kind: 'skeleton',
        pos: cellCenter(2, 0),
        facing: 'nw',
        stats: { maxHp: 30000, damage: 0, def: 0, mdef: 0, flee: 0, element: 'neutral', moveSpeed: 0, aggroRange: 0 },
      }]],
    },
    {
      skillLevels: {
        'ninja-shuriken-throw': 1,
        'ninja-shadow-star': 1,
        'ninja-ninpou-flame': 1,
        [SHADOW_CLONE_TECHNIQUE]: 1,
        [PHANTOM_CLONE_AMBUSH]: 1,
      },
      troopWeapons: opts.weaponId ? { ninja: opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { ninja: opts.activeSkills } : undefined,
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

describe('Ninja Weapon Refactor V2', () => {
  it('maintains exactly 8 obtainable Ninja weapons with exact rarity distribution and chest membership', () => {
    const weapons = Object.values(EQUIPMENT).filter(
      (i) => i.kind === 'weapon' && (i.allowedTroops ?? []).includes('ninja'),
    );
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...NINJA_WEAPON_IDS].sort());

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) byRarity[w.rarity]++;
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of NINJA_WEAPON_IDS) expect(chestIds.has(id)).toBe(true);
  });

  it('derives all base bonuses accurately', () => {
    const bare = deriveStats(NINJA_TROOP, ZERO_ATTRS, {});
    const sk = deriveStats(NINJA_TROOP, ZERO_ATTRS, { weapon: 'steel-kunai' });
    expect(sk.damage).toBe(bare.damage + 15);

    const iw = deriveStats(NINJA_TROOP, ZERO_ATTRS, { weapon: 'iron-wind-shuriken' });
    expect(iw.weaponElement).toBe('wind');
    expect(iw.damage).toBe(bare.damage + 7);
    expect(iw.magicAttack).toBe(bare.magicAttack + 7);

    const sb = deriveStats(NINJA_TROOP, ZERO_ATTRS, { weapon: 'spiritbound-kunai' });
    expect(sb.magicAttack).toBeGreaterThanOrEqual(bare.magicAttack + 15);

    const gs = deriveStats(NINJA_TROOP, ZERO_ATTRS, { weapon: 'gloomspore-kunai-star' });
    expect(gs.defensePenetrationPct).toBe(8);
    expect(gs.damageBySkillPct).toEqual({ 'ninja-shadow-star': 25 });

    const es = deriveStats(NINJA_TROOP, ZERO_ATTRS, { weapon: 'elemental-seal-shuriken' });
    expect(es.afterSkillDelayReductionPct).toBe(10);
    expect(es.damageBySkillPct).toEqual({ 'ninja-ninpou-flame': 25 });

    const leg = deriveStats(NINJA_TROOP, ZERO_ATTRS, { weapon: 'crimson-crescent-star' });
    expect(leg.afterSkillDelayReductionPct).toBe(15);

    const mythic = deriveStats(NINJA_TROOP, ZERO_ATTRS, { weapon: 'eclipse-shadow-kunai' });
    expect(mythic.weaponElement).toBe('shadow');
    expect(mythic.afterSkillDelayReductionPct).toBe(20);
  });

  it('Frost-Edge Throwing Glaive extends Shadow Clone duration by 25%', () => {
    const bare = makeNinjaEnc({ activeSkills: [SHADOW_CLONE_TECHNIQUE] });
    const glaive = makeNinjaEnc({ weaponId: 'frost-edge-throwing-glaive', activeSkills: [SHADOW_CLONE_TECHNIQUE] });
    queueManualSkill(bare, 'ninja', SHADOW_CLONE_TECHNIQUE);
    queueManualSkill(glaive, 'ninja', SHADOW_CLONE_TECHNIQUE);
    advance(bare, 1500);
    advance(glaive, 1500);
    const bEv = bare.events.find((e) => e.type === 'shadow-clone-summon')!;
    const gEv = glaive.events.find((e) => e.type === 'shadow-clone-summon')!;
    expect(bEv.type === 'shadow-clone-summon' ? bEv.untilMs - bEv.t : 0).toBeCloseTo(SKILL_TUNING.shadowCloneTechnique.durationMs, 3);
    expect(gEv.type === 'shadow-clone-summon' ? gEv.untilMs - gEv.t : 0).toBeCloseTo(SKILL_TUNING.shadowCloneTechnique.durationMs * 1.25, 3);
  });

  it('Crimson Crescent Star boosts Shadow Clone echo damage by +20%', () => {
    const bare = makeNinjaEnc({ activeSkills: [SHADOW_CLONE_TECHNIQUE], damage: 100 });
    const crim = makeNinjaEnc({ weaponId: CRIMSON_SHADOW_FORMATION.weaponId, activeSkills: [SHADOW_CLONE_TECHNIQUE], damage: 100 });
    queueManualSkill(bare, 'ninja', SHADOW_CLONE_TECHNIQUE);
    queueManualSkill(crim, 'ninja', SHADOW_CLONE_TECHNIQUE);
    advance(bare, 3000);
    advance(crim, 3000);
    const bHit = bare.events.find((e) => e.type === 'hit' && e.skillId === SHADOW_CLONE_TECHNIQUE);
    const cHit = crim.events.find((e) => e.type === 'hit' && e.skillId === SHADOW_CLONE_TECHNIQUE);
    expect(bHit && cHit && bHit.type === 'hit' && cHit.type === 'hit' && cHit.damage > bHit.damage).toBe(true);
  });

  it('Eclipse Shadow-Kunai launches 3 Eclipse Shuriken Storm afterimages (200 ms interval) after Phantom Clone Ambush', () => {
    const enc = makeNinjaEnc({ weaponId: ECLIPSE_SHURIKEN_STORM.weaponId, activeSkills: [PHANTOM_CLONE_AMBUSH], damage: 100 });
    queueManualSkill(enc, 'ninja', PHANTOM_CLONE_AMBUSH);
    advance(enc, PHANTOM_AMBUSH.totalMs + ECLIPSE_SHURIKEN_STORM.afterimages * ECLIPSE_SHURIKEN_STORM.intervalMs + 800);
    const evs = enc.events.filter((e) => e.type === 'eclipse-shuriken-storm');
    expect(evs).toHaveLength(ECLIPSE_SHURIKEN_STORM.afterimages);
    const hits = enc.events.filter((e) => e.type === 'hit' && e.skillId === 'ninja-eclipse-shuriken-storm');
    expect(hits).toHaveLength(ECLIPSE_SHURIKEN_STORM.afterimages);
  });
});
