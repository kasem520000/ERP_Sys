# PHASE-054 — W-80 THE REPORTS + THE PROOF PACK (step 1 — the FIVE contracts) — the evidence envelope

**Delivered 2026-12-05** (T-16's golden share, the first half; the standing order honored:
this step pushed at its own completion, on the W-79 step-3 head `efc0c84`).

§0a: the remote verified at the wave's open (origin/main = the W-79 closure head
`efc0c84`, fetch clean — the sync verified at the push act).

## The step's delivery (T-16's report-contract share — the registry 136 → 141, ALL PIN SITES TOGETHER)

| Layer | The delivery |
|---|---|
| `registry/tax-compliance/` (NEW — 6 files) | THE QUERY SURFACE `queries.ts` (the registry query-service convention — the 053 treasury-depth pattern verbatim: the tax stores' OWN reads re-exported, read-only over the ambient tenant transaction) + THE FIVE CONTRACTS |
| `tax.provision-summary` | the CIT provision runs register VERBATIM — the rate with its cited source (D-05's tenant-data shape), the REQUIRES_VERIFICATION ladder honored in the report face, the computed base + amount as the engine's own canonical strings, the G-71 journal link on POSTED rows; permission `tax.provisions.view` |
| `tax.withholding-statement` | the WHT rules + certificates registers VERBATIM — the certificates G-72's evidence face (one per deduction, Σ deducted the statement's evidence total — the balance itself lives in the GL at posting, never recomputed); the rules' numbers joined onto the rows; permission `tax.withholding.manage` |
| `tax.calendar-obligations` | the obligations tracker VERBATIM — the due dates from the periods' own calendar, the completion states, the filed-declaration links (G-08's own face; the reminder sweep is the standing isolate's job, never the report's); permission `tax.calendar.view` |
| `tax.multi-year-statement` | the W-72 statements surface's own fold — the recorded figure families (RUNS/DECLARATIONS/CERTIFICATES) per (year, jurisdiction, kind, source), every amount the register's own recorded string, the per-year totals the SQL's own fold never a JS-side sum; permission `tax.provisions.view` (the 0152 grant's own letter) |
| `tax.transfer-pricing-extract` | the related-party extracts per counterparty/value band over the 053 dimension filters (the segment book picker law) — data extracts only, never TP documentation authoring (the phase's own out-of-scope letter); permission `tax.transfer_pricing.view` (the dedicated 0152-seeded key) |
| The pin sites | `registry/index.ts` (the imports + the registration, the §6 tax block) · `reporting.module.ts` KNOWN_PERMISSION_KEYS (+4: tax.provisions.view · tax.withholding.manage · tax.calendar.view · tax.transfer_pricing.view) · `reporting-unit.spec.ts`'s local catalog set (the same +4) + both 136 → 141 pins · `report-pack-wiring.spec.ts` 136 → 141 · `__db__/reporting/golden.spec.ts` both 136 → 141 pins + the arithmetic in the title · `REPORT_CATALOG.md` §6 +5 rows + the header's dated status |

## The step's battery (every log this folder)

| Check | Result | Log |
|---|---|---|
| typecheck | **clean 8/8** | `typecheck-step1.log` |
| lint | **clean 8/8** | `lint-step1.log` |
| docs:validate | **34/34** | `docs-step1.log` |
| id-ledger | **0 errors** | `ledger-step1.log` |
| permissions drift | **394 = 394 (zero new keys — the contracts ride the 0152 seed)** | `drift-step1.log` |
| ROUTE_PERMISSIONS | **1,383 unchanged · SESSION_ROUTES 31 (zero route-bearing changes)** | (the tsx recount, this README's table) |
| THE REPORTING UNIT BATTERY | **4 files · 61/61 GREEN** (the registry pins: the 141 validate against the known-permission catalog + the snapshot count + the unique ids + the wiring count) | `reporting-unit-step1.log` |

## The step's honest notes

1. **THE ARITHMETIC EXACT**: the registry 136 → 141 (+5), every pin site moved together in
   the same increment (the registry index · both unit pins · the golden pins · the module's
   known-permission set + the spec's local copy · the catalog rows + header).
2. **The Decimal-exact report totals**: the Σ-deducted and Σ-provision totals fold through
   `@erp/domain-core`'s Decimal (never float arithmetic over canonical strings) — the
   atp-position precedent's own class.

NEXT (step 2 — the proof pack, the master plan's own letter): the goldens G-71/G-72 with
the MANDATORY failure packs + the INV-039 RED/GREEN pair + the RLS matrix A1–A10 over the
054 family tables + the cross-phase failure packs + the grep-based no-fabricated-rates
check + the affected-folder DB sweep (the tax family + the reporting golden roster). NOT
production approval — تسليم لا قبول.
