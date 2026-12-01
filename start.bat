@echo off
REM UT Agent - 시작 스크립트 (Windows)

echo 🚀 UT Agent를 시작합니다...
echo.

REM .env 없으면 예시에서 생성
if not exist ".env" (
    if exist ".env.example" copy .env.example .env >nul
)

REM .env.local 에 GEMINI_API_KEY 를 설정하세요.
findstr /C:"GEMINI_API_KEY=" ".env.local" >nul 2>&1
if errorlevel 1 (
    echo ⚠️  GEMINI_API_KEY가 설정되지 않았습니다. .env.local 에 GEMINI_API_KEY=... 를 입력하세요.
)

REM Python 확인
python --version >nul 2>&1
if errorlevel 1 (
    echo ❌ Python이 설치되지 않았습니다.
    pause
    exit /b 1
)

REM 의존성 확인
python -c "import flask" >nul 2>&1
if errorlevel 1 (
    echo 📦 의존성을 설치 중입니다...
    pip install -r requirements.txt
)

echo.
echo 🌐 브라우저에서 http://localhost:5000 을 열어주세요
echo 🛑 중단하려면: Ctrl+C
echo.

python app.py
pause
