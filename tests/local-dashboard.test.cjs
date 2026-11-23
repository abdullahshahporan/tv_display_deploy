const { test } = require('node:test');
const assert = require('node:assert/strict');
const { NextRequest } = require('next/server');

process.env.AUTH_SESSION_SECRET = 'local-dashboard-test-secret';
process.env.LOCAL_DASHBOARD_AUTO_LOGIN = 'true';
process.env.LOCAL_DASHBOARD_ADMIN_EMAIL = 'dummy.admin@local.test';

const profile = {
  user_id: '00000000-0000-4000-8000-000000000091',
  email: 'dummy.admin@local.test', role: 'ADMIN', is_active: true, session_version: 0,
};
const admin = require('../src/lib/supabaseAdmin.ts');
admin.getSupabaseAdmin = () => ({
  from(table) {
    return {
      select() {
        return {
          eq() {
            return { maybeSingle: async () => ({ data: table === 'profiles'
              ? profile : { full_name: 'Local Admin', permissions: { all: true } }, error: null }) };
          },
        };
      },
    };
  },
});

const { POST } = require('../src/app/api/auth/session/route.ts');

test('local dashboard gets a verified admin session only on loopback', async () => {
  const remote = await POST(new NextRequest('https://example.invalid/api/auth/session', { method: 'POST' }));
  assert.equal(remote.status, 401);

  const local = await POST(new NextRequest('http://localhost:3000/api/auth/session', { method: 'POST' }));
  assert.equal(local.status, 200);
  assert.equal((await local.json()).data.autoLogin, true);
  const cookie = local.headers.get('set-cookie');
  assert.match(cookie, /kuet_session=/);
  assert.doesNotMatch(cookie, /; Secure/i);

  const proxiedLocal = await POST(new NextRequest('http://0.0.0.0:3000/api/auth/session', {
    method: 'POST', headers: { host: 'localhost:3000' },
  }));
  assert.equal(proxiedLocal.status, 200);

  const restored = await POST(new NextRequest('http://localhost:3000/api/auth/session', {
    method: 'POST', headers: { cookie: cookie.split(';')[0] },
  }));
  assert.equal(restored.status, 200);
  assert.equal((await restored.json()).data.id, profile.user_id);
});
