const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateDocxArchive, boundedFormData } = require('../src/lib/docxParser.ts');
const { adminRouteAllowed } = require('../src/lib/serverAdminPermissions.ts');

test('custom room administrator cannot edit people, CMS, credentials or arbitrary data', () => {
  assert.equal(adminRouteAllowed('/api/rooms', 'POST', ['room-info']), true);
  for (const path of ['/api/students', '/api/staffs', '/api/auth/recovery', '/api/cms-data/cms_stats', '/api/data/profiles'])
    assert.equal(adminRouteAllowed(path, 'POST', ['room-info']), false);
});
test('routine administrator can read assignment prerequisites without changing courses or teachers', () => {
  for (const path of ['/api/courses', '/api/course-offerings', '/api/teachers', '/api/rooms'])
    assert.equal(adminRouteAllowed(path, 'GET', ['class-routine']), true);
  for (const path of ['/api/courses', '/api/course-offerings', '/api/teachers', '/api/rooms'])
    assert.equal(adminRouteAllowed(path, 'POST', ['class-routine']), false);
});
test('TV administrator can manage TV content without website CMS access', () => {
  assert.equal(adminRouteAllowed('/api/cms-data/cms_tv_events', 'POST', ['tv-display']), true);
  assert.equal(adminRouteAllowed('/api/tv-display/upload', 'POST', ['tv-display']), true);
  assert.equal(adminRouteAllowed('/api/cms-data/cms_hero_slides', 'POST', ['tv-display']), false);
});
test('upload bounds reject oversized bodies, malformed documents and extreme expansion', async () => {
  assert.throws(() => validateDocxArchive(Buffer.from('not a zip')), /Invalid DOCX/);
  const zip = Buffer.alloc(46); zip.writeUInt32LE(0x02014b50); zip.writeUInt32LE(1,20); zip.writeUInt32LE(1000000,24);
  assert.throws(() => validateDocxArchive(zip), /limits/);
  await assert.rejects(boundedFormData(new Request('https://example.invalid', { method:'POST', body:Buffer.alloc(2500001) })), /size limit/);
});
