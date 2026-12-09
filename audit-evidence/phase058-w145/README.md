# PHASE-058 · W-145 (T-13) — THE E-SIGNATURE LAW · evidence envelope

Wave: W-145 (T-13, dated 2026-12-09). Register: CR-28/UX-19+PP-28
(Enterprise Identity & Governance). The standing order honored — this
step pushed at its own completion.

## THE HONEST WORDING (binding on every surface this wave ships)

**Audit-grade e-signature — the document hash + the append-only
evidence trail + the audit-grade timestamps are the deliverable — NEVER
a licensed trust-service signature** (the phase doc §7's own
overstatement mitigation; the wording carries to the UI, GOVERNANCE.md,
and the completion report).

## What shipped (the D-17 settled reading, implemented)

- **THE REQUEST CREATE** (the `governance.signatures` register, UX-19/
  PP-28): the document axis (DOCUMENT | REPORT_SNAPSHOT — the
  polymorphic doc_ref), the SHA-256 document hash anchor (64 lowercase
  hex — the platform's own computation at the seam; the 0185 CHECK's
  shape floor at the service), the signer axis (**EXACTLY ONE** — the
  XOR floor: a platform user OR a partner contact, never both, never
  neither), **THE DERIVED SIGNER RESOLUTION** (the user through the
  identity module's own api surface with their ACTIVE membership
  verified — a memberless user refuses typed, the A7 detail; the
  partner contact through the DSR store's own read — the signer's name
  + email are DERIVED from the resolved row, never caller-fabricated),
  the expiry window, and **THE SENT EVIDENCE EVENT** (the append-only
  ledger's first entry — the request never exists without its
  evidence).
- **THE RE-VERIFICATION AT EVERY EVENT** (D-17's own letter): every
  signer hop (viewed · sign · decline) carries the document's CURRENT
  hash — the platform's re-computation at the seam; a MATCH records
  `hash_verified` true and the hop lands; **A DRIFT records the
  INVALIDATED evidence event (hash_verified false) + the INVALIDATED
  terminal — THE VISIBLE INVALIDATION** (the honest banner, never a
  silent pass) — and the typed refusal (`SIGNATURE_HASH_DRIFT`, 409)
  renders AFTER the recorded drift's own committed UoW (the
  retention-blocked pattern verbatim — the recorded evidence survives
  it).
- **THE STATUS LADDER**: SENT → VIEWED → SIGNED | DECLINED (completed_at
  stamped at the terminals); the terminals EXPIRED (the lazy expiry
  check at every hop — the honest end recorded, the typed refusal
  rendered after — plus THE DAILY EXPIRY SWEEP at 04:15 UTC, the
  retention-sweep shape verbatim) and INVALIDATED (the drift) are the
  register's own acts; every illegal move refuses typed.
- **THE SIGNING-AUTHORITY RECORD**: the `authority_outcome` column
  records the L1-13 matrix check at signature time (D-18 binds the real
  matrix at W-146 — this wave records the honest `NOT_APPLICABLE`, the
  seam shipped and the matrix's own wave named).
- **THE APPEND-ONLY LEDGER**: `signature_events` carries INSERT +
  SELECT only — the store has NO update/delete functions (the 0185
  grants' own law, the 055 webhook-deliveries class verbatim; the spec
  proves the grant table carries no UPDATE/DELETE for `erp_app`).
- **THE VISIBLE VERIFICATION READ** (`GET :id/verify`): the stored hash
  vs the current hash, the match verdict, no state change — the honest
  banner's backend.
- **THE ROUTES** (ROUTE_PERMISSIONS 1,544 → 1,551, seven routes, every
  one `governance.signatures`-guarded + `governance.suite`-gated — the
  0187-seeded key + flag, matrix §3.34): the register read · the
  request read + THE EVIDENCE LEDGER · the create · THE VIEWED HOP ·
  THE SIGNATURE · THE DECLINED TERMINAL · THE VERIFICATION READ.
- **THE TYPED ERROR FAMILY** (`signature-errors.ts`, ERROR_MODEL §4):
  the not-founds (404, A7 parity — the request, the signer) · the
  drift block + the expiry refusal + the ladder refusals (409) · the
  validation floors (422 — the hash shape, the doc axis, the signer XOR
  floor).

## The DB spec — `signature.db.spec.ts` (FIVE arms over real PG16, the
chain 190 from zero, a dedicated per-run tenant — the W-129 lesson)

The create + the SENT event (the derived resolutions — the USER signer's
name/email from the membership-verified user, the PARTNER_CONTACT
signer from the DSR-store contact read; the XOR floor; the
memberless-user A7 refusal) · **THE FULL SIGN FLOW** (SENT → VIEWED →
SIGNED with `hash_verified` true on every hop, the IP/UA evidence, the
completed_at stamp, the authority record NOT_APPLICABLE, the terminal's
own floor) · **THE VISIBLE INVALIDATION** (the mutated document refuses
the sign typed; the INVALIDATED evidence event with `hash_verified`
false + the terminal recorded — the recorded evidence SURVIVED the
refusal; the signature NEVER lands on a drifted document; the verify
read's match/mismatch verdicts) · **THE EXPIRY** (the lazy check
records the terminal + refuses typed; the sweep marks the overdue rows;
the append-only discipline's structural grant proof) · the tenant
isolation (RLS + the A7 details — the foreign read and the foreign
create's signer resolution).

## The gates (this session, same head)

| Gate | Verdict | Log |
|---|---|---|
| signature.db.spec (the wave's own suite) | 5/5 GREEN | `db-signature.log` |
| the governance/ folder (all eight suites) | 50/50 GREEN (8 files) | `db-signature.log` |
| isolation + flows + http + jobs + platform twin + THE GOLDEN CLOSE-CYCLE pair (the sequential regression) | 2,546/2,546 GREEN (7 files) | `gates-w145.log` |
| drift CLI | 431 = 431 | `gates-w145.log` |
| docs:validate | 35/35 | `gates-w145.log` |
| typecheck (api) | 0 errors | `gates-w145.log` |
| lint (api) | 0 problems | `gates-w145.log` |
| api unit battery | 1,347/1,347 (107 files) | `gates-w145.log` |
| the route constants | ROUTE_PERMISSIONS 1,551 · SESSION_ROUTES 41 · PUBLIC_ROUTES 22 | `gates-w145.log` |

## The honest catches (self-caught, fixed in the same increment)

1. **THE ALREADY-EXPIRED FIXTURE CATCH**: the first expiry arm created
   the request with a PAST expires_at — the 0185 CHECK
   (`ck_signature_requests_expiry_shape`, `expires_at > created_at`)
   refused it at the DB seam: **the law working as designed** (a request
   can never be created already-expired). Fixed: the fixture creates a
   valid short window and backdates the pair through the superuser
   data-repair path (the honest fixture; the CHECK's own shape
   disclosed here).
2. **THE FIXTURE-ORDER CATCH**: the beforeAll inserted the signer's
   membership BEFORE the tenant role existed — the membership's
   role_id subquery resolved NULL (the not-null constraint refused the
   row). Fixed: the role lands first (the registration precedent's own
   order).

NOT production approval — تسليم لا قبول.
