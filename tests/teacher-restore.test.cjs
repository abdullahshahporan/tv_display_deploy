const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isDeletedTeacher, restoreDeletedTeacher } = require('../src/lib/teacherRestore.ts');

function fakeDb(failTable) {
  const calls = [];
  return {
    calls,
    from: (table) => ({
      update: (values) => ({
        eq: async (column, value) => {
          calls.push({ table, values, column, value });
          return { error: table === failTable ? new Error(`${table} failed`) : null };
        },
      }),
    }),
  };
}

test('only an inactive profile counts as a deleted teacher', () => {
  assert.equal(isDeletedTeacher({ profile: { is_active: false } }), true);
  assert.equal(isDeletedTeacher({ profile: [{ is_active: false }] }), true);
  assert.equal(isDeletedTeacher({ profile: { is_active: true } }), false);
  assert.equal(isDeletedTeacher({ profile: null }), false);
});

test('restoring a deleted teacher saves the new details, then reactivates the same profile', async () => {
  const db = fakeDb();
  await restoreDeletedTeacher(db, 'u1', { full_name: 'Dr. A', phone: '01759223522', designation: 'PROFESSOR', photo_url: 'https://x.org/a.jpg' });
  assert.deepEqual(db.calls.map(call => call.table), ['teachers', 'profiles']);
  assert.deepEqual(db.calls[0].values, { full_name: 'Dr. A', phone: '01759223522', designation: 'PROFESSOR', photo_url: 'https://x.org/a.jpg' });
  assert.deepEqual(db.calls[1], { table: 'profiles', values: { is_active: true }, column: 'user_id', value: 'u1' });
});

test('an empty photo keeps the old photo, and a failed update leaves the teacher deleted', async () => {
  const db = fakeDb('teachers');
  await assert.rejects(restoreDeletedTeacher(db, 'u1', { full_name: 'B', phone: '1', designation: 'LECTURER', photo_url: '' }), /teachers failed/);
  assert.equal('photo_url' in db.calls[0].values, false);
  assert.deepEqual(db.calls.map(call => call.table), ['teachers']);
});
