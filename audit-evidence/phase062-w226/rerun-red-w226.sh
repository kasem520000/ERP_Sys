#!/usr/bin/env bash
# W-226 RED-part re-run driver (the W-205 re-run discipline, adapted): every
# part the master sweep marked RED re-runs STANDALONE (its own process, its
# own embedded PG — run-part.sh), strictly sequentially, with the FIRST red
# log preserved as db-<part>-RED.log before the re-run writes the main name
# (the W-205 a2/a11 pattern). Every re-run line lands in progress-w226.log
# with the RERUN marker — every re-run disclosed, never masked.
#
# THE W-226 CONTEXT (disclosed): the sweep's RED set crashed on the
# RecordPlaneController DI failure + the identity-flows pin conflicts — the
# re-run exists to separate the deterministic REAL failures from any
# environmental flake (memory-pressure class), per the W-170 verdict law.
set -u
ROOT="/home/z/ERP_Sys"
EVID="$ROOT/audit-evidence/phase062-w226"
PROG="$EVID/progress-w226.log"
export PATH="$HOME/.local/bin:$PATH"

log() { echo "[$(date -u +%H:%M:%S)] $*" | tee -a "$PROG"; }

cd "$ROOT" || exit 2
log "RERUN PASS — the RED parts standalone (the W-205 discipline; first logs preserved as *-RED.log)"
RED_PARTS="isolate-soak isolate-fcm isolate-webhook-sweep chunk-a1 chunk-a2 chunk-a4 chunk-a5 chunk-a6 chunk-a9 chunk-a10 chunk-a11 chunk-a14 chunk-a17 chunk-c1 chunk-c2"
STILL_RED=""
for part in $RED_PARTS; do
  if [ -f "$EVID/db-$part.log" ]; then
    mv "$EVID/db-$part.log" "$EVID/db-$part-RED.log"
  fi
  if bash "$EVID/run-part.sh" "$part" > /dev/null 2>&1; then
    log "  RERUN $part GREEN: $(grep -E '^ *Tests ' "$EVID/db-$part.log" | tail -1 | tr -s ' ')"
  else
    log "  RERUN $part STILL RED (exit/summary per db-$part.log)"
    STILL_RED="$STILL_RED $part"
  fi
done
if [ -n "$STILL_RED" ]; then log "RERUN PASS complete — STILL RED:$STILL_RED"; else log "RERUN PASS complete — all re-runs GREEN"; fi
