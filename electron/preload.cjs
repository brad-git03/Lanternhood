'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopApi', Object.freeze({
  isDesktop: true,
  platform: process.platform,
  getFullscreen: () => ipcRenderer.invoke('desktop:get-fullscreen'),
  setFullscreen: (value) => ipcRenderer.invoke('desktop:set-fullscreen', Boolean(value)),
  toggleFullscreen: () => ipcRenderer.invoke('desktop:toggle-fullscreen'),
  onFullscreenChange: (listener) => {
    if (typeof listener !== 'function') return () => {};
    const handler = (_event, isFullscreen) => listener(Boolean(isFullscreen));
    ipcRenderer.on('desktop:fullscreen-changed', handler);
    return () => ipcRenderer.removeListener('desktop:fullscreen-changed', handler);
  },
  getPatchInfo: () => ipcRenderer.invoke('desktop:get-patch-info'),
  checkForPatch: () => ipcRenderer.invoke('desktop:check-for-patch'),
  onPatchProgress: (listener) => {
    if (typeof listener !== 'function') return () => {};
    const handler = (_event, payload) => listener(payload);
    ipcRenderer.on('desktop:patch-progress', handler);
    return () => ipcRenderer.removeListener('desktop:patch-progress', handler);
  },
  reloadApp: () => ipcRenderer.invoke('desktop:reload-app'),
  quit: () => ipcRenderer.invoke('desktop:quit'),
}));
