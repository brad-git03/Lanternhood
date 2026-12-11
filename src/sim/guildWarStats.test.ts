import { describe, expect, it } from 'vitest';
import type { EncounterEvent } from './encounter';
import { createGuildWar, startGuildWarFight, stepGuildWar } from './guildWar';
import {
  ASSIST_WINDOW_MS,
  consumeBattleEvents,
  createBattleStats,
  createBattleStatsForEncounter,
  rankByDamage,
  rankByKills,
} from './guildWarStats';
import { createProgression } from './progression';

const hit = (t: number, attacker: string, target: string, hpLost: number): EncounterEvent => ({
  t, type: 'hit', attackId: t, attacker, target, damage: hpLost, hpLost, hpAfter: 0, critical: false,
});
const tick = (t: number, source: string, target: string, damage: number): EncounterEvent => ({
  t, type: 'bleed-tick', source, target, damage, hpAfter: 0,
});
const death = (t: number, actor: string): EncounterEvent => ({ t, type: 'death', actor });

const party = () => createBattleStats([
  { id: 'warden', name: 'Warden' },
  { id: 'wizard', name: 'Wizard' },
  { id: 'priest', name: 'Priest' },
]);
const byId = (s: ReturnType<typeof party>, id: string) => s.troops.find((t) => t.id === id)!;

describe('guild war battle stats', () => {
  it('sums hpLost from hits and DoT ticks for player troops only', () => {
    const s = party();
    consumeBattleEvents(s, [
      hit(0, 'warden', 'enemy-a', 7),
      tick(100, 'warden', 'enemy-a', 2),
      hit(200, 'wizard', 'enemy-a', 5),
      hit(300, 'enemy-a', 'warden', 9),
      hit(400, 'warden', 'wizard', 3), // friendly fire never counts
    ]);
    expect(byId(s, 'warden').damage).toBe(9);
    expect(byId(s, 'wizard').damage).toBe(5);
    expect(byId(s, 'priest').damage).toBe(0);
  });

  it('consumes each event once across repeated calls', () => {
    const s = party();
    const events = [hit(0, 'warden', 'enemy-a', 7)];
    expect(consumeBattleEvents(s, events)).toBe(true);
    expect(consumeBattleEvents(s, events)).toBe(false);
    events.push(hit(10, 'warden', 'enemy-a', 4));
    consumeBattleEvents(s, events);
    expect(byId(s, 'warden').damage).toBe(11);
  });

  it('credits the killing blow, assists within the window, and deaths', () => {
    const s = party();
    consumeBattleEvents(s, [
      hit(0, 'priest', 'enemy-a', 3), // too old by the kill
      hit(1000, 'wizard', 'enemy-a', 5),
      hit(1000 + ASSIST_WINDOW_MS, 'warden', 'enemy-a', 7),
      death(1000 + ASSIST_WINDOW_MS, 'enemy-a'),
      hit(9000, 'enemy-b', 'priest', 40),
      death(9000, 'priest'),
    ]);
    expect(byId(s, 'warden')).toMatchObject({ kills: 1, deaths: 0, assists: 0 });
    expect(byId(s, 'wizard')).toMatchObject({ kills: 0, assists: 1 });
    expect(byId(s, 'priest')).toMatchObject({ kills: 0, deaths: 1, assists: 0 });
  });

  it('credits a DoT tick as the killing blow and resets damage memory after a death', () => {
    const s = party();
    consumeBattleEvents(s, [
      hit(0, 'wizard', 'enemy-a', 5),
      tick(500, 'warden', 'enemy-a', 2),
      death(500, 'enemy-a'),
      // Respawned enemy: earlier contributions no longer count.
      hit(8000, 'priest', 'enemy-a', 4),
      death(8000, 'enemy-a'),
    ]);
    expect(byId(s, 'warden')).toMatchObject({ kills: 1, assists: 0 });
    expect(byId(s, 'wizard')).toMatchObject({ kills: 0, assists: 1 });
    expect(byId(s, 'priest')).toMatchObject({ kills: 1, assists: 0 });
  });

  it('gives no kill or assists when an enemy finishes off its own side or the seal falls', () => {
    const s = party();
    consumeBattleEvents(s, [
      hit(0, 'warden', 'enemy-a', 5),
      hit(100, 'enemy-b', 'enemy-a', 5),
      death(100, 'enemy-a'),
      hit(200, 'wizard', 'crystal-seal', 30),
      death(200, 'crystal-seal'),
    ]);
    expect(s.troops.every((t) => t.kills === 0 && t.assists === 0)).toBe(true);
    expect(byId(s, 'wizard').damage).toBe(30);
  });

  it('ranks by damage, highest first, ties in roster order', () => {
    const s = party();
    consumeBattleEvents(s, [hit(0, 'priest', 'x', 9), hit(0, 'wizard', 'x', 4), hit(0, 'warden', 'x', 4)]);
    expect(rankByDamage(s).map((t) => t.id)).toEqual(['priest', 'warden', 'wizard']);
  });

  it('ranks K/D/A by kills, then assists, then fewest deaths', () => {
    const s = party();
    Object.assign(byId(s, 'warden'), { kills: 1, assists: 0, deaths: 0 });
    Object.assign(byId(s, 'wizard'), { kills: 2, assists: 0, deaths: 3 });
    Object.assign(byId(s, 'priest'), { kills: 1, assists: 2, deaths: 0 });
    expect(rankByKills(s).map((t) => t.id)).toEqual(['wizard', 'priest', 'warden']);
    Object.assign(byId(s, 'priest'), { assists: 0, deaths: 1 });
    expect(rankByKills(s).map((t) => t.id)).toEqual(['wizard', 'warden', 'priest']);
  });

  it('tracks a real war: only player troops, totals match the hero hit events', () => {
    const war = createGuildWar(1, createProgression(), { seed: 42 });
    const s = createBattleStatsForEncounter(war.encounter);
    expect(s.troops.length).toBeGreaterThan(0);
    expect(s.troops.some((t) => t.id === 'crystal-seal')).toBe(false);
    startGuildWarFight(war);
    for (let i = 0; i < 60 * 40; i++) {
      stepGuildWar(war);
      consumeBattleEvents(s, war.encounter.events);
    }
    const ids = new Set(s.troops.map((t) => t.id));
    const expected = war.encounter.events.reduce((sum, ev) =>
      ev.type === 'hit' && ids.has(ev.attacker) && !ids.has(ev.target) ? sum + ev.hpLost
        : ev.type === 'bleed-tick' && ids.has(ev.source) && !ids.has(ev.target) ? sum + ev.damage : sum, 0);
    expect(s.troops.reduce((sum, t) => sum + t.damage, 0)).toBe(expected);
    expect(expected).toBeGreaterThan(0);
  }, 20_000);
});
