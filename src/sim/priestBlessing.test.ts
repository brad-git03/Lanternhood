import { expect, it } from 'vitest';
import { createProgression, normalizeProgression, upgradeSkill } from './progression';
import { BLESSING_ID, LEGACY_RADIANT_BOLT, blessingAtRank } from './priestBlessing';
import { createEncounter, resolveEnemyAreaHit, stepEncounter } from './encounter';
import { cellCenter, CRYPT_ROOM } from './room';

it('uses the approved stat progression and clamps its final rank', () => {
  expect([1, 2, 3, 4, 5, 9].map((rank) => blessingAtRank(rank))).toEqual([
    { damagePct: 8, movePct: 10 },
    { damagePct: 10, movePct: 12 },
    { damagePct: 12, movePct: 14 },
    { damagePct: 14, movePct: 16 },
    { damagePct: 16, movePct: 18 },
    { damagePct: 16, movePct: 18 },
  ]);
});

it('raises physical damage and movement while active, then restores normal movement', () => {
  const room = { ...CRYPT_ROOM, walls: [] };
  const make = () => createEncounter({
    id: 'blessing-check', label: 'Blessing check', warden: { pos: cellCenter(0, 0), facing: 'se' },
    waves: [[{ id: 'foe', kind: 'skeleton', pos: cellCenter(3, 0), facing: 'nw',
      stats: { maxHp: 1000, moveSpeed: 0, mdef: 0, def: 0, element: 'neutral' } }]],
  }, { room, activeParty: ['warden'], skillMode: 'manual' });
  const baseline = make();
  const buffed = make();
  const [hero, foe] = buffed.actors;
  hero.blessing = { ...blessingAtRank(5), untilMs: 15_000, source: 'priest' };
  stepEncounter(baseline);
  stepEncounter(buffed);
  expect(hero.pos.gx - .5).toBeCloseTo((baseline.actors[0].pos.gx - .5) * 1.18);
  resolveEnemyAreaHit(buffed, hero, foe, 'raid-slam', 100, 100);
  resolveEnemyAreaHit(buffed, hero, foe, 'absolute-zero', 101, 100);
  const hits = buffed.events.filter((event) => event.type === 'hit').filter((event) => event.attackId >= 100);
  expect(hits.map((event) => event.hpLost)).toEqual([116, 100]);
  buffed.timeMs = 15_000;
  stepEncounter(buffed);
  expect(hero.blessing).toBeUndefined();
});

it('migrates equipped Radiant Bolt once, refunds paid ranks over five and enforces the cap', () => {
  const oldSave = createProgression();
  oldSave.skillLevels = { [LEGACY_RADIANT_BOLT]: 8 };
  const priest = oldSave.troopProgress.priest;
  priest.activeSkillSlots = [null, LEGACY_RADIANT_BOLT, null];
  const migrated = normalizeProgression(oldSave);
  expect(migrated.skillLevels).toEqual({ [BLESSING_ID]: 5 });
  expect(migrated.troopProgress.priest.activeSkillSlots).toEqual([null, BLESSING_ID, null]);
  expect(migrated.troopProgress.priest.unspentSkillPoints).toBe(priest.unspentSkillPoints + 3);
  expect(normalizeProgression(migrated).troopProgress.priest.unspentSkillPoints)
    .toBe(migrated.troopProgress.priest.unspentSkillPoints);
  expect(upgradeSkill(migrated, BLESSING_ID)).toMatchObject({ ok: false, reason: 'max-level' });
});
