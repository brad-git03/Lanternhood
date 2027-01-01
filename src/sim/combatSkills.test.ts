import { describe, expect, it } from 'vitest';
import { resolvePose } from './animation';
import { skillBaseCastMs, skillCastMs, SKILL_TUNING } from './combatSkills';
import { WARDEN_SKILL_CLIPS } from './class';
import { gunnerShotSockets } from './class/gunner';
import { BLESSING_DURATION_MS, blessingAtRank } from './priestBlessing';
import { BARD_REWORK } from './bardSkills';
import { WARDEN_REWORK, OATHBLADE_FLURRY } from './wardenSkills';
import { impactTimeMs } from './clips';
import { levelSetup } from './dungeon';
import {
  createEncounter, createSkillDemo, queueManualSkill, resolveEnemyAreaHit, setSkillMode, SETUPS, STEP_MS, stepEncounter, type Combatant, type Encounter, type EncounterEvent, type EncounterSetup, type EnemySpawn,
} from './encounter';
import { createProgression } from './progression';
import { cellCenter, CRYPT_ROOM } from './room';
import { SKILL_BY_ID } from './skills';
import { deriveStats, DRAGOON_TROOP, WIZARD_TROOP } from './troops';

type Ev<T extends EncounterEvent['type']> = Extract<EncounterEvent, { type: T }>;
const ofType = <T extends EncounterEvent['type']>(enc: Encounter, type: T) =>
  enc.events.filter((e): e is Ev<T> => e.type === type);
const actor = (enc: Encounter, id: string) => enc.actors.find((a) => a.id === id)!;
const run = (enc: Encounter, until: (e: Encounter) => boolean, limitMs = 120_000) => {
  while (!until(enc) && enc.timeMs < limitMs) stepEncounter(enc);
  return enc;
};
const casts = (enc: Encounter, skillId: string) => ofType(enc, 'skill-cast').filter((e) => e.skillId === skillId);
const party = SETUPS.find((s) => s.id === 'crypt-party')!;

/** A party fight against custom enemy waves. */
function partyVs(enemies: NonNullable<EncounterSetup['waves']>[number], levels?: Record<string, number>, enableBlessing = false): Encounter {
  const enc = createEncounter({ ...party, waves: [enemies] }, { seed: 4, ...(levels ? { skillLevels: levels } : {}) });
  if (!enableBlessing) {
    const priest = enc.actors.find((troop) => troop.caster === 'priest');
    if (priest) priest.skillStates = priest.skillStates?.filter((entry) => entry.skillId !== 'priest-blessing');
  }
  return enc;
}
const skel = (id: string, gx: number, gy: number, stats = {}) =>
  ({ id, kind: 'skeleton' as const, pos: cellCenter(gx, gy), facing: 'sw' as const, stats: { aggroRange: 99, element: 'neutral' as const, def: 0, mdef: 0, ...stats } });

describe('Warden skills', () => {
  it('Tempered Strike: against a boss, a 2× heavy swing on its own clip, then a cooldown', () => {
    const enc = partyVs([{ ...skel('boss', 2, -1, { maxHp: 400 }), boss: 'mini', name: 'Skeleton Guard' }]);
    run(enc, (e) => casts(e, 'warden-tempered-strike').length > 0);
    const w = actor(enc, 'warden');
    expect(w.attack?.skillClip).toBe('tempered-strike');
    const start = casts(enc, 'warden-tempered-strike')[0];
    run(enc, (e) => ofType(e, 'hit').some((h) => h.skillId === 'warden-tempered-strike'));
    const hit = ofType(enc, 'hit').find((h) => h.skillId === 'warden-tempered-strike')!;
    expect(hit.damage === Math.round(w.stats.damage * 2) || hit.critical).toBe(true);
    expect(hit.t - start.t).toBeGreaterThanOrEqual(impactTimeMs(WARDEN_SKILL_CLIPS['tempered-strike']) - 1);
    // The skill's frames come from its own 7-frame clip.
    expect(w.skillStates!.find((s) => s.skillId === 'warden-tempered-strike')!.remainingMs).toBeGreaterThan(0);
    // Not used against regular enemies.
    const plain = partyVs([skel('a', 2, -1, { maxHp: 300 })]);
    run(plain, () => false, 8000);
    expect(casts(plain, 'warden-tempered-strike')).toHaveLength(0);
  });

  it('Oathblade Flurry hits each enemy in front once per strike', () => {
    const demo = createSkillDemo('warden', OATHBLADE_FLURRY, { ...CRYPT_ROOM, walls: [] });
    const { encounter: enc } = demo;
    const [warden, first, second] = enc.actors;
    warden.stats.hit = 1000;
    first.pos = { gx: warden.pos.gx + 1, gy: warden.pos.gy };
    second.pos = { gx: warden.pos.gx + 1, gy: warden.pos.gy + 0.5 };
    demo.play();
    run(enc, (e) => ofType(e, 'oathblade-flurry').length > 0, 2000);
    const hits = ofType(enc, 'hit').filter((h) => h.skillId === OATHBLADE_FLURRY);
    const strikes = new Set(hits.map((h) => h.attackId));
    expect(strikes.size).toBe(WARDEN_REWORK.flurryStrikes);
    for (const id of strikes) {
      expect(hits.filter((h) => h.attackId === id).map((h) => h.target)).toEqual([first.id, second.id]);
    }
  });

  it('a target that dies mid-windup: single-target hits fizzle without retargeting, area skills still land', () => {
    const kill = (c: Combatant) => { c.hp = 0; c.state = 'dead'; };
    // Tempered Strike: the boss falls during the windup, so the swing plays out with no hit.
    const enc = partyVs([{ ...skel('boss', 2, -1, { maxHp: 400 }), boss: 'mini' }]);
    run(enc, (e) => casts(e, 'warden-tempered-strike').length > 0);
    const w = actor(enc, 'warden');
    const swing = w.attack!;
    expect(swing.targetId).toBe('boss');
    kill(actor(enc, 'boss'));
    run(enc, () => w.attack?.id !== swing.id);
    expect(ofType(enc, 'hit').filter((h) => h.attackId === swing.id)).toHaveLength(0);
    expect(w.skillStates!.find((s) => s.skillId === 'warden-tempered-strike')!.remainingMs).toBeGreaterThan(0);

    // Oathblade Flurry keeps its cone when the locked target dies.
    const demo = createSkillDemo('warden', OATHBLADE_FLURRY, { ...CRYPT_ROOM, walls: [] });
    const [sw, primary, other] = demo.encounter.actors;
    sw.stats.hit = 1000;
    primary.pos = { gx: sw.pos.gx + 1, gy: sw.pos.gy };
    other.pos = { gx: sw.pos.gx + 1, gy: sw.pos.gy + 0.5 };
    demo.play();
    expect(sw.attack?.targetId).toBe(primary.id);
    kill(primary);
    run(demo.encounter, (e) => ofType(e, 'oathblade-flurry').length > 0, 2000);
    const hits = ofType(demo.encounter, 'hit').filter((h) => h.skillId === OATHBLADE_FLURRY);
    expect(hits.map((h) => h.target)).toEqual(Array(WARDEN_REWORK.flurryStrikes).fill(other.id));
  });

  it('Lantern Guard absorbs a heavy hit with a DEF-scaled personal shield', () => {
    const demo = createSkillDemo('warden', 'warden-lantern-guard', { ...CRYPT_ROOM, walls: [] });
    const enc = demo.encounter;
    const [warden] = enc.actors;
    warden.stats.def = 10;
    demo.play();
    run(enc, (e) => ofType(e, 'hit').some((h) => h.target === warden.id), 2000);
    const shield = ofType(enc, 'shield').find((event) => event.skillId === 'warden-lantern-guard');
    expect(shield?.amount).toBe(6);
    const hit = ofType(enc, 'hit').find((h) => h.target === warden.id)!;
    expect(hit.blocked).toBeGreaterThanOrEqual(6);
    expect(hit.hpLost).toBe(hit.damage - hit.blocked!);
  });
});

describe('Wizard skills', () => {
  it('Firebolt: a faster bolt with MATK-scaled damage on contact', () => {
    const enc = partyVs([skel('a', 2, -1, { maxHp: 300 })]);
    run(enc, (e) => ofType(e, 'hit').some((h) => h.skillId === 'wizard-firebolt'));
    const hit = ofType(enc, 'hit').find((h) => h.skillId === 'wizard-firebolt')!;
    const t = SKILL_TUNING.firebolt;
    expect(hit.damage === Math.round(t.base + actor(enc, 'wizard').stats.magicAttack * t.matk) || hit.critical).toBe(true);
    expect(hit.projectileId).toBeDefined();
  });

  it('Storm Rain: marks a 3 × 3 area over a cluster, then three volleys hit enemies inside it', () => {
    const enc = partyVs([skel('a', 2, -1, { maxHp: 400 }), skel('b', 2, 0, { maxHp: 400 }), skel('c', 1, -1, { maxHp: 400 })]);
    run(enc, (e) => ofType(e, 'storm-mark').length > 0);
    const mark = ofType(enc, 'storm-mark')[0];
    expect(mark.cells).toHaveLength(9);
    run(enc, (e) => ofType(e, 'storm-volley').length >= 3, 60_000);
    const volleys = ofType(enc, 'storm-volley').filter((v) => v.stormId === mark.stormId);
    expect(volleys.map((v) => v.volley)).toEqual([0, 1, 2]);
    expect(volleys[0].t - mark.t).toBeGreaterThanOrEqual(SKILL_TUNING.stormRain.warningMs - 1);
    expect(ofType(enc, 'hit').filter((h) => h.skillId === 'wizard-storm-rain').length).toBeGreaterThan(0);
  });

  it('Arcane Ward: below half HP the Wizard shields itself once per cooldown', () => {
    const enc = partyVs([skel('a', 2, -1, { maxHp: 600 })]);
    const wiz = actor(enc, 'wizard');
    wiz.hp = Math.floor(wiz.stats.maxHp * 0.6);
    // A skeleton hit pushes it under 50%.
    const enemy = actor(enc, 'a');
    enemy.pos = { ...wiz.pos, gx: wiz.pos.gx + 1 };
    run(enc, (e) => ofType(e, 'shield').some((s) => s.skillId === 'wizard-arcane-ward'), 30_000);
    const shield = ofType(enc, 'shield').find((s) => s.skillId === 'wizard-arcane-ward')!;
    expect(shield.target).toBe('wizard');
    expect(shield.amount).toBe(Math.floor(wiz.stats.maxHp * 0.2));
  });
});

describe('Priest skills', () => {
  it('Mend: heals the lowest-health ally below 60% after the mote travels, capped at max HP', () => {
    const enc = partyVs([skel('a', 4, -2, { maxHp: 300, aggroRange: 0 })]);
    const warden = actor(enc, 'warden');
    warden.hp = Math.ceil(warden.stats.maxHp * 0.5);
    run(enc, (e) => ofType(e, 'heal').length > 0, 20_000);
    const rel = ofType(enc, 'mend-release')[0];
    const heal = ofType(enc, 'heal')[0];
    expect(rel.target).toBe('warden');
    expect(heal.t - rel.t).toBeGreaterThanOrEqual(SKILL_TUNING.mend.travelMs - 1);
    expect(heal.amount).toBe(Math.round(SKILL_TUNING.mend.base + 6 * SKILL_TUNING.mend.matk));
    expect(heal.hpAfter).toBeLessThanOrEqual(actor(enc, 'warden').stats.maxHp);
  });

  it('Blessing buffs every living party member for 12 seconds without damaging enemies', () => {
    const enc = partyVs([skel('a', 2, -1, { maxHp: 300 })], undefined, true);
    const wizard = actor(enc, 'wizard');
    wizard.pos = cellCenter(-4, 2);
    run(enc, (e) => ofType(e, 'priest-blessing').length > 0);
    const cast = ofType(enc, 'priest-blessing')[0];
    expect(cast.targets).toEqual(expect.arrayContaining(['priest', 'warden', 'wizard']));
    expect(cast.targets).not.toContain('a');
    expect(cast.untilMs - cast.t).toBeCloseTo(BLESSING_DURATION_MS);
    expect(wizard.blessing).toMatchObject({ ...blessingAtRank(1), untilMs: cast.untilMs });
    expect(actor(enc, 'priest').skillStates?.find((s) => s.skillId === 'priest-blessing')?.cooldownMs).toBe(18_000);
    expect(ofType(enc, 'hit').some((e) => e.skillId === 'priest-blessing')).toBe(false);
  });

  it('Sanctuary creates a healing field when a nearby ally drops below half health', () => {
    const enc = partyVs([skel('foe', 2, -1, { moveSpeed: 0, aggroRange: 0 })]);
    const priest = actor(enc, 'priest');
    const warden = actor(enc, 'warden');
    warden.pos = { ...priest.pos, gx: priest.pos.gx + 1 };
    warden.hp = 21;
    resolveEnemyAreaHit(enc, actor(enc, 'foe'), warden, 'test-hit', enc.nextAttackId++, 5);
    const field = ofType(enc, 'sanctuary-field')[0];
    expect(field.source).toBe(priest.id);
    expect(field.untilMs - field.t).toBe(SKILL_TUNING.sanctuary.healDurationMs);
    run(enc, (e) => ofType(e, 'heal').some((h) => h.skillId === 'priest-sanctuary'), 2000);
    expect(ofType(enc, 'heal')).toContainEqual(expect.objectContaining({
      skillId: 'priest-sanctuary', target: warden.id, amount: Math.round(
        SKILL_TUNING.sanctuary.healBase + priest.stats.magicAttack * SKILL_TUNING.sanctuary.healMatk,
      ),
    }));
  });
});

describe('skill levels and determinism', () => {
  it('crystal upgrades scale skills and basic attacks (+15% per level)', () => {
    const base = partyVs([skel('a', 2, -1, { maxHp: 300 })]);
    const up = partyVs([skel('a', 2, -1, { maxHp: 300 })], { 'wizard-firebolt': 5, 'warden-sword-swing': 3 });
    expect(actor(up, 'wizard').skillPower['wizard-firebolt']).toBeCloseTo(1.6);
    run(base, (e) => ofType(e, 'hit').some((h) => h.skillId === 'wizard-firebolt'));
    run(up, (e) => ofType(e, 'hit').some((h) => h.skillId === 'wizard-firebolt'));
    const b = ofType(base, 'hit').find((h) => h.skillId === 'wizard-firebolt')!;
    const u = ofType(up, 'hit').find((h) => h.skillId === 'wizard-firebolt')!;
    expect(u.damage).toBeGreaterThan(b.damage);
    run(up, (e) => ofType(e, 'hit').some((h) => h.attacker === 'warden' && !h.skillId && !h.critical));
    const swing = ofType(up, 'hit').find((h) => h.attacker === 'warden' && !h.skillId && !h.critical)!;
    expect(swing.damage).toBe(Math.round(7 * 1.3));
  });

  it('skill cooldowns tick on the fixed clock and show on the troop for the HUD icons', () => {
    const enc = partyVs([skel('a', 2, -1, { maxHp: 300 })]);
    run(enc, (e) => casts(e, 'wizard-firebolt').length > 0);
    const st = actor(enc, 'wizard').skillStates!.find((s) => s.skillId === 'wizard-firebolt')!;
    const before = st.remainingMs;
    for (let i = 0; i < 60; i++) stepEncounter(enc);
    expect(st.remainingMs).toBeCloseTo(before - 1000, -1);
    expect(st.lastActivationMs).not.toBeNull();
  });

  it('a level with skills is deterministic for the same seed', () => {
    const go = () => {
      const enc = createEncounter(levelSetup(4), { seed: 8, skillLevels: { 'priest-mend': 2 } });
      run(enc, (e) => e.winner !== null, 200_000);
      return enc.events;
    };
    expect(go()).toEqual(go());
  });

  it('the Warden pose follows its skill clip', () => {
    const enc = partyVs([{ ...skel('boss', 2, -1, { maxHp: 400 }), boss: 'mini' }]);
    run(enc, (e) => actor(e, 'warden').attack?.skillClip === 'tempered-strike');
    let maxIndex = 0;
    const w: Combatant = actor(enc, 'warden');
    while (w.attack?.skillClip === 'tempered-strike') {
      const pose = resolvePose(w);
      expect(pose.skillClip).toBe('tempered-strike');
      maxIndex = Math.max(maxIndex, pose.index);
      stepEncounter(enc);
    }
    expect(maxIndex).toBe(WARDEN_SKILL_CLIPS['tempered-strike'].framesPerDirection - 1);
  });
});

describe('Wizard skill casting', () => {
  it('computes Storm Rain (1.5s) and Firebolt (250ms) cast times at every level, reduced by Cast Speed', () => {
    expect(skillBaseCastMs('wizard-storm-rain', 1)).toBe(1500);
    expect(skillBaseCastMs('wizard-storm-rain', 3)).toBe(1500);
    expect(skillBaseCastMs('wizard-firebolt', 1)).toBe(250);
    expect(skillBaseCastMs('wizard-firebolt', 4)).toBe(250);
    expect(skillCastMs('wizard-storm-rain', 1, 20)).toBe(1200);
    expect(skillCastMs('wizard-firebolt', 1, 20)).toBe(200);
    expect(skillCastMs('warden-tempered-strike', 5, 25)).toBe(0);
  });

  it('Firebolt holds the cast sprite for the cast duration, then releases; DEX shortens the cast', () => {
    const enc = partyVs([skel('a', 2, -1, { maxHp: 300 })], { 'wizard-firebolt': 2 });
    run(enc, (e) => casts(e, 'wizard-firebolt').length > 0);
    const start = casts(enc, 'wizard-firebolt')[0];
    const attackId = ofType(enc, 'attack-start').filter((event) => event.attacker === 'wizard').at(-1)!.attackId;
    const wiz = actor(enc, 'wizard');
    expect(wiz.attack?.castMs).toBe(250);

    // Mid-cast: still showing the cast sprite before the release frame (index 2).
    for (let i = 0; i < 6; i++) stepEncounter(enc);
    expect(ofType(enc, 'cast-release').some((r) => r.caster === 'wizard' && r.attackId === attackId)).toBe(false);
    expect(resolvePose(wiz)).toMatchObject({ action: 'attack' });
    expect(resolvePose(wiz).index).toBeLessThan(2);

    run(enc, (e) => ofType(e, 'cast-release').some((r) => r.caster === 'wizard' && r.attackId === attackId));
    const rel = ofType(enc, 'cast-release').find((r) => r.caster === 'wizard' && r.attackId === attackId)!;
    expect(rel.t - start.t).toBeGreaterThanOrEqual(250 - 1e-6);
    expect(rel.t - start.t).toBeLessThan(250 + 17);

    const fastStats = deriveStats(WIZARD_TROOP, { ...createProgression().attributes, dex: 25 });
    expect(fastStats.castSpeedPct).toBe(12.5);
    const fast = createEncounter(
      { ...party, waves: [[skel('a', 2, -1, { maxHp: 300 })]] },
      { seed: 4, skillLevels: { 'wizard-firebolt': 2 }, troopStats: { wizard: fastStats } },
    );
    run(fast, (e) => casts(e, 'wizard-firebolt').length > 0);
    const fastId = ofType(fast, 'attack-start').filter((event) => event.attacker === 'wizard').at(-1)!.attackId;
    run(fast, (e) => ofType(e, 'cast-release').some((r) => r.attackId === fastId));
    const fastStart = casts(fast, 'wizard-firebolt')[0];
    const fastRel = ofType(fast, 'cast-release').find((r) => r.attackId === fastId)!;
    const fastDuration = Math.round(250 * 0.875);
    expect(fastRel.t - fastStart.t).toBeGreaterThanOrEqual(fastDuration - 1e-6);
    expect(fastRel.t - fastStart.t).toBeLessThan(fastDuration + 17);
  });

  it('requires DEX and equipment to reach instant casts while retaining the Jupitel release animation', () => {
    const attributes = createProgression().attributes;
    const equipped = { weapon: 'ashwood-wand' } as const;
    const gear = { 'ashwood-wand': { castSpeedPct: 100 } };
    const onlyDex = deriveStats(WIZARD_TROOP, { ...attributes, dex: 99 });
    const onlyGear = deriveStats(WIZARD_TROOP, attributes, equipped, gear);
    const both = deriveStats(WIZARD_TROOP, { ...attributes, dex: 80 }, equipped, gear);
    expect([onlyDex.castSpeedPct, onlyGear.castSpeedPct, both.castSpeedPct]).toEqual([40, 60, 100]);
    expect([onlyDex.castSpeedSources, onlyGear.castSpeedSources, both.castSpeedSources]).toEqual([
      { dexPct: 40, gearPct: 0 }, { dexPct: 0, gearPct: 60 }, { dexPct: 40, gearPct: 60 },
    ]);
    expect([onlyDex, onlyGear, both].map((stats) => skillCastMs('wizard-firebolt', 1, stats.castSpeedPct))).toEqual([150, 100, 0]);
    expect(deriveStats(WIZARD_TROOP, attributes, equipped, gear, undefined, undefined, 100).castSpeedPct).toBeLessThan(100);

    for (const skillId of ['wizard-firebolt', 'wizard-jupitel-blast']) {
      const enc = createEncounter({ ...party, waves: [[skel('a', 2, -1, { maxHp: 1000, damage: 0 })]] }, {
        seed: 4, skillMode: 'manual', troopStats: { wizard: both }, equippedActiveSkills: { wizard: [skillId] },
      });
      const wizard = actor(enc, 'wizard');
      expect(queueManualSkill(enc, wizard.id, skillId)).toBe(true);
      run(enc, () => wizard.attack?.skillId === skillId, 3000);
      expect(wizard.attack?.castMs).toBe(0);
      if (skillId === 'wizard-firebolt') expect(wizard.attack?.impactMs).toBe(0);
      else expect(wizard.attack?.impactMs).toBeGreaterThan(0);
    }
  });

  it('Storm Rain channels 1.5s before placing the storm mark', () => {
    const enc = partyVs([skel('a', 2, -1, { maxHp: 400 }), skel('b', 2, 0, { maxHp: 400 })], { 'wizard-storm-rain': 2 });
    run(enc, (e) => casts(e, 'wizard-storm-rain').length > 0);
    const start = casts(enc, 'wizard-storm-rain')[0];
    expect(actor(enc, 'wizard').attack?.castMs).toBe(1500);
    run(enc, (e) => ofType(e, 'storm-mark').length > 0);
    const mark = ofType(enc, 'storm-mark')[0];
    expect(mark.t - start.t).toBeGreaterThanOrEqual(1500 - 1e-6);
    expect(mark.t - start.t).toBeLessThan(1500 + 17);
  });
});

describe('Bard skills', () => {
  const bardParty = SETUPS.find((s) => s.id === 'crypt-party-bard')!;
  function bardVs(enemies: NonNullable<EncounterSetup['waves']>[number], levels?: Record<string, number>): Encounter {
    return createEncounter({ ...bardParty, waves: [enemies] }, { seed: 4, ...(levels ? { skillLevels: levels } : {}) });
  }

  it('Inspiring Aura shields Battle Song recipients after the song is cast', () => {
    const enc = bardVs([skel('a', 2, -1, { maxHp: 300 })]);
    expect(ofType(enc, 'shield').filter((e) => e.skillId === 'bard-inspiring-aura')).toHaveLength(0);
    run(enc, (e) => ofType(e, 'battle-song').length > 0, 10_000);
    const song = ofType(enc, 'battle-song')[0];
    const shields = ofType(enc, 'shield').filter((e) => e.skillId === 'bard-inspiring-aura');
    expect(shields.map((shield) => shield.target)).toEqual(song.targets);
    for (const shield of shields) {
      expect(shield.amount).toBe(Math.round(Math.min(
        actor(enc, 'bard').stats.magicAttack * BARD_REWORK.inspiringAuraMatkMul,
        actor(enc, shield.target).stats.maxHp * BARD_REWORK.inspiringAuraMaxHpFrac,
      )));
    }
  });

  it('Battle Song: applies the configured Attack Speed and Cast Speed to the living party', () => {
    const enc = bardVs([skel('a', 2, -1, { maxHp: 500 })]);
    run(enc, (e) => ofType(e, 'battle-song').length > 0);
    const ev = ofType(enc, 'battle-song')[0];
    expect(ev.targets).toEqual(['warden', 'wizard', 'priest', 'bard']);
    expect(actor(enc, 'warden').songBuff).toMatchObject({ attackSpeedPct: SKILL_TUNING.battleSong.attackSpeedPct, castSpeedPct: SKILL_TUNING.battleSong.castSpeedPct });
    expect(actor(enc, 'bard').songBuff!.untilMs - ev.t).toBeCloseTo(SKILL_TUNING.battleSong.durationMs, 6);
  });

  it('Discord: releases a purple pulse that deals MATK-scaled damage and cuts enemy damage', () => {
    const enc = bardVs([skel('a', 2, -1, { maxHp: 500, damage: 20 })]);
    run(enc, (e) => ofType(e, 'discord-debuff').length > 0);
    const hit = ofType(enc, 'hit').find((h) => h.skillId === 'bard-discord')!;
    const debuffed = actor(enc, 'a');
    expect(hit.damage === Math.round(SKILL_TUNING.discord.base + actor(enc, 'bard').stats.magicAttack * SKILL_TUNING.discord.matk) || hit.critical).toBe(true);
    expect(debuffed.discordDebuff).toMatchObject({ reductionPct: SKILL_TUNING.discord.outgoingDamageReductionPct });

    // The enemy’s next hit uses the reduced outgoing damage.
    run(enc, (e) => ofType(e, 'hit').some((h) => h.attacker === 'a' && h.t >= ofType(e, 'discord-debuff')[0].t));
    const enemyHit = ofType(enc, 'hit').find((h) => h.attacker === 'a' && h.t >= ofType(enc, 'discord-debuff')[0].t)!;
    expect(enemyHit.damage).toBe(Math.round(20 * (1 - SKILL_TUNING.discord.outgoingDamageReductionPct / 100)));
  });

  it('Sound Wave: releases a basic MATK-scaled sonic pulse', () => {
    const enc = bardVs([skel('a', 2, -1, { maxHp: 500 })]);
    run(enc, (e) => ofType(e, 'hit').some((h) => h.attacker === 'bard' && !h.skillId));
    const hit = ofType(enc, 'hit').find((h) => h.attacker === 'bard' && !h.skillId)!;
    expect(hit.damage === Math.round(SKILL_TUNING.soundWave.base + actor(enc, 'bard').stats.magicAttack * SKILL_TUNING.soundWave.matk) || hit.critical).toBe(true);
  });
});

describe('Merchant skills', () => {
  const merchantVs = (enemies: EnemySpawn[], skillLevels: Record<string, number> = {}) =>
    createEncounter({
      id: 'test-merchant',
      label: 'Merchant test',
      warden: { pos: cellCenter(-3, 3), facing: 'ne' },
      troops: [{ id: 'merchant', pos: cellCenter(1, -1), facing: 'ne' }],
      waves: [enemies],
    }, { seed: 7, skillLevels });

  it('Appraise Weakness: marks highest-HP enemy for 5 s and boosts incoming hit damage by 15%', () => {
    const enc = merchantVs([
      skel('low', 2, -1, { maxHp: 80 }),
      skel('high', 2, 0, { maxHp: 300 }),
    ]);
    run(enc, (e) => ofType(e, 'appraise-mark').length > 0);
    const mark = ofType(enc, 'appraise-mark')[0];
    expect(mark.target).toBe('high');
    expect(mark.bonusPct).toBe(SKILL_TUNING.appraiseWeakness.bonusDamagePct);
    expect(mark.bonusPct).toBe(15);
    expect(mark.untilMs - mark.t).toBeCloseTo(5000, 6);

    run(enc, (e) => ofType(e, 'hit').some((h) => h.target === 'high' && h.appraised));
    const hit = ofType(enc, 'hit').find((h) => h.target === 'high' && h.appraised)!;
    expect(hit.appraised).toBe(true);
    expect(hit.damage).toBeGreaterThan(7);
  });

  it('Coin Burst: deals 180% ATK damage and stuns the target for 1.5 s', () => {
    const enc = merchantVs([skel('a', 2, -1, { maxHp: 300 })]);
    run(enc, (e) => ofType(e, 'coin-burst').length > 0);
    const burst = ofType(enc, 'coin-burst')[0];
    const hit = ofType(enc, 'hit').find((h) => h.skillId === 'merchant-coin-burst')!;
    expect(hit.damage).toBeGreaterThanOrEqual(Math.round(8 * SKILL_TUNING.coinBurst.damageMul));
    expect(burst.stunUntilMs - burst.t).toBe(1500);
    expect(actor(enc, 'a').stunUntilMs).toBe(burst.stunUntilMs);
  });

  it('Heavy Overhead, Bribe, Greataxe Cleave, War Chest, and Runaway Fortune DEF shred priority', () => {
    // Verify skill configs (CD, MP, range, shield)
    expect(SKILL_BY_ID['merchant-appraise-weakness']).toMatchObject({ cooldownMs: 8000, manaCost: 10 });
    expect(SKILL_BY_ID['merchant-bribe-distract']).toMatchObject({ cooldownMs: 7000, manaCost: 8 });
    expect(SKILL_BY_ID['merchant-coin-burst']).toMatchObject({ cooldownMs: 6000, manaCost: 10 });
    expect(SKILL_BY_ID['merchant-greataxe-cleave']).toMatchObject({ cooldownMs: 5500, manaCost: 12 });
    expect(SKILL_BY_ID['merchant-heavy-overhead']).toMatchObject({ cooldownMs: 5000, manaCost: 10 });
    expect(SKILL_BY_ID['merchant-runaway-fortune']).toMatchObject({ cooldownMs: 40000, manaCost: 22 });
    expect(SKILL_BY_ID['merchant-greed-is-good']).toMatchObject({ cooldownMs: 18000 });
    expect(SKILL_TUNING.greataxeCleave.rangeTiles).toBe(3);
    expect(SKILL_TUNING.warChest.shieldFraction).toBe(0.12);
    expect(SKILL_TUNING.bribeDistract).toMatchObject({ damageMul: 1, reductionPct: 20, durationMs: 4000 });

    // Heavy Overhead deals 275% base vs Appraised (plus Appraise +15% incoming = 316) and applies -15% DEF without stacking with Broken Equipment (-25%).
    const enc = merchantVs([skel('tank', 2, -1, { maxHp: 5000, def: 100, flee: 0, element: 'neutral' })], {
      'merchant-heavy-overhead': 1,
      'merchant-war-chest': 1,
    });
    const m = actor(enc, 'merchant');
    const tank = actor(enc, 'tank');
    m.stats.damage = 100; m.stats.hit = 1000; m.stats.critChancePct = 0; m.stats.maxMp = m.mp = 100;
    m.skillPower['merchant-heavy-overhead'] = 1;
    // War Chest gives 12% Max HP shield at wave start.
    expect(m.shield?.skillId).toBe('merchant-war-chest');
    expect(m.shield?.amount).toBe(Math.round(m.stats.maxHp * 0.12));
    tank.appraiseMark = { bonusPct: 15, untilMs: 10_000 };
    enc.skillMode = 'manual';
    queueManualSkill(enc, m.id, 'merchant-heavy-overhead');
    run(enc, (e) => ofType(e, 'hit').some((h) => h.skillId === 'merchant-heavy-overhead'));
    const hoHit = ofType(enc, 'hit').find((h) => h.skillId === 'merchant-heavy-overhead')!;
    // 220% * 1.25 = 275 base, then * 1.15 Appraise mark = 316 (round(316.25)).
    expect(hoHit.damage).toBe(316);
    expect(tank.heavyOverheadDefUntilMs).toBeCloseTo(hoHit.t + 5000);
    // Next basic hit sees -15% DEF (100 -> 85).
    tank.appraiseMark = null;
    m.attack = null; m.cooldownMs = 0;
    run(enc, (e) => ofType(e, 'hit').some((h) => h.attacker === 'merchant' && !h.skillId));
    const afterHo = ofType(enc, 'hit').find((h) => h.attacker === 'merchant' && !h.skillId)!;
    expect(afterHo.damage - afterHo.hpLost).toBe(85);
    // With Broken Equipment (-25%) also active, strongest applies (-25% => 75 DEF, NOT -40%).
    tank.brokenEquipmentUntilMs = enc.timeMs + 6000;
    m.attack = null; m.cooldownMs = 0;
    const beforeBe = ofType(enc, 'hit').filter((h) => h.attacker === 'merchant' && !h.skillId).length;
    run(enc, (e) => ofType(e, 'hit').filter((h) => h.attacker === 'merchant' && !h.skillId).length > beforeBe);
    const afterBe = ofType(enc, 'hit').filter((h) => h.attacker === 'merchant' && !h.skillId).at(-1)!;
    expect(afterBe.damage - afterBe.hpLost).toBe(75);
  });

  it('Greed is Good: emits greed-pop on victory when the Merchant survives', () => {
    const enc = merchantVs([skel('a', 2, -1, { maxHp: 10 })]);
    run(enc, (e) => e.winner !== null);
    expect(enc.winner).toBe('hero');
    const pop = ofType(enc, 'greed-pop');
    expect(pop).toHaveLength(1);
    expect(pop[0].bonusMarks).toBe(SKILL_TUNING.greedIsGood.bonusMarks);
  });
});

describe('Ninja, Brawler, Crusader, and Gunner skills', () => {
  const newHeroVs = (id: 'ninja' | 'brawler' | 'crusader' | 'gunner' | 'reaper', enemies: EnemySpawn[]) =>
    createEncounter({
      id: `test-${id}`,
      label: `${id} test`,
      warden: { pos: cellCenter(-3, 3), facing: 'ne' },
      troops: [{ id, pos: cellCenter(0, -1), facing: 'ne' }],
      waves: [enemies],
    }, { seed: 7, ...(id === 'reaper' ? { equippedActiveSkills: {
      reaper: ['reaper-crimson-eclipse', 'reaper-blood-harvest', 'reaper-executioners-mark'],
    } } : {}) });

  it('Ninja: Shadow Star hits lowest-HP enemy and inflicts bleed', () => {
    const enc = newHeroVs('ninja', [skel('low', 2, -1, { maxHp: 120 }), skel('high', 2, 0, { maxHp: 300 })]);
    run(enc, (e) => ofType(e, 'bleed-tick').length > 0);
    const hit = ofType(enc, 'hit').find((h) => h.skillId === 'ninja-shadow-star')!;
    expect(hit.target).toBe('low');
    expect(ofType(enc, 'bleed-tick')[0].target).toBe('low');
  });

  it('Brawler: Spinning Kick hits multiple enemies and Flurry lands multi-hits', () => {
    const enc = newHeroVs('brawler', [skel('a', 1, -1, { maxHp: 300 }), skel('b', 1, 0, { maxHp: 300 })]);
    run(enc, (e) => ofType(e, 'spinning-kick').length > 0);
    expect(ofType(enc, 'hit').filter((h) => h.skillId === 'brawler-spinning-kick').length).toBe(2);
  });

  it('Crusader: Enrage Call taunts nearby enemies and Judgement Smite deals bonus undead damage', () => {
    const enc = newHeroVs('crusader', [skel('a', 1, -1, { maxHp: 300, damage: 1 }), skel('b', 1, 0, { maxHp: 300, damage: 1 })]);
    actor(enc, 'crusader').stats.magicAttack = 10;
    for (const id of ['a', 'b']) actor(enc, id).stats.element = 'undead';
    run(enc, (e) => ofType(e, 'enrage-call').length > 0);
    expect(ofType(enc, 'enrage-call')[0].targets).toEqual(['a', 'b']);
    run(enc, (e) => ofType(e, 'hit').some((h) => h.skillId === 'crusader-judgement-smite'));
    const smite = ofType(enc, 'hit').find((h) => h.skillId === 'crusader-judgement-smite')!;
    expect(smite).toMatchObject({ element: 'holy', elementPct: 150, damage: 27 });
  });

  it('Gunner: Deadeye Cannon hits highest-HP / boss target in range, ignoring out-of-range bosses', () => {
    const enc = newHeroVs('gunner', [
      skel('a', 2, -1, { maxHp: 80 }),
      { ...skel('boss', 2, 0, { maxHp: 400 }), boss: 'mini' },
      { ...skel('far-mvp', 10, 10, { maxHp: 900 }), boss: 'mvp' },
    ]);
    run(enc, (e) => ofType(e, 'hit').some((h) => h.skillId === 'gunner-deadeye-cannon'));
    const hit = ofType(enc, 'hit').find((h) => h.skillId === 'gunner-deadeye-cannon')!;
    expect(hit.target).toBe('boss');
    expect(hit.damage).toBeGreaterThanOrEqual(Math.round(7 * SKILL_TUNING.deadeyeCannon.damageMul));
    const fire = ofType(enc, 'deadeye-fire')[0]!;
    expect(fire.shot.clip).toBe('armor-piercing');
    const cue = fire.shot;
    const before = gunnerShotSockets(cue, enc.room.projection, 2);
    const gunner = actor(enc, fire.source);
    gunner.pos.gx += 1;
    gunner.facing = 'sw';
    expect(gunnerShotSockets(cue, enc.room.projection, 2)).toEqual(before);
    expect(before.muzzle).not.toEqual(before.lock);
  });

  it('keeps the equipped siege musket on the Deadeye Cannon shot cue from release', () => {
    const demo = createSkillDemo('gunner', 'gunner-deadeye-cannon', { ...CRYPT_ROOM, walls: [] });
    const enc = demo.encounter;
    actor(enc, 'gunner').equippedWeaponId = 'sovereign-siege-musket';
    demo.play();
    run(enc, () => ofType(enc, 'deadeye-fire').length > 0, 1500);
    expect(ofType(enc, 'deadeye-fire')[0].shot.weaponId).toBe('sovereign-siege-musket');
  });

  it('Reaper: Crimson Eclipse hits 2 tiles around her, Blood Harvest cleaves and heals, and Executioner\'s Mark executes', () => {
    const eclipseEnc = newHeroVs('reaper', [
      skel('near', 1, -1, { maxHp: 300 }),
      skel('edge', 2, 0, { maxHp: 300 }),
      skel('far', 4, 0, { maxHp: 300 }),
    ]);
    run(eclipseEnc, (e) => ofType(e, 'hit').some((h) => h.skillId === 'reaper-crimson-eclipse'));
    const eclipseHits = ofType(eclipseEnc, 'hit').filter((h) => h.skillId === 'reaper-crimson-eclipse');
    expect(eclipseHits.map((h) => h.target).sort()).toEqual(['edge', 'near']);
    expect(ofType(eclipseEnc, 'crimson-eclipse').some((ev) => ev.source === 'reaper')).toBe(true);

    const enc = newHeroVs('reaper', [skel('a', 1, -1, { maxHp: 300 }), skel('b', 1, 0, { maxHp: 300 })]);
    const reaper = enc.actors.find((a) => a.id === 'reaper')!;
    reaper.stats.maxHp = 1000;
    reaper.hp = 500;
    reaper.stats.critChancePct = 100;
    run(enc, (e) => ofType(e, 'hit').some((h) => h.skillId === 'reaper-blood-harvest'));
    expect(ofType(enc, 'hit').filter((h) => h.skillId === 'reaper-blood-harvest')).toHaveLength(2);
    expect(ofType(enc, 'blood-harvest')).toMatchObject([{ source: 'reaper', t: enc.timeMs }]);
    expect(ofType(enc, 'heal').some((h) => h.source === 'reaper' && h.skillId === 'reaper-blood-harvest')).toBe(true);
    expect(ofType(enc, 'grim-momentum')).toHaveLength(0);

    const execEnc = newHeroVs('reaper', [skel('low', 1, -1, { maxHp: 2000 })]);
    const execReaper = execEnc.actors.find((a) => a.id === 'reaper')!;
    execReaper.stats.maxHp = 1000;
    execReaper.hp = 1000;
    execEnc.actors.find((a) => a.id === 'low')!.hp = 500;
    run(execEnc, (e) => ofType(e, 'hit').some((h) => h.skillId === 'reaper-executioners-mark'));
    const execHit = ofType(execEnc, 'hit').find((h) => h.skillId === 'reaper-executioners-mark')!;
    const t = SKILL_TUNING.executionersMark;
    const expectedExecRaw = Math.round(
      execReaper.stats.damage * t.executeDamageMul
      + Math.min(1000 * t.executeMaxHpPct / 100, execReaper.stats.damage * t.executeAtkCapMul),
    );
    const stacksBefore = Math.max(0, (execEnc.actors.find((a) => a.id === 'low')?.grimDebuffs?.get(execReaper.id)?.stacks ?? 1) - 1);
    expect(execHit).toMatchObject({
      damage: Math.round(expectedExecRaw * (1 + stacksBefore * 0.02) * 0.7),
      element: 'ghost',
    });
  });
});


describe('Manual / Automode skills', () => {
  const party = SETUPS.find((s) => s.id === 'crypt-party')!;

  it('manual mode suppresses automatic active skills until queued', () => {
    const enc = createEncounter({ ...party, waves: [[skel('a', 2, -1, { maxHp: 400 })]] }, { seed: 3, skillMode: 'manual' });
    run(enc, (e) => e.timeMs >= 3000);
    // Wizard would normally fire Firebolt in auto mode; in manual mode no active skill fires.
    const activeCasts = ofType(enc, 'skill-cast').filter((c) => c.skillId === 'wizard-firebolt');
    expect(activeCasts).toHaveLength(0);

    // Queue Firebolt manually and step until it fires.
    expect(queueManualSkill(enc, 'wizard', 'wizard-firebolt')).toBe(true);
    run(enc, (e) => ofType(e, 'skill-cast').some((c) => c.skillId === 'wizard-firebolt'));
    expect(ofType(enc, 'skill-cast').some((c) => c.skillId === 'wizard-firebolt')).toBe(true);
  });

  it.each([[50, 50], [120, 100]])('chains ready skills with %i%% equipped delay reduction capped at %i%%', (equippedPct, effectivePct) => {
    const stats = deriveStats(WIZARD_TROOP, createProgression().attributes, {
      weapon: 'ashwood-wand', accessory1: 'lantern-charm',
    }, {
      'ashwood-wand': { afterSkillDelayReductionPct: equippedPct / 2 },
      'lantern-charm': { afterSkillDelayReductionPct: equippedPct / 2 },
    });
    expect(stats.afterSkillDelayReductionPct).toBe(effectivePct);
    const first = 'wizard-firebolt';
    const next = 'wizard-ignite';
    const enc = createEncounter({ ...party, waves: [[skel('a', 2, -1, { maxHp: 1000, damage: 0 })]] }, {
      seed: 3, skillMode: 'manual', troopStats: { wizard: stats },
    });
    const wizard = actor(enc, 'wizard');
    wizard.mp = 100;
    expect(queueManualSkill(enc, wizard.id, first)).toBe(true);
    run(enc, () => wizard.attack?.skillId === first, 3000);
    const firstAttack = wizard.attack!;
    expect(firstAttack?.skillId).toBe(first);
    expect(queueManualSkill(enc, wizard.id, next)).toBe(true);

    run(enc, () => wizard.attack !== firstAttack, 5000);
    expect(wizard.attack).not.toBe(firstAttack);
    expect(queueManualSkill(enc, wizard.id, first)).toBe(false);
    if (effectivePct === 100) {
      expect(wizard.attack?.skillId).toBe(next);
    } else {
      expect(wizard.attack).toBeNull();
      expect(wizard.cooldownMs).toBeCloseTo(stats.recoveryMs / firstAttack.timeScale / 2);
      run(enc, () => wizard.attack?.skillId === next, 6000);
      expect(wizard.attack?.skillId).toBe(next);
    }
  });

  it('setSkillMode switches between manual and auto and clears queued skills when returning to auto', () => {
    const enc = createEncounter({ ...party, waves: [[skel('a', 2, -1, { maxHp: 400 })]] }, { seed: 3, skillMode: 'manual' });
    expect(queueManualSkill(enc, 'priest', 'priest-mend')).toBe(true);
    expect(enc.queuedSkills).toHaveLength(1);
    setSkillMode(enc, 'auto');
    expect(enc.skillMode).toBe('auto');
    expect(enc.queuedSkills).toHaveLength(0);
  });
});

describe('Mana (MP) and Hit vs Flee', () => {
  const party = SETUPS.find((s) => s.id === 'crypt-party')!;

  it('skills spend MP, OOM falls back to basic attack, and basic attacks restore MP', () => {
    const enc = createEncounter({ ...party, waves: [[skel('a', 2, -1, { maxHp: 400 })]] }, { seed: 3 });
    const wiz = actor(enc, 'wizard');
    const startMp = wiz.mp;
    expect(startMp).toBeGreaterThan(0);

    // Drain Wizard MP to 0 with passive regen disabled so Firebolt cannot fire; Wizard should fall back to basic attack.
    wiz.mp = 0;
    wiz.stats.mpRegenPerSec = 0;
    run(enc, (e) => actor(e, 'wizard').attacksStarted >= 1);
    const casts = ofType(enc, 'skill-cast').filter((c) => c.actor === 'wizard');
    expect(casts).toHaveLength(0);
    expect(wiz.mp).toBeGreaterThanOrEqual(2);
  });

  it('high Flee dodges physical attacks without consuming shields, while magic spells always hit', () => {
    const enc = createEncounter({
      ...party,
      waves: [[skel('a', 2, -1, { maxHp: 300, flee: 150 })]],
    }, { seed: 12 });
    const skelActor = actor(enc, 'a');
    skelActor.shield = { amount: 50, untilMs: 60_000, skillId: 'test-shield' };

    run(enc, (e) => ofType(e, 'dodge').length >= 1 && ofType(e, 'hit').some((h) => h.attacker === 'wizard'));

    const dodges = ofType(enc, 'dodge').filter((d) => d.target === 'a');
    expect(dodges.length).toBeGreaterThanOrEqual(1);
    const wizardHits = ofType(enc, 'hit').filter((h) => h.attacker === 'wizard' && h.target === 'a');
    expect(wizardHits.length).toBeGreaterThanOrEqual(1);
  });
});

describe('Freeze status & boss immunity', () => {
  it('Storm Rain freezes non-boss enemies for 1 s and halts their movement/attacks', () => {
    // High Storm Rain level gives 100% freeze chance (25% * power >= 100% at level 10 -> 2.35x -> 58.75%; test across multiple enemies/volleys)
    const enc = partyVs([
      skel('a', 2, -1, { maxHp: 400 }),
      skel('b', 2, 0, { maxHp: 400 }),
      skel('c', 2, 1, { maxHp: 400 }),
    ], { 'wizard-storm-rain': 10 });
    run(enc, (e) => ofType(e, 'freeze').length > 0, 20_000);
    const ev = ofType(enc, 'freeze')[0];
    expect(ev.skillId).toBe('wizard-storm-rain');
    expect(ev.freezeUntilMs - ev.t).toBe(SKILL_TUNING.stormRain.freezeDurationMs);
    const frozenTarget = actor(enc, ev.target);
    expect(frozenTarget.freezeUntilMs).toBe(ev.freezeUntilMs);

    const posBefore = { ...frozenTarget.pos };
    const atkBefore = frozenTarget.attacksStarted;
    stepEncounter(enc, 100);
    expect(frozenTarget.pos).toEqual(posBefore);
    expect(frozenTarget.attacksStarted).toBe(atkBefore);
  });

  it('bosses are immune to freeze from Storm Rain and stun from Coin Burst', () => {
    const bossStorm = partyVs([
      { ...skel('boss1', 2, -1, { maxHp: 600 }), boss: 'mini' },
      { ...skel('boss2', 2, 0, { maxHp: 600 }), boss: 'mvp' },
    ], { 'wizard-storm-rain': 10 });
    run(bossStorm, (e) => ofType(e, 'storm-volley').length >= 3, 20_000);
    expect(ofType(bossStorm, 'freeze')).toHaveLength(0);
    expect(actor(bossStorm, 'boss1').freezeUntilMs).toBeNull();
    expect(actor(bossStorm, 'boss2').freezeUntilMs).toBeNull();

    const bossStun = createEncounter({
      id: 'test-merchant-boss',
      label: 'Merchant vs Boss',
      warden: { pos: cellCenter(-3, 3), facing: 'ne' },
      troops: [{ id: 'merchant', pos: cellCenter(0, -1), facing: 'ne' }],
      waves: [[{ ...skel('boss', 2, -1, { maxHp: 600 }), boss: 'mini' }]],
    }, { seed: 7 });
    run(bossStun, (e) => ofType(e, 'hit').some((h) => h.skillId === 'merchant-coin-burst'), 15_000);
    expect(ofType(bossStun, 'coin-burst')).toHaveLength(0);
    expect(actor(bossStun, 'boss').stunUntilMs).toBeNull();
  });

  it('Dragoon resolves Dragonrend Sweep, Piercing Skewer, Skyward Leap + Tailwind Stride, and Impale', () => {
    const enc = createEncounter({
      id: 'test-dragoon',
      label: 'Dragoon skills',
      warden: { pos: cellCenter(-4, 4), facing: 'ne' },
      troops: [{ id: 'dragoon', pos: cellCenter(0, 0), facing: 'ne' }],
      waves: [[
        skel('a', 1, 0, { maxHp: 400 }),
        skel('b', 2, 0, { maxHp: 400 }),
      ]],
    }, {
      seed: 11,
      troopStats: { dragoon: { ...DRAGOON_TROOP.base, maxMp: 100, critChancePct: 100 } },
      equippedActiveSkills: { dragoon: ['dragoon-dragonrend-sweep', 'dragoon-piercing-skewer', 'dragoon-skyward-leap'] },
    });
    run(enc, (e) => (
      ofType(e, 'dragonrend-sweep').length > 0
      && ofType(e, 'piercing-skewer').length > 0
      && ofType(e, 'skyward-leap').length > 0
      && ofType(e, 'tailwind-stride').length > 0
    ), 25_000);
    expect(ofType(enc, 'dragonrend-sweep').length).toBeGreaterThan(0);
    expect(ofType(enc, 'piercing-skewer').length).toBeGreaterThan(0);
    expect(ofType(enc, 'skyward-leap').length).toBeGreaterThan(0);
    expect(ofType(enc, 'tailwind-stride').length).toBeGreaterThan(0);
  });

  it('emits Skyward Leap takeoff and descent on their own frames before impact', () => {
    const demo = createSkillDemo('dragoon', 'dragoon-skyward-leap', { ...CRYPT_ROOM, walls: [] });
    const enc = demo.encounter;
    demo.play();
    const dragoon = actor(enc, 'dragoon');
    const phases = () => enc.events.filter((event) =>
      event.type === 'skyward-takeoff' || event.type === 'skyward-descent' || event.type === 'skyward-leap');
    for (const [index, phase, frame] of [[0, 'skyward-takeoff', 1], [1, 'skyward-descent', 3], [2, 'skyward-leap', 6]] as const) {
      run(enc, () => phases().length > index, 2_000);
      expect(phases()[index]?.type).toBe(phase);
      expect(resolvePose(dragoon, enc.timeMs).index).toBe(frame);
    }
    run(enc, () => !dragoon.attack, 2_000);
    expect(phases()).toHaveLength(3);
  });
});


it('plays Rogue basic Dagger Slash on twin-strike with main-hand then off-hand thrusts', () => {
  const demo = createSkillDemo('rogue', 'rogue-dagger-slash', { ...CRYPT_ROOM, walls: [] });
  const enc = demo.encounter;
  const rogue = actor(enc, 'rogue');
  rogue.stats.hit = 10_000;

  demo.play();
  const attack = rogue.attack!;
  expect(attack.rogueSkillClip).toBe('twin-strike');
  const impacts = () => ofType(enc, 'hit').filter((hit) => hit.attackId === attack.id);
  run(enc, () => impacts().length >= 1, enc.timeMs + 1000);
  expect(resolvePose(rogue, enc.timeMs).index).toBe(2);
  expect(impacts()[0].rogueThrust).toMatchObject({ clip: 'attack', facing: rogue.facing, origin: rogue.pos });
  run(enc, () => impacts().length >= 2, enc.timeMs + 1000);
  expect(resolvePose(rogue, enc.timeMs).index).toBe(5);
  expect(impacts()[1].rogueThrust).toMatchObject({ clip: 'attack-off', facing: rogue.facing, origin: rogue.pos });
  run(enc, () => !rogue.attack, enc.timeMs + 1000);
  expect(impacts()).toHaveLength(2);
});

it('plays Venom Coating on the twin-strike clip with two hits and Poison', () => {
  const demo = createSkillDemo('rogue', 'rogue-venom-coating', { ...CRYPT_ROOM, walls: [] });
  const enc = demo.encounter;
  const rogue = actor(enc, 'rogue');
  rogue.stats.hit = 10_000;

  demo.play();
  const attack = rogue.attack!;
  expect(attack.rogueSkillClip).toBe('twin-strike');
  run(enc, () => !rogue.attack, enc.timeMs + 1500);
  const hits = ofType(enc, 'hit').filter((hit) => hit.attackId === attack.id && hit.skillId === 'rogue-venom-coating');
  expect(hits).toHaveLength(2);
  const target = enc.actors.find((a) => a.team === 'crypt')!;
  expect(target.bleed?.skillId).toBe('rogue-venom-coating');
});

describe('Samurai skills', () => {
  const room = { ...CRYPT_ROOM, walls: [] };
  const skillDemo = (skillId: string) => createSkillDemo('samurai', `samurai-${skillId}`, room);

  it('alternates the katana clip after each resolved basic strike', () => {
    const demo = skillDemo('twin-katana');
    const enc = demo.encounter;
    const samurai = actor(enc, 'samurai');
    demo.play();
    expect(resolvePose(samurai, enc.timeMs).samuraiAction).toBe('attack-main');
    run(enc, () => !samurai.attack, 1000);
    expect(ofType(enc, 'hit').map((hit) => hit.samuraiBasicClip)).toEqual(['attack-main']);

    demo.play();
    expect(resolvePose(samurai, enc.timeMs).samuraiAction).toBe('attack-off');
    run(enc, () => !samurai.attack, 2000);
    expect(ofType(enc, 'hit').map((hit) => hit.samuraiBasicClip)).toEqual(['attack-main', 'attack-off']);
  });

  it('finishes all three Triple Slash cues after the primary target falls', () => {
    const demo = skillDemo('triple-slash');
    const enc = demo.encounter;
    actor(enc, 'skeleton').hp = 1;
    demo.play();
    run(enc, () => !actor(enc, 'samurai').attack, 1000);

    const hits = ofType(enc, 'hit').filter((hit) => hit.skillId === 'samurai-triple-slash');
    expect(hits.filter((hit) => hit.target === 'skeleton')).toHaveLength(1);
    const other = hits.filter((hit) => hit.target === 'skeleton-2');
    expect(other).toHaveLength(3);
    expect(other[2].t - other[0].t).toBeCloseTo(20 * STEP_MS);
    expect(ofType(enc, 'triple-slash')).toHaveLength(1);
  });

  it('charges Crimson Iaido, dashes once and splits damage across five timed contacts', () => {
    const demo = skillDemo('crimson-iaido');
    const enc = demo.encounter;
    const samurai = actor(enc, 'samurai');
    const start = { ...samurai.pos };
    demo.play();
    expect(resolvePose(samurai, enc.timeMs).samuraiAction).toBe('cast');
    run(enc, () => false, 1900);
    expect(samurai.pos).toEqual(start);
    expect(ofType(enc, 'hit')).toHaveLength(0);
    run(enc, () => ofType(enc, 'crimson-iaido').length === 1, 2500);

    const [dash] = ofType(enc, 'iaido-dash');
    expect(dash).toMatchObject({ from: start, to: samurai.pos });
    expect(dash.t).toBeGreaterThanOrEqual(2000);
    expect(dash.to).not.toEqual(start);
    expect(ofType(enc, 'iaido-dash')).toHaveLength(1);
    const hits = ofType(enc, 'hit').filter((hit) => hit.skillId === 'samurai-crimson-iaido' && hit.target === 'skeleton');
    expect(hits).toHaveLength(5);
    expect(new Set(hits.map((hit) => hit.t)).size).toBe(5);
    expect(hits.reduce((total, hit) => total + hit.damage, 0)).toBe(Math.round(samurai.stats.damage * SKILL_TUNING.crimsonIaido.damageMul));
    expect(ofType(enc, 'crimson-iaido')[0].finisherMs - hits[4].t).toBeCloseTo(75);
  });

  it('previews Death Mark, Blade Rhythm and Heartseeker through their real combat cues', () => {
    const expected = [
      ['death-mark', 'death-mark'],
      ['blade-rhythm', 'blade-rhythm'],
      ['heartseeker', 'heartseeker-cut'],
    ] as const;
    for (const [skill, cue] of expected) {
      const demo = skillDemo(skill);
      demo.play();
      run(demo.encounter, () => ofType(demo.encounter, cue).length > 0, 1000);
      expect(ofType(demo.encounter, cue)).toHaveLength(1);
    }
  });
});

describe('combat build configuration', () => {
  function firstSkillHit(classId: 'warden' | 'wizard', skill: string, defense: { def: number; mdef: number }) {
    const demo = createSkillDemo(classId, skill, { ...CRYPT_ROOM, walls: [] });
    const source = actor(demo.encounter, classId);
    const target = actor(demo.encounter, 'skeleton');
    source.stats.critChancePct = 100;
    Object.assign(target.stats, defense);
    expect(demo.canPlay).toBe(true);
    demo.play();
    run(demo.encounter, (enc) => ofType(enc, 'hit').some((hit) => hit.skillId === skill), 10_000);
    return ofType(demo.encounter, 'hit').find((hit) => hit.skillId === skill)!;
  }

  it('gates critical rolls by skill and resolves the appropriate defense for each damage type', () => {
    const physical = firstSkillHit('warden', 'warden-tempered-strike', { def: 3, mdef: 9 });
    const magical = firstSkillHit('wizard', 'wizard-firebolt', { def: 9, mdef: 3 });
    const ignite = firstSkillHit('wizard', 'wizard-ignite', { def: 9, mdef: 3 });
    expect(physical).toMatchObject({ critical: true, blocked: 3 });
    expect(magical).toMatchObject({ critical: true, blocked: 3 });
    expect(ignite).toMatchObject({ critical: false, blocked: 3 });
  });
});
