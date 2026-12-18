# PHASE-066 Master Plan — IFRS Advanced Compliance I — Measurements & Provisions (الامتثال المتقدم ١ — القياسات والمخصصات)

Owner: orchestrator (main agent). Phase doc: `docs/implementation/phases/PHASE-066.md`
(T-01…T-12 are the canon task spine; this plan keeps those numbers, adds T-00 the
master plan — the W-267/W-285 precedent — AND ONE plan-own task family: the ECL
engine, disclosed at D-00 because the phase doc §2.10's scope [the v3.2/CR-50
extension] has NO canon task row; never a silent scope drop).

Register: CR-42 · Wave 3 / Stage 14 (COMPLETENESS_ROADMAP §3/§6.5 + the v3.1
consolidation) · the evidence base: L2-01 (IAS 24) · L2-02 (IAS 20) · L2-03
(IFRS 5) · L2-04 (IAS 40) · L2-05 (IFRS 3 goodwill measurement side) · L2-11
(IAS 37) · L2-13 (IAS 36) · L2-19 (IAS 1) + **R-01 (IFRS 9 ECL — the v3.2/CR-50
owner-added extension, "the strongest remaining accounting gap")**.

Authority chain: PHASE-066.md → [CR-42](../docs/planning/COMPLETENESS_REGISTER.md)
+ [ID_LEDGER §2](../docs/planning/ID_LEDGER.md) (the 065–068 row says "none
claimed" — **066 now claims its own at the writer waves** [D-09]: the goldens
G-81…G-84 + the BRs BR-109…BR-113, each ATOMIC with its writer — لا كتابة
خارجها) → the delivered baseline (PHASE-026 the fixed-asset register +
revaluation machinery · PHASE-039 the warranty liability · PHASE-053 the
forecasting feed + segment/analytic depth · PHASE-054 the intangibles register +
the TP extracts X-13 · PHASE-058 the risk register L1-18 · the 062 changelog
substrate) → the standing house laws (the posting-engine monopoly · the
REQUIRES_VERIFICATION discipline inherited from the compliance matrices · the
F1 underscore law for feature keys · the W-170 parsed-verdict law · the
heap-2560/`--concurrency=1`/preview-stopped memory law).

**The dispatch (this session, the owner's own words):** «قم الان بالتحقق من
المستودع … ومن ان المرحلة PHASE-065 تم انجازها بدون اي اخطا او فجوات ثم ابدا
تنفيذ المرحلة PHASE-066 وعند الانتهاء من اي خطوة ادفعها الى المستودع» — the
065 verification VERIFIED (§0a), the 066 execution dispatched, every step
pushed at its own commit.

## 0a. THE LOCAL = REMOTE VERIFICATION (the standing law — this session's FIRST act, before the first line)

- **The remote = the single source of truth** (`git ls-remote origin`):
  `refs/heads/main` = `287c4511…` AND `refs/tags/phase/065` = `287c4511…` —
  the closure archive head pushed, the tag on the remote, the fresh local clone
  at the same `287c4511`, the tree clean. **VERDICT: PHASE-065 delivered
  without errors and without gaps — the phase opens on the delivered head
  `287c4511`.** (This session's container was RE-PROVISIONED — the
  `/home/z/ERP_Sys` clone re-created from the remote; the standing
  fresh-container protocol honored: corepack shim pnpm 9.15.9 / node v24.23.0 /
  `pnpm install --frozen-lockfile` 24s.)
- **The archive verified on disk:** `ERP_PLATFORM_PHASE065.zip` present,
  44,091,954 bytes — 9,552 members, ZERO directory entries (FLAT), ZERO nested
  zips (أرشفة الأرشيف ممنوعة — the THIRTY-SECOND standing zip), COMMIT_HASH =
  `ab159e51…` (the closure head, verified first, the OA-07 law).
- **The wave ledger verified:** W-267…W-284 = the master plan `f0bcce93` → the
  foundation `1fb7040b` → … → the full gates `e1ab910e` → the closure
  `ab159e51` → the archive + tag `287c4511`; the TEN acceptance criteria + the
  final criterion ALL CLOSED in `reports/PHASE-065-COMPLETION.md`; the triple
  flip verified (NEXT_ACTION → the program closure · CURRENT_STATE · CHANGELOG
  · IMPLEMENTATION_STATUS row 779 → COMPLETE — **Blueprint v3.0 complete
  31/31**); the evidence envelopes `phase065-plan/` + `phase065-w268/` …
  `phase065-w284/` present (18 dirs).
- **The standing fast gates re-run THIS session at the delivered head**
  (every line the live output, logged in
  `audit-evidence/phase066-plan/verification-065-closure.log`):
  docs:validate **35/35** · id-ledger **0 errors** (implemented **G 79 ·
  INV 45 · BR 108**; reservations 8 phases / 0 ids) · permissions-drift **483 =
  483** · i18n-parity **11,778 = 11,778** no empty values · mobile-i18n
  **371 = 371**. The W-282 full-gates envelope remains the standing evidence
  for the DB sweep **6,614 GREEN** + the battery **4,091** + typecheck/lint
  8/8 (the standing law: the full battery rides the phase's own gates waves;
  the fresh container re-provisions embedded-postgres before any DB window —
  the chromium-class recall).

## 0b. The honest inventory (bound at implementation start)

The standing constants at the delivered head `287c4511` (= the tag
`phase/065`): the migration chain **248** (the next free slot **0249**) ·
the entity catalog **504** · TENANT_TABLES_REGISTRY **466** · the
permissions drift **483 = 483** · ROUTE_PERMISSIONS **1,822** ·
SESSION_ROUTES **74** · PUBLIC_ROUTES **39** · NAV_ITEMS **209 (18 groups)**
· the report registry **164** (the window **65**) · i18n **11,778 = 11,778** +
mobile **371** · the unit battery **4,091 standing** · the DB sweep **6,614
GREEN** standing at the 065 close · the id-ledger implemented **G 79 ·
INV 45 · BR 108** (G-80 EXCLUDED BY DESIGN — the 063 shift's own record;
**the next free G is G-81; the next free BR is BR-109; the next free INV is
INV-046 [no INV claimed this phase — the fences §8]**) · the standing zips
**THIRTY-TWO** (034_FINAL…065). The plan's binds below are PLAN-TIME; the
live journal/CLIs are the authority at every window (the 065 D-01 precedent).

## 1. The settled readings (D-00…D-16)

- **D-00 — THE TASK SPINE:** the canon tasks T-01…T-12 ride verbatim, in
  order, one wave each. The phase doc §2 carries TEN scope items but the
  canon task table has rows for nine of them (items 1–9) — **item 10 (the
  ECL allowance, the v3.2/CR-50 owner-added extension) has NO canon task
  row** (the task table was authored at v3.1; the ECL scope landed in
  v3.2 after it). The plan adds ONE plan-own task family — **T-13 (ECL)**
  — landing after T-08 (going concern) and before T-09 (disclosures), so
  the disclosure contracts + the goldens + the web board see the ECL
  family whole. Disclosed here, never silent (the CR-47 gap-intake law:
  scope knowledge living only in a conversation is a defect).
- **D-01 — THE MIGRATION ENVELOUPE:** 0249…0253 (five slots, strictly
  increasing, `_journal.json` + the Drizzle mirrors + the
  `infra/db/migrations.ts` manifest pin in the same increment — the 065
  four-slot precedent): 0249 the estimate family core (related_party_
  relations, government_grants, provisions, provision_movements,
  contingencies) · 0250 the impairment family (cgus, impairment_tests,
  goodwill_records + the assets additive columns for HFS/IP) · 0251 the
  going-concern assessment register · 0252 the ECL pair (ecl_runs,
  ecl_rates) · 0253 the data-only grants block (the ELEVEN keys + the TWO
  feature flags + the role-template grants + the plan array_cat — the
  0239 pattern verbatim). Exact table-to-slot binding settles at T-01's
  authoring; the live journal is the authority.
- **D-02 — THE ELEVEN TABLES:** the phase doc §4's nine
  (related_party_relations, government_grants, goodwill_records, cgus,
  impairment_tests, provisions, provision_movements, contingencies,
  going_concern_assessments) + the §2.10 ECL pair (ecl_runs, ecl_rates) =
  **ELEVEN tenant-scoped registers** (the catalog 504 → **515**;
  TENANT_TABLES_REGISTRY 466 → **477**; the drift 483 → **494**). ALL
  ELEVEN ride `apply_tenant_policy` + the A1–A10 family (the tenant-plane
  law — IFRS registers are the tenant's own compliance data; there is NO
  platform-plane register this phase, disclosed).
- **D-03 — THE APPEND-ONLY FLOORS:** provision_movements + impairment
  tests' result rows + ecl_runs are FACT ledgers — INSERT + SELECT only,
  NO app-role DELETE (the 065 growth-ledger law); corrections are
  reversing movements, never edits (the no-last-write-wins law). The
  registers themselves (relations, grants, cgus, goodwill, provisions,
  contingencies, assessments, rates) carry RETIRED/CLOSED terminals as
  UPDATEs, never deletes.
- **D-04 — THE POSTING-ENGINE MONOPOLY (held):** every measurement
  posting — the HFS write-down, the impairment loss/reversal, the grant
  recognition/forfeiture, the provision add/use/release, the ECL
  charge/release — rides the EXISTING posting engine (journal lines +
  the ADR-0006 seam), NEVER a direct journal INSERT. The goldens G-81…G-84
  document the exact line shapes (worked examples + failure packs per the
  JOURNAL_RULES discipline).
- **D-05 — THE REQUIRES_VERIFICATION LAW (the phase's highest risk —
  the phase doc §7's own mitigation):** no fabricated rate or assumption
  EVER posts. Every tenant-entered estimate (VIU discount rates, ECL
  loss rates, provision measurement bases) carries a source-evidence
  field (a documented citation) — the **worksheet mode refuses to post**
  without it (the typed error; the no-fabricated-rates CLI's own class).
  Frameworks (the IAS 24 relation taxonomy, the IAS 37 provision types,
  the IFRS 5 criteria checklist, the IAS 36 indicator checklist) are
  built from the standard's own criteria; the numbers are the tenant's
  own with evidence.
- **D-06 — THE 068 SCHEDULE INTERFACE:** the grant deferred-income
  amortization + the provision time-release PREFER the PHASE-068 schedule
  engine (NOT_STARTED) — the interface is the documented schedule
  contract; **066 ships the MANUAL RELEASE fallback with the same
  journals** (the phase doc §3's own letter: "066 may ship with manual
  release if 068 lands later"). Never a blocker (the fences §8).
- **D-07 — THE GOODWILL SEQUENCING NOTE:** the goodwill register +
  CGU-allocation + annual-test machinery ship HERE; **the balances
  populate only when 067 records business combinations** (the L2-05
  disposition's own note). The register ships empty-capable — the annual
  test runs over zero goodwill with an honest no-balances result (never
  a fabricated opening balance; the D-05 law).
- **D-08 — THE DISCONTINUED-OPERATIONS SPLIT:** the income-statement
  presentation split rides the EXISTING statement engine (a presentation
  extension over the HFS status — no new source tables beyond the status;
  the phase doc §2.3's own letter).
- **D-09 — THE ID-LEDGER CLAIMS (each ATOMIC with its writer wave —
  لا كتابة خارجها):** the goldens **G-81** (the impairment loss posting)
  + **G-82** (the impairment reversal, capped) + **G-83** (the provision
  addition/use/release movements) + **G-84** (the ECL charge/release) —
  four goldens (the phase doc §4 names the first three families; the ECL
  pair is the §2.10 extension's own — disclosed); the BRs **BR-109**
  (the impairment reversal cap: never above the carrying-value-absent-
  impairment) + **BR-110** (the provision recognition gate: the
  present-obligation checklist complete before any recognition posting)
  + **BR-111** (the grant forfeiture flip: forfeiture reverses the
  recognition method's posted pattern) + **BR-112** (the HFS reversal
  cap: limited to the prior write-down) + **BR-113** (the ECL worksheet
  law: no rate without source evidence — the D-05 law at the ECL
  plane). NO INV claimed (INV-046 stays free; the measurement family
  needs no new invariant — the posting-engine monopoly INV-001 + the
  no-last-write-wins laws already cover it, cited not re-numbered).
- **D-10 — THE PERMISSION KEYS: ELEVEN, not ten** — the phase doc §4's
  ten (ifrs.related-parties.manage · ifrs.grants.manage ·
  ifrs.held-for-sale.manage · ifrs.investment-property.manage ·
  ifrs.goodwill.manage · ifrs.provisions.manage · ifrs.impairment.manage
  · ifrs.impairment.approve · ifrs.going-concern.manage ·
  ifrs.disclosures.read) + **ifrs.ecl.manage** (the §2.10 extension's
  own console act — the matrix row disclosed at D-00's class). Hyphens
  in PERMISSION keys are the standing codebase convention
  (localization.country-packs.manage · reports.ar-alloc.read — grep
  verified); the F1 underscore law binds FEATURE keys only:
  **ifrs.measurements** (business + enterprise) + **ifrs.disclosures**
  (enterprise) — both clean. ROLE GRANTS: the IFRS family is
  tenant-plane accountant work — the OWNER + ACCOUNTANT templates get
  the manage/read keys per the matrix §3 law (the SoD split:
  ifrs.impairment.approve rides OWNER only — the approver ≠ the author
  class; ifrs.disclosures.read rides the VIEWER template too). The
  drift 483 → **494** (zero-drift from the first increment, seed =
  matrix = catalog, both sides together — the 0152/W-134 lesson).
- **D-11 — THE REPORT CONTRACTS: FIVE, not four** — the phase doc §4's
  four (ifrs.related-party-disclosure · ifrs.provision-movements ·
  ifrs.impairment-summary · ifrs.going-concern) + **ifrs.ecl-matrix**
  (the §2.10 letter: "the matrix rendered as a report contract"). The
  registry 164 → **169** · the window 65 → **70** (CR-36; every
  contract bilingual + ⌘K + the plane marker law — all five are
  tenant-plane `plane: "tenant"`).
- **D-12 — THE WEB WORKSPACE:** ONE IFRS compliance workspace section in
  the tenant web console (the registers + the tests + the disclosures +
  the ECL board), NAV_ITEMS 209 → the exact count bound at T-11's
  authoring (the D-12 nav law: NAVIGATION_MODEL §1.24 + the count block +
  the nav-icons registry-coverage guard — the W-279 class never re-hits).
  ROUTE_PERMISSIONS 1,822 → the exact band bound at T-11 (the routes
  ledger's every change carries its dated note). PUBLIC_ROUTES +
  SESSION_ROUTES UNCHANGED (no public IFRS surface — all five screens
  ride the authenticated tenant console).
- **D-13 — THE AGING FEED:** the ECL computation rides the EXISTING
  `ar.aging` machinery's own buckets (never a second aging derivation —
  the DATA-SLOT law); the matrix multiplies the tenant's evidenced rates
  × the aging folds inside the SQL, and the run posts through the
  engine as ONE journal per run (the charge or the release vs the
  standing allowance balance).
- **D-14 — THE WARRANTY FORMALIZATION:** the provisions WARRANTY type
  formalizes the PHASE-039 warranty liability — the existing 039
  warranty_rows feed the provision register through a derivation, never
  a re-post (the 039 liability stays posted; the provision register
  VIEWS it as its warranty line, the D-15 tie class — reconciled, never
  duplicated).
- **D-15 — THE CGU APPROVAL GATE:** CGU definition changes require the
  ifrs.impairment.approve authority + movement history on the allocation
  (the phase doc §7's own mitigation — arbitrary CGU splits distort
  impairment); the allocation history is an append-only audit trail.
- **D-16 — THE GOING-CONCERN LINKAGE:** the assessment template links
  to the PHASE-058 risk register (L1-18) rows + the PHASE-053
  cash-flow-forecast evidence; the material-uncertainty draft surfaces
  in the disclosure pack — the drafting surface is bilingual content,
  never an auto-generated number (the D-05 law).

## 2. The wave ledger

Every wave lands at its own commit, pushed at its own completion (the
standing order «عند الانتهاء من أي خطوة ادفعها إلى المستودع»). The canon
task spine keeps the phase doc's numbers T-01…T-12; ONE plan-own task
family T-13 (ECL — D-00) + the two closure waves.

| Wave | Task | Delivery |
|---|---|---|
| W-285 | T-00 | THIS MASTER PLAN (the plan-first protocol; the dispatch's first clause — the PHASE-065 closure verification — executed at §0a before this plan's first line; the evidence envelope `audit-evidence/phase066-plan/`) + the IMPLEMENTATION_STATUS 066 row flip → IN_PROGRESS (the program-closure freeze lifted by this dispatch — the owner's own act, disclosed at the commit) |
| W-286 | T-01 | THE FOUNDATION: migrations 0249/0250/0251 (the ELEVEN tables + the assets additive columns [HFS status/criteria + IP class/model] + the RLS blocks + the grants + the append-only floors D-03) + migration 0252 (the ECL pair) + migration 0253 (the data-only grants: the ELEVEN keys + the TWO flags + the role-template grants + the plan array_cat, zero-drift) + `_journal.json` + the `infra/db/migrations.ts` manifest pin + the Drizzle mirrors (`src/db/schema.ts`) + ENTITY_CATALOG rows (504 → 515) + TENANT_TABLES_REGISTRY (466 → 477) + the A1–A10 extension at the 515 head + the feature-catalog closed registration (ifrs.measurements + ifrs.disclosures) + SUBSCRIPTION_AND_ENTITLEMENTS + AUTHORIZATION_MATRIX §3.42 + the drift CLI list extension + the id-ledger 066-row update (the claims D-09, ATOMIC with the standing no-writer-yet disclosure — the numbers bind at their writer waves) + ROUTE_PERMISSIONS UNCHANGED (keys-seed-first) |
| W-287 | T-02 | THE RELATED-PARTY GRAPH: the relation service (the typed taxonomy — ownership/control/KMP/family across partners/employees/group entities) + the SoD on relation authoring (the typed rejection) + the RP transaction/balance derivation over the PHASE-054 TP extracts (X-13 — the feed, never a second extraction) + the API + the specs |
| W-288 | T-03 | THE GOVERNMENT GRANTS: the register (grant, conditions, vesting, the per-grant recognition-method election) + the deferred-income amortization through the 068 interface with the MANUAL fallback (D-06 — the same journals) + the condition tracking with the forfeiture risk flags + the forfeiture flip posting (BR-111) + the API + the specs |
| W-289 | T-04 | HFS + INVESTMENT PROPERTY: the assets additive-column surfaces (the HFS criteria checklist [sale-active + within-a-year] + the carrying-minus-costs-to-sell remeasurement with the write-down posting + the reversal cap BR-112) + the IP class flag + the fair-value/cost model election riding the 026 revaluation machinery + the discontinued-operations presentation split (the statement-engine extension, D-08) + the API + the specs |
| W-290 | T-05 | THE CGU + IMPAIRMENT WORKFLOW: the CGU register (the approval gate D-15 + the append-only allocation history) + the impairment test workflow (the indicator checklist → the CGU/asset allocation → the recoverable amount [FVCTS vs VIU — the VIU from the documented cash-flow projections with the 053 forecasting feed, every rate evidenced D-05] → the loss posting [the engine seam, the golden G-81 shape] → the capped reversal [G-82, BR-109]) + the failure packs (the incomplete checklist → the typed refusal; the unmapped accounts → the typed refusal; ZERO partial writes) + the API + the specs |
| W-291 | T-06 | THE GOODWILL REGISTER: the goodwill records with the CGU allocation + the annual-test scheduling (test-only, NO amortization — the IFRS 3 law) + the empty-capable register (the 067 sequencing note D-07 — zero goodwill today, the honest no-balances result) + the API + the specs |
| W-292 | T-07 | THE PROVISIONS + CONTINGENCIES: the provisions register (the typed taxonomy — warranty/litigation/onerous-contract/restructuring/other — with the BR-110 present-obligation checklist gate) + the movements (addition/use/release/reversal — the append-only ledger D-03) + the time-release schedules through the 068 interface with the manual fallback (D-06) + the warranty formalization of the 039 liability (D-14 — the derivation view, reconciled never re-posted) + the contingencies register (the possible obligations WITHOUT recognition — disclosure-only) + the API + the specs |
| W-293 | T-08 | THE GOING CONCERN: the assessment template at period close (the indicator checklist + the management evaluation record + the evidence attachments [the cash-flow-forecast link] + the material-uncertainty disclosure drafting surface D-16) + the risk-register linkage (the 058 rows) + the close integration + the API + the specs |
| W-294 | T-13 | **THE ECL ENGINE (the plan-own wave — D-00):** the ecl_rates register (the aging buckets × the tenant-configured loss rates, EVERY rate carrying its source evidence — the BR-113 worksheet law: the run REFUSES to post without it, the typed refusal) + the ecl_runs register (the periodic run: the ar.aging feed [D-13 — the SQL-side fold, never a second aging derivation] × the evidenced rates → the AR expected-credit-loss allowance) + the posting through the engine (ONE journal per run — the charge or the release vs the standing allowance; the G-84 shape) + the movement disclosed in the provisions family's schedule + the API + the specs |
| W-295 | T-09 | THE DISCLOSURE CONTRACTS: the FIVE report contracts (D-11 — ifrs.related-party-disclosure · ifrs.provision-movements [incl. the ECL charge/release lines] · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix) + REPORT_CATALOG rows (164 → 169, the window 65 → 70) + the bilingual rendering + the plane markers (all tenant-plane) |
| W-296 | T-10 | THE GOLDENS: G-81 (the impairment loss) + G-82 (the capped reversal) + G-83 (the provision addition/use/release) + G-84 (the ECL charge/release) — each the worked example + the failure pack per the JOURNAL_RULES discipline + the ID_LEDGER claims landing ATOMIC with this writer (D-09 — لا كتابة خارجها) + the BR entries BR-109…BR-113 landing in BUSINESS_RULES the same increment |
| W-297 | T-11 | THE WEB WORKSPACE: the IFRS compliance console section (the registers + the tests + the disclosure pack + the ECL board) + NAV_ITEMS (the count bound at authoring, D-12) + the nav-icons registry coverage + ⌘K entries (OA-04) + AR/EN (~200 keys) + the ROUTE_PERMISSIONS band with its dated note |
| W-298 | T-12 | THE FULL LOCAL GATES: the standing isolates standalone-first + the chain-from-zero ×2 at the 253 head + the full DB sweep (the 066 chunks appended + the A1–A10 re-proof incl. the ELEVEN new tables + the append-only negative teeth + the SoD teeth + the ECL worksheet-refusal teeth + the CGU-approval teeth) + the battery + typecheck + lint (the heap-2560/`--concurrency=1`/preview-stopped shape) + every CLI incl. depcruise + the three boundary negatives + the evidence envelope `audit-evidence/phase066-w298/` + the docs canon (FEATURE_CATALOG the IFRS module · NAVIGATION_MODEL §1.24 · DATA_DICTIONARY the provision/relation vocabularies · JOURNAL_RULES notes + the G-81…G-84 rows · BUSINESS_RULES the BR-109…113 section · ACCOUNTING_ENGINE_SPECIFICATION the measurement postings · ENTITY_CATALOG the count block · OFFLINE_CAPABILITIES_MATRIX the CR-36 g row [registers server-side; read feeds additive; offline writes N/A-recorded] · RELEASE_STRATEGY · SUBSCRIPTION_AND_ENTITLEMENTS) |
| W-299 | closure | THE CLOSURE: the completion report (the RP walkthrough + the grants round-trip + the HFS remeasurement + the impairment end-to-end + the provisions balance walkthrough + the going-concern close integration + the ECL matrix proof) + the triple flip (the phase doc header → COMPLETE · IMPLEMENTATION_STATUS row 780 → COMPLETE · NEXT_ACTION → the v3.1 disposition: PHASE-067 next-eligible) + the docs canon (CHANGELOG + CURRENT_STATE) + the closure gates re-run after the flips |
| W-300 | closure | THE ARCHIVE + THE TAG: `ERP_PLATFORM_PHASE066.zip` (OA-07 — FLAT, COMMIT_HASH FIRST, ZIP_DEFLATED per entry, additive-only, byte-verified, EXCLUDING every standing zip — أرشفة الأرشيف ممنوعة) + the tag `phase/066` |

## 3. The acceptance criteria → the waves (the phase doc §6)

1. **Migrations + RLS + parity** (§6.1) → W-286 (the chain 253 from zero,
   the composite tenant FKs, Drizzle + catalog parity 515).
2. **Related parties** (§6.2 — the disclosure report with transactions and
   balances per counterparty; the unauthorized authoring the typed
   rejection) → W-287 + re-proven W-298.
3. **Grants** (§6.3 — both methods round-trip; the deferred-income
   release over the vesting schedule [the manual fallback with the same
   journals]; the forfeiture reverses) → W-288 + re-proven W-298.
4. **HFS** (§6.4 — the criteria-complete remeasurement with the write-down
   posted; the reversal capped; the discontinued-operations split over
   seeded data) → W-289 + re-proven W-298.
5. **Impairment** (§6.5 — the end-to-end: indicators → CGU → recoverable
   amount → the balanced loss golden → the capped reversal; the failure
   packs) → W-290 + re-proven W-298.
6. **Provisions** (§6.6 — the movements balance; the warranty type
   formalizes the 039 liability on seeded fixtures; the contingencies
   record without recognition) → W-292 + re-proven W-298.
7. **Going concern** (§6.7 — the assessment completes at close with
   evidence links; the material-uncertainty draft when indicators fire)
   → W-293 + re-proven W-298.
8. **House gates** (§6.8 — CR-36 a…g) → W-298 (the full battery).
9. **Completion report + status flip + archive** (§6.9) → W-299 + W-300.
10. **THE ECL** (§2.10's own acceptance — the CR-50 letter: the
    provision matrix computes the allowance from the evidenced rates ×
    the aging folds; the run posts through the engine; the movement
    disclosed in the provisions schedule; the matrix rendered as a
    contract) → W-294 + re-proven W-298.

## 4. The CR-36 gate mapping

a (migrations + parity) W-286 · b (permissions zero-drift, both sides
together) W-286 → 494 · c (RLS A1–A10 + the attack suite for every new
tenant-owned table) W-286 (the extension) + W-290/W-292/W-294 (the
family teeth) + W-298 (the full re-proof) · d (typecheck/lint/unit)
every wave (its touched family) + W-298 (the full battery) · e
(docs:validate) every wave · f (feature flags + plan grants + entitlement
materialization) W-286 · g (the OFFLINE_CAPABILITIES_MATRIX row —
registers server-side; read feeds additive; offline writes
N/A-recorded) W-298.

## 5. The gates law (every wave)

Every wave re-runs its own touched-family gates + the standing fast CLIs
(docs:validate · id-ledger · drift · i18n both counts) and pushes at its
own completion, its evidence envelope under `audit-evidence/phase066-w*/`;
the FULL battery (the standing isolates + the 066 candidates · the
chain-from-zero ×2 · the full DB sweep with the 066 chunks · the unit
battery · typecheck · lint · every CLI incl. depcruise + the three
boundary negatives + the measurement-family isolation teeth) rides the
gates wave W-298. **The W-170 verdict law stands: parsed summaries never
exit codes** (the `EXIT=0 VERDICT=RED` pathology is standing); **the skip
floor stands** (nothing skipped without a disclosed reason); the heap
ceiling 2560 + `--concurrency=1` + the preview-stopped gates window (the
§0a memory law); the depcruise no-circular closure gate; every catch
disclosed at its wave and repaired + re-proven in the same increment
(the W-226 discipline).

## 6. The risks (the phase doc §7, the plan's own mitigations)

1. **Estimate fabrication** — the highest risk (§7's own line): the
   D-05/BR-113 worksheet law + the source-evidence field + the
   typed refusals + the no-fabricated-rates CLI's class.
2. **CGU definition quality** — the D-15 approval gate + the append-only
   allocation history.
3. **The 067/068 interplay** — the D-06 manual fallback + the D-07
   empty-capable goodwill register: 066 never blocks (§7's own letter).

## 7. The handoff

For PHASE-067 (IFRS Advanced II — Business, Ownership & Disclosure): the
goodwill register + the CGU machinery are the landing zone for the
combination balances (the D-07 note — the 067 writer populates, never
re-shapes); the RP graph extends to the combination-plane entities. For
PHASE-068 (the Accrual Engine): the schedule-contract interface is the
documented seam — the grant amortization + the provision release swap
the manual fallback for the engine without journal-shape changes. The
v3.1 disposition line at NEXT_ACTION updates at the W-299 closure
(PHASE-067 becomes next-eligible — awaiting the owner's dispatch,
never auto-started).

## 8. The fences (what 066 must NOT touch)

- **NO new INV claims** (INV-046 stays free — D-09's citation law).
- **NO changes to the 039 warranty posting** (the D-14 derivation view —
  the 039 liability stays posted as-is; the provision register reconciles
  to it, never re-posts it).
- **NO second aging derivation** (the D-13 law — the ar.aging machinery
  is the single source; the ECL multiplies, never re-derives).
- **NO mutation of plans.price_amount or any price table** (the standing
  OQ-002 discipline).
- **NO goodwill opening balance** (the D-07 law — zero until 067 records
  combinations; never a fabricated balance).
- **NO posting outside the engine** (the D-04 monopoly — every
  measurement posting rides the ADR-0006 seam).
- **NO public IFRS surface** (all five contracts + the workspace ride the
  authenticated tenant console — PUBLIC_ROUTES 39 UNCHANGED).
- **NO mobile surface this phase** (the registers are server-side
  console planes; mobile i18n 371 UNCHANGED — the CR-36 g N/A-recorded
  row, the 065 precedent).
- **The standing zips NEVER re-archived** (أرشفة الأرشيف ممنوعة — the
  W-300 archive excludes every standing zip).
- **The G-80 slot stays EXCLUDED** (the 063 shift's own record — the next
  free G is G-81).
