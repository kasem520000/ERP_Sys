# PHASE-053 — W-62 THE CLOSING CHECKLIST + THE GROUP CLOSE — the wave's evidence envelope

**Delivered 2026-12-04** (T-12, PP-09/A-04; the THREE steps' pushes
`d270167` + `21ab602` + `6f75b35` under the standing order «عند
الانتهاء من أي خطوة ادفعها إلى المستودع»):

- **STEP 1 — THE REGISTER + THE SERVICE (T-12)**: **MIGRATION 0146**
  (closing_checklists — the tenant's own persisted close plan per
  period, ONE per (tenant, fiscal period) — the UNIQUE floor; the
  ladder OPEN → COMPLETED + CANCELLED with the completion-stamp shape
  floor · closing_checklist_items — the ordered tasks with the kind
  vocabulary RECONCILIATION/REPORT/REVIEW/CUSTOM, the kind↔shape law
  (RECONCILIATION ⇔ recon_kind — the ten-member reconciliation_runs
  family: the PC-04 core members + BANK_REC + the two later core
  kinds the live read predates: FIXED_ASSETS RC-10 · NOTES RC-11),
  the terminal stamps VERIFIED (the evidence jsonb bag) / WAIVED (the
  MANDATORY reason 1–2000) with the three stamp-shape CHECK floors,
  the blocking flag, the position ordering; ENTITY_CATALOG 384 → 386,
  the tables.registry + the auto-extended A-suite; **THE GROUP CLOSE
  RIDES ZERO NEW TABLES BY DESIGN** — the A-04 orchestration is a
  READ) + **THE STORE** (closing.store.ts — the plan + items
  reads/writes; the stamps are append-once single-column transitions)
  + **THE SERVICE** (ClosingChecklistService): THE CREATE ACT (one
  plan per period — the UNIQUE floor's service twin; refused over a
  LOCKED period — the plan PRECEDES the lock; seeded from the
  CLOSE_PLAN_TEMPLATE — the live close checklist's own family carried
  verbatim, all blocking with the waive path for the not-applicable)
  · THE CONSOLE READ (the persisted plan + the LIVE overlay through
  reconciliation.latestRuns — **THE SAME latest-run read the PC-04
  lock gate uses — zero parallel computation**) · THE VERIFY ACT (a
  RECONCILIATION item stamps ONLY over a green live run — NOT_RUN and
  BROKEN refuse typed CLOSING_VERIFICATION_REFUSED; the actor's path:
  fix-and-re-attempt or waive-with-reason; the other kinds stamp the
  actor's attestation) · THE WAIVE ACT (the reason MANDATORY —
  CLOSING_WAIVE_REASON_REQUIRED, the 0146 CHECK floor's service-side
  twin) · THE ADD ACT (items join an OPEN plan only) · **THE CLOSE
  ACT** (the ladder refuses over an unverified blocking item —
  CHECKLIST_NOT_SATISFIED naming the first offender · the LIVE PC-04
  gate consumed VERBATIM (assertCoreChecksGreen — the engine's own
  word is the gate, never the stamps alone) · the drive through the
  STANDING fiscal ladder (PeriodService.softClose + lock — the frozen
  machinery) · the plan lands COMPLETED with its stamps) · **THE
  RE-ARM LAW** (a COMPLETED plan over a REOPENED period re-arms and
  re-runs — the audit trail's closing_checklist_rearmed row; over a
  LOCKED period it never re-arms) + **THE TYPED ERRORS** (the 404
  A7-parity family + the 409 lifecycle classes, mapped in
  error.filter.ts) + the module wiring;
- **STEP 2 — THE SEVEN ROUTES**: on the W-52-seeded
  **accounting.periods.compare** key (the period close/compare
  plane's own key — ZERO new keys, the drift stays 380 = 380):
  GET+POST periods/:periodId/closing-checklist (the console read +
  the create act) · POST closing-checklist/items (the task append) ·
  POST closing-checklist/items/:itemId/verify · POST
  closing-checklist/items/:itemId/waive · POST
  closing-checklist/:checklistId/close (THE CLOSE ACT) · GET
  closing/group-status (THE A-04 ORCHESTRATION READ — groupId + the
  window). The 0146 kind↔shape law at the zod edge (a lone or foreign
  recon_kind is a 422, never a silent half-shape);
  ROUTE_PERMISSIONS 1,326 → 1,333;
- **STEP 3 — THE DB SPEC + THE A-SUITE**: closing-checklist.db.spec
  9/9 GREEN over real PG16 through the REAL services (the DB roster
  342 → 343) + the A-suite extension over the two 0146 tables (the
  seedFixtures rows + the OWN_ROW pairs + the MISMATCHED_INSERT A3
  shapes — the isolation family 2,160 → 2,184/2,184, +24
  auto-generated arms).

## The wave's exit battery (re-proven at the final head)

| Check | Result |
| --- | --- |
| THE EIGHT standing isolates standalone FIRST | ALL GREEN (the seven + the W-60 guarantees expiry sweep; 8 files · 42 tests · 0 failed) |
| The isolation family (the A-suite over the two new tables) | **2,184/2,184** |
| The accounting family | **17 files · 171 tests · 0 failed** (the baseline re-proven 16 · 162 — the W-61 README's own '166' a transcription slip, corrected here by the dated re-run) |
| typecheck | clean (8/8 packages) |
| lint | clean (8/8 packages) |
| depcruise | clean (**2,402 modules · 18,020 dependencies**) |
| The api unit battery | **1,250/1,250** (the chromium-1248 pair provisioned after the environment reset caught it missing — the §0a precedent) |
| THE 146-CHAIN FROM ZERO TWICE | both boots `CHAIN_APPLIED` (journal entries = 146 · schema_version = 146) → `[check-rls] OK — 386 catalog tables` (the chain 145 → 146, the wave's ONE migration; every DB-suite boot this wave applied the same chain from zero) |
| ROUTE_PERMISSIONS | **1,333** (the tsx recount: 1,326 + 7) |
| Permissions drift | **380 = 380** (zero-drift — zero new keys; the routes bind the W-52-seeded key) |
| docs:validate | **34/34** |
| id-ledger | **0 errors** (implemented G 67 · INV 37 · BR 108 — the 053 flip is W-66's) |
| i18n | **7,748 = 7,748** + mobile **371 = 371** (an API wave — no delta) |
| manifests | **13/13** |

## The acceptance arms (the closing exit — criterion #8's W-62 share)

- **The checklist drives the close**: the create act seeds the
  template (the ten reconciliation kinds + the three process reviews,
  all blocking, the positions dense and ordered) with the console
  read overlaying the LIVE state (every reconciliation item NOT_RUN
  before any run); the one-plan-per-period floor refuses a second
  plan typed; the create act refuses over a LOCKED period (the plan
  PRECEDES the lock);
- **The verify law**: NOT_RUN refuses typed; the REAL green AR run
  (through the REAL reconciliation service) verifies the item with
  its run evidence (runId + diffCount 0); the stamps are terminal
  (the re-verify refuses typed);
- **The ladder**: the close act refuses over the unverified blocking
  AP item (CHECKLIST_NOT_SATISFIED naming the offender) and the
  period stays OPEN;
- **The waive law**: the blank reason refuses typed; the documented
  waiver passes; the close act drives the STANDING machinery
  (OPEN → SOFT_CLOSED → LOCKED) and lands the plan COMPLETED with
  its stamps; the landed close never re-runs;
- **The live PC-04 gate**: the BROKEN AR run (the nightly job's own
  row class, seeded through the reconciliation store's insert) refuses
  the VERIFY and the CLOSE even over the fully-waived plan
  (RECONCILIATION_BROKEN with the diffCount); the REAL green run at
  the same as-of supersedes in the latest-run read and the close
  lands;
- **The re-arm law**: the reopened period re-arms the COMPLETED plan
  (the audit trail's closing_checklist_rearmed row asserted) and the
  close re-runs to LOCKED;
- **The group orchestration (A-04, over the seeded multi-tenant
  fixtures)**: every member state read WITH AN AUDIT ROW PER READ
  (closing_group_member_read asserted in the member's own audit
  trail); the member's OPEN period blocks; the open IC voucher blocks
  the eliminations (the G-70 pairing plane's own reads — the holder +
  the counterparty named); the parent's own OPEN period blocks; the
  orchestration order MEMBER_CLOSE → PARENT_ELIMINATIONS →
  PARENT_CLOSE asserted; **ZERO CROSS-TENANT WRITES** (the member's
  journal_entries count unchanged by the reads); the full close flips
  every step ready in order (the member closes through its own plan →
  the voucher POSTS → the parent closes last — every step's readiness
  asserted at each stage); the unknown group's A7-parity 404.

## The honest disclosures

1. **The reader seam stays consolidation-internal per RISK-016**
   (declared): the group close's member reads ride the W-57
   per-member coordination scope (`withTenant`) with an audit row per
   read — the reader's own read-audit discipline carried to the
   group-close plane, exactly as the W-57 clearance statement's
   recorded precedent; the SECURITY DEFINER reader functions
   themselves remain consolidation-module-internal. Zero cross-tenant
   writes either way — the orchestration is a READ.
2. **The group-close orchestration is advisory** (declared): the
   orchestration board computes and reports the order + the readiness
   (the members' close states, the elimination readiness, the
   parent's own state); it never writes any tenant's period state —
   each member's close happens through its OWN plan in its OWN
   tenant (the A-04 law preserved by construction).
3. **The W-61 evidence README's accounting-family figure** (declared,
   corrected): the W-61 README recorded "16 files · 166 tests" — the
   true figure at the W-61 closure head was 16 · 162 (the W-58/W-59/
   W-60 READMEs all record 162; the W-61 wave added treasury-family
   specs only). This wave's baseline re-run proved 16 · 162 before
   the new spec joined; the corrected figure is recorded here, dated.
4. **The web plane** (the closing checklist console + the
   group-close orchestration board) is W-63's own increment (the
   DATA-SLOT shape over this wave's reads).
5. **The reports contracts** (D-17): the closing checklist carries no
   report contract this wave (the phase doc's eight D-17 contracts
   are W-64's own increment — ALL PIN SITES TOGETHER).

**Exit:** the closing arms GREEN (the checklist drives the close over
the seeded fixtures; the group orchestration over the multi-tenant
fixtures). **NEXT: W-63 — the web plane (T-13 + T-14: the screens of
D-18 — the dimensions admin · the netting UI · the intercompany
voucher UI · the segment report picker · the forecasts · the position
· the guarantees · the vaults · THE CLOSING CHECKLIST CONSOLE · the
book picker — every board the DATA-SLOT shape; NAV_ITEMS + the ⌘K
registration; i18n ~260+ BY BOTH COUNTS + the RTL verification).**
NOT production approval — تسليم لا قبول.
