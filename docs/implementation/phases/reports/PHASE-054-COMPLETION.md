# PHASE-054 Completion Report — Tax & Corporate Compliance

> **Status:** **COMPLETE — DELIVERED 2026-12-05** (W-67 through W-81; the tag `phase/054` —
> DELIVERY, never acceptance — follows the archive step) · **Register:** CR-24 · Wave 3 /
> Stage 14 (the THIRD phase of Platform Depth — the delivered baseline: 052 (CR-22,
> Workflow) at `phase/052`, 053 (CR-23, Accounting Depth & Treasury) at `phase/053`) ·
> **Plan:** `agent-ctx/PHASE-054-MASTER-PLAN.md` (launched by the owner's standing
> dispatch on the canon phase doc + the plan's settled readings D-01…D-18) · **Boundary:**
> إذن إطلاق فقط وليست موافقة إنتاج — تسليم لا قبول

## 1. The cumulative wave ledger (every step pushed at its own commit — the owner's standing order «عند الانتهاء من أي خطوة ادفعها إلى المستودع»)

| Wave | Commit(s) | The delivery | The exit |
|---|---|---|---|
| W-0 | `008c4bb` | THE MASTER PLAN (the canon task spine T-01…T-17 + the settled readings D-01…D-18; the honest migration inventory — SIX slots 0147–0152 with the grants block its OWN slot per the 052 precedent; the reservations G-71…G-72 · INV-039 — لا كتابة خارجها) | the launch recorded; W-67…W-81 open on the delivered base `7e42301` |
| W-67 | `7b2e999` | THE FOUNDATION — the SIX slots 0147–0152 (the chain 146 → 152 · the catalog 386 → 400 · the RLS registry 382 → 396 · the drift 380 → 394 (+14 `tax.*` keys, D-03's pinned count, zero-drift from the first increment) · the SIX flags on business+enterprise at the declared neutral zero · the A-suite extension · the closed-catalog registration; the chain from zero TWICE) | acceptance #1's migration arms GREEN |
| W-68 | `2aede4c` | THE CIT PROVISION ENGINE (the jurisdiction profiles from the verified matrices only — the D-05 rate-honesty floor with the typed `RATE_UNVERIFIED` refusal + the worksheet mode; the GL-derived base over the posting engine's own reads; G-71's balanced accrual journal through the purpose-mapping machinery at the 0153 marker rows) | acceptance #2 GREEN (the verified-profile golden + the unverified worksheet-mode refusal) |
| W-69 | `8e3d01a` | THE ZAKAT WORKSHEET + THE DECLARATIONS + EXCISE/STAMP (the KSA base through the dual-book ZAKAT register — no fabricated formulas; the declaration family's filing ladder prepare → verify → file → archive through the WorkflowGateway; INV-039's TWO floors; the excise positions + the stamp duty registers with the XOR law feeding their declarations) | acceptance #3 GREEN |
| W-70 | `1e6da33` | THE WHT RULES ENGINE (the most-specific-wins resolution at the supplier-invoice posting's own seam; the certificate issuance; G-72's payable liability = Σ deducted; the ambiguity/one-sided-tamper/over-application failure packs) | acceptance #4 GREEN |
| W-71 | `a5dd3f6` | THE TAX CALENDAR + THE OBLIGATIONS TRACKER (the jurisdiction-aware definitions + the materialized obligations with the completion ladder — G-08 closed; the reminder sweep through the `tax` notifications category WITH its writer — the same-increment law; the candidate NINTH standing isolate) | acceptance #5's calendar arms GREEN |
| W-72 | `3e9e2c5` | THE MULTI-YEAR STATEMENTS + THE TP EXTRACTS (the comparative fold per (year, jurisdiction, kind, source) over the registers' own recorded figures; the TP extracts per counterparty/value band over the 053 dimension filters — data extracts only, never documentation authoring) | acceptance #5's statement arms GREEN |
| W-73 | `672da57` | THE SAF-T-STYLE AUDIT FILE EXPORT WIZARD (the documented schema map `SAF-T-SCHEMA.md` + the structured XML generation — master files + transaction lines + tax details — with the schema validation IN the test suite) | acceptance #6 GREEN |
| W-74 | `5b4e8d8` | THE INTANGIBLES + THE EPS (the v3.1/CR-46 L1-22 + the v3.2/CR-50 R-05 shares: the INTANGIBLE class family on the register + the amortization-replaces-depreciation law + the indefinite-life skip + the impairment stub + the F-10 tax feed; the IAS 33 EPS with the time-weighted staircase + the income-statement lines) | the L1-22/R-05 arms GREEN |
| W-75 | `d5698d1` | THE ZATCA-2 UBL 2.1 GENERATION (the pure generator over the PUBLIC OASIS element model with the Phase-1 QR/TLV + ICV + PIH carried INTACT; determinism by input — byte-identical XML; the rate-honesty law on every line's own stamped snapshot) | acceptance #7's generation arms GREEN |
| W-76 | `b2868fd` | THE ZATCA-2 CRYPTO MODULE + THE CSID LIFECYCLE (the XAdES-EPES signing module behind the isolated crypto boundary — REAL crypto + the public ETSI structure; the private key sealed through the AES-256-GCM artifact envelope; the CSID ladder with the single-active floor + the renewal chain) | acceptance #7's signing arms GREEN |
| W-77 | `38a8e5d` | THE ZATCA-2 CLEARANCE/REPORTING CLIENT + THE PIPELINE (the gated client refusing every live call naming GATE-1…GATE-4; the status pipeline SUBMITTED → CLEARED/REPORTED with the rejection triage + the resubmission chaining + the hardened PIH/ICV counters; the 6-arm DB spec incl. the concurrency arm) | acceptance #7 + #8 GREEN |
| W-78 | `e9121b4` | THE EGYPT ETA SUBMISSION PIPELINE (the documented stub transport + the gated client — the mirror of the W-77 seam; the pipeline over the 0150 `eta_submissions` register with the adapter-neutral sealed artifact; NO ETA wire format fabricated) | acceptance #9 GREEN (the GATE-discipline refusal proven) |
| W-79 | `5d928a7` · `b9bc6d3` · `efc0c84` | THE WEB PLANE (the D-16 data-slot boards — the ten surfaces over the ten route families: the provisions + the calendar + the declarations + the WHT/excise/stamp/equity-EPS boards + the audit-file wizard + the ZATCA dashboard + the ETA board; the NAV registry + the ⌘K palette + the FALLBACK_CRUMBS; **i18n 8,296 = 8,296 BY BOTH COUNTS** + mobile 371 standing + the RTL verification; the unit battery 2,412 → 2,472 (+60)) | acceptance #10's surface arms + the T-14/T-15 tasks GREEN |
| W-80 | `bee3496` · `ab1018a` | THE REPORTS + THE PROOF PACK (step 1: **the FIVE tax report contracts — the registry 136 → 141, ALL PIN SITES TOGETHER**; step 2: the proof pack — the G-71/G-72 goldens with the MANDATORY failure packs + the INV-039 RED/GREEN pair + the RLS matrix A1–A10 × the FOURTEEN family tables + the cross-phase gate pack + **the grep-based no-fabricated-rates check** (`pnpm check:no-fabricated-rates`); the tax family 27 → 29 spec files · 210/210) | the proof arms GREEN |
| W-81 (this closure) | `da0d0e3` · `9a0bc1f` + this commit + the sweep + the archive steps | THE CANON ROWS + THE ID_LEDGER FLIP (step 1: JOURNAL_RULES G-71…G-72 + note 24 · ACCOUNTING_INVARIANTS INV-039 · **the flip: implemented G 72 · INV 39 · BR 108**, the probe (7)'s TENTH move → G-73/PHASE-056) + THE CANON DOCS (step 2: TAX_ENGINE §7 · COUNTRY_PACKS §7 · E_INVOICING_ARCHITECTURE §3/§4 · the verification-log ETA rows · sa/eg §9 · NAVIGATION_MODEL · FEATURE_CATALOG · GATE-DISCIPLINE's delivery record) + THIS REPORT + THE TRIPLE FLIP; the full DB sweep + the archive + the tag follow as the same closure's remaining steps | **acceptance #10 (the closure)** |

## 2. The acceptance ledger — all ten criteria CLOSED

1. **Migrations apply cleanly; Drizzle mirrors and ENTITY_CATALOG rows present; the RLS attack tests A1–A10 pass over every new table** — W-67 (the chain 146 → 152 from zero TWICE; the catalog 386 → 400; the RLS registry 382 → 396; the A-suite extension) + W-80 step 2 (the `tax-rls.db.spec` 9-arm matrix over the FOURTEEN family tables: A1 no-GUC fail-closed · A2 both floors · A3 forged inserts 42501 zero residue · A4 hijacks 0 rows · A5 deletes denied · A7 no existence oracle · A8 the composite-FK law with ZERO declared exceptions + the 23503 probe · A9 six FK-chain joins confined · A10 UNION ALL + the recursive retry-chain CTE).
2. **A CIT provision run over a seeded jurisdiction with a verified rate profile posts a balanced accrual journal (G-71); the unverified jurisdiction stays in worksheet mode and refuses to post — REQUIRES_VERIFICATION honored, zero fabricated rates in the codebase (the grep check)** — W-68 (the DB spec's seven arms) + W-80 step 2 (the proof pack's golden + the failure pack with the flip-and-restore: the verification act → the VERY SAME post lands the balanced pair 280.0000/280.0000; the cross-phase gate pack) + the standing `pnpm check:no-fabricated-rates` (63 production source files · 16,140 lines · zero numeric rate literals, the statutory-zero carriers exempt).
3. **The Zakat worksheet computes the KSA base from the GL data; the declaration is immutable once filed (INV-039)** — W-69 (the dual-book ZAKAT register's own reads + the adjustments; the filing workflow; the INV-039 RED arm over BOTH floors) + W-80 step 2 (the proof pack's RED/GREEN pair: the pre-filed ladder GREEN → the FILED hop → the same acts refused typed with the figures standing).
4. **WHT: a rule-matched invoice deducts at posting, issues a certificate, and the WHT payable liability equals the sum of deductions (G-72) across the seeded fixture set** — W-70 (the golden + the four failure packs) + W-80 step 2 (the proof pack's golden transcript with the trial-balance credit = the certificates' EXACT sum + the ambiguity failure pack with the flip-and-restore GREEN over the grown world).
5. **The tax calendar tracks obligations per jurisdiction with reminders and completion states — G-08 closed; the multi-year statement and the transfer-pricing extract render over multi-year seeded data** — W-71 (the calendar + the obligations + the reminder sweep through the `tax` notifications category with its writer; the standing NINTH isolate) + W-72 (the multi-year comparative fold + the TP extracts with the tenant-entered value ladder).
6. **The SAF-T-style audit file export produces schema-valid XML per the documented schema map (validation executed in the test suite)** — W-73 (the documented map `SAF-T-SCHEMA.md` + the generation + the IN-SUITE schema validation; a style map, never a national-conformance claim).
7. **ZATCA Phase-2: a standard invoice generates valid UBL 2.1 XML, signs it with XAdES-EPES through the crypto module, and traverses SUBMITTED → CLEARED (and REPORTED for the reported flow) against the simulation environment; the Phase-1 QR/hash chain remains intact** — W-75 (the pure generator with the Phase-1 stamps INTACT + determinism) + W-76 (the REAL-crypto XAdES-EPES structure + the CSID lifecycle) + W-77 (the pipeline arms over the fake-zatca harness: STANDARD → CLEARED · SIMPLIFIED → REPORTED with the stored artifacts' digests recomputing + the stamps VERBATIM).
8. **Rejection handling: a seeded rejection produces a structured triage entry, and resubmission succeeds without incrementing the invoice counter twice (the hardened PIH/ICV concurrency test)** — W-77 (the rejection-triage + resubmission-chaining arms + the re-drive on the SAME row + the concurrency arm: two concurrent submissions, exactly one lands, the race loser refused typed; the counters idempotent).
9. **The Egypt ETA adapter refuses live submission with the documented stub reason until verification is recorded — GATE discipline preserved and tested** — W-78 (the gate arm: the production wiring refuses with `ETA_REGIME_UNVERIFIED` naming DR-003's four unmet gate items, ZERO residue) + W-80 step 2 (the cross-phase gate pack: both production clients' refusals with the checklists carried verbatim) + W-81 step 2 (the four ETA rows appended to the verification log — all NOT_VERIFIED, honestly).
10. **All CR-36 discipline gates green; the completion report appended with evidence; IMPLEMENTATION_STATUS flipped; the archive `ERP_PLATFORM_PHASE054.zip` (OA-07) + the tag `phase/054`** — W-81 (the closure: this report; the flip implemented G 72 · INV 39 · BR 108; the full battery + the DB sweep at the final head + the archive + the tag as the closure's remaining steps — every log `audit-evidence/phase054-w81/`).

## 3. The battery scope map (the closure's evidence)

| Check | The standing result | The evidence |
|---|---|---|
| typecheck 8/8 · lint 8/8 | green at every wave (the forced re-runs at the service waves; cached at the docs waves) | every wave's envelope |
| depcruise | clean — 2,522 modules · 19,075 dependencies (W-80 step 2) | `phase054-w80/depcruise-step2.log` |
| docs:validate | **34/34** | every wave's envelope |
| id-ledger | **0 errors — implemented G 72 · INV 39 · BR 108** + the self-test ALL-PROBES OK (the probe (7)'s TENTH move → G-73/PHASE-056) | `phase054-w81/id-ledger-flip.log` + `id-ledger-selftest.log` |
| the drift CLI | **394 = 394** (the +14 keys, D-03's pinned count — zero drift from the first increment) | every wave's envelope |
| ROUTE_PERMISSIONS | **1,333 → 1,383** across the service waves (the routes landing with their waves) + SESSION_ROUTES 31 | the recount logs |
| THE UNIT BATTERY | **2,412 → 2,472** (+60 at W-79 — the web plane's test files) — api 99 · 1,250 · web 58 · 382 · mobile 27 · 393 · desktop 16 · 274 · ui 3 · 43 · contracts 2 · 56 · domain-core 6 · 38 · sync-core 5 · 36 | `phase054-w79/unit-step3.log` |
| THE DB TAX FAMILY | **21 → 29 spec files** (the provision · the declaration · the withholding · the calendar · the statements · the SAF-T · the intangibles/EPS · the zatca-ubl · the zatca-csid-signing · the zatca-clearance · the eta + the proof pack's goldens + the RLS matrix) — **210/210** with the reporting golden | `phase054-w80/db-sweep-step2.log` |
| THE 155-CHAIN FROM ZERO | **TWICE** at W-67 (the foundation's six slots) and re-proven at W-78 (schema_version=155 · journal=155 → check-rls OK — 400 catalog tables); the full-suite sweep at the final head = the closure's step 4 | `phase054-w67/` + `phase054-w78/chain-w78-1.log` + `chain-w78-2.log` |
| i18n AR/EN parity | **8,296 = 8,296 BY BOTH COUNTS** + mobile 371 standing (W-79 — the first surface wave: the declared delta 6,955+n honored) | `phase054-w79/` |
| the no-fabricated-rates check | **OK — 63 files · 16,140 lines · zero numeric rate literals** | `phase054-w80/no-fabricated-rates-step2.log` |
| history-secrets | 0 violations across the phase's waves (the anchors walked) | the wave envelopes |

## 4. The GATE discipline record (the phase's headline honesty)

Both e-invoicing pipelines (ZATCA Phase-2 + Egypt ETA) shipped as **GATED pipelines**:
the UBL generation, the XAdES-EPES signing, the CSID lifecycle, the submission
registers, and the rejection-triage machinery are REAL and exercised through the
fake-authority harnesses (the same transport seams with the flags flipped), while the
production clients REFUSE every live call with the explicit UNVERIFIED error naming the
unmet gate items (GATE-1…GATE-4) — zero residue: no row, no artifact, no counter
consumed. The gate rows stand NOT_VERIFIED in the compliance-matrix verification log
(the four ZATCA rows since 2026-11-05 + the four ETA rows appended 2026-12-05);
DR-001 and DR-003 stand OPEN; **no submission claim is made anywhere** —
[GATE-DISCIPLINE-ZATCA.md](../../../decisions/compliance/GATE-DISCIPLINE-ZATCA.md)'s
delivery record: the discipline HONORED, the gates UNCHANGED.

## 5. The open-items log (transferred explicitly)

- **The verification gates** (the four ZATCA rows + the four ETA rows in the
  verification log): they open ONLY through archived official-source evidence — a
  future verified wire adapter (per regime) is a TRANSPORT SWAP at the client's
  constructor, never a pipeline rework.
- **The intangibles' impairment testing** lands at PHASE-066 L2-13 (the DRAFT-only
  evidence rows stand; the POSTED hop + the testing computation are 066's).
- **The diluted EPS layer** computes when the PHASE-067 instruments interface lands
  (the omission reason recorded; never a guess).
- **The standing recalls as transferred in the 053 completion report §4** (the
  W-52/W-60 items) ride their own records — unchanged by this phase.

## 6. The handoff to PHASE-055 (Public API & Webhooks Platform)

The ZATCA/ETA submission pipelines and the tax calendar are the FIRST CONSUMERS of
outbound event notifications once the webhook platform lands (the notification
category union + the inbox writer law stand ready); the audit-file export demonstrates
the document-generation pattern the OpenAPI publication flow will reuse. The
reservations for PHASE-055: INV-040 (the ID_LEDGER §2 row — the next invariant slot);
the probe (7) stands at G-73/PHASE-056, claimant PHASE-060.
