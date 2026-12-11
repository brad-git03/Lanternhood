import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const SIMPLE_ID = /^[a-z0-9][a-z0-9-]*$/;
const SKIP = new Set(['source', 'sources', 'backups', 'originals', 'variants']);
const sheetManifest = (name) => name === 'weapon-grips.json' || /(?:^|-)animation(?:-and-equipment)?\.json$/.test(name);
const rank = (file) => file.endsWith('/animation-and-equipment.json') ? 4
  : file.endsWith('-modular-animation.json') ? 3 : file.endsWith('/weapon-grips.json') ? 2 : 1;
const title = (id) => id.split('-').map((part) => part[0].toUpperCase() + part.slice(1)).join(' ');

async function scan(folder, prefix = '') {
  const found = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const relative = prefix + entry.name;
    if (entry.isDirectory() && !SKIP.has(entry.name)) {
      found.push(...await scan(path.join(folder, entry.name), relative + '/'));
    } else if (entry.isFile() && /\.(?:png|json)$/i.test(entry.name)) {
      found.push(relative);
    }
  }
  return found.sort();
}

export async function discoverCharacterKits(root) {
  const kits = [];
  const rootDir = path.join(root, 'assets', 'characters');
  const directories = await readdir(rootDir, { withFileTypes: true });
  for (const entry of directories) {
    if (!entry.isDirectory() || !SIMPLE_ID.test(entry.name)) continue;
    const id = entry.name;
    const folder = path.join(rootDir, id);
    const files = await scan(folder);
    const candidates = files.filter((f) => !f.split('/').includes('weapons') && sheetManifest(path.basename(f)))
      .sort((a,b) => rank(b)-rank(a) || a.localeCompare(b));
    const candidatesWithData = await Promise.all(candidates.map(async (file) => {
      try {
        const raw = JSON.parse((await readFile(path.join(folder,file), 'utf8')).replace(/^\uFEFF/, ''));
        return Number.isInteger(raw.frameSize?.width) && Number.isInteger(raw.frameSize?.height)
          && (raw.clips || raw.frames) ? { file, name: raw.name } : null;
      } catch {
        return null;
      }
    }));
    const manifests = candidatesWithData.filter(Boolean);
    if (!manifests.length) continue;
    const weapons = files.filter((f) => f.endsWith('/weapon.json') && f.split('/').includes('weapons'));
    const baselineFolder = 'source/equipment-alignment-base';
    const baseline = await readdir(path.join(folder, baselineFolder)).catch((error) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    kits.push({
      id, name: manifests[0].name ?? title(id), manifests: manifests.map(({file}) => file),
      images: files.filter((f) => f.endsWith('.png')), weapons,
      skillManifests: files.filter((f) => f.endsWith('/skill-animations.json')),
      baseline: Object.fromEntries(baseline.filter((f) => f.endsWith('.png') || f === 'animation-and-equipment.json')
        .sort().map((f) => ['modular/' + f, baselineFolder + '/' + f])),
    });
  }
  return kits.sort((a,b) => a.name.localeCompare(b.name));
}

export function characterAlignmentLibrary() {
  return {
    name: 'character-alignment-library',
    configureServer(server) {
      server.middlewares.use('/__tools/character-alignment', async (req,res) => {
        if (req.method !== 'GET') { res.statusCode=405; res.end(); return; }
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        try {
          res.end(JSON.stringify(await discoverCharacterKits(server.config.root)));
        } catch (error) {
          res.statusCode=500;
          res.end(JSON.stringify({ error: error.message }));
        }
      });
    },
  };
}
