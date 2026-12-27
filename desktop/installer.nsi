; Felhasználói telepítő: nem kér rendszergazdai jogot.
Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "FileFunc.nsh"
ManifestDPIAware true
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Arclight"
Name "Arclight"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Arclight"
InstallDirRegKey HKCU "Software\Arclight" "Path"
RequestExecutionLevel user
!ifdef FAST
  SetCompressor zlib
!else
  SetCompressor /SOLID lzma
  SetCompressorDictSize 64
!endif
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Arclight"
VIAddVersionKey "FileDescription" "Arclight telepítő"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Nem hivatalos program, az Endorfyhoz nincs köze"
!define MUI_ICON "../assets/icon.ico"
!define MUI_UNICON "../assets/icon.ico"
; Sötét, a programmal egyező megjelenés
!define MUI_CUSTOMFUNCTION_GUIINIT DarkInit
!define MUI_CUSTOMFUNCTION_UNGUIINIT un.DarkInit
!define MUI_BGCOLOR "17181B"
!define MUI_TEXTCOLOR "F1F2F4"
!define MUI_INSTFILESPAGE_COLORS "A6AAB3 17181B"
!define MUI_INSTFILESPAGE_PROGRESSBAR "smooth"
!define MUI_WELCOMEFINISHPAGE_BITMAP "../assets/telepito/oldal.bmp"
!define MUI_WELCOMEFINISHPAGE_BITMAP_STRETCH AspectFitHeight
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "../assets/telepito/oldal.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP_STRETCH AspectFitHeight
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "../assets/telepito/fejlec.bmp"
!define MUI_HEADERIMAGE_UNBITMAP "../assets/telepito/fejlec.bmp"
!define MUI_HEADERIMAGE_BITMAP_STRETCH AspectFitHeight
!define MUI_HEADERIMAGE_UNBITMAP_STRETCH AspectFitHeight
BrandingText " "
ShowInstDetails nevershow
ShowUninstDetails nevershow
!define MUI_WELCOMEPAGE_TITLE "Arclight ${VERSION}"
!define MUI_WELCOMEPAGE_TEXT "Fények, jelenetek és gombkiosztás az Endorfy billentyűzetedhez és a Logitech G102 egeredhez.$\r$\n$\r$\nCsak a te felhasználódhoz települ, rendszergazdai jog nem kell hozzá. Ha frissítesz, a profiljaid megmaradnak.$\r$\n$\r$\nTelepítés előtt lépj ki a gyári Endorfy programból és a Logitech G HUB-ból."
!define MUI_FINISHPAGE_TITLE "Kész, kezdheted"
!define MUI_FINISHPAGE_TEXT "Az Arclight települt. Később a Start menüből vagy az asztali ikonnal indítható, frissíteni pedig a programon belül, egy gombbal tudod."
!define MUI_FINISHPAGE_NOREBOOTSUPPORT
!define MUI_FINISHPAGE_RUN "$INSTDIR\Arclight.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Arclight indítása"
!define MUI_PAGE_CUSTOMFUNCTION_SHOW WelcomeShow
!insertmacro MUI_PAGE_WELCOME
!define MUI_PAGE_HEADER_TEXT "Telepítés"
!define MUI_PAGE_HEADER_SUBTEXT "Pár másodperc az egész."
!define MUI_PAGE_CUSTOMFUNCTION_SHOW FilesShow
!insertmacro MUI_PAGE_INSTFILES
!define MUI_PAGE_CUSTOMFUNCTION_SHOW HideLine
!insertmacro MUI_PAGE_FINISH
!define MUI_PAGE_CUSTOMFUNCTION_SHOW un.FilesShow
!insertmacro MUI_UNPAGE_CONFIRM
!define MUI_PAGE_CUSTOMFUNCTION_SHOW un.FilesShow
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Hungarian"

; Sötét címsor, háttér és gombok (Windows 10-től); régebbin egyszerűen világos marad
!macro Dark un
Function ${un}DarkInit
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4)'
  SetCtlColors $HWNDPARENT "F1F2F4" "17181B"
  ${For} $1 1 3
    GetDlgItem $0 $HWNDPARENT $1
    System::Call 'uxtheme::SetWindowTheme(p $0, w "DarkMode_Explorer", p 0)'
  ${Next}
  ; Az elválasztó vonalak és a felirat helye
  ${For} $1 1034 1045
    ${If} $1 == 1035
    ${OrIf} $1 == 1036
    ${OrIf} $1 == 1045
      GetDlgItem $0 $HWNDPARENT $1
      ShowWindow $0 ${SW_HIDE}
    ${EndIf}
  ${Next}
  GetDlgItem $0 $HWNDPARENT 1256
  ShowWindow $0 ${SW_HIDE}
  GetDlgItem $0 $HWNDPARENT 1028
  ShowWindow $0 ${SW_HIDE}
FunctionEnd
Function ${un}FilesShow
  FindWindow $0 "#32770" "" $HWNDPARENT
  SetCtlColors $0 "F1F2F4" "17181B"
  ${For} $2 1000 1037
    GetDlgItem $1 $0 $2
    ${If} $1 <> 0
    ${AndIf} $2 <> 1004
      SetCtlColors $1 "A6AAB3" "17181B"
    ${EndIf}
  ${Next}
FunctionEnd
!macroend
!insertmacro Dark ""
!insertmacro Dark "un."

Function HideLine
  GetDlgItem $0 $HWNDPARENT 1045
  ShowWindow $0 ${SW_HIDE}
FunctionEnd

; A tovább gomb rögtön telepít, ezért így is hívják
Function WelcomeShow
  GetDlgItem $0 $HWNDPARENT 1
  SendMessage $0 ${WM_SETTEXT} 0 "STR:&Telepítés"
  Call HideLine
FunctionEnd

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Az Arclight 64 bites Windows 10-et vagy újabbat igényel."
    Abort
  ${EndIf}
FunctionEnd

; A futó programot megkéri, hogy lépjen ki (visszaadja a fényeket), és csak végső esetben állítja le
!macro StopExe EXE FOLDER
  nsExec::ExecToStack 'cmd /d /c tasklist /FI "IMAGENAME eq ${EXE}" /NH | find /I "${EXE}"'
  Pop $0
  Pop $1
  ${If} $0 == 0
    ${If} ${FileExists} "${FOLDER}\resources\app\updater.cjs"
      nsExec::Exec '"${FOLDER}\${EXE}" --quit'
      Pop $0
      ; Tovább vár, mint a program saját korlátja: egy lassú mentést nem szakíthat félbe
      ${For} $2 1 100
        Sleep 500
        nsExec::ExecToStack 'cmd /d /c tasklist /FI "IMAGENAME eq ${EXE}" /NH | find /I "${EXE}"'
        Pop $0
        Pop $1
        ${If} $0 != 0
          ${Break}
        ${EndIf}
      ${Next}
    ${Else}
      nsExec::Exec 'taskkill /IM ${EXE}'
      Pop $0
      Sleep 2000
    ${EndIf}
    nsExec::Exec 'taskkill /F /IM ${EXE}'
    Pop $0
    Sleep 500
  ${EndIf}
!macroend

Section
  !insertmacro StopExe "Arclight.exe" "$INSTDIR"
  ; A program 3.1 előtt Kopogó néven települt: a régit szabályosan eltávolítja, a profilok az AppData mappában maradnak
  ReadRegStr $R0 HKCU "Software\Kopogo" "Path"
  ${If} $R0 != ""
  ${AndIf} ${FileExists} "$R0\Eltavolitas.exe"
    ReadRegStr $R1 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "hu.kopogo.app"
    !insertmacro StopExe "Kopogo.exe" "$R0"
    ExecWait '"$R0\Eltavolitas.exe" /S _?=$R0'
    Delete "$R0\Eltavolitas.exe"
    RMDir "$R0"
    ${If} $R1 != ""
      WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "hu.arclight.app" '"$INSTDIR\Arclight.exe" --hidden'
    ${EndIf}
  ${EndIf}
  ; Csak a saját korábbi programmappánkat cseréljük le.
  ${If} ${FileExists} "$INSTDIR\Arclight.exe"
    RMDir /r "$INSTDIR\resources"
    RMDir /r "$INSTDIR\locales"
  ${EndIf}
  SetOutPath "$INSTDIR"
  File /r "${SOURCE}/*.*"
  WriteUninstaller "$INSTDIR\Eltavolitas.exe"
  CreateShortcut "$SMPROGRAMS\Arclight.lnk" "$INSTDIR\Arclight.exe"
  CreateShortcut "$SMPROGRAMS\Arclight visszaállítás.lnk" "$INSTDIR\Arclight.exe" "--reset"
  CreateShortcut "$DESKTOP\Arclight.lnk" "$INSTDIR\Arclight.exe"
  WriteRegStr HKCU "Software\Arclight" "Path" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "DisplayName" "Arclight"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "Publisher" "Arclight"
  WriteRegStr HKCU "${KEY}" "URLInfoAbout" "https://github.com/VargaFerencINF/endorfy"
  WriteRegDWORD HKCU "${KEY}" "EstimatedSize" ${SIZE}
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Arclight.exe"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Eltavolitas.exe"'
  WriteRegStr HKCU "${KEY}" "QuietUninstallString" '"$INSTDIR\Eltavolitas.exe" /S'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  ; A programon belüli frissítés után magától újraindul
  ${GetParameters} $0
  ${GetOptions} $0 "/RUN" $1
  ${IfNot} ${Errors}
    Exec '"$INSTDIR\Arclight.exe"'
  ${EndIf}
SectionEnd

Section "Uninstall"
  !insertmacro StopExe "Arclight.exe" "$INSTDIR"
  ; Az automatikus indítás bejegyzése (a profilok megmaradnak az AppData mappában).
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "hu.arclight.app"
  Delete "$SMPROGRAMS\Arclight.lnk"
  Delete "$SMPROGRAMS\Arclight visszaállítás.lnk"
  Delete "$DESKTOP\Arclight.lnk"
  !include "${FILELIST}"
  Delete "$INSTDIR\Eltavolitas.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${KEY}"
  DeleteRegKey HKCU "Software\Arclight"
SectionEnd
