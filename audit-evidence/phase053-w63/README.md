# PHASE-053 — W-63 THE WEB PLANE — step 2's evidence envelope

**Delivered 2026-12-04** (T-13's four accounting boards — the D-18
web plane's second increment, on the W-63 step-1 head `826e5b0` under
the standing order «عند الانتهاء من أي خطوة ادفعها إلى المستودع»):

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

## The battery at the step's head

| check | result | log |
|---|---|---|
| web typecheck | CLEAN | `typecheck-web.log` |
| contracts typecheck | CLEAN | `typecheck-contracts.log` |
| api typecheck | CLEAN (the sandbox's memory ceiling — the dev server parked for the run, restarted after; the standing command's own result) | `typecheck-api.log` |
| web lint (full) | CLEAN | `lint-web.log` |
| contracts lint | CLEAN | `lint-contracts.log` |
| api lint (accounting + infra/http) | CLEAN | `lint-api.log`, `lint-api-full.log` |
| docs:validate | 34/34 | `docs-validate.log` |
| capabilities matrix | rows PASS (the fixture agrees) | `capabilities.log` |
| permissions drift | 380 = 380 | `permissions-drift.log` |
| i18n parity | **7,949 = 7,949** (+151 BY BOTH COUNTS) | `i18n-parity.log`, `i18n-count-recount.log` |
| web unit battery | **53 files · 300/300 GREEN** (48 · 276 standing + 5 files · 24 tests EXACT) | `unit-web.log` |
| ROUTE_PERMISSIONS recount | 1,333 standing + SESSION_ROUTES 31 (zero route-bearing changes this step) | `route-permissions-recount.log` |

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

W-63 step 2 DELIVERED — the four accounting boards stand (the
dimensions admin · the netting UI · the intercompany board with the
counterparty inbox + the clearance statement · the statements board
with the segment + book pickers). The wave's remaining screens (T-14's
treasury boards — the forecasts · the position · the guarantees · the
vaults) are the next step's. NOT production approval — تسليم لا قبول
