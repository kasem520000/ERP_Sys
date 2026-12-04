# PHASE-054 — W-78 THE EGYPT ETA SUBMISSION PIPELINE — the wave's evidence envelope

**Delivered 2026-12-04** (T-13, X-09/D-15 — the standing order honored: this step pushed at
its own completion, on the W-77 head `38a8e5d`).

§0a: the remote verified at the wave's open (origin/main = the W-77 head `38a8e5d` — the
seventeenth-reset recovery session's own push; the 2,167 storage-sync-truncated files
restored verbatim + the W-77 increment intact + the toolchain re-provisioned; see the
W-77 README's dated note).

## The wave's delivery (T-13, D-15 — the provider-swap law)

| Layer | The delivery |
|---|---|
| `adapters/eta/eta-stub.ts` (NEW) | THE DOCUMENTED STUB — the production transport: `regimeVerified = false` (DR-003's DEFERRED recommendation stands) + the structured refusal outcome naming the unmet gate items (`ETA_UNMET_GATE_ITEMS`: GATE-1 the official API documentation review archived · GATE-2 the certificate-enrollment confirmation · GATE-3 the scope-approving decision record (DR-003 OPEN) · GATE-4 the verification log's ETA rows turned VERIFIED) + the decision-record pointer; NO ETA wire format is encoded anywhere in the file (NO-FABRICATION §4 rule 1) |
| `application/eta/eta-client.ts` (NEW) | THE GATED CLIENT — the mirror of the W-77 seam: the live-call boundary over the versioned adapter port; while the transport's `regimeVerified` stays false the client REFUSES every live submission with the explicit UNVERIFIED error naming the unmet gate items (zero residue — the refusal fires BEFORE anything persists); the fake-eta harness rides the same seam with the flag flipped; a future verified wire adapter (after DR-003's gates close) is a TRANSPORT SWAP at the constructor — never a pipeline rework |
| `application/eta/eta-submission-service.ts` (NEW) | THE PIPELINE over the 0150 `eta_submissions` MIRROR register: the status ladder SUBMITTED → ACCEPTED (the register's single acceptance channel — the e-invoice vs e-receipt split stays DR-003's DEFERRED record, never a guessed channel) with the structured rejection triage (the authority's reason codes surfaced in the typed rejection bag) · REJECTED terminal per row (the FIXED document = a NEW row via retry_of, history append-only) · FAILED (the transport-failure class — re-drivable on the SAME row: the stored artifact retransmitted) + THE ONE-LIVE LAW (the 0150 partial unique; the concurrent race loser refused typed) + THE DOCUMENT FLOOR (only a POSTED invoice with an issued number + the tenant's EG VAT registration REGISTERED — an authority-bound document never carries a guessed identification, the BR-060 honesty) + THE ADAPTER-NEUTRAL ARTIFACT (the canonical submission document — the invoice's own facts + the INV-012 tax summary + the seller/buyer registers' own facts as fixed-key-order JSON, SEALED through the artifact envelope at rest; the wire format is the TRANSPORT's own concern under the gate — NO ETA wire format fabricated) |
| `domain/eta/eta-errors.ts` (NEW) | THE TYPED FAMILY +2: `ETA_REGIME_UNVERIFIED` (the gate's explicit refusal naming DR-003's unmet items) + `ETA_SUBMISSION_STATE_INVALID` (the document/registration floors + the ladder refusals + the one-live/counter laws + the shape floors + the A7 not-found) |
| `tests/authorities/fake-eta/fake-authority.ts` (+scripting) | THE HARNESS EXTENDED with the fake-zatca mirror's scripting surface (accept · reject with codes · timeout-then-accept:n · poison) — the evaluation-track DEFAULT stands verbatim (`regimeVerified = false` + the DR-003-shaped refusal bag; the existing evaluation-track spec unchanged and green) |
| The routes (+3) | `POST /tax/eta/submissions` + `GET /tax/eta/submissions` + `GET /:id` on the 0152-seeded `tax.eta.manage` — **ROUTE_PERMISSIONS 1,380 → 1,383 (+3), zero new keys — the drift stays 394** |
| `eta-submission.db.spec.ts` (NEW — 6 arms) | **THE GATE ARM** (the production wiring's documented stub refuses typed naming GATE-1…GATE-4; ZERO RESIDUE: no row, no artifact) + **THE PIPELINE ARM** (SUBMITTED → ACCEPTED with accepted_at + the authority UUID + the submission_no derivation + the stored artifact's digest recomputing over its exact unsealed canonical bytes + the adapter-neutral kind asserted + the seller's EG VAT registration rendered VERBATIM) + **THE REJECTION TRIAGE + RESUBMISSION ARM** (the structured codes bag + the NEW-row chain via retry_of + the live-parent + A7 retry floors) + **THE RE-DRIVE ARM** (the scripted timeout → FAILED → the SAME row re-driven → ACCEPTED, exactly ONE row per document) + **THE CONCURRENCY ARM** (two concurrent submissions — exactly one lands, the race loser refuses typed, never a double acceptance) + **THE FLOORS ARM** (the A7 not-found + the reads + the one-live refusal over an ACCEPTED row + the document floor — a non-POSTED invoice refuses typed) |

## The wave's battery (this session's own runs, every log this folder)

| Check | Result | Log |
|---|---|---|
| typecheck | **clean 8/8 (0 cached — the force re-run)** | `typecheck.log` |
| lint | **clean 8/8** | `lint-w78.log` |
| depcruise | **clean** (2,483 modules · 18,750 dependencies — +5/+53 dated: the five new modules) | `depcruise-w78.log` |
| docs:validate | **34/34** | `docs-w78.log` |
| id-ledger | **0 errors — implemented G 70 · INV 38 · BR 108** | `ledger-w78.log` |
| permissions drift | **394 = 394 — OK (zero new keys)** | `drift-w78.log` |
| ROUTE_PERMISSIONS recount | **1,380 → 1,383 (+3) · SESSION_ROUTES 31** | `recount-w78.log` |
| THE FULL UNIT BATTERY | **8/8 — 2,412/2,412 standing** (api 99·1,250 · web 58·322 · mobile 27·393 · desktop 16·274 · ui 3·43 · contracts 2·56 · domain-core 6·38 · sync-core 5·36 — the arithmetic EXACT; a service wave — no new unit spec) | `unit-w78.log` |
| THE DB AFFECTED FOLDERS | **tax + files + the identity-flows route coverage: 29 files · 215/215 GREEN** (the tax family 26 → 27 files incl. the new spec) | `db-w78-folders.log` |
| **THE 155-CHAIN FROM ZERO TWICE** | `schema_version=155 · journal=155` → `[check-rls] OK — 400 catalog tables` → `SCRATCH_STOPPED exit=0` (BOTH runs) | `chain-w78-1.log` + `chain-w78-2.log` |

## The wave's honest notes

1. **THE PROVIDER-SWAP LAW honored as the design's own spine** (D-15): the pipeline is the
   W-77 shape over the mirror register — the status ladder, the retry chain, the one-live
   and re-drive laws, the race hardening, the artifact envelope, the gated client seam —
   with the ETA-honest subtractions disclosed: NO CSID enrollment (the ETA credentials
   live in the adapter settings + the secrets baseline per DR-003's letter), NO PIH/ICV
   stamps (the 037 chain is the KSA-VAT law — the 0150 mirror register carries no stamp
   columns), NO channel routing (the e-invoice vs e-receipt split is DR-003's own DEFERRED
   record — the register's single ACCEPTED channel never guesses a scope).
2. **THE NO-FABRICATION FLOOR**: the stored artifact is the PLATFORM's own adapter-neutral
   canonical submission document (fixed key order, `authoritative: false`) — no ETA wire
   format exists anywhere in the codebase (the stub's refusal + the canonical artifact are
   the honest surfaces until DR-003's gates close).
3. **NO honest catches this wave** (the first-run green class — the 6-arm spec passed on
   its first DB run; the battery green on its first pass; the seventeenth-reset recovery's
   lessons — the pnpm-on-PATH shim for turbo, the vitest filter syntax without `--`, the
   forced typecheck re-run — all applied as carried lessons, disclosed at the W-77 head).

THE CONSTANTS: the chain 155 unchanged (the service wave — no migration) · the catalog
400 · the RLS registry 396 · the drift 394 · ROUTE_PERMISSIONS 1,380 → 1,383 ·
SESSION_ROUTES 31 · the unit battery 2,412 standing · the DB tax family 27 files.

NEXT: W-79 — the web plane (T-14/T-15: the D-16 screens — the DATA-SLOT boards riding
the 053 board conventions: `/tax/provisions` (the runs + the worksheet mode + the G-71
verdict card) · `/tax/calendar` (the obligations board + the completion states) ·
`/tax/declarations` (the declaration family + the filing workflow + the INV-039 floors) ·
the audit-file export wizard (the schema-map steps + the XML download) · the ZATCA
dashboard (the submission pipeline + the rejection triage + the CSID status) + the
WHT/excise/stamp/EPS surfaces as the routes' own boards — AR/EN parity by both counts from
this first surface wave: the declared delta 6,955+n = 6,955+n + mobile 371 standing; the
boards render the engines' figures VERBATIM, zero client-side recomputation).

NOT production approval — تسليم لا قبول.
