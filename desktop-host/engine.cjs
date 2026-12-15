'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const upgrades = require('./upgrades.cjs');

const resources = process.env.KUET_DESKTOP_RESOURCES || process.resourcesPath || __dirname;
const development = !fs.existsSync(path.join(resources, 'postgresql'));
const bin = path.join(resources, ...(development ? ['vendor', 'postgresql-17', 'bin'] : ['postgresql', 'bin']));
const resourceFile = (installed, source) => path.join(resources, development ? source : installed);
const postgresExe = (name) => path.join(bin, `${name}.exe`);
const database = 'kuet_cse';
const pgPort = 55432;
const apiPort = 3001;
const webPort = 3000;
const workers = [];

function dataRoot() {
  return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'KUET CSE Interface');
}
function paths() {
  const root = dataRoot();
  return {
    root, cluster: path.join(root, 'postgres'), media: path.join(root, 'tv-media'),
    backups: path.join(root, 'backups'), logs: path.join(root, 'logs'),
    config: path.join(root, 'config.json'),
  };
}
function secret(bytes = 32) { return crypto.randomBytes(bytes).toString('base64url'); }
function sqlString(value) { return `'${String(value).replaceAll("'", "''")}'`; }
function jwt(claims, key) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const input = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}`;
  return `${input}.${crypto.createHmac('sha256', key).update(input).digest('base64url')}`;
}
function run(file, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, {
      cwd: options.cwd || resources, env: options.env || process.env,
      windowsHide: true, stdio: options.input == null ? ['ignore', 'pipe', 'pipe'] : ['pipe', 'pipe', 'pipe'],
    });
    let out = '', err = '';
    child.stdout.on('data', (buf) => { out += buf; });
    child.stderr.on('data', (buf) => { err += buf; });
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve(out.trim()) : reject(new Error(`${path.basename(file)} exited ${code}: ${err || out}`)));
    if (options.input != null) child.stdin.end(options.input);
  });
}
function detached(file, args, options = {}) {
  const log = fs.openSync(options.log, 'a');
  const child = spawn(file, args, {
    cwd: options.cwd || resources, env: options.env || process.env,
    detached: options.detached !== false, windowsHide: true, stdio: ['ignore', log, log],
  });
  fs.closeSync(log);
  workers.push({ child, file });
  child.unref();
  return child;
}
function stop() {
  const running = workers.splice(0);
  for (const { child, file } of running) {
    if (path.basename(file).toLowerCase() !== 'postgres.exe') {
      try { child.kill(); } catch {}
    }
  }
  if (running.some(({ file }) => path.basename(file).toLowerCase() === 'postgres.exe')) {
    spawnSync(postgresExe('pg_ctl'), ['-D', paths().cluster, '-m', 'fast', '-w', 'stop'], {
      windowsHide: true, timeout: 15000, stdio: 'ignore',
    });
  }
}
function pgEnv(config) {
  return { ...process.env, PGPASSWORD: config.dbPassword, PGHOST: '127.0.0.1', PGPORT: String(pgPort), PGUSER: 'postgres', PATH: `${bin}${path.delimiter}${process.env.PATH || ''}` };
}
function psql(config, args, input) {
  return run(postgresExe('psql'), ['-X', '-v', 'ON_ERROR_STOP=1', '-w', '-U', 'postgres', '-p', String(pgPort), ...args], { env: pgEnv(config), input });
}
async function waitFor(url, label) {
  for (let n = 0; n < 90; n++) {
    try { const response = await fetch(url, { signal: AbortSignal.timeout(1000) }); if (response.ok) return; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`${label} did not become ready. Check logs in ${paths().logs}.`);
}
function saveConfig(p, config) {
  fs.writeFileSync(p.config, JSON.stringify(config, null, 2), { flag: 'wx', mode: 0o600 });
}
function getConfig(p) {
  if (fs.existsSync(p.config)) {
    const value = JSON.parse(fs.readFileSync(p.config, 'utf8'));
    if (!value.dbPassword || !value.jwtSecret || !value.adminEmail) throw new Error('Local configuration is incomplete. Data was not changed.');
    return value;
  }
  if (fs.existsSync(path.join(p.cluster, 'PG_VERSION'))) throw new Error('Database exists but config.json is missing. Restore the config from backup; data was not changed.');
  const config = {
    dbPassword: secret(), apiPassword: secret(), jwtSecret: secret(48),
    sessionSecret: secret(48), adminEmail: 'admin@kuetcse.local',
    adminPassword: secret(16), createdAt: new Date().toISOString(),
  };
  saveConfig(p, config);
  return config;
}
async function startPostgres(p, config) {
  const pgVersion = path.join(p.cluster, 'PG_VERSION');
  if (!fs.existsSync(pgVersion)) {
    if (fs.existsSync(p.cluster) && fs.readdirSync(p.cluster).length) throw new Error('PostgreSQL data directory is nonempty but not initialized. It was not changed.');
    const passwordFile = path.join(p.root, `.pg-init-${process.pid}`);
    fs.writeFileSync(passwordFile, config.dbPassword, { mode: 0o600 });
    try {
      await run(postgresExe('initdb'), ['-D', p.cluster, '-U', 'postgres', '-A', 'scram-sha-256', '--pwfile', passwordFile, '--encoding=UTF8', '--no-instructions'], { env: pgEnv(config) });
    } finally { fs.rmSync(passwordFile, { force: true }); }
  }
  const status = await run(postgresExe('pg_ctl'), ['-D', p.cluster, 'status'], { env: pgEnv(config) }).then(() => true, () => false);
  if (!status) {
    // On Windows, detaching the postmaster leaves each worker without an
    // inherited console, so PostgreSQL creates a visible console per worker.
    detached(postgresExe('postgres'), ['-D', p.cluster, '-h', '127.0.0.1', '-p', String(pgPort)], {
      env: pgEnv(config), log: path.join(p.logs, 'postgres.log'), detached: process.platform !== 'win32',
    });
    let running = false;
    for (let n = 0; n < 30; n++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      running = await psql(config, ['-d', 'postgres', '-Atqc', 'select 1']).then(() => true, () => false);
      if (running) break;
    }
    if (!running) throw new Error(`PostgreSQL did not start. Check ${path.join(p.logs, 'postgres.log')}.`);
  }
  await psql(config, ['-d', 'postgres', '-Atqc', 'select 1']);
}
async function makeBackup(p, config, version) {
  const file = path.join(p.backups, `before-schema-${version}-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`);
  await run(postgresExe('pg_dump'), ['-Fc', '-f', file, '-U', 'postgres', '-p', String(pgPort), database], { env: pgEnv(config) });
  return file;
}
async function applySchema(p, config) {
  const exists = await psql(config, ['-d', 'postgres', '-Atqc', `select 1 from pg_database where datname=${sqlString(database)}`]);
  if (!exists) await run(postgresExe('createdb'), ['-U', 'postgres', '-p', String(pgPort), database], { env: pgEnv(config) });
  const marker = await psql(config, ['-d', database, '-Atqc', "select to_regclass('public.kuet_schema_version') is not null"]);
  if (marker === 'f') {
    const legacy = await psql(config, ['-d', database, '-Atqc', "select to_regclass('public.profiles') is not null"]);
    if (legacy === 't') throw new Error('Existing tables have no schema version. Refusing to run the fresh-install SQL over data.');
    const baseline = resourceFile('plain-postgres.sql', '../deploy/sql/plain-postgres.sql');
    const sql = `${fs.readFileSync(baseline, 'utf8')}\nCREATE TABLE public.kuet_schema_version (version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());\nINSERT INTO public.kuet_schema_version(version) VALUES (1);\nALTER ROLE authenticator WITH LOGIN PASSWORD ${sqlString(config.apiPassword)};\n`;
    await psql(config, ['-d', database, '-1'], sql);
  }
  let version = Number(await psql(config, ['-d', database, '-Atqc', 'select max(version) from public.kuet_schema_version']));
  if (!Number.isSafeInteger(version) || version < 1) throw new Error('Invalid schema version. Database was not reset.');
  const ordered = [...upgrades].sort((a, b) => a.version - b.version);
  for (const upgrade of ordered) {
    if (upgrade.version <= version) continue;
    if (upgrade.version !== version + 1) throw new Error(`Missing schema upgrade from version ${version}.`);
    await makeBackup(p, config, version);
    await psql(config, ['-d', database, '-1'], `${upgrade.sql}\nINSERT INTO public.kuet_schema_version(version) VALUES (${upgrade.version});\n`);
    version = upgrade.version;
  }
  return version;
}
async function ensureAdmin(config) {
  const existing = await psql(config, ['-d', database, '-Atqc', `select 1 from public.profiles where email=${sqlString(config.adminEmail)}`]);
  if (existing) return;
  const bcrypt = require(resourceFile('bcryptjs', '../node_modules/bcryptjs'));
  const hash = await bcrypt.hash(config.adminPassword, 12);
  const id = crypto.randomUUID();
  const sql = `INSERT INTO public.profiles(user_id, role, email, password_hash, is_active) VALUES (${sqlString(id)}::uuid, 'ADMIN', ${sqlString(config.adminEmail)}, ${sqlString(hash)}, true);\n` +
    `INSERT INTO public.admins(user_id, full_name, permissions) VALUES (${sqlString(id)}::uuid, 'Local Administrator', '{"all":true}'::jsonb);\n` +
    `INSERT INTO public.staffs(user_id, full_name, designation, department, is_admin) VALUES (${sqlString(id)}::uuid, 'Local Administrator', 'Administrator', 'CSE', true);\n`;
  await psql(config, ['-d', database, '-1'], sql);
}
function ensureFolders(p) {
  for (const folder of [p.root, p.media, p.backups, p.logs]) fs.mkdirSync(folder, { recursive: true });
}
async function updateOnly() {
  const p = paths(); ensureFolders(p);
  const config = getConfig(p);
  await startPostgres(p, config);
  const version = await applySchema(p, config);
  await ensureAdmin(config);
  return `Database ready at schema version ${version}. Existing records were kept.\nData: ${p.root}`;
}
/** onProgress(label) lets the splash window show which startup step is running. */
async function start(onProgress = () => {}) {
  const p = paths(); ensureFolders(p);
  const config = getConfig(p);
  onProgress('Starting the database');
  await startPostgres(p, config);
  onProgress('Checking the database schema');
  await applySchema(p, config);
  await ensureAdmin(config);

  const jwtClaims = (role) => ({ role, aud: 'authenticated', iss: 'kuet-cse-local', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 10 * 365 * 86400 });
  const anonKey = jwt(jwtClaims('anon'), config.jwtSecret);
  const serviceKey = jwt(jwtClaims('service_role'), config.jwtSecret);
  const apiEnv = {
    ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH || ''}`,
    PGRST_DB_URI: `postgres://authenticator:${encodeURIComponent(config.apiPassword)}@127.0.0.1:${pgPort}/${database}`,
    PGRST_DB_SCHEMAS: 'public', PGRST_DB_ANON_ROLE: 'anon',
    PGRST_JWT_SECRET: config.jwtSecret,
    PGRST_SERVER_HOST: '127.0.0.1', PGRST_SERVER_PORT: String(apiPort),
  };
  try {
    await fetch(`http://127.0.0.1:${apiPort}/`, { signal: AbortSignal.timeout(700) });
    throw new Error(`Port ${apiPort} is already in use. Close the previous interface instance.`);
  } catch (error) { if (String(error.message).includes('already in use')) throw error; }
  onProgress('Starting the data service');
  detached(resourceFile('postgrest.exe', 'vendor/postgrest/postgrest.exe'), [], { env: apiEnv, log: path.join(p.logs, 'postgrest.log') });
  await waitFor(`http://127.0.0.1:${apiPort}/`, 'PostgREST');

  const web = resourceFile('web', 'runtime-web');
  const webEnv = {
    ...process.env, NODE_ENV: 'production', PORT: String(webPort), HOSTNAME: '127.0.0.1',
    NEXT_PUBLIC_APP_URL: `http://127.0.0.1:${webPort}`,
    NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${webPort}`,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'desktop-public-anon',
    LOCAL_PUBLIC_ANON_KEY: anonKey, SUPABASE_SERVICE_ROLE_KEY: serviceKey,
    SUPABASE_JWT_SECRET: config.jwtSecret, AUTH_SESSION_SECRET: config.sessionSecret,
    POSTGREST_INTERNAL_URL: `http://127.0.0.1:${apiPort}`,
    SUPABASE_INTERNAL_URL: `http://127.0.0.1:${webPort}`,
    LOCAL_DASHBOARD_AUTO_LOGIN: 'true', LOCAL_DASHBOARD_ADMIN_EMAIL: config.adminEmail,
    TV_MEDIA_ROOT: p.media,
    PDFJS_WORKER_PATH: path.join(web, 'pdf.worker.min.mjs'),
  };
  try {
    await fetch(`http://127.0.0.1:${webPort}/`, { signal: AbortSignal.timeout(700) });
    throw new Error(`Port ${webPort} is already in use. Close the previous interface instance.`);
  } catch (error) { if (String(error.message).includes('already in use')) throw error; }
  onProgress('Starting the dashboard');
  detached(resourceFile('node.exe', 'vendor/node.exe'), [path.join(web, 'server.js')], { cwd: web, env: webEnv, log: path.join(p.logs, 'web.log') });
  await waitFor(`http://127.0.0.1:${webPort}/dashboard`, 'Dashboard');
  return { version: 1, dataRoot: p.root };
}

if (require.main === module) {
  const updateMode = process.argv.includes('--database-update');
  const task = updateMode ? updateOnly : () => start();
  task().then((result) => { process.stdout.write(`${typeof result === 'string' ? result : 'Dashboard ready'}\n`); }, (error) => {
    process.stderr.write(`${String(error.stack || error)}\n`);
    process.exitCode = 1;
  }).finally(() => { if (updateMode) stop(); });
}
module.exports = { start, stop, updateOnly, dataRoot, paths, applySchema };
