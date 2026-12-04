# PHASE-054 — W-76 THE ZATCA-2 CRYPTO MODULE + THE CSID LIFECYCLE — the wave's evidence envelope

**Delivered 2026-12-04** (T-11, X-08/D-14 — the standing order honored: this step pushed at
its own completion, on the W-75 head `d5698d1`).

§0a: the remote verified at the wave's open (origin/main = the W-75 head `d5698d1` — this
session's own push; the tree clean at the head).

## The wave's delivery (T-11, D-14)

| Layer | The delivery |
|---|---|
| `application/zatca/xades-signer.ts` (NEW) | THE XAdES-EPES SIGNING MODULE — the isolated crypto boundary (a PURE module, zero store imports) over the W-75 UBL artifact: REAL crypto (sha256 digests over the actual bytes + the private key's own ECDSA signature through node:crypto) + the PUBLIC ETSI XAdES-EPES structure (the UBLExtensions insert + the ds:Signature with the document/props references + the QualifyingProperties: SigningTime/SigningCertificate/SignaturePolicyIdentifier) + THE HONEST SCOPE (the GATE discipline: the wire acceptance stays gated behind W-77's regimeVerified floor, never claimed) + DETERMINISM BY INPUT (the structure — every part except the signature value is byte-identical; the ECDSA value is a fresh real signature each run, the algorithm's own random nonce — the honest class disclosed in the module's header, both values verify against the same key) |
| `application/zatca/csid-service.ts` (NEW) | THE CSID LIFECYCLE over the 0150 register (the recorded-enrollment surface under the GATE law — the live EIAS API rides W-77's gated client): the private key SEALED through the AES-256-GCM artifact envelope + the files module (`secret_key_ref` = the PATH only — never a column, never a log) + the ladder record (ENROLLING) → activate (the single-active floor: the prior ACTIVE superseded EXPIRED in the SAME transaction) → revoke (REVOKED) + the renewal chain (`renewed_from` — history append-only) + `findActive` (the pipeline's read) |
| `domain/zatca/zatca-errors.ts` (+1) | THE TYPED FAMILY +1: `ZATCA_CSID_STATE_INVALID` (the shape floors + the ladder refusals + the A7 not-found) |
| The routes (+5) | `POST/GET /tax/zatca/csid` + `GET /:id` + `POST /:id/activate` + `POST /:id/revoke` on the 0152-seeded `tax.zatca.manage` — **ROUTE_PERMISSIONS 1,372 → 1,377 (+5), zero new keys — the drift stays 394** |
| `zatca-csid-signing.db.spec.ts` (NEW — 3 arms) | **THE SIGNING STRUCTURE + DETERMINISM ARM** (the document digest recomputes over the input's exact bytes; the certificate's DER digest + serial embedded; the signature VERIFIES against the certificate's public key — the dedent reproduces the signed bytes; a tampered digest never verifies; the UBLExtensions insert precedes the head; the structural determinism: both runs byte-identical minus the signature value, both values verify) + **THE CSID LIFECYCLE ARM** (record → the PATH-only secret ref → activate → findActive → the renewal chain with the single-active supersede → revoke → findActive empty) + **THE FLOORS ARM** (the ladder refusals · the serial/PEM/window shape floors · the A7 not-found) |

## The wave's battery (this session's own runs, every log this folder)

| Check | Result | Log |
|---|---|---|
| typecheck | **clean 8/8 (0 cached — the force re-run)** | `typecheck.log` |
| lint | **clean 8/8** (the first run's 3 require-import errors fixed in the same increment — the honest catch) | `lint-w76.log` |
| depcruise | **clean** | `depcruise-w76.log` |
| docs:validate | **34/34** | `docs-w76.log` |
| id-ledger | **0 errors — implemented G 70 · INV 38 · BR 108** | `ledger-w76.log` |
| permissions drift | **394 = 394 — OK (zero new keys)** | `drift-w76.log` |
| ROUTE_PERMISSIONS recount | **1,372 → 1,377 (+5) · SESSION_ROUTES 31** | `recount-w76.log` |
| THE FULL UNIT BATTERY | **8/8 — 2,412/2,412 GREEN** | `unit-w76.log` |
| THE DB AFFECTED FOLDERS | **tax + files + the identity-flows route coverage: 27 files · 203/203 GREEN** (the tax family 24 → 25 files incl. the new spec) | `db-w76-folders.log` |
| **THE 155-CHAIN FROM ZERO TWICE** | `schema_version=155 · journal=155` → `[check-rls] OK — 400 catalog tables` → `SCRATCH_STOPPED exit=0` (BOTH runs) | `chain-w76-1.log` + `chain-w76-2.log` |

## The wave's honest catches (self-caught, fixed in the same increment)

1. **THE ECDSA NONCE CLASS** (the module's own determinism claim corrected at the first spec
   run): the signature VALUE differs per run (node:crypto's ECDSA random nonce — the
   algorithm's own property, never a defect); the module's header + the spec's arm now state
   the honest law: STRUCTURAL determinism (everything but the value is byte-identical) +
   every value verifies against the same key — the class disclosed at both claim sites.
2. **THE VERIFY-ARM RECONSTRUCTION** (the first re-derivation of the signed bytes was wrong
   — the embedded copy is indented two spaces deeper than the signed serialization; the
   dedent reproduces the exact signed bytes) + **THE TAMPER-ARM AIM** (the first tamper
   edited the document body — OUTSIDE the signed bytes; re-aimed at a digest value INSIDE
   the SignedInfo).
3. **THE LINT REQUIRE CLASS** (the spec's openssl fixture used require() imports — the
   forbidden class; fixed to the ESM imports in the same increment, the re-run green).

THE CONSTANTS: the chain 155 unchanged (the service wave — no migration) · the catalog 400 ·
the RLS registry 396 · the drift 394 · ROUTE_PERMISSIONS 1,372 → 1,377 · SESSION_ROUTES 31 ·
the unit battery 2,412 standing · the DB tax family 24 → 25 files.

NEXT: W-77 — the ZATCA-2 clearance/reporting client + the pipeline (T-12: the client under
the regimeVerified gate — the live call refuses with the explicit UNVERIFIED error naming
the unmet gate items; the status pipeline SUBMITTED → CLEARED/REPORTED with the structured
rejection triage + the resubmission chaining + the hardened PIH/ICV counters; the
fake-authority harness arms + the concurrency arm).

NOT production approval — تسليم لا قبول.
