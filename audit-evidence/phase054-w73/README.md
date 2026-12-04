# PHASE-054 — W-73 THE SAF-T-STYLE AUDIT FILE EXPORT WIZARD — the wave's evidence envelope

**Delivered 2026-12-03** (T-09, the acceptance #6 arms — the standing order honored: this
step pushed at its own completion, on the W-72 head `3e9e2c5`).

§0a: the remote verified at the wave's open (origin/main = the W-72 head `3e9e2c5` — this
session's own push; the tree clean at the head).

## The wave's delivery (T-09, D-11 — X-12)

| Layer | The delivery |
|---|---|
| `docs/localization/SAF-T-SCHEMA.md` (NEW) | THE DOCUMENTED SCHEMA MAP (schema version 1): the fixed section order (Header → MasterFiles → TransactionLines → TaxDetails) + the master-files/transaction-lines/tax-details sections with every element's own source + the honest scope (a SAF-T-*style* map — never a national-conformance claim; the jurisdiction-specific bindings land as verified decision records under the GATE discipline) + THE VALIDATION LAW (binding: the schema validation executes IN the test suite) + the change discipline (the version bumps only with a dated note + the validator's assertions in the same increment) |
| `application/saft-export-service.ts` (NEW) | THE GENERATION ENGINE over the reporting engine's document-generation pattern (the XML export is the FILE face): the window's shape floors (the round-trip calendar law — the W-72 precedent verbatim) + the master registers as they stand at generation time (the accounts · the partners · the items · the tax codes) + every posted journal entry over the window (BOTH books — an audit file carries the full records, the Book element naming each; the ruling (د)'s NULL tag rendered as IFRS) + the per-tax-code fold of the window's stamped lines (the counts + the sums computed INSIDE the SQL) + the effective rate the RESOLVER's own read at the window's end (`findRateAt` — absent when the pack carries no covering row, the absence honest per D-05's law) + the deterministic escaped XML (the five specials; the map's fixed element order) + THE FILE FACE (the export-service pattern verbatim: stored through the files module under the tenant prefix, the signed URL, the sha256 + bytes recorded, the issuance audited under the export act's own uuidv7 identity) |
| `domain/tax-errors.ts` (+1) | THE TYPED FAMILY: `SAFT_EXPORT_INVALID` (the window's shape floors — real ISO calendar dates by the round-trip law, from ≤ to) |
| `files.service.ts` | `application/xml` joins the ALLOWED_CONTENT_TYPES (the dated note: the SAF-T export's own file face rides the same content-type gate; the platform's attachments gain XML documents, disclosed) |
| The route (+1) | `POST /tax/audit-file/exports` on the 0152-seeded `tax.audit_file.export` — **ROUTE_PERMISSIONS 1,367 → 1,368 (+1)**, zero new keys — the drift stays 394 |
| `saft-export.db.spec.ts` (NEW — 5 arms) | **THE STRUCTURE ARM** (the fixed section order asserted verbatim + the master sections render the DB's OWN register counts + the header's own facts + the DB-clock GeneratedAt) + **THE FIGURES ARM** (the window's three entries — BOTH books; the December entry NOWHERE; the lines' scale-4 figures; the partner/tax-code stamps; the tax fold: 3 stamped lines · debit 1250.0000 · credit 400.0000; the resolver's own effective rate 15.0000 from the seeded SA pack) + **THE ESCAPING ARM** (the tenant + partner names carrying all five specials render escaped; the text nodes carry NO raw specials; no double-escaping) + **THE FILE FACE ARM** (the sha256 + the byte count + the signed-URL round-trip fetch reads the same bytes back) + **THE REFUSALS ARM** (the inverted window + the shape-plausible non-date refuse typed `SAFT_EXPORT_INVALID`) |
| `feature-catalog.ts` + `docs/product/FEATURE_CATALOG.md` | **THE 0152 LATENT GAP CLOSED** (the wave's headline catch — see below): the six compliance flags registered in the closed catalog with the closure-safe honest edges + the doc's six rows with the dated note |

## The wave's battery (this session's own runs, every log this folder)

| Check | Result | Log |
|---|---|---|
| typecheck | **clean 8/8** | `typecheck.log` |
| lint | **clean 8/8** | `lint-w73.log` |
| docs:validate | **34/34** (the SAF-T-SCHEMA.md + the FEATURE_CATALOG rows validated) | `docs-w73.log` |
| id-ledger | **0 errors — implemented G 70 · INV 38 · BR 108** | `ledger-w73.log` |
| permissions drift | **394 = 394 — OK** (zero new keys) | `drift-w73.log` |
| ROUTE_PERMISSIONS recount | **1,367 → 1,368 (+1) · SESSION_ROUTES 31 unchanged** | `recount-w73.log` |
| THE FULL UNIT BATTERY | **8/8 — 2,412/2,412 GREEN** (api 99·1,250 · web 58·322 · mobile 27·393 · desktop 16·274 · ui 3·43 · contracts 2·56 · domain-core 6·38 · sync-core 5·36 — the arithmetic EXACT, the standing count preserved) | `unit-w73.log` |
| THE DB AFFECTED FOLDERS | **tax + files + import-export + import-toolkit + the configuration family + entitlements: 37 files · 265/265 GREEN** (the tax family 21 → 22 files incl. the new spec; the widened choice deliberate — the files allow-list + the FEATURE_CATALOG change pull the files/import + configuration/entitlements families into the re-proof) | `db-w73-folders.log` |
| **THE 155-CHAIN FROM ZERO TWICE** | `schema_version=155 · journal=155` → `[check-rls] OK — 400 catalog tables` → `SCRATCH_STOPPED exit=0` (BOTH runs; run 2 at its own port 5498) | `chain-w73-1.log` + `chain-w73-2.log` |

## The wave's own honest catches (all fixed in the same increment)

1. **THE 0152 LATENT CATALOG GAP (the headline catch — self-caught through the battery's
   widened folder choice):** the import-toolkit arm's first run rolled back with
   `Active entitlements violate BR-040 dependency closure: tax.audit_file missing
   [tax.audit_file]; …` — the six compliance flags the 0152 migration granted to the
   business/enterprise plans (W-67) landed WITHOUT the closed-catalog registration, and
   the BR-040 closure reports unknown keys as missing themselves: **every business-plan
   tenant's merged configuration validation has failed silently since W-67** (the phase's
   affected-folder runs never exercised the configuration/import families). Fixed: the six
   keys registered in `FEATURE_DEPS` with the closure-safe honest edges (every dependency
   inside BOTH plans' seed sets — the einvoicing_framework edge impossible: business does
   not carry it; the Phase-2 flag's CSID-enrollment gate is a runtime state, never a
   catalog edge — the phase doc §4's own letter) + the FEATURE_CATALOG.md six rows with
   the dated note + the widened affected families re-proven green (37 files · 265/265).
2. **The audit event's UUID floor (self-caught):** the first audit seal wrote the storage
   key into `audit_events.entity_id` — a UUID column (22P02); fixed with the export act's
   own uuidv7 identity (`exportId`, returned to the caller) with the storage key in the
   after payload.
3. **The PG timestamp render (self-caught):** `now()::text` renders the PG format
   (`2026-12-04 00:23:46.27+00`), not ISO — the header read fixed with `to_char`'s
   explicit ISO rendering (the DB-clock law kept: the DB's own clock, the ISO face).
4. **The figures-arm expectation (self-caught):** the first expectation counted both
   sides' stamps — the convention stamps the partner-facing line only; the tax fold's
   figures re-derived (3 stamped lines · debit 1250.0000 · credit 400.0000).

## The constants at the wave's exit

**the chain 155 unchanged (the service wave — no migration) · the catalog 400 unchanged ·
the RLS registry 396 unchanged · the drift 394 unchanged · ROUTE_PERMISSIONS 1,367 →
1,368 (+1) · SESSION_ROUTES 31 · the unit battery 2,412 standing · the DB tax family
21 → 22 files (the SAF-T spec) · implemented G 70 · INV 38 · BR 108 (G-72's reservation
standing until the W-81 flip).**

NEXT: **W-74 — the intangibles + the EPS (T-14's L1-22/R-05 shares: the INTANGIBLE class
on the register + the finite/indefinite flag + the amortization-replaces-depreciation law
on the existing runs machinery + the impairment interface stub + the tax-amortization
profiles feeding the provision runs + the EPS computation (equity_share_movements + the
weighted-average shares + the diluted layer + the income-statement lines + the IAS 33
note) + the R-06 shipped-by-design record (cited, the doc's own evidence).**
NOT production approval — تسليم لا قبول.
