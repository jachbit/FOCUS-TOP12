@echo off
title F.O.C.U.S. TOP 12 - Backup
cd /d "%~dp0"

set TS=%date:~10,4%%date:~4,2%%date:~7,2%_%time:~0,2%%time:~3,2%%time:~6,2%
set TS=%TS: =0%

if not exist "backups" mkdir backups

echo.
echo ========================================
echo   F.O.C.U.S. TOP 12 - Backup
echo   Timestamp: %TS%
echo ========================================
echo.

REM Top 12 cheat sheet (2026-12-13): generator + its superseded-PDF helper
copy "generate_cheatsheet.py"                 "backups\generate_cheatsheet_%TS%.py"     >nul && echo   [OK] generate_cheatsheet.py
copy "generate_web_cheatsheet.py"             "backups\generate_web_cheatsheet_%TS%.py" >nul && echo   [OK] generate_web_cheatsheet.py
copy "pdf_superseded.py"                      "backups\pdf_superseded_%TS%.py"          >nul && echo   [OK] pdf_superseded.py
REM Plan / as-built notes for the Edge Scanner Top 12 window
copy "notes\FOCUS_PLAN_Top12_20261213.md"      "backups\FOCUS_PLAN_Top12_%TS%.md"        >nul && echo   [OK] notes\FOCUS_PLAN_Top12_20261213.md
copy "backup_all.bat"                         "backups\backup_all_%TS%.bat"             >nul && echo   [OK] backup_all.bat

REM GitHub Pages app (2026-12-13): the whole src\ folder + scripts\ + the files around it
xcopy "src" "backups\src_%TS%\" /E /I /Q /Y                                            >nul && echo   [OK] src\  ^(whole folder^)
xcopy "scripts" "backups\scripts_%TS%\" /E /I /Q /Y                                    >nul && echo   [OK] scripts\  ^(tests + fixture^)
copy "public\board.json"                      "backups\board_%TS%.json"                 >nul && echo   [OK] public\board.json
copy "cf-worker-top12.js"                     "backups\cf-worker-top12_%TS%.js"         >nul && echo   [OK] cf-worker-top12.js
copy "vite.config.ts"                         "backups\vite.config_%TS%.ts"             >nul && echo   [OK] vite.config.ts
copy "index.html"                             "backups\index_%TS%.html"                 >nul && echo   [OK] index.html
copy "package.json"                           "backups\package_%TS%.json"               >nul && echo   [OK] package.json
copy "README.md"                              "backups\README_%TS%.md"                  >nul && echo   [OK] README.md
copy "CLAUDE.md"                              "backups\CLAUDE_%TS%.md"                  >nul && echo   [OK] CLAUDE.md
copy "start.bat"                              "backups\start_%TS%.bat"                  >nul && echo   [OK] start.bat

echo.
echo   Backup complete -- saved to backups\
echo   (The Edge Scanner Top 12 window code lives in edge-scanner and is backed up by edge-scanner\backup_all.bat.
echo    Cheat sheet PDFs are timestamped and never overwritten, so they need no copy here.)
echo.
pause
