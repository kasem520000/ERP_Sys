# E-Invoicing Architecture

> **Status:** STABLE (architecture) — implementations gated on verified official specifications · **Owner:** Tax & Compliance Architecture · **Updated:** 2026-10-27

Regulatory e-invoicing integration architecture. **Hard rule:** the Platform implements
no e-invoicing adapter against unverified assumptions, and never claims compliance or
certification without evidence (directive §6, §1.12–1.13). Implementation phase:
PHASE-023. Country statuses: [compliance-matrix/](compliance-matrix/README.md).

## 1. Isolation model

```mermaid
flowchart LR
  DOC["Posted document<br/>(sales module)"] --> PAY["Compliance payload builder<br/>(per jurisdiction pack)"]
  PAY --> ADP["EInvoicingAdapter port<br/>(versioned interface)"]
  ADP --> Z["ZATCA adapter (KSA)<br/>PHASE-023"]
  ADP --> E["ETA adapter (Egypt)<br/>evaluation → PHASE-023"]
  ADP --> F["Future adapters (UAE planned, others)"]
  Z & E & F --> SUB["Submission registry<br/>(e_invoicing_submissions)"]
  SUB --> JOBS["pg-boss: sign, submit, poll, retry,<br/>reconcile, alert"]
  SUB --> RPT["Compliance monitoring dashboard<br/>(per tenant + platform ops)"]
```

- The **core** (documents, posting, tax) never imports adapter details; adapters read
  documents and write submission records.
- Each adapter declares: supported document types, required fields, legal numbering
  interplay, cryptographic needs, submission modes, and a **verification checklist**
  (official specs used, version, dates, sandbox evidence).

## 2. Submission lifecycle (per document × adapter)

`PENDING` → `GENERATED` (payload built) → `SIGNED` (where applicable) → `SUBMITTED` →
`ACCEPTED` (reference/UUID stored) / `REJECTED` (reason codes; user action) →
`REPORTED` (for reporting-mode flows) — with retries (exponential, capped), dead-letter
alerting, and full audit. A document's **official validity never depends on local
state**: accepted-by-authority status is exactly what the registry says — nothing else
(directive §12).

## 3. ZATCA (Saudi Arabia) — architecture requirements

Scope per compliance matrix ([compliance-matrix/sa.md](compliance-matrix/sa.md)); the
adapter must support (as applicable to taxpayer segment and wave):

- **Generation phase features**: serialized invoices, QR (TLV-base64) encoding, invoice
  hash, anti-tampering, cryptographic stamp per official specifications.
- **Integration phase features**: standard invoices → **clearance**; simplified (B2C) →
  **reporting**; device/certificate enrollment; cryptographic signing with
  authority-issued certificates; submission APIs with UUIDs; handling of cleared
  XML/PDF requirements.
- **Numbering**: platform official numbers (ADR-0006) plus any authority-required
  counters (e.g., ICV) are stored as compliance payload fields — never replacing the
  platform's document identity.
- **Certificates/secrets**: highest-sensitivity handling per
  [../security/SECRETS_MANAGEMENT.md](../security/SECRETS_MANAGEMENT.md) — encrypted
  storage, signing-job-only access, usage audit, expiry monitoring.

**Verification gate (checklist before writing adapter code)**: official ZATCA
specifications/SDK version pinned; sandbox environment exercised; sample invoices
validated; legal review of invoice-content requirements per current official docs. Any
item that cannot be verified is implemented as an explicit `UNVERIFIED` stub that
refuses to submit — never guessed (RISK-005).

**PHASE-054 Phase-2 (FCA) delivery (W-75…W-77, dated 2026-12-04)** — the pipeline
behind the gate, all under the §3 checklist above (all four items still NOT_VERIFIED in
[compliance-matrix/verification-log.md](compliance-matrix/verification-log.md)):

- **UBL 2.1 generation** (`application/zatca/ubl-generator.ts` — a PURE module): the
  standard-invoice XML over the PUBLIC OASIS UBL 2.1 element model, with the Phase-1
  QR/TLV + ICV + PIH carried INTACT on the AdditionalDocumentReference block (the
  taxpayer-scannable QR the 037 law guarantees); DETERMINISM by input (a fixed element
  order + a fixed 2-space indentation + no generation-act timestamps — the same source
  generates byte-identical XML).
- **XAdES-EPES signing** (`application/zatca/xades-signer.ts` — the isolated crypto
  boundary, a PURE module, zero store imports): REAL crypto (sha256 digests + the
  private key's own ECDSA signature through node:crypto) + the PUBLIC ETSI
  XAdES-EPES structure; the private key SEALED through the AES-256-GCM artifact
  envelope + the files module (a PATH-only `secret_key_ref` — never a column, never a
  log).
- **CSID lifecycle** (`zatca_certificates`, `application/zatca/csid-service.ts`): the
  recorded-enrollment surface — ENROLLING → ACTIVE (the single-active floor: the prior
  ACTIVE superseded EXPIRED in the same transaction) → REVOKED, with the renewal chain
  (`renewed_from`, history append-only).
- **The clearance/reporting client + the pipeline** (`application/zatca/
  clearance-client.ts` + `submission-service.ts` over `zatca_submissions`): the client
  REFUSES every live call with the explicit UNVERIFIED error naming GATE-1…GATE-4 while
  the transport's `regimeVerified` stays false (the fake-zatca harness rides the same
  seam with the flag flipped — a future verified wire adapter is a TRANSPORT SWAP at
  the constructor, never a pipeline rework); the status pipeline SUBMITTED → CLEARED
  (standard/clearance) / REPORTED (simplified/reporting) with the structured rejection
  triage + the resubmission chaining (REJECTED terminal per row — the FIXED document =
  a NEW row via `retry_of`) + the FAILED re-drive (the SAME row retransmitted) + the
  hardened PIH/ICV counters (the one-live law + the idempotent counter law + the
  concurrent race loser refused typed).

## 4. Egypt (ETA) — evaluation track

Egypt operates mandatory e-invoice (B2B) and e-receipt systems
([compliance-matrix/eg.md](compliance-matrix/eg.md)). The adapter follows the same port;
implementation begins only after: official API documentation review, certificate
enrollment process confirmation, and a decision record approving scope (RISK-007).

**PHASE-054 delivery (W-78, dated 2026-12-04)** — the pipeline behind the gate, under
[DR-003](../decisions/compliance/DR-003-egypt-eta-scope.md)'s DEFERRED recommendation
(the gate items stand NOT_VERIFIED in
[compliance-matrix/verification-log.md](compliance-matrix/verification-log.md) §1):
the MIRROR pipeline over `eta_submissions` — the DOCUMENTED STUB transport
(`adapters/eta/eta-stub.ts`) refusing live submission with the explicit UNVERIFIED
error naming DR-003's unmet gate items (GATE-1 the official API documentation review
archived · GATE-2 the certificate-enrollment confirmation · GATE-3 the
scope-approving decision record · GATE-4 the verification log's ETA rows turned
VERIFIED — NO ETA wire format fabricated anywhere); the gated client
(`application/eta/eta-client.ts` — the W-77 seam's mirror: a future verified wire
adapter is a TRANSPORT SWAP at the constructor); the pipeline with the status ladder
SUBMITTED → ACCEPTED + the structured rejection triage + the resubmission chaining +
the one-live/re-drive laws; the stored artifact the ADAPTER-NEUTRAL canonical
submission document (sealed at rest — the wire format is the TRANSPORT's concern).

## 5. Other jurisdictions

- UAE: e-invoicing is planned (not yet mandatory as of the research date) — pack carries
  `VAT_PLANNED_EINVOICING` status and the adapter slot remains dormant until official
  specs exist ([compliance-matrix/ae.md](compliance-matrix/ae.md)).
- All packs without e-invoicing regimes: the payload builder still produces
  compliance-ready archives (signed PDFs locally, structured data) so tenants can export
  if regulators later require retroactive submission — clearly labeled non-authoritative.

## 6. Data model (summary)

`e_invoicing_submissions(tenant, doc_type, doc_id, adapter_id, payload_ref, status,
attempts, last_error, authority_refs JSONB, submitted_at, accepted_at, raw_response_ref,
created/updated...)` — full columns in [../database/TABLES/tax-compliance.md](../database/TABLES/tax-compliance.md).
Raw payloads/responses stored as encrypted files (tenant-scoped signed URLs) for audit;
retention per pack policy.

## 7. Monitoring & operations

- Dashboards: submission funnel (pending/failed/rejected by reason), latency, sandbox vs
  production health, certificate expiry countdowns.
- Runbook entries: rejection triage, certificate rotation, spec-version upgrades
  ([../operations/TROUBLESHOOTING.md](../operations/TROUBLESHOOTING.md) §e-invoicing).
- Any spec change by an authority → pack version bump + adapter release note + staged
  rollout (submission modes are versioned per ADR-0010).
