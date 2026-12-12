#!/usr/bin/env bash
# W-189 the STRUCTURAL-FIX re-proof (the W-170 rerun precedent, second
# round this wave): the depcruise no-circular law rejected the forwardRef
# patch-over (the static graph still carried the loop), so the fix moved
# DOWN — ReportingCoreModule extracted (the engine), platform_ops
# re-pointed at the core, all three edges plain again. THE AFFECTED PARTS
# re-run at the FINAL structural head: the full-AppModule boots (the soak/
# fcm/webhook isolates), every RunService/ExportService consumer family
# (reporting golden a1/a13 · analytics a2 · fixed-assets a5/a14 ·
# governance b2), the platform-ops pair (c1/c2), and the three reporting-
# engine-carrying sweep isolates. The verdict floor: run-part.sh v2
# (the parsed summary, never the exit code alone).
set -u
ROOT="/home/z/ERP_Sys_fresh"
EVID="$ROOT/audit-evidence/phase060-w189"
PROG="$EVID/progress-w189.log"
export PATH="$HOME/.local/bin:$PATH"

log() { echo "[$(date -u +%H:%M:%S)] $*" | tee -a "$PROG"; }

log "W-189 STRUCTURAL-FIX RE-RUN — the ReportingCoreModule head (the depcruise no-circular law honored; the forwardRef patch-over withdrawn)"

PARTS="isolate-soak isolate-fcm isolate-webhook-sweep isolate-kpi-snapshot-sweep isolate-alert-eval-sweep isolate-schedule-delivery-sweep chunk-a1 chunk-a2 chunk-a5 chunk-a13 chunk-a14 chunk-b2 chunk-c1 chunk-c2"
FAILED=""
for part in $PARTS; do
  if bash "$EVID/run-part.sh" "$part" > /dev/null 2>&1; then
    log "  STRUCT $part GREEN: $(grep -E '^ *Tests ' "$EVID/db-$part.log" | tail -1 | tr -s ' ')"
  else
    log "  STRUCT $part FAILED"
    FAILED="$FAILED $part"
  fi
done
if [ -n "$FAILED" ]; then log "STRUCTURAL RE-RUN failed parts:$FAILED"; else log "STRUCTURAL RE-RUN all parts GREEN — the structural head proven"; fi
