// Dev-only Vite plugin behind previews/weapon-generator.html (the weapon editor).
//
// GET  /__tools/weapons?kit=<class>   class data, saved weapons and the in-game one
//                                     (tools/generate_weapon_sheets.py --describe).
// GET  /__tools/weapons?op=<id>       stored result of a POST, so the page can still report it
//                                     after Vite reloads it mid-save.
// POST /__tools/weapons?kit=<class>   JSON {op, mode, weapon, name, slots: {slot: base64 PNG}}
//   mode "save"     weapon "default": overwrite the class's in-game art (one-time backup in
//                   assets/characters/<class>/source/weapon-backups/), rebuild its prebaked sheets
//                   and mark the default as in game.
//                   weapon "<id>": update that named weapon's art and name and rebuild its sheets;
//                   if it is the in-game weapon, copy it over the default art too.
//   mode "save-as"  create a new named weapon from `name` (all slots required).
//   mode "use"      copy a named weapon's art over the default so the game uses it.
// Named weapons live in assets/characters/<class>/weapons/<id>/ (weapon.json + art + sheets).
// Art must keep the default weapon's size so its grip point still lines up.
import { spawn } from 'node:child_process';
import { access, copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const CLASSES = new Set(['lantern-warden', 'crimson-knight', 'wizard', 'priest', 'bard', 'rogue', 'miner']);
const SLUG = /^[a-z0-9][a-z0-9-]{0,40}$/;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_BODY = 4 * 1024 * 1024;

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

function python(root, args) {
  return new Promise((resolve, reject) => {
    const exe = process.env.PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
    const child = spawn(exe, ['tools/generate_weapon_sheets.py', ...args], { cwd: root });
    let out = '';
    let err = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => (err += chunk));
    child.on('error', (e) => reject(new Error(`Could not start ${exe}: ${e.message}`)));
    child.on('close', (code) => {
      if (code !== 0) return reject(new Error(err.trim() || `Generator exited with ${code}`));
      try {
        resolve(JSON.parse(out.trim().split('\n').pop() ?? '{}'));
      } catch {
        reject(new Error(out || err));
      }
    });
  });
}

const exists = (file) => access(file).then(() => true, () => false);
const slugify = (name) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 41);

async function saveAndGenerate(root, kit, request) {
  const { mode, weapon = 'default', slots = {} } = request;
  const info = await python(root, [kit, '--describe']);
  const desc = info.kit;
  const abs = (rel) => path.join(root, rel);
  const classDir = path.join(root, 'assets', 'characters', kit);
  const weaponsDir = path.join(classDir, 'weapons');
  const now = new Date().toISOString();
  const result = { saved: [], backups: [], written: [], warnings: [], notes: [] };

  // Validate every incoming PNG against the default weapon's size.
  const images = {};
  for (const [slot, b64] of Object.entries(slots)) {
    const meta = desc.slots[slot];
    if (!meta) throw new Error(`${desc.label} has no "${slot}" weapon`);
    const png = Buffer.from(String(b64), 'base64');
    const size = pngSize(png);
    if (!size) throw new Error(`${slot}: not a PNG`);
    if (size.width !== meta.width || size.height !== meta.height) {
      throw new Error(`${slot} art must stay ${meta.width} × ${meta.height} so the grip point still lines up`);
    }
    images[slot] = png;
  }

  const backupDefault = async (slot) => {
    const target = abs(desc.slots[slot].file);
    const backup = path.join(classDir, 'source', 'weapon-backups', path.basename(target));
    if (!(await exists(backup))) {
      await mkdir(path.dirname(backup), { recursive: true });
      await copyFile(target, backup);
      result.backups.push(path.relative(root, backup).replaceAll('\\', '/'));
    }
  };
  const writeDefault = async (slot, png) => {
    await backupDefault(slot);
    await writeFile(abs(desc.slots[slot].file), png);
  };
  const generate = async (id) => {
    const summary = await python(root, [kit, '--weapon', id, '--json']);
    result.written.push(...summary.written);
    result.warnings.push(...summary.warnings);
    if (summary.note) result.notes.push(summary.note);
  };
  const setInGame = async (id) => {
    await mkdir(weaponsDir, { recursive: true });
    await writeFile(path.join(weaponsDir, 'in-game.json'), JSON.stringify({ id }, null, 2) + '\n');
    result.inGame = id;
  };
  const named = (id) => info.weapons.find((w) => w.id === id && id !== 'default');
  const artName = (id, slot) => (Object.keys(desc.slots).length > 1 ? `${id}-${slot}.png` : `${id}.png`);
  const writeNamed = async (id, name, createdAt) => {
    const dir = path.join(weaponsDir, id);
    await mkdir(dir, { recursive: true });
    const metaPath = path.join(dir, 'weapon.json');
    const previous = (await exists(metaPath)) ? JSON.parse(await readFile(metaPath, 'utf8')) : {};
    const art = {};
    for (const slot of Object.keys(desc.slots)) {
      art[slot] = previous.art?.[slot] ?? artName(id, slot);
      if (images[slot]) {
        await writeFile(path.join(dir, art[slot]), images[slot]);
        result.saved.push(path.relative(root, path.join(dir, art[slot])).replaceAll('\\', '/'));
      }
    }
    const meta = { name, class: kit, art, createdAt: previous.createdAt ?? createdAt, updatedAt: now };
    await writeFile(metaPath, JSON.stringify(meta, null, 2) + '\n');
  };
  const copyNamedToDefault = async (id) => {
    const dir = path.join(weaponsDir, id);
    const meta = JSON.parse(await readFile(path.join(dir, 'weapon.json'), 'utf8'));
    for (const slot of Object.keys(desc.slots)) {
      await writeDefault(slot, await readFile(path.join(dir, meta.art[slot])));
    }
    if (desc.prebaked) await generate('default');
  };

  if (mode === 'save' && weapon === 'default') {
    for (const [slot, png] of Object.entries(images)) {
      await writeDefault(slot, png);
      result.saved.push(desc.slots[slot].file);
    }
    if (desc.prebaked) await generate('default');
    else result.notes.push(`${desc.label} rotates this weapon in game, so no sheets are needed.`);
    await setInGame('default');
    result.weapon = 'default';
    result.weaponName = 'the default art';
  } else if (mode === 'save') {
    const current = named(weapon);
    if (!current) throw new Error(`No saved weapon "${weapon}"`);
    const name = String(request.name ?? '').trim() || current.name;
    await writeNamed(weapon, name, now);
    await generate(weapon);
    if (info.inGame === weapon) {
      await copyNamedToDefault(weapon);
      result.notes.push('This is the in-game weapon, so the game art was updated too.');
    }
    result.weapon = weapon;
    result.weaponName = name;
  } else if (mode === 'save-as') {
    const name = String(request.name ?? '').trim();
    if (!name) throw new Error('Give the new weapon a name');
    const id = slugify(name);
    if (!SLUG.test(id)) throw new Error('Use letters or numbers in the name');
    if (id === 'default' || id === 'in-game' || (await exists(path.join(weaponsDir, id)))) {
      throw new Error(`A ${desc.label} weapon called "${id}" already exists. Pick another name.`);
    }
    const missing = Object.keys(desc.slots).filter((slot) => !images[slot]);
    if (missing.length) throw new Error(`Missing art for ${missing.join(', ')}`);
    await writeNamed(id, name, now);
    await generate(id);
    result.weapon = id;
    result.weaponName = name;
  } else if (mode === 'use') {
    if (weapon !== 'default' && !named(weapon)) throw new Error(`No saved weapon "${weapon}"`);
    if (weapon !== 'default') await copyNamedToDefault(weapon);
    await setInGame(weapon);
    result.weapon = weapon;
    result.weaponName = weapon === 'default' ? 'the default art' : named(weapon).name;
  } else {
    throw new Error(`Unknown mode "${mode}"`);
  }
  return result;
}

export function weaponSheetGenerator() {
  const results = new Map();
  let queue = Promise.resolve();
  return {
    name: 'weapon-sheet-generator',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__tools/weapons', async (req, res) => {
        const url = new URL(req.url ?? '', 'http://localhost');
        const reply = (status, body) => {
          if (res.writableEnded) return;
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify(body));
        };
        const kit = url.searchParams.get('kit') ?? '';
        if (req.method === 'GET') {
          const op = url.searchParams.get('op');
          if (op) return results.has(op) ? reply(200, results.get(op)) : reply(404, { pending: true });
          if (!CLASSES.has(kit)) return reply(400, { error: `Unknown class "${kit}"` });
          try {
            return reply(200, await python(server.config.root, [kit, '--describe']));
          } catch (e) {
            return reply(500, { error: e.message });
          }
        }
        if (req.method !== 'POST') return reply(405, { error: 'Use GET or POST' });
        if (!CLASSES.has(kit)) return reply(400, { error: `Unknown class "${kit}"` });
        let request;
        try {
          request = JSON.parse((await readBody(req)).toString('utf8') || '{}');
        } catch (e) {
          return reply(400, { error: `Bad request: ${e.message}` });
        }
        const op = String(request.op ?? '');
        // One save at a time, so double clicks never interleave file writes.
        const job = queue.then(() => saveAndGenerate(server.config.root, kit, request));
        queue = job.catch(() => {});
        let result;
        try {
          result = { ok: true, kit, ...(await job) };
        } catch (e) {
          result = { ok: false, kit, error: e.message };
        }
        if (op) {
          results.set(op, result);
          if (results.size > 20) results.delete(results.keys().next().value);
        }
        reply(result.ok ? 200 : 400, result);
      });
    },
  };
}
