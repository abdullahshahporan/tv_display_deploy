'use strict';

// Smoke-test the Electron entry point as it will be resolved after install.
// In particular, engine.cjs must load from extraResources rather than app.asar.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const asar = require('../tv-player-app/node_modules/@electron/asar');

const resources = path.resolve(process.argv[2] || path.join(__dirname, 'release', 'win-unpacked', 'resources'));
const entry = path.join(resources, 'app.asar');
const engine = path.join(resources, 'engine.cjs');
const upgrades = path.join(resources, 'upgrades.cjs');
const nextPackage = path.join(resources, 'web', 'node_modules', 'next', 'package.json');
for (const file of [entry, engine, upgrades, nextPackage]) {
  assert.ok(fs.statSync(file).isFile(), `Missing packaged file: ${file}`);
}

const mainSource = asar.extractFile(entry, 'main.cjs').toString('utf8');
let engineLoadedFrom;
const app = {
  isPackaged: true,
  requestSingleInstanceLock: () => true,
  on: () => {},
  // Leave the startup promise pending: this test checks module resolution only.
  whenReady: () => new Promise(() => {}),
};
const electron = { app };
const packagedProcess = { argv: [], resourcesPath: resources };
vm.runInNewContext(mainSource, {
  __dirname: path.join(resources, 'app.asar'),
  process: packagedProcess,
  require(id) {
    if (id === 'electron') return electron;
    if (id === 'node:fs') return fs;
    if (id === 'node:path') return path;
    if (id === engine) {
      engineLoadedFrom = id;
      return require(id);
    }
    throw new Error(`Unexpected startup import: ${id}`);
  },
}, { filename: path.join(entry, 'main.cjs'), timeout: 5000 });

assert.equal(engineLoadedFrom, engine, 'Packaged startup did not load engine.cjs from resources');
console.log('Packaged Electron entry point resolved engine.cjs and upgrades.cjs successfully.');
