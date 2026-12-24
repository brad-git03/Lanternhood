export interface AdminMaterials {
  cyanCrystal: number;
  purpleCrystal: number;
}

export interface AdminGachaSummary {
  summons: number;
  shards: number;
  pity: number;
  skinPity: number;
}

export interface AdminPlayerRecord {
  userId: string;
  email: string;
  username: string;
  emailConfirmedAt: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  termsVersion: string | null;
  termsAcceptedAt: string | null;
  isAdmin: boolean;
  hasSave: boolean;
  saveUpdatedAt: string | null;
  playerName: string | null;
  playerUid: string | null;
  onboarded: boolean;
  starterHeroId: string | null;
  level: number;
  xp: number;
  marks: number;
  adventurerRank: number;
  adventurerRankXp: number;
  journalChapter: number;
  cryptHighestCleared: number;
  guildWarRank: number;
  guildWarTrophies: number;
  claimedRunsCount: number;
  activeParty: string[];
  materials: AdminMaterials;
  gacha: AdminGachaSummary;
}

export interface AdminPlayerFullSave {
  userId: string;
  saveData: Record<string, unknown>;
  updatedAt: string | null;
}

export interface AdminProgressResetRecord {
  id: string;
  scope: 'global' | 'account';
  wipeEpoch: number;
  label: string;
  targetUserId: string | null;
  targetUsername: string | null;
  targetEmail: string | null;
  triggeredByEmail: string | null;
  deletedAccounts: number;
  deletedSaves: number;
  deletedMail: number;
  deletedGiftCodes: number;
  createdAt: string;
}

export interface AdminKpis {
  totalAccounts: number;
  verifiedAccounts: number;
  verifiedPct: number;
  active24h: number;
  active7d: number;
  active30d: number;
  cloudSavesCount: number;
  onboardedCount: number;
  avgAdventurerRank: number;
  avgLevel: number;
  cryptL10Clears: number;
  totalGachaSummons: number;
}

export interface TimeSeriesPoint {
  label: string;
  key: string;
  signups: number;
  cumulative: number;
}

export interface LabeledCount {
  label: string;
  count: number;
}

export interface FunnelStep {
  label: string;
  count: number;
  pctOfTotal: number;
}

export interface CohortRow {
  weekLabel: string;
  signups: number;
  verified: number;
  active7d: number;
  active30d: number;
  avgChapter: number;
  reachedCh3Plus: number;
  cryptClearedAny: number;
}

export interface AdminAnalytics {
  kpis: AdminKpis;
  signupsByDay: TimeSeriesPoint[];
  activityWindows: LabeledCount[];
  verificationBreakdown: { verified: number; unverified: number };
  adventurerRankDistribution: LabeledCount[];
  levelBuckets: LabeledCount[];
  progressionFunnel: FunnelStep[];
  starterHeroCounts: LabeledCount[];
  partyHeroCounts: LabeledCount[];
  marksBrackets: LabeledCount[];
  guildWarRankDistribution: LabeledCount[];
  economyTotals: {
    totalMarks: number;
    avgMarks: number;
    totalCyanCrystals: number;
    totalPurpleCrystals: number;
    totalSummons: number;
    avgSummons: number;
  };
  cohorts: CohortRow[];
}
