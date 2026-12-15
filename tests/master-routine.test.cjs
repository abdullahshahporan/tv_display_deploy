const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { parseMasterDocx, parseMasterPdf } = require('../src/lib/masterRoutineParser.ts');
const { createRoutineUploadConfig } = require('../src/components/upload/configs.ts');

test('the supplied DOCX and PDF produce reviewable teacher timetable slots', async () => {
  const options = ['3-1', '2023-2024', 'A'];
  const [docx, pdf] = await Promise.all([
    parseMasterDocx(await readFile('tests/fixtures/master-routine.docx'), ...options),
    parseMasterPdf(await readFile('tests/fixtures/master-routine.pdf'), ...options),
  ]);
  for (const result of [docx, pdf]) {
    assert.ok(result.slots.length >= 30, 'the master grid should have many slots for this term');
    assert.ok(result.slots.some(slot => slot.course_code === 'CSE 3109' &&
      slot.teacher_name === 'Dr. K. M. Azharul Hasan' && slot.day_of_week === 0));
    assert.ok(result.slots.some(slot => slot.course_code === 'CSE 3106' && slot.room_number === '104'));
    assert.ok(result.slots.every(slot => slot.term === '3-1' && slot.section === 'A' && slot.session === '2023-2024'));
    assert.ok(result.slots.every(slot => slot.start_time < slot.end_time));
  }
  const noMatch = await parseMasterDocx(await readFile('tests/fixtures/master-routine.docx'), '2-2', '2023-2024', 'A');
  assert.equal(noMatch.recognized, true);
  assert.equal(noMatch.slots.length, 0);

  const [allDocx, allPdf] = await Promise.all([
    parseMasterDocx(await readFile('tests/fixtures/master-routine.docx'), '', '2025-2026', ''),
    parseMasterPdf(await readFile('tests/fixtures/master-routine.pdf'), '', '2025-2026', ''),
  ]);
  for (const result of [allDocx, allPdf]) {
    assert.ok(result.slots.some(slot => slot.term === '3-1' && slot.session === '2023-2024' && slot.section === 'A'));
    assert.ok(result.slots.some(slot => slot.term === '1-1' && slot.session === '2024-2025' && slot.section === 'B'));
    assert.ok(!result.slots.some(slot => slot.term === '3-2'));
    const imported = createRoutineUploadConfig('3-2', '2025-2026', 'A')
      .transformForApi([result.slots.find(slot => slot.term === '1-1' && slot.section === 'B')]);
    assert.equal(imported.items[0].term, '1-1');
    assert.equal(imported.items[0].session, '2024-2025');
    assert.equal(imported.items[0].section, 'B');
  }
});
