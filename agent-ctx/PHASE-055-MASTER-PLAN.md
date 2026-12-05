# PHASE-055 Master Plan — Public API & Webhooks Platform (منصة الـ API والـ Webhooks العامة)

Owner: orchestrator (main agent). Phase doc: `docs/implementation/phases/PHASE-055.md`
(T-01…T-14 are the canon task spine; this plan keeps those numbers and adds T-00).

Register: CR-25 · Wave 3 / Stage 14 — the FOURTH phase of Stage 14 (Enterprise
Platform); the preceding phases closed as deliveries at their tags before this
phase opens: 052 (CR-22, Workflow) at `phase/052`, 053 (CR-23, Accounting Depth
& Treasury) at `phase/053`, 054 (CR-24, Tax & Corporate Compliance) at
`phase/054`.

Authority chain: PHASE-055.md → [CR-25](../docs/planning/COMPLETENESS_REGISTER.md)
→ the delivered baseline (the route registry `ROUTE_PERMISSIONS` 1,383 +
`SESSION_ROUTES` 31 with the zero-drift checklist discipline — audit §2, do not
touch · the permissions matrix 394 keys = seed 394, the drift CLI both-sides
law · the PHASE-052 workflow event bus (the eight `workflow.*` topics — the
declared first webhook feed, recorded at the 052 completion report's event-bus
topic list) · the RLS isolation substrate (the GUC two-floors law, the
A1–A10 attack matrix convention) · the notifications inbox with its category
union + the writer law · the reporting engine's contract machinery (the
registry 141 — the report-contract DATA-SLOT law) · the web board conventions
(the 053/054 DATA-SLOT boards, the NAV registry + the ⌘K palette + the
FALLBACK_CRUMBS) · the AR/EN i18n discipline (8,296 by both counts) · the
per-tenant burst limiter R-04 substrate · the jobs infra (pg-boss) · the
sealed-credential pattern (the communication providers' state-only display)
→ the ID_LEDGER's 055 reservations (**INV-040 — NO G reservation, NO BR this
phase** — لا كتابة خارجها; the 056 row reserves G-73…G-74 · INV-041, never
touched here) → this plan.

**Status: APPROVED BY THE OWNER'S LAUNCH DISPATCH 2026-12-05 (recorded at §1a
— سابقة 046/047/048/049/050/051/052/053/054: the dispatch ordering execution
with every completed step pushed at its own commit; the implementation waves
W-82…W-96 OPEN on the delivered base `b889627`; the approval is a launch
authorization, NEVER production approval; تسليم لا قبول).** This plan's
evidence envelope: `audit-evidence/phase055-plan/` (every log same-session).
**The dispatch's standing orders carried verbatim: «عند الانتهاء من أي خطوة
ادفعها إلى المستودع» (every completed step pushed at its own commit) ·
«تسليم لا قبول» — delivery, never acceptance, never production approval —
binds this plan and every wave it governs.** The dispatch's FIRST clause was
executed before this plan's first line: **the PHASE-054 verification** (§0b
below — the closure verified at the tag, the tree reconciled ZERO-DIFF, the
standing battery re-run green THIS session at the delivered head; the
completion report's ten criteria read against the delivered artifacts —
VERDICT: delivered without errors, no gaps). The 054 completion report §6
handoff is THIS PLAN'S DECLARED BASE: the ZATCA/ETA submission pipelines and
the tax calendar are the FIRST CONSUMERS of outbound event notifications once
the webhook platform lands; the audit-file export demonstrates the
document-generation pattern the OpenAPI publication flow reuses.

## 0a. THE LOCAL = REMOTE VERIFICATION (the standing law — this session's FIRST act, before the first line)

The owner's standing law from the 049 program: «البعيد مصدر الحقيقة الوحيد،
وكل موجة تبدأ بالتحقق أن المحلي = البعيد قبل أول سطر» — the remote is the
single source of truth, and every wave begins by verifying local = remote
before the first line. **This session executed exactly that, first:**

- **The remote verified first:** `main @ b889627c922d…` = the tag `phase/054`
  (lightweight, pointing at the W-81 archive head — the closure completed
  with the archive `ERP_PLATFORM_PHASE054.zip` committed at the archive step);
  `phase/053` @ `7e42301e` (annotated `5a241a7`) · `phase/052` @ `9f6681c`
  (`568814d`) · `phase/051` @ `c5175ff` (`38b444e`) · `phase/050` @
  `01f61a7` (`76dda77`) · `phase/049` @ `41c3701` (`1fd74e9`) · `phase/048`
  @ `ba459ff` (`d46fa87`) · `phase/047` @ `5b73bd1` (`90fd428`) · `phase/046`
  @ `4ddb39f` (`88568da`) in place, untouched — **the eight annotated
  predecessors + the 054 tag intact — the NINE anchors** (re-proven by this
  session's history-secrets run: all NINE anchors walked, 0 violations, the
  coverage asserted EXACT 202/202).
- **THE WORKING TREE RECONCILED TO THE REMOTE:** HEAD = the remote HEAD =
  `b889627` (git fetch origin this session; `git rev-list --left-right
  --count origin/main...HEAD` = `0 0`; the working tree clean — nothing to
  commit, no untracked leftovers in the tracked planes).
- **The re-provision (the standing environmental laws, every one disclosed):**
  the pnpm shim at `~/.local/bin/pnpm` → corepack 9.15.9 (matches
  `packageManager` — re-provisioned this session, the standing law); the
  node_modules tree ALIVE from the surviving install (1,384 store entries;
  tsx/turbo/eslint/tsc/playwright present — no reinstall needed, disclosed).
- **The standing battery at the delivered head (this session's own runs, every
  log `audit-evidence/phase055-plan/`):** typecheck **8/8 clean — the forced
  re-run, no cache** (`pnpm typecheck --force`; the FULL-TURBO cache-hit class
  disclosed and replaced per the typecheck-cache law) · lint **8/8 clean**
  (`pnpm lint --force`) · docs:validate **34/34** · id-ledger **0 errors —
  implemented G 72 · INV 39 · BR 108** + the self-test **14/14 probes OK**
  (probe (7) stands at G-73/PHASE-056, claimant PHASE-060 — the W-81 TENTH
  move standing; the 055 closure implements NO G slot, so the probe does NOT
  move at this phase's flip — the G-73 slot belongs to PHASE-056, verified
  against the tool, never assumed) · the drift CLI **394 = 394** (both sides
  equal) · the unit battery **8/8 workspaces — 2,472 standing GREEN** (api 99
  · 1,250 · web 69 · 382 · mobile 27 · 393 · desktop 16 · 274 · ui 3 · 43 ·
  contracts 2 · 56 · domain-core 6 · 38 · sync-core 5 · 36 — the arithmetic
  EXACT) · i18n AR/EN parity **8,296 = 8,296, no empty values** + mobile 371
  standing · depcruise **clean — 2,522 modules · 19,075 dependencies** ·
  history-secrets **0 violations** (the NINE anchors walked — the resumable
  slices mode 6/6 + the finalize, the coverage line 202/202 asserted EXACT;
  the interrupted single-shot first attempt kept in the envelope, disclosed —
  the W-20 amendment class).

## 0b. The owner's 054 closure + THE PHASE-055 LAUNCH DISPATCH (the declared base — carried into every wave)

- **The 054 closure verified (the dispatch's first clause, executed before this
  plan's first line):** the closure head = the archive head = the tag
  (`b889627` = `phase/054`, pushed — the remote verified); the completion
  report `reports/PHASE-054-COMPLETION.md` records the ten acceptance
  criteria ALL CLOSED with the wave ledger W-67…W-81 (every step pushed at
  its own commit); the final constants re-read against the tree THIS session:
  **the chain 155 (journal idx 154 — `0155_tax_notifications_category`) ·
  the catalog 400 · the RLS registry 396 · the drift 394 · ROUTE_PERMISSIONS
  1,383 + SESSION_ROUTES 31 · the report registry 141 · i18n 8,296 + mobile
  371 · unit 2,472 standing · implemented G 72 · INV 39 · BR 108** — the
  battery above is the re-proof at the delivered head — VERDICT: **PHASE-054
  delivered without errors and without gaps; the closure verified** (the
  tag exists and peels at the archive head; the ten criteria's evidence
  envelopes read at `audit-evidence/phase054-w67…w81/`).
- **THE LAUNCH DISPATCH (2026-12-05, recorded verbatim in substance):** «قم
  الآن بالتحقق من أن المرحلة PHASE-054 تم إنجازها بدون أي أخطاء أو فجوات
  ثم ابدأ تنفيذ المرحلة PHASE-055، وعند الانتهاء من أي خطوة ادفعها إلى
  المستودع» — verify PHASE-054 without errors or gaps, then START executing
  PHASE-055, pushing every completed step to the repository (the credentials
  for the push are the owner's standing grant — kasem520000's remote, the
  token this session's own). The verification clause executed (§0a); the
  launch clause opens W-82…W-96 on the approved base `b889627` — إذن إطلاق
  فقط وليست موافقة إنتاج.
- **The 054 §6 handoff consumed as the declared base (this plan's own
  reading, verified against the tree):** the ZATCA/ETA submission pipelines
  + the tax calendar are the FIRST CONSUMERS of the outbound webhook
  notifications (the notification category union + the inbox writer law stand
  ready — the delivery console's UX-09 pattern will carry them); the
  audit-file export's document-generation pattern is the OpenAPI
  publication flow's own precedent. The reservations for THIS phase:
  **INV-040** (the ID_LEDGER §2 row — the next invariant slot; NO G, NO BR).

## 0c. The continuity rules (the owner's standing list — carried verbatim, binding on all 055 waves)

1. **Same-session evidence:** every evidence log in
   `audit-evidence/phase055-*/` is this session's own run — never inherited,
   never replayed from cache (the typecheck cache-hit class is replaced with
   the force/plain re-run and disclosed — §0a's own catch this session).
2. **Prior isolation + the two-headed protocol:** the pre-isolation mandate
   (the time-sensitive isolates run standalone BEFORE any heavy envelope in
   every DB wave) + the two-head protocol at every flake appearance (both
   heads re-proven, ALL logs kept, the disclosure at the claim site) — the
   standing isolate set: **the NINE** (soak · fcm · email · the cmms sweep ·
   the quality calibration sweep · the trade expiry sweep · the workflow
   escalation sweep · the treasury guarantees sweep · the tax
   obligation-reminder sweep) + any new time-sensitive sweep this phase
   ships (the webhook delivery retry sweep — declared at §3 W-88, a
   candidate TENTH standing isolate from its wave).
3. **The identifiers + the tags protected:** the eight annotated
   predecessors' identifiers + the 054 tag (`phase/054` = `b889627`) —
   دائمة لا تُمسّ; every history-secrets run samples all NINE anchors; every
   wave's §0a verifies them.
4. **The cumulative archive law:** أرشفة الأرشيف ممنوعة — the standing zips
   are never re-zipped; the evidence archive is ADDITIVE-ONLY (new files
   only; no moving, no deleting, no renaming of any existing evidence
   directory); the TWENTY-ONE standing zips 034_FINAL…054 verified untouched
   at this phase's own closure.
5. **RISK-033 at EIGHT incidents:** ZERO new target; the register row stays
   OPEN and **closes only by the owner's order** — never a closure criterion
   for 055; any new appearance is named, root-caused, two-head re-proven,
   and counted at the claim site.
6. **The standing recalls, as transferred in the 054 completion report §5
   (never restated narrower, never folded):** the verification gates (the
   ZATCA/ETA rows — open ONLY through archived official-source evidence; a
   verified wire adapter is a TRANSPORT SWAP, never a pipeline rework) · the
   intangibles' impairment testing at PHASE-066 L2-13 · the diluted EPS
   layer at PHASE-067 · **the platform-wide @Inject latent class** (a
   candidate follow-up, NOT this phase's scope) · **the pnpm-shim law**
   (re-provisioned this session, §0a) · **RISK-031 stays OPEN by decision**.
7. **The probe-7 fixture standing:** `check:id-ledger --self-test` probe (7)
   stands at **G-73/PHASE-056, claimant PHASE-060** (the 054 closure's TENTH
   move); **this phase implements NO G slot — the probe does NOT move at the
   055 flip** (the ELEVENTH move belongs to PHASE-056's G-73 landing; the
   INV-040 flip touches the INV axis only — verified against the tool at the
   closure, never assumed).
8. **The honesty floor for this phase's own headline (INV-040):** the raw API
   key is NEVER persisted and NEVER logged — shown exactly once at creation,
   stored as its SHA-256 hash only (the grep + the integration proof at the
   closure); the scopes mirror the permissions matrix verbatim (a key can
   never hold a scope outside the matrix); the webhook signing secrets are
   SEALED at rest (never plain columns); nothing here fabricates a rate, a
   limit, or an endpoint the tree does not carry — the AS2/SFTP transports
   stay PLACEHOLDER PORTS until a partner's verified credentials exist (the
   EDI rule, §2.14 — no fabricated endpoints).

## 0. Inputs consumed (the plan-first reads — one focused pass over the `b889627` head, 2026-12-05, this session)

1. `docs/implementation/phases/PHASE-055.md` — the canon scope: the fourteen
   in-scope items (the v3.0 twelve + the v3.1/CR-46 L1-23 EDI consolidation);
   the effort note ~4–5 weeks (the CR-46 growth from ~3–4); the ten
   acceptance-criteria families §6.
2. `docs/planning/ID_LEDGER.md` — the 055 row: **INV-040 — NO G, NO BR
   reservation** (the reserved wording is the canon — لا كتابة خارجها; the
   phase doc §4's own note records the reservation re-coordination
   2026-11-13 — the plan's INV-039 predates the 044 wave's consumption).
3. `reports/PHASE-054-COMPLETION.md` §5/§6 — the open-items log transferred
   explicitly + the handoff consumed as this plan's §0b declared base.
4. `apps/api/src/infra/auth/route-permissions.ts` — the registry itself:
   **ROUTE_PERMISSIONS 1,383 + SESSION_ROUTES 31 + PUBLIC_ROUTES** (the
   session-plane public set + the path-matching helpers `routeMatches`/
   `pathMatches` — the public surface's generation source; the phase doc
   §3's "594 routes" letter is the v3.0-era count, superseded honestly by
   the current 1,383 — recorded at D-09).
5. The permissions matrix + seed + drift CLI — the 394 keys (matrix = seed,
   both sides equal; the 055 keys land BOTH SIDES TOGETHER at W-82 per the
   0152 §5 precedent); the drift count 394 → the W-82 pinned count.
6. `apps/api/src/modules/workflow/application/workflow-events.ts` — the 052
   event bus: the eight `workflow.*` topics + the `publishWorkflowEvent`
   emitter + the config-events law (tiny typed node:events EventEmitter —
   durable fan-out is THIS phase's platform, never the bus itself).
7. `apps/api/src/infra/context/session-context.ts` — the SessionContext
   shape + the `setIdentity`/`identityOf` accessors + the PlatformScope
   marker (the synthetic key-principal rides the SAME context shape —
   D-08).
8. `apps/api/src/infra/http/tenant-rate-limit.middleware.ts` — the R-04
   per-tenant burst limiter (the pre-existing substrate; the public
   per-key limiter is its OWN layer before controller logic — D-10; the
   R-04 skip law for pre-auth routes re-read).
9. `apps/api/src/infra/jobs/boss.ts` — the pg-boss JobsService (the queue
   publish + retry/dead-letter budget — the delivery worker's transport
   candidates settled at D-12: the sweep-vs-queue question recorded).
10. `apps/api/src/modules/tenancy/presentation/platform/webhook.controller.ts`
    — the PHASE-014 INBOUND billing webhook precedent (the HMAC
    authentication pattern + the raw-body canonical-JSON note + the
    PUBLIC_ROUTES registration — the OUTBOUND engine's mirror image; the
    naming collision disclosed at D-12: this phase's webhooks are
    OUTBOUND, a different surface).
11. The reporting engine (`apps/api/src/modules/reporting/` — the contract
    types + the registry folders + the feed) — the TWO new contracts' shape
    source (the registry 141 → 143; the `platform` category exists; the
    DataSourceModule gains its dated member at the wave).
12. The web settings plane (`apps/web/app/[locale]/settings/` — the seven
    standing screens) + the 054 board conventions (the ten tax boards) —
    the T-11 screens' patterns (the DATA-SLOT law, the NAV registry rows,
    the ⌘K palette, the FALLBACK_CRUMBS).
13. `docs/api/OPENAPI_STRATEGY.md` + `API_VERSIONING.md` + `AUTHENTICATION.md`
    + `ERROR_MODEL.md` + `IDEMPOTENCY.md` — the standing API canon (the
    spec-generated-never-hand-authored law; the zod wire schemas in
    `packages/contracts/src/wire.ts` — the precision patterns the generated
    document carries; the v1 deprecation policy).
14. The 0152 grants migration — the data-only grants block pattern (the
    THREE-slot law this plan's §2 carries; the underscore-shape F1 law for
    the flags; the role-grant class precedent — the integration-admin
    trio OWNER-ONLY).
15. The standing constants re-verified this session (§0a) — the fingerprint
    baseline for §2.

## 1. Settled design decisions (from the plan-first reads — binding for all waves, amendable only by the owner's dated dispatch)

- **D-01 THE HONEST SLOTS:** the phase doc §4's `0105–0106` numbering is
  stale by its own note ("exact numbers assigned at implementation as the
  next free sequence"); the journal ends at `0155` (idx 154 — verified).
  The 055 slots open at **0156** — **THREE, not the doc's two**: the F1
  lesson carried as standing law since 053/054 (the 0098/0103/0108/0116/
  0122/0130/0142/0152 precedent — the data-only grants block is its OWN
  slot). The composition at §2; any in-flight addition lands as its own
  dated slot (every slot in the journal + the mirror + the A-suite).
- **D-02 THE MIRRORS:** **+5 tables** — the doc §4's own five (`api_keys` ·
  `api_ip_allowlists` · `api_usage_counters` · `webhook_endpoints` ·
  `webhook_deliveries`) — SQL + Drizzle + `ENTITY_CATALOG.md` rows **400 →
  405** + `tables.registry` + the RLS registry **396 → 401** + the A-suite
  extension over every new table (the generated isolation arms). The CDC
  change streams ride the delivery ledger (the per-endpoint monotonic
  sequence — D-13): **NO sixth table** — the doc's own five-table count
  stands, and the event-carried state export lives in the deliveries'
  payloads.
- **D-03 THE KEY NAMESPACE:** the doc §4's letter — **+7 `platform.api.*`
  keys**: `platform.api.keys.manage` (issue/list/revoke) ·
  `platform.api.keys.rotate` (rotation) · `platform.api.allowlists.manage`
  · `platform.api.webhooks.manage` (endpoints CRUD + enable/disable + the
  secret rotation + the manual resend — the endpoint's own management
  surface) · `platform.api.deliveries.view` (the console read + the
  payload viewer) · `platform.api.usage.view` (the counters' read) ·
  `platform.api.scopes.manage` (the issuance-time scope picker) — the drift
  **394 → 401** both sides together (the matrix §3 row + the seed, both in
  the same increment — the 0152 §5 precedent); **the template grants
  pinned at W-82 against the seeded role set** (the integration-admin
  class → the OWNER the primary holder, the 0152 ZATCA/ETA trio's own
  precedent; the exact split recorded in the 0158 block's own dated note;
  the VIEWER gets none — no route-bearing viewer keys).
- **D-04 THE FLAGS:** **FOUR feature flags** — the doc §4's letter
  (`platform.api.public` · `platform.api.keys` · `platform.api.webhooks` ·
  `platform.api.bi_feeds` — the F1 underscore law, the 0152 ic_trade
  precedent's own class: the entitlements key-shape floor admits the
  platform's underscore segments ONLY — the doc's `platform.api.bi-feeds`
  spelling renamed at every site with this dated note) — on
  business+enterprise rows, **STARTER NONE, NO INDUSTRY-TEMPLATE MANIFEST
  ENABLEMENTS** (the 0130/0142/0152 pattern); **the public flag's own
  default per the doc's explicit letter: ON for the enterprise-tier row
  ONLY** (business carries it at the declared neutral zero) — the other
  three at the declared neutral zero everywhere (the tenant enables
  per-need through the entitlements plane).
- **D-05 INV-040 (the phase's only reserved id — the headline law):**
  **API keys are stored hashed ONLY**: the raw key is generated at the
  server (the `erp_live_` / `erp_test_` prefixed random with ≥256 bits of
  entropy), shown **exactly once** at creation, persisted as its SHA-256
  hash (the `key_hash` column — a CHECK on the hex shape), NEVER logged
  (the logger scrub law), NEVER persisted in any other plane (the grep
  proof walks the phase's new source at the closure); the lookup resolves
  by hash (the presented key hashes → the row). **The scope enforcement
  floor:** a key's scope set is a subset of the permissions matrix (394
  keys — the doc §3's "245-key" letter is the v3.0-era count, superseded
  honestly; the D-07 model); an out-of-scope route invocation is refused
  typed (`API_KEY_SCOPE_REQUIRED` with the missing scope named in the
  error payload). No G reservation, NO BR this phase — لا كتابة خارجها.
- **D-06 THE KEY LIFECYCLE (T-03):** the creation (the show-once raw + the
  SHA-256 at rest + the `created_by` audit + the optional `expires_at`) ·
  the rotation (the successor pair law: rotation issues the successor and
  revokes the old key in ONE transaction — the pair linked by
  `rotated_to_key_id`; the raw successor shown once) · the revocation
  (immediate — the `revoked_at` + `revoked_by`; a revoked key refuses
  typed `API_KEY_REVOKED`) · the **`last_used_at` tracking** (updated on
  public-surface use through a throttled write — the per-request write
  avoided; the throttle window recorded in the store) · the status ladder
  (ACTIVE/REVOKED/EXPIRED with the CHECK floors).
- **D-07 THE SCOPE MODEL (T-04):** the key scopes mirror the permissions
  matrix verbatim — a scope IS a permission key (the 394-key set; the
  phase doc §2.6's "mirrors user permissions via the 245-key matrix"
  letter carried to its honest current count); the issuance-time picker
  (under `platform.api.scopes.manage`) offers exactly the issuing
  principal's OWN permission set (a key can never hold a scope its issuer
  lacks — the privilege floor); the storage as a text[] column with the
  matrix-membership validated at the service (the drift CLI's own seed
  side is the validator's source).
- **D-08 THE PUBLIC AUTH GUARD:** the request presents the raw key via
  `Authorization: Bearer erp_...` (or `X-API-Key` — both accepted, the
  doc's convention recorded in AUTHENTICATION.md at W-94); the guard
  (a NestJS middleware bound to the `/api/public/*` plane, BEFORE the
  session middleware) hashes the presented key → resolves the row →
  checks the status ladder (ACTIVE + not expired) → **resolves the tenant
  from the key** (the `activeTenantId` = the key's tenant) → constructs
  the **synthetic key-principal on the SAME SessionContext shape**
  (permissions = the key's scope set; a `principalKind` marker
  distinguishing key-principals from user-principals where the plane
  needs it — the audit trail carries the key's id, never a user id) →
  the tenant GUC path rides the EXISTING substrate — **RLS preserved on
  public paths** (the acceptance #1 attack: one tenant's key can never
  reach another tenant's data — the A-suite extension proves it at the
  DB itself).
- **D-09 THE PUBLIC SURFACE (T-06):** `/api/public/v1/*` — **generated
  from the route registry, never hand-listed**: the generation walks
  `ROUTE_PERMISSIONS` (the 1,383 permission-bearing rows) and emits the
  public mirror table (the same path under the `/api/public/v1/` prefix,
  the same method, the same required permission — the scope the key must
  hold); **the eligibility filter** (the tenant-plane set — the
  platform-plane `platform.*` routes, the identity session-plane routes,
  and the BFF-specific surfaces are EXCLUDED, the exclusion classes
  enumerated as the generated table's own documented derivation) is
  deterministic + tested (the parity contract test — D-11); the dispatch:
  **the same handlers** — the public middleware rewrites the request path
  to its `/api/v1/...` original + sets the synthetic identity (D-08), the
  PermissionsGuard enforces the route's permission against the key's
  scope set, and the ordinary controller stack serves the call (no
  parallel handlers, no re-implementation; the idempotency + the envelope
  + the error model all ride the standing planes).
- **D-10 THE RATE LIMITS (T-05):** the per-key sliding window — the
  `api_usage_counters` ledger (the per-key per-window counters persisted
  for the usage surfaces + the report contract) + the enforcement
  **before controller logic** (the public guard's own step, after the
  key resolution): the window tiers **plan-tiered per the key's tier
  column** (STARTER/BUSINESS/ENTERPRISE; the tier defaults derived from
  the tenant's plan at issuance — the exact numeric windows are
  settings-plane product data declared in the 0156 slot's own dated note
  and carried in the settings schema, never scattered literals) · the
  429 typed envelope (`API_KEY_RATE_LIMITED` with the Retry-After header
  + the window reset semantics) · the counters reflect the calls (the
  usage view reads them verbatim — the DATA-SLOT law); **the IP
  allowlist** (`api_ip_allowlists`): per-key exact-IP entries (the empty
  list = allow-all; a non-empty list = the source IP must match exactly —
  CIDR parsing deliberately NOT shipped, the exact-match law recorded) ·
  the disallowed source refused typed `API_KEY_IP_NOT_ALLOWED`.
- **D-11 THE OPENAPI GENERATION (T-07):** the OpenAPI 3.1 document is
  **generated from the same registry walk** (D-09's public mirror table +
  the zod wire schemas' precision patterns from
  `packages/contracts/src/wire.ts`) — never hand-written; **served at
  `/api/public/v1/openapi.json`** (a pre-auth read-only route in the
  public plane) + published with the docs (the artifact committed at the
  docs wave); **the parity contract test** (the spec's paths ↔ the public
  mirror table ↔ the ROUTE_PERMISSIONS derivation — any route or schema
  drift fails the build; the generated artifact and the served document
  must agree).
- **D-12 THE WEBHOOK ENGINE (T-08):** **OUTBOUND** (the naming collision
  disclosed: the standing `webhook.controller.ts` is the PHASE-014 INBOUND
  billing surface — untouched, a different plane); the event sources: the
  052 event bus consumer (the eight `workflow.*` topics — the first feed)
  + the CDC emitters (D-13); `webhook_endpoints` (the tenant, the URL
  (https CHECK), the subscribed event types, the **sealed secret** (the
  AES-GCM sealed-credential pattern — the communication providers'
  state-only display precedent; shown once at creation/rotation), the
  ACTIVE/DISABLED ladder with the auto-disable state + the typed reason,
  the per-endpoint quota) · the HMAC-SHA256 signature (the
  `X-ERP-Signature` + `X-ERP-Timestamp` headers over
  `timestamp + "." + rawBody`); the delivery worker (the retry ladder:
  the exponential backoff base × 2^attempt, the attempt cap EIGHT, the
  auto-disable at the cap; the worker transport = the pg-boss queue (the
  JobsService's own retry/dead-letter budget) + the standby sweep — the
  candidate TENTH standing isolate); `webhook_deliveries` (the append-only
  ledger: the payload, the attempts, the `next_retry`, the outcome, the
  HTTP status, the response digest, the per-endpoint monotonic `seq`); the
  manual resend (the console's own act, under
  `platform.api.webhooks.manage`).
- **D-13 THE CDC STREAMS (T-09):** the change events per entity (the
  whitelist pinned at the wave: sales invoices · payments · partners —
  the iPaaS recipe set's own three, the doc §2.11's letter) emitted at
  the write seams (the application-layer emitters at the modules' own
  posting/issuance seams — never DB triggers, the audited-adapter law);
  the per-endpoint monotonic sequence number assigned at the delivery
  row's creation (the seq + 1 law with the concurrency floor); the
  cursor replay endpoint `GET /api/public/v1/streams/:entity?cursor=N`
  (the delivery ledger's own read — the events after the cursor, in seq
  order, no gaps and no duplicates on the seeded fixture sequence — the
  acceptance #8 arm); **event-carried state export ONLY** — never
  bidirectional sync (the doc's own boundary).
- **D-14 THE BI FEEDS (T-10):** the read-only feed surface
  `/api/public/v1/bi/*` over the whitelisted entities (the whitelist
  pinned at the wave against the reporting registry's own read surfaces
  — partners · items · invoices · journal lines to start); the
  **OData-subset + CSV** dual face (the `$filter`/`$select`/`$orderby`/
  `$top`/`$skip` subset honestly documented as a subset — never a
  full OData conformance claim; `$format=csv` the extract face); the
  separate scoped keys (the `bi.read` scope class on the key — a
  dedicated scope shape for the feed surface, recorded in the
  AUTHENTICATION doc at the docs wave); **no write verbs** (GET only —
  the acceptance #7 arm).
- **D-15 THE WEB PLANE (T-11):** the two screens ride the 054 board
  conventions (the DATA-SLOT shape — the engines' figures verbatim, zero
  client-side recomputation; the flag/permission gating on the W-82 keys;
  the bilingual view read; the NAV registry + the ⌘K palette + the
  FALLBACK_CRUMBS + the RTL verification): `/settings/api-keys` (the
  issue dialog with the show-once reveal, the rotation, the revocation,
  the scope picker, the allowlist editor, the usage panel) ·
  `/settings/webhooks` (the endpoints board + the delivery console: the
  per-endpoint history, the payload viewer, the manual resend, the
  secret rotation, the auto-disable states) — AR/EN parity by both
  counts; the NAV registry gains the two settings-plane rows (order
  after `settings.workflows`'s own plane).
- **D-16 THE REPORTS:** +2 contracts — `platform.api-usage` (the
  `api_usage_counters`' own reads: the per-key windows, the tier
  consumption) + `platform.webhook-deliveries` (the delivery ledger's own
  reads: the per-endpoint outcomes, the retry aging, the disable events)
  — the registry **141 → 143, ALL PIN SITES TOGETHER** (the registry
  entry + REPORT_CATALOG + the `platform` category's existing folder);
  the DataSourceModule gains its dated member (`api_platform` — the
  module's own reads, the DATA-SLOT law).
- **D-17 THE RECIPES (T-12):** the iPaaS recipe docs (Zapier · Make ·
  n8n — the three flows the doc names: invoice-created · payment-received
  · partner-updated) with **tested example flows** (the specs assert each
  recipe's steps against the fake delivery harness — the recipe is a
  documented, TESTED sequence, never prose-only); the CRM integration
  recipe pattern (the documented API recipe for external CRM sync over
  partners/leads/invoices riding the public API — recipes + scopes,
  never a per-vendor adapter, the doc's own boundary).
- **D-18 THE HONEST DISCIPLINE CARRIED (the 053/054 laws, binding):** the
  su-client visibility law · the lazy-params law for seeding loops · the
  foreground-run law (never trust a detached battery run) · the DB-CLOCK
  law · the typecheck-cache law (§0a's own catch this session) · the
  reaping law (the resumable-slices mode when an invocation ceiling
  bites — §0a's own catch) · **the EDI placeholder-port law** (the
  AS2/SFTP transports ship as placeholder ports until a partner's
  verified credentials exist — NO fabricated endpoints, the doc §2's own
  CR-46 note).

## 1a. THE OWNER'S LAUNCH DISPATCH (2026-12-05 — the phase LAUNCHED; the authorization recorded)

The owner's dispatch (this session, verbatim in substance): «قم الآن
بالتحقق من أن المرحلة PHASE-054 تم إنجازها بدون أي أخطاء أو فجوات ثم ابدأ
تنفيذ المرحلة PHASE-055، وعند الانتهاء من أي خطوة ادفعها إلى المستودع» —
the verification clause executed at §0a/§0b (PHASE-054 verified without
errors and without gaps: the closure verified at the tag, the tree
reconciled ZERO-DIFF, the standing battery green at the delivered head, the
ten criteria read closed against the delivered artifacts and their evidence
envelopes); the launch clause opens the implementation waves W-82…W-96 on
the base `b889627` with the standing orders carried verbatim (§0b). **This
is a launch authorization, NEVER production approval — تسليم لا قبول.**
The plan's design decisions D-01…D-18 are the plan's own settled readings
of the canon phase doc + the delivered tree (the 053/054 pattern: the plan
as it stood, launched; any amendment only by the owner's dated dispatch).

## 2. Migration inventory (the honest slots — journal ends at `0155`, idx 154; the fingerprint declared by design)

| Slot | File | The delivery |
|---|---|---|
| 0156 | `0156_api_keys.sql` | `api_keys` + `api_ip_allowlists` + `api_usage_counters` (+ the INV-040 shape floors: the key_hash hex CHECK · the status ladder CHECKs · the rotation pair columns · the last_used/revoked audit columns · the tier column; the allowlist exact-IP shape; the counters' window shape) |
| 0157 | `0157_webhooks.sql` | `webhook_endpoints` + `webhook_deliveries` (+ the https CHECK · the sealed-secret columns (the sealed envelope's ciphertext + iv + tag) · the ACTIVE/DISABLED ladder + the auto-disable reason · the attempt/next_retry/outcome shape · the per-endpoint `seq` + the monotonic floor · the event-type + entity columns for the CDC reads) |
| 0158 | `0158_api_platform_grants.sql` | **THE DATA-ONLY GRANTS BLOCK** (the 0152 §5 pattern): the SEVEN `platform.api.*` permission keys + the FOUR feature flags (business+enterprise; the public flag ON for the enterprise row per the doc's letter, the other three at the declared neutral zero; STARTER NONE) + the role-grant split's own dated note |

The fingerprint at W-82's close: **the chain 155 → 158 · the catalog 400 →
405 · the RLS registry 396 → 401 · the drift 394 → 401 (the +7 keys, D-03's
count — zero-drift from the first increment, both sides together) · the
flags +4 · ROUTE_PERMISSIONS 1,383 unchanged (keys-seed-first — the
session-plane routes land with the service waves W-83/W-84/W-88)** — every
slot in the journal + the Drizzle mirror + `migrations.ts/spec` + the
A-suite, the chain from zero re-proven TWICE at the wave's exit.

## 3. Task waves (the canon T-01…T-14 + the plan's own spine; the wave numbering — the 054 succession W-67…W-81 → **W-82…W-96**)

### W-0 — The master plan wave (T-00, orchestrator) — THIS WAVE
The plan (this document) + the §1a dispatch record + the plan evidence
envelope `audit-evidence/phase055-plan/` (the §0a battery logs). Exit: the
plan pushed at its own commit under the standing order.

### W-82 — The foundation (T-01 + T-02, orchestrator)
The THREE migrations 0156–0158 + every mirror (the chain 155 → 158, the
catalog 400 → 405, the RLS registry 396 → 401, the drift 394 → 401 both
sides together, the four flags per D-04's letter, the A-suite extension
over every new table, the closed-catalog registration). Exit: acceptance
#1's migration arms green (the chain from zero TWICE + the mirrors + the
RLS matrix substrate standing).

### W-83 — The key lifecycle (T-03, orchestrator)
The creation (the show-once raw + the SHA-256 at rest — INV-040's first
floor) + the rotation pair law + the revocation + the last_used throttled
tracking + the expiry. Exit: the lifecycle spec green (the INV-040
hashed-only arms: the raw never persisted, the grep + the integration
proof's first cut).

### W-84 — The scope model + the public auth guard (T-04, orchestrator)
The scope picker (the issuing principal's own set — the privilege floor) +
  the guard (the key resolution → the synthetic key-principal on the
SessionContext shape → the tenant GUC path) + the scope enforcement (the
typed `API_KEY_SCOPE_REQUIRED` refusal with the missing scope named) +
the session-plane key-management routes (the ROUTE_PERMISSIONS rows
landing with their service). Exit: acceptance #2's scope arms green (the
narrow-scope key refused on the out-of-scope route).

### W-85 — The rate limits + the IP allowlists (T-05, orchestrator)
The sliding-window counters (the plan-tiered windows as settings-plane
product data) + the 429 typed envelope with the Retry-After semantics +
the allowlist exact-IP enforcement (the empty = allow-all law) + the
usage-counter persistence (the DATA-SLOT source for the console + the
report). Exit: acceptance #3 green (the tier-exceeding key's 429s + the
counters reflecting the calls + the disallowed source refused).

### W-86 — The public API surface (T-06, orchestrator)
The generated public mirror table (the ROUTE_PERMISSIONS walk with the
documented eligibility filter) + the dispatch middleware (the URL rewrite
+ the synthetic identity — the same handlers) + the public plane's route
registration (the pre-auth set: the openapi.json route + the streams +
the bi feeds ride their own waves). Exit: the surface arms green (the
same-handler proof + the cross-tenant attack refused at the RLS floor).

### W-87 — The OpenAPI 3.1 generation (T-07, orchestrator)
The generator (the registry walk + the wire schemas' precision patterns)
+ the served document (`/api/public/v1/openapi.json`, pre-auth read-only)
+ the parity contract test (the spec ↔ the public mirror table ↔ the
registry derivation — any drift fails). Exit: acceptance #4 green (the
generated document served + the parity test's drift-refusal arms).

### W-88 — The webhook engine (T-08, orchestrator)
The 052 bus consumer (the eight workflow topics) + the CDC emitters at the
write seams (the invoice/payment/partner whitelist) + the subscription
matching + the HMAC-SHA256 signing + the delivery worker (the backoff
ladder, the attempt cap EIGHT, the auto-disable) + the deliveries ledger +
the session-plane webhook-management routes. Exit: acceptance #5's engine
arms green (the seeded invoice event delivered with a valid HMAC; the
failing endpoint retried with backoff + auto-disabled at the cap — the
fake delivery harness).

### W-89 — The CDC change streams (T-09, orchestrator)
The per-endpoint monotonic seq + the cursor replay endpoint (the
`/api/public/v1/streams/:entity?cursor=N` read) + the no-gaps/no-duplicates
proof on the seeded fixture sequence. Exit: acceptance #8 green.

### W-90 — The BI feeds (T-10, orchestrator)
The read-only OData-subset + CSV dual face over the whitelisted entities +
the `bi.read` scoped-key class + the no-write-verbs floor (GET only).
Exit: acceptance #7 green (the Power BI-style client served with a scoped
key; the write verbs absent).

### W-91 — The web plane (T-11, orchestrator)
The D-15 screens: `/settings/api-keys` + `/settings/webhooks` + the
delivery console (the per-endpoint history, the payload viewer, the manual
resend, the secret rotation) — the NAV registry + the ⌘K palette + the
FALLBACK_CRUMBS + the AR/EN parity by both counts + the RTL verification.
Exit: acceptance #6 green (the console renders + the rotation + the
parity).

### W-92 — The iPaaS + CRM recipes (T-12, orchestrator)
The three iPaaS recipe docs (Zapier · Make · n8n — the invoice-created ·
payment-received · partner-updated flows) with the tested example flows
(the specs assert each recipe against the fake delivery harness) + the CRM
recipe pattern doc. Exit: the recipe arms green.

### W-93 — The reports + the proof pack (orchestrator)
The TWO report contracts (`platform.api-usage` · `platform.webhook-deliveries`
— the registry 141 → 143, ALL PIN SITES TOGETHER) + the INV-040 attack pack
(the cross-tenant key attack + the raw-key-never-persisted grep + the
integration proof) + the RLS matrix A1–A10 over the FIVE new tables + the
cross-phase gate pack (the scope enforcement + the rate-limit + the
HMAC/retry/auto-disable + the CDC replay proofs re-run together). Exit:
the proof arms green.

### W-94 — The docs (T-13, orchestrator)
The canon docs: OPENAPI_STRATEGY (the generation pipeline as delivered) ·
API_VERSIONING (the v1 policy + the deprecation rules) · AUTHENTICATION
(the key auth + the scope model + the show-once law) · ERROR_MODEL (the
public error envelope's typed additions) · the INV-040 canon row in
ACCOUNTING_INVARIANTS (the ID_LEDGER's reserved wording, لا كتابة خارجها)
· ENTITY_CATALOG + REPORT_CATALOG + FEATURE_CATALOG + NAVIGATION_MODEL +
the COMPLETENESS_REGISTER's CR-25 row. Exit: docs:validate green at the
extended intake; the canon rows binding.

### W-95 — The full local gates (T-14, orchestrator)
The full battery + the full DB sweep at the final head (the standing
roster + this phase's additions; the pre-isolation mandate honored — the
NINE standing isolates + the candidate TENTH from W-88 standalone FIRST)
+ every discipline gate recorded in the evidence envelope. Exit: the
gates green at the final head.

### W-96 — Docs + closure (the completion, orchestrator)
**THE ID_LEDGER FLIP (implemented INV 39 · G 72 · BR 108 unchanged on the
G/BR axes — the INV axis 39 → 40; the probe (7) does NOT move — D-05's
own ruling)** + the completion report `reports/PHASE-055-COMPLETION.md`
(the cumulative wave ledger with every commit + the ten criteria CLOSED
+ the open-items log transferred explicitly) + **THE TRIPLE FLIP** (the
IMPLEMENTATION_STATUS row → COMPLETE · the phase doc header → COMPLETE ·
NEXT_ACTION → PHASE-056 with its prerequisites) + the archive
`ERP_PLATFORM_PHASE055.zip` (OA-07 — FLAT, the commit-hash first,
additive-only, every member byte-verified, excluding every standing zip —
the TWENTY-ONE verified untouched) + the tag `phase/055`. Exit:
acceptance #10 (the closure).

## 4. Test matrix (the permanent suites; the pre-isolation mandate carried)

- **The standing isolate set (the NINE + the candidate TENTH from W-88)**
  standalone BEFORE any heavy envelope in every DB wave — the pre-isolation
  mandate.
- **The new `__db__/api_platform/` family:** the key lifecycle spec (the
  INV-040 hashed-only arms + the rotation pair + the revocation + the
  expiry + the last_used throttle) · the scope model spec (the privilege
  floor + the narrow-scope refusal) · the rate-limit spec (the sliding
  window + the 429 + the counters + the allowlist) · the public-surface
  spec (the same-handler proof + the cross-tenant attack + the parity)
  · the webhook engine spec (the HMAC + the backoff ladder + the
  auto-disable + the concurrency seq floor) · the CDC replay spec (the
  no-gaps/no-duplicates fixture) · the BI feeds spec (the OData subset
  + the CSV + the no-write floor) · the RLS matrix spec (A1–A10 over the
  FIVE tables).
- **The unit ledger:** the additions counted per workspace (the guard's
  pure functions + the generator + the signer's unit arms), the
  arithmetic EXACT at every wave's battery.
- **The web specs:** the two settings boards (the listing verbatim · the
  AR parity · the typed refusals with payload · the engine-figure
  verbatim arms).

## 5. Gate list (the exit bar — same as 043–054, no relaxations) + THE ARCHIVE FORM

typecheck 8/8 · lint 8/8 · depcruise clean · docs:validate · id-ledger 0
errors + the self-test all-probes OK · ROUTE_PERMISSIONS + SESSION_ROUTES ·
permissions drift (both sides equal) · i18n AR/EN parity BY BOTH COUNTS +
mobile + tokens + derivations · manifests · capabilities · the shells ·
the boundary tests · history-secrets (the NINE anchors walked) · check:rls
at the new catalog count · the migration chain from zero TWICE · the FULL
DB suite (the standing roster + this phase's additions, every wave's
affected folders re-run per the scope-label law + the full envelope at the
closure) · the unit battery 8/8 standing. **The archive form (OA-07):**
FLAT (zero directory entries), the commit-hash file FIRST (the closure
head's hash as the first entry), additive-only, every member
byte-verified against the git blob at the closure head, EXCLUDING every
standing platform zip (أرشفة الأرشيف ممنوعة — the TWENTY-ONE standing
zips 034_FINAL…054 verified untouched 21/21).

## 6. Governance red lines (carried, unchanged — the 049–054 set + the reservations law)

1. The remote is the single source of truth; every wave verifies local =
   remote at its §0a before the first line.
2. The reservations law — «لا كتابة خارجها»: **INV-040 is the 055 canon**
   (the ID_LEDGER's reserved wording); NO G reservation, NO BR identifier
   this phase; no writes outside the reserved slots.
3. Every completed step pushed at its own commit (the standing order);
   the tag `phase/055` — DELIVERY, never acceptance — at the archive step.
4. The honesty floor: the raw key never persisted and never logged
   (INV-040 — D-05); the scopes mirror the matrix verbatim; the webhook
   secrets sealed at rest; the AS2/SFTP transports stay placeholder ports
   until verified credentials exist (NO fabricated endpoints — the EDI
   rule); nothing ships a rate or a limit the tree does not declare as
   product data.
5. The additive-only law: migrations strictly increasing, the evidence
   archive additive-only, no history rewrites ever.
6. (…the 049–054 red-line set carried verbatim: the two-headed protocol ·
   the scope-label law · the ceiling law · the F1 literal-truth law ·
   the typecheck-cache law · the reaping law — every wave's own §0a
   carries the full set.)

## 7. Open inputs for the owner (NONE — the plan launched on the canon; the settled readings recorded at §1a)

The 053/054 pattern's open inputs are NOT repeated: the owner's dispatch
launched the phase directly on the canon phase doc + this plan's settled
readings (D-01…D-18). Any amendment is the owner's dated dispatch, recorded
at the claim site; until then the plan binds as written.

---

W-0 DELIVERED with this plan — the launch recorded, the base verified, the
waves W-82…W-96 open. NEXT: W-82 — the foundation. NOT production approval —
تسليم لا قبول.
