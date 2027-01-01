import { describe, expect, it } from 'vitest';
import { resolvePose } from './animation';
import { clipLengthMs, impactTimeMs } from './clips';
import { stepEncounter } from './encounter';
import { FIELD_STAGES, fieldStageKey, getFieldStageClearKills } from './fieldStages';
import { generateFields, type FieldsMap } from './fields';
import { generateFrostveil } from './frostveil';
import { generateMirewood } from './mirewood';
import { generateMap } from './overworld';
import { generateSteppe } from './steppe';
import {
  createFieldsEncounter, FIELDS_HERO_AGGRO_RANGE, FIELDS_HERO_RESPAWN_MS,
  FIELDS_MONSTER_COUNT, FIELDS_MONSTER_KINDS, FIELDS_STEP_MS, stepFieldsEncounter,
} from './fieldsEncounter';
import { getMapConfig } from './maps';
import { MONSTERS } from './monsters';
import {
  addLootItems, addPartyCombatXp, addTroopXpMap, attributePointCost, createProgression, equipItem, getTroopProgress,
  normalizeProgression, recordWildFieldCombat, spendAttributes, type Progression,
} from './progression';
import { nextRandom } from './rng';
import { cellCenter, cellKey, cellOf } from './room';
import { SERPENT_KIT, type SerpentElement } from './serpent';

function serpentFight(element: SerpentElement) {
  const p = createProgression();
  p.activeParty = ['warden', 'wizard', 'priest'];
  const fe = createFieldsEncounter(p, generateFields(42), 42);
  const enc = fe.encounter;
  const boss = enc.actors.find((a) => a.monster === 'two-headed-serpent')!;
  const heroes = enc.actors.filter((a) => a.team === 'hero');
  enc.actors = [...heroes, boss];
  enc.room = { ...enc.room, walls: [] };
  boss.pos = { gx: 20, gy: 20 };
  boss.stats.critChancePct = 0;
  const positions = [{ gx: 22, gy: 20 }, { gx: 22.4, gy: 20.5 }, { gx: 17.5, gy: 20 }];
  heroes.forEach((hero, i) => {
    hero.pos = positions[i];
    hero.stats.moveSpeed = 0;
    hero.cooldownMs = 60_000;
  });
  enc.rngState = [1, 2, 3, 4].find((seed) => (nextRandom(seed).value < 0.5) === (element === 'fire'))!;
  return { fe, enc, boss, heroes };
}

function woodedCorner(lastTreeRow: number) {
  const p = createProgression();
  p.activeParty = ['rogue', 'archer'];
  const map = generateFields(99);
  map.grid.walls = [];
  map.props = new Set(Array.from({ length: lastTreeRow + 1 }, (_, gy) => cellKey({ gx: 12, gy })));
  map.spawnCells = [{ gx: 6, gy: 14 }];
  const fe = createFieldsEncounter(p, map, 99);
  const [rogue, archer] = fe.encounter.actors;
  const [blocked, reachable] = fe.encounter.actors.filter((a) => a.team === 'crypt');
  fe.encounter.actors = [rogue, archer, blocked];
  rogue.pos = { gx: 11.8, gy: 13.7 };
  archer.pos = cellCenter(11, 13);
  blocked.pos = cellCenter(13, 13);
  reachable.pos = cellCenter(8, 13);
  for (const monster of [blocked, reachable]) {
    monster.awaitingProvocation = false;
    monster.stats.moveSpeed = 0;
    monster.stats.aggroRange = 0;
    monster.cooldownMs = 60_000;
    monster.hp = 1_000;
  }
  return { fe, rogue, archer, blocked, reachable };
}

describe('fieldsEncounter', () => {
  it.each([
    ['fields', ['earthlime', 'bramble-hare', 'moss-beetle']],
    ['forest', ['lanternshade', 'spore-moth', 'wisp-owl']],
    ['steppe', ['dustwisp', 'cactus-golem', 'sun-scarab']],
    ['mirewood', ['gloomspore-puffball', 'bog-toad']],
    ['frostveil', ['cryowisp', 'frost-fox', 'glacier-beetle']],
  ] as const)('spawns only the selected %s monsters as retaliate-only', (mapId, neutralKinds) => {
    const fe = createFieldsEncounter(createProgression(), generateMap(mapId, 42) as FieldsMap, 42, 42, 5);
    const monsters = fe.encounter.actors.filter((actor) => actor.team === 'crypt');
    const neutral = new Set(monsters.filter((actor) => actor.awaitingProvocation).map((actor) => actor.monster));

    expect(neutral).toEqual(new Set(neutralKinds));
    expect(monsters.some((actor) => !actor.boss && !actor.awaitingProvocation)).toBe(true);
    expect(monsters.some((actor) => actor.boss)).toBe(true);
    expect(monsters.every((actor) => !actor.boss || !actor.awaitingProvocation)).toBe(true);
  });

  it('lets Rogue pass Archer in a one-tile lane when they have a quarter tile of clearance', () => {
    const { fe, rogue, archer, reachable } = woodedCorner(63);
    const enc = fe.encounter;
    enc.actors = [rogue, archer, reachable];
    const trees = Array.from({ length: 5 }, (_, i) => i + 7)
      .flatMap((gx) => [{ gx, gy: 13 }, { gx, gy: 15 }]);
    enc.room = { ...enc.room, walls: [...enc.room.walls, ...trees] };
    for (const tree of trees) fe.walkable.delete(cellKey(tree));
    rogue.pos = { gx: 8.5, gy: 14.15 };
    archer.pos = { gx: 9.35, gy: 14.45 };
    archer.cooldownMs = 60_000;
    reachable.pos = { gx: 11.5, gy: 14.15 };

    for (let t = 0; t < 4000 && reachable.hp === 1_000; t += FIELDS_STEP_MS) {
      stepFieldsEncounter(fe);
      expect(rogue.pos.gy).toBeCloseTo(14.15, 8);
      expect(archer.pos.gy).toBeCloseTo(14.45, 8);
    }
    expect(rogue.pos.gx).toBeGreaterThan(archer.pos.gx);
    expect(reachable.hp).toBeLessThan(1_000);
  });

  it('gently separates overlapping wild allies to a quarter tile', () => {
    const { fe, rogue, archer } = woodedCorner(63);
    fe.encounter.actors = [rogue, archer];
    rogue.pos = cellCenter(10, 14);
    archer.pos = cellCenter(10, 14);

    for (let i = 0; i < 60; i++) stepEncounter(fe.encounter);

    expect(Math.hypot(rogue.pos.gx - archer.pos.gx, rogue.pos.gy - archer.pos.gy)).toBeCloseTo(0.25, 5);
  });

  it('takes Rogue and Archer around the trees to attack a monster across a corner', () => {
    const { fe, rogue, archer, blocked } = woodedCorner(20);
    const passedTrees = new Set<string>();
    for (let t = 0; t < 20_000; t += FIELDS_STEP_MS) {
      stepFieldsEncounter(fe);
      for (const hero of [rogue, archer]) {
        expect(fe.walkable.has(cellKey(cellOf(hero.pos)))).toBe(true);
        if (hero.pos.gy >= 21) passedTrees.add(hero.id);
      }
    }
    for (const hero of [rogue, archer]) {
      expect(passedTrees.has(hero.id)).toBe(true);
      expect(fe.encounter.events.some((e) => e.type === 'hit' && e.attacker === hero.id && e.target === blocked.id)).toBe(true);
    }
  });

  it('skips an unreachable nearby monster, fights a reachable one, then resumes roaming', () => {
    const { fe, rogue, archer, blocked, reachable } = woodedCorner(63);
    fe.config = { ...fe.config, respawnMinMs: 60_000, respawnMaxMs: 60_000 };
    fe.encounter.actors.push(reachable);
    reachable.hp = 1;
    for (let t = 0; t < 6500; t += FIELDS_STEP_MS) stepFieldsEncounter(fe);

    expect(reachable.hp).toBe(0);
    expect(blocked.hp).toBe(1_000);
    expect(fe.march?.leaderId).toBe(rogue.id);
    expect(rogue.pos.gx).toBeLessThan(8);
    expect(archer.pos.gx).toBeLessThan(10);
  });

  it('drops a patrol target when a tree blocks movement on the only active axis', () => {
    const { fe, blocked } = woodedCorner(63);
    fe.encounter.actors = [blocked];
    blocked.pos = { gx: 13.01, gy: 13.5 };
    blocked.stats.moveSpeed = 2;
    fe.monsterRoam[blocked.id] = { target: cellCenter(11, 13), pauseMs: 0 };

    stepFieldsEncounter(fe);

    expect(blocked.pos).toEqual({ gx: 13.01, gy: 13.5 });
    expect(fe.monsterRoam[blocked.id].target).toBeNull();
    expect(fe.monsterRoam[blocked.id].pauseMs).toBeGreaterThan(0);
  });

  it('defines earthliar, earthlime, and treant with local detection range (5-6 tiles)', () => {
    for (const kind of ['earthliar', 'earthlime', 'treant'] as const) {
      const m = MONSTERS[kind];
      expect(m).toBeDefined();
      expect(m.base.aggroRange).toBeGreaterThanOrEqual(5);
      expect(m.base.aggroRange).toBeLessThanOrEqual(6);
    }
  });

  it('spawns activeParty and random field monsters on createFieldsEncounter', () => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard', 'priest', 'bard'];
    const map = generateFields(42);
    const fe = createFieldsEncounter(p, map, 101);

    const heroes = fe.encounter.actors.filter((a) => a.team === 'hero');
    const monsters = fe.encounter.actors.filter((a) => a.team === 'crypt');
    expect(heroes.map((h) => h.id)).toEqual(['warden', 'wizard', 'priest', 'bard']);
    for (const h of heroes) expect(h.stats.aggroRange).toBe(FIELDS_HERO_AGGRO_RANGE);
    const regularMonsters = monsters.filter((m) => !fe.bossConfigs.has(m.id));
    const bosses = monsters.filter((m) => fe.bossConfigs.has(m.id));
    expect(regularMonsters.length).toBe(FIELDS_MONSTER_COUNT);
    expect(bosses.length).toBe(getMapConfig('fields').bosses.reduce((s, b) => s + b.count, 0));
    expect(bosses.every((b) => b.boss === 'field')).toBe(true);
    expect(regularMonsters.every((m) => m.monster && FIELDS_MONSTER_KINDS.includes(m.monster))).toBe(true);
    expect(regularMonsters.some((m) => m.monster === 'skeleton')).toBe(true);
  });

  it.each(['fire', 'ice'] as const)('plays the serpent cast and releases %s once at the cue', (element) => {
    const { fe, enc, boss } = serpentFight(element);
    enc.skillMode = 'manual';
    stepFieldsEncounter(fe);
    const cast = boss.attack!;
    expect(cast.serpentCast?.element).toBe(element);
    const windup = enc.events.find((e) => e.type === 'serpent-windup' && e.attackId === cast.id);
    expect(windup).toMatchObject({ element, aim: cast.serpentCast?.aim, origin: boss.pos });
    const releaseMs = SERPENT_KIT.castRelease.delayMs;
    while (cast.elapsedMs + FIELDS_STEP_MS < releaseMs - 1e-6) stepFieldsEncounter(fe);
    expect(resolvePose(boss)).toMatchObject({ serpentCast: true, direction: 'se', index: SERPENT_KIT.castRelease.sourceFrameIndex });
    expect(enc.events.some((e) => e.type === 'serpent-release')).toBe(false);

    stepFieldsEncounter(fe);
    expect(boss.attack).toBeNull();
    expect(resolvePose(boss, enc.timeMs)).toMatchObject({
      serpentCast: true, direction: 'se', index: SERPENT_KIT.castRelease.sourceFrameIndex,
    });
    for (let i = 0; i < 35; i++) stepFieldsEncounter(fe);
    expect(resolvePose(boss, enc.timeMs).serpentCast).toBeUndefined();
    const start = enc.events.find((e) => e.type === 'attack-start' && e.attackId === cast.id)!;
    const releases = enc.events.filter((e) => e.type === 'serpent-release' && e.attackId === cast.id);
    expect(releases).toHaveLength(1);
    expect(releases[0]).toMatchObject({ element, facing: 'se', origin: { gx: 20, gy: 20 } });
    expect(releases[0].t - start.t).toBeCloseTo(releaseMs, -2);
    const hits = enc.events.filter((e) => e.type === 'hit').filter((e) => e.attackId === cast.id);
    expect(hits.map((h) => h.target)).toEqual(['warden', 'wizard']);
    expect(hits.every((h) => h.skillId === `serpent-${element}` && h.t === releases[0].t)).toBe(true);
    expect(enc.events.some((e) => e.type === 'cast-release' && e.attackId === cast.id)).toBe(false);
  });

  it('dodges a hostile serpent cone in Auto mode while troops behind it keep their retreats ready', () => {
    const { fe, enc, heroes } = serpentFight('fire');
    const [warden, wizard, priest] = heroes;
    for (let i = 0; i < 65; i++) stepFieldsEncounter(fe);
    const release = enc.events.find((event) => event.type === 'serpent-release')!;
    const retreats = enc.events.filter((event) => event.type === 'emergency-retreat-fx')
      .filter((event) => event.phase === 'land');
    expect(retreats.map((event) => event.actor).sort()).toEqual([warden.id, wizard.id].sort());
    expect(retreats.every((event) => event.t < release.t)).toBe(true);
    expect(heroes.every((hero) => hero.hp === hero.stats.maxHp)).toBe(true);
    expect(priest.skillStates!.find((state) => state.skillId === 'priest-divine-passage')?.remainingMs).toBe(0);
  });

  it('pins Basilisk to the breath origin only until the jaws start closing', () => {
    const { boss } = serpentFight('ice');
    const origin = { gx: 20, gy: 20 };
    boss.serpentRelease = { t: 900, facing: 'nw', origin };
    boss.state = 'idle';
    expect(resolvePose(boss, 999)).toMatchObject({ index: 4, frame: 20, releaseOrigin: origin });
    for (const [now, index] of [[1000, 5], [1090, 6], [1175, 7]]) {
      const pose = resolvePose(boss, now);
      expect(pose).toMatchObject({ serpentCast: true, direction: 'nw', index, frame: 16 + index });
      expect(pose.releaseOrigin).toBeUndefined();
    }
    expect(resolvePose(boss, 1255).action).toBe('idle');
    boss.state = 'walk';
    expect(resolvePose(boss, 1000).action).toBe('walk');
  });

  it('uses the normal bite while the spell is on cooldown', () => {
    const { fe, enc, boss, heroes } = serpentFight('fire');
    heroes[0].pos.gx = boss.pos.gx + 1;
    boss.serpentCastReadyAt = 4000;
    stepFieldsEncounter(fe);
    const bite = boss.attack!;
    expect(bite.serpentCast).toBeUndefined();
    expect(impactTimeMs(boss.anim.clips.attack)).toBe(270);
    expect(clipLengthMs(boss.anim.clips.attack)).toBe(590);
    expect(clipLengthMs(boss.anim.clips.walk)).toBe(460);
    expect(clipLengthMs(boss.anim.clips.death)).toBe(550);
    expect(resolvePose(boss)).toMatchObject({ action: 'attack', index: 0 });
    for (let i = 0; i < 35; i++) stepFieldsEncounter(fe);
    expect(enc.events.filter((e) => e.type === 'hit' && e.attackId === bite.id)).toHaveLength(1);
    expect(enc.events.some((e) => e.type === 'serpent-release')).toBe(false);
  });

  it('respawns fallen party members after 20 seconds', () => {
    expect(FIELDS_HERO_RESPAWN_MS).toBe(20000);
    const p = createProgression();
    p.activeParty = ['warden', 'wizard'];
    const map = generateFields(7);
    const fe = createFieldsEncounter(p, map, 7);
    // Keep the field free of monsters so combat doesn't interrupt the 20s respawn check.
    fe.encounter.actors = fe.encounter.actors.filter((a) => a.team === 'hero');

    const wizard = fe.encounter.actors.find((a) => a.id === 'wizard')!;
    wizard.hp = 0;
    wizard.state = 'dead';
    wizard.stateMs = 0;

    stepFieldsEncounter(fe, FIELDS_STEP_MS);
    expect(fe.heroRespawns['wizard']).toBe(FIELDS_HERO_RESPAWN_MS);

    for (let t = 0; t < FIELDS_HERO_RESPAWN_MS; t += FIELDS_STEP_MS) {
      stepFieldsEncounter(fe, FIELDS_STEP_MS);
    }
    expect(fe.heroRespawns['wizard']).toBeUndefined();
    expect(wizard.hp).toBe(wizard.stats.maxHp);
    expect(wizard.state).not.toBe('dead');
    expect(fe.defeated).toBe(false);
  });

  it('marks the encounter defeated and stops respawning when all party members die', () => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard'];
    const map = generateFields(7);
    const fe = createFieldsEncounter(p, map, 7);

    for (const hero of fe.encounter.actors.filter((a) => a.team === 'hero')) {
      hero.hp = 0;
      hero.state = 'dead';
      hero.stateMs = 0;
    }

    stepFieldsEncounter(fe, FIELDS_STEP_MS);
    expect(fe.defeated).toBe(true);
    expect(fe.heroRespawns).toEqual({});

    for (let t = 0; t < FIELDS_HERO_RESPAWN_MS + 1000; t += FIELDS_STEP_MS) {
      stepFieldsEncounter(fe, FIELDS_STEP_MS);
    }
    expect(fe.defeated).toBe(true);
    expect(fe.encounter.actors.filter((a) => a.team === 'hero').every((a) => a.hp <= 0 && a.state === 'dead')).toBe(true);
  });

  it('cleans up defeated monsters and respawns new random monsters', () => {
    const p = createProgression();
    const map = generateFields(12);
    const fe = createFieldsEncounter(p, map, 12);

    const monster = fe.encounter.actors.find((a) => a.team === 'crypt' && !fe.bossConfigs.has(a.id))!;
    const deadId = monster.id;
    monster.hp = 0;
    monster.state = 'dead';
    monster.stateMs = 0;

    // Step enough for death clip + linger + respawn delay (max ~7s)
    for (let t = 0; t < 8500; t += FIELDS_STEP_MS) {
      stepFieldsEncounter(fe, FIELDS_STEP_MS);
    }

    expect(fe.encounter.actors.some((a) => a.id === deadId)).toBe(false);
    const regularMonsters = fe.encounter.actors.filter((a) => a.team === 'crypt' && !fe.bossConfigs.has(a.id));
    expect(regularMonsters.length + fe.pendingMonsterRespawns.length).toBe(FIELDS_MONSTER_COUNT);
  });

  it('rolls drops once when monsters die and banks them via addLootItems', () => {
    let p = createProgression();
    const map = generateFields(21);
    const fe = createFieldsEncounter(p, map, 21);

    const monsters = fe.encounter.actors.filter((a) => a.team === 'crypt');
    for (const m of monsters) {
      m.hp = 0;
      m.state = 'dead';
      m.stateMs = 0;
    }

    stepFieldsEncounter(fe, FIELDS_STEP_MS);
    const firstBatch = fe.pendingDrops.splice(0, fe.pendingDrops.length);
    expect(firstBatch.length).toBeGreaterThan(0);

    // Stepping again does not re-roll drops for the same corpses.
    stepFieldsEncounter(fe, FIELDS_STEP_MS);
    expect(fe.pendingDrops.length).toBe(0);

    const totals: Record<string, number> = {};
    for (const ev of firstBatch) {
      for (const d of ev.drops) totals[d.itemId] = (totals[d.itemId] ?? 0) + d.qty;
    }
    const res = addLootItems(p, totals);
    expect(res.ok).toBe(true);
    if (res.ok) p = res.state;
    expect(Object.keys(p.items).length).toBeGreaterThan(0);
  });

  it('moves the party together when roaming and engages monsters within 6 tiles', () => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard'];
    const map = generateFields(99);
    const fe = createFieldsEncounter(p, map, 99);

    const warden = fe.encounter.actors.find((a) => a.id === 'warden')!;
    const startPos = { ...warden.pos };
    const monsterStarts = fe.encounter.actors
      .filter((a) => a.team === 'crypt')
      .map((m) => ({ m, pos: { ...m.pos } }));

    for (let t = 0; t < 3000; t += FIELDS_STEP_MS) {
      stepFieldsEncounter(fe, FIELDS_STEP_MS);
    }
    const moved = Math.hypot(warden.pos.gx - startPos.gx, warden.pos.gy - startPos.gy);
    expect(moved).toBeGreaterThan(0.3);
    expect(warden.walkMs).toBeGreaterThan(0);

    const anyMonsterRoamed = monsterStarts.some(({ m, pos }) =>
      Math.hypot(m.pos.gx - pos.gx, m.pos.gy - pos.gy) > 0.2 && m.walkMs > 0,
    );
    expect(anyMonsterRoamed).toBe(true);

    // Place a hostile monster 3 tiles from Warden and verify engagement.
    const target = fe.encounter.actors.find((a) => a.team === 'crypt' && !a.boss && !a.awaitingProvocation)!;
    const heroes = fe.encounter.actors.filter((a) => a.team === 'hero');
    fe.encounter.actors = [...heroes, target];
    fe.encounter.fieldTargets?.clear();
    target.pos = cellCenter(Math.round(warden.pos.gx) + 3, Math.round(warden.pos.gy));
    const initialHp = target.hp;
    for (let t = 0; t < 3500; t += FIELDS_STEP_MS) {
      stepFieldsEncounter(fe, FIELDS_STEP_MS);
    }
    expect(target.hp).toBeLessThan(initialHp);
  });

  it('spawns Sunscar Steppe monsters and Kharok casts Solar Rupture first', () => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard'];
    const map = generateSteppe(77);
    const fe = createFieldsEncounter(p, map, 77);
    fe.encounter.skillMode = 'manual';

    const kharok = fe.encounter.actors.find((a) => a.monster === 'kharok');
    expect(kharok).toBeDefined();
    expect(kharok!.boss).toBe('field');
    expect(fe.encounter.actors.some((a) => a.monster === 'dune-stalker' || a.monster === 'sunscale-scorpion' || a.monster === 'dustwisp')).toBe(true);

    // Move Kharok right near the party and step until Solar Rupture marks & erupts.
    const warden = fe.encounter.actors.find((a) => a.id === 'warden')!;
    kharok!.pos = { gx: warden.pos.gx + 2, gy: warden.pos.gy };
    kharok!.state = 'idle';
    kharok!.attack = null;
    kharok!.cooldownMs = 0;

    for (let t = 0; t < 1500; t += FIELDS_STEP_MS) {
      stepFieldsEncounter(fe, FIELDS_STEP_MS);
    }

    expect(fe.encounter.events.some((e) => e.type === 'kharok-rupture-mark' && e.source === kharok!.id)).toBe(true);
    expect(fe.encounter.events.some((e) => e.type === 'kharok-rupture-erupt' && e.source === kharok!.id)).toBe(true);
    expect(fe.encounter.events.some((e) => e.type === 'hit' && e.attacker === kharok!.id && e.skillId === 'solar-rupture')).toBe(true);
  });

  it('spawns Mirewood monsters and Mycelion casts Sporefall Bloom first', () => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard'];
    const map = generateMirewood(55);
    const fe = createFieldsEncounter(p, map, 55);
    fe.encounter.skillMode = 'manual';

    const mycelion = fe.encounter.actors.find((a) => a.monster === 'mycelion');
    expect(mycelion).toBeDefined();
    expect(mycelion!.boss).toBe('field');
    expect(fe.encounter.actors.some((a) =>
      a.monster === 'sporeling-dasher' || a.monster === 'blightcap-brute' || a.monster === 'gloomspore-puffball',
    )).toBe(true);

    const warden = fe.encounter.actors.find((a) => a.id === 'warden')!;
    mycelion!.pos = { gx: warden.pos.gx + 2, gy: warden.pos.gy };
    mycelion!.state = 'idle';
    mycelion!.attack = null;
    mycelion!.cooldownMs = 0;

    for (let t = 0; t < 1500; t += FIELDS_STEP_MS) {
      stepFieldsEncounter(fe, FIELDS_STEP_MS);
    }

    expect(fe.encounter.events.some((e) => e.type === 'mycelion-bloom-mark' && e.source === mycelion!.id)).toBe(true);
    expect(fe.encounter.events.some((e) => e.type === 'mycelion-bloom-erupt' && e.source === mycelion!.id)).toBe(true);
    expect(fe.encounter.events.some((e) => e.type === 'hit' && e.attacker === mycelion!.id && e.skillId === 'sporefall-bloom')).toBe(true);
  });

  it('cascades Kharok, Mycelion, and Skarr AoEs in horizontal, diagonal, and vertical dominoes', () => {
    // 1. Kharok: horizontal domino (-3 gx per stage)
    const p1 = createProgression();
    p1.activeParty = ['warden'];
    const feK = createFieldsEncounter(p1, generateSteppe(77), 77);
    const kharok = feK.encounter.actors.find((a) => a.monster === 'kharok')!;
    const wardenK = feK.encounter.actors.find((a) => a.id === 'warden')!;
    feK.encounter.actors = [wardenK, kharok];
    feK.encounter.room = { ...feK.encounter.room, walls: [] };
    wardenK.pos = { gx: 20.5, gy: 20.5 };
    kharok.pos = { gx: 22.5, gy: 20.5 };
    kharok.state = 'idle'; kharok.attack = null; kharok.cooldownMs = 0;

    for (let t = 0; t < 2000; t += FIELDS_STEP_MS) stepFieldsEncounter(feK, FIELDS_STEP_MS);
    const kMarks = feK.encounter.events.filter(
      (e): e is Extract<typeof e, { type: 'kharok-rupture-mark' }> => e.type === 'kharok-rupture-mark' && e.source === kharok.id,
    );
    const kErupts = feK.encounter.events.filter((e) => e.type === 'kharok-rupture-erupt' && e.source === kharok.id);
    expect(kMarks).toHaveLength(3);
    expect(kErupts).toHaveLength(3);
    expect(kMarks.map((e) => e.center)).toEqual([
      { gx: 20.5, gy: 20.5 },
      { gx: 17.5, gy: 20.5 },
      { gx: 14.5, gy: 20.5 },
    ]);

    // 2. Mycelion: diagonal domino (+3 gx, +3 gy per stage)
    const p2 = createProgression();
    p2.activeParty = ['warden'];
    const feM = createFieldsEncounter(p2, generateMirewood(55), 55);
    const mycelion = feM.encounter.actors.find((a) => a.monster === 'mycelion')!;
    const wardenM = feM.encounter.actors.find((a) => a.id === 'warden')!;
    feM.encounter.actors = [wardenM, mycelion];
    feM.encounter.room = { ...feM.encounter.room, walls: [] };
    mycelion.pos = { gx: 18.5, gy: 18.5 };
    wardenM.pos = { gx: 20.5, gy: 20.5 };
    mycelion.state = 'idle'; mycelion.attack = null; mycelion.cooldownMs = 0;

    for (let t = 0; t < 2000; t += FIELDS_STEP_MS) stepFieldsEncounter(feM, FIELDS_STEP_MS);
    const mMarks = feM.encounter.events.filter(
      (e): e is Extract<typeof e, { type: 'mycelion-bloom-mark' }> => e.type === 'mycelion-bloom-mark' && e.source === mycelion.id,
    );
    const mErupts = feM.encounter.events.filter((e) => e.type === 'mycelion-bloom-erupt' && e.source === mycelion.id);
    expect(mMarks).toHaveLength(3);
    expect(mErupts).toHaveLength(3);
    expect(mMarks.map((e) => e.center)).toEqual([
      { gx: 20.5, gy: 20.5 },
      { gx: 23.5, gy: 23.5 },
      { gx: 26.5, gy: 26.5 },
    ]);

    // 3. Skarr: vertical domino (+4 gy per stage)
    const p3 = createProgression();
    p3.activeParty = ['warden'];
    const feS = createFieldsEncounter(p3, generateFrostveil(11), 11);
    const skarr = feS.encounter.actors.find((a) => a.monster === 'skarr')!;
    const wardenS = feS.encounter.actors.find((a) => a.id === 'warden')!;
    feS.encounter.actors = [wardenS, skarr];
    feS.encounter.room = { ...feS.encounter.room, walls: [] };
    skarr.pos = { gx: 20, gy: 18 };
    wardenS.pos = { gx: 20, gy: 20 };
    skarr.state = 'idle'; skarr.attack = null; skarr.cooldownMs = 0;

    for (let t = 0; t < 2000; t += FIELDS_STEP_MS) stepFieldsEncounter(feS, FIELDS_STEP_MS);
    const sMarks = feS.encounter.events.filter(
      (e): e is Extract<typeof e, { type: 'skarr-shatter-mark' }> => e.type === 'skarr-shatter-mark' && e.source === skarr.id,
    );
    const sErupts = feS.encounter.events.filter((e) => e.type === 'skarr-shatter-erupt' && e.source === skarr.id);
    expect(sMarks).toHaveLength(3);
    expect(sErupts).toHaveLength(3);
    expect(sMarks.map((e) => e.center)).toEqual([
      { gx: 20, gy: 20 },
      { gx: 20, gy: 24 },
      { gx: 20, gy: 28 },
    ]);
  });

  it('clears the expanded Chapter II forest through Vaelthorn using automatic combat', () => {
    const save = (result: ReturnType<typeof equipItem>): Progression => {
      if (!result.ok) throw new Error(result.reason);
      return result.state;
    };
    const initial = { ...createProgression(), journalChapter: 2, activeParty: ['warden', 'priest'] };
    // Use a trained pair so this test covers progression across seeds without pinning the minimum build.
    let prepared = addPartyCombatXp(initial, initial.activeParty, 2_000_000).state;
    prepared = save(addLootItems(prepared, { 'frostbite-gladius': 1, 'crypt-mail': 1, 'mirebloom-staff-wand': 1 }));
    prepared = save(equipItem(prepared, 'warden', 'weapon', 'frostbite-gladius'));
    prepared = save(equipItem(prepared, 'warden', 'armor', 'crypt-mail'));
    prepared = save(equipItem(prepared, 'priest', 'weapon', 'mirebloom-staff-wand'));
    for (const [hero, stat] of [['warden', 'str'], ['priest', 'int']] as const) {
      let rem = getTroopProgress(prepared, hero).unspentPoints;
      const alloc: Partial<Record<'vit' | 'str' | 'int', number>> = { vit: 0, [stat]: 0 };
      const order = [stat, stat, 'vit'] as const;
      let idx = 0;
      while (rem > 0) {
        const key = order[idx % order.length];
        const cost = attributePointCost(alloc[key] ?? 0);
        if (cost > rem || (alloc[key] ?? 0) >= 99) break;
        alloc[key] = (alloc[key] ?? 0) + 1;
        rem -= cost;
        idx++;
      }
      if ((alloc.vit ?? 0) + (alloc[stat] ?? 0) > 0) {
        prepared = save(spendAttributes(prepared, alloc, hero));
      }
    }

    for (const seed of [42, 209, 413]) {
      let p = prepared;
      const map = generateMap('forest', seed) as FieldsMap;
      const story = map.storyField!;
      for (const stage of FIELD_STAGES) {
        const required = getFieldStageClearKills('forest', stage);
        if (required > 5) {
          const key = fieldStageKey('forest', stage);
          p = { ...p, fieldStageKills: { ...p.fieldStageKills, [key]: required - 5 } };
        }
        for (let attempt = 0; attempt < 8 && (p.fieldStagesCleared.forest ?? 0) < stage; attempt++) {
          const field = createFieldsEncounter(p, map, seed, seed + attempt, stage);
          const { encounter } = field;
          const boss = encounter.actors.find((actor) => actor.monster === 'vaelthorn');
          const remaining = required - (p.fieldStageKills[fieldStageKey('forest', stage)] ?? 0);
          if (stage === 5) {
            expect(cellOf(encounter.actors[0].pos)).toEqual(story.lairTrailhead);
            expect(cellOf(boss!.pos)).toEqual(story.bossSpawn);
          }
          for (let frame = 0; frame < 7200 && !field.defeated; frame++) {
            stepFieldsEncounter(field);
            if (stage === 5 ? field.pendingBossDefeats.length : field.pendingKills >= remaining) break;
          }
          if (stage === 5) {
            const firstBossHit = encounter.events.find((event) => event.type === 'hit'
              && (event.attacker === boss?.id || event.target === boss?.id));
            expect(firstBossHit?.t).toBeLessThan(5_000);
            expect(field.pendingBossDefeats).toContain('Vaelthorn, the Antlered Gloam');
          }
          if (!field.pendingKills && !field.pendingBossDefeats.length) {
            const heroes = encounter.actors.filter((actor) => actor.team === 'hero');
            throw new Error(JSON.stringify({
              seed, stage, attempt, time: encounter.timeMs, defeated: field.defeated,
              heroes: heroes.map(({ id, hp, pos, stats: { damage, magicAttack, range } }) => ({ id, hp, pos, damage, magicAttack, range })),
              firstHits: encounter.events.filter((event) => event.type === 'hit').slice(0, 5),
            }));
          }
          p = save(recordWildFieldCombat(p, 'forest', stage, field.pendingKills,
            field.pendingMonsterKills, field.pendingBossDefeats.length > 0));
        }
        expect(p.fieldStagesCleared.forest, `seed ${seed}, stage ${stage}`).toBe(stage);
        if (stage === 1) expect(p.journalFlags.worldOneBriarClue).toBe(true);
        const reloaded = normalizeProgression(JSON.parse(JSON.stringify(p)));
        expect(reloaded.fieldStagesCleared.forest).toBe(stage);
      }
      expect(p.journalFlags.worldOneBriarClue).toBe(true);
      const replay = createFieldsEncounter(p, map, seed, seed, 5);
      expect(replay.storyLair).toBeUndefined();
      expect(replay.entrance).toEqual(map.entrance);
    }
  }, 30_000);

  it('spawns Gloamroot Forest monsters, fires Lanternshade amber-hex-bolt, and Vaelthorn casts Amber-Pyre Rupture', () => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard'];
    const map = generateMap('forest', 42) as FieldsMap;
    expect(map.spawnCells.length).toBeGreaterThan(10);
    const fe = createFieldsEncounter(p, map, 42, 42, 5);
    fe.encounter.skillMode = 'manual';

    const vaelthorn = fe.encounter.actors.find((a) => a.monster === 'vaelthorn');
    expect(vaelthorn).toBeDefined();
    expect(vaelthorn!.boss).toBe('field');
    expect(fe.encounter.actors.some((a) => a.monster === 'briarstalker')).toBe(true);
    expect(fe.encounter.actors.some((a) => a.monster === 'gnarlroot-sentinel')).toBe(true);
    const lanternshade = fe.encounter.actors.find((a) => a.monster === 'lanternshade');
    expect(lanternshade).toBeDefined();

    const warden = fe.encounter.actors.find((a) => a.id === 'warden')!;
    vaelthorn!.pos = { gx: warden.pos.gx + 2, gy: warden.pos.gy };
    vaelthorn!.state = 'idle';
    vaelthorn!.attack = null;
    vaelthorn!.cooldownMs = 0;

    lanternshade!.pos = { gx: warden.pos.gx, gy: warden.pos.gy + 2.5 };
    lanternshade!.state = 'idle';
    lanternshade!.attack = null;
    lanternshade!.cooldownMs = 0;
    lanternshade!.awaitingProvocation = false;

    for (let t = 0; t < 1800; t += FIELDS_STEP_MS) {
      stepFieldsEncounter(fe, FIELDS_STEP_MS);
    }

    expect(fe.encounter.events.some((e) => e.type === 'vaelthorn-pyre-mark' && e.source === vaelthorn!.id)).toBe(true);
    expect(fe.encounter.events.some((e) => e.type === 'vaelthorn-pyre-erupt' && e.source === vaelthorn!.id)).toBe(true);
    expect(fe.encounter.events.some((e) => e.type === 'hit' && e.attacker === vaelthorn!.id && e.skillId === 'amber-pyre-rupture')).toBe(true);
    expect(fe.encounter.events.some((e) => e.type === 'cast-release' && e.caster === lanternshade!.id)).toBe(true);
  });

  it('does not award wild kill XP to dead heroes and does not redistribute their share', () => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard', 'priest'];
    const fe = createFieldsEncounter(p, generateFields(42), 42, 42, 1);
    const enc = fe.encounter;
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    const wizard = enc.actors.find((a) => a.id === 'wizard')!;
    const priest = enc.actors.find((a) => a.id === 'priest')!;
    const monster = enc.actors.find((a) => a.team === 'crypt' && a.monster)!;
    const expectedXp = MONSTERS[monster.monster!].exp;

    // Wizard is dead when the monster falls; warden and priest are alive.
    wizard.hp = 0;
    wizard.state = 'dead';
    monster.hp = 0;
    monster.state = 'dead';

    stepFieldsEncounter(fe, FIELDS_STEP_MS);

    expect(fe.pendingXp).toBe(expectedXp);
    expect(fe.pendingXpByTroop).toEqual({
      [warden.id]: expectedXp,
      [priest.id]: expectedXp,
    });
    expect(fe.pendingXpByTroop[wizard.id]).toBeUndefined();

    // Even if wizard respawns before the UI drains pendingXpByTroop, wizard still gets no XP for the earlier kill.
    fe.heroRespawns[wizard.id] = FIELDS_STEP_MS;
    stepFieldsEncounter(fe, FIELDS_STEP_MS);
    expect(wizard.state).not.toBe('dead');
    expect(fe.pendingXpByTroop[wizard.id]).toBeUndefined();

    const next = addTroopXpMap(p, fe.pendingXpByTroop).state;
    expect(getTroopProgress(next, 'warden').xp).toBe(expectedXp);
    expect(getTroopProgress(next, 'priest').xp).toBe(expectedXp);
    expect(getTroopProgress(next, 'wizard').xp).toBe(0);
  });

  it('awards 0 wild kill XP when all heroes are dead on a mutual kill', () => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard'];
    const fe = createFieldsEncounter(p, generateFields(42), 42, 42, 1);
    const enc = fe.encounter;
    for (const a of enc.actors) {
      if (a.team === 'hero') {
        a.hp = 0;
        a.state = 'dead';
      }
    }
    const monster = enc.actors.find((a) => a.team === 'crypt' && a.monster)!;
    monster.hp = 0;
    monster.state = 'dead';

    stepFieldsEncounter(fe, FIELDS_STEP_MS);

    expect(fe.defeated).toBe(true);
    expect(fe.pendingXp).toBe(0);
    expect(fe.pendingXpByTroop).toEqual({});
  });

  it('marches in formation toward the nearest living monster anywhere on the map and breaks into combat within aggro range', () => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard'];
    const map = generateFields(42);
    map.grid.walls = [];
    map.props = new Set();
    const fe = createFieldsEncounter(p, map, 42);
    const enc = fe.encounter;
    const heroes = enc.actors.filter((a) => a.team === 'hero');
    const [nearMob, farMob] = enc.actors.filter((a) => a.team === 'crypt' && !fe.bossConfigs.has(a.id));
    enc.actors = [...heroes, nearMob, farMob];
    enc.room = { ...enc.room, walls: [] };

    const [warden, wizard] = heroes;
    warden.pos = cellCenter(10, 10);
    wizard.pos = cellCenter(9, 10);
    // Place nearMob 18 tiles east (well beyond 6-tile combat aggro) and farMob 40 tiles south.
    nearMob.pos = cellCenter(28, 10);
    farMob.pos = cellCenter(10, 50);
    for (const m of [nearMob, farMob]) {
      m.stats.moveSpeed = 0;
      m.stats.aggroRange = 0;
      m.cooldownMs = 60_000;
      m.hp = 500;
    }

    // Step past the initial 400ms pause so the march route is planned toward nearMob.
    for (let t = 0; t < 1500; t += FIELDS_STEP_MS) stepFieldsEncounter(fe, FIELDS_STEP_MS);
    expect(fe.march).not.toBeNull();
    expect(fe.roamPauseMs).toBe(0);
    expect(warden.pos.gx).toBeGreaterThan(11);
    expect(Math.abs(warden.pos.gy - 10.5)).toBeLessThan(1.5);
    // Still marching in formation outside 6-tile aggro range.
    expect(enc.fieldTargets?.get(warden)).toBeUndefined();

    // Continue marching until they reach aggro range and damage nearMob, not farMob.
    for (let t = 0; t < 12_000 && nearMob.hp === 500; t += FIELDS_STEP_MS) {
      stepFieldsEncounter(fe, FIELDS_STEP_MS);
    }
    expect(nearMob.hp).toBeLessThan(500);
    expect(farMob.hp).toBe(500);
  });

  it('treats field bosses and regular monsters with equal priority based on distance', () => {
    const p = createProgression();
    p.activeParty = ['warden'];
    const map = generateFields(42);
    map.grid.walls = [];
    map.props = new Set();
    const fe = createFieldsEncounter(p, map, 42);
    const enc = fe.encounter;
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    const regular = enc.actors.find((a) => a.team === 'crypt' && !fe.bossConfigs.has(a.id))!;
    const boss = enc.actors.find((a) => fe.bossConfigs.has(a.id))!;
    enc.actors = [warden, regular, boss];
    enc.room = { ...enc.room, walls: [] };

    warden.pos = cellCenter(30, 30);
    // Boss is closer (12 tiles west) than regular monster (20 tiles east).
    boss.pos = cellCenter(18, 30);
    regular.pos = cellCenter(50, 30);
    for (const m of [regular, boss]) {
      m.stats.moveSpeed = 0;
      m.stats.aggroRange = 0;
      m.cooldownMs = 60_000;
    }

    for (let t = 0; t < 1500; t += FIELDS_STEP_MS) stepFieldsEncounter(fe, FIELDS_STEP_MS);
    expect(warden.pos.gx).toBeLessThan(29);
  });

  it('keeps the 400ms post-combat breather and retargets immediately if a marched target drifts away', () => {
    const p = createProgression();
    p.activeParty = ['warden'];
    const map = generateFields(42);
    map.grid.walls = [];
    map.props = new Set();
    const fe = createFieldsEncounter(p, map, 42);
    const enc = fe.encounter;
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    const mob = enc.actors.find((a) => a.team === 'crypt' && !fe.bossConfigs.has(a.id))!;
    enc.actors = [warden, mob];
    enc.room = { ...enc.room, walls: [] };

    warden.pos = cellCenter(10, 10);
    mob.pos = cellCenter(18, 10);
    mob.stats.moveSpeed = 0;
    mob.stats.aggroRange = 0;
    mob.cooldownMs = 60_000;

    // Plan the initial seek route to (18, 10).
    for (let t = 0; t < 600; t += FIELDS_STEP_MS) stepFieldsEncounter(fe, FIELDS_STEP_MS);
    expect(fe.march?.walker.route.length).toBeGreaterThan(0);
    expect(fe.roamPauseMs).toBe(0);

    // Move the monster far south before the warden arrives at (18, 10).
    mob.pos = cellCenter(18, 30);
    for (let t = 0; t < 6000; t += FIELDS_STEP_MS) stepFieldsEncounter(fe, FIELDS_STEP_MS);
    // Warden should have reached (18, 10) and immediately turned south toward (18, 30) with no 1-2.4s stall.
    expect(warden.pos.gy).toBeGreaterThan(12);
  });

  it('marches diagonally across open ground toward a distant monster instead of stair-stepping', () => {
    const p = createProgression();
    p.activeParty = ['warden', 'priest'];
    const map = generateFields(42);
    map.grid.walls = [];
    map.props = new Set();
    const fe = createFieldsEncounter(p, map, 42);
    const enc = fe.encounter;
    const heroes = enc.actors.filter((a) => a.team === 'hero');
    const mob = enc.actors.find((a) => a.team === 'crypt' && !fe.bossConfigs.has(a.id))!;
    enc.actors = [...heroes, mob];
    enc.room = { ...enc.room, walls: [] };

    const [warden, priest] = heroes;
    warden.pos = cellCenter(10, 10);
    priest.pos = cellCenter(9, 10);
    mob.pos = cellCenter(26, 22);
    mob.stats.moveSpeed = 0;
    mob.stats.aggroRange = 0;
    mob.cooldownMs = 60_000;

    let diagonalSteps = 0;
    let prev = { ...warden.pos };
    for (let t = 0; t < 2500; t += FIELDS_STEP_MS) {
      stepFieldsEncounter(fe, FIELDS_STEP_MS);
      const dx = Math.abs(warden.pos.gx - prev.gx);
      const dy = Math.abs(warden.pos.gy - prev.gy);
      if (dx > 1e-4 && dy > 1e-4) diagonalSteps++;
      prev = { ...warden.pos };
    }
    expect(diagonalSteps).toBeGreaterThan(20);
    expect(warden.pos.gx).toBeGreaterThan(11);
    expect(warden.pos.gy).toBeGreaterThan(11);
  });
});
