// Schema parity: managed/self-hosted migrations versus the Windows baseline.
// Usage: node scripts/schema-parity.cjs <path-to-web-repo>
const fs = require('node:fs');
const path = require('node:path');
const web = path.resolve(process.argv[2]);
const win = path.resolve(__dirname, '..');
const { PGlite } = require(path.join(win, 'node_modules/@electric-sql/pglite'));

const COMPAT = `create role anon nologin; create role authenticated nologin;
  create role service_role nologin bypassrls; create role authenticator nologin noinherit;
  grant anon, authenticated, service_role to authenticator;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub',
      nullif(current_setting('request.jwt.claim.sub', true), '')), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated, service_role;`;

async function catalog(db) {
  const q = async sql => (await db.query(sql)).rows;
  return {
    tables: (await q(`select tablename t from pg_tables where schemaname='public'`)).map(r => r.t),
    columns: (await q(`select table_name||'.'||column_name||':'||data_type||':'||is_nullable c
      from information_schema.columns where table_schema='public'`)).map(r => r.c),
    rls: (await q(`select relname t from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relkind='r' and c.relrowsecurity`)).map(r => r.t),
    policies: (await q(`select tablename||'.'||policyname||':'||cmd p from pg_policies where schemaname='public'`)).map(r => r.p),
    functions: (await q(`select p.proname f from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'`)).map(r => r.f),
    triggers: (await q(`select event_object_table||'.'||trigger_name t from information_schema.triggers where trigger_schema='public'`)).map(r => r.t),
  };
}
const uniq = xs => [...new Set(xs)];

(async () => {
  const migrations = fs.readdirSync(path.join(web, 'supabase/migrations')).filter(f => f.endsWith('.sql')).sort();
  const winSql = fs.readFileSync(path.join(win, 'deploy/sql/plain-postgres.sql'), 'utf8');
  const included = [...winSql.matchAll(/^-- BEGIN supabase\/migrations\/(\S+)$/gm)].map(m => m[1]);

  const a = new PGlite();
  await a.exec(COMPAT);
  for (const f of included) await a.exec(fs.readFileSync(path.join(web, 'supabase/migrations', f), 'utf8'));
  const cms = new PGlite();
  await cms.exec(COMPAT);
  await cms.exec(fs.readFileSync(path.join(web, 'database/cms_baseline.sql'), 'utf8'));
  await cms.exec(fs.readFileSync(path.join(web, 'database/cms_security_boundary.sql'), 'utf8'));

  const b = new PGlite();
  await b.exec(winSql);

  const A = await catalog(a), C = await catalog(cms), B = await catalog(b);
  const tvTables = C.tables.filter(t => t.startsWith('cms_tv_'));
  const onTv = (s, sep) => tvTables.includes(s.split(sep)[0]);
  const ref = {
    tables: uniq([...A.tables, ...tvTables]),
    columns: uniq([...A.columns, ...C.columns.filter(c => onTv(c, '.'))]),
    rls: uniq([...A.rls, ...C.rls.filter(t => tvTables.includes(t))]),
    policies: uniq([...A.policies, ...C.policies.filter(p => onTv(p, '.'))]),
    functions: A.functions, triggers: uniq([...A.triggers, ...C.triggers.filter(t => onTv(t, '.'))]),
  };
  const report = { migrationsInBaseline: included.length, migrationsTotal: migrations.length, tvTables: tvTables.length, kinds: {} };
  for (const k of Object.keys(ref)) {
    const r = new Set(ref[k]), w = new Set(B[k]);
    report.kinds[k] = {
      reference: r.size, windows: w.size, shared: [...r].filter(x => w.has(x)).length,
      onlyReference: [...r].filter(x => !w.has(x)), onlyWindows: [...w].filter(x => !r.has(x)),
    };
  }
  console.log(JSON.stringify(report, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
