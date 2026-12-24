import { app, BrowserWindow, ipcMain, Menu, nativeTheme, net, protocol, screen, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createPatcher } from './patcher.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const APP_SCHEME = 'app';
const APP_HOST = 'lanternhood';
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
const DEV_URL = process.env.ELECTRON_START_URL?.trim() || '';
const IS_DEV = Boolean(DEV_URL);
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const LAUNCHER_HTML = path.join(__dirname, 'launcher.html');
const DEFAULT_WIDTH = 1280;
const DEFAULT_HEIGHT = 720;
const MIN_WIDTH = 960;
const MIN_HEIGHT = 540;

// Allow Web Audio / game music to play immediately without waiting for a browser gesture.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

// Register privileged custom protocol before app is ready so IndexedDB, fetch, WebGL, and media streaming work identically to HTTPS.
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

// Single-instance lock: launching a second copy focuses the existing game window.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
}

/** @type {BrowserWindow | null} */
let mainWindow = null;
/** @type {ReturnType<typeof createPatcher> | null} */
let patcher = null;

function getWindowStatePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function loadWindowState() {
  const fallback = { width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT, isMaximized: false };
  try {
    const raw = fs.readFileSync(getWindowStatePath(), 'utf8');
    const parsed = JSON.parse(raw);
    const width = Number.isFinite(parsed.width) ? Math.max(MIN_WIDTH, Math.round(parsed.width)) : DEFAULT_WIDTH;
    const height = Number.isFinite(parsed.height) ? Math.max(MIN_HEIGHT, Math.round(parsed.height)) : DEFAULT_HEIGHT;
    const isMaximized = Boolean(parsed.isMaximized);

    if (Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
      const x = Math.round(parsed.x);
      const y = Math.round(parsed.y);
      const visible = screen.getAllDisplays().some((d) => {
        const b = d.workArea;
        return x + 80 >= b.x && x <= b.x + b.width - 80 && y + 60 >= b.y && y <= b.y + b.height - 60;
      });
      if (visible) {
        return { x, y, width, height, isMaximized };
      }
    }
    return { width, height, isMaximized };
  } catch {
    return fallback;
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const isMaximized = win.isMaximized();
    const bounds = win.getNormalBounds();
    const state = {
      x: bounds.x,
      y: bounds.y,
      width: Math.max(MIN_WIDTH, bounds.width),
      height: Math.max(MIN_HEIGHT, bounds.height),
      isMaximized,
    };
    fs.writeFileSync(getWindowStatePath(), JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // Ignore write errors on read-only or shutting-down profiles.
  }
}

function isSafeExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isAllowedInAppUrl(rawUrl) {
  if (IS_DEV) {
    try {
      return new URL(rawUrl).origin === new URL(DEV_URL).origin;
    } catch {
      return false;
    }
  }
  if (rawUrl === pathToFileURL(LAUNCHER_HTML).toString()) return true;
  try {
    return new URL(rawUrl).origin === APP_ORIGIN;
  } catch {
    return false;
  }
}

function registerAppProtocol() {
  protocol.handle(APP_SCHEME, async (request) => {
    const url = new URL(request.url);
    let pathname = decodeURIComponent(url.pathname || '/');
    if (pathname === '/' || pathname.endsWith('/')) {
      pathname = `${pathname}index.html`;
    }
    const relPosix = pathname.replace(/^\/+/, '');

    let targetFile = patcher?.resolveFilePath(relPosix) ?? null;
    if (!targetFile && !path.posix.extname(relPosix)) {
      targetFile = patcher?.resolveFilePath('index.html') ?? null;
    }

    if (!targetFile) {
      return new Response('Not Found', { status: 404 });
    }

    return net.fetch(pathToFileURL(targetFile).toString());
  });
}

function createMainWindow() {
  nativeTheme.themeSource = 'dark';
  Menu.setApplicationMenu(null);

  const saved = loadWindowState();
  const win = new BrowserWindow({
    title: 'The Last Lantern',
    x: saved.x,
    y: saved.y,
    width: saved.width,
    height: saved.height,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    backgroundColor: '#090b12',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: IS_DEV,
      backgroundThrottling: false,
    },
  });

  win.once('ready-to-show', () => {
    if (saved.isMaximized) {
      win.maximize();
    }
    win.show();
    win.focus();
  });

  // Persist window geometry on move/resize/close.
  let saveTimer = null;
  const scheduleSave = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      saveWindowState(win);
    }, 250);
  };
  win.on('resize', scheduleSave);
  win.on('move', scheduleSave);
  win.on('close', () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveWindowState(win);
  });

  // Notify renderer when fullscreen changes via OS/keyboard/IPC.
  const emitFullscreen = () => {
    if (!win.isDestroyed()) {
      win.webContents.send('desktop:fullscreen-changed', win.isFullScreen());
    }
  };
  win.on('enter-full-screen', emitFullscreen);
  win.on('leave-full-screen', emitFullscreen);

  // Keyboard shortcuts: F11 & Alt+Enter toggle fullscreen; lock down browser quirks in production.
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const key = input.key.toLowerCase();
    const ctrlOrMeta = input.control || input.meta;

    if (input.key === 'F11' || (input.alt && input.key === 'Enter')) {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
      return;
    }

    if (!IS_DEV) {
      const blockedReload = input.key === 'F5' || (ctrlOrMeta && key === 'r');
      const blockedDevTools = input.key === 'F12' || (ctrlOrMeta && input.shift && (key === 'i' || key === 'j' || key === 'c'));
      const blockedZoom = ctrlOrMeta && (key === '=' || key === '+' || key === '-' || key === '_' || key === '0');
      const blockedPrintOrSave = ctrlOrMeta && (key === 'p' || key === 's' || key === 'u');
      if (blockedReload || blockedDevTools || blockedZoom || blockedPrintOrSave) {
        event.preventDefault();
      }
    }
  });

  // Disable browser context menu on the game canvas in production, but keep copy/paste in text fields.
  if (!IS_DEV) {
    win.webContents.on('context-menu', (_event, params) => {
      if (!params.isEditable) return;
      const editMenu = Menu.buildFromTemplate([
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { type: 'separator' },
        { role: 'selectAll' },
      ]);
      editMenu.popup({ window: win });
    });
  }

  // Open external links in the user's default browser rather than inside the game window.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (isAllowedInAppUrl(url)) return;
    event.preventDefault();
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url);
    }
  });

  // Disable pinch/wheel zoom in production.
  win.webContents.on('did-finish-load', () => {
    win.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});
  });

  mainWindow = win;
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  if (IS_DEV) {
    void win.loadURL(DEV_URL);
    return;
  }

  // Production MMO launcher flow: show lightweight splash while checking/downloading delta patch, then boot app://lanternhood/.
  void win.loadFile(LAUNCHER_HTML).then(async () => {
    if (!patcher || win.isDestroyed()) return;
    await patcher.syncPatch((progress) => {
      if (!win.isDestroyed()) {
        win.webContents.send('desktop:patch-progress', progress);
      }
    });
    if (!win.isDestroyed()) {
      void win.loadURL(`${APP_ORIGIN}/`);
    }
  });
}

app.on('second-instance', () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
});

ipcMain.handle('desktop:get-fullscreen', () => Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen()));
ipcMain.handle('desktop:set-fullscreen', (_event, value) => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  mainWindow.setFullScreen(Boolean(value));
  return mainWindow.isFullScreen();
});
ipcMain.handle('desktop:toggle-fullscreen', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  mainWindow.setFullScreen(!mainWindow.isFullScreen());
  return mainWindow.isFullScreen();
});
ipcMain.handle('desktop:get-patch-info', () => patcher?.getActiveInfo() ?? null);
ipcMain.handle('desktop:check-for-patch', async () => {
  if (!patcher) {
    return { status: 'offline', error: 'Patcher disabled in dev mode', info: null };
  }
  return patcher.syncPatch((progress) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('desktop:patch-progress', progress);
    }
  });
});
ipcMain.handle('desktop:reload-app', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (IS_DEV) {
    void mainWindow.loadURL(DEV_URL);
  } else {
    void mainWindow.loadURL(`${APP_ORIGIN}/`);
  }
});
ipcMain.handle('desktop:quit', () => {
  app.quit();
});

app.whenReady().then(() => {
  if (!IS_DEV) {
    patcher = createPatcher({
      distDir: DIST_DIR,
      exeDir: path.dirname(app.getPath('exe')),
      userDataDir: app.getPath('userData'),
      isPackaged: app.isPackaged,
    });
    registerAppProtocol();
  }
  createMainWindow();
});

app.on('window-all-closed', () => {
  app.quit();
});
