import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT } from './equipment';
import { FENCER_TROOP, deriveStats } from './troops';
import {
  GLACIAL_RIPOSTE,
  THOUSANDFOLD_EXECUTION,
  createEncounter,
  queueManualSkill,
  stepEncounter,
  STEP_MS,
  type Encounter,
} from './encounter';
import { cellCenter } from './room';
import { STARPOINT, STARPOINT_CONSTELLATION } from './starpointConstellation';

const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };

const FENCER_WEAPON_IDS = [
  'practice-foil',
  'silvered-smallsword',
  'ironpiercer-estoc',
  'duelists-swept-rapier',
  'windthread-foil',
  'sunscar-estoc',
  'rimefrost-epee',
  'thousandfold-starpoint',
] as const;

function makeFencerEnc(opts: {
  weaponId?: string;
  activeSkills?: string[];
  fencerDamage?: number;
} = {}): Encounter {
  const enc = createEncounter(
    {
      id: 'fencer-weapon-test',
      label: 'Fencer Weapon Test',
      seed: 404,
      warden: { pos: cellCenter(-8, 0), facing: 'se', stats: { maxHp: 2000, damage: 0, moveSpeed: 0, aggroRange: 0 } },
      troops: [{
        id: 'fencer',
        pos: cellCenter(0, 0),
        facing: 'se',
        stats: {
          maxHp: 2000,
          maxMp: 500,
          damage: opts.fencerDamage ?? 100,
          critChancePct: 0,
          critDamagePct: 150,
          hit: 999,
          moveSpeed: 0,
          aggroRange: 99,
        },
      }],
      waves: [[{
        id: 'foe',
        kind: 'skeleton',
        pos: cellCenter(1, 0),
        facing: 'nw',
        stats: { maxHp: 20000, damage: 0, def: 0, flee: 0, element: 'neutral', moveSpeed: 0, aggroRange: 0 },
      }]],
    },
    {
      skillLevels: {
        'fencer-riposte': 1,
        'fencer-piercing-lunge': 1,
        [STARPOINT_CONSTELLATION]: 1,
      },
      troopWeapons: opts.weaponId ? { fencer: opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { fencer: opts.activeSkills } : undefined,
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

describe('Fencer Weapon Refactor V2', () => {
  it('maintains exactly 8 obtainable Fencer weapons with exact rarity distribution and chest membership', () => {
    const weapons = Object.values(EQUIPMENT).filter(
      (i) => i.kind === 'weapon' && (i.allowedTroops ?? []).includes('fencer'),
    );
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...FENCER_WEAPON_IDS].sort());

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) byRarity[w.rarity]++;
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of FENCER_WEAPON_IDS) expect(chestIds.has(id)).toBe(true);
  });

  it('derives all base bonuses accurately', () => {
    const bare = deriveStats(FENCER_TROOP, ZERO_ATTRS, {});
    const foil = deriveStats(FENCER_TROOP, ZERO_ATTRS, { weapon: 'practice-foil' });
    expect(foil.damage).toBe(bare.damage + 12);
    expect(foil.attackSpeedPct).toBeGreaterThan(bare.attackSpeedPct + 8);

    const small = deriveStats(FENCER_TROOP, ZERO_ATTRS, { weapon: 'silvered-smallsword' });
    expect(small.critChancePct).toBe(bare.critChancePct + 5);
    expect(small.critDamagePct).toBe(bare.critDamagePct + 10);

    const iron = deriveStats(FENCER_TROOP, ZERO_ATTRS, { weapon: 'ironpiercer-estoc' });
    expect(iron.damage).toBe(bare.damage + 15);
    expect(iron.defensePenetrationPct).toBe(4);

    const duelist = deriveStats(FENCER_TROOP, ZERO_ATTRS, { weapon: 'duelists-swept-rapier' });
    expect(duelist.critDamagePct).toBe(bare.critDamagePct + 22);
    expect(duelist.damageBySkillPct).toEqual({ 'fencer-riposte': 25 });

    const wind = deriveStats(FENCER_TROOP, ZERO_ATTRS, { weapon: 'windthread-foil' });
    expect(wind.afterSkillDelayReductionPct).toBe(12);

    const sun = deriveStats(FENCER_TROOP, ZERO_ATTRS, { weapon: 'sunscar-estoc' });
    expect(sun.weaponElement).toBe('fire');
    expect(sun.defensePenetrationPct).toBe(12);
    expect(sun.damageVsBossPct).toBe(8);

    const rime = deriveStats(FENCER_TROOP, ZERO_ATTRS, { weapon: 'rimefrost-epee' });
    expect(rime.weaponElement).toBe('water');
    expect(rime.defensePenetrationPct).toBe(15);

    const mythic = deriveStats(FENCER_TROOP, ZERO_ATTRS, { weapon: 'thousandfold-starpoint' });
    expect(mythic.defensePenetrationPct).toBe(20);
    expect(mythic.afterSkillDelayReductionPct).toBe(15);
  });

  it('Windthread Foil cuts Piercing Lunge cooldown by 12%', () => {
    const bare = makeFencerEnc({ activeSkills: ['fencer-piercing-lunge'] });
    const wind = makeFencerEnc({ weaponId: 'windthread-foil', activeSkills: ['fencer-piercing-lunge'] });
    queueManualSkill(bare, 'fencer', 'fencer-piercing-lunge');
    queueManualSkill(wind, 'fencer', 'fencer-piercing-lunge');
    advance(bare, 1000);
    advance(wind, 1000);
    const bSt = bare.actors.find((a) => a.id === 'fencer')!.skillStates!.find((s) => s.skillId === 'fencer-piercing-lunge')!;
    const wSt = wind.actors.find((a) => a.id === 'fencer')!.skillStates!.find((s) => s.skillId === 'fencer-piercing-lunge')!;
    expect(wSt.remainingMs).toBeLessThan(bSt.remainingMs);
  });

  it('Thousandfold Starpoint performs 3 Thousandfold Execution thrusts (200ms interval) for 15% Ultimate base coeff', () => {
    const enc = makeFencerEnc({
      weaponId: THOUSANDFOLD_EXECUTION.weaponId,
      activeSkills: [STARPOINT_CONSTELLATION],
      fencerDamage: 100,
    });
    queueManualSkill(enc, 'fencer', STARPOINT_CONSTELLATION);
    advance(enc, STARPOINT.detonationMs + THOUSANDFOLD_EXECUTION.hits * THOUSANDFOLD_EXECUTION.intervalMs + 800);
    const thrusts = enc.events.filter((e) => e.type === 'hit' && e.skillId === 'fencer-thousandfold-execution');
    expect(thrusts).toHaveLength(THOUSANDFOLD_EXECUTION.hits);
    for (const th of thrusts) {
      if (th.type === 'hit') {
        expect(th.damage).toBe(Math.round(100 * STARPOINT.totalAtk * THOUSANDFOLD_EXECUTION.baseCoefPct));
      }
    }
    expect(GLACIAL_RIPOSTE.icdMs).toBe(2000);
  });
});
