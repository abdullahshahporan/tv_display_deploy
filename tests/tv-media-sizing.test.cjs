const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mediaPresentation, layoutOverrideKeys } = require('../shared/tv-display/media.ts');
const { resolveTvLayout, TV_DEFAULT_LAYOUT } = require('../shared/tv-display/layout.ts');

test('management, viewer and player resolve the same defaults and device/global sizing', () => {
  assert.deepEqual(resolveTvLayout({},'TV1'),TV_DEFAULT_LAYOUT);
  assert.equal(resolveTvLayout({events_flex_all:'70',events_flex_TV1:'40'},'TV1').events_flex,40);
  assert.equal(resolveTvLayout({events_flex_all:'70'},'TV1').events_flex,70);
  assert.equal(resolveTvLayout({ticker_height_all:'bad'},'TV1').ticker_height,TV_DEFAULT_LAYOUT.ticker_height);
});

test('media has one stable fit and scale across all players', () => {
  assert.deepEqual(mediaPresentation({}), { fit: 'contain', scale: 100 });
  assert.deepEqual(mediaPresentation({ media_fit: 'cover', media_scale: 75 }), { fit: 'cover', scale: 75 });
  assert.deepEqual(mediaPresentation({ media_fit: 'bad', media_scale: NaN }), { fit: 'contain', scale: 100 });
  assert.equal(mediaPresentation({ media_scale: 500 }).scale, 100);
  assert.equal(mediaPresentation({ media_scale: -1 }).scale, 50);
});

test('global sizing clears device layout overrides without deleting content or visibility settings', () => {
  assert.deepEqual(layoutOverrideKeys({ events_flex_all: '70', events_flex_tv1: '40',
    ticker_height_tv2: '38', tv_show_events_tv1: 'false', department_name: 'CSE' }),
  ['events_flex_tv1', 'ticker_height_tv2']);
});

test('media schema upgrade preserves events and enforces saved sizing limits', async () => {
  const { PGlite } = require('@electric-sql/pglite');
  const db = new PGlite();
  try {
    await db.exec(require('node:fs').readFileSync('deploy/sql/plain-postgres.sql', 'utf8'));
    await db.exec("alter table cms_tv_events drop column media_fit, drop column media_scale; insert into cms_tv_events(title) values ('Existing event');");
    const upgrade = require('../desktop-host/upgrades.cjs').find(step => step.version === 3);
    await db.exec(upgrade.sql);
    await db.exec(upgrade.sql);
    const result = await db.query('select title,media_fit,media_scale from cms_tv_events');
    assert.deepEqual(result.rows, [{ title: 'Existing event', media_fit: 'contain', media_scale: 100 }]);
    await assert.rejects(db.exec('update cms_tv_events set media_scale=101'), /check constraint/);
    await assert.rejects(db.exec("update cms_tv_events set media_fit='auto'"), /check constraint/);
  } finally { await db.close(); }
});
