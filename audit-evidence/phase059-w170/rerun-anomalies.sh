#!/usr/bin/env bash
# W-170 REPAIR PASSES — the re-run of every anomalous part from the first
# sweep pass, under the hardened v2 runner (the parsed-summary verdict):
#   a2 a3 a6 a10 b2  — the pin-site lag catches (fixed at the claim sites
#                      before this re-run) + the shares-exports browser arm
#                      (the chromium_headless_shell repair)
#   a11 a12          — the orchestrator-interference corruption (the honest
#                      disclosure: manual probe runs during the sweep's
#                      window collided with the shared dataDir — all-skipped
#                      runs, never test failures)
#   a14 a17          — the render.spec browser-conditional skips (the same
#                      binary repair)
# Each part its own fresh PG boot, sequential — then the progress log closes.
set -u
EVID="/home/z/ERP_Sys_gh/audit-evidence/phase059-w170"
PROG="$EVID/progress-w170.log"
log() { echo "[$(date -u +%H:%M:%S)] $*" | tee -a "$PROG"; }

log "REPAIR PASSES — the anomalous parts under the hardened v2 runner (the pin fixes + the browser repair landed)"
for part in chunk-a2 chunk-a3 chunk-a6 chunk-a10 chunk-b2 chunk-a11 chunk-a12 chunk-a14 chunk-a17; do
  if bash "$EVID/run-part.sh" "$part" > /dev/null 2>&1; then
    log "  RE-RUN $part GREEN: $(grep -E '^ *Tests ' "$EVID/db-$part.log" | tail -1 | tr -s ' ') [$(grep -o 'VERDICT=[A-Z(a-z=0-9)]*' "$EVID/db-$part.log" | tail -1)]"
  else
    log "  RE-RUN $part FAILED (see db-$part.log)"
  fi
done
log "REPAIR PASSES complete"
