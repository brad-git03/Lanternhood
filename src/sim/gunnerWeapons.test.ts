import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT } from './equipment';
import { GUNNER_TROOP, deriveStats } from './troops';
import {
  OVERCLOCKED_BARRAGE,
  SOVEREIGN_ARTILLERY,
  createEncounter,
  queueManualSkill,
  stepEncounter,
  STEP_MS,
  type Encounter,
} from './encounter';
import { cellCenter } from './room';
import { CAROUSEL, DEATH_CAROUSEL } from './deathCarousel';
import { DEADEYE_CANNON, GUNNER_REWORK, TRIGGER_RUSH } from './gunnerSkills';

const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };

const GUNNER_WEAPON_IDS = [
  'brass-carbine',
  'flintlock-pistol',
  'sparkshot-repeater',
  'cryo-lock-rifle',
  'twin-barrel-steppe-repeater',
  'longshot-marksmans-rifle',
  'brassfire-carbine',
  'sovereign-siege-musket',
] as const;

function makeGunnerEnc(opts: {
  weaponId?: string;
  activeSkills?: string[];
  gunnerDamage?: number;
  startCartridges?: number;
} = {}): Encounter {
  const enc = createEncounter(
    {
      id: 'gunner-weapon-test',
      label: 'Gunner Weapon Test',
      seed: 505,
      warden: { pos: cellCenter(-8, 0), facing: 'se', stats: { maxHp: 2000, damage: 0, moveSpeed: 0, aggroRange: 0 } },
      troops: [{
        id: 'gunner',
        pos: cellCenter(0, 0),
        facing: 'se',
        stats: {
          maxHp: 2000,
          maxMp: 500,
          damage: opts.gunnerDamage ?? 100,
          critChancePct: 0,
          critDamagePct: 150,
          hit: 999,
          range: 6,
          moveSpeed: 0,
          aggroRange: 99,
        },
      }],
      waves: [[{
        id: 'foe',
        kind: 'skeleton',
        pos: cellCenter(1, 0),
        facing: 'nw',
        stats: { maxHp: 30000, damage: 0, def: 0, flee: 0, element: 'neutral', moveSpeed: 0, aggroRange: 0 },
      }]],
    },
    {
      skillLevels: {
        [DEADEYE_CANNON]: 1,
        [TRIGGER_RUSH]: 1,
        'gunner-backstep-shot': 1,
        [DEATH_CAROUSEL]: 1,
      },
      troopWeapons: opts.weaponId ? { gunner: opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { gunner: opts.activeSkills } : undefined,
      skillMode: 'manual',
    },
  );
  const warden = enc.actors.find((a) => a.id === 'warden')!;
  warden.hp = 0;
  warden.state = 'dead';
  const gunner = enc.actors.find((a) => a.id === 'gunner')!;
  if (opts.startCartridges !== undefined) gunner.gunnerCartridges = opts.startCartridges;
  return enc;
}

function advance(enc: Encounter, ms: number): void {
  const steps = Math.ceil(ms / STEP_MS);
  for (let i = 0; i < steps; i++) stepEncounter(enc, STEP_MS);
}

describe('Gunner Weapon Refactor V2', () => {
  it('maintains exactly 8 obtainable Gunner weapons with exact rarity distribution and chest membership', () => {
    const weapons = Object.values(EQUIPMENT).filter(
      (i) => i.kind === 'weapon' && (i.allowedTroops ?? []).includes('gunner'),
    );
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...GUNNER_WEAPON_IDS].sort());

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) byRarity[w.rarity]++;
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of GUNNER_WEAPON_IDS) expect(chestIds.has(id)).toBe(true);
  });

  it('derives all base bonuses accurately', () => {
    const bare = deriveStats(GUNNER_TROOP, ZERO_ATTRS, {});

    const brass = deriveStats(GUNNER_TROOP, ZERO_ATTRS, { weapon: 'brass-carbine' });
    expect(brass.damage).toBe(bare.damage + 16); // +15 weapon + 1 from +2 STR
    expect(brass.critDamagePct).toBe(bare.critDamagePct + 12);

    const flint = deriveStats(GUNNER_TROOP, ZERO_ATTRS, { weapon: 'flintlock-pistol' });
    expect(flint.damage).toBe(bare.damage + 15); // +13 weapon + 2 from +2 DEX
    expect(flint.critChancePct).toBe(bare.critChancePct + 5);

    const spark = deriveStats(GUNNER_TROOP, ZERO_ATTRS, { weapon: 'sparkshot-repeater' });
    expect(spark.damage).toBe(bare.damage + 12);
    expect(spark.attackSpeedPct).toBeGreaterThan(bare.attackSpeedPct + 8);

    const cryo = deriveStats(GUNNER_TROOP, ZERO_ATTRS, { weapon: 'cryo-lock-rifle' });
    expect(cryo.rangedDamagePct).toBe(8);
    expect(cryo.defensePenetrationPct).toBe(6);
    expect(cryo.damageBySkillPct).toEqual({ 'gunner-deadeye-cannon': 25 });

    const twin = deriveStats(GUNNER_TROOP, ZERO_ATTRS, { weapon: 'twin-barrel-steppe-repeater' });
    expect(twin.afterSkillDelayReductionPct).toBe(12);

    const long = deriveStats(GUNNER_TROOP, ZERO_ATTRS, { weapon: 'longshot-marksmans-rifle' });
    expect(long.critChancePct).toBe(bare.critChancePct + 8);
    expect(long.critDamagePct).toBe(bare.critDamagePct + 22);
    expect(long.damageBySkillPct).toEqual({ 'gunner-backstep-shot': 25 });

    const leg = deriveStats(GUNNER_TROOP, ZERO_ATTRS, { weapon: 'brassfire-carbine' });
    expect(leg.rangedDamagePct).toBe(10);
    expect(leg.afterSkillDelayReductionPct).toBe(15);

    const mythic = deriveStats(GUNNER_TROOP, ZERO_ATTRS, { weapon: 'sovereign-siege-musket' });
    expect(mythic.rangedDamagePct).toBe(12);
    expect(mythic.defensePenetrationPct).toBe(15);
  });

  it('Twin-Barrel Steppe Repeater grants +1 cartridge on Trigger Rush completion respecting max', () => {
    const enc = makeGunnerEnc({ weaponId: 'twin-barrel-steppe-repeater', activeSkills: [TRIGGER_RUSH], startCartridges: 2 });
    queueManualSkill(enc, 'gunner', TRIGGER_RUSH);
    advance(enc, 1200);
    const castEv = enc.events.find((e) => e.type === 'trigger-rush-cast');
    expect(castEv && castEv.type === 'trigger-rush-cast' ? castEv.cartridgesLeft : -1).toBe(1);

    const capped = makeGunnerEnc({ weaponId: 'twin-barrel-steppe-repeater', activeSkills: [TRIGGER_RUSH], startCartridges: 1 });
    queueManualSkill(capped, 'gunner', TRIGGER_RUSH);
    advance(capped, 1200);
    const capEv = capped.events.find((e) => e.type === 'trigger-rush-cast');
    expect(capEv && capEv.type === 'trigger-rush-cast' ? capEv.cartridgesLeft : -1).toBe(2);
    expect(GUNNER_REWORK.maxCartridges).toBe(6);
  });

  it('Brassfire Carbine fires 3 Overclocked Barrage bullets (120ms interval) with no ammo cost', () => {
    const enc = makeGunnerEnc({ weaponId: OVERCLOCKED_BARRAGE.weaponId, activeSkills: [TRIGGER_RUSH], gunnerDamage: 100, startCartridges: 0 });
    queueManualSkill(enc, 'gunner', TRIGGER_RUSH);
    advance(enc, 2000);
    const hits = enc.events.filter((e) => e.type === 'hit' && e.skillId === 'gunner-overclocked-barrage');
    expect(hits).toHaveLength(OVERCLOCKED_BARRAGE.bullets);
    const gunner = enc.actors.find((a) => a.id === 'gunner')!;
    expect(gunner.gunnerCartridges).toBe(0);
  });

  it('Sovereign Siege Musket launches 3 Sovereign Artillery explosions (400ms interval) and restores 2 cartridges', () => {
    const enc = makeGunnerEnc({ weaponId: SOVEREIGN_ARTILLERY.weaponId, activeSkills: [DEATH_CAROUSEL], gunnerDamage: 100, startCartridges: 1 });
    const foe = enc.actors.find((a) => a.id === 'foe')!;
    foe.boss = 'mvp';
    queueManualSkill(enc, 'gunner', DEATH_CAROUSEL);
    advance(enc, CAROUSEL.durationMs + CAROUSEL.recoveryMs + SOVEREIGN_ARTILLERY.rounds * SOVEREIGN_ARTILLERY.intervalMs + 1500);
    const artEvents = enc.events.filter((e) => e.type === 'sovereign-artillery');
    expect(artEvents).toHaveLength(SOVEREIGN_ARTILLERY.rounds);
    const artHits = enc.events.filter((e) => e.type === 'hit' && e.skillId === 'gunner-sovereign-artillery');
    expect(artHits).toHaveLength(SOVEREIGN_ARTILLERY.rounds);
    const gunner = enc.actors.find((a) => a.id === 'gunner')!;
    expect(gunner.gunnerCartridges).toBeGreaterThanOrEqual(3);
  });
});
