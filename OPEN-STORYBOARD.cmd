@echo off
setlocal
cd /d "%~dp0"
"runtime\node.exe" --no-warnings "run.cjs"
if errorlevel 1 pause
