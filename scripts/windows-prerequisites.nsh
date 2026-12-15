!macro customInit
  InitPluginsDir
  File /oname=$PLUGINSDIR\kuet-prerequisites.ps1 "${BUILD_RESOURCES_DIR}\..\..\scripts\windows-prerequisites.ps1"
  nsExec::Exec '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "$PLUGINSDIR\kuet-prerequisites.ps1"'
  Pop $0
  ${If} $0 != "0"
    MessageBox MB_OK|MB_ICONSTOP "System requirements could not be prepared. Windows 10/11 x64 is required. Check $TEMP\KUET-CSE-Prerequisites.log for details, then run this installer again."
    Abort
  ${EndIf}
!macroend
