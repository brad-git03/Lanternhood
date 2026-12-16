import { describe, expect, it } from 'vitest';
import { createSkillDemo, queueManualSkill, stepEncounter } from './encounter';
import { CRYPT_ROOM } from './room';
import { SWORD_SLASH, SWORD_SLASH_COMBAT } from './swordSlash';

const room = { ...CRYPT_ROOM, walls: [] };

function prepare() {
  const { encounter, play } = createSkillDemo('warden', SWORD_SLASH, room);
  const [warden, primary, secondary] = encounter.actors;
  warden.stats.hit = 1000;
  warden.stats.weaponElement = 'fire';
  warden.stats.damage = 100;
  warden.stats.moveSpeed = 0;
  for (const enemy of [primary, secondary]) {
    enemy.stats.moveSpeed = 0;
    enemy.stats.def = 0;
    enemy.stats.element = 'neutral';
  }
  return { encounter, play, warden, primary, secondary };
}

describe('Sword Slash', () => {
  it('can be activated manually without a target for five seconds', () => {
    const { encounter, warden } = prepare();
    encounter.actors = [warden];
    warden.cooldownMs = 0;
    expect(queueManualSkill(encounter, warden.id, SWORD_SLASH)).toBe(true);
    for (let i = 0; i < 42; i++) stepEncounter(encounter);
    const cast = encounter.events.find((event) => event.type === 'skill-cast' && event.skillId === SWORD_SLASH);
    expect(cast).toMatchObject({ actor: warden.id, target: warden.id });
    expect(warden.swordSlashUntilMs! - (warden.lastAttackActivationMs ?? -1)).toBeCloseTo(5000);
  });

  it('preserves the primary element, hits only the forward secondary, and expires', () => {
    const { encounter, play, warden, primary, secondary } = prepare();
    const offLine = { ...secondary, id: 'off-line', pos: { gx: secondary.pos.gx, gy: .6 } };
    const pastReach = { ...secondary, id: 'past-reach', pos: { gx: warden.pos.gx + 2.6, gy: 0 } };
    encounter.actors.push(offLine, pastReach);
    play();
    for (let i = 0; i < 200; i++) stepEncounter(encounter);
    const primaryHit = encounter.events.find((event) => event.type === 'hit' && event.target === primary.id);
    expect(primaryHit).toMatchObject({ attacker: warden.id, element: 'fire' });
    expect(primaryHit).not.toMatchObject({ skillId: SWORD_SLASH });
    const waveHits = encounter.events.filter((event) => event.type === 'hit' && event.skillId === SWORD_SLASH);
    expect(waveHits.length).toBeGreaterThan(0);
    for (const hit of waveHits) expect(hit).toMatchObject({ target: secondary.id, element: 'neutral' });
    expect(SWORD_SLASH_COMBAT.extra.reachTiles).toBe(2.5);
    const contacts = encounter.events.filter((event) => event.type === 'sword-slash-contact');
    expect(contacts).toHaveLength(waveHits.length);
    for (const contact of contacts) expect(contact).toMatchObject({ target: secondary.id });

    for (let i = 0; i < 260; i++) stepEncounter(encounter);
    const releases = encounter.events.filter((event) => event.type === 'sword-slash-release');
    expect(releases.length).toBeGreaterThan(1);
    for (const event of releases) {
      expect(event.facing).toBe('se');
      expect(event.t).toBeLessThan(warden.swordSlashUntilMs!);
    }
  });
});
