import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { MetricsCollector } from './metrics';
import { printConsoleSummary, writeReportFiles } from './report';
import {
  cleanupAllOrphanedBots,
  cleanupBotAccounts,
  provisionBotAccounts,
} from './supabaseHarness';
import type { BotProvisionedAccount, BotRunSummary, StressTestConfig, StressTestReport } from './types';
import { executeSingleBotJob, type WorkerJobPayload, type WorkerJobResult } from './workerEntry';

function loadDotEnv(filePath: string): void {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

function makeRunId(): string {
  const now = new Date();
  const stamp = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, '0'),
    String(now.getUTCDate()).padStart(2, '0'),
    String(now.getUTCHours()).padStart(2, '0'),
    String(now.getUTCMinutes()).padStart(2, '0'),
    String(now.getUTCSeconds()).padStart(2, '0'),
  ].join('');
  const rand = Math.random().toString(36).slice(2, 6);
  return `${stamp}-${rand}`;
}

function parseArgs(argv: string[]) {
  const flags = new Map<string, string | boolean>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const eq = arg.indexOf('=');
    if (eq > 0) {
      flags.set(arg.slice(2, eq), arg.slice(eq + 1));
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
      flags.set(arg.slice(2), argv[++i]);
    } else {
      flags.set(arg.slice(2), true);
    }
  }
  return flags;
}

function printHelp(): void {
  console.log(`
The Last Lantern · Multi-Bot Stress Test (v2 · Authentic Ch 1–5 Player AI)

Usage:
  npm run bot-test -- [options]

Options:
  --bots <n>            Number of concurrent bots (default: 10)
  --workers <n>         Parallel OS worker processes (default: min(bots, CPU cores))
  --ramp-ms <ms>        Stagger login window in ms (default: 12000)
  --chapter <1..5>      Target chapter to clear (default: 5)
  --max-grinds <n>      Max safe-spot grind cycles per bot (default: 60)
  --max-minutes <n>     Max wall-clock minutes per bot (default: 10)
  --combat-mode <mode>  strict (default, 100% real combat) or hybrid (advance past budget wall)
  --pacing <num>        Delay multiplier between actions (default: 1; 0 = max speed)
  --seed <n>            Base RNG seed (default: 42)
  --dry-run             Run local simulation only (no Supabase or Cloudflare calls)
  --skip-cloudflare     Skip Cloudflare Workers static asset boot fetches
  --keep-bots           Keep created bot accounts after the run (inspect in /admin)
  --cleanup-only        Delete all orphaned loadtest-bot-* accounts and exit
  --output <dir>        Report output directory (default: output)
  --help                Show this help
`);
}

function runWorkerProcess(
  rootDir: string,
  workDir: string,
  job: WorkerJobPayload,
  activeChildren: Set<ChildProcess>,
): Promise<WorkerJobResult> {
  return new Promise((resolvePromise, rejectPromise) => {
    const jobFile = join(workDir, `job-${job.account.botId}.json`);
    const resultFile = join(workDir, `result-${job.account.botId}.json`);
    writeFileSync(jobFile, JSON.stringify(job), 'utf8');

    const viteNodeBin = resolve(
      rootDir,
      'node_modules',
      '.bin',
      process.platform === 'win32' ? 'vite-node.cmd' : 'vite-node',
    );
    const workerScript = resolve(rootDir, 'bot-stress-test', 'workerEntry.ts');

    const child = spawn(viteNodeBin, [workerScript], {
      cwd: rootDir,
      stdio: ['ignore', 'inherit', 'inherit'],
      shell: process.platform === 'win32',
      env: {
        ...process.env,
        BOT_WORKER_JOB_FILE: jobFile,
        BOT_WORKER_RESULT_FILE: resultFile,
      },
    });
    activeChildren.add(child);

    child.on('error', (err) => {
      activeChildren.delete(child);
      rejectPromise(err);
    });

    child.on('close', (code) => {
      activeChildren.delete(child);
      if (existsSync(resultFile)) {
        try {
          const parsed = JSON.parse(readFileSync(resultFile, 'utf8')) as WorkerJobResult;
          resolvePromise(parsed);
          return;
        } catch (err) {
          rejectPromise(err);
          return;
        }
      }
      rejectPromise(new Error(`Worker ${job.account.botId} exited with code ${code} without writing result`));
    });
  });
}

async function main(): Promise<void> {
  const rootDir = resolve(process.cwd());
  loadDotEnv(resolve(rootDir, '.env.local'));
  loadDotEnv(resolve(rootDir, 'bot-stress-test/.env'));

  const flags = parseArgs(process.argv.slice(2));
  if (flags.get('help')) {
    printHelp();
    return;
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL ?? '';
  const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY ?? '';
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  const siteUrl = process.env.BOT_TEST_SITE_URL ?? process.env.VITE_PUBLIC_SITE_URL ?? '';

  if (flags.get('cleanup-only')) {
    if (!supabaseUrl || !supabaseServiceRoleKey) {
      console.error('Error: --cleanup-only requires VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
      process.exit(1);
    }
    console.log('Sweeping orphaned loadtest-bot-* accounts...');
    const res = await cleanupAllOrphanedBots(supabaseUrl, supabaseServiceRoleKey);
    console.log(`Cleanup complete: deleted=${res.deletedCount}, failed=${res.failedCount}`);
    if (res.errors.length > 0) {
      for (const e of res.errors) console.error(' -', e);
      process.exit(1);
    }
    return;
  }

  const dryRun = Boolean(flags.get('dry-run'));
  const botCount = Math.max(1, Number(flags.get('bots') ?? 10));
  const defaultWorkers = Math.max(1, Math.min(botCount, Math.max(1, cpus().length - 1)));
  const workerCount = Math.max(1, Math.min(botCount, Number(flags.get('workers') ?? defaultWorkers)));
  const rampMs = Math.max(0, Number(flags.get('ramp-ms') ?? (dryRun ? 0 : 12000)));
  const rawChapter = Number(flags.get('chapter') ?? 5);
  const targetChapter = (Math.min(5, Math.max(1, Math.floor(rawChapter))) as 1 | 2 | 3 | 4 | 5);
  const maxGrinds = Math.max(1, Number(flags.get('max-grinds') ?? 60));
  const maxMinutes = Math.max(1, Number(flags.get('max-minutes') ?? 10));
  const combatMode = flags.get('combat-mode') === 'hybrid' ? 'hybrid' : 'strict';
  const pacingScale = Math.max(0, Number(flags.get('pacing') ?? (dryRun ? 0 : 1)));
  const baseSeed = Number(flags.get('seed') ?? 42);
  const skipCloudflare = Boolean(flags.get('skip-cloudflare')) || dryRun || !siteUrl;
  const keepBots = Boolean(flags.get('keep-bots'));
  const outputDir = resolve(rootDir, String(flags.get('output') ?? 'output'));
  const runId = makeRunId();

  if (!dryRun) {
    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
      console.error(
        'Error: Live mode requires VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY.\n' +
          'Tip: Set them in .env.local or your shell, or run with --dry-run to test locally first.',
      );
      process.exit(1);
    }
    if (!flags.get('skip-cloudflare') && !siteUrl) {
      console.warn('Warning: VITE_PUBLIC_SITE_URL is not set; skipping Cloudflare boot fetches.');
    }
  }

  const config: StressTestConfig = {
    botCount,
    workerCount,
    rampMs,
    targetChapter,
    pacingScale,
    dryRun,
    skipCloudflare,
    keepBots,
    maxGrinds,
    maxMinutes,
    combatMode,
    baseSeed,
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    siteUrl,
    runId,
    outputDir,
  };

  console.log(
    `Starting Bot Stress Test [${runId}] mode=${dryRun ? 'dry-run' : 'live'} combat=${combatMode} bots=${botCount} workers=${workerCount} target=Ch${targetChapter} maxGrinds=${maxGrinds} maxMin=${maxMinutes}`,
  );

  const metrics = new MetricsCollector();
  let provisioned: BotProvisionedAccount[] = [];
  let cleanupDone = false;
  const cleanupResult = { attempted: false, deletedCount: 0, failedCount: 0, errors: [] as string[] };
  const activeChildren = new Set<ChildProcess>();
  const workDir = join(tmpdir(), `tll-bot-stress-${runId}`);
  mkdirSync(workDir, { recursive: true });

  const runCleanupOnce = async () => {
    for (const child of activeChildren) {
      try { child.kill(); } catch { /* ignore */ }
    }
    activeChildren.clear();
    try { rmSync(workDir, { recursive: true, force: true }); } catch { /* ignore */ }

    if (cleanupDone || dryRun || keepBots || provisioned.length === 0) return;
    cleanupDone = true;
    cleanupResult.attempted = true;
    console.log(`\nCleaning up ${provisioned.length} bot accounts...`);
    const res = await cleanupBotAccounts(config.supabaseUrl, config.supabaseServiceRoleKey, provisioned);
    cleanupResult.deletedCount = res.deletedCount;
    cleanupResult.failedCount = res.failedCount;
    cleanupResult.errors = res.errors;
    console.log(`Cleanup finished: deleted=${res.deletedCount}, failed=${res.failedCount}`);
  };

  const handleSignal = async (signal: string) => {
    console.warn(`\nReceived ${signal}; terminating workers & running bot cleanup...`);
    await runCleanupOnce();
    process.exit(130);
  };
  process.once('SIGINT', () => void handleSignal('SIGINT'));
  process.once('SIGTERM', () => void handleSignal('SIGTERM'));

  const wallStart = Date.now();
  const botSummaries: BotRunSummary[] = [];

  try {
    if (!dryRun) {
      console.log(`Provisioning ${botCount} confirmed bot accounts...`);
      provisioned = await provisionBotAccounts(config);
      console.log(`Provisioned ${provisioned.length} accounts. Launching across ${workerCount} workers...`);
    } else {
      provisioned = Array.from({ length: botCount }, (_, i) => {
        const idx = String(i + 1).padStart(2, '0');
        return {
          botIndex: i,
          botId: `bot-${idx}`,
          userId: null as unknown as string,
          email: `dryrun-${idx}@loadtest.invalid`,
          username: `lt_dry_${idx}`,
          password: '',
        };
      });
    }

    const jobs: WorkerJobPayload[] = provisioned.map((account) => ({
      account,
      config,
      staggerMs: botCount > 1 ? Math.round((account.botIndex / (botCount - 1)) * rampMs) : 0,
    }));

    if (workerCount === 1) {
      // In-process single-bot execution (zero child-process startup overhead)
      for (const job of jobs) {
        const res = await executeSingleBotJob(job);
        botSummaries.push(res.summary);
        for (const s of res.samples) metrics.record(s);
      }
    } else {
      // Multi-core worker pool
      let cursor = 0;
      const runSlot = async () => {
        while (cursor < jobs.length) {
          const job = jobs[cursor++];
          const res = await runWorkerProcess(rootDir, workDir, job, activeChildren);
          botSummaries.push(res.summary);
          for (const s of res.samples) metrics.record(s);
        }
      };
      await Promise.all(Array.from({ length: workerCount }, () => runSlot()));
    }
  } finally {
    await runCleanupOnce();
  }

  const wallClockMs = Date.now() - wallStart;
  const endpoints = metrics.summarizeEndpoints();
  const capacity = metrics.estimateCapacity(botSummaries, wallClockMs);
  const botsSucceeded = botSummaries.filter((b) => b.ok).length;
  const botsFailed = botSummaries.length - botsSucceeded;
  const integrityPassed = botSummaries.filter((b) => b.integrityVerified === true).length;
  const integrityFailed = botSummaries.filter((b) => b.integrityVerified === false).length;
  const totalRateLimited = endpoints.reduce((a, e) => a + e.rateLimitedCount, 0);
  const totalErrors = endpoints.reduce((a, e) => a + e.errorCount, 0);

  const { supabaseAnonKey: _a, supabaseServiceRoleKey: _s, ...safeConfig } = config;
  const report: StressTestReport = {
    runId,
    timestampIso: new Date().toISOString(),
    mode: dryRun ? 'dry-run' : 'live',
    config: safeConfig,
    passed: botsFailed === 0 && integrityFailed === 0 && totalRateLimited === 0 && totalErrors === 0,
    botsTotal: botSummaries.length,
    botsSucceeded,
    botsFailed,
    integrityPassed,
    integrityFailed,
    totalRateLimited,
    totalErrors,
    wallClockMs,
    endpoints,
    capacity,
    bots: botSummaries.sort((a, b) => a.botIndex - b.botIndex),
    cleanup: cleanupResult,
  };

  const paths = writeReportFiles(report, outputDir);
  printConsoleSummary(report, paths);

  if (!report.passed) {
    process.exitCode = 1;
  }
}

void main();
