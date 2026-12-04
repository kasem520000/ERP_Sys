# PHASE-054 — W-74 THE INTANGIBLES + THE EPS — the wave's evidence envelope

**Delivered 2026-12-04** (the v3.1/CR-46 L1-22 + the v3.2/CR-50 R-05 shares — the standing
order honored: this step pushed at its own completion, on the W-73 head `672da57`).

§0a: the remote verified at the wave's open (origin/main = the W-73 head `672da57` — the
delivered base; this session's own recovery: the sandbox's `.git` was stale at the
reset class — the repair executed at the wave's open: `git init` + the remote
re-attached (kasem520000/ERP_Sys) + `git fetch origin main --tags` + `git reset
origin/main` — HEAD = the remote HEAD, the tree restored at the head: ZERO content
differences, ZERO missing files, ZERO untracked leftovers (the 2,130 truncated
audit-evidence logs restored verbatim from the remote — the same storage-sync class
the plan's §0a disclosed as the fifteenth environment reset; this session's own is the
sixteenth, disclosed here); the EIGHT annotated predecessors' tags walked intact
(phase/046…phase/053 — verified in the fetch; the history-secrets probe's window
re-proven below).

## The wave's delivery (L1-22/R-05 — D-12/D-13)

| Layer | The delivery |
|---|---|
| `fixed-assets.store.ts` | THE CLASS FAMILY ON THE REGISTER: `AssetCategoryRow` + `assetClass` (TANGIBLE default \| INTANGIBLE) + `indefiniteLife` through every category read/write (the SELECT/INSERT/UPDATE/RETURNING family) + THE IMPAIRMENT REGISTER (the 0151 `asset_impairments` write path: insert/find/list + the one-live-test read) + THE CLASS-AWARE PERIOD READ (`listPostedRunLinesForPeriod` — the POSTED, non-reversed run lines joined with the register's own class family + `listIndefiniteLifeAssetsForPeriod` — the impairment-tested members) |
| `category-service.ts` | THE TYPED CLASS FLOORS: `ASSET_CLASSES` + the create/update surface gains `assetClass` + `indefiniteLife` with the indefinite-only-on-INTANGIBLE refusal (typed `INVALID_AMOUNT` naming the 0151 floor; the `ck_asset_categories_indefinite_class` CHECK is the backstop) + the audit rows carry the class family |
| `depreciation-service.ts` | THE INDEFINITE-LIFE SKIP (the 0151 law): an INTANGIBLE-class member whose category carries the flag is EXCLUDED from the runs with the typed reason `INDEFINITE_LIFE` (impairment-tested only — never silently skipped, the exclusion listed) — the runs machinery itself UNCHANGED (the finite intangible rides it verbatim: the amortization-replaces-depreciation law) |
| `run-service.ts` | THE RE-LABELING CARRIER: `RunLineView` gains `assetClass` (the workspace view carries the register's own class — an INTANGIBLE member's line is the AMORTIZATION schedule's own row; the surfaces render the label) |
| `impairment-service.ts` (NEW) | THE IMPAIRMENT INTERFACE STUB (the PHASE-066 L2-13 landing's write path): the DRAFT-only evidence rows (the carrying/recoverable/derived-loss measures — the loss is exactly the excess, `max(c−r,0)`, a recoverable at-or-above carrying refuses typed) + the one-live-test floor (typed ahead of the 0151 partial unique) + the DISPOSED refusal + the AIM-{YYYY}-{SEQ:4} numbering + the audit — NO posting act exists by design (the POSTED hop + the testing land at 066) |
| `fixed-asset-tax-extract.ts` (NEW) | THE F-10 CONSUMED-FROM FEED: the class-aware per-category fold of the period's POSTED run lines (TANGIBLE → DEPRECIATION · INTANGIBLE → AMORTIZATION — the class's own label) + the per-class totals + the indefinite-life members listed impairment-tested with the register's own cost figures — the fixed-asset surface the CIT provision worksheet consumes (never re-implemented on the tax side) |
| `tax-provision-service.ts` | THE FEED'S LANDING: the provision run's GET view gains `fixedAssetExtract` — CONSUMED FROM the fixed-asset surfaces (the imported fold, verbatim — the worksheet's own evidence section the DEDUCTION/ADJUSTMENT lines draw on) |
| `equity.store.ts` (NEW) | THE SHARE REGISTER (R-05 — the 0151 `equity_share_movements` store): the movement rows (the signed quantity riding the kind — the 0151 direction law) + the ordered register reads + `outstandingSharesAt` |
| `eps-service.ts` (NEW) | THE EPS COMPUTATION (IAS 33): the register's write path (tenant-entered with source evidence — the REQUIRES_VERIFICATION law: the share data is tenant data, never a seed; the movement-shape floors typed) + THE TIME-WEIGHTED STAIRCASE (the opening balance + each in-window movement's resulting balance standing from its own date — Σ(balance × days stood) / the window's inclusive day count, the day arithmetic EXACT by construction — the restricted floating rounding never touches the fold) + the basic EPS (the statements' own net-income read through `StatementQueries.incomeStatement` — never a parallel computation) + THE DILUTED LAYER CLEANLY OMITTED (`diluted: null` + the omission reason — the PHASE-067 instruments interface, computed when present, never a guess) + THE R-06 SHIPPED-BY-DESIGN RECORD (cited in the header — the reporting contract's own arbitrary `dateFrom`/`dateTo` calendar fields, the doc's own evidence) |
| `financial/statements.ts` (the IS contract) | THE EPS LINES ON THE INCOME STATEMENT: the `basicEps` total + the IAS 33 disclosure note (the weighted-average figure + the diluted-layer omission) when the register carries movements (the statement's OWN net-income figure rides the fold verbatim — zero recomputation); CLEANLY OMITTED (no trace) on an empty register; the omission NOTE on a non-positive weighted average (IAS 33's own treatment — the register's shape, never the statement's) |
| `reporting/registry/services.ts` | the `eps` query surface (stateless, the W-72 tax pattern verbatim) |
| The routes (+4 +3) | THE TAX FAMILY: `GET/POST /tax/equity/share-movements` + `GET /tax/equity/share-movements/:id` + `GET /tax/equity/eps` on the 0152-seeded provisions keys (the statutory computation siblings — **ROUTE_PERMISSIONS 1,368 → 1,372 (+4), zero new keys — the drift stays 394**) · THE FIXED-ASSETS FAMILY: `POST/GET /fixed-assets/impairments` + `GET /fixed-assets/impairments/:id` on the existing register keys (the controller's own decorator-guarded convention — `fixed_assets.assets.manage/view`) |
| `intangibles-eps.db.spec.ts` (NEW — 9 arms) | **THE CLASS-FAMILY FLOORS ARM** (the INTANGIBLE+indefinite class lands; the TANGIBLE+indefinite refuses typed on create AND update; the 0151 DB CHECK backstop proven at the direct floor probe) + **THE INDEFINITE-LIFE SKIP ARM** (the June eligibility lists the typed reason; the finite intangible + the tangible ARE items) + **THE AMORTIZATION RE-LABELING ARM** (BOTH members in ONE run — 500.0000 TANGIBLE + 50.0000 INTANGIBLE, the line views carry the class, Σ = 550.0000) + **THE IMPAIRMENT STUB ARM** (the DRAFT row with the loss exactly 1000.0000 + the AIM numbering + the one-live floor + the no-loss refusal + the foreign-id arm) + **THE TAX-EXTRACT ARM** (the fold labels + the totals 500.0000/50.0000 + the impairment-tested member listed with its cost) + **THE PROVISION-FEED ARM** (the GET view carries the extract verbatim) + **THE EPS GOLDEN ARM** (the register 1000 + 300 @ 2026-06-16 → the weighted average EXACTLY 1150.0000 over the 30-day window; the net income 3450.0000 (4000 revenue − the run's own 550 G-22 journal) → the basic EPS EXACTLY 3.0000; the diluted layer null with the omission reason; the direction-law + inverted-window refusals) + **THE EMPTY-REGISTER ARM** (the dedicated sibling tenant — `computed: false`, `SHARE_REGISTER_EMPTY`) + **THE INCOME-STATEMENT ARM** (the `basicEps` total + the IAS 33 note render on the register's tenant; NO EPS trace on the empty sibling) |
| `chain-from-zero.ts` | the dated label fix: the stale hardcoded `CHAIN_144` prefix derives from the schema-state marker the chain itself writes (the honest label is the version read) |

## The wave's battery (this session's own runs, every log this folder)

| Check | Result | Log |
|---|---|---|
| typecheck | **clean 8/8 (0 cached — the force re-run)** | `typecheck.log` |
| lint | **clean 8/8** | `lint-w74.log` |
| depcruise | **clean — 2,469 modules · 18,580 dependencies** | `depcruise-w74.log` |
| docs:validate | **34/34** | `docs-w74.log` |
| id-ledger | **0 errors — implemented G 70 · INV 38 · BR 108** | `ledger-w74.log` |
| permissions drift | **394 = 394 — OK (zero new keys)** | `drift-w74.log` |
| ROUTE_PERMISSIONS recount | **1,368 → 1,372 (+4) · SESSION_ROUTES 31 unchanged** | `recount-w74.log` |
| THE FULL UNIT BATTERY | **8/8 — 2,412/2,412 GREEN** (api 99·1,250 · web 58·322 · mobile 27·393 · desktop 16·274 · ui 3·43 · contracts 2·56 · domain-core 6·38 · sync-core 5·36 — the arithmetic EXACT, the standing count preserved — an API-DB wave, no unit-spec delta) | `unit-w74.log` |
| THE DB AFFECTED FOLDERS | **tax + fixed-assets + reporting + cmms + the identity-flows route coverage: 56 files · 459/459 GREEN** (the tax family 21 → 22 files incl. the new spec; the reporting family pulled in by the IS contract's EPS lines — golden/asof/runs/exports all re-proven; the fixed-assets + cmms families re-proven over the class-family row shape; the identity-flows route-coverage spec re-proven over the +4 registry rows) | `db-w74-folders.log` |
| **THE 155-CHAIN FROM ZERO TWICE** | `schema_version=155 · journal=155` → `[check-rls] OK — 400 catalog tables` → `SCRATCH_STOPPED exit=0` (BOTH runs) | `chain-w74-1.log` + `chain-w74-2.log` |

## The wave's honest catches (self-caught, fixed in the same increment)

1. **THE RECOVERY ITSELF** (§0a): this session opened on the sixteenth environment
   reset — the sandbox's `.git` carried NO valid metadata for the phase commits (an
   index-only husk: no HEAD, no objects; the working tree itself the W-73-final tree).
   The repair: re-init + the remote re-attach + fetch + reset to origin/main — the tree
   reconciled with ZERO content differences (the audit-evidence restorations verified
   by the checkout). Disclosed here per the standing environmental laws.
2. **THE STALE CHAIN LABEL** (fixed in the same increment): the chain-from-zero script
   still printed the W-53-era hardcoded `CHAIN_144_APPLIED` prefix while the chain
   itself writes 155 — the label now derives from the schema-state marker (the dated
   note at the line).
3. **THE EVIDENCE-PATH SLIP** (the honest catch of the envelope assembly): the first
   chain-run capture redirected into `apps/audit-evidence/` (a `../` from the wrong
   cwd) — caught at the envelope assembly, the logs moved to the canonical folder, the
   stray directory removed; the battery logs re-verified at the canonical paths.

THE CONSTANTS: the chain 155 unchanged (the service wave — no migration) · the catalog
400 · the RLS registry 396 · the drift 394 · ROUTE_PERMISSIONS 1,368 → 1,372 ·
SESSION_ROUTES 31 · the unit battery 2,412 standing · the DB tax family 21 → 22 files ·
the DB re-proof 56 files · 459/459.

NEXT: W-75 — the ZATCA-2 UBL 2.1 generation (T-10): the standard-invoice shape from
the invoice read model with the Phase-1 QR/hash chain INTACT on the generated
artifacts (the fixture corpus arms).

NOT production approval — تسليم لا قبول.
