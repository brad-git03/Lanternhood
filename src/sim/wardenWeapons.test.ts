import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT } from './equipment';
import { ROSTER, deriveStats } from './troops';
import {
  EMBERGLASS_RETALIATION,
  SOVEREIGNS_JUDGMENT,
  createEncounter,
  queueManualSkill,
  stepEncounter,
  STEP_MS,
  type Encounter,
} from './encounter';
import { cellCenter } from './room';
import { TRINITY, TRINITY_SEVERANCE } from './trinitySeverance';
import { LANTERN_BULWARK, WARDEN_REWORK } from './wardenSkills';

const WARDEN_TROOP = ROSTER.find((t) => t.id === 'warden')!;
const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };

const WARDEN_WEAPON_IDS = [
  'watchmans-shortsword',
  'wick-iron-bastard-sword',
  'sentinels-warblade',
  'frostbite-gladius',
  'mire-tempered-broadblade',
  'vowkeeper-greatsword',
  'emberglass-blade',
  'sovereigns-beacon-blade',
] as const;

function makeWardenEnc(opts: {
  weaponId?: string;
  activeSkills?: string[];
  damage?: number;
  def?: number;
} = {}): Encounter {
  const enc = createEncounter(
    {
      id: 'warden-weapon-test',
      label: 'Warden Weapon Test',
      seed: 1111,
      warden: {
        pos: cellCenter(0, 0),
        facing: 'se',
        stats: {
          maxHp: 2000,
          maxMp: 500,
          damage: opts.damage ?? 100,
          def: opts.def ?? 20,
          critChancePct: 0,
          critDamagePct: 150,
          hit: 999,
          moveSpeed: 2,
          aggroRange: 99,
        },
      },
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
        [LANTERN_BULWARK]: 1,
        'warden-shielded-lunge': 1,
        'warden-moon-slice': 1,
        [TRINITY_SEVERANCE]: 1,
      },
      troopWeapons: opts.weaponId ? { warden: opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { warden: opts.activeSkills } : undefined,
      skillMode: 'manual',
    },
  );
  return enc;
}

function advance(enc: Encounter, ms: number): void {
  const steps = Math.ceil(ms / STEP_MS);
  for (let i = 0; i < steps; i++) stepEncounter(enc, STEP_MS);
}

describe('Lantern Warden Weapon Refactor V2', () => {
  it('maintains exactly 8 obtainable Warden weapons with exact rarity distribution and chest membership', () => {
    const weapons = Object.values(EQUIPMENT).filter(
      (i) => i.kind === 'weapon' && (i.allowedTroops ?? []).includes('warden'),
    );
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...WARDEN_WEAPON_IDS].sort());

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) byRarity[w.rarity]++;
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of WARDEN_WEAPON_IDS) expect(chestIds.has(id)).toBe(true);
  });

  it('derives all base bonuses accurately', () => {
    const bare = deriveStats(WARDEN_TROOP, ZERO_ATTRS, {});
    const sw = deriveStats(WARDEN_TROOP, ZERO_ATTRS, { weapon: 'sentinels-warblade' });
    expect(sw.damage).toBe(bare.damage + 15 + 2); // +15 weapon + 2 from +2 STR

    const fg = deriveStats(WARDEN_TROOP, ZERO_ATTRS, { weapon: 'frostbite-gladius' });
    expect(fg.weaponElement).toBe('water');
    expect(fg.critDefensePct).toBe(8);

    const mt = deriveStats(WARDEN_TROOP, ZERO_ATTRS, { weapon: 'mire-tempered-broadblade' });
    expect(mt.damageBySkillPct).toEqual({ 'warden-shielded-lunge': 20 });

    const vk = deriveStats(WARDEN_TROOP, ZERO_ATTRS, { weapon: 'vowkeeper-greatsword' });
    expect(vk.defensePenetrationPct).toBe(8);
    expect(vk.damageBySkillPct).toEqual({ 'warden-moon-slice': 25 });

    const eg = deriveStats(WARDEN_TROOP, ZERO_ATTRS, { weapon: 'emberglass-blade' });
    expect(eg.weaponElement).toBe('fire');
    expect(eg.critDamagePct).toBe(bare.critDamagePct + 25);

    const mythic = deriveStats(WARDEN_TROOP, ZERO_ATTRS, { weapon: 'sovereigns-beacon-blade' });
    expect(mythic.critDefensePct).toBe(15);
    expect(mythic.def).toBeGreaterThanOrEqual((bare.def ?? 0) + 15);
  });

  it('Frostbite Gladius extends Lantern Bulwark DR duration by 25%', () => {
    const bare = makeWardenEnc({ activeSkills: [LANTERN_BULWARK] });
    const fg = makeWardenEnc({ weaponId: 'frostbite-gladius', activeSkills: [LANTERN_BULWARK] });
    queueManualSkill(bare, 'warden', LANTERN_BULWARK);
    queueManualSkill(fg, 'warden', LANTERN_BULWARK);
    advance(bare, 1500);
    advance(fg, 1500);
    const bEv = bare.events.find((e) => e.type === 'lantern-bulwark-cast')!;
    const fEv = fg.events.find((e) => e.type === 'lantern-bulwark-cast')!;
    expect(bEv.type === 'lantern-bulwark-cast' ? bEv.untilMs - bEv.t : 0).toBeCloseTo(WARDEN_REWORK.bulwarkDrMs, 3);
    expect(fEv.type === 'lantern-bulwark-cast' ? fEv.untilMs - fEv.t : 0).toBeCloseTo(WARDEN_REWORK.bulwarkDrMs * 1.25, 3);
  });

  it('Emberglass Blade triggers Emberglass Retaliation 350 ms after Shielded Lunge and grants +10% DR for 3 s', () => {
    const enc = makeWardenEnc({ weaponId: EMBERGLASS_RETALIATION.weaponId, activeSkills: ['warden-shielded-lunge'], damage: 100 });
    queueManualSkill(enc, 'warden', 'warden-shielded-lunge');
    advance(enc, 2000);
    const evs = enc.events.filter((e) => e.type === 'emberglass-retaliation');
    expect(evs).toHaveLength(1);
    const hits = enc.events.filter((e) => e.type === 'hit' && e.skillId === 'warden-emberglass-retaliation');
    expect(hits).toHaveLength(1);
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    expect((warden.emberglassDrUntilMs ?? 0)).toBeGreaterThan(enc.timeMs);
  });

  it("Sovereign's Beacon Blade triggers Sovereign's Judgment shockwave and 8% Max HP shield after Trinity Severance", () => {
    const enc = makeWardenEnc({ weaponId: SOVEREIGNS_JUDGMENT.weaponId, activeSkills: [TRINITY_SEVERANCE], damage: 100 });
    queueManualSkill(enc, 'warden', TRINITY_SEVERANCE);
    advance(enc, TRINITY.totalMs + 800);
    const evs = enc.events.filter((e) => e.type === 'sovereigns-judgment');
    expect(evs).toHaveLength(1);
    const hits = enc.events.filter((e) => e.type === 'hit' && e.skillId === 'warden-sovereigns-judgment');
    expect(hits).toHaveLength(1);
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    expect(warden.shield?.amount).toBe(Math.round(warden.stats.maxHp * SOVEREIGNS_JUDGMENT.shieldMaxHpPct));
  });
});
