import { describe, expect, it } from 'vitest';
import {
  ARCHER_REWORK, HORIZON_PIERCER, LEGACY_PIERCING_SHOT, LEGACY_PINNING_SHOT, LEGACY_VOLLEY,
  PREDATORS_TETHER, SKYFALL_ARROWSTORM,
} from './archerSkills';
import { createEncounter, stepEncounter, type Encounter } from './encounter';
import { createProgression, createTroopProgress, normalizeProgression } from './progression';

const cellCenter = (gx: number, gy: number) => ({ gx: gx + 0.5, gy: gy + 0.5 });

function makeArcherEncounter(opts: {
  equipped: string[];
  enemies: Array<{ id: string; gx: number; gy: number; def?: number; boss?: 'mini' | 'mvp'; marked?: boolean }>;
  archerGx?: number;
  archerGy?: number;
  eagleEye?: boolean;
}) {
  const enc = createEncounter(
    {
      id: 'archer-test',
      label: 'Archer Rework Test',
      warden: { pos: cellCenter(-8, 0), facing: 'se' },
      troops: [{ id: 'archer', pos: cellCenter(opts.archerGx ?? -3, opts.archerGy ?? 2), facing: 'se' }],
      waves: [
        opts.enemies.map((e) => ({
          id: e.id,
          kind: 'skeleton' as const,
          pos: cellCenter(e.gx, e.gy),
          facing: 'nw' as const,
          ...(e.boss ? { boss: e.boss } : {}),
        })),
      ],
    },
    {
      seed: 77,
      skillLevels: {
        'archer-longbow-shot': 1,
        ...(opts.eagleEye ? { 'archer-eagle-eye': 1 } : {}),
        'archer-marked-prey': 1,
        [HORIZON_PIERCER]: 1,
        [SKYFALL_ARROWSTORM]: 1,
        [PREDATORS_TETHER]: 1,
      },
      equippedActiveSkills: {
        archer: opts.equipped,
      },
    },
  );
  enc.actors = enc.actors.filter((a) => a.id !== 'warden');
  const archer = enc.actors.find((a) => a.id === 'archer')!;
  archer.stats.damage = 100;
  archer.stats.maxMp = 200;
  archer.mp = 200;
  archer.stats.hit = 999;
  archer.stats.critChancePct = 0;
  archer.stats.skillDamagePct = 0;
  archer.stats.rangedDamagePct = 0;
  archer.stats.range = 7.5;

  for (const spec of opts.enemies) {
    const foe = enc.actors.find((a) => a.id === spec.id)!;
    foe.stats.maxHp = 50000;
    foe.hp = 50000;
    foe.stats.damage = 1;
    foe.stats.def = spec.def ?? 0;
    foe.stats.flee = 0;
    foe.stats.element = 'neutral';
    foe.cooldownMs = 999999;
    foe.stats.moveSpeed = 0;
    if (spec.marked) {
      foe.archerMark = { bonusPct: 12, untilMs: 2500 };
    }
  }
  return { enc, archer };
}

function advance(enc: Encounter, ms: number): void {
  const end = enc.timeMs + ms;
  while (enc.timeMs < end) stepEncounter(enc);
}

describe('Archer skill rework', () => {
  it('migrates legacy Piercing Shot, Volley, and Pinning Shot in saved progression', () => {
    const raw = createProgression();
    raw.skillLevels[LEGACY_PIERCING_SHOT] = 5;
    raw.skillLevels[LEGACY_VOLLEY] = 4;
    raw.skillLevels[LEGACY_PINNING_SHOT] = 3;
    raw.troopProgress.archer = {
      ...createTroopProgress(),
      activeSkillSlots: [LEGACY_PIERCING_SHOT, LEGACY_VOLLEY, LEGACY_PINNING_SHOT],
    };
    const hydrated = normalizeProgression(raw);
    expect(hydrated.skillLevels[HORIZON_PIERCER]).toBe(5);
    expect(hydrated.skillLevels[SKYFALL_ARROWSTORM]).toBe(4);
    expect(hydrated.skillLevels[PREDATORS_TETHER]).toBe(3);
    expect(hydrated.skillLevels[LEGACY_PIERCING_SHOT]).toBeUndefined();
    expect(hydrated.skillLevels[LEGACY_VOLLEY]).toBeUndefined();
    expect(hydrated.skillLevels[LEGACY_PINNING_SHOT]).toBeUndefined();
    expect(hydrated.troopProgress.archer.activeSkillSlots).toEqual([
      HORIZON_PIERCER,
      SKYFALL_ARROWSTORM,
      PREDATORS_TETHER,
    ]);
  });

  it('Horizon Piercer pierces up to 4 foes (180% primary / 150% additional) and ignores 20% DEF at >=5t (Longshot Penetration)', () => {
    // Archer at (-3, 2); 5 enemies in a line along gy=2 at gx = -1 (2t), 0 (3t), 2 (5t), 3 (6t), 4 (7t)
    const { enc } = makeArcherEncounter({
      equipped: [HORIZON_PIERCER],
      archerGx: -3,
      archerGy: 2,
      enemies: [
        { id: 'e1', gx: -1, gy: 2, def: 100 }, // 2t -> primary 180 - 100 DEF = 80
        { id: 'e2', gx: 0, gy: 2, def: 100 },  // 3t -> additional 150 * 1.10 (Eagle Eye) = 165 - 100 DEF = 65
        { id: 'e3', gx: 2, gy: 2, def: 100 },  // 5t -> Longshot + Eagle Eye: 165 - 80 DEF (20% bypass) = 85
        { id: 'e4', gx: 3, gy: 2, def: 100 },  // 6t -> Longshot + Eagle Eye: 165 - 80 DEF = 85
        { id: 'e5', gx: 4, gy: 2, def: 100 },  // 5th enemy -> NOT pierced (max 4)
      ],
    });
    advance(enc, 1600);
    const hits = enc.events.filter((e) => e.type === 'hit' && e.skillId === HORIZON_PIERCER);
    expect(hits.length).toBe(4);
    expect(hits.map((h) => h.type === 'hit' && h.target)).toEqual(['e1', 'e2', 'e3', 'e4']);
    expect(hits.map((h) => h.type === 'hit' && h.hpLost)).toEqual([80, 65, 85, 85]);
    const pierces = enc.events.filter((e) => e.type === 'horizon-piercer-hit');
    expect(pierces.map((p) => p.type === 'horizon-piercer-hit' && p.longshot)).toEqual([false, false, true, true]);
  });

  it('Skyfall Arrowstorm prioritizes Marked Prey cluster (Predator Focus), fires 4 waves @ 450ms, and uses cast origin for Eagle Eye', () => {
    // Cluster A near archer at (-1, 2) unmarked; Cluster B at (2, 2) has a Marked enemy (5t away -> Eagle Eye applies!)
    const { enc, archer } = makeArcherEncounter({
      equipped: [SKYFALL_ARROWSTORM],
      archerGx: -3,
      archerGy: 2,
      eagleEye: true,
      enemies: [
        { id: 'a1', gx: -1, gy: 2 },
        { id: 'a2', gx: -1, gy: 3 },
        { id: 'm1', gx: 2, gy: 2, marked: true },
        { id: 'm2', gx: 3, gy: 2 },
      ],
    });
    for (let i = 0; i < 120; i++) {
      stepEncounter(enc);
      if (enc.events.some((e) => e.type === 'skyfall-arrowstorm-start')) break;
    }
    const startEv = enc.events.find((e) => e.type === 'skyfall-arrowstorm-start');
    expect(startEv && startEv.type === 'skyfall-arrowstorm-start' && startEv.center.gx).toBeCloseTo(2.5, 1);

    // Move Archer right next to m1 AFTER casting to verify Eagle Eye still uses the cast origin!
    archer.pos = cellCenter(2, 2);
    archer.stats.recoveryMs = 999999;
    archer.cooldownMs = 999999;

    advance(enc, 1800);
    const waves = enc.events.filter((e) => e.type === 'skyfall-arrowstorm-wave');
    expect(waves.length).toBe(ARCHER_REWORK.arrowstormWaves);
    const m2Hits = enc.events.filter((e) => e.type === 'hit' && e.skillId === SKYFALL_ARROWSTORM && e.target === 'm2');
    expect(m2Hits.length).toBe(4);
    // 55 base * 1.10 Eagle Eye (Lv.1) = 61 (not 55) because cast origin was 6t away!
    expect(m2Hits[0].type === 'hit' && m2Hits[0].damage).toBe(Math.round(55 * 1.1));
  });

  it('Predator Tether slows unmarked foes 35% for 3s, roots Marked foes 1.5s + refreshes mark, and slows Marked bosses 15%', () => {
    // 1. Marked regular foe -> 1.5s root + 35% slow afterward + Marked Prey refreshed
    const markedRun = makeArcherEncounter({
      equipped: [PREDATORS_TETHER],
      archerGx: -2,
      archerGy: 2,
      enemies: [{ id: 'f1', gx: 1, gy: 2, marked: true }],
    });
    const foe1 = markedRun.enc.actors.find((a) => a.id === 'f1')!;
    for (let i = 0; i < 120; i++) {
      stepEncounter(markedRun.enc);
      if (markedRun.enc.events.some((e) => e.type === 'predators-tether')) break;
    }
    const tetherEv = markedRun.enc.events.find((e) => e.type === 'predators-tether');
    expect(tetherEv && tetherEv.type === 'predators-tether' && tetherEv.rooted).toBe(true);
    expect((foe1.rootUntilMs ?? 0) - markedRun.enc.timeMs).toBeCloseTo(1500, -1);
    expect(foe1.archerSlow?.factor).toBeCloseTo(1 - 0.35, 3);
    expect((foe1.archerSlow?.untilMs ?? 0) - markedRun.enc.timeMs).toBeCloseTo(4500, -1);
    // Marked Prey refreshed beyond its initial 2500 ms
    expect(foe1.archerMark!.untilMs).toBeGreaterThan(2500);

    // 2. Marked boss -> 15% slow, NOT rooted
    const bossRun = makeArcherEncounter({
      equipped: [PREDATORS_TETHER],
      archerGx: -2,
      archerGy: 2,
      enemies: [{ id: 'b1', gx: 1, gy: 2, marked: true, boss: 'mini' }],
    });
    const boss1 = bossRun.enc.actors.find((a) => a.id === 'b1')!;
    for (let i = 0; i < 120; i++) {
      stepEncounter(bossRun.enc);
      if (bossRun.enc.events.some((e) => e.type === 'predators-tether')) break;
    }
    const bossEv = bossRun.enc.events.find((e) => e.type === 'predators-tether');
    expect(bossEv && bossEv.type === 'predators-tether' && bossEv.rooted).toBe(false);
    expect(boss1.rootUntilMs ?? 0).toBe(0);
    expect(boss1.archerSlow?.factor).toBeCloseTo(1 - 0.15, 3);
  });
});
