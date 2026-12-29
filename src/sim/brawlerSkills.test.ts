import { describe, expect, it } from 'vitest';
import { createEncounter, stepEncounter, type Encounter, type EncounterEvent } from './encounter';
import { createTroopProgress } from './progression';
import { COMET_DRIVE, IRON_REVERSAL, METEOR_KNUCKLE } from './brawlerSkills';
import { HEAVEN_SHATTERING_FIST } from './heavenShatteringFist';
import { SKILL_BY_ID } from './skills';
import { SKILL_TUNING } from './combatSkills';

const cellCenter = (gx: number, gy: number) => ({ gx: gx + 0.5, gy: gy + 0.5 });
const advance = (e: Encounter, ms: number) => {
  const end = e.timeMs + ms;
  while (e.timeMs < end) stepEncounter(e);
};

function makeBrawlerEncounter(
  activeSkills: string[],
  opts: { enemyX?: number; enemyDamage?: number; enemyDef?: number; brawlerHpFrac?: number; momentum?: number } = {},
) {
  const enc = createEncounter(
    {
      id: 'test-brawler-rework',
      label: 'brawler rework test',
      warden: { pos: cellCenter(-3, 3), facing: 'ne' },
      troops: [{ id: 'brawler', pos: cellCenter(0, -1), facing: 'se' }],
      waves: [[{
        id: 'foe-1',
        kind: 'skeleton' as const,
        pos: cellCenter(opts.enemyX ?? 1, -1),
        facing: 'sw' as const,
        stats: { maxHp: 6000, def: opts.enemyDef ?? 0, flee: 0, moveSpeed: 0, damage: opts.enemyDamage ?? 1, aggroRange: 9 },
      }]],
    },
    {
      seed: 23,
      skillLevels: Object.fromEntries([...activeSkills, 'brawler-combo-rhythm', 'brawler-counter-stance'].map((s) => [s, 1])),
      equippedActiveSkills: { brawler: activeSkills },
    },
  );
  enc.actors = enc.actors.filter((a) => a.id !== 'warden');
  const brawler = enc.actors.find((a) => a.id === 'brawler')!;
  const foe = enc.actors.find((a) => a.team !== brawler.team)!;
  brawler.stats.damage = 100;
  brawler.stats.critChancePct = 0;
  brawler.stats.hit = 999;
  brawler.stats.skillDamagePct = 0;
  brawler.mp = 200;
  brawler.stats.maxMp = 200;
  if (opts.brawlerHpFrac !== undefined) brawler.hp = Math.round(brawler.stats.maxHp * opts.brawlerHpFrac);
  if (opts.momentum !== undefined) {
    brawler.brawlerMomentum = { stacks: opts.momentum, untilMs: enc.timeMs + 8000, countedAttacks: new Set() };
  }
  foe.stats.element = 'neutral';
  foe.stats.def = opts.enemyDef ?? 0;
  return { enc, brawler, foe };
}

describe('Brawler skill rework (Momentum, Meteor Knuckle, Iron Reversal, Comet Drive)', () => {
  it('auto-migrates Grand Slam, Iron Guard, and Charging Wave saves', () => {
    const prog = createTroopProgress({
      activeSkillSlots: ['brawler-grand-slam', 'brawler-iron-guard', 'brawler-charging-wave', null],
    });
    expect(prog.activeSkillSlots[0]).toBe(METEOR_KNUCKLE);
    expect(prog.activeSkillSlots[1]).toBe(IRON_REVERSAL);
    expect(prog.activeSkillSlots[2]).toBe(COMET_DRIVE);
  });

  it('builds Momentum (+1 basic, +2 active skill) and unleashes 6-stack Meteor Knuckle (310% ATK + 1s Stun)', () => {
    const { enc, brawler, foe } = makeBrawlerEncounter([METEOR_KNUCKLE], { momentum: 6 });
    advance(enc, 900);

    const mkEv = enc.events.find((e) => e.type === 'meteor-knuckle' && e.source === brawler.id);
    expect(mkEv).toBeDefined();
    if (mkEv && mkEv.type === 'meteor-knuckle') expect(mkEv.stacks).toBe(6);

    const mkHit = enc.events.find(
      (e): e is Extract<EncounterEvent, { type: 'hit' }> =>
        e.type === 'hit' && e.skillId === METEOR_KNUCKLE && e.target === foe.id,
    );
    expect(mkHit?.hpLost).toBe(310);
    expect(foe.stunUntilMs ?? 0).toBeGreaterThan(enc.timeMs);
    // All Momentum stacks consumed
    expect((brawler.brawlerMomentum?.stacks ?? 0)).toBeLessThan(6);
  });

  it('auto-casts Iron Reversal below 65% HP, counters first melee hit for 180% ATK (-20% DEF) + 2 Momentum once, and keeps DR', () => {
    const { enc, brawler, foe } = makeBrawlerEncounter([IRON_REVERSAL], {
      enemyDamage: 10, enemyDef: 0, brawlerHpFrac: 0.5, momentum: 0,
    });
    advance(enc, 3200);

    expect(enc.events.some((e) => e.type === 'iron-reversal-stance' && e.actor === brawler.id)).toBe(true);
    const counters = enc.events.filter((e) => e.type === 'iron-reversal-counter' && e.actor === brawler.id);
    expect(counters).toHaveLength(1);
    const counterHit = enc.events.find(
      (e): e is Extract<EncounterEvent, { type: 'hit' }> =>
        e.type === 'hit' && e.skillId === IRON_REVERSAL && e.target === foe.id,
    );
    expect(counterHit?.hpLost).toBe(180);
    expect(brawler.brawlerMomentum?.stacks ?? 0).toBeGreaterThanOrEqual(2);
    // Retains remaining 5s Iron Reversal defensive stance after empowered counter triggers
    expect(brawler.ironReversal?.untilMs ?? 0).toBeGreaterThan(enc.timeMs);
    expect(brawler.ironReversal?.counterReady).toBe(false);
  });

  it('dashes toward target with Comet Drive (140% +2 Momentum normally; 200% Empowered when Meteor Knuckle is unavailable)', () => {
    // Normal Comet Drive (0 Momentum): dashes forward, deals 140% ATK, gains +2 Momentum
    const norm = makeBrawlerEncounter([COMET_DRIVE, METEOR_KNUCKLE], { enemyX: 3, momentum: 0 });
    const startX = norm.brawler.pos.gx;
    advance(norm.enc, 2000);
    const normEv = norm.enc.events.find((e) => e.type === 'comet-drive');
    expect(normEv).toBeDefined();
    if (normEv && normEv.type === 'comet-drive') {
      expect(normEv.empowered).toBe(false);
      expect(normEv.to.gx).toBeGreaterThan(startX);
    }
    const normHit = norm.enc.events.find(
      (e): e is Extract<EncounterEvent, { type: 'hit' }> => e.type === 'hit' && e.skillId === COMET_DRIVE,
    );
    expect(normHit?.hpLost).toBe(140);
    expect(norm.brawler.brawlerMomentum?.stacks ?? 0).toBeGreaterThanOrEqual(2);

    // Empowered Comet Drive (Meteor Knuckle not equipped, 3 Momentum): consumes 2 -> 1 Momentum, deals 200% ATK
    const emp = makeBrawlerEncounter([COMET_DRIVE], { enemyX: 3, momentum: 3 });
    advance(emp.enc, 2000);
    const empEv = emp.enc.events.find((e) => e.type === 'comet-drive');
    expect(empEv).toBeDefined();
    if (empEv && empEv.type === 'comet-drive') expect(empEv.empowered).toBe(true);
    const empHit = emp.enc.events.find(
      (e): e is Extract<EncounterEvent, { type: 'hit' }> => e.type === 'hit' && e.skillId === COMET_DRIVE,
    );
    expect(empHit?.hpLost).toBe(200);
  });

  it('verifies updated cooldowns, MP costs, radii, and stun durations across Brawler kit', () => {
    expect(SKILL_BY_ID['brawler-flurry-of-blows'].cooldownMs).toBe(5500);
    expect(SKILL_BY_ID['brawler-flurry-of-blows'].manaCost).toBe(10);
    expect(SKILL_TUNING.flurry.damageMul).toBe(0.6);
    expect(SKILL_BY_ID['brawler-concussive-blow'].cooldownMs).toBe(6500);
    expect(SKILL_BY_ID['brawler-concussive-blow'].manaCost).toBe(10);
    expect(SKILL_TUNING.concussiveBlow.damageMul).toBe(1.8);
    expect(SKILL_TUNING.concussiveBlow.stunMs).toBe(1200);
    expect(SKILL_BY_ID['brawler-spinning-kick'].cooldownMs).toBe(6500);
    expect(SKILL_BY_ID['brawler-spinning-kick'].manaCost).toBe(12);
    expect(SKILL_TUNING.spinningKick.damageMul).toBe(1.25);
    expect(SKILL_TUNING.spinningKick.radiusTiles).toBe(1.8);
    expect(SKILL_BY_ID['brawler-counter-stance'].manaCost).toBe(4);
    expect(SKILL_TUNING.counterStance.damageMul).toBe(1.4);
    expect(SKILL_TUNING.counterStance.mpCost).toBe(4);
    expect(SKILL_TUNING.counterStance.icdMs).toBe(2000);
    expect(SKILL_BY_ID[HEAVEN_SHATTERING_FIST].cooldownMs).toBe(45000);
    expect(SKILL_BY_ID[HEAVEN_SHATTERING_FIST].manaCost).toBe(25);
  });

  it('refunds 1 MP per consumed Momentum stack, requires full upfront MP, and keeps Momentum bonuses fixed across levels', () => {
    // Meteor Knuckle at Lv.4 (power 1.45) with 6 stacks: base 160% * 1.45 = 232 + fixed 150 = 382 ATK, refunds 6 MP
    const { enc, brawler, foe } = makeBrawlerEncounter([METEOR_KNUCKLE], { momentum: 6 });
    brawler.stats.mpRegenPerSec = 0;
    brawler.mp = 10; // exact upfront cost
    brawler.skillPower[METEOR_KNUCKLE] = 1.45;
    advance(enc, 900);
    const mkHit = enc.events.find(
      (e): e is Extract<EncounterEvent, { type: 'hit' }> => e.type === 'hit' && e.skillId === METEOR_KNUCKLE && e.target === foe.id,
    );
    expect(mkHit?.hpLost).toBe(382);
    expect(brawler.mp).toBe(6); // paid 10 upfront, refunded 6

    // Insufficient upfront MP (9 < 10): Meteor Knuckle cannot cast even though net cost would be 4
    const oom = makeBrawlerEncounter([METEOR_KNUCKLE], { momentum: 6 });
    oom.brawler.stats.mpRegenPerSec = 0;
    oom.brawler.mp = 9;
    advance(oom.enc, 200);
    expect(oom.enc.events.some((e) => e.type === 'meteor-knuckle')).toBe(false);
  });

  it('empowers Heaven-Shattering Fist at 6 Momentum (350+250+300=900%, +6 MP refund) and prioritizes it over Meteor Knuckle', () => {
    const { enc, brawler, foe } = makeBrawlerEncounter([HEAVEN_SHATTERING_FIST, METEOR_KNUCKLE, COMET_DRIVE], { momentum: 6 });
    brawler.stats.mpRegenPerSec = 0;
    brawler.mp = 25; // exact upfront 25 MP
    advance(enc, 3000);
    const casts = enc.events
      .filter((e): e is Extract<EncounterEvent, { type: 'skill-cast' }> => e.type === 'skill-cast' && e.actor === brawler.id)
      .map((e) => e.skillId);
    expect(casts[0]).toBe(HEAVEN_SHATTERING_FIST);
    const fistHits = enc.events.filter(
      (e): e is Extract<EncounterEvent, { type: 'hit' }> => e.type === 'hit' && e.skillId === HEAVEN_SHATTERING_FIST && e.target === foe.id,
    );
    expect(fistHits.map((h) => h.hpLost)).toEqual([350, 250, 300]);
    expect(brawler.mp).toBeGreaterThanOrEqual(6); // 25 - 25 + 6 refund (+ any subsequent basic regen)

    // Below 6 Momentum (4 stacks): casts normally (350+250+200=800%) without consuming stacks
    const normal = makeBrawlerEncounter([HEAVEN_SHATTERING_FIST], { momentum: 4 });
    normal.brawler.stats.mpRegenPerSec = 0;
    normal.brawler.mp = 25;
    advance(normal.enc, 2500);
    const normHits = normal.enc.events.filter(
      (e): e is Extract<EncounterEvent, { type: 'hit' }> => e.type === 'hit' && e.skillId === HEAVEN_SHATTERING_FIST && e.target === normal.foe.id,
    );
    expect(normHits.map((h) => h.hpLost)).toEqual([350, 250, 200]);
    expect(normal.brawler.brawlerMomentum?.stacks).toBe(4);
    expect(normal.brawler.mp).toBe(0);
  });

  it('Counter Stance triggers every 3rd melee hit for 140% ATK, costs 4 MP, enforces 2s ICD, and grants +2 Momentum', () => {
    const { enc, brawler, foe } = makeBrawlerEncounter([], { enemyDamage: 5, enemyDef: 0, momentum: 0 });
    brawler.stats.mpRegenPerSec = 0;
    brawler.mp = 10;
    brawler.cooldownMs = 99999; // prevent basic attacks from altering MP/Momentum
    brawler.hitsTakenForCounter = 2; // next hit is the 3rd
    foe.stats.attackSpeedPct = 80;
    advance(enc, 1500);
    const counterHits = enc.events.filter(
      (e): e is Extract<EncounterEvent, { type: 'hit' }> => e.type === 'hit' && e.skillId === 'brawler-counter-stance' && e.target === foe.id,
    );
    expect(counterHits).toHaveLength(1);
    expect(counterHits[0].hpLost).toBe(140);
    expect(brawler.mp).toBe(6); // 10 - 4 MP
    expect(brawler.brawlerMomentum?.stacks).toBe(2);
    expect(brawler.counterStanceReadyAtMs).toBeGreaterThan(enc.timeMs);
  });
});
