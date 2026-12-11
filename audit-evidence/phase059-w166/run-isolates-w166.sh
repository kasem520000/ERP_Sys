#!/usr/bin/env bash
# W-166 THE PRE-ISOLATION MANDATE — the NINETEEN standing isolates (the
# W-150 promotion honored), each standalone on its own fresh embedded-PG
# boot. Every run its own log. (The W-165 runner's own shape; the PATH
# export carries the session's pnpm shim — the globalSetup's spawnSync
# resolves `pnpm` by name, the fresh-container recovery's own law.)
# Chunked invocation (the sandbox's 10-minute command ceiling):
#   ./run-isolates-w166.sh 1 7    # part 1
#   ./run-isolates-w166.sh 8 13   # part 2
#   ./run-isolates-w166.sh 14 19  # part 3
set -u
export PATH="$HOME/.local/bin:$PATH"
ROOT="/home/z/workspace/ERP_Sys"
EVID="$ROOT/audit-evidence/phase059-w166"
cd "$ROOT/apps/api" || exit 2

ISOLATES="soak fcm email cmms-sweep quality-sweep trade-sweep workflow-sweep guarantees-sweep tax-sweep webhook-sweep store-import carrier-poll bank-feed-fetch schedule-delivery-sweep alert-eval-sweep kpi-snapshot-sweep retention-sweep ldap-sync fraud-eval-sweep"

declare -A SPEC=(
  [soak]="src/__db__/performance/soak-shaped.db.spec.ts"
  [fcm]="src/__db__/notifications/fcm-channel.spec.ts"
  [email]="src/__db__/notifications-email.db.spec.ts"
  [cmms-sweep]="src/__db__/cmms/cmms-expiry-sweep.db.spec.ts"
  [quality-sweep]="src/__db__/quality/quality-calibration-sweep.db.spec.ts"
  [trade-sweep]="src/__db__/trade/trade-lc-sweep.db.spec.ts"
  [workflow-sweep]="src/__db__/workflow/workflow-escalation-sweep.db.spec.ts"
  [guarantees-sweep]="src/__db__/treasury/guarantees.db.spec.ts"
  [tax-sweep]="src/__db__/tax/tax-calendar.db.spec.ts"
  [webhook-sweep]="src/__db__/api_platform/webhook-engine.db.spec.ts"
  [store-import]="src/__db__/integrations/staging.db.spec.ts"
  [carrier-poll]="src/__db__/integrations/carriers.db.spec.ts"
  [bank-feed-fetch]="src/__db__/integrations/bank-feeds.db.spec.ts"
  [schedule-delivery-sweep]="src/__db__/analytics/schedule-delivery.db.spec.ts"
  [alert-eval-sweep]="src/__db__/analytics/alerts.db.spec.ts"
  [kpi-snapshot-sweep]="src/__db__/analytics/kpi-engine.db.spec.ts"
  [retention-sweep]="src/__db__/governance/retention.db.spec.ts"
  [ldap-sync]="src/__db__/identity/ldap.db.spec.ts"
  [fraud-eval-sweep]="src/__db__/governance/fraud.db.spec.ts"
)

START="${1:-1}"
END="${2:-19}"
POSITION=0
for iso in $ISOLATES; do
  POSITION=$((POSITION + 1))
  if [ "$POSITION" -lt "$START" ] || [ "$POSITION" -gt "$END" ]; then
    continue
  fi
  spec="${SPEC[$iso]}"
  if COREPACK_ENABLE_DOWNLOAD_PROMPT=0 NODE_OPTIONS=--max-old-space-size=2048 pnpm test:db "$spec" > "$EVID/isolate-$iso.log" 2>&1; then
    echo "isolate-$iso GREEN: $(grep -aE 'Tests ' "$EVID/isolate-$iso.log" | tail -1 | tr -s ' ')"
    echo "EXIT=0" >> "$EVID/isolate-$iso.log"
  else
    echo "isolate-$iso FAILED"
    echo "EXIT=1" >> "$EVID/isolate-$iso.log"
  fi
done
echo "ISOLATES-CHUNK($START..$END)-DONE"
