# PHASE-053 — W-54 THE FX REVALUATION + HEDGES — the wave's evidence envelope

**Delivered 2026-12-02** (T-05; this wave's pushes under the standing order):

- step 1 (this increment) — THE RUN SERVICE + THE SURFACES: the
  FxRevaluationService (the lifecycle DRAFT → PENDING_APPROVAL → APPROVED
  → POSTED through the WorkflowGateway binding — the fx_revaluation_run
  trigger, the 0136 widening's own member; the mid-chain shape the journal
  precedent verbatim) + the per-account unrealized computation at the
  period-end rates (THE G-19 PRECEDENT'S OWN READING: the exposure carried
  by FOREIGN-CURRENCY ENTRIES per (account, currency) — both legs of a
  foreign entry carry the exposure, the net zero on a balanced exchange;
  fail-closed on a missing rate row) + G-68's balancing journal through
  the REAL posting engine (the source key fx_revaluation:{run}:post,
  base currency) + THE AUTO-REVERSAL PAIR in the next period (the fold's
  inverted journal, the reversal_of linkage stamped WITHOUT flipping the
  original — the run table's reversal_entry_id the run's own record) +
  the hedge netting (the per-currency offset recorded on the run's lines)
  + the exposure read + the hedge CRUD; the twelve routes on the
  accounting.revaluation.run key (ROUTE_PERMISSIONS 1,228 → 1,240, the
  dated note, zero-drift) + PostingService's optional reversalOfId (the
  auto-reversal's own seat) + the typed error set (FX_RUN_NOT_FOUND 404 ·
  FX_RUN_STATE_INVALID 409 · the rate-missing/no-next-period/G-68 refusals
  422).

## The wave's battery (this session's own runs)

- typecheck 8/8 · lint 8/8 (after the chain-from-zero script's require
  fix) · depcruise clean (2,364 · 17,599);
- THE FX-REVALUATION DB SPEC 5/5 over real PG16 through the REAL
  services on a DEDICATED TENANT (the golden family's G-19 reads
  TENANT_A's own exposures — this spec's USD world never touches them):
  the default-OFF RED arm (the create refuses typed, the G-19 policy
  preserved) · the seeded multi-currency period (1,000 USD @3.75 →
  3.80: the +50 DEBIT exposure line + the −50 CREDIT cash line — both
  legs, the G-19 model's own semantics) + THE HEDGE NETTING (LONG
  10,000 @3.75 → the 500 offset on the currency's lines) · the
  one-run-per-period floor typed · G-68 (Σ DR = Σ CR = 100 — the engine's
  own INV-001 proof) + THE AUTO-REVERSAL (the September entry inverted,
  the original stays POSTED — never an INV-014 flip) + THE POSTED FLOOR
  (the journal + the reversal + the period TOGETHER) · the post gate
  (disabled → the post refuses typed, zero residue, the run stays
  APPROVED);
- the accounting family re-run: **11 files · 112 tests · 0 failed**
  (the golden family GREEN alongside the new spec — the isolation
  proven);
- ROUTE_PERMISSIONS **1,240** (the tsx recount) · drift 380 = 380 ·
  docs:validate 34/34.

## The honest disclosures

1. **THE G-19 EXPOSURE MODEL CORRECTION** (caught at the spec's first
   run, corrected at the original site BEFORE the green claim): the
   first draft's positions query read the currency-RESTRICTED accounts
   (currency_code IS NOT NULL) — the WRONG set (INV-005 refuses a
   base-currency entry on a restricted account; the G-19 precedent
   reads the FOREIGN-CURRENCY ENTRIES per (account, currency)). The
   store's query now mirrors `foreignCurrencyBalances`'s own reading.
2. **The spec isolation** (the second catch): the spec's first home on
   TENANT_A polluted the golden family's G-19 exposure reading (its
   own RED captured) — moved to a dedicated tenant with its own CoA +
   fiscal year; both specs GREEN together.
3. **The hedge-offset interpretation** (declared): the per-currency
   hedge offset is RECORDED on the run's lines as the netting evidence
   (the run's reported net unrealized per currency = the positions' Σ +
   the hedge offset); the posted journal carries the position
   adjustments — a hedge ledger account is not in the phase's scope
   (the 0134 register is the hedge's own record).
4. **The auto-reversal linkage**: the reversal entry carries
   journal_entries.reversal_of_id WITHOUT the INV-014 flip (the original
   stays POSTED); the run table's reversal_entry_id is the run's own
   record (the 0134 POSTED floor).
5. **The cancel surface** widened to APPROVED (an approved-but-unposted
   run may be cancelled; POSTED is immutable).

**Exit:** acceptance #4's arms GREEN (the G-68 golden with the
MANDATORY failure pack stands at W-65 per the criterion's own wave
map). **NEXT: W-55 — Segments + statements + compare (T-06).** NOT
production approval — تسليم لا قبول.
