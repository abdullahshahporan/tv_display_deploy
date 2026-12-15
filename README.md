# KUET CSE local Interface and TV Player

Windows 10/11 x64 dashboard and TV signage for one PC with extended displays. Data stays in local PostgreSQL behind PostgREST. Supabase-named source files and environment variables refer to the SDK/query protocol; the Windows installation does not require a hosted Supabase project.

The dashboard includes Teacher Info, Course List, Teacher & Course, Room Info, Class Routine, and TV Display management/viewer. It supports CSV imports and templates, combined teachers, parallel classes, multi-period labs, and teacherless supervisor meetings. Existing PDF/DOCX routine parsing is included with its API and fixtures. Public website, student portal, Smart Generate and Role Governance modules are outside this deployment.

## Install and update

Build output contains both installers, `REQUIREMENTS.txt`, and `DATABASE_COMMANDS.txt`. Install Interface first and open it once to initialize an empty database, then install TV Player on the same PC. Map extended monitors in TV Player. At Windows sign-in the Interface runs its service silently; TV Player opens mapped screens or waits for disconnected screens. Ctrl+K closes the player display windows.

Installed PCs do not need Node.js, PostgreSQL, PostgREST or Docker separately. Both installers check Windows and the Visual C++ x64 runtime; a missing prerequisite requires internet and Windows approval. See [requirements](desktop-host/REQUIREMENTS.txt).

Persistent database, configuration, backups and uploaded media live in `%LOCALAPPDATA%\KUET CSE Interface`. Reinstalling does not require deleting that folder. Follow [database update commands](desktop-host/DATABASE_COMMANDS.txt); upgrades apply once and preserve records. Do not apply the baseline SQL manually to an existing database.

## Develop and verify

Use Windows x64, Node 22.13+ or 24, npm 10+, and PostgreSQL 17 for installer builds. Install dependencies from the committed locks:

```powershell
npm ci
npm --prefix tv-player-app ci
npm run verify:release
npm --prefix tv-player-app run typecheck
npm --prefix tv-player-app test
npm --prefix tv-player-app run build
```

To preview against an initialized, running Interface database, run `node scripts/run-local-preview.cjs 3002` and open `http://127.0.0.1:3002/dashboard`. The script reads the existing local configuration without copying secrets into the repository. A fresh clone needs an initialized Interface installation before this preview command can work.

To build both Windows installers and a four-file ZIP:

```powershell
powershell -ExecutionPolicy Bypass -File desktop-host/build.ps1
```

`-SkipZip` skips the ZIP. The build script copies PostgreSQL 17 from the build PC and downloads/checksums PostgREST when not cached. Increase the relevant app version before distributing another release. Preserve previously shipped database steps in `desktop-host/upgrades.cjs`; add the next numbered step for schema changes.

## File references

| Area | Files |
| --- | --- |
| Navigation and dashboard | `src/components/navigation.ts`, `src/components/Sidebar.tsx`, `src/Home/dashboard.tsx` |
| Academic forms and routine | `src/modules/FacultyInfo/`, `CourseInfo/`, `CourseAllocation/`, `RoomAllocation/`, `ClassRoutine/` |
| CSV import and demos | `src/components/upload/`, `src/app/api/*/bulk/`, `sample-csv/` |
| API and database access | `src/app/api/`, `src/app/rest/v1/[...path]/route.ts`, `src/services/`, `src/lib/serverAuth.ts` |
| TV management and viewer | `src/modules/TVDisplay/`, `src/app/api/tv-display/` |
| Shared TV behavior | `shared/tv-display/` |
| Windows TV app | `tv-player-app/src/`, `tv-player-app/electron/` |
| Windows Interface and updater | `desktop-host/main.cjs`, `engine.cjs`, `upgrades.cjs`, `build.ps1` |
| Fresh-install database | `deploy/sql/plain-postgres.sql` |

See [UI file map](CURRENT_UI_FILE_MAP.md), [architecture and workflow](PROJECT_ARCHITECTURE_AND_WORKFLOW.md), and [cleanup audit](AUDIT_AND_CLEANUP.md).

Only reproducible source, lockfiles, required assets, tests, CSV demos and current documentation belong in Git. Credentials, local data, vendor binaries, installers, caches and ZIPs stay ignored. The audit recovery folder `.cleanup-backup/` is local only and is not required to build a fresh checkout.
