import { describe, expect, it } from 'vitest';
import { createEncounter, stepEncounter, type Encounter } from './encounter';
import { GLACIAL_CATACLYSM } from './glacialCataclysm';
import { applyChill, getChillStacks, lanternChill, lanternPrisonSlow } from './lanternhoodCombat';
import { SKILL_BY_ID } from './skills';

const cellCenter = (gx: number, gy: number) => ({ gx: gx + 0.5, gy: gy + 0.5 });

function makeCryoEncounter(opts?: {
  equipped?: string[];
  foeBoss?: 'mini' | 'mvp' | null;
  matk?: number;
  extraFoes?: Array<{ id: string; gx: number; gy: number; boss?: 'mini' | 'mvp' | null }>;
  skillLevels?: Record<string, number>;
}) {
  const enemies = [
    {
      id: 'dummy',
      kind: 'skeleton' as const,
      pos: cellCenter(1, 2),
      facing: 'nw' as const,
      ...(opts?.foeBoss ? { boss: opts.foeBoss } : {}),
    },
    ...(opts?.extraFoes ?? []).map((e) => ({
      id: e.id,
      kind: 'skeleton' as const,
      pos: cellCenter(e.gx, e.gy),
      facing: 'nw' as const,
      ...(e.boss ? { boss: e.boss } : {}),
    })),
  ];
  const enc = createEncounter(
    {
      id: 'cryo-test',
      label: 'Cryomancer Rebalance Test',
      warden: { pos: cellCenter(-8, 0), facing: 'se' },
      troops: [{ id: 'cryomancer', pos: cellCenter(-1, 2), facing: 'se' }],
      waves: [enemies],
    },
    {
      seed: 101,
      skillLevels: {
        'cryomancer-ice-shard': 1,
        'cryomancer-frost-lance': 1,
        'cryomancer-frostbite-chain': 1,
        'cryomancer-frozen-ground': 1,
        'cryomancer-frozen-heart': 1,
        'cryomancer-glacial-burst': 1,
        'cryomancer-ice-prison': 1,
        'cryomancer-permafrost': 1,
        'cryomancer-cold-efficiency': 1,
        [GLACIAL_CATACLYSM]: 1,
        ...opts?.skillLevels,
      },
      equippedActiveSkills: {
        cryomancer: opts?.equipped ?? [],
      },
    },
  );
  enc.actors = enc.actors.filter((a) => a.id !== 'warden');
  const cryo = enc.actors.find((a) => a.id === 'cryomancer')!;
  const foe = enc.actors.find((a) => a.id === 'dummy')!;
  cryo.stats.magicAttack = opts?.matk ?? 1000;
  cryo.stats.maxMp = 200;
  cryo.mp = 200;
  cryo.stats.mpRegenPerSec = 0;
  cryo.stats.critChancePct = 0;
  cryo.stats.skillDamagePct = 0;
  for (const a of enc.actors) {
    if (a.team === foe.team) {
      a.stats.maxHp = 50000;
      a.hp = 50000;
      a.stats.mdef = 0;
      a.stats.def = 0;
      a.stats.element = 'neutral';
      a.stats.moveSpeed = 0;
      a.cooldownMs = 999999;
    }
  }
  return { enc, cryo, foe };
}

function advance(enc: Encounter, ms: number): void {
  const end = enc.timeMs + ms;
  while (enc.timeMs < end) stepEncounter(enc);
}

describe('Cryomancer rebalance', () => {
  it('verifies updated cooldowns, MP costs, and Frost Lance / Frozen Ground tuning', () => {
    expect(SKILL_BY_ID['cryomancer-frost-lance']).toMatchObject({ cooldownMs: 9000, manaCost: 14 });
    expect(SKILL_BY_ID['cryomancer-frostbite-chain']).toMatchObject({ cooldownMs: 11000, manaCost: 9 });
    expect(SKILL_BY_ID['cryomancer-frozen-ground']).toMatchObject({ cooldownMs: 14000, manaCost: 20 });
    expect(SKILL_BY_ID['cryomancer-frozen-heart']).toMatchObject({ cooldownMs: 24000, manaCost: 12 });
    expect(SKILL_BY_ID['cryomancer-glacial-burst']).toMatchObject({ cooldownMs: 10000, manaCost: 18 });
    expect(SKILL_BY_ID['cryomancer-ice-prison']).toMatchObject({ cooldownMs: 14000, manaCost: 16 });
    expect(SKILL_BY_ID[GLACIAL_CATACLYSM]).toMatchObject({ cooldownMs: 55000, manaCost: 40 });

    // Frost Lance: 180% primary, 125% secondary, 2 Chill stacks each
    const fl = makeCryoEncounter({
      equipped: ['cryomancer-frost-lance'],
      extraFoes: [{ id: 'foe-2', gx: 2, gy: 2 }],
    });
    for (let i = 0; i < 200; i++) {
      stepEncounter(fl.enc);
      const hits = fl.enc.events.filter((e) => e.type === 'hit' && e.skillId === 'cryomancer-frost-lance');
      if (hits.length >= 2) break;
    }
    const flHits = fl.enc.events.filter((e) => e.type === 'hit' && e.skillId === 'cryomancer-frost-lance');
    expect(flHits).toHaveLength(2);
    expect(flHits[0].type === 'hit' && flHits[0].damage).toBe(1800);
    expect(flHits[1].type === 'hit' && flHits[1].damage).toBe(1250);
    expect(getChillStacks(fl.foe, fl.cryo.id, fl.enc.timeMs)).toBe(2);

    // Frozen Ground: 35% MATK per tick, 30% slow regular (10% boss), 1 Chill per tick
    const fg = makeCryoEncounter({ equipped: ['cryomancer-frozen-ground'] });
    for (let i = 0; i < 240; i++) {
      stepEncounter(fg.enc);
      if (fg.enc.events.some((e) => e.type === 'hit' && e.skillId === 'cryomancer-frozen-ground')) break;
    }
    const fgHit = fg.enc.events.find((e) => e.type === 'hit' && e.skillId === 'cryomancer-frozen-ground');
    expect(fgHit && fgHit.type === 'hit' ? fgHit.damage : 0).toBe(350);
    expect(lanternChill(fg.foe, fg.enc.timeMs)).toBeCloseTo(0.70, 3);
  });

  it('validates Glacial Burst shatter formula (no double Frostbitten), splash 80% + Chill, and Cold Efficiency 5 MP + 4s ICD', () => {
    const gb = makeCryoEncounter({
      equipped: ['cryomancer-glacial-burst'],
      extraFoes: [{ id: 'splash', gx: 2, gy: 2 }],
    });
    gb.cryo.mp = 100;
    applyChill(gb.enc, gb.cryo, gb.foe, 5); // triggers Cold Efficiency at t=0 -> 105 MP, ICD until 4000ms
    expect(gb.cryo.mp).toBe(105);
    // Advance past 4s ICD while keeping Chill active
    gb.cryo.cooldownMs = 9999;
    advance(gb.enc, 4100);
    applyChill(gb.enc, gb.cryo, gb.foe, 1); // refresh 5 stacks -> must NOT trigger Cold Efficiency!
    expect(gb.cryo.mp).toBe(105);

    gb.cryo.cooldownMs = 0;
    for (let i = 0; i < 240; i++) {
      stepEncounter(gb.enc);
      if (gb.enc.events.some((e) => e.type === 'hit' && e.skillId === 'cryomancer-glacial-burst')) break;
    }
    const primaryHit = gb.enc.events.find((e) => e.type === 'hit' && e.skillId === 'cryomancer-glacial-burst' && e.target === 'dummy');
    const splashHit = gb.enc.events.find((e) => e.type === 'hit' && e.skillId === 'cryomancer-glacial-burst' && e.target === 'splash');
    // 1.50 + 0.25*5 = 2.75 * 1000 = 2750 (Frostbitten NOT double-applied after consumption)
    expect(primaryHit && primaryHit.type === 'hit' ? primaryHit.damage : 0).toBe(2750);
    expect(splashHit && splashHit.type === 'hit' ? splashHit.damage : 0).toBe(800);
    expect(getChillStacks(gb.foe, gb.cryo.id, gb.enc.timeMs)).toBe(0);
    expect(getChillStacks(gb.enc.actors.find((a) => a.id === 'splash')!, gb.cryo.id, gb.enc.timeMs)).toBe(1);
    // Spent 18 MP on Glacial Burst (105 - 18 = 87), restored 5 MP via Cold Efficiency (>=3 consumed) -> 92 MP
    expect(gb.cryo.mp).toBe(92);
  });

  it('validates Ice Prison 2s Freeze when pre-Frostbitten, 3s boss suppression, and Frostbite Chain 100% Freeze at 5 Chill', () => {
    // Ice Prison against Frostbitten regular enemy -> 2s Freeze + 140% MATK * 1.10 (Frostbitten) = 1540
    const ip = makeCryoEncounter({ equipped: ['cryomancer-ice-prison'] });
    applyChill(ip.enc, ip.cryo, ip.foe, 5);
    for (let i = 0; i < 200; i++) {
      stepEncounter(ip.enc);
      if (ip.enc.events.some((e) => e.type === 'hit' && e.skillId === 'cryomancer-ice-prison')) break;
    }
    const ipHit = ip.enc.events.find((e) => e.type === 'hit' && e.skillId === 'cryomancer-ice-prison');
    expect(ipHit && ipHit.type === 'hit' ? ipHit.damage : 0).toBe(1540);
    expect((ip.foe.freezeUntilMs ?? 0) - ip.enc.timeMs).toBeGreaterThanOrEqual(1900);
    // Post-freeze immunity >= 4s after Freeze ends
    expect((ip.foe.stunResistUntilMs ?? 0) - (ip.foe.freezeUntilMs ?? 0)).toBeGreaterThanOrEqual(4000);

    // Ice Prison against boss -> 3s -15% ASPD/cast speed suppression, no Freeze
    const ipBoss = makeCryoEncounter({ equipped: ['cryomancer-ice-prison'], foeBoss: 'mini' });
    for (let i = 0; i < 200; i++) {
      stepEncounter(ipBoss.enc);
      if (ipBoss.enc.events.some((e) => e.type === 'hit' && e.skillId === 'cryomancer-ice-prison')) break;
    }
    expect(ipBoss.foe.freezeUntilMs ?? 0).toBe(0);
    expect(lanternPrisonSlow(ipBoss.foe, ipBoss.enc.timeMs)).toBe(true);
    expect((ipBoss.foe.lantern?.prisonSlow?.until ?? 0) - ipBoss.enc.timeMs).toBeGreaterThanOrEqual(2900);

    // Frostbite Chain at 5 pre-impact Chill -> guaranteed 100% 1s Freeze + 90% / 70% bounces + Chill
    const fc = makeCryoEncounter({
      equipped: ['cryomancer-frostbite-chain'],
      extraFoes: [{ id: 'foe-2', gx: 2, gy: 2 }],
    });
    applyChill(fc.enc, fc.cryo, fc.foe, 5);
    for (let i = 0; i < 200; i++) {
      stepEncounter(fc.enc);
      const hits = fc.enc.events.filter((e) => e.type === 'hit' && e.skillId === 'cryomancer-frostbite-chain');
      if (hits.length >= 2) break;
    }
    const fcHits = fc.enc.events.filter((e) => e.type === 'hit' && e.skillId === 'cryomancer-frostbite-chain');
    expect(fcHits).toHaveLength(2);
    expect(fcHits[0].type === 'hit' && fcHits[0].damage).toBe(900);
    expect(fcHits[1].type === 'hit' && fcHits[1].damage).toBe(700);
    expect((fc.foe.freezeUntilMs ?? 0) > fc.enc.timeMs).toBe(true);
    expect(getChillStacks(fc.enc.actors.find((a) => a.id === 'foe-2')!, fc.cryo.id, fc.enc.timeMs)).toBe(1);
  });

  it('validates Glacial Cataclysm applies 2 Chill on eruption and 3s boss suppression without freezing bosses', () => {
    const gc = makeCryoEncounter({ equipped: [GLACIAL_CATACLYSM], foeBoss: 'mvp' });
    advance(gc.enc, 1700);
    expect(getChillStacks(gc.foe, gc.cryo.id, gc.enc.timeMs)).toBeGreaterThanOrEqual(2);
    expect(gc.foe.freezeUntilMs ?? 0).toBe(0);
    expect(lanternPrisonSlow(gc.foe, gc.enc.timeMs)).toBe(true);
  });
});
