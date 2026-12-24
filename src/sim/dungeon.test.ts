import { describe, expect, it } from 'vitest';
import { clipLengthMs } from './clips';
import {
  cryptCleared, cryptFloorStatus, cryptKillXpReward, DIFFICULTIES, formatLabel, highestUnlocked, isUnlocked, LEVELS, levelSetup, levelStatus, LOBBY_SETUP, splitHp, waveLabel,
} from './dungeon';
import { MONSTERS } from './monsters';
import { cryptRewardTable, rollCryptLoot } from './dungeonRewards';
import { createEncounter, stepEncounter, troopHealth, type Encounter, type EncounterEvent } from './encounter';
import { isFloor, CRYPT_ROOM, cellOf } from './room';
import { claimDungeonClear, claimLevelClear, createProgression, normalizeProgression } from './progression';
import { deriveStats, PRIEST_TROOP, WARDEN_TROOP, WIZARD_TROOP } from './troops';

const ofType = <T extends EncounterEvent['type']>(enc: Encounter, type: T) =>
  enc.events.filter((e): e is Extract<EncounterEvent, { type: T }> => e.type === type);
const crypt = (enc: Encounter) => enc.actors.filter((a) => a.team === 'crypt');
const ok = <T extends { ok: boolean }>(r: T) => {
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r as Extract<T, { ok: true }>;
};

describe('level catalog', () => {
  it('has ten three-wave floors per difficulty, ending with the Sovereign', () => {
    expect(LEVELS.map((l) => l.level)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const l of LEVELS.slice(0, 9)) {
      expect(l.format).toBe('waves');
      expect(formatLabel(l)).toBe('2 waves + mini-boss');
    }
    for (const difficulty of DIFFICULTIES) {
      for (const floor of LEVELS) expect(levelSetup(floor.level, difficulty).waves).toHaveLength(3);
    }
    const mvp = levelSetup(10).waves!;
    expect(mvp[2]).toHaveLength(1);
    expect(mvp[2][0]).toMatchObject({ name: 'The Crypt Sovereign', boss: 'mvp', stats: { maxHp: 480 } });
  });

  it('raises offense and both defenses at each difficulty, including on bosses', () => {
    const spawns = DIFFICULTIES.map((difficulty) => levelSetup(10, difficulty).waves!.flat());
    for (let i = 0; i < spawns[0].length; i++) {
      for (const stat of ['maxHp', 'damage', 'def', 'mdef', 'hit'] as const) {
        expect(spawns[1][i].stats![stat]!).toBeGreaterThan(spawns[0][i].stats![stat]!);
        expect(spawns[2][i].stats![stat]!).toBeGreaterThan(spawns[1][i].stats![stat]!);
      }
    }
  });

  it('matches the group HP targets and splits them across each group', () => {
    expect(splitHp(['skeleton', 'slime'], 36).reduce((a, b) => a + b, 0)).toBe(36);
    const l2 = levelSetup(2).waves!;
    expect(l2[0].map((e) => e.stats!.maxHp).reduce((a, b) => a! + b!, 0)).toBe(30);
    expect(l2[1].map((e) => e.kind)).toEqual(['skeleton', 'slime']);
    expect(l2[2][0]).toMatchObject({ name: 'Skeleton Guard', boss: 'mini', stats: { maxHp: 40 } });
    const l9 = levelSetup(9).waves!;
    expect(l9[1].map((e) => e.stats!.maxHp!).reduce((a, b) => a + b, 0)).toBe(146);
  });

  it('spawns every group on reachable floor cells with unique ids', () => {
    for (const l of LEVELS) {
      const ids = new Set<string>();
      for (const wave of levelSetup(l.level).waves!) for (const e of wave) {
        expect(isFloor(CRYPT_ROOM, cellOf(e.pos))).toBe(true);
        expect(CRYPT_ROOM.mining.blocked.some((b) => b.gx === cellOf(e.pos).gx && b.gy === cellOf(e.pos).gy)).toBe(false);
        expect(ids.has(e.id)).toBe(false);
        ids.add(e.id);
      }
    }
  });

  it('labels waves for the HUD', () => {
    const l1 = LEVELS[0];
    expect([0, 1, 2].map((i) => waveLabel(l1, i))).toEqual(['Wave 1 of 3', 'Wave 2 of 3', 'Wave 3 of 3 · Mini-boss']);
    expect(waveLabel(LEVELS[9], 2)).toBe('Wave 3 of 3 · Sovereign');
  });
});

describe('unlocks', () => {
  it('a fresh save has Level 1 available and 2–10 locked', () => {
    const h = createProgression().cryptHighestCleared;
    expect(levelStatus(1, h)).toBe('available');
    for (let l = 2; l <= 10; l++) expect(levelStatus(l, h)).toBe('locked');
    expect(highestUnlocked(h)).toBe(1);
  });

  it('older saves start at zero clears and keep the rest', () => {
    const p = normalizeProgression({ marks: 50, claimedRuns: ['r1'], materials: { cyanCrystal: 2, purpleCrystal: 1 }, level: 3 });
    expect(p).toMatchObject({ cryptHighestCleared: 0, marks: 50, level: 3, claimedRuns: ['r1'], materials: { cyanCrystal: 2 } });
  });

  it('a clear credits 10 Marks, the claim and the unlock together, once per run', () => {
    const p1 = ok(claimLevelClear(createProgression(), 'run-a', 1));
    expect(p1.state).toMatchObject({ marks: 10, cryptHighestCleared: 1, claimedRuns: ['run-a'] });
    expect(p1.unlocked).toBe(2);
    expect(levelStatus(1, 1)).toBe('cleared');
    expect(isUnlocked(2, 1)).toBe(true);
    expect(claimLevelClear(p1.state, 'run-a', 1)).toEqual({ ok: false, reason: 'already-claimed' });
    // A new successful run of a cleared level earns Marks again but never rolls back unlocks.
    const p2 = ok(claimLevelClear({ ...p1.state, cryptHighestCleared: 4 }, 'run-b', 1));
    expect(p2.state).toMatchObject({ marks: 20, cryptHighestCleared: 4 });
    expect(claimLevelClear(createProgression(), 'run-c', 3)).toEqual({ ok: false, reason: 'locked' });
  });

  it('clearing Level 10 records The Crypt as cleared', () => {
    const p = ok(claimLevelClear({ ...createProgression(), cryptHighestCleared: 9 }, 'run-z', 10));
    expect(cryptCleared(p.state.cryptHighestCleared)).toBe(true);
    expect(p.unlocked).toBeNull();
  });

  it('migrates Normal progress and opens each new tier only after the preceding floor 10', () => {
    const legacy = normalizeProgression({ cryptHighestCleared: 10 });
    const loot = { marks: 10, items: { cyanCrystal: 2, 'crypt-warden-seal': 1 } };
    expect(cryptFloorStatus(legacy, 'Hard', 1)).toBe('available');
    expect(cryptFloorStatus(legacy, 'Nightmare', 1)).toBe('locked');
    expect(claimDungeonClear(legacy, 'skip', 'Hard', 2, loot)).toMatchObject({ reason: 'locked' });
    const hard = ok(claimDungeonClear(legacy, 'hard', 'Hard', 1, loot)).state;
    expect(hard).toMatchObject({
      cryptHighestCleared: 10, cryptHardCleared: 1, marks: 10, claimedRuns: ['hard'],
      materials: { cyanCrystal: 2 }, items: { 'crypt-warden-seal': 1 },
    });
    const reloaded = normalizeProgression(hard);
    expect(claimDungeonClear(reloaded, 'hard', 'Hard', 1, loot)).toMatchObject({ reason: 'already-claimed' });
    const victory = ok(claimDungeonClear({ ...reloaded, cryptHardCleared: 9 }, 'hard-boss', 'Hard', 10, loot)).state;
    expect(cryptFloorStatus(victory, 'Nightmare', 1)).toBe('available');
  });

  it('shows and independently rolls tier-specific drop percentages once per item', () => {
    const hard = cryptRewardTable('Hard', 10);
    expect(hard.drops.filter((drop) => drop.id === 'crypt-warden-seal')).toMatchObject([{ percent: 12 }]);
    expect(hard.drops.some((drop) => drop.id === 'sovereign-echo')).toBe(false);
    expect(cryptRewardTable('Nightmare', 10).drops.some((drop) => drop.id === 'crypt-warden-seal')).toBe(false);
    const samples = Array.from({ length: 500 }, (_, i) => rollCryptLoot('Hard', 10, `hard-${i}`));
    expect(samples.every((loot) => loot.marks === 10 && loot.items.cyanCrystal === 2)).toBe(true);
    expect(samples.some((loot) => loot.items.purpleCrystal && loot.items['crypt-warden-seal'])).toBe(true);
    expect(samples.some((loot) => !loot.items.purpleCrystal && loot.items['crypt-warden-seal'])).toBe(true);
    expect(rollCryptLoot('Hard', 10, 'hard-7')).toEqual(samples[7]);
  });
});

describe('waves', () => {
  it('advances only after the last death animation, carrying party HP and fallen troops', () => {
    const enc = createEncounter(levelSetup(2), { seed: 3 });
    while (!ofType(enc, 'wave-cleared').length) stepEncounter(enc);
    const cleared = ofType(enc, 'wave-cleared')[0];
    const party = enc.actors.filter((a) => a.team === 'hero').map((a) => ({ id: a.id, hp: a.hp, fallen: a.state === 'dead' }));
    const eventsBeforeTransition = enc.events.length;
    while (!ofType(enc, 'wave-start').length) stepEncounter(enc);
    const start = ofType(enc, 'wave-start')[0];
    const longestDeath = Math.max(...crypt(enc).filter((a) => a.id.startsWith('w1-')).map((a) => clipLengthMs(a.anim.clips.death)));
    expect(start.t - cleared.t).toBeGreaterThanOrEqual(longestDeath - 20);
    // Pending heals may land while the death animation finishes. The wave change itself preserves HP.
    const transitionEvents = enc.events.slice(eventsBeforeTransition);
    for (const member of party) {
      const healing = transitionEvents.reduce((total, event) =>
        event.type === 'heal' && event.target === member.id ? total + event.amount : total, 0);
      const actor = enc.actors.find((a) => a.id === member.id)!;
      expect(actor.hp).toBe(member.hp + healing);
      expect(actor.state === 'dead').toBe(member.fallen);
    }
    expect(enc.waveIndex).toBe(1);
    expect(enc.winner).toBeNull();
    expect(enc.projectiles).toHaveLength(0);
    expect(enc.actors.filter((a) => a.team === 'hero').every((a) => a.attack === null)).toBe(true);
  });

  it('a base party clears Level 1 through the mini-boss and only then wins', () => {
    const enc = createEncounter(levelSetup(1), { seed: 11 });
    while (!enc.winner && enc.timeMs < 300_000) stepEncounter(enc);
    expect(enc.winner).toBe('hero');
    expect(ofType(enc, 'wave-start').map((e) => e.wave)).toEqual([1, 2]);
    expect(ofType(enc, 'outcome')).toHaveLength(1);
    expect(crypt(enc).find((a) => a.boss === 'mini')).toMatchObject({ name: 'Skeleton Guard', state: 'dead' });
  });

  it('a party wipe ends the expedition at any wave', () => {
    const enc = createEncounter(levelSetup(9), { seed: 5 });
    while (!enc.winner && enc.timeMs < 300_000) stepEncounter(enc);
    expect(enc.winner).toBe('crypt');
    expect(troopHealth(enc).hp).toBe(0);
  });

  it('keeps the Sovereign for the final wave on floor 10', () => {
    const attrs = { str: 25, agi: 0, vit: 25, dex: 0, int: 25, luk: 0 };
    const enc = createEncounter(levelSetup(10), {
      seed: 1,
      heroStats: deriveStats(WARDEN_TROOP, attrs),
      troopStats: { wizard: deriveStats(WIZARD_TROOP, attrs), priest: deriveStats(PRIEST_TROOP, attrs) },
    });
    expect(crypt(enc)).toHaveLength(2);
    expect(crypt(enc).some((actor) => actor.boss === 'mvp')).toBe(false);
    while (!enc.winner && enc.timeMs < 300_000) stepEncounter(enc);
    expect(enc.winner).toBe('hero');
    expect(crypt(enc).find((actor) => actor.boss === 'mvp')).toMatchObject({ state: 'dead' });
    expect(ofType(enc, 'wave-start').map((event) => event.wave)).toEqual([1, 2]);
  });

  it('is deterministic for the same seed', () => {
    const run = () => {
      const enc = createEncounter(levelSetup(3), { seed: 99 });
      while (!enc.winner && enc.timeMs < 300_000) stepEncounter(enc);
      return enc.events;
    };
    expect(run()).toEqual(run());
  });

  it('the lobby is a quiet room with the party and no outcome', () => {
    const enc = createEncounter(LOBBY_SETUP);
    for (let i = 0; i < 600; i++) stepEncounter(enc);
    expect(enc.winner).toBeNull();
    expect(crypt(enc)).toHaveLength(0);
    expect(troopHealth(enc).deployed).toBe(3);
  });

  it('scales Crypt kill EXP from monsters.config.json by floor, boss tier, and difficulty', () => {
    for (const def of Object.values(MONSTERS)) {
      expect(def.exp).toBeGreaterThan(0);
      expect(Number.isInteger(def.exp)).toBe(true);
    }
    const skelExp = MONSTERS.skeleton.exp;
    expect(cryptKillXpReward('skeleton', 1, null, 'Normal')).toBe(skelExp);
    expect(cryptKillXpReward('skeleton', 5, null, 'Normal')).toBe(Math.round(skelExp * (1 + 0.35 * 4)));
    expect(cryptKillXpReward('skeleton', 1, 'mini', 'Normal')).toBe(Math.round(skelExp * 2.5));
    expect(cryptKillXpReward('zombie', 10, 'mvp', 'Normal')).toBe(
      Math.round(MONSTERS.zombie.exp * (1 + 0.35 * 9) * 4),
    );
    expect(cryptKillXpReward('skeleton', 1, null, 'Hard')).toBe(Math.round(skelExp * 1.65));
    expect(cryptKillXpReward('skeleton', 1, null, 'Nightmare')).toBe(Math.round(skelExp * 2.55));
  });
});
