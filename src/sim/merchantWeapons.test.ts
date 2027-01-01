import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT } from './equipment';
import { MERCHANT_TROOP, deriveStats } from './troops';
import {
  BULLION_CATACLYSM,
  GOLDEN_CRUSHING_BLOW,
  createEncounter,
  queueManualSkill,
  stepEncounter,
  STEP_MS,
  type Encounter,
} from './encounter';
import { cellCenter } from './room';
import { FORTUNE, RUNAWAY_FORTUNE } from './runawayFortune';
import { SKILL_TUNING } from './combatSkills';

const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };

const MERCHANT_WEAPON_IDS = [
  'iron-scale-mace',
  'brass-bound-hammer',
  'traders-cleaver',
  'ironwood-woodsman-axe',
  'caravan-halberd-axe',
  'goldweight-warhammer',
  'gilded-ledger-cleaver',
  'bullion-war-greataxe',
] as const;

function makeMerchantEnc(opts: {
  weaponId?: string;
  activeSkills?: string[];
  merchantDamage?: number;
  foeBoss?: 'mini' | 'mvp' | 'field' | null;
} = {}): Encounter {
  const enc = createEncounter(
    {
      id: 'merchant-weapon-test',
      label: 'Merchant Weapon Test',
      seed: 606,
      warden: { pos: cellCenter(-8, 0), facing: 'se', stats: { maxHp: 2000, damage: 0, moveSpeed: 0, aggroRange: 0 } },
      troops: [{
        id: 'merchant',
        pos: cellCenter(0, 0),
        facing: 'se',
        stats: {
          maxHp: 2000,
          maxMp: 500,
          damage: opts.merchantDamage ?? 100,
          critChancePct: 0,
          critDamagePct: 150,
          hit: 999,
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
        'merchant-heavy-overhead': 1,
        'merchant-coin-burst': 1,
        'merchant-greed-is-good': 1,
        [RUNAWAY_FORTUNE]: 1,
      },
      troopWeapons: opts.weaponId ? { merchant: opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { merchant: opts.activeSkills } : undefined,
      skillMode: 'manual',
    },
  );
  const warden = enc.actors.find((a) => a.id === 'warden')!;
  warden.hp = 0;
  warden.state = 'dead';
  if (opts.foeBoss) enc.actors.find((a) => a.id === 'foe')!.boss = opts.foeBoss;
  return enc;
}

function advance(enc: Encounter, ms: number): void {
  const steps = Math.ceil(ms / STEP_MS);
  for (let i = 0; i < steps; i++) stepEncounter(enc, STEP_MS);
}

describe('Merchant Weapon Refactor V2', () => {
  it('maintains exactly 8 obtainable Merchant weapons with exact rarity distribution and chest membership', () => {
    const weapons = Object.values(EQUIPMENT).filter(
      (i) => i.kind === 'weapon' && (i.allowedTroops ?? []).includes('merchant'),
    );
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...MERCHANT_WEAPON_IDS].sort());

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) byRarity[w.rarity]++;
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of MERCHANT_WEAPON_IDS) expect(chestIds.has(id)).toBe(true);
  });

  it('derives all base bonuses accurately', () => {
    const bare = deriveStats(MERCHANT_TROOP, ZERO_ATTRS, {});

    const mace = deriveStats(MERCHANT_TROOP, ZERO_ATTRS, { weapon: 'iron-scale-mace' });
    expect(mace.damage).toBe(bare.damage + 16 + 3); // +16 weapon + 3 from +3 STR

    const ham = deriveStats(MERCHANT_TROOP, ZERO_ATTRS, { weapon: 'brass-bound-hammer' });
    expect(ham.damage).toBe(bare.damage + 12);
    expect(ham.maxHp).toBeGreaterThan(bare.maxHp + 20);

    const cleav = deriveStats(MERCHANT_TROOP, ZERO_ATTRS, { weapon: 'traders-cleaver' });
    expect(cleav.damage).toBe(bare.damage + 14);
    expect(cleav.critDamagePct).toBe(bare.critDamagePct + 15);

    const axe = deriveStats(MERCHANT_TROOP, ZERO_ATTRS, { weapon: 'ironwood-woodsman-axe' });
    expect(axe.defensePenetrationPct).toBe(8);
    expect(axe.damageBySkillPct).toEqual({ 'merchant-heavy-overhead': 25 });

    const halb = deriveStats(MERCHANT_TROOP, ZERO_ATTRS, { weapon: 'caravan-halberd-axe' });
    expect(halb.def).toBe((bare.def ?? 0) + 4);
    expect(halb.maxHp).toBeGreaterThan(bare.maxHp + 45);

    const gw = deriveStats(MERCHANT_TROOP, ZERO_ATTRS, { weapon: 'goldweight-warhammer' });
    expect(gw.critDamagePct).toBe(bare.critDamagePct + 25);
    expect(gw.damageBySkillPct).toEqual({ 'merchant-coin-burst': 25 });

    const leg = deriveStats(MERCHANT_TROOP, ZERO_ATTRS, { weapon: 'gilded-ledger-cleaver' });
    expect(leg.defensePenetrationPct).toBe(12);
    expect(leg.critDamagePct).toBe(bare.critDamagePct + 30);

    const mythic = deriveStats(MERCHANT_TROOP, ZERO_ATTRS, { weapon: 'bullion-war-greataxe' });
    expect(mythic.defensePenetrationPct).toBe(18);
    expect(mythic.damageVsBossPct).toBe(12);
    expect(mythic.critDamagePct).toBe(bare.critDamagePct + 40);
  });

  it('Caravan Halberd-Axe extends Greed is Good coat duration by 25%', () => {
    const bare = makeMerchantEnc({});
    const halb = makeMerchantEnc({ weaponId: 'caravan-halberd-axe' });
    advance(bare, 500);
    advance(halb, 500);
    const bareDur = (bare.actors.find((a) => a.id === 'merchant')!.greedCoatUntilMs ?? 0);
    const halbDur = (halb.actors.find((a) => a.id === 'merchant')!.greedCoatUntilMs ?? 0);
    expect(halbDur - bareDur).toBeCloseTo(Math.round(SKILL_TUNING.greedIsGood.coatDurationMs * 0.25), 5);
  });

  it('Gilded Ledger Cleaver triggers Golden Crushing Blow shockwave 400 ms after Heavy Overhead', () => {
    const enc = makeMerchantEnc({ weaponId: GOLDEN_CRUSHING_BLOW.weaponId, activeSkills: ['merchant-heavy-overhead'], merchantDamage: 100 });
    queueManualSkill(enc, 'merchant', 'merchant-heavy-overhead');
    advance(enc, 2000);
    const evs = enc.events.filter((e) => e.type === 'golden-crushing-blow');
    expect(evs).toHaveLength(1);
    const hits = enc.events.filter((e) => e.type === 'hit' && e.skillId === 'merchant-golden-crushing-blow');
    expect(hits).toHaveLength(1);
    const foe = enc.actors.find((a) => a.id === 'foe')!;
    expect((foe.goldenCrushingDefUntilMs ?? 0)).toBeGreaterThan(enc.timeMs);
  });

  it('Bullion War-Greataxe triggers Bullion Cataclysm slam 600 ms after Runaway Fortune and grants +15% CDMG', () => {
    const enc = makeMerchantEnc({
      weaponId: BULLION_CATACLYSM.weaponId,
      activeSkills: [RUNAWAY_FORTUNE],
      merchantDamage: 100,
      foeBoss: 'mvp',
    });
    const foe = enc.actors.find((a) => a.id === 'foe')!;
    foe.pos = cellCenter(5, 0);
    queueManualSkill(enc, 'merchant', RUNAWAY_FORTUNE);
    advance(enc, FORTUNE.totalMs + BULLION_CATACLYSM.delayMs + 1000);
    const evs = enc.events.filter((e) => e.type === 'bullion-cataclysm');
    expect(evs).toHaveLength(1);
    const hits = enc.events.filter((e) => e.type === 'hit' && e.skillId === 'merchant-bullion-cataclysm');
    expect(hits).toHaveLength(1);
    const merchant = enc.actors.find((a) => a.id === 'merchant')!;
    expect((merchant.bullionCritDmgUntilMs ?? 0)).toBeGreaterThan(enc.timeMs);
  });
});
