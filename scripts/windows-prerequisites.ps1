param([switch]$CheckOnly)

$ErrorActionPreference = 'Stop'
$minimumRuntime = [Version]'14.44.35228.0'
$logPath = Join-Path $env:TEMP 'KUET-CSE-Prerequisites.log'

function Write-PrerequisiteLog([string]$message) {
  Add-Content -LiteralPath $logPath -Encoding UTF8 -Value "$(Get-Date -Format o) $message"
}

function Assert-SupportedWindows {
  if (-not [Environment]::Is64BitOperatingSystem) {
    throw 'This release requires 64-bit Windows 10 or 11 on an x64 PC.'
  }
  $processor = Get-CimInstance Win32_Processor | Select-Object -First 1
  if ($null -eq $processor -or [int]$processor.Architecture -ne 9) {
    throw 'This release requires an x64 (Intel/AMD) processor.'
  }

  $base = [Microsoft.Win32.RegistryKey]::OpenBaseKey(
    [Microsoft.Win32.RegistryHive]::LocalMachine,
    [Microsoft.Win32.RegistryView]::Registry64
  )
  try {
    $key = $base.OpenSubKey('SOFTWARE\Microsoft\Windows NT\CurrentVersion')
    if ($null -eq $key) { throw 'The Windows version could not be identified.' }
    try {
      $build = 0
      $buildText = [string]$key.GetValue('CurrentBuildNumber', '')
      $installationType = [string]$key.GetValue('InstallationType', '')
      if (-not [int]::TryParse($buildText, [ref]$build) -or
          $build -lt 10240 -or
          $installationType -ne 'Client') {
        throw 'This release supports Windows 10 or 11 desktop editions (x64) only.'
      }
      Write-PrerequisiteLog "Windows 10/11 x64 build $build is ready."
    } finally { $key.Close() }
  } finally { $base.Close() }
}

function Get-X64RuntimeVersion {
  $base = [Microsoft.Win32.RegistryKey]::OpenBaseKey(
    [Microsoft.Win32.RegistryHive]::LocalMachine,
    [Microsoft.Win32.RegistryView]::Registry64
  )
  try {
    $best = $null
    foreach ($subkey in @(
      'SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x64',
      'SOFTWARE\WOW6432Node\Microsoft\VisualStudio\14.0\VC\Runtimes\x64'
    )) {
      $key = $base.OpenSubKey($subkey)
      if ($null -eq $key) { continue }
      try {
        if ([int]$key.GetValue('Installed', 0) -ne 1) { continue }
        $version = [Version]::new(
          [int]$key.GetValue('Major', 0),
          [int]$key.GetValue('Minor', 0),
          [int]$key.GetValue('Bld', 0),
          [int]$key.GetValue('Rbld', 0)
        )
        if ($null -eq $best -or $version -gt $best) { $best = $version }
      } finally { $key.Close() }
    }
    return $best
  } finally { $base.Close() }
}

try {
  Assert-SupportedWindows

  $installed = Get-X64RuntimeVersion
  if ($null -ne $installed -and $installed -ge $minimumRuntime) {
    Write-PrerequisiteLog "Visual C++ x64 runtime $installed is ready."
    exit 0
  }
  if ($CheckOnly) {
    Write-PrerequisiteLog 'Visual C++ x64 runtime needs installation.'
    exit 2
  }

  $download = Join-Path $env:TEMP ("kuet-vc-redist-$([Guid]::NewGuid().ToString('N')).exe")
  try {
    Write-PrerequisiteLog 'Downloading the Visual C++ x64 runtime from Microsoft.'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -Uri 'https://aka.ms/vc14/vc_redist.x64.exe' -OutFile $download -UseBasicParsing

    $signature = Get-AuthenticodeSignature -LiteralPath $download
    if ($signature.Status -ne 'Valid' -or
        $null -eq $signature.SignerCertificate -or
        $signature.SignerCertificate.Subject -notmatch 'CN=Microsoft Corporation') {
      throw 'The downloaded Microsoft runtime did not pass signature verification.'
    }

    Write-PrerequisiteLog 'Installing the signed Microsoft runtime.'
    $setup = Start-Process -FilePath $download -ArgumentList '/install /quiet /norestart' -Verb RunAs -WindowStyle Hidden -Wait -PassThru
    if ($setup.ExitCode -notin @(0, 3010, 1638)) {
      throw "Visual C++ runtime setup exited with code $($setup.ExitCode)."
    }
    $installed = Get-X64RuntimeVersion
    if ($null -eq $installed -or $installed -lt $minimumRuntime) {
      throw 'Visual C++ runtime is still missing or too old after setup.'
    }
    Write-PrerequisiteLog "Visual C++ x64 runtime $installed is ready; setup exit code $($setup.ExitCode)."
    exit 0
  } finally {
    Remove-Item -LiteralPath $download -Force -ErrorAction SilentlyContinue
  }
} catch {
  Write-PrerequisiteLog "FAILED: $($_.Exception.Message)"
  exit 1
}
