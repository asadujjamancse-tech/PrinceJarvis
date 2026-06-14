#!/bin/bash
# ============================================
# Prince Jarvis — Start Script
# ============================================

set -e
cd "$(dirname "$0")"

echo ""
echo "  ⚡  PRINCE JARVIS  ⚡"
echo "  Personal AI Operating System"
echo "  ─────────────────────────────"
echo ""

# ── .env.local check ──────────────────────────────────────────────────────────

ENV_FILE="apps/web/.env.local"

if [ ! -f "$ENV_FILE" ]; then
  echo "  ✗  $ENV_FILE not found."
  echo ""
  echo "  Create it:"
  echo "    cp .env.example apps/web/.env.local"
  echo ""
  echo "  Then set ANTHROPIC_API_KEY and AUTH_SECRET."
  exit 1
fi

set -a; source "$ENV_FILE"; set +a

# ── Dependency warnings ───────────────────────────────────────────────────────

if [ -z "$ANTHROPIC_API_KEY" ]; then
  echo "  ⚠️  ANTHROPIC_API_KEY not set — AI features will not work."
  echo "  → Edit $ENV_FILE and add your key."
  echo ""
fi

# ── Voice server (optional) ───────────────────────────────────────────────────

VOICE_DIR="apps/voice-server"
VOICE_ENV="$VOICE_DIR/.env"
VOICE_PID=""

if command -v python3 &>/dev/null && [ -f "$VOICE_DIR/requirements.txt" ]; then
  # Source voice-server env if present
  [ -f "$VOICE_ENV" ] && set -a && source "$VOICE_ENV" && set +a

  if python3 -c "import faster_whisper, fastapi" 2>/dev/null; then
    echo "  Starting voice server on :8765 …"
    cd "$VOICE_DIR"
    python3 main.py &
    VOICE_PID=$!
    cd - > /dev/null
  else
    echo "  ℹ️  Voice server deps not installed — skipping."
    echo "     cd apps/voice-server && pip install -r requirements.txt"
    echo ""
  fi
else
  echo "  ℹ️  Voice server not started (python3 or requirements.txt missing)."
  echo ""
fi

# ── Cleanup on exit ───────────────────────────────────────────────────────────

cleanup() {
  if [ -n "$VOICE_PID" ]; then
    echo ""
    echo "  Stopping voice server …"
    kill "$VOICE_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

# ── Start web app ─────────────────────────────────────────────────────────────

echo "  Starting on http://localhost:3000"
echo "  Press Ctrl+C to stop"
echo ""

cd apps/web && npm run dev
