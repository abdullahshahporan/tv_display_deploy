# Windows dashboard app + extended-monitor TV Player: কাজের তালিকা

এই checklist `plan.md` অনুসরণ করে। TV Player হলো repo-র বর্তমান Windows Electron app (`tv-player-app/`)।

## 1.0-এ করা হয়েছে

- [x] Fresh PostgreSQL schema version 1, প্রতি PC-তে random database/API/session secret ও local admin।
- [x] `--database-update` একই SQL দ্বিতীয়বার চালায় না; isolated test-এ update-এর পর record রয়ে গেছে।
- [x] Next dashboard, PostgreSQL, PostgREST, Node ও TV Player Windows installer build।
- [x] Local dashboard session, TV snapshot ও packaged-resource updater পরীক্ষা।
- [x] Web lint, typecheck, 28 test; TV typecheck, 10 test; দুই production build।
- [x] Windows login startup, close-to-tray ও local loopback setup implementation।

## 1.0 release-এর অযাচাইকৃত অংশ

- [ ] Clean Windows PC-তে installer GUI, reboot ও extended monitor পরীক্ষা। Build environment-এর sandbox-এ Electron crash reporter access denied হয়েছে।
- [ ] Windows service, first-run owner wizard, full backup/restore UI, install/uninstall data retention পরীক্ষা।
- [ ] ছয়টি visible dashboard module-এর প্রত্যেকটি CRUD flow ও physical TV monitor-এ actual display পরীক্ষা।
- [ ] ভবিষ্যৎ schema version 2-এর বাস্তব migration/backup recovery পরীক্ষা (বর্তমানে নতুন migration নেই)।

## P0 — Clean Windows PC feasibility

- [ ] **P0.1** Windows 10/11 x64, install privilege, extended monitor/TV connector, Windows user login ও target TV সংখ্যা দিয়ে test matrix তৈরি করুন।
- [ ] **P0.2** `compose.yaml`, `deploy/sql/plain-postgres.sql`, `Dockerfile`, TV snapshot API ও `tv-player-app/` থেকে binaries/ports/data path inventory করুন।
- [ ] **P0.3** Clean Windows VM-এ pinned PostgreSQL + required DLL, PostgREST Windows binary, Node runtime ও Next standalone output **Docker ছাড়া** চালান। `GET /api/tv-display/snapshot?target=all` HTTP 200 হতে হবে।
- [ ] **P0.4** Binary license, architecture, checksum ও repeatable build/download source নথিবদ্ধ করুন; `127.0.0.1:3000` port conflict handling পরীক্ষা করুন।
- [ ] **P0 gate** Clean VM-এ PostgreSQL, PostgREST, Next process, dashboard ও TV snapshot কাজ করে।

## P1 — Fresh local DB ও backend service

**নির্ভরতা:** P0 gate। **মূল ফাইল:** `deploy/sql/plain-postgres.sql`, `deploy/docker/02-api-user.sh`, নতুন `desktop-host/`।

- [ ] **P1.1** `%ProgramData%\KUET CSE\`-এ `postgres/`, `tv-media/`, `config/`, `backups/`, `logs/` তৈরি এবং folder permission সীমিত করুন।
- [ ] **P1.2** First install-এ cluster না থাকলে `initdb`, app DB, random DB/API/session secret তৈরি করুন। Existing data folder পেলে init/reset বন্ধ রাখুন।
- [ ] **P1.3** Windows-compatible role bootstrap তৈরি করে `plain-postgres.sql` fresh DB-তে একবার apply করুন; প্রয়োজনীয় teacher/course/room/routine/TV/role table ও policy যাচাই করুন।
- [ ] **P1.4** `schema_version`, ordered code-managed upgrade steps, upgrade-পূর্ব backup ও failure recovery তৈরি করুন। Fresh-install SQL file canonical থাকবে।
- [ ] **P1.5** Windows service/supervisor PostgreSQL → PostgREST → Next start, health-check, restart ও graceful stop করবে। সব server loopback-only হবে।
- [ ] **P1 gate** Fresh PC-তে empty DB; reboot/reinstall-এ data অক্ষত; failure-এ repair message, silent reset নয়।

## P2 — Dashboard Windows application

**নির্ভরতা:** P1 gate। **মূল ফাইল:** নতুন `desktop-host/`, `src/Home/dashboard.tsx`, `src/app/api/auth/session/route.ts`।

- [ ] **P2.1** Electron window-তে বর্তমান Next dashboard খুলুন; backend starting/ready/error UI দিন। App window বন্ধ হলেও backend চলবে।
- [ ] **P2.2** First-run owner/admin setup wizard করুন। Release build-এ dummy admin/fixed password রাখবেন না; trusted local Windows session-এ পরবর্তী launch dashboard খুলবে।
- [ ] **P2.3** Teacher Info, Course List, Teacher & Course, Room Info, Class Routine ও TV Display-এর create/edit/list flow packaged runtime-এ পরীক্ষা করুন। Role Governance পরে enable করতে হবে।
- [ ] **P2.4** Service status, database health, backup/restore ও diagnostics UI দিন; secret/log redaction করুন।
- [ ] **P2 gate** Node/npm/Docker নেই এমন Windows PC-তে installer থেকে dashboard ও ছয়টি visible module কাজ করে।

## P3 — বর্তমান Windows TV Player-কে local backend-এর সঙ্গে জোড়া

**নির্ভরতা:** P1–P2 gate। **মূল ফাইল:** `tv-player-app/src/lib/supabase.ts`, `src/pages/ControlPage.tsx`, `src/pages/PlayerPage.tsx`, `electron/main.ts`, `electron/displayConfig.ts`, `shared/tv-display/domain.ts`।

- [ ] **P3.1** TV Player-এ runtime-configurable local backend URL যোগ করুন, default `http://127.0.0.1:3000`। Packaged EXE-তে URL বদলাতে rebuild লাগবে না।
- [ ] **P3.2** Local `/api/tv-display/devices` ও `/api/tv-display/snapshot?target=...` থেকে device/content/routine fetch নিশ্চিত করুন; TV Player-এ DB/admin credential থাকবে না।
- [ ] **P3.3** Windows Display Settings-এর **Extend** mode-এ Control Page দিয়ে TV target → physical display mapping, fullscreen open, unplug/replug recovery ও ভুল display এড়িয়ে চলা পরীক্ষা করুন।
- [ ] **P3.4** Player-এর launch-at-login ও prevent-display-sleep setting পরীক্ষা করুন। Backend service Windows boot-এ চলবে; visible TV window user login-এর পরে খুলবে।
- [ ] **P3.5** Snapshot v2, revision/ETag, প্রায় ৬০–৬৫ সেকেন্ড polling, event media cache, offline/last-updated এবং reconnect behaviour পরীক্ষা করুন।
- [ ] **P3.6** Routine, visiting teacher, announcement, ticker, event/image, breaking news, per-device layout/visibility ও `Asia/Dhaka` clock একই monitor-এ যাচাই করুন।
- [ ] **P3 gate** Portal edit → local snapshot → extended TV monitor; app/backend restart ও temporary outage-এর পর সঠিক content ফিরে আসে।

## P4 — Backup, package ও release

**নির্ভরতা:** P1–P3 gate।

- [ ] **P4.1** `pg_dump` + `tv-media/`-সহ versioned backup export; checksum/schema check, service stop/restore/restart health flow তৈরি করুন।
- [ ] **P4.2** Dashboard Windows installer বানান; PostgreSQL/PostgREST/Node/Next runtime, service, Electron shell ও repair command bundle করুন। `tv-player-app`-এর Windows installer `npm run package` দিয়ে build করুন।
- [ ] **P4.3** Reinstall/update-এ data অক্ষত; uninstall-এ data-retention default এবং delete data আলাদা explicit option রাখুন। Shipped secret, dummy credential বা `.env.docker` থাকবে না।
- [ ] **P4.4** Clean-PC matrix: fresh install, update, reboot/login, power loss, disk full, port conflict, backup/restore, TV unplug/replug, sleep/wake ও uninstall/retain।
- [ ] **P4.5** দুই TV target/monitor থাকলে target isolation ও monitor mapping; backend বন্ধ হলে cached view; backend ফের এলে refresh পরীক্ষা করুন।
- [ ] **P4.6** Artifact দিয়ে full flow: teacher → course → room → assignment → routine slot → TV content/settings → extended monitor-এ দেখা; restart-এ data থাকে।
- [ ] **Release gate** Windows dashboard installer ও Windows TV Player installer, repeatable build, clean install/setup guide, backup/restore guide, diagnostics guide এবং acceptance test record প্রস্তুত।

## প্রতিটি implementation change-এর যাচাই

- [ ] Web/backend: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`।
- [ ] TV Player: `cd tv-player-app`, `npm run typecheck`, `npm test`, `npm run build`, `npm run package`।
- [ ] Fresh SQL install এবং nonempty DB upgrade আলাদাভাবে পরীক্ষা; existing data reset নয়।
- [ ] শেষ পরীক্ষা local source/dev server দিয়ে নয়, installed Windows artifacts ও extended monitor দিয়ে।

## এই release-এর scope

একটি Windows host PC + তার extended TV monitor(s)। অন্য PC থেকে access, public Internet, cloud hosting, Android APK এবং একাধিক PC-র মধ্যে database sync এই পরিকল্পনার অংশ নয়।
