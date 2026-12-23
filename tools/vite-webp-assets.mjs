import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const LOSSY_PATTERNS = [
  /\.jpe?g$/i,
  /(?:^|\/)assets\/cards\//i,
  /(?:^|\/)assets\/ui\/gacha\//i,
  /(?:^|\/)assets\/ui\/loading\//i,
  /(?:^|\/)assets\/generated\/crypt-room-empty-world\.png$/i,
  /(?:^|\/)assets\/crypt\/crypt-room-.*\.png$/i,
];

const SKIP_PATTERNS = [
  /(?:^|\/)icons\//i,
  /favicon/i,
  /apple-touch-icon/i,
];

function classifyImage(fileName, originalFileNames) {
  const candidates = [fileName, ...(originalFileNames || [])].map((s) => s.replace(/\\/g, '/'));
  if (candidates.some((c) => SKIP_PATTERNS.some((re) => re.test(c)))) {
    return null;
  }
  if (!/\.(?:png|jpe?g)$/i.test(fileName)) {
    return null;
  }
  if (candidates.some((c) => LOSSY_PATTERNS.some((re) => re.test(c)))) {
    return { mode: 'lossy', quality: 85 };
  }
  return { mode: 'lossless', quality: 80 };
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findPythonWithPillow() {
  const candidates = process.platform === 'win32'
    ? ['python', 'py', 'python3']
    : ['python3', 'python'];
  for (const cmd of candidates) {
    try {
      execFileSync(cmd, ['-c', 'import PIL'], { stdio: 'ignore' });
      return cmd;
    } catch {
      // try next candidate
    }
  }
  return null;
}

/**
 * Build-only Vite plugin that converts emitted PNG/JPG assets in `dist/` to WebP
 * using Pillow (tools/optimize-dist-images.py) with a content-hash disk cache.
 * Source files under `assets/` are never modified.
 */
export function webpAssets() {
  const rootDir = process.cwd();
  const cacheDir = resolve(rootDir, 'node_modules/.cache/dist-webp-v1');
  const scriptPath = resolve(rootDir, 'tools/optimize-dist-images.py');

  return {
    name: 'webp-assets',
    apply: 'build',
    generateBundle(_options, bundle) {
      if (!existsSync(scriptPath)) return;
      mkdirSync(cacheDir, { recursive: true });

      const entries = [];
      const jobs = [];
      let workDir = null;

      for (const [key, item] of Object.entries(bundle)) {
        if (item.type !== 'asset') continue;
        const spec = classifyImage(item.fileName, item.originalFileNames);
        if (!spec) continue;

        const buf = Buffer.isBuffer(item.source)
          ? item.source
          : Buffer.from(item.source);
        const hash = createHash('sha256').update(buf).digest('hex').slice(0, 20);
        const cacheBase = join(cacheDir, `${hash}-${spec.mode}-q${spec.quality}`);
        const outPath = `${cacheBase}.webp`;
        const keepPath = `${cacheBase}.keep`;

        entries.push({ key, item, buf, outPath, keepPath, mode: spec.mode });

        if (!existsSync(outPath) && !existsSync(keepPath)) {
          if (!workDir) workDir = mkdtempSync(join(tmpdir(), 'lantern-webp-'));
          const inPath = join(workDir, `${jobs.length}-${hash}.img`);
          writeFileSync(inPath, buf);
          jobs.push({
            in: inPath,
            out: outPath,
            keep: keepPath,
            mode: spec.mode,
            quality: spec.quality,
          });
        }
      }

      if (jobs.length > 0 && workDir) {
        const pythonCmd = findPythonWithPillow();
        if (!pythonCmd) {
          rmSync(workDir, { recursive: true, force: true });
          console.warn('[webp-assets] Python with Pillow not found; skipping WebP conversion.');
          return;
        }
        const jobsPath = join(workDir, 'jobs.json');
        writeFileSync(jobsPath, JSON.stringify(jobs));
        try {
          execFileSync(pythonCmd, [scriptPath, jobsPath], { stdio: 'inherit' });
        } finally {
          rmSync(workDir, { recursive: true, force: true });
        }
      }

      const renames = new Map();
      let origTotal = 0;
      let newTotal = 0;
      let converted = 0;

      for (const entry of entries) {
        origTotal += entry.buf.length;
        if (existsSync(entry.outPath)) {
          const webpBuf = readFileSync(entry.outPath);
          if (webpBuf.length > 0 && webpBuf.length < entry.buf.length) {
            const oldFileName = entry.item.fileName;
            const newFileName = oldFileName.replace(/\.(?:png|jpe?g)$/i, '.webp');
            delete bundle[entry.key];
            entry.item.fileName = newFileName;
            entry.item.source = webpBuf;
            bundle[newFileName] = entry.item;
            renames.set(oldFileName, newFileName);
            newTotal += webpBuf.length;
            converted++;
            continue;
          }
        }
        newTotal += entry.buf.length;
      }

      if (renames.size > 0) {
        // Rewrite exact asset filenames in all JS chunks and CSS/HTML text assets.
        // Keys are hashed filenames like `assets/foo-Ab12Cd34.png`, so matching the full
        // `assets/...` path (or basename when relative) is exact and safe.
        const byBase = new Map();
        for (const [oldPath, newPath] of renames) {
          byBase.set(oldPath, newPath);
          const oldBase = oldPath.split('/').pop();
          const newBase = newPath.split('/').pop();
          if (oldBase && newBase && oldBase !== oldPath) {
            byBase.set(oldBase, newBase);
          }
        }
        const pattern = new RegExp(
          [...byBase.keys()].sort((a, b) => b.length - a.length).map(escapeRegExp).join('|'),
          'g',
        );

        for (const item of Object.values(bundle)) {
          if (item.type === 'chunk') {
            item.code = item.code.replace(pattern, (m) => byBase.get(m) ?? m);
          } else if (
            item.type === 'asset' &&
            typeof item.source === 'string' &&
            /\.(?:css|html|json|webmanifest|js)$/i.test(item.fileName)
          ) {
            item.source = item.source.replace(pattern, (m) => byBase.get(m) ?? m);
          }
        }
      }

      const savedPct = origTotal > 0 ? ((1 - newTotal / origTotal) * 100).toFixed(1) : '0.0';
      const origMB = (origTotal / 1024 / 1024).toFixed(2);
      const newMB = (newTotal / 1024 / 1024).toFixed(2);
      console.log(
        `[webp-assets] Converted ${converted}/${entries.length} images (${jobs.length} fresh, ${entries.length - jobs.length} cached): ${origMB} MB -> ${newMB} MB (-${savedPct}%)`,
      );
    },
  };
}
