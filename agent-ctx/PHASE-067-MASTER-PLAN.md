# PHASE-067 Master Plan — IFRS Advanced Compliance II — Business, Ownership & Disclosure (الامتثال المتقدم ٢ — الأعمال والملكية والإفصاح)

Owner: orchestrator (main agent). Phase doc: `docs/implementation/phases/PHASE-067.md`
(T-01…T-13 are the canon task spine; this plan keeps those numbers and adds T-00 the
master plan — the W-285/W-301 precedent. NO plan-own task family this phase: the
phase doc §2 carries EIGHT scope items and the canon task table has a row for every
one of them — the combination family T-02/T-03/T-04 · SBP T-05 · DB plans T-06 ·
actuarial T-07 · hyperinflation T-08 · NCI T-09 · XBRL T-10 · the disclosure pack +
the workspace T-11/T-12 · the goldens/gates T-13. Nothing rides only in this
conversation — the CR-47 gap-intake law honored at the plan itself).

Register: CR-43 · Wave 4 / Stage 15 (COMPLETENESS_ROADMAP §3/§6.5 + the v3.1
consolidation) · the evidence base: L2-06 (IFRS 3 business combinations — the
transaction side; 066 shipped L2-05 the measurement side) · L2-07 (IFRS 2
share-based payments) · L2-08/L2-09 (IAS 19 defined-benefit plans + actuarial
assumptions) · L2-10 (IAS 29 hyperinflation) · L2-16 (IFRS 10/IFRS 3
non-controlling interests) · L2-18 (XBRL-tagged statutory statements).

Authority chain: PHASE-067.md → [CR-43](../docs/planning/COMPLETENESS_REGISTER.md)
+ [ID_LEDGER §2](../docs/planning/ID_LEDGER.md) (the 067…068 row says "none
claimed" — **067 now claims its own at the writer waves** [D-11]: the goldens
G-85…G-88 + the BRs BR-114…BR-116, each ATOMIC with its writer — لا كتابة
خارجها) → the delivered baseline (PHASE-066 the goodwill register + the CGU
machinery [the combination balances' landing zone — the 066 D-07 note's own
promise] · PHASE-034 the consolidation machinery [group_entities + INV-026 — the
NCI presentation + the combination entries extend it additively] · PHASE-054 the
export-wizard precedent [the SAF-T surface — the XBRL export's registration
pattern] + the intangibles register feeding PPA allocations · PHASE-029/046 the
payroll/EOS data IAS 19 consumes read-only · PHASE-053 the forecasting feed) →
the standing house laws (the posting-engine monopoly · the REQUIRES_VERIFICATION
discipline inherited from the compliance matrices · the F1 underscore law for
feature keys · the W-170 parsed-verdict law · the heap-2560/`--concurrency=1`/
preview-stopped memory law · the 066 D-06 manual-fallback + D-07 no-fabricated-
goodwill laws — both carried below).

**The dispatch (this session, the owner's own act, 2026-12-19):** the PHASE-066
closure verified first (the dispatch's clause 1 — §0a below, the W-285
precedent's own shape), then the PHASE-067 execution, every step pushed at its
own commit under the standing order «عند الانتهاء من أي خطوة ادفعها إلى
المستودع» — تسليم لا قبول.

## 0a. THE PHASE-066 CLOSURE VERIFICATION (the dispatch's first clause — this session's FIRST act, before the first line)

- **The remote = the single source of truth** (`git ls-remote origin`):
  `refs/heads/main` = `refs/tags/phase/066` = `b59b0aa3…` — the archive + tag head
  pushed, the tag on the remote, the fresh local clone at the same `b59b0aa3`, the
  tree clean (this wave's own evidence envelope the only porcelain line — the
  W-285 precedent). **VERDICT: PHASE-066 delivered without errors or gaps — the
  phase opens on `b59b0aa3` = the tag `phase/066`.** (This session's container is
  FRESH — the `/home/z/ERP_Sys` clone re-provisioned from the remote; the
  standing fresh-container protocol honored: node v24.23.0, pnpm 9.15.9 via the
  corepack `packageManager` shim; `git fsck --no-dangling --no-progress` clean.)
- **The wave ledger verified:** W-285…W-300 = the master plan `48325579` → the
  foundation `50613a52` → the related-party graph `0a764c3b` → the grants
  `96286b28` → HFS/IP `0ef5f3e3` → the CGU/impairment workflow `f5c47045` → the
  goodwill register `01d1604f` → the provisions `b74bb586` → the going concern
  `417ad4c4` → the ECL engine `c5a476a4` → the disclosure contracts `9936b6c5` →
  the goldens `cbe9179f` → the web workspace `52b0cfeb` → the full gates
  `cb71b958` → the closure `c8a68cb8` → the archive + tag `b59b0aa3`; the TEN
  acceptance criteria ALL CLOSED in `reports/PHASE-066-COMPLETION.md` (the id-ledger
  verified: implemented **G 83 · INV 45 · BR 113** — the goldens G-81…G-84 + the
  BRs BR-109…BR-113 landed ATOMIC with the W-296 writer, NO INV claimed, لا كتابة
  خارجها); the triple flip verified (the phase-doc header → COMPLETE ·
  IMPLEMENTATION_STATUS row 780 → COMPLETE · NEXT_ACTION → PHASE-067
  next-eligible, both planes); the evidence envelopes `phase066-plan/` +
  `phase066-w286/` … `phase066-w300/` present (16 dirs).
- **The archive verified on disk:** `ERP_PLATFORM_PHASE066.zip` present,
  45,337,778 bytes — 9,814 members, ZERO directory entries (FLAT), COMMIT_HASH =
  `c8a68cb8…` (the W-299 closure head, verified first, the OA-07 law) — the
  THIRTY-THIRD standing zip (034_FINAL…066).
- **The standing gates:** the W-298 full-gates envelope remains the standing
  evidence for the DB sweep **7,074 GREEN** + the battery **4,333** (436 files) +
  typecheck/lint 8/8 + every CLI (not re-run at plan time — the standing law: the
  full battery rides the phase's own gates waves; the fast CLIs re-run from the
  W-302 foundation wave onward once the fresh container's node_modules are
  installed — the pnpm install at this plan wave's tail prepares T-01; the honest
  deviation disclosed here, the raw outputs in
  `audit-evidence/phase067-plan/verification-066-closure.log`).

## 0b. The honest inventory (bound at implementation start)

The standing constants at the delivered head `b59b0aa3` (= the tag
`phase/066`): the migration chain **259** (0249–0259 the 066 eleven-slot tail;
the next free slot **0260**) · the entity catalog **517** ·
TENANT_TABLES_REGISTRY **479** (the claim chain — the raw 480 offset disclosed at
W-291, never renumbered post-hoc) · the permissions drift **494 = 494** ·
ROUTE_PERMISSIONS **1,907** + SESSION_ROUTES **74** + PUBLIC_ROUTES **39** ·
NAV_ITEMS **219 (19 groups)** · the report registry **169** (the window **70**) ·
i18n **12,072 = 12,072** + mobile **371** · the unit battery **4,333 standing**
(436 files, 8 packages) · the DB sweep **7,074 GREEN** standing at the 066 close ·
the id-ledger implemented **G 83 · INV 45 · BR 113** (the next free G is **G-85**;
the next free BR is **BR-114**; the next free INV is **INV-046 [no INV claimed this
phase — the fences §8]**) · the standing zips **THIRTY-THREE** (034_FINAL…066).
The plan's binds below are PLAN-TIME; the live journal/CLIs are the authority at
every window (the 065 D-01 precedent).

## 1. The settled readings (D-00…D-16)

- **D-00 — THE TASK SPINE:** the canon tasks T-01…T-13 ride verbatim, in
  order, one wave each (T-13 split across its own two waves per the 066
  convention: the goldens/BRs wave + the full-gates wave), plus T-00 the master
  plan (the W-285 precedent). Every §2 scope item has its canon row — **no
  plan-own task family, no silent scope drop** (the 066 ECL class disclosed
  there is ABSENT here by the spec's own design: 067's task table was authored
  whole at v3.1).
- **D-01 — THE MIGRATION ENVELOLPE:** 0260…0265 plan-time (six slots, strictly
  increasing, `_journal.json` + the Drizzle mirrors + the
  `infra/db/migrations.ts` manifest pin in the same increment — the 066 five-slot
  precedent): 0260 the combination family (business_combinations +
  ppa_allocations + the contingent-consideration register) · 0261 the SBP pair
  (sbp_plans + sbp_grants) · 0262 the DB family (db_plans +
  actuarial_assumptions) · 0263 the hyperinflation family (inflation_indices +
  hyperinflation_runs + the verified-designation record) · 0264 the XBRL family
  (xbrl_mappings + the tagged-fact/validation run artifact) · 0265 the data-only
  grants block (the NINE keys + the TWO flags + the role-template grants + the
  plan array_cat — the 0253 pattern verbatim). The `group_entities` ownership
  extension rides the NCI window as ADDITIVE COLUMNS (the 0108 frozen-substrate
  precedent — never a destructive ALTER). Exact table-to-slot binding settles at
  T-01's authoring; the live journal is the authority.
- **D-02 — THE TABLES:** the phase doc §4's nine (business_combinations,
  ppa_allocations, sbp_plans, sbp_grants, db_plans, actuarial_assumptions,
  inflation_indices, hyperinflation_runs, xbrl_mappings) + the
  contingent-consideration register (§2.1's own scope item) + the tagged-fact
  run artifact (§2.7's validation-report floor) = up to **ELEVEN tenant-scoped
  registers** (the catalog 517 → **526…528** plan-time;
  TENANT_TABLES_REGISTRY 479 → **488…490**; the drift 494 → **503** — the NINE
  keys the fixed delta). ALL ride `apply_tenant_policy` + the A1–A10 family
  with **composite tenant FKs on every new table** (the tenant-plane law; there
  is NO platform-plane register this phase, disclosed).
- **D-03 — THE APPEND-ONLY FLOORS:** the PPA allocation history + the actuarial
  run history + the hyperinflation restatement runs + the XBRL tagged-fact/
  validation runs are FACT ledgers — INSERT + SELECT only, NO app-role DELETE
  (the 065/066 growth-ledger law); corrections are reversing movements, never
  edits (the no-last-write-wins law). The registers themselves (combinations,
  plans, grants, assumptions, indices, mappings) carry RETIRED/CLOSED terminals
  as UPDATEs, never deletes.
- **D-04 — THE POSTING-ENGINE MONOPOLY (held):** every posting — the
  combination entry (consideration → net identifiable assets → goodwill / the
  bargain-purchase gain), the SBP vesting slice + the cash-settled remeasurement,
  the DB service cost + net interest in P&L + the remeasurement into the equity
  reserve, the hyperinflation net-monetary gain/loss — rides the EXISTING posting
  engine (journal lines + the ADR-0006 seam), NEVER a direct journal INSERT (the
  066 law carried; ACCOUNTING_ENGINE_SPECIFICATION §12). The goldens G-85…G-88
  document the exact line shapes (worked examples + failure packs per the
  JOURNAL_RULES discipline).
- **D-05 — THE FAIR-VALUE WORKSHEET LAW (the spec §7 row 1's own mitigation):**
  no fabricated fair value EVER posts. PPA allocation inputs, SBP grant-date
  model inputs, contingent-consideration fair values carry source-evidence
  fields (documented citations) — the **worksheet mode refuses to post without
  them** (the typed error; the 066 D-05/BR-113 class). SoD approval floors: the
  combination PPA requires `ifrs.combinations.approve` — the author ≠ the
  approver (the typed rejection, the 066 CGU-gate class). Disclosures never
  print unsourced numbers.
- **D-06 — THE 068 SCHEDULE INTERFACE (the 066 D-06 law carried):** the SBP
  vesting recognition + every service-period recognition schedule PREFER the
  PHASE-068 schedule engine (NOT_STARTED) — the interface is the documented
  schedule contract; **067 ships the MANUAL RECOGNITION fallback with the SAME
  journals** (the spec §3's own letter: "manual fallback documented if sequencing
  inverts"). Never a blocker (the fences §8).
- **D-07 — THE GOODWILL FEED (the 066 D-07 law carried — now the writer side):**
  business combinations create the goodwill the 066 register tests. The
  `goodwill_records` register is the landing zone — **the 067 writer populates,
  never re-shapes**; NO opening balance fabrication (zero until a combination
  records it; the 066 empty-capable register was shipped for exactly this).
- **D-08 — THE DESIGNATION GATE (IAS 29):** the restatement mode REFUSES with a
  typed error unless the entity carries a **verified official designation** of
  its functional-currency economy (REQUIRES_VERIFICATION — no tenant flagged by
  guesswork; the spec §2.5's own letter; the BR-115 anchor).
- **D-09 — THE XBRL EXPORT GATE:** the export BLOCKS on validation failure —
  unmapped/failing facts block with typed errors; the validation report lists
  every failure (the spec §2.7's own letter; the BR-116 anchor). The export
  surface registers with the export wizard (the 054 SAF-T precedent — never a
  second export surface).
- **D-10 — THE NCI ADDITIVE LAW:** the ownership register extends
  `group_entities` ADDITIVELY (additive columns — the 0041 comment's own scope
  kept: `ownership_percent` presentation-only per DR-006, no waterfall
  automation; the 067 register formalizes the ownership/NCI presentation over
  the PHASE-034 machinery). INV-026 respected — consolidated = Σ member
  statements − eliminations (cited, never re-numbered); the reconciliation
  tests extend with the ownership split; partial goodwill consistent with the
  066 register (D-07's landing zone).
- **D-11 — THE ID-LEDGER CLAIMS (each ATOMIC with its writer wave — لا كتابة
  خارجها):** the goldens **G-85** (the combination entry: consideration → net
  identifiable assets → goodwill) + **G-86** (the SBP vesting slice) + **G-87**
  (the DB service/interest + the remeasurement) + **G-88** (the hyperinflation
  restatement posting) — four goldens; the BRs **BR-114** (PPA completeness
  before goodwill: the combination journal balances only against a COMPLETE
  allocation — no partial combinations) + **BR-115** (designation-gated
  hyperinflation) + **BR-116** (the XBRL export blocked on validation failure).
  NO INV claimed (INV-046 stays free; INV-026 cited not re-numbered — the
  reconciliation reuse, D-10).
- **D-12 — THE PERMISSION KEYS: NINE** — `ifrs.combinations.manage` ·
  `ifrs.combinations.approve` · `ifrs.sbp.manage` · `ifrs.db-plans.manage` ·
  `ifrs.actuarial.manage` · `ifrs.hyperinflation.manage` · `ifrs.nci.manage` ·
  `ifrs.xbrl.manage` · `ifrs.xbrl.export` (the phase doc §4's own list; hyphens
  the standing permission convention — localization/reports precedents
  grep-verified; the F1 underscore law binds FEATURE keys only). ROLE GRANTS:
  the ownership family is tenant-plane accountant work — the OWNER + ACCOUNTANT
  templates get the manage keys per the matrix §3 law (the SoD split:
  `ifrs.combinations.approve` rides OWNER only — the approver ≠ the author
  class, D-05). The drift 494 → **503** (zero-drift from the first increment,
  seed = matrix = catalog, both sides together — the 0152/W-134 lesson).
- **D-13 — THE FEATURE FLAGS: TWO** — `ifrs.ownership` (enterprise) +
  `ifrs.structured-reporting` (enterprise) — both underscore-clean (the F1
  law); the closed-catalog registration + the plan grants in the same increment
  (the 0253/066 pattern; the 063 hyphenated-key lesson — the foundation wave
  checks every sub-flag naming at the key-shape floor).
- **D-14 — THE REPORT CONTRACTS: FIVE** — `ifrs.combination-note` ·
  `ifrs.db-plan-position` · `ifrs.sbp.expense` · `ifrs.nci.statement` ·
  `ifrs.xbrl.validation` (the phase doc §4's own list). The registry 169 →
  **174** · the window 70 → **75** (CR-36; every contract bilingual + ⌘K + the
  plane marker law — all five are tenant-plane `plane: "tenant"`).
- **D-15 — THE WEB WORKSPACE:** ONE ownership & structured-reporting console
  section — **the TWENTIETH nav group** (the group key + the AR/EN labels bound
  at the workspace wave's authoring) — NAV_ITEMS 219 → the exact count bound at
  T-12's authoring (the 066 D-12 nav law: NAVIGATION_MODEL §1.25 + the count
  block + the nav-icons registry-coverage guard — the W-279 class never re-hits).
  ROUTE_PERMISSIONS 1,907 → the exact band bound at the writer waves (the routes
  ledger's every change carries its dated note). SESSION_ROUTES 74 +
  PUBLIC_ROUTES 39 UNCHANGED (no public IFRS surface — every 067 screen rides
  the authenticated tenant console).
- **D-16 — THE i18n + THE DATA WEIGHT:** ~220 new AR/EN keys (12,072 → ~12,290
  plan-time, the parity gate as ever; mobile 371 UNCHANGED — the CR-36 g
  N/A-recorded row #48). The DB-plan position computation over payroll history
  rides BOUNDED runs + EXPLAIN budgets (the spec §7 row 3's own mitigation) +
  the READ-ONLY payroll consumption (the 029/046 EOS data is the feed, never
  duplicated — the 066 D-13/D-14 derivation classes carried).

## 2. The wave ledger

Every wave lands at its own commit, pushed at its own completion (the
standing order «عند الانتهاء من أي خطوة ادفعها إلى المستودع»). The canon
task spine keeps the phase doc's numbers T-01…T-13 (T-13 split across two
waves per the 066 convention) + the two closure waves.

| Wave | Task | Delivery |
|---|---|---|
| W-301 | T-00 | THIS MASTER PLAN (the plan-first protocol; the dispatch's first clause — the PHASE-066 closure verification — executed at §0a before this plan's first line; the evidence envelope `audit-evidence/phase067-plan/`) + the IMPLEMENTATION_STATUS 067 row flip → IN_PROGRESS + the phase-doc header flip (the owner's dispatch — never auto-started; the spec's own NOT_STARTED — PLANNED posture lifted by the owner's own act) |
| W-302 | T-01 | THE FOUNDATION: migrations 0260…0265 (the ~ELEVEN tables + the `group_entities` ownership additive columns + the RLS blocks + the grants + the append-only floors D-03) with the data-only grants block 0265 (the NINE keys + the TWO flags + the role-template grants + the plan array_cat, zero-drift 494 → 503) + `_journal.json` + the `infra/db/migrations.ts` manifest pin + the Drizzle mirrors (`src/db/schema.ts`) + ENTITY_CATALOG rows (517 → the D-02 band) + TENANT_TABLES_REGISTRY (479 → the band) + the A1–A10 extension at the new head + the feature-catalog closed registration (ifrs.ownership + ifrs.structured-reporting) + SUBSCRIPTION_AND_ENTITLEMENTS + AUTHORIZATION_MATRIX §3.43 + the drift CLI list extension + the id-ledger 067-row update (the claims D-11, ATOMIC with the standing no-writer-yet disclosure — the numbers bind at their writer waves) + ROUTE_PERMISSIONS UNCHANGED (keys-seed-first) |
| W-303 | T-02 | THE COMBINATION WORKFLOW: the header (acquirer/acquiree/acquisition date/the consideration breakdown) + the PPA allocation worksheet (identifiable assets/liabilities at fair value with source-evidenced inputs — REQUIRES_VERIFICATION, D-05) + the SoD approval floor (`ifrs.combinations.approve` — the author ≠ the approver, the typed rejection with ZERO residue) + the API + the specs |
| W-304 | T-03 | THE COMBINATION POSTING ENGINE: net identifiable assets → the goodwill into the 066 `goodwill_records` register (D-07 — the landing zone, never a fabricated balance) / the bargain-purchase gain + the consolidation entry into the 034 machinery (D-10 — additive, INV-026 respected) + the G-85 line shape through the standing PostingService + the failure packs (the incomplete allocation → the typed refusal, BR-114) + the API + the specs |
| W-305 | T-04 | THE CONTINGENT CONSIDERATION: the initial recognition at acquisition-date fair value (source-evidenced, D-05) + the subsequent remeasurement rules per instrument type (the equity-classified class NEVER remeasured — the IFRS 3.32 law; the P&L class remeasured) + the API + the specs |
| W-306 | T-05 | THE SBP PLANS/GRANTS: the equity-settled + cash-settled plans + the grants (fair value at grant date from source-evidenced model inputs, D-05 — no fabricated prices) + the vesting-condition tracking + the expense recognition over the vesting period via the 068 interface with the MANUAL fallback (D-06 — the same journals) + the forfeiture handling (the reversal of the remaining schedule) + the cash-settled remeasurement discipline + the G-86 shape + the API + the specs |
| W-307 | T-06 | THE DB PLANS: the plan register (the benefit formula per plan) + the net-DB-liability computation — the service cost + the net interest in P&L, the remeasurements in the equity reserve (the OCI-style reserve account discipline) + the read-only reconciliation against the 029/046 payroll EOS fixtures (D-16 — the feed, never a duplication) + the G-87 shape + the API + the specs |
| W-308 | T-07 | THE ACTUARIAL ASSUMPTIONS: the versioned register (discount rate · salary growth · mortality · turnover — every rate sourced, D-05) + the run history (append-only, D-03) + the sensitivity analysis disclosure (±reasonable shifts per assumption) + the API + the specs |
| W-309 | T-08 | THE HYPERINFLATION MODE: the index series register + the verified-designation gate (D-08 — the typed refusal without it, BR-115) + the restatement run mode (the index restatement of the historical-cost statements, bounded runs) + the net-monetary-position gain/loss posting through the engine (the G-88 shape) + the API + the specs |
| W-310 | T-09 | THE NCI REGISTER: the ownership percentage register per group entity (the `group_entities` additive extension, D-10) + the NCI share of profit and equity in the consolidated statements (the 034 presentation extension — additive-only) + the partial-goodwill allocation consistent with the 066 register + the INV-026 reconciliation tests extended with the ownership split + the API + the specs |
| W-311 | T-10 | THE XBRL LAYER: the taxonomy mapping (statement line → taxonomy concept) + the tagged-fact generation over the shipped statement engine + the validation report (the unmapped/failing facts block the export with typed errors, D-09/BR-116) + the export wizard integration (the 054 SAF-T precedent) + the API + the specs |
| W-312 | T-11 | THE DISCLOSURE CONTRACTS: the FIVE report contracts (D-14 — ifrs.combination-note · ifrs.db-plan-position · ifrs.sbp.expense · ifrs.nci.statement · ifrs.xbrl.validation) + REPORT_CATALOG rows (169 → 174, the window 70 → 75) + the bilingual rendering + the plane markers (all tenant-plane) |
| W-313 | T-12 | THE WEB WORKSPACE: the ownership & structured-reporting console section (the TWENTIETH nav group; NAV_ITEMS 219 → the count bound at authoring, D-15) + the nav-icons registry coverage + ⌘K entries (OA-04) + AR/EN (~220 keys) + the ROUTE_PERMISSIONS band with its dated note |
| W-314 | T-13 | THE GOLDENS + THE BRs: G-85 (the combination entry) + G-86 (the SBP vesting slice) + G-87 (the DB service/interest + remeasurement) + G-88 (the hyperinflation restatement) — each the worked example + the failure pack per the JOURNAL_RULES discipline + the ID_LEDGER claims landing ATOMIC with this writer (D-11 — لا كتابة خارجها; the writer surfaces already live at W-303…W-311) + the BR entries BR-114…BR-116 landing in BUSINESS_RULES the same increment + the RLS A1–A10 family teeth |
| W-315 | T-13 | THE FULL LOCAL GATES: the 067 standing set standalone-first + the chain-from-zero ×2 at the final head + the full DB sweep (the 067 chunks appended + the A1–A10 re-proof incl. every new table + the append-only negative teeth + the SoD teeth + the designation-gate teeth + the XBRL-block teeth) + the battery + typecheck + lint (the heap-2560/`--concurrency=1`/preview-stopped shape) + every CLI incl. depcruise + the three boundary negatives + the evidence envelope `audit-evidence/phase067-w315/` + the docs canon (FEATURE_CATALOG the ownership module · NAVIGATION_MODEL §1.25 · DATA_DICTIONARY the combination/SBP/DB/hyperinflation vocabularies · JOURNAL_RULES notes + the G-85…G-88 rows · BUSINESS_RULES the BR-114…116 section · ACCOUNTING_ENGINE_SPECIFICATION the transaction postings · ENTITY_CATALOG the count block · the CONSOLIDATION docs the NCI presentation · OFFLINE_CAPABILITIES_MATRIX the CR-36 g row #48 [registers server-side; read feeds additive; offline writes N/A-recorded] · RELEASE_STRATEGY · SUBSCRIPTION_AND_ENTITLEMENTS) |
| W-316 | closure | THE CLOSURE: the completion report (the combination end-to-end + the SBP worked example + the DB-plan walkthrough + the hyperinflation proof + the NCI split proof + the XBRL export proof, each grounded in the W-315 e-part logs) + the triple flip (the phase-doc header → COMPLETE · the IMPLEMENTATION_STATUS row 781 → COMPLETE · NEXT_ACTION → the v3.1 disposition: PHASE-068 next-eligible, both planes) + the docs canon (CHANGELOG + CURRENT_STATE) + the closure gates re-run after the flips |
| W-317 | closure | THE ARCHIVE + THE TAG: `ERP_PLATFORM_PHASE067.zip` (OA-07 — FLAT, COMMIT_HASH FIRST, ZIP_DEFLATED per entry, additive-only, byte-verified, EXCLUDING every standing zip — أرشفة الأرشيف ممنوعة) + the tag `phase/067` |

## 3. The acceptance criteria → the waves (the phase doc §6)

1. **Migrations + RLS + parity** (§6.1) → W-302 (+ the writer-wave slots, the
   live journal the authority; re-proven W-315): migrations apply cleanly; new
   tables RLS'd with composite tenant FKs; Drizzle + ENTITY_CATALOG parity; the
   group_entities extension additive.
2. **Combination end-to-end** (§6.2 — the seeded acquisition allocates
   consideration over fair-valued assets/liabilities, computes goodwill into the
   066 register, posts the balanced combination golden, appears in the
   consolidation entry; the incomplete allocation the typed rejection) → W-303 +
   W-304 + W-305 + re-proven W-315.
3. **SBP** (§6.3 — the vesting-schedule worked example with the golden;
   forfeiture reverses; cash-settled remeasurement posts) → W-306 + re-proven
   W-315.
4. **DB plan** (§6.4 — service + net interest to P&L, remeasurements to the
   reserve, the balanced golden; the read-only payroll reconciliation; the
   sensitivity disclosure) → W-307 + W-308 + re-proven W-315.
5. **Hyperinflation** (§6.5 — the designated test entity restates + the
   net-monetary posting; without the designation the typed refusal) → W-309 +
   re-proven W-315.
6. **NCI** (§6.6 — the <100% ownership split of profit and equity; partial
   goodwill consistent with the 066 register) → W-310 + re-proven W-315.
7. **XBRL** (§6.7 — the tagged export; unmapped/failing facts block with typed
   errors; the validation report lists every failure) → W-311 + re-proven W-315.
8. **House gates** (§6.8 — CR-36 a…g) → W-315 (the full battery).
9. **Completion report + status flip + archive** (§6.9) → W-316 + W-317.

## 4. The CR-36 gate mapping

a (migrations + parity) W-302 · b (permissions zero-drift, both sides together)
W-302 → 503 · c (RLS A1–A10 + the attack suite for every new tenant-owned
table) W-302 (the extension) + W-303/W-306/W-309/W-310/W-311 (the family
teeth) + W-315 (the full re-proof) · d (typecheck/lint/unit) every wave (its
touched family) + W-315 (the full battery) · e (docs:validate) every wave · f
(feature flags + plan grants + entitlement materialization) W-302 · g (the
OFFLINE_CAPABILITIES_MATRIX row **#48** — the OA-02 sync-surface assessment:
the ownership family server-side by construction, registers server-side; read
feeds additive; offline writes N/A-recorded; mobile 371 UNCHANGED) W-315.

## 5. The gates law (every wave)

Every wave re-runs its own touched-family gates + the standing fast CLIs
(docs:validate · id-ledger · drift · i18n both counts) and pushes at its
own completion, its evidence envelope under `audit-evidence/phase067-w*/`;
the FULL battery (the standing isolates + the 067 candidates · the
chain-from-zero ×2 · the full DB sweep with the 067 chunks · the unit
battery · typecheck · lint · every CLI incl. depcruise + the three
boundary negatives + the ownership-family isolation teeth) rides the
gates wave W-315. **The W-170 verdict law stands: parsed summaries never
exit codes** (the `EXIT=0 VERDICT=RED` pathology is standing); **the skip
floor stands** (nothing skipped without a disclosed reason); the heap
ceiling 2560 + `--concurrency=1` + the preview-stopped gates window (the
§0a memory law); the depcruise no-circular closure gate; every catch
disclosed at its wave and repaired + re-proven in the same increment
(the W-226 discipline).

## 6. The risks (the phase doc §7, the plan's own mitigations)

1. **Fair-value input quality** — the highest risk (§7's own line): the D-05
   worksheet law + the source-evidence fields + the SoD approval floors (D-12's
   OWNER-only approve key) + disclosures that never print unsourced numbers.
2. **Consolidation interplay** (§7 row 2 — combination entries + NCI sit on
   the shipped 034 machinery): the D-10 additive-only extension + the INV-026
   reconciliation tests extended with the ownership split + the partial-goodwill
   consistency with the 066 register (D-07).
3. **IAS 19 data weight** (§7 row 3 — remeasurement runs over payroll history):
   the D-16 bounded runs + the EXPLAIN budgets + the read-only consumption (no
   payroll duplication — the 066 D-13/D-14 derivation classes carried).

## 7. The handoff

For PHASE-068 (the Accrual Engine, Revenue Recognition & Recurring Commerce —
next-eligible behind 067): the schedule-contract interface is the documented
seam — the SBP vesting recognition (and every 067 service-period schedule)
swaps the MANUAL fallback for the engine without journal-shape changes (D-06).
The XBRL surface is the structured-reporting substrate any future
regulator-filing adapters build on (the 054/063 adapter patterns — the file
exports, the submission adapters stay out of scope per the spec §2's own
letter). The v3.1 disposition line at NEXT_ACTION updates at the W-316 closure
(PHASE-068 becomes next-eligible — awaiting the owner's dispatch, never
auto-started).

## 8. The fences (what 067 must NOT touch)

- **NO new INV claims** (INV-046 stays free — D-11's citation law; INV-026
  cited not re-numbered, the reconciliation reuse).
- **NO second registers where reuse is the law:** the 066 `goodwill_records`
  register is THE goodwill register (combinations feed it — D-07); the 034
  consolidation machinery is THE group machinery (additive extensions only —
  D-10); the 029/046 payroll/EOS data is consumed READ-ONLY (never duplicated —
  D-16); the 054 TP/RP extracts remain the single RP feed (the 066 D-13
  class); the 062 changelog substrate (never a second feed).
- **NO goodwill opening balance** (the D-07 law — zero until a combination
  records it; never a fabricated balance).
- **NO hyperinflation without the verified designation** (the D-08/BR-115
  law — the typed refusal, never a guesswork flag).
- **NO posting outside the engine** (the D-04 monopoly — every 067 posting
  rides the ADR-0006 seam).
- **NO XBRL export past a failing validation** (the D-09/BR-116 law).
- **NO destructive migration** (additive ALTERs only — the group_entities
  extension D-10; the append-only floors D-03; composite tenant FKs D-02).
- **NO mutation of plans.price_amount or any price table** (the standing
  OQ-002 discipline).
- **NO public IFRS surface** (all five contracts + the workspace ride the
  authenticated tenant console — PUBLIC_ROUTES 39 UNCHANGED).
- **NO mobile surface this phase** (the registers are server-side console
  planes; mobile i18n 371 UNCHANGED — the CR-36 g N/A-recorded row #48, the
  066 row #47 precedent).
- **The standing zips NEVER re-archived** (أرشفة الأرشيف ممنوعة — the W-317
  archive excludes every standing zip; the THIRTY-THREE stay untouched).
