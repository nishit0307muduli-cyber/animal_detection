@echo off
title RailVision AI — Backend Server
echo ================================================
echo   RailVision AI - Autonomous Railway Safety Platform
echo   Starting FastAPI Server on http://localhost:8000
echo ================================================
echo.

if exist ".venv\Scripts\activate.bat" (
    call .venv\Scripts\activate.bat
) else if exist "venv\Scripts\activate.bat" (
    call venv\Scripts\activate.bat
)

cd backend
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
pause
