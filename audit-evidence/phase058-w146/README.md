# PHASE-058 · W-146 (T-13b) — THE V3.1 REGISTERS · evidence envelope

Wave: W-146 (T-13b, dated 2026-12-09). Register: CR-28 + CR-46
L1-13/L1-17/L1-19 (the Enterprise Identity & Governance v3.1 scope
extension, its own wave). The standing order honored — this step pushed
at its own completion.

## What shipped (the D-18 settled reading, implemented)

### THE SIGNING-AUTHORITY MATRIX (L1-13 — `governance.authority`)

- **THE CONSOLIDATED MATRIX** (generalizing the shipped BR-034
  per-doc-type `approval_policies` into ONE QUERYABLE surface — "who
  may sign what up to how much"): the role key × the document type ×
  the amount ceiling (numeric wire-string money) × the currency, the
  EFFECTIVE-DATED window (effective_from/effective_to), the
  `source_policy_ref` link to the generalized policy.
- **THE TIME-BOXED DELEGATION OF AUTHORITY** (delegator, delegatee,
  scope, expiry): the delegation rides the rule's own jsonb — strictly
  future-dated at set time (a lapsed-on-arrival delegation is a
  fabricated authority and refuses typed); **AUTO-EXPIRING at
  evaluation** (the effective-resolution read drops the expired entries
  at the SQL seam — no cron, no mutation).
- **THE EVALUATION** (`resolveAuthority` — the workflow
  amount-branching's queryable read, no engine rewrite): the effective
  rule for the (role, document type) pair today — PASS within the
  ceiling · REJECTED over · REJECTED on a matrix-COVERED type without a
  rule for the role · **NOT_APPLICABLE on an UNCOVERED type** (the
  matrix governs where it exists, never a blanket block).
- **THE E-SIGNATURE BINDING** (the acceptance #8 law — D-17/D-18's own
  carrier): the sign seam consults the matrix — the USER signer's
  membership role × the document axis; a matrix-COVERED document type
  with no active rule for the signer's role **REFUSES THE SIGNATURE
  TYPED** (`AUTHORITY_OUTSIDE_MATRIX`, 409 — the W-145 placeholder
  replaced by the real matrix); the checked rule is recorded on the
  request (`authority_outcome` PASS + `authority_rule_no`).

### THE BOARD RESOLUTIONS (L1-17 — `governance.resolutions`)

- The register (the meeting date, the bilingual resolution text, the
  effective date ≥ the meeting date — the 0186 CHECK's service face,
  the attachments + the authorized-transaction links as recorded
  evidence) with **THE APPEND-ONLY AMENDMENT HISTORY** (an amendment
  ADDS its `{at, by, text}` entry — never a rewrite; the store exposes
  no rewrite path) and the ladder **DRAFT → ADOPTED | RESIDED** (the
  rescission terminal); the typed refusals render the readable ladder.

### THE CONTRACT OBLIGATIONS (L1-19 — `governance.contracts`)

- The obligation-level register across the SERVICE/PURCHASING/
  SUBCONTRACTOR families (the duty, the due/recurrence CLOSED shape —
  `{kind: ONE_OFF, due}` | `{kind: RECURRING, everyDays: 7..3650,
  next}` — the penalty PAIR floor, the evidence link, the status ladder
  ACTIVE → FULFILLED | BREACHED | TERMINATED | EXPIRED).
- **THE RENEWAL/EXPIRY ALERTS FEEDING THE NOTIFICATION CENTER**: the
  daily sweep at 05:15 UTC (the retention-sweep shape verbatim —
  entitlement-gated, per-obligation isolation, degraded boot) records
  ONE deduped inbox notification per due-soon obligation (the
  once-per-event dedupe key `obligation-due-{no}-{nextDueAt}`) through
  the **'governance' NOTIFICATION CATEGORY** (migration **0191** — the
  ADDITIVE widening, the union 25 → 26 on both `notifications` +
  `notification_prefs` CHECK domains, the 0143/0155/0177 precedent
  verbatim, the writer's type widened in the SAME increment — the 0152
  lesson) + the obligation row's own `last_alert_at` stamp.

### THE ROUTES (ROUTE_PERMISSIONS 1,551 → 1,562, ELEVEN routes)

The authority four (`governance.authority`: the matrix read · the rule
create · the delegation set · THE EVALUATION) + the resolutions four
(`governance.resolutions`: the register read · the create · THE
APPEND-ONLY AMENDMENT act · the status ladder) + the contracts three
(`governance.contracts`: the register read with the due-within filter ·
the create · the status ladder). Every route feature-gated on
`governance.suite` (the 0187-seeded keys + flag, matrix §3.34).

### THE TYPED ERROR FAMILY (`v31-errors.ts`, ERROR_MODEL §4)

The not-founds (404, A7 parity — the rule, the resolution, the
obligation) · the outside-matrix rejection + the ladder refusals (409)
· the validation floors (422 — the shapes, the window, the ceiling, the
delegation's floors, the dates, the amendment text, the family, the
due/recurrence closed shape, the penalty pair).

## The DB spec — `v31-registers.db.spec.ts` (SIX arms over real PG16,
the chain 191 from zero, a dedicated per-run tenant — the W-129 lesson)

The matrix (the create floors + THE EVALUATION's four verdicts) · THE
TIME-BOXED DELEGATION (the delegatee resolves through the ACTIVE
delegation within the delegator's ceiling; the backdated EXPIRED
delegation never matches — the auto-expiring law) · **THE E-SIGNATURE
BINDING** (the covered axis + the signer's rule → PASS recorded with
the rule no; the role outside the matrix → the typed rejection with the
honest NOT_APPLICABLE/unstamped authority record for the refused
signer; the uncovered axis → NOT_APPLICABLE) · THE RESOLUTIONS (the
append-only amendments — the second entry ADDS, never rewrites; the
ladder's typed refusals; the dates floor) · THE OBLIGATIONS (the closed
shapes' refusals + the penalty pair + the ladder + **THE RENEWAL ALERT
SWEEP**: the 'governance' notification lands + last_alert_at stamped +
the re-run NEVER duplicates) · the tenant isolation (RLS + the A7
details across all three registers).

## The gates (this session, same head)

| Gate | Verdict | Log |
|---|---|---|
| v31-registers.db.spec (the wave's own suite) | 6/6 GREEN | `db-v31.log` |
| the governance/ folder (all nine suites) | 56/56 GREEN (9 files) | `db-v31.log` |
| isolation + flows + http + jobs + platform twin + THE GOLDEN CLOSE-CYCLE pair + the notifications folder (the sequential regression) | 2,562/2,562 GREEN (9 files) | `gates-w146.log` |
| drift CLI | 431 = 431 | `gates-w146.log` |
| docs:validate | 35/35 | `gates-w146.log` |
| typecheck (api) | 0 errors | `gates-w146.log` |
| lint (api) | 0 problems | `gates-w146.log` |
| api unit battery | 1,347/1,347 (107 files — the migrations manifest spec's head pin extended to 0191 in the SAME increment) | `gates-w146.log` |
| the route constants | ROUTE_PERMISSIONS 1,562 · SESSION_ROUTES 41 · PUBLIC_ROUTES 22 | `gates-w146.log` |

## The honest catches (self-caught, fixed in the same increment)

1. **THE EVALUATION'S DOCUMENT-TYPE CATCH**: the first spec run failed
   — `findEffectiveRules` matched the direct branch by ROLE ALONE
   (the document-type filter was missing from the SQL): a rule for
   (contract_signer × service_contract) leaked into every document-type
   evaluation for the role, and the delegation arm's verdict read
   `throughDelegation: false` (the direct match short-circuited it).
   Fixed: the direct branch requires `role_key AND document_type`.
   Caught by the spec's NOT_APPLICABLE + throughDelegation assertions —
   the law working as designed by its own test.
2. **THE DATE-PLUS-PARAM CAST CATCH**: the due-window read
   (`CURRENT_DATE + ${withinDays}`) failed with `operator is not
   unique: date + unknown` — PostgreSQL cannot infer the type of an
   untyped parameter against `date +`. Fixed: the explicit `::int`
   cast on both due-window reads.
3. **THE MANIFEST LAW CATCH**: the unit battery refused the new
   migration — the MIGRATIONS manifest list (`migrations.ts`) and the
   spec's head pin still carried 0190 as the last entry. Fixed: the
   manifest + the spec's head pin extended to 0191 in the SAME increment
   (the MIGRATION_STRATEGY §1 law's own letter — manifest ↔ journal ↔
   files never drift).

NOT production approval — تسليم لا قبول.
