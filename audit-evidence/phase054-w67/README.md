# PHASE-054 — W-67 THE FOUNDATION — the wave's evidence envelope

**Delivered 2026-12-02** (T-01 + T-02, the foundation wave; the standing order
honored — this step pushed at its own completion, on the W-0 plan head).

§0a first: the remote verified — `main @ 008c4bb` = the W-0 plan head; the
EIGHT tag anchors intact (`phase/046`=`88568da`→`4ddb39f` · `phase/047` ·
`phase/048` · `phase/049` · `phase/050` · `phase/051` · `phase/052` ·
`phase/053`=`5a241a7`→`7e42301`); the working tree clean at HEAD.

## THE SIX MIGRATIONS (the F1 dated correction recorded at the plan's §2 BEFORE the first push of the slot's code)

The plan's original §2 letter declared FIVE slots with the `tax` category
widening riding 0149 — the honest implementation follows the precedents' own
laws: the grants block is its OWN slot (the 0142 pattern — **SIX slots
0147–0152**) and the category widening lands at W-71 WITH its writer (the
same-increment law, the 0118/0123/0131/0143 precedent). The correction is
recorded inside the plan (the F1 law) with this envelope's own disclosure.

| Slot | The delivery |
|---|---|
| `0147_tax_provisions` | `tax_provision_runs` (the CIT runs with the rate-honesty floor: the REQUIRES_VERIFICATION default + the VERIFIED-shape floors + the one-live-run partial unique + the posted-shape floors with the journal link) + `tax_provision_lines` (the GL-derived components) + `tax_declarations` (the CIT/ZAKAT/WHT/EXCISE/STAMP family with the filing ladder + INV-039's shape floors + the CIT⇔run-link law) |
| `0148_withholding_excise_stamp` | `withholding_tax_rules` (the most-specific-wins set) + `withholding_certificates` (the idempotence floor: one per source+rule) + `excise_positions` (the one-live per item+jurisdiction) + `stamp_duty_registers` (the ad-valorem/fixed XOR law) |
| `0149_tax_calendar` | `tax_calendar` (the obligation definitions with the due rules + the reminder leads) + `tax_obligations` (the idempotent materialization + the completion ladder + the declaration link) |
| `0150_zatca_phase2` | `zatca_certificates` (the CSID lifecycle + the secrets-managed key ref — never the key itself + the single-active law) + `zatca_submissions` (the PIH/ICV stamps + the UBL artifact + the one-live-submission partial unique + THE IDEMPOTENT COUNTER KEY (the concurrent-submission hardening's DB floor) + the resubmission chain) + `eta_submissions` (the mirror shape — the provider swap) |
| `0151_intangibles_eps` | the INTANGIBLE class family on `asset_categories` (the class column + the finite/indefinite flag with the class law) + `asset_impairments` (the interface stub with the arithmetic CHECKs — the PHASE-066 landing) + `equity_share_movements` (the IAS 33 register with the direction law) |
| `0152_tax_grants` | **THE DATA-ONLY GRANTS BLOCK** (the 0142 §5 pattern): the FOURTEEN `tax.*` keys + the SIX flags (the underscore shape — the F1 law, the doc §4's `tax.zatca-phase2` renamed `tax.zatca_phase2` at every site with the dated note) |

## THE MIRRORS (every one in the same increment)

- `_journal.json` +6 (idx 146–151) · `migrations.ts` +6 tags with the dated
  comments · `migrations.spec.ts` (the dated ledger note + the last-tag
  assertion `0152_tax_grants`)
- **The Drizzle mirror**: the FOURTEEN tables + the two `asset_categories`
  columns in `apps/api/src/db/schema.ts` (the W-52 precedent — the plan's D-02
  letter binds the mirror)
- **`ENTITY_CATALOG.md`**: +14 rows (the count **386 → 400 EXACT**, verified
  by grep) + the dated header note
- **The A-suite registry** (`tables.registry.ts`): +14 registrations (the
  generated A1–A10 family covers every new table)
- **The matrix §3.7**: the FOURTEEN keys' rows (both sides together with the
  0152 seed — the drift law)

## The wave's battery (this session's own runs, every log this folder)

| Check | Result | Log |
|---|---|---|
| typecheck | **clean 8/8** (api re-run fresh after the mirror) | `typecheck.log` |
| lint | **clean 8/8** | `lint.log` |
| docs:validate | **34/34** | `docs-validate.log` |
| THE API UNIT BATTERY | **99 files · 1,250/1,250 GREEN** (the standing count preserved; the first run caught the spec's SEED_PATHS copy missing 0152 — the 0086 lesson re-applied in the same change) | `unit-api.log` |
| permissions drift (CLI) | **394 = 394 — OK** (the first CLI run caught the CLI's own seed list — the same lesson, fixed in the same increment) | `permissions-drift.log` |
| id-ledger | **0 errors — implemented G 70 · INV 38 · BR 108** (the G-71/G-72/INV-039 reservations standing) + the self-test ALL-PROBES OK | `id-ledger.log` + `id-ledger-selftest.log` |
| **THE 152-CHAIN FROM ZERO TWICE** | `schema_version=152 · journal=152` → `[check-rls] OK — 400 catalog tables` → `SCRATCH_STOPPED exit=0` (BOTH runs; the script's printed CHAIN_144 label is the W-60-era artifact — the LIVE counts beside it are the truth, the F1 literal-truth law) | `chain-from-zero-1.log` + `chain-from-zero-2.log` |
| THE A-SUITE (the generated A1–A10 family over the 14 new registrations) | **12/12 GREEN** (the whole chain 152 applied from zero by the suite's own boot) | `isolation-a-suite.log` |
| identity-flows (the catalog count + the viewer whitelist) | **21/21 GREEN** (the count 380 → 394 with the dated note; THE VIEWER GOT NO TAX KEYS — the whitelist untouched, the W-66 drift class avoided by design) | `identity-flows.log` |
| ROUTE_PERMISSIONS | **1,333 + SESSION_ROUTES 31 — UNCHANGED** (the tsx recount; keys-seed-first — the routes land with the service waves) | (the recount, this session) |

## The wave's own honest catches (both disclosed, both fixed in the same increment)

1. **THE SPEC'S SEED_PATHS COPY (the 0086 lesson re-encountered):** the first
   api unit run failed the drift spec — the matrix had 394, the spec's seed
   reading missed the 0152 path (the spec's own copy of the seed list). Fixed
   in the same change (the spec's copy extends in the SAME change — the
   documented law); re-run green.
2. **THE CLI'S SEED LIST (the same class, the second face):** the CLI drift
   checker carries its own list — the same miss, caught by the wave's own
   gate re-run; fixed in the same increment; 394 = 394 green.
3. **THE IDENTITY-FLOWS COUNT (the W-52 precedent's own face):** the spec's
   catalog-count assertion 380 → 394 with the dated note — the same-increment
   law honored.

## The constants at the wave's exit (the plan §2's fingerprint, delivered)

**the chain 146 → 152 · the catalog 386 → 400 (check-rls's own count) · the
RLS registry 382 → 396 (the +14 registrations) · the drift 380 → 394
zero-drift from the first increment · the flags +6 on business+enterprise at
the declared neutral zero, STARTER NONE · ROUTE_PERMISSIONS 1,333 +
SESSION_ROUTES 31 unchanged.**

W-67 DELIVERED — the foundation stands: the six slots, every mirror, the
A-suite over all fourteen, the chain from zero twice. NEXT: W-68 — the CIT
provision engine (T-03: the jurisdiction profiles from the verified matrices
only, the worksheet mode + the typed RATE_UNVERIFIED refusal, the G-71
posting as a balanced accrual journal through the purpose-mapping machinery).
NOT production approval — تسليم لا قبول.
