# PHASE-054 — W-77 THE ZATCA-2 CLEARANCE/REPORTING CLIENT + THE PIPELINE — the wave's evidence envelope

**Delivered 2026-12-04** (T-12, X-08/D-14 — the standing order honored: this step pushed at
its own completion, on the W-76 head `b2868fd`).

> **THE DATED RECOVERY NOTE (2026-12-04, the push session — the seventeenth environment
> reset disclosed):** the session that delivered W-77 was interrupted BEFORE the push (the
> sandbox restore wiped the ERP repo's `.git` entirely — the same fresh-wipe class as the
> sixteenth, one reset later). The delivery's code + evidence were INTACT locally; this
> session's recovery: the repo re-inited + fetched from the remote + the 2,167
> storage-sync-truncated files restored verbatim from `origin/main` (the W-76 head
> `b2868fd`) + the toolchain re-provisioned (the pnpm shim 9.15.9 · the frozen-lockfile
> install from the surviving warm store · the chromium-1248 pair) + **THE FULL BATTERY
> RE-RUN THIS SESSION, every log this folder regenerated, EVERY FIGURE REPRODUCED
> EXACT** — depcruise 2,478 modules · 18,697 dependencies (the same pair as the
> delivery's claim), the unit battery 8/8 — 2,412/2,412 (the arithmetic exact), the DB
> affected folders 28 files · 209/209, the 155-chain from zero TWICE
> (schema_version=155 · journal=155 → check-rls OK — 400 catalog tables → exit=0, both
> runs), ROUTE_PERMISSIONS recount 1,380 · SESSION_ROUTES 31, the drift 394 = 394,
> id-ledger G 70 · INV 38 · BR 108, docs:validate 34/34, typecheck 8/8 (0 cached),
> lint 8/8 — then the push completed at the wave's own commit (the standing order
> honored, one session later than the delivery's own).

§0a: the remote verified at the wave's open (origin/main = the W-76 head `b2868fd` — the
prior session's own push; the tree clean at the head after the reset recovery — see the
honest catches below).

## The wave's delivery (T-12, D-14)

| Layer | The delivery |
|---|---|
| `application/zatca/clearance-client.ts` (NEW) | THE GATED CLIENT — the live-call boundary over the versioned adapter port: while the transport's `regimeVerified` stays false the client REFUSES every live call with the explicit UNVERIFIED error naming the unmet gate items (GATE-1…GATE-4 — the checklist carried VERBATIM from the Phase-1 stub's own record, RISK-005/DR-001 OPEN); the transport seam is the PORT (the production wiring rides the declared-unverified stub; the fake-authority harness rides the same seam with the flag flipped; a future verified wire adapter is a TRANSPORT SWAP at the constructor, never a pipeline rework) |
| `application/zatca/submission-service.ts` (NEW) | THE PIPELINE over the 0150 `zatca_submissions` register: the status pipeline SUBMITTED → CLEARED (the clearance channel) · REPORTED (the reporting channel) with the structured rejection triage (the authority's reason codes surfaced in the typed rejection bag) · REJECTED terminal per row (the resubmission after fixing the document = a NEW row chained via retry_of — history append-only) · FAILED (the transport-failure class — re-drivable on the SAME row) + THE HARDENED PIH/ICV COUNTERS (the stamp columns VERBATIM — the canonical hex PIH bridge below; the one-live law; the idempotent counter law — the re-drive retransmits the STORED artifact, the counter never consumed twice) + THE CSID ENROLLMENT FLOOR (the flag AND the state, both required — the phase doc §4's own letter) + THE SECRETS FLOOR (the private key unsealed ONLY in-memory for the signing act — the files module's owner-scoped read-back, never a column, never a log) |
| `application/zatca/ubl-generator.ts` (+flow) | THE CHANNEL PROFILES (the published documentation's own literals): the STANDARD B2B invoice rides `clearance:1.0` + the `01…` subtype name; the SIMPLIFIED B2C invoice rides `reporting:1.0` + the `02…` subtype name — the W-75 promise ("the SIMPLIFIED reporting profile lands with the reporting flow (W-77)") DELIVERED |
| `application/zatca/ubl-service.ts` (+routing) | THE CHANNEL ROUTING: the classification binds the document to its ZATCA-2 channel (STANDARD → clearance · SIMPLIFIED → reporting; an unset classification refuses typed); the generation result carries the mode + the Phase-1 stamp pair (the pipeline's own columns — no second read) |
| `domain/zatca/zatca-errors.ts` (+2) | THE TYPED FAMILY +2: `ZATCA_REGIME_UNVERIFIED` (the gate's explicit refusal naming the unmet items) + `ZATCA_SUBMISSION_STATE_INVALID` (the shape floors + the ladder refusals + the one-live/counter laws + the CSID floor + the A7 not-found) |
| The routes (+3) | `POST /tax/zatca/submissions` + `GET /tax/zatca/submissions` + `GET /:id` on the 0152-seeded `tax.zatca.submit` — **ROUTE_PERMISSIONS 1,377 → 1,380 (+3), zero new keys — the drift stays 394** |
| `zatca-clearance.db.spec.ts` (NEW — 6 arms) | **THE GATE ARM** (the production client refuses typed naming GATE-1…GATE-4; ZERO RESIDUE — no row, no counter consumed) + **THE PIPELINE ARM** (STANDARD → CLEARED with cleared_at + the authority UUID + the stored artifact's digest recomputing over its exact unsealed bytes + the XAdES structure + the stamps VERBATIM; SIMPLIFIED → REPORTED with reported_at) + **THE REJECTION TRIAGE + RESUBMISSION ARM** (the structured codes bag; the same document never re-submits over its REJECTED row — the typed refusal points at the chain; the FIXED document = a NEW row via retry_of; the live-parent + the A7 retry floors) + **THE RE-DRIVE ARM** (the scripted timeout → FAILED → the SAME row re-driven → CLEARED; exactly ONE row for (document, counter)) + **THE CONCURRENCY ARM** (two concurrent submissions — exactly one lands, the race loser refuses typed, never a double clearance) + **THE FLOORS ARM** (the A7 not-found + the reads + the one-live refusal over a CLEARED row) |
| `zatca-ubl.db.spec.ts` (updated) | THE W-75 SIMPLIFIED ARM (the dated note): the reporting profile refused at W-75 — W-77's channel routing DELIVERS it (the reporting literal + the `02…` subtype + the stamp INTACT asserted) |

## The wave's battery (this session's own runs, every log this folder)

| Check | Result | Log |
|---|---|---|
| typecheck | **clean 8/8 (0 cached)** | `typecheck.log` |
| lint | **clean 8/8** | `lint-w77.log` |
| depcruise | **clean** (2,478 modules · 18,697 dependencies) | `depcruise-w77.log` |
| docs:validate | **34/34** | `docs-w77.log` |
| id-ledger | **0 errors — implemented G 70 · INV 38 · BR 108** | `ledger-w77.log` |
| permissions drift | **394 = 394 — OK (zero new keys)** | `drift-w77.log` |
| ROUTE_PERMISSIONS recount | **1,377 → 1,380 (+3) · SESSION_ROUTES 31** | `recount-w77.log` |
| THE FULL UNIT BATTERY | **8/8 — 2,412/2,412 GREEN** (api 99·1,250 · web 58·322 · mobile 27·393 · desktop 16·274 · ui 3·43 · contracts 2·56 · domain-core 6·38 · sync-core 5·36 — the arithmetic EXACT) | `unit-w77.log` |
| THE DB AFFECTED FOLDERS | **tax + files + the identity-flows route coverage: 28 files · 209/209 GREEN** (the tax family 25 → 26 files incl. the new spec) | `db-w77-folders.log` |
| **THE 155-CHAIN FROM ZERO TWICE** | `schema_version=155 · journal=155` → `[check-rls] OK — 400 catalog tables` → `SCRATCH_STOPPED exit=0` (BOTH runs) | `chain-w77-1.log` + `chain-w77-2.log` |

## The wave's honest catches (self-caught, fixed in the same increment)

1. **THE PIH ENCODING CLASS** (caught at the first spec run): the 037 chain stores its
   digests BASE64 while the 0150 register floors HEX (`^[0-9a-fA-F]{64}$`) — the first
   INSERT refused the chain's base64 verbatim; the fix is the CANONICAL ENCODING BRIDGE:
   the SAME 32 digest bytes re-encoded (base64 → hex) with a round-trip check that
   guarantees the input really was the chain's base64 (never a silent mangle of a foreign
   shape) — disclosed at the bridge's own claim site + asserted in the pipeline arm.
2. **THE SIXTEENTH ENVIRONMENT RESET** (the session's own first acts, the known class —
   the W-0 plan's fifteenth disclosed verbatim): the sandbox restore carried the 054
   tree with the ERP repo's `.git` GONE (a fresh wipe class — not the stale-refs class),
   3,611 tracked files missing locally + the toolchain unprovisioned; the recovery: the
   repo re-inited + fetched from the public remote + `git reset --hard origin/main`
   (HEAD = the W-76 head `b2868fd`, the tree clean, the 3,611 files restored verbatim;
   no local-only work existed — zero untracked files, every difference was local-missing)
   + the pnpm shim re-provisioned (corepack 9.15.9) + the frozen-lockfile install resumed
   across five foreground runs from the surviving warm store (the 600s invocation
   ceiling — the reaping law honored) + the chromium-1248 pair re-provisioned (the W-18
   lesson re-encountered a third time).
3. **THE API-TYPECHECK MEMORY CEILING** (the W-63 disclosed class, re-encountered): the
   dev server's resident footprint starves the api typecheck — the tsc SIGKILLed at the
   first attempt; the fix: the dev server PARKED for the battery's duration, restarted
   after (the W-63 precedent's own move).

THE CONSTANTS: the chain 155 unchanged (the service wave — no migration) · the catalog
400 · the RLS registry 396 · the drift 394 · ROUTE_PERMISSIONS 1,377 → 1,380 ·
SESSION_ROUTES 31 · the unit battery 2,412 standing · the DB tax family 26 files.

NEXT: W-78 — the Egypt ETA submission service over the 0150 mirror register (T-13: the
same pipeline shape over `eta_submissions` — the provider-swap law: activation is a
constructor swap, never a rework; the documented stub refusing live submission until the
verification log's ETA rows turn VERIFIED, DR-003 standing; the fake-authority harness's
fake-eta arms).

NOT production approval — تسليم لا قبول.
