// TV Faculty Info panel: head first, then by rank and name; site-path photos become full URLs.
const { test } = require('node:test');
const assert = require('node:assert/strict');

const { toFacultyMembers } = require('../src/lib/tvFaculty.ts');

const row = (user_id, full_name, designation, extra = {}) => ({
  user_id, full_name, designation, photo_url: null, is_head: false, profile: { is_active: true, role: 'TEACHER' }, ...extra,
});

test('head comes first, the rest by seniority then name, inactive teachers are left out', () => {
  const members = toFacultyMembers([
    row('1', 'Mr. Safin Ahmmed', 'LECTURER'),
    row('2', 'Dr. Md. Habibur Rahman Sobuz', 'ASSOCIATE_PROFESSOR', { is_head: true }),
    row('3', 'Dr. K. M. Azharul Hasan', 'PROFESSOR'),
    row('4', 'Dr. Al-Mahmud', 'PROFESSOR'),
    row('5', 'Gone Teacher', 'PROFESSOR', { profile: { is_active: false, role: 'TEACHER' } }),
  ], 'http://localhost:3000');
  assert.deepEqual(members.map((m) => m.id), ['2', '4', '3', '1']);
  assert.equal(members[0].designation, 'Associate Professor & Head');
  assert.equal(members[0].isHead, true);
  assert.equal(members[3].designation, 'Lecturer');
});

test('a HEAD profile role also counts as head', () => {
  const [first] = toFacultyMembers([
    row('1', 'A', 'PROFESSOR'),
    row('2', 'B', 'LECTURER', { profile: { is_active: true, role: 'HEAD' } }),
  ], 'http://x');
  assert.equal(first.id, '2');
});

test('photo paths get the site origin; full URLs and missing photos are kept', () => {
  const members = toFacultyMembers([
    row('1', 'A', 'PROFESSOR', { photo_url: '/storage/v1/object/public/cms-images/tv-events/a.webp' }),
    row('2', 'B', 'PROFESSOR', { photo_url: 'https://example.org/b.jpg' }),
    row('3', 'C', 'PROFESSOR', { photo_url: '  ' }),
  ], 'http://localhost:3000');
  assert.equal(members[0].photoUrl, 'http://localhost:3000/storage/v1/object/public/cms-images/tv-events/a.webp');
  assert.equal(members[1].photoUrl, 'https://example.org/b.jpg');
  assert.equal(members[2].photoUrl, null);
});
