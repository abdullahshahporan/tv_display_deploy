'use strict';
const { app, BrowserWindow, dialog, Menu, Tray, nativeImage, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
// electron-builder places engine.cjs in extraResources, outside app.asar.
// During local development the same module lives beside this file.
const enginePath = app.isPackaged
  ? path.join(process.resourcesPath, 'engine.cjs')
  : path.join(__dirname, 'engine.cjs');
const { start, updateOnly, dataRoot, stop } = require(enginePath);

const updateMode = process.argv.includes('--database-update');
const backgroundMode = process.argv.includes('--background');
if (!updateMode && !app.requestSingleInstanceLock()) app.quit();

// Same colour as the dashboard canvas, so there is no white flash while pages load.
const CANVAS = '#F5F7F6';

let window;
let splash;
let tray;
let ready = false;
let openWhenReady = false;

function trayIconPath() {
  return app.isPackaged ? path.join(process.resourcesPath, 'tray-icon.png') : path.join(__dirname, 'assets', 'tray-icon.png');
}

function createSplash() {
  splash = new BrowserWindow({
    width: 440, height: 300, frame: false, resizable: false, show: false, center: true,
    backgroundColor: CANVAS, title: 'KUET CSE Interface', icon: trayIconPath(),
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  splash.loadFile(path.join(__dirname, 'splash', 'index.html'));
  splash.once('ready-to-show', () => splash && !splash.isDestroyed() && splash.show());
}

function setSplashStatus(text, isError = false) {
  if (!splash || splash.isDestroyed()) return;
  // Fixed strings from this process only; JSON.stringify keeps them inert.
  const code = `document.getElementById('status').textContent = ${JSON.stringify(text)};` +
    (isError ? "document.body.classList.add('error');" : '');
  splash.webContents.executeJavaScript(code).catch(() => {});
}

function closeSplash() {
  if (splash && !splash.isDestroyed()) splash.destroy();
  splash = null;
}

function openDashboard() {
  if (!ready) {
    openWhenReady = true;
    if (splash && !splash.isDestroyed()) splash.focus();
    return;
  }
  if (window && !window.isDestroyed()) { window.show(); window.focus(); return; }
  window = new BrowserWindow({
    width: 1440, height: 900, minWidth: 950, minHeight: 650,
    title: 'KUET CSE Interface',
    show: false,
    backgroundColor: CANVAS,
    autoHideMenuBar: true,
    icon: trayIconPath(),
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  window.once('ready-to-show', () => {
    window.maximize();
    window.show();
    closeSplash();
  });
  window.loadURL('http://127.0.0.1:3000/dashboard');
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  window.on('close', (event) => { if (!app.isQuitting) { event.preventDefault(); window.hide(); } });
}

app.on('second-instance', (_event, commandLine) => {
  if (!commandLine.includes('--background')) openDashboard();
});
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

  if (app.isPackaged) app.setLoginItemSettings({
    openAtLogin: true,
    path: app.getPath('exe'),
    args: ['--background'],
  });
  tray = new Tray(nativeImage.createFromPath(trayIconPath()));
  tray.setToolTip('KUET CSE Interface');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Dashboard', click: openDashboard },
    { label: 'Open Data Folder', click: () => shell.openPath(dataRoot()) },
    { type: 'separator' },
    { label: 'Quit', click: () => { app.isQuitting = true; app.quit(); } },
  ]));
  tray.on('double-click', openDashboard);

  if (!backgroundMode) createSplash();
  try {
    await start((label) => setSplashStatus(`${label}…`));
    ready = true;
    if (!backgroundMode || openWhenReady) {
      setSplashStatus('Opening the dashboard…');
      openDashboard();
    }
  } catch (error) {
    const message = `${String(error.stack || error)}\n`;
    if (backgroundMode) {
      const logs = path.join(dataRoot(), 'logs');
      fs.mkdirSync(logs, { recursive: true });
      fs.appendFileSync(path.join(logs, 'startup-error.log'), `${new Date().toISOString()} ${message}`);
    } else {
      setSplashStatus('Startup failed. See the message for details.', true);
      dialog.showErrorBox('KUET CSE startup failed', `${String(error.message || error)}\n\nData folder: ${dataRoot()}`);
    }
    closeSplash();
    app.isQuitting = true;
    app.quit();
  }
});
