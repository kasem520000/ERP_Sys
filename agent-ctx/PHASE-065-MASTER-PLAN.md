# PHASE-065 Master Plan — Growth Platform & Customer Success (منصة النمو ونجاح العملاء)

Owner: orchestrator (main agent). Phase doc: `docs/implementation/phases/PHASE-065.md`
(T-01…T-15 are the canon task spine; this plan keeps those numbers, adds T-00 the
master plan — the W-247/W-208 precedent; NO plan-own task waves this time: the
canon task list covers the full §2 scope, disclosed below at D-00).

Register: CR-35 · Wave 4 — the SIXTH and FINAL Wave-4 pillar
(COMPLETENESS_ROADMAP §6.3/§6.5 + COMPLETENESS_REGISTER CR-35: referral program,
partner/reseller program with margin management (leveraging white-label), in-app
messaging campaigns, product usage analytics + feature-adoption tracking, customer
health scores, MRR/ARR/churn revenue dashboard, trust center, legal document library
(Terms/DPA/SLA/AUP), feature-request voting, public changelog, self-serve
trial→paid conversion — DF-36…DF-50, TB-26…TB-30, UX-02 public completion). **With
this phase the Blueprint v3.0 program closes: PHASE-035…065, 31 phases, 4 waves
(CR-38 Stage-15 «differentiated» gate).**

Authority chain: PHASE-065.md → [CR-35](../docs/planning/COMPLETENESS_REGISTER.md)
+ [ID_LEDGER §2](../docs/planning/ID_LEDGER.md) (the 065 row: **none claimed — no
G, no INV, no BR this phase**; growth math is billing arithmetic on the existing
subscription engine, reconciled rather than re-posted) → the delivered baseline
(PHASE-062 the white-label theming + changelog_entries + the notification
substrate + the guidance planes · PHASE-059 the sandbox plane + the platform
console + the status/support/KB public surfaces + the billing data plane ·
CR-04's shipped /checkout — extended, never re-implemented · PHASE-057 the
dashboard framework the growth contracts render through) →
IMPLEMENTATION_PROTOCOL.md (the gates law, the honesty rules).

## 0a. THE LOCAL = REMOTE VERIFICATION (the standing law — this session's FIRST act, before the first line)

- **The remote = the single source of truth** (`git ls-remote origin`):
  `refs/heads/main` = `98e75baf…` AND `refs/tags/phase/064` = `98e75baf…` —
  the closure archive head pushed, the tag on the remote, the local clone at
  the same `98e75baf`, the tree clean (the one porcelain line = this wave's
  own evidence file). **VERDICT: PHASE-064 delivered without errors and
  without gaps — the phase opens on the delivered head `98e75baf`.**
- **The archive verified on disk:** `ERP_PLATFORM_PHASE064.zip` present,
  42,807,749 bytes — 9,263 members, COMMIT_HASH = `bc1021e9…` (the closure
  head, verified), spot-checked members byte-identical against the git blobs
  at `bc1021e9`, zero directory entries, zero nested zips (the OA-07 FLAT
  law), the THIRTY-FIRST standing zip (أرشفة الأرشيف ممنوعة).
- **The wave ledger verified:** W-247…W-266 = the master plan `caa75535` →
  the foundation `ecae17cf` → … → the full gates `b83b4757` → the closure
  `bc1021e9` → the archive + tag `98e75baf`; the ten acceptance criteria ALL
  CLOSED in `reports/PHASE-064-COMPLETION.md`; the triple flip verified on
  both planes (NEXT_ACTION → PHASE-065 · CURRENT_STATE · CHANGELOG ·
  IMPLEMENTATION_STATUS row 779 → COMPLETE); the evidence envelopes
  `phase064-plan/` + `phase064-w263/` + `phase064-w264/` + `phase064-w265/` +
  `phase064-w266/` present.
- **The standing fast gates re-run THIS session at the delivered head**
  (every line the live output, logged in
  `audit-evidence/phase065-plan/verification-064-closure.log`):
  docs:validate **35/35** · id-ledger **0 errors** (implemented **G 79 ·
  INV 45 · BR 108**; reservations 8 phases / 0 ids) · permissions-drift
  **477 = 477** · i18n-parity **11,397 = 11,397** no empty values ·
  mobile-i18n **371 = 371**.
- **THE FRESH-CONTAINER BOOT PROTOCOL (the standing recalls, honored):**
  the container is stable this session; `export PATH=$HOME/.local/bin:$PATH`
  (corepack at the packageManager pin pnpm@9.15.9 — verified 9.15.9 / node
  v24.23.0) · `node_modules` already installed · the Playwright
  chromium-headless-shell checked before any web battery window · **THE
  MEMORY LAW (the W-170/W-224/W-226 class, re-pinned): every
  typecheck/lint/battery window rides `--concurrency=1` + the heap ceiling
  2560 (`NODE_OPTIONS=--max-old-space-size=2560`) + the preview STOPPED for
  the window** (the 2-CPU/3.9-GiB container class OOM-kills the parallel run
  with the dev-server live) · the vitest filter without `--` · the
  foreground-only battery runs, sequential per-package when the parallel
  turbo run crashes the worker IPC (the reaping law) · **the
  parsed-summary verdict law: every DB-suite invocation derives its verdict
  from the PARSED SUMMARY, never the process exit code** (the `EXIT=0
  VERDICT=RED` pathology is standing — the run-part.sh v2 pattern) · **the
  depcruise no-circular gate is a CLOSURE gate** (every full-AppModule
  window re-runs it; the fix moves responsibility DOWN, never a
  `forwardRef` patch) · the F1 underscore law re-pinned (every feature key
  `^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,2}$` — hyphens NEVER).

## 0b. The honest inventory (bound at implementation start)

The phase doc §4's numbers are the authoring-time claims (the "~0140+"
migration guess and "~9 tables" predate the 044–064 waves' slot consumption —
the same re-coordination class the 063 plan's D-14 and the 064 plan's §0b
disclosed); the honest bind (every count below is what the waves deliver):

- **Migrations — FOUR slots, the chain 235 → 239 (D-01):**
  `0236_growth_channel.sql` (the FIVE channel tables: referral_codes ·
  reward_credits [tenant-scoped] · partner_accounts · partner_tenant_links ·
  partner_commission_statements [platform-scoped]) + `0237_growth_telemetry.sql`
  (the FOUR telemetry tables: growth_settings · usage_events [tenant-scoped] ·
  customer_health_scores · announcement_campaigns [platform-scoped]) +
  `0238_growth_feedback.sql` (the TWO public feedback tables:
  feature_requests · feature_request_votes [platform-scoped + public definer
  projections]) + `0239_growth_grants.sql` (the data-only grants block — the
  0215/0228/0231/0234 precedent: the SIX permission keys + the TWO feature
  flags + the platform_admin template grants + the plans array_cat, both
  sides together, zero-drift from the first increment; **the grants ALWAYS
  last — keys-seed-first, zero routes before the service waves**).
- **Tables — ELEVEN new (the catalog 493 → 504; D-02):** the nine canon
  tables + TWO honest additions the acceptance criteria force: (1)
  `partner_tenant_links` (the attribution + RECORDED-CONSENT link —
  acceptance #3's own letter "no tenant data access without recorded
  consent" cannot ride a bare uuid[] column; the link row carries
  consent_granted_at/by/scope); (2) `growth_settings` (the ONE row per
  tenant telemetry opt-out floor — the ai_settings precedent's exact shape;
  §2 item 3's own "tenant opt-out" letter). Every table SQL + Drizzle mirror
  (schema.ts) + an ENTITY_CATALOG row (CR-36 a) + the RLS grants + the
  isolation-suite extension at the 504 head (CR-36 e: the tenant-scoped
  four into TENANT_TABLES_REGISTRY 462 → 466; the platform-scoped seven
  into the platform-isolation suite + the partner/public attack rows the
  acceptance #1 demands).
- **Permissions — SIX keys (the drift 477 → 483, zero-drift from the first
  increment, seed = matrix = catalog, both sides together; D-05):**
  `growth.referrals.manage` · `growth.partners.manage` ·
  `growth.campaigns.manage` · `growth.analytics.view` ·
  `growth.feedback.moderate` · `platform.trust.manage` — ALL platform-plane
  operator keys (the phase doc §4's own letter) seeded under the
  **platform_admin role template** (the matrix §3.10 law — platform staff
  hold `platform.*`-shaped keys and growth.* is the growth family's
  platform namespace; the 060 portal precedent's exact grant shape);
  **OWNER/tenant templates get NONE** (the tenant-plane surfaces — tips,
  changelog, voting, trust pages, the referral card — need NO new tenant
  keys, the phase doc §4's own letter). `PERMISSION_SEED_MIGRATIONS`
  appends `0239` in the SAME increment + AUTHORIZATION_MATRIX §3.41.
- **Feature flags — TWO (D-06):** `growth.referrals` · `growth.tips` — BOTH
  underscore-segment keys (the F1/0232 law re-pinned), BOTH granted to ALL
  THREE plans (STARTER + BUSINESS + ENTERPRISE — the phase doc §4's own
  letter: "referrals and the voting board are public-plane features
  available to all plans unless the pricing table says otherwise"), the
  closed-catalog registration at feature-catalog.ts in the SAME increment.
  The operator-plane surfaces carry NO flags (the platform plane skips
  feature gating — the matrix §3.10 rule; the console nav rows carry the
  `platform.ops_console` entitlement key, the 059 dual-gate precedent).
- **i18n:** +~300 keys ×2 AR/EN (the band +240…+380: trust center ~45 ·
  legal library ~40 · voting board ~35 · public changelog ~12 · partner
  portal ~45 · the platform console boards ~55 · the referral card ~20 ·
  tips ~18 · the conversion wizard ~25 · nav rows ~6); parity equality
  re-run by BOTH counts at every web wave (CR-36 c). **Mobile 371
  UNCHANGED** (growth features are platform-plane/online — CR-36 g:
  explicitly N/A for the offline clients; in-app campaign delivery
  degrades to the next online session, the phase doc §4's own letter).
- **NAV — SIX items, NO new group (D-12):** the growth console rows ride
  the EXISTING `settings` group (the 059 platform-console precedent —
  parentGroup settings, the dual gates: the `platform.ops_console`
  entitlement key + the platform_admin permission key): platform.partners
  (the partners board) · platform.growth-campaigns (the campaigns console)
  · platform.growth-analytics (the dashboards) · platform.referrals (the
  referrals console) · platform.feedback (the moderation queue) ·
  platform.trust (the trust/legal/changelog content manage). The tenant
  surfaces mount on EXISTING pages (the referral card on /billing · tips on
  /dashboard · the campaigns in the notifications surface) — the
  one-owner-per-surface law; the partner portal + the public pages ride
  OUTSIDE the app shell (the /portal + (marketing) precedents — NO nav
  rows). NAV_ITEMS 203 → 209 · NAV_GROUPS 18 UNCHANGED · NAVIGATION_MODEL
  §1.23 + the ⌘K registry consumers updated.
- **Reports — FOUR contracts, the FIRST platform-plane (D-14):**
  `growth.revenue-overview` (MRR/ARR with the reconciliation tie) ·
  `growth.churn-cohorts` · `growth.feature-adoption` ·
  `growth.customer-health` — the registry 160 → 164, ALL PIN SITES
  TOGETHER (the W-263 pattern). The contract shape gains the explicit
  **plane marker** (`plane: "tenant" | "platform"`, default tenant — the
  phase doc §4's own letter "an explicit platform-plane marker"; boot
  validation extended in the same increment); the `growth` data-source
  module registers — **the window 63 → 65** (declared at the analytics
  wave, never silent). REPORT_CATALOG carries the plane column on the four
  rows + the §13 matrix rows.
- **ROUTE_PERMISSIONS:** 1,792 → the extended count at the service waves
  (~+30: the partner console family · the commission statements · the
  campaigns family · the analytics boards · the referrals console · the
  moderation queue · the trust content manage · the sandbox wizard · the
  tenant referral/tips reads; each landing wave carries its dated note in
  `route-permissions.ts`; the recount re-run at the docs wave — the W-225
  tsx-recount discipline). **PUBLIC_ROUTES 34 → 39 (+5, D-17):**
  `GET /api/v1/public/changelog` · `GET + POST /api/v1/public/feature-requests`
  · `POST /api/v1/public/feature-requests/:id/votes` · `POST
  /api/v1/partner/login` — every widening disclosed per row with the dated
  note; the trust center + the legal library are STATIC bilingual pages
  (no API rows); SESSION_ROUTES +1 (GET /api/v1/growth/tips — the session
  tips read, no permission key, disclosed).
- **The OA-06 EXPLAIN budgets:** the hot paths — usage_events (tenant_id,
  event_key, occurred_at DESC — the adoption folds) + BRIN created_at (the
  retention sweep) · customer_health_scores (tenant_id UNIQUE — the portal
  aggregate + the console read) · referral_codes (code UNIQUE — the
  registration lookup) + (tenant_id — the balance folds) ·
  reward_credits (tenant_id, applied_invoice_id) · announcement_campaigns
  (status, scheduled_at) · feature_requests (status, vote_count) + the
  definer-projection budgets — the budget rows in the migrations at the
  foundation wave, EXPLAIN-verified on the seeded corpus at the foundation
  DB spec.
- **NO goldens/INV/BR (D-21):** the 065 row claims NOTHING — growth math
  is billing arithmetic on the existing subscription engine, reconciled
  (the MRR tie) rather than re-posted; the id-ledger re-run at every wave
  stays 0 errors with the implemented head G 79 · INV 45 · BR 108
  UNCHANGED (لا كتابة خارجها — the neighbor phases' ids never written).
- **The battery / the DB suite:** the unit battery 3,867 → the extended
  count (the referral engine + the partner program + the scoring + the
  campaigns + the tips + the voting + the conversion wizard specs land
  with their waves); the DB sweep 6,482 GREEN → the extended counts at the
  gates wave (the 065 chunks — the foundation isolation · the referral loop
  · the partner consent teeth · the telemetry privacy · the health · the
  analytics reconciliation · the campaigns · the public surfaces — parts
  e16… in parts.json at the gates wave).

## 1. The settled readings (D-00…D-21)

- **D-00 THE CANON COVERAGE:** the canon T-01…T-15 covers the full §2 scope
  with NO plan-own task waves needed (the 064 R-15 class absent — the
  phase doc itself already carries the public-changelog and trust layers
  as canon items 6/7). The only re-orderings are technically forced and
  disclosed at their waves: T-07/T-08 (the contracts) land BEFORE T-09
  (campaigns) because the adoption dashboards consume the telemetry
  substrate T-05 builds — no, T-05 precedes T-07 by canon order already;
  the one real swap: T-06 (health) and T-05 (telemetry) keep canon order;
  T-13's trial nudges CONSUME T-09's campaign engine — canon order holds
  (T-09 at W-276 precedes T-13 at W-280). NO swaps. Disclosed: the canon
  numbering is executable as-is.
- **D-01 THE FOUR SLOTS:** 0236 the channel family (FIVE tables — one
  family, the grouped shape) · 0237 the telemetry family (FOUR tables) ·
  0238 the public feedback family (TWO tables) · 0239 the data-only
  grants block. The chain 235 → 239. The phase doc's "~0140+ at planning
  time" is the authoring-time guess — the honest bind is 0236–0239 on the
  235 chain (the 062/063/064 §0b precedent).
- **D-02 THE ELEVEN TABLES (the ~9 honest bind):** the nine canon +
  partner_tenant_links (the recorded-consent law — acceptance #3) +
  growth_settings (the tenant opt-out floor — §2 item 3). Catalog 493 →
  504. The TENANT/PLATFORM split (D-03) is the RLS law, not a style
  choice.
- **D-03 THE TENANT/PLATFORM SPLIT (RLS):** TENANT-SCOPED (the
  apply_tenant_policy macro + TENANT_TABLES_REGISTRY + the A1–A10
  isolation suite): `referral_codes` (the referrer tenant's own codes),
  `reward_credits` (the tenant's own ledger), `growth_settings` (the
  one-row-per-tenant opt-out), `usage_events` (the tenant's own scrubbed
  events — transparency by construction). PLATFORM-SCOPED (the 0193
  platform-scope precedent — `platform_scope_only` policies or
  platform_admin_write + the public definer projections):
  `partner_accounts`, `partner_tenant_links`,
  `partner_commission_statements`, `customer_health_scores`,
  `announcement_campaigns`, `feature_requests`, `feature_request_votes`.
  **NO existing table's RLS is ever widened** — the cross-tenant reads
  ride D-04's definer law.
- **D-04 THE PLATFORM-PLANE AGGREGATE LAW:** every cross-tenant aggregate
  (the MRR/ARR/churn/cohorts folds over subscription_invoices · the
  adoption folds over usage_events · the health inputs · the attributed
  revenue for commission statements · the partner-portal status reads)
  rides **SECURITY DEFINER functions** owned by the definer role,
  **guarded in-body by `erp.platform_scope_active()`** (the 0198/0199
  definer-projection precedent + the 0211 portal re-read class), granted
  to erp_app, read-only, every function's budget row in the migration
  (OA-06). NEVER a policy widening on a tenant table; never app-level
  tenant iteration for aggregates (the withTenantOnTx loop is for
  per-tenant acts like delivery, never for dashboards).
- **D-05 THE PERMISSION BIND:** SIX keys, ALL platform-plane → the
  platform_admin role template ONLY (matrix §3.10's platform-staff law);
  OWNER/ACCOUNTANT/SALES templates get NONE (disclosed — the tenant
  surfaces need no new keys per the phase doc §4). The drift 477 → 483
  zero-drift from the first increment (PERMISSION_SEED_MIGRATIONS append
  0239 + matrix §3.41 + the migration SQL together).
- **D-06 THE FLAGS:** `growth.referrals` + `growth.tips`, BOTH all-plans
  (STARTER included — the public-plane reading), closed-catalog
  registration in the same increment, underscore segments only. The
  operator-plane surfaces carry NO flags (the platform plane skips
  feature gating); the console nav rows carry the `platform.ops_console`
  entitlement key (the 059 dual-gate precedent).
- **D-07 THE CREDIT LEDGER LAW:** `reward_credits` is an append-only
  LEDGER (grant rows positive, application rows negative; the balance =
  SUM — never a mutated balance column, never a price-table mutation).
  The application rides the EXISTING billing seam: the
  createCheckoutSession hook applies the available balance to the new
  invoice through the existing payment-record path (paidVia
  'REWARD_CREDIT' + paidReference = the ledger row), the application
  event lands in `billing_events` (the existing append-only trail) +
  the negative ledger row with applied_invoice_id. The plans.priceAmount
  tables are NEVER touched (the phase doc §2 item 1's own letter).
- **D-08 THE ATTRIBUTION LAW:** the register DTO gains the OPTIONAL
  `referralCode` (the existing PUBLIC `POST /api/v1/platform/register` —
  registration.controller's zod schema); the attribution act: the code
  resolves (active, not maxed), ONE reward_credits grant row to the
  REFERRER tenant (source_referral_code + attributed_tenant_id = the new
  tenant), idempotent per signup (the registration's own transactional
  seal), the redemption_count incremented. The credit amount + currency:
  the platform's referral config (growth settings constant, PLACEHOLDER
  ⚠ per OQ-002's pricing reservation — disclosed, never a fabricated
  market rate).
- **D-09 THE PARTNER PLANE:** the partner portal rides the 060
  customer-portal precedent EXACTLY: the ONE public pre-session LOGIN
  (`POST /api/v1/partner/login` — the "{salt}.{secret}" credential shape
  + the per-IP limiter + the stateless session token) + the
  partner-session views at `api/v1/partner/*` resolving their OWN Bearer
  plane through a definer re-read (NEVER a staff session, NEVER
  PUBLIC_ROUTES, the staff route table unreachable). The partner's reads
  are CONSENT-GATED definer projections over platform aggregates ONLY:
  the attributed tenants' status (plan, lifecycle stage, health band) —
  **a partner without a recorded consent row sees NOTHING** (the
  isolation attack rows prove it — acceptance #1's partner-facing
  extension). No tenant business data ever crosses the partner plane.
- **D-10 THE WHITE-LABEL BIND:** the partner-branded login/chrome for
  attributed tenants applies THROUGH the 062 `tenant_branding` substrate
  (a partner override layer resolved at the branding read — where the
  tenant's plan allows, feature-gated `platform.theming.branding`; never
  a second theming engine, never a parallel login).
- **D-11 THE TELEMETRY PRIVACY LAW:** `usage_events` carries the closed
  vocabulary as a CHECK constraint (the initial set ~8 keys: module
  activity, report run, entity created/updated per the module dim, the
  feature-flag adoption arms) + dimension columns ONLY (module, locale,
  plan_key, entity_type, feature_key — all from closed sets) — **NO
  payload column at all** (structural: no free text, no record payloads,
  no user content — the payload-inspection test introspects the columns
  and proves the law). The throttle: per (tenant, event_key, dims
  digest) 15-minute window, in-memory (the rate-limiter Map class) — a
  high-write table never sees a write storm. The opt-out floor:
  growth_settings.telemetry_opt_out (DEFAULT false — telemetry on, the
  phase doc's own "tenant opt-out" letter; the trust center describes
  exactly what is collected) → the emit path drops BEFORE the write (a
  opted-out tenant produces ZERO rows — the negative test).
- **D-12 THE NAV BIND:** SIX console rows in the `settings` group (the
  059 platform-console precedent: parentGroup settings + the dual gates —
  permission the new growth.*/platform.trust.* keys + featureKey
  `platform.ops_console`); NAV_ITEMS 203 → 209, groups 18 UNCHANGED; the
  tenant surfaces mount on EXISTING pages (no items); the portal +
  public pages ride outside the app shell (no items).
- **D-13 THE HEALTH LAW:** the score computes from the three documented
  axes — login cadence (the tenant's audit_events login rows over 30/90d
  windows, read per-tenant via withTenantOnTx in the recompute job) +
  module breadth (distinct active modules from usage_events over 30d) +
  support signals (the platform support_tickets open count + the SLA
  breach flags) → score 0–100 + band HEALTHY/WATCH/AT_RISK + risk_flags
  text[] (closed vocabulary). ADVISORY ONLY — never an entitlement, never
  a billing input, never a suspension trigger (the phase doc §7's
  telemetry-privacy mitigation). Recompute: the platform sweep job (the
  059 sweep class) + the manual re-run act under growth.analytics.view.
- **D-14 THE CONTRACT PLANE MARKER:** defineReport gains
  `plane: "tenant" | "platform"` (default "tenant" — the 160 existing
  contracts unchanged; the four growth contracts declare "platform"),
  boot-validated; the run path executes in the platform scope
  (the @PlatformScope console route drives the engine with the
  operator's session permission set — the platform.quota-usage
  precedent's exemption class). REPORT_CATALOG rows carry the marker;
  the growth data-source module registers (MODULE_DATA_PHASE growth: 65,
  the window 63 → 65 declared at the analytics wave).
- **D-15 THE MRR RECONCILIATION:** growth.revenue-overview carries the
  reconciliation assertion (the block-on-fail `growth.mrr-tie` class):
  the dashboard's MRR fold ties to the subscription_invoices sum for the
  month EXACTLY (both computed inside the definer SQL — the DATA-SLOT
  law, zero parallel computation; the money never touches a JS float).
  The recorded reconciliation evidence is the acceptance #5 artifact.
- **D-16 THE CAMPAIGN LAW:** `announcement_campaigns` (kind
  ANNOUNCEMENT | TIP; segment jsonb {plans?, locales?, min_usage?,
  feature_keys?, tenant_kinds?}; bilingual title/body authored per
  locale). Delivery through the 062 substrate ONLY: InboxService (the
  in-app inbox) + the 041 outbox where the campaign says EMAIL — never a
  second notification engine. The delivery sweep: on activation, per
  matching tenant, through withTenantOnTx (a per-tenant act, not an
  aggregate); the delivery evidence rows ride the notifications
  substrate's own records. The tips engine: the FROZEN tips registry
  (~10 tips, bilingual, closed trigger conditions over the usage
  signals) evaluated at `GET /api/v1/growth/tips` (SESSION + the
  growth.tips flag, no permission key) — contextual one-line guidance,
  DISTINCT from the 062 help center (no registry overlap, the phase
  doc §2 item 5's own letter).
- **D-17 THE PUBLIC SURFACES LAW:** the trust center + the legal library
  are STATIC bilingual web pages (content as code/i18n — no API rows,
  no new public routes); the DATA-driven public surfaces ride definer
  projections (published-only, the kb_articles public_feed precedent):
  `GET /api/v1/public/changelog` (the platform-operations tenant's
  published changelog_entries — D-18) + the feature-requests trio
  (list/submit/vote) + `POST /api/v1/partner/login` — PUBLIC_ROUTES 34 →
  39, every row disclosed with the dated note; every input-accepting
  public route rate-limited + honeypotted (the 059 support-portal
  precedent); every read uniform-shaped (no existence oracles).
- **D-18 THE CHANGELOG BIND:** the public feed reuses the 062
  `changelog_entries` table (the phase doc §2 item 6's own letter): the
  platform-operations tenant's own rows (PLATFORM_TENANT_ID) exposed
  through a published-only definer projection. The AUTHORING plane the
  062 guidance service deferred ("rides PHASE-065's public-feed binding")
  lands as the platform console act (POST/PATCH platform changelog
  entries under `platform.trust.manage`) — writing the platform
  tenant's changelog_entries through the existing validation shapes.
- **D-19 THE VOTE LAW:** `feature_request_votes` dedupes by voter
  fingerprint (the SHA-256 of IP + UA + day — hashed at the edge, no raw
  PII stored), ONE vote per request per fingerprint (the unique index);
  the submit is public (rate-limited + honeypot + the bilingual title/
  body caps); the moderation queue (status transitions, spam hides)
  under `growth.feedback.moderate`; the public roadmap view = the
  status IN (PLANNED, IN_PROGRESS, SHIPPED) rows. The vote_count on
  feature_requests is a maintained aggregate (updated in the vote
  transaction, reconciled by the definer projection at read).
- **D-20 THE CONVERSION LAW:** the trial-expiry nudges ride the
  announcement engine (scheduled campaigns emitted by the daily pass at
  the trial's T-7/T-3/T-1/T+0 marks — the 041 outbox EMAIL + the in-app
  inbox, through the 062 substrate); the self-upgrade path EXTENDS the
  shipped `/checkout` (CR-04 — extended, never re-implemented: the
  checkout workspace's plan selection + the proration preview computed
  over periodStart/periodEnd + the existing change-plan API); the
  sandbox-to-paid migration wizard is a PLATFORM CONSOLE act over the
  0060 SANDBOX plane: the guided plan selection + the DRY-RUN
  verification (the pre-cutover checks: no demo data pending, quotas
  within the target plan, the entitlement diff preview) + the cutover
  (kind SANDBOX → STANDARD + the plan assignment + the entitlement
  re-materialization through the EXISTING provisioning seam — the
  lifecycle precedent, never a second provisioning path).
- **D-21 THE STANDING INVARIANTS (never touched):** the RLS monopoly (the
  eleven new tables + the registry + the A1–A10 teeth + the
  partner/public attack rows) · the posting-engine monopoly (growth math
  NEVER posts — the credit application rides the billing payment path,
  not the journal; the commission statements are statements, never
  postings — CR-29's deferred-payouts decision held) · INV-001…INV-045 +
  G-79 + BR-108 untouched (065 claims NO ids) · the money-decimals law
  (numeric(19,4) — every amount column) · the reversals-only undo law ·
  PUBLIC_ROUTES widening ONLY by D-17's five disclosed rows · the
  THIRTY-ONE standing zips never re-archived (أرشفة الأرشيف ممنوعة) ·
  the fiscal machinery untouched · the pricing tables (plans.priceAmount)
  never mutated (OQ-002 territory) · the neighbor phases' reserved
  scopes.

## 2. The wave ledger

Every wave lands at its own commit, pushed at its own completion (the
standing order «عند الانتهاء من أي خطوة ادفعها إلى المستودع»). The canon
task spine keeps the phase doc's numbers T-01…T-15; NO swaps (D-00).

| Wave | Task | Delivery |
|---|---|---|
| W-267 | T-00 | THIS MASTER PLAN (the plan-first protocol; the dispatch's first clause — the PHASE-064 closure verification — executed at §0a before this plan's first line; the evidence envelope `audit-evidence/phase065-plan/`) |
| W-268 | T-01 | THE FOUNDATION: migrations 0236/0237/0238 (the ELEVEN tables + the RLS blocks + the grants + the definer projections + the OA-06 EXPLAIN budget rows) + migration 0239 (the data-only grants: the SIX keys + the TWO flags + the platform_admin template grants + the plans array_cat, zero-drift) + `_journal.json` + the `infra/db/migrations.ts` manifest pin + the Drizzle mirrors (schema.ts) + ENTITY_CATALOG rows (493 → 504) + TENANT_TABLES_REGISTRY (462 → 466) + the platform-isolation extension (the seven platform tables) + the A1–A10 extension at the 504 head + feature-catalog registration + SUBSCRIPTION_AND_ENTITLEMENTS + AUTHORIZATION_MATRIX §3.41 + the drift CLI list extension + the id-ledger re-run (0 claims verified) + ROUTE_PERMISSIONS UNCHANGED (keys-seed-first) |
| W-269 | T-02 | THE REFERRAL ENGINE: the referral service (code generation/validation + the attribution act at the extended register DTO — D-08) + the reward_credits ledger service (the append-only grant/application rows + the balance folds + the billing seam application — D-07) + the tenant referral API (my code + my balance + my history under tenancy.subscription.manage) + the web seam (the referral card on /billing) + the unit + DB specs |
| W-270 | T-03 | THE PARTNER PROGRAM (api): the partner accounts service (CRUD + margin % + the attribution links + the CONSENT records — D-09's link law) + the commission statement computation (the attributed revenue folds through the definer aggregates + the margin % → the statement rows; statements, never payouts — CR-29 held) + the platform console API + the specs |
| W-271 | T-04 | THE PARTNER PORTAL (web + api): the public token login (the 060 portal precedent — D-09) + the partner-plane views (the attributed tenants' status + health bands — the consent-gated definer projections) + the white-label application (the 062 tenant_branding override — D-10) + the isolation attack specs (the partner-without-consent negative teeth) |
| W-272 | T-05 | THE TELEMETRY: growth_settings (the opt-out floor) + the usage_events emit service (the closed vocabulary + the throttle — D-11) + the emit points (the session interceptor deriving the module + the report.run arm at the reporting engine) + the payload-inspection DB spec + the opt-out negative test |
| W-273 | T-06 | THE HEALTH SCORING: the scoring service (the three axes — D-13) + the risk flags + the recompute sweep job + the manual re-run act + the customer_health_scores writer + the specs |
| W-274 | T-07 | THE REVENUE DASHBOARDS (api): the growth.revenue-overview + growth.churn-cohorts contracts (the MRR/ARR/churn/cohorts folds through the definer aggregates + the MRR reconciliation tie — D-15) + the plane marker in the contract shape (D-14: plane field + boot validation + the growth data-source module, the window 63 → 65) + REPORT_CATALOG rows + the platform console dashboard surfaces (web boards on the 057 framework) |
| W-275 | T-08 | THE ADOPTION DASHBOARDS: the growth.feature-adoption + growth.customer-health contracts (the adoption folds over usage_events + the health bands fold) + the web boards + the specs |
| W-276 | T-09 | THE CAMPAIGNS + TIPS: the announcement campaign service (the segment builder plan/usage/locale + the authoring API) + the delivery through InboxService + the 041 outbox (the 062 substrate — D-16) + the delivery sweep + the tips engine (the frozen tips registry + GET /growth/tips) + the web seams (the campaigns console board + the in-app surfacing + the tips one-liners) + the specs |
| W-277 | T-10 | THE TRUST CENTER (web): the public security-posture/sub-processor/badge pages (placeholder-honest — no unevidenced badge, the placeholders labeled planned) + the status-page link + the telemetry description (exactly what is collected — D-11's public mirror) + the owner sign-off gate on trust content (platform.trust.manage) + i18n |
| W-278 | T-11 | THE LEGAL LIBRARY + THE CHANGELOG FEED: the Terms/DPA/SLA/AUP bilingual public pages (UX-02 public completion) + the public changelog feed (the definer projection over the platform tenant's changelog_entries — D-18) + the platform authoring act + the public feed page + i18n |
| W-279 | T-12 | THE VOTING BOARD: the feature_requests + votes services (the public submit/list/vote with the fingerprint dedupe + rate limits + the honeypot — D-19) + the moderation queue (growth.feedback.moderate) + the public roadmap page + the web board + the specs |
| W-280 | T-13 | THE SELF-SERVE CONVERSION: the trial-expiry nudges (the scheduled campaigns at the T-7/T-3/T-1/T+0 marks through the announcement engine — D-20) + the self-upgrade path (the /checkout extension: the plan selection + the proration preview + the existing change-plan seam) + the sandbox-to-paid migration wizard (the dry-run verification + the cutover through the existing provisioning seam) + the specs |
| W-281 | T-14 | THE DOCS CANON: FEATURE_CATALOG (the growth module) · NAVIGATION_MODEL §1.23 + the count block (203 → 209) · SUBSCRIPTION_AND_ENTITLEMENTS (the reward credits + the partner margins + the plan gating) · RELEASE_STRATEGY (the Stage-15 gate row per CR-38) · OFFLINE_CAPABILITIES_MATRIX row #46 (CR-36 g N/A-recorded) · IMPLEMENTATION_STATUS (the 065 row IN_PROGRESS through the waves) · the ROUTE_PERMISSIONS tsx recount + the sync-surface assessment |
| W-282 | T-15 | THE FULL LOCAL GATES: the standing isolates standalone-first + the chain-from-zero ×2 at the 504 head (239) + the full DB sweep (the 065 chunks e16… appended + the A1–A10 re-proof incl. the eleven new tables + the partner/public attack teeth) + the battery + typecheck + lint (the heap-2560/`--concurrency=1`/preview-stopped shape disclosed) + every CLI incl. depcruise + the three boundary negatives + the evidence envelope `audit-evidence/phase065-w282/` |
| W-283 | closure | THE CLOSURE: the completion report (the referral-loop walkthrough + the partner-consent teeth output + the payload-inspection output + the MRR reconciliation output + the campaign-delivery proof + the trust/voting walkthrough + the conversion proofs) + **the Stage-15 gate review (CR-38) recorded in RELEASE_STRATEGY** + the triple flip (the phase doc header → COMPLETE · IMPLEMENTATION_STATUS → COMPLETE — **Blueprint v3.0 complete 31/31** · NEXT_ACTION → the program closure: the release-gate review + the post-program backlog) + the docs canon (CHANGELOG + CURRENT_STATE) + the closure gates re-run after the flips |
| W-284 | closure | THE ARCHIVE + THE TAG: `ERP_PLATFORM_PHASE065.zip` (OA-07 — FLAT, COMMIT_HASH FIRST, ZIP_DEFLATED per entry, additive-only, byte-verified, EXCLUDING every standing zip — أرشفة الأرشيف ممنوعة) + the tag `phase/065` — the FINAL program archive |

## 3. The acceptance criteria → the waves (the phase doc §6)

1. Migrations apply cleanly with journal/spec/catalog parity; the A1–A10
   RLS attack tests pass for every new table AND the partner-facing +
   public surfaces — a partner without recorded consent cannot read any
   tenant business data → W-268 (the registry + the spec chunks) + W-271
   (the consent teeth) → re-proven W-282.
2. Referral loop end-to-end: a code attributed to a new signup produces a
   reward credit, the credit applies to a subscription invoice through the
   existing billing engine (price tables untouched), the application
   logged → W-269 → re-proven W-282.
3. Partner program: margin % + attributed tenants compute a correct
   commission statement; the portal shows status/health only, consent
   gating verified → W-270 + W-271 → re-proven W-282.
4. Product analytics: usage_events emit only vocabulary events (the
   payload-inspection test); health scores compute from the seeded
   signals with risk flags → W-272 + W-273 → re-proven W-282.
5. Revenue visibility: the MRR/ARR dashboard reconciles line-by-line to
   the subscription invoices (recorded evidence); churn/cohort panels
   render for seeded cohorts → W-274 → re-proven W-282.
6. Campaigns: a plan × usage × locale segment delivers to exactly the
   targeted segment through the 062 substrate; a tip triggers on a usage
   signal → W-276 → re-proven W-282.
7. Trust & legal: no unevidenced badge; Terms/DPA/SLA/AUP bilingual; the
   public changelog feed mirrors the 062 table read-only; the voting
   board accepts a public vote with moderation → W-277 + W-278 + W-279.
8. Self-serve conversion: the trial nudge fires on schedule; the
   self-upgrade completes through the extended /checkout with correct
   proration; the sandbox wizard dry-runs before the seeded cutover →
   W-280.
9. All house gates green + the four platform-plane report contracts
   registered with catalog rows (CR-36) → W-268…W-281 per-wave gates +
   W-282 the full gates.
10. Completion report + IMPLEMENTATION_STATUS flip — **Blueprint v3.0
    complete (31/31)** + the Stage-15 gate review recorded + the archive
    `ERP_PLATFORM_PHASE065.zip` (OA-07) → W-283 + W-284.

## 4. The CR-36 gate mapping

| Gate | Wave |
|---|---|
| (a) SQL + Drizzle + ENTITY_CATALOG | W-268 (the four slots + the mirrors + the 11 rows) |
| (b) permissions zero-drift | W-268 (477 → 483, the CLI re-run green in the same increment) → re-anchored W-282 |
| (c) AR/EN parity | W-269…W-280 (the web waves; both counts green at every web wave) |
| (d) docs:validate | every docs wave's own run + the gates wave W-282 + the closure re-run W-283 |
| (e) RLS attack tests A1–A10 + the partner/public rows | W-268 (registry + specs) → re-proven at the 504 head W-282 |
| (f) feature-flag gating | W-268 (the two flags' catalog rows + the all-plans grants) + the waves' RequireFeature gates |
| (g) offline sync surface | the docs wave W-281 (the N/A row #46 — platform-plane/online, campaign delivery degrades to the next session) |
| The plane marker | W-274 (the contract shape + the four platform contracts + the window 63 → 65) |
| The MRR reconciliation | W-274 (the tie assertion + the recorded evidence) |
| OA-06 EXPLAIN budgets | W-268's migration rows + the foundation spec's EXPLAIN arms |
| OA-07 archive | W-284 (the byte-verified FLAT zip + the standing zips untouched) |
| The report registry | 160 → 164 (the four growth contracts; the window 63 → 65) |
| The id-ledger | 065 claims NOTHING — the re-run at every wave stays 0 errors with G 79 · INV 45 · BR 108 unchanged |

## 5. The gates law (every wave)

Every wave re-runs its own touched-family gates + the standing fast CLIs
(docs:validate · id-ledger · drift · i18n both counts) and pushes at its
own completion, its evidence envelope under `audit-evidence/phase065-w*/`;
the FULL battery (the standing isolates + the 065 candidates · the
chain-from-zero ×2 · the full DB sweep with the 065 chunks · the unit
battery · typecheck · lint · every CLI incl. depcruise + the three
boundary negatives + the partner/public isolation teeth) rides the gates
wave W-282. **The W-170 verdict law stands: parsed summaries never exit
codes** (the `EXIT=0 VERDICT=RED` pathology is standing); **the skip
floor stands** (nothing skipped without a disclosed reason); the heap
ceiling 2560 + `--concurrency=1` + the preview-stopped gates window (the
§0a memory law); the depcruise no-circular closure gate; every catch
disclosed at its wave and repaired + re-proven in the same increment
(the W-226 discipline).

## 6. The risks (the phase doc §7, the plan's own mitigations)

Partner visibility vs tenant isolation (the consent link table + the
definer projections + the attack rows as acceptance criteria — the
portal reads platform aggregates ONLY) · telemetry privacy (the closed
vocabulary + NO payload column + the opt-out floor + the trust-center
public description + the payload-inspection test) · public trust claims
(the placeholder-honest rule + the owner sign-off gate before
publication) · the platform-plane contract precedent (the explicit
marker + read-only definer aggregates + the audited access + the MRR
reconciliation tie) · self-serve edge cases (extending the shipped
checkout + the dry-run wizard + the reconciliation checks after every
seeded conversion) · the fresh-container class (the §0a recalls
honored).

## 7. The handoff

At program close (W-283): the growth loop (referrals → partners →
health → campaigns → conversion) instrumented end-to-end; the trust
center + the legal library become the owner's living public commitments
(an owner-owned update cadence — transferred explicitly); usage_events
is the single telemetry source any future roadmap decision cites; the
31 phase documents remain the authoritative record of what was
promised and what shipped. The transferred open items carried per the
064 completion report §6: the live-provider configuration (the owner's
own operational act) + the Tafqeet native-reviewer sign-off + the
JoFotara GATE's owner-driven live path + the hardware acks/TestFlight +
the hosted-load obligations + the SOC 2/ISO 27001 readiness-matrix
generator + the OQ-002 pricing decision (the PLACEHOLDER floors this
phase's referral config rides) · the optional DF-40/DF-42
marketing-website follow-ups (noted in the post-program backlog, never
committed). The standing recalls carry: the pnpm-on-PATH shim · the
chromium-headless-shell provisioning · the parsed-summary verdict
floor · the `--concurrency=1` + heap-2560 + preview-stopped gates
window. NOT production approval — تسليم لا قبول.

## 8. The fences (what 065 must NOT touch)

The phase doc's own out-of-scope law, extended by the standing
invariants: the app marketplace DF-38 (non-goal per the register — the
036 plugin substrate stands) · the built-in storefront DF-41 (the 056
connectors serve it) · the marketing websites DF-40/DF-42 (noted, not
committed) · partner payout execution (stays with the operator per
CR-29's deferred-payouts decision — commissions are STATEMENTS, never
payouts) · any change to plan pricing itself (OQ-002 territory — the
plans.priceAmount tables never mutated; the referral credit amounts are
the disclosed PLACEHOLDER config) · academy video production (UX-16
content — an owner decision) · a second notification engine (the
campaigns ride the 062 substrate + the 041 outbox ONLY) · a second
checkout (CR-04 — the self-upgrade EXTENDS the shipped flow) · a
second provisioning path (the sandbox cutover rides the existing
lifecycle/provisioning seam) · a second theming engine (the partner
branding rides tenant_branding) · surveillance drift (no payload
columns, no user content, the opt-out floor, the trust-center
description) · any AI-plane mutation (the 064 INV-045 guards stand —
the growth surfaces compose through them, never around them) · the
neighbor phases' reserved ids (065 writes NOTHING to the id-ledger)
· PUBLIC_ROUTES beyond D-17's five disclosed rows · the standing
invariants at D-21 · production approval (تسليم لا قبول).
