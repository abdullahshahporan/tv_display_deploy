# KUET CSE project: পূর্ণ file map, data flow ও কাজের নিয়ম

> Updated 15 December 2026 for the current local Interface and TV Player source. See `CURRENT_UI_FILE_MAP.md` for visible UI references and `AUDIT_AND_CLEANUP.md` for cleanup and verification.

## 1. এখন কী চালু আছে

একটি Windows PC-তে **KUET CSE Interface** installer চলে। একই PC-তে local PostgreSQL, PostgREST এবং Next.js web server শুরু হয়। Officer Electron window-তে dashboard খুলে teacher, course, assignment, room, routine ও TV content edit করেন। **TV Player** আলাদা Windows Electron app; Windows Display Settings-এ TV-কে extended monitor করে device → monitor mapping দিলে player ওই display-তে fullscreen content দেখায়। Installed PC-তে Docker বা Supabase account লাগে না। দুই installer-ই Windows 10/11 x64 check করে; Visual C++ x64 runtime অনুপস্থিত/পুরোনো হলে Microsoft থেকে signed runtime download ও install করে; কেবল সেই ক্ষেত্রে Internet ও administrator approval লাগে। `desktop-host/REQUIREMENTS.txt`-এ পুরো list আছে।

| এখন dashboard-এ visible | Menu ID | Entry file |
| --- | --- | --- |
| Teacher Info | `faculty-info` | `src/modules/FacultyInfo/FacultyInfoPage.tsx` |
| Course List | `course-info` | `src/modules/CourseInfo/CourseInfoPage.tsx` |
| Teacher & Course | `course-allocation` | `src/modules/CourseAllocation/CourseAllocationPage.tsx` |
| Room Info | `room-info` | `src/modules/RoomAllocation/RoomAllocationPage.tsx` |
| Class Routine | `class-routine` | `src/modules/ClassRoutine/ClassRoutinePage.tsx` |
| TV Display | `tv-display` | `src/modules/TVDisplay/TVDisplayPage.tsx` |

Role Governance, public website, student portal and Smart Generate source are outside this local deployment. Manual routine entry, CSV import and existing PDF/DOCX parsing are retained with their required API routes. Legacy SQL tables remain in the fresh-install baseline for compatibility; cleanup does not remove installed data.

### চলার পথ

```mermaid
flowchart LR
  Officer[Officer] --> Interface[Interface Electron window]
  Interface --> Next[Next.js dashboard<br/>127.0.0.1:3000]
  Next --> Routes[Next API routes]
  Routes --> Rest[PostgREST<br/>127.0.0.1:3001]
  Rest --> Pg[(PostgreSQL<br/>127.0.0.1:55432)]
  Routes --> Media[(Local TV images)]
  Next --> Snapshot[TV snapshot API]
  Snapshot --> Tv[TV Player Electron]
  Tv --> Monitor[Extended TV monitor]
```

`Supabase` নামের কিছু client/file পুরোনো naming থেকে এসেছে। Installed Windows build-এ এগুলো **local Next API → local PostgREST → local PostgreSQL** path ব্যবহার করে। `@supabase/supabase-js` এখানে PostgREST client library হিসেবে আছে; কোনো hosted Supabase project-এ এই release-এর data রাখা হয় না।

## 2. Repository, build output ও PC-র data আলাদা রাখার নিয়ম

| জায়গা | কী আছে | Git-এ যাবে? |
| --- | --- | --- |
| `src/`, `shared/`, `tv-player-app/src/`, `tv-player-app/electron/` | বর্তমান web/TV source | হ্যাঁ; কেবল বর্তমান local deployment source |
| `deploy/sql/plain-postgres.sql` | নতুন empty DB-র baseline SQL | হ্যাঁ |
| `desktop-host/main.cjs`, `engine.cjs`, `upgrades.cjs`, `build.ps1`, `package.json` | Windows host ও packaging | হ্যাঁ |
| `.next/`, `desktop-host/runtime-web/`, `desktop-host/vendor/`, `desktop-host/release/`, `tv-player-app/dist/`, `tv-player-app/release/`, `*.zip` | generated runtime/installer | না |
| `.env.local`, `.env.docker`, `data/`, `scratch/` | local config, secret বা temporary data | না |
| `%LOCALAPPDATA%\KUET CSE Interface\` | installed PC-র database, config, TV media, backup, log | Git project-এর বাইরে; backup প্রয়োজন |

`git ls-files` lists the published source. `.gitignore` excludes secrets, dependencies, generated output and local recovery copies, rather than hiding required source. `README.md` covers installation/build; the old plan/task notes have been retired.

### Root config

| File | কাজ |
| --- | --- |
| `package.json`, `package-lock.json` | Next/React dependencies ও `dev`, `build`, `lint`, `typecheck`, `test`, `verify` command |
| `next.config.ts` | standalone server output, redirects, headers, external packages ও tracing exclusions |
| `tsconfig.json` | TypeScript path alias `@/* → src/*`, compiler settings |
| `eslint.config.mjs` | source lint settings |
| `tailwind.config.ts`, `postcss.config.mjs` | web design tokens/Tailwind pipeline |
| `.nvmrc` | development Node version hint |
| `.gitignore` | local secret, binaries, caches ও recovery copy বাদ রাখে |
| `public/kuet-logo.png`, `public/grid.svg` | tracked static assets; dashboard/sign-in logo ব্যবহার করে |
| `src/app/fonts/inter-*.woff2`, `src/app/fonts/LICENSE` | locally packaged Inter font ও license |

## 3. Web page, navigation ও login শুরু হয় কোথা থেকে

1. `src/app/page.tsx` এবং `next.config.ts` `/` থেকে `/dashboard`-এ পাঠায়। `src/app/dashboard/page.tsx` `src/Home/dashboard.tsx` render করে।
2. `src/app/layout.tsx` global CSS, local font, `ThemeProvider` ও `AuthProvider` লাগায়; `src/app/globals.css` সাধারণ web style।
3. `src/contexts/AuthContext.tsx` প্রথমে `POST /api/auth/session` চালিয়ে account/session নেয়। Installed host `LOCAL_DASHBOARD_AUTO_LOGIN=true` ও local admin email সেট করে; loopback host হলে `src/app/api/auth/session/route.ts` active admin যাচাই করে signed cookie দেয়। `src/lib/serverAuth.ts` cookie token sign/verify করে।
4. Session না মিললে `src/app/auth/signin/page.tsx` ও `SignInForm.tsx` fallback login page। `src/app/api/auth/login/route.ts` credential check করে। Installed local mode-এ valid admin থাকলে signin page dashboard-এ redirect করে।
5. `src/components/Sidebar.tsx` visible menu, icon, order ও logout control। `src/Home/dashboard.tsx`-এর `PAGE_REGISTRY` menu ID → component mapping, default `faculty-info`, previous selection-এর `localStorage`, teacher viewer fallback এবং restricted page handling করে। `src/components/AccessRestricted.tsx` denied UI।

**শুধু sidebar থেকে entry সরালে যথেষ্ট নয়:** কোনো page সাময়িক hide করতে `Sidebar.tsx` ও `dashboard.tsx` দুই জায়গা দেখুন; stale `dashboard_activeMenu` থাকলে registry validation fallback করে। Permission-এর client rule `src/lib/adminPermissions.ts`; API-এর rule `src/lib/serverAdminPermissions.ts` ও `src/lib/serverAuth.ts`। Hidden UI security boundary নয়—server authorization আলাদা থাকে।

### Design system (KUET green, light/dark)

- **Token:** সব রং `src/app/globals.css`-এর `:root` (light) ও `.dark` block-এ RGB channel হিসেবে (`--c-brand`, `--c-ink`, `--c-line` …), `tailwind.config.ts` এগুলোকে `bg-brand`, `text-ink`, `border-line`, `bg-surface`, `bg-danger-soft` ইত্যাদি নামে দেয়। পেজে hex রং লিখবেন না। Brand green `#0B7A43` (crest-এর `#00A651` থেকে গাঢ়, যাতে সাদা লেখা 4.5:1 contrast পায়)।
- **Theme:** `src/contexts/ThemeContext.tsx`; `layout.tsx`-এর inline `THEME_INIT_SCRIPT` প্রথম paint-এর আগেই dark class বসায় (সাদা flash নেই)। Topbar-এ light/dark বোতাম।
- **Component:** `src/components/ui/Button.tsx` (Button, IconButton), `Form.tsx` (Field, Input, Select, Textarea, SearchInput, Switch), `Modal.tsx` (role=dialog, Esc, focus trap), `Feedback.tsx` (`FeedbackProvider`, `useToast`, `useConfirm`, Alert, EmptyState, Spinner, Skeleton), `Display.tsx` (Card, PageHeader, StatCard, Badge, Avatar, Tabs, TableCard, TableSkeletonRows)। `src/lib/cn.ts` ছোট class-join helper (নতুন dependency নেই)। Native `confirm()` আর ব্যবহার হয় না।
- **Shell:** `src/components/navigation.ts` (menu label/icon/group, একটাই source), `Sidebar.tsx` (crest, group, collapse মনে রাখে `dashboard_sidebarCollapsed`), `Topbar.tsx` (breadcrumb, Asia/Dhaka তারিখ, theme)।
- **Motion:** একটাই "corporate" ধরন (150–250 ms, `cubic-bezier(0.2,0,0,1)`); `prefers-reduced-motion`-এ নড়াচড়া বন্ধ, কিন্তু TV-র scrolling headline চলতে থাকে।

### Common UI pieces

| File/group | কী বদলাবেন |
| --- | --- |
| `src/components/ui/SpotlightCard.tsx`, `FormPicker.tsx` | একাধিক dashboard page-এর card ও select |
| `src/components/ui/LightRays.tsx`, `PillButton.tsx` | sign-in visual controls |
| `src/components/ui/AnimatedCounter.tsx`, `AnimatedList.tsx`, `MagicBento.tsx`, `MatrixGrid.tsx`, `Reveal.tsx`, `SectionHeading.tsx`, `iconMap.ts` | shared UI primitives; বর্তমান visible module-এ ব্যবহার না থাকলে feature আনতে আগে import trace করুন |
| `src/components/ThemeToggle.tsx`, `src/contexts/ThemeContext.tsx`, `src/styles/colors.ts` | theme/style state ও palette |
| `src/components/RateLimitQueue.tsx`, `src/hooks/useRateLimit.ts` | API 429 queue feedback UI |
| `src/components/AuthHomeRedirect.tsx` | পুরোনো auth/home redirect helper; বর্তমান `/` route আলাদা |

## 4. Officer-এর actual কাজের sequence

```text
Teacher Info + Course List + Room Info
               ↓
        Teacher & Course
               ↓
      Class Routine → Add Slot
               ↓
        routine_slots table
               ↓
     TV snapshot + TV content
               ↓
   TV Player → mapped monitor
```

### 4.1 Teacher Info

- UI: `src/modules/FacultyInfo/FacultyInfoPage.tsx`, card `FacultyCard.tsx`, barrel `index.ts`। Add/edit, leave, head, deactivate, reset password ও CSV import UI এখানে।
- Call path: page → `src/services/teacherService.ts` → `src/lib/httpClient.ts` (`/api` base) → `src/app/api/teachers/route.ts`। GET list; POST creates `profiles` + `teachers`; PATCH profile/leave/head/password action; DELETE deactivates profile। Bulk POST: `src/app/api/teachers/bulk/route.ts`। Form validation server-এও আছে।
- DB: `profiles.user_id/email/password_hash/role/is_active`, `teachers.user_id/full_name/phone/designation/department/is_on_leave/is_head`। Browser list `department !== 'External'` দিয়ে visiting teacher বাদ দেয়।

### 4.2 Course List

- UI: `src/modules/CourseInfo/CourseInfoPage.tsx`। Course code/title/credit/type, create/edit/delete ও CSV import।
- Call path: page-এর direct `fetch('/api/courses')` → `src/app/api/courses/route.ts`। GET, POST, PATCH, DELETE; `src/app/api/courses/bulk/route.ts` CSV import।
- DB: `courses` (`code` uppercase + unique, `title`, `credit > 0`, `course_type`); assignment থাকলে delete guard API-তে।

### 4.3 Teacher & Course

- UI: `src/modules/CourseAllocation/CourseAllocationPage.tsx`। Course, teacher, term, session, section নিয়ে assignment। List load-এ `/api/courses`, `/api/teachers`, `/api/course-offerings`। Save/update/delete `/api/course-offerings`; bulk import `/api/course-offerings/bulk`।
- DB: `course_offerings.course_id`, `teacher_user_id` অথবা `external_teacher_name`, `term`, `session`, `section`, `is_active`। Visiting teacher-এর নাম assignment-এ রাখার path `src/app/api/course-offerings/route.ts`-এর external teacher logic। UI-তে permanent departmental teacher-ই Teacher Info list-এ থাকে।
- পরিবর্তন করার সময় `CourseAllocationPage.tsx`, offering route, `src/types/database.ts` এবং SQL constraint একসঙ্গে দেখুন।

### 4.4 Room Info

- UI: `src/modules/RoomAllocation/RoomAllocationPage.tsx`। Room number/building/type/capacity/facilities/floor/location, active state, CRUD ও CSV import।
- Call path: `src/services/roomService.ts` → `/api/rooms` → `src/app/api/rooms/route.ts`; bulk `src/app/api/rooms/bulk/route.ts`। `src/lib/plusCode.ts` location decoding।
- DB: `rooms.room_number` primary key, `capacity`, `room_type`, `is_active`, `plus_code`, `latitude/longitude`। Routine form active room নেয়।

### 4.5 Class Routine

- UI entry `src/modules/ClassRoutine/ClassRoutinePage.tsx`; term/session/section selection `RoutineFilters.tsx`, grid `RoutineGrid.tsx`, period summary `RoutineStats.tsx`, print `ClassRoutinePrintView.tsx`, slot form `AddRoutineSlot.tsx`, time grid `constants.ts`, grouping/format `helpers.ts`, types `types.ts`। `index.ts` visible page export করে।
- `AddRoutineSlot.tsx` open হলে `/api/course-offerings` ও `/api/rooms` fetch করে; selected term/session ও active room filter করে। `ClassRoutinePage.tsx` save-এ `src/services/routineService.ts` দিয়ে `/api/routine-slots` POST করে; load GET, edit PATCH, delete DELETE।
- `src/app/api/routine-slots/route.ts` conflict/date validation ও DB write/read। `routine_slots`-এ `offering_id`, `room_number`, `day_of_week` (`0=Sunday`), `start_time`, `end_time`, `section`, optional validity dates থাকে। GET routine reading path; write path-এ admin/head session লাগে।
- Routine CSV uses `src/components/upload/csvParser.ts` and `configs.ts`. PDF/DOCX parsing uses `src/lib/masterRoutineParser.ts`, `docxParser.ts`, `src/app/api/routine-slots/parse/route.ts` and `src/app/api/upload/parse/route.ts`. All required routes are published.

### 4.6 TV Display management

- UI: `src/modules/TVDisplay/TVDisplayPage.tsx`। পাঁচ tab: announcements, ticker, events, devices, settings। Form state, search/filter, activation, target, priority, event media, breaking/layout/visibility settings—একই page-এ। `src/modules/TVDisplay/TVViewerPage.tsx` dashboard preview; full browser screen `src/app/tv-display/page.tsx`।
- Data methods: `src/services/tvDisplayService.ts`। CMS/PostgREST client adapter: `src/services/cmsService.ts`; browser dashboard write/read `src/app/api/cms-data/[table]/route.ts` দিয়ে যায়। TV tables `cms_tv_announcements`, `cms_tv_ticker`, `cms_tv_events`, `cms_tv_devices`, `cms_tv_settings`। `target='all'` অথবা নির্দিষ্ট device name।
- Image upload: `POST /api/tv-display/upload` (`src/app/api/tv-display/upload/route.ts`), allowed JPG/PNG/WebP/GIF, সর্বোচ্চ 5 MB। File `%LOCALAPPDATA%\KUET CSE Interface\tv-media\tv-events\`-এ যায়; public image route `src/app/storage/v1/object/public/cms-images/[...path]/route.ts`। DB event row-তে URL থাকে, binary থাকে local media folder-এ।
- TV device list: public read-only `src/app/api/tv-display/devices/route.ts`; active device filter। Web snapshot: `src/app/api/tv-display/snapshot/route.ts`।

### Shared CSV upload

`src/components/upload/FileUploadModal.tsx` drag/drop, preview, validation ও result UI। `configs.ts` teacher/course/room/offering/routine field mapping ও bulk endpoint; `csvParser.ts` CSV parser; `types.ts` upload contract; `index.ts` barrel। Teacher/Course/Teacher & Course/Room/Class Routine page এগুলো ব্যবহার করে। Bulk route-গুলো `src/app/api/{teachers,courses,course-offerings,rooms,routine-slots}/bulk/route.ts`; সাধারণত admin/head session লাগে। Routine CSV-তে একই সময়ের আলাদা class আলাদা row, `Class Label`-এ group, `Slot Type=Supervisor`-এ teacher/room ফাঁকা থাকে। উদাহরণ `sample-csv/04-class-routine.csv`। বিদ্যমান database-এর নতুন `routine_slots.class_label` ও `slot_kind` যোগ করে `desktop-host/upgrades.cjs`।

## 5. API call এবং authorization map

`src/lib/httpClient.ts`-এর `apiClient` base `/api`; `getList/get/post/patch/delete` সাধারণ JSON response normalize করে। কিছু page সরাসরি `fetch('/api/...')` করে। Route file হলো Next App Router-এর `src/app/api/**/route.ts`। Server-side database client `src/lib/supabaseAdmin.ts` (service role), lazy proxy `src/lib/supabaseServer.ts`; typed shapes `src/types/database.ts`, `src/types/cms.ts`, `src/types/index.ts`।

| HTTP path | Methods | কে ব্যবহার করে / guard | Main table বা কাজ | Route file |
| --- | --- | --- | --- | --- |
| `/api/auth/session` | POST | local loopback auto-login; signed existing session | `profiles`, `admins` | `src/app/api/auth/session/route.ts` |
| `/api/auth/login` | POST | credential login fallback | `profiles` এবং role row | `src/app/api/auth/login/route.ts` |
| `/api/auth/logout` | POST | signed user | cookie/session invalidation | `src/app/api/auth/logout/route.ts` |
| `/api/auth/password` | POST | signed user | password hash/version | `src/app/api/auth/password/route.ts` |
| `/api/auth/recovery` | PUT, POST | recovery workflow; PUT admin-like | recovery token/profile | `src/app/api/auth/recovery/route.ts` |
| `/api/teachers` | GET, POST, PATCH, DELETE | read signed; write admin/head | `profiles`, `teachers` | `src/app/api/teachers/route.ts` |
| `/api/teachers/bulk` | POST | admin/head | teacher CSV | `src/app/api/teachers/bulk/route.ts` |
| `/api/courses` | GET, POST, PATCH, DELETE | read signed; write admin/head | `courses` | `src/app/api/courses/route.ts` |
| `/api/courses/bulk` | POST | admin/head | course CSV | `src/app/api/courses/bulk/route.ts` |
| `/api/course-offerings` | GET, POST, PATCH, DELETE | read signed; write admin/head | `course_offerings`, visiting teacher | `src/app/api/course-offerings/route.ts` |
| `/api/course-offerings/bulk` | POST | admin/head | assignment CSV | `src/app/api/course-offerings/bulk/route.ts` |
| `/api/rooms` | GET, POST, PATCH, DELETE | read signed; write admin/head | `rooms` | `src/app/api/rooms/route.ts` |
| `/api/rooms/bulk` | POST | admin/head | room CSV | `src/app/api/rooms/bulk/route.ts` |
| `/api/routine-slots` | GET, POST, PATCH, DELETE | GET routine read; write admin/head | `routine_slots`, conflict/booking merge | `src/app/api/routine-slots/route.ts` |
| `/api/cms-data/[table]` | GET, HEAD, POST, PATCH, DELETE | signed admin/head + module permission | allowlisted CMS/TV tables | `src/app/api/cms-data/[table]/route.ts` |
| `/api/data/[table]` | GET, HEAD, POST, PATCH, DELETE | signed user; short server JWT + DB RLS | allowlisted academic table | `src/app/api/data/[table]/route.ts` |
| `/api/tv-display/devices` | GET | public read | active `cms_tv_devices` | `src/app/api/tv-display/devices/route.ts` |
| `/api/tv-display/snapshot` | GET, OPTIONS | public read, target validated | TV content + device + 14-day schedule | `src/app/api/tv-display/snapshot/route.ts` |
| `/api/tv-display/upload` | POST | signed admin/head | local image upload | `src/app/api/tv-display/upload/route.ts` |
| `/rest/v1/[...path]` | GET/HEAD/POST/PATCH/PUT/DELETE/OPTIONS | PostgREST proxy; JWT/RLS | local `127.0.0.1:3001` | `src/app/rest/v1/[...path]/route.ts` |
| `/storage/v1/object/public/cms-images/[...path]` | GET | public image read; constrained path | local TV media | `src/app/storage/v1/object/public/cms-images/[...path]/route.ts` |

**Permission chain:** `src/lib/serverAuth.ts` HMAC session cookie (`kuet_session`, 10-hour TTL) verify করে; protected request-এ `profiles.is_active`, role এবং `session_version` আবার DB-তে দেখে। Admin permission `admins.permissions` থেকে load; URL/method→module map `src/lib/serverAdminPermissions.ts`। `src/lib/adminPermissions.ts` শুধু sidebar selection। `src/lib/rateLimiter.ts`, `withRateLimit.ts` admin endpoint concurrency/429 handling; `src/lib/validators.ts`, `apiResponse.ts`, `passwordUtils.ts`, `authThrottle.ts` validation/response/password/rate guard। `src/app/api/data/[table]/route.ts` signed user-এর জন্য 30-second authenticated DB JWT তৈরি করে; SQL RLS শেষ boundary।

`/api/tv-display/snapshot` public TV read endpoint; এখানে admin credential পাঠানো হয় না। `/rest/v1` browser-এর build-time `desktop-public-anon` marker সরিয়ে PostgREST-এ anon role ব্যবহার করে; actual `LOCAL_PUBLIC_ANON_KEY` ও service key installed PC-তে runtime-এ তৈরি হয়। `src/lib/supabase.ts`, `supabaseUser.ts`, `cmsAdmin.ts`, `cmsService.ts`-এ পুরোনো নাম আছে—local deployment-এর env/config দেখে edit করতে হবে।

## 6. SQL schema ও data ownership

**Canonical fresh SQL:** `deploy/sql/plain-postgres.sql`। Empty database-এ একবার চালানোর জন্য। SQL শুরুতে `anon`, `authenticated`, `service_role`, `authenticator` role, `auth.uid()` helper, grants তৈরি করে। পরে table, FK, index, trigger, function, RLS/policy/grant আছে। `scripts/verify-final-sql.mjs` এবং `tests/database.test.cjs` SQL gate। SQL-এ পুরোনো migration path-সংক্রান্ত comment আছে, কিন্তু এই repo-তে ঐ migration files নেই।

| বর্তমান flow | Table | প্রধান data |
| --- | --- | --- |
| Login/admin | `profiles`, `admins`, `staffs` | identity, bcrypt hash, role/permission, local generated admin |
| Permanent teacher | `teachers` | teacher profile ও department/leave/head |
| Course | `courses` | code/title/credit/type |
| Assignment | `course_offerings` | course, permanent `teacher_user_id` বা visiting `external_teacher_name`, term/session/section |
| Room | `rooms` | room number/type/capacity/facilities/location/active |
| Routine | `routine_slots` | offering, room, weekday/time/section, optional date scope |
| TV control | `cms_tv_announcements`, `cms_tv_ticker`, `cms_tv_events`, `cms_tv_devices`, `cms_tv_settings` | target-specific content, activation, event metadata, display configuration |
| DB upgrade marker | `kuet_schema_version` | installed schema version; `desktop-host/engine.cjs` baseline-এর সঙ্গে তৈরি করে |

Baseline-এ future/legacy tables-ও আছে: `students`, `curriculum`, `enrollments`, `class_sessions`, `attendance_records`, `attendance`, `exams`, `exam_scores`, `notices`, `term_upgrade_requests`, `room_booking_requests`, `cr_room_requests`, `optional_course_assignments`, `notifications`, `notification_reads`, `device_push_tokens`, `notification_push_outbox`, `geo_attendance_rooms`, `geo_attendance_logs`, `geo_attendance_codes`, `admin_direct_bookings`, `time_periods`, `routine_generation_jobs`, `routine_drafts`, `routine_draft_slots`, `teacher_availability`, `course_schedule_requirements`, `routine_constraints`, `routine_versions`। TV schedule resolver approved room bookings merge করতে পারে, যদিও তাদের editor এখন visible নয়। SQL-এ extra later-added table/columns/function থাকলে exact definition-এর জন্য file-এ search করুন।

### Fresh install বনাম later update

1. `desktop-host/engine.cjs` `%LOCALAPPDATA%\KUET CSE Interface\`-এ `postgres/`, `tv-media/`, `backups/`, `logs/`, `config.json` path তৈরি করে। `config.json`-এ per-PC random database/API/JWT/session secret ও generated admin credential। এটি Git-এ যায় না।
2. `initdb` fresh cluster-এ SCRAM password দেয়; DB `kuet_cse`। `plain-postgres.sql` + `kuet_schema_version=1` একই `psql -1` transaction-এ apply হয়। `authenticator` login password set হয়। Existing `profiles` table থাকলেও version marker না থাকলে baseline আবার চালানো **refuse** করে।
3. `ensureAdmin()` generated random password hash করে `profiles`, `admins`, `staffs` row রাখে। Existing email পেলে duplicate তৈরি করে না।
4. নতুন schema change হলে **আগের baseline edit করে installed DB-তে চালাবেন না**। `desktop-host/upgrades.cjs`-এ পরের `version` ও SQL step যোগ করুন; `engine.cjs` ordered version দেখে missing step reject করে, step-এর আগে `pg_dump -Fc` রাখে, transaction-এ SQL + marker insert করে। এখন `upgrades.cjs` empty—version 2 নেই।
5. Interface installer update-এর পরে `desktop-host/DATABASE_COMMANDS.txt`-এর PowerShell `--database-update` command চালান। Same version হলে data untouched। Backup dump **database-এর**; uploaded TV image ও `config.json` আলাদা করে data folder-সহ backup করতে হবে। Full restore UI এখনো implement হয়নি।

### Local network/process map

| Process | Address | Source |
| --- | --- | --- |
| Next standalone web/API | `127.0.0.1:3000` | `desktop-host/engine.cjs` starts packaged `web/server.js` |
| PostgREST | `127.0.0.1:3001` | `desktop-host/engine.cjs` starts bundled `postgrest.exe` |
| PostgreSQL | `127.0.0.1:55432` | bundled PostgreSQL 17, DB `kuet_cse` |

No LAN/public binding in current host. Port conflict হলে `engine.cjs` startup error দেয়; logs data folder-এর `logs/postgres.log`, `postgrest.log`, `web.log`। `desktop-host/main.cjs` Electron window, single instance, tray, Windows login startup ও Quit lifecycle। Window close করলে tray-তে থাকে; tray থেকে Quit করলে web/API থামে। এটি Windows service নয়।

## 7. Routine → TV snapshot-এর exact path

`src/services/tvScheduleResolver.ts` PostgREST service client দিয়ে routine slot query করে, `course_offerings → courses/teachers` join থেকে label নেয়, visiting name-এ `external_teacher_name` fallback। Approved CR booking, teacher booking ও direct booking date range-এ থাকলে merge করে। একই date/room/time key duplicate হলে একবার দেখায়; day/time অনুযায়ী sort করে। `shared/tv-display/domain.ts` `Asia/Dhaka`, date-key helpers, target validation, snapshot type ও patch merge rule।

`GET /api/tv-display/snapshot?target=DEVICE_NAME` (`src/app/api/tv-display/snapshot/route.ts`) default-এ sections নেয়: `announcements`, `ticker`, `events`, `settings`, `device`, `schedule`। `?include=...` দিয়ে subset; target `all` বা safe device name। Active content `target=DEVICE_NAME` অথবা `target=all` filter করে। 14 দিনের schedule, per-section revision, ETag, `generatedAt`, optional section error সহ **schemaVersion 2** payload দেয়। ETag match হলে `304`। Content edit হলে পরের fetch-এ নতুন revision আসে।

Browser `/tv-display?target=...` UI `src/app/tv-display/page.tsx`; dashboard preview `src/modules/TVDisplay/TVViewerPage.tsx`। Web offline cache `src/lib/tvSnapshotCache.ts`, TV layout adaptation `src/lib/tvRoutineAdapter.ts`, `src/lib/tvDisplayCache.ts`। Layout default/clamping ও per-target setting key `src/services/tvDisplayService.ts`; TV settings DB `cms_tv_settings`। Snapshot contract বদলালে **server route, shared type, browser display, TV Player renderer ও cache** একসঙ্গে update করুন।

## 8. Windows TV Player: target থেকে physical display

| File | কাজ |
| --- | --- |
| `tv-player-app/src/main.tsx`, `App.tsx` | Vite/React entry ও control/player route |
| `tv-player-app/src/pages/ControlPage.tsx` | active TV device fetch, physical display list, mapping, launch, sleep/startup/cache status UI |
| `tv-player-app/src/pages/PlayerPage.tsx` | fullscreen TV layout, announcements/ticker/events/room schedule, date/time, polling ও offline banner |
| `tv-player-app/src/lib/supabase.ts` | `VITE_TV_APP_URL` থেকে local snapshot/device fetch; legacy DB fallback type/client naming |
| `tv-player-app/src/lib/tvDisplayCache.ts` | renderer-side last content fallback |
| `tv-player-app/src/components/TvStartupCurtain.tsx` + CSS | loading/offline transition visual |
| `tv-player-app/electron/main.ts` | control window, TV window, tray, IPC, display change listener, power-save handling |
| `tv-player-app/electron/displayConfig.ts`, `displayConfigCore.ts` | target → display ID/fingerprint persist/validation |
| `tv-player-app/electron/preload.ts` | sandboxed renderer ↔ Electron main IPC bridge |
| `tv-player-app/electron/snapshotStore.ts`, `mediaCache.ts` | disk snapshot ও downloaded event-media cache |
| `tv-player-app/src/index.css`, `tailwind.config.js`, `postcss.config.mjs` | TV styling |
| `tv-player-app/vite.config.ts`, `tsconfig*.json`, `package.json` | bundling/types/installer settings |

TV Player control screen `GET /api/tv-display/devices` দিয়ে active target নেয়। Windows **Extend these displays** mode-এ control page target-কে monitor ID-তে map করে; `electron/main.ts` fingerprint/bounds দেখে window reconcile করে, primary monitor-এ ভুল auto placement এড়ানোর চেষ্টা করে, physical display-তে fullscreen window খোলে। Display disconnect/reconnect হলে mapping পুনরায় যাচাই করে। `PlayerPage.tsx` লোকাল ticker/event/announcement/settings/device প্রতি **4 সেকেন্ডে**, routine schedule প্রতি **60 সেকেন্ডে** poll করে; fetch fail হলে `snapshotStore`/renderer cache ব্যবহার ও offline state দেখায়। Video event শেষ না হওয়া পর্যন্ত carousel এগোয় না। `VITE_TV_APP_URL` build-time URL; shipped Windows build-এ `http://127.0.0.1:3000`। URL বদলালে বর্তমান code-এ **rebuild** প্রয়োজন—runtime URL editor এখন নেই।

## 9. Source edit করার নিয়ম

| Change | প্রথমে যেখানে যাবেন | সঙ্গে যা মিলাবেন |
| --- | --- | --- |
| Menu নাম/ক্রম/আইকন | `src/components/Sidebar.tsx` | `src/Home/dashboard.tsx` registry, permission IDs |
| Page layout/color | সংশ্লিষ্ট `src/modules/*/*Page.tsx`, `src/app/globals.css` | shared UI primitive, TV আলাদা CSS হলে TV app |
| Form field/validation | সংশ্লিষ্ট page | service, API route, `src/types/*`, SQL constraint |
| Teacher/visiting rule | `FacultyInfoPage.tsx`, `CourseAllocationPage.tsx` | `/api/teachers`, `/api/course-offerings`, `course_offerings` SQL |
| Class period/grid/print | `ClassRoutine/constants.ts`, `RoutineGrid.tsx`, `ClassRoutinePrintView.tsx` | slot form, API time/conflict validation |
| TV content controls | `TVDisplayPage.tsx`, `tvDisplayService.ts` | CMS proxy, TV tables, snapshot |
| TV screen look | `src/app/tv-display/page.tsx` ও `tv-player-app/src/pages/PlayerPage.tsx` | shared snapshot contract/settings |
| DB schema | `deploy/sql/plain-postgres.sql` **fresh installs only**; later `desktop-host/upgrades.cjs` | `src/types/database.ts`, API query, tests, backup |
| Auth/module access | `Sidebar.tsx`, `adminPermissions.ts` | `serverAuth.ts`, `serverAdminPermissions.ts`, SQL RLS |
| Build/installer | `desktop-host/build.ps1`, `desktop-host/package.json`, `tv-player-app/package.json` | ZIP command text, version |

একটি function edit-এর practical sequence: **UI state → service/fetch → API input/response → DB columns/policy → snapshot/TV impact → tests → installer build**। Existing data migration হলে `upgrades.cjs` version increment ও test DB copy-তে rehearsal ছাড়া publish করবেন না।

## 10. Development, release ও Git procedure

### Local source check

```powershell
npm ci
npm run lint
npm run typecheck
npm test
npm run build

cd tv-player-app
npm ci
npm run typecheck
npm test
npm run build
```

Root `tests/auth.test.cjs` current API/session guard, `tests/local-dashboard.test.cjs` loopback auto-login, `tests/database.test.cjs` SQL/RLS test, `tests/csv-import-templates.test.cjs` CSV mapping এবং `tests/tv-media-range.test.cjs` video byte-range test; `tests/register.cjs` TS test loader। `tests/fixtures/` sample PDF/DOCX আছে; Class Routine CSV upload এখন visible। TV tests `tv-player-app/electron/displayConfig.test.ts`, `src/lib/domain.test.ts`, `src/components/TvStartupCurtain.test.tsx`। `npm run verify` root lint + typecheck + tests + build চালায়।

### Windows release build

1. `desktop-host/package.json` version বাড়ান; TV app বদলালে `tv-player-app/package.json` version বাড়ান। `DATABASE_COMMANDS.txt`-এ installer name মিলিয়ে নিন।
2. Windows x64 build PC-তে Node 22–24, PostgreSQL 17 ও root/TV `npm ci` থাকতে হবে। `desktop-host/build.ps1` local PG `bin/lib/share` ও `node.exe` vendor-এ নেয়; PostgREST 16.4 Windows ZIP download করে SHA-256 যাচাই করে। Installed PC-তে এগুলো আলাদা install করতে হয় না।
3. Root থেকে `powershell -ExecutionPolicy Bypass -File desktop-host/build.ps1`। Script safe local build env দিয়ে Next standalone করে, `desktop-host/runtime-web/` সাজায়, Interface/TV Electron installer বানায়, শেষে `KUET-CSE-Windows-updated.zip`-এ **Interface EXE + TV EXE + REQUIREMENTS.txt + DATABASE_COMMANDS.txt** রাখে। Icon বদলালে আগে `npm run brand:assets` চালিয়ে output commit করুন। Interface চালু হওয়ার সময় `desktop-host/splash/` window ধাপগুলো দেখায়, dashboard তৈরি হলে বন্ধ হয়। TV source অপরিবর্তিত থাকলে `-SkipTvPackage` existing TV installer ব্যবহার করে।
4. ZIP-এর চারটি entry, file hash, installed PC-তে fresh DB, update-এর পর prior record, dashboard save → TV target snapshot → extended monitor, restart/reconnect test করুন। Existing PC data folder কখনো build directory/ZIP-এ রাখবেন না।

### Git/GitHub

Source cleanup removes unused modules from the active tree. `.gitignore` excludes local secrets, dependencies, vendor binaries, releases, ZIPs and `.cleanup-backup/`. Include every required API and asset, inspect `git diff --cached`, verify the project, then push to `https://github.com/abdullahshahporan/tv_display_deploy.git`.

## 10b. এই release-এ ঠিক করা আচরণ (জানা দরকার)

- Teacher email lowercase-এ save হয় (আগে বড় হাতের অক্ষরের email-এ login হতো না)। Manual Add teacher-এর পুরোনো account flow আলাদা; CSV import চারটি বাধ্যতামূলক teacher field নেয়, short code সংরক্ষণ করে এবং sign-in credential প্রকাশ করে না।
- Routine conflict: মেয়াদ শেষ হওয়া এক দিনের booking আর weekly slot আটকায় না; একই course **ও একই section** হলেই room ভাগ করা যায় (combined); একই teacher একই সময়ে দুই room-এ থাকতে পারে না। PATCH শুধু schedule field বদলায়। `GET /api/routine-slots` এখন signed session চায় (TV snapshot API আলাদা, public)।
- Routine grid ও print view: multi-period lab-এর পরের class আর লুকায় না (`isPeriodCovered`, test `tests/routine-grid.test.cjs`)।
- Room: ব্যবহৃত room delete করলে 409 বার্তা; edit-এ ঘর খালি করলে মান মুছে যায়; ভুল plus code 400। Plus code decoder spec অনুযায়ী (5ম pair) ঠিক করা, `tests/plus-code.test.cjs`।
- CSV parser খালি ঘর রাখে (column সরে যায় না), `tests/csv-parser.test.cjs`। Teacher & Course CSV import active teacher খোঁজে `profiles.is_active` দিয়ে, term `CSE 3201 → 3-2`।
- TV: announcement priority high → medium → low (`sortByPriority`, `shared/tv-display/domain.ts`); combined class-এ দুই teacher-এর নাম; "Now"-এ এই মুহূর্তে চলা সব class; লেখা ছাড়া breaking news দেখায় না; TV device-এর নাম তৈরি হওয়ার পর বদলানো যায় না। TV Player display layout sizing keys-ও পড়ে (`events_flex_*`, `schedule_flex_*`, `current_flex_*`, `upcoming_flex_*`, `ticker_height_*`, `headlines_height_*`, `breaking_height_*`)। Local mode-এ sizing settings প্রতি 10 সেকেন্ডে refresh হয়; Ctrl+K TV Player focused থাকলে fullscreen display বন্ধ করে।
- Session: dashboard খোলা থাকলে প্রতি 30 মিনিটে `/api/auth/session` cookie নবায়ন করে, তাই 10 ঘণ্টা পর হঠাৎ কাজ বন্ধ হয় না।
- `deploy/sql/plain-postgres.sql`-এর ভেতরের `begin;/commit;` সরানো হয়েছে, যাতে installer-এর `psql -1` পুরো baseline এক transaction-এ চালায় (fresh install-এ আধা-তৈরি database হয় না)। পুরোনো installed DB-তে কিছু চালাতে হবে না।

## 11. Troubleshooting এবং বাস্তব সীমা

- Dashboard খুলছে না: Interface tray-তে চলছে কি না, ports `3000/3001/55432` free কি না, `%LOCALAPPDATA%\KUET CSE Interface\logs\` দেখুন। `desktop-host/engine.cjs` health wait ও conflict error তৈরি করে।
- TV-তে update নেই: `/api/tv-display/devices`-এ active target, `/api/tv-display/snapshot?target=NAME` response, TV Player Control Page mapping, Windows Extend mode, Player offline/cache status দেখুন। Layout values-এর জন্য target-specific key global default-কে override করে; TV1-এ custom value থাকলে Global Defaults বদলালেও TV1 একই থাকে। Layout settings refresh হতে সর্বোচ্চ প্রায় 10 সেকেন্ড লাগতে পারে; ticker/headline content খালি হলে তাদের bar height দৃশ্যমান হয় না।
- Image দেখা যায় না: `TV_MEDIA_ROOT`, uploaded file path, public storage route, DB event image URL ও TV media cache মিলান। Database dump-এ image binary থাকে না।
- Existing DB-তে SQL সমস্যা: `kuet_schema_version`, `desktop-host/upgrades.cjs`, `backups/` dump, `postgres.log` দেখুন। Baseline SQL আবার চালিয়ে data reset করবেন না।
- Future features need their own implementation and validation. Old local source was archived under the ignored `.cleanup-backup/`; a fresh clone does not depend on it.
- এই release-এ true Windows background service, full restore UI ও physical extended-monitor acceptance test সম্পূর্ণ নয়। Interface tray app চললে backend চলে; Quit করলে নতুন TV snapshot আর আসবে না।
