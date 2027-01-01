import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT } from './equipment';
import { CRUSADER_TROOP, deriveStats } from './troops';
import {
  DIVINE_BASTION,
  createEncounter,
  inDivineBastion,
  queueManualSkill,
  stepEncounter,
  STEP_MS,
  type Encounter,
} from './encounter';
import { cellCenter } from './room';
import { CRUSADER_REWORK, GUARDIANS_COVENANT } from './crusaderSkills';
import { GRAND_CROSS, GRAND_CROSS_CATHEDRAL } from './grandCrossCathedral';

const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };

const CRUSADER_WEAPON_IDS = [
  'templar-broadsword',
  'iron-kite-flail',
  'pilgrims-warhammer',
  'permafrost-morning-star-bulwark',
  'sunlit-bastion-warhammer',
  'consecrated-greatblade',
  'dawnbreaker-mace-aegis',
  'sanctified-tower-shield-mace',
] as const;

function makeCrusaderEnc(opts: {
  weaponId?: string;
  activeSkills?: string[];
  wardenHp?: number;
  wardenOffset?: [number, number];
} = {}): Encounter {
  const [wx, wy] = opts.wardenOffset ?? [1, 0];
  const enc = createEncounter(
    {
      id: 'crusader-weapon-test',
      label: 'Crusader Weapon Test',
      seed: 555,
      warden: {
        pos: cellCenter(wx, wy),
        facing: 'se',
        stats: { maxHp: 2000, damage: 0, moveSpeed: 0, aggroRange: 0 },
      },
      troops: [{
        id: 'crusader',
        pos: cellCenter(0, 0),
        facing: 'se',
        stats: { maxHp: 2000, maxMp: 500, damage: 100, moveSpeed: 0, aggroRange: 99 },
      }],
      waves: [[{
        id: 'foe',
        kind: 'skeleton',
        pos: cellCenter(2, 0),
        facing: 'nw',
        stats: { maxHp: 20000, damage: 0, def: 0, flee: 0, element: 'neutral', moveSpeed: 0, aggroRange: 0 },
      }]],
    },
    {
      skillLevels: { [GUARDIANS_COVENANT]: 1, [GRAND_CROSS_CATHEDRAL]: 1 },
      troopWeapons: opts.weaponId ? { crusader: opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { crusader: opts.activeSkills } : undefined,
      skillMode: 'manual',
    },
  );
  if (opts.wardenHp !== undefined) enc.actors.find((a) => a.id === 'warden')!.hp = opts.wardenHp;
  return enc;
}

function advance(enc: Encounter, ms: number): void {
  const steps = Math.ceil(ms / STEP_MS);
  for (let i = 0; i < steps; i++) stepEncounter(enc, STEP_MS);
}

describe('Crusader Weapon Refactor V2', () => {
  it('maintains exactly 8 obtainable Crusader weapons with exact rarity distribution and chest membership', () => {
    const weapons = Object.values(EQUIPMENT).filter(
      (i) => i.kind === 'weapon' && (i.allowedTroops ?? []).includes('crusader'),
    );
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...CRUSADER_WEAPON_IDS].sort());

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) byRarity[w.rarity]++;
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of CRUSADER_WEAPON_IDS) {
      expect(chestIds.has(id), `${id} should be in treasure chest pool`).toBe(true);
    }
  });

  it('derives all base bonuses accurately including Holy element and damageOfElementPct', () => {
    const bare = deriveStats(CRUSADER_TROOP, ZERO_ATTRS, {});
    const templar = deriveStats(CRUSADER_TROOP, ZERO_ATTRS, { weapon: 'templar-broadsword' });
    expect(templar.damage).toBeGreaterThan(bare.damage + 15);
    expect(templar.weaponElement).toBe('holy');

    const pilgrim = deriveStats(CRUSADER_TROOP, ZERO_ATTRS, { weapon: 'pilgrims-warhammer' });
    expect(pilgrim.maxHp).toBeGreaterThan(bare.maxHp + 20);

    const perma = deriveStats(CRUSADER_TROOP, ZERO_ATTRS, { weapon: 'permafrost-morning-star-bulwark' });
    expect(perma.critDefensePct).toBe(8);

    const sunlit = deriveStats(CRUSADER_TROOP, ZERO_ATTRS, { weapon: 'sunlit-bastion-warhammer' });
    expect(sunlit.maxHp).toBeGreaterThan(Math.round((bare.maxHp + 45) * 1.05)); // +45 HP + +5% Max HP + +4 VIT

    const great = deriveStats(CRUSADER_TROOP, ZERO_ATTRS, { weapon: 'consecrated-greatblade' });
    expect(great.weaponElement).toBe('holy');
    expect(great.damageOfElementPct).toEqual({ holy: 10 });
    expect(great.damageBySkillPct).toEqual({ 'crusader-aegis-reprisal': 25 });

    const dawn = deriveStats(CRUSADER_TROOP, ZERO_ATTRS, { weapon: 'dawnbreaker-mace-aegis' });
    expect(dawn.maxHp).toBe(Math.round((bare.maxHp + 70) * 1.07));
    expect(dawn.critDefensePct).toBe(12);

    const mythic = deriveStats(CRUSADER_TROOP, ZERO_ATTRS, { weapon: 'sanctified-tower-shield-mace' });
    expect(mythic.maxHp).toBeGreaterThan(bare.maxHp + 100);
    expect(mythic.critDefensePct).toBe(18);
  });

  it("Permafrost boosts Guardian's Covenant shield by 20% and Sunlit extends duration by 25%", () => {
    const bare = makeCrusaderEnc({ activeSkills: [GUARDIANS_COVENANT] });
    const perma = makeCrusaderEnc({ weaponId: 'permafrost-morning-star-bulwark', activeSkills: [GUARDIANS_COVENANT] });
    const sunlit = makeCrusaderEnc({ weaponId: 'sunlit-bastion-warhammer', activeSkills: [GUARDIANS_COVENANT] });
    queueManualSkill(bare, 'crusader', GUARDIANS_COVENANT);
    queueManualSkill(perma, 'crusader', GUARDIANS_COVENANT);
    queueManualSkill(sunlit, 'crusader', GUARDIANS_COVENANT);
    advance(bare, 1000);
    advance(perma, 1000);
    advance(sunlit, 1000);
    const bareAmt = bare.actors.find((a) => a.id === 'warden')!.shield!.amount;
    const permaAmt = perma.actors.find((a) => a.id === 'warden')!.shield!.amount;
    expect(permaAmt).toBe(Math.round(bareAmt * 1.2));
    const sunEv = sunlit.events.find((e) => e.type === 'covenant-cast');
    expect(sunEv?.type).toBe('covenant-cast');
    if (sunEv?.type === 'covenant-cast') {
      expect(sunEv.untilMs - sunEv.t).toBeCloseTo(Math.round(CRUSADER_REWORK.covenantDurationMs * 1.25), 5);
    }
  });

  it("Dawnbreaker Mace & Aegis grants +30% Guardian's Covenant shield to allies below 40% HP", () => {
    const bare = makeCrusaderEnc({ activeSkills: [GUARDIANS_COVENANT], wardenHp: 600 });
    const dawn = makeCrusaderEnc({ weaponId: 'dawnbreaker-mace-aegis', activeSkills: [GUARDIANS_COVENANT], wardenHp: 600 });
    queueManualSkill(bare, 'crusader', GUARDIANS_COVENANT);
    queueManualSkill(dawn, 'crusader', GUARDIANS_COVENANT);
    advance(bare, 1000);
    advance(dawn, 1000);
    const bareAmt = bare.actors.find((a) => a.id === 'warden')!.shield!.amount;
    const dawnAmt = dawn.actors.find((a) => a.id === 'warden')!.shield!.amount;
    expect(dawnAmt).toBe(Math.round(bareAmt * 1.3));
    expect(dawn.events.filter((e) => e.type === 'dawnbreakers-protection')).toHaveLength(1);
  });

  it('Sanctified Tower-Shield & Mace raises Divine Bastion following Crusader for 5s (3-tile radius)', () => {
    const enc = makeCrusaderEnc({
      weaponId: DIVINE_BASTION.weaponId,
      activeSkills: [GRAND_CROSS_CATHEDRAL],
      wardenOffset: [2, 0],
    });
    const crusader = enc.actors.find((a) => a.id === 'crusader')!;
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    queueManualSkill(enc, 'crusader', GRAND_CROSS_CATHEDRAL);
    advance(enc, GRAND_CROSS.castMs + 300);
    expect(enc.events.filter((e) => e.type === 'divine-bastion')).toHaveLength(1);
    expect(inDivineBastion(enc, warden)).toBe(true);
    expect(warden.divineBastionActive).toBe(true);

    // Aura follows Crusader
    crusader.pos = cellCenter(6, 0);
    advance(enc, STEP_MS * 2);
    expect(inDivineBastion(enc, warden)).toBe(false);
    warden.pos = cellCenter(5, 0);
    advance(enc, STEP_MS * 2);
    expect(inDivineBastion(enc, warden)).toBe(true);

    // Expires after 5s
    advance(enc, DIVINE_BASTION.durationMs + 500);
    expect(enc.divineBastions).toBeUndefined();
    expect(warden.divineBastionActive).toBe(false);
  });
});
