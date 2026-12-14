@echo off
cd /d "%~dp0frontend"
if not exist "node_modules" (
    echo Installing frontend npm packages...
    call npm install
)
echo Starting InfraTrack React + Vite frontend on http://localhost:5173 ...
call npm run dev
pause
