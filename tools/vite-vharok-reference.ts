import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Plugin } from 'vite';

export function vharokReference(): Plugin {
  return {
    name: 'vharok-local-reference',
    apply: 'serve',
    configureServer(server) {
      const directory = process.env.VHAROK_REFERENCE_DIRECTORY;
      if (!directory) return;
      server.middlewares.use(async (req, res, next) => {
        const file = /^\/__tools\/vharok-reference\/(baphomet\.(?:act|spr))$/.exec(req.url ?? '')?.[1];
        if (!file) return next();
        const ip = req.socket.remoteAddress;
        if (req.method !== 'GET' || !ip || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip)) {
          res.writeHead(403).end();
          return;
        }
        try {
          const data = await readFile(path.resolve(directory, file));
          res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' }).end(data);
        } catch {
          res.writeHead(404).end();
        }
      });
    },
  };
}
