# PHASE-068 Completion Report — Accrual Engine, Revenue Recognition & Recurring Commerce (محرك الاستحقاق والاعتراف بالإيراد والتجارة المتكررة)

> **Status:** COMPLETE — DELIVERED 2026-12-21 (W-318…W-331, every step pushed
> at its own commit under the owner's standing order «عند الانتهاء من أي خطوة
> ادفعها إلى المستودع»; the gates at W-331's head `737f969f`; the archive +
> the tag `phase/068` ride the W-333 last step — OA-07; **THE v3.1 PROGRAM
> COMPLETE** — 066 + 067 + 068 all delivered, the roadmap's 34 phases ALL
> COMPLETE). **NOT production approval — تسليم لا قبول.**

## 1. The cumulative wave ledger (every step pushed at its own commit — the owner's standing order)

| Wave | Task | Commit | The delivery |
|---|---|---|---|
| W-318 | T-00 | `77ea326e` | THE MASTER PLAN + THE PHASE-067 CLOSURE VERIFICATION (the plan-first protocol; the §0a local = remote verification — the tag `phase/067` = `f9002eef` = the local HEAD, the archive `ERP_PLATFORM_PHASE067.zip` verified FLAT/byte-stamped [10,155 members · 46,741,338 bytes · COMMIT_HASH first `1c970de7` — the THIRTY-FOURTH standing zip], the five fast gates re-run live GREEN at the delivered head; VERDICT: delivered without errors and without gaps, the phase opens on `f9002eef`; the envelope `audit-evidence/phase068-plan/`) + the IMPLEMENTATION_STATUS 068 row flip → IN_PROGRESS + the phase-doc header flip (the owner's dispatch — never auto-started) |
| W-319 | T-01 | `d1fd4795` | THE FOUNDATION: the four slots 0267–0270 (0267 the allocation-engine slot — `allocation_schedules` the ONE multi-consumer register with the six-kind ladder DEFERRED_REVENUE/REVENUE_RECOGNITION/PREPAID_EXPENSE/SBP_VESTING/GRANT_TIME_RELEASE/PROVISION_TIME_RELEASE + `allocation_schedule_lines` the period grid with the partial-unique exactly-once guard + the `recurring_journals` AUTO-REVERSAL ADDITIVE COLUMNS + the invoice-line deferral/prepaid flags [all landing NONE/false/NULL] · 0268 `recurring_invoice_templates` + `recurring_invoice_runs` + `standing_orders` [the blanket_orders discipline mirrored, NO eighth release-register] · 0269 `subscription_usage_events` [the honest naming deviation disclosed — the plan's "usage_events" is already the 065 growth telemetry register] + `contract_balances` · 0270 the data-only grants block — the NINE keys + the THREE underscore-clean flags [OWNER ALL NINE · ACCOUNTANT ALL NINE · SALES the four sales.* manage keys · VIEWER the two read keys], zero-drift 503 → 512) + `_journal.json` + the Drizzle mirrors + ENTITY_CATALOG 528 → 535 + TENANT_TABLES_REGISTRY 490 → 497 + the A1–A10 extension at the new head + the feature-catalog closed registration + AUTHORIZATION_MATRIX §3.44 + the ID_LEDGER 068-row reservation + the chain 270 from zero ×2 |
| W-320 | T-02 | `dd80b060` | THE ALLOCATION-SCHEDULE ENGINE (the register + the period-grid generation over the four rules RATABLY_OVER_PERIODS / BY_MILESTONES / BY_DELIVERABLES / STRAIGHT_LINE_UNITS + the FUTURE-ONLY amendments — posted history never rewritten, D-05 + the exactly-once period-run job with idempotency, D-06 + the API + the specs; the 067 W-303 service/store/controller/spec conventions verbatim) |
| W-321 | T-03 | `88a25799` | THE DEFERRED-REVENUE WAVE (the invoice-line deferral flag routing the billed amount to the deferred-revenue liability at posting + the schedule linkage `deferral_schedule_id` + the DEFERRED_REVENUE kind grid + the liability balances fold + the balances read — the release journals themselves the W-320 standing engine's own period-run act, RE-USED never re-implemented) |
| W-322 | T-04 | `46cf6cf6` | THE REVENUE RECOGNITION (the IFRS-15 five-step operational layer BOUND OVER the standing schedule register — no new table, no second authoring path, no second posting path + the five-step authoring act over a REAL service contract through the STANDING AllocationScheduleService.create + the recognition entry DR the contract-asset/unearned clearing position / CR revenue per period through the standing W-320 period-run + the milestone and over-time schedules per rule) |
| W-323 | T-05 | `db100e02` | THE PREPAID EXPENSES (the supplier-invoice-line prepaid flag routing the flagged line's net to the prepaid-asset account at posting — DR prepaid-asset through the standing engine, D-04, never the expense account + the schedule linkage `prepaid_schedule_id` + the PREPAID_EXPENSE kind coverage grid + the amortization slices DR expense / CR prepaid per period) |
| W-324 | T-06 | `c6fda47f` | THE ACCRUAL AUTO-REVERSAL (the `recurring_journals` machinery extended with the auto-reversal pair — accrue at close [the accrual DRAFT through the STANDING recurring generation machinery] + THE APPROVAL PATH RIDING THE EXISTING MACHINERY from DRAFT [the standing submit → approve → post lifecycle + the BR-034 policies] + reverse on THE FIRST DAY OF THE NEXT PERIOD through the STANDING PostingService [D-04 — the posting-engine monopoly, zero direct journal INSERTs]: THE EXACT MIRROR of the posted accrual) + the period-close checklist integration (the SIXTEENTH review item) |
| W-325 | T-07 | `6fc93034` | THE RECURRING INVOICE TEMPLATES + GENERATION RUNS (the generic recurring sales-invoice engine over the 0268 registers — the `contract_invoices` precedent GENERALIZED never duplicated: the generic template register [customer + lines + cycle + validity + currency, NEVER tied to a service contract] + the generation runs idempotent per period key — the append-only run ledger, the concurrent double-fire a graceful skip) |
| W-326 | T-08 | `359c99fc` | THE CUSTOMER STANDING ORDERS (the standing-order register generating sales orders per period with the release discipline mirroring `blanket_orders` — the MAX-COMMITMENT CAP + price-locked registers carrying their price on EVERY line + the over-release typed rejection + the retry-not-skip failure honesty law [a failed release records the failure and leaves the cursor IN PLACE, the period retries] + the orders through the STANDARD authoring chain, D-04 at the document layer) |
| W-327 | T-09 | `4feaeb6f` | THE SUBSCRIPTION-DEPTH ENGINE (the metered-usage engine — D-07 THE METERED RATING FLOOR: usage rates into invoice lines ONLY against priced plan lines, unrated usage queues never guesses + the escalation clauses [indexed or fixed-step, effective-dated] through migration **0271** — the chain **270 → 271** + the renewal repricing extending the shipped RENEWED contract-copy flow; the service-contract cluster 012/019 EXTENDED never re-implemented — the fences §8 law) |
| W-328 | T-10 | `8f0bbd76` | THE CONTRACT-BALANCE DERIVATION ENGINE (the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices [the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids] · billed = Σ the contract's POSTED invoices' net [CONSUMED read-only] · the pure domain classification CONTRACT_ASSET [L2-14] / CONTRACT_LIABILITY [L2-17] — the ZERO case stamps NOTHING + the append-only computation stamps [D-03 — a re-computation appends a FRESH stamp, the register IS the history] + the RPO disclosure fold [the transaction price allocated to UNSATISFIED obligations with expected timing] + THE 048 INTERFACE HONORED [D-15 — the reconcileProgressCertificate hook: a tie renders the certificate, a disagreement the typed PROGRESS_CERTIFICATE_MISMATCH refusal, fail-closed] + the four routes + ROUTE_PERMISSIONS 2,020 → 2,024 [the dated note at the rows] + the 28 pin sites re-anchored in the same increment) |
| W-329 | T-11 | `d46d9432` | THE GOLDENS + THE BRs (G-89 the deferred-release slice · G-90 the prepaid amortization slice · G-91 the accrue/reverse pair · G-92 the recognition entry · G-93 the contract-balance presentation entries — the JOURNAL_RULES §7 canon rows, each the worked example + the failure pack; BR-117…BR-120 the BUSINESS_RULES entries [the exactly-once period-slice guard · the future-only amendments · the accrual/reversal pairing · the metered rating floor] landing the same increment; the ID_LEDGER flip ATOMIC with this writer — implemented **G 92 · INV 45 · BR 120**, NO INV claimed [INV-046 free], لا كتابة خارجها; the RLS A1–A10 family teeth) |
| W-330 | T-12 | `c0316d17` | THE WEB WORKSPACE (the accrual & recurring-commerce console — the TWENTY-FIRST nav group with its SEVEN rows: NAV_ITEMS 226 → **233** · NAV_GROUPS 20 → **21**, the D-12 bind closed at authoring; the seven boards rendering the W-320…W-328 engines' figures VERBATIM over the EXISTING API family routes — ROUTE_PERMISSIONS 2,024 UNCHANGED, zero new routes; the AR/EN plane 12,267 → **12,446** [+179 ×2]; mobile 371 UNCHANGED; the THREE 068 report contracts — the registry 174 → **177** · the window 75 → **78** [accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure]; the ⌘K/nav-icons coverage + NAVIGATION_MODEL §1.26; web 200 files/1,186 tests) |
| W-331 | T-13 | `9613ca12` + `737f969f` | THE FULL LOCAL GATES at the chain-271/535-catalog head — stage 1 `9613ca12` the environmental repairs ([A] the chromium_headless_shell-1248 provisioning + [B] THE DI-METADATA TRANSFORM FIX — vite 7.3.7/vitest 3.2.7 never pass emitDecoratorMetadata → the shared transpileModule plugin, zero new deps, unmasking THREE pre-existing latent full-AppModule-boot bugs all repaired + re-proven) + stage 2 `737f969f` the docs canon ×7 + the 109-part sequential full sweep — **THE DB SWEEP GRAND TOTAL 7,261 GREEN** (the TEN 068 standing writer-suite batteries 213 + the TWENTY standing isolates 132 + the chain 271 from zero ×2 [the 0270 grants proof 512/9/9/9/4/2/0 + the flags + the SEVEN tables 7/7 + check-rls 535] + the 79-part chunk sweep 6,916 [chunk-smoke 3,018 + the 27 a/b/c/d chunks 3,338 + the e-parts e1–e51 560, the six 068 e46–e51 = 28]; the FOUR REDs repaired at the claim sites + re-proven 146/146 · 190/190 · 60/60 + the soak flake discharged per the W-298 protocol → the effective 111/111) + the battery **4,772/4,772 across 8 packages / 460 files** + typecheck 8/8 [the api at the house heap-4096 shape, disclosed] + lint 8/8 + **THE CLIs 20/20** + the three boundary negatives + the preview restored; THE CATCH LEDGER [1]–[7] each repaired + re-proven in the same increment; the envelope `audit-evidence/phase068-w331/` |
| W-332 | closure | this commit | THE CLOSURE: this completion report + the triple flip (the phase-doc header → COMPLETE · the IMPLEMENTATION_STATUS row 782 → COMPLETE · NEXT_ACTION → the v3.1 disposition: **THE v3.1 PROGRAM COMPLETE** — both planes) + the docs canon (CHANGELOG + CURRENT_STATE) + the closure gates re-run after the flips |
| W-333 | closure | the next commit | THE ARCHIVE + THE TAG: `ERP_PLATFORM_PHASE068.zip` (OA-07 — FLAT, COMMIT_HASH FIRST, ZIP_DEFLATED per entry, additive-only, byte-verified, EXCLUDING every standing zip — أرشفة الأرشيف ممنوعة; the THIRTY-FIFTH standing zip) + the tag `phase/068` |

## 2. The acceptance ledger — all TEN criteria CLOSED (the phase doc §6; every mandated walkthrough grounded in the W-331 envelope — the README + the standing batteries' part logs + the e-parts e46–e51 + the writer-wave suites)

1. **Migrations + RLS + parity** — CLOSED (W-319 + the writer-wave slot 0271 at W-327, re-proven W-331): «migrations apply cleanly; new tables RLS'd; Drizzle + ENTITY_CATALOG parity; the `recurring_journals` and invoice-line extensions are additive with zero reshape». The chain **271** from zero TWICE at the 535 head (both CHAIN_271_APPLIED; schema_version = journal = 271); the 0270 grants proof live both runs — permissions_total **512** · nine_keys=9 · owner=9 · accountant=9 · sales=4 · viewer=2 · platform_admin=0; the flags verbatim starter=[] · business=[accounting.accrual_engine, sales.recurring-billing, sales.subscriptions-depth] · enterprise=**the same three** — the 068 family flags on business + enterprise together, the tier-4 precedent; the SEVEN 068 tables live 7/7; check-rls OK — **535 catalog tables**; the A1–A10 generated tenancy suite + the migrations re-apply inside chunk-smoke **3,018 GREEN** at the 535-table head (the A1–A10 family teeth 7/7 + the joint 3,018 proof); the additive family proven landing NONE/false/NULL — zero reshape of `recurring_journals` and the invoice lines; the Drizzle mirrors + `_journal.json` + the migrations.ts manifest pin parity at every increment.
2. **Deferred revenue end-to-end** — CLOSED (W-320 + W-321, re-proven W-331 the standing batteries w320 31 GREEN + w321 22 GREEN + the W-329 G-89 golden suite 8/8): «a seeded deferred invoice releases over its period grid (worked golden per slice), the liability balance report ties, and a replayed period run is a typed rejection (exactly once)». The W-320/W-321 walkthrough: the invoice-line deferral flag routes the billed amount to the deferred-revenue liability at posting (DR deferred-revenue / CR revenue at the release legs per period through the standing engine — D-04, zero direct journal INSERTs); the liability balances fold ties the outstanding to the pending tail of the schedule grid; the replayed period run the typed exactly-once rejection (the partial-unique guard + the period-key idempotency, BR-117); the G-89 canon row the worked example — each slice the golden + the failure pack (the JOURNAL_RULES discipline).
3. **Recognition + amendments** — CLOSED (W-322, re-proven W-331 the standing battery w322 21 GREEN + G-92): «milestone and over-time schedules recognize per rule; amendments shift future slices only — posted history is immutable (amendment test pinned)». The IFRS-15 five-step operational layer BOUND OVER the standing register (contract = the source-document link · obligations = the obligation-labeled grid lines · transaction price = the amount · allocation = the line weights · recognition = the period-run — no new table, no second authoring path, no second posting path); the recognition entry DR the contract-asset/unearned clearing position / CR revenue per period; the FUTURE-ONLY amendment test PINNED — a rule change shifts future slices only, the posted grid immutable (D-05/BR-118); the G-92 canon row the worked example.
4. **Prepaid** — CLOSED (W-323, re-proven W-331 the standing battery w323 25 GREEN + G-90): «amortization slices post DR expense / CR prepaid with the coverage balance report tying to the schedule grid». The supplier-invoice-line prepaid flag routes the flagged line's net to the prepaid-asset account at posting (never the expense account — the legs ride the supplier-invoice posting's own journalLines array into the standing PostingService); the PREPAID_EXPENSE kind coverage grid amortizes DR expense / CR prepaid per slice; the coverage balance report ties to the grid; the G-90 canon row the worked example.
5. **Accrual pair + the close checklist** — CLOSED (W-324, re-proven W-331 the standing battery w324 21 GREEN [db 3 + unit 18] + G-91 + the PERIOD_CLOSING §2b checklist section): «the accrue-at-close/reverse-next-period pair posts both legs exactly once each; the close checklist section renders over seeded fixtures». The exact mirror: the reverse leg the posted accrual's debits ↔ credits (Σ DR = Σ CR), both legs exactly once each (the `reverse_{YYYYMM}` single-use pairing law, BR-119); the approval path riding the EXISTING submit → approve → post machinery from DRAFT; the close-checklist section THE SIXTEENTH review item — rendered over seeded fixtures (the W-331 re-pin: the gift-card close-checklist 15 → 16 at the claim site, the e1-pos-retail re-prove 60/60); the G-91 canon row the worked example + the wording repair re-verified against the 0267 migration source before the canon edit.
6. **Recurring generation + standing orders** — CLOSED (W-325 + W-326, re-proven W-331 the standing batteries w325 20 GREEN [3+17] + w326 23 GREEN [3+20]): «templates generate invoices idempotently per period key (concurrent double-fire is a graceful skip — the `contract_invoices` precedent test generalized); standing orders respect their commitment caps with over-release typed rejections». The generic template register (never tied to a service contract — the contract-bound recurring billing stays the shipped 012/019 machinery) + the append-only run ledger: the replay the graceful skip, the concurrent double-fire the same; the standing orders the MAX-COMMITMENT CAP with the over-release typed rejection (the blanket_orders mirror) + the retry-not-skip failure law (the cursor never silently skips a period).
7. **Subscription depth** — CLOSED (W-327, re-proven W-331 the standing battery w327 14 GREEN): «metered usage rates into invoice lines only against priced plan lines (unrated usage queues, never guesses); escalation and renewal repricing round-trip on seeded contracts». THE METERED RATING FLOOR — D-07/BR-120: usage rates ONLY against priced plan lines, the unrated queue never a guess; the escalation clauses [indexed or fixed-step, effective-dated] through the 0271 additive migration — the chain 270 → **271**, the escalation columns verified live 7/7 + 5 CHECKs + the partial index at the chain-from-zero ×2; the renewal repricing extending the shipped RENEWED contract-copy flow — the round-trip on seeded contracts.
8. **Contract balances + RPO + the 048 interface** — CLOSED (W-328, re-proven W-331 the standing battery w328 21 GREEN [4+17] + G-93): «recognized-vs-billed derivation produces the contract asset/liability register and the RPO disclosure; the 048 interface contract is documented and honored when progress fixtures exist». The asset case [L2-14: recognized 4,000 − billed 3,000 → CONTRACT_ASSET 1,000.0000 — satisfied-but-unbilled]; the liability case [L2-17: billed 12,000 − released 2,000 → CONTRACT_LIABILITY 10,000.0000, the deferred substrate's outstanding EXACTLY]; the ZERO case stamps NOTHING (the nil position disclosed honestly by its absence); the append-only computation stamps (D-03 — the register IS the history, the latest stamp deterministically winning); the RPO disclosure fold (the transaction price allocated to UNSATISFIED obligations with expected timing); the 048 interface D-15 honored: the reconcileProgressCertificate hook — a tie renders the honored certificate into the stamp's computation jsonb, a disagreement the typed PROGRESS_CERTIFICATE_MISMATCH refusal naming BOTH figures, fail-closed (OUTPUT-METHOD CONSISTENCY, L2-15's alignment rule from the 048 side); the G-93 canon row the worked example.
9. **House gates** — CLOSED (W-331, the full battery — §3 below): the CR-36 a…g set at the extended base — a the chain 271 ×2 + parity (catalog 535, the drift 512 = 512) · c the A1–A10 re-proof at the 535 head + the family teeth (the exactly-once teeth · the amendment teeth · the rating-floor teeth) · d typecheck 8/8 + lint 8/8 + the unit battery 4,772/460 files · e docs:validate 35/35 · f the THREE family flags' plan grants + the entitlement materialization (the flags verbatim in the chain proof) · g the OFFLINE_CAPABILITIES_MATRIX row #49 (registers server-side; read feeds additive; offline writes N/A-recorded; the mobile dictionaries 371 UNCHANGED).
10. **Completion report + status flip + archive** — CLOSED (this wave + W-333): this completion report + the triple flip (the phase-doc header → COMPLETE · the IMPLEMENTATION_STATUS row 782 → COMPLETE · NEXT_ACTION → the v3.1 disposition: **THE v3.1 PROGRAM COMPLETE** — both planes) + the docs canon (CHANGELOG + CURRENT_STATE) + the closure gates re-run after the flips + the archive `ERP_PLATFORM_PHASE068.zip` + the tag `phase/068` (OA-07).

## 3. The battery scope map (the closure's evidence — the W-331 gates envelope + the closure's own re-runs)

The W-331 envelope `audit-evidence/phase068-w331/` (~155 files at the wave's
commits): **THE DB SWEEP GRAND TOTAL 7,261 GREEN** — the effective **111/111**:
the Phase 0 standing writer-suite batteries **213** (the TEN 068 engines
standalone-first: w320 allocation 31 · w321 deferred-revenue 22 · w322
recognition 21 · w323 prepaid 25 · w324 auto-reversal 21 [db 3 + unit 18] ·
w325 recurring-invoices 20 [3+17] · w326 standing-orders 23 [3+20] · w327
subscription-depth 14 · w328 contract-balances 21 [4+17] · w329 goldens/RLS 15
[8+7]) · the Phase 1 standing isolates **132** (20/20) · the Phase 2 chain
**271** from zero ×2 (both CHAIN_271_APPLIED with the 0270 grants + flags +
seven-tables proof live both runs) · the Phase 3 chunks **6,916** (chunk-smoke
**3,018** at the 535-table head [the A1–A10 generated tenancy suite + the
migrations re-apply] + the 27 a/b/c/d chunks 3,338 + the e-parts e1–e51 560,
the SIX 068 e46–e51 = 28) — every count the green part log's own parsed
summary "Tests N passed (N)" + "VERDICT=GREEN(exit=0 summary=0)"; the FOUR
REDs (the three lag classes + the soak flake) repaired at the claim sites with
dated notes + re-proven 146/146 · 190/190 · 60/60 + the flake discharged 1/1
per the W-298 protocol → the effective 111/111; the sweep coverage closes
**501/501 live `src/__db__` spec files exactly-once** (the 109-part structure
= the 93 W-315 keys retained byte-identical + the TEN 068 standing parts
w320–w329 + the SIX 068 e-parts e46–e51). The unit battery **4,772/4,772
across 8 packages / 460 files** (api 2,719/199 · web 1,186/200 · mobile
398/28 · desktop 274/16 · contracts 73/3 · ui 48/3 · domain-core 38/6 ·
sync-core 36/5; the attempt-1 PATH false-start disclosed — zero tests ran,
attempt 2 the verdict) · typecheck 8/8 (the api at the house heap-4096 shape
— the instructed 2560 aborted rc=134 V8 heap-limit SIGABRT, re-proven rc=0 at
4096 in 45s, the full disclosure trail; the web's two W-330 TS2339 repaired
in-increment + re-proven green at heap-2560) · lint 8/8 (0 problems) · **THE
CLIs 20/20** (docs **35/35** · id-ledger 0 errors/0 warnings — **G 92 · INV
45 · BR 120** · 11 phases 0 ids · 68 phase docs [95 claims / 2,517 refs] + the
self-test probes ALL OK · drift **512 = 512** · i18n **12,446 = 12,446** +
mobile **371** · check-rls OK **535 catalog tables** at the scratch-16135
shape · depcruise 0 violations at **3,771 modules/28,126 deps** ·
history-secrets 0 violations · **17,671 allowlisted** · 213/714 commits
coverage asserted EXACT · the ROUTE_PERMISSIONS `toHaveLength(2_024)` pin
17/17 · deps 11 manifests 0/0 · observability 19/11/37 · desktop-shell +
mobile-shell PASS · mobile-tokens 130/130 + 50/50 · token-contrast all AA ·
no-fabricated-rates 63 files/16,150 lines zero literals · manifests 13/13 ·
capabilities rows 25 PASS/3 DEFERRED/21 n-a · ui-catalog 39↔62 green) · THE
THREE BOUNDARY NEGATIVES proven (the apps-web→apps-api import fixture
rejected — enforcement active · the four UI rules fail their fixtures · the
i18n parity checker fails its drifting fixture) · the preview restored
(localhost:3000 → 200).

## 4. The honesty record (every catch disclosed + repaired + re-proven in the same increment — the W-226/W-244/W-298 discipline)

**THE SEVEN CATCHES OF W-331** (the full account in
`audit-evidence/phase068-w331/README.md` §THE CATCH LEDGER, every RED
first-run archived beside its green twin):

- **[1] THE CHROMIUM CLASS** — `chromium_headless_shell-1248` absent on the
  fresh container (the W-315 [f] purge class). Repair: provisioned via
  `playwright install chromium-headless-shell`. Re-proof: the zatca-qr-decode
  battery 3/3 GREEN.
- **[2] THE DI-METADATA TRANSFORM ROOT FIX + THE THREE UNMASKED LATENT BUGS**
  — vite 7.3.7/vitest 3.2.7 never pass `emitDecoratorMetadata`
  (`transformWithEsbuild` whitelists `experimentalDecorators` only + vitest's
  config layer rebuilds the esbuild option keeping target) →
  `apps/api/vitest.decorator-metadata.ts`, TypeScript's own transpileModule
  as a shared vite plugin, ZERO new deps, mounted with `esbuild:false` across
  the three vitest configs — the fix's own verification then surfaced THREE
  pre-existing latent full-AppModule-boot bugs the metadata-less era had
  masked (all equally present in the production dist), all repaired per the
  module's own precedents: TaxCalendarService's unresolvable InboxService
  param (the inbox CONSTRUCTED, the registry-service precedent) ·
  CardsService's import-type-elided ExpenseService token (the value import)
  · the W-330 reporting boot-set lag (the three 068 keys into
  KNOWN_PERMISSION_KEYS — the W-189 class's FOURTH occurrence). Re-proofs: the
  three previously-crashing full-AppModule specs 39/39 + the repaired
  families tax-calendar 4/4 + cards 6/6 + reporting 42/42 + pack-wiring 5/5 +
  the no-regression set (RLS 7/7 · accrual goldens 8/8 · the units 65/65) +
  the esbuild:false timing disclosure (≈+1.8s on the 65-test transform-dominated
  run — no >2× degradation).
- **[3] THE PIN-LAG SITES** (the 067 W-315 [b]/[c] classes verbatim): the
  SEVEN spec files re-pinned with dated notes — `api-key-lifecycle` 503→512 ·
  `identity-flows` ×3 (the catalog 512 · the viewer walk 52→54 · the :986
  read-key flip — the viewer DOES hold both 068 read keys, the 066 ifrs
  precedent) · `ux-foundation` 512 · `localization-foundation` 512 ·
  `ai-foundation` 512 · `growth-foundation` the full chain re-pin 266→271 +
  512 — PLUS the gift-card-liability close-checklist **15→16** (the W-324
  review item, caught live mid-sweep). Re-proofs: chunk-a2 **146/146** ·
  chunk-a6 **190/190** · e1-pos-retail **60/60**.
- **[4] THE SOAK FLAKE DISCHARGED** — the triple 8 → 10 → 4 at the one t=61s
  sample (the W-298 discharge signature 10 → 7 → 3 verbatim; lastDepth=0 +
  dead-letter 0 + 5xx=0 + flat heap in every attempt = no runaway, no leak).
  No spec change; the attempt-3 solo re-prove GREEN 1/1 — CLOSED as a flake,
  NOT a W-331 catch.
- **[5] THE WEB TS2339** — the W-330 wave's own typecheck gap (c0316d17's
  heavy-gate [9a] ran the api typecheck only; the web typecheck never invoked
  at its own wave) — CAUGHT by this sweep's first 8/8 typecheck: 2 × TS2339
  at `accrual-balances-board.tsx:93`. Repair: the behavior-preserving
  `in`-narrowing + the now-dead `releasedFace` prop removed (the TS6133
  probe first). Re-proofs: the web typecheck EXIT=0 at heap-2560 + the
  accrual nav-rows spec 7/7 + the full web lint zero problems.
- **[6] THE HEAP-4096 SHAPE** — the instructed heap-2560 api leg aborted
  rc=134 (V8's own heap-limit SIGABRT at tsc RSS 2.64Gi; NOT the OS
  OOM-killer); the house law at this HEAD is heap-4096 (the W-330 gates'
  own disclosure + env-repairs.log L236 — the same class disclosed at
  W-329/W-330). The deviation disclosed + the re-proof at 4096 rc=0 in 45s.
- **[7] THE BATTERY PATH FALSE-START** — attempt 1 died in ~1s, every
  package rc=127 `pnpm: command not found`: the nohup'd `bash -c` child did
  NOT inherit the parent session's exported PATH. ZERO tests ran; nothing
  measured; NOT a test verdict. Repair: the relaunch with the PATH export
  moved INSIDE the nohup'd script. Re-proof: attempt 2 — the full 8/8 ·
  4,772/460 battery.

**THE WAVE-LEVEL CATCH RECORDS** (each disclosed + repaired + re-proven in
its own increment — the per-wave envelopes `audit-evidence/phase068-w319…w330/`):

- **W-319 the four honesty items**: the ID-LEDGER RESERVATION-ROW ELLIPSIS
  (the checker's range-row skip rule silently skipped the 068 row — re-worded
  "W-320…W-328" → "W-320 through W-328", the re-run parses 11 phases / 9
  ids) · the gate-9 unit invocation flag (`--concurrency=1` an unknown
  vitest option — the CAC error, never a test verdict; re-run without it,
  9 tests passed) · the gate-2b standalone script's relative require URL
  (module-not-found when run from /tmp — corrected with the absolute file
  URL; check-rls OK 535) · the 0270 grants block first draft (the NINE
  INSERTs split per-statement with the ON CONFLICT only on the last —
  re-authored to the 0265 pattern verbatim BEFORE any gate ran, the
  authoring-time catch).
- **W-320/W-321/W-322** — the writer waves ran their own gates clean (the
  envelopes carry the logs; the W-331 standing batteries 31 + 22 + 21 GREEN
  the re-proof on the final tree).
- **W-323 the repair records**: the typecheck's two first-run shapes
  (the unused mock binding + the cross-loop terms narrowing — repaired,
  EXIT=0) · the accounting spec's first seed did not tie (12,000 over a
  3-slice grid — **the fold's own completeness law refused it typed**, the
  design working; re-seeded to the honest 3,000-over-Jan–Mar window) · the
  ROOT eslint surface's ~20 PRE-EXISTING boundary errors on the touched
  purchasing files (proven pre-existing at the clean parent HEAD by a
  git-stash re-run — the gates' lint shape is the apps/api cwd invocation,
  zero problems). No catches in the engine math.
- **W-324 the repair records**: the DB spec's first run caught TWO shapes
  (the previous agent authored payload + spec but timed out before ever
  running them — first-run catches, not regressions): the spec's
  `reverse:2026-01` assertion an IMPOSSIBLE shape at the 0011 CHECK band
  (`^[a-z_][a-z0-9_]{1,29}$` — no colons, no hyphens; the domain's own
  `reverse_{YYYYMM}` the correct shape, the spec assertion aligned +
  disclosed) + the close-run scan listing templates ONLY by next_run_date in
  the window (the cursor-honoring repair) — plus the unit-plane repairs
  re-proven in the same increment.
- **W-325 the repair records**: the payload authored by the prior agent but
  never run before the wave's gates (the W-324 disclosure class) — the
  typecheck's two TS6133 unused declarations (`DATE_RE` the dead local
  regex — the `recurringIsoDateFloor` domain floor owns the date validation ·
  `RUN_2` a fixture never asserted) — both removed; typecheck EXIT=0; the
  unit spec 17/17.
- **W-326 the repair records**: the unit battery's first run 4 failing
  assertions (16/20) — three arms asserted the standing family's own typed
  error where the delegated W-325 floor surfaces the sibling's contract
  (`requireCycle`/`recurringIsoDateFloor` throw
  `RecurringTemplateInputInvalidError`), the raced-cap arm's disambiguation
  fixture carried a cursor making the second assertion a no-op — repaired
  in-increment + re-proven.
- **W-327 the repair records**: the lint's first run caught one ADR-0009
  violation (`escalation-ladder.ts:183` used `Math.floor` — the
  `no-restricted-properties` floor; repaired to the Decimal floor,
  `new Decimal(months).div(cadenceMonths).floor().toNumber() + 1`, the
  free-goods-service precedent shape; lint zero problems on ALL 16 touched
  files + the unit spec 14/14 + typecheck EXIT=0) · the colocated DB family
  (crm billing + deferral) RED — the pre-existing full-AppModule DB-boot
  drift (the DI-metadata class W-331 then owned at the root), SIDESTEPPED
  by the narrow-store module shape at W-326/W-328 with the fix obligation
  discharged at W-331 stage-1.
- **W-328 the repair records** (the five, the full account in the wave
  envelope): the DB spec's first run crashed at its own fixture graph (the
  spec read `recognition.id` while the service returns
  `{ schedule, lines }` — repaired `recognition.schedule.id`) · the second
  run exposed the INV-009 control-account refusal (the REVENUE_RECOGNITION
  schedule's debit was the AR_CONTROL account — the posting engine refuses
  a control-account journal line without a partner; the debit → the 2130
  accrued account, the contract-asset face) · a third trivial round (the
  append-only history walk's 1 + 2 = 3 stamps — the register IS the history)
  · the lint's three dead imports · the typecheck's genuine typing defect in
  the new pure domain (the RPO fold pushed onto a readonly array — TS2339
  ×2; the mutable internal accumulator behind the readonly public shape,
  typing-only) · the author's own in-increment catch (the store's
  insertSchedule named an updated_by column the register does not carry —
  caught by the wave's own first real-PG run).
- **W-329 the repair records**: the RLS suite's first run RED 7/7 (the row
  ids captured at DESCRIBE-COLLECTION time — the id-probes ran `WHERE id =
  NULL`, the earlier arms had passed VACUOUSLY; the captures moved LAZILY
  inside each `it` callback) · the in-session citizenship catch (the
  fixtures bound to the shared test-db TENANT_A/TENANT_B pair would break
  identity-isolation's exact per-table counts whenever the isolation dir
  chunks together — repaired: the DEDICATED W-329 owner/neighbor pair;
  re-run ×3 GREEN 7/7) · the typecheck's TS6133 (the unused variant param —
  repaired in the one trivial round).
- **W-330 the repair records**: the §2 group-count reader-copy lag (13 → 21,
  the stale-comment repair) + the completion session's THREE first-run REDs
  (the TS1109 union-terminator syntax error · the two-spec catalog lag ·
  the shared-fixture catalog lag in DB batch 2) — ALL caught by the
  session's own gates, repaired at the minimal claim site, re-run GREEN ·
  the heap-4096 stand-in shape disclosed with the W-331 house-shape re-run
  obligation (discharged at W-331 [6]).
- **THE PREVIEW RESTORATION** (the W-331 closing act): the preview had been
  DOWN since ~04:10 UTC (the earlier restart crashed — `bun install` had
  never completed on the fresh container). Restored per the recorded
  procedure (bun install → db:push → next dev on :3000) with a self-healing
  supervisor standing guard (the container deletes `node_modules` between
  agent tool calls — the supervisor's reinstall+restart loop the standing
  mitigation, disclosed).

**THE STANDING FENCES HELD** (the master plan §8): NO new INV claims (INV-046
stays free — لا كتابة خارجها) · NO second registers where reuse is the law
(the W-320 ONE multi-consumer periodic-allocation register with the six-kind
ladder serves 066/067/068 together — D-14; the 066/067 schedule interfaces'
WRITER side delivered, their existing surfaces consumed read-only) · NO
posting outside the engine (D-04 — every 068 posting rides the ADR-0006
seam; the standing orders generate through the STANDARD authoring chain;
the accrual reversals through the standing PostingService) · NO destructive
migration (the `recurring_journals` + invoice-line + service-contract
extensions additive with zero reshape; the append-only floors D-03) · NO
plans.price_amount mutation (OQ-002 — the PLACEHOLDER floors untouched) ·
NO public/mobile surface (PUBLIC_ROUTES 39 UNCHANGED · mobile 371 UNCHANGED —
the CR-36 g N/A-recorded row #49) · the standing zips NEVER re-archived
(أرشفة الأرشيف ممنوعة — W-333's zip excludes every standing zip).

## 5. The handoff

**THE v3.1 PROGRAM COMPLETE** — with PHASE-068's delivery the v3.1 program
closes: **066 (the IFRS measurement family) + 067 (the IFRS ownership
family) + 068 (the accrual engine) all delivered** — the roadmap's **34
phases ALL COMPLETE** (the stages 12–15 closed at 065; the v3.1 thirds
066/067/068 now on top). No next-eligible phase exists — NEXT_ACTION holds
the PROGRAM COMPLETE disposition; whatever comes next is the owner's own
direction, never auto-started.

**The schedule engine is the substrate any future phase consumes**: the
`allocation_schedules` register with its six-kind ladder (DEFERRED_REVENUE ·
REVENUE_RECOGNITION · PREPAID_EXPENSE · SBP_VESTING · GRANT_TIME_RELEASE ·
PROVISION_TIME_RELEASE) is the writer side of the documented 066/067
interfaces — the SBP vesting recognition, the grant deferred-income
amortization, and the provision time-release can each swap the MANUAL
fallback for the engine without journal-shape changes (D-06/D-14 — the
same-journal fallback suites the proof at 066/067). The recurring-generation
engine (templates + standing orders + the subscription depth) emits the
standard overdue/notification events the 039 dunning ladder and the comms
hub already consume. The contract-balance derivation surfaces the IFRS-15
presentation figures directly over the schedules (L2-14/L2-17 closed; the
048 progress-certificate interface documented + honored, parallel-safe).

**The carried open items — UNCHANGED by this closure** (the 065
post-program backlog + the 066/067 transfers, each the owner's own act):
the live-provider configuration (the owner's own operational act) · the
Tafqeet native-reviewer sign-off (PENDING — the legal line stays gated on
the sign-off record) · the JoFotara GATE's owner-driven live path · the
hardware acks/TestFlight · the hosted-load obligations · the SOC 2/ISO
27001 readiness-matrix generator · the OQ-002 pricing decision (the
PLACEHOLDER floors — the plans.price_amount tables never mutated) · the
optional DF-40/DF-42 marketing-website follow-ups (noted in the backlog,
never committed).
