#!/usr/bin/env bash
# W-205 THE FULL LOCAL GATES (DB side) — the master sweep (the W-189
# discipline verbatim, adapted): the pre-isolation mandate FIRST (the
# TWENTY standalone — the NINETEEN standing isolates + isolate-pos-explain,
# the OA-06 EXPLAIN budgets' own isolation law), then the chain-from-zero
# proofs ×2 (the chain 0219 from zero), then the chunked DB sweep (smoke +
# a1–a18 + b1–b3 + c1–c2 + d1–d4 + e1-pos-retail). The unit/CLI battery
# (Phase 4 in the W-189 shape) is NOT this agent's scope — this script ends
# after Phase 3. Progress rides progress-w205.log.
set -u
ROOT="/home/z/my-project/ERP_Sys_work"
EVID="$ROOT/audit-evidence/phase061-w205"
PROG="$EVID/progress-w205.log"
export PATH="$HOME/.local/bin:$PATH"

log() { echo "[$(date -u +%H:%M:%S)] $*" | tee -a "$PROG"; }

cd "$ROOT" || exit 2
log "W-205 sweep start — the 472-catalog head (the chain 0219, the pos family folded in: e1-pos-retail + isolate-pos-explain)"

# ── Phase 1: THE PRE-ISOLATION MANDATE (the TWENTY standalone) ────────────────
log "PHASE 1 — the pre-isolation mandate (the NINETEEN standing isolates + isolate-pos-explain, standalone)"
ISOLATES="soak fcm email cmms-sweep quality-sweep trade-sweep workflow-sweep guarantees-sweep tax-sweep webhook-sweep store-import carrier-poll bank-feed-fetch schedule-delivery-sweep alert-eval-sweep kpi-snapshot-sweep retention-sweep ldap-sync fraud-eval-sweep pos-explain"
for iso in $ISOLATES; do
  if bash "$EVID/run-part.sh" "isolate-$iso" > /dev/null 2>&1; then
    log "  isolate-$iso GREEN: $(grep -E '^ *Tests ' "$EVID/db-isolate-$iso.log" | tail -1 | tr -s ' ')"
  else
    log "  isolate-$iso FAILED"
  fi
done

# ── Phase 2: THE CHAIN-FROM-ZERO PROOFS (×2 — the chain 0219 from zero) ──────
log "PHASE 2 — the chain-from-zero proofs (the chain 0219 from zero, twice)"
cd "$ROOT" || exit 2
for run in 1 2; do
  if pnpm exec tsx "$EVID/chain-from-zero-w205.mjs" "$run" > "$EVID/chain-from-zero-$run.log" 2>&1; then
    log "  chain-from-zero-$run GREEN: $(grep -o 'CHAIN_[0-9]*_APPLIED.*' "$EVID/chain-from-zero-$run.log" | tail -1)"
  else
    log "  chain-from-zero-$run FAILED"
  fi
done

# ── Phase 3: THE CHUNKED DB SWEEP (the full 441-file discipline) ──────────────
log "PHASE 3 — the chunked DB sweep (smoke + a1–a18 + b1–b3 + c1–c2 + d1–d4 + e1-pos-retail)"
cd "$ROOT" || exit 2
CHUNKS="chunk-smoke chunk-a1 chunk-a2 chunk-a3 chunk-a4 chunk-a5 chunk-a6 chunk-a7 chunk-a8 chunk-a9 chunk-a10 chunk-a11 chunk-a12 chunk-a13 chunk-a14 chunk-a15 chunk-a16 chunk-a17 chunk-a18 chunk-b1 chunk-b2 chunk-b3 chunk-c1 chunk-c2 chunk-d1 chunk-d2 chunk-d3 chunk-d4 e1-pos-retail"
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

log "W-205 sweep COMPLETE (phases 1–3) — the unit/CLI battery + typecheck + lint stand in their own sessions (NOT this agent's scope)"
