import { describe, expect, it } from 'vitest';
import { createSkillDemo, stepEncounter } from './encounter';
import { CRYPT_ROOM } from './room';

const skill = 'merchant-greed-is-good';
const room = { ...CRYPT_ROOM, walls: [] };

function swing(seed: number, options: { boss?: boolean; lethal?: boolean; dodge?: boolean } = {}) {
  const demo = createSkillDemo('merchant', skill, room);
  const enc = demo.encounter;
  const [merchant, target] = enc.actors;
  enc.rngState = seed;
  merchant.stats.hit = options.dodge ? -1000 : 1000;
  merchant.stats.critChancePct = 0;
  if (!options.lethal) target.hp = target.stats.maxHp = 2000;
  if (options.boss) target.boss = 'mini';
  demo.play();
  while (enc.timeMs < 700) stepEncounter(enc);
  const spark = enc.events.find((e) => e.type === 'greed-combat-hit');
  return { merchant, target, spark, enc };
}

describe('Greed is Good combat', () => {
  it('starts an eight-second coat and produces sparks for landed basic attacks with or without a stun', () => {
    const outcomes = Array.from({ length: 24 }, (_, seed) => swing(seed));
    const stunned = outcomes.find((outcome) => outcome.spark?.stunUntilMs !== undefined)!;
    const unstunned = outcomes.find((outcome) => outcome.spark && outcome.spark.stunUntilMs === undefined)!;
    for (const { merchant, target, spark, enc } of [stunned, unstunned]) {
      expect(merchant.greedCoatUntilMs).toBe(8000);
      expect(merchant.skillStates?.find((state) => state.skillId === skill)?.cooldownMs).toBe(18000);
      const hit = enc.events.find((e) => e.type === 'hit' && e.attacker === merchant.id);
      expect(spark).toMatchObject({ t: hit?.t, target: target.id });
      expect(enc.events.some((e) => e.type === 'greed-pop')).toBe(false);
    }
    expect(stunned.spark!.stunUntilMs! - stunned.spark!.t).toBeCloseTo(750);
    expect(stunned.target.stunUntilMs).toBe(stunned.spark!.stunUntilMs);
    expect(unstunned.target.stunUntilMs).toBeFalsy();

    // Verify +15% physical damage during the 8s coat and 125% ATK basic swing.
    const coatDemo = createSkillDemo('merchant', skill, room);
    const cEnc = coatDemo.encounter;
    const [m, t] = cEnc.actors;
    m.stats.damage = 100; m.stats.hit = 1000; m.stats.critChancePct = 0;
    t.stats.def = 0; t.stats.flee = 0; t.stats.element = 'neutral'; t.hp = t.stats.maxHp = 2000;
    coatDemo.play();
    while (cEnc.timeMs < 700) stepEncounter(cEnc);
    const cHit = cEnc.events.find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.attacker === m.id)!;
    // 100 * 1.25 (Axe Swing) * 1.15 (Greed coat) = 143.75 -> 144
    expect(cHit.damage).toBe(144);
  });

  it('skips the coin on bosses or lethal hits, and keeps victory payout separate', () => {
    const boss = swing(3, { boss: true });
    expect(boss.spark).toBeDefined();
    expect(boss.spark?.stunUntilMs).toBeUndefined();
    const lethal = swing(3, { lethal: true });
    expect(lethal.spark).toBeDefined();
    expect(lethal.spark?.stunUntilMs).toBeUndefined();
    expect(lethal.enc.events).toContainEqual(expect.objectContaining({ type: 'greed-pop', bonusMarks: 2 }));
  });

  it('creates no contact cue when the basic attack is dodged', () => {
    const dodged = Array.from({ length: 12 }, (_, seed) => swing(seed, { dodge: true }))
      .find(({ enc, merchant }) => enc.events.some((e) => e.type === 'dodge' && e.attacker === merchant.id))!;
    expect(dodged.spark).toBeUndefined();
  });
});
