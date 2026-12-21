> **Status:** LIVING DOCUMENT — append-only, newest first · **Updated:** 2026-12-21 (**PHASE-068 COMPLETE — ACCRUAL ENGINE, REVENUE RECOGNITION & RECURRING COMMERCE CLOSED; THE v3.1 THIRD AND LAST DELIVERED (CR-44) — THE v3.1 PROGRAM COMPLETE: 066 + 067 + 068 all delivered, the roadmap's 34 phases ALL COMPLETE; no next-eligible phase — the owner's next direction awaited, never auto-started** — the newest entry below; the ID_LEDGER verified **implemented G 92 · INV 45 · BR 120** — the goldens G-89…G-93 + the BRs BR-117…BR-120 landed ATOMIC with the W-329 writer, NO INV claimed this phase (INV-046 free); earlier: PHASE-067 COMPLETE 2026-12-20 (the second v3.1 third — CR-43); PHASE-066 COMPLETE 2026-12-19 (the first v3.1 third — CR-42, the scope extended by v3.2/CR-50 with the IFRS 9 ECL engine); PHASE-065 COMPLETE 2026-12-18 (the sixth and final Wave-4 pillar — CR-35; Blueprint v3.0 complete 31/31); PHASE-064 COMPLETE 2026-12-18 (the fifth Wave-4 pillar — CR-34); PHASE-063 COMPLETE 2026-12-15 (the fourth Wave-4 pillar — CR-33); PHASE-062 COMPLETE 2026-12-13…15 (the third Wave-4 pillar — CR-32) · PHASE-061 COMPLETE 2026-12-13 (the second Wave-4 pillar — CR-31) · PHASE-060 COMPLETE 2026-12-12 (the Wave-4 opener — CR-30; the honest gap note recorded there: the 049…058 closure entries were never recorded in this changelog — each phase's canonical record is its completion report) · PHASE-059 COMPLETE 2026-12-11 (the Stage-14 "enterprise" gate — CR-38's four pillars))

- 2026-12-21 — **PHASE-068 COMPLETE — ACCRUAL ENGINE, REVENUE RECOGNITION
  & RECURRING COMMERCE CLOSED; THE v3.1 THIRD AND LAST DELIVERED (CR-44 —
  the accrual/deferral + recurring-commerce family the second-round audits
  found missing; with its delivery THE v3.1 PROGRAM COMPLETE: 066 + 067 +
  068 all delivered, the roadmap's 34 phases ALL COMPLETE)**
  (W-318…W-331, every step pushed at its own commit under the standing order
  «عند الانتهاء من أي خطوة ادفعها إلى المستودع»; the W-332 closure on the
  W-331 gates head `737f969f`). **The accrual/recurring family now exists**:
  the **allocation-schedule engine** (the ONE multi-consumer register with
  the six-kind ladder — DEFERRED_REVENUE / REVENUE_RECOGNITION /
  PREPAID_EXPENSE / SBP_VESTING / GRANT_TIME_RELEASE / PROVISION_TIME_RELEASE,
  the D-14 066/067 interfaces' writer side — + the four rules
  RATABLY_OVER_PERIODS / BY_MILESTONES / BY_DELIVERABLES /
  STRAIGHT_LINE_UNITS + the future-only amendments [posted history never
  rewritten] + the exactly-once period-run) · the **deferred revenue** (the
  invoice-line deferral flag routing the billed amount to the liability at
  posting + the release journals through the standing engine + the liability
  balances fold) · the **revenue recognition** (the IFRS-15 five-step
  operational layer BOUND OVER the standing register — no new table, no
  second authoring path, no second posting path) · the **prepaid expenses**
  (the supplier-invoice-line prepaid flag routing to the prepaid-asset
  account + the amortization slices DR expense / CR prepaid over the
  coverage grid) · the **accrual auto-reversal** (the recurring_journals
  extension — accrue at close through the standing DRAFT machinery + the
  approval path riding the existing machinery + the exact-mirror reversal on
  the first day of the next period + the close-checklist SIXTEENTH review
  item) · the **recurring invoice templates** (the generic register + the
  idempotent generation runs — the contract_invoices precedent generalized,
  the concurrent double-fire a graceful skip) · the **customer standing
  orders** (the blanket_orders release discipline mirrored — the
  max-commitment caps + the over-release typed rejection + the
  retry-not-skip failure law) · the **subscription depth** (the metered-usage
  rating floor — rated only against priced plan lines, unrated queues never
  guesses + the escalation clauses [migration 0271, the chain 270 → 271] +
  the renewal repricing extending the RENEWED contract-copy flow) · the
  **IFRS-15 contract balances** (the recognized-vs-billed derivation with the
  append-only computation stamps + the RPO disclosure fold + the 048
  progress-certificate interface honored fail-closed — a tie renders the
  certificate, a disagreement the typed mismatch refusal; ROUTE_PERMISSIONS
  2,020 → 2,024). The goldens + the BRs: G-89…G-93 + BR-117…BR-120 ATOMIC
  with the W-329 writer (implemented **G 92 · INV 45 · BR 120**; NO INV
  claimed — INV-046 free — لا كتابة خارجها). The web workspace: the
  TWENTY-FIRST nav group (NAV_ITEMS 226 → **233** · the groups 20 → **21**;
  i18n 12,267 → **12,446**; the THREE 068 report contracts — the registry
  174 → **177**, the window 75 → **78**). The gates (W-331 at the two heads
  `9613ca12` + `737f969f`): the chain **271** from zero ×2 + the DB sweep
  grand total **7,261 GREEN** (the effective 111/111 — the four REDs: three
  lag classes repaired at the claim sites + re-proven, one soak flake
  discharged per the W-298 protocol) + the battery **4,772/460 files** +
  typecheck 8/8 (the api at the house heap-4096 shape, disclosed) + lint 8/8
  + every CLI + the three boundary negatives + THE SEVEN CATCHES each
  repaired + re-proven in the same increment (the chromium class · the
  DI-metadata transform root fix + the three unmasked latent
  full-AppModule-boot bugs · the pin-lag sites · the soak flake discharged ·
  the W-330 web TS2339 · the heap-4096 shape · the battery PATH false-start).
  The final constants: the drift **512 = 512** · ROUTE_PERMISSIONS **2,024**
  + SESSION_ROUTES 74 + PUBLIC_ROUTES 39 (both unchanged — no public accrual
  surface) · NAV_ITEMS **233** (the groups **21**) · the report registry
  **177** (the window 78) · i18n **12,446 = 12,446** + mobile **371** (the
  CR-36 g N/A) · the battery **4,772** · the DB sweep **7,261 GREEN** ·
  implemented **G 92 · INV 45 · BR 120**. The full history in the completion
  report `docs/implementation/phases/reports/PHASE-068-COMPLETION.md` (the
  wave ledger with every commit; the per-wave catches each repaired +
  re-proven in the same increment). The handoff: **THE v3.1 PROGRAM
  COMPLETE** — no next-eligible phase; the owner's next direction awaited,
  never auto-started; the allocation-schedule engine the substrate any
  future phase consumes. NOT production approval — تسليم لا قبول.

- 2026-12-20 — **PHASE-067 COMPLETE — IFRS ADVANCED COMPLIANCE II (BUSINESS,
  OWNERSHIP & DISCLOSURE) CLOSED; THE SECOND v3.1 THIRD DELIVERED (CR-43 — the
  transaction/ownership family the second-round audits found entirely absent)**
  (W-301…W-315, every step pushed at its own commit under the standing order
  «عند الانتهاء من أي خطوة ادفعها إلى المستودع»; the W-316 closure on the
  W-315 gates head `70b71729`). **The IFRS ownership family now exists**:
  the **IFRS 3 business combinations** (the acquisition register with the
  SoD approval floor on the OWNER-only ifrs.combinations.approve + the
  append-only PPA worksheet with the D-05 source-evidence law on every fair
  value + the G-85 posting engine — the net-identifiable-assets fold → the
  goodwill landing in the 066 register [D-07 — never a fabricated balance] /
  the bargain-purchase gain [IFRS 3.34] + the acquisition-time consolidation
  entry into the 034 machinery [D-10 additive] + the BR-114
  complete-allocation gate — no partial combinations) · the **contingent
  consideration** (the acquisition-date fair value + the IFRS 3.32
  equity-class-never-remeasured law) · the **IFRS 2 share-based payments**
  (the equity-settled + cash-settled plans with the sourced grant-date fair
  value + the vesting-condition tracking over the 068 interface with the
  MANUAL fallback [D-06] + the forfeiture reversal of ONLY the posted
  unvested slices + the cash-settled remeasurement — THE EQUITY CLASS NEVER
  REMEASURES, IFRS 2.13 — the G-86 shape) · the **IAS 19 defined-benefit
  family** (the plan register + the net-DB-liability computation — the
  service cost + the net interest in P&L, the remeasurements in the equity
  reserve [the G-87 shape] + the versioned sourced actuarial assumptions +
  the ±shift sensitivity disclosure + the D-16 read-only payroll EOS
  reconciliation — the feed, never a duplication) · the **IAS 29
  hyperinflation mode** (the designation-gated index series register [D-08 —
  the NOT-NULL official designation evidence; BR-115: no tenant flagged by
  guesswork, the gate tenant-scoped under RLS] + the bounded historical-cost
  restatement runs + the net-monetary gain/loss posting — the G-88 shape) ·
  the **IFRS 10/IFRS 3 NCI presentation** (the additive ownership register
  over the group_entities columns + the NCI share of profit and equity in
  the consolidated statements + the partial-goodwill consistency with the
  066 register — the INV-026 reconciliation reuse, cited never re-numbered) ·
  the **L2-18 XBRL layer** (the taxonomy mapping register + the tagged-fact
  generation over the shipped statement engine + the validation report + the
  BR-116 export block through the 054 export-wizard surface — never a silent
  partial instance). The disclosure pack: the FIVE report contracts
  (ifrs.combination-note · ifrs.db-plan-position · ifrs.sbp.expense ·
  ifrs.nci.statement · ifrs.xbrl.validation — the registry 169 → 174, the
  window 70 → 75, all on the STANDING ifrs.disclosures.read key). The web
  workspace: the TWENTIETH nav group (NAV_ITEMS 219 → 226 · the groups 19 →
  20; i18n 12,072 → 12,267). The gates: the chain **266** from zero ×2 + the
  DB sweep grand total **7,474 GREEN** + the battery **4,580/448** +
  typecheck/lint 8/8 + every CLI + the three boundary negatives + THE SEVEN
  CATCHES each repaired + re-proven in the same increment — **the F1 hyphen
  root catch the 0266 key-shape correction (the FOURTH instance of the 0232
  class: the entitlements floor admits underscore segments only)** + the 503
  pin-site lag + the growth chain-pin lag + THE DEPCRUISE no-circular catch
  (the W-189 class — statements.ts decoupled from the registry facade per
  DEPENDENCY_RULES §2.1) + the typecheck heap artifact + the skips floor +
  the battery manifest-tail pin. The id-ledger: implemented **G 87 · INV 45 ·
  BR 116** (the goldens G-85…G-88 + the BRs BR-114…BR-116 ATOMIC with the
  W-314 writer; NO INV claimed — INV-046 free; INV-026 cited never
  re-numbered — لا كتابة خارجها). The handoff: PHASE-068 (the Accrual
  Engine) next-eligible — the v3.1 LAST phase; the schedule-contract seam
  documented at the completion report §5. NOT production approval — تسليم لا
  قبول.

- 2026-12-19 — **PHASE-066 COMPLETE — IFRS ADVANCED COMPLIANCE I (MEASUREMENTS
  & PROVISIONS) CLOSED; THE FIRST v3.1 THIRD DELIVERED (CR-42 — the
  estimate/measurement family the second-round audits found entirely absent,
  the scope extended by v3.2/CR-50 with the IFRS 9 ECL allowance)**
  (W-285…W-298, every step pushed at its own commit under the standing order
  «عند الانتهاء من أي خطوة ادفعها إلى المستودع»; the W-299 closure on the
  W-298 gates head `cb71b958`). **The IFRS measurement family now exists**:
  the **IAS 24 related-party graph** (the typed taxonomy + the SoD approval
  floor + the transaction/balance disclosure derivation over the PHASE-054
  TP extracts — the feed, never a second extraction) · the **IAS 20
  government grants** (both recognition methods through the standing posting
  engine + the manual-fallback release ladder + the BR-111 forfeiture flip
  with the net-zero proof) · the **IFRS 5 held-for-sale fleet** (the
  six-code criteria checklist + the write-down posting + the BR-112 capped
  reversal + the D-08 discontinued-operations presentation split) + the **IAS
  40 investment property** (the model election riding the 026 revaluation
  machinery) · the **IAS 36 CGU register + impairment workflow** (the D-15
  approval gate + the append-only allocation ledger + the recoverable amount
  FVCTS vs VIU + the G-81/G-82 postings with the BR-109 cap) · the **IFRS 3
  goodwill register** (test-only, NO amortization, empty-capable — the
  balances arrive with 067) · the **IAS 37 provisions + contingencies** (the
  BR-110 present-obligation gate + the append-only movements + the 039
  warranty formalization — reconciled, never re-posted) · the **IAS 1
  going-concern assessment at close** (the FIFTEEN-item close plan) · the
  **IFRS 9 ECL engine** (the evidenced-rate register — no rate without its
  cited source, the schema floor — × the ar.aging folds inside the SQL, ONE
  journal per run, the movement in the provisions schedule) · the **FIVE
  disclosure contracts** (the registry 164 → **169**, the window 65 → **70**)
  · the **TEN-board IFRS compliance console** (the NINETEENTH nav group —
  NAV_ITEMS 209 → **219**, NAV_GROUPS 18 → **19**) — the eleven-slot
  migration tail **0249–0259** at the chain **259** (the ELEVEN registers +
  the TWO D-15 allocation ledgers; the purpose-pair tail 0254/0255/0258/0259
  data-only — every posting rides the existing engine). The final constants:
  the drift **494 = 494** (the ELEVEN keys + the TWO flags, zero-drift from
  the first increment) · ROUTE_PERMISSIONS **1,907** + SESSION_ROUTES 74 +
  PUBLIC_ROUTES 39 (both unchanged — no public IFRS surface) · i18n
  **12,072 = 12,072** + mobile **371** (the CR-36 g N/A) · the battery
  **4,333** / 436 files · the DB sweep grand total **7,074 GREEN** at the
  final head · implemented **G 83 · INV 45 · BR 113**. The full history in
  the completion report
  `docs/implementation/phases/reports/PHASE-066-COMPLETION.md` (the wave
  ledger with every commit; the per-wave catches each repaired + re-proven in
  the same increment). NOT production approval — تسليم لا قبول.

- 2026-12-18 — **PHASE-065 COMPLETE — GROWTH PLATFORM & CUSTOMER SUCCESS
  CLOSED; THE SIXTH AND FINAL WAVE-4 PILLAR DELIVERED (CR-35) — BLUEPRINT
  v3.0 COMPLETE 31/31**
  (W-267…W-282, every step pushed at its own commit under the standing order
  «عند الانتهاء من أي خطوة ادفعها إلى المستودع»; the W-283 closure on the
  W-282 gates head `e1ab910e`). **The growth loop now exists**: the referral
  engine (the code → signup → credit → invoice loop) · the partner program +
  the reseller portal (the consent teeth, the statements-never-payouts) · the
  privacy-scrubbed telemetry + the health scoring · the revenue + adoption
  dashboards (the registry 164) · the in-app campaigns + tips · the trust
  center + the legal library + the public changelog + the voting board
  (PUBLIC_ROUTES 39) · the self-serve conversion (the trial nudges + the
  /checkout extension + the sandbox→paid wizard) · the D-12 nav closure
  (NAV_ITEMS 209) · the thirteen migrations 0236–0248 at the chain 248. The
  final constants: the drift **483 = 483** · ROUTE_PERMISSIONS **1,822** +
  SESSION_ROUTES 74 + PUBLIC_ROUTES 39 · i18n **11,778 = 11,778** + mobile
  **371** · the battery **4,091** · the DB sweep **6,614/6,614** GREEN at
  the final head · implemented **G 79 · INV 45 · BR 108** — 065 claimed
  nothing. The full history in the completion report
  `docs/implementation/phases/reports/PHASE-065-COMPLETION.md`. NOT
  production approval — تسليم لا قبول.

- 2026-12-18 — **PHASE-064 COMPLETE — AI COPILOT & INTELLIGENT
  AUTOMATION CLOSED; THE FIFTH WAVE-4 PILLAR DELIVERED (CR-34 — THE FORMAL
  NON-GOAL-#9 REVERSAL)**
  (W-247…W-264, every step pushed at its own commit under the standing order
  «عند الانتهاء من أي خطوة ادفعها إلى المستودع»; the W-265 closure on the
  W-264 gates head `b83b4757`). **The guarded AI family now exists**: the
  migration chain **0233–0235** (the chain 232 → **235** — the FOUR
  tenant-scoped tables + the data-only grants block + the honest outbox
  source-type extension, every slot disclosed) — **INV-045 ATOMIC at
  W-250**: no AI posting authority; mandatory human confirmation under the
  confirming user's identity; every call permission-scoped + audited
  (`ai_interactions`); every call cost-accounted with the tenant-cap hard
  stop (`ai_cost_ledgers`); the opt-in DEFAULT OFF on every plan. The
  **model-adapter port** (provider config as data; the scripted +
  http-openai providers; the two-provider golden proof with zero
  feature-code changes; the no-training contract clause) beneath the
  **Arabic-first copilot** (the five whitelisted READ tools with per-call
  permission re-checks, source links + drill-down, the typed refusal, no
  financial advice), the **supplier-invoice OCR** (per-field confidence →
  the AP DRAFT through the EXISTING service — never auto-posted), the
  **invoice-by-email intake** (the signature-verified PUBLIC webhook —
  PUBLIC_ROUTES 33 → 34, the one widening), the **deterministic
  suggesters** (GL classification · bank-match · seasonality-aware
  reorder · cash-flow prediction · anomaly detection feeding the 058
  queue — the recorded accept/reject ledger the learning loop), the
  **narration + voice assists** (the labeled «سرد مولَّد» beneath the
  numbers; the quick-form fill with mandatory confirmation — no audio
  bytes persisted), the **three admin boards** (suggestions review · AI
  settings · AI audit — NAV_ITEMS 198 → **203**, the EIGHTEENTH group),
  and the **ai.activity-report** (the registry 159 → **160**, the window
  62 → **63**). The final constants: the drift **477 = 477** ·
  ROUTE_PERMISSIONS **1,792** + SESSION_ROUTES 73 + PUBLIC_ROUTES 34 ·
  i18n **11,397 = 11,397** + mobile **371** (the AI family online-only —
  CR-36 g N/A-recorded) · the battery **3,867** · the DB sweep
  **6,482/6,482** at the final head. The full history in the completion
  report `docs/implementation/phases/reports/PHASE-064-COMPLETION.md`
  (the wave ledger with every commit; the W-264 seven honest disclosures
  each repaired + re-proven in the same increment). NOT production
  approval — تسليم لا قبول.

- 2026-12-15 — **PHASE-063 COMPLETE — GULF & ARABIC DIFFERENTIATORS CLOSED;
  THE FOURTH WAVE-4 PILLAR DELIVERED (CR-33)**
  (W-229…W-244, every step pushed at its own commit under the standing order
  «عند الانتهاء من أي خطوة ادفعها إلى المستودع»; the W-245 closure on the
  W-244 gates head `880ee474`). **The Gulf-differentiator plane now exists**:
  the migration chain **0229–0232** (the chain 228 → 232 — the THREE schema
  slots 0229–0231 + the **0232 data-only key-shape fix** disclosed at its
  claim site) — the **FIVE new tenant-scoped tables**
  (season_packs · season_demand_profiles + the Islamic-finance trio
  islamic_finance_products/contracts/installments) + the ONE extended with
  the dated note (user_ui_preferences — the calendar column, the D-02 honest
  re-bind) — **the Umm al-Qura Hijri service** (the tabular data shipped as
  data 1340–1500 AH · 57,053 days · the fully-disclosed construction
  provenance machine-checked · the REQUIRES_VERIFICATION edge markers with
  the official source · the full-range round-trip both reading orders
  18/18); **the dual-calendar rendering everywhere** (the per-user calendar
  preference consumed on the sampled list/document/report/timeline set +
  the client mirror byte-identical + the Hijri-aware period filters mapped
  onto the EXISTING Gregorian fiscal periods + the PP-09 closing labels);
  the **prayer-time hints** (the pure computed service on the published
  NOAA/USNO formulas, D-11 hints-only — the drain proof, the fail-closed
  flag floor); **the Tafqeet platform** (the versioned pure Arabic
  money-to-words service, the NINE-currency unit map as data, the golden
  set **309 rows MACHINE-MATCHED** against the independent Python
  derivation + **the native-reviewer sign-off record honestly PENDING —
  the owner's own act**, the legal cheque line renders nothing until it
  flips) **on every money surface** (invoice/cheque/reports/receipts/payslip
  prints + the 062 designer's movable tafqeet block + the on-screen seam +
  the POS client mirror + the tenant off-switch); **the season packs** (the
  frozen lifecycle + the demand profiles + the 043 in-place reorder lift —
  fail-closed inert, never a second demand row + the shift apply through
  the EXISTING 045 roster engine + the budget materialization through the
  EXISTING budgeting planes) + the **season-comparison report**; **the
  Islamic-finance pack** (murabaha/tawarruq with zero interest by
  construction, the posting act through the STANDING PostingService, the
  SoD creator ≠ poster, **G-79 ATOMIC** — the golden suite through the REAL
  engine, the id-ledger flip G 78 → 79) + its **authoring surfaces with the
  Sharia-board disclaimer on every surface** (the factual product
  statement, never a fabricated fatwa); **the JoFotara (Jordan) e-invoicing
  stub under the ZATCA GATE discipline** (the typed UBL draft shapes + the
  counter chain + the QR over the 037 substrate; EVERY clearance-shaped
  surface FAILS CLOSED with the typed REQUIRES_VERIFICATION error naming the
  four unmet gates — zero tables/credentials/live calls); **the Yemen
  worksheets** (sales-tax + Zakat al-Mal under the D-09 rate-label law —
  every rate + the nisab a REQUIRED caller param with NO default, never a
  fabricated authority figure); **the GCC e-invoicing readiness matrix**
  (BH/KW/OM/QA staged reuse plan, zero fabricated dates) + the OM/BH VAT
  worksheet depth; **the Arabic-Indic numerals completion (OA-01 CLOSED)**
  (the one pure display formatter + the FOURTEEN surfaces + the exports'
  ASCII law + the per-font digit-shape verification RUN). The final
  constants: the chain **232** · the catalog **489** · the drift **472 =
  472** (the FIVE localization keys, zero-drift from the first increment) ·
  ROUTE_PERMISSIONS **1,769** + SESSION_ROUTES **73** + PUBLIC_ROUTES
  **33** (the W-242 tsx recount — the reconciled authority) · NAV_ITEMS
  **198** (the groups **17** unchanged) · the report registry **159** (the
  window 62 — the three localization contracts) · i18n **10,818 → 11,104 =
  11,104** (+286) + mobile 371 standing · the battery **3,394 → 3,725** ·
  the DB sweep **6,257 GREEN** (the 36 chunk parts, the reconciliation
  exact) · implemented **G 79 · INV 44 · BR 108** (INV-045 untouched —
  064's). **THE TWO DEEPEST CATCHES (the W-244 honesty record)**: the 0231
  hyphenated sub-flag key (the F1/0006 key-shape floor — 140
  constraint-violation occurrences, EIGHT deterministic RED chunks, EVERY
  entitlement-materialization path on those plans broken; the third instance
  of the F1 underscore-law class; fixed by the 0232 data-only correction
  with the ELEVEN pin-sites moved together, the post-fix rerun 8/8 + the
  second full master sweep 6,257/6,257 with every green log at the fixed
  tree) + the W-236 no-circular depcruise cycle (the type-only edge
  introduced after the W-226-era green — no 061–063 window re-ran the gate
  until W-244; the STOP-branch discipline honored; the season-status leaf
  extraction — the module count 3,366 → 3,367). **The phase's own honest
  classes**: the Tafqeet PENDING native-review sign-off (the TestFlight
  precedent) · the W-241 re-authoring disclosure (the environment's
  pfs-bootstrap deleted the prior uncommitted authoring — the remote never
  carried it) · the agent-expiry class across W-232/W-233/W-244 (every gate
  re-run, no number from a dead dispatch) · the W-231 leap-rule catch ·
  the soak transient-peak adjudication with the forward margin note. The
  archive `ERP_PLATFORM_PHASE063.zip` + the tag `phase/063` follow as the
  closure's last step. NOT production approval — تسليم لا قبول.

- 2026-12-15 — **PHASE-062 COMPLETE — UX EXCELLENCE & DOCUMENT DESIGN CLOSED; THE
  THIRD WAVE-4 PILLAR DELIVERED (CR-32)**
  (W-208…W-226, every step pushed at its own commit under the standing order
  «عند الانتهاء من أي خطوة ادفعها إلى المستودع»; the W-227 closure on the
  W-226 gates head `526cf0ec`). **The UX-excellence plane now exists**: the
  migration chain **0220–0228** (the chain 219 → 228 — the EIGHT schema
  slots + the 0228 data-only grants block, the grants ALWAYS last) — the
  **TWELVE new tables** (tenant_branding · user_ui_preferences ·
  document_drafts · bulk_operations · record_comments · print_events ·
  barcode_label_templates · locale_packs · onboarding_checklist_states ·
  changelog_entries · problem_reports · sync_conflict_resolutions) + the
  **FOUR extended with the dated catalog notes** (print_templates ·
  notifications · report_views · file_objects — the delivered substrates,
  extended additively, never parallel tables) — **dark mode** (the html.dark
  instant switch + the per-user persistence + prints-always-light + the
  density toggle + the token-contrast AA blocking gate); **the white-label
  studio** (the plan-gated branding on login/chrome/print with the
  accessible fallback — PUBLIC_ROUTES 32 → 33, the login-screen law); **the
  bulk-actions framework** (the intersection menu + the per-row permission
  re-check at execution + the pg-boss runner with live progress + the
  reversal-only undo); **the list framework** (the column chooser with
  custom fields + the saved-views extension + the list export + the unified
  server-side pagination on the OA-06 budgets); **the quick actions + the
  autosave drafts** + the idempotency double-submit guard; **the entity
  cards** (the TabbedEntityCard + the related-records graph + the KPI
  chips); **the record plane** (the audit-events timeline over audit_events
  (a missing READ surface only) + record_comments + @mentions + the unified
  attachments panel with folders/versions); **the accountant polish pack**
  (PP-01…PP-10/PP-18 over the existing seams — zero new posting behavior);
  **the print studio** (the tenant template designer + THE PAYSLIP TEMPLATE
  (the audit's missing template) + the watermarks/DRAFT stamps + the batch
  print + the reprint-with-reason register (print_events append-only) + the
  PDF export + the barcode label designer over the W-202 ESC/POS path);
  **the ⌘K six arms** (the four new, permission-scoped, the OA-04 four-arm
  re-audit); **the realtime channel** (the session-authenticated WS +
  presence + the polling fallback + the attention-today digest + the
  resume-after-reconnect + the integration logs) + **the PWA shell** (the
  shell, never a second offline engine); **the guidance layer** (the tours +
  the onboarding checklist + the help center + the user guide + the
  changelog + report-a-problem + the skeleton/empty-state unification + the
  form keyboard floor + **the accessibility statement published** at
  docs/legal/ACCESSIBILITY_STATEMENT.md + the /legal in-app page); **the
  locales framework** (the locale_packs install-from-data + the render
  ladder (pack → en → the key itself, never a crash) + the Urdu/French
  substrate examples + the numerals flag stored, rendered in 063) + **the
  iOS target** (the TestFlight-READY pipeline + the parity suite — the
  honest headless class: the upload rides the owner's on-site checklist) +
  **the sync-conflict resolution surfaces** (the list over the existing
  conflict machinery + the append-only resolutions register + the audit
  event per act, no new permission) + **the v3.2 trio** (the calendar toggle
  over the date-bearing worklists + the route/customer maps behind the
  provider-port discipline with the offline-safe fallback + the Excel paste
  into line grids with per-row errors that never silently drop a row). The
  final constants: the chain **228** · the catalog **484** · the drift
  **467 = 467** (the EIGHT keys, zero-drift from the first increment) ·
  ROUTE_PERMISSIONS **1,742** + SESSION_ROUTES **73** + PUBLIC_ROUTES
  **33** (the docs-wave tsx recount — the waves' narrative drift disclosed
  + reconciled) · NAV_ITEMS **195** (the groups **17** unchanged) · the
  report registry **156** (the window 61 — zero new contracts) · i18n
  **10,378 → 10,818 = 10,818** (+440) + mobile 371 standing · the battery
  **3,035 → 3,394** · the DB suite **446 → 447 file-entries · 6,304
  GREEN** · implemented **G 78 · INV 44 · BR 108** unchanged (no
  reservations, the D-19 law). **THE DEEPEST CATCH (the W-226 honesty
  record)**: the W-216 RecordPlaneController DI regression — the
  constructor-injected token resolved undefined under vitest/vite esbuild
  (no explicit @Inject), NestJS init crashed the worker, 15 sweep parts
  RED — it slipped through the W-209…W-224 waves because NO DB window ran
  in them; caught at the W-226 first DB window, fixed via the explicit
  @Inject + the WsAdapter harness mounts across 36 __db__ specs, every
  green log re-sat at the fixed tree (the pre-fix RED logs preserved) +
  the api-key-lifecycle 459 → 467 pin reconciliation (the site's fifth
  lag, masked behind the crash, fixed at the claim site with the dated
  note). The archive `ERP_PLATFORM_PHASE062.zip` + the tag `phase/062`
  follow as the closure's last step. NOT production approval — تسليم لا
  قبول.

- 2026-12-13 — **PHASE-061 COMPLETE — POS & RETAIL DEPTH CLOSED; THE
  SECOND WAVE-4 PILLAR DELIVERED (CR-31)**
  (W-192…W-205, every step pushed at its own commit under the standing order
  «عند الانتهاء من أي خطوة ادفعها إلى المستودع»; the W-206 closure on the
  W-205 gates head `95203697`). **The retail-depth plane now exists**: the
  migration chain **0212–0219** (the chain 211 → 219 — the four planned
  slots + the FOUR dated honest in-flight slots: 0216 the outbox
  source-type widen · 0217 the token-by-hash projection · 0218 the
  hardware partial-unique repair · 0219 the retail manifest enablement) —
  **the loyalty family** (**G-77**: the programs with the PER_AMOUNT/PER_ITEM
  whole-point earn rules + the tier ladder + the valuation rate; the
  per-partner accounts; the append-only ledger with the source-document
  links; the earn/redeem journals at the documented rate; the FIFO expiry
  sweep — the customer's redemption always burns the points that would die
  first; the tier engine — the ladder re-read at every earn over the
  lifetime earned, never stored copies); **the gift-card family**
  (**INV-044's three floors** — the online bound refuses the whole sale
  typed · the offline in-bounds posts atomically · **the offline over-spend
  AUTO-REVERSES: the receipt stands, the bounded REDEEM burns only what
  the card held, the REVERSAL row + the companion journal + the audit
  event flip the excess back out**; **G-78**: the deferred-revenue
  liability at issue/top-up + the breakage at expiry + the period-close
  golden — the GL balance = Σ outstanding card balances EXACTLY — as a
  CLOSE_PLAN_TEMPLATE checklist entry); **the e-receipts** (the
  NONE|EMAIL|WHATSAPP|BOTH checkout toggle; every send through the 041
  OutboxService.enqueue seam — BR-067, never a second send path; **the
  outbox row IS the dispatch record**); **the external POS API** (the
  scoped `pos_api_tokens` — the raw shown exactly once, the hash the only
  stored form; the order-push endpoint where the presented token IS the
  credential — never a staff session; the INV-013 idempotent replay);
  **the cashier hardware layer** (the web-local ESC/POS builders — the
  Arabic wrapping law verbatim; the WebUSB/WebSerial transports + the
  desktop-bridge fallback; the drawer kick; the customer display line;
  the per-station profiles + the settings panel with the test actions —
  **the physical device acks the owner's on-site checklist, the honest
  class disclosed**; the label printer path — the 062 template-designer
  handoff recorded); and **the scale integration** (the configurable
  EAN-13 weight-barcode prefix rules; the pure parse with the divisor
  law; **the honest price-embedded convention** — the weighed portion
  sells as a unit at the scale's price, the label total exactly — the
  grocery weigh flow closed end-to-end). The final constants: the chain
  **219** · the catalog **472** · the drift **459 = 459** ·
  ROUTE_PERMISSIONS **1,719** + SESSION_ROUTES **42 standing** +
  PUBLIC_ROUTES **32** · NAV_ITEMS **191** (the groups 16 → **17** — the
  SEVENTEENTH pos group at position 4) · the registry **156** (the window
  61) · i18n **10,378 = 10,378** + mobile 371 · the battery **3,035** ·
  the DB suite **446 · 6,211 GREEN** · implemented **G 78 · INV 44 ·
  BR 108** — G-77…G-78 + INV-044 discharged per the reservation law (each
  ATOMIC with its writer wave), BR-039 extended never new. **THE DEEPEST
  CATCH (the W-204 honesty record)**: the sync handler's tender mapping
  silently DROPPED the extended gift-card/loyalty fields — caught by the
  wave's own end-to-end device-path fixture (the forced over-spend
  through the TRUE transport: pos_sale → PushService → the inbox → the
  handler → submitOffline), repaired verbatim in the same increment.
  The archive `ERP_PLATFORM_PHASE061.zip` + the tag `phase/061` follow
  as the closure's last step. NOT production approval — تسليم لا قبول.

- 2026-12-12 — **PHASE-060 COMPLETE — SALES & CRM DEPTH CLOSED; THE
  WAVE-4 OPENER DELIVERED (CR-30)**
  (W-173…W-189, every step pushed at its own commit under the standing order
  «عند الانتهاء من أي خطوة ادفعها إلى المستودع»; the W-190 closure on the
  W-189 gates head `bb7a6920`). **The sales & CRM depth plane now exists**:
  the migration chain **0201–0211** (the chain 200 → 211) — the per-tenant
  pipeline stages + the opportunity register (the audited transitions
  through the append-only audit_events substrate; **INV-043's ONE shared
  derivation** across board/list/forecast/KPI/report); the campaigns family
  (the LEAD|PARTNER attribution + the memo costs — the accrual NOT
  auto-posted, the honest boundary — + the D-04 ROI window); the targets +
  territories (the vs-actual through the 057 dataset law — never raw SQL at
  the surface; THE OVERLAP LAW); the volume rebates (**G-75**: the
  append-only agreements + the period-close accrual matching the progress
  scale exactly + the credit-note settlement + the 2195/5255 purpose
  pair); **the resolution precedence engine** (agreement > channel price >
  formula > the BR-003 chain > base — the trace breadcrumb frozen on every
  priced line, the preview-parity law, the migration-off-free-text law for
  the governed channels registry); the delivery scheduling (the scheduled
  lane + the honest 056 fallback); the drop-ship chain (**G-76**: the COGS
  recognized at supplier ship-confirm with the three-distinct-timestamps
  proof + the 2196 transit marker); the forecasting (the weighted pipeline
  + the trailing-closed-months baseline + the append-only snapshots + the
  `sales_pipeline` governed dataset); **the customer portal on its OWN
  shell** (`/{locale}/portal` — the contact-scoped sealed-token login + the
  12h stateless HMAC session, NEVER a staff session; the partner-scoped
  views; the dispute through the 059 pipeline); and the credit scoring (the
  three-factor engine 40/30/30 + the triggers through the crm_tasks
  substrate + the complements-never-duplicates law vs the dunning ladder).
  The final constants: the chain **211** · the catalog **465** · the drift
  **454 = 454** · ROUTE_PERMISSIONS **1,693** + SESSION_ROUTES **42** +
  PUBLIC_ROUTES **31** · NAV_ITEMS **188** (the groups 14 → **16** — the
  CRM group at position 3 + التسعير the SIXTEENTH) · the registry **154**
  (the window 60) · i18n **10,208 = 10,208** + mobile 371 · the battery
  **2,942** · the DB suite **431 · 6,101 GREEN** · implemented **G 76 ·
  INV 43 · BR 108** — G-75…G-76 + INV-043 discharged per the D-20 law (each
  ATOMIC with its writer wave), BR-003/BR-001 extended never new.
  **THE W-189 TRIO** (each self-caught, fixed in the same increment,
  re-proven at the same path): **the three-module indirect cycle repaired
  STRUCTURALLY** (Sales → PlatformOps → Reporting → Sales — the W-186
  edge's own miss; forwardRef patched the runtime and depcruise REJECTED
  it; ReportingCoreModule extracted — the engine down per DEPENDENCY_RULES
  §2.1's own letter, the W-157 seam precedent one level up) · the boot-set
  known-permission lag (the W-179/W-185 report keys added at the module's
  boot set) · the pin-site lag re-hit (NINE stale copies: the registry
  152 → 154 ×6 + the dataset 12 → 13 ×1 + the provisioning 84 → 87/61 → 64
  ×2). The archive `ERP_PLATFORM_PHASE060.zip` + the tag `phase/060` follow
  as the closure's last step. NOT production approval — تسليم لا قبول.

- 2026-12-11 — **PHASE-059 COMPLETE — PLATFORM OPERATIONS & TRUST CLOSED;
  THE STAGE-14 "ENTERPRISE" GATE DELIVERED (CR-38)**
  (W-152…W-170, every step pushed at its own commit under the standing order
  «عند الانتهاء من أي خطوة ادفعها إلى المستودع»; the W-171 closure on the
  W-170 gates head `050955c4` — the same-session evidence rule's standing
  discipline). **The operations-trust plane now exists**: the migration
  chain **0192–0200** (the chain 191 → 200) — the per-tenant backup/export
  registers with **the recorded restore drills + the end-to-end timings**
  (H-19 on recorded evidence, never a configuration claim), the export
  bundle + **the fresh-tenant reconstruction** (TB-32), the quota engine
  (the four canon axes, the three enforcement seams, the 80/90% warning
  ladder, the clear `quota_exceeded` errors — never silent), the Redis
  cache layer (the CachePort + the ioredis driver + the in-process
  fallback + the kill-switch; pg-boss never fronted), the jobs console
  (the pg-boss API surface only — never raw UPDATEs), the secrets adapter
  (the boot-time `secretref://` resolution — env/file proven both modes,
  the rotation executed once as evidence), the sandbox expiry, the public
  trust surfaces (`/{locale}/status` + `/{locale}/support` + `/{locale}/kb`
  — bilingual, SLA published), the system-health panel (the ONE derived
  read, no cross-tenant leakage), the CI/CD gates + the Helm optionality
  (NOT a mandate) + the SDAIA note, the OTel completion, the FinOps +
  archival (never deleting journal-bearing rows), **the edge security**
  (the HSTS preload-ready completion + the session-plane IP allowlist —
  the 403 before any budget draws), and **the load-test closure**
  (PL-18: the k6 catalog + the five harnesses GREEN at the head + the §10
  closure record — closed on evidence, not adjectives). **THE STAGE-14
  GATE (CR-38): the four pillars delivered** — the API platform 055 · BI
  057 · SSO 058 · operations 059, all at their tags. The final constants:
  the chain 200 · the catalog 448 · the drift 442 = 442 · the registry
  152 (the window 59) · i18n 9,865 = 9,865 + mobile 371 · the battery
  2,916 · the DB suite 418 · 5,906 GREEN · implemented G 74 · INV 42 ·
  BR 108 UNCHANGED. **THE W-170 OCTET** (each self-caught, fixed in the
  same increment, re-proven at the same path): the W-168 typecheck
  leftover (the standing environmental catch RESOLVED) · the pin-site lag
  (the W-149 class) · **the W-168 missed isolation triple** · **the
  exit-code pathology — the hardened parsed-summary runner is the
  standing evidence floor** · the chromium repair · the history-secrets
  W-165 catch · the T-04 environmental load flake · the
  orchestrator-interference disclosure. The archive
  `ERP_PLATFORM_PHASE059.zip` + the tag `phase/059` follow as the
  closure's last step. NOT production approval — تسليم لا قبول.
  *[Dated 2026-12-11 — the honest gap note: the changelog's 049…058
  closure entries were never recorded (the doc-drift the 059 master
  plan §0b's docs set named; each phase's canonical record is its
  completion report under docs/implementation/phases/reports/ —
  PHASE-049…PHASE-058-COMPLETION.md, all delivered at their tags); the
  backfill rides the owner's dispatch — this entry resumes the
  append-only discipline with the newest-first entry the header
  prescribes.]*
Format: `DATE — item — type` where type ∈ {BLUEPRINT, PHASE-NNN, DOCS, BREAKING-ARCH, DECISION}.

- 2026-11-21 — **PHASE-048 COMPLETE — THE CLOSURE WAVE (W-15) DELIVERED**
  (T-19 + T-20, the plan §3 W-15, on the owner-accepted W-14 head
  `a932b1e`, this session's fresh clone after the environment reset —
  the same-session evidence rule's TWENTY-THIRD consecutive wave). **The
  canon docs in the D-18 wordings** (JOURNAL_RULES §7 G-55…G-58 + note
  18 with the worked examples and the non-ledger note ·
  ACCOUNTING_INVARIANTS' Projects-exactness section INV-033 ·
  BUSINESS_RULES' Projects & Contracting section BR-092…096 ·
  NAVIGATION_MODEL §1.11 + the §9 LIVE row · FEATURE_CATALOG §29 · the
  NEW TABLES doc `docs/database/TABLES/projects-contracting.md` · the
  PHASE_ACCEPTANCE_CRITERIA §PHASE-048 entry) landed atomically WITH
  **THE ID_LEDGER FLIP** (every 048 reservation resolved — nothing
  silently dropped, the seals consumed once, no intermediate state;
  implemented G 58 · INV 33 · BR 96; the checker's self-test probe (7)
  moved to G-59/PHASE-049). **THE FULL GATE SWEEP at the final head**:
  the scratch chain from zero (initdb → 104 → 318/0) · typecheck/lint
  8/8 · depcruise 2,054 · 15,372 unchanged · unit 8/8 (141 files ·
  1,803 tests) · **THE FULL DB SUITE 271/271 · 3,807/3,807 · 0 failed ·
  0 skipped in BOTH envelopes** — the eight-part coverage-verified plan
  (smoke 3·1,783 + the soak isolate 1·1 + perf-rest 5·23 + the fcm
  isolate 1·8 + the email isolate 1·5 + a 82·596 + b-rest 98·772 + c
  80·619) + the single-process run GREEN 553.18s inside the declared
  680s ceiling · drift 326 = 326 · i18n 6,620 + 371 · tokens 130/130 +
  50/50 · manifests 13/13 · docs 33/33 · id-ledger 0 + self-test OK ·
  secrets 0 (the two tag anchors verified untouched) · capabilities
  agree · shells PASS · the boundary PASS. **The four honest
  disclosures**: the email chunk flake + the soak full-run flake (the
  two-head protocol with both RED logs kept; the three-isolate
  restructure declared) · the environment-reset recovery (the fresh
  clone + the chromium headless-shell 1248 env-prep) · the typecheck
  cache-hit replacement · the F1 ledger-date correction (2026-11-22 →
  2026-11-21 at the claim site). **The closure acts:** the completion
  report (the cumulative W-8…W-15 reconciliation · the battery scope
  map · the FULL unit-package table — the W-14 omission repaired · the
  acceptance ledger #1–#10 closed · the open-items log transferred
  explicitly: the 043 hard review · RISK-031/032 · the 045 notes · the
  Tabs defect) + the triple flip + the archive `ERP_PLATFORM_PHASE048.zip`
  (OA-07, byte-verified, ADDITIVE-ONLY) + the tag `phase/048`.
  **PHASE-049 (CMMS — Asset Maintenance) UNBLOCKED. NOT production
  approval.**

- 2026-11-20 — **PHASE-048 W-11 — THE CONTRACTING CORE DELIVERED**
  (T-10 + T-11 + T-12, the plan §3 W-11, on the owner-accepted W-10
  head `8a3534c`, this session's working clone — the same-session
  evidence rule's NINETEENTH consecutive wave; the owner's 2026-11-20
  dispatch set the scope by the plan's literal texts with the eight
  monitoring items — the ceilings at the statute's position with the
  typed refusal and NO silent truncation · the approved extracts the
  SOLE subcontractor-actuals source · the single ledger per party with
  the full CAS ladder and the single-consumption stamps · every posting
  through the PostingService fail-closed with INV-033 after each · the
  pure layer first · the order-independent specs · the constants · the
  family-complete plan with the coverage verified BEFORE the execution
  and the time ceiling computed in advance). **THE MIGRATION 0104 — the
  clause-4 DECLARATION**: three additive stamp columns (the register's
  contract CUSTOMER · the AP linkage's journal · the advance
  amortization state — each anticipated by 0103's own note; the 0100
  additive-column precedent; NO new tables — the catalog stays 318; the
  chain re-proven from zero twice). The engines: T-10 the subcontracting
  (the AP linkage at exactly the collector's read — INV-033 green after
  EACH posting · G-55's sub-side hold with the documented unprojected
  cost-family debit · the single-consumption stamp with the
  all-or-nothing rollback proven) · T-11 the retention ledger (the
  register — ONE per project, the IMMUTABLE value/currency/customer
  with the change-order gate the ONLY re-planning path · G-56's release
  with the schedule gates and the two sides' documented shapes) · T-12
  the progress billing (BR-092 fail-closed · BR-093 through the
  ChangeOrder gate's OWN ceiling read — one law, three engines — with
  the five-figure typed refusal and the REAL-gate re-baseline · G-57
  the fused billing · the generated-in-transaction POSTED invoice ·
  the G-33-mirror amortization oldest-first). ROUTE_PERMISSIONS
  1018 → 1038 (+20, dated). The full DB suite 265/265 · 3,754/3,754 ·
  0 failed · 0 skipped in BOTH envelopes (the five family-whole chunks
  — coverage-verified 265/265 BEFORE the first run — AND the
  single-process runs: 546.25s with the ONE named timing flake — the
  identity TOTP arm, the runbook's documented class, re-proven
  standalone 21/21 — then the RETRY GREEN at 552.58s; the time ceiling
  COMPUTED before committing: projected ~555s) + the scratch check:rls
  (initdb → the 104-chain from zero → 318/0). The SIX honest
  disclosures in the gate doc (`docs/operations/gate-evidence/
  2026-11-20-phase048-w11.md`; the evidence `audit-evidence/
  phase048-w11/` — 26 files). **NOT production approval.**

- 2026-11-20 — **PHASE-048 W-10 — THE EVM + CHANGE ORDERS + IAS 23
  ENGINES DELIVERED** (T-08 + T-09 + the D-11 engine, the plan §3 W-10,
  on the owner-accepted W-9 head `e5efb29`, this session's working clone
  — the same-session evidence rule's EIGHTEENTH consecutive wave; the
  owner's 2026-11-20 dispatch set the scope by the plan's literal texts
  with the seven monitoring items — PV exclusively from the approved
  curve · the EV ceiling at every node with the standardized rejection ·
  AC from T-07's output alone · the gate the only re-planning path and
  the G-58 stamp single-use · IAS 23 from the planted switch with the
  documented stop rules · the constants · the family-whole chunk plan
  precomputed): **THE PURE LAYER FIRST** — `evm-math.ts`
  (aggregateWeightedPercent — BR-095's super-root corollary, the EXACT
  sums so money rounds ONCE · earnedValue/earnedValueFromAggregate —
  the per-node + structural folds with the TYPED EV-CEILING REFUSAL ·
  the honest-null CPI/SPI indices · forecastAtCompletion — the exact
  (BAC−EV)×AC/EV form with the documented REMAINDER fallback ·
  ias23Window + ias23Split — the documented stop rules with
  capitalized + expensed ≤ expenditures BY CONSTRUCTION) — **the
  unit-first law caught the ×10² aggregate-percent scale bug in the
  first shape (the weightedPct/weightSum ratio ALREADY sits at the
  percent's minor-2 scale — the fold rendered 0.56 for the 56.44
  world), fixed BEFORE any consumer landed** (the W-9 precedent
  repeating; the 5-of-37 first-run red kept in the session record).
  **T-08 (D-06)** — the EVM engine: PV EXCLUSIVELY from the approved
  curve (the budget service's own read — D-04's law); the TWO EV
  disciplines (the structural whole-tree aggregate × BAC from the
  EXACT rational — ONE rounding at money — and the certificate-gated
  latest APPROVED percent × BAC) with the delta the management signal
  (NO_CERTIFICATE the honest absence); AC from T-07's breakdown ALONE;
  BAC = the approved total + the APPROVED change-order deltas only —
  the EVM's BAC EQUALS the gate's own ceiling read; the per-node arm's
  honest shape (the node's own cells + the W-9 per-node rollup + the
  labor-leg AC; nodes without cells or labor absent, never zeroed).
  **T-09 (BR-094 + G-58 + D-07)** — the change-order gate: the
  DRAFT→SUBMITTED→APPROVED/REJECTED CAS ladder (the verdict stamps
  atomic, 0102's approval-link CHECK); INERT until approved (the
  ceiling reads APPROVED rows ONLY); G-58's exactly-once effects — the
  price delta through the REAL PostingService (INV-013 idempotent;
  DR/CR per the sign on the purpose-mapped CONTRACT_WIP/CONTRACT_REVISE
  pair, fail-closed PURPOSE_NOT_MAPPED until the tenant maps — the
  038/0077 discipline, zero migration; the zero-delta order posts
  nothing and still consumes its stamp); the single-use
  effect_applied_at stamp (all-or-nothing with the posting — the
  unmapped refusal rolls the verdict back to SUBMITTED, proven live);
  the ceiling RECOMPUTED on every read (the retention register + Σ the
  APPROVED deltas; the gate the ONLY re-planning path); the postings
  carry NO project stamp — INV-033 untouched by construction (pinned).
  **THE D-11 ENGINE** — the IAS-23 service: REQUIRES_VERIFICATION (the
  planted register's three typed refusals — unset · malformed ·
  unverified; never a fabricated rate); the WBS-schedule window; the
  approved-budget scope; the documented STOP RULES (the start law ·
  the completion law · the elapsed/never-future law); the posting DR
  IAS23_QUALIFYING_ASSET · CR IAS23_BORROWING_COST at Σ capitalized
  (fail-closed until mapped; NO project stamp); the single-use POSTED
  stamp on the (line, slice) rows. **ROUTE_PERMISSIONS 1007 → 1018
  (+11, dated at the block)** — evm.view · change_order.view (the
  authoring — BR-094 makes it safe) · change_order.approve (THE GATE)
  · the IAS-23 rides budget.view/manage (D-11's scope law); zero
  migrations (journal 0103) · ENTITY_CATALOG 318 · drift 326 = 326 ·
  i18n 6,433 + 371 · the report registry 110 · the ID_LEDGER
  reservations STAND. **The `__db__/projects/` family grows**
  (+26: the change-order gate 9 · the EVM 7 · the IAS-23 10 — every
  figure hand-computed; the fixture gains the probe-guarded
  ensureP1BudgetWorld). Gates: the full DB suite **264/264 · 3,743/
  3,743 · 0 failed · 0 skipped in BOTH envelopes** (the single-process
  full run 554.04s WITHIN this session's cap + the precomputed five
  family-whole chunks — the plan built + coverage-verified 264/264
  BEFORE the first run) + the scratch check:rls 318/0 + every standing
  checker green (the evidence `audit-evidence/phase048-w10/` + the gate
  doc `docs/operations/gate-evidence/2026-11-20-phase048-w10.md` — the
  FIVE honest disclosures recorded there, incl. the mistyped first
  chunk command (both envelopes kept) and the family-order discovery +
  the test-only forward fix). Exit criteria MET (acceptance #4 + #5
  green with evidence). **NOT production approval.**

- 2026-11-20 — **PHASE-048 W-9 — THE WBS + BUDGETS + ACTUALS ENGINES
  DELIVERED** (T-05 + T-06 + T-07, the plan §3 W-9, on the owner-accepted
  W-8 head `916510f`, this session's fresh clone — the same-session
  evidence rule's SEVENTEENTH consecutive wave; the owner's 2026-11-20
  dispatch set the scope by the plan's literal texts with the expected
  constants and the mid-wave scope law): **THE PURE LAYER FIRST** —
  `projects-math.ts` (detectDependencyCycle with the cycle path ·
  wouldCreateParentCycle — the 047 D-09 guard verbatim ·
  rollupWeightedPercent — the leaf-recomputed fold, ONE rounding at the
  total, the degenerate all-zero-weight subtree the equal-share mean ·
  accruedThrough — the curve's EXACT LCM-denominator interpolation ·
  allocateOverhead · the payroll read-only rate fold) — **the unit-first
  law caught THREE REAL SCALE BUGS in the first shape (a ×10² in the
  rollup ratio, a ×10⁴ in the rounding-scale convention, a ×10² in the
  percent divisor), fixed BEFORE any consumer landed** (the 047
  precedent repeating; the 14/27 first-run red kept in the session
  record). **T-05 (BR-095/D-03)** — the WBS engine: both cycle guards
  before every write (the API the ONLY move path — WbsCycleError
  carries the path; the illegal state never saves), the project
  boundary (parent + predecessor + budget line + time entry), the
  children-first law, the rollup RECOMPUTED FROM THE LEAVES ON EVERY
  READ (the DB spec's triple agreement: rollup read = tree read = the
  pure fold over the live rows), the legal diamond, and **0100's
  write-time coherence on `crm_time_entries`** (the task ∈ the entry's
  project on every write incl. the merged-state update — never a
  guessed default; absent ≡ null keeps the 019-era specs
  byte-identical). **T-06 (D-04)** — the budget engine: the
  DRAFT→APPROVED→CLOSED CAS lifecycle, the DRAFT bulk-replace, **THE
  ONE-APPROVED LAW** (D-07), the CELL LAW (the typed 23505 refusal),
  the APPROVED curve ALONE (the exact pure fold — PV's W-10 input),
  the vs-actual rollup by cost type and by node, and **THE
  OVER-ALLOCATION WARNING AS A READ SIGNAL** (the overlapping-window
  sweep across all the tenant's projects — never a write refusal,
  0101's recorded law). **T-07 (D-05 + INV-033)** — the four
  collectors: LABOR = the APPROVED-class WBS-dimensioned entries × the
  payroll cost rates (D-01 read-only; the rate SNAPSHOTTED AT
  VALUATION — the rate card the evidence; the unset divisor = UNPRICED
  with the explicit warning, never a fabricated rate) · MATERIALS =
  the 044 WMS issue paths read-only (the MOVE's own value where the
  posting carries the project stamp — the honest zero + the degraded
  note) · SUBCONTRACT = the APPROVED certificates' NETS · OVERHEAD =
  the tenant-configured distributor (the pure fold; the allocation
  postings credit the CLEARING account, never the pool) · **INV-033**
  — the typed reconciliation that REFUSES at any residual against the
  GL project dimension, carrying the per-leg breakdown. **The settings
  keys** (the D-02 config-row precedent, null-default + pin-neutral):
  `projects.labor_standard_monthly_hours` +
  `projects.overhead_distributor`. **ROUTE_PERMISSIONS 988 → 1007
  (+19, dated at the block)** — the `/api/v1/projects/*` families
  begin, binding the W-8 keys (wbs.view/manage · budget.view/manage ·
  allocation.manage · evm.view); the entitlement plane rides the
  projects.wbs flag. **The `__db__/projects/` spec family begins**:
  `projects-wbs.db.spec.ts` (15 — acceptance #2's API arms) +
  `projects-budgets-actuals.db.spec.ts` (13 — acceptance #3: the
  coherent four-leg world LABOR 820.3125 + MATERIALS 500 + SUBCONTRACT
  9,000 + OVERHEAD 625 = **AC 10,945.3125 = the GL project dimension
  EXACTLY**, every GL side through the REAL PostingService; INV-033
  green to the cent + four refusal arms). **Gates** (every log in
  `audit-evidence/phase048-w9/`, 24 files): typecheck/lint 8/8 ·
  depcruise 2,006 · 14,951 (addition-only) · unit 8/8 (api 61·739) ·
  **THE FULL DB SUITE 261/261 · 3,717/3,717 · 0 failed · 0 skipped in
  five family-whole chunks** (the W-7 pattern) + the standalone
  scratch check:rls (the 103-chain from zero → 318/0) + every standing
  checker green. **The honest disclosures** (the gate doc §9): the
  unit-first catch; the chunking discovery (the round-robin plan's one
  false failure — the 042 explain-budgets OEE plan probe's context
  sensitivity — the plan rebuilt family-whole, zero production
  change); the single-process attempt killed at the 598s command cap
  with the 046 true-up arm's non-reproducing flake (the documented
  serial-order/timing class; family-alone + chunk both green). —
  PHASE-NNN — [W-9
  evidence](../operations/gate-evidence/2026-11-20-phase048-w9.md)

- 2026-11-20 — **PHASE-048 W-8 — THE FOUNDATION WAVE DELIVERED; THE
  PHASE'S CODE WAVES OPEN** (T-01 + T-02 + T-03 + T-04, the plan §3 W-8;
  on the owner-approved plan head `765e481`, this session's fresh clone —
  the same-session evidence rule's SIXTEENTH consecutive wave; the owner's
  2026-11-19 approval dispatch: 047 ACCEPTED through `5b73bd1`, the NF-9
  protocol confirmed with the (d4) EXEMPTION, **the plan APPROVED with the
  two binding amendments A-1/A-2 riding W-8 — both delivered**):
  **MIGRATIONS 0100–0103** — 0100 the WBS tree (`project_wbs_tasks`: the
  D-03 org-tree-precedent shape with the single-predecessor edge +
  weight/percent_complete, the rollup recomputed from the leaves) + THE
  `crm_time_entries` WBS DIMENSION (the phase doc's "+1 column family");
  0101 the budgets cluster (`project_budgets` DRAFT→APPROVED→CLOSED with
  the no-delete 028 discipline · `project_budget_lines` by cost type ×
  WBS node × period with the two-partial-unique CELL LAW ·
  `project_resource_allocations` employee XOR asset); 0102 `change_orders`
  (BR-094's STRUCTURAL inert-until-approved floor — effect_applied_at
  gated to APPROVED at the DB level + the approval-link law + G-58's
  exactly-once stamp); 0103 the contracting core (subcontractor
  agreements + certificates with the retention+net=gross arithmetic
  floor · **the ONE retention ledger both sides** — the CUSTOMER row IS
  the customer contract's commercial register (value + currency + hold
  %, BR-092's home), the SUBCONTRACTOR row reads its terms from the
  agreement · progress certificates with the invoice stamp + the ceiling
  read path · service visits on the EXISTING service_orders with the
  D-12 stamp law + the IN_PROGRESS-only pause gate · `ias23_
  capitalizations` riding the budget lines) + **THE DATA-ONLY GRANTS (the
  0098 pattern)**: the FOURTEEN projects.* permission keys (matrix §3.26,
  **312 → 326**; owner all fourteen, accountant the five finance-read
  view keys), the THREE FEATURE FLAGS on business + enterprise, the three
  manifest enablements. **THE IAS-23 RATE REGISTER as the settings key
  `projects.ias23_capitalization_rate`** (D-02's config row — NOT a
  table; no default, REQUIRES_VERIFICATION at the W-14 posting,
  pin-neutral by construction — the +11 catalog count stands).
  **EVERY MIRROR IN ONE INCREMENT:** the journal +4 + the MIGRATIONS
  manifest + the migrations.spec pin; the Drizzle mirrors +11 + the
  time-entry column; tables.registry +11 (**the generated A-suite +66**);
  ENTITY_CATALOG **307 → 318** (+ the crm_time_entries extension note);
  the drift checker's list + the spec's copy + the identity-flows census
  pin (the 0086/0092 lesson); FEATURE_DEPS +3 (the D-16 substrate law) +
  the layer-fixtures' 0103 §2 transcription; templates.ts + the three
  docs manifest mirrors + **the golden effective-configs re-pin (27 of 37
  moved, the dated review note)** + the templates-017/019 stored-hash
  re-pins + the contracts manifests test's rental pin; the manifest
  schema's FEATURE_KEY_MODULE_SEGMENT gains `projects` (the one-increment
  law); **ROUTE_PERMISSIONS 988 = 988** (the keys-seed-first discipline,
  §3.26's dated note — the /api/v1/projects/* families bind as W-9…W-13
  ship). **THE APPROVAL AMENDMENTS:** **A-1** the phase048-plan README's
  sealed table gains its 26th row (`docs-validate-amendment.log` — the
  F1 record correction at the claim site, dated); **A-2 (NF-12)** the
  README's verifier-commands section gains the binding VERDICT RULE
  (judge by the SUMMARY LINES or the guarded wrapper, never the raw exit
  code — the owner's calibrated probe proved the DB-configured vitest
  exits 0 on actually-red runs INCLUDING single-test assertion failures,
  under Node 22.12.0 and 24 both) + the capture-evidence.sh guard's dated
  scope line (the W-6 comment described only the suite-level class).
  **THE FORWARD-PROGRESSIVE REPAIR (§1a(a) — a 047 W-5 latent date defect
  the wave's own unit battery caught):** the two web clock-pin test
  blocks (employee-talent-360 + hr-org-board) pinned 2026-11-19 and then
  IMMEDIATELY un-pinned it (`vi.useRealTimers()` on the wrong line) — the
  pin only held while real time was 2026-11-19; the session's UTC
  midnight flip turned "6 days remaining" into "5 days remaining" and
  three chip tests red. REPAIRED test-only: the pins now hold
  (`useFakeTimers({ shouldAdvanceTime: true })` + the real restore in
  afterEach); zero production change. **GATES (this session, every log
  kept — `audit-evidence/phase048-w8/`):** typecheck 8/8 · lint 8/8 ·
  depcruise clean 1,993 · 14,855 · unit 8/8 (api 712 · web 122 · mobile
  393 · desktop 274 · ui 43 · contracts 56 · domain-core 38 · sync-core
  36) · **THE FULL DB SUITE 259/259 files AT THE NEW COUNT (the 3,623
  baseline + the A-suite's 66 new arms) · 0 failed · 0 skipped**
  (chromium-1248 present — the render pair green) · **the migration
  chain re-proven from zero** (the suite's embedded boot + the standalone
  scratch check:rls **318 tables · 0 violations**) · drift **326 = 326**
  · manifests 13/13 · i18n 6,433 = 6,433 + 371 + tokens 50/50 · docs
  33/33 · id-ledger 0 errors + self-test OK (the 048 reservations
  G-55…58 · INV-033 · BR-092…096 STAND — the flip is W-15's) ·
  history-secrets 0 · capabilities agree · shells PASS · the negative
  boundary PASS. Standing carried unchanged: §7(b)'s three 045 remarks ·
  PHASE-043 + RISK-031/032 OPEN · the register's two narrowed items · the
  045 self-board Tabs defect (the owner dispatches). NOT production
  approval. — PHASE-048

- 2026-11-19 — **PHASE-047 W-7 — THE CLOSURE WAVE DELIVERED; THE PHASE
  COMPLETE** (T-16 + T-18; on the W-6 head `e76bbd0` + this wave's
  changes, this session's fresh clone — the same-session evidence rule's
  FOURTEENTH consecutive wave): **THE CANON DOCS** — BUSINESS_RULES's HR
  growth section (BR-088 the monotonic pipeline · BR-089 the weight-sum
  law · BR-090 the 360 aggregate anonymization · **BR-091 in amendment
  A-2's CONFIRMED wording** — the dedupe key's exact shape named + the
  30/7/0 as the documented tenant-configurable default), NAVIGATION_MODEL
  (the four registry rows + the §9 LIVE row), FEATURE_CATALOG's talent
  rows, **the HR talent TABLES doc** (the column-level truth for
  0095–0099, every CHECK vocabulary verified against the migrations), and
  the PHASE_ACCEPTANCE_CRITERIA §PHASE-047 entry; **THE ID_LEDGER FLIP**
  (BR-001…091, the coordination arithmetic re-derived, the self-test
  all-probes-OK); **THE FULL GATE SWEEP AT THE FINAL HEAD** — the full DB
  suite **259/259 files · 3,623/3,623 · 0 failed · 0 skipped** (five
  chunks: the smoke 3 · 1,717 + the perf 6 · 22 + 83 · 641 + 77 · 511 +
  90 · 732; the F1 correction for the 2-test drift vs. the W-6
  expectation, dated at both claim sites) + every fast gate green
  (typecheck/lint 8/8 · depcruise 1,993 · 14,855 · unit 8/8 · check:rls
  scratch 307/0 · drift 312 = 312 · i18n 6,433 + 371 · docs 33/33 ·
  manifests 13/13 · id-ledger 0 + self-test OK · secrets 0 · capabilities
  agree · shells PASS · the boundary PASS); **THE COMPLETION REPORT**
  (the ten acceptance criteria evidenced + the deviations ledger + the
  PHASE-048 handoff notes); **THE TRIPLE FLIP** (the phase doc header ·
  the IMPLEMENTATION_STATUS row — with the W-2…W-6 wave history appended
  at the closure, the 046 one-wave-late disclosure pattern · NEXT_ACTION →
  the PHASE-048 intake); **THE ARCHIVE `ERP_PLATFORM_PHASE047.zip`**
  (OA-07, the members byte-verified); **THE TAG `phase/047`** (amendment
  A-3's confirmed tag). PHASE-047 stands COMPLETE — NOT production
  approval; the standing constraints carried into PHASE-048 (Projects &
  Contracting — the plan-authoring wave first). — PHASE-047

- 2026-11-19 — **PHASE-047 W-6 — THE REPORTS + PROOF WAVE DELIVERED**
  (T-15 + T-17, the plan §3 W-6; on the W-5 head `461e257`, this
  session's fresh clone — the same-session evidence rule's THIRTEENTH
  consecutive wave): **THE FOUR REPORT CONTRACTS** (REPORT_CATALOG
  §9's PHASE-047 rows; **registry 106 → 110, all pin sites re-pinned
  together** — report-pack-wiring · reporting-unit ×2 ·
  consolidation-contracts ×2 · golden ×2 · industry-018 ·
  industry-019; the four keys joined the three known-permission
  catalogs; the catalog↔registry reconciliation check EXTENDED to
  110/110): `hr.performance-cycle-results` (hr.performance.view —
  one row per (cycle × reviewee) MANAGER review in
  SUBMITTED/CALIBRATED; **BR-090's posture at the report BY
  CONSTRUCTION**: the 360 inputs never enter the row universe and no
  reviewer axis exists, the `performance-manager-only-source`
  block-on-fail check walks every rendered row; the W-4
  appraisal-bridge posture verbatim), `hr.recruitment-pipeline`
  (hr.recruitment.view — **BR-088's FIXED ladder as count columns,
  COUNTS ONLY** (amendment A-4: the applicants' personal data never
  crosses into exports) with the `pipeline-stage-total-tie` check),
  `hr.training-completions` (hr.training.view — the once-stamped
  completed_at + the PENDING/PASSED/FAILED result vocabulary with the
  `training-completion-shape` check), and `hr.document-expiry`
  (hr.documents.manage — **the band folded from the TENANT'S
  configured sweep windows**, the same hr_alert_jobs source the sweep
  reads (red line 5 — DATA, never constants; the documented 30/7/0
  default fires unregistered) with the `document-band-vocabulary`
  check, and **the document NUMBER never ships** — amendment A-4, the
  DB spec's bait scan). **THE DEDICATED TALENT RLS ATTACK SUITE**
  (`__db__/hr/talent-rls.db.spec.ts` 10/10, CR-36e — A1–A10 ×14 over
  full FK-chained two-tenant worlds: the no-GUC/foreign-GUC/id-probe
  reads, the mismatched-tenant INSERTs with attacker-owned parents,
  the staged hijacks (score/stage/expiry flips), the granted vs
  evidence DELETE shapes, **the composite-FK law proven live** (the
  FK-inversion probe fails 23503 BY CONSTRUCTION + the catalog walk),
  the join + UNION/CTE confinement walks, and the both-worlds
  census). **THE OA-06 EXPLAIN BUDGETS**
  (`__db__/hr/talent-explain-budgets.db.spec.ts` 5/5, D-14's shape —
  the W-9 ruling honored verbatim: a real 240-review + 600-applicant
  corpus ANALYZEd, `enable_seqscan = off` isolating the index proof,
  every plan LOGGED verbatim, the P3/W-9 regex shape accepting the
  planner's legitimate paths — the pipeline board read, the report's
  stage fold, the 360 aggregation's driving read, the cycle's whole
  review set). **THE SPECS** (`__db__/reporting/talent-reports.spec.ts`
  12/12 — the row universes pinned against the never-riding arms, the
  exact 2dp averages (BigInt minor units — the double-scaling bug the
  first red run caught, fixed with the re-run green), the A-4 bait
  scans, **the tenant-config arm** (a registered [60, 15] row re-bands
  the register — red line 5 proven at the report plane), the deny
  paths). **THE HONEST DISCLOSURE + STRUCTURAL REPAIR (the second
  NF-4-class finding)**: vitest 3.2.7 under the DB config **exits 0
  on SUITE-LEVEL failures** (a beforeAll crash — "Test Files 1
  failed" with process code 0; assertion failures exit 1 correctly) —
  the wave's own red run stamped VITEST_EXIT=0 through a faithful
  wrapper. **The repair — THE VITEST SUMMARY GUARD in
  `scripts/capture-evidence.sh`**: the stamp is now the MAX of the
  process code and the log's own vitest summary verdict (red
  summaries force VITEST_EXIT=1), proven both ways by the wrapper's
  self-tests. The prior waves' green stamps are not impugned (every
  earlier green log's summary counts match its stamp). Gates:
  typecheck/lint 8/8 · depcruise 1,993 · 14,855 · unit 8/8 (api 60 ·
  712) · the targeted DB families (the scope-label law — no
  migration/route delta): reporting 18 · 134/134 · hr 21 · 166/166 ·
  isolation 2 · 1,710/1,710 (the W-7 full-run expectation moves to
  259 files · 3,621) · check:rls scratch 307/0 · drift 312 = 312 ·
  i18n 6,433 + 371 (no delta — API-only) · manifests 13/13 · docs
  33/33 · id-ledger 0 · secrets 0 · capabilities agree · shells PASS
  · the negative boundary PASS. — PHASE-047

- 2026-11-19 — **PHASE-047 W-5 — THE WEB PLANE DELIVERED** (T-11 +
  T-12 + T-13 + T-14, the plan §3 W-5 + D-13; on the W-4 head
  `83362ff`, this session's fresh clone — the same-session evidence
  rule's TWELFTH consecutive wave): the FOUR SCREEN FAMILIES —
  `/hr/performance` (FIVE tabs: the cycle register with the one-way
  lifecycle acts, MY REVIEWS — the own-rows submission plane, the
  reviewer always the session's linked employee; the 360-kind
  overallScore REQUIRED / the manager's optional; the calibration
  view with **BR-090's aggregate panel** — the ≥ 3 relationships
  only, count/mean/min/max, the below-threshold notes; the goals
  cascade with BR-089's explicit weight check + the own-goals KRI
  triage; the competency framework + the tenant's 1–5 scale
  descriptors), `/hr/recruitment` (THREE tabs: the vacancy lifecycle,
  **BR-088's monotonic applicant pipeline** with the recorded REOPEN
  and the written-once hire link to the 045 employee master, and the
  panel interviews with the OWN-slot scorecard), `/hr/training`
  (THREE tabs: the program catalog — cost is money, ADR-0009; the
  enrollments register — the COMPLETED edge stamps completed_at with
  the result in the same write and never re-stamps; the
  certifications with the expiry chips — the sweep's probe-2
  visibility), and `/hr/org-structure` (THREE tabs: the org-unit tree
  with **the cycle-safe MOVE through the guarded API — never
  client-side reordering, D-09**, the position register, and **the
  HR-10 documents & alerts plane** — the tenant-wide alert list with
  the expiry chips + the register management + **the sweep's
  registration surface**: the tenant-configurable thresholds + the
  explicit off switch, red line 5's DATA-not-constants law)) + **THE
  EMPLOYEE 360 EXTENSION** on `payroll/employees/[id]` (the D-01
  placement card with the A-1 probation chip, the MANAGER-outcomes
  trend — BR-090 by construction, the active goals, the training
  records, the certifications, the document register with expiry
  chips, and the hired-applicant source record with its stage
  history; read-model composition over the module APIs, every fetch
  degrading honestly on its own permission plane) + **THE FOUR
  COMPOSITION READS** (the 046 W-5 precedent: the trend read
  (hr.performance.view, MANAGER-only), the goals read (the manage
  side; the OWN plane stays goals/own), the applicant-by-employee
  read (**null for no hire link — A7-indistinguishable, never a
  404**), and the D-01 placement read (hr.org.view, read-only on the
  substrate); ROUTE_PERMISSIONS **984 → 988**, no new keys, drift
  **312 = 312**) + **+308 i18n keys/locale** (6,125 → **6,433**,
  100% parity — D-12's exact-count law) + the localized talent error
  map + thirteen status localizers + the NAV flag-gating arm in the
  ui behavior suite (each flag hides its own row — the
  entitlement/authorization divergence proven at the resolver). The
  specs: **+35 web component tests** (5 files, the atp-promise-point
  pattern — the exact POST shapes, the honest no-permission notices,
  the local-refusal laws, the typed mirrors) + **the route-level
  spec 9/9** (the statutory-routes idiom: the four families' gates
  through the FULL Nest pipeline, the composition reads' laws, the
  own-rows law at HTTP — HR_SELF_NOT_LINKED — the ladder's + BR-088's
  typed refusals through the error filter; the world build honors the
  atomicity floor's lock order). Gates ALL GREEN (targeted DB
  families per the scope-label law — hr 19 · 151 · isolation 2 ·
  1,710 · identity 6 · 73 · billing 5 · 36 · payroll 11 · 88 ·
  sandbox+rls 2 · 16; the W-7 full-run expectation moves to **256
  files · 3,594**; typecheck/lint 8/8 0-cached · depcruise 1,986 ·
  14,812 · unit 8/8 — web 122, ui 43 · check:rls 307/0 from a scratch
  PG16 · drift 312 = 312 · i18n 6,433 + 371 · docs 33/33 · manifests
  13/13 · id-ledger 0 · secrets 0). **THE HONEST DISCLOSURE (§5 of
  the gate doc): a PRE-EXISTING 045 defect found by this wave's
  component tests** — `hr-self-board.tsx`'s conditional-expression
  Tabs children render EMPTY for every tab except the last (the
  Children.forEach null-overwrite; proven in a minimal jsdom repro);
  the W-5 boards are immune by construction (the data-slot shape);
  the 3-line repair is 045 scope — recorded for the owner's dispatch,
  NOT silently fixed here (the one-phase law). [PHASE-047]
- 2026-11-19 — **PHASE-047 W-4 — THE EXTERNAL HR BRIDGES DELIVERED**
  (T-10, the plan §3 W-4; on the W-3 head `7d22c49`, this session's
  fresh clone — the same-session evidence rule's ELEVENTH consecutive
  wave): the PURE layer first (`hr/domain/talent-bridge.ts` — the
  three export contracts' documented field lists with amendment A-4's
  PII cross-check made STRUCTURAL (the typed forbidden-axes list +
  the unit spec's walk: a future column that smuggles a PII axis
  fails the suite), the CSV/JSON rendering laws (UTF-8 BOM, RFC 4180,
  CRLF — the 046 remittance precedent reimplemented in-domain because
  hr may not import reporting's internals), and the two import row
  validators with the typed rejection vocabulary — 19 unit tests,
  60/60 files · 712 green); the bridges store (the three read-only
  export queries projecting EXACTLY the contract columns — the bait
  scan proves national_id/bank/nationality/probation_end never ride a
  payload — plus the batch code-axis resolution); the service (the
  three exports as CSV/JSON, read-only + audited
  `hr.bridge_exported`; the two imports riding the SAME machinery the
  in-app surfaces ride — submitReview's validation-first + BR-089 +
  draft-upsert + submit-CAS, enroll + the completion act — with the
  ROW-LEVEL VALIDATION REPORT: 15 typed reasons incl. DUPLICATE_IN_FILE
  (the attendance import's collapse law), ALREADY_SUBMITTED,
  GOAL_WEIGHTS_INVALID, NOT_IN_CYCLE_SCOPE, ALREADY_COMPLETED (the
  compliance record's completed_at never re-stamped),
  ENROLLMENT_WITHDRAWN, PROGRAM_RETIRED; BR-090's posture holds at the
  bridge BY CONSTRUCTION — the appraisal contract ships MANAGER
  outcomes only, no reviewer axis, the 360 inputs never leave); the
  controller (5 routes: the three GET exports streaming under @Res()
  per the remittance precedent — `payroll.employees.view` ×2 ·
  `hr.performance.view` ×1 — + the two POST imports under the
  envelope — `hr.performance.manage` · `hr.training.manage`;
  ROUTE_PERMISSIONS **979 → 984**, no new keys, drift 312 = 312) +
  THE INTEGRATIONS README's §3.10 (the bridge contracts' field
  tables + the two import payload shapes + the rejection vocabulary
  + the Workday/BambooHR REFERENCE MAPS — documented profiles, no
  live connector, the NO-FABRICATION rule governs); the DB spec
  `talent-bridges.db.spec` 13/13 (the exports' content + the SEEDED
  PII BAIT scan + the tenant boundary + the audits; the imports'
  every reason arm + the in-file collapse + the idempotence laws);
  the error taxonomy's ONE new 422 code (BRIDGE_IMPORT_INVALID —
  falls through by design, no filter registration needed). — **THE
  NF-9/NF-10/NF-11 FIXES (the owner's W-3 verification findings)
  delivered with the wave:** NF-9 the org move's descendant match is
  `starts_with(path, oldPath || '.')` — LITERAL prefix semantics (the
  W-3 LIKE shape's `_` wildcard would have corrupted a sibling tree
  whose code matched at the underscore position; the adversarial
  close-code arm (d4) — `ADV{seq}_EAST` vs `ADV{seq}XEAST` — pins the
  sibling untouched); NF-10 the hire CAS's written-once arm
  (`AND hired_employee_id IS NULL`, active only when the statement
  carries a link) added for real per the owner's preferred remedy —
  the store header's `casHireApplicant` misnomer corrected, both
  service doc sites now truthful, and the store-level arm (d2) pins
  ZERO rows + zero residue on an OFFER-but-already-linked floor;
  NF-11 the W-3 gate doc's unit row carries the dated 58 → 59
  correction. Gates (all same-session, wrapper-captured,
  `audit-evidence/phase047-w4/`): typecheck/lint 8/8 (0 cached,
  forced) · depcruise **1,971 · 14,672** (+6 modules: 4 src + 2
  specs) · unit 8/8 (api **60 · 712** = 59 · 693 + the 19 pure tests
  in the new file) · the new spec 13/13 + the hr folder **18 · 142**
  (17 · 127 + the new file + the two NF arms) + payroll 11 · 88 + the
  isolation/identity set 6 · 1,761 green (the scope-label law: no
  migration this wave — the full DB suite does not re-run; W-7's
  expectation moves to 255 files · 3,585) · check:rls scratch **307
  catalog tables, 0 violations** (the 99-chain from zero) · drift
  312 = 312 · i18n 6,125 = 6,125 + 371 (no i18n delta — the bridges
  are API-only) · manifests 13/13 · docs 33/33 · id-ledger 0 errors
  · history-secrets 0 · capabilities agree · shells PASS · boundary
  PASS.
- 2026-11-19 — **PHASE-047 W-3 — RECRUITMENT + TRAINING/ORG +
  DOCUMENTS + THE SWEEP DELIVERED** (T-07 + T-08 + T-09, the plan §3
  W-3; on the W-2 head `83bfc19`, this session's fresh clone — the
  same-session evidence rule's TENTH consecutive wave): the PURE
  layer first (`talent-math.ts` extended — BR-088's rank-law stage
  machine (forward always, skips included; REJECTED→SCREEN the ONE
  recorded backward edge), BR-091's normalizeSweepWindows/sweepBands/
  expiryDedupeKey (the DISJOINT day-bands + the exact four-segment
  key `hr:{kind}:{employeeId}:{documentId}:{threshold}` with the
  documented dash placeholder) — 9 unit tests, 26/26 with W-2's 17);
  **MIGRATION `0099_hr_alert_jobs`** (the wave's honest slot note:
  the plan §2 listed 0095–0098 only — D-06's own "the 044 pattern"
  config row + "run stats stamped" + amendment A-2's
  tenant-configurable 30/7/0 (red line 5: DATA with fail-closed
  documented defaults) REQUIRE the config surface): the hr_alert_jobs
  registration row (thresholds jsonb DEFAULT '[30,7,0]', is_active,
  the stamped run stats) + the 'hr' notifications category widening
  (both CHECK domains); the journal 0098 → 0099 with the pins moved;
  the stores ×4 + the services ×5 — the recruitment engine (the
  vacancy lifecycle CAS; BR-088's advance act; the reopen act; THE
  HIRE ACT linking an EXISTING employee — D-01 exactly: the talent
  layer never writes the employees table, the link writes ONCE in
  one conditional statement with the OFFER→HIRED hop + the history
  record; the panel scorecards with the own-rows law structural),
  the training engine (the exact-decimal cost; the natural key's
  typed 409; the completion act (acceptance #4); the certification
  register — issuer and expiry intact), the org engine (the dot-free
  code law; the D-09 move under the NEW T-20 `talent.org-plane`
  gate — the same pure wouldCreateCycle — with the materialized-path
  subtree rewrite; positions' reports_to the same guard; the HR-10
  register), THE ALERTS SERVICE + the `hr-expiry-sweep` pg-boss job
  (the phase doc's verbatim queue name, daily 04:15 UTC, the
  any-talent-flag entitlement gate): the four probes over the
  pre-built expiry indexes, the disjoint bands (one alert per item
  per threshold pass — no catch-up, no per-item stamp column), the
  owner-targeted 'hr' notifications with the structural BR-091
  keys, the severity ladder, the honest expired/today titles, THE
  PII LAW (the document numbers never ride the payload), the 044
  config law (absent = defaults fire; explicit inactive = skip;
  garbage = fail-closed defaults), run stats stamped, audited —
  never a repair, only the alert; 35 routes on the matrix §3.25
  keys (+35 ROUTE_PERMISSIONS rows, 944 → 979 — the true
  NF-8-corrected base; the in-phase error-filter registration);
  the DB specs ×3 (the plan §4's rows): talent-recruitment 15/15
  incl. **the stage CAS race as a real two-transaction duel** + the
  hire link (acceptance #3) + the own-rows scorecard refusals,
  talent-training-org 9/9 incl. the completion act + the org-tree
  path rewrites + D-09 both guards,
  talent-documents-sweep 6/6 incl. **THE SWEEP (acceptance #5):
  the four probes at 30/7/0, the exact dedupe keys, THE RE-RUN
  ZERO-NEW-ROWS PROOF (BR-091 structural), the NULL probation skip
  (fail-open — no fabricated alert), the config row's
  defaults/custom/off-switch/stamped-stats**. **THE NF-7/NF-8
  RECORD FIXES (the owner's W-2 verification findings) delivered
  with the wave:** the dated quadrant note at the W-2 gate doc's
  self-test row (the preserved log holds the vitest-red quadrant
  only; future self-tests keep all four quadrant logs) + the dated
  919→944 corrections at all three NF-8 sites (the plan §0's W-2
  note, the W-2 gate doc §5, the CHANGELOG W-2 entry). Gates
  (same-session, wrapper-captured, `audit-evidence/phase047-w3/` —
  24 files): typecheck/lint 8/8 (0 cached, forced) · depcruise
  1,965 · 14,630 (+16 modules) · unit 8/8 (api 59 · 693) · **THE
  FULL DB SUITE re-ran (the migration delta's scope-label law):
  254/254 files · 3,572/3,572, 0 failed, 0 skipped** (5 chunks,
  every one wrapper-captured) · check:rls scratch 307/0 (the
  99-chain from zero) · drift 312 = 312 · i18n 6,125 + 371 ·
  manifests 13/13 · docs 33/33 · id-ledger 0 errors ·
  history-secrets 0 · capabilities agree · shells PASS · boundary
  PASS. Evidence: the [W-3 gate
  doc](../operations/gate-evidence/2026-11-19-phase047-w3.md) +
  `audit-evidence/phase047-w3/`. — PHASE-047

- 2026-11-18 — **PHASE-047 W-2 — THE PERFORMANCE + GOALS ENGINES
  DELIVERED** (T-05 + T-06, the plan §3 W-2; on the W-1 head
  `786636a`, this session's fresh clone — the same-session evidence
  rule's NINTH consecutive wave): the PURE layer first
  (`hr/domain/talent-math.ts` — aggregate360/visible360 (BR-090's
  per-relationship {count, mean, min, max} + the ≥ 3 filter),
  goalWeightSum/weightsExactly100 (BR-089's exact scaled-integer law),
  rollupGoalProgress (ONE half-up rounding point at the total),
  expectedPctThrough + triageKriProgress (the KRI pace fold),
  wouldCreateCycle (D-09's bounded walk) — 17 unit tests; **the
  unit-first law caught a real infinite-loop bug** in the guard's
  first shape (`!seen.add(cursor)` is always truthy — the walk never
  terminated on a pre-existing loop; fixed `has`-before-`add` BEFORE
  any consumer landed)); the talent store (every write a conditional
  statement — the cycle CAS, the review upsert's WHERE-immutable, the
  submit CAS, the goals' tri-state update); the performance engine
  (the one-way DRAFT→ACTIVE→CALIBRATION→CLOSED ladder under the NEW
  `talent.cycle` T-20 gate on the SAME atomic floor; validation-first
  review submission with the window/scope/scorecard laws + BR-089's
  zero-residue gate; the BR-090 aggregate read + the typed 422; the
  calibration act; the competency framework's CRUD) + the goals engine
  (the cascade with the D-09 re-parent guard + the same-cycle parent
  law + the natural key (CANCELLED keeps its title slot); the KRI
  progress triage as the own-rows act; BR-089's explicit check); 25
  routes on the matrix §3.25 keys (+25 ROUTE_PERMISSIONS rows, 920 →
  945 *[dated 2026-11-19, W-3 — the owner's W-2 verification finding
  NF-8: the true verified figures are 919 → 944, off by one on both
  ends (three independent counts at both heads; the +25 delta and the
  hr sub-count 88 are correct)]; the in-phase error-filter
  registration — the SF-027-001
  lesson); the DB spec 14/14 incl. **the CAS race as a real
  two-transaction duel** (the loser's WHERE re-evaluates against the
  winner's commit — zero rows, one version bump), BR-089/090 BOTH
  WAYS, the end-to-end cycle (acceptance #2 — the exact rollup
  52.50/65.00 worked examples, the CLOSED immutability), the KRI
  triage, the cascade, the framework, the tenant boundary. **THE
  NF-4/NF-5 RECORD FIXES (the owner's W-1 verification findings)
  delivered with the wave:** the dated false-stamp notes at the W-0/W-1
  gate docs' claim sites (both red logs' `VITEST_EXIT=0` stamps were
  false — the captures ran without pipefail and stamped the TEE's 0)
  + **the structural fix `scripts/capture-evidence.sh`** (pipefail +
  `PIPESTATUS[0]`; the controlled-red self-test proof: a real vitest
  red stamps `VITEST_EXIT=1`; every W-2 evidence log is
  wrapper-captured) + the 25→23-files dated correction in the plan's
  W-1 DELIVERED note (NF-6: chat-only, no repo change). Gates:
  typecheck/lint 8/8 · depcruise 1,949 · 14,495 (+8 modules) · unit
  8/8 (api 59 files · 684) · the new spec + the hr (14 · 97) + payroll
  (11 · 88) + isolation/identity (6 · 1,747) folders green · check:rls
  scratch 306/0 · drift 312 = 312 · i18n 6,125 + 371 · manifests 13/13
  · docs 33/33 · id-ledger 0 errors · history-secrets 0 · capabilities
  agree · shells PASS · boundary PASS (the full DB suite does not
  re-run this wave — the scope-label law; W-7's expectation 251 files
  · 3,536). Evidence: the [W-2 gate
  doc](../operations/gate-evidence/2026-11-18-phase047-w2.md) +
  `audit-evidence/phase047-w2/` (22 wrapper-captured logs). — PHASE-047
- 2026-11-18 — **PHASE-047 W-1 — THE FOUNDATION WAVE DELIVERED**
  (T-01 + T-02 + T-03 + T-04, the plan §3 W-1; on the 029-wave head
  `e6e61a1`, this session's fresh clone — the same-session evidence
  rule's EIGHTH consecutive wave): **migrations 0095–0098** — the
  fourteen talent tables in three clusters (performance: cycles /
  reviews-with-the-360-rows (BR-090's substrate, the
  SELF⟺reviewer=reviewee CHECK) / competencies / the 1–5 scale
  (CHECK-banded) / goals (the cascade + BR-089's structural floor);
  recruitment: vacancies / applicants (BR-088's monotonic stage CHECK +
  the stage_history audit append) / interviews (per panelist per round);
  training/org/documents: programs (ADR-0009 cost) / enrollments /
  certifications / org_units + positions (D-09's cycle-safe substrate) /
  employee_documents) + the employees extensions (D-01 `position_id` ON
  DELETE SET NULL — the documented extension on the frozen substrate;
  D-02 + amendment A-1 `probation_end` nullable FAIL-OPEN, PII-registered
  in the same increment) + 0098 DATA-ONLY (the twelve permission keys
  (matrix §3.25, 300 → 312) + the role grants + the FOUR FEATURE FLAGS on
  business + enterprise + the four manifest enablements + the competency
  scale seed through the 0093-gated sweep with the onboarding hook).
  **THE ENTITLEMENT/AUTHORIZATION DIVERGENCE recorded:** the four flags
  (hr.performance/recruitment/training/org — the manifest schema's
  single-segment module.feature law) gate the capability; the twelve
  permission keys ride ROLES — 045/046's one-key-both-jobs shape does not
  fit the manifest schema (found in-session when the schema rejected the
  dotted permission keys; designed + documented per the phase doc's own
  flag list, matrix §3.25's dated note). The one-increment mirrors:
  Drizzle +14, tables.registry +14 (the A-suite +84), ENTITY_CATALOG
  292 → 306, the drift list + the spec's copy, FEATURE_DEPS +4 (each flag
  → payroll.employees), templates.ts + the docs mirrors + the golden
  effective-configs re-pin (31 of 37 moved, the dated review note) + the
  layer-fixtures + the template-apply specs' stored-hash re-pins +
  starter-chain extensions, NAV_ITEMS +4 (flag-gated; the screens land
  W-5), i18n +4 keys/locale (6,125 = 6,125), the PII inventory rows
  (A-1 + A-4), talent-errors.ts (the typed taxonomy), talent-canonical.ts.
  **The honest engineering note:** the 0098 §4 gate's first
  FOR-INSERT…WITH CHECK shape failed PG16's RLS evaluation under the
  sweep's INSERT…SELECT…ON CONFLICT — reproduced with an in-session
  scratch probe (FOR INSERT: the RLS violation; the 0094 FOR-ALL shape:
  green); the proven shape governs, recorded at the statement site.
  Gates: typecheck/lint 8/8 · depcruise clean 1,941 · 14,439 (+2 modules
  — the disclosure law) · unit 8/8 (api 667 · web 87 · mobile 393 ·
  desktop 274 · ui 42 · contracts 56 · domain-core 38 · sync-core 36) ·
  **THE FULL DB SUITE 250/250 · 3,522/3,522 · 0 failed · 0 skipped** (5
  chunks; the plan's expected 3,438 + 84 exactly; one disclosed
  census-pin repair re-run green, both logs kept) · A1–A10 ×14 green ·
  drift **312 = 312** · check:rls **306 / 0 violations** (scratch-PG16 +
  in-suite) · i18n 6,125 + 371 · manifests 13/13 · docs 33/33 · id-ledger
  0 errors + self-test OK · history-secrets 0 · capabilities agree ·
  shells PASS · the negative boundary PASS. Evidence:
  [gate-evidence/2026-11-18-phase047-w1.md](../operations/gate-evidence/2026-11-18-phase047-w1.md)
  + `audit-evidence/phase047-w1/` (25 logs). NOT production approval.
  NEXT: W-2 — the performance + goals engines. — PHASE-047

- 2026-11-18 — **THE 029 MAINTENANCE WAVE — the eos-provision ruled
  option-(A) fold DELIVERED** (the owner's W-9 verification +
  plan-approval dispatch ruling; a SMALL STANDALONE maintenance wave in
  the W-8/W-9 pattern, payroll-module scope, delivered between 047's
  W-0 and W-1 on the W-0 head `6ffd79d` — NOT inside 047's ledger-free
  waves; the same-session evidence rule's seventh consecutive wave,
  this session's fresh clone): `payroll.eos-provision`'s register side
  folds the accumulated G-54 true-up deltas — the standing model's law
  (`balance = (unsettled ? Σ eos_accrual over POSTED runs : 0) +
  Σ eosb_calculations.delta`), so the `payroll-eos-ledger-tie` holds in
  EVERY world. The fold is visible (its own `trueUp` column + footer
  total; the balance retitled "Standing balance"); the row universe
  extends to the computations (a true-ups-only employee renders — the
  pre-fold gap that failed the tie on their account); the tie
  declaration names both sides' shapes; the 4dp numeric-literal
  defaults on both aggregates (a no-row aggregate renders "0.0000",
  never a bare "0" — a case the pre-fold universe never rendered).
  **Block-on-fail RETAINED** (re-proven in the true-up world by the
  seeded-drift arm: register 41,500 ≠ GL 42,500 → every export blocked
  → the restore re-ties green). **The golden re-pinned BOTH worlds:**
  the no-true-up PAY world (payroll-rules.spec — every legacy
  assertion unchanged, + the trueUp 0.0000 pins) + the true-up PCR
  world (payroll-compliance-reports.spec +2 tests — the true-ups-only
  row 40,500.0000, Σ standing 42,500 == the GL 42,500). The W-3/W-6
  design point RESOLVED at its contract site (the dated DELIVERED
  note; the historical paragraph kept verbatim — the record never
  rewritten); **the SAFE-direction block STANDS DOWN**;
  `payroll.eosb-liability` remains the entitlement view. REPORT_CATALOG
  re-pinned (the row's source + the notes paragraph). Gates: typecheck
  8/8 (0 cached) · lint 8/8 (0 cached) · depcruise clean 1,939 ·
  14,434 · unit 8/8 (api 667 · web 87 · mobile 393 · desktop 274 · ui
  42 · contracts 56 · domain-core 38 · sync-core 36) · the pair 26/26 ·
  the reporting folder 17 · 122/122 (chromium-1248 env-prep applied
  mid-battery — the cold container's first run 120 passed | 2
  browser-skips, disclosed; the re-run 122/122) · the payroll folder
  11 · 88/88 · docs 33/33 · drift 300 = 300 · i18n 6,121 + 371 ·
  id-ledger 0 errors + self-test OK · history-secrets 0; the full DB
  suite NOT re-run (no migration/schema/route change — the scope-label
  law). The DB-suite census moves **3,436 → 3,438** (the +2 re-pin
  tests — the plan §0 baselines note, dated). Evidence:
  [gate-evidence/2026-11-18-maintenance-029.md](../operations/gate-evidence/2026-11-18-maintenance-029.md)
  + `audit-evidence/maintenance-029/` (15 logs). NOT production
  approval. — PHASE-029 / DECISION

- 2026-11-18 — **PHASE-047 — THE MASTER PLAN APPROVED (five binding
  amendments) + the 0071/029 rulings + W-0 (the clean-environment
  baseline) delivered** (the owner's W-9 verification + plan-approval
  dispatch; W-9 ACCEPTED at `2956c27`): the plan's §1a records the FIVE
  BINDING AMENDMENTS — **A-1** `employees.probation_end` APPROVED
  (nullable date, fail-open — NULL = not tracked, the sweep skips
  NULLs, no alert ever fabricated; the alert-input mirror of
  nationality's fail-closed; registered in the PII inventory in the
  same increment), **A-2** BR-091 CONFIRMED with two precision edits
  (the BUSINESS_RULES text names the dedupe key's shape
  `hr:{kind}:{employeeId}:{documentId}:{threshold}` + states 30/7/0 as
  the documented tenant-configurable default — "per configured
  threshold pass (documented default 30/7/0)"), **A-3** the closure tag
  `phase/047`, **A-4** the talent tables' PII fields enter the PII
  inventory in the migration increment + the three export contracts
  cross-check their field lists against it (the payslips/remittance
  precedent), **A-5** the W-0 baseline runs at the then-current head
  and records it as such (`2956c27`; the plan's §3 W-0 "untouched W-9
  head 8fab3ed" phrasing corrected with the dated note);
  **TWO LONG-STANDING OWNER INPUTS RULED:** 0071 warehouses-sweep — NO
  REPAIR (the flag CLOSES as ruled-no-action; the pick-strategy arm
  rides `upsertPickStrategyRow`, structurally idempotent on the
  tenant+warehouse unique — verified by the owner; the record note at
  the 0094 header) + 029 eos-provision — option (A) fold the deltas
  (block-on-fail retained, the 029 golden re-pinned in the true-up
  world; a SMALL STANDALONE maintenance wave at the session's
  scheduling discretion, NOT inside 047's ledger-free waves; the ruling
  recorded at the contract's design-point site); **W-0 DELIVERED** (the
  plan §3 W-0, in this session's fresh clone — the same-session
  evidence rule's sixth consecutive wave): frozen install 6.5s ·
  typecheck 8/8 (0 cached) · lint 8/8 (0 cached) · depcruise clean
  **1,939 · 14,434** (the fresh-clone re-baseline) · unit 8/8 (api 58
  files · 667 · web 87 · mobile 393 · desktop 274 · ui 42 · contracts
  56 · domain-core 38 · sync-core 36) · **THE FULL DB SUITE 250/250
  files · 3,436/3,436** (5 chunks 59+57+60+66+8, the 8-file
  load-shaped family isolated; THE HONEST NOTE: one fcm-channel flake
  on the first chunk-02 run — `outcome.sent` false on a just-opted-in
  device — green standalone 8/8 + green pair + green identical
  full-chunk re-run 60/60 · 482/482, every log kept incl. the red run;
  the standing DB-suite serial-order sensitivities watch item, NOT a
  head regression) · drift 300 = 300 · check:rls 292 (the standalone
  scratch-PG16 run + the in-suite co-proof) · i18n 6,121 = 6,121 +
  mobile 371 = 371 · id-ledger 0 errors + self-test OK (G 54 · INV 32
  · BR 87) · history-secrets 0 · docs 33/33 · manifests 13/13 ·
  capabilities agree · shells PASS · the negative boundary PASS;
  W-1 (the foundation wave) NEXT — NOT production approval — [W-0
  evidence](../operations/gate-evidence/2026-11-18-phase047-w0.md) +
  `audit-evidence/phase047-w0/` — PHASE-047
- 2026-11-18 — **PHASE-046 W-9 — the P4 ruling + NF record wave** (the
  owner's W-8 verification dispatch, on the W-8 accepted head `515b80a`):
  **THE P4 REPAIR** (the ruling §6, option (i) — the P3 precedent's
  shape, test-expectation repair ONLY, zero production change): the
  oa06-budgets P4 assertion WIDENED from "rides pk_payroll_runs" to the
  stable OA-06 law — INDEX-DRIVEN, no seq-scan — accepting the PK Index
  Scan (pk/uq), a bitmap on pk/uq, or the tenant-prefix bitmap path
  (ix_payroll_runs_tenant_period_status); a strict superset of the old
  pattern (every old alternative preserved verbatim); the observed plan
  still logged verbatim; the forced-plan pin (ii) and the probe
  isolation (iii) REJECTED per the ruling — the W-8 plan-choice flake
  class (W-8's 3/6 + the verifier's 2/5, P4 ONLY, both plans
  index-driven, latent since W-7's T-16) CLOSED, proven: 10
  payroll-folder runs ALL 88/88 green with VITEST_EXIT=0 — every one on
  the previously-RED tenant-prefix bitmap path (this sandbox's folder
  coin lands bitmap-side 10/10 — the repair-critical side; the flip is
  timing-dependent, NOT forced) + the standalone oa06 4/4 on the PK
  path + the subset guarantee for W-8's kept PK-path greens;
  **THE NF RECORD CORRECTIONS** (step 2 `ee4f6a9`, dated notes at the
  original claim sites): NF-1 the W-8 gate doc §5's "ran in the
  verifier's sandbox" misattribution corrected (the W-7 cruise ran in
  the W-7 DELIVERY session's own pre-reset sandbox per the
  same-session evidence rule; the verifier never ran depcruise; the
  conclusion strengthened — this clone re-proves 1,939 · 14,434, the
  verifier's exact fresh-clone count), NF-2 the depcruise diff claim
  pinned to the cruise head `21f09cd7` (7 M / 0 A / 0 D there;
  7 M / 15 A / 0 D at the delivered head — the wave's own evidence +
  gate doc), NF-3 the capture-convention note at the W-8 §6 inventory
  (the red log's EXIT=0 is the PG teardown's, NOT vitest's; from W-9
  on every log carries VITEST_EXIT=N under set -o pipefail); the
  scope-labeled battery: typecheck/lint 8/8, depcruise clean
  1,939 · 14,434, unit 8/8 (api 667/667 · desktop 274 — chromium-1248
  re-prepared, the known gap), the payroll folder 10 × 88/88 + the
  standalone 4/4, the reporting folder 17 · 120/120 (the adjacent
  control), docs 33/33, drift 300 = 300, i18n 6,121 = 6,121 · 371 =
  371, id-ledger + history-secrets clean — [W-9 gate
  doc](../operations/gate-evidence/2026-11-18-phase046-w9.md) — PHASE-NNN
- 2026-11-18 — **PHASE-046 W-8 — the honest-record + exactness wave** (the
  owner's W-7 verification findings, the 8252b5b precedent, on the W-7
  closure head `4ddb39f`): **THE INV-032(c) TIE DEFECT REPAIR** —
  `foldEosbTiers` (statutory-math.ts) divided by 30 BEFORE multiplying;
  the finite-precision intermediate under-approximates the non-terminating
  1/30, so EXACT-TIE inputs (the exact rational days × base / 30
  terminating at the 5th decimal — half-up's tie point) rounded DOWN one
  half-unit where the pinned law rounds UP (the owner's proof: tiers
  [{0, ∞, 1.0000}], years 1.0, eosBase 160,146.4635 → engine 5,338.2154,
  law 5,338.2155; ~0.626% of random 4dp bases at days = 1.0, magnitude
  0.0001 per tier line; only the /30 divide affected — the
  contribution/PIT divides are by 100, exact) — repaired by the one-line
  multiply-first reorder (days × base exact within the 34 digits, every
  exact tie terminates within them, so the /30 is exact AT the tie) + the
  FIXED TIE FIXTURE in the unit spec (25 → 26/26) + the interface doc's
  exact-rational wording; **THE PROPERTY-WING SEED PIN** — the wing was
  NOT deterministic (fast-check's default seeding is random per run; the
  W-6 gate's 666/666 was seed-luck that hid the defect — the owner
  reproduced 2 green / 1 red in three runs, counterexample seeds
  1688137087 + 870425838) — the seed is now PINNED (1688137087, a
  counterexample seed itself, so the regression is baked into every run)
  + the false "deterministic" header claim corrected with the dated note;
  **THE F1 LITERAL-TRUTH CORRECTIONS** — (a) the "disclosed in the row"
  claim was false at W-7 delivery (the one-wave-late W-6 block's
  disclosure lived only in the completion report §6 + the gate doc): the
  disclosure now lives IN the IMPLEMENTATION_STATUS row itself; (b) the
  W-7 delivery message said "19 logs" — the directory holds 18
  (recounted, listed in the W-8 gate doc); (c) "deterministic" corrected
  at all three record sites (the status row, the completion report §3,
  the W-6 gate doc) with dated notes. The scope-labeled battery on the
  affected surface: typecheck/lint 8/8, depcruise clean, api unit
  667/667, the payroll DB folder 11 files · 88/88 in the kept green log
  — WITH THE NEW W-8 FINDING DISCLOSED: the P4 oa06-budgets probe is
  PLAN-CHOICE FLAKY in the folder context (3 green / 3 red across six
  identical runs; both plans index-driven; NOT the engine fix —
  standalone green, the same tree green/red within minutes; the repair
  options + both plans in the W-8 gate doc §4, the owner's ruling
  requested) — the reporting DB folder 17 files · 120/120 (the fold's
  complete consumer set — the full DB suite NOT re-run: no
  migration/schema/route change), the property wing 3× consecutive
  green (the determinism proof), docs 33/33 (after the gate doc
  landed), drift 300 = 300, i18n 6,121 = 6,121, id-ledger +
  history-secrets clean —
  [W-8 evidence](../operations/gate-evidence/2026-11-18-phase046-w8.md).
- 2026-11-17 — **PHASE-046 COMPLETE — the W-7 closure wave** (T-15 + T-16 +
  T-18 + migration 0094, on the W-6 delivery head `a83874f`; the owner's
  W-6 verification + the one-word record correction received — the goldens
  title fix landed under the F1 literal-truth law): **MIGRATION 0094 — THE
  RLS LATENT NO-OP CLASS REPAIR** (the owner's §1a.6 ruling, one file, the
  0093 pattern): the exhaustive FROM-"tenants" sweep inventory 0001…0093 in
  the header (affected: 0009's master-data basics ×14 + 0092's five
  remaining families; examined-not-affected: 0063's definer reader, 0064's
  BYPASSRLS definer sweep, 0092 §1/§2's platform-policy paths, 0093's own
  repair; EXCLUDED and flagged: 0071's FROM-"warehouses" location-tree
  sibling — outside the ruled class, the runtime `ensureDefaultBin` lazy
  path is the canonical seeder — never guessed), the idempotent ON
  CONFLICT DO NOTHING re-materialization against the CANONICAL current
  shapes (statutory-canonical.ts — the one-source law; the 0092↔canonical
  name drift disclosed in the header, never silent), the temporary
  migration-plane policy gate (created + self-dropped in the one file —
  the final policy set is EXACTLY the pre-0094 set), the pre-state
  verification end-to-end on embedded PG16 (S1 the pre-0009 tenant
  repaired · S2 the post-0009 tenant idempotent · S3 the onboarded tenant
  untouched · GOSI untouched · the platform operations tenant — the one
  tenant existing at migration time — carries the full repaired set in
  the FROM-ZERO chain itself; the output kept in
  `audit-evidence/phase046-w7/m0094-prestate-verification.log`), and the
  journal/manifest/spec pins to 94 with the chain re-proven from zero.
  **T-15 THE CANON DOCS WAVE**: JOURNAL_RULES §7's G-52/G-53/G-54 rows +
  entry 17 (the statutory PROFILE tables are NOT ledger documents) +
  POSTING_ENGINE §4.1's `payroll_remittance`/`eosb_calculation` source-key
  rows + the non-ledger note extension; ACCOUNTING_INVARIANTS' Statutory
  exactness section (INV-032 (a)/(b)/(c) incl. the table-level
  `ck_eosb_calculations_delta` law); BUSINESS_RULES' statutory section
  (BR-085 the verification gate · BR-086 the runs-only monopoly · BR-087
  the delta-only true-up); NAVIGATION_MODEL's two registry rows + the §9
  LIVE row; PHASE_ACCEPTANCE_CRITERIA's §PHASE-046 (the first v3.0
  register entry); **the STATUTORY_VERIFICATION_REGISTER landing**
  (`docs/decisions/product/STATUTORY_VERIFICATION_REGISTER.md` — every
  seeded row: citation, status, reviewer/date, blocking effect; the open
  items exactly two: the SANED 15,000 ceiling + the EOSB M/51 Art. 84
  text; the AE/EG/JO pending sets the owner's open item); the ID_LEDGER
  flip (the PHASE-046 row DELIVERED — G-01…G-54 · INV-001…032 ·
  BR-001…087; the checker's probe 7 moved to G-55/PHASE-048 per the
  fixture-drift law, self-test all-probes-OK). **T-16 THE FULL GATE
  SWEEP** at the final head + the OA-06 EXPLAIN budgets P1–P4 pinned as
  the permanent `__db__/payroll/oa06-budgets.spec.ts` (the 041/044/045
  method; the plans logged). **T-18 THE CLOSURE**: the completion report
  (the 10 acceptance criteria evidenced), the triple flip (the phase doc
  header + IMPLEMENTATION_STATUS + NEXT_ACTION → PHASE-047), the archives
  rebuilt + byte-verified (`ERP_PLATFORM_PHASE046.zip` + the standing
  043/045), and the tag `phase/046`. Standing: PHASE-043 + RISK-031/
  RISK-032 OPEN; §7(b)'s three 045 final-audit documentation remarks
  remain the owner's open input (their text never entered the record —
  never fabricated); NOT production approval.
- 2026-11-13 — **PHASE-044 post-closure audit fixes, wave 5** (the owner's
  review of the fourth wave at head `8f943aa` — the union fix accepted,
  then the remaining sequential scenario from the wave-4 §5 limitation: a
  PLACED serial whose ledger corroborates the placement exactly (+1 here /
  +1 across all warehouses) while its `item_serials` status is `sold` was
  skipped without a registry check; evidence:
  [the wave-5 gate-evidence ledger](../operations/gate-evidence/2026-11-13-post044-audit-fixes-wave5.md)):
  THE PLACED-SERIAL REGISTRY CONFLICT HIDING — `classifyShortfall`'s placed
  branch (`wms.service.ts` 730–744) examined the bins and the ledger, then
  `continue` without ever examining `registryStatus` (the registry-vs-ledger
  check existed only on the unplaced/provable branch). The owner's
  prescribed case (serial A in a bin qty 1, ledger net 1 here / 1 total,
  registry `sold`; serial B `in_stock`, ledger net 1, never placed;
  `item_stock` 2, Σ bins 1) was run on the pre-fix code FIRST and
  confirmed on a real database: the position STARTED as a VISIBLE DEFICIT
  in the nightly probe (bins 1 vs stock 2), the pre-fix pass classified B
  provable (WRITABLE), wrote its unit, Σ bins landed on 2 ==
  `item_stock`, and the probe went GREEN — a visible deficit ERASED BY the
  migration while A's registry conflict (a sold unit occupying a bin its
  ledger still calls in stock) hid from every recurring detector (the
  wave-4 §5 claim "the probe cannot see such a position anyway (bins ==
  ledger ⇒ no shortfall row)" was true only for the already-balanced
  shape; its "this wave guarantees the migration cannot CREATE such a
  hidden state from a visible one" was FALSE for this shape until now).
  THE FIX — a serial whose bin rows place it (here, or at another
  warehouse) while its registry status is anything other than `in_stock`
  (`sold`/`returned` — migration 0015's complete vocabulary) is a NAMED
  conflict: "the registry-status conflict for a placed serial", an
  INDEPENDENT check alongside the over-placement and
  ledger-corroboration notes, feeding the wave-3 totals-matching guard
  (residue 0 + a named conflict ⇒ NON_RECONCILABLE, nothing written, the
  deficit stays visible to the probe). The other registry contradiction
  shapes reviewed under the SAME logic (the owner's no-redesign
  directive): the unplaced mismatch keeps its wave-3 note
  (test-proven unchanged); a registry `in_stock` with a zero ledger net
  claims nothing and cannot hide (stays unnamed by design). The OPERATING
  LIMIT documented as demanded: the aggregate probe is a NECESSARY
  condition, NEVER a proof that every batch and serial is correct —
  registered as RISK-031 (the risk register's new "Operational risks"
  section) and written operator-facing as the runbook's new §9 ("The
  nightly probe's known limits"), including the already-balanced blindness
  shape (Σ bins == `item_stock` with disagreeing sources is invisible to
  BOTH detectors — a per-batch/per-serial recurring detector remains
  future hardening). `wms-backfill-placed-registry.spec` (7 tests): the
  owner's case dry-run/live/re-run (all refuse, the probe keeps bins 1 vs
  stock 2), the `returned` variant (same logic), the PARTIAL variant (the
  proven sibling still written under a visible residue — the guard only
  forbids the HIDING write), the healthy WRITABLE counterpart (an
  agreeing registry still heals, the probe clears), and the unplaced
  control (the wave-3 path unchanged) — 7/7 on the fix, 5 failed pre-fix
  exactly as predicted (the two negative controls passed both sides); the
  sibling WMS db corpus 9 files 62/62 (the wave-3 conflicts spec 7/7 and
  the wave-4 bins-no-ledger spec 9/9 — no regression); api unit 51/51
  files 576/576 (after the one-time sandbox chromium re-bootstrap);
  tsc/eslint/prettier/depcruise/docs:validate/id-ledger all clean. Runbook
  §1/§3/§5/§9 + RISK-031 updated.

- 2026-11-13 — **PHASE-044 post-closure audit fixes, wave 4** (the owner's
  review of the third wave at head `0038fc0` — the checker fix accepted,
  then ONE point from the wave-3 §5 recorded limitation: a batch with a
  positive BOX balance and NO ledger movements may HIDE its conflict from
  the total probe, not merely leave it unreported; evidence:
  [the wave-4 gate-evidence ledger](../operations/gate-evidence/2026-11-13-post044-audit-fixes-wave4.md)):
  THE BINS-WITHOUT-LEDGER HIDING — `listBatchDistribution`'s population
  was LEDGER-DRIVEN (`FROM ledger l`), so a batch whose bins hold stock
  with ZERO ledger legs at the warehouse was never listed, never named.
  The owner's prescribed case (batch A in the boxes 8 with no ledger
  movements, batch B in the ledger 2 / boxes 0, `item_stock` 10) was run
  on the pre-fix code FIRST and confirmed on every axis: the pass wrote
  B's pinned 2, classified the position WRITABLE (Σ bins 10 ==
  `item_stock` 10), and the case vanished from the aggregate probe AND
  the re-run (the conflict gone from every recurring detector — the
  wave-3 §5 note had wrongly said the probe "keeps reporting the position
  until the shortfall is zero": the backfill write itself TAKES it to
  zero). THE FIX — the batch comparison now spans the UNION of the
  batches present in the LEDGER or the BOXES (a FULL OUTER JOIN), scoped
  exactly like the probe (tenant: RLS + the `item_batches` tenant join,
  complete over the union via the composite same-tenant RESTRICT FKs;
  ownership: `owner_partner_id IS NULL` — consignment rows never counted;
  bin status: all three, the probe folds them alike); a batch whose bins
  exceed its ledger — legs or no legs — is a NAMED conflict with its
  exact shape ("bins hold N but the ledger has NO movements for this
  batch at this warehouse"; a new `ledgerLegs` count distinguishes it
  from legs netting zero), and the wave-3 totals-matching guard keeps
  such a position NON_RECONCILABLE: nothing written, the full shortfall
  stays visible to the probe (a residue > 0 keeps the proven writes
  legitimate — PARTIAL_UNATTRIBUTED — with the conflict named; the union
  never over-blocks). The serialized path carries the same fix at the
  classification level: a placed serial whose ledger does not corroborate
  the placement (bin rows place 1 here while the ledger nets other than
  exactly 1 here / 1 across all warehouses — e.g. a bin row for a serial
  with ZERO ledger legs) was silently accepted as "already placed"; now
  NAMED, so a provable sibling can no longer cover the aggregate and
  hide it. `wms-backfill-bins-no-ledger.spec` (9 tests): the owner's case
  dry-run/live/re-run/concurrent (all refuse, the probe keeps bins 8 vs
  stock 10), the healthy WRITABLE counterpart, the PARTIAL variant, the
  serialized analogue, the HOLD bin-status variant, and the consignment
  ownership negative control — 9/9 on the fix, 7 failed pre-fix exactly
  as predicted (the two negative controls passed both sides); the
  sibling WMS db corpus 8 files 55/55 (the wave-3 conflicts spec 7/7 — no
  regression); api unit 51/51 files 576/576; tsc/eslint/prettier/
  depcruise/docs:validate/id-ledger all clean. Runbook §1/§3/§5 updated
  (the union trust boundary, both owner's cases in the vocabulary, the
  corrected resolution guidance).

- 2026-11-13 — **PHASE-044 post-closure audit fixes, wave 3** (the owner's
  review of the second wave at head `a8db23e` — two named points, both
  reproduced pre-fix, fixed, and re-proven; evidence:
  [the wave-3 gate-evidence ledger](../operations/gate-evidence/2026-11-13-post044-audit-fixes-wave3.md)):
  (1) THE CHECKER'S SAME-UNIT CLAIM/NOTE SPLIT — the 043/045/046
  posting-canon paragraphs are ONE logical unit holding BOTH an old-plan
  reference note (`… — the original plan's G-44…G-46/INV-028/BR-061…063
  predate …): `) and the phase's NEW claims (`goldens G-47 (…), G-48 (…)
  added to JOURNAL_RULES §7`); the note's reference-only marker demoted the
  ENTIRE unit, so the owner's mutation (the claim sentence's G-47 → the
  implemented G-44) passed with 0 errors. The classifier now works per
  CLAUSE (split at paren-depth 0 and outside code spans on `; : . ·` and
  SPACED dashes — an unspaced dash or a dot run `..`/`...` is id-range
  syntax, never a separator), a marker-less clause inherits the unit
  verdict, and inside a claim clause an id within ±45 chars of a proximity
  reference marker stays a reference (`… as the extension of the G-29
  family`). Self-tests 9/9b/9c/9d replay the REAL 043/045/046 paragraphs —
  the clean text claims its reserved ids with the note staying references,
  and each mutated claim (G-47/G-50/G-52 → G-44) is REJECTED as a stale
  claim while the same G-44 in the old-plan note remains a legitimate
  reference; the same proof ran file-level on the real docs (each mutation
  → exactly one stale-claim at its file:line). Corpus: 43 → 115 claim ids /
  2,527 → 2,455 references, every changed block audited (the 043–051
  posting paragraphs + the completed-phase as-implemented claims + 055's
  hidden INV-040 claim; the audit also caught and fixed a dot-split defect
  on PHASE-039's `G-35..G-37`); (2) THE BATCH-BALANCE CONFLICT HIDING —
  `listBatchDistribution` clamps a batch's negative ledger-vs-bins
  difference to zero and the classification loop skipped the clamped rows
  silently: the owner's case (batch A ledger 5 / bins 8, batch B ledger 2 /
  bins 0, item_stock 10) wrote 2 for B, classified WRITABLE (Σ bins 10 ==
  item_stock), and the nightly probe went GREEN — batch A's per-batch
  disagreement vanished from the only recurring detector (reproduced
  pre-fix: `expected 'WRITABLE' to be 'NON_RECONCILABLE'` + the vanished
  probe row). A batch whose bins EXCEED its ledger is now a NAMED per-batch
  conflict (never a silent clamp-skip), and the totals-matching guard
  (batch and serial paths alike) makes such a position NON_RECONCILABLE:
  NOTHING is written, the FULL shortfall stays visible to the probe, and
  the notes name every conflict with the refusal explained — while a
  position whose residue > 0 keeps its proven writes legitimate
  (PARTIAL_UNATTRIBUTED, the TBF-S-0004 precedent) and the healthy WRITABLE
  path is untouched. `wms-backfill-conflicts.spec` (7 tests): the owner's
  case, discovery-after-migration (the probe + the audit row), the stable
  re-run, concurrent passes (both refuse), PARTIAL-with-conflict, the
  serialized analogue, and the healthy control — 7/7 on the fix, 6 failed
  pre-fix exactly as predicted; the sibling WMS corpus 46/46. Runbook §1/§3
  updated (the trust boundary + the NON_RECONCILABLE totals-matching
  shape).

- 2026-11-13 — **PHASE-044 post-closure audit fixes, wave 2** (the owner's
  review of the five-commit wave at head `6f44ee4`; no phase re-execution, no
  triple-flip changes; evidence:
  [the wave-2 gate-evidence ledger](../operations/gate-evidence/2026-11-13-post044-audit-fixes-wave2.md)):
  (1) THE MIGRATION-VS-MOVEMENT RACE (the review's top priority) — the
  advisory backfill lock never serialized inventory movements (they serialize
  on the `item_stock` ROW lock, CC-04); a movement committing between the
  pass's unlocked shortage read and its verification made it compare a fresh
  fold against the STALE `row.stockQty` — a concurrent binless issue SHIPPED
  an oversubscribed fold silently (reproduced: fold 30 vs stock 25) and a
  concurrent receipt tripped a spurious whole-tenant rollback (reproduced:
  the rejected pass). The live pass now JOINS the movement protocol: a
  pre-pass locks every candidate position `FOR UPDATE` in ONE canonical
  order before any write, the shortfall plan is re-derived FRESH under the
  held locks, a queued movement unblocks onto the healed bins (its binless
  check runs after its own position lock — test-proven via the binned-path
  `source_bin_id` signature), and a multi-position-movement deadlock is
  resolved by the operator tool's bounded 3-attempt 40P01 retry (runbook §6
  documents the protocol + the contract; `wms-backfill-races.spec` — 5/5
  green on the fix, the two pre-fix failure shapes reproduced by the
  stash-and-run proof); (2) the SERIAL LOCATION PROOF made strict — provable
  requires netAtWarehouse == 1 AND netTotal == 1 (netHere 2 with netTotal 1
  or 0 is a NAMED conflict, never a placement), and `alreadyBinned` becomes
  placement BY QUANTITY (a zero-qty history row places nothing — the serial
  stays migratable, the upsert lands 0→1 on the existing slot with no
  duplication; a positive row at another warehouse is a named source
  conflict); (3) the PARTIAL-migration consequence test-proven and documented
  — landing a partial pass's first proven bin row ENDS the binless grace for
  the item, so serial phantom units go from binless-spendable to BLOCKED at
  the bin gate until resolved per runbook §5 (the false "no more spendable
  than before" phrasing corrected — batch residue was never FEFO-spendable,
  serial residue was; the honest asymmetry); (4) the ID CHECKER made honest
  — the findings TDZ fixed (a reservation overlap is a Finding, never the
  ReferenceError crash), range extraction from actual text with …/.../../–/—
  all normalized (the token regex previously matched only the literal
  ellipsis), inverted/family-mismatched/too-wide ranges DIAGNOSED by name at
  file:line instead of silently dropped, MULTI-LINE claims scanned as
  logical blocks (a wrapped marker+ids pair is one claim, while wrapped
  references and the PHASE-053 "journal_lines gains columns … (BR-051
  advisory)" shape stay references) — 10 self-test probes; (5) the
  renumbering regressions corrected (042:185 BR-068…071, 043:170 BR-078…080,
  045:166 BR-081…083, 046:165 BR-084…086; 045's G-50/G-50 → G-50 accrual /
  G-51 encashment across definition, T-11 and acceptance §6.7) with a
  repo-wide sweep finding NO other inverted ranges or same-id duplications;
  (6) the descriptive contradictions — PHASE-035/036 Status lines flipped to
  COMPLETE (2026-11-10, with the 035 isolation-errata pointer), ID_LEDGER
  §2's names re-verified against the actual titles (046 HR Payroll, 047 HR
  Growth, 048 Projects & Contracting, 049 CMMS, 053…063 likewise —
  reservations unchanged), ACCOUNTING_TESTS INV-027's path corrected to
  `tax/zatca-phase1.spec.ts` and INV-029's evidence cell extended; (7) the
  evidence ledger re-evaluated — the prior checker numbers pinned to their
  commits (mid-wave 77/2,486 vs the 6f44ee4 re-run 73/2,503, both green),
  the email-flake claim re-verified (crm/tasks 10/10 × 3 standalone runs;
  the honest classification: load-sensitive wall-clock timing, defect
  neither demonstrated nor excluded), and the p95-environmental claim now
  EVIDENCE-BACKED (the standalone re-run on the same 2-vCPU sandbox class:
  13/13 green, statement-tier p95 1,693 ms — 5.9× under budget vs the
  batched 34.9 s); the "ترويستا" mystery resolved (the 035/036 Status
  lines). Gates: typecheck 8/8 · lint 8/8 · depcruise 0/1,787 modules ·
  api unit 51/51 files (576/576 tests) · docs 33/33 · id-ledger 10/10
  self-test 0 errors · the WMS corpus 34/34 + serial-ledger 10/10.
- 2026-11-13 — **PHASE-044 post-closure audit fixes** (the owner's audit of the
  closed phase; no phase re-execution, no triple-flip changes — five commits, all
  gates re-run; evidence:
  [the gate-evidence ledger](../operations/gate-evidence/2026-11-13-post044-audit-fixes.md)):
  (1) the tracked-item bin backfill — legacy stock on batch/serial items is now
  DISTRIBUTED from the proven stock_moves ledger (per (batch, warehouse) and per
  serial, reconciled against the total BEFORE any write; WRITABLE /
  PARTIAL_UNATTRIBUTED / NON_RECONCILABLE classifications; unproven residue never
  written, never hidden — one critical owner notification + the nightly probe;
  post-write fold verification inside the tenant UoW; a per-tenant advisory lock
  makes concurrent runs converge) + the operator tool rewritten for production
  (app-role only, --tenant/--report, exit codes 0/1/2,
  `pnpm --filter @erp/api backfill:bins`) + the MANDATORY
  [WMS upgrade runbook](../operations/WMS_UPGRADE_BACKFILL_RUNBOOK.md);
  (2) the evidence-ledger corrections — the 042 isolation baseline re-run-proven
  at **1,320** (the announced 1,332 was a miscount; +132 = 22 tables × the SIX
  generated it-blocks, not ×10), the 035 baseline likewise at **1,086** (announced
  1,095), the 044 report's migration-section table corrected (lpns §5,
  bin_contents §6, the stock_moves extension §7 + 0073, transfer_pricing_policies
  0070 §1, transit_exceptions §2 added, inventory_alert_jobs §3,
  warehouse_kit_orders/lines §4, 0070 §5 = the CoA markers), the PHASE-044 doc
  re-pinned to the implemented G-43…G-46 / BR-072…077 / 22 tables /
  inventory_alert_jobs / migrations 0067–0073, the stale .db.spec citations
  renamed to the real files, and ACCOUNTING_TESTS re-pinned to the real tree with
  the INV-027/028/029 rows; (3) [ID_LEDGER.md](../planning/ID_LEDGER.md) + the
  `pnpm check:id-ledger` collision checker (shorthand ranges, claim-vs-reference
  classification, reservation conflicts; self-tested with a conflicting claim and
  a legitimate reference) + the comprehensive reservation re-coordination
  (043: G-47…49/INV-030/BR-078…080 per the owner's proposal; the 045…064 ladders
  shifted contiguously; 046's cross-references follow 045's G-51; no implemented
  record renumbered); (4) the legacy contradictions — PHASE-042.md:144 re-pinned
  to the implemented G-40/G-41/G-42/INV-028/BR-068…071, the payments-ready
  phrase made honest (STAGED for PHASE-056), the binless grace's survival and
  removal precondition documented in INV-029's canon row + runbook §7.
- 2026-11-10 — **PHASE-038 — Procurement Sourcing & Supplier Collaboration — COMPLETE**
  (Blueprint v3.0 wave 1 / CR-08 — the audit's H-11 verdict resolved; evidence:
  [PHASE-038-COMPLETION.md](../implementation/phases/reports/PHASE-038-COMPLETION.md)):
  (1) migrations `0051`–`0054` (schema_version 54) — thirteen RLS'd tenant tables: the
  RFQ round (`rfqs`/`rfq_lines` OPEN/INVITED, `rfq_no` at ISSUE), supplier quotes
  (one per supplier per RFQ, re-submit replaces lines while open), the frozen award
  matrix (`quote_comparisons` — evidence written once, never recomputed; the
  one-live-comparison unique = the BR-063 DB floor), blanket agreements
  (`blanket_orders`/`blanket_releases` — transactional `released_amount`, releases
  mint the executable PO in-transaction; the additive NULLABLE
  `purchase_orders.contract_id` → crm.service_contracts), the collaboration cluster
  (`supplier_ratings`, `approved_supplier_items`, `supplier_advances`,
  `early_payment_discount_terms`), CAPEX + tenders (`capex_requests` with the 028
  budget guard advisory/enforced + the persisted evaluation snapshot,
  `tender_intakes` — intake records only). (2) two NEW goldens **G-33** (supplier
  advance disbursement + application — the tenant-mapped
  `purchasing.supplier_advance_control_account`, fail-closed when unmapped, BASE at
  rate 1, treasury via the store API INV-019 exact, supplier-level netting) and
  **G-34** (early-payment discount capture — once per invoice, POSTED payment +
  window + allocation verified). (3) the P-05 supplier-portal skeleton — ONE public
  endpoint (`POST /api/v1/portal/rfqs/:rfqId/quotes` in PUBLIC_ROUTES): scoped
  sha256-hashed tokens in `rfqs.portal_invites` (plaintext shown once), the SECURITY
  DEFINER `erp.portal_resolve_rfq_token` pre-GUC projection, re-validation under
  RLS, audited + rate-limited. (4) BR-062 (the 3-bid rule as tenant policy:
  ENFORCED/ADVISORY/OFF) + BR-063 (one award per round; awarding closes the RFQ)
  with traceability via `quote_comparisons.generated_docs` + PO line notes;
  scorecards fold delivery 40/quality 40/price 20 from LIVE documents (the
  `purchasing.scorecard-sweep` queue); the approved-vendor gate OFF/FLAG/BLOCK in
  pricing; matching gains `purchasing.match.tolerance_bands`. (5) web: the four
  sourcing screens (`/purchasing/rfq` + comparison/award matrix,
  `/purchasing/blanket-orders`, `/purchasing/supplier-scorecards`,
  `/purchasing/capex-requests`) + NAV_ITEMS §1.4 + command palette (OA-04). (6)
  reports +2 (`purchasing.rfq-award-matrix`, `purchasing.supplier-scorecard`;
  registry 86 → 88) + the RunService single-flight coalescing gate repair;
  permissions 249 → 256 (0051 §9, seven keys); feature keys +5; i18n
  4,699=4,699 (+163); ENTITY_CATALOG 204 → 217; isolation +13 tables (A1–A10);
  docs wave (BR-062/063 · G-33/G-34 + JOURNAL_RULES note 11 · DATA_DICTIONARY §17 ·
  FEATURE_CATALOG +5 · NAVIGATION_MODEL §1.4). Gates: typecheck 8/8 · lint 8/8 ·
  depcruise 0 · unit 1,414 · **DB 2,555/2,555 (176 files)** · build 8/8 · i18n
  parity · drift 256=256 · manifests 13 · token contrast · ui catalog · web-security
  6/6. Five recorded gate repairs + the notifications-email environmental item.
  Delivery: `ERP_PLATFORM_PHASE038.zip` (OA-07). Next: PHASE-039.

- 2026-11-10 — **PHASE-037 — ZATCA Phase-1 & QR Compliance — COMPLETE** (Blueprint
  v3.0 wave 1 / CR-07 — the audit's H-01 verdict resolved: Phase-1 is pure
  mathematical encoding, zero external APIs; evidence:
  [PHASE-037-COMPLETION.md](../implementation/phases/reports/PHASE-037-COMPLETION.md)):
  migration `0050` (the seven additive NULLABLE sales_invoices chain columns with
  the all-or-nothing stamp CHECK + the partial UNIQUE INV-027 floor; the RLS'd
  `zatca_devices` registry); the pure-computation core (TLV encoder with byte-pinned
  vectors, the `invoice-hash-v1` chain with the genesis PIH, the QR PNG/SVG
  renderer); post-transaction stamping (ICV under a row lock, PIH = predecessor
  hash) + the verification walk + the idempotent backfill + the daily pg-boss sweep;
  BR-060 fail-closed; the print templates v2 render a real scannable QR
  (Chromium-decoded to the exact payload — H-02 closed); the honest
  `ZatcaGenerationAdapter` (GENERATION only; submit = `ZATCA_PHASE2_NOT_IMPLEMENTED`
  with the GATE-1..4 checklist preserved); the `tax.e-invoicing-log` report v2; the
  `/settings/tax/zatca-devices` screen; permissions 248 → 249; i18n
  4,536=4,536 (+89); ENTITY_CATALOG 203 → 204; the GCC readiness matrix (DF-54) +
  `GATE-DISCIPLINE-ZATCA.md`. Gates green (typecheck 8/8 · lint 8/8 · DB full suite
  2,407/2,407). Three recorded gate repairs + one environmental item. Delivery:
  `ERP_PLATFORM_PHASE037.zip` (OA-07). Next: PHASE-038.

- 2026-11-10 — **PHASE-036 — Extensibility Core — Custom Fields — COMPLETE**
  (Blueprint v3.0 wave 1 / CR-06 — the audit's single most important functional gap
  FD-18/19/20 closed; evidence:
  [PHASE-036-COMPLETION.md](../implementation/phases/reports/PHASE-036-COMPLETION.md)):
  migration `0049` (five RLS'd tables — `custom_field_definitions`, the ADR-0019
  TYPED value store `custom_field_values` with the num_nonnulls=1 law, the picklist
  pair, `form_layouts` with the two partial uniques); the code-owned entity registry
  over the six first-wave entities; the ONE reusable value guard
  (validate-before-insert — zero partial writes; typed 400 packs; full-replace
  semantics) injected into all six entities' create/update/read paths; the
  `/settings/custom-fields` manager + picklist editor + BR-059 form designer; the
  shared CustomFieldSurface on the six forms; dynamic columns on the partner list.
  Permissions 245 → 248; i18n 4,290 → 4,447; ENTITY_CATALOG 198 → 203. Two recorded
  034-tree gate repairs (the reporting boot rule's missing
  `consolidation.reports.view`; the 0041 consolidation account/purpose pins).
  Delivery: `ERP_PLATFORM_PHASE036.zip` (OA-07). Next: PHASE-037.

- 2026-11-10 — **PHASE-035 — Activation & Truth Restoration — COMPLETE** (Blueprint v3.0's entry phase; evidence:
  [PHASE-035-COMPLETION.md](../implementation/phases/reports/PHASE-035-COMPLETION.md)): (1) migration `0048`
  (DATA-ONLY) — the `items.import_export` grant repair (EVAL-F-5): business+enterprise (starter keeps manual
  entry; the tier-4 precedent), schema_version 48, permissions drift 245=245, BR-040 closure 11/11. (2) three
  activation screens — `/inventory/batches` + `/inventory/serials` (List+Search; register + write-off /
  sold-at under `inventory.tracking.manage`) and the read-only `/inventory/adjustments` register (posting
  stays in the count wizard by design) — plus `reports.consolidated` as a CORE NAV_ITEMS entry (route
  `/consolidation`, template-independent); web i18n 4,290=4,290 / mobile 371=371. (3) `tax.e-invoicing-log`:
  registry 85 → 86; REPORT_CATALOG reconciled 86/86 (7 unlisted rows added, the sales.commissions_due
  duplicate removed); permission rides `tax.einvoicing.manage` (§12). (4) DR-035-01/02/03 — scheduled
  reports DEFERRED-057 (grant key preserved) · customer portal PLANNED-060 · platform.payouts DEFERRED-059.
  (5) repo hygiene: 251 generated files untracked, `.gitignore`, the ci-visual.yml guard, VISUAL_TESTING §5
  + README notes; the recorded pre-existing 034-tree gate repairs (0041 fresh-chain boot · include_from
  semantics · elimination INV-009 intercompany partner · isolation registry + 0041 tables · manifest/
  typecheck/lint — full ledger in the report); gates green: typecheck 8/8 · lint 8/8 · unit 1,386 · docs 32/32 · DB fresh-chain (migrations 7/7, entitlements 11/11, einvoicing-log 4/4, golden 86-pin, consolidation 22/22, isolation/RLS 1,095/1,095). Delivery: `ERP_PLATFORM_PHASE035.zip` (OA-07). Next: PHASE-036.

- 2026-11-10 — **BLUEPRINT v3.0 — THE COMPLETENESS PROGRAM (31 phases, PHASE-035…065,
  stages 12–15) — documentation-only planning delivery, zero code**:
  following the three independent audit reports delivered by the second reviewer
  (copied verbatim into `docs/planning/gap-analysis/` — `PROJECT_EVALUATION_2026-11-10.md`
  documenting 34/34 phases with 4 named screen gaps + 3 silent deviations;
  `ERP_COMPLETENESS_GAP_REPORT.md` grading the platform ERP-L3.2 at 72/100;
  `ERP_FULL_GAP_ANALYSIS.md` enumerating **495 numbered gaps** across 26 capability
  families), the platform now carries the authoritative completion plan:
  (1) **`docs/planning/COMPLETENESS_REGISTER.md`** — the v3.0 canonical register
  (CR-01…CR-40): 4 waves (Sellable Foundation 035–041 · Full-ERP Completion 042–051 ·
  Enterprise Platform 052–059 · Differentiation & Growth 060–065), the audit-exclusion
  decisions (the rental_logistics template + the marketing landing — both already
  delivered 2026-11-09 and never re-planned, CR-02), the confirmed-shipped surfaces
  (platform console / subscription+checkout / onboarding activity wizard, CR-04), the
  cross-cutting CR-36 discipline gates (SQL+Drizzle+ENTITY_CATALOG parity · permission
  zero-drift · AR/EN parity · docs:validate · RLS A1–A10 attack tests per new table ·
  feature-flag gating · offline sync-surface assessment), the identifier allocations
  (phases 035–065 immutable, stage groups 12–15, goldens G-33+ / INV-027+ / BR-057+
  continuation, gap-ID namespaces), and the owner additions OA-01…OA-07 beyond the
  audits (Arabic-Indic numerals · sync-fleet regression duty · SDAIA hosting note ·
  ⌘K coverage rule · demo tenants per template · per-table performance budgets · the
  per-phase archive delivery convention `ERP_PLATFORM_PHASE0NN.zip`).
  (2) **`docs/planning/COMPLETENESS_ROADMAP.md`** — the master index: the Arabic
  executive summary (§0) with the usage protocol («ابدأ تنفيذ المرحلة PHASE-0NN» →
  15-step protocol → per-phase archive), the 4-wave gate table, the 31-phase index with
  effort estimates, the complete **gap→phase mapping** (every one of the 495 audited
  gap IDs + EVAL-F-1…F-9 + owner additions, each with exactly one owning phase or an
  explicit exclusion/non-goal record), the mermaid dependency graph with the hard
  ordering rules, and the resumption protocol for interrupted phases.
  (3) **31 phase documents** `docs/implementation/phases/PHASE-035.md` … `PHASE-065.md`
  — each in the house 8-section format (Overview with bilingual executive summary ·
  Scope with entities/tables/feature-keys/gap-IDs · Prerequisites · Design Impact ·
  Implementation Plan tasks · 8–10 testable acceptance criteria ending with the
  completion-report + status-flip + archive-delivery criterion · Risks · Handoff),
  collectively specifying ~200 new tables, the full module surface (MRP, WMS, HR
  core/compliance/growth, projects & contracting, CMMS, QMS, foreign trade, workflow
  engine, accounting depth & treasury, tax compliance + ZATCA Phase-2 + ETA, public
  API & webhooks, payments & commerce, BI, SSO/governance, platform ops, sales/CRM
  depth, POS depth, UX excellence, Gulf differentiators incl. Hijri + Tafqeet +
  Murabaha + JoFotara, the opt-in AI copilot reversing non-goal #9 by decision CR-34,
  and the growth platform).
  (4) **Planning-doc truth updates**: MASTER_ROADMAP (stage table + v3.0 wave gates),
  IMPLEMENTATION_STATUS (the v3.0 NOT_STARTED ledger + the planning-completion note),
  NEXT_ACTION (rewritten — next eligible phase PHASE-035, the stale "next: PHASE-026"
  text gone), RELEASE_STRATEGY (the four v3.0 release tiers), AGENT_START_HERE (the
  v3.0 context paragraph + reading order), and `scripts/validate_docs.py` extended
  with check 8 (v3.0 artifacts: register + roadmap + 31 phase docs with canonical
  headings; phase-reference range widened 001–034 → 001–065).
  No v3.0 phase is implemented (CR-03 scope honesty) — all 31 are NOT_STARTED—PLANNED.
  Delivery: the repository state archived as `ERP_PLATFORM_PHASE034_FINAL.zip`
  (the planning-complete edition) per OA-07.

- 2026-11-09 — **THE DELIVERY COMPLETION (post-034 audit) — the marketing
  landing surface + the thirteenth industry template**:
  (1) **The marketing landing page (FR-PLT-007 / Journey A1 / ADR-0003)** —
  the public `/{locale}` root now renders the marketing site for anonymous
  visitors (previously a bare redirect to login): the hero with the
  "ابدأ مجاناً / Start free" CTA into registration, the PROJECT_VISION feature
  pillars, the LIVE industry-template registry section (read from the public
  register options endpoint — the single source of truth), the plans teaser
  (plan-seed prices verbatim with the OQ-002 placeholder badge), and the
  marketing footer; sessioned users keep the previous landing behavior
  verbatim. 38 new bilingual dictionary keys with full AR/EN parity, plus the
  login page's no-account → registration funnel link.
  (2) **`industry.rental_logistics` v1.0.0 — the thirteenth (final) template**
  (migration `0047_industry_rental_logistics.sql`, DATA-ONLY per the
  0044/0046 convention): the shell composes ONLY live granted feature keys
  (crm.service_contracts + crm.recurring_billing + the serial-tracked fleet +
  the live distribution routes/settlements pair), with four honest
  reconciliations recorded — REQUIRED keys → live keys (the deferred
  crm.rental_contracts / crm.contract_deposits / crm.late_fees /
  distribution.shipment_tracking intake pair NEVER granted, per the RISK-019
  decision record), report pins → live registry keys
  (inventory.serial-tracking / distribution.route_visit_compliance /
  services.contract_revenue_schedule / ar.aging — §J stays closed),
  navigation targets → live surfaces, and capability_prerequisites ≡ the
  CAPABILITY_MATRIX §1 RNT column STRICT both directions.
  `SHIPPED_TEMPLATE_MANIFESTS` 12 → **13**; the seven typed workflow-policy
  keys registered in the code-owned POLICY_REGISTRY; journal 46 → **47**
  entries (manifest + spec + drizzle `_journal.json` updated). The
  activity-map catalog extended 3 → **13 activities** (the onboarding
  wizard's free-text resolver now covers every shipped template, bilingual
  keywords both directions). Specs updated: capability-matrix-reconciliation
  (RNT strict + 13×13), industry-manifests (thirteen ids + the rental leg),
  template-prerequisites (three rental legs), migrations.spec (0047),
  activity-mapping (thirteen activities), layer-fixtures (thirteen
  manifests). Docs updated: INDUSTRY_CATALOG (rental row + the completion
  note), industries/README (all thirteen live), SUBSCRIPTION §3 (rental pack
  SHIPPED), IMPLEMENTATION_STATUS, this changelog. — PHASE-034 + DOCS

- 2026-11-09 — **THE RESTORATION MERGE — PHASE-001…034 UNITED IN ONE
  BUILD (the final-project consolidation)**: the stage-9/10 siblings 028–031 (budgeting /
  payroll / wholesale+electronics templates / healthcare), lost to environment resets on
  the surviving lineage (recorded honestly as NOT_STARTED through the 032–034 entries),
  were RESTORED from the uploaded `ERP_PLATFORM_PHASE031.zip` archive — the lost
  lineage's complete git history recovered (018→…→027 shared with this lineage, then
  f007d17/028 → 9b251a0/029 → ca28803/030 → 49e6b92/031, the cumulative tree intact) —
  and merged onto the PHASE-034 head (64ecb41) as a true three-way merge (base
  502dc47/027, ours 034, theirs 031-cumulative). The restored migrations renumbered to
  the merged sequence: 0039_budgeting → `0042_budgeting.sql`, 0040_payroll →
  `0043_payroll.sql`, 0041_industry_wholesale_electronics →
  `0044_industry_wholesale_electronics.sql`, 0042_healthcare_claim_ref →
  `0045_healthcare_claim_ref.sql`, 0043_industry_healthcare →
  `0046_industry_healthcare.sql` (journal 46 entries; the surviving
  0039_education/0040_agriculture/0041_consolidation unchanged). The merge united: the
  budgeting + payroll NestJS modules (their stores/services/controllers/web screens),
  the wholesale/electronics/healthcare registry seeds (`SHIPPED_TEMPLATE_MANIFESTS`
  9 → 12, `validate:manifests` 12/12), the claim-ref light extension, the 028/029
  SETTINGS_REGISTRY policy keys, the permissions 0004 seed union, and the plan-grant
  journal. Golden effective-configs re-pinned for the merged tree: 28 surviving-lineage
  pins moved by exactly the six new platform policy defaults; the 9 restored
  wholesale/electronics/healthcare pins carried over BYTE-IDENTICAL (the cross-lineage
  compose-pipeline consistency check — 37 rows total). CURRENT_SHIPPED_PHASE 027 →
  **034** (the honesty rule now points the other way: 001–034 are ALL implemented in
  this single build, so the gate takes the roadmap's end; the §4 phase-gate mechanism
  stays proven by the synthetic fixtures on a deliberately post-roadmap phase
  horizon). Docs: the
  IMPLEMENTATION_STATUS rows 028–031 flipped COMPLETE with the restoration note, the
  restoration-merge completion report with the full verification table, and this entry —
  `ERP_PLATFORM_PHASE034.zip` is THE final project file (001–034 complete) —
  **BREAKING-ARCH**
- 2026-11-09 — **PHASE-034 — Multi-Entity Consolidation (COMPLETE — the FINAL roadmap
  phase, stage 11 / the Enterprise Depth gate; the 34-phase roadmap is COMPLETE)**:
  migration `0041_consolidation.sql` (schema_version 41 — the four register §C tables
  `consolidation_groups`/`group_entities`/`elimination_entries`/`consolidation_runs`,
  all tenant-owned + RLS via the macro + composite FKs + hot indexes; the §9
  run-status CHECK enum; the snapshot rewrite-guard trigger; the
  CONSOLIDATION_ADJUSTMENT CoA template account 3220 under 3000 — used only in the
  parent's consolidation books; the 5 §3.15 permission seeds — pre-seeded in 0004 at
  plan time, converged idempotently here per the two-site 0037/0038 precedent, drift
  245 = 245; the 5 `consolidation.*` feature-key plan grants on business+enterprise,
  the tier-4 precedent; and **THE platform-plane reader** — the ONLY grant of its kind
  in the platform: role `erp_consolidation_reader` NOLOGIN (disabled-by-default) +
  BYPASSRLS (the 0003 erp_definer envelope — the RLS policy set itself untouched) with
  SELECT-only grants on the member GL read models, owning the three SECURITY DEFINER
  reader functions `consolidation_read_member_gl` (excluding
  consolidation_elimination-source lines — the member STATUTORY books are what
  consolidates) + the BR-056 period-lookup leg + the intercompany AR/AP suggestion
  leg, each revoked from PUBLIC and re-validating membership/include_from/closed-period
  in-function — ZERO cross-tenant writes at the grant level). The
  `consolidation` NestJS module: group/membership service (audited maintenance),
  elimination service (DRAFT over member-pair lines → approve (SoD creator ≠
  approver) → POST via `PostingEngine.post`, source CONSOLIDATION_ELIMINATION,
  G-32 intercompany shape, EL-{YYYY}-{SEQ:6}, reversal-only counter-entries per
  BR-056), the audited reader service (every member-book read writes an audit row),
  run service + the bounded on-demand pg-boss queue `consolidation.run.execute`
  (BR-056 typed MEMBER_PERIOD_OPEN pre-check; FAILED leaves no partial snapshot;
  snapshots immutable+versioned+content-hashed — ADR-0017 derived artifacts), the FX
  translation step (INV-008: amount × stored rate exactly; CLOSING_RATE default per
  **the T1 decision record DR-P34-FX-1 amending DR-006 §4 — OQ-V2-2 RESOLVED before
  executor merge**; per-group fx_translation_method ∈ {CLOSING_RATE, TEMPORARY};
  RATE_MISSING fail-closed; KWD-style 3-decimal currencies ride the ordinary
  machinery), and the 23-route controller. Reporting: the four §10 contracts
  (`consolidation.consolidated-tb/-is/-bs`, `consolidation.eliminations-log`) on the
  PHASE-013 engine — **registry 76 → 80** — with the INV-026 headline block-on-fail
  assertion (render-time line-by-line re-check vs the run snapshot), the TB balance
  tie, the eliminations-journal-tie INV-006 chain check, and group-view labeling;
  statements read immutable run snapshots, never live member books. Web: the five
  `/consolidation` surfaces (workspace hub, group Settings §8, eliminations log +
  the Transaction Entry workspace §4 with the live balanced DR/CR preview over
  member-pair lines + reader suggestions, the run Report Page §7 with the snapshot
  viewer + INV-026 badge + the group-view disclaimer) + nav under التقارير
  (reports.consolidated) + ~100 AR/EN dictionary keys. Verification (sandbox):
  consolidation units **50/50** (math INV-026 line-by-line + seeded drift · FX ·
  elimination-lines G-32 failure packs · snapshot determinism/tamper · the
  80-registry contracts boot check) · migrations 4/4 · configuration 111/111 ·
  contracts 41+11 · print-templates 8/8 · permissions-drift 245 = 245 ·
  validate:manifests 9/9 · docs:validate 29/29; the DB suites
  (`__db__/consolidation`: G-32 golden + failure packs zero-residue, INV-026
  line-by-line + member-GL byte-compare + tamper detection, BR-056 typed rejections +
  snapshot immutability, FX dated-rate equality, isolation attacks + write-attempt
  rejections + read-audit completeness + the policy-snapshot diff) written for the
  live harness re-run (the honest PHASE-033 posture). Lineage note: prereqs 025/013
  satisfied at this HEAD; 026/029 prereqs ship as the GA + 027-lineage surface (the
  phases 028–031 environment-reset note stands); CURRENT_SHIPPED_PHASE stays 027 —
  the honesty rule. Docs: DR-006 §4 amended · OQ-V2-2 closed · REPORT_CATALOG §10 ·
  NAVIGATION_MODEL LIVE row · IMPLEMENTATION_STATUS COMPLETE + roadmap-complete note
  · the completion report with the acceptance-criteria table (all 10 PASS) —
  **PHASE-NNN**
- 2026-11-08 — **PHASE-031 — Healthcare Commercial Shell (COMPLETE)**:
  migrations `0042_healthcare_claim_ref.sql` (journal idx 41, schema_version 42) —
  the phase's SINGLE schema change per ED-07 ("configuration + light extension"):
  the additive nullable `sales_invoices.claim_ref` varchar(64) (an external
  insurer claim reference — non-null = a claim invoice billed to the
  insurance-company partner, null = self-pay دفع مباشر; never a document number
  per ADR-0006; metadata that never enters a journal line per INV-022) + the
  partial `(tenant_id, claim_ref)` grouping index (no backfill, RLS untouched) —
  and `0043_industry_healthcare.sql` (journal idx 42, schema_version 43) —
  **DATA-ONLY**: the `industry.healthcare` v1.0.0 registry seed with the
  partners.ar_aging → ar.aging pin reconciliation (the 0025/0027/0041
  convention; inventory.expiry_list / notes.aging / notes.maturity-calendar
  resolve verbatim). Contracts: `HEALTHCARE_TEMPLATE_MANIFEST` transcribed
  verbatim (`SHIPPED_TEMPLATE_MANIFESTS` 9→10, `pnpm validate:manifests` 10/10,
  content hash sha256:f8b707e6…0947e — byte-equivalent to the 0043 seed). Sales:
  the claim-ref capture (policy-gated via the NEW settings key
  `sales.claim_ref_required_for_insured` — platform default true = the capture
  invariant, the manifest ships the same true as its L1 default, L5 may relax;
  typed `CLAIM_REF_REQUIRED` / `CLAIM_REF_ON_SELF_PAY` / `CLAIM_REF_INVALID`
  errors, validated BEFORE the insert so every failure path leaves zero
  residue) + the `(partner, claim_ref)` claim-slice read model
  (`arClaimSlicesAsOf` — the open AR claim slices partitioning the partner's
  open items, INV-009) + the additive `insured`/`claimRef` create fields on the
  HTTP schema (read-compat per CONFIGURATION_ENGINE §4). Reporting: the
  `group_by_claim` parameter on the EXISTING notes.aging /
  notes.maturity-calendar / partner.statement contracts (a report-contract
  parameter extension, register §J stays closed — zero new report keys; the
  claim groups + per-row claim_ref column + the unchanged footer ties). Policy
  registry: SIX typed healthcare keys (five registry-only +
  claim_ref_required_for_insured mapped onto the settings surface).
  CURRENT_SHIPPED_PHASE 030→031 (the shell's OWN insurance_claim_billing
  capability — available_from_phase PHASE-031 — resolves LIVE at its release;
  the REQUIRED pdc_notes chain on the 0038 grants: 027 is a prerequisite, so
  claims cheques never phase-gate). Tests: `templates-031.spec` 7/7 (clean
  apply with the KNOWN 0043 hash, the four series, pins, the all-visible
  checklist with the honest "no clinical data" framing, modules notes+crm ON,
  audited; the claim-capture legs — CLAIM_REF_REQUIRED typed + zero residue,
  self-pay null, claim-ref-on-self-pay rejected; idempotent re-apply; switch
  safety retail→healthcare additive-only with the posted CLAIM invoice
  byte-identical AND claim_ref retained through both switches; degraded
  entitlement fail-closed (notes.received feeds BOTH insurance_claim_billing
  and pdc_notes) + grant-back recovery; L5-beats-L1 on the capture key with
  the save path following; THE NEGATIVE LEDGER PROOF) +
  `healthcare-claim-lifecycle.spec` 10/10 (THE acceptance-defining suite:
  visit (crm.service_orders, no ledger) → self-pay invoice G-01 line-asserted
  → insured invoice G-01 + G-03 with the FEFO pick (the dispensing moves
  issue the nearest-expiry batch; WAC costing decoupled) + the claim slice →
  BR-001 over-limit block with zero residue → per-insurer statement claim-
  grouped + INV-009 tie → claim cheque G-24 → dunning per claim on the
  group-by-claim aging with the footer tie unchanged → G-25 deposit+collect →
  G-26 dishonor restores the claim EXACTLY (amount, partner, claim reference;
  INV-024) → failure paths: CLAIM_REF_REQUIRED + over-dispensing INSUFFICIENT_
  STOCK rollback with zero residue) + `healthcare-no-clinical-surfaces.spec`
  7/7 (THE ZERO-CLINICAL GATE: the manifest, the registries, the report
  surface, the 0042/0043 SQL executable text, the request vocabulary, and the
  whole shipped set carry no clinical stems — the "just one diagnosis field"
  creep fails CI) + capability-matrix-reconciliation 6/6 (HLT strict: zero
  mismatches both directions; the §L explicit rows extended with
  insurance_claim_billing N/A/N/A/REQ) + report-pack-wiring 5/5 (the
  healthcare pins resolve; group_by_claim parameter surface asserted) +
  template-prerequisites +3 healthcare legs (business INCLUDED incl.
  insurance_claim_billing LIVE at release; starter blocked with the claim
  chain; the downgraded-plan leg) + the synthetic phase-gate proofs moved to
  education.students@PHASE-032 (the §18 lesson-5 relay) + golden-effective-
  configs re-pinned (ALL 28 existing pins moved by the settings-key wave —
  sales.claim_ref_required_for_insured lands in every tenant's policy map as a
  platform default; the 3 new healthcare rows pin with the 0043 seed; the
  old→new table in agent-ctx/P31-A-claim-ref.md) + contracts
  industry-manifests +1 block. Web: ZERO changes (the billing/pharmacy
  navigation + terminology are data-driven — the configuration-only ethos
  held for the second stage-10 shell). Docs: ENTITY_CATALOG sales_invoices
  claim_ref note; CONFIGURATION_ENGINE §4 the settings key + the six policy
  rows; INDUSTRY_CATALOG + templates README + industries README shipped
  pointers; FEATURE_CATALOG the zero-new-keys cross-check; healthcare.md
  status + pin reconciliation; the manifest.healthcare.json mirror
  regenerated; IMPLEMENTATION_STATUS row 031 → COMPLETE + the current-state
  header; PHASE_ACCEPTANCE_CRITERIA §PHASE-031 copy; PHASE-031-COMPLETION.md
  (the evidence report); CURRENT_STATE + NEXT_ACTION (post-PHASE-031 — next
  eligible PHASE-032 Education Commercial Shell, identify only); agent-ctx
  P31-A. FINAL SWEEP ALL GREEN: typecheck 8/8 · lint 8/8 · depcruise 0
  violations/1,522 modules/10,723 dependencies · unit api 406/406 (37 files)
  + web 73/73 + ui 42/42 + contracts 53/53 + sync-core 36/36 + desktop
  274/274 + mobile 393/393 · DB suite 161 files / 2,295 tests (the full
  0001–0043 chain fresh on embedded PG16, chunked foreground: 2,293 green
  + 2 skipped + ONE documented environmental flake — the PHASE-025 T-04
  perf-tier p95 budget under the chunked run, which measures GREEN in
  isolation (13/13), the known load-dependent posture the 030 report
  records) · validate:manifests 10/10 · docs:validate 29/29 ·
  permissions-drift 245=245 · i18n 4,069=4,069 · check:rls green (violations=[], 199
  catalog tables).
  [PHASE-031-COMPLETION.md](../implementation/phases/reports/PHASE-031-COMPLETION.md)
  — type: PHASE-031

- 2026-11-08 — **PHASE-030 — Wholesale & Electronics Templates (COMPLETE)**:
  migration `0041_industry_wholesale_electronics.sql` (journal idx 40,
  schema_version 41) — **DATA-ONLY**: the two `industry_templates` registry rows
  at v1.0.0 (idempotent upsert on key; INV-022 = zero new
  tables/columns/enums/journals/permissions/plan-grants — every REQUIRED key was
  already granted: wholesale's notes chain by 0038, the electronics POS set by
  0024, `crm.service_orders` by 0027). Contracts: `WHOLESALE_TEMPLATE_MANIFEST`
  + `ELECTRONICS_TEMPLATE_MANIFEST` transcribed verbatim
  (`SHIPPED_TEMPLATE_MANIFESTS` 7→9, `pnpm validate:manifests` 9/9); report pins
  reconciled to the LIVE registry keys at every layer (partners.ar_aging →
  ar.aging, inventory.stock_valuation → inventory.valuation — the 0025/0027
  convention); NINE typed workflow-policy keys (no settingsKey mappings — the
  automotive/distribution L1-default posture); CURRENT_SHIPPED_PHASE 028→030
  (the 029 leg bookkeeping-only — no template capability rides payroll). Tests:
  `templates-030.spec` 8/8 (clean apply ×2 with the KNOWN 0041 hashes, series,
  pins, checklists, terminology AR+EN, derived navigation, policies; idempotent
  re-apply; switch safety retail→wholesale and retail→electronics additive-only
  with posted invoices byte-identical + series unions + read-only archives +
  audited switches; degraded entitlement fail-closed with the typed
  `TemplatePrerequisitesBlockedError` + grant-back recovery — activation is
  entitlement state, never a manifest edit; L5-beats-L1; THE NEGATIVE LEDGER
  PROOF — zero journal rows around every apply/switch/re-apply/grant-back) +
  `capability-matrix-reconciliation.spec` 6 (manifests ≡ CAPABILITY_MATRIX §1
  WHL/ELC columns, zero mismatches both directions; the 32-entry pre-existing
  planned-vs-shipped delta frozen as KNOWN_DELTA — growing fails CI) +
  `report-pack-wiring.spec` 4 (every pin resolves in the live 81-contract
  registry; the pre-030 retail+grocery doc-spelling gap frozen as
  KNOWN_PRE030_UNRESOLVED_PINS). Web: ZERO changes (the /settings/templates
  screen + navigation terminology are data-driven — i18n 4,069=4,069 unchanged,
  permissions 245=245). Honest notes: the two frozen snapshots, the
  phase-gating interplay resolved by sequencing (notes at 027 before 030), T11's
  UI composition reduced to zero code by the data-driven surfaces, the
  workflow-smoke/RTL-visual carve-outs, no E-commerce/carrier/BNPL. Evidence:
  [PHASE-030-COMPLETION.md](../implementation/phases/reports/PHASE-030-COMPLETION.md) —
  PHASE-030
- 2026-11-08 — **PHASE-029 — Payroll: Salaries, Loans & End-of-Service
  (COMPLETE — the planning-docs flip was honestly deferred at commit time
  (`9b251a0`) and is delivered with this PHASE-030 docs wave)**: migration
  `0040_payroll.sql` (journal idx 39, schema_version 40) — 7 RLS'd tenant tables
  (`employees` the PII-restricted financial file — national_id C-PII: masked in
  UI, excluded from logs/non-payroll exports by construction, employee reads are
  audit events; `salary_structures` + `salary_components` with per-component GL
  accounts + `is_eos_base`; `payroll_runs` DRAFT→PENDING_APPROVAL→POSTED;
  `payroll_run_lines` 🔒 append-only frozen `component_snapshot` via
  `erp.payroll_run_lines_guard`; `employee_loans` + `employee_loan_lines` with
  the BR-054 cap) + `apply_tenant_policy` ×7 + purge_path policies + §9 enum
  CHECKs + the CoA six payroll purposes (2170/2180/2190/5270/5280/5295 — the
  loan control account deliberately NOT a purpose: tenant-mapped via
  `payroll.loans.control_account_id`, typed `LOAN_ACCOUNT_UNMAPPED` until
  mapped) + the `cash_movements` widening ('payroll_payout','employee_loan' —
  ADDITIVE) + notifications category 'payroll' + the settings-registry payroll
  keys (BR-055 tenant-policy EOS, no jurisdiction rates fabricated) + the 8
  feature-key plan grants → business+enterprise (§3.14 permissions pre-seeded in
  0004/0005 — drift 245=245). The `payroll` module — 8 services (employee /
  structure / run-calculation / approval-workflow / run-posting / payout / loan
  / eos): G-29 exactly one journal per run through the PHASE-007 engine behind
  the six-account fail-closed precheck, the posting-engine BR-053 guard with the
  typed `PAYROLL_ACCOUNT_ENGINE_ONLY`, G-30 treasury payouts + the masked
  payslips batch, BR-054 deduction cap (default 25% PLACEHOLDER), BR-055 EOS
  accrual with G-31 settlement; reports `payroll.register` /
  `payroll.cost-summary` / `payroll.eos-provision` (registry 78→81, the
  `payroll-register-tie` block-on-fail assertion); web: the 'hr' navigation
  group (الموظفون والرواتب / HR & Payroll — group 10 filled with its four items)
  + the 12 `/[locale]/payroll` screens + i18n 4,069=4,069; tests:
  `payroll-rules.spec` (818 lines — the 14-story rule workbook incl. the G-29
  worked example 11,800, INV-025, G-30, G-31, BR-052…055, the PII read-audit
  trail) + `spoof.spec` 5 (S-04) + `fixtures.ts` (518 lines) + the isolation
  registry +42 → 1,062/1,062. Honest deferrals: "E2 pending" (the P29-E
  follow-up item, recorded as committed), the payslip print-template artifact
  (the masked batch + workspace rendering shipped instead), SIF/WPS bank files
  (the phase-doc §7 boundary). Evidence:
  [PHASE-029-COMPLETION.md](../implementation/phases/reports/PHASE-029-COMPLETION.md) —
  PHASE-029
- 2026-11-08 — **PHASE-028 — Budgeting & Variance Control (COMPLETE)**: migration
  `0039_budgeting.sql` (schema_version 39) — two RLS'd tenant tables (`budgets` with the
  BR-050 partial unique `uq_budgets_one_active` + the one-directional shape CHECKs +
  the `revision_no`/`supersedes_id` chain; `budget_lines` the period grid over the four
  scope dimensions) + the notifications category widening (`budgeting`) + the six §22
  feature-key plan grants; §3.13 permissions were PRE-SEEDED in 0004/0005 (docs-as-
  contract — drift stays 245=245). The `budgeting` module: the version machine with SoD
  approval + the atomic supersede flip, the DRAFT-only grid bulk replace (409
  IMMUTABLE_DOCUMENT), the read-only dimension-grouped consumption engine (BRANCHES via
  the source-document LATERAL with the honest unattributed bucket; ADR-0008 cache),
  the advisory-by-default control guard (BR-051 — ADVISORY warn-once / ENFORCE_DRAFT
  typed audited BUDGET_EXCEEDED on the DRAFT save only) + the daily sweep, XLSX
  import/export (exceljs RTL, dry-run per-row AR+EN errors, sha256 LRU idempotency),
  two report contracts (registry 76→78 with the `budget-ledger-tie` block-on-fail
  assertion), and the web screens + the `PeriodGrid` pattern (i18n +115/locale →
  3,914=3,914). THE NEGATIVE LEDGER PROOF: journal counts byte-identical after the
  full operation set + zero engine submissions + the structural grep — budgets are
  structurally ledger-incapable (DR-004). Honest deferrals recorded (guard production
  call-site wiring; import hash LRU scope; BRANCHES attribution story). Evidence:
  [PHASE-028-COMPLETION.md](../implementation/phases/reports/PHASE-028-COMPLETION.md) —
- 2026-11-07 — **PHASE-027 — Cheques, Promissory Notes & Installments (IN PROGRESS —
  the build waves + the docs sync landed; the serial orchestrator gate — full DB suite
  re-run + completion report + commit — closes the phase; status flips COMPLETE only on
  its evidence)**: migration `0038_notes_installments.sql` (schema_version 38; catalog
  199 rows — the four new tables were pre-catalogued at blueprint level ED-19) — four
  RLS'd tenant tables (`notes` with `cash_account_id` stored at DEPOSIT +
  `journal_entry_id` the G-24/G-27 entry + `note`/`note_ar`; `note_events` 🔒 append-only
  by grants + `erp.note_events_guard` (UPDATE never, DELETE only under `erp.purge_mode`);
  `installment_plans` with status NULL = draft + `late_fee_policy` jsonb;
  `installment_lines` with `receipt_refs` + `late_fee_*` stamps), the 0036-discipline
  purge_path policies ×4, 7 §9 enum CHECKs, **the `treasury_allocations.note_id`
  widening** (exactly-one-of-three + partial unique + composite FK — the
  settle/restore substrate), the `cash_movements` source widening (`'note'`, ADDITIVE —
  the 0025 kinds preserved; the first draft's non-additive CHECK broke every cash
  invoice G-02, caught by re-running the sales suite), the RC-11
  `reconciliation_runs.kind` widening (`NOTES`), the notifications categories
  (`notes`,`installments`), and the four CoA template purposes (1160/2150/4920/5260);
  the NEW permission key `notes.notes.return` (0004 edited in-phase + 0005 accountant
  grant — drift 244→245) + plan grants (12 feature keys → business+enterprise; starter
  NOT). The `notes` module: the custody machine (legal transitions per direction,
  resolved statuses terminal, `INVALID_CUSTODY_TRANSITION`), G-24/G-27 BASE-denominated
  create journals (allocated portion at the items' original stored rates — typed
  `NOTE_RATE_MISMATCH` on divergence; on-account at the note rate), G-25 collect with
  the explicit `FX_GAIN`/`FX_LOSS` residual (r₁ cash vs r₀ note leg — the G-06 mirror)
  + the treasury movement (INV-019, source_type `note`), G-26 dishonor + return with
  **the repoint-restore algebra** (DELETE the note's allocations, INSERT one
  consolidated row anchored at the restore journal's control debit entry — original
  open item byte-equal, anchored entry at outstanding 0, aging never double-counts;
  on-account notes land a new explicit open item), endorsement/deposit/RECLASSIFY with
  zero journal rows (`ck_note_events_journal_shape`), discounting
  (`NOTES_DISCOUNT_EXPENSE` explicit; base-currency only this phase — typed
  `NOTE_DISCOUNT_CURRENCY_UNSUPPORTED` honest deferral), the PDC calendar (cached read
  model, no new entity per register §C; daily sweep 2:20 UTC + on-event invalidation;
  staleness >26 h labeled never silent), RC-11 (register fold vs GL per purpose side,
  `NOTES_PAYABLE` credit-positive; NIGHTLY 2:30 + ON_DEMAND
  `POST /api/v1/notes/reconciliation/notes-check`; BROKEN → PC-04 close block). The
  `installments` module: the plan builder (BR-048 total equality `PLAN_TOTAL_MISMATCH`,
  schedule immutable `SCHEDULE_IMMUTABLE`, one plan per source), the daily sweep 2:40 UTC
  (job-derived line states only; WAIVED the sole manual transition, sticky; DEFAULTED
  flip + dunning), collections via the allocation reuse (`receipt_refs`; plans never
  duplicate AR), G-28 engine-only flat late fees (cap honored, INV-013 once per line;
  PLACEHOLDER defaults rate 2%/cap 500/grace 7 d/auto off/defaulted after 3 — OQ-002).
  P27-E: 5 report contracts (notes.maturity-calendar/aging/dishonored-register +
  installments.schedule/aging — registry 71→76, as-of via the custody-log
  reconstruction, block-on-fail RC-11 ties). P27-F: web screens (`/notes` ×4,
  `/installments` ×3) + the `TimelinePanel` pattern (COMPONENT_CATALOG row + AR+EN
  baselines) + the 3 NAV_ITEMS + i18n 3,599→3,799/locale. P27-G: the suites —
  isolation registry +4 (A1–A10; the `note_events` append-only grant proof), spoof ×5+×5
  (typed 404s `PARTNER_NOT_FOUND`/`NOTE_SOURCE_INVALID`/`NOTE_NOT_FOUND`/
  `PLAN_SOURCE_INVALID`/`LINE_NOT_FOUND`, zero partial creation, the asymmetric-dishonor
  probe, A7 parity), `notes-rules` 27, `installments-rules` 7, `inv-024` 3, `rc-11` 2,
  `pdc-calendar` 8 + perf, `overdue-job` 4 — DB suite 154 files (~2,094 tests).
  P27-H (this docs sync): IMPLEMENTATION_STATUS PHASE-027 row, the ten §6 acceptance
  criteria copied into PHASE_ACCEPTANCE_CRITERIA, ENTITY_CATALOG notes/installments
  sections → delivered (0038) + the new TABLES/notes-installments.md spec (the repoint
  algebra + the `late_fee_policy` shape + the INDEX list), DATA_DICTIONARY §9
  `installment_plan_status` NULL = draft + §14 the delivered policy shape, FEATURE_CATALOG
  §20/§21 DELIVERED (12 keys, plan grants) + the `treasury.cheques` re-point wording per
  register §D (delivered by the `notes` module — ED-03 chain closed),
  AUTHORIZATION_MATRIX §3.12 `notes.notes.return` row (drift 245=245) + §4 risky-key
  list, NAVIGATION_MODEL §1.1 rows verified vs shipped (pdc-calendar archetype corrected
  to the §1 dashboard), JOURNAL_RULES §7 delivered posting notes (BASE-denominated
  creates, the FX residual, the fee legs, the discount deferral, the repoint, the
  source keys), ACCOUNTING_INVARIANTS INV-024 enforced-by update (custody machine +
  repoint + RC-11), RECONCILIATION §1 row 11 (RC-11) + the §3 close-block list,
  BUSINESS_WORKFLOWS §10 (RETURNED/DISHONORED/DISCOUNTED terminal per the shipped
  machine) + §12 (DEFAULTED flip + job-derived notes), ACCOUNTING_TESTS §1 the 027
  suites + §5 the RC-11 row (and the 026 fixed-assets row's id corrected RC-11→RC-10 to
  match RECONCILIATION §1 row 10), SECURITY_TEST_PLAN §2 the PHASE-027 attack row;
  REPORT_CATALOG/BUSINESS_RULES/OFFLINE matrix/industries CAPABILITY_MATRIX verified
  pre-authored + green (capabilities check PASS). — PHASE-027

- 2026-11-07 — **PHASE-026 — Fixed Assets & Depreciation (IN PROGRESS — the parallel
  build waves landed; the serial orchestrator gate — full DB suite + drift battery +
  completion report — pending; status flips COMPLETE only on its evidence)**: migration
  `0037_fixed_assets.sql` (schema_version 37; catalog 156→162) — six RLS'd tenant
  tables (`asset_categories` BR-041 purpose links, `assets` with the NBV-floor
  CHECKs, `depreciation_runs` one-per-period, `depreciation_lines` 🔒 append-only by
  grants + `erp.depreciation_lines_guard` (INV-003 pattern, purge-path-only DELETE),
  `asset_disposals` with frozen snapshots + SoD stamps, `asset_revaluations` with the
  frozen delta + mandatory reason), the 0036-discipline purge_path policies on every
  table, the `reconciliation_runs.kind` widening with `FIXED_ASSETS` (RC-10 — the
  0012 BANK_REC precedent), the six v2.0 CoA template purposes (1210/1220/3210/4910/
  5300/5910), and the 13 §3.11 permission seeds (owner=13/accountant=11/viewer=3;
  drift-checked). The `fixed_assets` module: P26-A — category-service (BR-041 at
  create/update/first-use, staging allowed, in-use steering blocked),
  asset-service (register + the ACTIVE→FULLY_DEPRECIATED→DISPOSED machine,
  economic-column immutability, membership-scoped custodian A7), capitalization G-21
  (CREDIT partner-leg INV-009 / CASH / the OPENING variant resuming from the true
  NBV), the purchase-capitalization port (GRN capital-expense seam — documented port,
  zero purchasing edits); P26-B — the depreciation kernel (STRAIGHT_LINE /
  DECLINING_BALANCE 12/life on opening NBV / UNITS_OF_PRODUCTION manual usage;
  next-month convention; salvage-floor cap; final-period residual absorption —
  Σ over the life = cost − salvage EXACTLY, property-proven 17/17 in
  depreciation-math.spec), the ADR-0008 bounded/cancelable assembly job (500-asset
  chunks), run-service G-22 (per-asset pairs ≤ 50 assets then per-category
  collapse; PERIOD_LOCKED; INV-013 replay; INV-014 reversal with un-flip);
  P26-C — revaluation-service (BR-044 audited, both directions to
  REVALUATION_RESERVE, frozen-delta contract, disposal-math.spec 19/19 pinning the
  G-23 four shapes incl. the MANDATORY loss mirror), disposal-service (SoD
  second-user approve + SELF_APPROVAL_BLOCKED backstop, DSP- numbering, INV-023
  exactly-once lock), the RC-10 register check (kind FIXED_ASSETS, zero-tolerance,
  BROKEN → notification + PC-04 close block) + the non-blocking close-checklist
  advisory; P26-E — 8 archetype screens under `/[locale]/fixed-assets` (list, new,
  detail, edit, categories, the run workspace with UoP editing + live totals, the
  disposal wizard, reports) + the الأصول الثابتة nav item + i18n 3599 keys/locale.
  T12/T14 (P26-F): the six tables registered in the isolation registry with the
  generated A1–A10 coverage (incl. the append-only grant proof for
  depreciation_lines and the A3 mismatched-INSERT shapes for all six), the S-04
  spoof battery (foreign category/branch/custodian/asset/period references → typed
  404s, zero partial creation), `fixed-assets-rules.spec` covering BR-041…BR-044
  (BUSINESS_RULES §8 row), and the docs sync: SECURITY_TEST_PLAN §2 PHASE-026 row,
  RECONCILIATION §1 row 10 deferred→PHASE-026 + the PC-04 close-block list,
  PERIOD_CLOSING §2 advisory item 8, ACCOUNTING_TESTS §1 module-rule-suite row +
  §5 RC-11 fixed-assets row, DATA_DICTIONARY §14 fixed-assets column semantics,
  TABLES/fixed-assets.md authored in-phase (grow-per-phase rule), SCOPE ED-18 +
  ENTITY_CATALOG §fixed_assets + BUSINESS_WORKFLOWS §11 verified pre-authored.
  Pre-authored v2.0 docs verified untouched: JOURNAL_RULES §7, ACCOUNTING_INVARIANTS
  INV-023, POSTING_ENGINE §4.1, FEATURE_CATALOG §19, AUTHORIZATION_MATRIX §3.11/§4,
  NAVIGATION_MODEL, REPORT_CATALOG, BUSINESS_RULES BR-041..044. — PHASE-026

- 2026-11-06 — **PHASE-025 — Performance, Reliability & GA Readiness (COMPLETE — **GA
  RELEASE `v1.1.0`** · CalVer `v1.26.11.0` · tags `release/v1.1.0` + `v1.26.11.0` +
  `phase/025` created by the orchestrator at commit time — the repo carries `.git`, so
  the release tags are real repository objects this time (the v1.0.0 zip handover could
  only record the instruction)**: the honest-split discipline end-to-end — everything
  provable in this environment EXECUTED with evidence; the hosted legs (production-class
  k6 full-load, the 12 h staging soak, the recovery-region wall time, the external
  pen-test firm, the 30-day nightly restore-smoke cadence) carry the standing
  owner-directive waiver (2026-10-28) with local-equivalent evidence + named follow-ups;
  a missed item = a documented INCOMPLETE, never a quiet pass. NO new migrations, tables,
  or permission keys (§4 tuning-only; catalog unchanged at 156 tables / 244 keys).
  T1/T2 (PERF-A): `ga-fixtures.ts` (deterministic 10× mix — 1 large ≈100k docs/50
  users + 50 mid ≈10k/5–10 + 500 small ≈1k/1–2 = 1,175 concurrent, 1.1M documents,
  60/25/15 sales/purchases/treasury, RLS on) + `ga-full-load.db.spec.ts` (T-01…T-08
  assertions + the §4 DB baselines incl. EXPLAIN top-10 with the RLS predicate
  index-driven) — local-harness tier (embedded PostgreSQL 16); the production-class
  hosted run remains the INFRA-GATED gate leg (PERFORMANCE_TEST_PLAN §8: passing on
  weaker hardware does NOT close the gate). T4a `ga-spike.db.spec.ts`: 429-before-
  collapse via the R-04 per-tenant limiter + recovery. T4b `report-hammer.db.spec.ts`:
  noisy-neighbor isolation PROVEN (small tenant within budgets under the large tenant's
  heaviest concurrent report load) + the honest finding recorded: NO per-tenant
  report-run quota exists (MULTI_TENANCY §5 gap) → the GA checklist's open note with
  the owning slot `DR-P25-07`. T5 `soak-shaped.db.spec.ts`: the compressed soak with
  no-drift slope assertions (heap/queue-depth/budget) — the 12 h staging soak gated.
  T6 (DR-C): the S1 region-loss tabletop walked COLD from written runbooks only
  (`dr-drill-2026-11-06.md` — decision points + the G1–G11 gap list as actions) + the
  §7 cross-region-shaped rehearsal at local tier (`restore:drill-ga`: fresh env + full
  0001–0036 chain re-apply + timed nightly-shaped restore + invariant smoke + parity;
  the IaC/cutover + recovery-region wall time = hosted follow-ups). T7: the
  second-engineer cold PITR restore (§4 shape) executed from the runbook only —
  runbook §8 row 2026-11-06 (timings/smoke: gate output); the monthly attestation
  honestly NOT SIGNED (no 30-day hosted cadence yet; first attestable month 2026-12).
  T8: the DEPLOYMENT.md cold validation — PASS with fixes (3 §2 smoke-block code-drift
  bugs + 3 doc drifts fixed; `deployment-cold-run-2026-11-06.md`). T9 (SLO-B): the SLO
  substrate LIVE — `infra/observability/metrics.ts` (in-process registry,
  `erp_<module>_<name>_<unit>`) + `infra/http/metrics.middleware.ts` (golden signals
  per route group) + `infra/observability/slo.ts` (the MONITORING §5 six SLOs, burn
  2×/4×, SLOBurn) + `GET /api/v1/platform/slo` + the `/[locale]/platform/slo` screen
  (AR/EN); NO_DATA never green (the backup leg honestly waits for the pipeline —
  SF-024-021/DR-P25-06); the error-budget policy ("feature releases pause on
  exhaustion") recorded verbatim in the GA checklist. T10: `check:observability` (every
  §3 alert → runbook anchor; §1 dashboards; naming; retention; redaction). T12: the
  findings-log closure re-read — 0 Critical open; 3 High (SF-024-016/017 build-time/
  unreachable + SF-024-022 residual) with 30-day clocks + rationale, 2 Medium
  (SF-024-018/021) 90-day; regression specs per fixed finding in the suites; the GA
  re-test slice = the orchestrator's full gate on the release SHA (isolation/attack
  specs inside). T13 (DOCS-D): the **GA release checklist**
  `implementation/phases/reports/GA-RELEASE-CHECKLIST.md` (the 11 PHASE-025 §6 criteria
  × truthful status markers — 1 INFRA-GATED, 5 CLOSED-LOCAL-TIER, 5 CLOSED — evidence
  slots filled by the orchestrator's gate outputs + the GA-candidate SHA slot), the
  **bilingual
  release notes** `operations/release-notes/v1.1.0.md` (AR-first + EN; user-facing;
  the honest state markers: ZATCA UNVERIFIED/not enabled, ETA none, payments sandbox,
  personal accounts read-only, iOS no, SLA undefined, retention under legal review),
  the RELEASE_STRATEGY execution-log **v1.1.0 row** + v1.1.0 notes (tags real this
  time), and the MASTER_ROADMAP §GA-gate evidence marking. T14 (DOCS-D): the post-GA
  pointer records — `decisions/security/DR-P25-01-bug-bounty.md` (PROPOSED: scope
  tiers, PHASE-024 T14 disclosure-policy linkage, reward model open; trigger
  post-GA review), `decisions/product/DR-P25-02-support-sla.md` (OQ-008: per-severity
  targets vs the MONITORING §4 on-call reality), `decisions/product/
  DR-P25-03-personal-payments.md` (OQ-007: read-only posture governs; what changes if
  personal accounts open), `decisions/compliance/DR-P25-04-eta-uae-followup.md`
  (DR-003 DEFERRED + RISK-007 + the fake-eta harness; UAE waits for official specs),
  `decisions/product/DR-P25-05-ios-client.md` (the ADR-0014 slot; the PHASE-022
  two-capability precedent), `decisions/technical/DR-P25-06-observability-exporter.md`
  (SF-024-021: the names are live, the pipeline picks them up; with DR-003),
  `decisions/technical/DR-P25-07-report-quota.md` (the PERF-A finding's owning slot) —
  all PROPOSED with trigger + owner; the new `decisions/security/` folder + README +
  the decisions indexes updated (no vague aspirations). Final gate (orchestrator,
  serial): typecheck/lint/depcruise · db suite with the new perf specs
  DB suite **143 files/2035 tests** (+4 perf files); ga-full-load T-01 p95=8ms · T-02 23ms · T-04 interactive 1ms cached/343ms compute + statements 1576ms · T-05 round-trip 122ms · T-06 183/177ms · T-07 0/305 · T-08 111.3 posts/s — ALL within budget ·
  restore drills §4 quarterly 1.3s restore (RTO 4h GREEN) + §7 cross-region-shaped 1.1s restore leg/2.3s chain bootstrap/7.0s wall (RTO 8h GREEN) — both invariant-smoke a–f green, parity 5/5 · check:observability · the
  drift battery (docs:validate, permissions-drift 244=244, rls, capabilities, i18n,
  deps) · unit suites api 32/334 · web 5/73 · desktop 16/274 · mobile 27/393 — ALL GREEN
  — the serial orchestrator gate 2026-11-06: typecheck 8/8 · lint 8/8 · depcruise 0 violations/2209 modules · DB 143/2035 · drift battery (docs:validate 29/29 · permissions-drift 244=244 · capabilities agree · i18n 3399=3399 · check:deps 0 violations) — ALL GREEN. — PHASE-025

- 2026-11-06 — **PHASE-024 — Security Hardening & Compliance Review (COMPLETE — the
  honest split: internal leg evidenced; the external pen-test firm leg infra-gated as
  the recorded waiver; OQ-009 BLOCKED-EXTERNAL per DR-024-02)**: migration
  `0036_security_hardening.sql` (schema_version 36; catalog 154→156) — the MFA policy
  substrate (`plans.mfa_required_role_keys` default '{}' + `sessions.mfa_gate_passed`),
  the offboarding purge substrate (`tenants.legal_hold`, the `tenant_offboarding` flow
  state, `purged_tenants` deletion certificates keyed by HMAC-SHA256
  `hashed_tenant_id`, the audit-review indexes) + the EXPLICIT purge path
  (command-scoped `purge_path_delete`/`purge_path_update` RLS policies for
  erp_migrate on every tenant table — NO insert policy, the forged-insert denial
  proven — + the id-keyed tenants variant + the audit-guard `erp.purge_mode` UPDATE
  exception; check-rls drift-checks all of it; erp_app grants unchanged everywhere).
  T4: MFA enforcement per role/plan live (ADR-0015 §4's "mandatory-able later" —
  plan lists + the `identity.mfa.policy` tenant override where an explicit empty
  custom list beats a plan mandate; login 423 `MFA_REQUIRED` with
  `details.enrollmentRequired`; the 15-minute enrollment-bootstrap session — the
  deadlock-breaker, middleware route-gated `MFA_ENROLLMENT_REQUIRED`, rotation
  inherits the gate; admin-assisted reset — `identity.mfa.admin_reset`'s first
  route; the plan lever `PUT /platform/plans/:key/mfa-policy`; the web settings
  card + login routing; DR-024-01 WebAuthn DEFER post-GA; the matrix spec 9/9 at
  service AND HTTP level). T11: the offboarding purge END-TO-END (Journey H1–H6) —
  typed-name request → read-only grace (the subscription GRACE_READ_ONLY reuse,
  recorded) → the manifest export (per-artifact sha256 + counts + schema_version
  36; manifest + signed URLs — no zip dep added mid-phase, the deviation recorded)
  → two-person execution → suspend + the 90-day retention → the daily sweep on
  `MIGRATE_DATABASE_URL` (NEVER the app pool: FK-topological batched deletes,
  storage prefix wipe, session severance, audit ANONYMIZATION — tenant/actor/device
  → NULL, never deletion, the append-only guard holds — tenants → OFFBOARDED, the
  0-rows verification, the certificate) + legal-hold blocking audited; the staging
  drill spec 7/7. T5: R-04 per-tenant burst limiter (429 + Retry-After +
  X-RateLimit; A/B isolation) + R-05 per-account reset flood (uniform 200 kept — no
  oracle, the email skipped). T9: API + BFF security headers + CSP report-only
  capture (`CSP_REPORT_ONLY=1` + `/csp-report`) + the M-03 cookie DOM probe. T8:
  the tenant-admin audit review console (actor/action/correlationId filters + the
  bounded audited CSV export + `/audit` web screens + NAV). T12: the support-access
  review report (the ADR-0005 per-tenant fetch off the platform-widened audit
  index; the explicit gap list: expired-unclosed / zero-action / orphaned-reads).
  The RLS canary (`erp_rls_denials_total`, */5 no-GUC crown-jewel probes,
  auto-SEV-1 fatal logging; AppModule queue). T6 drills EXECUTED (S-01 ALTER ROLE
  + reconnect canary, S-03 envelope dual-accept — `IDENTITY_SECRET_KEY_PREVIOUS`,
  S-11 webhook dual-secret — `WEBHOOK_SIGNING_SECRET_PREVIOUS`, S-10 cert rotation
  against the fake-authority harness only) + the runbook + the drill record. T7
  triage: lockfile lint clean (11 manifests), `pnpm audit --prod` **0 CRITICAL**
  (the blocking rule holds; 3 high + 1 moderate recorded as SLA-clock findings),
  SBOMs server + web (the pnpm-9 invocation fix documented), the gitleaks local
  substitute clean + the CI job authoritative. T13: the threat-model update cycle
  (9 new boundary rows, S-14/15/16, residual-risk owners). T14: the public
  disclosure policy page AR+EN + the login link. The findings log
  `docs/operations/security-findings.md` (SF-024-001..022) opens as the living
  artifact — every internal finding fixed in-phase with regression links or open
  with SLA clocks + rationale; 0 Critical open at exit. FEATURE_CATALOG §25 +3
  platform-provided keys (`platform.support_review`, `identity.mfa_policy`,
  `audit.review_console` — never plan-metered). The pg-boss `createQueue` boot
  deadlock FIXED (proven pre-existing at 023 HEAD and flagged for this phase —
  every createQueue now serializes in `getBoss()`). The Nest middleware
  `request.path`-resets-to-"/" mounting behavior documented + worked around
  (`originalUrl`). Final sweep ALL GREEN: typecheck 8/8 · lint · depcruise 0
  violations/2194 modules · unit api 31/310 + web 5/73 + desktop 16/274 + mobile
  27/393 · **DB suite 139 files / 2019 tests** (+4/+29) · permissions-drift
  244=244 · i18n 3343=3343 (+59/locale) · docs 29/29. — PHASE-NNN

- 2026-11-05 — **PHASE-023 — External Integrations & E-Invoicing (COMPLETE)**: the
  external-integration substrate ships with the no-fabrication discipline made
  executable — the registry/monitoring/certificate/rollout machinery ANY authority
  or provider integration needs, with zero unverified wire-format knowledge.
  Migration `0035_external_integrations.sql` (schema_version 35; drizzle journal
  idx 34, the 0-based convention): the `e_invoicing_submissions` OPERATIONAL expansion (ONE LIVE row per
  document × adapter — the 009 UNIQUE became the PARTIAL unique
  `uq_einvoicing_submissions_live` over the live states; `SIGNED`/`REPORTED` join
  the ladder; `attempts` + `next_attempt_at` + the `ix_einvoicing_submissions_retry`
  sweep; retry chains via `retry_of_submission_id`; sealed payload/response
  artifacts — AES-256-GCM via `EINVOICING_SECRET_KEY`/`EINVOICING_SECRET_KEY_ID`
  with the `IDENTITY_SECRET_KEY` fallback, production fails closed), the S-10
  `e_invoicing_certificates` registry (secret-store PATH only — uq +
  `einvoicing/%` shape; `rotated_from` chain; the 30/14/7 expiry ladder recorded on
  `expires_alerted_at`), the append-only `e_invoicing_certificate_usage` audit,
  `e_invoicing_adapter_settings` (per-tenant rollout flags default OFF; enabled ⇒
  enabled_by+enabled_at CHECK; never the platform feature_flags table),
  `bank_statement_parked_lines` + the seeded `bank_statement_formats` registry,
  `commerce_channel_orders`/`commerce_channel_imports` (natural-key staging +
  Idempotency-Key batches), and `billing_payouts` (CHECK net = gross − fee) — all
  RLS'd + isolation-registered. Modules: `tax/submissions` (the adapter-neutral
  state machine — illegal transitions rejected in code; the registry service; the
  NON_AUTHORITATIVE compliance-archive payload builder over jurisdiction-pack
  labels + the INV-012 summary; pg-boss `einvoicing.sign|submit|poll|reconcile`
  jobs — idempotent, expo-capped retries, dead-letter at the cap with the
  `einvoice.submission.failed` inbox alert, degrade-the-feature-never-the-platform;
  funnel monitoring + `EInvoiceRejectSpike` >5%/15-min Sev-2), `tax/certs`
  (approval-separated audited enroll/rotate; signing-job-only key access — no API
  surface reads key material; the offboarding purge), `tax/adapters/zatca` (**the
  UNVERIFIED refuse-to-submit stub** — the verification gate is honestly
  NOT_VERIFIED (no external access; nothing fabricated): every refusal names the
  unmet GATE-1..GATE-4 items; DR-001 OPEN, option C recommended), `tax/rollout`
  (default OFF; the enablement gate = a provisioned ACTIVE certificate + the
  jurisdiction pack), `treasury/parsers` (the csv-debit-credit + csv-with-balances
  format families with parking — raw cells verbatim, amounts NEVER guessed, balance
  drift advisory-only) + the parked-lines list/resolve/discard endpoints,
  `sales/adapters/commerce` (CommerceChannelPort + FakeCommerceChannel + the import
  service; ShippingPort reserved with a fake; financial drift ⇒ CONFLICT for
  explicit human resolution — never LWW), and
  `tenancy/application/billing/refund-payout-service` (`refund()` on the sandbox
  provider port + `refundSettledPayment` + `syncPayouts`/`reconcilePayouts`/
  `listPayouts` + the `runPayoutReconciliation` job; `payment.refunded` billing
  events — the invoice stays PAID, history append-only; DRIFT reported, never
  auto-corrected). API: the tax registry/funnel/resubmit/certificates/settings
  surface + treasury parked lines + sales commerce
  (channels/import/orders/resolve) behind the NEW `sales.commerce.manage`
  (permission catalog 243→244, permissions-drift 244=244) + platform billing
  refund/payouts/sync. Web: `/settings/tax/einvoicing` (per-state registry,
  adapters + verification honesty, cert countdowns), `/platform/einvoicing-funnel`,
  the parked-lines mapping on the treasury statement screens, and checkout result
  states; i18n AR/EN parity maintained. Tests: `tests/authorities` (fake-zatca +
  fake-eta — in-process authority simulators driving the REAL registry + jobs
  through the submit/accept/reject/timeout/retry/DLQ scenario matrix; port-shaped
  only, zero wire-format knowledge) + the new db suites tax/submissions-registry,
  tax/certificates, tax/fake-authority, treasury/parsers, sales/commerce,
  billing/payout-reconciliation, and sync/chaos-submissions (C-01…C-04 with the
  submission jobs in the loop). Honest deferrals: the ZATCA real adapter (the
  verification gate NOT_VERIFIED + DR-001 OPEN — option C), Egypt ETA (NOT_STARTED;
  the DR-003 DEFERRED draft), the payment production cutover (DR-002 OPEN — the
  sandbox is hardened, no production claim), live-provider contract tests
  (staging-credentials-gated by design). Next eligible phase: PHASE-024 — Security
  Hardening & Compliance Review (identify only).

- 2026-11-05 — **PHASE-022 — Android Application (COMPLETE)**: the Expo/React Native
  client (ADR-0014) ships as **ONE app, TWO capability experiences** — `android-field`
  (van sales, collections, van load/unload, returns, counts, route visits) +
  `android-personal` (the read-only partner companion) — with scoping at device
  registration, never by build variant. `apps/mobile` = `@erp/mobile`, ALL application
  logic in TypeScript over the UNMODIFIED `packages/sync-core` (36/36 byte-identical):
  **DR-P22-01** the TS workspace package (contracts/domain-core/sync-core +
  react/react-native only — never packages/ui, depcruise-enforced) + the `native/`
  Expo glue dir excluded from the pnpm workspace (the src-tauri precedent — the root
  install never installs expo; the EAS release workflow compiles it;
  `check:mobile-shell` gates the structure; `"main": "./native/App.tsx"` with the
  library surface intact); **DR-P22-02** the two-layer design-token mirror behind the
  root `check:mobile-tokens` gate (130/130 + 50/50 derivations) + the RN primitives
  with the binding status-badge/finance-sign maps; **DR-P22-03** the RTL
  logical-props-only ESLint ban (the RN port of `erp/no-physical-direction`,
  negative-proven; bidi U+2068/U+2069 isolation); **DR-P22-04** the AR-first typed
  dictionary behind `check:mobile-i18n` (ar=en=371; latn + tabular-nums identifiers,
  arab display tenant-configurable; the web gate untouched at 3244=3244); **DR-P22-08**
  the mobile store (field migrations v4+ with TEXT money/qty, the 128 MB byte-exact
  LRU prune — the DR-P21-03 port, the proven §6.4 corruption drill) + the thin sync
  host with the §8 trigger set (2-min dirty foreground, 5 s connectivity debounce,
  after-write fast push, ≤ 15 min background), the 8 MB pull / 2 MB push / 256 KB
  personal budget guards, the C-08 contract gate → read-only + force-update prompt,
  and the D-01 revocation purge, + **DR-P22-08b** the personal profile = cursors +
  meta + read models ONLY — no outbox/inbox, push structurally unreachable (three
  layers); **DR-P22-09** device security (the SecureStore vault `erp.<deviceId>.*`,
  memory-only 15-min access tokens with silent refresh, rotation reuse = theft → wipe
  + re-login — non-credential failures never wipe, biometric-optional unlock + PIN
  never a brick, best-effort trust signals → trustFlags → degrade-to-online-only
  until admin ack (D-07), FLAG_SECURE on the 8 financial screens, the D-04 7-day
  watermark); **DR-P22-11** the 11-screen registry — real renders AR/EN with a11y +
  ≥ 44 px targets through the vitest Flow bridge (the 1-a deferral solved), honest
  states (PENDING_SYNC → POSTED/REJECTED(editable), as-of labels, ONLINE-ONLY
  disabled-with-reason never queued), LOCAL-VALID† advisory pre-validation, the FULL
  CONFLICT_RESOLUTION §3 rejection table (all 10 codes + traceId audit; resend = NEW
  commandId + fresh idempotencyKey); **DR-P22-10** release engineering (eas.json +
  native/package.json + `mobile-release.yml`: gates → shell → tokens/i18n → native
  install → S-15/FCM warn-and-continue provisioning → EAS build → SBOM → apk/aab →
  the staged-rollout config + the `minVersion` release manifest + the device-farm
  job; the ReleasePolicy/rollout client modules — calver compare, the force-update
  decision, promote 10→50 ≥ 99.5%/≥ 200 and 50→100 ≥ 99.7%/≥ 500, halt < 98.5% at
  ANY sample size with the minVersion remedy; the structural CI test). Server-side
  (the reuse-first additions): **DR-P22-05** the feed activation — FEED_GROUPS.field =
  POS + van_stocks + routes + settlement_templates + statements; personal =
  statements + sales_invoices + receipts + notifications (partner-scoped
  server-side, tampered-pull-proof) — with **DR-P22-05a** migration
  `0033_mobile_feeds.sql` (`devices.linked_partner_id` only; "no DB changes" read as
  *no business-schema changes*) + the 3-b registration writer (the link validated
  against the registering identity's partner authorization); **DR-P22-06** the
  write-intent registry 13→**17** (`receipt:create_field_collection`,
  `van:confirm_load`, `van:confirm_unload`, `credit_note:create_draft` — owning
  services only, typed rejections with machine-readable details, duplicate:true
  replays); **DR-P22-07** the FCM skeleton (NotificationChannelPort + the
  disabled-by-default FcmChannelAdapter, locale resolved pre-call, opt-in default
  OFF, per-tenant quota, NO financial payloads — three enforcement layers) +
  **DR-P22-07a** migration `0034_device_push_tokens.sql` + the
  `PUT /devices/:id/push-token` surface (revocation clears tokens). The expo chaos
  profile (`apps/api/src/__db__/sync/expo/`): the FULL C-01…C-16 (+C-11b) matrix on
  the REAL mobile store + battery/connectivity fault profiles + the 4-window
  real-SIGKILL kill-matrix + D-01/D-02/D-04 incl. the personal class (TENANT_EXPO
  dedicated). **Tests: `@erp/mobile` 27 files / 393 (NEW)**; the full DB suite
  **128 files / 1898** (021: 1829 → +69); the sync dir 21 files / 191 (expo profile
  27 + pull-fields/pull-personal 10 + field-intents 18 + register-partner-link 6) +
  fcm-channel 8; sync-core 36/36 untouched; desktop 274/274 + the 020/021 chaos
  regressions byte-identical; mobile tokens 130/130+50/50; capabilities-matrix agree
  (the 18 android cells implemented with real gates; 42 implemented rows, 0
  deferred); permissions-drift 243=243; depcruise 0 violations (1269 modules). Docs:
  MOBILE_QUICKSTART (new), DEVELOPMENT_SETUP §12, DEPLOYMENT §7 the Play Store
  staged-rollout + minimum-version runbook, TROUBLESHOOTING §9 android, MONITORING
  the client-stability rows, FEATURE_CATALOG `offline.android_app` +
  `offline.mobile_accounts` → shipped, OFFLINE_CAPABILITIES_MATRIX the android ✓
  marks live, IMPLEMENTATION_STATUS PHASE-022 → COMPLETE, the acceptance-criteria
  row with all 11 criteria, the completion report. Honest deferrals (the k6
  precedent): the on-device C-06/C-07/C-13 + D-02 cipher legs (the wired device-farm
  CI job), Play Store signing/EAS compile (CI only), the pixel snapshot gallery
  (tree-level parity proven), T-03 scan-to-cart on reference hardware, the
  force-update screen navigation glue (policy + tests complete; the App.tsx TODO
  asserted structurally). Next eligible phase: PHASE-023 — External Integrations &
  E-Invoicing (identify only).

- 2026-11-04 — **PHASE-021 — Desktop Application (COMPLETE)**: the Windows-first desktop
  client as the Tauri v2 shell around the web ERP static export (ADR-0013). `apps/desktop`
  = `@erp/desktop`, ALL application logic in TypeScript over the UNMODIFIED
  `packages/sync-core` (git diff empty; 36/36 re-verified): the **dual-profile SQLite
  store** (DR-P21-02 — cipher profile on the Windows CI `--features sqlcipher` build
  with `PRAGMA key` + `cipher_version` verified; fail-closed `SqlCipherUnavailableError`
  on the stock build; the recorded standard-profile fallback keeps every other
  key-management invariant + the secret-scan; the D-02 binary inspection is
  Windows-CI-cipher-only), desktop migrations **v4/v5 continuing the shared
  `schema_migrations` numbering** (read caches sales_invoices/quotations/delivery_notes/
  stock_counts + the `draft_docs` write-set DRAFT_LOCAL/PENDING_MERGE/SYNC_FAILED/
  MERGED/CANCELLED_LOCAL + `local_events` audit), **byte-exact 1 GB `dbstat` pruning**
  (DR-P21-03), the proven **§6.4 corruption drill** (stage → reset → re-import → full
  pull; never deletes the outbox without staging), enrollment/keychain/session/unlock
  (the D-04 7-day watermark), the sync host with the full §8 trigger table + the C-08
  read-only gate + the D-01 revocation purge (local_events payloads scrubbed, VACUUM
  file-level completion), the **real minisign/Ed25519 updater** (downgrade rejection,
  the dual-trust rotation window, `minVersion` force-update) + the **staged-rollout
  gates** (DR-P21-05: ≥ 99.5%/≥ 200 sessions to promote 10→50, ≥ 99.7%/≥ 500 for
  50→100, halt < 98.5% + the force-update remedy), the WebView2 probe (DR-P21-04:
  minimum 109.0.1518.78 / recommended 120.0.2210.61), crash-free-session telemetry, and
  bilingual 80/58 mm ESC-POS with reprint-from-cache (never re-numbers). Server-side
  exactly two additions: migration `0032_device_enrollment_one_time.sql`
  (schema_version 32 — `devices.device_key_hash` DROP NOT NULL) + **DR-P21-01**
  `POST /devices/:id/enroll` (the one-time credential exchange; concurrent double-spend
  closed by the conditional UPDATE; refresh's failure taxonomy) and **DR-P21-08** the
  7 desktop write intents inside the frozen v2 envelope (partner:create,
  quotation/delivery-note/cash-transfer/stock-transfer create_draft, expense:create,
  stock_count:submit_lines — owning services only; registry 6→13 intents; contract
  `2026-11-04.1` unchanged). Web: the **DR-P21-06 Offline Console**
  (`/{locale}/offline` + `/{locale}/unlock`) — the 9 OFFLINE-DRAFT flows, ONLINE-ONLY
  disabling with localized reasons (browser mode = the same components,
  capability-gated), as-of labels, the FULL rejection action table with every choice
  audit-logged incl. the rejecting `traceId`, sync-now, reprint; nav + dashboard
  entries; i18n 3044→3244 (exact AR/EN parity). **DR-P21-07** the exported shell
  subset (`build:desktop` → `out-desktop`; depcruise `web-shell-no-server` +
  `desktop-no-api`/`desktop-no-web`; `pnpm check:desktop-shell`; the Windows CI
  workflow compiles, EV-codesigns, minisign-signs (S-15), SBOMs, and publishes the
  updater manifest — the Rust shell ships SOURCE-only, the k6 precedent). **DR-P21-09**
  the bridge `sync` member (fail-closed SYNC_DRIVER_NOT_REGISTERED on older shells).
  Updater hosting: the `deploy/updater/` static-JSON layout (immutable versioned dirs)
  + `scripts/updater-manifest.ts sign|publish|--self-test`. **Tests: `@erp/desktop`
  16 files / 274** (real temp-dir SQLite + real keypairs); the sync dir 14 files / 130
  in 21 s — the desktop profile 27 (the chaos matrix C-01…C-16 on the REAL file store
  incl. C-08 through real signed updates + 4 real-SIGKILL kill windows + D-01/02/04/06
  on file) + enroll 6 + desktop-intents 23; the web console suites 73; the E2E offline
  journey `pnpm test:e2e-desktop` **2/2 green AR+EN** (~25 s; it exposed the real
  DR-P21-3b-1 enqueue defect — the outbox `payload` column must carry the full v2
  envelope — fixed in-phase); the 020 chaos regression 19/19 bit-identical. Docs:
  DESKTOP_QUICKSTART + DESKTOP_SYSTEM_REQUIREMENTS (new), DEVELOPMENT_SETUP §11,
  DEPLOYMENT §7 updater runbook, TROUBLESHOOTING §8 desktop, MONITORING client-
  stability note, FEATURE_CATALOG `offline.desktop_app` → shipped, IMPLEMENTATION_STATUS
  PHASE-021 → COMPLETE. Honest deferrals: the Rust compile/EV-signing execution
  (Windows CI code only), the cipher-profile D-02 inspection (Windows-CI-only),
  per-page deep offline integration beyond the console (iterative polish), offline
  UPDATE intents for the new draft types (create-only). Next eligible phase: PHASE-022.

- 2026-11-04 — **PHASE-020 — Offline Synchronization Foundation (COMPLETE)**: the
  platform-wide `sync` module generalizing the PHASE-016 POS slice (which keeps
  working byte-identically — wire compat is §11 rule 3, proven by the chaos
  suite's legacy legs). Migrations `0029_sync_foundation.sql` (tombstones +
  inbox_commands both tenant-owned + RLS; device_refresh_tokens identity-owned
  sessions-pattern; the devices registry widening — device_class, contract_version,
  attestation substrate, trust_flags, pull/push watermarks, data_expires_at;
  sales_invoices.owner_device_id) + `0030` (the 0024 sequence-grant gap on
  change_log) + `0031` (the sync update_draft line-replace grant). Server: 4
  device-class feed groups + the 9-entity catch-up writer + per-command feed
  entries in the same transaction; pull v2 (opaque signed cursors, contiguous
  seq windows, 2 MB page byte cap, C-12 resync, tombstone transport,
  permissions snapshot feed with the 7-day read-only watermark); push v2 (ONE
  handler registry calling owning-module services only — pos_sale/cashier_shift
  SERVER_DECISION byte-identical to 016, partner:contact_merge FIELD_LEVEL_MERGE,
  sales_invoice drafts OWNER_DEVICE_WINS + STALE_VERSION, ONLINE_ONLY →
  FORBIDDEN resubmittable:false; inbox replay with `duplicate:true` incl. the
  within-batch refinement; per-device rate limit → DEFERRED never-executed
  never-recorded; 1 MB batch byte cap); device registry with attestation-lite
  + refresh rotation (one-time-use chain, used_at reuse tripwire → revoke +
  alarm, the kill switch survives the failure response) + revocation with the
  pending-ops reconciliation queue and admin drafts.reassign; 4 maintenance
  jobs (inbox.retention 30d / tombstone.gc weekly / cursor.compact daily /
  feed.health 5-min); admin health aggregate (p95, outbox.lag gauge buckets,
  device.revoked.pending_ops, SyncPushFailSpike/SyncCursorStall alerts) — 15
  routes (devices ×7, sync ×5, admin ×3). `packages/sync-core` v1: runCycle
  engine, full-jitter retry, crash recovery + quarantine + cursor-reset
  re-bootstrap, row-budget LRU pruning, permission watermark; LOCAL_MIGRATIONS
  v2. Web: 3 platform screens (devices, sync-health, sync-reconciliation) +
  NAV_ITEMS rows; i18n 2926→3044. Contract `2026-11-04.1` (grace
  `2026-10-27.1`). **Tests: `apps/api/src/__db__/sync/` 9 files / 74 green**
  (chaos C-01..C-16, duplicates, device-security D, isolation Y — ledger oracle
  after every scenario; ~12 s wall vs the 15-min budget) + sync-core 36/36 +
  sales/pos regression 57/57; three production bugs found by the suites and
  fixed in-phase (BR-003 price gate on the POS autopost path, ITEM_INACTIVE
  vocabulary + resubmittable:false, the 1 MB push byte cap). Byte-exact LRU
  budgets + k6 sync-fleet staged-not-executed honestly deferred (021/025).

- 2026-11-03 — **PHASE-019 — CRM, Service Contracts & Projects (COMPLETE)**: the
  `crm` module (leads with conversion into partners, tasks/activities/reminders on
  the notification rails, service contracts with the recurring billing schedule,
  time entries + weekly timesheet review, service orders generalizing the
  PHASE-017 job cards with NO posting-rule fork) + the `accounting.projects`
  analytical dimension (journal-line stamping through the engine —
  PROJECT_NOT_FOUND/PROJECT_CLOSED fail-closed; GL filters; the cost-centers
  pattern) + the `industry.professional_services` template on the unmodified
  PHASE-015 engine. Migrations `0027_crm_projects.sql` (11 new RLS'd tenant
  tables + widenings incl. `journal_lines.project_id` +
  `manual_journal_lines.project_id` + the CoA marker **2130 DEFERRED_REVENUE** —
  the verified §2 gap) + `0028_crm_service_order_holder.sql`
  (stock_reservations.holder_type + SERVICE_ORDER). **The contract posts nothing;
  only its generated documents do**: billing runs (monthly pg-boss job + manual)
  generate DRAFT invoices through the REAL SalesInvoiceService — idempotent per
  (contract, period) via the contract_invoices partial uniques (double-fire and
  manual+scheduled overlap ⇒ ZERO duplicates, INV-013); LOCKED periods skipped +
  listed (INV-011); approval policies never bypassed (BR-034). **Deferred
  revenue**: advances tag against on-account receipt credit (BR-027) → policy ON
  posts **J-DEF [DR AR (partner, projectId) · CR DEFERRED_REVENUE]**; at invoice
  posting the contract-billing port fires **J-REL [DR DEFERRED_REVENUE · CR AR
  (partner, projectId)]** in the same UoW + the receipt→invoice allocation —
  revenue NEVER recognized before the billed period (the 2025-12 revenue == 0
  golden), INV-009 tied at every step. Reports registry 66→68
  (`services.contract_revenue_schedule` — GL tie tolerance 0 + the
  schedule=invoiced+draft+backlog reconciliation + ar.aging-matching overdue
  buckets; `services.time_billing_summary`). 45 routes (readonly-sweep
  violations 29→0); permission seeds 241→243; template activation
  (CURRENT_SHIPPED_PHASE 19, 6 manifest policies + the platform-only
  `crm.defer_advance_recognition`, templates-019.spec 7/7 incl. BR-038 switch
  safety). Web: 7 CRM screens + `/accounting/projects` + the GL project filter;
  i18n 2556→2926. **Full DB suite 106 files / 1687 tests ALL GREEN** (embedded
  PG16, migrations 0001–0028) + unit 404/404. The rental-logistics intake set
  (`crm.rental_contracts`, `crm.contract_deposits`, `crm.late_fees`,
  `distribution.shipment_tracking`) **deferred behind the decision record**
  (INDUSTRY_CATALOG + CAPABILITY_MATRIX §3 annotated — RISK-019/020).
- 2026-11-03 — **PHASE-018 — Manufacturing & Production (COMPLETE)**: migration
  `0026_manufacturing.sql` (schema_version 26) — 7 new RLS'd tenant tables +
  additive widenings + CoA markers + the template seed + permission/plan/role
  grants. `bills_of_materials` + `bom_lines` (versioned recipes per item —
  `uq (tenant, item, version_no)` + the partial-unique one-ACTIVE-per-item rule;
  `0 < yield_pct <= 100`; per-component `qty_per_output` + `scrap_pct`; DRAFT
  full-replace through the DELETE-granted lines; activate stamps `effective_from`
  and archives the previous ACTIVE). `production_orders` + `production_order_lines`
  (DRAFT → RELEASED → IN_PROGRESS → COMPLETED / CANCELLED-before-consumption with
  reason; the CANCELLED-shape CHECK; labor_rate/overhead_rate;
  `yield_snapshot` bound at release; fg_batch_id/fg_journal_id;
  fg/wip_credit/labor/overhead value columns; the `over_plan` variance flag on
  lines). `production_consumptions` (batch-tracked issue rows with per-slice
  journal refs + the partial index on batch). `production_scraps` (reason_code
  1..40 NOT NULL; value ≤ the order's WIP balance service-enforced). `inspections`
  (production_order\|goods_receipt targets with shape CHECKs; PASS\|FAIL +
  sampled/sample_size; dispositions ACCEPT\|SCRAP\|REWORK\|RETURN_TO_SUPPLIER
  required on FAIL by CHECK). Widenings: `item_batches.status` + QUARANTINED
  (FEFO/availability exclude it; explicit-batch issues throw BATCH_QUARANTINED),
  `stock_moves.source_type` + production_order, `warehouses.role` RAW\|WIP\|FG,
  `items.shelf_life_days`, `item_batches.production_order_id` produced-batch
  provenance (composite FK). CoA template markers: `1160 WIP` + `5120
  PRODUCTION_SCRAP` + the `5400` absorption group with `5410 PRODUCTION_LABOR` /
  `5420 PRODUCTION_OVERHEAD` (fail-closed PURPOSE_NOT_MAPPED at completion when
  the corresponding rate > 0). 8 permission seeds (`manufacturing.boms.manage`,
  `manufacturing.production_orders.{view,create,approve,post}` — approve/post
  RISKY — `manufacturing.qc.manage`, `manufacturing.genealogy.read`,
  `manufacturing.costing.read`; matrix 238 → 241 = the seed union drift-green) +
  plan grants (the seven `manufacturing.*` feature keys → business + enterprise;
  starter excluded) + role-template grants (owner/viewer/warehouse/accountant).
  `industry.food_manufacturing` seeded at v1.0.0 verbatim from the docs manifest.
  The `manufacturing` module: BomService (DRAFT→ACTIVE→ARCHIVED versioning;
  activate archives the previous ACTIVE; the multi-level explosion
  `round6(planned_qty × qty_per_output × (1 + scrap_pct/100) ÷ (yield_pct/100))`
  with cycle detection `BOM_CYCLE` + depth cap — property-proven composed
  level-by-level === single-pass; order planned lines are level-1 only, chaining
  via separate semi-finished orders); ProductionOrderService (release reserves +
  binds `PRD-{YYYY}-{SEQ:5}` per-branch INV-021 and snapshots the level-1
  explosion as order lines; consume through the inventory
  `planIssue`/`applyIssue` seam with `sourceType:"production_order"` —
  manufacturing never writes stock tables — one journal per call DR WIP · CR
  inventory at actual per-batch issue cost INV-018; consumption beyond plan ×
  (1 + threshold%) flags `over_plan` once + one dedupe-keyed inbox notification —
  never blocks, correction is an adjusted consumption; scrap reason-coded per
  policy, value ≤ current WIP balance (typed SCRAP_EXCEEDS_WIP), DR
  PRODUCTION_SCRAP · CR WIP, NO stock move; complete = the single completion
  journal DR FG inventory · CR WIP (materials) · [CR PRODUCTION_LABOR · CR
  PRODUCTION_OVERHEAD when rates > 0 — absorption inside the completion journal,
  no separate entry], FG receipt into a new batch with expiry = completedAt +
  shelf_life_days + producing-order provenance, quarantine when qc_gate=required,
  per-order WIP nets to EXACTLY zero, idempotent replay returns the stored result
  INV-013; cancel zero-consumption-only with reason; typed
  PRODUCTION_ORDER_STATE on illegal transitions; PERIOD_LOCKED fails closed);
  InspectionService (PASS releases quarantine with NO journal; FAIL+SCRAP → the
  qc_scrap posting DR PRODUCTION_SCRAP (reason QC_FAILED) · CR FG inventory
  account with the stock issue of the whole remaining quarantined batch;
  FAIL+REWORK stays quarantined; FAIL+ACCEPT operator-override audited;
  RETURN_TO_SUPPLIER record-only; GRN-attachable inspections);
  GenealogyService (read-only upstream/downstream/batch-summary walks over batch
  provenance + consumptions + sales edges — recall trace, never writes);
  ManufacturingReconciliationService (kind "WIP" INV-010: the GL WIP-purpose
  balance vs Σ per-order WIP; seeded drift ⇒ BROKEN + audit + inbox; wired into
  the PC-04 lock lists + the close checklist + `POST
  /api/v1/manufacturing/reconciliation/wip-check`). 24 routes under
  `/api/v1/manufacturing` (BOM CRUD + activate/archive + explosion; production
  orders CRUD + release/start/consume/scrap/complete/cancel; wip-check;
  genealogy upstream/downstream/batch; inspections list/get/create —
  route-permissions verbatim, envelope + Idempotency-Key, zod 6dp/4dp). The 3
  industry reports on the PHASE-013 contract (registry 63 → 66:
  `manufacturing.production_cost` with the production-materials-gl-tie tolerance 0,
  `manufacturing.batch_genealogy`, `manufacturing.qc_inspection_log` —
  ManufacturingQueriesService raw SQL via tenantTx, read-only). Template
  activation: CURRENT_SHIPPED_PHASE 17 → 18; the 4 POLICY/SETTINGS
  `manufacturing.*` keys (qc_gate, scrap_reason_required,
  fg_batch_expiry_from_shelf_life, consumption_variance_threshold_pct); 3 new
  golden effective-config pins + documented re-pins; templates-018.spec 7/7 incl.
  restaurant → food_manufacturing additive switch safety BR-038 (POS history
  untouched) + degraded-entitlement missingChain + restaurant prep-recipes hidden
  cleanly without the add-on. The §8 golden chain on the fixtures tenant (M-RAW /
  M-FG warehouses; dough v1 yield 80% + bread v1 two-level recipes): J1 consume
  8875.0000 · J2 scrap 443.7500 (WIP 8431.2500) · J3 dough completion DR INVENTORY
  8431.2500 · CR WIP (unit cost 8.875000, expiry +2d) · J4 bread consume 8554.6875
  · J5 bread completion DR 9117.1875 · CR WIP 8554.6875 · CR LABOR 375.0000 · CR
  OVERHEAD 187.5000 (unit cost 12.156250, expiry +5d) — WIP zero per order, the
  sale's COGS 1215.6250 ties. Web: the four manufacturing surfaces
  (`/manufacturing/boms` version registry + lines editor + explosion preview,
  `/manufacturing/orders` the order workspace with lifecycle bar + consume/scrap/
  complete dialogs + the over_plan chip, `/manufacturing/qc` the inspections
  console with the disposition matrix, `/manufacturing/genealogy` the recall
  search) + 3 report deep-links on the template-derived navigation + terminology
  (الوصفة / أمر الإنتاج / بوابة فحص الجودة / شجرة الدفعات); i18n parity 2348 →
  2556 (+208). Tests: 8 new db spec files (bom 11 incl. the property packs,
  orders 8, costing 9 — the golden chain exact, wip-recon 4 incl. seeded-drift
  BROKEN + PERIOD_LOCKED, qc 6 — the gate-on chain, genealogy 10 —
  forward/backward multi-level + read-only, industry-018 reports 11, templates-018
  7) inside the 96-file/1517-test suite on embedded PG16 (migrations 0001–0026) +
  the isolation suite extended to the 7 new tables; api unit 270/270 (25 files,
  reporting pins 66); contracts 46/46 (6 manifests — the food_manufacturing
  constant byte-equal to the seed); typecheck/lint 6/6; depcruise 0 violations;
  permissions-drift 241=241; docs validation 29/29; i18n parity 2556/2556. Docs
  authored in-phase: TABLES/manufacturing.md + ERD/manufacturing.md, the
  ENTITY_CATALOG manufacturing section, POSTING_ENGINE §4 production rows (consume
  / complete / scrap / qc_scrap), CHART_OF_ACCOUNTS labor/overhead purposes,
  FEATURE_CATALOG permission reconciliation, SUBSCRIPTION add-on wiring note,
  AUTHORIZATION_MATRIX rows, catalog flips. — PHASE-NNN

- 2026-11-02 — **PHASE-017 — Automotive & Distribution Templates (COMPLETE)**:
  migration `0025_automotive_distribution.sql` — 15 new RLS'd tenant tables +
  additive widenings + CoA markers + template seeds + permission/plan/role grants.
  Partners-owned `vehicles` (per-partner registry: make/model/VIN-shape chassis
  tenant-unique where set, plate, odometer readings; archive-only; service history is
  a read-only UNION ALL over sales-owned job cards / invoices / credit notes — the
  MODULE_BOUNDARIES §6 read precedent). Sales-owned `job_cards` + `job_card_lines`
  (DRAFT → IN_PROGRESS → COMPLETED → INVOICED + CANCELLED-with-reason;
  `parts_issue_mode` reserve\|issue_immediate; PARTS lines are STOCK-kind items with
  reservation/issue linkage, LABOR lines SERVICE-kind billed at estimated-hours ×
  per-hour rate; tombstone-based line full-replace — no DELETE grants). The
  `distribution` module's tables: `routes` + `route_customers` + `route_visits`
  (planning-only — no route/visit operation ever writes a journal), `van_stocks`
  (read-model mirror of Σ signed `stock_moves` scoped to VAN warehouses, refreshed
  inside the owning transaction, DELETE+INSERT grants), `customer_tiers` (the BR-003
  tier level; assignment rides `partners.customer_tier_id`), `free_goods_rules`
  (buy-X-get-Y, per-tier, reason-coded; the engine is pure — never posts),
  `rep_settlements` + `rep_settlement_lines` (STL- at post INV-021; expected =
  opening + cash sales + collections − refunds − expenses; variance ALWAYS posts
  BR-021-family with a reason for any non-zero, beyond-tolerance or an approval
  policy ⇒ creator≠approver BR-034; the (rep, date) day-lock; POSTED immutable —
  corrections are new documents; signed component lines Σ = expected, after post
  Σ = counted − deposit). `commission_runs` + `commission_run_lines` (one basis
  INVOICED\|COLLECTED per run; flat or tiered-band math with one rounding; exclusion
  note-lines explain basis mismatches; POSTED immutable). Additive: `warehouses`
  gains type VAN + rep binding (one van per rep; VAN rows inserted through the
  distribution store's documented VAN-slice with `inventory_account_id` NULL ⇒ the
  tenant INVENTORY purpose — the G-15 shared-account no-journal default),
  `sales_reps` commission rule columns, `sales_invoices` job_card_id/vehicle_id,
  `sales_invoice_lines` foc_reason_code (0018's net-positive CHECK re-issued
  `> 0 OR foc_reason_code IS NOT NULL` — BR-008 zero-price FOC lines legal exactly
  when reason-coded, still issuing stock and posting full COGS), `credit_notes`
  job_card_id, `stock_reservations` holder JOB_CARD, `stock_moves` source job_card,
  `cash_movements` source rep_settlement; CoA template markers `2150
  COMMISSION_ACCRUAL` + `5250 COMMISSION_EXPENSE` + the `4200 SERVICE_REVENUE`
  labor-revenue marker (fail-closed PURPOSE_NOT_MAPPED until mapped — the DR-016-02
  precedent); `industry.automotive` + `industry.distribution` seeded at v1.0.0
  (automotive pins the live report keys `inventory.valuation`/`ar.aging`); 7
  permission seeds (`sales.job_cards.manage`, `partners.vehicles.manage`,
  `distribution.{settlements,tiers,free_goods,van_stock}.manage`,
  `sales.commissions.manage` — matrix 238 = the seed union 0004+0024+0025
  drift-green) + plan grants (business/enterprise gain the distribution set +
  `sales.job_cards` + `sales.commissions`; business additionally
  `inventory.reservations`) + role-template grants (owner full set; sales
  job-cards/commissions/tiers/foc/settlement-create; warehouse van ops + routes;
  accountant settlement-approve + commissions). The job-card API (10 routes) with
  quotation-from-card through the REAL QuotationService (BR-006), approve reserving
  one JOB_CARD hold per PARTS line or issuing immediately, hours logging, invoice
  through the posting port (invoice with parts + labor revenue natures —
  SALES_REVENUE + SERVICE_REVENUE per line item kind, per-line VAT legs —
  invoice_line_id stamped per card line), cancel (never-cancelable once
  issued/invoiced; releases holds). Posting goldens: reserve = two revenue natures +
  flow-B COGS at invoice + holds→CONSUMED; issue_immediate = `job_card:issue_parts`
  DR COGS · CR INVENTORY at approval with per-line issue snapshots and exactly ONE
  COGS journal over the card's life; warranty credit note G-04/W-3 re-entry at the
  ORIGINAL issue cost; PERIOD_LOCKED/INSUFFICIENT_STOCK zero-residue packs. The
  distribution API (31 routes: routes CRUD + composition + idempotent plan-visits,
  the visit board check-in/complete/skip + missed sweep, van
  register/load-out/receive/unload as ordinary TRN- transfers — in-transit never
  sellable BR-016, mirror refreshed, conservation tie asserted, G-15 policy-none
  journal — settlements open/count/approve/post/cancel with the pending-documents
  gate + variance/deposit journals + INV-019 movement ties, tiers +
  free-goods-rules CRUD). The commissions API (7 routes; create+compute inline; post
  = the single accrual journal DR 5250 · CR 2150 dated period_to; COLLECTED basis
  over treasury_allocations → receipts → rep invoices; recompute excludes reversed
  sales via credit notes). Vehicles API (6 routes, typed chassis/duplicate/archived
  errors). BR-003 precedence chain proven (own list > tier > base; a quoted price is
  never overridden — the staleness gate re-resolves through the tier level). The 7
  industry reports on the PHASE-013 contract (registry 56 → 63:
  `automotive.job_card_profitability` with jc-parts-cogs-tie,
  `automotive.vehicle_service_history`, `distribution.rep_settlement` with
  settlement-gl-tie, `distribution.route_visit_compliance`,
  `distribution.van_stock_balances` with van-conservation-tie,
  `sales.discount_management_effectiveness`, `sales.commissions_due` with
  commissions-total-tie — all tolerance 0, reused permissions). Template activation:
  CURRENT_SHIPPED_PHASE 16 → 17; 11 new POLICY_REGISTRY keys; the FEATURE_DEPS
  `sales.job_cards` registration (deps `sales.quotations` + `inventory.reservations`);
  6 new golden effective-config pins + 7 re-pinned; grocery's
  `customer_price_tiers` flipped live; switch-safety retail → automotive → retail
  with zero data loss proven. Web: the seven 017 surfaces (job-cards workspace,
  vehicles registry + service history, routes & visit board, van stock, settlements
  console, tiers/free-goods editors, commissions) on the template-derived
  navigation + terminology; i18n parity 2348/2348. Tests: 78 new db tests on
  embedded PG16 (job-cards 5, job-card-posting 5, vehicles 13, distribution core 6,
  settlements 4, tiers-foc 18, commissions 11, industry-017 reports 10,
  templates-017 6) + regressions green (sales+pos 57/57 ×3, combined distribution
  38/38); api unit 267/267 (25 files); contracts 42/42 (5 manifests — the
  automotive/distribution constants byte-equal to the seeds); reporting unit 42/42
  (63 contracts); docs validation 29/29, manifests 5/5, permissions-drift 238=238.
  Docs authored in-phase: TABLES/automotive-distribution.md +
  ERD/automotive-distribution.md, ENTITY_CATALOG distribution-ownership
  reconciliation, POSTING_ENGINE §4 rows (job-card invoice/issue, settlement
  variance/deposit, commission accrual), FEATURE_CATALOG + capability/template
  catalog flips, SUBSCRIPTION add-on wiring note, AUTHORIZATION_MATRIX rows. —
  PHASE-NNN

- 2026-11-02 — **PHASE-016 — Point of Sale (COMPLETE)**: migration
  `0024_pos_core.sql`. The `pos` module lands as the terminal layer over sales:
  `pos_terminals` (registry per branch — code, till cash account binding, device link
  with one-terminal-one-device uniqueness, default warehouse, 80/58 mm receipt size,
  quick keys, ACTIVE/INACTIVE lifecycle only — documents reference terminals);
  `pos_tables` + `pos_checks` + `pos_kitchen_tickets` (the ledger-free floor: open
  checks carry a jsonb working-order document behind send/merge/transfer/split, and an
  unpaid check holds NO ledger effect — it converts to a `channel='POS'` sale at
  payment); `cashier_shifts` gains `pos_terminal_id` + `denominations` jsonb +
  `blind_count` (per-denomination blind count BR-021; writes stay treasury-owned);
  `sales_invoices` gains the POS channel columns (`channel` STANDARD/POS default
  STANDARD, `pos_terminal_id`, `order_type` DINE_IN/TAKEAWAY/DELIVERY/COUNTER,
  `pos_table_id`, `tenders` jsonb — the G-02 cash/card split); the narrow sync slice
  (`change_log` for the POS feed group items/barcodes/uoms/price_list_items/partners/
  tax_codes + `sync_cursors`; `tombstones` GC + `inbox_commands` remain 020); the
  `devices` pos-terminal slice (platform value + capabilities/tenant_id/terminal_id);
  the additive CoA template marker `1151 CARD_RECEIVABLE`; 4 permission seeds
  (`pos.terminals.manage`, `pos.sales.sell`, `pos.shifts.manage`,
  `pos.receipts.print`); plan grants (business/enterprise gain `pos.table_service`,
  `pos.kitchen_display`, `items.composite_products`). `PosSaleService`
  (`sales/application/pos-channel`): a POS sale IS a sales invoice — channel='POS',
  kind=CASH, BR-005 autopost with the `policy:pos.cash_autopost` sentinel, split
  tenders G-02 (DR till cash + DR the mapped CARD_RECEIVABLE — fail-closed
  PURPOSE_NOT_MAPPED until the tenant maps it once, DR-016-02), server-side
  `POS-{branch}-{yyMM}-{seq:5}` numbering, offline replay exactly-once (client UUIDv7
  + idempotencyKey + the (terminal, OFF-) triple dedupe — INV-013), typed rejections
  (PERIOD_LOCKED/PRICE_CHANGED/INSUFFICIENT_STOCK/CREDIT_LIMIT_EXCEEDED/
  VALIDATION_ERROR), returns as credit notes at original cost (G-04), the POS-WALKIN
  walk-in partner, and the shift capture feed to treasury. The `pos` API: terminal
  registry + manual device enrollment (revocation ⇒ DEVICE_REVOKED before execution),
  the shift flow (float, denomination grids, blind count, supervisor PIN), floor
  service (zones/tables/checks + kitchen tickets), receipts via the PHASE-013 print
  templates receipt-80/58 (AR/EN RTL-correct, the OFF- variant with the pending-sync
  notice), and the Z report. The narrow `sync` module: catch-up change_log writer,
  cursor pull with HMAC-signed opaque tokens, batch push ≤ 50 with per-item
  ACCEPTED/REJECTED/DEFERRED. `packages/sync-core` (NEW): storage-adapter contract +
  versioned local migrations for the POS subset, the outbox engine
  (QUEUED→IN_FLIGHT→ACKED/REJECTED + crash recovery), SyncClient, command builders,
  and the seeded-RNG chaos harness; `@erp/contracts` gains the sync wire schemas
  (`pos_sale`, `cashier_shift`, pull envelope, push results, rejection reasons).
  Web: `/[locale]/pos` (counter sale with the offline outbox in localStorage — OFF-
  numbering, honest PENDING_SYNC, auto-drain, typed rejection triage per DR-016-01),
  `/pos/floor`, `/pos/reconciliation` (Z report + OFF-⇄official pairs + rejection
  actions), `/pos/terminals`. Reports registered: `pos.sales_by_terminal`,
  `pos.sales_by_hour`, `treasury.shift_cash_reconciliation` (the two sales reports carry
  the pos-gl-tie assertion).
  Template activation: CURRENT_SHIPPED_PHASE 015→016; `pos.table_service` +
  `pos.kitchen_display` promoted to full FEATURE_CATALOG keys. Three §11 deviation
  decision records: DR-016-01 (web outbox via the localStorage bridge), DR-016-02
  (CARD_RECEIVABLE tenant mapping), DR-016-03 (devices on the identity table with
  session transport). Tests: chaos slice 8/8 green (C-01/03/04/07/09/16 + OFF-
  numbering + state honesty — packages/sync-core), API unit 257/257 (25 files), POS
  DB posting goldens green (cash G-02+COGS exact figures, split tender, offline
  replay exactly-once, PERIOD_LOCKED zero residue, G-04 return mirror), web tsc 0
  errors + i18n parity 2030/2030, 56 report contracts validated, docs validation
  29/29. — PHASE-NNN

- 2026-11-02 — **PHASE-015 — Industry Configuration Framework & Priority Templates
  (COMPLETE)**: migrations `0022_industry_configuration.sql` + `0023_notifications_categories.sql`.
  0022: `industry_templates` gains the registry lifecycle status (ACTIVE/DRAFT/RETIRED —
  the 004/008 seed stub becomes the engine-owned registry) + the three priority
  manifests seeded at v1.0.0 verbatim from the template docs
  (`industry.retail`/`industry.grocery`/`industry.restaurant`); `tenant_industry_config`
  — exactly one row per tenant (UNIQUE (tenant_id)): applied template key/version/
  manifest-hash, overrides jsonb (report_pins/onboarding_checklist/enabled_modules),
  BR-038 archived_terminology/archived_navigation/archived_capabilities snapshots +
  conflict_notes; `feature_flags` — the L8 platform rollout-flag table (global
  reference, no tenant_id/RLS, erp_migrate writes, app reads, seeded empty);
  `item_components` — composite-product definitions (tenant-composite FK pattern);
  both tenant-owned tables get the RLS macro. 0023: the `notifications`/
  `notification_prefs` category CHECK domains widen with `stock` (BR-019 reorder
  digests — alert only, never a PO) and `templates` (template upgrade offers) — the
  in-app inbox generalizes beyond the 014 billing-critical subset. The `configuration`
  module ships the ten-layer `resolveEffectiveConfig` engine (L1→L2→L3→L4→L5→L7→L8→L10
  merge with the precedence table, typed-key schema validation — unknown keys/type
  violations fail loudly, BR-040 dependency closure, content-hash tenant-static cache
  + §9 event invalidation, L6 request overlay — never cached across principals, L9
  navigation/terminology derivation — derived only, fail-closed); the apply service
  (bilingual activity→template resolution — null = plain onboarding, never a wrong
  guess; capability prerequisites: REQUIRED-missing ⇒ typed block with the exact
  missing chain, phase-gated entries labeled "coming with PHASE-016" with immediate
  back-office mode, OPTIONAL-missing ⇒ hidden; idempotent audited apply writing
  exactly one config row + tenant-level numbering series — R5 append-only, R3/INV-022
  no mutations of existing data); additive-only switch/extend (BR-038 R1–R10:
  no-writes preview diff, acknowledged switch archives terminology/navigation/
  capabilities read-only, unset-key conflicts resolved most-recently-applied-wins and
  recorded in conflict_notes, series append-only, switching back always possible,
  extend keeps the primary template with additive merges); the drift job (PATCH/MINOR
  ⇒ bilingual upgrade OFFER via the inbox, MAJOR ⇒ critical + migration note — never
  auto-applies); the terminology/navigation runtime (tenant addition > template >
  glossary; nav tree pruned by L4/L8/L6, POS items phase-gated not hidden). Supporting
  features: `items.composite_products` (component definitions + explosion at sale
  posting at component cost), `inventory.reservations` (hard pool with expiry sweep),
  `inventory.reorder_levels` (in-app `stock.below_reorder` digests, once-per-window),
  `purchasing.landed_costs` FULL workflow (value/qty allocation documents over posted
  GRNs with the remaining-qty constraint + COGS-adjustment posting). Industry reports
  over the PHASE-013 contract: `inventory.expiry_list` (age buckets + value-at-risk +
  FEFO pick, INV-010-tied), `grocery.expiry_writeoff` (EXPIRED/DAMAGE register tied to
  INVENTORY_SHRINKAGE journal debits), `retail.imei_register` (per-device in/out
  ledger with GRN/sale/return drills, INV-018-consistency assertion). Configuration
  API: session `GET /effective-config` + templates/activity-map/apply/preview/switch/
  extend/drift-check (Zod-strict, typed errors); UI surfaces: onboarding industry
  step, admin template management with diff preview, upgrade-offer notices. Contracts:
  `industry.template-manifest.v1` (zod mirror of industries/README §3 +
  `sha256` canonical hashing + the 3 frozen manifests) + the `pnpm validate:manifests`
  CI gate. Security: 3 new permission keys — `industry.templates.manage`,
  `industry.templates.switch` (risky — the additive-only twin of
  `configuration.templates.apply`), `industry.terminology.manage` — matrix 227=227
  drift-green. Tests: unit 257/257 (incl. permissions-drift) + the configuration db
  spec pack (template-apply/template-switch/degraded-entitlement/dependency-closure/
  engine + composites-golden/reservations-sweep/reorder-inapp/landed-costs/industry
  reports). — PHASE-NNN

- 2026-11-01 — **PHASE-014 — Subscription, Billing, Onboarding & Dashboards — MVP
  (COMPLETE, release tag `release/v1.0.0` — THE MVP GATE)**: migration
  `0021_subscriptions_billing.sql` — subscriptions lifecycle columns + the widened
  status domain (TRIAL/ACTIVE/PAST_DUE/GRACE_READ_ONLY/SUSPENDED/CANCELLED — the
  PHASE-004 subset stays valid); 6 RLS'd tenant tables (`subscription_invoices` — the
  billing history BOTH payment paths write identically; `billing_events` — append-only
  with `webhook:{id}` idempotency keys (replay protection); `usage_counters` — the §6
  read model; `notifications` + `notification_prefs` — the in-app inbox + preferences);
  `plans` marketing columns (bilingual positioning, annual price ⚠ PLACEHOLDER,
  highlight, sort order). Billing application: three self-serve plan seeds (every price
  0.0000 PLACEHOLDER per OQ-002 — pricing renders from seeds only); SubscriptionService
  — startTrial (Business entitlements materialized like paid, no parallel path),
  changePlan (§8 downgrade blockers named per limit), sandbox checkout
  (createCheckoutSession/completeCheckout), webhook ingest (HMAC-SHA256
  timingSafeEqual + 300 s staleness + idempotency gate — duplicate delivery is a
  no-op, INV-013 discipline), manual payment recording (`via_platform_admin` audited,
  mandatory reason) with IDENTICAL entitlement outcomes to the provider path (A-009),
  dunning → read-only grace → suspension wiring the PHASE-004 semantics (sessions
  killed, `tenant_suspended`), runDailyPass. UsageService: 80%/100% soft warnings
  (in-app + owner email), hard blocks ONLY on creation actions (require-limit
  decorator + guard) — documents/month NEVER blocks posting (INV-022,
  property-proven). Read-only grace = a first-class product state (typed
  `subscription_read_only` 403s with the bilingual resolving action; reports/exports/
  print/notifications/billing exempt and alive). Notifications module: in-app inbox +
  preferences + owner emails for the billing-critical set (limit warnings,
  subscription state changes, overdue, reorder). Dashboard widget registry per
  REPORT_CATALOG §14. Web: public bilingual pricing page, sandbox checkout
  workspace, billing home, owner dashboard (4 KPI tiles as LINKS to the bound
  report-contract runs — no parallel math), notifications center + bell, read-only
  banner/hook, onboarding Journey A6–A9 completed over the REAL controllers (honest
  skips, honest print-queue note), admin billing panel; i18n 1505→1723. Security
  review executed (docs/security/MVP_SECURITY_REVIEW.md — 0 prod criticals, findings
  F-01…F-05 triaged, zero open blockers, PHASE-024 pen-test split explicit).
  NFR-006: T-01 33 ms / T-02 10 ms / T-04 14 ms / T-06 156 ms AR + 160 ms EN / T-07
  0.000% (local harness; hosted k6 `k6/mvp-candidate.ts` staged = follow-up).
  First backup-restore rehearsal PASSED (runbook §8: RTO 0.7 s, post-restore
  INV-001/002/003/013 + RLS + parity 5/5 GREEN). Gate: ALL 17 local steps green
  (1153 db tests / 244 unit / visual 16/16 / CSP probe / docs 29/29). — PHASE-NNN

- 2026-11-01 — **PHASE-013 — Reporting, Statements & Printing (COMPLETE, tag
  `phase/013`)**: migration `0020_reporting_core.sql` — 2 tenant tables
  (`report_runs`: execution records with status QUEUED/RUNNING/SUCCEEDED/
  FAILED + stage, `params`/`params_hash`, `assertion_status`, result +
  assertions + artifacts jsonb, unique `(tenant_id, report_key, params_hash)`
  so idempotent re-runs replace their own artifacts — the stored result
  envelope is the export source of truth, "you print what you saw"; and
  `print_templates`: the per-tenant registry of the 4 code-defined base
  templates, synced from `packages/ui/print`, tenants pick locale variants
  and never author template logic); RLS macro on both + the isolation
  A-test registry with generated coverage. The `reporting` module: the
  code-defined contract registry — **48 contracts** = the REPORT_CATALOG
  §1–§7 phase-013 set — with boot-time zod validation (a malformed
  contract, an unknown permission, or a financial contract missing its §11
  assertion set fails startup — meta-tested); the executor with the inline
  path (p50 budget) and the pg-boss job path (`reporting-report-run`
  queue) where permissions are re-resolved at execution — a revoked grant
  kills a queued run FORBIDDEN_AT_RUN with zero partial artifacts (no
  TOCTOU); the as-of-keyed cache (60s current-TTL cap) invalidated by
  ledger events (journal.posted/period.locked via the new accounting
  ledger-events bus wired into PostingService.post + PeriodService.lock);
  and the assertion engine executing the FINANCIAL_REPORT_RULES §11
  minimum set at exact-decimal tolerance 0 — FAIL is stored on the run AND
  blocks export/print server-side with ASSERTION_FAILED. Financial
  statements exact per the rules: TB (one-side balances, zero suppression),
  GL (running balance + the INV-006 entry drill + gl-entry-balance), IS
  (contra aggregation via purposes SALES_RETURNS/SALES_DISCOUNTS, COGS
  section, YTD column, is-tb-tie), BS (RE composition counted once —
  bs-current-year-once; prior-year comparative re-derived), CF indirect
  (buckets by purposes/account groups; untagged lines display as
  "أخرى/Other" — the documented limitation; cf-cash-tie INV-019), the
  fiscal close pack as an archive-class job, journal-register, and
  cost-centers — consolidated by construction (journal lines carry no
  branch dimension in migrations 0001–0020; financial contracts declare
  branches "fixed-all" — FINANCIAL_REPORT_RULES §1 branch subsets land with
  a branch-dimensioned journal substrate). Operational contracts over
  module query services — 7 NEW application services
  (`sales-analytics`, `ap-analytics`, `inventory-queries`,
  `treasury-queries`, `partner-queries`, `tax-queries`, `user-queries`):
  AR/AP aging + statements + allocations (INV-009 ties) + partner
  balances; salesAnalytics.* (item/customer/rep revenue, payment-method
  split, pipeline conversion, branch revenue + sales-gl-tie);
  apAnalytics.* (supplier/item spend, PO status, matching exceptions +
  purchasing-gl-tie); inventory queries (on hand/movement/expiry/count
  variance/transfer log/serials/slow-moving + INV-010 tie); treasury
  queries (daily flow, receipts/payments registers, petty cash, expenses,
  shifts, bank recon + per-account INV-019 ties); the both-sides VAT
  return + summary-by-treatment (INV-012 tie via TaxQueriesService); and
  platform reports (audit-trail with the new actorId/action filters on
  AuditQuery, user-activity via the new UserQueriesService, report-runs,
  subscription-usage). Print/export system: `packages/ui/print` (NEW
  package surface `@erp/ui/print` — sanctioned in the erp-ui import-path
  rule which now allows the exact entry and bans deeper paths) with 4
  versioned templates — a4-document (tafqit amount-in-words verified per
  locale and per currency minor-unit incl. 3-dp KWD/BHD/OMR/JOD/IQD +
  bilingual legal footers), a4-report (assertion footers + freshness
  stamps), receipt-80, and receipt-58 (RTL rules — Western digits
  LTR-isolated, physical QR blocks, condensed 58mm) — over embedded woff2
  fonts (no system fonts, no network in render); the Chromium render
  service (playwright, pool bound 2 via Semaphore, 60s/300s timeouts,
  PDF/A-2b XMP identification stamping via pdf-lib — Chromium cannot emit
  conformance-level PDF/A; the stamp + artifact metadata record the
  archive class honestly); XLSX via exceljs (RTL sheet views, values-only
  with no formulas, typed columns); CSV UTF-8 BOM RFC4180; artifacts via
  the files module with sha256 + signed URLs (15 min) + audited export
  issuance. 8 routes under `/api/v1/reporting` (registry snapshot, POST
  report-runs, GET runs/:id, runs/:id/result, runs, POST runs/:id/exports,
  print-preview/:id, print-templates) in ROUTE_PERMISSIONS; errors
  FORBIDDEN_AT_RUN (403) + ASSERTION_FAILED / PARAMS_INVALID /
  CONTRACT_VERSION_MISMATCH (422) wired into the ErrorModelFilter.
  Security: 26 granular `reports.*.read` keys + `platform.reporting.read`
  seeded (0004 §3.8 + matrix — 224=224 drift-green) and granted to the
  viewer/accountant/owner templates (close pack accountant+owner; exports
  accountant+owner via `reporting.reports.export`); platform_admin key
  count 9→10; isolation A-tests registered. Web: the `/reports` workspace
  (report catalog grouped by category, declarative parameter bar, saved
  views as client-side parameter sets — no new tables per the phase
  constraint, run + polling, ReportViewer with group tree/check
  totals/assertion footer/freshness/drill links, export menu,
  print-preview iframe, run history) + the nav item `reports.workspace`;
  i18n 1465→1505 AR=EN. The dashboard widget seam is the §14 binding
  contract only (widgets land PHASE-014). Tests: registry meta-tests,
  cache/scope/assertions/tafqit/CSV/XLSX unit suite + the db suite
  (golden dataset envelopes, as-of byte-identical re-runs, run lifecycle
  incl. the FORBIDDEN_AT_RUN TOCTOU + idempotent artifact replacement,
  export block on seeded corruption, real-Chromium render with thead
  repetition + page count + the PDF/A stamp, isolation A-tests) — the full
  suite output is in the completion report. Known limitations documented
  honestly: no branch dimension on the journal substrate (statements
  consolidated); PDF/A-2b is an XMP identification stamp on Chromium PDF
  1.7 (conformance-level PDF/A is post-MVP with a dedicated processor);
  web E2E Playwright remains waived to first infra availability per the
  standing PHASE-003 owner directive (the @erp/ui visual harness +
  API-level HTTP tests cover the surfaces). — PHASE-013
- 2026-10-31 — **PHASE-012 — Sales & Receivables (COMPLETE, tag `phase/012`)**:
  migrations `0018_sales_core.sql` + `0019_sales_ar.sql` — 14 tenant tables
  (`sales_reps`, `quotations` + lines with the BR-006 validity CHECKs, `sales_orders`
  + lines carrying the optional soft-reservation reference (the PHASE-010 seam),
  `delivery_notes` + lines with the issue-cost snapshot (the W-3 provenance),
  `sales_invoices` + lines with BR-033 `tax_snapshot` stamps + `credit_check` jsonb +
  `offline_receipt_no`/`einvoice_status` reserved NULL (PHASE-016/023), `credit_notes`
  + lines with the mandatory `invoice_line_id` reference + reentry-cost snapshots,
  and the INSERT-only `sales_reallocations` + lines — the audited re-allocation
  trail, append-only by shape); `stock_moves.source_type` widened
  (delivery_note/sales_invoice/credit_note) + `cash_movements.source_type` gains
  `sales_invoice` (the G-02 counter payment, INV-019); the §6-mandated AR index
  `(tenant_id, customer_id, due_date)`; RLS macro on all 14 + the isolation
  registry with generated A-test coverage. The `sales` module: quotations BR-006
  (validity at send + accept + the expiry sweep; QOT- at SENT), orders SOR- at
  ISSUE with soft reservations honored by the availability netting, deliveries
  posting G-03 `DR COGS · CR INVENTORY` at issue cost through the inventory
  `planIssue`/`applyIssue` seam (sales never writes stock tables) and converting
  to revenue-only invoices with the DN issue-cost copied onto the invoice lines
  (BR-007 both flows first-class), invoices G-01 credit / G-02 cash / G-03
  with-goods W-1 exact (AR 1,380 / revenue 1,200 / VAT 180 with per-line
  output-VAT legs; official SAL- numbering at posting INV-021 proven under
  50-way parallel posts CC-03; BR-005 cash-autopost with the POLICY_ACTOR
  sentinel recorded distinctly from posted_by; BR-001 credit limits as a
  CREDIT-kind control — cash records ALLOW by shape, no credit exposure —
  enforced server-side at approve with the no-TOCTOU re-verification at post,
  the block/warn/allow × limit/overdue matrix with the exact
  8,200 + 2,500 > 10,000 math in the typed `CREDIT_LIMIT_EXCEEDED` payload,
  override via `sales.credit_check.override` audited; BR-003 price resolution
  with the PRICE_CHANGED staleness gate; BR-033 snapshots refusing a rate
  mismatch at post — never silently recomputing), credit notes G-04/W-3 exact
  (SALES_RETURNS 200 DR · VAT 30 DR · AR 230 CR + INVENTORY 120 DR · COGS 120 CR
  at the ORIGINAL issue cost — batch preserved, serial binds the originally sold
  unit BR-018; BR-004 window 14d/0 with the reference requirement never
  disabling; §3.4 explicit allocation — the invoice stays gross-open, the note
  its own subledger row, mirroring the accepted PHASE-011 debit-note model),
  receipts riding the PHASE-008 treasury service (G-05 settle + G-06 the W-2 FX
  gain/loss residual ±10 at the INV-008 stored rate; settlement + on-account
  control legs split explicitly BR-027), allocations with INV-016 bounds at post
  and CC-02 concurrency proven on the sales surface, audited re-allocation
  documents SRA- (from→to, to-NULL on-account, bounds, `receipts.allocated_amount`
  re-synced), AR aging buckets + customer statements as deterministic as-of
  recomputations (RC-10 byte-identical; BR-028 document currency + base totals;
  the INV-009 footer tie) + `verifyInv009`, RC-01 over 20 randomized AR ops OK +
  RC-03 seeded drift → BROKEN + PC-04 lock block on the PHASE-007 framework's AR
  kind, opening-AR settlement (G-16 AR side, INV-009 from entry #1), the
  `invoice.overdue` job exactly-once (audit-stamp dedupe), and sales-rep
  attribution on documents (commissions explicitly deferred to PHASE-017 —
  grep-clean). 51 routes under `/api/v1/sales` + `POST /partners/partners/:id/credit-check`
  (matrix §3.2 exact, risky keys audited). 27 sales db tests (golden G-01..G-06 +
  W-1/W-2/W-3 exact figures + PERIOD_LOCKED/NOT_SUBJECT/CC-01 zero-residue packs
  + the operations packs: BR-001 matrix ×4, BR-004 boundaries, BR-006 expiry +
  sweep, G-16 AR side, RC-01/RC-03/RC-10, overdue exactly-once, INV-016 + CC-02,
  re-allocations + the INSERT-only grant denial, CC-03 50-way contiguous) inside
  a 1044-test db suite. 5 AR/EN web screens (quotes+orders workspace, deliveries,
  invoices with the live credit-check decision panel, credit notes, AR
  aging/statement/open-items) + the sales nav group; print honestly marked
  "arriving with the PHASE-013 reporting release". i18n 1342→1465.
  TABLES/trade-sales.md column specs + ENTITY_CATALOG §sales line-table rows +
  the OFFLINE matrix PHASE-012 substrate note authored in-phase.
  `pnpm gate:local` ALL GREEN (evidence in the report). — PHASE-012
- 2026-10-30 — **PHASE-011 — Purchasing & Payables (COMPLETE, tag `phase/011`)**:
  migrations `0016_purchasing_core.sql` + `0017_purchasing_ap.sql` — 14 tenant tables
  (`purchase_requests` + lines with approval routing, `purchase_orders` + lines with
  BR-010 thresholds + linked revisions + BR-029 numbering at issue, `goods_receipts` +
  lines with the BR-012 po-less shape CHECK, `supplier_invoices` + lines with
  `match_result` jsonb recorded BEFORE approval + BR-033 `tax_snapshot` stamps + the
  per-line G-08 quanta (`grni_cleared_value`/`stock_revalue_value`), `debit_notes` +
  lines referencing the original invoice, `landed_costs` + `landed_cost_allocations`
  with the remaining-qty bound + the POSTED exact-split CHECK, and the INSERT-only
  `purchase_reallocations` + lines — the audited re-allocation trail, append-only by
  shape); the `stock_moves.source_type` CHECK expansion (goods_receipt/landed_cost
  provenance); the §6-mandated AP index `(tenant_id, supplier_id, due_date)`; RLS
  macro on all 14. The `purchasing` module: PR lifecycle with SoD, PO lifecycle with
  threshold routing against the PHASE-007 approval-policies substrate, the GRN service
  receiving stock through the inventory `planReceipt`/`applyReceipt` seam (batch
  capture at receipt; purchasing never writes stock tables — MODULE_BOUNDARIES held)
  and posting G-07 (`DR INVENTORY/expense · CR GRNI`) with the BR-012 policy (reason
  mandatory, forbid by setting, audited when allowed), the three-way match BR-009
  (tolerance matrix exact by default with the 2% worked examples both directions,
  partial-receipt 98/100 exception, dispositions with reasons, the service-level
  no-match-no-post guard, `purchasing.matching.override` risky + recorded), supplier
  invoices (BR-011 duplicate block/warn, G-08 posting clearing GRNI exactly incl.
  partial proportional clearing, VAT recoverability per pack + registration —
  RECOVERABLE/EXPENSED/NOT_SUBJECT all golden-proven), debit notes G-09 mirror
  corrections, payments riding the PHASE-008 treasury service (`purchasing.payments.*`
  keys; G-10 + the W-2 FX mirror honoring the stored rate INV-008) with audited
  re-allocation documents (BR-027 on-account both directions, INV-016 bounds under
  the CC-02 lock), the AP subledger tying to `AP_CONTROL` exactly (RC-02 over 20
  randomized ops + RC-03 seeded drift → BROKEN + PC-04 lock block; opening-AP
  settlement G-16 AP side, INV-009 from entry #1), aging buckets + supplier
  statements as deterministic as-of recomputations (RC-10 byte-identical; document
  currency + base totals BR-028), the GRNI register RC-09 registered into the
  PHASE-007 framework (live close-checklist item; GRNI BROKEN refuses the period
  lock), landed-cost baseline allocation (VALUE/QTY, remaining-qty constraint, the
  explicit COGS-adjustment split — never silent back-dating — via the new inventory
  revaluation seam), and supplier price-list consumption with BR-003 purchase-side
  provenance. 48 routes under `/api/v1/purchasing` (matrix §3.3 exact, risky keys
  audited, Idempotency-Key on POST actions); six purchasing settings keys
  (allow_po_less_grn, match tolerances, duplicate_invoice_behavior, input_vat_default,
  po_approval_threshold); 5 AR/EN web screens + the AP views (orders workspace,
  receipts + landed costs, invoices with the match-result panel — per-line
  PO/GRN/invoice triple with variance highlighting, debit notes, AP aging/statement
  with the INV-009 footer badge/GRNI register); i18n 1231→1342;
  TABLES/trade-purchasing.md column specs authored in-phase; ENTITY_CATALOG §purchasing.
  41 purchasing db tests inside a 939-test db suite (G-07…G-10 goldens + failure packs
  zero-residue, BR-009 matrix + BR-011 + BR-012 ×3 + BR-010 + SoD, RC-02/03/09/10,
  re-allocations + bounds + on-account, INV-021, CC-01 concurrent convergence, A7
  spoof parity + raw-plane RLS over the 14 new registry tables, landed-costs ×7,
  posting-smoke p95 58.4ms n=100); `pnpm gate:local` ALL GREEN (all 17 steps exit 0 —
  typecheck/lint/depcruise 1171 modules/permissions-drift 199=199/unit 183/db 939/
  build/contrast/i18n 1342=1342/ui-catalog 37↔60/visual harness 16 + axe 0 + perf/
  CSP probe 4/docs 29/29/negative proofs ×3).
- 2026-10-30 — **PHASE-010 — Inventory & Warehousing (COMPLETE, tag `phase/010`)**:
  migrations `0014_inventory_core.sql` + `0015_inventory_tracking.sql` — 13 tenant tables
  (`warehouses` branch-linked with the per-warehouse `inventory_account_id` G-15 override,
  `item_warehouse_settings` with the BR-019 once-per-window `last_reorder_alerted_at` stamp,
  `stock_moves` 🔒 append-only by grants (SELECT/INSERT only for erp_app — the A4 denial)
  + `trg_stock_moves_guard` (even superuser DELETE refuses — RC-05 asserts it), `stock_layers`
  with consumed rows kept at remaining 0 (Σ layer qty = on-hand exactly), `item_stock` the
  transactionally-maintained read model, `stock_transfers` + `stock_transfer_lines` with
  transit/posted shape CHECKs, `stock_adjustments` with the OTHER-requires-counter shape,
  `stock_reservations` (the §4 in-phase catalog addition — soft netting only), `item_batches`
  with the FEFO expiry index, `item_serials` with IMEI shape + sold/returned binding CHECKs,
  `stock_counts` + `stock_count_lines` with frozen-snapshot + variance jsonb shape CHECKs;
  the opening_balance_docs STOCK status lift + stock_moves↔batches/serials FK expand steps;
  RLS macro on all 13; the 0014 viewer-template correction (0005 pre-granted
  inventory.transfers.view/inventory.counts.view — matrix §3.5 says warehouse+owner only;
  PHASE-010's route surface made the drift observable, the module migration realigns it).
  The `inventory` module: warehouse service (activation/deactivation with in-flight guards),
  the movement core — one transaction per move: stock rows + `PostingEngine.post` + audit
  (INV-018; simulated-crash leaves neither), WAC + FIFO valuation engines (pure domain,
  6-decimal internal precision; oracle property suites: average within [min,max] of costs
  seen, valuation = Σ layer qty × cost), opening-stock posting consuming PHASE-006 stock
  drafts through the OPENING period (G-16 stock leg: DR INVENTORY · CR OPENING_EQUITY with
  per-item layers, idempotent replay), transfers DRAFT→IN_TRANSIT→POSTED (dispatch writes
  the OUT leg + G-15 journal only when the warehouses resolve distinct GL accounts — the
  policy-none same-account case asserted explicitly; receive writes the IN leg at conserved
  value; IN_TRANSIT netted out of availability BR-016), stock counts DRAFT→COUNTED→
  VARIANCE_REVIEW→POSTED (snapshot frozen at creation, blind mode, audited recount with
  note, BR-015 value-impact tolerance → supervisor override, approval posts G-13
  shrinkage / G-14 appreciation, INV-011 locked-period rejection with zero residue), FEFO
  batch issuing (BR-017) + expiry write-off as EXPIRED shrinkage, serial/IMEI registry
  with the original-unit return binding (BR-018), soft reservations + the availability
  service (on-hand − reserved − in-transit; expiry sweep), the nightly reorder job
  (BR-019: `stock.below_reorder` email digest via the notifications module — exactly once
  per 24h window per item-warehouse; no automatic POs exist, asserted), the INV-010/RC-04/
  RC-05 reconciliation check (movement trail + pending IN legs vs GL per resolved account,
  zero tolerance; orphan moves/journals surfaced; registered into the PHASE-007 framework
  with PC-04 lock block + the close-checklist inventory item live), method-lock +
  dated-revaluation method switch (INV-017: no in-flight movements, revaluation posting
  DR/CR inventory vs appreciation/shrinkage, past issues immutable, preview included), and
  manual reason-coded receipts/issues/adjustments (never a way around the engine).
  49 API routes under /api/v1/inventory (matrix §3.5 exact permission keys; risky
  inventory.items.method_switch / inventory.counts.post / inventory.adjustments.post
  audited; A7-parity 404s). Settings: `inventory.allow_negative_stock` (BR-013, default
  false) + `inventory.count_variance_tolerance` (BR-015, default 0). Web: المخزون /
  Inventory nav group live with 5 AR/EN routes (warehouses manager on the Settings
  archetype, stock on hand + the BR-016 availability drill, the movement ledger with
  direction/kind/warehouse filters + batch/serial columns, the transfer wizard with
  in-transit badge, and the count workspace — Journey D: item picking + blind mode +
  frozen sheet + variance review + recount + plain/supervisor approval); nav +5 items;
  i18n 1085→1231 AR=EN. Tests: 37 inventory db specs (G-13/G-14/G-15 both branches/G-16
  goldens + failure packs; INV-010/017/018; RC-04 mixed-ops green + RC-05 orphan drift →
  BROKEN + notification + PC-04 block + the documented superuser-tooling repair; FEFO +
  serial return-binding; CC-04 last-units race with zero residue; BR-013 negative-off
  default + explicit-on; the T-01 100k-move perf smoke with EXPLAIN-verified
  `ix_stock_moves_tenant_item_wh_date` use + suite-order cleanup; spoof A7 zero-residue)
  + the 12-test valuation property suite inside an 814-test db suite; the 438-test
  isolation suite covers the 13 new registry tables. `pnpm gate:local` ALL GREEN (all 17
  steps exit 0). Docs synced: ENTITY_CATALOG §inventory rows refined (+`stock_reservations`,
  +`stock_transfer_lines`), TABLES/trade-inventory §inventory column specs authored
  in-phase, GLOSSARY inventory terms unchanged (AR canonical already), OFFLINE matrix
  PHASE-016/020 notes stand.
- 2026-10-30 — **PHASE-009 — Tax Engine & Jurisdiction Packs (COMPLETE, tag `phase/009`)**:
  migration `0013_tax.sql` — 3 global reference tables (`tax_treatments` with return-box
  semantics for the six never-conflated treatments, `jurisdictions` with the full
  COUNTRY_PACKS §2 descriptor as jsonb + verification_status/verified_at shape, and
  `jurisdiction_tax_rates` with effective-dated versioned windows; NO RLS by design per
  TENANT_ISOLATION §3 — read-only grants to erp_app with INSERT/UPDATE/DELETE denials
  asserted; seed-only via erp_migrate) + 6 tenant tables (`tax_codes` tenant-unique with
  pack binding, `tax_registrations` with the REGISTERED-number shape CHECK migrating the
  PHASE-004 `tax.registration.*` settings (expand → dual-read window; contract step later),
  `tax_pack_bindings` for staged version pins, `tax_document_summaries` 🔒 append-only by
  grants + `erp.tax_summaries_guard()` (INV-012's document side — RC-07 drift is
  superuser tooling by construction), `vat_returns` with ready-revocation on cross-check
  failure, and `e_invoicing_submissions` schema-only per FEATURE_CATALOG "023 (schema
  009)"); the expand step wires `items.tax_code_id` + `item_categories.default_tax_code_id`
  + `expenses.tax_code_id` composite FKs. Seeds: 6 treatments + **all 10 packs**
  (SA 15% from 2020-07, AE 5% from 2018-01, BH both asserted windows 5%→10% across
  2022-01, OM 5% from 2021-04, EG 14% from 2017-01, JO/GST 16% from 2018-01; KW/QA/YE/IQ
  ship fully with NO rate rows) — every row carries source_ref + verified_at NULL
  (REQUIRES_VERIFICATION — directive §1.12–1.13; the NO-fabrication gate: SA's unasserted
  pre-2020-07 rate ships no row, documents before the window fail closed
  NO_RATE_FOR_DATE). The `tax` module: the pure deterministic resolver (rate snapshots
  stamped on lines BR-033 + draft-spanning boundary warnings; INCLUSIVE extraction within
  the same rounding rules; NOT_REGISTERED + NO_VAT/VAT_PLANNED modes; REVERSE_CHARGE
  self-accounts at the standard rate — baseline-labeled), codes/registrations/packs
  services (audited; reference-guarded archive; preview→apply with audit), the posting
  adapter (the G-11 expense VAT leg: DR EXPENSE net · DR VAT_RECOVERABLE tax · CR CASH
  gross with the golden updated; OUTPUT-lines + summary-recording seams for
  PHASE-011/012), the VAT return v1 (deterministic aggregation, INV-012 side-by-side
  cross-check gating READY, ready-revocation on drift, CSV/XLSX export via the files
  module, mark-filed as the audited human action), the INV-012 check (RC-06) registered
  into the PHASE-007 framework with PC-04 lock block + the close-checklist tax item live,
  and the EInvoicingAdapter port + fake adapter (RISK-005 UNVERIFIED refusal asserted;
  lifecycle walkers PENDING→…→ACCEPTED/REJECTED in tests). Frozen contracts
  `tax.snapshot.v1` / `summary-group` / `document-summary` / `resolved-line` /
  `pricing-mode` in @erp/contracts. 27 API routes under /api/v1/tax (permission-gated
  incl. the risky tax.registrations.manage/tax.returns.mark_filed keys, A7-parity 404s).
  Web: 4 AR/EN routes (الإعدادات: tax codes manager with resolve preview, registrations,
  pack viewer with versions/apply; التقارير: VAT return workspace with the cross-check
  side-by-side + export); nav registry +4 items; i18n 974→1085 AR=EN. Tests: 90 tax db
  specs (10 per-pack suites × the 7 engine-level scenario classes + NO_VAT modes + 2-dp/
  3-dp rounding worked examples + byte-identical determinism + return-prepare; VAT
  return RC-06/RC-07 + registration migration + adapter lifecycle + BR-033
  snapshot-preservation under a simulated version bump + grants denials; spoof A7/A8)
  inside the 699-test db suite; treasury G-11 golden gains the VAT leg. `pnpm gate:local`
  ALL GREEN. Docs synced: ENTITY_CATALOG §tax, TABLES/tax-compliance (authored to the
  delivered schema — doc-reality reconciliation recorded), ERD/treasury-tax, the 10
  compliance-matrix §9 implementation-status notes (pack seeded, fixtures executed,
  remaining scenarios mapped to 012/013/023), DEPENDENCY_RULES §2 treasury→tax edge.
- 2026-10-30 — **PHASE-008 — Treasury: Cash, Banking & Expenses (COMPLETE, tag `phase/008`)**:
  migration `0012_treasury.sql` (11 tenant tables — cash_accounts 1:1 to CoA accounts,
  append-only cash_movements 🔒 by grants + guard trigger, receipts/payments with posted-shape
  CHECKs, treasury_allocations with exactly-one-doc CHECK + partial uniques, expense_categories,
  expenses with reserved tax_code_id, cash_transfers with fee CHECKs, cashier_shifts with
  one-open-per-account partial unique, bank_statements idempotent by (tenant, file_hash),
  bank_statement_lines informational-only; reconciliation_runs kind widened with BANK_REC,
  file_objects owner widened with EXPENSE; all RLS'd + composite-FK'd + registry-isolated).
  The `treasury` module: account service (open requires mapped GL, close preserves history,
  balance ≡ Σ movements), receipt/payment services (DRAFT→POSTED via `PostingEngine.post`,
  RCV-/PAY- numbers INV-021, FX capture), allocation service (FIFO suggest, partials,
  INV-016 bounds under the open-item row lock CC-02, BR-027 on-account remainders),
  SettlementCore realized-FX posting (cash at current rate · control at the original
  stored rate INV-008 · explicit FX_GAIN/FX_LOSS residual with references — gain and
  loss goldens), petty-cash guard (BR-020 caps + override with audit, PLACEHOLDER defaults
  documented OQ-002), transfer service (G-12 with BANK_CHARGES), expense service (BR-023
  per-category approvals + receipt attachments via files), shift service (BR-021 worked
  example −2.50 posts with the shift as source; supervisor id+PIN above tolerance),
  statement import (adapter registry: generic-csv with Arabic-header mapping + generic-xlsx;
  sha-256 idempotency; 5000-row cap), bank-rec service (auto-match amount+window+reference,
  exact manual match, unmatched aging both sides, BR-022 per-account period lock), and the
  INV-019/RC-08 cash reconciliation check registered into the PHASE-007 framework (seeded
  drift → BROKEN + notification + PC-04 block; close-checklist cash + bank-rec items live).
  62 API routes under /api/v1/treasury (A7-parity 404s, Idempotency-Key guard, 37 treasury
  error codes typed in the ERROR_MODEL filter). Web: the الخزينة / Treasury nav group live
  with 12 AR/EN routes (accounts + movements drill-down, receipts/payments list/create/
  detail with the allocation editor + live exact-math totals bar, expenses + categories,
  transfers, shifts, bank-rec wizard → match grid → aging → lock); `ShiftPanel` pattern in
  @erp/ui (headless cashier console, exact-decimal expected math, supervisor PIN, 4 stories,
  AR+EN baselines; exact-decimal extracted so MoneySummaryBar shares it — ADR-0009); i18n
  733→974 AR=EN. **Reality-audit repairs (pre-existing latent defects found by this phase's
  gates)**: db-suite file-order couplings on the shared FY2026 — gl-perf posted into
  September that periods.spec soft-closes (observed live once treasury's 5 spec files
  perturbed vitest's scheduling), accounting/golden's FX-reval posted into September +
  October, concurrency's May, INV-011-022's March/April/May — every state-mutating suite
  now restores the pristine all-OPEN state in afterAll (`restorePeriodsOpen`), the INV-022
  fuzz corpus's flipped settings (incl. fx_revaluation_enabled) are restored, the treasury
  G-11 golden find-or-creates the T-RENT category, and master-data-flows reuses the
  isolation suite's canonical MAIN branch row id; order-independence proven with
  `--sequence.shuffle.files` across 4 seeds (default order + seed 7 fully green; seeds
  42/13/99 fail only on two pre-existing documented classes — the isolation suite's
  pristine-count design that requires it to run before row-adding suites, and the email
  suite's 10s queue deadline under a late-run loaded queue — both satisfied deterministically
  by the default gate order). Evidence: 572/572 db tests (43 treasury: goldens
  G-05/G-06+loss mirror/G-10+mirrors/G-11/G-12 with failure packs zero-residue, INV-016/019,
  CC-02, RC-08 drift, spoof S-04/A7, BR-020..023), `pnpm gate:local` ALL GREEN (typecheck,
  lint, depcruise, permissions-drift 199, unit 133, db 572, build, contrast, i18n 974/974,
  ui-catalog 37↔60, visual harness 16 + axe 0 + perf, CSP probe 4, docs 29/29, negative
  proofs ×3). Docs: TABLES/treasury-tax.md authored (the phase's §8 obligation), ERD
  treasury-tax.md refreshed (receipts/payments/treasury_allocations added), ENTITY_CATALOG
  treasury rows completed, FEATURE_CATALOG cheque-deferral note carries the PHASE-008
  provenance, PHASE_ACCEPTANCE_CRITERIA 008 row enriched, PERIOD_CLOSING cash/bank-rec
  items now live. (reports/PHASE-008-COMPLETION.md)
- 2026-10-30 — **PHASE-007 — Accounting Core & Posting Engine (COMPLETE, tag `phase/007`)**:
  migrations `0010_accounting_core.sql` + `0011_journal_tables.sql` (fiscal_years/fiscal_periods
  with no-overlap exclusion + OPENING/CLOSING windows, exchange_rates dated, cost_centers tree,
  recurring_journals, approval_policies, reconciliation_runs, numbering store per ADR-0006;
  journal_entries/lines append-only with `uq_journal_entries_tenant_source_op` (INV-013),
  balance + immutability + period-lock guard triggers, tenant-first hot indexes; all RLS'd +
  composite-FK'd + registry-isolated). The `accounting` module: CoA readiness service (V1–V6,
  purpose resolution fail-closed), period service (PC-01…PC-04, reopen + anti-fraud alert),
  FX service, the **posting engine** (ADR-0007: pure domain package, validation pipeline 1–8
  in order, verbatim error taxonomy, INV-001…022 enforcement, reversal-only correction),
  posting orchestration (JE-{yyyy}-{seq:6} numbering, insert-conflict idempotency CC-01),
  manual journals (draft→submit→approve→post lifecycle, SoD default-OFF), recurring journals
  (pg-boss draft generation, never auto-posts), approval policies (BR-034 base-currency
  thresholds), GL queries (trial balance, movements with running balance, journal register,
  INV-006 drill-down + EXPLAIN evidence), opening-balance posting (G-16, per-partner AR/AP
  subledger rows from entry #1 via the partners subledger port), year-end close (PC-05/06/07,
  idempotent, unit-reversible), reconciliation framework (RC-01…RC-03 AR/AP checks) + close
  checklist service (NOT_APPLICABLE explicit). Partners module gained the subledger-write api
  (same-transaction, module-boundary sanctioned). Web: the accounting navigation group live
  with 8 screens (CoA editor + purposes, journal list/detail/workspace on the JournalEntryGrid
  archetype-4 pattern with MoneySummaryBar live Δ, GL browser with drill-down, period
  management + checklist + reconciliation + year-end, approvals queue on the ApprovalsQueue
  pattern, rate editor, opening-balances post step); i18n 320→733 keys AR=EN; `JournalEntryGrid`
  + `MoneySummaryBar` + `ApprovalsQueue` patterns in @erp/ui with catalog rows + AR+EN
  baselines. **Reality-audit repairs (pre-existing latent defects found by the phase's own
  gates)**: Radix tooltip ≥1.1 requires a Provider — the primitive crashed every provider-less
  consumer (the overlays story baseline had captured a crashed error stack; the real app's
  collapsed sidebar would white-screen) — the primitive is now self-contained; the Tabs
  wrapper never mounted TabsContent (dangling `aria-controls`, axe critical — the real
  opening-balances console was affected) — content routing added (data-slot + fallback);
  Combobox clear-button + trigger naming and MoneyInput input labels added (grid cells now
  carry per-cell aria-labels); new `--erp-width-journal-grid` token through the DESIGN_TOKENS
  governance path. Evidence: 460/460 db tests (invariants INV-001…009/011/013/014/015/020/021/022,
  golden G-16/G-19/G-20 + engine goldens, CC-01/03/05/06, PC-01…PC-07, RC-01…RC-03, posting
  smoke p95 ≪ 500 ms local k6-equivalent), 171 unit tests, visual harness 16 passed (73→87
  baselines AR+EN), `pnpm gate:local` ALL GREEN —
  [reports/PHASE-007-COMPLETION.md](../implementation/phases/reports/PHASE-007-COMPLETION.md).
- 2026-10-29 — **PHASE-006 — Master Data (COMPLETE, tag `phase/006`)**: migration 0009 (15
  tenant-owned tables: partners + contacts/addresses, credit_terms, item_categories, items,
  uoms, uom_conversions, barcodes, price_lists, price_list_items, opening_balance_docs
  DRAFT-locked, partner_balances read model, file_objects attachment linkage, import_jobs;
  pg_trgm+btree_gin AR/EN search indexes; branches.default_price_list_id). Partners module:
  BR-025 auto-coded directory (P-000001…), contacts/addresses, BR-026 system terms, the BR-001
  credit-check interface (warn default over DRAFT exposure), opening-balance DRAFT capture
  (G-16 source; zero-posting proven: no journal tables exist). Items module: categories tree
  (cycle-proof), items (tracking-flag matrix, tax_code_id FK deferred to PHASE-009), UoM
  registry with exact-decimal conversions (compose-exactly property test), scan-unique
  barcodes, price lists + tiers, and the BR-003 resolution service (customer list → branch
  default → base price, with provenance + per-UoM exact conversion). Preview-gated import
  engine (CSV+XLSX, AR+EN headers, dry-run row reports, duplicates blocked/warned, commit
  idempotent per upload token via pg-boss, U-07 zip-bomb guard) + bounded signed-URL exports.
  Attachments wired through the PHASE-002 files module (U-01…U-07, A11). Trigram search in
  CommandMenu + PartnerPicker/ItemPicker patterns (catalog-covered) + headless hooks.
  Evidence: 328/328 db tests (168-test A1–A10 suite over all 27 registered tenant tables),
  10k-row perf ≤ 200 ms with EXPLAIN index proofs, S-04 no-existence-disclosure, 12/12
  acceptance criteria — [reports/PHASE-006-COMPLETION.md](../implementation/phases/reports/PHASE-006-COMPLETION.md).
- 2026-10-29 — **PHASE-005 — Design System, i18n & RTL Foundation (COMPLETE, tag `phase/005`)**:
  `@erp/ui` 1.0.0 (ADR-0016) — token layer byte-verbatim to DESIGN_TOKENS (§16 contrast gate
  in CI), Radix primitives (single legal import site), catalog components (DataTable
  virtualized-to-10k with grid semantics; MoneyInput §6.2 decimal-string contract;
  DatePicker/DateRangePicker canonical-Gregorian + `islamic-umalqura` display; DocumentStatusBadge
  + DocumentActions §6.4 fixed vocabulary; overlays/toasts/states/navigation) + AppShell with
  server-resolved entitlement-driven navigation (contract registry + pure resolver +
  GET /tenancy/navigation). AR+EN visual harness (Storybook --test frozen-clock → Playwright
  threshold-0 ×65 baselines, axe-in-harness 0, geometry invariants, both-direction coverage
  check, §3 quarantine). Four erp-ui lint rules + negative meta-tests. i18n dictionaries
  310→320 (triple parity). CSP middleware + §8 probe. S-03 bidi payload suite. All 18 web
  screens migrated; provisional styling removed. Gates: 42+58+38+11 unit, 207/207 db,
  harness 16+1, CSP 4/4, docs 29/29. Discovered+repaired: PHASE-003's inline
  no-physical-direction rule was structurally dead (create() nested in meta) — replaced.
  Evidence: implementation/phases/reports/PHASE-005-COMPLETION.md.
- 2026-10-28 — **PHASE-003 — Identity, Multi-Tenancy & Audit (COMPLETE)**:
  migrations `0003_identity_core.sql` (9 identity tables per TABLES/tenancy-identity;
  composite tenant FKs; variant command-specific RLS for roles/role_permissions +
  `template_seed` path TO erp_migrate — templates readable for cloning, never
  forgeable/mutable/deletable by the app role; `audit_events.actor_id → users(id)`
  expand-FK), `0004_permissions_seed.sql` (199 keys verbatim from AUTHORIZATION_MATRIX
  §3 — drift checker `scripts/check-permissions-drift.ts` in the gate), and
  `0005_system_role_templates_seed.sql` (9 templates, 413 grants). New role
  `erp_definer` (NOLOGIN BYPASSRLS) owns the pre-GUC SECURITY DEFINER projections
  (`user_membership_options`, `user_effective_permissions`, `invitation_by_token`) —
  FORCE RLS binds even the table owner, so definer ownership MUST bypass. Identity
  module: argon2id (64 MB/3/1, per-hash params), opaque rotating sessions (12 h
  absolute re-anchored on rotation / 30 min idle), progressive lockout (5 → 15 min,
  never permanent) + per-IP windows, TOTP MFA (RFC 6238, replay-rejecting timestep
  tracking, hashed single-use recovery codes), stateless HMAC reset tokens bound to
  the user version (single-use; documented deviation — no resets table in the 9-table
  set), 72 h single-use invitations. RBAC: `@RequirePermissions` guard + route
  registry (`infra/auth/route-permissions.ts`) + generated checklist test;
  `identity.mfa.manage` is runtime self-scope. Tenant-context interceptor wraps
  handlers in the `withTenant` UoW (S-02 suspension → 503 TENANT_SUSPENDED).
  Notifications skeleton: AR/EN plain-text templates, minimal SMTP client
  (EHLO/STARTTLS/AUTH PLAIN/DATA), pg-boss `notifications-email` queue with
  deterministic-UUID dedupe. Web (apps/web): BFF session cookie (httpOnly/Secure/
  SameSite=Lax) + CSRF double-submit + generic proxy; provisional screens login /
  forgot-password / accept-invitation / users / sessions / mfa / roles / settings
  with typed AR/EN dictionaries (~115 keys, parity-asserted). **Verified against
  embedded PostgreSQL 16: 105/105 db tests** — generated isolation suite A1–A10 ×
  every registered tenant-owned table (36) + registry negative proof, flows (20:
  R-01/02/03/05, M-01/02/04/06/07/08/10, S-01/02/03, invitations, checklist),
  HTTP end-to-end (12: 401/403+audit/200, oracle-uniform login, idempotency 422,
  MFA 423, reset-200-always), email over a real SMTP session (5); 58 api unit
  tests; typecheck/lint/depcruise/drift/web gates green. House rule discovered:
  tsx/esbuild emits no decorator metadata — all Nest DI uses explicit `@Inject`
  tokens. Waivers: mailpit capture + Playwright journey (first Docker/host),
  Testcontainers (standing), same class as PHASE-001/002 items.
  — PHASE-003

- 2026-10-28 — **PHASE-002 — Database & Migration Infrastructure (COMPLETE)**:
  migrations `0001_core_infra.sql` (roles erp_migrate/erp_app/erp_readonly — no
  passwords in SQL; `erp.current_tenant_id()` GUC; minimal `tenants`; append-only
  `audit_events` with grants + `erp.audit_events_guard()`; RLS ENABLE+FORCE;
  `boss` schema) and `0002_rls_macro.sql` (`erp.apply_tenant_policy()` macro +
  `erp._schema_state` readiness mirror); drizzle-kit workflow (`NNNN_description.sql`
  + journal); `withTenant()` unit-of-work (transaction-local GUC, ALS, transactional
  audit appends); pg-boss queue client + worker mode (`WORKER_MODE`); files module
  (S3 adapter, tenant-prefixed keys, signed URLs, upload constraints — A11); pino
  logging with X-Request-Id correlation + redaction; OTel api no-op wiring;
  `/health/ready` (DB + migration state + queue liveness); CI checkers
  (`scripts/check-rls.ts` RLS presence + ENTITY_CATALOG drift; `scripts/ci/migration-tests.ts`
  Testcontainers runner + ci-db.yml). **Verified against embedded PostgreSQL 16**:
  attack suite A1–A5/A10 zero leaks, append-only rejection (grants 42501 + trigger
  P0001), pg-boss dedupe (one execution for duplicate enqueues), signed-URL
  round-trip + expiry + A11, readiness `{db: up, migrations: up, queue: up}`; full
  gate green (typecheck/lint/depcruise/78 unit/32 db/build/docs 29–29/meta-test).
  Scoped repairs: compose/DEVELOPMENT_SETUP database naming unified (`erp`);
  DEVELOPMENT_SETUP filter names fixed (@erp/api); ci.yml `branches: [main]` typo
  repaired; Dockerfile runtime entry switched to the tsx workspace-source model
  (ADR-0002; production bundling stays PHASE-014+). Report:
  [../implementation/phases/reports/PHASE-002-COMPLETION.md](../implementation/phases/reports/PHASE-002-COMPLETION.md);
  tagged `phase/002`. — PHASE-002
- 2026-10-28 — **PHASE-001 flip to COMPLETE**: full local gate re-verified green after
  the blueprint v2.0 docs merge (`pnpm gate:local` exit 0 — typecheck, lint,
  boundaries, 51 tests, build, docs validation **29/29**, negative meta-test); the two
  infrastructure-bound evidence items (first hosted-CI green run, `docker compose up`
  healthcheck) are **waived to first infrastructure availability by project-owner
  directive (2026-10-28)** — recorded as follow-up obligations in
  [../implementation/phases/reports/PHASE-001-COMPLETION.md](../implementation/phases/reports/PHASE-001-COMPLETION.md)
  §Deferred evidence; tagged `phase/001`. — PHASE-001/DECISION
- 2026-10-28 — **Blueprint v2.0 — Platform Depth & Breadth Expansion**: 9 new phases
  (PHASE-026…034) in stages 9–11 — financial depth (fixed assets, cheques/notes/PDC,
  installments, budgeting, payroll) + 5 industry templates (wholesale, electronics,
  healthcare, education, agriculture commercial shells) + multi-entity consolidation
  (ADR-0018); 6 new modules/38 feature keys/23 entities/16 purposes/G-21…G-32/
  INV-023…026/BR-041…056/17 reports/10th navigation group; governed by
  [../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md) ED-01…ED-19; MVP (PHASE-014) and GA
  (PHASE-025) gates unchanged. — BLUEPRINT/DECISION
- 2026-10-28 — **PHASE-001 — Repository & Engineering Foundation (IN_PROGRESS)**:
  pnpm + Turborepo monorepo scaffolded — `apps/api` NestJS skeleton (`GET /health/live`,
  runtime smoke HTTP 200), `apps/web` Next.js `[locale]` AR/EN RTL/LTR skeleton
  (SSG both locales), desktop/mobile/ui README stubs, `packages/domain-core`
  (UUIDv7, Money/Quantity/Rate per ADR-0009 with half-up rounding and 3-decimal
  currencies, Result, CalendarDate; 38 tests), `packages/contracts` (registry v0,
  error-code seed, wire schemas; 11 tests), `packages/config` (strict tsconfig,
  ESLint with module-boundary enforcement + money/RTL custom rules, Prettier);
  `dependency-cruiser` graph rules; Docker Compose dev stack; GitHub Actions CI
  (gitleaks, docs validation, negative boundary meta-test); CODEOWNERS; root
  README/AGENTS. All local gates green (`pnpm gate:local`); scoped repairs: ADR-0002
  desktop/mobile phase refs corrected (canon 021/022), DEVELOPMENT_SETUP package
  filter names fixed. Pending for COMPLETE: first CI green run + compose
  healthcheck (see
  [../implementation/phases/reports/PHASE-001-COMPLETION.md](../implementation/phases/reports/PHASE-001-COMPLETION.md)).
  — PHASE-001
- 2026-10-28 — **Blueprint v1.1 — Consolidation**: Folder 3 adopted as the canonical
  baseline; audited ideas from competing plans integrated and all dispositions recorded.
  10 defect corrections (DEF-001…DEF-010, two HIGH: money wire-regex conflict; ledger
  balance trigger made DEFERRABLE), 12 consolidation decisions (CD-01…CD-12), new
  ADR-0017 (no event sourcing), 14 authoritative summary documents
  (ARCHITECTURE_BASELINE + domain summaries + registers + validation report), 8
  industry manifests extracted to machine-readable JSON
  (`industries/templates/manifests/`), 2 validation scripts (`scripts/`), 23/23
  deterministic doc checks green. See [../CONSOLIDATION_VALIDATION_REPORT.md](../CONSOLIDATION_VALIDATION_REPORT.md)
  and [../CONSOLIDATION_REGISTER.md](../CONSOLIDATION_REGISTER.md). — BLUEPRINT
- 2026-10-27 — **Blueprint v1.0**: complete documentation blueprint created — 202
  documents, 16 ADRs, 25 phase documents, 8-stage roadmap, 22 accounting invariants
  (INV-001…022), 40 business rules (BR-001…040), 10-country compliance matrices with
  verification flags, cross-document validation performed
  ([VALIDATION_REPORT.md](VALIDATION_REPORT.md)). Repository tagged `blueprint/v1.0`.
  No application code exists yet. — BLUEPRINT
- 2026-10-27 — Post-blueprint consistency fixes: phase-numbering drift corrected
  (ADR-0012 POS subset → PHASE-016; DEPLOYMENT client distribution → 021/022;
  OQ-004 ZATCA implementation → PHASE-023; OBSERVABILITY sync-health → PHASE-020;
  MODULE_BOUNDARIES configuration module → P-004/015 and sync tables aligned with
  ENTITY_CATALOG); PHASE_ACCEPTANCE_CRITERIA.md restored; permission-key
  reconciliation note added to FEATURE_CATALOG (AUTHORIZATION_MATRIX canonical);
  TABLES/tax-compliance.md added (referenced by E_INVOICING_ARCHITECTURE); phase
  template/README wording clarified (29 mandatory items mapped to 8 sections). — DOCS

- 2026-10-28 — PHASE-004 COMPLETE (tag `phase/004`): Tenant Provisioning &
  Platform Administration — public registration (per-IP + global rate limits,
  atomic tenant+owner+trial+audit), provisionWorkspace idempotent CoA
  instantiation (42 accounts + 16 purposes + 8 roles + numbering/fiscal/
  jurisdiction defaults), branches + branch-scoped membership enforcement,
  typed tenant_settings (L5) with §9 invalidation events, entitlements service
  with BR-039 server-side enforcement + BR-040 dependency-closure validation
  (PLACEHOLDER plans per OQ-002), rule-6 lifecycle (suspend kills sessions +
  support sessions, login blocked, console stays up, restore revives),
  matrix-§7 support access (opt-in/ticket, 4h box, lazy expiry, per-action
  via_platform_admin audit, enumerated reads, tenant termination), the platform
  admin console on the new PlatformScope plane (ops-tenant membership; per-use
  audited cross-tenant reads; entitlement edits; plan assignment; audit
  viewer), the platform-scope audit widening (tenant_id NULL rows +
  via_platform_admin on both trails), 8 provisional AR/EN screens, and the full
  isolation evidence: A1–A10 over 12 registered tenant tables + the platform-GUC
  mini-matrix. 207/207 db tests, all local gates green. Catalog markers synced
  (accounts 004/007, data_export→014, numeral_system default → latn). — CODE
