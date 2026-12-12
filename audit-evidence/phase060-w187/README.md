# PHASE-060 W-187 — THE CREDIT SCORING (T-14 — the 039 complement; the standing order honored — this step pushed at its own completion)

The wave's envelope: `audit-evidence/phase060-w187/` — every gate
same-session on the W-186 head `242845c4` + this wave's own changes.

## The fresh-container recovery (the §0a class, the SIXTH occurrence, disclosed in full)

The sandbox environment was purged between sessions again — the previous
clone gone, node_modules gone, the pnpm shim gone. The recovery, executed
before this wave's first line: the fresh clone on the owner's credentials
to `/home/z/my-project/ERP_Sys` (the stale W-178-era tree renamed aside
untouched — `ERP_Sys_stale_w178_20261212`, its uncommitted 060 work
verified fully redundant against the pushed remote first) → the pnpm
shim (`/usr/lib/node_modules/corepack/dist/pnpm.js → ~/.local/bin/pnpm`)
→ `pnpm install --frozen-lockfile` (clean, 23.7s, no lockfile drift) →
the Playwright browsers verified present (`chromium-1200` +
`chromium_headless_shell-1200` survived the purge). The remote verified
FIRST: `main @ 242845c4` = the W-186 head; the local = remote confirmed
by the fresh clone; the standing CLIs green at the fresh head BEFORE the
first line: docs:validate 35/35 · id-ledger 0 errors (implemented G 76 ·
INV 43 · BR 108) · the drift 454 = 454.

## The delivery

| The piece | The evidence |
|---|---|
| `credit-score.store.ts` | The ONLY writer of the 0205 `partner_credit_scores` register (the append-only score history — one row per compute, never mutated) + the factor reads: the payment-behavior fold (the on-time share over the POSTED CREDIT invoices in the 365-day lookback — the standing POSTED receipt/payment + note-owned allocation idiom; an UNDATED settlement counts in the settled denominator but NEVER witnesses on-time) · the open-AR aging fold (the arOpenItemsAsOf allocation idiom, the allocations carried to base at the journal's own stored rate INV-008, the five days-past-due buckets — whole-UTC days) · the register/history/profile reads · the OPEN credit-review task probe (the dedupe law — the substrate's own read, never a second task table) · the sweep workset (the CUSTOMERs with posted-credit activity — the honest bound) |
| `credit-scoring-service.ts` | **THE PURE DERIVATION** (`deriveCreditScore` — Decimal end-to-end per ADR-0009: the shares at 2dp half-up, the renormalizing fold over the PRESENT factors, the INTEGER 0–100 score half-up at 0dp — the register's own column; the weights 40 payment behavior · 30 exposure · 30 aging; the class bands A ≥ 85 · B ≥ 70 · C ≥ 50 · D < 50) + THE TRIGGER LAWS (exposure ≥ 90% · aged past 60 days · on-time < 60% when history exists · class D → ONE review task through the CRM module's OWN TaskService — relatedType PARTNER, the standing `Credit review —` prefix, deduped while an OPEN task stands; the re-arm on completion) + **THE CLASS FLIP through the 039 path** (DunningService.recordReview — its validation, its `sales.credit_review_recorded` audit event, its blocked-class notification; ONLY on a change — a standing class never re-flips) + the audit event `sales.credit_score_computed` per compute |
| The sweep job | `credit-scoring-sweep.job.ts` — the pg-boss queue `crm.credit-scoring-sweep`, cron 55 2 * * * (AFTER the dunning 2:45 + warranty 2:50 sweeps, BEFORE the task reminders at 5:30 — a review task minted here gets its reminder the same morning); the crm.depth entitlement gate (the dunning-sweep precedent); bounded 200/tenant/run; the per-partner catch never aborts the pass; registered in CrmModule.onModuleInit (the degraded-boot discipline) |
| The controller | `credit-scoring.controller.ts` — the FOUR routes on the sales family prefix (the W-185 forecast path settlement, verbatim: the engine lives in the CRM module — the review tasks ride the SAME module's TaskService, crm already imports sales so the 039 DunningService.recordReview is in-module-injectable, the graph stays acyclic): the register list + the bounded sweep + the per-partner append-only history + the compute act — the static sweep route BEFORE the :partnerId pipes (the nest route-order law); zod floors; `partners.credit_scoring` + `crm.depth` on every route |
| ROUTE_PERMISSIONS | **1,689 → 1,693** (the FOUR routes, the dated note at the insertion site — keys-seed-first honored: the 0206 seed landed at W-174, the routes bind it in this service wave) |
| The error family | `CreditScoreNotFoundError` (the A7 404 — unknown == foreign on the partner read) + `CreditScoreInputInvalidError` (the 422 floors) — **BOTH REGISTERED IN THE ERROR FILTER IN THE SAME INCREMENT** (the W-186 drift-class lesson's own letter, honored the first time) |
| THE WEB PLANE | `partner-credit-console.tsx` (the register table — the score/class badges on the closed two-tone registry, the honest N/A badges for the absent factors, the trigger badges, the aged-31+ + open-AR columns, the compute dialog with the customer picker, the history drill, the sweep action — the percents through Decimal half-up per ADR-0009, never a JS float round) + the page at `/{locale}/partners/credit` (the 401 redirect, the 403 forbidden ErrorState, the picker pool degrading to empty) + the NAV row `partners.credit` (**NAV_ITEMS 186 → 187**, the partners group's fourth row, the `shield` registry icon, the crm.depth gate) + the THREE nav-count pin copies extended with the dated note + the app-shell EXACT crumb entry (the partners/:id dynamic rule never swallows the console) + i18n **+29 ×2 (10,141 → 10,170 = 10,170 BY BOTH COUNTS)** |
| THE DOCS | SALES_AND_CRM.md §10 (the credit-scoring canon: the complements law, the three factors + weights, the renormalization, the bands, the trigger laws, the register + the sweep, the operations) + **the W-186 backfill §9** (the binding-at-the-delivery repair, disclosed — the W-186 wave shipped without its section; reconstructed from the delivered record in the same increment) + BUSINESS_RULES.md **the BR-001 extension** (the automated review triggers — the existing id's wording extended, never a new BR) |
| THE REPAIRED ENVELOPE | `audit-evidence/phase060-w186/README.md` — the reconstructed envelope (the same-session evidence rule's own gap, self-caught at this wave's gates pass, disclosed at both the envelope and the SALES_AND_CRM §9 backfill) |

## The gates this session

| The check | The result | The log |
|---|---|---|
| `credit-scoring.db.spec` — S1 THE FACTOR FOLD (the four-invoice fixture: on-time-settled + late-settled + current open + 61-90-aged, against a 10,000 limit → the EXACT score 49 = 40×0.2 + 30×0.7 + 30×(1−1/3), class D, the exact factors bundle, the THREE named triggers, the append-only row + the `sales.credit_score_computed` audit event, ONE review task on the crm_tasks substrate, the score row's task link, **THE CLASS FLIP through the 039 path** — the partner row flipped, the `sales.credit_review_recorded` event, the blocked-class collections notification) · S2 THE DEDUPE + NO-FLIP LAWS (the second compute: the history row mints, NO second task — the OPEN probe dedupes, NO second review event — derived == standing) · S3 THE RE-ARM (the completed task no longer dedupes; the third compute mints the NEW task) · S4 THE RENORMALIZATION (no history + no limit → both factors null → 30/30 → 100 A, NO trigger, NO task, the A-flip still rides the 039 path) · S5 THE A7 + ISOLATION (unknown == foreign — the IDENTICAL typed not-found cross-tenant; the register + history read ZERO rows under the other tenant) · S6 THE SWEEP (the workset bound — the no-activity partner NEVER enters; the recompute converges — flips 0, the standing task linked) | **6/6 GREEN** | — |
| The unit spec `credit-scoring.spec` — the pure derivation's own laws (the weighted fold, THE RENORMALIZATION LAW, the always-present aging factor, the integer class bands pinned at the half-up boundaries, the four named triggers, the clamps) | **10/10 GREEN** | — |
| api typecheck (the heap-ceiling shape — the preview server stopped for the gates window, the §0a law) + api lint | **GREEN · GREEN** | — |
| web typecheck + web lint + the web unit battery + the contracts battery | **GREEN · GREEN · 118 files/627 GREEN (the standing count intact — the THREE nav-count pin copies extended) · 56 GREEN** | — |
| i18n parity | **10,170 = 10,170 + mobile 371 = 371** | — |
| the permissions-drift CLI | **matrix 454 = seed 454 — OK, zero drift** (no new keys — the routes bind the 0206-seeded `partners.credit_scoring`) | — |
| docs:validate | **35/35** | — |
| the id-ledger CLI | **0 errors — implemented G 76 · INV 43 · BR 108 unchanged (no canon ids this wave — the BR-001 row extends the EXISTING id's wording, never a new BR)** | — |

## The wave's honest catches (each self-caught, repaired + re-proven in the same increment)

1. **THE HEAP-CEILING RE-RUN (the §0a class, disclosed):** the first api
   typecheck attempt OOM'd even at the 3200 ceiling with the sandbox
   preview Next.js server running; per the standing law the preview
   server was STOPPED for the gates window (~1 GB freed) and the 2560
   ceiling held — the W-170/§0a shape verbatim, no product change.
2. **THE Math.round LINT LAW (the ADR-0009 floor):** the first draft's
   `round2`/percent renders used JS float rounding — the `no-restricted-
   properties` lint caught BOTH (the engine's fold AND the console's
   percent renders); reworked to the @erp/domain-core Decimal helpers
   (half-up) end-to-end, and the fold tightened to the INTEGER score
   (the 0205 column's own shape) with the unit spec's band pins re-cut
   at the half-up boundaries.
3. **THE SCORE-COLUMN SHAPE FLOOR (self-caught at the derivation
   design):** the first draft returned a 2-dp score against the
   register's INTEGER column — the derivation reworked to the
   integer-at-0dp law BEFORE the first DB run (the spec's 49 = the
   exact integer fold).
4. **THE SU-INSIDE-THE-UoW READ (the fresh-connection law):** the
   fixture's superuser subledger read inside the ambient withTenant
   transaction saw NOTHING (uncommitted rows — the forecasting spec's
   own discipline, re-learned); the posts now return their journal ids
   inside the UoW and the committed reads ride after.
5. **THE RECEIPT FK + POSTED-SHAPE FLOORS:** the direct-SQL receipts
   tripped the `ck_receipts_posted_shape` CHECK (a POSTED row requires
   posted_journal_id + receipt_no), then the `fk_receipts_cash_account`
   FK (the receipts ride the TREASURY cash_accounts register — the GL
   1111 account alone never satisfies it); the fixture now opens the
   treasury account through the AccountService (the sales fixtures' own
   discipline) with the GL account split from the treasury row id
   (INV-004: the posting legs ride the GL leaf, the receipts ride the
   register).
6. **THE FISCAL-PERIOD FLOOR:** the dedicated tenant's posting at
   monthDay(−3) tripped PERIOD_NOT_FOUND (the seedMasterDataBasics
   substrate carries no years) — the forecasting spec's createYear
   discipline (FY{now−1} + FY{now}) added in the same increment.
7. **THE AGING-BUNDLE LEAK (the S1 catch):** the store's aging result
   (with its own openArBase total) leaked whole into the factors
   bundle's aging field — the S1 exact-equality assertion caught it;
   the total now destructures apart (the bundle's aging carries the
   buckets ONLY).

NEXT: W-188 (T-15 — the remaining screens + the web plane: the ⌘K
registration audit (OA-04) + any residual i18n) on this head, then
W-189 (the docs + the FULL local gates).
