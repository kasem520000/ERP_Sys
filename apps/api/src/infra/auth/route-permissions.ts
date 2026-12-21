/**
 * Route → permission registry (PHASE-003 T10; matrix §8 layer 1): the single
 * machine-readable source the controllers declare and the generated
 * checklist test (route × role template → 2xx/403) iterates. Adding a
 * protected route without a registry row is the review blocker the phase
 * document names — the checklist fails until it lands here.
 */

export interface RoutePermissionRule {
  readonly method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  readonly path: string;
  /** AUTHORIZATION_MATRIX key — routes without one are public and listed in PUBLIC_ROUTES. */
  readonly permission: string;
  /** Self-scoped keys: granted to every authenticated user for own resources. */
  readonly self?: boolean;
}

/** PHASE-003 live routes (identity + audit plane). */
export const ROUTE_PERMISSIONS: readonly RoutePermissionRule[] = [
  // PHASE-057 (W-118 — T-03, CR-27; the 0179-seeded
  // analytics.report_builder key, owner per the BI-admin class — matrix
  // §3.33): the governed-dataset builder's session-plane family — the
  // registry catalog read, the ad-hoc live preview (the SAME structured
  // picks + whitelist + budget — the raw-SQL ban at the API boundary), the
  // definitions CRUD, the executed runs, and the run history. Every route
  // feature-gated on analytics.self_service (the 0179-seeded flag).
  // ROUTE_PERMISSIONS 1,428 → 1,438.
  {
    method: "GET",
    path: "/api/v1/analytics/datasets",
    permission: "analytics.report_builder",
  },
  {
    method: "POST",
    path: "/api/v1/analytics/query",
    permission: "analytics.report_builder",
  },
  {
    method: "POST",
    path: "/api/v1/analytics/reports",
    permission: "analytics.report_builder",
  },
  {
    method: "GET",
    path: "/api/v1/analytics/reports",
    permission: "analytics.report_builder",
  },
  {
    method: "GET",
    path: "/api/v1/analytics/reports/:id",
    permission: "analytics.report_builder",
  },
  {
    method: "PATCH",
    path: "/api/v1/analytics/reports/:id",
    permission: "analytics.report_builder",
  },
  {
    method: "DELETE",
    path: "/api/v1/analytics/reports/:id",
    permission: "analytics.report_builder",
  },
  {
    method: "POST",
    path: "/api/v1/analytics/reports/:id/run",
    permission: "analytics.report_builder",
  },
  {
    method: "GET",
    path: "/api/v1/analytics/reports/:id/runs",
    permission: "analytics.report_builder",
  },
  // PHASE-057 (W-119 — T-04, CR-27; the 0179-seeded analytics.kpi_engine
  // key — matrix §3.33): the KPI engine's session-plane family — the
  // definitions CRUD, the manual materialization trigger, and the trend
  // series. ROUTE_PERMISSIONS 1,437 → 1,444.
  {
    method: "POST",
    path: "/api/v1/analytics/kpis",
    permission: "analytics.kpi_engine",
  },
  {
    method: "GET",
    path: "/api/v1/analytics/kpis",
    permission: "analytics.kpi_engine",
  },
  {
    method: "GET",
    path: "/api/v1/analytics/kpis/:id",
    permission: "analytics.kpi_engine",
  },
  {
    method: "PATCH",
    path: "/api/v1/analytics/kpis/:id",
    permission: "analytics.kpi_engine",
  },
  {
    method: "DELETE",
    path: "/api/v1/analytics/kpis/:id",
    permission: "analytics.kpi_engine",
  },
  {
    method: "POST",
    path: "/api/v1/analytics/kpis/:id/materialize",
    permission: "analytics.kpi_engine",
  },
  {
    method: "GET",
    path: "/api/v1/analytics/kpis/:id/series",
    permission: "analytics.kpi_engine",
  },
  // PHASE-057 (W-120 — T-05, CR-27; the 0179-seeded analytics.schedules
  // key — matrix §3.33): the scheduled delivery's session-plane family (THE
  // F-7 CLOSURE) — the schedules CRUD (the cron axis validated by
  // cron-parser at the seam) + the manual fire trigger (the same fire path
  // the sweep rides — run → artifact → the 041 dispatch). Every route
  // feature-gated on analytics.self_service.
  // ROUTE_PERMISSIONS 1,444 → 1,450.
  {
    method: "POST",
    path: "/api/v1/analytics/schedules",
    permission: "analytics.schedules",
  },
  {
    method: "GET",
    path: "/api/v1/analytics/schedules",
    permission: "analytics.schedules",
  },
  {
    method: "GET",
    path: "/api/v1/analytics/schedules/:id",
    permission: "analytics.schedules",
  },
  {
    method: "PATCH",
    path: "/api/v1/analytics/schedules/:id",
    permission: "analytics.schedules",
  },
  {
    method: "DELETE",
    path: "/api/v1/analytics/schedules/:id",
    permission: "analytics.schedules",
  },
  {
    method: "POST",
    path: "/api/v1/analytics/schedules/:id/fire",
    permission: "analytics.schedules",
  },
  // PHASE-057 (W-121 — T-06, CR-27; the 0179-seeded analytics.alerts key —
  // matrix §3.33): the report alerts' session-plane family — the threshold
  // conditions CRUD (the closed-catalog dataset/measure/filter validation
  // at the seam) + the manual evaluation trigger (the same eval path the
  // */5 sweep rides — the dataset's own aggregation → the dedupe window →
  // the inbox entry + the channel notifications). Every route
  // feature-gated on analytics.self_service.
  // ROUTE_PERMISSIONS 1,450 → 1,456.
  {
    method: "POST",
    path: "/api/v1/analytics/alerts",
    permission: "analytics.alerts",
  },
  {
    method: "GET",
    path: "/api/v1/analytics/alerts",
    permission: "analytics.alerts",
  },
  {
    method: "GET",
    path: "/api/v1/analytics/alerts/:id",
    permission: "analytics.alerts",
  },
  {
    method: "PATCH",
    path: "/api/v1/analytics/alerts/:id",
    permission: "analytics.alerts",
  },
  {
    method: "DELETE",
    path: "/api/v1/analytics/alerts/:id",
    permission: "analytics.alerts",
  },
  {
    method: "POST",
    path: "/api/v1/analytics/alerts/:id/evaluate",
    permission: "analytics.alerts",
  },
  // PHASE-057 (W-124 — T-09, CR-27; the 0179-seeded analytics.dashboards
  // key — matrix §3.33): the self-service dashboards' session-plane
  // family — the palette catalog read (the viewer tier's OWN read, never
  // the builder/kpi admin keys), the RESOLVED layout (the user's own,
  // else the role template's, else the empty grid), the user-layout
  // save/clear (the closed-catalog law at the seam), the role-template
  // authoring (the new users' resolution source), the KPI tiles' honest
  // snapshot reads, and the report widgets' runs (the SAME runDefinition
  // the builder rides). Every route feature-gated on
  // analytics.self_service. ROUTE_PERMISSIONS 1,456 → 1,465.
  {
    method: "GET",
    path: "/api/v1/analytics/dashboards/catalog",
    permission: "analytics.dashboards",
  },
  {
    method: "GET",
    path: "/api/v1/analytics/dashboards/layout",
    permission: "analytics.dashboards",
  },
  {
    method: "PUT",
    path: "/api/v1/analytics/dashboards/layout",
    permission: "analytics.dashboards",
  },
  {
    method: "DELETE",
    path: "/api/v1/analytics/dashboards/layout",
    permission: "analytics.dashboards",
  },
  {
    method: "GET",
    path: "/api/v1/analytics/dashboards/role-layouts/:roleKey",
    permission: "analytics.dashboards",
  },
  {
    method: "PUT",
    path: "/api/v1/analytics/dashboards/role-layouts/:roleKey",
    permission: "analytics.dashboards",
  },
  {
    method: "DELETE",
    path: "/api/v1/analytics/dashboards/role-layouts/:roleKey",
    permission: "analytics.dashboards",
  },
  {
    method: "GET",
    path: "/api/v1/analytics/dashboards/tiles/:kpiId",
    permission: "analytics.dashboards",
  },
  {
    method: "POST",
    path: "/api/v1/analytics/dashboards/widgets/:reportId/run",
    permission: "analytics.dashboards",
  },
  // PHASE-057 (W-125 — T-10, CR-27; the 0179-seeded
  // analytics.report_builder key — the comparison surface is the
  // builder's own family): the side-by-side comparison's session-plane
  // family — the re-run over the baseline + the alternate parameter
  // sets (two periods, two same-tenant companies/branches, or a named
  // WHAT-IF scenario — every override rides the SAME structured filter
  // shape, the raw-SQL ban) + the variance table + the
  // snapshot-annotations pinned on the definitions' own 0176 register.
  // Every route feature-gated on analytics.self_service.
  // ROUTE_PERMISSIONS 1,465 → 1,469.
  {
    method: "POST",
    path: "/api/v1/analytics/comparisons/run",
    permission: "analytics.report_builder",
  },
  {
    method: "GET",
    path: "/api/v1/analytics/comparisons/:definitionId/annotations",
    permission: "analytics.report_builder",
  },
  {
    method: "POST",
    path: "/api/v1/analytics/comparisons/:definitionId/annotations",
    permission: "analytics.report_builder",
  },
  {
    method: "DELETE",
    path: "/api/v1/analytics/comparisons/:definitionId/annotations/:annotationId",
    permission: "analytics.report_builder",
  },
  // PHASE-057 (W-126 — T-11, CR-27; PP-26/PP-27): the export + the
  // shares' session-plane family — the report artifact export (the
  // W-120 renderers verbatim: CSV/XLSX + the @erp/ui/print PDF) on the
  // builder's own key + the share register (the issuance with the
  // plaintext token shown ONCE — the sealed-token law; the metadata-only
  // read; the revoke as the honest terminal) on the 0179-seeded
  // analytics.shares key (the owner-template class — the shares create
  // access tokens, the riskiest act on the plane). Every route
  // feature-gated on analytics.self_service. The PUBLIC resolve rides
  // PUBLIC_ROUTES below (18 → 19). ROUTE_PERMISSIONS 1,469 → 1,473.
  {
    method: "POST",
    path: "/api/v1/analytics/reports/:id/export",
    permission: "analytics.report_builder",
  },
  {
    method: "POST",
    path: "/api/v1/analytics/shares",
    permission: "analytics.shares",
  },
  {
    method: "GET",
    path: "/api/v1/analytics/shares",
    permission: "analytics.shares",
  },
  {
    method: "POST",
    path: "/api/v1/analytics/shares/:id/revoke",
    permission: "analytics.shares",
  },
  // PHASE-058 (W-134 — T-02, CR-28/H-20/IN-28, dated 2026-12-08; the
  // 0187-seeded identity.sso key — matrix §3.34): the SSO configuration
  // register's session-plane family — the register read, the create (the
  // SAML metadata import parsed + shape-validated at save / the OIDC
  // discovery fetched + validated at save), the detail, the PATCH (the
  // tested-artifact law: a payload change reverts VERIFIED/ACTIVE to
  // DRAFT), THE TEST-THIS-CONFIGURATION BUTTON (the ladder's only
  // DRAFT → VERIFIED driver), the activate (one active per protocol),
  // the suspend (the honest terminal — this register has NO delete), and
  // the resume. Every route feature-gated on identity.enterprise_sso
  // (the 0187-seeded flag — business/enterprise, starter none). The SSO
  // login redirect + callback join PUBLIC_ROUTES at the W-135
  // login-integration wave (the pre-session class).
  // ROUTE_PERMISSIONS 1,473 → 1,481.
  {
    method: "GET",
    path: "/api/v1/identity/federation/sso",
    permission: "identity.sso",
  },
  {
    method: "POST",
    path: "/api/v1/identity/federation/sso",
    permission: "identity.sso",
  },
  {
    method: "GET",
    path: "/api/v1/identity/federation/sso/:id",
    permission: "identity.sso",
  },
  {
    method: "PATCH",
    path: "/api/v1/identity/federation/sso/:id",
    permission: "identity.sso",
  },
  {
    method: "POST",
    path: "/api/v1/identity/federation/sso/:id/test",
    permission: "identity.sso",
  },
  {
    method: "POST",
    path: "/api/v1/identity/federation/sso/:id/activate",
    permission: "identity.sso",
  },
  {
    method: "POST",
    path: "/api/v1/identity/federation/sso/:id/suspend",
    permission: "identity.sso",
  },
  {
    method: "POST",
    path: "/api/v1/identity/federation/sso/:id/resume",
    permission: "identity.sso",
  },
  // PHASE-058 (W-136 — T-04, CR-28/IN-30, dated 2026-12-08; the
  // 0187-seeded identity.scim key — matrix §3.34): the SCIM token
  // console's session-plane family — the register read (the
  // hashed-at-rest discipline: never the raw material), the issuance
  // (the raw token returns EXACTLY ONCE), the rotation pair (the
  // successor + the old token revoked, one transaction), and the honest
  // revoke terminal (frozen evidence). Every route feature-gated on
  // identity.enterprise_sso. The /scim/v2 plane itself is NOT here —
  // it is bearer-token authenticated through its OWN middleware (the
  // 055 public-api middleware's class, NEVER ROUTE_PERMISSIONS, NEVER
  // PUBLIC_ROUTES — the presented token IS the credential; D-05/D-20's
  // own letter).
  // ROUTE_PERMISSIONS 1,481 → 1,485.
  {
    method: "GET",
    path: "/api/v1/identity/federation/scim/tokens",
    permission: "identity.scim",
  },
  {
    method: "POST",
    path: "/api/v1/identity/federation/scim/tokens",
    permission: "identity.scim",
  },
  {
    method: "POST",
    path: "/api/v1/identity/federation/scim/tokens/:id/rotate",
    permission: "identity.scim",
  },
  {
    method: "POST",
    path: "/api/v1/identity/federation/scim/tokens/:id/revoke",
    permission: "identity.scim",
  },
  // PHASE-058 (W-137 — T-05, CR-29/IN-29, dated 2026-12-08; the
  // 0187-seeded identity.ldap key — matrix §3.34): the LDAP bridge's
  // session-plane family — the connector profile register (the create
  // lands DRAFT with the bind credentials SEALED through the
  // AES-256-GCM envelope — never a plain column, never rendered on any
  // read), the detail, the PATCH (the tested-artifact law: a profile
  // change reverts VERIFIED/ACTIVE to DRAFT), THE
  // TEST-THIS-CONFIGURATION BUTTON (the ladder's only DRAFT → VERIFIED
  // driver — the harness binds against the real directory + verifies
  // the search base), the activate (ONE ACTIVE connector per tenant),
  // the suspend (the honest terminal — this register has NO delete),
  // the resume, and THE RUN-NOW SYNC (the tenant's own manual sync —
  // the SAME server-side implementation the scheduled sweep rides).
  // Every route feature-gated on identity.enterprise_sso. The connector
  // is SERVER-SIDE ONLY (D-06: ldapts never ships to the web — no
  // direct browser LDAP, ever).
  // ROUTE_PERMISSIONS 1,485 → 1,494.
  {
    method: "GET",
    path: "/api/v1/identity/federation/ldap",
    permission: "identity.ldap",
  },
  {
    method: "POST",
    path: "/api/v1/identity/federation/ldap",
    permission: "identity.ldap",
  },
  {
    method: "GET",
    path: "/api/v1/identity/federation/ldap/:id",
    permission: "identity.ldap",
  },
  {
    method: "PATCH",
    path: "/api/v1/identity/federation/ldap/:id",
    permission: "identity.ldap",
  },
  {
    method: "POST",
    path: "/api/v1/identity/federation/ldap/:id/test",
    permission: "identity.ldap",
  },
  {
    method: "POST",
    path: "/api/v1/identity/federation/ldap/:id/activate",
    permission: "identity.ldap",
  },
  {
    method: "POST",
    path: "/api/v1/identity/federation/ldap/:id/suspend",
    permission: "identity.ldap",
  },
  {
    method: "POST",
    path: "/api/v1/identity/federation/ldap/:id/resume",
    permission: "identity.ldap",
  },
  {
    method: "POST",
    path: "/api/v1/identity/federation/ldap/:id/sync",
    permission: "identity.ldap",
  },
  {
    method: "GET",
    path: "/api/v1/identity/users",
    permission: "identity.users.view",
  },
  {
    method: "POST",
    path: "/api/v1/identity/invitations",
    permission: "identity.users.invite",
  },
  {
    method: "GET",
    path: "/api/v1/identity/invitations",
    permission: "identity.users.view",
  },
  {
    method: "POST",
    path: "/api/v1/identity/invitations/:id/revoke",
    permission: "identity.users.invite",
  },
  {
    method: "POST",
    path: "/api/v1/identity/memberships/:id/revoke",
    permission: "identity.users.manage",
  },
  {
    method: "GET",
    path: "/api/v1/identity/sessions/tenant",
    permission: "identity.sessions.revoke",
  },
  {
    method: "POST",
    path: "/api/v1/identity/sessions/:id/revoke",
    permission: "identity.sessions.revoke",
  },
  {
    method: "GET",
    path: "/api/v1/identity/roles",
    permission: "identity.roles.assign",
  },
  // PHASE-024 T4: the admin-assisted MFA reset (matrix §3.9
  // identity.mfa.admin_reset — the seeded key's first route).
  {
    method: "DELETE",
    path: "/api/v1/identity/users/:userId/mfa",
    permission: "identity.mfa.admin_reset",
  },
  // PHASE-024 T4: the plan-level MFA policy lever.
  {
    method: "PUT",
    path: "/api/v1/platform/plans/:key/mfa-policy",
    permission: "platform.plans.manage",
  },
  // PHASE-024 T11 (Journey H): the offboarding flow — tenant plane
  // (owner request/export/cancel) + platform plane (two-person execution,
  // legal hold, state read).
  {
    method: "POST",
    path: "/api/v1/tenancy/offboarding/request",
    permission: "tenancy.offboarding.execute",
  },
  {
    method: "POST",
    path: "/api/v1/tenancy/offboarding/export",
    permission: "tenancy.export.request",
  },
  {
    method: "POST",
    path: "/api/v1/tenancy/offboarding/cancel",
    permission: "tenancy.offboarding.execute",
  },
  {
    method: "POST",
    path: "/api/v1/platform/tenants/:id/offboard",
    permission: "platform.tenants.offboard",
  },
  {
    method: "PUT",
    path: "/api/v1/platform/tenants/:id/legal-hold",
    permission: "platform.tenants.offboard",
  },
  {
    method: "GET",
    path: "/api/v1/platform/tenants/:id/offboarding",
    permission: "platform.tenants.view",
  },
  // PHASE-024 T12: the support-access review report over a window.
  {
    method: "GET",
    path: "/api/v1/platform/support-sessions/review",
    permission: "platform.support.access",
  },
  {
    method: "POST",
    path: "/api/v1/identity/roles/clone-template",
    permission: "identity.roles.assign",
  },
  {
    method: "POST",
    path: "/api/v1/identity/roles/:id/grants",
    permission: "identity.roles.assign",
  },
  {
    method: "GET",
    path: "/api/v1/audit/events",
    permission: "audit.view",
  },
  // PHASE-024 T8: the tenant-admin CSV export (audit.view; audited E-04).
  {
    method: "GET",
    path: "/api/v1/audit/events/export",
    permission: "audit.view",
  },
  // PHASE-058 (W-139 — T-07, D-10 — G-09's own law: "read surface over
  // shipped infrastructure, no new ledger"): the field-level history
  // drawer — the per-record read rendering audit_events VERBATIM (the
  // append-only ledger's own rows, before/after payloads included) + the
  // per-field projection where the payload records it. ROUTE_PERMISSIONS
  // 1,494 → 1,495.
  {
    method: "GET",
    path: "/api/v1/audit/records/:entityType/:entityId/history",
    permission: "audit.view",
  },
  // PHASE-058 (W-140 — T-08, CR-28/G-01, dated 2026-12-09; the
  // 0187-seeded governance.dsr key — matrix §3.34): the GDPR/CCPA
  // data-subject-request register's session-plane family — the register
  // read (the SLA clocks render on every row), the intake (the subject
  // must resolve in this tenant; the due clock starts at receipt — the
  // GDPR Article 12 statutory window), the detail (the export artifact +
  // the anonymization evidence render verbatim), the export DELIVERABLE
  // (the per-subject JSON artifact rendered from the row), the identity
  // verification (the fulfillment's own floor), the start (the operator
  // takes the verified request), the honest REJECT terminal + the
  // subject's own WITHDRAWAL (both with the recorded reason), THE
  // FULFILLMENT SEAM (the request's own type decides: the export · the
  // INV-042 anonymization erase · the rectification record), and the
  // subject-level legal-hold pair (INV-042's supremacy — the reason
  // recorded on both moves). Every route feature-gated on
  // governance.suite (the 0187-seeded flag — business/enterprise,
  // starter none).
  // ROUTE_PERMISSIONS 1,495 → 1,506.
  {
    method: "GET",
    path: "/api/v1/governance/dsr",
    permission: "governance.dsr",
  },
  {
    method: "POST",
    path: "/api/v1/governance/dsr",
    permission: "governance.dsr",
  },
  {
    method: "GET",
    path: "/api/v1/governance/dsr/:id",
    permission: "governance.dsr",
  },
  {
    method: "GET",
    path: "/api/v1/governance/dsr/:id/export",
    permission: "governance.dsr",
  },
  {
    method: "POST",
    path: "/api/v1/governance/dsr/:id/verify",
    permission: "governance.dsr",
  },
  {
    method: "POST",
    path: "/api/v1/governance/dsr/:id/start",
    permission: "governance.dsr",
  },
  {
    method: "POST",
    path: "/api/v1/governance/dsr/:id/reject",
    permission: "governance.dsr",
  },
  {
    method: "POST",
    path: "/api/v1/governance/dsr/:id/withdraw",
    permission: "governance.dsr",
  },
  {
    method: "POST",
    path: "/api/v1/governance/dsr/:id/fulfill",
    permission: "governance.dsr",
  },
  {
    method: "POST",
    path: "/api/v1/governance/dsr/:id/legal-hold",
    permission: "governance.dsr",
  },
  {
    method: "POST",
    path: "/api/v1/governance/dsr/:id/legal-hold/clear",
    permission: "governance.dsr",
  },
  // PHASE-058 (W-141 — T-09, CR-28/G-02, dated 2026-12-09; the
  // 0187-seeded governance.consent key — matrix §3.34): the
  // marketing-consent register's session-plane family — the register
  // read (the purpose × channel matrix with the granted/withdrawn
  // timestamps + the evidence source), THE GRANT (the idempotent upsert:
  // the (contact, purpose, channel) row replaces its own record; the
  // evidence source REQUIRED — the GDPR demonstrability law), THE
  // WITHDRAWAL (the frozen evidence: withdrawn_at stamps the row, never
  // a delete; idempotent), and the contact's own matrix read (the
  // per-contact board the 041 suppression check reads). The suppression
  // itself is NOT a route — it is the 041 outbox's enqueue hook (the
  // ADDITIVE filter class of the W-121 channel-declaration law: absent
  // consent rows NEVER widen an existing behavior). Every route
  // feature-gated on governance.suite.
  // ROUTE_PERMISSIONS 1,506 → 1,510.
  {
    method: "GET",
    path: "/api/v1/governance/consent",
    permission: "governance.consent",
  },
  {
    method: "POST",
    path: "/api/v1/governance/consent",
    permission: "governance.consent",
  },
  {
    method: "POST",
    path: "/api/v1/governance/consent/:id/withdraw",
    permission: "governance.consent",
  },
  {
    method: "GET",
    path: "/api/v1/governance/consent/contacts/:contactId",
    permission: "governance.consent",
  },
  // PHASE-058 (W-142 — T-10, CR-28/G-03, dated 2026-12-09; the
  // 0187-seeded governance.retention key — matrix §3.34): the retention
  // register's session-plane family — the register read (the periods +
  // the actions + the legal-hold flags + the last dry-run/run counts),
  // the policy create (THE INV-042 VALIDATION SEAM: the journal-bearing
  // classes pinned to ANONYMIZE — PURGE refuses typed), the period +
  // notes PATCH (the class/action immutable — the INV-042 floor never
  // re-opens), the suspend/resume pair (the honest terminal — a policy
  // is suspended, never dropped), THE DRY-RUN PREVIEW (the counts
  // recorded + audited — the tenant sees what would happen BEFORE any
  // automation runs), THE EXECUTION (the run-now button — the scheduled
  // sweep rides the SAME implementation), and the legal-hold pair
  // (INV-042's supremacy — the reason recorded on both moves). Every
  // route feature-gated on governance.suite.
  // ROUTE_PERMISSIONS 1,510 → 1,519.
  {
    method: "GET",
    path: "/api/v1/governance/retention",
    permission: "governance.retention",
  },
  {
    method: "POST",
    path: "/api/v1/governance/retention",
    permission: "governance.retention",
  },
  {
    method: "PATCH",
    path: "/api/v1/governance/retention/:id",
    permission: "governance.retention",
  },
  {
    method: "POST",
    path: "/api/v1/governance/retention/:id/suspend",
    permission: "governance.retention",
  },
  {
    method: "POST",
    path: "/api/v1/governance/retention/:id/resume",
    permission: "governance.retention",
  },
  {
    method: "POST",
    path: "/api/v1/governance/retention/:id/dry-run",
    permission: "governance.retention",
  },
  {
    method: "POST",
    path: "/api/v1/governance/retention/:id/run",
    permission: "governance.retention",
  },
  {
    method: "POST",
    path: "/api/v1/governance/retention/:id/legal-hold",
    permission: "governance.retention",
  },
  {
    method: "POST",
    path: "/api/v1/governance/retention/:id/legal-hold/clear",
    permission: "governance.retention",
  },
  // PHASE-058 (W-143 — T-11, CR-28/G-05, dated 2026-12-09; the
  // 0187-seeded governance.audit key — matrix §3.34): the internal-audit
  // register's session-plane family — the register read (the kind +
  // parent filters: the programs, their engagements, the engagements'
  // findings), the record read, the kind-discriminated create (THE
  // DEPTH-LADDER SEAM: PROGRAM → ENGAGEMENT → FINDING — the parent's own
  // kind validates the ladder), the mutable-fields PATCH, and the
  // ladders' own status endpoint (the program ladder PLANNED → ACTIVE →
  // COMPLETED | CANCELLED; the finding ladder OPEN → IN_PROGRESS →
  // CLOSED — CLOSED stamps closed_at). Every route feature-gated on
  // governance.suite. ROUTE_PERMISSIONS 1,519 → 1,524.
  {
    method: "GET",
    path: "/api/v1/governance/audit",
    permission: "governance.audit",
  },
  {
    method: "GET",
    path: "/api/v1/governance/audit/:id",
    permission: "governance.audit",
  },
  {
    method: "POST",
    path: "/api/v1/governance/audit",
    permission: "governance.audit",
  },
  {
    method: "PATCH",
    path: "/api/v1/governance/audit/:id",
    permission: "governance.audit",
  },
  {
    method: "POST",
    path: "/api/v1/governance/audit/:id/status",
    permission: "governance.audit",
  },
  // PHASE-058 (W-143 — T-11, CR-28/G-06, dated 2026-12-09; the
  // 0187-seeded governance.risk key — matrix §3.34): the corporate-risk
  // register's session-plane family — the register read (the status
  // filter + THE DUE-FOR-REVIEW filter: the L1-18 binding's own surface,
  // the review cycles feeding the audit program), the entry read, the
  // create (the 1..5 axes + the treatment ladder + the review cycle),
  // the axes/mitigation/treatment PATCH, the status ladder, and THE
  // REVIEW ACT (the recorded review bumps the due axis by the cycle).
  // Every route feature-gated on governance.suite.
  // ROUTE_PERMISSIONS 1,524 → 1,530.
  {
    method: "GET",
    path: "/api/v1/governance/risk",
    permission: "governance.risk",
  },
  {
    method: "GET",
    path: "/api/v1/governance/risk/:id",
    permission: "governance.risk",
  },
  {
    method: "POST",
    path: "/api/v1/governance/risk",
    permission: "governance.risk",
  },
  {
    method: "PATCH",
    path: "/api/v1/governance/risk/:id",
    permission: "governance.risk",
  },
  {
    method: "POST",
    path: "/api/v1/governance/risk/:id/status",
    permission: "governance.risk",
  },
  {
    method: "POST",
    path: "/api/v1/governance/risk/:id/review",
    permission: "governance.risk",
  },
  // PHASE-058 (W-143 — T-11, CR-28/G-07, dated 2026-12-09; the
  // 0187-seeded governance.fraud key — matrix §3.34): the deterministic
  // fraud engine's session-plane family — the rules register read + the
  // rule read + the rule create (the params' CLOSED shape at this seam
  // — deterministic only, the 064 fence: no AI here) + the rule PATCH
  // (params · schedule · severity · the active flag) + THE EVALUATION
  // (the run-now button — the scheduled sweep rides the SAME
  // implementation), and the case queue's read + the investigation
  // assignment + the case ladder (the disposition floor at the DISPOSED
  // terminal — the honest terminal, no DELETE). Every route
  // feature-gated on governance.suite. ROUTE_PERMISSIONS 1,530 →
  // 1,539.
  {
    method: "GET",
    path: "/api/v1/governance/fraud/rules",
    permission: "governance.fraud",
  },
  {
    method: "GET",
    path: "/api/v1/governance/fraud/rules/:id",
    permission: "governance.fraud",
  },
  {
    method: "POST",
    path: "/api/v1/governance/fraud/rules",
    permission: "governance.fraud",
  },
  {
    method: "PATCH",
    path: "/api/v1/governance/fraud/rules/:id",
    permission: "governance.fraud",
  },
  {
    method: "POST",
    path: "/api/v1/governance/fraud/rules/:id/evaluate",
    permission: "governance.fraud",
  },
  {
    method: "GET",
    path: "/api/v1/governance/fraud/cases",
    permission: "governance.fraud",
  },
  {
    method: "GET",
    path: "/api/v1/governance/fraud/cases/:id",
    permission: "governance.fraud",
  },
  {
    method: "POST",
    path: "/api/v1/governance/fraud/cases/:id/assign",
    permission: "governance.fraud",
  },
  {
    method: "POST",
    path: "/api/v1/governance/fraud/cases/:id/status",
    permission: "governance.fraud",
  },
  // PHASE-058 (W-144 — T-12, CR-28/G-10, dated 2026-12-09; the
  // 0187-seeded governance.sod key — matrix §3.34): the real SoD matrix
  // beyond SELF_APPROVAL_BLOCKED — the matrix read (the pairs, the
  // severities, the compensating controls, the exceptions with their
  // lapses), the rule create (the pair floor — one rule per pair per
  // tenant), the rule PATCH (the pair IMMUTABLE — a different pair is a
  // different rule), THE EXCEPTION APPROVAL PATH (the approver + the
  // reason + the strictly-future expiry — an expired entry never counts
  // at evaluation), and THE ASSIGNMENT ACT at the users-service seam
  // (the role change, evaluated against the ACTIVE matrix BEFORE the
  // grant lands — a BLOCKING pair with no unexpired exception refuses
  // typed WITH THE READABLE EXPLANATION, the acceptance #7 law). Every
  // route feature-gated on governance.suite. ROUTE_PERMISSIONS 1,539 →
  // 1,544.
  {
    method: "GET",
    path: "/api/v1/governance/sod/rules",
    permission: "governance.sod",
  },
  {
    method: "POST",
    path: "/api/v1/governance/sod/rules",
    permission: "governance.sod",
  },
  {
    method: "PATCH",
    path: "/api/v1/governance/sod/rules/:id",
    permission: "governance.sod",
  },
  {
    method: "POST",
    path: "/api/v1/governance/sod/rules/:id/exceptions",
    permission: "governance.sod",
  },
  {
    method: "POST",
    path: "/api/v1/governance/sod/assignments/:membershipId",
    permission: "governance.sod",
  },
  // PHASE-058 (W-145 — T-13, CR-28/UX-19+PP-28, dated 2026-12-09; the
  // 0187-seeded governance.signatures key — matrix §3.34): the
  // audit-grade e-signature register's session-plane family — the
  // register read (the status + doc filters), the request read + THE
  // APPEND-ONLY EVIDENCE LEDGER, the request create (the document hash
  // anchor + the derived signer resolution + the SENT evidence event),
  // THE VIEWED HOP (the hash re-verification at every event), THE
  // SIGNATURE (the re-verification + the signing-authority record +
  // the completed_at stamp), THE DECLINED TERMINAL (the honest
  // refusal), and THE VISIBLE VERIFICATION READ (the honest banner's
  // backend — the stored hash vs the current hash, no state change).
  // Audit-grade e-signature — NEVER a licensed trust-service signature.
  // Every route feature-gated on governance.suite. ROUTE_PERMISSIONS
  // 1,544 → 1,551.
  {
    method: "GET",
    path: "/api/v1/governance/signatures",
    permission: "governance.signatures",
  },
  {
    method: "GET",
    path: "/api/v1/governance/signatures/:id",
    permission: "governance.signatures",
  },
  {
    method: "POST",
    path: "/api/v1/governance/signatures",
    permission: "governance.signatures",
  },
  {
    method: "POST",
    path: "/api/v1/governance/signatures/:id/viewed",
    permission: "governance.signatures",
  },
  {
    method: "POST",
    path: "/api/v1/governance/signatures/:id/sign",
    permission: "governance.signatures",
  },
  {
    method: "POST",
    path: "/api/v1/governance/signatures/:id/decline",
    permission: "governance.signatures",
  },
  {
    method: "GET",
    path: "/api/v1/governance/signatures/:id/verify",
    permission: "governance.signatures",
  },
  // PHASE-058 (W-146 — T-13b, CR-46 L1-13/L1-17/L1-19, dated
  // 2026-12-09; the 0187-seeded governance.authority /
  // governance.resolutions / governance.contracts keys — matrix §3.34):
  // the v3.1 registers' session-plane families — THE SIGNING-AUTHORITY
  // MATRIX (the consolidated role × document type × ceiling surface,
  // effective-dated, with the time-boxed delegation — the matrix read,
  // the rule create, the delegation set, and THE EVALUATION read the
  // workflow branching and the e-signature seam consume), THE BOARD
  // RESOLUTIONS (the register read, the create, THE APPEND-ONLY
  // AMENDMENT act, the status ladder), and THE CONTRACT OBLIGATIONS
  // (the register read with the due-within filter, the create with the
  // due/recurrence closed shape, the status ladder; the renewal alerts
  // ride the daily sweep). Every route feature-gated on
  // governance.suite. ROUTE_PERMISSIONS 1,551 → 1,562.
  {
    method: "GET",
    path: "/api/v1/governance/authority/rules",
    permission: "governance.authority",
  },
  {
    method: "POST",
    path: "/api/v1/governance/authority/rules",
    permission: "governance.authority",
  },
  {
    method: "POST",
    path: "/api/v1/governance/authority/rules/:id/delegation",
    permission: "governance.authority",
  },
  {
    method: "GET",
    path: "/api/v1/governance/authority/evaluate",
    permission: "governance.authority",
  },
  {
    method: "GET",
    path: "/api/v1/governance/resolutions",
    permission: "governance.resolutions",
  },
  {
    method: "POST",
    path: "/api/v1/governance/resolutions",
    permission: "governance.resolutions",
  },
  {
    method: "POST",
    path: "/api/v1/governance/resolutions/:id/amend",
    permission: "governance.resolutions",
  },
  {
    method: "POST",
    path: "/api/v1/governance/resolutions/:id/status",
    permission: "governance.resolutions",
  },
  {
    method: "GET",
    path: "/api/v1/governance/contracts",
    permission: "governance.contracts",
  },
  {
    method: "POST",
    path: "/api/v1/governance/contracts",
    permission: "governance.contracts",
  },
  {
    method: "POST",
    path: "/api/v1/governance/contracts/:id/status",
    permission: "governance.contracts",
  },
  // PHASE-059 (W-154 — T-02, CR-29/H-19, dated 2026-12-09; the
  // 0195-seeded platform.backups key — matrix §3.35): the per-tenant
  // backup/restore console's session-plane family — the snapshot job
  // create (full or entity-scoped over the documented catalog), the
  // tenant's job register board, the job detail (the recorded timings
  // + the drift evidence), the QUEUED cancel act, and THE RECORDED
  // DRILL LAUNCH (provisions the disposable sandbox drill tenant,
  // restores the artifact, re-exports the target, reconciles row/sum
  // parity — H-19 closes on the recorded evidence, never a
  // configuration claim). platform_admin ONLY (the 0060 law — the key
  // is never tenant-assignable); the rows are reached through the
  // per-operation tenant scoping, never a blanket GUC.
  // ROUTE_PERMISSIONS 1,562 → 1,567.
  {
    method: "POST",
    path: "/api/v1/platform/backups",
    permission: "platform.backups",
  },
  {
    method: "GET",
    path: "/api/v1/platform/backups",
    permission: "platform.backups",
  },
  {
    method: "GET",
    path: "/api/v1/platform/backups/:id",
    permission: "platform.backups",
  },
  {
    method: "POST",
    path: "/api/v1/platform/backups/:id/cancel",
    permission: "platform.backups",
  },
  {
    method: "POST",
    path: "/api/v1/platform/backups/:id/drill",
    permission: "platform.backups",
  },
  // PHASE-059 (W-155 — T-03, CR-29/TB-32, dated 2026-12-09; the
  // 0195-seeded platform.exports key — matrix §3.35): the full-data
  // export bundle console's session-plane family — the portability job
  // create (JSON | CSV | BOTH per class over the documented catalog —
  // the W-154 substrate shared), the tenant's register board, the job
  // detail (the entity-counts evidence), the QUEUED cancel act, and THE
  // DOWNLOAD presign (the A11 tenant-prefix law — the URL can never
  // fetch another tenant's object). platform_admin ONLY (the 0060
  // law); TB-32's reconstruction proof lives in the wave's own DB spec
  // (the fresh-tenant rebuild reconciled against the register's own
  // evidence).
  // ROUTE_PERMISSIONS 1,567 → 1,572.
  {
    method: "POST",
    path: "/api/v1/platform/exports",
    permission: "platform.exports",
  },
  {
    method: "GET",
    path: "/api/v1/platform/exports",
    permission: "platform.exports",
  },
  {
    method: "GET",
    path: "/api/v1/platform/exports/:id",
    permission: "platform.exports",
  },
  {
    method: "POST",
    path: "/api/v1/platform/exports/:id/cancel",
    permission: "platform.exports",
  },
  {
    method: "GET",
    path: "/api/v1/platform/exports/:id/download",
    permission: "platform.exports",
  },
  // PHASE-059 (W-157 — T-05, CR-29/PL-13, dated 2026-12-10; the
  // 0195-seeded platform.quotas key — matrix §3.35): the quota console's
  // session-plane family — the tenant's quota detail (the register row +
  // the utilization bands), the operator's config update (limits/
  // enabled/policy/threshold — audited; the counters never touched), the
  // usage sweep run-now (the SAME implementation the scheduled job
  // rides), and THE EVIDENCE EXPORT (`platform.quota-usage` through the
  // reporting engine — the operator plane: the admin's own session
  // permission set + the platformDriven exemption; never blocked by the
  // tenant's budget, never consuming it) + the backup-history evidence
  // export on the platform.backups key (the same operator plane).
  // platform_admin ONLY (the 0060 law).
  // ROUTE_PERMISSIONS 1,572 → 1,577.
  {
    method: "GET",
    path: "/api/v1/platform/quotas/:tenantId",
    permission: "platform.quotas",
  },
  {
    method: "PATCH",
    path: "/api/v1/platform/quotas/:tenantId",
    permission: "platform.quotas",
  },
  {
    method: "POST",
    path: "/api/v1/platform/quotas/sweep",
    permission: "platform.quotas",
  },
  {
    method: "POST",
    path: "/api/v1/platform/quotas/:tenantId/export",
    permission: "platform.quotas",
  },
  {
    method: "POST",
    path: "/api/v1/platform/backups/:tenantId/export",
    permission: "platform.backups",
  },
  // PHASE-059 (W-159 — T-07, CR-29/PL-05, dated 2026-12-10; the
  // 0195-seeded platform.jobs key — matrix §3.35): the background-jobs
  // console's session-plane family over pg-boss (the queue of record;
  // the engine itself never modified): the queue board (the catalog +
  // the live per-state counts — reads walk the boss schema's own
  // tables), the dead-letter inspection list (the queue's FAILED
  // rows), the single-job inspection, and THE RETRY ACT (pg-boss's
  // own API surface — never a raw UPDATE on boss tables; every act
  // audited on the platform ledger). platform_admin ONLY (the 0060
  // law); the web plane carries the platform.ops_console feature key
  // (the documented entitlement/authorization divergence — matrix
  // §3.35).
  // ROUTE_PERMISSIONS 1,577 → 1,581.
  {
    method: "GET",
    path: "/api/v1/platform/jobs/queues",
    permission: "platform.jobs",
  },
  {
    method: "GET",
    path: "/api/v1/platform/jobs/queues/:name/failed",
    permission: "platform.jobs",
  },
  {
    method: "GET",
    path: "/api/v1/platform/jobs/queues/:name/jobs/:id",
    permission: "platform.jobs",
  },
  {
    method: "POST",
    path: "/api/v1/platform/jobs/queues/:name/jobs/:id/retry",
    permission: "platform.jobs",
  },
  // PHASE-059 (W-161 — T-09, CR-29/PL-08, dated 2026-12-10; the
  // 0195-seeded platform.sandboxes key — matrix §3.35): the sandbox
  // lifecycle console's board read (every SANDBOX tenant with the live
  // state + the demo-data-purge evidence from the platform audit
  // ledger). platform_admin ONLY (the 0060 law); the 040 provisioning
  // routes stand untouched on their own platform.subscriptions.manage
  // key — this is the EXPIRY plane's board, never a second provisioning
  // surface. The web plane carries the platform.ops_console feature key
  // (the W-159 precedent's documented divergence).
  // ROUTE_PERMISSIONS 1,581 → 1,582.
  {
    method: "GET",
    path: "/api/v1/platform/sandboxes",
    permission: "platform.sandboxes",
  },
  // PHASE-065 (W-280 — T-13, D-20 THE CONVERSION LAW, dated 2026-12-18):
  // THE SANDBOX→PAID CONVERSION WIZARD — the platform console's guided
  // migration act over the 0060 SANDBOX plane (D-20's own letter: the
  // dry-run verification + the cutover through the EXISTING provisioning
  // seam — EntitlementsService.assignPlan, the platform-console
  // assignPlan act's own shape, never a second provisioning path):
  // POST /api/v1/platform/sandboxes/:id/convert/preview — THE DRY-RUN
  // (a pure read: the eligibility verdict + the honest blocker list +
  // the three quota checks [users/branches/warehouses vs the target
  // plan's limits — the §8 downgradeBlockers shape, read on the
  // platform scope] + the entitlement diff preview [grants + drops] +
  // the demo-data state + the PLACEHOLDER ⚠ OQ-002 price preview) ·
  // POST /api/v1/platform/sandboxes/:id/convert — THE CUTOVER (the
  // guarded kind transition SANDBOX → STANDARD + the three 0060
  // sandbox columns cleared [the CHECK constraint's own law] + the
  // plan assignment + the platform audit row "platform.sandbox.
  // converted"; refused typed when the dry-run carries blockers).
  // Both on the SAME 0195-seeded platform.sandboxes key the board
  // rides (matrix §3.35; platform_admin only — the 0060 law; zero new
  // permission keys, the drift 483 unchanged; the 040 provisioning
  // routes stand untouched on platform.subscriptions.manage).
  // ROUTE_PERMISSIONS 1,818 → 1,820 (+2 — the wizard's pair: the
  // dry-run preview + the cutover act).
  {
    method: "POST",
    path: "/api/v1/platform/sandboxes/:id/convert/preview",
    permission: "platform.sandboxes",
  },
  {
    method: "POST",
    path: "/api/v1/platform/sandboxes/:id/convert",
    permission: "platform.sandboxes",
  },
  // PHASE-059 (W-162 — T-10, CR-29/PL-19, dated 2026-12-10; the
  // 0195-seeded platform.status key — matrix §3.35): the status ops
  // console's session-plane family over the 0193 trust registers —
  // the components board (the uptime components + the SLA publication
  // rows), the incidents board (every incident — the dark ones too:
  // the operator's plane), and THE FIVE ACTS (the component create +
  // the component update (the publication lever), the incident manual
  // entry (D-10's own letter), the ladder transition (forward-only,
  // RESOLVED terminal), the append-with-stamp timeline entry — every
  // act audited on the platform ledger `platform.status.*`).
  // platform_admin ONLY (the 0060 law); the web plane carries the
  // platform.ops_console feature key (the W-159 precedent's documented
  // divergence); the PUBLIC page's read rides PUBLIC_ROUTES below
  // (the pre-session class — the 0198 definer projections).
  // ROUTE_PERMISSIONS 1,582 → 1,589.
  {
    method: "GET",
    path: "/api/v1/platform/status/components",
    permission: "platform.status",
  },
  {
    method: "POST",
    path: "/api/v1/platform/status/components",
    permission: "platform.status",
  },
  {
    method: "PATCH",
    path: "/api/v1/platform/status/components/:id",
    permission: "platform.status",
  },
  {
    method: "GET",
    path: "/api/v1/platform/status/incidents",
    permission: "platform.status",
  },
  {
    method: "POST",
    path: "/api/v1/platform/status/incidents",
    permission: "platform.status",
  },
  {
    method: "PATCH",
    path: "/api/v1/platform/status/incidents/:id",
    permission: "platform.status",
  },
  {
    method: "POST",
    path: "/api/v1/platform/status/incidents/:id/updates",
    permission: "platform.status",
  },
  // PHASE-059 (W-163 — T-11, CR-29/PL-20, D-11/D-12, dated 2026-12-10;
  // the 0195-seeded platform.support + platform.kb keys — matrix
  // §3.35): the support agent workspace + the KB authoring console —
  // the tickets board (every ticket, the urgent-first honest order),
  // the thread inspection (the append-only message ledger), the
  // ticket transition (the 0193 status ladder with the shape floors
  // the service stamps: RESOLVED ⇒ resolved_at, CLOSED ⇒ resolved_at +
  // closed_at — a closed ticket answered first; SPAM is a HUMAN act,
  // never an auto-drop), the assignment, the AGENT reply (the
  // first-response SLA stamp), the KB board, the DRAFT create (the
  // bilingual pair by construction), and the review-ladder transition
  // (PUBLISHED | ARCHIVED). Every act audited on the platform ledger
  // (`platform.support.*` / `platform.kb.*`). platform_admin ONLY (the
  // 0060 law); the web plane carries the platform.ops_console feature
  // key (the W-159 precedent's documented divergence); the PUBLIC
  // portal's rows ride PUBLIC_ROUTES below.
  // ROUTE_PERMISSIONS 1,589 → 1,597.
  {
    method: "GET",
    path: "/api/v1/platform/support/tickets",
    permission: "platform.support",
  },
  {
    method: "GET",
    path: "/api/v1/platform/support/tickets/:id",
    permission: "platform.support",
  },
  {
    method: "PATCH",
    path: "/api/v1/platform/support/tickets/:id",
    permission: "platform.support",
  },
  {
    method: "POST",
    path: "/api/v1/platform/support/tickets/:id/assign",
    permission: "platform.support",
  },
  {
    method: "POST",
    path: "/api/v1/platform/support/tickets/:id/messages",
    permission: "platform.support",
  },
  {
    method: "GET",
    path: "/api/v1/platform/kb/articles",
    permission: "platform.kb",
  },
  {
    method: "POST",
    path: "/api/v1/platform/kb/articles",
    permission: "platform.kb",
  },
  {
    method: "PATCH",
    path: "/api/v1/platform/kb/articles/:id",
    permission: "platform.kb",
  },
  // PHASE-059 (W-167 — T-15, CR-29/PL-12, dated 2026-12-11; the
  // 0195-seeded platform.finops key — matrix §3.35): the FinOps
  // console's session-plane family over the 0194 ingestion register —
  // the billing-export ingestion act (the documented CSV shape,
  // validation-first, idempotent on the natural key, append-only
  // evidence), the allocation board (the per-tenant/module views — the
  // shared pool split by the documented four-axis-mean formula over
  // the W-157 quota counters), and the evidence page (the register
  // read, keyset-paginated, the caller's chosen scope). Every act
  // audited on the platform ledger (`platform.finops.*`).
  // platform_admin ONLY (the 0060 law); the web plane carries the
  // platform.ops_console feature key (the W-159 precedent's documented
  // divergence); the tenant-facing allocation analytics ride the
  // governed `ops_finops` dataset in the 057 registry (D-17's dataset
  // law), never these routes.
  // ROUTE_PERMISSIONS 1,597 → 1,600.
  {
    method: "POST",
    path: "/api/v1/platform/finops/ingest",
    permission: "platform.finops",
  },
  {
    method: "GET",
    path: "/api/v1/platform/finops/allocation",
    permission: "platform.finops",
  },
  {
    method: "GET",
    path: "/api/v1/platform/finops/records",
    permission: "platform.finops",
  },
  // PHASE-059 (W-167 — T-15, CR-29/PL-17/TB-33, D-18; the
  // 0195-seeded platform.archival key — matrix §3.35): the cold-storage
  // archival console's session-plane family over the 0194 policy
  // register — the policy create (the entity class from the documented
  // export catalog + the retention years; the cutoff derived at the
  // DB's own clock), the register board, the cancel act (QUEUED rows
  // only), the sealed artifact's download presign (COMPLETED rows
  // only), and the restore-note act (recorded against a byte-verified
  // artifact only). Every act audited on the platform ledger
  // (`platform.archival.*`). THE ARCHIVAL LAW: the cold archive is an
  // ADDITIONAL copy — NO route deletes anything (the INV-042
  // discipline carried; the live rows stay untouched).
  // platform_admin ONLY (the 0060 law); the web plane carries the
  // platform.ops_console feature key (the W-159 precedent).
  // ROUTE_PERMISSIONS 1,600 → 1,605.
  {
    method: "POST",
    path: "/api/v1/platform/archival/jobs",
    permission: "platform.archival",
  },
  {
    method: "GET",
    path: "/api/v1/platform/archival/jobs/:tenantId",
    permission: "platform.archival",
  },
  {
    method: "POST",
    path: "/api/v1/platform/archival/jobs/:tenantId/:jobId/cancel",
    permission: "platform.archival",
  },
  {
    method: "POST",
    path: "/api/v1/platform/archival/jobs/:tenantId/:jobId/download",
    permission: "platform.archival",
  },
  {
    method: "POST",
    path: "/api/v1/platform/archival/jobs/:tenantId/:jobId/restore-note",
    permission: "platform.archival",
  },
  // -- PHASE-004: tenancy tenant-plane routes (matrix §3.9) ---------------
  {
    method: "GET",
    path: "/api/v1/tenancy/profile",
    permission: "tenancy.settings.manage",
  },
  // PHASE-059 (W-168 — T-16, D-19; keys-seed-first honored: the
  // tenancy.ip_allowlist.manage key seeded at migration 0200 in the SAME
  // increment these routes bind it): the tenant session-plane IP
  // allowlist's management family — the GET read (the tenant's own
  // entries verbatim) + the PUT whole-list replacement (the exact-match
  // law's editor: exact IPv4/IPv6 literals only, the empty list =
  // allow-all, CIDR refuses at the zod floor — never a silent parse).
  // The owner ONLY (the 0158 integration-admin class; the allowlist is
  // the lockout plane, hence its own key, never folded into
  // tenancy.settings.manage). ROUTE_PERMISSIONS 1,605 → 1,607.
  {
    method: "GET",
    path: "/api/v1/tenancy/ip-allowlist",
    permission: "tenancy.ip_allowlist.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/tenancy/ip-allowlist",
    permission: "tenancy.ip_allowlist.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/tenancy/profile",
    permission: "tenancy.settings.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tenancy/settings",
    permission: "tenancy.settings.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/tenancy/settings/:key",
    permission: "tenancy.settings.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tenancy/branches",
    permission: "tenancy.branches.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tenancy/branches",
    permission: "tenancy.branches.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/tenancy/branches/:id",
    permission: "tenancy.branches.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tenancy/onboarding/provision",
    permission: "tenancy.settings.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tenancy/support-sessions",
    permission: "tenancy.settings.manage",
  },
  {
    method: "DELETE",
    path: "/api/v1/tenancy/support-sessions/:id",
    permission: "tenancy.settings.manage",
  },
  // -- PHASE-004: platform console routes (matrix §3.10, S-07) -----------
  {
    method: "GET",
    path: "/api/v1/platform/tenants",
    permission: "platform.tenants.view",
  },
  // PHASE-025 T9d: the SLO/error-budget dashboard aggregate (MONITORING
  // §5). Gated by the existing platform read-only observation key — the
  // plan's "platform.admin.access" is NOT a seeded key (the seed + matrix
  // §3.10 carry exactly ten platform.* keys; the identity-flows DB spec
  // pins that set), so the truthful existing key for a cross-tenant
  // platform-ops read is platform.audit.view (no new keys this phase).
  {
    method: "GET",
    path: "/api/v1/platform/slo",
    permission: "platform.audit.view",
  },
  {
    method: "GET",
    path: "/api/v1/platform/tenants/:id",
    permission: "platform.tenants.view",
  },
  {
    method: "POST",
    path: "/api/v1/platform/tenants/:id/suspend",
    permission: "platform.tenants.suspend",
  },
  {
    method: "POST",
    path: "/api/v1/platform/tenants/:id/restore",
    permission: "platform.tenants.restore",
  },
  {
    method: "GET",
    path: "/api/v1/platform/tenants/:id/entitlements",
    permission: "platform.entitlements.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/tenants/:id/entitlements",
    permission: "platform.entitlements.manage",
  },
  {
    method: "DELETE",
    path: "/api/v1/platform/tenants/:id/entitlements/:featureKey",
    permission: "platform.entitlements.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/tenants/:id/plan",
    permission: "platform.subscriptions.manage",
  },
  {
    method: "GET",
    path: "/api/v1/platform/audit/events",
    permission: "platform.audit.view",
  },
  {
    method: "GET",
    path: "/api/v1/platform/tenants/:id/support-sessions",
    permission: "platform.support.access",
  },
  {
    method: "POST",
    path: "/api/v1/platform/tenants/:id/support-sessions",
    permission: "platform.support.access",
  },
  {
    method: "POST",
    path: "/api/v1/platform/tenants/:id/support-sessions/:sessionId/close",
    permission: "platform.support.access",
  },
  {
    method: "GET",
    path: "/api/v1/platform/tenants/:id/support-sessions/:sessionId/tenant-data/:resource",
    permission: "platform.support.access",
  },
  // -- PHASE-006: partners & items master data (matrix §3.6) -------------
  {
    method: "GET",
    path: "/api/v1/partners/partners",
    permission: "partners.view",
  },
  {
    method: "POST",
    path: "/api/v1/partners/partners",
    permission: "partners.create",
  },
  {
    method: "GET",
    path: "/api/v1/partners/partners/:id",
    permission: "partners.view",
  },
  {
    method: "PATCH",
    path: "/api/v1/partners/partners/:id",
    permission: "partners.update",
  },
  {
    method: "POST",
    path: "/api/v1/partners/partners/:id/kind",
    permission: "partners.update",
  },
  {
    method: "POST",
    path: "/api/v1/partners/partners/:id/archive",
    permission: "partners.archive",
  },
  {
    method: "GET",
    path: "/api/v1/partners/partners/:id/balance",
    permission: "partners.view",
  },
  {
    method: "GET",
    path: "/api/v1/partners/partners/:id/contacts",
    permission: "partners.view",
  },
  {
    method: "POST",
    path: "/api/v1/partners/partners/:id/contacts",
    permission: "partners.update",
  },
  {
    method: "GET",
    path: "/api/v1/partners/partners/:id/addresses",
    permission: "partners.view",
  },
  {
    method: "POST",
    path: "/api/v1/partners/partners/:id/addresses",
    permission: "partners.update",
  },
  {
    method: "GET",
    path: "/api/v1/partners/credit-terms",
    permission: "partners.view",
  },
  {
    method: "POST",
    path: "/api/v1/partners/credit-terms",
    permission: "partners.credit_terms.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/partners/credit-terms/:id",
    permission: "partners.credit_terms.manage",
  },
  {
    method: "POST",
    path: "/api/v1/partners/credit-check",
    permission: "partners.view",
  },
  {
    method: "GET",
    path: "/api/v1/partners/opening-balances",
    permission: "partners.view",
  },
  {
    method: "POST",
    path: "/api/v1/partners/opening-balances",
    permission: "partners.update",
  },
  {
    method: "GET",
    path: "/api/v1/partners/opening-balances/:id",
    permission: "partners.view",
  },
  {
    method: "PATCH",
    path: "/api/v1/partners/opening-balances/:id",
    permission: "partners.update",
  },
  {
    method: "GET",
    path: "/api/v1/partners/search",
    permission: "partners.view",
  },
  {
    method: "POST",
    path: "/api/v1/partners/partners/:id/attachments",
    permission: "files.upload",
  },
  {
    method: "GET",
    path: "/api/v1/partners/partners/:id/attachments",
    permission: "files.view",
  },
  {
    method: "POST",
    path: "/api/v1/partners/partners/:id/attachments/:attachmentId/archive",
    permission: "files.manage",
  },
  {
    method: "POST",
    path: "/api/v1/partners/opening-balances/:id/attachments",
    permission: "files.upload",
  },
  {
    method: "GET",
    path: "/api/v1/partners/opening-balances/:id/attachments",
    permission: "files.view",
  },
  {
    method: "GET",
    path: "/api/v1/items/items",
    permission: "items.view",
  },
  {
    method: "POST",
    path: "/api/v1/items/items",
    permission: "items.create",
  },
  {
    method: "GET",
    path: "/api/v1/items/items/:id",
    permission: "items.view",
  },
  {
    method: "PATCH",
    path: "/api/v1/items/items/:id",
    permission: "items.update",
  },
  {
    method: "POST",
    path: "/api/v1/items/items/:id/archive",
    permission: "items.archive",
  },
  // PHASE-015 T9 (items.composite_products): composite definitions.
  {
    method: "GET",
    path: "/api/v1/items/items/:id/components",
    permission: "items.view",
  },
  {
    method: "PUT",
    path: "/api/v1/items/items/:id/components",
    permission: "items.update",
  },
  {
    method: "GET",
    path: "/api/v1/items/item-categories",
    permission: "items.view",
  },
  {
    method: "POST",
    path: "/api/v1/items/item-categories",
    permission: "items.create",
  },
  {
    method: "PATCH",
    path: "/api/v1/items/item-categories/:id",
    permission: "items.update",
  },
  {
    method: "GET",
    path: "/api/v1/items/uoms",
    permission: "items.view",
  },
  {
    method: "POST",
    path: "/api/v1/items/uoms",
    permission: "items.create",
  },
  {
    method: "PATCH",
    path: "/api/v1/items/uoms/:id",
    permission: "items.update",
  },
  {
    method: "GET",
    path: "/api/v1/items/uom-conversions",
    permission: "items.view",
  },
  {
    method: "POST",
    path: "/api/v1/items/uom-conversions",
    permission: "items.create",
  },
  {
    method: "GET",
    path: "/api/v1/items/barcodes",
    permission: "items.view",
  },
  {
    method: "POST",
    path: "/api/v1/items/barcodes",
    permission: "items.update",
  },
  {
    method: "GET",
    path: "/api/v1/items/price-lists",
    permission: "items.view",
  },
  {
    method: "POST",
    path: "/api/v1/items/price-lists",
    permission: "items.price_lists.manage",
  },
  {
    method: "GET",
    path: "/api/v1/items/price-lists/:id",
    permission: "items.view",
  },
  {
    method: "PATCH",
    path: "/api/v1/items/price-lists/:id",
    permission: "items.price_lists.manage",
  },
  {
    method: "GET",
    path: "/api/v1/items/price-lists/:id/items",
    permission: "items.view",
  },
  {
    method: "POST",
    path: "/api/v1/items/price-lists/:id/items",
    permission: "items.price_lists.manage",
  },
  {
    method: "POST",
    path: "/api/v1/items/resolve-price",
    permission: "items.view",
  },
  {
    method: "GET",
    path: "/api/v1/items/search",
    permission: "items.view",
  },
  {
    method: "POST",
    path: "/api/v1/items/items/:id/attachments",
    permission: "files.upload",
  },
  {
    method: "GET",
    path: "/api/v1/items/items/:id/attachments",
    permission: "files.view",
  },
  {
    method: "POST",
    path: "/api/v1/items/items/:id/attachments/:attachmentId/archive",
    permission: "files.manage",
  },
  {
    method: "GET",
    path: "/api/v1/items/import-jobs",
    permission: "items.import.run",
  },
  {
    method: "POST",
    path: "/api/v1/items/import-jobs",
    permission: "items.import.run",
  },
  {
    method: "GET",
    path: "/api/v1/items/import-jobs/:id",
    permission: "items.import.run",
  },
  {
    method: "POST",
    path: "/api/v1/items/import-jobs/:id/commit",
    permission: "items.import.run",
  },
  {
    method: "POST",
    path: "/api/v1/items/export-jobs",
    permission: "items.import.run",
  },
  // -- PHASE-007: accounting core (matrix §3.1) ---------------------------
  {
    method: "GET",
    path: "/api/v1/accounting/accounts",
    permission: "accounting.accounts.view",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/accounts/:id",
    permission: "accounting.accounts.view",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/accounts",
    permission: "accounting.accounts.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/accounting/accounts/:id",
    permission: "accounting.accounts.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/accounts/:id/archive",
    permission: "accounting.accounts.archive",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/purposes",
    permission: "accounting.accounts.view",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/purposes",
    permission: "accounting.accounts.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/purposes/:key/supersede",
    permission: "accounting.accounts.manage",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/fiscal-years",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/fiscal-years/:id",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/fiscal-years/:id/periods",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/fiscal-years",
    permission: "accounting.fiscal_years.manage",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/periods/:id",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/periods/:id/soft-close",
    permission: "accounting.periods.soft_close",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/periods/:id/lock",
    permission: "accounting.periods.lock",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/periods/:id/reopen",
    permission: "accounting.periods.reopen",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/periods/:id/checklist",
    permission: "accounting.periods.soft_close",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/exchange-rates",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/exchange-rates",
    permission: "accounting.exchange_rates.manage",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/cost-centers",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/cost-centers",
    permission: "accounting.cost_centers.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/accounting/cost-centers/:id",
    permission: "accounting.cost_centers.manage",
  },
  // PHASE-053 (W-53 — T-04, dated 2026-12-02): the hierarchy surfaces —
  // the rollup read (the GL-view class) + the closure refresh (the
  // cost-center write class); both bind existing keys (zero new keys,
  // the drift stays 380).
  {
    method: "GET",
    path: "/api/v1/accounting/cost-centers/rollup",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/cost-centers/closure/refresh",
    permission: "accounting.cost_centers.manage",
  },
  // PHASE-053 (W-54 — T-05, dated 2026-12-02): the FX revaluation family
  // — the twelve routes bind the W-52-seeded accounting.revaluation.run
  // key (the 0142 §1 grants; zero new keys, the drift stays 380).
  {
    method: "GET",
    path: "/api/v1/accounting/fx-revaluation/exposure",
    permission: "accounting.revaluation.run",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/fx-revaluation/runs",
    permission: "accounting.revaluation.run",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/fx-revaluation/runs",
    permission: "accounting.revaluation.run",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/fx-revaluation/runs/:id",
    permission: "accounting.revaluation.run",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/fx-revaluation/runs/:id/submit",
    permission: "accounting.revaluation.run",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/fx-revaluation/runs/:id/approve",
    permission: "accounting.revaluation.run",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/fx-revaluation/runs/:id/reject",
    permission: "accounting.revaluation.run",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/fx-revaluation/runs/:id/post",
    permission: "accounting.revaluation.run",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/fx-revaluation/runs/:id/cancel",
    permission: "accounting.revaluation.run",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/fx-revaluation/hedges",
    permission: "accounting.revaluation.run",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/fx-revaluation/hedges",
    permission: "accounting.revaluation.run",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/fx-revaluation/hedges/:id/cancel",
    permission: "accounting.revaluation.run",
  },
  // PHASE-053 (W-53 — T-03, dated 2026-12-02): the analytic dimension
  // definitions' register — the four routes bind the W-52-seeded
  // accounting.dimensions.manage key (the 0142 §1 grants; zero new keys,
  // the drift stays 380 — the routes ledger's dated note at the landing
  // wave, the 0116 §1 keys-seed-first precedent).
  {
    method: "GET",
    path: "/api/v1/accounting/dimensions",
    permission: "accounting.dimensions.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/dimensions",
    permission: "accounting.dimensions.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/accounting/dimensions/:id",
    permission: "accounting.dimensions.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/accounting/accounts/:id/required-dimensions",
    permission: "accounting.dimensions.manage",
  },
  // PHASE-053 (W-55 — T-06, dated 2026-12-02): the segment statements'
  // family — the picker + the segment P&L + the indirect cash-flow slice
  // + the PP-05 period comparison, all four on the GL-view class (the
  // W-53 rollup precedent — statements are reads over the posted book);
  // zero new keys, the drift stays 380 = 380.
  {
    method: "GET",
    path: "/api/v1/accounting/statements/segments",
    permission: "accounting.journal_entries.view",
  },
  // PHASE-053 (W-58 — item 17, dated 2026-12-03): the dual-book family —
  // the book picker + the book-reconciliation report, both on the
  // statements' own viewing key (zero new keys, the drift stays 380 =
  // 380).
  {
    method: "GET",
    path: "/api/v1/accounting/statements/books",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/statements/book-reconciliation",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/statements/segment-pnl",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/statements/cash-flow",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/statements/compare",
    permission: "accounting.journal_entries.view",
  },
  // PHASE-053 (W-62 — T-12, dated 2026-12-04): the closing checklist +
  // group close family — the period close/compare plane's SEVEN routes,
  // all on the W-52-seeded accounting.periods.compare key (the 0142 §1
  // grants; zero new keys, the drift stays 380 = 380).
  {
    method: "GET",
    path: "/api/v1/accounting/periods/:periodId/closing-checklist",
    permission: "accounting.periods.compare",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/periods/:periodId/closing-checklist",
    permission: "accounting.periods.compare",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/closing-checklist/items",
    permission: "accounting.periods.compare",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/closing-checklist/items/:itemId/verify",
    permission: "accounting.periods.compare",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/closing-checklist/items/:itemId/waive",
    permission: "accounting.periods.compare",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/closing-checklist/:checklistId/close",
    permission: "accounting.periods.compare",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/closing/group-status",
    permission: "accounting.periods.compare",
  },
  // PHASE-053 (W-56 — T-07, dated 2026-12-02): the partner netting
  // family — the open-items read + the document lifecycle's eight
  // routes, all nine on the W-52-seeded accounting.netting.manage key
  // (the 0142 §1 grants; zero new keys, the drift stays 380 = 380).
  {
    method: "GET",
    path: "/api/v1/accounting/netting/open-items",
    permission: "accounting.netting.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/netting/documents",
    permission: "accounting.netting.manage",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/netting/documents",
    permission: "accounting.netting.manage",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/netting/documents/:id",
    permission: "accounting.netting.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/netting/documents/:id/submit",
    permission: "accounting.netting.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/netting/documents/:id/approve",
    permission: "accounting.netting.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/netting/documents/:id/reject",
    permission: "accounting.netting.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/netting/documents/:id/post",
    permission: "accounting.netting.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/netting/documents/:id/cancel",
    permission: "accounting.netting.manage",
  },
  // PHASE-053 (W-57 — T-08, dated 2026-12-03): the intercompany voucher
  // family — the document lifecycle's eight routes, all on the
  // W-52-seeded accounting.intercompany.manage key (the 0142 §1
  // grants; zero new keys, the drift stays 380 = 380).
  {
    method: "POST",
    path: "/api/v1/accounting/intercompany/vouchers",
    permission: "accounting.intercompany.manage",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/intercompany/vouchers",
    permission: "accounting.intercompany.manage",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/intercompany/vouchers/:id",
    permission: "accounting.intercompany.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/intercompany/vouchers/:id/submit",
    permission: "accounting.intercompany.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/intercompany/vouchers/:id/approve",
    permission: "accounting.intercompany.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/intercompany/vouchers/:id/reject",
    permission: "accounting.intercompany.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/intercompany/vouchers/:id/post",
    permission: "accounting.intercompany.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/intercompany/vouchers/:id/cancel",
    permission: "accounting.intercompany.manage",
  },
  // PHASE-053 (W-57 — item 18, dated 2026-12-03): the IC trade family —
  // the proposal + the links' lifecycle + the clearance statement,
  // all seven on the same accounting.intercompany.manage key (zero new
  // keys, the drift stays 380 = 380).
  {
    method: "POST",
    path: "/api/v1/accounting/intercompany/trade/propose",
    permission: "accounting.intercompany.manage",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/intercompany/trade/links",
    permission: "accounting.intercompany.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/intercompany/trade/links/:correlationKey/match",
    permission: "accounting.intercompany.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/intercompany/trade/links/:correlationKey/in-transit",
    permission: "accounting.intercompany.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/intercompany/trade/links/:correlationKey/received",
    permission: "accounting.intercompany.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/intercompany/trade/links/:correlationKey/cancel",
    permission: "accounting.intercompany.manage",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/intercompany/trade/clearance",
    permission: "accounting.intercompany.manage",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/numbering/assignments",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/gl/accounts",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/gl/accounts/:id/movements",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/gl/journal-register",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/gl/entries/:id",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/journal-entries",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/journal-entries/:id",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/journal-entries",
    permission: "accounting.journal_entries.create",
  },
  {
    method: "PATCH",
    path: "/api/v1/accounting/journal-entries/:id",
    permission: "accounting.journal_entries.create",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/journal-entries/:id/submit",
    permission: "accounting.journal_entries.create",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/journal-entries/:id/approve",
    permission: "accounting.journal_entries.approve",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/journal-entries/:id/post",
    permission: "accounting.journal_entries.post",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/journal-entries/:id/reverse",
    permission: "accounting.journal_entries.reverse",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/journal-entries/:id/cancel",
    permission: "accounting.journal_entries.create",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/journal-entries/:id/preview",
    permission: "accounting.journal_entries.approve",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/approvals/queue",
    permission: "accounting.journal_entries.approve",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/approval-policies",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/approval-policies",
    permission: "accounting.accounts.manage",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/recurring-journals",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/recurring-journals",
    permission: "accounting.journal_entries.create",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/recurring-journals/:id/status",
    permission: "accounting.journal_entries.create",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/recurring-journals/generate-due",
    permission: "accounting.journal_entries.post",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/opening-balances",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/opening-balances/:yearId/post",
    permission: "accounting.opening_balances.post",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/year-end-close/:yearId/execute",
    permission: "accounting.year_end_close.execute",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/year-end-close/:yearId/reverse",
    permission: "accounting.year_end_close.execute",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/reconciliation/run",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/reconciliation/runs",
    permission: "accounting.journal_entries.view",
  },
  // -- PHASE-008: treasury (matrix §3.4) ----------------------------------
  {
    method: "GET",
    path: "/api/v1/treasury/cash-accounts",
    permission: "treasury.accounts.view",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/cash-accounts",
    permission: "treasury.accounts.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/cash-accounts/:id",
    permission: "treasury.accounts.view",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/cash-accounts/:id/close",
    permission: "treasury.accounts.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/cash-accounts/:id/movements",
    permission: "treasury.accounts.view",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/petty-cash/:id",
    permission: "treasury.petty_cash.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/receipts",
    permission: "sales.receipts.view",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/receipts",
    permission: "sales.receipts.create",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/receipts/:id",
    permission: "sales.receipts.view",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/receipts/:id/submit",
    permission: "sales.receipts.create",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/receipts/:id/approve",
    permission: "sales.receipts.approve",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/receipts/:id/post",
    permission: "sales.receipts.approve",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/receipts/:id/reverse",
    permission: "sales.receipts.approve",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/receipts/:id/cancel",
    permission: "sales.receipts.create",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/receipts/:id/allocations",
    permission: "sales.receipts.view",
  },
  {
    method: "PUT",
    path: "/api/v1/treasury/receipts/:id/allocations",
    permission: "sales.receipts.create",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/payments",
    permission: "purchasing.payments.view",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/payments",
    permission: "purchasing.payments.create",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/payments/:id",
    permission: "purchasing.payments.view",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/payments/:id/submit",
    permission: "purchasing.payments.create",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/payments/:id/approve",
    permission: "purchasing.payments.approve",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/payments/:id/post",
    permission: "purchasing.payments.approve",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/payments/:id/reverse",
    permission: "purchasing.payments.approve",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/payments/:id/cancel",
    permission: "purchasing.payments.create",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/payments/:id/allocations",
    permission: "purchasing.payments.view",
  },
  {
    method: "PUT",
    path: "/api/v1/treasury/payments/:id/allocations",
    permission: "purchasing.payments.create",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/open-items",
    permission: "sales.receipts.view",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/allocations/suggest",
    permission: "sales.receipts.view",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/expense-categories",
    permission: "treasury.expenses.view",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/expense-categories",
    permission: "treasury.expenses.create",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/expenses",
    permission: "treasury.expenses.view",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/expenses",
    permission: "treasury.expenses.create",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/expenses/:id",
    permission: "treasury.expenses.view",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/expenses/:id/submit",
    permission: "treasury.expenses.create",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/expenses/:id/approve",
    permission: "treasury.expenses.approve",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/expenses/:id/post",
    permission: "treasury.expenses.approve",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/expenses/:id/cancel",
    permission: "treasury.expenses.create",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/cash-transfers",
    permission: "treasury.transfers.create",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/cash-transfers",
    permission: "treasury.transfers.create",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/cash-transfers/:id",
    permission: "treasury.transfers.create",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/cash-transfers/:id/submit",
    permission: "treasury.transfers.create",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/cash-transfers/:id/approve",
    permission: "treasury.transfers.approve",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/cash-transfers/:id/post",
    permission: "treasury.transfers.approve",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/cash-transfers/:id/cancel",
    permission: "treasury.transfers.create",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/shifts",
    permission: "treasury.shifts.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/shifts",
    permission: "treasury.shifts.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/shifts/:id",
    permission: "treasury.shifts.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/shifts/:id/capture",
    permission: "treasury.shifts.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/shifts/:id/close",
    permission: "treasury.shifts.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/shifts/:id/cancel",
    permission: "treasury.shifts.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/import-adapters",
    permission: "treasury.bank_reconciliation.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/bank-statements",
    permission: "treasury.bank_reconciliation.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/bank-statements/import",
    permission: "treasury.bank_reconciliation.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/bank-statements/:id",
    permission: "treasury.bank_reconciliation.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/bank-statements/:id/lines",
    permission: "treasury.bank_reconciliation.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/bank-statements/:id/auto-match",
    permission: "treasury.bank_reconciliation.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/bank-statements/:id/match",
    permission: "treasury.bank_reconciliation.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/bank-statements/:id/reconcile",
    permission: "treasury.bank_reconciliation.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/unmatched-aging",
    permission: "treasury.bank_reconciliation.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/reconciliation/cash-check",
    permission: "treasury.accounts.view",
  },

  // -- PHASE-009: tax (matrix §3.7) ---------------------------------------
  {
    method: "GET",
    path: "/api/v1/tax/packs",
    permission: "tax.returns.view",
  },
  {
    method: "GET",
    path: "/api/v1/tax/packs/:country",
    permission: "tax.returns.view",
  },
  {
    method: "GET",
    path: "/api/v1/tax/packs/:country/versions",
    permission: "tax.returns.view",
  },
  {
    method: "GET",
    path: "/api/v1/tax/packs/:country/preview",
    permission: "tax.returns.view",
  },
  {
    method: "POST",
    path: "/api/v1/tax/packs/:country/apply",
    permission: "tax.codes.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/tax-codes",
    permission: "tax.codes.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/tax-codes",
    permission: "tax.codes.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/tax-codes/:id",
    permission: "tax.codes.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/tax-codes/:id/archive",
    permission: "tax.codes.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/tax-registrations",
    permission: "tax.registrations.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/tax-registrations",
    permission: "tax.registrations.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/resolve-lines",
    permission: "tax.codes.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/vat-returns",
    permission: "tax.returns.view",
  },
  {
    method: "POST",
    path: "/api/v1/tax/vat-returns",
    permission: "tax.returns.prepare",
  },
  {
    method: "GET",
    path: "/api/v1/tax/vat-returns/:id",
    permission: "tax.returns.view",
  },
  {
    method: "POST",
    path: "/api/v1/tax/vat-returns/:id/prepare",
    permission: "tax.returns.prepare",
  },
  {
    method: "POST",
    path: "/api/v1/tax/vat-returns/:id/mark-filed",
    permission: "tax.returns.mark_filed",
  },
  {
    method: "POST",
    path: "/api/v1/tax/vat-returns/:id/export",
    permission: "tax.returns.prepare",
  },
  {
    method: "POST",
    path: "/api/v1/tax/reconciliation/vat-check",
    permission: "tax.returns.view",
  },
  {
    method: "GET",
    path: "/api/v1/tax/einvoicing/submissions",
    permission: "tax.einvoicing.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/einvoicing/submissions/:id",
    permission: "tax.einvoicing.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/einvoicing/adapters",
    permission: "tax.einvoicing.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/einvoicing/submissions",
    permission: "tax.einvoicing.manage",
  },
  // -- PHASE-023: operational registry + certificates + rollout (T1/T5/T13) --
  {
    method: "GET",
    path: "/api/v1/tax/einvoicing/registry/submissions",
    permission: "tax.einvoicing.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/einvoicing/funnel",
    permission: "tax.einvoicing.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/einvoicing/submissions/:id/resubmit",
    permission: "tax.einvoicing.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/einvoicing/certificates",
    permission: "tax.einvoicing.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/einvoicing/certificates/enroll",
    permission: "tax.einvoicing.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/einvoicing/settings",
    permission: "tax.einvoicing.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/einvoicing/settings/:adapterId",
    permission: "tax.einvoicing.manage",
  },
  // -- PHASE-037 (Blueprint v3.0 · CR-07; matrix §3.7): the ZATCA Phase-1
  // EIAS device registry + chain verification + the backfill dry-run/run.
  // One new key (tax.einvoicing.devices.manage — 248 → 249 zero-drift;
  // migration 0050 §5). BR-061: the routes never expose a registration
  // write — the status stays the NOT_REGISTERED Phase-2 placeholder.
  {
    method: "GET",
    path: "/api/v1/tax/zatca/devices",
    permission: "tax.einvoicing.devices.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/zatca/devices",
    permission: "tax.einvoicing.devices.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/zatca/devices/:id",
    permission: "tax.einvoicing.devices.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/tax/zatca/devices/:id",
    permission: "tax.einvoicing.devices.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/zatca/devices/:id/chain",
    permission: "tax.einvoicing.devices.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/zatca/devices/:id/verify",
    permission: "tax.einvoicing.devices.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/zatca/devices/:id/backfill/plan",
    permission: "tax.einvoicing.devices.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/zatca/devices/:id/backfill",
    permission: "tax.einvoicing.devices.manage",
  },
  // -- PHASE-054 (W-68 — T-03, dated 2026-12-02; matrix §3.7): the CIT
  // provision engine's six routes — the runs' listing/read plane on
  // tax.provisions.view + the worksheet's create/compute/verify/post
  // plane on tax.provisions.run (the 0152-seeded keys, both sides
  // together per the same-increment law; ROUTE_PERMISSIONS 1,333 →
  // 1,339, zero new keys — the drift stays 394). D-05: the verify route
  // is the compliance-matrix README §4 verification protocol's own
  // product surface — the rate profile's VERIFIED flip with its archived
  // official-source evidence (G-71's balanced accrual journals refuse
  // typed RATE_UNVERIFIED until then; the worksheet mode is the only
  // mode an unverified jurisdiction runs).
  {
    method: "GET",
    path: "/api/v1/tax/provisions",
    permission: "tax.provisions.view",
  },
  {
    method: "POST",
    path: "/api/v1/tax/provisions",
    permission: "tax.provisions.run",
  },
  {
    method: "GET",
    path: "/api/v1/tax/provisions/:id",
    permission: "tax.provisions.view",
  },
  {
    method: "POST",
    path: "/api/v1/tax/provisions/:id/compute",
    permission: "tax.provisions.run",
  },
  {
    method: "POST",
    path: "/api/v1/tax/provisions/:id/verify",
    permission: "tax.provisions.run",
  },
  {
    method: "POST",
    path: "/api/v1/tax/provisions/:id/post",
    permission: "tax.provisions.run",
  },
  // -- PHASE-054 (W-69 — T-04/T-06, dated 2026-12-03; matrix §3.7): the
  // declaration family's seventeen routes — the non-VAT declarations
  // (ZAKAT/CIT/EXCISE/STAMP worksheet + filing workflow prepare → verify
  // → file → archive through the WorkflowGateway, the 0154 trigger) on
  // tax.declarations.view/file + the excise positions + the stamp duty
  // registers feeds on tax.excise.manage/tax.stamp.manage (the
  // 0152-seeded keys, both sides together; ROUTE_PERMISSIONS 1,339 →
  // 1,356 (+17), zero new keys — the drift stays 394). INV-039: once
  // FILED the declaration is immutable (the store-guard WHERE law + the
  // typed TAX_DECLARATION_IMMUTABLE refusal).
  {
    method: "POST",
    path: "/api/v1/tax/declarations/zakat-worksheet",
    permission: "tax.declarations.file",
  },
  {
    method: "POST",
    path: "/api/v1/tax/declarations/cit",
    permission: "tax.declarations.file",
  },
  {
    method: "POST",
    path: "/api/v1/tax/declarations/excise",
    permission: "tax.declarations.file",
  },
  {
    method: "POST",
    path: "/api/v1/tax/declarations/stamp",
    permission: "tax.declarations.file",
  },
  {
    method: "GET",
    path: "/api/v1/tax/declarations",
    permission: "tax.declarations.view",
  },
  {
    method: "GET",
    path: "/api/v1/tax/declarations/:id",
    permission: "tax.declarations.view",
  },
  {
    method: "POST",
    path: "/api/v1/tax/declarations/:id/prepare",
    permission: "tax.declarations.file",
  },
  {
    method: "POST",
    path: "/api/v1/tax/declarations/:id/verify",
    permission: "tax.declarations.file",
  },
  {
    method: "POST",
    path: "/api/v1/tax/declarations/:id/reject",
    permission: "tax.declarations.file",
  },
  {
    method: "POST",
    path: "/api/v1/tax/declarations/:id/file",
    permission: "tax.declarations.file",
  },
  {
    method: "POST",
    path: "/api/v1/tax/declarations/:id/archive",
    permission: "tax.declarations.file",
  },
  {
    method: "GET",
    path: "/api/v1/tax/excise/positions",
    permission: "tax.excise.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/excise/positions",
    permission: "tax.excise.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/excise/positions/:id/deactivate",
    permission: "tax.excise.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/stamp/registers",
    permission: "tax.stamp.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/stamp/registers",
    permission: "tax.stamp.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/stamp/registers/:id/deactivate",
    permission: "tax.stamp.manage",
  },
  // -- PHASE-054 (W-70 — T-05, dated 2026-12-03; matrix §3.7): the WHT
  // rules engine's four routes — the rule register (list/register/
  // deactivate) + the certificates' own read on the 0152-seeded
  // tax.withholding.manage key (the deduction itself rides the supplier
  // invoice posting's own seam, never a route; ROUTE_PERMISSIONS
  // 1,356 → 1,360 (+4), zero new keys — the drift stays 394). G-72: the
  // WHT payable liability ALWAYS balances the deducted amounts (the
  // golden + the one-sided tamper + the over-application refusals).
  {
    method: "GET",
    path: "/api/v1/tax/withholding/rules",
    permission: "tax.withholding.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/withholding/rules",
    permission: "tax.withholding.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/withholding/rules/:id/deactivate",
    permission: "tax.withholding.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/withholding/certificates",
    permission: "tax.withholding.manage",
  },
  // -- PHASE-054 (W-71 — T-07, dated 2026-12-03; matrix §3.7): the tax
  // calendar's seven routes — the obligation definitions (list/register/
  // deactivate) + the obligations board + the materialization + the
  // completion/cancellation acts on the 0152-seeded tax.calendar.view/manage
  // keys (the reminder sweep rides the notifications writer — the `tax`
  // category's 22nd-member widening at 0155, never a route;
  // ROUTE_PERMISSIONS 1,360 → 1,367 (+7), zero new keys — the drift stays
  // 394). G-08: the completion tracking face (the filed-declaration link).
  {
    method: "GET",
    path: "/api/v1/tax/calendar/definitions",
    permission: "tax.calendar.view",
  },
  {
    method: "POST",
    path: "/api/v1/tax/calendar/definitions",
    permission: "tax.calendar.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/calendar/definitions/:id/deactivate",
    permission: "tax.calendar.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/calendar/obligations",
    permission: "tax.calendar.view",
  },
  {
    method: "POST",
    path: "/api/v1/tax/calendar/obligations/materialize",
    permission: "tax.calendar.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/calendar/obligations/:id/complete",
    permission: "tax.calendar.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/calendar/obligations/:id/cancel",
    permission: "tax.calendar.manage",
  },
  // PHASE-054 (W-73 — T-09, X-12/D-11; matrix §3.7): the SAF-T-style
  // audit-file export wizard's own act on the 0152-seeded key.
  {
    method: "POST",
    path: "/api/v1/tax/audit-file/exports",
    permission: "tax.audit_file.export",
  },
  // PHASE-054 (W-74 — R-05/IAS 33, the v3.2/CR-50 addition; matrix §3.7):
  // the equity share register + the EPS read — the IAS 33 weighted-
  // average computation's own evidence register (tenant-entered with
  // source evidence) on the provisions family's existing keys (the
  // statutory computation siblings on the corporate-compliance board;
  // zero new keys — the drift stays 394; ROUTE_PERMISSIONS 1,368 → 1,372).
  {
    method: "GET",
    path: "/api/v1/tax/equity/share-movements",
    permission: "tax.provisions.view",
  },
  {
    method: "POST",
    path: "/api/v1/tax/equity/share-movements",
    permission: "tax.provisions.run",
  },
  {
    method: "GET",
    path: "/api/v1/tax/equity/share-movements/:id",
    permission: "tax.provisions.view",
  },
  {
    method: "GET",
    path: "/api/v1/tax/equity/eps",
    permission: "tax.provisions.view",
  },
  // PHASE-054 (W-76 — T-11, X-08/D-14; matrix §3.7): the ZATCA-2 CSID
  // lifecycle's five routes — the recorded-enrollment surface (the
  // portal-issued material; the private key SEALED through the artifact
  // envelope + the files module) on the 0152-seeded key (zero new keys
  // — the drift stays 394; ROUTE_PERMISSIONS 1,372 → 1,377).
  {
    method: "POST",
    path: "/api/v1/tax/zatca/csid",
    permission: "tax.zatca.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/zatca/csid",
    permission: "tax.zatca.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/zatca/csid/:id",
    permission: "tax.zatca.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/zatca/csid/:id/activate",
    permission: "tax.zatca.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tax/zatca/csid/:id/revoke",
    permission: "tax.zatca.manage",
  },
  // PHASE-054 (W-77 — T-12, X-08/D-14; matrix §3.7): the ZATCA-2
  // clearance/reporting pipeline's three routes — the submission act
  // (the gated client + the REAL artifacts + the zatca_submissions state
  // machine) + the reads on the 0152-seeded key (zero new keys — the
  // drift stays 394; ROUTE_PERMISSIONS 1,377 → 1,380).
  {
    method: "POST",
    path: "/api/v1/tax/zatca/submissions",
    permission: "tax.zatca.submit",
  },
  {
    method: "GET",
    path: "/api/v1/tax/zatca/submissions",
    permission: "tax.zatca.submit",
  },
  {
    method: "GET",
    path: "/api/v1/tax/zatca/submissions/:id",
    permission: "tax.zatca.submit",
  },
  // PHASE-054 (W-78 — T-13, X-09/D-15; matrix §3.7): the Egypt ETA
  // submission pipeline's three routes — the mirror of the W-77 surface
  // (the submission act under the gated client over the documented stub
  // + the reads) on the 0152-seeded key (zero new keys — the drift
  // stays 394; ROUTE_PERMISSIONS 1,380 → 1,383).
  {
    method: "POST",
    path: "/api/v1/tax/eta/submissions",
    permission: "tax.eta.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/eta/submissions",
    permission: "tax.eta.manage",
  },
  {
    method: "GET",
    path: "/api/v1/tax/eta/submissions/:id",
    permission: "tax.eta.manage",
  },
  // -- PHASE-038 (Blueprint v3.0 · CR-08; matrix §3.16): the procurement
  // sourcing + supplier-collaboration surfaces — the RFQ negotiation loop
  // (H-11/P-01), quotes (P-02), comparison/award with the 3-bid floor
  // (BR-062) and BR-063's one-award-per-round, blanket agreements (P-03),
  // scorecards + approved items (P-04), advances + early-payment
  // discounts (G-33/G-34), CAPEX with the 028 guard (P-10/P-15), tender
  // intake (P-14). Seven keys (249 → 256 zero-drift; migration 0051 §9).
  // The SUPPLIER-FACING portal route is deliberately NOT here — it is the
  // PUBLIC_ROUTES surface (the token IS the credential; see below).
  { method: "GET", path: "/api/v1/purchasing/rfqs", permission: "purchasing.rfqs.read" },
  { method: "POST", path: "/api/v1/purchasing/rfqs", permission: "purchasing.rfqs.manage" },
  { method: "GET", path: "/api/v1/purchasing/rfqs/:id", permission: "purchasing.rfqs.read" },
  { method: "PATCH", path: "/api/v1/purchasing/rfqs/:id", permission: "purchasing.rfqs.manage" },
  { method: "POST", path: "/api/v1/purchasing/rfqs/:id/issue", permission: "purchasing.rfqs.manage" },
  { method: "POST", path: "/api/v1/purchasing/rfqs/:id/close", permission: "purchasing.rfqs.manage" },
  { method: "POST", path: "/api/v1/purchasing/rfqs/:id/cancel", permission: "purchasing.rfqs.manage" },
  { method: "GET", path: "/api/v1/purchasing/rfqs/:id/quotes", permission: "purchasing.rfqs.read" },
  { method: "POST", path: "/api/v1/purchasing/rfqs/:id/quotes", permission: "purchasing.rfqs.manage" },
  { method: "POST", path: "/api/v1/purchasing/rfqs/:id/portal-invites", permission: "purchasing.rfqs.manage" },
  { method: "POST", path: "/api/v1/purchasing/rfqs/:id/portal-invites/revoke", permission: "purchasing.rfqs.manage" },
  { method: "GET", path: "/api/v1/purchasing/rfqs/:id/comparison", permission: "purchasing.rfqs.read" },
  { method: "POST", path: "/api/v1/purchasing/rfqs/:id/comparison", permission: "purchasing.rfqs.manage" },
  { method: "POST", path: "/api/v1/purchasing/comparisons/:id/award", permission: "purchasing.rfqs.award" },
  { method: "POST", path: "/api/v1/purchasing/comparisons/:id/cancel", permission: "purchasing.rfqs.manage" },
  { method: "GET", path: "/api/v1/purchasing/blanket-orders", permission: "purchasing.rfqs.read" },
  { method: "POST", path: "/api/v1/purchasing/blanket-orders", permission: "purchasing.rfqs.manage" },
  { method: "GET", path: "/api/v1/purchasing/blanket-orders/:id", permission: "purchasing.rfqs.read" },
  { method: "POST", path: "/api/v1/purchasing/blanket-orders/:id/releases", permission: "purchasing.rfqs.manage" },
  { method: "POST", path: "/api/v1/purchasing/blanket-orders/:id/close", permission: "purchasing.rfqs.manage" },
  { method: "GET", path: "/api/v1/purchasing/supplier-ratings", permission: "purchasing.rfqs.read" },
  { method: "GET", path: "/api/v1/purchasing/supplier-ratings/:supplierId", permission: "purchasing.rfqs.read" },
  { method: "POST", path: "/api/v1/purchasing/supplier-ratings/:supplierId/recompute", permission: "purchasing.suppliers.rate" },
  { method: "GET", path: "/api/v1/purchasing/approved-supplier-items", permission: "purchasing.rfqs.read" },
  { method: "POST", path: "/api/v1/purchasing/approved-supplier-items", permission: "purchasing.rfqs.manage" },
  { method: "GET", path: "/api/v1/purchasing/supplier-advances", permission: "purchasing.rfqs.read" },
  { method: "POST", path: "/api/v1/purchasing/supplier-advances", permission: "purchasing.rfqs.manage" },
  { method: "POST", path: "/api/v1/purchasing/supplier-advances/:id/approve", permission: "purchasing.rfqs.manage" },
  { method: "POST", path: "/api/v1/purchasing/supplier-advances/:id/disburse", permission: "purchasing.rfqs.manage" },
  { method: "POST", path: "/api/v1/purchasing/supplier-advances/:id/apply", permission: "purchasing.rfqs.manage" },
  { method: "POST", path: "/api/v1/purchasing/supplier-advances/:id/cancel", permission: "purchasing.rfqs.manage" },
  { method: "GET", path: "/api/v1/purchasing/early-payment-discount-terms", permission: "purchasing.rfqs.read" },
  { method: "POST", path: "/api/v1/purchasing/early-payment-discount-terms", permission: "purchasing.rfqs.manage" },
  { method: "POST", path: "/api/v1/purchasing/early-payment-discount-terms/:id/approve", permission: "purchasing.rfqs.manage" },
  { method: "POST", path: "/api/v1/purchasing/early-payment-discount-captures", permission: "purchasing.rfqs.manage" },
  { method: "GET", path: "/api/v1/purchasing/capex-requests", permission: "purchasing.capex.read" },
  { method: "POST", path: "/api/v1/purchasing/capex-requests", permission: "purchasing.capex.manage" },
  { method: "GET", path: "/api/v1/purchasing/capex-requests/:id", permission: "purchasing.capex.read" },
  { method: "PATCH", path: "/api/v1/purchasing/capex-requests/:id", permission: "purchasing.capex.manage" },
  { method: "POST", path: "/api/v1/purchasing/capex-requests/:id/submit", permission: "purchasing.capex.manage" },
  { method: "POST", path: "/api/v1/purchasing/capex-requests/:id/approve", permission: "purchasing.capex.approve" },
  { method: "POST", path: "/api/v1/purchasing/capex-requests/:id/reject", permission: "purchasing.capex.approve" },
  { method: "POST", path: "/api/v1/purchasing/capex-requests/:id/cancel", permission: "purchasing.capex.manage" },
  { method: "GET", path: "/api/v1/purchasing/tender-intakes", permission: "purchasing.rfqs.read" },
  { method: "POST", path: "/api/v1/purchasing/tender-intakes", permission: "purchasing.rfqs.manage" },
  { method: "GET", path: "/api/v1/purchasing/tender-intakes/:id", permission: "purchasing.rfqs.read" },
  { method: "PATCH", path: "/api/v1/purchasing/tender-intakes/:id", permission: "purchasing.rfqs.manage" },
  { method: "POST", path: "/api/v1/purchasing/tender-intakes/:id/decide", permission: "purchasing.rfqs.manage" },
  { method: "POST", path: "/api/v1/purchasing/tender-intakes/:id/close", permission: "purchasing.rfqs.manage" },
  // PHASE-039 (0059; matrix §3.17): the supplier RMA mirror — the
  // return-to-vendor lifecycle to the G-38 debit note (SoD rides the
  // manage key's server-side gate).
  { method: "GET", path: "/api/v1/purchasing/returns", permission: "purchasing.rma.read" },
  { method: "POST", path: "/api/v1/purchasing/returns", permission: "purchasing.rma.manage" },
  { method: "GET", path: "/api/v1/purchasing/returns/:id", permission: "purchasing.rma.read" },
  { method: "POST", path: "/api/v1/purchasing/returns/:id/approve", permission: "purchasing.rma.manage" },
  { method: "POST", path: "/api/v1/purchasing/returns/:id/ship", permission: "purchasing.rma.manage" },
  { method: "POST", path: "/api/v1/purchasing/returns/:id/credit", permission: "purchasing.rma.manage" },
  { method: "POST", path: "/api/v1/purchasing/returns/:id/cancel", permission: "purchasing.rma.manage" },
  // PHASE-040 (0060; matrix §3.18): the data onboarding & migration toolkit
  // — the /imports hub surface (kind catalog, header preview, the direct-
  // upload slot, BR-066 dry-run → commit jobs, the bilingual error-report
  // export) and the saved-mapping CRUD (both directions). All under the
  // back-office hub key; the demo-data + sandbox routes land with T-06/T-07.
  { method: "GET", path: "/api/v1/imports/adapters", permission: "configuration.imports.manage" },
  { method: "GET", path: "/api/v1/imports/adapters/:key/template", permission: "configuration.imports.manage" },
  { method: "GET", path: "/api/v1/imports/kinds", permission: "configuration.imports.manage" },
  { method: "POST", path: "/api/v1/imports/preview-headers", permission: "configuration.imports.manage" },
  { method: "POST", path: "/api/v1/imports/uploads", permission: "configuration.imports.manage" },
  { method: "GET", path: "/api/v1/imports/jobs", permission: "configuration.imports.manage" },
  { method: "POST", path: "/api/v1/imports/jobs", permission: "configuration.imports.manage" },
  { method: "GET", path: "/api/v1/imports/jobs/:id", permission: "configuration.imports.manage" },
  { method: "POST", path: "/api/v1/imports/jobs/:id/commit", permission: "configuration.imports.manage" },
  { method: "GET", path: "/api/v1/imports/jobs/:id/error-report", permission: "configuration.imports.manage" },
  { method: "GET", path: "/api/v1/imports/mappings", permission: "configuration.imports.manage" },
  { method: "POST", path: "/api/v1/imports/mappings", permission: "configuration.imports.manage" },
  { method: "PATCH", path: "/api/v1/imports/mappings/:id", permission: "configuration.imports.manage" },
  { method: "DELETE", path: "/api/v1/imports/mappings/:id", permission: "configuration.imports.manage" },
  // PHASE-041 (0064; matrix §3.19): the communications hub — provider
  // selection + sealed credentials + per-market senders (T-03; the masked
  // catalog read and the audited write both ride the settings/communication
  // back-office key; per-channel tier-4 entitlement checks fire server-side
  // in the service at write time).
  { method: "GET", path: "/api/v1/communication/providers", permission: "communication.templates.manage" },
  { method: "PUT", path: "/api/v1/communication/providers", permission: "communication.templates.manage" },
  // PHASE-041 T-04 (FD-30): the tenant template hub — the effective list
  // (overrides + builtin fallbacks), the audited upsert/delete, and the
  // fail-closed render preview.
  { method: "GET", path: "/api/v1/communication/templates", permission: "communication.templates.manage" },
  { method: "POST", path: "/api/v1/communication/templates", permission: "communication.templates.manage" },
  { method: "DELETE", path: "/api/v1/communication/templates", permission: "communication.templates.manage" },
  { method: "POST", path: "/api/v1/communication/templates/preview", permission: "communication.templates.manage" },
  // PHASE-041 T-06 (TB-23): the preference matrix — the SELF plane
  // (authenticated-only, the notification_prefs precedent) and the
  // tenant-default plane (communication.preferences.manage).
  // (the self-plane entries themselves are SESSION_ROUTES — see the
  // notifications self plane at the file's session section).
  { method: "GET", path: "/api/v1/communication/preferences/defaults", permission: "communication.preferences.manage" },
  { method: "POST", path: "/api/v1/communication/preferences/defaults", permission: "communication.preferences.manage" },
  // PHASE-041 T-08 (UX-14/IN-16): the unified inbox — the per-partner
  // interaction timeline with filters + the call logging (owner +
  // accountant + sales — the sales/support surface).
  { method: "GET", path: "/api/v1/communication/inbox", permission: "communication.inbox.read" },
  { method: "POST", path: "/api/v1/communication/inbox/calls", permission: "communication.inbox.read" },
  { method: "PATCH", path: "/api/v1/communication/inbox/calls/:id", permission: "communication.inbox.read" },
  // PHASE-041 T-09 (IN-17/IN-18): the calendar connect — OAuth flow with
  // the anti-CSRF state + sealed tokens, task-event writes, and the
  // opt-in contacts sync with review-only proposals (never auto-merge).
  { method: "GET", path: "/api/v1/communication/calendar/status", permission: "communication.calendar.connect" },
  { method: "GET", path: "/api/v1/communication/calendar/connect/:provider", permission: "communication.calendar.connect" },
  { method: "POST", path: "/api/v1/communication/calendar/callback", permission: "communication.calendar.connect" },
  { method: "POST", path: "/api/v1/communication/calendar/events/task/:taskId", permission: "communication.calendar.connect" },
  { method: "POST", path: "/api/v1/communication/calendar/contacts/sync", permission: "communication.calendar.connect" },
  { method: "GET", path: "/api/v1/communication/calendar/contacts/proposals", permission: "communication.calendar.connect" },
  { method: "POST", path: "/api/v1/communication/calendar/contacts/proposals/:id/accept", permission: "communication.calendar.connect" },
  { method: "POST", path: "/api/v1/communication/calendar/contacts/proposals/:id/reject", permission: "communication.calendar.connect" },
  // PHASE-040 T-06 (matrix §3.18): the demo-data loader — the 13-template
  // catalog + status + the one-click seed (feature-gated platform.demo_data,
  // ALL plans — the recorded trial-enablement decision).
  { method: "GET", path: "/api/v1/onboarding/demo-data/templates", permission: "configuration.demo_data.manage" },
  { method: "GET", path: "/api/v1/onboarding/demo-data/status", permission: "configuration.demo_data.manage" },
  { method: "POST", path: "/api/v1/onboarding/demo-data", permission: "configuration.demo_data.manage" },
  // PHASE-040 T-07 (OA-05): the platform-plane sandbox provisioning —
  // platform staff only (PlatformScope), riding platform.subscriptions.
  // manage (the manual-plan-assignment family — never plan-gated, the
  // platform.payouts precedent).
  { method: "POST", path: "/api/v1/platform/sandbox-tenants", permission: "platform.subscriptions.manage" },
  { method: "GET", path: "/api/v1/platform/sandbox-tenants", permission: "platform.subscriptions.manage" },
  // -- PHASE-023 T8: commerce channels (sales.commerce.manage) ----------------
  {
    method: "GET",
    path: "/api/v1/sales/commerce/channels",
    permission: "sales.commerce.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/commerce/import",
    permission: "sales.commerce.manage",
  },
  {
    method: "GET",
    path: "/api/v1/sales/commerce/orders",
    permission: "sales.commerce.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/commerce/orders/:id/resolve",
    permission: "sales.commerce.manage",
  },
  // -- PHASE-023 T6: billing refund + payouts (platform plane) ----------------
  {
    method: "POST",
    path: "/api/v1/platform/billing/refund",
    permission: "platform.subscriptions.manage",
  },
  {
    method: "GET",
    path: "/api/v1/platform/billing/payouts",
    permission: "platform.subscriptions.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/billing/payouts/sync",
    permission: "platform.subscriptions.manage",
  },
  // -- PHASE-010: inventory (matrix §3.5) ----------------------------------
  {
    method: "GET",
    path: "/api/v1/inventory/warehouses",
    permission: "inventory.stock.view",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/warehouses",
    permission: "inventory.warehouses.manage",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/warehouses/:id",
    permission: "inventory.stock.view",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/warehouses/:id/update",
    permission: "inventory.warehouses.manage",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/warehouses/:id/deactivate",
    permission: "inventory.warehouses.manage",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/warehouses/:id/reactivate",
    permission: "inventory.warehouses.manage",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/item-warehouse-settings",
    permission: "inventory.warehouses.manage",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/stock",
    permission: "inventory.stock.view",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/availability",
    permission: "inventory.stock.view",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/moves",
    permission: "inventory.moves.view",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/receipts",
    permission: "inventory.receipts.create",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/issues",
    permission: "inventory.issues.create",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/adjustments",
    permission: "inventory.stock.view",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/adjustments",
    permission: "inventory.adjustments.create",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/adjustments/:id/post",
    permission: "inventory.adjustments.post",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/adjustments/:id/cancel",
    permission: "inventory.adjustments.create",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/transfers",
    permission: "inventory.transfers.view",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/transfers",
    permission: "inventory.transfers.create",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/transfers/:id",
    permission: "inventory.transfers.view",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/transfers/:id/lines",
    permission: "inventory.transfers.view",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/transfers/:id/dispatch",
    permission: "inventory.transfers.create",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/transfers/:id/receive",
    permission: "inventory.transfers.approve",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/transfers/:id/cancel",
    permission: "inventory.transfers.create",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/counts",
    permission: "inventory.counts.view",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/counts",
    permission: "inventory.counts.create",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/counts/:id",
    permission: "inventory.counts.view",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/counts/:id/lines",
    permission: "inventory.counts.view",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/counts/:id/enter",
    permission: "inventory.counts.create",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/counts/:id/submit",
    permission: "inventory.counts.create",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/counts/:id/recount",
    permission: "inventory.counts.create",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/counts/:id/approve",
    permission: "inventory.counts.approve",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/counts/:id/cancel",
    permission: "inventory.counts.create",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/batches",
    permission: "inventory.moves.view",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/batches",
    permission: "inventory.tracking.manage",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/batches/:id/write-off",
    permission: "inventory.tracking.manage",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/serials",
    permission: "inventory.moves.view",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/serials",
    permission: "inventory.tracking.manage",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/serials/:id/sale",
    permission: "inventory.moves.view",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/reservations",
    permission: "inventory.stock.view",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/reservations",
    permission: "inventory.stock.view",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/reservations/:id/release",
    permission: "inventory.stock.view",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/reservations/:id/consume",
    permission: "inventory.stock.view",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/reservations/sweep-expired",
    permission: "inventory.stock.view",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/reorder/run-scan",
    permission: "inventory.stock.view",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/reports/below-reorder",
    permission: "inventory.stock.view",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/reconciliation/stock-check",
    permission: "inventory.stock.view",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/items/:id/method-switch/preview",
    permission: "inventory.stock.view",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/items/:id/method-switch",
    permission: "inventory.items.method_switch",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/opening-stock/drafts",
    permission: "inventory.stock.view",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/opening-stock/post",
    permission: "inventory.adjustments.post",
  },
  // PHASE-044 (T-14): the WMS surface (matrix §3.21 — the eight 0071-seeded
  // keys; one per board). Locations/LPN + the bin-contents + INV-029
  // reconciliation reads ride inventory.wms.locations.
  {
    method: "GET",
    path: "/api/v1/inventory/wms/zones",
    permission: "inventory.wms.locations",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/zones",
    permission: "inventory.wms.locations",
  },
  {
    method: "PATCH",
    path: "/api/v1/inventory/wms/zones/:id",
    permission: "inventory.wms.locations",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/zones/:id/aisles",
    permission: "inventory.wms.locations",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/zones/:id/aisles",
    permission: "inventory.wms.locations",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/aisles/:id/racks",
    permission: "inventory.wms.locations",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/aisles/:id/racks",
    permission: "inventory.wms.locations",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/bins",
    permission: "inventory.wms.locations",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/bins/barcode/:barcode",
    permission: "inventory.wms.locations",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/bins/:id",
    permission: "inventory.wms.locations",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/bins",
    permission: "inventory.wms.locations",
  },
  {
    method: "PATCH",
    path: "/api/v1/inventory/wms/bins/:id",
    permission: "inventory.wms.locations",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/locations/tree",
    permission: "inventory.wms.locations",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/bin-contents",
    permission: "inventory.wms.locations",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/availability-by-bin",
    permission: "inventory.wms.locations",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/reconcile",
    permission: "inventory.wms.locations",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/lpns",
    permission: "inventory.wms.locations",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/lpns/:id/contents",
    permission: "inventory.wms.locations",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/lpns",
    permission: "inventory.wms.locations",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/lpns/:id/close",
    permission: "inventory.wms.locations",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/lpns/:id/bind",
    permission: "inventory.wms.locations",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/lpns/:id/move",
    permission: "inventory.wms.locations",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/serial-movements",
    permission: "inventory.tracking.serial_ledger",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/putaway/rules",
    permission: "inventory.wms.putaway",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/putaway/rules",
    permission: "inventory.wms.putaway",
  },
  {
    method: "PATCH",
    path: "/api/v1/inventory/wms/putaway/rules/:id",
    permission: "inventory.wms.putaway",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/putaway/tasks",
    permission: "inventory.wms.putaway",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/putaway/tasks/:id/label",
    permission: "inventory.wms.putaway",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/putaway/labels",
    permission: "inventory.wms.putaway",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/putaway/tasks/:id/assign",
    permission: "inventory.wms.putaway",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/putaway/tasks/:id/confirm",
    permission: "inventory.wms.putaway",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/putaway/tasks/:id/cancel",
    permission: "inventory.wms.putaway",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/pick-strategy/:warehouseId",
    permission: "inventory.wms.picking",
  },
  {
    method: "PUT",
    path: "/api/v1/inventory/wms/pick-strategy",
    permission: "inventory.wms.picking",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/pick-waves",
    permission: "inventory.wms.picking",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/pick-waves",
    permission: "inventory.wms.picking",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/pick-waves/:id",
    permission: "inventory.wms.picking",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/pick-waves/:id/tasks",
    permission: "inventory.wms.picking",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/pick-waves/:id/cluster-route",
    permission: "inventory.wms.picking",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/pick-waves/:id/release",
    permission: "inventory.wms.picking",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/pick-waves/:id/complete",
    permission: "inventory.wms.picking",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/pick-waves/:id/cancel",
    permission: "inventory.wms.picking",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/pick-tasks",
    permission: "inventory.wms.picking",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/pick-tasks/:id/assign",
    permission: "inventory.wms.picking",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/pick-tasks/:id/start",
    permission: "inventory.wms.picking",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/pick-tasks/:id/confirm",
    permission: "inventory.wms.picking",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/pick-tasks/:id/cancel",
    permission: "inventory.wms.picking",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/bin-contents/:id/transition",
    permission: "inventory.quarantine",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/cycle-count-schedules",
    permission: "inventory.cycle_counts",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/cycle-count-schedules",
    permission: "inventory.cycle_counts",
  },
  {
    method: "PATCH",
    path: "/api/v1/inventory/wms/cycle-count-schedules/:id",
    permission: "inventory.cycle_counts",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/cycle-count-schedules/:id/run",
    permission: "inventory.cycle_counts",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/cycle-count-documents",
    permission: "inventory.cycle_counts",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/cycle-count-documents",
    permission: "inventory.cycle_counts",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/cycle-count-documents/:id",
    permission: "inventory.cycle_counts",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/cycle-count-documents/:id/lines",
    permission: "inventory.cycle_counts",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/cycle-count-documents/:id/enter",
    permission: "inventory.cycle_counts",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/cycle-count-documents/:id/recount",
    permission: "inventory.cycle_counts",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/cycle-count-documents/:id/submit",
    permission: "inventory.cycle_counts",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/cycle-count-documents/:id/review",
    permission: "inventory.cycle_counts",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/cycle-count-documents/:id/approve",
    permission: "inventory.cycle_counts",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/cycle-count-documents/:id/cancel",
    permission: "inventory.cycle_counts",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/abc",
    permission: "inventory.abc",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/abc/recompute",
    permission: "inventory.abc",
  },
  {
    method: "GET",
    path: "/api/v1/inventory/wms/quarantine-board",
    permission: "inventory.quarantine",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/quarantine-board/:contentId/transition",
    permission: "inventory.quarantine",
  },
  {
    method: "POST",
    path: "/api/v1/inventory/wms/quarantine-board/:contentId/dispose",
    permission: "inventory.quarantine",
  },
  // PHASE-011 purchasing routes (matrix §3.3 exact keys). Payments' money
  // movement rides the PHASE-008 treasury routes (already keyed
  // purchasing.payments.*); this surface adds the AP-specific endpoints.
  {
    method: "GET",
    path: "/api/v1/purchasing/purchase-requests",
    permission: "purchasing.purchase_requests.view",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/purchase-requests",
    permission: "purchasing.purchase_requests.create",
  },
  {
    method: "GET",
    path: "/api/v1/purchasing/purchase-requests/:id",
    permission: "purchasing.purchase_requests.view",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/purchase-requests/:id/submit",
    permission: "purchasing.purchase_requests.create",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/purchase-requests/:id/approve",
    permission: "purchasing.purchase_requests.approve",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/purchase-requests/:id/reject",
    permission: "purchasing.purchase_requests.approve",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/purchase-requests/:id/cancel",
    permission: "purchasing.purchase_requests.create",
  },
  {
    method: "GET",
    path: "/api/v1/purchasing/purchase-orders",
    permission: "purchasing.purchase_orders.view",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/purchase-orders",
    permission: "purchasing.purchase_orders.create",
  },
  {
    method: "GET",
    path: "/api/v1/purchasing/purchase-orders/:id",
    permission: "purchasing.purchase_orders.view",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/purchase-orders/:id/submit",
    permission: "purchasing.purchase_orders.create",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/purchase-orders/:id/approve",
    permission: "purchasing.purchase_orders.approve",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/purchase-orders/:id/issue",
    permission: "purchasing.purchase_orders.approve",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/purchase-orders/:id/close",
    permission: "purchasing.purchase_orders.approve",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/purchase-orders/:id/cancel",
    permission: "purchasing.purchase_orders.create",
  },
  {
    method: "GET",
    path: "/api/v1/purchasing/goods-receipts",
    permission: "purchasing.goods_receipts.view",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/goods-receipts",
    permission: "purchasing.goods_receipts.create",
  },
  {
    method: "GET",
    path: "/api/v1/purchasing/goods-receipts/:id",
    permission: "purchasing.goods_receipts.view",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/goods-receipts/:id/post",
    permission: "purchasing.goods_receipts.approve",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/goods-receipts/:id/cancel",
    permission: "purchasing.goods_receipts.create",
  },
  {
    method: "GET",
    path: "/api/v1/purchasing/landed-costs",
    permission: "purchasing.goods_receipts.view",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/landed-costs",
    permission: "purchasing.goods_receipts.create",
  },
  // PHASE-015 T9 (purchasing.landed_costs full workflow): the read-only
  // allocation preview.
  {
    method: "POST",
    path: "/api/v1/purchasing/landed-costs/preview",
    permission: "purchasing.goods_receipts.view",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/landed-costs/:id/post",
    permission: "purchasing.goods_receipts.approve",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/landed-costs/:id/cancel",
    permission: "purchasing.goods_receipts.create",
  },
  {
    method: "GET",
    path: "/api/v1/purchasing/supplier-invoices",
    permission: "purchasing.supplier_invoices.view",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/supplier-invoices",
    permission: "purchasing.supplier_invoices.create",
  },
  {
    method: "GET",
    path: "/api/v1/purchasing/supplier-invoices/:id",
    permission: "purchasing.supplier_invoices.view",
  },
  {
    method: "GET",
    path: "/api/v1/purchasing/supplier-invoices/:id/match",
    permission: "purchasing.supplier_invoices.view",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/supplier-invoices/:id/match",
    permission: "purchasing.supplier_invoices.create",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/supplier-invoices/:id/submit",
    permission: "purchasing.supplier_invoices.create",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/supplier-invoices/:id/approve",
    permission: "purchasing.supplier_invoices.approve",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/supplier-invoices/:id/post",
    permission: "purchasing.supplier_invoices.post",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/supplier-invoices/:id/cancel",
    permission: "purchasing.supplier_invoices.create",
  },
  {
    method: "GET",
    path: "/api/v1/purchasing/debit-notes",
    permission: "purchasing.debit_notes.view",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/debit-notes",
    permission: "purchasing.debit_notes.create",
  },
  {
    method: "GET",
    path: "/api/v1/purchasing/debit-notes/:id",
    permission: "purchasing.debit_notes.view",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/debit-notes/:id/submit",
    permission: "purchasing.debit_notes.create",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/debit-notes/:id/approve",
    permission: "purchasing.debit_notes.approve",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/debit-notes/:id/post",
    permission: "purchasing.debit_notes.post",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/debit-notes/:id/cancel",
    permission: "purchasing.debit_notes.create",
  },
  {
    method: "GET",
    path: "/api/v1/purchasing/payments/:id/reallocations",
    permission: "purchasing.payments.view",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/payments/:id/reallocate",
    permission: "purchasing.payments.approve",
  },
  {
    method: "GET",
    path: "/api/v1/purchasing/ap/aging",
    permission: "purchasing.supplier_invoices.view",
  },
  {
    method: "GET",
    path: "/api/v1/purchasing/ap/statements/:supplierId",
    permission: "purchasing.supplier_invoices.view",
  },
  {
    method: "GET",
    path: "/api/v1/purchasing/grni",
    permission: "purchasing.goods_receipts.view",
  },
  {
    method: "GET",
    path: "/api/v1/purchasing/ap/open-items",
    permission: "purchasing.supplier_invoices.view",
  },
  {
    method: "GET",
    path: "/api/v1/purchasing/ap/opening-verification",
    permission: "purchasing.supplier_invoices.view",
  },
  {
    method: "POST",
    path: "/api/v1/purchasing/reconciliation/grni-check",
    permission: "purchasing.supplier_invoices.post",
  },
  // PHASE-012 sales routes (matrix §3.2 exact keys). Receipts' money
  // movement rides the PHASE-008 treasury routes (already keyed
  // sales.receipts.*); this surface adds the quote-to-cash chain, the
  // AR-specific endpoints, and the credit-check preview.
  {
    method: "GET",
    path: "/api/v1/sales/quotations",
    permission: "sales.quotations.view",
  },
  {
    method: "POST",
    path: "/api/v1/sales/quotations",
    permission: "sales.quotations.create",
  },
  {
    method: "GET",
    path: "/api/v1/sales/quotations/:id",
    permission: "sales.quotations.view",
  },
  {
    method: "POST",
    path: "/api/v1/sales/quotations/:id/send",
    permission: "sales.quotations.approve",
  },
  {
    method: "POST",
    path: "/api/v1/sales/quotations/:id/accept",
    permission: "sales.quotations.convert",
  },
  {
    method: "POST",
    path: "/api/v1/sales/quotations/:id/convert",
    permission: "sales.quotations.convert",
  },
  {
    method: "POST",
    path: "/api/v1/sales/quotations/:id/reject",
    permission: "sales.quotations.approve",
  },
  {
    method: "POST",
    path: "/api/v1/sales/quotations/:id/cancel",
    permission: "sales.quotations.create",
  },
  {
    method: "POST",
    path: "/api/v1/sales/quotations/sweep-expired",
    permission: "sales.quotations.approve",
  },
  {
    method: "GET",
    path: "/api/v1/sales/sales-orders",
    permission: "sales.orders.view",
  },
  {
    method: "POST",
    path: "/api/v1/sales/sales-orders",
    permission: "sales.orders.create",
  },
  {
    method: "GET",
    path: "/api/v1/sales/sales-orders/:id",
    permission: "sales.orders.view",
  },
  {
    method: "POST",
    path: "/api/v1/sales/sales-orders/:id/submit",
    permission: "sales.orders.create",
  },
  {
    method: "POST",
    path: "/api/v1/sales/sales-orders/:id/approve",
    permission: "sales.orders.approve",
  },
  {
    method: "POST",
    path: "/api/v1/sales/sales-orders/:id/issue",
    permission: "sales.orders.approve",
  },
  {
    method: "POST",
    path: "/api/v1/sales/sales-orders/:id/close",
    permission: "sales.orders.approve",
  },
  {
    method: "POST",
    path: "/api/v1/sales/sales-orders/:id/cancel",
    permission: "sales.orders.create",
  },
  {
    method: "GET",
    path: "/api/v1/sales/delivery-notes",
    permission: "sales.deliveries.view",
  },
  {
    method: "POST",
    path: "/api/v1/sales/delivery-notes",
    permission: "sales.deliveries.create",
  },
  {
    method: "GET",
    path: "/api/v1/sales/delivery-notes/:id",
    permission: "sales.deliveries.view",
  },
  {
    method: "POST",
    path: "/api/v1/sales/delivery-notes/:id/post",
    permission: "sales.deliveries.create",
  },
  // PHASE-044 (T-15): the delivery's directed-pick wave (PP-11) — the
  // picking WMS key, not the sales create key (the 0071 §1 matrix row).
  {
    method: "POST",
    path: "/api/v1/sales/delivery-notes/:id/pick-wave",
    permission: "inventory.wms.picking",
  },
  {
    method: "POST",
    path: "/api/v1/sales/delivery-notes/:id/convert-to-invoice",
    permission: "sales.invoices.create",
  },
  {
    method: "POST",
    path: "/api/v1/sales/delivery-notes/:id/cancel",
    permission: "sales.deliveries.create",
  },
  {
    method: "GET",
    path: "/api/v1/sales/sales-invoices",
    permission: "sales.invoices.view",
  },
  {
    method: "POST",
    path: "/api/v1/sales/sales-invoices",
    permission: "sales.invoices.create",
  },
  {
    method: "GET",
    path: "/api/v1/sales/sales-invoices/:id",
    permission: "sales.invoices.view",
  },
  {
    method: "POST",
    path: "/api/v1/sales/sales-invoices/:id/submit",
    permission: "sales.invoices.create",
  },
  // PHASE-062 (W-214 — T-06, FD-08/PP-19): THE COPY-AS-TEMPLATE ACT —
  // the duplicate-with-edits entry point (the source document's line
  // draft copied server-side into a NEW DRAFT; the one-shot links
  // drop — deliveryId/deliveryLineId/serialIds — never a posted-row
  // mutation). The act rides the create key (a duplicate IS a create —
  // no new permission key, the drift stays 467 = 467).
  // ROUTE_PERMISSIONS 1,723 → 1,724.
  {
    method: "POST",
    path: "/api/v1/sales/sales-invoices/:id/duplicate",
    permission: "sales.invoices.create",
  },
  {
    method: "POST",
    path: "/api/v1/sales/sales-invoices/:id/approve",
    permission: "sales.invoices.approve",
  },
  {
    method: "POST",
    path: "/api/v1/sales/sales-invoices/:id/post",
    permission: "sales.invoices.post",
  },
  {
    method: "POST",
    path: "/api/v1/sales/sales-invoices/:id/cancel",
    permission: "sales.invoices.create",
  },
  {
    method: "GET",
    path: "/api/v1/sales/credit-notes",
    permission: "sales.credit_notes.view",
  },
  {
    method: "POST",
    path: "/api/v1/sales/credit-notes",
    permission: "sales.credit_notes.create",
  },
  {
    method: "GET",
    path: "/api/v1/sales/credit-notes/:id",
    permission: "sales.credit_notes.view",
  },
  {
    method: "POST",
    path: "/api/v1/sales/credit-notes/:id/submit",
    permission: "sales.credit_notes.create",
  },
  {
    method: "POST",
    path: "/api/v1/sales/credit-notes/:id/approve",
    permission: "sales.credit_notes.approve",
  },
  {
    method: "POST",
    path: "/api/v1/sales/credit-notes/:id/post",
    permission: "sales.credit_notes.post",
  },
  {
    method: "POST",
    path: "/api/v1/sales/credit-notes/:id/cancel",
    permission: "sales.credit_notes.create",
  },
  // PHASE-039 (0055; matrix §3.9): the customer RMA workflow — create and
  // progress through the lifecycle to the completion credit note; the SoD
  // approval hop is its own key. The managed-warranty register rides the
  // single sales.warranties.manage key.
  { method: "GET", path: "/api/v1/sales/returns", permission: "sales.rma.read" },
  { method: "POST", path: "/api/v1/sales/returns", permission: "sales.rma.manage" },
  { method: "GET", path: "/api/v1/sales/returns/:id", permission: "sales.rma.read" },
  { method: "POST", path: "/api/v1/sales/returns/:id/approve", permission: "sales.rma.approve" },
  { method: "POST", path: "/api/v1/sales/returns/:id/receive", permission: "sales.rma.manage" },
  { method: "POST", path: "/api/v1/sales/returns/:id/inspect", permission: "sales.rma.manage" },
  { method: "POST", path: "/api/v1/sales/returns/:id/complete", permission: "sales.rma.manage" },
  { method: "POST", path: "/api/v1/sales/returns/:id/cancel", permission: "sales.rma.manage" },
  { method: "GET", path: "/api/v1/sales/warranties", permission: "sales.warranties.manage" },
  { method: "POST", path: "/api/v1/sales/warranties", permission: "sales.warranties.manage" },
  { method: "POST", path: "/api/v1/sales/warranties/:id/void", permission: "sales.warranties.manage" },
  // PHASE-039 (0056/0057/0058; matrix §3.9): the dunning + collections
  // workspace — the policy ladder (BR-065), the letters register with the
  // late-fee charge/waive pair (L1-12, its own key), the logged collection
  // actions + the periodic credit reviews (L1-10), and the
  // collection-agency terminal layer (L1-11, its own key). The public
  // agency callback rides PUBLIC_ROUTES below (the token IS the
  // credential).
  { method: "GET", path: "/api/v1/sales/dunning/policies", permission: "sales.dunning.manage" },
  { method: "POST", path: "/api/v1/sales/dunning/policies", permission: "sales.dunning.manage" },
  { method: "PATCH", path: "/api/v1/sales/dunning/policies/:id", permission: "sales.dunning.manage" },
  { method: "POST", path: "/api/v1/sales/dunning/policies/:id/activate", permission: "sales.dunning.manage" },
  { method: "POST", path: "/api/v1/sales/dunning/policies/:id/archive", permission: "sales.dunning.manage" },
  { method: "POST", path: "/api/v1/sales/dunning/run", permission: "sales.dunning.manage" },
  { method: "GET", path: "/api/v1/sales/dunning/letters", permission: "sales.dunning.manage" },
  { method: "POST", path: "/api/v1/sales/dunning/letters/:id/waive-fee", permission: "sales.late-fees.manage" },
  { method: "POST", path: "/api/v1/sales/dunning/charge-fee", permission: "sales.late-fees.manage" },
  { method: "GET", path: "/api/v1/sales/dunning/actions", permission: "sales.dunning.manage" },
  { method: "POST", path: "/api/v1/sales/dunning/actions", permission: "sales.dunning.manage" },
  { method: "GET", path: "/api/v1/sales/credit-reviews", permission: "sales.dunning.manage" },
  { method: "POST", path: "/api/v1/sales/credit-reviews/:partnerId", permission: "sales.dunning.manage" },
  { method: "GET", path: "/api/v1/sales/collection-agencies", permission: "sales.collection-agencies.manage" },
  { method: "POST", path: "/api/v1/sales/collection-agencies", permission: "sales.collection-agencies.manage" },
  { method: "POST", path: "/api/v1/sales/collection-agencies/:id/issue-token", permission: "sales.collection-agencies.manage" },
  { method: "POST", path: "/api/v1/sales/collection-agencies/:id/suspend", permission: "sales.collection-agencies.manage" },
  { method: "POST", path: "/api/v1/sales/collection-agencies/:id/activate", permission: "sales.collection-agencies.manage" },
  { method: "GET", path: "/api/v1/sales/collection-referrals", permission: "sales.collection-agencies.manage" },
  { method: "POST", path: "/api/v1/sales/collection-referrals", permission: "sales.collection-agencies.manage" },
  { method: "POST", path: "/api/v1/sales/collection-referrals/:id/settle", permission: "sales.collection-agencies.manage" },
  { method: "POST", path: "/api/v1/sales/collection-referrals/:id/post-commission", permission: "sales.collection-agencies.manage" },
  { method: "POST", path: "/api/v1/sales/collection-referrals/:id/close", permission: "sales.collection-agencies.manage" },
  {
    method: "GET",
    path: "/api/v1/sales/ar/aging",
    permission: "sales.invoices.view",
  },
  {
    method: "GET",
    path: "/api/v1/sales/ar/statements/:customerId",
    permission: "partners.statements.view",
  },
  {
    method: "GET",
    path: "/api/v1/sales/ar/open-items",
    permission: "sales.receipts.view",
  },
  {
    method: "GET",
    path: "/api/v1/sales/ar/opening-verification",
    permission: "sales.invoices.view",
  },
  {
    method: "GET",
    path: "/api/v1/sales/ar/allocations",
    permission: "sales.receipts.view",
  },
  {
    method: "POST",
    path: "/api/v1/sales/receipts/:id/reallocate",
    permission: "sales.receipts.approve",
  },
  {
    method: "GET",
    path: "/api/v1/sales/receipts/:id/reallocations",
    permission: "sales.receipts.view",
  },
  {
    method: "POST",
    path: "/api/v1/sales/partners/:id/credit-check",
    permission: "sales.invoices.view",
  },
  {
    method: "POST",
    path: "/api/v1/partners/partners/:id/credit-check",
    permission: "sales.invoices.view",
  },
  {
    method: "GET",
    path: "/api/v1/sales/reps",
    permission: "sales.reps.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/reps",
    permission: "sales.reps.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/reps/:id/activate",
    permission: "sales.reps.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/reps/:id/deactivate",
    permission: "sales.reps.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/jobs/invoice-overdue/run-scan",
    permission: "sales.invoices.view",
  },
  // PHASE-013 reporting (PHASE-013 §4; matrix §3.8): registry snapshot, run
  // execution + polling, stored results, exports (audited, signed URLs),
  // print preview + template registry.
  { method: "GET", path: "/api/v1/reporting/reports", permission: "reporting.reports.run" },
  { method: "POST", path: "/api/v1/reporting/report-runs", permission: "reporting.reports.run" },
  { method: "GET", path: "/api/v1/reporting/report-runs", permission: "reporting.reports.run" },
  { method: "GET", path: "/api/v1/reporting/report-runs/:id", permission: "reporting.reports.run" },
  { method: "GET", path: "/api/v1/reporting/report-runs/:id/result", permission: "reporting.reports.run" },
  { method: "POST", path: "/api/v1/reporting/report-runs/:id/exports", permission: "reporting.reports.export" },
  { method: "GET", path: "/api/v1/reporting/print-preview/:id", permission: "reporting.reports.run" },
  { method: "GET", path: "/api/v1/reporting/print-templates", permission: "reporting.reports.run" },
  // PHASE-014 billing (PHASE-014 §4; matrix §3.9/§3.10): tenant-plane
  // subscription management (billing history, plan change, checkout
  // completion, usage) + platform-plane billing console.
  { method: "GET", path: "/api/v1/tenancy/subscriptions", permission: "tenancy.subscription.manage" },
  { method: "POST", path: "/api/v1/tenancy/subscriptions/change-plan", permission: "tenancy.subscription.manage" },
  // PHASE-065 (W-280 — T-13, D-20 THE CONVERSION LAW, dated 2026-12-18):
  // THE SELF-SERVE UPGRADE PATH'S PRE-CONFIRM READ — GET
  // /api/v1/tenancy/subscriptions/change-plan/preview (the /checkout
  // extension's own API: the checkout workspace fetches it when a
  // DIFFERENT plan is selected, before the change-plan POST — CR-04
  // extended, never re-implemented). A PURE READ on the SAME
  // tenancy.subscription.manage key the confirm POST rides: the
  // direction verdict (upgrade | downgrade | the TRIAL first paid
  // step | same) + the PLACEHOLDER ⚠ OQ-002 proration over the
  // current periodStart/periodEnd + the SAME §8 downgrade blockers
  // read the confirm act enforces (the preview INFORMS, the confirm
  // REFUSES) — no session, no invoice, no billing event, no new
  // permission key (the drift 483 unchanged).
  // ROUTE_PERMISSIONS 1,817 → 1,818 (+1 — the preview read).
  {
    method: "GET",
    path: "/api/v1/tenancy/subscriptions/change-plan/preview",
    permission: "tenancy.subscription.manage",
  },
  {
    method: "POST",
    path: "/api/v1/tenancy/subscriptions/checkout/:ref/complete",
    permission: "tenancy.subscription.manage",
  },
  { method: "GET", path: "/api/v1/tenancy/usage", permission: "tenancy.subscription.manage" },
  { method: "GET", path: "/api/v1/platform/subscriptions", permission: "platform.subscriptions.manage" },
  { method: "POST", path: "/api/v1/platform/subscriptions", permission: "platform.subscriptions.manage" },
  {
    method: "POST",
    path: "/api/v1/platform/subscriptions/:id/manual-payment",
    permission: "platform.subscriptions.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/subscriptions/:id/suspend",
    permission: "platform.subscriptions.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/subscriptions/:id/restore",
    permission: "platform.subscriptions.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/subscriptions/run-daily-pass",
    permission: "platform.subscriptions.manage",
  },
  // PHASE-015 configuration (PHASE-015 §4; matrix §3.8): the industry
  // template engine's write surface — apply (feature
  // industry.template_engine), the additive-only switch/extend + preview
  // diff (BR-038; feature industry.template_switching), and the registry
  // drift check (upgrade offers recorded, never auto-applied). Registry
  // reads + effective-config are session routes (SESSION_ROUTES below).
  {
    method: "POST",
    path: "/api/v1/configuration/templates/:key/apply",
    permission: "configuration.templates.apply",
  },
  {
    method: "POST",
    path: "/api/v1/configuration/templates/:key/preview",
    permission: "configuration.templates.apply",
  },
  {
    method: "POST",
    path: "/api/v1/configuration/templates/:key/switch",
    permission: "configuration.templates.apply",
  },
  {
    method: "POST",
    path: "/api/v1/configuration/templates/:key/extend",
    permission: "configuration.templates.apply",
  },
  {
    method: "POST",
    path: "/api/v1/configuration/templates/drift-check",
    permission: "configuration.templates.apply",
  },

  // PHASE-036 (Blueprint v3.0 · CR-06; ADR-0019; matrix §3.8): the
  // extensibility core — the definitions manager, the picklist editor
  // (FD-20), the form-layout designer (FD-19), and the entity-values read.
  // All carry @RequireFeature(platform.custom_fields — migration 0049's
  // business+enterprise grant). The render surface (definitions with
  // inlined options for the six first-wave entity forms) and the entity
  // registry are session routes (SESSION_ROUTES below); entity value
  // WRITES ride the owning entity's own routes/permissions.
  {
    method: "GET",
    path: "/api/v1/configuration/custom-fields/definitions",
    permission: "configuration.custom_fields.read",
  },
  {
    method: "POST",
    path: "/api/v1/configuration/custom-fields/definitions",
    permission: "configuration.custom_fields.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/configuration/custom-fields/definitions/:id",
    permission: "configuration.custom_fields.manage",
  },
  {
    method: "POST",
    path: "/api/v1/configuration/custom-fields/definitions/:id/archive",
    permission: "configuration.custom_fields.manage",
  },
  {
    method: "POST",
    path: "/api/v1/configuration/custom-fields/definitions/:id/restore",
    permission: "configuration.custom_fields.manage",
  },
  {
    method: "GET",
    path: "/api/v1/configuration/custom-fields/picklists",
    permission: "configuration.custom_fields.read",
  },
  {
    method: "GET",
    path: "/api/v1/configuration/custom-fields/picklists/:id",
    permission: "configuration.custom_fields.read",
  },
  {
    method: "POST",
    path: "/api/v1/configuration/custom-fields/picklists",
    permission: "configuration.custom_fields.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/configuration/custom-fields/picklists/:id",
    permission: "configuration.custom_fields.manage",
  },
  {
    method: "POST",
    path: "/api/v1/configuration/custom-fields/picklists/:id/archive",
    permission: "configuration.custom_fields.manage",
  },
  {
    method: "POST",
    path: "/api/v1/configuration/custom-fields/picklists/:id/restore",
    permission: "configuration.custom_fields.manage",
  },
  {
    method: "POST",
    path: "/api/v1/configuration/custom-fields/picklists/:id/options",
    permission: "configuration.custom_fields.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/configuration/custom-fields/picklist-options/:optionId",
    permission: "configuration.custom_fields.manage",
  },
  {
    method: "POST",
    path: "/api/v1/configuration/custom-fields/picklist-options/:optionId/archive",
    permission: "configuration.custom_fields.manage",
  },
  {
    method: "POST",
    path: "/api/v1/configuration/custom-fields/picklist-options/:optionId/restore",
    permission: "configuration.custom_fields.manage",
  },
  {
    method: "POST",
    path: "/api/v1/configuration/custom-fields/picklists/:id/options/reorder",
    permission: "configuration.custom_fields.manage",
  },
  {
    method: "GET",
    path: "/api/v1/configuration/form-layouts",
    permission: "configuration.custom_fields.read",
  },
  {
    method: "PUT",
    path: "/api/v1/configuration/form-layouts/:entityType",
    permission: "configuration.form_layouts.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/configuration/form-layouts/:entityType/roles/:roleKey",
    permission: "configuration.form_layouts.manage",
  },
  {
    method: "DELETE",
    path: "/api/v1/configuration/form-layouts/:entityType/roles/:roleKey",
    permission: "configuration.form_layouts.manage",
  },
  {
    method: "GET",
    path: "/api/v1/configuration/custom-fields/values/:entityType/:entityId",
    permission: "configuration.custom_fields.read",
  },

  // PHASE-017 (matrix §3.2/§3.8): the automotive job-card workspace
  // (sales.job_cards.* family — the manage key covers the card lifecycle;
  // posting runs through the sales invoice chain's own keys).
  {
    method: "GET",
    path: "/api/v1/sales/job-cards",
    permission: "sales.job_cards.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/job-cards",
    permission: "sales.job_cards.manage",
  },
  {
    method: "GET",
    path: "/api/v1/sales/job-cards/:id",
    permission: "sales.job_cards.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/sales/job-cards/:id",
    permission: "sales.job_cards.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/job-cards/:id/quotation",
    permission: "sales.job_cards.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/job-cards/:id/approve",
    permission: "sales.job_cards.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/job-cards/:id/complete",
    permission: "sales.job_cards.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/job-cards/:id/invoice",
    permission: "sales.job_cards.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/job-cards/:id/cancel",
    permission: "sales.job_cards.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/job-cards/:id/lines/:lineId/log-hours",
    permission: "sales.job_cards.manage",
  },

  // PHASE-017: the partners-owned vehicle registry (T5).
  {
    method: "GET",
    path: "/api/v1/partners/vehicles",
    permission: "partners.vehicles.manage",
  },
  {
    method: "POST",
    path: "/api/v1/partners/vehicles",
    permission: "partners.vehicles.manage",
  },
  {
    method: "GET",
    path: "/api/v1/partners/vehicles/:id",
    permission: "partners.vehicles.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/partners/vehicles/:id",
    permission: "partners.vehicles.manage",
  },
  {
    method: "POST",
    path: "/api/v1/partners/vehicles/:id/archive",
    permission: "partners.vehicles.manage",
  },
  {
    method: "GET",
    path: "/api/v1/partners/vehicles/:id/service-history",
    permission: "partners.vehicles.manage",
  },

  // PHASE-017: the distribution module (T7/T8/T10/T11) — routes & visits
  // (planning-only), van stock (VAN warehouses + load-out/unload), rep
  // settlements (approve is the RISKY money-lock key, creator≠approver),
  // customer tiers, and free-goods rules.
  {
    method: "GET",
    path: "/api/v1/distribution/routes",
    permission: "distribution.routes.manage",
  },
  {
    method: "POST",
    path: "/api/v1/distribution/routes",
    permission: "distribution.routes.manage",
  },
  {
    method: "GET",
    path: "/api/v1/distribution/routes/:id",
    permission: "distribution.routes.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/distribution/routes/:id",
    permission: "distribution.routes.manage",
  },
  {
    method: "POST",
    path: "/api/v1/distribution/routes/:id/customers",
    permission: "distribution.routes.manage",
  },
  {
    method: "POST",
    path: "/api/v1/distribution/routes/:id/plan-visits",
    permission: "distribution.routes.manage",
  },
  {
    method: "GET",
    path: "/api/v1/distribution/visits",
    permission: "distribution.routes.manage",
  },
  {
    method: "POST",
    path: "/api/v1/distribution/visits/:id/check-in",
    permission: "distribution.routes.manage",
  },
  {
    method: "POST",
    path: "/api/v1/distribution/visits/:id/complete",
    permission: "distribution.routes.manage",
  },
  {
    method: "POST",
    path: "/api/v1/distribution/visits/:id/skip",
    permission: "distribution.routes.manage",
  },
  {
    method: "GET",
    path: "/api/v1/distribution/vans",
    permission: "distribution.van_stock.view",
  },
  {
    method: "POST",
    path: "/api/v1/distribution/vans",
    permission: "distribution.van_stock.manage",
  },
  {
    method: "GET",
    path: "/api/v1/distribution/van-stock",
    permission: "distribution.van_stock.view",
  },
  {
    method: "POST",
    path: "/api/v1/distribution/van-stock/load-out",
    permission: "distribution.van_stock.manage",
  },
  {
    method: "POST",
    path: "/api/v1/distribution/van-stock/unload",
    permission: "distribution.van_stock.manage",
  },
  {
    method: "POST",
    path: "/api/v1/distribution/van-stock/transfers/:id/receive",
    permission: "distribution.van_stock.manage",
  },
  {
    method: "GET",
    path: "/api/v1/distribution/settlements",
    permission: "distribution.settlements.manage",
  },
  {
    method: "POST",
    path: "/api/v1/distribution/settlements",
    permission: "distribution.settlements.manage",
  },
  {
    method: "GET",
    path: "/api/v1/distribution/settlements/:id",
    permission: "distribution.settlements.manage",
  },
  {
    method: "POST",
    path: "/api/v1/distribution/settlements/:id/count",
    permission: "distribution.settlements.manage",
  },
  {
    method: "POST",
    path: "/api/v1/distribution/settlements/:id/approve",
    permission: "distribution.settlements.approve",
  },
  {
    method: "POST",
    path: "/api/v1/distribution/settlements/:id/post",
    permission: "distribution.settlements.manage",
  },
  {
    method: "POST",
    path: "/api/v1/distribution/settlements/:id/cancel",
    permission: "distribution.settlements.manage",
  },
  {
    method: "GET",
    path: "/api/v1/distribution/tiers",
    permission: "distribution.tiers.manage",
  },
  {
    method: "POST",
    path: "/api/v1/distribution/tiers",
    permission: "distribution.tiers.manage",
  },
  {
    method: "GET",
    path: "/api/v1/distribution/tiers/:id",
    permission: "distribution.tiers.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/distribution/tiers/:id",
    permission: "distribution.tiers.manage",
  },
  {
    method: "GET",
    path: "/api/v1/distribution/free-goods-rules",
    permission: "distribution.free_goods.manage",
  },
  {
    method: "POST",
    path: "/api/v1/distribution/free-goods-rules",
    permission: "distribution.free_goods.manage",
  },
  {
    method: "GET",
    path: "/api/v1/distribution/free-goods-rules/:id",
    permission: "distribution.free_goods.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/distribution/free-goods-rules/:id",
    permission: "distribution.free_goods.manage",
  },

  // PHASE-017: commissions (T12) — per-rep rules + runs (accrual at run).
  {
    method: "GET",
    path: "/api/v1/sales/reps/:id/commission-rule",
    permission: "sales.commissions.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/sales/reps/:id/commission-rule",
    permission: "sales.commissions.manage",
  },
  {
    method: "GET",
    path: "/api/v1/sales/commission-runs",
    permission: "sales.commissions.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/commission-runs",
    permission: "sales.commissions.manage",
  },
  {
    method: "GET",
    path: "/api/v1/sales/commission-runs/:id",
    permission: "sales.commissions.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/commission-runs/:id/post",
    permission: "sales.commissions.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/commission-runs/:id/cancel",
    permission: "sales.commissions.manage",
  },

  // PHASE-018 (matrix §3.8): the manufacturing module — BOM maintenance
  // (one manage key for the whole version lifecycle), the production-order
  // workspace (view/create split from the RISKY approve pair release/start/
  // cancel and the RISKY post keys consume/scrap/complete), the WIP
  // reconciliation run, the batch-genealogy reads, and QC inspections.
  {
    method: "GET",
    path: "/api/v1/manufacturing/boms",
    permission: "manufacturing.boms.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/boms",
    permission: "manufacturing.boms.manage",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/boms/:id",
    permission: "manufacturing.boms.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/manufacturing/boms/:id",
    permission: "manufacturing.boms.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/boms/:id/activate",
    permission: "manufacturing.boms.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/boms/:id/archive",
    permission: "manufacturing.boms.manage",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/boms/explosion",
    permission: "manufacturing.boms.manage",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/production-orders",
    permission: "manufacturing.production_orders.view",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/production-orders",
    permission: "manufacturing.production_orders.create",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/production-orders/:id",
    permission: "manufacturing.production_orders.view",
  },
  {
    method: "PUT",
    path: "/api/v1/manufacturing/production-orders/:id",
    permission: "manufacturing.production_orders.create",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/production-orders/:id/release",
    permission: "manufacturing.production_orders.approve",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/production-orders/:id/start",
    permission: "manufacturing.production_orders.approve",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/production-orders/:id/consume",
    permission: "manufacturing.production_orders.post",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/production-orders/:id/scrap",
    permission: "manufacturing.production_orders.post",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/production-orders/:id/complete",
    permission: "manufacturing.production_orders.post",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/production-orders/:id/cancel",
    permission: "manufacturing.production_orders.approve",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/reconciliation/wip-check",
    permission: "manufacturing.costing.read",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/genealogy/upstream/:batchId",
    permission: "manufacturing.genealogy.read",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/genealogy/downstream/:batchId",
    permission: "manufacturing.genealogy.read",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/genealogy/batch/:batchId",
    permission: "manufacturing.genealogy.read",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/inspections",
    permission: "manufacturing.qc.manage",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/inspections/:id",
    permission: "manufacturing.qc.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/inspections",
    permission: "manufacturing.qc.manage",
  },

  // PHASE-042 (0065/0066; matrix §3.20): the manufacturing-execution slice —
  // work centers (one manage key for the master data + the guarded status
  // flip), versioned routings (the BOM surface shape), the shop-floor
  // operation transitions + the OP-scan terminal endpoint (shopfloor.execute
  // — the operational tier; the live operations view rides the order view
  // key), the downtime log, the OEE reads, rework orders (RW- lifecycle),
  // and the item standard costs (L2-12 — drafts, roll-ups, the revaluation
  // activation).
  {
    method: "GET",
    path: "/api/v1/manufacturing/work-centers",
    permission: "manufacturing.work_centers.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/work-centers",
    permission: "manufacturing.work_centers.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/manufacturing/work-centers/:id",
    permission: "manufacturing.work_centers.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/work-centers/:id/status",
    permission: "manufacturing.work_centers.manage",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/routings",
    permission: "manufacturing.routings.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/routings",
    permission: "manufacturing.routings.manage",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/routings/:id",
    permission: "manufacturing.routings.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/manufacturing/routings/:id",
    permission: "manufacturing.routings.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/routings/:id/activate",
    permission: "manufacturing.routings.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/routings/:id/copy",
    permission: "manufacturing.routings.manage",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/production-orders/:id/operations",
    permission: "manufacturing.production_orders.view",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/production-orders/:id/operations/:seq/start",
    permission: "manufacturing.shopfloor.execute",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/production-orders/:id/operations/:seq/pause",
    permission: "manufacturing.shopfloor.execute",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/production-orders/:id/operations/:seq/resume",
    permission: "manufacturing.shopfloor.execute",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/production-orders/:id/operations/:seq/complete",
    permission: "manufacturing.shopfloor.execute",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/production-orders/:id/operations/:seq/skip",
    permission: "manufacturing.shopfloor.execute",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/shopfloor/scan",
    permission: "manufacturing.shopfloor.execute",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/downtime",
    permission: "manufacturing.downtime.log",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/downtime",
    permission: "manufacturing.downtime.log",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/downtime/:id/close",
    permission: "manufacturing.downtime.log",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/oee",
    permission: "manufacturing.oee.read",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/rework-orders",
    permission: "manufacturing.rework_orders.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/rework-orders",
    permission: "manufacturing.rework_orders.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/rework-orders/:id/release",
    permission: "manufacturing.rework_orders.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/rework-orders/:id/start",
    permission: "manufacturing.rework_orders.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/rework-orders/:id/complete",
    permission: "manufacturing.rework_orders.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/rework-orders/:id/cancel",
    permission: "manufacturing.rework_orders.manage",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/standard-costs",
    permission: "manufacturing.standard_costs.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/standard-costs",
    permission: "manufacturing.standard_costs.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/standard-costs/roll-up",
    permission: "manufacturing.standard_costs.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/standard-costs/:id/activate",
    permission: "manufacturing.standard_costs.manage",
  },

  // PHASE-043 (matrix §3.20): the MRP & Planning surface — the run
  // engine + suggestions board (manufacturing.mrp), the master production
  // schedule (manufacturing.mps — the frozen-fence override key
  // manufacturing.mps.frozen_edit is DATA-DEPENDENT, resolved per request
  // by the service, not a static row here), the item planning policies +
  // the lot-sizing catalog (manufacturing.planning_policies), the ATP
  // query (manufacturing.mrp), the BOR maintenance (the boms.manage tier)
  // + the rough-cut check (manufacturing.mrp), the tolling round trip
  // (the production-order permission family — tolling posts stock and
  // journals exactly like production orders; no dedicated key was
  // seeded), and the sales-line ATP stamp (sales.orders.view — the
  // promise-date suggestion surface S-10).
  {
    method: "POST",
    path: "/api/v1/manufacturing/mrp/runs",
    permission: "manufacturing.mrp",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/mrp/runs",
    permission: "manufacturing.mrp",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/mrp/runs/:id",
    permission: "manufacturing.mrp",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/mrp/suggestions",
    permission: "manufacturing.mrp",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/mrp/suggestions/:id/accept",
    permission: "manufacturing.mrp",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/mrp/suggestions/:id/dismiss",
    permission: "manufacturing.mrp",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/mps/entries",
    permission: "manufacturing.mps",
  },
  {
    method: "PUT",
    path: "/api/v1/manufacturing/mps/entries",
    permission: "manufacturing.mps",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/mps/readiness",
    permission: "manufacturing.mps",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/planning/lot-sizing-rules",
    permission: "manufacturing.planning_policies",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/planning/policies/:itemId",
    permission: "manufacturing.planning_policies",
  },
  {
    method: "PUT",
    path: "/api/v1/manufacturing/planning/policies/:itemId",
    permission: "manufacturing.planning_policies",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/planning/atp",
    permission: "manufacturing.mrp",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/planning/bor/:bomId",
    permission: "manufacturing.boms.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/manufacturing/planning/bor/:bomId",
    permission: "manufacturing.boms.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/planning/bor/rough-cut",
    permission: "manufacturing.mrp",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/tolling/orders",
    permission: "manufacturing.production_orders.view",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/tolling/orders",
    permission: "manufacturing.production_orders.create",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/tolling/orders/:id",
    permission: "manufacturing.production_orders.view",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/tolling/orders/:id/issue",
    permission: "manufacturing.production_orders.post",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/tolling/orders/:id/return",
    permission: "manufacturing.production_orders.post",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/tolling/orders/:id/settle",
    permission: "manufacturing.production_orders.post",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/tolling/orders/:id/cancel",
    permission: "manufacturing.production_orders.approve",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/boms/:id/substitutions",
    permission: "manufacturing.boms.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/manufacturing/boms/:id/substitutions",
    permission: "manufacturing.boms.manage",
  },
  {
    method: "GET",
    path: "/api/v1/manufacturing/boms/:id/outputs",
    permission: "manufacturing.boms.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/manufacturing/boms/:id/outputs",
    permission: "manufacturing.boms.manage",
  },
  {
    method: "POST",
    path: "/api/v1/manufacturing/production-orders/:id/link-sales-order",
    permission: "manufacturing.production_orders.create",
  },
  {
    method: "POST",
    path: "/api/v1/sales/sales-orders/:id/lines/:lineId/atp",
    permission: "sales.orders.view",
  },

  // PHASE-019 (MASTER-PLAN §11; matrix §3.1/§3.8): the projects dimension
  // (view rides the existing journal-entries view tier; manage mirrors the
  // cost-center trio), the CRM intake (leads + tasks + activities), the
  // service-contract workspace (schedule preview, advances, the billing
  // runs with their own bill key, time entries + weekly review), and the
  // service-order workspace (the job-card generalization).
  {
    method: "GET",
    path: "/api/v1/accounting/projects",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/projects",
    permission: "accounting.projects.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/accounting/projects/:id",
    permission: "accounting.projects.manage",
  },
  {
    method: "GET",
    path: "/api/v1/crm/leads",
    permission: "crm.leads.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/leads",
    permission: "crm.leads.manage",
  },
  {
    method: "GET",
    path: "/api/v1/crm/leads/:id",
    permission: "crm.leads.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/crm/leads/:id",
    permission: "crm.leads.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/leads/:id/convert",
    permission: "crm.leads.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/leads/:id/lose",
    permission: "crm.leads.manage",
  },
  // PHASE-060 (W-175 — T-02, dated 2026-12-12): the opportunity pipeline
  // family binds the 0206-seeded crm.opportunities key (keys-seed-first
  // honored: the seed landed at W-174, the routes bind it in the same
  // service wave). ROUTE_PERMISSIONS 1,607 → 1,617 (the TEN routes: the
  // register's list/create/get/update + the audited move + the weighted
  // board read + the stage ladder's list/create/patch/delete).
  {
    method: "GET",
    path: "/api/v1/crm/opportunities",
    permission: "crm.opportunities",
  },
  {
    method: "POST",
    path: "/api/v1/crm/opportunities",
    permission: "crm.opportunities",
  },
  {
    method: "GET",
    path: "/api/v1/crm/opportunities/weighted",
    permission: "crm.opportunities",
  },
  {
    method: "GET",
    path: "/api/v1/crm/opportunities/:id",
    permission: "crm.opportunities",
  },
  {
    method: "PUT",
    path: "/api/v1/crm/opportunities/:id",
    permission: "crm.opportunities",
  },
  {
    method: "POST",
    path: "/api/v1/crm/opportunities/:id/move",
    permission: "crm.opportunities",
  },
  {
    method: "GET",
    path: "/api/v1/crm/pipeline-stages",
    permission: "crm.opportunities",
  },
  {
    method: "POST",
    path: "/api/v1/crm/pipeline-stages",
    permission: "crm.opportunities",
  },
  {
    method: "PUT",
    path: "/api/v1/crm/pipeline-stages/:id",
    permission: "crm.opportunities",
  },
  {
    method: "DELETE",
    path: "/api/v1/crm/pipeline-stages/:id",
    permission: "crm.opportunities",
  },
  // PHASE-060 (W-177 — T-04, dated 2026-12-12): the campaigns family
  // binds the 0206-seeded crm.campaigns key (keys-seed-first honored:
  // the seed landed at W-174). ROUTE_PERMISSIONS 1,617 → 1,627 (the TEN
  // routes: the register's list/create/get/update + the members' list/
  // add/remove + the costs' list/add/remove + the ROI read).
  {
    method: "GET",
    path: "/api/v1/crm/campaigns",
    permission: "crm.campaigns",
  },
  {
    method: "POST",
    path: "/api/v1/crm/campaigns",
    permission: "crm.campaigns",
  },
  {
    method: "GET",
    path: "/api/v1/crm/campaigns/:id",
    permission: "crm.campaigns",
  },
  {
    method: "PUT",
    path: "/api/v1/crm/campaigns/:id",
    permission: "crm.campaigns",
  },
  {
    method: "GET",
    path: "/api/v1/crm/campaigns/:id/members",
    permission: "crm.campaigns",
  },
  {
    method: "POST",
    path: "/api/v1/crm/campaigns/:id/members",
    permission: "crm.campaigns",
  },
  {
    method: "DELETE",
    path: "/api/v1/crm/campaigns/:id/members/:memberId",
    permission: "crm.campaigns",
  },
  {
    method: "GET",
    path: "/api/v1/crm/campaigns/:id/costs",
    permission: "crm.campaigns",
  },
  {
    method: "POST",
    path: "/api/v1/crm/campaigns/:id/costs",
    permission: "crm.campaigns",
  },
  {
    method: "DELETE",
    path: "/api/v1/crm/campaigns/:id/costs/:costId",
    permission: "crm.campaigns",
  },
  {
    method: "GET",
    path: "/api/v1/crm/campaigns/:id/roi",
    permission: "crm.campaigns",
  },
  // PHASE-060 (W-178 — T-05, dated 2026-12-12): the sales targets +
  // territories family binds the 0206-seeded sales.targets +
  // sales.territories keys (keys-seed-first honored: the seed landed at
  // W-174). ROUTE_PERMISSIONS 1,627 → 1,642 (the FIFTEEN routes: the
  // territories' list/create/resolve/get/patch/delete + the
  // assignments' list/add/remove + the targets' list/create/
  // vs-actual/get/update/delete).
  {
    method: "GET",
    path: "/api/v1/sales/territories",
    permission: "sales.territories",
  },
  {
    method: "POST",
    path: "/api/v1/sales/territories",
    permission: "sales.territories",
  },
  {
    method: "GET",
    path: "/api/v1/sales/territories/resolve-partner",
    permission: "sales.territories",
  },
  {
    method: "GET",
    path: "/api/v1/sales/territories/:id",
    permission: "sales.territories",
  },
  {
    method: "PATCH",
    path: "/api/v1/sales/territories/:id",
    permission: "sales.territories",
  },
  {
    method: "DELETE",
    path: "/api/v1/sales/territories/:id",
    permission: "sales.territories",
  },
  {
    method: "GET",
    path: "/api/v1/sales/territories/:id/assignments",
    permission: "sales.territories",
  },
  {
    method: "POST",
    path: "/api/v1/sales/territories/:id/assignments",
    permission: "sales.territories",
  },
  {
    method: "DELETE",
    path: "/api/v1/sales/territories/:id/assignments/:assignmentId",
    permission: "sales.territories",
  },
  {
    method: "GET",
    path: "/api/v1/sales/targets",
    permission: "sales.targets",
  },
  {
    method: "POST",
    path: "/api/v1/sales/targets",
    permission: "sales.targets",
  },
  {
    method: "GET",
    path: "/api/v1/sales/targets/vs-actual",
    permission: "sales.targets",
  },
  {
    method: "GET",
    path: "/api/v1/sales/targets/:id",
    permission: "sales.targets",
  },
  {
    method: "PUT",
    path: "/api/v1/sales/targets/:id",
    permission: "sales.targets",
  },
  {
    method: "DELETE",
    path: "/api/v1/sales/targets/:id",
    permission: "sales.targets",
  },
  // PHASE-060 (W-179 — T-06, dated 2026-12-12): the volume-rebate plane
  // binds the 0206-seeded sales.rebates key (keys-seed-first honored:
  // the seed landed at W-174). ROUTE_PERMISSIONS 1,642 → 1,655 (the
  // THIRTEEN routes: the agreements' list/create/versions/get/activate/
  // amend/cancel + the accruals' list/preview/close/get + the
  // settlements' preview/settle).
  {
    method: "GET",
    path: "/api/v1/sales/rebate-agreements",
    permission: "sales.rebates",
  },
  {
    method: "POST",
    path: "/api/v1/sales/rebate-agreements",
    permission: "sales.rebates",
  },
  {
    method: "GET",
    path: "/api/v1/sales/rebate-agreements/versions/:no",
    permission: "sales.rebates",
  },
  {
    method: "GET",
    path: "/api/v1/sales/rebate-agreements/:id",
    permission: "sales.rebates",
  },
  {
    method: "POST",
    path: "/api/v1/sales/rebate-agreements/:id/activate",
    permission: "sales.rebates",
  },
  {
    method: "POST",
    path: "/api/v1/sales/rebate-agreements/:id/amend",
    permission: "sales.rebates",
  },
  {
    method: "POST",
    path: "/api/v1/sales/rebate-agreements/:id/cancel",
    permission: "sales.rebates",
  },
  {
    method: "GET",
    path: "/api/v1/sales/rebate-accruals",
    permission: "sales.rebates",
  },
  {
    method: "GET",
    path: "/api/v1/sales/rebate-accruals/preview",
    permission: "sales.rebates",
  },
  {
    method: "POST",
    path: "/api/v1/sales/rebate-accruals/close",
    permission: "sales.rebates",
  },
  {
    method: "GET",
    path: "/api/v1/sales/rebate-accruals/:id",
    permission: "sales.rebates",
  },
  {
    method: "POST",
    path: "/api/v1/sales/rebate-settlements/preview",
    permission: "sales.rebates",
  },
  {
    method: "POST",
    path: "/api/v1/sales/rebate-settlements",
    permission: "sales.rebates",
  },
  // PHASE-060 (W-180 — T-07, dated 2026-12-12): the contract price
  // agreements bind the 0206-seeded pricing.agreements key
  // (keys-seed-first honored: the seed landed at W-174).
  // ROUTE_PERMISSIONS 1,655 → 1,661 (the SIX routes: the agreements'
  // list/create/resolve/get/activate/cancel — the static resolve
  // segment before :id).
  {
    method: "GET",
    path: "/api/v1/pricing/agreements",
    permission: "pricing.agreements",
  },
  {
    method: "POST",
    path: "/api/v1/pricing/agreements",
    permission: "pricing.agreements",
  },
  {
    method: "GET",
    path: "/api/v1/pricing/agreements/resolve",
    permission: "pricing.agreements",
  },
  {
    method: "GET",
    path: "/api/v1/pricing/agreements/:id",
    permission: "pricing.agreements",
  },
  {
    method: "POST",
    path: "/api/v1/pricing/agreements/:id/activate",
    permission: "pricing.agreements",
  },
  {
    method: "POST",
    path: "/api/v1/pricing/agreements/:id/cancel",
    permission: "pricing.agreements",
  },
  // PHASE-060 (W-181 — T-08, dated 2026-12-12): the price-list formula
  // rules bind the 0206-seeded pricing.rules key (keys-seed-first
  // honored: the seed landed at W-174). ROUTE_PERMISSIONS 1,661 → 1,668
  // (the SEVEN routes: the rules' list/create/preview/get/update/
  // activate/deactivate — the static preview segment before :id).
  {
    method: "GET",
    path: "/api/v1/pricing/rules",
    permission: "pricing.rules",
  },
  {
    method: "POST",
    path: "/api/v1/pricing/rules",
    permission: "pricing.rules",
  },
  {
    method: "GET",
    path: "/api/v1/pricing/rules/preview",
    permission: "pricing.rules",
  },
  {
    method: "GET",
    path: "/api/v1/pricing/rules/:id",
    permission: "pricing.rules",
  },
  {
    method: "PATCH",
    path: "/api/v1/pricing/rules/:id",
    permission: "pricing.rules",
  },
  {
    method: "POST",
    path: "/api/v1/pricing/rules/:id/activate",
    permission: "pricing.rules",
  },
  {
    method: "POST",
    path: "/api/v1/pricing/rules/:id/deactivate",
    permission: "pricing.rules",
  },
  // PHASE-060 (W-182 — T-09, dated 2026-12-12): the governed sales-channel
  // registry binds the 0206-seeded sales.channels key (keys-seed-first
  // honored: the seed landed at W-174). ROUTE_PERMISSIONS 1,669 → 1,675
  // (the SIX routes: the channels' list/create/get/update/activate/
  // deactivate). THE HONEST RECOUNT: the standing array measured 1,669
  // before this wave — the W-180/W-181 ledger notes under-counted it by
  // one (1,661 → 1,668 was in truth 1,662 → 1,669); the count is
  // corrected at this ledger from the measured number.
  {
    method: "GET",
    path: "/api/v1/sales/channels",
    permission: "sales.channels",
  },
  {
    method: "POST",
    path: "/api/v1/sales/channels",
    permission: "sales.channels",
  },
  {
    method: "GET",
    path: "/api/v1/sales/channels/:id",
    permission: "sales.channels",
  },
  {
    method: "PATCH",
    path: "/api/v1/sales/channels/:id",
    permission: "sales.channels",
  },
  {
    method: "POST",
    path: "/api/v1/sales/channels/:id/activate",
    permission: "sales.channels",
  },
  {
    method: "POST",
    path: "/api/v1/sales/channels/:id/deactivate",
    permission: "sales.channels",
  },
  // PHASE-060 (W-184 — T-11, dated 2026-12-12): the drop-ship chain
  // console binds the 0210-seeded sales.drop_ship key (keys-seed-first
  // honored: the seed landed at this wave's own migration 0210 §3).
  // ROUTE_PERMISSIONS 1,675 → 1,680 (the FIVE routes: the links'
  // list/create/get/ship-confirm/bind-billing); the drift 453 → 454
  // (the sales.drop_ship key seeded at 0210, keys-seed-first — both
  // sides together in the same increment).
  {
    method: "GET",
    path: "/api/v1/sales/drop-ships",
    permission: "sales.drop_ship",
  },
  {
    method: "POST",
    path: "/api/v1/sales/drop-ships",
    permission: "sales.drop_ship",
  },
  {
    method: "GET",
    path: "/api/v1/sales/drop-ships/:id",
    permission: "sales.drop_ship",
  },
  {
    method: "POST",
    path: "/api/v1/sales/drop-ships/:id/ship-confirm",
    permission: "sales.drop_ship",
  },
  {
    method: "POST",
    path: "/api/v1/sales/drop-ships/:id/bind-billing",
    permission: "sales.drop_ship",
  },
  // PHASE-060 (W-185 — T-12, dated 2026-12-12): the sales forecast family
  // binds the 0206-seeded sales.forecasts key (keys-seed-first honored:
  // the seed landed at W-174, the routes bind it in the same service
  // wave). ROUTE_PERMISSIONS 1,680 → 1,684 (the FOUR routes: the current
  // forecast read — the weighted pipeline + the history baseline,
  // INV-043's shared derivation — + the snapshot register's list/get +
  // the append-only snapshot act).
  {
    method: "GET",
    path: "/api/v1/sales/forecasts/current",
    permission: "sales.forecasts",
  },
  {
    method: "GET",
    path: "/api/v1/sales/forecasts",
    permission: "sales.forecasts",
  },
  {
    method: "POST",
    path: "/api/v1/sales/forecasts/snapshot",
    permission: "sales.forecasts",
  },
  {
    method: "GET",
    path: "/api/v1/sales/forecasts/:id",
    permission: "sales.forecasts",
  },
  // PHASE-060 (W-186 — T-13, dated 2026-12-12): the customer-portal
  // ADMIN console binds the 0206-seeded portal.customer_accounts key
  // (keys-seed-first honored: the seed landed at W-174, the routes bind
  // it in this service wave). ROUTE_PERMISSIONS 1,684 → 1,689 (the FIVE
  // register rows: list/invite/status/locale/rotate); the portal's own
  // SESSION routes (statement/invoices/payment-links/disputes) ride
  // their OWN Bearer plane through the 0211 per-request re-read — the
  // SCIM class, NEVER the session registry, NEVER PUBLIC_ROUTES (the
  // ONE public login row lands in PUBLIC_ROUTES below, 30 → 31).
  {
    method: "GET",
    path: "/api/v1/sales/portal-accounts",
    permission: "portal.customer_accounts",
  },
  {
    method: "POST",
    path: "/api/v1/sales/portal-accounts",
    permission: "portal.customer_accounts",
  },
  {
    method: "PATCH",
    path: "/api/v1/sales/portal-accounts/:id/status",
    permission: "portal.customer_accounts",
  },
  {
    method: "PATCH",
    path: "/api/v1/sales/portal-accounts/:id/locale",
    permission: "portal.customer_accounts",
  },
  {
    method: "POST",
    path: "/api/v1/sales/portal-accounts/:id/rotate",
    permission: "portal.customer_accounts",
  },
  // PHASE-060 (W-187 — T-14, dated 2026-12-12): the credit-scoring
  // family binds the 0206-seeded partners.credit_scoring key
  // (keys-seed-first honored: the seed landed at W-174, the routes bind
  // it in this service wave). ROUTE_PERMISSIONS 1,689 → 1,693 (the FOUR
  // routes: the score register — the latest score per partner + the 039
  // credit-risk profile — + the bounded sweep + the append-only history
  // + the compute act; the static sweep/history rows ride BEFORE the
  // :partnerId pipes — the nest route-order law).
  {
    method: "GET",
    path: "/api/v1/sales/credit-scores",
    permission: "partners.credit_scoring",
  },
  {
    method: "POST",
    path: "/api/v1/sales/credit-scores/sweep",
    permission: "partners.credit_scoring",
  },
  {
    method: "GET",
    path: "/api/v1/sales/credit-scores/:partnerId/history",
    permission: "partners.credit_scoring",
  },
  {
    method: "POST",
    path: "/api/v1/sales/credit-scores/:partnerId/compute",
    permission: "partners.credit_scoring",
  },
  // PHASE-061 (W-194 — T-02, dated 2026-12-12): the loyalty admin family
  // binds the 0215-seeded pos.loyalty key (keys-seed-first honored: the
  // seed landed at W-193, the routes bind it in this service wave).
  // ROUTE_PERMISSIONS 1,693 → 1,702 (the NINE routes: the program register
  // — create/list/get — + the account register — enroll/list/get/ledger/
  // adjust/status; the checkout acts ride the sale path's own
  // pos.sales.sell inside the sale UoW, never here — the least-privilege
  // floor the matrix §3.37 discloses; the static rows ride BEFORE the
  // :id pipes — the nest route-order law).
  {
    method: "POST",
    path: "/api/v1/pos/loyalty/programs",
    permission: "pos.loyalty",
  },
  {
    method: "GET",
    path: "/api/v1/pos/loyalty/programs",
    permission: "pos.loyalty",
  },
  {
    method: "GET",
    path: "/api/v1/pos/loyalty/programs/:id",
    permission: "pos.loyalty",
  },
  {
    method: "POST",
    path: "/api/v1/pos/loyalty/accounts",
    permission: "pos.loyalty",
  },
  {
    method: "GET",
    path: "/api/v1/pos/loyalty/accounts",
    permission: "pos.loyalty",
  },
  {
    method: "GET",
    path: "/api/v1/pos/loyalty/accounts/:id",
    permission: "pos.loyalty",
  },
  {
    method: "GET",
    path: "/api/v1/pos/loyalty/accounts/:id/ledger",
    permission: "pos.loyalty",
  },
  {
    method: "POST",
    path: "/api/v1/pos/loyalty/accounts/:id/adjust",
    permission: "pos.loyalty",
  },
  {
    method: "POST",
    path: "/api/v1/pos/loyalty/accounts/:id/status",
    permission: "pos.loyalty",
  },
  // PHASE-061 (W-195 — T-03, dated 2026-12-13): the customer tier display
  // — the partner's loyalty summary read (the partners console's own
  // surface: the derived tier + the next rung + the outstanding points).
  // ROUTE_PERMISSIONS 1,702 → 1,703 (the ONE route; the module-boundary
  // law disclosed at the controller: the route rides the pos plane — the
  // loyalty registers are pos-owned and partners → pos is a banned cycle —
  // with the 0215-seeded pos.loyalty key; keys-seed-first honored at
  // W-194, the route binds it this wave; the :partnerId pipe rides AFTER
  // every static segment — no route-order collision with the NINE).
  {
    method: "GET",
    path: "/api/v1/pos/loyalty/partners/:partnerId/summary",
    permission: "pos.loyalty",
  },
  // PHASE-061 (W-196 — T-04, dated 2026-12-13): the gift-card admin family
  // binds the 0215-seeded pos.gift_cards key (keys-seed-first honored: the
  // seed landed at W-193, the routes bind it in this service wave).
  // ROUTE_PERMISSIONS 1,703 → 1,709 (the SIX routes: the card register —
  // issue/list/get — + the per-card ledger drill + the top-up act + the
  // VOID register act; the CHECKOUT REDEMPTION is not a route — it rides
  // the sale path's own pos.sales.sell inside the sale UoW, the
  // least-privilege floor, and the 0213 shape law: every REDEEM row names
  // its sale; THE EXPIRE act lands with the W-197 sweep + G-78).
  {
    method: "POST",
    path: "/api/v1/pos/gift-cards/cards",
    permission: "pos.gift_cards",
  },
  {
    method: "GET",
    path: "/api/v1/pos/gift-cards/cards",
    permission: "pos.gift_cards",
  },
  {
    method: "GET",
    path: "/api/v1/pos/gift-cards/cards/:id",
    permission: "pos.gift_cards",
  },
  {
    method: "GET",
    path: "/api/v1/pos/gift-cards/cards/:id/ledger",
    permission: "pos.gift_cards",
  },
  {
    method: "POST",
    path: "/api/v1/pos/gift-cards/cards/:id/top-up",
    permission: "pos.gift_cards",
  },
  {
    method: "POST",
    path: "/api/v1/pos/gift-cards/cards/:id/void",
    permission: "pos.gift_cards",
  },
  // PHASE-061 (W-199 — T-07, dated 2026-12-13): the external-POS token
  // admin family binds the 0215-seeded pos.api_tokens key (keys-seed-first
  // honored: the seed landed at W-193, the routes bind it in this service
  // wave). ROUTE_PERMISSIONS 1,709 → 1,713 (the FOUR routes: the token
  // register — issue/list — + the rotation pair + the revoke; the risky
  // surface's own key, never folded into a broader one — the matrix §3.37
  // disclosure; THE ORDER-PUSH ENDPOINT IS NOT HERE — it rides
  // PUBLIC_ROUTES + the token plane below, the 055 public-auth floor:
  // the presented token IS the credential, never a staff session).
  {
    method: "GET",
    path: "/api/v1/pos/tokens",
    permission: "pos.api_tokens",
  },
  {
    method: "POST",
    path: "/api/v1/pos/tokens",
    permission: "pos.api_tokens",
  },
  {
    method: "POST",
    path: "/api/v1/pos/tokens/:id/rotate",
    permission: "pos.api_tokens",
  },
  {
    method: "POST",
    path: "/api/v1/pos/tokens/:id/revoke",
    permission: "pos.api_tokens",
  },
  // PHASE-061 (W-201 — T-10, dated 2026-12-13): THE SCALE PARSE — the
  // cashier's scanned-13-digit weight-barcode query, gated on the SALE
  // FAMILY'S OWN existing key (pos.sales.sell — the least-privilege
  // floor: the checkout act, never the back-office console's key; NO new
  // permission key, the drift stays 459 = 459). ROUTE_PERMISSIONS
  // 1,713 → 1,714.
  {
    method: "POST",
    path: "/api/v1/pos/scale/parse",
    permission: "pos.sales.sell",
  },
  // PHASE-061 (W-202 — T-11/T-12, dated 2026-12-13): THE HARDWARE PROFILE
  // CONSOLE — the 0215-seeded pos.hardware key (the hardware family's
  // OWN key, seeded at the foundation wave W-193 — keys-seed-first
  // honored). FOUR routes: the register read, the create, the update
  // (the soft-active flip rides the SAME path), and the test-ack stamp
  // (the panel's client-side test action reports the W-200 service's
  // typed ack back to the row). ROUTE_PERMISSIONS 1,714 → 1,718.
  {
    method: "GET",
    path: "/api/v1/pos/hardware/profiles",
    permission: "pos.hardware",
  },
  {
    method: "POST",
    path: "/api/v1/pos/hardware/profiles",
    permission: "pos.hardware",
  },
  {
    method: "PUT",
    path: "/api/v1/pos/hardware/profiles/:id",
    permission: "pos.hardware",
  },
  // PHASE-062 (W-211 — T-03, D-04): the white-label branding write —
  // the owner's own key (platform.branding.manage, matrix §3.38) + the
  // plan-gated flag platform.theming.branding (CR-36 f, fail-closed at
  // the decorator). ROUTE_PERMISSIONS 1,719 → 1,720.
  {
    method: "PUT",
    path: "/api/v1/ux/branding",
    permission: "platform.branding.manage",
  },
  // PHASE-062 (W-212 — T-04, D-05): THE BULK OPERATIONS PLANE (FD-01 —
  // the L1-21 batch-operations home since v3.1/CR-46; PP-32 the live
  // progress; FD-10 the reversal-only undo): the runner family's
  // THREE writes — the job create, the reversal-only undo, and the
  // pending-window cancel — all gated on the 0228-seeded
  // ux.bulk-operations.execute key + the plan-gated ux.excellence_suite
  // flag (CR-36 f, fail-closed at the decorator). Every op's OWN
  // permission key (partners.update / partners.archive — the surface's
  // own keys, never new walls) is checked at the service floor at
  // submit AND re-checked per row at execution — the intersection law.
  // The reads ride SESSION_ROUTES below (every tenant member watches
  // the tenant's batch jobs). ROUTE_PERMISSIONS 1,720 → 1,723.
  {
    method: "POST",
    path: "/api/v1/ux/bulk-operations",
    permission: "ux.bulk-operations.execute",
  },
  {
    method: "POST",
    path: "/api/v1/ux/bulk-operations/:id/undo",
    permission: "ux.bulk-operations.execute",
  },
  {
    method: "POST",
    path: "/api/v1/ux/bulk-operations/:id/cancel",
    permission: "ux.bulk-operations.execute",
  },
  // PHASE-062 (W-222 — T-14, D-13): THE LOCALE PACKS PLANE'S WRITE
  // FAMILY (H-23 — the pluggable additional-locale data register):
  // the install-from-data upsert, the enable/disable metadata
  // update, and the uninstall (a DELETE of installable data, never
  // history) — all gated on the 0228-seeded platform.locales.manage
  // key (matrix §3.38) + the plan-gated platform.theming.locales
  // flag (CR-36 f, fail-closed at the decorator; BUSINESS+ENTERPRISE
  // only — the F1 law). The reads (the register, the render probe,
  // and the substrate examples catalog) ride SESSION_ROUTES below
  // (every tenant member reads them — the branding read's own
  // precedent). ROUTE_PERMISSIONS 1,719 → 1,722.
  // [dated 2026-12-14 — PHASE-063 W-230 (the W-225-deferred narrative
  // repair, the code-bearing wave this class was waiting for): this
  // wave's base/derived counts chained on the wrong ledger — the tsx
  // recount at W-225 re-derived the actual array counts (the standing
  // base was 1,735, NOT 1,719): the TRUE ledger is 1,735 → 1,738 for
  // this wave's +3; the deltas themselves are correct, the bases were
  // the drift. Never a silent edit.]
  {
    method: "POST",
    path: "/api/v1/ux/locale-packs",
    permission: "platform.locales.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/ux/locale-packs/:id",
    permission: "platform.locales.manage",
  },
  {
    method: "DELETE",
    path: "/api/v1/ux/locale-packs/:id",
    permission: "platform.locales.manage",
  },
  // PHASE-062 (W-223 — T-15, D-14): THE SYNC CONFLICT RESOLUTION
  // SURFACES (TB-34/OA-02): the conflict list (the inbox_commands
  // REJECTED rows — the existing conflict machinery's own records)
  // + the resolutions register read + the resolution act
  // (KEEP_SERVER | KEEP_CLIENT | MANUAL_MERGE, the row + the audit
  // event) — all gated on the sync-admin family's OWN existing key
  // sync.settings.manage (the health console's key — the conflict
  // console is the health plane's deeper drill; NO new permission
  // key, the drift stays 467 = 467). ROUTE_PERMISSIONS
  // 1,722 → 1,725.
  // [dated 2026-12-14 — PHASE-063 W-230 (the W-225-deferred narrative
  // repair): this wave's base/derived counts chained on the wrong
  // ledger — the tsx recount at W-225 re-derived the actual array
  // counts: the TRUE ledger is 1,738 → 1,741 for this wave's +3 (the
  // W-222 locale-packs close 1,738 was the real base, NOT 1,722); the
  // deltas themselves are correct, the bases were the drift. Never a
  // silent edit.]
  {
    method: "GET",
    path: "/api/v1/ux/sync-conflicts",
    permission: "sync.settings.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ux/sync-conflicts/resolutions",
    permission: "sync.settings.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ux/sync-conflicts/resolutions",
    permission: "sync.settings.manage",
  },
  // PHASE-062 (W-224 — T-18, D-15): THE MAPS PLANE'S COMPOSITION READ
  // (R-13 — the route & customer maps): the route-points composition
  // (the tenant's geocoded customer points with their route composition
  // + the without-location disclosure — the route-visit planning map)
  // gated on the DISTRIBUTION family's OWN existing key
  // distribution.routes.manage (the map surface rides the routes board,
  // the board's own permission; NO new key — the 0228 least-privilege
  // floor's own letter, the drift stays 467 = 467). The provider-port
  // CONFIG read rides SESSION_ROUTES below (env-derived deployment
  // data only, never a tenant row). ROUTE_PERMISSIONS
  // 1,728 → 1,729.
  // [dated 2026-12-14 — PHASE-063 W-230 (the W-225-deferred narrative
  // repair): this wave's base/derived counts chained on the wrong
  // ledger — the tsx recount at W-225 re-derived the actual array
  // counts: the TRUE ledger is 1,741 → 1,742 for this wave's +1 (the
  // W-223 sync-conflicts close 1,741 was the real base, NOT 1,728);
  // the delta itself is correct, the base was the drift. Never a
  // silent edit.]
  {
    method: "GET",
    path: "/api/v1/ux/maps/route-points",
    permission: "distribution.routes.manage",
  },
  {
    method: "POST",
    path: "/api/v1/pos/hardware/profiles/:id/test-result",
    permission: "pos.hardware",
  },
  // PHASE-061 (W-203 — T-13, dated 2026-12-13): THE GIFT-CARD LIABILITY
  // READ — the register console's own roll (D-14: the G-78 GL-vs-register
  // tie through the reporting registry's ONE query engine — the same
  // derivation the period-close golden asserts), gated on the
  // gift-card family's OWN existing key (NO new permission key, the
  // drift stays 459 = 459 — the least-privilege floor: the console's
  // own read). ROUTE_PERMISSIONS 1,718 → 1,719.
  {
    method: "GET",
    path: "/api/v1/pos/gift-cards/liability",
    permission: "pos.gift_cards",
  },
  {
    method: "GET",
    path: "/api/v1/crm/tasks",
    permission: "crm.tasks.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/tasks",
    permission: "crm.tasks.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/crm/tasks/:id",
    permission: "crm.tasks.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/tasks/:id/complete",
    permission: "crm.tasks.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/tasks/:id/cancel",
    permission: "crm.tasks.manage",
  },
  {
    method: "GET",
    path: "/api/v1/crm/activities",
    permission: "crm.activities.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/activities",
    permission: "crm.activities.manage",
  },
  {
    method: "GET",
    path: "/api/v1/crm/dashboard-summary",
    permission: "crm.leads.manage",
  },
  {
    method: "GET",
    path: "/api/v1/crm/contracts",
    permission: "crm.contracts.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/contracts",
    permission: "crm.contracts.manage",
  },
  {
    method: "GET",
    path: "/api/v1/crm/contracts/:id",
    permission: "crm.contracts.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/crm/contracts/:id",
    permission: "crm.contracts.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/contracts/:id/activate",
    permission: "crm.contracts.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/contracts/:id/cancel",
    permission: "crm.contracts.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/contracts/:id/renew",
    permission: "crm.contracts.manage",
  },
  {
    method: "GET",
    path: "/api/v1/crm/contracts/:id/schedule",
    permission: "crm.contracts.manage",
  },
  {
    method: "GET",
    path: "/api/v1/crm/contracts/:id/billing-preview",
    permission: "crm.contracts.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/contracts/:id/advances",
    permission: "crm.contracts.manage",
  },
  {
    method: "GET",
    path: "/api/v1/crm/contracts/:id/advances",
    permission: "crm.contracts.manage",
  },
  {
    method: "GET",
    path: "/api/v1/crm/contract-invoices",
    permission: "crm.contracts.manage",
  },
  {
    method: "GET",
    path: "/api/v1/crm/billing-runs",
    permission: "crm.contracts.bill",
  },
  {
    method: "POST",
    path: "/api/v1/crm/billing-runs",
    permission: "crm.contracts.bill",
  },
  {
    method: "GET",
    path: "/api/v1/crm/time-entries",
    permission: "crm.contracts.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/time-entries",
    permission: "crm.contracts.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/crm/time-entries/:id",
    permission: "crm.contracts.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/time-entries/:id/void",
    permission: "crm.contracts.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/time/timesheets/review",
    permission: "crm.contracts.manage",
  },
  {
    method: "GET",
    path: "/api/v1/crm/service-orders",
    permission: "crm.service_orders.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/service-orders",
    permission: "crm.service_orders.manage",
  },
  {
    method: "GET",
    path: "/api/v1/crm/service-orders/:id",
    permission: "crm.service_orders.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/crm/service-orders/:id",
    permission: "crm.service_orders.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/service-orders/:id/approve",
    permission: "crm.service_orders.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/service-orders/:id/log-hours",
    permission: "crm.service_orders.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/service-orders/:id/complete",
    permission: "crm.service_orders.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/service-orders/:id/invoice",
    permission: "crm.service_orders.manage",
  },
  {
    method: "POST",
    path: "/api/v1/crm/service-orders/:id/cancel",
    permission: "crm.service_orders.manage",
  },

  // PHASE-020 (MASTER-PLAN §8; matrix §3.8/§3.9): the device registry
  // plane (register/attest under the sync register key; list/patch under
  // the identity manage key; revoke under its own key — self revoke is
  // allowed, a device may kill its own credential) and the sync admin
  // plane (health under sync settings; reconciliation + drafts reassign
  // under the revoke key — both are the revoked-device close-out journey).
  // The sync data plane itself (status/pull/push/acks) is session-
  // authenticated self-scope — SESSION_ROUTES below; the device refresh
  // credential exchange is public — PUBLIC_ROUTES below.
  {
    method: "POST",
    path: "/api/v1/devices",
    permission: "sync.devices.register",
  },
  {
    method: "GET",
    path: "/api/v1/devices",
    permission: "identity.devices.manage",
  },
  {
    method: "GET",
    path: "/api/v1/devices/:id",
    permission: "identity.devices.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/devices/:id",
    permission: "identity.devices.manage",
  },
  {
    method: "POST",
    path: "/api/v1/devices/:id/attest",
    permission: "sync.devices.register",
  },
  {
    method: "POST",
    path: "/api/v1/devices/:id/revoke",
    permission: "sync.devices.revoke",
    self: true,
  },
  // PHASE-022 · DR-P22-07 (integrations §3.5): the device-token opt-in
  // surface. Gated like device patch (identity.devices.manage) with the
  // revoke pattern's self scope — the device itself calls it
  // post-registration with its device credentials (the access-token
  // session resolves the user; the handler enforces the ownership
  // boundary: the device's own user, or an admin holding the key).
  {
    method: "PUT",
    path: "/api/v1/devices/:id/push-token",
    permission: "identity.devices.manage",
    self: true,
  },
  {
    method: "GET",
    path: "/api/v1/sync/admin/health",
    permission: "sync.settings.manage",
  },
  {
    method: "GET",
    path: "/api/v1/sync/admin/reconciliation",
    permission: "sync.devices.revoke",
  },
  {
    method: "POST",
    path: "/api/v1/sync/admin/drafts/reassign",
    permission: "sync.devices.revoke",
  },

  // PHASE-045 (T-03 — matrix §3.24, the six 0086-seeded hr.* keys): the
  // shift-template + roster-grid surface rides hr.shifts (the attendance
  // and import routes land with T-04/T-05 on hr.attendance /
  // hr.attendance.import).
  {
    method: "POST",
    path: "/api/v1/hr/shifts",
    permission: "hr.shifts",
  },
  {
    method: "GET",
    path: "/api/v1/hr/shifts",
    permission: "hr.shifts",
  },
  {
    method: "GET",
    path: "/api/v1/hr/shifts/:id",
    permission: "hr.shifts",
  },
  {
    method: "PUT",
    path: "/api/v1/hr/shifts/:id",
    permission: "hr.shifts",
  },
  {
    method: "POST",
    path: "/api/v1/hr/shifts/:id/activate",
    permission: "hr.shifts",
  },
  {
    method: "POST",
    path: "/api/v1/hr/shifts/:id/deactivate",
    permission: "hr.shifts",
  },
  {
    method: "GET",
    path: "/api/v1/hr/roster",
    permission: "hr.shifts",
  },
  {
    method: "PUT",
    path: "/api/v1/hr/roster/cell",
    permission: "hr.shifts",
  },
  {
    method: "POST",
    path: "/api/v1/hr/roster/cell/clear",
    permission: "hr.shifts",
  },
  {
    method: "POST",
    path: "/api/v1/hr/roster/rotation",
    permission: "hr.shifts",
  },

  // PHASE-045 (T-04 — matrix §3.23): the attendance surface rides
  // hr.attendance — session capture, the one-shot checkout (BR-082),
  // the daily register, the exception board, and the derivation run.
  // The DEVICE-import pipeline (T-05) lands on hr.attendance.import.
  {
    method: "POST",
    path: "/api/v1/hr/attendance/records",
    permission: "hr.attendance",
  },
  {
    method: "POST",
    path: "/api/v1/hr/attendance/records/:id/checkout",
    permission: "hr.attendance",
  },
  {
    method: "GET",
    path: "/api/v1/hr/attendance/register",
    permission: "hr.attendance",
  },
  {
    method: "GET",
    path: "/api/v1/hr/attendance/exceptions",
    permission: "hr.attendance",
  },
  {
    method: "POST",
    path: "/api/v1/hr/attendance/derive",
    permission: "hr.attendance",
  },

  // PHASE-045 (T-05 — the 0086 seed's split): the DEVICE-IMPORT WIZARD
  // (preview, commit, the column mapping) rides hr.attendance.import
  // ("run the device-import wizard"); the REVIEW surface (the import
  // log + the anomaly quarantine + the resolve action) rides
  // hr.attendance (the register's management key).
  {
    method: "POST",
    path: "/api/v1/hr/attendance/import/preview",
    permission: "hr.attendance.import",
  },
  {
    method: "POST",
    path: "/api/v1/hr/attendance/import/commit",
    permission: "hr.attendance.import",
  },
  {
    method: "GET",
    path: "/api/v1/hr/attendance/import/mapping",
    permission: "hr.attendance.import",
  },
  {
    method: "PUT",
    path: "/api/v1/hr/attendance/import/mapping",
    permission: "hr.attendance.import",
  },
  {
    method: "GET",
    path: "/api/v1/hr/attendance/import/batches",
    permission: "hr.attendance",
  },
  {
    method: "GET",
    path: "/api/v1/hr/attendance/import/anomalies",
    permission: "hr.attendance",
  },
  {
    method: "POST",
    path: "/api/v1/hr/attendance/import/anomalies/:id/resolve",
    permission: "hr.attendance",
  },

  // PHASE-045 (T-06 — matrix §3.23): the overtime surface rides
  // hr.overtime — the tier rules, the tier match, the weekend setting,
  // and the entries' simple-approval lifecycle.
  {
    method: "POST",
    path: "/api/v1/hr/overtime/rules",
    permission: "hr.overtime",
  },
  {
    method: "GET",
    path: "/api/v1/hr/overtime/rules",
    permission: "hr.overtime",
  },
  {
    method: "PUT",
    path: "/api/v1/hr/overtime/rules/:id",
    permission: "hr.overtime",
  },
  {
    method: "POST",
    path: "/api/v1/hr/overtime/rules/:id/activate",
    permission: "hr.overtime",
  },
  {
    method: "POST",
    path: "/api/v1/hr/overtime/rules/:id/deactivate",
    permission: "hr.overtime",
  },
  {
    method: "GET",
    path: "/api/v1/hr/overtime/tier",
    permission: "hr.overtime",
  },
  {
    method: "GET",
    path: "/api/v1/hr/overtime/weekend",
    permission: "hr.overtime",
  },
  {
    method: "PUT",
    path: "/api/v1/hr/overtime/weekend",
    permission: "hr.overtime",
  },
  {
    method: "POST",
    path: "/api/v1/hr/overtime/entries",
    permission: "hr.overtime",
  },
  {
    method: "POST",
    path: "/api/v1/hr/overtime/entries/:id/approve",
    permission: "hr.overtime",
  },
  {
    method: "POST",
    path: "/api/v1/hr/overtime/entries/:id/reject",
    permission: "hr.overtime",
  },
  {
    method: "GET",
    path: "/api/v1/hr/overtime/entries",
    permission: "hr.overtime",
  },

  // PHASE-045 (T-07 — matrix §3.23): the leave surface rides hr.leave —
  // the type catalog, the balance cells, the request lifecycle (the
  // simple-approval chain), the accrual policy run, and the rollover.
  {
    method: "POST",
    path: "/api/v1/hr/leave/types",
    permission: "hr.leave",
  },
  {
    method: "GET",
    path: "/api/v1/hr/leave/types",
    permission: "hr.leave",
  },
  {
    method: "PUT",
    path: "/api/v1/hr/leave/types/:id",
    permission: "hr.leave",
  },
  {
    method: "POST",
    path: "/api/v1/hr/leave/types/:id/activate",
    permission: "hr.leave",
  },
  {
    method: "POST",
    path: "/api/v1/hr/leave/types/:id/deactivate",
    permission: "hr.leave",
  },
  {
    method: "GET",
    path: "/api/v1/hr/leave/balances",
    permission: "hr.leave",
  },
  {
    method: "POST",
    path: "/api/v1/hr/leave/requests",
    permission: "hr.leave",
  },
  {
    method: "POST",
    path: "/api/v1/hr/leave/requests/:id/approve",
    permission: "hr.leave",
  },
  {
    method: "POST",
    path: "/api/v1/hr/leave/requests/:id/reject",
    permission: "hr.leave",
  },
  {
    method: "POST",
    path: "/api/v1/hr/leave/requests/:id/cancel",
    permission: "hr.leave",
  },
  {
    method: "GET",
    path: "/api/v1/hr/leave/requests",
    permission: "hr.leave",
  },
  {
    method: "POST",
    path: "/api/v1/hr/leave/accrual",
    permission: "hr.leave",
  },
  {
    method: "POST",
    path: "/api/v1/hr/leave/rollover",
    permission: "hr.leave",
  },

  // PHASE-045 (T-08 — matrix §3.23): the holiday-calendars surface
  // rides hr.attendance (the register's absence derivation is the
  // primary consumer; the overtime HOLIDAY tier follows the same
  // calendar — no dedicated key was seeded and none is invented).
  {
    method: "POST",
    path: "/api/v1/hr/holiday-calendars",
    permission: "hr.attendance",
  },
  {
    method: "GET",
    path: "/api/v1/hr/holiday-calendars",
    permission: "hr.attendance",
  },
  {
    method: "PUT",
    path: "/api/v1/hr/holiday-calendars/:id",
    permission: "hr.attendance",
  },
  {
    method: "POST",
    path: "/api/v1/hr/holiday-calendars/:id/activate",
    permission: "hr.attendance",
  },
  {
    method: "POST",
    path: "/api/v1/hr/holiday-calendars/:id/deactivate",
    permission: "hr.attendance",
  },
  {
    method: "POST",
    path: "/api/v1/hr/holiday-calendars/:id/holidays",
    permission: "hr.attendance",
  },
  {
    method: "DELETE",
    path: "/api/v1/hr/holiday-calendars/:id/holidays/:holidayId",
    permission: "hr.attendance",
  },
  {
    method: "GET",
    path: "/api/v1/hr/holidays",
    permission: "hr.attendance",
  },

  // PHASE-045 (T-09 — matrix §3.23's dated note): the employee ↔ user
  // identity bridge (HR-13) — employee-MASTER maintenance riding the
  // payroll employee keys (the link writes employees.user_id), NEVER an
  // hr.* key and NEVER a user-administration key: the SoD law — linking
  // an employee to a user grants nothing; HR data visibility rides HR
  // permissions only (the dedicated attack test pins it).
  {
    method: "POST",
    path: "/api/v1/hr/employees/:id/link-user",
    permission: "payroll.employees.manage",
  },
  {
    method: "POST",
    path: "/api/v1/hr/employees/:id/unlink-user",
    permission: "payroll.employees.manage",
  },
  {
    method: "GET",
    path: "/api/v1/hr/employees/:id/bridge",
    permission: "payroll.employees.view",
  },

  // PHASE-045 (T-10 — matrix §3.23's dated note): the payroll variable
  // feeds — the per-pay-period overtime / absence / late feeds + the
  // leave balance snapshot (PHASE-046's variable-component inputs). The
  // feed is the PAYROLL PREPARATION read: it rides payroll.runs.view
  // (the payroll_officer's run-surface key) — the consumer-side handoff
  // of the hr cluster's facts; it grants no hr management surface.
  {
    method: "GET",
    path: "/api/v1/hr/feeds/variable",
    permission: "payroll.runs.view",
  },

  // PHASE-045 (T-11 — matrix §3.23's dated note): the goldens G-50/G-51
  // — the leave family's ONLY ledger surfaces (the period-end accrual
  // posting, policy-gated; the encashment settlement through the payout
  // machinery). Both are POSTING acts riding payroll.runs.post (the
  // ledger-writing key, the SoD three-way split: create ≠ approve ≠
  // post), never an hr.* management key.
  {
    method: "POST",
    path: "/api/v1/hr/leave/accrual/posting",
    permission: "payroll.runs.post",
  },
  {
    method: "POST",
    path: "/api/v1/hr/leave/encashment",
    permission: "payroll.runs.post",
  },

  // PHASE-046 (W-3 — matrix §3.24's dated note, D-13): the G-52
  // remittance settlement — the statutory liability's ONLY settlement
  // path (DR DEDUCTIONS_PAYABLE · CR cash + the payroll_payout movement,
  // the statutory_summary's accrued → remitted). A POSTING act riding
  // payroll.runs.post (the ledger-writing key, the SoD three-way split:
  // create ≠ approve ≠ post), never a payroll.statutory.* management
  // key (those gate the verification + export surfaces).
  {
    method: "POST",
    path: "/api/v1/payroll/runs/:id/remit",
    permission: "payroll.runs.post",
  },

  // PHASE-046 (W-4 — matrix §3.24's dated note, D-10/D-13): the BR-085
  // VERIFICATION ACT — the REQUIRES_VERIFICATION → VERIFIED flip (the
  // one-conditional-UPDATE CAS + the SoD law: the verifier ≠ the row's
  // last editor + the audit trail). Owner-only by seed (the act unblocks
  // legal postings) riding payroll.statutory.verify, NEVER
  // payroll.statutory — the management key must not carry the flip (the
  // SoD split D-10).
  {
    method: "POST",
    path: "/api/v1/payroll/statutory/profiles/:id/verify",
    permission: "payroll.statutory.verify",
  },

  // PHASE-046 (W-4 — matrix §3.24's dated note, T-08/IN-06): the GOSI
  // remittance export — the run's frozen statutory liability as
  // XLSX/CSV (the 028 exceljs pattern: RTL view at locale=ar, tabular
  // 4dp, the per-employee contribution breakdown + totals). A READ-ONLY
  // audited artifact (BR-086 — payroll.remittance_exported; no register
  // writes, no new machinery) riding payroll.statutory (the management
  // key, D-13's export law); exports + PHASE-055 are the path — NO
  // live-government-API claim exists anywhere (IN-06).
  {
    method: "GET",
    path: "/api/v1/payroll/runs/:id/remittance-export",
    permission: "payroll.statutory",
  },

  // PHASE-046 (W-5 — matrix §3.24's guarded-routes paragraph, D-16): the
  // compliance screen's THREE MANAGEMENT LISTS (the /payroll/
  // statutory-profiles tabs) — every statutory row of the tenant (any
  // status, any effective window), READ-ONLY on the management key
  // (BR-086's read family: a read never stamps; the badges ride the
  // rows' own status/citation fields, the verify act stays the single
  // writer at its own owner-only key).
  {
    method: "GET",
    path: "/api/v1/payroll/statutory/profiles",
    permission: "payroll.statutory",
  },
  {
    method: "GET",
    path: "/api/v1/payroll/statutory/brackets",
    permission: "payroll.statutory",
  },
  {
    method: "GET",
    path: "/api/v1/payroll/statutory/eosb-rules",
    permission: "payroll.statutory",
  },

  // PHASE-046 (W-5 — matrix §3.24's guarded-routes paragraph, D-16): the
  // EOSB screen's two views — the calculations register + the BR-087
  // reconciliation (entitlement ↔ provision ↔ settled). READ-ONLY on
  // payroll.eosb (the management key; the views never carry the posting
  // act — the true-up rides the ledger key below).
  {
    method: "GET",
    path: "/api/v1/payroll/eosb/calculations",
    permission: "payroll.eosb",
  },
  {
    method: "GET",
    path: "/api/v1/payroll/eosb/reconciliation",
    permission: "payroll.eosb",
  },

  // PHASE-046 (W-5 — matrix §3.24's guarded-routes paragraph, D-16): the
  // EOSB TRUE-UP TRIGGER — the W-2 engine's delta-only G-54 act exposed
  // unchanged. The ledger act rides the EXISTING payroll.runs.post key
  // (the G-50/G-51 law — never payroll.eosb: the management key must not
  // carry a posting act).
  {
    method: "POST",
    path: "/api/v1/payroll/eosb/true-up",
    permission: "payroll.runs.post",
  },

  // PHASE-045 (T-14 — matrix §3.23 + the 0086 seed note): the employee
  // self-service plane — the OWN-ROWS reads (summary, attendance
  // calendar, roster, the leave world) + the two narrow writes
  // (create-own-request, cancel-own-PENDING). Every row rides
  // hr.self_service marked self: true — runtime-granted to every
  // authenticated user (the SELF_SCOPE_KEYS mechanism), the ownership
  // boundary being the identity bridge (the employee scope resolved
  // from the acting user; an unlinked user is the typed
  // HR_SELF_NOT_LINKED refusal). Approve/reject stay on /hr/leave
  // under hr.leave — this plane grants NO management surface.
  {
    method: "GET",
    path: "/api/v1/hr/self/summary",
    permission: "hr.self_service",
    self: true,
  },
  {
    method: "GET",
    path: "/api/v1/hr/self/attendance",
    permission: "hr.self_service",
    self: true,
  },
  {
    method: "GET",
    path: "/api/v1/hr/self/roster",
    permission: "hr.self_service",
    self: true,
  },
  {
    method: "GET",
    path: "/api/v1/hr/self/leave/types",
    permission: "hr.self_service",
    self: true,
  },
  {
    method: "GET",
    path: "/api/v1/hr/self/leave/balances",
    permission: "hr.self_service",
    self: true,
  },
  {
    method: "GET",
    path: "/api/v1/hr/self/leave/requests",
    permission: "hr.self_service",
    self: true,
  },
  {
    method: "POST",
    path: "/api/v1/hr/self/leave/requests",
    permission: "hr.self_service",
    self: true,
  },
  {
    method: "POST",
    path: "/api/v1/hr/self/leave/requests/:id/cancel",
    permission: "hr.self_service",
    self: true,
  },

  // PHASE-047 (W-2 — matrix §3.25, the 0098 §1 seed): the talent
  // performance + goals families. The family-cluster mapping (the
  // matrix's guarded-routes note): the performance plane's reads ride
  // hr.performance.view (the scorecard's framework data included — the
  // accountant's read plane); the manage-side writes (cycle lifecycle,
  // calibration, goal authoring, the competency dictionary) ride
  // hr.performance.manage; the OWN-ROWS acts (draft/submit reviews,
  // the own goals read, the KRI progress triage) ride
  // hr.performance.review — the reviewer/owner identity is resolved
  // from the acting user through the identity bridge at the service
  // boundary (never a client-supplied id); the competency dictionary's
  // writes ride hr.competency.manage. BR-090's law holds at the
  // service boundary: the aggregate-360 read returns only the ≥ 3
  // per-relationship aggregates — never an attributed source.
  {
    method: "POST",
    path: "/api/v1/hr/performance/cycles",
    permission: "hr.performance.manage",
  },
  {
    method: "GET",
    path: "/api/v1/hr/performance/cycles",
    permission: "hr.performance.view",
  },
  {
    method: "GET",
    path: "/api/v1/hr/performance/cycles/:id",
    permission: "hr.performance.view",
  },
  {
    method: "POST",
    path: "/api/v1/hr/performance/cycles/:id/activate",
    permission: "hr.performance.manage",
  },
  {
    method: "POST",
    path: "/api/v1/hr/performance/cycles/:id/calibrate",
    permission: "hr.performance.manage",
  },
  {
    method: "POST",
    path: "/api/v1/hr/performance/cycles/:id/close",
    permission: "hr.performance.manage",
  },
  {
    method: "GET",
    path: "/api/v1/hr/performance/cycles/:id/reviews",
    permission: "hr.performance.view",
  },
  {
    method: "GET",
    path: "/api/v1/hr/performance/cycles/:id/reviews/:revieweeId/aggregate-360",
    permission: "hr.performance.view",
  },
  {
    method: "POST",
    path: "/api/v1/hr/performance/reviews/draft",
    permission: "hr.performance.review",
  },
  {
    method: "POST",
    path: "/api/v1/hr/performance/reviews/submit",
    permission: "hr.performance.review",
  },
  {
    method: "GET",
    path: "/api/v1/hr/performance/reviews/own",
    permission: "hr.performance.review",
  },
  {
    method: "POST",
    path: "/api/v1/hr/performance/reviews/calibrate",
    permission: "hr.performance.manage",
  },
  {
    method: "POST",
    path: "/api/v1/hr/competencies",
    permission: "hr.competency.manage",
  },
  {
    method: "GET",
    path: "/api/v1/hr/competencies",
    permission: "hr.performance.view",
  },
  {
    method: "PUT",
    path: "/api/v1/hr/competencies/:id",
    permission: "hr.competency.manage",
  },
  {
    method: "POST",
    path: "/api/v1/hr/competencies/:id/activate",
    permission: "hr.competency.manage",
  },
  {
    method: "POST",
    path: "/api/v1/hr/competencies/:id/deactivate",
    permission: "hr.competency.manage",
  },
  {
    method: "GET",
    path: "/api/v1/hr/competencies/levels",
    permission: "hr.performance.view",
  },
  {
    method: "PUT",
    path: "/api/v1/hr/competencies/levels/:level",
    permission: "hr.competency.manage",
  },
  {
    method: "POST",
    path: "/api/v1/hr/goals",
    permission: "hr.performance.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/hr/goals/:id",
    permission: "hr.performance.manage",
  },
  {
    method: "GET",
    path: "/api/v1/hr/goals/tree",
    permission: "hr.performance.view",
  },
  {
    method: "GET",
    path: "/api/v1/hr/goals/own",
    permission: "hr.performance.review",
  },
  {
    method: "POST",
    path: "/api/v1/hr/goals/:id/progress",
    permission: "hr.performance.review",
  },
  {
    method: "GET",
    path: "/api/v1/hr/goals/validate",
    permission: "hr.performance.view",
  },
  // PHASE-047 (W-3 — matrix §3.25, the 0098 §1 seed): the recruitment
  // + training/org/documents families (T-07 + T-08 + T-09). The
  // family-cluster mapping (the matrix's guarded-routes note): the
  // recruitment reads ride hr.recruitment.view; the pipeline's writes
  // (vacancies, applicants, the stage/reopen/hire acts, interview
  // scheduling) ride hr.recruitment.manage; the panelist's OWN
  // scorecard rides hr.recruitment.interview (the acting user's
  // linked employee is resolved at the service boundary — the
  // own-rows law, never a client-supplied panelist id). The training
  // reads ride hr.training.view; the family's writes (programs,
  // enrollments, the certification register — the family-cluster
  // mapping: the view key names all three surfaces) ride
  // hr.training.manage. The org reads ride hr.org.view; the tree and
  // position writes (the D-09 cycle-safe moves) ride hr.org.manage.
  // The document register's reads AND writes ride hr.documents.manage
  // (the register's own permission plane — the PII inventory's law:
  // the numbers surface only here), and the hr-expiry-sweep's
  // registration surface rides the same key (the compliance plane's
  // config).
  {
    method: "POST",
    path: "/api/v1/hr/recruitment/vacancies",
    permission: "hr.recruitment.manage",
  },
  {
    method: "GET",
    path: "/api/v1/hr/recruitment/vacancies",
    permission: "hr.recruitment.view",
  },
  {
    method: "GET",
    path: "/api/v1/hr/recruitment/vacancies/:id",
    permission: "hr.recruitment.view",
  },
  {
    method: "POST",
    path: "/api/v1/hr/recruitment/vacancies/:id/transition",
    permission: "hr.recruitment.manage",
  },
  {
    method: "POST",
    path: "/api/v1/hr/recruitment/applicants",
    permission: "hr.recruitment.manage",
  },
  {
    method: "GET",
    path: "/api/v1/hr/recruitment/applicants",
    permission: "hr.recruitment.view",
  },
  {
    method: "GET",
    path: "/api/v1/hr/recruitment/applicants/:id",
    permission: "hr.recruitment.view",
  },
  {
    method: "POST",
    path: "/api/v1/hr/recruitment/applicants/:id/stage",
    permission: "hr.recruitment.manage",
  },
  {
    method: "POST",
    path: "/api/v1/hr/recruitment/applicants/:id/reopen",
    permission: "hr.recruitment.manage",
  },
  {
    method: "POST",
    path: "/api/v1/hr/recruitment/applicants/:id/hire",
    permission: "hr.recruitment.manage",
  },
  {
    method: "POST",
    path: "/api/v1/hr/recruitment/interviews",
    permission: "hr.recruitment.manage",
  },
  {
    method: "GET",
    path: "/api/v1/hr/recruitment/interviews",
    permission: "hr.recruitment.view",
  },
  {
    method: "PUT",
    path: "/api/v1/hr/recruitment/interviews/:id/scorecard",
    permission: "hr.recruitment.interview",
  },
  {
    method: "POST",
    path: "/api/v1/hr/training/programs",
    permission: "hr.training.manage",
  },
  {
    method: "GET",
    path: "/api/v1/hr/training/programs",
    permission: "hr.training.view",
  },
  {
    method: "GET",
    path: "/api/v1/hr/training/programs/:id",
    permission: "hr.training.view",
  },
  {
    method: "PATCH",
    path: "/api/v1/hr/training/programs/:id",
    permission: "hr.training.manage",
  },
  {
    method: "POST",
    path: "/api/v1/hr/training/enrollments",
    permission: "hr.training.manage",
  },
  {
    method: "GET",
    path: "/api/v1/hr/training/enrollments",
    permission: "hr.training.view",
  },
  {
    method: "PATCH",
    path: "/api/v1/hr/training/enrollments/:id",
    permission: "hr.training.manage",
  },
  {
    method: "POST",
    path: "/api/v1/hr/training/certifications",
    permission: "hr.training.manage",
  },
  {
    method: "GET",
    path: "/api/v1/hr/training/certifications",
    permission: "hr.training.view",
  },
  {
    method: "PATCH",
    path: "/api/v1/hr/training/certifications/:id",
    permission: "hr.training.manage",
  },
  {
    method: "POST",
    path: "/api/v1/hr/org/units",
    permission: "hr.org.manage",
  },
  {
    method: "GET",
    path: "/api/v1/hr/org/units",
    permission: "hr.org.view",
  },
  {
    method: "PATCH",
    path: "/api/v1/hr/org/units/:id",
    permission: "hr.org.manage",
  },
  {
    method: "POST",
    path: "/api/v1/hr/positions",
    permission: "hr.org.manage",
  },
  {
    method: "GET",
    path: "/api/v1/hr/positions",
    permission: "hr.org.view",
  },
  {
    method: "PATCH",
    path: "/api/v1/hr/positions/:id",
    permission: "hr.org.manage",
  },
  {
    method: "POST",
    path: "/api/v1/hr/documents",
    permission: "hr.documents.manage",
  },
  {
    method: "GET",
    path: "/api/v1/hr/documents",
    permission: "hr.documents.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/hr/documents/:id",
    permission: "hr.documents.manage",
  },
  {
    method: "DELETE",
    path: "/api/v1/hr/documents/:id",
    permission: "hr.documents.manage",
  },
  {
    method: "GET",
    path: "/api/v1/hr/alerts/expiry-sweep",
    permission: "hr.documents.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/hr/alerts/expiry-sweep",
    permission: "hr.documents.manage",
  },
  // PHASE-047 (W-4 — matrix §3.25, the 0098 §1 seed): the external HR
  // bridges (T-10, D-07 — the three export contracts + the two import
  // paths). The family-cluster mapping (the W-3 precedent — no new
  // keys, drift stays 312 = 312): the employee-master and
  // employment-org-snapshot exports ride payroll.employees.view — the
  // employment master's own read plane (the 045 bridge-read precedent;
  // the org axes are D-01's documented extensions riding the master as
  // the employment record's placement columns); the appraisal-results
  // export rides hr.performance.view — the performance plane's read
  // key (BR-090's posture holds structurally: the contract ships the
  // MANAGER outcomes only, no reviewer axis, no 360 input rows); the
  // appraisal-results import rides hr.performance.manage — the
  // manage-side bulk act (the reviewer identity is the DATA's own, the
  // external system's manager; the acting user is the importing
  // administrator — the own-rows law is the in-app /review surface's);
  // the training-completions import rides hr.training.manage — the
  // family's write key.
  {
    method: "GET",
    path: "/api/v1/hr/bridges/exports/employee-master",
    permission: "payroll.employees.view",
  },
  {
    method: "GET",
    path: "/api/v1/hr/bridges/exports/employment-org-snapshot",
    permission: "payroll.employees.view",
  },
  {
    method: "GET",
    path: "/api/v1/hr/bridges/exports/appraisal-results",
    permission: "hr.performance.view",
  },
  {
    method: "POST",
    path: "/api/v1/hr/bridges/imports/appraisal-results",
    permission: "hr.performance.manage",
  },
  {
    method: "POST",
    path: "/api/v1/hr/bridges/imports/training-completions",
    permission: "hr.training.manage",
  },
  // PHASE-047 (W-5 — T-14, the 360 extension's composition reads): four
  // READ routes on the EXISTING family keys (the 046 W-5 web-plane
  // precedent — the module API serves the screen's read-model
  // composition; no new keys, drift stays 312 = 312). The trend read
  // ships ONLY the MANAGER reviews (BR-090 by construction — the 360
  // input rows never leave the aggregate read); the goals read is the
  // manage-side plane (the OWN plane stays goals/own on
  // hr.performance.review); the applicant-by-employee read returns
  // null for no-hire-link (A7-indistinguishable, never a 404 — null
  // is the common case); the placement read is D-01's documented
  // extension axes, READ-ONLY on the employees substrate.
  {
    method: "GET",
    path: "/api/v1/hr/performance/reviews/for-employee/:employeeId",
    permission: "hr.performance.view",
  },
  {
    method: "GET",
    path: "/api/v1/hr/goals/for-employee/:employeeId",
    permission: "hr.performance.view",
  },
  {
    method: "GET",
    path: "/api/v1/hr/recruitment/applicants/by-employee/:employeeId",
    permission: "hr.recruitment.view",
  },
  {
    method: "GET",
    path: "/api/v1/hr/org/placement/:employeeId",
    permission: "hr.org.view",
  },

  // PHASE-048 (W-9 — T-05 + T-06 + T-07, dated 2026-11-20; matrix §3.26):
  // the /api/v1/projects/* families BEGIN — the W-8 keys-seed-first
  // discipline's first binding wave (the fourteen projects.* keys seeded
  // at 0103 §1 bind their routes as the W-9…W-13 waves ship; this block
  // binds six of them: projects.wbs.view/manage ·
  // projects.budget.view/manage · projects.allocation.manage ·
  // projects.evm.view — 988 + 19 = 1007). The WBS board (wbs.view),
  // the cost plan (budget.view/manage), the resource allocations
  // (allocation.manage — the 14-key list carries no allocation.view:
  // the allocation plane's read + write ride the manage key), and the
  // actual collectors + INV-033 (evm.view — AC is the EVM plane's cost
  // figure, the W-10 engine's input; the accountant's finance-read
  // key). The entitlement plane rides the projects.wbs feature flag
  // (the @RequireFeature decorator — the entitlement/authorization
  // separation, D-16).
  {
    method: "GET",
    path: "/api/v1/projects/:projectId/wbs",
    permission: "projects.wbs.view",
  },
  {
    method: "GET",
    path: "/api/v1/projects/:projectId/wbs/rollup",
    permission: "projects.wbs.view",
  },
  {
    method: "POST",
    path: "/api/v1/projects/:projectId/wbs/tasks",
    permission: "projects.wbs.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/projects/wbs/tasks/:id",
    permission: "projects.wbs.manage",
  },
  {
    method: "DELETE",
    path: "/api/v1/projects/wbs/tasks/:id",
    permission: "projects.wbs.manage",
  },
  {
    method: "GET",
    path: "/api/v1/projects/:projectId/budgets",
    permission: "projects.budget.view",
  },
  {
    method: "POST",
    path: "/api/v1/projects/:projectId/budgets",
    permission: "projects.budget.manage",
  },
  {
    method: "GET",
    path: "/api/v1/projects/budgets/:id/lines",
    permission: "projects.budget.view",
  },
  {
    method: "PUT",
    path: "/api/v1/projects/budgets/:id/lines",
    permission: "projects.budget.manage",
  },
  {
    method: "POST",
    path: "/api/v1/projects/budgets/:id/approve",
    permission: "projects.budget.manage",
  },
  {
    method: "POST",
    path: "/api/v1/projects/budgets/:id/close",
    permission: "projects.budget.manage",
  },
  {
    method: "GET",
    path: "/api/v1/projects/:projectId/budget-curve",
    permission: "projects.budget.view",
  },
  {
    method: "GET",
    path: "/api/v1/projects/:projectId/budget-vs-actual",
    permission: "projects.budget.view",
  },
  {
    method: "GET",
    path: "/api/v1/projects/:projectId/allocations",
    permission: "projects.allocation.manage",
  },
  {
    method: "POST",
    path: "/api/v1/projects/:projectId/allocations",
    permission: "projects.allocation.manage",
  },
  {
    method: "DELETE",
    path: "/api/v1/projects/allocations/:id",
    permission: "projects.allocation.manage",
  },
  {
    method: "GET",
    path: "/api/v1/projects/:projectId/allocation-warnings",
    permission: "projects.allocation.manage",
  },
  {
    method: "GET",
    path: "/api/v1/projects/:projectId/actuals",
    permission: "projects.evm.view",
  },
  {
    method: "GET",
    path: "/api/v1/projects/:projectId/inv033",
    permission: "projects.evm.view",
  },

  // PHASE-048 (W-10 — T-08 + T-09 + the D-11 engine, dated 2026-11-20;
  // matrix §3.26): the EVM engine's own surface + the change-order gate
  // + the IAS-23 capitalization — the W-8 keys' second binding wave
  // (1007 + 11 = 1018). The EVM snapshot binds evm.view (the W-9
  // finance-read key's own engine — PV from the approved curve, the two
  // EV disciplines, AC from the collectors, CPI/SPI/ETC/EAC). The
  // change-order authoring + reads bind change_order.view (the
  // fourteen-key list ships no change_order.manage — BR-094's gate
  // makes authoring safe: a DRAFT author moves nothing until an
  // approver acts, so the view key carries the working plane), and THE
  // GATE (approve/reject) binds change_order.approve. The IAS-23
  // routes ride the BUDGET plane's keys (D-11's own scope law: the
  // capitalization rides the approved budget's lines; the fourteen-key
  // list ships no ias23 key — preview + the scope rows' read →
  // budget.view, capitalize → budget.manage, the dated reading recorded
  // here). The entitlement plane rides the projects.wbs feature flag on
  // every route (D-16).
  {
    method: "GET",
    path: "/api/v1/projects/:projectId/evm",
    permission: "projects.evm.view",
  },
  {
    method: "GET",
    path: "/api/v1/projects/:projectId/change-orders",
    permission: "projects.change_order.view",
  },
  {
    method: "POST",
    path: "/api/v1/projects/:projectId/change-orders",
    permission: "projects.change_order.view",
  },
  {
    method: "GET",
    path: "/api/v1/projects/:projectId/change-orders/ceiling",
    permission: "projects.change_order.view",
  },
  {
    method: "GET",
    path: "/api/v1/projects/change-orders/:id",
    permission: "projects.change_order.view",
  },
  {
    method: "POST",
    path: "/api/v1/projects/change-orders/:id/submit",
    permission: "projects.change_order.view",
  },
  {
    method: "POST",
    path: "/api/v1/projects/change-orders/:id/approve",
    permission: "projects.change_order.approve",
  },
  {
    method: "POST",
    path: "/api/v1/projects/change-orders/:id/reject",
    permission: "projects.change_order.approve",
  },
  {
    method: "GET",
    path: "/api/v1/projects/:projectId/ias23/preview",
    permission: "projects.budget.view",
  },
  {
    method: "POST",
    path: "/api/v1/projects/:projectId/ias23/capitalize",
    permission: "projects.budget.manage",
  },
  {
    method: "GET",
    path: "/api/v1/projects/:projectId/ias23/capitalizations",
    permission: "projects.budget.view",
  },

  // PHASE-048 (W-11 — T-10 + T-11 + T-12, dated 2026-11-20; matrix
  // §3.26): the contracting core — the W-8 keys' third binding wave
  // (1018 + 20 = 1038). The authoring + read plane binds
  // contracting.view (the W-10 gate's own reading: a DRAFT author
  // moves nothing until an approver acts, so the view key carries the
  // working plane); THE APPROVAL GATES (the sub certificate's approve
  // — the AP linkage + G-55's sub-side hold — and the progress
  // certificate's approve — BR-093's ceiling + G-57 + the generated
  // invoice + the advance amortization) bind certificates.approve; the
  // lifecycle moves (activate/close/cancel) + the voids bind
  // contracting.manage; the register's authoring/schedule + G-56's
  // release bind retention.manage. The entitlement plane rides the
  // projects.contracting feature flag on every route (D-16).
  {
    method: "GET",
    path: "/api/v1/projects/:projectId/subcontracts",
    permission: "projects.contracting.view",
  },
  {
    method: "POST",
    path: "/api/v1/projects/:projectId/subcontracts",
    permission: "projects.contracting.view",
  },
  {
    method: "GET",
    path: "/api/v1/projects/subcontracts/:id",
    permission: "projects.contracting.view",
  },
  {
    method: "POST",
    path: "/api/v1/projects/subcontracts/:id/activate",
    permission: "projects.contracting.manage",
  },
  {
    method: "POST",
    path: "/api/v1/projects/subcontracts/:id/close",
    permission: "projects.contracting.manage",
  },
  {
    method: "POST",
    path: "/api/v1/projects/subcontracts/:id/cancel",
    permission: "projects.contracting.manage",
  },
  {
    method: "GET",
    path: "/api/v1/projects/subcontracts/:id/certificates",
    permission: "projects.contracting.view",
  },
  {
    method: "POST",
    path: "/api/v1/projects/subcontracts/:id/certificates",
    permission: "projects.contracting.view",
  },
  {
    method: "POST",
    path: "/api/v1/projects/sub-certificates/:id/approve",
    permission: "projects.certificates.approve",
  },
  {
    method: "POST",
    path: "/api/v1/projects/sub-certificates/:id/void",
    permission: "projects.contracting.manage",
  },
  {
    method: "GET",
    path: "/api/v1/projects/:projectId/retention",
    permission: "projects.contracting.view",
  },
  {
    method: "POST",
    path: "/api/v1/projects/:projectId/retention/register",
    permission: "projects.retention.manage",
  },
  {
    method: "POST",
    path: "/api/v1/projects/retention/:id/schedule",
    permission: "projects.retention.manage",
  },
  {
    method: "POST",
    path: "/api/v1/projects/retention/:id/release",
    permission: "projects.retention.manage",
  },
  {
    method: "GET",
    path: "/api/v1/projects/:projectId/billing",
    permission: "projects.contracting.view",
  },
  {
    method: "GET",
    path: "/api/v1/projects/:projectId/certificates",
    permission: "projects.contracting.view",
  },
  {
    method: "POST",
    path: "/api/v1/projects/:projectId/certificates",
    permission: "projects.contracting.view",
  },
  {
    method: "POST",
    path: "/api/v1/projects/certificates/:id/submit",
    permission: "projects.contracting.view",
  },
  {
    method: "POST",
    path: "/api/v1/projects/certificates/:id/approve",
    permission: "projects.certificates.approve",
  },
  {
    method: "POST",
    path: "/api/v1/projects/certificates/:id/void",
    permission: "projects.contracting.manage",
  },

  // PHASE-048 (W-12 — T-14, dated 2026-11-20; matrix §3.26): the WBS
  // board's project pool — GET /api/v1/projects rides the WBS plane's
  // OWN view key (the board renders for WBS-only sessions; the
  // accounting module's project list keeps its own key) — the W-12
  // step-2 addition to the keys' fourth binding wave (1050 + 1 = 1051).
  {
    method: "GET",
    path: "/api/v1/projects",
    permission: "projects.wbs.view",
  },

  // PHASE-048 (W-13 — T-15, dated 2026-11-21; matrix §3.26): the
  // contracting screen's project pool — the SAME one-store read the WBS
  // board's pool rides, bound on the CONTRACTING plane's own viewer key
  // (the W-12 step-2 precedent, mirrored: the /projects/contracting screen
  // renders for contracting-only sessions; the accounting module's project
  // list keeps its own key) — the W-8 keys' fifth binding wave
  // (1051 + 1 = 1052). The entitlement plane rides the
  // projects.contracting feature flag (D-16).
  {
    method: "GET",
    path: "/api/v1/projects/contracting/pool",
    permission: "projects.contracting.view",
  },

  // PHASE-048 (W-12 — T-13, dated 2026-11-20; matrix §3.26): the field
  // service — the W-8 keys' fourth binding wave (1038 + 12 = 1050). The
  // dispatch board on the EXISTING service_orders (never a new order
  // surface — D-12): the board listing + the visit reads + THE SINGLE
  // CLOCK's SLA evaluation (both pause-aware clocks + BR-096's deduped
  // escalation) bind fieldservice.view; the status machine's transitions
  // (schedule → dispatch → respond → start → pause/resume → complete
  // with the parts-used record through the service-order line issue path
  // → close) + the visit's authoring bind fieldservice.dispatch — the
  // matrix's own wording: "the status machine's transitions + the SLA
  // pause states feed BR-096's breach escalation — the single clock
  // service's write surface". The entitlement plane rides the
  // projects.fieldservice feature flag on every route (D-16).
  {
    method: "GET",
    path: "/api/v1/projects/fieldservice/visits",
    permission: "projects.fieldservice.view",
  },
  {
    method: "GET",
    path: "/api/v1/projects/fieldservice/visits/:id",
    permission: "projects.fieldservice.view",
  },
  {
    method: "GET",
    path: "/api/v1/projects/fieldservice/visits/:id/sla",
    permission: "projects.fieldservice.view",
  },
  {
    method: "POST",
    path: "/api/v1/projects/fieldservice/visits",
    permission: "projects.fieldservice.dispatch",
  },
  {
    method: "POST",
    path: "/api/v1/projects/fieldservice/visits/:id/schedule",
    permission: "projects.fieldservice.dispatch",
  },
  {
    method: "POST",
    path: "/api/v1/projects/fieldservice/visits/:id/dispatch",
    permission: "projects.fieldservice.dispatch",
  },
  {
    method: "POST",
    path: "/api/v1/projects/fieldservice/visits/:id/respond",
    permission: "projects.fieldservice.dispatch",
  },
  {
    method: "POST",
    path: "/api/v1/projects/fieldservice/visits/:id/start",
    permission: "projects.fieldservice.dispatch",
  },
  {
    method: "POST",
    path: "/api/v1/projects/fieldservice/visits/:id/pause",
    permission: "projects.fieldservice.dispatch",
  },
  {
    method: "POST",
    path: "/api/v1/projects/fieldservice/visits/:id/resume",
    permission: "projects.fieldservice.dispatch",
  },
  {
    method: "POST",
    path: "/api/v1/projects/fieldservice/visits/:id/complete",
    permission: "projects.fieldservice.dispatch",
  },
  {
    method: "POST",
    path: "/api/v1/projects/fieldservice/visits/:id/close",
    permission: "projects.fieldservice.dispatch",
  },

  // PHASE-049 (W-17 — T-05/T-06/T-07, dated 2026-11-21; matrix §3.27):
  // the CMMS plane's first two route families — the maintenance
  // work-order engine (the status machine, the cost collectors, the step
  // results, and THE G-59 COMPLETION ACT on the manage key — the SoD
  // surface over the posting) and the preventive plans (BR-097's
  // single-open window + the checklist carry-over on the plan key).
  // The 0108-seeded keys' FIRST binding wave (1,052 + 25 = 1,077 — the
  // keys-seed-first discipline: the keys landed at W-16, the routes bind
  // as the service waves ship). The meters/spares/transfers/tags/expiry
  // families land with W-18/W-19; the web planes (W-20/W-21) on the same
  // keys. The entitlement plane rides the assets.maintenance feature
  // flag (D-16).
  {
    method: "GET",
    path: "/api/v1/assets/maintenance/orders",
    permission: "assets.maintenance.view",
  },
  {
    method: "POST",
    path: "/api/v1/assets/maintenance/orders",
    permission: "assets.maintenance.manage",
  },
  {
    method: "GET",
    path: "/api/v1/assets/maintenance/orders/:id",
    permission: "assets.maintenance.view",
  },
  {
    method: "GET",
    path: "/api/v1/assets/maintenance/orders/:id/lines",
    permission: "assets.maintenance.view",
  },
  {
    method: "GET",
    path: "/api/v1/assets/maintenance/orders/:id/steps",
    permission: "assets.maintenance.view",
  },
  {
    method: "POST",
    path: "/api/v1/assets/maintenance/orders/:id/plan",
    permission: "assets.maintenance.manage",
  },
  {
    method: "POST",
    path: "/api/v1/assets/maintenance/orders/:id/start",
    permission: "assets.maintenance.manage",
  },
  {
    method: "POST",
    path: "/api/v1/assets/maintenance/orders/:id/hold",
    permission: "assets.maintenance.manage",
  },
  {
    method: "POST",
    path: "/api/v1/assets/maintenance/orders/:id/resume",
    permission: "assets.maintenance.manage",
  },
  {
    method: "POST",
    path: "/api/v1/assets/maintenance/orders/:id/complete",
    permission: "assets.maintenance.manage",
  },
  {
    method: "POST",
    path: "/api/v1/assets/maintenance/orders/:id/lines",
    permission: "assets.maintenance.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/assets/maintenance/orders/:id/lines/:lineId",
    permission: "assets.maintenance.manage",
  },
  {
    method: "DELETE",
    path: "/api/v1/assets/maintenance/orders/:id/lines/:lineId",
    permission: "assets.maintenance.manage",
  },
  {
    method: "POST",
    path: "/api/v1/assets/maintenance/orders/:id/steps/:stepId/result",
    permission: "assets.maintenance.manage",
  },
  {
    method: "GET",
    path: "/api/v1/assets/plans",
    permission: "assets.maintenance.plan",
  },
  {
    method: "POST",
    path: "/api/v1/assets/plans",
    permission: "assets.maintenance.plan",
  },
  {
    method: "GET",
    path: "/api/v1/assets/plans/:id",
    permission: "assets.maintenance.plan",
  },
  {
    method: "PATCH",
    path: "/api/v1/assets/plans/:id",
    permission: "assets.maintenance.plan",
  },
  {
    method: "GET",
    path: "/api/v1/assets/plans/:id/tasks",
    permission: "assets.maintenance.plan",
  },
  {
    method: "POST",
    path: "/api/v1/assets/plans/:id/tasks",
    permission: "assets.maintenance.plan",
  },
  {
    method: "PATCH",
    path: "/api/v1/assets/plans/:id/tasks/:taskId",
    permission: "assets.maintenance.plan",
  },
  {
    method: "DELETE",
    path: "/api/v1/assets/plans/:id/tasks/:taskId",
    permission: "assets.maintenance.plan",
  },
  {
    method: "POST",
    path: "/api/v1/assets/plans/:id/evaluate",
    permission: "assets.maintenance.plan",
  },
  {
    method: "POST",
    path: "/api/v1/assets/plans/:id/generate",
    permission: "assets.maintenance.plan",
  },
  {
    method: "POST",
    path: "/api/v1/assets/plans/evaluate",
    permission: "assets.maintenance.plan",
  },
  // PHASE-049 (W-18 — T-08/T-09/T-10, the meters + spares + transfers
  // wave): the 0108-seeded keys' SECOND binding wave (1,077 + 16 = 1,093
  // — the dated delta in matrix §3.27). The SoD split on the transfers
  // family: the reads on assets.transfer.view; the authoring + the
  // submission on assets.maintenance.manage (the CREATOR's key — the
  // maintenance plane's operational write); the VERDICTS (the G-61 gate:
  // approve + reject) on assets.transfer.approve (the APPROVER's key —
  // creator ≠ approver at the key plane and at the service's SoD
  // backstop). The meters family: the reads on assets.meters.view, the
  // readings (the event surface — a reading evaluates the METER plans in
  // its own transaction) on assets.meters.record, and the meter
  // AUTHORING (the register + R-10's odometer designation) on
  // assets.maintenance.manage — the declared interpretation (the meters
  // keys are view/record only; the designation is a maintenance-
  // management act), recorded in the W-18 dated note. The spares family
  // rides its single assets.spares.manage key (the matrix's own set).
  // The tags/expiry families bind with W-19/W-20; the web planes
  // (W-20/W-21) on the same keys.
  {
    method: "GET",
    path: "/api/v1/assets/meters",
    permission: "assets.meters.view",
  },
  {
    method: "POST",
    path: "/api/v1/assets/meters",
    permission: "assets.maintenance.manage",
  },
  {
    method: "GET",
    path: "/api/v1/assets/meters/:id",
    permission: "assets.meters.view",
  },
  {
    method: "PATCH",
    path: "/api/v1/assets/meters/:id",
    permission: "assets.maintenance.manage",
  },
  {
    method: "GET",
    path: "/api/v1/assets/meters/:id/readings",
    permission: "assets.meters.view",
  },
  {
    method: "POST",
    path: "/api/v1/assets/meters/:id/readings",
    permission: "assets.meters.record",
  },
  {
    method: "GET",
    path: "/api/v1/assets/spares",
    permission: "assets.spares.manage",
  },
  {
    method: "POST",
    path: "/api/v1/assets/spares",
    permission: "assets.spares.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/assets/spares/:id",
    permission: "assets.spares.manage",
  },
  {
    method: "DELETE",
    path: "/api/v1/assets/spares/:id",
    permission: "assets.spares.manage",
  },
  {
    method: "GET",
    path: "/api/v1/assets/transfers",
    permission: "assets.transfer.view",
  },
  {
    method: "POST",
    path: "/api/v1/assets/transfers",
    permission: "assets.maintenance.manage",
  },
  {
    method: "GET",
    path: "/api/v1/assets/transfers/:id",
    permission: "assets.transfer.view",
  },
  {
    method: "POST",
    path: "/api/v1/assets/transfers/:id/submit",
    permission: "assets.maintenance.manage",
  },
  {
    method: "POST",
    path: "/api/v1/assets/transfers/:id/approve",
    permission: "assets.transfer.approve",
  },
  {
    method: "POST",
    path: "/api/v1/assets/transfers/:id/reject",
    permission: "assets.transfer.approve",
  },
  // PHASE-049 (W-19 — T-11/T-12, the tags + sweep + fleet-light wave):
  // the 0108-seeded keys' THIRD binding wave + the 0111 key's first
  // (1,093 + 9 = 1,102 — the dated delta in matrix §3.27's W-19 note).
  // The tags family rides its single assets.tags.manage key (the batch
  // create with the signed-code generation, the list, THE PRINT SHEET
  // payload, THE PRINTED STAMP — the single-consumption CAS seal — and
  // the register-hygiene delete). THE SCAN ROUTE rides
  // assets.maintenance.view — the DECLARED INTERPRETATION: the scan
  // resolves INTO the maintenance plane's asset card (the technician's
  // surface); the register's own reads stay on fixed_assets.assets.view.
  // THE FLEET-LIGHT REGISTER (R-10) rides assets.expiry.view (the
  // renewal-register read plane). The sweep config family rides the NEW
  // 0111-seeded assets.expiry.manage key (the sweep threshold settings
  // surface — the first 049 settings keys). The web planes (W-20/W-21)
  // bind on the same keys.
  {
    method: "POST",
    path: "/api/v1/assets/tags",
    permission: "assets.tags.manage",
  },
  {
    method: "GET",
    path: "/api/v1/assets/tags",
    permission: "assets.tags.manage",
  },
  {
    method: "GET",
    path: "/api/v1/assets/tags/print-sheet",
    permission: "assets.tags.manage",
  },
  {
    method: "POST",
    path: "/api/v1/assets/tags/:id/print",
    permission: "assets.tags.manage",
  },
  {
    method: "DELETE",
    path: "/api/v1/assets/tags/:id",
    permission: "assets.tags.manage",
  },
  {
    method: "GET",
    path: "/api/v1/assets/scan/:code",
    permission: "assets.maintenance.view",
  },
  {
    method: "GET",
    path: "/api/v1/assets/fleet-light",
    permission: "assets.expiry.view",
  },
  {
    method: "GET",
    path: "/api/v1/assets/expiry-sweep",
    permission: "assets.expiry.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/assets/expiry-sweep",
    permission: "assets.expiry.manage",
  },
  // PHASE-050 (W-25 — T-05 + T-06, dated 2026-11-23; matrix §3.28): the
  // 0116-seeded keys' FIRST binding wave (1,102 + 11 = 1,113 — the
  // keys-seed-first discipline: the TEN keys landed at W-24, the routes
  // bind as the service waves ship, every change dated at the block —
  // the 1,102 baseline anchor). The specifications plane binds
  // quality.view / quality.manage (the master-data register — the
  // 0113 grants carry DELETE by design); the NCR plane binds
  // quality.ncr.manage over the lifecycle acts (BR-102's gate + the
  // G-62 write-off door — the disposition and the close); the
  // inspection-result mapping contract's read rides quality.view. The
  // CAPA/calibration (W-26), SPC (quality.spc.view, W-27) and
  // complaints/holds/recall (W-28) families bind on their own waves.
  {
    method: "GET",
    path: "/api/v1/quality/specifications",
    permission: "quality.view",
  },
  {
    method: "POST",
    path: "/api/v1/quality/specifications",
    permission: "quality.manage",
  },
  {
    method: "GET",
    path: "/api/v1/quality/specifications/:id",
    permission: "quality.view",
  },
  {
    method: "PATCH",
    path: "/api/v1/quality/specifications/:id",
    permission: "quality.manage",
  },
  {
    method: "DELETE",
    path: "/api/v1/quality/specifications/:id",
    permission: "quality.manage",
  },
  {
    method: "GET",
    path: "/api/v1/quality/inspections/:inspectionId/map",
    permission: "quality.view",
  },
  {
    method: "GET",
    path: "/api/v1/quality/ncr",
    permission: "quality.view",
  },
  {
    method: "POST",
    path: "/api/v1/quality/ncr",
    permission: "quality.ncr.manage",
  },
  {
    method: "GET",
    path: "/api/v1/quality/ncr/:id",
    permission: "quality.view",
  },
  {
    method: "POST",
    path: "/api/v1/quality/ncr/:id/disposition",
    permission: "quality.ncr.manage",
  },
  {
    method: "POST",
    path: "/api/v1/quality/ncr/:id/close",
    permission: "quality.ncr.manage",
  },
  // PHASE-050 (W-26 — T-07 + T-08, dated 2026-11-23; matrix §3.28): the
  // keys-seed-first SECOND binding wave (1,113 + 12 = 1,125 — the
  // discipline standing: the TEN keys landed at W-24, the routes bind
  // as the service waves ship, every change dated at the block — the
  // 1,102 baseline anchor). The CAPA plane binds quality.capa.manage
  // over the lifecycle acts (the root-cause start act · the actions
  // array · BR-103's close door · the G-63 external-cost door) with
  // quality.view over the reads; the calibration plane binds
  // quality.calibration.manage (the register's create + the due-date
  // sweep's configuration — the 0116 key's own description) with
  // quality.view over the reads; the sweep-config read is the manage
  // plane (the cmms expiry-sweep precedent — the effective ladder + the
  // last run's seal is operational config, never a finance read). The
  // SPC (quality.spc.view, W-27) and complaints/holds/recall (W-28)
  // families bind on their own waves.
  {
    method: "GET",
    path: "/api/v1/quality/capa",
    permission: "quality.view",
  },
  {
    method: "POST",
    path: "/api/v1/quality/capa",
    permission: "quality.capa.manage",
  },
  {
    method: "GET",
    path: "/api/v1/quality/capa/:id",
    permission: "quality.view",
  },
  {
    method: "POST",
    path: "/api/v1/quality/capa/:id/root-cause",
    permission: "quality.capa.manage",
  },
  {
    method: "POST",
    path: "/api/v1/quality/capa/:id/actions",
    permission: "quality.capa.manage",
  },
  {
    method: "POST",
    path: "/api/v1/quality/capa/:id/external-cost",
    permission: "quality.capa.manage",
  },
  {
    method: "POST",
    path: "/api/v1/quality/capa/:id/close",
    permission: "quality.capa.manage",
  },
  {
    method: "GET",
    path: "/api/v1/quality/calibration",
    permission: "quality.view",
  },
  {
    method: "POST",
    path: "/api/v1/quality/calibration",
    permission: "quality.calibration.manage",
  },
  {
    method: "GET",
    path: "/api/v1/quality/calibration/sweep-config",
    permission: "quality.calibration.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/quality/calibration/sweep-config",
    permission: "quality.calibration.manage",
  },
  {
    method: "GET",
    path: "/api/v1/quality/calibration/:id",
    permission: "quality.view",
  },
  // PHASE-050 (W-27 — T-09 + T-10 + T-11, dated 2026-11-23; matrix §3.28):
  // the keys-seed-first THIRD binding wave (1,125 + 9 = 1,134 — the
  // discipline standing: the TEN keys landed at W-24, the routes bind as
  // the service waves ship, every change dated at the block — the 1,102
  // baseline anchor). The SPC plane binds quality.spc.view over the
  // chart + measurement reads (the `quality.spc` feature key at the
  // controller) with the INGESTION on quality.manage (the master-data
  // manage key — the 0113 S/I/U evidence discipline; the surface rides
  // quality.spc, D-12); the supplier-score plane binds quality.view over
  // the reads + the 038 feed contract's own door and quality.manage over
  // the rolling recompute (rebuildable derived data — the 0115 grants'
  // own shape); the COA plane binds quality.coa.generate over BR-104's
  // generation door (the 0116 key's own description) with quality.view
  // over the reads. The complaints/holds/recall (W-28) families bind on
  // their own wave.
  {
    method: "GET",
    path: "/api/v1/quality/spc/measurements",
    permission: "quality.spc.view",
  },
  {
    method: "POST",
    path: "/api/v1/quality/spc/measurements",
    permission: "quality.manage",
  },
  {
    method: "GET",
    path: "/api/v1/quality/spc/charts/:specId",
    permission: "quality.spc.view",
  },
  {
    method: "GET",
    path: "/api/v1/quality/supplier-scores",
    permission: "quality.view",
  },
  {
    method: "GET",
    path: "/api/v1/quality/supplier-scores/:partnerId/feed",
    permission: "quality.view",
  },
  {
    method: "POST",
    path: "/api/v1/quality/supplier-scores/:partnerId/recompute",
    permission: "quality.manage",
  },
  {
    method: "GET",
    path: "/api/v1/quality/coa",
    permission: "quality.view",
  },
  {
    method: "POST",
    path: "/api/v1/quality/coa",
    permission: "quality.coa.generate",
  },
  {
    method: "GET",
    path: "/api/v1/quality/coa/:id",
    permission: "quality.view",
  },
  // PHASE-050 (W-28 — T-12 + T-13 + T-14, dated 2026-11-23; matrix §3.28):
  // the keys-seed-first FOURTH binding wave (1,134 + 18 = 1,152 — the
  // discipline standing: the TEN keys landed at W-24, the routes bind as
  // the service waves ship, every change dated at the block — the 1,102
  // baseline anchor). The complaints plane binds quality.complaints.manage
  // over the lifecycle acts (the intake + the triage/link/progress/resolve/
  // close — the 0116 key's own description) with quality.view over the
  // reads; the holds plane binds quality.hold.manage over the register's
  // create/release acts with quality.view over the reads (the BLOCKING side
  // of INV-035 is NOT a route — it is the shared gate wired into the
  // movement core, server-side on every issue/ship path); the recall plane
  // binds quality.recall.manage over the drill + the initiate/execute/close
  // acts with quality.view over the register reads.
  {
    method: "POST",
    path: "/api/v1/quality/complaints",
    permission: "quality.complaints.manage",
  },
  {
    method: "GET",
    path: "/api/v1/quality/complaints",
    permission: "quality.view",
  },
  {
    method: "GET",
    path: "/api/v1/quality/complaints/:id",
    permission: "quality.view",
  },
  {
    method: "POST",
    path: "/api/v1/quality/complaints/:id/triage",
    permission: "quality.complaints.manage",
  },
  {
    method: "POST",
    path: "/api/v1/quality/complaints/:id/link-ncr",
    permission: "quality.complaints.manage",
  },
  {
    method: "POST",
    path: "/api/v1/quality/complaints/:id/progress",
    permission: "quality.complaints.manage",
  },
  {
    method: "POST",
    path: "/api/v1/quality/complaints/:id/resolve",
    permission: "quality.complaints.manage",
  },
  {
    method: "POST",
    path: "/api/v1/quality/complaints/:id/close",
    permission: "quality.complaints.manage",
  },
  {
    method: "POST",
    path: "/api/v1/quality/holds",
    permission: "quality.hold.manage",
  },
  {
    method: "GET",
    path: "/api/v1/quality/holds",
    permission: "quality.view",
  },
  {
    method: "GET",
    path: "/api/v1/quality/holds/batch/:batchId",
    permission: "quality.view",
  },
  {
    method: "POST",
    path: "/api/v1/quality/holds/:id/release",
    permission: "quality.hold.manage",
  },
  {
    method: "POST",
    path: "/api/v1/quality/recall",
    permission: "quality.recall.manage",
  },
  {
    method: "GET",
    path: "/api/v1/quality/recall",
    permission: "quality.view",
  },
  {
    method: "GET",
    path: "/api/v1/quality/recall/drill/:batchId",
    permission: "quality.recall.manage",
  },
  {
    method: "GET",
    path: "/api/v1/quality/recall/:id",
    permission: "quality.view",
  },
  {
    method: "POST",
    path: "/api/v1/quality/recall/:id/execute",
    permission: "quality.recall.manage",
  },
  {
    method: "POST",
    path: "/api/v1/quality/recall/:id/close",
    permission: "quality.recall.manage",
  },
  // PHASE-050 (W-30 — T-16, dated 2026-11-23; matrix §3.28): the
  // keys-seed-first FIFTH binding wave (1,152 + 7 = 1,159 — the
  // discipline standing: the TEN keys landed at W-24, the routes bind as
  // the service waves ship, every change dated at the block — the 1,102
  // baseline anchor). The management review plane binds quality.manage
  // over the create (the meeting record with the FROZEN indicator pack —
  // the register is evidence, NO lifecycle acts exist by design) with
  // quality.view over the reads; the hazard register plane binds
  // quality.manage over the create + the patch (the HACCP master data —
  // the tenant owns the critical-limits structure, the
  // food-manufacturing template composes the surface) with quality.view
  // over the reads.
  {
    method: "POST",
    path: "/api/v1/quality/reviews",
    permission: "quality.manage",
  },
  {
    method: "GET",
    path: "/api/v1/quality/reviews",
    permission: "quality.view",
  },
  {
    method: "GET",
    path: "/api/v1/quality/reviews/:id",
    permission: "quality.view",
  },
  {
    method: "POST",
    path: "/api/v1/quality/hazards",
    permission: "quality.manage",
  },
  {
    method: "GET",
    path: "/api/v1/quality/hazards",
    permission: "quality.view",
  },
  {
    method: "GET",
    path: "/api/v1/quality/hazards/:id",
    permission: "quality.view",
  },
  {
    method: "PATCH",
    path: "/api/v1/quality/hazards/:id",
    permission: "quality.manage",
  },
  // PHASE-051 (W-34 — T-05 + T-06, dated 2026-11-25; matrix §3.29): the
  // keys-seed-first FIRST trade binding wave (1,159 + 11 = 1,170 — the
  // discipline standing: the TEN trade.* keys landed at W-33 (0122 §5),
  // the routes bind as the service waves ship, every change dated at
  // the block — the 1,159 baseline anchor). The LC plane binds
  // trade.lc.view over the register reads (the list + the find with
  // the amendments and the documents checklist) and trade.lc.manage
  // over the lifecycle acts (the issue — G-64's margin deposit door ·
  // the typed amendments with the G-64 margin adjustments · the
  // checklist writes with the discrepancy notes · the fees — the
  // financial-charges discipline's door · the retire — G-64's
  // reversal door · the cancel) + the sweep-config surface (the cmms/
  // quality expiry-sweep precedent: the effective ladder + the last
  // run's seal is operational config, never a finance read). The
  // collections (W-35) · transport/tracking (W-36) · customs (W-37) ·
  // bonded/drawback (W-38) families bind on their own waves; the
  // routes are feature-gated at the controller on trade.lc — the LC
  // plane's own composable unit (D-04).
  {
    method: "GET",
    path: "/api/v1/trade/lc",
    permission: "trade.lc.view",
  },
  {
    method: "POST",
    path: "/api/v1/trade/lc",
    permission: "trade.lc.manage",
  },
  {
    method: "GET",
    path: "/api/v1/trade/lc/sweep-config",
    permission: "trade.lc.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/trade/lc/sweep-config",
    permission: "trade.lc.manage",
  },
  {
    method: "GET",
    path: "/api/v1/trade/lc/:id",
    permission: "trade.lc.view",
  },
  {
    method: "POST",
    path: "/api/v1/trade/lc/:id/issue",
    permission: "trade.lc.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/lc/:id/amendments",
    permission: "trade.lc.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/lc/:id/documents",
    permission: "trade.lc.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/lc/:id/fees",
    permission: "trade.lc.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/lc/:id/retire",
    permission: "trade.lc.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/lc/:id/cancel",
    permission: "trade.lc.manage",
  },
  // PHASE-051 (W-35 — T-07 + T-08, dated 2026-11-25; matrix §3.29): the
  // keys-seed-first SECOND trade binding wave (1,170 + 11 = 1,181 —
  // the discipline standing: the TEN trade.* keys landed at W-33 (0122
  // §5), the routes bind as the service waves ship, every change dated
  // at the block — the 1,159 baseline anchor). THE COLLECTIONS FAMILY
  // binds trade.collections.manage over the register acts (create ·
  // present · accept — the usance act, D/A only · settle — the
  // settlement linkage · cancel — the stamp law's OPEN-only exit) and
  // trade.view over the reads (the matrix row's OWN wording names the
  // LC/collections registers — the finance-read plane; no family view
  // key exists, and the W-34 LC precedent bound the family key it
  // HAD: the family view key is preferred when it exists, the plane
  // read key covers the families without one). THE INCOTERMS REGISTRY
  // binds trade.view over the reads (the plane's reference register —
  // the W-39 reference page and the selector's data source) and
  // trade.collections.manage over the tenant-addition MANAGEMENT (the
  // dated interpretation recorded here for the owner's review: the
  // registry is the trade plane's shared non-ledger reference data,
  // no registry-specific key exists among the ten, the drift is
  // zero-drift-locked at 357 — the W-35 wave's own register-act key
  // carries the management, the matrix's own non-ledger owner
  // posture; never a ledger key — the registry writes must not ride
  // G-64's or G-65's doors). The transport/tracking (W-36) · customs
  // (W-37) · bonded/drawback (W-38) families bind on their own waves;
  // the routes are feature-gated at the controller on the whole-
  // module unit trade (D-04 — the collections/incoterms families
  // carry no own flag).
  {
    method: "GET",
    path: "/api/v1/trade/collections",
    permission: "trade.view",
  },
  {
    method: "GET",
    path: "/api/v1/trade/collections/:id",
    permission: "trade.view",
  },
  {
    method: "POST",
    path: "/api/v1/trade/collections",
    permission: "trade.collections.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/collections/:id/present",
    permission: "trade.collections.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/collections/:id/accept",
    permission: "trade.collections.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/collections/:id/settle",
    permission: "trade.collections.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/collections/:id/cancel",
    permission: "trade.collections.manage",
  },
  {
    method: "GET",
    path: "/api/v1/trade/incoterms",
    permission: "trade.view",
  },
  {
    method: "GET",
    path: "/api/v1/trade/incoterms/:code",
    permission: "trade.view",
  },
  {
    method: "POST",
    path: "/api/v1/trade/incoterms",
    permission: "trade.collections.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/trade/incoterms/:code",
    permission: "trade.collections.manage",
  },
  // PHASE-051 (W-36 — T-09 + T-13, dated 2026-11-25; matrix §3.29): the
  // keys-seed-first THIRD trade binding wave (1,181 + 7 = 1,188 — the
  // discipline standing: the TEN trade.* keys landed at W-33 (0122 §5),
  // the routes bind as the service waves ship, every change dated at
  // the block — the 1,159 baseline anchor). THE TRANSPORT FAMILY binds
  // trade.shipments.view over the reads (the B/L register + the packing
  // lists — the family's OWN view key, the LC precedent's shape) and
  // trade.shipments.manage over the creates; THE TRACKING FAMILY binds
  // trade.shipments.view over the event-log reads and
  // trade.shipments.manage over THE APPEND (the carrier milestone log
  // + the drive on the linked B/L, the packing lists under it and the
  // event's own declaration). The customs (W-37) · bonded/drawback
  // (W-38) families bind on their own waves; the routes are
  // feature-gated at the controller on the whole-module unit trade
  // (D-04 — the transport/tracking family carries no own flag).
  {
    method: "GET",
    path: "/api/v1/trade/transport/bl",
    permission: "trade.shipments.view",
  },
  {
    method: "GET",
    path: "/api/v1/trade/transport/bl/:id",
    permission: "trade.shipments.view",
  },
  {
    method: "POST",
    path: "/api/v1/trade/transport/bl",
    permission: "trade.shipments.manage",
  },
  {
    method: "GET",
    path: "/api/v1/trade/transport/packing-lists",
    permission: "trade.shipments.view",
  },
  {
    method: "POST",
    path: "/api/v1/trade/transport/packing-lists",
    permission: "trade.shipments.manage",
  },
  {
    method: "GET",
    path: "/api/v1/trade/shipments/events",
    permission: "trade.shipments.view",
  },
  {
    method: "POST",
    path: "/api/v1/trade/shipments/events",
    permission: "trade.shipments.manage",
  },
  // PHASE-051 (W-37 — T-10, dated 2026-11-25; matrix §3.29): the
  // keys-seed-first FOURTH trade binding wave (1,188 + 11 = 1,199 — the
  // discipline standing: the TEN trade.* keys landed at W-33 (0122 §5),
  // the routes bind as the service waves ship, every change dated at
  // the block — the 1,159 baseline anchor). THE CUSTOMS FAMILY binds
  // trade.customs.view over the reads (the declarations register + the
  // find's own chain — the declaration + its lines + the fold's
  // totals — and the HS registry) and trade.customs.manage over the
  // register acts (create with the lines · the DRAFT-only add-line ·
  // submit · accept · THE G-65 COMPLETION · cancel · the HS tenant
  // additions + the retirement). The bonded/drawback (W-38) family
  // binds on its own wave; the routes are feature-gated at the
  // controller on the whole-module unit trade (D-04 — the customs
  // family carries no own flag; the phase doc's trade.customs flag is
  // the screen-plane composable unit, W-39's own wiring).
  {
    method: "GET",
    path: "/api/v1/trade/customs/declarations",
    permission: "trade.customs.view",
  },
  {
    method: "GET",
    path: "/api/v1/trade/customs/declarations/:id",
    permission: "trade.customs.view",
  },
  {
    method: "POST",
    path: "/api/v1/trade/customs/declarations",
    permission: "trade.customs.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/customs/declarations/:id/lines",
    permission: "trade.customs.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/customs/declarations/:id/submit",
    permission: "trade.customs.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/customs/declarations/:id/accept",
    permission: "trade.customs.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/customs/declarations/:id/complete",
    permission: "trade.customs.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/customs/declarations/:id/cancel",
    permission: "trade.customs.manage",
  },
  {
    method: "GET",
    path: "/api/v1/trade/customs/hs",
    permission: "trade.customs.view",
  },
  {
    method: "POST",
    path: "/api/v1/trade/customs/hs",
    permission: "trade.customs.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/trade/customs/hs/:code",
    permission: "trade.customs.manage",
  },
  // PHASE-051 (W-38 — T-11 + T-12, dated 2026-11-25; matrix §3.29): the
  // keys-seed-first FIFTH trade binding wave (1,199 + 13 = 1,212 — the
  // discipline standing: the TEN trade.* keys landed at W-33 (0122 §5),
  // the routes bind as the service waves ship, every change dated at
  // the block). THE BONDED FAMILY binds trade.view over the reads (the
  // bond register's rows — the finance-read plane's own umbrella, the
  // family carries no own view key) and trade.bonded.manage over the
  // register acts (create · THE EXECUTE ACT — the in-bond transfer with
  // NO duty + BR-107's exactly-once release). THE DRAWBACK FAMILY binds
  // trade.view over the reads and trade.drawback.manage over the
  // workflow acts (create · the evidence link · BR-108's gate at the
  // submission · the review · the verdicts · the pay — the honest
  // no-GL rung). The routes are feature-gated at the controller on the
  // whole-module unit trade (D-04 — no own flag).
  {
    method: "GET",
    path: "/api/v1/trade/bonded/moves",
    permission: "trade.view",
  },
  {
    method: "GET",
    path: "/api/v1/trade/bonded/moves/:id",
    permission: "trade.view",
  },
  {
    method: "POST",
    path: "/api/v1/trade/bonded/moves",
    permission: "trade.bonded.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/bonded/moves/:id/execute",
    permission: "trade.bonded.manage",
  },
  {
    method: "GET",
    path: "/api/v1/trade/drawback/claims",
    permission: "trade.view",
  },
  {
    method: "GET",
    path: "/api/v1/trade/drawback/claims/:id",
    permission: "trade.view",
  },
  {
    method: "POST",
    path: "/api/v1/trade/drawback/claims",
    permission: "trade.drawback.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/drawback/claims/:id/evidence",
    permission: "trade.drawback.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/drawback/claims/:id/submit",
    permission: "trade.drawback.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/drawback/claims/:id/review",
    permission: "trade.drawback.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/drawback/claims/:id/approve",
    permission: "trade.drawback.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/drawback/claims/:id/reject",
    permission: "trade.drawback.manage",
  },
  {
    method: "POST",
    path: "/api/v1/trade/drawback/claims/:id/pay",
    permission: "trade.drawback.manage",
  },
  // PHASE-051 (W-39 — T-14, dated 2026-11-25; matrix §3.29): the
  // keys-seed-first SIXTH trade binding wave (1,212 + 3 = 1,215 — the
  // discipline standing: the TEN trade.* keys landed at W-33 (0122 §5),
  // the routes bind as the service waves ship, every change dated at
  // the block). THE CERTIFICATES (the 0120 §4 plane — D-13's print
  // anchor): the register reads bind trade.view (the whole-module
  // viewer key, the incoterms/bonded reads' own shape) and THE ISSUE
  // binds trade.shipments.manage — the transport-documents cluster's
  // own manage key (the 0120 family: the B/L, the packing lists and
  // the certificates are one cluster, the BL/PL precedent's own key;
  // NO new key minted, the 357 discipline standing). The routes are
  // feature-gated at the controller on the whole-module unit `trade`
  // (D-04 — the certificates carry no own flag).
  {
    method: "GET",
    path: "/api/v1/trade/certificates",
    permission: "trade.view",
  },
  {
    method: "GET",
    path: "/api/v1/trade/certificates/:id",
    permission: "trade.view",
  },
  {
    method: "POST",
    path: "/api/v1/trade/certificates",
    permission: "trade.shipments.manage",
  },
  // PHASE-052 (W-47 — T-06, dated 2026-11-27; matrix §3.30): the
  // workflow plane's FIRST route — the keys-seed-first discipline
  // standing (the nine workflow.* keys landed at W-43 (0130 §5), the
  // routes bind as the service waves ship, every change dated at the
  // block; 1,215 → 1,216). THE DEEP-LINK ACT binds `workflow.approve`
  // (D-03 — the approve/reject act key): session-authenticated (never
  // an unauthenticated action surface — risk §7), the signed one-time
  // token the act's own authorization, the step's CAS stamp the
  // single-use floor. The link PREVIEW rides SESSION_ROUTES below (the
  // notifications self-plane pattern — the link's own user reads their
  // own act surface; the actor-mismatch floor still compares the
  // session). The route is feature-gated at the controller on
  // `workflow.engine` (D-04 — the base unit).
  {
    method: "POST",
    path: "/api/v1/workflow/act",
    permission: "workflow.approve",
  },
  // PHASE-052 (W-48 — T-10/T-11/T-12, dated 2026-11-28; matrix §3.30):
  // the web plane's own backend — the keys-seed-first discipline standing
  // (the nine workflow.* keys landed at W-43 (0130 §5), the routes bind
  // as the service waves ship, every change dated at the block; 1,216 →
  // 1,222). THE APPROVALS INBOX binds `workflow.inbox.act` (the inbox's
  // own read key — the PENDING work with the aging figures); THE QUICK
  // ACTION binds `workflow.approve` (the act key — the same key the
  // deep-link act carries, the engine's own act path both); THE TIMELINE
  // binds `workflow.history.view` (PP-17's full step history read); THE
  // DEFINITIONS CRUD binds `workflow.definitions.manage` (the chain
  // editor's list/create/update — deactivation the path, never delete).
  // All six feature-gated at the controller (the inbox + the timeline +
  // the act on `workflow.engine` — D-04's base unit; the definitions on
  // `workflow.definitions` — the composable editor plane).
  {
    method: "GET",
    path: "/api/v1/workflow/approvals",
    permission: "workflow.inbox.act",
  },
  {
    method: "POST",
    path: "/api/v1/workflow/approvals/:id/act",
    permission: "workflow.approve",
  },
  {
    method: "GET",
    path: "/api/v1/workflow/timeline",
    permission: "workflow.history.view",
  },
  {
    method: "GET",
    path: "/api/v1/workflow/definitions",
    permission: "workflow.definitions.manage",
  },
  {
    method: "POST",
    path: "/api/v1/workflow/definitions",
    permission: "workflow.definitions.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/workflow/definitions/:id",
    permission: "workflow.definitions.manage",
  },
  // PHASE-053 (W-59 — T-09/T-02, dated 2026-12-03): the cash-flow
  // forecast family (the assembly + the manual lines + the FINAL freeze +
  // the variance read — seven routes on the W-52-seeded
  // treasury.forecasts.manage key) + THE DAILY CASH-POSITION drill-down
  // (one route on treasury.position.view — the 0142 §1 grants; zero new
  // keys, the drift stays 380 = 380; ROUTE_PERMISSIONS 1,270 -> 1,278).
  {
    method: "POST",
    path: "/api/v1/treasury/forecasts",
    permission: "treasury.forecasts.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/forecasts",
    permission: "treasury.forecasts.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/forecasts/:id",
    permission: "treasury.forecasts.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/forecasts/:id/manual-lines",
    permission: "treasury.forecasts.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/forecasts/:id/finalize",
    permission: "treasury.forecasts.manage",
  },
  {
    method: "DELETE",
    path: "/api/v1/treasury/forecasts/:id",
    permission: "treasury.forecasts.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/forecasts/:id/variance",
    permission: "treasury.forecasts.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/cash-position",
    permission: "treasury.position.view",
  },
  // PHASE-053 (W-60 — T-10, dated 2026-12-03): the bank-guarantees
  // register — issue/list/get/release/cancel + the manual sweep run,
  // all six on the W-52-seeded treasury.guarantees.manage key (the
  // 0142 §1 grants; zero new keys, the drift stays 380 = 380;
  // ROUTE_PERMISSIONS 1,278 -> 1,284).
  {
    method: "POST",
    path: "/api/v1/treasury/guarantees",
    permission: "treasury.guarantees.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/guarantees",
    permission: "treasury.guarantees.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/guarantees/:id",
    permission: "treasury.guarantees.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/guarantees/:id/release",
    permission: "treasury.guarantees.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/guarantees/:id/cancel",
    permission: "treasury.guarantees.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/guarantees/sweep",
    permission: "treasury.guarantees.manage",
  },
  // PHASE-053 (W-60 — T-07/T-08, dated 2026-12-03): the vault registers
  // — the safes with custody assignment + the multi-currency cash
  // boxes: create/list/get/close + the transactions (record with the
  // ledger face on cash_movements — the 0144 'vault_transaction'
  // source widening's writer) + the per-box per-currency balances
  // read, all seven on the W-52-seeded treasury.vaults.manage key (the
  // 0142 §1 grants; zero new keys, the drift stays 380 = 380;
  // ROUTE_PERMISSIONS 1,284 -> 1,291).
  {
    method: "POST",
    path: "/api/v1/treasury/vaults",
    permission: "treasury.vaults.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/vaults",
    permission: "treasury.vaults.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/vaults/:id",
    permission: "treasury.vaults.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/vaults/:id/close",
    permission: "treasury.vaults.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/vaults/:id/transactions",
    permission: "treasury.vaults.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/vaults/:id/transactions",
    permission: "treasury.vaults.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/vaults/:id/balances",
    permission: "treasury.vaults.manage",
  },
  // PHASE-053 (W-60 — T-04, dated 2026-12-03): the cash-accounts banking
  // columns' family goes live on the surfaces — the open path carries
  // IBAN/SWIFT/bank/branch/account number + the dedicated banking-update
  // path (the full-family replace on an existing account — the 0139
  // columns' own maintenance surface; zero new keys, the drift stays
  // 380 = 380; ROUTE_PERMISSIONS 1,291 -> 1,292).
  {
    method: "POST",
    path: "/api/v1/treasury/cash-accounts/:id/banking",
    permission: "treasury.accounts.manage",
  },
  // PHASE-053 (W-60 -- T-06, dated 2026-12-03): the inter-account
  // transfer netting with the in-transit clearing account -- the
  // settlement leg (the money arrives: the destination's receipt + the
  // in-transit slot's clearing CR + the fee at arrival) + the
  // outstanding netting read (the open legs -- the in-transit
  // account's journal lines per transfer), both on the W-52-seeded
  // treasury.transfers.clearing key (the 0142 §1 grants; zero new
  // keys, the drift stays 380 = 380; ROUTE_PERMISSIONS 1,292 -> 1,294;
  // the dispatch leg rides the EXISTING cash-transfers/:id/post route
  // via the optional viaClearing body -- its key unchanged).
  {
    method: "POST",
    path: "/api/v1/treasury/cash-transfers/:id/settle-clearing",
    permission: "treasury.transfers.clearing",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/cash-transfers/clearing-outstanding",
    permission: "treasury.transfers.clearing",
  },
  // PHASE-053 (W-61 — T-11, dated 2026-12-03): the employee custody/advance
  // documents — the 038 supplier-advance pattern applied to employees: the
  // issue (the G-33 disbursement shape — DR the tenant-mapped control · CR
  // CASH + the movement on the 0145 'custody_document' source widening) +
  // the reads + the settlement applications (the posted claims) + the
  // refunds (the variance's return leg) + the INV-014 cancel, all seven on
  // the W-52-seeded treasury.custody.manage key (the 0142 §1 grants; zero
  // new keys, the drift stays 380 = 380; ROUTE_PERMISSIONS 1,294 -> 1,301).
  {
    method: "POST",
    path: "/api/v1/treasury/custody-documents",
    permission: "treasury.custody.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/custody-documents",
    permission: "treasury.custody.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/custody-documents/:id",
    permission: "treasury.custody.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/custody-documents/:id/settlements",
    permission: "treasury.custody.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/custody-documents/:id/apply-claim",
    permission: "treasury.custody.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/custody-documents/:id/refund",
    permission: "treasury.custody.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/custody-documents/:id/cancel",
    permission: "treasury.custody.manage",
  },
  // PHASE-053 (W-61 — T-11 + items 13–15, dated 2026-12-03): the
  // employee-spend family — the travel requests' BR-023 BRIDGED lifecycle
  // (create/list/get + submit/approve/reject/cancel/complete + the per-diem
  // settlement reconciliation read) + the per-diem policies register + the
  // mileage rates register (the effective-dated rate registers with the
  // documented-source law), all thirteen on the W-52-seeded
  // treasury.employee_spend.manage key (the 0142 §1 grants; zero new keys,
  // the drift stays 380 = 380; ROUTE_PERMISSIONS 1,301 -> 1,314).
  {
    method: "POST",
    path: "/api/v1/treasury/travel-requests",
    permission: "treasury.employee_spend.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/travel-requests",
    permission: "treasury.employee_spend.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/travel-requests/:id",
    permission: "treasury.employee_spend.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/travel-requests/:id/submit",
    permission: "treasury.employee_spend.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/travel-requests/:id/approve",
    permission: "treasury.employee_spend.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/travel-requests/:id/reject",
    permission: "treasury.employee_spend.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/travel-requests/:id/cancel",
    permission: "treasury.employee_spend.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/travel-requests/:id/complete",
    permission: "treasury.employee_spend.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/travel-requests/:id/settlement",
    permission: "treasury.employee_spend.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/per-diem-policies",
    permission: "treasury.employee_spend.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/per-diem-policies",
    permission: "treasury.employee_spend.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/mileage-rates",
    permission: "treasury.employee_spend.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/mileage-rates",
    permission: "treasury.employee_spend.manage",
  },
  // PHASE-053 (W-61 — T-11 + items 13–15, dated 2026-12-03): THE MILEAGE
  // CLAIM KIND on the claims engine — distance × the tenant's effective
  // rate at the claim date (the amount computes server-side; the rate
  // register's own snapshot rides the claim; the odometer pair is the
  // evidence law) on the STANDING treasury.expenses.create key (the
  // submit/approve/post acts ride the existing expenses routes — the
  // G-11 posting is identical; zero new keys, the drift stays 380 = 380;
  // ROUTE_PERMISSIONS 1,314 -> 1,315).
  {
    method: "POST",
    path: "/api/v1/treasury/expenses/mileage",
    permission: "treasury.expenses.create",
  },
  // PHASE-053 (W-61 — T-11 + items 13–15, dated 2026-12-03): the corporate
  // cards — the register (the masked-number PCI floor, the linked CARD-type
  // account) + the suspend/cancel ladder + the statement-line → claim
  // splitting (the business/personal pair summing to the line's own
  // magnitude) on the W-52-seeded treasury.employee_spend.manage key; the
  // card-charge reconciliation surface (the spend side) + the settlement
  // statements reconciliation (T-09/T-10 extended from acquiring to the
  // spend program) + the split-payment allocments (T-13 — the recording +
  // the reads, the card/gateway reference the settlement statements
  // reconcile by) on the W-52-seeded treasury.card_reconciliation.manage
  // key (the 0142 §1 grants; zero new keys, the drift stays 380 = 380;
  // ROUTE_PERMISSIONS 1,315 -> 1,326).
  {
    method: "POST",
    path: "/api/v1/treasury/cards",
    permission: "treasury.employee_spend.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/cards/reconciliation",
    permission: "treasury.card_reconciliation.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/cards",
    permission: "treasury.employee_spend.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/cards/:id",
    permission: "treasury.employee_spend.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/cards/:id/suspend",
    permission: "treasury.employee_spend.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/cards/:id/cancel",
    permission: "treasury.employee_spend.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/cards/statement-lines/:lineId/split",
    permission: "treasury.employee_spend.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/card-reconciliation/settlements",
    permission: "treasury.card_reconciliation.manage",
  },
  {
    method: "POST",
    path: "/api/v1/treasury/allocments",
    permission: "treasury.card_reconciliation.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/allocments",
    permission: "treasury.card_reconciliation.manage",
  },
  {
    method: "GET",
    path: "/api/v1/treasury/allocments/by-reference",
    permission: "treasury.card_reconciliation.manage",
  },
  // PHASE-055 (W-83 — T-03, dated 2026-12-05): the API-key management
  // surface (session plane — the tenant's own settings screens; the
  // `platform.` path segment is the API-platform MODULE namespace, the
  // matrix §3.31 naming disclosure — TENANT-plane routes behind the
  // ordinary session + permission guards, never the platform-staff
  // plane). The lifecycle family: list/issue/revoke on
  // api.keys.manage (key issuance creates non-user credentials —
  // the riskiest act on the plane) + the rotation on
  // api.keys.rotate (the successor pair law). The scopes,
  // allowlists, usage, webhooks, and deliveries families land with the
  // W-84/W-85/W-88 service waves. ROUTE_PERMISSIONS 1,383 → 1,387.
  {
    method: "GET",
    path: "/api/v1/platform/api-keys",
    permission: "api.keys.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/api-keys",
    permission: "api.keys.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/api-keys/:id/revoke",
    permission: "api.keys.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/api-keys/:id/rotate",
    permission: "api.keys.rotate",
  },
  // PHASE-055 (W-84 — T-04, dated 2026-12-05; the W-84 dated rename —
  // the 0060 law): the scope-set update — the same validation floor as
  // issuance (⊆ the matrix, ⊆ the issuer's own set — the privilege floor
  // holds on every edit). ROUTE_PERMISSIONS 1,387 → 1,388.
  {
    method: "PUT",
    path: "/api/v1/platform/api-keys/:id/scopes",
    permission: "api.scopes.manage",
  },
  // PHASE-055 (W-85 — T-05, D-10, dated 2026-12-05): the allowlist editor
  // + the usage panel — the per-key management family (the exact-match
  // law: the empty list = allow-all, CIDR deliberately not shipped; the
  // counters' DATA-SLOT read the console renders verbatim).
  // ROUTE_PERMISSIONS 1,388 → 1,391.
  {
    method: "GET",
    path: "/api/v1/platform/api-keys/:id/allowlist",
    permission: "api.allowlists.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/platform/api-keys/:id/allowlist",
    permission: "api.allowlists.manage",
  },
  {
    method: "GET",
    path: "/api/v1/platform/api-keys/:id/usage",
    permission: "api.usage.view",
  },
  // PHASE-055 (W-88 — T-08, D-12, dated 2026-12-05): the OUTBOUND
  // webhook-management surface (session plane — the tenant's own
  // /settings/webhooks console's own API; the `platform.` path segment
  // is the API-platform MODULE namespace, the matrix §3.31 naming
  // disclosure — TENANT-plane routes behind the ordinary session +
  // permission guards, never the platform-staff plane). The endpoints
  // family (list/create/update + the enable/disable ladder + the
  // sealed-secret rotation) on api.webhooks.manage · the console's
  // read family (the per-endpoint history + the payload viewer) on
  // api.deliveries.view · the manual resend (the console's own act)
  // on api.webhooks.manage. ROUTE_PERMISSIONS 1,391 → 1,400.
  {
    method: "GET",
    path: "/api/v1/platform/webhooks",
    permission: "api.webhooks.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/webhooks",
    permission: "api.webhooks.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/platform/webhooks/:id",
    permission: "api.webhooks.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/webhooks/:id/disable",
    permission: "api.webhooks.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/webhooks/:id/enable",
    permission: "api.webhooks.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/webhooks/:id/rotate-secret",
    permission: "api.webhooks.manage",
  },
  {
    method: "GET",
    path: "/api/v1/platform/webhooks/:id/deliveries",
    permission: "api.deliveries.view",
  },
  {
    method: "GET",
    path: "/api/v1/platform/webhooks/:id/deliveries/:deliveryId",
    permission: "api.deliveries.view",
  },
  {
    method: "POST",
    path: "/api/v1/platform/webhooks/:id/deliveries/:deliveryId/resend",
    permission: "api.webhooks.manage",
  },
  // PHASE-055 (W-89 — T-09, D-13, dated 2026-12-05): THE CDC CHANGE
  // STREAMS — the delivery ledger's own replay (the session twin; the
  // public twin /api/public/v1/streams/:entity rides the SAME handler
  // through the public auth guard — the subscriber replays with a key
  // holding the delivery-read scope). The read class is the existing
  // api.deliveries.view matrix key — the public surface adds NO new
  // permissions (the phase doc §4's own law; the streams twin is the
  // api.* namespace's ONE documented public-eligible exception — the
  // D-09 carve-out at public-route-table.ts, the management floor
  // never the data-read floor). ROUTE_PERMISSIONS 1,400 → 1,401.
  {
    method: "GET",
    path: "/api/v1/streams/:entity",
    permission: "api.deliveries.view",
  },
  // PHASE-055 (W-90 — T-10, D-14, dated 2026-12-05): THE BI FEEDS — the
  // read-only OData-subset + CSV dual face over the whitelisted
  // entities (partners · items · invoices · journal lines), GET ONLY
  // (the acceptance #7 arm — the write verbs absent from the surface
  // by construction). The scope class is bi.read (migration 0163 —
  // the feed surface's OWN matrix key, the drift 401 → 402); the bi.*
  // namespace rides the public mirror by the D-09 filter's own letter
  // (NOT excluded — no carve-out needed, the clean case).
  // ROUTE_PERMISSIONS 1,401 → 1,402.
  {
    method: "GET",
    path: "/api/v1/bi/:entity",
    permission: "bi.read",
  },
  // PHASE-056 (W-100 — T-05, D-09, dated 2026-12-06): THE PAYMENT LINKS —
  // the session-plane link-management surface (the invoice → secure hosted
  // link rail's own register): the issue (POST — the invoice floors + the
  // PL- numbering + the provider's hosted page through the DR-002 adapter
  // registry) · the register reads (GET list/detail — the console's own
  // plane; the web board lands at W-110) · the CANCELLED transition · the
  // secure delivery through the 041 channels (the outbox row IS the
  // delivery evidence — source_type 'PAYMENT_LINK' + source_id = the
  // link). The permission is the 0169 seeded key (owner + accountant per
  // the 0142 finance-plane precedent); the feature gate is
  // billing.payment_links (the 0169 seeded flag, business+enterprise).
  // The billing.* namespace rides the public mirror (the auto-derivation
  // — an integration key holding billing.payment_links.manage manages
  // links through the public API plane too). ROUTE_PERMISSIONS
  // 1,402 → 1,407; the payer-facing redirect joins PUBLIC_ROUTES below
  // (the token IS the credential).
  {
    method: "POST",
    path: "/api/v1/billing/payment-links",
    permission: "billing.payment_links.manage",
  },
  {
    method: "GET",
    path: "/api/v1/billing/payment-links",
    permission: "billing.payment_links.manage",
  },
  {
    method: "GET",
    path: "/api/v1/billing/payment-links/:id",
    permission: "billing.payment_links.manage",
  },
  {
    method: "POST",
    path: "/api/v1/billing/payment-links/:id/cancel",
    permission: "billing.payment_links.manage",
  },
  {
    method: "POST",
    path: "/api/v1/billing/payment-links/:id/deliver",
    permission: "billing.payment_links.manage",
  },
  // PHASE-056 (W-102 — T-07, D-08, dated 2026-12-06): THE REFUNDS — the
  // refund request against a PAID link (full/partial — the provider
  // refund call + the reversal journal through the ONE posting engine on
  // its OWN source key + the link's refund reflection: the full remainder
  // flips REFUNDED, a partial refund KEEPS the row PAID). The permission
  // is the 0169 seeded refunds' own key per D-03's one-key-per-area
  // letter (billing.refunds.manage — owner + accountant per the 0142
  // finance-plane precedent); the feature gate is billing.payment_links
  // (the 0169 seeded flag). The billing.* namespace rides the public
  // mirror (the auto-derivation — an integration key holding
  // billing.refunds.manage refunds through the public API plane too).
  // ROUTE_PERMISSIONS 1,407 → 1,408.
  {
    method: "POST",
    path: "/api/v1/billing/payment-links/:id/refund",
    permission: "billing.refunds.manage",
  },
  // PHASE-056 (W-104 — T-09, D-10, dated 2026-12-06): THE COMMERCE
  // CONNECTIONS — the session-plane connection-management surface for the
  // four platforms (Salla/Zid/Shopify/WooCommerce): the OAuth connect (the
  // tokens SEALED at rest — the AES-256-GCM envelope; the woocommerce keys'
  // direct arrival), the register reads (the health state verbatim — the
  // REAL last-call outcome, never a fabricated healthy face), the sealed
  // token rotation (the documented refresh grant), the health probe, and
  // the deliberate disconnect. The permission is the 0169 seeded
  // connections' own key per D-03's one-key-per-area letter
  // (integrations.channels.manage — owner-only per the 0158
  // integration-admin class); the feature gate is integrations.commerce
  // (the 0169 seeded flag, business+enterprise). The integrations.* namespace
  // rides the public mirror (the auto-derivation — an integration key
  // holding integrations.channels.manage manages the connections through
  // the public API plane too). ROUTE_PERMISSIONS 1,408 → 1,414.
  {
    method: "POST",
    path: "/api/v1/integrations/channels",
    permission: "integrations.channels.manage",
  },
  {
    method: "GET",
    path: "/api/v1/integrations/channels",
    permission: "integrations.channels.manage",
  },
  {
    method: "GET",
    path: "/api/v1/integrations/channels/:id",
    permission: "integrations.channels.manage",
  },
  {
    method: "POST",
    path: "/api/v1/integrations/channels/:id/refresh",
    permission: "integrations.channels.manage",
  },
  {
    method: "POST",
    path: "/api/v1/integrations/channels/:id/health-check",
    permission: "integrations.channels.manage",
  },
  {
    method: "POST",
    path: "/api/v1/integrations/channels/:id/disconnect",
    permission: "integrations.channels.manage",
  },
  // PHASE-056 (W-105 — T-10, D-11, dated 2026-12-06): THE STORE ORDER
  // STAGING — the money's honest landing rail: the import batches (the
  // Idempotency-Key discipline — the PHASE-023 T8 law carried), the review
  // queue (the confidence-scored match rules SKU → barcode → name+price;
  // an unmatched SKU lands in REVIEW and the draft mapping REFUSES until a
  // human decides — the never-auto-post floor), the HUMAN match resolution,
  // and the sales-invoice DRAFT mapping through the EXISTING service (a
  // DRAFTED row is still a DRAFT — posting is a human act). The permission
  // is the 0169 seeded staging key per D-03's one-key-per-area letter
  // (integrations.staging.manage — owner-only per the 0158
  // integration-admin class); the feature gate is integrations.commerce
  // (the 0169 seeded flag). The integrations.* namespace rides the public
  // mirror (the auto-derivation). ROUTE_PERMISSIONS 1,414 → 1,419.
  {
    method: "POST",
    path: "/api/v1/integrations/staging/imports",
    permission: "integrations.staging.manage",
  },
  {
    method: "GET",
    path: "/api/v1/integrations/staging",
    permission: "integrations.staging.manage",
  },
  {
    method: "GET",
    path: "/api/v1/integrations/staging/:id",
    permission: "integrations.staging.manage",
  },
  {
    method: "POST",
    path: "/api/v1/integrations/staging/:id/resolve",
    permission: "integrations.staging.manage",
  },
  {
    method: "POST",
    path: "/api/v1/integrations/staging/:id/map-draft",
    permission: "integrations.staging.manage",
  },
  // PHASE-056 (W-106 — T-11, dated 2026-12-06): THE FULFILLMENT WRITE-BACK
  // — the outbound half of the commerce round-trip: the staged order's
  // linked invoice must be POSTED (the human already posted it — the
  // fulfillment is real, never a fabricated shipment); the write-back rides
  // the platform's own documented fulfillment surface; the REAL outcome
  // lands on the connection's health floor. The permission + the feature
  // gate ride the staging key (the 0169 seeded integrations.staging.manage
  // + the integrations.commerce flag). ROUTE_PERMISSIONS 1,419 → 1,420.
  {
    method: "POST",
    path: "/api/v1/integrations/staging/:id/fulfillment-writeback",
    permission: "integrations.staging.manage",
  },
  // PHASE-056 (W-108 — T-13, D-12, dated 2026-12-06): THE CARRIERS — S-13's
  // own rail: the invoice's rate quote (the tariff floor: the carrier API's
  // response or a documented fixture — never a fabricated tariff) → the CS-
  // shipment register; the label creation (the tracking number + the label
  // artifact) → LABEL_CREATED; the milestone poll (the append-only ledger +
  // the status transitions + the milestone notifications through the 041
  // channels — the "where is my order" answer); the invoice shipment panel
  // (the shipments + the milestone history). The permission is the 0169
  // seeded carriers' key per D-03's one-key-per-area letter
  // (integrations.carriers.manage — owner-only per the 0158
  // integration-admin class); the feature gate is integrations.carriers
  // (the 0169 seeded flag). ROUTE_PERMISSIONS 1,420 → 1,424.
  {
    method: "POST",
    path: "/api/v1/integrations/carriers/quotes",
    permission: "integrations.carriers.manage",
  },
  {
    method: "POST",
    path: "/api/v1/integrations/carriers/shipments/:id/create-label",
    permission: "integrations.carriers.manage",
  },
  {
    method: "POST",
    path: "/api/v1/integrations/carriers/shipments/:id/track",
    permission: "integrations.carriers.manage",
  },
  {
    method: "GET",
    path: "/api/v1/integrations/carriers/shipments",
    permission: "integrations.carriers.manage",
  },
  // PHASE-056 (W-109 — T-14, D-13, dated 2026-12-06): THE BANK FEEDS — the
  // aggregator statement import into the EXISTING bank reconciliation
  // (bank_feed_imports records the fetch; the lines land through the
  // EXISTING parser surfaces into bank_statement_lines — NO new
  // reconciliation engine, the canon's own fence; the file-hash dedup: the
  // same file re-fetched is INERT). The permission is the 0169 seeded
  // feeds' key (integrations.bank_feeds.manage — owner + accountant per
  // the 0142 finance-plane class); the feature gate is
  // integrations.bank_feeds (the 0169 seeded flag).
  // ROUTE_PERMISSIONS 1,424 → 1,427.
  {
    method: "POST",
    path: "/api/v1/integrations/bank-feeds/imports",
    permission: "integrations.bank_feeds.manage",
  },
  {
    method: "GET",
    path: "/api/v1/integrations/bank-feeds",
    permission: "integrations.bank_feeds.manage",
  },
  {
    method: "GET",
    path: "/api/v1/integrations/bank-feeds/:id",
    permission: "integrations.bank_feeds.manage",
  },
  // PHASE-056 (W-110 — T-15, D-15, dated 2026-12-06): THE PAYMENT WEBHOOK
  // CONSOLE's own read plane — the provider-events register (the 055
  // delivery console pattern: the ledger rows render VERBATIM; the console
  // is append-evidence — no re-fire, no edit, no delete). The permission is
  // the links rail's own key (billing.payment_links.manage — the 0169
  // seeded finance-plane class; the console is the rail's ledger face); the
  // feature gate is billing.payment_links (the 0169 seeded flag).
  // ROUTE_PERMISSIONS 1,427 → 1,428.
  {
    method: "GET",
    path: "/api/v1/billing/payment-webhook-events",
    permission: "billing.payment_links.manage",
  },
  // PHASE-062 (W-216 — T-08, D-08): THE RECORD PLANE'S PERMISSIONED ACTS —
  // the comment create (ux.comments.create — the 0228-seeded key) and
  // the unified-attachments folder/supersede acts (ux.attachments.manage);
  // every READ rides the SESSION_ROUTES above with the record's OWN view
  // key enforced at the service seam. ROUTE_PERMISSIONS 1,724 → 1,727.
  {
    method: "POST",
    path: "/api/v1/ux/records/:recordType/:recordId/comments",
    permission: "ux.comments.create",
  },
  {
    method: "PUT",
    path: "/api/v1/ux/records/:recordType/:recordId/attachments/:attachmentId/folder",
    permission: "ux.attachments.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/ux/records/:recordType/:recordId/attachments/:attachmentId/supersede",
    permission: "ux.attachments.manage",
  },
  // PHASE-062 (W-218 — T-10, D-09): THE PRINT STUDIO'S PERMISSIONED ACTS —
  // the template designer's upsert (ux.print-templates.manage — the
  // 0228-seeded key) + the label designer's pair (ux.labels.manage); the
  // ux.print_studio flag (CR-36 f) rides the controller's RequireFeature
  // decorator on all three. The READS and the RENDER/REGISTER acts ride
  // the SESSION_ROUTES above (the payslip render's record gate —
  // payroll.employees.view — is enforced at the SERVICE seam, the W-216
  // record-read law). ROUTE_PERMISSIONS 1,727 → 1,730.
  {
    method: "PUT",
    path: "/api/v1/ux/print/templates/:docType",
    permission: "ux.print-templates.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/ux/print/labels",
    permission: "ux.labels.manage",
  },
  {
    method: "DELETE",
    path: "/api/v1/ux/print/labels/:id",
    permission: "ux.labels.manage",
  },
  // PHASE-062 (W-219 — T-11, D-10): THE ⌘K EXPANSION'S FOUR ARMS — the
  // palette's remote-search arms widen from partners/items to INVOICES
  // (sales.invoices.view), JOURNAL ENTRIES (accounting.journal_entries.view),
  // DOCUMENTS (files.view — the file register's own read key, the R-08
  // central-DMS home's surface), and REPORTS (reporting.reports.run — the
  // per-row requiredPermission filter at the seam enforces the
  // entitlement vanishing). The existing search-endpoint law: each arm
  // its family's own view key at the route. ROUTE_PERMISSIONS 1,730 →
  // 1,734.
  {
    method: "GET",
    path: "/api/v1/sales/sales-invoices/search",
    permission: "sales.invoices.view",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/journal-entries/search",
    permission: "accounting.journal_entries.view",
  },
  {
    method: "GET",
    path: "/api/v1/ux/records/documents/search",
    permission: "files.view",
  },
  {
    method: "GET",
    path: "/api/v1/reporting/reports/search",
    permission: "reporting.reports.run",
  },
  // PHASE-062 (W-220 — T-12; UX-09 — the user-visible integration logs):
  // the 041 channel message log's READ-ONLY window in the settings hub —
  // the providers controller's own documented permission decision (the
  // settings/communications back-office key: recipients' contact data +
  // rendered bodies are the settings family's own visibility). The GET-only
  // shape is read-only by construction; the ANALYST path stays the
  // reporting module's delivery-log report (the registry contract — this
  // read NEVER duplicates it). ROUTE_PERMISSIONS 1,734 → 1,735.
  {
    method: "GET",
    path: "/api/v1/communication/messages",
    permission: "communication.templates.manage",
  },
  // PHASE-063 (W-236 — T-06, D-05, dated 2026-12-15): THE SEASON PACKS —
  // the localization family's FIRST routes (the family's earlier 063
  // waves were pure services consumed at other modules' seams; the
  // seasonal register is its own plane): the pack CRUD + the frozen
  // lifecycle (activate/archive), the per-item demand profiles (the
  // 043 reorder feed's authoring register), the seasonal budget
  // MATERIALIZATION (a real DRAFT budget + grid through the EXISTING
  // budgeting services), the seasonal shift APPLY (the EXISTING 045
  // roster engine over the pack window), and the Hijri window
  // DERIVATION read (the Umm al-Qura single source — the create
  // form's picker). EVERY route rides the family's single
  // 0231-seeded key localization.seasons.manage (the plan's own
  // family-key reading, the sales.rebates precedent) + the family
  // flag localization.seasons at the controller's RequireFeature (an
  // unflagged tenant gets the typed feature refusal, never a
  // half-family). ROUTE_PERMISSIONS 1,742 → 1,754 (the 063 API waves'
  // first increment; the Islamic-finance family + the country-pack
  // config + the JoFotara drafts ride their own waves).
  {
    method: "POST",
    path: "/api/v1/localization/season-packs",
    permission: "localization.seasons.manage",
  },
  {
    method: "GET",
    path: "/api/v1/localization/season-packs",
    permission: "localization.seasons.manage",
  },
  {
    method: "GET",
    path: "/api/v1/localization/season-packs/:id",
    permission: "localization.seasons.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/localization/season-packs/:id",
    permission: "localization.seasons.manage",
  },
  {
    method: "POST",
    path: "/api/v1/localization/season-packs/:id/activate",
    permission: "localization.seasons.manage",
  },
  {
    method: "POST",
    path: "/api/v1/localization/season-packs/:id/archive",
    permission: "localization.seasons.manage",
  },
  {
    method: "GET",
    path: "/api/v1/localization/season-packs/:id/demand-profiles",
    permission: "localization.seasons.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/localization/season-packs/:id/demand-profiles",
    permission: "localization.seasons.manage",
  },
  {
    method: "DELETE",
    path: "/api/v1/localization/season-packs/:id/demand-profiles/:itemId",
    permission: "localization.seasons.manage",
  },
  {
    method: "POST",
    path: "/api/v1/localization/season-packs/:id/budget",
    permission: "localization.seasons.manage",
  },
  {
    method: "POST",
    path: "/api/v1/localization/season-packs/:id/shift-pattern",
    permission: "localization.seasons.manage",
  },
  {
    method: "GET",
    path: "/api/v1/localization/season-windows",
    permission: "localization.seasons.manage",
  },
  // PHASE-063 (W-238 — T-08, D-06 + D-07, dated 2026-12-15): THE
  // ISLAMIC FINANCE PACK — the family's SECOND route plane (the
  // murabaha/tawarruq registers): the product-template board (the
  // CRUD + the retire move — the THREE pairwise-distinct account
  // refs bound to the chart of accounts, G-79's own shape) + the
  // contract register (the AUTHORING act with the DERIVED installment
  // schedule + the reads + the DRAFT abort) + the deferred schedule's
  // reads + settle. THE SOD LAW (the phase doc's own law: creator ≠
  // poster) splits the keys at the routes: the AUTHORING plane rides
  // the family's 0231-seeded localization.islamic-finance.manage
  // ("never the posting act") while the two FINANCIAL acts — the
  // contract POST (the ONE recognition journal through the standing
  // posting engine: DR the designated markup-receivable at cost +
  // fixed markup · CR the designated cost · CR the designated
  // Islamic-finance-profit — zero interest by construction) + the
  // installment SETTLE (the register flip that never re-values
  // anything) — ride the SoD poster key
  // localization.islamic-finance.post (an accountant posting an
  // owner-authored contract is exactly the SoD shape; the service
  // floor refuses the creator's own post typed, with zero residue).
  // Every route rides the family flag localization.islamic_finance at
  // the controller's RequireFeature (an unflagged tenant gets the
  // typed feature refusal, never a half-family). NO new permission
  // key (the drift count stays 472 = 472; BOTH keys are W-230's
  // 0231-seeded grants, consumed never re-registered).
  // ROUTE_PERMISSIONS 1,754 → 1,766 (the family's twelve rows).
  {
    method: "POST",
    path: "/api/v1/localization/islamic-finance/products",
    permission: "localization.islamic-finance.manage",
  },
  {
    method: "GET",
    path: "/api/v1/localization/islamic-finance/products",
    permission: "localization.islamic-finance.manage",
  },
  {
    method: "GET",
    path: "/api/v1/localization/islamic-finance/products/:id",
    permission: "localization.islamic-finance.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/localization/islamic-finance/products/:id",
    permission: "localization.islamic-finance.manage",
  },
  {
    method: "POST",
    path: "/api/v1/localization/islamic-finance/products/:id/retire",
    permission: "localization.islamic-finance.manage",
  },
  {
    method: "POST",
    path: "/api/v1/localization/islamic-finance/contracts",
    permission: "localization.islamic-finance.manage",
  },
  {
    method: "GET",
    path: "/api/v1/localization/islamic-finance/contracts",
    permission: "localization.islamic-finance.manage",
  },
  {
    method: "GET",
    path: "/api/v1/localization/islamic-finance/contracts/:id",
    permission: "localization.islamic-finance.manage",
  },
  {
    method: "POST",
    path: "/api/v1/localization/islamic-finance/contracts/:id/post",
    permission: "localization.islamic-finance.post",
  },
  {
    method: "POST",
    path: "/api/v1/localization/islamic-finance/contracts/:id/cancel",
    permission: "localization.islamic-finance.manage",
  },
  {
    method: "GET",
    path: "/api/v1/localization/islamic-finance/contracts/:id/installments",
    permission: "localization.islamic-finance.manage",
  },
  {
    method: "POST",
    path: "/api/v1/localization/islamic-finance/contracts/:id/installments/:seqNo/settle",
    permission: "localization.islamic-finance.post",
  },
  // PHASE-063 (W-240 — T-10, D-08, dated 2026-12-15): THE JOFOTARA
  // (JORDAN) E-INVOICING STUB — the country-pack family's THIRD route
  // plane, the plan's own "JoFotara draft endpoints" budget line. THE
  // ZATCA GATE DISCIPLINE (stub-until-verified, the 037 pattern
  // followed exactly): the draft endpoint is the GENERATION side
  // (the UBL payload shapes + the counter stamp + the QR over the
  // 037 real-QR substrate — pure computation, ZERO tables
  // persisted); the gate read is the stub's own honest status; the
  // clearance endpoint ALWAYS fails closed with the typed
  // JOFOTARA_REQUIRES_VERIFICATION refusal (never a live call, never
  // a partial submission). EVERY route rides the family flag
  // localization.jofotara (W-230's closed catalog, CONSUMED never
  // re-registered — an unflagged tenant gets the typed feature
  // refusal, never a half-family) + the country-pack family's single
  // 0231-seeded key localization.country-packs.manage (the plan's own
  // family-key reading, consumed never re-registered — NO new key,
  // the drift stays 472 = 472). The family has no second key: no
  // financial act exists here to separate.
  // ROUTE_PERMISSIONS 1,766 → 1,769 (the family's three rows).
  {
    method: "POST",
    path: "/api/v1/localization/jofotara/drafts",
    permission: "localization.country-packs.manage",
  },
  {
    method: "GET",
    path: "/api/v1/localization/jofotara/gate",
    permission: "localization.country-packs.manage",
  },
  {
    method: "POST",
    path: "/api/v1/localization/jofotara/clearance",
    permission: "localization.country-packs.manage",
  },
  // PHASE-064 (W-250 — T-03, dated 2026-12-16): THE AI SETTINGS + AUDIT
  // ROUTES — the family's FIRST route rows (the family's earlier wave
  // was the model-adapter port, a pure plane): the settings pair rides
  // ai.settings.manage (the owner's control plane — the opt-in, the
  // provider config with the SEALED key, the cost caps; every write
  // audited; the no-training ack REQUIRED for the live provider); the
  // audit trio rides ai.audit.view (the interactions ledger + the cost
  // ledger + the month-to-date summary — INV-045 clauses (3)+(4)'s own
  // review surface). NO family flag this wave (the plan's own D-10
  // reading, disclosed: the entitlement flags gate the FEATURE surfaces
  // at their waves; the settings are the owner's control plane — an
  // unentitled tenant configures but never uses: the flags + the
  // opt_in + the cap stand together, INV-045's three floors).
  // ROUTE_PERMISSIONS 1,769 → 1,774 (+5).
  {
    method: "GET",
    path: "/api/v1/ai/settings",
    permission: "ai.settings.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/ai/settings",
    permission: "ai.settings.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ai/audit/interactions",
    permission: "ai.audit.view",
  },
  {
    method: "GET",
    path: "/api/v1/ai/audit/costs",
    permission: "ai.audit.view",
  },
  {
    method: "GET",
    path: "/api/v1/ai/audit/summary",
    permission: "ai.audit.view",
  },
  // PHASE-064 (W-252 — T-04, dated 2026-12-16): THE COPILOT CHAT ROUTE —
  // the family's FIRST FEATURE surface (W-250's settings pair was the
  // owner's control plane; this is the working plane the accountants
  // ask their questions at). POST /api/v1/ai/copilot/ask — one question
  // in, one TOOL-BACKED answer out (the answer + the source links +
  // the disposition), every ask audited + cost-accounted (INV-045
  // clauses (3)+(4) at the copilot's own service). The route rides its
  // OWN seeded 0234 key ai.copilot.use (the surface gate) + the
  // ai.copilot ENTITLEMENT FLAG at the controller's RequireFeature
  // (the plan's D-10 reading: the flags gate the FEATURE surfaces at
  // their waves — this is the wave); the DUAL-SCOPING LAW rides the
  // service's tool loop — every tool call re-checks the acting user's
  // OWN data permissions (the surface key alone never unlocks a
  // customer statement, acceptance #2's answer-path arm).
  // ROUTE_PERMISSIONS 1,774 → 1,775 (+1).
  {
    method: "POST",
    path: "/api/v1/ai/copilot/ask",
    permission: "ai.copilot.use",
  },
  // PHASE-064 (W-253 — T-06, dated 2026-12-17): THE OCR ROUTES — the
  // supplier-invoice pipeline (D-05 THE STAGING LAW): the upload path
  // (POST /ai/ocr/ingest — a photo/PDF in, the STAGED ai_suggestions
  // row + the extraction with per-field confidences + the partner-match
  // PROPOSAL out — never a financial write), the review board's queue
  // + the drawer read, and the review acts (confirm — THE HUMAN
  // CONFIRMATION GATE: the user's edits over the staged extraction →
  // the AP DRAFT through the EXISTING SupplierInvoiceService under
  // the confirming user's identity, INV-045 clauses (1)+(2), a DRAFT
  // never auto-posted; discard; reject — the review-pair law: only
  // pending rows transition). Every route rides the W-248-registered
  // family flag ai.ocr (RequireFeature, default OFF) + the
  // 0234-seeded surface key ai.ocr.use; the ingest's own floors ride
  // the service (the opt-in + the cost cap — the typed refusals).
  // ROUTE_PERMISSIONS 1,775 → 1,781 (+6).
  {
    method: "POST",
    path: "/api/v1/ai/ocr/ingest",
    permission: "ai.ocr.use",
  },
  {
    method: "GET",
    path: "/api/v1/ai/ocr/queue",
    permission: "ai.ocr.use",
  },
  {
    method: "GET",
    path: "/api/v1/ai/ocr/suggestions/:id",
    permission: "ai.ocr.use",
  },
  {
    method: "POST",
    path: "/api/v1/ai/ocr/suggestions/:id/confirm",
    permission: "ai.ocr.use",
  },
  {
    method: "POST",
    path: "/api/v1/ai/ocr/suggestions/:id/discard",
    permission: "ai.ocr.use",
  },
  {
    method: "POST",
    path: "/api/v1/ai/ocr/suggestions/:id/reject",
    permission: "ai.ocr.use",
  },
  // PHASE-064 (W-256 — T-08, dated 2026-12-18): THE GL CLASSIFICATION
  // SUGGESTER ROUTES — the family's SHARED suggestions plane (D-06 THE
  // DETERMINISTIC SUBSTRATE): POST /api/v1/ai/suggestions/classification
  // (the proposal API on a document line — the deterministic ranking
  // over the tenant's own posting history + the recorded accept/reject
  // ledger → the STAGED ai_suggestions row of type gl_account, status
  // pending; the proposal NEVER bypasses the account validation rules,
  // INV-045 clause (1) — the accepting act applies the account at the
  // document surface, which posts through the existing flows) +
  // POST /api/v1/ai/suggestions/:id/resolve (the family's SHARED review
  // endpoint — ANY suggestion type, the review-pair law: only pending
  // rows transition; the recorded row IS the learning loop) +
  // GET /api/v1/ai/suggestions?type=&status= (the review board's queue
  // — W-263's board consumes it). Every route rides the W-248-registered
  // family flag ai.suggest (RequireFeature, default OFF) + the
  // 0234-seeded surface key ai.suggestions.review; NO opt-in/cap
  // pre-call gate exists on this plane — the deterministic scoring
  // makes NO model call (no ai_interactions row, no cost row; the
  // staged suggestion itself is the record, the D-05 staging law).
  // ROUTE_PERMISSIONS 1,781 → 1,784 (+3).
  {
    method: "POST",
    path: "/api/v1/ai/suggestions/classification",
    permission: "ai.suggestions.review",
  },
  {
    method: "POST",
    path: "/api/v1/ai/suggestions/:id/resolve",
    permission: "ai.suggestions.review",
  },
  {
    method: "GET",
    path: "/api/v1/ai/suggestions",
    permission: "ai.suggestions.review",
  },
  // PHASE-064 (W-257 — T-09, dated 2026-12-18): THE BANK-MATCH FUZZY
  // SUGGESTIONS ROUTES — the reconciliation screen's own seam (the
  // phase doc §2 item 3's second arm + acceptance #6): GET
  // /api/v1/ai/suggestions/bank-match/:statementId (the EPHEMERAL
  // read — the unmatched statement lines × the account's unmatched
  // movements, the deterministic scoring [the amount-exact gate
  // (BR-022's no-tolerance law holds), the direction, the ±7-day
  // window wider than autoMatch's 3, the reference/memo token
  // similarity, the recorded accepted-pattern boost], top 3 per
  // line, min score 0.3 — computed on demand, NOTHING staged — the
  // disclosed reading: a rec screen's suggestions are a view over
  // live data, never durable artifacts) + POST
  // /api/v1/ai/suggestions/bank-match/accept ({lineId, movementId} →
  // the EXISTING BankRecService.manualMatch UNCHANGED under the
  // user's identity — never a second match engine; every floor it
  // owns stands [the exact amount, the direction, the account, the
  // period lock, the double-match refusal] + ONE ai_suggestions row
  // of type bank_match recorded AT THE ACCEPT SITE — status
  // accepted, created-as-reviewed, reviewed_by the user, target the
  // statement line — the recorded ledger feeding the deterministic
  // loop). Both routes ride the family flag ai.suggest
  // (RequireFeature, default OFF) + the 0234-seeded surface key
  // ai.suggestions.review; NO opt-in/cap pre-call gate (D-06: no
  // model call, no cost row — nothing to spend).
  // ROUTE_PERMISSIONS 1,784 → 1,786 (+2).
  {
    method: "GET",
    path: "/api/v1/ai/suggestions/bank-match/:statementId",
    permission: "ai.suggestions.review",
  },
  {
    method: "POST",
    path: "/api/v1/ai/suggestions/bank-match/accept",
    permission: "ai.suggestions.review",
  },
  // PHASE-064 (W-258 — T-10, dated 2026-12-18): THE SMART REORDER
  // RECOMMENDATIONS ROUTE — the MRP suggestions board's adjacency (the
  // phase doc §2 item 3 + DF-30 + acceptance #6): POST
  // /api/v1/ai/suggestions/reorder-recommendations/generate (the
  // on-demand, IDEMPOTENT staging — the 063 season profiles layered on
  // the 043 engine: the latest COMPLETED run's SUGGESTED suggestions ×
  // the ACTIVE profiles at the RUN'S OWN as-of date → ONE pending
  // ai_suggestions row of type reorder_recommendation per profiled,
  // not-yet-staged suggestion [the dedupe: one row per MRP suggestion,
  // EVER — read across ALL statuses]; the confidence the deterministic
  // seasonality strength [the profile's multiplier above identity,
  // capped 1.0]; the row PROPOSES ONLY — the act of reordering stays
  // the MRP board's own accept [the existing INV-030 conversion];
  // BR-019's no-PO law + INV-045 clause (1) hold). The panel's QUEUE
  // read rides the W-256 SHARED GET /api/v1/ai/suggestions with the
  // type filter; the REVIEW rides the W-256 SHARED
  // POST /api/v1/ai/suggestions/:id/resolve. The flag floor: the
  // family flag ai.suggest (RequireFeature, default OFF) + the
  // 0234-seeded key ai.suggestions.review; NO opt-in/cap pre-call gate
  // (D-06: no model call, no cost row — nothing to spend).
  // ROUTE_PERMISSIONS 1,786 → 1,787 (+1).
  {
    method: "POST",
    path: "/api/v1/ai/suggestions/reorder-recommendations/generate",
    permission: "ai.suggestions.review",
  },
  // PHASE-064 (W-259 — T-11, dated 2026-12-18): THE CASH-FLOW
  // PREDICTION ROUTE — the treasury forecasts adjacency's ADVISORY
  // panel (the phase doc §2 item 4 + DF-31): GET
  // /api/v1/ai/cash-flow/prediction?asOf=&horizonEnd= (the
  // EPHEMERAL computed read — NEVER a posting, NEVER a commitment,
  // NEVER a staged row; the three explicit delay scenarios [optimistic
  // P25 · median P50 · conservative P75 — the nearest-rank percentiles
  // over the tenant's OWN fully-settled dated invoices' delay samples]
  // + the recurring cash legs at their own machinery cadence + the
  // confidence block [the sample counts · the percentiles · the
  // thin-history flags < 5 samples → the due-date-only projection with
  // the honest disclosure]). The flag floor: the family flag ai.suggest
  // (RequireFeature, default OFF) + the forecasts surface's own
  // 0142-seeded treasury.forecasts.manage key (the panel rides the
  // forecasts adjacency — the one-owner-per-surface law); NO opt-in/cap
  // pre-call gate (D-06: no model call, no cost row — nothing to
  // spend).
  // ROUTE_PERMISSIONS 1,787 → 1,788 (+1).
  {
    method: "GET",
    path: "/api/v1/ai/cash-flow/prediction",
    permission: "treasury.forecasts.manage",
  },
  // PHASE-064 (W-260 — T-12, dated 2026-12-18): THE ANOMALY DETECTION
  // RUN ROUTE (the phase doc §2 item 5 + G-07 + acceptance #6): POST
  // /api/v1/ai/anomaly/run (the four-axis deterministic outlier
  // scoring — amounts [the line's amount vs its OWN account's
  // population mean + σ, the z-band |z| ≤ 2 → 0 · |z| ≥ 6 → 1] ·
  // accounts [the partner's OWN history never used this account — the
  // novelty signal] · timing [the rarity of the line's weekday against
  // the tenant's own weekday distribution] · partners [the account's
  // OWN history never saw this partner — the mirror novelty], each
  // axis thin-history-floored [< 5 samples → 0 · timing < 20 → 0], the
  // combined = the MAX single signal, the disclosed cut ≥ 0.75] over
  // the most recent 25 posted lines against the 500-line baseline →
  // ONE case per anomalous ACCOUNT in the 058 fraud queue through its
  // OWN substrate [insertCase + the open-case dedupe law — an
  // ACTIVE-state case for the same rule + subject never duplicates] +
  // the per-open audit rows; ADVISORY ONLY: the run READS the posted
  // ledger and opens cases — it NEVER blocks a posting, never writes
  // the GL [the G-07 feed]; the cases render on the EXISTING
  // governance fraud board — the one-owner-per-surface law). The flag
  // floor: the family flag ai.suggest (RequireFeature, default OFF) +
  // the fraud surface's own 0184-seeded governance.fraud key; NO
  // opt-in/cap pre-call gate (D-06: no model call, no cost row).
  // ROUTE_PERMISSIONS 1,788 → 1,789 (+1).
  {
    method: "POST",
    path: "/api/v1/ai/anomaly/run",
    permission: "governance.fraud",
  },
  // PHASE-064 (W-261 — T-13, dated 2026-12-18): THE NARRATION ROUTES
  // (the master plan's D-08 THE NARRATION LAW; the phase doc §2 item 4
  // + DF-32 + PP-16 + acceptance #9):
  // - POST /api/v1/ai/narration/report — the Arabic report narration
  //   over a COMPLETED run's own stored envelope (the bounded excerpt —
  //   the report's own columns/totals/first rows — feeds the model
  //   adapter; the returned paragraph renders on the web seam BENEATH
  //   THE NUMBERS with the bilingual label «سرد مولَّد / Generated
  //   narration»; THE NUMBERS ARE THE CONTRACT — never edited, never
  //   recomputed; a narration IS a model call: the pre-call gate [the
  //   opt-in floor + the cost hard stop] + ONE audited interaction row
  //   [feature "narration"] + ONE cost row apply, INV-045 clauses
  //   (3)+(4)); the reports workspace's own seam (the result card).
  // - POST /api/v1/ai/narration/journal/:entryId — the PP-16
  //   journal-entry narrative («why this entry exists») composed from
  //   the SOURCE DOCUMENTS (the entry's own sourceType/sourceId over
  //   the closed core-financial set: the sales invoice · the supplier
  //   invoice · the receipt · the payment · the cash transfer · the
  //   manual journal itself); the 062 PP-08 DETERMINISTIC NARRATIVE
  //   STAYS THE FLOOR BENEATH (the AI-assisted EXTENSION, never a
  //   replacement); the journal detail's own seam (the block beneath
  //   the PP-08 paragraph). THE FLAG FLOOR: the family flag ai.suggest
  //   (RequireFeature, default OFF — D-10: the narration rides the
  //   suggest family) + each surface's OWN permission key (the
  //   one-owner-per-surface law: reporting.reports.run ·
  //   accounting.journal_entries.view) + the pre-call gate inside the
  //   service (the typed AI_NOT_OPTED_IN / AI_COST_CAP_EXCEEDED —
  //   unlike W-256…W-260, a narration IS a model call, D-08). The
  //   typed refusals: AI_NARRATION_UNAVAILABLE (the run/subject) ·
  //   AI_NARRATION_SOURCE_UNSUPPORTED (the closed set) ·
  //   AI_NARRATION_EMPTY (the degraded adapter — fail closed, never an
  //   empty paragraph wearing the label).
  // ROUTE_PERMISSIONS 1,789 → 1,791 (+2 — the two narration routes;
  // NO new web surface: the seams ride the EXISTING reports workspace
  // result card + the EXISTING journal detail panel).
  {
    method: "POST",
    path: "/api/v1/ai/narration/report",
    permission: "reporting.reports.run",
  },
  {
    method: "POST",
    path: "/api/v1/ai/narration/journal/:entryId",
    permission: "accounting.journal_entries.view",
  },
  // PHASE-064 (W-262 — T-14, dated 2026-12-18): THE VOICE TRANSCRIBE
  // ROUTE (the master plan's D-13 THE VOICE LAW; the phase doc §2
  // item 4 + DF-33 + acceptance #9): POST /api/v1/ai/voice/transcribe
  // (one audio capture in → ONE transcript SUGGESTION out [the text
  // + the provider's own confidence] — THE TRANSCRIPT IS A
  // SUGGESTION: the consuming quick form fills its field ONLY through
  // the user's own confirmation act, never auto-applied; NO AUDIO
  // BYTES PERSIST — the audio rides the request envelope to the
  // adapter and dies there, the transcript is the record; a
  // transcription IS a model call: the pre-call gate [the opt-in
  // floor + the cost hard stop] + ONE audited interaction row
  // [feature "voice" — the outcome carries the locale + the mime
  // type + the text length, never the audio bytes] + ONE cost row
  // [the transcriptionPerCall floor, D-19] apply). The flag floor:
  // the family flag ai.suggest (RequireFeature, default OFF — D-10:
  // the voice assist rides the suggest family) + the quick payment
  // form's own purchasing.payments.create key (the W-262 consumer
  // surface — the one-owner-per-surface law). The typed refusals:
  // AI_NOT_OPTED_IN / AI_COST_CAP_EXCEEDED (the pre-call gate) ·
  // AI_TRANSCRIPT_EMPTY (the degraded adapter — fail closed, never
  // an empty suggestion wearing the confirmation chip).
  // ROUTE_PERMISSIONS 1,791 → 1,792 (+1 — the voice transcribe route;
  // the web seam rides the EXISTING quick payment form, NO new
  // surface).
  {
    method: "POST",
    path: "/api/v1/ai/voice/transcribe",
    permission: "purchasing.payments.create",
  },
  // PHASE-065 (W-269 — T-02, dated 2026-12-17): THE TENANT REFERRAL
  // READ (the master plan's D-07/D-08 referral engine + the wave
  // ledger's W-269 row — CR-35 DF-36/DF-43): GET
  // /api/v1/tenancy/referral — the referrer's own ONE-surface summary:
  // their ACTIVE code board (the console plane owns every write —
  // growth.referrals.manage rides its own console waves per the
  // keys-seed-first law) + the credit balance fold (the D-07 SUM over
  // the append-only reward_credits ledger — grants positive,
  // applications negative, never a mutated column) + the recent
  // ledger history (LIMIT 50). The permission is the billing home's
  // own key (tenancy.subscription.manage — the referral card is the
  // billing plane's member surface, the same owner wall as
  // subscriptions/usage); the growth.referrals ENTITLEMENT FLAG gates
  // at the controller's RequireFeature (the 0239 all-plans reading —
  // starter + business + enterprise, so every materialized entitlement
  // set carries it; TRIAL included by the plan-source materialization).
  // ROUTE_PERMISSIONS 1,792 → 1,793 (+1 — the referral read; the web
  // seam rides the EXISTING /billing page, NO new surface).
  {
    method: "GET",
    path: "/api/v1/tenancy/referral",
    permission: "tenancy.subscription.manage",
  },
  // PHASE-065 (W-270 — T-03, dated 2026-12-17): THE PARTNER PROGRAM
  // CONSOLE (the master plan's D-09 partner plane + the wave ledger's
  // W-270 row — CR-35 DF-37, the reseller channel with margin
  // management): the platform-OPERATOR family over the 0236
  // platform-scoped partner registers, ALL on the 0239-seeded
  // growth.partners.manage key (matrix §3.41 — the phase doc §4 law:
  // platform_admin template ONLY, never tenant-assignable) + @PlatformScope
  // (the console plane's GUC — the platform_ops pattern): the partners
  // board (list + search) · the CREATE act (the ONE-TIME portal
  // credential — "{salt}.{secret}", shown once, only its sha256 digest
  // persists) · the UPDATE act (the margin band + the ACTIVE/SUSPENDED/
  // RETIRED ladder + the contact) · the attribution + RECORDED-CONSENT
  // board (the acceptance #3 write side — the read-side floor is the
  // 0241 consent-gated portal projection, W-271's plane) · the
  // attribute/consent act (idempotent per partner × tenant;
  // multi-partner attribution allowed — the honest reseller reading) ·
  // the commission statement compute (the D-04 fold through the 0241
  // definer aggregate; statements, NEVER payouts — CR-29) · the
  // statements board. The FINALIZE act is the service's own floor this
  // wave (its console route rides a later wave — the order's exact +7).
  // ROUTE_PERMISSIONS 1,793 → 1,800 (+7 — the partner console family;
  // api only, NO web surface, NO portal login route this wave).
  {
    method: "GET",
    path: "/api/v1/platform/growth/partners",
    permission: "growth.partners.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/growth/partners",
    permission: "growth.partners.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/platform/growth/partners/:id",
    permission: "growth.partners.manage",
  },
  {
    method: "GET",
    path: "/api/v1/platform/growth/partners/:id/links",
    permission: "growth.partners.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/growth/partners/:id/links",
    permission: "growth.partners.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/growth/partners/:id/statements",
    permission: "growth.partners.manage",
  },
  {
    method: "GET",
    path: "/api/v1/platform/growth/partners/:id/statements",
    permission: "growth.partners.manage",
  },
  // PHASE-065 (W-272 — T-05, dated 2026-12-17): THE TENANT TELEMETRY
  // SETTINGS (the master plan's D-11 opt-out floor — the tenant's OWN
  // owner-surface act over growth_settings): GET
  // /api/v1/tenancy/telemetry — the opt-out state + the bilingual
  // description of EXACTLY what is collected (the closed event-key
  // vocabulary + the five dimension columns + the structural "no
  // payload column ever" statement + the 15-minute throttle window —
  // the trust-center mirror W-277's public page renders); PUT
  // /api/v1/tenancy/telemetry/opt-out — {optOut} — the tenant's own
  // floor act (an opted-out tenant produces ZERO usage_events rows —
  // the emit path drops before the write; every write audited through
  // the existing trail, the ai-settings standing law). Both ride the
  // EXISTING owner key tenancy.settings.manage (the tenancy settings
  // controller's own key — ZERO new permission keys, the 0239 drift 483
  // unchanged) + NO feature flag (the ai.settings precedent: the
  // settings are the owner's control plane, never a feature surface).
  // ROUTE_PERMISSIONS 1,800 → 1,802 (+2 — the telemetry settings pair;
  // api only, NO web surface this wave — the trust-center page rides
  // W-277's own wave).
  {
    method: "GET",
    path: "/api/v1/tenancy/telemetry",
    permission: "tenancy.settings.manage",
  },
  {
    method: "PUT",
    path: "/api/v1/tenancy/telemetry/opt-out",
    permission: "tenancy.settings.manage",
  },
  // PHASE-065 (W-273 — T-06, dated 2026-12-18): THE CUSTOMER HEALTH
  // CONSOLE (the master plan's D-13 — THE HEALTH LAW: the advisory
  // register's platform-OPERATOR pair): POST
  // /api/v1/platform/growth/health/recompute — the manual all-tenants
  // recompute act (the run-now: the SAME implementation the daily
  // pg-boss sweep rides, the F-7 one-path law; the isolation law inside
  // — one tenant's failure never kills the batch; the rows' own
  // computed_by 'SWEEP' + computed_at stamps are the act's evidence,
  // the quota run-now precedent) · GET /api/v1/platform/growth/health
  // — the board read (the per-tenant scores with bands + the
  // risk_flags closed vocabulary, newest computed first, the honest
  // LIMIT). Both on the 0239-seeded growth.analytics.view key (matrix
  // §3.41: platform_admin template ONLY, never tenant-assignable) +
  // @PlatformScope (the console plane's GUC) + ZERO new permission
  // keys (the 0239 drift 483 unchanged) + NO feature flag (the console
  // plane is never feature-gated — the 059 law). ADVISORY ONLY (D-13 +
  // the phase doc §7): the scores are NEVER an entitlement input, NEVER
  // a billing input, NEVER a suspension trigger. ROUTE_PERMISSIONS
  // 1,802 → 1,804 (+2 — the health console pair; api only, NO web
  // surface this wave — the health board rides W-275's dashboards wave
  // on the 057 framework; the per-tenant MANUAL act stays the service's
  // own floor this wave, the W-270 finalize precedent).
  {
    method: "POST",
    path: "/api/v1/platform/growth/health/recompute",
    permission: "growth.analytics.view",
  },
  {
    method: "GET",
    path: "/api/v1/platform/growth/health",
    permission: "growth.analytics.view",
  },
  // PHASE-065 (W-274 — T-07, dated 2026-12-18): THE GROWTH REVENUE
  // CONSOLE (the master plan's D-14 + D-15 — the FIRST PLATFORM-PLANE
  // report pair): GET /api/v1/platform/growth/revenue/overview?month=
  // — the MRR/ARR/active-tenants fold + THE D-15 RECONCILIATION TIE
  // (the block-on-fail growth.mrr-tie rides the run envelope's
  // assertions; the board renders the GREEN "reconciled to the billing
  // records" badge on PASS or the honest refusal state on FAIL — a
  // mixed-currency month is refused, never silently summed) · GET
  // /api/v1/platform/growth/revenue/churn?from=&to= — the churn-month
  // ladder + the signup cohorts (the current-state churn reading
  // disclosed at the 0243 fold's own COMMENT). Both drive the reporting
  // ENGINE in the operator's session (the platform.quota-usage
  // precedent's platformDriven exemption class — the operator's acts
  // are never tenant usage; the run rows land in the platform
  // tenant's register, the D-18 class). Both on the 0239-seeded
  // growth.analytics.view key (matrix §3.41: platform_admin template
  // ONLY, never tenant-assignable) + @PlatformScope (the console
  // plane's GUC) + ZERO new permission keys (the 0239 drift 483
  // unchanged) + NO feature flag (the console plane is never
  // feature-gated — the 059 law). ROUTE_PERMISSIONS 1,804 → 1,806
  // (+2 — the revenue console pair).
  {
    method: "GET",
    path: "/api/v1/platform/growth/revenue/overview",
    permission: "growth.analytics.view",
  },
  {
    method: "GET",
    path: "/api/v1/platform/growth/revenue/churn",
    permission: "growth.analytics.view",
  },
  // PHASE-065 (W-275 — T-08, dated 2026-12-18): THE GROWTH ADOPTION
  // CONSOLE (the platform-plane pair's second wave, D-14/D-13): GET
  // /api/v1/platform/growth/adoption?from=&to= — the feature-adoption
  // board (the 0244 definer fold over the usage_events telemetry
  // register: per (module, event key) — the event count + the
  // distinct active tenants + the dominant plan_key dim at occurrence,
  // the half-open [from, to+1) UTC window disclosed at the function's
  // own COMMENT) · GET /api/v1/platform/growth/health-board?limit= —
  // the customer-health board (the W-273 advisory register's own
  // board read through the reporting engine — the three documented
  // axes + the band ladder + the closed risk-flag vocabulary, the rows
  // bounded at the honest LIMIT 200 — the bounded register law
  // disclosed at the contract; ADVISORY ONLY, D-13: never an
  // entitlement input, never a billing input, never a suspension
  // trigger). Both drive the reporting ENGINE in the operator's
  // session (the W-274 revenue console's own platformDriven exemption
  // class — the operator's acts are never tenant usage; the run rows
  // land in the platform tenant's register, the D-18 class). Both on
  // the 0239-seeded growth.analytics.view key (matrix §3.41:
  // platform_admin template ONLY, never tenant-assignable) +
  // @PlatformScope (the console plane's GUC) + ZERO new permission
  // keys (the 0239 drift 483 unchanged) + NO feature flag (the
  // console plane is never feature-gated — the 059 law).
  // ROUTE_PERMISSIONS 1,806 → 1,808 (+2 — the adoption console pair).
  {
    method: "GET",
    path: "/api/v1/platform/growth/adoption",
    permission: "growth.analytics.view",
  },
  {
    method: "GET",
    path: "/api/v1/platform/growth/health-board",
    permission: "growth.analytics.view",
  },
  // PHASE-065 (W-276 — T-09, D-16 THE CAMPAIGN LAW, dated 2026-12-18):
  // THE ANNOUNCEMENT CAMPAIGNS CONSOLE — the platform-OPERATOR plane
  // over the 0237 announcement_campaigns register (the bilingual
  // campaign authoring + the segment builder + the delivery ladder):
  // GET /api/v1/platform/growth/campaigns — the board (the closed
  // status ladder's own ?status filter, newest first) · POST
  // /api/v1/platform/growth/campaigns — the authoring act (the
  // bilingual {ar,en} title/body pair, BOTH locales required — the
  // typed content refusal on a missing locale; the five-arm segment
  // {plans, locales, minUsageModules, featureKeys, tenantKinds}; the
  // IN_APP | IN_APP_EMAIL channel; the optional schedule → DRAFT or
  // SCHEDULED) · PATCH /api/v1/platform/growth/campaigns/:id — the
  // DRAFT-plane authoring update + the ladder's manual transition acts
  // (the action field: activate — DRAFT/SCHEDULED → ACTIVE +
  // published_at, the 0237 published-shape CHECK's own required shape
  // — and retire — ACTIVE → RETIRED, the honest manual terminal) ·
  // POST /api/v1/platform/growth/campaigns/:id/deliver — THE MANUAL
  // DELIVERY ACT (the same implementation the daily 06:00 UTC sweep
  // rides, the F-7 one-path law: the matching tenants' OWNER users get
  // the 062 InboxService in-app rows under the 0245-seeded 'growth'
  // category + the 041 outbox EMAIL leg where the channel says
  // IN_APP_EMAIL — ('GROWTH_CAMPAIGN', the campaign id) — never a
  // second notification engine; idempotent per (campaign, user) by the
  // uq_notifications_dedupe law). All four on the 0239-seeded
  // growth.campaigns.manage key (matrix §3.41: platform_admin template
  // ONLY, never tenant-assignable) + @PlatformScope (the console
  // plane's GUC) + ZERO new permission keys (the 0239 drift 483
  // unchanged) + NO feature flag (the console plane is never
  // feature-gated — the 059 law). ROUTE_PERMISSIONS 1,808 → 1,812
  // (+4 — the campaigns console family).
  {
    method: "GET",
    path: "/api/v1/platform/growth/campaigns",
    permission: "growth.campaigns.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/growth/campaigns",
    permission: "growth.campaigns.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/platform/growth/campaigns/:id",
    permission: "growth.campaigns.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/growth/campaigns/:id/deliver",
    permission: "growth.campaigns.manage",
  },
  // PHASE-065 (W-278 — T-11, D-18 THE CHANGELOG BIND, dated 2026-12-18):
  // THE TRUST CHANGELOG AUTHORING CONSOLE — the platform-OPERATOR plane
  // over the 062 changelog_entries register (the kb authoring console
  // pattern verbatim): GET /api/v1/platform/trust/changelog — the board
  // (the platform tenant's own entries, every state, newest created-first)
  // · POST /api/v1/platform/trust/changelog — THE CREATE ACT (one DRAFT:
  // the TRIM-AWARE bilingual {ar,en} title/body pair, BOTH locales
  // required — a blank is not a body, the W-276 floor as a standing law;
  // the entry_version the 0224 shape; the unique-per-tenant law's typed
  // refusal) · PATCH /api/v1/platform/trust/changelog/:id — THE TRANSITION
  // ACT (PUBLISH stamps published_at; UNPUBLISH NULLs it — the 0224
  // published-shape CHECK's own law). All three on the 0239-seeded
  // platform.trust.manage key (matrix §3.41: platform_admin template
  // ONLY, never tenant-assignable) + @PlatformScope + ZERO new permission
  // keys (the drift 483 unchanged — the key was seeded at W-268) + NO
  // feature flag (the console plane is never feature-gated — the 059
  // law). The writes ride the register's OWN tenant lane
  // (withTenant(PLATFORM_TENANT_ID) — never a policy widening, never a
  // second register); the PUBLIC feed (GET /api/v1/public/changelog —
  // the 0246 definer projection, published rows only) joins PUBLIC_ROUTES
  // below (35 → 36, the D-17 five's first landing).
  // ROUTE_PERMISSIONS 1,812 → 1,815 (+3 — the trust changelog console
  // family).
  {
    method: "GET",
    path: "/api/v1/platform/trust/changelog",
    permission: "platform.trust.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/trust/changelog",
    permission: "platform.trust.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/platform/trust/changelog/:id",
    permission: "platform.trust.manage",
  },
  // PHASE-065 (W-279 — T-12, D-19 THE VOTE LAW, dated 2026-12-18): THE
  // FEEDBACK MODERATION CONSOLE — the platform-OPERATOR plane over the
  // 0238 feature_requests register (the campaigns-console pattern
  // verbatim): GET /api/v1/platform/feedback — the moderation queue
  // (every status — the HIDDEN and DECLINED rows are the operators' own
  // view; the vote-rank order) · PATCH /api/v1/platform/feedback/:id —
  // THE TRANSITION ACT (the status ladder: OPEN → PLANNED/DECLINED ·
  // PLANNED → IN_PROGRESS/OPEN · IN_PROGRESS → SHIPPED · the spam hide
  // HIDDEN from any visible row — the terminal; every act audited on
  // the platform ledger platform.feedback.transitioned). Both on the
  // 0239-seeded growth.feedback.moderate key (matrix §3.41:
  // platform_admin template ONLY, never tenant-assignable) +
  // @PlatformScope + ZERO new permission keys (the drift 483
  // unchanged). The PUBLIC lane (the feature-requests trio — the board
  // read + the honeypotted submit + the fingerprint-deduped vote, all
  // through the 0247 SECURITY DEFINER functions) joins PUBLIC_ROUTES
  // below (36 → 39 — THE D-17 FIVE COMPLETE).
  // ROUTE_PERMISSIONS 1,815 → 1,817 (+2 — the feedback console family:
  // the queue + the transition act).
  {
    method: "GET",
    path: "/api/v1/platform/feedback",
    permission: "growth.feedback.moderate",
  },
  {
    method: "PATCH",
    path: "/api/v1/platform/feedback/:id",
    permission: "growth.feedback.moderate",
  },
  // PHASE-065 (W-281 — T-14, dated 2026-12-18): THE REFERRALS CONSOLE —
  // the W-269 referral engine's own deferred console wave closes (the
  // referral-service header's own letter «the console routes ride their
  // own console waves»; the §0b band's referrals-console family, the
  // last growth key's first route consumer): GET
  // /api/v1/platform/growth/referrals — THE REGISTER READ (D-04: every
  // code row across the fleet with the referrer tenant's own credit
  // SUM — the D-07 fold over the append-only reward_credits ledger —
  // through the 0248 SECURITY DEFINER projection
  // erp.platform_referral_register, guarded in-body on
  // erp.platform_scope_active() [never a policy widening on the
  // tenant-scoped 0236 registers, never an app-level tenant iteration];
  // the created_at DESC order with the id tiebreak; the limit law 1..100
  // whole with the 50 default, typed at the service + clamped
  // in-function as the second belt) · POST
  // /api/v1/platform/growth/referrals — THE GENERATE ACT (the
  // pass-through to the W-269 service's own generateCode — its
  // platform UoW + the target tenant's withTenantOnTx lane, RLS admits
  // the insert by construction, NO definer write [the D-04
  // per-tenant-act reading, disclosed at the 0248 slot]; the console's
  // typed floors [the label cap + the tenant shape + the honest tenant
  // not-found] + every act audited on the platform ledger
  // platform.referrals.generated; the register read carries no audit
  // row — the SLO precedent, reads never audit). Both on the
  // 0239-seeded growth.referrals.manage key (matrix §3.41:
  // platform_admin template ONLY, never tenant-assignable) +
  // @PlatformScope + ZERO new permission keys (the drift 483 unchanged
  // — the key was seeded at W-268; the family's last route consumer,
  // the SIX growth keys all now carry their console surfaces).
  // ROUTE_PERMISSIONS 1,820 → 1,822 (+2 — the referrals console
  // family; the ~+30 service-wave band closes).
  {
    method: "GET",
    path: "/api/v1/platform/growth/referrals",
    permission: "growth.referrals.manage",
  },
  {
    method: "POST",
    path: "/api/v1/platform/growth/referrals",
    permission: "growth.referrals.manage",
  },
  // PHASE-066 (W-287 — T-02, dated 2026-12-18): THE RELATED-PARTY
  // REGISTER — the IFRS family's FIRST route family (the keys were
  // seeded at the W-286 foundation [0253 §1 — keys-seed-first]; this
  // wave's routes are their first consumers): POST
  // /api/v1/ifrs/related-parties — THE AUTHORING ACT (the IAS 24 typed
  // taxonomy: party PARTNER/EMPLOYEE/GROUP_ENTITY × relation
  // OWNERSHIP/CONTROL/KMP/FAMILY; the D-05 REQUIRES_VERIFICATION law —
  // no relation without its cited source evidence, the typed refusal
  // zero writes; the row lands DRAFT with created_by = the author, the
  // SoD anchor) · GET /api/v1/ifrs/related-parties — the register
  // board (the status/partyType/relatedType filters' own vocabulary
  // floors) · PATCH /api/v1/ifrs/related-parties/:id — the DRAFT-only
  // metadata edit (an approved row's facts are frozen — corrections
  // are new relations) · POST /api/v1/ifrs/related-parties/:id/approve
  // — THE APPROVAL ACT (the SoD register floor, the
  // ISLAMIC_FINANCE_SOD_REFUSED precedent: the author of a relation
  // row can never be its approver — the typed refusal with ZERO
  // residue, the row stays DRAFT; a different approver holding the
  // key activates it — the 0253 key set carries NO separate
  // related-parties.approve key [the D-10 disclosure], so the register
  // floor holds the separation alone) · POST
  // /api/v1/ifrs/related-parties/:id/retire — the terminal (ACTIVE →
  // RETIRED, an UPDATE never a delete — the D-03 register law; a
  // retired relation never re-enters the ladder). ALL FIVE on the
  // 0253-seeded ifrs.related-parties.manage key (matrix §3.42: OWNER +
  // ACCOUNTANT templates — the tenant-plane accountant-work law) +
  // every route of the family feature-gated on ifrs.measurements (the
  // 0253-seeded closed-catalog flag — business + enterprise).
  // The SIXTH route — GET /api/v1/ifrs/related-parties/disclosure —
  // THE RP TRANSACTION/BALANCE DERIVATION (the IAS 24 disclosure data
  // per counterparty: the relation graph + the per-partner-year
  // transaction totals from the 054 TP EXTRACT FEED called through
  // its existing service API [never a second extraction] + the balance
  // totals from the standing partner_balances read model — the W-295
  // report contract's own data shape) rides the READ-ONLY
  // ifrs.disclosures.read key (matrix §3.42: OWNER + ACCOUNTANT + the
  // VIEWER template — the 0142 §1 viewer law; the disclosure surface,
  // never a register act) on the same family flag.
  // ROUTE_PERMISSIONS 1,822 → 1,828 (+6 — this wave's family).
  {
    method: "POST",
    path: "/api/v1/ifrs/related-parties",
    permission: "ifrs.related-parties.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/related-parties",
    permission: "ifrs.related-parties.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/ifrs/related-parties/:id",
    permission: "ifrs.related-parties.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/related-parties/:id/approve",
    permission: "ifrs.related-parties.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/related-parties/:id/retire",
    permission: "ifrs.related-parties.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/related-parties/disclosure",
    permission: "ifrs.disclosures.read",
  },
  // PHASE-066 (W-288 — T-03, dated 2026-12-18): THE GOVERNMENT-GRANTS
  // REGISTER — the IFRS family's SECOND route family (the keys were
  // seeded at the W-286 foundation [0253 §1 — keys-seed-first]; this
  // wave's routes are the ifrs.grants.manage key's first consumers):
  // POST /api/v1/ifrs/grants — THE AUTHORING ACT (the per-grant
  // recognition-method election DEFERRED_INCOME/DEDUCTION_FROM_ASSET +
  // the vesting-span law [a DEFERRED_INCOME grant carries its span, the
  // DEDUCTION election carries none — never a silently-ignored field]
  // + the conditions jsonb met/unmet tracking + the D-05
  // REQUIRES_VERIFICATION law — no grant without its cited source
  // evidence, the typed refusal zero writes; the row lands DRAFT) · GET
  // /api/v1/ifrs/grants — the register board (the
  // status/recognitionMethod/conditionStatus filters' own vocabulary
  // floors) · PATCH /api/v1/ifrs/grants/:id — the DRAFT-only metadata
  // edit (a recognized row's facts are frozen behind its posted
  // journals) · POST /api/v1/ifrs/grants/:id/recognize — THE
  // RECOGNITION ACT, BOTH METHODS through the standing posting engine
  // (the D-04 monopoly law): DEFERRED_INCOME posts the grant as the
  // deferred-income liability (DR the 0254-seeded GRANT_RECEIVABLE · CR
  // GRANT_DEFERRED_INCOME), DEDUCTION_FROM_ASSET posts the netting at
  // the asset link (DR GRANT_RECEIVABLE · CR the tenant-designated
  // ASSET account — the G-64 explicit-account-at-the-act discipline) ·
  // POST /api/v1/ifrs/grants/:id/release — THE MANUAL SCHEDULE STEP
  // (D-06: the deferred-income release ladder, one
  // computeGrantReleaseSchedule row at a time, DR
  // GRANT_DEFERRED_INCOME · CR GRANT_INCOME — the SAME journal shape
  // every row, the documented 068-engine seam that replaces the manual
  // ladder with zero journal-shape changes; INV-013 single-use per
  // `government_grant:{id}:release_{seq}`) · POST
  // /api/v1/ifrs/grants/:id/forfeit — THE BR-111 FORFEITURE FLIP (the
  // posted pattern REVERSED through the engine — the unreleased
  // deferred-credit remainder + the released-to-date income clawback
  // vs the grant receivable at the full amount; the DEDUCTION netting
  // restored; NEVER a silent status move — a grant with no posted
  // recognition refuses typed) · POST /api/v1/ifrs/grants/:id/retire —
  // the DRAFT-only close-out terminal (an UPDATE never a delete — the
  // D-03 register law; the recognized grant's undo is the forfeiture
  // reversal, never a silent retire). ALL SEVEN on the 0253-seeded
  // ifrs.grants.manage key (matrix §3.42: OWNER + ACCOUNTANT
  // templates — the tenant-plane accountant-work law) + every route of
  // the family feature-gated on ifrs.measurements (the 0253-seeded
  // closed-catalog flag). The EIGHTH route — GET
  // /api/v1/ifrs/grants/:id/schedule — THE RELEASE-SCHEDULE VIEW (the
  // 068 interface's own read plane: the schedule rows with their
  // posted/pending flags + the released/remaining totals, every flag
  // derived from the engine's own journals) rides the READ-ONLY
  // ifrs.disclosures.read key (matrix §3.42: OWNER + ACCOUNTANT + the
  // VIEWER template — the 0142 §1 viewer law; the disclosure surface,
  // never a register act) on the same family flag.
  // ROUTE_PERMISSIONS 1,828 → 1,836 (+8 — this wave's family).
  {
    method: "POST",
    path: "/api/v1/ifrs/grants",
    permission: "ifrs.grants.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/grants",
    permission: "ifrs.grants.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/ifrs/grants/:id",
    permission: "ifrs.grants.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/grants/:id/recognize",
    permission: "ifrs.grants.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/grants/:id/release",
    permission: "ifrs.grants.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/grants/:id/forfeit",
    permission: "ifrs.grants.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/grants/:id/retire",
    permission: "ifrs.grants.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/grants/:id/schedule",
    permission: "ifrs.disclosures.read",
  },
  // PHASE-066 (W-289 — T-04, dated 2026-12-18): THE ASSET-EXTENSIONS
  // REGISTER — the IFRS family's THIRD route family (the keys were
  // seeded at the W-286 foundation [0253 §1 — keys-seed-first]; this
  // wave's routes are the ifrs.held-for-sale.manage +
  // ifrs.investment-property.manage keys' first consumers): GET
  // /api/v1/ifrs/assets/held-for-sale — THE HFS BOARD (the tenant's
  // held-for-sale fleet, live + withdrawn history, each row with the
  // register carrying + the net write-down derived from the engine's
  // own journals) · POST /api/v1/ifrs/assets/:id/hfs/classify — THE
  // CLASSIFICATION ACT (the IFRS 5.7–5.8 criteria checklist gate:
  // every criterion of the closed vocabulary present AND met or the
  // typed refusal with ZERO writes; the costs-to-sell estimate + the
  // D-05 evidence law; depreciation ceases at classification, IFRS
  // 5.25) · POST /api/v1/ifrs/assets/:id/hfs/remeasure — THE LOWER-OF
  // MEASUREMENT (the evidenced FVLCTS vs the carrying: the WRITE-DOWN
  // posts through the standing engine, DR HFS_WRITE_DOWN_LOSS · CR
  // HFS_VALUATION_ADJUSTMENT [the 0255-seeded purpose pair — never the
  // category FA/ACCUM accounts, so the RC-10 register↔GL algebra stays
  // intact by construction]) · POST /api/v1/ifrs/assets/:id/hfs/reverse
  // — THE BR-112 CAPPED REVERSAL (the recovery limited to the prior
  // write-down; the above-cap recovery REFUSES typed, never a silent
  // clamp) · POST /api/v1/ifrs/assets/:id/hfs/declassify — the
  // criteria-failed act (HELD_FOR_SALE → WITHDRAWN, back to
  // held-and-used; the net write-down stays — the W-290 impairment
  // family owns the recovery). ALL FIVE on the 0253-seeded
  // ifrs.held-for-sale.manage key (matrix §3.42: OWNER + ACCOUNTANT
  // templates). The IP family: GET
  // /api/v1/ifrs/assets/investment-property — THE IP BOARD (the fleet
  // with the carrying + the last posted fair-value basis) · POST
  // /api/v1/ifrs/assets/:id/investment-property/elect — THE PER-PROPERTY
  // MODEL ELECTION (fair_value/cost, ONCE — a re-election refuses
  // typed, IAS 40.30's own extremely-rare presentation-change law) ·
  // POST /api/v1/ifrs/assets/:id/investment-property/fair-value — THE
  // FV UPDATE RIDING THE 026 REVALUATION MACHINERY (the standing
  // service's own draft + post in one act — never a second revaluation
  // path). ALL THREE on the 0253-seeded ifrs.investment-property.manage
  // key (OWNER + ACCOUNTANT). THE NINTH ROUTE — GET
  // /api/v1/ifrs/assets/investment-property/disclosure — THE IAS 40
  // DISCLOSURE DATA (the additions/transfers/rental-income pack the
  // W-295 contract renders) rides the READ-ONLY
  // ifrs.disclosures.read key (the VIEWER template too, the 0142 §1
  // viewer law). Every route of the family feature-gated on
  // ifrs.measurements (the 0253-seeded closed-catalog flag).
  // ROUTE_PERMISSIONS 1,836 → 1,845 (+9 — this wave's family).
  {
    method: "GET",
    path: "/api/v1/ifrs/assets/held-for-sale",
    permission: "ifrs.held-for-sale.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/assets/:id/hfs/classify",
    permission: "ifrs.held-for-sale.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/assets/:id/hfs/remeasure",
    permission: "ifrs.held-for-sale.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/assets/:id/hfs/reverse",
    permission: "ifrs.held-for-sale.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/assets/:id/hfs/declassify",
    permission: "ifrs.held-for-sale.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/assets/investment-property",
    permission: "ifrs.investment-property.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/assets/:id/investment-property/elect",
    permission: "ifrs.investment-property.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/assets/:id/investment-property/fair-value",
    permission: "ifrs.investment-property.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/assets/investment-property/disclosure",
    permission: "ifrs.disclosures.read",
  },
  // PHASE-066 (W-290 — T-05, dated 2026-12-19): THE CGU REGISTER + THE
  // IMPAIRMENT TEST WORKFLOW — the IAS 36 pair (the keys were seeded at
  // the W-286 foundation [0253 §1 — keys-seed-first]; this wave's
  // routes are their first consumers). THE CGU REGISTER:
  // POST /api/v1/ifrs/cgus — THE AUTHORING ACT (the row lands DRAFT
  // with created_by = the author, the D-15 approval gate's own anchor)
  // · GET /api/v1/ifrs/cgus — the register board · GET
  // /api/v1/ifrs/cgus/:id — the definition detail (the row + the
  // current membership with the per-member test carrying fold — the
  // test workflow's allocation step reads this view) · PATCH
  // /api/v1/ifrs/cgus/:id — the DRAFT-only metadata edit (an ACTIVE
  // row's definition facts are frozen behind the gate) · POST
  // /api/v1/ifrs/cgus/:id/approve — **THE D-15 APPROVAL GATE** (the
  // SoD floor: the author never approves what they authored; the
  // review pair approved_by/approved_at stamps the act; arbitrary CGU
  // splits distort impairment, the phase doc §7's own mitigation) ·
  // POST /api/v1/ifrs/cgus/:id/retire — the terminal (a definition
  // change: the approval authority's own act) · POST
  // /api/v1/ifrs/cgus/:id/allocate + POST
  // /api/v1/ifrs/cgus/:id/deallocate — **THE APPEND-ONLY ALLOCATION
  // LEDGER's acts** (a membership change IS a definition change: the
  // approve authority + the REQUIRED documented rationale; the window
  // model appends — the prior window closes exactly once, the
  // identity facts never rewritten) · GET /api/v1/ifrs/cgus/:id/
  // allocations — the movement-history walk (the D-15 audit trail).
  // THE TEST WORKFLOW: POST /api/v1/ifrs/impairment-tests — THE
  // WORKSHEET ACT (the complete IAS 36.12 indicator checklist + the
  // target + the evidenced recoverable legs → the DRAFT row; NO
  // posting — the D-05 worksheet mode) · GET
  // /api/v1/ifrs/impairment-tests + /:id — the test board + the row ·
  // POST /api/v1/ifrs/impairment-tests/:id/post — **THE COMPLETION
  // ACT** (the SoD floor + the loss posting through the engine (the
  // G-81 shape: DR IMPAIRMENT_LOSS · CR ACCUMULATED_IMPAIRMENT) + the
  // COMPLETED fact row in ONE transaction — zero partial writes; the
  // unmapped purposes are the engine's own typed refusal) · POST
  // /api/v1/ifrs/impairment-tests/:id/reverse — **THE BR-109 CAPPED
  // REVERSAL** (the fresh re-measurement against the prior posted
  // test; the G-82 shape; the above-cap recovery refuses typed, never
  // a silent clamp). THE KEY SPLIT (the work order's own letter):
  // the AUTHORING family rides ifrs.impairment.manage (matrix §3.42:
  // OWNER + ACCOUNTANT — the tenant-plane accountant-work law); the
  // APPROVAL/COMPLETION family — every CGU definition change + every
  // measurement posting — rides ifrs.impairment.approve (matrix
  // §3.42: OWNER ONLY, the D-10 SoD split: the approver ≠ the author
  // class); every route of the family feature-gated on
  // ifrs.measurements (the 0253-seeded closed-catalog flag — business
  // + enterprise).
  // ROUTE_PERMISSIONS 1,845 → 1,859 (+14 — this wave's two families).
  {
    method: "POST",
    path: "/api/v1/ifrs/cgus",
    permission: "ifrs.impairment.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/cgus",
    permission: "ifrs.impairment.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/cgus/:id",
    permission: "ifrs.impairment.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/ifrs/cgus/:id",
    permission: "ifrs.impairment.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/cgus/:id/approve",
    permission: "ifrs.impairment.approve",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/cgus/:id/retire",
    permission: "ifrs.impairment.approve",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/cgus/:id/allocate",
    permission: "ifrs.impairment.approve",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/cgus/:id/deallocate",
    permission: "ifrs.impairment.approve",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/cgus/:id/allocations",
    permission: "ifrs.impairment.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/impairment-tests",
    permission: "ifrs.impairment.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/impairment-tests",
    permission: "ifrs.impairment.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/impairment-tests/:id",
    permission: "ifrs.impairment.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/impairment-tests/:id/post",
    permission: "ifrs.impairment.approve",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/impairment-tests/:id/reverse",
    permission: "ifrs.impairment.approve",
  },
  // PHASE-066 (W-291 — T-06, dated 2026-12-19): THE GOODWILL REGISTER —
  // the IFRS 3 measurement side (the keys were seeded at the W-286
  // foundation [0253 §1 — keys-seed-first]; this wave's routes are
  // their first consumers). THE REGISTER: POST /api/v1/ifrs/goodwill —
  // THE AUTHORING ACT (the tenant's own recorded row — the 067 landing
  // zone; the row lands DRAFT with its FIRST allocation window OPEN,
  // the REQUIRED documented rationale on the initial membership; an
  // input carrying the accumulated-impairment figure REFUSES typed —
  // the read-only fold moves only through the W-290 postings, never a
  // fabricated opening balance) · GET /api/v1/ifrs/goodwill — the
  // register board (the D-07 empty-capable register: an empty list is
  // the honest no-balances state) · GET /api/v1/ifrs/goodwill/:id ·
  // PATCH /api/v1/ifrs/goodwill/:id — the DRAFT-only metadata edit ·
  // POST /api/v1/ifrs/goodwill/:id/activate — the DRAFT → ACTIVE move
  // (the row enters the tested population). THE ANNUAL-TEST
  // SCHEDULING: POST /api/v1/ifrs/goodwill/:id/annual-test/schedule —
  // **THE SCHEDULING ACT** (the tenant sets the cadence — the due date
  // is never a default; NULL is the honest unscheduled record) · GET
  // /api/v1/ifrs/goodwill/annual-test/due — the due-date register view
  // · POST /api/v1/ifrs/goodwill/annual-test/run — **THE HONEST
  // NO-BALANCES SWEEP** (D-07's own proof: the annual test over zero
  // goodwill COMPLETES with the explicit EMPTY result — never a
  // fabricated balance, never a fabricated measurement; the sweep
  // posts NOTHING, the DUE rows surface for the tenant's own W-290
  // worksheet acts) · GET /api/v1/ifrs/goodwill/reconciliation — the
  // read-only tie check with the W-290 machinery (the register's
  // accumulated impairment vs the engine's posted impairment journals
  // on goodwill sources — a divergence surfaces, never auto-repaired).
  // THE D-15 MEMBERSHIP FAMILY (a membership change IS a definition
  // change, the W-290 pattern verbatim): POST
  // /api/v1/ifrs/goodwill/:id/allocate — the reallocation act (the
  // approve authority + the REQUIRED rationale; the window model
  // appends — the prior window closes exactly once, the identity facts
  // never rewritten) · POST /api/v1/ifrs/goodwill/:id/retire — the
  // terminal (the approve authority — the balance leaves the tested
  // population) · GET /api/v1/ifrs/goodwill/:id/allocations — the
  // movement-history walk (the D-15 audit trail). THE KEY SPLIT (the
  // work order's own letter): the register + the scheduling family
  // rides ifrs.goodwill.manage (matrix §3.42: OWNER + ACCOUNTANT — the
  // D-10 tenant-plane accountant-work law); the membership family —
  // the reallocation + the retirement, every tested-population change
  // — rides ifrs.impairment.approve (matrix §3.42: OWNER ONLY, the
  // D-15 membership-change law); every route of the family
  // feature-gated on ifrs.measurements (the 0253-seeded closed-catalog
  // flag — business + enterprise).
  // ROUTE_PERMISSIONS 1,859 → 1,871 (+12 — this wave's family).
  {
    method: "POST",
    path: "/api/v1/ifrs/goodwill",
    permission: "ifrs.goodwill.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/goodwill",
    permission: "ifrs.goodwill.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/goodwill/annual-test/due",
    permission: "ifrs.goodwill.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/goodwill/annual-test/run",
    permission: "ifrs.goodwill.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/goodwill/reconciliation",
    permission: "ifrs.goodwill.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/goodwill/:id",
    permission: "ifrs.goodwill.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/ifrs/goodwill/:id",
    permission: "ifrs.goodwill.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/goodwill/:id/activate",
    permission: "ifrs.goodwill.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/goodwill/:id/retire",
    permission: "ifrs.impairment.approve",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/goodwill/:id/allocate",
    permission: "ifrs.impairment.approve",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/goodwill/:id/annual-test/schedule",
    permission: "ifrs.goodwill.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/goodwill/:id/allocations",
    permission: "ifrs.goodwill.manage",
  },
  // PHASE-066 (W-292 — T-07, dated 2026-12-19): THE PROVISIONS +
  // CONTINGENCIES REGISTER — the IAS 37 pair (the keys were seeded at
  // the W-286 foundation [0253 §1 — keys-seed-first]; this wave's
  // routes are their first consumers). THE PROVISIONS REGISTER:
  // POST /api/v1/ifrs/provisions — THE AUTHORING ACT (the closed IAS
  // 37 taxonomy + the documented measurement basis + the recognition
  // trio + the D-05 evidence law + the D-14 warranty link; the row
  // lands DRAFT with ZERO journals behind it) · GET
  // /api/v1/ifrs/provisions — the register board · GET
  // /api/v1/ifrs/provisions/:id · PATCH /api/v1/ifrs/provisions/:id —
  // the DRAFT-only metadata edit (the trio may be COMPLETED here so
  // the BR-110 gate opens at the recognition act) · POST
  // /api/v1/ifrs/provisions/:id/recognize — **THE BR-110
  // PRESENT-OBLIGATION CHECKLIST GATE** (the act REFUSES typed unless
  // the [present obligation / probable outflow / reliable estimate]
  // trio is complete — zero journals, the row stays DRAFT; the green
  // act posts the ADDITION through the engine + lands the first
  // append-only movement fact + flips DRAFT → ACTIVE in ONE ambient
  // transaction) · POST /api/v1/ifrs/provisions/:id/movements —
  // **THE D-03 APPEND-ONLY MOVEMENT ACT** (ADDITION/USE/RELEASE/
  // REVERSAL — every movement posts through the engine, corrections
  // are reversing movements never edits, the balance floor never
  // below zero) · POST /api/v1/ifrs/provisions/:id/release — **THE
  // D-06 MANUAL SCHEDULE STEP** (computeProvisionReleaseSchedule's
  // straight-line rows, ONE row at a time through the SAME journal
  // shape — the documented 068-engine seam) · POST
  // /api/v1/ifrs/provisions/:id/complete — **THE HONEST COMPLETION
  // TERMINAL** (the folded balance EXACTLY zero, never a silent
  // truncation; the terminal posts NOTHING itself) · POST
  // /api/v1/ifrs/provisions/:id/retire — the DRAFT-only close-out
  // terminal (a never-recognized provision leaves ZERO journals
  // behind). THE DISCLOSURE-READ PLANES (the VIEWER template too —
  // the 0142 §1 viewer law): GET /api/v1/ifrs/provisions/:id/
  // movements — the movement ledger walk + the folded balance · GET
  // /api/v1/ifrs/provisions/:id/schedule?releaseMonths= — the D-06
  // schedule view (the posted/pending rows + the released/remaining
  // totals, every posted flag derived from the engine's own journals)
  // · GET /api/v1/ifrs/provisions/warranty-view — **THE D-14 WARRANTY
  // DERIVATION** (the 039 warranty rows surfaced as the register's
  // WARRANTY-type read model — derived, NEVER re-posted, the
  // read-only tie check). THE CONTINGENCIES REGISTER (the
  // disclosure-only family — possible obligations WITHOUT
  // recognition): POST /api/v1/ifrs/contingencies — the authoring act
  // (nature + the possible-outflow ladder + the nullable amount
  // estimate + the D-05 evidence citation) · PATCH
  // /api/v1/ifrs/contingencies/:id — the DRAFT-only metadata edit ·
  // POST /api/v1/ifrs/contingencies/:id/activate — the
  // disclosure-activation move · POST /api/v1/ifrs/contingencies/:id/
  // resolve — the RESOLVED terminal · POST /api/v1/ifrs/
  // contingencies/:id/retire — the DRAFT-only close-out terminal (NO
  // journal ever rides this register — disclosure-only by
  // construction). THE KEY SPLIT (the work order's own letter): the
  // register family (the provisions write plane + the contingencies
  // write family) rides ifrs.provisions.manage (matrix §3.42: OWNER +
  // ACCOUNTANT — the D-10 tenant-plane accountant-work law); the
  // disclosure-read planes (the movements walk, the schedule view, the
  // warranty derivation, the contingencies board + row) ride
  // ifrs.disclosures.read (matrix §3.42: VIEWER too); every route of
  // the family feature-gated on ifrs.measurements (the 0253-seeded
  // closed-catalog flag — business + enterprise).
  // ROUTE_PERMISSIONS 1,871 → 1,890 (+19 — this wave's family).
  {
    method: "POST",
    path: "/api/v1/ifrs/provisions",
    permission: "ifrs.provisions.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/provisions",
    permission: "ifrs.provisions.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/provisions/warranty-view",
    permission: "ifrs.disclosures.read",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/provisions/:id",
    permission: "ifrs.provisions.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/ifrs/provisions/:id",
    permission: "ifrs.provisions.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/provisions/:id/recognize",
    permission: "ifrs.provisions.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/provisions/:id/movements",
    permission: "ifrs.provisions.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/provisions/:id/release",
    permission: "ifrs.provisions.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/provisions/:id/complete",
    permission: "ifrs.provisions.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/provisions/:id/retire",
    permission: "ifrs.provisions.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/provisions/:id/movements",
    permission: "ifrs.disclosures.read",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/provisions/:id/schedule",
    permission: "ifrs.disclosures.read",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/contingencies",
    permission: "ifrs.provisions.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/contingencies",
    permission: "ifrs.disclosures.read",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/contingencies/:id",
    permission: "ifrs.disclosures.read",
  },
  {
    method: "PATCH",
    path: "/api/v1/ifrs/contingencies/:id",
    permission: "ifrs.provisions.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/contingencies/:id/activate",
    permission: "ifrs.provisions.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/contingencies/:id/resolve",
    permission: "ifrs.provisions.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/contingencies/:id/retire",
    permission: "ifrs.provisions.manage",
  },
  // PHASE-066 (W-293 — T-08, dated 2026-12-19): THE GOING-CONCERN
  // ASSESSMENT REGISTER — the IAS 1 family (the keys were seeded at
  // the W-286 foundation [0253 §1 — keys-seed-first]; this wave's
  // routes are their first consumers). THE ASSESSMENT REGISTER: POST
  // /api/v1/ifrs/going-concern/assessments — **THE AUTHORING ACT**
  // (the closed IAS 1 indicator vocabulary's checklist + the
  // management evaluation record + the typed evidence attachments
  // [**THE D-16 CASH-FLOW-FORECAST LINK — a CASH_FLOW_FORECAST source
  // MUST resolve on the PHASE-053 register, the typed reference
  // validated to exist**] + **THE D-16 RISK-REGISTER LINKAGE** [the
  // assessment-level link + every per-indicator citation MUST resolve
  // on the PHASE-058 risk register] + the conclusion ladder +
  // **THE MATERIAL-UNCERTAINTY DRAFT LAW** [a MATERIAL_UNCERTAINTY
  // conclusion carries its bilingual disclosure draft — 0251's
  // disclosure-shape CHECK the final belt]; the fiscal-period link
  // MUST resolve on the tenant's own calendar; ONE assessment per
  // period — the management evaluation is the period's own single
  // record; the row lands DRAFT — ZERO journals exist on this
  // register ever: the conclusion is a disclosure input, never a
  // posting) · GET /api/v1/ifrs/going-concern/assessments — the
  // register board · GET /api/v1/ifrs/going-concern/assessments/:id —
  // the assessment row · PATCH
  // /api/v1/ifrs/going-concern/assessments/:id — the DRAFT-plane
  // template edit (the checklist may be completed here so the
  // completion gate opens) · POST
  // /api/v1/ifrs/going-concern/assessments/:id/complete — **THE
  // COMPLETION GATE** (every indicator of the closed vocabulary
  // recorded present/absent + the management evaluation present + the
  // evidence law at the act's own moment + the material-uncertainty
  // draft law; the act posts NOTHING) · POST
  // /api/v1/ifrs/going-concern/assessments/:id/retire — the
  // DRAFT-only close-out terminal (an UPDATE never a delete). THE
  // DISCLOSURE-READ PLANES (the VIEWER template too — the 0142 §1
  // viewer law): GET
  // /api/v1/ifrs/going-concern/assessments/:id/disclosure — **THE
  // D-16 DRAFTING SURFACE** (the conclusion + the bilingual
  // disclosure draft + the fired indicator codes + the evidence
  // citations + the risk citations — the W-295 disclosure contract's
  // own feed; authored content, never an auto-generated number) ·
  // GET /api/v1/ifrs/going-concern/period/:periodId — **THE CLOSE
  // BOARD PROBE** (the period's own assessment + its derived state —
  // 0251's own index comment: the period-close checklist's own
  // surface, the W-293 close-integration read; a READ, never a gate
  // by construction — the checklist item's verify-or-waive path is
  // the actor's own act). THE KEY SPLIT: the assessment family rides
  // ifrs.going-concern.manage (matrix §3.42: OWNER + ACCOUNTANT —
  // the D-10 tenant-plane accountant-work law); the disclosure-read
  // planes (the drafting surface + the close board probe) ride
  // ifrs.disclosures.read (matrix §3.42: VIEWER too); every route of
  // the family feature-gated on ifrs.measurements (the 0253-seeded
  // closed-catalog flag — business + enterprise).
  // ROUTE_PERMISSIONS 1,890 → 1,898 (+8 — this wave's family).
  {
    method: "POST",
    path: "/api/v1/ifrs/going-concern/assessments",
    permission: "ifrs.going-concern.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/going-concern/assessments",
    permission: "ifrs.going-concern.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/going-concern/assessments/:id",
    permission: "ifrs.going-concern.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/ifrs/going-concern/assessments/:id",
    permission: "ifrs.going-concern.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/going-concern/assessments/:id/complete",
    permission: "ifrs.going-concern.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/going-concern/assessments/:id/retire",
    permission: "ifrs.going-concern.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/going-concern/assessments/:id/disclosure",
    permission: "ifrs.disclosures.read",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/going-concern/period/:periodId",
    permission: "ifrs.disclosures.read",
  },
  // PHASE-066 (W-294 — T-13, dated 2026-12-19): THE ECL ENGINE — the
  // IFRS 9 family (the plan-own wave, D-00's own disclosure; the keys
  // were seeded at the W-286 foundation [0253 §1 — keys-seed-first];
  // this wave's routes are ifrs.ecl.manage's FIRST consumers). THE
  // EVIDENCED-RATE REGISTER: POST /api/v1/ifrs/ecl/rates — **THE
  // AUTHORING ACT** (the closed ar.aging bucket vocabulary VERBATIM
  // [the D-13 DATA-SLOT law — never a second aging derivation] × the
  // loss-rate band 0..100 at six decimals × **THE D-05/BR-113
  // EVIDENCE LAW** [no rate without its cited source — the typed
  // refusal, zero writes] × the effective window [a revised rate is
  // a NEW effective date, never an overwrite]) · GET
  // /api/v1/ifrs/ecl/rates — the register board · GET
  // /api/v1/ifrs/ecl/rates/:id — the evidenced-rate row · PATCH
  // /api/v1/ifrs/ecl/rates/:id — the register's own edit act (the
  // D-05 evidence law re-fires at the edit's own moment; the
  // effective window never edits — a revised window is a NEW row).
  // THE WORKSHEET + THE RUN LEDGER: GET /api/v1/ifrs/ecl/preview —
  // **THE BR-113 WORKSHEET READ** (the SQL-side aging fold × the
  // effective evidenced rates → the per-bucket allowances + the
  // standing allowance + the projected delta + the missing-evidence
  // list; a READ, zero journals, zero rows) · POST /api/v1/ifrs/ecl/
  // runs — **THE RUN ACT (the engine)** (the ar.aging feed [D-13]
  // × the evidenced rates → the AR ECL allowance; **ONE journal per
  // run** through the standing engine — the charge OR the release vs
  // the standing allowance, never both [the G-84 shape]; **the
  // BR-113 refusal**: a bucket carrying exposure without its
  // evidenced rate refuses typed with ZERO journals; the zero-delta
  // no-op refuses typed — a zero journal never posts) · GET
  // /api/v1/ifrs/ecl/runs — the run board (the append-only ledger's
  // own listing) · GET /api/v1/ifrs/ecl/runs/:id — the run row (with
  // the matrix snapshot — the evidenced rate matrix as consumed at
  // run time, every rate's citation riding the snapshot). THE
  // PROVISIONS-FAMILY MOVEMENT SCHEDULE FEED: GET
  // /api/v1/ifrs/ecl/movements — **THE §2.10 DISCLOSURE LINKAGE**
  // (the ECL charge/release lines with the engine's own journal
  // entry nos — the W-295 ifrs.provision-movements contract's own
  // feed; never a second provisions ledger, never a re-post). Every
  // route rides the family flag ifrs.measurements (the 0253-seeded
  // closed-catalog flag — business + enterprise) + ifrs.ecl.manage
  // (matrix §3.42: OWNER + ACCOUNTANT — the D-10 tenant-plane
  // accountant-work law).
  // ROUTE_PERMISSIONS 1,898 → 1,907 (+9 — this wave's family).
  {
    method: "POST",
    path: "/api/v1/ifrs/ecl/rates",
    permission: "ifrs.ecl.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/ecl/rates",
    permission: "ifrs.ecl.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/ecl/rates/:id",
    permission: "ifrs.ecl.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/ifrs/ecl/rates/:id",
    permission: "ifrs.ecl.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/ecl/preview",
    permission: "ifrs.ecl.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/ecl/runs",
    permission: "ifrs.ecl.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/ecl/runs",
    permission: "ifrs.ecl.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/ecl/runs/:id",
    permission: "ifrs.ecl.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/ecl/movements",
    permission: "ifrs.ecl.manage",
  },

  // PHASE-067 (W-303 — T-02, CR-43, dated 2026-12-19): THE IFRS 3
  // COMBINATION FAMILY — the family's first 067 routes (the 0265-seeded
  // keys' first consumers, keys-seed-first): POST
  // /api/v1/ifrs/combinations — THE AUTHORING ACT (the IFRS 3 header:
  // the acquirer + the acquiree group entities, the acquisition date,
  // the consideration breakdown cash + equity + other + the
  // contingent-consideration fields per the IFRS 3.32 liability/equity
  // class; the D-05 source-evidence law; the row lands DRAFT with
  // created_by = the author — the SoD anchor) · GET
  // /api/v1/ifrs/combinations — the register board (the console
  // listing + the approval watch list, the status filter's own
  // vocabulary floor) · GET /api/v1/ifrs/combinations/:id — the
  // combination row · PATCH /api/v1/ifrs/combinations/:id — the
  // DRAFT-only header edit (an approved row's facts are frozen) ·
  // POST /api/v1/ifrs/combinations/:id/approve — **THE SoD APPROVAL
  // ACT on the OWNER-ONLY ifrs.combinations.approve key** (the D-12
  // SoD split: the approver ≠ the author — arbitrary allocations
  // distort goodwill; the author's own act is the typed rejection
  // with ZERO residue, the row stays DRAFT) · POST
  // /api/v1/ifrs/combinations/:id/retire — the terminal (DRAFT/
  // APPROVED → RETIRED, an UPDATE never a delete — the D-03 register
  // law) · POST /api/v1/ifrs/combinations/:id/allocations — **THE PPA
  // WORKSHEET LINE** (the identifiable asset/liability at fair value
  // with its NOT-NULL source evidence — the D-05 worksheet law at the
  // line plane; lines append while DRAFT or APPROVED, the IFRS 3
  // measurement-period posture) · POST
  // /api/v1/ifrs/combinations/:id/allocations/:lineId/reverse — THE
  // CORRECTION MODEL (a REVERSAL row referencing the negated line —
  // never an edit, never a delete; one reversal per line) · GET
  // /api/v1/ifrs/combinations/:id/worksheet — THE WORKSHEET READ (the
  // lines + the citations + the net-identifiable-assets fold + the
  // consideration total + the REQUIRES_VERIFICATION posture — the
  // W-304 posting engine's own feed). Every route rides the
  // 0265-seeded family flag ifrs.ownership (the ownership family's
  // closed-catalog flag — ENTERPRISE only, consumed never
  // re-registered) + the 0265-seeded keys (matrix §3.43: the
  // authoring family on ifrs.combinations.manage [OWNER + ACCOUNTANT
  // — the D-12 tenant-plane accountant-work law]; the approval act on
  // ifrs.combinations.approve [OWNER ONLY — the SoD split]).
  // ROUTE_PERMISSIONS 1,907 → 1,916 (+9 — this wave's family).
  {
    method: "POST",
    path: "/api/v1/ifrs/combinations",
    permission: "ifrs.combinations.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/combinations",
    permission: "ifrs.combinations.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/combinations/:id",
    permission: "ifrs.combinations.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/ifrs/combinations/:id",
    permission: "ifrs.combinations.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/combinations/:id/approve",
    permission: "ifrs.combinations.approve",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/combinations/:id/retire",
    permission: "ifrs.combinations.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/combinations/:id/allocations",
    permission: "ifrs.combinations.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/combinations/:id/allocations/:lineId/reverse",
    permission: "ifrs.combinations.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/combinations/:id/worksheet",
    permission: "ifrs.combinations.manage",
  },
  // PHASE-067 (W-304 — T-03, CR-43, dated 2026-12-20): **THE COMBINATION
  // POSTING ENGINE ACT** — POST /api/v1/ifrs/combinations/:id/post (the
  // APPROVED → COMPLETED flip: ONE acquisition journal through the
  // standing engine [the G-85 shape — the consideration vs the net
  // identifiable assets → the goodwill into the 066 goodwill_records
  // register, D-07 / the bargain-purchase gain P&L line; the PARTIAL arm
  // respects the header's NCI %] + the acquisition-time consolidation
  // entry into the 034 machinery's own elimination register [D-10
  // additive, INV-026 respected — a DRAFT INVESTMENT_EQUITY document
  // the machinery's own flow takes] + **THE BR-114 COMPLETENESS
  // REFUSAL** [PPA_ALLOCATION_INCOMPLETE, typed, ZERO residue over an
  // incomplete allocation] + the idempotence law [a COMPLETED
  // combination never re-posts — the typed refusal naming the standing
  // journal link]). On the 0265-seeded ifrs.combinations.manage key
  // (matrix §3.43 — OWNER + ACCOUNTANT, the D-12 tenant-plane
  // accountant-work law: the SoD approval floor already separated the
  // author from the approver at the W-303 approval act) + the family
  // flag ifrs.ownership. ROUTE_PERMISSIONS 1,916 → 1,917 (+1 — this
  // wave's route; the NINE standing pin sites re-anchored in the SAME
  // increment).
  {
    method: "POST",
    path: "/api/v1/ifrs/combinations/:id/post",
    permission: "ifrs.combinations.manage",
  },
  // PHASE-067 (W-305 — T-04, CR-43, dated 2026-12-20): **THE CONTINGENT
  // CONSIDERATION FAMILY** — the 0260 §1 contingent fields' own writer
  // wave (the ecl.controller console-plane path precedent — the
  // family's own path, never a literal route under the combinations
  // controller's :id plane): GET /api/v1/ifrs/contingent-consideration
  // — **THE REGISTER BOARD** (every contingent consideration on the
  // tenant's own combinations: the initial recognition at the
  // acquisition-date fair value with its cited evidence [D-05] + the
  // IFRS 3.32 liability/equity class + the carrying fold + the runs
  // count + the REQUIRES_VERIFICATION posture — the PPA worksheet's own
  // pattern) · GET /api/v1/ifrs/contingent-consideration/:combinationId
  // — **THE INSTRUMENT READ** (the single row + the remeasurement runs
  // ledger over the engine's OWN journals) · POST
  // /api/v1/ifrs/contingent-consideration/:combinationId/remeasure —
  // **THE REMEASUREMENT ACT** (the liability-class instrument remeasured
  // to its new fair value with the movement through P&L via the STANDING
  // engine — ONE journal per run, the source key
  // contingent_consideration:{id}:remeasure_{seq}; **THE IFRS 3.32
  // LAW**: an equity-classified instrument NEVER remeasures — the typed
  // ContingentConsiderationEquityClassError with ZERO residue; the D-05
  // evidence law + the no-op refusal at the service floor). On the
  // 0265-seeded ifrs.combinations.manage key (matrix §3.43 — OWNER +
  // ACCOUNTANT, the D-12 tenant-plane accountant-work law: the act
  // adjusts a POSTED combination's leg — the accountant's own periodic
  // act) + the family flag ifrs.ownership. ROUTE_PERMISSIONS 1,917 →
  // 1,920 (+3 — this wave's family; the standing pin sites re-anchored
  // in the SAME increment).
  {
    method: "GET",
    path: "/api/v1/ifrs/contingent-consideration",
    permission: "ifrs.combinations.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/contingent-consideration/:combinationId",
    permission: "ifrs.combinations.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/contingent-consideration/:combinationId/remeasure",
    permission: "ifrs.combinations.manage",
  },
  // PHASE-067 (W-306 — T-05, CR-43, dated 2026-12-20): **THE SBP
  // PLANS/GRANTS FAMILY** — the 0261 pair's own writer wave (the
  // grants.controller register + ladder precedent): POST
  // /api/v1/ifrs/sbp/plans — **THE PLAN AUTHORING ACT** (the settlement
  // class [EQUITY_SETTLED freezes the grant-date fair value, IFRS
  // 2.13; CASH_SETTLED remeasures through the engine] + the vesting
  // period + the conditions ladder; lands DRAFT) · GET /api/v1/ifrs/sbp/
  // plans + GET /api/v1/ifrs/sbp/plans/:id — the plans board + the
  // plan read (the grant counts) · POST /api/v1/ifrs/sbp/plans/:id/
  // activate + /retire — the register ladder (the in-flight floor: a
  // plan never strands live grants) · POST /api/v1/ifrs/sbp/grants —
  // **THE GRANT ISSUANCE ACT** (**THE D-05 MODEL-INPUTS LAW**: the
  // grant-date fair value from sourced model inputs, never a
  // fabricated price) · GET /api/v1/ifrs/sbp/grants — the grants
  // board (the posted-slice progress fold over the engine's OWN
  // journals) · GET /api/v1/ifrs/sbp/grants/:id/schedule — **THE
  // SCHEDULE VIEW** (the D-06 contract's own rows + the conditions
  // tracking + the cash-settled liability fold) · POST
  // /api/v1/ifrs/sbp/grants/:id/recognize — **THE D-06
  // MANUAL-FALLBACK VESTING LADDER STEP** (**THE G-86 LINE SHAPE**: DR
  // SBP_EXPENSE / CR SBP_EQUITY_RESERVE [equity-settled] · CR
  // SBP_LIABILITY [cash-settled]; the single-use recognize_{seq} key;
  // the 068 engine drives the SAME rows through the SAME seam — the
  // same journals both paths) · POST /api/v1/ifrs/sbp/grants/:id/
  // conditions/met — the vesting-condition tracking (append-only) ·
  // POST /api/v1/ifrs/sbp/grants/:id/vest — **THE VESTING ACT** (the
  // ACTIVE → VESTED terminal: the complete schedule + every condition
  // met) · POST /api/v1/ifrs/sbp/grants/:id/forfeit — **THE FORFEITURE
  // ACT** (the reversal of the remaining schedule — the unvested
  // posted slices reverse through the engine, the VESTED slices NEVER
  // reverse, zero residue) · POST /api/v1/ifrs/sbp/grants/:id/
  // remeasure — **THE CASH-SETTLED REMEASUREMENT ACT** (the liability
  // through P&L, the remeasure_{seq} ladder; **THE IFRS 2.13 LAW** —
  // the equity-settled class NEVER remeasured after the grant date,
  // the typed refusal with ZERO residue) · POST /api/v1/ifrs/sbp/
  // grants/:id/retire — the DRAFT-only close-out. On the 0265-seeded
  // ifrs.sbp.manage key (matrix §3.43 — OWNER + ACCOUNTANT, the D-12
  // tenant-plane accountant-work law; the SBP family carries NO SoD
  // approval floor — the fair-value discipline is the D-05 evidence
  // law at the issuance and remeasurement planes) + the family flag
  // ifrs.ownership. ROUTE_PERMISSIONS 1,920 → 1,934 (+14 — this wave's
  // family; the standing pin sites re-anchored in the SAME increment).
  {
    method: "POST",
    path: "/api/v1/ifrs/sbp/plans",
    permission: "ifrs.sbp.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/sbp/plans",
    permission: "ifrs.sbp.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/sbp/plans/:id",
    permission: "ifrs.sbp.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/sbp/plans/:id/activate",
    permission: "ifrs.sbp.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/sbp/plans/:id/retire",
    permission: "ifrs.sbp.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/sbp/grants",
    permission: "ifrs.sbp.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/sbp/grants",
    permission: "ifrs.sbp.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/sbp/grants/:id/schedule",
    permission: "ifrs.sbp.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/sbp/grants/:id/recognize",
    permission: "ifrs.sbp.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/sbp/grants/:id/conditions/met",
    permission: "ifrs.sbp.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/sbp/grants/:id/vest",
    permission: "ifrs.sbp.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/sbp/grants/:id/forfeit",
    permission: "ifrs.sbp.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/sbp/grants/:id/remeasure",
    permission: "ifrs.sbp.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/sbp/grants/:id/retire",
    permission: "ifrs.sbp.manage",
  },
  // PHASE-067 (W-307 — T-06, CR-43, dated 2026-12-20): **THE DB-PLANS
  // FAMILY** — the 0262 trio's own writer wave (the sbp.controller
  // register + ladder precedent): POST /api/v1/ifrs/db-plans/plans —
  // **THE PLAN AUTHORING ACT** (the benefit formula per plan — the
  // register computes, it never advises; the presentation currency;
  // lands DRAFT) · GET /api/v1/ifrs/db-plans/plans +
  // GET /api/v1/ifrs/db-plans/plans/:id — the plans board + the plan
  // read (the run counts) · POST /api/v1/ifrs/db-plans/plans/:id/
  // activate + /close + /retire — the register's wind-down ladder
  // (DRAFT → ACTIVE → CLOSED → RETIRED, the terminals are UPDATEs never
  // deletes; the valuation runs compute only on the ACTIVE register) ·
  // POST /api/v1/ifrs/db-plans/plans/:id/runs — **THE VALUATION RUN ACT**
  // (**THE NET-DB-LIABILITY COMPUTATION + THE G-87 SHAPE**: the service
  // cost + the net interest → P&L [ONE journal per run on the
  // single-use run_{seq} ladder — DR the service/interest expense legs /
  // CR the DB liability]; **the remeasurements → THE EQUITY RESERVE,
  // NEVER P&L** [the OCI-style reserve account, the IAS 19 law, on the
  // remeasure_{seq} ladder]; the append-only run row with the frozen
  // assumptions snapshot; the D-05 evidence law — every run cites its
  // actuarial valuation report) · GET /api/v1/ifrs/db-plans/plans/:id/
  // position — **THE POSITION VIEW** (the net-DB-liability fold over the
  // engine's OWN journals + **THE READ-ONLY PAYROLL EOS RECONCILIATION**
  // — D-16: the 029/046 feed, never a duplication). On the 0265-seeded
  // ifrs.db-plans.manage key (matrix §3.43 — OWNER + ACCOUNTANT, the
  // D-12 tenant-plane accountant-work law; the family carries NO SoD
  // approval floor — the valuation discipline is the D-05 evidence law
  // at the run plane) + the family flag ifrs.ownership. ROUTE_PERMISSIONS
  // 1,934 → 1,942 (+8 — this wave's family; the standing pin sites
  // re-anchored in the SAME increment).
  {
    method: "POST",
    path: "/api/v1/ifrs/db-plans/plans",
    permission: "ifrs.db-plans.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/db-plans/plans",
    permission: "ifrs.db-plans.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/db-plans/plans/:id",
    permission: "ifrs.db-plans.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/db-plans/plans/:id/activate",
    permission: "ifrs.db-plans.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/db-plans/plans/:id/close",
    permission: "ifrs.db-plans.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/db-plans/plans/:id/retire",
    permission: "ifrs.db-plans.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/db-plans/plans/:id/runs",
    permission: "ifrs.db-plans.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/db-plans/plans/:id/position",
    permission: "ifrs.db-plans.manage",
  },
  // PHASE-067 (W-308 — T-07, CR-43, dated 2026-12-20): **THE
  // ACTUARIAL-ASSUMPTIONS FAMILY** — the 0262 trio's own writer wave over
  // the assumption register + the run-history board (the db-plans
  // controller's own register + ladder precedent): POST /api/v1/ifrs/
  // actuarial/plans/:planId/assumptions — **THE AUTHORING ACT** (the
  // discount rate · the salary growth · the mortality-table citation ·
  // the turnover — every rate SOURCED, D-05; lands DRAFT) · GET
  // /api/v1/ifrs/actuarial/plans/:planId/assumptions + /assumptions/active
  // — **THE VERSION-WALK BOARD** (the plan's assumption history,
  // time-ordered — the superseded versions stay visible with their
  // RETIRED terminals, never deleted) + the ACTIVE version read · POST
  // /api/v1/ifrs/actuarial/assumptions/:id/activate — **THE ONE-ACTIVE
  // SUPERSEDE ACT** (the currently-ACTIVE version RETIRES as an UPDATE,
  // never a delete, and the DRAFT activates on the same ambient
  // transaction — ONE active version per plan, the 0262 §2 partial
  // unique index the law's own final belt; a superseding version
  // carries a strictly later effective_from) · POST /api/v1/ifrs/
  // actuarial/assumptions/:id/retire — the RETIRED terminal (an UPDATE,
  // never a delete) · GET /api/v1/ifrs/actuarial/plans/:planId/runs —
  // **THE APPEND-ONLY RUN-HISTORY BOARD** (D-03 — a run row is a fact,
  // re-runs are NEW rows; the frozen snapshot + the persisted
  // ±sensitivity disclosure on every row; the board NEVER writes) · GET
  // /api/v1/ifrs/actuarial/runs/:runId — the single run read (the
  // persisted ±sensitivity disclosure's own source). On the
  // 0265-seeded ifrs.actuarial.manage key (matrix §3.43 — OWNER +
  // ACCOUNTANT, the D-12 tenant-plane accountant-work law; the matrix
  // binds the versioned register + the append-only run history + the
  // ±sensitivity disclosure to this key) + the family flag ifrs.ownership.
  // The ±sensitivity WRITE itself rides the W-307 valuation run act's own
  // route (POST /api/v1/ifrs/db-plans/plans/:id/runs — its input gains the
  // optional actuary's ±shift block; the disclosure computed via the W-307
  // computation surface + persisted with the run row at the fact's own
  // birth). ROUTE_PERMISSIONS 1,942 → 1,949 (+7 — this wave's family; the
  // standing pin sites re-anchored in the SAME increment).
  {
    method: "POST",
    path: "/api/v1/ifrs/actuarial/plans/:planId/assumptions",
    permission: "ifrs.actuarial.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/actuarial/plans/:planId/assumptions",
    permission: "ifrs.actuarial.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/actuarial/plans/:planId/assumptions/active",
    permission: "ifrs.actuarial.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/actuarial/assumptions/:id/activate",
    permission: "ifrs.actuarial.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/actuarial/assumptions/:id/retire",
    permission: "ifrs.actuarial.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/actuarial/plans/:planId/runs",
    permission: "ifrs.actuarial.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/actuarial/runs/:runId",
    permission: "ifrs.actuarial.manage",
  },
  // PHASE-067 (W-309 — T-08, CR-43, dated 2026-12-20): **THE
  // HYPERINFLATION FAMILY** (IAS 29 — L2-10): the 0263 pair's own writer
  // wave over the index-series register + the bounded restatement run
  // mode (the actuarial/db-plans controller precedents): POST /api/v1/
  // ifrs/hyperinflation/indices — **THE AUTHORING ACT** (the per-economy
  // price-index series: the observations map with its own observed band
  // + the cited OFFICIAL designation of the hyperinflationary economy
  // [D-08 — IAS 29's own precondition, no tenant flagged by guesswork]
  // + the cited official-statistics source [D-05]; lands DRAFT) · GET
  // /api/v1/ifrs/hyperinflation/indices + /indices/:id — **THE INDEX
  // BOARD** + the single series read (the superseded series stay
  // visible with their RETIRED terminals, never deleted) · POST
  // /api/v1/ifrs/hyperinflation/indices/:id/activate — **THE
  // DESIGNATION ACT** (the one-active-per-currency supersede ladder:
  // the currency's ACTIVE series RETIRES as an UPDATE, never a delete,
  // and this DRAFT activates — the ACTIVE series IS the economy's
  // verified designation, the restatement run's own precondition) ·
  // POST /api/v1/ifrs/hyperinflation/indices/:id/retire — the RETIRED
  // terminal (an UPDATE, never a delete) · POST /api/v1/ifrs/
  // hyperinflation/entities/:entityId/runs — **THE BOUNDED RESTATEMENT
  // RUN ACT** (**THE DESIGNATION GATE — D-08/BR-115**: a run on an
  // entity whose functional-currency economy carries NO verified
  // designation is the typed refusal with ZERO residue; the
  // historical-cost monetary items folded READ-ONLY from the engine's
  // OWN journals, restated by the index from transaction date to
  // reporting date — the exact IAS 29 math; the net-monetary gain/loss
  // posted through the engine [the G-88 shape, ONE journal per run on
  // the single-use release_{seq} ladder]; the append-only run row with
  // the frozen series snapshot + the persisted restated figures) · GET
  // /api/v1/ifrs/hyperinflation/entities/:entityId/runs — **THE
  // APPEND-ONLY RUN-HISTORY BOARD** (D-03 — a run row is a fact,
  // re-runs are NEW rows; the board NEVER writes) · GET /api/v1/ifrs/
  // hyperinflation/runs/:runId — the single run read (the persisted
  // restated figures' own source). On the 0265-seeded
  // ifrs.hyperinflation.manage key (matrix §3.43 — OWNER + ACCOUNTANT,
  // the D-12 tenant-plane accountant-work law; the matrix binds the
  // index register + the designation gate + the restatement run mode +
  // the net-monetary posting to this key) + the family flag
  // ifrs.ownership. ROUTE_PERMISSIONS 1,949 → 1,957 (+8 — this wave's
  // family; the standing pin sites re-anchored in the SAME increment).
  {
    method: "POST",
    path: "/api/v1/ifrs/hyperinflation/indices",
    permission: "ifrs.hyperinflation.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/hyperinflation/indices",
    permission: "ifrs.hyperinflation.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/hyperinflation/indices/:id",
    permission: "ifrs.hyperinflation.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/hyperinflation/indices/:id/activate",
    permission: "ifrs.hyperinflation.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/hyperinflation/indices/:id/retire",
    permission: "ifrs.hyperinflation.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/hyperinflation/entities/:entityId/runs",
    permission: "ifrs.hyperinflation.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/hyperinflation/entities/:entityId/runs",
    permission: "ifrs.hyperinflation.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/hyperinflation/runs/:runId",
    permission: "ifrs.hyperinflation.manage",
  },
  // PHASE-067 (W-310 — T-09, CR-43, dated 2026-12-20): **THE NCI
  // FAMILY** (IFRS 10/IFRS 3 — L2-16): the ownership register's own
  // writer wave over the 0264 §3 group_entities ADDITIVE COLUMNS (D-10
  // — the hyperinflation/actuarial controller precedents): POST
  // /api/v1/ifrs/nci/group-entities/:id/formalize — **THE OWNERSHIP
  // FORMALIZATION ACT** (EXACTLY the three additive columns: the NCI
  // percentage + the D-05 ownership evidence citation + the
  // formalization date; **THE DR-006 COMPLEMENT LAW** — the NCI is the
  // register's own ownership's exact complement, ownership_percent
  // stays the 034 machinery's single ownership source; **THE
  // PARTIAL-GOODWILL CONSISTENCY GATE** — the acquiree of a COMPLETED
  // PARTIAL-arm combination never formalizes a drifted NCI, the 066
  // register's partial goodwill sits at the acquisition-time split)
  // · POST /api/v1/ifrs/nci/group-entities/:id/revoke — the honest
  // return to the not-yet-formalized NULL state (never a fabricated
  // zero) · GET /api/v1/ifrs/nci/group-entities + /group-entities/:id
  // — **THE OWNERSHIP BOARD** + the single row read (the 034
  // machinery's OWN group register read through the ownership plane;
  // the board NEVER writes) · GET /api/v1/ifrs/nci/groups/:groupId/
  // periods/:fiscalPeriodId/consolidated-split — **THE NCI SHARE OF
  // PROFIT AND EQUITY** (the consolidated statements' ownership split
  // computed READ-ONLY over the 034 machinery's OWN folds — the
  // latest COMPLETED run's immutable snapshot; per member the parent
  // share at 4dp HALF_UP + the NCI leg the exact complement; the
  // eliminations ride the group plane as their own row;
  // ADDITIVE-ONLY presentation) · GET /api/v1/ifrs/nci/
  // goodwill-consistency — **THE PARTIAL-GOODWILL CONSISTENCY BOARD**
  // (the read-only probe: every COMPLETED PARTIAL-election combination
  // re-derived through the W-304 pure fold + the 066 register's own
  // gross + the formalized ownership — the verdicts listed, never
  // fabricated). On the 0265-seeded ifrs.nci.manage key (matrix §3.43
  // — OWNER + ACCOUNTANT, the D-12 tenant-plane accountant-work law;
  // the matrix binds the ownership register + the NCI split
  // presentation + the partial-goodwill consistency probe to this key)
  // + the family flag ifrs.ownership. ROUTE_PERMISSIONS 1,957 → 1,963
  // (+6 — this wave's family; the standing pin sites re-anchored in
  // the SAME increment).
  {
    method: "POST",
    path: "/api/v1/ifrs/nci/group-entities/:id/formalize",
    permission: "ifrs.nci.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/nci/group-entities/:id/revoke",
    permission: "ifrs.nci.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/nci/group-entities",
    permission: "ifrs.nci.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/nci/group-entities/:id",
    permission: "ifrs.nci.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/nci/groups/:groupId/periods/:fiscalPeriodId/consolidated-split",
    permission: "ifrs.nci.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/nci/goodwill-consistency",
    permission: "ifrs.nci.manage",
  },
  // PHASE-067 (W-311 — T-10, CR-43, dated 2026-12-20): **THE XBRL
  // FAMILY** (L2-18 — the structured-reporting layer over the shipped
  // statement engine): POST /api/v1/ifrs/xbrl/mappings — **THE
  // AUTHORING ACT** (the statement line → taxonomy concept mapping over
  // the 0264 §1 columns; **THE ONE-CONCEPT-PER-STATEMENT-LINE LAW** —
  // the duplicate refuses typed; lands DRAFT) · GET
  // /api/v1/ifrs/xbrl/mappings + /mappings/:id — **THE MAPPING BOARD**
  // (the coverage board by statement + status — the unmapped-line
  // watch's own register side) + the single row read · PATCH
  // /api/v1/ifrs/xbrl/mappings/:id — the DRAFT-only content correction
  // (the same row's honest correction path) · POST
  // /api/v1/ifrs/xbrl/mappings/:id/activate — **THE ACTIVE GATE** (the
  // tagging run consumes only ACTIVE mappings) · POST
  // /api/v1/ifrs/xbrl/mappings/:id/retire — **THE RETIRED TERMINAL**
  // (an UPDATE, never a delete) · POST /api/v1/ifrs/xbrl/statements/
  // :statementKey/periods/:periodId/tagging-runs — **THE TAGGED-FACT
  // GENERATION RUN** (the shipped statement engine run READ-ONLY over
  // the fiscal period's own window → the tagged facts + the validation
  // report frozen into the append-only run row: COMPLETED ⇔ zero
  // unmapped + zero failing; the unmapped lines are RECORDED, they
  // never block generation — they block the EXPORT) · GET
  // /api/v1/ifrs/xbrl/tagging-runs + /tagging-runs/:id — **THE
  // RUN-HISTORY BOARD** + the single run read with its validation report
  // · POST /api/v1/ifrs/xbrl/periods/:periodId/exports — **THE EXPORT
  // ACT** (the export wizard's own pipeline, the 054 SAF-T precedent:
  // the file + the signed URL + the sha256 + the audited issuance;
  // **THE D-09/BR-116 EXPORT LAW** — refuses typed with the report's own
  // counts when ANY unmapped/failing fact sits in scope, ZERO residue).
  // The nine manage rows on the 0265-seeded ifrs.xbrl.manage key
  // (matrix §3.43: OWNER + ACCOUNTANT — the D-12 tenant-plane
  // accountant-work law); the export row alone on the 0265-seeded
  // ifrs.xbrl.export key (the least surface that can produce the
  // artifact); every route family-gated on ifrs.structured_reporting
  // (ENTERPRISE). ROUTE_PERMISSIONS 1,963 → 1,973 (+10 — this wave's
  // family; the standing pin sites re-anchored in the SAME increment).
  {
    method: "POST",
    path: "/api/v1/ifrs/xbrl/mappings",
    permission: "ifrs.xbrl.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/xbrl/mappings",
    permission: "ifrs.xbrl.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/xbrl/mappings/:id",
    permission: "ifrs.xbrl.manage",
  },
  {
    method: "PATCH",
    path: "/api/v1/ifrs/xbrl/mappings/:id",
    permission: "ifrs.xbrl.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/xbrl/mappings/:id/activate",
    permission: "ifrs.xbrl.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/xbrl/mappings/:id/retire",
    permission: "ifrs.xbrl.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/xbrl/statements/:statementKey/periods/:periodId/tagging-runs",
    permission: "ifrs.xbrl.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/xbrl/tagging-runs",
    permission: "ifrs.xbrl.manage",
  },
  {
    method: "GET",
    path: "/api/v1/ifrs/xbrl/tagging-runs/:id",
    permission: "ifrs.xbrl.manage",
  },
  {
    method: "POST",
    path: "/api/v1/ifrs/xbrl/periods/:periodId/exports",
    permission: "ifrs.xbrl.export",
  },

  // PHASE-068 (W-320 — T-02, CR-44, dated 2026-12-21): THE
  // ALLOCATION-SCHEDULE ENGINE — the family's first 068 routes (the
  // 0270-seeded keys' first consumers, keys-seed-first): POST
  // /api/v1/accounting/allocation-schedules — **THE AUTHORING ACT**
  // (the register row + the generated period grid land DRAFT +
  // PENDING in one transaction: the source-document link + the
  // six-kind ladder + the rule RATABLY_OVER_PERIODS / BY_MILESTONES /
  // BY_DELIVERABLES / STRAIGHT_LINE_UNITS + **THE COMPLETENESS LAW**
  // — Σ the grid must equal the amount EXACTLY, the typed
  // SCHEDULE_GRID_INCOMPLETE refusal otherwise) · GET
  // /api/v1/accounting/allocation-schedules — **THE SCHEDULE BOARD**
  // (the console listing + the close checklist's own register walk,
  // the status + source-document filters riding the register's own
  // vocabulary) · GET /api/v1/accounting/allocation-schedules/:id —
  // the register row + its period grid (the lines) · GET
  // /api/v1/accounting/allocation-schedules/:id/progress — the folded
  // released-vs-remaining read (the balance reports' own feed) · POST
  // /api/v1/accounting/allocation-schedules/:id/activate — **THE
  // DRAFT → ACTIVE GATE** (the period-run's scan plane; the live grid
  // re-proven complete at the gate) · POST
  // /api/v1/accounting/allocation-schedules/:id/retire — **THE
  // RETIRED TERMINAL** (an UPDATE never a delete, D-03) · POST
  // /api/v1/accounting/allocation-schedules/:id/amend — **THE
  // FUTURE-ONLY AMENDMENT (BR-118/D-05)**: the effective period must
  // sit strictly after the posted-through cursor — the posted grid is
  // immutable history, the unposted tail alone re-grids (the
  // PENDING-only guarded UPDATE never matches a posted row), and the
  // amendment posts NOTHING itself · POST
  // /api/v1/accounting/allocation-schedules/:id/run — **THE
  // PER-SCHEDULE PERIOD ACT** (the release slice posts through the
  // standing PostingService, D-04 — DR the register's debit account /
  // CR its credit account per schedule_kind, never a direct journal
  // INSERT; **the replayed period is the typed
  // SCHEDULE_PERIOD_ALREADY_POSTED rejection, BR-117/D-06**) · POST
  // /api/v1/accounting/allocation-runs — **THE PERIOD-RUN TRIGGER**
  // (the tenant + period sweep: every ACTIVE schedule's PENDING
  // lines due in the period post exactly once; the concurrent
  // double-fire the graceful skip — the contract billing-run
  // SAVEPOINT pattern; the engine is the D-14 066/067 schedule
  // interface's writer side — the SBP vesting / grants / provisions
  // manual fallbacks swap in additively later). Every route rides the
  // 0270-seeded family flag accounting.accrual_engine (business +
  // enterprise, consumed never re-registered) + the 0270-seeded keys
  // split by the surface's own plane (matrix §3.44): the authoring
  // family on accounting.schedules.manage (create/activate/retire/
  // amend) · the runs on accounting.schedules.post (the per-schedule
  // act + the sweep) · the reads on accounting.allocation.read (the
  // board/row/grid/progress). ROUTE_PERMISSIONS 1,973 → 1,982 (+9 —
  // this wave's family; the standing pin sites re-anchored in the
  // SAME increment).
  {
    method: "POST",
    path: "/api/v1/accounting/allocation-schedules",
    permission: "accounting.schedules.manage",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/allocation-schedules",
    permission: "accounting.allocation.read",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/allocation-schedules/:id",
    permission: "accounting.allocation.read",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/allocation-schedules/:id/progress",
    permission: "accounting.allocation.read",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/allocation-schedules/:id/activate",
    permission: "accounting.schedules.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/allocation-schedules/:id/retire",
    permission: "accounting.schedules.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/allocation-schedules/:id/amend",
    permission: "accounting.schedules.manage",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/allocation-schedules/:id/run",
    permission: "accounting.schedules.post",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/allocation-runs",
    permission: "accounting.schedules.post",
  },

  // PHASE-068 (W-321 — T-03, CR-44, dated 2026-12-21): DEFERRED
  // REVENUE — the liability balances read (this wave's ONE new route;
  // the deferral authoring rides the standing invoice-line fields on
  // POST /api/v1/sales/sales-invoices — `lines[].isDeferred` +
  // `lines[].deferral` — no new authoring route, the natural existing
  // surface): GET /api/v1/accounting/deferred-balances — **THE
  // PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD** (the deferred
  // balance Σ scheduled − Σ released · the released-to-date · the
  // remaining grid — what releases when; the §2.2 liability balance
  // report's + the W-330 web board's + the W-331
  // accounting.deferred-prepaid-balances report contract's own data
  // plane) over the POSTED deferred invoice lines' linked
  // DEFERRED_REVENUE schedules (migration 0267 §4's own pair), the tie
  // Σ released + Σ remaining = the schedule amount EXACTLY re-proven
  // per schedule at the read (the W-320 completeness law — an anomaly
  // is the typed integrity refusal, never a fabricated balance) ·
  // ?customerId= + ?contractId= the scan filters · ?limit= the groups
  // cap. ROUTE_PERMISSIONS 1,982 → 1,983 (+1 — the standing pin sites
  // re-anchored in the SAME increment).
  {
    method: "GET",
    path: "/api/v1/accounting/deferred-balances",
    permission: "accounting.allocation.read",
  },

  // PHASE-068 (W-322 — T-04, CR-44, dated 2026-12-21): REVENUE
  // RECOGNITION — the IFRS-15 five-step operational layer's three
  // routes over the standing W-320 engine (the master plan's W-322
  // row: «the performance-obligation model + the recognition schedules
  // [over time / milestones / deliverables] + the IFRS-15 five-step
  // alignment hooks [the operational layer]»; the model binds OVER the
  // 0267 registers — the contract = the source-document link · the
  // obligations = the obligation-labeled grid lines · the transaction
  // price = the amount · the allocation = the line weights · the
  // recognition = the period-run): POST
  // /api/v1/accounting/revenue-recognition — **THE FIVE-STEP AUTHORING
  // ACT** (one REVENUE_RECOGNITION schedule per act over a REAL service
  // contract [step 1 — the source link floored real, the 404-shaped
  // typed refusal] · step 2 the obligations as the obligation-labeled
  // grid lines [the over-time window itself as the single obligation on
  // the RATABLY rule — one over-time obligation per schedule, sibling
  // obligations author sibling schedules] · step 3 the transaction
  // price [the register's amount] · step 4 the allocation — the
  // weights, price × weight ÷ Σweights per obligation, the residue law,
  // Σ the slices = the price EXACTLY the completeness law, the typed
  // SCHEDULE_GRID_INCOMPLETE refusal otherwise] · step 5 the
  // recognition — the standing period-run posts DR the
  // contract-asset/unearned clearing position / CR revenue per slice
  // through the standing PostingService [D-04 — the act computes and
  // never posts; the base-currency law refuses a foreign-currency
  // price at authoring]) · GET /api/v1/accounting/revenue-recognition —
  // **THE RECOGNITION BOARD** (the REVENUE_RECOGNITION register rows +
  // the per-schedule step-5 fold — the recognized-to-date vs the
  // remaining, the W-320 tie re-proven per row; the W-330 web board's
  // own data plane) · GET /api/v1/accounting/revenue-recognition/:id —
  // **THE FIVE-STEP READ** (the IFRS-15 alignment view + the D-15 048
  // progress-certificate reconciliation hook: the optional
  // progressPeriodKey + progressMeasured query pair reconciled against
  // the schedule's own recognized-to-date — the L2-15 output-method
  // consistency, a tie renders the reconciled view, a disagreement the
  // typed PROGRESS_CERTIFICATE_MISMATCH refusal; parallel-safe, never
  // a blocker). Every route rides the 0270-seeded family flag
  // accounting.accrual_engine + the standing keys: the authoring on
  // accounting.schedules.manage · the reads on
  // accounting.allocation.read. ROUTE_PERMISSIONS 1,983 → 1,986 (+3 —
  // this wave's family; the standing pin sites re-anchored in the SAME
  // increment).
  {
    method: "POST",
    path: "/api/v1/accounting/revenue-recognition",
    permission: "accounting.schedules.manage",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/revenue-recognition",
    permission: "accounting.allocation.read",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/revenue-recognition/:id",
    permission: "accounting.allocation.read",
  },

  // PHASE-068 (W-323 — T-05, CR-44, dated 2026-12-21): PREPAID EXPENSES
  // — the supplier-side mirror of the W-321 deferred-revenue family
  // (this wave's ONE new route; the prepaid AUTHORING rides the
  // standing supplier-invoice line fields on POST
  // /api/v1/purchasing/supplier-invoices — `lines[].isPrepaid` +
  // `lines[].prepaid: { rule, startDate, endDate, prepaidAccountId,
  // lines? }` — no new authoring route, the W-321 precedent's natural
  // existing surface): GET /api/v1/accounting/prepaid-balances —
  // **THE PER-SUPPLIER COVERAGE BALANCE FOLD** (the prepaid balance Σ
  // scheduled − Σ amortized · the amortized-to-date · the remaining
  // grid — what amortizes when, each schedule row carrying its own
  // coverage window; the §6.4 acceptance's own «the coverage balance
  // report tying to the schedule grid» + the W-330 web board's + the
  // W-331 accounting.deferred-prepaid-balances report contract's own
  // data plane) over the POSTED prepaid supplier-invoice lines' linked
  // PREPAID_EXPENSE schedules (migration 0267 §4's own pair), the tie
  // Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven
  // per schedule at the read (the W-320 completeness law — an anomaly
  // is the typed integrity refusal, never a fabricated balance) ·
  // ?supplierId= the scan filter · ?limit= the groups cap. The posting
  // routing itself (a prepaid line's net DR the PREPAID-ASSET account
  // through the standing engine at supplier-invoice post, never the
  // expense account) + the amortization slices (per period DR expense /
  // CR prepaid-asset through the W-320 period-run) carry no route of
  // their own — D-04, the engine's own act. ROUTE_PERMISSIONS 1,986 →
  // 1,987 (+1 — the standing pin sites re-anchored in the SAME
  // increment).
  {
    method: "GET",
    path: "/api/v1/accounting/prepaid-balances",
    permission: "accounting.allocation.read",
  },

  // PHASE-068 (W-324 — T-06, CR-44, dated 2026-12-21): ACCRUAL
  // AUTO-REVERSAL — the recurring_journals machinery extended with the
  // auto-reversal pair (the master plan's W-324 row: «accrue at close,
  // reverse first day of the next period, D-06/BR-119» + the
  // period-close checklist integration + the approval path from DRAFT
  // [the existing approval machinery] + the API + the specs»; the
  // 0267 §3 additive columns' own writer wave): POST
  // /api/v1/accounting/accruals — **THE ACCRUAL-TEMPLATE AUTHORING
  // ACT** (a standing recurring_journals row carrying the pair columns
  // — reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence +
  // the balanced template lines [Σ DR = Σ CR, the mirror law's own
  // floor]) · GET /api/v1/accounting/accruals — **THE ACCRUAL REGISTER
  // BOARD** (the AT_CLOSE template walk + the pair state) · GET
  // /api/v1/accounting/accruals/close-checklist — **THE CLOSE-CHECKLIST
  // SECTION READ** (§2.9's «what released, what remains, what reverses
  // tomorrow» fold: the pending templates · the generated accruals
  // [DRAFT · awaiting approval · posted] · the reversals scheduled for
  // tomorrow's period + the overdue catch-up) · POST
  // /api/v1/accounting/accruals/:id/generate — **THE PER-TEMPLATE
  // ACCRUE-AT-CLOSE ACT** (the accrual DRAFT through the standing
  // recurring machinery — it then rides the EXISTING approval path
  // from DRAFT, the standing submit → approve → post lifecycle, never
  // re-implemented; the replay the typed BR-119 rejection) · POST
  // /api/v1/accounting/accrual-runs — **THE CLOSE-RUN SWEEP** (the
  // tenant + period: every ACTIVE AT_CLOSE template due in the period
  // generates its accrual DRAFT exactly once — the [template, period]
  // idempotence scan + the next-run claim; the concurrent double-fire
  // the graceful skip, the contract_invoices pattern on the standing
  // register) · POST /api/v1/accounting/accruals/:id/reverse — **THE
  // PER-TEMPLATE PERIOD-START REVERSAL ACT** (the exact mirror of the
  // prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at
  // the first day of the run period through the standing engine
  // [D-04]; the replay + the orphan the typed BR-119 rejections) · POST
  // /api/v1/accounting/accrual-reversal-runs — **THE PERIOD-START
  // REVERSAL RUN** (every owed reversal posts exactly once paired with
  // its POSTED accrual — the engine's INV-013 source key
  // `recurring_journal:{template}:reverse_{period}` is the leg's own
  // exactly-once record; the missed pairs stay caught by the
  // through-history scan, never stranded; the fresh orphans listed
  // blocked). Every route rides the 0270-seeded family flag
  // accounting.accrual_engine: the authoring on
  // accounting.accruals.manage · the runs on accounting.schedules.post
  // · the reads on accounting.allocation.read (matrix §3.44; the
  // 0270-seeded keys CONSUMED, never re-registered — the drift 512
  // stays). ROUTE_PERMISSIONS 1,987 → 1,994 (+7 — the standing pin
  // sites re-anchored in the SAME increment).
  {
    method: "POST",
    path: "/api/v1/accounting/accruals",
    permission: "accounting.accruals.manage",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/accruals",
    permission: "accounting.allocation.read",
  },
  {
    method: "GET",
    path: "/api/v1/accounting/accruals/close-checklist",
    permission: "accounting.allocation.read",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/accruals/:id/generate",
    permission: "accounting.schedules.post",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/accrual-runs",
    permission: "accounting.schedules.post",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/accruals/:id/reverse",
    permission: "accounting.schedules.post",
  },
  {
    method: "POST",
    path: "/api/v1/accounting/accrual-reversal-runs",
    permission: "accounting.schedules.post",
  },

  // PHASE-068 (W-325 — T-07, CR-44, dated 2026-12-21): THE GENERIC
  // RECURRING SALES-INVOICE TEMPLATES (the master plan's W-325 row:
  // «the generic recurring sales-invoice templates (customer, lines,
  // cycle, validity — not tied to a service contract) + the generation
  // runs idempotent per period key (the `contract_invoices` precedent
  // generalized; concurrent double-fire a graceful skip) + the API +
  // the specs»; the 0268 §1/§2 registers' own writer wave — the second
  // engine, recurring DOCUMENT generation): POST
  // /api/v1/sales/recurring-invoices — **THE AUTHORING ACT** (the
  // register lands DRAFT: customer + lines payload [the same line
  // shape the invoice authoring consumes, minus the one-shot links]
  // + cycle [DAILY/WEEKLY/MONTHLY/QUARTERLY/YEARLY] + validity +
  // currency; the next_run cursor through the house clipped-calendar
  // law) · GET /api/v1/sales/recurring-invoices — **THE REGISTER
  // BOARD** (the status + customer filters) · GET
  // /api/v1/sales/recurring-invoices/:id — the template read + its own
  // run history · POST /api/v1/sales/recurring-invoices/:id/activate —
  // **THE DRAFT → ACTIVE GATE** (the sweep's scan plane) · POST
  // …/:id/pause — **THE PAUSE** (stops FUTURE generations, never the
  // standing ledger) · POST …/:id/resume — the missed periods catch up
  // on the next sweep · POST …/:id/retire — **THE RETIRED TERMINAL**
  // (an UPDATE never a delete, D-03) · POST
  // /api/v1/sales/recurring-invoices/:id/run — **THE SINGLE-TEMPLATE
  // RUN** (the template's due periods fired THROUGH THE STANDARD
  // AUTHORING SERVICE — SalesInvoiceService.create, a DRAFT that then
  // follows the normal posting/approval chain, the engine monopoly
  // untouched; the replay's standing rows surface as the graceful
  // SKIPPED verdicts naming their invoices — never a duplicate
  // document) · POST /api/v1/sales/recurring-invoice-runs — **THE
  // TENANT SWEEP** (every ACTIVE template due at asOf: the catch-up
  // loop fires every missed period in order, each exactly once — the
  // (template, period_key) idempotency via the runs-table partial
  // unique `uq_recurring_invoice_runs_tenant_period` [one row per
  // (template, period) EVER — the `contract_invoices` precedent
  // generalized]; the concurrent double-fire the constraint violation
  // → the graceful skip; FAILED runs record the typed error + the
  // cursor advances — the next period the clean retry) · GET
  // /api/v1/sales/recurring-invoice-runs — **THE RUNS BOARD** (the
  // append-only ledger walk — the generation history + the failure
  // watch). Every route rides the 0270-seeded family flag
  // sales.recurring_billing + the 0270-seeded family key
  // sales.recurring.manage (the sales namespace's own convention: the
  // register's reads and acts ride the family key; the keys CONSUMED,
  // never re-registered — the drift 512 stays). ROUTE_PERMISSIONS
  // 1,994 → 2,004 (+10 — the standing pin sites re-anchored in the
  // SAME increment).
  {
    method: "POST",
    path: "/api/v1/sales/recurring-invoices",
    permission: "sales.recurring.manage",
  },
  {
    method: "GET",
    path: "/api/v1/sales/recurring-invoices",
    permission: "sales.recurring.manage",
  },
  {
    method: "GET",
    path: "/api/v1/sales/recurring-invoices/:id",
    permission: "sales.recurring.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/recurring-invoices/:id/activate",
    permission: "sales.recurring.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/recurring-invoices/:id/pause",
    permission: "sales.recurring.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/recurring-invoices/:id/resume",
    permission: "sales.recurring.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/recurring-invoices/:id/retire",
    permission: "sales.recurring.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/recurring-invoices/:id/run",
    permission: "sales.recurring.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/recurring-invoice-runs",
    permission: "sales.recurring.manage",
  },
  {
    method: "GET",
    path: "/api/v1/sales/recurring-invoice-runs",
    permission: "sales.recurring.manage",
  },

  // PHASE-068 (W-326 — T-08, CR-44, dated 2026-12-21): THE CUSTOMER
  // STANDING ORDERS (the master plan's W-326 row: «the standing-order
  // register generating sales orders per period with the release
  // discipline mirroring `blanket_orders` (max-commitment caps,
  // over-release typed rejection) + idempotent per period key + the
  // API + the specs»; the 0268 §3 register's own writer wave — the
  // supplier-side blanket_orders release discipline MIRRORED, never
  // re-invented): POST /api/v1/sales/standing-orders — **THE AUTHORING
  // ACT** (the register lands DRAFT: customer + the order template
  // lines [the same line shape the order authoring consumes] + cycle
  // [DAILY/WEEKLY/MONTHLY/QUARTERLY/YEARLY] + the validity window +
  // **the max-commitment cap** + price_locked + currency; the
  // next-release cursor through the house clipped-calendar law [the
  // W-325 recurring-cycle domain REUSED, never duplicated]; the
  // standing number STO- through the numbering reserve — the blanket
  // BLK- mirror) · GET /api/v1/sales/standing-orders — **THE REGISTER
  // BOARD** (the commitment-cap console walk: the status + customer
  // filters) · GET /api/v1/sales/standing-orders/:id — **THE
  // STANDING-ORDER READ** (the register row + the commitment
  // arithmetic fold: the released + the remaining headroom) · POST
  // …/:id/activate — **THE DRAFT → ACTIVE GATE** (the sweep's scan
  // plane) · POST …/:id/pause — **THE PAUSE (the suspend act)**
  // (stops FUTURE releases, never the released commitment) · POST
  // …/:id/resume — the missed periods catch up on the next sweep ·
  // POST …/:id/close — **THE CLOSED TERMINAL (the expire act)** (the
  // blanket close mirror — only an ACTIVE order closes; an UPDATE
  // never a delete, D-03) · POST …/:id/retire — **THE RETIRED
  // TERMINAL** (an UPDATE never a delete, D-03) · POST
  // /api/v1/sales/standing-orders/:id/release — **THE SINGLE-ORDER
  // RELEASE RUN** (the order's due periods fired THROUGH THE STANDARD
  // ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that
  // then follows the normal submit/approve/issue chain [the official
  // SOR- number mints at issue, BR-029]; the replay's standing cursor
  // the graceful SKIPPED verdict naming the released commitment —
  // never a duplicate order; the over-release the TYPED rejection
  // with the remaining headroom — the cap never silently truncates an
  // order) · POST /api/v1/sales/standing-order-releases — **THE
  // TENANT SWEEP** (every ACTIVE standing order due at asOf: the
  // catch-up loop fires every missed period in order, each exactly
  // once — the (standing order, period_key) idempotency via the
  // register's OWN cursor binding [last_release_period_key + the
  // GUARDED RELEASE CLAIM — the blanket releaseBlanketCommitment
  // race-floor mirror: the conditional UPDATE advances the
  // released_amount accumulator + the cursor + the period stamp in
  // ONE statement, guarded by the expected cursor, the period-key
  // distinctness, and the remaining commitment]; the concurrent
  // double-fire the loser's graceful skip [its draft discarded by the
  // per-period SAVEPOINT, zero residue]; one order's over-release
  // refusal never aborts the sweep — the headroom lands on that
  // order's verdict board). Every route rides the 0270-seeded family
  // flag sales.recurring_billing + the 0270-seeded family key
  // sales.standing-orders.manage (the sales namespace's own
  // convention: the register's reads and acts ride the family key —
  // matrix §3.44; the keys CONSUMED, never re-registered, the drift
  // 512 stays). ROUTE_PERMISSIONS 2,004 → 2,014 (+10 — the standing
  // pin sites re-anchored in the SAME increment).
  {
    method: "POST",
    path: "/api/v1/sales/standing-orders",
    permission: "sales.standing-orders.manage",
  },
  {
    method: "GET",
    path: "/api/v1/sales/standing-orders",
    permission: "sales.standing-orders.manage",
  },
  {
    method: "GET",
    path: "/api/v1/sales/standing-orders/:id",
    permission: "sales.standing-orders.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/standing-orders/:id/activate",
    permission: "sales.standing-orders.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/standing-orders/:id/pause",
    permission: "sales.standing-orders.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/standing-orders/:id/resume",
    permission: "sales.standing-orders.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/standing-orders/:id/close",
    permission: "sales.standing-orders.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/standing-orders/:id/retire",
    permission: "sales.standing-orders.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/standing-orders/:id/release",
    permission: "sales.standing-orders.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/standing-order-releases",
    permission: "sales.standing-orders.manage",
  },
  // PHASE-068 (W-327 — T-09, CR-44, dated 2026-12-21): THE SUBSCRIPTION
  // DEPTH (the master plan's W-327 row: «the usage_events register + the
  // rating into invoice lines only against priced plan lines (D-07/
  // BR-120) + the escalation clauses (indexed or fixed-step,
  // effective-dated) + the renewal repricing (extending the RENEWED
  // contract-copy flow) + the API + the specs»; the service-contract
  // cluster (012/019) EXTENDED, never re-implemented — the fences §8
  // law; the usage register is the W-319 0269
  // subscription_usage_events): POST /api/v1/sales/usage-events —
  // **THE INGESTION ACT** (an UNRATED metered-usage event lands:
  // contract + the metered fee item + the event timestamp + the
  // quantity/unit pair; NO price ever rides the event — the register's
  // own shape, an event can never self-rate) · GET /api/v1/sales/
  // usage-events — **THE REGISTER BOARD + THE UNRATED QUEUE** (every
  // UNRATED row carries its honest reason: awaiting the covering
  // period's billing run · the covering plan line is UNPRICED [the
  // HOURLY amount-NULL shape] · no plan line covers the event · the
  // covering line already INVOICED — late usage never re-rates a
  // posted period) · GET /usage-events/:id — **THE EVENT READ** (the
  // rated shape — the rated-line link + rated_at — or its queue
  // reason) · POST /api/v1/sales/contracts/:id/escalation — **THE
  // ESCALATION AUTHORING** (one effective-dated clause per contract —
  // FIXED_STEP a % or absolute step at each ANNUAL anniversary or
  // PERIOD boundary · INDEXED the sourced user-supplied factor, never
  // a fabricated index number; the act re-prices the PLANNED tail
  // future-only, posted INVOICED history never rewritten — the D-05
  // law) · GET /contracts/:id/escalation — **THE CLAUSE READ** (the
  // stored clause + the priced tail fold) · POST /api/v1/sales/
  // contracts/:id/renew-with-repricing — **THE RENEWAL WITH REPRICING**
  // (the shipped RENEWED copy flow EXTENDED — the copy's prices = the
  // old term's × the escalation ladder at the new term's start; the
  // original's posted history untouched; a typed refusal when the
  // contract carries no clause — never a guessed factor). THE RATING
  // ACT itself rides the scheduled invoice's billing run (the plan's
  // own binding: the run's due PLANNED schedule entry IS the priced
  // plan line, its amount the unit price, the rated amount = quantity
  // × the line's unit price; unrated usage queues, never a guess —
  // D-07/BR-120; the audit events on every rating act). Every route
  // rides the 0270-seeded family flag sales.subscriptions_depth + the
  // 0270-seeded family keys sales.usage.manage /
  // sales.subscriptions.manage (the keys CONSUMED, never re-registered,
  // the drift 512 stays). ROUTE_PERMISSIONS 2,014 → 2,020 (+6 — this
  // wave's family band; the standing pin sites re-anchored in the
  // SAME increment).
  {
    method: "POST",
    path: "/api/v1/sales/usage-events",
    permission: "sales.usage.manage",
  },
  {
    method: "GET",
    path: "/api/v1/sales/usage-events",
    permission: "sales.usage.manage",
  },
  {
    method: "GET",
    path: "/api/v1/sales/usage-events/:id",
    permission: "sales.usage.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/contracts/:id/escalation",
    permission: "sales.subscriptions.manage",
  },
  {
    method: "GET",
    path: "/api/v1/sales/contracts/:id/escalation",
    permission: "sales.subscriptions.manage",
  },
  {
    method: "POST",
    path: "/api/v1/sales/contracts/:id/renew-with-repricing",
    permission: "sales.subscriptions.manage",
  },
  // PHASE-068 (W-328 — T-10, CR-44, dated 2026-12-21): THE CONTRACT
  // BALANCES (the master plan's W-328 row: «the recognized-vs-billed
  // derivation [the contract asset recognized > billed · the contract
  // liability billed > recognized over the schedules, with the
  // computation stamps] + the RPO disclosure [transaction price
  // allocated to unsatisfied obligations with expected timing] + the
  // 048 interface contract documented [D-15] + the API + the specs»;
  // the L2-14/L2-17 IFRS-15 presentation family): POST /api/v1/sales/
  // contract-balance-runs — **THE DERIVATION RUN** (the bounded
  // per-tenant computation at an as-of date: per contract, recognized =
  // Σ the obligation schedules' POSTED slices through the as-of period
  // [the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE
  // release grids on the contract's POSTED invoice lines — the L2-17
  // liability class's direct substrate] · billed = Σ the contract's
  // POSTED invoices' net through the as-of date [the crm cluster's own
  // billed fold, consumed read-only, never re-derived] · the
  // classification: CONTRACT_ASSET when recognized > billed [L2-14,
  // satisfied-but-unbilled] · CONTRACT_LIABILITY when billed >
  // recognized [L2-17, billed-but-unsatisfied] · the zero case
  // [recognized = billed] stamps NOTHING — the nil position disclosed
  // honestly by its absence; THE APPEND-ONLY COMPUTATION STAMPS [D-03]:
  // a new stamped row per run, a re-computation for the same
  // (contract, as-of) a FRESH stamp — the register IS the history, the
  // reads idempotent per (contract, as-of) with the latest stamp
  // deterministically winning; the run bounded at 500 contracts with
  // the full universe count disclosed] + the D-15 048 progress
  // certificates honored through the W-322 exported
  // `reconcileProgressCertificate` hook — the output-method consistency
  // [L2-15's alignment rule from the 048 side]: a tie renders the
  // honored certificate into the stamp's computation jsonb, a
  // disagreement the typed PROGRESS_CERTIFICATE_MISMATCH refusal naming
  // BOTH figures, fail-closed, zero stamps) · GET /api/v1/sales/
  // contract-balances — **THE BALANCE REGISTER BOARD** (the latest
  // stamp per contract — at the requested as-of the historical
  // position, else the latest computed; the contract-asset/liability
  // console walk) · GET /api/v1/sales/contract-balances/:contractId —
  // **THE DERIVATION HISTORY WALK** (one contract's stamps, as_of and
  // computed_at ordered — the register's own audit trail; A7-shaped
  // not-found for a contract with no stamps) · GET /api/v1/sales/
  // rpo-disclosure — **THE RPO DISCLOSURE READ** (the transaction price
  // allocated to UNSATISFIED obligations with the expected timing —
  // the pending grid's own remaining ladder; the sales.rpo-disclosure
  // report contract's + the W-330 web board's own data plane). Every
  // route rides the 0270-seeded family flag accounting.accrual_engine
  // (the accrual/deferral family's closed-catalog flag — the derivation
  // consumes that family's allocation registers) + the 0270-seeded keys
  // split by the surface's own plane (matrix §3.44): the reads on
  // sales.contract-balances.read — the 0270-seeded disclosure
  // pure-read key's FIRST consumers [OWNER + ACCOUNTANT + VIEWER] ·
  // the run on accounting.schedules.post (the family's runs plane —
  // the W-320 period-run + the W-324 accrue/reversal runs' own key,
  // the W-324 run-route precedent). The keys are CONSUMED, never
  // re-registered — the drift 512 stays. ROUTE_PERMISSIONS 2,020 →
  // 2,024 (+4 — this wave's family band; the standing pin sites
  // re-anchored in the SAME increment).
  {
    method: "POST",
    path: "/api/v1/sales/contract-balance-runs",
    permission: "accounting.schedules.post",
  },
  {
    method: "GET",
    path: "/api/v1/sales/contract-balances",
    permission: "sales.contract-balances.read",
  },
  {
    method: "GET",
    path: "/api/v1/sales/contract-balances/:contractId",
    permission: "sales.contract-balances.read",
  },
  {
    method: "GET",
    path: "/api/v1/sales/rpo-disclosure",
    permission: "sales.contract-balances.read",
  },
];

/**
 * Session-authenticated but permission-free routes (self plane):
 * introspection, logout, rotation, switch, MFA self-management, password
 * change. identity.mfa.manage is "every user (self)" (matrix §3.9) — the
 * evaluator grants it to every authenticated user on self-targeted routes.
 */
export const SESSION_ROUTES: readonly { method: string; path: string }[] = [
  { method: "GET", path: "/api/v1/identity/sessions/current" },
  // PHASE-062 (W-210 — T-02): the UX preferences SELF-PLANE — every
  // authenticated user reads/writes their OWN row (the session's userId,
  // never the body); the permission catalog gains NO key (the
  // least-privilege floor the master plan §0b discloses).
  { method: "GET", path: "/api/v1/ux/preferences" },
  { method: "PUT", path: "/api/v1/ux/preferences" },
  // PHASE-062 (W-211 — T-03): the branding READ is a session route —
  // every tenant member's chrome applies it (the logo + the accent
  // tokens); the WRITE is the owner's own key below.
  { method: "GET", path: "/api/v1/ux/branding" },
  // PHASE-062 (W-212 — T-04, D-05): the bulk operations READS — the
  // tenant's batch-job register (the history list + the live-progress
  // poll the panel rides). Every tenant member watches the tenant's
  // jobs (the register is RLS-tenant-scoped; the writes above gate on
  // ux.bulk-operations.execute + every op's own key). SESSION_ROUTES
  // 46 → 48.
  { method: "GET", path: "/api/v1/ux/bulk-operations" },
  { method: "GET", path: "/api/v1/ux/bulk-operations/:id" },
  // PHASE-062 (W-214 — T-06, D-06): THE AUTOSAVE DRAFTS' SELF-PLANE —
  // the debounced local-first persistence's server half (FD-09/PP-34):
  // every authenticated user manages their OWN drafts (the userId from
  // the session, never the body; the per-user isolation is the seam's
  // own WHERE — the preferences self-plane pattern). A draft is
  // PERSISTED DATA, never a posted document. SESSION_ROUTES 48 → 51.
  { method: "GET", path: "/api/v1/ux/drafts" },
  { method: "PUT", path: "/api/v1/ux/drafts" },
  { method: "DELETE", path: "/api/v1/ux/drafts" },
  // PHASE-062 (W-216 — T-08, D-08): THE RECORD PLANE'S SESSION-ROUTES —
  // the timeline read (FD-14), the comment thread read (FD-15), the
  // comment edit/delete (the author's OWN act — the service's
  // author-or-moderate floor), and the unified attachments read (FD-17).
  // The record's OWN view permission is enforced at the SERVICE seam
  // (the generic polymorphic surface never gets a blanket key — the
  // phase doc's own law); the comment CREATE and the folder/supersede
  // acts carry their own keys in ROUTE_PERMISSIONS below.
  // SESSION_ROUTES 50 → 55 (the W-214 note's "51" was a narrative
  // off-by-one — the file's actual standing count was 50, disclosed
  // here; the count re-derived from the file both sides of this diff).
  { method: "GET", path: "/api/v1/ux/records/:recordType/:recordId/timeline" },
  { method: "GET", path: "/api/v1/ux/records/:recordType/:recordId/comments" },
  { method: "PUT", path: "/api/v1/ux/records/:recordType/:recordId/comments/:commentId" },
  { method: "DELETE", path: "/api/v1/ux/records/:recordType/:recordId/comments/:commentId" },
  { method: "GET", path: "/api/v1/ux/records/:recordType/:recordId/attachments" },
  // PHASE-062 (W-218 — T-10, D-09): THE PRINT STUDIO'S SESSION-ROUTES —
  // the designer rows read (the branding-read precedent: every tenant
  // member reads, the doc surfaces apply the templates), the print
  // register's scan + the print act's own record (printed_by = the
  // session's user, NEVER the body — the FD-26 register), the payslip
  // render/batch/PDF (the record's OWN view key — payroll.employees.view —
  // enforced at the SERVICE seam, the W-216 record-read law), and the
  // label register read (the label print path picks templates). The
  // designer's WRITES carry their keys in ROUTE_PERMISSIONS above.
  // SESSION_ROUTES 55 → 62.
  { method: "GET", path: "/api/v1/ux/print/templates" },
  { method: "GET", path: "/api/v1/ux/print/events" },
  { method: "POST", path: "/api/v1/ux/print/events" },
  { method: "POST", path: "/api/v1/ux/print/payslip" },
  { method: "POST", path: "/api/v1/ux/print/payslip/batch" },
  { method: "POST", path: "/api/v1/ux/print/payslip/pdf" },
  { method: "GET", path: "/api/v1/ux/print/labels" },
  // PHASE-062 (W-220 — T-12, D-11): THE REALTIME PLANE'S SELF-ROUTES —
  // the ONE-TIME handshake ticket (the browser's same-session-plane
  // credential for the WS upgrade: single-use, 60 s, minted from the
  // caller's OWN session — never a second auth), the attention-today
  // digest (PP-13 — the caller's unread count + the 041 attention
  // aggregates), and the notification's SURFACED stamp (the 0226
  // seen_at column's own write seam — the bell/toast's acknowledgment,
  // never a read). The WS handshake itself rides the session plane
  // inside the gateway (the 0226 disclosure: never a route row).
  // SESSION_ROUTES 62 → 65.
  { method: "POST", path: "/api/v1/ux/realtime/ticket" },
  { method: "GET", path: "/api/v1/ux/realtime/digest" },
  { method: "PATCH", path: "/api/v1/notifications/:id/seen" },
  // PHASE-062 (W-221 — T-13, D-12): THE GUIDANCE PLANE'S SELF-ROUTES —
  // the first-10-minutes checklist's own-state read + the idempotent
  // act stamp (TB-15 — the caller's OWN row, the userId from the
  // session; the stamp posture is the wizard's journey_state precedent:
  // the surfaces stamp their own acts at their success moments —
  // guidance state, never a gate), the in-app changelog's
  // published-only read (TB-22 — every tenant member; the authoring
  // plane rides 065's public-feed binding), and the problem-report
  // insert (FD-34 — the caller's own register row; the status ladder
  // belongs to the support workflow). SESSION_ROUTES 65 → 69.
  { method: "GET", path: "/api/v1/ux/onboarding/checklist" },
  { method: "POST", path: "/api/v1/ux/onboarding/checklist/:act" },
  { method: "GET", path: "/api/v1/ux/changelog" },
  { method: "POST", path: "/api/v1/ux/problem-reports" },
  // PHASE-062 (W-222 — T-14, D-13): THE LOCALE PACKS PLANE'S READS —
  // every tenant member reads the installed register (the settings
  // surface), the render probe (the tenant's ENABLED packs in one
  // scan — the web render ladder's server seam), and the substrate
  // examples catalog (the Urdu rtl + French ltr installable payloads
  // — data only, never a tenant row). The WRITE family (install/
  // update/uninstall) rides ROUTE_PERMISSIONS above on the
  // platform.locales.manage key + the platform.theming.locales
  // flag. SESSION_ROUTES 69 → 72.
  { method: "GET", path: "/api/v1/ux/locale-packs" },
  { method: "GET", path: "/api/v1/ux/locale-packs/enabled" },
  { method: "GET", path: "/api/v1/ux/locale-packs/examples" },
  // PHASE-062 (W-224 — T-18, D-15): THE MAP PROVIDER PORT'S
  // DISCLOSURE READ (R-13): the tile provider's configuration (the
  // {z}/{x}/{y} template + the attribution + the zoom ceiling) —
  // env-derived DEPLOYMENT data only, never a tenant row (the
  // realtime ticket's url-shape precedent): unset → tileUrl: null →
  // the web map surface degrades to the list view honestly (the
  // offline-safe fallback — never a fabricated external call).
  // The route-points COMPOSITION read rides ROUTE_PERMISSIONS above
  // on the distribution family's own key.
  // SESSION_ROUTES 72 → 73.
  { method: "GET", path: "/api/v1/ux/maps/config" },
  // PHASE-065 (W-276 — T-09, D-16, dated 2026-12-18): THE TIPS
  // SELF-SURFACE — the tenant dashboard's contextual one-liner strip:
  // GET /api/v1/growth/tips evaluates the FROZEN TIPS REGISTRY (TEN
  // members, bilingual, closed trigger conditions — no registry overlap
  // with the 062 help center) over the CALLER'S OWN tenant signals
  // (the active tenant of the session, never a body member — the
  // notifications self-plane pattern). SESSION route + the
  // growth.tips FEATURE FLAG (the 0239-seeded all-plans flag — a
  // flag-off tenant's read fails closed at the decorator and the web
  // strip renders NOTHING, never a half shell); NO permission key
  // (the BR-039 derived-only class: every tenant member reads their
  // own tenant's advisory one-liners). ADVISORY ONLY — never an
  // entitlement input, never a billing input, never a workflow
  // trigger. SESSION_ROUTES 74 → 75 (the standing file count was
  // verified at 74 before this edit — the work order's "73 → 74"
  // premise was off by one, disclosed here; the count re-derived from
  // the file both sides of this diff).
  { method: "GET", path: "/api/v1/growth/tips" },
  // PHASE-004: BR-039 derived-only UI payload — every tenant member reads it.
  { method: "GET", path: "/api/v1/tenancy/entitlements" },
  // PHASE-015: BR-039 derived-only effective config (L6 overlay + L9
  // derivation per principal) + the template registry reads the onboarding
  // wizard renders before any permission-bearing apply.
  { method: "GET", path: "/api/v1/configuration/effective-config" },
  { method: "GET", path: "/api/v1/configuration/templates" },
  { method: "GET", path: "/api/v1/configuration/templates/activity-map" },
  { method: "GET", path: "/api/v1/configuration/templates/:key" },
  // PHASE-036 (BR-039 derived-only pattern): the custom-fields render
  // surface — ACTIVE definitions + inlined ACTIVE picklist options for the
  // six first-wave entity forms — and the code-owned entity registry
  // (ADR-0019). Every tenant member renders entity forms; RLS scopes the
  // rows; a starter tenant simply sees zero definitions.
  { method: "GET", path: "/api/v1/configuration/custom-fields/surface" },
  { method: "GET", path: "/api/v1/configuration/custom-fields/entities" },
  // PHASE-014: the notifications self plane (inbox + preferences; every
  // authenticated user manages their own — matrix carries no key).
  { method: "GET", path: "/api/v1/notifications" },
  { method: "GET", path: "/api/v1/notifications/unread-count" },
  { method: "PATCH", path: "/api/v1/notifications/:id/read" },
  { method: "GET", path: "/api/v1/notifications/preferences" },
  { method: "PUT", path: "/api/v1/notifications/preferences" },
  // PHASE-041 (TB-23): the communication preference-matrix self plane —
  // every authenticated user manages their own rows.
  { method: "GET", path: "/api/v1/communication/preferences/me" },
  { method: "POST", path: "/api/v1/communication/preferences/me" },
  { method: "DELETE", path: "/api/v1/identity/sessions/current" },
  { method: "POST", path: "/api/v1/identity/sessions/refresh" },
  { method: "POST", path: "/api/v1/identity/sessions/switch-tenant" },
  { method: "POST", path: "/api/v1/identity/mfa/totp/enroll" },
  { method: "POST", path: "/api/v1/identity/mfa/totp/verify" },
  { method: "DELETE", path: "/api/v1/identity/mfa/totp" },
  { method: "POST", path: "/api/v1/identity/mfa/recovery-codes" },
  { method: "POST", path: "/api/v1/identity/password-change" },
  // PHASE-058 (W-138 — T-06, D-07 — the security profile's self plane,
  // the notifications self-plane pattern): the passkey family — the
  // enrollment options, the enrollment completion, the own register
  // read, and the revoke (the honest terminal; the recovery path is the
  // EXISTING stack — password + TOTP + admin reset). SESSION_ROUTES
  // 35 → 39. The PUBLIC assertion-options twin rides PUBLIC_ROUTES
  // below (the login flow's arm — discoverable credentials).
  { method: "POST", path: "/api/v1/identity/passkeys/enrollment-options" },
  { method: "POST", path: "/api/v1/identity/passkeys" },
  { method: "GET", path: "/api/v1/identity/passkeys" },
  { method: "DELETE", path: "/api/v1/identity/passkeys/:id" },
  // PHASE-058 (W-139 — T-07, D-09 — the session center's SELF plane: the
  // security profile's own-session list (device · last-seen · ip — the
  // sessions store's existing columns; the token hash NEVER renders) +
  // the OWN revoke (the A7 ownership floor: a foreign id renders the
  // same typed not-found; revocation audited; the shipped session
  // middleware unchanged). SESSION_ROUTES 39 → 41.
  { method: "GET", path: "/api/v1/identity/sessions" },
  { method: "DELETE", path: "/api/v1/identity/sessions/:id" },
  // PHASE-020 (MASTER-PLAN §8 rows 8–12; SYNC_PROTOCOL §1): the sync data
  // plane — every authenticated principal (web session OR device access
  // token) manages its own device's sync state; the device binding + feed
  // group + revocation checks are enforced inside the sync services, not
  // by a permission key (the 016 controllers already gate on pos.sales.sell
  // sessions; the 020 device-token path resolves the same plane).
  { method: "GET", path: "/api/v1/sync/status" },
  { method: "GET", path: "/api/v1/sync/pull" },
  { method: "POST", path: "/api/v1/sync/push" },
  { method: "POST", path: "/api/v1/sync/pull/ack" },
  { method: "POST", path: "/api/v1/sync/push/ack" },
  // PHASE-052 (W-47 — T-06): the deep-link PREVIEW self plane — the link's
  // own user reads their own act surface (the notifications self-plane
  // pattern; the token's actor-mismatch floor still compares the session
  // against the link's bound user — the typed refusal, never a stale
  // form). The act itself is permission-guarded in ROUTE_PERMISSIONS
  // above (workflow.approve).
  { method: "GET", path: "/api/v1/workflow/act" },
  // PHASE-052 (W-47 — T-08, D-11): the tasks lane's self plane — the
  // document-linked tasks ARE the workflow_step_instances (type TASK —
  // no seventh table); the list is the caller's own PENDING TASK steps
  // and the completion write-back is the step's own ACTED stamp (the
  // actor law is the engine's own floor — the assignee or their active
  // delegate — never a role key; every authenticated user works their
  // own lane, the notifications self-plane pattern). Feature-gated at
  // the controller on `workflow.tasks` (D-04).
  { method: "GET", path: "/api/v1/workflow/tasks" },
  { method: "POST", path: "/api/v1/workflow/tasks/:id/complete" },
  // PHASE-057 (W-127 — T-12; D-10): the saved views' self plane — the
  // per-user named URL-filter sets on list surfaces and builder reports
  // (private by default, explicitly shareable). Every authenticated user
  // manages their own rows (the notifications self-plane pattern — the
  // matrix carries no permission key for self resources); the per-user
  // isolation is the seam's own WHERE (own rows + explicitly shared rows
  // only) and the surfaces the views navigate enforce their own gates —
  // THE VIEW ONLY WRITES THE URL, NEVER THE BOARD. Feature-gated at the
  // controller on `analytics.self_service` (the workflow/tasks
  // precedent). SESSION_ROUTES 31 → 35.
  { method: "POST", path: "/api/v1/analytics/views" },
  { method: "GET", path: "/api/v1/analytics/views" },
  { method: "PATCH", path: "/api/v1/analytics/views/:id" },
  { method: "DELETE", path: "/api/v1/analytics/views/:id" },
  // PHASE-059 (W-164 — T-12, D-13, dated 2026-12-10): THE SYSTEM-HEALTH
  // PANEL — the tenant plane's ONE derived read (the phase doc §4/T-12:
  // «System health panel for tenant admins (job lag, queue depth,
  // incident notices) — no cross-tenant internals»). The BR-039
  // derived-only pattern (matrix §3.35's own letter: «the tenant-facing
  // health panel + the own-quota reads ride SESSION_ROUTES — every
  // tenant member reads their own aggregate; NO permission key, NO
  // platform leak»): the payload derives ENTIRELY from the caller's own
  // session — the queues' honest aggregate (the boss catalog's own
  // per-queue vitals: pending depth, active count, failed count, the
  // oldest-pending age — NO payload body, NO tenant axes, NO per-tenant
  // breakdowns), the ACTIVE published incident notices (the 0198
  // public-lane floor re-proven at this read), and the CALLING tenant's
  // own quota usage (never another tenant's row; the honest null when no
  // row is provisioned). Reads carry no audit row (the SLO precedent).
  // SESSION_ROUTES 41 → 42.
  { method: "GET", path: "/api/v1/tenancy/system-health" },
];

/**
 * Public (pre-auth) routes — login/refresh are ALSO exempt from the
 * Idempotency-Key requirement (IDEMPOTENCY §1.5: session-creating endpoints
 * legitimately create new state per execution).
 */
export const PUBLIC_ROUTES: readonly { method: string; path: string }[] = [
  { method: "POST", path: "/api/v1/identity/sessions" },
  // PHASE-062 (W-211 — T-03): the login screen's pre-auth branding
  // summary — public-safe fields ONLY (the logo reference, the two
  // accents, the tagline — never secrets; the tenants table carries no
  // slug axis, the branded login link carries the tenant's own name).
  // PUBLIC_ROUTES 32 → 33.
  { method: "GET", path: "/api/v1/ux/branding/public" },
  { method: "POST", path: "/api/v1/identity/sessions/refresh" },
  { method: "POST", path: "/api/v1/identity/password-resets" },
  { method: "PUT", path: "/api/v1/identity/password-resets/:token" },
  { method: "GET", path: "/api/v1/identity/invitations/accept" },
  { method: "POST", path: "/api/v1/identity/invitations/accept" },
  // PHASE-024 T4: the MFA enrollment bootstrap — the login discipline
  // re-verified for the 15-minute enrollment-only session (session-creating
  // like login: Idempotency-exempt by the same §1.5 reading).
  { method: "POST", path: "/api/v1/identity/mfa/bootstrap" },
  // PHASE-004: public registration (rate-limited inside the service).
  { method: "GET", path: "/api/v1/platform/register/options" },
  { method: "POST", path: "/api/v1/platform/register" },
  // PHASE-014: the pricing page data (rate-limited; tenant-data-free) and
  // the provider webhook (signature-verified — the provider cannot hold a
  // session; the HMAC + timestamp window ARE the authentication).
  { method: "GET", path: "/api/v1/public/plans" },
  { method: "POST", path: "/api/v1/platform/billing/webhook" },
  // PHASE-020 (MASTER-PLAN §8 row 7): the device refresh-token exchange —
  // the bearer refresh token in the body IS the credential (the login
  // pattern: no session can exist before credentials rotate); rotation is
  // idempotent by token, so the Idempotency-Key exemption applies too.
  { method: "POST", path: "/api/v1/devices/:id/refresh" },
  // PHASE-021 DR-P21-01 (MASTER-PLAN §1 item 2): the enrollment bootstrap
  // exchange — the one-time enrollment secret register returned IS the
  // credential (the same login pattern; the sha256 proof in the body clears
  // devices.device_key_hash on success, so replay is impossible and the
  // Idempotency-Key exemption applies like refresh).
  { method: "POST", path: "/api/v1/devices/:id/enroll" },
  // PHASE-038 (P-05): the supplier-portal quote submission — the invitation
  // token IS the credential (the enrollment/refresh login pattern verbatim;
  // the SECURITY DEFINER projection resolves it pre-GUC, then the service
  // re-validates under RLS). Rate-limited + audited by the controller; the
  // full portal (060) shares this surface.
  { method: "POST", path: "/api/v1/portal/rfqs/:rfqId/quotes" },
  // PHASE-039 (L1-11): the collection-agency callback — the agency's
  // callback token IS the credential (the supplier-portal pattern verbatim;
  // erp.portal_resolve_agency_token resolves it pre-GUC, then the service
  // re-validates under RLS). Fixed-window rate-limited (10/min per token
  // hash) + audited by the controller.
  { method: "POST", path: "/api/v1/portal/collection-agencies/callback" },
  // PHASE-055 (W-87 — T-07, D-11, dated 2026-12-05): the OpenAPI
  // document's own serving route — PRE-AUTH read-only by design (the
  // discovery document is public: the routes it DESCRIBES still require
  // a key, the document itself carries no tenant data; the public auth
  // guard exempts this exact path before the key requirement). Declared
  // explicitly here — never an implicit exemption (the pre-auth surface
  // is registry-declared, the same discipline as every pre-auth row).
  { method: "GET", path: "/api/public/v1/openapi.json" },
  // PHASE-056 (W-100 — T-05, D-09, dated 2026-12-06): the hosted-checkout
  // redirect — the payer-facing public GET. The 64-hex link token IS the
  // credential (the invitation-token/agency-callback pattern verbatim: the
  // payer holds no session and no key; the token is GLOBALLY unique +
  // unguessable — one presented token resolves to exactly one row through
  // the 0170 SECURITY DEFINER projection, pre-GUC), and the response is a
  // 302 to THE PROVIDER'S hosted page (the PCI scope stays out — no card
  // data ever transits the platform; the customer-portal payment surfaces
  // are 060's fence, honored). The typed refusals render unknown, malformed
  // and foreign tokens IDENTICALLY (no existence oracle — A7 parity).
  { method: "GET", path: "/api/v1/pay/pl/:token" },
  // PHASE-056 (W-101 — T-06, D-07, dated 2026-12-06): the inbound provider
  // webhook — `POST /api/v1/payments/webhooks/:provider` — PUBLIC by
  // necessity (a payment provider cannot hold a session; the platform's
  // own documented HMAC signature + the ±300s timestamp window ARE the
  // authentication — the PHASE-014 billing-webhook precedent verbatim).
  // Idempotency-exempt per IDEMPOTENCY §1.5's provider-delivery class:
  // duplicate deliveries are deduplicated by the (provider_id,
  // provider_event_id) unique BEFORE processing — INV-041's own floor
  // (the re-delivery re-reads the recorded outcome, never re-posts).
  { method: "POST", path: "/api/v1/payments/webhooks/:provider" },
  // PHASE-057 (W-126 — T-11, D-11 — the acceptance #7 public resolve;
  // dated 2026-12-08): the anonymous reader's share resolution — GET
  // /api/v1/public/analytics/shares/:token — PUBLIC by design (the
  // presented 64-hex token IS the credential — the invitation-token /
  // hosted-checkout pattern verbatim: the reader holds no session and no
  // key; the service hashes it, the 0181 SECURITY DEFINER projection
  // resolves the exact hash pre-GUC, the expiry/revocation floors stay
  // at the service — revoked/expired/unknown/malformed render the
  // IDENTICAL 404, no existence oracle). The resolve NEVER mutates
  // anything (the read-only render under the share's own tenant, RLS).
  { method: "GET", path: "/api/v1/public/analytics/shares/:token" },
  // PHASE-058 (W-135 — T-03, CR-28/H-20/IN-28, dated 2026-12-08): the SSO
  // login integration's TWO public routes (the pre-session class — matrix
  // §3.34's own route-plane reading; the callback resolves the tenant +
  // configuration BEFORE any session exists). The login redirect: the
  // email's domain resolves the tenant + its ACTIVE configuration through
  // the 0188 definer projection (the presented domain is the resolver —
  // the email-first login surface); the single-use state is the anti-
  // replay credential's own carrier. The callback: the SPA relay contract
  // (`{ samlResponse, relayState }` or `{ code, state }` — the state pops
  // single-use, the assertion verifies STRICTLY — samlify's signature/
  // audience/window path + openid-client's iss·aud·exp·iat·nonce + PKCE),
  // then the D-04 account-linking/JIT policy + the session issuance
  // through the SAME SessionService the password login rides. Both routes
  // rate-limited per-IP (the LOGIN_LIMITER's own class). Idempotency-exempt
  // per the login class (the session-creating shape). PUBLIC_ROUTES
  // 19 → 21.
  { method: "GET", path: "/api/v1/identity/sso/login" },
  { method: "POST", path: "/api/v1/identity/sso/callback" },
  // PHASE-058 (W-138 — T-06, D-07 — the login flow's own arm): the
  // passkey ASSERTION OPTIONS — the pre-session class (discoverable
  // credentials: the options disclose NO user identity — the resident
  // key resolves the user at verification, never at options time; the
  // single-use challenge is the only server state). Rate-limited per-IP
  // through the LOGIN_LIMITER's own class (the sso-login pair's
  // discipline — a challenge flood never enumerates anything). The
  // assertion itself rides the LOGIN request body (the MFA gate's
  // passkey arm — a passkey satisfies MFA exactly as TOTP does).
  // PUBLIC_ROUTES 21 → 22.
  { method: "POST", path: "/api/v1/identity/passkeys/assertion-options" },
  // PHASE-059 (W-162 — T-10, CR-29/PL-19, D-10/D-01 — the acceptance #5
  // public arm; dated 2026-12-10): the public status page's ONE read —
  // GET /api/v1/public/status — the pre-session class (the pricing-page
  // pattern verbatim: public, bilingual, rate-limited, tenant-data-free;
  // the anonymous reader holds no session and no key). The page reads
  // ONLY the published rows through the 0198 SECURITY DEFINER
  // projections (the show_publicly floor AT the function — a dark
  // component or an internal incident NEVER renders; the P-T1/P-T2
  // isolation arms prove the direct reads stay 0 rows). The incident
  // feed accepts MANUAL ENTRY now (the platform.status console) and the
  // 055 event/webhook feed when present — the §3 soft-edge degradation
  // disclosed at the controller. PUBLIC_ROUTES 22 → 23.
  { method: "GET", path: "/api/v1/public/status" },
  // PHASE-059 (W-163 — T-11, CR-29/PL-20, D-11/D-12 — the acceptance
  // #5's support + KB arms; dated 2026-12-10): the public trust
  // surfaces' SEVEN public rows — the support portal's in-house
  // ANTI-BOT challenge (the signed-timestamp token — HMAC-SHA256, the
  // 10-minute window; NO third-party JS on the public plane, the
  // hosted-captcha upgrade stays a config decision, disclosed), the
  // ticket SUBMISSION (the challenge + the honeypot + the per-IP
  // limiter — the show-once thread token returned ONCE, stored ONLY as
  // its sha256), the thread READ + the requester REPLY (the 64-hex
  // token IS the credential — the invitation/hosted-checkout pattern
  // verbatim; the 0199 definer projections carry the SPAM moderation
  // floor — unknown/malformed/spam render the IDENTICAL 404, A7
  // parity), the KB list + article (the published-only read — a DRAFT
  // or ARCHIVED article NEVER renders; the view counter is the KB's
  // own designed axis), and the helpful VOTE (the reader's own, the
  // 0193 comment's law — rate-limited, the A7 no-op parity). Every
  // row rate-limited (the public-plans precedent). PUBLIC_ROUTES
  // 23 → 30.
  { method: "GET", path: "/api/v1/public/support/challenge" },
  { method: "POST", path: "/api/v1/public/support/tickets" },
  { method: "GET", path: "/api/v1/public/support/tickets/:token" },
  { method: "POST", path: "/api/v1/public/support/tickets/:token/messages" },
  { method: "GET", path: "/api/v1/public/support/kb" },
  { method: "GET", path: "/api/v1/public/support/kb/:slug" },
  { method: "POST", path: "/api/v1/public/support/kb/:slug/helpful" },
  // PHASE-060 (W-186 — T-13, dated 2026-12-12): THE CUSTOMER PORTAL'S ONE
  // PUBLIC SURFACE — POST /api/v1/portal/login (the contact-scoped login;
  // the 0188/0198 public-resolution precedent: the presented
  // "{salt}.{secret}" credential resolves through the 0211 SECURITY
  // DEFINER probe — the hashed-token lookup, the 0058 agency-callback
  // class; per-IP rate-limited through the login limiter's own Map
  // pattern). The session routes NEVER join here — they resolve their
  // OWN Bearer plane (the SCIM class: portal token ≠ staff session, ≠
  // device JWT — its own HMAC domain; the staff route table is
  // unreachable from the portal plane). PUBLIC_ROUTES 30 → 31.
  { method: "POST", path: "/api/v1/portal/login" },
  // PHASE-061 (W-199 — T-07, dated 2026-12-13): THE EXTERNAL-POS ORDER
  // PUSH — POST /api/v1/pos/external/orders (the acceptance #5's own
  // route; the 055 api-keys public floor verbatim): the presented
  // `pos_live_…` token IS the credential — a third-party register holds
  // no session and no staff identity; the 0217 SECURITY DEFINER
  // projection resolves the exact SHA-256 hash pre-GUC, then the
  // service re-validates under RLS (the tenant GUC from the resolution's
  // own OUTPUT). The typed refusals render identically at the credential
  // plane (POS_TOKEN_INVALID generic — no existence oracle, A7 parity);
  // the per-token numeric rate window + the orders:push scope floor +
  // the per-action feature re-read live at the endpoint. THE
  // IDEMPOTENCY CARVE-OUT (the dated amendment, disclosed below at
  // isIdempotencyExempt): this public POST is an ORDER WRITE, never the
  // session-creating §1.5 class — the global POST guard's
  // Idempotency-Key requirement rides it. PUBLIC_ROUTES 31 → 32.
  { method: "POST", path: "/api/v1/pos/external/orders" },
  // PHASE-064 (W-255 — the plan-own R-15 wave, dated 2026-12-17): the
  // invoice-by-email intake webhook — `POST /api/v1/ai/intake/email` —
  // PUBLIC by necessity (an email provider cannot hold a session; the
  // presented HMAC-SHA256 signature over the raw body with the
  // platform-level AI_INTAKE_WEBHOOK_SECRET IS the authentication —
  // the PHASE-014 billing-webhook precedent verbatim, D-09 THE INTAKE
  // LAW: THE ONE PUBLIC widening this phase, disclosed at the master
  // plan's own D-09/D-15 and here). The tenant resolution rides the
  // intake address's embedded uuid (the honest v1 reading), the
  // ai.ocr entitlement + the opt-in/cap guardrails live INSIDE the
  // service after the signature verifies, spam/bounce/no-attachment
  // deliveries are logged + dropped (never a guessed invoice), and
  // every disposition shape renders the identical 202-style envelope —
  // no tenant-existence oracle, the address space is not enumerable.
  // Idempotency-exempt per IDEMPOTENCY §1.5's provider-delivery class
  // (a duplicate delivery stages a second SUGGESTION row — never a
  // financial write; the review board's human gate disposes of both).
  // PUBLIC_ROUTES 33 → 34; ROUTE_PERMISSIONS UNCHANGED (1,781 — a
  // public row is not a permission row).
  { method: "POST", path: "/api/v1/ai/intake/email" },
  // PHASE-065 (W-271 — T-04, dated 2026-12-17): THE PARTNER PORTAL'S
  // ONE PUBLIC SURFACE — POST /api/v1/partner/login (the reseller's
  // scoped login; the 060 customer-portal precedent EXACTLY — D-09:
  // the presented "{salt}.{secret}" credential resolves through the
  // platform-UoW probe [partner_accounts is a platform-scoped register
  // — the 0193 law — so the platform UoW IS the pre-session read path,
  // disclosed at the partner-portal service]; a SUSPENDED/RETIRED
  // partner NEVER logs in — the shape-uniform typed refusal, no
  // oracle; per-IP rate-limited through the portal LOGIN_LIMITER's
  // own Map class). The session routes NEVER join here — they resolve
  // their OWN Bearer plane (the SCIM class: partner token ≠ staff
  // session, ≠ device JWT, ≠ customer-portal session — its own HMAC
  // domain "partner-session:"; the staff route table is unreachable
  // from the partner plane; the permissions guard's session-only path
  // admits the controller's OWN token resolution, the portal's own
  // standing). Idempotency-exempt per §1.5's session-creating class
  // (the PUBLIC_ROUTES blanket — the portal login's own lane).
  // PUBLIC_ROUTES 34 → 35; ROUTE_PERMISSIONS UNCHANGED (1,800 — the
  // partner plane carries no permission key, the master plan's D-09).
  { method: "POST", path: "/api/v1/partner/login" },
  // PHASE-065 (W-278 — T-11, D-17/D-18, dated 2026-12-18): THE PUBLIC
  // CHANGELOG FEED — GET /api/v1/public/changelog (the published-only
  // anonymous read over the platform tenant's own 062 changelog_entries
  // rows — the 0246 SECURITY DEFINER projection, the 0198/0199
  // public-lane precedent class verbatim: a DRAFT or UNPUBLISHED entry
  // NEVER renders; another tenant's rows are structurally invisible; the
  // limit clamped 1–100 at the seam and re-clamped IN-FUNCTION; the read
  // rate-limited per-IP at the controller). The D-17 five's FIRST
  // landing, disclosed here per row (the trust center + the legal
  // library ride STATIC web pages — no API rows). PUBLIC_ROUTES 35 → 36.
  { method: "GET", path: "/api/v1/public/changelog" },
  // PHASE-065 (W-279 — T-12, D-17/D-19, dated 2026-12-18): THE PUBLIC
  // FEATURE-REQUEST TRIO — the voting board's anonymous lane, all
  // through the 0247 SECURITY DEFINER functions (the 059 support-portal
  // precedent's own anti-abuse arms: every input-accepting route
  // rate-limited per-IP + HONEYPOTTED at the zod seam; the voter
  // fingerprint is the edge-hashed SHA-256 of IP + UA + day — no raw PII
  // ever stored; the unknown/hidden/declined vote renders the
  // IDENTICAL no-op — A7 parity, no existence oracle):
  // GET /api/v1/public/feature-requests — the board (the visible
  // statuses ONLY — a HIDDEN or DECLINED row NEVER renders; the
  // vote-rank order); POST /api/v1/public/feature-requests — the
  // honeypotted submit (one OPEN row, the bilingual-capped title/body);
  // POST /api/v1/public/feature-requests/:id/votes — the fingerprint-
  // deduped vote (ONE vote per request per fingerprint inside the
  // function's own transaction; the maintained vote_count aggregate).
  // PUBLIC_ROUTES 36 → 39 — THE D-17 FIVE COMPLETE (the partner login +
  // the changelog feed + this trio; the trust center + the legal
  // library ride STATIC web pages — no API rows, per D-17's own letter).
  { method: "GET", path: "/api/v1/public/feature-requests" },
  { method: "POST", path: "/api/v1/public/feature-requests" },
  { method: "POST", path: "/api/v1/public/feature-requests/:id/votes" },
];

/** Routes whose POSTs require an Idempotency-Key header (IDEMPOTENCY §1). */
export function isIdempotencyExempt(method: string, path: string): boolean {
  // PHASE-061 (W-199 — T-07, dated 2026-12-13): THE HONEST CARVE-OUT — the
  // external-POS order push rides PUBLIC_ROUTES (the presented token IS
  // the credential) but is an ORDER WRITE, never the §1.5
  // session-creating/provider-delivery class the blanket exemption was
  // sized for: the global POST guard's Idempotency-Key requirement rides
  // it (the D-07 letter — "Idempotency-Key REQUIRED (the global POST
  // guard)"; the replay itself is the INV-013 (terminal, external
  // receipt number) pair at the submit seam). The first public route to
  // carry the carve-out — disclosed here, never a silent exception.
  if (method === "POST" && pathMatches("/api/v1/pos/external/orders", path)) {
    return false;
  }
  return PUBLIC_ROUTES.some(
    (route) => route.method === method && (route.path.endsWith(":token") || pathMatches(route.path, path)),
  );
}

/**
 * PHASE-024 (R-04): true when (method, path) is a PUBLIC_ROUTES row — the
 * anonymous surface the per-tenant burst limiter must skip (those requests
 * carry no tenant budget; the login/reset limiters own them). Reuses the
 * registry rows (incl. `:param` matching) instead of re-listing paths.
 */
export function isPublicRoute(method: string, path: string): boolean {
  return PUBLIC_ROUTES.some((route) => route.method === method && pathMatches(route.path, path));
}

/** PHASE-055 (W-89 — T-09): exported for the public mirror's own
 * resolver — the `:param` segment law shared by the guard + the
 * public twin matching (never a second matcher).
 */
export function pathMatches(pattern: string, path: string): boolean {
  const patternParts = pattern.split("/").filter(Boolean);
  const pathParts = path.split("/").filter(Boolean);
  if (patternParts.length !== pathParts.length) {
    return false;
  }
  return patternParts.every((part, index) => part.startsWith(":") || part === pathParts[index]);
}

/** Route matching helper shared by guard + checklist test. */
export function routeMatches(rule: RoutePermissionRule, method: string, path: string): boolean {
  return rule.method === method && pathMatches(rule.path, path);
}
