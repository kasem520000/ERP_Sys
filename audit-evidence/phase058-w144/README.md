# PHASE-058 · W-144 (T-12) — THE SOD MATRIX · evidence envelope

Wave: W-144 (T-12, dated 2026-12-09). Register: CR-28/G-10 (Enterprise
Identity & Governance). The standing order honored — this step pushed at
its own completion.

## What shipped (the D-16 settled reading, implemented)

- **THE MATRIX** (beyond `SELF_APPROVAL_BLOCKED` — G-10's own register):
  role-pair rules (`role_a` × `role_b` — the seeded role-key shape,
  either ordering — the matrix is SYMMETRIC: a conflict is a conflict
  regardless of which side is granted first), the severity ladder
  (BLOCKING | WARNING — the BLOCKING rule refuses the grant typed, the
  WARNING rule renders but never blocks), the compensating-control
  notes, ONE RULE PER PAIR per tenant (either ordering; the incumbent's
  own number rides the refusal); the pair is IMMUTABLE on the PATCH (a
  different pair is a different rule).
- **THE EXCEPTION APPROVAL PATH**: the rule's own exceptions jsonb —
  each entry carries the approver (a real user id) + the reason
  (recorded, never a silent flag) + the strictly-FUTURE expiry (a
  lapsed-on-arrival exception is a fabricated approval and refuses
  typed); **AN EXPIRED EXCEPTION AUTO-LAPSES at evaluation** (the read
  never counts a lapsed entry — no cron, no mutation, the honest
  expiry).
- **THE EVALUATION AT ROLE-GRANT TIME** (the acceptance #7 law): the
  assignment act itself — the membership role change through the
  identity module's OWN exported api surface (`findMembershipById` ·
  `findRoleInTenant` · `updateMembershipRole` — the tenancy
  registration precedent; the cross-module table access law honored) —
  evaluates the transition pair (the member's incumbent role × the new
  role) against the ACTIVE matrix BEFORE the grant lands: a BLOCKING
  pair with no unexpired exception **REFUSES TYPED WITH THE READABLE
  EXPLANATION** (the rule's own name + both roles + the compensating
  control + the exception path's hint) and **THE BLOCK IS RECORDED**
  (the `sod.grant_blocked` audit event commits in its own UoW — the
  typed refusal renders after, the retention-blocked pattern verbatim);
  a WARNING pair lands with `sod.warning` recorded; an unexpired
  exception carries the grant (its approver + reason + expiry ride the
  `sod.granted` trail).
- **THE EXCEPTION NEVER WEAKENS THE SHIPPED §4 MATRIX ROWS**: the
  create≠approve≠post permission laws (AUTHORIZATION_MATRIX §4) are
  untouched — this register adds the organizational role-pair matrix,
  never a bypass of the shipped permission floors.
- **THE ROUTES** (ROUTE_PERMISSIONS 1,539 → 1,544, five routes, every
  one `governance.sod`-guarded + `governance.suite`-gated — the
  0187-seeded key + flag, matrix §3.34): the matrix read · the rule
  create (the pair floor) · the rule PATCH · THE EXCEPTION APPROVAL
  PATH · **THE ASSIGNMENT ACT** at the users-service seam.
- **THE TYPED ERROR FAMILY** (`sod-errors.ts`, ERROR_MODEL §4): the
  not-founds (404, A7 parity — the rule, the role, the assignment) ·
  the conflict block + the one-per-pair conflict (409) · the validation
  floors (422 — the pair, the shape, the severity, the exception's
  approver/reason/expiry).

## The DB spec — `sod.db.spec.ts` (FIVE arms over real PG16, the chain
190 from zero, a dedicated per-run tenant — the W-129 lesson)

The rule floors (the self-pair refusal + the shape + the symmetric
one-per-pair conflict) · **THE BLOCKING EVALUATION** (the purchasing
agent → payment approver transition refuses typed with the readable
explanation carrying the rule's name, both role keys, and the
compensating control; the `sod.grant_blocked` block RECORDED; the
membership's role UNCHANGED) · **THE EXCEPTION PATH + THE AUTO-LAPSE**
(the reason + future-expiry floors; the carried grant lands with the
exception's approver recorded in `sod.granted`; the backdated exception
never counts — the symmetric return transition refuses again) · **THE
WARNING evaluation + the matrix's own honesty** (the WARNING pair lands
with `sod.warning` recorded; the unruled pair lands silently — absent
rules never block) · the tenant isolation (RLS + the A7 details — the
foreign rule read and the foreign assignment).

## The gates (this session, same head)

| Gate | Verdict | Log |
|---|---|---|
| sod.db.spec (the wave's own suite) | 5/5 GREEN | `db-sod.log` |
| the governance/ folder (all seven suites) | 45/45 GREEN (7 files) | `db-sod.log` |
| isolation + flows + http + jobs + platform twin + THE GOLDEN CLOSE-CYCLE pair (the sequential regression) | 2,546/2,546 GREEN (7 files) | `gates-w144.log` |
| drift CLI | 431 = 431 | `gates-w144.log` |
| docs:validate | 35/35 | `gates-w144.log` |
| typecheck (api) | 0 errors | `gates-w144.log` |
| lint (api) | 0 problems | `gates-w144.log` |
| api unit battery | 1,347/1,347 (107 files) | `gates-w144.log` |
| the route constants | ROUTE_PERMISSIONS 1,544 · SESSION_ROUTES 41 · PUBLIC_ROUTES 22 | `gates-w144.log` |

No honest catches this wave — the suite landed green on its first run.

NOT production approval — تسليم لا قبول.
