# Next Action

> **Status:** LIVING DOCUMENT — updated at every phase completion · **Updated:** 2026-12-02 (PHASE-053 W-55 THE SEGMENT STATEMENTS + THE COMPARE delivered — acceptance #5 GREEN; the honest catch: the W-54 ledger-flip omission recorded late at W-55, dated, disclosed at the acceptance ledger's W-54 note)

## The single next action

**PHASE-053 W-56 — NETTING (T-07) OPENS** on the W-55 delivery head (the
owner's standing orders carried: «عند الانتهاء من أي خطوة ادفعها إلى
المستودع» — every completed step pushed at its own commit — and «تسليم لا
قبول» — delivery, never acceptance): the netting document lifecycle through
the approval gate (the partner_netting_document trigger — the 0136
widening's own member, the WorkflowGateway binding) + **the paired
subledger application on both sides** (the AR document's application row +
the AP document's application row, ONE transaction — D-08) + **G-69's
zero-sum** (a netting document's applications sum to ZERO on both
subledgers — the AR applications' Σ = the AP applications' Σ = the
document's net figure) + the partial application (the remaining balances
age on) + **the currency handling** (the netting document carries ONE
currency — the partner's settlement currency; mixed-currency pairs convert
at the document rate with the FX difference riding the platform's
realized-FX account mapping, never a fabricated rate) + the period guards
(both sides' open items in OPEN periods — the typed PERIOD_CLOSED refusal)
+ the netting statement's report queries (the D-17 contract
`treasury.netting-statement` itself is W-64's — this wave delivers the
service-layer queries). **Exit:** acceptance #6 GREEN (the dual-role
partner's AR/AP offset through the netting document whose applications sum
to zero on both subledgers; the partial + currency cases covered — the
G-69 golden with the MANDATORY failure pack stands at W-65 per the
criterion's own wave map). Read [PHASE-053.md](../implementation/phases/PHASE-053.md)
§2 items 5 + the master plan `agent-ctx/PHASE-053-MASTER-PLAN.md` §3 W-56
first. NOT production approval — تسليم لا قبول.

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
