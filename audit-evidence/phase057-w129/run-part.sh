#!/usr/bin/env bash
# W-129 DB sweep part runner — runs one part from parts.json, saves its log.
# Usage: run-part.sh <part-name>  (run from anywhere; cd's to apps/api)
set -u
PART="$1"
ROOT="/home/z/ERP_Sys_work"
EVID="$ROOT/audit-evidence/phase057-w129"
export PATH="$HOME/.local/bin:$PATH"
cd "$ROOT/apps/api" || exit 2

FILES=$(python3 -c "
import json
with open('$EVID/parts.json') as f:
    parts = json.load(f)
print(' '.join(parts['$PART']))
")

echo "Running $PART: $FILES" >&2
if pnpm test:db $FILES > "$EVID/db-$PART.log" 2>&1; then
  echo "EXIT=0" >> "$EVID/db-$PART.log"
  grep -E "Test Files|Tests " "$EVID/db-$PART.log" | tail -2
else
  echo "EXIT=1" >> "$EVID/db-$PART.log"
  echo "PART $PART FAILED" >&2
  grep -E "Test Files|Tests |FAIL" "$EVID/db-$PART.log" | tail -6
  exit 1
fi
