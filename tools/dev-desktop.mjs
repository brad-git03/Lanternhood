/**
 * Starts the Vite dev server and launches Electron pointing at it.
 * Cleans up Vite automatically when the Electron window is closed.
 */
import { spawn } from 'node:child_process';
import http from 'node:http';

const PORT = Number(process.env.DESKTOP_DEV_PORT || 5173);
const DEV_URL = `http://localhost:${PORT}`;
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';
const npxCmd = isWin ? 'npx.cmd' : 'npx';

function waitForServer(url, timeoutMs = 30000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timed out waiting for Vite dev server at ${url}`));
          return;
        }
        setTimeout(attempt, 250);
      });
    };
    attempt();
  });
}

const vite = spawn(npmCmd, ['run', 'dev', '--', '--port', String(PORT), '--strictPort'], {
  stdio: 'inherit',
  shell: isWin,
});

let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (!vite.killed) {
    vite.kill();
  }
  process.exit(code);
}

vite.on('exit', (code) => {
  if (!shuttingDown) shutdown(code ?? 1);
});

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

try {
  await waitForServer(DEV_URL);
  const electron = spawn(npxCmd, ['electron', '.'], {
    stdio: 'inherit',
    shell: isWin,
    env: { ...process.env, ELECTRON_START_URL: DEV_URL },
  });
  electron.on('exit', (code) => shutdown(code ?? 0));
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  shutdown(1);
}
