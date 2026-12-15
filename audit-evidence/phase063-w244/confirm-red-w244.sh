#!/usr/bin/env bash
# W-244 RED-part CONFIRMATION driver (the W-226 rerun-red discipline,
# step 1): re-run each RED chunk's FAILING SPEC FILES STANDALONE at the
# UNTOUCHED head (one chunk at a time, strictly sequential, embedded PG —
# the shared-state-file law, never two DB runs concurrently; /tmp/erp-*
# + .s.PGSQL* cleaned before each chunk's batch) to confirm the failures
# are DETERMINISTIC (a real tree finding), never a sweep-environment
# flake. The sweep's own first-failure logs stay at db-<part>-RED.log
# (copied before this pass — never moved); this pass writes
# confirm-red-<part>.log per part + the combined confirm-red-w244.log.
# The verdict is PARSED from the vitest summary (the W-170 law, never
# the exit code alone).
set -u
ROOT="/home/z/ERP_Sys"
EVID="$ROOT/audit-evidence/phase063-w244"
export PATH="$HOME/.local/bin:$PATH"

# The RED parts' FAILING spec files (parsed from the sweep logs' own
# " FAIL  <file>" lines — every failure of all 8 parts).
declare -A FAILING
FAILING[chunk-a2]="src/__db__/billing/lifecycle.db.spec.ts src/__db__/billing/readonly-sweep.db.spec.ts src/__db__/billing/usage-limits.db.spec.ts src/__db__/billing/webhook-http.db.spec.ts src/__db__/billing/payout-reconciliation.db.spec.ts"
FAILING[chunk-a4]="src/__db__/configuration/degraded-entitlement.spec.ts src/__db__/configuration/dependency-closure.spec.ts src/__db__/configuration/engine.db.spec.ts src/__db__/configuration/template-apply.spec.ts src/__db__/configuration/template-switch.spec.ts src/__db__/configuration/templates-017.spec.ts src/__db__/configuration/templates-018.spec.ts src/__db__/configuration/templates-019.spec.ts src/__db__/configuration/templates-030.spec.ts src/__db__/configuration/templates-031.spec.ts"
FAILING[chunk-a5]="src/__db__/entitlements.db.spec.ts src/__db__/demo-data.db.spec.ts"
FAILING[chunk-a6]="src/__db__/import-toolkit.db.spec.ts"
FAILING[chunk-a11]="src/__db__/platform-lifecycle.db.spec.ts src/__db__/performance/mvp-candidate.local.spec.ts"
FAILING[chunk-a14]="src/__db__/sandbox-isolation.db.spec.ts src/__db__/sales/healthcare-claim-lifecycle.spec.ts"
FAILING[chunk-a17]="src/__db__/tenancy-http.db.spec.ts src/__db__/tenancy-provisioning.db.spec.ts"
FAILING[chunk-c1]="src/__db__/platform-ops/sandbox-expiry.db.spec.ts"

ORDER="chunk-a2 chunk-a4 chunk-a5 chunk-a6 chunk-a11 chunk-a14 chunk-a17 chunk-c1"

# Preserve the sweep's own first-failure logs (the W-226 law: the copy
# NEVER the move — the main name keeps receiving this pass's output).
for part in $ORDER; do
  if [ -f "$EVID/db-$part.log" ] && [ ! -f "$EVID/db-$part-RED.log" ]; then
    cp "$EVID/db-$part.log" "$EVID/db-$part-RED.log"
  fi
done

cd "$ROOT/apps/api" || exit 2
STILL_RED=""
CONFIRMED_RED=""
for part in $ORDER; do
  # The batch-clean law: no orphaned embedded-PG state before a batch.
  rm -rf /tmp/erp-* 2>/dev/null
  rm -f /tmp/.s.PGSQL.* 2>/dev/null
  echo "=== CONFIRM $part (failing spec files standalone, untouched tree) ==="
  pnpm test:db ${FAILING[$part]} > "$EVID/confirm-red-$part.log" 2>&1 || true
  # The parsed verdict (the W-170 law): any failure token = still RED.
  if grep -qE "^[[:space:]]*Test Files[[:space:]]+[^0-9]*[1-9][0-9]*[[:space:]]+failed" "$EVID/confirm-red-$part.log" \
     || grep -qE "^[[:space:]]*Tests[[:space:]]+[^0-9]*[1-9][0-9]*[[:space:]]+failed" "$EVID/confirm-red-$part.log" \
     || grep -q "Unhandled Error" "$EVID/confirm-red-$part.log"; then
    echo "  $part CONFIRMED RED (deterministic): $(grep -E '^ *Tests ' "$EVID/confirm-red-$part.log" | tail -1 | tr -s ' ')"
    CONFIRMED_RED="$CONFIRMED_RED $part"
  else
    echo "  $part PASSED at the untouched tree (a flake-class candidate — DISCLOSE)"
    STILL_RED="$STILL_RED $part"
  fi
done
echo "CONFIRMATION PASS complete — deterministic RED:$CONFIRMED_RED"
echo "CONFIRMATION PASS flakes (passed at the untouched tree):${STILL_RED:- NONE}"
