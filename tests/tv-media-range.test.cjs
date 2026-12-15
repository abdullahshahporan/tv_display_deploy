const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('local TV video route serves byte ranges so playback can reach the end', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kuet-tv-range-'));
  const previous = process.env.TV_MEDIA_ROOT;
  const name = '12345678-1234-1234-1234-123456789abc.mp4';
  try {
    const folder = path.join(root, 'tv-events');
    fs.mkdirSync(folder);
    fs.writeFileSync(path.join(folder, name), Buffer.from('0123456789'));
    process.env.TV_MEDIA_ROOT = root;
    const { GET } = require('../src/app/storage/v1/object/public/cms-images/[...path]/route.ts');
    const response = await GET(new Request('http://localhost/media', { headers: { range: 'bytes=2-5' } }),
      { params: Promise.resolve({ path: ['tv-events', name] }) });
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('content-range'), 'bytes 2-5/10');
    assert.equal(Buffer.from(await response.arrayBuffer()).toString(), '2345');
  } finally {
    if (previous === undefined) delete process.env.TV_MEDIA_ROOT;
    else process.env.TV_MEDIA_ROOT = previous;
    fs.rmSync(root, { recursive: true, force: true });
  }
});
