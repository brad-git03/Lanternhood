export interface StressTestConfig {
  /** Number of concurrent bots to run. */
  botCount: number;
  /** Number of parallel OS worker processes (defaults to min(botCount, CPU cores)). */
  workerCount: number;
  /** Stagger window (ms) across which bot logins are spread. */
  rampMs: number;
  /** Target chapter to clear (1..5; 5 = clear Chapter V boss Skarr). */
  targetChapter: 1 | 2 | 3 | 4 | 5;
  /** Pacing delay multiplier (1 = default accelerated; 0 = max speed). */
  pacingScale: number;
  /** If true, run purely local simulation without touching Supabase or Cloudflare. */
  dryRun: boolean;
  /** If true, skip Cloudflare Workers static asset boot fetches. */
  skipCloudflare: boolean;
  /** If true, do not delete created bot accounts after the test (debug only). */
  keepBots: boolean;
  /** Maximum grind cycles per bot before stopping (default: 60). */
  maxGrinds: number;
  /** Maximum wall-clock minutes per bot before stopping (default: 10). */
  maxMinutes: number;
  /** 'strict' = 100% real combat with no skipping (default); 'hybrid' = log wall and advance after grind cap. */
  combatMode: 'strict' | 'hybrid';
  /** Base RNG seed; each bot gets seed + botIndex * 1009. */
  baseSeed: number;
  /** Supabase project URL (VITE_SUPABASE_URL). */
  supabaseUrl: string;
  /** Supabase public anon key (VITE_SUPABASE_ANON_KEY). */
  supabaseAnonKey: string;
  /** Supabase service role key (SUPABASE_SERVICE_ROLE_KEY) — setup/teardown only. */
  supabaseServiceRoleKey: string;
  /** Live Cloudflare Workers site URL (VITE_PUBLIC_SITE_URL). */
  siteUrl: string;
  /** Unique run identifier used to tag bot accounts for safe cleanup. */
  runId: string;
  /** Output directory for Markdown + JSON reports. */
  outputDir: string;
}

export type EndpointName =
  | 'cf:html'
  | 'cf:asset'
  | 'sb:auth:signin'
  | 'sb:profiles:read'
  | 'sb:reset_state:read'
  | 'sb:game_config:read'
  | 'sb:mail:list'
  | 'sb:mail:claim'
  | 'sb:save:fetch'
  | 'sb:save:upsert'
  | 'sb:save:verify';

export interface RequestSample {
  botId: string;
  endpoint: EndpointName;
  startedAtMs: number;
  durationMs: number;
  ok: boolean;
  statusCode?: number;
  rateLimited?: boolean;
  bytesSent?: number;
  bytesReceived?: number;
  error?: string;
}

export interface EndpointSummary {
  endpoint: EndpointName;
  count: number;
  okCount: number;
  errorCount: number;
  rateLimitedCount: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
  avgMs: number;
  totalBytesSent: number;
  totalBytesReceived: number;
  sampleErrors: string[];
}

export interface BotProvisionedAccount {
  botIndex: number;
  botId: string;
  userId: string;
  email: string;
  username: string;
  password: string;
}

export interface ScoutProbeRecord {
  map: string;
  stage: number;
  safe: boolean;
  reason: string;
  partyAvgLevel: number;
  partyCp: number;
  kills: number;
  heroDeaths: number;
  partyWiped: boolean;
  xpPerMin: number;
}

export interface BotStageRecord {
  map: string;
  stage: number;
  attempts: number;
  kills: number;
  bossDefeated: boolean;
  simTimeMs: number;
  hitBalanceWall?: boolean;
}

export interface BotRunSummary {
  botIndex: number;
  botId: string;
  username: string;
  userId: string | null;
  archetype: string;
  starterHero: string;
  ok: boolean;
  error?: string;
  stoppedAtStage?: string;
  startedAtMs: number;
  finishedAtMs: number;
  durationMs: number;
  finalChapter: number;
  finalRank: number;
  finalRankXp: number;
  finalCombatPower: number;
  finalParty: string[];
  finalPartyLevels: Record<string, number>;
  finalMarks: number;
  finalGold: number;
  totalKills: number;
  totalDefeats: number;
  totalGrindCycles: number;
  totalScoutProbes: number;
  levelingSpotsUsed: Record<string, number>;
  scoutLog: ScoutProbeRecord[];
  sideActions: {
    summons: number;
    equipAutoRuns: number;
    shopGearBought: number;
    lootSoldCount: number;
    forgesSucceeded: number;
    tempersSucceeded: number;
    skillUpgrades: number;
    workerAssignments: number;
    workerClaims: number;
    enchantAttempts: number;
    alchemyBrews: number;
    mailChecks: number;
    mailClaims: number;
    configSyncs: number;
  };
  stages: BotStageRecord[];
  saveSyncsSent: number;
  saveSyncErrors: number;
  initialSaveBytes: number;
  finalSaveBytes: number;
  integrityVerified: boolean | null;
  integrityDetail?: string;
}

export interface CapacityEstimate {
  activeBotsTested: number;
  wallClockSeconds: number;
  totalRequests: number;
  requestsPerSecond: number;
  requestsPerBot: number;
  saveUpsertsPerBot: number;
  avgFinalSaveBytes: number;
  totalEgressBytes: number;
  egressBytesPerBot: number;
  estimatedHumanReqPerMinPerPlayer: number;
  notes: string[];
}

export interface StressTestReport {
  runId: string;
  timestampIso: string;
  mode: 'live' | 'dry-run';
  config: Omit<StressTestConfig, 'supabaseAnonKey' | 'supabaseServiceRoleKey'>;
  passed: boolean;
  botsTotal: number;
  botsSucceeded: number;
  botsFailed: number;
  integrityPassed: number;
  integrityFailed: number;
  totalRateLimited: number;
  totalErrors: number;
  wallClockMs: number;
  endpoints: EndpointSummary[];
  capacity: CapacityEstimate;
  bots: BotRunSummary[];
  cleanup: {
    attempted: boolean;
    deletedCount: number;
    failedCount: number;
    errors: string[];
  };
}
