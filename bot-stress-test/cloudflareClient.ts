import type { MetricsCollector } from './metrics';

export interface CloudflareBootResult {
  ok: boolean;
  htmlBytes: number;
  assetCount: number;
  totalAssetBytes: number;
  errors: string[];
}

function extractBootAssetPaths(html: string): string[] {
  const paths = new Set<string>();
  const scriptRegex = /<script[^>]+src=["']([^"']+)["']/gi;
  const linkRegex = /<link[^>]+rel=["'](?:stylesheet|modulepreload)["'][^>]+href=["']([^"']+)["']/gi;

  for (const regex of [scriptRegex, linkRegex]) {
    let match: RegExpExecArray | null;
    while ((match = regex.exec(html)) !== null) {
      const href = match[1]?.trim();
      if (!href || href.startsWith('data:')) continue;
      paths.add(href);
    }
  }
  return Array.from(paths).slice(0, 12);
}

/**
 * Simulates a player's browser cold-loading the live Cloudflare Workers web app:
 * fetches index.html and then fetches discovered JS/CSS bundles in parallel.
 */
export async function fetchCloudflareBoot(
  botId: string,
  siteUrl: string,
  metrics: MetricsCollector,
): Promise<CloudflareBootResult> {
  const errors: string[] = [];
  const normalizedBase = siteUrl.replace(/\/+$/, '');
  const htmlUrl = `${normalizedBase}/`;

  const htmlRes = await metrics.measure(botId, 'cf:html', async () => {
    const response = await fetch(htmlUrl, {
      headers: {
        'User-Agent': 'TheLastLantern-BotStressTest/1.0',
        'Cache-Control': 'no-cache',
      },
    });
    const text = await response.text();
    const bytes = Buffer.byteLength(text, 'utf8');
    return {
      ok: response.ok,
      value: { text, bytes },
      statusCode: response.status,
      rateLimited: response.status === 429,
      bytesReceived: bytes,
      error: response.ok ? undefined : `HTTP ${response.status} ${response.statusText}`,
    };
  });

  if (!htmlRes.ok || !htmlRes.value) {
    errors.push(`cf:html failed: ${htmlRes.error ?? 'unknown'}`);
    return { ok: false, htmlBytes: 0, assetCount: 0, totalAssetBytes: 0, errors };
  }

  const assetPaths = extractBootAssetPaths(htmlRes.value.text);
  let totalAssetBytes = 0;

  await Promise.all(
    assetPaths.map(async (rawPath) => {
      const targetUrl = new URL(rawPath, `${normalizedBase}/`).toString();
      const res = await metrics.measure(botId, 'cf:asset', async () => {
        const response = await fetch(targetUrl, {
          headers: {
            'User-Agent': 'TheLastLantern-BotStressTest/1.0',
            'Cache-Control': 'no-cache',
          },
        });
        const buf = await response.arrayBuffer();
        return {
          ok: response.ok,
          value: buf.byteLength,
          statusCode: response.status,
          rateLimited: response.status === 429,
          bytesReceived: buf.byteLength,
          error: response.ok ? undefined : `HTTP ${response.status} on ${rawPath}`,
        };
      });
      if (res.ok && typeof res.value === 'number') {
        totalAssetBytes += res.value;
      } else {
        errors.push(`cf:asset (${rawPath}) failed: ${res.error ?? 'unknown'}`);
      }
    }),
  );

  return {
    ok: errors.length === 0,
    htmlBytes: htmlRes.value.bytes,
    assetCount: assetPaths.length,
    totalAssetBytes,
    errors,
  };
}
