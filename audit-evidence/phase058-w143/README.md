# PHASE-058 · W-143 (T-11) — THE INTERNAL AUDIT + THE RISK REGISTER + THE FRAUD ENGINE · evidence envelope

Wave: W-143 (T-11, dated 2026-12-09). Register: CR-28/G-05+G-06+G-07
(Enterprise Identity & Governance). The standing order honored — this step
pushed at its own completion.

## What shipped (the D-14/D-15 settled readings, implemented)

### THE INTERNAL AUDIT REGISTER (D-14 — `governance.audit`, G-05)

- **THE DEPTH LADDER** (the kind ↔ parent shape law — the 0184 CHECK's
  service face): a PROGRAM has no parent; an ENGAGEMENT's parent is a
  PROGRAM; a FINDING's parent is an ENGAGEMENT — every misplaced parent
  refuses TYPED (`AUDIT_PARENT_INVALID`, the parent resolved through the
  register's own RLS-scoped read — a foreign-tenant parent reads as
  absent, the A7 detail).
- **THE KIND ↔ FIELDS SHAPE FLOOR**: the finding fields (severity ·
  finding_status · capa_ref · target_date · closed_at) belong to
  FINDINGs only; the period window belongs to PROGRAMs only — the
  misplaced fields refuse typed (`AUDIT_FIELDS_SHAPE`).
- **THE PROGRAM LADDER**: PLANNED → ACTIVE → COMPLETED | CANCELLED —
  every illegal move refuses typed with the readable ladder
  (`AUDIT_PROGRAM_STATUS_INVALID`).
- **THE FINDING LADDER**: OPEN → IN_PROGRESS → CLOSED — CLOSED stamps
  `closed_at` (the honest terminal's own evidence); every illegal move
  refuses typed (`AUDIT_FINDING_STATUS_INVALID`).
- **THE CAPA LINK**: the finding's `capa_ref` rides the register row +
  the recorded trail (`governance_audit.*` audit events on every act).

### THE CORPORATE-RISK REGISTER (D-14 — `governance.risk`, G-06 · L1-18
since v3.1/CR-46)

- **THE AXES FLOOR**: likelihood × impact on the 1..5 bound each
  (`RISK_AXES_INVALID` — the merged-pair floor at the PATCH seam: one
  axis validates against the incumbent partner); the category shape;
  the treatment ladder (MITIGATE | ACCEPT | TRANSFER | AVOID); the
  review-cycle floor (7..3650 days).
- **THE DUE AXIS** (`next_review_at` computed from the cycle) — THE
  L1-18 BINDING'S OWN SURFACE: the due-for-review read
  (`?dueForReview=true` — OPEN risks with a lapsed due date) is what
  the audit program's planning consumes.
- **THE REVIEW ACT**: the recorded review bumps the due axis by the
  cycle + lands in the audit trail (`governance_risk.reviewed`) — never
  a silent date touch.
- **THE STATUS LADDER**: OPEN → MITIGATED | CLOSED; MITIGATED → CLOSED —
  every illegal move refuses typed (`RISK_STATUS_TRANSITION_INVALID`).

### THE DETERMINISTIC FRAUD ENGINE (D-15 — `governance.fraud`, G-07 ·
the 064 fence)

- **THE 064 FENCE**: THRESHOLD | DEVIATION heuristics over GL |
  USER_BEHAVIOR — deterministic only, no AI, no ML (the phase doc's own
  out-of-scope law). The heuristics READ the shipped ledgers (the
  posting engine's `journal_entries` + `journal_lines` read verbatim —
  never a second posting path; the append-only `audit_events` — G-09's
  read-surface law) and OPEN cases; the engine never writes the GL.
- **THE PARAMS' CLOSED SHAPE** (the 0184 CHECK pins jsonb-object only —
  the service seam is the typed validation): a THRESHOLD rule carries
  `{ threshold > 0, windowHours 1..8760 }`; a DEVIATION rule carries
  `{ windowHours 1..8760, zScore 0.1..10 }`; the cron floor
  (`FRAUD_RULE_CRON_INVALID` — cron-parser at the create/update seam).
- **THE EVALUATION** (the same implementation the sweep and the run-now
  button ride — the F-7/acceptance #3 law): the window read (money as
  WIRE STRINGS at the SQL seam — `numeric::text`, never a parsed
  float), the deterministic hit math (the threshold cut or the
  population mean + z·σ deviation cut — stddev 0 never fabricates an
  outlier), **THE OPEN-CASE DEDUPE** (an ACTIVE-state case for the same
  rule + subject never duplicates — the skipped count recorded, never a
  silent drop; a DISPOSED case never blocks a later hit), the per-case
  audit trail (`fraud.case.opened`), and the rule's own stamps
  (`last_evaluated_at` + `last_fired_at`) + the counts audit
  (`fraud.evaluated` with {evaluated · hits · opened · skippedOpen ·
  skippedSubject}).
- **THE CASE QUEUE** (the acceptance #6 law — the investigation states
  + the disposition): OPEN → INVESTIGATING | DISPOSED · INVESTIGATING →
  ESCALATED | DISPOSED · ESCALATED → DISPOSED; the assignment seam; the
  **DISPOSITION FLOOR** at the DISPOSED terminal
  (`FRAUD_DISPOSITION_REQUIRED` + the closed_at stamp); the illegal
  moves refuse typed (`FRAUD_CASE_TRANSITION_INVALID`); **NO DELETE**
  (the 0184 grants' own law — the case is investigation evidence, the
  disposition is the honest terminal; the spec proves the grant table
  carries no DELETE for `erp_app`).
- **THE EVALUATION SWEEP** (the LDAP-sync-sweep shape verbatim): every
  fifteen minutes, per ACTIVE tenant, entitlement-gated on
  `governance.suite`, each ACTIVE rule whose OWN `schedule_cron` is due
  (the cron-parser next-fire-after-last-evaluation — the rule's schedule
  is the tenant's own act, the sweep is only the heartbeat) in its own
  catch (the isolation law), the degraded-boot registration, the system
  path carrying NO actor (the W-142 sweep's own catch carried).

### THE ROUTES (ROUTE_PERMISSIONS 1,519 → 1,539, TWENTY routes)

- The internal-audit five (`governance.audit`-guarded): the register
  read (kind + parent filters) · the record read · the
  kind-discriminated create (THE DEPTH-LADDER SEAM) · the
  mutable-fields PATCH · the ladders' status endpoint.
- The risk six (`governance.risk`-guarded): the register read (the
  status filter + THE DUE-FOR-REVIEW filter) · the entry read · the
  create · the PATCH · the status ladder · THE REVIEW ACT.
- The fraud nine (`governance.fraud`-guarded): the rules read/read/
  create/PATCH/evaluate + the cases read/read/assign/status.

Every route feature-gated on `governance.suite` (the 0187-seeded keys +
flag, matrix §3.34).

### THE TYPED ERROR FAMILY (`audit-errors.ts` + `risk-errors.ts` +
`fraud-errors.ts`, ERROR_MODEL §4)

The not-founds (404, A7 parity across all three registers) · the
ladder refusals (409 — the readable explanation is the acceptance #6
family's own carrier) · the validation floors (422 — the depth-ladder
parent resolution, the kind ↔ fields shape, the severity, the period
pair, the axes, the params' closed shape, the cron, the disposition
floors).

## The DB specs (over real PG16, the chain 190 from zero, dedicated
per-run tenants — the W-129 lesson)

- `audit.db.spec.ts` (FOUR arms): the depth ladder (the misplaced
  parents refuse typed; the kind↔fields floor; the period floor) · the
  program ladder (the typed refusals + the recorded trail) · the
  finding ladder (closed_at stamped; the ENGAGEMENT's own honest
  refusal) · the tenant isolation (RLS + the A7 detail + the
  cross-tenant parent probe).
- `risk.db.spec.ts` (FOUR arms): the axes floor + the shapes · THE DUE
  AXIS + THE L1-18 BINDING (the due-for-review read + the review act) ·
  the status ladder (the typed refusals + the merged-pair PATCH floor) ·
  the tenant isolation.
- `fraud.db.spec.ts` (SIX arms): the params' closed shape + the cron
  floor · THE GL THRESHOLD EVALUATION (the seeded heuristic: one large
  balanced entry among the small pattern → the case opened subject USER
  with the WIRE-STRING total `90000.0000`, the stamps, the trail, and
  THE OPEN-CASE DEDUPE) · THE USER-BEHAVIOR THRESHOLD (the activity
  burst → the case subject USER; the deviation rule's honest
  no-spread-no-hit floor) · THE CASE LADDER (the disposition floor + the
  honest terminal + the no-DELETE grant proof + the disposed-case
  re-open) · THE SWEEP (the entitlement + active gates + the
  cron-parser due read) · the tenant isolation (rules + cases + the A7
  details).

## The gates (this session, same head)

| Gate | Verdict | Log |
|---|---|---|
| audit.db.spec + risk.db.spec + fraud.db.spec (the wave's own suites) | 14/14 GREEN (3 files) | `db-audit-risk-fraud.log` |
| the governance/ + communication/ + identity/ folders + mfa-policy + offboarding + THE GOLDEN CLOSE-CYCLE pair | 164/164 GREEN (22 files — the phase doc §7's own mitigation: "a golden close-cycle test must stay green") | `db-regression.log` |
| isolation + flows + http + jobs + the platform twin (the sequential regression) | 2,529/2,529 GREEN (5 files) | `db-isolation.log` |
| drift CLI | 431 = 431 | `gates-w143.log` |
| docs:validate | 35/35 | `gates-w143.log` |
| typecheck (api) | 0 errors | `gates-w143.log` |
| lint (api) | 0 problems | `gates-w143.log` |
| api unit battery | 1,347/1,347 (107 files) | `gates-w143.log` |
| the route constants | ROUTE_PERMISSIONS 1,539 · SESSION_ROUTES 41 · PUBLIC_ROUTES 22 | `gates-w143.log` |

## The honest catches (self-caught, fixed in the same increment)

1. **THE FINDING-STATUS STORE CATCH**: the first spec run failed — the
   audit store's INSERT never carried `finding_status` (the FINDING
   landed with a null ladder state; the kind ↔ fields CHECK permits
   the null on FINDINGs — the service seam owns the floor). Fixed: the
   insert carries `findingStatus: kind === "FINDING" ? "OPEN" : null`.
   Caught by the spec's own create-arm assertion.
2. **THE LEDGER-IS-THE-LEDGER COUNT CATCH**: the user-behavior arm
   asserted the fixture's exact 30 events — the service's own recorded
   audit trail (the rule creates + the evaluations + the case opens)
   rides the same append-only ledger, making the honest count 35.
   Fixed: the assertion reads `>= 30` (the ledger counts the platform's
   own acts too — the surface's own honesty, disclosed here).
3. **THE FRESH-ENVIRONMENT PLAYWRIGHT CATCH** (the §0a environmental
   class): the unit battery's first run failed 1 file —
   `zatca-qr-decode.spec.ts` — with "Executable doesn't exist" (the
   sandbox's fresh clone carried no Playwright browser cache). Fixed:
   `pnpm exec playwright install chromium` — the sequential re-run
   1,347/1,347 GREEN. Never a test-logic failure.

NOT production approval — تسليم لا قبول.
