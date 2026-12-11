@echo off
setlocal
cd /d "%~dp0"

if not exist "backend\.venv\Scripts\python.exe" (
    echo ERROR: Backend environment not found.
    echo Please run setup.bat first.
    pause
    exit /b 1
)

if not exist "backend\.env" (
    echo ERROR: Backend .env not found.
    echo Please run setup.bat first.
    pause
    exit /b 1
)

echo Starting Student Early Warning System...

start "Student EWS Backend" /D "%~dp0backend" cmd /k "call .venv\Scripts\activate.bat && python run.py"

timeout /t 3 /nobreak >nul

start "Student EWS Frontend" /D "%~dp0frontend\student-early-warning" cmd /k "py -3 -m http.server 8000"

echo.
echo Backend:  http://127.0.0.1:5000
echo Frontend: http://127.0.0.1:8000
echo.
echo Keep both terminal windows open while using the application.
