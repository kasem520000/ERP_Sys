# PHASE-054 — W-75 THE ZATCA-2 UBL 2.1 GENERATION — the wave's evidence envelope

**Delivered 2026-12-04** (T-10, X-08/D-14 — the standing order honored: this step pushed at
its own completion, on the W-74 head `5b4e8d8`).

§0a: the remote verified at the wave's open (origin/main = the W-74 head `5b4e8d8` — this
session's own push; the tree clean at the head).

## The wave's delivery (T-10, D-14 — the pure generation the W-77 pipeline consumes)

| Layer | The delivery |
|---|---|
| `application/zatca/ubl-generator.ts` (NEW) | THE UBL 2.1 GENERATOR (pure): the standard-invoice XML document over the PUBLIC OASIS UBL 2.1 Invoice element model (a verified public standard) + the ZATCA-documented attachment points — the QR payload (base64 TLV) + the ICV + the PIH ride the `AdditionalDocumentReference` block VERBATIM from the Phase-1 stamp (the chain carried INTACT on the Phase-2 artifact — the taxpayer-scannable QR the 037 law guarantees) + THE HONEST SCOPE (the GATE discipline, the SAF-T map's own law): the ZATCA-specific bindings (the profile literal, the subtype name) follow the PUBLISHED documentation and stay subject to the verification protocol — the live submission stays gated behind the regimeVerified floor (W-77's client; the wire conformance records its evidence at the GATE, never claimed here) + DETERMINISM (a fixed element order + a fixed 2-space indentation + no generation-act timestamps + the five-specials escaping — the same source generates BYTE-IDENTICAL XML) |
| `application/zatca/ubl-service.ts` (NEW) | THE ASSEMBLY SERVICE over the REAL read model: the invoice row + the stamp columns + the line rows with their OWN stamped taxSnapshots + the seller/buyer registers → the pure generator's source — THE SHAPE FLOORS (typed `UBL_GENERATION_INVALID`): only a POSTED, STAMPED (all four stamp columns together — the 0050 stamp-shape law), STANDARD-classification invoice generates (the SIMPLIFIED reporting profile refuses typed — it lands with W-77's reporting flow); the seller's SA VAT registration must resolve (an authority-bound document never carries a guessed identification — the BR-060 honesty); THE RATE-HONESTY LAW (D-05): every line's category percent reads the line's OWN stamped snapshot (the resolver's applied rate — never a guessed category); a null-snapshot line renders honestly with NO line TaxTotal (the absence the register's own); PURE GENERATION — it persists NOTHING (the `zatca_submissions` pipeline at W-77 owns the storage + the state machine) |
| `domain/zatca/zatca-errors.ts` (+1) | THE TYPED FAMILY +1: `UBL_GENERATION_INVALID` (the shape floors — the not-found/not-posted/simplified/unstamped/unregistered-seller refusals) |
| `zatca-ubl.db.spec.ts` (NEW — 5 arms) | **THE STRUCTURE + PHASE-1-INTACT ARM** (the head's element order asserted verbatim — ProfileID/ID/IssueDate/IssueTime/InvoiceTypeCode name="0100000"/DocumentCurrencyCode; the QR + ICV + PIH matching the stamp columns EXACTLY; the QR's own TLV decoding back to the seller/money facts; the parties' VAT identifications; the money figures verbatim) + **THE RATE-HONESTY ARM** (the line's category percent = the line's OWN stamped snapshot — the seeded SA pack's applied 15%) + **THE DETERMINISM ARM** (two generations BYTE-IDENTICAL + the byte count exact) + **THE CORPUS-FOLD ARM** (a multi-line corpus: 3×50 + 2×75 → 300 net · 45 tax · 345 gross; two InvoiceLine blocks) + **THE REFUSALS ARM** (the unposted · the SIMPLIFIED · the unstamped (the unenrolled tenant) · the unregistered seller (the enrolled tenant's stamped invoice under a DEREGISTERED registration — restored at the arm's close) · the unknown invoice (A7) — all refuse typed, zero residue) |

## The wave's battery (this session's own runs, every log this folder)

| Check | Result | Log |
|---|---|---|
| typecheck | **clean 8/8** | `typecheck.log` |
| lint | **clean 8/8** | `lint-w75.log` |
| depcruise | **clean — 2,472 modules · 18,611 dependencies** (the cross-module reads: the sales + partners stores — the onboarding/quality precedent's own shape) | `depcruise-w75.log` |
| docs:validate | **34/34** | `docs-w75.log` |
| id-ledger | **0 errors — implemented G 70 · INV 38 · BR 108** | `ledger-w75.log` |
| permissions drift | **394 = 394 — OK (zero new keys)** | `drift-w75.log` |
| ROUTE_PERMISSIONS recount | **1,372 unchanged (zero new routes — the pipeline surfaces at W-77) · SESSION_ROUTES 31** | `recount-w75.log` |
| THE FULL UNIT BATTERY | **8/8 — 2,412/2,412 GREEN** (the standing count preserved — an API-DB wave, no unit-spec delta) | `unit-w75.log` |
| THE DB AFFECTED FOLDERS | **tax: 24 files · 175/175 GREEN** (the tax family 23 → 24 files incl. the new spec) | `db-w75-folders.log` |
| **THE 155-CHAIN FROM ZERO TWICE** | `schema_version=155 · journal=155` → `[check-rls] OK — 400 catalog tables` → `SCRATCH_STOPPED exit=0` (BOTH runs) | `chain-w75-1.log` + `chain-w75-2.log` |

## The wave's honest catches (self-caught, fixed in the same increment)

1. **THE SPEC-EXPECTATION SLIPS** (three, all at the first spec run — all fixture-shape
   expectations, none a code defect): the pg driver returns the ICV as a NUMBER (the
   string expectation fixed to `String(row.icv)`); the line qty renders at its stored
   scale (`1.000000` — the expectation relaxed to the scale-tolerant form); the
   unregistered-seller probe initially targeted the UNSTAMPED invoice (the service's
   stamp floor precedes the seller floor — the probe re-aimed at the ENROLLED tenant's
   stamped invoice under a DEREGISTERED registration, restored at the arm's close).
2. **THE EVIDENCE-PATH SLIP REPEATED** (the W-74 catch's own class, caught at the chain
   capture): the `../`-relative redirect from `apps/api` — this time the missing
   directory made the redirect FAIL loudly (no stray folder); re-issued with the absolute
   path. The class is disclosed at both claim sites.

THE CONSTANTS: the chain 155 unchanged (the pure-generation wave — no migration) · the
catalog 400 · the RLS registry 396 · the drift 394 · ROUTE_PERMISSIONS 1,372 unchanged ·
SESSION_ROUTES 31 · the unit battery 2,412 standing · the DB tax family 23 → 24 files.

NEXT: W-76 — the ZATCA-2 crypto module + the CSID lifecycle (T-11: the XAdES-EPES signing
module behind the isolated crypto boundary + the secrets-managed keys + `zatca_certificates`
— the EIAS enrollment/renewal/status lifecycle).

NOT production approval — تسليم لا قبول.
