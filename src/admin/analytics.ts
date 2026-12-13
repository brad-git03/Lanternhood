import type {
  AdminAnalytics,
  AdminPlayerRecord,
  CohortRow,
  FunnelStep,
  LabeledCount,
  TimeSeriesPoint,
} from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

export const HERO_LABELS: Record<string, string> = {
  warden: 'Lantern Warden',
  wizard: 'Wizard',
  priest: 'Priest',
  rogue: 'Rogue',
  archer: 'Archer',
  knight: 'Crimson Knight',
  paladin: 'Paladin',
  berserker: 'Berserker',
};

export function formatHeroName(id: string | null | undefined): string {
  if (!id) return 'Unknown';
  const key = id.toLowerCase();
  if (HERO_LABELS[key]) return HERO_LABELS[key];
  return id
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatJournalChapter(chapter: number): string {
  if (chapter >= 7) return 'All Complete';
  return `Ch. ${Math.max(1, chapter)}`;
}

function parseMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

export function getLastActiveMs(p: AdminPlayerRecord): number | null {
  const candidates = [parseMs(p.saveUpdatedAt), parseMs(p.lastSignInAt), parseMs(p.createdAt)].filter(
    (v): v is number => v !== null,
  );
  if (candidates.length === 0) return null;
  return Math.max(...candidates);
}

function utcDayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function shortDayLabel(dayKey: string): string {
  const parts = dayKey.split('-');
  if (parts.length !== 3) return dayKey;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthIdx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
  return `${months[monthIdx]} ${parseInt(parts[2], 10)}`;
}

function weekStartKey(ms: number): string {
  const d = new Date(ms);
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = (day + 6) % 7;
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diffToMonday));
  return monday.toISOString().slice(0, 10);
}

export function computeAdminAnalytics(players: AdminPlayerRecord[], nowMs = Date.now()): AdminAnalytics {
  const totalAccounts = players.length;
  const verifiedAccounts = players.filter((p) => Boolean(p.emailConfirmedAt)).length;
  const verifiedPct = totalAccounts > 0 ? Math.round((verifiedAccounts / totalAccounts) * 1000) / 10 : 0;

  let active24h = 0;
  let active7d = 0;
  let active30d = 0;
  let cloudSavesCount = 0;
  let onboardedCount = 0;
  let rankSum = 0;
  let levelSum = 0;
  let cryptL10Clears = 0;
  let totalMarks = 0;
  let totalCyanCrystals = 0;
  let totalPurpleCrystals = 0;
  let totalSummons = 0;

  for (const p of players) {
    const lastActive = getLastActiveMs(p);
    if (lastActive !== null) {
      const age = nowMs - lastActive;
      if (age <= DAY_MS) active24h++;
      if (age <= 7 * DAY_MS) active7d++;
      if (age <= 30 * DAY_MS) active30d++;
    }
    if (p.hasSave) {
      cloudSavesCount++;
      rankSum += p.adventurerRank;
      levelSum += p.level;
      totalMarks += p.marks;
      totalCyanCrystals += p.materials.cyanCrystal;
      totalPurpleCrystals += p.materials.purpleCrystal;
      totalSummons += p.gacha.summons;
    }
    if (p.onboarded) onboardedCount++;
    if (p.cryptHighestCleared >= 10) cryptL10Clears++;
  }

  const saveDenom = cloudSavesCount || 1;
  const avgAdventurerRank = cloudSavesCount > 0 ? Math.round((rankSum / saveDenom) * 10) / 10 : 0;
  const avgLevel = cloudSavesCount > 0 ? Math.round((levelSum / saveDenom) * 10) / 10 : 0;

  // 1. Signups by day (last 14 days, plus cumulative total up to each day)
  const dayCounts = new Map<string, number>();
  const createdTimes = players
    .map((p) => parseMs(p.createdAt))
    .filter((v): v is number => v !== null);

  for (const ms of createdTimes) {
    const key = utcDayKey(ms);
    dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
  }

  const windowDays = 14;
  const todayUtc = Date.UTC(
    new Date(nowMs).getUTCFullYear(),
    new Date(nowMs).getUTCMonth(),
    new Date(nowMs).getUTCDate(),
  );
  const windowStartMs = todayUtc - (windowDays - 1) * DAY_MS;
  let runningTotal = createdTimes.filter((ms) => ms < windowStartMs).length;

  const signupsByDay: TimeSeriesPoint[] = [];
  for (let i = 0; i < windowDays; i++) {
    const dayMs = windowStartMs + i * DAY_MS;
    const key = utcDayKey(dayMs);
    const signups = dayCounts.get(key) ?? 0;
    runningTotal += signups;
    signupsByDay.push({
      key,
      label: shortDayLabel(key),
      signups,
      cumulative: runningTotal,
    });
  }

  const activityWindows: LabeledCount[] = [
    { label: 'Active 24h', count: active24h },
    { label: 'Active 7d', count: active7d },
    { label: 'Active 30d', count: active30d },
    { label: 'Total Accounts', count: totalAccounts },
  ];

  // 2. Adventurer Rank (1..9) & Level buckets
  const rankCounts = Array.from({ length: 9 }, () => 0);
  const levelBucketDefs = [
    { label: 'Lv 1', min: 1, max: 1 },
    { label: 'Lv 2–4', min: 2, max: 4 },
    { label: 'Lv 5–9', min: 5, max: 9 },
    { label: 'Lv 10–14', min: 10, max: 14 },
    { label: 'Lv 15–19', min: 15, max: 19 },
    { label: 'Lv 20+', min: 20, max: Infinity },
  ];
  const levelBucketCounts = levelBucketDefs.map(() => 0);

  for (const p of players) {
    if (!p.hasSave) continue;
    const r = Math.max(1, Math.min(9, p.adventurerRank));
    rankCounts[r - 1]++;
    const idx = levelBucketDefs.findIndex((b) => p.level >= b.min && p.level <= b.max);
    if (idx >= 0) levelBucketCounts[idx]++;
  }

  const adventurerRankDistribution: LabeledCount[] = rankCounts.map((count, i) => ({
    label: `Rank ${i + 1}`,
    count,
  }));
  const levelBuckets: LabeledCount[] = levelBucketDefs.map((b, i) => ({
    label: b.label,
    count: levelBucketCounts[i],
  }));

  // 3. Progression Funnel
  const funnelRaw: { label: string; count: number }[] = [
    { label: 'Registered', count: totalAccounts },
    { label: 'Email Verified', count: verifiedAccounts },
    { label: 'Onboarded', count: onboardedCount },
    { label: 'Chapter 2+', count: players.filter((p) => p.hasSave && p.journalChapter >= 2).length },
    { label: 'Chapter 4+', count: players.filter((p) => p.hasSave && p.journalChapter >= 4).length },
    { label: 'All Chapters', count: players.filter((p) => p.hasSave && p.journalChapter >= 7).length },
    { label: 'Crypt L1+', count: players.filter((p) => p.hasSave && p.cryptHighestCleared >= 1).length },
    { label: 'Crypt L5+', count: players.filter((p) => p.hasSave && p.cryptHighestCleared >= 5).length },
    { label: 'Crypt L10 Clear', count: cryptL10Clears },
  ];
  const progressionFunnel: FunnelStep[] = funnelRaw.map((step) => ({
    label: step.label,
    count: step.count,
    pctOfTotal: totalAccounts > 0 ? Math.round((step.count / totalAccounts) * 1000) / 10 : 0,
  }));

  // 4. Starter Hero & Active Party Composition
  const starterMap = new Map<string, number>();
  const partyMap = new Map<string, number>();

  for (const p of players) {
    if (!p.hasSave) continue;
    if (p.starterHeroId) {
      starterMap.set(p.starterHeroId, (starterMap.get(p.starterHeroId) ?? 0) + 1);
    }
    const seenInParty = new Set<string>();
    for (const heroId of p.activeParty) {
      if (seenInParty.has(heroId)) continue;
      seenInParty.add(heroId);
      partyMap.set(heroId, (partyMap.get(heroId) ?? 0) + 1);
    }
  }

  const starterHeroCounts: LabeledCount[] = [...starterMap.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([id, count]) => ({ label: formatHeroName(id), count }));

  const partyHeroCounts: LabeledCount[] = [...partyMap.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([id, count]) => ({ label: formatHeroName(id), count }));

  // 5. Economy & Engagement
  const marksBracketDefs = [
    { label: '0–49', min: 0, max: 49 },
    { label: '50–199', min: 50, max: 199 },
    { label: '200–499', min: 200, max: 499 },
    { label: '500–999', min: 500, max: 999 },
    { label: '1,000+', min: 1000, max: Infinity },
  ];
  const marksBracketCounts = marksBracketDefs.map(() => 0);
  const guildRankCounts = [0, 0, 0, 0, 0];

  for (const p of players) {
    if (!p.hasSave) continue;
    const mIdx = marksBracketDefs.findIndex((b) => p.marks >= b.min && p.marks <= b.max);
    if (mIdx >= 0) marksBracketCounts[mIdx]++;
    const gRank = Math.max(1, Math.min(5, p.guildWarRank));
    guildRankCounts[gRank - 1]++;
  }

  const marksBrackets: LabeledCount[] = marksBracketDefs.map((b, i) => ({
    label: b.label,
    count: marksBracketCounts[i],
  }));
  const guildWarRankDistribution: LabeledCount[] = guildRankCounts.map((count, i) => ({
    label: `Tier ${i + 1}`,
    count,
  }));

  // 6. Retention & Drop-off Cohorts (grouped by signup week, most recent 6 weeks)
  const cohortMap = new Map<string, AdminPlayerRecord[]>();
  for (const p of players) {
    const created = parseMs(p.createdAt);
    if (created === null) continue;
    const wk = weekStartKey(created);
    const list = cohortMap.get(wk);
    if (list) list.push(p);
    else cohortMap.set(wk, [p]);
  }

  const cohorts: CohortRow[] = [...cohortMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-6)
    .map(([wk, group]) => {
      const signups = group.length;
      const verified = group.filter((p) => Boolean(p.emailConfirmedAt)).length;
      const cActive7d = group.filter((p) => {
        const la = getLastActiveMs(p);
        return la !== null && nowMs - la <= 7 * DAY_MS;
      }).length;
      const cActive30d = group.filter((p) => {
        const la = getLastActiveMs(p);
        return la !== null && nowMs - la <= 30 * DAY_MS;
      }).length;
      const savedGroup = group.filter((p) => p.hasSave);
      const avgChapter =
        savedGroup.length > 0
          ? Math.round((savedGroup.reduce((sum, p) => sum + p.journalChapter, 0) / savedGroup.length) * 10) / 10
          : 0;
      const reachedCh3Plus = savedGroup.filter((p) => p.journalChapter >= 3).length;
      const cryptClearedAny = savedGroup.filter((p) => p.cryptHighestCleared >= 1).length;

      return {
        weekLabel: `Wk of ${shortDayLabel(wk)}`,
        signups,
        verified,
        active7d: cActive7d,
        active30d: cActive30d,
        avgChapter,
        reachedCh3Plus,
        cryptClearedAny,
      };
    });

  return {
    kpis: {
      totalAccounts,
      verifiedAccounts,
      verifiedPct,
      active24h,
      active7d,
      active30d,
      cloudSavesCount,
      onboardedCount,
      avgAdventurerRank,
      avgLevel,
      cryptL10Clears,
      totalGachaSummons: totalSummons,
    },
    signupsByDay,
    activityWindows,
    verificationBreakdown: {
      verified: verifiedAccounts,
      unverified: totalAccounts - verifiedAccounts,
    },
    adventurerRankDistribution,
    levelBuckets,
    progressionFunnel,
    starterHeroCounts,
    partyHeroCounts,
    marksBrackets,
    guildWarRankDistribution,
    economyTotals: {
      totalMarks,
      avgMarks: cloudSavesCount > 0 ? Math.round(totalMarks / saveDenom) : 0,
      totalCyanCrystals,
      totalPurpleCrystals,
      totalSummons,
      avgSummons: cloudSavesCount > 0 ? Math.round((totalSummons / saveDenom) * 10) / 10 : 0,
    },
    cohorts,
  };
}

function csvEscape(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function playersToAccountsCsv(players: AdminPlayerRecord[]): string {
  const headers = [
    'user_id',
    'username',
    'email',
    'email_verified',
    'is_admin',
    'created_at',
    'last_sign_in_at',
    'terms_version',
    'has_cloud_save',
    'save_updated_at',
    'player_name',
    'player_uid',
    'adventurer_rank',
    'level',
    'journal_chapter',
    'crypt_highest_cleared',
    'guild_war_rank',
    'marks',
  ];

  const lines = [headers.join(',')];
  for (const p of players) {
    lines.push(
      [
        p.userId,
        p.username,
        p.email,
        p.emailConfirmedAt ? 'true' : 'false',
        p.isAdmin ? 'true' : 'false',
        p.createdAt,
        p.lastSignInAt ?? '',
        p.termsVersion ?? '',
        p.hasSave ? 'true' : 'false',
        p.saveUpdatedAt ?? '',
        p.playerName ?? '',
        p.playerUid ?? '',
        p.hasSave ? p.adventurerRank : '',
        p.hasSave ? p.level : '',
        p.hasSave ? p.journalChapter : '',
        p.hasSave ? p.cryptHighestCleared : '',
        p.hasSave ? p.guildWarRank : '',
        p.hasSave ? p.marks : '',
      ]
        .map(csvEscape)
        .join(','),
    );
  }
  return lines.join('\n');
}
