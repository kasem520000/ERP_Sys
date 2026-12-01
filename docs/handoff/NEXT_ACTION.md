# Next Action

> **Status:** LIVING DOCUMENT — updated at every phase completion · **Updated:** 2026-12-04 (PHASE-053 W-62 THE CLOSING CHECKLIST + THE GROUP CLOSE CLOSED — the three steps delivered at `d270167` + `21ab602` + `6f75b35`: migration 0146 (the per-period close plan register + the ordered items) + the ClosingChecklistService (the template seed · the LIVE overlay · the verify/waive acts with the mandatory reason · THE CLOSE ACT — the ladder + the live PC-04 gate consumed VERBATIM + the drive through the standing soft-close/lock machinery · THE RE-ARM LAW) + the group close read (A-04 — the per-member coordination scope with an audit row per read, the G-70 voucher reads feeding the elimination readiness, the subsidiaries-before-the-parent order, ZERO cross-tenant writes) + the seven routes on the W-52-seeded accounting.periods.compare key + the DB spec 9/9 + the A-suite extension 2,184/2,184; the closing arms GREEN; the wave's closure battery + ledger notes + evidence envelope landed)

## The single next action

**PHASE-053 W-63 — THE WEB PLANE (T-13 + T-14, orchestrator)** opens on
the W-62 closure head (the owner's standing orders carried: «عند
الانتهاء من أي خطوة ادفعها إلى المستودع» — every completed step
pushed at its own commit — and «تسليم لا قبول»): **the screens of
D-18** — `/[locale]/accounting/dimensions` (the dimension admin) ·
the netting document UI · the intercompany voucher UI · the segment
report picker · `/[locale]/treasury/forecasts` ·
`/[locale]/treasury/position` · `/[locale]/treasury/guarantees` · the
vault register screens · **THE CLOSING CHECKLIST CONSOLE** (this
wave's own reads — the plan + the LIVE overlay + the verify/waive
acts + the close act + the group-close orchestration board) · **the
book picker on the statement surfaces** — every board the DATA-SLOT
SHAPE (the 045/048/050/051/052 convention); NAV_ITEMS + the ⌘K
registration (OA-04); **i18n ~260+ keys BY BOTH COUNTS (7,748 + n =
7,748 + n, mobile 371 standing)** + the RTL verification + the
flag/permission gating; exit **acceptance #8's surface arms green**
(AR/EN parity, RTL; the forecast vs actual; the position drill-down;
the guarantees with the expiry alerts; the vault transactions; the
multi-currency boxes; the checklist console) + the wave's closure
ledger notes (the acceptance ledger's dated W-63 note · the status
flips · the evidence envelope).

The declared follow-ups carried at the wave map: the report contracts
W-64 (ALL PIN SITES TOGETHER — the eight D-17 contracts, the registry
128 → 136) · the proof pack W-65 (the G-68/G-69/G-70 goldens with
the MANDATORY failure packs + the INV-038 RED/GREEN pair + the RLS
matrix A1–A10 over the new tables + the OA-06 EXPLAIN budgets on
journal_lines) · the docs + gates + closure W-66.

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
- **The route family**: `/api/v1/treasury/forecasts/{...}` (seven
  routes on treasury.forecasts.manage) + `/api/v1/treasury/cash-position`
  (treasury.position.view) — ROUTE_PERMISSIONS 1,278 standing; drift
  380 = 380; the chain 142 untouched since W-52.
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
  documents[...]}` on accounting.netting.manage — ROUTE_PERMISSIONS
  1,253 standing; drift 380 = 380; the chain 142 untouched since W-52.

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
- **The route family**: `/api/v1/accounting/statements/{segments,
  segment-pnl, cash-flow, compare}` on the GL-view class —
  ROUTE_PERMISSIONS 1,244 standing; drift 380 = 380; the chain 142
  untouched since W-52 (no new migrations in W-53/W-54/W-55).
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
