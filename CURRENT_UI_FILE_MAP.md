# বর্তমান UI ও ফাইল ম্যাপ

এই নথি **এখন দেখা যায় এমন** web dashboard ও TV display/player-এর জন্য। নতুন কেউ UI বদলাতে বা কাজের নিয়ম বদলাতে চাইলে নিচের পথ ধরে সংশ্লিষ্ট ফাইল খুঁজতে পারবেন। ফাইলের নামের মধ্যে `Supabase` থাকলেও বর্তমান Windows Interface-এর data লোকাল PostgreSQL ও PostgREST-এ থাকে। পূর্ণ architecture ও workflow `PROJECT_ARCHITECTURE_AND_WORKFLOW.md`-এ।

## কোথা থেকে UI শুরু হয়

| দেখা যায় | UI / route বদলানোর ফাইল | কাজ |
| --- | --- | --- |
| `http://localhost:3000` → dashboard | `src/app/page.tsx`, `next.config.ts`, `src/app/dashboard/page.tsx` | প্রথম পেজ ও redirect |
| Dashboard-এর বাম মেনু, নাম, আইকন, ক্রম | `src/components/navigation.ts` (label/icon/group), `src/components/Sidebar.tsx` (চেহারা) | কোন অপশন দেখাবে; menu ID বদলাবেন না (server permission এগুলো ব্যবহার করে) |
| উপরের bar (breadcrumb, তারিখ, light/dark বোতাম) | `src/components/Topbar.tsx` | পেজের নাম `navigation.ts` থেকে আসে |
| মেনু ক্লিক করলে কোন পেজ খুলবে | `src/Home/dashboard.tsx`-এর `PAGE_REGISTRY` | পেজ নির্বাচন, toast/confirm provider, dashboard layout |
| রং, theme (light/dark), motion | `src/app/globals.css`-এর `:root` ও `.dark` token, `tailwind.config.ts` | KUET green palette একবারই এখানে; পেজে hex রং লিখবেন না, `bg-brand`, `text-ink`, `border-line` ইত্যাদি ব্যবহার করুন |
| Button, Input/Select/Textarea, Modal, Toast, Confirm, Badge, Tabs, Card, StatCard, PageHeader, EmptyState, Skeleton, Table | `src/components/ui/Button.tsx`, `Form.tsx`, `Modal.tsx`, `Feedback.tsx` (`useToast`, `useConfirm`), `Display.tsx` | সব পেজের সাধারণ UI; নতুন পেজ এগুলো দিয়েই বানান। Table-এ `className="ui-table"` |
| Mark করে একসাথে delete (Teacher Info, Course List, Room Info, Teacher & Course, Class Routine) | `src/components/ui/Selection.tsx` (`Checkbox`, `useSelection`, `SelectionBar`, `useBulkDelete`), `src/lib/bulkDelete.ts` | প্রতিটি marked item একটি একটি করে আগের single-delete API দিয়েই মোছে, তাই server-এর সব check থাকে; যেগুলো মোছা যায়নি toast-এ কারণসহ দেখায়। শুধু দেখা যাচ্ছে এমন (filter-এর ভেতরের) row mark হয় |
| Favicon, app/installer/tray icon | `scripts/generate-brand-assets.mjs` (`npm run brand:assets`) | `public/kuet-logo.png` থেকে সব icon বানায়; output commit করা থাকে |

বর্তমানে admin-এর মেনু: **Teacher Info → Course List → Teacher & Course → Room Info → Class Routine → TV Display**। Teacher-এর মেনুতে শুধু **TV Display viewer**। অনুমতি অনুযায়ী মেনু কমতে পারে। Role Governance এই local deployment-এর অংশ নয়; পুরোনো source local-only `.cleanup-backup/`-এ সংরক্ষিত।

## দৃশ্যমান dashboard পেজ

| মেনু | Visual edit | Data/functional edit | API ও সংরক্ষণ |
| --- | --- | --- | --- |
| **Teacher Info** | `src/modules/FacultyInfo/FacultyInfoPage.tsx`, `FacultyCard.tsx` | Add teacher: name, short code, designation, contact; card-এ শুধু Edit/Delete action। `src/services/teacherService.ts` API call করে; Delete পুরোনো routine অক্ষত রেখে profile inactive করে। একই short code আবার Add বা CSV import করলে সেই teacher নতুন তথ্যসহ ফিরে আসে (`src/lib/teacherRestore.ts`)। CSV-তে Excel যে mobile number-এর শুরুর 0 ফেলে দেয়, import তা ফিরিয়ে দেয়। | `src/app/api/teachers/route.ts`; `profiles`, `teachers` টেবিল |
| **Course List** | `src/modules/CourseInfo/CourseInfoPage.tsx` | Course form, list, edit/delete: একই পেজ | `src/app/api/courses/route.ts`; `courses` টেবিল |
| **Teacher & Course** | `src/modules/CourseAllocation/CourseAllocationPage.tsx` | Permanent teacher নির্বাচন, visiting teacher-এর নাম লেখা, term/session/section অনুযায়ী assignment: একই পেজ | `src/app/api/course-offerings/route.ts`; `course_offerings` টেবিল |
| **Room Info** | `src/modules/RoomAllocation/RoomAllocationPage.tsx` | Add/Edit form-এ Room No., Block, Floor; `src/services/roomService.ts` API call করে। Referenced room number বদলাতে DB বাধা দেয়, block/floor edit করা যায়। | `src/app/api/rooms/route.ts`; `rooms` টেবিল |
| **Class Routine** | `src/modules/ClassRoutine/ClassRoutinePage.tsx`, `RoutineFilters.tsx`, `RoutineGrid.tsx`, `ClassRoutinePrintView.tsx` | Term/session/section filter, Add Slot, delete ও print: `ClassRoutinePage.tsx`; slot form: `AddRoutineSlot.tsx`; সময়/period: `constants.ts`, `helpers.ts` | `src/services/routineService.ts`, `src/app/api/routine-slots/route.ts`; `routine_slots` টেবিল |
| **TV Display** | `src/modules/TVDisplay/TVDisplayPage.tsx` | Announcement, ticker, event, TV device, breaking news ও display settings: একই পেজ এবং `src/services/tvDisplayService.ts` | `src/app/api/cms-data/[table]/route.ts`; `cms_tv_*` টেবিল |

Teacher Info-তে শুধু active permanent department teacher দেখানো হয়: `FacultyInfoPage.tsx`-এ department ও profile status filter আছে। Visiting teacher-এর short code **Teacher & Course** assignment-এ দেওয়া হয়; Teacher Info তালিকায় থাকে না। এই নিয়ম বদলাতে `src/app/api/course-offerings/route.ts` এবং `FacultyInfoPage.tsx` দেখুন।

Teacher, course, course assignment, room এবং class routine পেজে **Upload CSV** বোতাম আছে। সাধারণ modal ও demo CSV download `src/components/upload/FileUploadModal.tsx`; template/field mapping `src/components/upload/configs.ts`; CSV parser `src/components/upload/csvParser.ts`। Teacher CSV: Teacher Name, Short Code, Designation, Contact No. (সব বাধ্যতামূলক); `src/app/api/teachers/bulk/route.ts` short code `teachers.teacher_uid`-তে রাখে, email/password input চায় না। Manual add-ও একই চার field নেয়। Room CSV: Room Number, Block, Floor; `src/app/api/rooms/bulk/route.ts` room name-এ Lab থাকলে type auto-select করে। Routine CSV: Day, Start Time, End Time, Course Code, Course Title, Course Type, Class Label, Slot Type, Teacher Short Code, Room, Term, Session, Section। একই সময়ে দুই class হলে একই দিন/সময়/term/session/section দিয়ে দুইটি row লিখতে হবে; প্রতিটি row-তে নিজস্ব course, group (যেমন A1/A2), teacher code ও room থাকবে। একই class-এর দুই teacher হলে code `MAH/SM` লিখতে হবে। `CSE 4000`-এর মতো personal supervisor meeting-এ Slot Type `Supervisor`, Teacher Short Code ও Room ফাঁকা থাকবে। `src/app/api/routine-slots/bulk/route.ts` row অনুযায়ী slot রাখে; visiting teacher code শুধু `course_offerings.external_teacher_name`-এ থাকে। Database columns `routine_slots.class_label` ও `slot_kind`; fresh SQL `deploy/sql/plain-postgres.sql`, existing database update `desktop-host/upgrades.cjs`। পুরো example `sample-csv/04-class-routine.csv`। অন্য bulk API `courses/bulk/route.ts` ও `course-offerings/bulk/route.ts`।

Teacher & Course CSV: Course Code, Teacher Short Code, Teacher Type, Term, Session, Section। `CSVMAH/CSVSM,Department` থেকে দুই department assignment হয়; department code আগে Teacher Info-তে থাকতে হবে। `VISIT1,Visiting`-এর মতো একটি code শুধু `external_teacher_name`-এ থাকে। Template `src/components/upload/configs.ts`, import API `src/app/api/course-offerings/bulk/route.ts`, একই demo data `sample-csv/05-teacher-course.csv`-এ আছে।

## Routine থেকে TV-তে তথ্য যাওয়ার পথ

1. **Teacher Info**, **Course List**, **Teacher & Course**, **Room Info**-তে প্রয়োজনীয় তথ্য দিন।
2. **Class Routine → Add Slot**-এ Class বা Supervisor meeting বেছে দিন ও সময় save করুন। Class-এর জন্য course assignment ও room লাগে; combined assignment থাকলে `MAH/SM`-এর মতো combined option বেছে নিন। Supervisor meeting-এ শুধু course লাগে, teacher/room লাগে না। একই সময়ে অন্য class রাখতে আরেকটি slot যোগ করুন; Class label/group দিয়ে `A1/A2` দেখান। Lab-এর জন্য period 7 থেকে 9 নিলে 2:30–5:00 দেখায়। অথবা **Upload CSV**-তে demo CSV অনুসারে একাধিক term/section import করুন। Manual form `src/modules/ClassRoutine/AddRoutineSlot.tsx`; manual validation/write `src/app/api/routine-slots/route.ts`; CSV validation/write `src/components/upload/configs.ts` ও `src/app/api/routine-slots/bulk/route.ts`। Routine grid `src/modules/ClassRoutine/helpers.ts` ও `RoutineGrid.tsx` parallel classes আলাদাভাবে দেখায়; print `ClassRoutinePrintView.tsx` একই cell-এ course/group/teacher code দেখায়। TV snapshot `src/services/tvScheduleResolver.ts` এবং TV Player `tv-player-app/src/pages/PlayerPage.tsx` permanent teacher-এর full name, visiting teacher-এর short code ও supervisor meeting message দেখায়।
3. `src/services/tvScheduleResolver.ts` routine ও অনুমোদিত room booking নিয়ে TV-এর দিনভিত্তিক schedule তৈরি করে। `src/app/api/tv-display/snapshot/route.ts` সেটি announcement/ticker/event/settings-এর সঙ্গে snapshot হিসেবে দেয়।
4. Web TV screen `src/app/tv-display/page.tsx` এবং dashboard preview `src/modules/TVDisplay/TVViewerPage.tsx` snapshot পড়ে। সাধারণ snapshot type, target, সময় ও merge rule `shared/tv-display/domain.ts`-এ আছে। Web-এর offline snapshot/media cache `src/lib/tvSnapshotCache.ts`।

TV content বদলাতে **TV Display** control page-এর `TVDisplayPage.tsx`-এ form/UI, `src/services/tvDisplayService.ts`-এ read/write, এবং `src/app/api/cms-data/[table]/route.ts`-এ API proxy দেখুন। Event image/video upload ও optional image resize `TVDisplayPage.tsx` এবং `src/app/api/tv-display/upload/route.ts`; media delivery/MP4/WebM byte range `src/app/storage/v1/object/public/cms-images/[...path]/route.ts`। Event video শেষ হলে পরের event `TVViewerPage.tsx` ও desktop `tv-player-app/src/pages/PlayerPage.tsx`-এ এগোয়। TV device list `src/app/api/tv-display/devices/route.ts`।

TV Display-এর দৃশ্যমান tab: **Announcements, Ticker items, Events, TV devices, Display settings**। Screen অনুযায়ী content ও visibility, breaking news, room schedule এবং layout-এর UI `TVDisplayPage.tsx`-এ। Browser-এর পূর্ণ TV screen `/tv-display`; `?target=DEVICE_NAME` দিলে ওই device-এর content/settings দেখা যায়। Dashboard-এর **Open TV viewer**-এর preview `TVViewerPage.tsx`।

## একই PC-তে TV desktop app

| বদলাতে চাইলে | ফাইল |
| --- | --- |
| TV app-এর control screen | `tv-player-app/src/pages/ControlPage.tsx` |
| আসল TV screen-এর visual ও schedule/content দেখানো | `tv-player-app/src/pages/PlayerPage.tsx` |
| Web snapshot URL ও fetch | `tv-player-app/src/lib/supabase.ts` (`VITE_TV_APP_URL`; বর্তমান লোকাল মান `http://localhost:3000`) |
| Screen/window নির্বাচন, Electron lifecycle | `tv-player-app/electron/main.ts`, `displayConfig.ts` |
| Offline snapshot ও media | `tv-player-app/electron/snapshotStore.ts`, `mediaCache.ts`; renderer cache `tv-player-app/src/lib/tvDisplayCache.ts` |
| TV app-এর সাধারণ style | `tv-player-app/src/index.css`, `tv-player-app/tailwind.config.js` |

Desktop player ও browser TV viewer লোকাল content/settings প্রায় **৪ সেকেন্ড** অন্তর, routine schedule প্রতি **৬০ সেকেন্ড** অন্তর পড়ে। Snapshot-এর data format বদলালে `shared/tv-display/domain.ts`, server snapshot route, web viewer এবং desktop player—সব জায়গা মিলিয়ে বদলাতে হবে। Local development preview (running Interface database service দরকার): `node scripts/run-local-preview.cjs 3002`।

## Access, local database ও কোথায় functional rule বদলাবেন

| বিষয় | ফাইল |
| --- | --- |
| লোকাল PC-তে সরাসরি dashboard/admin session | `src/app/api/auth/session/route.ts`, `src/app/auth/signin/page.tsx`, `src/contexts/AuthContext.tsx` |
| Sidebar-এ Logout লুকানো ও মেনু permission | `src/components/Sidebar.tsx`, `src/lib/adminPermissions.ts` |
| Server-side session ও API permission | `src/lib/serverAuth.ts`, `src/lib/serverAdminPermissions.ts` |
| লোকাল DB, API ও web process | `desktop-host/engine.cjs`, `desktop-host/main.cjs`, `desktop-host/package.json` |
| সম্পূর্ণ database schema | `deploy/sql/plain-postgres.sql` |
| DB client ও local PostgREST সংযোগ | `src/lib/supabaseAdmin.ts`, `src/lib/supabaseServer.ts`, `src/app/rest/v1/[...path]/route.ts` |
| Type/field definitions | `src/types/database.ts`, `src/types/cms.ts` |

**কাজের নিয়ম:** শুধু রং, spacing, label বা layout বদলালে সংশ্লিষ্ট `Page.tsx`/CSS edit করুন। Save, validation বা data selection বদলালে page → service → API route → SQL schema এই ক্রমে মিলিয়ে দেখুন। নতুন মেনু বা permission যোগ করলে `Sidebar.tsx`, `dashboard.tsx` এবং দুই permission ফাইল একসঙ্গে দেখুন।

## Windows app-এর চেহারা

| বদলাতে চাইলে | ফাইল |
| --- | --- |
| Interface manual চালু হওয়ার সময়ের splash (database → data service → dashboard ধাপ); Windows sign-in-এ background mode-এ splash/dashboard খোলে না | `desktop-host/splash/index.html`, `desktop-host/main.cjs`-এর `--background`, ধাপের লেখা `desktop-host/engine.cjs`-এর `onProgress(...)` |
| Interface window (রং, menu bar, maximize), tray menu | `desktop-host/main.cjs` |
| Installer icon/shortcut | `desktop-host/package.json` ও `tv-player-app/package.json`-এর `build` অংশ; icon `desktop-host/build/icon.ico`, `tv-player-app/public/icon.ico` |
| TV screen-এর header crest | `tv-player-app/src/assets/kuet-crest.png` |

## যাচাই ও চালানো

Repo root-এ web যাচাই: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`। TV app যাচাই: `cd tv-player-app`, তারপর `npm run typecheck`, `npm test`, `npm run build`। দুই Windows installer rebuild করতে ZIP-সহ `powershell -ExecutionPolicy Bypass -File desktop-host/build.ps1`, ZIP ছাড়া `powershell -ExecutionPolicy Bypass -File desktop-host/build.ps1 -SkipZip`। Local secret/config source control-এ রাখবেন না।


TV media sizing update (26 November 2026): `shared/tv-display/MediaEvent.tsx` renders the same media/caption frame on browser displays and TV Player. Event add/edit sizing is in `src/modules/TVDisplay/TVDisplayPage.tsx`; global sizing reset is in `src/services/tvDisplayService.ts`. Database upgrade version 3 is in `desktop-host/upgrades.cjs`. See `AUDIT_AND_CLEANUP.md` for current verification and cleanup details.
