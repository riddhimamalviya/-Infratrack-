@echo off
cd /d "%~dp0backend"
if not exist ".env" (
    copy ".env.example" ".env" >nul
    echo Created backend\.env from .env.example. Please verify DATABASE_URL and GEMINI_API_KEY in backend\.env.
)
echo Initializing database and starting InfraTrack FastAPI backend on http://localhost:8000 ...
".venv\Scripts\python.exe" -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
pause
