#!/bin/bash

# UT Agent - stop the background server

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_FILE="$PROJECT_DIR/.server.pid"

if [ ! -f "$PID_FILE" ]; then
    echo "⚠️  The server is not running"
    exit 0
fi

PID=$(cat "$PID_FILE")

if ! ps -p "$PID" > /dev/null 2>&1; then
    echo "⚠️  The server is not running (PID: $PID)"
    rm -f "$PID_FILE"
    exit 0
fi

kill $PID
echo "🛑 Server stopped (PID: $PID)"
rm -f "$PID_FILE"
