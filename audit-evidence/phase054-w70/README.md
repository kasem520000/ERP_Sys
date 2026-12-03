# PHASE-054 — W-70 THE WHT RULES ENGINE — the wave's evidence envelope

**Delivered 2026-12-03** (T-05, acceptance #4; the standing order honored — this step pushed
at its own completion, on the W-69 head `8e3d01a`).

§0a: the remote verified at the wave's open (origin/main = the W-69 head; the recovery
disclosed: the SEVENTEENTH environment reset — every `.git` wiped again, the working tree
recovered verbatim via git init + fetch + reset --hard at `8e3d01a`, ZERO local-only files
verified before the reset, ZERO diff after). The environment re-provisioned in this session:
the pnpm shim on corepack 9.15.9 · the frozen-lockfile install from the warm store (23.8s)
· **the chromium-1248 pair provisioned BEFORE the battery** (the W-18 lesson re-encountered:
the first unit run caught the missing pair, provisioned, re-run green — both logs kept
honest in this session's commit message, `unit-w70.log` is the GREEN re-run).

## The wave's delivery (T-05, D-08 — acceptance #4)

| Layer | The delivery |
|---|---|
| `domain/withholding-math.ts` | THE PURE FOLD — the most-specific-wins resolution (partner > jurisdiction+nature, the 0148 §1 letter: a partner-specific rule overrides every general rule; the rule's own (jurisdiction, nature) is its classification face — the certificate's evidence + the WHT declaration feed's grouping, never a lookup key the posting guesses) + THE AMBIGUITY FLOOR (multiple live rules at the same specificity refuse typed — fail-closed, never a guessed rate) + THE DEDUCTION (taxFromNet's own /100 convention: `roundHalfUp(net × rate / 100)` at 4dp — the money rounds ONCE) + the over-application backstop. RATE-BLIND by design (D-05) |
| `domain/tax-errors.ts` (+5) | THE TYPED FAMILY: `WHT_RULE_INVALID` (the register's shape floors) · `WHT_RULE_NOT_FOUND` · `WHT_RULE_AMBIGUOUS` · `WHT_ALREADY_DEDUCTED` (the 0148 uq_source_rule's own twin — the over-application) · `WHT_JOURNAL_LINK_INVALID` (the one-sided tamper floor) |
| `infrastructure/withholding.store.ts` | THE ONLY WRITER of `withholding_tax_rules` + `withholding_certificates` (0148) + THE TAMPER FLOOR'S OWN READ (the linked entry's credit lines on the rule's account — the engine's own posted base_amount figures) |
| `application/withholding-service.ts` | THE SERVICE: the rule register (the shape floors typed ahead of the 0148 CHECKs; the WHT payable account floor: postable + LIABILITY — G-72's own face) · `resolveForPayment` (THE SEAM'S OWN RESOLVER) · `issueCertificate` (G-72's TWO FLOORS: the one-sided tamper + the over-application; the certificate's figure = the linked entry's own posted base-currency credit line — the engine's own figure; the WHT-{YYYY}-{SEQ:4} numbering) |
| `application/posting-adapter.ts` | **THE SEAM'S WHT EXTENSION** — `withholdingLeg` (the CR line on the matched rule's WHT account, the bilingual memo; never a parallel hook) |
| `purchasing/supplier-invoices.ts` (the consumer side) | **THE DEDUCTION AT INVOICE POSTING**: the resolution rides the posting's own seam BEFORE the AP leg — the AP credit reduced by the SAME amount (the partner's subledger open item carries the NET payable), the WHT account credited through the REAL engine (ΣDR = ΣCR holds by construction), the certificate issued in the SAME transaction (the replay path skips — INV-013's own convergence); an ambiguous rule set REFUSES the posting typed (fail-closed); a rule-less world deducts NOTHING (every existing caller's journal shape unchanged — the purchasing goldens re-proven green verbatim) |
| The routes (+4) | `GET/POST /tax/withholding/rules` + `POST /tax/withholding/rules/:id/deactivate` + `GET /tax/withholding/certificates` on the 0152-seeded `tax.withholding.manage` key — **ROUTE_PERMISSIONS 1,356 → 1,360 (+4)**, zero new keys — the drift stays 394 |
| `withholding.db.spec.ts` (5 arms) | **THE GREEN GOLDEN** (supplier A's per-partner override 10% beats the general 5%: DR rent 1000 · CR AP 900 · CR WHT 100 — the exact canonical order + ΣDR = ΣCR; supplier B at the general 5%; both certificates linked; **G-72: the WHT payable liability = 150.0000 = Σ certificates EXACTLY**) + **THE OVER-APPLICATION REFUSED** (the idempotent replay carries no second certificate + the direct re-issuance refuses typed) + **THE ONE-SIDED TAMPER REFUSED** (a certificate against a plain entry with no WHT credit line refuses typed; zero residue) + **THE AMBIGUITY REFUSED** (the overlapping pair refuses the posting; the refusal rolls back atomically; G-72 unchanged) + **THE HONEST ABSENCE** (the deactivated general rule stops the deduction: the FULL AP credit, no WHT leg, no certificate; G-72 still 150.0000) |

## The wave's battery (this session's own runs, every log this folder)

| Check | Result | Log |
|---|---|---|
| typecheck | **clean 8/8** | `typecheck.log` |
| lint | **clean 8/8** | `lint-w70.log` |
| docs:validate | **34/34** | `docs-w70.log` |
| id-ledger | **0 errors — implemented G 70 · INV 38 · BR 108** | `ledger-w70.log` |
| permissions drift | **394 = 394 — OK** (zero new keys) | `drift-w70.log` |
| ROUTE_PERMISSIONS recount | **1,356 → 1,360 (+4) · SESSION_ROUTES 31 unchanged** | `recount-w70.log` |
| THE FULL UNIT BATTERY | **8/8 — 2,412/2,412 GREEN** (the standing count preserved: api 99·1,250 · web 58·322 · mobile 27·393 · desktop 16·274 · ui 3·43 · contracts 2·56 · domain-core 6·38 · sync-core 5·36 — the arithmetic EXACT; the first run's honest catch: the chromium-1248 pair missing — provisioned, re-run green) | `unit-w70.log` |
| THE DB AFFECTED FOLDERS | **tax + purchasing: 26 files · 211/211 GREEN** (the tax family 19 files incl. the new 5 · the purchasing family 7 files — the seam's every consumer re-proven: the no-rules world deducts NOTHING, every existing journal shape identical) | `db-w70-folders.log` |
| **THE 154-CHAIN FROM ZERO TWICE** | `schema_version=154 · journal=154` → `SCRATCH_STOPPED exit=0` (BOTH runs; [check-rls] OK — 400 catalog tables) | `chain-w70-1.log` + `chain-w70-2.log` |

## The wave's own honest catches (all fixed in the same increment)

1. **The liability's GL sign (self-caught):** the first golden asserted the payable
   balance as +150.0000 — the GL's DR-positive convention carries a liability's credit
   balance as −150.0000; fixed to the credit-magnitude face (credit = 150.0000 = Σ
   certificates, the payable's own magnitude), the balance asserted at its honest sign.
2. **The zero's scale (self-caught):** `trialBalances` renders a no-rows debit SUM as
   scale-less "0" (the COALESCE integer) — the assertion moved to the numeric comparison.
3. **The honest-absence world (self-caught — the spec's own first-RED proof):** the first
   arm seeded a "rule-less supplier D" — WRONG: with the general rule standing, every
   partner without their own override DEDUCTS (the most-specific law's own consequence);
   the arm re-honestly-shaped as the DEACTIVATED world (the general rule stops → the next
   invoice posts the FULL AP credit, no WHT leg, no certificate — G-72 unchanged).
4. **The chromium-1248 pair (the W-18 lesson re-encountered):** the first unit run
   caught the missing pair — provisioned before the re-run, both runs disclosed.

## The constants at the wave's exit

**the chain 154 unchanged (no migration this wave — the 0148 tables' service wave) · the
catalog 400 unchanged · the RLS registry 396 unchanged · the drift 394 unchanged ·
ROUTE_PERMISSIONS 1,356 → 1,360 (+4) · SESSION_ROUTES 31 · the unit battery 2,412 standing
· the DB tax family 18 → 19 files (the withholding spec) + the purchasing family 7 files ·
implemented G 70 · INV 38 · BR 108 (G-72's reservation standing until the W-81 flip).**

NEXT: **W-71 — the tax calendar + the obligations tracker (T-07: the jurisdiction-aware
obligation events + the completion states + the reminder ladder sweep through the `tax`
notifications category — the 22nd member WITH its writer from the slot 0149 + the dedup
axes + the candidate NINTH standing isolate).** NOT production approval — تسليم لا قبول.
