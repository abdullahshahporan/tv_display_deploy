const { test } = require('node:test');
const assert = require('node:assert/strict');

const { parseCSV } = require('../src/components/upload/csvParser.ts');
const { teacherUploadConfig, roomUploadConfig, courseAllocationUploadConfig, createRoutineUploadConfig } = require('../src/components/upload/configs.ts');
const { formatCombinedTeacherInitials, groupSlotsForDisplay } = require('../src/modules/ClassRoutine/helpers.ts');

test('teacher demo CSV imports the four mandatory fields and preserves short codes', () => {
  const parsed = parseCSV(teacherUploadConfig.generateTemplate(), teacherUploadConfig.columns);
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.records.length, 2);
  const payload = teacherUploadConfig.transformForApi(parsed.records);
  assert.equal(payload.items[0].short_code, 'AR');
  assert.equal(payload.items[0].phone, '01712345678');
  assert.equal('email' in payload.items[0], false);
  const missing = parseCSV('Teacher Name,Short Code,Designation,Contact No.\nA,AA,PROFESSOR,', teacherUploadConfig.columns);
  assert.equal(missing.records.length, 0);
});

test('room demo CSV maps room number, block and floor', () => {
  const parsed = parseCSV(roomUploadConfig.generateTemplate(), roomUploadConfig.columns);
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parsed.records.map(row => row.floor_number), ['1st', '2nd']);
  assert.equal(roomUploadConfig.transformForApi(parsed.records).items[1].building_name, 'B');
  assert.equal('room_type' in roomUploadConfig.transformForApi(parsed.records).items[1], false);
});

test('teacher and course CSV uses the same short codes and courses as the sample files', () => {
  const fs = require('node:fs');
  const teachers = parseCSV(fs.readFileSync('sample-csv/01-teachers.csv', 'utf8'), teacherUploadConfig.columns);
  const courses = parseCSV(fs.readFileSync('sample-csv/02-courses.csv', 'utf8'), require('../src/components/upload/configs.ts').courseUploadConfig.columns);
  const allocation = parseCSV(fs.readFileSync('sample-csv/05-teacher-course.csv', 'utf8'), courseAllocationUploadConfig.columns);
  assert.deepEqual(allocation.errors, []);
  const teacherCodes = new Set(teachers.records.map(row => row.short_code));
  const courseCodes = new Set(courses.records.map(row => row.code));
  for (const row of allocation.records) {
    assert.equal(courseCodes.has(row.course_code), true);
    assert.equal(row.teacher_type, 'DEPARTMENT');
    for (const code of row.teacher_code.split('/')) assert.equal(teacherCodes.has(code), true);
  }
  assert.equal(courseAllocationUploadConfig.transformForApi(allocation.records).items.length, 3);
  const visiting = parseCSV('Course Code,Teacher Short Code,Teacher Type,Term,Session,Section\nCSE 1197,VISIT1,Visiting,1-1,2025-2026,B', courseAllocationUploadConfig.columns);
  assert.deepEqual(visiting.errors, []);
  assert.equal(courseAllocationUploadConfig.transformForApi(visiting.records).items[0].teacher_type, 'VISITING');
});

test('routine demo CSV keeps each term, session, section and visiting teacher code', () => {
  const config = createRoutineUploadConfig('1-1', '2025-2026', 'A');
  const parsed = parseCSV(config.generateTemplate(), config.columns);
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.records.length, 5);
  const payload = config.transformForApi(parsed.records).items;
  assert.deepEqual(payload.map(row => row.term), ['1-1', '3-2', '4-1', '4-1', '4-1']);
  assert.equal(payload[1].teacher_name, 'MAN/MH');
  assert.equal(payload[2].class_label, 'A1/A2');
  assert.equal(payload[3].class_label, 'A2/A1');
  assert.equal(payload[4].slot_kind, 'supervisor');
  assert.equal(payload[4].teacher_name, '');
  assert.equal(payload[4].room_number, null);
  const sample = parseCSV(require('node:fs').readFileSync('sample-csv/04-class-routine.csv', 'utf8'), config.columns);
  assert.deepEqual(sample.errors, []);
  const samplePayload = config.transformForApi(sample.records);
  assert.deepEqual(samplePayload.errors, []);
  assert.equal(samplePayload.items.length, 6);
  assert.equal(samplePayload.items.filter(row => row.day_of_week === 3 && row.start_time === '14:30').length, 2);
  assert.equal(samplePayload.items.at(-1).course_code, 'CSE 4000');
  const parallel = groupSlotsForDisplay([
    { id: 'a1', day_of_week: 3, start_time: '14:30:00', end_time: '17:00:00',
      room_number: 'CSV Lab 1', section: 'A', class_label: 'A1/A2', slot_kind: 'class',
      rooms: { room_number: 'CSV Lab 1', room_type: 'lab' },
      course_offerings: { term: '1-1', session: '2025-2026', teachers: { full_name: 'Teacher One', teacher_uid: 'CSVMAN' },
        courses: { code: 'CSE 1198', title: 'CSV Demo Computing Lab', credit: 1.5, course_type: 'Lab' } } },
    { id: 'a2', day_of_week: 3, start_time: '14:30:00', end_time: '17:00:00',
      room_number: 'CSV Lab 2', section: 'A', class_label: 'A2/A1', slot_kind: 'class',
      rooms: { room_number: 'CSV Lab 2', room_type: 'lab' },
      course_offerings: { term: '1-1', session: '2025-2026', teachers: { full_name: 'Teacher Two', teacher_uid: 'CSVSM' },
        courses: { code: 'CSE 1199', title: 'CSV Parallel Lab', credit: 1.5, course_type: 'Lab' } } },
    { id: 'supervisor', day_of_week: 4, start_time: '14:30:00', end_time: '17:00:00',
      room_number: null, section: 'A', class_label: null, slot_kind: 'supervisor', rooms: null,
      course_offerings: { term: '4-1', session: '2025-2026', teachers: null,
        courses: { code: 'CSE 4000', title: 'Project Supervision', credit: 3, course_type: 'Project' } } },
  ]);
  assert.equal(parallel.length, 3);
  assert.deepEqual(parallel.slice(0, 2).map(slot => slot.class_label), ['A1/A2', 'A2/A1']);
  assert.equal(parallel[2].slot_kind, 'supervisor');
  assert.equal(parallel[2].teachers.length, 0);
  assert.equal(parallel[2].room_number, '');
  const external = groupSlotsForDisplay([{
    id: 'slot-1', day_of_week: 1, start_time: '08:50:00', end_time: '09:40:00',
    room_number: 'CSE 101', section: 'B', rooms: { room_number: 'CSE 101', room_type: 'classroom' },
    course_offerings: { term: '1-1', session: '2025-2026', external_teacher_name: 'EXT', teachers: null,
      courses: { code: 'CSE 1101', title: 'Introduction to Computing', credit: 3, course_type: 'Theory' } },
  }]);
  assert.equal(formatCombinedTeacherInitials(external[0].teachers), 'EXT');
  assert.equal(formatCombinedTeacherInitials([
    { full_name: 'Teacher One', teacher_uid: 'MAH' },
    { full_name: 'Teacher Two', teacher_uid: 'external:SM' },
  ]), 'MAH/SM');
});
