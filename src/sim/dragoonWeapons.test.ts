import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT } from './equipment';
import { DRAGOON_TROOP, deriveStats } from './troops';
import {
  DRAGONS_PIERCING_FANG,
  SOVEREIGN_DRAGONFALL,
  createEncounter,
  queueManualSkill,
  stepEncounter,
  STEP_MS,
  type Encounter,
} from './encounter';
import { cellCenter } from './room';
import { TWIN_BREATH, TWIN_BREATH_CATACLYSM } from './twinBreathCataclysm';

const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };

const DRAGOON_WEAPON_IDS = [
  'ash-shafted-partisan',
  'iron-tipped-pike',
  'windpiercer-lance',
  'steppe-wind-halberd',
  'mire-scale-glaive',
  'dragonbone-pike',
  'glacial-dragon-lance',
  'skyrend-sovereign-halberd',
] as const;

function makeDragoonEnc(opts: {
  weaponId?: string;
  activeSkills?: string[];
  dragoonDamage?: number;
  dragoonMaxHp?: number;
} = {}): Encounter {
  const enc = createEncounter(
    {
      id: 'dragoon-weapon-test',
      label: 'Dragoon Weapon Test',
      seed: 707,
      warden: { pos: cellCenter(-8, 0), facing: 'se', stats: { maxHp: 2000, damage: 0, moveSpeed: 0, aggroRange: 0 } },
      troops: [{
        id: 'dragoon',
        pos: cellCenter(0, 0),
        facing: 'se',
        stats: {
          maxHp: opts.dragoonMaxHp ?? 1000,
          maxMp: 500,
          damage: opts.dragoonDamage ?? 100,
          critChancePct: 0,
          hit: 999,
          moveSpeed: 0,
          aggroRange: 99,
        },
      }],
      waves: [[{
        id: 'foe',
        kind: 'skeleton',
        pos: cellCenter(1.5, 0),
        facing: 'nw',
        stats: { maxHp: 20000, damage: 0, def: 0, flee: 0, element: 'neutral', moveSpeed: 0, aggroRange: 0 },
      }]],
    },
    {
      skillLevels: {
        'dragoon-dragon-fang': 1,
        'dragoon-piercing-skewer': 1,
        [TWIN_BREATH_CATACLYSM]: 1,
      },
      troopWeapons: opts.weaponId ? { dragoon: opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { dragoon: opts.activeSkills } : undefined,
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

describe('Dragoon Weapon Refactor V2', () => {
  it('maintains exactly 8 obtainable Dragoon weapons with exact rarity distribution and chest membership', () => {
    const weapons = Object.values(EQUIPMENT).filter(
      (i) => i.kind === 'weapon' && (i.allowedTroops ?? []).includes('dragoon'),
    );
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...DRAGOON_WEAPON_IDS].sort());

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) byRarity[w.rarity]++;
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of DRAGOON_WEAPON_IDS) expect(chestIds.has(id)).toBe(true);
  });

  it('derives all base bonuses accurately', () => {
    const bare = deriveStats(DRAGOON_TROOP, ZERO_ATTRS, {});
    const ash = deriveStats(DRAGOON_TROOP, ZERO_ATTRS, { weapon: 'ash-shafted-partisan' });
    expect(ash.damage).toBe(bare.damage + 10);
    expect(ash.maxHp).toBeGreaterThan(bare.maxHp + 20);

    const iron = deriveStats(DRAGOON_TROOP, ZERO_ATTRS, { weapon: 'iron-tipped-pike' });
    expect(iron.damage).toBeGreaterThan(bare.damage + 15);
    expect(iron.range).toBeCloseTo(bare.range + 0.3, 2);

    const wind = deriveStats(DRAGOON_TROOP, ZERO_ATTRS, { weapon: 'windpiercer-lance' });
    expect(wind.attackSpeedPct).toBeGreaterThan(bare.attackSpeedPct + 8);

    const steppe = deriveStats(DRAGOON_TROOP, ZERO_ATTRS, { weapon: 'steppe-wind-halberd' });
    expect(steppe.weaponElement).toBe('wind');
    expect(steppe.afterSkillDelayReductionPct).toBe(10);
    expect(steppe.damageBySkillPct).toEqual({ 'dragoon-halberd-thrust': 20 });

    const mire = deriveStats(DRAGOON_TROOP, ZERO_ATTRS, { weapon: 'mire-scale-glaive' });
    expect(mire.maxHp).toBe(Math.round((bare.maxHp + 45) * 1.05));
    expect(mire.def).toBe((bare.def ?? 0) + 4);

    const bone = deriveStats(DRAGOON_TROOP, ZERO_ATTRS, { weapon: 'dragonbone-pike' });
    expect(bone.damageVsBossPct).toBe(10);
    expect(bone.defensePenetrationPct).toBe(8);
    expect(bone.damageBySkillPct).toEqual({ 'dragoon-piercing-skewer': 25 });

    const glacial = deriveStats(DRAGOON_TROOP, ZERO_ATTRS, { weapon: 'glacial-dragon-lance' });
    expect(glacial.maxHp).toBe(Math.round((bare.maxHp + 65) * 1.07));
    expect(glacial.defensePenetrationPct).toBe(12);

    const mythic = deriveStats(DRAGOON_TROOP, ZERO_ATTRS, { weapon: 'skyrend-sovereign-halberd' });
    expect(mythic.maxHp).toBe(Math.round((bare.maxHp + 95) * 1.09));
    expect(mythic.damageVsBossPct).toBe(15);
    expect(mythic.defensePenetrationPct).toBe(15);
    expect(mythic.critDamagePct).toBe(bare.critDamagePct + 25);
  });

  it("Glacial Dragon-Lance triggers Dragon's Piercing Fang 350ms after Piercing Skewer", () => {
    const enc = makeDragoonEnc({
      weaponId: DRAGONS_PIERCING_FANG.weaponId,
      activeSkills: ['dragoon-piercing-skewer'],
      dragoonDamage: 100,
    });
    queueManualSkill(enc, 'dragoon', 'dragoon-piercing-skewer');
    advance(enc, 1800);
    const skewer = enc.events.find((e) => e.type === 'piercing-skewer');
    const fang = enc.events.find((e) => e.type === 'dragons-piercing-fang');
    expect(skewer).toBeDefined();
    expect(fang).toBeDefined();
    expect(fang!.t - skewer!.t).toBeGreaterThanOrEqual(DRAGONS_PIERCING_FANG.delayMs);
    expect(fang!.t - skewer!.t).toBeLessThanOrEqual(DRAGONS_PIERCING_FANG.delayMs + STEP_MS);

    const primary = enc.events.find((e) => e.type === 'hit' && e.skillId === 'dragoon-piercing-skewer');
    const secondary = enc.events.find((e) => e.type === 'hit' && e.skillId === 'dragoon-piercing-fang');
    expect(primary?.type).toBe('hit');
    expect(secondary?.type).toBe('hit');
    if (primary?.type === 'hit' && secondary?.type === 'hit') {
      expect(secondary.damage).toBe(Math.round(primary.damage * DRAGONS_PIERCING_FANG.damagePct));
    }
  });

  it('Skyrend Sovereign Halberd triggers Sovereign Dragonfall 600ms after Twin-Breath Cataclysm with 3s DR', () => {
    const enc = makeDragoonEnc({
      weaponId: SOVEREIGN_DRAGONFALL.weaponId,
      activeSkills: [TWIN_BREATH_CATACLYSM],
      dragoonDamage: 100,
    });
    const dragoon = enc.actors.find((a) => a.id === 'dragoon')!;
    queueManualSkill(enc, 'dragoon', TWIN_BREATH_CATACLYSM);
    advance(enc, TWIN_BREATH.totalMs + SOVEREIGN_DRAGONFALL.delayMs + 500);
    expect(enc.events.filter((e) => e.type === 'sovereign-dragonfall')).toHaveLength(1);
    expect(dragoon.sovereignDragonfallDrUntilMs).toBeGreaterThan(0);
    const hit = enc.events.find((e) => e.type === 'hit' && e.skillId === 'dragoon-sovereign-dragonfall');
    expect(hit?.type).toBe('hit');
    if (hit?.type === 'hit') {
      expect(hit.damage).toBe(Math.round(100 * TWIN_BREATH.totalAtk * SOVEREIGN_DRAGONFALL.damagePct));
    }
  });
});
