'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const dataRoot = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'KUET CSE Interface');
const configPath = path.join(dataRoot, 'config.json');
if (!fs.existsSync(configPath)) {
  throw new Error('Local Interface config.json is missing. Start the installed Interface first.');
}
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
if (!config.jwtSecret || !config.sessionSecret || !config.adminEmail) {
  throw new Error('Local Interface configuration is incomplete.');
}

function jwt(role) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const claims = { role, aud: 'authenticated', iss: 'kuet-cse-local', iat: now, exp: now + 10 * 365 * 86400 };
  const input = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}`;
  return `${input}.${crypto.createHmac('sha256', config.jwtSecret).update(input).digest('base64url')}`;
}

const port = process.argv[2] || '3002';
if (!/^\d{4,5}$/.test(port) || Number(port) < 1024 || Number(port) > 65535) {
  throw new Error('Provide an available local port from 1024 to 65535.');
}
const localUrl = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  NODE_ENV: 'development',
  NEXT_PUBLIC_APP_URL: localUrl,
  NEXT_PUBLIC_SUPABASE_URL: localUrl,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'desktop-public-anon',
  NEXT_PUBLIC_CMS_SUPABASE_URL: localUrl,
  NEXT_PUBLIC_CMS_SUPABASE_ANON_KEY: 'desktop-public-anon',
  LOCAL_PUBLIC_ANON_KEY: jwt('anon'),
  SUPABASE_SERVICE_ROLE_KEY: jwt('service_role'),
  SUPABASE_JWT_SECRET: config.jwtSecret,
  AUTH_SESSION_SECRET: config.sessionSecret,
  POSTGREST_INTERNAL_URL: 'http://127.0.0.1:3001',
  SUPABASE_INTERNAL_URL: localUrl,
  CMS_SUPABASE_INTERNAL_URL: localUrl,
  CMS_SUPABASE_SECRET_KEY: '',
  CMS_SUPABASE_SECRET_KEY_ANOTHER: '',
  CMS_SUPABASE_SERVICE_ROLE_KEY: '',
  LOCAL_DASHBOARD_AUTO_LOGIN: 'true',
  LOCAL_DASHBOARD_ADMIN_EMAIL: config.adminEmail,
  TV_MEDIA_ROOT: path.join(dataRoot, 'tv-media'),
  PDFJS_WORKER_PATH: path.join(root, 'node_modules', 'pdfjs-dist', 'legacy', 'build', 'pdf.worker.mjs'),
};

const next = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next');
console.log(`Starting local dashboard preview at ${localUrl}/dashboard`);
const child = spawn(process.execPath, [next, 'dev', '--hostname', '127.0.0.1', '--port', port], {
  cwd: root,
  env,
  stdio: 'inherit',
  windowsHide: true,
});
child.on('error', (error) => { console.error(error.message); process.exitCode = 1; });
child.on('exit', (code) => { process.exitCode = code || 0; });
