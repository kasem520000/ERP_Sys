# PHASE-060 W-174 — THE FOUNDATION (T-01 — the six migration slots + the mirror + the grants + the isolation + the budgets)

The wave's envelope: `audit-evidence/phase060-w174/` — every log same-session at the
W-173 plan head `ecc77663` + this wave's own changes.

## The delivery

| The piece | The evidence |
|---|---|
| THE SIX MIGRATION SLOTS 0201–0206 | `crm_core` (the stage ladder + opportunities + the campaigns family) · `sales_targets` (targets + territories + assignments + forecasts) · `pricing_depth` (agreements + rules + channels + rebates + accruals + the ADDITIVE campaigns.channel_id) · `sales_fulfillment` (drop_ship_links + the ADDITIVE delivery-note scheduling trio) · `portal_credit` (portal_accounts + partner_credit_scores) · `crm_grants` (the ELEVEN keys + the TWO flags) — every slot RLS-complete (ENABLE + FORCE + apply_tenant_policy + purge paths) + grants + bilingual COMMENTs + the schema_version marker |
| THE CHAIN-FROM-ZERO ×2 | **CHAIN_206_APPLIED** both runs — schema_version=206 · journal=206 · governance 17/17 · **crm-depth 17/17** · check-rls exit=0 — **465 catalog tables** (448 → 465, +17) (`chain-from-zero-{1,2}.log`) |
| THE DRIFT CLI | **453 = 453** (442 → 453, the ELEVEN keys — zero-drift from the first increment; both PERMISSION_SEED_MIGRATIONS copies extended in the SAME change) |
| THE ID-LEDGER | **0 errors** — implemented G 74 · INV 42 · BR 108 unchanged (the 060 reservations G-75…G-76 + INV-043 verified untouched) |
| THE A-SUITE ISOLATION | **2,621 GREEN** (2,538 + the SEVENTEEN tables' generated arms) — the registry + the seeds + the OWN_ROW pairs + the MISMATCHED_INSERT arms ALL in the SAME increment (the 059 W-168 missed-triple lesson honored from the FIRST increment) (`isolation-a-suite-w174.log`) |
| THE OA-06 EXPLAIN BUDGETS | **14/14 GREEN** — P1 the stage ladder · P2 the pipeline aggregation · P3 THE RESOLUTION HOT PATH · P4 the formula scan · P5 the channel unique · P6a/P6b the campaign ROI pair · P7 the target board · P8 the territory resolution · P9 the rebate sweep · P10 the drop-ship lane · P11 the forecast lookup · P12 the portal token unique · P13 the credit history (`explain-budgets-w174.log`; `crm-depth-explain-budgets.db.spec.ts`) |
| THE PIN SITES | `identity-flows` 442 → 453 · `api-key-lifecycle` 442 → 453 — both in the SAME increment (the W-134/W-170 pin-site class, honored from the FIRST increment) |
| THE DRIFT/DOCS CLIS | permissions-drift 453 = 453 · id-ledger 0 errors · docs:validate 35/35 |
| typecheck · lint | **8/8 + 8/8** sequential forced (the heap ceiling 2560 — the §0a disclosure) |
| THE UNIT BATTERY | api **1,455 GREEN** (the standing count intact — migrations.spec + permissions-drift.spec + the configuration module 146 GREEN in the same session) |

## The wave's honest catches (each self-caught, repaired + re-proven in the same increment)

1. **THE ISOLATION-SEED TOKEN-HASH LENGTHS**: the first A-suite run failed at
   seedFixtures — the portal_accounts fixture hashes/salts were 66/58/34 chars
   against the char(64)/char(32) columns ("value too long"). Repaired with the
   exact-length literals ('6a'×32 etc.); the suite re-proven whole (2,621 GREEN).
2. **THE CORPUS SRF SYNTAX**: the first explain run failed at the targets insert —
   `lg.n` is not a column reference for a bare `generate_series(0,249) lg` alias
   (single-column SRFs ride the bare alias). Repaired to the bare reference.
3. **THE DROP-SHIP CORPUS SHAPE FLOOR**: the corpus seeded SHIPPED rows without
   ship_confirmed_at + cogs_journal_id — the CHECK refused (the CHECK works,
   the honest proof by construction). Repaired to the CANCELLED/PENDING mix.
4. **THE MISSING PROBE-CAMPAIGN INSERT**: the corpus-spreading edit dropped the
   single probe-campaign insert — the members' FK refused. Repaired + the
   campaign-costs spread bounded (% 29 — never an out-of-range campaign id).
5. **THE PLANNER-SELECTIVITY LAW (the 050/059 world-building lesson re-learned)**:
   the first probes against single-parent corpora (all 3000 members on ONE
   campaign; all 3000 agreements on ONE item; all 2000 rules on ONE list; all
   2000 scores on ONE partner) matched 100% of the table — the planner chose
   seq scans CORRECTLY. Repaired by spreading the corpora (30 items × 100
   agreements; 20 lists × 100 rules; 30 campaigns × 100 members; 2000
   partners × 1 score + 50 on the probe); P1's planner choice (the (tenant,
   position) UNIQUE over the (tenant, is_active, position) index — both serve
   the ordered ladder) accepted as the honest either-index law; P12's probe
   precomputed to a literal (the immutable-function fold at plan time).
6. **THE P12 EXPLAIN-FOLD**: `md5('1') || md5('2')` rode a one-time filter
   instead of the folded constant probe — precomputed to the literal.

The exit-code pathology law held all session: every DB-suite verdict read from
the PARSED SUMMARY (the first isolation run printed exit 0 with the failure
inside — the W-170 hardened-runner law).
