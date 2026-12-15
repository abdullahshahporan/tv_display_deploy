// Printed routine cells must read like the department's sheets
// (4th Year 1st Term Sec A and 4th Year 2nd Term Group-1, session 2024-2025).
const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  buildRoomNote,
  printedCourseLine,
  printedSectionHeading,
  printedTeacherLine,
  printedTeacherList,
} = require('../src/modules/ClassRoutine/helpers.ts');

const dept = (code, name, designation) => ({ teacher_uid: code, full_name: name, designation });
const visiting = (code, name, department) => ({ teacher_uid: `external:${code}`, full_name: name, department, visiting: true });
const slot = (course_code, course_type, teachers, extra = {}) => ({
  course_code, course_type, teachers, class_label: '', slot_kind: 'class', room_number: '', course_title: '', ...extra,
});

test('theory cell: code on one line, teacher code on the next, no section', () => {
  const s = slot('CSE 4101', 'Theory', [dept('MAN', 'Mr. Md. Mubtashim Abrar Nihal', 'LECTURER')]);
  assert.equal(printedCourseLine(s), 'CSE 4101');
  assert.equal(printedTeacherLine(s), '(MAN)');
});

test('joint theory class gets the "c" suffix and slash-separated codes', () => {
  const s = slot('CSE 4105', 'Theory', [dept('SH', 'Mr. Md. Sakhawat Hossain'), dept('NFS', 'Mr. Nabil Faiyaz Sadi')]);
  assert.equal(printedCourseLine(s), 'CSE 4105c');
  assert.equal(printedTeacherLine(s), '(SH/NFS)');
});

test('lab cell shows its group label and plus-joined teachers', () => {
  const s = slot('CSE 4106', 'Lab', [dept('IH', 'Dr. Sk. Imran Hossain'), dept('SH', 'Mr. Md. Sakhawat Hossain')], { class_label: 'A1' });
  assert.equal(printedCourseLine(s), 'CSE 4106 (A1)');
  assert.equal(printedTeacherLine(s), '(IH + SH)');
});

test('supervision slot prints only the course', () => {
  const s = slot('CSE 4000', 'Thesis', [], { slot_kind: 'supervisor' });
  assert.equal(printedCourseLine(s), 'CSE 4000');
  assert.equal(printedTeacherLine(s), '');
});

test('teacher list: seniority first, visiting teachers last with their department', () => {
  const list = printedTeacherList([
    slot('CSE 4241', 'Theory', [dept('SA', 'Mr. Safin Ahmmed', 'LECTURER')]),
    slot('CSE 4241', 'Lab', [visiting('AWH', 'Dr. A. B. M. Aowlad Hossain', 'ECE'), dept('SA', 'Mr. Safin Ahmmed', 'LECTURER')]),
    slot('CSE 4239', 'Theory', [dept('MI', 'Dr. Md. Milon Islam', 'ASSOCIATE_PROFESSOR')]),
    slot('IEM 4227', 'Theory', [visiting('JHA', 'JHA', 'IEM')]),
  ]);
  assert.deepEqual(list, [
    'Dr. Md. Milon Islam (MI)',
    'Mr. Safin Ahmmed (SA)',
    'Dr. A. B. M. Aowlad Hossain (AWH) (ECE)',
    'JHA (IEM)',
  ]);
});

test('room note lists theory rooms and lab rooms with their course numbers', () => {
  const note = buildRoomNote([
    slot('CSE 4101', 'Theory', [], { room_number: 'CSE 501' }),
    slot('CSE 4112', 'Lab', [], { room_number: 'CSE 104' }),
    slot('CSE 4116', 'Lab', [], { room_number: 'CSE 104' }),
    slot('CSE 4106', 'Lab', [], { room_number: 'CSE 201' }),
    slot('CSE 4000', 'Thesis', [], { slot_kind: 'supervisor', room_number: '' }),
  ]);
  assert.equal(note, 'Theory: CSE 501, Lab: CSE 104 (4112, 4116), CSE 201 (4106)');
});

test('4th year 2nd term heading uses the elective group', () => {
  const slots = [
    slot('CSE 4217', 'Theory', [], { course_title: 'Computer Vision (CV)' }),
    slot('CSE 4241', 'Theory', [], { course_title: 'Biomedical Engineering (BME)' }),
    slot('HUM 4207', 'Theory', [], { course_title: 'Accounting (ACC)' }),
  ];
  assert.equal(printedSectionHeading('4-2', 'A', slots), 'Group-1 (CV/BME)');
  assert.equal(printedSectionHeading('4-1', 'A', slots), 'SEC - A');
});
