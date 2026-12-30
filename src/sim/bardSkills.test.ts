import { describe, expect, it } from 'vitest';
import { createEncounter, queueManualSkill, stepEncounter, type Encounter } from './encounter';
import { BARD_REWORK, LEGACY_LULLABY, TEMPO_BREAK } from './bardSkills';
import { createProgression, createTroopProgress, normalizeProgression } from './progression';
import { SKILL_BY_ID } from './skills';

const cellCenter = (gx: number, gy: number) => ({ gx: gx + 0.5, gy: gy + 0.5 });

function advance(enc: Encounter, ms: number): void {
  const end = enc.timeMs + ms;
  while (enc.timeMs < end) stepEncounter(enc);
}

describe('Bard Tempo Break', () => {
  it('migrates legacy Lullaby to Tempo Break in saved progression and matches config specs', () => {
    const raw = createProgression();
    raw.skillLevels[LEGACY_LULLABY] = 5;
    raw.skillLevels['bard-battle-song'] = 1;
    raw.troopProgress.bard = {
      ...createTroopProgress(),
      activeSkillSlots: [LEGACY_LULLABY, 'bard-battle-song', null],
    };
    const hydrated = normalizeProgression(raw);
    expect(hydrated.skillLevels[TEMPO_BREAK]).toBe(5);
    expect(hydrated.skillLevels[LEGACY_LULLABY]).toBeUndefined();
    expect(hydrated.troopProgress.bard.activeSkillSlots).toEqual([
      TEMPO_BREAK,
      'bard-battle-song',
      null,
    ]);

    const def = SKILL_BY_ID[TEMPO_BREAK];
    expect(def.name).toBe('Tempo Break');
    expect(def.cooldownMs).toBe(12000);
    expect(def.manaCost).toBe(12);
    expect(def.element).toBe('wind');
  });

  it('deals 90% MATK Wind AoE in 2.5t radius, cuts ASPD/Cast Speed by 15% (8% vs bosses) for 4s, and persists through damage', () => {
    const enc = createEncounter(
      {
        id: 'bard-tempo-break-test',
        label: 'Bard Tempo Break Test',
        warden: { pos: cellCenter(-2, 0), facing: 'se' },
        troops: [{ id: 'bard', pos: cellCenter(-2, 2), facing: 'se' }],
        waves: [[
          { id: 'near', kind: 'skeleton', pos: cellCenter(1, 2), facing: 'nw' },
          { id: 'boss-near', kind: 'skeleton', pos: cellCenter(2, 2), facing: 'nw', boss: 'mini' },
          { id: 'far', kind: 'skeleton', pos: cellCenter(5, 2), facing: 'nw' },
        ]],
      },
      {
        seed: 42,
        skillLevels: {
          'bard-sound-wave': 1,
          [TEMPO_BREAK]: 1,
          'warden-sword-swing': 1,
        },
        equippedActiveSkills: {
          bard: [TEMPO_BREAK],
          warden: [],
        },
      },
    );

    const bard = enc.actors.find((a) => a.id === 'bard')!;
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    const near = enc.actors.find((a) => a.id === 'near')!;
    const bossNear = enc.actors.find((a) => a.id === 'boss-near')!;
    const far = enc.actors.find((a) => a.id === 'far')!;

    bard.stats.magicAttack = 100;
    bard.stats.maxMp = 200;
    bard.mp = 200;
    bard.stats.hit = 999;
    bard.stats.critChancePct = 0;
    bard.stats.skillDamagePct = 0;

    warden.stats.damage = 25;
    warden.stats.hit = 999;
    warden.stats.critChancePct = 0;
    warden.pos = cellCenter(1, 1);

    for (const f of [near, bossNear, far]) {
      f.stats.maxHp = 50000;
      f.hp = 50000;
      f.stats.def = 0;
      f.stats.mdef = 0;
      f.stats.flee = 0;
      f.stats.element = 'neutral';
      f.stats.damage = 1;
      f.cooldownMs = 999999;
      f.stats.moveSpeed = 0;
    }

    enc.skillMode = 'manual';
    queueManualSkill(enc, bard.id, TEMPO_BREAK);
    advance(enc, 1200);

    const castEv = enc.events.find((e) => e.type === 'tempo-break-cast');
    expect(castEv).toBeDefined();

    // 90% MATK = 90 damage to both enemies within 2.5 tiles; far enemy (4 tiles away) untouched
    const hits = enc.events.filter(
      (e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === TEMPO_BREAK,
    );
    expect(hits.map((h) => h.target).sort()).toEqual(['boss-near', 'near']);
    expect(hits.every((h) => h.damage === 90)).toBe(true);

    // 15% ASPD & Cast Speed cut on regular enemy; 8% on boss; 4s duration
    expect(near.tempoBreak).toMatchObject({
      aspdCutPct: BARD_REWORK.tempoBreakAspdCutPct,
      castCutPct: BARD_REWORK.tempoBreakCastCutPct,
    });
    expect(bossNear.tempoBreak).toMatchObject({
      aspdCutPct: BARD_REWORK.tempoBreakBossAspdCutPct,
      castCutPct: BARD_REWORK.tempoBreakBossCastCutPct,
    });
    expect(far.tempoBreak ?? null).toBeNull();

    // Unlike Sleep, continuous party damage does NOT break Tempo Break
    const beforeHits = enc.events.length;
    advance(enc, 1500);
    const wardenHits = enc.events
      .slice(beforeHits)
      .filter((e) => e.type === 'hit' && e.attacker === warden.id && e.target === 'near');
    expect(wardenHits.length).toBeGreaterThan(0);
    expect(near.tempoBreak).not.toBeNull();

    // Expires cleanly after 4 seconds
    advance(enc, 3200);
    expect(near.tempoBreak).toBeNull();
    expect(bossNear.tempoBreak).toBeNull();
  });

  it('validates Sound Wave (2 + 65% MATK), Battle Song (6s/12s CD/fixed +20%), Hymn of Focus (12 MP/fixed +15 pp), and Inspiring Aura per-ally 15s ICD', () => {
    expect(SKILL_BY_ID['bard-battle-song'].cooldownMs).toBe(12000);
    expect(SKILL_BY_ID['bard-battle-song'].manaCost).toBe(12);
    expect(SKILL_BY_ID['bard-hymn-of-focus'].cooldownMs).toBe(10000);
    expect(SKILL_BY_ID['bard-hymn-of-focus'].manaCost).toBe(12);
    expect(SKILL_BY_ID['bard-inspiring-aura'].manaCost).toBe(0);

    const enc = createEncounter(
      {
        id: 'bard-aura-test',
        label: 'Bard Aura Test',
        warden: { pos: cellCenter(-2, 0), facing: 'se' },
        troops: [{ id: 'bard', pos: cellCenter(-2, 2), facing: 'se' }],
        waves: [[{ id: 'f1', kind: 'skeleton', pos: cellCenter(1, 2), facing: 'nw' }]],
      },
      {
        seed: 5,
        skillLevels: {
          'bard-sound-wave': 1,
          'bard-battle-song': 10,
          'bard-hymn-of-focus': 10,
          'bard-inspiring-aura': 10,
        },
        equippedActiveSkills: {
          bard: ['bard-battle-song', 'bard-hymn-of-focus'],
          warden: [],
        },
      },
    );
    const bard = enc.actors.find((a) => a.id === 'bard')!;
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    const foe = enc.actors.find((a) => a.id === 'f1')!;

    // No wave-start Inspiring Aura shield anymore!
    expect(enc.events.some((e) => e.type === 'shield' && e.skillId === 'bard-inspiring-aura')).toBe(false);

    bard.stats.magicAttack = 100; bard.stats.maxHp = 500; bard.hp = 500;
    bard.stats.maxMp = 200; bard.mp = 200; bard.stats.hit = 999; bard.stats.critChancePct = 0; bard.stats.skillDamagePct = 0;
    warden.stats.maxHp = 2000; warden.hp = 2000; warden.stats.damage = 1; warden.cooldownMs = 999999;
    foe.stats.maxHp = 50000; foe.hp = 50000; foe.stats.mdef = 0; foe.stats.flee = 0; foe.stats.element = 'neutral';
    foe.stats.damage = 0; foe.cooldownMs = 999999; foe.stats.moveSpeed = 0;

    // 1. Sound Wave deals 2 + 65% MATK = 67 at 100 MATK.
    enc.skillMode = 'manual';
    advance(enc, 1200);
    const sw = enc.events.find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.attacker === bard.id && !e.skillId)!;
    expect(sw.damage).toBe(67);

    // 2. Battle Song grants fixed +20% ASPD/Cast Speed for 6s and triggers Inspiring Aura:
    //    Bard shield = min(60, 8% of 500 = 40) = 40; Warden shield = min(60, 8% of 2000 = 160) = 60.
    bard.cooldownMs = 0; bard.attack = null;
    queueManualSkill(enc, bard.id, 'bard-battle-song');
    advance(enc, 800);
    expect(warden.songBuff).toMatchObject({ attackSpeedPct: 20, castSpeedPct: 20 });
    expect(bard.shield?.amount).toBe(40);
    expect(warden.shield?.amount).toBe(60);

    // 3. Hymn of Focus grants fixed +15 pp CRIT for 4s, but Inspiring Aura is on 15s per-ally ICD so does NOT re-shield.
    const shieldsBeforeHymn = enc.events.filter((e) => e.type === 'shield' && e.skillId === 'bard-inspiring-aura').length;
    bard.cooldownMs = 0; bard.attack = null;
    queueManualSkill(enc, bard.id, 'bard-hymn-of-focus');
    advance(enc, 800);
    expect(warden.focusBuff?.critChancePct).toBe(15);
    const shieldsAfterHymn = enc.events.filter((e) => e.type === 'shield' && e.skillId === 'bard-inspiring-aura').length;
    expect(shieldsAfterHymn).toBe(shieldsBeforeHymn);
  });

  it('prioritizes Discord (2+80% MATK, fixed -10%) before Resonant Chord (+20% vs own Discord) and triggers Encore on 3 regular active casts with 4s ICD', () => {
    const enc = createEncounter(
      {
        id: 'bard-discord-encore-test',
        label: 'Bard Discord & Encore Test',
        warden: { pos: cellCenter(-2, 0), facing: 'se' },
        troops: [{ id: 'bard', pos: cellCenter(-2, 2), facing: 'se' }],
        waves: [[
          { id: 'f1', kind: 'skeleton', pos: cellCenter(1, 2), facing: 'nw' },
          { id: 'f2', kind: 'skeleton', pos: cellCenter(1, 1), facing: 'nw' },
        ]],
      },
      {
        seed: 9,
        skillLevels: {
          'bard-discord': 1,
          'bard-resonant-chord': 1,
          'bard-battle-song': 1,
          'bard-hymn-of-focus': 1,
          'bard-encore': 1,
          'warden-tempered-strike': 1,
          'warden-trinity-severance': 1,
        },
        equippedActiveSkills: {
          bard: ['bard-discord', 'bard-resonant-chord', 'bard-battle-song'],
          warden: ['warden-tempered-strike', 'warden-trinity-severance'],
        },
      },
    );
    const bard = enc.actors.find((a) => a.id === 'bard')!;
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    const f1 = enc.actors.find((a) => a.id === 'f1')!;
    const f2 = enc.actors.find((a) => a.id === 'f2')!;

    bard.stats.magicAttack = 100; bard.stats.maxMp = 200; bard.mp = 100;
    bard.stats.hit = 999; bard.stats.critChancePct = 0; bard.stats.skillDamagePct = 0;
    for (const f of [f1, f2]) {
      f.stats.maxHp = 50000; f.hp = 50000; f.stats.mdef = 0; f.stats.flee = 0;
      f.stats.element = 'fire'; // Shadow & Wind vs Fire = 1.0x
      f.stats.damage = 0; f.cooldownMs = 999999; f.stats.moveSpeed = 0;
    }

    // Put Battle Song on CD so auto-combat chooses between Discord and Resonant Chord: MUST pick Discord first!
    bard.skillStates!.find((s) => s.skillId === 'bard-battle-song')!.remainingMs = 5000;
    for (let i = 0; i < 60; i++) {
      stepEncounter(enc);
      if (enc.events.some((e) => e.type === 'skill-cast' && e.actor === bard.id)) break;
    }
    const firstCast = enc.events.find((e) => e.type === 'skill-cast' && e.actor === bard.id);
    expect(firstCast && firstCast.type === 'skill-cast' && firstCast.skillId).toBe('bard-discord');

    // Wait for Discord projectile to hit f1: 2 + 80% MATK = 82 damage, -10% outgoing damage.
    enc.skillMode = 'manual';
    advance(enc, 1200);
    const discHit = enc.events.find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === 'bard-discord')!;
    expect(discHit.damage).toBe(82);
    expect(f1.discordDebuff?.reductionPct).toBe(10);

    // Cast Resonant Chord: f1 has this Bard's Discord -> (2 + 45) * 1.2 = 56; f2 has no Discord -> 47!
    bard.cooldownMs = 0; bard.attack = null;
    queueManualSkill(enc, bard.id, 'bard-resonant-chord');
    advance(enc, 900);
    const rcF1 = enc.events.find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === 'bard-resonant-chord' && e.target === 'f1')!;
    const rcF2 = enc.events.find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === 'bard-resonant-chord' && e.target === 'f2')!;
    expect(rcF1.damage).toBe(Math.round(47 * 1.2));
    expect(rcF2.damage).toBe(47);

    // Encore: 2 regular casts done (Discord + Resonant Chord). Set Warden regular & ultimate CDs, and Bard own CD.
    // 3rd regular active cast (Battle Song) triggers Encore: +5 MP to Bard, -1000ms to Warden's regular active ONLY (not ultimate, not Bard's own CD).
    const wReg = warden.skillStates!.find((s) => s.skillId === 'warden-tempered-strike')!;
    const wUlt = warden.skillStates!.find((s) => s.skillId === 'warden-trinity-severance')!;
    const bOwn = bard.skillStates!.find((s) => s.skillId === 'bard-discord')!;
    wReg.remainingMs = 5000;
    wUlt.remainingMs = 20000;
    bOwn.remainingMs = 5000;
    bard.skillStates!.find((s) => s.skillId === 'bard-battle-song')!.remainingMs = 0;
    bard.mp = 100;
    bard.cooldownMs = 0; bard.attack = null;
    queueManualSkill(enc, bard.id, 'bard-battle-song');
    stepEncounter(enc);
    // Paid 12 MP for Battle Song, restored +5 MP from Encore => 93 MP
    expect(bard.mp).toBe(93);
    // Warden regular active CD trimmed by 1000ms (plus 1 tick), ultimate & Bard own CD NOT trimmed by 1000ms
    expect(wReg.remainingMs).toBeLessThan(4100);
    expect(wUlt.remainingMs).toBeGreaterThan(19500);
    expect(bOwn.remainingMs).toBeGreaterThan(4500);
  });
});
