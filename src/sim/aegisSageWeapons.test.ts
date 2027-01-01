import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT } from './equipment';
import { AEGIS_SAGE_TROOP, deriveStats } from './troops';
import { createEncounter, queueManualSkill, stepEncounter, STEP_MS, type Encounter } from './encounter';
import { cellCenter } from './room';
import { SAGE } from './aegisSageCombat';
import { RUNIC_CONVERGENCE } from './runicConvergence';

const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };

const AEGIS_WEAPON_IDS = [
  'vellum-grimoire',
  'copperbound-grimoire',
  'arcane-script-tome',
  'runeward-grimoire',
  'aetherbound-grimoire',
  'astral-inscription-tome',
  'sanctum-grimoire',
  'eternal-aegis-grimoire',
] as const;

function makeSageEnc(opts: {
  weaponId?: string;
  skillLevels?: Record<string, number>;
  activeSkills?: string[];
  wardenHp?: number;
  wardenMaxHp?: number;
  sageMatk?: number;
} = {}): Encounter {
  return createEncounter(
    {
      id: 'aegis-weapon-test',
      label: 'Aegis Sage Weapon Test',
      seed: 42,
      warden: {
        pos: cellCenter(0, 0),
        facing: 'se',
        stats: { maxHp: opts.wardenMaxHp ?? 2000, damage: 0, moveSpeed: 0, aggroRange: 0 },
      },
      troops: [{
        id: 'aegis-sage',
        pos: cellCenter(-2, 0),
        facing: 'se',
        stats: { maxHp: 2000, maxMp: 500, magicAttack: opts.sageMatk ?? 100, damage: 0, moveSpeed: 0, aggroRange: 99 },
      }],
      waves: [[{
        id: 'foe',
        kind: 'skeleton',
        pos: cellCenter(1, 0),
        facing: 'nw',
        stats: { maxHp: 20000, damage: 0, def: 0, mdef: 0, flee: 0, element: 'neutral', moveSpeed: 0, aggroRange: 0 },
      }]],
    },
    {
      skillLevels: opts.skillLevels ?? { [SAGE.ward]: 1 },
      troopWeapons: opts.weaponId ? { 'aegis-sage': opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { 'aegis-sage': opts.activeSkills } : undefined,
      skillMode: 'manual',
    },
  );
}

function advance(enc: Encounter, ms: number): void {
  const steps = Math.ceil(ms / STEP_MS);
  for (let i = 0; i < steps; i++) stepEncounter(enc, STEP_MS);
}

describe('Aegis Sage Weapon Refactor V2', () => {
  it('maintains exactly 8 obtainable Aegis Sage weapons with exact rarity distribution and chest membership', () => {
    const weapons = Object.values(EQUIPMENT).filter(
      (i) => i.kind === 'weapon' && (i.allowedTroops ?? []).includes('aegis-sage'),
    );
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...AEGIS_WEAPON_IDS].sort());

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) byRarity[w.rarity]++;
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of AEGIS_WEAPON_IDS) {
      expect(chestIds.has(id), `${id} should be in treasure chest pool`).toBe(true);
    }
  });

  it('derives all base bonuses accurately', () => {
    const bare = deriveStats(AEGIS_SAGE_TROOP, ZERO_ATTRS, {});
    const vellum = deriveStats(AEGIS_SAGE_TROOP, ZERO_ATTRS, { weapon: 'vellum-grimoire' });
    expect(vellum.magicAttack).toBeGreaterThan(bare.magicAttack + 12); // +12 MATK + +2 INT
    expect(vellum.castSpeedPct).toBe(bare.castSpeedPct + 8); // +8% CSPD (DEX scales CSPD, not INT)

    const copper = deriveStats(AEGIS_SAGE_TROOP, ZERO_ATTRS, { weapon: 'copperbound-grimoire' });
    expect(copper.magicAttack).toBe(bare.magicAttack + 10);
    expect(copper.maxHp).toBeGreaterThan(bare.maxHp + 20); // +20 HP + +2 VIT
    expect(copper.def).toBeGreaterThan((bare.def ?? 0) + 2);

    const script = deriveStats(AEGIS_SAGE_TROOP, ZERO_ATTRS, { weapon: 'arcane-script-tome' });
    expect(script.magicAttack).toBeGreaterThan(bare.magicAttack + 15);
    expect(script.critChancePct).toBe(bare.critChancePct + 4);

    const rune = deriveStats(AEGIS_SAGE_TROOP, ZERO_ATTRS, { weapon: 'runeward-grimoire' });
    expect(rune.magicAttack).toBe(bare.magicAttack + 26);
    expect(rune.castSpeedPct).toBe(bare.castSpeedPct + 14);
    expect(rune.afterSkillDelayReductionPct).toBe(10);

    const aether = deriveStats(AEGIS_SAGE_TROOP, ZERO_ATTRS, { weapon: 'aetherbound-grimoire' });
    expect(aether.maxHp).toBe(Math.round((bare.maxHp + 40) * 1.04));
    expect(aether.def).toBe((bare.def ?? 0) + 4);
    expect(aether.critDefensePct).toBe(5);

    const astral = deriveStats(AEGIS_SAGE_TROOP, ZERO_ATTRS, { weapon: 'astral-inscription-tome' });
    expect(astral.magicAttack).toBe(Math.round((bare.magicAttack + 32) * 1.04));
    expect(astral.critChancePct).toBe(bare.critChancePct + 8);
    expect(astral.damageBySkillPct).toEqual({ [SAGE.downpour]: 20 });

    const sanctum = deriveStats(AEGIS_SAGE_TROOP, ZERO_ATTRS, { weapon: 'sanctum-grimoire' });
    expect(sanctum.magicAttack).toBe(Math.round((bare.magicAttack + 48) * 1.05));
    expect(sanctum.maxHp).toBe(bare.maxHp + 60);
    expect(sanctum.def).toBe((bare.def ?? 0) + 6);
    expect(sanctum.critDefensePct).toBe(8);

    const eternal = deriveStats(AEGIS_SAGE_TROOP, ZERO_ATTRS, { weapon: 'eternal-aegis-grimoire' });
    expect(eternal.magicAttack).toBe(Math.round((bare.magicAttack + 70) * 1.08));
    expect(eternal.maxHp).toBe(Math.round((bare.maxHp + 85) * 1.06));
    expect(eternal.castSpeedPct).toBe(bare.castSpeedPct + 18);
    expect(eternal.afterSkillDelayReductionPct).toBe(15);
  });

  it('Runeward Grimoire cuts Aegis Ward cooldown by 12%', () => {
    const bare = makeSageEnc({ activeSkills: [SAGE.ward] });
    const rune = makeSageEnc({ weaponId: 'runeward-grimoire', activeSkills: [SAGE.ward] });
    queueManualSkill(bare, 'aegis-sage', SAGE.ward);
    queueManualSkill(rune, 'aegis-sage', SAGE.ward);
    advance(bare, 1000);
    advance(rune, 1000);
    const bareSt = bare.actors.find((a) => a.id === 'aegis-sage')!.skillStates!.find((s) => s.skillId === SAGE.ward)!;
    const runeSt = rune.actors.find((a) => a.id === 'aegis-sage')!.skillStates!.find((s) => s.skillId === SAGE.ward)!;
    expect(runeSt.remainingMs).toBeLessThan(bareSt.remainingMs);
    expect(runeSt.remainingMs).toBeCloseTo(bareSt.remainingMs - Math.round(bareSt.cooldownMs * 0.12), -2);
  });

  it('Aetherbound Grimoire boosts Aegis Ward absorption by 20%', () => {
    const bare = makeSageEnc({ activeSkills: [SAGE.ward], sageMatk: 100 });
    const aether = makeSageEnc({ weaponId: 'aetherbound-grimoire', activeSkills: [SAGE.ward], sageMatk: 100 });
    queueManualSkill(bare, 'aegis-sage', SAGE.ward);
    queueManualSkill(aether, 'aegis-sage', SAGE.ward);
    advance(bare, 2000);
    advance(aether, 2000);
    const bareShield = bare.events.find((e) => e.type === 'shield' && e.skillId === SAGE.ward);
    const aetherShield = aether.events.find((e) => e.type === 'shield' && e.skillId === SAGE.ward);
    expect(bareShield?.type).toBe('shield');
    expect(aetherShield?.type).toBe('shield');
    if (bareShield?.type === 'shield' && aetherShield?.type === 'shield') {
      expect(Math.abs(aetherShield.amount - bareShield.amount * 1.2)).toBeLessThanOrEqual(1);
    }
  });

  it('Sanctum Grimoire grants Sanctuary Aegis (+25% absorption) once per Aegis Ward cast', () => {
    const bare = makeSageEnc({ activeSkills: [SAGE.ward], sageMatk: 100 });
    const enc = makeSageEnc({ weaponId: 'sanctum-grimoire', activeSkills: [SAGE.ward], sageMatk: 100 });
    bare.actors.find((a) => a.id === 'warden')!.hp = 500;
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    warden.hp = 500;
    queueManualSkill(bare, 'aegis-sage', SAGE.ward);
    queueManualSkill(enc, 'aegis-sage', SAGE.ward);
    advance(bare, 2000);
    advance(enc, 2000);
    const sanctEvents = enc.events.filter((e) => e.type === 'sanctuary-aegis' && e.source === 'aegis-sage');
    expect(sanctEvents).toHaveLength(1);
    const bareAmt = bare.actors.find((a) => a.id === 'warden')!.shield!.amount;
    expect(warden.shield?.amount).toBe(bareAmt + Math.round(bareAmt * 0.25));
  });

  it('Eternal Aegis Grimoire triggers Eternal Sanctuary once after Runic Convergence for 40% normal ward (4s)', () => {
    const enc = makeSageEnc({
      weaponId: 'eternal-aegis-grimoire',
      skillLevels: { [SAGE.ward]: 1, [RUNIC_CONVERGENCE]: 1 },
      activeSkills: [RUNIC_CONVERGENCE],
      sageMatk: 100,
    });
    queueManualSkill(enc, 'aegis-sage', RUNIC_CONVERGENCE);
    advance(enc, 4500);
    const eternalEvents = enc.events.filter((e) => e.type === 'eternal-sanctuary' && e.source === 'aegis-sage');
    expect(eternalEvents).toHaveLength(1);
    if (eternalEvents[0]?.type === 'eternal-sanctuary') {
      expect(eternalEvents[0].radius).toBe(3);
      expect(eternalEvents[0].durationMs).toBe(4000);
    }
  });
});
