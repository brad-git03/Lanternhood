import { readFileSync, writeFileSync } from 'node:fs';
import { runBotCampaign } from './botPlayer';
import { fetchCloudflareBoot } from './cloudflareClient';
import { MetricsCollector } from './metrics';
import { BotSupabaseSession } from './supabaseHarness';
import type { BotProvisionedAccount, BotRunSummary, RequestSample, StressTestConfig } from './types';

export interface WorkerJobPayload {
  account: BotProvisionedAccount;
  config: StressTestConfig;
  staggerMs: number;
}

export interface WorkerJobResult {
  summary: BotRunSummary;
  samples: RequestSample[];
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function executeSingleBotJob(job: WorkerJobPayload): Promise<WorkerJobResult> {
  const { account, config, staggerMs } = job;
  const metrics = new MetricsCollector();

  if (staggerMs > 0) await sleep(staggerMs);

  let session: BotSupabaseSession | null = null;
  try {
    if (!config.dryRun && !config.skipCloudflare && config.siteUrl) {
      await fetchCloudflareBoot(account.botId, config.siteUrl, metrics);
    }

    if (!config.dryRun) {
      session = new BotSupabaseSession(account, config, metrics);
      await session.bootAndSignIn();
    }

    const { summary, finalState } = await runBotCampaign({
      botIndex: account.botIndex,
      botId: account.botId,
      username: account.username,
      userId: config.dryRun ? null : account.userId,
      seed: config.baseSeed + account.botIndex * 1009,
      targetChapter: config.targetChapter,
      maxGrinds: config.maxGrinds,
      maxMinutes: config.maxMinutes,
      combatMode: config.combatMode,
      hooks: {
        onCommit: session
          ? async (prev, next) => {
              await session!.onProgressionCommit(prev, next);
            }
          : undefined,
        onMailCheck: session ? () => session!.checkAndClaimMail() : undefined,
        onLiveConfigSync: session ? () => session!.syncLiveConfig() : undefined,
        pause: async (baseMs) => {
          if (config.pacingScale <= 0) return;
          const jitter = 0.75 + Math.random() * 0.5;
          await sleep(Math.round(baseMs * config.pacingScale * jitter));
        },
      },
    });

    if (session) {
      summary.saveSyncsSent = session.saveSyncsSent;
      summary.saveSyncErrors = session.saveSyncErrors;
      const integrity = await session.verifySaveIntegrity(finalState);
      summary.integrityVerified = integrity.ok;
      summary.integrityDetail = integrity.detail;
    }

    const topSpot = Object.entries(summary.levelingSpotsUsed).sort((a, b) => b[1] - a[1])[0];
    console.log(
      `[${account.botId}] ${summary.ok ? 'DONE' : 'STOP'} (${summary.archetype}) Ch=${summary.finalChapter} Rank=${summary.finalRank} CP=${summary.finalCombatPower} kills=${summary.totalKills} grinds=${summary.totalGrindCycles} scouts=${summary.totalScoutProbes}${topSpot ? ` spot=${topSpot[0]}(x${topSpot[1]})` : ''} saves=${summary.saveSyncsSent} (${(summary.durationMs / 1000).toFixed(1)}s)${summary.error ? ` :: ${summary.error}` : ''}`,
    );

    return { summary, samples: [...metrics.allSamples] };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[${account.botId}] ERROR: ${message}`);
    return {
      samples: [...metrics.allSamples],
      summary: {
        botIndex: account.botIndex,
        botId: account.botId,
        username: account.username,
        userId: config.dryRun ? null : account.userId,
        archetype: 'unknown',
        starterHero: 'unknown',
        ok: false,
        error: message,
        startedAtMs: Date.now(),
        finishedAtMs: Date.now(),
        durationMs: 0,
        finalChapter: 1,
        finalRank: 1,
        finalRankXp: 0,
        finalCombatPower: 0,
        finalParty: [],
        finalPartyLevels: {},
        finalMarks: 0,
        finalGold: 0,
        totalKills: 0,
        totalDefeats: 0,
        totalGrindCycles: 0,
        totalScoutProbes: 0,
        levelingSpotsUsed: {},
        scoutLog: [],
        sideActions: {
          summons: 0,
          equipAutoRuns: 0,
          shopGearBought: 0,
          lootSoldCount: 0,
          forgesSucceeded: 0,
          tempersSucceeded: 0,
          skillUpgrades: 0,
          workerAssignments: 0,
          workerClaims: 0,
          enchantAttempts: 0,
          alchemyBrews: 0,
          mailChecks: 0,
          mailClaims: 0,
          configSyncs: 0,
        },
        stages: [],
        saveSyncsSent: session?.saveSyncsSent ?? 0,
        saveSyncErrors: session?.saveSyncErrors ?? 0,
        initialSaveBytes: 0,
        finalSaveBytes: 0,
        integrityVerified: config.dryRun ? null : false,
        integrityDetail: message,
      },
    };
  } finally {
    if (session) await session.close();
  }
}

// Direct worker invocation via env vars set by cli.ts
const envJobFile = process.env.BOT_WORKER_JOB_FILE;
const envResultFile = process.env.BOT_WORKER_RESULT_FILE;
if (envJobFile && envResultFile) {
  const job = JSON.parse(readFileSync(envJobFile, 'utf8')) as WorkerJobPayload;
  executeSingleBotJob(job)
    .then((result) => {
      writeFileSync(envResultFile, JSON.stringify(result), 'utf8');
    })
    .catch((err) => {
      console.error('workerEntry fatal:', err);
      process.exit(1);
    });
}
