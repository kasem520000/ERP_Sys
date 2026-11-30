# PHASE-053 — W-58 THE DUAL-BOOK LAYER — the wave's evidence envelope

**Delivered 2026-12-03** (item 17/R-02/D-14, the ruling (د); the wave's
push under the standing order «عند الانتهاء من أي خطوة ادفعها إلى
المستودع» — `fde5b4d`):

- THE ENGINE FLOOR: `JournalSpec.book` (the optional ZAKAT tag) + the
  pure engine's **(1b) DUAL-BOOK FLOOR** — a book-tagged entry is a
  tenant-authored RECONCILING adjusting journal, the manual
  `journal_entry` source ONLY; every operational posting source
  refused BY NAME with the typed `BOOK_TAG_INVALID` (the 0141 CHECK
  the DB backstop); `insertPostedEntry` writes the tag; the engine
  spec +2 arms (28 → 30: the operational refusal BEFORE the balance
  check — the pipeline-order proof; the wrong-value refusal + the
  manual-source green arm);
- THE DUAL REPORTING (the same-substrate law — the ONE statement
  machinery, never a parallel ledger): the `BookClause` on
  `statementAccountWindow` (IFRS = the default: `e.book IS NULL` —
  the NULL tag IS the IFRS pillar, no tenant act needed; ZAKAT = the
  base + the book's reconciling entries) threaded through the trial
  balance / income statement (both windows + the YTD) / balance sheet
  (the equity roll-forward's substrate) / the segment statements
  (income, cash-flow, BOTH compare windows — the comparison never
  crosses bases) + **THE BOOK PICKER** at the edge (the `book` query
  param on segment-pnl / cash-flow / compare — absent = IFRS,
  byte-identical to the pre-W-58 behavior until ZAKAT rows exist);
- THE MANUAL JOURNAL POST PATH: the post input gains the book literal
  (ZAKAT — «قيود تسوية يكتبها المستأجر فقط، لا إنشاء تلقائي أبداً»)
  carried onto the spec;
- THE REGISTER SURFACES: `books.store` (the register's own reads +
  the book-reconciliation report's read face — the ZAKAT-tagged
  entries' lines with the per-account signed deltas) + the
  `DualBookService` (the picker's data source + the reconciliation
  report — WHAT differs; the Zakat-base RULES are 054's own surface,
  the declaration worksheet definitions — the handoff recorded, never
  re-derived here) + the two routes on the statements' own viewing
  key (ROUTE_PERMISSIONS 1,268 → 1,270);
- THE PROVISIONING HOOK: `books-canonical.ts` materializeCanonicalBooks
  (the two rows idempotent per (tenant, code) — the 0141 §1b seed's
  existing-tenant sweep the same canonical source: one source, both
  paths) wired at the onboarding site's step 1f (the
  statutory/trade-canonical precedent's own shape).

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

### The affected family re-run

- the accounting family **16 files · 162 tests · 0 failed** (the
  fifteen standing + the new dual-book spec 5/5; the golden family
  GREEN alongside).

### The standing battery

- typecheck **8/8** · lint **8/8** · depcruise clean (**2,378 modules ·
  17,745 dependencies** — +4/+28 over the W-57 figures);
- the api unit battery **1,250/1,250** (the +2 engine arms);
- **THE 142-CHAIN FROM ZERO TWICE** (runs `58a` + `58b`): both
  `CHAIN_142_APPLIED — schema_version=142 · journal=142` →
  `[check-rls] OK — 382 catalog tables` → `SCRATCH_STOPPED exit=0`
  (the chain 142 untouched — the wave adds NO migrations);
- ROUTE_PERMISSIONS **1,270** (the tsx recount; 1,268 + 2) ·
  permissions drift **380 = 380** (zero-drift) · docs:validate
  **34/34** · id-ledger **0 errors** (implemented G 67 · INV 37 · BR
  108 — the 053 flip is W-66's) · i18n **7,748 = 7,748** (an API wave
  — no delta) · manifests **13/13**.

## The acceptance arms (the dual-book exit)

- **The register**: the provisioning hook materializes the two rows
  idempotently (×2) for the fixture tenant AND a NEW tenant; IFRS
  carries the default flag EXACTLY (the ruling (د)'s own shape);
- **The ZAKAT reconciling entry**: the manual journal posted WITH the
  tag lands ZAKAT-tagged (source `journal_entry` — the tenant's own
  authored adjustment, never auto-created);
- **The floors**: the operational source with a tag refuses typed
  `BOOK_TAG_INVALID` (the engine, BEFORE the balance check); the
  direct operational row with the tag refuses at the DB (the 0141
  adjusting-only CHECK, 23514);
- **The dual reporting (the same substrate)**: the IFRS trial balance
  EXCLUDES the zakat-only account's delta (absent row) while the rent
  carries its 1,000; the ZAKAT trial balance INCLUDES base +
  reconciling (the charge 300 + the rent 1,000); the reconciliation
  report's difference lines name the deltas EXACTLY (the charge +300
  DR, the cash −300 CR, the per-account aggregates).

## The honest disclosures

1. **The 0141 seed's scope** (declared at the spec): the migration's
   platform seed covered only the tenants present AT MIGRATION TIME —
   the spec's fixture tenant models a PROVISIONED tenant (the hook's
   own materialization; the register's arms prove the hook, not the
   historical sweep — the W-52 depth-schema spec already proved the
   seed's migration-plane gate).
2. **The book-reconciliation report's arithmetic** (declared): the
   per-account deltas aggregate in JS over the windowed difference
   rows (the signed sums at 4dp — the account-level face); the
   difference LINES themselves are the DB-computed figures
   (base_amount per line + the SQL-aggregated account_delta).
3. **The report contracts** (D-17): the book-reconciliation report's
   service-layer read stands; the registry contract
   (ALL PIN SITES TOGETHER) is W-64's own increment — declared, never
   silently deferred.
4. **The web plane** (the book picker's UI face + the reconciliation
   report's screen) is W-63's own increment.

**Exit:** the dual-book arms GREEN (the two books' statement sets
render from the same substrate; the reconciliation report's difference
lines exact; the operational-posting CHECK floor refused BY NAME — at
both the engine and the DB). **NEXT: W-59 — Forecasts + position
(T-09, D-11's three feeds).** NOT production approval — تسليم لا
قبول.
