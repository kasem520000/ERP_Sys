# PHASE-059 Master Plan — Platform Operations & Trust (عمليات المنصة والثقة)

Owner: orchestrator (main agent). Phase doc: `docs/implementation/phases/PHASE-059.md`
(T-01…T-18 are the canon task spine; this plan keeps those numbers and adds T-00).

Register: CR-29 · Wave 3 / Stage 14 — the EIGHTH and CLOSING phase of the Stage-14
"enterprise" gate (CR-38: API platform + SSO + BI + ops); the preceding phases closed
as deliveries at their tags: 052 (Workflow) `phase/052` · 053 (Accounting Depth &
Treasury) `phase/053` · 054 (Tax & Corporate Compliance) `phase/054` · 055 (Public
API & Webhooks) `phase/055` · 056 (Payments & Commerce) `phase/056` · 057 (BI &
Analytics) `phase/057` · 058 (Enterprise Identity & Governance) `phase/058` (the
closure head `820d1150`, the archive `ERP_PLATFORM_PHASE058.zip`, the archive/tag
head `788c6bd3`).

Authority chain: PHASE-059.md → [CR-29](../docs/planning/COMPLETENESS_REGISTER.md)
(evidence base FULL_GAP §2 H-19 · §18 PL-01…PL-18 · §19 G-14…G-18 · §25 FD-33 · §27
TB-21, TB-24…TB-27, TB-31…TB-33, TB-35 · OA-03) → the delivered baseline (the
PHASE-040 sandbox plane — provisioning + the SANDBOX tenant flag + the demo loader
seed; the PHASE-055 public-API token plane + the `api_ip_allowlists` exact-match
precedent + the AES-256-GCM sealed-credential envelope pattern; the PHASE-055/056
public-resolution migration precedent 0188/0189 — pre-session/pre-auth resolution
projections; the PHASE-052 pg-boss engine — the queue of record, never touched; the
PHASE-057 report registry 150 + the dataset law; the standing security-headers
middleware + the CSP; the W-149 performance harnesses — ga-full-load, ga-spike,
soak-shaped, report-hammer; the PHASE-024/OA-05 sandbox quotas floor) → the
058 handoff §6 (reservations carried: NONE; G-75…G-76 + INV-043 stay PHASE-060's —
لا كتابة خارجها) → this plan.

**Status: OPENED BY THE OWNER'S DISPATCH 2026-12-09 (سابقة 046–058: the dispatch —
«طيب قم الان بالتحقق من المستودع … ومن ان المرحلة PHASE-058 تم انجازها بدون
اي اخطا او فجوات ثم ابدا تنفيذ المرحلة PHASE-059 وعند الانتهاء من اي خطوة
ادفعها الى المستودع» — orders the PHASE-058 verification first, then the
PHASE-059 execution, with every completed step pushed at its own commit; the
implementation waves W-152… open on the delivered base `788c6bd3`; the approval is a
launch authorization, NEVER production approval; تسليم لا قبول).** This plan's
evidence envelope: `audit-evidence/phase059-plan/` (every log same-session). **The
dispatch's standing orders carried verbatim: «عند الانتهاء من أي خطوة ادفعها إلى
المستودع» (every completed step pushed at its own commit) · «تسليم لا قبول» —
delivery, never acceptance, never production approval — binds this plan and every
wave it governs.** The dispatch's FIRST clause was executed before this plan's first
line: **THE PHASE-058 VERIFICATION** (§0a below — the closure verified at the tag
`phase/058` = `788c6bd3` on the closure head `820d1150`, the tree clean, local =
remote by fresh clone; the standing battery re-run green THIS session at the
delivered head: docs:validate 35/35 · id-ledger 0 errors · typecheck 8/8 · lint 8/8 ·
the drift 431 = 431 · i18n 9,561 = 9,561 · mobile 371 = 371 · the unit battery 2,754
GREEN; the archive verified: COMMIT_HASH FIRST = `820d1150f565…` · FLAT — VERDICT:
delivered without errors, no gaps).

## 0a. THE LOCAL = REMOTE VERIFICATION (the standing law — this session's FIRST act, before the first line)

The owner's standing law from the 049 program: «البعيد مصدر الحقيقة الوحيد، وكل
موجة تبدأ بالتحقق أن المحلي = البعيد قبل أول سطر» — the remote is the single
source of truth, and every wave begins by verifying local = remote before the first
line. **This session executed exactly that, first — with a disclosed recovery:**

- **The fresh-environment recovery (the 056/057/058 §0a class, THE FOURTH
  occurrence, disclosed in full):** the sandbox environment was purged between
  sessions — the previous clone gone, node_modules gone, the pnpm shim gone. The
  four local copies found on the fresh container (`/home/z/my-project/ERP_Sys` ·
  `ERP_Sys_clone` · `ERP_Sys_junk_20261208` · `ERP_Sys_stale_partial`) are ALL the
  SAME damaged class the 058 plan recorded — a junk UUID-commit history with no
  merge-base with the true line (the re-initialized-around-a-nested-copy failure;
  none carries the PHASE-XXX history). The recovery, executed before this plan's
  first line: the junk copies left untouched where they stand (this container's
  `/home/z/my-project` is NOT this phase's workspace) → the fresh clone on the
  owner's credentials to **`/home/z/ERP_Sys_gh`** → the local pnpm shim
  (`/usr/lib/node_modules/corepack/dist/pnpm.js` → `~/.local/bin/pnpm`; corepack
  enable itself needs root the container does not grant) → `pnpm install
  --frozen-lockfile` (clean, 23.1s, no lockfile drift).
- **The remote verified first:** `main @ 788c6bd3` = the tag `phase/058` (the
  archive step's head; `git status` clean; local = remote confirmed by the fresh
  clone).
- **The closure trio re-proven at the fresh head:** the completion report
  (`reports/PHASE-058-COMPLETION.md` — the wave ledger W-132…W-151, the ten
  criteria CLOSED, the four honest catches, the NINETEEN-isolate promotion
  recorded) · the archive `ERP_PLATFORM_PHASE058.zip` (7,172 entries · COMMIT_HASH
  FIRST = `820d1150f565cbe5f430ff1ab75e868da492b015` = the closure head, byte-checked
  this session · FLAT) · the tag `phase/058` → `788c6bd3`.
- **The gates re-run THIS session at the delivered head** (every log in
  `audit-evidence/phase059-plan/`): docs:validate 35/35 · id-ledger 0 errors
  (implemented G 74 · INV 42 · BR 108) · the drift CLI 431 = 431 · i18n 9,561 =
  9,561 + mobile 371 = 371 · typecheck 8/8 forced (1m19.58s) · lint 8/8 forced
  (57.182s) · the unit battery re-proven **2,754 GREEN** after ONE environmental
  catch (below) · the DB smoke at the delivered head (sso-core 11/11 — the
  embedded-PG harness boots and the chain applies from zero at this head).
- **The one fresh-container environmental catch (disclosed — the 058 §0a
  flag-parse class):** the battery's first run failed ONE file
  (`zatca-qr-decode.spec.ts` — Playwright's headless chromium absent from the
  purged container). Repaired the same session: `pnpm exec playwright install
  chromium` (Chrome Headless Shell 156.0.8078.4), the file re-run GREEN 3/3, the
  battery re-proven whole (2,754). No product change; the standing count intact.
- **The one prior-report documentation observation (disclosed, never silent):**
  the 058 completion report §7's i18n row closes with "+ mobile 393 standing" —
  393 is the MOBILE UNIT-TEST count (the W-149 battery row); the mobile i18n
  standing count is **371** (`mobile-i18n-w149.log`: 371 = 371, and re-proven 371 =
  371 this session). A documentation typo in the prior report only — the
  authoritative evidence log and the live check agree; corrected in THIS phase's
  doc canon at the docs wave (the W-148 precedent for dated honest corrections).

## 0b. The honest inventory (bound at implementation start)

The phase doc's ≈0120…0123 was the authoring-time estimate (v3.0); **the true
slots and counts, bound here** (each wave's D-disclosure carries its own deltas
against THESE numbers): the migration chain stands at **191** (next slot **0192**;
verified from zero twice at W-149), the table catalog at **437**, the permission
drift at **431 = 431**, ROUTE_PERMISSIONS at **1,562** + SESSION_ROUTES **41** +
PUBLIC_ROUTES **22**, NAV_ITEMS at **170**, the report registry at **150** (window
58), i18n at **9,561 = 9,561** + mobile **371**, the standing unit battery at
**2,754** (254 files: api 107 · web 103 · mobile 27 · desktop 16 · ui 3 · contracts
2 · domain-core 6 · sync-core 5), the standing DB suite at **388 files** with the
standing isolate mandate at **NINETEEN** (the W-150 promotion: the 16 standing + the
three 058 candidates — the retention sweep · the LDAP sync · the fraud-eval sweep),
the ADR sequence at **ADR-0020** (next **ADR-0021**), the notifications category
union at the 0191 state (**24 values**), the notifications outbox source_type union
at the 0177 state, the tenancy tenant-kind plane at the 0060 SANDBOX floor, the
feature catalog at the 058 state.

- **0192_platform_tenant_backup.sql** — `tenant_backup_jobs`, `tenant_export_jobs`
  (T-01/T-02/T-03's registers; tenant-scoped, RLS-bearing, registry-registered).
- **0193_platform_trust.sql** — `support_tickets`, `support_ticket_messages`,
  `status_components`, `status_incidents`, `kb_articles` (T-10/T-11's registers;
  PLATFORM-SCOPED — no tenant_id, the 055 platform-table RLS model documented and
  attacked).
- **0194_platform_ops.sql** — `tenant_quotas`, `archival_jobs`,
  `finops_cost_records` (T-05/T-15's registers; tenant-scoped).
- **0195_platform_ops_grants.sql** — the DATA-ONLY grants entry (the 0187
  precedent): the TEN `platform.*` keys **431 → 441** zero-drift in the same
  increment (matrix §3.35) + the ONE feature flag `platform.ops_console` on
  business+enterprise at the declared neutral zero (template-composable, the F1
  law) + the identity-isolation triple updated IN THE SAME INCREMENT (the
  056 W-97/057 W-117/058 W-133 lesson — the registry widening and the attack
  suite travel together).
- **In-flight dated slots** (the 0188/0189 precedent — bound and disclosed at
  their own waves): the public-resolution projections for the pre-session
  `/api/v1/public/status|support|kb` reads as the service waves need them, and the
  notification-category widening slot (`platform`) WITH its writer.

**The ten tables** (437 → 447): `tenant_backup_jobs` `tenant_export_jobs`
`support_tickets` `support_ticket_messages` `status_components` `status_incidents`
`kb_articles` `tenant_quotas` `archival_jobs` `finops_cost_records`.

**The ten keys** (431 → 441): `platform.backups` `platform.exports`
`platform.quotas` `platform.jobs` `platform.support` `platform.status` `platform.kb`
`platform.finops` `platform.archival` `platform.sandboxes` — owner class ALL TEN
(the 0060 law carried verbatim from W-84: **platform.\* is never
tenant-assignable**; the tenant-FACING reads — the health panel, the own-quota
usage — ride SESSION_ROUTES under the BR-039 derived-only pattern, never these
keys).

**The two report contracts** (150 → 152, window 58 → 59):
`platform.backup-history` (backup + drill evidence) and `platform.quota-usage`
(per-tenant usage vs quotas) — catalog rows + queries service + locator entry +
the data-source module in the same increment (the W-148 ALL-PIN-SITES-TOGETHER law).

**ADR-0021** — one ADR: the cache layer (cache-aside, Redis optional driver with
the in-process fallback, kill-switch), the secrets adapter (reference resolution
at boot, env fallback always), and the deployment optionality ruling (Helm charts
+ multi-region runbooks delivered as optionality — docker-compose remains the
canonical reference; "not a mandate" per §7).

**The i18n plan**: ~220–260 new keys — the ops-console extensions + the fully
bilingual public trust surfaces (status, support portal, knowledge base) ×2 AR/EN;
parity equality extended by both counts.

**The docs set**: `docs/operations/DEPLOYMENT.md` extended (pipelines, Helm,
multi-region optionality, SDAIA note per OA-03) · `docs/operations/RUNBOOKS.md` NEW
(DR drills, restore, incidents) · `docs/operations/SUPPORT_AND_STATUS.md` NEW (the
trust-surface operating model) · `docs/testing/PERFORMANCE_TEST_PLAN.md` closure
record (§10) · the 058-report mobile-371 correction (§0a) · `CHANGELOG.md` ·
`CURRENT_STATE.md` · `NEXT_ACTION.md` · `IMPLEMENTATION_STATUS.md` (the triple-flip
law).

## 0c. The reservations (لا كتابة خارجها)

- **NONE carried from 058** (its §6 handoff): INV-042 flipped implemented; G-75…G-76
  stay PHASE-060's; INV-043 stays PHASE-060's.
- **NONE allocated to 059**: the phase doc §4 — "Goldens/invariants: none
  allocated — operational surfaces only; numbering continues in PHASE-060 and
  061." The id-ledger phase scan must stay clean (G 74 · INV 42 · BR 108
  unchanged at the closure).
- The posting engine, the RLS model, the pg-boss engine itself, the sync fleet, the
  command palette — the "do not touch" list (audit §21) — untouched.

## 1. The wave ledger (each wave pushed at its own commit — the owner's standing order)

| Wave | Task | The delivery (the settled scope) |
|---|---|---|
| W-152 | T-00 | THIS MASTER PLAN (the plan-first protocol; the dispatch's first clause — the 058 verification — executed at §0a before this plan's first line) |
| W-153 | T-01 | THE FOUNDATION: migrations 0192–0195 + the Drizzle mirror (schema.ts + migrations.ts manifest pin 0195) + `_journal.json` + the migration spec + ENTITY_CATALOG rows (437 → 447) + the grants block (431 → 441 zero-drift) + the feature flag + the isolation triple (registry + specs) + the A1–A10 extension at the 447-catalog head + the EXPLAIN budget rows (OA-06) |
| W-154 | T-02 | THE BACKUP/RESTORE SERVICE: snapshot export (full or entity-scoped), the restore path, the recorded-drill discipline with timings end-to-end |
| W-155 | T-03 | THE EXPORT BUNDLE JOB: JSON + CSV per entity, the documented versioned schema manifest, the download, the fresh-tenant reconstruction drill |
| W-156 | T-04 | THE AUTO-DR DRILLS + BCP: the scheduled verification drill job with drift alerting + the BCP document + the runbook linkage |
| W-157 | T-05 | THE QUOTA ENGINE: counters, the enforcement middleware, warning thresholds, clear overage errors (never silent), the console views, the `platform.quota-usage` contract |
| W-158 | T-06 | THE REDIS CACHE LAYER: the CachePort + the ioredis driver + the in-process fallback + TTL policy + posting-event invalidation + the kill-switch + parity tests on/off + docker-compose config |
| W-159 | T-07 | THE JOBS CONSOLE: queue list, active/complete/failed counts, retry actions, dead-letter inspection — read + act over the boss schema, every action audited |
| W-160 | T-08 | THE SECRETS ADAPTER: the SecretsPort + env/file/vault/aws drivers, boot-time reference resolution, env fallback proven both modes, the rotation runbook executed once as evidence |
| W-161 | T-09 | THE SANDBOX EXPIRY: the auto-expiry cleanup job over the 0060 plane (the 040 provisioning stands) + the `platform.sandboxes` console surface |
| W-162 | T-10 | THE PUBLIC STATUS PAGE: components uptime, the incidents feed, the SLA publication — `/status` public + the incident ops console |
| W-163 | T-11 | THE SUPPORT PORTAL + KB: public `/support` ticket submission + threading, the agent workspace, the public bilingual knowledge base |
| W-164 | T-12 | THE SYSTEM-HEALTH PANEL: the tenant-admin self-scoped surface (job lag, queue depth, incident notices) — no cross-tenant internals |
| W-165 | T-13 | THE CI/CD PIPELINES: the deployment workflows with environment-promotion approval gates + the deployment runbooks + the Helm charts + the multi-region optionality + the SDAIA note (OA-03) |
| W-166 | T-14 | THE OTEL COMPLETION: the OTLP exporter config (traces/metrics), the dashboards + alert-rule definitions, no vendor lock beyond OTLP |
| W-167 | T-15 | THE FINOPS + ARCHIVAL: cost ingestion + allocation views per tenant/module; the archival policy jobs per entity class + the restore-from-archive path |
| W-168 | T-16 | THE EDGE SECURITY: the security-header completion, the WAF/DDoS runbooks + configuration guides, the per-tenant IP whitelisting middleware |
| W-169 | T-17 | THE LOAD-TEST CLOSURE: the full-load run + the 12-hour soak per the standing PERFORMANCE_TEST_PLAN obligation, with recorded evidence + remediation tracking (the honest shape bound at D-20) |
| W-170 | T-18 | THE FULL LOCAL GATES: the NINETEEN standing isolates standalone-first + the chain-from-zero ×2 + the full DB sweep at the 447-catalog head (the new-table attack arms) + the battery + every CLI + typecheck + lint |
| W-171 | closure | THE CLOSURE: the completion report + the triple flip (phase doc header + IMPLEMENTATION_STATUS row incl. its header line + the report — all three together, CR-48 b) + the Stage-14 gate assessment (CR-38) + the docs canon |
| W-172 | closure | THE ARCHIVE + THE TAG: `ERP_PLATFORM_PHASE059.zip` (the 058 builder's law: FLAT, ZIP_DEFLATED per entry, COMMIT_HASH FIRST, byte-verified, the standing zips untouched — أرشفة الأرشيف ممنوعة) + the tag `phase/059` |

The waves may merge ONLY when both halves share one UoW (the 058 W-133 lesson);
every merge is disclosed in the wave's own commit message. The pre-isolation
mandate (NINETEEN standalone runs) rides EVERY DB-bearing wave's local proof.

## 2. The settled readings (D-01…D-25 — the ambiguity points bound before the first build-wave line)

- **D-01 (the route shape):** the public trust surfaces ride the EXISTING
  `app/[locale]/(marketing)` group — `/{locale}/status`, `/{locale}/support`,
  `/{locale}/kb` — the PublicShell + the pricing-page pattern (public, bilingual,
  no session); the platform-OPERATOR surfaces (the console boards) ride
  `app/[locale]/platform/` (the slo/sync-health precedent). The API public reads
  ride `PUBLIC_ROUTES` with pre-session public-resolution migration slots per the
  0188/0189 precedent, each slot dated at its wave.
- **D-02 (the backup honesty law):** H-19 closes on a RECORDED restore drill
  with timings end-to-end — a DB-spec drill that exports, restores into a fresh
  schema, and reconciles row/sum parity with the timings in the evidence log;
  never a configuration claim. The snapshot format: the documented per-entity
  JSON bundle (the T-03 export substrate shared), entity-scoped or full.
- **D-03 (the export bundle):** JSON + CSV per entity + a versioned schema
  manifest + a documented entity list (the export catalog doc); the
  reconstruction drill provisions a fresh tenant from the bundle in a DB spec
  (TB-32's honest proof).
- **D-04 (the DR drill + BCP):** the auto-DR verification job re-runs the
  restore path on schedule and records the drift check (row/sum reconciliation
  — alerting on drift through the notification center with the `platform`
  category, D-23); the BCP document links from the runbooks (docs/operations).
- **D-05 (the quota engine):** counters live on `tenant_quotas` (storage bytes,
  document count, API calls, report runs — the four canon axes) with the usage
  sweep updating counters; the enforcement middleware wraps the platform API
  key plane (the 055 limiter seam) + the report-run + document-create seams;
  warning thresholds at 80/90% (notifications), hard ceilings with clear
  `quota_exceeded` errors (never silent degradation); per-quota enablement +
  the overage-policy column (BLOCK | WARN); the sandbox floor (0060
  `sandbox_max_users`) stays the 040 plane's own.
- **D-06 (the cache layer):** the CachePort (get/set/invalidate/withNamespace)
  with the ioredis driver (REDIS_URL) and the in-process TTL-Map fallback (no
  URL) — cache-aside discipline on the session-claims read + the report
  snapshot read paths ONLY (the two canon hot paths); explicit invalidation on
  posting events (the posting-engine event seam, never a second write path);
  CACHE_KILL_SWITCH bypasses whole; parity tests with the cache on and off;
  docker-compose gains the redis service as CONFIG (the compose remains the
  reference deployment); pg-boss stays the queue of record — the cache never
  fronts the queue.
- **D-07 (the jobs console):** reads walk the boss schema's own tables (queue
  list, counts); the retry/dead-letter ACTIONS go through pg-boss's own API
  surface (never raw UPDATEs on boss tables), every action audited through the
  platform audit ledger; the console is feature-gated on `platform.ops_console`
  + the `platform.jobs` key.
- **D-08 (the secrets adapter):** the SecretsPort resolves `secretref://`
  references at boot — drivers: `env` (the standing fallback, always works
  unchanged), `file` (a sealed local vault file — the dev/test harness),
  `vault` (the KV v2 HTTP API, no vendor SDK — fetch + token), `awssm`
  (@aws-sdk/client-secrets-manager — the @aws-sdk/client-s3 precedent); tests
  prove env + file BOTH modes end-to-end; the vault/awssm drivers prove their
  request shapes against a local fake (the deterministic-harness law); rotation
  = the runbook executed once on the file mode as evidence; NO existing
  env-based configuration changes behavior (the compatibility floor).
- **D-09 (the sandbox expiry):** the auto-expiry sweep job (pg-boss, per the
  0112 isolate class) suspends + seals SANDBOX tenants past `sandbox_expires_at`
  (the lifecycle service's own rule-6 semantics — never a second suspend path),
  notifies the platform category, and the cleanup deletes the demo-seed data
  per the offboarding substrate's documented path; the 040 provisioning surface
  stands untouched.
- **D-10 (the status/SLA surfaces):** `status_components` (the uptime
  components + the SLA publication rows) + `status_incidents` (the feed with
  the lifecycle ladder + the per-incident component links + updates timeline);
  the public page renders uptime + incidents + the published SLA table; the
  incident feed accepts manual entry now and the 055 event/webhook feed when
  present (the soft-edge degradation recorded per §3).
- **D-11 (the support portal):** `support_tickets` + `support_ticket_messages`
  (PLATFORM-scoped — the requester is a person/contact, the tenant link optional
  through the reference axis); public submission rides rate limiting + the
  in-house challenge (signed-timestamp + honeypot + the limiter — NO third-party
  JS on the public plane; a hosted-captcha upgrade stays a config decision,
  disclosed); threading is append-only; the agent workspace is the
  `platform.support` console.
- **D-12 (the KB):** `kb_articles` bilingual (AR/EN title+body columns), public
  read at `/{locale}/kb`, authoring/moderation under `platform.kb`; published
  state only renders publicly; content moderation = the review ladder
  (DRAFT → PUBLISHED | ARCHIVED) + the author audit trail.
- **D-13 (the health panel):** the tenant-admin surface rides SESSION_ROUTES
  (BR-039 derived-only): the job lag/queue-depth reads scoped to the platform's
  honest aggregate (never cross-tenant payload data), the tenant-relevant
  incident notices (active incidents on components the tenant depends on), and
  the own-quota usage read; RLS/platform-scope attack tests prove no
  cross-tenant leakage.
- **D-14 (the CI/CD):** the deployment workflows (`.github/workflows/`)
  with environment-promotion gates (staging → production approvals) — deploy
  workflows GATED, test workflows unchanged; the approval-gate configuration
  documented (the honest note: environment protection rules live in the
  repository settings, the workflow ENFORCES the environment boundary);
  the existing ci.yml/ci-db.yml stay; deployment runbooks extended.
- **D-15 (the Helm/multi-region optionality):** charts under `deploy/k8s/`
  (api, worker, web, postgres-reference, redis) + the multi-region runbook +
  the CDN strategy note + horizontal-scaling guidance — docker-compose remains
  the canonical reference; "not a mandate" recorded in DEPLOYMENT.md §scope.
- **D-16 (the OTel completion):** the OTLP exporter wiring completes (traces +
  metrics, the endpoint/headers/sampling config), the dashboards + alert rules
  ship as definition files (Grafana-compatible JSON — the OTLP standard, no
  vendor contract); check-observability stays green.
- **D-17 (the FinOps):** `finops_cost_records` ingests cloud billing exports
  (the documented CSV shape) joined to the quota usage counters; the
  allocation views (per tenant/module) read through the analytics dataset
  law (the 057 substrate — NO raw SQL at the surface, the governed-dataset
  picks); the console view under `platform.finops`.
- **D-18 (the archival):** `archival_jobs` per entity class after N years (the
  policy register: entity class + retention years + the last-key cursor), the
  cold-storage export path (the S3 substrate — the files module's own bucket
  discipline), and the documented restore-from-archive runbook path; the
  posting-engine-owned tables archive by the INV-042-compliant ANONYMIZE class
  only where the retention substrate already rules — the archival NEVER deletes
  journal-bearing rows (the 058 law carried).
- **D-19 (the edge security):** the security-header completion (the web
  middleware audit against the current header best practice — HSTS preload
  readiness, COOP/COEP decisions recorded), the WAF/DDoS runbooks + the
  configuration guides (the reverse-proxy posture documented for the compose
  edge), and the per-tenant IP whitelisting middleware (the 055
  `api_ip_allowlists` exact-match precedent EXTENDED to the tenant session
  plane: the optional tenant-level allowlist enforced at the API boundary,
  empty = allow-all, never CIDR, clear 403 errors).
- **D-20 (the load-test closure — the honest shape):** the k6 script catalog
  ships (`k6/` — the §2 scenario shapes against the documented API surface);
  the IN-REPO harnesses run at their standing shapes as the evidence base —
  the full-load harness (ga-full-load.db.spec.ts, the 10× mix) + the
  soak-shaped harness (the 12h profile compressed, the no-drift/no-runaway
  assertions) — and the closure record states plainly: the sandbox evidence
  covers the shaped runs at the harness scale; the hosted staging full-load +
  the true-12h soak land their budgets in the closure record as the standing
  obligation's evidence envelope with the remediation items tracked; nothing
  claimed beyond what ran (the honesty rule; the audit's PL-18 finding closes
  on evidence, not adjectives).
- **D-21 (the reports pair):** `platform.backup-history` (backup + drill
  evidence over tenant_backup_jobs — the timings, the outcomes, the drift
  deltas) + `platform.quota-usage` (per-tenant usage vs quotas over
  tenant_quotas — the utilization bands folded in SQL at the DB's own clock);
  ALL PIN SITES TOGETHER (catalog rows + queries service + locator + the
  `platform` data-source module + the window 58 → 59 declared + the DB spec in
  the same increment).
- **D-22 (the i18n):** ~220–260 keys — the console boards (backups, exports,
  quotas, jobs, sandboxes, finops, archival, status ops, support console, kb
  authoring) + the public trust surfaces (status, support, kb — fully bilingual)
  + the health panel; parity by both counts (the static type floor + the
  runtime assert).
- **D-23 (the notifications category):** the `platform` category widens the
  union 24 → 25 IN THE SAME INCREMENT as its writer (the quota warnings + the
  drill results + the sandbox expiry notices + the incident publications), with
  the W-146 union-enumeration lesson carried (EVERY reader copy of the union
  updated in the same commit — the 0112-catch class named in the wave's
  message).
- **D-24 (the sync-surface assessment):** the ops surfaces are ONLINE-ONLY —
  no offline sync contract changes; the explicit N/A record per OA-02 lands in
  the completion report §7 with the reasons (the platform console is
  operator-plane; the public trust surfaces are public web; the health panel
  reads live aggregates).
- **D-25 (the Stage-14 gate):** the closure assesses the Wave-3/Stage-14
  "enterprise" gate against CR-38 (API platform 055 + SSO 058 + BI 057 +
  operations 059 — all four delivered) and records the assessment in the
  completion report; `NEXT_ACTION.md` points to PHASE-060 (Wave 4 opener) per
  COMPLETENESS_ROADMAP §2/§5.

## 3. The CR-36 gate mapping (every gate's own proof wave)

| Gate | The proof |
|---|---|
| (a) SQL + Drizzle + ENTITY_CATALOG | W-153 (the four slots + the mirror + the ten rows) |
| (b) permissions zero-drift | W-153 (431 → 441, the CLI re-run green in the same increment) |
| (c) AR/EN parity | W-16x (the i18n wave with the web surfaces; both counts green) |
| (d) docs:validate | the gates wave W-170 + every docs wave's own run |
| (e) RLS attack tests A1–A10 + platform-scope | W-153 (registry + specs) → re-proven at the 447-catalog head W-170 |
| (f) feature-flag gating | `platform.ops_console` (the console extensions); the public trust surfaces ungated public routes; the sandbox behavior = the tenant-kind plane (no feature key) — the doc §4's own letter |
| (g) sync-surface assessment | D-24's explicit N/A record |
| OA-06 EXPLAIN budgets | W-153's spec rows for the ten tables' hot paths |
| OA-07 archive | W-172 (the byte-verified FLAT zip + the standing zips untouched) |
| CR-48 code-evidence checklist | the completion report §7 (the mandatory table) |

## 4. The verification spine (§6 acceptance → the proof sites)

1. Backup + recorded restore drill with timings → W-154 (+ the W-156 auto-drill).
2. Export bundle + fresh-tenant reconstruction → W-155.
3. Quota enforcement + counters accurate → W-157.
4. Jobs console + audited actions → W-159.
5. Public /status + /support + KB bilingual + SLA → W-162/W-163 (+ the public
   route registers + the rate-limited/challenged submissions).
6. Health panel without cross-tenant leakage → W-164 (+ the platform-scope
   attack tests).
7. Secrets adapter both modes + rotation evidence → W-160.
8. Load-test closure within budgets → W-169 (D-20's honest shape).
9. The CR-36 gates → W-153 → W-170.
10. The completion report + triple flip + Stage-14 gate + archive → W-171/W-172.

The gates wave (W-170) runs the FULL battery — the NINETEEN standing isolates
standalone-first, the chain-from-zero ×2 at the 447 head, the full DB sweep with
the TWO new 059 chunks (platform tenant-scoped + platform trust platform-scoped),
the unit battery, every CLI, typecheck, lint — and its envelope is
`audit-evidence/phase059-w170/`.

## 5. The out-of-scope fence (the doc §2's prohibitions)

No multi-region production operation (optionality only) · no SOC 2/ISO
certification · no customer-facing payouts tooling (the `platform.payouts`
decision record stands) · NO changes to the pg-boss engine itself · no
vendor-specific APM contracts beyond OTLP · and the 060 reservations are never
written here (G-75…G-76, INV-043 — PHASE-060's own).
