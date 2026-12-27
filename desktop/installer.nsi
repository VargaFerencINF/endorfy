; Felhasználói telepítő: nem kér rendszergazdai jogot.
Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Kopogo"
Name "Kopogó"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Kopogo"
InstallDirRegKey HKCU "Software\Kopogo" "Path"
RequestExecutionLevel user
!ifdef FAST
  SetCompressor zlib
!else
  SetCompressor /SOLID lzma
  SetCompressorDictSize 64
!endif
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Kopogó"
VIAddVersionKey "FileDescription" "Kopogó telepítő"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Nem hivatalos program, az Endorfyhoz nincs köze"
!define MUI_ICON "../assets/icon.ico"
!define MUI_UNICON "../assets/icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Kopogo.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Kopogó indítása"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Hungarian"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "A Kopogó 64 bites Windows 10-et vagy újabbat igényel."
    Abort
  ${EndIf}
FunctionEnd

!macro StopApp
  nsExec::Exec 'taskkill /IM Kopogo.exe'
  Sleep 2000
  nsExec::Exec 'taskkill /F /IM Kopogo.exe'
  Sleep 500
!macroend

Section
  !insertmacro StopApp
  ; Csak a saját korábbi programmappánkat cseréljük le.
  ${If} ${FileExists} "$INSTDIR\Kopogo.exe"
    RMDir /r "$INSTDIR\resources"
    RMDir /r "$INSTDIR\locales"
  ${EndIf}
  SetOutPath "$INSTDIR"
  File /r "${SOURCE}/*.*"
  WriteUninstaller "$INSTDIR\Eltavolitas.exe"
  CreateShortcut "$SMPROGRAMS\Kopogó.lnk" "$INSTDIR\Kopogo.exe"
  CreateShortcut "$SMPROGRAMS\Kopogó visszaállítás.lnk" "$INSTDIR\Kopogo.exe" "--reset"
  CreateShortcut "$DESKTOP\Kopogó.lnk" "$INSTDIR\Kopogo.exe"
  WriteRegStr HKCU "Software\Kopogo" "Path" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "DisplayName" "Kopogó"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Kopogo.exe"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Eltavolitas.exe"'
  WriteRegStr HKCU "${KEY}" "QuietUninstallString" '"$INSTDIR\Eltavolitas.exe" /S'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  !insertmacro StopApp
  ; Az automatikus indítás bejegyzése (a profilok megmaradnak az AppData mappában).
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "hu.kopogo.app"
  Delete "$SMPROGRAMS\Kopogó.lnk"
  Delete "$SMPROGRAMS\Kopogó visszaállítás.lnk"
  Delete "$DESKTOP\Kopogó.lnk"
  !include "${FILELIST}"
  Delete "$INSTDIR\Eltavolitas.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${KEY}"
  DeleteRegKey HKCU "Software\Kopogo"
SectionEnd
