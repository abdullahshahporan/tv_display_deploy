// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const state = vi.hoisted(() => ({ directory: '', fetch: vi.fn(), handle: vi.fn() }));
vi.mock('electron', () => ({
  app: { getPath: () => state.directory },
  net: { fetch: state.fetch }, protocol: { handle: state.handle },
}));
import { MediaCache, toCachedMediaUrl } from './mediaCache';

beforeEach(() => {
  vi.clearAllMocks();
  state.directory = fs.mkdtempSync(path.join(os.tmpdir(), 'kuet-media-test-'));
  state.fetch.mockImplementation(async () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/png' } }));
});
afterEach(() => {
  if (path.dirname(state.directory) !== os.tmpdir() || !path.basename(state.directory).startsWith('kuet-media-test-')) throw new Error('Unexpected test directory');
  fs.rmSync(state.directory, { recursive: true, force: true });
});

it('concurrent TVs share one download and local images remain available offline', async () => {
  const cache = new MediaCache();
  const url = 'http://127.0.0.1:3000/storage/v1/object/public/cms-images/demo.png';
  await Promise.all([cache.retainAndPrefetch([url]), cache.retainAndPrefetch([url])]);
  expect(state.fetch).toHaveBeenCalledTimes(1);
  expect(cache.getStats().entries).toBe(1);
  cache.registerProtocol();
  state.fetch.mockRejectedValue(new Error('offline'));
  const handler = state.handle.mock.calls[0][1];
  const response = await handler({ url: toCachedMediaUrl(url) });
  expect(response.status).toBe(200);
  expect(Array.from(new Uint8Array(await response.arrayBuffer()))).toEqual([1, 2, 3]);
});

it('media protocol rejects file URLs and non-local cleartext HTTP', async () => {
  const cache = new MediaCache();
  cache.registerProtocol();
  const handler = state.handle.mock.calls[0][1];
  expect((await handler({ url: toCachedMediaUrl('file:///C:/secret') })).status).toBe(400);
  expect((await handler({ url: toCachedMediaUrl('http://example.invalid/media.png') })).status).toBe(400);
  expect(state.fetch).not.toHaveBeenCalled();
});
