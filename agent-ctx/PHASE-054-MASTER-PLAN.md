# PHASE-054 Master Plan — Tax & Corporate Compliance (الضرائب والامتثال المؤسسي)

Owner: orchestrator (main agent). Phase doc: `docs/implementation/phases/PHASE-054.md`
(T-01…T-17 are the canon task spine; this plan keeps those numbers and adds T-00).
Register: CR-24 · Wave 3 / Stage 14 — the THIRD phase of Stage 14 (Enterprise
Platform); the preceding phases closed as deliveries at their tags before this
phase opens: 052 (CR-22, Workflow) at `phase/052`, 053 (CR-23, Accounting Depth
& Treasury) at `phase/053`.

Authority chain: PHASE-054.md → [CR-24](../docs/planning/COMPLETENESS_REGISTER.md)
→ the delivered baseline (the tax engine with its 10-jurisdiction packs + the
REQUIRES_VERIFICATION discipline — audit §21, do not touch · the PHASE-023
e-invoicing substrate: the EInvoicingAdapter port with the regimeVerified gate
+ the submissions state machine + the registry + the fake-authority harnesses ·
the PHASE-037 ZATCA Phase-1: the QR/TLV renderer + the hash chain + the
PIH/ICV counter chain + the qr-decode spec · the posting engine + its
verification loop — audit §21, do not touch · the PHASE-053 depth substrate the
phase doc names: the dual-book layer (the ZAKAT register, the IFRS default), the
FX revaluation period-end mechanics, the segment statements' tie-out law, the
closing checklist's verify/waive acts, the dimension engine's read surfaces ·
the PHASE-026 fixed-asset register (the class/purpose substrate the
intangibles extend) · the notifications inbox with its category union (21
members) + the writer law · the RLS isolation substrate · the AR/EN i18n
discipline · the ⌘K palette · the 045/048/050/051/052/053 board and data-slot
conventions) → the ID_LEDGER's 054 reservations (**G-71…G-72 · INV-039 — NO BR
reservation for this phase**, re-coordinated 2026-11-13 per the ledger's own
note; the original plan's G-72/G-73/INV-038 predates the 044 wave's consumption
of those slots) → this plan.

**Status: APPROVED BY THE OWNER'S LAUNCH DISPATCH 2026-12-02 (recorded at §1a
— سابقة 046/047/048/049/050/051/052/053: the dispatch ordering execution with
every completed step pushed at its own commit; the implementation waves
W-67…W-81 OPEN on the delivered base `7e42301`; the approval is a launch
authorization, NEVER production approval; تسليم لا قبول).** This plan's
evidence envelope: `audit-evidence/phase054-plan/` (every log same-session).
**The dispatch's standing orders carried verbatim: «عند الانتهاء من أي خطوة
ادفعها إلى المستودع» (every completed step pushed at its own commit) ·
«تسليم لا قبول» — delivery, never acceptance, never production approval —
binds this plan and every wave it governs.** The dispatch's FIRST clause was
executed before this plan's first line: **the PHASE-053 verification** (§0b
below — the closure verified at the tag, the tree reconciled, the standing
battery re-run green THIS session at the delivered head; the completion
report's ten criteria read against the delivered artifacts). The 053
completion report §7 handoff is THIS PLAN'S DECLARED BASE (§0b): the dual-book
ZAKAT register (the IFRS-default substrate, the tenant-authored reconciling
entries — the ruling (د)) is the declared base 054's zakat computation writes
through; the FX runs' period-end mechanics + the segment tie-out law are the
declared substrates for the consolidated tax surfaces; the closing checklist's
verify/waive acts are the period-close spine the tax filings hang from. The
continuity rules are carried as §0c; the reservations law — «لا كتابة خارجها»
— is carried as red line §6.16.

## 0a. THE LOCAL = REMOTE VERIFICATION (the standing law — this session's FIRST act, before the first line)

The owner's standing law from the 049 program: «البعيد مصدر الحقيقة الوحيد،
وكل موجة تبدأ بالتحقق أن المحلي = البعيد قبل أول سطر» — the remote is the
single source of truth, and every wave begins by verifying local = remote
before the first line. **This session executed exactly that, first:**

- **The remote verified first:** `main @ 7e42301e909…` = the tag `phase/053`
  (annotated `5a241a7` peeling to `7e42301` — the W-66 archive head, the
  closure completed with the archive `ERP_PLATFORM_PHASE053.zip` (5,497
  entries, every member byte-verified) and the full sweep 347 · 5,033);
  `phase/052` @ `9f6681c` (annotated `568814d`) · `phase/051` @ `c5175ff`
  (`38b444e`) · `phase/050` @ `01f61a7` (`76dda77`) · `phase/049` @ `41c3701`
  (`1fd74e9`) · `phase/048` @ `ba459ff` (`d46fa87`) · `phase/047` @ `5b73bd1`
  (`90fd428`) · `phase/046` @ `4ddb39f` (`88568da`) in place, untouched —
  **the seven annotated predecessors' identifiers + the 053 tag intact — the
  EIGHT anchors** (the owner's standing rule, to be re-proven by this
  session's history-secrets run: all EIGHT anchors walked, 0 violations).
- **THE WORKING TREE RECONCILED TO THE REMOTE** (this sandbox's recovery, the
  FIFTEENTH environment reset, disclosed): the sandbox restore carried the
  053-final tree with NO git metadata for the phase commits (the snapshot's
  `.git` stale at the PHASE-049 era; 1,995 tracked files — 1,991 of them
  audit-evidence logs — truncated by the storage-sync class, the same class the
  W-66 step-3 record disclosed as the fourteenth). The recovery: the stale
  `.git` repaired + `git remote set-url origin <the GitHub remote,
  kasem520000/ERP_Sys>` + `git fetch origin main --tags` + `git reset --hard
  origin/main` — **HEAD = the remote HEAD = `7e42301`, the tree clean at HEAD:
  ZERO content differences, ZERO missing files, ZERO untracked leftovers**
  (the reset restored the 1,995 truncated files verbatim from the remote; the
  only ignored entries this session's own fresh `node_modules`).
- **The re-provision (the standing environmental laws, every one disclosed):**
  the pnpm shim at `~/.local/bin/pnpm` → corepack 9.15.9 (matches
  `packageManager`) · the frozen-lockfile install from the surviving warm store
  (`--store-dir /tmp/my-project/.pnpm-store`, resumed across the sandbox's
  600s invocation ceiling — five foreground runs, the reaping law honored) ·
  **the chromium-1248 pair** (`playwright install chromium` — the
  `chromium_headless_shell-1248` the zatca-qr-decode spec's `chromium.launch`
  demands; the first api battery run caught the miss honestly — 1 file failed /
  3 skipped, re-run green after the provision, the honest catch recorded).
- **The standing battery at the delivered head (this session's own runs, every
  log `audit-evidence/phase054-plan/`):** typecheck **8/8 clean** · lint
  **8/8 clean** · docs:validate **34/34** · id-ledger **0 errors — implemented
  G 70 · INV 38 · BR 108** + the self-test ALL-PROBES OK (probe 7 at
  G-71/PHASE-054, claimant PHASE-056 — the NINTH move standing) · unit
  **8/8 workspaces — 2,412 standing GREEN** (api 99 · 1,250 · web 58 · 322 ·
  mobile 27 · 393 · desktop 16 · 274 · ui 3 · 43 · contracts 2 · 56 ·
  domain-core 6 · 38 · sync-core 5 · 36 — the arithmetic EXACT) · the DB
  plane proven alive over real PG16 (embedded): the PHASE-053 proof pack
  re-run green — `depth-goldens` 6/6 + `depth-rls` 11/11 +
  `depth-explain-budgets` 5/5 = **22/22** (the closure's own arm, re-proven).

## 0b. The owner's 053 closure + THE PHASE-054 LAUNCH DISPATCH (the declared base — carried into every wave)

- **The 053 closure verified (the dispatch's first clause, executed before this
  plan's first line):** the closure head = the archive head (`7e42301` = the
  `phase/053` peel, the annotated `5a241a7`); the completion report
  `reports/PHASE-053-COMPLETION.md` records the ten acceptance criteria ALL
  CLOSED with the wave ledger W-52…W-66 (every step pushed at its own commit —
  the cumulative ledger re-read against the remote: `f9c6fae` §0/W-0 ·
  `07fab5a` §1a + W-52 · `36f612e`/`eba6e28`/`3652e9e` W-53 · `2f79e1c` W-54 ·
  `f5ea57f` W-55 · `7932d0e` W-56 · `893934e`/`0055ed4`/`62b52aa` W-57 ·
  `fde5b4d` W-58 · `2d692be` W-59 · the W-60/W-61/W-62 ledger · `826e5b0`… W-63
  · `2d4fb87` W-64 · `051f12c`/`3923a9f`/`fc9459e` W-65 · `8916f28`… W-66 —
  every commit verified present on the remote this session); the final
  constants re-read against the tree: **the chain 146 · the catalog 386 · the
  drift 380 · ROUTE_PERMISSIONS 1,333 + SESSION_ROUTES 31 · the report
  registry 136 · the RLS catalog 382 · the DB roster 347 · i18n 8,035 +
  mobile 371 · unit 2,412 standing · implemented G 70 · INV 38 · BR 108** —
  VERDICT: **PHASE-053 delivered without errors; the closure verified** (the
  battery above is the re-proof at the delivered head).
- **THE LAUNCH DISPATCH (2026-12-02, recorded verbatim in substance):** «قم
  الآن بالتحقق من أن المرحلة PHASE-053 تم إنجازها بدون أي أخطاء ثم ابدأ تنفيذ
  المرحلة PHASE-054، وعند الانتهاء من أي خطوة ادفعها إلى المستودع» — verify
  PHASE-053 without errors, then START executing PHASE-054, pushing every
  completed step to the repository (the credentials for the push are the
  owner's standing grant). The verification clause executed (§0a); the launch
  clause opens W-67…W-81 on the approved base `7e42301` — إذن إطلاق فقط وليست
  موافقة إنتاج.
- **The 053 §7 handoff consumed as the declared base (this plan's own reading,
  verified against the tree):** the ZAKAT register (the dual-book layer's
  IFRS-default substrate with the tenant-authored reconciling entries) is the
  base the zakat worksheet's declaration writes through; the closing
  checklist's verify/waive acts are the period-close spine the tax filings
  hang from; the segment statements' tie-out law + the FX period-end mechanics
  are the substrates the multi-year tax statements + the consolidated tax
  surfaces read through.

## 0c. The continuity rules (the owner's standing list — carried verbatim, binding on all 054 waves)

1. **Same-session evidence:** seventy-nine consecutive waves through the 053
   closure (the 053 plan's sixty-fourth through the W-66 closure's increments);
   this plan wave is the **EIGHTIETH**; every evidence log in
   `audit-evidence/phase054-*/` is this session's own run — never inherited,
   never replayed from cache (the typecheck cache-hit class is replaced with
   the force/plain re-run and disclosed).
2. **Prior isolation + the two-headed protocol:** the pre-isolation mandate
   (the time-sensitive isolates run standalone BEFORE any heavy envelope in
   every DB wave) + the two-head protocol at every flake appearance (both heads
   re-proven, ALL logs kept, the disclosure at the claim site) — the standing
   isolate set: **the EIGHT** (soak · fcm · email · the cmms sweep · the
   quality calibration sweep · the trade expiry sweep · the workflow escalation
   sweep · the treasury guarantees sweep) + any new time-sensitive sweep this
   phase ships (the tax obligation-reminder sweep — declared at §3 W-71, a
   candidate NINTH standing isolate from its wave).
3. **The identifiers + the tags protected:** the seven annotated predecessors'
   identifiers + the 053 tag (`phase/053` = `5a241a7`→`7e42301`) — دائمة لا
   تُمسّ; every history-secrets run samples all EIGHT anchors; every wave's
   §0a verifies them.
4. **The cumulative archive law:** أرشفة الأرشيف ممنوعة — the standing zips
   are never re-zipped; the evidence archive is ADDITIVE-ONLY (new files only;
   no moving, no deleting, no renaming of any existing evidence directory);
   the TWENTY standing zips 034_FINAL…053 verified untouched at this phase's
   own closure.
5. **RISK-033 at EIGHT incidents:** ZERO new across 053 (W-52…W-66); the
   register row stays OPEN and **closes only by the owner's order** — never a
   closure criterion for 054; any new appearance is named, root-caused,
   two-head re-proven, and counted at the claim site.
6. **The standing recalls, as transferred in the 053 completion report §6
   (never restated narrower, never folded):** **the platform-wide @Inject
   latent class** (fixed_assets · hr · trade sweep-registering modules with
   plain constructors degrade silently under vitest's esbuild transform — a
   candidate follow-up, NOT this phase's scope) · **the pnpm-shim law** (the
   DB harness's `spawnSync("pnpm")` needs the shim on corepack-only PATHs —
   every fresh environment, before the DB family runs; re-provisioned this
   session, §0a) · **RISK-031 stays OPEN by decision** (the nightly INV-029
   probe remains a NECESSARY aggregate condition — the 043 record, standing).
7. **The probe-7 fixture standing:** `check:id-ledger --self-test` probe (7)
   stands at **G-71/PHASE-054, claimant PHASE-056** (the 053 closure's NINTH
   move); this phase's closure flip moves it again — the TENTH move →
   G-73/PHASE-056 (the W-15 precedent; verified against the tool at the
   closure, never assumed).
8. **The honest-rates law (this phase's own headline, standing over every
   wave):** nothing posts with fabricated rates — every jurisdiction profile
   sources ONLY from the verified compliance matrices (all currently
   REQUIRES_VERIFICATION on the delivered tree), unverified jurisdictions run
   in worksheet mode and REFUSE to post, live adapter submission stays gated
   behind the verification protocol (RISK-005/007, the gate log), and the
   grep-based no-fabricated-rates acceptance check runs at the closure.

## 0. Inputs consumed (the plan-first reads — one focused pass over the `7e42301` head, 2026-12-02, this session)

1. `docs/implementation/phases/PHASE-054.md` — the canon scope: the fourteen
   in-scope items (the v3.0 twelve + the v3.1/CR-46 intangibles L1-22 + the
   v3.2/CR-50 EPS R-05 with R-06 shipped-by-design); the effort note
   ~6.5–8.5 weeks; the ten acceptance-criteria families §6.
2. `docs/planning/ID_LEDGER.md` — the 054 row: **G-71…G-72 · INV-039 — NO BR
   reservation** (the reserved wordings are the canon — لا كتابة خارجها).
3. `reports/PHASE-053-COMPLETION.md` §5/§6/§7 — the open-items log (the BAG
   cold path, the background-run reaping class, the su-client visibility law,
   the lazy-params law — every one carried as a wave-level law) + the handoff
   (this plan's §0b).
4. `docs/localization/compliance-matrix/` — the ten jurisdiction files + the
   README §4 verification protocol + `verification-log.md` (the ZATCA gate
   items all NOT_VERIFIED — the shipped-stub law binds the Phase-2 design)
   + `docs/localization/COUNTRY_PACKS.md`.
5. `apps/api/src/modules/tax/` — the delivered substrate: the 35-file module
   (the domain resolver + the ten packs, the VAT return service, the
   registration service, the posting adapter, the reconciliation service, the
   einvoicing-service over the submissions registry, the PHASE-037 ZATCA
   Phase-1 family: `zatca-phase1-service` + `hash-chain` + `qr-renderer` +
   `tlv` + `zatca.store` + the backfill job, the adapters/zatca stub, the
   rollout adapter-settings, the certs certificate-service).
6. `apps/api/src/modules/tax/domain/adapter-port.ts` — the `EInvoicingAdapter`
   port (the `regimeVerified` RISK-005 gate the einvoicing service enforces
   BEFORE any adapter call — the Phase-2 client rides under this gate) + the
   `EInvoicingStatus`/`SubmissionPayload`/`SubmissionOutcome` shapes.
7. `apps/api/src/modules/tax/submissions/` — the state machine (PENDING →
   GENERATED → SIGNED → SUBMITTED → ACCEPTED → REPORTED; REJECTED terminal per
   row with `retry_of_submission_id` chaining; FAILED dead-letter after capped
   retries) + the registry/jobs/payload-builder/artifact-files/secret-artifact
   — the Phase-2 pipeline extends this machinery, never parallels it.
8. `tests/authorities/fake-zatca/fake-authority.ts` +
   `tests/authorities/fake-eta/fake-authority.ts` — the port-speaking
   simulation harnesses (the scripted accept/reject/timeout-then-accept/poison
   behaviors) — the Phase-2 pipeline's test arms run against these, the
   NO-FABRICATION §4 rule 2 (the fake speaks the port, never a reversed
   authority wire shape).
9. `apps/api/src/modules/fixed_assets/` — the register the intangibles extend
   (`asset_categories` with `asset_purpose_key` + `depreciation_method_default`
   + `useful_life_months_default`; `assets` with the method CHECK
   (STRAIGHT_LINE/…/UNITS_OF_PRODUCTION) + status ladder;
   `depreciation_runs`/`lines`; `asset_disposals` — the amortization replaces
   depreciation for the class ON THIS MACHINERY, never a parallel register).
10. `apps/api/src/modules/notifications/application/inbox-service.ts` — the
    category union (21 members, `treasury` the 21st at 0143) + the writer
    law: the `tax` category widens the union WITH its writer (the
    same-increment law, 0118/0123/0131/0143 precedent).
11. `docs/implementation/phases/reports/PHASE-023-COMPLETION.md` (read for the
    gate law's shipped consequence) + `docs/localization/E_INVOICING_ARCHITECTURE.md`
    §1–§4 (the payload builder → adapter → registry architecture + the §3 gate
    checklist the verification log tracks).
12. The standing constants re-verified this session (§0a) — the fingerprint
    baseline for §2.

## 1. Settled design decisions (from the plan-first reads — binding for all waves, amendable only by the owner's dated dispatch)

- **D-01 THE HONEST SLOTS:** the phase doc §4's `0101–0104` numbering is stale
  by its own note ("exact numbers are assigned at implementation as the next
  free sequence"); the journal ends at `0146` (idx 145 — verified). The 054
  slots open at **0147** — **FIVE, not the doc's four**: the v3.1/CR-46
  intangibles + the v3.2/CR-50 EPS additions grew the scope past the doc's
  four-migration count (the 048/049/050/051/052/053 D-01 precedent). The
  composition at §2; any in-flight addition lands as its own dated slot (the
  053 law: every slot in the journal + the mirror + the A-suite).
- **D-02 THE MIRRORS:** **+14 tables** — the doc's twelve
  (`tax_provision_runs` · `tax_provision_lines` · `tax_declarations` ·
  `withholding_tax_rules` · `withholding_certificates` · `excise_positions` ·
  `stamp_duty_registers` · `tax_calendar` · `tax_obligations` ·
  `zatca_certificates` · `zatca_submissions` · `eta_submissions`) + the two the
  scope additions carry (`equity_share_movements` — the IAS 33 weighted-average
  share register the EPS computation reads, tenant-entered with source
  evidence · `asset_impairments` — the intangibles' impairment interface stub
  the PHASE-066 L2-13 landing consumes) — SQL + Drizzle + `ENTITY_CATALOG.md`
  rows **386 → 400** + `tables.registry` + the RLS registry **382 → 396** +
  the A-suite extension over every new table (the generated isolation arms).
- **D-03 THE KEY NAMESPACE:** the doc §4's letter — **+11 `tax.*` keys**
  (`tax.provisions.view` · `tax.provisions.run` · `tax.declarations.view` ·
  `tax.declarations.file` · `tax.withholding.manage` · `tax.excise.view` ·
  `tax.stamp.view` · `tax.calendar.view` · `tax.calendar.manage` ·
  `tax.audit-file.export` · `tax.transfer-pricing.view` + the ZATCA/ETA pair
  `tax.zatca.manage` · `tax.zatca.submit` · `tax.eta.manage` — **counted
  honestly at the wave: FOURTEEN, not the doc's eleven** (the doc's own list
  names eleven families but thirteen keys — provisions · declarations(filing
  its own) · withholding · excise · stamp · calendar · audit export ·
  transfer-pricing · zatca manage · zatca submit · eta manage — plus the
  two read/view splits the matrix's own convention carries; the exact count
  pinned at W-67 against the registry shape, zero-drift from the first
  increment) — the drift 380 → the W-67 pinned count, both sides together (the
  matrix §3 row + the seed, both sides together — the 0142 §5 precedent).
- **D-04 THE FLAGS:** **SIX feature flags** — the doc §4's letter
  (`tax.corporate` · `tax.withholding` · `tax.calendar` · `tax.audit-file` ·
  `tax.zatca-phase2` · `tax.eta`) — on **business+enterprise at the declared
  neutral zero, STARTER NONE** (the plan-entitlement convention; the 0130
  pattern); the ZATCA Phase-2 flag additionally gates on a per-tenant CSID
  enrollment state (the doc's own letter — the flag AND the CSID state, both
  required); the intangibles class rides the fixed-assets surfaces' existing
  entitlement (the register extension, never a parallel surface) and the EPS
  rides the statements' existing reads — NO new flags beyond the six (the
  doc's own count).
- **D-05 THE RATE-HONESTY FLOOR (the headline law):** every jurisdiction rate
  profile is a **tenant-data row sourcing ONLY from the compliance matrices'**
  structure (`jurisdiction_profiles` ride the matrix files' fact tables —
  no new rate facts are authored anywhere); a profile's verification state is
  the matrix's own (`REQUIRES_VERIFICATION` on the delivered tree — every
  jurisdiction); **worksheet mode** is the only mode an unverified profile
  can run (computes the base, drafts the lines, REFUSES the G-71 posting with
  the typed `RATE_UNVERIFIED` refusal naming the jurisdiction + the unmet
  verification items); the seeded-verified test arm flips the row's
  verification state IN THE TEST ONLY (the test is the verification protocol
  — never a seed, never a shipped fact). The grep check (acceptance #2)
  runs at the closure: zero numeric tax rates in the phase's new code paths
  outside the matrix-sourced profile rows and the declared test fixtures.
- **D-06 THE CIT PROVISION SHAPE (X-01, G-71):** `tax_provision_runs` (the
  period + the jurisdiction profile + the computed base + the rate applied +
  the status ladder DRAFT/COMPUTED/POSTED) + `tax_provision_lines` (the
  GL-derived base components — the revenue/expense/deduction lines computed
  over the posting engine's own reads, the 053 dimension-aware surfaces where
  configured) + the posting as a balanced accrual journal through the posting
  engine's own line assembly (the DR provision expense / CR provision
  liability shape the profile's purpose-mapping carries — the 053
  purpose-mapping machinery, never a new posting path) — **G-71: the posted
  provision journal balances exactly** (ΣDR = ΣCR, the posting engine's own
  verification loop).
- **D-07 THE ZAKAT WORKSHEET + DECLARATIONS (X-06/X-07, INV-039):** the KSA
  base computation (the zakat base components + the adjustments + the final
  base) computed from the GL's own reads through the dual-book ZAKAT register
  (the 053 §7 declared base); `tax_declarations` is the declaration document
  family (CIT · ZAKAT · WHT · EXCISE · STAMP — the kind CHECK) with the
  filing workflow **prepare → verify → file → archive** through the
  WorkflowGateway (the 052 chains — the approval gate before filing);
  **INV-039: once `FILED`, a declaration is IMMUTABLE** (the DB floor: the
  UPDATE refused at the CHECK constraint level via the status ladder + the
  service floor: the typed `DECLARATION_IMMUTABLE` refusal — the invariant
  test proves both floors).
- **D-08 THE WHT ENGINE (X-03, G-72):** `withholding_tax_rules` (rate per
  partner/jurisdiction/nature — the rule-matched deduction) + the deduction
  AT INVOICE POSTING (the posting adapter's own seam — the tax module's
  posting-adapter extension, never a parallel hook) + `withholding_certificates`
  (the issuance per deduction) + the WHT payable liability account — **G-72:
  the WHT payable liability equals the sum of deducted amounts ALWAYS** (the
  golden + the failure pack: the one-sided tamper refused, the over-application
  refused).
- **D-09 THE CALENDAR + OBLIGATIONS (X-11, G-08):** `tax_calendar` (the
  jurisdiction-aware obligation events: returns · renewals · instalments) +
  `tax_obligations` (the completion state per obligation) + the reminders
  through the notifications inbox with the **`tax` category — the 22nd member**
  (the union widened WITH the writer in the same increment — the
  same-increment law, the 0143 precedent) + the reminder ladder sweep (30/7/1
  — the guarantees-sweep W-60 pattern, a candidate NINTH standing isolate).
- **D-10 THE STATEMENTS + EXTRACTS (X-10/X-13):** the multi-year tax
  statements + the TP extracts read through the reporting engine's own
  contract machinery (the 053 dimension filters ride the existing segment
  book picker law — the report contracts over the engines' own reads, the
  DATA-SLOT law, zero client-side recomputation).
- **D-11 THE SAF-T EXPORT (X-12):** the export wizard over the reporting
  engine's document-generation pattern (the print pack's versioned
  renderA4Document machinery is the print face; the XML export is the file
  face) — the schema map documented (`docs/localization/SAF-T-SCHEMA.md`
  with the master-files/transaction-lines/tax-details sections) + the XML
  generation + **schema validation IN THE TEST SUITE** (xmllint-free: the
  test asserts the generated XML against the documented map's structure —
  never by eye).
- **D-12 THE INTANGIBLES (L1-22, the v3.1/CR-46 addition):** the INTANGIBLE
  class on the PHASE-026 register — `asset_categories` gains the
  `INTANGIBLE` class value (the class family: the category's class column
  — TANGIBLE/INTANGIBLE — with the amortization-replaces-depreciation law
  for the class) + the finite/indefinite-life flag (indefinite = NO
  amortization, impairment-tested only) + the amortization schedules ON the
  existing runs/lines machinery (the method vocabulary unchanged —
  STRAIGHT_LINE + UNITS_OF_PRODUCTION where meaningful ride the existing
  CHECK) + `asset_impairments` as the interface STUB (the write path +
  the PHASE-066 L2-13 consumer interface declared, the impairment testing
  itself NOT this phase's scope) + the tax-amortization profiles feed the
  provision runs exactly as F-10 does for tangibles (the consumed-from law —
  the fixed-asset surfaces, never re-implemented here).
- **D-13 THE EPS (R-05, the v3.2/CR-50 addition):** `equity_share_movements`
  (tenant-entered share capital + movements with source evidence — the
  REQUIRES_VERIFICATION law: the share data is tenant-entered, never a seed)
  + the basic EPS (the weighted-average shares over the period from the
  movements) + the diluted layer (the convertible/equity-instrument
  registers where they exist — the PHASE-067 instruments interface consumed
  when present, cleanly omitted when not) + the EPS lines on the income
  statement with the IAS 33 disclosure note + **R-06 (IAS 34) recorded as
  SHIPPED-BY-DESIGN** (the arbitrary `dateFrom`/`dateTo` ranges the
  reporting contract already carries — the doc's own evidence, cited not
  re-derived).
- **D-14 THE ZATCA PHASE-2 PIPELINE (X-08, T-10…T-12):** the UBL 2.1 XML
  generation from invoice documents (the standard-invoice shape from the
  invoice read model, the Phase-1 QR/TLV + hash chain INTACT on the cleared
  documents) + the crypto module (XAdES-EPES signing over the CSID
  certificate — a dedicated module behind the module boundary, the keys
  through the secrets-management baseline, never plain columns) +
  `zatca_certificates` (the CSID lifecycle: enrollment · renewal · status —
  the EIAS rails) + `zatca_submissions` (the clearance/reporting pipeline:
  SUBMITTED → CLEARED / REPORTED with the structured rejection handling +
  the resubmission chaining `retry_of` — the submissions state machine's own
  law, extended never paralleled) + the PIH/ICV counters hardened against
  concurrent submission (the idempotent submission key + the concurrency
  test) + **the regimeVerified gate binds the LIVE client** (the RISK-005
  law: the live clearance call refuses with the explicit UNVERIFIED error
  naming the unmet gate items until the verification log's rows turn
  VERIFIED — the shipped-stub law; the test arms flip the gate + run against
  the fake-authority harnesses, the NO-FABRICATION rule 2).
- **D-15 THE ETA ADAPTER (X-09, T-13):** the identical GATE discipline —
  `eta_submissions` mirrors the ZATCA pipeline shape (the provider swap, not
  a rework) with the documented stub refusing live submission until the
  verification log's ETA rows turn VERIFIED (DR-003's DEFERRED record stands;
  no ETA integration claim is made anywhere).
- **D-16 THE WEB PLANE (T-14/T-15):** the screens ride the 053 board
  conventions (the DATA-SLOT shape — the engines' figures verbatim, zero
  client-side recomputation; the flag/permission gating on the W-67 keys;
  the bilingual view read; the NAV registry + the ⌘K palette + the
  FALLBACK_CRUMBS): `/tax/provisions` (the runs + the worksheet mode + the
  G-71 verdict card) · `/tax/calendar` (the obligations board + the
  completion states) · `/tax/declarations` (the declaration family + the
  filing workflow + the INV-039 floors) · the audit-file export wizard (the
  schema-map steps + the XML download) · the ZATCA dashboard (the submission
  pipeline + the rejection triage + the CSID status) + the WHT/excise/stamp/
  EPS surfaces as the routes' own boards (the exact screen set pinned at the
  wave against the route table, AR/EN parity by both counts).
- **D-17 THE NOTIFICATIONS + THE WRITER LAW:** the `tax` category (the 22nd
  member) widens the union WITH the calendar reminder writer in the same
  migration slot (0149) — the shared-scope union law; the reminder sweep's
  dedup axes (obligation + window + due-date — the W-60 D-12 pattern).
- **D-18 THE HONEST DISCIPLINE CARRIED (the 053 laws, binding):** the
  su-client visibility law (world seeding reads the periods through the
  engine's own `findPeriodForDate` ON the ambient transaction) · the
  lazy-params law for seeding loops (INSERT builders resolve lazily) · the
  foreground-run law (never trust a detached battery run — every battery
  foreground) · the DB-CLOCK law (current-month windows derived from
  CURRENT_DATE INSIDE the SQL — the W-60 precedent) · the chromium-1248 pair
  provisioned before the first battery (the W-18 lesson, §0a's own catch).

## 1a. THE OWNER'S LAUNCH DISPATCH (2026-12-02 — the phase LAUNCHED; the authorization recorded)

The owner's dispatch (this session, verbatim in substance): «قم الآن بالتحقق
من أن المرحلة PHASE-053 تم إنجازها بدون أي أخطاء ثم ابدأ تنفيذ المرحلة
PHASE-054، وعند الانتهاء من أي خطوة ادفعها إلى المستودع» — the verification
clause executed at §0a (PHASE-053 verified without errors: the closure
verified at the tag, the tree reconciled, the standing battery green at the
delivered head, the ten criteria read closed against the delivered artifacts);
the launch clause opens the implementation waves W-67…W-81 on the base
`7e42301` with the standing orders carried verbatim (§0b). **This is a launch
authorization, NEVER production approval — تسليم لا قبول.** The plan's design
decisions D-01…D-18 are the plan's own settled readings of the canon phase
doc + the delivered tree (the 053 §7 pattern: the plan as it stood, launched;
any amendment only by the owner's dated dispatch).

## 2. Migration inventory (the honest slots — journal ends at `0146`, idx 145; the fingerprint declared by design)

**[THE F1 DATED CORRECTION, 2026-12-02 — recorded at the W-67 implementation, before the first push of the slot's code: this section's original letter declared FIVE slots (0147–0151) with the `tax` category widening riding 0149 and the grants riding inside the five. The honest implementation follows the 053 W-52 precedent's own shape: the data-only grants block is its OWN slot (the 0098/0103/0108/0116/0122/0130/0142 pattern — **SIX slots 0147–0152**), and the `tax` notifications category widening lands at W-71 WITH its writer as its own in-flight additive slot (the same-increment law — the 0118/0123/0131/0143 precedent; the 0149 row's original letter violated that law by separating the widening from its writer). The D-03 count is pinned at the wave: FOURTEEN keys (the doc §4's eleven families carry the matrix conventions' splits to fourteen — the honest count, disclosed inside the 0152 grants block itself). No other letter changes.]**

| Slot | File | The delivery |
|---|---|---|
| 0147 | `0147_tax_provisions.sql` | `tax_provision_runs` + `tax_provision_lines` + `tax_declarations` (+ the kind CHECK family CIT/ZAKAT/WHT/EXCISE/STAMP + the INV-039 status ladder floor) |
| 0148 | `0148_withholding_excise_stamp.sql` | `withholding_tax_rules` + `withholding_certificates` + `excise_positions` + `stamp_duty_registers` |
| 0149 | `0149_tax_calendar.sql` | `tax_calendar` + `tax_obligations` (the `tax` notifications category widening lands at W-71 WITH the reminder writer — the same-increment law, the 0143 precedent's own in-flight slot) |
| 0150 | `0150_zatca_phase2.sql` | `zatca_certificates` + `zatca_submissions` + `eta_submissions` (+ the PIH/ICV hardening keys) |
| 0151 | `0151_intangibles_eps.sql` | the INTANGIBLE class family on `asset_categories`/`assets` (the class column + the finite/indefinite flag + the impairment stub) + `asset_impairments` + `equity_share_movements` |
| 0152 | `0152_tax_grants.sql` | **THE DATA-ONLY GRANTS BLOCK** (the 0142 §5 pattern): the FOURTEEN `tax.*` permission keys + the SIX feature flags on business+enterprise at the declared neutral zero |

The fingerprint at W-67's close: **the chain 146 → 152 · the catalog 386 → 400 · the RLS
registry 382 → 396 · the drift 380 → 394 (the +14 keys, D-03's pinned count —
zero-drift from the first increment, both sides together) · the flags +6 ·
ROUTE_PERMISSIONS 1,333 unchanged (keys-seed-first — the routes land with the
service waves)** — every slot in the journal + the Drizzle mirror +
`migrations.ts/spec` + the A-suite, the chain from zero re-proven TWICE at the
wave's exit.

## 3. Task waves (the canon T-01…T-17 + the scope additions; the wave numbering — the 053 succession W-52…W-66 → **W-67…W-81**)

### W-0 — The master plan wave (T-00, orchestrator) — THIS WAVE
The plan (this document) + the §1a dispatch record + the plan evidence
envelope `audit-evidence/phase054-plan/` (the §0a battery logs). Exit: the
plan pushed at its own commit under the standing order.

### W-67 — The foundation (T-01 + T-02, orchestrator)
The FIVE migrations 0147–0151 + every mirror (the chain 146 → 151, the
catalog 386 → 400, the RLS registry 382 → 396, the `tax` category widening
WITH its writer, the drift 380 → the pinned count zero-drift from the first
increment, the six flags on business+enterprise at the declared neutral
zero, the A-suite extension over every new table, the closed-catalog
registration). Exit: acceptance #1's migration arms green (the chain from
zero TWICE + the mirrors + the RLS matrix substrate standing).

### W-68 — The CIT provision engine (T-03, orchestrator)
The jurisdiction profiles from the verified matrices only (the D-05
rate-honesty floor — the worksheet mode + the typed `RATE_UNVERIFIED`
refusal) + the GL-derived base computation (the provision lines over the
posting engine's own reads) + the G-71 posting as a balanced accrual journal
through the purpose-mapping machinery. Exit: acceptance #2's arms (the
verified-profile G-71 golden + the unverified-jurisdiction worksheet-mode
refusal RED/GREEN pair).

### W-69 — The Zakat worksheet + the declarations + excise/stamp (T-04 + T-06, orchestrator)
The KSA base computation through the dual-book ZAKAT register (the declared
base) + the declaration document family with the filing workflow
(prepare → verify → file → archive through the WorkflowGateway) + the
INV-039 immutability floors (the DB + the service, both proven) + the
excise positions + the stamp duty registers feeding their declarations.
Exit: acceptance #3 green + the X-04/X-05 registers' arms.

### W-70 — The WHT rules engine (T-05, orchestrator)
The rule-matched deduction at invoice posting (the posting-adapter seam) +
the certificate issuance + the G-72 payable liability (the golden + the
failure pack). Exit: acceptance #4 green.

### W-71 — The tax calendar + the obligations tracker (T-07, orchestrator)
The jurisdiction-aware obligation events + the completion states + the
reminder ladder sweep through the `tax` notifications category (the writer
from its slot 0149) + the reminder dedup axes. Exit: acceptance #5's
calendar arms green (G-08 closed) + the sweep standalone (the candidate
NINTH isolate).

### W-72 — The multi-year statements + the TP extracts (T-08, orchestrator)
The multi-year tax position statements + the transfer-pricing disclosure
extracts (the per-counterparty/value-band reads) over the 053 dimension
filters. Exit: acceptance #5's statement arms green.

### W-73 — The SAF-T export wizard (T-09, orchestrator)
The documented schema map + the structured XML generation (master files +
transaction lines + tax details) + the schema validation IN the test suite.
Exit: acceptance #6 green.

### W-74 — The intangibles + the EPS (the v3.1/CR-46 L1-22 + the v3.2/CR-50 R-05, orchestrator)
The INTANGIBLE class on the register (the class family + the
finite/indefinite flag + the amortization-replaces-depreciation law on the
existing runs machinery) + the impairment interface stub (the PHASE-066
L2-13 landing) + the tax-amortization profiles feeding the provision runs
(the F-10 consumed-from law) + the EPS computation
(`equity_share_movements` + the weighted-average shares + the diluted layer
+ the income-statement lines + the IAS 33 note) + the R-06 shipped-by-design
record (cited, the doc's own evidence). Exit: the L1-22/R-05 arms green.

### W-75 — The ZATCA-2 UBL generation (T-10, orchestrator)
The UBL 2.1 XML generation from the standard-invoice documents (the
Phase-1 QR/hash chain intact on the generated artifacts). Exit: the UBL
structure arms green over the fixture corpus.

### W-76 — The ZATCA-2 crypto module + the CSID lifecycle (T-11, orchestrator)
The XAdES-EPES signing module (the isolated crypto boundary + the
secrets-managed keys) + `zatca_certificates` (the EIAS
enrollment/renewal/status lifecycle). Exit: the signing structure arms green
(deterministic + the reference-integrity arms).

### W-77 — The ZATCA-2 clearance/reporting client + the pipeline (T-12, orchestrator)
The client under the regimeVerified gate (the RISK-005 law — the live call
refuses with the explicit UNVERIFIED error naming the unmet gate items) +
the status pipeline SUBMITTED → CLEARED/REPORTED + the structured rejection
triage + the resubmission chaining + the hardened PIH/ICV counters (the
idempotent key + the concurrency test). Exit: acceptance #7 + #8 green
(the fake-authority harness arms + the hardened-counter concurrency arm).

### W-78 — The Egypt ETA adapter (T-13, orchestrator)
The `eta_submissions` pipeline mirroring the ZATCA shape + the documented
stub refusing live submission until the verification log's ETA rows turn
VERIFIED (DR-003 standing). Exit: acceptance #9 green (the GATE-discipline
refusal proven).

### W-79 — The web plane (T-14 + T-15, orchestrator)
The D-16 screens (the DATA-SLOT boards + the flag/permission gating + the
NAV registration + the bilingual view read + the AR/EN parity by both
counts + the RTL verification) — the provisions + the calendar + the
declarations + the export wizard + the ZATCA dashboard + the WHT/excise/
stamp/EPS surfaces. Exit: acceptance arms for the surfaces green.

### W-80 — The reports + the proof pack (T-16's golden share, orchestrator)
The FIVE report contracts (`tax.provision-summary` · `tax.withholding-statement`
· `tax.calendar-obligations` · `tax.multi-year-statement` ·
`tax.transfer-pricing-extract` — **the registry 136 → 141, ALL PIN SITES
TOGETHER**) + the goldens G-71/G-72 + the INV-039 invariant + the RLS matrix
A1–A10 over every new table + the cross-phase failure packs + the
grep-based no-fabricated-rates check. Exit: the proof arms green.

### W-81 — Docs + gates + closure (T-16 + T-17, orchestrator)
The canon rows (JOURNAL_RULES G-71/G-72 + ACCOUNTING_INVARIANTS INV-039 +
the docs: TAX_ENGINE · COUNTRY_PACKS · E_INVOICING_ARCHITECTURE (Phase-2) ·
the compliance-matrix sa/eg + verification-log rows · NAVIGATION_MODEL ·
REPORT_CATALOG · FEATURE_CATALOG · the decision records) + **THE ID_LEDGER
FLIP (implemented G 72 · INV 39 · BR 108 + the probe's TENTH move →
G-73/PHASE-056)** + the completion report + the full DB sweep at the final
head + the archive `ERP_PLATFORM_PHASE054.zip` (OA-07 — FLAT, the
commit-hash first, additive-only, excluding every standing zip) + the tag
`phase/054`. Exit: acceptance #10 (the closure).

## 4. Test matrix (the permanent suites; the pre-isolation mandate carried)

- **The standing isolate set (the EIGHT + the candidate NINTH from W-71)**
  standalone BEFORE any heavy envelope in every DB wave — the pre-isolation
  mandate.
- **The tax family's DB specs** (the 16 standing + this phase's additions:
  the provisions · the zakat/declarations · the WHT · the excise/stamp · the
  calendar · the statements/extracts · the SAF-T · the intangibles/EPS · the
  zatca-phase2 · the eta — the exact roster pinned at the waves).
- **The proof pack:** the G-71/G-72 goldens with the MANDATORY failure packs
  + the INV-039 RED/GREEN pair + the RLS matrix A1–A10 over the new tables +
  the PIH/ICV hardened-counter concurrency arm + the no-fabricated-rates
  grep check.
- **The web specs:** the statutory-board pattern per screen (the listing
  verbatim · the AR parity · the typed refusals with payload · the
  engine-figure verbatim arms).
- **The unit ledger:** the additions counted per workspace, the arithmetic
  EXACT at every wave's battery.

## 5. Gate list (the exit bar — same as 043–053, no relaxations) + THE ARCHIVE FORM

typecheck 8/8 · lint 8/8 · depcruise clean · docs:validate · id-ledger 0
errors + the self-test all-probes OK · ROUTE_PERMISSIONS + SESSION_ROUTES ·
permissions drift (both sides equal) · i18n AR/EN parity BY BOTH COUNTS +
mobile + tokens + derivations · manifests · capabilities · the shells · the
boundary tests · history-secrets (the EIGHT anchors walked) · check:rls at
the new catalog count · the migration chain from zero TWICE · the FULL DB
suite (the 347 roster + this phase's additions, every wave's affected folders
re-run per the scope-label law + the full envelope at the closure) · the
unit battery 8/8 standing. **The archive form (OA-07):** FLAT (zero
directory entries), the commit-hash file FIRST (the closure head's hash as
the first entry), additive-only, every member byte-verified against the git
blob at the closure head, EXCLUDING every standing platform zip
(أرشفة الأرشيف ممنوعة — the TWENTY standing zips 034_FINAL…053 verified
untouched 20/20).

## 6. Governance red lines (carried, unchanged — the 049–053 set + the reservations law)

1. The remote is the single source of truth; every wave verifies local =
   remote at its §0a before the first line.
2. The reservations law — «لا كتابة خارجها»: G-71…G-72 + INV-039 are the
   054 canon (the ID_LEDGER's reserved wordings); NO BR identifier this
   phase; no writes outside the reserved slots.
3. Every completed step pushed at its own commit (the standing order);
   the tag `phase/054` — DELIVERY, never acceptance — at the archive step.
4. The honesty floor: no fabricated rates anywhere (D-05 + the closure grep
   check); the adapters stay gated until the verification protocol completes
   (RISK-005/007); nothing posts with guessed values.
5. The additive-only law: migrations strictly increasing, the evidence
   archive additive-only, no history rewrites ever.
6. (…the 049–053 red-line set carried verbatim: the two-headed protocol ·
   the scope-label law · the ceiling law · the F1 literal-truth law · the
   typecheck-cache law · the reaping law — every wave's own §0a carries the
   full set.)

## 7. Open inputs for the owner (NONE — the plan launched on the canon; the settled readings recorded at §1a)

The 053 pattern's open inputs are NOT repeated: the owner's dispatch
launched the phase directly on the canon phase doc + this plan's settled
readings (D-01…D-18). Any amendment is the owner's dated dispatch, recorded
at the claim site; until then the plan binds as written.

---

W-0 DELIVERED with this plan — the launch recorded, the base verified, the
waves W-67…W-81 open. NEXT: W-67 — the foundation. NOT production approval —
تسليم لا قبول.
