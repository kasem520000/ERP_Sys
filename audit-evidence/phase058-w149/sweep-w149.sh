#!/usr/bin/env bash
# W-149 THE FULL LOCAL GATES — the master sweep (the pre-isolation mandate
# FIRST, then the chain proofs, then the chunked DB sweep, then the battery
# + the CLIs). Progress rides progress-w149.log; every part its own log.
set -u
ROOT="/home/z/ERP_Sys"
EVID="$ROOT/audit-evidence/phase058-w149"
PROG="$EVID/progress-w149.log"
export PATH="$HOME/.local/bin:$PATH"

log() { echo "[$(date -u +%H:%M:%S)] $*" | tee -a "$PROG"; }

cd "$ROOT" || exit 2
log "W-149 sweep start — the extended base (the chain 191, the registry 150)"

# ── Phase 1: THE PRE-ISOLATION MANDATE (standalone FIRST) ──────────────
log "PHASE 1 — the pre-isolation mandate (16 standing + 3 candidates, standalone)"
ISOLATES="soak fcm email cmms-sweep quality-sweep trade-sweep workflow-sweep guarantees-sweep tax-sweep webhook-sweep store-import carrier-poll bank-feed-fetch schedule-delivery-sweep alert-eval-sweep kpi-snapshot-sweep retention-sweep ldap-sync fraud-eval-sweep"
for iso in $ISOLATES; do
  if bash "$EVID/run-part.sh" "isolate-$iso" > /dev/null 2>&1; then
    log "  isolate-$iso GREEN"
  else
    log "  isolate-$iso FAILED"
  fi
done

# ── Phase 2: THE CHAIN-FROM-ZERO PROOFS (×2) ─────────────────────────
log "PHASE 2 — the chain-from-zero proofs (the chain 191 from zero, twice)"
cd "$ROOT/apps/api" || exit 2
for run in 1 2; do
  if pnpm exec tsx "$EVID/chain-from-zero-w149.mjs" "$run" > "$EVID/chain-from-zero-$run.log" 2>&1; then
    log "  chain-from-zero-$run GREEN: $(grep -o 'CHAIN_[0-9]*_APPLIED.*' "$EVID/chain-from-zero-$run.log" | tail -1)"
  else
    log "  chain-from-zero-$run FAILED"
  fi
done

# ── Phase 3: THE CHUNKED DB SWEEP (the full 404-file discipline) ──────
log "PHASE 3 — the chunked DB sweep (smoke + a1–a18 + b1 + b2 + b3)"
cd "$ROOT" || exit 2
CHUNKS="chunk-smoke chunk-a1 chunk-a2 chunk-a3 chunk-a4 chunk-a5 chunk-a6 chunk-a7 chunk-a8 chunk-a9 chunk-a10 chunk-a11 chunk-a12 chunk-a13 chunk-a14 chunk-a15 chunk-a16 chunk-a17 chunk-a18 chunk-b1 chunk-b2 chunk-b3"
FAILED_PARTS=""
for part in $CHUNKS; do
  if bash "$EVID/run-part.sh" "$part" > /dev/null 2>&1; then
    log "  $part GREEN: $(grep -E '^ *Tests ' "$EVID/db-$part.log" | tail -1 | tr -s ' ')"
  else
    log "  $part FAILED"
    FAILED_PARTS="$FAILED_PARTS $part"
  fi
done
if [ -n "$FAILED_PARTS" ]; then log "PHASE 3 failed parts:$FAILED_PARTS"; else log "PHASE 3 all chunks GREEN"; fi

# ── Phase 4: THE UNIT BATTERY (sequential per-package — the reaping law)
log "PHASE 4 — the unit battery (sequential per-package)"
{
for pkg in apps/api apps/web packages/ui packages/contracts packages/domain-core packages/sync-core apps/mobile apps/desktop; do
  echo "== $pkg ==" | tee -a "$PROG"
  (cd "$ROOT/$pkg" && timeout 520 pnpm run test 2>&1 | grep -E "Tests |Test Files" | tail -2 | tee -a "$PROG")
done
} > "$EVID/unit-battery-w149.log" 2>&1

# ── Phase 5: THE CLIs (the standing gates) ────────────────────────────
log "PHASE 5 — the CLI gates"
cd "$ROOT" || exit 2
pnpm run check:permissions-drift > "$EVID/permissions-drift-w149.log" 2>&1 && log "  permissions-drift OK" || log "  permissions-drift FAILED"
python3 scripts/validate_docs.py > "$EVID/docs-validate-w149.log" 2>&1 && log "  docs:validate $(tail -1 "$EVID/docs-validate-w149.log")" || log "  docs:validate FAILED"
pnpm run check:i18n-parity > "$EVID/i18n-parity-w149.log" 2>&1 && log "  i18n-parity OK" || log "  i18n-parity FAILED"
pnpm run check:id-ledger > "$EVID/id-ledger-w149.log" 2>&1 && log "  id-ledger OK" || log "  id-ledger FAILED"
pnpm run check:capabilities-matrix > "$EVID/capabilities-w149.log" 2>&1 && log "  capabilities-matrix OK" || log "  capabilities-matrix FAILED"
pnpm run validate:manifests > "$EVID/manifests-w149.log" 2>&1 && log "  manifests OK" || log "  manifests FAILED"
pnpm exec tsx /tmp/recount.ts > "$EVID/recount-w149.log" 2>&1 && log "  route-recount: $(tr '\n' ' ' < "$EVID/recount-w149.log")" || log "  route-recount FAILED"
pnpm run check:no-fabricated-rates > "$EVID/no-fabricated-rates-w149.log" 2>&1 && log "  no-fabricated-rates OK" || log "  no-fabricated-rates FAILED"
pnpm run check:token-contrast > "$EVID/tokens-contrast-w149.log" 2>&1 && log "  token-contrast OK" || log "  token-contrast FAILED"
pnpm run check:history-secrets > "$EVID/history-secrets-w149.log" 2>&1 && log "  history-secrets OK" || log "  history-secrets FAILED"
pnpm run boundary:negative-test > "$EVID/boundary-w149.log" 2>&1 && log "  boundary-negative-test OK" || log "  boundary-negative-test FAILED"
pnpm run lint:depcruise > "$EVID/depcruise-w149.log" 2>&1 && log "  depcruise OK" || log "  depcruise FAILED"
pnpm run check:observability > "$EVID/observability-w149.log" 2>&1 && log "  observability OK" || log "  observability FAILED"
pnpm run check:desktop-shell > "$EVID/desktop-shell-w149.log" 2>&1 && log "  desktop-shell OK" || log "  desktop-shell FAILED"
pnpm run check:mobile-shell > "$EVID/mobile-shell-w149.log" 2>&1 && log "  mobile-shell OK" || log "  mobile-shell FAILED"
pnpm run check:mobile-i18n > "$EVID/mobile-i18n-w149.log" 2>&1 && log "  mobile-i18n-parity OK" || log "  mobile-i18n-parity FAILED"

# ── Phase 6: typecheck + lint (the forced full runs) ───────────────────
log "PHASE 6 — typecheck + lint (turbo --force)"
pnpm exec turbo run typecheck --force > "$EVID/typecheck-w149.log" 2>&1 && log "  typecheck 8/8" || log "  typecheck FAILED"
pnpm exec turbo run lint --force > "$EVID/lint-w149.log" 2>&1 && log "  lint 8/8" || log "  lint FAILED"

log "W-149 sweep COMPLETE"
