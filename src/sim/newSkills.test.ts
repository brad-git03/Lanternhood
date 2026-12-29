import { describe, expect, it } from 'vitest';
import {
  attackClipTime, createSkillDemo, isAspdInstantReleaseSkill, queueManualSkill, stepEncounter, type Encounter,
} from './encounter';
import { NEW_ACTIVE_IDS } from './newSkillIds';
import { newSkillArt } from './newSkillArt';
import { newSkillAfterHit, type NewSkillHooks } from './newSkills';
import { CRYPT_ROOM } from './room';
import { SKILL_BY_ID, skillHitCount } from './skills';

type ClassId = Parameters<typeof createSkillDemo>[0];

function setup(id: string, classId = SKILL_BY_ID[id].troopId as ClassId) {
  const demo = createSkillDemo(classId, id, { ...CRYPT_ROOM, walls: [] });
  const [hero, target] = demo.encounter.actors;
  for (const unit of demo.encounter.actors) {
    unit.hp = unit.stats.maxHp = 4000;
    unit.stats.moveSpeed = 0;
    unit.stats.element = 'neutral';
    unit.stats.flee = 0;
  }
  hero.stats.hit = 2000;
  hero.stats.damage = 80;
  hero.stats.magicAttack = 100;
  hero.stats.critChancePct = 0;
  return { ...demo, hero, target, enc: demo.encounter };
}

function step(enc: Encounter, ms: number) {
  while (enc.timeMs < ms) stepEncounter(enc);
}

function effects(enc: Encounter, key: string) {
  return enc.events.flatMap((event) => event.type === 'new-skill-fx' && event.key === key ? [event] : []);
}

const primaryCues = {
  'ninja-ninpou-flame': 'ninpou-flame/ember-warning',
  'gunner-gunners-determination': 'determination/amber-weapon-glint',
  'bard-lullaby': 'lullaby/lavender-note-ripple',
  'priest-silenctum': 'silenctum/ivory-blue-seal',
  'aegis-sage-volcano': 'fields/volcano-pulse',
  'aegis-sage-deluge': 'fields/deluge-pulse',
  'aegis-sage-gale': 'fields/gale-pulse',
  'archer-double-strafing': 'double-strafing/aimed-arrow',
  'wizard-jupitel-blast': 'jupitel-blast/lightning-orb',
  'brawler-grand-slam': 'grand-slam/ground-slam-dust',
  'alchemist-potion-pitcher': 'potion-pitcher/healing-ripple',
  'fencer-disarming-thrust': 'disarming-thrust/rapier-tip-streak',
  'druid-guardian-of-thorns': 'guardian-of-thorns/thorn-guard-loop-front',
  'necromancer-grave-eruption': 'grave-eruption/vertical-bone-eruption',
  'cryomancer-frostbite-chain': 'frostbite-chain/aimed-ice-shard',
};

describe('New skill effects', () => {
  it('exercises every active skill through the game skill preview path', () => {
    expect([...NEW_ACTIVE_IDS].sort()).toEqual(Object.keys(primaryCues).sort());
    for (const [id, cue] of Object.entries(primaryCues)) {
      const { canPlay, play, enc } = setup(id);
      expect(canPlay, id).toBe(true);
      play();
      step(enc, 2500);
      expect(effects(enc, cue).length, id).toBeGreaterThan(0);
      expect(newSkillArt[cue], id).toBeDefined();
    }
  });

  it('runs Double Strafing through the manual slot, with two releases 100 ms apart and two target contacts', () => {
    const id = 'archer-double-strafing';
    const { enc, hero, target } = setup(id);
    hero.cooldownMs = 0;
    hero.stats.aggroRange = 6;
    expect(queueManualSkill(enc, hero.id, id)).toBe(true);
    step(enc, 1400);
    const arrows = effects(enc, 'double-strafing/aimed-arrow');
    expect(arrows).toHaveLength(2);
    expect(arrows[1].t - arrows[0].t).toBeCloseTo(100);
    const impacts = effects(enc, 'double-strafing/impact-spark');
    const hits = enc.events.flatMap((event) => event.type === 'hit' && event.skillId === id ? [event] : []);
    expect(impacts).toHaveLength(2);
    expect(impacts.map(({ attackId, t }) => [attackId, t])).toEqual(hits.map(({ attackId, t }) => [attackId, t]));
    expect(hits.map(({ attackId }) => attackId)).toEqual(arrows.map(({ attackId }) => attackId));
    expect(target.hp).toBeLessThan(4000);
  });

  it('still releases both point-blank arrows when the first is lethal', () => {
    const id = 'archer-double-strafing';
    const { hero, target, enc, play } = setup(id);
    hero.pos = { gx: .5, gy: .5 };
    target.pos = { gx: 1.6, gy: .5 };
    target.hp = 1;
    play();
    step(enc, 1200);
    const arrows = effects(enc, 'double-strafing/aimed-arrow');
    const sparks = effects(enc, 'double-strafing/impact-spark');
    expect(arrows).toHaveLength(2);
    expect(arrows[1].t - arrows[0].t).toBeCloseTo(100);
    expect(sparks.map((event) => event.attackId)).toEqual([arrows[0].attackId]);
  });

  it('omits the impact spark when the target sidesteps the first arrow', () => {
    const id = 'archer-double-strafing';
    const { hero, target, enc, play } = setup(id);
    hero.pos = { gx: .5, gy: .5 };
    target.pos = { gx: 4.1, gy: .5 };
    play();
    while (effects(enc, 'double-strafing/aimed-arrow').length === 0 && enc.timeMs < 800) stepEncounter(enc);
    target.pos = { gx: 4.1, gy: 1.8 };
    step(enc, 1600);
    const arrows = effects(enc, 'double-strafing/aimed-arrow');
    const sparks = effects(enc, 'double-strafing/impact-spark');
    expect(arrows).toHaveLength(2);
    expect(arrows[1].t - arrows[0].t).toBeCloseTo(100);
    expect(sparks.map((event) => event.attackId)).toEqual([arrows[1].attackId]);
  });

  it.each(['volcano', 'deluge', 'gale'])('draws one field and hits on three %s pulse cues', (element) => {
    const id = 'aegis-sage-' + element;
    const { play, enc } = setup(id);
    play();
    step(enc, 4200);
    const pulses = effects(enc, 'fields/' + element + '-pulse');
    expect(pulses).toHaveLength(3);
    expect(pulses[1].t - pulses[0].t).toBeCloseTo(1000);
    expect(pulses[2].t - pulses[1].t).toBeCloseTo(1000);
    expect(effects(enc, 'fields/shared-field-aura').map((event) => event.firstFrame)).toEqual([0, 5, 9]);
    const hits = enc.events.filter((event) => event.type === 'hit' && event.skillId === id);
    expect(hits.length).toBeGreaterThanOrEqual(3);
    for (const pulse of pulses) expect(hits.some((event) => event.t - pulse.t >= 44 && event.t - pulse.t <= 62)).toBe(true);
  });

  it.each([.7, 1])('checks Jupitel Blast contact after a %s-tile sidestep', (sidestep) => {
    const id = 'wizard-jupitel-blast';
    const { enc, play, target } = setup(id);
    play();
    while (effects(enc, 'jupitel-blast/lightning-orb').length === 0 && enc.timeMs < 1_000) stepEncounter(enc);
    target.pos = { gx: target.pos.gx, gy: target.pos.gy + sidestep };
    step(enc, 1_500);
    const hits = enc.events.filter((event) => event.type === 'hit' && event.skillId === id);
    const expectedHits = sidestep < .85 ? 1 : 0;
    expect(hits).toHaveLength(expectedHits);
    expect(effects(enc, 'jupitel-blast/fork-lightning-contact')).toHaveLength(expectedHits);
  });

  it('retargets Frostbite Chain at most three times without revisiting a target', () => {
    const { enc, play, target, hero } = setup('cryomancer-frostbite-chain');
    hero.pos = { gx: .5, gy: .5 };
    target.pos = { gx: 2, gy: .5 };
    const other = enc.actors[2];
    other.pos = { gx: 2, gy: 1.5 };
    for (let i = 0; i < 3; i++) enc.actors.push({ ...other, id: 'chain' + i, pos: { gx: 3 + i * .7, gy: .5 } });
    play();
    step(enc, 1600);
    const legs = effects(enc, 'frostbite-chain/aimed-ice-shard');
    expect(legs).toHaveLength(4);
    expect(new Set(legs.map((leg) => JSON.stringify(leg.to))).size).toBe(4);
    expect(effects(enc, 'frostbite-chain/freeze-shell-front')).toHaveLength(1);
    expect(effects(enc, 'frostbite-chain/slow-frost-drift')).toHaveLength(3);
    const hits = enc.events.flatMap((event) => event.type === 'hit' && event.skillId === 'cryomancer-frostbite-chain' ? [event] : []);
    expect(hits.map((hit) => hit.damage)).toEqual([70, 55, 45, 35]);
  });

  it('falls back to Slow when the seeded primary Frostbite roll fails', () => {
    const id = 'cryomancer-frostbite-chain';
    const { enc, play, target } = setup(id);
    enc.rngState = 5;
    play();
    step(enc, 1200);
    expect(effects(enc, 'frostbite-chain/freeze-shell-front')).toHaveLength(0);
    expect(target.runicSlow?.factor).toBe(.75);
  });

  it('launches enemies at the corners of Grave Eruption and starts the shared immunity after landing', () => {
    const { enc, play, target } = setup('necromancer-grave-eruption');
    const corner = { ...target, id: 'corner', pos: { gx: target.pos.gx + 1.5, gy: target.pos.gy + 1.5 } };
    const outside = { ...target, id: 'outside', pos: { gx: target.pos.gx + 1.51, gy: target.pos.gy } };
    enc.actors.push(corner, outside);
    play();
    step(enc, 1600);
    const launch = effects(enc, 'grave-eruption/airborne-lift-streak').find((event) => event.follow === corner.id);
    expect(launch).toBeDefined();
    expect(corner.newSkillStatus?.airborneUntil).toBeCloseTo(launch!.t + 300);
    expect(corner.stunResistUntilMs).toBeCloseTo(launch!.t + 6300);
    expect(outside.hp).toBe(4000);
  });

  it('mitigates a melee hit and caps the thorn retaliations per cast', () => {
    const id = 'druid-guardian-of-thorns';
    const { enc, play, hero, target } = setup(id);
    const ally = enc.actors.find((actor) => actor.team === hero.team && actor !== hero)!;
    target.stats.damage = 100;
    target.stats.hit = 2000;
    target.stats.critChancePct = 0;
    ally.stats.def = 0;
    play();
    step(enc, 1450);
    const incoming = enc.events.find((event) => event.type === 'hit' && event.target === ally.id);
    expect(incoming).toMatchObject({ damage: 100, hpLost: 90 });
    const guard = ally.newSkillStatus?.thorns;
    expect(guard?.retaliatedAttacks.size).toBe(1);
    const attempts: number[] = [];
    const hooks: Pick<NewSkillHooks, 'alive' | 'hit'> = {
      alive: () => true,
      hit: (_actor, _id, _target, _skill, damage) => { attempts.push(damage); return true; },
    };
    for (const attack of [1000, 1001, 1000, 1002]) {
      newSkillAfterHit(enc, hooks, target, ally, attack, undefined, true);
    }
    expect(attempts).toEqual([45, 45]);
  });

  it('keeps the tonic healing cue on allies actually healed', () => {
    const { enc, hero, play } = setup('alchemist-potion-pitcher');
    const allies = enc.actors.filter((actor) => actor.team === hero.team && actor !== hero);
    expect(allies).toHaveLength(2);
    for (const ally of allies) ally.hp -= 500;
    play();
    step(enc, 2400);
    expect(effects(enc, 'potion-pitcher/rising-heal-motes').map((cue) => cue.follow).sort())
      .toEqual(allies.map((actor) => actor.id).sort());
  });

  it('auto-aims Potion Pitcher at the best cluster and waits for two injuries', () => {
    const id = 'alchemist-potion-pitcher';
    const { enc, hero, target } = setup(id);
    const [isolated, clustered] = enc.actors.filter((actor) => actor.team === hero.team && actor !== hero);
    enc.skillMode = 'auto';
    hero.cooldownMs = 0;
    hero.stats.attackSpeedPct = 0;
    hero.pos = { gx: .5, gy: .5 };
    isolated.pos = { gx: 4.5, gy: .5 };
    clustered.pos = { gx: 1.5, gy: 1.5 };
    target.pos = { gx: -4.5, gy: -2.5 };
    isolated.hp = 100;
    clustered.hp = 1700;
    step(enc, 150);
    expect(enc.events.find((event) => event.type === 'skill-cast' && event.skillId === id)).toBeUndefined();
    hero.hp = 1400;
    step(enc, 1500);
    expect(enc.events.find((event) => event.type === 'skill-cast' && event.skillId === id)).toMatchObject({ target: hero.id });
    expect(effects(enc, 'potion-pitcher/rising-heal-motes').map((cue) => cue.follow).sort())
      .toEqual([hero.id, clustered.id].sort());
  });

  it('emits Death Wish at the original Death’s Arrival cues', () => {
    const { enc, play } = setup('reaper-deaths-arrival');
    play();
    step(enc, 1200);
    expect(effects(enc, 'death-wish/dash-wake').length).toBeGreaterThan(0);
    expect(effects(enc, 'death-wish/landing-dust-ring')).toHaveLength(1);
    expect(effects(enc, 'death-wish/scythe-crescent')).toHaveLength(1);
  });

  it('starts the Dragoon threshold flare in its passive preview', () => {
    const { enc, play } = setup('dragoon-dragons-blood');
    play();
    step(enc, 1000);
    expect(effects(enc, 'dragons-blood/scarlet-scale-flare')).toHaveLength(1);
  });

  it('scales non-buff active physical/magic skill release linearly to 0 ms at 100% ASPD, excluding buffs and ultimates', () => {
    expect(isAspdInstantReleaseSkill('archer-double-strafing')).toBe(true);
    expect(isAspdInstantReleaseSkill('warden-tempered-strike')).toBe(true);
    expect(isAspdInstantReleaseSkill('wizard-jupitel-blast')).toBe(true);
    expect(isAspdInstantReleaseSkill('wizard-firebolt')).toBe(true);
    expect(isAspdInstantReleaseSkill('bard-discord')).toBe(true);
    expect(isAspdInstantReleaseSkill('priest-mend')).toBe(false);
    expect(isAspdInstantReleaseSkill('bard-battle-song')).toBe(false);
    expect(isAspdInstantReleaseSkill('fencer-en-garde')).toBe(false);
    expect(isAspdInstantReleaseSkill('wizard-heavens-wrath')).toBe(false);
    expect(isAspdInstantReleaseSkill('archer-longbow-shot')).toBe(false);

    // Double Strafing at +50% ASPD: half windup and 50 ms gap between arrows.
    const half = setup('archer-double-strafing');
    half.hero.stats.attackSpeedPct = 50;
    half.play();
    expect(half.hero.attack).not.toBeNull();
    expect(half.hero.attack!.impactMs).toBeCloseTo(half.hero.attack!.impactClipMs * 0.5);
    step(half.enc, 1200);
    const halfArrows = effects(half.enc, 'double-strafing/aimed-arrow');
    expect(halfArrows).toHaveLength(2);
    expect(halfArrows[1].t - halfArrows[0].t).toBeCloseTo(50);

    // Double Strafing at +100% ASPD: instant (0 ms) windup and 0 ms gap between arrows.
    const instant = setup('archer-double-strafing');
    instant.hero.stats.attackSpeedPct = 100;
    instant.play();
    expect(instant.hero.attack).not.toBeNull();
    expect(instant.hero.attack!.impactMs).toBe(0);
    expect(attackClipTime(instant.hero.attack!)).toBe(instant.hero.attack!.impactClipMs);
    step(instant.enc, 1200);
    const instantArrows = effects(instant.enc, 'double-strafing/aimed-arrow');
    expect(instantArrows).toHaveLength(2);
    expect(instantArrows[1].t - instantArrows[0].t).toBeCloseTo(0);

    // Offensive non-cast-bar magic spell (Jupitel Blast) also reaches 0 ms release at 100% ASPD.
    const jupitel = setup('wizard-jupitel-blast');
    jupitel.hero.stats.attackSpeedPct = 100;
    jupitel.play();
    expect(jupitel.hero.attack).not.toBeNull();
    expect(jupitel.hero.attack!.impactMs).toBe(0);

    // Cast-bar magic spell (Firebolt) keeps Cast Speed controlling its cast bar.
    const firebolt = setup('wizard-firebolt');
    firebolt.hero.stats.attackSpeedPct = 100;
    firebolt.hero.stats.castSpeedPct = 0;
    firebolt.play();
    expect(firebolt.hero.attack).not.toBeNull();
    expect(firebolt.hero.attack!.castMs).toBeGreaterThan(0);
    expect(firebolt.hero.attack!.impactMs).toBe(firebolt.hero.attack!.castMs);

    // Buff skills are not given instant 0 ms release from ASPD.
    const buff = setup('bard-battle-song');
    buff.hero.stats.attackSpeedPct = 100;
    buff.play();
    expect(buff.hero.attack).not.toBeNull();
    expect(buff.hero.attack!.impactMs).toBeGreaterThan(0);
  });

  it('scales Wizard Firebolt and Jupitel Blast hits from 1 at Lv 1 to 10 at Lv 10', () => {
    for (const id of ['wizard-firebolt', 'wizard-jupitel-blast'] as const) {
      expect(skillHitCount(id, 1)).toBe(1);
      expect(skillHitCount(id, 5)).toBe(5);
      expect(skillHitCount(id, 10)).toBe(10);

      const lv1 = setup(id);
      lv1.enc.skillLevels[id] = 1;
      lv1.play();
      step(lv1.enc, 3200);
      expect(lv1.enc.events.filter((e) => e.type === 'hit' && e.skillId === id)).toHaveLength(1);

      const lv10 = setup(id);
      lv10.enc.skillLevels[id] = 10;
      lv10.play();
      step(lv10.enc, 3200);
      expect(lv10.enc.events.filter((e) => e.type === 'hit' && e.skillId === id)).toHaveLength(10);
    }
  });
});
