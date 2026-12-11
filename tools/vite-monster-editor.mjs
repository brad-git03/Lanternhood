// Dev-only Vite plugin for previews/monster-editor.html.
//
// GET  /__tools/monsters                 -> { monsters: [{ id, name, folder, manifest }] }
// GET  /__tools/monsters?monster=<id>    -> { monster, sheets: {action: path}, variants: [...], inGame }
// GET  /__tools/monsters?op=<id>         -> stored result of a save (the page re-reads it after a Vite reload)
// POST /__tools/monsters?monster=<id>    body { op, mode, variant, name, sheets: { action: base64 PNG } }
//   mode "save"    variant "default": overwrite the in-game sheets (originals backed up once)
//                  variant "<id>":    update that named variant (and the game, if it is in use)
//   mode "save-as" create a named variant from all sheets
//   mode "use"     copy a variant's sheets over the in-game sheets
// Variants live in assets/monsters/<monster>/variants/<id>/ beside a variant.json; the variant in use is
// recorded in variants/in-game.json. Originals are kept in assets/monsters/<monster>/originals/.
import { copyFile, mkdir, readFile, readdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_BODY = 40 * 1024 * 1024;
const SLUG = /^[a-z0-9][a-z0-9-]{0,40}$/;

const exists = (p) => access(p).then(() => true, () => false);
const readJson = async (p) => JSON.parse(await readFile(p, 'utf8'));
const slugify = (name) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

function pngSize(buf) {
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('Request too large'));
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function listMonsters(root) {
  const base = path.join(root, 'assets', 'monsters');
  const out = [];
  for (const entry of await readdir(base, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const files = await readdir(path.join(base, entry.name));
    const manifest = files.find((f) => f.endsWith('-animation.json'));
    if (!manifest) continue;
    const m = await readJson(path.join(base, entry.name, manifest));
    if (!m.sheetPattern || !m.clips) continue;
    out.push({ id: entry.name, name: m.name ?? entry.name, folder: `assets/monsters/${entry.name}`, manifest: `assets/monsters/${entry.name}/${manifest}` });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

async function monsterInfo(root, id) {
  const monster = (await listMonsters(root)).find((m) => m.id === id);
  if (!monster) throw new Error(`Unknown monster "${id}"`);
  const m = await readJson(path.join(root, monster.manifest));
  const sheets = Object.fromEntries(Object.keys(m.clips).map((a) => [a, m.sheetPattern.replace('{action}', a)]));
  const variantsDir = path.join(root, monster.folder, 'variants');
  const variants = [];
  if (await exists(variantsDir)) {
    for (const entry of await readdir(variantsDir, { withFileTypes: true })) {
      const meta = path.join(variantsDir, entry.name, 'variant.json');
      if (entry.isDirectory() && (await exists(meta))) {
        const v = await readJson(meta);
        variants.push({ id: entry.name, name: v.name ?? entry.name, updatedAt: v.updatedAt, folder: `${monster.folder}/variants/${entry.name}` });
      }
    }
  }
  variants.sort((a, b) => a.name.localeCompare(b.name));
  let inGame = 'default';
  const marker = path.join(variantsDir, 'in-game.json');
  if (await exists(marker)) inGame = (await readJson(marker)).id ?? 'default';
  return { monster: { ...monster, manifestData: m }, sheets, variants, inGame, variantsDir };
}

async function backupOriginals(root, info) {
  const originals = path.join(root, info.monster.folder, 'originals');
  const made = [];
  for (const file of Object.values(info.sheets)) {
    const target = path.join(originals, file);
    if (await exists(target)) continue;
    await mkdir(originals, { recursive: true });
    await copyFile(path.join(root, info.monster.folder, file), target);
    made.push(file);
  }
  return made.length ? `${info.monster.folder}/originals/` : null;
}

async function setInGame(info, id) {
  await mkdir(info.variantsDir, { recursive: true });
  await writeFile(path.join(info.variantsDir, 'in-game.json'), JSON.stringify({ id }, null, 2) + '\n');
}

async function save(root, monsterId, request) {
  const info = await monsterInfo(root, monsterId);
  const folder = path.join(root, info.monster.folder);
  const mode = request.mode;
  // Validate every uploaded sheet against the in-game sheet's size.
  const uploads = {};
  for (const [action, b64] of Object.entries(request.sheets ?? {})) {
    const file = info.sheets[action];
    if (!file) throw new Error(`${info.monster.name} has no "${action}" animation`);
    const png = Buffer.from(String(b64), 'base64');
    const size = pngSize(png);
    const current = pngSize(await readFile(path.join(folder, file)));
    if (!size) throw new Error(`${action}: not a PNG`);
    if (size.width !== current.width || size.height !== current.height) {
      throw new Error(`${file} must stay ${current.width} × ${current.height}`);
    }
    uploads[action] = png;
  }
  const now = new Date().toISOString();
  const written = [];
  let backup = null;
  const writeDefault = async (sheetBuffers) => {
    backup = await backupOriginals(root, info);
    for (const [action, png] of Object.entries(sheetBuffers)) {
      await writeFile(path.join(folder, info.sheets[action]), png);
      written.push(`${info.monster.folder}/${info.sheets[action]}`);
    }
  };
  const variantDir = (id) => path.join(info.variantsDir, id);
  const writeVariant = async (id, name, sheetBuffers, created) => {
    await mkdir(variantDir(id), { recursive: true });
    for (const [action, png] of Object.entries(sheetBuffers)) {
      await writeFile(path.join(variantDir(id), info.sheets[action]), png);
      written.push(`${info.monster.folder}/variants/${id}/${info.sheets[action]}`);
    }
    const metaPath = path.join(variantDir(id), 'variant.json');
    const old = (await exists(metaPath)) ? await readJson(metaPath) : {};
    await writeFile(metaPath, JSON.stringify({
      name, monster: monsterId, createdAt: old.createdAt ?? created ?? now, updatedAt: now,
    }, null, 2) + '\n');
  };
  const readVariant = async (id) => Object.fromEntries(await Promise.all(Object.entries(info.sheets)
    .map(async ([action, file]) => [action, await readFile(path.join(variantDir(id), file))])));

  if (mode === 'save' && request.variant === 'default') {
    await writeDefault(uploads);
    await setInGame(info, 'default');
    return { variant: 'default', written, backup, message: `Saved ${written.length} in-game sheet(s).` };
  }
  if (mode === 'save') {
    const id = String(request.variant);
    if (!info.variants.some((v) => v.id === id)) throw new Error(`No variant "${id}"`);
    const current = info.variants.find((v) => v.id === id);
    const name = String(request.name ?? '').trim() || current.name;
    await writeVariant(id, name, uploads);
    if (info.inGame === id) await writeDefault(await readVariant(id));
    return { variant: id, written, backup, message: `Saved “${name}”${info.inGame === id ? ' and updated the game' : ''}.` };
  }
  if (mode === 'save-as') {
    const name = String(request.name ?? '').trim();
    if (!name) throw new Error('Type a name for the new variant first.');
    const id = slugify(name);
    if (!SLUG.test(id)) throw new Error('Use letters or numbers in the name.');
    if (await exists(variantDir(id))) throw new Error(`A variant called “${name}” already exists.`);
    const missing = Object.keys(info.sheets).filter((a) => !uploads[a]);
    if (missing.length) throw new Error(`Missing sheets: ${missing.join(', ')}`);
    await writeVariant(id, name, uploads, now);
    return { variant: id, written, backup, message: `Created variant “${name}”.` };
  }
  if (mode === 'use') {
    const id = String(request.variant);
    if (id === 'default') {
      // Bring the untouched originals back, if a backup exists.
      const originals = path.join(folder, 'originals');
      const buffers = {};
      for (const [action, file] of Object.entries(info.sheets)) {
        if (!(await exists(path.join(originals, file)))) throw new Error('No originals backup yet; the in-game art is still the original.');
        buffers[action] = await readFile(path.join(originals, file));
      }
      await writeDefault(buffers);
      await setInGame(info, 'default');
      return { variant: 'default', written, backup, message: 'Restored the original monster in game.' };
    }
    if (!info.variants.some((v) => v.id === id)) throw new Error(`No variant "${id}"`);
    await writeDefault(await readVariant(id));
    await setInGame(info, id);
    return { variant: id, written, backup, message: `“${info.variants.find((v) => v.id === id).name}” is now the in-game ${info.monster.name}.` };
  }
  throw new Error(`Unknown mode "${mode}"`);
}

export function monsterEditor() {
  const results = new Map();
  let queue = Promise.resolve();
  return {
    name: 'monster-editor',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root;
      server.middlewares.use('/__tools/monsters', async (req, res) => {
        const url = new URL(req.url ?? '', 'http://localhost');
        const reply = (status, body) => {
          if (res.writableEnded) return;
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };
        try {
          if (req.method === 'GET') {
            const op = url.searchParams.get('op');
            if (op !== null) return results.has(op) ? reply(200, results.get(op)) : reply(404, { pending: true });
            const id = url.searchParams.get('monster');
            if (!id) return reply(200, { monsters: await listMonsters(root) });
            const info = await monsterInfo(root, id);
            delete info.variantsDir;
            return reply(200, info);
          }
          if (req.method !== 'POST') return reply(405, { error: 'Use GET or POST' });
          const id = url.searchParams.get('monster') ?? '';
          const request = JSON.parse((await readBody(req)).toString('utf8') || '{}');
          const op = String(request.op ?? '');
          // One save at a time, so double clicks never interleave file writes.
          const job = queue.then(() => save(root, id, request));
          queue = job.catch(() => {});
          let result;
          try {
            result = { ok: true, ...(await job) };
          } catch (e) {
            result = { ok: false, error: e.message };
          }
          if (op) {
            results.set(op, result);
            if (results.size > 20) results.delete(results.keys().next().value);
          }
          reply(result.ok ? 200 : 500, result);
        } catch (e) {
          reply(500, { ok: false, error: e.message });
        }
      });
    },
  };
}
