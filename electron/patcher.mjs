import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_PATCH_BASE_URL = 'https://lanternhood.the-last-lantern.workers.dev';
const MANIFEST_TIMEOUT_MS = 6000;
const FILE_TIMEOUT_MS = 20000;
const DOWNLOAD_CONCURRENCY = 6;

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || !parsed.files || typeof parsed.files !== 'object') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function isDirWritable(dirPath) {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    const probe = path.join(dirPath, `.write-test-${process.pid}-${Date.now()}`);
    fs.writeFileSync(probe, 'ok', 'utf8');
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function sha256File(filePath) {
  try {
    return sha256Buffer(fs.readFileSync(filePath));
  } catch {
    return null;
  }
}

function toSafeRelPosix(relPath) {
  const normalized = path.posix.normalize(`/${String(relPath).replace(/\\/g, '/')}`).replace(/^\/+/, '');
  if (!normalized || normalized.startsWith('..') || normalized.includes('/../')) {
    return null;
  }
  return normalized;
}

async function fetchWithTimeout(url, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { cache: 'no-store', signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function walkRelFiles(rootDir, currentDir = rootDir, out = []) {
  if (!fs.existsSync(currentDir)) return out;
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      walkRelFiles(rootDir, full, out);
    } else if (entry.isFile()) {
      out.push(path.relative(rootDir, full).split(path.sep).join('/'));
    }
  }
  return out;
}

function removeEmptyDirs(dirPath, stopAt) {
  if (dirPath === stopAt || !fs.existsSync(dirPath)) return;
  try {
    const entries = fs.readdirSync(dirPath);
    if (entries.length === 0) {
      fs.rmdirSync(dirPath);
      removeEmptyDirs(path.dirname(dirPath), stopAt);
    }
  } catch {
    // Ignore cleanup errors.
  }
}

/**
 * Manages live delta hot-patching for the Electron desktop app.
 * Prefers `<install-dir>\patch\` (writable in Program Files via NSIS icacls hook, or portable dir)
 * and falls back to `%APPDATA%\The Last Lantern\patch\` if the install directory is read-only.
 */
export function createPatcher({ distDir, exeDir, userDataDir, isPackaged, patchBaseUrl }) {
  const baseUrl = (patchBaseUrl || process.env.DESKTOP_PATCH_URL || DEFAULT_PATCH_BASE_URL).replace(/\/+$/, '');

  const preferredDir = isPackaged ? path.join(exeDir, 'patch') : path.join(userDataDir, 'patch');
  const fallbackDir = path.join(userDataDir, 'patch');
  const patchDir = isDirWritable(preferredDir) ? preferredDir : (isDirWritable(fallbackDir) ? fallbackDir : fallbackDir);
  const filesDir = path.join(patchDir, 'files');
  const activeManifestPath = path.join(patchDir, 'active-manifest.json');

  const bundledManifest = readJsonSafe(path.join(distDir, 'desktop-patch.json'));
  let activeManifest = readJsonSafe(activeManifestPath);

  // If the bundled app was reinstalled with a newer version than an older active patch, discard stale patch.
  if (activeManifest && bundledManifest && activeManifest.builtAt && bundledManifest.builtAt) {
    if (bundledManifest.builtAt > activeManifest.builtAt) {
      activeManifest = null;
      try {
        if (fs.existsSync(activeManifestPath)) fs.unlinkSync(activeManifestPath);
      } catch {
        // Ignore.
      }
    }
  }

  function getActiveInfo() {
    const current = activeManifest ?? bundledManifest;
    return {
      buildHash: current?.buildHash ?? 'bundled',
      appVersion: current?.appVersion ?? '0.1.0',
      builtAt: current?.builtAt ?? null,
      patchDir,
      patched: Boolean(activeManifest && activeManifest.buildHash !== bundledManifest?.buildHash),
      patchBaseUrl: baseUrl,
    };
  }

  function resolveFilePath(relPosix) {
    const safeRel = toSafeRelPosix(relPosix);
    if (!safeRel) return null;

    if (activeManifest && activeManifest.files[safeRel]) {
      const targetEntry = activeManifest.files[safeRel];
      const bundledEntry = bundledManifest?.files?.[safeRel];
      // Reuse bundled file directly when hash matches to avoid duplicating unchanged assets.
      if (bundledEntry && bundledEntry.sha256 === targetEntry.sha256) {
        const bundledPath = path.resolve(distDir, safeRel);
        if (bundledPath.startsWith(distDir) && fs.existsSync(bundledPath)) {
          return bundledPath;
        }
      }
      const patchedPath = path.resolve(filesDir, safeRel);
      if (patchedPath.startsWith(filesDir) && fs.existsSync(patchedPath)) {
        return patchedPath;
      }
    }

    const bundledPath = path.resolve(distDir, safeRel);
    if (bundledPath.startsWith(distDir) && fs.existsSync(bundledPath) && fs.statSync(bundledPath).isFile()) {
      return bundledPath;
    }

    return null;
  }

  async function syncPatch(onProgress) {
    const emit = (payload) => {
      try {
        onProgress?.(payload);
      } catch {
        // Ignore progress listener errors.
      }
    };

    emit({ phase: 'checking', message: 'Checking for updates…', progress: 0 });

    let remote;
    try {
      const res = await fetchWithTimeout(`${baseUrl}/desktop-patch.json?t=${Date.now()}`, MANIFEST_TIMEOUT_MS);
      if (!res.ok) {
        emit({ phase: 'done', message: 'Starting game…', progress: 1 });
        return { status: 'offline', error: `HTTP ${res.status}`, info: getActiveInfo() };
      }
      remote = await res.json();
      if (!remote || remote.schemaVersion !== 1 || !remote.buildHash || !remote.files) {
        emit({ phase: 'done', message: 'Starting game…', progress: 1 });
        return { status: 'offline', error: 'Invalid patch manifest', info: getActiveInfo() };
      }
    } catch (err) {
      emit({ phase: 'done', message: 'Offline mode — starting game…', progress: 1 });
      return {
        status: 'offline',
        error: err instanceof Error ? err.message : 'Network error',
        info: getActiveInfo(),
      };
    }

    const currentHash = activeManifest?.buildHash ?? bundledManifest?.buildHash ?? null;
    if (currentHash && remote.buildHash === currentHash) {
      emit({ phase: 'done', message: 'Up to date!', progress: 1 });
      return { status: 'up-to-date', downloadedFiles: 0, downloadedBytes: 0, info: getActiveInfo() };
    }

    // If remote matches the bundled build, clear any old patch overlay.
    if (bundledManifest && remote.buildHash === bundledManifest.buildHash) {
      activeManifest = null;
      try {
        if (fs.existsSync(activeManifestPath)) fs.unlinkSync(activeManifestPath);
      } catch {
        // Ignore.
      }
      emit({ phase: 'done', message: 'Up to date!', progress: 1 });
      return { status: 'up-to-date', downloadedFiles: 0, downloadedBytes: 0, info: getActiveInfo() };
    }

    // Compute exact list of files that need downloading.
    const toDownload = [];
    let totalBytes = 0;
    for (const [rawRel, meta] of Object.entries(remote.files)) {
      const safeRel = toSafeRelPosix(rawRel);
      if (!safeRel || !meta || typeof meta.sha256 !== 'string') continue;

      // Already identical in bundled dist/? Skip download.
      const bundledMeta = bundledManifest?.files?.[safeRel];
      if (bundledMeta && bundledMeta.sha256 === meta.sha256) {
        continue;
      }

      // Already downloaded and hash-verified in patch/files/? Skip download.
      const cachedPath = path.resolve(filesDir, safeRel);
      if (cachedPath.startsWith(filesDir) && fs.existsSync(cachedPath)) {
        if (sha256File(cachedPath) === meta.sha256) {
          continue;
        }
      }

      const size = Number.isFinite(meta.size) ? meta.size : 0;
      toDownload.push({ rel: safeRel, sha256: meta.sha256, size });
      totalBytes += size;
    }

    let doneFiles = 0;
    let doneBytes = 0;

    if (toDownload.length > 0) {
      fs.mkdirSync(filesDir, { recursive: true });
      emit({
        phase: 'downloading',
        message: `Downloading update (0 / ${toDownload.length} files)…`,
        doneFiles: 0,
        totalFiles: toDownload.length,
        doneBytes: 0,
        totalBytes,
        progress: 0,
      });

      let cursor = 0;
      let downloadError = null;

      const worker = async () => {
        while (cursor < toDownload.length && !downloadError) {
          const item = toDownload[cursor++];
          const destPath = path.resolve(filesDir, item.rel);
          if (!destPath.startsWith(filesDir)) continue;
          const tmpPath = `${destPath}.tmp`;
          try {
            const url = `${baseUrl}/${item.rel.split('/').map(encodeURIComponent).join('/')}`;
            const res = await fetchWithTimeout(url, FILE_TIMEOUT_MS);
            if (!res.ok) {
              throw new Error(`Failed to download ${item.rel} (HTTP ${res.status})`);
            }
            const buf = Buffer.from(await res.arrayBuffer());
            if (sha256Buffer(buf) !== item.sha256) {
              throw new Error(`Checksum mismatch for ${item.rel}`);
            }
            fs.mkdirSync(path.dirname(destPath), { recursive: true });
            fs.writeFileSync(tmpPath, buf);
            fs.renameSync(tmpPath, destPath);

            doneFiles += 1;
            doneBytes += buf.length;
            const progress = totalBytes > 0 ? Math.min(1, doneBytes / totalBytes) : doneFiles / toDownload.length;
            emit({
              phase: 'downloading',
              message: `Downloading update (${doneFiles} / ${toDownload.length} files)…`,
              doneFiles,
              totalFiles: toDownload.length,
              doneBytes,
              totalBytes,
              progress,
            });
          } catch (err) {
            try {
              if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
            } catch {
              // Ignore.
            }
            downloadError = err instanceof Error ? err : new Error(String(err));
          }
        }
      };

      const workers = Array.from({ length: Math.min(DOWNLOAD_CONCURRENCY, toDownload.length) }, () => worker());
      await Promise.all(workers);

      if (downloadError) {
        emit({ phase: 'done', message: 'Update interrupted — starting current version…', progress: 1 });
        return { status: 'error', error: downloadError.message, info: getActiveInfo() };
      }
    }

    // Atomically activate the verified patch manifest.
    try {
      fs.mkdirSync(patchDir, { recursive: true });
      const tmpManifest = `${activeManifestPath}.tmp`;
      fs.writeFileSync(tmpManifest, JSON.stringify(remote), 'utf8');
      fs.renameSync(tmpManifest, activeManifestPath);
      activeManifest = remote;
    } catch (err) {
      return {
        status: 'error',
        error: err instanceof Error ? err.message : 'Could not save patch manifest',
        info: getActiveInfo(),
      };
    }

    // Prune orphaned files from earlier patches so disk usage stays clean.
    try {
      for (const existingRel of walkRelFiles(filesDir)) {
        const remoteMeta = remote.files[existingRel];
        const bundledMeta = bundledManifest?.files?.[existingRel];
        const stillNeeded = Boolean(remoteMeta && (!bundledMeta || bundledMeta.sha256 !== remoteMeta.sha256));
        if (!stillNeeded) {
          const full = path.resolve(filesDir, existingRel);
          if (full.startsWith(filesDir) && fs.existsSync(full)) {
            fs.unlinkSync(full);
            removeEmptyDirs(path.dirname(full), filesDir);
          }
        }
      }
    } catch {
      // Non-fatal cleanup error.
    }

    emit({ phase: 'done', message: 'Update complete! Launching…', progress: 1 });
    return {
      status: 'updated',
      downloadedFiles: doneFiles,
      downloadedBytes: doneBytes,
      info: getActiveInfo(),
    };
  }

  return {
    patchDir,
    getActiveInfo,
    resolveFilePath,
    syncPatch,
  };
}
