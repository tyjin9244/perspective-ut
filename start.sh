#!/bin/bash
# PERSPECTIVE / UT Agent — run locally.  Opens on http://localhost:5001
cd "$(dirname "$0")"
PORT="${PORT:-5001}"

# Always use the project's own virtualenv (the system python3 has no `anthropic`).
if [ ! -x ".venv/bin/python" ]; then
  echo "📦 Creating .venv and installing dependencies…"
  python3 -m venv .venv || { echo "❌ Couldn't create a virtualenv."; exit 1; }
fi
if ! .venv/bin/python -c "import anthropic, flask" 2>/dev/null; then
  .venv/bin/pip install -q -r requirements.txt || exit 1
fi

if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "⚠️  Port $PORT is already in use. If it's PERSPECTIVE, just open http://localhost:$PORT"
  echo "   Otherwise run: PORT=5002 ./start.sh"
  exit 1
fi

echo "🔑 Auth: macOS uses your Claude Code login (run \`claude\` once). Elsewhere set ANTHROPIC_API_KEY."
echo "🌐 http://localhost:$PORT    🛑 Ctrl+C to stop"
PORT="$PORT" exec .venv/bin/python app.py
