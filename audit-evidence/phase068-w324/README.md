# PHASE-068 W-324 — ACCRUAL AUTO-REVERSAL (T-06, CR-44)

The sixth 068 writer wave (the master plan's W-324 row over the W-319
0267 registers, at the parent head `db100e02` — W-323): the
recurring_journals machinery EXTENDED with the auto-reversal pair
(BR-119/D-06) — accrue at close, reverse on the first day of the next
period — plus the period-close checklist integration and the API
family. This envelope holds the wave's own gates log
(`gates-w324.log` — every number from a live same-session run at the
delivered tree).

## The delivered flow (bound to the standing machinery + the master plan — disclosed)

**THE PAIR (BR-119, D-06)** — an accrual template (a standing
`recurring_journals` row carrying the 0267 §3 columns: reversal_mode
AT_CLOSE + accrual_kind) accrues **AT CLOSE**: the accrual DRAFT lands
through the STANDING recurring generation machinery
(`JournalService.create`, recurrence_id = the template — generation
creates DRAFTs only, JOURNAL_RULES §2) and then **rides the EXISTING
approval path from DRAFT** (the standing submit → approve → post
lifecycle + the BR-034 policies — never re-implemented); its REVERSAL
posts **on the first day of the next period** through the STANDING
PostingService (D-04 — the posting-engine monopoly; ZERO direct
journal INSERTs in the family): the EXACT MIRROR of the posted accrual
(debits ↔ credits, Σ DR = Σ CR — a balanced template mirrors to a
balanced reversal BY CONSTRUCTION), the `reversal_of` linkage stamped
by the engine, the pair links stamped on the template row (the 0267 §3
reversal_pair columns).

**THE EXACTLY-ONCE PAIR LAW** — each leg exactly once:
- the accrual leg: the (template, period) idempotence scan (the
  standing recurrence-linked draft is the record — the replay the
  typed `ACCRUAL_PERIOD_ALREADY_GENERATED` rejection naming the draft)
  + **THE NEXT-RUN CLAIM** (the guarded next_run advance — a
  concurrent double-fire's loser never matches twice: the graceful
  skip, the contract_invoices pattern on the standing register);
- the reversal leg: the engine's own INV-013 source key
  `recurring_journal:{template}:reverse_{period}` is the leg's
  exactly-once record (the unique uq_journal_entries_tenant_source_op
  floor; the replay the typed `ACCRUAL_REVERSAL_ALREADY_POSTED`
  rejection naming the standing journal);
- **the reversal NEVER posts without its accrual** — the orphan (an
  accrual draft that has not yet ridden the approval path to POSTED)
  is the typed `ACCRUAL_REVERSAL_ORPHANED` rejection; the sweep lists
  the fresh orphans BLOCKED (never stranded, never fabricated).

**THE TRIGGERS** — the close-run sweep (POST
/api/v1/accounting/accrual-runs — every ACTIVE AT_CLOSE template due
in the period) + the period-start reversal run (POST
/api/v1/accounting/accrual-reversal-runs — the through-history scan
keeps the missed pairs caught) + the per-template acts (POST
…/:id/generate · POST …/:id/reverse).

**THE CLOSE-CHECKLIST INTEGRATION (§2.9)** — the new REVIEW item on
the standing plan («Monthly accruals generated and the auto-reversal
pairs verified (BR-119)» — the actor's own verification with evidence,
the standing REVIEW shape: the engine NEVER hides a close-blocking
gate) + **THE SECTION READ** (`GET /api/v1/accounting/accruals/
close-checklist` — what released / what remains / what reverses
tomorrow: the pending templates · the generated accruals [DRAFT ·
awaiting approval · posted] · the reversals scheduled for tomorrow's
period + the overdue catch-up, the honest full history).

**THE IDempotent GENERATION per (template, period)** — the authoring
floors (Σ DR = Σ CR — the mirror law's own floor · the MONTHLY
cadence · the accrual-kind taxonomy) + the (template, period) scan +
the next-run claim + the INV-013 unique floor (above).

**ROUTE_PERMISSIONS 1,987 → 1,994** (+7 — the family's seven routes
[the authoring on accounting.accruals.manage · the runs on
accounting.schedules.post · the reads on accounting.allocation.read ·
every route on the 0270-seeded family flag accounting.accrual_engine
— the keys CONSUMED, never re-registered, the drift 512 stays] with
the dated note [2026-12-21] at the rows). The standing pin sites
re-anchored in the SAME increment: **the TWENTY-THREE re-anchored
files** (the sixteen ifrs family specs + jofotara + the W-320
allocation-schedule.spec + the W-321 deferred-revenue.spec +
deferral-routing.spec + the W-322 revenue-recognition.spec +
prepaid-routing.spec + prepaid-expense.spec) — ALL to `1_994` with the
dated note prepended; this wave's own spec carries the twenty-fourth
pin (24 files at `toHaveLength(1_994)`, zero stragglers — no 1_98x
pin anywhere).

## The gates (parsed verdicts — `gates-w324.log`, every number the live CLI output)

- THE NEW UNIT SPEC: 1 file, **18 tests GREEN**
  (accrual-auto-reversal.spec.ts — the pure pair domain [the mirror +
  the clipped-calendar law + the INV-013 operation key] + the pair
  [the standing-machinery DRAFT · the authoring floors · both legs'
  typed replay rejections · the orphan rejection · the exact mirror +
  the pair stamp] + the idempotent generation [the concurrent claim
  loss · the sweep's graceful duplicate skip · the LOCKED/not-due skip
  rules] + the period-start reversal sweep [the owed reversal + the
  blocked orphan + the INV-013 convergence skip] + the
  close-checklist section fold + the route registration & the count
  pin).
- THE NEW DB SPEC (the embedded-PG battery): **3 tests GREEN** after
  the two first-run repairs below — the pair over real PostgreSQL 16
  (accrue → submit → post → the mirror posts exactly once, the pair
  stamp on the register row) + both legs' replay rejections + the
  orphan + the close-checklist section fold over the seeded fixtures.
- THE COLOCATED ACCOUNTING FAMILY GREEN: the full module unit battery
  **12 files / 168 tests** (the four re-anchored accounting pin sites
  + the new pair battery inside).
- THE MODIFIED DB SPEC GREEN: closing-checklist.db.spec.ts
  **9 tests** (the new REVIEW item rides the standing checklist
  battery).
- THE RE-ANCHORED PINS GREEN at 1,994: jofotara + the ifrs family +
  the two routing specs — **19 files / 478 tests**.
- typecheck EXIT=0 zero errors (`tsc --noEmit`, the heap-2560 memory
  law); lint zero problems on ALL 35 touched apps/api files (the
  apps/api cwd, the W-302/W-319/W-321 precedent).
- The fast CLIs: drift **512 = 512** · id-ledger **0 errors 0
  warnings** (implemented G 87 · INV 45 · BR 116 — UNCHANGED, the
  engine consumes no new bound ids) · docs **35/35** · i18n
  **12,267 = 12,267** (no web keys this wave — the board rides W-330).

## The honesty record (the catches — disclosed + repaired + re-proven in the same increment)

- [a] **the DB spec's first run caught TWO shapes** (the previous
  agent authored payload + spec but timed out before ever running
  them — these are first-run catches, not regressions):
  - the spec's operation assertion expected `reverse:2026-01` — an
    IMPOSSIBLE shape at the 0011 CHECK band
    `^[a-z_][a-z0-9_]{1,29}$` (no colons, no hyphens); the domain's
    own `reverse_{YYYYMM}` (`reverse_202601`, matching the store's
    NOT EXISTS probes verbatim) is the correct shape — the spec
    assertion aligned, disclosed here;
  - the close-run scan (`listDueAccrualTemplates`) listed templates
    ONLY by next_run_date in the window — after the first run's claim
    advanced the cursor, the replayed close run found NOTHING (a
    silent empty sweep), while the service's own documented contract
    (and the unit spec's own arm) requires the replay to surface the
    standing draft as the graceful duplicate skip ("the scan precedes
    every other floor so the replay always refuses typed naming its
    draft, whichever guard [the next-run advance included] made it
    one") — the scan EXTENDED with the already-generated arm (OR
    EXISTS the period's standing draft), the re-run 3/3 GREEN.
- No catches in the engine math: the mirror law, the pair stamp, the
  INV-013 exactly-once record, the orphan floor, and the section
  fold's ties all held on their first runs (the unit battery 18/18 on
  its first run; the DB pair + orphan/section arms green on their
  first runs).

NOT production approval — تسليم لا قبول.
