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
