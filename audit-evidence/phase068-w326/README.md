# PHASE-068 W-326 — CUSTOMER STANDING ORDERS (T-08, CR-44)

The eighth 068 writer wave (the master plan's W-326 row over the W-319
0268 §3 register, at the parent head `6fc93034` — W-325): the customer
standing-order register generating sales orders per period, with the
release discipline mirroring `blanket_orders` (max-commitment caps,
over-release typed rejection), idempotent per period key, + the API
family. This envelope holds the wave's own gates log (`gates-w326.log` —
every number from a live same-session run at the delivered tree).

## The delivered flow (bound to the standing machinery + the master plan — disclosed)

**THE REGISTER (the master plan's W-326 row + the spec §2.6's own
letter)** — a standing order is customer + the order template lines +
cycle + validity window + **the max-commitment cap** + `price_locked` +
currency (the `standing_orders` register's own 0268 §3 vocabulary). The
lines payload is **THE SAME LINE SHAPE THE ORDER AUTHORING CONSUMES**
(`SalesOrderService.create`'s `OrderLineInput` — the sales order's
item-only line; a null unit price rides the standard price ladder at
generation, only when the register is not price-locked — a price-locked
order carries its price on EVERY line, the blanket price-lock's own
law). The status ladder DRAFT → ACTIVE ⇄ PAUSED → CLOSED/RETIRED (the
terminals UPDATEs, never deletes — D-03; the sweep scans ACTIVE; pause
stops FUTURE releases, never the released commitment; **the CLOSED
terminal is the blanket close mirror** — only an ACTIVE order closes).
The standing number `STO-{YYYY}-{SEQ:6}` through the numbering reserve
(the blanket `BLK-` mirror's own act). The next-release cursor through
**THE HOUSE CALENDAR LAW — the W-325 `recurring-cycle` domain REUSED,
never duplicated** (`periodKeyOfCycle` + `nextRunOfCycle` +
`recurringIsoDateFloor` + `requireCycle` imported and delegated to; the
standing family wraps only the ERROR CONTRACT at its own boundary —
`requireStandingCycle` + `standingIsoDateFloor` — the law itself is the
sibling's, the unit battery's cycle-key-alignment arm proves the keys
align across all five cycles).

**THE RELEASE LEDGER IS THE REGISTER ITSELF (the schema's own binding —
disclosed)** — migration 0268 §3's own comment: «the release ledger
itself NOT a new register — the generated sales orders ARE the
releases» (the fences §8 no-second-registers law; D-02: no eighth
register). There is **no runs table and no source column on
`sales_orders`** — the idempotency binding is the register's own
`released_amount` accumulator + `last_release_period_key` cursor +
`next_release_date`, and the generated orders link back through the
release verdicts (the order id + the `STO-`-labeled note carried on the
order itself at generation; the commitment-cap board reads the
register's own arithmetic — released + the remaining headroom).

**THE EXACTLY-ONCE LAW PER PERIOD KEY (D-06 on the register's own
binding)**:
- **THE SEQUENTIAL REPLAY A GRACEFUL SKIPPED** — the period-key replay
  scan precedes every other floor (a period whose key equals the
  register's `last_release_period_key` already carries its release —
  the verdict names the released commitment, never a duplicate order),
  and the sweep's standing-cursor arm (the SQL `CASE` mirror of the
  cycle period key) keeps a replayed sweep surfacing it — never the
  silent empty sweep (the W-324 already-generated lesson on the
  register's own cursor binding);
- **THE CONCURRENT DOUBLE-FIRE THE GUARDED-CLAIM SKIP** — **the
  `releaseBlanketCommitment` race-floor MIRRORED on the register's own
  row** (the fences §8 law: the blanket release discipline mirrored,
  never re-invented): the release claim is ONE conditional UPDATE
  advancing the accumulator + the cursor + the period stamp together,
  guarded by the ACTIVE status, the expected cursor, the period-key
  distinctness, and the remaining commitment (`released_amount + amount
  <= max_commitment_amount`) — the loser's claim matches NOTHING, the
  per-period SAVEPOINT discards exactly its own draft, the graceful
  skip recorded in the run result, zero order residue.

**THE RELEASE DISCIPLINE (the `blanket_orders` mirror — the spec
§6.6's own acceptance)**: before generating, the cap check —
released + the new order's amount ≤ max, else **THE TYPED OVER-RELEASE
REJECTION with the remaining headroom** (`STANDING_ORDER_OVER_RELEASE`
— the `BlanketOverReleaseError` mirror's own message shape: «release of
X exceeds the remaining commitment of standing order Y: released Z +
requested > max M (remaining W)»; the cap NEVER silently truncates an
order). The early pure check (`standingReleaseCheck` — the
`blanketReleaseCheck` mirror, statement for statement) runs whenever
the template's prices are explicit (the price-locked register's primary
shape — BEFORE any document); the guarded claim's own cap predicate is
ALWAYS the authoritative floor (a raced or ladder-resolved amount
refused there with the standing row's own figures, the draft discarded
with the savepoint). **The failure honesty law**: a failed release
(the standard path's own typed refusal) records the failure in the run
result and leaves the cursor IN PLACE — the period retries on the next
run (no FAILED ledger row exists to consume the period's slot; the
register's cursor never silently skips a period) — disclosed as the
W-325 divergence (W-325's runs ledger records FAILED rows + advances
the cursor; standing orders have no ledger — the retry-not-skip shape
is the honest fit for the register-only binding).

**THE ORDERS THROUGH THE STANDARD AUTHORING CHAIN (the D-04 monopoly
respected at the document layer)** — every generated order rides the
ordinary `SalesOrderService.create` (the tenant's MAIN branch + first
active STANDARD warehouse, the acting actor, `reserve: false` — the
blanket release precedent): every validation (the customer floor, the
sellable-item floor, the price ladder, the BR-008 net arithmetic)
re-runs — the generated document is a FRESH DRAFT that then follows
the normal submit/approve/issue chain (the official `SOR-` number
mints at issue, BR-029; the SoD floor intact — the approval rides a
different user than the release actor). **ZERO direct order INSERTs in
the family** (the store's only writes are the register's own row).

**THE TEN ROUTES on sales.standing-orders.manage** (+ the 0270-seeded
family flag `sales.recurring_billing` — the recurring-commerce
family's closed-catalog flag, the keys CONSUMED never re-registered,
the drift 512 stays): POST /api/v1/sales/standing-orders — **THE
AUTHORING ACT** · GET /standing-orders — **THE REGISTER BOARD** (the
status + customer filters) · GET /standing-orders/:id — **THE
STANDING-ORDER READ** (the register row + the commitment fold: the
released + the remaining headroom) · POST /:id/activate — **THE DRAFT
→ ACTIVE GATE** · POST /:id/pause — **THE PAUSE (the suspend act)** ·
POST /:id/resume · POST /:id/close — **THE CLOSED TERMINAL (the expire
act — the blanket close mirror)** · POST /:id/retire — **THE RETIRED
TERMINAL** (D-03) · POST /:id/release — **THE SINGLE-ORDER RELEASE
RUN** (the catch-up; the over-release the typed rejection) · POST
/api/v1/sales/standing-order-releases — **THE TENANT SWEEP** (one
order's over-release refusal never aborts the sweep — the headroom
lands on that order's verdict board). The typed taxonomy rides the
standing error filter: `STANDING_ORDER_INPUT_INVALID` (422) ·
`STANDING_ORDER_NOT_FOUND` (404, the A7 parity class) ·
`STANDING_ORDER_STATUS_INVALID` (409) ·
`STANDING_ORDER_WINDOW_EXPIRED` (409, the blanket expiry mirror) ·
`STANDING_ORDER_OVER_RELEASE` (409 — the blanket sibling family has NO
explicit filter row [it falls to the 422 default]; this mirror
registers the cap-state conflict class explicitly on the
`GrantReleaseCompleteError` 409 house precedent — disclosed).

**ROUTE_PERMISSIONS 2,004 → 2,014** (+10 with the dated note
[2026-12-21] at the rows). The standing pin sites re-anchored in the
SAME increment: **the TWENTY-FIVE re-anchored files** (the sixteen ifrs
family specs + jofotara + the W-320/W-321/W-322 accounting specs +
prepaid-routing + deferral-routing + the W-324 accrual-auto-reversal
spec + the W-325 recurring-invoices spec) — ALL to `2_014` with the
dated note prepended; this wave's own spec carries the twenty-sixth pin
(26 files at `toHaveLength(2_014)`, zero stragglers — no 2_004 pin
anywhere).

## The gates (parsed verdicts — `gates-w326.log`, every number the live CLI output)

- THE NEW UNIT SPEC: 1 file, **20 tests GREEN** (standing-orders.spec —
  the pure template domain [the release-cap guard's headroom
  arithmetic + the line payload floor with the price-lock law + the
  commitment arithmetic mirrored from the standard net law + THE
  CYCLE-KEY ALIGNMENT: the reused recurring-cycle law proven across
  all five cycles] + the authoring act [the STO- numbering reserve +
  the customer through the standing validation] + the authoring
  floors + the ladder [activate/pause/resume/close/retire + the typed
  refusals] + the boards' remaining fold + the generation core [the
  standard authoring call with the template's lines + the guarded
  claim with the ACTUAL order total · the catch-up · the idempotent
  replay's graceful skip · the concurrent double-fire's savepoint
  skip · the raced cap's typed rejection · the over-release pre-check
  BEFORE any document · the FAILED release with the cursor staying ·
  the window expiry] + the sweep [the totals fold + the replay surface
  + the over-release refusal board with the branch/warehouse floors]
  + the route registration & the count pin).
- THE NEW DB SPEC (the embedded-PG battery): **3 tests GREEN at the
  final tree state** (standing-orders.db.spec over real PostgreSQL 16
  — the generation run end-to-end [register → activate → the release
  run → the DRAFT order through the standard chain with the SOR- at
  the chain's own issue + the accumulator + the cursor + the catch-up
  sweep] + the replay + the rewound-cursor double-fire's graceful skip
  naming the released commitment [zero residue] + the caps + the
  ladder [the within-cap release + the over-release typed rejection
  with the headroom + the sweep's refusal board + the suspended/
  closed/expired orders never generating]).
- THE COLOCATED FAMILY GREEN: **8 files / 117 tests** (the sales
  family sweep: standing-orders + the re-anchored recurring-invoices
  + deferral-routing + dunning-ladder + portal-session + rma-bounding
  + prepaid-routing + jofotara).
- THE ACCOUNTING PIN FAMILY GREEN at 2,014: **5 files / 82 tests**
  (the 5 re-anchored accounting pin specs).
- THE IFRS PIN FAMILY GREEN at 2,014: **17 files / 452 tests** (the 16
  re-anchored pin sites + the combination-posting sibling riding the
  same directory sweep — all green).
- typecheck EXIT=0 zero errors (`tsc --noEmit`, the heap-2560 memory
  law) — after the one first-run repair below; lint **zero problems
  on ALL 34 touched apps/api files** (the apps/api cwd, the W-325
  precedent).
- The fast CLIs: drift **512 = 512** · id-ledger **0 errors 0 warnings**
  (implemented G 87 · INV 45 · BR 116 — UNCHANGED, the engine claims no
  new bound ids) · docs **35/35** · i18n **12,267 = 12,267**.
- THE STANDING PIN SITES: **26 files at `toHaveLength(2_014)`** (the 25
  re-anchored + this wave's own spec), **zero stragglers** at 2_004.

## The honesty record (the catches — disclosed + repaired + re-proven in the same increment)

The engine was authored in-wave and run against the wave's own gates —
the first gate runs caught the following, ALL in-increment repairs,
none structural:

- [a] **the unit battery's first run caught 4 failing assertions**
  (16/20): three arms asserted the standing family's own typed error
  where the delegated W-325 floor surfaces the sibling's contract
  (`requireCycle`/`recurringIsoDateFloor` throw
  `RecurringTemplateInputInvalidError`), and the raced-cap arm's
  disambiguation fixture carried a cursor that made the second
  assertion a no-op. Repaired in-increment: the standing domain
  gained `requireStandingCycle` + `standingIsoDateFloor` — **the law
  DELEGATED TO, never duplicated** (the same five-cycle band + the
  same shape/round-trip floor; only the ERROR CONTRACT is the standing
  family's own at its own boundary — the trade-order-gate precedent)
  — and the raced-cap fixture rewired to the honest disambiguation
  shape. Re-proven 20/20.
- [b] **the typecheck's first run caught one unused declaration**
  (TS6133): the never-asserted `standingIsoDateFloor` import in the
  unit spec (the service consumes the floor; the spec asserts its
  effect through the service). Removed; typecheck re-run EXIT=0; the
  unit spec re-run 20/20.
- [c] **the DB spec's first run caught one authoring-flow catch**: the
  generated order's `createdBy` is the release actor, so the
  chain-walk's approval had to ride a DIFFERENT user (the SoD
  self-approval floor — `SelfApprovalBlockedError` — a feature of the
  standard path, honored: submit by `S_SALES`, approve by `S_SALES`,
  issue by `S_ACTOR`). Repaired before the first recorded DB run;
  3/3 green.
- No catches in the engine math: the guarded-claim race floor, the
  accumulator arithmetic, the period-key binding, the graceful-skip
  shapes, the over-release pre-check + raced-cap arms, and the
  standard authoring call all held on their first DB runs (the DB
  spec 3/3 first run after [c]; lint first-run green — zero problems,
  no ADR-0009 violations: the commitment arithmetic rides
  `@erp/domain-core` Decimal end to end).

NOT production approval — تسليم لا قبول.
