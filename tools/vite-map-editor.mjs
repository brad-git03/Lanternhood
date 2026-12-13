// Dev-only Vite plugin for previews/map-editor.html.
//
// GET    /__tools/map-editor/status           -> { saved: string[] }
// GET    /__tools/map-editor/load?town=<id>   -> { exists: boolean, layout?: SavedTownLayout }
// POST   /__tools/map-editor/save?town=<id>   -> writes assets/maps/custom/<id>.json
// DELETE /__tools/map-editor/reset?town=<id>  -> deletes assets/maps/custom/<id>.json
import { access, mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

const VALID_TOWNS = new Set(['home', 'town', 'steppetown', 'frostveiltown']);
const MAX_BODY = 10 * 1024 * 1024;
const exists = (p) => access(p).then(() => true, () => false);

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('Request too large'));
        req.destroy();
      } else {
        chunks.push(chunk);
      }
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

export function mapEditor() {
  return {
    name: 'dev-map-editor',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root;
      const customDir = path.join(root, 'assets', 'maps', 'custom');

      server.middlewares.use('/__tools/map-editor', async (req, res, next) => {
        try {
          const url = new URL(req.url ?? '/', 'http://localhost');
          const pathname = url.pathname;
          const townId = url.searchParams.get('town') ?? '';

          if (req.method === 'GET' && pathname === '/status') {
            const saved = [];
            if (await exists(customDir)) {
              for (const file of await readdir(customDir)) {
                if (!file.endsWith('.json')) continue;
                const id = file.slice(0, -5);
                if (VALID_TOWNS.has(id)) saved.push(id);
              }
            }
            return sendJson(res, 200, { saved });
          }

          if (!VALID_TOWNS.has(townId)) {
            return sendJson(res, 400, { error: `Invalid town "${townId}"` });
          }
          const target = path.join(customDir, `${townId}.json`);

          if (req.method === 'GET' && pathname === '/load') {
            if (!(await exists(target))) return sendJson(res, 200, { exists: false });
            const layout = JSON.parse(await readFile(target, 'utf8'));
            return sendJson(res, 200, { exists: true, layout });
          }

          if (req.method === 'POST' && pathname === '/save') {
            const raw = await readBody(req);
            const layout = JSON.parse(raw);
            if (!layout || layout.version !== 1 || !Array.isArray(layout.ground) || !Array.isArray(layout.items)) {
              return sendJson(res, 400, { error: 'Invalid layout payload' });
            }
            layout.townId = townId;
            await mkdir(customDir, { recursive: true });
            await writeFile(target, JSON.stringify(layout, null, 2) + '\n', 'utf8');
            return sendJson(res, 200, { ok: true, path: `assets/maps/custom/${townId}.json` });
          }

          if (req.method === 'DELETE' && pathname === '/reset') {
            if (await exists(target)) await unlink(target);
            return sendJson(res, 200, { ok: true });
          }

          next();
        } catch (err) {
          sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
        }
      });
    },
  };
}
