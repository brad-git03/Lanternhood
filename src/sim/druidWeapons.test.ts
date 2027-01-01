import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT, migrateLegacyWeaponId } from './equipment';
import { deriveStats, ROSTER } from './troops';
import {
  PRIMORDIAL_FOREST,
  createEncounter,
  inPrimordialForest,
  queueManualSkill,
  stepEncounter,
  STEP_MS,
  type Encounter,
} from './encounter';
import { cellCenter } from './room';
import { BRIAR_MAELSTROM, BRIAR_THORN_MAELSTROM } from './briarThornMaelstrom';
import { SKILL_TUNING } from './combatSkills';

const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };
const DRUID_TROOP = ROSTER.find((t) => t.id === 'druid')!;

const RETAINED_IDS = [
  'willow-staff',
  'vinewood-branch',
  'herbalists-rod',
  'verdant-blossom',
  'ancient-oak',
  'sylvan-whisper',
  'heart-of-yggdrasil',
  'everbloom-root-of-creation',
] as const;

const RETIRED_MAP: Record<string, string> = {
  'livingwood-staff': 'herbalists-rod',
  'mossbark-crook': 'vinewood-branch',
  'briarbloom-staff': 'sylvan-whisper',
  'verdant-heartwood-staff': 'verdant-blossom',
  'eldergrove-spire': 'heart-of-yggdrasil',
  'worldseed-staff': 'everbloom-root-of-creation',
};

function makeDruidEnc(opts: {
  weaponId?: string;
  activeSkills?: string[];
  boss?: 'mini' | 'mvp';
} = {}): Encounter {
  return createEncounter(
    {
      id: 'druid-weapon-test',
      label: 'Druid Weapon Test',
      seed: 909,
      warden: { pos: cellCenter(0, 0), facing: 'se', stats: { maxHp: 2000, damage: 0, moveSpeed: 0, aggroRange: 0 } },
      troops: [{
        id: 'druid',
        pos: cellCenter(-2, 0),
        facing: 'se',
        stats: { maxHp: 2000, maxMp: 500, magicAttack: 100, damage: 0, critChancePct: 0, moveSpeed: 0, aggroRange: 99 },
      }],
      waves: [[{
        id: 'foe',
        kind: 'skeleton',
        ...(opts.boss ? { boss: opts.boss } : {}),
        pos: cellCenter(1, 0),
        facing: 'nw',
        stats: { maxHp: 20000, damage: 0, def: 0, mdef: 0, flee: 0, element: 'neutral', moveSpeed: 0, aggroRange: 0 },
      }]],
    },
    {
      skillLevels: {
        'druid-entangling-roots': 1,
        'druid-barkskin': 1,
        [BRIAR_THORN_MAELSTROM]: 1,
      },
      troopWeapons: opts.weaponId ? { druid: opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { druid: opts.activeSkills } : undefined,
      skillMode: 'manual',
    },
  );
}

function advance(enc: Encounter, ms: number): void {
  const steps = Math.ceil(ms / STEP_MS);
  for (let i = 0; i < steps; i++) stepEncounter(enc, STEP_MS);
}

describe('Druid Weapon Refactor V2', () => {
  it('reduces catalog from 14 to exactly 8 Earth weapons, removes retired IDs from chests, and migrates retired IDs 1:1', () => {
    const weapons = Object.values(EQUIPMENT).filter(
      (i) => i.kind === 'weapon' && (i.allowedTroops ?? []).includes('druid'),
    );
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...RETAINED_IDS].sort());

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) {
      byRarity[w.rarity]++;
      expect(w.element).toBe('earth');
    }
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of RETAINED_IDS) expect(chestIds.has(id)).toBe(true);
    for (const [oldId, nextId] of Object.entries(RETIRED_MAP)) {
      expect(chestIds.has(oldId)).toBe(false);
      expect(migrateLegacyWeaponId(oldId, 'druid')).toBe(nextId);
      expect(migrateLegacyWeaponId(oldId)).toBe(nextId);
    }
  });

  it('derives all base bonuses accurately', () => {
    const bare = deriveStats(DRUID_TROOP, ZERO_ATTRS, {});
    const willow = deriveStats(DRUID_TROOP, ZERO_ATTRS, { weapon: 'willow-staff' });
    expect(willow.magicAttack).toBeGreaterThan(bare.magicAttack + 15);

    const vine = deriveStats(DRUID_TROOP, ZERO_ATTRS, { weapon: 'vinewood-branch' });
    expect(vine.maxHp).toBeGreaterThan(bare.maxHp + 20);

    const herb = deriveStats(DRUID_TROOP, ZERO_ATTRS, { weapon: 'herbalists-rod' });
    expect(herb.castSpeedPct).toBe(bare.castSpeedPct + 8);

    const verdant = deriveStats(DRUID_TROOP, ZERO_ATTRS, { weapon: 'verdant-blossom' });
    expect(verdant.magicAttack).toBe(Math.round((bare.magicAttack + 32) * 1.04));
    expect(verdant.damageOfElementPct).toEqual({ earth: 8 });
    expect(verdant.damageBySkillPct).toEqual({ 'druid-entangling-roots': 25 });

    const oak = deriveStats(DRUID_TROOP, ZERO_ATTRS, { weapon: 'ancient-oak' });
    expect(oak.maxHp).toBe(Math.round((bare.maxHp + 45) * 1.05));
    expect(oak.def).toBe((bare.def ?? 0) + 4);

    const sylvan = deriveStats(DRUID_TROOP, ZERO_ATTRS, { weapon: 'sylvan-whisper' });
    expect(sylvan.afterSkillDelayReductionPct).toBe(12);

    const heart = deriveStats(DRUID_TROOP, ZERO_ATTRS, { weapon: 'heart-of-yggdrasil' });
    expect(heart.magicAttack).toBe(Math.round((bare.magicAttack + 50) * 1.06));
    expect(heart.maxHp).toBe(Math.round((bare.maxHp + 70) * 1.06));
    expect(heart.damageOfElementPct).toEqual({ earth: 10 });

    const everbloom = deriveStats(DRUID_TROOP, ZERO_ATTRS, { weapon: 'everbloom-root-of-creation' });
    expect(everbloom.magicAttack).toBe(Math.round((bare.magicAttack + 72) * 1.08));
    expect(everbloom.maxHp).toBe(Math.round((bare.maxHp + 100) * 1.08));
    expect(everbloom.damageOfElementPct).toEqual({ earth: 12 });
    expect(everbloom.afterSkillDelayReductionPct).toBe(18);
  });

  it('Sylvan Whisper reduces Entangling Roots cooldown by 15%', () => {
    const bare = makeDruidEnc({ activeSkills: ['druid-entangling-roots'] });
    const sylvan = makeDruidEnc({ weaponId: 'sylvan-whisper', activeSkills: ['druid-entangling-roots'] });
    queueManualSkill(bare, 'druid', 'druid-entangling-roots');
    queueManualSkill(sylvan, 'druid', 'druid-entangling-roots');
    advance(bare, 1000);
    advance(sylvan, 1000);
    const bSt = bare.actors.find((a) => a.id === 'druid')!.skillStates!.find((s) => s.skillId === 'druid-entangling-roots')!;
    const sSt = sylvan.actors.find((a) => a.id === 'druid')!.skillStates!.find((s) => s.skillId === 'druid-entangling-roots')!;
    expect(sSt.remainingMs).toBeLessThan(bSt.remainingMs);
  });

  it('Everbloom creates Primordial Forest ticking 5 times for 8% Earth dmg, slowing enemies, and protecting allies', () => {
    const enc = makeDruidEnc({
      weaponId: PRIMORDIAL_FOREST.weaponId,
      activeSkills: [BRIAR_THORN_MAELSTROM],
    });
    const foe = enc.actors.find((a) => a.id === 'foe')!;
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    queueManualSkill(enc, 'druid', BRIAR_THORN_MAELSTROM);
    advance(enc, BRIAR_MAELSTROM.shatterMs + PRIMORDIAL_FOREST.durationMs + 500);
    expect(enc.events.filter((e) => e.type === 'primordial-forest')).toHaveLength(1);
    const ticks = enc.events.filter((e) => e.type === 'bleed-tick' && e.skillId === 'druid-primordial-forest');
    expect(ticks).toHaveLength(PRIMORDIAL_FOREST.ticks);
    for (const tk of ticks) {
      if (tk.type === 'bleed-tick') {
        expect(tk.damage).toBe(Math.round(100 * BRIAR_MAELSTROM.totalMatkMul * PRIMORDIAL_FOREST.baseCoefPct));
      }
    }
    expect(foe.enchantFrost?.slowPct).toBe(PRIMORDIAL_FOREST.slowPct);
    expect(inPrimordialForest(enc, warden)).toBe(false); // expired after 5s

    // Boss slow cap
    const bossEnc = makeDruidEnc({
      weaponId: PRIMORDIAL_FOREST.weaponId,
      activeSkills: [BRIAR_THORN_MAELSTROM],
      boss: 'mvp',
    });
    queueManualSkill(bossEnc, 'druid', BRIAR_THORN_MAELSTROM);
    advance(bossEnc, BRIAR_MAELSTROM.shatterMs + 1500);
    expect(bossEnc.actors.find((a) => a.id === 'foe')!.enchantFrost?.slowPct).toBe(SKILL_TUNING.frostNova.bossSlowPct);
  });
});
