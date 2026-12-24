import { Capacitor } from '@capacitor/core';

export interface DesktopPatchInfo {
  buildHash: string;
  appVersion: string;
  builtAt: string | null;
  patchDir: string;
  patched: boolean;
  patchBaseUrl: string;
}

export interface DesktopPatchProgress {
  phase: 'checking' | 'downloading' | 'done';
  message: string;
  progress: number;
  doneFiles?: number;
  totalFiles?: number;
  doneBytes?: number;
  totalBytes?: number;
}

export interface DesktopPatchCheckResult {
  status: 'up-to-date' | 'updated' | 'offline' | 'error';
  downloadedFiles?: number;
  downloadedBytes?: number;
  error?: string;
  info: DesktopPatchInfo | null;
}

export interface DesktopApi {
  readonly isDesktop: true;
  readonly platform: string;
  getFullscreen(): Promise<boolean>;
  setFullscreen(fullscreen: boolean): Promise<boolean>;
  toggleFullscreen(): Promise<boolean>;
  onFullscreenChange(listener: (fullscreen: boolean) => void): () => void;
  getPatchInfo(): Promise<DesktopPatchInfo | null>;
  checkForPatch(): Promise<DesktopPatchCheckResult>;
  onPatchProgress(listener: (progress: DesktopPatchProgress) => void): () => void;
  reloadApp(): Promise<void>;
  quit(): Promise<void>;
}

declare global {
  interface Window {
    desktopApi?: DesktopApi;
  }
}

export function getDesktopApi(): DesktopApi | null {
  if (typeof window === 'undefined') return null;
  const api = window.desktopApi;
  return api && api.isDesktop === true ? api : null;
}

export function isElectronDesktop(): boolean {
  return getDesktopApi() !== null;
}

/**
 * True when running inside a packaged native shell (Capacitor Android or Electron Desktop).
 */
export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform() || isElectronDesktop();
}
