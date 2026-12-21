#!/usr/bin/env bash
# W-331 DB sweep part runner (HARDENED — the W-170 precedent verbatim, the
# W-282/W-298/W-315 shape unchanged) — runs one part from parts.json, saves its
# log, and derives the verdict from the PARSED VITEST SUMMARY, never from the
# process exit code alone.
#
# THE DISCLOSED EXIT-CODE PATHOLOGY (the W-170 honest infra catch, standing
# since): on THIS container class (Node 24.x + the embedded-PG global
# teardown), vitest 3.2.7 under vitest.db.config.ts exits 0 even with failed
# tests or a failed globalSetup (reproduced at W-170; the minimal config
# without the embedded-PG teardown exits 1 correctly — the interaction of
# the DB-config teardown and Node's exit path). The verdict law: the runner
# parses the summary lines ("Test Files ... failed ..." / "Tests ... failed
# ..." / "Unhandled Error") and fails the part on any failure token, PLUS the
# exit code when nonzero.
#
# THE W-331 ADAPTATION (disclosed, every diff vs the W-315 runner): (1) the
# EVID path changed (phase067-w315 → phase068-w331 — the envelope this sweep
# writes its part logs into); (2) THE LANE-AWARE INVOCATION (the one
# structural extension, required by this sweep's own part list): a part
# whose files are ALL under src/__db__/ runs `pnpm test:db` exactly as the
# 067 runner did (the 99 DB-lane parts — every retained 067 part + the six
# 068 e-parts e46–e51 — take this path VERBATIM); a part carrying files
# OUTSIDE src/__db__/ (the TEN 068 writer-suite standing parts — the 068
# writer waves' own batteries are UNIT specs under src/modules/**/__tests__,
# which the DB config's include filter [src/__db__/**] would silently skip,
# "No test files found" — a structural dead end, never a verdict) runs its
# unit-lane files through `pnpm test` (the unit config) AND its db-lane
# files (where the wave carries both — W-324/W-325/W-326/W-328) through
# `pnpm test:db`, the TWO invocations sequential into the ONE part log with
# per-lane markers; the verdict law parses the COMBINED log (every summary
# line must be green). The log name keeps the 067 law for db-lane parts
# (db-$PART.log); a part with any unit-lane file logs to unit-$PART.log (the
# honest name — never a "db-" name on a unit battery). NOTHING else differs
# — the verdict law, the skip floor, the summary parse all verbatim from the
# W-315 runner (whose own adaptations changed only ROOT/EVID before it).
set -u
PART="$1"
ROOT="/home/z/ERP_Sys"
EVID="$ROOT/audit-evidence/phase068-w331"
export PATH="$HOME/.local/bin:$PATH"
cd "$ROOT/apps/api" || exit 2

FILES=$(python3 -c "
import json
with open('$EVID/parts.json') as f:
    parts = json.load(f)
print(' '.join(parts['$PART']))
")

# The lane split (the W-331 extension): db-lane files under src/__db__/,
# unit-lane files everywhere else.
DB_FILES=$(echo "$FILES" | tr ' ' '\n' | grep '^src/__db__/' | tr '\n' ' ')
UNIT_FILES=$(echo "$FILES" | tr ' ' '\n' | grep -v '^src/__db__/' | tr '\n' ' ')

echo "Running $PART: $FILES" >&2

if [ -n "$UNIT_FILES" ]; then
  LOG="$EVID/unit-$PART.log"
  EXIT_CODE=0
  if [ -n "$DB_FILES" ]; then
    echo "[lane: db] pnpm test:db $DB_FILES" >> "$LOG"
    pnpm test:db $DB_FILES >> "$LOG" 2>&1 || EXIT_CODE=$?
  fi
  echo "[lane: unit] pnpm test $UNIT_FILES" >> "$LOG"
  UNIT_EXIT=0
  pnpm test $UNIT_FILES >> "$LOG" 2>&1 || UNIT_EXIT=$?
  [ "$UNIT_EXIT" -ne 0 ] && EXIT_CODE=$UNIT_EXIT
else
  LOG="$EVID/db-$PART.log"
  EXIT_CODE=0
  pnpm test:db $FILES > "$LOG" 2>&1 || EXIT_CODE=$?
fi

# The parsed-summary verdict (the hardened floor): any failure token fails.
SUMMARY_FAIL=0
if grep -qE "^[[:space:]]*Test Files[[:space:]]+[^0-9]*[1-9][0-9]*[[:space:]]+failed" "$LOG"; then SUMMARY_FAIL=1; fi
if grep -qE "^[[:space:]]*Tests[[:space:]]+[^0-9]*[1-9][0-9]*[[:space:]]+failed" "$LOG"; then SUMMARY_FAIL=1; fi
if grep -q "Unhandled Error" "$LOG"; then SUMMARY_FAIL=1; fi
# The skip floor: a part whose tests SKIPPED (not passed) is not green either —
# the standing counts are all-pass; skips mean the environment degraded the run.
if grep -qE "^[[:space:]]*Tests[[:space:]]+[^0-9]*[1-9][0-9]*[[:space:]]+skipped" "$LOG"; then SUMMARY_FAIL=2; fi
# The W-331 lane floor: a lane invoked with files that vitest cannot find is
# RED, never silently green ("No test files found" — the include-filter trap).
if grep -q "No test files found" "$LOG"; then SUMMARY_FAIL=3; fi

if [ "$EXIT_CODE" -eq 0 ] && [ "$SUMMARY_FAIL" -eq 0 ]; then
  echo "EXIT=0 VERDICT=GREEN(exit=$EXIT_CODE summary=$SUMMARY_FAIL)" >> "$LOG"
  grep -E "Test Files|Tests " "$LOG" | tail -2
else
  echo "EXIT=$EXIT_CODE VERDICT=RED(exit=$EXIT_CODE summary=$SUMMARY_FAIL)" >> "$LOG"
  echo "PART $PART FAILED (exit=$EXIT_CODE summary=$SUMMARY_FAIL)" >&2
  grep -E "Test Files|Tests |FAIL" "$LOG" | tail -6
  exit 1
fi
