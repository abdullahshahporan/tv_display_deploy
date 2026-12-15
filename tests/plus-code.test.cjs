const { test } = require('node:test');
const assert = require('node:assert/strict');

const { decodePlusCode } = require('../src/lib/plusCode.ts');

// Google's documented example: 849VCWC8+R9 is the Googleplex, cell centre 37.4220625, -122.0840625.
test('decodes the 5th pair (digits 9–10) at 0.000125° resolution', () => {
  const p = decodePlusCode('849VCWC8+R9');
  assert.ok(p);
  assert.ok(Math.abs(p.lat - 37.4220625) < 0.000001, `lat ${p.lat}`);
  assert.ok(Math.abs(p.lng - -122.0840625) < 0.000001, `lng ${p.lng}`);
});

test('grid digits refine beyond 10 digits', () => {
  const ten = decodePlusCode('849VCWC8+R9');
  const eleven = decodePlusCode('849VCWC8+R9C');
  assert.ok(ten && eleven);
  assert.ok(Math.abs(eleven.lat - ten.lat) < 0.000125);
  assert.ok(Math.abs(eleven.lng - ten.lng) < 0.000125);
});

test('short KUET code expands against Khulna', () => {
  const p = decodePlusCode('VGX2+QJQ Khulna');
  assert.ok(p);
  // KUET CSE building, as documented in src/lib/plusCode.ts.
  assert.ok(Math.abs(p.lat - 22.8994) < 0.0002 && Math.abs(p.lng - 89.5016) < 0.0002, `${p.lat}, ${p.lng}`);
});

test('rejects invalid input', () => {
  assert.equal(decodePlusCode(''), null);
  assert.equal(decodePlusCode('not a code'), null);
  assert.equal(decodePlusCode('849VCWC8+R'), null, 'odd number of pair digits');
});
