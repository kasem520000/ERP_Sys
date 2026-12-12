#!/usr/bin/env bash
# W-189 THE FULL LOCAL GATES — the master sweep (the W-170 discipline
# verbatim, extended with the FOUR new 060 chunks d1–d4): the pre-isolation
# mandate FIRST (the NINETEEN standalone), then the chain-from-zero proofs
# ×2 (the chain 0211 from zero), then the chunked DB sweep (smoke + a1–a18 +
# b1–b3 + c1–c2 + d1–d4), then the unit battery (sequential per package —
# the reaping law). The CLIs + typecheck + lint run in their own logs this
# session; this script records the sweep phases only. Progress rides
# progress-w189.log.
set -u
ROOT="/home/z/ERP_Sys_fresh"
EVID="$ROOT/audit-evidence/phase060-w189"
PROG="$EVID/progress-w189.log"
export PATH="$HOME/.local/bin:$PATH"

log() { echo "[$(date -u +%H:%M:%S)] $*" | tee -a "$PROG"; }

cd "$ROOT" || exit 2
log "W-189 sweep start — the 465-catalog head (the chain 0211, the registry 154)"

# ── Phase 1: THE PRE-ISOLATION MANDATE (the NINETEEN standing, standalone) ──
log "PHASE 1 — the pre-isolation mandate (the NINETEEN standing isolates, standalone)"
ISOLATES="soak fcm email cmms-sweep quality-sweep trade-sweep workflow-sweep guarantees-sweep tax-sweep webhook-sweep store-import carrier-poll bank-feed-fetch schedule-delivery-sweep alert-eval-sweep kpi-snapshot-sweep retention-sweep ldap-sync fraud-eval-sweep"
for iso in $ISOLATES; do
  if bash "$EVID/run-part.sh" "isolate-$iso" > /dev/null 2>&1; then
    log "  isolate-$iso GREEN"
  else
    log "  isolate-$iso FAILED"
  fi
done

# ── Phase 2: THE CHAIN-FROM-ZERO PROOFS (×2 — the chain 0211 from zero) ──────
log "PHASE 2 — the chain-from-zero proofs (the chain 0211 from zero, twice)"
cd "$ROOT/apps/api" || exit 2
for run in 1 2; do
  if pnpm exec tsx "$EVID/chain-from-zero-w189.mjs" "$run" > "$EVID/chain-from-zero-$run.log" 2>&1; then
    log "  chain-from-zero-$run GREEN: $(grep -o 'CHAIN_[0-9]*_APPLIED.*' "$EVID/chain-from-zero-$run.log" | tail -1)"
  else
    log "  chain-from-zero-$run FAILED"
  fi
done

# ── Phase 3: THE CHUNKED DB SWEEP (the full 431-file discipline) ───────────
log "PHASE 3 — the chunked DB sweep (smoke + a1–a18 + b1–b3 + c1–c2 + d1–d4)"
cd "$ROOT" || exit 2
CHUNKS="chunk-smoke chunk-a1 chunk-a2 chunk-a3 chunk-a4 chunk-a5 chunk-a6 chunk-a7 chunk-a8 chunk-a9 chunk-a10 chunk-a11 chunk-a12 chunk-a13 chunk-a14 chunk-a15 chunk-a16 chunk-a17 chunk-a18 chunk-b1 chunk-b2 chunk-b3 chunk-c1 chunk-c2 chunk-d1 chunk-d2 chunk-d3 chunk-d4"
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

# ── Phase 4: THE UNIT BATTERY (sequential per-package — the reaping law) ────
log "PHASE 4 — the unit battery (sequential per package)"
{
for pkg in apps/api apps/web packages/ui packages/contracts packages/domain-core packages/sync-core apps/mobile apps/desktop; do
  echo "== $pkg ==" | tee -a "$PROG"
  (cd "$ROOT/$pkg" && timeout 1800 pnpm run test 2>&1 | grep -E "Tests |Test Files" | tail -2 | tee -a "$PROG")
done
} > "$EVID/unit-battery-w189.log" 2>&1
log "PHASE 4 unit battery done (unit-battery-w189.log)"

log "W-189 sweep COMPLETE — the CLIs + typecheck + lint stand in their own logs (this session)"
