@echo off
cd /d %~dp0
echo Starting eParchi...
docker compose up -d --build
echo.
echo eParchi is running:
echo   App        http://localhost:8080
echo   Kafka UI   http://localhost:8081
echo   API docs   http://localhost:8000/docs
echo   Airflow    http://localhost:8082  (admin / admin123)
pause
