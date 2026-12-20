@echo off
cd /d %~dp0
echo Loading 100,000 synthetic visits through the pipeline...
docker compose run --rm backend python -u generate.py 100000
echo.
echo Building daily statistics for the whole year (Airflow does this every night after today)...
docker compose run --rm backend python -u stats.py --rebuild
pause
