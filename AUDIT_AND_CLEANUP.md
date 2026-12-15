# Local deployment audit and cleanup

Audit date: 15 December 2026. Scope: the local Windows Interface, PostgreSQL/PostgREST host, shared TV renderer, and Windows TV Player. Existing visual changes and academic/TV data contracts were retained.

## Findings and changes

1. **Required endpoints were ignored.** `/api/routine-slots/bulk`, `/api/routine-slots/parse`, `/api/upload/parse` and security regression tests existed locally but were excluded from Git. CSV/document upload could work on the development PC and fail after cloning. The source exclusions were removed. Both parsing endpoints, their helpers, fixtures and tests are included.
2. **Inactive source was still being built.** Public website, student/teacher portals, attendance administration, room-request screens, Smart Generate, and Role Governance modules were outside the visible local workflow. Dependency traversal and reference searches identified obsolete source and its dedicated generator tests. 182 obsolete source/test/document/build files were removed from the active tree; the visible dashboard, TV viewer/player, CSV imports and PDF/DOCX import were kept.
3. **Generated releases and old notes cluttered the folder.** Old installer folders/ZIP, logs, duplicate routine documents, unused Docker/Supabase tooling, OCR model and retired planning/fix notes were archived locally. `.cleanup-backup/` contains recovery copies and is ignored; it is not a build dependency. Installed data under `%LOCALAPPDATA%\KUET CSE Interface` and the active local environment were not deleted.
4. **Unused packages remained.** Removed `@types/bcryptjs`, `@vercel/analytics`, `gsap`, `jspdf`, `jspdf-autotable`, `ogl`, and `pg`. Removed the unused Vercel analytics mount. This does not change the dashboard layout. PDF/DOCX libraries remain because the upload control still uses them.
5. **Dependencies had security advisories.** Updated compatible dependencies and lockfiles. PDF.js required a patched version outside its old major range; the supplied PDF/DOCX fixture test passes with version 6.5.438. The Windows build tool's `tar` dependency is overridden to a patched 8.x version. Root and TV production dependency audits report zero findings. Interface Electron packaging configuration is aligned with the locked TV Electron version.
6. **Fresh-clone type checking depended on a previous build.** The exported source failed `typecheck` because ignored `next-env.d.ts` had not been generated, so imported PNG types were missing. `typecheck` now runs the documented `next typegen && tsc --noEmit` flow.
7. **Documentation and build tracing were stale.** Refreshed README, visible UI map, architecture notes and version-independent installer instructions. Standalone tracing excludes local audit backups/scratch and explicitly uses the project root, avoiding an ancestor lockfile changing the packaged server path. Current Electron downloads its executable on first require; the build script prepares/checks that runtime before resolving its distribution directory. The old generator barrel export was removed. Required branding, assets, prerequisite scripts, desktop startup code and current CSV examples are included in Git.

## What remains intentionally

- `deploy/sql/plain-postgres.sql` is the only fresh-install SQL baseline. Legacy tables, policy checks and shared compatibility types remain so cleanup does not change the database contract or damage upgrades.
- `desktop-host/upgrades.cjs` contains ordered, data-preserving upgrades. Previously shipped steps are retained.
- Existing auth/session helpers and API guards remain even though the local dashboard opens directly. Removing them would change security and API behavior.
- Supabase SDK names are compatibility names for local PostgREST calls in the Windows deployment; no hosted Supabase database is required.
- Dependencies, vendor binaries and generated output stay ignored locally. Fresh source builds use the committed lockfiles and instructions in README.

## Verification

- `npm run verify:release`: final SQL execution, ESLint, TypeScript, 55 root tests and Next production build passed.
- Exported only staged source into `scratch/clean-checkout`, ran fresh `npm ci` in both projects, then passed the root verification and all TV checks without local environment files.
- TV Player: TypeScript, 13 tests, renderer/Electron compilation and Windows x64 unpacked packaging passed. Packaging used the locked Electron 43.9.2 runtime. No signing certificate is configured; this check did not produce an installer or ZIP.
- Import tests cover all CSV templates, combined/visiting teachers, overlapping classes, multi-period labs, teacherless supervision and the supplied PDF/DOCX.
- Database tests cover baseline schema, grants/RLS and upgrade preservation. TV tests cover sizing/overrides, snapshot behavior, video byte ranges, media cache and display mapping.
- Patched tar archive create/extract round-trip, Windows build script syntax, on-demand Electron runtime preparation and Interface ASAR module-loading smoke checks passed.
- Clean standalone output contains `server.js` at the path consumed by the desktop builder. Staged local import/asset targets are complete; forbidden publication paths and credential-pattern scans found no matches.
- Root dependency audit: zero vulnerabilities. TV production dependency audit: zero vulnerabilities.
- TV build-only dependencies still report 11 moderate advisories involving `glob`/`minimatch` and Electron packaging packages. npm's suggested forced change downgrades electron-builder to 25.1.0. No forced downgrade or incompatible glob/minimatch override was applied: the installed ASAR code relies on their older callable/callback APIs. Re-evaluate when upstream packaging dependencies ship compatible fixes.

Windows installer execution, fresh-install/update on another PC, physical monitor reconnect and real TV playback were not exercised in this audit. No new release ZIP was requested or produced.
