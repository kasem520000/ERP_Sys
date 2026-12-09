# PHASE-058 · W-140 (T-08) — THE DSR REGISTER · evidence envelope

Wave: W-140 (T-08, dated 2026-12-09). Register: CR-28/G-01 (Enterprise
Identity & Governance). The standing order honored — this step pushed at
its own completion.

## What shipped (the D-11 settled reading, implemented)

- **THE REGISTER'S LADDER** (`data_subject_requests` — 0183's own table,
  the W-133 foundation; the store is its ONLY writer, grants carry
  SELECT/INSERT/UPDATE — NO delete, the law is structural): INTAKE →
  VERIFIED → IN_PROGRESS → FULFILLED with the honest terminals REJECTED |
  WITHDRAWN — every transition audited (`dsr.created` · `dsr.verified` ·
  `dsr.started` · `dsr.rejected` · `dsr.withdrawn` · `dsr.fulfilled` ·
  `dsr.anonymized` · `dsr.erase_blocked` · `dsr.legal_hold.set` ·
  `dsr.legal_hold.cleared`), the typed refusals at every illegal move
  (the frozen terminals never re-open).
- **THE SLA CLOCKS**: received → verified → due → fulfilled — the due
  clock starts AT INTAKE (the GDPR Article 12 statutory one-month window
  — the documented seed, 30 days; a tenant may tighten or extend within
  1–90, the typed refusal beyond; explicit timestamps in the spec, never
  the wall clock — the W-137 catch's own class).
- **THE SUBJECT RESOLUTION** (the polymorphic floor): PARTNER_CONTACT →
  the owning partner module's table · EMPLOYEE → the payroll module's ·
  USER → the platform's users through the membership JOIN (this tenant
  only — the register never becomes a cross-tenant probe). A7 parity:
  unknown == foreign == malformed — one typed shape, no oracle.
- **THE ACCESS/PORTABILITY FULFILLMENT** (D-11 — the honest export): the
  per-subject JSON artifact stored on the request row — the subject's
  canonical rows read through the owning modules' own tables, MONEY AS
  WIRE STRINGS (numeric::text at the SQL seam, never a parsed float —
  the employee's basicSalary renders `"12000.0000"`; the payroll lines'
  gross/net render verbatim), and the credential columns NEVER render —
  the whole-row scan proof (password_hash · the session token hashes ·
  the TOTP secret_enc · the passkey public keys). The USER export
  carries the profile + this tenant's membership + the live sessions +
  the passkeys + the subject's own action trail (bounded 100); the
  EMPLOYEE export carries the row + the payroll lines + the record
  trail (the payroll module's own entityType); the PARTNER_CONTACT
  export carries the contact + the parent partner's business card.
  The export DELIVERABLE route renders the stored artifact verbatim
  (never a rebuild; the typed state floor otherwise).
- **THE ERASE FULFILLMENT IS ANONYMIZATION, NEVER DELETION — INV-042's
  own letter**: the PII columns scrub (hashed placeholders —
  HMAC-SHA256 under the platform salt, the purge-hash-key pattern), the
  evidence recorded (`anonymization_evidence` with the erasedAt stamp +
  the scrubbed column set + the kept journal-bearing set), and the rows
  SURVIVE. The PARTNER_CONTACT scrub (name → the placeholder; email/
  phone/role → NULL; the parent partner UNTOUCHED) · the EMPLOYEE scrub
  (the journal-bearing law: code · hire_date · contract_type ·
  basic_salary · status stay VERBATIM; the POSTED payroll lines stay
  immutable — the postings + the balances survive, only the PII scrubs)
  · the USER scrub (the email → the unique shape-valid placeholder, the
  login dies: DEACTIVATED + the password marker + the sessions revoked +
  this tenant's passkeys deactivated + the inert TOTP factor cleared;
  the id SURVIVES — the memberships + the ledger's actor references
  stay valid).
- **THE LEGAL-HOLD SUPREMACY** (INV-042): the hold is SUBJECT-LEVEL
  through the register's own rows (ANY row naming the same subject
  blocks the erase); a held subject's erase refuses TYPED
  (`DSR_LEGAL_HOLD`), the block is RECORDED (the `dsr.erase_blocked`
  audit event lands inside the SAME committed UoW — the typed refusal
  renders AFTER the commit, so the recorded block survives the
  refusal), the subject's rows stay UNTOUCHED, and clearing the hold
  re-opens the erase.
- **THE RECTIFICATION FULFILLMENT**: the owning modules' own edit
  surfaces do the correction; the register records the correction
  detail (the reason floor + the typed detail floor — the DATA-SLOT
  law, never a second write path into the subject tables).
- **THE ROUTES** (ROUTE_PERMISSIONS 1,495 → 1,506, eleven routes, every
  one `governance.dsr`-guarded + `governance.suite`-gated — the
  0187-seeded key + flag, matrix §3.34): the register read · the intake
  · the detail (the evidence renders verbatim) · the export deliverable
  · the verify · the start · the reject (the recorded reason) · the
  withdraw · THE FULFILLMENT SEAM (the request's own type decides,
  never the operator's guess) · the legal-hold pair.
- **THE TYPED ERROR FAMILY** (`dsr-errors.ts`, ERROR_MODEL §4): the
  not-founds (404, A7 parity), the ladder/verification/legal-hold/
  export-state conflicts (409), the validation floors (422 — the axes,
  the SLA window, the reason/detail requirements) — mapped in the
  error filter's own DSR branch.
- **THE DB SPEC** — `dsr.db.spec.ts` (TWELVE arms over real PG16, the
  chain 190 from zero, a DEDICATED per-run tenant — the W-129
  shared-tenant lesson): the intake (the number sequence, the honest
  30-day clock by explicit timestamps, the SLA bounds) · the
  subject-resolution floor (unknown == foreign == malformed == a
  non-member USER — one typed shape) · the ladder (the floors + the
  frozen terminals) · the USER export (the whole-row scan: no
  credential column ever renders; the live session + the passkey
  render) · the EMPLOYEE export (money as wire strings + the record
  trail) · the PARTNER_CONTACT scrub (the row survives, the parent
  untouched, the evidence + the audit pair) · the EMPLOYEE scrub (the
  journal-bearing law: basic_salary + the POSTED payroll line verbatim)
  · the USER scrub (the id survives, the login dies — the presented
  token fails at the next check) · the legal hold (the typed refusal +
  the RECORDED block that survives it + the untouched rows + the clear
  that re-opens) · the tenant isolation (RLS + the A7 detail read).

## The INV-042 canon row — the W-142 binding (disclosed)

The INV-042 canon row (`ACCOUNTING_INVARIANTS.md`) + the ID_LEDGER §2
flip land ATOMIC with the W-140/W-142 WRITERS per the master plan §5's
own letter — the canon row never precedes its writers. The DSR erase
writer shipped HERE; the retention writer ships at W-142 — the canon
row + the flip land at W-142, atomically in that wave's commit, when
BOTH writers exist (the 056 W-101 binding-at-the-delivery precedent).
No flip this wave.

## The gates (this session, same head)

| Gate | Verdict | Log |
|---|---|---|
| dsr.db.spec (the wave's own suite) | 12/12 GREEN | `db-dsr.log` |
| the governance/ + identity/ folders + mfa-policy + offboarding (the whole 058 family) | 92/92 GREEN | `db-dsr.log` |
| isolation + flows + http + jobs + the platform twin (regression — the W-133 A1–A10 battery) | 2,529/2,529 GREEN | `db-dsr.log` |
| drift CLI | 431 = 431 | `gates-w140.log` |
| docs:validate | 35/35 | `gates-w140.log` |
| typecheck (api) | 0 errors | `gates-w140.log` |
| lint (api) | 0 problems | `gates-w140.log` |
| api unit battery | 1,347/1,347 (107 files) | `gates-w140.log` |

## The honest record

No catches this wave — the suite passed 12/12 on its first run. The
design's own hard calls, disclosed: (1) the export artifact renders the
subject's canonical rows only (the audit trail bounded at 100 recent
events where the owning module's entityType is unambiguous — the USER
actor trail + the EMPLOYEE record trail; the PARTNER_CONTACT export
carries no audit-trail section: the partners module audits on the
`partner` entityType, never the contact's own — never a fabricated
trail); (2) the USER-subject erase is the platform row + the credential
severance (the account never authenticates again — the honest GDPR
reading of a USER-subject erase); (3) the SLA default 30 days is the
GDPR Article 12 statutory window itself (the documented seed the
no-fabricated-rates law exempts), the input bounds 1–90.

NOT production approval — تسليم لا قبول.
