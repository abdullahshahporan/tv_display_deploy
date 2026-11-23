# tv_display_deploy

Windows PC-তে চলা KUET CSE dashboard ও একই PC-র extended monitor-এর TV Player। বর্তমান dashboard-এ Teacher Info, Course List, Teacher & Course, Room Info, Class Routine ও TV Display দেখা যায়। Role Governance এবং অন্যান্য ভবিষ্যৎ feature-এর UI আপাতত hidden; তাদের local source `.gitignore`-এ রাখা হয়েছে, প্রথম Git commit-এ নেই।

## Install ও update

Release ZIP local build output; Git-এ installer, ZIP, database data বা secret রাখা হয় না। ZIP-এর `DATABASE_COMMANDS.txt` অনুসারে দুই installer চালান। Interface প্রথম launch-এ PostgreSQL database তৈরি করে। নতুন version-এ `--database-update` চালালে schema version অনুযায়ী শুধু নতুন migration চলে; আগের data রাখা হয়। Database/TV image path: `%LOCALAPPDATA%\KUET CSE Interface`।

## Source map

- Dashboard menu ও visible pages: `src/components/Sidebar.tsx`, `src/Home/dashboard.tsx`, `src/modules/`
- Teacher/course/room/routine API: `src/app/api/`
- TV content ও snapshot: `src/modules/TVDisplay/`, `src/app/api/tv-display/`, `shared/tv-display/`
- Windows TV Player: `tv-player-app/`
- Interface host, database updater ও future numbered migrations: `desktop-host/main.cjs`, `desktop-host/engine.cjs`, `desktop-host/upgrades.cjs`
- Fresh install SQL: `deploy/sql/plain-postgres.sql`
- Detailed current UI file map: `CURRENT_UI_FILE_MAP.md`

## Rebuild on Windows

Use Windows x64 with Node 22 or newer, PostgreSQL 17 installed locally, and internet for the first dependency/vendor download. Run `npm ci` in the root and `tv-player-app`; then run `powershell -ExecutionPolicy Bypass -File desktop-host/build.ps1` from the repository root. The script prepares local vendor binaries, builds both installers and creates a three-file ZIP. Installed PCs do not need Node, Docker or internet.

The version in `desktop-host/package.json` must increase for each new Interface release. Add future database changes as ordered steps in `desktop-host/upgrades.cjs`; never rerun or edit the shipped baseline SQL against an existing database. Build artifacts and vendor binaries stay ignored by Git.
