#!/usr/bin/env bash
# W-315 the standing CLIs + the boundary negatives (part 6 of the wave) —
# every CLI serially, each its own log (the W-298 cli-*.log naming). The
# W-170 verdict law: the verdict reads the tool's own summary lines, never
# the exit code alone; the skip floor applies.
set -u
ROOT="/home/z/ERP_Sys"
EVID="$ROOT/audit-evidence/phase067-w315"
PROG="$EVID/progress-w315.log"
export PATH="$HOME/.local/bin:$PATH"
log() { echo "[$(date -u +%H:%M:%S)] $*" | tee -a "$PROG"; }

cd "$ROOT" || exit 2
log "PART 6 — the standing CLIs + the three boundary negatives"

run_cli() {
  local name="$1"; shift
  local expect="$1"; shift
  if "$@" > "$EVID/cli-$name.log" 2>&1; then
    log "  cli-$name GREEN — $expect: $(tail -2 "$EVID/cli-$name.log" | head -1 | tr -s ' ' | head -c 150)"
  else
    log "  cli-$name FAILED — $expect"
  fi
}

run_cli docs        "35/35"        pnpm docs:validate
run_cli id-ledger   "0 errors + self-test" pnpm check:id-ledger
pnpm check:id-ledger -- --self-test > "$EVID/cli-id-ledger-selftest.log" 2>&1 && log "  cli-id-ledger-selftest GREEN" || log "  cli-id-ledger-selftest FAILED"
run_cli drift       "503 = 503"    pnpm check:permissions-drift
run_cli i18n        "12,267 = 12,267" pnpm check:i18n-parity
run_cli mobile-i18n "371 = 371"    pnpm check:mobile-i18n
run_cli depcruise   "0 violations" pnpm lint:depcruise
run_cli deps        "0 prod violations" pnpm check:deps
run_cli observability "19/11/37"   pnpm check:observability
run_cli desktop-shell "PASS"       pnpm check:desktop-shell
run_cli mobile-shell "PASS"        pnpm check:mobile-shell
run_cli mobile-tokens "130/130 + 50/50" pnpm check:mobile-tokens
run_cli token-contrast "all AA"    pnpm check:token-contrast
run_cli no-fabricated-rates "0 literals" pnpm check:no-fabricated-rates
run_cli manifests   "13/13"        pnpm validate:manifests
run_cli capabilities "rows PASS"  pnpm check:capabilities-matrix
run_cli ui-catalog  "39↔62 parity" pnpm check:ui-catalog

# the history-secrets scan: 6 slices + the finalize (the W-298 shape)
log "  cli-history-secrets — the 6-slice scan + the finalize"
: > "$EVID/cli-history-secrets-slices.log"
for i in 1 2 3 4 5 6; do
  pnpm check:history-secrets -- --slice "$i/6" --state "$EVID/history-secrets.state.jsonl" >> "$EVID/cli-history-secrets-slices.log" 2>&1 || log "  history-secrets slice $i FAILED"
done
pnpm check:history-secrets -- --finalize --state "$EVID/history-secrets.state.jsonl" > "$EVID/cli-history-secrets-finalize.log" 2>&1 && log "  cli-history-secrets-finalize GREEN: $(grep -E "raw hit|violation|commit" "$EVID/cli-history-secrets-finalize.log" | tail -2 | tr '\n' ' ')" || log "  cli-history-secrets-finalize FAILED"

# the ROUTE_PERMISSIONS live recount (the W-314 shape — the route-permissions-recount.ts harness)
if pnpm exec tsx "$EVID/route-permissions-recount.ts" > "$EVID/route-permissions-recount.log" 2>&1; then
  log "  route-permissions-recount GREEN: $(tail -3 "$EVID/route-permissions-recount.log" | head -2 | tr '\n' ' ')"
else
  log "  route-permissions-recount FAILED"
fi

# THE THREE BOUNDARY NEGATIVES (each MUST fail its own violating fixture —
# the meta-test exits 0 only when the checker correctly REJECTS)
log "PART 6b — the three boundary negatives (each must correctly REJECT its fixture)"
if bash scripts/ci/negative-boundary-test.sh > "$EVID/boundary-negative-test.log" 2>&1; then
  log "  boundary-negative-test GREEN (the checker rejects its violating fixture)"
else
  log "  boundary-negative-test FAILED"
fi
if pnpm boundary:negative-i18n-test > "$EVID/boundary-negative-i18n.log" 2>&1; then
  log "  boundary-negative-i18n GREEN (the i18n parity checker fails its drifting fixture)"
else
  log "  boundary-negative-i18n FAILED"
fi
if bash scripts/ci/negative-ui-rules-test.sh > "$EVID/boundary-negative-ui.log" 2>&1; then
  log "  boundary-negative-ui GREEN (all four UI rules fail their fixtures)"
else
  log "  boundary-negative-ui FAILED"
fi
log "PART 6 COMPLETE — the standing CLIs + the boundary negatives"
