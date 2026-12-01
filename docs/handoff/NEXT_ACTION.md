# Next Action

> **Status:** LIVING DOCUMENT — updated at every phase completion · **Updated:** 2026-12-03 (PHASE-053 W-61 IN PROGRESS — step 1 THE EMPLOYEE CUSTODY DOCUMENTS + THE TRAVEL ADVANCES delivered at `53c7df1`: migration 0145 (the CARD type + the custody_document source widening + the custody_settlements ledger + the card_charge_splits + the expenses mileage/travel-link family; the catalog 382 → 384) + the CustodyService (the G-33 issue shape · the travel-advance gate · the 038 application leg adapted · the refund · the INV-014 cancel) + the seven custody routes (treasury.custody.manage; ROUTE_PERMISSIONS 1,294 → 1,301) + the 9/9 spec; the battery at the step's head — the treasury family 14·122 + the accounting family 16·162 + the isolation 2160/2160 + unit 1,250/1,250 all GREEN)

## The single next action

**PHASE-053 W-61 step 2 — THE TRAVEL REQUESTS + THE PER-DIEM + MILEAGE
REGISTERS (T-11 + items 13–15, D-13)** on the step-1 head (the owner's
standing orders carried: «عند الانتهاء من أي خطوة ادفعها إلى
المستودع» — every completed step pushed at its own commit — and
«تسليم لا قبول»): **the travel-requests service** (the BR-023
BRIDGED path — the approval-policy machinery gates when NO chain
exists, the 052 bridge's compatibility law: the `approval_policies`
read on doc_type `travel_request` — a `none` policy approves at
submit, any other (or NO policy row) routes through
PENDING_APPROVAL with the SoD-guarded approve/reject acts; NOT a
trigger-registry member per the phase doc's own letter) + **the
per-diem policies register** (destination × grade × day rates —
TENANT DATA with documented sources; NO fabricated rates — the
BR-055 family law: an unresolvable rate is the typed
SPEND_RATE_UNRESOLVED refusal, fail-closed) + **the mileage rates
register** (the effective-dated per-kilometre register with the same
documented-source law) + **the per-diem settlement reconciliation
read** (advance ↔ claims ↔ entitlement with the variance handling —
refund due / additional payout, the 038 pattern's own variance law;
the claims linked through the step-1 travel_request_id join; the
entitlement = the trip's calendar days × the resolved policy rate at
the departure date, the grade caller-declared — the employees
registry carries no grade, never invented) + the completion act (the
gate: the advance custody SETTLED or none linked — a request never
completes over an open advance); the routes on the W-52-seeded
treasury.employee_spend.manage key (zero new keys, the drift stays
380 = 380); the spend-registers DB spec (the bridged lifecycle arms +
the no-fabricated-rate refusals + the settlement arithmetic).

The declared follow-ups carried at the wave map: step 3 the mileage
claim kind on the claims engine (the effective-dated rate lookup at
the claim date + the odometer law + the vehicles registry evidence)
· step 4 the corporate cards (the register + the statement import
riding the bank_statements machinery on the CARD-type accounts + the
statement-line → claim splitting with the business/personal + VAT
rules + the card-charge reconciliation surface extending T-09/T-10 +
the split payment allocments T-13) · the closure (the wave's exit
battery + the ledger notes + the evidence envelope). Then the web
plane W-63 · the report contracts W-64 (ALL PIN SITES TOGETHER) ·
the proof pack W-65 · the docs + gates + closure W-66.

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
