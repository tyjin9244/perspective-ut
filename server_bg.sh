#!/bin/bash

# UT Agent - start the server in the background
# Run once; it keeps running in the background

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_FILE="$PROJECT_DIR/.server.pid"
LOG_FILE="$PROJECT_DIR/server.log"

# Is the server already running?
if [ -f "$PID_FILE" ]; then
    PID=$(cat "$PID_FILE")
    if ps -p "$PID" > /dev/null 2>&1; then
        echo "✅ The server is already running (PID: $PID)"
        echo "🌐 Open http://localhost:5000"
        exit 0
    fi
fi

# Check for .env
if [ ! -f "$PROJECT_DIR/.env" ]; then
    echo "❌ No .env file found"
    cp "$PROJECT_DIR/.env.example" "$PROJECT_DIR/.env"
    echo "⚠️  Set GEMINI_API_KEY in .env.local"
    exit 1
fi

# Start the server in the background
cd "$PROJECT_DIR"
echo "🚀 Starting the server in the background..."
# Use the production server (gunicorn) if installed, otherwise the Flask dev server.
# gunicorn has no debug reloader, which also avoids problems from re-injected environment variables.
if python3 -c "import gunicorn" > /dev/null 2>&1; then
    echo "🛡️  Running with gunicorn (production)"
    nohup python3 -m gunicorn --workers 2 --timeout 600 --bind 127.0.0.1:5000 app:app > "$LOG_FILE" 2>&1 &
else
    echo "🧪 gunicorn not found → running the Flask dev server (pip install -r requirements.txt recommended)"
    nohup python3 app.py > "$LOG_FILE" 2>&1 &
fi
NEW_PID=$!

echo $NEW_PID > "$PID_FILE"
echo "✅ Server started (PID: $NEW_PID)"
echo "🌐 Open http://localhost:5000"
echo "📋 Log: $LOG_FILE"
echo "🛑 To stop: kill $NEW_PID (or ./stop_server.sh)"

# Wait a second, then open the browser
sleep 1
open http://localhost:5000 2>/dev/null || echo "💡 Open http://localhost:5000 in your browser"
