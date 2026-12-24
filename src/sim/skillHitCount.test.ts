import { describe, expect, it, vi } from 'vitest';
import { createSkillDemo, stepEncounter, type Encounter, type EncounterEvent, type LiveClassId } from './encounter';
import { CRYPT_ROOM } from './room';
import { computeSkillPreviewStats } from './skillTree';

vi.mock('./skills.config.json', async (importOriginal) => {
  const { default: catalog } = await importOriginal<{ default: typeof import('./skills.config.json') }>();
  return {
    default: {
      ...catalog,
      'samurai-crimson-iaido': { ...catalog['samurai-crimson-iaido'], hitCount: 5 },
      'fencer-thousandfold-thrust': { ...catalog['fencer-thousandfold-thrust'], hitCount: 3 },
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
    const { hits, caster } = playSkill('samurai', id, 2500);
    expect(hits).toHaveLength(5);
    expect(new Set(hits.map((hit) => hit.t)).size).toBe(5);
    expect(hits.reduce((sum, hit) => sum + hit.damage, 0)).toBe(Math.round(caster.stats.damage * 1.3));
    expect(computeSkillPreviewStats(id, 1, caster.stats)?.damageCurrent).toContain('total across 5 hits');
  });

  it('lands every configured Thousandfold strike through evasion and keeps one finisher', () => {
    const id = 'fencer-thousandfold-thrust';
    const { hits, enc } = playSkill('fencer', id, 2200, ({ actors }) => {
      const [caster, target] = actors;
      caster.stats.hit = 0;
      target.stats.flee = 500;
      target.feintEvasionUntilMs = 3000;
      target.shield = { amount: 1, untilMs: 3000, skillId: 'test-shield' };
    });
    expect(hits).toHaveLength(3);
    expect(hits[0].blocked).toBe(1);
    expect(enc.events.some((event) => event.type === 'dodge' && event.skillId === id)).toBe(false);
    expect(enc.events.filter((event) => event.type === 'ultimate-fx' && event.effect === 'finishing-thrust')).toHaveLength(1);
  });

  it('applies a changed count to a single-contact projectile', () => {
    expect(playSkill('wizard', 'wizard-firebolt', 3200).hits).toHaveLength(2);
  });

  it('uses one hit for Golden Verdict', () => {
    expect(playSkill('warden', 'warden-sword-spin', 3200).hits).toHaveLength(1);
  });
});
