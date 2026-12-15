import { contextBridge, ipcRenderer } from 'electron';

const displayListeners = new Map<() => void, () => void>();

contextBridge.exposeInMainWorld('electronAPI', {
  getDisplays: () => ipcRenderer.invoke('get-displays'),
  getDisplayConfig: () => ipcRenderer.invoke('get-display-config'),
  saveDisplayConfig: (mapping: Record<string, number | null>) =>
    ipcRenderer.invoke('save-display-config', mapping),
  syncActiveTargets: (targets: string[]) => ipcRenderer.invoke('sync-active-targets', targets),
  updatePreferences: (preferences: {
    preventDisplaySleep?: boolean;
    launchAtLogin?: boolean;
  }) => ipcRenderer.invoke('update-preferences', preferences),
  openTvWindows: () => ipcRenderer.invoke('open-tv-windows'),
  closeTvWindows: () => ipcRenderer.invoke('close-tv-windows'),
  getAppStatus: () => ipcRenderer.invoke('get-app-status'),
  loadTvSnapshot: (target: string) => ipcRenderer.invoke('load-tv-snapshot', target),
  saveTvSnapshot: (target: string, snapshot: unknown) =>
    ipcRenderer.invoke('save-tv-snapshot', target, snapshot),
  syncMediaCache: (urls: string[]) => ipcRenderer.invoke('sync-media-cache', urls),
  resolveMediaUrl: (url: string) =>
    /^(?:https:\/\/|http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?\/)/i.test(url) && !/\.(mp4|webm)(?:[?#]|$)/i.test(url)
      ? `tv-media://asset/?url=${encodeURIComponent(url)}` : url,
  listShareSources: () => ipcRenderer.invoke('list-share-sources'),
  startScreenShare: (target: string, sourceId: string) => ipcRenderer.invoke('start-screen-share', target, sourceId),
  stopScreenShare: (target: string) => ipcRenderer.invoke('stop-screen-share', target),
  getScreenShare: (target: string) => ipcRenderer.invoke('get-screen-share', target),
  reportScreenShare: (target: string, sourceId: string, status: 'live' | 'ended' | 'error', message?: string) =>
    ipcRenderer.invoke('report-screen-share', target, sourceId, status, message),
  onScreenShare: (callback: (share: { sourceId: string; name: string } | null) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, share: { sourceId: string; name: string } | null) => callback(share);
    ipcRenderer.on('screen-share', listener);
    return () => ipcRenderer.removeListener('screen-share', listener);
  },
  onDisplaysChanged: (callback: () => void) => {
    const listener = () => callback();
    displayListeners.set(callback, listener);
    ipcRenderer.on('displays-changed', listener);
  },
  removeDisplaysChanged: (callback: () => void) => {
    const listener = displayListeners.get(callback);
    if (listener) {
      ipcRenderer.removeListener('displays-changed', listener);
      displayListeners.delete(callback);
    }
  },
});
