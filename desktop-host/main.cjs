'use strict';
const { app, BrowserWindow, dialog, Menu, Tray, nativeImage, shell } = require('electron');
const path = require('node:path');
const { start, updateOnly, dataRoot, stop } = require('./engine.cjs');

const updateMode = process.argv.includes('--database-update');
if (!updateMode && !app.requestSingleInstanceLock()) app.quit();

let window;
let tray;
let ready = false;

function openDashboard() {
  if (!ready) return;
  if (window && !window.isDestroyed()) { window.show(); window.focus(); return; }
  window = new BrowserWindow({
    width: 1440, height: 900, minWidth: 950, minHeight: 650,
    title: 'KUET CSE Interface',
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  window.loadURL('http://127.0.0.1:3000/dashboard');
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  window.on('close', (event) => { if (!app.isQuitting) { event.preventDefault(); window.hide(); } });
}

app.on('second-instance', () => openDashboard());
app.on('before-quit', () => stop());
app.whenReady().then(async () => {
  if (updateMode) {
    try {
      const result = await updateOnly();
      dialog.showMessageBoxSync({ type: 'info', title: 'Database update', message: result });
    } catch (error) {
      dialog.showErrorBox('Database update failed', String(error.message || error));
      process.exitCode = 1;
    }
    app.quit();
    return;
  }

  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: true, path: app.getPath('exe') });
  const icon = nativeImage.createFromPath(path.join(process.resourcesPath, 'tray-icon.png'));
  tray = new Tray(icon);
  tray.setToolTip('KUET CSE Interface');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Dashboard', click: openDashboard },
    { label: 'Open Data Folder', click: () => shell.openPath(dataRoot()) },
    { label: 'Quit', click: () => { app.isQuitting = true; app.quit(); } },
  ]));
  try {
    await start();
    ready = true;
    openDashboard();
  } catch (error) {
    dialog.showErrorBox('KUET CSE startup failed', `${String(error.message || error)}\n\nData folder: ${dataRoot()}`);
    app.isQuitting = true;
    app.quit();
  }
});
