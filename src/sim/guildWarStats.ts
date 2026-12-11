// Guild War battle log: per-troop damage and K/D/A for the player's team.
// Pure and Phaser-free. Feed it the encounter's event list; it consumes each event once.
import type { Encounter, EncounterEvent } from './encounter';

/**
 * Provisional: a troop earns an assist when it damaged the victim within this much
 * sim time before another player troop landed the killing blow.
 */
export const ASSIST_WINDOW_MS = 5000;

export interface TroopBattleStats {
  id: string;
  name: string;
  damage: number;
  kills: number;
  deaths: number;
  assists: number;
}

export interface GuildWarBattleStats {
  /** Player troops in roster order. */
  troops: TroopBattleStats[];
  /** Index of the next unconsumed encounter event. */
  consumed: number;
  /** victim id → (player troop id → last time it damaged the victim). */
  recentDamage: Map<string, Map<string, number>>;
  /** victim id → last damage source (any team). */
  lastHitBy: Map<string, string>;
}

const OBJECTIVE_IDS = new Set(['crystal-seal']);

/** Starts a fresh tally for the given player troops (call again when a new war starts). */
export function createBattleStats(troops: readonly { id: string; name: string }[]): GuildWarBattleStats {
  return {
    troops: troops.map((t) => ({ id: t.id, name: t.name, damage: 0, kills: 0, deaths: 0, assists: 0 })),
    consumed: 0,
    recentDamage: new Map(),
    lastHitBy: new Map(),
  };
}

/** Player troops are the hero-team actors present at war start, excluding the crystal seal. */
export function createBattleStatsForEncounter(enc: Encounter): GuildWarBattleStats {
  return createBattleStats(enc.actors.filter((a) => a.team === 'hero' && !OBJECTIVE_IDS.has(a.id)));
}

function recordDamage(s: GuildWarBattleStats, source: string, target: string, amount: number, t: number): void {
  s.lastHitBy.set(target, source);
  const troop = s.troops.find((x) => x.id === source);
  // Friendly fire never counts; the seal is an objective, so its damage counts toward dealt damage.
  if (!troop || s.troops.some((x) => x.id === target)) return;
  troop.damage += amount;
  if (amount <= 0) return;
  let by = s.recentDamage.get(target);
  if (!by) s.recentDamage.set(target, (by = new Map()));
  by.set(source, t);
}

function applyEvent(s: GuildWarBattleStats, ev: EncounterEvent): void {
  if (ev.type === 'hit') {
    recordDamage(s, ev.attacker, ev.target, ev.hpLost, ev.t);
  } else if (ev.type === 'bleed-tick') {
    recordDamage(s, ev.source, ev.target, ev.damage, ev.t);
  } else if (ev.type === 'death') {
    const victim = ev.actor;
    const recent = s.recentDamage.get(victim);
    const killerId = s.lastHitBy.get(victim);
    s.recentDamage.delete(victim);
    s.lastHitBy.delete(victim);
    const fallen = s.troops.find((x) => x.id === victim);
    if (fallen) {
      fallen.deaths++;
      return;
    }
    if (OBJECTIVE_IDS.has(victim)) return;
    const killer = killerId ? s.troops.find((x) => x.id === killerId) : undefined;
    if (!killer) return;
    killer.kills++;
    if (!recent) return;
    for (const [id, at] of recent) {
      if (id === killer.id || ev.t - at > ASSIST_WINDOW_MS) continue;
      const helper = s.troops.find((x) => x.id === id);
      if (helper) helper.assists++;
    }
  }
}

/** Consumes every encounter event not yet seen. Returns true when any tally changed. */
export function consumeBattleEvents(s: GuildWarBattleStats, events: readonly EncounterEvent[]): boolean {
  const before = s.consumed;
  for (; s.consumed < events.length; s.consumed++) applyEvent(s, events[s.consumed]);
  return s.consumed !== before;
}

/** Troops ranked by damage dealt, highest first; ties keep roster order. */
export function rankByDamage(s: GuildWarBattleStats): TroopBattleStats[] {
  return s.troops.map((t, i) => ({ t, i })).sort((a, b) => b.t.damage - a.t.damage || a.i - b.i).map((x) => x.t);
}

/** Troops ranked for K/D/A: most kills, then most assists, then fewest deaths; ties keep roster order. */
export function rankByKills(s: GuildWarBattleStats): TroopBattleStats[] {
  return s.troops.map((t, i) => ({ t, i }))
    .sort((a, b) => b.t.kills - a.t.kills || b.t.assists - a.t.assists || a.t.deaths - b.t.deaths || a.i - b.i)
    .map((x) => x.t);
}
