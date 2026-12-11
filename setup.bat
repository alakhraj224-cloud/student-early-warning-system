@echo off
setlocal
cd /d "%~dp0backend"

echo ==========================================
echo Student Early Warning System - Setup
echo ==========================================

where py >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python Launcher not found. Install Python 3.10 or newer.
    pause
    exit /b 1
)

if not exist ".venv\Scripts\python.exe" (
    echo Creating Python environment...
    py -3 -m venv .venv
    if errorlevel 1 goto failed
)

call .venv\Scripts\activate.bat
if errorlevel 1 goto failed

echo Installing backend dependencies...
python -m pip install --upgrade pip
if errorlevel 1 goto failed

pip install -r requirements.txt
if errorlevel 1 goto failed

if not exist ".env" (
    echo Creating private environment configuration...
    python -c "from pathlib import Path; import secrets; p=Path('.env.example'); s=p.read_text(encoding='utf-8-sig'); s=s.replace('replace-with-a-long-random-secret', secrets.token_urlsafe(48), 1).replace('replace-with-a-different-long-random-secret', secrets.token_urlsafe(48), 1); Path('.env').write_text(s, encoding='utf-8')"
    if errorlevel 1 goto failed
) else (
    echo Existing .env found. Keeping it unchanged.
)

echo Initializing database...
flask --app run.py init-db
if errorlevel 1 goto failed

echo Creating fictional demo accounts and records...
flask --app run.py seed-demo
if errorlevel 1 goto failed

echo.
echo ==========================================
echo Setup completed successfully!
echo Run start.bat to launch the application.
echo ==========================================
pause
exit /b 0

:failed
echo.
echo SETUP FAILED. Check the error messages above.
pause
exit /b 1
