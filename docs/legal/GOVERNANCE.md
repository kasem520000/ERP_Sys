# GOVERNANCE — The Governance Suite Operating Model (نموذج تشغيل الحوكمة)

> **Status:** STABLE · **Owner:** Governance Architecture · **Updated:** 2026-12-09 (PHASE-058 W-148 — T-15, D-23)

The governance suite's operating model for tenants and auditors: the data-subject-request
(DSR) register, the marketing-consent register with its send-suppression hook, the
retention policies with the legal-hold override, the internal audit module + the corporate
risk register, the deterministic fraud engine with its case queue, the segregation-of-duties
(SoD) matrix, the audit-grade e-signature register, the signing-authority matrix with its
time-boxed delegation, the board-resolutions register, and the contractual-compliance
register. Delivered by PHASE-058 (CR-28 + the v3.1/CR-46 extension) — the surfaces live
under `/governance/*`, gated on the `governance.suite` entitlement flag and the
0187-seeded `governance.*` permission keys ([AUTHORIZATION_MATRIX §3.34](../security/AUTHORIZATION_MATRIX.md)).

The registers the boards read are the OWNING modules' own tables (the DATA-SLOT law):
the governance surfaces render the operating plane's records VERBATIM, zero client-side
recomputation, and never re-derive a figure the ledgers already carry.

## 1. The DSR register (طلبات أصحاب البيانات) — GDPR/CCPA

The register (`/governance/dsr`) carries the full request lifecycle with SLA clocks:
**INTAKE → VERIFIED → IN_PROGRESS → FULFILLED**, with the honest terminals REJECTED |
WITHDRAWN. The intake resolves the subject against the OWNING module's own table in the
tenant (PARTNER_CONTACT · EMPLOYEE · USER — a foreign tenant's row renders the same typed
not-found, never an existence oracle). The SLA window defaults to the GDPR Article 12
statutory 30 days (validated 1–90 — a tenant-configured value, never an invented default);
the clocks (received → verified → due → fulfilled) display honestly on the board and in
the `governance.dsr-register` report contract (registry 150, REPORT_CATALOG's PHASE-058
row).

- **The access export** (ACCESS/PORTABILITY fulfillment) is a per-subject JSON artifact:
  the subject's canonical rows read through the owning modules' own tables, money as
  wire strings (numeric::text at the SQL seam), and the credential columns (password
  hashes · session token hashes · TOTP secrets · passkey public keys) NEVER render.
- **The erase is ANONYMIZATION, never deletion — INV-042's own letter**: journal-bearing
  financial records keep their postings + balances; the PII columns scrub (hashed
  placeholders, `erased_at` stamped, the evidence recorded); the platform user's login
  dies while the id survives for FK + audit integrity. A legal-held subject is untouched
  and the block is RECORDED (the `dsr.erase_blocked` audit event commits despite the
  typed refusal — the recorded block survives it).

## 2. The consent register (سجل الموافقات) + the send-suppression hook

Marketing consent per partner contact (`/governance/consent`): the purpose × channel
matrix with granted/withdrawn timestamps and the evidence source (REQUIRED — the GDPR
demonstrability law: a grant without recorded evidence refuses typed). A withdrawal
stamps `withdrawn_at` — the row is never deleted (the frozen-evidence law). The
PHASE-041 channel sends perform the suppression check against this register (the
ADDITIVE filter class: a send fires only when BOTH the consent matrix enables it AND
the existing declarations hold — absent consent rows NEVER widen an existing behavior).

## 3. The retention policies (سياسات الاحتفاظ) + the legal-hold supremacy

Per entity class (`/governance/retention`): the period, the action (ANONYMIZE | PURGE —
PURGE applies ONLY to non-journal-bearing classes; the journal-bearing classes are
pinned to ANONYMIZE at the validation seam, a typed rejection on PURGE), and the
legal-hold override. The automation is a pg-boss sweep: a DRY-RUN preview first (the
honest counts), an audited execution, and the golden close-cycle test stays green. A
legal hold on a subject/entity class blocks BOTH actions and the block is recorded —
INV-042's supremacy over every retention automation.

## 4. The internal audit module (التدقيق الداخلي) + the corporate-risk register

Programs → engagements → findings (severity + CAPA links) on `/governance/audit` — the
ONE register with the kind-aware status ladders. The corporate-risk register
(`/governance/risk`, the L1-18 home) carries the 1..5 likelihood × impact axes AS
RECORDED (never recomputed into a client-side score), the mitigations, the owners, and
the review cycles feeding the audit program.

## 5. The fraud engine (محرك كشف الاحتيال) — deterministic only

`/governance/fraud`: the rules register (THRESHOLD + DEVIATION-FROM-PATTERN over the GL
and the user-behavior ledger — the params' closed shapes refuse everything else) + the
case queue (opened from rule hits, the investigation ladder OPEN → INVESTIGATING →
ESCALATED → DISPOSED with the disposition floor, the open-case dedupe, the per-case
audit). **DETERMINISTIC ONLY — the 064 fence**: no AI, no ML; PHASE-064's detection
builds on this substrate. The `governance.fraud-case-summary` report contract (registry
150) exports the queue's own face with the rule briefs joined.

## 6. The SoD matrix (مصفوفة فصل المهام)

Role-pair conflict rules beyond `SELF_APPROVAL_BLOCKED` (`/governance/sod`): severity,
compensating-control notes, and the exception approval path (approver + reason + expiry
— auto-lapsing, never a rule edit). **Evaluated at role-grant time**: a conflicting
pair is blocked with a readable explanation; the exception never weakens the shipped
§4 matrix rows ([AUTHORIZATION_MATRIX §4](../security/AUTHORIZATION_MATRIX.md)).

## 7. The audit-grade e-signature (التوقيع الإلكتروني) — the honest wording

**This is an audit-grade e-signature, NEVER a licensed trust-service signature** (no
CA-qualified certificate, no qualified seal — the phase's own overstatement mitigation;
this wording is binding on the UI, this document, and the completion report).
`/governance/signatures`: signature requests (the document hash — the frozen anchor;
the signer identity: platform user or partner contact) + the APPEND-ONLY events ledger
(sent/viewed/signed/declined with IP/UA and the hash re-verification at every event —
no edit, no delete, the viewer alone). Any later document mutation invalidates the
signature VISIBLY (the stored hash no longer matches — the honest banner, never a
silent pass). The signature flow rides the documents module + the PHASE-057 report
snapshots.

## 8. The signing-authority matrix (مصفوفة صلاحيات التوقيع) — L1-13

The consolidated "who may sign what up to how much" surface (`/governance/authority`):
role × document type × amount ceiling × currency, effective-dated — generalizing the
shipped BR-034 per-doc-type `approval_policies` into one queryable register (with the
source-policy link). **Time-boxed delegation of authority** (delegator, delegatee,
scope, expiry — strictly future-dated at set time, auto-expiring at evaluation). The
matrix binds into the PHASE-052 workflow engine's amount branching (a queryable read —
no engine rewrite) and is **checked at e-signature time**: a covered document type with
no active rule for the signer's role REFUSES the signature typed
(`AUTHORITY_OUTSIDE_MATRIX`, 409) — the refused request carries the honest unstamped
authority record.

## 9. The board-resolutions register (قرارات مجلس الإدارة) — L1-17

`/governance/resolutions`: the register (meeting date, the bilingual resolution text,
the effective date ≥ the meeting date, attachments, the authorized-transaction links)
with the APPEND-ONLY amendment history (an amendment ADDS its {at, by, text} entry —
never a rewrite; the store exposes no rewrite path) and the ladder DRAFT → ADOPTED |
RESIDED.

## 10. The contractual-compliance register (سجل الامتثال التعاقدي) — L1-19

`/governance/contracts`: the obligation-level register across the contract families
(SERVICE · PURCHASING · SUBCONTRACTOR — the 038/048 registers' own planes): each
obligation's party, duty, the CLOSED due/recurrence shape ({ONE_OFF due} |
{RECURRING everyDays 7..3650 next}), the penalty pair (exposure + the recorded
currency), the evidence link, and the status ladder. The renewal/expiry alerts feed
the notification center through the PHASE-041 ports (the `governance` notification
category — one deduped inbox notification per due-soon obligation, the honest
`last_alert_at` stamp).

## 11. The operating cadence (the auditor's checklist)

1. **Daily**: the DSR board's DUE/DUE_SOON bands (the SLA clocks) + the fraud queue's
   OPEN cases + the contract-obligations due-soon alerts.
2. **Weekly**: the internal-audit engagements' progress + the risk register's review
   cycles' due dates.
3. **Per request**: the DSR ladder (verify → start → fulfill — the ERASE branch's
   INV-042 wording rides the confirm), the consent grants/withdrawals, the retention
   dry-run → run pair.
4. **Per quarter (tenant-typical)**: the signing-authority matrix's review (the
   effective windows + the delegation expiries) + the SoD exceptions' expiry sweep
   (auto-lapsed entries drop from the effective resolution at the SQL seam).
5. **Evidence**: every act lands in the append-only `audit_events` ledger (the
   field-level audit surfaces render it per record — G-09's law: a read surface over
   shipped infrastructure, no new ledger).

## 12. Related documents

- [ADR-0020 — the identity-federation architecture](../architecture/ADR/ADR-0020-identity-federation.md)
- [SECURITY.md — the platform security overview](../security/SECURITY.md)
- [SSO_PROVISIONING.md — the SAML/OIDC/SCIM/LDAP configuration guide](../security/SSO_PROVISIONING.md)
- [PRIVACY_NOTICES.md](PRIVACY_NOTICES.md) · [AUTHORIZATION_MATRIX §3.34](../security/AUTHORIZATION_MATRIX.md) · [REPORT_CATALOG §13](../reporting/REPORT_CATALOG.md)
