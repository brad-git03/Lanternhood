import { describe, expect, it } from 'vitest';
import chestsConfig from './treasureChests.config.json';
import { EQUIPMENT } from './equipment';
import { ROSTER, deriveStats } from './troops';
import {
  NIGHTSHADE_MASSACRE,
  VENOMFANG_RUPTURE,
  createEncounter,
  queueManualSkill,
  stepEncounter,
  STEP_MS,
  type Encounter,
} from './encounter';
import { cellCenter } from './room';
import { CUTS, THOUSAND_CUTS } from './thousandCuts';

const ROGUE_TROOP = ROSTER.find((t) => t.id === 'rogue')!;
const ZERO_ATTRS = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };

const ROGUE_WEAPON_IDS = [
  'iron-parrying-dagger',
  'crypt-steel-stiletto',
  'vipers-fang',
  'frostglass-shivs',
  'sunscar-curved-kris',
  'toxic-crescent-blades',
  'venomfang-twin-daggers',
  'nightshade-assassin-blades',
] as const;

function makeRogueEnc(opts: {
  weaponId?: string;
  activeSkills?: string[];
  damage?: number;
  extraFoes?: { id: string; gx: number; gy: number }[];
} = {}): Encounter {
  const enc = createEncounter(
    {
      id: 'rogue-weapon-test',
      label: 'Rogue Weapon Test',
      seed: 1010,
      warden: { pos: cellCenter(-8, 0), facing: 'se', stats: { maxHp: 2000, damage: 0, moveSpeed: 0, aggroRange: 0 } },
      troops: [{
        id: 'rogue',
        pos: cellCenter(0, 0),
        facing: 'se',
        stats: {
          maxHp: 2000,
          maxMp: 500,
          damage: opts.damage ?? 100,
          critChancePct: 0,
          critDamagePct: 150,
          hit: 999,
          moveSpeed: 2,
          aggroRange: 99,
        },
      }],
      waves: [[
        {
          id: 'foe',
          kind: 'skeleton',
          pos: cellCenter(1, 0),
          facing: 'nw',
          stats: { maxHp: 30000, damage: 0, def: 0, flee: 0, element: 'neutral', moveSpeed: 0, aggroRange: 0 },
        },
        ...(opts.extraFoes ?? []).map((f) => ({
          id: f.id,
          kind: 'skeleton' as const,
          pos: cellCenter(f.gx, f.gy),
          facing: 'nw' as const,
          stats: { maxHp: 30000, damage: 0, def: 0, flee: 0, element: 'neutral' as const, moveSpeed: 0, aggroRange: 0 },
        })),
      ]],
    },
    {
      skillLevels: {
        'rogue-backstab': 1,
        'rogue-fan-of-knives': 1,
        'rogue-venom-coating': 1,
        [THOUSAND_CUTS]: 1,
      },
      troopWeapons: opts.weaponId ? { rogue: opts.weaponId } : undefined,
      equippedActiveSkills: opts.activeSkills ? { rogue: opts.activeSkills } : undefined,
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

describe('Rogue Weapon Refactor V2', () => {
  it('maintains exactly 8 obtainable Rogue weapons with exact rarity distribution and chest membership', () => {
    const weapons = Object.values(EQUIPMENT).filter(
      (i) => i.kind === 'weapon' && (i.allowedTroops ?? []).includes('rogue'),
    );
    expect(weapons).toHaveLength(8);
    expect(weapons.map((w) => w.id).sort()).toEqual([...ROGUE_WEAPON_IDS].sort());

    const byRarity = { common: 0, rare: 0, legendary: 0, mythic: 0 };
    for (const w of weapons) byRarity[w.rarity]++;
    expect(byRarity).toEqual({ common: 3, rare: 3, legendary: 1, mythic: 1 });

    const chestIds = new Set(chestsConfig['treasure-chest'].itemIds);
    for (const id of ROGUE_WEAPON_IDS) expect(chestIds.has(id)).toBe(true);
  });

  it('derives all base bonuses accurately', () => {
    const bare = deriveStats(ROGUE_TROOP, ZERO_ATTRS, {});
    const ipd = deriveStats(ROGUE_TROOP, ZERO_ATTRS, { weapon: 'iron-parrying-dagger' });
    expect(ipd.damage).toBe(bare.damage + 12);

    const vf = deriveStats(ROGUE_TROOP, ZERO_ATTRS, { weapon: 'vipers-fang' });
    expect(vf.damage).toBe(bare.damage + 13);
    expect(vf.critDamagePct).toBe(bare.critDamagePct + 10);

    const fg = deriveStats(ROGUE_TROOP, ZERO_ATTRS, { weapon: 'frostglass-shivs' });
    expect(fg.damageBySkillPct).toEqual({ 'rogue-backstab': 25 });

    const sc = deriveStats(ROGUE_TROOP, ZERO_ATTRS, { weapon: 'sunscar-curved-kris' });
    expect(sc.afterSkillDelayReductionPct).toBe(12);

    const tc = deriveStats(ROGUE_TROOP, ZERO_ATTRS, { weapon: 'toxic-crescent-blades' });
    expect(tc.weaponElement).toBe('poison');
    expect(tc.damageOfElementPct?.poison).toBe(10);
    expect(tc.damageBySkillPct).toEqual({ 'rogue-venom-coating': 25 });

    const leg = deriveStats(ROGUE_TROOP, ZERO_ATTRS, { weapon: 'venomfang-twin-daggers' });
    expect(leg.weaponElement).toBe('poison');
    expect(leg.defensePenetrationPct).toBe(10);

    const mythic = deriveStats(ROGUE_TROOP, ZERO_ATTRS, { weapon: 'nightshade-assassin-blades' });
    expect(mythic.defensePenetrationPct).toBe(15);
    expect(mythic.recoveryMs).toBeLessThanOrEqual(bare.recoveryMs);
  });

  it('Sunscar Curved Kris cuts Fan of Knives cooldown by 12%', () => {
    const bare = makeRogueEnc({ activeSkills: ['rogue-fan-of-knives'] });
    const sc = makeRogueEnc({ weaponId: 'sunscar-curved-kris', activeSkills: ['rogue-fan-of-knives'] });
    queueManualSkill(bare, 'rogue', 'rogue-fan-of-knives');
    queueManualSkill(sc, 'rogue', 'rogue-fan-of-knives');
    advance(bare, 1500);
    advance(sc, 1500);
    const bSt = bare.actors.find((a) => a.id === 'rogue')!.skillStates!.find((s) => s.skillId === 'rogue-fan-of-knives')!;
    const sSt = sc.actors.find((a) => a.id === 'rogue')!.skillStates!.find((s) => s.skillId === 'rogue-fan-of-knives')!;
    expect(sSt.remainingMs).toBeLessThan(bSt.remainingMs);
  });

  it('Venomfang Twin-Daggers triggers Venomfang Rupture on an already-poisoned target', () => {
    const enc = makeRogueEnc({ weaponId: VENOMFANG_RUPTURE.weaponId, activeSkills: ['rogue-venom-coating'], damage: 100 });
    const foe = enc.actors.find((a) => a.id === 'foe')!;
    foe.bleed = { source: 'rogue', skillId: 'rogue-venom-coating', damage: 5, nextTickMs: enc.timeMs + 1000, untilMs: enc.timeMs + 5000 };
    queueManualSkill(enc, 'rogue', 'rogue-venom-coating');
    advance(enc, 2500);
    const evs = enc.events.filter((e) => e.type === 'venomfang-rupture');
    expect(evs).toHaveLength(1);
    const hits = enc.events.filter((e) => e.type === 'hit' && e.skillId === 'rogue-venomfang-rupture');
    expect(hits).toHaveLength(1);
  });

  it('Nightshade Assassin Blades launches 5 Nightshade Massacre slashes (max 3 per target) after Thousand Cuts', () => {
    const enc = makeRogueEnc({
      weaponId: NIGHTSHADE_MASSACRE.weaponId,
      activeSkills: [THOUSAND_CUTS],
      damage: 100,
      extraFoes: [{ id: 'f2', gx: 1, gy: 1 }],
    });
    queueManualSkill(enc, 'rogue', THOUSAND_CUTS);
    advance(enc, CUTS.totalMs + NIGHTSHADE_MASSACRE.slashes * NIGHTSHADE_MASSACRE.intervalMs + 800);
    const evs = enc.events.filter((e) => e.type === 'nightshade-massacre');
    expect(evs).toHaveLength(NIGHTSHADE_MASSACRE.slashes);
    const perTarget = new Map<string, number>();
    for (const e of evs) {
      if (e.type === 'nightshade-massacre') perTarget.set(e.target, (perTarget.get(e.target) ?? 0) + 1);
    }
    for (const count of perTarget.values()) expect(count).toBeLessThanOrEqual(NIGHTSHADE_MASSACRE.maxPerTarget);
  });
});
