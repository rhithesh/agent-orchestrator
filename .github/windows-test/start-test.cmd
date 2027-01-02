@echo off
setlocal
set "USERPROFILE=%~dp0test-data"
for %%D in (Downloads Desktop Documents Pictures AppData\Roaming AppData\Local) do if not exist "%USERPROFILE%\%%D" mkdir "%USERPROFILE%\%%D"
set "AO_DATA_DIR="
set "AO_RUN_FILE="
set "AO_SESSION_ID="
set "AO_PORT=3977"
start "" "%~dp0app\agent-orchestrator.exe"
