import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(process.cwd());
const dryRun = process.argv.includes('--dry-run');

function dirSizeBytes(targetPath) {
  if (!existsSync(targetPath)) return 0;
  const st = statSync(targetPath);
  if (!st.isDirectory()) return st.size;
  let total = 0;
  for (const entry of readdirSync(targetPath, { withFileTypes: true })) {
    const full = join(targetPath, entry.name);
    total += entry.isDirectory() ? dirSizeBytes(full) : statSync(full).size;
  }
  return total;
}

const targets = [
  'release',
  join('android', 'app', 'build'),
];

// Clean disposable release snapshots & archives inside .wrangler while keeping .wrangler/state and deploy metadata
const wranglerDir = join(root, '.wrangler');
if (existsSync(wranglerDir)) {
  for (const entry of readdirSync(wranglerDir)) {
    if (entry === 'state' || entry === 'deploy') continue;
    targets.push(join('.wrangler', entry));
  }
}

let reclaimed = 0;
let removedCount = 0;

for (const rel of targets) {
  const full = join(root, rel);
  if (!existsSync(full)) continue;
  const bytes = dirSizeBytes(full);
  reclaimed += bytes;
  removedCount++;
  const mb = (bytes / 1024 / 1024).toFixed(2);
  if (dryRun) {
    console.log(`[dry-run] Would delete ${rel} (${mb} MB)`);
  } else {
    rmSync(full, { recursive: true, force: true });
    console.log(`Deleted ${rel} (${mb} MB)`);
  }
}

const totalMB = (reclaimed / 1024 / 1024).toFixed(2);
if (removedCount === 0) {
  console.log('Storage is already clean (no disposable build/deploy caches found).');
} else {
  console.log(`${dryRun ? 'Would reclaim' : 'Reclaimed'} ${totalMB} MB across ${removedCount} target(s).`);
}
