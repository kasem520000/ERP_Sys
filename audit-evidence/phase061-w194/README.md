# PHASE-061 W-194 (T-02) — THE LOYALTY CORE + G-77 ATOMIC — the evidence envelope

The wave's own gates, every log same-session at this wave's head. The wave
delivers the loyalty core: the store (`pos/infrastructure/loyalty.store.ts` —
the programs/accounts/append-only-ledger CRUD + the G-77 fold + the
SELECT-FOR-UPDATE tail lock) · the service
(`pos/application/loyalty-service.ts` — the earn/redeem engine with the
source-document links, the PER_AMOUNT/PER_ITEM rules, the liability journals
through the standing PostingService seam) · the error family
(`pos/domain/loyalty-errors.ts` — the typed refusals registered in the error
filter in the SAME increment, the W-186 law) · the controller
(`pos/presentation/loyalty.controller.ts` — the NINE admin routes on the
0215-seeded pos.loyalty key, feature-gated pos.retail_suite) · the pos.module
wiring (LoyaltyService exported for the checkout hook) · ROUTE_PERMISSIONS
1,693 → 1,702 · **THE G-77 CANON ROW + NOTE 29** (JOURNAL_RULES — the ID_LEDGER
D-20 flip: implemented G 77 · INV 43 · BR 108, discharged ATOMIC with its
writer) · the identity-flows pin 454 → 459 · **THE G-77 GOLDEN SUITE**
(`__db__/pos/loyalty-core.db.spec.ts` — T1–T7 + S1).

## The logs (this session)

- `g77-golden-suite.log` — **8/8 GREEN**: T1 the register floors (the shape
  refusals, the A7 pair, the exactly-one-ACTIVE enrollment, the inactive
  refusal) · T2 THE EARN (the PER_AMOUNT rule 10/100 at rate 0.01 over
  250.00 → 20 points; the DR 5256 0.2000 · CR 2197 0.2000 pair through the
  purposes; the balance stamp + the 365-day expiry stamp) · T3 THE REDEEM (5
  points → the balanced pair; the equation 20 = 5 + 0 + 0 + 15) · T4 THE
  REDEMPTION BOUND (the over-redeem refuses typed, the balance never
  negative, zero residue on the refused UoW) · T5 THE GL SHADOW TIE (0.1500
  = 15 × 0.01 EXACTLY) · T6 THE ADJUST (the up rides EARN(ADMIN), the down
  burns via ADJUST — the equation 22 = 5 + 0 + 3 + 14; BOTH post their
  journals — the shadow stays tied) · T7 THE PER_ITEM RULE (Σ floor(line
  qty) × 5 over [3, 2.5] → 25; the SUSPENDED refusals both ways; the
  re-activation cycle) · S1 THE FAIL-CLOSED PURPOSE LAW (the unmapped
  purpose refuses INSIDE the UoW — zero residue at the ROLLBACK BOUNDARY;
  the re-mapped recovery posts; the FINAL EQUATION 42 = 6 + 0 + 3 + 33 and
  the GL 0.8300 = program A's 0.3300 + program I's 0.5000, both EXACTLY
  tied).
- `api-battery-w194.log` — the api unit battery 117 files · 1,471 GREEN (the
  standing count intact).
- `docs-validate-w194.log` — 35/35 (the G-77 canon row + note 29 validated).
- `id-ledger-w194.log` — **0 errors — implemented G 77 · INV 43 · BR 108**
  (the D-20 flip recorded at the ID_LEDGER §2 row; G-78 + INV-044 stay
  PHASE-061's, لا كتابة خارجها).
- `drift-w194.log` — 459 = 459 (unchanged this wave — the routes bind the
  0215-seeded keys).
- The identity-flows DB spec 21/21 GREEN (the 459 permission-count pin + the
  route × role loops over the NINE new routes).
- api typecheck GREEN · api lint GREEN (exit 0).

## THE HONEST CATCHES (each self-caught, repaired + re-proven in the same increment)

1. **THE UNBALANCED REDEEM JOURNAL** — the first draft's standalone
   redemption posted a LONE DEBIT leg (DR LOYALTY_POINTS_LIABILITY) and the
   posting engine refused it at its own balance check ("Σdebit must equal
   Σcredit, 0 tolerance") — the engine's own floor catching the design
   flaw. Repaired: the balanced pair DR LOYALTY_POINTS_LIABILITY · CR
   SALES_DISCOUNTS (the 0008 chart's 4120 — the retail loyalty redemption as
   the revenue-side discount, the standard treatment); the checkout
   integration (the gift-card wave) will ride the sale's OWN settlement
   journal instead (the ledgerRowOnly variant — zero double-count by
   construction, the disclosure at the service's own claim site).
2. **THE ADJUST FOLD SIGN** — the first draft counted BOTH adjust directions
   as burns (the ledger CHECK stores points > 0 and the fold subtracts the
   ADJUST axis unconditionally), so an UP-adjust silently BURNED points.
   Repaired with the honest ledger laws: an UP-adjust IS an EARN (source
   ADMIN — the earned axis counts it); a DOWN-adjust burns via the ADJUST
   axis; BOTH post their journals (up: the earn pair; down: the expense
   un-booking pair — the expiry sweep's own shape) so the GL shadow never
   breaks at a manual correction.
3. **THE SUSPENDED-ACCOUNT VISIBILITY** — the active-only account lookup
   silently rendered a SUSPENDED enrollment as not-enrolled (null) instead
   of the typed suspended refusal. Repaired: the any-status probe finds
   FIRST, refuses on the status SECOND.
4. **THE ROLLBACK BOUNDARY** — the fail-closed residual test caught its own
   first draft swallowing the rejection INSIDE the withTenant callback
   (vitest's rejects adapter resolves the callback → the transaction
   COMMITS → the row survives): the rejection now asserts at the withTenant
   BOUNDARY (the db.transaction rolls back, the residue is zero) — the test
   class disclosed for every later fail-closed arm this phase.
5. **THE PER-PROGRAM GL DECOMPOSITION** — the final shadow read 0.8300 not
   0.3300: the PER_ITEM program's own liability (25 points × 0.02) shares
   the tenant's single LOYALTY_POINTS_LIABILITY register — the tie holds
   PER PROGRAM, the account is the tenant-wide register (the honest reading
   recorded at the assertion).

## The wave's constants

ROUTE_PERMISSIONS 1,693 → 1,702 (the NINE loyalty admin routes) · the drift
459 = 459 unchanged · implemented G 76 → **G 77** (INV 43 · BR 108 unchanged)
· the golden suite 8/8 · the api battery 1,471 standing.
