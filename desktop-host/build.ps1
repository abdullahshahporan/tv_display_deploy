param([switch]$SkipTvPackage, [switch]$SkipZip)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $root

function Require-File($path) {
  if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "Required file missing: $path" }
}
function Safe-RemoveDirectory($path, $allowedParent) {
  if (-not (Test-Path -LiteralPath $path)) { return }
  $resolved = (Resolve-Path -LiteralPath $path).Path
  $parent = (Resolve-Path -LiteralPath $allowedParent).Path
  if (-not $resolved.StartsWith($parent + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
    throw "Refusing to remove outside $parent : $resolved"
  }
  Remove-Item -LiteralPath $resolved -Recurse -Force
}

Require-File 'node_modules/next/package.json'
Require-File 'tv-player-app/node_modules/electron-builder/package.json'
# Electron downloads its runtime on first require in current versions.
node -e "require('./tv-player-app/node_modules/electron')"
if ($LASTEXITCODE -ne 0) { throw 'Electron runtime preparation failed' }
Require-File 'tv-player-app/node_modules/electron/dist/electron.exe'
$vendor = Join-Path $PSScriptRoot 'vendor'
$pgSource = Join-Path $env:ProgramFiles 'PostgreSQL\17'
$pgDest = Join-Path $vendor 'postgresql-17'
if (-not (Test-Path (Join-Path $pgDest 'bin/postgres.exe'))) {
  Require-File (Join-Path $pgSource 'bin/postgres.exe')
  New-Item -ItemType Directory -Path $pgDest -Force | Out-Null
  foreach ($folder in @('bin','lib','share')) { Copy-Item -LiteralPath (Join-Path $pgSource $folder) -Destination $pgDest -Recurse -Force }
  Copy-Item -LiteralPath (Join-Path $pgSource 'server_license.txt') -Destination $pgDest -Force
}
$nodeDest = Join-Path $vendor 'node.exe'
if (-not (Test-Path $nodeDest)) { Copy-Item -LiteralPath (Get-Command node).Source -Destination $nodeDest }
$postgrestExe = Join-Path $vendor 'postgrest/postgrest.exe'
if (-not (Test-Path $postgrestExe)) {
  $archive = Join-Path $vendor 'postgrest-v16.4-windows-x86-64.zip'
  New-Item -ItemType Directory -Path $vendor -Force | Out-Null
  Invoke-WebRequest -Uri 'https://github.com/PostgREST/postgrest/releases/download/v16.4/postgrest-v16.4-windows-x86-64.zip' -OutFile $archive
  $expected = '29A5B56E5A09B7168BB552EF14AA7ADE40BF0A81DD0687CFFA86610187B89D78'
  if ((Get-FileHash $archive -Algorithm SHA256).Hash -ne $expected) { throw 'PostgREST checksum mismatch' }
  Expand-Archive -LiteralPath $archive -DestinationPath (Join-Path $vendor 'postgrest') -Force
}
Require-File $postgrestExe

$env:NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:3000'
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY = 'desktop-public-anon'
$env:NEXT_PUBLIC_CMS_SUPABASE_URL = 'http://127.0.0.1:3000'
$env:NEXT_PUBLIC_CMS_SUPABASE_ANON_KEY = 'desktop-public-anon'
$env:NEXT_PUBLIC_APP_URL = 'http://127.0.0.1:3000'
$env:SUPABASE_SERVICE_ROLE_KEY = 'build-placeholder'
$env:CMS_SUPABASE_SECRET_KEY = ''
$env:CMS_SUPABASE_SECRET_KEY_ANOTHER = ''
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Web build failed' }

$web = Join-Path $PSScriptRoot 'runtime-web'
Safe-RemoveDirectory $web $PSScriptRoot
New-Item -ItemType Directory -Path $web | Out-Null
Copy-Item '.next/standalone/server.js', '.next/standalone/package.json' -Destination $web
Copy-Item -LiteralPath '.next/standalone/node_modules' -Destination $web -Recurse
Copy-Item -LiteralPath '.next/standalone/.next' -Destination $web -Recurse
Copy-Item -LiteralPath '.next/static' -Destination (Join-Path $web '.next/static') -Recurse -Force
Copy-Item -LiteralPath 'public' -Destination $web -Recurse
Copy-Item -LiteralPath 'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs' -Destination (Join-Path $web 'pdf.worker.min.mjs')

$electronDist = (Resolve-Path 'tv-player-app/node_modules/electron/dist').Path
$builder = (Resolve-Path 'tv-player-app/node_modules/electron-builder/cli.js').Path
node $builder --projectDir desktop-host --win "--config.electronDist=$electronDist"
if ($LASTEXITCODE -ne 0) { throw 'Interface packaging failed' }

# The Electron entry point is in app.asar, while these modules are extraResources.
# Fail the build if their installed locations do not match the startup path.
$installedResources = Join-Path $PSScriptRoot 'release/win-unpacked/resources'
foreach ($required in @('app.asar', 'engine.cjs', 'upgrades.cjs')) {
  Require-File (Join-Path $installedResources $required)
}
Require-File (Join-Path $installedResources 'web/node_modules/next/package.json')
node (Join-Path $PSScriptRoot 'verify-package.cjs') $installedResources
if ($LASTEXITCODE -ne 0) { throw 'Packaged Interface startup check failed' }

if (-not $SkipTvPackage) {
  Push-Location 'tv-player-app'
  try {
    $env:VITE_TV_APP_URL = 'http://127.0.0.1:3000'
    $env:NEXT_PUBLIC_SUPABASE_URL = ''
    $env:NEXT_PUBLIC_SUPABASE_ANON_KEY = ''
    $env:NEXT_PUBLIC_CMS_SUPABASE_URL = ''
    $env:NEXT_PUBLIC_CMS_SUPABASE_ANON_KEY = ''
    npm run build
    if ($LASTEXITCODE -ne 0) { throw 'TV build failed' }
    node $builder --win "--config.electronDist=$electronDist"
    if ($LASTEXITCODE -ne 0) { throw 'TV packaging failed' }
  } finally { Pop-Location }
}

$interfaceVersion = (Get-Content 'desktop-host/package.json' -Raw | ConvertFrom-Json).version
$tvVersion = (Get-Content 'tv-player-app/package.json' -Raw | ConvertFrom-Json).version
$interfaceSetup = "desktop-host/release/KUET CSE Interface Setup $interfaceVersion.exe"
$tvSetup = "tv-player-app/release/TV Player Setup $tvVersion.exe"
Require-File $interfaceSetup
Require-File $tvSetup
if ($SkipZip) {
  Write-Host "Ready: $interfaceSetup"
  Write-Host "Ready: $tvSetup"
  return
}
$stage = Join-Path $PSScriptRoot 'release/zip-stage'
Safe-RemoveDirectory $stage (Join-Path $PSScriptRoot 'release')
New-Item -ItemType Directory -Path $stage | Out-Null
Copy-Item -LiteralPath $interfaceSetup, $tvSetup, 'desktop-host/DATABASE_COMMANDS.txt', 'desktop-host/REQUIREMENTS.txt' -Destination $stage
$zip = Join-Path $root 'KUET-CSE-Windows-updated.zip'
if (Test-Path $zip) { Remove-Item -LiteralPath $zip -Force }
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip -CompressionLevel NoCompression
Safe-RemoveDirectory $stage (Join-Path $PSScriptRoot 'release')
$entries = [IO.Compression.ZipFile]::OpenRead($zip)
try {
  $expected = @('DATABASE_COMMANDS.txt', 'REQUIREMENTS.txt', "KUET CSE Interface Setup $interfaceVersion.exe", "TV Player Setup $tvVersion.exe")
  $actual = @($entries.Entries | ForEach-Object FullName)
  if (@(Compare-Object $expected $actual).Count -ne 0) { throw "Release ZIP contents mismatch: $($actual -join ', ')" }
} finally { $entries.Dispose() }
Write-Host "Ready: $zip"
