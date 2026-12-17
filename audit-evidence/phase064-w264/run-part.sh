#!/usr/bin/env bash
# W-264 DB sweep part runner (HARDENED — v2, the W-170 precedent verbatim, the
# W-189 v2 shape — adapted to the phase064-w264 envelope and THIS tree) —
# runs one part from parts.json, saves its log, and derives the verdict from
# the PARSED VITEST SUMMARY, never from the process exit code alone.
#
# THE DISCLOSED EXIT-CODE PATHOLOGY (the W-170 honest infra catch, standing
# since): on THIS container class (Node 24.x + the embedded-PG global
# teardown), vitest 3.2.7 under vitest.db.config.ts exits 0 even with failed
# tests or a failed globalSetup (reproduced at W-170; the minimal config
# without the embedded-PG teardown exits 1 correctly — the interaction of
# the DB-config teardown and Node's exit path). The W-149 discipline trusted
# the exit code; this sweep hardens the verdict: the runner parses the
# summary lines ("Test Files ... failed ..." / "Tests ... failed ..." /
# "Unhandled Error") and fails the part on any failure token, PLUS the exit
# code when nonzero.
#
# THE W-264 ADAPTATION (disclosed, every diff vs the W-226 runner): ONLY the
# EVID path changed (phase062-w226 → phase064-w264 — the envelope this sweep
# writes its 56-part logs into). NOTHING else differs — the verdict law, the
# skip floor, the summary parse all verbatim from the W-226 runner (whose own
# W-205 adaptation changed only ROOT/EVID before it).
set -u
PART="$1"
ROOT="/home/z/ERP_Sys"
EVID="$ROOT/audit-evidence/phase064-w264"
export PATH="$HOME/.local/bin:$PATH"
cd "$ROOT/apps/api" || exit 2

FILES=$(python3 -c "
import json
with open('$EVID/parts.json') as f:
    parts = json.load(f)
print(' '.join(parts['$PART']))
")

echo "Running $PART: $FILES" >&2
EXIT_CODE=0
pnpm test:db $FILES > "$EVID/db-$PART.log" 2>&1 || EXIT_CODE=$?

# The parsed-summary verdict (the hardened floor): any failure token fails.
SUMMARY_FAIL=0
if grep -qE "^[[:space:]]*Test Files[[:space:]]+[^0-9]*[1-9][0-9]*[[:space:]]+failed" "$EVID/db-$PART.log"; then SUMMARY_FAIL=1; fi
if grep -qE "^[[:space:]]*Tests[[:space:]]+[^0-9]*[1-9][0-9]*[[:space:]]+failed" "$EVID/db-$PART.log"; then SUMMARY_FAIL=1; fi
if grep -q "Unhandled Error" "$EVID/db-$PART.log"; then SUMMARY_FAIL=1; fi
# The skip floor: a part whose tests SKIPPED (not passed) is not green either —
# the standing counts are all-pass; skips mean the environment degraded the run.
if grep -qE "^[[:space:]]*Tests[[:space:]]+[^0-9]*[1-9][0-9]*[[:space:]]+skipped" "$EVID/db-$PART.log"; then SUMMARY_FAIL=2; fi

if [ "$EXIT_CODE" -eq 0 ] && [ "$SUMMARY_FAIL" -eq 0 ]; then
  echo "EXIT=0 VERDICT=GREEN(exit=$EXIT_CODE summary=$SUMMARY_FAIL)" >> "$EVID/db-$PART.log"
  grep -E "Test Files|Tests " "$EVID/db-$PART.log" | tail -2
else
  echo "EXIT=$EXIT_CODE VERDICT=RED(exit=$EXIT_CODE summary=$SUMMARY_FAIL)" >> "$EVID/db-$PART.log"
  echo "PART $PART FAILED (exit=$EXIT_CODE summary=$SUMMARY_FAIL)" >&2
  grep -E "Test Files|Tests |FAIL" "$EVID/db-$PART.log" | tail -6
  exit 1
fi
