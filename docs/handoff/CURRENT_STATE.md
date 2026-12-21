# Current State

> **Status:** LIVING DOCUMENT — updated at every phase completion · **Updated:** 2026-12-21 (**PHASE-068 — Accrual Engine, Revenue Recognition & Recurring Commerce delivered; THE v3.1 PROGRAM COMPLETE (CR-44): 066 + 067 + 068 all delivered, the roadmap's 34 phases ALL COMPLETE — no next-eligible phase, the owner's next direction awaited, never auto-started** — the 068 section below; the ID_LEDGER verified: implemented **G 92 · INV 45 · BR 120** — the goldens G-89…G-93 + the BRs BR-117…BR-120 landed ATOMIC with the W-329 writer, NO INV claimed this phase (INV-046 free); earlier: PHASE-067 delivered 2026-12-19…20 (the second v3.1 third — CR-43) — the 067 section below; the ID_LEDGER verified: implemented **G 87 · INV 45 · BR 116** — the goldens G-85…G-88 + the BRs BR-114…BR-116 landed ATOMIC with the W-314 writer, NO INV claimed this phase (INV-046 free; INV-026 cited never re-numbered); earlier: PHASE-066 delivered 2026-12-18…19 (the first v3.1 third — CR-42, the scope extended by v3.2/CR-50) — the 066 section below; the ID_LEDGER verified: implemented **G 83 · INV 45 · BR 113** — the goldens G-81…G-84 + the BRs BR-109…BR-113 landed ATOMIC with the W-296 writer, NO INV claimed this phase; earlier: PHASE-065 delivered 2026-12-18 (the sixth and final Wave-4 pillar — CR-35; Blueprint v3.0 complete 31/31) — the 065 section below; the ID_LEDGER verified: implemented **G 79 · INV 45 · BR 108** — 065 claimed nothing, no new ids; earlier: PHASE-064 delivered 2026-12-18 (the fifth Wave-4 pillar — CR-34) — the 064 section below; the ID_LEDGER verified: implemented **G 79 · INV 45 · BR 108** — INV-045 (the AI guardrail invariants) landed ATOMIC with its W-250 writer; earlier: PHASE-063 delivered 2026-12-15 (the fourth Wave-4 pillar — CR-33) — the 063 section below; the ID_LEDGER verified: implemented **G 79 · INV 44 · BR 108** — G-79 (the murabaha non-interest consistency) landed ATOMIC with its W-238 writer, INV-045 stays 064's; earlier: PHASE-062 delivered 2026-12-13…15 (the third Wave-4 pillar — CR-32) · PHASE-061 delivered 2026-12-13 (the second Wave-4 pillar — CR-31) · PHASE-060 delivered 2026-12-12 (the Wave-4 opener — CR-30) · PHASE-059 delivered 2026-12-11 (the Stage-14 gate closed — CR-38's four pillars); the honest gap note carried: the 039…058 sections were never recorded here (the doc-drift the 059 master plan §0b named) — each phase's canonical record is its completion report under docs/implementation/phases/reports/; the section backfill rides the owner's dispatch; earliest recorded: PHASE-038 delivered 2026-11-10)

> **PHASE-068 (2026-12-21) — Accrual Engine, Revenue Recognition & Recurring
> Commerce — COMPLETE — THE v3.1 PROGRAM COMPLETE** (Blueprint v3.1 wave 3 /
> CR-44 — the v3.1 third and last, the accrual/deferral + recurring-commerce
> family the second-round audits found missing; with its delivery the v3.1
> program 066 + 067 + 068 closes and the roadmap's 34 phases stand ALL
> COMPLETE): migrations **0267–0271** (schema_version **271** — the SEVEN
> RLS-monopolized 068 registers [allocation_schedules + lines ·
> recurring_invoice_templates + runs · standing_orders ·
> subscription_usage_events · contract_balances] + the recurring_journals
> AUTO-REVERSAL ADDITIVE COLUMNS + the invoice-line deferral/prepaid flags [all
> landing NONE/false/NULL — zero reshape] + the 0270 data-only grants block
> [the NINE keys + the THREE underscore-clean business+enterprise flags —
> the drift 503 → **512**, zero-drift from the first increment] + the 0271
> service-contract escalation columns — the catalog 528 → **535**,
> TENANT_TABLES_REGISTRY 490 → **497**). **The delivered engines**: the
> **allocation-schedule engine** (the ONE multi-consumer register with the
> six-kind ladder — the 066/067 interfaces' writer side — + the four rules
> + the future-only amendments + the exactly-once period-run) · the
> **deferred revenue** (the deferral flag routing + the release journals
> through the standing engine + the liability balances fold) · the **revenue
> recognition** (the IFRS-15 five-step operational layer over the standing
> register — no new table, no second authoring/posting path) · the **prepaid
> expenses** (the prepaid flag + the amortization slices DR expense / CR
> prepaid over the coverage grid) · the **accrual auto-reversal** (the
> exact-mirror pair — accrue at close through the standing DRAFT machinery +
> the approval path riding the existing machinery + the reversal on the
> first day of the next period + the close-checklist SIXTEENTH review item) ·
> the **recurring invoice templates** (the idempotent generation runs — the
> contract_invoices precedent generalized) · the **standing orders** (the
> blanket_orders release discipline mirrored — the commitment caps + the
> over-release typed rejection + the retry-not-skip failure law) · the
> **subscription depth** (the metered rating floor — rated only against
> priced plan lines, unrated queues never guesses + the escalation clauses +
> the renewal repricing) · the **contract balances** (the recognized-vs-
> billed derivation with the append-only computation stamps + the RPO
> disclosure fold + the 048 progress-certificate interface honored
> fail-closed — ROUTE_PERMISSIONS 2,020 → **2,024**). **The goldens + the
> BRs**: G-89…G-93 + BR-117…BR-120 ATOMIC with the W-329 writer (implemented
> **G 92 · INV 45 · BR 120**; NO INV claimed — INV-046 free — لا كتابة
> خارجها). **The web workspace**: the TWENTY-FIRST nav group (NAV_ITEMS
> 226 → **233** · the groups 20 → **21**; i18n 12,267 → **12,446**; the THREE
> 068 report contracts — the registry 174 → **177**, the window 75 →
> **78**; mobile 371 UNCHANGED — the CR-36 g N/A-recorded row #49). **The
> gates** (W-331 at the heads `9613ca12` + `737f969f`): the chain **271**
> from zero ×2 + the DB sweep grand total **7,261 GREEN** (the effective
> 111/111 — the four REDs: three lag classes repaired at the claim sites +
> re-proven, one soak flake discharged per the W-298 protocol) + the battery
> **4,772/460 files** + typecheck 8/8 (the api at the house heap-4096 shape,
> disclosed — the instructed 2560 aborted rc=134, re-proven rc=0 at 4096) +
> lint 8/8 + every CLI + the three boundary negatives + THE SEVEN CATCHES
> each repaired + re-proven in the same increment (the chromium class · the
> DI-metadata transform root fix + the three unmasked latent
> full-AppModule-boot bugs · the pin-lag sites · the soak flake discharged ·
> the W-330 web TS2339 · the heap-4096 shape · the battery PATH false-start).
> **The standing constants at the close**: the chain **271** · the catalog
> **535** · the drift **512 = 512** · ROUTE_PERMISSIONS **2,024** +
> SESSION_ROUTES **74** + PUBLIC_ROUTES **39** · NAV_ITEMS **233 / 21
> groups** · the report registry **177** (the window 78) · i18n **12,446 =
> 12,446** + mobile **371** · the battery **4,772** · the DB sweep **7,261
> GREEN** · the ID_LEDGER **G 92 · INV 45 · BR 120** · **35 standing zips
> after W-333** (the THIRTY-FOUR standing + PHASE-068's own riding the W-333
> last step). The full record:
> [PHASE-068-COMPLETION.md](../implementation/phases/reports/PHASE-068-COMPLETION.md).
> **THE v3.1 PROGRAM COMPLETE** — no next-eligible phase; the owner's next
> direction awaited, never auto-started. NOT production approval — تسليم لا
> قبول.

> **PHASE-067 (2026-12-19…20) — IFRS Advanced Compliance II — Business,
> Ownership & Disclosure — COMPLETE** (Blueprint v3.1 wave 4 / CR-43 — the
> second v3.1 third, the transaction/ownership family the second-round audits
> found entirely absent): migrations **0260–0266** (schema_version **266** —
> the ELEVEN RLS-monopolized ifrs-ownership registers [the IFRS 3 combination
> pair · the IFRS 2 SBP pair · the IAS 19 family three · the IAS 29 pair ·
> the L2-18 XBRL pair] + the group_entities OWNERSHIP ADDITIVE COLUMNS [D-10 —
> all NULL landing] + the 0265 data-only grants block [the NINE keys + the
> TWO enterprise-only flags — the drift 494 → 503, zero-drift from the first
> increment] + the 0266 key-shape correction [the F1 fourth instance, data-only]
> — the catalog 517 → **528**, TENANT_TABLES_REGISTRY 479 → 490). **The
> delivered engines**: the IFRS 3 combination workflow + posting engine (the
> G-85 golden — the PPA fold → the goodwill landing in the 066 register [D-07]
> / the bargain gain [IFRS 3.34] + the D-10 consolidation entry + the BR-114
> gate) · the contingent consideration (the IFRS 3.32 equity-class law) · the
> IFRS 2 SBP family (the G-86 vesting slices + the forfeiture law + the
> cash-settled remeasurement; THE EQUITY CLASS NEVER REMEASURES — IFRS 2.13) ·
> the IAS 19 DB family (the G-87 service/interest + the equity-reserve
> remeasurements + the D-16 read-only payroll reconciliation + the actuarial
> sensitivity) · the IAS 29 hyperinflation mode (the D-08/BR-115 designation
> gate + the G-88 restatement + the net-monetary posting) · the NCI
> presentation (the additive ownership register + the consolidated split +
> the partial-goodwill consistency) · the XBRL layer (the taxonomy mapping +
> the tagged facts + the BR-116 export block through the 054 wizard). **The
> disclosure pack**: the FIVE report contracts (the registry 169 → **174**, the
> window 70 → **75**). **The web workspace**: the TWENTIETH nav group
> (NAV_ITEMS 219 → **226** · the groups 19 → **20**; i18n 12,072 →
> **12,267**; mobile 371 UNCHANGED — the CR-36 g N/A-recorded row #48). **The
> goldens + the BRs**: G-85…G-88 + BR-114…BR-116 ATOMIC with the W-314 writer
> (implemented **G 87 · INV 45 · BR 116**; NO INV claimed — INV-046 free;
> INV-026 cited never re-numbered). **The gates** (W-315 at the head
> `70b71729`): the chain **266** from zero ×2 + the DB sweep grand total
> **7,474 GREEN** (the standing 38 suites 371 + the twenty isolates 132 + the
> 93-part chunks 6,971 incl. the TEN 067 parts e36–e45) + the battery
> **4,580/448 files** + typecheck 8/8 (the heap-2560 law) + lint 8/8 + every
> CLI + the three boundary negatives + THE SEVEN CATCHES each repaired +
> re-proven in the same increment (the F1 hyphen root catch — the 0266
> correction; the 503 pin-site lag; the growth chain-pin lag; the depcruise
> no-circular catch — the statements.ts facade decoupling per
> DEPENDENCY_RULES §2.1; the typecheck heap artifact; the skips floor; the
> battery manifest-tail pin). The full record:
> [PHASE-067-COMPLETION.md](../implementation/phases/reports/PHASE-067-COMPLETION.md).

> **PHASE-066 (2026-12-18…19) — IFRS Advanced Compliance I — Measurements & Provisions — COMPLETE**
> (Blueprint v3.1 wave 3 / CR-42 — the first v3.1 third, the
> estimate/measurement family the second-round audits found entirely absent,
> the scope extended by v3.2/CR-50 with the IFRS 9 ECL allowance): migrations
> **0249–0259** (schema_version **259** — the ELEVEN RLS-monopolized ifrs
> registers [the nine canon + the ECL pair] + the TWO D-15 append-only
> allocation ledgers + the assets additive columns [the HFS status/criteria +
> the IP class/model — the 0108 frozen-substrate precedent] + the data-only
> grants 0253 [the ELEVEN keys + the TWO feature flags — ifrs.measurements
> business+enterprise · ifrs.disclosures enterprise-only; the drift 483 →
> **494** zero-drift from the first increment] + the purpose-pair tail
> 0254/0255/0258/0259 [all data-only — every IFRS posting rides the EXISTING
> engine through the account_purposes mappings, the D-04 monopoly]; the
> catalog 504 → **517** · TENANT_TABLES_REGISTRY 466 → **479**). **The
> measurement family end-to-end**: the **IAS 24 related-party graph** (the
> typed taxonomy across partners/employees/group entities + the SoD approval
> floor + the transaction/balance disclosure derivation over the PHASE-054 TP
> extracts — the feed, never a second extraction) · the **IAS 20 government
> grants** (both recognition methods through the standing PostingService +
> the manual-fallback release ladder [the documented 068 seam] + the BR-111
> forfeiture flip with the net-zero proof) · the **IFRS 5 held-for-sale
> fleet + the IAS 40 investment property** (the six-code criteria checklist +
> the write-down posting + the BR-112 capped reversal + the D-08
> discontinued-operations presentation split [continuing + discontinued ==
> net income EXACTLY] + the model election riding the 026 revaluation
> machinery) · the **IAS 36 CGU register + the impairment workflow** (the
> D-15 approval gate + the append-only allocation ledgers + the IAS 36.12
> indicator checklist + the recoverable amount FVCTS vs VIU [the higher of,
> every rate evidenced] + the G-81 loss posting + the G-82 BR-109-capped
> reversal + the failure packs with ZERO partial writes) · the **IFRS 3
> goodwill register** (test-only NO amortization, empty-capable — D-07: the
> balances arrive only with 067's combinations, never a fabricated opening
> balance) · the **IAS 37 provisions + contingencies** (the BR-110
> present-obligation trio gate + the append-only movements [the balance a SUM,
> never a mutated column] + the warranty formalization of the 039 liability
> [D-14 — the derivation view, reconciled never re-posted] + the
> contingencies disclosure-only by construction) · the **IAS 1 going-concern
> assessment at close** (the period's own single management evaluation + the
> D-16 material-uncertainty drafting surface + the 058 risk + 053 forecast
> links + the FIFTEEN-item close plan — the assessment posts NOTHING) · the
> **IFRS 9 ECL engine** (the evidenced-rate register — every rate carrying
> its NOT-NULL cited source, the BR-113 worksheet law at the schema floor — ×
> the ar.aging folds inside the SQL [D-13 — never a second aging derivation]
> → the ONE-journal-per-run law G-84 + the movement disclosed in the
> provisions family's schedule) + the **FIVE disclosure contracts** (the
> registry 164 → **169**, the window 65 → **70**) + the **TEN-board IFRS
> compliance console** (the NINETEENTH nav group — NAV_ITEMS 209 → **219**,
> NAV_GROUPS 18 → **19**; ROUTE_PERMISSIONS 1,822 → **1,907**; SESSION_ROUTES
> 74 + PUBLIC_ROUTES 39 UNCHANGED — no public IFRS surface; i18n 11,778 →
> **12,072 = 12,072** + mobile 371 UNCHANGED). The W-298 full gates at the
> 517 head: the chain 259 from zero ×2 + the DB sweep grand total **7,074
> GREEN** + the battery **4,333** + typecheck/lint 8/8 + every CLI incl.
> depcruise 0 violations/3,628 modules — the W-298 five catches each repaired
> + re-proven in the same increment. **THE v3.1 LINE: the first third
> delivered — PHASE-067 (IFRS Advanced Compliance II) next-eligible, awaiting
> the owner's dispatch, never auto-started** — the canonical record:
> [../implementation/phases/reports/PHASE-066-COMPLETION.md](../implementation/phases/reports/PHASE-066-COMPLETION.md).

> **PHASE-065 (2026-12-18) — Growth Platform & Customer Success — COMPLETE**
> (Blueprint v3.0 wave 4 / CR-35 — the sixth and final Wave-4 pillar, the
> program's final gap family): migrations **0236–0248** (schema_version
> **248** — the thirteen-slot growth tail: the FOUR foundation slots
> 0236–0239 [the ELEVEN RLS-monopolized growth tables + the data-only
> grants block — the SIX platform keys + the TWO all-plans flags,
> zero-drift from the first increment] + the referral 0240 + the partner
> 0241 + the brand 0242 + the revenue/adoption folds 0243/0244 + the
> campaigns 0245 + the public surfaces 0246/0247 + the referral-console
> register 0248 — the catalog 493 → **504**). **The growth loop
> end-to-end**: the **referral engine** (the code → signup → credit →
> invoice loop through the EXISTING billing settle seam — `paidVia
> 'reward_credit'`, the price tables untouched) · the **partner program
> + the reseller portal** (margins + attributed tenants + commission
> STATEMENTS never payouts — the consent teeth: no tenant business data
> without recorded consent; the token-login portal over the 060
> precedent — PUBLIC_ROUTES 34 → 39, the D-17 FIVE complete) · the
> **privacy-scrubbed telemetry + the health scoring** (the
> closed-vocabulary usage_events with NO payload column + the opt-out
> floor + the throttle; the three-axis health register — advisory
> only, never a subscription mutation) · the **revenue + adoption
> dashboards** (the FOUR platform-plane contracts — the registry 160 →
> **164**, the window 63 → **65**) · the **in-app campaigns + tips**
> (the 062 substrate + the 041 outbox only; SESSION_ROUTES 73 → 74) ·
> the **trust center + the legal library + the public changelog + the
> voting board** (the public commitment planes — placeholder-honest
> badges, no unevidenced claim) · the **self-serve conversion** (the
> trial T-7/T-3/T-1/T+0 nudges + the /checkout extension + the
> sandbox→paid wizard over the EXISTING provisioning seam) + the
> **referrals console** — the **D-12 nav closure** (NAV_ITEMS 203 →
> **209**, the groups 18, NAVIGATION_MODEL §1.23). The W-282 full gates
> at the 504 head: the chain 248 from zero ×2 + typecheck/lint 8/8 +
> every CLI incl. depcruise 0/3,554 + the three boundary negatives —
> the W-282 five catches each repaired + re-proven in the same
> increment. The final constants: the drift **483 = 483** ·
> ROUTE_PERMISSIONS **1,822** + SESSION_ROUTES 74 + PUBLIC_ROUTES 39 ·
> i18n **11,778 = 11,778** + mobile **371** (the growth family
> platform-plane/online — CR-36 g N/A-recorded, row #46) · the report
> registry **164** (the window 65) · the battery **4,091** · the DB
> sweep **6,614/6,614** GREEN at the final head. **THE PROGRAM LINE:
> Blueprint v3.0 complete 31/31 — every phase 035…065 delivered, the
> stages 12–15 closed** — the canonical record:
> [../implementation/phases/reports/PHASE-065-COMPLETION.md](../implementation/phases/reports/PHASE-065-COMPLETION.md).

> **PHASE-064 (2026-12-18) — AI Copilot & Intelligent Automation — COMPLETE**
> (Blueprint v3.0 wave 4 / CR-34 — the fifth Wave-4 pillar, the formal
> reversal of the documented non-goal #9): migrations **0233–0235**
> (schema_version **235** — the FOUR-table core 0233 [ai_settings ·
> ai_interactions · ai_suggestions · ai_cost_ledgers, all RLS-monopolized
> with the OA-06 EXPLAIN budgets] + the data-only grants 0234 [the FIVE
> permission keys + the THREE underscore feature flags, owner 5 /
> accountant 3 / the other templates none] + the data-only outbox
> source-type extension 0235 [the cost-cap operator notice's seam — the
> honest D-01 re-bind disclosed at its claim site]) — **INV-045 (the AI
> guardrail invariants) landed ATOMIC with its W-250 writer**: no AI
> subsystem holds posting authority; human confirmation mandatory under
> the confirming user's identity; every call permission-scoped and
> recorded; every call cost-accounted with the tenant-cap hard stop; the
> opt-in DEFAULT OFF on every plan. **The model-adapter port** (the
> scripted + http-openai providers, config as data, the no-training
> contract clause, the two-provider golden proof) beneath the
> **Arabic-first copilot** (the whitelisted READ tools with per-call
> permission re-checks + source links + the typed refusal), the **OCR
> pipeline + review board** (per-field confidence → the AP DRAFT through
> the EXISTING service, never auto-posted), the **invoice-by-email
> intake** (the signature-verified PUBLIC webhook — PUBLIC_ROUTES' one
> widening 33 → 34), the **deterministic suggesters** (GL classification ·
> bank-match · seasonality-aware reorder · cash-flow prediction · anomaly
> detection feeding the 058 queue — the recorded accept/reject ledger the
> learning loop, never silent weights), **narration + voice** (the labeled
> «سرد مولَّد» narration; the quick-form fill with mandatory confirmation —
> the transcript IS the record), the **three admin boards** (suggestions ·
> settings · audit — NAV_ITEMS 198 → 203, the EIGHTEENTH group), and the
> **ai.activity-report** (the registry 159 → 160, the window 62 → 63). The
> W-264 full gates at the 493 head: the chain 235 from zero ×2 + the DB
> sweep **6,482/6,482** + the battery **3,867** + typecheck/lint 8/8 +
> every CLI incl. depcruise 0/3,449 + the three boundary negatives + the
> INV-045 teeth re-proven — the W-264 seven honest disclosures each
> repaired + re-proven in the same increment. The live-provider
> configuration is the owner's own operational act; the mobile clients
> untouched (the AI family online-only — CR-36 g N/A-recorded, row #45).

> **PHASE-063 (2026-12-15) — Gulf & Arabic Differentiators — COMPLETE**
> (Blueprint v3.0 wave 4 / CR-33 — the fourth Wave-4 pillar): migrations
> **0229–0232** (schema_version 232 — the THREE schema slots 0229–0231 +
> the **0232 data-only key-shape fix** (the F1/0006 underscore law — the
> hyphenated prayer-hints sub-flag corrected, eleven pin-sites moved
> together, disclosed at its claim site)) — the FIVE tenant-scoped tables:
> `season_packs` (the four kinds with the frozen lifecycle
> draft→active→archived, the Gregorian windows DERIVED from the Umm al-Qura
> service — never fabricated season data) + `season_demand_profiles` (the
> (pack,item) natural key, the uplift/factor fields feeding the 043 reorder
> suggestions through the EXISTING MRP demand hooks — the in-place lift,
> never a second demand row) + the Islamic-finance trio
> `islamic_finance_products`/`islamic_finance_contracts`/
> `islamic_finance_installments` (the murabaha/tawarruq structures: cost +
> fixed-markup receivable, the installment schedule Decimal-exact with the
> remainder on the last — Σ shares = cost + markup to the cent; **the
> posting act through the STANDING PostingService — zero interest by
> construction, the deferred markup recognized ONCE never re-valued
> (G-79); the SoD creator ≠ poster (localization.islamic-finance.post)**);
> the ONE extended: `user_ui_preferences` (the calendar column — the D-02
> honest re-bind: the phase doc's 062-cited preference was never
> delivered; 062 stored the numerals flag only). The delivered planes: **the
> Umm al-Qura Hijri service** (the tabular data shipped as data 1340–1500
> AH · 57,053 days with the fully-disclosed machine-checked construction
> provenance + the REQUIRES_VERIFICATION edge markers on every month
> boundary with the official source + the outside-range typed refusals —
> the service NEVER extrapolates; the full-range round-trip 18/18) + the
> **dual-calendar rendering everywhere** (the per-user preference on the
> sampled list/document/report/timeline surfaces + the byte-identical
> client mirror + the Hijri-aware period filters as the thin mapper onto
> the EXISTING Gregorian fiscal periods + the PP-09 closing labels) + the
> **prayer-time hints** (the pure computed service on the published
> NOAA/USNO formulas, D-11 hints-only with the drain proof — nothing ever
> blocked or automated, the flag fail-closed) + **the Tafqeet platform on
> every money surface** (the versioned pure Arabic money-to-words service
> with the NINE-currency grammatical unit map, the golden set 309 rows
> machine-matched against the independent Python derivation, **the
> native-reviewer sign-off record honestly PENDING — the owner's own
> act, the legal cheque line renders nothing until it flips**; the
> narration on the invoice/cheque/reports/receipts/payslip prints + the
> 062 designer's movable tafqeet block + the on-screen seam + the POS
> client mirror + the tenant off-switch) + the **season packs** (the
> budget materialization through the EXISTING budgeting planes + the
> shift apply through the EXISTING 045 roster engine) + the
> **season-comparison report** + the **murabaha/tawarruq authoring
> surfaces** (the board + the contract card with the SCHEDULE/STRUCTURES
> tabs + the SoD action gating + **the Sharia-board disclaimer on every
> surface — a factual product statement, never a fabricated fatwa**) +
> **the JoFotara stub under the ZATCA GATE discipline** (the typed UBL
> draft shapes + the counter chain + the QR over the 037 substrate; every
> clearance-shaped surface FAILS CLOSED with the typed
> REQUIRES_VERIFICATION error naming the four unmet gates; zero
> tables/credentials/live calls — the verification lift owner-driven) +
> **the Yemen worksheets** (sales-tax + Zakat al-Mal under the D-09
> rate-label law — every rate + the nisab a REQUIRED caller param with no
> default) + **the GCC readiness matrix** (BH/KW/OM/QA staged reuse plan,
> zero fabricated dates) + the OM/BH VAT worksheet depth + **the
> Arabic-Indic numerals completion (OA-01 closed)** (the one pure display
> formatter, the fourteen surfaces, the exports' ASCII law, the per-font
> digit-shape verification run). The FIVE feature flags
> (`localization.hijri` (+ the prayer_hints sub-flag) · `localization.tafqeet`
> · `localization.seasons` · `localization.islamic_finance` ·
> `localization.jofotara` — ALL BUSINESS+ENTERPRISE, STARTER the declared
> neutral zero); permissions 467 → 472 (the FIVE localization keys,
> zero-drift; owner 5 / accountant 2 / sales 0); ROUTE_PERMISSIONS
> 1,742 → 1,769 (the W-242 tsx recount — the reconciled authority) +
> SESSION_ROUTES 73 + PUBLIC_ROUTES 33 unchanged; NAV_ITEMS 195 → 198
> (+3: the seasons + islamic-finance + JoFotara rows; the groups 17
> unchanged); the report registry 156 → 159 (the window 62 — the three
> localization contracts); i18n 10,818 → 11,104 = 11,104 (+286) + mobile
> 371 standing; ENTITY_CATALOG 484 → 489; the DB sweep **6,257 GREEN**
> (the 36 chunk parts — the six new parts e3–e8: the localization
> foundation 18 · season packs 13 · season comparison 5 · Islamic
> finance 8 · the G-79 golden 5 · the Yemen worksheets 6); the unit
> battery 3,394 → 3,725 (api 1,792 · web 1,069 · contracts 70); the
> honest records: **the W-244 two catches — the 0231 hyphenated sub-flag
> key (the F1/0006 key-shape floor: 140 constraint occurrences, EIGHT
> deterministic RED chunks, every entitlement materialization broken —
> the 0232 data-only fix with the eleven pin-sites moved together + the
> post-fix second full sweep 6,257/6,257) + the W-236 no-circular
> depcruise cycle (no 061–063 window re-ran the gate until W-244 — the
> season-status leaf extraction)** + the Tafqeet PENDING sign-off + the
> W-241 re-authoring disclosure (the environment deleted the prior
> uncommitted authoring; the remote never carried it) + the agent-expiry
> class (every gate re-run; no number from a dead dispatch) + the
> W-231 leap-rule catch + the soak transient-peak adjudication with the
> forward margin note. Next: PHASE-064 — evidence:
> [../implementation/phases/reports/PHASE-063-COMPLETION.md](../implementation/phases/reports/PHASE-063-COMPLETION.md).

> **PHASE-062 (2026-12-13…15) — UX Excellence & Document Design — COMPLETE**
> (Blueprint v3.0 wave 4 / CR-32 — the third Wave-4 pillar): migrations
> **0220–0228** (schema_version 228 — the EIGHT schema slots + the 0228
> data-only grants block with the EIGHT keys + FOUR flags, the grants
> ALWAYS last) — the TWELVE tenant-scoped tables: `tenant_branding` (the
> white-label studio's register — logo/colors/login config, plan-gated
> behind `platform.theming.branding`) + `user_ui_preferences` (one row per
> user — theme light/dark/system · **numerals western/arabic-indic (stored
> here, RENDERED in 063 — OA-01)** · density · default_landing ·
> sidebar_order; the per-user RLS policy — a user reads/writes ONLY their
> own row) + `document_drafts` (the autosave local-first→server ladder) +
> `bulk_operations` (the pg-boss runs with live progress + the
> reversal-only undo) + `record_comments` (the @mentions with the 041
> inbox fallback) + `print_events` (the append-only
> reprint-with-reason register) + `barcode_label_templates` (over the
> W-202 ESC/POS path) + `locale_packs` (the install-from-data plane with
> the render ladder pack → en → the key itself) +
> `onboarding_checklist_states` + `changelog_entries` (the 065
> public-feed substrate) + `problem_reports` + `sync_conflict_resolutions`
> (the append-only resolutions register over the EXISTING conflict
> records); the FOUR extended with the dated notes: `print_templates`
> (doc_type/layout/watermark/draft_stamp/barcode_qr — the existing
> pipeline EXTENDED) · `notifications` (the realtime delivery columns) ·
> `report_views` (columns/sort/is_default — the 057 table) ·
> `file_objects` (folder + supersedes). The delivered planes: dark mode
> (the html.dark instant switch + prints-always-light + the density
> toggle + the token-contrast AA blocking gate) · the white-label studio
> (login/chrome/print application + the accessible fallback — brand
> colors constrained to token slots) · the bulk-actions framework (the
> intersection menu + the per-row permission re-check at execution) ·
> the list framework (the column chooser with custom fields + the saved
> views + the list export + the unified server-side pagination on the
> OA-06 budgets) · the quick actions + drafts + the idempotency guard ·
> the entity cards (the related-records graph + the KPI chips) · the
> record plane (the audit-events timeline + comments + mentions + the
> unified attachments) · the accountant polish pack (zero new posting
> behavior) · the print studio (the designer + THE PAYSLIP + the
> watermarks/DRAFT stamps + batch + the reprint register + the PDF
> export + the label designer) · the ⌘K six arms (the four new,
> OA-04-audited) · the realtime channel (the session-authenticated WS +
> presence + the polling fallback + the digest + the resume) + the PWA
> shell · the guidance layer (the tours + the onboarding checklist + the
> help center + the changelog + report-a-problem + **the accessibility
> statement at docs/legal/ACCESSIBILITY_STATEMENT.md + the /legal page**)
> · the locales framework (the Urdu/French substrate examples) · the iOS
> target (the TestFlight-READY pipeline + the parity suite — the honest
> headless class) · the sync-conflict resolution surfaces + the v3.2
> trio (the calendar toggle · the maps behind the provider port · the
> Excel paste). Permissions 459 → 467 (the EIGHT keys, zero-drift); the
> FOUR flags (ux.excellence_suite · ux.print_studio ·
> platform.theming.branding · platform.theming.locales — ALL
> BUSINESS+ENTERPRISE, STARTER the declared neutral zero; dark mode and
> the core UX planes ride NO flag — the accessibility floor); ROUTE
> permissions 1,719 → 1,742 + SESSION_ROUTES 42 → 73 + PUBLIC_ROUTES 32
> → 33 (the docs-wave tsx recount); NAV_ITEMS 191 → 195 (the groups 17
> unchanged — settings.branding · settings.printing · home.whats-new +
> home.help); the report registry 156 UNCHANGED (the window 61 — zero
> new contracts); i18n 10,378 → 10,818 = 10,818 (+440) + mobile 371
> standing; ENTITY_CATALOG 472 → 484; the DB suite 446 → 447
> file-entries · 6,304 GREEN (the e2-ux-foundation chunk 21 — U1–U8 +
> the OA-06 budgets P1–P5); the unit battery 3,035 → 3,394; the honest
> records: **the W-216 RecordPlaneController DI regression the deepest of
> the phase — caught + fixed at the W-226 first DB window (15 parts RED;
> the explicit @Inject + the WsAdapter mounts across 36 __db__ specs; it
> slipped through the no-DB-window waves W-209…W-224)** + the
> api-key-lifecycle 459 → 467 pin reconciliation (the site's fifth lag) +
> the route-count narrative drift reconciled at the docs wave + the
> container-reset recovery + the W-225 ESLint-negative deferral closed
> at W-226. Next: PHASE-063 — evidence:
> [../implementation/phases/reports/PHASE-062-COMPLETION.md](../implementation/phases/reports/PHASE-062-COMPLETION.md).

> **PHASE-061 (2026-12-12…13) — POS & Retail Depth — COMPLETE**
> (Blueprint v3.0 wave 4 / CR-31 — the second Wave-4 pillar): migrations
> **0212–0219** (schema_version 219) — the SEVEN tenant-scoped tables:
> `loyalty_programs` (the PER_AMOUNT/PER_ITEM whole-point earn rules, the
> tier ladder, the expiry policy, the valuation rate) +
> `loyalty_accounts` (exactly-one-ACTIVE per (tenant, partner, program),
> the tier + outstanding DERIVED never stored) + the append-only
> `loyalty_transactions` ledger (EARN/REDEEM/EXPIRE/ADJUST with the
> source-document links + the balance_after stamps — **G-77's own
> substrate: earned = redeemed + expired + outstanding per account at
> every sweep, the GL shadow at the documented rate**); `gift_cards` (the
> balance >= 0 CHECK — **INV-044's floor of last resort**) +
> `gift_card_transactions` (ISSUE/TOP_UP/REDEEM/EXPIRE/VOID/REVERSAL —
> the redemption bounded by the remaining balance on THREE floors incl.
> **the offline over-spend AUTO-REVERSAL**: the receipt stands, the
> bounded REDEEM, the companion journal flips the excess back out —
> **G-78**: the liability GL = Σ outstanding balances at each close, the
> breakage at expiry, the CLOSE_PLAN checklist entry); `pos_api_tokens`
> (the 055 scoped-token precedent — the hash the only stored form, the
> rotation pairs, the revoke-as-UPDATE) + `pos_hardware_profiles` (the
> per-station device register PRINTER/DRAWER/DISPLAY/SCALE/LABEL over
> WEBUSB/WEBSERIAL/BRIDGE, the partial-unique soft-active law). The
> e-receipts ride the checkout toggle + the 041 OutboxService seam (the
> outbox row IS the dispatch record); the external POS API rides the
> token plane (the presented token IS the credential — never a staff
> session, the INV-013 replay); the cashier hardware layer ships the
> web-local ESC/POS builders + the WebUSB/WebSerial transports + the
> bridge fallback + the drawer kick + the display line + the settings
> panel with the test actions (the physical acks the owner's on-site
> checklist — the honest class) + the label printer path (the 062
> handoff); the scale integration closes the grocery weigh flow
> end-to-end (the EAN-13 prefix rules + the pure parse + the honest
> price-embedded convention). The SEVENTEENTH nav group `pos`
> (NAV_ITEMS 188 → 191, groups 16 → 17) with the loyalty + gift-card +
> hardware consoles; the tender union extends +GIFT_CARD +LOYALTY (the
> G-02 split, additive); permissions 454 → 459 (the FIVE pos keys,
> zero-drift); the flag `pos.retail_suite` (the 0219 retail-manifest
> enablement — STARTER keeps the declared neutral zero); the report
> registry 154 → 156 (pos.loyalty-activity + pos.gift-card-liability —
> both with their golden ties as block-on-fail assertions); i18n
> 10,208 → 10,378 = 10,378 (+170) + mobile 371 standing; ENTITY_CATALOG
> 465 → 472; the DB suite 431 → 446 file-entries · 6,211 GREEN (the
> e1-pos-retail chunk + the TWENTIETH isolate); the unit battery 2,942 →
> 3,035; the honest records: the four in-flight migration slots each
> disclosed at its header, the 4910 marker collision self-caught (→
> 4930), the W-196 swallowed-rollback class, the W-202 full-unique
> soft-active contradiction self-caught, the W-203 shell merge repair,
> the W-204 sync-handler tender drop (the deepest — caught by the
> end-to-end device-path fixture, repaired verbatim), the W-205 trio.
> Next: PHASE-062 — evidence:
> [../implementation/phases/reports/PHASE-061-COMPLETION.md](../implementation/phases/reports/PHASE-061-COMPLETION.md).

> **PHASE-060 (2026-12-12) — Sales & CRM Depth — COMPLETE**
> (Blueprint v3.0 wave 4 / CR-30 — the Wave-4 opener): migrations **0201–0211**
> (schema_version 211) — the per-tenant pipeline stages
> (`sales_pipeline_stages` — ordered positions, the OPEN|WON|LOST
> classification, the probability defaults, the soft-disable, exactly ONE
> won stage) + the opportunity register (`opportunities` — the source-lead
> link, the value/currency, the probability override — **INV-043's
> resolution rule: null = the stage default**; the audited transitions
> through the append-only audit_events substrate; **INV-043's ONE shared
> derivation** across board/list/forecast/KPI/report); the campaigns family
> (`campaigns` + `campaign_members` (the LEAD|PARTNER attribution, the
> NULLS NOT DISTINCT natural key) + `campaign_costs` — the memo register,
> the accrual NOT auto-posted, the honest boundary — with the D-04 ROI
> window (the member's POSTED invoices inside [starts_on, ends_on + 30
> days] + the division guard)); the targets + territories
> (`sales_targets` — REP|TEAM|TERRITORY × period with the vs-actual
> **through the 057 dataset law** (executeDatasetQuery — never raw SQL at
> the surface; the D-05 EMAIL-bridge reconciliation + the honest N/A
> lanes) + `territories`/`territory_assignments` — the geographic tree with
> THE OVERLAP LAW + the at-a-date resolution); the volume rebates
> (`rebate_agreements` — append-only versions + `rebate_accruals` —
> **G-75**: the period close posts the accrual matching the progress scale
> exactly; the settlement through the EXISTING credit-note plane; the
> 2195/5255 purpose pair); **the resolution precedence engine**
> (`price_agreements` — the exactly-one customer axis, the quantity bounds,
> the priority, the channel axis; `price_list_rules` — the FORMULA level at
> the live moving-average cost with **the preview-parity law**;
> `sales_channels` — the governed registry with **the migration-off-free-
> text law** (new documents bind by id, historical text kept verbatim); the
> ladder: agreement > channel price > formula > the BR-003 chain > base,
> with **the trace breadcrumb frozen on every priced line**); the delivery
> scheduling (the scheduled_date/window fields surfaced end-to-end + the
> fulfillment-planning lane + the honest 056 fallback); the drop-ship
> chain (`drop_ship_links` — **G-76**: the COGS recognized at supplier
> ship-confirm with the three-distinct-timestamps proof + the 2196 transit
> marker); the forecasting (`sales_forecasts` — the append-only per-period
> snapshots + the trailing-closed-months baseline + the `sales_pipeline`
> governed dataset); **the customer portal on its OWN shell**
> (`portal_accounts` — the contact-scoped sealed-token login (the P-05/038
> precedent, SHA-256+salt at rest) + the 12h stateless HMAC session —
> NEVER a staff session, never identity-inheritance; the partner-scoped
> statement/invoice/payment-link views; the dispute through the 059
> pipeline with the honeypot + the 5/hour budget); and the credit scoring
> (`partner_credit_scores` — the three-factor engine 40/30/30 (Decimal
> end-to-end per ADR-0009), the A/B/C/D classes mapped to the 0057 columns,
> the triggers through the crm_tasks substrate, the class flip through the
> 039 review path — **the complements-never-duplicates law vs the dunning
> ladder**). The web planes: the NINE consoles (opportunities · campaigns ·
> targets · territories · forecasts · agreements · channels · rules ·
> credit) + the portal shell — **NAV_ITEMS 188 (16 groups)**; the report
> registry **154** (the window 60: `sales.rebate-accruals` +
> `sales.pipeline-forecast` + the D-17 quartet reconciliation recorded in
> the completion report §5); **ReportingCoreModule extracted** (the W-189
> structural fix — the run/export engine moved DOWN, the depcruise
> no-circular law honored). The final standing constants: the chain **211**
> · the catalog **465** · the drift **454 = 454** · ROUTE_PERMISSIONS
> **1,693** + SESSION_ROUTES **42** + PUBLIC_ROUTES **31** · the report
> registry **154** · i18n **10,208 = 10,208** + mobile **371** · the unit
> battery **2,942** · the DB suite **431 files · 6,101 GREEN** · implemented
> **G 76 · INV 43 · BR 108** — G-75…G-76 + INV-043 discharged (each ATOMIC
> with its writer wave per the D-20 law); BR-003/BR-001 extended with the
> dated notes, never new ids.

What actually exists in this repository right now. Paired with
[../planning/IMPLEMENTATION_STATUS.md](../planning/IMPLEMENTATION_STATUS.md) (phase
table) and [NEXT_ACTION.md](NEXT_ACTION.md).

> **PHASE-059 (2026-12-11) — Platform Operations & Trust — COMPLETE**
> (Blueprint v3.0 wave 3 / CR-29 — the Stage-14 "enterprise" gate's closing
> phase, **CR-38's four pillars delivered**: the API platform 055 + BI 057 +
> SSO 058 + operations 059): migrations **0192–0200** (schema_version 200) —
> the per-tenant backup/export registers (`tenant_backup_jobs`,
> `tenant_export_jobs`) with the recorded restore drills + the end-to-end
> timings (H-19 on recorded evidence); the export bundle + the fresh-tenant
> reconstruction drill (TB-32); the platform-scoped trust registers
> (`support_tickets` + the append-only `support_ticket_messages`,
> `status_components`, `status_incidents`, `kb_articles` — the platform-GUC
> RLS model) backing the public bilingual surfaces (`/{locale}/status` —
> uptime + incidents + the SLA publication; `/{locale}/support` — the
> rate-limited/challenged ticket portal + threading; `/{locale}/kb` — the
> review-ladder knowledge base); the ops registers (`tenant_quotas` — the
> four canon axes + the BLOCK|WARN overage policy with the three enforcement
> seams + the 80/90% warning ladder + the clear `quota_exceeded` errors;
> `archival_jobs` — the policy jobs + the cold-storage export, never deleting
> journal-bearing rows; `finops_cost_records` — the cost ingestion + the
> per-tenant/module allocation views through the analytics dataset law); the
> Redis cache layer (the CachePort + the ioredis driver + the in-process
> fallback + the kill-switch + the posting-event invalidation; pg-boss never
> fronted); the jobs console (the pg-boss API surface only, every action
> audited); the secrets adapter (the boot-time `secretref://` resolution —
> env/file/vault/awssm, env + file proven both modes, the rotation executed
> once as evidence); the sandbox auto-expiry over the 0060 plane; the
> system-health panel (the ONE derived SESSION_ROUTES read — no cross-tenant
> leakage, the attack tests prove it); the CI/CD deployment gates + the Helm
> optionality (charts + runbooks, NOT a mandate — docker-compose stays the
> reference) + the SDAIA residency note; the OTel OTLP completion (traces +
> metrics + the Grafana-compatible definition files); **the edge security**
> (the HSTS preload-ready header completion on every origin + the
> per-tenant session-plane IP allowlist `tenant_ip_allowlists` — the
> exact-literal gate, the 403 BEFORE any tenant budget draws, the
> `tenancy.ip_allowlist.manage` key 441 → 442); and **the load-test closure**
> (the k6 catalog at `k6/` — all eight PERFORMANCE_TEST_PLAN §2 rows + the
> §10 closure record binding the hosted-tier obligations; PL-18 closed on
> evidence). The final standing constants: the chain **200** · the catalog
> **448** · the drift **442 = 442** · ROUTE_PERMISSIONS **1,607** +
> SESSION_ROUTES **42** + PUBLIC_ROUTES **30** · NAV_ITEMS **179** · the
> report registry **152** (the window 59) · i18n **9,865 = 9,865** + mobile
> **371** · the unit battery **2,916** · the DB suite **418 files · 5,906
> GREEN** · implemented **G 74 · INV 42 · BR 108** — unchanged, the 059
> reservation law held (G-75…G-76 + INV-043 stay PHASE-060's).

> **PHASE-038 (2026-11-10) — Procurement Sourcing & Supplier Collaboration — COMPLETE**
> (Blueprint v3.0 wave 1 / CR-08 — the audit's H-11 verdict resolved: the negotiation
> loop in front of the purchase order now exists): migrations `0051`–`0054`
> (schema_version 54) — thirteen RLS'd tenant tables with composite tenant FKs and
> stamp-shape CHECKs: the RFQ round (`rfqs`/`rfq_lines`, OPEN or INVITED, `rfq_no`
> reserved at ISSUE), supplier quotes (`supplier_quotes`/`supplier_quotes_lines`, one
> per supplier per RFQ, re-submit replaces lines while open), the frozen award matrix
> (`quote_comparisons` — written once at prepare, never recomputed; the
> one-live-comparison unique is the BR-063 DB floor), blanket agreements
> (`blanket_orders`/`blanket_releases` — the transactional `released_amount`
> accumulator; releases generate the executable PO in-transaction; the additive
> NULLABLE `purchase_orders.contract_id` links crm.service_contracts), the
> collaboration cluster (`supplier_ratings`, `approved_supplier_items`,
> `supplier_advances`, `early_payment_discount_terms`) and CAPEX + tenders
> (`capex_requests` with the 028 budget guard advisory/enforced + the persisted
> evaluation snapshot, `tender_intakes` — intake records only, the honesty
> discipline). Two NEW journal goldens continue the numbering: **G-33** (supplier
> advance disbursement + application — the tenant-mapped
> `purchasing.supplier_advance_control_account`, fail-closed when unmapped; BASE at
> rate 1 with the treasury movement through the treasury store API INV-019 exact; the
> apply leg nets the supplier's subledger at supplier level) and **G-34**
> (early-payment discount capture — once per invoice, only while the APPROVED terms'
> window holds and the treasury payment is POSTED, allocated, ≥ net-after-discount).
> The supplier-portal skeleton (P-05): ONE public endpoint
> (`POST /api/v1/portal/rfqs/:rfqId/quotes` in PUBLIC_ROUTES) — the scoped token IS
> the credential (sha256 hashes at rest, plaintext shown once), the read-only SECURITY
> DEFINER `erp.portal_resolve_rfq_token` resolves (rfq, token-hash) → (tenant,
> supplier, expiry) BEFORE any tenant GUC exists, and the service re-validates the
> same invite under RLS; audited + rate-limited. BR-062 (the 3-bid rule as tenant
> policy: ENFORCED typed rejection / ADVISORY one inbox note + audit / OFF default)
> and BR-063 (one award per round; awarding closes the RFQ) enforced in the award
> service with traceability through `quote_comparisons.generated_docs` + PO line
> notes. Scorecards fold delivery 40 / quality 40 / price 20 over a rolling window
> from LIVE documents (`purchasing.scorecard-sweep` pg-boss queue); the
> approved-vendor list gates pricing suggestions per
> `purchasing.approved_vendor_list.mode` (OFF/FLAG/BLOCK). Matching gains the
> `purchasing.match.tolerance_bands` refinement (flat keys stay default). Web: the
> four sourcing screens (`/purchasing/rfq` with the comparison/award matrix,
> `/purchasing/blanket-orders`, `/purchasing/supplier-scorecards`,
> `/purchasing/capex-requests`) + NAV_ITEMS §1.4 + command-palette entries (OA-04).
> Reports +2 (`purchasing.rfq-award-matrix`, `purchasing.supplier-scorecard` —
> registry 86 → 88, the RunService single-flight coalescing repair recorded);
> permissions 249 → 256 (seven sourcing keys, 0051 §9); feature keys +5 (business +
> enterprise); i18n 4,699=4,699 (+163); ENTITY_CATALOG 204 → 217; isolation registry
> +13 tables (A1–A10); docs wave (BR-062/063 · G-33/G-34 + JOURNAL_RULES note 11 ·
> DATA_DICTIONARY §17 · ENTITY_CATALOG 217 · FEATURE_CATALOG +5 · REPORT_CATALOG +2 ·
> NAVIGATION_MODEL §1.4). Five recorded gate repairs + one environmental item; DB
> full suite 2,555/2,555 green (176 files); typecheck/lint/build 8/8. Next:
> PHASE-039 — evidence:
> [../implementation/phases/reports/PHASE-038-COMPLETION.md](../implementation/phases/reports/PHASE-038-COMPLETION.md).

> **PHASE-037 (2026-11-10) — ZATCA Phase-1 & QR Compliance — COMPLETE** (Blueprint
> v3.0 wave 1 / CR-07 — the audit's H-01 verdict resolved: Phase-1 is pure
> mathematical encoding, zero external APIs): migration `0050` — the seven additive
> NULLABLE sales_invoices chain columns (zatca_device_id / icv /
> previous_invoice_hash / invoice_hash / invoice_hash_version / qr_payload /
> classification) with the stamp-shape all-or-nothing CHECK + the partial UNIQUE
> (tenant, device, icv) INV-027 floor, and the RLS'd `zatca_devices` registry (the
> NOT_REGISTERED Phase-2 placeholder — BR-061 — and the icv_counter chain anchor);
> the pure-computation core (TLV encoder with byte-pinned vectors, the
> `invoice-hash-v1` chain with the genesis PIH, the QR PNG/SVG renderer); the
> post-transaction stamping (ICV mint under a row lock, PIH = predecessor hash)
> + the verification walk (re-derive + fail-closed typed pack) + the backfill
> (issuance order, dry-run first, idempotent, the negative ledger proof) + the
> daily pg-boss sweep; BR-060 fail-closed (enrollment = the device registry; an
> enrolled KSA-VAT tenant cannot issue/print a simplified invoice without a QR
> payload); the adapter evolved to the honest `ZatcaGenerationAdapter`
> (GENERATED/FAILED only; submit = typed PHASE-2 NOT_IMPLEMENTED, GATE-1..4
> preserved); H-02 closed — the print templates v2 render the QR as a real
> scannable image (Chromium-decoded to the exact stored payload); the
> `tax.e-invoicing-log` report v2 (ICV/PIH/QR columns + the device filter); the
> sync projection rides the chain fields additively (CR-36 g); the
> `/settings/tax/zatca-devices` screen; permissions 248 → 249; i18n
> 4,536=4,536 (+89); ENTITY_CATALOG 203 → 204; the GCC readiness matrix started
> (DF-54) + the GATE-1..4 discipline record; four recorded gate repairs + one
> environmental item (crm task-sweep mail race). Next: PHASE-038 — evidence:
> [../implementation/phases/reports/PHASE-037-COMPLETION.md](../implementation/phases/reports/PHASE-037-COMPLETION.md).

> **PHASE-036 (2026-11-10) — Extensibility Core — Custom Fields — COMPLETE** (Blueprint
> v3.0 wave 1 / CR-06 — the audit's single most important functional gap, FD-18/FD-19/
> FD-20): migration `0049` — five RLS'd tables (custom_field_definitions + the TYPED
> value store custom_field_values with the num_nonnulls=1 law + the picklist pair +
> form_layouts with the two partial uniques); the code-owned entity registry
> (ADR-0019's additive rule) over the six first-wave entities (partners, items, sales
> invoices, purchase orders, employees, projects); the ONE reusable value guard
> injected into all six entities' create/update/read paths (validate-before-insert,
> typed 400 packs, full-replace); the `/settings/custom-fields` manager (definitions +
> picklist editor + form designer with role overrides, BR-059) + the shared
> CustomFieldSurface on the six forms + dynamic partner-list columns; BR-057/058/059;
> permissions 245 → 248 (the three §3.8 keys); platform.custom_fields →
> business+enterprise (starter excluded); sync feeds carry the additive
> `customFields` payload on items/partners/sales_invoices pulls; i18n 4,447=4,447
> (+157); ENTITY_CATALOG 198 → 203 domain rows; isolation registry +5 (A-suite +30);
> two recorded 034-tree gate repairs (the reporting boot rule's missing
> consolidation.reports.view; the 0041 consolidation account/purpose pins) + one
> environmental item (report-hammer, this hardware's 15s concurrent-lane budget).
> Next: PHASE-037 — evidence:
> [../implementation/phases/reports/PHASE-036-COMPLETION.md](../implementation/phases/reports/PHASE-036-COMPLETION.md).

## Repository contents

- **Documentation blueprint v2.0 — COMPLETE** (v1.1 consolidated baseline + platform depth
  & breadth expansion per [../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md)): 265
  Markdown documents under `docs/` covering vision, product
  requirements, scope, glossary (EN↔AR), architecture (system overview, 19 ADRs (ADR-0019 — the custom-fields typed value store at 036),
  module boundaries, dependency rules, data flows, security, multi-tenancy, deployment,
  observability), planning (34-phase roadmap, dependency graph, acceptance criteria,
  status, release strategy, risk register), database (conventions, entity catalog, data
  dictionary, relationships, constraints/indexes, tenant isolation, migration strategy,
  backup/recovery, ERDs, table specs, seeds), product (personas, journeys, workflows,
  BR-001…059 business rules (the 036 extensibility trio BR-057/058/059),
  industry/feature catalogs — 22 modules, 173 feature keys (131 v1.1 + 38 v2.0 +
  platform.custom_fields at 036) — subscriptions & entitlements,
  configuration engine), accounting (principles, bilingual CoA, posting engine,
  document lifecycle, journal rules with golden postings G-01…G-32, AR/AP, inventory
  accounting, period closing,
  reconciliation, invariants INV-001…026), industries (framework + capability matrix +
  13 template manifests (8 v1.1 + 5 v2.0 commercial shells) + workflows + report
  catalog), localization (architecture,
  RTL/LTR, currency/precision, country packs for SA/AE/BH/KW/OM/QA/YE/EG/JO/IQ with
  compliance matrices + official-sources registry, tax engine, e-invoicing
  architecture), api (conventions, authentication, error model, idempotency,
  versioning, OpenAPI strategy, integrations catalog), ui (principles, tokens, design
  system, 49-component catalog, 12 page archetypes, navigation (10 groups), RTL rules,
  accessibility, motion, visual testing), reporting (architecture, report contract,
  catalog with 67 core + v2.0 reports plus the per-phase industry sets (13 shipped
  industry contracts across 015–018; registry 86 (66 at PHASE-018; 80 at 034; 85
  pre-035; +1 tax.e-invoicing-log at 035)), financial statement rules, printing/export,
  reconciliation), offline (architecture, local DB, sync protocol, conflict
  resolution, idempotency, device security, capabilities matrix, failure recovery),
  security (threat model, authorization matrix, data protection, secrets, security
  test plan, incident response), testing (strategy, accounting tests with golden
  datasets, tenant isolation tests, sync chaos suite, regression, performance),
  operations (dev setup, environments, CI/CD, deployment, backup/restore runbook,
  disaster recovery, monitoring, troubleshooting), implementation (34 phase documents
  + phase/completion/code-review templates), decisions (records for pricing, payment
  provider, costing default, ZATCA scope, Yemen scope, observability vendors, and the
  v2.0 expansion set: platform expansion, fixed assets, notes & installments,
  budgeting, payroll scope, consolidation), and this handoff set.
- **Application code: PHASE-001 … PHASE-034 (all COMPLETE — the restoration merge
  united both lineages) + PHASE-035 (Blueprint v3.0's entry phase, delivered
  2026-11-10) — **GA RELEASED
  (v1.1.0 / CalVer v1.26.11.0 — released 2026-11-06; the release tag lived on the
  pre-archive lineage, which the squash collapsed — see the Git note below)** — the MVP v1.0
  release + the industry configuration engine + Point of Sale + the
  automotive/distribution templates + Manufacturing & Production + CRM/Service
  Contracts & Projects + the Offline Synchronization Foundation + the Desktop
  Application (Tauri shell) + the Android Application (Expo/RN) + the External
  Integrations & E-Invoicing substrate + Security Hardening + the Performance/
  Reliability/GA-Readiness closing phase (the 10× local load harness T-01…T-08
  ALL PASS, the DR drills executed with timings, the SLO/error-budget substrate
  live with SLOBurn, the observability audit green, the GA checklist closed
  with the honest ledger).** The
  pnpm + Turborepo monorepo with all local gates green (re-verified 2026-11-03):
- **Post-GA v2.0 expansion on this lineage (2026-11-09) — THE 34-PHASE
  ROADMAP IS COMPLETE:** after GA, this repository's lineage shipped
  PHASE-027 (notes & installments, migration 0038 — schema_version 38) and
  the stage-10 commercial-shell templates PHASE-032 education (0039) +
  PHASE-033 agriculture (0040 — both configuration-only through the
  unmodified PHASE-015 engine), then **PHASE-034 Multi-Entity Consolidation
  (0041, the final roadmap phase — the Enterprise Depth gate): the
  `consolidation` module** (groups/membership configuration, G-32
  eliminations via the posting engine into the parent's consolidation books,
  BR-056-gated read-only runs over the audited platform-plane reader with
  ZERO cross-tenant writes, the DR-P34-FX-1 dated-FX translation decision,
  the four §10 consolidated-statement report contracts — registry 80 at 034;
  86 after PHASE-035's tax.e-invoicing-log + the catalog reconciliation) with
  the web surfaces and the unit/DB suites. The sibling phases 028–031 — once
  lost to environment resets on this lineage — were RESTORED by the post-034
  restoration merge that united both lineages: no phase 001–035 is
  NOT_STARTED; every shipped phase's
  evidence is in its completion report under
  [../implementation/phases/reports/](../implementation/phases/reports/).
  Post-completion: the maintenance/ops handoff per MASTER_ROADMAP §Handoff.
  - `apps/api` — NestJS with `GET /health/live` + `GET /health/ready` (DB +
    migration state + queue liveness); modules: `audit` (append-only, transactional
    appends inside the caller's UoW + audit.view-gated query endpoint),
    `files` (S3 adapter + signed URLs + upload constraints, tenant-prefixed keys),
    `identity` (argon2id login, rotating opaque sessions 12 h/30 min, progressive
    lockout + per-IP windows, TOTP MFA with replay rejection + hashed recovery
    codes, stateless HMAC reset tokens, single-use invitations, RBAC admission via
    `@RequirePermissions` + route registry, roles editor primitives, tenant-context
    middleware + interceptor inside the RLS UoW), `notifications` (AR/EN email
    templates, minimal SMTP client, pg-boss queue with dedupe); infra: drizzle pool
    (non-owner `erp_app`), tenant-context unit-of-work (`withTenant`, transaction-local
    GUC, ALS), pg-boss queue client (`boss` schema, WORKER_MODE), ERROR_MODEL
    exception filter + success envelopes + Idempotency-Key presence guard, pino
    logging with correlation ids + redaction, OTel api no-op wiring, and — from
    PHASE-007 — the **accounting module** (the platform's financial heart): CoA
    readiness service (tree rules V1–V6, `account_purposes` 1-active-per-purpose
    resolution, fail-closed `PURPOSE_NOT_MAPPED`), fiscal calendar (12 monthly
    periods + OPENING/CLOSING windows, OPEN→SOFT_CLOSED→LOCKED with audited
    transitions, reopen + >2-month anti-fraud alert), dated exchange rates, the
    **posting engine** (ADR-0007 pure domain package — the ONLY writer of
    `journal_entries`/`journal_lines`, validation pipeline 1–8 in order,
    verbatim error taxonomy, idempotency on `(tenant, source_type, source_id,
    operation)` INV-013/CC-01, reversal-only correction INV-014, append-only
    guards + balance + period-lock triggers INV-003/011), manual journals
    (draft→submit→approve→post, SoD creator≠approver default), recurring journals
    (pg-boss DRAFT generation, never auto-posts), approval policies (BR-034
    base-currency thresholds), GL queries (trial balance, movements + running
    balance, journal register, INV-006 drill-down), cost centers, the numbering
    service (JE-{yyyy}-{seq:6}, ADR-0006), opening-balance posting (G-16 via the
    partners subledger port — per-partner AR/AP rows from entry #1), year-end
    close (PC-05…07, idempotent + unit-reversible), and the reconciliation
    framework (RC-01…03 AR/AP) + close checklist (NOT_APPLICABLE explicit). The
    partners module exposes the sanctioned same-transaction subledger api.
    Migrations `0010_accounting_core.sql` + `0011_journal_tables.sql` ship the
    tables (all RLS'd, composite-FK'd, registry-isolated). From PHASE-008 — the
    **treasury module** (the daily cash heartbeat): cash/bank/petty account
    service (open requires a mapped GL account, 1:1 by unique constraint; close
    preserves history; balance is always derived Σ `cash_movements` — INV-019),
    receipts/payments services (DRAFT→POSTED through `PostingEngine.post`,
    official RCV-/PAY- numbers at posting INV-021, methods incl. reserved CHEQUE,
    FX rate capture), the allocation service (FIFO suggestion, partials,
    INV-016 bounds enforced under the open-item row lock CC-02, on-account
    remainders as explicit open items BR-027), realized-FX settlement
    (SettlementCore: cash at current rate · control at the ORIGINAL stored rate
    INV-008 · explicit FX_GAIN/FX_LOSS residual line with references — goldens
    both directions), petty-cash guard (BR-020 per-tx + fund caps with
    PLACEHOLDER defaults documented in the settings schema + accountant
    override with audit), transfer service (G-12 with BANK_CHARGES fee posting,
    two movements, INV-019 both sides), expense service (BR-023 categories with
    per-category approval, receipt attachment via the files module, reserved
    `tax_code_id` for PHASE-009), shift service (BR-021 float/capture/close,
    tolerance auto-post with the shift as source, supervisor id+PIN above
    tolerance), statement import (pluggable adapter registry: generic-csv with
    Arabic-header mapping + generic-xlsx; sha-256 file-hash idempotency; row
    caps), bank-rec workspace service (auto-match amount+window+reference,
    exact manual match, unmatched aging both sides, per-account period lock
    BR-022 — statement lines never become ledger entries), and the treasury
    INV-019/RC-08 reconciliation check registered into the PHASE-007 framework
    (seeded drift → BROKEN + notification + PC-04 period-lock block; the close
    checklist's cash + bank-rec items are live with explicit NOT_RUN/
    NOT_APPLICABLE states). Migration `0012_treasury.sql` ships 11 tables (all
    RLS'd, composite-FK'd, registry-isolated; `cash_movements` append-only by
    grants + guard trigger — no UPDATE/DELETE for `erp_app` at all). From
    PHASE-009 — the **tax module** (six-treatment engine, all 10 jurisdiction
    packs with REQUIRES_VERIFICATION provenance, deterministic resolver with
    frozen rate snapshots BR-033, registrations with the settings
    expand-migration, the G-11 expense VAT leg, the INV-012 append-only
    summaries, VAT return v1 with the side-by-side cross-check + ready-gating,
    the RC-06/RC-07 check in the reconciliation framework with PC-04 lock
    block, and the EInvoicingAdapter port + fake adapter with the RISK-005
    refusal). Migration `0013_tax.sql` ships 3 global reference tables (no
    RLS by design, read-only to erp_app) + 6 tenant tables
    (`tax_document_summaries` append-only). From PHASE-010 — the
    **inventory module** (where money physically sits): warehouse service
    (branch-linked, per-warehouse GL inventory-account override — the G-15
    distinct-accounts seam; activation/deactivation), item-warehouse settings
    (reorder_level/min_qty + the once-per-24h-window reorder stamp BR-019),
    the movement core — one transaction per move: stock rows +
    `PostingEngine.post` + audit (INV-018; crash-injection proven), WAC + FIFO
    valuation engines at 6-decimal internal precision (oracle property
    suites: average within [min,max], Σ layer qty = on-hand exactly), the
    opening-stock flow consuming PHASE-006 stock drafts through the OPENING
    period (G-16 stock leg with per-item layers, INV-010 green from entry
    #1), transfers DRAFT → IN_TRANSIT → POSTED (two legs at conserved value;
    journal only when the warehouses resolve distinct GL accounts — G-15 +
    the policy-none case asserted; IN_TRANSIT stock visible but never
    sellable BR-016), stock counts DRAFT → COUNTED → VARIANCE_REVIEW →
    POSTED (frozen system-qty snapshot at creation, blind mode, audited
    recount, BR-015 value-impact tolerance with supervisor override, approval
    posts G-13 loss / G-14 gain), batches/expiry with FEFO issuing (BR-017)
    and expiry write-off as shrinkage, serial/IMEI registry with the original-
    unit return binding (BR-018), soft reservations + the availability
    service (on-hand − reserved − in-transit — the PHASE-011/012 seam), the
    nightly reorder job emitting `stock.below_reorder` email digests (alert,
    never autopilot), the INV-010/RC-04/RC-05 reconciliation check registered
    into the PHASE-007 framework (movement trail vs GL per resolved account
    with zero tolerance; drift → BROKEN + notification + PC-04 lock block +
    live close-checklist item), method-lock + dated-revaluation method switch
    (INV-017 — no in-flight movements, revaluation journal, history
    immutable), and manual reason-coded receipts/issues/adjustments. Migrations
    `0014_inventory_core.sql` + `0015_inventory_tracking.sql` ship 13 tables
    (all RLS'd, composite-FK'd, registry-isolated; `stock_moves` append-only
    by grants + `trg_stock_moves_guard` — even superuser DELETE refuses;
    the 0014 template correction realigns the viewer role with matrix §3.5).
    From PHASE-011 — the **purchasing module** (the procure-to-pay chain):
    purchase requests with approval routing + SoD, purchase orders DRAFT →
    PENDING_APPROVAL (BR-010 thresholds against the approval-policies
    substrate) → APPROVED → ISSUED → CLOSED with linked revisions and BR-029
    numbering, goods receipts receiving stock through the inventory
    `planReceipt`/`applyReceipt` seam (batch capture at receipt; purchasing
    never writes stock tables) and posting the GRNI accrual G-07 with the
    BR-012 PO-less policy, the three-way match BR-009 (tolerance matrix,
    per-line outcomes + dispositions in `match_result` recorded BEFORE
    approval, the service-level no-match-no-post guard,
    `purchasing.matching.override` risky), supplier invoices (BR-011 duplicate
    block/warn, BR-033 line snapshots, G-08 posting with exact per-line
    GRNI-clearing quanta + partial proportional clearing, VAT recoverability
    per pack + registration — RECOVERABLE/EXPENSED/NOT_SUBJECT), debit notes
    as G-09 mirror corrections, payments riding the PHASE-008 treasury service
    (`purchasing.payments.*` keys; G-10 + the W-2 FX mirror INV-008) with
    audited INSERT-only re-allocation documents (BR-027 on-account both
    directions, INV-016 bounds), the AP subledger tying to `AP_CONTROL`
    exactly (RC-02 randomized + RC-03 drift → BROKEN + PC-04 lock block),
    aging buckets + supplier statements as deterministic as-of recomputations
    (RC-10 byte-identical; document currency + base totals BR-028), opening-AP
    settlement (G-16 AP side; INV-009 from entry #1), the GRNI register RC-09
    registered into the PHASE-007 framework (live close-checklist item),
    landed-cost baseline allocation (VALUE/QTY, remaining-qty constraint,
    explicit COGS-adjustment posting via the new inventory revaluation seam),
    and supplier price-list consumption with BR-003 purchase-side provenance.
    Migrations `0016_purchasing_core.sql` + `0017_purchasing_ap.sql` ship 14
    tables (all RLS'd, composite-FK'd, registry-isolated; the re-allocation
    pair is INSERT-only by grants — the audit trail cannot be rewritten).
    From PHASE-012 — the **sales module** (the quote-to-cash chain — the
    revenue surface): quotations with BR-006 validity (enforced at send +
    accept + the expiry sweep; QOT- at SENT), sales orders DRAFT →
    PENDING_APPROVAL → APPROVED → ISSUED → CLOSED with optional line-level
    soft reservations against the PHASE-010 availability service (SOR- at
    ISSUE), delivery notes issuing stock through the inventory
    `planIssue`/`applyIssue` seam and posting the COGS journal G-03 WITHOUT
    AR (DEL-; converting to revenue-only invoices with the DN issue-cost
    snapshot copied onto the invoice lines — the W-3 provenance; BR-007
    both flows first-class), sales invoices cash + credit (G-01/G-02/G-03
    W-1 exact with per-line output-VAT legs, official SAL- numbering at
    posting INV-021, BR-005 cash-autopost with the POLICY_ACTOR sentinel,
    BR-001 credit limits as a CREDIT-kind control enforced server-side at
    approval with the no-TOCTOU re-verification at post — block/warn/allow
    × limit/overdue with the 8,200 + 2,500 > 10,000 math, override via
    `sales.credit_check.override` audited; BR-003 price resolution with the
    PRICE_CHANGED staleness gate; BR-033 snapshots refusing a rate mismatch
    at post), credit notes as G-04/W-3 mirror corrections (returns
    re-entering stock at the ORIGINAL issue cost — batch preserved, serial
    binds the sold unit BR-018; BR-004 window 14d/0 with the reference
    never disabling; §3.4 explicit allocation — the invoice stays
    gross-open, the note its own subledger row), receipts riding the
    PHASE-008 treasury service (G-05 settle + G-06 the W-2 FX residual ±10
    at the INV-008 stored rate; settlement + on-account control legs split
    explicitly BR-027) with INV-016 allocation bounds + CC-02 concurrency
    and audited INSERT-only re-allocation documents (SRA-; from→to,
    to-NULL on-account, `receipts.allocated_amount` re-synced), the AR
    aging buckets + customer statements as deterministic as-of
    recomputations (RC-10 byte-identical; BR-028 currency + base; the
    INV-009 footer tie) + `verifyInv009`, RC-01/RC-03 on the PHASE-007
    framework's AR kind (20 randomized ops OK; drift → BROKEN + PC-04
    lock block), opening-AR settlement (G-16 AR side; INV-009 from entry
    #1), the `invoice.overdue` job exactly-once (audit-stamp dedupe), and
    sales-rep attribution (commissions explicitly PHASE-017 — grep-clean).
    Migrations `0018_sales_core.sql` + `0019_sales_ar.sql` ship 14 tables
    (all RLS'd, composite-FK'd, registry-isolated; the re-allocation pair
    INSERT-only by grants; `stock_moves.source_type` widened with
    delivery_note/sales_invoice/credit_note + `cash_movements.source_type`
    gains sales_invoice for the G-02 counter payment; the §6 AR index
    `(tenant_id, customer_id, due_date)`). From PHASE-013 — the **reporting
    module** (the read-side truth surface, ADR-0011): the code-defined
    contract registry — 48 contracts, the REPORT_CATALOG §1–§7 phase-013
    set — boot-validated by zod (a malformed contract, an unknown
    permission, or a financial contract missing its §11 assertion set
    fails startup — meta-tested); the executor with the inline path
    (p50 budget) and the pg-boss job path (`reporting-report-run` queue)
    where permissions are re-resolved at execution — a revoked grant
    kills a queued run FORBIDDEN_AT_RUN with zero partial artifacts (no
    TOCTOU) — and runs are idempotent per `(tenant_id, report_key,
    params_hash)` (re-runs replace their own artifacts; the stored result
    envelope is the export source of truth — you print what you saw); the
    as-of-keyed cache (60s current-TTL cap) invalidated by ledger events
    (journal.posted/period.locked on the new accounting ledger-events bus
    wired into PostingService.post + PeriodService.lock); the assertion
    engine executing the FINANCIAL_REPORT_RULES §11 minimum set at
    exact-decimal tolerance 0 (FAIL is stored on the run AND blocks
    export/print server-side with ASSERTION_FAILED — the viewer renders
    the banner, the server refuses the artifact); the financial
    statements exact per the rules (TB one-side balances + zero
    suppression, GL running balance + the INV-006 entry drill +
    gl-entry-balance, IS contra aggregation via SALES_RETURNS/
    SALES_DISCOUNTS + the COGS section + the YTD column + is-tb-tie, BS
    with the RE composition counted once (bs-current-year-once) +
    prior-year comparative re-derived, CF indirect with cf-cash-tie
    INV-019 — untagged lines display as "أخرى/Other", the documented
    limitation), the fiscal close pack as an archive-class job,
    journal-register, and cost-centers — all consolidated by construction:
    journal lines carry no branch dimension in migrations 0001–0020, so
    financial contracts declare branches "fixed-all" (FINANCIAL_REPORT_
    RULES §1 branch subsets land with a branch-dimensioned journal
    substrate); the operational contracts over module query services —
    7 NEW application services (sales-analytics, ap-analytics,
    inventory-queries, treasury-queries, partner-queries, tax-queries,
    user-queries) powering AR/AP aging + statements + allocations (the
    INV-009 ties), salesAnalytics.* (item/customer/rep revenue,
    payment-method split, pipeline conversion, branch revenue +
    sales-gl-tie), apAnalytics.* (supplier/item spend, PO status,
    matching exceptions + purchasing-gl-tie), inventory queries (on
    hand/movement/expiry/count variance/transfer log/serials/slow-moving
    + the INV-010 tie), treasury queries (daily flow, receipts/payments
    registers, petty cash, expenses, shifts, bank recon + per-account
    INV-019 ties), the both-sides VAT return + summary-by-treatment
    (INV-012 tie via TaxQueriesService), and the platform reports
    (audit-trail with the new actorId/action filters on AuditQuery,
    user-activity, report-runs, subscription-usage); and the print/export
    system — `packages/ui/print` (entry `@erp/ui/print`, sanctioned in
    the erp-ui import-path rule): 4 versioned templates (a4-document
    with tafqit amount-in-words verified per locale and per currency
    minor-unit incl. 3-dp KWD/BHD/OMR/JOD/IQD + bilingual legal footers,
    a4-report with assertion footers + freshness stamps, receipt-80,
    receipt-58 with RTL rules — Western digits LTR-isolated, physical QR
    blocks, condensed 58mm) over embedded woff2 fonts (no system fonts,
    no network in render), the Chromium render service (playwright, pool
    bound 2 via Semaphore, 60s/300s timeouts, PDF/A-2b XMP
    identification stamping via pdf-lib — Chromium cannot emit
    conformance-level PDF/A; the stamp + artifact metadata record the
    archive class honestly), XLSX via exceljs (RTL sheet views,
    values-only, typed columns), CSV UTF-8 BOM RFC4180, and artifacts
    through the files module with sha256 + 15-minute signed URLs +
    audited export issuance. Migration `0020_reporting_core.sql` ships
    `report_runs` + `print_templates` (RLS'd, registry-isolated with
    generated A-test coverage). From PHASE-016 — the **`pos` + `sync` modules**
    (the shop front + its deliberately narrow offline slice, migration
    `0024_pos_core.sql`): the terminal registry (one row per branch counter bound
    to a till cash account + a device + a default warehouse + 80/58 mm receipt
    size; manual `pos-terminal` device enrollment — one terminal = one device;
    revocation rejects pushes `DEVICE_REVOKED` before any command executes), the
    POS shift flow over treasury shifts (opening float, per-denomination blind
    counts, supervisor PIN beyond tolerance, variance always posts BR-021), floor
    service (zones/tables/open checks with send/merge/transfer/split + printed
    kitchen tickets — an unpaid check holds NO ledger effect until it converts to
    a paid sale), receipts through the PHASE-013 print templates (receipt-80/58,
    AR/EN RTL-correct, the `OFF-` offline variant with the pending-sync notice),
    and the Z report + shift-end reconciliation screen (OFF-⇄official pairs, typed
    rejection actions). A POS sale IS a sales invoice: `PosSaleService` in
    `sales/application/pos-channel` posts `channel='POS'`, `kind=CASH` through the
    standard invoice chain with BR-005 cash autopost
    (`approved_by = policy:pos.cash_autopost`), split tenders G-02 (DR till cash +
    DR the tenant-mapped `CARD_RECEIVABLE` 1151 — fail-closed
    `PURPOSE_NOT_MAPPED` until mapped, per DR-016-02), server-side
    `POS-{branch}-{yyMM}-{seq:5}` numbering, returns as credit notes at original
    cost (G-04), and the POS-WALKIN walk-in partner. The narrow `sync` slice
    (SYNC_PROTOCOL §11 — binding) is the offline protocol's first real consumer:
    a catch-up `change_log` writer over the POS feed group
    (items/barcodes/uoms/price_list_items/partners/tax_codes), cursor pull with
    HMAC-signed opaque tokens, batch push ≤ 50 commands with per-item
    ACCEPTED/REJECTED/DEFERRED, and offline replay exactly-once (client UUIDv7 +
    idempotencyKey + the (terminal, OFF-) triple dedupe — INV-013; the chaos slice
    C-01/03/04/07/09/16 is green with the ledger oracle). From PHASE-017 — the
    **`distribution` module + the automotive/job-card and commission surfaces**
    (migration `0025_automotive_distribution.sql`, 15 new RLS'd tenant tables): the
    `distribution` module (routes + composition + idempotent visit planning and the
    visit board with check-in/complete/skip + the missed sweep — planning data that
    posts nothing; van stock as VAN-typed warehouses fed by ordinary TRN- transfers
    with the `van_stocks` read-model mirror refreshed inside the owning transaction
    and the conservation tie asserted; rep settlements STL- with expected-cash math
    (opening + cash sales + collections − refunds − expenses), the pending-documents
    gate, variance that ALWAYS posts (BR-021 family, reason required for any
    non-zero, beyond-tolerance ⇒ creator≠approver BR-034), the optional bank-deposit
    leg, the (rep, date) day-lock, and POSTED immutability; customer tiers driving
    the BR-003 price-resolution level (own list → tier list → base; quoted prices
    never overridden); the free-goods rule engine (buy-X-get-Y, per-tier,
    reason-coded zero-price FOC lines that still issue stock and post full COGS —
    BR-008, with 0018's net-positive CHECK re-issued for reason-coded lines));
    sales-owned job cards (the workshop work order DRAFT→IN_PROGRESS→COMPLETED→
    INVOICED + CANCELLED with the reserve/issue_immediate parts policy, LABOR lines
    billed at estimated-hours × per-hour rate, quotation-from-card through the real
    QuotationService, and the posting port: two revenue natures (SALES_REVENUE +
    SERVICE_REVENUE 4200) + per-line VAT, flow-B COGS under reserve, the
    `job_card:issue_parts` COGS journal at approval under issue_immediate — exactly
    one COGS journal per card — and warranty credit notes re-entering parts at the
    ORIGINAL issue cost W-3); the per-partner vehicle registry in `partners`
    (VIN-shape chassis tenant-unique where set, archive-only, service history as a
    read-only UNION over job cards/invoices/credit notes); and rep commissions
    (per-rep rules flat or tiered with INVOICED/COLLECTED basis, runs whose post is
    the single accrual journal DR COMMISSION_EXPENSE 5250 · CR COMMISSION_ACCRUAL
    2150 dated period_to, exclusion note-lines for basis mismatches, POSTED runs
    immutable). Both templates (`industry.automotive` + `industry.distribution`)
    seeded at v1.0.0 and applied through the UNMODIFIED PHASE-015 engine
    (CURRENT_SHIPPED_PHASE 17; the grocery tier entry flipped live; 7 new permission
    seeds — matrix 238 = seed union 0004+0024+0025 — and business/enterprise plan
    grants). The 7 PHASE-017 industry reports registered over the PHASE-013 contract
    (registry 56 → 63, tolerance-0 GL ties on job-card parts COGS, settlement
    variance/deposit, van conservation, and commission accruals). From PHASE-018 —
    the **`manufacturing` module** (migration `0026_manufacturing.sql`, 7 new RLS'd
    tenant tables + the QUARANTINED batch status, `warehouses.role` RAW\|WIP\|FG,
    `items.shelf_life_days`, and `item_batches.production_order_id` provenance):
    versioned BOMs (per-item version history with the partial-unique ACTIVE rule,
    yield % + per-component scrap %, DRAFT full-replace, activate-archives-previous)
    with the multi-level explosion service (`round6(qty × qty_per_output ×
    (1+scrap%) ÷ yield%)`, cycle detection, property-proven); production orders
    (DRAFT → RELEASED — `PRD-{YYYY}-{SEQ:5}` reserved+bound per-branch INV-021,
    the BOM version bound + level-1 explosion snapshotted as order lines — →
    IN_PROGRESS → COMPLETED / CANCELLED-before-consumption): consumption through
    the inventory issue seam at actual per-batch cost — one journal per call
    DR WIP 1160 · CR inventory, `over_plan` variance flag + inbox review notice at
    the policy threshold (never blocks); reason-coded scrap DR PRODUCTION_SCRAP
    5120 · CR WIP with the ≤ WIP-balance guard and no stock move; completion =
    the single journal DR FG inventory · CR WIP · [CR PRODUCTION_LABOR 5410 ·
    CR PRODUCTION_OVERHEAD 5420 when rates > 0 — absorption inside the completion
    journal], FG batch with expiry = completedAt + shelf_life_days and producing-order
    provenance, per-order WIP netting to EXACTLY zero, idempotent replay INV-013;
    QC inspections (PASS/FAIL + sampled, dispositions; the required gate
    quarantines the FG batch — FEFO/availability exclude it, explicit-batch issues
    typed-fail — PASS releases with no journal, FAIL+SCRAP posts the qc_scrap
    DR PRODUCTION_SCRAP · CR FG inventory and issues the quarantined stock);
    read-only batch genealogy (upstream material batches / downstream productions +
    sales edges over the provenance + consumption + move graph — recall trace,
    never writes); and the WIP reconciliation check (kind "WIP" INV-010: GL
    WIP-purpose balance vs Σ per-order WIP, seeded drift → BROKEN + inbox, wired
    into PC-04 lock blocks + the close checklist + `POST /reconciliation/wip-check`).
    `industry.food_manufacturing` seeded at v1.0.0 and applied through the UNMODIFIED
    PHASE-015 engine (CURRENT_SHIPPED_PHASE 18; restaurant → food_manufacturing
    additive switch safety BR-038 proven; 8 new permission keys — approve/post RISKY,
    matrix 241 = seed union — and business/enterprise plan grants for the seven
    `manufacturing.*` feature keys). The 3 PHASE-018 industry reports registered over
    the PHASE-013 contract (registry 63 → 66, `manufacturing.production_cost` with
    the tolerance-0 materials↔GL tie, `manufacturing.batch_genealogy`,
    `manufacturing.qc_inspection_log`). From PHASE-023 — the **external-integration
    substrate** (migration `0035_external_integrations.sql`, schema_version 35; the
    9-table cluster — the OPERATIONAL `e_invoicing_submissions` expansion,
    certificates, certificate usage, adapter settings, parked lines, the format
    registry, commerce orders/imports, billing payouts; all RLS'd +
    registry-isolated): `tax/submissions` — the adapter-neutral state machine
    (illegal transitions rejected in code; ONE LIVE row per document × adapter — the
    no-double-clearance partial unique), the registry service, the
    NON_AUTHORITATIVE compliance-archive payload builder (jurisdiction-pack labels +
    the INV-012 summary — zero wire-format knowledge), the pg-boss
    `einvoicing.sign|submit|poll|reconcile` jobs (expo-capped retries + the
    `einvoice.submission.failed` dead-letter alert; degrade-the-feature-never-the-
    platform), and funnel monitoring + `EInvoiceRejectSpike` (>5%/15 min, Sev-2);
    `tax/certs` — the S-10 path-only certificate registry with approval-separated
    audited enroll/rotate, signing-job-only key access (no API surface reads key
    material — asserted), the per-operation usage audit, the `CertExpiry` 30/14/7
    ladder (each threshold exactly once via `expires_alerted_at`), and the
    offboarding purge; `tax/adapters/zatca` — the UNVERIFIED refuse-to-submit stub
    (the verification gate is honestly NOT_VERIFIED — no external access, nothing
    fabricated; every refusal names the unmet GATE-1..GATE-4 items; DR-001 OPEN,
    option C recommended); `tax/rollout` — the per-tenant adapter flags default OFF
    with the enablement gate = a provisioned ACTIVE certificate + the jurisdiction
    pack (never the platform feature_flags table); `treasury/parsers` — the
    csv-debit-credit + csv-with-balances format families with parking (raw cells
    verbatim, amounts NEVER guessed, balance drift advisory-only) + the seeded
    `bank_statement_formats` registry + the parked-lines list/resolve/discard
    endpoints; `sales/adapters/commerce` — the CommerceChannelPort +
    FakeCommerceChannel + the import service (natural-key upsert per tenant+channel+
    channel order id, Idempotency-Key batches that replay the recorded outcome,
    financial drift ⇒ CONFLICT for explicit human resolution — never LWW;
    ShippingPort reserved with a fake) behind the NEW `sales.commerce.manage`
    (matrix 243→244, drift-green); `tenancy/application/billing`
    refund-payout-service — `refund()` on the sandbox provider port
    (`payment.refunded` events; the invoice stays PAID, history append-only) +
    `refundSettledPayment` + `syncPayouts`/`reconcilePayouts`/`listPayouts` + the
    `runPayoutReconciliation` job (provider-reported gross/fee/net vs settled
    payments in the window — RECONCILED or DRIFT with detail, never auto-corrected;
    DR-002 RESOLVED 2026-12-06 — Moyasar the production candidate, the pre-production
    checklist pending before any production cutover claim); and `tests/authorities` — the
    fake-zatca + fake-eta harnesses (in-process authority simulators driving the
    REAL registry + jobs through the submit/accept/reject/timeout/retry/DLQ
    scenario matrix; port-shaped only, zero wire-format knowledge).
  - `apps/web` — Next.js BFF (PHASE-003 substrate, contracts frozen) with all
    18 screens migrated onto @erp/ui (PHASE-005) + the PHASE-006 master-data
    screens + the PHASE-007 accounting group (8 screens: CoA editor + purpose
    mapping, journal list/detail/workspace on the JournalEntryGrid archetype-4
    pattern with live MoneySummaryBar Δ, GL browser with INV-006 drill-down,
    period management + close checklist + reconciliation + year-end, approvals
    queue on the ApprovalsQueue pattern, exchange-rate editor, opening-balances
    post step) + the PHASE-008 treasury group (12 routes: accounts list +
    detail with movements drill-down, receipts/payments list + create + detail
    with the allocation editor (INV-016 panel, FIFO suggest, live allocated /
    remainder bar in exact string math), expenses with category management,
    transfers with inline create + lifecycle, shifts with the ShiftPanel
    capture/close console, bank-rec import wizard → match grid → unmatched
    aging → reconcile lock) + the PHASE-009 tax group (4 routes: settings
    tax-codes manager with the resolve-lines preview, registrations manager,
    pack viewer with versions/preview/apply, and the reports VAT-return
    workspace with the INV-012 cross-check side-by-side + export +
    mark-filed) + the PHASE-010 inventory group (5 routes: the warehouses
    manager on the Settings archetype with create + deactivate/reactivate,
    stock on hand with the warehouse filter + BR-016 availability drill
    (on-hand − reserved − in-transit), the movement ledger with
    direction/kind/warehouse filters + batch/serial columns, the transfer
    wizard (multi-line create → dispatch → in-transit badge → receive —
    the G-15 two-leg flow), and the count workspace — Journey D end-to-end:
    session create with item picking + blind mode, the frozen-snapshot
    sheet, line entry, variance review with per-line diff + value impact,
    audited recount, and plain/supervisor approval posting G-13/G-14) + the
    PHASE-011 purchasing group (5 routes: the orders workspace with the
    PR→PO flow + threshold/revision awareness, receipts with GRN create/post
    + the PO-less reason flow + landed-cost create/post with allocation
    preview, supplier invoices with the match-result panel — per-line
    PO/GRN/invoice triple with variance highlighting + dispositions + the
    duplicate-warning banner, debit notes referencing posted invoices, and
    the AP views — aging buckets, supplier statement with the INV-009
    footer badge + document currency + base totals, and the GRNI register —
    all as-of deterministic) + the PHASE-012 sales group (5 routes: the
    quotes+orders workspace — BR-006 validity + conversion chain +
    soft-reservation awareness, deliveries with the two-flow posting +
    convert-to-invoice, invoices with the live credit-check decision panel
    (BR-001 math + escalation postures) + tax preview, credit notes with
    the return-window + re-entry-at-original-cost presentation, and the AR
    views — aging buckets, customer statement with the INV-009 footer tie,
    open items + re-allocation workspace; the receipts money leg rides the
    treasury group's existing surface; print honestly marked "arriving
    with the PHASE-013 reporting release" — the promise the PHASE-013
    print system now honors) + the PHASE-013 reports workspace (the
    `/reports` route on the report archetype: the catalog grouped by
    category filtered to the session's permissions, the declarative
    parameter bar (date window / as-of / report locale), saved views as
    client-side parameter sets — no new tables per the phase constraint,
    run + polling with the live stage line, the ReportViewer with group
    tree / check totals / assertion footer / freshness / drill links,
    the export menu, the print-preview iframe, and run history) + the
    PHASE-016 POS group (the `/[locale]/pos` counter sale — terminal selector,
    shift open/close with denomination grids, scan input, item grid, cart,
    tender dialog with split + change, receipt iframe print, returns, and the
    offline outbox in localStorage with `OFF-` numbering + honest
    `PENDING_SYNC` + auto-drain + typed rejection triage per DR-016-01;
    `/pos/floor`; `/pos/reconciliation` — Z report + OFF-⇄official pairs +
    rejection actions; `/pos/terminals` — admin registry + device enrollment) + the
    PHASE-017 industry group (the seven 017 surfaces over the new modules: `/job-cards`
    — the workshop workspace (diagnosis → quotation → approve → hours → complete →
    invoice → warranty note, both parts-issue policies surfaced); `/vehicles` — the
    registry + per-vehicle service history timeline; `/distribution/routes` — routes,
    composition + visit board; `/distribution/van` — van balances + load-out/unload;
    `/distribution/settlements` — open/count/approve/post with variance escalation;
    `/distribution/tiers` — tiers + free-goods rule editors; `/sales/commissions` —
    rules + runs with the accrual statement) + the PHASE-018 manufacturing group
    (the four surfaces over the new module: `/manufacturing/boms` — the version
    registry + lines editor + multi-level explosion preview; `/manufacturing/orders` —
    the order workspace with the lifecycle bar, consume dialog seeded from the planned
    components with per-component batch pickers, scrap + complete dialogs, the
    `over_plan` warning chip, and the completion summary; `/manufacturing/qc` — the
    inspections console with the target/result/disposition matrix and quarantine-
    release notices; `/manufacturing/genealogy` — the recall search with upstream /
    downstream / batch-summary walks) on the template-derived navigation +
    terminology (الوصفة / أمر الإنتاج / بوابة فحص الجودة / شجرة الدفعات),
    i18n parity 2556/2556 +
    the nav item `reports.workspace`: session cookie +
    CSRF double-submit, generic proxy; login/register/forgot/accept on the
    public card shell; admin/console lists on DataTable archetypes with the
    navigation-driven app shell; CSP middleware (per-request nonce, §8 header
    set, probe-tested against the built app); typed dictionaries at 2556 keys
    with triple parity enforcement (TS + runtime + CI script).
  - `apps/desktop` — **`@erp/desktop` (PHASE-021, the Tauri v2 shell runtime)**: ALL
    application logic in TypeScript (`src/**` — the dual-profile SQLite store with
    desktop migrations v4/v5 continuing the shared local `schema_migrations`
    numbering + byte-exact 1 GB pruning + the §6.4 corruption drill,
    enrollment/keychain/session/unlock with the D-04 7-day watermark, the sync host
    + §8 triggers over UNMODIFIED sync-core + D-01 revocation purge, the real
    minisign updater client + staged-rollout gates, the WebView2 probe, crash
    telemetry, 80/58 mm bilingual ESC-POS + reprint-from-cache, the fail-closed
    bridge contract incl. the DR-P21-09 `sync` member) + the thin Rust shell
    (`src-tauri/**`, source-only — the Windows CI workflow compiles + signs it;
    `pnpm check:desktop-shell` validates the structural invariants). 16 files /
    274 tests green on real temp-dir SQLite + real Ed25519. Dev loop:
    [../operations/DESKTOP_QUICKSTART.md](../operations/DESKTOP_QUICKSTART.md).
  - `apps/mobile` — **`@erp/mobile` (PHASE-022, the Expo/RN Android runtime)**: ALL
    application logic in TypeScript (`src/**` — the golden-constants leaf, the two-layer
    design-token mirror behind `check:mobile-tokens` 130/130+50/50, the AR-first i18n
    runtime behind `check:mobile-i18n` ar=en=371 with the logical-props-only RTL
    discipline (the DR-P22-03 ESLint ban), auth/session/unlock/trust/watermark
    (DR-P22-09: the SecureStore vault, memory-only access tokens, rotation-reuse wipe,
    biometric-optional + PIN, FLAG_SECURE, the 7-day watermark), the dual-profile SQLite
    store (field migrations v4+ + the 128 MB byte-exact LRU prune + the proven §6.4
    corruption drill; **DR-P22-08b** personal = cursors+meta+read models only, no
    outbox/inbox), the sync host + triggers + revocation over UNMODIFIED sync-core with
    the 8 MB/2 MB/256 KB budget guards and the ≤ 15-min background schedule, the
    field-sales flow state machines with LOCAL-VALID† pre-validation, the companion +
    personal view models, the FULL CONFLICT_RESOLUTION §3 rejection UX, the FCM client
    wiring, the release policy + rollout gates) + the RN screens (11 registered,
    tree-rendered AR/EN with a11y + ≥ 44 px targets through the vitest Flow bridge) +
    the thin Expo glue (`native/**` + eas.json + app.config.ts + metro.config.js,
    source-only — the EAS CI workflow compiles it; `pnpm check:mobile-shell` gates the
    structure). 27 files / 393 tests green on Node. Dev loop:
    [../operations/MOBILE_QUICKSTART.md](../operations/MOBILE_QUICKSTART.md).
  - `packages/ui` — **@erp/ui v1.0.0 (PHASE-005, ADR-0016)**: token layer
    byte-verbatim to DESIGN_TOKENS (contrast gate §16 in CI), Radix primitive
    wrappers (the only legal Radix site), catalog components (DataTable
    virtualized to 10k rows, MoneyInput §6.2, Hijri-capable date pickers §6.3,
    DocumentStatusBadge §6.4 + DocumentActions), the app shell with
    server-resolved entitlement-driven navigation (GET /tenancy/navigation;
    binding 10-group registry in @erp/contracts), AR+EN Storybook→Playwright
    visual harness (threshold 0, axe-in-harness 0 violations, geometry
    invariants, both-directions coverage check, quarantine mechanism) + the
    PHASE-008 `ShiftPanel` pattern (headless cashier console — capture/close
    callbacks, EXPECTED = opening+in−out via the shared `exact-decimal`
    helpers, supervisor id+PIN fields for BR-021 variance, CLOSED read-only
    summary, 4 bilingual stories with AR+EN baselines), the
    four erp-ui lint rules with negative proofs, and the four changeset-semver
    surface. From PHASE-013 the package also exposes the print surface
    `packages/ui/print` (entry `@erp/ui/print`, the second sanctioned
    entry — the erp-ui import-path rule allows the exact entry and bans
    deeper paths): the 4 versioned print templates (a4-document / a4-report
    / receipt-80 / receipt-58), the print CSS, and the embedded woff2
    fonts. Evidence: reports/PHASE-005-COMPLETION.md.
  - `packages/domain-core` — UUIDv7, `Money`/`Quantity`/`Rate` (ADR-0009 decimal
    semantics, half-up rounding, 3-decimal currencies), `Result`, domain errors,
    `CalendarDate`; 38 unit/property tests green.
  - `packages/contracts` — zod registry v0 (empty), error-code enum seed, wire-format
    schemas per API_CONVENTIONS §7; 11 tests green. From PHASE-016 it also carries
    the sync wire schemas (`pos_sale`, `cashier_shift`, the pull envelope, push
    per-item results, and the rejection-reason registry mapped to
    CONFLICT_RESOLUTION §3 actions).
  - `packages/sync-core` — **@erp/sync-core (PHASE-016, NEW)**: the device-side sync
    library for the POS subset (LOCAL_DATABASE §1.1) — the storage-adapter contract
    (the web terminal's localStorage bridge per DR-016-01 and, from PHASE-021, the
    encrypted SQLite store implement the same seam), versioned local migrations
    (outbox/inbox-mirror/cursors/meta + the mirrored read caches), the outbox engine
    (QUEUED → IN_FLIGHT → ACKED/REJECTED with crash recovery — WAL roll-forward,
    IN_FLIGHT → QUEUED), the SyncClient + command builders, and the seeded-RNG
    chaos-test harness (the C-01/03/04/07/09/16 slice runs against it).
  - `packages/config` — shared strict tsconfig bases, ESLint config with
    module-boundary enforcement (proven by the negative meta-test), Prettier.
  - Tooling: pnpm workspaces + Turborepo, ESLint boundaries + custom money/RTL rules,
    `dependency-cruiser` graph rules (web→api violation caught in verification),
    Docker Compose dev stack (postgres:16/minio/mailpit/api/web), GitHub Actions CI
    (typecheck/lint/unit/build/docs-validation/gitleaks/e2e-stub/negative-boundary-test
    + the new ci-db.yml Testcontainers job), CODEOWNERS stub, `.env.example`.
  - Migrations `0001_core_infra.sql` … `0005_system_role_templates_seed.sql`
    (drizzle-kit journal `NNNN_description.sql` convention): PHASE-002 substrate
    plus the PHASE-003 identity cluster — 9 tables, variant command-specific RLS
    for roles/role_permissions, `template_seed` path, NOLOGIN BYPASSRLS role
    `erp_definer` owning the pre-GUC definer projections, 199-key permission seed
    (drift-checked against AUTHORIZATION_MATRIX in the gate) + 9 role templates
    with 413 grants. `tenants` grew its full profile in PHASE-004 (below).
  - PHASE-004 provisioning cluster — migrations `0006_tenancy_provisioning.sql`
    (currencies/countries seeded reference tables, tenants profile expansion +
    status swap incl. OFFBOARDED, audit_events platform widening: nullable
    tenant_id + via_platform_admin + platform-read policy, branches,
    tenant_settings, plans (platform RLS + seed path), subscriptions, entitlements,
    support_sessions, `erp.tenant_active_entitlements` definer projection,
    `erp.seed_platform_tenant()` ops-tenant bootstrap), `0007_accounts_schema.sql`
    (accounts + account_purposes, composite FKs, created early for CoA
    instantiation), `0008_platform_seeds.sql` (PLACEHOLDER plans starter/business/
    enterprise incl. closure-completion keys, 13 industry templates, the 42-row
    bilingual CoA template with 16 purpose markers).
  - PHASE-004 modules: `configuration` (feature-catalog mirror + BR-040 closure
    validator, settings-schema registry with zod schemas, in-process §9 event bus
    + config cache) and `tenancy` (registration, onboarding provisionWorkspace,
    branches + branch-scope enforcement, entitlements service + RequireFeature
    guard, typed settings service, lifecycle suspend/restore with session kill,
    support access §7, platform console with per-use platform audit). The
    platform plane = `@PlatformScope()` routes over the seeded operations tenant
    (platform_admin role from the template; first staff user bootstrapped by ops).
  - Prior migrations `0001_core_infra.sql` + `0002_rls_macro.sql` (drizzle-kit journal
    `NNNN_description.sql` convention): roles `erp_migrate`/`erp_app`/`erp_readonly`
    (no passwords in SQL — dev credentials via `scripts/db-dev-credentials.ts`),
    `erp.current_tenant_id()` GUC helper, minimal `tenants`, append-only
    `audit_events` (grants + `erp.audit_events_guard()`), RLS ENABLE+FORCE with
    `tenant_isolation` policies, `erp.apply_tenant_policy()` macro,
    `erp._schema_state` mirror, `boss` schema (owned by `erp_app`).
  - Completion flip (2026-10-28): the CI-green and `docker compose up` healthcheck
    evidence items are waived to first infrastructure availability by project-owner
    directive — the CI-equivalent local gate (`pnpm gate:local`) is green and is the
    recorded substitute; follow-ups tracked in the phase report §Deferred evidence.
- **Git:** the delivered history lives on `main` as the single squashed commit
  `3d19e2f` "PHASE-034 FINAL: Complete ERP platform — 34 phases, full source +
  delivery archive" (the delivery archive's squash of the pre-restoration
  lineage) — the repository carries **no tags** (the per-phase tags
  `blueprint/v1.1`/`phase/001…013` named in the earlier per-phase builds did
  not survive the archive's squash). PHASE-035 lands as the next commit(s) on
  `main` (the activation surfaces + the truth-restored docs), per the v3.0
  per-phase archive convention `ERP_PLATFORM_PHASE0NN.zip` (OA-07).

## Status of the world (honest statement per directive §24)

- **Designed:** everything in `docs/` — this is the blueprint, not a claim of working
  software.
- **Implemented:** PHASE-001 engineering foundation + PHASE-002 database &
  migration infrastructure + PHASE-003 identity/tenancy/audit core + PHASE-004
  provisioning + PHASE-005 design system + PHASE-006 master data + PHASE-007
  accounting core & posting engine + PHASE-008 treasury + PHASE-009 tax
  engine & jurisdiction packs + PHASE-010 inventory & warehousing +
  PHASE-011 purchasing & payables + PHASE-012 sales & receivables +
  PHASE-013 reporting, statements & printing + PHASE-014 subscriptions,
  billing, onboarding & dashboards + PHASE-015 industry configuration
  framework & priority templates + PHASE-016 Point of Sale + PHASE-017 Automotive &
  Distribution Templates + PHASE-018 Manufacturing & Production + PHASE-019 CRM,
  Service Contracts & Projects + PHASE-020 Offline Synchronization Foundation +
  PHASE-021 Desktop Application + PHASE-022 Android Application + PHASE-023
  External Integrations & E-Invoicing (the operational substrate — registry,
  certificates, rollout, monitoring; the ZATCA adapter honestly UNVERIFIED) +
  PHASE-024 Security Hardening & Compliance Review (MFA policy, the offboarding
  purge, rate limiting, the findings log) + PHASE-025 Performance, Reliability
  & GA Readiness (the GA release — 10× local load evidence T-01…T-08 ALL PASS,
  DR drills executed, SLOs/error budgets live, the GA checklist closed)
  + PHASE-026 Fixed Assets & Depreciation + PHASE-027 Cheques, Promissory
  Notes & Installments + PHASE-028 Budgeting & Variance Control (the
  planning layer over the ledger — versioned budgets with BR-050/BR-051,
  the read-only variance engine, and the negative ledger proof that budgets
  never write a journal) + PHASE-029 Payroll: Salaries, Loans &
  End-of-Service (financial scope per DR-005 — the PII-restricted employee
  financial file with audit-on-read, BR-052 structure versioning, G-29/G-30/
  G-31 through the engine, INV-025 self-proving run totals, employee loans
  under the BR-054 cap, tenant-policy EOS per BR-055 with no fabricated
  jurisdiction rates, and the report registry 78→81) + PHASE-030 Wholesale
  & Electronics Templates (the first two Blueprint v2.0 industry templates
  as configuration over existing modules — data-only migration 0041: zero
  new tables, columns, journals, permission keys, or web code; the nine
  typed policy keys; the negative ledger proof that template apply/switch
  writes zero journal rows) + PHASE-031 Healthcare Commercial Shell (ED-07,
  the register's "configuration + light extension" pattern: the single
  additive `sales_invoices.claim_ref` column by migration 0042 + the
  `industry.healthcare` v1.0.0 seed by the data-only migration 0043; the
  policy-gated claim-ref capture with the typed CLAIM_REF_REQUIRED
  rejection; the `(partner, claim_ref)` claim-slice read model
  partitioning the AR open items (INV-009); the group_by_claim parameter
  on the existing notes.aging / notes.maturity-calendar /
  partner.statement contracts (register §J stays closed); the
  claim-lifecycle end-to-end suite line-asserting G-01/G-03/G-24/G-25/G-26
  incl. the FEFO dispensing pick and the G-26 dishonor restoring the claim
  exactly; the zero-clinical-surface CI gate — no clinical field, key, or
  screen exists anywhere in the shell)
  (migrations 0001–0049 — schema_version 49; CURRENT_SHIPPED_PHASE
  PHASE-036; 13 shipped industry templates; report registry 86 contracts;
  permissions 248=248; web i18n 4,447=4,447; five custom-field tables with
  the ADR-0019 typed value store + the six-entity reusable value guard; the
  centralized posting engine with the full
  invariant suite is live and proven by its consumers — treasury posts every
  money movement through it, tax stamps every tax-carrying line with frozen
  rate snapshots BR-033, inventory posts every stock movement through it
  atomically with its journal effect INV-018, purchasing posts the full P2P
  chain through it — GRNI accrual G-07, supplier-invoice clear + AP open
  G-08, debit notes G-09, payments G-10 with the FX mirror — and sales
  posts the full O2C chain through it — credit AR G-01, cash G-02, COGS
  G-03 both flows, credit-note mirror + original-cost re-entry G-04,
  receipt settle G-05 with the W-2 FX mirror; the AP and AR subledgers tie
  to their controls exactly (RC-01/02/03, INV-009 from entry #1 incl.
  opening balances on both sides) and the GRNI register reconciles at
  every step (RC-09) — drift blocks the period lock PC-04; the three-way
  match BR-009 records outcomes before approval and no posting path
  bypasses it; credit limits BR-001 enforce server-side at approval in all
  three postures with audited overrides; landed costs revalue stock
  through the sanctioned inventory seam with the remaining-qty
  constraint; and the reporting engine consumes it all read-only — every
  statement runs its FINANCIAL_REPORT_RULES §11 assertions at
  exact-decimal tolerance 0 with a FAIL blocking exports server-side,
  as-of re-runs are byte-identical (idempotent per (tenant_id, report_key,
  params_hash)), and print/export artifacts are sha256-stamped, signed
  (15-minute URLs), and audited). The MVP arc is CLOSED (PHASE-014, 2026-11-01):
  the commercialization layer is live — plans seeded with PLACEHOLDER prices
  (OQ-002), sandbox checkout AND the manual-invoicing fallback produce identical
  entitlement/billing outcomes (A-009), the trial → active → read-only grace →
  suspended lifecycle wires the PHASE-004 semantics with every transition audited,
  usage counters soft-warn at 80%/100% and hard-block only creation actions
  (documents/month never blocks posting — INV-022 property-proven), the
  onboarding wizard walks Journey A to a POSTED first invoice over the real
  controllers, the owner dashboard renders 4 report-contract-bound KPI tiles
  (links, never parallel math), and the billing-critical notifications center
  delivers; the MVP security review is recorded (MVP_SECURITY_REVIEW.md — zero
  open blockers; pen-test stays PHASE-024), the NFR-006 load budgets hold (T-01
  33 ms / T-02 10 ms / T-04 14 ms / T-06 156 ms AR + 160 ms EN / T-07 0.000%),
  and the first backup-restore rehearsal PASSED (runbook §8). Release tag
  `release/v1.0.0`.
  PHASE-015 (2026-11-02) closes the configuration arc on top of the MVP: the
  ten-layer `resolveEffectiveConfig` engine is live in the `configuration`
  module (typed-key schema validation, BR-040 dependency closure, content-hash
  tenant-static cache + §9 event invalidation, L6 request overlay, L9
  navigation/terminology derivation — fail-closed, never partially-defaulted);
  the `industry_templates` registry is engine-owned with the three priority
  manifests seeded at v1.0.0 (`industry.retail`, `industry.grocery`,
  `industry.restaurant`); apply/switch/extend are idempotent + audited with
  additive-only BR-038 semantics (no-writes preview diff, read-only archives,
  append-only numbering, switch-back always possible; registry drift records
  bilingual upgrade OFFERS — never auto-applies); the terminology/navigation
  runtime prunes by entitlements/flags/permissions with POS entries
  phase-gated "coming with PHASE-016" (back-office mode live); and the
  PHASE-015 supporting surface ships with it — composite products (explosion
  at sale posting), the reservation pool + expiry sweep, BR-019 alert-only
  reorder digests in-app, the landed-costs full workflow, three industry
  reports over the PHASE-013 contract (`inventory.expiry_list`,
  `grocery.expiry_writeoff`, `retail.imei_register` — each with its ledger
  tie), and the generalized in-app notification categories (`stock`,
  `templates`); three new permission keys (`industry.templates.manage`,
  `industry.templates.switch` — risky, `industry.terminology.manage`) keep the
  matrix at 227=227 drift-green, and manifest schema validation runs in CI
  (`pnpm validate:manifests`).
  PHASE-016 (2026-11-02) adds the shop front on the same core: the `pos` module
  (terminal registry, POS shifts with per-denomination blind counts, ledger-free
  floor service + kitchen tickets, 80/58 mm AR/EN receipts, the Z report), the POS
  channel through the sales invoice chain (split tenders with `CARD_RECEIVABLE`,
  server-side `POS-` numbering, exactly-once offline replay with `OFF-` ⇄ official
  1:1 reconciliation, typed rejections, returns as credit notes at original cost),
  the narrow `sync` slice + the `@erp/sync-core` package (outbox engine, seeded-RNG
  chaos harness — the blocking slice C-01/03/04/07/09/16 green), three report
  contracts (`pos.sales_by_terminal` + `pos.sales_by_hour` with the pos-gl-tie
  assertion, and `treasury.shift_cash_reconciliation`), and the three
  §11 deviation records (DR-016-01/02/03); the three priority templates' POS
  entries flipped live with four new `pos.*` permission keys (matrix 231 = the seed
  union 0004+0024).
  PHASE-017 (2026-11-02) lands the two harder industry templates with the modules
  they require, on the same financial core: the `distribution` module (planning-only
  routes/visits that post nothing; VAN-warehouse van stock via ordinary transfers with
  the `van_stocks` mirror + conservation tie; STL- rep settlements whose variance
  ALWAYS posts approval-gated never netted, with the (rep, date) day-lock and POSTED
  immutability; BR-003 customer tiers + the reason-coded BR-008 free-goods engine),
  sales-owned job cards (parts + labor with two revenue natures — SALES_REVENUE and
  SERVICE_REVENUE 4200 — reserve vs issue-immediate parts policies with exactly one
  COGS journal per card either way, warranty credit notes at original cost W-3), the
  partners-owned vehicle registry with per-vehicle service history, and rep
  commissions (flat/tiered rules, INVOICED/COLLECTED bases, the single accrual journal
  DR 5250 · CR 2150 at run post — never touching invoices or VAT); `industry.automotive`
  + `industry.distribution` seeded at v1.0.0 and applied through the UNMODIFIED
  PHASE-015 engine (CURRENT_SHIPPED_PHASE 17 — grocery's tier entry flipped live),
  the 7 industry reports over the PHASE-013 contract with tolerance-0 GL ties
  (registry 63), the seven web surfaces (job-cards workspace, vehicles, routes/visit
  board, van balances, settlements console, tiers/free-goods editors, commissions)
  with i18n parity 2348/2348, and the docs set authored in-phase (TABLES + ERD cluster
  specs, ENTITY_CATALOG distribution-ownership reconciliation, POSTING_ENGINE §4 rows,
  catalog flips); 7 new permission keys keep the matrix at 238 = the seed union
  0004+0024+0025 drift-green.
  PHASE-018 (2026-11-03) ships Manufacturing & Production on the same financial core:
  versioned BOMs with yield/scrap math and the multi-level explosion (cycle-safe,
  property-proven), production orders whose release binds the BOM version + PRD number
  and snapshots the level-1 plan, consumption through the inventory issue seam at
  actual per-batch cost into WIP (variance beyond the threshold flags a review —
  never blocks), reason-coded scrap, and completion as the single absorption journal
  (materials + labor + overhead rates) receiving the FG batch at computed cost with
  shelf-life expiry — per-order WIP nets to exactly zero, proven by the two-level
  golden chain (dough → bread: J1 8875.0000 / J2 scrap 443.7500 / J3 8431.2500 /
  J4 8554.6875 / J5 9117.1875 with labor 375.0000 + overhead 187.5000, bread unit cost
  12.156250); the QC gate quarantines the FG batch until inspection (PASS releases
  with no journal; FAIL+SCRAP posts DR PRODUCTION_SCRAP · CR FG inventory and issues
  the batch); read-only batch genealogy answers the recall question both directions;
  and the WIP reconciliation check (INV-010) is live in the health center with seeded-
  drift detection; `industry.food_manufacturing` seeded at v1.0.0 and applied through
  the UNMODIFIED PHASE-015 engine (CURRENT_SHIPPED_PHASE 18 — restaurant switch
  safety proven BR-038), the 3 industry reports over the PHASE-013 contract
  (registry 66; `manufacturing.production_cost` tolerance-0 GL-tied — registry
  since grown: 86 at PHASE-035), the four web
  surfaces (boms / orders / qc / genealogy) with i18n parity 2556/2556, and the docs
  set authored in-phase (TABLES + ERD cluster specs, ENTITY_CATALOG manufacturing
  section, POSTING_ENGINE §4 production rows incl. qc_scrap, CHART_OF_ACCOUNTS labor/
  overhead purposes, FEATURE_CATALOG permission reconciliation, catalog flips);
  8 new permission keys bring the matrix to 241 = the seed union drift-green.
  PHASE-020 (2026-11-04) generalizes the PHASE-016 POS slice into the platform-wide
  offline synchronization foundation: the `sync` module (migrations 0029–0031;
  schema_version 31) owns the device registry (`devices` widened with device_class /
  contract_version / attestation substrate / trust_flags / pull-push watermarks /
  data_expires_at; refresh rotation as one-time-use chained tokens with the
  used_at reuse tripwire → revoke + alarm, HS256 JWT access tokens, PUBLIC
  /devices/:id/refresh deriving the tenant from the device user's ACTIVE membership),
  the change feeds (4 device-class feed groups; the 9-entity catch-up writer +
  per-command feed entries inside the owning transaction; the `permissions` snapshot
  feed with the 6d refresh + 7d read-only watermark), pull v2 (opaque signed
  cursors over contiguous seq windows, 2 MB/500-row page caps, C-12 resync
  directive, tombstone transport for soft-deleted master data), push v2 (ONE
  handler registry over owning-module services only — pos_sale/cashier_shift
  byte-identical to 016, partner contact-merge FIELD_LEVEL_MERGE with the
  constrained-fields guard, draft invoices OWNER_DEVICE_WINS + STALE_VERSION,
  ONLINE_ONLY → FORBIDDEN resubmittable:false; inbox dedupe with `duplicate:true`
  replay incl. the within-batch refinement, per-device rate limit → DEFERRED
  never-executed-never-recorded, 1 MB batch byte cap), four maintenance jobs
  (inbox retention 30d, tombstone GC weekly, cursor lag audit daily, feed-health
  probe 5-min), the reconciliation queue (revoked-device pending ops + drafts
  reassign), and the admin health aggregate (p95, outbox.lag buckets,
  device.revoked.pending_ops, alerts) with three platform web screens (devices,
  sync health, sync reconciliation; NAV_ITEMS permission-gated; i18n 3044).
  `packages/sync-core` v1 ships the reference client engine (runCycle with
  recovery → contract gate → permissions-first pull → drain → FIFO push, full-jitter
  retry, crash recovery + quarantine + cursor-reset re-bootstrap, row-budget LRU
  pruning, LOCAL_MIGRATIONS v2). Contract version `2026-11-04.1` with the
  `2026-10-27.1` grace window — a PHASE-016 terminal syncs unchanged (rule 3,
  interop proven by the chaos suite's legacy legs). The FULL chaos matrix
  C-01…C-16 + duplicates + D-series device security + Y-series isolation are
  live in `apps/api/src/__db__/sync/` (9 files / 74 tests green, ledger oracle
  after every scenario, ~12 s whole-dir wall vs the 15-min budget; sync-core
  36/36); the chaos suites found and fixed three production bugs in-phase
  (BR-003 price gate missing on the POS autopost path, ITEM_INACTIVE vocabulary
  for soft-deleted master data, the 1 MB push byte cap). Byte-exact LRU budgets
  and the k6 sync-fleet run are honestly deferred to 021/025.
  PHASE-021 (2026-11-04) ships the Windows-first desktop application as the Tauri v2
  shell around the web ERP static export (ADR-0013): `apps/desktop` = the `@erp/desktop`
  TypeScript runtime — the dual-profile SQLite store (DR-P21-02: cipher profile on the
  Windows CI `--features sqlcipher` build, fail-closed `SqlCipherUnavailableError` on
  the stock build, the recorded standard-profile fallback keeping every other
  key-management invariant + the secret-scan) with desktop migrations v4/v5 continuing
  the shared local `schema_migrations` numbering, byte-exact 1 GB `dbstat` pruning
  (DR-P21-03 — the 020 deferral closed), and the proven §6.4 corruption drill; the
  sync host over UNMODIFIED sync-core with the full §8 trigger table and the D-01
  revocation purge; the real minisign/Ed25519 updater client with staged rollout
  10%→50%→100% and the crash gates (≥ 99.5%/≥ 200 sessions, ≥ 99.7%/≥ 500, halt
  < 98.5% + the `minVersion` force-update remedy — DR-P21-05) fed by the crash-free-
  session telemetry; the WebView2 probe (DR-P21-04); bilingual ESC-POS print with
  reprint-from-cache. The Rust shell ships as source (the k6 precedent) — the Windows
  CI workflow compiles, EV-codesigns, minisign-signs (S-15), and SBOMs it, while
  `pnpm check:desktop-shell` gates the structure. Server-side exactly two additions:
  DR-P21-01 `POST /devices/:id/enroll` (the one-time credential exchange — migration
  `0032_device_enrollment_one_time.sql`, schema_version 32) and DR-P21-08 the seven
  desktop write intents inside the frozen v2 envelope (partner create, quotation /
  delivery-note / cash-transfer / stock-transfer drafts, expense, stock-count lines —
  handlers call the owning module services only; registry 6→13 intents; contract
  `2026-11-04.1` unchanged). Web: the DR-P21-06 Offline Console
  (`/{locale}/offline` + `/{locale}/unlock`) with the 9 OFFLINE-DRAFT flows,
  ONLINE-ONLY disabling with localized reasons, as-of labels, the FULL rejection
  action table with every choice audit-logged incl. the rejecting `traceId`, and
  reprint — shipped in the DR-P21-07 exported shell subset (`build:desktop` →
  `out-desktop`; depcruise `web-shell-no-server`); i18n 3044→3244. The updater
  channel is hosted as the `deploy/updater/` static-JSON layout +
  `scripts/updater-manifest.ts sign\|publish\|--self-test`. The E2E offline journey
  found and fixed a real integration defect (DR-P21-3b-1 — the outbox `payload`
  column must carry the full v2 envelope, or per-item results are unattributable and
  the row freezes IN_FLIGHT) and is green AR + EN.
  PHASE-022 (2026-11-05) ships the Android application as `@erp/mobile` (ADR-0014 —
  ONE app, TWO capability experiences: `android-field` + `android-personal`, scoping
  at device registration, never by build variant): the TS workspace package holds ALL
  application logic (DR-P22-01 — the `native/` Expo glue dir is excluded from the
  pnpm workspace, source-only until the EAS release workflow compiles it;
  `check:mobile-shell` gates the structure) — the two-layer token mirror +
  `check:mobile-tokens` (DR-P22-02), the logical-props-only RTL ban (DR-P22-03, the
  RN port of `erp/no-physical-direction`), the AR-first typed dictionary +
  `check:mobile-i18n` ar=en=371 (DR-P22-04), the mobile store (field migrations v4+,
  the 128 MB byte-exact prune, the §6.4 corruption drill; DR-P22-08b personal =
  cursors+meta+read models only — no outbox/inbox, push structurally unreachable),
  the sync host over UNMODIFIED sync-core with the §8 triggers + the 8 MB/2 MB/256 KB
  budgets + the C-08 gate + the D-01 purge (DR-P22-08), device security
  (DR-P22-09 — the SecureStore vault, memory-only tokens, biometric-optional unlock,
  best-effort trust signals that degrade never brick, FLAG_SECURE, the 7-day
  watermark), the 11-screen registry with honest states + the FULL rejection table
  (DR-P22-11), and the release policy + rollout gates (DR-P22-10 — calver
  `minVersion` force-update; promote 10→50 ≥ 99.5%/≥ 200, 50→100 ≥ 99.7%/≥ 500,
  halt < 98.5% at any sample size). Server-side: DR-P22-05 the field + personal feed
  activation (partner-scoped personal feeds, tampered-pull-proof) with DR-P22-05a
  migration `0033_mobile_feeds.sql` (`devices.linked_partner_id`) + the 3-b
  registration writer; DR-P22-06 the write-intent registry 13→17
  (`receipt:create_field_collection`, `van:confirm_load`/`van:confirm_unload`,
  `credit_note:create_draft` — owning services only, typed rejections with
  machine-readable details, duplicate:true replays); DR-P22-07 the FCM skeleton
  (NotificationChannelPort + the disabled-by-default adapter, opt-in default OFF, no
  financial payloads — three enforcement layers) with DR-P22-07a migration
  `0034_device_push_tokens.sql` + the `PUT /devices/:id/push-token` surface. The
  expo chaos profile (`apps/api/src/__db__/sync/expo/`) drives the REAL mobile store
  through the FULL C-01…C-16 (+C-11b) matrix + battery/connectivity fault profiles +
  the 4-window real-SIGKILL kill-matrix + D-01/D-02/D-04 (the personal class
  included) on the dedicated TENANT_EXPO; the capabilities-matrix android columns
  are implemented with real gates (18 cells; 42 implemented rows, 0 deferred).
  Honest deferrals (the k6 precedent): the on-device C-06/C-07/C-13 + D-02 cipher
  legs (the wired device-farm CI job), Play Store signing/EAS compile (CI only),
  the pixel snapshot gallery (tree-level parity proven), T-03 scan-to-cart on
  reference hardware, and the force-update screen navigation glue (policy + tests
  complete; the App.tsx TODO asserted structurally).
  PHASE-023 (2026-11-05) ships the external-integration substrate under the
  no-fabrication discipline: migration `0035_external_integrations.sql`
  (schema_version 35) makes the e-invoicing submission registry OPERATIONAL — one
  LIVE row per document × adapter (the partial unique over the live states;
  PENDING → GENERATED → SIGNED → SUBMITTED → ACCEPTED/REJECTED → REPORTED with
  exponential-capped retries, dead-letter alerting, and sealed payload/response
  artifacts via `EINVOICING_SECRET_KEY` with the `IDENTITY_SECRET_KEY` fallback —
  production fails closed), adds the S-10 certificate registry + the append-only
  usage audit (signing-job-only key access; CertExpiry 30/14/7; the offboarding
  purge), the per-tenant adapter rollout flags (default OFF; the enablement gate =
  an ACTIVE certificate + the jurisdiction pack), bank-statement parking + the
  seeded format-family registry (amounts never guessed), commerce-channel staging
  (natural-key upsert + Idempotency-Key batches; financial drift ⇒ CONFLICT for
  explicit human resolution, never LWW), and billing payout reconciliation
  (provider-reported gross/fee/net vs settled payments — RECONCILED or DRIFT with
  detail, never auto-corrected) with the refund flow (`payment.refunded`; the
  invoice stays PAID). The ZATCA adapter is the UNVERIFIED refuse-to-submit stub —
  the verification gate is honestly NOT_VERIFIED (no external access; nothing
  fabricated; every refusal names the unmet GATE-1..GATE-4 items; DR-001 OPEN with
  option C recommended); Egypt ETA is NOT_STARTED (the DR-003 DEFERRED draft + the
  fake-eta evaluation harness); the payment production cutover is INCOMPLETE with
  DR-002 RESOLVED 2026-12-06 — Moyasar the production candidate behind the port; the
  pre-production checklist (the live sandbox e2e + the fee-sheet confirmation + the
  security sign-off) pending before any production cutover (the sandbox is hardened). The `tests/authorities` harnesses
  (fake-zatca + fake-eta) drive the REAL registry + jobs through the
  submit/accept/reject/timeout/retry/DLQ scenario matrix; the chaos slice C-01…C-04
  runs with the submission jobs in the loop; `sales.commerce.manage` joins the
  permission catalog (243→244, permissions-drift 244=244); web adds
  `/settings/tax/einvoicing` + `/platform/einvoicing-funnel` + the parked-lines
  mapping + checkout result states, i18n AR/EN parity maintained.
  Infra-bound evidence (hosted CI, compose boot, Testcontainers run, mailpit
  capture, Playwright journey) waived per owner directive 2026-10-28 with
  local-gate equivalence recorded.
- **Tested:** locally — 1900+ checks across suites (api unit 270 + domain-core 38
  + contracts 46 + @erp/ui 42 + db suite 1517 on embedded PostgreSQL 16 (incl. 36 PHASE-014 billing/notifications/dashboard/perf specs: lifecycle transitions with session kills, the read-only route sweep, usage-limit matrix incl. the posting-never-blocked property, webhook signature/replay/idempotency, dashboard widget equivalence, mvp-candidate NFR-006 harness + the PHASE-015 configuration spec pack: config-resolution/golden effective-configs, template-apply, template-switch, degraded-entitlement, dependency-closure, composites-golden, reservations-sweep, reorder-inapp, landed-costs, industry reports + the PHASE-017 job-card/distribution/commissions packs + the PHASE-018 manufacturing packs: bom/explosion property, orders lifecycle, the two-level costing golden chain, wip-recon drift, qc gate, genealogy traces, industry-018 reports, templates-018)
  (invariants INV-001…009/010/011/012/013/014/015/016/017/018/019/020/021/022
  with positive+violation each, goldens G-01..G-06+mirrors/G-07/G-08+VAT-legs/
  G-09/G-10+FX-mirror/G-11+VAT-leg/G-12/G-13/G-14/G-15+policy-none/G-16+
  G-19/G-20 + engine goldens,
  concurrency CC-01/02/03/04/05/06, periods PC-01…07, reconciliation
  RC-01…03 + RC-04/RC-05 + RC-06/RC-08 + RC-09 + RC-10 + drift, posting-smoke
  p95 local (n=100 p95=58.4ms), treasury spoof S-04/A7 + tax spoof A7/A8 +
  inventory spoof A7 + purchasing spoof A7,
  BR-009/010/011/012 + BR-013…023 + BR-025…028 + BR-001 matrix + BR-004/
  BR-006/BR-018 sales packs, per-pack fixture suites ×10
  with rounding worked examples + byte-identical determinism + rate-boundary
  + unregistered/NO_VAT modes,
  FEFO + serial return-binding, T-01 100k-move perf smoke with
  EXPLAIN-verified index use + the PHASE-013 reporting specs (registry
  meta-tests, golden dataset envelopes, as-of byte-identical re-runs, run
  lifecycle with the FORBIDDEN_AT_RUN TOCTOU + idempotent artifact
  replacement, export block on seeded corruption, real-Chromium render +
  the PDF/A stamp, tafqit/CSV/XLSX units, isolation A-tests over
  `report_runs`/`print_templates`; the full suite output is in the
  completion report)) + the PHASE-020 sync
  suites (db: `src/__db__/sync/` 9 files / 74 tests — chaos-matrix C-01..C-16,
  duplicates 2×/10×/cross-batch/35d-restored-outbox, device-security D-01/03/04 +
  tenant spoof, push-isolation Y-01..Y-04, pull/push/policies/devices/jobs;
  sync-core 36/36 cycle/retry/recovery/pruning/watermark + the 016 chaos slice) +
  the PHASE-021 suites (`@erp/desktop` 16 files / 274 tests on real temp-dir SQLite +
  real Ed25519; the sync dir widened to 14 files / 130 tests — the desktop chaos
  profile 27 (the matrix C-01…C-16 on the real file store + 4 real-SIGKILL kill
  windows + D-01/02/04/06 on file) + enroll 6 + desktop-intents 23; the web console
  suites 73; the E2E offline journey 2/2 AR+EN — with the 020 chaos regression 19/19
  bit-identical and sync-core untouched at 36/36) +
  the PHASE-022 suites (`@erp/mobile` 27 files / 393 tests NEW — logic + REAL RN
  renders AR/EN through the vitest Flow bridge; the sync dir widened again to
  21 files / 191 tests in `src/__db__/sync/` — the expo chaos profile 27 (the matrix
  C-01…C-16 + C-11b on the REAL mobile store + battery/connectivity fault profiles +
  4 real-SIGKILL windows + D-01/02/04 incl. the personal class) + pull-fields /
  pull-personal 10 + field-intents 18 + register-partner-link 6, plus fcm-channel 8
  in `src/__db__/notifications/`, the full DB suite 128 files / 1898 tests; the
  mobile gates `check:mobile-tokens`
  130/130+50/50 + `check:mobile-i18n` 371 + `check:mobile-shell`; web i18n 3244=3244
  untouched; desktop 274/274 + the 020/021 chaos regressions byte-identical +
  sync-core 36/36 untouched) +
  visual
  harness 16 (AR+EN threshold-0 baselines ×95 incl. ShiftPanel ×4 ×2 directions,
  axe 0, geometry, coverage) +
  perf gate (10k-row overhead ≤ 6ms) + CSP probe 4 + negative proofs 3
  + contrast 15 + web typecheck/lint/build): the generated
  tenant-isolation suite A1–A10 over every registered tenant-owned table with the
  registry negative proof, identity flows (R-01/02/03/05, M-01/02/04/06/07/08/10,
  S-01/02/03, invitations, permission checklist), HTTP end-to-end through the
  real Nest pipeline, email over a real SMTP session, append-only guards,
  pg-boss dedupe, signed URLs, readiness + boundary meta-test via the
  CI-equivalent `pnpm gate:local`; hosted-CI runs remain waived follow-ups
  (U1) pending infrastructure.
- **Verified against official sources:** no compliance item is VERIFIED; all country
  tax data is BASELINE_RESEARCH with REQUIRES_VERIFICATION flags
  ([../localization/compliance-matrix/README.md](../localization/compliance-matrix/README.md)).
- **Production-ready / compliant / secure:** no such claims are made anywhere, and
  none may be made until phases complete with evidence.

## Known open items

- Open questions OQ-001…OQ-010 in
  [../ASSUMPTIONS_AND_OPEN_QUESTIONS.md](../ASSUMPTIONS_AND_OPEN_QUESTIONS.md) —
  notable: pricing matrix (OQ-002), payment provider (OQ-003), ZATCA scope (OQ-004).
- Decision records OPEN under [../decisions/](../decisions/README.md).
- Risks under watch: [../planning/RISK_REGISTER.md](../planning/RISK_REGISTER.md)
  top-5 watchlist.
