# PHASE-061 W-195 (T-03) — THE LOYALTY SWEEP + TIERS — the evidence envelope

The wave's own gates, every log same-session at this wave's head. The wave
delivers the loyalty expiry sweep + the tier engine (the master plan's W-195
row; the acceptance #1's sweep clause): the store extensions
(`pos/infrastructure/loyalty.store.ts` — `databaseToday` the DB-clock read +
`listExpiringAccountIds` the workset scan + `listAccountLedgerAsc` the walk
input + `partnerSummaryRows` the tier-display read) · the tier engine
(`pos/application/loyalty-service.ts` — `deriveTier`/`nextTier` the PURE
ladder re-read at every earn, the flip stamp: the `pos.loyalty_tier_flipped`
audit pair + the deduped `crm` inbox row, `partnerSummary` the display read) ·
THE SWEEP (`pos/application/loyalty-expiry-sweep-service.ts` — the FIFO walk
pure function, the EXPIRE rows with the lot trace + the batch stamp, the
expiry journals DR 2197 · CR 5256 at the lot's own pro-rata valuation, the
batch seal, the per-account notice) · the pg-boss job
(`pos/infrastructure/loyalty-expiry.job.ts` — `pos.loyalty-expiry-sweep`
cron 03:05, the notes-calendar registration shape, plain-callable body) · the
PosModule wiring (OnModuleInit registration, NotificationsModule for the
inbox legs) · the customer tier display route
(`GET /api/v1/pos/loyalty/partners/:partnerId/summary` — the module-boundary
law disclosed at the controller: pos owns the loyalty registers and partners
→ pos is a banned cycle) · ROUTE_PERMISSIONS 1,702 → 1,703 · THE
pos.loyalty-activity REPORT CONTRACT (the pos-queries reads + the contract +
the registry 154 → 155 ALL PIN SITES TOGETHER — 14 files; the §13 window
60 → 61 + the pos data phase 16 → 61 declared in the same increment) ·
REPORT_CATALOG's row + header · **THE GOLDEN SUITE**
(`__db__/pos/loyalty-sweep-tiers.db.spec.ts` — T8–T13, 6/6 GREEN).

## The logs (this session)

- `loyalty-sweep-suite.log` — **6/6 GREEN**: T8 THE EXPIRY SWEEP (G-77 #3 —
  the plan's own mixed fixture earn → redeem → earn → the sweep: EXACTLY ONE
  EXPIRE row for the remaining 15 of the first lot's 20 — the source_id lot
  trace + the batch stamp + the 0.1500 pro-rata valuation + the expires_on
  evidence; the fold 50 = 5 + 15 + 0 + 30; the journal DR 2197 0.1500 · CR
  5256 0.1500; THE GL SHADOW 0.3000 = 30 × 0.01 EXACTLY; the batch seal's
  audit row; the per-account notice's deduped crm row) · T9 THE IDEMPOTENT
  RE-RUN (the re-sweep one day later posts NOTHING — zero rows, zero
  journals, the balance stamp + the GL untouched; then the sweep past the
  SECOND lot's expiry burns it whole — 30 points, the fold 50 = 5 + 15 +
  30 + 0, the GL 0.0000: every point earned, spent, or un-booked) · T10 THE
  FIFO ALGEBRA (a later-inserted lot that expires EARLIER; the redemption
  after both policy expiries consumes the SOONEST-DYING lot first — the
  walk posts EXACTLY ONE EXPIRE row for the true remainder, never two; the
  pure re-walk over the settled corpus derives []) · T11 THE TIER EVALUATION
  (Silver at the exact threshold 50 on the first earn — the audit pair from
  null → Silver + the deduped inbox; the re-earn under the same tier NEVER
  re-fires; Gold at 150 — the second pair with fromTier Silver; the redeem
  never de-tiers) · T12 THE CUSTOMER TIER DISPLAY (the partner summary: the
  DERIVED Gold tier + nextTier null + the lifetime/outstanding folds; the
  untiered program derives the honest null; the unknown partner derives the
  honest EMPTY list) · T13 THE pos.loyalty-activity REPORT (the contract
  renders SUCCEEDED through the RunService; the `pos-loyalty-g77`
  block-on-fail assertion PASSES — the fold's outstanding vs the tail
  balance_after stamp, the two INDEPENDENT derivations; the per-day flows
  tie to the source SQL EXACTLY — points by kind + the enrollments; the
  live probe agrees: zero violations, foldSide === stampSide).
- `golden-identity-flows.log` — the W-194 G-77 golden suite **8/8 GREEN**
  re-proven at this wave's head (the widened LoyaltyService constructor —
  the inbox third param; the empty W-194 tier ladders fire no flip, the
  suite's own letter stands) + the identity-flows suite **21/21 GREEN**
  (the 459 permission-count pin + the route × role loops over the TENTH
  loyalty route — the owner grants pos.loyalty, the viewer does not).
- `api-battery-w195.log` — the api unit battery 117 files · 1,471 GREEN
  (the standing count intact; the report-count pins read 155 at every
  unit-battery site — reporting-unit ×2 · consolidation-contracts ×2 ·
  report-pack-wiring ×1).
- `typecheck-w195.log` — exit 0.
- `lint-w195.log` — exit 0.
- `docs-validate-w195.log` — 35/35 (REPORT_CATALOG's new row + header
  validated).
- `id-ledger-w195.log` — **0 errors — implemented G 77 · INV 43 · BR 108**
  (G-78 + INV-044 stay PHASE-061's, لا كتابة خارجها).
- `drift-w195.log` — 459 = 459 (unchanged this wave — the display route
  binds the 0215-seeded pos.loyalty key).
- `i18n-w195.log` — ar/en 10,208 = 10,208 at 100% parity (no web keys this
  wave — the screens land at W-203; unchanged, verified).

## THE HONEST CATCHES (each self-caught, repaired + re-proven in the same increment)

1. **THE NEWEST-FIRST WALK (the pure function's own order contract)** — the
   first draft trusted the caller's row order; the spec's re-walk probe fed
   it the account-ledger drill read (NEWEST-first) and the walk settled the
   EXPIRE row before its lot existed — the rows processed against an empty
   lot set burned nothing (the re-walk returned TWO phantom lots where the
   sweep had correctly burned one). Repaired: the walk now sorts the rows by
   (created_at, id) ITSELF — the balance_after stamps' own order — and the
   order-independence is the function's own law, disclosed at its doc
   comment; T10's pure re-walk probe re-proven GREEN.
2. **THE T11 ARITHMETIC** — the first draft's fixture earned "25 points"
   from a 250.00 sale, but the PER_AMOUNT rule derives floor(250/100) × 10
   = 20 (the engine's own floor — the whole-points law); the tier thresholds
   never fired and the honest test failed at its own first expectation.
   Repaired: the fixture earns 50/20/80 points from 500.00/200.00/800.00
   nets — the first earn lands EXACTLY on the Silver threshold (the
   boundary case the wrong arithmetic accidentally surfaced).
3. **THE REPORT'S GROUP-BY SHAPE** — two SQL slips the first DB run caught:
   the enrollments fold needed `MAX(enr.n)` under the FULL JOIN's group key
   (PostgreSQL refused `enr.n` ungrouped), and the tie's stamp side
   referenced the aliased column by its raw name (`t.balance_after` where
   the subquery exposes `t."balanceAfter"`). Both repaired + the full suite
   re-proven 6/6.
4. **THE SUPERSEDED HANDOFF HOOK (withdrawn, disclosed)** — the W-194
   `listUnexpiredEarns` scan listed EARN rows with their FULL points — it
   could never know a lot's remaining points after FIFO consumption or a
   prior partial expire; the walk-based reads replace it and the superseded
   hook is REMOVED this increment (never left as dead code).
5. **THE pnpm PATH (environmental, disclosed)** — the DB suite's embedded
   PostgreSQL booted but the migration step failed (`drizzle-kit migrate
   exit null`) because pnpm is not on this session's PATH; activated via
   corepack (the packageManager pin pnpm@9.15.9 honored) and every gate
   re-run in that shape — the logs above are all from the repaired
   environment.

## The standing order honored

This step pushed at its own completion (the standing order
«عند الانتهاء من أي خطوة ادفعها إلى المستودع»). NOT production approval —
تسليم لا قبول.

NEXT (W-196 — T-04): THE GIFT CARDS — the card register + the
issue/top-up/redeem/expire ledger + the POS tender integration (the G-02
split extension, D-05) + **INV-044 ATOMIC** (the three-floor suite: the
online bound · the offline in-bounds · the offline over-spend
AUTO-REVERSAL).
