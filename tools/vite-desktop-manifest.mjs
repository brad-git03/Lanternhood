import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const IGNORED_TOP_LEVEL = new Set([
  'admin',
  'sw.js',
  'wrangler.json',
  '.assetsignore',
  'desktop-patch.json',
  'manifest.webmanifest',
]);

function shouldInclude(relPosix) {
  const firstSegment = relPosix.split('/')[0];
  if (IGNORED_TOP_LEVEL.has(firstSegment)) return false;
  if (firstSegment.startsWith('workbox-') && firstSegment.endsWith('.js')) return false;
  if (relPosix.endsWith('.map')) return false;
  return true;
}

function walkFiles(rootDir, currentDir = rootDir, out = []) {
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(rootDir, full, out);
    } else if (entry.isFile()) {
      const rel = path.relative(rootDir, full).split(path.sep).join('/');
      if (shouldInclude(rel)) {
        out.push({ rel, full });
      }
    }
  }
  return out;
}

/**
 * Generates `dist/desktop-patch.json` after Vite finishes writing the bundle.
 * Both `npm run deploy` (Cloudflare) and `npm run build:desktop` emit this manifest so
 * the Electron launcher can diff hashes and download only changed files.
 */
export function desktopPatchManifest(appVersion) {
  let outDir = 'dist';
  return {
    name: 'desktop-patch-manifest',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir || 'dist');
    },
    closeBundle() {
      if (!fs.existsSync(outDir)) return;
      const entries = walkFiles(outDir).sort((a, b) => a.rel.localeCompare(b.rel));
      /** @type {Record<string, { sha256: string; size: number }>} */
      const files = {};
      const aggregate = crypto.createHash('sha256');

      for (const { rel, full } of entries) {
        const buf = fs.readFileSync(full);
        const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
        files[rel] = { sha256, size: buf.length };
        aggregate.update(`${rel}:${sha256}\n`);
      }

      const manifest = {
        schemaVersion: 1,
        appVersion: appVersion || '0.1.0',
        buildHash: aggregate.digest('hex').slice(0, 16),
        builtAt: new Date().toISOString(),
        files,
      };

      fs.writeFileSync(
        path.join(outDir, 'desktop-patch.json'),
        JSON.stringify(manifest),
        'utf8',
      );
    },
  };
}
