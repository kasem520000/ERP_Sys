# Next Action

> **Status:** LIVING DOCUMENT — updated at every phase completion · **Updated:** 2026-12-03 (PHASE-053 W-60 step 1 — THE BANK GUARANTEES + THE EIGHTH STANDING ISOLATE delivered at `1e4c081`; the register arms GREEN; the remaining W-60 registers open)

## The single next action

**PHASE-053 W-60 — THE TREASURY REGISTERS (T-10) CONTINUES** on the
step-1 head `1e4c081` (step 1 delivered: the bank guarantees register +
THE EIGHTH standing isolate — the disjoint 30/14/7/1 ladder + the
DB-clock law + the structural dedupe + the terminus + the seal + the
`treasury` notifications category at migration 0143 (the union 20 → 21,
WITH the writer) + the six routes; the battery green: the 143-chain
from zero twice · ROUTE_PERMISSIONS 1,284 · drift 380 = 380). THE
REMAINING REGISTERS (the owner's standing orders carried: «عند
الانتهاء من أي خطوة ادفعها إلى المستودع» — every completed step
pushed at its own commit — and «تسليم لا قبول»): the vault registers +
the vault transactions (the safes with custody assignment + the
multi-currency cash boxes — the balances per currency per box, the
decimal discipline preserved; the movements ride the cash_movements
source widening — 'vault_transaction' joins the source vocabulary —
never a parallel ledger) + **the `cash_accounts` banking columns' family
goes live on the surfaces** (the 0139 columns: IBAN · SWIFT · bank ·
branch · account number — the AccountService open/update paths + the
routes carry the family) + **the inter-account transfer netting with
the in-transit clearing account** (T-06 — the transfer's two legs + the
clearing leg through the existing G-12 transfer machinery extended; the
in-transit account a purpose-mapped CoA slot); exit **acceptance #8's
register arms green** (the vault transactions · the multi-currency
boxes · the transfers with the clearing leg) + the wave's closure
ledger notes (the acceptance ledger's dated W-60 note · the status
flips · the evidence envelope).

The declared follow-ups carried at the wave map: the web plane W-63
(the forecast boards + the position dashboard + the voucher UI + the
IC-trade boards + the counterparty leg inbox + the book picker + the
reconciliation report's screen) · the report contracts W-64 (ALL PIN
SITES TOGETHER — the `treasury.cash-position` contract included) ·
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
