// Upgrade v5 adds the TV Faculty Info switch and teacher photos on top of the shipped schema.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { PGlite } = require('@electric-sql/pglite');

test('all upgrades apply in order; faculty switch defaults off and teacher photo is stored', async () => {
  const db = new PGlite();
  try {
    await db.exec(fs.readFileSync('deploy/sql/plain-postgres.sql', 'utf8'));
    for (const step of [...require('../desktop-host/upgrades.cjs')].sort((a, b) => a.version - b.version)) {
      await db.exec(step.sql);
    }
    await db.exec(`
      insert into cms_tv_devices(name) values ('TV1');
      insert into profiles(user_id, role, email, password_hash) values ('00000000-0000-0000-0000-000000000001','TEACHER','t@teacher.local','x');
      insert into teachers(user_id, teacher_uid, full_name, phone, photo_url)
        values ('00000000-0000-0000-0000-000000000001','MI','Dr. Md. Milon Islam','','http://localhost:3000/storage/v1/object/public/cms-images/tv-events/a.webp');
    `);
    const device = await db.query("select show_faculty_info from cms_tv_devices where name='TV1'");
    assert.equal(device.rows[0].show_faculty_info, false);
    const teacher = await db.query("select photo_url from teachers where teacher_uid='MI'");
    assert.match(teacher.rows[0].photo_url, /a\.webp$/);
  } finally {
    await db.close();
  }
});
