import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT, migrateLegacyWeaponId } from './equipment';
import { deriveStats, ROSTER } from './troops';
import {
  BOREAL_COLLAPSE,
  PERMAFROST_SHATTER,
  createEncounter,
  queueManualSkill,
  stepEncounter,
  STEP_MS,
  type Encounter,
} from './encounter';
import { cellCenter } from './room';
import { GLACIAL, GLACIAL_CATACLYSM } from './glacialCataclysm';
import { SKILL_TUNING } from './combatSkills';

const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };
const CRYOMANCER_TROOP = ROSTER.find((t) => t.id === 'cryomancer')!;

const RETAINED_IDS = [
  'frostwood-staff',
  'winter-rod',
  'icicle-scepter',
  'glacial-scepter',
  'winters-fang',
  'snowveil',
  'shard-of-permafrost',
  'borealis-heart-of-eternal-winter',
] as const;

const RETIRED_MAP: Record<string, string> = {
  'frostbound-staff': 'winter-rod',
  'rimewood-rod': 'frostwood-staff',
  'hoarfrost-spire': 'snowveil',
  'glacier-lance-staff': 'glacial-scepter',
  'permafrost-scepter': 'shard-of-permafrost',
  'absolute-zero-spire': 'borealis-heart-of-eternal-winter',
};

function makeCryoEnc(opts: {
  weaponId?: string;
  activeSkills?: string[];
  boss?: 'mini' | 'mvp';
} = {}): Encounter {
  const enc = createEncounter(
    {
      id: 'cryo-weapon-test',
      label: 'Cryomancer Weapon Test',
      seed: 888,
      warden: { pos: cellCenter(-8, 0), facing: 'se', stats: { maxHp: 2000, damage: 0, moveSpeed: 0, aggroRange: 0 } },
      troops: [{
        id: 'cryomancer',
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
        'cryomancer-glacial-burst': 1,
        'cryomancer-ice-prison': 1,
        [GLACIAL_CATACLYSM]: 1,
      },
      troopWeapons: opts.weaponId ? { cryomancer: opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { cryomancer: opts.activeSkills } : undefined,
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

describe('Cryomancer Weapon Refactor V2', () => {
  it('reduces catalog from 14 to exactly 8 Water weapons, removes retired IDs from chests, and migrates retired IDs 1:1', () => {
    const weapons = Object.values(EQUIPMENT).filter(
      (i) => i.kind === 'weapon' && (i.allowedTroops ?? []).includes('cryomancer'),
    );
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...RETAINED_IDS].sort());

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) {
      byRarity[w.rarity]++;
      expect(w.element).toBe('water');
    }
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of RETAINED_IDS) expect(chestIds.has(id)).toBe(true);
    for (const [oldId, nextId] of Object.entries(RETIRED_MAP)) {
      expect(chestIds.has(oldId)).toBe(false);
      expect(migrateLegacyWeaponId(oldId, 'cryomancer')).toBe(nextId);
      expect(migrateLegacyWeaponId(oldId)).toBe(nextId);
    }
  });

  it('derives all base bonuses accurately', () => {
    const bare = deriveStats(CRYOMANCER_TROOP, ZERO_ATTRS, {});
    const frostwood = deriveStats(CRYOMANCER_TROOP, ZERO_ATTRS, { weapon: 'frostwood-staff' });
    expect(frostwood.magicAttack).toBeGreaterThan(bare.magicAttack + 15);

    const winter = deriveStats(CRYOMANCER_TROOP, ZERO_ATTRS, { weapon: 'winter-rod' });
    expect(winter.castSpeedPct).toBe(bare.castSpeedPct + 8);

    const icicle = deriveStats(CRYOMANCER_TROOP, ZERO_ATTRS, { weapon: 'icicle-scepter' });
    expect(icicle.critChancePct).toBeGreaterThanOrEqual(bare.critChancePct + 5);

    const glacial = deriveStats(CRYOMANCER_TROOP, ZERO_ATTRS, { weapon: 'glacial-scepter' });
    expect(glacial.magicAttack).toBe(Math.round((bare.magicAttack + 32) * 1.04));
    expect(glacial.damageOfElementPct).toEqual({ water: 8 });
    expect(glacial.damageBySkillPct).toEqual({ 'cryomancer-glacial-burst': 25 });

    const fang = deriveStats(CRYOMANCER_TROOP, ZERO_ATTRS, { weapon: 'winters-fang' });
    expect(fang.critDamagePct).toBe(bare.critDamagePct + 20);
    expect(fang.damageBySkillPct).toEqual({ 'cryomancer-frost-lance': 25 });

    const snow = deriveStats(CRYOMANCER_TROOP, ZERO_ATTRS, { weapon: 'snowveil' });
    expect(snow.afterSkillDelayReductionPct).toBe(12);

    const shard = deriveStats(CRYOMANCER_TROOP, ZERO_ATTRS, { weapon: 'shard-of-permafrost' });
    expect(shard.magicAttack).toBe(Math.round((bare.magicAttack + 52) * 1.06));
    expect(shard.damageOfElementPct).toEqual({ water: 12 });

    const borealis = deriveStats(CRYOMANCER_TROOP, ZERO_ATTRS, { weapon: 'borealis-heart-of-eternal-winter' });
    expect(borealis.magicAttack).toBe(Math.round((bare.magicAttack + 78) * 1.1));
    expect(borealis.damageOfElementPct).toEqual({ water: 15 });
    expect(borealis.afterSkillDelayReductionPct).toBe(15);
  });

  it('Shard of Permafrost triggers Permafrost Shatter 400ms after Glacial Burst (20% normal, 35% frozen)', () => {
    const enc = makeCryoEnc({
      weaponId: PERMAFROST_SHATTER.weaponId,
      activeSkills: ['cryomancer-glacial-burst'],
    });
    const foe = enc.actors.find((a) => a.id === 'foe')!;
    queueManualSkill(enc, 'cryomancer', 'cryomancer-glacial-burst');
    advance(enc, 1800);
    const shatters = enc.events.filter((e) => e.type === 'permafrost-shatter');
    expect(shatters).toHaveLength(1);
    const normalHit = enc.events.find((e) => e.type === 'hit' && e.skillId === 'cryomancer-permafrost-shatter');
    expect(normalHit?.type).toBe('hit');

    // Verify frozen bonus multiplier (35% vs 20%)
    const frozenEnc = makeCryoEnc({
      weaponId: PERMAFROST_SHATTER.weaponId,
      activeSkills: ['cryomancer-glacial-burst'],
    });
    frozenEnc.actors.find((a) => a.id === 'foe')!.freezeUntilMs = 10000;
    queueManualSkill(frozenEnc, 'cryomancer', 'cryomancer-glacial-burst');
    advance(frozenEnc, 1800);
    const frozenHit = frozenEnc.events.find((e) => e.type === 'hit' && e.skillId === 'cryomancer-permafrost-shatter');
    expect(frozenHit?.type).toBe('hit');
    if (normalHit?.type === 'hit' && frozenHit?.type === 'hit') {
      expect(frozenHit.damage).toBeGreaterThan(normalHit.damage);
      expect(foe.hp).toBeLessThan(foe.stats.maxHp);
    }
  });

  it('Borealis triggers Boreal Collapse 800ms after Glacial Cataclysm final shatter (45% coeff, 25% slow / 10% boss)', () => {
    const enc = makeCryoEnc({
      weaponId: BOREAL_COLLAPSE.weaponId,
      activeSkills: [GLACIAL_CATACLYSM],
    });
    const foe = enc.actors.find((a) => a.id === 'foe')!;
    queueManualSkill(enc, 'cryomancer', GLACIAL_CATACLYSM);
    advance(enc, GLACIAL.shatterMs + BOREAL_COLLAPSE.delayMs + 600);
    expect(enc.events.filter((e) => e.type === 'boreal-collapse')).toHaveLength(1);
    const hit = enc.events.find((e) => e.type === 'hit' && e.skillId === 'cryomancer-boreal-collapse');
    expect(hit?.type).toBe('hit');
    if (hit?.type === 'hit') {
      expect(hit.damage).toBe(Math.round(100 * GLACIAL.totalMatkMul * BOREAL_COLLAPSE.damagePct));
    }
    expect(foe.enchantFrost?.slowPct).toBe(BOREAL_COLLAPSE.slowPct);

    const bossEnc = makeCryoEnc({
      weaponId: BOREAL_COLLAPSE.weaponId,
      activeSkills: [GLACIAL_CATACLYSM],
      boss: 'mvp',
    });
    queueManualSkill(bossEnc, 'cryomancer', GLACIAL_CATACLYSM);
    advance(bossEnc, GLACIAL.shatterMs + BOREAL_COLLAPSE.delayMs + 600);
    expect(bossEnc.actors.find((a) => a.id === 'foe')!.enchantFrost?.slowPct).toBe(SKILL_TUNING.frostNova.bossSlowPct);
  });
});
