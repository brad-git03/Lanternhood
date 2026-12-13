import { describe, expect, it } from 'vitest';
import { computeAdminAnalytics, playersToAccountsCsv } from './analytics';
import { buildDemoDataset } from './demoData';
import { computeFeatureReadiness, countConfigChanges } from './liveConfigTab';
import { DEFAULT_DEV_CONFIG } from '../sim/devConfig';
import { FEATURE_GATE_BY_ID } from '../sim/featureGates';
import type { AdminPlayerRecord } from './types';

function makePlayer(overrides: Partial<AdminPlayerRecord> = {}): AdminPlayerRecord {
  return {
    userId: 'u-1',
    email: 'player1@example.com',
    username: 'player1',
    emailConfirmedAt: '2026-12-10T00:00:00.000Z',
    createdAt: '2026-12-10T00:00:00.000Z',
    lastSignInAt: '2026-12-13T00:00:00.000Z',
    termsVersion: '2026-12-13',
    termsAcceptedAt: '2026-12-10T00:00:00.000Z',
    isAdmin: false,
    hasSave: true,
    saveUpdatedAt: '2026-12-13T00:00:00.000Z',
    playerName: 'PlayerOne',
    playerUid: '123456',
    onboarded: true,
    starterHeroId: 'warden',
    level: 10,
    xp: 40,
    marks: 250,
    adventurerRank: 4,
    adventurerRankXp: 400,
    journalChapter: 4,
    cryptHighestCleared: 5,
    guildWarRank: 2,
    guildWarTrophies: 80,
    claimedRunsCount: 12,
    activeParty: ['warden', 'wizard', 'priest'],
    materials: { cyanCrystal: 40, purpleCrystal: 20 },
    gacha: { summons: 15, shards: 20, pity: 5, skinPity: 3 },
    ...overrides,
  };
}

describe('computeAdminAnalytics', () => {
  it('handles an empty player list safely', () => {
    const analytics = computeAdminAnalytics([], Date.parse('2026-12-13T12:00:00.000Z'));
    expect(analytics.kpis.totalAccounts).toBe(0);
    expect(analytics.kpis.verifiedPct).toBe(0);
    expect(analytics.signupsByDay).toHaveLength(14);
    expect(analytics.adventurerRankDistribution).toHaveLength(9);
    expect(analytics.progressionFunnel[0].count).toBe(0);
  });

  it('computes KPIs, distributions, funnel, economy, and cohorts accurately', () => {
    const nowMs = Date.parse('2026-12-13T12:00:00.000Z');
    const players: AdminPlayerRecord[] = [
      makePlayer({
        userId: 'u-1',
        adventurerRank: 9,
        level: 25,
        journalChapter: 7,
        cryptHighestCleared: 10,
        marks: 1200,
        starterHeroId: 'warden',
        activeParty: ['warden', 'wizard', 'priest'],
      }),
      makePlayer({
        userId: 'u-2',
        emailConfirmedAt: null,
        hasSave: false,
        onboarded: false,
        saveUpdatedAt: null,
        lastSignInAt: null,
        createdAt: '2026-12-12T12:00:00.000Z',
        starterHeroId: null,
        activeParty: [],
        marks: 0,
      }),
      makePlayer({
        userId: 'u-3',
        adventurerRank: 3,
        level: 6,
        journalChapter: 2,
        cryptHighestCleared: 1,
        marks: 150,
        starterHeroId: 'wizard',
        activeParty: ['wizard', 'warden'],
        saveUpdatedAt: '2026-12-01T12:00:00.000Z',
        lastSignInAt: '2026-12-01T12:00:00.000Z',
      }),
    ];

    const res = computeAdminAnalytics(players, nowMs);
    expect(res.kpis.totalAccounts).toBe(3);
    expect(res.kpis.verifiedAccounts).toBe(2);
    expect(res.kpis.cloudSavesCount).toBe(2);
    expect(res.kpis.onboardedCount).toBe(2);
    expect(res.kpis.cryptL10Clears).toBe(1);
    expect(res.kpis.avgAdventurerRank).toBe(6);
    expect(res.kpis.active24h).toBe(2); // u-1 (today) + u-2 (created 24h ago)
    expect(res.kpis.active30d).toBe(3);

    expect(res.adventurerRankDistribution[8].count).toBe(1); // Rank 9
    expect(res.adventurerRankDistribution[2].count).toBe(1); // Rank 3

    expect(res.starterHeroCounts[0].count).toBe(1);
    expect(res.partyHeroCounts.find((h) => h.label === 'Lantern Warden')?.count).toBe(2);
    expect(res.economyTotals.totalMarks).toBe(1350);
    expect(res.cohorts.length).toBeGreaterThan(0);
  });

  it('produces valid analytics and CSV from the demo dataset', () => {
    const nowMs = Date.parse('2026-12-13T12:00:00.000Z');
    const { players } = buildDemoDataset(nowMs);
    const analytics = computeAdminAnalytics(players, nowMs);
    expect(analytics.kpis.totalAccounts).toBe(players.length);
    expect(analytics.kpis.cryptL10Clears).toBe(2);

    const csv = playersToAccountsCsv(players);
    const lines = csv.split('\n');
    expect(lines.length).toBe(players.length + 1);
    expect(lines[0]).toContain('username,email,email_verified');
  });

  it('tracks live config diff counts and computes feature readiness across players', () => {
    const { players } = buildDemoDataset(Date.parse('2026-12-13T12:00:00.000Z'));
    const draft = {
      ...DEFAULT_DEV_CONFIG,
      expRate: 2,
      featureOverrides: { guildWar: 'locked' as const, frostveiltown: 'hidden' as const },
    };
    expect(countConfigChanges(DEFAULT_DEV_CONFIG, draft)).toBe(3);

    const tutorialReadiness = computeFeatureReadiness(FEATURE_GATE_BY_ID.tutorial, players);
    expect(tutorialReadiness.eligiblePct).toBe(100);

    const cryptReadiness = computeFeatureReadiness(FEATURE_GATE_BY_ID.crypt, players);
    expect(cryptReadiness.eligibleCount).toBeGreaterThan(0);
    expect(cryptReadiness.eligibleCount).toBeLessThan(cryptReadiness.totalWithSave);
  });
});
