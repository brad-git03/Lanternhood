import type {
  BotRunSummary,
  CapacityEstimate,
  EndpointName,
  EndpointSummary,
  RequestSample,
} from './types';

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] * 100) / 100;
}

export class MetricsCollector {
  private readonly samples: RequestSample[] = [];
  readonly startedAtMs = Date.now();

  record(sample: RequestSample): void {
    this.samples.push(sample);
  }

  async measure<T>(
    botId: string,
    endpoint: EndpointName,
    fn: () => Promise<{
      ok: boolean;
      value?: T;
      statusCode?: number;
      rateLimited?: boolean;
      bytesSent?: number;
      bytesReceived?: number;
      error?: string;
    }>,
  ): Promise<{ ok: boolean; value?: T; error?: string; statusCode?: number; rateLimited?: boolean }> {
    const startedAtMs = Date.now();
    const t0 = performance.now();
    try {
      const res = await fn();
      const durationMs = performance.now() - t0;
      const rateLimited = Boolean(res.rateLimited || res.statusCode === 429 || /rate limit|too many requests|429/i.test(res.error ?? ''));
      this.record({
        botId,
        endpoint,
        startedAtMs,
        durationMs,
        ok: res.ok,
        statusCode: res.statusCode,
        rateLimited,
        bytesSent: res.bytesSent,
        bytesReceived: res.bytesReceived,
        error: res.error,
      });
      return {
        ok: res.ok,
        value: res.value,
        error: res.error,
        statusCode: res.statusCode,
        rateLimited,
      };
    } catch (err) {
      const durationMs = performance.now() - t0;
      const message = err instanceof Error ? err.message : String(err);
      const rateLimited = /rate limit|too many requests|429/i.test(message);
      this.record({
        botId,
        endpoint,
        startedAtMs,
        durationMs,
        ok: false,
        rateLimited,
        error: message,
      });
      return { ok: false, error: message, rateLimited };
    }
  }

  get allSamples(): readonly RequestSample[] {
    return this.samples;
  }

  summarizeEndpoints(): EndpointSummary[] {
    const grouped = new Map<EndpointName, RequestSample[]>();
    for (const s of this.samples) {
      const list = grouped.get(s.endpoint) ?? [];
      list.push(s);
      grouped.set(s.endpoint, list);
    }

    const out: EndpointSummary[] = [];
    for (const [endpoint, list] of grouped.entries()) {
      const durations = list.map((s) => s.durationMs).sort((a, b) => a - b);
      const sum = durations.reduce((acc, v) => acc + v, 0);
      const errorSamples = list.filter((s) => !s.ok);
      const uniqueErrors = Array.from(new Set(errorSamples.map((s) => s.error || `HTTP ${s.statusCode ?? 'unknown'}`))).slice(0, 5);

      out.push({
        endpoint,
        count: list.length,
        okCount: list.length - errorSamples.length,
        errorCount: errorSamples.length,
        rateLimitedCount: list.filter((s) => s.rateLimited).length,
        p50Ms: percentile(durations, 50),
        p95Ms: percentile(durations, 95),
        p99Ms: percentile(durations, 99),
        maxMs: Math.round((durations[durations.length - 1] ?? 0) * 100) / 100,
        avgMs: Math.round((sum / Math.max(1, durations.length)) * 100) / 100,
        totalBytesSent: list.reduce((acc, s) => acc + (s.bytesSent ?? 0), 0),
        totalBytesReceived: list.reduce((acc, s) => acc + (s.bytesReceived ?? 0), 0),
        sampleErrors: uniqueErrors,
      });
    }

    return out.sort((a, b) => a.endpoint.localeCompare(b.endpoint));
  }

  estimateCapacity(bots: readonly BotRunSummary[], wallClockMs: number): CapacityEstimate {
    const activeBotsTested = Math.max(1, bots.length);
    const wallClockSeconds = Math.max(0.001, wallClockMs / 1000);
    const totalRequests = this.samples.length;
    const requestsPerSecond = Math.round((totalRequests / wallClockSeconds) * 100) / 100;
    const requestsPerBot = Math.round((totalRequests / activeBotsTested) * 10) / 10;

    const saveSamples = this.samples.filter((s) => s.endpoint === 'sb:save:upsert');
    const saveUpsertsPerBot = Math.round((saveSamples.length / activeBotsTested) * 10) / 10;

    const finalSizes = bots.map((b) => b.finalSaveBytes).filter((n) => n > 0);
    const avgFinalSaveBytes = finalSizes.length > 0
      ? Math.round(finalSizes.reduce((a, b) => a + b, 0) / finalSizes.length)
      : 0;

    const totalEgressBytes = this.samples.reduce((acc, s) => acc + (s.bytesReceived ?? 0), 0);
    const egressBytesPerBot = Math.round(totalEgressBytes / activeBotsTested);

    // Real human playing Ch 1-3 takes ~45 minutes; autosave every 25s + milestones ≈ ~3-4 req/min.
    const estimatedHumanReqPerMinPerPlayer = Math.round(((requestsPerBot / 45) + 2.4) * 10) / 10;

    const notes: string[] = [];
    const sbErrors = this.samples.filter((s) => s.endpoint.startsWith('sb:') && !s.ok).length;
    const rateLimits = this.samples.filter((s) => s.rateLimited).length;
    if (rateLimits > 0) {
      notes.push(`Observed ${rateLimits} rate-limited (429) responses — check Supabase Auth/API rate limits.`);
    } else if (sbErrors === 0 && totalRequests > 0) {
      notes.push(`Zero Supabase errors across ${totalRequests} requests (${requestsPerSecond} req/s peak burst).`);
    }
    if (avgFinalSaveBytes > 0) {
      const kb = (avgFinalSaveBytes / 1024).toFixed(1);
      notes.push(`Average Ch 3 cloud save JSON size is ${kb} KB (~${Math.round(avgFinalSaveBytes * saveUpsertsPerBot / 1024)} KB DB write volume per Ch 1-3 run).`);
    }
    if (egressBytesPerBot > 0) {
      const mbPerPlayer = egressBytesPerBot / (1024 * 1024);
      notes.push(`Measured boot + session egress ≈ ${mbPerPlayer.toFixed(2)} MB per bot (mostly static Cloudflare assets if enabled).`);
    }

    return {
      activeBotsTested,
      wallClockSeconds: Math.round(wallClockSeconds * 100) / 100,
      totalRequests,
      requestsPerSecond,
      requestsPerBot,
      saveUpsertsPerBot,
      avgFinalSaveBytes,
      totalEgressBytes,
      egressBytesPerBot,
      estimatedHumanReqPerMinPerPlayer,
      notes,
    };
  }
}
