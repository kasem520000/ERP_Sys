# PHASE-064 Master Plan — AI Copilot & Intelligent Automation (المساعد الذكي والأتمتة الذكية)

Owner: orchestrator (main agent). Phase doc: `docs/implementation/phases/PHASE-064.md`
(T-01…T-16 are the canon task spine; this plan keeps those numbers, adds T-00 the
master plan AND two plan-own waves — disclosed: the canon carries no
invoice-by-email task (R-15 rides the v3.2/CR-50 extension as "the inbound front
door to item 2's OCR pipeline, not a new engine") and no standalone tool-registry
reorder; the T-05→T-04 dependency swap is disclosed at §1 D-04a).

Register: CR-34 · Wave 4 — the fifth Wave-4 pillar (COMPLETENESS_ROADMAP §6.3/§6.5
+ COMPLETENESS_REGISTER CR-34: **the formal reversal of the documented non-goal
#9** — DF-25…DF-35 · UX-20 · PP-16 · G-07 + R-15 the v3.2/CR-50 extension) ·
COMPLETENESS_ROADMAP §6.3 the PP row (PP-16 is 064's). The Wave-4 pillar
PHASE-063 closed at its archive `ERP_PLATFORM_PHASE063.zip` + the tag `phase/063`
on the closure archive head `d4fde932` (W-246, the standing zips carried 29/29
→ the THIRTIETH standing zip, the final constants: the chain 232 · the catalog
489 · the drift 472 = 472 · ROUTE_PERMISSIONS 1,769 + SESSION_ROUTES 73 +
PUBLIC_ROUTES 33 · NAV_ITEMS 198 (17 groups) · the registry 159 (the window 62)
· i18n 11,104 = 11,104 + mobile 371 · the battery 3,725 · the DB sweep 6,257
GREEN at the 489 head · implemented G 79 · INV 44 · BR 108 — **INV-045 is THIS
phase's own allocation, never written elsewhere, لا كتابة خارجها**).

Authority chain: PHASE-064.md → [CR-34](../docs/planning/COMPLETENESS_REGISTER.md)
(the non-goal reversal decision) + [ID_LEDGER §2](../docs/planning/ID_LEDGER.md)
(the INV-045 reservation) → the delivered baseline (PHASE-055 the public-API
whitelist/scope/rate-limit discipline the copilot tools follow · PHASE-041 the
channel substrate + provider-port + outbox the intake and the operator notices
ride · PHASE-058 the fraud case queue + the deterministic-substrate fence the
anomaly engine feeds · PHASE-063 the season demand profiles + the Tafqeet +
numerals + dual-calendar rendering planes the AI surfaces compose through ·
PHASE-043 the MRP engine the reorder suggestions surface on · PHASE-062 the
PP-08 deterministic narrative PP-16 extends) → IMPLEMENTATION_PROTOCOL.md (the
gates law, the honesty rules).

## 0a. THE LOCAL = REMOTE VERIFICATION (the standing law — this session's FIRST act, before the first line)

- **The remote = the single source of truth** (`git ls-remote origin`):
  `refs/heads/main` = `d4fde932…` AND `refs/tags/phase/063` = `d4fde932…` —
  the closure archive head pushed, the tag on the remote, the local clone at
  the same `d4fde932`, the tree clean (the one porcelain line = this wave's
  own evidence file). **VERDICT: PHASE-063 delivered without errors and
  without gaps — the phase opens on the delivered head `d4fde932`.**
- **The archive verified on disk:** `ERP_PLATFORM_PHASE063.zip` present,
  41,872,060 bytes — byte-for-byte the W-246 delivery claim (the THIRTIETH
  standing zip).
- **The wave ledger verified:** W-229…W-246 = 45 commits between `47f0ef30`
  and `d4fde932` (the master plan → T-01…T-13 waves → the W-244 full gates ×4
  → the W-245 closure report → the W-246 archive + tag); the ten acceptance
  criteria ALL CLOSED in `reports/PHASE-063-COMPLETION.md`; the triple flip
  verified on both planes (NEXT_ACTION → PHASE-064 · CURRENT_STATE ·
  CHANGELOG); the evidence envelopes `phase063-plan/` + `phase063-w244/`
  (132 files) + `phase063-w245/` + `phase063-w246/` present.
- **The standing fast gates re-run THIS session at the delivered head**
  (every line the live output, logged in
  `audit-evidence/phase064-plan/verification-063-closure.log`):
  docs:validate **35/35** · id-ledger **0 errors** (implemented **G 79 ·
  INV 44 · BR 108**; reservations 8 phases / 1 id — **only INV-045, this
  phase's own**) · permissions-drift **472 = 472** · i18n-parity **11,104 =
  11,104** no empty values · mobile-i18n **371 = 371**.
- **THE FRESH-CONTAINER BOOT PROTOCOL (the standing recalls, honored before
  any gates window):** the container was RESET before this session — the
  clone re-fetched, `export PATH=$HOME/.local/bin:$PATH` (corepack at the
  packageManager pin pnpm@9.15.9 — verified 9.15.9 / node v24.23.0) ·
  `pnpm install` complete · the Playwright chromium-headless-shell
  provisioning checked before any web battery window · **THE MEMORY LAW
  (the W-170/W-224/W-226 class, re-pinned): every typecheck/lint/battery
  window rides `--concurrency=1` + the heap ceiling 2560
  (`NODE_OPTIONS=--max-old-space-size=2560`) + the preview STOPPED for the
  window** (the 2-CPU/3.9-GiB container class OOM-kills the parallel run with
  the dev-server live) · the vitest filter without `--` · the
  foreground-only battery runs, sequential per-package when the parallel
  turbo run crashes the worker IPC (the reaping law) · **the parsed-summary
  verdict law: every DB-suite invocation derives its verdict from the PARSED
  SUMMARY, never the process exit code** (the `EXIT=0 VERDICT=RED`
  pathology is standing — the run-part.sh v2 pattern) · **the depcruise
  no-circular gate is a CLOSURE gate** (every full-AppModule window re-runs
  it; the fix moves responsibility DOWN, never a `forwardRef` patch) · the
  F1 underscore law re-pinned (every feature key
  `^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,2}$` — hyphens NEVER).

## 0b. The honest inventory (bound at implementation start)

The phase doc §4's numbers are the authoring-time claims (the "~0140+"
migration guess predates the 044–063 waves' slot consumption — the same
re-coordination class the 063 plan's D-14 disclosed); the honest bind (the
062/063 §0b precedent — every count below is what the waves deliver):

- **Migrations — TWO slots, the chain 232 → 234 (D-01):**
  `0233_ai_core.sql` (the FOUR tenant-scoped tables: ai_settings ·
  ai_interactions · ai_suggestions · ai_cost_ledgers — one family, the
  grouped shape the phase doc §4's own letter names; the OA-06 EXPLAIN
  budget rows on every index) + `0234_ai_grants.sql` (the data-only grants
  block — the 0215/0228/0231 precedent: the FIVE permission keys + the
  THREE feature flags + the role grants, both sides together, zero-drift
  from the first increment; **the grants ALWAYS last — keys-seed-first,
  zero routes before the service waves**).
- **Tables — FOUR new (the catalog 489 → 493):** ai_settings (one row per
  tenant — the opt-in default OFF, the provider config, the cost caps),
  ai_interactions (every model call — the prompt shape, the tools invoked,
  the actor, the result disposition), ai_suggestions (the type/payload/status
  ledger: accepted/rejected/dismissed + the target entity refs),
  ai_cost_ledgers (the per-call/per-token cost accounting with the hard
  stop) — every one SQL + Drizzle mirror + an ENTITY_CATALOG row (CR-36 a) +
  the TENANT_TABLES_REGISTRY entry + the RLS grants + the A1–A10 suite
  extension at the 493 head (CR-36 e).
- **Permissions — FIVE keys (the drift 472 → 477, zero-drift from the first
  increment, seed = matrix = catalog, both sides together):**
  `ai.copilot.use` · `ai.ocr.use` · `ai.suggestions.review` ·
  `ai.settings.manage` · `ai.audit.view`. ROLE GRANTS (the 0056 owner law,
  D-11): the OWNER template gets ALL FIVE; the ACCOUNTANT gets
  `ai.copilot.use` + `ai.ocr.use` + `ai.suggestions.review` (the
  daily-work surfaces); the other templates (sales included) get NONE —
  the five tools are accounting-flavored, disclosed as the plan's own
  honest reading. **Permission scoping is dual (the phase doc's own law):
  the feature key gates the surface, and EVERY tool call re-checks the
  acting user's own data permissions — a user without the AR read cannot
  pull a customer statement through the copilot.**
- **Feature flags — THREE (the closed-catalog registration at
  feature-catalog.ts rides the SAME increment; template-composable grants
  CR-36 f; D-10):** `ai.copilot` · `ai.ocr` · `ai.suggest` — ALL
  underscore-segment keys (the F1/0232 law re-pinned), ALL default OFF
  (tenant opt-in), ALL BUSINESS+ENTERPRISE (STARTER none — the 062 F1 law).
  Narration and voice ride `ai.suggest` as suggestion-producing surfaces
  (the phase doc §4's own letter — no fourth key).
- **i18n:** +~260 keys ×2 AR/EN (the band +220…+320: copilot ~70 · OCR
  queue/review ~55 · suggestions board ~45 · settings ~35 · audit ~20 ·
  narration ~15 · voice ~15 · nav ~8 · the activity report's titles/params
  ~10); parity equality re-run by BOTH counts at every web wave (CR-36 c).
  **Mobile 371 UNCHANGED** (no mobile task — AI features are online-only,
  CR-36 g: recorded as explicitly N/A for the offline clients; disclosed as
  this plan's own honest boundary; the mobile parity suite stays standing).
- **NAV — the EIGHTEENTH group + FIVE items (D-12):** the new group
  «الذكاء الاصطناعي / AI»: المساعد الذكي (copilot) · فواتير الموردين
  الواردة (the OCR queue/review) · مراجعة الاقتراحات (the suggestions
  board) · إعدادات الذكاء الاصطناعي (settings) · تدقيق الذكاء الاصطناعي
  (audit). NAV_ITEMS 198 → 203 · NAV_GROUPS 17 → 18 · NAVIGATION_MODEL
  §1.22 + the ⌘K registry consumers updated. The anomaly cases ride the
  058 governance board, the cash-flow panel rides the treasury forecasts
  adjacency, the bank-match rides the existing reconciliation screen, the
  reorder rides the MRP board — **NO items for those** (the
  one-owner-per-surface law).
- **Reports — ONE contract (the registry 159 → 160):** `ai.activity-report`
  (the tenant-admin review of interactions, suggestions, and cost over a
  period — T-15). The `ai` data-source module registers on the report
  engine — **the window 62 → 63** (the data-source-module window, declared
  at T-15's wave).
- **ROUTE_PERMISSIONS:** 1,769 → the extended count at the service waves
  (~+30 routes: the copilot chat/conversation endpoints · the OCR
  upload/queue/confirm family · the suggestions list/review family · the
  settings pair · the audit pair · the voice transcribe · the narration
  seam · the suggester endpoints · the intake webhook; each landing wave
  carries its dated note in `route-permissions.ts`; the recount re-run at
  the docs wave — the W-225 tsx-recount discipline). **PUBLIC_ROUTES 33 →
  34 — the ONE widening this phase** (the invoice-by-email intake webhook,
  D-09 — the billing-webhook precedent, signature-verified; disclosed in
  the plan's own D-09 and at the wave's claim site). SESSION_ROUTES 73
  UNCHANGED (disclosed).
- **The EXPLAIN budgets (OA-06):** the hot paths — ai_interactions (tenant,
  created_at — the audit listing) + (tenant, actor_user_id — the per-user
  review) · ai_suggestions (tenant, type, status — the review board's
  queue query) + (tenant, target_entity_type, target_entity_id — the
  contextual lookups) · ai_cost_ledgers (tenant, period_start — the
  activity report + the cap check) · ai_settings (tenant UNIQUE — the
  per-request resolution) — the budget rows in the migration at the
  foundation wave, EXPLAIN-verified on the seeded corpus at the foundation
  DB spec.
- **INV-045 — the phase's ONE id (D-07):** the AI guardrail invariants —
  (1) no AI subsystem holds posting authority (AI output that would mutate
  financial records is staged as a draft or suggestion only); (2) human
  confirmation is mandatory and executes under the confirming user's own
  permissions and audit identity; (3) every AI call is permission-scoped
  and recorded in `ai_interactions`; (4) every call's cost lands in
  `ai_cost_ledgers` and hard-stops at the tenant cap. The canon row lands
  ATOMIC with the T-03 writer wave (the settings + cost + audit plane —
  the first wave where all four clauses are concurrently true in code; the
  061/063 binding-at-the-delivery precedent) with the four negative teeth
  (the permission-scoping refusal · the no-auto-write proof · the cost
  hard-stop · the opt-in default OFF) proven at their waves and re-proven
  at the gates. **No G, no BR** (the ID_LEDGER §2 row — G-07 is CONSUMED
  here, never authored; the 064 row carries INV-045 only).
- **The battery / the DB suite:** the unit battery 3,725 → the extended
  count (the port + providers + the tool registry + the orchestration +
  the scoring engines + the narration composer + the voice specs land with
  their waves); the DB sweep 6,257 GREEN → the extended counts at the
  gates wave (the 064 chunks — the foundation · the INV-045 teeth · the
  copilot conversation · the OCR pipeline · the intake · the suggester
  family — parts e9… in parts.json at the gates wave).

## 1. The settled readings (D-01…D-20)

- **D-01 THE TWO SLOTS:** 0233 the four tables (one family, the grouped
  shape) · 0234 the data-only grants block (the grants ALWAYS last — the
  0215/0228/0231 law). The chain 232 → 234. The phase doc's "~0140+ at
  planning time" is the authoring-time guess — the honest bind is 0233–0234
  on the 232 chain (D-16).
- **D-02 THE PORT LAW (the model adapter):** the `ModelAdapterPort` —
  pluggable provider config, provider registration as data, NO
  vendor-specific code paths in the features (depcruise-enforced: the
  feature modules import the port only). The shipped adapters: `scripted`
  (the deterministic fixture-driven provider — the tests' provider AND the
  default degraded provider when no live provider is configured) +
  `http-openai` (the OpenAI-compatible chat-completions production adapter
  — baseUrl/model/apiKey from the tenant's provider config stored per the
  041 provider-credentials precedent, NEVER in the repo) + the vision and
  speech variants on the same port law (the OCR `http-vision` + the STT
  `http-transcribe` — provider config as data on the same substrate). The
  no-training data term is a contract clause of the adapter port (the
  phase doc's own letter — documented in the port's interface + surfaced
  in the settings UI's provider notes).
- **D-03 THE TWO-PROVIDER PROOF (acceptance #8):** the golden conversation
  + extraction set runs under TWO different provider configurations —
  `scripted-A` and `scripted-B` (different fixture scripts and response
  styles) — with ZERO feature-code changes (the provider id is data in
  ai_settings); the `http-openai` adapter's wire format is proven against
  an in-process local test server (the 041 provider-http test precedent).
  The LIVE-path demonstration (the sandbox's own model SDK mirroring the
  port in a standalone evidence script under `audit-evidence/phase064-plan/`)
  is evidence-only — never a product dependency (the vendor-lock law; the
  credentials are never in the repo — the JoFotara GATE class, the live
  path owner-driven).
- **D-04 THE TOOLS-OVER-REPORTS LAW (the whitelist):** the five tools (GL
  balance · customer statement · stock availability · top items · aging
  summary) are service-level functions over the EXISTING read surfaces
  (the trial-balance · partner-statement · stock-on-hand · sales-by-item ·
  ar-aging contracts' own query services) executing per-call permission
  re-checks under the acting user's own permission set (the 245-discipline
  law — a user without the underlying read permission gets the typed
  refusal, audited, no data leaks through the answer text). The whitelist
  is explicit and versioned (a frozen registry: name · bilingual
  description · params schema · required permission · executor · version);
  no free-form SQL, no arbitrary endpoints; a question outside tool
  coverage produces the typed refusal — the copilot refuses rather than
  improvises; no financial advice (the answer contract: facts with
  provenance only).
- **D-04a THE T-05→T-04 SWAP (disclosed):** the phase doc's T-04 (the
  copilot chat surface, web) precedes T-05 (the tool whitelist, api) in
  the canon numbering, but the surface CONSUMES the tools — the dependency
  order forces T-05 first (the IMPLEMENTATION_PROTOCOL §1.2's own
  technically-forced deviation, disclosed here + restated in the completion
  report).
- **D-05 THE STAGING LAW (OCR):** the OCR port (the `scripted-ocr` +
  `http-vision` providers on the port law) extracts with per-field
  confidence scores; partner matching PROPOSES (the fuzzy match over the
  tenant's own suppliers — the user disposes); the draft stages as an
  `ai_suggestions` row (type `ocr_invoice_draft`, payload = the draft shape
  + the confidences, status `pending`); **the ONLY creation path is through
  the EXISTING SupplierInvoiceService.create() — a DRAFT, never
  auto-posted** (the store-order-staging precedent: the confidence ladder
  proposes, the human confirms, the confirmation executes under the
  confirming user's identity and audit trail); every extraction an
  audited `ai_interactions` row + a cost row. Low-confidence fields are
  highlighted for review on the review surface.
- **D-06 THE DETERMINISTIC SUBSTRATE (the suggesters):** the GL
  classification · bank-match · smart reorder · cash-flow · anomaly
  engines are DETERMINISTIC scoring over the tenant's own data (the 058
  fence precedent — the deterministic substrate law, quoted at the fraud
  engine's own source); the model adapter assists only the
  copilot/OCR/narration/voice surfaces. The accept/reject loop feeds the
  learning through `ai_suggestions` (the recorded sequence — acceptance
  #6's "improve over a recorded accept/reject sequence" is the recorded
  ledger, never a silent model weight); suggestions never bypass the
  account validation rules (the phase doc's own letter).
- **D-07 THE INV-045 ATOMIC LAW:** the canon row (all four clauses) lands
  ATOMIC with the T-03 writer wave — the settings + cost + audit plane
  (the first wave where all four clauses are concurrently true: the audit
  recording + the cost rows + the hard stop + the draft-only staging law
  structural in the port + the confirmation pattern) — the 061 D-20 / 063
  G-79 binding-at-the-delivery precedent. The four negative teeth proven
  at their own waves + re-proven together at the gates wave.
- **D-08 THE NARRATION LAW:** the report narration is model-generated (the
  adapter) + ALWAYS labeled «سرد مولَّد / Generated narration» beneath the
  numbers (the numbers stay the contract output — the phase doc §2's own
  letter); fail-closed (no narration when AI is off or unconfigured —
  never a fabricated paragraph, never a silent template pretending to be
  generation); the PP-16 entry narrative composes from the SOURCE DOCUMENTS
  (the entry's own sourceType/sourceId → the doc's own facts fetched
  through the existing document services), and the 062 deterministic PP-08
  narrative stays the floor beneath it (the AI-assisted EXTENSION, never a
  replacement — the phase doc's own letter).
- **D-09 THE INTAKE LAW (R-15 — the plan-own wave):** the inbound email
  rides the 041 channel substrate (the provider-port pattern — an
  `InboundEmailPort` + the provider registry shape, the inbound arm of the
  existing outbound port family); the webhook receiver is a PUBLIC route
  (signature-verified — the 055 webhook HMAC + the billing-webhook public
  precedent): `POST /api/v1/ai/intake/email` — **PUBLIC_ROUTES 33 → 34, the
  ONE widening this phase, disclosed**; spam/bounce handling documented
  (no-attachment · unknown tenant address · non-invoice attachment types —
  each logged + dropped, never a guessed invoice); the intake handoff
  lands the attachment in the OCR queue with the SAME confirmation gate as
  the upload path (INV-045 governs this path identically — the phase doc
  §2 item 5's own letter); every intake event audited.
- **D-10 THE FLAGS:** THREE family keys — `ai.copilot` · `ai.ocr` ·
  `ai.suggest` (the phase doc's `ai.copilot.*`/`ai.ocr.*`/`ai.suggest.*`
  notation = the family, satisfied by the three keys; narration + voice
  ride `ai.suggest` as suggestion-producing surfaces — the phase doc §4's
  own letter). ALL underscore segments (the F1/0232 law — the FOURTH
  instance class must never happen). Default OFF; BUSINESS+ENTERPRISE;
  STARTER none.
- **D-11 THE PERMISSION BIND:** FIVE keys; OWNER all five; ACCOUNTANT the
  three working keys (`ai.copilot.use` + `ai.ocr.use` +
  `ai.suggestions.review`); SALES none (disclosed — the five tools are
  accounting-flavored); `ai.settings.manage` + `ai.audit.view`
  owner-only. The activity report's Perm cell rides `ai.audit.view`.
- **D-12 THE NAV BIND:** the EIGHTEENTH group + FIVE items (copilot · OCR
  queue · suggestions · settings · audit); NAV_ITEMS 198 → 203; groups
  17 → 18; the contextual surfaces (anomaly cases → 058 board · cash-flow
  → the treasury forecasts adjacency · bank-match → the existing rec
  screen · reorder → the MRP board) carry NO new items — the
  one-owner-per-surface law.
- **D-13 THE VOICE LAW:** the `SpeechToTextPort` (the `scripted` + the
  `http-transcribe` providers on the port law); the quick-form fill
  (partner/item pickers + quick payment notes) with MANDATORY user
  confirmation — the transcript fills the field as a SUGGESTION, the user
  confirms (the phase doc §2 item 4's own letter: "voice fills fields,
  the user confirms"); the capture rides MediaRecorder, the transcribe an
  audited `ai_interactions` row + a cost row; no audio bytes persisted
  un-audited (the transcript is the record).
- **D-14 THE i18n BAND:** +~260 ×2 (the band +220…+320, bound at each
  wave); AR/EN parity by BOTH counts at every web wave; **mobile 371
  UNCHANGED** (AI features are online-only — CR-36 g: explicitly N/A for
  the offline clients; the suggestion review states sync where the
  underlying documents already sync — the ai_suggestions rows themselves
  are server-side review states, no offline plane).
- **D-15 THE ROUTE LEDGER:** ~+30 session routes bound per wave (the dated
  ledger comments in route-permissions.ts); PUBLIC_ROUTES +1 (D-09's
  intake webhook — the billing precedent, signature-verified);
  SESSION_ROUTES 73 UNCHANGED (disclosed).
- **D-16 THE MIGRATION-SPEC DRIFT:** the phase doc §4's "~0140+ at planning
  time" is the authoring-time guess (2026-11-10) predating the 044–063
  slot consumption; the honest bind is 0233–0234 on the 232 chain (the
  062/063 §0b precedent).
- **D-17 THE SYNC/OFFLINE ASSESSMENT (CR-36 g):** AI features are
  online-only — recorded as explicitly N/A for the offline clients in the
  sync-surface assessment at the docs wave; the suggestion review states
  sync where the underlying documents already sync (the underlying
  documents' own sync planes unchanged).
- **D-18 THE NON-GOAL AMENDMENT (CR-34):** the documented non-goal #9's
  amendment rides the T-15 docs wave — the architecture document's
  non-goal row amended BY REGISTER DECISION CR-34 with the pointer to
  this phase + its guardrails (the register decision, never a silent
  deletion); the ARCHITECTURE_RISKS_AND_OPEN_QUESTIONS provider-dependency
  risk row the same wave; FEATURE_CATALOG's ai module pack ·
  SUBSCRIPTION_AND_ENTITLEMENTS (the three flags) · the ENTITY_CATALOG
  section · the REPORT_CATALOG row the same wave.
- **D-19 THE COST LAW:** every model call lands a cost row
  (ai_cost_ledgers — the estimated tokens × the provider config's unit
  cost; the scripted provider's cost = the configured fixture — the
  accounting is real even in tests); the cap is a HARD stop (the typed
  `AiCostCapExceededError` + the operator notice through the 041 outbox —
  the existing notification substrate); the threshold-fraction alerts
  (80% of the cap) ride the same outbox (the phase doc §7's "operator
  alerts at threshold fractions").
- **D-20 THE STANDING INVARIANTS (never touched):** the RLS monopoly (four
  new tenant tables + the registry + the A1–A10 teeth) · the
  posting-engine monopoly (the OCR confirmation creates a DRAFT through
  the existing AP service; the posting act only through the existing
  ladder; the suggesters NEVER write financial records at all) ·
  INV-001…INV-044 untouched · the money-decimals law (numeric(19,4) —
  the cost ledger's money columns included) · the reversals-only undo
  law · PUBLIC_ROUTES widening ONLY by D-09's one row · the THIRTY
  standing zips never re-archived (أرشفة الأرشيف ممنوعة) · the fiscal
  machinery untouched · the 065 reserved scopes (G-80 is NOT a live
  reservation — the 063 row's stale-plan column; 064 writes INV-045
  only).

## 2. The wave ledger

Every wave lands at its own commit, pushed at its own completion (the
standing order «عند الانتهاء من أي خطوة ادفعها إلى المستودع»). The canon
task spine keeps the phase doc's numbers T-01…T-16; the plan-own waves are
disclosed (the R-15 intake — the canon carries no task for the v3.2
extension; the T-05→T-04 swap at D-04a). The dependency order is the
phase doc's own, adjusted only where technically forced.

| Wave | Task | Delivery |
|---|---|---|
| W-247 | T-00 | THIS MASTER PLAN (the plan-first protocol; the dispatch's first clause — the PHASE-063 closure verification — executed at §0a before this plan's first line; the evidence envelope `audit-evidence/phase064-plan/`) |
| W-248 | T-01 | THE FOUNDATION: migration 0233 (the FOUR tables + the OA-06 EXPLAIN budget rows) + migration 0234 (the data-only grants block: the FIVE keys + the THREE flags + the role grants, zero-drift) + `_journal.json` + the `infra/db/migrations.ts` manifest pin + the Drizzle mirror + ENTITY_CATALOG rows (489 → 493) + the TENANT_TABLES_REGISTRY + the A1–A10 extension at the 493 head + feature-catalog registration + SUBSCRIPTION_AND_ENTITLEMENTS + AUTHORIZATION_MATRIX §3.40 + the drift CLI list extension + the id-ledger re-run + ROUTE_PERMISSIONS UNCHANGED (keys-seed-first) |
| W-249 | T-02 | THE MODEL-ADAPTER PORT: the port interface (the no-training contract clause in the adapter contract) + the provider registry (provider config as data) + the `scripted` provider + the `http-openai` adapter (the OpenAI-compatible wire format, credentials per the 041 precedent) + the vision/speech port variants + the two-provider golden proof arm (scripted-A vs scripted-B, zero feature-code changes) + the in-process HTTP wire-format tests + the standalone live-path evidence script (the sandbox SDK mirroring the port — evidence-only, never a dependency) |
| W-250 | T-03 | THE SETTINGS + COST + AUDIT PLANE: the ai_settings service (tenant opt-in default OFF + the provider config + the cost caps) + the ai_cost_ledgers accounting (every call a cost row) + the HARD-STOP enforcement (the typed error + the 80% threshold operator notice through the 041 outbox) + the ai_interactions recording (every call — the prompt shape, tools, actor, disposition) + the settings/audit APIs + **INV-045 ATOMIC** (the canon row + the four negative teeth: the opt-in default OFF · the permission-scoping refusal · the no-auto-write proof · the cost hard-stop) |
| W-251 | T-05 | THE TOOL WHITELIST: the five tools over the EXISTING read surfaces (trial-balance · partner-statement · stock-on-hand · sales-by-item · ar-aging) with per-call permission re-checks (the typed refusal audited, no data leaks) + the versioned frozen registry (name · bilingual description · params schema · required permission · executor) + the typed out-of-coverage refusal + the audit rows (the D-04a swap — the API precedes the web surface) |
| W-252 | T-04 | THE COPILOT SERVICE + WEB SURFACE: the conversation orchestration (the adapter + the tool loop + the source-link composition — entity links + report anchors with drill-down) + the refusal contract (tools insufficient → the typed refusal; no financial advice — facts with provenance only) + the chat API (AR/EN, the conversation persistence) + the web board (RTL-native, the answer cards with source links, the drill-down) + the nav group 18 + the copilot nav item + i18n + AR/EN parity |
| W-253 | T-06 | THE OCR PIPELINE: the OCR port (the `scripted-ocr` + `http-vision` providers) + the extraction service (per-field confidence scores) + the partner-match proposal (fuzzy over the tenant's suppliers — proposes only) + the ai_suggestions staging (the `ocr_invoice_draft` type — never auto-posted) + the upload API + the audited extraction rows + the cost rows |
| W-254 | T-07 | THE OCR REVIEW SURFACE: the web queue + the field-level confidence highlighting + the accept/reject → the AP DRAFT through the EXISTING SupplierInvoiceService.create() under the confirming user's identity (INV-045's no-auto-write floor proven) + the nav item + i18n |
| W-255 | plan-own | THE EMAIL INTAKE (R-15 — the v3.2/CR-50 extension): the InboundEmailPort + the provider registry arm (the 041 substrate) + the signature-verified PUBLIC webhook (`POST /api/v1/ai/intake/email` — PUBLIC_ROUTES 33 → 34, the billing precedent, the ONE widening, disclosed) + the spam/bounce handling (logged + dropped, never a guessed invoice) + the intake → OCR-queue handoff (the same confirmation gate) + the audited intake events |
| W-256 | T-08 | THE GL CLASSIFICATION SUGGESTER: the deterministic pattern engine (the tenant's own posting history — partner/item/text patterns) + the proposal API on document lines (never bypassing the account validation rules) + the one-click accept/reject feeding ai_suggestions (the learning loop — the recorded sequence) + the web seam |
| W-257 | T-09 | THE BANK-MATCH FUZZY SUGGESTIONS: the scored pairings (amount + date window + reference similarity + memo tokens) on the reconciliation screen + accepting a match EXECUTES the existing manualMatch flow unchanged + the web seam on the existing rec board |
| W-258 | T-10 | THE SMART REORDER RECOMMENDATIONS: the 063 season demand profiles layered on the 043 engine → reviewable ai_suggestions (type `reorder_recommendation`) surfaced in the EXISTING reorder surfaces (the MRP suggestions board adjacency — the in-place lift law consumed, never a second demand row) |
| W-259 | T-11 | THE CASH-FLOW PREDICTION: the history-calibrated projection (the AR/AP payment-delay percentiles from the tenant's own settlement history + the recurring patterns) + the EXPLICIT confidence ranges + the forecast panel on the treasury forecasts adjacency (advisory, never a posting or commitment) |
| W-260 | T-12 | THE ANOMALY DETECTION: the outlier scoring (amounts · accounts · timing · partners vs the tenant's own history) + the case creation feeding the 058 fraud queue (insertCase + the dedupe law) + advisory only — NEVER blocks a posting + the run API |
| W-261 | T-13 | THE NARRATION: the Arabic report narration on report results (labeled «سرد مولَّد» beneath the numbers, adapter-generated, fail-closed when off) + the PP-16 journal-entry narrative composed from the SOURCE DOCUMENTS (the 062 PP-08 deterministic floor stays beneath) + the web seams |
| W-262 | T-14 | THE VOICE ENTRY ASSIST: the SpeechToTextPort (scripted + http providers) + the transcribe API (audited + cost-accounted) + the quick-form fill (partner/item pickers + quick payment notes) with MANDATORY user confirmation + the web capture (MediaRecorder) |
| W-263 | T-15 | THE ACTIVITY REPORT + THE DOCS CANON: the `ai.activity-report` contract (the registry 159 → 160; the window 62 → 63 — the ai data-source module registers) + the admin review surface + FEATURE_CATALOG (the ai module) · ENTITY_CATALOG · the non-goal #9 amendment (CR-34) · ARCHITECTURE_RISKS (the provider-dependency row) · NAVIGATION_MODEL §1.22 · SUBSCRIPTION_AND_ENTITLEMENTS · IMPLEMENTATION_STATUS · the sync/offline N/A assessment (CR-36 g) · the ROUTE_PERMISSIONS tsx recount |
| W-264 | T-16 | THE FULL LOCAL GATES: the standing isolates standalone-first + the chain-from-zero ×2 at the 493 head (234) + the full DB sweep (the 064 chunks e9… + the A1–A10 re-proof incl. the four new tables + the RLS attack teeth) + the battery + typecheck + lint (the heap-2560/`--concurrency=1`/preview-stopped shape disclosed) + every CLI incl. depcruise + the three boundary negatives + the INV-045 negative teeth re-proof + the evidence envelope `audit-evidence/phase064-w264/` |
| W-265 | closure | THE CLOSURE: the completion report (the two-provider golden output + the INV-045 negative-test output + the cost hard-stop demonstration + the OCR confirmation walkthrough + the CR-34 non-goal amendment record) + the triple flip (the phase doc header → COMPLETE · IMPLEMENTATION_STATUS · NEXT_ACTION → PHASE-065) + the docs canon (CHANGELOG + CURRENT_STATE) + the closure gates re-run after the flips |
| W-266 | closure | THE ARCHIVE + THE TAG: `ERP_PLATFORM_PHASE064.zip` (OA-07 — FLAT, COMMIT_HASH FIRST, ZIP_DEFLATED per entry, additive-only, byte-verified, EXCLUDING every standing zip — أرشفة الأرشيف ممنوعة) + the tag `phase/064` |

## 3. The acceptance criteria → the waves (the phase doc §6)

1. Migrations apply cleanly with journal/spec/catalog parity; the A1–A10
   RLS attack tests pass for the four `ai_*` tables; `ai_interactions`
   records every call with actor, tools, and disposition → W-248 (the
   registry + the spec chunks) + W-250 (the recording law) → re-proven
   W-264.
2. **Permission-scoping negative test** (a user without the relevant data
   permission asks the copilot for a customer statement → the tool call
   refused, the refusal audited, no data leaks through the answer text)
   → W-251 (the tool layer) + W-252 (the answer path) → re-proven W-264.
3. **No-auto-write test (INV-045)**: OCR + every suggester produce drafts
   or suggestions only; no path where AI output reaches the posting
   engine without a human confirmation under the confirming user's
   identity; postings after confirmation carry the human actor → W-250
   (the invariant atomic) + W-253/W-254 (the OCR gate) + W-256…W-260
   (the suggesters) → re-proven W-264.
4. Copilot answers over the whitelisted tools cite source records with
   drill-down links; out-of-tool-coverage → the explicit refusal; Arabic-
   first phrasing with EN parity keys green → W-252.
5. OCR: a photographed supplier invoice extracts line items, VAT, and a
   partner match with per-field confidence; the confirmation gate creates
   an AP draft; posting only through the existing AP flow → W-253 + W-254.
6. Suggesters: classification learns from seeded posting history and
   improves over a recorded accept/reject sequence; a bank-match
   suggestion executes the existing reconciliation flow; a
   seasonality-aware reorder recommendation from the 063 profiles;
   anomaly scoring opens a case in the 058 queue → W-256 + W-257 +
   W-258 + W-260.
7. Cost controls: every call lands in `ai_cost_ledgers`; a tenant at its
   cap receives a hard stop with a typed error and an operator notice;
   opt-in default OFF verified on a fresh tenant → W-250.
8. Model-adapter port: the same golden conversation and extraction set
   passes under two different provider configurations with zero
   feature-code changes → W-249 → re-proven W-264.
9. Narration and voice: Arabic report narration labeled beneath the
   contract numbers; the PP-16 entry narrative composes from source
   documents; voice assist fills a quick form with user confirmation →
   W-261 + W-262.
10. All house gates green (typecheck, lint, boundaries, unit tests,
    `docs:validate`, i18n parity, permissions zero-drift re-anchored at
    477, manifests); the completion report appended with evidence;
    IMPLEMENTATION_STATUS flipped; the archive delivered as
    `ERP_PLATFORM_PHASE064.zip` (OA-07) → W-264 + W-265 + W-266.

## 4. The CR-36 gate mapping

| Gate | Wave |
|---|---|
| (a) SQL + Drizzle + ENTITY_CATALOG | W-248 (the two slots + the mirror + the 4 rows) |
| (b) permissions zero-drift | W-248 (472 → 477, the CLI re-run green in the same increment) → re-anchored W-264 |
| (c) AR/EN parity | W-252…W-262 (the web waves; both counts green at every web wave) |
| (d) docs:validate | every docs wave's own run + the gates wave W-264 + the closure re-run W-265 |
| (e) RLS attack tests A1–A10 | W-248 (registry + specs) → re-proven at the 493 head W-264 |
| (f) feature-flag gating | W-248 (the three flags' catalog rows + plan grants) + the waves' `RequireFeature` gates |
| INV-045 | W-250 ATOMIC (the canon row + the four negative teeth) → re-proven W-264 |
| The two-provider proof | W-249 (+ the gates re-run) |
| The cost hard-stop | W-250 (+ the gates re-proof) |
| OA-06 EXPLAIN/pagination budgets | W-248's spec rows + the foundation spec's EXPLAIN arms |
| OA-07 archive | W-266 (the byte-verified FLAT zip + the standing zips untouched) |
| The report registry | 159 → 160 (the ai.activity-report contract; the window 62 → 63) |
| The id-ledger | INV-045 lands ATOMIC at W-250 (this phase's own reservation; nothing else written) |

## 5. The gates law (every wave)

Every wave re-runs its own touched-family gates + the standing fast CLIs
(docs:validate · id-ledger · drift · i18n both counts) and pushes at its
own completion, its evidence envelope under `audit-evidence/phase064-w*/`;
the FULL battery (the standing isolates + the 064 candidates · the
chain-from-zero ×2 · the full DB sweep with the 064 chunks · the unit
battery · typecheck · lint · every CLI incl. depcruise + the three
boundary negatives + the INV-045 negative teeth) rides the gates wave
W-264. **The W-170 verdict law stands: parsed summaries never exit
codes** (the `EXIT=0 VERDICT=RED` pathology is standing); **the skip
floor stands** (nothing skipped without a disclosed reason); the heap
ceiling 2560 + `--concurrency=1` + the preview-stopped gates window (the
§0a memory law); the depcruise no-circular closure gate; every catch
disclosed at its wave and repaired + re-proven in the same increment
(the W-226 discipline).

## 6. The risks (the phase doc §7, the plan's own mitigations)

The non-goal reversal optics (CR-34 the register-recorded reversal + the
amendment in the same change + default OFF + INV-045's negative tests as
acceptance criteria) · hallucinated answers (the closed whitelist + the
source links + the typed refusal + no financial advice in the answer
contract) · cost runaway (the hard-stop cap + the 80% threshold notice +
the per-feature visibility in ai.activity-report) · vendor lock (the port
+ the two-provider acceptance + provider config as data + the no-training
contract term) · privacy/residency (the opt-in + the minimal-field tool
payloads + the audited record of what was sent + the residency note in
the provider config) · the deterministic-substrate risk (the suggesters
are deterministic — no silent model weights; the learning loop is the
RECORDED ledger) · the fresh-container class (the §0a recalls honored —
the memory law + the parsed-summary verdict + the underscore law
re-pinned).

## 7. The handoff

For PHASE-065 (Growth Platform & Customer Success — prerequisites
PHASE-062, PHASE-059): `ai_suggestions`/`ai_interactions` are potential
feature-adoption telemetry sources (privacy-scrubbed, opt-in respected);
the copilot surface is the natural in-app delivery vehicle for targeted
announcement campaigns; the anomaly case queue gives customer-success
teams an early health signal (the phase doc §8's own handoff notes). The
transferred open items carried per the 063 completion report §5: the
Tafqeet native-reviewer sign-off (the owner's own act) · the JoFotara
GATE's owner-driven live path · the standing transfers (the hardware
acks + TestFlight · the hosted-load obligations · the SOC 2/ISO 27001
readiness-matrix generator · the hardened runner floor) · the soak
transient-peak margin note. The standing recalls carry: the pnpm-on-PATH
shim · the chromium-headless-shell provisioning · the parsed-summary
verdict floor · the `--concurrency=1` + heap-2560 + preview-stopped
gates window. The 063 registers read verbatim (the season demand
profiles · the Umm al-Qura service · the Tafqeet service — the canonical
wording reference for narration, compose its output never re-derive it ·
the numerals + dual-calendar rendering planes — every AI-generated
surface composes through the same display floors · the JoFotara GATE
stub). NOT production approval — تسليم لا قبول.

## 8. The fences (what 064 must NOT touch)

The phase doc's own out-of-scope law, extended by the standing
invariants: any AI write path to posted records (excluded by INV-045) ·
auto-approval or auto-matching that bypasses human confirmation ·
AI-generated financial advice or automated decisioning on credit/limits ·
public/model training on tenant data (the adapter contract term, not a
feature) · marketing-website content generation · the reversal of any
other documented non-goal (DF-38 marketplace, DF-41 storefront stay
non-goals per the register) · growth/partners/trust (065 — the neighbor
phase's reserved scope) · the neighbor phases' reserved ids (064 writes
INV-045 ONLY — لا كتابة خارجها) · ZATCA/ETA/KSA live credentials (054's
GATE law stands) · a second posting path (the OCR confirmation rides the
EXISTING AP service; the suggesters write NOTHING financial) ·
PUBLIC_ROUTES beyond D-09's one intake row · the standing invariants at
D-20 (the RLS monopoly · the posting-engine monopoly · INV-001…044 · the
money decimals · the reversals-only undo · the THIRTY standing zips) ·
the shipped deterministic surfaces consumed as substrates (the 058
fraud engine · the 043 engine · the forecast service · the PP-08
narrative — extended, never rewritten) · production approval (تسليم لا
قبول).
