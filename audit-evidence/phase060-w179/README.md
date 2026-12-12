# PHASE-060 W-179 — THE VOLUME REBATES (T-06 — the append-only agreements + the G-75 period close + the credit-note settlement)

The wave's envelope: `audit-evidence/phase060-w179/` — every log same-session on
the W-178 head `a7cc02bf` + this wave's own changes.

## The delivery

| The piece | The evidence |
|---|---|
| migration `0207_rebate_purposes.sql` | THE REBATE ACCRUAL PURPOSE PAIR (the 0025 commission-pair precedent verbatim — the plan's six-slot shape carried this SEVENTH data-only slot as the wave's own disclosed delta): the TWO template markers **2195 REBATE_ACCRUAL** (the accrued-rebate LIABILITY) + **5255 REBATE_EXPENSE** (the rebate EXPENSE) — G-75's journal pair through the standing PostingService seam; existing tenants map once, fail-closed `PURPOSE_NOT_MAPPED` until then (the CARD_RECEIVABLE precedent DR-016-02); NEW tenants map at provisioning (provisionCoaTemplate reads the markers). The chain **206 → 207**; ENTITY_CATALOG 465 UNCHANGED (ZERO table delta); the drift 453 UNCHANGED; the manifest + the journal + the migrations spec pins extended in the SAME increment |
| `rebate.store.ts` | The ONLY writer of the 0203 `rebate_agreements` + `rebate_accruals` registers — the append-only version insert + the lifecycle flip (the register's ONE designed mutation), **the one-row-per-(agreement, period) cross-version probe** (an amendment landing between two closes of the same period can never mint a second row), the G-75 posting stamp, the settlement marks (the ck_rebate_accruals_settled_shape floor), + the qualifying-volume reads (the POSTED invoice lines, the item-XOR-category scope, the ix_sales_invoices_tenant_status + ix_sales_invoice_lines_tenant_invoice probes; document-currency sums — the commission-base precedent's own disclosure) |
| `rebate-service.ts` | The append-only ladder (create DRAFT v1 → activate → **amend = a NEW row at row_version + 1 with the previous SUPERSEDED — never an in-place rewrite**; cancel; history immutable) with the scale law (strictly ascending min_qty, rate 0..100, ≤ 20 tiers, the 422 mirrors of the 0203 CHECK floors) + **THE PERIOD CLOSE**: the cumulative-yearly-volume tier ladder (from max(starts_on, Jan-1) through the period end — "as qualification progresses"; below the first threshold NOTHING accrues: no row, no journal), ONE journal per (agreement, period) through the posting seam (source `rebate_accrual:{rowId}:accrual`, DR REBATE_EXPENSE · CR REBATE_ACCRUAL at round₄(qualifying × tier), entry date = the period end, the fingerprints frozen — the recomputation evidence), the whole tenant's close all-or-nothing in ONE UoW, the ALREADY_CLOSED/ZERO skips (INV-013's register-side twin) + **THE SETTLEMENT**: the preview (the rows + the total + the reference invoice's outstanding + the return-window fit + the chosen line — read-only, the phase doc §7 mitigation) → the credit note through the EXISTING plane (create → **the POLICY_ACTOR_ID approval** — the job-card warranty-note precedent → post) with ONE line (qty 1 × the settled total, returnToStock false) → **the companion liability release** (source `rebate_settlement:{noteId}:release`, DR REBATE_ACCRUAL · CR SALES_RETURNS — the SALES_RETURNS leg nets the plane's debit to zero; the pair leaves the standard DR liability · CR AR derecognition) → the rows flip SETTLED — ONE UoW (a failure anywhere leaves NOTHING) |
| `rebate-accrual.job.ts` | The monthly close (pg-boss, `sales.rebate-accrual-close`, cron `5 3 1 * *` — day-1 03:05 UTC, after the nightly 02:45/02:50 sweeps): closes the month that just ended per ACTIVE tenant holding the **crm.depth** entitlement (the depth family's own flag), the per-tenant catch (the degraded-boot discipline), the at-least-once re-fire safe by the one-row law + the engine's source key (the double backstop) |
| `rebates.controller.ts` | **THIRTEEN routes** on the 0206-seeded `sales.rebates` key, feature-gated `crm.depth`: the agreements' list/create/versions/get/activate/amend/cancel + the accruals' list/preview/close/get + the settlements' preview/settle — the static `versions/:no` + `preview` segments declared BEFORE `:id` (the Nest route-order law, the W-178 lesson) |
| ROUTE_PERMISSIONS | **1,642 → 1,655** (the THIRTEEN routes, the dated note at the insertion site) |
| The report contract | **`sales.rebate-accruals`** — the 060 quartet's FIRST contract, **ALL PIN SITES TOGETHER** (the W-148/W-157 law): the catalog row (REPORT_CATALOG §3, registry 152 → 153) + the queries service (`registry/sales/rebates-queries.ts` — the accrual register per agreement × period + **the G-75 GL tie**) + the locator entry (`services.ts`) + the registry list (`index.ts`) + **the window 59 → 60 declared** (the runtime's REGISTERED_PHASE_WINDOW + the dated note) + the THREE reader-copy pins (report-pack-wiring 152 → 153 · reporting-unit ×2) + the KNOWN_PERMISSIONS set's `sales.rebates` row (the §12 convention) — **the G-75 tie as the block-on-fail assertion** (Σ the OPEN rows = the REBATE_ACCRUAL GL balance EXACTLY, or the export blocks) |
| **G-75 ATOMIC** | The canon row + note 27 in JOURNAL_RULES (the table row after G-74 + the delivered-mechanics note: the journal shape, the cumulative ladder, the settlement decomposition, the worked examples 30.0000/120.0000/20.0000) + **the ID_LEDGER 060-row flip** (G-75 IMPLEMENTED at W-179, the 058 binding-at-the-delivery precedent; G-76 + INV-043 stay reserved for their own writer waves W-184/W-185) + **`docs/product/SALES_AND_CRM.md` NEW** (the D-20 canon-doc law: the rebate accounting section lands ATOMIC with the golden — the register model, the tier ladder, the journal shapes, the settlement decomposition, the return-window configuration note, the operations; the delivered-so-far table + the per-wave roadmap) |
| The domain errors | The six-class rebate family in `sales-errors.ts` (REBATE_AGREEMENT_NOT_FOUND/INVALID/STATE · REBATE_ACCRUAL_NOT_FOUND/STATE · REBATE_SETTLED/INVALID — the stable API contracts, the A7 not-founds) |

## The gates this session

| The check | The result | The log |
|---|---|---|
| `rebates.db.spec` — T1a the register floors (the duplicate no, the scope XOR, the scale law, the window order, the A7) · T1b the append-only ladder (the double-activate, the amendment pair, the history immutability, the cancel arms) · T2 **THE PERIOD CLOSE** (the projection preview + the accrual 30.0000 with the journal DR 5255 · CR 2195 exactly + **G-75 #1: the liability = Σ the open rows EXACTLY** + C's honest zero) · T3 **THE SETTLEMENT** (the preview + the credit note CRN through the REAL plane + the companion release journals verified leg-by-leg + **G-75 #2: the settled row derecognized**) · T4 the tier progression (cum 550 → 3% → 120.0000 + the zero-accrual disclosure) · T5 the idempotent re-closes (INV-013: no second rows, no second journals) · T6 the version-in-force law (the amendment mid-year; the Feb row stands on v1; the Mar close reads v2 at 4%, the row bound to the v2 version row) + the scope/partner exclusions (the B-item lines + the other partner's lines never qualify) · S1 the settlement laws (the settled-row refusal, the mixed-agreement refusal, the out-of-window plane law verbatim — zero residue) · S2 **THE FAIL-CLOSED PURPOSE LAW** (the unmapped close posts NOTHING — the rejection ESCAPES the UoW, the all-or-nothing proof; the re-mapped close posts — the payroll failure-pack pattern; **G-75 #5**) · S3 **THE REPORT TIE** (the register rows + the G-75 GL tie EXACT) | **10/10 GREEN** | `rebates.db-w179.log` |
| identity-flows (the owner holds sales.rebates from the 0206 seed, the viewer NONE, the 453 pins) | **21 GREEN** | `identity-flows-w179.log` |
| the migrations + report-pack-wiring + reporting-unit + consolidation-contracts unit specs (the 207-chain pin, the registry 153 pins ×5 copies, the KNOWN_PERMISSIONS parity ×2 sets) | **57 GREEN** |
| the DB-side reporting pin copies (golden + industry-018/019 + analytics/governance reports — the registry 153 pins ×7 more + the shared ALL_KNOWN_PERMISSIONS set) | **41 GREEN** |
| the FULL api unit battery | **115 files · 1,455 GREEN (the standing count intact)** | — |
| the permissions-drift CLI | **matrix 453 = seed 453 — OK, zero drift** | — |
| the id-ledger CLI | **0 errors — implemented G 75 · INV 42 · BR 108** (the G-75 flip verified against the tool; the 060 reservations G-76 + INV-043 untouched) | — |
| docs:validate | **35/35** | — |
| api typecheck (the heap-ceiling shape 2560) + api lint | **GREEN · GREEN** | — |

## The wave's honest catches (each self-caught, repaired + re-proven in the same increment)

1. **THE KNOWN_PERMISSIONS PARITY (the W-134 mirror class, caught by the
   unit spec's registry boot-validation)**: the new contract rode the
   0206-seeded `sales.rebates` key — the reporting-unit spec's own
   known-permission catalog copy lacked it (the registry ↔ seeded-catalog
   parity law); the key added to the set with the dated note, re-proven
   51 GREEN.
2. **THE CONTRACT PARAMS INDEX-SIGNATURE CLASS**: ReportParams is the
   interface + `[key: string]: unknown` — the run()'s first draft read
   `params.yearFrom` as a number and the typecheck refused; the zod
   schema already validates before run() sees them (the kit's own law,
   the returns-dunning comment), so the explicit casts + the comment.
3. **THE PRIVATE-METHOD RETURN-TYPE SELF-REFERENCE**: the preview's first
   draft typed its rows as `Awaited<ReturnType<RebateService.projectClose>>`
   — a private member's type referenced through the class name; the
   CloseProjection interface extracted (the shared-derivation law's own
   shape, INV-043's class applied to the accrual).
4. **THE no-useless-escape TRIPLE**: `[\w\-\/]` in the agreement-no regex
   (three files) — `[\w/-]` (the dash at the class end needs no escape).
5. **THE D-01 DELTA DISCLOSED**: the master plan's §0b six-slot shape
   carried no slot for the rebate purpose pair — the SEVENTH data-only
   slot added with the full disclosure at the migration header + the
   manifest comment + the migrations spec note (the 0025 precedent's
   own class: the commission pair ALSO landed at its feature wave, never
   at the foundation).
6. **THE PREVIOUS-MONTH BUG (self-caught at the write)**: the job's
   first draft returned {year: currentYear, month: 12} for a January
   run — the December-of-the-PREVIOUS-year correction.
7. **THE W-134 MIRROR CLASS, THE FULL SWEEP** (the battery's own catch):
   the registry-153 count pin + the known-permission parity ride SEVEN
   reader copies (report-pack-wiring · reporting-unit ×2 ·
   consolidation-contracts ×2 · golden ×2 · industry-018 · industry-019 ·
   analytics/governance reports ×4 · the shared reporting fixtures'
   ALL_KNOWN_PERMISSIONS) — every copy extended in the SAME increment
   with the dated notes, re-proven 57 + 41 GREEN.
8. **THE COALESCE-EMPTY-SET FORMATTING**: `COALESCE(SUM(x), 0)::text`
   renders "0" for the EMPTY set (an integer literal) — "0.0000"
   everywhere (the G-75 tie's string comparisons are scale-honest).
9. **THE HANDLED-REJECTION-INSIDE-THE-UoW CLASS (the S2 first draft)**:
   the fail-closed arm caught the close's rejection INSIDE the withTenant
   callback — the handled rejection COMMITTED the inserted row (the
   partial state the all-or-nothing law forbids); the fix: the rejection
   ESCAPES the UoW (the production shape — the request middleware rolls
   back), re-proven zero-residue.
10. **THE SINGLE-LINE REFERENCE INVOICE (the S1 out-of-window arm's first
    draft)**: the settlement's credit note consumes qty 1 of the
    reference line — a qty-1 anchor leaves no remaining qty for the
    SECOND settlement arm's preview → the qty-50 anchor (net unchanged
    at 200.0000).

NEXT: W-180 (T-07 — the price agreements + THE RESOLUTION PRECEDENCE ENGINE) on this head.
