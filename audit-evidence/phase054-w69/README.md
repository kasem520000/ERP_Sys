# PHASE-054 — W-69 THE ZAKAT WORKSHEET + THE DECLARATIONS + EXCISE/STAMP — the wave's evidence envelope

**Delivered 2026-12-03** (T-04 + T-06; the standing order honored — this step pushed
at its own completion, on the W-68 head `2aede4c`).

§0a: the remote verified at the wave's open (origin/main = the W-68 head; the EIGHT
anchors intact). The environment carried over from the W-68 session (the pnpm shim
· the warm-store install · the chromium-1248 pair · the ICU60 soname compat · the
tsc heap cap — all disclosed at `phase054-w68/README.md`'s §0a).

## The wave's delivery (T-04 + T-06, D-07)

| Layer | The delivery |
|---|---|
| THE MIGRATION SLOT `0154_tax_declaration_workflow` (the 0136 DROP+ADD widening precedent) | `tax_declaration` joins the workflow registry as the EIGHTH member (both CHECKs widened; the type + the list + the engine's switches in the same increment: submitTransitionStatusFor → PENDING_APPROVAL, the notification facts case with the final-base figure, the bilingual label, the interim detail path) — ZERO table delta |
| `journal.store.ts` (the in-flight refinement) | `trialBalances` gains the EXPLICIT-ONLY dual-book clause (absent = the legacy unfiltered read for every existing caller — verified: the FX/golden worlds unchanged; IFRS = `e.book IS NULL` explicitly for the statutory CIT basis; ZAKAT = the base + the book's reconciling entries — the W-58 ruling (د) convention) + **the W-68 engine's in-flight refinement: the CIT compute reads the IFRS book EXPLICITLY** (identical on a ZAKAT-free world; disclosed here, the statutory CIT basis never polluted by the Zakat book) |
| `tax-declaration.store.ts` + `tax-declaration-service.ts` | THE ZAKAT WORKSHEET (the KSA base through the dual-book ZAKAT register's own reads + the tenant adjustments — NO fabricated KSA formulas, D-05/assumption A-003) + THE CIT⇔RUN-LINK LAW (an un-posted run refuses typed `CIT_RUN_LINK_INVALID`; a POSTED run carries its figures) + THE EXCISE/STAMP FEEDS (the one-live-position floor + the ad-valorem/fixed XOR law + the declarations' own aggregations) + THE FILING WORKFLOW prepare → verify → file → archive through the WorkflowGateway (the approval gate binds BEFORE the FILED hop — the 0154 trigger) + **INV-039's TWO FLOORS** (the typed `TAX_DECLARATION_IMMUTABLE` refusal + the store-guard WHERE law — both proven in the spec) |
| The routes (+17) | The declaration family's four worksheets + the lifecycle (prepare/verify/reject/file/archive) + the reads on `tax.declarations.view/file` + the excise positions + the stamp registers on `tax.excise.manage/tax.stamp.manage` (the 0152-seeded keys) — **ROUTE_PERMISSIONS 1,339 → 1,356 (+17)**, zero new keys |
| `tax-declaration.db.spec.ts` (5 arms) | THE ZAKAT GREEN ARM (the dual-book base 660.0000 = the IFRS 1000−300 + the ZAKAT reconciling −40; adjustments −30 → final 630.0000) + THE FILING WORKFLOW (the legacy-path arm) + THE INV-039 RED ARM (both floors: the typed refusal + the guard's undefined) + THE CIT⇔RUN-LINK LAW (the refusal + the 700.0000 statutory IFRS base) + THE EXCISE/STAMP FEEDS (the XOR refusals + the registers' own figures) |

## The wave's battery (this session's own runs, every log this folder)

| Check | Result | Log |
|---|---|---|
| typecheck | **clean** (the api fresh; the full battery 8/8 at the W-68 run + the re-runs green) | `typecheck.log` |
| lint | **clean 8/8** | `lint-w69.log` → `lint.log` |
| docs:validate | **34/34** | `docs-w69.log` → `docs-validate.log` |
| id-ledger | **0 errors — implemented G 70 · INV 38 · BR 108** | `ledger-w69.log` → `id-ledger.log` |
| permissions drift | **394 = 394 — OK** (zero new keys) | `drift-w69.log` → `permissions-drift.log` |
| ROUTE_PERMISSIONS recount | **1,339 → 1,356 (+17) · SESSION_ROUTES 31 unchanged** | `recount-w69.log` → `route-permissions-recount.log` |
| THE FULL UNIT BATTERY | **8/8 — 2,412/2,412 GREEN** (the standing count preserved; the first run's honest catch: the trigger-registry unit spec pinned SEVEN — widened to EIGHT with the dated note, re-run green 20/20 + the full battery) | `unit-w69.log` → `unit-battery.log` |
| THE DB AFFECTED FOLDERS | **tax + identity-flows + migrations: 20 files · 169/169** (the 18-file tax family incl. the new 5 + identity 21 + migrations 7) · **the workflow family: 10 files · 120/120** (the widening's own pins) | `db-w69-folders.log` + `db-workflow.log` + `db-tax-declaration.log` |
| **THE 154-CHAIN FROM ZERO TWICE** | `schema_version=154 · journal=154` → `SCRATCH_STOPPED exit=0` (BOTH runs; the CHAIN_144 label the known W-60 artifact) | `chain-w69-1.log` + `chain-w69-2.log` |

## The wave's own honest catches (all fixed in the same increment)

1. **The numbering format (self-caught):** the first worksheet insert violated
   `ck_tax_declarations_no_shape` — the format template carried DOUBLE braces
   (`{{YYYY}}`, literally rendered); fixed to the FX precedent's single-brace shape.
2. **The P&L direction (self-caught):** the first Zakat fold ADDED the expense leg
   (the net-worth direction) — 1260 ≠ 660; fixed to the P&L law (an expense REDUCES
   the base — the same law the CIT fold carries), re-proven exact.
3. **The archive floor (self-caught):** the IMMUTABLE floor was first wired into
   the ARCHIVE hop too (refusing FILED → ARCHIVED — the ladder's own legal
   terminal); fixed — the floor binds the PRE-/VERIFY/REJECT/FILE hops only.
4. **The frozen-registry unit pin:** the first full unit run caught the trigger
   registry's SEVEN-members frozen pin (the 0136 precedent's own face — widened
   with the dated note 7 → 8, re-run green).

## The constants at the wave's exit

**the chain 153 → 154 · the catalog 400 unchanged · the drift 394 unchanged ·
ROUTE_PERMISSIONS 1,339 → 1,356 (+17) · SESSION_ROUTES 31 · the workflow registry
7 → 8 members · the unit battery 2,412 standing · the DB tax family 17 → 18 files
(the declarations spec) · implemented G 70 · INV 38 · BR 108.**

NEXT: **W-70 — the WHT rules engine (T-05: the rule-matched deduction at invoice
posting through the posting-adapter seam + the certificate issuance + the G-72
payable liability golden + the failure pack).** NOT production approval — تسليم
لا قبول.
