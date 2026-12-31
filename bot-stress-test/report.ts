import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { StressTestReport } from './types';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function renderMarkdownReport(report: StressTestReport): string {
  const lines: string[] = [];
  lines.push(`# The Last Lantern · Multi-Bot Stress Test Report`);
  lines.push('');
  lines.push(`- **Run ID:** \`${report.runId}\``);
  lines.push(`- **Timestamp:** ${report.timestampIso}`);
  lines.push(`- **Mode:** \`${report.mode}\` (\`${report.config.combatMode}\` combat, ${report.config.workerCount} worker processes)`);
  lines.push(`- **Overall Result:** ${report.passed ? 'PASS' : 'FAIL'}`);
  lines.push(`- **Bots:** ${report.botsSucceeded}/${report.botsTotal} cleared target Chapter ${report.config.targetChapter} (${report.botsFailed} stopped/failed)`);
  lines.push(`- **Save Integrity:** ${report.integrityPassed} verified, ${report.integrityFailed} failed`);
  lines.push(`- **Wall Clock:** ${(report.wallClockMs / 1000).toFixed(2)} s`);
  lines.push(`- **Total Requests:** ${report.capacity.totalRequests} (${report.capacity.requestsPerSecond} req/s peak)`);
  lines.push(`- **Errors / 429 Rate Limits:** ${report.totalErrors} errors, ${report.totalRateLimited} rate-limited`);
  lines.push('');

  lines.push('## Endpoint Latency & Error Summary');
  lines.push('');
  if (report.endpoints.length === 0) {
    lines.push('_No live network requests recorded (dry-run mode)._');
  } else {
    lines.push('| Endpoint | Reqs | OK | Err | 429 | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) | Sent | Recv |');
    lines.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const ep of report.endpoints) {
      lines.push(
        `| \`${ep.endpoint}\` | ${ep.count} | ${ep.okCount} | ${ep.errorCount} | ${ep.rateLimitedCount} | ${ep.p50Ms} | ${ep.p95Ms} | ${ep.p99Ms} | ${ep.maxMs} | ${formatBytes(ep.totalBytesSent)} | ${formatBytes(ep.totalBytesReceived)} |`,
      );
    }
    const errored = report.endpoints.filter((e) => e.sampleErrors.length > 0);
    if (errored.length > 0) {
      lines.push('');
      lines.push('### Sample Errors');
      for (const ep of errored) {
        lines.push(`- \`${ep.endpoint}\`: ${ep.sampleErrors.join(' ; ')}`);
      }
    }
  }
  lines.push('');

  lines.push('## Capacity & Payload Notes');
  lines.push('');
  lines.push(`- **Requests / bot (Ch 1 → Ch ${report.config.targetChapter}):** ${report.capacity.requestsPerBot}`);
  lines.push(`- **Cloud save upserts / bot:** ${report.capacity.saveUpsertsPerBot}`);
  lines.push(`- **Avg final save JSON size:** ${formatBytes(report.capacity.avgFinalSaveBytes)}`);
  lines.push(`- **Total egress measured:** ${formatBytes(report.capacity.totalEgressBytes)} (${formatBytes(report.capacity.egressBytesPerBot)} / bot)`);
  lines.push(`- **Estimated steady-state human traffic:** ~${report.capacity.estimatedHumanReqPerMinPerPlayer} req/min/player`);
  for (const note of report.capacity.notes) {
    lines.push(`- ${note}`);
  }
  lines.push('');

  lines.push('## Per-Bot Progression, Synergy & Scouting Summary');
  lines.push('');
  lines.push('| Bot | Archetype | Status | Ch | Rank | CP | Party | Kills | Grinds | Scouts | Top Spot | Gear/Forge/Temper | Saves | Integrity | Time (s) |');
  lines.push('| --- | --- | --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | --- | --- | ---: | --- | ---: |');
  for (const b of report.bots) {
    const status = b.ok ? 'PASS' : `STOP @ ${b.stoppedAtStage ?? '?'}`;
    const party = b.finalParty.map((id) => `${id}(L${b.finalPartyLevels[id] ?? 1})`).join(', ');
    const topSpotEntry = Object.entries(b.levelingSpotsUsed).sort((a, c) => c[1] - a[1])[0];
    const topSpot = topSpotEntry ? `${topSpotEntry[0]} ×${topSpotEntry[1]}` : '—';
    const econ = `${b.sideActions.shopGearBought}/${b.sideActions.forgesSucceeded}/${b.sideActions.tempersSucceeded}`;
    const integrity = b.integrityVerified === null ? 'n/a' : b.integrityVerified ? 'OK' : `FAIL (${b.integrityDetail ?? ''})`;
    lines.push(
      `| \`${b.botId}\` | \`${b.archetype}\` | ${status} | ${b.finalChapter} | ${b.finalRank} | ${b.finalCombatPower} | ${party} | ${b.totalKills} | ${b.totalGrindCycles} | ${b.totalScoutProbes} | ${topSpot} | ${econ} | ${b.saveSyncsSent} | ${integrity} | ${(b.durationMs / 1000).toFixed(1)} |`,
    );
  }
  lines.push('');

  const stopped = report.bots.filter((b) => !b.ok);
  if (stopped.length > 0) {
    lines.push('### Stopped / Blocked Bots (Balance Insights)');
    lines.push('');
    for (const b of stopped) {
      lines.push(`- \`${b.botId}\` (\`${b.archetype}\`): ${b.error ?? 'unknown'}`);
    }
    lines.push('');
  }

  lines.push('## Cleanup');
  lines.push('');
  lines.push(`- Attempted: ${report.cleanup.attempted}`);
  lines.push(`- Deleted accounts: ${report.cleanup.deletedCount}`);
  lines.push(`- Failed deletions: ${report.cleanup.failedCount}`);
  if (report.cleanup.errors.length > 0) {
    for (const err of report.cleanup.errors) {
      lines.push(`- Error: ${err}`);
    }
  }
  lines.push('');

  return lines.join('\n');
}

export function writeReportFiles(report: StressTestReport, outputDir: string): { mdPath: string; jsonPath: string } {
  mkdirSync(outputDir, { recursive: true });
  const base = `bot-stress-test-${report.runId}`;
  const mdPath = join(outputDir, `${base}.md`);
  const jsonPath = join(outputDir, `${base}.json`);
  writeFileSync(mdPath, renderMarkdownReport(report), 'utf8');
  writeFileSync(jsonPath, JSON.stringify(report, null, 2), 'utf8');
  return { mdPath, jsonPath };
}

export function printConsoleSummary(report: StressTestReport, paths: { mdPath: string; jsonPath: string }): void {
  console.log('\n══════════════════════════════════════════════════════════════');
  console.log(` The Last Lantern · Bot Stress Test (${report.mode.toUpperCase()} / ${report.config.combatMode.toUpperCase()}) · ${report.passed ? 'PASS' : 'FAIL'}`);
  console.log('══════════════════════════════════════════════════════════════');
  console.log(` Run ID      : ${report.runId} (workers=${report.config.workerCount})`);
  console.log(` Bots        : ${report.botsSucceeded}/${report.botsTotal} cleared Ch ${report.config.targetChapter} (${report.botsFailed} stopped/failed)`);
  console.log(` Wall Clock  : ${(report.wallClockMs / 1000).toFixed(2)}s`);
  console.log(` Requests    : ${report.capacity.totalRequests} total (${report.capacity.requestsPerSecond} req/s) | Errors: ${report.totalErrors} | 429s: ${report.totalRateLimited}`);
  console.log(` Save Size   : avg ${formatBytes(report.capacity.avgFinalSaveBytes)} | Integrity: ${report.integrityPassed} OK / ${report.integrityFailed} fail`);

  if (report.endpoints.length > 0) {
    console.log('\n Endpoint Latency (ms):');
    for (const ep of report.endpoints) {
      console.log(
        `  ${ep.endpoint.padEnd(22)} req=${String(ep.count).padStart(4)} err=${String(ep.errorCount).padStart(3)} 429=${String(ep.rateLimitedCount).padStart(3)}  p50=${String(ep.p50Ms).padStart(6)}  p95=${String(ep.p95Ms).padStart(6)}  max=${String(ep.maxMs).padStart(6)}`,
      );
    }
  }

  const failedBots = report.bots.filter((b) => !b.ok);
  if (failedBots.length > 0) {
    console.log('\n Stopped / Failed Bots:');
    for (const b of failedBots) {
      console.log(`  - ${b.botId} (${b.archetype}): ${b.error}`);
    }
  }

  console.log(`\n Reports saved:\n  - ${paths.mdPath}\n  - ${paths.jsonPath}`);
  console.log('══════════════════════════════════════════════════════════════\n');
}
