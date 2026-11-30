#!/bin/bash

# UT 예측 모델 - 백그라운드 서버 중지 스크립트

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_FILE="$PROJECT_DIR/.server.pid"

if [ ! -f "$PID_FILE" ]; then
    echo "⚠️  서버가 실행 중이지 않습니다"
    exit 0
fi

PID=$(cat "$PID_FILE")

if ! ps -p "$PID" > /dev/null 2>&1; then
    echo "⚠️  서버가 실행 중이지 않습니다 (PID: $PID)"
    rm -f "$PID_FILE"
    exit 0
fi

kill $PID
echo "🛑 서버 중지됨 (PID: $PID)"
rm -f "$PID_FILE"
