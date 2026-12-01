# PHASE-053 — W-63 THE WEB PLANE — the wave's evidence envelope

**Step 1 delivered 2026-12-01** (THE CLOSING CHECKLIST CONSOLE at
`826e5b0` — T-12's web half, PP-09: the console board + the page +
the i18n +50 keys + the nav row; the specs 5/5 + the nav-rows pins
2/2). **Steps 2–3 delivered 2026-12-04** (T-13's four accounting
boards + T-14's four treasury boards, under the standing order «عند
الانتهاء من أي خطوة ادفعها إلى المستودع»):

- **THE ANALYTIC-DIMENSIONS ADMIN** (`/accounting/dimensions` —
  A-01/D-05): the definitions register board (the DATA-SLOT SHAPE —
  the page server-fetches the register + the accounts; the version
  stamp + the values count render the engine's figures VERBATIM) ·
  the create/edit dialog with THE XOR LAW at the edge (HOT ⇔ a named
  slot; BAG never names one — the BAG choice wipes the slot) · **THE
  EMPLOYEE-SLOT LAW at the edge** (choosing the employees-registry
  slot HIDES the values editor and wipes the draft's list — the
  registry is the value source, never a tenant-defined list) · the
  lifecycle toggle (the audited-configuration register: the status
  flag rides the PATCH's full-replace semantics with the optimistic
  version) · **THE INV-038 CONFIGURATION PANEL** (the per-account
  required-dimensions — the account picker prefills the account's own
  array, the ACTIVE definitions' checkbox list, the PUT posts the
  exact trimmed body) · the API-side additive read extension (the
  store's `listDimensionDefinitionViews`/`findDimensionDefinitionViewById`
  + the service's `listViews`/`listView` — the bilingual names + the
  optimistic version beside the fold's registry shape, **the W-55
  picker precedent verbatim: a PRESENTATION read, its shape its own;
  the name-free DimensionDefinition stays the posting engine's own
  input, untouched**; the GET dimensions + the PATCH re-read serve the
  view face).
- **THE PARTNER-NETTING BOARD** (`/accounting/netting` —
  A-09/D-08, G-69): the dual-role partner picker (the partners list
  kind=BOTH when the session holds partners.view; the raw uuid input
  otherwise — the group-close board's own precedent) · **THE
  OPEN-ITEMS READ** (the AR and the AP tables — carriedBase /
  appliedBase / remainingBase the subledger's own grouping rendered
  VERBATIM, zero client-side recomputation) · **THE PAIRS BUILDER**
  (every row an AR item × an AP item × the applied amount; the create
  posts the exact decomposed body — sourceType/sourceId/appliedAmount
  per side) · the documents table (the G-69 header figures
  arApplied/apApplied the engine stamps) · **THE LIFECYCLE ACTS**
  (submit → approve → post; reject with its reason; cancel — every
  refusal through the localized typed-refusal surface) · the document
  detail dialog (the applications table — appliedAmount /
  appliedBase / the effective rate / the pair key).
- **THE INTERCOMPANY BOARD** (`/accounting/intercompany` —
  A-10/D-09/D-15, G-70): the vouchers table (amount/amountBase the
  engine stamps; the correlation key's pair face) · the create dialog
  (the counterparty uuid + the never-fabricated-rate shape — the
  absent rate when empty) · **THE LIFECYCLE ACTS** (submit → approve
  → THE PAIR POST → cancel; reject with its reason) · **THE
  COUNTERPARTY INBOX** (the trade links table — each side sees its
  own row, the SELLING/BUYING side chips, the SO/PO references; the
  propose dialog (soId + counterparty + note); **THE MATCH ACT
  consumes the acting tenant's tolerance DATA server-side — never a
  client-side tolerance simulation**; in-transit → received) · **THE
  CLEARANCE STATEMENT** (كشف المقاصة — the group + asOf inputs; the
  per-pair AR/AP netting table + the totals VERBATIM + the
  elimination evidence feed).
- **THE FINANCIAL-STATEMENTS BOARD** (`/accounting/statements` —
  A-06/A-07/PP-05/R-02/D-14, the ruling (د)): **THE SEGMENT REPORT
  PICKER** (the ACTIVE dimensions with their registered values; the
  consolidated default omits the clause; **the EMPLOYEE slot binds
  the employees-registry uuid input** — the W-55 picker-only law) ·
  **THE BOOK PICKER** (IFRS the default — the NULL tag IS the IFRS
  pillar, no tenant act needed; ZAKAT = the base + the
  tenant-authored reconciling entries) · the window inputs · **THE
  SEGMENT P&L** (the sections + the totals box the statement
  machinery's own words) · **THE INDIRECT CASH-FLOW** (the four
  sections + the INV-019 tie: computedChange vs actualCashDelta vs
  difference) · **THE ONE-CLICK PERIOD COMPARE** (current + prior +
  the per-line variance + the totals' current/prior → delta).
- **THE NAV ROWS** (orders 46–49 in the accounting group:
  `accounting.dimensions` · `accounting.netting` ·
  `accounting.intercompany` · `accounting.statements` — the contracts
  NAV_ITEMS; the ⌘K registration rides the registry by construction —
  the app-shell's own merge; the capabilities matrix re-proven PASS;
  the two new icon registry entries with their one-line review
  entries — `shapes` · `git-compare-arrows`, non-directional) +
  NAVIGATION_MODEL §1.13's rows.
- **THE I18N +151 KEYS BY BOTH COUNTS** (7,798 → 7,949 = 7,949 —
  real Arabic on the ar side, Arabic-first) · the error mapper's new
  typed codes (the NETTING_* family · the IC_* family ·
  DIMENSION_DEFINITION_NOT_FOUND · the SEGMENT_* clause family — the
  404s ride the A7-parity errorsNotFound class).
- **THE API TYPES (+15)**: DimensionDefinitionAdminRow ·
  NettingOpenItemRow · NettingDocumentRow · NettingApplicationRow ·
  NettingDocumentView · IcVoucherRow · IcTradeLinkRow ·
  IcClearanceView · SegmentPickerDefinition · AccountingBookRow ·
  IncomeStatementLineView · SegmentIncomeStatementView ·
  CashFlowLineView · SegmentCashFlowView · PeriodComparisonView.

- **THE FORECAST BOARD** (step 3, `/treasury/forecasts` — A-08/D-11):
  the documents table (the status chips DRAFT/FINAL) · THE ASSEMBLE
  DIALOG (the exact body; the absent optionals when empty) · THE
  DETAIL DIALOG (the daily buckets' inflow/outflow/net/cumulative the
  fold's own walk VERBATIM + the lines table + the opening balance +
  the discarded count) · THE MANUAL-LINE ACT (the bucket + the
  direction + the amount + the never-fabricated rate) · THE FREEZE
  (FINAL one-way, the confirm gate) · THE REMOVE (DRAFT only) · THE
  VARIANCE (the FINAL snapshot vs the cash_movements actuals — per
  bucket + the totals + the cumulative walk).
- **THE DAILY CASH-POSITION BOARD** (step 3, `/treasury/position` —
  T-02/D-11): the asOf load act (the exact query) · the totals box
  (posted/pendingIn/pendingOut/expected/upcoming/arOpen/apOpen the
  position service's own arithmetic VERBATIM) · the accounts table
  (the per-account face with the pending planes) · the account detail
  dialog (the per-currency posted balances own/base) · the AR/AP
  open-items tables.
- **THE GUARANTEES REGISTER** (step 3, `/treasury/guarantees` —
  T-10/D-12): the register table (amount/margin/expiry VERBATIM; the
  expiry-proximity chips a presentational class — the alerting itself
  is the sweep's job, never recomputed at the board) · THE ISSUE
  DIALOG (the six kinds + the exact body) · THE SWEEP ACT (the
  standing expiry sweep — the alerts land in the notifications
  center) · the release/cancel acts.
- **THE VAULT REGISTERS** (step 3, `/treasury/vaults` — T-07/T-08,
  D-12): the vaults table (the bilingual pair + the custody
  assignment + the status chips) · THE CREATE DIALOG (the exact body)
  · THE DETAIL DIALOG (the multi-currency balances table — amount /
  baseAmount / movementCount the store's own SUM walk VERBATIM + the
  transactions' own ledger) · THE TRANSACTION ACT (the direction ·
  the cash account — the standing list when the session holds
  treasury.accounts.view, the raw uuid otherwise · the counter GL
  account · the amount at its own rate — "1" when empty, never
  fabricated) · THE CLOSE ACT.
- **THE TREASURY NAV ROWS** (step 3, orders 80–110 in the treasury
  group: `treasury.forecasts` · `treasury.position` ·
  `treasury.guarantees` · `treasury.vaults` — the standing icons; the
  capabilities matrix re-proven PASS) + NAVIGATION_MODEL §1.13's rows.
- **THE STEP-3 I18N +86 KEYS BY BOTH COUNTS** (7,949 → 8,035 = 8,035)
  + the treasury error mapper's new typed codes
  (FORECAST_INPUT_INVALID · FORECAST_STATE_INVALID ·
  GUARANTEE_INPUT_INVALID · GUARANTEE_STATE_INVALID ·
  VAULT_INPUT_INVALID · VAULT_STATE_INVALID; the *_NOT_FOUND family
  rides the A7-parity errorsNotFound class) + the API types (+10:
  ForecastRow · ForecastLineRow · ForecastBucketRow ·
  ForecastDetailView · ForecastVarianceView ·
  CashPositionAccountView · CashPositionView · GuaranteeRow ·
  VaultRow · VaultTransactionRow · VaultBalanceRow — and the
  CashAccountRow's CARD widening carried from the 0145 face).

## The battery at the steps' heads

| check | step 2 | step 3 |
|---|---|---|
| web typecheck | CLEAN (`typecheck-web.log`) | CLEAN (`typecheck-web-step3.log`) |
| contracts typecheck | CLEAN (`typecheck-contracts.log`) | CLEAN (`typecheck-contracts-step3.log`) |
| api typecheck | CLEAN — the memory-ceiling disclosure below (`typecheck-api.log`) | N/A (step 3 touches zero API code) |
| web lint (full) | CLEAN (`lint-web.log`) | CLEAN (`lint-web-step3.log`) |
| contracts lint | CLEAN (`lint-contracts.log`) | N/A (step 3 touches zero contracts lint surface beyond typecheck) |
| api lint | CLEAN (`lint-api.log`, `lint-api-full.log`) | N/A |
| docs:validate | 34/34 (`docs-validate.log`) | 34/34 (`docs-validate-step3.log`) |
| capabilities matrix | rows PASS (`capabilities.log`) | rows PASS (`capabilities-step3.log`) |
| permissions drift | 380 = 380 (`permissions-drift.log`) | 380 = 380 (`permissions-drift-step3.log`) |
| i18n parity | **7,949 = 7,949** (+151) (`i18n-parity.log`) | **8,035 = 8,035** (+86) (`i18n-parity-step3.log`) |
| web unit battery | **53 files · 300/300** (48 · 276 + 5 · 24) (`unit-web.log`) | **58 files · 322/322** (53 · 300 + 5 · 22) (`unit-web-step3.log`) |
| ROUTE_PERMISSIONS recount | 1,333 + SESSION_ROUTES 31, zero route-bearing changes (`route-permissions-recount.log`) | unchanged (zero API code) |

**Honest disclosures:**

1. **The sandbox's memory ceiling shaped the api-typecheck run** — the
   full-graph tsc exceeds the 4GB box while the sandbox's own Next
   dev server stands; the run executed with the dev server parked
   (killed + restarted after — the preview panel's own server, not
   the ERP tree's) under `--max-old-space-size=3072`; the result:
   CLEAN, zero errors.
2. **The boards' spec mocks** — the jsdom suite's radix dialog hides
   the board behind aria-hidden while a dialog is open (the accessible
   set is the dialog's own); the create-act specs index the dialog's
   inputs accordingly, the pattern documented at each site.

W-63 steps 1–3 DELIVERED — the eight boards stand (the closing
console · the dimensions admin · the netting UI · the intercompany
board with the counterparty inbox + the clearance statement · the
statements board with the segment + book pickers · the forecasts ·
the position · the guarantees · the vaults). NOT production approval —
تسليم لا قبول

## The wave's closure (the exit battery + the ledger notes)

**THE EXIT BATTERY at the wave's final head** (the standing checks —
a web wave: zero DB specs, zero migrations):

| check | result | log |
|---|---|---|
| depcruise | clean (2,432 modules · 18,260 dependencies) | `depcruise-step3.log` |
| manifests | 13/13 valid | `manifests-step3.log` |
| mobile i18n | 371 = 371 standing | `mobile-i18n-step3.log` |
| mobile tokens | 130/130 + derivations 50/50 | `mobile-tokens-step3.log` |
| desktop shell | PASS | `desktop-shell-step3.log` |
| mobile shell | PASS | `mobile-shell-step3.log` |
| boundary negative | PASS (the violating fixture refused) | `boundary-negative-step3.log` |
| id-ledger | 0 errors (implemented G 67 · INV 37 · BR 108 — the 053 flip is W-66's) | `id-ledger-step3.log` |
| token contrast | all §16 pairs pass the AA floor | `token-contrast-step3.log` |
| docs:validate | 34/34 | `docs-validate-closure.log` |

**THE LEDGER NOTES**: the acceptance ledger's dated W-63 note at
§PHASE-053 (acceptance #8's SURFACE ARMS GREEN — the four steps'
deliveries + the battery + the honest disclosures, the W-54 lesson
honored: the flips delivered WITH the wave's own exit battery) + the
status row prepended at IMPLEMENTATION_STATUS (W-63 DELIVERED, the
surface arms GREEN) + NEXT_ACTION flipped to the W-64 directive (the
EIGHT report contracts, ALL PIN SITES TOGETHER) + this evidence
envelope.

W-63 CLOSED — the web plane stands: the D-18 screens complete (the
closing console · the dimensions admin · the netting UI · the IC board
with the counterparty inbox + the clearance statement · the segment +
book pickers over the P&L/cash-flow/compare · the forecasts with THE
FREEZE + THE VARIANCE · the position drill-down · the guarantees with
the sweep · the vault registers), every board the DATA-SLOT SHAPE on
the W-52-seeded keys, i18n 8,035 = 8,035 BY BOTH COUNTS, the specs
44/44, the drift 380 = 380, ROUTE_PERMISSIONS 1,333 standing. NOT
production approval — تسليم لا قبول
