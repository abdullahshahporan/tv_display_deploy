const { test } = require('node:test');
const assert = require('node:assert/strict');

const { isPeriodCovered } = require('../src/modules/ClassRoutine/helpers.ts');

const slot = (day, start, end) => ({ day_of_week: day, start_time: start, end_time: end });

test('a class after a multi-period lab stays visible', () => {
  // Sunday: lab P1–P3 (08:00–10:30) and a theory class in P4 (10:40–11:30).
  const slots = [slot(0, '08:00:00', '10:30:00'), slot(0, '10:40:00', '11:30:00')];
  assert.equal(isPeriodCovered(slots, 0, 1), true, 'P2 is inside the lab');
  assert.equal(isPeriodCovered(slots, 0, 2), true, 'P3 is inside the lab');
  assert.equal(isPeriodCovered(slots, 0, 3), false, 'P4 class must render');
  assert.equal(isPeriodCovered(slots, 0, 4), false, 'P5 is free');
});

test('coverage is per day and ignores the starting period', () => {
  const slots = [slot(2, '14:30:00', '17:00:00')]; // Tuesday P7–P9
  assert.equal(isPeriodCovered(slots, 2, 6), false, 'the start cell itself is not covered');
  assert.equal(isPeriodCovered(slots, 2, 8), true);
  assert.equal(isPeriodCovered(slots, 3, 8), false, 'other days are unaffected');
});
