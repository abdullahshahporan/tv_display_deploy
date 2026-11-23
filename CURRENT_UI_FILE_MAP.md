# বর্তমান UI ও ফাইল ম্যাপ

এই নথি **এখন দেখা যায় এমন** web dashboard ও TV display/player-এর জন্য। নতুন কেউ UI বদলাতে বা কাজের নিয়ম বদলাতে চাইলে নিচের পথ ধরে সংশ্লিষ্ট ফাইল খুঁজতে পারবেন। ফাইলের নামের মধ্যে `Supabase` থাকলেও বর্তমান Docker সেটআপের ডেটা লোকাল PostgreSQL ও PostgREST-এ থাকে।

## কোথা থেকে UI শুরু হয়

| দেখা যায় | UI / route বদলানোর ফাইল | কাজ |
| --- | --- | --- |
| `http://localhost:3000` → dashboard | `src/app/page.tsx`, `next.config.ts`, `src/app/dashboard/page.tsx` | প্রথম পেজ ও redirect |
| Dashboard-এর বাম মেনু, নাম, আইকন, ক্রম | `src/components/Sidebar.tsx` | কোন অপশন দেখাবে |
| মেনু ক্লিক করলে কোন পেজ খুলবে | `src/Home/dashboard.tsx`-এর `PAGE_REGISTRY` | পেজ নির্বাচন, শুরুতে কোন পেজ দেখাবে, dashboard layout |
| সব পেজের সাধারণ style | `src/app/globals.css`, `src/app/layout.tsx`, `tailwind.config.ts` | global CSS, font ও provider |
| সাধারণ card ও form picker | `src/components/ui/SpotlightCard.tsx`, `src/components/ui/FormPicker.tsx` | একাধিক পেজে ব্যবহৃত UI |

বর্তমানে admin-এর মেনু: **Teacher Info → Course List → Teacher & Course → Room Info → Class Routine → TV Display**। Teacher-এর মেনুতে শুধু **TV Display viewer**। অনুমতি অনুযায়ী মেনু কমতে পারে। Role Governance-এর code local folder-এ রাখা আছে, কিন্তু আপাতত menu ও dashboard registry থেকে hidden এবং প্রথম Git commit-এ ignored।

## দৃশ্যমান dashboard পেজ

| মেনু | Visual edit | Data/functional edit | API ও সংরক্ষণ |
| --- | --- | --- | --- |
| **Teacher Info** | `src/modules/FacultyInfo/FacultyInfoPage.tsx`, `FacultyCard.tsx` | Add/edit/delete, leave, head ও password action: `FacultyInfoPage.tsx`, `src/services/teacherService.ts` | `src/app/api/teachers/route.ts`; `profiles`, `teachers` টেবিল |
| **Course List** | `src/modules/CourseInfo/CourseInfoPage.tsx` | Course form, list, edit/delete: একই পেজ | `src/app/api/courses/route.ts`; `courses` টেবিল |
| **Teacher & Course** | `src/modules/CourseAllocation/CourseAllocationPage.tsx` | Permanent teacher নির্বাচন, visiting teacher-এর নাম লেখা, term/session/section অনুযায়ী assignment: একই পেজ | `src/app/api/course-offerings/route.ts`; `course_offerings` টেবিল |
| **Room Info** | `src/modules/RoomAllocation/RoomAllocationPage.tsx` | Room number, building, type, capacity, facilities, location, add/edit/delete: একই পেজ ও `src/services/roomService.ts` | `src/app/api/rooms/route.ts`; `rooms` টেবিল |
| **Class Routine** | `src/modules/ClassRoutine/ClassRoutinePage.tsx`, `RoutineFilters.tsx`, `RoutineGrid.tsx`, `ClassRoutinePrintView.tsx` | Term/session/section filter, Add Slot, delete ও print: `ClassRoutinePage.tsx`; slot form: `AddRoutineSlot.tsx`; সময়/period: `constants.ts`, `helpers.ts` | `src/services/routineService.ts`, `src/app/api/routine-slots/route.ts`; `routine_slots` টেবিল |
| **TV Display** | `src/modules/TVDisplay/TVDisplayPage.tsx` | Announcement, ticker, event, TV device, breaking news ও display settings: একই পেজ এবং `src/services/tvDisplayService.ts` | `src/app/api/cms-data/[table]/route.ts`; `cms_tv_*` টেবিল |
| **Role Governance (hidden)** | `src/modules/StaffManagement/StaffManagementPage.tsx` | পরে চালু করতে `src/components/Sidebar.tsx` ও `src/Home/dashboard.tsx`-এ menu/registry entry ফিরিয়ে দিতে হবে; functionality `src/services/staffService.ts`-এ আছে | `src/app/api/staffs/route.ts`; `staffs`, `admins`, `profiles` টেবিল |

Teacher Info-তে শুধু permanent department teacher দেখানো হয়: `FacultyInfoPage.tsx`-এ `department !== 'External'` filter আছে। Visiting teacher-এর নাম **Teacher & Course** assignment-এ দেওয়া হয়; API প্রয়োজনীয় internal record তৈরি করলেও Teacher Info তালিকায় তা দেখায় না। নামটি course assignment ও routine-এ দেখা যায়। এই নিয়ম বদলাতে `src/app/api/course-offerings/route.ts` এবং `FacultyInfoPage.tsx` দেখুন।

Teacher, course, course assignment এবং room পেজে **Upload CSV** বোতামও আছে। এর সাধারণ modal `src/components/upload/FileUploadModal.tsx`, প্রত্যেকটির field/endpoint mapping `src/components/upload/configs.ts`, এবং bulk API যথাক্রমে `src/app/api/teachers/bulk/route.ts`, `courses/bulk/route.ts`, `course-offerings/bulk/route.ts`, `rooms/bulk/route.ts`। Class Routine-এর বর্তমান UI-তে slot হাতে যোগ করার **Add Slot** বোতাম আছে।

## Routine থেকে TV-তে তথ্য যাওয়ার পথ

1. **Teacher Info**, **Course List**, **Teacher & Course**, **Room Info**-তে প্রয়োজনীয় তথ্য দিন।
2. **Class Routine → Add Slot**-এ course assignment, room, দিন ও সময় বেছে save করুন। ফর্ম `src/modules/ClassRoutine/AddRoutineSlot.tsx`; validation ও database write `src/app/api/routine-slots/route.ts`।
3. `src/services/tvScheduleResolver.ts` routine ও অনুমোদিত room booking নিয়ে TV-এর দিনভিত্তিক schedule তৈরি করে। `src/app/api/tv-display/snapshot/route.ts` সেটি announcement/ticker/event/settings-এর সঙ্গে snapshot হিসেবে দেয়।
4. Web TV screen `src/app/tv-display/page.tsx` এবং dashboard preview `src/modules/TVDisplay/TVViewerPage.tsx` snapshot পড়ে। সাধারণ snapshot type, target, সময় ও merge rule `shared/tv-display/domain.ts`-এ আছে। Web-এর offline snapshot/media cache `src/lib/tvSnapshotCache.ts`।

TV content বদলাতে **TV Display** control page-এর `TVDisplayPage.tsx`-এ form/UI, `src/services/tvDisplayService.ts`-এ read/write, এবং `src/app/api/cms-data/[table]/route.ts`-এ API proxy দেখুন। Event image upload `src/app/api/tv-display/upload/route.ts`; image দেখানোর public route `src/app/storage/v1/object/public/cms-images/[...path]/route.ts`। TV device list `src/app/api/tv-display/devices/route.ts`।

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

Desktop player লোকাল web snapshot প্রায় **৬০–৬৫ সেকেন্ড** অন্তর পড়ে। Snapshot-এর data format বদলালে `shared/tv-display/domain.ts`, server snapshot route, web viewer এবং desktop player—সব জায়গা মিলিয়ে বদলাতে হবে।

## Access, local database ও কোথায় functional rule বদলাবেন

| বিষয় | ফাইল |
| --- | --- |
| লোকাল PC-তে সরাসরি dashboard/admin session | `src/app/api/auth/session/route.ts`, `src/app/auth/signin/page.tsx`, `src/contexts/AuthContext.tsx` |
| Sidebar-এ Logout লুকানো ও মেনু permission | `src/components/Sidebar.tsx`, `src/lib/adminPermissions.ts` |
| Server-side session ও API permission | `src/lib/serverAuth.ts`, `src/lib/serverAdminPermissions.ts` |
| লোকাল DB, API ও web container | `compose.yaml`, `Dockerfile`, `.env.docker.example` |
| সম্পূর্ণ database schema | `deploy/sql/plain-postgres.sql` |
| DB client ও local PostgREST সংযোগ | `src/lib/supabaseAdmin.ts`, `src/lib/supabaseServer.ts`, `src/app/rest/v1/[...path]/route.ts` |
| Type/field definitions | `src/types/database.ts`, `src/types/cms.ts` |

**কাজের নিয়ম:** শুধু রং, spacing, label বা layout বদলালে সংশ্লিষ্ট `Page.tsx`/CSS edit করুন। Save, validation বা data selection বদলালে page → service → API route → SQL schema এই ক্রমে মিলিয়ে দেখুন। নতুন মেনু বা permission যোগ করলে `Sidebar.tsx`, `dashboard.tsx`, `StaffManagementPage.tsx` এবং দুই permission ফাইল একসঙ্গে দেখুন।

## যাচাই ও চালানো

Repo root-এ web যাচাই: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`। TV app যাচাই: `cd tv-player-app`, তারপর `npm run typecheck`, `npm test`, `npm run build`। লোকাল Docker web rebuild: `docker compose --env-file .env.docker up -d --build web`। `.env.docker`-এ local secret/config থাকে; সেটি source control-এ রাখবেন না।
