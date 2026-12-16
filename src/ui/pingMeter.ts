import { Capacitor } from '@capacitor/core';

export type PerfTier = 'good' | 'warn' | 'lag';
export type PingEnv = 'local' | 'live';

export interface PingTarget {
  url: string;
  host: string;
  env: PingEnv;
}

export interface PingSample {
  status: 'pending' | 'ok' | 'offline';
  ms: number | null;
  target: PingTarget;
}

const DEFAULT_PUBLIC_ORIGIN = 'https://lanternhood.workers.dev';
const TIER_RANK: Record<PerfTier, number> = { good: 0, warn: 1, lag: 2 };

export const PING_POLL_MS = 5000;
export const PING_TIMEOUT_MS = 4000;

export function isLocalHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '0.0.0.0') {
    return true;
  }
  if (host.endsWith('.local')) return true;
  if (host.startsWith('10.') || host.startsWith('192.168.')) return true;
  const m = /^172\.(\d+)\./.exec(host);
  if (m) {
    const second = Number(m[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export interface ResolvePingTargetOptions {
  isNative?: boolean;
  publicSiteUrl?: string;
  locationOrigin?: string;
}

function readPublicSiteUrl(): string {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
  return (env?.VITE_PUBLIC_SITE_URL ?? '').trim();
}

export function resolvePingTarget(opts: ResolvePingTargetOptions = {}): PingTarget {
  const isNative = opts.isNative ?? Capacitor.isNativePlatform();
  const configured = (opts.publicSiteUrl ?? readPublicSiteUrl()).replace(/\/+$/, '');
  const webOrigin =
    opts.locationOrigin ??
    (typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null'
      ? window.location.origin
      : DEFAULT_PUBLIC_ORIGIN);

  const base = isNative ? (configured || DEFAULT_PUBLIC_ORIGIN) : webOrigin.replace(/\/+$/, '');

  let host = base;
  let hostname = '';
  try {
    const parsed = new URL(base);
    host = parsed.host;
    hostname = parsed.hostname;
  } catch {
    // Keep raw base if URL parsing fails in unusual environments.
  }

  return {
    url: `${base}/ping.txt`,
    host,
    env: isLocalHost(hostname) ? 'local' : 'live',
  };
}

export function fpsTier(fps: number): PerfTier {
  return fps >= 50 ? 'good' : fps >= 30 ? 'warn' : 'lag';
}

export function pingTier(sample: PingSample): PerfTier | null {
  if (sample.status === 'pending') return null;
  if (sample.status === 'offline' || sample.ms === null) return 'lag';
  if (sample.ms < 100) return 'good';
  if (sample.ms <= 250) return 'warn';
  return 'lag';
}

export function worstTier(a: PerfTier | null, b: PerfTier | null): PerfTier {
  if (a === null && b === null) return 'good';
  if (a === null) return b!;
  if (b === null) return a;
  return TIER_RANK[a] >= TIER_RANK[b] ? a : b;
}

export function formatPingShort(sample: PingSample): string {
  if (sample.status === 'pending') return '-- ms';
  if (sample.status === 'offline' || sample.ms === null) return 'Offline';
  return `${sample.ms} ms`;
}

export function formatPerfLabel(fps: number | null, ping: PingSample): string {
  const fpsPart = fps === null ? '-- FPS' : `${fps} FPS`;
  return `${fpsPart} · ${formatPingShort(ping)}`;
}

export function formatPerfTooltip(fps: number | null, maxFrameMs: number, ping: PingSample): string {
  const fpsPart =
    fps === null ? 'FPS measuring' : `${fps} FPS · max frame ${maxFrameMs.toFixed(1)} ms`;
  const envLabel = ping.target.env === 'local' ? 'Local' : 'Live';
  const pingPart =
    ping.status === 'pending'
      ? `Ping measuring (${envLabel}: ${ping.target.host})`
      : ping.status === 'offline' || ping.ms === null
        ? `Ping Offline (${envLabel}: ${ping.target.host})`
        : `Ping ${ping.ms} ms (${envLabel}: ${ping.target.host})`;
  return `${fpsPart} · ${pingPart}`;
}

export interface MeasurePingOptions {
  fetchFn?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
  isOnline?: boolean;
  signal?: AbortSignal;
}

export async function measurePing(
  target: PingTarget,
  opts: MeasurePingOptions = {},
): Promise<PingSample | null> {
  const isOnline = opts.isOnline ?? (typeof navigator !== 'undefined' ? navigator.onLine : true);
  if (!isOnline) {
    return { status: 'offline', ms: null, target };
  }

  const fetchFn = opts.fetchFn ?? fetch;
  const now = opts.now ?? (() => performance.now());
  const timeoutMs = opts.timeoutMs ?? PING_TIMEOUT_MS;

  const controller = new AbortController();
  let timedOut = false;
  const onParentAbort = () => controller.abort();
  if (opts.signal) {
    if (opts.signal.aborted) return null;
    opts.signal.addEventListener('abort', onParentAbort, { once: true });
  }

  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const separator = target.url.includes('?') ? '&' : '?';
  const probeUrl = `${target.url}${separator}t=${Date.now()}`;
  const start = now();

  try {
    const res = await fetchFn(probeUrl, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    const elapsed = Math.max(1, Math.round(now() - start));
    if (!res.ok) {
      return { status: 'offline', ms: null, target };
    }
    return { status: 'ok', ms: elapsed, target };
  } catch {
    if (opts.signal?.aborted && !timedOut) {
      return null;
    }
    return { status: 'offline', ms: null, target };
  } finally {
    globalThis.clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onParentAbort);
  }
}
