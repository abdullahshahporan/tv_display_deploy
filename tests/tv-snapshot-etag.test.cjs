const { test } = require('node:test');
const assert = require('node:assert/strict');
const { snapshotEtag } = require('../src/lib/tvSnapshotEtag.ts');

test('snapshot ETag ignores the order in which sections finished loading', () => {
  const a = snapshotEtag('TV1', { ticker: 't1', announcements: 'a1', schedule: 's1' });
  const b = snapshotEtag('TV1', { schedule: 's1', announcements: 'a1', ticker: 't1' });
  assert.equal(a, b);
  assert.equal(snapshotEtag('TV1', { a: '1' }, { y: 'down', x: 'down' }), snapshotEtag('TV1', { a: '1' }, { x: 'down', y: 'down' }));
});

test('snapshot ETag changes with content, target or section errors', () => {
  const base = snapshotEtag('TV1', { ticker: 't1' });
  assert.notEqual(snapshotEtag('TV1', { ticker: 't2' }), base);
  assert.notEqual(snapshotEtag('TV2', { ticker: 't1' }), base);
  assert.notEqual(snapshotEtag('TV1', { ticker: 't1' }, { schedule: 'Unavailable' }), base);
});
