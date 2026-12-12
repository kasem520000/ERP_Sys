#!/usr/bin/env bash
# W-189 the failed-parts RE-RUN (the W-170 rerun-anomalies precedent): the
# first sweep pass surfaced the gates wave's own catches — the three-module
# forwardRef cycle fix (soak/fcm/webhook isolates) + the report-registry
# known-permission pair (a1–a6, a9, a10) + the six stale 152→154 pins
# (a3/a12/a18's class) + the provisioning 84→87/61→64 pins (a17's class) —
# every one fixed at its claim site with the dated notes THIS session; this
# script re-runs every failed part at the repaired head. A part only goes
# GREEN when the hardened parsed-summary verdict says so (run-part.sh v2).
set -u
ROOT="/home/z/ERP_Sys_fresh"
EVID="$ROOT/audit-evidence/phase060-w189"
PROG="$EVID/progress-w189.log"
export PATH="$HOME/.local/bin:$PATH"

log() { echo "[$(date -u +%H:%M:%S)] $*" | tee -a "$PROG"; }

log "W-189 RE-RUN — the repaired head (the gates wave's own catches, every fix disclosed at its claim site)"

PARTS="isolate-soak isolate-fcm isolate-webhook-sweep chunk-a1 chunk-a2 chunk-a3 chunk-a4 chunk-a5 chunk-a6 chunk-a9 chunk-a10 chunk-a12 chunk-a17 chunk-a18"
FAILED=""
for part in $PARTS; do
  if bash "$EVID/run-part.sh" "$part" > /dev/null 2>&1; then
    log "  RE-RUN $part GREEN: $(grep -E '^ *Tests ' "$EVID/db-$part.log" | tail -1 | tr -s ' ')"
  else
    log "  RE-RUN $part STILL FAILED"
    FAILED="$FAILED $part"
  fi
done
if [ -n "$FAILED" ]; then log "RE-RUN failed parts:$FAILED"; else log "RE-RUN all 14 parts GREEN — the sweep's accounting final"; fi
