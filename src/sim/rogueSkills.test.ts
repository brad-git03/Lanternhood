import { describe, expect, it } from 'vitest';
import { createEncounter, stepEncounter, type Encounter } from './encounter';
import { SKILL_BY_ID } from './skills';
import { THOUSAND_CUTS } from './thousandCuts';

const cellCenter = (gx: number, gy: number) => ({ gx: gx + 0.5, gy: gy + 0.5 });

function makeRogueEncounter(opts?: {
  equipped?: string[];
  atk?: number;
  critChancePct?: number;
  enemies?: Array<{ id: string; gx: number; gy: number; hp?: number }>;
  skillLevels?: Record<string, number>;
}) {
  const foes = opts?.enemies ?? [{ id: 'dummy', gx: 1, gy: 2 }];
  const enc = createEncounter(
    {
      id: 'rogue-test',
      label: 'Rogue Rebalance Test',
      warden: { pos: cellCenter(-8, 0), facing: 'se' },
      troops: [{ id: 'rogue', pos: cellCenter(0, 2), facing: 'se' }],
      waves: [
        foes.map((e) => ({
          id: e.id,
          kind: 'skeleton' as const,
          pos: cellCenter(e.gx, e.gy),
          facing: 'nw' as const,
        })),
      ],
    },
    {
      seed: 42,
      skillLevels: {
        'rogue-dagger-slash': 1,
        'rogue-backstab': 1,
        'rogue-fan-of-knives': 1,
        'rogue-killing-intent': 1,
        'rogue-shadow-step': 1,
        'rogue-venom-coating': 1,
        'rogue-evasion': 1,
        'rogue-lethality': 1,
        [THOUSAND_CUTS]: 1,
        ...opts?.skillLevels,
      },
      equippedActiveSkills: {
        rogue: opts?.equipped ?? [],
      },
    },
  );
  enc.actors = enc.actors.filter((a) => a.id !== 'warden');
  const rogue = enc.actors.find((a) => a.id === 'rogue')!;
  rogue.stats.maxHp = 1000;
  rogue.hp = 1000;
  rogue.stats.damage = opts?.atk ?? 100;
  rogue.stats.maxMp = 200;
  rogue.mp = 200;
  rogue.stats.mpRegenPerSec = 0;
  rogue.stats.hit = 999;
  rogue.stats.critChancePct = opts?.critChancePct ?? 100;
  rogue.stats.critDamagePct = 150;
  rogue.stats.skillDamagePct = 0;
  for (const spec of foes) {
    const f = enc.actors.find((a) => a.id === spec.id)!;
    f.stats.maxHp = spec.hp ?? 50000;
    f.hp = f.stats.maxHp;
    f.stats.def = 0;
    f.stats.flee = 0;
    f.stats.element = 'neutral';
    f.stats.moveSpeed = 0;
    f.cooldownMs = 999999;
  }
  return { enc, rogue, foe: enc.actors.find((a) => a.id === foes[0].id)! };
}

function advance(enc: Encounter, ms: number): void {
  const end = enc.timeMs + ms;
  while (enc.timeMs < end) stepEncounter(enc);
}

describe('Rogue rebalance', () => {
  it('verifies updated Death\'s Feint, Evasion, Lethality, and Venom Coating configs', () => {
    expect(SKILL_BY_ID['rogue-shadow-step']).toMatchObject({ name: "Death's Feint", cooldownMs: 12000, manaCost: 10 });
    expect(SKILL_BY_ID['rogue-evasion']).toMatchObject({ manaCost: 0 });
    expect(SKILL_BY_ID['rogue-lethality']).toMatchObject({ manaCost: 0 });
    expect(SKILL_BY_ID['rogue-venom-coating']).toMatchObject({ cooldownMs: 8500, manaCost: 10, hitCount: 2 });
  });

  it('caps Evasion (4s ICD, 20% DR) and Lethality (1s ICD, +2 MP, -0.3s only on Backstab/Fan/Venom) to 1 proc per multi-hit cycle', () => {
    // 2-hit basic Dagger Slash at 100% crit: must trigger Evasion once and Lethality once!
    const { enc, rogue } = makeRogueEncounter({
      equipped: ['rogue-backstab', 'rogue-killing-intent', 'rogue-shadow-step'],
      critChancePct: 100,
    });
    rogue.mp = 50;
    // Put all skills on 5000ms CD so Rogue uses basic Dagger Slash and we can check which CDs get trimmed
    for (const s of rogue.skillStates ?? []) s.remainingMs = 5000;
    for (let i = 0; i < 120; i++) {
      stepEncounter(enc);
      if (enc.events.filter((e) => e.type === 'hit' && e.attacker === 'rogue').length >= 2) break;
    }
    const evasionEvs = enc.events.filter((e) => e.type === 'evasion' && e.skillId === 'rogue-evasion');
    expect(evasionEvs).toHaveLength(1);
    expect(rogue.evasion?.reduction).toBe(0.2);
    expect((rogue.rogueEvasionReadyAtMs ?? 0) - enc.timeMs).toBeGreaterThanOrEqual(3500);

    // Lethality fired exactly once: Backstab/Fan/Venom trimmed by 300ms extra vs Killing Intent & Death's Feint
    const backstabRem = rogue.skillStates!.find((s) => s.skillId === 'rogue-backstab')!.remainingMs;
    const intentRem = rogue.skillStates!.find((s) => s.skillId === 'rogue-killing-intent')!.remainingMs;
    const feintRem = rogue.skillStates!.find((s) => s.skillId === 'rogue-shadow-step')!.remainingMs;
    expect(intentRem - backstabRem).toBeCloseTo(300, -1);
    expect(feintRem - backstabRem).toBeCloseTo(300, -1);
  });

  it('Death\'s Feint sidesteps 1.25t away from melee threat, grants +20% evasion for 2.5s, and empowers next Backstab to 175% ATK once', () => {
    const { enc, rogue } = makeRogueEncounter({
      equipped: ['rogue-shadow-step', 'rogue-backstab'],
      atk: 100,
      critChancePct: 0,
    });
    rogue.hp = 500; // <75% HP with melee enemy at 1t -> triggers Death's Feint
    let prevPos = { ...rogue.pos };
    for (let i = 0; i < 120; i++) {
      prevPos = { ...rogue.pos };
      stepEncounter(enc);
      if (enc.events.some((e) => e.type === 'evasion' && e.skillId === 'rogue-shadow-step')) break;
    }
    expect(enc.events.some((e) => e.type === 'evasion' && e.skillId === 'rogue-shadow-step')).toBe(true);
    expect(Math.hypot(rogue.pos.gx - prevPos.gx, rogue.pos.gy - prevPos.gy)).toBeCloseTo(1.25, 2);
    expect((rogue.deathsFeintEvasionUntilMs ?? 0) - enc.timeMs).toBeCloseTo(2500, -1);
    expect((rogue.deathsFeintEmpowerUntilMs ?? 0) - enc.timeMs).toBeCloseTo(4000, -1);
    // No damage dealt by Death's Feint
    expect(enc.events.some((e) => e.type === 'hit' && e.skillId === 'rogue-shadow-step')).toBe(false);

    // Move back into melee so empowered Backstab lands for 175% ATK (175) and consumes empowerment
    rogue.pos = { gx: 1.0, gy: 2.5 };
    rogue.attack = null;
    rogue.state = 'idle';
    rogue.cooldownMs = 0;
    for (let i = 0; i < 120; i++) {
      stepEncounter(enc);
      if (enc.events.some((e) => e.type === 'hit' && e.skillId === 'rogue-backstab')) break;
    }
    const bsHit = enc.events.find((e) => e.type === 'hit' && e.skillId === 'rogue-backstab');
    expect(bsHit && bsHit.type === 'hit' ? bsHit.damage : 0).toBe(175);
    expect(rogue.deathsFeintEmpowerUntilMs).toBeUndefined();
  });

  it('Venom Coating deals 2 x 70% ATK and refreshes same-owner Poison without stacking', () => {
    const { enc, rogue, foe } = makeRogueEncounter({
      equipped: ['rogue-venom-coating'],
      atk: 100,
      critChancePct: 0,
    });
    for (let i = 0; i < 120; i++) {
      stepEncounter(enc);
      if (enc.events.filter((e) => e.type === 'hit' && e.skillId === 'rogue-venom-coating').length >= 2) break;
    }
    const hits = enc.events.filter((e) => e.type === 'hit' && e.skillId === 'rogue-venom-coating');
    expect(hits).toHaveLength(2);
    expect(hits.every((h) => h.type === 'hit' && h.damage === 70)).toBe(true);
    expect(foe.bleed?.source).toBe('rogue');
    expect(foe.bleed?.skillId).toBe('rogue-venom-coating');
    const firstTick = foe.bleed!.nextTickMs;
    expect((foe.bleed?.untilMs ?? 0) - enc.timeMs).toBeCloseTo(4000, -1);

    // Recast after 500ms: refreshes untilMs without resetting nextTickMs
    advance(enc, 500);
    const vcState = rogue.skillStates!.find((s) => s.skillId === 'rogue-venom-coating')!;
    vcState.remainingMs = 0;
    rogue.cooldownMs = 0;
    for (let i = 0; i < 120; i++) {
      stepEncounter(enc);
      if (enc.events.filter((e) => e.type === 'hit' && e.skillId === 'rogue-venom-coating').length >= 3) break;
    }
    expect(foe.bleed!.nextTickMs).toBe(firstTick);
  });
});
