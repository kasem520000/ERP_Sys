# PHASE-058 · W-141 (T-09) — THE CONSENT REGISTER + THE 041 SUPPRESSION HOOK · evidence envelope

Wave: W-141 (T-09, dated 2026-12-09). Register: CR-28/G-02 (Enterprise
Identity & Governance). The standing order honored — this step pushed at
its own completion.

## What shipped (the D-12 settled reading, implemented)

- **THE CONSENT REGISTER** (`consent_records` — 0183's own table, the
  W-133 foundation; the store is its ONLY writer, grants carry
  SELECT/INSERT/UPDATE — NO delete, the law is structural): the
  marketing-consent matrix per partner contact (the purpose × channel
  axes — the closed 041 channel set EMAIL | WHATSAPP | SMS).
- **THE GRANT — the idempotent UPSERT** (the 0183 law: the (tenant,
  contact, purpose, channel) row REPLACES its own record — a re-grant
  refreshes granted_at + clears the withdrawal; the row is the CURRENT
  state, the append-only audit ledger is the history): the evidence
  source REQUIRED at the grant (the GDPR Article 7(1) demonstrability
  law — "demonstrably informed consent"; an unevidenced grant never
  ships) · the purpose shape floor (the lowercase snake_case
  vocabulary) · the closed channel axis · the A7 contact floor (a
  foreign tenant's contact never resolves — one typed shape with the
  unknown id, no oracle).
- **THE WITHDRAWAL — the frozen evidence**: withdrawn_at stamps the row
  (never a delete); idempotent on an already-withdrawn row (the second
  withdrawal never re-stamps); audited exactly once
  (`consent.withdrawn` — the ledger is the evidence trail; the register
  read renders the granted/withdrawn timestamps + the evidence source
  verbatim).
- **THE 041 SUPPRESSION HOOK (D-12 — the ADDITIVE filter class of the
  W-121 channel-declaration law, binding)**: the outbox's enqueue seam
  gains the optional `consentPurpose` declaration + the registered
  consent probe (the GovernanceModule's onModuleInit wiring — the
  identity module's senders pattern; the `registerSourceHandler`
  wiring class). A send fires only when BOTH the consent matrix enables
  it AND the existing declarations hold:
  - a WITHDRAWN (purpose, channel) row for the recipient's contact →
    the typed refusal `CONSENT_WITHDRAWN` (409) — never a silent drop;
    the caller reports the suppression;
  - a granted or ABSENT row → the send fires (absent consent rows
    NEVER widen an existing behavior — the register's only power over
    the standing 041 send behavior is the explicit withdrawal);
  - an UNDECLARED purpose → NO check ever runs (transactional + legal
    sends — dunning, payment links, carrier milestones, digests — are
    never suppressed by a marketing withdrawal: the GDPR's own
    transactional carve-out, expressed as the caller's declaration);
  - the probe resolves the partner's contact BY THE RECIPIENT ADDRESS
    (the email case-insensitively for EMAIL; the phone for
    WHATSAPP/SMS) — a different partner's contact never resolves, the
    channel axis is honored (a withdrawn EMAIL consent never suppresses
    a WHATSAPP send).
- **THE ROUTES** (ROUTE_PERMISSIONS 1,506 → 1,510, four routes, every
  one `governance.consent`-guarded + `governance.suite`-gated — the
  0187-seeded key + flag, matrix §3.34): the register read · THE GRANT
  (the idempotent upsert) · THE WITHDRAWAL (the frozen evidence) · the
  contact's own matrix read (the A7 floor). The suppression itself is
  NOT a route — it is the 041 outbox's enqueue hook.
- **THE TYPED ERROR FAMILY** (`consent-errors.ts`, ERROR_MODEL §4): the
  not-founds (404, A7 parity — the register's row + the grant's contact
  floor), the suppression refusal (409 — the ADDITIVE law's own refusal
  carrier), the validation floors (422 — the purpose shape, the channel
  axis, the GDPR demonstrability evidence).
- **THE DB SPEC** — `consent.db.spec.ts` (SEVEN arms over real PG16,
  the chain 190 from zero, a dedicated per-run tenant — the W-129
  lesson): the idempotent upsert (the re-grant replaces its own record;
  both grants audited) · the floors (the purpose shape + the channel
  axis + the evidence + the A7 pair) · the matrix read (the purpose ×
  channel rows; the unknown contact's typed refusal) · the withdrawal
  (idempotent + audited once + the row survives + the re-grant clears
  then the restore) · THE HOOK (the withdrawn cell suppresses the
  declared send; granted + absent fire; the channel axis; the
  cross-partner probe never resolves) · the undeclared purpose (the
  standing behavior — transactional sends unsuppressed) · the tenant
  isolation (RLS + the A7 detail).

## The gates (this session, same head)

| Gate | Verdict | Log |
|---|---|---|
| consent.db.spec (the wave's own suite) | 7/7 GREEN | `db-consent.log` |
| the communication/ + governance/ + identity/ folders + mfa-policy + offboarding (the 041-outbox consumer family + the 058 family) | 126/126 GREEN (16 files) | `db-consent.log` |
| isolation + flows + http + jobs + the six outbox consumers (regression) | 2,586/2,586 GREEN (11 files) | `db-consent.log` |
| drift CLI | 431 = 431 | `gates-w141.log` |
| docs:validate | 35/35 | `gates-w141.log` |
| typecheck (api) | 0 errors | `gates-w141.log` |
| lint (api) | 0 problems | `gates-w141.log` |
| api unit battery | 1,347/1,347 (107 files) | `gates-w141.log` |

## The honest catches (self-caught, fixed in the same increment)

1. **THE UNTYPED-NULL PARAM CATCH**: the consent list's first run died
   with `could not determine data type of parameter $1` — the
   `($1 IS NULL OR …)` filter shape (the outbox list's own legacy
   pattern) gives PG no type to infer when the filter is bound. Fixed
   with the conditional-fragment shape (a `TRUE` clause per absent
   filter — the dsr.store's `listRequests` class, never an untyped
   null param). Caught by the wave's own first spec run, fixed in the
   same increment.

## The design's hard calls (disclosed)

- The hook's trigger is the CALLER'S DECLARED purpose (the
  `consentPurpose` field): transactional + legal sends carry no
  declaration and are never suppressed — the GDPR's own carve-out. No
  standing caller declares a purpose yet (the marketing module is a
  future plane); the hook is exercised by the spec + the wiring is
  production-live (any caller that declares gets the check).
- The re-grant REPLACES the row (the current state) — the withdrawal
  evidence rides the append-only audit ledger (`consent.granted` /
  `consent.withdrawn`), never a second row (the unique's own law, the
  0183 comment's own letter: "the idempotent upsert REPLACES its own
  record").

NOT production approval — تسليم لا قبول.
