# PHASE-053 — W-59 THE FORECASTS + THE POSITION — the wave's evidence envelope

**Delivered 2026-12-03** (T-09/T-02, A-08/D-11's three feeds; the
wave's push `2d692be` under the standing order «عند الانتهاء من أي
خطوة ادفعها إلى المستودع»):

- THE ASSEMBLY — the forecast document (DRAFT → the MANUAL adjustments
  → FINAL the freeze) built from THE THREE FEEDS through the platform's
  own existing reads (NEVER a parallel computation path):
  - the AR/AP AGING feeds through the sales/purchasing modules' own
    `arOpenItemsAsOf` / `apOpenItemsAsOf` (the statements/aging
    surfaces' exact substrate — the settled amounts' outstanding face,
    the due dates from the source documents; the AR open item an
    INFLOW at its due date, the AP an OUTFLOW; an undated item buckets
    at the as-of date — due NOW — with the count disclosed);
  - THE RECURRING feed through the recurring-journal machinery's own
    schedule (`advanceSchedule`'s own cadence from `next_run_date`):
    the FIXED template's CASH legs (the lines on ACTIVE cash-linked
    GL accounts — DEBIT cash an INFLOW, CREDIT cash an OUTFLOW); a
    template with NO cash legs contributes nothing (an accrual
    schedule is not a cash flow — counted); a RE_ENTER template's
    amounts are unknown until re-entry (skipped with the count, never
    a fabricated figure);
  - THE BUDGET feed through the budgeting module's ACTIVE budgets'
    period figures (A-15's activated version grid, never the 057
    what-if scenarios): the CASH-account lines are the planned net
    cash movements — INFLOW at the fiscal period's END date; the
    non-cash lines stay accrual plans (counted, never in the cash
    forecast);
  - the W-52 fold's daily bucket walk with the running position from
    the posted opening balance (the cash_movements plane through the
    as-of date);
- THE MANUAL CLASS + THE FLOORS: the analyst's adjustment lands on a
  DRAFT; the out-of-horizon bucket date, the non-positive magnitude,
  and the un-rated foreign-currency line all refuse typed
  `FORECAST_INPUT_INVALID` (the horizon law · the magnitude law · the
  never-fabricated rate);
- THE FREEZE: FINAL is one-way — the manual line, the removal, and
  the variance-on-DRAFT all refuse typed `FORECAST_STATE_INVALID`;
  the DRAFT removal works (the working-document class — the lines
  ride their document, the 0138 FK's own RESTRICT honored by the
  store's ordered delete);
- THE VARIANCE: the FINAL snapshot's per-date forecast net vs the
  `cash_movements`' actual net — the per-date variance, the totals,
  and the cumulative walk (the frozen snapshot never recomputes its
  feeds);
- THE POSITION (T-02): the per-account · per-currency drill-down over
  the posted plane (the append-only INV-019 movements) + the pending
  plane (the in-flight money documents DRAFT/SUBMITTED/APPROVED split
  by value date — due-by vs upcoming; the COALESCE rate law for the
  base-currency rows) + the open items' face (per currency, base
  totals — the same aging substrate the assembly consumes);
- THE ROUTES: eight — seven on the W-52-seeded
  `treasury.forecasts.manage` + the position on
  `treasury.position.view` (the 0142 §1 grants; zero new keys, the
  drift stays 380 = 380; ROUTE_PERMISSIONS 1,270 → 1,278);
- THE TYPED ERROR SET: `FORECAST_NOT_FOUND` (404, A7 parity — unknown
  == foreign ids) · `FORECAST_STATE_INVALID` (409) ·
  `FORECAST_INPUT_INVALID` (422), registered at the error filter.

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

### The affected families re-run

- the treasury family **8 files · 88 tests · 0 failed** (the seven
  standing + the new forecasts spec 8/8);
- the accounting family **16 files · 162 tests · 0 failed** (the
  aging feeds' own substrate re-proven alongside);
- the budgeting family **2 files · 27 tests · 0 failed** (the BUDGET
  feed's activated-grid reads re-proven alongside).

### The standing battery

- typecheck **8/8** · lint **8/8** · depcruise clean (**2,382 modules
  · 17,796 dependencies** — +4/+51 over the W-58 figures);
- the api unit battery **1,250/1,250** (the chromium-1248 pair
  provisioned after the reset caught it missing — the dated W-53
  disclosure class, the environment never the code);
- **THE 142-CHAIN FROM ZERO TWICE** (runs `59a` + `59b`): both
  `CHAIN_142_APPLIED — schema_version=142 · journal=142` →
  `[check-rls] OK — 382 catalog tables` → `SCRATCH_STOPPED exit=0`
  (the chain 142 untouched — the wave adds NO migrations);
- ROUTE_PERMISSIONS **1,278** (the tsx recount; 1,270 + 8) ·
  permissions drift **380 = 380** (zero-drift) · docs:validate
  **34/34** · id-ledger **0 errors** (implemented G 67 · INV 37 · BR
  108 — the 053 flip is W-66's) · i18n **7,748 = 7,748** (an API
  wave — no delta) · manifests **13/13** · capabilities agree.

## The acceptance arms (the forecasts + position exit — criterion #8's W-59 share)

- **The assembly** (the three feeds over the seeded fixtures): the AR
  aging items land INFLOW at their due dates (SAR 1,000 @12-10 + the
  USD 100 @3.75 → base 375 @12-20), the AP item OUTFLOW 400 @12-15,
  the recurring occurrence INFLOW 200 @12-01 (the FIXED cash
  template's leg), the budget line INFLOW 600 @12-31 (the December
  period's end date); the bucket walk exact (200 → 1,200 → 800 →
  1,175 → 1,175 cumulative); the honest counts EXACT (the RE_ENTER
  template skipped · the non-cash budget line skipped · zero
  discards);
- **The manual class + the floors**: the MANUAL OUTFLOW 50 lands on
  the DRAFT and walks; the out-of-horizon / zero-magnitude /
  un-rated-USD refusals typed;
- **The freeze**: the FINAL snapshot one-way (the double-finalize,
  the manual-line-on-FINAL, the removal-on-FINAL, the
  variance-on-DRAFT refusals typed); the DRAFT removal works (the
  removed forecast's read the typed 404);
- **The variance**: the per-date rows exact (12-01 +200/0 · 12-05
  −50/0 · 12-10 1,000/900 · 12-15 −400/0 · 12-20 +375/0 · 12-31
  +600/0); the totals EXACT (Σ forecast 1,725 · Σ actual 900 · the
  variance 825 · the cumulatives from the zero opening);
- **The position**: the posted plane (the 12-10 receipt's 900 per
  account per currency with the base), the pending plane (the DRAFT
  receipt 300 due-by with its count; pendingOut null), the expected
  1,200; the open items' face (SAR 1,000 + USD 375 base AR · SAR 400
  AP) with the totals exact.

## The honest disclosures

1. **The BUDGET feed's cash-read law** (declared): a cash-flow
   forecast consumes only the CASH-account budget lines (the planned
   net cash movements at the period's end dates); the expense-account
   budget lines stay accrual plans and never enter the cash forecast
   (the assembly's count discloses them) — an accrual budget is not a
   cash receipt.
2. **The RE_ENTER recurring templates** (declared): their amounts are
   unknown until the generation-time re-entry — the feed skips them
   with the count rather than fabricating a figure (the honest skip,
   the platform's never-fabricated-rate class).
3. **The reports contract** (D-17): the `treasury.cash-position`
   registry contract is W-64's own increment (ALL PIN SITES
   TOGETHER) — the W-59 data plane (the service read + the route)
   stands; declared, never silently deferred.
4. **The web plane** (the forecast boards + the position dashboard)
   is W-63's own increment (the DATA-SLOT shape over this wave's
   reads).

**Exit:** the forecast arms GREEN (the assembly over the seeded
aging/recurring/budget fixtures; the position drill-down). **NEXT:
W-60 — The treasury registers (T-10): the guarantees with the expiry
alerts (the `treasury` notifications category + the EIGHTH standing
isolate sweep) + the vaults + the multi-currency boxes + the banking
columns + the transfers with the in-transit clearing account.** NOT
production approval — تسليم لا قبول.
