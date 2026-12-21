#!/usr/bin/env bash
# W-331 THE FULL LOCAL GATES (DB side) — the master sweep (the W-315
# discipline verbatim, adapted): the 068 standing set standalone-first (the
# TEN 068 writer-suite batteries: W-320 allocation-schedule · W-321 the
# deferred-revenue pair [the accounting balances battery + the sales
# deferral-routing battery] · W-322 revenue-recognition · W-323 the prepaid
# pair [the accounting coverage battery + the purchasing routing battery] ·
# W-324 the accrual auto-reversal pair [unit + DB] · W-325 recurring
# invoices [unit + DB] · W-326 standing orders [unit + DB] · W-327
# subscription depth · W-328 contract balances [unit + DB] · W-329 the
# goldens + the RLS suite — each wave's own battery one part, standalone
# first, the lane-aware runner carrying the 068 writer waves' UNIT specs the
# 067 runner could not run), then the pre-isolation mandate (the TWENTY
# standing isolates, unchanged), then the chain-from-zero proofs ×2 (the
# chain 271 from zero — the live journal the authority), then the chunked DB
# sweep (smoke + a1–a18 + b1–b3 + c1–c2 + d1–d4 + e1-pos-retail +
# e2-ux-foundation + e3–e8 the 063 localization parts + the SEVEN 064 AI
# parts e9–e15 + the ELEVEN 065 growth parts e16–e26 + the NINE 066 ifrs
# parts e27–e35 + the TEN 067 ifrs-ownership parts e36–e45 + THE SIX 068
# accrual/recurring parts e46–e51: accrual-auto-reversal ·
# recurring-invoices · standing-orders · contract-balances ·
# accrual-goldens · accrual-family-rls — the A1–A10 re-proof incl. every
# new table rides chunk-smoke [the registry-driven generated tenancy suite
# covering the SEVEN + the migrations re-apply at the 271 head], the
# exactly-once/amendment/rating-floor teeth ride their own e-parts and the
# standing writer batteries). The unit/CLI battery (parts 4–6 of the wave)
# is NOT this script's scope — this script ends after Phase 4. Progress
# rides progress-w331.log.
#
# THE W-331 ADAPTATION vs the W-315 sweep (disclosed, every diff): the
# envelope/progress paths to phase068-w331; the chain head 266 → 271
# (rendered LIVE from apps/api/migrations/meta/_journal.json at sweep start
# — never a hardcoded stale-number copy; the FOUR-slot W-319 tail
# 0267…0270 + the W-327 0271 escalation slot, the 068 head's own shape);
# the chain harness file (chain-from-zero-w315.mjs →
# chain-from-zero-w331.mjs, port base 16125 — the collision-avoidance
# ladder's next rung after the W-319 16105 and the W-327 16115); PHASE 0
# RE-AUTHORED (the 067 Phase 0 ran its 38 standing DB suites inline with
# `pnpm test:db`; the W-331 Phase 0 runs the TEN 068 writer-suite parts via
# run-part.sh — the 068 writer waves' batteries are UNIT specs under
# src/modules/** which the DB config's include filter would silently skip,
# so the batteries ride the lane-aware part runner [parts.json keys
# w320…w329] instead of the inline DB invocation — the dispatch's own
# "the standing-set standalone parts" letter); the SIX new 068 parts
# e46–e51 appended to Phase 3's part list (93 → 99 chunk-list parts; the
# parts.json 93 → 109 keys [+10 standing +6 e-parts]; the coverage 495 →
# 501 files, every live src/__db__ spec exactly-once). Everything else
# verbatim — the strict sequence, the shared-state-file law (never two DB
# runs concurrently), the verdict law (every verdict from run-part.sh's
# parsed summary, never the exit code alone).
set -u
ROOT="/home/z/ERP_Sys"
EVID="$ROOT/audit-evidence/phase068-w331"
PROG="$EVID/progress-w331.log"
export PATH="$HOME/.local/bin:$PATH"

log() { echo "[$(date -u +%H:%M:%S)] $*" | tee -a "$PROG"; }

cd "$ROOT" || exit 2
CHAIN_N=$(python3 -c "import json; print(len(json.load(open('apps/api/migrations/meta/_journal.json'))['entries']))")
log "W-331 sweep start — the 535-catalog head (the chain ${CHAIN_N}, the SIX 068 accrual/recurring parts folded in: e46–e51 + the TEN 068 writer-suite standing parts w320–w329)"

# ── Phase 0: THE 068 STANDING SET STANDALONE-FIRST (the W-315 "Phase 0
#    standing set" pattern — the 068 writer waves' own batteries, one part
#    per writer suite, standalone before everything else) ──────────────────
log "PHASE 0 — the 068 standing set standalone-first (the TEN writer-suite batteries W-320…W-329: the allocation engine + the deferred-revenue pair + the recognition + the prepaid pair + the accrual auto-reversal pair + the recurring invoices + the standing orders + the subscription depth + the contract balances + the goldens/RLS)"
cd "$ROOT" || exit 2
STANDING068="w320-allocation-schedule w321-deferred-revenue w322-revenue-recognition w323-prepaid-expense w324-accrual-auto-reversal w325-recurring-invoices w326-standing-orders w327-subscription-depth w328-contract-balances w329-accrual-goldens"
for part in $STANDING068; do
  if bash "$EVID/run-part.sh" "$part" > /dev/null 2>&1; then
    SLOG=$(ls "$EVID"/unit-"$part".log "$EVID"/db-"$part".log 2>/dev/null | head -1)
    log "  standing068 $part GREEN: $(grep -E '^ *Tests ' "$SLOG" | tail -1 | tr -s ' ')"
  else
    log "  standing068 $part FAILED"
  fi
done

# ── Phase 1: THE PRE-ISOLATION MANDATE (the TWENTY standalone) ────────────────
log "PHASE 1 — the pre-isolation mandate (the TWENTY standing isolates, standalone)"
cd "$ROOT" || exit 2
ISOLATES="soak fcm email cmms-sweep quality-sweep trade-sweep workflow-sweep guarantees-sweep tax-sweep webhook-sweep store-import carrier-poll bank-feed-fetch schedule-delivery-sweep alert-eval-sweep kpi-snapshot-sweep retention-sweep ldap-sync fraud-eval-sweep pos-explain"
for iso in $ISOLATES; do
  if bash "$EVID/run-part.sh" "isolate-$iso" > /dev/null 2>&1; then
    log "  isolate-$iso GREEN: $(grep -E '^ *Tests ' "$EVID/db-isolate-$iso.log" | tail -1 | tr -s ' ')"
  else
    log "  isolate-$iso FAILED"
  fi
done

# ── Phase 2: THE CHAIN-FROM-ZERO PROOFS (×2 — the chain 271 from zero) ───────
log "PHASE 2 — the chain-from-zero proofs (the chain ${CHAIN_N} from zero, twice — the W-327 head's own verification block re-pinned at port base 16125)"
cd "$ROOT" || exit 2
for run in 1 2; do
  if pnpm exec tsx "$EVID/chain-from-zero-w331.mjs" "$run" > "$EVID/chain-from-zero-$run.log" 2>&1; then
    log "  chain-from-zero-$run GREEN: $(grep -o 'CHAIN_[0-9]*_APPLIED.*' "$EVID/chain-from-zero-$run.log" | tail -1)"
  else
    log "  chain-from-zero-$run FAILED"
  fi
done

# ── Phase 3/4: THE CHUNKED DB SWEEP (the full 501-file discipline) ────────────
log "PHASE 3 — the chunked DB sweep (smoke + a1–a18 + b1–b3 + c1–c2 + d1–d4 + e1-pos-retail + e2-ux-foundation + e3–e8 the 063 localization parts + e9–e15 the 064 AI parts + e16–e26 the 065 growth parts + e27–e35 the 066 ifrs parts + e36–e45 the 067 ifrs-ownership parts + e46–e51 the 068 accrual/recurring parts)"
cd "$ROOT" || exit 2
CHUNKS="chunk-smoke chunk-a1 chunk-a2 chunk-a3 chunk-a4 chunk-a5 chunk-a6 chunk-a7 chunk-a8 chunk-a9 chunk-a10 chunk-a11 chunk-a12 chunk-a13 chunk-a14 chunk-a15 chunk-a16 chunk-a17 chunk-a18 chunk-b1 chunk-b2 chunk-b3 chunk-c1 chunk-c2 chunk-d1 chunk-d2 chunk-d3 chunk-d4 e1-pos-retail e2-ux-foundation e3-localization-foundation e4-season-packs e5-season-comparison e6-islamic-finance e7-islamic-finance-g79 e8-yemen-worksheets e9-ai-foundation e10-ai-guardrails e11-ai-copilot e12-ai-ocr e13-ai-intake e14-ai-suggesters e15-ai-assists-report e16-foundation-isolation e17-referral-loop e18-partner-consent-teeth-program e19-partner-consent-teeth-portal e20-telemetry-privacy e21-health e22-analytics-reconciliation-revenue e23-analytics-reconciliation-adoption e24-campaigns e25-public-surfaces e26-conversion e27-related-party e28-grants e29-held-for-sale e30-impairment e31-goodwill e32-provisions e33-going-concern e34-ecl e35-disclosure-reports e36-combination e37-combination-posting e38-contingent-consideration e39-sbp e40-db-plans e41-actuarial e42-hyperinflation e43-nci e44-xbrl e45-ownership-disclosure-reports e46-accrual-auto-reversal e47-recurring-invoices e48-standing-orders e49-contract-balances e50-accrual-goldens e51-accrual-family-rls"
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

log "W-331 sweep COMPLETE (phases 0–3) — the unit/CLI battery + typecheck + lint stand in the wave's parts 4–6 (NOT this script's scope)"
