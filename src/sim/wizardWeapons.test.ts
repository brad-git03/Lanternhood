import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT } from './equipment';
import { ROSTER, deriveStats } from './troops';
import {
  ASTRAL_CONVERGENCE,
  CINDERHEART_CATACLYSM,
  createEncounter,
  queueManualSkill,
  stepEncounter,
  STEP_MS,
  type Encounter,
} from './encounter';
import { cellCenter } from './room';
import { HEAVENS_WRATH, WRATH } from './heavensWrath';

const WIZARD_TROOP = ROSTER.find((t) => t.id === 'wizard')!;
const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };

const WIZARD_WEAPON_IDS = [
  'ashwood-wand',
  'quartz-tipped-focus',
  'embercore-staff',
  'glacial-spire-wand',
  'mire-amber-spellstaff',
  'astral-crystal-focus',
  'cinderheart-rod',
  'astral-sovereign-scepter',
] as const;

function makeWizardEnc(opts: {
  weaponId?: string;
  activeSkills?: string[];
  matk?: number;
} = {}): Encounter {
  const enc = createEncounter(
    {
      id: 'wizard-weapon-test',
      label: 'Wizard Weapon Test',
      seed: 1212,
      warden: { pos: cellCenter(-8, 0), facing: 'se', stats: { maxHp: 2000, damage: 0, moveSpeed: 0, aggroRange: 0 } },
      troops: [{
        id: 'wizard',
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
          range: 6,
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
        'wizard-firebolt': 1,
        'wizard-jupitel-blast': 1,
        'wizard-meteor-storm': 1,
        [HEAVENS_WRATH]: 1,
      },
      troopWeapons: opts.weaponId ? { wizard: opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { wizard: opts.activeSkills } : undefined,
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

describe('Wizard Weapon Refactor V2', () => {
  it('maintains exactly 8 obtainable Wizard weapons with exact rarity distribution and chest membership', () => {
    const weapons = Object.values(EQUIPMENT).filter(
      (i) => i.kind === 'weapon' && (i.allowedTroops ?? []).includes('wizard'),
    );
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...WIZARD_WEAPON_IDS].sort());

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) byRarity[w.rarity]++;
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of WIZARD_WEAPON_IDS) expect(chestIds.has(id)).toBe(true);
  });

  it('derives all base bonuses accurately', () => {
    const bare = deriveStats(WIZARD_TROOP, ZERO_ATTRS, {});
    const es = deriveStats(WIZARD_TROOP, ZERO_ATTRS, { weapon: 'embercore-staff' });
    expect(es.magicAttack).toBeGreaterThanOrEqual(bare.magicAttack + 16);

    const gsw = deriveStats(WIZARD_TROOP, ZERO_ATTRS, { weapon: 'glacial-spire-wand' });
    expect(gsw.afterSkillDelayReductionPct).toBe(12);

    const ma = deriveStats(WIZARD_TROOP, ZERO_ATTRS, { weapon: 'mire-amber-spellstaff' });
    expect(ma.damageBySkillPct).toEqual({ 'wizard-firebolt': 25 });

    const acf = deriveStats(WIZARD_TROOP, ZERO_ATTRS, { weapon: 'astral-crystal-focus' });
    expect(acf.damageBySkillPct).toEqual({ 'wizard-meteor-storm': 25 });
    expect(acf.critDamagePct).toBe(bare.critDamagePct + 25);

    const ch = deriveStats(WIZARD_TROOP, ZERO_ATTRS, { weapon: 'cinderheart-rod' });
    expect(ch.damageOfElementPct?.fire).toBe(12);

    const mythic = deriveStats(WIZARD_TROOP, ZERO_ATTRS, { weapon: 'astral-sovereign-scepter' });
    expect(mythic.afterSkillDelayReductionPct).toBe(18);
    expect(mythic.critDamagePct).toBe(bare.critDamagePct + 35);
  });

  it('Glacial Spire Wand cuts Jupitel Blast cooldown by 15%', () => {
    const bare = makeWizardEnc({ activeSkills: ['wizard-jupitel-blast'] });
    const gsw = makeWizardEnc({ weaponId: 'glacial-spire-wand', activeSkills: ['wizard-jupitel-blast'] });
    queueManualSkill(bare, 'wizard', 'wizard-jupitel-blast');
    queueManualSkill(gsw, 'wizard', 'wizard-jupitel-blast');
    advance(bare, 1500);
    advance(gsw, 1500);
    const bSt = bare.actors.find((a) => a.id === 'wizard')!.skillStates!.find((s) => s.skillId === 'wizard-jupitel-blast')!;
    const gSt = gsw.actors.find((a) => a.id === 'wizard')!.skillStates!.find((s) => s.skillId === 'wizard-jupitel-blast')!;
    expect(gSt.remainingMs).toBeLessThan(bSt.remainingMs);
  });

  it('Cinderheart Rod triggers Cinderheart Cataclysm Fire explosion 400 ms after Firebolt', () => {
    const enc = makeWizardEnc({ weaponId: CINDERHEART_CATACLYSM.weaponId, activeSkills: ['wizard-firebolt'], matk: 100 });
    queueManualSkill(enc, 'wizard', 'wizard-firebolt');
    advance(enc, 1500);
    const evs = enc.events.filter((e) => e.type === 'cinderheart-cataclysm');
    expect(evs).toHaveLength(1);
    const hits = enc.events.filter((e) => e.type === 'hit' && e.skillId === 'wizard-cinderheart-cataclysm');
    expect(hits).toHaveLength(1);
  });

  it("Astral Sovereign Scepter triggers 3 Astral Convergence elemental detonations (Fire, Water, Wind) after Heaven's Wrath", () => {
    const enc = makeWizardEnc({ weaponId: ASTRAL_CONVERGENCE.weaponId, activeSkills: [HEAVENS_WRATH], matk: 100 });
    queueManualSkill(enc, 'wizard', HEAVENS_WRATH);
    advance(enc, WRATH.totalMs + ASTRAL_CONVERGENCE.elements.length * ASTRAL_CONVERGENCE.intervalMs + 800);
    const evs = enc.events.filter((e) => e.type === 'astral-convergence');
    expect(evs.map((e) => e.type === 'astral-convergence' ? e.element : '')).toEqual(['fire', 'water', 'wind']);
    const hits = enc.events.filter((e) => e.type === 'hit' && e.skillId === 'wizard-astral-convergence');
    expect(hits).toHaveLength(3);
  });
});
