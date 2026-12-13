@echo off
title F.O.C.U.S. TOP 12
cd /d "%~dp0"

echo.
echo ========================================
echo   F.O.C.U.S. TOP 12  (port 8144)
echo   Jachbit 2026
echo ========================================
echo.

if not exist "node_modules" (
    echo  Installing packages ^(first run only^)...
    call npm install --no-audit --no-fund
    echo.
)

echo  Local copy: http://localhost:8144  - Yahoo / Nasdaq data through the local dev proxy, no credentials.
echo  The group uses the GitHub Pages copy: https://jachbit.github.io/FOCUS-TOP12/
echo  After changing src\, run:  npm run build   (docs\ is what GitHub Pages serves)
echo  Press Ctrl+C to stop.
echo.
start /b cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:8144"
call npm run dev
pause
