import { describe, expect, it } from 'vitest';
import { createEncounter, queueManualSkill, stepEncounter, type Encounter } from './encounter';
import { samuraiHeartseekerCritDamagePct, SKILL_COMBAT_BY_ID } from './combatSkills';
import { createProgression, createTroopProgress, normalizeProgression } from './progression';
import { LEGACY_YOUMUUS_STRIKE, SAMURAI_REWORK, STILLWATER_DRAW } from './samuraiSkills';
import { SKILL_BY_ID } from './skills';

const cellCenter = (gx: number, gy: number) => ({ gx: gx + 0.5, gy: gy + 0.5 });

function makeSamuraiEncounter(equipped: string[]) {
  const enc = createEncounter(
    {
      id: 'samurai-test',
      label: 'Samurai Stillwater Draw Test',
      warden: { pos: cellCenter(-8, 0), facing: 'se' },
      troops: [{ id: 'samurai', pos: cellCenter(-1, 2), facing: 'se' }],
      waves: [
        [
          {
            id: 'dummy',
            kind: 'skeleton',
            pos: cellCenter(1, 2),
            facing: 'nw',
          },
        ],
      ],
    },
    {
      seed: 33,
      skillLevels: {
        'samurai-twin-katana': 1,
        'samurai-crimson-iaido': 1,
        [STILLWATER_DRAW]: 1,
      },
      equippedActiveSkills: {
        samurai: equipped,
      },
    },
  );
  enc.actors = enc.actors.filter((a) => a.id !== 'warden');
  const samurai = enc.actors.find((a) => a.id === 'samurai')!;
  const foe = enc.actors.find((a) => a.id === 'dummy')!;
  samurai.stats.damage = 100;
  samurai.stats.maxMp = 200;
  samurai.mp = 200;
  samurai.stats.hit = 999;
  samurai.stats.critChancePct = 0;
  samurai.stats.castSpeedPct = 0;
  samurai.stats.skillDamagePct = 0;

  foe.stats.maxHp = 50000;
  foe.hp = 50000;
  foe.stats.damage = 1;
  foe.stats.def = 0;
  foe.stats.flee = 0;
  foe.stats.element = 'neutral';
  foe.cooldownMs = 999999;
  foe.stats.moveSpeed = 0;
  return { enc, samurai, foe };
}

function advance(enc: Encounter, ms: number): void {
  const end = enc.timeMs + ms;
  while (enc.timeMs < end) stepEncounter(enc);
}

describe('Samurai Stillwater Draw', () => {
  it('migrates legacy Youmuu\'s Strike to Stillwater Draw in saved progression', () => {
    const raw = createProgression();
    raw.skillLevels[LEGACY_YOUMUUS_STRIKE] = 6;
    raw.skillLevels['samurai-crimson-iaido'] = 3;
    raw.troopProgress.samurai = {
      ...createTroopProgress(),
      activeSkillSlots: [LEGACY_YOUMUUS_STRIKE, 'samurai-crimson-iaido', null],
    };
    const hydrated = normalizeProgression(raw);
    expect(hydrated.skillLevels[STILLWATER_DRAW]).toBe(6);
    expect(hydrated.skillLevels[LEGACY_YOUMUUS_STRIKE]).toBeUndefined();
    expect(hydrated.troopProgress.samurai.activeSkillSlots).toEqual([
      STILLWATER_DRAW,
      'samurai-crimson-iaido',
      null,
    ]);
  });

  it('Normal Crimson Iaido charges in 2.0s and deals 220% ATK total across its strikes', () => {
    const { enc } = makeSamuraiEncounter(['samurai-crimson-iaido']);
    for (let i = 0; i < 120; i++) {
      stepEncounter(enc);
      if (enc.events.some((e) => e.type === 'iaido-charge')) break;
    }
    const chargeEv = enc.events.find((e) => e.type === 'iaido-charge');
    expect(chargeEv && chargeEv.type === 'iaido-charge' && chargeEv.chargeMs).toBe(SAMURAI_REWORK.iaidoBaseChargeMs);

    advance(enc, 2800);
    const hits = enc.events.filter((e) => e.type === 'hit' && e.skillId === 'samurai-crimson-iaido');
    expect(hits.length).toBe(5);
    const totalDmg = hits.reduce((s, h) => s + (h.type === 'hit' ? h.damage : 0), 0);
    expect(totalDmg).toBe(220);
    const slashEv = enc.events.find((e) => e.type === 'iaido-slashes');
    expect(slashEv && slashEv.type === 'iaido-slashes' && slashEv.stillwater).toBeUndefined();
  });

  it('Stillwater Draw empowers the next Crimson Iaido (0.8s charge, 260% ATK total, enhanced visuals, consumed once, no guaranteed crit)', () => {
    const { enc, samurai } = makeSamuraiEncounter([STILLWATER_DRAW, 'samurai-crimson-iaido']);
    // 1. Casts Stillwater Draw first, then immediately starts Crimson Iaido
    for (let i = 0; i < 180; i++) {
      stepEncounter(enc);
      if (enc.events.some((e) => e.type === 'iaido-charge')) break;
    }
    expect(enc.events.some((e) => e.type === 'stillwater-draw-cast')).toBe(true);
    const chargeEv = enc.events.find((e) => e.type === 'iaido-charge');
    expect(chargeEv && chargeEv.type === 'iaido-charge' && chargeEv.chargeMs).toBe(SAMURAI_REWORK.stillwaterIaidoChargeMs);
    // Buff consumed immediately upon starting Crimson Iaido
    expect(samurai.stillwaterDraw).toBeNull();

    advance(enc, 1600);
    const hits = enc.events.filter((e) => e.type === 'hit' && e.skillId === 'samurai-crimson-iaido');
    expect(hits.length).toBe(5);
    const totalDmg = hits.reduce((s, h) => s + (h.type === 'hit' ? h.damage : 0), 0);
    expect(totalDmg).toBe(260);
    // Does not guarantee critical hits
    expect(hits.every((h) => h.type === 'hit' && !h.critical)).toBe(true);
    const slashEv = enc.events.find((e) => e.type === 'iaido-slashes');
    expect(slashEv && slashEv.type === 'iaido-slashes' && slashEv.stillwater).toBe(true);
  });

  it('Death Mark grants +20% for owning Samurai, +10% for other allies (mutually exclusive, fixed), and is prioritized in auto-combat', () => {
    const enc = createEncounter(
      {
        id: 'samurai-death-mark-test',
        label: 'Samurai Death Mark Test',
        warden: { pos: cellCenter(-1, 1), facing: 'se' },
        troops: [{ id: 'samurai', pos: cellCenter(0, 2), facing: 'se' }],
        waves: [[{ id: 'dummy', kind: 'skeleton', pos: cellCenter(1, 2), facing: 'nw' }]],
      },
      {
        seed: 7,
        skillLevels: {
          'samurai-death-mark': 5,
          'samurai-crimson-iaido': 1,
          'warden-sword-swing': 1,
        },
        equippedActiveSkills: {
          samurai: ['samurai-death-mark', 'samurai-crimson-iaido'],
          warden: [],
        },
      },
    );
    const samurai = enc.actors.find((a) => a.id === 'samurai')!;
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    const foe = enc.actors.find((a) => a.id === 'dummy')!;
    for (const h of [samurai, warden]) {
      h.stats.damage = 100;
      h.stats.maxMp = 200;
      h.mp = 200;
      h.stats.hit = 999;
      h.stats.critChancePct = 0;
      h.stats.skillDamagePct = 0;
    }
    foe.stats.maxHp = 50000; foe.hp = 50000; foe.stats.def = 0; foe.stats.flee = 0;
    foe.stats.element = 'fire'; // Shadow vs Fire = 1.0x
    foe.stats.damage = 0; foe.cooldownMs = 999999; foe.stats.moveSpeed = 0;

    // Auto-combat casts Death Mark BEFORE Crimson Iaido.
    for (let i = 0; i < 120; i++) {
      stepEncounter(enc);
      if (enc.events.some((e) => e.type === 'skill-cast')) break;
    }
    const firstCast = enc.events.find((e) => e.type === 'skill-cast' && e.actor === samurai.id);
    expect(firstCast && firstCast.type === 'skill-cast' && firstCast.skillId).toBe('samurai-death-mark');

    // Let Death Mark land and verify owner (+20%) vs ally (+10%) basic hits (fixed despite Death Mark Lv.5).
    advance(enc, 800);
    expect(foe.deathMark).toMatchObject({ bonusPct: 20, allyBonusPct: 10, sourceId: samurai.id });
    enc.skillMode = 'manual';
    warden.pos = cellCenter(1, 1);
    samurai.cooldownMs = 0; samurai.attack = null;
    warden.cooldownMs = 0; warden.attack = null;
    const markStart = enc.events.length;
    advance(enc, 2000);
    const samBasic = enc.events.slice(markStart).find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.attacker === samurai.id && !e.skillId);
    const warBasic = enc.events.slice(markStart).find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.attacker === warden.id && !e.skillId);
    expect(samBasic?.damage).toBe(120); // +20% for owning Samurai
    expect(warBasic?.damage).toBe(110); // +10% for other allies
  });

  it('validates Triple Slash (3x60% ATK, 12 MP), Blade Reversal (0.6s window), Blade Rhythm (+20% ASPD fixed), and Heartseeker (+25..+35 pp crit damage)', () => {
    // Config checks
    expect(SKILL_BY_ID['samurai-triple-slash'].manaCost).toBe(12);
    expect(SKILL_COMBAT_BY_ID['samurai-triple-slash'].damage.atkMul).toBeCloseTo(0.6);
    expect(SKILL_COMBAT_BY_ID['samurai-blade-reversal'].extra.triggerWindowMs).toBe(600);
    expect(samuraiHeartseekerCritDamagePct(1)).toBeCloseTo(25);
    expect(samuraiHeartseekerCritDamagePct(10)).toBeCloseTo(35);

    // Triple Slash deals 3 x 60% ATK = 180 total at 100 ATK and refreshes Blade Rhythm at fixed +20% ASPD even at Lv.10.
    const enc = createEncounter(
      {
        id: 'samurai-kit-test',
        label: 'Samurai Kit Test',
        warden: { pos: cellCenter(-8, 0), facing: 'se' },
        troops: [{ id: 'samurai', pos: cellCenter(0, 2), facing: 'se' }],
        waves: [[
          { id: 'f1', kind: 'skeleton', pos: cellCenter(1, 2), facing: 'nw' },
          { id: 'f2', kind: 'skeleton', pos: cellCenter(0, 1), facing: 'sw' },
        ]],
      },
      {
        seed: 11,
        skillLevels: {
          'samurai-triple-slash': 1,
          'samurai-blade-rhythm': 10,
          'samurai-heartseeker': 10,
        },
        equippedActiveSkills: { samurai: ['samurai-triple-slash'] },
      },
    );
    enc.actors = enc.actors.filter((a) => a.id !== 'warden');
    const sam = enc.actors.find((a) => a.id === 'samurai')!;
    const f1 = enc.actors.find((a) => a.id === 'f1')!;
    const f2 = enc.actors.find((a) => a.id === 'f2')!;
    sam.stats.damage = 100; sam.stats.maxMp = 200; sam.mp = 200; sam.stats.hit = 999;
    sam.stats.critChancePct = 0; sam.stats.critDamagePct = 150; sam.stats.skillDamagePct = 0;
    for (const f of [f1, f2]) {
      f.stats.maxHp = 50000; f.hp = 50000; f.stats.def = 0; f.stats.flee = 0;
      f.stats.element = 'neutral'; f.stats.damage = 0; f.cooldownMs = 999999; f.stats.moveSpeed = 0;
    }
    enc.skillMode = 'manual';
    queueManualSkill(enc, sam.id, 'samurai-triple-slash');
    advance(enc, 900);
    const tsHits = enc.events.filter((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === 'samurai-triple-slash' && e.target === 'f1');
    expect(tsHits).toHaveLength(3);
    expect(tsHits.reduce((s, h) => s + h.damage, 0)).toBe(180);
    expect(sam.bladeRhythm?.speedPct).toBe(20); // fixed +20% even at Lv.10

    // Heartseeker Lv.10 adds exactly +35 pp crit damage (150% + 35% = 185% -> 185 damage on 100 ATK basic) + cosmetic heartseeker-cut.
    sam.stats.critChancePct = 100;
    sam.cooldownMs = 0; sam.attack = null;
    const beforeCrit = enc.events.length;
    advance(enc, 2000);
    const critHit = enc.events.slice(beforeCrit).find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.attacker === sam.id && !e.skillId)!;
    expect(critHit.critical).toBe(true);
    expect(critHit.damage).toBe(185);
    expect(enc.events.slice(beforeCrit).some((e) => e.type === 'heartseeker-cut')).toBe(true);
  });
});
