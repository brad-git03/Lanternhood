import { describe, expect, it } from 'vitest';
import { createEncounter, stepEncounter, type Encounter } from './encounter';
import { DEADEYE_CANNON, GUNNER_REWORK, LEGACY_ARMOR_PIERCING_ROUND, LEGACY_BULLET_RAIN, TRIGGER_RUSH } from './gunnerSkills';
import { DEATH_CAROUSEL } from './deathCarousel';
import { createProgression, createTroopProgress, normalizeProgression } from './progression';
import { SKILL_BY_ID } from './skills';
import { SKILL_TUNING } from './combatSkills';

const cellCenter = (gx: number, gy: number) => ({ gx: gx + 0.5, gy: gy + 0.5 });

function makeGunnerEncounter(opts?: {
  equipped?: string[];
  skillLevels?: Record<string, number>;
  foeDef?: number;
  foeHp?: number;
  foeElement?: 'neutral' | 'fire' | 'water';
  weaponElement?: 'fire' | 'water' | 'neutral';
  critChancePct?: number;
}) {
  const enc = createEncounter(
    {
      id: 'gunner-test',
      label: 'Gunner Rework Test',
      warden: { pos: cellCenter(-8, 0), facing: 'se' },
      troops: [{ id: 'gunner', pos: cellCenter(-1, 3), facing: 'ne' }],
      waves: [
        [
          {
            id: 'dummy',
            kind: 'skeleton',
            pos: cellCenter(2, 3),
            facing: 'sw',
          },
        ],
      ],
    },
    {
      seed: 42,
      skillLevels: opts?.skillLevels ?? {
        'gunner-carbine-shot': 1,
        'gunner-quick-reload': 1,
        [TRIGGER_RUSH]: 1,
        [DEADEYE_CANNON]: 1,
      },
      equippedActiveSkills: {
        gunner: opts?.equipped ?? [],
      },
    },
  );
  enc.actors = enc.actors.filter((a) => a.id !== 'warden');
  const gunner = enc.actors.find((a) => a.id === 'gunner')!;
  const foe = enc.actors.find((a) => a.id === 'dummy')!;
  gunner.stats.damage = 100;
  gunner.stats.maxMp = 200;
  gunner.mp = 200;
  gunner.stats.hit = 999;
  gunner.stats.critChancePct = opts?.critChancePct ?? 0;
  gunner.stats.critDamagePct = 150;
  gunner.stats.skillDamagePct = 0;
  gunner.stats.rangedDamagePct = 0;
  if (opts?.weaponElement) gunner.stats.weaponElement = opts.weaponElement;

  foe.stats.maxHp = opts?.foeHp ?? 10000;
  foe.hp = foe.stats.maxHp;
  foe.stats.damage = 1;
  foe.stats.def = opts?.foeDef ?? 0;
  foe.stats.flee = 0;
  foe.stats.element = opts?.foeElement ?? 'neutral';
  foe.cooldownMs = 999999;
  return { enc, gunner, foe };
}

function advance(enc: Encounter, ms: number): void {
  const steps = Math.ceil(ms / 16.6667);
  for (let i = 0; i < steps; i++) stepEncounter(enc);
}

describe('Gunner skill rework', () => {
  it('migrates legacy Bullet Rain and Armor-Piercing Round in saved progression', () => {
    const raw = createProgression();
    raw.skillLevels[LEGACY_BULLET_RAIN] = 6;
    raw.skillLevels[LEGACY_ARMOR_PIERCING_ROUND] = 4;
    raw.skillLevels['gunner-backstep-shot'] = 1;
    raw.troopProgress.gunner = {
      ...createTroopProgress(),
      activeSkillSlots: [LEGACY_BULLET_RAIN, LEGACY_ARMOR_PIERCING_ROUND, 'gunner-backstep-shot'],
    };
    const hydrated = normalizeProgression(raw);
    expect(hydrated.skillLevels[TRIGGER_RUSH]).toBe(6);
    expect(hydrated.skillLevels[DEADEYE_CANNON]).toBe(4);
    expect(hydrated.skillLevels[LEGACY_BULLET_RAIN]).toBeUndefined();
    expect(hydrated.skillLevels[LEGACY_ARMOR_PIERCING_ROUND]).toBeUndefined();
    expect(hydrated.troopProgress.gunner.activeSkillSlots).toEqual([
      TRIGGER_RUSH,
      DEADEYE_CANNON,
      'gunner-backstep-shot',
    ]);
  });

  it('starts with 2 cartridges, generates +1 every 2 basic hits up to 6, and triggers Quick Reload every 4th basic', () => {
    const { enc, gunner } = makeGunnerEncounter({ equipped: [] });
    expect(gunner.gunnerCartridges).toBe(GUNNER_REWORK.startingCartridges);
    // Give a skill state cooldown to verify Quick Reload trims 1000 ms
    gunner.skillStates = [
      { skillId: DEADEYE_CANNON, cooldownMs: 60000, remainingMs: 60000, lastActivationMs: 0 },
    ];
    let quickReloadEvents = 0;
    for (let i = 0; i < 900; i++) {
      stepEncounter(enc);
      quickReloadEvents = enc.events.filter((e) => e.type === 'quick-reload').length;
      if ((gunner.gunnerBasicCycles ?? 0) >= 8) break;
    }
    expect(gunner.gunnerBasicCycles).toBeGreaterThanOrEqual(8);
    expect(gunner.gunnerCartridges).toBe(GUNNER_REWORK.maxCartridges);
    expect(quickReloadEvents).toBeGreaterThanOrEqual(2);
    // Let it fire more basics to verify cap at 6
    advance(enc, 4000);
    expect(gunner.gunnerCartridges).toBe(GUNNER_REWORK.maxCartridges);
  });

  it('casts Empowered Trigger Rush (2 cartridges) with +25% ASPD and 5 crittable 45% ATK follow-up shots that do not generate cartridges', () => {
    const { enc, gunner } = makeGunnerEncounter({
      equipped: [TRIGGER_RUSH],
      critChancePct: 100,
    });
    expect(gunner.gunnerCartridges).toBe(2);
    // Advance until Trigger Rush activates
    for (let i = 0; i < 120; i++) {
      stepEncounter(enc);
      if (enc.events.some((e) => e.type === 'trigger-rush-cast')) break;
    }
    const castEv = enc.events.find((e) => e.type === 'trigger-rush-cast');
    expect(castEv && castEv.type === 'trigger-rush-cast' && castEv.empowered).toBe(true);
    expect(gunner.gunnerCartridges).toBe(0);
    expect(gunner.triggerRush?.followUpShots).toBe(5);

    // Let 2 basic attacks land while Trigger Rush is active
    for (let i = 0; i < 400; i++) {
      stepEncounter(enc);
      if ((gunner.gunnerBasicCycles ?? 0) >= 2) break;
    }
    const followHits = enc.events.filter((e) => e.type === 'hit' && e.skillId === TRIGGER_RUSH);
    expect(followHits.length).toBe(2);
    // 45% ATK = 45, 150% crit = 68
    expect(followHits[0].type === 'hit' && followHits[0].critical).toBe(true);
    expect(followHits[0].type === 'hit' && followHits[0].damage).toBe(68);
    // Only 2 basic cycles landed -> +1 cartridge (follow-up shots must NOT generate extra cartridges)
    expect(gunner.gunnerCartridges).toBe(1);
  });

  it('fires Normal & Empowered Deadeye Cannon with 0.65s aim, Forced Neutral, DEF bypass, guard bypass, and shield respect', () => {
    // 1. Normal (<3 cartridges): 200% ATK, 25% DEF bypass, bypasses guard, respects shield
    const normalRun = makeGunnerEncounter({
      equipped: [DEADEYE_CANNON],
      foeDef: 100,
      foeElement: 'fire',
      weaponElement: 'fire', // Forced Neutral must NOT get resisted by fire foe (fire vs fire = 25%)
    });
    normalRun.gunner.gunnerCartridges = 2; // < 3 -> Normal
    normalRun.foe.guard = { reduction: 0.5, untilMs: 99999 };
    normalRun.foe.shield = { amount: 50, untilMs: 99999, skillId: 'test-shield' };

    for (let i = 0; i < 200; i++) {
      stepEncounter(normalRun.enc);
      if (normalRun.enc.events.some((e) => e.type === 'deadeye-fire')) break;
    }
    const aimEv = normalRun.enc.events.find((e) => e.type === 'deadeye-aim');
    const fireEv = normalRun.enc.events.find((e) => e.type === 'deadeye-fire');
    const normalHit = normalRun.enc.events.find((e) => e.type === 'hit' && e.skillId === DEADEYE_CANNON);
    expect(aimEv && aimEv.type === 'deadeye-aim' && aimEv.aimMs).toBe(650);
    expect(fireEv && fireEv.type === 'deadeye-fire' && fireEv.empowered).toBe(false);
    expect(normalRun.gunner.gunnerCartridges).toBe(2); // not spent
    // 200 dmg - 75 armor (25% DEF bypass on 100 DEF) = 125; guard bypassed (still intact); shield absorbs 50 -> 75 hpLost
    expect(normalHit && normalHit.type === 'hit' && normalHit.hpLost).toBe(75);
    expect(normalHit && normalHit.type === 'hit' && normalHit.element).toBe('neutral');
    expect(normalRun.foe.guard).not.toBeNull(); // guard was bypassed, not consumed
    expect(normalRun.foe.shield).toBeNull(); // shield absorbed 50

    // 2. Empowered (3 cartridges) + Crit: 280% ATK, 35% DEF bypass, +25pp crit dmg (150% + 25% = 175%)
    const empRun = makeGunnerEncounter({
      equipped: [DEADEYE_CANNON],
      foeDef: 100,
      critChancePct: 100,
    });
    empRun.gunner.gunnerCartridges = 3;
    for (let i = 0; i < 200; i++) {
      stepEncounter(empRun.enc);
      if (empRun.enc.events.some((e) => e.type === 'deadeye-fire')) break;
    }
    const empFire = empRun.enc.events.find((e) => e.type === 'deadeye-fire');
    const empHit = empRun.enc.events.find((e) => e.type === 'hit' && e.skillId === DEADEYE_CANNON);
    expect(empFire && empFire.type === 'deadeye-fire' && empFire.empowered).toBe(true);
    expect(empRun.gunner.gunnerCartridges).toBe(0);
    // 280 * 1.75 = 490 crit damage - 65 armor (35% DEF bypass on 100 DEF) = 425 hpLost
    expect(empHit && empHit.type === 'hit' && empHit.critical).toBe(true);
    expect(empHit && empHit.type === 'hit' && empHit.hpLost).toBe(425);
  });

  it('verifies updated cooldowns, MP costs, ranges, Quick Reload MP recovery + ultimate/retreat exclusion, and Incendiary cartridge gain', () => {
    expect(SKILL_BY_ID['gunner-quick-reload'].manaCost).toBe(0);
    expect(SKILL_BY_ID['gunner-buckshot-blast'].cooldownMs).toBe(7000);
    expect(SKILL_BY_ID['gunner-buckshot-blast'].manaCost).toBe(14);
    expect(SKILL_BY_ID['gunner-backstep-shot'].cooldownMs).toBe(8000);
    expect(SKILL_BY_ID['gunner-backstep-shot'].manaCost).toBe(8);
    expect(SKILL_TUNING.backstepShot.damageMul).toBe(1.3);
    expect(SKILL_TUNING.backstepShot.retreatTiles).toBe(1.5);
    expect(SKILL_BY_ID['gunner-incendiary-round'].cooldownMs).toBe(7000);
    expect(SKILL_BY_ID['gunner-incendiary-round'].manaCost).toBe(10);
    expect(SKILL_TUNING.incendiaryRound.damageMul).toBe(1.5);
    expect(SKILL_TUNING.incendiaryRound.burnDurationMs).toBe(4000);
    expect(SKILL_BY_ID['gunner-gunners-determination'].cooldownMs).toBe(16000);
    expect(SKILL_BY_ID['gunner-gunners-determination'].manaCost).toBe(6);
    expect(SKILL_TUNING.steadyAim.minRangeTiles).toBe(3);

    // Quick Reload: excludes ultimate & retreat CDs, restores 3 MP (2s ICD)
    const qr = makeGunnerEncounter({ equipped: [] });
    qr.gunner.stats.mpRegenPerSec = 0;
    qr.gunner.mp = 20;
    qr.gunner.stats.attackSpeedPct = 100;
    qr.gunner.skillStates = [
      { skillId: DEADEYE_CANNON, cooldownMs: 10000, remainingMs: 10000, lastActivationMs: 0 },
      { skillId: DEATH_CAROUSEL, cooldownMs: 45000, remainingMs: 45000, lastActivationMs: 0 },
      { skillId: 'gunner-recoil-vault', cooldownMs: 12000, remainingMs: 12000, lastActivationMs: 0 },
    ];
    let mpBefore4th = qr.gunner.mp;
    for (let i = 0; i < 600; i++) {
      const prevCycles = qr.gunner.gunnerBasicCycles ?? 0;
      const prevMp = qr.gunner.mp;
      stepEncounter(qr.enc);
      if (prevCycles === 3 && (qr.gunner.gunnerBasicCycles ?? 0) === 4) {
        mpBefore4th = prevMp;
        break;
      }
    }
    expect(qr.gunner.mp - mpBefore4th).toBe(3);
    const deadeyeRem = qr.gunner.skillStates.find((s) => s.skillId === DEADEYE_CANNON)!.remainingMs;
    const ultRem = qr.gunner.skillStates.find((s) => s.skillId === DEATH_CAROUSEL)!.remainingMs;
    const retRem = qr.gunner.skillStates.find((s) => s.skillId === 'gunner-recoil-vault')!.remainingMs;
    // Regular active trimmed by 1000ms extra vs ultimate/retreat
    expect(45000 - ultRem).toBeCloseTo(12000 - retRem, -1);
    expect((10000 - deadeyeRem) - (45000 - ultRem)).toBeCloseTo(1000, -1);

    // Incendiary Round generates +1 cartridge on cast hit, excluding Burn ticks
    const inc = makeGunnerEncounter({
      equipped: ['gunner-incendiary-round'],
      skillLevels: { 'gunner-carbine-shot': 1, 'gunner-incendiary-round': 1, 'gunner-quick-reload': 1 },
    });
    inc.gunner.gunnerCartridges = 2;
    for (let i = 0; i < 120; i++) {
      stepEncounter(inc.enc);
      if (inc.enc.events.some((e) => e.type === 'hit' && e.skillId === 'gunner-incendiary-round')) break;
    }
    expect(inc.gunner.gunnerCartridges).toBe(3);
    // Freeze basic attacks and let burn ticks fire; cartridges must stay at 3
    inc.gunner.state = 'idle';
    inc.gunner.attack = null;
    inc.gunner.cooldownMs = 99999;
    advance(inc.enc, 3500);
    expect(inc.gunner.gunnerCartridges).toBe(3);
  });

  it('keeps empowered Deadeye bonus fixed across levels, applies Determination +15 pp crit dmg, and prioritizes Deadeye vs bosses', () => {
    // Deadeye Lv.4 (power 1.45) + Empowered (3 carts) + Determination (+15 pp crit dmg -> 150 + 25 + 15 = 190%):
    // base 200% * 1.45 = 290 + fixed 80 = 370 -> 190% crit = 703
    const d = makeGunnerEncounter({
      equipped: [DEADEYE_CANNON],
      skillLevels: { 'gunner-carbine-shot': 1, [DEADEYE_CANNON]: 4, 'gunner-quick-reload': 1 },
      critChancePct: 100,
    });
    d.gunner.gunnerCartridges = 3;
    d.gunner.newSkillStatus = { determinationUntil: 10_000 };
    for (let i = 0; i < 200; i++) {
      stepEncounter(d.enc);
      if (d.enc.events.some((e) => e.type === 'deadeye-fire')) break;
    }
    const hit = d.enc.events.find((e) => e.type === 'hit' && e.skillId === DEADEYE_CANNON);
    expect(hit && hit.type === 'hit' && hit.damage).toBe(703);

    // Auto-combat prioritizes Deadeye Cannon over Trigger Rush when a boss is in range
    const bossRun = makeGunnerEncounter({ equipped: [TRIGGER_RUSH, DEADEYE_CANNON] });
    bossRun.foe.boss = 'mini';
    for (let i = 0; i < 120; i++) {
      stepEncounter(bossRun.enc);
      if (bossRun.enc.events.some((e) => e.type === 'skill-cast' && e.actor === bossRun.gunner.id)) break;
    }
    const firstCast = bossRun.enc.events.find((e) => e.type === 'skill-cast' && e.actor === bossRun.gunner.id);
    expect(firstCast && firstCast.type === 'skill-cast' && firstCast.skillId).toBe(DEADEYE_CANNON);
  });
});
