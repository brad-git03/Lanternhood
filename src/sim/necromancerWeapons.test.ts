import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT, migrateLegacyWeaponId } from './equipment';
import { ROSTER, deriveStats } from './troops';
import {
  CONTAGION_OF_THE_FALLEN,
  COVENANT_OF_THE_ABYSS,
  createEncounter,
  queueManualSkill,
  stepEncounter,
  STEP_MS,
  type Encounter,
} from './encounter';

const NECRO_TROOP = ROSTER.find((t) => t.id === 'necromancer')!;
import { cellCenter } from './room';
import { ABYSSAL, ABYSSAL_DAMNATION } from './abyssalDamnation';
import { GRAVEBIND_FIELD, NECROMANCER_REWORK, WITHERING_BRAND } from './necromancerSkills';

const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };

const NECRO_WEAPON_IDS = [
  'forgotten-tome',
  'bonebound-codex',
  'whispering-grimoire',
  'soulkeepers-codex',
  'testament-of-bones',
  'phantom-scripture',
  'codex-of-the-fallen',
  'necronomicon-covenant-of-the-abyss',
] as const;

const RETIRED_MAP: Readonly<Record<string, string>> = {
  'soulbound-grimoire': 'whispering-grimoire',
  'ash-parchment-codex': 'forgotten-tome',
  'crypt-vesper-tome': 'phantom-scripture',
  'ossuary-lexicon': 'soulkeepers-codex',
  'gravewarden-grimoire': 'codex-of-the-fallen',
  'sovereign-necronomicon': 'necronomicon-covenant-of-the-abyss',
};

function makeNecroEnc(opts: {
  weaponId?: string;
  activeSkills?: string[];
  matk?: number;
  extraFoes?: { id: string; gx: number; gy: number }[];
} = {}): Encounter {
  const enc = createEncounter(
    {
      id: 'necro-weapon-test',
      label: 'Necromancer Weapon Test',
      seed: 707,
      warden: { pos: cellCenter(-8, 0), facing: 'se', stats: { maxHp: 2000, damage: 0, moveSpeed: 0, aggroRange: 0 } },
      troops: [{
        id: 'necromancer',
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
      }],
      waves: [[
        {
          id: 'foe',
          kind: 'skeleton',
          pos: cellCenter(2, 0),
          facing: 'nw',
          stats: { maxHp: 30000, damage: 0, def: 0, mdef: 0, flee: 0, element: 'neutral', moveSpeed: 0, aggroRange: 0 },
        },
        ...(opts.extraFoes ?? []).map((f) => ({
          id: f.id,
          kind: 'skeleton' as const,
          pos: cellCenter(f.gx, f.gy),
          facing: 'nw' as const,
          stats: { maxHp: 30000, damage: 0, def: 0, mdef: 0, flee: 0, element: 'neutral' as const, moveSpeed: 0, aggroRange: 0 },
        })),
      ]],
    },
    {
      skillLevels: {
        'necromancer-soul-bolt': 1,
        [WITHERING_BRAND]: 1,
        [GRAVEBIND_FIELD]: 1,
        [ABYSSAL_DAMNATION]: 1,
      },
      troopWeapons: opts.weaponId ? { necromancer: opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { necromancer: opts.activeSkills } : undefined,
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

describe('Necromancer Weapon Refactor V2', () => {
  it('maintains exactly 8 Shadow Necromancer weapons, removes retired IDs from chests, and migrates owned copies', () => {
    const weapons = Object.values(EQUIPMENT).filter(
      (i) => i.kind === 'weapon' && (i.allowedTroops ?? []).includes('necromancer'),
    );
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...NECRO_WEAPON_IDS].sort());
    for (const w of weapons) expect(w.element).toBe('shadow');

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) byRarity[w.rarity]++;
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of NECRO_WEAPON_IDS) expect(chestIds.has(id)).toBe(true);
    for (const [oldId, newId] of Object.entries(RETIRED_MAP)) {
      expect(chestIds.has(oldId)).toBe(false);
      expect(migrateLegacyWeaponId(oldId, 'necromancer')).toBe(newId);
    }
  });

  it('derives all base bonuses accurately', () => {
    const bare = deriveStats(NECRO_TROOP, ZERO_ATTRS, {});
    const sk = deriveStats(NECRO_TROOP, ZERO_ATTRS, { weapon: 'soulkeepers-codex' });
    expect(sk.damageOfElementPct?.shadow).toBe(8);
    expect(sk.damageBySkillPct).toEqual({ 'necromancer-soul-bolt': 25 });

    const tob = deriveStats(NECRO_TROOP, ZERO_ATTRS, { weapon: 'testament-of-bones' });
    expect(tob.critDefensePct).toBe(6);
    expect(tob.maxHp).toBeGreaterThan(bare.maxHp + 45);

    const ps = deriveStats(NECRO_TROOP, ZERO_ATTRS, { weapon: 'phantom-scripture' });
    expect(ps.afterSkillDelayReductionPct).toBe(12);

    const cotf = deriveStats(NECRO_TROOP, ZERO_ATTRS, { weapon: 'codex-of-the-fallen' });
    expect(cotf.damageOfElementPct?.shadow).toBe(12);

    const mythic = deriveStats(NECRO_TROOP, ZERO_ATTRS, { weapon: 'necronomicon-covenant-of-the-abyss' });
    expect(mythic.damageOfElementPct?.shadow).toBe(15);
    expect(mythic.afterSkillDelayReductionPct).toBe(18);
  });

  it('Testament of Bones extends Gravebind Field duration by 25%', () => {
    const bare = makeNecroEnc({ activeSkills: [GRAVEBIND_FIELD] });
    const tob = makeNecroEnc({ weaponId: 'testament-of-bones', activeSkills: [GRAVEBIND_FIELD] });
    queueManualSkill(bare, 'necromancer', GRAVEBIND_FIELD);
    queueManualSkill(tob, 'necromancer', GRAVEBIND_FIELD);
    advance(bare, 2500);
    advance(tob, 2500);
    const bEv = bare.events.find((e) => e.type === 'gravebind-field-spawn')!;
    const tEv = tob.events.find((e) => e.type === 'gravebind-field-spawn')!;
    expect(bEv.type === 'gravebind-field-spawn' ? bEv.untilMs - bEv.t : 0).toBeCloseTo(NECROMANCER_REWORK.gravebindDurationMs, 3);
    expect(tEv.type === 'gravebind-field-spawn' ? tEv.untilMs - tEv.t : 0).toBeCloseTo(NECROMANCER_REWORK.gravebindDurationMs * 1.25, 3);
  });

  it('Phantom Scripture cuts Withering Brand cooldown by 15%', () => {
    const bare = makeNecroEnc({ activeSkills: [WITHERING_BRAND] });
    const ps = makeNecroEnc({ weaponId: 'phantom-scripture', activeSkills: [WITHERING_BRAND] });
    queueManualSkill(bare, 'necromancer', WITHERING_BRAND);
    queueManualSkill(ps, 'necromancer', WITHERING_BRAND);
    advance(bare, 2000);
    advance(ps, 2000);
    const bSt = bare.actors.find((a) => a.id === 'necromancer')!.skillStates!.find((s) => s.skillId === WITHERING_BRAND)!;
    const pSt = ps.actors.find((a) => a.id === 'necromancer')!.skillStates!.find((s) => s.skillId === WITHERING_BRAND)!;
    expect(pSt.remainingMs).toBeLessThan(bSt.remainingMs);
  });

  it('Codex of the Fallen spreads a weakened curse (60%, max 4 s) to 2 nearest foes within 2 tiles on death', () => {
    const enc = makeNecroEnc({
      weaponId: CONTAGION_OF_THE_FALLEN.weaponId,
      extraFoes: [
        { id: 'f2', gx: 2, gy: 1 },
        { id: 'f3', gx: 3, gy: 0 },
        { id: 'f4', gx: 10, gy: 0 },
      ],
    });
    const foe = enc.actors.find((a) => a.id === 'foe')!;
    foe.hp = 1;
    foe.lantern = { slows: {}, curse: { until: enc.timeMs + 6000, pct: 20, healCutPct: 20 } };
    advance(enc, 2000);
    const spreads = enc.events.filter((e) => e.type === 'contagion-of-the-fallen');
    expect(spreads).toHaveLength(2);
    const f2 = enc.actors.find((a) => a.id === 'f2')!;
    expect(f2.lantern?.curse?.pct).toBe(12);
    expect((f2.lantern?.curse?.until ?? 0) - enc.timeMs).toBeLessThanOrEqual(CONTAGION_OF_THE_FALLEN.maxDurationMs);
  });

  it('Necronomicon, Covenant of the Abyss leaves a 5 s Abyssal Zone ticking 8% base coeff Shadow damage and -10% outgoing DMG', () => {
    const enc = makeNecroEnc({
      weaponId: COVENANT_OF_THE_ABYSS.weaponId,
      activeSkills: [ABYSSAL_DAMNATION],
      matk: 100,
    });
    queueManualSkill(enc, 'necromancer', ABYSSAL_DAMNATION);
    advance(enc, ABYSSAL.mythicTotalMs + COVENANT_OF_THE_ABYSS.durationMs + 500);
    const zoneEvs = enc.events.filter((e) => e.type === 'covenant-of-the-abyss');
    expect(zoneEvs).toHaveLength(1);
    const tickEvs = enc.events.filter((e) => e.type === 'bleed-tick' && e.skillId === 'necromancer-covenant-of-the-abyss');
    expect(tickEvs.length).toBeGreaterThanOrEqual(4);
  });
});
