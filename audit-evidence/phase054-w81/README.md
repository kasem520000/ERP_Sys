# PHASE-054 — W-81 DOCS + GATES + CLOSURE (step 1 — the canon rows + the ID_LEDGER flip) — the evidence envelope

**Delivered 2026-12-05** (T-16 + T-17's first half; the standing order honored:
this step pushed at its own completion, on the W-80 step-2 head `ab1018a`).

§0a: the remote verified FIRST — `origin/main @ ab1018a` = the W-80 step-2 head =
the local HEAD at the step's open; the working tree clean; fetch clean.

## The step's delivery (the canon rows — the ID_LEDGER's reserved wordings «لا كتابة خارجها»)

| Layer | The delivery |
|---|---|
| `docs/accounting/JOURNAL_RULES.md` §7 + note 24 | **G-71** (the CIT provision's balanced accrual journal — the rate-honesty floor at the post: the ONE posting engine on the source key `tax_provision:{run}:post`, DR `TAX_PROVISION_EXPENSE` (5970) / CR `TAX_PROVISION_LIABILITY` (2155) at the 0153 template marker rows, Σ DR = Σ CR EXACTLY; the typed `RATE_UNVERIFIED` refusal with ZERO residue — the worksheet mode the only mode for an unverified profile; the one-shot worksheet law + the POSTED immutability + the unseeded-jurisdiction refusal; the golden + the proof pack's failure pack with the flip-and-restore) · **G-72** (the WHT payable liability = the sum of deducted amounts — the posting-seam deduction: the supplier-invoice posting's OWN seam, the most-specific-wins resolution, the AP credit reduced + the payable credited the SAME amount, the payable's trial-balance credit = the certificates' EXACT sum; the failure packs — the `WHT_RULE_AMBIGUOUS` fail-closed refusal + the `WHT_JOURNAL_LINK_INVALID` one-sided tamper + the `WHT_ALREADY_DEDUCTED` over-application floor; the golden + the proof pack's failure pack with the flip-and-restore) · **note 24** (the ledger-free-by-design record: the tax registers NEVER post on their own — G-71's pair through the purpose-mapping machinery, G-72's deduction through the posting adapter's WHT seam; the rate-honesty law D-05 + the no-fabricated-rates grep check + the gated adapters RISK-005/007) |
| `docs/accounting/ACCOUNTING_INVARIANTS.md` | **INV-039** (the tax declaration immutability once FILED — the two structural floors: the service's typed `TAX_DECLARATION_IMMUTABLE` refusal on every act path + the store-guard WHERE law proven at the DB itself; the 0147 filed/archived shape CHECKs + the one-declaration partial unique; the CIT⇔run-link law; the RED/GREEN invariant pair; the registers ledger-free by design) |
| `docs/planning/ID_LEDGER.md` | **THE FLIP** (atomic with the canon rows): the 054 row → DELIVERED 2026-12-05 · §1's implemented-through **G-01…G-72 · INV-001…INV-039** (BR unchanged at BR-001…BR-108) |
| `scripts/check-id-ledger.ts` | **THE CHECKER'S SELF-TEST PROBE (7)'s TENTH MOVE → G-73/PHASE-056, claimant PHASE-060** (the W-15 precedent — the probe's expected owner updated with the move) |

## The step's battery (every log this folder)

| Check | Result | Log |
|---|---|---|
| id-ledger (the flip, LIVE) | **0 errors — implemented G 72 · INV 39 · BR 108** (reservations: 10 phases, 13 ids) | `id-ledger-flip.log` |
| the checker's self-test | **ALL-PROBES OK** (probe (7) OK at the TENTH move — G-73/PHASE-056, claimant PHASE-060) | `id-ledger-selftest.log` |
| docs:validate | **34/34** | `docs-validate-step1.log` |

NEXT (step 2 — the canon docs): TAX_ENGINE · COUNTRY_PACKS · E_INVOICING_ARCHITECTURE
(Phase-2) · the compliance-matrix sa/eg + verification-log rows · NAVIGATION_MODEL ·
FEATURE_CATALOG · the decision records. NOT production approval — تسليم لا قبول.

---

# W-81 step 2 — THE CANON DOCS (T-16's docs half)

**Delivered 2026-12-05** (the standing order honored: this step pushed at its own
completion, on the step-1 head `da0d0e3`).

## The step's delivery (the canon docs — the phase doc §5's own list)

| Doc | The delivery |
|---|---|
| `docs/localization/TAX_ENGINE.md` §7 (NEW) | **THE CORPORATE COMPLIANCE FAMILY** — the eight-engine table (CIT provisions · WHT rules · excise/stamp registers · the declaration family · the tax calendar · multi-year statements + TP extracts · the audit file · ZATCA Phase-2/ETA) with each engine's honesty floors + the standing no-fabricated-rates check record (`pnpm check:no-fabricated-rates`) |
| `docs/localization/COUNTRY_PACKS.md` §7 | The `tax` runtime-consumer row extended with the PHASE-054 corporate engines' law: the jurisdiction validated against the SEEDED pack registry (the typed `JURISDICTION_NOT_FOUND` refusal) while the pack rows NEVER carry the corporate rates — every CIT/WHT/excise/stamp rate is TENANT DATA with its cited source (D-05) |
| `docs/localization/E_INVOICING_ARCHITECTURE.md` §3/§4 | **THE PHASE-2 (FCA) DELIVERY RECORD** (§3): the UBL 2.1 generation + the XAdES-EPES signing + the CSID lifecycle + the clearance/reporting client + the pipeline — all behind the same four NOT_VERIFIED gate items · **THE ETA MIRROR RECORD** (§4): the documented stub + the gated client + the mirror pipeline under DR-003's DEFERRED recommendation (NO ETA wire format fabricated) |
| `docs/localization/compliance-matrix/verification-log.md` | **THE FOUR ETA GATE ROWS APPENDED** (dated 2026-12-05, all NOT_VERIFIED — GATE-1 the official API documentation review archived · GATE-2 the certificate-enrollment confirmation · GATE-3 the scope-approving decision record (DR-003 OPEN) · GATE-4 the verification log's own ETA rows — the self-referential fourth item, turns VERIFIED only together with the three above) + §2 rewritten: both pipelines ride their gate rows, the production clients refuse with the explicit UNVERIFIED error naming the unmet items |
| `docs/localization/compliance-matrix/sa.md` §9 | **Two rows**: the corporate compliance engines (CIT + Zakat + WHT + excise/stamp + calendar + statements — SHIPPED W-68…W-72/W-80, G-71/G-72/INV-039 + the no-fabricated-rates standing check) + the ZATCA Phase-2 (FCA) pipeline (SHIPPED BEHIND THE SAME GATE W-75…W-77 — the four 2026-11-05 gate items unchanged) |
| `docs/localization/compliance-matrix/eg.md` §9 | The ETA adapter row flipped NOT_STARTED → **SHIPPED AS THE GATED MIRROR PIPELINE** (W-78: the mirror register + the pipeline real and exercised; the documented stub refusing live submission naming DR-003's unmet gate items; the four ETA rows now standing in the verification log; no ETA integration claim) |
| `docs/ui/NAVIGATION_MODEL.md` §1 + §9 | **THE TAX & COMPLIANCE GROUP** (group 8, الضرائب والامتثال — inserted after treasury, the producer → consumer adjacency the 042 insertion pinned; the Reports/Partners/Settings/HR groups renumbered 9/10/11/12) + the §9 phasing row (the ten D-16 data-slot boards, the AR/EN parity by both counts, the six feature flags on business+enterprise, the ⌘K palette + FALLBACK_CRUMBS riding the same rows) |
| `docs/product/FEATURE_CATALOG.md` | The `tax.corporate` row extended to the full delivered scope (W-68/W-69/W-72/W-74/W-80: the statements + TP extracts + the INTANGIBLE class family + the equity/EPS + the five report contracts) + the `fixed_assets.register` row's INTANGIBLE class family note (W-74: `assetClass` TANGIBLE default \| INTANGIBLE + the `indefiniteLife` flag + the DRAFT-only impairment evidence rows) |
| `docs/decisions/compliance/GATE-DISCIPLINE-ZATCA.md` §4 | **THE PHASE-054 DELIVERY RECORD** — the discipline HONORED, the gates UNCHANGED: the pipeline shipped gated (the fake-zatca harness proves the outcome matrix; the production client refuses every live call naming GATE-1…GATE-4 with zero residue); the submission claim stays unmade |

## The step's battery (every log this folder)

| Check | Result | Log |
|---|---|---|
| docs:validate (after the canon docs) | **34/34** | `docs-validate-step2.log` |
| id-ledger (after the canon rows) | **0 errors — implemented G 72 · INV 39 · BR 108** | `id-ledger-step2.log` |
| the no-fabricated-rates check | **OK — 63 files · 16,140 lines · zero numeric rate literals** | `no-fabricated-rates-step2.log` |

NEXT (step 3 — the completion report + the status flips): the
`reports/PHASE-054-COMPLETION.md` (the cumulative wave ledger with every commit · the
ten acceptance criteria CLOSED with the evidence) + the phase doc header flip →
COMPLETE — DELIVERED + the IMPLEMENTATION_STATUS row + both NEXT_ACTION copies → the
PHASE-055 handoff. NOT production approval — تسليم لا قبول.

---

# W-81 step 4 — THE FULL DB SWEEP + THE FULL BATTERY at the final head (T-17)

**Delivered 2026-12-05** (the standing order honored: this step pushed at its own
completion, on the step-3 head `29ea5ca`).

## The step's delivery — the full-suite sweep caught and fixed FOUR LATENT DEFECT CLASSES

The scope-label law (the affected folders per wave) left cross-family pin copies
unexercised since their waves — the closure's full-suite sweep exists to catch exactly
this, and it did. **Every catch self-caught, every fix in the same increment, every
claim site carrying the dated note:**

| The catch | The defect | The fix |
|---|---|---|
| **THE IDENTITY-ISOLATION LAG** | The W-67 registry widening (+14 tables to `tables.registry.ts`) updated the generated `a-suite.db.spec` but NOT the PHASE-003 full attack suite's OWN_ROW/seedFixtures/MISMATCHED_INSERT triple — the suite's A-walk crashed at the first unregistered table | The 054 family's fourteen tables ride the full A1–A10 family: the seeding (the 5400000N id block over the standing fixtures — periods c2c2c2c2 · accounts b0b0b0b0 · partners b5b5b5b5 · items babababa · assets fa1a1a1a) + the OWN_ROW pair + the A3 attack shapes — **2,256/2,256 GREEN** |
| **THE REGISTRY-PIN LAG ×7** | The W-80 registry widening (136 → 141) moved ALL the pin sites it knew but the cross-family DB + unit copies lagged: `depth-reports` (the a1 first-red) · `cmms-reports` (the a2 first-red) · `quality-reviews-hazards` · `industry-018` · `industry-019` · `trade-reports` · `consolidation-contracts` (×2 pins + its local KNOWN_PERMISSIONS catalog missing the +5 keys) | Every pin moved to 141 + the consolidation spec's local catalog carrying the five `tax.*` keys — each claim site carrying the dated W-80 note with the closure-catch disclosure |
| **THE TENANCY MARKER LAG ×7** | The W-68 0153 template markers (+2 accounts 2155/5970 + 2 purposes — the G-71 pair) updated the template but the tenancy provisioning pins lagged: `tenancy-provisioning` (×5 pins) + `tenancy-http` (×2 pins) | 82 → 84 accounts · 59 → 61 purposes across all seven pins, each with the dated W-68 note |
| **THE RE-RUN LAW** | The b8 chunk needed three passes (the tenancy pins surface one per run — the assertion order) + the smoke chunk re-run after the isolation fix + the unit battery re-run after the consolidation fix | Every re-run's RED log superseded by the GREEN log at the same path (the wrapper's own stamp the truth); the honest sequence disclosed here |

## The full-suite sweep (every log this folder — the chunking plan `parts.json`, every part's file count verified)

| Part | Files · Tests | Part | Files · Tests |
|---|---|---|---|
| chunk-smoke (the isolation pair + migrations) | 3 · 2,275 | chunk-a1…a9 (the accounting/communication/cmms/configuration/files/partners/payroll/purchasing/quality/reporting families) | 159 · 1,210 |
| chunk-b1…b9 (the sales/sync/tax/treasury/workflow/hr + tenancy families) | 184 · 1,638 | chunk-perf (the performance family + master-data) | 5 · 23 |
| THE NINE STANDING ISOLATES (soak · fcm · email · cmms · quality · trade · workflow · guarantees · **the NINTH: the tax reminder sweep**) | 9 · 46 | **THE FULL DB SWEEP** | **360 files · 5,192/5,192 GREEN** |

## The step's battery (every log this folder)

| Check | Result | Log |
|---|---|---|
| **THE 155-CHAIN FROM ZERO TWICE** | `schema_version=155 · journal=155` → `[check-rls] OK — 400 catalog tables` → `SCRATCH_STOPPED exit=0` (BOTH runs) | `chain-w81-1.log` + `chain-w81-2.log` |
| **THE FULL UNIT BATTERY (8/8)** | **2,472/2,472 GREEN** (api 99·1,250 · web 69·382 · mobile 27·393 · desktop 16·274 · ui 3·43 · contracts 2·56 · domain-core 6·38 · sync-core 5·36 — the consolidation repair re-proven api-alone: `unit-api-repair.log`) | `unit-battery.log` |
| typecheck | **clean 8/8** | `typecheck-sweep.log` |
| lint | **clean 8/8** | `lint-sweep.log` |
| depcruise | **clean — 2,522 modules · 19,075 dependencies** | `depcruise-sweep.log` |
| i18n AR/EN parity + mobile | **8,296 = 8,296 · mobile 100%** | `i18n-parity.log` + `mobile-i18n.log` |
| tokens + manifests | **OK · 13/13 valid** | `mobile-tokens.log` + `manifests.log` |
| docs:validate | **34/34** | `docs-validate-sweep.log` |
| id-ledger + the self-test | **0 errors (implemented G 72 · INV 39 · BR 108) · ALL-PROBES OK (14 ✓)** | `id-ledger-sweep.log` + `id-ledger-selftest-sweep.log` |
| permissions drift | **394 = 394** | `drift-sweep.log` |
| ROUTE_PERMISSIONS | **1,383 · SESSION_ROUTES 31** | `recount-sweep.log` |
| history-secrets | **0 violations · 10,707 allowlisted hits (the EIGHT tag anchors walked intact)** | `history-secrets.log` |
| capabilities | **agree** | `capabilities.log` |
| the shells + the boundary | **PASS · PASS** | `desktop-shell.log` + `mobile-shell.log` + `boundary-negative.log` |
| the no-fabricated-rates check | **OK — 63 files · 16,140 lines · zero numeric rate literals** | `no-fabricated-rates-sweep.log` |

NEXT (step 5 — the closure's last step): the archive `ERP_PLATFORM_PHASE054.zip`
(OA-07 — FLAT, the commit-hash first, additive-only, excluding every standing zip —
أرشفة الأرشيف ممنوعة) + the tag `phase/054` (DELIVERY, never acceptance). NOT
production approval — تسليم لا قبول.

---

# W-81 step 5 — THE ARCHIVE + THE TAG (the closure's last step)

**Delivered 2026-12-05** (the standing order honored: this step pushed at its own
completion, on the step-4 head `7f73e89`).

## The archive — `ERP_PLATFORM_PHASE054.zip` (OA-07, the physical shape of 049…053)

- **The git-tracked tree at the closure head `7f73e89`** (5,854 files) + the
  **COMMIT_HASH file FIRST** (the closure head's full hash as the first entry) =
  **5,855 entries, zero directory entries — FLAT, no zip comment**;
- **THE ADDITIVE-ONLY LAW**: every member byte-verified against the git blob at the
  closure head — **5,854 of 5,854 ALL BYTE-IDENTICAL, verified from the zip side**;
- **EXCLUDING every standing platform zip** (أرشفة الأرشيف ممنوعة — the zip never
  contains another zip; the TWENTY standing zips 034_FINAL…053 verified untouched
  20/20).

## The tag

`phase/054` — DELIVERY, never acceptance (the standing ruling).

## THE PHASE CLOSED

W-67 the foundation (the six slots 0147–0152 + every mirror — the drift 380 → 394
zero-drift from the first increment) · W-68 the CIT provision engine (G-71, the
REQUIRES_VERIFICATION discipline) · W-69 the Zakat worksheet + the declarations +
excise/stamp (INV-039) · W-70 the WHT rules engine (G-72) · W-71 the tax calendar +
the obligations (G-08, the NINTH standing isolate) · W-72 the multi-year statements +
the TP extracts · W-73 the SAF-T-style audit file wizard · W-74 the intangibles +
the EPS (L1-22 + R-05) · W-75 the ZATCA-2 UBL 2.1 generation · W-76 the ZATCA-2
crypto + the CSID lifecycle · W-77 the ZATCA-2 clearance/reporting client + the
pipeline (the hardened PIH/ICV counters) · W-78 the Egypt ETA mirror pipeline (the
GATE discipline — DR-003 standing) · W-79 the web plane (the ten D-16 data-slot
boards — i18n 8,296 BY BOTH COUNTS; the unit battery 2,412 → 2,472) · W-80 the
reports (registry 136 → 141) + the proof pack (the G-71/G-72 goldens + the failure
packs + the INV-039 RED/GREEN pair + the RLS A1–A10 × 14 + the cross-phase gate
pack + the no-fabricated-rates check) · W-81 the closure (the canon rows + the
ID_LEDGER flip — implemented G 72 · INV 39 · BR 108, the probe (7)'s TENTH move →
G-73/PHASE-056 — + the canon docs + the completion report + the triple flip + THE
FULL SWEEP at the final head: 360 files · 5,192 tests · 0 failed, the four latent
defect classes caught and fixed with the dated notes + this archive + the tag).

**The ten criteria #1…#10 ALL CLOSED. تسليم لا قبول — NOT production approval.**
