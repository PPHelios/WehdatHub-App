@echo off
setlocal

rem Optional overrides (prefer setting these in your environment rather than editing this file):
if "%UPLOAD_KEYSTORE%"=="" (
  echo ERROR: UPLOAD_KEYSTORE is not set. Point it to your release upload keystore .jks file.
  exit /b 1
)
if not exist "%UPLOAD_KEYSTORE%" (
  echo ERROR: Keystore file not found: "%UPLOAD_KEYSTORE%"
  exit /b 1
)
if "%UPLOAD_KEY_ALIAS%"=="" set "UPLOAD_KEY_ALIAS=upload"

rem Version code: computed from .versioncode and saved only after a successful build.
set /a VC=0
if exist "%~dp0.versioncode" set /p VC=<"%~dp0.versioncode"
set /a VC=VC+1
set "VERSION_CODE=%VC%"
set "VERSION_NAME=1.0.%VC%"

if "%UPLOAD_STORE_PASSWORD%"=="" (
  for /f "usebackq delims=" %%P in (`powershell -NoProfile -Command "$s = Read-Host 'Keystore password' -AsSecureString; $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s); try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }"`) do set "UPLOAD_STORE_PASSWORD=%%P"
)
if "%UPLOAD_STORE_PASSWORD%"=="" (
  echo ERROR: Keystore password is required.
  exit /b 1
)
if "%UPLOAD_KEY_PASSWORD%"=="" set "UPLOAD_KEY_PASSWORD=%UPLOAD_STORE_PASSWORD%"

echo Building versionCode %VERSION_CODE% ...
cd /d "%~dp0"
set "CONFIG_BACKUP=%TEMP%\wehdathub-config-%RANDOM%-%RANDOM%.ts.orig"
rem Stamp the version shown in More (same as the GitHub release workflow). Original is restored after the build.
copy /y apps\mobile\src\config.ts "%CONFIG_BACKUP%" >nul || goto :fail
powershell -NoProfile -Command "$f='apps\mobile\src\config.ts'; (Get-Content $f) -replace '^export const APP_VERSION = .*',\"export const APP_VERSION = '%VERSION_NAME%';\" -replace '^export const APP_BUILD = .*',\"export const APP_BUILD = '%VERSION_CODE%';\" | Set-Content $f" || goto :fail
call pnpm install --frozen-lockfile || goto :fail
cd apps\mobile\android
call gradlew.bat bundleRelease || goto :fail
cd /d "%~dp0"
copy /y "%CONFIG_BACKUP%" apps\mobile\src\config.ts >nul
del /q "%CONFIG_BACKUP%" >nul 2>&1
echo %VC%>"%~dp0.versioncode"

set "UPLOAD_STORE_PASSWORD="
set "UPLOAD_KEY_PASSWORD="
echo.
echo DONE: %~dp0apps\mobile\android\app\build\outputs\bundle\release\app-release.aab
pause
exit /b 0

:fail
cd /d "%~dp0"
if defined CONFIG_BACKUP if exist "%CONFIG_BACKUP%" (
  copy /y "%CONFIG_BACKUP%" apps\mobile\src\config.ts >nul
  del /q "%CONFIG_BACKUP%" >nul 2>&1
)
set "UPLOAD_STORE_PASSWORD="
set "UPLOAD_KEY_PASSWORD="
echo BUILD FAILED
pause
exit /b 1
