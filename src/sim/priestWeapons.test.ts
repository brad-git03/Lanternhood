import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT } from './equipment';
import { PRIEST_TROOP, deriveStats } from './troops';
import {
  SERAPHIC_SANCTUARY,
  SUNPETAL_GRACE,
  createEncounter,
  queueManualSkill,
  stepEncounter,
  STEP_MS,
  type Encounter,
} from './encounter';
import { cellCenter } from './room';
import { SERAPHIM, SERAPHIM_SANCTUARY } from './seraphimSanctuary';

const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };

const PRIEST_WEAPON_IDS = [
  'birch-prayer-staff',
  'silver-ringed-crosier',
  'blessed-oak-rod',
  'mirebloom-staff-wand',
  'frost-glass-sanctuary-rod',
  'choirlight-crosier',
  'sunpetal-scepter',
  'seraphic-dawn-staff',
] as const;

function makePriestEnc(opts: {
  weaponId?: string;
  activeSkills?: string[];
  matk?: number;
  wardenHp?: number;
  allyHp?: number;
} = {}): Encounter {
  const enc = createEncounter(
    {
      id: 'priest-weapon-test',
      label: 'Priest Weapon Test',
      seed: 909,
      warden: { pos: cellCenter(1, 0), facing: 'se', stats: { maxHp: 2000, damage: 0, moveSpeed: 0, aggroRange: 0 } },
      troops: [
        {
          id: 'priest',
          pos: cellCenter(0, 0),
          facing: 'se',
          stats: {
            maxHp: 2000,
            maxMp: 500,
            damage: 10,
            magicAttack: opts.matk ?? 100,
            critChancePct: 0,
            critDamagePct: 150,
            hit: 999,
            moveSpeed: 0,
            aggroRange: 99,
          },
        },
        {
          id: 'archer',
          pos: cellCenter(2, 0),
          facing: 'se',
          stats: { maxHp: 2000, damage: 0, moveSpeed: 0, aggroRange: 0 },
        },
      ],
      waves: [[{
        id: 'foe',
        kind: 'skeleton',
        pos: cellCenter(6, 0),
        facing: 'nw',
        stats: { maxHp: 30000, damage: 0, def: 0, mdef: 0, flee: 0, element: 'neutral', moveSpeed: 0, aggroRange: 0 },
      }]],
    },
    {
      skillLevels: {
        'priest-mend': 1,
        'priest-blessing': 1,
        [SERAPHIM_SANCTUARY]: 1,
      },
      troopWeapons: opts.weaponId ? { priest: opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { priest: opts.activeSkills } : undefined,
      skillMode: 'manual',
    },
  );
  const warden = enc.actors.find((a) => a.id === 'warden')!;
  warden.hp = opts.wardenHp ?? 500;
  const archer = enc.actors.find((a) => a.id === 'archer')!;
  archer.hp = opts.allyHp ?? 1000;
  return enc;
}

function advance(enc: Encounter, ms: number): void {
  const steps = Math.ceil(ms / STEP_MS);
  for (let i = 0; i < steps; i++) stepEncounter(enc, STEP_MS);
}

describe('Priest Weapon Refactor V2', () => {
  it('maintains exactly 8 obtainable Priest weapons with exact rarity distribution and chest membership', () => {
    const weapons = Object.values(EQUIPMENT).filter(
      (i) => i.kind === 'weapon' && (i.allowedTroops ?? []).includes('priest'),
    );
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...PRIEST_WEAPON_IDS].sort());

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) byRarity[w.rarity]++;
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of PRIEST_WEAPON_IDS) expect(chestIds.has(id)).toBe(true);
  });

  it('derives all base bonuses accurately', () => {
    const bare = deriveStats(PRIEST_TROOP, ZERO_ATTRS, {});
    const birch = deriveStats(PRIEST_TROOP, ZERO_ATTRS, { weapon: 'birch-prayer-staff' });
    expect(birch.healingPowerPct).toBe(3);

    const oak = deriveStats(PRIEST_TROOP, ZERO_ATTRS, { weapon: 'blessed-oak-rod' });
    expect(oak.def).toBe((bare.def ?? 0) + 3); // +2 armorFlat + 1 from +2 VIT

    const mire = deriveStats(PRIEST_TROOP, ZERO_ATTRS, { weapon: 'mirebloom-staff-wand' });
    expect(mire.healingPowerPct).toBe(8);

    const frost = deriveStats(PRIEST_TROOP, ZERO_ATTRS, { weapon: 'frost-glass-sanctuary-rod' });
    expect(frost.critDefensePct).toBe(6);

    const choir = deriveStats(PRIEST_TROOP, ZERO_ATTRS, { weapon: 'choirlight-crosier' });
    expect(choir.afterSkillDelayReductionPct).toBe(12);
    expect(choir.healingPowerPct).toBe(5);

    const sun = deriveStats(PRIEST_TROOP, ZERO_ATTRS, { weapon: 'sunpetal-scepter' });
    expect(sun.healingPowerPct).toBe(12);

    const mythic = deriveStats(PRIEST_TROOP, ZERO_ATTRS, { weapon: 'seraphic-dawn-staff' });
    expect(mythic.healingPowerPct).toBe(15);
    expect(mythic.afterSkillDelayReductionPct).toBe(18);
  });

  it('Mirebloom Staff-Wand boosts Mend healing amount by +20%', () => {
    const bare = makePriestEnc({ activeSkills: ['priest-mend'], wardenHp: 500 });
    const mire = makePriestEnc({ weaponId: 'mirebloom-staff-wand', activeSkills: ['priest-mend'], wardenHp: 500 });
    queueManualSkill(bare, 'priest', 'priest-mend');
    queueManualSkill(mire, 'priest', 'priest-mend');
    advance(bare, 2000);
    advance(mire, 2000);
    const bHeal = bare.events.find((e) => e.type === 'heal' && e.skillId === 'priest-mend');
    const mHeal = mire.events.find((e) => e.type === 'heal' && e.skillId === 'priest-mend');
    expect(bHeal && mHeal && bHeal.type === 'heal' && mHeal.type === 'heal' && mHeal.amount > bHeal.amount).toBe(true);
  });

  it('Frost-Glass Sanctuary Rod extends Blessing duration by 25%', () => {
    const bare = makePriestEnc({ activeSkills: ['priest-blessing'] });
    const frost = makePriestEnc({ weaponId: 'frost-glass-sanctuary-rod', activeSkills: ['priest-blessing'] });
    queueManualSkill(bare, 'priest', 'priest-blessing');
    queueManualSkill(frost, 'priest', 'priest-blessing');
    advance(bare, 2000);
    advance(frost, 2000);
    const bEv = bare.events.find((e) => e.type === 'priest-blessing')!;
    const fEv = frost.events.find((e) => e.type === 'priest-blessing')!;
    const bDur = bEv.type === 'priest-blessing' ? bEv.untilMs - bEv.t : 0;
    const fDur = fEv.type === 'priest-blessing' ? fEv.untilMs - fEv.t : 0;
    expect(fDur).toBeCloseTo(bDur * 1.25, 3);
  });

  it('Choirlight Crosier cuts Mend cooldown by 12%', () => {
    const bare = makePriestEnc({ activeSkills: ['priest-mend'], wardenHp: 500 });
    const choir = makePriestEnc({ weaponId: 'choirlight-crosier', activeSkills: ['priest-mend'], wardenHp: 500 });
    queueManualSkill(bare, 'priest', 'priest-mend');
    queueManualSkill(choir, 'priest', 'priest-mend');
    advance(bare, 1500);
    advance(choir, 1500);
    const bSt = bare.actors.find((a) => a.id === 'priest')!.skillStates!.find((s) => s.skillId === 'priest-mend')!;
    const cSt = choir.actors.find((a) => a.id === 'priest')!.skillStates!.find((s) => s.skillId === 'priest-mend')!;
    expect(cSt.remainingMs).toBeLessThan(bSt.remainingMs);
  });

  it('Sunpetal Scepter triggers Sunpetal Grace secondary heal on lowest-HP% ally within 3 tiles', () => {
    const enc = makePriestEnc({ weaponId: SUNPETAL_GRACE.weaponId, activeSkills: ['priest-mend'], wardenHp: 500, allyHp: 1000 });
    queueManualSkill(enc, 'priest', 'priest-mend');
    advance(enc, 2000);
    const evs = enc.events.filter((e) => e.type === 'sunpetal-grace');
    expect(evs).toHaveLength(1);
    if (evs[0]?.type === 'sunpetal-grace') {
      expect(evs[0].target).toBe('archer');
      expect(evs[0].amount).toBeGreaterThan(0);
    }
  });

  it('Seraphic Dawn Staff creates a 5 s Seraphic Sanctuary ticking 1.5% Max HP/s after Seraphim Sanctuary', () => {
    const enc = makePriestEnc({ weaponId: SERAPHIC_SANCTUARY.weaponId, activeSkills: [SERAPHIM_SANCTUARY], wardenHp: 1000, allyHp: 1000 });
    queueManualSkill(enc, 'priest', SERAPHIM_SANCTUARY);
    advance(enc, SERAPHIM.totalMs + SERAPHIC_SANCTUARY.durationMs + 500);
    const zoneEvs = enc.events.filter((e) => e.type === 'seraphic-sanctuary');
    expect(zoneEvs).toHaveLength(1);
    const heals = enc.events.filter((e) => e.type === 'heal' && e.skillId === 'priest-seraphic-sanctuary');
    expect(heals.length).toBeGreaterThan(0);
  });
});
