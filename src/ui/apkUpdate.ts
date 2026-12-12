import { Capacitor, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';

const APK_NAME = 'the-last-lantern.apk';
const RELEASE_REPOSITORY = 'brad-git03/Lanternhood';
const RELEASE_DOWNLOAD_BASE = `https://github.com/${RELEASE_REPOSITORY}/releases`;
const GITHUB_LATEST_RELEASE_API = `https://api.github.com/repos/${RELEASE_REPOSITORY}/releases/latest`;
export const LATEST_APK_DOWNLOAD_URL = `${RELEASE_DOWNLOAD_BASE}/latest/download/${APK_NAME}`;
const CHECK_THROTTLE_MS = 30 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8000;
const SNOOZE_DURATION_MS = 24 * 60 * 60 * 1000;
const SNOOZE_STORAGE_KEY = 'lantern:apk-update-snooze';

export interface ApkUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  downloadUrl: string;
}

interface SnoozeRecord {
  version: string;
  until: number;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: Array<{ name?: string; state?: string }>;
}

interface ApkDownloadStatus {
  state: 'idle' | 'downloading' | 'paused' | 'ready' | 'failed';
  progress?: number;
}

interface ApkUpdaterPlugin {
  download(update: { url: string }): Promise<ApkDownloadStatus>;
  getStatus(update: { url: string }): Promise<ApkDownloadStatus>;
  cancel(update: { url: string }): Promise<void>;
  install(update: { url: string }): Promise<{ permissionRequired: boolean }>;
}

const apkUpdater = registerPlugin<ApkUpdaterPlugin>('ApkUpdater');

/**
 * Parses a version string like "v0.2.1" or "1.4.0-beta.1" into a numeric [major, minor, patch] tuple.
 * Returns null if the string cannot be parsed.
 */
export function parseSemver(raw: string): [number, number, number] | null {
  const cleaned = raw.trim().replace(/^v/i, '').split(/[-+]/)[0];
  if (!cleaned) return null;
  const parts = cleaned.split('.');
  if (parts.length === 0 || parts.length > 3) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    nums.push(Number.parseInt(part, 10));
  }
  return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0];
}

/**
 * Returns true if `latest` is strictly greater than `current`.
 */
export function isNewerVersion(latest: string, current: string): boolean {
  const a = parseSemver(latest);
  const b = parseSemver(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return false;
}

/**
 * Checks whether a specific target version is currently snoozed.
 */
export function isVersionSnoozed(
  latestVersion: string,
  nowMs = Date.now(),
  storage: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null,
): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(SNOOZE_STORAGE_KEY);
    if (!raw) return false;
    const record = JSON.parse(raw) as Partial<SnoozeRecord>;
    if (!record.version || typeof record.until !== 'number') return false;
    if (nowMs >= record.until) return false;
    // Only snooze if the snoozed version is >= the newly discovered version.
    return !isNewerVersion(latestVersion, record.version);
  } catch {
    return false;
  }
}

export function snoozeVersion(
  version: string,
  nowMs = Date.now(),
  storage: Pick<Storage, 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null,
): void {
  if (!storage) return;
  try {
    const record: SnoozeRecord = { version, until: nowMs + SNOOZE_DURATION_MS };
    storage.setItem(SNOOZE_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota / privacy-mode errors.
  }
}

function normalizeVersionLabel(raw: string): string {
  return raw.trim().replace(/^v/i, '');
}

async function getInstalledApkVersion(): Promise<string> {
  try {
    const info = await App.getInfo();
    if (info?.version) return normalizeVersionLabel(info.version);
  } catch {
    // Fall back to build-time version string.
  }
  return typeof __APP_VERSION__ !== 'undefined' ? normalizeVersionLabel(__APP_VERSION__) : '0.1.0';
}

export function getApkUpdate(release: GitHubReleaseResponse, currentVersion: string): ApkUpdateInfo | null {
  if (release.draft || release.prerelease || !release.tag_name) return null;
  const latestVersion = normalizeVersionLabel(release.tag_name);
  if (!isNewerVersion(latestVersion, currentVersion)) return null;
  if (!release.assets?.some((asset) => asset.name === APK_NAME && asset.state === 'uploaded')) return null;
  return {
    currentVersion: normalizeVersionLabel(currentVersion),
    latestVersion,
    downloadUrl: `${RELEASE_DOWNLOAD_BASE}/download/${encodeURIComponent(release.tag_name)}/${APK_NAME}`,
  };
}

async function fetchLatestApkUpdate(currentVersion: string): Promise<ApkUpdateInfo | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(GITHUB_LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return null;

    return getApkUpdate(await res.json(), currentVersion);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

let activeDialog: HTMLDialogElement | null = null;

function showUpdateDialog(update: ApkUpdateInfo): void {
  if (activeDialog && activeDialog.open) return;
  activeDialog?.remove();

  const dialog = document.createElement('dialog');
  dialog.id = 'apk-update-dialog';
  dialog.setAttribute('aria-labelledby', 'apk-update-title');
  Object.assign(dialog.style, {
    padding: '0',
    border: 'none',
    background: 'transparent',
    color: '#f6ead4',
    maxWidth: 'min(420px, calc(100vw - 28px))',
    width: '100%',
    fontFamily: '"Pixelify Sans", ui-sans-serif, system-ui, sans-serif',
  });

  dialog.innerHTML = `
    <div style="
      background: linear-gradient(180deg, #211b2c 0%, #15121f 100%);
      border: 3px solid #d59f4d;
      box-shadow: 0 0 0 2px #090b12, 0 16px 42px rgba(0, 0, 0, 0.85);
      border-radius: 4px;
      padding: 18px 20px;
      display: grid;
      gap: 12px;
    ">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
        <h2 id="apk-update-title" style="margin:0;font-size:18px;color:#efc883;letter-spacing:0.03em;">
          Update Available
        </h2>
        <span id="apk-update-versions" style="
          font-size:12px;
          padding:2px 8px;
          border-radius:3px;
          background:rgba(213,159,77,0.18);
          border:1px solid rgba(213,159,77,0.55);
          color:#f6ead4;
        "></span>
      </div>
      <p style="margin:0;font-size:13px;line-height:1.45;color:#d6ccb8;">
        A new version of <strong>The Last Lantern</strong> is ready to download.
        Download it here, then confirm the update in Android. Your local save will be kept.
      </p>
      <progress id="apk-update-progress" max="100" hidden style="width:100%;accent-color:#d59f4d;"></progress>
      <p id="apk-update-status" role="status" style="margin:0;font-size:13px;color:#efc883;" hidden></p>
      <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:4px;">
        <button id="apk-update-later" type="button" style="
          padding:8px 14px;
          border-radius:3px;
          border:2px solid #4d4239;
          background:#1c1726;
          color:#c8bca6;
          font:inherit;
          cursor:pointer;
        ">Later</button>
        <button id="apk-update-now" type="button" style="
          display:inline-flex;
          align-items:center;
          justify-content:center;
          padding:8px 16px;
          border-radius:3px;
          border:2px solid #f0c97a;
          background:linear-gradient(180deg, #e0a94c 0%, #b57b28 100%);
          color:#1a1109;
          font:inherit;
          cursor:pointer;
        ">Update Now</button>
      </div>
    </div>
  `;

  dialog.querySelector<HTMLElement>('#apk-update-versions')!.textContent =
    `v${update.currentVersion} → v${update.latestVersion}`;
  const action = dialog.querySelector<HTMLButtonElement>('#apk-update-now')!;
  const later = dialog.querySelector<HTMLButtonElement>('#apk-update-later')!;
  const progress = dialog.querySelector<HTMLProgressElement>('#apk-update-progress')!;
  const message = dialog.querySelector<HTMLParagraphElement>('#apk-update-status')!;
  progress.setAttribute('aria-label', 'APK download progress');
  const request = { url: update.downloadUrl };
  let state: ApkDownloadStatus['state'] = 'idle';
  let busy = false;
  let pollTimer: number | undefined;

  function announce(text: string): void {
    message.hidden = !text;
    if (message.textContent !== text) message.textContent = text;
  }

  function isDownloading(): boolean {
    return state === 'downloading' || state === 'paused';
  }

  function renderStatus(status: ApkDownloadStatus): void {
    state = status.state;
    action.disabled = busy || isDownloading();
    later.disabled = busy;
    later.textContent = isDownloading() ? 'Cancel download' : 'Later';
    action.textContent = state === 'ready' ? 'Install Update' : state === 'failed' ? 'Retry Download' : 'Update Now';
    progress.hidden = !isDownloading();
    if (status.progress === undefined) progress.removeAttribute('value');
    else progress.value = status.progress;
    switch (state) {
      case 'downloading':
        announce(status.progress === undefined ? 'Downloading update…' : `Downloading update… ${status.progress}%`);
        break;
      case 'paused':
        announce('Download paused. Android will retry when it can.');
        break;
      case 'ready':
        announce('Download complete. Tap Install Update to open Android’s installer.');
        break;
      case 'failed':
        announce('The download failed. Check your connection and try again.');
        break;
      case 'idle':
        announce('');
        break;
    }
    if (isDownloading()) pollTimer = window.setTimeout(() => void refresh(), 1000);
  }

  async function refresh(): Promise<void> {
    try {
      const status = await apkUpdater.getStatus(request);
      if (dialog.open && !busy) renderStatus(status);
    } catch {
      if (dialog.open && !busy) renderStatus({ state: 'failed' });
    }
  }

  const dismiss = () => {
    window.clearTimeout(pollTimer);
    snoozeVersion(update.latestVersion);
    if (dialog.open) dialog.close();
    dialog.remove();
    if (activeDialog === dialog) activeDialog = null;
  };

  later.addEventListener('click', async () => {
    if (!isDownloading()) {
      dismiss();
      return;
    }
    busy = true;
    later.disabled = true;
    window.clearTimeout(pollTimer);
    try {
      await apkUpdater.cancel(request);
      dismiss();
    } catch {
      busy = false;
      await refresh();
    }
  });
  action.addEventListener('click', async () => {
    if (busy || isDownloading()) return;
    busy = true;
    action.disabled = true;
    later.disabled = true;
    try {
      if (state === 'ready') {
        const { permissionRequired } = await apkUpdater.install(request);
        announce(permissionRequired
          ? 'Allow installs from The Last Lantern in Android Settings, then return and tap Install Update.'
          : 'Confirm the update in Android’s installer.');
      } else {
        announce('Starting download…');
        const status = await apkUpdater.download(request);
        busy = false;
        renderStatus(status);
      }
    } catch (error) {
      busy = false;
      await refresh();
      announce(error instanceof Error ? error.message : 'The update could not start. Try again.');
    } finally {
      busy = false;
      action.disabled = isDownloading();
      later.disabled = false;
    }
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    if (!busy) later.click();
  });

  document.body.append(dialog);
  activeDialog = dialog;
  dialog.showModal();
  // Check whether Android kept a download from an earlier launch.
  action.disabled = true;
  void refresh();
}

let lastCheckMs = 0;
let checking = false;

async function runUpdateCheck(force = false): Promise<void> {
  if (!Capacitor.isNativePlatform() || checking) return;
  const now = Date.now();
  if (!force && now - lastCheckMs < CHECK_THROTTLE_MS) return;

  checking = true;
  lastCheckMs = now;
  try {
    const currentVersion = await getInstalledApkVersion();
    const update = await fetchLatestApkUpdate(currentVersion);
    if (!update) return;
    if (isVersionSnoozed(update.latestVersion)) return;
    showUpdateDialog(update);
  } finally {
    checking = false;
  }
}

/**
 * Starts the native-only APK update checker on startup and when returning from background.
 */
export function initApkUpdateChecker(): void {
  if (Capacitor.getPlatform() !== 'android') return;

  // Delay initial check slightly so it never competes with startup rendering.
  window.setTimeout(() => {
    void runUpdateCheck(true);
  }, 2500);

  void App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) void runUpdateCheck(false);
  });
}
