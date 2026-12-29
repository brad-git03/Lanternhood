import { describe, expect, it } from 'vitest';
import { createEncounter, stepEncounter } from './encounter';
import { createProgression, createTroopProgress, normalizeProgression } from './progression';
import { SKILL_BY_ID } from './skills';
import { SWORD_SLASH } from './swordSlash';
import { TRINITY_SEVERANCE } from './trinitySeverance';
import { LANTERN_BULWARK, LEGACY_LANTERN_FLARE, LEGACY_SWEEPING_CUT, OATHBLADE_FLURRY, WARDEN_REWORK } from './wardenSkills';

const cellCenter = (gx: number, gy: number) => ({ gx: gx + 0.5, gy: gy + 0.5 });

function makeWardenEncounter(opts: {
  equipped: string[];
  atk?: number;
  def?: number;
  critChancePct?: number;
  foeHp?: number;
  foeDamage?: number;
  foeBoss?: 'mini' | 'mvp';
  foeGx?: number;
}) {
  const enc = createEncounter(
    {
      id: 'warden-test',
      label: 'Warden Rework Test',
      warden: { pos: cellCenter(0, 2), facing: 'se' },
      waves: [
        [
          {
            id: 'dummy',
            kind: 'skeleton',
            pos: cellCenter(opts.foeGx ?? 1, 2),
            facing: 'nw',
            ...(opts.foeBoss ? { boss: opts.foeBoss } : {}),
          },
        ],
      ],
    },
    {
      seed: 55,
      skillLevels: {
        'warden-sword-swing': 1,
        'warden-lantern-guard': 1,
        'warden-ember-resolve': 1,
        'warden-shielded-lunge': 1,
        'warden-moon-slice': 1,
        [SWORD_SLASH]: 1,
        [LANTERN_BULWARK]: 1,
        [OATHBLADE_FLURRY]: 1,
      },
      equippedActiveSkills: {
        warden: opts.equipped,
      },
    },
  );
  const warden = enc.actors.find((a) => a.id === 'warden')!;
  const foe = enc.actors.find((a) => a.id === 'dummy')!;
  warden.stats.maxHp = 1000;
  warden.hp = 1000;
  warden.stats.damage = opts.atk ?? 100;
  warden.stats.def = opts.def ?? 0;
  warden.stats.maxMp = 200;
  warden.mp = 200;
  warden.stats.hit = 999;
  warden.stats.critChancePct = opts.critChancePct ?? 0;
  warden.stats.critDamagePct = 150;
  warden.stats.skillDamagePct = 0;

  foe.stats.maxHp = opts.foeHp ?? 50000;
  foe.hp = foe.stats.maxHp;
  foe.stats.damage = opts.foeDamage ?? 1;
  foe.stats.def = 0;
  foe.stats.flee = 0;
  foe.stats.element = 'neutral';
  foe.cooldownMs = 999999;
  return { enc, warden, foe };
}

describe('Warden skill rework', () => {
  it('migrates legacy Lantern Flare and Sweeping Cut in saved progression', () => {
    const raw = createProgression();
    raw.skillLevels[LEGACY_LANTERN_FLARE] = 5;
    raw.skillLevels[LEGACY_SWEEPING_CUT] = 7;
    raw.skillLevels[SWORD_SLASH] = 1;
    raw.troopProgress.warden = {
      ...createTroopProgress(),
      activeSkillSlots: [LEGACY_LANTERN_FLARE, LEGACY_SWEEPING_CUT, SWORD_SLASH],
    };
    const hydrated = normalizeProgression(raw);
    expect(hydrated.skillLevels[LANTERN_BULWARK]).toBe(5);
    expect(hydrated.skillLevels[OATHBLADE_FLURRY]).toBe(7);
    expect(hydrated.skillLevels[LEGACY_LANTERN_FLARE]).toBeUndefined();
    expect(hydrated.skillLevels[LEGACY_SWEEPING_CUT]).toBeUndefined();
    expect(hydrated.troopProgress.warden.activeSkillSlots).toEqual([
      LANTERN_BULWARK,
      OATHBLADE_FLURRY,
      SWORD_SLASH,
    ]);
  });

  it('Lantern Bulwark applies capped DEF scaling before crit, 15% DR for 3s, and 1.5s Taunt vs regular foes', () => {
    // ATK 100, DEF 200 -> min(0.8*200=160, 0.6*100=60) = 60 -> base 160 -> 150% crit = 240 Fire damage
    const { enc, warden, foe } = makeWardenEncounter({
      equipped: [LANTERN_BULWARK],
      atk: 100,
      def: 200,
      critChancePct: 100,
    });
    for (let i = 0; i < 120; i++) {
      stepEncounter(enc);
      if (enc.events.some((e) => e.type === 'lantern-bulwark-cast')) break;
    }
    const castEv = enc.events.find((e) => e.type === 'lantern-bulwark-cast');
    const hitEv = enc.events.find((e) => e.type === 'hit' && e.skillId === LANTERN_BULWARK);
    expect(castEv && castEv.type === 'lantern-bulwark-cast' && castEv.taunted).toEqual(['dummy']);
    expect(hitEv && hitEv.type === 'hit' && hitEv.critical).toBe(true);
    expect(hitEv && hitEv.type === 'hit' && hitEv.damage).toBe(240);
    expect(hitEv && hitEv.type === 'hit' && hitEv.element).toBe('fire');
    expect((warden.wardenBulwarkDrUntilMs ?? 0) - enc.timeMs).toBeCloseTo(WARDEN_REWORK.bulwarkDrMs, -1);
    expect(foe.taunt?.targetId).toBe('warden');
    expect((foe.taunt?.untilMs ?? 0) - enc.timeMs).toBeCloseTo(WARDEN_REWORK.bulwarkTauntMs, -1);
  });

  it('Oathblade Flurry deals 3 x 60% ATK independent crit strikes and trims Sword Slash CD by 2s once per cast', () => {
    const { enc, warden } = makeWardenEncounter({
      equipped: [OATHBLADE_FLURRY, SWORD_SLASH],
      atk: 100,
      critChancePct: 100,
    });
    // Put Sword Slash on 10s remaining cooldown
    const ss = warden.skillStates?.find((s) => s.skillId === SWORD_SLASH);
    if (ss) ss.remainingMs = 10000;

    for (let i = 0; i < 120; i++) {
      stepEncounter(enc);
      if (enc.events.some((e) => e.type === 'oathblade-flurry')) break;
    }
    const hits = enc.events.filter((e) => e.type === 'hit' && e.skillId === OATHBLADE_FLURRY);
    expect(hits.length).toBe(3);
    // 60 * 1.5 crit = 90 per strike
    expect(hits.every((h) => h.type === 'hit' && h.critical && h.damage === 90)).toBe(true);
    const flurryEv = enc.events.find((e) => e.type === 'oathblade-flurry');
    expect(flurryEv && flurryEv.type === 'oathblade-flurry' && flurryEv.anyCrit).toBe(true);
    expect(flurryEv && flurryEv.type === 'oathblade-flurry' && flurryEv.refundMs).toBe(2000);
    // Only 1 refund of 2000ms (not 3 x 2000ms!), so remainingMs ~ 8000 - elapsed
    expect(ss!.remainingMs).toBeGreaterThan(7000);
    expect(ss!.remainingMs).toBeLessThan(8200);
  });

  it('Shielded Lunge scales with capped DEF + 15% DR, Lantern Guard grants min(2*DEF, 15% maxHp) 4s shield, and Ember Resolve triggers once per Guard absorption', () => {
    expect(SKILL_BY_ID['warden-moon-slice']).toMatchObject({ cooldownMs: 7500, manaCost: 12 });
    expect(SKILL_BY_ID['warden-shielded-lunge']).toMatchObject({ cooldownMs: 7500, manaCost: 10 });
    expect(SKILL_BY_ID[SWORD_SLASH]).toMatchObject({ cooldownMs: 20000, manaCost: 10 });
    expect(SKILL_BY_ID['warden-lantern-guard']).toMatchObject({ cooldownMs: 8000, manaCost: 6 });
    expect(SKILL_BY_ID[TRINITY_SEVERANCE]).toMatchObject({ cooldownMs: 50000, manaCost: 35, powerPerLevelPct: 10 });

    // Shielded Lunge: ATK 100, DEF 100 -> 150 + min(100, 75) = 225, plus 15% DR for 3s
    const lungeRun = makeWardenEncounter({
      equipped: ['warden-shielded-lunge'],
      atk: 100,
      def: 100,
      foeGx: 2, // 2 tiles away -> within [1.3, 3.0]
    });
    for (let i = 0; i < 120; i++) {
      stepEncounter(lungeRun.enc);
      if (lungeRun.enc.events.some((e) => e.type === 'hit' && e.skillId === 'warden-shielded-lunge')) break;
    }
    const lHit = lungeRun.enc.events.find((e) => e.type === 'hit' && e.skillId === 'warden-shielded-lunge');
    expect(lHit && lHit.type === 'hit' && lHit.damage).toBe(225);
    expect((lungeRun.warden.wardenBulwarkDrUntilMs ?? 0) - lungeRun.enc.timeMs).toBeCloseTo(3000, -1);

    // Lantern Guard: heavy hit (boss) grants min(2*DEF=200, 15% of 1000=150) = 150 shield for 4s (no duplicate guard DR)
    // Actual damage absorption triggers Ember Resolve once: +2% max HP (20) and +3 MP
    const guardRun = makeWardenEncounter({
      equipped: [],
      def: 100,
      foeDamage: 200,
      foeBoss: 'mini',
    });
    guardRun.warden.hp = 600;
    guardRun.warden.mp = 50;
    guardRun.warden.stats.mpRegenPerSec = 0;
    guardRun.warden.cooldownMs = 999999;
    guardRun.foe.cooldownMs = 0;
    for (let i = 0; i < 120; i++) {
      stepEncounter(guardRun.enc);
      if (guardRun.enc.events.some((e) => e.type === 'heal' && e.skillId === 'warden-ember-resolve')) break;
    }
    const shieldEv = guardRun.enc.events.find((e) => e.type === 'shield' && e.skillId === 'warden-lantern-guard');
    expect(shieldEv && shieldEv.type === 'shield' && shieldEv.amount).toBe(150);
    expect(shieldEv && shieldEv.type === 'shield' ? shieldEv.untilMs - shieldEv.t : 0).toBe(4000);
    expect(guardRun.warden.guard).toBeNull();
    const healEv = guardRun.enc.events.find((e) => e.type === 'heal' && e.skillId === 'warden-ember-resolve');
    expect(healEv && healEv.type === 'heal' && healEv.amount).toBe(20);
    // 50 - 6 (Lantern Guard MP) + 3 (Ember Resolve MP) = 47
    expect(guardRun.warden.mp).toBe(47);
  });
});
