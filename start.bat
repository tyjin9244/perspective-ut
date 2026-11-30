@echo off
REM UT Agent - 시작 스크립트 (Windows)

echo 🚀 UT Agent를 시작합니다...
echo.

REM .env 없으면 예시에서 생성
if not exist ".env" (
    if exist ".env.example" copy .env.example .env >nul
)

REM Windows에는 macOS 키체인이 없어 Claude Code 구독을 쓸 수 없습니다.
REM .env 또는 환경변수에 ANTHROPIC_API_KEY 를 설정하세요 (크레딧 과금).
findstr /C:"ANTHROPIC_API_KEY=sk-" ".env" >nul 2>&1
if errorlevel 1 (
    echo ⚠️  ANTHROPIC_API_KEY가 설정되지 않았습니다. Windows에서는 API 키가 필요합니다.
    echo     .env 파일에 ANTHROPIC_API_KEY=sk-ant-... 형태로 입력하세요.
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
