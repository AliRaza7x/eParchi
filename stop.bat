@echo off
cd /d %~dp0
echo Stopping eParchi (your data is kept)...
docker compose down
pause
