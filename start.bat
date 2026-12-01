@echo off
REM UT Agent - start script (Windows)

echo Starting UT Agent...
echo.

REM Create .env from the example if missing
if not exist ".env" (
    if exist ".env.example" copy .env.example .env >nul
)

REM Set GEMINI_API_KEY in .env.local.
findstr /C:"GEMINI_API_KEY=" ".env.local" >nul 2>&1
if errorlevel 1 (
    echo GEMINI_API_KEY is not set. Add GEMINI_API_KEY=... to .env.local.
)

REM Check for Python
python --version >nul 2>&1
if errorlevel 1 (
    echo Python is not installed.
    pause
    exit /b 1
)

REM Check dependencies
python -c "import flask" >nul 2>&1
if errorlevel 1 (
    echo Installing dependencies...
    pip install -r requirements.txt
)

echo.
echo Open http://localhost:5000 in your browser
echo To stop: Ctrl+C
echo.

python app.py
pause
