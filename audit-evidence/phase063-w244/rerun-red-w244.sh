#!/usr/bin/env bash
# W-244 RED-part POST-FIX re-run driver (the W-226 rerun-red discipline,
# the mandate's standby-style step): after the 2026-12-15 W-244 triage fix
# (migration 0232's key-shape correction — the F1 underscore law), every
# part the master sweep marked RED re-runs STANDALONE (its own process,
# its own embedded PG — run-part.sh, the whole chunk's parts list from
# parts.json), strictly sequentially, /tmp/erp-* + .s.PGSQL* cleaned
# before each batch (the shared-state-file law, never two DB runs
# concurrently). The sweep's own first-failure logs stay preserved at
# db-<part>-RED.log + the pre-fix deterministic-confirmation logs at
# confirm-red-<part>.log — every re-run disclosed, never masked.
set -u
ROOT="/home/z/ERP_Sys"
EVID="$ROOT/audit-evidence/phase063-w244"
PROG="$EVID/progress-w244.log"
export PATH="$HOME/.local/bin:$PATH"

log() { echo "[$(date -u +%H:%M:%S)] $*" | tee -a "$PROG"; }

cd "$ROOT" || exit 2
log "W-244 TRIAGE — THE POST-FIX RERUN PASS (the 8 RED parts standby-style at the fixed head: the 0232 key-shape correction; first failures preserved at db-<part>-RED.log, the pre-fix deterministic confirmations at confirm-red-<part>.log)"
RED_PARTS="chunk-a2 chunk-a4 chunk-a5 chunk-a6 chunk-a11 chunk-a14 chunk-a17 chunk-c1"
STILL_RED=""
for part in $RED_PARTS; do
  rm -rf /tmp/erp-* 2>/dev/null
  rm -f /tmp/.s.PGSQL.* 2>/dev/null
  if bash "$EVID/run-part.sh" "$part" > /dev/null 2>&1; then
    log "  POST-FIX RERUN $part GREEN: $(grep -E '^ *Tests ' "$EVID/db-$part.log" | tail -1 | tr -s ' ')"
  else
    log "  POST-FIX RERUN $part STILL RED (exit/summary per db-$part.log)"
    STILL_RED="$STILL_RED $part"
  fi
done
if [ -n "$STILL_RED" ]; then log "POST-FIX RERUN PASS complete — STILL RED:$STILL_RED"; else log "POST-FIX RERUN PASS complete — ALL 8 GREEN"; fi
