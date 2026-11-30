# PHASE-053 — W-56 THE PARTNER NETTING — the wave's evidence envelope

**Delivered 2026-12-02** (T-07, A-09/D-08, G-69; the wave's push under
the standing order «عند الانتهاء من أي خطوة ادفعها إلى المستودع»):

- THE NETTING STORE (`netting.store.ts`): the register's own reads and
  writes over the 0135 tables + THE OPEN-ITEMS READ — the partner's own
  subledger grouped per (source_type, source_id) with the
  journal_lines join identifying the control side (the
  subledgerBalancesOnAccount precedent's own class), the prior
  applications' Σ applied_base pre-aggregated, and the netting's own
  subledger rows EXCLUDED (they are the offset records, never open
  items — the phantom-item catch disclosed below);
- THE NETTING SERVICE (`partner-netting-service.ts`): the dual-role law
  (kind BOTH, typed) + the explicit PAIRS (each pair one AR application
  + its AP counterpart sharing the pair key — one transaction, both
  sides, D-08) + the per-item over-application floor (the fold's
  remainingAfterApplication on the carried-base axis) + the period
  guard (the APPLIED items' own periods OPEN — typed
  NETTING_PERIOD_CLOSED; SOFT_CLOSED/LOCKED refuse) + the per-document
  duplicate floor (the 0135 partial unique's typed face) + G-69 at both
  create and post (the fold's checkZeroSum + checkPairing) + THE
  APPROVAL GATE (the partner_netting_document trigger — the 0136
  widening's own member — through the WorkflowGateway contract, the
  FX-run mid-chain shape verbatim) + THE POST: the offset journal
  through the REAL posting engine (the source key
  partner_netting:{doc}:post, base currency, INV-009's partner-stamped
  control rows) — DR AP_CONTROL / CR AR_CONTROL at the applications'
  carried bases, the realized FX difference riding the FX_GAIN/FX_LOSS
  purpose mapping (fail-closed) — + the POSTED floor (the 0135 CHECK's
  zero-sum header + the journal reference stamped together);
- THE SURFACES: nine routes on the W-52-seeded accounting.netting.manage
  key (the open-items read + the document lifecycle's eight —
  ROUTE_PERMISSIONS 1,244 → 1,253, the dated note at the ledger block,
  zero new keys, zero-drift 380 = 380) + the typed error set
  (NETTING_NOT_FOUND the A7-parity 404 · NETTING_STATE_INVALID 409 ·
  NETTING_G69_REFUSED · NETTING_PAIRING_INVALID ·
  NETTING_OVER_APPLICATION · NETTING_PARTNER_NOT_DUAL_ROLE ·
  NETTING_PERIOD_CLOSED · NETTING_ITEM_UNKNOWN 422) + the error
  filter's 404/409 rows;
- THE DB SPEC (`netting.db.spec.ts`) — **11/11** over real PG16 through
  the REAL PostingService and the REAL service on a DEDICATED TENANT.

## The wave's battery (this session's own runs)

### The SEVEN standing isolates standalone FIRST

| isolate | files · tests | verdict |
| --- | --- | --- |
| soak-shaped.db | 1 · 1 | GREEN |
| fcm-channel | 1 · 8 | GREEN |
| notifications-email.db | 1 · 5 | GREEN |
| cmms-expiry-sweep.db | 1 · 4 | GREEN |
| quality-calibration-sweep.db | 1 · 4 | GREEN |
| trade-lc-sweep.db | 1 · 6 | GREEN |
| workflow-escalation-sweep.db | 1 · 9 | GREEN |

### The affected DB family re-run

- the accounting family **13 files · 138 tests · 0 failed** (the twelve
  standing + the NEW netting spec 11/11; the golden family GREEN
  alongside; the ENTRY_NOT_BALANCED fatal lines the golden failure
  pack's expected negative arms);

### The standing battery

- typecheck **8/8** (0 cached, forced re-run) · lint **8/8** (0 cached,
  forced re-run) · depcruise clean (**2,369 modules · 17,648
  dependencies** — +3/+30 over the W-55 figures);
- **THE 142-CHAIN FROM ZERO TWICE** (runs `56a` + `56b`): both
  `CHAIN_142_APPLIED — schema_version=142 · journal=142` →
  `[check-rls] OK — 382 catalog tables` → `SCRATCH_STOPPED exit=0`
  (the chain 142 untouched — this wave adds NO migrations);
- ROUTE_PERMISSIONS **1,253** (the tsx recount; 1,244 + 9) ·
  permissions drift **380 = 380** (zero-drift) · docs:validate
  **34/34** · id-ledger **0 errors** (implemented G 67 · INV 37 ·
  BR 108 — the 053 flip is W-66's) · i18n **7,748 = 7,748** (an API
  wave — no delta) · manifests **13/13**.

## The acceptance arms (criterion #6 GREEN)

- **THE SIMPLE CASE**: the dual-role partner's AR 600 / AP 600 offset —
  G-69's zero-sum (the header 600 = 600; the paired applications
  sharing the pair key), the POSTED journal DR AP_CONTROL 600 / CR
  AR_CONTROL 600 balanced at the carried bases, the partner-stamped
  control rows (INV-009), both items' remaining 0, and the partner's
  open balance net the OTHER items' 250 EXACT (the two 600s cancelled
  — the subledger-tie proof);
- **THE PARTIAL CASE**: applying 400 of two 1,000 items — the
  remaining 600 each ages on (the open-items read's appliedBase 400 +
  remainingBase 600);
- **THE CURRENCY CASE**: the USD receivable carried at 3.75 netted at
  the document rate 3.80 against the SAR payable — G-69 in the document
  currency (Σ 1,000 = 1,000 USD), the AR application's carried base
  3,750 (the item's own rate), the AP application's 3,800 (the
  document-rate conversion), and the POSTED journal DR AP_CONTROL
  3,800 / CR AR_CONTROL 3,750 / CR FX_GAIN 50 — balanced, the realized
  difference on the platform's mapping;
- **THE REFUSALS**: the over-application typed (600 > the 500 open) ·
  the G-69 mismatch typed (500 ≠ 400, the sums named) · the unknown
  open item typed (fail-closed) · the duplicate item in one document
  typed (the 0135 partial unique's own face) · the period guard (the
  July LOCKED period's item refuses typed) · the non-dual partner
  typed (the D-08 law, at both the open-items read and the create).

## The honest disclosures

1. **THE PHANTOM-ITEM CATCH** (caught at the spec's first run, fixed at
   the store before the green claim): the netting's own POSTED subledger
   rows (source partner_netting, the AR control credit) would surface
   in the open-items read as phantom open items — the read now EXCLUDES
   `source_type = 'partner_netting'` (the netting register tracks its
   own applications; its subledger rows are the offset records, never
   open items).
2. **THE GROUP-BY PARAMETER COLLISION** (the second catch): the
   open-items query's first form repeated the parameterized CASE
   expression in SELECT and GROUP BY — drizzle numbers every `${}`
   occurrence separately, so the two CASE expressions differed
   textually and Postgres refused (42803). Fixed by grouping on the
   output alias (`GROUP BY ... side` — Postgres's own resolution).
3. **THE PERIOD GUARD'S SCOPE CORRECTED** (the third catch, before the
   green claim): the first form guarded the partner's WHOLE open set
   (one LOCKED-period item blocked every netting); the guard now checks
   only the APPLIED items' own periods (the master plan's own letter:
   "both sides' open items must be in OPEN periods" — the items being
   netted).
4. **THE REGISTER'S FIGURE LAW DECLARED**: the applications'
   `applied_amount` is the document-currency figure; `applied_base` is
   the portion's CARRIED base (the figure the control line moves — the
   subledger-tie X-axis); `exchange_rate` is the effective rate. The
   JOURNAL's FX figure is the NET control imbalance D = X_ap − X_ar
   (the two-sided settlement nets the per-row document-rate gaps — the
   fold's per-row fxDifference is recorded in the POSTED audit; the
   net avoids the double-count when both sides carry rate gaps).
5. **The netting statement's report queries**: the service-layer reads
   stand (the open-items + the documents listing); the D-17 report
   contract `treasury.netting-statement` is W-64's own increment (ALL
   PIN SITES TOGETHER) — declared, never silently deferred.

**Exit:** acceptance #6 GREEN (the dual-role partner's AR/AP offset
through the netting document whose applications sum to zero on both
subledgers; the partial + currency cases covered — the G-69 golden
with the MANDATORY failure pack stands at W-65 per the criterion's own
wave map). **NEXT: W-57 — Intercompany vouchers + IC trade (T-08 +
item 18: the paired per-tenant journals through the platform-plane
reader, G-70, ZERO cross-tenant writes, the dedicated attack test, the
IC trade matching + the clearance statement).** NOT production
approval — تسليم لا قبول.
