
@echo off
title PhetoNex Development Servers

echo Starting FastAPI Backend...
start "PhetoNex Backend" cmd /k "cd /d "%~dp0backend" && uvicorn app.main:app --reload --port 8000"

echo Starting React Frontend...
start "PhetoNex Frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo.
echo Both servers are starting!
echo Backend:  http://localhost:8000
echo Frontend: http://localhost:5173
