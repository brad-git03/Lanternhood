import { describe, expect, it } from 'vitest';
import { ARCHER_ANIM, ARCHER_PROJECTILE, ARCHER_QUICKSTEP_MS, archerShotSockets } from './class/archer';
import { resolvePose } from './animation';
import { impactTimeMs, type Direction } from './clips';
import { createEncounter, createSkillDemo, stepEncounter, STEP_MS } from './encounter';
import { createProgression } from './progression';
import { CRYPT_ROOM } from './room';
import { buyShopTroop, ownedTroopCounts } from './shop';

const room = { ...CRYPT_ROOM, walls: [] };

describe('live Archer', () => {
  it('recruits a deployable Archer for 50 Grave Marks', () => {
    const purchase = buyShopTroop({ ...createProgression(), marks: 50, activeParty: ['warden'] }, 'archer');
    expect(purchase.ok).toBe(true);
    if (!purchase.ok) return;
    expect(purchase.state.marks).toBe(0);
    expect(ownedTroopCounts(purchase.state).archer).toBe(1);
    const enc = createEncounter({
      id: 'archer-recruit', label: '', warden: { pos: { gx: 0, gy: 0 }, facing: 'se' },
    }, { activeParty: purchase.state.activeParty, room });
    expect(enc.actors.find((actor) => actor.id === 'archer')?.anim).toBe(ARCHER_ANIM);
  });

  it.each([
    ['se', 1, 0, 1, 1],
    ['sw', 0, 1, -1, 1],
    ['nw', -1, 0, -1, -1],
    ['ne', 0, -1, 1, -1],
  ] as const)('releases once along the bow axis in %s and slows on contact', (direction, gx, gy, sx, sy) => {
    const { encounter, play } = createSkillDemo('archer', 'archer-predators-tether', room);
    const [archer, target] = encounter.actors;
    archer.pos = { gx: 0, gy: 0 };
    target.pos = { gx: 3 * gx, gy: 3 * gy };
    play();
    const releaseTime = impactTimeMs(ARCHER_ANIM.clips.attack);
    for (let elapsed = 0; elapsed + STEP_MS < releaseTime; elapsed += STEP_MS) stepEncounter(encounter);
    expect(encounter.projectiles).toHaveLength(0);
    for (let i = 0; i < 45; i++) stepEncounter(encounter);
    const releases = encounter.events.flatMap((e) => e.type === 'cast-release' && e.archerShot ? [e.archerShot] : []);
    expect(releases).toHaveLength(1);
    expect(releases[0].facing).toBe(direction satisfies Direction);
    const { angle } = archerShotSockets(releases[0], room.projection, 2);
    expect(Math.sign(Math.cos(angle))).toBe(sx);
    expect(Math.sign(Math.sin(angle))).toBe(sy);
    const { nock, drawTip } = ARCHER_PROJECTILE.sockets[direction];
    expect(angle).toBeCloseTo(Math.atan2(drawTip.y - nock.y, drawTip.x - nock.x));
    expect(encounter.events.filter((e) => e.type === 'archer-pinned')).toHaveLength(1);
    expect(encounter.events.filter((e) => e.type === 'hit' && e.attacker === 'archer')).toHaveLength(1);
  });

  it('pierces two aligned targets once each with one arrow', () => {
    const { encounter, play } = createSkillDemo('archer', 'archer-horizon-piercer', room);
    play();
    for (let i = 0; i < 85; i++) stepEncounter(encounter);
    const hits = encounter.events.flatMap((e) => e.type === 'hit' && e.attacker === 'archer' ? [e] : []);
    expect(hits.map((e) => e.target)).toEqual(['skeleton', 'skeleton-2']);
    expect(new Set(hits.map((e) => e.projectileId)).size).toBe(1);
  });

  it('keeps the bow facing the enemy while Quickstep backs through the walk poses', () => {
    const { encounter, play } = createSkillDemo('archer', 'archer-quickstep', room);
    const [archer] = encounter.actors;
    const origin = { ...archer.pos };
    play();
    expect(archer.pos).toEqual(origin);
    for (let i = 0; i < 10; i++) stepEncounter(encounter);
    const pose = resolvePose(archer);
    expect(pose.action).toBe('walk');
    expect(pose.direction).toBe('se');
    expect(archer.pos.gx).toBeLessThan(origin.gx);
    for (let elapsed = 0; elapsed <= ARCHER_QUICKSTEP_MS; elapsed += STEP_MS) stepEncounter(encounter);
    expect(archer.pos.gx).toBeCloseTo(origin.gx - 1.75);
    expect(archer.archerRetreat).toBeUndefined();
  });
});
