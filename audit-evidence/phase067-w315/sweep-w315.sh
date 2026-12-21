#!/usr/bin/env bash
# W-315 THE FULL LOCAL GATES (DB side) — the master sweep (the W-298
# discipline verbatim, adapted): the 067 standing set standalone-first (the
# THIRTY-EIGHT W-314-family suites: the TEN 067 ifrs-ownership engines +
# the NINE standing 066 ifrs engines + the FOURTEEN count-bumped registry
# families + the NCI-extended inv-026 consolidation suite + the FOUR
# tenancy neighbors — the wave ledger's own standing set, each per-file
# standalone-first), then the pre-isolation mandate (the TWENTY standalone
# isolates — the NINETEEN standing + isolate-pos-explain, the OA-06 EXPLAIN
# budgets' own isolation law), then the chain-from-zero proofs ×2 (the chain
# 265 from zero — the live journal the authority), then the chunked DB
# sweep (smoke + a1–a18 + b1–b3 + c1–c2 + d1–d4 + e1-pos-retail +
# e2-ux-foundation + e3–e8 the 063 localization parts + the SEVEN 064 AI
# parts e9–e15 + the ELEVEN 065 growth parts e16–e26 + the NINE 066 ifrs
# parts e27–e35 + THE TEN 067 ifrs-ownership parts e36–e45: combination ·
# combination-posting · contingent-consideration · sbp · db-plans ·
# actuarial · hyperinflation · nci · xbrl · ownership-disclosure-reports —
# the A1–A10 re-proof rides chunk-smoke [the generated tenancy suite + the
# migrations re-apply], the append-only/SoD/designation-gate/XBRL-block
# teeth ride their own e-parts). The unit/CLI battery (parts 4–6 of the
# wave) is NOT this script's scope — this script ends after Phase 4.
# Progress rides progress-w315.log.
#
# THE W-315 ADAPTATION vs the W-298 sweep (disclosed, every diff): the
# envelope/progress paths to phase067-w315, the chain head 259 → 265
# (rendered LIVE from apps/api/migrations/meta/_journal.json at sweep start
# — never a hardcoded stale-number copy; the SIX-slot 067 tail 0260…0265),
# the chain harness file (chain-from-zero-w298.mjs →
# chain-from-zero-w315.mjs, port base 16095 — the collision-avoidance
# ladder's next rung after the W-298 base 16085), PHASE 0 (the 38 standing
# W-314-family suites standalone-first — this wave's own set per the
# master plan's "the 067 standing set standalone-first" reading), and the
# TEN new 067 ifrs-ownership parts e36–e45 appended to Phase 4's part list
# (83 → 93 parts; the coverage 485 → 495 files, the TEN 067 specs every
# one exactly-once). Everything else verbatim — the strict sequence, the
# shared-state-file law (never two DB runs concurrently), the verdict law
# (every verdict from run-part.sh's parsed summary, never the exit code
# alone).
set -u
ROOT="/home/z/ERP_Sys"
EVID="$ROOT/audit-evidence/phase067-w315"
PROG="$EVID/progress-w315.log"
export PATH="$HOME/.local/bin:$PATH"

log() { echo "[$(date -u +%H:%M:%S)] $*" | tee -a "$PROG"; }

cd "$ROOT" || exit 2
CHAIN_N=$(python3 -c "import json; print(len(json.load(open('apps/api/migrations/meta/_journal.json'))['entries']))")
log "W-315 sweep start — the 528-catalog head (the chain ${CHAIN_N}, the TEN 067 ifrs-ownership parts folded in: e36–e45)"

# ── Phase 0: THE 066 STANDING SET STANDALONE-FIRST (the W-297 family, 27 suites) ──
log "PHASE 0 — the 067 standing set standalone-first (the TEN 067 ifrs-ownership engines + the NINE standing 066 ifrs engines + the FOURTEEN count-bumped families + the NCI-extended inv-026 consolidation suite + the FOUR tenancy neighbors)"
STANDING="src/__db__/ifrs/combination.db.spec.ts src/__db__/ifrs/combination-posting.db.spec.ts src/__db__/ifrs/contingent-consideration.db.spec.ts src/__db__/ifrs/sbp.db.spec.ts src/__db__/ifrs/db-plans.db.spec.ts src/__db__/ifrs/actuarial.db.spec.ts src/__db__/ifrs/hyperinflation.db.spec.ts src/__db__/ifrs/nci.db.spec.ts src/__db__/ifrs/xbrl.db.spec.ts src/__db__/ifrs/ownership-disclosure-reports.db.spec.ts src/__db__/ifrs/related-party.db.spec.ts src/__db__/ifrs/grants.db.spec.ts src/__db__/ifrs/held-for-sale.db.spec.ts src/__db__/ifrs/impairment.db.spec.ts src/__db__/ifrs/goodwill.db.spec.ts src/__db__/ifrs/provisions.db.spec.ts src/__db__/ifrs/going-concern.db.spec.ts src/__db__/ifrs/ecl.db.spec.ts src/__db__/ifrs/disclosure-reports.db.spec.ts src/__db__/reporting/golden.spec.ts src/__db__/reporting/industry-018.spec.ts src/__db__/reporting/industry-019.spec.ts src/__db__/accounting/depth-reports.db.spec.ts src/__db__/ai/activity-report.db.spec.ts src/__db__/analytics/reports.db.spec.ts src/__db__/api_platform/proof-pack.db.spec.ts src/__db__/payments/proof-pack.db.spec.ts src/__db__/cmms/cmms-reports.db.spec.ts src/__db__/governance/reports.db.spec.ts src/__db__/localization/season-comparison.db.spec.ts src/__db__/localization/yemen-worksheets.db.spec.ts src/__db__/quality/quality-reviews-hazards.db.spec.ts src/__db__/trade/trade-reports.db.spec.ts src/__db__/consolidation/inv-026-reconciliation.spec.ts src/__db__/tenancy-provisioning.db.spec.ts src/__db__/tenancy-http.db.spec.ts src/__db__/accounting/closing-checklist.db.spec.ts src/__db__/pos/gift-card-liability.db.spec.ts"
cd "$ROOT/apps/api" || exit 2
for spec in $STANDING; do
  name=$(basename "$spec" .db.spec.ts | sed 's/\.spec$//')
  if pnpm test:db "$spec" > "$EVID/standing-$name.log" 2>&1; then
    SUM_FAIL=0
  else
    SUM_FAIL=1
  fi
  if grep -qE "^[[:space:]]*Tests[[:space:]]+[^0-9]*[1-9][0-9]*[[:space:]]+(failed|skipped)" "$EVID/standing-$name.log"; then SUM_FAIL=1; fi
  if grep -q "Unhandled Error" "$EVID/standing-$name.log"; then SUM_FAIL=1; fi
  if [ "$SUM_FAIL" -eq 0 ]; then
    echo "EXIT=0 VERDICT=GREEN" >> "$EVID/standing-$name.log"
    log "  standing-$name GREEN: $(grep -E '^ *Tests ' "$EVID/standing-$name.log" | tail -1 | tr -s ' ')"
  else
    echo "VERDICT=RED" >> "$EVID/standing-$name.log"
    log "  standing-$name FAILED"
  fi
done

# ── Phase 1: THE PRE-ISOLATION MANDATE (the TWENTY standalone) ────────────────
log "PHASE 1 — the pre-isolation mandate (the NINETEEN standing isolates + isolate-pos-explain, standalone)"
cd "$ROOT" || exit 2
ISOLATES="soak fcm email cmms-sweep quality-sweep trade-sweep workflow-sweep guarantees-sweep tax-sweep webhook-sweep store-import carrier-poll bank-feed-fetch schedule-delivery-sweep alert-eval-sweep kpi-snapshot-sweep retention-sweep ldap-sync fraud-eval-sweep pos-explain"
for iso in $ISOLATES; do
  if bash "$EVID/run-part.sh" "isolate-$iso" > /dev/null 2>&1; then
    log "  isolate-$iso GREEN: $(grep -E '^ *Tests ' "$EVID/db-isolate-$iso.log" | tail -1 | tr -s ' ')"
  else
    log "  isolate-$iso FAILED"
  fi
done

# ── Phase 2: THE CHAIN-FROM-ZERO PROOFS (×2 — the chain 259 from zero) ───────
log "PHASE 2 — the chain-from-zero proofs (the chain ${CHAIN_N} from zero, twice)"
cd "$ROOT" || exit 2
for run in 1 2; do
  if pnpm exec tsx "$EVID/chain-from-zero-w315.mjs" "$run" > "$EVID/chain-from-zero-$run.log" 2>&1; then
    log "  chain-from-zero-$run GREEN: $(grep -o 'CHAIN_[0-9]*_APPLIED.*' "$EVID/chain-from-zero-$run.log" | tail -1)"
  else
    log "  chain-from-zero-$run FAILED"
  fi
done

# ── Phase 3/4: THE CHUNKED DB SWEEP (the full 485-file discipline) ────────────
log "PHASE 3 — the chunked DB sweep (smoke + a1–a18 + b1–b3 + c1–c2 + d1–d4 + e1-pos-retail + e2-ux-foundation + e3–e8 the 063 localization parts + e9–e15 the 064 AI parts + e16–e26 the 065 growth parts + e27–e35 the 066 ifrs parts + e36–e45 the 067 ifrs-ownership parts)"
cd "$ROOT" || exit 2
CHUNKS="chunk-smoke chunk-a1 chunk-a2 chunk-a3 chunk-a4 chunk-a5 chunk-a6 chunk-a7 chunk-a8 chunk-a9 chunk-a10 chunk-a11 chunk-a12 chunk-a13 chunk-a14 chunk-a15 chunk-a16 chunk-a17 chunk-a18 chunk-b1 chunk-b2 chunk-b3 chunk-c1 chunk-c2 chunk-d1 chunk-d2 chunk-d3 chunk-d4 e1-pos-retail e2-ux-foundation e3-localization-foundation e4-season-packs e5-season-comparison e6-islamic-finance e7-islamic-finance-g79 e8-yemen-worksheets e9-ai-foundation e10-ai-guardrails e11-ai-copilot e12-ai-ocr e13-ai-intake e14-ai-suggesters e15-ai-assists-report e16-foundation-isolation e17-referral-loop e18-partner-consent-teeth-program e19-partner-consent-teeth-portal e20-telemetry-privacy e21-health e22-analytics-reconciliation-revenue e23-analytics-reconciliation-adoption e24-campaigns e25-public-surfaces e26-conversion e27-related-party e28-grants e29-held-for-sale e30-impairment e31-goodwill e32-provisions e33-going-concern e34-ecl e35-disclosure-reports e36-combination e37-combination-posting e38-contingent-consideration e39-sbp e40-db-plans e41-actuarial e42-hyperinflation e43-nci e44-xbrl e45-ownership-disclosure-reports"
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

log "W-298 sweep COMPLETE (phases 0–3) — the unit/CLI battery + typecheck + lint stand in the wave's parts 4–6 (NOT this script's scope)"
