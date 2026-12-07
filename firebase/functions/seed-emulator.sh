#!/usr/bin/env bash
# Seeds the emulator export in ./data with a community full of users, templates
# and events, then writes the result back to ./data so the next
# ./emulators-start.sh picks it up.
#
# Steps:
#   1. back up ./data to ./data.bak-<timestamp>
#   2. start firestore + auth + database emulators from ./data (no functions,
#      so no triggers or emails fire while seeding)
#   3. run scripts/seed-emulator
#   4. export the emulators back into ./data and stop them
#
# Requires Node 22 and the firebase CLI on PATH. Stop any running emulators
# first (./emulators-stop.sh).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
DATA_DIR="$SCRIPT_DIR/data"
SEED_DIR="$SCRIPT_DIR/scripts/seed-emulator"

CLIENT_ENV="$REPO_ROOT/client/.env"
PROJECT_ID=$(grep -m1 '^FIREBASE_PROJECT_ID=' "$CLIENT_ENV" | sed "s/^FIREBASE_PROJECT_ID=//;s/['\"]//g" || true)
if [[ -z "$PROJECT_ID" ]]; then
  echo "ERROR: FIREBASE_PROJECT_ID is not set in $CLIENT_ENV" >&2
  exit 1
fi

if lsof -nP -iTCP:8080 -iTCP:9099 -iTCP:4400 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Emulator ports are in use. Run ./emulators-stop.sh first." >&2
  exit 1
fi

IMPORT_ARGS=()
if [[ -d "$DATA_DIR" ]]; then
  BACKUP="$SCRIPT_DIR/data.bak-$(date +%Y%m%d-%H%M%S)"
  cp -R "$DATA_DIR" "$BACKUP"
  echo "Backed up existing export to $BACKUP"
  IMPORT_ARGS=("--import=$DATA_DIR")
else
  echo "No existing export at $DATA_DIR; starting from empty emulators."
fi

export FIRESTORE_EMULATOR_HOST=localhost:8080
export FIREBASE_AUTH_EMULATOR_HOST=localhost:9099
export GCLOUD_PROJECT="$PROJECT_ID"

LOG="$SCRIPT_DIR/seed-emulator.log"
(
  cd "$REPO_ROOT"
  firebase emulators:start \
    --only firestore,auth,database \
    --project "$PROJECT_ID" \
    ${IMPORT_ARGS[@]+"${IMPORT_ARGS[@]}"} \
    >"$LOG" 2>&1
) &
EMULATOR_PID=$!

cleanup() {
  # The CLI spawns the Firestore (Java) and Auth processes as children that
  # do not stop on a signal to the wrapper, so stop everything by port.
  "$SCRIPT_DIR/emulators-stop.sh" >/dev/null 2>&1 || true
  wait "$EMULATOR_PID" 2>/dev/null || true
}
trap cleanup EXIT

echo "Waiting for emulators (log: $LOG)..."
for _ in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:4400/emulators" >/dev/null 2>&1; then
    break
  fi
  if ! kill -0 "$EMULATOR_PID" 2>/dev/null; then
    echo "Emulators exited early. See $LOG" >&2
    exit 1
  fi
  sleep 1
done

(
  cd "$SEED_DIR"
  if [[ ! -d node_modules ]]; then
    npm install
  fi
  npm start
)

echo "Exporting emulator state to $DATA_DIR"
(
  cd "$REPO_ROOT"
  firebase emulators:export "$DATA_DIR" --project "$PROJECT_ID" --force
)

echo "Done. Start the emulators as usual with ./emulators-start.sh"
