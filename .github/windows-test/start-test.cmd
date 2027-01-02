@echo off
setlocal
set "USERPROFILE=%~dp0test-data"
if not exist "%USERPROFILE%" mkdir "%USERPROFILE%"
set "AO_DATA_DIR="
set "AO_RUN_FILE="
set "AO_SESSION_ID="
set "AO_PORT=3977"
start "" "%~dp0app\agent-orchestrator.exe"
