import { describe, expect, it } from 'vitest';
import {
  buildBossRaidReward,
  buildBossSpoilsReveal,
  collectBossRaidDrop,
  createBossRaid,
  openBossReliquary,
  RAID_BOSSES,
  RELIQUARY_CRACK_MS,
  RELIQUARY_OPEN_MS,
  startBossRaidFight,
  stepBossRaid,
  swapRaidPartySlots,
  toggleRaidPartyMember,
} from './bossRaid';
import { BOSS_ARENA_SIZE, generateBossArena, type RaidBiome } from './bossRaidArena';
import { STEP_MS } from './encounter';
import { resolvePose } from './animation';
import { claimBossRaidReward, createProgression } from './progression';
import { cellKey } from './room';

describe('bossRaidArena', () => {
  const biomes: RaidBiome[] = ['fields', 'steppe', 'mirewood', 'frostveil', 'forest'];

  it.each(biomes)('generates a valid 30x30 arena for %s with clear spawn slots', (biome) => {
    const a1 = generateBossArena(biome, 12345);
    const a2 = generateBossArena(biome, 12345);
    expect(a1.size).toBe(BOSS_ARENA_SIZE);
    expect(a1.tiles.length).toBe(BOSS_ARENA_SIZE * BOSS_ARENA_SIZE);
    expect(a1.props.size).toBe(a2.props.size);
    expect(a1.lootCells.length).toBeGreaterThan(40);

    const wallKeys = new Set(a1.grid.walls.map(cellKey));
    for (const slot of a1.troopSlots) {
      expect(wallKeys.has(cellKey(slot))).toBe(false);
    }
    expect(wallKeys.has(cellKey(a1.bossSpawn))).toBe(false);
  });
});

describe('bossRaid simulation', () => {
  it('supports pre-fight slot swaps and member toggling before start', () => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard', 'priest'];
    const raid = createBossRaid('two-headed-serpent', p, { seed: 42, runId: 'test-raid-1' });
    expect(raid.phase).toBe('preparing');
    expect(raid.partyOrder).toEqual(['warden', 'wizard', 'priest']);

    expect(swapRaidPartySlots(raid, 0, 2)).toBe(true);
    expect(raid.partyOrder).toEqual(['priest', 'wizard', 'warden']);

    expect(toggleRaidPartyMember(raid, 'priest')).toBe(true);
    expect(raid.partyOrder).toEqual(['wizard', 'warden']);

    expect(startBossRaidFight(raid)).toBe(true);
    expect(raid.phase).toBe('fighting');
    expect(swapRaidPartySlots(raid, 0, 1)).toBe(false);
  });

  it('transitions through phase 2, telegraphed AoE, 6-10 item shower, and victory', () => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard', 'priest'];
    // Stat boost so the 3-hero squad clears the Serpent while spanning Phase 1, Phase 2, and AoE windups
    const boost = { str: 20, agi: 12, vit: 30, dex: 12, int: 20, luk: 10 };
    for (const id of ['warden', 'wizard', 'priest']) {
      p.troopProgress[id] = { ...p.troopProgress[id], attributes: { ...boost } };
    }
    const raid = createBossRaid('two-headed-serpent', p, { seed: 77, runId: 'test-raid-2' });
    const basilisk = raid.encounter.actors.find((actor) => actor.monster === 'two-headed-serpent')!;
    // Exercise the arena state machine independently of live raid difficulty.
    basilisk.stats = { ...basilisk.stats, maxHp: 1600, damage: 14 };
    basilisk.hp = basilisk.stats.maxHp;
    startBossRaidFight(raid);

    let sawPhase2 = false;
    let sawAoe = false;
    for (let i = 0; i < 60 * 60 && raid.phase === 'fighting'; i++) {
      stepBossRaid(raid, STEP_MS);
      if (raid.bossPhase === 2) sawPhase2 = true;
      if (raid.activeAoes.length > 0) sawAoe = true;
    }

    expect(sawPhase2).toBe(true);
    expect(sawAoe).toBe(true);
    expect(raid.phase).toBe('shower');
    expect(raid.drops.length).toBeGreaterThanOrEqual(6);
    expect(raid.drops.length).toBeLessThanOrEqual(10);

    // Early tap collects one drop
    expect(collectBossRaidDrop(raid, raid.drops[0].dropId)).toBe(true);
    expect(raid.drops[0].collected).toBe(true);

    // Auto-collect completes after shower timer
    for (let i = 0; i < 60 * 4 && raid.phase === 'shower'; i++) {
      stepBossRaid(raid, STEP_MS);
    }
    expect(raid.phase).toBe('victory');
    expect(raid.drops.every((d) => d.collected)).toBe(true);

    const reward = buildBossRaidReward(raid);
    expect(reward.marks).toBeGreaterThan(0);

    const claimed1 = claimBossRaidReward(p, raid.runId, reward);
    expect(claimed1.ok).toBe(true);
    if (claimed1.ok) {
      expect(claimed1.state.marks).toBe(p.marks + reward.marks);
      const dup = claimBossRaidReward(claimed1.state, raid.runId, reward);
      expect(dup.ok).toBe(false);
    }
  });

  it('cycles Regent strikes without changing their impact clock', () => {
    const raid = createBossRaid('hollow-regent', createProgression(), { seed: 77 });
    startBossRaidFight(raid);
    const boss = raid.encounter.actors.find(a => a.monster === 'hollow-regent')!;
    raid.aoeCooldownMs = 60_000;
    for (const actor of raid.encounter.actors) {
      actor.pos = { gx: actor === boss ? 15.5 : 16.5, gy: 15.5 };
      if (actor !== boss) actor.stunUntilMs = 60_000;
      actor.hp = actor.stats.maxHp = 100_000;
    }
    const seen = new Set<number>();
    const strikes = [];
    for (let i = 0; i < 1200 && strikes.length < 4; i++) {
      stepBossRaid(raid);
      const atk = boss.attack;
      if (!atk || seen.has(atk.id) || atk.elapsedMs < atk.impactMs) continue;
      seen.add(atk.id);
      const pose = resolvePose(boss);
      strikes.push([pose.regentAction ?? pose.action, pose.index, atk.impactClipMs]);
    }
    expect(strikes).toEqual([
      ['attack', 4, 370], ['attack-thrust', 3, 370], ['attack-slam', 4, 370], ['attack', 4, 370],
    ]);
  });

  it('warns a 5 × 5 patch, pulls and spins troops, then resolves five ticks and a defended collapse', () => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard', 'priest', 'brawler'];
    p.skillLevels = { 'warden-lantern-guard': 1, 'priest-sanctuary': 1 };
    const raid = createBossRaid('hollow-regent', p, { seed: 77 });
    raid.room.walls = [];
    const enc = raid.encounter;
    const boss = enc.actors.find((a) => a.monster === 'hollow-regent')!;
    boss.stats = { ...boss.stats, damage: 36 };
    const [warden, wizard, brawler] = ['warden', 'wizard', 'brawler']
      .map((id) => enc.actors.find((a) => a.id === id)!);
    for (const actor of enc.actors) {
      actor.cooldownMs = 20_000;
      actor.stats = { ...actor.stats, maxHp: 1000, moveSpeed: 0 };
      actor.hp = actor.team === 'hero' ? 550 : 1000;
      actor.pos = actor === boss ? { gx: 20.5, gy: 20.5 } : { gx: 12.5, gy: 12.5 };
      if (actor.team === 'hero') actor.stunUntilMs = 1550;
    }
    expect(raid.aoeCooldownMs).toBe(12_000);
    raid.aoeCooldownMs = STEP_MS;
    startBossRaidFight(raid);
    stepBossRaid(raid);
    expect(raid.activeAoes).toHaveLength(0);
    const field = enc.voidSingularity!;
    expect(field.center).toEqual({ gx: 12.5, gy: 12.5 });
    const mark = enc.events.find((event) => event.type === 'void-singularity-windup');
    expect(mark?.cells).toHaveLength(25);
    expect(mark?.cells.map(cellKey)).toContain('10,10');
    expect(mark?.cells.map(cellKey)).toContain('14,14');
    expect(resolvePose(boss)).toMatchObject({ regentCast: true, index: 0 });
    warden.pos = { gx: 14.9, gy: 14.9 };
    wizard.pos = { gx: 10.1, gy: 12.5 };
    brawler.pos = { gx: 15.5, gy: 12.5 };
    const start = { ...warden.pos };
    const outside = { ...brawler.pos };
    const range = () => Math.hypot(warden.pos.gx - 12.5, warden.pos.gy - 12.5);
    for (let i = 0; i < 89; i++) stepBossRaid(raid);
    expect(warden.pos).toEqual(start);
    expect(resolvePose(boss)).toMatchObject({ regentCast: true, index: 3 });
    expect(enc.events.some((event) => event.type === 'void-singularity-open')).toBe(false);
    stepBossRaid(raid);
    expect(enc.events.find((event) => event.type === 'void-singularity-open')?.t).toBeCloseTo(field.startedAt + 1500);
    expect(resolvePose(boss)).toMatchObject({ regentCast: true, index: 4 });
    const facings = new Set<string>();
    for (let i = 0; i < 155; i++) {
      stepBossRaid(raid);
      facings.add(warden.facing);
      if (i === 29) {
        expect(range()).toBeLessThan(3);
        expect(warden.pos.gx - 12.5).not.toBeCloseTo(warden.pos.gy - 12.5);
      }
    }
    expect([...facings]).toEqual(['se', 'sw', 'nw', 'ne']);
    expect(range()).toBeLessThanOrEqual(0.35);
    expect(brawler.pos).toEqual(outside);
    expect(enc.events.filter((e) => e.type === 'hit' && e.skillId === 'void-singularity-tick' && e.target === warden.id))
      .toHaveLength(5);
    expect(enc.events.some((e) => e.type === 'skill-cast' && e.skillId === 'warden-lantern-guard')).toBe(false);
    stepBossRaid(raid);
    expect(enc.voidSingularity).toBeUndefined();
    expect(enc.events.find((event) => event.type === 'void-singularity-collapse')?.t).toBeCloseTo(field.startedAt + 4100);
    const burst = enc.events.filter((e) => e.type === 'hit' && e.skillId === 'void-singularity');
    expect(burst.map((e) => e.type === 'hit' && e.target)).toEqual(['warden', 'wizard', 'priest']);
    expect(burst[0]).toMatchObject({ damage: Math.round(58 * 0.7), element: 'ghost', critical: false });
    expect(enc.events.some((e) => e.type === 'skill-cast' && e.skillId === 'warden-lantern-guard')).toBe(true);
    expect(enc.events.some((e) => e.type === 'sanctuary-field')).toBe(true);
    expect(warden.stunUntilMs).toBeCloseTo(enc.timeMs + 600);
  });

  it('shortens the Hollow Regent cooldown in phase two and cancels a windup on defeat', () => {
    const p = createProgression();
    const raid = createBossRaid('hollow-regent', p, { seed: 77 });
    raid.room.walls = [];
    const boss = raid.encounter.actors.find((a) => a.monster === 'hollow-regent')!;
    boss.hp = 450;
    raid.aoeCooldownMs = 3000 + STEP_MS;
    startBossRaidFight(raid);
    stepBossRaid(raid);
    expect(raid.bossPhase).toBe(2);
    expect(raid.aoeCooldownMs).toBe(9000);
    expect(raid.encounter.voidSingularity).toBeDefined();
    boss.hp = 0;
    boss.state = 'dead';
    stepBossRaid(raid);
    expect(raid.encounter.voidSingularity).toBeUndefined();
    expect(raid.encounter.events.some((event) => event.type === 'void-singularity-open')).toBe(false);
    expect(raid.phase).toBe('shower');
  });

  it('registers all 7 raid bosses including vaelthorn, hollow-regent, and abyssal-reaper', () => {
    expect(RAID_BOSSES.map((b) => b.id)).toEqual([
      'two-headed-serpent',
      'vaelthorn',
      'kharok',
      'mycelion',
      'skarr',
      'hollow-regent',
      'abyssal-reaper',
    ]);
    const vaelthornRaid = createBossRaid('vaelthorn', createProgression(), { seed: 42 });
    expect(vaelthornRaid.encounter.actors.some((a) => a.monster === 'vaelthorn' && a.boss === 'mvp')).toBe(true);
  });

  it('opens the Boss Reliquary on tap and builds deterministic Spoils Reveal cards', () => {
    const p = createProgression();
    const raid = createBossRaid('hollow-regent', p, { seed: 99, runId: 'reliquary-test-1' });
    startBossRaidFight(raid);
    const boss = raid.encounter.actors.find((a) => a.monster === 'hollow-regent')!;
    boss.hp = 0;
    boss.state = 'dead';
    stepBossRaid(raid);

    expect(raid.phase).toBe('shower');
    expect(raid.reliquaryPhase).toBe('drop');
    expect(openBossReliquary(raid)).toBe(true);
    expect(raid.reliquaryPhase).toBe('crack');

    const steps = Math.ceil((RELIQUARY_CRACK_MS + RELIQUARY_OPEN_MS) / STEP_MS) + 2;
    for (let i = 0; i < steps && raid.phase === 'shower'; i++) {
      stepBossRaid(raid, STEP_MS);
    }
    expect(raid.phase).toBe('victory');

    const spoilsA = buildBossSpoilsReveal(raid, { id: 'hollow-regent', name: 'Hollow Regent', isNew: true });
    const spoilsB = buildBossSpoilsReveal(raid, { id: 'hollow-regent', name: 'Hollow Regent', isNew: true });
    expect(spoilsA).toEqual(spoilsB);
    expect(spoilsA.bounty.marks).toBe(raid.bossDef.marksReward);
    expect(spoilsA.cards.length).toBeGreaterThanOrEqual(2);
    expect(spoilsA.cards.length).toBeLessThanOrEqual(5);
    expect(spoilsA.highestRarity).toBe('mythic');
    expect(spoilsA.cards[spoilsA.cards.length - 1]).toMatchObject({
      isMonsterCard: true,
      rarity: 'mythic',
      badge: 'NEW',
    });
  });
});
