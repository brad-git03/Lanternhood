import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

const GITHUB_LATEST_RELEASE_API = 'https://api.github.com/repos/brad-git03/Lanternhood/releases/latest';
const FALLBACK_APK_DOWNLOAD_URL = 'https://github.com/brad-git03/Lanternhood/releases/latest/download/the-last-lantern.apk';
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
  assets?: Array<{
    name?: string;
    browser_download_url?: string;
  }>;
}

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

export async function fetchLatestApkUpdate(currentVersion: string): Promise<ApkUpdateInfo | null> {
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

    const release = (await res.json()) as GitHubReleaseResponse;
    if (release.draft || release.prerelease || !release.tag_name) return null;

    const latestVersion = normalizeVersionLabel(release.tag_name);
    if (!isNewerVersion(latestVersion, currentVersion)) return null;

    const apkAsset = release.assets?.find(
      (a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk') && a.browser_download_url,
    );
    return {
      currentVersion: normalizeVersionLabel(currentVersion),
      latestVersion,
      downloadUrl: apkAsset?.browser_download_url || FALLBACK_APK_DOWNLOAD_URL,
    };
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
        <span style="
          font-size:12px;
          padding:2px 8px;
          border-radius:3px;
          background:rgba(213,159,77,0.18);
          border:1px solid rgba(213,159,77,0.55);
          color:#f6ead4;
        ">v${update.currentVersion} &rarr; v${update.latestVersion}</span>
      </div>
      <p style="margin:0;font-size:13px;line-height:1.45;color:#d6ccb8;">
        A new version of <strong>The Last Lantern</strong> is ready to download.
        Install the new APK over this app to update &mdash; your local save will be kept.
      </p>
      <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:4px;">
        <button id="apk-update-later" type="button" style="
          padding:8px 14px;
          border-radius:3px;
          border:2px solid #4d4239;
          background:#1c1726;
          color:#c8bca6;
          font:600 13px/1 inherit;
          cursor:pointer;
        ">Later</button>
        <a id="apk-update-now" href="${update.downloadUrl}" target="_blank" rel="noopener noreferrer" style="
          display:inline-flex;
          align-items:center;
          justify-content:center;
          padding:8px 16px;
          border-radius:3px;
          border:2px solid #f0c97a;
          background:linear-gradient(180deg, #e0a94c 0%, #b57b28 100%);
          color:#1a1109;
          font:700 13px/1 inherit;
          text-decoration:none;
          cursor:pointer;
        ">Update Now</a>
      </div>
    </div>
  `;

  const dismiss = () => {
    snoozeVersion(update.latestVersion);
    if (dialog.open) dialog.close();
    dialog.remove();
    if (activeDialog === dialog) activeDialog = null;
  };

  dialog.querySelector<HTMLButtonElement>('#apk-update-later')?.addEventListener('click', dismiss);
  dialog.querySelector<HTMLAnchorElement>('#apk-update-now')?.addEventListener('click', () => {
    if (dialog.open) dialog.close();
    dialog.remove();
    if (activeDialog === dialog) activeDialog = null;
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismiss();
  });

  document.body.append(dialog);
  activeDialog = dialog;
  dialog.showModal();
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
  if (!Capacitor.isNativePlatform()) return;

  // Delay initial check slightly so it never competes with startup rendering.
  window.setTimeout(() => {
    void runUpdateCheck(true);
  }, 2500);

  void App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) void runUpdateCheck(false);
  });
}
