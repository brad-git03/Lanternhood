import { describe, expect, it } from 'vitest';
import wardenGrips from '../../assets/characters/lantern-warden/modular/weapon-grips.json';
import { resolveGrip, resolvePose, type GripTable } from './animation';
import { ACTIONS, clipLengthMs, DIRECTIONS, frameAt, impactTimeMs, SKELETON_ANIM } from './clips';
import { WARDEN_ANIM } from './class';
import { attackCycleMs, attackTimeScale, createEncounter, runToCompletion, SETUPS, STEP_MS, stepEncounter, type Encounter } from './encounter';
import { REGEN_INTERVAL_MS } from './characters';
import { facingFromGridDelta, facingFromScreenDelta, project } from './iso';
import { CRYPT_ROOM } from './room';

const setup = (id: string) => SETUPS.find((s) => s.id === id)!;

function hitsPerAttack(enc: Encounter): Map<number, number> {
  const m = new Map<number, number>();
  for (const e of enc.events) if (e.type === 'hit') m.set(e.attackId, (m.get(e.attackId) ?? 0) + 1);
  return m;
}

describe('passive combat regen', () => {
  const lobby = { ...setup('vein-guard'), waves: [] };

  it('restores HP and mana once per 10-second tick and caps them at their maxima', () => {
    const enc = createEncounter(lobby);
    const [warden] = enc.actors;
    warden.hp = 37;
    warden.mp = 0;

    const stepsPerTick = Math.round(REGEN_INTERVAL_MS / STEP_MS);
    for (let i = 1; i < stepsPerTick; i++) stepEncounter(enc);
    expect(warden).toMatchObject({ hp: 37, mp: 0 });

    stepEncounter(enc);
    expect(warden).toMatchObject({ hp: 39, mp: 25 });
    stepEncounter(enc);
    expect(warden).toMatchObject({ hp: 39, mp: 25 });

    for (let i = 1; i < stepsPerTick; i++) stepEncounter(enc);
    expect(warden).toMatchObject({ hp: 40, mp: 35 });

    const fresh = createEncounter(lobby);
    fresh.actors[0].mp = 0;
    stepEncounter(fresh);
    expect(fresh.actors[0].mp).toBe(0);
  });

  it('skips fallen and withdrawn troops and stops after the encounter ends', () => {
    const enc = createEncounter(lobby, { activeParty: ['warden', 'wizard', 'priest'] });
    const [warden, wizard, priest] = enc.actors;
    Object.assign(warden, { state: 'dead', hp: 0, mp: 0 });
    Object.assign(wizard, { state: 'gone', hp: 10, mp: 0 });
    Object.assign(priest, { state: 'leaving', hp: 10, mp: 0 });

    stepEncounter(enc, REGEN_INTERVAL_MS);
    expect(enc.actors.map(({ hp, mp }) => [hp, mp])).toEqual([[0, 0], [10, 0], [10, 0]]);

    priest.state = 'idle';
    enc.winner = 'hero';
    stepEncounter(enc, REGEN_INTERVAL_MS);
    expect(priest).toMatchObject({ hp: 10, mp: 0 });
  });

  it('carries the regen schedule through a wave transition', () => {
    const base = setup('vein-guard');
    const enemySpawn = { ...base.skeleton!, kind: 'skeleton' as const, stats: { aggroRange: 0 } };
    const enc = createEncounter({ ...base, waves: [[{ ...enemySpawn, id: 'first' }], [{ ...enemySpawn, id: 'second' }]] });
    const [warden, enemy] = enc.actors;
    warden.stats.aggroRange = 0;
    warden.hp = 30;
    warden.mp = 0;
    stepEncounter(enc, 8000);
    enemy.hp = 0;
    enemy.state = 'dead';
    stepEncounter(enc, 1000);
    expect(enc.waveIndex).toBe(1);
    expect(warden).toMatchObject({ hp: 30, mp: 0 });
    const nextEnemy = enc.actors.find(actor => actor.id === 'second')!;
    nextEnemy.hp = 10;

    stepEncounter(enc, 1000);
    expect(warden).toMatchObject({ hp: 32, mp: 25 });
    expect(nextEnemy.hp).toBe(10);
  });
});

describe('clips', () => {
  it('reads skeleton timing from the sheet metadata', () => {
    expect(impactTimeMs(SKELETON_ANIM.clips.attack)).toBe(250);
    expect(clipLengthMs(SKELETON_ANIM.clips.attack)).toBe(550);
    expect(impactTimeMs(WARDEN_ANIM.clips.attack)).toBe(200);
  });
  it('holds the final death frame', () => {
    expect(frameAt(SKELETON_ANIM.clips.death, 10_000)).toBe(4);
    expect(frameAt(WARDEN_ANIM.clips.death, 10_000)).toBe(4);
  });
  it('loops walk', () => {
    expect(frameAt(WARDEN_ANIM.clips.walk, clipLengthMs(WARDEN_ANIM.clips.walk))).toBe(0);
    expect(frameAt(SKELETON_ANIM.clips.walk, 170)).toBe(2);
  });
});

describe('facing', () => {
  const p = CRYPT_ROOM.projection;
  it('maps screen quadrants to diagonals', () => {
    expect(facingFromScreenDelta(p, 10, 5, 'nw')).toBe('se');
    expect(facingFromScreenDelta(p, -10, 5, 'nw')).toBe('sw');
    expect(facingFromScreenDelta(p, -10, -5, 'se')).toBe('nw');
    expect(facingFromScreenDelta(p, 10, -5, 'se')).toBe('ne');
  });
  it('keeps previous facing for zero vectors and ties', () => {
    expect(facingFromGridDelta(0, 0, 'ne')).toBe('ne');
    expect(facingFromGridDelta(1, 1, 'sw')).toBe('sw');
    expect(facingFromGridDelta(1, 1, 'nw')).toBe('se');
  });
});

describe('encounter', () => {
  it('Warden wins the vein guard fight and every attack hits at most once', () => {
    const enc = runToCompletion(createEncounter(setup('vein-guard'), { skillMode: 'manual' }));
    expect(enc.winner).toBe('hero');
    const [warden, skeleton] = enc.actors;
    expect(skeleton.state).toBe('dead');
    expect(skeleton.hp).toBe(0);
    expect(warden.hp).toBeGreaterThan(0);
    for (const n of hitsPerAttack(enc).values()) expect(n).toBe(1);
    const hits = enc.events.filter((e) => e.type === 'hit' && e.attacker === 'warden');
    expect(hits).toHaveLength(Math.ceil(skeleton.stats.maxHp / warden.stats.damage));
    // Skeleton holds final death frame.
    expect(resolvePose(skeleton)).toMatchObject({ action: 'death', index: 4 });
  });

  it('the empowered guard defeats the Warden', () => {
    const enc = runToCompletion(createEncounter(setup('vein-guard-defeat')));
    expect(enc.winner).toBe('crypt');
    expect(enc.actors[0].state).toBe('dead');
    expect(resolvePose(enc.actors[0])).toMatchObject({ action: 'death', index: 4 });
    for (const n of hitsPerAttack(enc).values()) expect(n).toBe(1);
  });

  it('applies the hit on the impact frame', () => {
    const enc = createEncounter(setup('vein-guard'), { skillMode: 'manual' });
    while (!enc.events.some((e) => e.type === 'hit')) stepEncounter(enc);
    const hit = enc.events.find((e) => e.type === 'hit')!;
    const start = enc.events.find((e) => e.type === 'attack-start' && e.attackId === hit.attackId)!;
    const attacker = enc.actors.find((a) => a.id === hit.attacker)!;
    const delay = hit.t - start.t;
    expect(delay).toBeGreaterThanOrEqual(impactTimeMs(attacker.anim.clips.attack));
    expect(delay).toBeLessThan(impactTimeMs(attacker.anim.clips.attack) + 20);
  });

  it('combatants face their targets when attacking', () => {
    const enc = runToCompletion(createEncounter(setup('vein-guard'), { skillMode: 'manual' }));
    const starts = enc.events.filter((e) => e.type === 'attack-start');
    expect(starts.length).toBeGreaterThan(0);
    const w = starts.find((e) => e.type === 'attack-start' && e.attacker === 'warden');
    const s = starts.find((e) => e.type === 'attack-start' && e.attacker === 'skeleton');
    // Opposite facings.
    const opp = { se: 'nw', sw: 'ne', nw: 'se', ne: 'sw' } as const;
    if (w?.type === 'attack-start' && s?.type === 'attack-start') expect(opp[w.facing]).toBe(s.facing);
  });

  it.each(['se', 'sw', 'nw', 'ne'] as const)('direction check %s: Warden walks and attacks facing it', (dir) => {
    const opp = { se: 'nw', sw: 'ne', nw: 'se', ne: 'sw' } as const;
    const enc = createEncounter(setup(`approach-${dir}`));
    const walkFacings = new Set<string>();
    const wardenStarted = () => enc.events.some((e) => e.type === 'attack-start' && e.attacker === 'warden');
    while (!wardenStarted()) {
      stepEncounter(enc);
      if (enc.actors[0].state === 'walk') walkFacings.add(enc.actors[0].facing);
    }
    expect([...walkFacings]).toEqual([dir]);
    const w = enc.events.find((e) => e.type === 'attack-start' && e.attacker === 'warden');
    const s = enc.events.find((e) => e.type === 'attack-start' && e.attacker === 'skeleton');
    expect(w).toMatchObject({ facing: dir });
    expect(s).toMatchObject({ facing: opp[dir] });
  });

  it('replay produces an identical fresh fight', () => {
    const a = runToCompletion(createEncounter(setup('vein-guard'), { skillMode: 'manual' }));
    const b = createEncounter(setup('vein-guard'), { skillMode: 'manual' });
    expect(b.actors.map((x) => x.hp)).toEqual(b.actors.map((x) => x.stats.maxHp));
    runToCompletion(b);
    expect(b.events).toEqual(a.events);
  });

  it('first Warden hit takes the skeleton from 21 to 14 and the third kills it', () => {
    const enc = runToCompletion(createEncounter(setup('vein-guard'), { skillMode: 'manual' }));
    const hits = enc.events.filter((e) => e.type === 'hit' && e.attacker === 'warden');
    expect(hits.map((e) => e.type === 'hit' && [e.hpLost, e.hpAfter])).toEqual([[7, 14], [7, 7], [7, 0]]);
    expect(enc.actors[1].state).toBe('dead');
  });

  it('reports actual HP lost when a hit overkills', () => {
    const base = setup('vein-guard');
    const enc = runToCompletion(createEncounter({ ...base, skeleton: { ...base.skeleton!, stats: { ...base.skeleton!.stats, maxHp: 18 } } }, { skillMode: 'manual' }));
    const last = enc.events.filter((e) => e.type === 'hit' && e.attacker === 'warden').at(-1)!;
    expect(last).toMatchObject({ damage: 7, hpLost: 4, hpAfter: 0 });
  });

  it('reports the attack cycle from clip plus recovery', () => {
    const enc = createEncounter(setup('vein-guard'), { skillMode: 'manual' });
    expect(attackCycleMs(enc.actors[0])).toBeCloseTo(1250 / attackTimeScale(enc.actors[0].stats));
    expect(attackCycleMs(enc.actors[1])).toBe(1200);
  });

  it('death cancels a pending hit', () => {
    const enc = createEncounter(setup('vein-guard'), { skillMode: 'manual' });
    runToCompletion(enc);
    const deathT = enc.events.find((e) => e.type === 'death')!.t;
    expect(enc.events.filter((e) => e.type === 'hit' && e.t > deathT)).toHaveLength(0);
  });
});

describe('assets metadata', () => {
  it('plays the Warden idle with a new sword grip on each pose and returns to guard', () => {
    const actor = createEncounter(setup('vein-guard'), { skillMode: 'manual' }).actors.find((a) => a.team === 'hero')!;
    const idle = WARDEN_ANIM.clips.idle;
    const grips = wardenGrips.frames as GripTable;
    for (const [row, direction] of DIRECTIONS.entries()) {
      actor.facing = direction;
      actor.state = 'idle';
      actor.stateMs = 0;
      const weaponAngles: number[] = [];
      for (const [index, duration] of idle.durationMs.entries()) {
        const frame = resolvePose(actor);
        expect(frame).toMatchObject({ action: 'idle', frame: row * idle.framesPerDirection + index });
        weaponAngles.push(resolveGrip(grips, frame).angleDegrees);
        actor.stateMs += duration;
      }
      expect(new Set(weaponAngles).size).toBeGreaterThan(1);
      expect(resolvePose(actor).frame).toBe(row * idle.framesPerDirection);
    }
  });
  it('has a grip for every Warden frame', () => {
    const grips = wardenGrips.frames as GripTable;
    for (const dir of DIRECTIONS) for (const action of ACTIONS) {
      expect(grips[dir][action]).toHaveLength(WARDEN_ANIM.clips[action].framesPerDirection);
      for (let i = 0; i < WARDEN_ANIM.clips[action].framesPerDirection; i++) {
        const g = resolveGrip(grips, { action, direction: dir, index: i, frame: 0 });
        expect(g.x).toBeGreaterThanOrEqual(0);
        expect(g.x).toBeLessThan(48);
      }
    }
  });
  it('projects grid origin onto calibrated floor point', () => {
    expect(project(CRYPT_ROOM.projection, { gx: 0, gy: 0 })).toEqual({ x: 461.5, y: 219 });
  });
});

describe('troops withdraw after a gameplay victory', () => {
  const walls = new Set(CRYPT_ROOM.walls.map((c) => `${c.gx},${c.gy}`));
  const blocked = new Set([...CRYPT_ROOM.mining.blocked, ...CRYPT_ROOM.mining.startNodes.map((n) => n.cell)]
    .map((c) => `${c.gx},${c.gy}`));

  it('the Warden walks to the entrance on the floor, leaves through the doorway and is gone', () => {
    const enc = createEncounter(setup('vein-guard'), { withdrawOnVictory: true });
    const cells = new Set<string>();
    let sawLeaving = false;
    while (enc.actors[0].state !== 'gone' && enc.timeMs < 60_000) {
      stepEncounter(enc);
      const w = enc.actors[0];
      if (w.state === 'leaving') {
        sawLeaving = true;
        cells.add(`${Math.floor(w.pos.gx)},${Math.floor(w.pos.gy)}`);
        expect(resolvePose(w).action).toBe('walk');
      }
    }
    expect(enc.winner).toBe('hero');
    expect(sawLeaving).toBe(true);
    expect(enc.actors[0].state).toBe('gone');
    expect(enc.actors[0].pos).toEqual(CRYPT_ROOM.mining.doorway);
    const { entrance } = CRYPT_ROOM.mining;
    expect(cells.has(`${entrance.gx},${entrance.gy}`)).toBe(true);
    for (const c of cells) {
      expect(walls.has(c)).toBe(false);
      expect(blocked.has(c)).toBe(false);
    }
    expect(enc.events.filter((e) => e.type === 'left-room')).toHaveLength(1);
    // The skeleton's corpse stays, holding its final pose.
    expect(resolvePose(enc.actors[1])).toMatchObject({ action: 'death', index: 4 });
  });

  it('starts on the victory step, so the exit is identical across runs', () => {
    const run = () => {
      const enc = createEncounter(setup('vein-guard'), { withdrawOnVictory: true });
      while (enc.actors[0].state !== 'gone' && enc.timeMs < 60_000) stepEncounter(enc);
      return enc.events;
    };
    expect(run()).toEqual(run());
  });

  it('QA fights and defeats do not withdraw anyone', () => {
    const qa = runToCompletion(createEncounter(setup('vein-guard'), { skillMode: 'manual' }));
    for (let i = 0; i < 600; i++) stepEncounter(qa);
    expect(qa.actors[0].state).not.toBe('gone');
    const lost = runToCompletion(createEncounter(setup('vein-guard-defeat'), { withdrawOnVictory: true }));
    expect(lost.actors.every((a) => a.state !== 'leaving' && a.state !== 'gone')).toBe(true);
  });
});

describe('global troop health', () => {
  it('sums deployed hero troops and drops troops that left the room', async () => {
    const { troopHealth } = await import('./encounter');
    const enc = createEncounter(setup('vein-guard'), { withdrawOnVictory: true });
    expect(troopHealth(enc)).toEqual({ hp: 40, maxHp: 40, deployed: 1 });
    while (!enc.winner) stepEncounter(enc);
    const w = enc.actors[0];
    expect(troopHealth(enc)).toEqual({ hp: w.hp, maxHp: 40, deployed: 1 });
    while (enc.actors[0].state !== 'gone' && enc.timeMs < 60_000) stepEncounter(enc);
    expect(troopHealth(enc)).toEqual({ hp: 0, maxHp: 0, deployed: 0 });
  });

  it('routes combatants around room walls instead of walking through obstacles', async () => {
    const { cellKey, cellOf, isFloor } = await import('./room');
    const enc = createEncounter(setup('vein-guard'), { skillMode: 'manual' });
    // Place a 3-tile vertical wall between Warden (-2, 0) and Skeleton (1, 0) at gx = 0, gy = -1..1
    const wallCells = [{ gx: 0, gy: -1 }, { gx: 0, gy: 0 }, { gx: 0, gy: 1 }];
    enc.room = { ...enc.room, walls: [...enc.room.walls, ...wallCells] };
    const wallKeys = new Set(wallCells.map(cellKey));
    for (let i = 0; i < 1200 && !enc.winner; i++) {
      stepEncounter(enc);
      for (const a of enc.actors) {
        if (a.state === 'dead' || a.state === 'gone') continue;
        const c = cellOf(a.pos);
        expect(wallKeys.has(cellKey(c))).toBe(false);
        expect(isFloor(enc.room, c)).toBe(true);
      }
    }
    expect(enc.winner).toBe('hero');
  });
});
