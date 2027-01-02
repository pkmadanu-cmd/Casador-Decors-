@echo off
setlocal
cd /d "%~dp0"
title CASADOR DECORS - Workspaces
echo Starting CASADOR DECORS Workspaces on this computer...
where py >nul 2>nul
if not errorlevel 1 (
  start "CASADOR Local Server" /D "%~dp0" cmd /k "py -m http.server 8000 --bind 127.0.0.1"
  goto open
)
where python >nul 2>nul
if not errorlevel 1 (
  start "CASADOR Local Server" /D "%~dp0" cmd /k "python -m http.server 8000 --bind 127.0.0.1"
  goto open
)
echo Python 3 is required. Install it from https://www.python.org/downloads/windows/
echo Make sure "Add Python to PATH" is selected.
pause
exit /b
:open
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:8000/portals.html"
echo Keep the server window open while you use the app.
endlocal
