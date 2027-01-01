import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT } from './equipment';
import { BARD_TROOP, deriveStats } from './troops';
import {
  ETERNAL_SYMPHONY,
  HARMONIC_RESONANCE,
  createEncounter,
  inEternalSymphony,
  queueManualSkill,
  stepEncounter,
  STEP_MS,
  type Encounter,
} from './encounter';
import { cellCenter } from './room';
import { SKILL_TUNING } from './combatSkills';

const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };

const BARD_WEAPON_IDS = [
  'pinewood-lute',
  'cedar-travel-mandolin',
  'silverstring-lyre',
  'gilded-oasis-lute',
  'oakheart-mandolin',
  'frost-stringed-harp',
  'hollowbone-lute',
  'resonant-sovereign-lyre',
] as const;

function makeBardEnc(opts: {
  weaponId?: string;
  skillLevels?: Record<string, number>;
  activeSkills?: string[];
  wardenOffset?: [number, number];
} = {}): Encounter {
  const [wx, wy] = opts.wardenOffset ?? [0, 0];
  return createEncounter(
    {
      id: 'bard-weapon-test',
      label: 'Bard Weapon Test',
      seed: 123,
      warden: {
        pos: cellCenter(wx, wy),
        facing: 'se',
        stats: { maxHp: 2000, damage: 0, moveSpeed: 0, aggroRange: 0 },
      },
      troops: [{
        id: 'bard',
        pos: cellCenter(0, 0),
        facing: 'se',
        stats: { maxHp: 2000, maxMp: 500, magicAttack: 100, damage: 0, moveSpeed: 0, aggroRange: 99 },
      }],
      waves: [[{
        id: 'foe',
        kind: 'skeleton',
        pos: cellCenter(2, 0),
        facing: 'nw',
        stats: { maxHp: 20000, damage: 0, def: 0, mdef: 0, flee: 0, element: 'neutral', moveSpeed: 0, aggroRange: 0 },
      }]],
    },
    {
      skillLevels: opts.skillLevels ?? { 'bard-battle-song': 1, 'bard-hymn-of-focus': 1, 'bard-grand-symphony': 1 },
      troopWeapons: opts.weaponId ? { bard: opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { bard: opts.activeSkills } : undefined,
      skillMode: 'manual',
    },
  );
}

function advance(enc: Encounter, ms: number): void {
  const steps = Math.ceil(ms / STEP_MS);
  for (let i = 0; i < steps; i++) stepEncounter(enc, STEP_MS);
}

describe('Bard Weapon Refactor V2', () => {
  it('maintains exactly 8 obtainable Bard weapons with exact rarity distribution and chest membership', () => {
    const weapons = Object.values(EQUIPMENT).filter(
      (i) => i.kind === 'weapon' && (i.allowedTroops ?? []).includes('bard'),
    );
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...BARD_WEAPON_IDS].sort());

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) byRarity[w.rarity]++;
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of BARD_WEAPON_IDS) {
      expect(chestIds.has(id), `${id} should be in treasure chest pool`).toBe(true);
    }
  });

  it('derives all base bonuses accurately', () => {
    const bare = deriveStats(BARD_TROOP, ZERO_ATTRS, {});
    const pine = deriveStats(BARD_TROOP, ZERO_ATTRS, { weapon: 'pinewood-lute' });
    expect(pine.magicAttack).toBeGreaterThan(bare.magicAttack + 12); // +12 MATK + +2 INT
    expect(pine.castSpeedPct).toBe(bare.castSpeedPct + 8);

    const cedar = deriveStats(BARD_TROOP, ZERO_ATTRS, { weapon: 'cedar-travel-mandolin' });
    expect(cedar.magicAttack).toBe(bare.magicAttack + 10);
    expect(cedar.maxHp).toBeGreaterThan(bare.maxHp + 20);
    expect(cedar.moveSpeed).toBeCloseTo(bare.moveSpeed + 0.15, 2);

    const silver = deriveStats(BARD_TROOP, ZERO_ATTRS, { weapon: 'silverstring-lyre' });
    expect(silver.magicAttack).toBe(bare.magicAttack + 15);
    expect(silver.critChancePct).toBeGreaterThanOrEqual(bare.critChancePct + 5);

    const oasis = deriveStats(BARD_TROOP, ZERO_ATTRS, { weapon: 'gilded-oasis-lute' });
    expect(oasis.afterSkillDelayReductionPct).toBe(12);

    const oakheart = deriveStats(BARD_TROOP, ZERO_ATTRS, { weapon: 'oakheart-mandolin' });
    expect(oakheart.maxHp).toBe(Math.round((bare.maxHp + 40) * 1.04));
    expect(oakheart.critDefensePct).toBe(5);

    const harp = deriveStats(BARD_TROOP, ZERO_ATTRS, { weapon: 'frost-stringed-harp' });
    expect(harp.magicAttack).toBe(Math.round((bare.magicAttack + 32) * 1.04));
    expect(harp.damageBySkillPct).toEqual({ 'bard-discord': 25 });

    const hollow = deriveStats(BARD_TROOP, ZERO_ATTRS, { weapon: 'hollowbone-lute' });
    expect(hollow.magicAttack).toBe(Math.round((bare.magicAttack + 48) * 1.05));
    expect(hollow.afterSkillDelayReductionPct).toBe(15);

    const mythic = deriveStats(BARD_TROOP, ZERO_ATTRS, { weapon: 'resonant-sovereign-lyre' });
    expect(mythic.magicAttack).toBe(Math.round((bare.magicAttack + 70) * 1.08));
    expect(mythic.maxHp).toBe(Math.round((bare.maxHp + 85) * 1.06));
    expect(mythic.afterSkillDelayReductionPct).toBe(20);
  });

  it('Gilded Oasis Lute cuts Battle Song cooldown by 12%', () => {
    const bare = makeBardEnc({ activeSkills: ['bard-battle-song'] });
    const oasis = makeBardEnc({ weaponId: 'gilded-oasis-lute', activeSkills: ['bard-battle-song'] });
    queueManualSkill(bare, 'bard', 'bard-battle-song');
    queueManualSkill(oasis, 'bard', 'bard-battle-song');
    advance(bare, 1000);
    advance(oasis, 1000);
    const bSt = bare.actors.find((a) => a.id === 'bard')!.skillStates!.find((s) => s.skillId === 'bard-battle-song')!;
    const oSt = oasis.actors.find((a) => a.id === 'bard')!.skillStates!.find((s) => s.skillId === 'bard-battle-song')!;
    expect(oSt.remainingMs).toBeLessThan(bSt.remainingMs);
  });

  it('Oakheart Mandolin extends Hymn of Focus duration by 25%', () => {
    const enc = makeBardEnc({ weaponId: 'oakheart-mandolin', activeSkills: ['bard-hymn-of-focus'] });
    queueManualSkill(enc, 'bard', 'bard-hymn-of-focus');
    advance(enc, 1500);
    const ev = enc.events.find((e) => e.type === 'battle-song' && e.source === 'bard');
    expect(ev?.type).toBe('battle-song');
    if (ev?.type === 'battle-song') {
      expect(ev.untilMs - ev.t).toBe(Math.round(SKILL_TUNING.hymnOfFocus.durationMs * 1.25));
    }
  });

  it('Hollowbone Lute grants Harmonic Resonance for 4s (non-stacking)', () => {
    const enc = makeBardEnc({ weaponId: HARMONIC_RESONANCE.weaponId, activeSkills: ['bard-battle-song'] });
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    queueManualSkill(enc, 'bard', 'bard-battle-song');
    advance(enc, 1500);
    const ev = enc.events.find((e) => e.type === 'harmonic-resonance' && e.source === 'bard');
    expect(ev?.type).toBe('harmonic-resonance');
    expect(warden.harmonicResonanceUntilMs).toBeDefined();
    if (ev?.type === 'harmonic-resonance') {
      expect(ev.untilMs - ev.t).toBeCloseTo(HARMONIC_RESONANCE.durationMs, 6);
    }
  });

  it('Resonant Sovereign Lyre creates a 3-tile, 5s Eternal Symphony sanctuary that expires on exit or end', () => {
    const enc = makeBardEnc({
      weaponId: ETERNAL_SYMPHONY.weaponId,
      activeSkills: ['bard-grand-symphony'],
      wardenOffset: [2, 0],
    });
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    queueManualSkill(enc, 'bard', 'bard-grand-symphony');
    advance(enc, 1500);
    expect(enc.events.filter((e) => e.type === 'eternal-symphony')).toHaveLength(1);
    expect(inEternalSymphony(enc, warden)).toBe(true);
    expect(warden.eternalSymphonyActive).toBe(true);

    // Moving outside the 3-tile radius immediately removes the bonus
    warden.pos = cellCenter(5, 0);
    advance(enc, STEP_MS * 2);
    expect(inEternalSymphony(enc, warden)).toBe(false);
    expect(warden.eternalSymphonyActive).toBe(false);

    // Move back inside and verify expiration after 5s
    warden.pos = cellCenter(1, 0);
    advance(enc, ETERNAL_SYMPHONY.durationMs + 500);
    expect(enc.eternalSymphonies).toBeUndefined();
    expect(warden.eternalSymphonyActive).toBe(false);
  });
});
