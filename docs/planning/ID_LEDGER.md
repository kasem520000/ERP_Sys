# ID Ledger — Canonical Identifier Reservations (G / INV / BR)

> **Status:** ACTIVE · **Created:** 2026-11-13 (the PHASE-044 post-closure audit
> wave — before PHASE-043 starts) · **Checker:** `pnpm check:id-ledger`
> (`scripts/check-id-ledger.ts`, self-test: `pnpm check:id-ledger -- --self-test`)
> · **Rule zero:** an IMPLEMENTED id is NEVER renumbered — corrections ride
> errata notes, not renumbering.

## 1. Sources of truth (what "implemented" means)

The checker parses the three canon documents at run time — the ledger never
duplicates their rows, only counts them for the operator:

| Family | Canon document | Row shape | Implemented through |
|---|---|---|---|
| Goldens `G-xx` | [../accounting/JOURNAL_RULES.md](../accounting/JOURNAL_RULES.md) §7 | `\| G-xx \| … \| PHASE-0yy \|` | G-01…G-79 + G-81…G-88 (through PHASE-067 W-314; the G-80 slot EXCLUDED BY DESIGN — the 063 shift's own record) |
| Invariants `INV-xxx` | [../accounting/ACCOUNTING_INVARIANTS.md](../accounting/ACCOUNTING_INVARIANTS.md) | `\| INV-xxx \| … \|` | INV-001…INV-045 (through PHASE-064 W-250) |
| Business rules `BR-xxx` | [../product/BUSINESS_RULES.md](../product/BUSINESS_RULES.md) §"the register" | `\| BR-xxx \| … \|` | BR-001…BR-116 (through PHASE-067 W-314) |

## 2. Reservations (the coordinated ladder — 2026-11-13)

The plan documents were authored 2026-11-10 with per-phase id guesses that the
039–044 waves then consumed (the 042/044 precedent: final numbers are taken at
implementation time from the next FREE slot). This table is the single
coordinated reservation: it shifts every future claim onto the next free
slots after the implemented inventory, with NO gaps and NO overlaps inside a
family. A phase may take FEWER slots than reserved (scope cut at
implementation); it may never take another phase's slot.

*(2026-11-13, wave 2 errata: the descriptive names in this table were
re-verified against the actual phase-doc titles — 046 HR Payroll, 047 HR
Growth, 048 Projects & Contracting, 049 CMMS, 053 Accounting Depth &
Treasury, 054 Tax & Corporate Compliance, 057 BI & Analytics, 058 Enterprise
Identity & Governance, 059 Platform Operations & Trust, 060 Sales & CRM
Depth, 061 POS & Retail Depth, 062 UX Excellence & Document Design, 063 Gulf
& Arabic Differentiators. The reservations themselves are UNCHANGED — name
corrections never move a slot.)*

| Phase | Goldens | Invariants | Business rules | Was (the stale plan) |
|---|---|---|---|---|
| ~~PHASE-043 (MRP)~~ **DELIVERED 2026-11-13** — its slots are now IMPLEMENTED (G-47…G-49 · INV-030 · BR-078…080; see §1) and no longer reservations | — | — | — | G-44…G-46 · INV-028 · BR-061…063 (all consumed by 039–044) |
| ~~PHASE-045 (HR Core)~~ **DELIVERED 2026-11-16** — its slots are now IMPLEMENTED (G-50…G-51 · INV-031 · BR-082…084; see §1) and no longer reservations | — | — | — | ~~BR-081…BR-083~~ (BR-081 taken by the 043-completion round — the reservation hard protection, re-coordinated 2026-11-14; the original plan's BR-068…070 were already consumed by 039–042) |
| ~~PHASE-046 (HR Payroll)~~ **DELIVERED 2026-11-17** — its slots are now IMPLEMENTED (G-52…G-54 · INV-032 · BR-085…087; see §1) and no longer reservations | — | — | — | G-53…G-55 · INV-031 · BR-071…073 (consumed by 039–042/044); ~~BR-084…086~~ shifted +1 by the 043-completion round's BR-081 (re-coordinated 2026-11-14) |
| ~~PHASE-047 (HR Growth)~~ **DELIVERED 2026-11-19** — its slots are now IMPLEMENTED (BR-088…091; see §1 — the phase is LEDGER-FREE by design: no G/INV reservations, the four BR laws are the phase doc's own + amendment A-2's confirmed BR-091 wording) and no longer reservations | — | — | — | BR-057…060 (consumed by 036/037); ~~BR-087…090~~ shifted +1 by the 043-completion round's BR-081 (re-coordinated 2026-11-14) |
| ~~PHASE-048 (Projects & Contracting)~~ **DELIVERED 2026-11-21** — its slots are now IMPLEMENTED (G-55…G-58 · INV-033 · BR-092…096; see §1 — the D-18 wordings binding at approval, carried into the canon at the W-15 closure) and no longer reservations | — | — | — | G-56…G-59 · INV-032 · BR-061…065 (consumed by 037–040); shifted +1 by the 043-completion round's BR-081 (re-coordinated 2026-11-14) |
| ~~PHASE-049 (CMMS)~~ **DELIVERED 2026-11-22** — its slots are now IMPLEMENTED (G-59…G-61 · INV-034 · BR-097…BR-100; see §1 — the W-23 canon rows binding at the closure: JOURNAL_RULES notes 19 · ACCOUNTING_INVARIANTS INV-034 · BUSINESS_RULES the BR-097…BR-100 section) and no longer reservations | — | — | — | G-60…G-62 · INV-033 · BR-066…069 (consumed by 040/042); shifted +1 by the 043-completion round's BR-081 (re-coordinated 2026-11-14) |
| ~~PHASE-050 (QMS)~~ **DELIVERED 2026-11-23** — its slots are now IMPLEMENTED (G-62…G-63 · INV-035 · BR-101…BR-104; see §1 — the W-32 canon rows binding at the closure: JOURNAL_RULES notes 20 · ACCOUNTING_INVARIANTS INV-035 · BUSINESS_RULES the BR-101…BR-104 section) and no longer reservations | — | — | — | G-63…G-64 · INV-034 · BR-070…073 (consumed by 042/044); shifted +1 by the 043-completion round's BR-081 (re-coordinated 2026-11-14) |
| ~~PHASE-051 (FTL)~~ **DELIVERED 2026-11-26** — its slots are now IMPLEMENTED (G-64…G-66 · INV-036 · BR-105…BR-108; see §1 — the W-42 canon rows binding at the closure: JOURNAL_RULES notes 21 · ACCOUNTING_INVARIANTS INV-036 · BUSINESS_RULES the BR-105…BR-108 section) and no longer reservations | — | — | — | G-65…G-67 · INV-035 · BR-074…077 (consumed by 044); shifted +1 by the 043-completion round's BR-081 (re-coordinated 2026-11-14) |
| ~~PHASE-052 (Workflow)~~ **DELIVERED 2026-11-28** — its slots are now IMPLEMENTED (G-67 · INV-037; NO BR — the 052 row carries none by the phase document §2 own scope; see §1 — the W-51 canon rows binding at the closure: JOURNAL_RULES G-67 + note 22 · ACCOUNTING_INVARIANTS INV-037 · the new BUSINESS_WORKFLOWS.md intake) and no longer reservations | — | — | — | G-68 · INV-036 (consumed by 053) |
| ~~PHASE-053 (Accounting Depth & Treasury)~~ **DELIVERED 2026-12-04** — its slots are now IMPLEMENTED (G-68…G-70 · INV-038; NO BR — the 053 row carries none by the plan §0a ruling (هـ); see §1 — the W-66 canon rows binding at the closure: JOURNAL_RULES G-68…G-70 + note 23 · ACCOUNTING_INVARIANTS INV-038 · the DR-053-01/02 decision records) and no longer reservations | — | — | — | G-71…G-72 · INV-039 (reserved for 054) |
| ~~PHASE-054 (Tax & Corporate Compliance)~~ **DELIVERED 2026-12-05** — its slots are now IMPLEMENTED (G-71…G-72 · INV-039; NO BR — the 054 plan §0a's own ruling «لا كتابة خارجها»); see §1 — the W-81 canon rows binding at the closure: JOURNAL_RULES G-71…G-72 + note 24 · ACCOUNTING_INVARIANTS INV-039 · the GATE-discipline decision records) and no longer reservations | — | — | — | G-72…G-73 · INV-038 (the stale plan, consumed by the re-coordination) |
| ~~PHASE-055 (API platform)~~ **DELIVERED 2026-12-06** — its slots are now IMPLEMENTED (INV-040; NO G, NO BR — the 055 plan §0a's own ruling «لا كتابة خارجها»; see §1 — the W-94 canon rows binding at the docs wave: ACCOUNTING_INVARIANTS INV-040 + the four API canon docs OPENAPI_STRATEGY/API_VERSIONING/AUTHENTICATION/ERROR_MODEL + the catalogs' rows; THE HONEST CATCH disclosed — the flip landed ATOMIC with the canon row, the checker's own reserved-but-implemented law: the plan's W-96 flip split reconciled to the 054 W-81 atomic precedent — the W-96 closure verifies the probe (7) unmoved + the G/BR axes unchanged) and no longer reservations | — | — | — | INV-039 (the stale plan, consumed by the re-coordination) |
| ~~PHASE-056 (Payments)~~ **DELIVERED 2026-12-06 (the ledger slots — W-101/W-103)** — its G/INV slots are now IMPLEMENTED (G-73 · INV-041 at W-101 the payment reconciliation + G-74 at W-103 the BNPL capture; NO BR — the 056 row carries none by the ID_LEDGER coordination's own «لا كتابة خارجها»); the W-101/W-103 canon rows binding at the deliveries: JOURNAL_RULES G-73 + note 25 · G-74 + note 26 · ACCOUNTING_INVARIANTS INV-041) and no longer reservations | — | — | — | G-74…G-75 · INV-040 (the stale plan, consumed by the re-coordination) |
| PHASE-057 (BI & Analytics) | — | — | — | none |
| PHASE-058 (Enterprise Identity & Governance) — **INV-042 IMPLEMENTED (W-142, dated 2026-12-09, the retention law + the DSR erase; the W-142 canon row binding at the delivery: ACCOUNTING_INVARIANTS INV-042 — the canon row landed ATOMIC with the W-140/W-142 writers per the master plan §5's own letter, the 056 W-101 binding-at-the-delivery precedent)** | — | — | — | INV-041 |
| PHASE-059 (Platform Operations & Trust) | — | — | — | none |
| PHASE-060 (Sales & CRM Depth) — G-75, G-76, **INV-043 IMPLEMENTED (W-179/W-184/W-185, dated 2026-12-12 — G-75 the rebates at W-179, G-76 the drop-ship COGS timing at W-184, INV-043 the pipeline-value consistency at W-185 the forecasting wave; each canon row binding at its delivery: JOURNAL_RULES G-75 + note 27 · G-76 + note 28 · ACCOUNTING_INVARIANTS INV-043 — the 060 row's own three ids ALL delivered, لا كتابة خارجها)** | — | — | — | G-76…G-77 · INV-042 |
| PHASE-061 (POS & Retail Depth) — **G-77 IMPLEMENTED (W-194, dated 2026-12-12, the loyalty ledger equation: earned = redeemed + expired + adjusted + outstanding per account at every sweep + the GL shadow tied by construction; the W-179 canon row binding at the delivery: JOURNAL_RULES G-77 + note 29 — the ID_LEDGER's own D-20 flip, the binding-at-the-delivery precedent)** · **INV-044 IMPLEMENTED (W-196, dated 2026-12-13, the gift-card non-negative balance: the three floors — the online bound typed refusal, the offline in-bounds atomic post, the offline over-spend AUTO-REVERSAL — + the DB CHECK floor of last resort; the canon row binding at the delivery: ACCOUNTING_INVARIANTS INV-044 — the same D-20 flip precedent, ATOMIC with the W-196 writer)** · **G-78 IMPLEMENTED (W-197, dated 2026-12-13, the gift-card liability: the GIFT_CARD_LIABILITY GL balance = Σ the ACTIVE cards' outstanding balances EXACTLY at each period close — the expiry sweep's EXPIRE kind + the breakage journal (the kind's own writer, DR GIFT_CARD_LIABILITY · CR GIFT_CARD_BREAKAGE) + the close checklist review item + the pos.gift-card-liability report's block-on-fail tie; the canon row binding at the delivery: JOURNAL_RULES G-78 + note 30 — the same D-20 flip precedent, ATOMIC with the W-197 writer — the 061 row's own three ids ALL delivered, لا كتابة خارجها)** | — | — | — | G-79 · INV-045 (the 064 consumption) |
| PHASE-062 (UX Excellence & Document Design) | — | — | — | none |
| PHASE-063 (Gulf & Arabic Differentiators) — **G-79 IMPLEMENTED (W-238, dated 2026-12-15, the murabaha non-interest consistency: every murabaha/tawarruq posting set is interest-free by construction — cost + fixed markup posts to the designated markup-receivable and Islamic-finance-profit accounts, ZERO postings to any interest-bearing purpose, the deferred installment markup recognized ONCE and NEVER re-valued with time; the SoD law creator ≠ poster rides both the permission plane (the 0231-seeded manage/post key pair) and the register floor (the typed ISLAMIC_FINANCE_SOD_REFUSED with zero residue); the canon row binding at the delivery: JOURNAL_RULES G-79 + note 31 + the ACCOUNTING_INVARIANTS cross-reference — the 061 D-20 binding-at-the-delivery precedent, ATOMIC with the T-08 writer; the golden suite `__db__/localization/islamic-finance-g79.db.spec.ts`)** | — | — | — | G-80 |
| PHASE-064 (AI) — **INV-045 IMPLEMENTED (W-250, dated 2026-12-16, the AI guardrail invariants — the four clauses: (1) no AI subsystem holds posting authority (drafts/suggestions only), (2) human confirmation mandatory under the confirming user's own permissions + audit identity, (3) every call permission-scoped and recorded in `ai_interactions`, (4) every call's cost in `ai_cost_ledgers` with the hard-stop at the tenant cap; behind the clauses the opt-in default-OFF floor; the canon row binding at the delivery: ACCOUNTING_INVARIANTS INV-045 — the 061 D-20/063 G-79 binding-at-the-delivery precedent, ATOMIC with the T-03 settings/cost/audit writer; THE HONEST CATCH repaired at W-252: the W-250 canon row landed WITHOUT this ledger flip and the checker's own reserved-but-implemented law caught it — the 055 W-94 atomic-flip precedent re-applied in the W-252 increment, the id-ledger re-proven 0 errors)** | — | — | — | INV-044 |
| PHASE-066 (IFRS Advanced Compliance I) — **the D-09 claims ALL IMPLEMENTED at W-296 (dated 2026-12-19, the goldens canon wave — the four goldens G-81 (the impairment loss posting) + G-82 (the capped reversal) + G-83 (the provision addition/use/release movements) + G-84 (the ECL charge/release) bind at JOURNAL_RULES §7's canon rows + note 32, their worked examples + failure packs pinned live by the writer waves' own DB suites [impairment 15/15 · provisions 14/14 · ecl 10/10, the W-290/W-292/W-294 dedicated tenants]; the BRs BR-109 (the impairment reversal cap) + BR-110 (the provision recognition gate) + BR-111 (the grant forfeiture flip) + BR-112 (the HFS reversal cap) + BR-113 (the ECL worksheet law) land in BUSINESS_RULES the SAME increment — the 051 W-42 canon-rows precedent, brought mid-phase at the writer's own wave per D-09's لا كتابة خارجها; NO INV claimed (INV-046 stays free — the posting-engine monopoly INV-001 + the no-last-write-wins D-03 laws already cover the family, cited not re-numbered); the G-80 slot stays EXCLUDED BY DESIGN — the 063 shift's own record, never assigned, never renumbered)** | — | — | — | none |
| PHASE-067 (IFRS Advanced Compliance II) — **the D-11 claims ALL IMPLEMENTED at W-314 (dated 2026-12-20, the goldens canon wave — the four goldens G-85 (the IFRS 3 combination entry) + G-86 (the SBP vesting slice) + G-87 (the DB service/interest + remeasurement) + G-88 (the hyperinflation restatement) bind at JOURNAL_RULES §7's canon rows + note 33, their worked examples + failure packs pinned live by the writer waves' own DB suites [combination-posting 13/13 · sbp 13/13 · db-plans 8/8 · hyperinflation 9/9, the W-304/W-306/W-307/W-309 dedicated tenants]; the BRs BR-114 (the PPA-completeness gate) + BR-115 (the designation-gated hyperinflation) + BR-116 (the XBRL export block) land in BUSINESS_RULES the SAME increment — the 066 W-296 canon-rows precedent, brought mid-phase at the writer's own wave per D-11's لا كتابة خارجها + the RLS A1–A10 family teeth extended at the same writer (the cross-tenant designation-gate arm + the XBRL-export-under-RLS arm); NO INV claimed (INV-046 stays free — the posting-engine monopoly INV-001 + the no-last-write-wins D-03 laws already cover the family, cited not re-numbered; INV-026 cited for the NCI reconciliation reuse, never re-numbered [D-10])** | — | — | — | none |
| PHASE-068 (Accrual Engine, Revenue Recognition & Recurring Commerce) — **the master plan's D-08 claims, each ATOMIC with its writer wave (لا كتابة خارجها — the standing NO-WRITER-YET disclosure: the numbers bind at their writer waves, never before; the 067 W-302 reservation precedent evolved: the claims listed here bind at the W-329 goldens wave, the writer surfaces of W-320 through W-328 already live by then)**: the goldens **G-89** (the deferred-release slice: DR deferred-revenue / CR revenue per period over the schedule grid) binds at the W-321 deferred-revenue writer · **G-90** (the prepaid amortization slice: DR prepaid-asset at invoice, CR → expense per slice) at the W-323 prepaid writer · **G-91** (the accrue/reverse pair: accrue at close, reverse first day of the next period, both legs exactly once each) at the W-324 auto-reversal writer · **G-92** (the recognition entry: the milestone/over-time/deliverable recognition per rule) at the W-322 recognition writer · **G-93** (the contract-balance presentation entries: the contract asset recognized > billed · the contract liability billed > recognized) at the W-328 contract-balances writer — all five JOURNAL_RULES canon rows landing with the W-329 goldens writer (the worked examples + failure packs per the discipline, the writer surfaces already live at the W-320 through W-328 writers); the BRs **BR-117** (the exactly-once period-slice guard: idempotent per period key, replay a typed rejection) + **BR-118** (amendments future periods only — the posted grid immutable) + **BR-119** (the reversal posts exactly once paired with its accrual) + **BR-120** (the metered rating floor: never rate without a priced plan line) land in BUSINESS_RULES with the W-329 writer; NO INV claimed (INV-046 stays free — the posting-engine monopoly INV-001 + the no-last-write-wins D-03 laws already cover the family, cited not re-numbered) | G-89…G-93 | — | BR-117…BR-120 | none |

**Coordination arithmetic** (the checker re-derives it): goldens — implemented
ends at G-66 (PHASE-051 delivered 2026-11-26); 049 59–61,
052 67, 053 68–70, 054 71–72,
056 73–74, 060 75–76, 061 77–78, 063 79,
066 81–84, 067 85–88 — contiguous, no overlap; **the G-80 slot EXCLUDED BY DESIGN**
(the 063 shift's own record — never assigned, never renumbered; the next
free G is G-89). Invariants —
implemented ends at INV-036 (PHASE-051 delivered); 049 034,
052 037, 053 038, 054 039, 055 040, 056 041, 058 042,
060 043, 061 044, 064 045 — contiguous. Business rules — implemented ends at
BR-113 (PHASE-066 W-296); 049 097–100, 066 109–113, 067 114–116 — contiguous (every phase
after 043 shifted +1 by the completion round's BR-081, re-coordinated
2026-11-14).

## 3. Cross-references (forward references between future phases)

A phase doc may reference ANOTHER future phase's reserved id when it builds on
its delivery (a reference, never a second claim). These are the blessed ones
after re-coordination — 046's references to 045's second golden move from the
stale G-52 to **G-51** (045's new reservation):

| In phase | References | Owned by |
|---|---|---|
| PHASE-046 | G-51 (045's leave-encashment settlement golden) | PHASE-045 |

## 4. Conventions

1. **Claim vs reference.** A CLAIM is a phase doc statement that the phase
   WILL ADD an id ("goldens G-xx… added to", "BUSINESS_RULES gains BR-xx…",
   "invariant INV-xx added", "Golden suites G-xx/G-yy with failure packs" in a
   task row). A REFERENCE is any other mention ("reuses the G-13/G-14 shapes",
   "excluded by design — G-80", "the BR-063 one-award law"). The checker's
   claim-context patterns implement this split **per CLAUSE, not per
   paragraph** (the wave-3 fix): the 043/045/046 posting-canon shape is ONE
   logical unit holding BOTH an old-plan reference note ("… — the original
   plan's G-44…G-46/INV-028/BR-061…063 predate …): ") and the phase's new
   claims ("goldens G-47 (…), G-48 (…) added to JOURNAL_RULES §7") — each
   clause is judged by its OWN markers (a marker-less clause inherits the
   unit verdict; an id within ±45 chars of a reference-only marker inside a
   claim clause — "… as the extension of the G-29 family" — stays a
   reference). A reference-only marker in one clause NEVER demotes another
   clause's claim: swapping a claim sentence's id for an implemented one is
   a STALE claim, caught at its file:line.
2. **Validity (the owner-based claim law — the 043-audit fix).** A claim of
   id X in phase P is judged by WHO owns X, never by P's delivery status:
   X implemented & owned by P → P's legitimate historical record (valid);
   X implemented & owned by another phase → STALE claim (the id already
   shipped under a different meaning — caught for ANY phase status; a
   delivered doc claiming a live golden of another phase is exactly the
   9b shape); X implemented with UNKNOWN ownership (the pre-ledger corpus —
   the INV/BR canon rows carry no per-row phase cell, and the G-01…20
   battery rows predate this ledger) → STALE for a FUTURE phase only (its
   ids are reserved, never implemented — a future claimant is provably
   wrong), conservative pass for delivered/unlisted phases (their own
   historical claims are indistinguishable from drift without ownership
   data — the honest boundary); X reserved by P → valid (P's live
   reservation); X reserved by another phase → CONFLICT; X in no ledger
   state → claim-unreserved. Ownership resolution: the canon's per-row
   `PHASE-0xx` cell (the G-21+ JOURNAL_RULES §7 rows), else the DELIVERED
   rows of §2 (the canonical record for every phase delivered after this
   ledger's creation — each delivered phase's row names its ids in the
   first cell). A reference is valid iff X is implemented or reserved by
   any phase; references to ids in NO ledger state surface as warnings
   (typos, stale cross-refs — reviewed by hand).
3. **Final numbers at implementation.** A reservation may shrink (scope cut);
   a phase takes the next free slot when it needs MORE than reserved — the
   implementing commit updates this ledger in the same change (the
   definitions, tests, acceptance criteria, and dependent references move
   together, per the audit's instruction).
4. **No renumbering implemented records.** Ever. Corrections to implemented
   ids ride errata notes in the owning documents.
5. **Shorthand ranges.** Both `G-47…G-50` and `BR-068…070` forms expand to
   their full spans (the checker understands both).

## 5. The check protocol

- `pnpm check:id-ledger` — parses the canon docs (§1) + this ledger's §2/§3 +
  every `docs/implementation/phases/PHASE-*.md`, expands the shorthand ranges,
  classifies claims vs references, and fails (exit 1) on: a stale claim (an
  implemented id claimed as new), a reservation overlap, a claim outside its
  phase's reservation, or a §3 cross-reference that does not resolve.
- `pnpm check:id-ledger -- --self-test` — injects SYNTHETIC-FIXTURE probes
  (the 043-audit fix: probes 1/5/8 now carry their own synthetic
  reservation world — ids in the 880+ range no canon will ever reach and
  synthetic phases — so they can never break on a real phase's delivery;
  probes 9/9b/9c/9d replay the REAL 043/045/046 posting-canon paragraphs
  and hold under the owner-based law across BOTH statuses of their
  phases): the clean text claims its reserved ids with the old-plan note
  staying references, and the mutated claim sentence (G-47/G-50/G-52 → the
  implemented G-44) is REJECTED as a stale claim while the same G-44 inside
  the old-plan note remains a legitimate reference. The negative proof on
  the REAL scan path: mutating PHASE-043.md's T-17 claim G-47→G-44 fails
  the plain scan with `stale-claim … already implemented (PHASE-044)`. The
  self-test rides the local gate AND the CI quality job (the 043-audit fix
  — CI previously never ran this check).
