const { test } = require('node:test');
const assert = require('node:assert/strict');
const { deleteEach } = require('../src/lib/bulkDelete.ts');
const { parseCSV } = require('../src/components/upload/csvParser.ts');
const { teacherUploadConfig } = require('../src/components/upload/configs.ts');

test('marked delete runs one at a time and reports each failure without stopping', async () => {
  let running = 0;
  let maxRunning = 0;
  const seen = [];
  const result = await deleteEach(['A', 'B', 'C', 'D'], async (code) => {
    running++;
    maxRunning = Math.max(maxRunning, running);
    await new Promise((resolve) => setTimeout(resolve, 1));
    running--;
    seen.push(code);
    if (code === 'B') return 'in use by a routine';
    if (code === 'C') throw new Error('network down');
    return null;
  }, (code) => `Room ${code}`);
  assert.equal(maxRunning, 1);
  assert.deepEqual(seen, ['A', 'B', 'C', 'D']);
  assert.equal(result.deleted, 2);
  assert.deepEqual(result.failures, ['Room B: in use by a routine', 'Room C: network down']);
});

test('teacher CSV restores the leading 0 that Excel drops from mobile numbers', () => {
  const csv = 'Teacher Name,Short Code,Designation,Contact No.\nA,AA,PROFESSOR,1759223522\nB,BB,LECTURER,01712345678\nC,CC,LECTURER,+8801712345678';
  const { records, errors } = parseCSV(csv, teacherUploadConfig.columns);
  assert.deepEqual(errors, []);
  assert.deepEqual(records.map((row) => row.phone), ['01759223522', '01712345678', '+8801712345678']);
});
