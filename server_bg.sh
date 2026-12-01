#!/bin/bash

# UT 예측 모델 - 백그라운드 서버 실행 스크립트
# 한 번 실행하면 계속 백그라운드에서 돌아감

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_FILE="$PROJECT_DIR/.server.pid"
LOG_FILE="$PROJECT_DIR/server.log"

# 이미 서버가 띄워져 있는지 확인
if [ -f "$PID_FILE" ]; then
    PID=$(cat "$PID_FILE")
    if ps -p "$PID" > /dev/null 2>&1; then
        echo "✅ 서버가 이미 실행 중입니다 (PID: $PID)"
        echo "🌐 http://localhost:5000 에 접속하세요"
        exit 0
    fi
fi

# .env 체크
if [ ! -f "$PROJECT_DIR/.env" ]; then
    echo "❌ .env 파일이 없습니다"
    cp "$PROJECT_DIR/.env.example" "$PROJECT_DIR/.env"
    echo "⚠️  .env.local 에 GEMINI_API_KEY를 설정해주세요!"
    exit 1
fi

# 백그라운드에서 서버 시작
cd "$PROJECT_DIR"
echo "🚀 서버를 백그라운드에서 시작합니다..."
# 프로덕션 서버(gunicorn)가 있으면 그걸로, 없으면 개발용 Flask 서버로 실행한다.
# gunicorn은 디버그 리로더가 없어 환경변수 주입(과금 키)으로 인한 문제도 피할 수 있다.
if python3 -c "import gunicorn" > /dev/null 2>&1; then
    echo "🛡️  gunicorn(프로덕션)으로 실행"
    nohup python3 -m gunicorn --workers 2 --timeout 600 --bind 127.0.0.1:5000 app:app > "$LOG_FILE" 2>&1 &
else
    echo "🧪 gunicorn 없음 → 개발용 Flask 서버로 실행 (pip install -r requirements.txt 권장)"
    nohup python3 app.py > "$LOG_FILE" 2>&1 &
fi
NEW_PID=$!

echo $NEW_PID > "$PID_FILE"
echo "✅ 서버 시작됨 (PID: $NEW_PID)"
echo "🌐 http://localhost:5000 에 접속하세요"
echo "📋 로그: $LOG_FILE"
echo "🛑 서버 중지: kill $NEW_PID (또는 stop_server.sh)"

# 1초 대기 후 브라우저 자동 열기
sleep 1
open http://localhost:5000 2>/dev/null || echo "💡 수동으로 http://localhost:5000 을 브라우저에서 열어주세요"
