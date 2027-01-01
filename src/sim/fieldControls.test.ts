import { describe, expect, it, vi } from 'vitest';
import { SKILL_BY_ID } from './skills';
import { PartyInput } from '../game/PartyInput';
import { createBossRaid, startBossRaidFight, stepBossRaid } from './bossRaid';
import { createGuildWar, startGuildWarFight, stepGuildWar } from './guildWar';
import { createDummyArena, createDummyTest, stepDummyTest } from './dummyTest';
import { levelSetup } from './dungeon';
import { project } from './iso';
import { createEncounter, stepEncounter, STEP_MS, needsFieldEnemy, canAimFieldSkill, FIELD_LUNGE, fieldTargetsForLeader, fieldAimPreview, queueManualSkill, requestFieldMove, requestFieldBasic } from './encounter';
import { FIELD_BASIC_AIM, fieldPreferences } from './fieldControls';
import { configureFieldControls, createFieldsEncounter, nextFieldLeader, selectFieldLeader, stepFieldsEncounter } from './fieldsEncounter';
import { generateFields, type FieldsMap } from './fields';
import { generateMap, WILD_MAPS } from './overworld';
import { createProgression, normalizeProgression } from './progression';
import { cellKey } from './room';

function field(party = ['warden'], preset = fieldPreferences('manual')) {
  const p = createProgression();
  p.activeParty = party;
  const map = generateFields(42);
  map.grid.walls = [];
  map.props.clear();
  const fe = createFieldsEncounter(p, map, 42);
  configureFieldControls(fe, preset);
  const enc = fe.encounter;
  const heroes = enc.actors.filter((actor) => actor.team === 'hero');
  const foe = enc.actors.find((actor) => actor.team === 'crypt' && !actor.boss)!;
  heroes.forEach((actor, i) => {
    actor.pos = { gx: 20.5, gy: 20.5 + i * 3 };
    actor.skillStates = [];
  });
  foe.pos = { gx: 23, gy: 20.5 };
  foe.cooldownMs = 90_000;
  foe.stats.moveSpeed = 0;
  foe.stats.aggroRange = 0;
  enc.actors = [...heroes, foe];
  fe.config = { ...fe.config, maxMonsters: 0 };
  return { fe, enc, heroes, foe, control: enc.fieldControl!, hero: heroes[0] };
}

describe('Wild map player controls', () => {
  it('snaps a controller drag only to the requested team and near the aim line', () => {
    const { fe, enc, heroes: [leader, ally], foe } = field(['priest', 'warden']);
    const input = new PartyInput({} as ConstructorParameters<typeof PartyInput>[0], () => false);
    input.bind(fe, fieldPreferences('manual'));
    const { halfW, halfH } = enc.room.projection;
    const direction = { x: halfW, y: halfH };
    ally.pos = { gx: leader.pos.gx + 2, gy: leader.pos.gy + 0.35 };
    foe.pos = { gx: leader.pos.gx + 1.5, gy: leader.pos.gy };

    input.aimFieldSkill('priest-mend');
    expect(input.controllerSkillAim('priest-mend', direction)).toEqual({ allyId: ally.id });
    expect(input.controllerSkillAim('priest-mend', { x: -direction.x, y: -direction.y })).toBeUndefined();
    ally.hp = 0;
    expect(input.controllerSkillAim('priest-mend', direction)).toBeUndefined();
    input.aimFieldSkill('priest-silenctum');
    expect(input.controllerSkillAim('priest-silenctum', direction)).toEqual({ enemyId: foe.id });

    input.aimFieldSkill(null);
    expect(input.controllerSkillAim('priest-silenctum', direction)).toBeUndefined();
    expect(enc.queuedSkills).toHaveLength(0);
  });

  it('uses the real tile area and beam reach for the controller guides', () => {
    const { enc, hero } = field(['wizard']);
    const point = { gx: hero.pos.gx + 1, gy: hero.pos.gy };
    const area = fieldAimPreview(enc, hero, 'wizard-storm-rain', point);
    expect(area?.cells).toHaveLength(9);
    expect(area?.areaRadius).toBe(1.5);
    const beam = fieldAimPreview(enc, hero, 'cryomancer-frost-lance', point);
    expect(beam?.arrow).toEqual({ gx: hero.pos.gx + 5, gy: hero.pos.gy });
  });

  it.each(['tutorial-earthlime', 'tutorial-earthliar'] as const)('leaves %s alone until a player attack reaches it', (kind) => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard'];
    const map = generateMap('tutorial', 42) as FieldsMap;
    const fe = createFieldsEncounter(p, map, 1);
    configureFieldControls(fe, fieldPreferences('idle'));
    const enc = fe.encounter;
    const [leader, follower] = enc.actors.filter((actor) => actor.team === 'hero');
    const foe = enc.actors.find((actor) => actor.monster === kind)!;
    enc.actors = [leader, follower, foe];
    leader.pos = { gx: 6.5, gy: 12.5 };
    follower.pos = { gx: 6, gy: 12.5 };
    foe.pos = { gx: 7.5, gy: 13.5 };
    foe.stats.moveSpeed = 0;
    // Keep the monster alive long enough to see it and the party respond.
    foe.hp = foe.stats.maxHp = 1_000;

    expect(requestFieldMove(enc, { gx: 9.5, gy: 12.5 })).toBe(true);
    for (let i = 0; i < 100; i++) stepFieldsEncounter(fe);
    expect(leader.pos.gx).toBeGreaterThan(8);
    expect(enc.events.some((event) => event.type === 'attack-start' || event.type === 'hit')).toBe(false);
    expect(foe.awaitingProvocation).toBe(true);

    enc.fieldControl!.targetId = foe.id;
    for (let i = 0; i < 30; i++) stepFieldsEncounter(fe);
    expect(enc.events.some((event) => event.type === 'attack-start')).toBe(false);
    expect(requestFieldBasic(enc, foe.id)).toBe(true);
    for (let i = 0; i < 240; i++) stepFieldsEncounter(fe);
    const firstContact = enc.events.find((event) => (
      (event.type === 'hit' || event.type === 'dodge') && event.target === foe.id
    ));
    expect(firstContact).toMatchObject({ attacker: leader.id });
    expect(enc.events.find((event) => event.type === 'attack-start' && event.attacker === foe.id)?.t)
      .toBeGreaterThanOrEqual(firstContact!.t);
    expect(enc.events.some((event) => event.type === 'attack-start' && event.attacker === follower.id && event.target === foe.id))
      .toBe(true);
  });

  it.each(['controller', 'desktop'] as const)('inspects live monsters only after player selection in %s mode', (inputMode) => {
    const preferences = { ...fieldPreferences('idle'), inputMode };
    const { fe, enc, hero, foe, control } = field(['warden', 'wizard'], preferences);
    foe.pos = { gx: hero.pos.gx + 1, gy: hero.pos.gy };
    const distant = { ...foe, id: 'distant-monster', pos: { gx: hero.pos.gx + 15, gy: hero.pos.gy } };
    enc.actors.push(distant);
    let hitId: string | undefined;
    const input = new PartyInput({} as ConstructorParameters<typeof PartyInput>[0], id => id === hitId);
    input.bind(fe, preferences);

    stepFieldsEncounter(fe);
    expect(input.selectedMonster).toBeUndefined();
    hitId = distant.id;
    input.pick(project(enc.room.projection, distant.pos));
    expect(input.selectedMonster).toBe(distant);
    expect(control.targetId).toBeNull();

    input.cycleFieldTarget();
    expect(input.selectedMonster).toBe(foe);
    expect(control.targetId).toBe(foe.id);
    input.clearFieldTarget();
    expect(input.selectedMonster).toBeUndefined();

    hitId = foe.id;
    input.pick(project(enc.room.projection, foe.pos));
    expect(input.selectedMonster).toBe(foe);
    expect(input.switchFieldLeader('wizard')).toBe(true);
    expect(input.selectedMonster).toBeUndefined();

    input.pick(project(enc.room.projection, foe.pos));
    expect(input.selectedMonster).toBe(foe);
    foe.hp = 0;
    input.afterStep();
    expect(input.selectedMonster).toBeUndefined();

    hitId = distant.id;
    input.pick(project(enc.room.projection, distant.pos));
    expect(input.selectedMonster).toBe(distant);
    input.unbind();
    expect(input.selectedMonster).toBeUndefined();
  });

  it.each(WILD_MAPS)('shares control settings, leader switching and skill targeting on %s', mapId => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard'];
    const fe = createFieldsEncounter(p, generateMap(mapId, 42) as FieldsMap, 42, 42, 1);
    const enc = fe.encounter;
    configureFieldControls(fe, { ...fieldPreferences('manual'), inputMode: 'desktop' });
    expect(fe.mapId).toBe(mapId);
    expect(enc.fieldControl?.automation.movement).toBe(false);
    expect(selectFieldLeader(fe, 'wizard')).toBe(true);
    const hero = enc.actors.find(a => a.id === 'wizard')!;
    const foe = enc.actors.find(a => a.team === 'crypt')!;
    const storm = 'wizard-storm-rain';
    const bolt = 'wizard-firebolt';
    hero.mp = 100;
    hero.skillStates = [storm, bolt].map(skillId => ({ skillId, remainingMs: 0, cooldownMs: 8000, lastActivationMs: 0 }));
    expect(fieldTargetsForLeader(enc, hero, bolt)).toContain(foe);
    expect(queueManualSkill(enc, hero.id, bolt, { enemyId: foe.id })).toBe(true);
    expect(requestFieldMove(enc, hero.pos)).toBe(true);
    expect(enc.queuedSkills).toHaveLength(0);
    const point = { ...hero.pos };
    const preview = fieldAimPreview(enc, hero, storm, point);
    expect(preview?.valid).toBe(true);
    expect(queueManualSkill(enc, hero.id, storm, { point })).toBe(true);
    stepFieldsEncounter(fe);
    expect(enc.events.find(e => e.type === 'storm-windup')).toMatchObject({ cells: preview?.cells });
    configureFieldControls(fe, fieldPreferences('idle'));
    expect(enc.fieldControl?.leaderId).toBe(hero.id);
    expect(enc.fieldControl?.automation.movement).toBe(true);
  });

  it('keeps older saves in Idle, starts new saves in Hybrid and retains overrides', () => {
    expect(normalizeProgression(undefined).fieldControls.preset).toBe('hybrid');
    expect(normalizeProgression({ gold: 25 }).fieldControls.preset).toBe('idle');
    const save = createProgression();
    save.fieldControls.overrides.hybrid = { wizard: { skills: { 'wizard-firebolt': true } } };
    expect(normalizeProgression(JSON.parse(JSON.stringify(save))).fieldControls).toEqual(save.fieldControls);
  });

  it('defaults to controller and saves desktop independently of automation', () => {
    const save = createProgression();
    expect(normalizeProgression({ gold: 25 }).fieldControls.inputMode).toBe('controller');
    save.fieldControls.inputMode = 'desktop';
    expect(normalizeProgression(JSON.parse(JSON.stringify(save))).fieldControls).toEqual(save.fieldControls);
  });

  it('walks around a wall to the clicked point and stops when changing control modes', () => {
    const { fe, enc, control, hero } = field();
    configureFieldControls(fe, { ...fieldPreferences('manual'), inputMode: 'desktop' });
    enc.room = { ...enc.room, walls: [{ gx: 21, gy: 20 }] };
    expect(requestFieldMove(enc, { gx: 21.5, gy: 20.5 })).toBe(false);
    const point = { gx: 25.25, gy: 20.5 };
    expect(requestFieldMove(enc, point)).toBe(true);
    for (let i = 0; i < 600 && control.moveRoute; i++) {
      stepFieldsEncounter(fe);
      expect([Math.floor(hero.pos.gx), Math.floor(hero.pos.gy)]).not.toEqual([21, 20]);
    }
    expect(hero.pos).toEqual(point);
    expect(requestFieldMove(enc, { gx: 23, gy: 27 })).toBe(true);
    configureFieldControls(fe, fieldPreferences('manual'));
    expect(control.moveRoute).toBeUndefined();
  });

  it('replaces click movement with a skill and cancels a pending pursuit on a new click', () => {
    const { enc, hero, foe, control } = lungeSetup();
    requestFieldMove(enc, { gx: 19, gy: 22 });
    queueManualSkill(enc, hero.id, FIELD_LUNGE, { enemyId: foe.id });
    expect(control.moveRoute).toBeUndefined();
    expect(enc.queuedSkills).toHaveLength(1);
    requestFieldMove(enc, { gx: 18, gy: 21 });
    expect(enc.queuedSkills).toHaveLength(0);
    expect(control.moveRoute?.at(-1)).toEqual({ gx: 18, gy: 21 });
  });

  it('normalizes screen-space movement and respects roots and walls', () => {
    const horizontal = field();
    const diagonal = field();
    const begin = { ...horizontal.hero.pos };
    horizontal.control.movement = { x: 1, y: 0 };
    diagonal.control.movement = { x: 1, y: 1 };
    stepFieldsEncounter(horizontal.fe);
    stepFieldsEncounter(diagonal.fe);
    const distance = (pos: { gx: number; gy: number }) => Math.hypot(pos.gx - begin.gx, pos.gy - begin.gy);
    expect(distance(horizontal.hero.pos)).toBeGreaterThan(0);
    expect(distance(horizontal.hero.pos)).toBeCloseTo(distance(diagonal.hero.pos));
    const firstWalkFrame = horizontal.hero.walkMs;
    stepFieldsEncounter(horizontal.fe);
    expect(horizontal.hero.walkMs).toBeGreaterThan(firstWalkFrame);

    const { fe, enc, control, hero } = diagonal;
    const at = { ...hero.pos };
    hero.rootUntilMs = enc.timeMs + 100;
    stepFieldsEncounter(fe);
    expect(hero.pos).toEqual(at);
    hero.rootUntilMs = 0;
    hero.pos = { gx: 20.99, gy: 20.5 };
    enc.room = { ...enc.room, walls: [{ gx: 21, gy: 20 }] };
    fe.walkable.delete(cellKey({ gx: 21, gy: 20 }));
    control.movement = { x: 1, y: 0.5 };
    for (let i = 0; i < 8; i++) stepFieldsEncounter(fe);
    expect(hero.pos.gx).toBeLessThan(21);
  });

  it('pursues only with Auto Movement and commits one manual basic attack', () => {
    const { enc, fe, control, hero, foe } = field();
    const at = { ...hero.pos };
    expect(requestFieldBasic(enc)).toBe(false);
    expect(control.feedback).toBe('Out of range');
    stepFieldsEncounter(fe);
    expect(hero.pos).toEqual(at);
    control.automation.movement = true;
    expect(requestFieldBasic(enc)).toBe(true);
    for (let i = 0; i < 160; i++) stepFieldsEncounter(fe);
    expect(hero.pos.gx).toBeGreaterThan(at.gx);
    expect(hero.attacksStarted).toBe(1);
    expect(enc.events.filter((e) => e.type === 'hit' && e.attacker === hero.id && e.target === foe.id)).toHaveLength(1);
  });

  it('leaves companion attacks automatic and transfers input without replacing actors', () => {
    const { fe, enc, heroes: [warden, wizard], foe, control } = field(['warden', 'wizard']);
    foe.pos = { gx: 21, gy: 22 };
    stepFieldsEncounter(fe);
    expect(warden.attacksStarted).toBe(0);
    expect(wizard.attacksStarted).toBe(1);
    const attack = wizard.attack;
    wizard.mp = 7;
    control.movement = { x: 1, y: 0 };
    expect(selectFieldLeader(fe, wizard.id)).toBe(true);
    expect(wizard.attack).toBe(attack);
    expect(wizard.mp).toBe(7);
    expect(control.movement).toEqual({ x: 0, y: 0 });
    wizard.hp = 0;
    wizard.state = 'dead';
    stepFieldsEncounter(fe);
    expect(control.leaderId).toBe(warden.id);
    wizard.hp = 1;
    wizard.state = 'idle';
    stepFieldsEncounter(fe);
    expect(control.leaderId).toBe(warden.id);
    expect(enc.actors).toContain(wizard);
  });

  it('reserves a single skill and uses the same targeted cells for preview and windup', () => {
    const preferences = fieldPreferences('hybrid');
    preferences.overrides.hybrid = { wizard: { basic: false, skills: { 'wizard-storm-rain': true } } };
    const { fe, enc, hero, foe, control } = field(['wizard'], preferences);
    const id = 'wizard-storm-rain';
    hero.skillStates = [{ skillId: id, remainingMs: 0, cooldownMs: 8000, lastActivationMs: 0 }];
    hero.skillPower[id] = 1;
    hero.mp = 90;
    enc.actors.push({ ...foe, id: 'second-field-foe', pos: { gx: 23.5, gy: 20.5 } });
    control.reservedSkill = id;
    for (let i = 0; i < 3; i++) stepFieldsEncounter(fe);
    expect(enc.events.some((e) => e.type === 'skill-cast' && e.skillId === id)).toBe(false);

    hero.attack = null;
    hero.state = 'idle';
    const point = { gx: 21.5, gy: 21.5 };
    const preview = fieldAimPreview(enc, hero, id, point);
    expect(preview?.valid).toBe(true);
    control.reservedSkill = null;
    expect(queueManualSkill(enc, hero.id, id, { point })).toBe(true);
    expect(queueManualSkill(enc, hero.id, id, { point })).toBe(false);
    stepFieldsEncounter(fe);
    expect(enc.events.filter((e) => e.type === 'skill-cast' && e.skillId === id)).toHaveLength(1);
    expect(enc.events.find((e) => e.type === 'storm-windup')).toMatchObject({ cells: preview?.cells });
  });

  it('cycles in party order, skipping fallen troops and wrapping', () => {
    const { fe, heroes } = field(['warden', 'wizard', 'priest']);
    expect(nextFieldLeader(fe)).toBe(heroes[1].id);
    heroes[1].hp = 0;
    expect(nextFieldLeader(fe)).toBe(heroes[2].id);
    selectFieldLeader(fe, heroes[2].id);
    expect(nextFieldLeader(fe)).toBe(heroes[0].id);
    heroes[0].hp = 0;
    expect(nextFieldLeader(fe)).toBeUndefined();
  });

  it('walks to cast on empty ground and lets steering cancel before spending SP', () => {
    const { fe, enc, hero, control, foe } = field(['wizard']);
    const id = 'wizard-storm-rain';
    hero.skillStates = [{ skillId: id, remainingMs: 0, cooldownMs: 8000, lastActivationMs: 0 }];
    hero.skillPower[id] = 1;
    hero.mp = 90;
    control.targetId = foe.id;
    const point = { gx: 34.5, gy: 20.5 };
    const preview = fieldAimPreview(enc, hero, id, point);
    expect(preview?.walk).toBe(true);
    expect(queueManualSkill(enc, hero.id, id, { point })).toBe(true);
    for (let i = 0; i < 30; i++) stepFieldsEncounter(fe);
    expect(hero.pos.gx).toBeGreaterThan(20.5);
    control.movement.x = -1;
    stepFieldsEncounter(fe);
    expect(enc.queuedSkills).toHaveLength(0);
    expect(hero.mp).toBe(90);
    control.movement.x = 0;
    expect(queueManualSkill(enc, hero.id, id, { point })).toBe(true);
    for (let i = 0; i < 900 && enc.queuedSkills.length; i++) stepFieldsEncounter(fe);
    expect(enc.events.find(e => e.type === 'storm-windup')).toMatchObject({ cells: preview?.cells });
    expect(hero.mp).toBeLessThan(90);
  });

  it('replaces a walk order with an immediate self cast without a target', () => {
    const { fe, enc, hero, foe } = field(['wizard']);
    foe.pos = { gx: 50, gy: 50 };
    const storm = 'wizard-storm-rain';
    const nova = 'wizard-frost-nova';
    hero.mp = 90;
    hero.skillStates = [storm, nova].map(skillId => ({ skillId, remainingMs: 0, cooldownMs: 8000, lastActivationMs: 0 }));
    expect(queueManualSkill(enc, hero.id, storm, { point: { gx: 35, gy: 20 } })).toBe(true);
    stepFieldsEncounter(fe);
    expect(queueManualSkill(enc, hero.id, nova)).toBe(true);
    stepFieldsEncounter(fe);
    expect(hero.attack?.skillId).toBe(nova);
    expect(hero.skillStates[0].remainingMs).toBe(0);
    expect(enc.queuedSkills).toHaveLength(0);
  });

  it('aims the directional attack away from a locked enemy', () => {
    const { fe, enc, hero, foe, control } = field();
    const id = 'warden-moon-slice';
    hero.skillStates = [{ skillId: id, remainingMs: 0, cooldownMs: 8000, lastActivationMs: 0 }];
    hero.mp = 90;
    control.targetId = foe.id;
    const point = { gx: 18.5, gy: 20.5 };
    const preview = fieldAimPreview(enc, hero, id, point);
    expect(preview?.arrow?.gx).toBeLessThan(hero.pos.gx);
    expect(queueManualSkill(enc, hero.id, id, { point })).toBe(true);
    stepFieldsEncounter(fe);
    expect(hero.attack?.fieldAim).toEqual(preview?.arrow);
  });

  it('cancels a ground cast when walls prevent any route to casting range', () => {
    const { fe, enc, hero } = field(['wizard']);
    const id = 'wizard-storm-rain';
    hero.skillStates = [{ skillId: id, remainingMs: 0, cooldownMs: 8000, lastActivationMs: 0 }];
    hero.mp = 90;
    enc.room = { ...enc.room, walls: Array.from({ length: enc.room.bounds.maxGy + 1 }, (_, gy) => ({ gx: 23, gy })) };
    expect(queueManualSkill(enc, hero.id, id, { point: { gx: 34.5, gy: 20.5 } })).toBe(true);
    stepFieldsEncounter(fe);
    expect(enc.fieldControl?.feedback).toBe('Cannot reach cast range');
    expect(enc.queuedSkills).toHaveLength(0);
    expect(hero.mp).toBe(90);
  });

  it('expires an invalid ground request without using mana or cooldown', () => {
    const { fe, enc, hero } = field(['wizard']);
    const id = 'wizard-storm-rain';
    hero.skillStates = [{ skillId: id, remainingMs: 0, cooldownMs: 8000, lastActivationMs: 0 }];
    hero.skillPower[id] = 1;
    hero.mp = 90;
    const point = { gx: 60, gy: 60 };
    expect(fieldAimPreview(enc, hero, id, point)?.valid).toBe(false);
    expect(queueManualSkill(enc, hero.id, id, { point })).toBe(true);
    for (let i = 0; i < 30; i++) stepFieldsEncounter(fe);
    expect(enc.queuedSkills).toHaveLength(0);
    expect(hero.mp).toBe(90);
    expect(hero.skillStates[0].remainingMs).toBe(0);
  });

  function lungeSetup() {
    const setup = field(['fencer']);
    const { hero, foe } = setup;
    hero.skillStates = [FIELD_LUNGE, 'fencer-en-garde'].map(skillId =>
      ({ skillId, remainingMs: 0, cooldownMs: 8000, lastActivationMs: 0 }));
    hero.mp = 90;
    hero.stats.aggroRange = 4;
    foe.pos = { gx: 32.5, gy: 20.5 };
    return setup;
  }

  it('casts Piercing Lunge at 3.5 tiles after following a distant moving target', () => {
    const { fe, enc, hero, foe } = lungeSetup();
    expect(hero.fencer).toBeTruthy();
    expect(fieldTargetsForLeader(enc, hero)).not.toContain(foe);
    expect(fieldTargetsForLeader(enc, hero, FIELD_LUNGE)).toContain(foe);
    expect(fieldAimPreview(enc, hero, FIELD_LUNGE, foe.pos)).toMatchObject({ range: 3.5, walk: true });
    expect(queueManualSkill(enc, hero.id, FIELD_LUNGE, { enemyId: foe.id })).toBe(true);
    for (let i = 0; i < 30; i++) stepFieldsEncounter(fe);
    expect(hero.pos.gx).toBeGreaterThan(20.5);
    expect(hero.mp).toBe(90);
    foe.pos = { gx: 30.5, gy: 27.5 };
    for (let i = 0; i < 900 && enc.queuedSkills.length; i++) stepFieldsEncounter(fe);
    expect(hero.attack).toMatchObject({ skillId: FIELD_LUNGE, targetId: foe.id });
    expect(Math.hypot(hero.pos.gx - foe.pos.gx, hero.pos.gy - foe.pos.gy)).toBeLessThanOrEqual(3.5);
    expect(enc.events.filter(e => e.type === 'fencer-lunge')).toHaveLength(1);
  });

  it.each(['walk', 'skill', 'death'])('cancels a pending lunge on %s', reason => {
    const { fe, enc, hero, foe, control } = lungeSetup();
    queueManualSkill(enc, hero.id, FIELD_LUNGE, { enemyId: foe.id });
    stepFieldsEncounter(fe);
    if (reason === 'walk') control.movement.x = -1;
    if (reason === 'skill') queueManualSkill(enc, hero.id, 'fencer-en-garde');
    if (reason === 'death') { foe.hp = 0; foe.state = 'dead'; }
    stepFieldsEncounter(fe);
    expect(enc.queuedSkills).toHaveLength(0);
    expect(hero.skillStates?.[0].remainingMs).toBe(0);
    if (reason === 'skill') expect(hero.attack?.skillId).toBe('fencer-en-garde');
    else expect(hero.mp).toBe(90);
  });

  it('provides a range guide for every enabled offensive single-target active', () => {
    const { enc, hero, foe } = field();
    for (const skill of Object.values(SKILL_BY_ID)) {
      if (!skill.enabled || skill.kind !== 'active' || skill.category !== 'single') continue;
      expect(needsFieldEnemy(skill.id), skill.id).toBe(true);
      expect(fieldAimPreview(enc, hero, skill.id, foe.pos)?.range, skill.id).toBeGreaterThan(0);
    }
  });

  it.each(['wizard-firebolt', 'warden-tempered-strike', 'archer-marked-prey', 'cryomancer-frostbite-chain',
    'dragoon-dragon-fang', 'gunner-deadeye-cannon', 'rogue-venom-coating'])('pursues the chosen enemy for %s', id => {
    const { fe, enc, hero, foe } = field([SKILL_BY_ID[id].troopId]);
    hero.skillStates = [{ skillId: id, remainingMs: 0, cooldownMs: 8000, lastActivationMs: 0 }];
    hero.mp = 100;
    const distant = { ...foe, id: 'chosen', pos: { gx: 32.5, gy: 20.5 } };
    enc.actors.push(distant);
    expect(queueManualSkill(enc, hero.id, id, { enemyId: distant.id })).toBe(true);
    for (let i = 0; i < 900 && enc.queuedSkills.length; i++) stepFieldsEncounter(fe);
    expect(hero.attack).toMatchObject({ skillId: id, targetId: distant.id });
    expect(fieldAimPreview(enc, hero, id, distant.pos)?.valid).toBe(true);
  });

  it.each(['ninja-ninpou-flame', 'aegis-sage-volcano', 'dragoon-skyward-leap', 'druid-bloom',
    'necromancer-corpse-explosion', 'alchemist-miasma-pool', 'bard-tempo-break', 'reaper-deaths-arrival',
    'priest-seraphim-sanctuary', 'cryomancer-glacial-cataclysm'])('walks to empty ground for %s', id => {
    const { fe, enc, hero } = field([SKILL_BY_ID[id].troopId]);
    hero.skillStates = [{ skillId: id, remainingMs: 0, cooldownMs: 8000, lastActivationMs: 0 }];
    hero.mp = 500;
    const point = { gx: 30.5, gy: 24.5 };
    expect(canAimFieldSkill(id)).toBe(true);
    expect(fieldAimPreview(enc, hero, id, point)?.walk).toBe(true);
    expect(queueManualSkill(enc, hero.id, id, { point })).toBe(true);
    for (let i = 0; i < 900 && enc.queuedSkills.length; i++) stepFieldsEncounter(fe);
    expect(hero.attack?.skillId).toBe(id);
    expect(hero.attack?.fieldAim ?? enc.ultimates?.[0]?.center).toEqual(point);
    for (let i = 0; i < 170; i++) stepFieldsEncounter(fe);
    if (id === 'alchemist-miasma-pool') expect(enc.miasmaPools[0]?.center).toEqual(point);
    if (id === 'dragoon-skyward-leap') expect(hero.pos).toEqual(point);
  });

  it('follows a selected ally for Mend without changing the current leader', () => {
    const { fe, enc, hero, heroes, control } = field(['priest', 'warden']);
    const id = 'priest-mend';
    hero.skillStates = [{ skillId: id, remainingMs: 0, cooldownMs: 8000, lastActivationMs: 0 }];
    hero.mp = 100;
    const ally = heroes[1];
    ally.hp = 1;
    ally.pos = { gx: 20.5, gy: 33.5 };
    expect(fieldAimPreview(enc, hero, id, ally.pos)).toMatchObject({ range: 9, walk: true });
    expect(queueManualSkill(enc, hero.id, id, { allyId: ally.id })).toBe(true);
    for (let i = 0; i < 600 && enc.queuedSkills.length; i++) stepFieldsEncounter(fe);
    expect(control.leaderId).toBe(hero.id);
    expect(hero.attack).toMatchObject({ skillId: id, targetId: ally.id });
  });

  it('matches legacy Idle on a seeded run with untouched controls', () => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard', 'priest'];
    const baseline = createFieldsEncounter(p, generateFields(42), 42);
    const current = createFieldsEncounter(p, generateFields(42), 42);
    for (const encounter of [baseline, current]) {
      encounter.encounter.actors.splice(p.activeParty.length + 2);
      encounter.config = { ...encounter.config, maxMonsters: 2 };
    }
    configureFieldControls(current, fieldPreferences('idle'));
    for (let i = 0; i < 600; i++) {
      stepFieldsEncounter(baseline);
      stepFieldsEncounter(current);
    }
    expect(current.encounter.events).toEqual(baseline.encounter.events);
    expect(current.encounter.actors.map(({ id, pos, hp, mp }) => ({ id, pos, hp, mp })))
      .toEqual(baseline.encounter.actors.map(({ id, pos, hp, mp }) => ({ id, pos, hp, mp })));
    expect(current.pendingDrops).toEqual(baseline.pendingDrops);
    expect(current.pendingXpByTroop).toEqual(baseline.pendingXpByTroop);
  });
});


describe('Party controls outside the wild maps', () => {
  it.each(['crypt', 'raid', 'guildwar', 'dummytest'])('shares movement, targeting and leader changes in %s', mode => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard'];
    const raid = mode === 'raid' ? createBossRaid('two-headed-serpent', p, { seed: 42, runId: 'controls' }) : undefined;
    if (raid) expect(startBossRaidFight(raid)).toBe(true);
    const war = mode === 'guildwar' ? createGuildWar(1, p, { seed: 42 }) : undefined;
    if (war) expect(startGuildWarFight(war)).toBe(true);
    const dummy = mode === 'dummytest' ? createDummyTest(p, createDummyArena(42), ['warden:1', 'wizard:1'], 30_000) : undefined;
    if (mode === 'dummytest') expect(dummy).toBeDefined();
    const session = war ?? dummy ?? raid ?? { encounter: createEncounter(levelSetup(1), { activeParty: p.activeParty, formationEntry: true }) };
    const enc = session.encounter;
    let hitId: string | undefined;
    const input = new PartyInput({} as ConstructorParameters<typeof PartyInput>[0], id => id === hitId);
    input.bind(session, { ...fieldPreferences('manual'), inputMode: 'desktop' });
    expect(input.switchFieldLeader('wizard')).toBe(true);
    const hero = enc.actors.find(a => a.id === 'wizard')!;
    const foe = enc.actors.find(a => a.team === 'crypt')!;
    const storm = 'wizard-storm-rain';
    const bolt = 'wizard-firebolt';
    hero.mp = 100;
    hero.skillStates = [storm, bolt].map(skillId => ({ skillId, remainingMs: 0, cooldownMs: 8000, lastActivationMs: 0 }));
    expect(fieldTargetsForLeader(enc, hero, bolt)).toContain(foe);
    hitId = foe.id;
    input.aimFieldSkill(bolt);
    input.pick(project(enc.room.projection, foe.pos));
    expect(enc.queuedSkills[0]?.aim?.enemyId).toBe(foe.id);
    hitId = undefined;
    const point = project(enc.room.projection, hero.pos);
    input.pick(point);
    expect(enc.queuedSkills).toHaveLength(0);
    input.aimFieldSkill(storm);
    const outside = { gx: enc.room.bounds.minGx - 2, gy: enc.room.bounds.minGy - 2 };
    input.pick(project(enc.room.projection, outside));
    expect(enc.queuedSkills).toHaveLength(0);
    expect(enc.fieldControl).toMatchObject({ reservedSkill: storm, feedback: 'Invalid aim' });
    input.pick(point);
    expect(enc.queuedSkills[0]?.aim?.point).toEqual(hero.pos);
    expect(enc.fieldControl?.reservedSkill).toBeNull();
    expect(input.groundCastFeedback()).toBe('Cast confirmed');
    input.moveFieldLeader(1, 0);
    expect(enc.queuedSkills).toHaveLength(0);
    expect(input.groundCastFeedback()).toBe('');
    input.moveFieldLeader(0, 0);
    const preview = fieldAimPreview(enc, hero, storm, hero.pos);
    input.aimFieldSkill(storm);
    input.pick(point);
    if (raid) stepBossRaid(raid, STEP_MS);
    else if (war) stepGuildWar(war);
    else if (dummy) stepDummyTest(dummy);
    else stepEncounter(enc);
    input.afterStep();
    expect(enc.events.find(e => e.type === 'storm-windup')).toMatchObject({ cells: preview?.cells });
    expect(input.groundCastFeedback()).toBe('Casting');
    expect(enc.fieldControl?.leaderId).toBe('wizard');
    if (war) expect(war.trailLeaderId).toBe(hero.id);
    hero.hp = 0;
    input.afterStep();
    expect(enc.fieldControl?.leaderId).toBe('warden');
    enc.fieldControl!.targetId = foe.id;
    enc.waveClearedAt = enc.timeMs;
    input.afterStep();
    expect(enc.fieldControl?.targetId).toBeNull();
    enc.winner = 'hero';
    input.afterStep();
    expect(enc.fieldControl).toBeUndefined();
    expect(input.session).toBeUndefined();
  });

  it('defaults Quick Cast off and saves the Desktop preference', () => {
    const save = createProgression();
    expect(save.fieldControls.quickCast).toBe(false);
    expect(normalizeProgression({ fieldControls: { inputMode: 'desktop' } }).fieldControls.quickCast).toBe(false);
    save.fieldControls.quickCast = true;
    expect(normalizeProgression(JSON.parse(JSON.stringify(save))).fieldControls.quickCast).toBe(true);
  });

  it('quick casts Desktop skills at the live cursor and respects Target Snap', () => {
    const preferences = { ...fieldPreferences('manual'), inputMode: 'desktop' as const };
    const { fe, enc, hero, foe, control } = field(['wizard', 'priest'], preferences);
    const ally = enc.actors.find(actor => actor.id === 'priest')!;
    const storm = 'wizard-storm-rain';
    const bolt = 'wizard-firebolt';
    const nova = 'wizard-frost-nova';
    const mend = 'priest-mend';
    hero.skillStates = [storm, bolt, nova].map(skillId => ({ skillId, remainingMs: 0, cooldownMs: 8000, lastActivationMs: 0 }));
    ally.skillStates = [{ skillId: mend, remainingMs: 0, cooldownMs: 8000, lastActivationMs: 0 }];
    hero.mp = ally.mp = 100;
    foe.pos = { gx: hero.pos.gx + 1.5, gy: hero.pos.gy };
    let overCanvas = true;
    const size = { width: 8192, height: 8192 };
    const canvas = {
      ownerDocument: { elementFromPoint: (): object | null => overCanvas ? canvas : null },
      getBoundingClientRect: () => ({ ...size, left: 0, top: 0, right: size.width, bottom: size.height }),
    };
    const graphics = Object.fromEntries([
      'clear', 'setDepth', 'fillStyle', 'lineStyle', 'fillEllipse', 'strokeEllipse', 'fillTriangle',
      'fillPoints', 'strokePoints', 'fillCircle', 'strokeCircle', 'lineBetween',
    ].map(method => [method, vi.fn().mockReturnThis()]));
    const scene = {
      add: { graphics: () => graphics },
      game: { canvas },
      scale: { gameSize: size },
      cameras: { main: { zoom: 1, getWorldPoint: (x: number, y: number) => ({ x, y }) } },
    } as unknown as ConstructorParameters<typeof PartyInput>[0];
    const input = new PartyInput(scene, () => false);
    const hover = (point: typeof hero.pos) => {
      const { x, y } = project(enc.room.projection, point);
      input.updateAimPointer(x, y);
    };
    input.bind(fe, preferences);
    hover(hero.pos);
    input.castFieldHotkey(storm);
    expect(control.reservedSkill).toBe(storm);
    expect(enc.queuedSkills).toHaveLength(0);

    const quickCast = { ...preferences, quickCast: true };
    input.bind(fe, quickCast);
    hover(hero.pos);
    input.castFieldHotkey(storm);
    expect(control.reservedSkill).toBeNull();
    expect(enc.queuedSkills[0]).toMatchObject({ skillId: storm, aim: { point: hero.pos } });

    input.cancelFieldSkill();
    const distantGround = { gx: hero.pos.gx + 12, gy: hero.pos.gy };
    hover(distantGround);
    input.castFieldHotkey(storm);
    expect(enc.queuedSkills[0]).toMatchObject({ skillId: storm, aim: { point: distantGround }, route: [] });
    expect(input.groundCastFeedback()).toBe('Walking to cast');
    input.draw();
    expect(graphics.strokePoints).not.toHaveBeenCalled();
    expect(graphics.strokeCircle).not.toHaveBeenCalled();

    // Manually arming the same skill still draws a range polygon and tile outlines.
    input.aimFieldSkill(storm);
    input.draw();
    expect(graphics.strokePoints.mock.calls.map(([points]) => points.length)).toEqual([48, ...Array(9).fill(4)]);
    input.aimFieldSkill(null);

    hover(foe.pos);
    input.castFieldHotkey(bolt);
    expect(enc.queuedSkills[0]).toMatchObject({ skillId: bolt, aim: { enemyId: foe.id } });
    input.cancelFieldSkill();
    input.bind(fe, { ...quickCast, targetSnap: false });
    input.castFieldHotkey(bolt);
    expect(control.feedback).toBe('No enemy under cursor');
    expect(enc.queuedSkills).toHaveLength(0);

    overCanvas = false;
    input.castFieldHotkey(storm);
    expect(control.feedback).toBe('Move cursor over the battlefield');
    expect(enc.queuedSkills).toHaveLength(0);
    input.castFieldHotkey(nova);
    expect(enc.queuedSkills[0]).toMatchObject({ skillId: nova });

    input.bind(fe, quickCast);
    expect(input.switchFieldLeader(ally.id)).toBe(true);
    overCanvas = true;
    hover(hero.pos);
    input.castFieldHotkey(mend);
    expect(enc.queuedSkills[0]).toMatchObject({ skillId: mend, aim: { allyId: hero.id } });

    input.bind(fe, { ...quickCast, inputMode: 'controller' });
    expect(input.switchFieldLeader(hero.id)).toBe(true);
    input.castFieldHotkey(storm);
    expect(control.reservedSkill).toBe(storm);
    expect(enc.queuedSkills).toHaveLength(0);
  });

  it('supports Desktop basic attack range aim, kiting, persistent target pursuit and targetSnap toggle', () => {
    const save = createProgression();
    expect(normalizeProgression({ gold: 25 }).fieldControls.targetSnap).toBe(true);
    expect(normalizeProgression({ gold: 25 }).fieldControls.continuousAttack).toBe(true);
    save.fieldControls.targetSnap = false;
    save.fieldControls.continuousAttack = false;
    expect(normalizeProgression(JSON.parse(JSON.stringify(save))).fieldControls.targetSnap).toBe(false);
    expect(normalizeProgression(JSON.parse(JSON.stringify(save))).fieldControls.continuousAttack).toBe(false);

    const { fe, enc, hero, foe, control } = field(['wizard', 'priest'], { ...fieldPreferences('manual'), inputMode: 'desktop', targetSnap: true });
    const ally = enc.actors.find(a => a.id === 'priest')!;
    const farFoe = { ...foe, id: 'far-foe', pos: { gx: hero.pos.gx + hero.stats.range + 2.5, gy: hero.pos.gy }, hp: 500 };
    foe.pos = { gx: hero.pos.gx + 1.5, gy: hero.pos.gy };
    foe.hp = 500;
    enc.actors.push(farFoe);

    let hitId: string | undefined;
    const input = new PartyInput({} as ConstructorParameters<typeof PartyInput>[0], id => id === hitId);
    input.bind(fe, { ...fieldPreferences('manual'), inputMode: 'desktop', targetSnap: true });

    // Moving away (kiting) then pressing A keeps the moveRoute active while entering basic aim.
    expect(requestFieldMove(enc, { gx: hero.pos.gx - 3, gy: hero.pos.gy })).toBe(true);
    expect(input.fieldBasicAttack()).toBe(true);
    expect(control.reservedSkill).toBe(FIELD_BASIC_AIM);
    expect(control.moveRoute).toBeDefined();
    expect(fieldAimPreview(enc, hero, FIELD_BASIC_AIM, farFoe.pos)?.range).toBe(hero.stats.range);

    // Clicking near farFoe with targetSnap ON snaps to farFoe (not closer foe) and walks into range to attack it.
    hitId = undefined;
    const nearFar = project(enc.room.projection, { gx: farFoe.pos.gx + 0.5, gy: farFoe.pos.gy });
    input.pick(nearFar);
    expect(control.reservedSkill).toBeNull();
    expect(control.attackTargetId).toBe(farFoe.id);
    expect(control.attackPersist).toBe(true);

    // Step until hero walks into range and lands a basic attack on farFoe, while persistence stays active.
    let attackedFar = false;
    for (let i = 0; i < 300; i++) {
      stepFieldsEncounter(fe);
      if (hero.attack?.targetId === farFoe.id) { attackedFar = true; break; }
    }
    expect(attackedFar).toBe(true);
    expect(control.attackPersist).toBe(true);
    expect(control.attackTargetId).toBe(farFoe.id);

    // Killing farFoe stops persistent attack cleanly without auto-switching to closer foe.
    farFoe.hp = 0;
    farFoe.state = 'dead';
    hero.attack = null;
    stepFieldsEncounter(fe);
    expect(control.attackTargetId).toBeUndefined();
    expect(control.attackPersist).toBe(false);
    expect(hero.attack).toBeNull();

    // Clicking empty ground while aiming basic attack walks there and cancels aim.
    input.aimFieldBasic();
    const emptyGround = project(enc.room.projection, { gx: hero.pos.gx - 2, gy: hero.pos.gy + 2 });
    input.pick(emptyGround);
    expect(control.reservedSkill).toBeNull();
    expect(control.moveRoute).toBeDefined();

    // With targetSnap OFF, clicking near foe without a direct sprite hit moves instead of snapping.
    input.bind(fe, { ...fieldPreferences('manual'), inputMode: 'desktop', targetSnap: false });
    input.aimFieldBasic();
    hitId = undefined;
    input.pick(project(enc.room.projection, { gx: foe.pos.gx + 0.5, gy: foe.pos.gy }));
    expect(control.attackTargetId).toBeUndefined();
    expect(control.moveRoute).toBeDefined();

    // Target snap also works for single-target ally skills when enabled.
    input.bind(fe, { ...fieldPreferences('manual'), inputMode: 'desktop', targetSnap: true });
    input.switchFieldLeader('priest');
    ally.mp = 100;
    ally.skillStates = [{ skillId: 'priest-mend', remainingMs: 0, cooldownMs: 5000, lastActivationMs: 0 }];
    input.aimFieldSkill('priest-mend');
    hitId = undefined;
    input.pick(project(enc.room.projection, { gx: hero.pos.gx + 0.4, gy: hero.pos.gy }));
    expect(enc.queuedSkills[0]?.aim?.allyId).toBe(hero.id);

    // With continuousAttack OFF, clicking a monster performs exactly 1 attack and stops.
    input.bind(fe, { ...fieldPreferences('manual'), inputMode: 'desktop', targetSnap: true, continuousAttack: false });
    input.switchFieldLeader('wizard');
    hero.attack = null;
    hero.cooldownMs = 0;
    const beforeAttacks = hero.attacksStarted;
    input.aimFieldBasic();
    input.pick(project(enc.room.projection, foe.pos));
    expect(control.attackTargetId).toBe(foe.id);
    expect(control.attackPersist).toBe(false);
    for (let i = 0; i < 180; i++) stepFieldsEncounter(fe);
    expect(hero.attacksStarted).toBe(beforeAttacks + 1);
    expect(control.attackTargetId).toBeUndefined();
  });
});
