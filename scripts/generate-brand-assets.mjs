// Generates every app icon from public/kuet-logo.png (run: npm run brand:assets).
// Outputs are committed, so desktop-host/build.ps1 does not depend on this script.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'public', 'kuet-logo.png');

/** Square, transparent, crest centred with a small margin. */
async function crestPng(size, margin = 0.06) {
  const inner = Math.round(size * (1 - margin * 2));
  const crest = await sharp(source).resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: crest, gravity: 'centre' }])
    .png()
    .toBuffer();
}

/** ICO container with embedded PNG images (supported since Windows Vista). */
function buildIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries = [];
  let offset = 6 + images.length * 16;
  for (const { size, data } of images) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += data.length;
  }
  return Buffer.concat([header, ...entries, ...images.map((i) => i.data)]);
}

async function write(relative, data) {
  const target = path.join(root, relative);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
  console.log('wrote', relative, `${data.length} bytes`);
}

const icoSizes = [16, 24, 32, 48, 64, 128, 256];
const icoImages = await Promise.all(icoSizes.map(async (size) => ({ size, data: await crestPng(size, size <= 32 ? 0.02 : 0.06) })));
const ico = buildIco(icoImages);

// Self-check: the ICO header must list every image and point inside the file.
if (ico.readUInt16LE(4) !== icoSizes.length || ico.readUInt32LE(6 + (icoSizes.length - 1) * 16 + 12) >= ico.length) {
  throw new Error('ICO self-check failed');
}

await write('src/app/icon.png', await crestPng(256));
await write('tv-player-app/src/assets/kuet-crest.png', await crestPng(256));
await write('desktop-host/build/icon.ico', ico);
await write('tv-player-app/public/icon.ico', ico);
await write('desktop-host/assets/tray-icon.png', await crestPng(32, 0.02));
await write('tv-player-app/public/tray-icon.png', await crestPng(32, 0.02));
await write('desktop-host/splash/crest.png', await crestPng(160));
