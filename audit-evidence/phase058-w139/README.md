# PHASE-058 · W-139 (T-07) — THE SESSION CENTER + THE FIELD-LEVEL AUDIT SURFACES · evidence envelope

Wave: W-139 (T-07, dated 2026-12-09). Register: CR-28/G-19/G-09 (Enterprise
Identity & Governance). The standing order honored — this step pushed at
its own completion.

## What shipped (the D-09/D-10 settled readings, implemented)

- **THE SESSION CENTER'S SELF PLANE** (D-09 — the notifications
  self-plane pattern, SESSION_ROUTES 39 → 41): GET
  /api/v1/identity/sessions — the user's OWN active-session list (device
  · last-seen · ip — the sessions store's existing columns; the
  never-guessable token hash deliberately NEVER renders; the current
  session marked) + DELETE /api/v1/identity/sessions/:id — the OWN
  revoke: THE OWNERSHIP FLOOR at the service (`revokeOwnSession` — a
  foreign id renders the SAME typed not-found, the A7 discipline: never
  an existence oracle on another user's session); the revocation is
  audited (the same session.revoked register); a revoked session's
  token fails at the next check (the shipped session middleware
  unchanged).
- **THE ADMIN LIST'S IDENTITY RENDER** (D-09): the tenant's active
  sessions now carry the user's identity (whose session it is) — the
  email + the full name ride the JOIN; the never-guessable token hash
  deliberately NEVER renders (the controller's render omits it — the
  shipped raw-row envelope's display-discipline fix, disclosed).
- **THE FIELD-LEVEL HISTORY SURFACE** (D-10 — G-09's own law: "read
  surface over shipped infrastructure, no new ledger"): GET
  /api/v1/audit/records/:entityType/:entityId/history (audit.view,
  ROUTE_PERMISSIONS 1,494 → 1,495) — the per-record read rendering
  audit_events VERBATIM (the append-only ledger's own rows, before/after
  payloads included, newest last, RLS-confined by the ledger's own
  policies) + THE PER-FIELD PROJECTION where the payload records it
  (the changed keys' honest diff — rows without both object payloads
  render NO projection, never a fabricated one).
- **THE SERVICE FLOOR** (D-09): `SessionService.listForUser` filters
  to the ACTIVE sessions (revoked + expired never render — the
  security profile's own honest list); `UsersService.revokeOwnSession`
  with the ownership floor + the audited terminal.
- **THE DB SPEC** — `session-center.db.spec.ts` (FIVE arms over real
  PG16, the chain 190 from zero): the own-session list (the user's own
  ACTIVE rows only; a foreign session never renders; a revoked session
  never renders) · the OWN revoke (audited; the token fails at the next
  check; the A7 parity on a foreign id + the unknown id — one shape,
  no oracle) · the admin list's identity render (the email + the full
  name ride the rows) · the per-record ledger read (three verbatim
  rows, the payloads as recorded, tenant B never renders tenant A's
  record — RLS) · the per-field projection (the changed keys only; NO
  projection without both object payloads — never a fabricated one).

## The gates (this session, same head)

| Gate | Verdict | Log |
|---|---|---|
| session-center.db.spec (the wave's own suite) | 5/5 GREEN | `db-session-center.log` |
| the identity/ folder + mfa-policy + offboarding (the 058 family + the consumers) | 80/80 GREEN | `db-session-center.log` |
| isolation + identity-flows + identity-http + jobs (regression — the W-133 A1–A10 battery) | 2,517/2,517 GREEN | `db-session-center.log` |
| drift CLI | 431 = 431 | `gates-w139.log` |
| docs:validate | 35/35 | `gates-w139.log` |
| typecheck (api) | 0 errors | `gates-w139.log` |
| lint (api) | 0 problems | `gates-w139.log` |
| api unit battery | 1,347/1,347 GREEN (107 files) | `gates-w139.log` |

## The honest catches (self-caught, fixed in the same increment, disclosed)

1. **The raw-list catch**: `SessionService.listForUser` returned the raw
   store rows (revoked + expired included) — the controller's inline
   filter was the only floor. Fixed at the SERVICE (the active-only
   filter is the list's own honest shape), proven by the spec's revoked
   row never rendering.
2. **The spec's ambient-context catch**: the audit-bearing service calls
   refused outside an ambient tenant scope (the fail-closed law) — the
   spec wraps them in withTenant (the HTTP interceptor's own scope in
   production).
3. **The role-seeding catch**: the (tenant, key) unique refused the
   spec's second loop iteration — the role is created ONCE outside the
   loop, with the run-scoped key (the cross-spec hygiene law).

NOT production approval — تسليم لا قبول.
