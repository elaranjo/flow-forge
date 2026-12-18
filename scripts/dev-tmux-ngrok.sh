#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SESSION_NAME="${1:-flowforge-dev}"
API_PORT="${API_PORT:-3006}"
NGROK_BIN="${NGROK_BIN:-ngrok}"
API_ENV_FILE="${API_ENV_FILE:-$ROOT_DIR/apps/api/.env}"
NGROK_API_URL="${NGROK_API_URL:-http://127.0.0.1:4040/api/tunnels}"
NGROK_POLL_RETRIES="${NGROK_POLL_RETRIES:-30}"
NGROK_POLL_INTERVAL="${NGROK_POLL_INTERVAL:-1}"

require_command() {
  local command_name="$1"

  if ! command -v "$command_name" >/dev/null 2>&1; then
    echo "Missing required command: $command_name" >&2
    exit 1
  fi
}

upsert_env_var() {
  local file_path="$1"
  local key="$2"
  local value="$3"
  local escaped_value

  escaped_value="$(printf '%s' "$value" | sed 's/[\/&]/\\&/g')"

  if grep -q "^${key}=" "$file_path"; then
    sed -i.bak "s/^${key}=.*/${key}=${escaped_value}/" "$file_path"
  else
    printf '\n%s=%s\n' "$key" "$value" >>"$file_path"
  fi
}

fetch_ngrok_url() {
  local tunnels_json
  local public_url

  tunnels_json="$(curl -fsS "$NGROK_API_URL")"
  public_url="$(
    printf '%s' "$tunnels_json" | node -e "
      const fs = require('fs');
      const data = JSON.parse(fs.readFileSync(0, 'utf8'));
      const tunnel = (data.tunnels || []).find((entry) => entry.public_url && entry.proto === 'https')
        || (data.tunnels || []).find((entry) => entry.public_url);
      if (!tunnel || !tunnel.public_url || !/^https?:\/\//.test(tunnel.public_url)) process.exit(1);
      process.stdout.write(tunnel.public_url);
    "
  )"

  if [ -z "$public_url" ]; then
    return 1
  fi

  printf '%s' "$public_url"
}

wait_for_ngrok_url() {
  local attempt
  local public_url=""

  for attempt in $(seq 1 "$NGROK_POLL_RETRIES"); do
    if public_url="$(fetch_ngrok_url 2>/dev/null)"; then
      printf '%s' "$public_url"
      return 0
    fi

    sleep "$NGROK_POLL_INTERVAL"
  done

  return 1
}

require_command tmux
require_command curl
require_command node
require_command "$NGROK_BIN"

mkdir -p "$(dirname "$API_ENV_FILE")"
touch "$API_ENV_FILE"

if tmux has-session -t "$SESSION_NAME" 2>/dev/null; then
  echo "tmux session '$SESSION_NAME' already exists. Recreating it."
  tmux kill-session -t "$SESSION_NAME"
fi

tmux new-session -d -s "$SESSION_NAME" -c "$ROOT_DIR"
WINDOW_ID="$(tmux display-message -p -t "$SESSION_NAME:" '#{window_id}')"
tmux rename-window -t "$WINDOW_ID" "dev"

top_left="$(tmux display-message -p -t "$WINDOW_ID" '#{pane_id}')"
bottom_left="$(tmux split-window -v -f -P -F '#{pane_id}' -t "$top_left" -c "$ROOT_DIR")"
top_right="$(tmux split-window -h -P -F '#{pane_id}' -t "$top_left" -c "$ROOT_DIR")"
bottom_middle="$(tmux split-window -h -P -F '#{pane_id}' -t "$bottom_left" -c "$ROOT_DIR")"
bottom_right="$(tmux split-window -h -P -F '#{pane_id}' -t "$bottom_middle" -c "$ROOT_DIR")"

# Balance the two-pane top row and the three-pane bottom row.
tmux resize-pane -t "$top_left" -x 50%
tmux resize-pane -t "$bottom_left" -x 34%
tmux resize-pane -t "$bottom_middle" -x 34%

tmux send-keys -t "$top_left" "clear" C-m
tmux send-keys -t "$top_right" "clear" C-m
tmux send-keys -t "$bottom_left" "clear && $NGROK_BIN http $API_PORT" C-m
tmux send-keys -t "$bottom_middle" "clear && pnpm dev:api" C-m
tmux send-keys -t "$bottom_right" "clear && pnpm dev:web" C-m
tmux select-pane -t "$top_left"

if ! NGROK_URL="$(wait_for_ngrok_url)"; then
  echo "Failed to detect ngrok forwarding URL from $NGROK_API_URL" >&2
  echo "The tmux session was created, but apps/api/.env was not updated." >&2
  exit 1
fi

upsert_env_var "$API_ENV_FILE" "TELEGRAM_HOOK_URL" "$NGROK_URL"
upsert_env_var "$API_ENV_FILE" "API_URL" "$NGROK_URL"
rm -f "${API_ENV_FILE}.bak"

echo "tmux session created: $SESSION_NAME"
echo "ngrok forwarding URL: $NGROK_URL"
echo "Updated $API_ENV_FILE:"
echo "  TELEGRAM_HOOK_URL=$NGROK_URL"
echo "  API_URL=$NGROK_URL"
echo
echo "Attach with:"
echo "  tmux attach -t $SESSION_NAME"

if [ -n "${TMUX:-}" ]; then
  exec tmux switch-client -t "$SESSION_NAME"
else
  exec tmux attach -t "$SESSION_NAME"
fi
