# Period Closing

> **Status:** STABLE · **Owner:** Accounting Domain Architecture · **Updated:** 2026-12-21 (PHASE-068 W-331 — §2b the accrual auto-reversal section: the W-324 close-checklist integration — the new REVIEW item «Monthly accruals generated and the auto-reversal pairs verified (BR-119)» [the SIXTH process review] + the section read `GET /api/v1/accounting/accruals/close-checklist` — what released / what remains / what reverses tomorrow, the BLOCKED orphan listing, the overdue catch-up) · 2026-11-07

Fiscal calendar, period states, close checklist, and year-end procedures.

## 1. Fiscal calendar

- Fiscal year: start/end dates (default: Gregorian January–December; configurable start
  month at tenant creation). Year creates 12 monthly periods automatically
  (`fiscal_periods` with start/end, status).
- Period states: `OPEN` → `SOFT_CLOSED` (warning banner; posting allowed with permission
  `accounting.periods.post_to_soft_closed` + reason) → `LOCKED` (no posting — enforced
  by the posting engine, INV-011). Special periods: `OPENING` (the tenant's opening
  balance period before go-live) and `CLOSING` (year-end adjustment period if used).
- Only `accounting.period_close` roles may change states; every transition is audited.

## 2. Month-end close checklist (system-verified, human-approved)

The close workspace renders the checklist from live checks:

1. All subledgers reconciled to control accounts (AR, AP, inventory, VAT, cash/bank) —
   automated reconciliation jobs green ([RECONCILIATION.md](RECONCILIATION.md)).
2. Unposted drafts in the period: listed, acknowledged (blocked from posting after lock
   anyway; the checklist surfaces them for explicit disposition).
3. Bank reconciliations completed for all bank/cash accounts.
4. Recurring journals generated (or explicitly skipped with reason).
5. FX revaluation run or explicitly waived (multi-currency tenants).
6. Stock counts pending variance review: zero (or waived with reason).
7. Tax summary for the period verified (VAT return draft matches GL tax accounts).
8. Depreciation run POSTED for the closing period (advisory, PHASE-026 — a DRAFT or
   missing run warns, never blocks: late-registered assets legitimately depreciate in a
   later period; the item is NOT_APPLICABLE when the tenant holds no live assets).

Closing actions: mark checklist reviewed → set `SOFT_CLOSED` → (after final review, e.g.,
audit adjustments) set `LOCKED`. The period may be re-opened only by
`accounting.periods.reopen` with reason + audit, and the reopen window is monitored
(alert on reopen of a period older than 2 months — anti-fraud control).

### 2a. The tenant's persisted close plan (PHASE-053 W-62 — the closing checklist + the group close)

The live checklist above renders as the tenant's own PERSISTED close
plan per period (`closing_checklists` + `closing_checklist_items`, the
0146 registers — ONE plan per (tenant, fiscal period)): seeded from
the close-plan template (the ten reconciliation kinds + the process
reviews — three at PHASE-053, FOUR since PHASE-061 W-197: the G-78
gift-card liability reconciliation review, verified against the
`pos.gift-card-liability` report's block-on-fail GL-vs-register tie —
JOURNAL_RULES G-78 + note 30; **FIVE since PHASE-066 W-293: the IAS 1
going-concern assessment review** — the period's going-concern
assessment [indicator checklist + management evaluation + evidence
incl. the cash-flow-forecast link] completed on the
`/api/v1/ifrs/going-concern` register, the conclusion feeding the
statements' basis of preparation; a REVIEW item by construction —
the actor verifies with evidence or waives with reason, never a
hidden engine gate; all blocking), the console overlays the LIVE state
(the same `reconciliation.latestRuns` read the PC-04 lock gate uses —
zero parallel computation), the VERIFY act stamps a reconciliation
item ONLY over a green live run (the typed refusals
`CLOSING_VERIFICATION_REFUSED` / `RECONCILIATION_BROKEN` carrying the
diffCount), the WAIVE act demands its reason (1–2000), and THE CLOSE
ACT refuses over an unverified blocking item
(`CHECKLIST_NOT_SATISFIED` naming the offender) then drives the
STANDING ladder (soft-close → lock — the frozen machinery) and lands
the plan COMPLETED. A reopened period RE-ARMS the completed plan (the
audit trail's `closing_checklist_rearmed` row); a LOCKED period never
re-arms. **The group close (A-04)** orchestrates read-only across the
consolidation group's members (MEMBER_CLOSE → PARENT_ELIMINATIONS →
PARENT_CLOSE, the readiness chips + the open G-70 vouchers named — an
advisory read with an audit row per cross-tenant read, ZERO
cross-tenant writes by construction).

### 2b. The accrual auto-reversal section (PHASE-068 W-324 — BR-119/G-91)

**The new REVIEW item** on the standing close plan — SIX process reviews
since PHASE-068 W-324: «Monthly accruals generated and the auto-reversal
pairs verified (BR-119)» — the actor's own verification with evidence, the
standing REVIEW shape (the engine NEVER hides a close-blocking gate): the
close-run sweep (`POST /api/v1/accounting/accrual-runs` — every ACTIVE
`AT_CLOSE` template due in the period) generates the accrual DRAFTs through
the STANDING recurring-journal machinery, each DRAFT riding the EXISTING
approval path (submit → approve → post — the SoD law creator ≠ poster),
and the period-start reversal run posts the EXACT MIRROR on the first day of
the next period (both legs exactly once, the pair netting ZERO).

**The section read** (`GET /api/v1/accounting/accruals/close-checklist` —
rendered on the W-330 console's accrual board): what released, what
remains, and what reverses tomorrow over the same registers the checklist
item verifies — the pending templates (ACTIVE `AT_CLOSE`, the current
period due) · the generated accruals (DRAFT · awaiting approval · posted,
the pair stamps per leg) · the reversals scheduled for the next period's
first day + the through-history scan's overdue catch-up (the missed pairs
kept caught, never stranded), the honest full history. A still-DRAFT
accrual whose reversal has come due is listed BLOCKED (the orphan — the
typed `ACCRUAL_REVERSAL_ORPHANED` refusal; the reversal NEVER posts without
its posted accrual). The pinned batteries:
`__db__/accounting/closing-checklist.db.spec` (the standing checklist
battery the new REVIEW item rides) + `__db__/accounting/accrual-auto-reversal.db.spec`
(the pair at the real floor over PostgreSQL 16).

## 3. Year-end close

1. Precondition: all periods of the year `LOCKED` except the optional `CLOSING` period.
2. The system generates the **closing entry** (source: `year_end_close`, one per year):
   - DR all REVENUE accounts (with balances) · CR `CLOSING` summary
   - CR all EXPENSE accounts (with balances) · DR `CLOSING` summary
   - Net result transfers: net profit → DR `CLOSING` · CR `RETAINED_EARNINGS`
     (net loss reversed).
3. The closing entry posts into a designated year-end period; it is itself reversible as
   a unit (`year_end_close:reverse`) if corrections are discovered — the system then
   regenerates it; individual line edits are impossible.
4. Prior-year comparatives in financial statements read from posted history; statements
   for prior years must never change (immutability). If a prior-year error is material,
   the correction posts in the current period with full memo/disclosure — never by
   restating posted history (directive §5: no silent modification).

## 4. Opening a new year

- Creating fiscal year N+1 is allowed while N is still open (business continues);
  posting into N+1 before closing N is normal. Retained earnings lines reflect
  "unaudited" until the N closing entry posts — statements label this state.
- Period creation is idempotent and generates no journal effects.

## 5. Audit and controls

- All close-related state changes + checklist reviews are audit events with actor.
- The close workspace is a designed page archetype ([../ui/PAGE_ARCHETYPES.md](../ui/PAGE_ARCHETYPES.md))
  showing real-time checklist status; completion evidence (reconciliation run IDs) is
  stored with the period close record.
