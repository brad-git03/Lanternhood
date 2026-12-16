import { describe, expect, it } from 'vitest';
import {
  formatPerfLabel,
  formatPerfTooltip,
  formatPingShort,
  fpsTier,
  isLocalHost,
  measurePing,
  pingTier,
  resolvePingTarget,
  worstTier,
  type PingSample,
} from './pingMeter';

describe('pingMeter', () => {
  it('classifies local vs deployed hostnames', () => {
    expect(isLocalHost('localhost')).toBe(true);
    expect(isLocalHost('127.0.0.1')).toBe(true);
    expect(isLocalHost('[::1]')).toBe(true);
    expect(isLocalHost('192.168.1.42')).toBe(true);
    expect(isLocalHost('10.0.0.5')).toBe(true);
    expect(isLocalHost('172.16.0.1')).toBe(true);
    expect(isLocalHost('devbox.local')).toBe(true);

    expect(isLocalHost('lanternhood.workers.dev')).toBe(false);
    expect(isLocalHost('play.thelastlantern.com')).toBe(false);
    expect(isLocalHost('172.32.0.1')).toBe(false);
  });

  it('resolves ping target for local web, deployed web, and native Capacitor', () => {
    expect(
      resolvePingTarget({
        isNative: false,
        locationOrigin: 'http://localhost:5173',
      }),
    ).toEqual({
      url: 'http://localhost:5173/ping.txt',
      host: 'localhost:5173',
      env: 'local',
    });

    expect(
      resolvePingTarget({
        isNative: false,
        locationOrigin: 'https://lanternhood.workers.dev',
      }),
    ).toEqual({
      url: 'https://lanternhood.workers.dev/ping.txt',
      host: 'lanternhood.workers.dev',
      env: 'live',
    });

    expect(
      resolvePingTarget({
        isNative: true,
        publicSiteUrl: 'https://play.lanternhold.gg/',
        locationOrigin: 'https://localhost',
      }),
    ).toEqual({
      url: 'https://play.lanternhold.gg/ping.txt',
      host: 'play.lanternhold.gg',
      env: 'live',
    });

    expect(
      resolvePingTarget({
        isNative: true,
        publicSiteUrl: '',
        locationOrigin: 'https://localhost',
      }),
    ).toEqual({
      url: 'https://lanternhood.workers.dev/ping.txt',
      host: 'lanternhood.workers.dev',
      env: 'live',
    });
  });

  it('computes FPS, ping, and combined worst-of-both tiers', () => {
    const target = resolvePingTarget({ isNative: false, locationOrigin: 'http://localhost:5173' });

    expect(fpsTier(60)).toBe('good');
    expect(fpsTier(50)).toBe('good');
    expect(fpsTier(49)).toBe('warn');
    expect(fpsTier(30)).toBe('warn');
    expect(fpsTier(29)).toBe('lag');

    expect(pingTier({ status: 'pending', ms: null, target })).toBeNull();
    expect(pingTier({ status: 'ok', ms: 12, target })).toBe('good');
    expect(pingTier({ status: 'ok', ms: 99, target })).toBe('good');
    expect(pingTier({ status: 'ok', ms: 100, target })).toBe('warn');
    expect(pingTier({ status: 'ok', ms: 250, target })).toBe('warn');
    expect(pingTier({ status: 'ok', ms: 251, target })).toBe('lag');
    expect(pingTier({ status: 'offline', ms: null, target })).toBe('lag');

    expect(worstTier('good', null)).toBe('good');
    expect(worstTier('good', 'warn')).toBe('warn');
    expect(worstTier('warn', 'lag')).toBe('lag');
    expect(worstTier('lag', 'good')).toBe('lag');
    expect(worstTier(null, null)).toBe('good');
  });

  it('formats combined HUD label and Local/Live tooltips', () => {
    const localTarget = resolvePingTarget({ isNative: false, locationOrigin: 'http://localhost:5173' });
    const liveTarget = resolvePingTarget({ isNative: false, locationOrigin: 'https://lanternhood.workers.dev' });

    const pending: PingSample = { status: 'pending', ms: null, target: localTarget };
    expect(formatPingShort(pending)).toBe('-- ms');
    expect(formatPerfLabel(null, pending)).toBe('-- FPS · -- ms');
    expect(formatPerfTooltip(null, 0, pending)).toBe(
      'FPS measuring · Ping measuring (Local: localhost:5173)',
    );

    const localOk: PingSample = { status: 'ok', ms: 8, target: localTarget };
    expect(formatPerfLabel(60, localOk)).toBe('60 FPS · 8 ms');
    expect(formatPerfTooltip(60, 16.7, localOk)).toBe(
      '60 FPS · max frame 16.7 ms · Ping 8 ms (Local: localhost:5173)',
    );

    const liveOffline: PingSample = { status: 'offline', ms: null, target: liveTarget };
    expect(formatPerfLabel(58, liveOffline)).toBe('58 FPS · Offline');
    expect(formatPerfTooltip(58, 18.2, liveOffline)).toBe(
      '58 FPS · max frame 18.2 ms · Ping Offline (Live: lanternhood.workers.dev)',
    );
  });

  it('measures ping with cache-busting and handles offline, HTTP errors, and aborts', async () => {
    const target = resolvePingTarget({ isNative: false, locationOrigin: 'https://lanternhood.workers.dev' });

    let calledUrl = '';
    let calledInit: RequestInit | undefined;
    let tick = 1000;
    const okSample = await measurePing(target, {
      isOnline: true,
      now: () => {
        const current = tick;
        tick += 42;
        return current;
      },
      fetchFn: async (input, init) => {
        calledUrl = String(input);
        calledInit = init;
        return new Response('ok\n', { status: 200 });
      },
    });
    expect(calledUrl).toMatch(/^https:\/\/lanternhood\.workers\.dev\/ping\.txt\?t=\d+$/);
    expect(calledInit?.cache).toBe('no-store');
    expect(okSample).toEqual({ status: 'ok', ms: 42, target });

    const offlineNav = await measurePing(target, { isOnline: false });
    expect(offlineNav).toEqual({ status: 'offline', ms: null, target });

    const httpError = await measurePing(target, {
      isOnline: true,
      fetchFn: async () => new Response('err', { status: 503 }),
    });
    expect(httpError).toEqual({ status: 'offline', ms: null, target });

    const netError = await measurePing(target, {
      isOnline: true,
      fetchFn: async () => {
        throw new TypeError('Failed to fetch');
      },
    });
    expect(netError).toEqual({ status: 'offline', ms: null, target });

    const externalAbort = new AbortController();
    externalAbort.abort();
    const aborted = await measurePing(target, {
      isOnline: true,
      signal: externalAbort.signal,
      fetchFn: async () => new Response('ok', { status: 200 }),
    });
    expect(aborted).toBeNull();
  });
});
