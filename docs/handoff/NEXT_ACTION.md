# Next Action

> **Status:** LIVING DOCUMENT — updated at every phase completion · **Updated:** 2026-12-04 (PHASE-053 W-65 THE PROOF PACK CLOSED — three steps, `051f12c` + `3923a9f` + `fc9459e`: the goldens (the G-68/G-69/G-70 golden transcripts + the MANDATORY failure packs + the INV-038 RED/GREEN pair, 6/6) · the RLS matrix (the A1–A10 attack matrix over the twenty-six 053 family tables + the dedicated cross-tenant IC attack, 11/11) · the OA-06 EXPLAIN budgets (the four hot-slot dimension indexes on journal_lines EXPLAIN-verified on seeded volumes, 5/5) — acceptance #9's proof arms GREEN — **#1…#9 ALL GREEN** (only #10, the W-66 closure, remains); the evidence `audit-evidence/phase053-w65/`)

## The single next action

**PHASE-053 W-66 — DOCS + GATES + CLOSURE (T-16 + T-17,
orchestrator — the master plan §3's closure wave)** opens on
the W-65 closure head (the owner's standing orders carried:
«عند الانتهاء من أي خطوة ادفعها إلى المستودع» — every completed
step pushed at its own commit — and «تسليم لا قبول»):

1. **THE CANON ROWS in the ID_LEDGER's reserved wordings —
   لا كتابة خارجها**: JOURNAL_RULES **G-68…G-70 + the note** (the
   revaluation balancing + the auto-reversal pair · the netting
   zero-sum on both sides · the IC pairing mirrored and
   sign-inverted with zero cross-tenant writes) ·
   ACCOUNTING_INVARIANTS **INV-038** (the dimension completeness at
   posting — the RED/GREEN pair's own wording) + the canon doc
   updates (ACCOUNTING_ENGINE_SPEC · CHART_OF_ACCOUNTS (the IC AP/IC
   AR guidance + the in-transit clearing purpose) · PERIOD_CLOSING
   (the checklist) · RECONCILIATION (the netting + the card
   surfaces) · ENTITY_CATALOG · REPORT_CATALOG · FEATURE_CATALOG ·
   NAVIGATION_MODEL) + the decision records (DR-053-01 the
   trigger-registry widening · DR-053-02 the dual-book book-tag
   shape);
2. **THE ID_LEDGER FLIP** (atomic with the canon rows — implemented
   **G 70 · INV 38**; the checker's self-test probe (7)'s NINTH
   move → **G-71/PHASE-054, claimant PHASE-056** — verified against
   the tool at the flip, the W-15 precedent);
3. **THE COMPLETION REPORT** (`reports/PHASE-053-COMPLETION.md` — the
   cumulative wave ledger with every commit, the ten criteria
   CLOSED, the battery scope map + the FULL unit-package table + the
   EXPLAIN budget table + the dimension configuration guide + the
   open-items log transferred explicitly);
4. **THE TRIPLE FLIP** (the phase doc header → COMPLETE — DELIVERED ·
   the IMPLEMENTATION_STATUS row → COMPLETE + the dated closure
   header · this NEXT_ACTION) + **THE FULL DB SWEEP at the final
   head** (the isolates first — the EIGHTH standing from W-60; the
   amended ceiling law) + **THE ARCHIVE
   `ERP_PLATFORM_PHASE053.zip` EXACTLY AS DECLARED (§5 — the
   archive-form acknowledgment executed: FLAT, the commit-hash first
   entry, additive-only, excluding the NINETEEN standing zips) +
   **THE TAG `phase/053`** (DELIVERY, never acceptance — the §1a (a)
   ruling).

**Exit:** acceptance #10 green; the phase closed at the delivery
head.

## Post-PHASE-053-W-65 context for the next author (2026-12-04)

- **The proof pack's own laws** (W-65's declared semantics): the G-68
  fold's journal balances BY CONSTRUCTION (every per-account leg its
  own counterpart) — the FX_RUN_G68_REFUSED floor fires only on a
  sub-4dp rounding divergence, which the 0134 storage CHECK
  (`numeric(19,4)` CHECK `("unrealized_base" > 0)`) makes
  unreachable through data (the live 23514 proof) — the defense in
  depth is the honest shape of that failure pack;
- **The lazy-params law for seeding loops**: a params array built
  eagerly captures `undefined` FK ids before the loop runs — the
  RLS matrix's INSERT_BUILDERS resolve lazily (each insert feeding
  the next), the pattern for any multi-table seed;
- **The IC counterparty pointer is a root allowance**: the A8
  composite-FK walk allows FKs into the TENANTS registry itself
  (both `tenant_id` and the IC design's `counterparty_tenant_id` — a
  cross-tenant POINTER names a tenant, never tenant data) + the TWO
  0145-declared single-column exceptions (card_charge_splits →
  bank_statement_lines + → expenses);
- **The su-client visibility law stands** (the W-64 catch, honored
  this wave after catching it at the goldens' first run): world
  seeding that needs the periods reads them through the engine's
  own `findPeriodForDate` ON the ambient transaction;
- **The constants standing at W-66's opening**: the DB roster 347
  (W-62's 343 + W-64's depth-reports + W-65's three proof specs) ·
  the accounting family 21 files · 203 tests · the api unit battery
  1,250 · i18n 8,035 + mobile 371 · drift 380 = 380 ·
  ROUTE_PERMISSIONS 1,333 + SESSION_ROUTES 31 · the chain 146 · the
  report registry 136 · depcruise 2,446 · 18,360.

## Post-PHASE-053-W-64 context for the next author (2026-12-04)

- **The reports' read law** (W-64's declared semantics): every depth
  contract's `run` composes the ENGINES' OWN READS — the W-55 segment
  machinery (via the locator's `segmentStatements`), the dimension
  engine's stamping fold (HOT through the dedicated columns, BAG
  through the jsonb bag at the definition's own code — the count +
  base Σ computed INSIDE the SQL), the W-54 fx runs register's own
  lines, the W-59 forecast + position services, the W-60 guarantees
  register, the W-56 netting applications — zero parallel
  computation anywhere; the three block-on-fail ties
  (`cashflow-inv019-tie` · `fx-g68-zero-sum` · `netting-g69-zero-sum`)
  compute INSIDE the run and block the export on a difference.
- **The §12 key-reuse law for reports**: the eight contracts ride the
  modules' OWN route keys (the six-key set at
  `reporting.module.ts` KNOWN_PERMISSION_KEYS — the boot-time
  validation enforces it; the same six at the unit spec's catalog, the
  consolidation spec's catalog, and the __db__ fixtures' full-grant
  set — ALL FIVE sites widened together in the wave's ONE increment).
- **The stamped-LINES counting law**: the dimension-analysis fold
  counts STAMPED LINES, not entries (a two-line entry carries the
  stamp on both lines) — the counting law is documented at the spec's
  arm.
- **The su-client visibility law** (the W-64 catch): a raw su client
  CANNOT see the still-open tenant transaction's uncommitted rows —
  world seeding that needs the periods reads them through the
  engine's own `findPeriodForDate` ON the ambient transaction (the
  W-54 spec commits its withTenant first, then reads).
- **The route family standing**: ROUTE_PERMISSIONS 1,333 +
  SESSION_ROUTES 31 (zero route-bearing changes at W-64 — the
  contracts ride the W-53…W-62 routes' own keys); drift 380 = 380;
  the chain 146 untouched since W-62; the DB roster 344 standing
  (W-62's 343 + the depth-reports spec).

## Post-PHASE-053-W-63 context for the next author (2026-12-04)

- **The boards' read law** (W-63's declared semantics): every board
  the DATA-SLOT SHAPE — the page server-fetches; every act rides the
  bffFetch client path; the engines' figures render VERBATIM (the
  netting remaining · the IC legs' amountBase · the buckets' net ·
  the position's expectedBase — zero client-side recomputation
  anywhere). The guarantees' expiry chips are a PRESENTATIONAL class
  only — the alerting itself is the sweep's job (the treasury
  notifications category).
- **The EMPLOYEE-slot laws**: the dimensions admin's editor HIDES on
  the EMPLOYEE slot (the employees registry is the value source); the
  statements board binds the raw employee uuid input for
  EMPLOYEE-sourced dimensions (the W-55 picker-only law).
- **The never-fabricated-rate law at the edges**: every rate input
  posts absent when empty (the IC voucher · the guarantee · the
  forecast manual line) or "1" where the schema demands a value (the
  vault transaction) — never a client-invented figure.
- **The dialog-aria law at the specs**: radix's modal hides the
  board behind aria-hidden while a dialog is open — the create-act
  specs index the dialog's own accessible inputs; the pattern is
  documented at each spec site.
- **The route family standing**: ROUTE_PERMISSIONS 1,333 +
  SESSION_ROUTES 31 (zero route-bearing changes at W-63 — the boards
  ride the W-53…W-62 routes); drift 380 = 380; the chain 146
  untouched since W-62.

## Post-PHASE-053-W-59 context for the next author (2026-12-03)

- **The forecast feeds' read law** (W-59's declared semantics): the
  assembly consumes the platform's own reads ONLY — the AR/AP aging
  through `arOpenItemsAsOf`/`apOpenItemsAsOf` (the due dates from the
  source documents' posted_journal_id faces), the recurring schedule
  at `advanceSchedule`'s own cadence (the FIXED template's CASH legs
  on ACTIVE cash-linked accounts — an accrual template contributes
  NOTHING, counted; a RE_ENTER template skipped, counted), the budget
  through the ACTIVE budgets' activated period grid (the CASH-account
  lines at the period end dates; the accrual lines never enter the
  cash forecast).
- **The forecast ladder**: DRAFT (the working document — removable,
  the lines ride their document) → FINAL (the one-way freeze — the
  variance reads' frozen snapshot). The variance compares per bucket
  date against `cash_movements`' actual net (base currency).
- **The pending plane's rate law**: the in-flight money documents'
  base figures use `COALESCE(exchange_rate, 1)` (the base-currency
  rows store NULL — never a NULL-poisoned sum).

## Post-PHASE-053-W-56 context for the next author (2026-12-02)

- **The netting register's figure law** (W-56's declared semantics): the
  applications' `applied_base` is the portion's CARRIED base (the
  control-line figure — the X-axis); the JOURNAL's FX figure is the NET
  control imbalance D = X_ap − X_ar (the two-sided settlement nets the
  per-row document-rate gaps; the per-row Σ alone double-counts). The
  netting's own subledger rows are EXCLUDED from the open-items read
  (the offset records, never open items).
- **The drizzle GROUP-BY law** (the W-56 catch): drizzle numbers every
  `${}` occurrence separately — a parameterized expression repeated in
  SELECT and GROUP BY differs textually and Postgres refuses (42803);
  group on the output alias instead.
- **The wave discipline stands**: the W-54 ledger-flip omission (caught
  at W-55) is the standing caution — every wave delivers its ledger
  flips WITH its own exit battery (the W-53 step-3 pattern).
- **The route family**: `/api/v1/accounting/netting/{open-items,
  documents[...]}` on accounting.netting.manage — the drift
  380 = 380; the chain 146 untouched since W-62.

## Post-PHASE-053-W-55 context for the next author (2026-12-02)

- **The W-54 ledger-flip omission** (the honest catch this wave): the W-54
  delivery completed the code + the 5/5 spec + the evidence envelope + the
  battery, but SKIPPED the acceptance-ledger note, the status row, the
  phase-header flip, and NEXT_ACTION. Caught at W-55's ledger pass; the
  W-54 note recorded late (dated, disclosed at the note's own opening);
  nothing else backfilled. Every wave MUST deliver its ledger flips with
  its own exit battery — the W-53 step-3 pattern is the standing shape.
- **The segment slice law** (W-55's declared semantics): a segment
  statement carries ONLY the lines stamped with that segment's value; the
  tie-out holds over the STAMPED book (the consolidated = Σ(segments) +
  the dimensionless remainder). The balance sheet, the trial balance, and
  the general ledger stay consolidated-only — the criterion's own P&L
  scope. The EMPLOYEE segment filter's coverage is picker-only this wave
  (the value-source read mirrors the posting engine's own employees law).
- **The environment law stands** (§0a): every wave's first act is the
  local-vs-remote verification (the fetch, the HEAD comparison, the
  clean-tree check) — a wave never opens on an unreconciled tree.

## Post-PHASE-043 context for the next author (2026-11-13)

PHASE-043 (Manufacturing II — MRP & Planning, CR-13) is COMPLETE — the planning
brain the audit called the single most disqualifying manufacturing gap:
migrations `0074`–`0079` (schema_version 79; 11 tables — 10 RLS'd + the global
lot-sizing catalog; ENTITY_CATALOG 261 → 272), the deterministic MRP engine
(low-level codes depth-from-root, cycle typing, phantom Σ-preservation,
ROOT-component substitution, batch-aware carry, exact 4-dp netting), replayable
run snapshots (runs post nothing), the INV-030 idempotent one-click conversion
through the OWNING services (the PO via the 038 path, the MO BOM-pre-bound, the
transfer via inventory — 0079 is the link leg), MPS with the BR-078 frozen
fence, the BOR rough-cut warning law, ATP/CTP with the BR-080 hard exclusions
consumed by sales lines, the G-49 MTO chain, the G-48 tolling round trip
(1420/2136/5126), the G-47 joint allocation, the reservation policy engine over
the 044 strategies, the /mrp + /mps screens + the item-card planning tab, and
the two reports (registry 99 → 101). Permissions 287 → 291 (matrix §3.22);
goldens G-47/G-48/G-49 · INV-030 · BR-078…080 (planning goldens 12/12); i18n
5,767 keys/locale; the full DB suite 210 files / 3,095 green; OA-06 EXPLAIN
budgets 4/4. **Stage 13's CR-38 "full ERP" gate condition — MRP live — is now
satisfied; record its evidence in the gate checklist.**

**The honest notes for the next author:**

- **RISK-031 stays OPEN by decision** — the nightly INV-029 probe remains a
  NECESSARY aggregate condition, never a per-batch/per-serial integrity proof;
  043's netting consumes the aggregate fold and claims nothing stronger. The
  per-batch/per-serial recurring detector is future hardening exactly as the
  register records it.
- **The full DB suite keeps catching what isolated folders hide** — this phase
  it surfaced the G-49 golden straddling the WIP-GL as-of window (an in-flight
  100.0000 that matched control-to-subledger — status OK, diffCount 0, but the
  pinned absolute zero broke), the cycle-count shared-warehouse lottery, and the
  mail/CRM capture timing (PHASE-043-COMPLETION.md §4). Run it before every
  flip; isolated folders lie.
- **Server pages never VALUE-import the `@erp/ui` barrel** (the P5-T12 rule,
  `apps/web/lib/cx.ts`) — the 043 item-card tab broke the web build until the
  client bridge (`item-detail-tabs.tsx`) took the barrel import over. Reach
  interactive overlays through app-side client components.
- **Visual baselines are gitignored by design** — a fresh clone writes them on
  the first harness run then compares on the second (the documented first-run
  protocol); do not commit them.
- **The pure-kernel oracle tests earn their keep** — they forced three real
  design corrections (batch-aware carry, ROOT-component substitution, the LLC
  depth formula) before any golden ran. Keep new domain math pure-first.
- **Migration slots continue from 0080.**

The roadmap's Wave-2 order continues: 045/046 (HR) → 047 (Costing II) → 048
(Field Service) → … — see [MASTER_ROADMAP.md](../planning/MASTER_ROADMAP.md)
§Wave 2.
