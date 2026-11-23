# Windows PC application ও extended-monitor TV Player: নির্মাণ পরিকল্পনা

## 1.0 implementation status (23 November 2026)

`KUET-CSE-Windows-1.0.1.zip`-এ তিনটি ফাইল আছে: Interface installer, TV Player installer, ও `DATABASE_COMMANDS.txt`। Interface installer PostgreSQL 17, PostgREST 16.4, Node, Next standalone এবং প্রথমবারের SQL সঙ্গে আনে। `%LOCALAPPDATA%\KUET CSE Interface\`-এ database, config, TV media ও logs থাকে। App Windows user login-এ চালু হওয়ার setting দেয়; window বন্ধ করলে tray-তে থাকে।

বর্তমান visible dashboard module ছয়টি: Teacher Info, Course List, Teacher & Course, Room Info, Class Routine এবং TV Display। Role Governance-এর code ও API পরে ব্যবহারের জন্য আছে, কিন্তু menu ও dashboard view আপাতত hidden।

প্রথম launch-এ schema version 1 একবার তৈরি হয়। ভবিষ্যৎ version-এর ordered SQL `desktop-host/upgrades.cjs`-এ যোগ করতে হবে; `--database-update` একই version আবার চালায় না এবং নতুন migration-এর আগে `pg_dump` রাখে। বর্তমানে কোনো version 2 migration নেই। Local test-এ fresh schema, repeated update-এ record preservation, admin session এবং TV snapshot যাচাই হয়েছে।

এই release-এ Windows service, first-run owner wizard, full media backup/restore UI এবং clean Windows VM/extended monitor end-to-end test এখনো বাকি। Backend tray app চালু থাকা পর্যন্ত চলে; Quit করলে TV Player নতুন snapshot নিতে পারবে না। নিচের অংশগুলো পূর্ণ লক্ষ্যের নকশা হিসেবে রাখা হয়েছে।

## ১. লক্ষ্য ও নির্দিষ্ট setup

একটি Windows PC-তে department management application ইনস্টল হবে। প্রথমবার ইনস্টলে **সেই PC-তে নতুন খালি PostgreSQL database ও সব table** তৈরি হবে। Officer বর্তমান dashboard দিয়েই Teacher Info, Course List, Teacher & Course, Room Info, Class Routine ও TV Display চালাবেন। Role Governance পরে visible করা হবে। **বর্তমান Windows TV Player** (`tv-player-app/`) একই PC-তে ইনস্টল হবে; Windows Display Settings-এ TV-কে **Extend** করা দ্বিতীয় monitor হিসেবে সেট করে player-এ ওই display নির্বাচন করা হবে। Portal-এ save করা routine ও TV content ওই monitor-এ দেখা যাবে।

এই পরিকল্পনায় host ও TV player **একই Windows PC-তে** চলে। TV player-এর deliverable Windows `.exe` installer; Android app নির্মাণের প্রয়োজন নেই। নতুন PC-তে install করলে তার নিজের database হবে; পুরোনো PC-র data আনতে আলাদা backup/restore লাগবে। Internet বা Docker installed PC-তে লাগবে না।

## ২. বর্তমান repo থেকে যা reuse হবে

| অংশ | বর্তমান ফাইল | নতুন application-এ ভূমিকা |
| --- | --- | --- |
| Dashboard/UI | `src/Home/dashboard.tsx`, `src/components/Sidebar.tsx`, `src/modules/` | ছয়টি visible module Electron window-তে দেখানো; Role Governance hidden |
| Database schema | `deploy/sql/plain-postgres.sql` | প্রতিটি নতুন PC-তে fresh DB/table তৈরি |
| Local stack | `compose.yaml`, `Dockerfile` | development/reference; installer-এ native Windows runtime হবে |
| TV snapshot | `src/app/api/tv-display/snapshot/route.ts`, `src/services/tvScheduleResolver.ts`, `shared/tv-display/domain.ts` | routine + TV content-এর একীভূত read-only payload |
| Windows TV app | `tv-player-app/electron/main.ts`, `displayConfig.ts`, `src/pages/ControlPage.tsx`, `PlayerPage.tsx` | TV target → extended monitor mapping ও fullscreen display |
| TV app fetch/cache | `tv-player-app/src/lib/supabase.ts`, `electron/snapshotStore.ts`, `electron/mediaCache.ts` | একই PC-র snapshot পড়া ও offline fallback |

দৃশ্যমান UI-এর file-by-file edit map `CURRENT_UI_FILE_MAP.md`-এ আছে। Legacy filename-এ `Supabase` শব্দ থাকলেও বর্তমান local setup PostgreSQL/PostgREST ব্যবহার করে; PC build-এও remote Supabase account লাগবে না।

## ৩. Runtime architecture

```mermaid
flowchart LR
  Officer[Officer] --> Desktop[Windows dashboard app<br/>Electron window]
  Desktop --> Web[Next.js server<br/>127.0.0.1:3000]
  Web --> API[Existing API routes]
  API --> REST[PostgREST<br/>loopback only]
  REST --> DB[(Local PostgreSQL)]
  API --> Media[(Local TV media)]
  Web --> Snapshot[TV snapshot API]
  Snapshot --> Player[Windows TV Player]
  Player --> Monitor[Extended TV monitor<br/>fullscreen]
```

- **Dashboard installer:** নতুন `desktop-host/` Electron shell বিদ্যমান Next.js dashboard খুলবে। Window বন্ধ হলেও backend service চালু থাকবে, যাতে TV Player content নিতে পারে। Electron-এর [packaging guide](https://www.electronjs.org/docs/latest/tutorial/application-distribution) অনুযায়ী shell ও runtime resources Windows installer-এ bundle করা হবে।
- **Backend runtime:** pinned Windows PostgreSQL binary, PostgREST binary, Node runtime ও Next standalone build installer-এ থাকবে। Installed PC-তে Docker/Node/npm install করতে হবে না। [PostgREST Windows binary ও PostgreSQL DLL](https://docs.postgrest.org/en/stable/tutorials/tut0.html) clean-PC spike-এ যাচাই করতে হবে।
- **Background service:** Windows service/supervisor PostgreSQL → PostgREST → Next.js start, health-check ও restart করবে। `pg_ctl` দিয়ে cluster init/start/stop করা যায়: [PostgreSQL pg_ctl](https://www.postgresql.org/docs/current/app-pg-ctl.html)। Service account, port conflict এবং power-loss recovery installer spike-এ পরীক্ষা করতে হবে।
- **Loopback:** PostgreSQL, PostgREST ও web server কেবল `127.0.0.1`-এ listen করবে। TV Player একই PC থেকে `http://127.0.0.1:3000/api/tv-display/snapshot?target=TV_NAME` পড়বে। Router, public IP, domain বা Windows firewall inbound rule লাগবে না।
- **Data folder:** install binaries থেকে আলাদা `%ProgramData%\KUET CSE\`-এ `postgres/`, `tv-media/`, `config/`, `backups/`, `logs/`। Reinstall/update-এ data folder অক্ষত থাকবে।

## ৪. Fresh install, account ও upgrade

1. Installer backend binaries, dashboard shell ও TV Player installer/launcher প্রস্তুত করবে। প্রথম launch-এ database cluster না থাকলে random DB/API secret তৈরি করবে; cluster থাকলে **কোনো reset করবে না**।
2. `deploy/sql/plain-postgres.sql` fresh `kuet_cse` database-এ একবার apply করে সব table/role/policy/index তৈরি করবে। `deploy/docker/02-api-user.sh`-এর Linux bootstrap-এর সমতুল্য Windows bootstrap করতে হবে। Schema fail হলে dashboard খোলার আগে clear repair error দেখাবে।
3. First-run wizard-এ owner/admin তৈরি হবে। Release installer-এ dummy admin password বা fixed credential থাকবে না। পরবর্তী launch-এ trusted Windows user-এর জন্য dashboard সরাসরি খোলা যাবে; Role Governance ও server-side API permission কার্যকর থাকবে।
4. Schema version সংরক্ষণ করতে হবে। Fresh install-এর canonical SQL একটিই থাকবে; ভবিষ্যৎ upgrade-এর ordered steps application code-এ রাখা হবে। Existing DB-তে fresh SQL আবার চালানো যাবে না। Upgrade-এর আগে automatic backup এবং failure recovery থাকবে।
5. Uninstall-এ data রাখা default। Data মুছতে আলাদা স্পষ্ট option থাকবে। Backup/restore ছাড়া নতুন PC-তে পুরোনো data আসবে না।

## ৫. Officer → routine → extended monitor flow

```text
Teacher Info + Course List + Room Info
                 ↓
          Teacher & Course
                 ↓
         Class Routine Add Slot
                 ↓
        Local routine_slots table
                 ↓
      TV snapshot v2 API + TV content
                 ↓
    Windows TV Player → extended monitor
```

Permanent teacher Teacher Info-তে থাকবেন; visiting teacher assignment/routine-এ নাম হিসেবে দেখা যাবে। TV Display control page-এ announcements, ticker, events/images, devices, breaking news, layout ও visibility settings edit হবে। Save হলে snapshot-এর revision বদলাবে। TV Player বর্তমান code অনুযায়ী প্রায় **৬০–৬৫ সেকেন্ড** অন্তর snapshot পড়ে; চাইলে control screen থেকে refresh করা যাবে।

**Display setup:** Windows Display Settings-এ **Extend these displays** নির্বাচন → TV Player Control Page-এ active TV target sync → target-কে physical TV monitor-এ map → fullscreen TV window open। বর্তমান `displayConfig.ts` assignment/fingerprint রাখে এবং `electron/main.ts` target-কে নির্বাচিত display-এর bounds-এ fullscreen খুলে। Monitor খুলে গেলে বা ID বদলালে mapping check/repair UI দিতে হবে; ভুল monitor-এ TV content দেখানো যাবে না। TV Player interactive Windows user session-এ চালু হবে; backend Windows service desktop window খুলবে না।

**Startup:** PC boot → backend service ready → Windows user login → dashboard shell ও TV Player optional auto-launch → TV Player mapped extended monitor-এ window খুলবে। PC sleep/shutdown হলে display-ও বন্ধ হবে; backend সাময়িক বন্ধ হলে player last valid snapshot/media cache ব্যবহার করবে। `Asia/Dhaka` সময় ও routine date দুটিতে এক রাখতে হবে।

## ৬. TV Player packaging ও configuration

- বিদ্যমান `tv-player-app/`-কে **Windows TV Player** হিসেবেই build/package করুন (`npm run package`)। Android code লিখতে হবে না।
- Player-এ hard-coded build-time URL-এর বদলে install/runtime-configurable local backend URL রাখতে হবে, default `http://127.0.0.1:3000`। বর্তমানে URL `tv-player-app/src/lib/supabase.ts`-এ `VITE_TV_APP_URL` থেকে আসে; packaged EXE-তে নতুন PC/port change হলে যাতে rebuild না লাগে, runtime config যুক্ত করুন।
- TV target/device list ও snapshot-এর source হবে local web API; database credential player-এ যাবে না। Shared `TvSnapshotV2` contract একই থাকবে। Content/media download fail হলে cache ও last-updated status দেখাবে; reconnect-এ fresh snapshot নেবে।
- Display mapping, fullscreen, launch-at-login ও prevent-display-sleep settings বর্তমান Control Page-এ আছে; packaged build-এ এগুলো end-to-end verify করুন।

## ৭. Security, backup ও diagnostics

- Service port loopback-only; PC-র অন্য user/process বা LAN থেকে database/admin API খোলা থাকবে না। বর্তমান local dummy-admin mode release app-এ fixed credential হিসেবে ship করা যাবে না। First-run owner ও local session design audit করতে হবে।
- `pg_dump` ও `tv-media/`-সহ versioned backup; restore আগে checksum/schema version যাচাই, service stop, restore, health check। Disk full, invalid backup ও interrupted restore test করতে হবে।
- Secrets installer source, logs, TV Player bundle বা GitHub-এ রাখা যাবে না। Crash log-এ token/password redact করতে হবে।
- App status screen-এ PostgreSQL, PostgREST, Next, snapshot API, disk space ও TV Player connection/monitor mapping দেখাতে হবে। Repair action data reset করতে পারবে না।

## ৮. Deliverable ও release gate

**Deliverable A:** Windows dashboard installer `.exe`—fresh PC-তে empty local DB, owner setup, বিদ্যমান dashboard, background backend, backup/restore।

**Deliverable B:** বর্তমান Windows TV Player-এর updated `.exe` installer—একই PC-তে install, extended monitor mapping, local snapshot/content, fullscreen ও cache। চাইলে দুই installer এক setup bundle-এ দেওয়া যাবে, তবে app দুটির process ও update আলাদা থাকবে।

**Release gate:** clean Windows PC-তে Docker/Node/npm ছাড়া install; নতুন DB/table; dashboard save → TV Player extended monitor-এ content; দুই TV target থাকলে সঠিক monitor/content; reboot ও Windows login-এর পর recovery; reinstall/update-এ data অক্ষত; backup/restore; unplug/replug monitor; backend failure/cache; uninstall-এ data-retention—সব artifact দিয়ে পরীক্ষা করতে হবে।

বাস্তবায়নের পর্যায়, নির্ভরতা ও acceptance checklist `task.md`-এ আছে।
