import { describe, expect, it } from 'vitest';
import {
  ECLIPSE_MASK,
  VHAROK_SKILLS,
  VHAROK_TUNING,
  abyssalCleaveCells,
  chainsOfDamnationCells,
  earthbreakerCells,
  eclipseOfTheDamnedCells,
  hasSafeEscapeTile,
  phantomReapCells,
  soulHarvestCells,
} from './abyssalReaper';
import { createBossRaid, RAID_BOSSES, startBossRaidFight, stepBossRaid } from './bossRaid';
import { clipLengthMs, impactTimeMs, type ClipDef } from './clips';
import { startVharokSkill, STEP_MS, stepEncounter } from './encounter';
import { resolvePose } from './animation';
import { MONSTERS } from './monsters';
import { createProgression } from './progression';
import { cellCenter, cellKey } from './room';

function makeVharokRaid(seed = 4242) {
  const prog = createProgression();
  prog.worldSeed = seed;
  prog.activeParty = ['warden', 'wizard', 'priest', 'archer'];
  const raid = createBossRaid('abyssal-reaper', prog, { seed, runId: 'test-vharok' });
  startBossRaidFight(raid);
  const boss = raid.encounter.actors.find((a) => a.id === 'abyssal-reaper')!;
  const heroes = raid.encounter.actors.filter((a) => a.team === 'hero');
  return { raid, boss, heroes };
}

describe('Vharok â€” The Abyssal Reaper', () => {
  it('registers abyssal-reaper in MONSTERS and RAID_BOSSES with shadow element', () => {
    expect(MONSTERS['abyssal-reaper']).toBeDefined();
    expect(MONSTERS['abyssal-reaper'].base.element).toBe('shadow');
    expect(MONSTERS['abyssal-reaper'].anim.frameSize).toEqual({ width: 200, height: 186 });
    const raidDef = RAID_BOSSES.find((b) => b.id === 'abyssal-reaper');
    expect(raidDef).toBeDefined();
    expect(raidDef!.name).toBe('Vharok, the Abyssal Reaper');
  });

  it('aligns both basic attack animations to the raid impact and recovery clock', () => {
    const clips = MONSTERS['abyssal-reaper'].anim.clips as Record<string, ClipDef>;
    for (const clip of [clips.attack, clips['attack-hook']]) {
      expect(impactTimeMs(clip)).toBe(420);
      expect(clipLengthMs(clip)).toBe(830);
    }
    expect(impactTimeMs(clips.cast)).toBe(660);
    expect(clipLengthMs(clips['phase-transition'])).toBe(VHAROK_TUNING.phaseTransitionDurationMs);
  });

  it.each([
    ['earthbreaker', 'attack-guillotine'],
    ['abyssal-cleave', 'attack'],
    ['phantom-reap', 'cast'],
  ] as const)('syncs %s to its own body clip in all four directions', (skill, sheet) => {
    const { raid, boss, heroes } = makeVharokRaid();
    boss.pos = cellCenter(15, 15);
    heroes[0].pos = cellCenter(16, 15);
    expect(startVharokSkill(raid.encounter, boss, skill, heroes[0])).toBe(true);
    const clip = (boss.anim.clips as Record<string, ClipDef>)[sheet];
    const attack = boss.attack!;
    for (const [row, facing] of boss.anim.rowOrder.entries()) {
      boss.facing = facing;
      attack.elapsedMs = attack.impactMs - 1;
      expect(resolvePose(boss).index).toBe(3);
      attack.elapsedMs = attack.impactMs;
      expect(resolvePose(boss)).toMatchObject({ vharokAction: sheet, index: 4, frame: row * clip.framesPerDirection + 4 });
      attack.elapsedMs = attack.lengthMs - 1;
      expect(resolvePose(boss).index).toBe(clip.framesPerDirection - 1);
    }
  });

  it('computes accurate tile masks for S1-S5 and the 7x7 Eclipse of the Damned pattern', () => {
    const { raid } = makeVharokRaid();
    const origin = { gx: 15, gy: 15 };

    // S1: frontal 120Â° cone
    const cleave = abyssalCleaveCells(raid.room, cellCenter(15, 15), cellCenter(18, 15));
    expect(cleave.length).toBeGreaterThan(5);
    expect(cleave.every((c) => c.gx >= 15)).toBe(true);

    // S2: radius 2 circle
    const eb = earthbreakerCells(raid.room, origin);
    expect(eb.some((c) => c.gx === 15 && c.gy === 15)).toBe(true);
    expect(eb.some((c) => c.gx === 17 && c.gy === 15)).toBe(true);
    expect(eb.some((c) => c.gx === 18 && c.gy === 15)).toBe(false);

    // S3: 5-tile straight line
    const line = phantomReapCells(raid.room, cellCenter(15, 15), cellCenter(20, 15));
    expect(line).toHaveLength(5);
    expect(line.map((c) => c.gx)).toEqual([16, 17, 18, 19, 20]);

    // S4: 1-tile radius around target
    const chains = chainsOfDamnationCells(raid.room, { gx: 12, gy: 15 });
    expect(chains).toHaveLength(5);

    // S5: annulus outer 3, inner safe 1
    const soul = soulHarvestCells(raid.room, origin);
    expect(soul.some((c) => c.gx === 15 && c.gy === 15)).toBe(false);
    expect(soul.some((c) => c.gx === 16 && c.gy === 15)).toBe(false);
    expect(soul.some((c) => c.gx === 17 && c.gy === 15)).toBe(true);
    expect(soul.some((c) => c.gx === 18 && c.gy === 15)).toBe(true);

    // Ultimate: exact 7x7 mask
    const eclipse = eclipseOfTheDamnedCells(raid.room, origin);
    const expectedCount = ECLIPSE_MASK.join('').replace(/[^XB]/g, '').length;
    expect(eclipse).toHaveLength(expectedCount);
    const keys = new Set(eclipse.map(cellKey));
    // Boss center and corners are dangerous
    expect(keys.has(cellKey({ gx: 15, gy: 15 }))).toBe(true);
    expect(keys.has(cellKey({ gx: 12, gy: 12 }))).toBe(true);
    expect(keys.has(cellKey({ gx: 18, gy: 18 }))).toBe(true);
    // Orthogonal safe lanes (1 and 2 tiles away on cardinals) are safe!
    expect(keys.has(cellKey({ gx: 16, gy: 15 }))).toBe(false);
    expect(keys.has(cellKey({ gx: 17, gy: 15 }))).toBe(false);
    expect(keys.has(cellKey({ gx: 15, gy: 16 }))).toBe(false);
    expect(keys.has(cellKey({ gx: 15, gy: 14 }))).toBe(false);
    // Outer cardinal ends (3 tiles away) are dangerous
    expect(keys.has(cellKey({ gx: 18, gy: 15 }))).toBe(true);
    expect(keys.has(cellKey({ gx: 12, gy: 15 }))).toBe(true);
    expect(hasSafeEscapeTile(raid.room, origin, eclipse)).toBe(true);
  });

  it('applies Earthbreaker stun, Phantom Reap slow, Chains root, Soul Harvest heal cap, and Eclipse curse', () => {
    // Earthbreaker stun (750 ms)
    {
      const { raid, boss, heroes } = makeVharokRaid(101);
      boss.pos = cellCenter(15, 15);
      const target = heroes[0];
      target.stats.maxHp = 9999;
      target.hp = 9999;
      target.pos = cellCenter(16, 15);
      expect(startVharokSkill(raid.encounter, boss, 'earthbreaker', target)).toBe(true);
      for (let t = 0; t < VHAROK_SKILLS.earthbreaker.windupMs + 100; t += STEP_MS) {
        target.pos = cellCenter(16, 15);
        stepEncounter(raid.encounter, STEP_MS);
      }
      expect(target.stunUntilMs).toBeGreaterThan(raid.encounter.timeMs);
    }

    // Phantom Reap 25% slow for 2 s
    {
      const { raid, boss, heroes } = makeVharokRaid(102);
      boss.pos = cellCenter(15, 15);
      const target = heroes[0];
      target.stats.maxHp = 9999;
      target.hp = 9999;
      target.pos = cellCenter(18, 15);
      expect(startVharokSkill(raid.encounter, boss, 'phantom-reap', target)).toBe(true);
      for (let t = 0; t < VHAROK_SKILLS['phantom-reap'].windupMs + 100; t += STEP_MS) {
        target.pos = cellCenter(18, 15);
        stepEncounter(raid.encounter, STEP_MS);
      }
      expect(target.archerSlow?.factor).toBeCloseTo(0.75, 2);
      expect(target.archerSlow?.untilMs).toBeGreaterThan(raid.encounter.timeMs + 1500);
    }

    // Chains of Damnation 1.5 s root without displacement
    {
      const { raid, boss, heroes } = makeVharokRaid(103);
      boss.pos = cellCenter(15, 15);
      const target = heroes[0];
      target.stats.maxHp = 9999;
      target.hp = 9999;
      target.pos = cellCenter(12, 15);
      expect(startVharokSkill(raid.encounter, boss, 'chains-of-damnation', target)).toBe(true);
      for (let t = 0; t < VHAROK_SKILLS['chains-of-damnation'].windupMs + 100; t += STEP_MS) {
        target.pos = cellCenter(12, 15); // hold in zone until impact
        stepEncounter(raid.encounter, STEP_MS);
      }
      expect(target.rootUntilMs).toBeGreaterThan(raid.encounter.timeMs + 1000);
    }

    // Soul Harvest heals 0.5% max HP per unique hero hit (annulus only)
    {
      const { raid, boss, heroes } = makeVharokRaid(104);
      boss.pos = cellCenter(15, 15);
      boss.hp = boss.stats.maxHp - 2000;
      const beforeHp = boss.hp;
      // Place 2 heroes in annulus (dist 2), 1 hero inside safe inner radius (dist 0.5)
      heroes[0].pos = cellCenter(17, 15);
      heroes[1].pos = cellCenter(13, 15);
      heroes[2].pos = cellCenter(15, 15);
      for (const h of heroes) { h.stats.maxHp = 9999; h.hp = 9999; }
      expect(startVharokSkill(raid.encounter, boss, 'soul-harvest', heroes[0])).toBe(true);
      for (let t = 0; t < VHAROK_SKILLS['soul-harvest'].windupMs + 100; t += STEP_MS) {
        heroes[0].pos = cellCenter(17, 15);
        heroes[1].pos = cellCenter(13, 15);
        heroes[2].pos = cellCenter(15, 15);
        stepEncounter(raid.encounter, STEP_MS);
      }
      const impact = raid.encounter.events.find((e) => e.type === 'vharok-impact' && e.skillId === 'soul-harvest');
      expect(impact).toBeDefined();
      expect(boss.hp).toBeGreaterThan(beforeHp);
      // 2 unique heroes hit => 1.0% of maxHp (within cap of 2.5%)
      const expectedHeal = Math.round(boss.stats.maxHp * 0.01);
      expect(impact && impact.type === 'vharok-impact' ? impact.healed : 0).toBe(expectedHeal);
    }

    // Eclipse of the Damned applies 15% Curse for 4 s and leaves orthogonal safe lanes untouched
    {
      const { raid, boss, heroes } = makeVharokRaid(105);
      boss.pos = cellCenter(15, 15);
      const hitHero = heroes[0];
      const safeHero = heroes[1];
      hitHero.stats.maxHp = 9999; hitHero.hp = 9999;
      safeHero.stats.maxHp = 9999; safeHero.hp = 9999;
      expect(startVharokSkill(raid.encounter, boss, 'eclipse-of-the-damned', hitHero)).toBe(true);
      for (let t = 0; t < VHAROK_SKILLS['eclipse-of-the-damned'].windupMs + 100; t += STEP_MS) {
        hitHero.pos = cellCenter(18, 15); // outer cardinal X (dangerous)
        safeHero.pos = cellCenter(16, 15); // inner orthogonal lane . (safe!)
        stepEncounter(raid.encounter, STEP_MS);
      }
      expect(hitHero.discordDebuff?.reductionPct).toBe(VHAROK_TUNING.eclipseCurseReductionPct);
      expect(hitHero.hp).toBeLessThan(9999);
      expect(safeHero.discordDebuff).toBeFalsy();
      expect(safeHero.hp).toBe(9999);
    }
  });

  it('triggers Abyss Unbound once at <= 50% HP, boosts ATK/MATK by 15%, and cancels pending casts on death', () => {
    const { raid, boss, heroes } = makeVharokRaid(202);
    const baseAtk = boss.stats.damage;
    const baseMatk = boss.stats.magicAttack;
    for (const h of heroes) { h.stats.maxHp = 99999; h.hp = 99999; }

    // Drop Vharok below 50% HP
    boss.hp = Math.floor(boss.stats.maxHp * 0.48);
    stepBossRaid(raid, STEP_MS);
    expect(raid.bossPhase).toBe(2);
    expect(raid.vharok!.phaseTransitioned).toBe(true);
    expect(boss.stats.damage).toBe(Math.round(baseAtk * 1.15));
    expect(boss.stats.magicAttack).toBe(Math.round(baseMatk * 1.15));

    // Healing above 50% and dropping again must NOT re-trigger or stack stats
    boss.hp = Math.floor(boss.stats.maxHp * 0.6);
    stepBossRaid(raid, STEP_MS);
    boss.hp = Math.floor(boss.stats.maxHp * 0.45);
    stepBossRaid(raid, STEP_MS);
    expect(boss.stats.damage).toBe(Math.round(baseAtk * 1.15));
    expect(boss.stats.magicAttack).toBe(Math.round(baseMatk * 1.15));

    // Death during a windup must cancel pending damage
    boss.attack = null;
    const victim = heroes[0];
    victim.pos = cellCenter(16, 15);
    boss.pos = cellCenter(15, 15);
    expect(startVharokSkill(raid.encounter, boss, 'earthbreaker', victim)).toBe(true);
    const hpBefore = victim.hp;
    boss.hp = 0;
    boss.state = 'dead';
    for (let t = 0; t < VHAROK_SKILLS.earthbreaker.windupMs + 200; t += STEP_MS) {
      stepEncounter(raid.encounter, STEP_MS);
    }
    expect(victim.hp).toBe(hpBefore);
    expect(raid.encounter.events.some((e) => e.type === 'vharok-impact')).toBe(false);
  });
});
