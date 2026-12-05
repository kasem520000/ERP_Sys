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

---

# W-80 step 2 — THE PROOF PACK (T-16's golden share, the second half)

**Delivered 2026-12-05** (the standing order honored: this step pushed at its own
completion, on the step-1 head `bee3496`).

§0a: the remote verified FIRST — `origin/main @ bee3496` = the step-1 head = the local
HEAD at the step's open; the working tree clean; fetch clean.

## The step's delivery (the proof pack — the master plan §3 W-80's own letter + the test matrix §4's proof-pack row)

| Layer | The delivery |
|---|---|
| `apps/api/src/__db__/tax/tax-goldens.db.spec.ts` (NEW — 5 arms) | **THE GOLDEN FAMILY** (the 053 W-65 depth-goldens pattern verbatim, the 052 W-50 workflow-goldens precedent's own shape): **G-71 GOLDEN + THE MANDATORY FAILURE PACK** — the GL world (2400 − 900 − 100 deduction = 1400 base × the tenant-entered 20% = 280) with the RED side: the unverified profile's post refused typed `RATE_UNVERIFIED` naming the jurisdiction + the verification state, ZERO residue at the source key (no journal row; the run stays COMPUTED) → THE FLIP-AND-RESTORE: the in-test verification protocol act (the test IS the protocol — never a seed) flips the profile VERIFIED and the VERY SAME post lands the balanced accrual pair (DR `TAX_PROVISION_EXPENSE` / CR `TAX_PROVISION_LIABILITY` at the 0153 template markers — ΣDR = ΣCR EXACTLY 280.0000) · **G-72 GOLDEN + THE MANDATORY FAILURE PACK** — the rule-matched deductions through the REAL SupplierInvoiceService (the most-specific-wins law: the partner override 10% beats the general 5%) + the certificates per deduction + the payable's trial-balance credit = the certificates' EXACT sum (150.0000 = 100 + 50) + the RED side: the overlapping partner-specific pair refused the posting typed `WHT_RULE_AMBIGUOUS` with the full payload (fail-closed — never a guessed rate), ZERO residue (no journal, no certificate, the G-72 world unchanged) → THE FLIP-AND-RESTORE: one member of the pair deactivated, the VERY SAME invoice posts GREEN (the surviving rule's 20.0000 deduction + its certificate; G-72 exact again over the grown world 170.0000 = 100 + 50 + 20) · **THE INV-039 RED/GREEN PAIR** — the GREEN side: the CIT declaration over the G-71 POSTED run (the run's own recorded base 1400.0000) walks prepare → verify GREEN; the FILED hop lands the stamps together → the RED side: the very same acts refuse typed `TAX_DECLARATION_IMMUTABLE` with the full payload + THE STORE-GUARD WHERE LAW (a direct status write on the FILED row matches NOTHING — the figures stand) · **THE CROSS-PHASE GATE PACK** — the ZATCA-2 clearance/reporting client + the Egypt ETA client (the PHASE-023/037 substrate seams, RISK-005/007, DR-001/DR-003 OPEN): both production clients refuse every live call with the explicit UNVERIFIED error NAMING the unmet gate items GATE-1…GATE-4 (the checklists carried verbatim), `regimeVerified` reading false on both — no wire format fabricated |
| `apps/api/src/__db__/tax/tax-rls.db.spec.ts` (NEW — 9 arms) | **THE RLS ATTACK MATRIX A1–A10 over the FOURTEEN PHASE-054 FAMILY TABLES** (the 0147–0151 family; the depth-rls precedent's exact attack vocabulary): the victim W80R world (one row per table seeded as the attack surface, its substrate raw-inserted: an account, a fiscal year + its August period, a partner, a branch, a uom + an item, an asset category + an asset, plus the zatca retry-chain pair) and the DEDICATED BOUNDARY TENANT W80R2 (empty BY CONSTRUCTION, never written) — **A1** no-GUC reads fail closed (0 rows × 14) · **A2** the attacker's GUC never exposes the victim's rows at BOTH floors (the raw SQL counts + the stores' own list surfaces: runs, declarations, rules, certificates, calendar, obligations, movements) · **A3** forged-tenant INSERTs reject 42501 with ZERO residue (the SAME bodies that seeded the victim) · **A4** staged UPDATE hijacks touch 0 rows byte-identically · **A5** DELETEs denied on ALL FOURTEEN (no grant by design) · **A7** id-probes leak no existence (0 rows + the typed finds answer the SAME not-found for a foreign id as for an absent one — runs, declarations, rules, certificates, obligations, movements) · **A8** THE COMPOSITE-FK LAW (the pg_constraint catalog walk: every child FK is (id, tenant_id) or the tenants root — the 054 family carries ZERO declared exceptions) + a live FK-inversion probe rejecting 23503 · **A9** the FK-chain joins stay confined (provision lines → runs · certificates → rules · obligations → calendar · zatca submissions → certificates · impairments → assets · the zatca retry chain) · **A10** UNION ALL over every table + a recursive CTE (the zatca retry-chain walk) stay confined |
| `scripts/check-no-fabricated-rates.ts` + `package.json` | **THE GREP-BASED NO-FABRICATED-RATES CHECK** (the acceptance #2's own letter — `pnpm check:no-fabricated-rates`): the tax module's production source + the reporting registry's tax-compliance contracts walked line by line (63 files · 16,140 lines, the specs/fixtures excluded — their rates are the tenants' own fixture data by construction), every numeric literal bound to a rate-shaped identifier checked against the honest carriers (the statutory-zero carriers `rate: "0.0000"` — the exempt/out-of-scope/zero-rated law, the resolver's own letter) — ZERO fabricated rates; exit 1 with the offenders named if ever one lands |
| The ledger | `agent-ctx/NEXT_ACTION.md` — the W-80 wave entry (steps 1–2) prepended, restoring the wave-by-wave ledger discipline (the W-78 head the last standing entry) |

## The step's battery (every log this folder)

| Check | Result | Log |
|---|---|---|
| THE PROOF PACK STANDALONE | **2 files · 14/14 GREEN** (the goldens 5 + the RLS matrix 9) | `db-proof-pack-step2.log` |
| THE AFFECTED-FOLDER DB SWEEP | **the tax family 29 spec files (27 → 29 incl. the two proof specs) + the reporting golden: 30 files · 210/210 GREEN** (the golden's registry pins re-proven: the 141 snapshot at the DB plane) | `db-sweep-step2.log` |
| typecheck | **clean 8/8** (7 cached — the api package re-run for the new specs) | `typecheck-step2.log` |
| lint | **clean 8/8** (7 cached) | `lint-step2.log` |
| depcruise | **clean — 2,522 modules · 19,075 dependencies** | `depcruise-step2.log` |
| docs:validate | **34/34** | `docs-step2.log` |
| id-ledger | **0 errors — implemented G 70 · INV 38 · BR 108** | `ledger-step2.log` |
| permissions drift | **394 = 394 (zero new keys)** | `drift-step2.log` |
| the no-fabricated-rates check | **OK — 63 files · 16,140 lines · zero numeric rate literals** (the statutory-zero carriers exempt) | `no-fabricated-rates-step2.log` |
| ROUTE_PERMISSIONS | **1,383 unchanged · SESSION_ROUTES 31 (zero route-bearing changes — the DB plane + the check script)** | `recount-step2.log` (the tsx recount `route-permissions-recount.ts`) |

## The step's honest notes

1. **THE TWO FIRST-RUN CATCHES (both self-caught, both fixed in the same increment)**:
   (a) THE UOM SUBSTRATE SLIP — the RLS spec's item insert rode the W-69 subquery shape
   (`SELECT id FROM uoms WHERE code = 'PCS'`) which presumed the seeded master data
   the W-69 tenant carried; the RLS victim tenant seeds NOTHING — the subquery
   returned NULL and the not-null floor fired. Fixed: the dedicated uom row in the
   substrate (the raw-insert law's own shape). (b) THE A8 PROBE'S UNIQUE COLLISION —
   the FK-inversion probe's line_no 1 collided with the victim's own
   `(run_id, line_no)` unique (23505 fired ahead of the FK); re-aimed at line_no 2
   with the dated note at the site — the FK is the constraint that fires (23503).
2. **The wave's mid-increment scope (the scope-label law)**: step 2 is the DB plane +
   the check script — zero route-bearing changes (ROUTE_PERMISSIONS 1,383 ·
   SESSION_ROUTES 31 unchanged), zero migration (the chain 155 stands from W-78's
   twice-proven scratch runs — the full-chain re-proof + the full unit battery are
   W-81's closure envelope), zero unit-spec additions (the battery 2,472 standing from
   W-79). The depcruise delta (+39 modules · +325 dependencies over W-78's
   2,483/18,750) carries W-79's web-plane additions + this step's two proof specs.
3. **The goldens' world**: the G-71/G-72/INV-039 transcripts ride the proof pack's
   OWN dedicated tenant W80G (never the shared goldens) — the W-68/W-69/W-70
   acceptance arms stand untouched in their own specs (re-proven green in this
   step's sweep: 30 files · 210/210).

NEXT: W-81 — Docs + gates + closure (T-16 + T-17: the canon rows JOURNAL_RULES
G-71/G-72 + note 24 + ACCOUNTING_INVARIANTS INV-039 · the docs TAX_ENGINE ·
COUNTRY_PACKS · E_INVOICING_ARCHITECTURE (Phase-2) · the compliance-matrix sa/eg +
verification-log rows · NAVIGATION_MODEL · REPORT_CATALOG · FEATURE_CATALOG · the
decision records · THE ID_LEDGER FLIP (implemented G 72 · INV 39 · BR 108 + the
probe's TENTH move → G-73/PHASE-056) · the completion report + the full DB sweep at
the final head + the archive `ERP_PLATFORM_PHASE054.zip` (OA-07 — FLAT, the
commit-hash first, additive-only) + the tag `phase/054`). NOT production approval —
تسليم لا قبول.
