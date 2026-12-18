#!/usr/bin/env bash
# W-282 THE FULL LOCAL GATES (DB side) — the master sweep (the W-264
# discipline verbatim, adapted): the pre-isolation mandate FIRST (the
# TWENTY standalone — the NINETEEN standing isolates + isolate-pos-explain,
# the OA-06 EXPLAIN budgets' own isolation law), then the chain-from-zero
# proofs ×2 (the chain 248 from zero — the THIRTEEN-slot growth tail
# 0236…0248, the plan's "(239)" was plan-time; the 504-catalog head), then
# the chunked DB sweep (smoke + a1–a18 + b1–b3 + c1–c2 + d1–d4 + e1-pos-retail
# + e2-ux-foundation + e3–e8 the 063 localization parts + the SEVEN 064
# AI parts e9–e15 + the ELEVEN 065 growth parts e16–e26:
# foundation-isolation · referral-loop · partner-consent-teeth-program ·
# partner-consent-teeth-portal · telemetry-privacy · health ·
# analytics-reconciliation-revenue · analytics-reconciliation-adoption ·
# campaigns · public-surfaces · conversion). The unit/CLI battery (part 2
# of the wave) is NOT this script's scope — this script ends after Phase 3.
# Progress rides progress-w282.log.
#
# THE W-282 ADAPTATION vs the W-264 sweep (disclosed, every diff): the
# envelope/progress paths to phase065-w282, the chain head 0234 → 248
# (rendered LIVE from apps/api/migrations/meta/_journal.json at sweep
# start — never a hardcoded stale-number copy; the 13-slot growth tail,
# the plan's "(239)" was plan-time), the chain harness file
# (chain-from-zero-w264.mjs → chain-from-zero-w282.mjs, port base 16075 —
# the collision-avoidance ladder's next rung after the W-264 base 16065),
# and the ELEVEN new parts e16–e26 appended to Phase 3's part list (the
# 065 growth DB specs — 63 parts → 74; the coverage 462 → 476 files, the
# FOURTEEN uncovered growth/ux specs every one exactly-once — the known
# cross-seed colliders isolated per the collision law, the W-279/280/281
# proven pairs the only groupings; the FIVE standing isolate
# dual-coverages from the W-264 precedent unchanged). Everything else
# verbatim — the strict sequence, the shared-state-file law (never two DB
# runs concurrently), the verdict law (every verdict from run-part.sh's
# parsed summary, never the exit code alone).
set -u
ROOT="/home/z/ERP_Sys"
EVID="$ROOT/audit-evidence/phase065-w282"
PROG="$EVID/progress-w282.log"
export PATH="$HOME/.local/bin:$PATH"

log() { echo "[$(date -u +%H:%M:%S)] $*" | tee -a "$PROG"; }

cd "$ROOT" || exit 2
CHAIN_N=$(python3 -c "import json; print(len(json.load(open('apps/api/migrations/meta/_journal.json'))['entries']))")
log "W-282 sweep start — the 504-catalog head (the chain ${CHAIN_N}, the 065 growth parts folded in: e16–e26)"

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

# ── Phase 2: THE CHAIN-FROM-ZERO PROOFS (×2 — the chain 248 from zero) ───────
log "PHASE 2 — the chain-from-zero proofs (the chain ${CHAIN_N} from zero, twice)"
cd "$ROOT" || exit 2
for run in 1 2; do
  if pnpm exec tsx "$EVID/chain-from-zero-w282.mjs" "$run" > "$EVID/chain-from-zero-$run.log" 2>&1; then
    log "  chain-from-zero-$run GREEN: $(grep -o 'CHAIN_[0-9]*_APPLIED.*' "$EVID/chain-from-zero-$run.log" | tail -1)"
  else
    log "  chain-from-zero-$run FAILED"
  fi
done

# ── Phase 3: THE CHUNKED DB SWEEP (the full 476-file discipline) ─────────────
log "PHASE 3 — the chunked DB sweep (smoke + a1–a18 + b1–b3 + c1–c2 + d1–d4 + e1-pos-retail + e2-ux-foundation + e3–e8 the 063 localization parts + e9–e15 the 064 AI parts + e16–e26 the 065 growth parts)"
cd "$ROOT" || exit 2
CHUNKS="chunk-smoke chunk-a1 chunk-a2 chunk-a3 chunk-a4 chunk-a5 chunk-a6 chunk-a7 chunk-a8 chunk-a9 chunk-a10 chunk-a11 chunk-a12 chunk-a13 chunk-a14 chunk-a15 chunk-a16 chunk-a17 chunk-a18 chunk-b1 chunk-b2 chunk-b3 chunk-c1 chunk-c2 chunk-d1 chunk-d2 chunk-d3 chunk-d4 e1-pos-retail e2-ux-foundation e3-localization-foundation e4-season-packs e5-season-comparison e6-islamic-finance e7-islamic-finance-g79 e8-yemen-worksheets e9-ai-foundation e10-ai-guardrails e11-ai-copilot e12-ai-ocr e13-ai-intake e14-ai-suggesters e15-ai-assists-report e16-foundation-isolation e17-referral-loop e18-partner-consent-teeth-program e19-partner-consent-teeth-portal e20-telemetry-privacy e21-health e22-analytics-reconciliation-revenue e23-analytics-reconciliation-adoption e24-campaigns e25-public-surfaces e26-conversion"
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

log "W-282 sweep COMPLETE (phases 1–3) — the unit/CLI battery + typecheck + lint stand in the wave's part 2 (NOT this script's scope)"
