import { describe, expect, it, vi } from 'vitest';
import { createSkillDemo, stepEncounter, type Encounter, type EncounterEvent, type LiveClassId } from './encounter';
import { CRYPT_ROOM } from './room';
import { computeSkillPreviewStats } from './skillTree';

vi.mock('./skills.config.json', async (importOriginal) => {
  const { default: catalog } = await importOriginal<{ default: typeof import('./skills.config.json') }>();
  return {
    default: {
      ...catalog,
      'samurai-crimson-iaido': { ...catalog['samurai-crimson-iaido'], hitCount: 7 },
      'wizard-firebolt': { ...catalog['wizard-firebolt'], hitCount: 2 },
    },
  };
});

function playSkill(troop: LiveClassId, id: string, untilMs: number, configure?: (enc: Encounter) => void) {
  const demo = createSkillDemo(troop, id, { ...CRYPT_ROOM, walls: [] });
  const enc = demo.encounter;
  const [caster, target] = enc.actors;
  caster.stats.hit = 300;
  caster.stats.critChancePct = 0;
  target.hp = target.stats.maxHp = 10_000;
  configure?.(enc);
  demo.play();
  while (enc.timeMs < untilMs) stepEncounter(enc);
  const hits = enc.events.filter((event): event is Extract<EncounterEvent, { type: 'hit' }> =>
    event.type === 'hit' && event.skillId === id && event.target === target.id);
  return { hits, caster, enc };
}

describe('configured skill hit counts', () => {
  it('adds timed Iaido strikes and keeps the total damage and preview in sync', () => {
    const id = 'samurai-crimson-iaido';
    const { hits, caster } = playSkill('samurai', id, 3200);
    expect(hits).toHaveLength(7);
    expect(new Set(hits.map((hit) => hit.t)).size).toBe(7);
    expect(hits.reduce((sum, hit) => sum + hit.damage, 0)).toBe(Math.round(caster.stats.damage * 2.2));
    expect(computeSkillPreviewStats(id, 1, caster.stats)?.damageCurrent).toContain('total across 7 hits');
  });

  it('uses six hits for Starpoint Constellation', () => {
    const id = 'fencer-starpoint-constellation';
    const { hits } = playSkill('fencer', id, 2700, ({ actors }) => {
      actors[0].stats.hit = 1000;
      for (const a of actors.slice(1)) a.stats.flee = 0;
    });
    expect(hits.filter((h) => h.target === 'skeleton')).toHaveLength(6);
  });

  it('applies a changed count to a single-contact projectile', () => {
    expect(playSkill('wizard', 'wizard-firebolt', 3200).hits).toHaveLength(2);
  });

  it('uses three hits for Oathblade Flurry against one target', () => {
    expect(playSkill('warden', 'warden-oathblade-flurry', 3200).hits).toHaveLength(3);
  });
});
