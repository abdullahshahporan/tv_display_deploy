const { test } = require('node:test');
const assert = require('node:assert/strict');

const { splitCSVLine } = require('../src/components/upload/csvParser.ts');
const { parseCSV } = require('../src/components/upload/csvParser.ts');
const { createRoutineUploadConfig, courseUploadConfig } = require('../src/components/upload/configs.ts');

test('reordered short-code and course-code columns match exactly', () => {
  const config=createRoutineUploadConfig('4-1','2024-2025','A');
  const result=parseCSV('Teacher Short Code,Course Code,Day,Start Time,End Time,Room,Term,Session,Section\nSH,CSE 4105,Sunday,09:40,10:30,CSE 501,4-1,2024-2025,A',config.columns);
  assert.deepEqual(result.errors,[]);
  assert.equal(result.records[0].course_code,'CSE 4105');
  assert.equal(result.records[0].teacher_name,'SH');
});

test('quoted multiline CSV descriptions remain one record', () => {
  const result=parseCSV('Course Code,Title,Credit,Description\nCSE 4101,Demo,3,"Line one\nLine two"',courseUploadConfig.columns);
  assert.deepEqual(result.errors,[]);
  assert.equal(result.records.length,1);
  assert.equal(result.records[0].description,'Line one\nLine two');
});

test('keeps empty fields so later columns do not shift', () => {
  assert.deepEqual(splitCSVLine('Dr. A,a@kuet.ac.bd,,PROFESSOR'), ['Dr. A', 'a@kuet.ac.bd', '', 'PROFESSOR']);
  assert.deepEqual(splitCSVLine('101,,60,lab'), ['101', '', '60', 'lab']);
  assert.deepEqual(splitCSVLine('a,b,'), ['a', 'b', '']);
});

test('handles quoted commas and escaped quotes', () => {
  assert.deepEqual(splitCSVLine('"Doe, John",x@y.com'), ['Doe, John', 'x@y.com']);
  assert.deepEqual(splitCSVLine('"He said ""hi""",2'), ['He said "hi"', '2']);
});
