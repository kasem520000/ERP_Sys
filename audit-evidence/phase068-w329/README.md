# PHASE-068 W-329 — THE GOLDENS + THE BRs (T-11, CR-44)

The eleventh 068 wave (the master plan's W-329 row at the parent head
`8f0bbd76` — W-328): THE CANON FLIP — the five accrual-engine goldens
**G-89…G-93** binding at JOURNAL_RULES §7's canon rows + **note 34**
(each the worked example + the failure pack per the JOURNAL_RULES
discipline) + the four business rules **BR-117…BR-120** landing in
BUSINESS_RULES the SAME increment + the **ID_LEDGER §2 flip** (the D-08
claims ALL IMPLEMENTED at this writer — لا كتابة خارجها) + the RLS
A1–A10 family teeth for the SEVEN new 068 tables. The 066 W-296 / 067
W-314 goldens-wave precedent verbatim: a canon wave over the
already-live W-320…W-328 writer surfaces — **zero new migration
slots, zero engine-source changes, zero routes** (ROUTE_PERMISSIONS
2,024 UNCHANGED — the canon wave claims no permission keys). This
envelope holds the wave's own gates log (`gates-w329.log` — every
number from a live same-session run, run by Task 14c under the
run-gates-only mandate: NO commit, NO push; the [5]/[7] sections are
Task 14d's finalize-session re-runs).

## The delivered canon

### The five goldens — JOURNAL_RULES §7 rows + note 34 (each the worked example + the failure pack)

- **G-89 THE DEFERRED-RELEASE SLICE** (`accounting`) — a deferred
  invoice line's net routes to the DEFERRED_REVENUE liability at
  posting (NEVER the revenue account — the J-DEF convention) and
  releases per-period **DR deferred-revenue / CR revenue** over the
  standing 0267 schedule grid, ONE journal per slice at the INV-013
  source key; the residue law (rows 1…N−1 the quotient, the LAST the
  remainder) keeps Σ grid = the amount EXACTLY. The worked example:
  the 10,000 deferred line over Feb–Apr → 3,333.3333 + 3,333.3333 +
  3,333.3334, each slice ONE journal **DR 2130 / CR 4200** at the
  period end, Σ released + outstanding = 10,000 EXACTLY. The failure
  pack: the BR-117 replay typed · the BR-118 past-period amendment
  typed with the posted grid immutable · the future-only amendment
  re-gridding the tail alone (9,000 − 6,666.6666 = 2,333.3334, the
  posted rows verbatim) · the flag-without-terms refusal · the honest
  A7 not-found.
- **G-90 THE PREPAID AMORTIZATION SLICE** (`purchasing`) — the prepaid
  supplier-invoice line's net posts **DR the prepaid asset** (NEVER the
  expense — the J-PRE convention; the CALLER binds the position, never
  a guessed fallback near money) and amortizes per-slice **DR expense /
  CR prepaid-asset** over the coverage window. The worked example: the
  12,000 annual-insurance line → ONE invoice journal DR prepaid-asset
  10,000 · DR expense 2,000 · CR AP 12,000, then twelve slices of
  1,000.0000 **DR 5210 / CR the caller-bound 1159 leaf**; the coverage
  fold ties at every step. The failure pack: the BR-117 replay · the
  out-of-grid period (never a fabricated slice) · the ITEM-line and
  GRN-linked refusals · the terms without the prepaid-asset account.
- **G-91 THE ACCRUE/REVERSE PAIR** (`accounting`) — the AT_CLOSE accrual
  posts through the standing recurring machinery and the EXACT MIRROR
  posts at the first day of the next period, both legs exactly once
  each (BR-119), the pair netting ZERO. The worked example: the 6,000
  utilities accrual → the DRAFT at 2026-01-31 (reversal scheduled
  2026-02-01) → the standing approval path → ONE journal **DR 5220 6,000
  / CR 2130 6,000**; the period-start reversal → THE EXACT MIRROR
  (every leg swapped, NOTHING else touched, the `reversal_of` linkage +
  the pair stamps) at 2026-02-01 — the pair nets ZERO on both accounts.
  The failure pack: both replay rejections (BR-119, zero engine calls)
  · the orphan (the still-DRAFT accrual listed BLOCKED, the typed
  `ACCRUAL_REVERSAL_ORPHANED`) · the concurrent-skip arms · the
  locked-period and not-due floors.
- **G-92 THE RECOGNITION ENTRY** (`accounting`) — the performance
  obligation recognizes per rule (over-time ratably · milestones at
  explicit weights · deliverables), each slice ONE journal **DR the
  contract-position account / CR revenue** at the period end (the
  debit is the CONTRACT-POSITION face — the 2130 accrued account in the
  fixtures, NEVER the AR control account the INV-009 law refuses
  without a partner). The worked example: the 12,000 platform-delivery
  contract ratably Jan–Jun → six slices of 2,000.0000 DR 2130 / CR
  4200; the milestone arm (12,000 by explicit weights 50/30/20 → 6,000
  + 3,600 + 2,400, the bilingual labels riding the lines); Σ the
  recognition journals = the transaction price EXACTLY. The failure
  pack: the replay typed · the A7 not-found
  (`SCHEDULE_NOT_FOUND`/`RECOGNITION_CONTRACT_NOT_FOUND`) · the
  out-of-grid period · the three-pattern ladder (STRAIGHT_LINE_UNITS
  refused at the recognition kind) · the D-15 048 mismatch refusal
  (never an auto-adjusted schedule).
- **G-93 THE CONTRACT-BALANCE PRESENTATION ENTRIES** (`crm`) — the
  derivation stamps **CONTRACT_ASSET** when recognized > billed (L2-14,
  satisfied-but-unbilled) and **CONTRACT_LIABILITY** when billed >
  recognized (L2-17, the deferred substrate — the liability stamp =
  the deferred schedule's outstanding balance EXACTLY), append-only
  computation stamps, NEVER journals (the derivation posts NOTHING —
  the D-04 monopoly unviolated). The worked example: the asset 1,000
  (recognized 4,000 − billed 3,000) + the liability 10,000 (billed
  12,000 − released 2,000), the fresh-code append-only stamps, the RPO
  disclosure fold 18,000 over the pending ladders. The failure pack:
  the A7 not-found (unknown and foreign ids indistinguishable) · the
  malformed as-of typed refusal · the 048 mismatch fail-closed with
  zero stamps.
- **NOTE 34** — the delivered-mechanics note: the D-04 posting-engine
  monopoly holds across the whole family (INV-001 cited not
  re-numbered — D-08's NO INV letter, INV-046 stays free): every
  schedule journal rides the STANDING PostingService at the INV-013
  source key, the accrual pair rides the STANDING recurring machinery,
  the derivation posts nothing; the worked examples are the writer
  waves' own live suites + the W-329 goldens DB family, the writer
  fixtures' own numbers consumed verbatim.

### The four BRs — BUSINESS_RULES (the enforcement surfaces cited to the W-320…W-328 specs)

- **BR-117 THE EXACTLY-ONCE PERIOD-SLICE GUARD** — an allocation
  (schedule, period) pair posts EXACTLY ONCE: the 0267 partial unique
  at the authoring floor, ONE release journal per slice at the INV-013
  source key, the replayed period run REFUSING typed
  `SCHEDULE_PERIOD_ALREADY_POSTED` with ZERO engine calls, the
  concurrent double-fire the graceful skip.
- **BR-118 AMENDMENTS AFFECT FUTURE PERIODS ONLY** — the effective
  period must sit STRICTLY AFTER every posted slice; the posted grid is
  IMMUTABLE history (the PENDING-only guarded UPDATE); the amendment
  posts NOTHING itself (the D-04 structural proof).
- **BR-119 THE REVERSAL POSTS EXACTLY ONCE PAIRED WITH ITS ACCRUAL** —
  the (template, period) pair generates exactly once, the reversal
  posts exactly once, and the reversal NEVER posts without its POSTED
  accrual (the orphan typed + BLOCKED on the run board).
- **BR-120 THE METERED RATING FLOOR** — metered usage lines NEVER rate
  without a PRICED plan line (no guessed rate, no fallback price), the
  unrated event QUEUES with its honest reason (the four-reason
  taxonomy, never a silence), the RATED stamp the guarded append-only
  terminal with the audit event on every rating act.

### The ID_LEDGER flip (D-08 — لا كتابة خارجها)

The §2 068 row flips from the reservation posture (G-89…G-93 +
BR-117…BR-120 reserved, 9 reserved ids) to **ALL IMPLEMENTED at W-329**
(dated 2026-12-21): implemented **G 92 · INV 45 · BR 120** — G-89…G-93
contiguous (the next free G is G-94) · BR-117…BR-120 contiguous · **NO
INV claimed (INV-046 stays free — the posting-engine monopoly INV-001
+ the no-last-write-wins D-03 laws already cover the family, cited not
re-numbered)**. The coordination arithmetic re-derived by the checker
itself; the CLI 0 errors 0 warnings FIRST-RUN green, no wording
adjustment needed in §1/§2.

### The RLS family teeth — `__db__/isolation/accrual-family-rls.db.spec`

The cross-tenant arms for the SEVEN 068 tables (allocation_schedules ·
allocation_schedule_lines · recurring_invoice_templates ·
recurring_invoice_runs · standing_orders · subscription_usage_events ·
contract_balances), ONE ARM PER TABLE — the A1 no-GUC read fails
closed · A2/A7 no read (no existence oracle) · A3 no forged write (the
RLS WITH CHECK law, 42501) · the composite-key law (the neighbor's
own-tenant insert carrying the owner's parent refs → 23503) · A4 no
cross-write (the TWO append-only ledgers grant-denied — the
INSERT+SELECT-only class) · A5 no DELETE anywhere (the D-03 floor) ·
the neighbor's own plane GREEN (the refusals are the RLS law, never a
broken plane) · the witness census (the owner's row survives
byte-identical). **The TWO EXTENSIONS pinned inside the natural arms**:
the recurring_journals auto-reversal columns (the templates arm) + the
invoice-line deferral linkage (THE A4 LINKAGE ARM — the neighbor can
neither see the owner's linked line nor point its own line at the
owner's schedule, the composite FK refusing 23503). The dedicated
W-329 owner/neighbor tenant pair (no standing suite's counts touched).

## The gates (parsed verdicts — `gates-w329.log`, every number the live CLI output)

- THE NEW RLS SUITE: **7/7 GREEN** over real PostgreSQL 16 (after the
  two disclosed spec-fixture repairs) — and **THE JOINT
  ORDER-INDEPENDENCE PROOF in ONE BOOT**: the whole isolation dir —
  identity-isolation 2999/2999 + accrual-family-rls 7/7 +
  platform-isolation 12/12 → **Test Files 3 passed (3) · Tests 3018
  passed (3018)**.
- THE NEW GOLDENS DB SPEC: **8/8 GREEN FIRST-RUN** over real PostgreSQL
  16 (no repair round needed) — G-89 ×2 · G-90 ×2 · G-91 ×2 · G-92 ×2
  (the G-93 pin at the W-328 contract-balances DB suite, re-proven
  with the W-329 gates); each golden's exact journal-line shape
  asserted at the real engine, the writer fixtures' own numbers
  consumed verbatim; the narrow store-level module (no full-AppModule
  boot — the W-324 precedent, W-331 still owns the colocated-crm fix).
- The fast CLIs: id-ledger **0 errors 0 warnings** at the NEW counts
  (implemented **G 92 · INV 45 · BR 120** — the flip parses, INV
  unchanged, no INV claimed) · permissions-drift **512 = 512** (no
  keys re-registered) · docs **35/35** (the three canon flips
  validate) · i18n **12,267 = 12,267**.
- LINT: **zero problems on the FULL code touched set** (the two new
  spec files; the three canon docs are markdown, never linted) —
  first-run green + re-confirmed at the commit tree by the finalize
  session.
- typecheck: **EXIT=0 zero errors at `--max-old-space-size=4096`**
  (after the one first-run repair below) — **the house heap-2560 law
  OOMs in this container** (SIGABRT, the 4GB RAM ceiling — the known
  container class, re-proven twice by the finalize session after the
  memory check found no leftover test processes to free; see the heap
  note below).

## The honesty record (the catches — disclosed + repaired in the same session)

- [a] **the RLS suite's first run RED 7/7** — every arm failed at
  "neighbor's own plane alive": the row ids were captured at
  DESCRIBE-COLLECTION time (the describe body runs before `beforeAll`
  seeds the worlds) so the id-probes ran `WHERE id = NULL` (the
  earlier A2/A7 arms had passed VACUOUSLY). Repaired in the trivial
  round: the captures moved LAZILY inside each `it` callback (the
  depth-rls ids map's own discipline).
- [b] **the in-session citizenship catch, before any standing suite
  broke** — the fixtures were bound to the shared test-db TENANT_A/
  TENANT_B pair, but identity-isolation's A2 arm owns the EXACT
  per-table counts for that shared pair: committed fixture rows from
  another spec would break it whenever the isolation dir chunks
  together. Repaired: the DEDICATED W-329 owner/neighbor pair, every
  committed row living on tenants no standing suite counts. Re-run ×3
  GREEN 7/7.
- [c] **the typecheck's first run caught TS6133** (`'v' is declared but
  its value is never read` — the usage-events builder takes the
  uniform variant param but the register carries no code/period
  discriminator). Repaired in the one trivial round: the unused param
  renamed `_v` (the uniform BODIES signature kept, the body
  byte-identical per variant). Re-proof: the RLS suite 7/7 · the
  goldens spec 8/8 (the rename changed nothing).
- **THE HEAP NOTE (the finalize session's own disclosure)** — the
  house-setting typecheck re-run at `--max-old-space-size=2560`
  SIGABRT-OOMs **in this container** (exit 134, the 4GB RAM ceiling —
  twice: the initial run + the one mandated retry after `free -h`
  showed 2.9Gi free and `ps` found NO leftover vitest/postgres
  processes to free; the sandbox's own preview processes deliberately
  left standing). The proof for this wave is **EXIT=0 at
  `--max-old-space-size=4096`** (the setting the prior agent proved
  green); the deviation recorded in the gates log [7] rather than
  papered over — **the W-331 gates wave re-runs the house shape with
  the preview-stopped window** (the container-class fix bound there,
  the W-327 honesty-disclosure precedent). Every failure in this wave
  was a spec-authoring bug or an environment class — the payload's
  engine source never touched.

NOT production approval — تسليم لا قبول.
