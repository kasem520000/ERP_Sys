#!/usr/bin/env bash
# W-315 the unit battery (part 4 of the wave) — the 8 packages serially,
# each its own log (the W-298 battery-{pkg}.log naming). The verdict law:
# every verdict from the PARSED summary lines (Test Files/Tests), never the
# exit code alone; the skip floor applies (nothing skipped without a
# disclosed reason).
set -u
ROOT="/home/z/ERP_Sys"
EVID="$ROOT/audit-evidence/phase067-w315"
PROG="$EVID/progress-w315.log"
export PATH="$HOME/.local/bin:$PATH"
log() { echo "[$(date -u +%H:%M:%S)] $*" | tee -a "$PROG"; }

cd "$ROOT" || exit 2
log "PART 4 — the unit battery (8 packages, serial)"

for pkg in api web mobile desktop contracts ui domain-core sync-core; do
  if pnpm --filter "$pkg" test > "$EVID/battery-$pkg.log" 2>&1; then
    EXIT=0
  else
    EXIT=1
  fi
  SUM_FAIL=0
  if grep -qE "^[[:space:]]*Test Files[[:space:]]+[^0-9]*[1-9][0-9]*[[:space:]]+failed" "$EVID/battery-$pkg.log"; then SUM_FAIL=1; fi
  if grep -qE "^[[:space:]]*Tests[[:space:]]+[^0-9]*[1-9][0-9]*[[:space:]]+failed" "$EVID/battery-$pkg.log"; then SUM_FAIL=1; fi
  if grep -q "Unhandled Error" "$EVID/battery-$pkg.log"; then SUM_FAIL=1; fi
  if grep -qE "^[[:space:]]*Tests[[:space:]]+[^0-9]*[1-9][0-9]*[[:space:]]+skipped" "$EVID/battery-$pkg.log"; then SUM_FAIL=2; fi
  if [ "$EXIT" -eq 0 ] && [ "$SUM_FAIL" -eq 0 ]; then
    log "  battery-$pkg GREEN: $(grep -E '^ *Test Files ' "$EVID/battery-$pkg.log" | tail -1 | tr -s ' ') · $(grep -E '^ *Tests ' "$EVID/battery-$pkg.log" | tail -1 | tr -s ' ')"
  else
    echo "EXIT=$EXIT VERDICT=RED(summary=$SUM_FAIL)" >> "$EVID/battery-$pkg.log"
    log "  battery-$pkg FAILED (exit=$EXIT summary=$SUM_FAIL)"
  fi
done
log "PART 4 COMPLETE — the battery (8 packages)"
