# PHASE-063 Master Plan — Gulf & Arabic Differentiators (المميزات الخليجية والعربية)

Owner: orchestrator (main agent). Phase doc: `docs/implementation/phases/PHASE-063.md`
(T-01…T-14 are the canon task spine; this plan keeps those numbers, adds T-00
the master plan AND its own foundation wave (disclosed — the canon carries no
DB-foundation task; the 062 W-209 shape: the migrations/grants/flags land as
the plan's own wave before the first service wave).

Register: CR-33 · Wave 4 — the fourth Wave-4 pillar (COMPLETENESS_ROADMAP
§6.3/§6.5 + COMPLETENESS_REGISTER CR-33: DF-01…DF-06 · DF-08 · DF-10 · DF-54 ·
IN-05 + OA-01 — the honest per-item binds at D-08/D-13: DF-04 SHIPPED (the
PDC substrate consumed), DF-08 DELIVERED by 048 (the citation is evidence
context, never a re-touch), DF-07/09 SHIPPED untouched; the operative set is
DF-01 Hijri · DF-02 seasons · DF-03 Tafqeet · DF-05 Yemen · DF-06 JoFotara ·
DF-10 Islamic finance · DF-54 the GCC matrix · IN-05's JoFotara leg · OA-01
numerals). The Wave-4 pillar PHASE-062 closed at its archive
`ERP_PLATFORM_PHASE062.zip` + the tag `phase/062` on the closure archive head
`47f0ef30` (W-228, the standing zips carried 28/28, the final constants: the
chain 228 · the catalog 484 · the drift 467 = 467 · ROUTE_PERMISSIONS 1,742 +
SESSION_ROUTES 73 + PUBLIC_ROUTES 33 · NAV_ITEMS 195 (17 groups) · the
registry 156 (the window 61) · i18n 10,818 = 10,818 + mobile 371 · the battery
3,394 · the DB suite 447 file-entries (442 unique) · 6,304 GREEN · implemented
G 78 · INV 44 · BR 108).

Authority chain: PHASE-063.md → [CR-33](../docs/planning/COMPLETENESS_REGISTER.md)
(evidence base FULL_GAP DF/IN families + §D OA-01) → the delivered baseline
(PHASE-037 the ZATCA GATE discipline + counter chain + real-QR substrate the
JoFotara stub follows · PHASE-045 the shift/roster engine the seasonal
patterns consume · PHASE-062 the numerals flag + the locale-pack substrate +
the print-template designer + the fiscal-closing checklist (PP-09) — 063's
rendering planes are its delivery surfaces · PHASE-043 the MRP reorder
suggestions the demand profiles feed · PHASE-048 the Gulf-contracting
substrate (DF-08) the differentiators sit on — all stable surfaces extended
never rewritten) → IMPLEMENTATION_PROTOCOL.md (the gates law, the honesty
rules).

## 0a. THE LOCAL = REMOTE VERIFICATION (the standing law — this session's FIRST act, before the first line)

- **The remote = the single source of truth** (`git ls-remote origin`):
  `refs/heads/main` = `47f0ef30…` AND `refs/tags/phase/062` = `47f0ef30…` —
  the closure archive head pushed, the tag on the remote, the local `main`
  at the same `47f0ef30`, the tree clean, zero diff. **VERDICT: PHASE-062
  delivered without errors and without gaps — the phase opens on the
  delivered head `47f0ef30`.**
- **The archive verified on disk:** `ERP_PLATFORM_PHASE062.zip` present,
  40,604,380 bytes — byte-for-byte the W-228 delivery claim (the TWENTY-NINTH
  standing zip).
- **The standing fast gates re-run THIS session at the delivered head**
  (every line the live output, logged in `audit-evidence/phase063-plan/`):
  docs:validate **35/35** (495 markdown files under docs/) · id-ledger **0
  errors** (implemented **G 78 · INV 44 · BR 108**; reservations **8 phases /
  2 ids — G-79 (this phase's own) + INV-045 (PHASE-064's, never written
  here)**; 68 phase docs, 95 claim ids, 2,517 reference ids) ·
  permissions-drift **467 = 467** · i18n-parity **10,818 = 10,818** no empty
  values · mobile-i18n **371 = 371** · the preview **localhost:3000 → HTTP
  200** at the session open.
- **THE FRESH-CONTAINER BOOT PROTOCOL (the standing recalls, honored before
  any gates window):** `export PATH=$HOME/.local/bin:$PATH` (corepack at the
  packageManager pin pnpm@9.15.9 — verified 9.15.9 / node 24) · the
  Playwright chromium-headless-shell provisioning on fresh containers
  (`pnpm exec playwright install chromium-headless-shell` — the documented
  first-pass-RED class) · **THE MEMORY LAW (the W-170/W-224/W-226 class,
  re-pinned): every typecheck/lint/battery window rides `--concurrency=1` +
  the heap ceiling 2560 + the preview STOPPED for the window** (the 2-CPU/
  3.9-GiB container class OOM-kills the parallel run with the dev-server
  live; the preview restored via the canonical `.zcripts/dev.sh` after) ·
  the vitest filter without `--` · the foreground-only battery runs,
  sequential per-package when the parallel turbo run crashes the worker IPC
  (the reaping law) · **the parsed-summary verdict law: every DB-suite
  invocation derives its verdict from the PARSED SUMMARY, never the process
  exit code** (`EXIT=0 VERDICT=RED` is the standing pathology — the
  run-part.sh v2 pattern) · the depcruise no-circular gate is a CLOSURE gate
  (the full-AppModule boots surface cycles the per-wave subset boots never
  enter; the fix moves responsibility DOWN, never a `forwardRef` patch).

## 0b. The honest inventory (bound at implementation start)

The phase doc §4's numbers are the authoring-time claims (the "~0130+"
migration guess predates the 044–062 waves' slot consumption — the
reservation note in the phase doc's own G-79 line is the same class); the
honest bind (the 062 §0b precedent — every count below is what the waves
deliver):

- **Migrations — THREE slots, the chain 228 → 231 (D-01/D-14):**
  `0229_localization_seasons.sql` (season_packs + season_demand_profiles +
  **the user_ui_preferences EXTENSION — the additive `calendar` column,
  D-02, the honest re-bind: the phase doc's "user preference delivered by
  PHASE-062" is the numerals flag only; 062 stored NO calendar preference**) ·
  `0230_localization_islamic_finance.sql` (islamic_finance_products +
  islamic_finance_contracts + islamic_finance_installments) ·
  `0231_localization_grants.sql` (the data-only grants block — the
  0215/0228 precedent: the FIVE keys + the FIVE feature flags, both sides
  together, zero-drift from the first increment; **the grants ALWAYS last —
  keys-seed-first, zero routes before the service waves**).
- **Tables — FIVE new + ONE extended (the catalog 484 → 489):** NEW:
  season_packs, season_demand_profiles, islamic_finance_products,
  islamic_finance_contracts, islamic_finance_installments — every one SQL +
  Drizzle mirror + an `ENTITY_CATALOG.md` row (CR-36 a) + the
  TENANT_TABLES_REGISTRY entry + the RLS grants + the A1–A10 suite extension
  (CR-36 e; the registry already carries user_ui_preferences at line 923).
  **EXTENDED:** `user_ui_preferences` (0220 — the 062-delivered substrate:
  `calendar text IN ('gregorian','hijri','dual') DEFAULT 'dual'` — additive,
  the D-02 reading; the existing numerals/theme/density columns untouched).
  The Umm al-Qura + Tafqeet services are **pure services on shipped data —
  NO tables** (the phase doc's own law); the JoFotara stub carries **no
  tables until verification lifts the stub**; the prayer hints carry no
  table (the flag + a pure computed service, D-11).
- **Permissions — FIVE keys (the drift 467 → 472, zero-drift from the first
  increment, seed = matrix = catalog, both sides together):**
  `localization.seasons.manage` · `localization.calendar.manage` ·
  `localization.islamic-finance.manage` · `localization.islamic-finance.post`
  (**SoD: creator ≠ poster** — the phase doc's own law) ·
  `localization.country-packs.manage`. ROLE GRANTS (the 0056 owner law): the
  OWNER template gets ALL FIVE; the ACCOUNTANT gets
  `localization.calendar.manage` (the closing checklist's Hijri labels +
  the period mapping are the close's own surface) +
  `localization.islamic-finance.post` (the posting plane — an accountant
  posting an owner-authored contract is exactly the SoD shape); the other
  templates get NONE. The honest least-privilege floor (the plan's own
  reading, disclosed): the per-user rendering — calendar mode, numerals,
  the Tafqeet line on prints — rides the session plane + the 062
  preference surfaces, **never a permission wall** (the 062
  accessibility-floor precedent); the three report rows' Perm cells ride
  the family keys (the `sales.rebates` precedent): season-comparison →
  `localization.seasons.manage` · the Yemen pair →
  `localization.country-packs.manage`.
- **Feature flags — FIVE (the closed-catalog registration at
  feature-catalog.ts rides the SAME increment; template-composable grants
  CR-36 f):** `localization.hijri` (the dual-calendar + period-filter +
  closing-notes family; the sub-flag `localization.hijri.prayer-hints`
  default **OFF** — "optional" by the phase doc's own letter) ·
  `localization.tafqeet` (default-ON for Arabic document prints with the
  TENANT off-switch) · `localization.seasons` ·
  `localization.islamic_finance` · `localization.jofotara` (**stub-gated —
  typed REQUIRES_VERIFICATION errors until verified**). ALL FIVE
  BUSINESS+ENTERPRISE (STARTER none — the 062 F1 law; the plan's own
  tiering reading, disclosed). The Yemen/GCC country-pack worksheets ride
  the EXISTING report-engine + tax-engine entitlements — no sixth flag.
- **i18n:** +~240 keys ×2 AR/EN (the band +200…+300: seasons ~50 · Islamic
  finance ~70 · calendar/period filters ~30 · Tafqeet ~15 · JoFotara ~15 ·
  the Yemen/GCC labels ~30 · numerals/preferences ~10 · nav ~6 · report
  titles/params ~15); parity equality re-run by BOTH counts at every web
  wave (CR-36 c). **No new locale packs** (the phase doc's own law — pack
  content is owner-planned data on the 062 substrate; AR/EN stay
  canonical). **Mobile 371 UNCHANGED** (the canon spine assigns T-02/T-13
  to web; no mobile task — disclosed as this plan's own honest boundary;
  the mobile parity suite stays standing).
- **NAV:** +3 items — المواسم / Season packs (group 8 المحاسبة — the budgets
  adjacency) · التمويل الإسلامي / Islamic finance (group 8 — products/
  contracts/installments as tabs, the W-202 panel precedent) · فوترة الأردن
  JoFotara / Jordan e-invoicing (group 10 الضرائب والامتثال — the ZATCA
  Phase-2 + Egypt ETA adjacency). The Yemen worksheets ride the report
  registry's catalog surfaces (group 11 — no new item); the GCC matrix is
  documentation; the calendar/numerals preferences ride the EXISTING
  settings surfaces. NAV_ITEMS 195 → 198 · NAV_GROUPS 17 UNCHANGED ·
  NAVIGATION_MODEL §1.21 + the ⌘K registry consumers updated.
- **Reports — THREE contracts (the registry 156 → 159):**
  `localization.season-comparison` (T-07) · `localization.yemen-sales-tax`
  (T-11) · `localization.yemen-zakat-al-mal` (T-11 — both
  REQUIRES_VERIFICATION-labeled). The `localization` data-source module
  registers on the report engine — **the window 61 → 62** (the
  data-source-module window, declared at T-07's wave).
- **ROUTE_PERMISSIONS:** 1,742 → the extended count at the API waves
  (~+20–25 routes: seasons CRUD + demand profiles + the Islamic-finance
  family + the post seam + the country-pack config + the JoFotara draft
  endpoints; each landing wave carries its dated note in
  `route-permissions.ts`; the recount re-run at the docs wave — the W-225
  tsx-recount discipline) · SESSION_ROUTES 73 → the extended count ·
  **PUBLIC_ROUTES 33 UNCHANGED** (no public endpoints — the JoFotara stub
  is session-authed, the Yemen worksheets ride the report engine, the
  055 public-auth floor does not widen).
- **The EXPLAIN budgets (OA-06):** the hot paths — season_packs (tenant,
  kind, window) · season_demand_profiles (tenant, pack, item — the 043
  reorder join EXPLAIN-verified on the largest seeded set) ·
  islamic_finance_contracts (tenant, status, customer) ·
  islamic_finance_installments (tenant, contract, due_date) — the budget
  rows in the migration spec at the foundation wave.
- **Goldens — EXACTLY ONE: G-79** (murabaha non-interest consistency — the
  ID_LEDGER §2 row, this phase's OWN allocation; the canon row lands ATOMIC
  with the T-08 writer: `JOURNAL_RULES.md` §7 + note 31 + the
  `ACCOUNTING_INVARIANTS.md` cross-reference, the 061 D-20
  binding-at-the-delivery precedent). **INV-045 stays PHASE-064's — NEVER
  written here (لا كتابة خارجها).** No other goldens/INV/BR rows (the phase
  doc §4's own law).
- **The battery / the DB suite:** the unit battery 3,394 → the extended
  count (the Umm al-Qura round-trip suite + the Tafqeet golden set + the
  G-79 posting specs + the season-feed specs + the JoFotara fail-closed
  specs + the numerals render specs land with their waves); the DB suite
  447 file-entries · 6,304 GREEN → the extended counts at the gates wave
  (the 063 chunks + the A1–A10 extension's five new tables).

## 1. The settled readings (D-01…D-16)

- **D-01 THE THREE SLOTS:** 0229 seasons (incl. the user_ui_preferences
  extension) · 0230 Islamic finance · 0231 the data-only grants block (the
  grants ALWAYS last — the 0215/0228 law). The chain 228 → 231.
- **D-02 THE CALENDAR PREFERENCE (the honest re-bind):** the phase doc
  says "per the user preference delivered by PHASE-062
  (`user_ui_preferences`)" — but the DELIVERED table stores numerals only
  (theme · numerals · density · default_landing · sidebar_order ·
  tour_states; 062's D-13 stored the numerals flag and rendered nothing).
  063 adds the additive `calendar` column itself, DEFAULT **'dual'** — the
  phase's own letter is "dual-calendar display everywhere" and the product
  is Arabic-canonical; existing users see the second Hijri line
  immediately (a display layer ONLY — the fiscal periods stay Gregorian,
  the phase doc's own out-of-scope law: no second fiscal-calendar engine).
  Disclosed as this plan's own delta in the catalog row's dated note.
- **D-03 THE UMM AL-QURA SERVICE (DF-01):** pure service on tabular data
  **shipped in-repo as data** (no external API, no table); Gregorian↔Hijri
  with round-trip identity over the FULL shipped range (the shipped range
  covers at least 1340–1500 AH ≈ 1920–2077 CE — bound at the wave, the
  acceptance's "every date in the shipped tabular range" read literally);
  **REQUIRES_VERIFICATION markers on edge dates** (the tabular
  approximation diverges from the official moon-sighting announcements
  near month boundaries) with the official Umm al-Qura calendar source
  linked IN-PRODUCT; **no fiscal automation depends on an unmarked edge
  date** (the phase doc's own law — the marker surfaces before any
  fiscal action).
- **D-04 THE TAFQEET SERVICE (DF-03):** versioned PURE service
  (deterministic — no clock/locale dependency; corrections are deliberate
  through the version bump); the grammar covers currency units + fractions
  + dual/plural forms (مائتان · ثلاثمائة · ألفان · ريالان · هللتان) with
  the currency-unit map (ريال/هللة · درهم/فلس · دينار/فلس …) shipped as
  extensible data; the **golden test set of numbers → exact Arabic
  strings** including the audit's legal-adjacent cheque amounts, reviewed
  by a native-Arabic reviewer BEFORE merge (the phase doc's own risk law
  — the sign-off recorded in the completion report); default-ON for
  Arabic document prints with the tenant off-switch.
- **D-05 THE SEASON PACKS SHAPE (DF-02):** `season_packs` (name/name_ar,
  kind IN (ramadan, hajj, eid, custom), the Gregorian window,
  budget_template jsonb — consumed by the EXISTING budgeting module's
  planes, never a parallel budgets table · shift_pattern jsonb — the
  payload the 045 roster engine consumes, never a second roster engine ·
  status) + `season_demand_profiles` (pack FK, item FK, the uplift/factor
  fields, notes) feeding the 043 reorder suggestions **through the
  EXISTING MRP engine's demand hooks — 063 never re-implements reorder
  math**. The five-table inventory honored: no tables beyond the phase
  doc's five.
- **D-06 THE ISLAMIC FINANCE SHAPE (DF-10):**
  `islamic_finance_products` (the template pack: structure IN (murabaha,
  tawarruq), the account refs — cost account, markup-receivable,
  Islamic-finance-profit — bound to the CHART_OF_ACCOUNTS purposes) ·
  `islamic_finance_contracts` (customer, product, cost amount, fixed
  markup, installment count, the schedule) · `islamic_finance_installments`
  (contract FK, due dates, amounts, status). **No interest by
  construction:** the deferred installment markup is recognized ONCE as
  fixed profit and NEVER re-valued with time; every posting set rides the
  EXISTING posting engine (the INV-001…022 monopoly — never a second
  posting path); the amounts ride numeric(19,4) (the money-decimals law);
  the **Sharia-board disclaimer on every surface and document** (the
  platform ships accounting structures, not religious rulings — the phase
  doc's own boundary).
- **D-07 THE G-79 WIRING + THE RESERVATIONS:** G-79 (murabaha
  non-interest consistency — every murabaha/tawarruq posting set is
  interest-free by construction: cost + fixed markup posts to the
  designated markup-receivable and Islamic-finance-profit accounts, ZERO
  postings to any interest-bearing purpose, deferred markup never
  re-valued with time) is **063's own allocation** (the ID_LEDGER §2 row;
  the checker's live reservations = exactly 2 ids: G-79 here + INV-045 at
  064). The canon row lands **ATOMIC with the T-08 writer** (JOURNAL_RULES
  §7 + note 31 + the ACCOUNTING_INVARIANTS cross-reference, same commit —
  the 061 D-20 binding-at-the-delivery precedent). INV-045 is PHASE-064's —
  never written here; the neighbor phases' ids are never written here
  (لا كتابة خارجها).
- **D-08 THE JOFOTARA GATE DISCIPLINE (DF-06, IN-05):** stub-until-
  verified — the 037 ZATCA pattern followed exactly: generation-side
  scaffolding (the UBL payload shapes, the counter chain, the QR block
  reusing the 037 real-QR substrate), **typed REQUIRES_VERIFICATION errors
  that FAIL CLOSED on any clearance attempt**; NO live clearance calls, NO
  tables, NO real credentials ever in the repo (the GATE law — the 054
  discipline); the verification lift is a future owner-driven change
  against the verified published JoFotara documentation. IN-05's three
  legs stay one-owner-per-gap: ZATCA (037) · ETA Egypt (054) · JoFotara
  (063, stub).
- **D-09 THE YEMEN + GCC + OM/BH PACKS (DF-05, DF-54):** the Yemen
  worksheets = TWO report contracts under the verification discipline —
  computation shapes shipped, rates/thresholds marked
  REQUIRES_VERIFICATION until confirmed against official sources (labels
  that make unverified rates impossible to mistake for confirmed ones);
  the GCC e-invoicing readiness matrix = **DOCUMENTATION** (the tax
  compliance pack): the BH/KW/OM/QA staged plans in the ZATCA/JoFotara
  pattern — which platform pieces each mandate reuses; documentation, NOT
  adapters; the OM/BH VAT depth = the return-worksheet depth on the
  EXISTING tax engine (the 054 substrate — zero new engine surface).
- **D-10 THE NUMERALS COMPLETION (OA-01):** the 062-stored flag
  (user_ui_preferences.numerals) now RENDERS ٠١٢٣٤٥٦٧٨٩ across all
  numeric surfaces (lists, documents, prints, reports, KPI chips) — the
  062 groundwork consumed verbatim, the 062 handoff's own letter; the
  digit-shape correctness verified **per font** (Arabic-Indic
  ٠١٢٣٤٥٦٧٨٩ vs Eastern Arabic-Indic ۰۱۲۳۴۵۶۷۸۹ forms — the shipped font
  set verified and documented per font); **CSV/Excel exports KEEP ASCII
  digits in machine-readable fields** (parsability preserved — the phase
  doc's own law). The canon assigns T-13 to the web layer; the mobile
  plane is NOT claimed this phase (disclosed — the mobile parity suite
  stays standing).
- **D-11 THE PRAYER HINTS (T-03):** the `localization.hijri.prayer-hints`
  sub-flag (default OFF — "optional flag" by the phase doc's own letter)
  + a pure computed hint service on the same tabular/verification
  discipline (the computation method + the official source linked,
  REQUIRES_VERIFICATION honesty for the method); the surfaces are HINT
  CHIPS on the deferred-post + batch-print jobs — **nothing is ever
  blocked or automated by it** (the phase doc's own law). No table; the
  flag rides the feature-catalog closed registration.
- **D-12 THE FLAGS + THE PLAN TIERING:** the FIVE flags at §0b; ALL
  BUSINESS+ENTERPRISE (the 062 F1 law — STARTER none; the plan's own
  tiering reading, disclosed: the Gulf differentiators are the
  BUSINESS/ENTERPRISE buyer's RFP spine, while the per-user rendering
  preference itself rides the session plane on every plan).
- **D-13 THE DF-08 CONFLICT SETTLED (the phase-doc-wins law):** the
  register CR-33 row and the roadmap §5 phase table cite DF-08 in the
  evidence base, but the phase doc's T-spine carries NO contracting task;
  the roadmap §6.3's one-owner-per-gap law assigns DF-08 (Gulf
  contracting — progress certificates + retention) to PHASE-048,
  DELIVERED 2026-11-21 (retention_accounts + the bilingual contracting
  print pack — the entity catalog's own row). The phase doc wins: 063
  does NOT re-touch contracting; the DF-08 citation is honored as the
  cluster's evidence context (the Gulf-contracting depth the
  differentiators sit on — the Arabic prints and Tafqeet lines render
  on 048's templates through the 062 designer, never a rewrite). Same
  class: DF-04 (PDC cheques) is SHIPPED — the cheque prints the Tafqeet
  lines render on are the delivered PDC substrate, never re-touched.
- **D-14 THE MIGRATION-SPEC DRIFT:** the phase doc §4's "~0130+ at
  planning time" is the authoring-time guess (2026-11-10) predating the
  044–062 slot consumption; the honest bind is 0229–0231 on the 228
  chain (the 062 §0b precedent; the phase doc's own G-79 reservation
  note discloses the same re-coordination class).
- **D-15 THE NAV BIND:** NAV_ITEMS 195 → 198 (+3: seasons + Islamic
  finance [group 8] + JoFotara [group 10]) · NAV_GROUPS 17 UNCHANGED —
  the plan's own reading (the surfaces compose into the existing groups;
  no new group: the localization family is a module, not a workspace
  pillar), disclosed.
- **D-16 THE STANDING INVARIANTS (never touched):** the RLS monopoly
  (every new table tenant_id + the registry + the A1–A10 teeth) · the
  posting-engine monopoly (G-79 rides the existing engine; the
  murabaha posting templates are configuration of the existing posting
  machinery, never a parallel path) · INV-001…INV-044 untouched · the
  money-decimals law (numeric(19,4) everywhere, the Islamic-finance
  amounts included) · the reversals-only undo law · the fiscal periods
  stay Gregorian (Hijri is display + filtering + closing notes ONLY) ·
  PUBLIC_ROUTES 33 (no public endpoints) · the standing zips (29) never
  re-archived.

## 2. The wave ledger

Every wave lands at its own commit, pushed at its own completion (the
standing order «عند الانتهاء من أي خطوة ادفعها إلى المستودع»). The canon
task spine keeps the phase doc's numbers T-01…T-14; the foundation wave is
the plan's own (disclosed — the canon carries no DB-foundation task, the
062 W-209 shape). The dependency order is the phase doc's own: the Umm
al-Qura service before the dual-calendar rendering; the Tafqeet platform
before the money surfaces; the Islamic-finance pack before its surfaces.

| Wave | Task | Delivery |
|---|---|---|
| W-229 | T-00 | THIS MASTER PLAN (the plan-first protocol; the dispatch's first clause — the 062 closure verification — executed at §0a before this plan's first line; the evidence envelope `audit-evidence/phase063-plan/`) |
| W-230 | plan-own | THE FOUNDATION: migrations 0229–0231 + the Drizzle mirror + `_journal.json` + the migration spec (the OA-06 EXPLAIN budget rows) + ENTITY_CATALOG rows (484 → 489 + the user_ui_preferences dated extension note, D-02) + the grants block (467 → 472 zero-drift, the 0231 data-only slot) + the FIVE feature flags (the closed-catalog registration + the plan grants in the same increment) + the TENANT_TABLES_REGISTRY + the A1–A10 extension at the 489-catalog head + the pin-site sweep (the W-189 lesson — every reader of every extended table's count) + the drift CLI + the id-ledger re-run |
| W-231 | T-01 | THE UMM AL-QURA SERVICE: the tabular data shipped as data (the shipped range disclosed) + the conversion service (Gregorian↔Hijri, pure, no tables) + the REQUIRES_VERIFICATION edge markers + the official-source link in-product + the round-trip suite over the FULL shipped range |
| W-232 | T-02 | DUAL-CALENDAR RENDERING: the calendar preference consumed (user_ui_preferences.calendar) + the dual render everywhere (lists, documents, prints, reports, timelines — the sampled-set acceptance) + the Hijri-aware period filters (mapped onto the EXISTING Gregorian fiscal periods) + the closing-checklist Hijri labels + closing notes (the PP-09 extension) + AR/EN parity |
| W-233 | T-03 | PRAYER-TIME HINTS: the `localization.hijri.prayer-hints` flag (default OFF) + the pure computed hint service (the verification discipline) + the hint chips on the deferred-post + batch-print surfaces — hints only, nothing blocked or automated |
| W-234 | T-04 | THE TAFQEET PLATFORM: the versioned pure service (the currency-unit map as data, fractions, dual/plural grammar) + the golden test set (numbers → exact Arabic strings incl. the legal-adjacent cheque amounts) + the native-Arabic reviewer sign-off BEFORE merge |
| W-235 | T-05 | TAFQEET ON MONEY SURFACES: the narration line on invoice prints, cheque prints, reports, receipts — the standard templates AND the tenant-designed templates (the Tafqeet block in the 062 designer's block palette) + the tenant off-switch |
| W-236 | T-06 | SEASON PACKS: the pack CRUD + the seasonal budget templates (consumed by the existing budgeting planes) + the demand profiles feeding the 043 reorder suggestions + the seasonal shift patterns over the 045 roster engine + the seeded Ramadan acceptance (a profile lifts a seeded item's reorder suggestion) |
| W-237 | T-07 | THE SEASON-COMPARISON REPORT: `localization.season-comparison` registered on the report engine + the REPORT_CATALOG row (the registry 156 → 157; the window 61 → 62 — the localization data-source module registers) + the season-over-season analytics surface over season_packs history |
| W-238 | T-08 | THE ISLAMIC FINANCE PACK: the products/contracts/installments services + the posting templates (cost + fixed-markup receivable + the installment schedule, on the EXISTING posting engine, zero interest by construction) + **G-79 ATOMIC** (JOURNAL_RULES §7 + note 31 + the ACCOUNTING_INVARIANTS cross-reference, the binding-at-the-delivery precedent) + the SoD (create ≠ post) + the Murabaha walkthrough proof (every generated journal set satisfies G-79) + the CHART_OF_ACCOUNTS purposes rows |
| W-239 | T-09 | MURABAHA/TAWARRUQ SURFACES: the authoring surfaces (products/contracts/installments as tabs) + the Sharia-board disclaimer on every surface and document + the documented-structures pages (cost account · markup receivable · installment schedule) |
| W-240 | T-10 | THE JOFOTARA STUB: the generation-side scaffolding (UBL payload shapes, counters, QR over the 037 substrate) + the typed REQUIRES_VERIFICATION errors failing closed on any clearance attempt + the well-formed draft-payload acceptance + zero tables/credentials/live calls (the GATE law) |
| W-241 | T-11 | THE YEMEN PACK: `localization.yemen-sales-tax` + `localization.yemen-zakat-al-mal` worksheet contracts (the registry 157 → 159) with the verification-discipline rate labels + the seeded-data computation acceptance |
| W-242 | T-12 | THE GCC MATRIX + OM/BH VAT + THE DOCS CANON: the BH/KW/OM/QA readiness-matrix documentation (the ZATCA/JoFotara pattern — documentation, not adapters) + the OM/BH VAT return-worksheet depth on the existing tax engine + FEATURE_CATALOG (the localization module) · NAVIGATION_MODEL §1.21 (195 → 198) · AUTHORIZATION_MATRIX §3.39 + the seed list · SUBSCRIPTION_AND_ENTITLEMENTS (the five flags) · the ROUTE_PERMISSIONS recount · the tax compliance pack |
| W-243 | T-13 | THE NUMERALS COMPLETION: ٠١٢٣٤٥٦٧٨٩ rendered across all numeric surfaces per the 062-stored flag + the per-font digit-shape verification (Arabic-Indic vs Eastern Arabic-Indic) + the exports' ASCII-in-machine-fields law (parsability preserved) |
| W-244 | T-14 | THE FULL LOCAL GATES: the standing isolates standalone-first + the chain-from-zero ×2 at the 489 head (231) + the full DB sweep (the 063 chunks + the A1–A10 re-proof incl. the five new tables + the RLS attack teeth) + the battery + typecheck + lint (the heap-2560/`--concurrency=1`/preview-stopped shape disclosed) + every CLI incl. depcruise + the evidence envelope `audit-evidence/phase063-w244/` |
| W-245 | closure | THE CLOSURE: the completion report (the Hijri round-trip output + the Tafqeet golden set with reviewer sign-off + the Murabaha walkthrough journals + the verification-discipline record) + the triple flip (the phase doc header → COMPLETE · IMPLEMENTATION_STATUS · NEXT_ACTION → PHASE-064) + the docs canon (CHANGELOG + CURRENT_STATE) + the closure gates re-run after the flips |
| W-246 | closure | THE ARCHIVE + THE TAG: `ERP_PLATFORM_PHASE063.zip` (OA-07 — FLAT, COMMIT_HASH FIRST, ZIP_DEFLATED per entry, additive-only, byte-verified, EXCLUDING every standing zip — أرشفة الأرشيف ممنوعة) + the tag `phase/063` |

## 3. The acceptance criteria → the waves (the phase doc §6)

1. Migrations apply cleanly with journal/spec/catalog parity; the A1–A10
   RLS attack tests pass for `season_packs`, `season_demand_profiles`,
   and the three Islamic-finance tables (CR-36 a, e) → W-230 (the
   registry + the spec chunks) → re-proven W-244.
2. The Hijri round-trip tests pass against the verified table — every date
   in the shipped range converts identically; edge dates carry the
   REQUIRES_VERIFICATION marker with the official source linked (DF-01)
   → W-231.
3. Dual-calendar display renders on the sampled surfaces (list, invoice
   print, report, timeline) per user preference; a Hijri period filter
   maps onto the existing Gregorian fiscal periods; the closing checklist
   shows Hijri labels and notes → W-232 (+ W-230's calendar column).
4. The Tafqeet golden test set passes — numbers → exact Arabic strings
   (currency units, fractions, dual/plural) incl. the legal-adjacent
   cheque amounts; every money surface renders the narration (DF-03) →
   W-234 (the golden set + the reviewer sign-off) + W-235 (the surfaces).
5. A Murabaha contract walkthrough proves ZERO interest postings: cost +
   fixed markup receivable + installment schedule → every journal set
   satisfies G-79; the Sharia-board disclaimer on every surface and
   document (DF-10) → W-238 (the pack + G-79) + W-239 (the surfaces).
6. Season packs: a Ramadan profile lifts a seeded item's reorder
   suggestion through the 043 engine; a seasonal shift pattern validates
   against the 045 roster engine; `localization.season-comparison`
   renders season-over-season for two seeded seasons (DF-02) → W-236 +
   W-237.
7. Country packs: the JoFotara stub produces a well-formed draft payload
   and FAILS CLOSED with a typed REQUIRES_VERIFICATION error on any
   clearance attempt; the Yemen worksheets compute on seeded data with
   rate fields marked for verification; the GCC readiness matrix document
   exists and covers BH/KW/OM/QA (DF-05, DF-06, DF-54) → W-240 + W-241 +
   W-242.
8. Arabic-Indic numerals render across all numeric surfaces for a
   preference-enabled user; CSV/Excel exports retain ASCII digits in
   machine-readable fields (OA-01 completion) → W-243.
9. All house gates green (typecheck, lint, boundaries, unit tests,
   docs:validate, i18n parity, permissions zero-drift re-anchored at 472,
   manifests); +3 report contracts registered with catalog rows (CR-36)
   → W-242 (the recount) + W-244 (the full battery).
10. The completion report + the IMPLEMENTATION_STATUS flip + the archive
    `ERP_PLATFORM_PHASE063.zip` (OA-07) → W-245 + W-246.

## 4. The CR-36 gate mapping

| Gate | Wave |
|---|---|
| (a) SQL + Drizzle + ENTITY_CATALOG | W-230 (the three slots + the mirror + the 5 rows + the dated user_ui_preferences extension note) |
| (b) permissions zero-drift | W-230 (467 → 472, the CLI re-run green in the same increment) → re-anchored W-244 |
| (c) AR/EN parity | W-232…W-243 (the web waves; both counts green at every web wave) |
| (d) docs:validate | every docs wave's own run + the gates wave W-244 + the closure re-run W-245 |
| (e) RLS attack tests A1–A10 | W-230 (registry + specs) → re-proven at the 489 head W-244 |
| (f) feature-flag gating | W-230 (the five flags' catalog rows + plan grants) + the waves' `RequireFeature` gates (jofotara stub-gated) |
| OA-01 numerals | W-243 (the 062-stored flag consumed, exports ASCII-preserved) |
| OA-06 EXPLAIN/pagination budgets | W-230's spec rows + the 043-reorder-join EXPLAIN evidence at W-236 |
| OA-07 archive | W-246 (the byte-verified FLAT zip + the standing zips untouched) |
| The report registry | 156 → 159 (the three localization contracts; the window 61 → 62 — verified untouched elsewhere) |
| The id-ledger | G-79 lands ATOMIC at W-238 (this phase's own reservation; INV-045 never touched) |

## 5. The gates law (every wave)

Every wave re-runs its own touched-family gates + the standing fast CLIs
(docs:validate · id-ledger · drift · i18n both counts) and pushes at its
own completion, its evidence envelope under `audit-evidence/phase063-w*/`;
the FULL battery (the standing isolates + the 063 candidates · the
chain-from-zero ×2 · the full DB sweep with the 063 chunks · the unit
battery · typecheck · lint · every CLI incl. depcruise + the three
boundary negatives) rides the gates wave W-244. **The W-170 verdict law
stands: parsed summaries never exit codes** (the `EXIT=0 VERDICT=RED`
pathology is standing); **the skip floor stands** (nothing skipped without
a disclosed reason); the heap ceiling 2560 + `--concurrency=1` + the
preview-stopped gates window (the §0a memory law); the depcruise
no-circular closure gate; every catch disclosed at its wave and repaired
+ re-proven in the same increment (the W-226 discipline).

## 6. The risks (the phase doc §7, the plan's own mitigations)

The Hijri edge-date accuracy (the REQUIRES_VERIFICATION markers + the
official source linked + no fiscal automation on unmarked edge dates —
D-03) · the Tafqeet grammar correctness (legally visible on cheques: the
golden set + the native-Arabic reviewer sign-off BEFORE merge + the
versioned pure service so corrections are deliberate — D-04) · the Sharia
interpretation risk (the platform ships structures, not rulings: the
disclaimer on every surface + documented structures + G-79 + the
owner/legal review before release — D-06) · the country-pack verification
drift (the GATE discipline: stub-until-verified, fail closed, typed
errors; worksheet labels that make unverified rates impossible to mistake
— D-08/D-09) · the 054 boundary (ZATCA Phase-2, ETA, KSA Zakat live in
PHASE-054 and are never duplicated here: the adapter follows the 037
pattern exactly + the one-owner-per-gap law — D-13) · the fiscal-calendar
boundary (Hijri is display + filtering + closing notes ONLY — the
existing Gregorian fiscal machinery is never forked — D-02).

## 7. The handoff

For PHASE-064 (AI Copilot & Intelligent Automation — prerequisites
PHASE-055, PHASE-041): the season demand profiles are the seasonality
input for smart reorder recommendations; the numerals and dual-calendar
renderers are available to any AI-generated surfaces; the Tafqeet
service is the canonical Arabic wording reference for narration features.
For PHASE-065 (Growth Platform): tenant_branding and changelog_entries
are its partner-program substrates (062's delivery, standing). The
transferred open items carried per the 062 completion report §5: the
physical hardware acks + the TestFlight upload (the owner's on-site
checklist) · the hosted-load obligations (PERFORMANCE_TEST_PLAN §10.4)
· the SOC 2/ISO 27001 readiness-matrix generator · the hardened runner
as the standing evidence floor. The standing recalls carry: the
pnpm-on-PATH shim · the chromium-headless-shell provisioning · the
parsed-summary verdict floor · the `--concurrency=1` + heap-2560 +
preview-stopped gates window. The 062 registers read verbatim
(user_ui_preferences · locale_packs · the print-template designer —
never re-derived). NOT production approval — تسليم لا قبول.

## 8. The fences (what 063 must NOT touch)

The phase doc's own out-of-scope law, extended by the standing
invariants: AI narration/copilot (064) · growth/partners/trust (065) ·
ZATCA Phase-2 clearance/CSID/XAdES + the Egypt ETA adapter + KSA Zakat
declaration support (054 — the one-owner-per-gap law) · new
interest-bearing financing features (excluded by design — G-79) · a
second fiscal-calendar engine (the fiscal periods stay Gregorian) · the
neighbor phases' reserved ids (INV-045 is 064's — never written here)
· the 064/065 reserved scopes · real ZATCA/JoFotara credentials (the
GATE discipline: stub-only, fail-closed, typed errors) · production
approval (تسليم لا قبول) · the standing invariants at D-16 (the RLS
monopoly · the posting-engine monopoly · INV-001…044 · the money
decimals · the reversals-only undo · PUBLIC_ROUTES 33 · the 29 standing
zips) · the audit §21 "do not touch" surfaces (extended, never
rewritten) · the shipped DF items (DF-04/07/09/11/14/15/16/18…24 —
consumed as substrates, never re-planned).
