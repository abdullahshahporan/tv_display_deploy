import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sql = await readFile(path.join(root, 'deploy/sql/plain-postgres.sql'), 'utf8');
const db = new PGlite();
try {
  await db.exec(sql);
  const { rows } = await db.query(`
    select tablename from pg_tables where schemaname='public'
      and tablename = any($1::text[])
    order by tablename
  `, [[
    'profiles', 'teachers', 'courses', 'course_offerings', 'routine_slots',
    'cms_tv_announcements', 'cms_tv_ticker', 'cms_tv_events',
    'cms_tv_settings', 'cms_tv_devices',
  ]]);
  assert.equal(rows.length, 10, 'Academic and TV tables must all exist.');
  const { rows: columns } = await db.query(`
    select column_name from information_schema.columns
    where table_schema='public' and table_name='cms_tv_devices'
      and column_name='show_room_schedule'
  `);
  assert.equal(columns.length, 1, 'TV room schedule setting must exist.');
  console.log('Final plain PostgreSQL SQL loaded with academic and TV tables.');
} finally {
  await db.close();
}
