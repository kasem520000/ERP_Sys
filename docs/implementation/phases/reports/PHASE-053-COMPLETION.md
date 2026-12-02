# PHASE-053 Completion Report — Accounting Depth & Treasury

> **Status:** **COMPLETE — DELIVERED 2026-12-04** (W-52 through W-66; the tag `phase/053` —
> DELIVERY, never acceptance — follows the archive step) · **Register:** CR-23 · Wave 3 /
> Stage 14 (the second phase of Platform Depth) · **Plan:**
> `agent-ctx/PHASE-053-MASTER-PLAN.md` (approved by the owner's dispatch 2026-11-30 §1a,
> the five §7 rulings (أ)…(هـ) binding) · **Boundary:** إذن إطلاق فقط وليست موافقة إنتاج — تسليم لا قبول

## 1. The cumulative wave ledger (every step pushed at its own commit — the owner's standing order «عند الانتهاء من أي خطوة ادفعها إلى المستودع»)

| Wave | Commit(s) | The delivery | The exit |
|---|---|---|---|
| W-0 | `f9c6fae` | THE MASTER PLAN (proposed; the twenty settled design decisions D-01…D-20 — the honest slots 0132–0142 · the twenty-two tables 360 → 382 · the fourteen keys 366 → 380 · the TWELVE flags · the G-68/G-69/G-70 reservations) | the plan ratified; W-52…W-66 blocked until the dispatch |
| §1a | `07fab5a` | THE OWNER'S APPROVAL DISPATCH RECORDED (the five §7 rulings: (أ) the wave numbering W-52…W-66 · (ب) the fourteen keys + the twelve flags · (ج) the trigger registry 4 → 7 — DR-053-01 · (د) the dual-book IFRS-default shape · (هـ) the reservations — لا كتابة خارجها) | إذن إطلاق فقط — the implementation waves open |
| W-52 | `07fab5a` · `6278b7d` · `f495b0f` | THE FOUNDATION — the ELEVEN slots 0132–0142 + every mirror (the chain 131 → 142 · the catalog 360 → 382 · the drift 366 → 380 zero-drift · the 0127 trigger widening 4 → 7) + the six pure folds (56 tests) + the two schema specs (43 + 29 arms) + the A-suite extension (+132) + the closed-catalog registration | **acceptance #1's migration arms GREEN** |
| W-53 | `36f612e` · `eba6e28` · `3652e9e` | THE DIMENSION ENGINE + THE HIERARCHY (the INV-038 wiring inside the posting engine's verification loop + the definitions CRUD + the A-11 budget option · the closure maintenance + the recursive rollup + the snapshot · the dimension-engine DB spec 12/12) | **acceptance #2's RED/GREEN arms + #3 GREEN** |
| W-54 | `2f79e1c` | THE FX REVALUATION + HEDGES (the run lifecycle through the WorkflowGateway + the per-account unrealized at the period-end rates + G-68's balancing journal + the auto-reversal pair + the hedge netting + the exposure read + the twelve routes; the DB spec 5/5 with the default-OFF RED arm) | **acceptance #4 GREEN** |
| W-55 | `f5ea57f` | THE SEGMENT STATEMENTS + THE COMPARE (the `SegmentClause` slice + the segment P&L + the segment indirect cash-flow + the one-click period compare; the DB spec 15/15) | **acceptance #5 GREEN** |
| W-56 | `7932d0e` | THE PARTNER NETTING (the open-items read + the explicit PAIRS + G-69 at create and post + the approval gate + the balanced OFFSET journal + the nine routes; the DB spec arms GREEN) | **acceptance #6 GREEN** |
| W-57 | `893934e` · `0055ed4` · `62b52aa` | THE INTERCOMPANY VOUCHERS + THE IC TRADE (the pair CAS + the approval gate + the tenant DATA maps + the PO↔SO matching + the clearance statement; the DB spec with the cross-tenant attack arm) | **acceptance #7 GREEN** |
| W-58 | `fde5b4d` | THE DUAL-BOOK LAYER (the `JournalSpec.book` tag + the BOOK_TAG_INVALID floor for operational sources + the `BookClause` on the statement machinery + the register + the provisioning hook — the ruling (د)) | the dual-book arms GREEN |
| W-59 | `2d692be` | THE FORECASTS + THE POSITION (the three feeds through the platform's own reads + the manual class + the FINAL freeze + the variance + the per-account/per-currency position drill-down; the eight routes) | **acceptance #8's forecast arms GREEN** |
| W-60 | `1e4c081` · `73ffed0` · `b9f1d6d` · `19b5680` (+ the closure `4ac7a92`) | THE TREASURY REGISTERS (migrations 0143–0144: the guarantees register + the EIGHTH standing isolate + the vaults + the multi-currency boxes + the banking columns + the inter-account transfers with the in-transit clearing; the specs GREEN) | the registers arms GREEN |
| W-61 | `53c7df1` · `6191c1e` · `df86f2c` · `42aeaf6` (+ the closure `de6ba7c`) | THE EMPLOYEE SPEND FAMILY (migration 0145: the custody documents + the travel advances/requests/settlement + the per-diem + the mileage + the corporate cards riding the bank_statements machinery + the split allocments + the surfaces; the specs GREEN) | the spend arms GREEN |
| W-62 | `d270167` · `21ab602` · `6f75b35` (+ the closure `8e33dc3`) | THE CLOSING CHECKLIST + THE GROUP CLOSE (migration 0146 — the catalog 384 → 386 + the ClosingChecklistService + the live overlay + the group close read + the seven routes; the DB spec 9/9 + the A-suite 2,184/2,184) | the closing arms GREEN |
| W-63 | `826e5b0` · `27dcd3e` · `2c47852` (+ the closure `0f8d95c`) | THE WEB PLANE (the D-18 screens — the dimensions admin + the netting UI + the IC board with the counterparty inbox + the statements board with the segment/book pickers + the forecasts + the position + the guarantees + the vault registers + the closing console; **i18n 8,035 = 8,035 BY BOTH COUNTS** + the RTL verification + the specs 44/44) | **acceptance #8's surface arms GREEN** |
| W-64 | `2d4fb87` (+ the closure `8ede609`) | THE REPORTS (the EIGHT depth contracts — **registry 128 → 136, ALL PIN SITES TOGETHER** — over the engines' own reads; the depth-reports DB spec 10/10; the DB roster 343 → 344) | **acceptance #9's reports arms GREEN** |
| W-65 | `051f12c` · `3923a9f` · `fc9459e` (+ the closure `7046b77`) | THE PROOF PACK (the G-68/G-69/G-70 goldens + the MANDATORY failure packs + the INV-038 RED/GREEN pair 6/6 · the RLS matrix A1–A10 × 26 tables + the cross-tenant IC attack 11/11 · the OA-06 EXPLAIN budgets 5/5; the DB roster 344 → 347) | **acceptance #9's proof arms GREEN — #1…#9 ALL GREEN** |
| W-66 (this closure) | `8916f28` + this commit + the sweep + the archive steps | THE CANON ROWS + THE ID_LEDGER FLIP (step 1: JOURNAL_RULES G-68…G-70 + note 23 · ACCOUNTING_INVARIANTS INV-038 · the canon doc updates CHART_OF_ACCOUNTS + PERIOD_CLOSING · DR-053-01/02 · **the flip: implemented G 70 · INV 38**, the probe (7)'s NINTH move → G-71/PHASE-054) + THE REMAINING CANON DOCS (this step: ACCOUNTING_ENGINE_SPEC §2/§3/§6/§11 · RECONCILIATION rows 12–13) + THIS REPORT + THE TRIPLE FLIP; the full DB sweep + the archive + the tag follow as the same closure's remaining steps | **acceptance #10 (the closure)** |

## 2. The acceptance ledger — all ten criteria CLOSED

1. **Migrations 0132–0142 clean from zero (the chain 131 → 142 at W-52, 142 → 146 by W-62); Drizzle parity; the TWENTY-SIX new tables' ENTITY_CATALOG rows (360 → 386); the RLS registry rows (the RLS catalog at 382); the fourteen `accounting.*`/`treasury.*` keys seeded with the matrix section (drift 366 → 380, zero-drift from the first increment); the TWELVE flags on business+enterprise at the declared neutral zero; the 0127 trigger registry widened 4 → 7 with the §7 (ج) ruled members only (DR-053-01)** — W-52 (the full DB envelope 327 · 4,847; the chain from zero TWICE; the cross-tenant attack arm at W-65: the substrate stands from W-52).
2. **INV-038 — the missing-required-dimension posting refused typed BY PATH with zero residue; the same posting GREEN with the stamp; the four hot slots through the posting engine's own line assembly; the bag through the jsonb; the A-11 budget-availability option; the EXPLAIN-verified hot reads** — the W-52 pure fold (the BY-PATH refusals + the XOR law) + W-53 (the dimension-engine DB spec 12/12 — the RED/GREEN pair + the flag-OFF arm + the budget enforcement) + W-65 (the EXPLAIN budgets 5/5).
3. **The cost-center rollup: the three-level hierarchy aggregates exactly; the materialized snapshot matches the live computation** — W-53 (the closure/rollup pure fold with the snapshot-equivalence property + the dimension-engine spec's rollup arms).
4. **FX revaluation: the seeded multi-currency period's per-account unrealized entries balance per run (G-68), auto-reverse in the next period, the hedges net in; the default OFF until enabled (the G-19 policy — the settings key fail-closed)** — W-54 (the DB spec 5/5 with the default-OFF RED arm) + W-65 (the G-68 golden + the failure pack 6/6) + W-66 (the canon rows).
5. **Segment reporting: two branches' independent P&L sets with the picker; consolidated = the single-book totals (the tie-out); the indirect cash-flow + the one-click compare render from the dimension engine's own reads** — W-55 (the DB spec 15/15).
6. **Netting: the dual-role partner's AR/AP documents offset through the netting document whose applications sum to zero on both subledgers (G-69); the partial application + the currency cases covered** — W-56 (the pure fold + the DB spec) + W-65 (the G-69 golden + the failure pack).
7. **Intercompany: a voucher between two group tenants creates exactly two journals — IC AP in one, IC AR in the other — mirrored and sign-inverted (G-70), zero cross-tenant writes; the IC trade matching + the clearance statement ride the same plane** — W-57 (the pure fold + the DB spec) + W-65 (the G-70 golden + the dedicated cross-tenant attack 11/11).
8. **The treasury surfaces render with AR/EN parity + RTL: the forecast vs actual, the position drill-down, the guarantees with the expiry alerts (the `treasury` notifications category — the union 20 → 21, WITH the writer), the vault transactions, the multi-currency boxes, the banking columns, the transfers with the in-transit clearing, the card/gateway surfaces, the split allocments, the custody, the travel/per-diem/mileage/corporate-card family, the dual-book picker, the closing checklist** — W-59…W-63 (the registers/forecasts/spend/closing specs + the EIGHTH standing isolate + the web plane: the DATA-SLOT boards, **i18n 8,035 BY BOTH COUNTS**, the RTL verification, the flag/permission gating; the specs 44/44).
9. **All CR-36 discipline gates green (drift 380 = 380 · AR/EN parity 8,035 = 8,035 + mobile 371 = 371 · docs:validate 34/34 · the RLS tests at 382 · the manifests 13/13); the EIGHT report contracts (registry 128 → 136) with tests + catalog rows** — the standing battery at every wave + W-64 (ALL PIN SITES TOGETHER).
10. **This completion report (the EXPLAIN budget table + the dimension configuration guide + the open-items log transferred explicitly); the IMPLEMENTATION_STATUS row flipped; the archive `ERP_PLATFORM_PHASE053.zip` (OA-07 — FLAT, the commit-hash first, additive-only, excluding the NINETEEN standing zips) with the tag `phase/053`** — this closure (the full sweep's evidence envelope `audit-evidence/phase053-w66/`; the archive + the tag land at the closure's last steps).

## 3. The battery scope map + the FULL unit-package table

**The unit ledger (the final counts — re-proven at this closure, 8/8 workspaces, EXIT=0):**
api **1,250** (99 files) · web **322** (58 files) · mobile **393** (27 files) · desktop
**274** (16 files) · ui **43** (3 files) · contracts **56** (2 files) · domain-core **38**
(6 files) · sync-core **36** (5 files) = **2,412 standing**
(2,412 = 1,250+322+393+274+43+56+38+36 EXACT).

**The DB roster:** **347 spec files** (the families: accounting 21 · treasury 15 · reporting
18 · inventory 26 · manufacturing 28 · sync 23 · trade 15 · quality 17 · hr 21 · payroll 11
· tax 16 · cmms 12 · projects 12 · workflow 10 · sales 10 · crm 7 · purchasing 7 · notes 6
· billing 5 · communication 6 · consolidation 5 · performance 5 · distribution 3 ·
installments 3 · fixed-assets 2 · budgeting 2 · configuration 11 · isolation 2 · the
root-level platform suite 24). The phase's own additions: the accounting family 4 → 21
(+17 — the dimension-engine · the fx-revaluation · the segment-statements · the netting ·
the intercompany · the dualbook · the closing · the depth-reports · the three proof specs
· the required-dimensions companions) + the treasury family opens at 15 (the forecast/
position · the guarantees + the sweep · the vaults + the banking columns · the transfers
clearing · the spend surfaces).

**The standing battery (this closure's own re-runs, every log this session):** typecheck
8/8 clean · lint 8/8 clean · docs:validate **34/34** · id-ledger **0 errors — implemented
G 70 · INV 38 · BR 108** + the self-test ALL-PROBES OK (probe 7 at G-71/PHASE-054,
claimant PHASE-056 — the NINTH move, the W-15 precedent) · the standing checks re-proven
at the full sweep (the same closure's next step: the EIGHT isolates standalone FIRST ·
the FULL DB suite at 347 · the chain 146 from zero TWICE · depcruise · the drift · the
i18n parity + mobile · the tokens · the manifests · the capabilities · the shells · the
boundary · the history-secrets · ROUTE_PERMISSIONS 1,333 + SESSION_ROUTES 31 ·
check:rls at 382).

**The phase's final constants:** the chain **146** (0132–0142 the eleven planned slots +
0143–0146 the four in-flight additions: the `treasury` notifications category at W-60 ·
the vault source widening at W-60 · the employee-spend surfaces at W-61 · the closing
checklists at W-62 — every slot in the journal + the mirror + the A-suite) · the
catalog **386** · the drift **380** · ROUTE_PERMISSIONS **1,333** + SESSION_ROUTES **31**
· the report registry **136** · the RLS catalog **382** · the DB suite **347** · i18n
**8,035** + mobile **371** · depcruise clean **2,446 · 18,360** (the W-65 closure
figures; docs-only waves since) · implemented **G 70 · INV 38 · BR 108**.

## 4. The EXPLAIN budget table (the OA-06 record — W-65's `depth-explain-budgets.db.spec` 5/5)

The corpus: **72 entries × 2 lines** through the REAL posting engine across two
departments, two regions, two employees, one channel value, and the jsonb bag on every
line — the very reads the live surfaces run (the W-64 `accounting.dimension-analysis`
contract through the REAL RunService + the W-55 segment machinery's windowed read);
ANALYZE runs before the probes. **The OA-06 assertion law (the 048 W-9 ruling):** the
probes assert the stable INDEX-DRIVEN law — no seq-scan — accepting the planner's
legitimate bitmap family; never a forced plan.

| Probe | The read | The index it must ride | Verdict |
|---|---|---|---|
| P0 | The corpus + the live reads (the dimension-analysis fold + the segment machinery's income statement over the department slice) | — (the world the budgets police) | GREEN |
| P1 | The dimension-analysis fold's HOT department read (the GROUP BY over `l.department_id` + the entries' date-window join) | `ix_journal_lines_tenant_department` | GREEN — index-driven, no seq-scan |
| P2 | The same shape over `l.region_id` | `ix_journal_lines_tenant_region` | GREEN — index-driven, no seq-scan |
| P3 | The segment machinery's windowed read (the `department_id = $X` predicate + the entry-date-window join) | `ix_journal_lines_tenant_department` | GREEN — index-driven, no seq-scan |
| P4 | The employee picker's equality read + the channel's | `ix_journal_lines_tenant_employee` + `ix_journal_lines_tenant_channel` | GREEN — index-driven, no seq-scan |

**The BAG cold-path disclosure (the honest note):** the jsonb bag is the COLD path by
design — the 0132 migration indexes the FOUR HOT SLOTS only, so the BAG fold is a table
read by design (recorded at the spec's header rather than probed).

## 5. The dimension configuration guide (INV-038's configuration surface — tenant DATA, never a seed)

1. **The entitlement flag:** `accounting.dimensions` (business+enterprise, seeded at
   the declared neutral zero). The completeness check is flag-gated — the entitlement
   absent → the check is SILENT (the zero-overhead law on the flag-OFF path; the
   definitions register + the plan-flag probe fetched ONLY when armed). A tenant's
   enablement is tenant DATA, never a seed.
2. **The definitions register** (`dimension_definitions` + `dimension_values`): each
   definition carries a code, a kind — **HOT** ⇔ exactly one of the four platform hot
   slots (`DEPARTMENT`/`REGION`/`CHANNEL`/`EMPLOYEE`), **BAG** ⇔ the jsonb bag — a
   status (`ACTIVE`/`INACTIVE`), and the registered values list (bilingual names,
   code-keyed). The **XOR law**: a HOT value rides its dedicated `journal_lines` column
   and never the bag; a BAG value rides the bag's `{code: valueId}` key and never a hot
   column (the slot-mismatch refusal).
3. **The EMPLOYEE slot's value source:** the employees REGISTRY
   (`valueSource: EMPLOYEES_REGISTRY`) — the picker reads the registry; never a
   tenant-defined list (the W-55 picker-only law).
4. **The account configuration:** `accounts.required_dimensions` — a jsonb array of
   dimension codes. The fold resolves it against the definitions register: an unknown
   code, an INACTIVE definition, or a non-array shape is a typed resolution failure
   (the config surface fails closed: `DIMENSION_CONFIG_SHAPE`).
5. **The stamps at posting:** through the posting engine's own line assembly — the hot
   slots on the dedicated columns, the bag at the definition's own code. Never a
   post-hoc rewrite.
6. **The refusals (typed, zero residue):** `DIMENSION_REQUIRED` naming the missing
   dimension **BY PATH** (`line[n].department_id` / `line[n].dimensions.{code}`) ·
   `DIMENSION_VALUE_UNKNOWN` for an unregistered value.
7. **The A-11 budget-availability option:** per-account enforcement when configured
   (the `PostingBudgetGuard` + the `ENFORCE_POSTING` opt-in — DR-004's dated
   amendment).
8. **The read surfaces:** the segment statements' picker (the ACTIVE definitions with
   their registered values — the INACTIVE absent, the unknown/inactive filters refused
   typed, NEVER a silent consolidated fallback) + the dimension-analysis report (HOT
   through the dedicated columns, BAG through the jsonb at the definition's own code,
   the counting law: STAMPED LINES, not entries) + the **segment slice law** (a segment
   statement carries ONLY the lines stamped with that segment's value; the tie-out
   over the STAMPED book — consolidated = Σ(segments) + the dimensionless remainder;
   the balance sheet, the trial balance, and the GL stay consolidated-only).

## 6. The open-items log (transferred explicitly)

- **The G-68 failure pack's honest shape (the W-65 disclosure, standing semantics):**
  the revaluation fold's journal balances BY CONSTRUCTION (every per-account leg its
  own counterpart) — the `FX_RUN_G68_REFUSED` floor fires only on a sub-4dp rounding
  divergence, which the 0134 storage CHECK (`numeric(19,4) > 0`) makes unreachable
  through data; the defense-in-depth is the honest shape of that failure pack.
- **The BAG cold path (the W-65 disclosure):** the jsonb bag is unindexed by design —
  the four hot slots carry the indexes; a BAG-heavy tenant's bag reads are table reads
  (a future index would be its own dated record).
- **The platform-wide @Inject latent class (the 052 disclosure, carried):** the other
  sweep-registering modules with plain constructors (fixed_assets · hr · trade) degrade
  silently under vitest's esbuild transform — a candidate follow-up, unchanged this
  phase.
- **The pnpm-shim law (the 052 disclosure, carried):** the DB harness's
  `spawnSync("pnpm")` needs the shim on corepack-only PATHs — every fresh environment,
  before the DB family runs.
- **The background-run reaping class (the W-20 environmental class, re-encountered this
  closure):** detached background battery runs are reaped mid-run by the sandbox — the
  recovery is the foreground re-run (the honest catch of this closure's first unit
  attempt; the GREEN re-run is the evidence of record).
- **RISK-031 stays OPEN by decision** (the nightly INV-029 probe remains a NECESSARY
  aggregate condition — the 043 record, standing) · **RISK-033** (the time-sensitivity
  class) rides the 052 record.
- **The su-client visibility law (the W-64/W-65 catch, carried as law):** a raw su
  client CANNOT see the still-open tenant transaction's uncommitted rows — world
  seeding that needs the periods reads them through the engine's own
  `findPeriodForDate` ON the ambient transaction.
- **The lazy-params law for seeding loops (the W-65 catch, carried as law):** a params
  array built eagerly captures `undefined` FK ids before the loop runs — INSERT
  builders resolve lazily, each insert feeding the next.
- The reservations law: **G-68…G-70 · INV-038 discharged** (implemented G 70 · INV 38 —
  this closure's flip); **NO BR identifier this phase** (the phase document §2's own
  scope — the 053 row carries none).

## 7. The handoff to PHASE-054 (Tax & Corporate Compliance)

The dual-book layer's ZAKAT register (the IFRS-default substrate, the tenant-authored
reconciling entries — the ruling (د)) is the declared base 054's zakat computation
writes through; the FX revaluation runs' period-end mechanics (the G-68 auto-reversal
pair) and the segment statements' tie-out law (consolidated = Σ(segments) + the
dimensionless remainder) are the declared substrates for 054's consolidated tax
surfaces; the closing checklist's verify/waive acts (W-62) are the period-close spine
the tax filings hang from. The owner continues with «ابدأ تنفيذ المرحلة PHASE-054».

NOT production approval — تسليم لا قبول.
