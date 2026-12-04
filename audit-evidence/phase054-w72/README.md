# PHASE-054 — W-72 THE MULTI-YEAR STATEMENTS + THE TP EXTRACTS — the wave's evidence envelope

**Delivered 2026-12-03** (T-08, the acceptance #5 statement arms — the standing order honored:
this step pushed at its own completion, on the W-71 head `a5dd3f6`).

§0a: the remote verified at the wave's open (origin/main = the W-71 head `a5dd3f6` — the
single source of truth; the EIGHTEENTH environment reset disclosed: the clone's `.git` wiped
between sessions — recovered through git init + fetch + reset --hard at the verified head,
zero local-only files verified BEFORE the reset, zero diff after; the 2,354 environment-wiped
files + the 4 stale files restored verbatim from origin/main). The re-provision: the pnpm
shim at `~/.local/bin/pnpm` → corepack 9.15.9 · the frozen-lockfile install from the warm
store (26.5s) · **the chromium-1248 pair re-provisioned** (the W-70 lesson re-encountered —
the render probe's first run skipped 2, the environment never the code, provisioned,
re-run green at 0 skipped).

## The wave's delivery (T-08, D-10 — X-10/X-13)

| Layer | The delivery |
|---|---|
| `journal.store.ts` (2 exports) | THE SEGMENT + BOOK PREDICATES EXPORTED (`segmentPredicate` + `bookPredicate` — the SAME fragments the accounting engine's own reads interpolate; the tax-side fold composes them VERBATIM, D-10's letter: the 053 dimension filters ride the EXISTING predicates, never a parallel re-implementation of the law) |
| `segment-statements.service.ts` | `resolveSegmentClause` EXPORTED (the fail-closed resolution law's body moved verbatim; the class's private member DELEGATES — zero behavior change, zero duplication; the 053 specs re-proven green in the affected-folders run) |
| `tax-statements-service.ts` (NEW) | THE ENGINES' OWN READS, the DATA-SLOT law: **multiYearPosition** — the comparative fold per (fiscal year, jurisdiction, kind, source): the POSTED CIT runs (G-71's recorded posted figures) · the FILED/ARCHIVED declarations (INV-039's effective book — the pre-filed drafts are the filing workflow's own register, never the position statement's) · the issued WHT certificates (G-72's own deducted figures — the year riding the linked entry's OWN fiscal period, never a certificate_date wall guess), the figures folded per year INSIDE the SQL, the per-year totals the SQL's own folds (never a JS-side sum of decimal strings) + **THE YEAR-SELECTOR LAW** (declared): the window SELECTS the years by overlap; the figures are the years' OWN full recorded figures (never a clipped partial — a comparative statement compares whole years) · **transferPricingExtract** — the per-counterparty fold over the partner-stamped lines grouped by the entry's OWN fiscal year, sliced by the segment book picker (the dimension filters + the dual-book clause — the ruling (د)'s own law) + the TENANT-ENTERED value ladder (D-05's own law: zero shipped thresholds — an absent ladder means the single ALL band, never an invented one; the bands classified INSIDE the SQL through a CASE whose every threshold and every label rides the parameter bus, only the arm STRUCTURE generated from the ladder's count) + the tenant's own related-party list at run time (PHASE-066's typed relation graph is the future landing — noted, never pre-built) |
| `domain/tax-errors.ts` (+2) | THE TYPED FAMILY: `TAX_STATEMENT_INVALID` (the window's shape floors: real ISO calendar dates — the round-trip law, from ≤ to; the jurisdiction char(2)) · `TP_BANDS_INVALID` (the ladder's own floors: 1..4 strictly-positive strictly-ascending tenant amounts) |
| `tax.module.ts` + `reporting/registry/services.ts` | THE DATA-SLOT: `TaxStatementsService` registered in the module + the `taxStatements` slot in the reporting locator (stateless, zero injected dependencies — the 053 depth pattern verbatim; the reads land NOW so W-80's five report contracts only read — `tax.multi-year-statement` · `tax.transfer-pricing-extract` ride the generic reporting routes at W-80, ALL PIN SITES TOGETHER) |
| `tax-statements.db.spec.ts` (NEW — 6 arms) | **THE MULTI-YEAR COMPARATIVE GOLDEN** (two fiscal years of the REAL services' own recorded figures — every row per (year, jurisdiction, kind, source) with the per-year totals EXACT) + **THE YEAR-SELECTOR LAW** (the 2025-only window renders ONLY FY2025 — zero FY2026 leakage; the inverted window + the shape-plausible non-date + the char(2) jurisdiction all refuse typed) + **THE JURISDICTION FILTER** (the SA window carries no EG rows; the EG window carries only EG rows) + **THE TP GOLDEN** (the per-counterparty fold per the entry's OWN fiscal year + THE HONEST ABSENCE — a partner with no stamped lines appears NOWHERE + THE BOOK CLAUSE — the IFRS default excludes the ZAKAT reconciling entry, the ZAKAT clause includes it) + **THE DIMENSION FILTER ARM** (the segment picker slices the fold to the stamped lines; SEGMENT_DIMENSION_UNKNOWN + SEGMENT_VALUE_UNKNOWN refuse typed) + **THE VALUE-BAND ARM** (the tenant ladder bands each line's own base_amount INSIDE the SQL — B1..Bn + the ≥-last band; THE PARTITION LAW: Σ bands per (partner, year) = the partner-year totals EXACTLY; the non-ascending · >4 · non-positive ladders refuse typed; the absent ladder = the single ALL band) |

## The wave's battery (this session's own runs, every log this folder)

| Check | Result | Log |
|---|---|---|
| typecheck | **clean 8/8 — 0 cached** (every run real) | `typecheck.log` |
| lint | **clean 8/8 — 0 cached** | `lint-w72.log` |
| docs:validate | **34/34** | `docs-w72.log` |
| id-ledger | **0 errors — implemented G 70 · INV 38 · BR 108** | `ledger-w72.log` |
| permissions drift | **394 = 394 — OK** (zero new keys) | `drift-w72.log` |
| ROUTE_PERMISSIONS recount | **1,367 unchanged (zero new routes — the reads land at the service layer; the contracts' routes land at W-80) · SESSION_ROUTES 31 unchanged** | `recount-w72.log` |
| THE FULL UNIT BATTERY | **8/8 — 2,412/2,412 GREEN, 0 cached** (api 99·1,250 · web 58·322 · mobile 27·393 · desktop 16·274 · ui 3·43 · contracts 2·56 · domain-core 6·38 · sync-core 5·36 — the arithmetic EXACT, the standing count preserved) | `unit-w72.log` |
| THE DB AFFECTED FOLDERS | **tax + the two reworked accounting specs + the reporting family: 41 files · 317/317 GREEN · 0 skipped** (the tax family 20 → 21 files incl. the new spec · segment-statements + dimension-engine re-proven after the resolution export · the reporting family re-proven after the DATA-SLOT widening) | `db-w72-folders.log` |
| **THE 155-CHAIN FROM ZERO TWICE** | `schema_version=155 · journal=155` → `[check-rls] OK — 400 catalog tables` → `SCRATCH_STOPPED exit=0` (BOTH runs; run 2 at its own port 5498) | `chain-w72-1.log` + `chain-w72-2.log` |

## The wave's own honest catches (all fixed in the same increment)

1. **The yearTotals presentation order (self-caught):** the first fold interleaved the
   families per family-push (FY2026's RUNS row landing beside FY2025's) — the comparative
   statement's own presentation demands per (year, kind, source); the totals now carry
   `yearStart` and sort exactly like the rows (the spec's expectation re-derived).
2. **The shape-only date floor (self-caught):** "2025-13-01" passes the `YYYY-MM-DD` regex
   but is NOT a real day — the first floor let it through to the DB; fixed with the
   ROUND-TRIP CALENDAR LAW (the parsed date must render back the very same ISO day —
   2025-13-01 and 2025-02-30 refuse typed, never a DB-shaped 500).
3. **The scale-less zero (self-caught — the W-70 class re-encountered):** the TP fold's
   `SUM(CASE … ELSE 0 END)::text` renders an all-credit partner's debit total as "0" —
   fixed with the `::numeric(19,4)` cast (canonical scale-4 strings, ADR-0009).
4. **The partner-code order (self-caught):** the spec's first expectation listed A before
   B — the fold orders by the partner's own code ("W72-CUSTOMER-B" sorts before
   "W72-RELATED-A"); the expectation re-derived from the SQL's own ORDER BY.
5. **The chromium-1248 pair (environment — the W-70 lesson re-encountered, disclosed):**
   the render probe's first affected-folders run skipped 2 (the pair wiped by the
   environment reset); provisioned, re-run green at **0 skipped**, both facts recorded.

## The constants at the wave's exit

**the chain 155 unchanged (the service wave — no migration) · the catalog 400 unchanged ·
the RLS registry 396 unchanged · the drift 394 unchanged · ROUTE_PERMISSIONS 1,367
unchanged (the contracts' routes land at W-80) · SESSION_ROUTES 31 · the unit battery
2,412 standing · the DB tax family 20 → 21 files (the statements spec) · implemented
G 70 · INV 38 · BR 108 (G-72's reservation standing until the W-81 flip).**

NEXT: **W-73 — the SAF-T export wizard (T-09: the documented schema map
`docs/localization/SAF-T-SCHEMA.md` + the structured XML generation (master files +
transaction lines + tax details) + the schema validation IN the test suite — acceptance #6).**
NOT production approval — تسليم لا قبول.
