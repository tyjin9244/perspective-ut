#!/bin/bash
# UT Agent - 포그라운드 실행 스크립트
# 백그라운드로 띄우려면 server_bg.sh 를 쓰세요.

cd "$(dirname "$0")"
echo "🚀 UT Agent를 시작합니다..."

# .env 없으면 예시에서 생성 (선택 사항)
if [ ! -f ".env" ] && [ -f ".env.example" ]; then
    cp ".env.example" ".env"
fi

# Python 확인
if ! command -v python3 &> /dev/null; then
    echo "❌ Python3이 설치되지 않았습니다."
    exit 1
fi

# 의존성 확인
if ! python3 -c "import flask" 2>/dev/null; then
    echo "📦 의존성을 설치 중입니다..."
    pip install -r requirements.txt
fi

echo ""
echo "🔑 인증: 로컬(macOS)은 Claude Code 로그인(터미널에서 \`claude\` 한 번)으로 Max 구독을 씁니다."
echo "         키체인이 없으면(서버·Windows) ANTHROPIC_API_KEY 환경변수를 설정하세요(크레딧 과금)."
echo "🌐 http://localhost:5000"
echo "🛑 중단: Ctrl+C"
echo ""

# 프로덕션 서버(gunicorn)가 있으면 그걸로, 없으면 개발용 Flask 서버로 실행
if python3 -c "import gunicorn" 2>/dev/null; then
    exec python3 -m gunicorn --workers 2 --timeout 600 --bind 127.0.0.1:5000 app:app
else
    exec python3 app.py
fi
