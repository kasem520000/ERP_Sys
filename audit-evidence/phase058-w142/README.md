# PHASE-058 · W-142 (T-10) — THE RETENTION POLICIES + THE INV-042 CANON ROW · evidence envelope

Wave: W-142 (T-10, dated 2026-12-09). Register: CR-28/G-03 (Enterprise
Identity & Governance). The standing order honored — this step pushed at
its own completion.

## What shipped (the D-13 settled reading, implemented)

- **THE VALIDATION SEAM (INV-042's first floor)**: the closed
  retention-class catalog (`partner_contact` | `employee` — the
  tenant-scoped PII registers; the `USER` subject stays the DSR
  register's own explicit-request path, never the bulk retention path)
  — BOTH classes journal-bearing → BOTH pinned to ANONYMIZE (a PURGE
  policy refuses TYPED `RETENTION_ACTION_INVALID`; the platform carries
  ZERO hard-delete retention actions — the conservative reading of the
  journal-bearing law). The one-policy-per-class floor (the incumbent's
  own number rides the refusal); the period floor (1..1200 months).
- **THE DRY-RUN FIRST (the phase doc §7's own mitigation)**: the
  preview counts (eligible · heldSkipped · would-anonymize) recorded on
  the policy row (`last_dry_run_at` + `last_dry_run_counts`) + audited
  (`retention.previewed`) — the tenant SEES what would happen BEFORE
  any automation runs. The dry run never writes the subject tables.
- **THE EXECUTION (the audited run)**: the eligible rows (updated_at
  older than the policy's own period — the PG calendar interval, never
  a JS-month approximation; an anonymized row bumps updated_at so a
  scrubbed row is never re-scrubbed — THE SELF-STABILIZING WINDOW), the
  DSR-held subjects SKIPPED (a subject with ANY held
  `data_subject_requests` row is NEVER touched by the retention job —
  the acceptance #5 law), the rest anonymized through THE SAME
  DSR-store writers + THE SHARED ERASURE SUBSTRATE (the extracted
  `governance/domain/erasure.ts` — one anonymization law: a
  retention-scrubbed row and a DSR-scrubbed row are indistinguishable);
  the counts recorded (`last_run_at` + `last_run_counts`) + audited
  (`retention.run` with the counts + `retention.anonymized` per
  subject).
- **THE JOURNAL-BEARING LAW (INV-042's own proof at the automation
  seam)**: the employee's `basic_salary` + the POSTED payroll line stay
  VERBATIM after the run — the postings + the balances survive, only
  the PII scrubs.
- **THE LEGAL-HOLD OVERRIDE (the policy's own flag — INV-042's
  supremacy)**: a held policy's execution refuses TYPED
  (`RETENTION_LEGAL_HOLD`), the block RECORDED (the `retention.blocked`
  audit event commits in its own UoW — the typed refusal renders after
  — the DSR erase-blocked pattern verbatim); the clear re-opens (the
  reason recorded on both moves).
- **THE SWEEP (the automation job — the LDAP-sync-sweep shape)**: daily
  at 03:15 UTC, per ACTIVE tenant, entitlement-gated on
  `governance.suite`, each ACTIVE policy in its own catch (the
  isolation law), the degraded-boot registration — and THE SAME
  IMPLEMENTATION the run-now button rides (the F-7/acceptance #3
  class). The suspended policy never runs (the active-flag gate).
- **THE ROUTES** (ROUTE_PERMISSIONS 1,510 → 1,519, nine routes, every
  one `governance.retention`-guarded + `governance.suite`-gated — the
  0187-seeded key + flag, matrix §3.34): the register read · the create
  (the INV-042 validation seam) · the period/notes PATCH (the
  class/action immutable — the INV-042 floor never re-opens) · the
  suspend/resume pair · THE DRY-RUN PREVIEW · THE EXECUTION (run-now) ·
  the legal-hold pair.
- **THE TYPED ERROR FAMILY** (`retention-errors.ts`, ERROR_MODEL §4):
  the not-found (404, A7 parity) · the legal-hold block + the
  one-per-class conflict (409) · the validation floors (422 — the
  catalog, the INV-042 action pin, the period, the reason).
- **THE INV-042 CANON ROW + THE ID_LEDGER FLIP (the wave's own core —
  the canon row ATOMIC with the W-140/W-142 writers, the master plan
  §5's own letter, the 056 W-101 binding-at-the-delivery precedent)**:
  `ACCOUNTING_INVARIANTS.md` gains the INV-042 row (the new
  "Ledger-preserving erasure integrity" section — the full law: the
  anonymization-never-deletion letter + the validation seam + the
  legal-hold supremacy + the dry-run-first law + the no-DELETE grants +
  the ledger-free design) + `ID_LEDGER.md` §1 (INV-001…INV-042 through
  PHASE-058 W-142) + §2 (the PHASE-058 row → INV-042 IMPLEMENTED at
  W-142) — the checker: **implemented G 74 · INV 42 · BR 108, 0 errors**
  + the self-test ALL PROBES OK.

## The DB spec — `retention.db.spec.ts` (SEVEN arms over real PG16, the
chain 190 from zero, a dedicated per-run tenant — the W-129 lesson)

The validation seam (the journal-bearing PURGE refusal on BOTH classes +
the closed catalog + the one-per-class conflict) · THE DRY-RUN (the
counts {eligible 2, held 1, would-anonymize 1} recorded + audited +
nothing anonymized by the preview) · THE EXECUTION (the old non-held
contact scrubbed with the SAME placeholder shape; THE DSR-HELD SUBJECT
UNTOUCHED; the fresh row untouched; the self-stabilizing window — the
second run anonymizes nothing) · THE JOURNAL-BEARING LAW (the
employee's basic_salary `15500.0000` + the POSTED payroll line's net
`13000.0000` VERBATIM after the automation) · THE POLICY LEGAL-HOLD
(the reason floor + the typed refusal + the RECORDED block + the clear
that re-opens) · THE SWEEP (the entitlement + active gates) · the tenant
isolation (RLS + the A7 detail).

## The gates (this session, same head)

| Gate | Verdict | Log |
|---|---|---|
| retention.db.spec (the wave's own suite) | 7/7 GREEN | `db-retention.log` |
| the governance/ + communication/ + identity/ folders + mfa-policy + offboarding | 150/150 GREEN (19 files) | `db-retention.log` |
| **THE GOLDEN CLOSE-CYCLE** (golden.spec + closing-checklist — the phase doc §7's own mitigation) | GREEN (in the 19-file run) | `db-retention.log` |
| isolation + flows + http + jobs + the platform twin (regression — the sequential re-run) | 2,529/2,529 GREEN (5 files) | `db-retention.log` |
| the ID_LEDGER flip (the canon row + the checker + the self-test) | implemented G 74 · INV 42 · BR 108, 0 errors | `gates-w142.log` |
| drift CLI | 431 = 431 | `gates-w142.log` |
| docs:validate | 35/35 | `gates-w142.log` |
| typecheck (api) | 0 errors | `gates-w142.log` |
| lint (api) | 0 problems | `gates-w142.log` |
| api unit battery | 1,347/1,347 (107 files) | `gates-w142.log` |

## The honest catches (self-caught, fixed in the same increment)

1. **THE PARALLEL-RUN ENVIRONMENTAL CATCH**: the first regression run
   died with 142 "Connection terminated unexpectedly" failures in the
   identity-isolation suite — the unit battery and the DB spec ran
   SIMULTANEOUSLY (this session's own scheduling mistake — the reaping
   law's sequential discipline violated). The sequential re-run:
   2,529/2,529 GREEN. The failures were connection terminations, never
   test-logic failures — the §0a environmental class, disclosed.
2. **THE SWEEP'S ACTOR CATCH**: the sweep passed a non-UUID actor id
   ("retention-sweep") to the run — the audit_events.actor_id FK
   demands a real user uuid, the whole run UoW rolled back silently
   under the sweep's isolation catch. Fixed: the system path carries NO
   actor (null — the platform's own act). Caught by the spec's
   sweep-arm count assertion.
3. **THE SPEC'S DUPLICATED-POLICY CATCH**: the dry-run arm created a
   second partner_contact policy — the one-policy-per-class law refused
   it (the law working as designed, catching the spec's own fixture
   mistake). Fixed: reuse by class.

NOT production approval — تسليم لا قبول.
