@echo off
setlocal
cd /d "c:\Users\brent\Desktop\repos\Imagedit"
set "IMAGEDIT_PORT=47831"

if /I "%~1"=="--web" goto :RUN_WEB
if /I "%~1"=="--dev" goto :RUN_DEV

:: Default: Launch standalone Electron desktop app (uses zero network ports!)
if not exist "dist\index.html" (
    call npm run build
)
if not exist "dist-electron\main.cjs" (
    call npm run build:electron
)

start "" "c:\Users\brent\Desktop\repos\Imagedit\node_modules\electron\dist\electron.exe" "."
exit /b 0

:RUN_DEV
:: Hot-reload Electron + Vite dev mode on non-standard port 47831
call npm run dev
exit /b 0

:RUN_WEB
:: Standalone browser mode on non-standard port 47831
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:%IMAGEDIT_PORT%"
call npx vite --port %IMAGEDIT_PORT%
exit /b 0
