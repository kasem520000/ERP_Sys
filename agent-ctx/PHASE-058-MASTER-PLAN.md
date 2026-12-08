# PHASE-058 Master Plan — Enterprise Identity & Governance (الهوية المؤسسية والحوكمة)

Owner: orchestrator (main agent). Phase doc: `docs/implementation/phases/PHASE-058.md`
(T-01…T-16 are the canon task spine; this plan keeps those numbers and adds T-00).

Register: CR-28 · Wave 3 / Stage 14 — the SEVENTH phase of Stage 14 (Enterprise
Platform); the preceding phases closed as deliveries at their tags: 052 (CR-22,
Workflow) at `phase/052`, 053 (CR-23, Accounting Depth & Treasury) at `phase/053`,
054 (CR-24, Tax & Corporate Compliance) at `phase/054`, 055 (CR-25, Public API &
Webhooks) at `phase/055`, 056 (CR-26, Payments & Commerce Integrations) at
`phase/056`, 057 (CR-27, BI & Analytics) at `phase/057` (the closure head
`ec5c82fb`, the archive `ERP_PLATFORM_PHASE057.zip`, the archive/tag head
`9234012f`).

Authority chain: PHASE-058.md → [CR-28](../docs/planning/COMPLETENESS_REGISTER.md)
(the v3.1/CR-46 scope extension carried in §2 items 15–17 — L1-13/L1-17/L1-19)
→ the delivered baseline (the shipped auth stack — sessions + the 15-minute MFA
enrollment-bootstrap plane + TOTP + `identity.mfa.policy` (mode plan/custom +
required_roles) + the append-only `audit_events` ledger + the identity-isolation
substrate · the PHASE-041 communication hub (the ONE OutboundChannelPort, the
outbox, PreferencesService — the consent-suppression seam) · the PHASE-055
public-API token plane (the hashed-key-at-rest discipline the SCIM tokens reuse)
· the PHASE-052 workflow engine (the amount-branching the signing-authority
matrix binds into) · the PHASE-057 report snapshots + the registry 148 (the
signed-report surface + the two new contracts' shape) · the 054 BR-034
approval_policies (the per-doc-type ceilings the L1-13 matrix generalizes) ·
the web board conventions (NAV 156 · the ⌘K palette · FALLBACK_CRUMBS) · the
AR/EN i18n discipline (8,902 by both counts)) → the ID_LEDGER's 058 reservation
(**INV-042 ONLY** — G-75…G-76 stay PHASE-060's, لا كتابة خارجها) → this plan.

**Status: OPENED BY THE OWNER'S DISPATCH 2026-12-08 (سابقة 046–057: the dispatch
— «طيب قم الان بالتحقق من المستودع … ومن ان المرحلة PHASE-057 تم انجازها بدون
اي اخطا او فجوات ثم ابدا تنفيذ المرحلة PHASE-058 وعند الانتهاء من اي خطوة
ادفعها الى المستودع» — orders the PHASE-057 verification first, then the
PHASE-058 execution, with every completed step pushed at its own commit; the
implementation waves W-132… open on the delivered base `9234012f`; the approval
is a launch authorization, NEVER production approval; تسليم لا قبول).** This
plan's evidence envelope: `audit-evidence/phase058-plan/` (every log
same-session). **The dispatch's standing orders carried verbatim: «عند
الانتهاء من أي خطوة ادفعها إلى المستودع» (every completed step pushed at its
own commit) · «تسليم لا قبول» — delivery, never acceptance, never production
approval — binds this plan and every wave it governs.** The dispatch's FIRST
clause was executed before this plan's first line: **THE PHASE-057 VERIFICATION**
(§0a below — the closure verified at the tag `phase/057` = `9234012f` on the
closure head `ec5c82fb`, the tree clean, local = remote; the standing battery
re-run green THIS session at the delivered head: docs:validate 35/35 · id-ledger
0 errors · typecheck 8/8 forced · lint 8/8 forced · the drift 416 = 416 · i18n
8,902 = 8,902; the archive verified: 6,878 entries · COMMIT_HASH FIRST =
`ec5c82fb…` · FLAT · zero directory entries — VERDICT: delivered without errors,
no gaps).

## 0a. THE LOCAL = REMOTE VERIFICATION (the standing law — this session's FIRST act, before the first line)

The owner's standing law from the 049 program: «البعيد مصدر الحقيقة الوحيد، وكل
موجة تبدأ بالتحقق أن المحلي = البعيد قبل أول سطر» — the remote is the single
source of truth, and every wave begins by verifying local = remote before the
first line. **This session executed exactly that, first — with a disclosed
recovery:**

- **The fresh-environment recovery (the 056/057 §0a class, disclosed in full):**
  the sandbox environment was purged between sessions — the previous clone gone,
  node_modules gone, the pnpm shim gone. Worse: **the four local copies found on
  the fresh container (ERP_Sys · ERP_Sys_clone · ERP_Sys_damaged_bak ·
  ERP_Sys_stale_partial) were ALL damaged in the SAME way** — an unrelated
  56-commit junk history (UUID messages; a nested `ERP_Sys/.ersys-git` directory
  accidentally committed; no merge-base with the true history — the repo had been
  re-initialized around a nested copy). The recovery, executed before this plan's
  first line: the junk copies moved aside (`ERP_Sys_junk_20261208` — one kept for
  the record, the redundant three deleted) → the fresh clone on the owner's
  credentials to `/home/z/my-project/ERP_Sys` → `corepack enable`
  (pnpm 9.15.9 per the `packageManager` pin) → `pnpm install --frozen-lockfile`
  (clean, 6.7s, no lockfile drift). No playwright chromium needed at this wave
  (the plan-plane gates are chromium-free; the print pipeline's own suites ride
  their standing isolates at the gates wave).
- **The remote verified first:** `main @ 9234012f` = the tag `phase/057` (the
  archive step's head; `git status` clean; local = remote confirmed by the
  fresh clone).
- **The closure trio re-proven at the fresh head:** the completion report
  (`reports/PHASE-057-COMPLETION.md` — the wave ledger W-115…W-131, the ten
  criteria CLOSED, the eight honest catches, the open-items log transferred
  explicitly) · the archive `ERP_PLATFORM_PHASE057.zip` (6,878 entries ·
  COMMIT_HASH FIRST = `ec5c82fb5870b5a415f051a00590b2ed671c864d` · FLAT ·
  zero directory entries) · the tag `phase/057` → `9234012f`.
- **The gates re-run THIS session at the delivered head:** docs:validate 35/35 ·
  id-ledger 0 errors (implemented G 74 · INV 41 · BR 108; the self-test ALL 14
  PROBES OK) · the drift CLI 416 = 416 · i18n 8,902 = 8,902 + mobile 371 ·
  typecheck 8/8 forced (1m18s) · lint 8/8 forced (58.7s) · the unit battery
  re-run at this wave's envelope (the standing 254 files · 2,677 — the log in
  `audit-evidence/phase058-plan/`). Every log in `audit-evidence/phase058-plan/`.
- **The one fresh-container environmental note (disclosed):** the unit battery
  re-run was launched through `pnpm exec turbo run test --force` (the pnpm
  flag-parse catch — `pnpm test --force` is intercepted by pnpm itself, never
  reaching turbo; the §0a recall now carries it).

## 0b. The honest migration inventory (bound at implementation start)

The phase doc's ≈0115…0119 was the authoring-time estimate (v3.0 scope, before
the v3.1/CR-46 extension); **the true slots, bound here**: the chain stands at
**181** (next slot **0182**), the catalog at **420** tables, the permission
drift at **416 = 416**, ROUTE_PERMISSIONS at **1,473** + SESSION_ROUTES **35**
+ PUBLIC_ROUTES **19** (PUBLIC_ROUTE_TABLE **1,394**), NAV_ITEMS at **156**,
the report registry at **148** (window 57), i18n at **8,902 = 8,902** + mobile
**371**, the standing battery at **2,677** (254 files), the standing DB suite
at **388 files · 5,525** — every wave's D-02 disclosure carries its own deltas
against THESE numbers.

- **0182_identity_federation.sql** — `sso_configurations`,
  `ldap_configurations`, `scim_tokens`, `user_passkeys` (the FOUR
  identity-federation tables; T-02/T-04/T-05/T-06's registers).
- **0183_governance_privacy.sql** — `data_subject_requests`,
  `consent_records`, `retention_policies` (T-08/T-09/T-10's registers).
- **0184_governance_audit.sql** — `internal_audit_programs`,
  `risk_registers`, `fraud_rules`, `fraud_cases`, `sod_rules` (T-11/T-12's
  registers).
- **0185_governance_signatures.sql** — `signature_requests`,
  `signature_events` (T-13's registers — the events APPEND-ONLY).
- **0186_governance_v31_registers.sql** — `signing_authority_rules`,
  `board_resolutions`, `contract_obligations` (the v3.1/CR-46 registers —
  L1-13 · L1-17 · L1-19; §2 items 15–17).
- **0187_identity_governance_grants.sql** — the DATA-ONLY grants entry (the
  0179 convention): the **+15 permission keys** (the phase doc §4's twelve —
  `identity.sso`, `identity.scim`, `identity.ldap`, `identity.passkeys`,
  `governance.dsr`, `governance.consent`, `governance.retention`,
  `governance.audit`, `governance.risk`, `governance.fraud`, `governance.sod`,
  `governance.signatures` — plus the three the v3.1/CR-46 scope extension adds:
  `governance.authority`, `governance.resolutions`, `governance.contracts`) +
  role grants + the `identity.enterprise_sso` and `governance.suite` plan
  grants (the template-composable letter; enterprise-first, the neutral-zero
  discipline at the other plans).

The in-flight addition law carries: any mid-wave DDL need (a constraint a spec
surfaces) lands as its OWN dated slot, never an edit to a shipped slot (the
journal's append-only law; the 0180 precedent).

**The honest table count: SEVENTEEN** (the phase doc §4's fourteen + the three
v3.1/CR-46 registers its §2 items 15–17 name — the v3.1 scope note moved the
effort estimate ~4–5 → ~5–7 weeks and consolidated the registers into THIS
phase; the count reconciliation is recorded here, not silently picked):
ENTITY_CATALOG 420 → 437.

## 1. The settled readings (D-01…D-25 — the plan's own decisions, each binding)

- **D-01 THE SSO CONFIGURATION REGISTER.** `sso_configurations` per tenant —
  protocol (SAML | OIDC), the SAML metadata XML (text, imported once — parsed +
  shape-validated at save) or the OIDC discovery URL, the attribute mapping
  jsonb (IdP claim → platform user field), the JIT provisioning rules (jsonb:
  enabled, allowed domains, default role), the verified email domains, and the
  status ladder DRAFT → VERIFIED → ACTIVE → SUSPENDED (never a silent skip —
  the tenant's own test-this-configuration button drives DRAFT → VERIFIED, the
  phase doc §7's own mitigation). One ACTIVE SAML + one ACTIVE OIDC
  configuration per tenant (the partial unique); the identity stack's shipped
  password/TOTP login path is NEVER touched (the out-of-scope fence).
- **D-02 THE SAML VALIDATION LAW.** `samlify` declared as a DIRECT api
  dependency at the exact resolved version (the 056 decimal.js/cron-parser
  precedent) — metadata-first configuration, the strict-verification harness:
  unsigned assertions, audience mismatches, and expired/not-yet-valid windows
  are typed rejections; the clock skew is bounded and declared; the
  signature-wrapping exposure is samlify's own verify path. A per-tenant
  "test this configuration" endpoint runs the assertion harness against the
  tenant's own IdP metadata BEFORE the status may go ACTIVE (the acceptance #1
  law).
- **D-03 THE OIDC LAW.** `openid-client` (v6, the exact resolved version
  declared) — discovery-URL bootstrap, the authorization-code + PKCE flow
  (mandatory), state + nonce single-use, the id-token validation (iss · aud ·
  exp · iat · nonce). The tenant's discovery document is fetched + validated
  at save; the login redirect carries the tenant-resolved issuer.
- **D-04 THE ACCOUNT-LINKING POLICY (explicit, never implicit).** An SSO
  assertion matching an existing platform user's email links ONLY when the
  domain is VERIFIED on the tenant's configuration; an unverified domain with
  JIT enabled is a typed rejection (`identity/sso-domain-not-verified` — the
  phase doc §7's JIT-provisioning-abuse mitigation, at the seam). JIT
  provisioning itself requires: the domain verified AND the domain in the JIT
  allowlist AND JIT enabled — the three-way AND.
- **D-05 THE SCIM TRUST MODEL.** `/scim/v2` Users and Groups (RFC 7644
  shapes): `scim_tokens` are the credential — SHA-256 hashed at rest (the 055
  api-keys discipline), rotatable (the rotation rotates the hash, the plaintext
  shown ONCE), last-used timestamps audited, revocable from the console; the
  token NEVER appears in logs (the log-scrub law). The SCIM plane authenticates
  through its OWN bearer middleware (the 055 public-api middleware's class),
  NOT through session routes; create/update/deactivate map to platform users
  with role assignment via group rules; every SCIM mutation writes a
  provisioning audit event.
- **D-06 THE LDAP BRIDGE LAW.** `ldap_configurations` per tenant — the
  connector profile (host/LDAPS, bind DN + credentials through the secret
  envelope, search base, group filters, attribute map, sync schedule). The
  connector is SERVER-SIDE ONLY (ldapts — the exact resolved version declared;
  `ldapts` never ships to the web) — a pg-boss sync job (the scorecard-sweep
  shape: per-ACTIVE-tenant, entitlement-gated, degraded-boot, isolated
  failures never kill the batch) verifies + syncs users on schedule; failures
  surface in the job console with actionable errors (the acceptance #3 law).
  No direct browser LDAP, ever.
- **D-07 THE WEBAUTHN LAW.** `user_passkeys` (credential id, public key,
  transports, sign counter, nickname, last-used) — `@simplewebauthn/server`
  (the exact resolved version declared). The challenge is single-use,
  server-side state; origin + RP ID binding enforced at both registration and
  authentication; the sign counter regression check runs (the clone-detection
  law); the recovery path is the EXISTING stack (password + TOTP + admin
  reset) — passkey enrollment and management live in the user's security
  profile (self plane — SESSION_ROUTES, the notifications self-plane
  precedent); a passkey satisfies MFA exactly as TOTP does.
- **D-08 THE MFA POLICY LADDER (additive — the 0172 lesson).** The shipped
  `identity.mfa.policy` tenant setting (mode plan/custom + required_roles,
  PHASE-024) is EXTENDED, never narrowed: the policy object gains the tenant
  mode ladder `enforcement: "none" | "optional" | "required"` with the
  exception user list (the phase doc §2.4's own vocabulary), defaulting to the
  shipped behavior (`enforcement` absent → the shipped plan/custom role
  resolution rides unchanged — the additive default). With `required`, a
  non-MFA login is blocked (423 MFA_REQUIRED — the shipped class) and the
  exception list is honored; both passkey and TOTP satisfy the mandate.
- **D-09 THE SESSION CENTER.** G-19: the active-session list per user (device,
  last-seen, ip, ua — the sessions store's existing columns) + the
  tenant-admin revocation (the existing sessions.controller's store gains the
  list/revoke endpoints; revocation is audited; a revoked session's token fails
  at the next check — the shipped session middleware unchanged).
- **D-10 THE FIELD-LEVEL AUDIT SURFACES (read-only, no new ledger).** The
  history drawer per record + per-field where recorded, rendering
  `audit_events` VERBATIM (the shipped append-only ledger — G-09's own law:
  "read surface over shipped infrastructure, no new ledger"). The API plane
  is read-only queries on (tenant, entity, record_id) + the per-field
  projection where the payload records it.
- **D-11 THE DSR REGISTER + THE INV-042 ANONYMIZATION.** `data_subject_requests`
  — intake → verification → fulfillment (access export / erase / portability /
  rectification) with SLA clocks (received → verified → due → fulfilled; the
  30-day GDPR clock displayed honestly) and the full audit trail. **The access
  export is a per-subject JSON artifact** (the honest export: the subject's
  canonical rows, money as wire strings). **The erase fulfillment is
  ANONYMIZATION, never deletion** — INV-042's own letter: journal-bearing
  financial records keep their postings + balances; the PII columns are
  scrubbed (hashed placeholders, `erased_at` stamped, the evidence recorded);
  a legal-held subject is untouched and the block is recorded.
- **D-12 THE CONSENT REGISTER + THE SUPPRESSION HOOK.** `consent_records` —
  marketing consent per partner contact (purpose, channel, granted/withdrawn
  timestamps, evidence source); the PHASE-041 channel sends perform a
  suppression check against it (the ADDITIVE filter class of the W-121
  channel-declaration law: a send fires only when BOTH the consent matrix
  enables it AND the existing declarations hold — absent consent rows NEVER
  widen an existing behavior).
- **D-13 THE RETENTION LAW (INV-042 — the phase's highest-consequence risk,
  at the seam).** `retention_policies` — per entity class, period, action
  (ANONYMIZE | PURGE — PURGE applies ONLY to non-journal-bearing classes; the
  journal-bearing classes are pinned to ANONYMIZE at the validation seam, a
  typed rejection on PURGE), legal-hold override (a hold on a subject/entity
  class blocks BOTH actions and the block is recorded). The automation job is
  a pg-boss sweep (dry-run first: the preview counts; the audited execution;
  the golden close-cycle test must stay green — the phase doc §7's own
  mitigation).
- **D-14 THE INTERNAL AUDIT + THE RISK REGISTER.** `internal_audit_programs`
  (programs → engagements → findings with severity + CAPA links) and
  `risk_registers` (likelihood × impact, mitigation, owner, review cycle) —
  the L1-18 home: the corporate-risk catalog surface with review cycles
  feeding the audit program.
- **D-15 THE FRAUD ENGINE (deterministic only — the 064 fence).** `fraud_rules`
  (GL + user-behavior heuristics: threshold rules + deviation-from-pattern
  rules, schedules) + `fraud_cases` (the case queue: opened from rule hits,
  investigation states, disposition, audit). No AI, no ML — the deterministic
  rules substrate PHASE-064 builds on (the phase doc's own fence).
- **D-16 THE SOD MATRIX.** `sod_rules` — role-pair conflict rules beyond
  `SELF_APPROVAL_BLOCKED` (severity, compensating-control notes, exception
  approval with approver + reason + expiry); **evaluated at role-grant time**
  (the users-service assignment seam): a conflicting pair is blocked with a
  readable explanation; the exception path records its expiry and
  auto-lapses. The exception never weakens the shipped §4 matrix rows.
- **D-17 THE E-SIGNATURE LAW.** `signature_requests` (document hash, signer
  identity — platform user or partner contact, evidence trail, audit-grade
  timestamps) + `signature_events` (APPEND-ONLY: sent/viewed/signed/declined
  with IP/UA and the hash re-verification at every event). The signature flow
  rides documents + the PHASE-057 report snapshots. **The signing-authority
  check at signature time**: a signature request outside the L1-13 matrix is
  a typed rejection. Any later document mutation invalidates the signature
  VISIBLY (the stored hash no longer matches — the honest banner, never a
  silent pass). The honest wording: audit-grade e-signature, NEVER a licensed
  trust-service signature (the phase doc §7's own overstatement mitigation —
  the UI + GOVERNANCE.md + the completion report all carry it).
- **D-18 THE V3.1 REGISTERS (CR-46 — L1-13 · L1-17 · L1-19).**
  `signing_authority_rules`: the consolidated authority matrix (role ×
  document type × amount ceiling × currency, effective-dated) generalizing
  the shipped BR-034 per-doc-type `approval_policies` into one queryable
  surface; time-boxed delegation of authority (delegator, delegatee, scope,
  expiry — auto-expiring, checked at evaluation); **bound into the PHASE-052
  workflow engine's amount branching** (read at the branch seam — no engine
  rewrite) + checked at e-signature time (D-17). `board_resolutions`:
  meeting date, resolution text AR/EN, effective date, attachments, links to
  the authorized transactions, append-only amendment history. 
  `contract_obligations`: the obligation-level register across contract
  families (party, duty, due/recurrence, penalty exposure, evidence link,
  status), renewal/expiry alert rules feeding the notification center (the
  041 ports), the compliance posture report per counterparty.
- **D-19 THE +15 KEYS + THE TWO FLAGS.** The twelve §4 keys + the three
  v3.1 keys (D-18's registers' boards), seeded in 0187 (the 0179 shape),
  AUTHORIZATION_MATRIX §3.34 (the drift 416 → 431, zero-drift from the first
  increment), `PERMISSION_SEED_MIGRATIONS` extended in the SAME change (the
  0152 lesson), route guards on every new session route
  (ROUTE_PERMISSIONS with the dated count note). The feature flags
  `identity.enterprise_sso` + `governance.suite` in the FEATURE_DEPS closed
  catalog (template-composable grants, enterprise-first; starter at the
  declared neutral zero) — the same increment (CR-36 f).
- **D-20 THE ROUTE PLANES.** The self plane (passkey enrollment/management,
  own session list — SESSION_ROUTES, the notifications self-plane pattern)
  rides SESSION_ROUTES 35 → ~40; the admin/governance boards ride
  ROUTE_PERMISSIONS on the +15 keys (the dated recount at the web wave); the
  SCIM plane is bearer-token authenticated (its OWN middleware — the 055
  public-api class, NOT PUBLIC_ROUTES — the token IS the credential); the SSO
  login redirect + callback are PUBLIC routes (PUBLIC_ROUTES 19 → 21 — the
  pre-session class; the callback resolves the tenant + configuration BEFORE
  any session exists).
- **D-21 THE WEB PLANE.** The settings screens (`/settings/sso`,
  `/settings/scim`, `/settings/ldap`) + the governance suite
  (`/governance/dsr`, `/governance/retention`, `/governance/audit`,
  `/governance/sod`, `/governance/fraud`, `/governance/authority`,
  `/governance/resolutions`, `/governance/contracts`) + the signature flow +
  the session center + the security-profile passkey management — on the
  054/055 DATA-SLOT board conventions: **NAV_ITEMS 156 → 170 + the NEW
  `governance` NAV GROUP (the FOURTEENTH group; NavGroupId union +
  NAV_GROUP_IDS + NAV_GROUPS — NAVIGATION_MODEL §1.17)** + the settings
  group's three entries + ⌘K via the registry (OA-04) + FALLBACK_CRUMBS +
  `api-types.ts` view types + i18n keys in ALL THREE dictionary sections
  (~220–260 ×2 AR/EN — the honest count declared at the wave; parity by both
  counts) + component tests per board (the payment-links-board pattern).
- **D-22 THE +2 CODE-LEVEL REPORT CONTRACTS.** `governance.dsr-register` (the
  register export with SLA aging) + `governance.fraud-case-summary` — NEW
  defineReport contracts in the reporting registry (additions, never changes
  to the standing 148) with their own permission keys (`governance.dsr`,
  `governance.fraud` — the existing keys' read arms), ALL PIN SITES TOGETHER
  (148 → 150), REPORT_CATALOG rows, `REGISTERED_PHASE_WINDOW` 57 → 58 + the
  `MODULE_DATA_PHASE` entry.
- **D-23 THE DOCS CANON.** ADR-0020 (the identity-federation architecture:
  protocol adapters, the account-linking policy, the SCIM trust model — the
  phase doc §4's own requirement) · **GOVERNANCE.md** (the DSR/retention/SoD
  operating model, the e-signature honest wording, the authority matrix) ·
  **SSO_PROVISIONING.md** (the SAML/OIDC/SCIM/LDAP configuration guide) ·
  SECURITY.md extended (passkeys, the MFA ladder, the session center) ·
  NAVIGATION_MODEL §1.17 · AUTHORIZATION_MATRIX §3.34 · FEATURE_CATALOG's
  two flags · REPORT_CATALOG's two rows · ENTITY_CATALOG 420 → 437 · the
  completion report per the template.
- **D-24 THE SYNC-SURFACE ASSESSMENT.** Identity/governance are ONLINE-ONLY:
  no offline client changes; the desktop/mobile sync planes get explicit N/A
  records (OA-02/CR-36 g) in the completion report.
- **D-25 THE HONEST DEPENDENCY DECLARATIONS.** Four NEW direct api
  dependencies, each declared at the exact resolved version with the dated
  note (the 056 decimal.js precedent, the additive-review discipline):
  `samlify` (SAML), `openid-client` (OIDC), `@simplewebauthn/server`
  (WebAuthn), `ldapts` (LDAP). The lockfile update rides the foundation wave
  in the SAME change as the first code that imports them.

## 2. The wave ledger (T-00…T-16 + the closure — every wave its own commit, pushed at its own completion)

| Wave | Task | The delivery |
|---|---|---|
| W-132 | T-00 | THE MASTER PLAN (this file) + the §0a verification envelope + the PHASE-057 verification verdict |
| W-133 | T-01 | THE FOUNDATION (0182…0187 + the Drizzle mirror + ENTITY_CATALOG 420 → 437 + the isolation triple + the +15 keys + the two flags D-19 + the four dependency declarations D-25 + the chain from zero) |
| W-134 | T-02 | THE SSO CORE (sso_configurations CRUD + the SAML metadata import + the strict-verification harness + the OIDC discovery + the test-this-configuration button + DB specs) |
| W-135 | T-03 | THE LOGIN INTEGRATION (the tenant-resolved IdP redirect + the callback + the JIT provisioning + the account-linking policy + the domain verification + the two public routes) |
| W-136 | T-04 | THE SCIM 2.0 PLANE (Users/Groups endpoints + scim_tokens bearer auth + the group→role rules + the provisioning audit + DB specs) |
| W-137 | T-05 | THE LDAP BRIDGE (the connector profile + the server-side sync/verify job + the job-console failures + DB specs) |
| W-138 | T-06 | THE PASSKEYS + THE MFA LADDER (WebAuthn enrollment/challenge/verify + the security-profile self plane + the `identity.mfa.policy` additive ladder D-08 + the enforcement + DB specs) |
| W-139 | T-07 | THE SESSION CENTER + THE FIELD-LEVEL AUDIT SURFACES (the list/revoke endpoints + the history-drawer read surface + DB specs) |
| W-140 | T-08 | THE DSR REGISTER (intake → verification → the access export + the INV-042 anonymization erase + the SLA clocks + DB specs) |
| W-141 | T-09 | THE CONSENT REGISTER (consent_records CRUD + the 041 suppression hook + DB specs) |
| W-142 | T-10 | THE RETENTION POLICIES (dry-run preview + the automation job + the legal-hold override + the INV-042 invariant tests + the golden close-cycle + DB specs) |
| W-143 | T-11 | THE INTERNAL AUDIT + RISK + FRAUD (programs/engagements/findings + the risk register + the rules engine + the case queue + DB specs) |
| W-144 | T-12 | THE SOD RULES (the conflict evaluation at role-grant time + the exception path + DB specs) |
| W-145 | T-13 | THE E-SIGNATURE (requests + the append-only events + the hash verification + the authority check + the documents/reports flow + DB specs) |
| W-146 | T-13b | THE V3.1 REGISTERS (signing_authority_rules + the delegation + the workflow-branch binding + board_resolutions + contract_obligations + the renewal alerts + DB specs — the CR-46 extension, its own wave) |
| W-147 | T-14 | THE WEB PLANE (the settings + governance screens + NAV_ITEMS 156 → 170 + the FOURTEENTH nav group + ⌘K + FALLBACK_CRUMBS + i18n ×2 + component tests) |
| W-148 | T-15 | THE DOCS (ADR-0020 + GOVERNANCE.md + SSO_PROVISIONING.md + SECURITY.md + NAVIGATION_MODEL §1.17 + AUTHORIZATION_MATRIX §3.34 + the +2 contracts D-22 ALL PIN SITES + REPORT_CATALOG + FEATURE_CATALOG + ENTITY_CATALOG rows) |
| W-149 | T-16 | THE FULL LOCAL GATES (the pre-isolation mandate SIXTEEN + the new 058 isolates standalone FIRST + the full DB sweep + the RLS matrix A1–A10 + the INV-042 golden proof + the battery + the evidence envelope) |
| W-150 | the closure (step 1) | THE COMPLETION REPORT + THE TRIPLE FLIP (IMPLEMENTATION_STATUS → COMPLETE · the phase doc header → COMPLETE · NEXT_ACTION → PHASE-059) + the ID_LEDGER flip verification (INV-042 implemented) |
| W-151 | the closure (step 2) | THE ARCHIVE `ERP_PLATFORM_PHASE058.zip` (OA-07 — FLAT, COMMIT_HASH FIRST, additive-only, byte-verified, EXCLUDING every standing zip — أرشفة الأرشيف ممنوعة) + THE TAG `phase/058` (DELIVERY, never acceptance) |

## 3. The acceptance ledger (the phase doc §6, bound to the waves)

1. **SAML via metadata import + OIDC via discovery; both login flows with
   signature/PKCE validation; JIT provisioning; unverified domains rejected** —
   W-134 (the configuration + the harness) + W-135 (the flows) + W-149 (the
   gates proof).
2. **SCIM round-trip with group-rule role assignment; hashed, rotatable
   tokens; no log leakage; last-used recorded** — W-136 + W-149.
3. **The LDAP connector syncs/verifies on schedule server-side; failures
   surface with actionable errors** — W-137 + W-149.
4. **A passkey enrolls + completes MFA alongside TOTP; `required` blocks
   non-MFA logins; the exception list honored; the session center lists +
   revokes** — W-138 + W-139 + W-149.
5. **A DSR access request produces the complete export; an erase anonymizes
   PII while INV-042 holds (journal-bearing records posted + balanced); a
   legal-held entity untouched by the retention job** — W-140 + W-142 + W-149
   (the INV-042 golden proof).
6. **The fraud engine fires on seeded heuristics + opens auditable cases; the
   queue shows investigation states + disposition** — W-143 + W-149.
7. **SoD: a conflicting pair blocked with a readable explanation; the
   exception records approver/reason/expiry; the matrix configurable beyond
   `SELF_APPROVAL_BLOCKED`** — W-144 + W-149.
8. **E-signature: a document + a 057 report snapshot signed with the verified
   hash chain, append-only evidence, audit-grade timestamps; a later mutation
   invalidates visibly** — W-145 + W-149.
9. **The CR-36 gates (a…g) at the extended base** — W-133 (the foundation +
   the drift 416 → 431 + the isolation triple + the flags) + every web wave
   (the AR/EN parity) + W-147 (the sync-surface N/A records) + W-148 (the
   docs canon + docs:validate) + W-149 (the full sweep at the extended base).
10. **The completion report + the triple flip + the archive + the tag** —
    W-150 + W-151.

## 4. The honesty laws carried (verbatim from the 057 closure — every wave binds)

- The 0172 lesson: every CHECK/policy re-expression is ADDITIVE-ONLY (the
  full union, never a narrowing) — D-08's MFA ladder and D-12's suppression
  hook obey.
- The W-95/W-97 lesson: the identity-isolation triple + every matrix pin
  extend in the SAME increment as the registry/matrix growth (W-133).
- The ALL-PIN-SITES-TOGETHER law at the registry count flips (D-22 — 148 → 150).
- The 041 port's law: the caller renders template + locale BEFORE the call;
  the outbox owns retries; failures REPORTED, never thrown past the seam.
- The sealed-token law: scim_tokens + signature evidence follow the 055/056
  hashed-at-rest + plaintext-shown-once discipline.
- The do-not-touch list: the password/TOTP login stack, the session
  middleware's semantics, the posting engine, RLS model, the 148 standing
  report contracts, the 057 reconciliation ledgers (the DATA-SLOT law — the
  governance surfaces READ the owning modules' registers verbatim).
- The reaping law: the battery runs foreground-only; the vitest filter without
  `--`; the forced typecheck re-runs at the service waves; the pnpm shim at
  `~/.local/bin`; the turbo force flag rides `pnpm exec turbo run … --force`
  (never `pnpm test --force` — the §0a catch).
- The pre-isolation mandate: the SIXTEEN standing isolates (the THIRTEEN + the
  three 057 promotions) run standalone FIRST at W-149, before any heavy
  envelope; the 058 candidates (the retention sweep + the LDAP sync + the
  fraud-eval sweep) join the mandate as candidates for the 058 closure's
  promotion review.
- The no-fabricated-rates law: zero numeric rate literals in production
  sources (retention periods, SLA windows, and ceilings are tenant-configured
  values, never invented defaults beyond the documented seeds).
- The honesty record: every catch self-caught, fixed in the same increment,
  disclosed at the claim site.

## 5. The reservations

**INV-042 ONLY** (the ID_LEDGER §2 row — ledger-preserving erasure and
legal-hold supremacy; the canon row lands ATOMIC with the W-140/W-142 writers
per the 054 W-81 law). G-75…G-76 stay PHASE-060's, INV-043 stays PHASE-060's —
لا كتابة خارجها. No BR numbers — the 058 row carries none.
