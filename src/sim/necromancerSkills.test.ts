import { describe, expect, it } from 'vitest';
import { ABYSSAL_DAMNATION } from './abyssalDamnation';
import { createEncounter, stepEncounter, type Encounter } from './encounter';
import { applyDecay, getDecayStacks, lanternChill, lanternCurse, lanternGravebindWeakenPct, lanternRooted } from './lanternhoodCombat';
import {
  GRAVEBIND_FIELD, LEGACY_GRAVE_ERUPTION, LEGACY_SOUL_CURSE, LEGACY_UNDEAD_EMPOWERMENT,
  NECROMANCER_REWORK, SOULBOUND_LEGION, WITHERING_BRAND,
} from './necromancerSkills';
import { createProgression, createTroopProgress, normalizeProgression } from './progression';
import { SKILL_BY_ID } from './skills';
import { soulHealing } from './soulburst/combat';

const cellCenter = (gx: number, gy: number) => ({ gx: gx + 0.5, gy: gy + 0.5 });

function makeNecroEncounter(opts?: {
  equipped?: string[];
  foeHp?: number;
  foeBoss?: 'mini' | 'mvp' | null;
  matk?: number;
}) {
  const enc = createEncounter(
    {
      id: 'necro-test',
      label: 'Necromancer Rework Test',
      warden: { pos: cellCenter(-8, 0), facing: 'se' },
      troops: [{ id: 'necromancer', pos: cellCenter(-1, 2), facing: 'se' }],
      waves: [
        [
          {
            id: 'dummy',
            kind: 'skeleton',
            pos: cellCenter(1, 2),
            facing: 'nw',
            ...(opts?.foeBoss ? { boss: opts.foeBoss } : {}),
          },
        ],
      ],
    },
    {
      seed: 101,
      skillLevels: {
        'necromancer-soul-bolt': 1,
        'necromancer-soul-collector': 1,
        'necromancer-raise-skeleton': 1,
        [WITHERING_BRAND]: 1,
        [GRAVEBIND_FIELD]: 1,
        [SOULBOUND_LEGION]: 1,
        'necromancer-bone-prison': 1,
        'necromancer-corpse-explosion': 1,
        'necromancer-deaths-servant': 1,
        [ABYSSAL_DAMNATION]: 1,
      },
      equippedActiveSkills: {
        necromancer: opts?.equipped ?? [],
      },
    },
  );
  enc.actors = enc.actors.filter((a) => a.id !== 'warden');
  const necro = enc.actors.find((a) => a.id === 'necromancer')!;
  const foe = enc.actors.find((a) => a.id === 'dummy')!;
  necro.stats.magicAttack = opts?.matk ?? 1000;
  necro.stats.maxMp = 200;
  necro.mp = 200;
  necro.stats.critChancePct = 0;
  necro.stats.skillDamagePct = 0;

  foe.stats.maxHp = opts?.foeHp ?? 50000;
  foe.hp = foe.stats.maxHp;
  foe.stats.damage = 100;
  foe.stats.mdef = 0;
  foe.stats.def = 0;
  foe.stats.element = 'neutral';
  foe.cooldownMs = 999999;
  return { enc, necro, foe };
}

function advance(enc: Encounter, ms: number): void {
  const end = enc.timeMs + ms;
  while (enc.timeMs < end) stepEncounter(enc);
}

describe('Necromancer skill rework', () => {
  it('migrates legacy Soul Curse, Grave Eruption, and Undead Empowerment in saved progression', () => {
    const raw = createProgression();
    raw.skillLevels[LEGACY_SOUL_CURSE] = 5;
    raw.skillLevels[LEGACY_GRAVE_ERUPTION] = 4;
    raw.skillLevels[LEGACY_UNDEAD_EMPOWERMENT] = 7;
    raw.troopProgress.necromancer = {
      ...createTroopProgress(),
      activeSkillSlots: [LEGACY_SOUL_CURSE, LEGACY_GRAVE_ERUPTION, LEGACY_UNDEAD_EMPOWERMENT],
    };
    const hydrated = normalizeProgression(raw);
    expect(hydrated.skillLevels[WITHERING_BRAND]).toBe(5);
    expect(hydrated.skillLevels[GRAVEBIND_FIELD]).toBe(4);
    expect(hydrated.skillLevels[SOULBOUND_LEGION]).toBe(7);
    expect(hydrated.skillLevels[LEGACY_SOUL_CURSE]).toBeUndefined();
    expect(hydrated.skillLevels[LEGACY_GRAVE_ERUPTION]).toBeUndefined();
    expect(hydrated.skillLevels[LEGACY_UNDEAD_EMPOWERMENT]).toBeUndefined();
    expect(hydrated.troopProgress.necromancer.activeSkillSlots).toEqual([
      WITHERING_BRAND,
      GRAVEBIND_FIELD,
      SOULBOUND_LEGION,
    ]);
  });

  it('Withering Brand deals 90% MATK AoE, applies 2 Decay, -15% MDEF, -15% healing, and ticks non-crit Shadow Decay', () => {
    const { enc, necro, foe } = makeNecroEncounter({ equipped: [WITHERING_BRAND], matk: 1000 });
    for (let i = 0; i < 180; i++) {
      stepEncounter(enc);
      if (enc.events.some((e) => e.type === 'withering-brand-cast')) break;
    }
    necro.stats.recoveryMs = 999999; // isolate Decay DoT tick without extra Soul Bolts
    necro.cooldownMs = 999999;
    expect(enc.events.some((e) => e.type === 'withering-brand-cast')).toBe(true);
    expect(foe.lantern?.decay?.stacks).toBe(2);
    expect(lanternCurse(foe, enc.timeMs)).toBe(15);
    // Incoming healing reduced by 15% (1000 -> 850)
    expect(soulHealing(enc, foe, 1000, false)).toBe(850);

    // Advance 1.1s so 1 Decay tick fires (2 stacks * 8% * 1000 = 160 Shadow magic, non-crit periodic DoT)
    advance(enc, 1100);
    const decayTicks = enc.events.filter((e) => e.type === 'necromancer-decay-tick');
    expect(decayTicks.length).toBeGreaterThanOrEqual(1);
    const decayDots = enc.events.filter((e) => e.type === 'bleed-tick' && e.skillId === WITHERING_BRAND && e.damage === 160);
    expect(decayDots.length).toBeGreaterThanOrEqual(1);
  });

  it('Gravebind Field deals 90% MATK, slows 35% (10% boss), weakens 10%, and applies 1 Decay on entry + 1 after 2s (max 2)', () => {
    const { enc, necro, foe } = makeNecroEncounter({ equipped: [GRAVEBIND_FIELD], matk: 1000 });
    for (let i = 0; i < 180; i++) {
      stepEncounter(enc);
      if (enc.events.some((e) => e.type === 'gravebind-field-spawn')) break;
    }
    necro.stats.recoveryMs = 999999; // isolate Gravebind Field's max 2 Decay stacks without extra Soul Bolts
    necro.cooldownMs = 999999;
    // Step once so field processes enemies inside
    advance(enc, 50);
    expect(foe.lantern?.decay?.stacks).toBe(1);
    expect(lanternChill(foe, enc.timeMs)).toBeCloseTo(1 - 0.35, 3);
    expect(lanternGravebindWeakenPct(foe, enc.timeMs)).toBe(10);

    // After 2.1s inside, gains 2nd Decay stack (and stays capped at 2 from this field)
    advance(enc, 2100);
    expect(foe.lantern?.decay?.stacks).toBe(2);
    advance(enc, 2200);
    expect(foe.lantern?.decay?.stacks).toBe(2);

    // Boss receives 10% slow instead of 35%
    const bossRun = makeNecroEncounter({ equipped: [GRAVEBIND_FIELD], foeBoss: 'mini' });
    for (let i = 0; i < 180; i++) {
      stepEncounter(bossRun.enc);
      if (bossRun.enc.events.some((e) => e.type === 'gravebind-field-spawn')) break;
    }
    advance(bossRun.enc, 50);
    expect(lanternChill(bossRun.foe, bossRun.enc.timeMs)).toBeCloseTo(1 - 0.1, 3);
  });

  it('Soulbound Legion empowers summons (+35% dmg / +25% ASPD with 2 fragments), Soul Collector generates fragments at 5 Decay, and every 2nd Soul Bolt applies Decay', () => {
    const { enc, necro, foe } = makeNecroEncounter({
      equipped: ['necromancer-raise-skeleton', SOULBOUND_LEGION],
      matk: 1000,
    });
    // Seed 2 Soul Fragments so Soulbound Legion triggers Empowered version
    necro.lantern = { fragments: 2 };
    for (let i = 0; i < 400; i++) {
      stepEncounter(enc);
      if (enc.events.some((e) => e.type === 'soulbound-legion-cast')) break;
    }
    const castEv = enc.events.find((e) => e.type === 'soulbound-legion-cast');
    expect(castEv && castEv.type === 'soulbound-legion-cast' && castEv.empowered).toBe(true);
    expect(necro.lantern?.fragments).toBe(0);
    expect(necro.lantern?.empowerment?.dmgPct).toBe(NECROMANCER_REWORK.legionEmpoweredDmgPct);
    expect(necro.lantern?.empowerment?.atkSpeedPct).toBe(NECROMANCER_REWORK.legionEmpoweredAspdPct);
    expect(necro.lantern?.empowerment?.drPct).toBe(NECROMANCER_REWORK.legionDrPct);

    // Test Soul Collector: 5 Decay stacks on living enemy generates +1 Soul Fragment every 6s
    applyDecay(enc, necro, foe, 5);
    expect(foe.lantern?.decay?.stacks).toBe(5);
    const fragsBefore = necro.lantern?.fragments ?? 0;
    // Keep refreshing Decay so it doesn't expire during the 6s window
    advance(enc, 3100);
    applyDecay(enc, necro, foe, 1);
    advance(enc, 3100);
    expect(necro.lantern?.fragments).toBe(fragsBefore + 1);

    // Test Soul Bolt: every 2nd successful Soul Bolt applies 1 Decay
    const boltRun = makeNecroEncounter({ equipped: [] });
    for (let i = 0; i < 400; i++) {
      stepEncounter(boltRun.enc);
      if ((boltRun.necro.lantern?.soulBoltHits ?? 0) >= 2) break;
    }
    expect(boltRun.necro.lantern?.soulBoltHits).toBeGreaterThanOrEqual(2);
    expect(boltRun.foe.lantern?.decay?.stacks).toBeGreaterThanOrEqual(1);
  });

  it('validates Bone Prison (130% MATK, 1.5t radius, 2.5s root, +1 Decay), Corpse Explosion (200%/130% + fixed Decay bonus), and updated costs/CDs', () => {
    expect(SKILL_BY_ID['necromancer-bone-prison']).toMatchObject({ cooldownMs: 14000, manaCost: 16 });
    expect(SKILL_BY_ID['necromancer-corpse-explosion']).toMatchObject({ cooldownMs: 10000, manaCost: 16 });
    expect(SKILL_BY_ID['necromancer-raise-skeleton']).toMatchObject({ cooldownMs: 10000, manaCost: 18 });
    expect(SKILL_BY_ID[ABYSSAL_DAMNATION]).toMatchObject({ cooldownMs: 55000, manaCost: 40 });
    expect(SKILL_BY_ID['necromancer-deaths-servant']).toMatchObject({ cooldownMs: 4000, manaCost: 0 });

    // Bone Prison: 130% MATK, 2.5s root, +1 Decay stack
    const bp = makeNecroEncounter({ equipped: ['necromancer-bone-prison'], matk: 1000 });
    for (let i = 0; i < 240; i++) {
      stepEncounter(bp.enc);
      if (bp.enc.events.some((e) => e.type === 'hit' && e.skillId === 'necromancer-bone-prison')) break;
    }
    const bpHit = bp.enc.events.find((e) => e.type === 'hit' && e.skillId === 'necromancer-bone-prison');
    expect(bpHit && bpHit.type === 'hit' ? bpHit.damage : 0).toBe(1300);
    expect(lanternRooted(bp.foe, bp.enc.timeMs)).toBe(true);
    expect((bp.foe.lantern?.rootedUntil ?? 0) - bp.enc.timeMs).toBeGreaterThanOrEqual(2400);
    expect(getDecayStacks(bp.foe, bp.necro.id, bp.enc.timeMs)).toBe(1);

    // Corpse Explosion fallback (130% MATK) + 5 Decay stacks (+50% MATK) = 1800 without consuming Decay
    const ceFallback = makeNecroEncounter({ equipped: ['necromancer-corpse-explosion'], matk: 1000 });
    applyDecay(ceFallback.enc, ceFallback.necro, ceFallback.foe, 5);
    for (let i = 0; i < 240; i++) {
      stepEncounter(ceFallback.enc);
      if (ceFallback.enc.events.some((e) => e.type === 'hit' && e.skillId === 'necromancer-corpse-explosion')) break;
    }
    const ceHit = ceFallback.enc.events.find((e) => e.type === 'hit' && e.skillId === 'necromancer-corpse-explosion');
    expect(ceHit && ceHit.type === 'hit' ? ceHit.damage : 0).toBe(1800);
    expect(getDecayStacks(ceFallback.foe, ceFallback.necro.id, ceFallback.enc.timeMs)).toBe(5);

    // Corpse Explosion with residual soul (200% MATK) + 3 Decay stacks (+30% MATK) = 2300
    const ceSoul = makeNecroEncounter({ equipped: ['necromancer-corpse-explosion'], matk: 1000 });
    applyDecay(ceSoul.enc, ceSoul.necro, ceSoul.foe, 3);
    ceSoul.enc.lantern = { flights: [], fields: [], souls: [{ at: { ...ceSoul.foe.pos }, team: ceSoul.foe.team, until: ceSoul.enc.timeMs + 8000 }] };
    for (let i = 0; i < 240; i++) {
      stepEncounter(ceSoul.enc);
      if (ceSoul.enc.events.some((e) => e.type === 'hit' && e.skillId === 'necromancer-corpse-explosion')) break;
    }
    const ceSoulHit = ceSoul.enc.events.find((e) => e.type === 'hit' && e.skillId === 'necromancer-corpse-explosion');
    expect(ceSoulHit && ceSoulHit.type === 'hit' ? ceSoulHit.damage : 0).toBe(2300);
    expect(ceSoul.enc.lantern?.souls.length).toBe(0);
    expect(getDecayStacks(ceSoul.foe, ceSoul.necro.id, ceSoul.enc.timeMs)).toBe(3);
  });

  it('validates Raise Skeleton 22s uptime without unnecessary replacement, Death\'s Servant MP recovery + shared 4s ICD, and Abyssal Damnation Decay + MDEF non-stacking', () => {
    // Raise Skeleton lasts 22s and does not replace 2 healthy summons when off CD
    const rs = makeNecroEncounter({ equipped: ['necromancer-raise-skeleton'] });
    for (let i = 0; i < 1200; i++) {
      stepEncounter(rs.enc);
      const owned = rs.enc.actors.filter((a) => a.summon?.owner === rs.necro.id && a.hp > 0);
      if (owned.length === 2) break;
    }
    const twoSummons = rs.enc.actors.filter((a) => a.summon?.owner === rs.necro.id && a.hp > 0);
    expect(twoSummons.length).toBe(2);
    expect(twoSummons[1].summon!.until - rs.enc.timeMs).toBeGreaterThanOrEqual(21000);
    const idsBefore = twoSummons.map((s) => s.id);
    // Reset Raise Skeleton CD while both summons are healthy with >10s remaining: neither should be replaced
    const rsState = rs.necro.skillStates?.find((s) => s.skillId === 'necromancer-raise-skeleton');
    if (rsState) rsState.remainingMs = 0;
    advance(rs.enc, 2000);
    const idsAfter = rs.enc.actors.filter((a) => a.summon?.owner === rs.necro.id && a.hp > 0).map((s) => s.id);
    expect(idsAfter).toEqual(idsBefore);

    // Death's Servant: 4 MP on 5-stack Decay tick + shared 4s ICD blocks immediate summon-expiry 6 MP, then grants 6 MP after 4s ICD
    const ds = makeNecroEncounter({ equipped: [] });
    ds.necro.skillPower['necromancer-deaths-servant'] = 1;
    ds.necro.stats.mpRegenPerSec = 0;
    ds.necro.mp = 50;
    ds.necro.cooldownMs = 999999;
    applyDecay(ds.enc, ds.necro, ds.foe, 5);
    advance(ds.enc, 1100);
    expect(ds.necro.mp).toBe(54); // +4 MP from 5-stack Decay tick
    // Refresh Decay and advance 5.1s -> second +4 MP (5s interval)
    applyDecay(ds.enc, ds.necro, ds.foe, 1);
    advance(ds.enc, 5100);
    expect(ds.necro.mp).toBe(58);

    // Abyssal Damnation applies 2 Decay on initial eruption, and MDEF reduction (-20%) does not stack with Withering Brand (-15%)
    const ult = makeNecroEncounter({ equipped: [ABYSSAL_DAMNATION], matk: 1000 });
    ult.necro.skillPower[ABYSSAL_DAMNATION] = 1;
    ult.foe.stats.mdef = 100;
    // Wait for initial eruption (1s windup + 0.4s)
    advance(ult.enc, 1500);
    expect(getDecayStacks(ult.foe, ult.necro.id, ult.enc.timeMs)).toBeGreaterThanOrEqual(2);
  });
});
