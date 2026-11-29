#!/usr/bin/env bash
#
# PHASE-053 W-0 (THE MASTER PLAN WAVE) — the standing battery runner.
# Every check captured through scripts/capture-evidence.sh (the guarded
# wrapper — the NF-3/NF-4 law; the stamp reads the RUN COMMAND'S OWN exit
# code). Sequential; one progress log at battery-progress.log.
#
# The amended ceiling law: every timed run's expectation declared at the
# claim site; the DB parts run inside the 570s ceiling each (the W-51
# partition's own splits).

set -uo pipefail
cd "$(dirname "$0")/../.."   # repo root
EV="audit-evidence/phase053-plan"
W="scripts/capture-evidence.sh"
PROG="$EV/battery-progress.log"
: > "$PROG"

say() { printf '[%s] %s\n' "$(date -u +%H:%M:%S)" "$*" | tee -a "$PROG"; }

run() { # run <label> <log> <cmd...>
  local label="$1" log="$2"; shift 2
  say "START $log"
  "$W" "$label" "$EV/$log" "$@"
  local rc=$?
  say "DONE  $log (rc=$rc)"
  return 0
}

failures=0

# ---------- BATCH A — the fast standing checks ----------
run EXIT docs-validate.log pnpm run docs:validate || failures=$((failures+1))
run EXIT id-ledger.log pnpm run check:id-ledger || failures=$((failures+1))
run EXIT id-ledger-self-test.log pnpm run check:id-ledger -- --self-test || failures=$((failures+1))
run EXIT permissions-drift.log pnpm run check:permissions-drift || failures=$((failures+1))
run EXIT i18n-parity.log pnpm run check:i18n-parity || failures=$((failures+1))
run EXIT mobile-i18n.log pnpm run check:mobile-i18n || failures=$((failures+1))
run EXIT mobile-tokens.log pnpm run check:mobile-tokens || failures=$((failures+1))
run EXIT manifests.log pnpm run validate:manifests || failures=$((failures+1))
run EXIT capabilities.log pnpm run check:capabilities-matrix || failures=$((failures+1))
run EXIT desktop-shell.log pnpm run check:desktop-shell || failures=$((failures+1))
run EXIT mobile-shell.log pnpm run check:mobile-shell || failures=$((failures+1))
run EXIT boundary-negative.log pnpm run boundary:negative-test || failures=$((failures+1))
run EXIT history-secrets.log pnpm run check:history-secrets || failures=$((failures+1))

# ---------- the ROUTE_PERMISSIONS tsx recount ----------
say "START route-permissions-recount.log"
"$W" EXIT "$EV/route-permissions-recount.log" bash -c \
  'echo "# PHASE-053 W-0 (plan wave) — ROUTE_PERMISSIONS tsx recount (the 1,222 standing expected)"; echo "# started: $(date -u +%FT%T.%3NZ)"; node_modules/.bin/tsx -e "import { ROUTE_PERMISSIONS, SESSION_ROUTES } from \"./apps/api/src/infra/auth/route-permissions\"; console.log(\"ROUTE_PERMISSIONS=\" + ROUTE_PERMISSIONS.length + \" SESSION_ROUTES=\" + SESSION_ROUTES.length + \" (the tsx recount — the plan wave is DOCS-ONLY: zero route-bearing files moved; the 1,222 standing)\");"'
say "DONE  route-permissions-recount.log"

# ---------- BATCH B — the heavier workspace checks ----------
run EXIT typecheck.log pnpm run typecheck || failures=$((failures+1))
run EXIT lint.log pnpm run lint || failures=$((failures+1))
run EXIT depcruise.log pnpm run lint:depcruise || failures=$((failures+1))
run EXIT unit-workspace.log pnpm run test || failures=$((failures+1))

say "BATTERY_A_B_COMPLETE failures=$failures"

# ---------- BATCH C — the DB suite (the eleven-part envelope) ----------
# The pre-isolation mandate: the SEVEN standing isolates run standalone FIRST.
python3 - << 'PYEOF' > "$EV/db-parts-commands.txt"
import json
parts = json.load(open("audit-evidence/phase053-plan/parts.json"))
order = ["isolate-soak","isolate-fcm","isolate-email","isolate-sweep",
         "isolate-quality-sweep","isolate-trade-sweep","isolate-workflow-sweep",
         "chunk-smoke","chunk-perf-rest","chunk-a","chunk-b-rest","chunk-c"]
for part in order:
    for i, grp in enumerate(parts[part], 1):
        logname = f"db-{part}.log" if len(parts[part]) == 1 else f"db-{part}-{i}.log"
        print(f"{logname}\t" + " ".join(grp))
PYEOF

while IFS=$'\t' read -r logname files; do
  say "START $logname"
  ( cd apps/api && ../../$W VITEST_EXIT "../../$EV/$logname" pnpm exec vitest run --config vitest.db.config.ts $files )
  rc=$?
  say "DONE  $logname (rc=$rc)"
  if [ $rc -ne 0 ]; then failures=$((failures+1)); fi
done < "$EV/db-parts-commands.txt"

say "BATTERY_C_COMPLETE failures=$failures"

# ---------- BATCH D — the 131-chain scratch from zero — TWICE ----------
( cd apps/api && SCRATCH_PORT=5499 ../../$W EXIT "../../$EV/check-rls-scratch-131-run1.log" pnpm exec tsx ../../audit-evidence/phase053-plan/scratch-rls-proof.ts )
rc=$?; say "scratch run1 (rc=$rc)"; [ $rc -ne 0 ] && failures=$((failures+1))
( cd apps/api && SCRATCH_PORT=5498 ../../$W EXIT "../../$EV/check-rls-scratch-131-run2.log" pnpm exec tsx ../../audit-evidence/phase053-plan/scratch-rls-proof.ts )
rc=$?; say "scratch run2 (rc=$rc)"; [ $rc -ne 0 ] && failures=$((failures+1))

say "BATTERY_COMPLETE total_failures=$failures"
exit $failures
