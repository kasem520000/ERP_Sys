import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  char,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * PHASE-002 infrastructure + PHASE-003 identity cluster (ADR-0004/0005,
 * DATABASE_CONVENTIONS §3–5; TABLES/tenancy-identity.md).
 *
 * Only infrastructure exists at this phase: the minimal `tenants` row (full
 * profile arrives with PHASE-004) and the append-only `audit_events` trail.
 * The PHASE-003 identity tables mirror migration `0003_identity_core.sql`
 * (sync rule, docs/database/README.md). Every tenant-owned table carries
 * `tenant_id uuid not null`, RLS policies, and `FORCE ROW LEVEL SECURITY` —
 * enforced by `scripts/check-rls.ts` in CI. Global/user-owned tables
 * (`users`, `permissions`, `sessions`, `devices`, `mfa_factors`) carry no
 * tenant RLS by design (PHASE-003 §4: service-mediated, permission-checked).
 */

/** Standard columns (DATABASE_CONVENTIONS §5). */
const standardColumns = {
  id: uuid("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull(),
  version: integer("version").notNull().default(1),
} as const;

/**
 * PHASE-002 minimal tenant row: id, name (bilingual per conventions §4), status.
 * The full tenant profile (currency, country, timezone, industry template,
 * deleted_at) arrives with PHASE-003 per the phase plan §2 item 5.
 *
 * RLS: `tenant_isolation` policy via `erp.current_tenant_id()` plus the
 * platform-scope GUC path for admin-plane access (TENANT_ISOLATION §3.2).
 */
export const tenants = pgTable(
  "tenants",
  {
    ...standardColumns,
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    status: text("status").notNull().default("ACTIVE"),
    // PHASE-004 profile expansion (migration 0006; TABLES/tenancy-identity.md)
    baseCurrency: varchar("base_currency", { length: 3 }).notNull(),
    countryCode: varchar("country_code", { length: 2 }).notNull(),
    timezone: text("timezone").notNull().default("UTC"),
    industryTemplateKey: text("industry_template_key"),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "string" }),
    // PHASE-024 (migration 0036; Journey H guardrail): the platform-level
    // legal-hold flag — blocks the offboarding purge of a tenant held for
    // investigation (security sign-off required; INCIDENT_RESPONSE).
    legalHold: boolean("legal_hold").notNull().default(false),
    // PHASE-040 (migration 0060; OA-05): the SANDBOX plane — platform-
    // provisioned, time-boxed (sandbox_expires_at), quota-capped
    // (sandbox_max_users), never a consolidation member; plus the demo-seed
    // idempotency markers (TB-19/TB-20).
    kind: text("kind").notNull().default("STANDARD"),
    sandboxExpiresAt: timestamp("sandbox_expires_at", { withTimezone: true, mode: "string" }),
    sandboxMaxUsers: integer("sandbox_max_users"),
    sandboxOwnerEmail: text("sandbox_owner_email"),
    demoSeededAt: timestamp("demo_seeded_at", { withTimezone: true, mode: "string" }),
    demoTemplate: text("demo_template"),
    demoSeedHash: text("demo_seed_hash"),
  },
  (table) => [index("ix_tenants_status").on(table.status)],
);

/**
 * Append-only audit trail (TENANT_ISOLATION, OBSERVABILITY §Audit vs telemetry;
 * INV-003 substrate). UPDATE/DELETE are denied by both grants and the
 * `erp.audit_events_guard()` trigger — enforced by attack tests A1–A5/A10.
 *
 * `actor_id`/`device_id` have no FK until users (PHASE-003) and devices
 * (PHASE-020) exist — expand-phase pattern (MIGRATION_STRATEGY §3).
 */
export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").primaryKey(),
    // PHASE-004: NULL carries platform-scope rows (migration 0006 widening).
    tenantId: uuid("tenant_id"),
    actorId: uuid("actor_id"),
    // PHASE-055 (W-92 — migration 0164): the KEY-actor axis — a
    // key-principal write's trail names the KEY (the composite FK to
    // api_keys; actor_id stays the USER axis, the users FK holds).
    actorApiKeyId: uuid("actor_api_key_id"),
    // PHASE-058 (W-136 — T-04, migration 0190): the SCIM-TOKEN-actor
    // axis — a provisioning write's trail names the TOKEN (the composite
    // FK to scim_tokens; the 0164 key-actor precedent, the same law for
    // the SCIM credential class).
    actorScimTokenId: uuid("actor_scim_token_id"),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
    correlationId: uuid("correlation_id"),
    deviceId: uuid("device_id"),
    at: timestamp("at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    // PHASE-004 (matrix §3.10/§7): true on every platform-admin-path action.
    viaPlatformAdmin: boolean("via_platform_admin").notNull().default(false),
  },
  (table) => [
    index("ix_audit_events_tenant_at").on(table.tenantId, table.at),
    index("ix_audit_events_tenant_entity_at").on(
      table.tenantId,
      table.entityType,
      table.entityId,
      table.at,
    ),
    index("ix_audit_events_tenant_key_actor_at").on(
      table.tenantId,
      table.actorApiKeyId,
      table.at,
    ),
  ],
);

/**
 * PHASE-003 identity cluster (TABLES/tenancy-identity.md; migration 0003).
 * users/permissions/sessions/devices/mfa_factors: global or user-owned — no
 * tenant RLS (service-mediated, permission-checked). roles/role_permissions
 * carry the documented template-variant RLS policy; memberships/invitations
 * the standard macro policy.
 */
export const users = pgTable(
  "users",
  {
    ...standardColumns,
    email: text("email").notNull(),
    phone: text("phone"),
    fullName: text("full_name").notNull(),
    passwordHash: text("password_hash").notNull(),
    status: text("status").notNull().default("PENDING"),
    locale: text("locale").notNull().default("ar"),
    failedLoginCount: integer("failed_login_count").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true, mode: "string" }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [index("ix_users_status").on(table.status)],
);

export const permissions = pgTable(
  "permissions",
  {
    key: text("key").primaryKey(),
    module: text("module").notNull(),
    description: text("description").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("ix_permissions_module").on(table.module)],
);

export const roles = pgTable(
  "roles",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id"),
    key: text("key").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    isSystem: boolean("is_system").notNull().default(false),
  },
  (table) => [index("ix_roles_tenant").on(table.tenantId)],
);

export const rolePermissions = pgTable(
  "role_permissions",
  {
    roleId: uuid("role_id").notNull(),
    tenantId: uuid("tenant_id"),
    permissionId: text("permission_id").notNull(),
    grantedAt: timestamp("granted_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    grantedBy: uuid("granted_by"),
  },
  (table) => [index("ix_role_permissions_tenant").on(table.tenantId)],
);

export const memberships = pgTable(
  "memberships",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    userId: uuid("user_id").notNull(),
    roleId: uuid("role_id").notNull(),
    branchScope: uuid("branch_scope").array(),
    status: text("status").notNull().default("ACTIVE"),
  },
  (table) => [
    index("ix_memberships_tenant_user").on(table.tenantId, table.userId),
    index("ix_memberships_user").on(table.userId),
  ],
);

export const devices = pgTable(
  "devices",
  {
    ...standardColumns,
    userId: uuid("user_id").notNull(),
    platform: text("platform").notNull(),
    name: text("name"),
    // PHASE-021 DR-P21-01 (migration 0032): nullable — NULL is the one-time
    // enrollment proof's "consumed" state (cleared by the enroll exchange);
    // every registration still writes the sha256 hash.
    deviceKeyHash: text("device_key_hash"),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true, mode: "string" }),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "string" }),
    // PHASE-016 narrow pos-terminal slice (SYNC_PROTOCOL §11): capability
    // scoping + terminal binding (no tenant_id — devices stays
    // service-mediated, PHASE-003 §4; tenant resolves via the terminal).
    capabilities: jsonb("capabilities"),
    terminalId: uuid("terminal_id"),
    // PHASE-020 registry widening (migration 0029; MASTER-PLAN §3/§9): the
    // device class drives feed groups + capability scoping (platform stays
    // for 003 compat); contract_version pins the wire protocol the device
    // speaks; attestation_* is the ed25519 challenge substrate; trust_flags
    // the audited admin plane; last_pull_at/last_push_at the outbox-lag
    // gauges; data_expires_at the lost-device remote expiry.
    contractVersion: text("contract_version"),
    deviceClass: text("device_class"),
    attestationPublicKey: text("attestation_public_key"),
    attestationNonce: text("attestation_nonce"),
    attestedAt: timestamp("attested_at", { withTimezone: true, mode: "string" }),
    trustFlags: jsonb("trust_flags").notNull().default(sql`'{}'::jsonb`),
    lastPullAt: timestamp("last_pull_at", { withTimezone: true, mode: "string" }),
    lastPushAt: timestamp("last_push_at", { withTimezone: true, mode: "string" }),
    dataExpiresAt: timestamp("data_expires_at", { withTimezone: true, mode: "string" }),
    // PHASE-022 · DR-P22-05a (migration 0033): the personal-account device's
    // linked partner — the server-side partner scope for the personal pull
    // feeds (statements / sales_invoices / receipts / notifications). Nullable
    // plain uuid (devices is service-mediated, no cross-plane FK); NULL = no
    // linkage → the personal pull serves an empty partner scope (fail closed).
    linkedPartnerId: uuid("linked_partner_id"),
  },
  (table) => [index("ix_devices_device_class").on(table.deviceClass)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull(),
    tokenHash: text("token_hash").notNull(),
    activeTenantId: uuid("active_tenant_id"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "string" }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "string" }),
    ip: varchar("ip", { length: 45 }),
    deviceId: uuid("device_id"),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    // PHASE-024 (migration 0036; ADR-0015 §4 enforcement): TRUE on every
    // normal session; FALSE only on the 15-minute enrollment-bootstrap
    // session issued when policy mandates MFA and the user has no confirmed
    // factor — the session middleware restricts it to the MFA endpoints.
    mfaGatePassed: boolean("mfa_gate_passed").notNull().default(true),
  },
  (table) => [
    index("ix_sessions_user_expires").on(table.userId, table.expiresAt),
    index("ix_sessions_active_tenant").on(table.activeTenantId),
  ],
);

export const mfaFactors = pgTable(
  "mfa_factors",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull(),
    kind: text("kind").notNull().default("TOTP"),
    secretEnc: text("secret_enc").notNull(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true, mode: "string" }),
    enrolledAt: timestamp("enrolled_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true, mode: "string" }),
    recoveryCodesHash: text("recovery_codes_hash").array(),
  },
  (table) => [index("ix_mfa_factors_user").on(table.userId)],
);

export const invitations = pgTable(
  "invitations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    email: text("email").notNull(),
    roleId: uuid("role_id").notNull(),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "string" }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: "string" }),
    status: text("status").notNull().default("PENDING"),
    invitedBy: uuid("invited_by").notNull(),
  },
  (table) => [index("ix_invitations_tenant_status").on(table.tenantId, table.status)],
);

// ---------------------------------------------------------------------------
// PHASE-004 tenancy provisioning cluster (migrations 0006–0008;
// TABLES/tenancy-identity.md + TABLES/core-accounting.md).
// ---------------------------------------------------------------------------

/** Global reference: ISO-4217 currencies (no tenant_id, no RLS — read-only). */
export const currencies = pgTable("currencies", {
  code: varchar("code", { length: 3 }).primaryKey(),
  name: text("name").notNull(),
  nameAr: text("name_ar").notNull(),
  minorUnits: integer("minor_units").notNull().default(2),
  symbol: text("symbol"),
  isActive: boolean("is_active").notNull().default(true),
});

/** Global reference: in-scope countries + display defaults. */
export const countries = pgTable("countries", {
  code: varchar("code", { length: 2 }).primaryKey(),
  name: text("name").notNull(),
  nameAr: text("name_ar").notNull(),
  defaultLocale: text("default_locale").notNull().default("ar"),
  currencyCode: varchar("currency_code", { length: 3 }).notNull(),
  dateFormat: text("date_format").notNull().default("dd/MM/yyyy"),
  timeZone: text("time_zone").notNull().default("UTC"),
  isActive: boolean("is_active").notNull().default(true),
});

/** Global reference: industry-template index (list only; engine = PHASE-015). */
export const industryTemplates = pgTable("industry_templates", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  nameAr: text("name_ar").notNull(),
  version: text("version").notNull().default("1.0.0"),
  manifest: jsonb("manifest").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  // PHASE-015 (migration 0022): registry lifecycle (ACTIVE/DRAFT/RETIRED).
  status: text("status").notNull().default("ACTIVE"),
});

/** Global reference: default bilingual CoA template (CHART_OF_ACCOUNTS §3). */
export const chartOfAccountsTemplate = pgTable("chart_of_accounts_template", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  nameAr: text("name_ar").notNull(),
  type: text("type").notNull(),
  isGroup: boolean("is_group").notNull().default(false),
  parentCode: text("parent_code"),
  purposeKey: text("purpose_key"),
});

/** Operating units (tenant-owned, macro RLS; deactivate — never delete). */
export const branches = pgTable(
  "branches",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    address: jsonb("address"),
    isActive: boolean("is_active").notNull().default(true),
    // PHASE-006 (migration 0009): BR-003 "branch default list" level.
    defaultPriceListId: uuid("default_price_list_id"),
  },
  (table) => [
    index("ix_branches_tenant").on(table.tenantId),
    uniqueIndex("uq_branches_tenant_code").on(table.tenantId, table.code),
  ],
);

/** Typed key-value tenant settings (L5; macro RLS). */
export const tenantSettings = pgTable(
  "tenant_settings",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    key: text("key").notNull(),
    value: jsonb("value").notNull(),
    updatedBy: uuid("updated_by"),
  },
  (table) => [
    index("ix_tenant_settings_tenant").on(table.tenantId),
    uniqueIndex("uq_tenant_settings_tenant_key").on(table.tenantId, table.key),
  ],
);

/** Platform-level subscription plans (RLS: tenant read + platform write path). */
export const plans = pgTable(
  "plans",
  {
    ...standardColumns,
    key: text("key").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull(),
    priceAmount: numeric("price_amount", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    billingPeriod: text("billing_period").notNull().default("MONTHLY"),
    limits: jsonb("limits").notNull(),
    featureKeys: text("feature_keys").array().notNull(),
    isActive: boolean("is_active").notNull().default(true),
    // PHASE-014 marketing surface (migration 0021) — the pricing page
    // renders from these rows only; prices stay PLACEHOLDER (OQ-002).
    positioning: jsonb("positioning"),
    annualPriceAmount: numeric("annual_price_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    highlight: boolean("highlight").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    // PHASE-024 (migration 0036; ADR-0015 §4 "mandatory-able per role/plan"):
    // the plan-level MFA policy — role keys for which TOTP is mandatory.
    // Stays '{}' on every seeded plan (expand-contract: opt-in behavior
    // until a plan or tenant turns a policy on).
    mfaRequiredRoleKeys: text("mfa_required_role_keys").array().notNull().default([]),
  },
  (table) => [uniqueIndex("uq_plans_key").on(table.key)],
);

/** Tenant plan assignment (minimal — billing columns land PHASE-014). */
export const subscriptions = pgTable(
  "subscriptions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    planId: uuid("plan_id").notNull(),
    status: text("status").notNull().default("ACTIVE"),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    providerRef: text("provider_ref"),
    // PHASE-014 lifecycle columns (migration 0021): trial/grace windows,
    // dunning, provider refs, pending downgrade, journey completion.
    provider: text("provider"),
    providerCheckoutRef: text("provider_checkout_ref"),
    providerSubscriptionRef: text("provider_subscription_ref"),
    providerCustomerRef: text("provider_customer_ref"),
    trialEndsAt: timestamp("trial_ends_at", { withTimezone: true, mode: "string" }),
    graceEndsAt: timestamp("grace_ends_at", { withTimezone: true, mode: "string" }),
    dunningStep: integer("dunning_step").notNull().default(0),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    pendingPlanId: uuid("pending_plan_id"),
    journeyCompletedAt: timestamp("journey_completed_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [index("ix_subscriptions_tenant").on(table.tenantId)],
);

/** Materialized feature grants (macro RLS; upserted by the entitlement service). */
export const entitlements = pgTable(
  "entitlements",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    featureKey: text("feature_key").notNull(),
    source: text("source").notNull().default("PLAN"),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    index("ix_entitlements_tenant").on(table.tenantId),
    uniqueIndex("uq_entitlements_tenant_feature").on(table.tenantId, table.featureKey),
  ],
);

/** Time-boxed audited support sessions (matrix §7; macro RLS). */
export const supportSessions = pgTable(
  "support_sessions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    platformUserId: uuid("platform_user_id").notNull(),
    optIn: boolean("opt_in").notNull().default(false),
    ticketRef: text("ticket_ref"),
    reason: text("reason").notNull(),
    openedAt: timestamp("opened_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "string" }).notNull(),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    closedBy: uuid("closed_by"),
    status: text("status").notNull().default("ACTIVE"),
  },
  (table) => [index("ix_support_sessions_tenant_status").on(table.tenantId, table.status)],
);

/** CoA nodes (created in 004 for onboarding instantiation; posting = 007). */
export const accounts = pgTable(
  "accounts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull(),
    type: text("type").notNull(),
    parentId: uuid("parent_id"),
    isPostable: boolean("is_postable").notNull().default(false),
    currencyCode: varchar("currency_code", { length: 3 }),
    status: text("status").notNull().default("ACTIVE"),
    // PHASE-053 (W-52, migration 0132; A-01/D-05): the per-account
    // dimension-completeness configuration — the array of dimension
    // codes the posting engine's INV-038 check enforces on this
    // account's lines at posting (the budget-availability option rides
    // the budgeting engine's own reads, never this column).
    requiredDimensions: jsonb("required_dimensions").notNull().default(sql`'[]'::jsonb`),
  },
  (table) => [
    index("ix_accounts_tenant_parent").on(table.tenantId, table.parentId),
    index("ix_accounts_tenant_type").on(table.tenantId, table.type),
    uniqueIndex("uq_accounts_tenant_code").on(table.tenantId, table.code),
  ],
);

/** Purpose → account mapping (posting engine resolution substrate, 007). */
export const accountPurposes = pgTable(
  "account_purposes",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    purposeKey: text("purpose_key").notNull(),
    accountId: uuid("account_id").notNull(),
    activeFrom: date("active_from").notNull(),
    activeTo: date("active_to"),
  },
  (table) => [
    index("ix_account_purposes_tenant").on(table.tenantId),
    uniqueIndex("uq_account_purposes_tenant_purpose_active")
      .on(table.tenantId, table.purposeKey)
      .where(sql`${table.activeTo} IS NULL`),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-006 master-data cluster (migration 0009; TABLES/trade-inventory.md).
// ---------------------------------------------------------------------------

/** Net-N payment terms; NET-7/15/30/60 seeded read-only per tenant (BR-026). */
export const creditTerms = pgTable(
  "credit_terms",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    days: integer("days").notNull(),
    description: text("description"),
    isSystem: boolean("is_system").notNull().default(false),
  },
  (table) => [
    index("ix_credit_terms_tenant").on(table.tenantId),
    uniqueIndex("uq_credit_terms_tenant_code").on(table.tenantId, table.code),
  ],
);

/** Sale/purchase price lists (BR-003 level 1 source). */
export const priceLists = pgTable(
  "price_lists",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    kind: text("kind").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    validFrom: date("valid_from"),
    validTo: date("valid_to"),
    status: text("status").notNull().default("ACTIVE"),
  },
  (table) => [index("ix_price_lists_tenant_kind").on(table.tenantId, table.kind)],
);

/** Unified customer/supplier directory (BR-025; soft-delete tombstone). */
export const partners = pgTable(
  "partners",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    kind: text("kind").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    taxNumber: text("tax_number"),
    creditLimit: numeric("credit_limit", { precision: 19, scale: 4 }),
    creditTermsId: uuid("credit_terms_id"),
    priceListId: uuid("price_list_id"),
    // PHASE-017 (migration 0025): tier assignment drives BR-003 resolution
    // (customer's list → tier list → branch default → base).
    customerTierId: uuid("customer_tier_id"),
    // PHASE-039 (0057; L1-10): the credit-risk block — score class A|B|C|D
    // (tenant-entered/rule-computed; the tenant-mapped blocked class behaves
    // exactly like an over-limit block in the BR-001 credit check) + the
    // periodic review clock. The outcome history rides audit_events (no new
    // history table). The foundation commit's mirrors missed these columns —
    // restored here (additive only, migration untouched).
    creditScoreClass: text("credit_score_class"),
    creditReviewFrequencyDays: integer("credit_review_frequency_days"),
    nextCreditReviewAt: date("next_credit_review_at"),
    lastCreditReviewAt: date("last_credit_review_at"),
    lastCreditReviewBy: uuid("last_credit_review_by"),
    creditReviewNote: text("credit_review_note"),
    status: text("status").notNull().default("ACTIVE"),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    index("ix_partners_tenant_kind").on(table.tenantId, table.kind),
    index("ix_partners_tenant_status").on(table.tenantId, table.status),
    index("ix_partners_tenant_credit_terms").on(table.tenantId, table.creditTermsId),
    // PHASE-039 (0057): the review-due sweep's hot path.
    index("ix_partners_tenant_credit_review").on(table.tenantId, table.nextCreditReviewAt),
    uniqueIndex("uq_partners_tenant_code").on(table.tenantId, table.code),
  ],
);

export const partnerContacts = pgTable(
  "partner_contacts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    partnerId: uuid("partner_id").notNull(),
    name: text("name").notNull(),
    phone: text("phone"),
    email: text("email"),
    role: text("role"),
    isPrimary: boolean("is_primary").notNull().default(false),
  },
  (table) => [
    index("ix_partner_contacts_tenant_partner").on(table.tenantId, table.partnerId),
  ],
);

export const partnerAddresses = pgTable(
  "partner_addresses",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    partnerId: uuid("partner_id").notNull(),
    type: text("type").notNull(),
    line1: text("line1").notNull(),
    line2: text("line2"),
    city: text("city"),
    countryCode: varchar("country_code", { length: 2 }),
    geo: jsonb("geo"),
  },
  (table) => [
    index("ix_partner_addresses_tenant_partner").on(table.tenantId, table.partnerId),
  ],
);

/** Bilingual item taxonomy tree (cycle-free by service invariant). */
export const itemCategories = pgTable(
  "item_categories",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    parentId: uuid("parent_id"),
    // PHASE-009 (migration 0013): category-default tax code (T5).
    defaultTaxCodeId: uuid("default_tax_code_id"),
    status: text("status").notNull().default("ACTIVE"),
  },
  (table) => [
    index("ix_item_categories_tenant_parent").on(table.tenantId, table.parentId),
    uniqueIndex("uq_item_categories_tenant_code").on(table.tenantId, table.code),
  ],
);

/** Units of measure: 8 is_system rows per tenant + tenant extensions. */
export const uoms = pgTable(
  "uoms",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    isSystem: boolean("is_system").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
  },
  (table) => [
    index("ix_uoms_tenant").on(table.tenantId),
    uniqueIndex("uq_uoms_tenant_code").on(table.tenantId, table.code),
  ],
);

/** Exact decimal conversion factors (compose-exactly property, T2). */
export const uomConversions = pgTable(
  "uom_conversions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    fromUomId: uuid("from_uom_id").notNull(),
    toUomId: uuid("to_uom_id").notNull(),
    factor: numeric("factor", { precision: 19, scale: 6 }).notNull(),
  },
  (table) => [
    index("ix_uom_conversions_tenant_from").on(table.tenantId, table.fromUomId),
    index("ix_uom_conversions_tenant_to").on(table.tenantId, table.toUomId),
    uniqueIndex("uq_uom_conversions_tenant_pair").on(
      table.tenantId,
      table.fromUomId,
      table.toUomId,
    ),
  ],
);

/** Item master (sku rules; tax_code_id FK deferred to PHASE-009). */
export const items = pgTable(
  "items",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    sku: text("sku").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    kind: text("kind").notNull(),
    uomId: uuid("uom_id").notNull(),
    categoryId: uuid("category_id"),
    // Expand-migrate-contract (PHASE-009 adds the FK + validation).
    taxCodeId: uuid("tax_code_id"),
    costingMethod: text("costing_method").notNull().default("WAC"),
    trackBatch: boolean("track_batch").notNull().default(false),
    trackSerial: boolean("track_serial").notNull().default(false),
    trackImei: boolean("track_imei").notNull().default(false),
    hasExpiry: boolean("has_expiry").notNull().default(false),
    // PHASE-018 (migration 0026): shelf-life days for produced-batch expiry
    // (FG batch expiry = completion date + shelf_life_days when the policy
    // is on); nullable, validated 1..3650 at the service layer.
    shelfLifeDays: integer("shelf_life_days"),
    reorderLevel: numeric("reorder_level", { precision: 19, scale: 6 }),
    reorderQty: numeric("reorder_qty", { precision: 19, scale: 6 }),
    // PHASE-043 (migration 0074, M-01/DF-24): the planning-policy fields —
    // lead time, safety stock (manual value or the AUTO policy: z × σ × √LT
    // over the look-back window), the lot-sizing rule + its operand, and
    // the time fences. NULL lead time/safety = "no policy" (the run's
    // data-readiness panel surfaces it — never silently zero).
    leadTimeDays: integer("lead_time_days"),
    safetyStockPolicy: text("safety_stock_policy").notNull().default("MANUAL"),
    safetyStockQty: numeric("safety_stock_qty", { precision: 19, scale: 6 }),
    ssServiceLevelPct: numeric("ss_service_level_pct", { precision: 5, scale: 2 }),
    ssLookbackDays: integer("ss_lookback_days"),
    lotSizingRule: text("lot_sizing_rule").notNull().default("LOT_FOR_LOT"),
    fixedOrderQty: numeric("fixed_order_qty", { precision: 19, scale: 6 }),
    orderMultiple: numeric("order_multiple", { precision: 19, scale: 6 }),
    periodSupplyBuckets: integer("period_supply_buckets"),
    frozenFenceDays: integer("frozen_fence_days").notNull().default(0),
    slushyFenceDays: integer("slushy_fence_days").notNull().default(0),
    basePrice: numeric("base_price", { precision: 19, scale: 6 }),
    status: text("status").notNull().default("ACTIVE"),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    index("ix_items_tenant_kind").on(table.tenantId, table.kind),
    index("ix_items_tenant_category").on(table.tenantId, table.categoryId),
    index("ix_items_tenant_status").on(table.tenantId, table.status),
    uniqueIndex("uq_items_tenant_sku").on(table.tenantId, table.sku),
  ],
);

/** Item barcodes, per UoM, tenant-wide scan-unique. */
export const barcodes = pgTable(
  "barcodes",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    itemId: uuid("item_id").notNull(),
    uomId: uuid("uom_id").notNull(),
    code: text("code").notNull(),
  },
  (table) => [
    index("ix_barcodes_tenant_item").on(table.tenantId, table.itemId),
    uniqueIndex("uq_barcodes_tenant_code").on(table.tenantId, table.code),
    uniqueIndex("uq_barcodes_tenant_item_uom_code").on(
      table.tenantId,
      table.itemId,
      table.uomId,
      table.code,
    ),
  ],
);

/** Price list rows: per-UoM unit price with min-qty tiers. */
export const priceListItems = pgTable(
  "price_list_items",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    priceListId: uuid("price_list_id").notNull(),
    itemId: uuid("item_id").notNull(),
    uomId: uuid("uom_id").notNull(),
    unitPrice: numeric("unit_price", { precision: 19, scale: 6 }).notNull(),
    minQty: numeric("min_qty", { precision: 19, scale: 6 }).notNull().default("1"),
  },
  (table) => [
    index("ix_price_list_items_tenant_list_item").on(
      table.tenantId,
      table.priceListId,
      table.itemId,
    ),
    uniqueIndex("uq_price_list_items_tier").on(
      table.tenantId,
      table.priceListId,
      table.itemId,
      table.uomId,
      table.minQty,
    ),
  ],
);

/** Partners-owned read model (draft-aware sums until PHASE-007 posts). */
export const partnerBalances = pgTable(
  "partner_balances",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    partnerId: uuid("partner_id").notNull(),
    openBalance: numeric("open_balance", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    draftBalance: numeric("draft_balance", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    overdueAmount: numeric("overdue_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    lastRecomputedAt: timestamp("last_recomputed_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_partner_balances_tenant_partner").on(table.tenantId, table.partnerId),
  ],
);

/** Opening-balance DRAFT capture (status CHECK-locked to DRAFT here). */
export const openingBalanceDocs = pgTable(
  "opening_balance_docs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    kind: text("kind").notNull(),
    partnerId: uuid("partner_id"),
    accountId: uuid("account_id"),
    itemId: uuid("item_id"),
    qty: numeric("qty", { precision: 19, scale: 6 }),
    unitCost: numeric("unit_cost", { precision: 19, scale: 6 }),
    amount: numeric("amount", { precision: 19, scale: 4 }),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    note: text("note"),
    status: text("status").notNull().default("DRAFT"),
  },
  (table) => [index("ix_obd_tenant_kind").on(table.tenantId, table.kind)],
);

/** Attachments (ENTITY_CATALOG: 002 infra / 006 usage) — owner linkage. */
export const fileObjects = pgTable(
  "file_objects",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    ownerType: text("owner_type").notNull(),
    ownerId: uuid("owner_id").notNull(),
    storageKey: text("storage_key").notNull(),
    name: text("name").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    contentType: text("content_type").notNull(),
    checksum: text("checksum"),
    uploadedBy: uuid("uploaded_by"),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "string" }),
    // PHASE-062 (0222 §2 — D-08, the FD-17/R-08 honest re-bind): the
    // ECM-style folder key + the version chain — the unified
    // attachments panel rides the DELIVERED table additively.
    folder: text("folder"),
    supersedes: uuid("supersedes"),
  },
  (table) => [
    index("ix_file_objects_tenant_owner").on(
      table.tenantId,
      table.ownerType,
      table.ownerId,
    ),
    uniqueIndex("uq_file_objects_tenant_storage_key").on(table.tenantId, table.storageKey),
    index("ix_file_objects_tenant_folder").on(table.tenantId, table.folder),
    index("ix_file_objects_tenant_supersedes").on(table.tenantId, table.supersedes),
  ],
);

/** Preview-gated bulk import state (commit = idempotent per token). */
export const importJobs = pgTable(
  "import_jobs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    kind: text("kind").notNull(),
    format: text("format").notNull(),
    uploadToken: text("upload_token").notNull(),
    fileKey: text("file_key").notNull(),
    fileName: text("file_name"),
    status: text("status").notNull().default("PREVIEWING"),
    totalRows: integer("total_rows").notNull().default(0),
    validRows: integer("valid_rows").notNull().default(0),
    invalidRows: integer("invalid_rows").notNull().default(0),
    duplicateRows: integer("duplicate_rows").notNull().default(0),
    committedRows: integer("committed_rows").notNull().default(0),
    report: jsonb("report"),
    error: text("error"),
    committedAt: timestamp("committed_at", { withTimezone: true, mode: "string" }),
    createdBy: uuid("created_by"),
    // PHASE-040 (migration 0060): the saved mapping that shaped this job
    // (SET NULL when the mapping is removed) + per-job run options (e.g.
    // the target budgetId for the BUDGETS kind).
    mappingId: uuid("mapping_id"),
    // PHASE-040 (migration 0062): the EFFECTIVE mapping snapshot stamped
    // at preview time (BR-066 — the worker re-validates against exactly
    // what the preview promised, immune to later mapping edits).
    mapping: jsonb("mapping"),
    options: jsonb("options"),
  },
  (table) => [
    index("ix_import_jobs_tenant_status").on(table.tenantId, table.status),
    index("ix_import_jobs_tenant_created").on(table.tenantId, table.createdAt),
    uniqueIndex("uq_import_jobs_tenant_token").on(table.tenantId, table.uploadToken),
  ],
);

/**
 * PHASE-040 (migration 0060): saved import column maps + export templates —
 * tenant-scoped named maps reusable across files (IMPORT direction) and
 * recurring one-click extract shapes (EXPORT direction, the v3.1/CR-46
 * L1-21 half). One name per (tenant, direction, kind).
 */
export const importMappings = pgTable(
  "import_mappings",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    name: text("name").notNull(),
    direction: text("direction").notNull().default("IMPORT"),
    kind: text("kind").notNull(),
    entity: text("entity"),
    columnMap: jsonb("column_map").notNull(),
    options: jsonb("options"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    index("ix_import_mappings_tenant_direction_kind").on(
      table.tenantId,
      table.direction,
      table.kind,
    ),
    uniqueIndex("uq_import_mappings_tenant_direction_kind_name").on(
      table.tenantId,
      table.direction,
      table.kind,
      table.name,
    ),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-041 communications hub (migration 0064; CR-11).
// ---------------------------------------------------------------------------

/**
 * PHASE-041 (FD-30): tenant message templates — channel × locale × module
 * with typed variable declarations; the builtin code catalog is the
 * fallback so tenants start from working AR/EN defaults.
 */
export const messageTemplates = pgTable(
  "message_templates",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    key: text("key").notNull(),
    channel: text("channel").notNull(),
    locale: text("locale").notNull(),
    module: text("module").notNull(),
    subject: text("subject"),
    body: text("body").notNull(),
    variables: jsonb("variables").notNull().default([]),
    isActive: boolean("is_active").notNull().default(true),
    createdBy: uuid("created_by"),
  },
  (table) => [
    index("ix_message_templates_tenant_module_channel").on(
      table.tenantId,
      table.module,
      table.channel,
    ),
    uniqueIndex("uq_message_templates_key").on(
      table.tenantId,
      table.key,
      table.channel,
      table.locale,
    ),
  ],
);

/**
 * PHASE-041: the outbound send ledger — every send is a row (status
 * QUEUED/SENT/DELIVERED/FAILED, provider id + ref, cost, retry policy,
 * rendered snapshot, source linkage). Ledger semantics: no app-role DELETE.
 */
export const outboundMessages = pgTable(
  "outbound_messages",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    channel: text("channel").notNull(),
    status: text("status").notNull().default("QUEUED"),
    recipient: text("recipient").notNull(),
    recipientUserId: uuid("recipient_user_id"),
    partnerId: uuid("partner_id"),
    module: text("module").notNull(),
    templateKey: text("template_key").notNull(),
    locale: text("locale").notNull(),
    subject: text("subject"),
    bodySnapshot: text("body_snapshot").notNull(),
    provider: text("provider"),
    providerRef: text("provider_ref"),
    costAmount: numeric("cost_amount"),
    costCurrency: text("cost_currency"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true, mode: "string" }),
    lastError: text("last_error"),
    sentAt: timestamp("sent_at", { withTimezone: true, mode: "string" }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true, mode: "string" }),
    sourceType: text("source_type"),
    sourceId: uuid("source_id"),
    correlationId: text("correlation_id"),
    payload: jsonb("payload"),
  },
  (table) => [
    index("ix_outbound_messages_queue").on(
      table.tenantId,
      table.status,
      table.nextAttemptAt,
    ),
    index("ix_outbound_messages_partner").on(
      table.tenantId,
      table.partnerId,
      table.createdAt.desc(),
    ),
    index("ix_outbound_messages_report").on(
      table.tenantId,
      table.createdAt,
      table.channel,
      table.status,
    ),
    index("ix_outbound_messages_source").on(
      table.tenantId,
      table.sourceType,
      table.sourceId,
    ),
  ],
);

/**
 * PHASE-041 (TB-23): the user × module × channel notification matrix;
 * user_id NULL = the tenant default row (one per module×channel).
 */
export const notificationPreferences = pgTable(
  "notification_preferences",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    userId: uuid("user_id"),
    module: text("module").notNull(),
    channel: text("channel").notNull(),
    enabled: boolean("enabled").notNull(),
    updatedBy: uuid("updated_by"),
  },
  (table) => [
    index("ix_notification_preferences_user").on(
      table.tenantId,
      table.userId,
      table.module,
    ),
    unique("uq_notification_preferences_matrix")
      .on(table.tenantId, table.userId, table.module, table.channel)
      .nullsNotDistinct(),
  ],
);

/**
 * PHASE-041 (UX-14/IN-16): the unified interaction log — messages +
 * manually logged calls (outcome + duration, partner + user links)
 * feeding the unified inbox surface.
 */
export const communicationLog = pgTable(
  "communication_log",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    kind: text("kind").notNull(),
    direction: text("direction").notNull(),
    channel: text("channel").notNull(),
    at: timestamp("at", { withTimezone: true, mode: "string" }).notNull(),
    partnerId: uuid("partner_id"),
    userId: uuid("user_id"),
    counterparty: text("counterparty"),
    summary: text("summary"),
    body: text("body"),
    outcome: text("outcome"),
    durationMinutes: integer("duration_minutes"),
    outboundMessageId: uuid("outbound_message_id"),
    relatedType: text("related_type"),
    relatedId: uuid("related_id"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    index("ix_communication_log_partner").on(
      table.tenantId,
      table.partnerId,
      table.at.desc(),
    ),
    index("ix_communication_log_tenant_at").on(table.tenantId, table.at.desc()),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-007 accounting core (migrations 0010/0011; TABLES/core-accounting.md).
// ---------------------------------------------------------------------------

/** Fiscal years: idempotent by (tenant, name); CLOSE flips at year-end. */
export const fiscalYears = pgTable(
  "fiscal_years",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    name: text("name").notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    status: text("status").notNull().default("OPEN"),
  },
  (table) => [
    index("ix_fiscal_years_tenant_window").on(table.tenantId, table.startDate, table.endDate),
    uniqueIndex("uq_fiscal_years_tenant_name").on(table.tenantId, table.name),
  ],
);

/** Fiscal periods: REGULAR months + special OPENING/CLOSING windows. */
export const fiscalPeriods = pgTable(
  "fiscal_periods",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    fiscalYearId: uuid("fiscal_year_id").notNull(),
    name: text("name").notNull(),
    kind: text("kind").notNull().default("REGULAR"),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    status: text("status").notNull().default("OPEN"),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    closedBy: uuid("closed_by"),
    reopenedAt: timestamp("reopened_at", { withTimezone: true, mode: "string" }),
    reopenedBy: uuid("reopened_by"),
    reopenReason: text("reopen_reason"),
  },
  (table) => [
    index("ix_fiscal_periods_tenant_dates").on(table.tenantId, table.startDate, table.endDate),
    index("ix_fiscal_periods_tenant_year").on(table.tenantId, table.fiscalYearId),
  ],
);

/** Dated exchange rates — base per 1 foreign (INV-008). */
export const exchangeRates = pgTable(
  "exchange_rates",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    rateDate: date("rate_date").notNull(),
    rate: numeric("rate", { precision: 19, scale: 8 }).notNull(),
    source: text("source").notNull().default("MANUAL"),
  },
  (table) => [
    index("ix_exchange_rates_tenant_currency_date").on(
      table.tenantId,
      table.currencyCode,
      sql`${table.rateDate} DESC`,
    ),
    uniqueIndex("uq_exchange_rates_tenant_currency_date").on(
      table.tenantId,
      table.currencyCode,
      table.rateDate,
    ),
  ],
);

/** Cost centers: analytical dimension (basic tree). */
export const costCenters = pgTable(
  "cost_centers",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    parentId: uuid("parent_id"),
    isActive: boolean("is_active").notNull().default(true),
  },
  (table) => [
    index("ix_cost_centers_tenant_parent").on(table.tenantId, table.parentId),
    uniqueIndex("uq_cost_centers_tenant_code").on(table.tenantId, table.code),
  ],
);

/** Projects: the PHASE-019 analytical dimension (the cost_centers clone
 * with status OPEN|CLOSED instead of is_active — CLOSED rejects new
 * journal-line stamps, typed PROJECT_CLOSED at the engine). */
export const projects = pgTable(
  "projects",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    parentId: uuid("parent_id"),
    status: text("status").notNull().default("OPEN"),
  },
  (table) => [
    uniqueIndex("uq_projects_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_projects_tenant_code").on(table.tenantId, table.code),
    index("ix_projects_tenant_parent").on(table.tenantId, table.parentId),
  ],
);

/** Recurring journal definitions (generation creates DRAFTs only). */
export const recurringJournals = pgTable(
  "recurring_journals",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    name: text("name").notNull(),
    template: jsonb("template").notNull(),
    schedule: text("schedule").notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date"),
    nextRunDate: date("next_run_date").notNull(),
    lastRunAt: timestamp("last_run_at", { withTimezone: true, mode: "string" }),
    status: text("status").notNull().default("ACTIVE"),
    // PHASE-068 (W-319, migration 0267 §3; D-06 — the auto-reversal
    // additive columns on the 0010 register, the frozen-substrate law:
    // never a reshape, zero data change — every existing row lands
    // reversal_mode NONE): the accrue-at-close/reverse-first-day-next-
    // period pair rides these columns; the reversal link implies its
    // accrual link (the paired-once law at the schema floor — the SQL
    // CHECKs own the shapes).
    reversalMode: varchar("reversal_mode", { length: 20 }).notNull().default("NONE"),
    accrualKind: varchar("accrual_kind", { length: 40 }),
    accrualJournalId: uuid("accrual_journal_id"),
    reversalJournalId: uuid("reversal_journal_id"),
  },
  (table) => [
    index("ix_recurring_journals_tenant_due").on(table.tenantId, table.status, table.nextRunDate),
  ],
);

/** Per-doc-type approval policies (BR-034). */
export const approvalPolicies = pgTable(
  "approval_policies",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    docType: text("doc_type").notNull(),
    policy: jsonb("policy").notNull(),
    appliesFrom: date("applies_from").notNull(),
    isActive: boolean("is_active").notNull().default(true),
  },
  (table) => [
    index("ix_approval_policies_tenant_type").on(table.tenantId, table.docType, table.appliesFrom),
    uniqueIndex("uq_approval_policies_tenant_type_from").on(
      table.tenantId,
      table.docType,
      table.appliesFrom,
    ),
  ],
);

/** ADR-0006 numbering store: per-(tenant, branch, type, period) sequences. */
export const numberingSequences = pgTable(
  "numbering_sequences",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    docType: text("doc_type").notNull(),
    branchId: uuid("branch_id"),
    periodKey: text("period_key"),
    nextValue: bigint("next_value", { mode: "bigint" }).notNull().default(1n),
    format: text("format").notNull().default("{PREFIX}-{SEQ:6}"),
  },
  (table) => [index("ix_numbering_sequences_tenant").on(table.tenantId)],
);

/** Numbering audit ledger (INV-021: voided numbers stay reserved). */
export const numberAssignments = pgTable(
  "number_assignments",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    docType: text("doc_type").notNull(),
    branchId: uuid("branch_id"),
    periodKey: text("period_key"),
    number: text("number").notNull(),
    value: bigint("value", { mode: "bigint" }).notNull(),
    documentId: uuid("document_id"),
    voidedAt: timestamp("voided_at", { withTimezone: true, mode: "string" }),
    voidedBy: uuid("voided_by"),
  },
  (table) => [
    index("ix_number_assignments_tenant_doc").on(table.tenantId, table.docType, table.createdAt),
  ],
);

/** Manual journal drafts (JOURNAL_RULES §1 lifecycle document). */
export const manualJournals = pgTable(
  "manual_journals",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    status: text("status").notNull().default("DRAFT"),
    entryDate: date("entry_date").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }),
    rateSource: text("rate_source").notNull().default("TABLE"),
    description: text("description"),
    descriptionAr: text("description_ar"),
    reference: text("reference"),
    recurrenceId: uuid("recurrence_id"),
    templateId: uuid("template_id"),
    postedJournalId: uuid("posted_journal_id"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedBy: uuid("posted_by"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    submittedBy: uuid("submitted_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    approvalStep: integer("approval_step").notNull().default(0),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    cancelReason: text("cancel_reason"),
  },
  (table) => [
    index("ix_manual_journals_tenant_status_date").on(table.tenantId, table.status, table.entryDate),
    index("ix_manual_journals_tenant_recurrence").on(table.tenantId, table.recurrenceId),
  ],
);

/** Manual journal draft lines (cascade with the draft). */
export const manualJournalLines = pgTable(
  "manual_journal_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    manualJournalId: uuid("manual_journal_id").notNull(),
    lineNo: integer("line_no").notNull(),
    accountId: uuid("account_id").notNull(),
    direction: text("direction").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    partnerId: uuid("partner_id"),
    itemId: uuid("item_id"),
    costCenterId: uuid("cost_center_id"),
    taxCodeId: uuid("tax_code_id"),
    projectId: uuid("project_id"),
    memo: text("memo"),
    memoAr: text("memo_ar"),
  },
  (table) => [
    index("ix_manual_journal_lines_tenant_entry").on(table.tenantId, table.manualJournalId),
    index("ix_manual_journal_lines_tenant_account").on(table.tenantId, table.accountId),
    uniqueIndex("uq_manual_journal_lines_entry_line").on(table.manualJournalId, table.lineNo),
  ],
);

/** Journal templates (line structure without amounts; documents, not postings). */
export const journalTemplates = pgTable(
  "journal_templates",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    lines: jsonb("lines").notNull(),
  },
  () => [],
);

/** Journal entries — append-only, the posting engine's artifact (INV-003/013). */
export const journalEntries = pgTable(
  "journal_entries",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    entryNo: text("entry_no"),
    entryDate: date("entry_date").notNull(),
    fiscalPeriodId: uuid("fiscal_period_id").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }).notNull().default("1"),
    status: text("status").notNull().default("POSTED"),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id"),
    operation: text("operation").notNull(),
    reversalOfId: uuid("reversal_of_id"),
    reversedById: uuid("reversed_by_id"),
    description: text("description"),
    descriptionAr: text("description_ar"),
    postReason: text("post_reason"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    postedBy: uuid("posted_by"),
    // PHASE-053 (W-52, migration 0141; R-02/D-14 — the ruling (د)):
    // the dual-book tag — NULL = the IFRS substrate (no tenant act
    // needed to see IFRS statements); 'ZAKAT' tags the Zakat book's
    // reconciling adjustments (tenant-authored adjusting journals
    // ONLY — the ADJUSTING-ONLY floor at the SQL side refuses every
    // operational posting source; never auto-created).
    book: text("book"),
  },
  (table) => [
    index("ix_journal_entries_tenant_date").on(table.tenantId, table.entryDate),
    index("ix_journal_entries_tenant_period").on(table.tenantId, table.fiscalPeriodId),
    index("ix_journal_entries_tenant_source").on(table.tenantId, table.sourceType, table.sourceId),
    uniqueIndex("uq_journal_entries_tenant_source_op")
      .on(table.tenantId, table.sourceType, table.sourceId, table.operation)
      .where(sql`${table.sourceId} IS NOT NULL`),
    uniqueIndex("uq_journal_entries_tenant_entry_no")
      .on(table.tenantId, table.entryNo)
      .where(sql`${table.entryNo} IS NOT NULL`),
  ],
);

/** Journal lines — append-only, positive magnitudes (INV-003/008). */
export const journalLines = pgTable(
  "journal_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    journalEntryId: uuid("journal_entry_id").notNull(),
    lineNo: integer("line_no").notNull(),
    accountId: uuid("account_id").notNull(),
    direction: text("direction").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    baseAmount: numeric("base_amount", { precision: 19, scale: 4 }).notNull(),
    partnerId: uuid("partner_id"),
    itemId: uuid("item_id"),
    costCenterId: uuid("cost_center_id"),
    taxCodeId: uuid("tax_code_id"),
    projectId: uuid("project_id"),
    // PHASE-053 (W-52, migration 0132; A-01/D-05): the FOUR platform
    // hot dimension slots — dedicated indexed uuid columns (the
    // DEPARTMENT/REGION/CHANNEL definition-bound value registries +
    // the EMPLOYEE slot on the employees registry) — plus the
    // `dimensions` jsonb bag for every tenant-defined BAG dimension
    // ({definitionCode: valueId}). Additive nullable columns only; the
    // EXPLAIN budgets on the hot indexes are W-65's proof arms.
    departmentId: uuid("department_id"),
    regionId: uuid("region_id"),
    channelId: uuid("channel_id"),
    employeeId: uuid("employee_id"),
    dimensions: jsonb("dimensions"),
    memo: text("memo"),
    memoAr: text("memo_ar"),
  },
  (table) => [
    index("ix_journal_lines_tenant_entry").on(table.tenantId, table.journalEntryId),
    index("ix_journal_lines_tenant_account").on(table.tenantId, table.accountId),
    index("ix_journal_lines_tenant_partner").on(table.tenantId, table.partnerId),
    index("ix_journal_lines_tenant_project").on(table.tenantId, table.projectId),
    index("ix_journal_lines_tenant_department").on(table.tenantId, table.departmentId),
    index("ix_journal_lines_tenant_region").on(table.tenantId, table.regionId),
    index("ix_journal_lines_tenant_channel").on(table.tenantId, table.channelId),
    index("ix_journal_lines_tenant_employee").on(table.tenantId, table.employeeId),
    uniqueIndex("uq_journal_lines_entry_line").on(table.journalEntryId, table.lineNo),
  ],
);

/** Partner subledger rows (partners-module-owned; INV-009 from entry #1). */
export const partnerSubledgerEntries = pgTable(
  "partner_subledger_entries",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    partnerId: uuid("partner_id").notNull(),
    journalEntryId: uuid("journal_entry_id").notNull(),
    journalLineId: uuid("journal_line_id").notNull(),
    entryDate: date("entry_date").notNull(),
    direction: text("direction").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    baseAmount: numeric("base_amount", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id"),
    memo: text("memo"),
  },
  (table) => [
    index("ix_partner_subledger_tenant_partner").on(table.tenantId, table.partnerId, table.entryDate),
    index("ix_partner_subledger_tenant_entry").on(table.tenantId, table.journalEntryId),
    uniqueIndex("uq_partner_subledger_entries_line").on(table.journalLineId),
  ],
);

/** Reconciliation run records (RC-01..03; PC-04 lock gate). */
export const reconciliationRuns = pgTable(
  "reconciliation_runs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    kind: text("kind").notNull(),
    asOf: date("as_of").notNull(),
    fiscalPeriodId: uuid("fiscal_period_id"),
    status: text("status").notNull(),
    controlBalance: numeric("control_balance", { precision: 19, scale: 4 }).notNull(),
    subledgerBalance: numeric("subledger_balance", { precision: 19, scale: 4 }).notNull(),
    diffCount: integer("diff_count").notNull().default(0),
    diff: jsonb("diff"),
    runMode: text("run_mode").notNull().default("ON_DEMAND"),
    checkedBy: uuid("checked_by"),
  },
  (table) => [
    index("ix_reconciliation_runs_tenant_kind_date").on(table.tenantId, table.kind, table.asOf),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-008 — treasury cluster (migration 0012): cash/bank/petty accounts,
// the append-only movement ledger (INV-019), receipts/payments + allocations
// (INV-016), expense categories + claims (BR-023), transfers with charges
// (G-12), cashier shifts (BR-021), and bank statement import/matching (BR-022).
// ---------------------------------------------------------------------------

/** Treasury accounts — each IS a GL account (1:1 per tenant; INV-019). */
export const cashAccounts = pgTable(
  "cash_accounts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    type: text("type").notNull(),
    accountId: uuid("account_id").notNull(),
    branchId: uuid("branch_id"),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    status: text("status").notNull().default("ACTIVE"),
    openedAt: timestamp("opened_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    closedBy: uuid("closed_by"),
    closeReason: text("close_reason"),
    // PHASE-053 (W-52, migration 0139; T-04): the banking-details
    // family — IBAN / SWIFT / bank / branch / account number (all
    // nullable: a petty-cash box carries none; the shapes CHECKed at
    // the SQL side — the ISO-13616 and BIC floors).
    iban: text("iban"),
    swift: text("swift"),
    bankName: text("bank_name"),
    branchName: text("branch_name"),
    bankAccountNo: text("bank_account_no"),
  },
  (table) => [
    uniqueIndex("uq_cash_accounts_tenant_account").on(table.tenantId, table.accountId),
    uniqueIndex("uq_cash_accounts_tenant_name").on(table.tenantId, table.name),
    index("ix_cash_accounts_tenant_type_status").on(table.tenantId, table.type, table.status),
  ],
);

/** Immutable IN/OUT money rows (INV-019 substrate; append-only 🔒). */
export const cashMovements = pgTable(
  "cash_movements",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    cashAccountId: uuid("cash_account_id").notNull(),
    direction: text("direction").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }).notNull().default("1"),
    baseAmount: numeric("base_amount", { precision: 19, scale: 4 }).notNull(),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id").notNull(),
    valueDate: date("value_date").notNull(),
    memo: text("memo"),
    memoAr: text("memo_ar"),
  },
  (table) => [
    uniqueIndex("uq_cash_movements_source_side").on(
      table.tenantId,
      table.sourceType,
      table.sourceId,
      table.cashAccountId,
      table.direction,
    ),
    index("ix_cash_movements_tenant_account_date").on(table.tenantId, table.cashAccountId, table.valueDate),
    index("ix_cash_movements_tenant_source").on(table.tenantId, table.sourceType, table.sourceId),
  ],
);

/** Receipts — money-in documents (G-05/G-06). */
export const receipts = pgTable(
  "receipts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    status: text("status").notNull().default("DRAFT"),
    receiptNo: text("receipt_no"),
    cashAccountId: uuid("cash_account_id").notNull(),
    partnerId: uuid("partner_id").notNull(),
    method: text("method").notNull(),
    payerName: text("payer_name"),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }),
    valueDate: date("value_date").notNull(),
    reference: text("reference"),
    description: text("description"),
    descriptionAr: text("description_ar"),
    allocatedAmount: numeric("allocated_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    fxGainLoss: numeric("fx_gain_loss", { precision: 19, scale: 4 }).notNull().default("0"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    submittedBy: uuid("submitted_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    postedJournalId: uuid("posted_journal_id"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedBy: uuid("posted_by"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    cancelReason: text("cancel_reason"),
  },
  (table) => [
    index("ix_receipts_tenant_status_date").on(table.tenantId, table.status, table.valueDate),
    index("ix_receipts_tenant_partner").on(table.tenantId, table.partnerId),
  ],
);

/** Payments — the money-out mirror (G-10). */
export const payments = pgTable(
  "payments",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    status: text("status").notNull().default("DRAFT"),
    paymentNo: text("payment_no"),
    cashAccountId: uuid("cash_account_id").notNull(),
    partnerId: uuid("partner_id").notNull(),
    method: text("method").notNull(),
    payeeName: text("payee_name"),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }),
    valueDate: date("value_date").notNull(),
    reference: text("reference"),
    description: text("description"),
    descriptionAr: text("description_ar"),
    allocatedAmount: numeric("allocated_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    fxGainLoss: numeric("fx_gain_loss", { precision: 19, scale: 4 }).notNull().default("0"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    submittedBy: uuid("submitted_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    postedJournalId: uuid("posted_journal_id"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedBy: uuid("posted_by"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    cancelReason: text("cancel_reason"),
  },
  (table) => [
    index("ix_payments_tenant_status_date").on(table.tenantId, table.status, table.valueDate),
    index("ix_payments_tenant_partner").on(table.tenantId, table.partnerId),
  ],
);

/** Settlement allocations (INV-016; exactly one of receipt/payment). */
export const treasuryAllocations = pgTable(
  "treasury_allocations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    receiptId: uuid("receipt_id"),
    paymentId: uuid("payment_id"),
    // PHASE-027 (0038): notes own allocations too — exactly one of
    // receipt/payment/note (the CHECK owns the invariant; the settled-sum
    // read models add the note branch with no status filter).
    noteId: uuid("note_id"),
    openItemId: uuid("open_item_id").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
  },
  (table) => [
    uniqueIndex("uq_treasury_allocations_receipt_item").on(
      table.tenantId,
      table.receiptId,
      table.openItemId,
    ),
    uniqueIndex("uq_treasury_allocations_payment_item").on(
      table.tenantId,
      table.paymentId,
      table.openItemId,
    ),
    uniqueIndex("uq_treasury_allocations_note_item").on(
      table.tenantId,
      table.noteId,
      table.openItemId,
    ),
    index("ix_treasury_allocations_tenant_item").on(table.tenantId, table.openItemId),
  ],
);

/** Expense categories (BR-023): bilingual, mapped to expense accounts. */
export const expenseCategories = pgTable(
  "expense_categories",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull(),
    accountId: uuid("account_id").notNull(),
    approvalMode: text("approval_mode").notNull().default("single-approver"),
    isActive: boolean("is_active").notNull().default(true),
  },
  (table) => [
    uniqueIndex("uq_expense_categories_tenant_code").on(table.tenantId, table.code),
    index("ix_expense_categories_tenant_active").on(table.tenantId, table.isActive),
  ],
);

/** Expense claims (BR-023; G-11; reserved tax_code_id → PHASE-009). */
export const expenses = pgTable(
  "expenses",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    status: text("status").notNull().default("DRAFT"),
    expenseNo: text("expense_no"),
    categoryId: uuid("category_id").notNull(),
    cashAccountId: uuid("cash_account_id").notNull(),
    payeeName: text("payee_name").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }),
    taxCodeId: uuid("tax_code_id"),
    receiptFileId: uuid("receipt_file_id"),
    valueDate: date("value_date").notNull(),
    description: text("description"),
    descriptionAr: text("description_ar"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    submittedBy: uuid("submitted_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    postedJournalId: uuid("posted_journal_id"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedBy: uuid("posted_by"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    cancelReason: text("cancel_reason"),
    // PHASE-053 (W-61 — T-11, migration 0145; D-13): the claims engine's
    // mileage kind + the travel link — claim_kind EXPENSE (the standing
    // class, the default keeps every standing row untouched) | MILEAGE (the
    // distance × rate class with its evidence columns); the travel link is
    // the per-diem settlement reconciliation's own join.
    claimKind: text("claim_kind").notNull().default("EXPENSE"),
    travelRequestId: uuid("travel_request_id"),
    distanceKm: numeric("distance_km", { precision: 12, scale: 1 }),
    mileageRateId: uuid("mileage_rate_id"),
    odometerStart: numeric("odometer_start", { precision: 12, scale: 1 }),
    odometerEnd: numeric("odometer_end", { precision: 12, scale: 1 }),
    vehicleId: uuid("vehicle_id"),
    routeEvidence: text("route_evidence"),
  },
  (table) => [
    index("ix_expenses_tenant_status_date").on(table.tenantId, table.status, table.valueDate),
    index("ix_expenses_tenant_category").on(table.tenantId, table.categoryId),
    index("ix_expenses_tenant_travel_request")
      .on(table.tenantId, table.travelRequestId)
      .where(sql`${table.travelRequestId} IS NOT NULL`),
  ],
);

/** Account↔account transfers with charges (G-12). */
export const cashTransfers = pgTable(
  "cash_transfers",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    status: text("status").notNull().default("DRAFT"),
    transferNo: text("transfer_no"),
    fromAccountId: uuid("from_account_id").notNull(),
    toAccountId: uuid("to_account_id").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    feeAmount: numeric("fee_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }),
    valueDate: date("value_date").notNull(),
    reference: text("reference"),
    description: text("description"),
    descriptionAr: text("description_ar"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    submittedBy: uuid("submitted_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    postedJournalId: uuid("posted_journal_id"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedBy: uuid("posted_by"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    cancelReason: text("cancel_reason"),
  },
  (table) => [
    index("ix_cash_transfers_tenant_status_date").on(table.tenantId, table.status, table.valueDate),
  ],
);

/** Cashier shifts (BR-021): float, manual capture feed, close + variance. */
export const cashierShifts = pgTable(
  "cashier_shifts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    status: text("status").notNull().default("OPEN"),
    shiftNo: text("shift_no"),
    cashAccountId: uuid("cash_account_id").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }),
    openingAmount: numeric("opening_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    capturedIn: numeric("captured_in", { precision: 19, scale: 4 }).notNull().default("0"),
    capturedOut: numeric("captured_out", { precision: 19, scale: 4 }).notNull().default("0"),
    expectedAmount: numeric("expected_amount", { precision: 19, scale: 4 }),
    countedAmount: numeric("counted_amount", { precision: 19, scale: 4 }),
    difference: numeric("difference", { precision: 19, scale: 4 }),
    variancePostedJournalId: uuid("variance_posted_journal_id"),
    supervisorId: uuid("supervisor_id"),
    supervisorVerifiedAt: timestamp("supervisor_verified_at", { withTimezone: true, mode: "string" }),
    closeReason: text("close_reason"),
    openedAt: timestamp("opened_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    closedBy: uuid("closed_by"),
    // PHASE-016 (T3): POS-grade linkage — the owning terminal, the
    // per-denomination blind count (BR-021), and the blind-count posture.
    posTerminalId: uuid("pos_terminal_id"),
    denominations: jsonb("denominations"),
    blindCount: boolean("blind_count").notNull().default(true),
  },
  (table) => [
    uniqueIndex("uq_cashier_shifts_one_open_per_account").on(table.tenantId, table.cashAccountId),
    index("ix_cashier_shifts_tenant_status").on(table.tenantId, table.status, table.openedAt),
    index("ix_cashier_shifts_tenant_terminal").on(table.tenantId, table.posTerminalId, table.status),
  ],
);

/** Imported bank statements (BR-022; idempotent per file hash). */
export const bankStatements = pgTable(
  "bank_statements",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    status: text("status").notNull().default("IMPORTED"),
    cashAccountId: uuid("cash_account_id").notNull(),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    fileName: text("file_name").notNull(),
    fileHash: text("file_hash").notNull(),
    adapterId: text("adapter_id").notNull(),
    openingBalance: numeric("opening_balance", { precision: 19, scale: 4 }),
    closingBalance: numeric("closing_balance", { precision: 19, scale: 4 }),
    lineCount: integer("line_count").notNull().default(0),
    importedAt: timestamp("imported_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    reconciledAt: timestamp("reconciled_at", { withTimezone: true, mode: "string" }),
    reconciledBy: uuid("reconciled_by"),
  },
  (table) => [
    uniqueIndex("uq_bank_statements_tenant_hash").on(table.tenantId, table.fileHash),
    index("ix_bank_statements_tenant_account_period").on(
      table.tenantId,
      table.cashAccountId,
      table.periodStart,
      table.periodEnd,
    ),
  ],
);

/** Statement lines — informational only, never ledger entries. */
export const bankStatementLines = pgTable(
  "bank_statement_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    bankStatementId: uuid("bank_statement_id").notNull(),
    lineNo: integer("line_no").notNull(),
    lineDate: date("line_date").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    reference: text("reference"),
    description: text("description"),
    matchedMovementId: uuid("matched_movement_id"),
    matchedAt: timestamp("matched_at", { withTimezone: true, mode: "string" }),
    matchedBy: uuid("matched_by"),
    matchMode: text("match_mode"),
  },
  (table) => [
    uniqueIndex("uq_bank_statement_lines_statement_no").on(table.bankStatementId, table.lineNo),
    index("ix_bank_statement_lines_tenant_statement").on(table.tenantId, table.bankStatementId, table.lineNo),
    index("ix_bank_statement_lines_tenant_movement").on(table.tenantId, table.matchedMovementId),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-009 — tax cluster (migration 0013): the six-treatment engine,
// jurisdiction packs (global reference data, ADR-0010), tenant tax codes +
// registrations + staged pack bindings, the INV-012 document-summary
// substrate, VAT returns, and the e-invoicing submission registry (schema
// only — adapters PHASE-023).
// ---------------------------------------------------------------------------

/** Tax treatments (TAX_ENGINE §1) — global reference, seed-only. */
export const taxTreatments = pgTable(
  "tax_treatments",
  {
    key: text("key").primaryKey(),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull(),
    taxable: boolean("taxable").notNull(),
    outputTaxBox: text("output_tax_box"),
    inputTaxBox: text("input_tax_box"),
    sortOrder: integer("sort_order").notNull(),
  },
);

/** Jurisdiction packs (COUNTRY_PACKS §2–§5) — global reference, seed-only. */
export const jurisdictions = pgTable(
  "jurisdictions",
  {
    id: uuid("id").primaryKey(),
    countryCode: char("country_code", { length: 2 }).notNull().unique(),
    countryName: text("country_name").notNull(),
    countryNameAr: text("country_name_ar").notNull(),
    currencyCode: char("currency_code", { length: 3 }).notNull(),
    minorUnits: integer("minor_units").notNull(),
    vatStatus: text("vat_status").notNull(),
    packVersion: text("pack_version").notNull(),
    descriptor: jsonb("descriptor").notNull(),
    verificationStatus: text("verification_status").notNull().default("REQUIRES_VERIFICATION"),
    sourceRef: text("source_ref").notNull(),
    verifiedAt: timestamp("verified_at", { withTimezone: true, mode: "string" }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
);

/** Versioned effective-dated pack rates (TAX_ENGINE §3) — global reference. */
export const jurisdictionTaxRates = pgTable(
  "jurisdiction_tax_rates",
  {
    id: uuid("id").primaryKey(),
    jurisdictionId: uuid("jurisdiction_id").notNull(),
    treatment: text("treatment").notNull(),
    rate: numeric("rate", { precision: 8, scale: 4 }).notNull(),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    sourceRef: text("source_ref").notNull(),
    verifiedAt: timestamp("verified_at", { withTimezone: true, mode: "string" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_jurisdiction_rates_window").on(
      table.jurisdictionId,
      table.treatment,
      table.effectiveFrom,
    ),
    index("ix_jurisdiction_rates_lookup").on(
      table.jurisdictionId,
      table.treatment,
      table.effectiveFrom,
    ),
  ],
);

/** Tenant tax codes — the treatment binder bound to a jurisdiction pack. */
export const taxCodes = pgTable(
  "tax_codes",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    countryCode: char("country_code", { length: 2 }).notNull(),
    defaultTreatment: text("default_treatment").notNull(),
    snapshotPolicy: text("snapshot_policy").notNull().default("STAMP_AT_POSTING"),
    status: text("status").notNull().default("ACTIVE"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_tax_codes_tenant_code").on(table.tenantId, table.code),
    index("ix_tax_codes_tenant_country_status").on(
      table.tenantId,
      table.countryCode,
      table.status,
    ),
  ],
);

/** Tenant tax registrations per jurisdiction (TAX_ENGINE §1). */
export const taxRegistrations = pgTable(
  "tax_registrations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    countryCode: char("country_code", { length: 2 }).notNull(),
    status: text("status").notNull(),
    registrationNumber: text("registration_number"),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    deregisteredAt: date("deregistered_at"),
    note: text("note"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_tax_registrations_tenant_country").on(table.tenantId, table.countryCode),
    index("ix_tax_registrations_tenant_country").on(table.tenantId, table.countryCode),
  ],
);

/** Staged pack bindings — the tenant's pinned pack version per country. */
export const taxPackBindings = pgTable(
  "tax_pack_bindings",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    countryCode: char("country_code", { length: 2 }).notNull(),
    packVersion: text("pack_version").notNull(),
    appliedAt: timestamp("applied_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    appliedBy: uuid("applied_by"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_tax_pack_bindings_tenant_country").on(table.tenantId, table.countryCode),
  ],
);

/** Document tax summaries — INV-012's document side, append-only. */
export const taxDocumentSummaries = pgTable(
  "tax_document_summaries",
  {
    id: uuid("id").primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id").notNull(),
    documentDate: date("document_date").notNull(),
    fiscalPeriodId: uuid("fiscal_period_id"),
    countryCode: char("country_code", { length: 2 }).notNull(),
    direction: text("direction").notNull(),
    treatment: text("treatment").notNull(),
    rate: numeric("rate", { precision: 8, scale: 4 }).notNull(),
    taxCodeId: uuid("tax_code_id"),
    taxableBase: numeric("taxable_base", { precision: 19, scale: 4 }).notNull(),
    taxAmount: numeric("tax_amount", { precision: 19, scale: 4 }).notNull(),
    snapshot: jsonb("snapshot").notNull(),
  },
  (table) => [
    uniqueIndex("uq_tax_document_summaries_group").on(
      table.tenantId,
      table.sourceType,
      table.sourceId,
      table.direction,
      table.treatment,
      table.rate,
      table.taxCodeId,
    ),
    index("ix_tax_summaries_period").on(
      table.tenantId,
      table.countryCode,
      table.documentDate,
      table.direction,
    ),
    index("ix_tax_summaries_source").on(table.tenantId, table.sourceType, table.sourceId),
  ],
);

/** VAT returns — draft → ready (INV-012 green) → filed-by-human. */
export const vatReturns = pgTable(
  "vat_returns",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    countryCode: char("country_code", { length: 2 }).notNull(),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    status: text("status").notNull().default("DRAFT"),
    summary: jsonb("summary").notNull(),
    crossCheck: jsonb("cross_check").notNull(),
    crossCheckOk: boolean("cross_check_ok").notNull().default(false),
    preparedAt: timestamp("prepared_at", { withTimezone: true, mode: "string" }),
    preparedBy: uuid("prepared_by"),
    filedAt: timestamp("filed_at", { withTimezone: true, mode: "string" }),
    filedBy: uuid("filed_by"),
    filingReference: text("filing_reference"),
    filingNote: text("filing_note"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_vat_returns_window").on(
      table.tenantId,
      table.countryCode,
      table.periodStart,
      table.periodEnd,
    ),
    index("ix_vat_returns_tenant_period").on(
      table.tenantId,
      table.countryCode,
      table.periodStart,
      table.periodEnd,
    ),
  ],
);

/**
 * E-invoicing submission registry — OPERATIONAL since PHASE-023 (migration
 * 0035): 1:N per adapter (RELATIONSHIPS.md), retry chains via
 * retry_of_submission_id (append-only history — a resubmission is a NEW
 * row), sealed payload/response artifacts (files module), and the retry
 * sweep on (status, next_attempt_at).
 */
export const eInvoicingSubmissions = pgTable(
  "e_invoicing_submissions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    countryCode: char("country_code", { length: 2 }).notNull(),
    adapterId: text("adapter_id").notNull(),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id").notNull(),
    status: text("status").notNull().default("PENDING"),
    payloadDigest: text("payload_digest"),
    authorityReference: text("authority_reference"),
    // PHASE-023 (migration 0035) operational columns.
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true, mode: "string" }),
    retryOfSubmissionId: uuid("retry_of_submission_id"),
    authorityRefs: jsonb("authority_refs").notNull().default([]),
    payloadFileId: uuid("payload_file_id"),
    responseFileId: uuid("response_file_id"),
    reportedAt: timestamp("reported_at", { withTimezone: true, mode: "string" }),
    lastErrorCode: text("last_error_code"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    respondedAt: timestamp("responded_at", { withTimezone: true, mode: "string" }),
    errorDetail: jsonb("error_detail"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    // Registry idempotency: ONE LIVE row per document × adapter — REJECTED/
    // FAILED rows are history (the retry chain appends new rows).
    uniqueIndex("uq_einvoicing_submissions_live")
      .on(table.tenantId, table.sourceType, table.sourceId, table.adapterId)
      .where(
        sql`${table.status} IN ('PENDING', 'GENERATED', 'SIGNED', 'SUBMITTED', 'ACCEPTED', 'REPORTED')`,
      ),
    index("ix_einvoicing_submissions_retry_of").on(
      table.tenantId,
      table.retryOfSubmissionId,
    ),
    index("ix_einvoicing_submissions_retry")
      .on(table.status, table.nextAttemptAt)
      .where(sql`${table.status} IN ('PENDING', 'GENERATED', 'SIGNED', 'SUBMITTED')`),
    index("ix_e_invoicing_tenant_status").on(
      table.tenantId,
      table.countryCode,
      table.status,
    ),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-023 · External Integrations cluster (migration
// 0035_external_integrations.sql; TABLES/tax-compliance.md §e-invoicing).
// The S-10 certificate registry (secret-store PATH only — key material
// lives in the files store), its append-only usage audit, the per-tenant
// adapter rollout flags (default OFF), the bank-statement parked lines +
// seeded format registry, the commerce channel staging tables, and the
// billing payout batches.
// ---------------------------------------------------------------------------

/**
 * S-10 certificate registry (SECRETS §6 HIGHEST): metadata + lifecycle
 * ONLY — the encrypted blob is external (files store
 * einvoicing/{jurisdiction}/{tenant}/…). Signing-job-only access; expiry
 * alerts 30/14/7 (expires_alerted_at dedupes per threshold); offboarding
 * purge removes secret paths.
 */
export const eInvoicingCertificates = pgTable(
  "e_invoicing_certificates",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    countryCode: char("country_code", { length: 2 }).notNull(),
    adapterId: text("adapter_id").notNull(),
    label: text("label").notNull(),
    keyVersion: text("key_version").notNull(),
    secretPath: text("secret_path").notNull(),
    fingerprint: text("fingerprint").notNull(),
    notBefore: timestamp("not_before", { withTimezone: true, mode: "string" }).notNull(),
    notAfter: timestamp("not_after", { withTimezone: true, mode: "string" }).notNull(),
    status: text("status").notNull().default("ACTIVE"),
    enrolledBy: uuid("enrolled_by"),
    enrolledAt: timestamp("enrolled_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    rotatedFromId: uuid("rotated_from_id"),
    signCount: bigint("sign_count", { mode: "number" }).notNull().default(0),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true, mode: "string" }),
    expiresAlertedAt: jsonb("expires_alerted_at").notNull().default({}),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_e_invoicing_certificates_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_e_invoicing_certificates_path").on(table.secretPath),
    index("ix_einvoicing_certs_tenant").on(
      table.tenantId,
      table.adapterId,
      table.status,
    ),
  ],
);

/**
 * Append-only certificate usage audit — every decrypt/sign writes a row
 * (the signing-volume dashboard substrate). INSERT + SELECT only (grants);
 * retention sweeps bound growth.
 */
export const eInvoicingCertificateUsage = pgTable(
  "e_invoicing_certificate_usage",
  {
    id: uuid("id").primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    certificateId: uuid("certificate_id").notNull(),
    submissionId: uuid("submission_id"),
    operation: text("operation").notNull(),
    keyVersion: text("key_version").notNull(),
    usedAt: timestamp("used_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_einvoicing_cert_usage_id_tenant").on(table.id, table.tenantId),
    index("ix_einvoicing_cert_usage_cert").on(
      table.tenantId,
      table.certificateId,
      table.usedAt,
    ),
  ],
);

/**
 * Per-tenant adapter rollout flag (T13) — default OFF; enabling requires a
 * provisioned ACTIVE certificate (service gate) and is audited. NEVER the
 * global feature_flags table (platform L8 vs tenant configuration).
 */
export const eInvoicingAdapterSettings = pgTable(
  "e_invoicing_adapter_settings",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    adapterId: text("adapter_id").notNull(),
    countryCode: char("country_code", { length: 2 }).notNull(),
    enabled: boolean("enabled").notNull().default(false),
    config: jsonb("config").notNull().default({}),
    enabledBy: uuid("enabled_by"),
    enabledAt: timestamp("enabled_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_e_invoicing_adapter_settings").on(table.tenantId, table.adapterId),
  ],
);

/**
 * Parked unparseable bank-statement rows (T7) — raw cells verbatim,
 * amounts NEVER guessed; resolution writes the mapped bank_statement_line
 * and links it; discard records why.
 */
export const bankStatementParkedLines = pgTable(
  "bank_statement_parked_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    statementId: uuid("statement_id").notNull(),
    lineIndex: integer("line_index").notNull(),
    rawCells: jsonb("raw_cells").notNull(),
    rawLine: text("raw_line").notNull(),
    parkedReason: text("parked_reason").notNull(),
    status: text("status").notNull().default("PARKED"),
    resolvedLineId: uuid("resolved_line_id"),
    resolvedBy: uuid("resolved_by"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true, mode: "string" }),
    resolutionNote: text("resolution_note"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_bank_parked_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_bank_parked_lines_slot").on(table.statementId, table.lineIndex),
    index("ix_bank_parked_tenant_status").on(table.tenantId, table.status),
  ],
);

/**
 * Commerce channel orders staged for the server-decision conflict policy
 * (T8) — upsert by natural key (tenant, channel, channel order id);
 * financial-field drift on re-import flags CONFLICT with the previous
 * payload preserved; resolution is an explicit human decision (ADR-0012 —
 * no LWW anywhere).
 */
export const commerceChannelOrders = pgTable(
  "commerce_channel_orders",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    channelAdapterId: text("channel_adapter_id").notNull(),
    channelOrderId: text("channel_order_id").notNull(),
    payload: jsonb("payload").notNull(),
    status: text("status").notNull().default("IMPORTED"),
    conflictDetail: jsonb("conflict_detail"),
    importBatchId: uuid("import_batch_id"),
    resolvedBy: uuid("resolved_by"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true, mode: "string" }),
    resolution: text("resolution"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_commerce_channel_orders_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_commerce_channel_orders_natural").on(
      table.tenantId,
      table.channelAdapterId,
      table.channelOrderId,
    ),
    index("ix_commerce_orders_tenant_status").on(
      table.tenantId,
      table.channelAdapterId,
      table.status,
    ),
  ],
);

/**
 * Commerce import batch bookkeeping (T8) — the Idempotency-Key per batch
 * (a duplicate batch replays the recorded outcome without re-pulling),
 * cursors before/after, and the per-batch counters the UI surfaces.
 */
export const commerceChannelImports = pgTable(
  "commerce_channel_imports",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    channelAdapterId: text("channel_adapter_id").notNull(),
    batchKey: text("batch_key").notNull(),
    cursorBefore: jsonb("cursor_before"),
    cursorAfter: jsonb("cursor_after"),
    pulledCount: integer("pulled_count").notNull().default(0),
    importedCount: integer("imported_count").notNull().default(0),
    skippedCount: integer("skipped_count").notNull().default(0),
    conflictCount: integer("conflict_count").notNull().default(0),
    status: text("status").notNull().default("COMPLETED"),
    error: text("error"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_commerce_imports_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_commerce_imports_batch").on(
      table.tenantId,
      table.channelAdapterId,
      table.batchKey,
    ),
  ],
);

/**
 * Provider payout batches (T6) — the row records what the provider
 * REPORTED (gross/fee/net per batch); reconciliation compares against
 * settled platform payments in the window: RECONCILED or DRIFT with the
 * reported-vs-computed detail (drift NEVER auto-corrected). Sandbox-depth
 * until DR-002 decides the provider.
 */
export const billingPayouts = pgTable(
  "billing_payouts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    providerId: text("provider_id").notNull(),
    providerRef: text("provider_ref").notNull(),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    grossAmount: numeric("gross_amount", { precision: 18, scale: 4 }).notNull(),
    feeAmount: numeric("fee_amount", { precision: 18, scale: 4 }).notNull(),
    netAmount: numeric("net_amount", { precision: 18, scale: 4 }).notNull(),
    currencyCode: char("currency_code", { length: 3 }).notNull(),
    status: text("status").notNull().default("PENDING"),
    settledPaymentCount: integer("settled_payment_count"),
    reconciledAt: timestamp("reconciled_at", { withTimezone: true, mode: "string" }),
    driftDetail: jsonb("drift_detail"),
    raw: jsonb("raw"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_billing_payouts_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_billing_payouts_ref").on(table.providerId, table.providerRef),
    index("ix_billing_payouts_tenant").on(table.tenantId, table.status, table.periodEnd),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-010 inventory cluster (migrations 0014_inventory_core.sql +
// 0015_inventory_tracking.sql; TABLES/trade-inventory.md §inventory).

/** Warehouses: stock locations under a branch (G-15 account override). */
export const warehouses = pgTable(
  "warehouses",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    branchId: uuid("branch_id").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    inventoryAccountId: uuid("inventory_account_id"),
    isActive: boolean("is_active").notNull().default(true),
    deactivatedAt: timestamp("deactivated_at", { withTimezone: true, mode: "string" }),
    deactivatedBy: uuid("deactivated_by"),
    note: text("note"),
    // PHASE-017 (migration 0025): the VAN type + rep binding — a van is an
    // ordinary warehouse that a distribution rep carries (load-out/unload
    // are ordinary two-leg transfers; no valuation account of its own
    // unless the tenant maps branch-distinct inventory accounts).
    type: text("type").notNull().default("STANDARD"),
    repId: uuid("rep_id"),
    // PHASE-018 (migration 0026): the RAW/WIP/FG convention tag — display
    // and onboarding sugar only; no behavior depends on it.
    role: text("role"),
  },
  (table) => [
    uniqueIndex("uq_warehouses_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_warehouses_tenant_code").on(table.tenantId, table.code),
    uniqueIndex("uq_warehouses_tenant_name").on(table.tenantId, table.name),
    index("ix_warehouses_tenant_branch").on(table.tenantId, table.branchId),
    index("ix_warehouses_tenant_active").on(table.tenantId, table.isActive),
    index("ix_warehouses_tenant_type").on(table.tenantId, table.type, table.isActive),
  ],
);

/** Per-item-per-warehouse defaults (BR-019 reorder substrate). */
export const itemWarehouseSettings = pgTable(
  "item_warehouse_settings",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    itemId: uuid("item_id").notNull(),
    warehouseId: uuid("warehouse_id").notNull(),
    reorderLevel: numeric("reorder_level", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    minQty: numeric("min_qty", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    lastReorderAlertedAt: timestamp("last_reorder_alerted_at", {
      withTimezone: true,
      mode: "string",
    }),
  },
  (table) => [
    uniqueIndex("uq_item_warehouse_settings_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_item_warehouse_settings_tenant_item_wh").on(
      table.tenantId,
      table.itemId,
      table.warehouseId,
    ),
    index("ix_item_warehouse_settings_tenant_wh").on(table.tenantId, table.warehouseId),
  ],
);

/**
 * Stock movements — the append-only ledger 🔒 (INV-010/017/018). No
 * updated_at: the table is INSERT-only (grants + guard trigger mirror
 * cash_movements). qty is always positive; direction carries the sign;
 * value_amount is the exact 4-decimal journal quantum.
 */
export const stockMoves = pgTable(
  "stock_moves",
  {
    id: uuid("id").primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    itemId: uuid("item_id").notNull(),
    warehouseId: uuid("warehouse_id").notNull(),
    direction: text("direction").notNull(),
    moveKind: text("move_kind").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    unitCost: numeric("unit_cost", { precision: 19, scale: 6 }).notNull(),
    valueAmount: numeric("value_amount", { precision: 19, scale: 4 }).notNull(),
    batchId: uuid("batch_id"),
    serialId: uuid("serial_id"),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id").notNull(),
    movedAt: date("moved_at").notNull(),
    reason: text("reason"),
    memo: text("memo"),
    memoAr: text("memo_ar"),
    postedJournalId: uuid("posted_journal_id"),
    // PHASE-044 (0067 §7): the bin/LPN endpoints — additive nullable (the
    // 0065 §4 precedent; pre-WMS history keeps NULL).
    sourceBinId: uuid("source_bin_id"),
    targetBinId: uuid("target_bin_id"),
    lpnId: uuid("lpn_id"),
  },
  (table) => [
    uniqueIndex("uq_stock_moves_id_tenant").on(table.id, table.tenantId),
    index("ix_stock_moves_tenant_source_bin").on(table.tenantId, table.sourceBinId),
    index("ix_stock_moves_tenant_target_bin").on(table.tenantId, table.targetBinId),
    index("ix_stock_moves_tenant_lpn").on(table.tenantId, table.lpnId),
    index("ix_stock_moves_tenant_item_wh_date").on(
      table.tenantId,
      table.itemId,
      table.warehouseId,
      table.movedAt,
    ),
    index("ix_stock_moves_tenant_wh_date").on(table.tenantId, table.warehouseId, table.movedAt),
    index("ix_stock_moves_tenant_source").on(table.tenantId, table.sourceType, table.sourceId),
    index("ix_stock_moves_tenant_journal").on(table.tenantId, table.postedJournalId),
    index("ix_stock_moves_tenant_batch").on(table.tenantId, table.batchId),
    index("ix_stock_moves_tenant_serial").on(table.tenantId, table.serialId),
  ],
);

/** FIFO cost layers (created at receipt; consumed rows stay at qty 0). */
export const stockLayers = pgTable(
  "stock_layers",
  {
    id: uuid("id").primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull(),
    itemId: uuid("item_id").notNull(),
    warehouseId: uuid("warehouse_id").notNull(),
    remainingQty: numeric("remaining_qty", { precision: 19, scale: 6 }).notNull(),
    unitCost: numeric("unit_cost", { precision: 19, scale: 6 }).notNull(),
    sourceMoveId: uuid("source_move_id"),
    receivedAt: date("received_at").notNull(),
  },
  (table) => [
    uniqueIndex("uq_stock_layers_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_stock_layers_source_move").on(table.tenantId, table.sourceMoveId),
    index("ix_stock_layers_tenant_item_wh_received").on(
      table.tenantId,
      table.itemId,
      table.warehouseId,
      table.receivedAt,
    ),
  ],
);

/** On-hand read model (transactionally maintained; BR-013 negative policy). */
export const itemStock = pgTable(
  "item_stock",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    itemId: uuid("item_id").notNull(),
    warehouseId: uuid("warehouse_id").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    avgCost: numeric("avg_cost", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
  },
  (table) => [
    uniqueIndex("uq_item_stock_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_item_stock_tenant_item_wh").on(
      table.tenantId,
      table.itemId,
      table.warehouseId,
    ),
    index("ix_item_stock_tenant_wh").on(table.tenantId, table.warehouseId),
  ],
);

/** Stock transfers (DRAFT → IN_TRANSIT → POSTED; BR-16/G-15). */
export const stockTransfers = pgTable(
  "stock_transfers",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    transferNo: text("transfer_no"),
    fromWarehouseId: uuid("from_warehouse_id").notNull(),
    toWarehouseId: uuid("to_warehouse_id").notNull(),
    status: text("status").notNull().default("DRAFT"),
    dispatchDate: date("dispatch_date"),
    dispatchedBy: uuid("dispatched_by"),
    receiveDate: date("receive_date"),
    receivedBy: uuid("received_by"),
    postedJournalId: uuid("posted_journal_id"),
    // PHASE-043 (0079): the suggestion this transfer was converted from
    // (the TRANSFER leg of the bidirectional conversion link — acceptance
    // criterion 3; the 0076 PO/MO pair completed for all three types).
    mrpSuggestionId: uuid("mrp_suggestion_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_stock_transfers_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_stock_transfers_tenant_no").on(table.tenantId, table.transferNo),
    index("ix_stock_transfers_tenant_status").on(table.tenantId, table.status, table.createdAt),
    index("ix_stock_transfers_tenant_from").on(table.tenantId, table.fromWarehouseId),
    index("ix_stock_transfers_tenant_to").on(table.tenantId, table.toWarehouseId),
  ],
);

/** Transfer lines: one line per item per transfer. */
export const stockTransferLines = pgTable(
  "stock_transfer_lines",
  {
    id: uuid("id").primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull(),
    transferId: uuid("transfer_id").notNull(),
    lineNo: integer("line_no").notNull(),
    itemId: uuid("item_id").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
  },
  (table) => [
    uniqueIndex("uq_stock_transfer_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_stock_transfer_lines_no").on(table.transferId, table.lineNo),
    uniqueIndex("uq_stock_transfer_lines_item").on(table.tenantId, table.transferId, table.itemId),
    index("ix_stock_transfer_lines_tenant_transfer").on(table.tenantId, table.transferId, table.lineNo),
  ],
);

/** Manual stock adjustments (G-13/G-14; reason OTHER needs counter account). */
export const stockAdjustments = pgTable(
  "stock_adjustments",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    adjustmentNo: text("adjustment_no"),
    warehouseId: uuid("warehouse_id").notNull(),
    itemId: uuid("item_id").notNull(),
    reason: text("reason").notNull(),
    deltaQty: numeric("delta_qty", { precision: 19, scale: 6 }).notNull(),
    unitCost: numeric("unit_cost", { precision: 19, scale: 6 }),
    counterAccountId: uuid("counter_account_id"),
    status: text("status").notNull().default("DRAFT"),
    postingDate: date("posting_date"),
    postedBy: uuid("posted_by"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedJournalId: uuid("posted_journal_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_stock_adjustments_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_stock_adjustments_tenant_no").on(table.tenantId, table.adjustmentNo),
    index("ix_stock_adjustments_tenant_status").on(table.tenantId, table.status, table.createdAt),
    index("ix_stock_adjustments_tenant_wh").on(table.tenantId, table.warehouseId),
  ],
);

/** Soft reservations (availability netting only — hard policies PHASE-015). */
export const stockReservations = pgTable(
  "stock_reservations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    itemId: uuid("item_id").notNull(),
    warehouseId: uuid("warehouse_id").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    holderType: text("holder_type").notNull(),
    holderId: uuid("holder_id"),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "string" }),
    status: text("status").notNull().default("ACTIVE"),
    releasedAt: timestamp("released_at", { withTimezone: true, mode: "string" }),
    releasedBy: uuid("released_by"),
    consumedAt: timestamp("consumed_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_stock_reservations_id_tenant").on(table.id, table.tenantId),
    index("ix_stock_reservations_netting").on(
      table.tenantId,
      table.itemId,
      table.warehouseId,
      table.status,
    ),
  ],
);

/** Batch/lot registry (BR-017 FEFO basis). */
export const itemBatches = pgTable(
  "item_batches",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    itemId: uuid("item_id").notNull(),
    batchNo: text("batch_no").notNull(),
    expiryDate: date("expiry_date"),
    sourceRef: text("source_ref"),
    status: text("status").notNull().default("ACTIVE"),
    // PHASE-018 (migration 0026): the producing order for an FG batch —
    // set once at completion (produced-batch provenance, the genealogy
    // upstream edge; never re-pointed).
    productionOrderId: uuid("production_order_id"),
  },
  (table) => [
    uniqueIndex("uq_item_batches_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_item_batches_tenant_item_no").on(table.tenantId, table.itemId, table.batchNo),
    index("ix_item_batches_tenant_item_expiry").on(
      table.tenantId,
      table.itemId,
      table.expiryDate,
    ),
    index("ix_item_batches_tenant_status").on(table.tenantId, table.status),
    index("ix_item_batches_tenant_production_order")
      .on(table.tenantId, table.productionOrderId)
      .where(sql`${table.productionOrderId} IS NOT NULL`),
  ],
);

/** Serial/IMEI unit registry (BR-018 return binding). */
export const itemSerials = pgTable(
  "item_serials",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    itemId: uuid("item_id").notNull(),
    serialNo: text("serial_no").notNull(),
    imei: text("imei"),
    status: text("status").notNull().default("in_stock"),
    currentOwner: text("current_owner"),
    soldAt: date("sold_at"),
    returnedAt: date("returned_at"),
  },
  (table) => [
    uniqueIndex("uq_item_serials_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_item_serials_tenant_item_no").on(table.tenantId, table.itemId, table.serialNo),
    uniqueIndex("uq_item_serials_tenant_imei").on(table.tenantId, table.imei),
    index("ix_item_serials_tenant_item_status").on(table.tenantId, table.itemId, table.status),
  ],
);

/** Count sessions (DRAFT → COUNTED → VARIANCE_REVIEW → POSTED; BR-015). */
export const stockCounts = pgTable(
  "stock_counts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    countNo: text("count_no"),
    warehouseId: uuid("warehouse_id").notNull(),
    status: text("status").notNull().default("DRAFT"),
    blind: boolean("blind").notNull().default(false),
    snapshotAt: timestamp("snapshot_at", { withTimezone: true, mode: "string" }).notNull(),
    countedBy: uuid("counted_by"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    supervisorOverride: boolean("supervisor_override").notNull().default(false),
    postingDate: date("posting_date"),
    postedJournalId: uuid("posted_journal_id"),
    variance: jsonb("variance"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_stock_counts_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_stock_counts_tenant_no").on(table.tenantId, table.countNo),
    index("ix_stock_counts_tenant_status").on(table.tenantId, table.status, table.createdAt),
    index("ix_stock_counts_tenant_wh").on(table.tenantId, table.warehouseId),
  ],
);

/** Count lines (frozen snapshot + counted qty + variance value impact). */
export const stockCountLines = pgTable(
  "stock_count_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    stockCountId: uuid("stock_count_id").notNull(),
    lineNo: integer("line_no").notNull(),
    itemId: uuid("item_id").notNull(),
    batchId: uuid("batch_id"),
    systemQty: numeric("system_qty", { precision: 19, scale: 6 }).notNull(),
    countedQty: numeric("counted_qty", { precision: 19, scale: 6 }),
    recounted: boolean("recounted").notNull().default(false),
    recountNote: text("recount_note"),
    valueImpact: numeric("value_impact", { precision: 19, scale: 4 }),
  },
  (table) => [
    uniqueIndex("uq_stock_count_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_stock_count_lines_no").on(table.stockCountId, table.lineNo),
    uniqueIndex("uq_stock_count_lines_count_item_plain").on(table.stockCountId, table.itemId),
    uniqueIndex("uq_stock_count_lines_count_item_batch").on(
      table.stockCountId,
      table.itemId,
      table.batchId,
    ),
    index("ix_stock_count_lines_tenant_count").on(table.tenantId, table.stockCountId, table.lineNo),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-011 purchasing cluster (migrations 0016/0017): procure-to-pay
// documents (PR/PO/GRN/supplier invoice/debit note), landed costs, and the
// audited AP re-allocation documents. Posted rows are immutable by service
// discipline + shape CHECKs (the treasury pattern).

/** Internal requisitions (approval routing → PO). */
export const purchaseRequests = pgTable(
  "purchase_requests",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    branchId: uuid("branch_id").notNull(),
    requestNo: text("request_no"),
    neededBy: date("needed_by"),
    status: text("status").notNull().default("DRAFT"),
    note: text("note"),
    noteAr: text("note_ar"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    submittedBy: uuid("submitted_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    rejectedAt: timestamp("rejected_at", { withTimezone: true, mode: "string" }),
    rejectedBy: uuid("rejected_by"),
    rejectionReason: text("rejection_reason"),
    convertedOrderId: uuid("converted_order_id"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    cancelReason: text("cancel_reason"),
  },
  (table) => [
    uniqueIndex("uq_purchase_requests_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_purchase_requests_tenant_no").on(table.tenantId, table.requestNo),
    index("ix_purchase_requests_tenant_status").on(table.tenantId, table.status, table.createdAt),
    index("ix_purchase_requests_tenant_branch").on(table.tenantId, table.branchId),
  ],
);

export const purchaseRequestLines = pgTable(
  "purchase_request_lines",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    requestId: uuid("request_id").notNull(),
    lineNo: integer("line_no").notNull(),
    itemId: uuid("item_id").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_purchase_request_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_purchase_request_lines_req_line").on(
      table.tenantId,
      table.requestId,
      table.lineNo,
    ),
    index("ix_purchase_request_lines_tenant_item").on(table.tenantId, table.itemId),
  ],
);

/** Supplier orders (DRAFT → ISSUED → CLOSED; amendments as linked revisions). */
export const purchaseOrders = pgTable(
  "purchase_orders",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    branchId: uuid("branch_id").notNull(),
    supplierId: uuid("supplier_id").notNull(),
    orderNo: text("order_no"),
    orderDate: date("order_date").notNull(),
    expectedDate: date("expected_date"),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }),
    revisionOfId: uuid("revision_of_id"),
    revisionNo: integer("revision_no").notNull().default(1),
    // PHASE-038 (migration 0052, P-06): the linked CRM service contract —
    // contract-linked purchasing; NULLABLE additive column.
    contractId: uuid("contract_id"),
    // PHASE-043 (0076): the suggestion this PO was converted from (the
    // bidirectional link — acceptance criterion 3; the conversion itself
    // flows through the PHASE-038 create path, never duplicated).
    mrpSuggestionId: uuid("mrp_suggestion_id"),
    // PHASE-051 (W-35 — T-08, 0124, D-10/BR-106): the order's Incoterms
    // selection (the registry code as SNAPSHOT data — no FK by design,
    // the tenant-extensible registry) + the explicit import/export
    // marker (the mandate's second trigger arm — the owner's ruling (ج)
    // VERBATIM: currency ≠ base currency, or the order carries the tag).
    incotermCode: text("incoterm_code"),
    tradeDirection: text("trade_direction"),
    status: text("status").notNull().default("DRAFT"),
    totalNet: numeric("total_net", { precision: 19, scale: 4 }).notNull().default("0"),
    totalTax: numeric("total_tax", { precision: 19, scale: 4 }).notNull().default("0"),
    totalGross: numeric("total_gross", { precision: 19, scale: 4 }).notNull().default("0"),
    taxSummary: jsonb("tax_summary"),
    note: text("note"),
    noteAr: text("note_ar"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    submittedBy: uuid("submitted_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    rejectedAt: timestamp("rejected_at", { withTimezone: true, mode: "string" }),
    rejectedBy: uuid("rejected_by"),
    rejectionReason: text("rejection_reason"),
    issuedAt: timestamp("issued_at", { withTimezone: true, mode: "string" }),
    issuedBy: uuid("issued_by"),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    closedBy: uuid("closed_by"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    cancelReason: text("cancel_reason"),
  },
  (table) => [
    uniqueIndex("uq_purchase_orders_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_purchase_orders_tenant_no").on(table.tenantId, table.orderNo),
    index("ix_purchase_orders_tenant_status").on(table.tenantId, table.status, table.orderDate),
    index("ix_purchase_orders_tenant_supplier").on(table.tenantId, table.supplierId, table.orderDate),
    index("ix_purchase_orders_tenant_branch").on(table.tenantId, table.branchId),
    index("ix_purchase_orders_revision_chain").on(table.tenantId, table.revisionOfId),
  ],
);

export const purchaseOrderLines = pgTable(
  "purchase_order_lines",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    orderId: uuid("order_id").notNull(),
    lineNo: integer("line_no").notNull(),
    itemId: uuid("item_id").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    unitPrice: numeric("unit_price", { precision: 19, scale: 6 }).notNull().default("0"),
    taxCodeId: uuid("tax_code_id"),
    netAmount: numeric("net_amount", { precision: 19, scale: 4 }).notNull(),
    taxAmount: numeric("tax_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    priceSource: text("price_source").notNull().default("MANUAL"),
    requestLineId: uuid("request_line_id"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_purchase_order_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_purchase_order_lines_order_line").on(table.tenantId, table.orderId, table.lineNo),
    index("ix_purchase_order_lines_tenant_item").on(table.tenantId, table.itemId),
  ],
);

/** Goods-in documents (POSTED receives stock + GRNI accrual; golden G-07). */
export const goodsReceipts = pgTable(
  "goods_receipts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    branchId: uuid("branch_id").notNull(),
    supplierId: uuid("supplier_id").notNull(),
    poId: uuid("po_id"),
    warehouseId: uuid("warehouse_id").notNull(),
    receiptNo: text("receipt_no"),
    receiptDate: date("receipt_date").notNull(),
    status: text("status").notNull().default("DRAFT"),
    poLessReason: text("po_less_reason"),
    totalValue: numeric("total_value", { precision: 19, scale: 4 }).notNull().default("0"),
    note: text("note"),
    noteAr: text("note_ar"),
    postingDate: date("posting_date"),
    postedBy: uuid("posted_by"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedJournalId: uuid("posted_journal_id"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    cancelReason: text("cancel_reason"),
  },
  (table) => [
    uniqueIndex("uq_goods_receipts_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_goods_receipts_tenant_no").on(table.tenantId, table.receiptNo),
    index("ix_goods_receipts_tenant_status").on(table.tenantId, table.status, table.receiptDate),
    index("ix_goods_receipts_tenant_supplier").on(table.tenantId, table.supplierId, table.receiptDate),
    index("ix_goods_receipts_tenant_po").on(table.tenantId, table.poId),
    index("ix_goods_receipts_tenant_wh").on(table.tenantId, table.warehouseId),
  ],
);

export const goodsReceiptLines = pgTable(
  "goods_receipt_lines",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    receiptId: uuid("receipt_id").notNull(),
    lineNo: integer("line_no").notNull(),
    poLineId: uuid("po_line_id"),
    itemId: uuid("item_id").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    unitCost: numeric("unit_cost", { precision: 19, scale: 6 }).notNull().default("0"),
    valueAmount: numeric("value_amount", { precision: 19, scale: 4 }).notNull(),
    accountId: uuid("account_id"),
    batchNo: text("batch_no"),
    batchExpiry: date("batch_expiry"),
    serialIds: jsonb("serial_ids"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_goods_receipt_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_goods_receipt_lines_receipt_line").on(
      table.tenantId,
      table.receiptId,
      table.lineNo,
    ),
    index("ix_goods_receipt_lines_tenant_item").on(table.tenantId, table.itemId),
    index("ix_goods_receipt_lines_po_line").on(table.tenantId, table.poLineId),
  ],
);

/** AP invoices (G-08; match outcome recorded before approval — BR-009). */
export const supplierInvoices = pgTable(
  "supplier_invoices",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    branchId: uuid("branch_id").notNull(),
    supplierId: uuid("supplier_id").notNull(),
    invoiceNo: text("invoice_no").notNull(),
    internalNo: text("internal_no"),
    invoiceDate: date("invoice_date").notNull(),
    dueDate: date("due_date").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }),
    poId: uuid("po_id"),
    status: text("status").notNull().default("DRAFT"),
    matchStatus: text("match_status").notNull().default("PENDING"),
    matchResult: jsonb("match_result"),
    duplicateWarning: jsonb("duplicate_warning"),
    totalNet: numeric("total_net", { precision: 19, scale: 4 }).notNull().default("0"),
    totalTax: numeric("total_tax", { precision: 19, scale: 4 }).notNull().default("0"),
    totalGross: numeric("total_gross", { precision: 19, scale: 4 }).notNull().default("0"),
    taxSummary: jsonb("tax_summary"),
    note: text("note"),
    noteAr: text("note_ar"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    submittedBy: uuid("submitted_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    postingDate: date("posting_date"),
    postedBy: uuid("posted_by"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedJournalId: uuid("posted_journal_id"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    cancelReason: text("cancel_reason"),
  },
  (table) => [
    uniqueIndex("uq_supplier_invoices_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_supplier_invoices_tenant_internal").on(table.tenantId, table.internalNo),
    index("ix_supplier_invoices_tenant_status").on(table.tenantId, table.status, table.invoiceDate),
    index("ix_supplier_invoices_tenant_supplier_due").on(
      table.tenantId,
      table.supplierId,
      table.dueDate,
    ),
    index("ix_supplier_invoices_tenant_supplier_no").on(
      table.tenantId,
      table.supplierId,
      table.invoiceNo,
    ),
    index("ix_supplier_invoices_tenant_po").on(table.tenantId, table.poId),
  ],
);

export const supplierInvoiceLines = pgTable(
  "supplier_invoice_lines",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    invoiceId: uuid("invoice_id").notNull(),
    lineNo: integer("line_no").notNull(),
    grnLineId: uuid("grn_line_id"),
    poLineId: uuid("po_line_id"),
    itemId: uuid("item_id"),
    accountId: uuid("account_id"),
    description: text("description"),
    descriptionAr: text("description_ar"),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    unitPrice: numeric("unit_price", { precision: 19, scale: 6 }).notNull().default("0"),
    taxCodeId: uuid("tax_code_id"),
    vatRecoverable: boolean("vat_recoverable").notNull().default(true),
    netAmount: numeric("net_amount", { precision: 19, scale: 4 }).notNull(),
    taxAmount: numeric("tax_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    taxSnapshot: jsonb("tax_snapshot"),
    grniClearedValue: numeric("grni_cleared_value", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    stockRevalueValue: numeric("stock_revalue_value", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    note: text("note"),
    // PHASE-068 (W-319, migration 0267 §4; D-01/D-02 — the prepaid
    // flags, additive on the existing line register (the same family
    // as the sales-side deferral pair): every existing row lands
    // false/NULL, zero data change; the W-323 prepaid amortization
    // consumes the pair).
    isPrepaid: boolean("is_prepaid").notNull().default(false),
    prepaidScheduleId: uuid("prepaid_schedule_id"),
  },
  (table) => [
    uniqueIndex("uq_supplier_invoice_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_supplier_invoice_lines_invoice_line").on(
      table.tenantId,
      table.invoiceId,
      table.lineNo,
    ),
    index("ix_supplier_invoice_lines_tenant_item").on(table.tenantId, table.itemId),
    index("ix_supplier_invoice_lines_grn_line").on(table.tenantId, table.grnLineId),
  ],
);

/** AP corrections mirroring supplier invoices (golden G-09). */
export const debitNotes = pgTable(
  "debit_notes",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    branchId: uuid("branch_id").notNull(),
    supplierId: uuid("supplier_id").notNull(),
    refInvoiceId: uuid("ref_invoice_id").notNull(),
    noteNo: text("note_no"),
    noteDate: date("note_date").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }),
    status: text("status").notNull().default("DRAFT"),
    totalNet: numeric("total_net", { precision: 19, scale: 4 }).notNull().default("0"),
    totalTax: numeric("total_tax", { precision: 19, scale: 4 }).notNull().default("0"),
    totalGross: numeric("total_gross", { precision: 19, scale: 4 }).notNull().default("0"),
    taxSummary: jsonb("tax_summary"),
    note: text("note"),
    noteAr: text("note_ar"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    submittedBy: uuid("submitted_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    postingDate: date("posting_date"),
    postedBy: uuid("posted_by"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedJournalId: uuid("posted_journal_id"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    cancelReason: text("cancel_reason"),
  },
  (table) => [
    uniqueIndex("uq_debit_notes_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_debit_notes_tenant_no").on(table.tenantId, table.noteNo),
    index("ix_debit_notes_tenant_status").on(table.tenantId, table.status, table.noteDate),
    index("ix_debit_notes_tenant_supplier").on(table.tenantId, table.supplierId, table.noteDate),
    index("ix_debit_notes_ref_invoice").on(table.tenantId, table.refInvoiceId),
  ],
);

export const debitNoteLines = pgTable(
  "debit_note_lines",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    noteId: uuid("note_id").notNull(),
    lineNo: integer("line_no").notNull(),
    invoiceLineId: uuid("invoice_line_id"),
    itemId: uuid("item_id"),
    accountId: uuid("account_id"),
    description: text("description"),
    descriptionAr: text("description_ar"),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    unitPrice: numeric("unit_price", { precision: 19, scale: 6 }).notNull().default("0"),
    taxCodeId: uuid("tax_code_id"),
    vatRecoverable: boolean("vat_recoverable").notNull().default(true),
    netAmount: numeric("net_amount", { precision: 19, scale: 4 }).notNull(),
    taxAmount: numeric("tax_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    taxSnapshot: jsonb("tax_snapshot"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_debit_note_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_debit_note_lines_note_line").on(table.tenantId, table.noteId, table.lineNo),
    index("ix_debit_note_lines_tenant_item").on(table.tenantId, table.itemId),
  ],
);

/** Landed costs (PHASE-011 baseline — allocation math + remaining-qty constraint). */
export const landedCosts = pgTable(
  "landed_costs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    grnId: uuid("grn_id").notNull(),
    costNo: text("cost_no"),
    costType: text("cost_type").notNull(),
    vendorId: uuid("vendor_id"),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    allocationMethod: text("allocation_method").notNull().default("VALUE"),
    chargeAccountId: uuid("charge_account_id").notNull(),
    status: text("status").notNull().default("DRAFT"),
    allocatedToStock: numeric("allocated_to_stock", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    allocatedToCogs: numeric("allocated_to_cogs", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    note: text("note"),
    noteAr: text("note_ar"),
    postingDate: date("posting_date"),
    postedBy: uuid("posted_by"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedJournalId: uuid("posted_journal_id"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    cancelReason: text("cancel_reason"),
  },
  (table) => [
    uniqueIndex("uq_landed_costs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_landed_costs_tenant_no").on(table.tenantId, table.costNo),
    index("ix_landed_costs_tenant_grn").on(table.tenantId, table.grnId),
    index("ix_landed_costs_tenant_status").on(table.tenantId, table.status),
  ],
);

export const landedCostAllocations = pgTable(
  "landed_cost_allocations",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    landedCostId: uuid("landed_cost_id").notNull(),
    grnLineId: uuid("grn_line_id").notNull(),
    itemId: uuid("item_id").notNull(),
    warehouseId: uuid("warehouse_id").notNull(),
    qtyAtAllocation: numeric("qty_at_allocation", { precision: 19, scale: 6 }).notNull(),
    remainingQty: numeric("remaining_qty", { precision: 19, scale: 6 }).notNull(),
    allocatedAmount: numeric("allocated_amount", { precision: 19, scale: 4 }).notNull(),
    cogsAdjustmentAmount: numeric("cogs_adjustment_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    revalueAppliedAt: timestamp("revalue_applied_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_landed_cost_allocations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_landed_cost_allocations_cost_line").on(
      table.tenantId,
      table.landedCostId,
      table.grnLineId,
    ),
    index("ix_landed_cost_allocations_tenant_item").on(
      table.tenantId,
      table.itemId,
      table.warehouseId,
    ),
  ],
);

/** Audited AP re-allocation documents (post-allocation moves, BR-027/§3.3). */
export const purchaseReallocations = pgTable(
  "purchase_reallocations",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    docNo: text("doc_no"),
    paymentId: uuid("payment_id").notNull(),
    supplierId: uuid("supplier_id").notNull(),
    reason: text("reason").notNull(),
    status: text("status").notNull().default("POSTED"),
    totalAmount: numeric("total_amount", { precision: 19, scale: 4 }).notNull(),
    executedAt: timestamp("executed_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_purchase_reallocations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_purchase_reallocations_tenant_no").on(table.tenantId, table.docNo),
    index("ix_purchase_reallocations_tenant_payment").on(table.tenantId, table.paymentId),
    index("ix_purchase_reallocations_tenant_supplier").on(
      table.tenantId,
      table.supplierId,
      table.createdAt,
    ),
  ],
);

export const purchaseReallocationLines = pgTable(
  "purchase_reallocation_lines",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    reallocationId: uuid("reallocation_id").notNull(),
    lineNo: integer("line_no").notNull(),
    fromOpenItemId: uuid("from_open_item_id"),
    toOpenItemId: uuid("to_open_item_id"),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
  },
  (table) => [
    uniqueIndex("uq_purchase_reallocation_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_purchase_reallocation_lines_doc_line").on(
      table.tenantId,
      table.reallocationId,
      table.lineNo,
    ),
    index("ix_purchase_reallocation_lines_tenant_doc").on(
      table.tenantId,
      table.reallocationId,
    ),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-012 sales cluster (migrations 0018_sales_core + 0019_sales_ar).
// Mirror rule: column-for-column with the SQL (sync docs rule); draft-
// lifecycle tables (SELECT/INSERT/UPDATE), posted rows immutable by service
// discipline + shape CHECKs; the re-allocation pair is INSERT-only.
// ---------------------------------------------------------------------------

/** Sales reps (§2.10 T12): attribution only — commissions are PHASE-017. */
export const salesReps = pgTable(
  "sales_reps",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    email: text("email"),
    phone: text("phone"),
    status: text("status").notNull().default("ACTIVE"),
    note: text("note"),
    noteAr: text("note_ar"),
    // PHASE-017 (migration 0025): commission rule columns (T12) — flat
    // percentage or tiered bands on the INVOICED or COLLECTED base; runs
    // accrue at run time (POSTING_ENGINE §4 row).
    commissionMethod: text("commission_method").notNull().default("NONE"),
    commissionRate: numeric("commission_rate", { precision: 7, scale: 4 }).notNull().default("0"),
    commissionBasis: text("commission_basis").notNull().default("INVOICED"),
    commissionTiers: jsonb("commission_tiers"),
  },
  (table) => [
    uniqueIndex("uq_sales_reps_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_sales_reps_tenant_code").on(table.tenantId, table.code),
    index("ix_sales_reps_tenant_status").on(table.tenantId, table.status, table.code),
  ],
);

/** Quotations (§2.1; BR-006 validity, no ledger effect). */
export const quotations = pgTable(
  "quotations",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    branchId: uuid("branch_id").notNull(),
    customerId: uuid("customer_id").notNull(),
    salesRepId: uuid("sales_rep_id"),
    quoteNo: text("quote_no"),
    quoteDate: date("quote_date").notNull(),
    validUntil: date("valid_until").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }),
    status: text("status").notNull().default("DRAFT"),
    totalNet: numeric("total_net", { precision: 19, scale: 4 }).notNull().default("0"),
    totalTax: numeric("total_tax", { precision: 19, scale: 4 }).notNull().default("0"),
    totalGross: numeric("total_gross", { precision: 19, scale: 4 }).notNull().default("0"),
    note: text("note"),
    noteAr: text("note_ar"),
    sentAt: timestamp("sent_at", { withTimezone: true, mode: "string" }),
    sentBy: uuid("sent_by"),
    acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: "string" }),
    acceptedBy: uuid("accepted_by"),
    rejectedAt: timestamp("rejected_at", { withTimezone: true, mode: "string" }),
    rejectedBy: uuid("rejected_by"),
    rejectionReason: text("rejection_reason"),
    convertedOrderId: uuid("converted_order_id"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    cancelReason: text("cancel_reason"),
  },
  (table) => [
    uniqueIndex("uq_quotations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_quotations_tenant_no").on(table.tenantId, table.quoteNo),
    index("ix_quotations_tenant_status").on(table.tenantId, table.status, table.quoteDate),
    index("ix_quotations_tenant_customer").on(table.tenantId, table.customerId, table.quoteDate),
  ],
);

export const quotationLines = pgTable(
  "quotation_lines",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    quotationId: uuid("quotation_id").notNull(),
    lineNo: integer("line_no").notNull(),
    itemId: uuid("item_id").notNull(),
    description: text("description"),
    descriptionAr: text("description_ar"),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    unitPrice: numeric("unit_price", { precision: 19, scale: 6 }).notNull().default("0"),
    discountAmount: numeric("discount_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    taxCodeId: uuid("tax_code_id"),
    netAmount: numeric("net_amount", { precision: 19, scale: 4 }).notNull(),
    taxAmount: numeric("tax_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    note: text("note"),
    // PHASE-060 (W-180 — 0208, D-08): the price-resolution trace
    // breadcrumb frozen into the quote at creation (each layer's
    // candidate + the rejection reason; posted documents immutable).
    priceTrace: jsonb("price_trace"),
  },
  (table) => [
    uniqueIndex("uq_quotation_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_quotation_lines_quote_line").on(table.tenantId, table.quotationId, table.lineNo),
    index("ix_quotation_lines_tenant_quote").on(table.tenantId, table.quotationId),
  ],
);

/** Sales orders (§2.2): soft-reservation seam + BR-029 numbering at issue. */
export const salesOrders = pgTable(
  "sales_orders",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    branchId: uuid("branch_id").notNull(),
    customerId: uuid("customer_id").notNull(),
    salesRepId: uuid("sales_rep_id"),
    warehouseId: uuid("warehouse_id").notNull(),
    quotationId: uuid("quotation_id"),
    orderNo: text("order_no"),
    orderDate: date("order_date").notNull(),
    expectedDate: date("expected_date"),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }),
    // PHASE-051 (W-35 — T-08, 0124, D-10/BR-106): the order's Incoterms
    // selection (the registry code as SNAPSHOT data — no FK by design,
    // the tenant-extensible registry) + the explicit import/export
    // marker (the mandate's second trigger arm — the export leg rides
    // the sales side).
    incotermCode: text("incoterm_code"),
    tradeDirection: text("trade_direction"),
    status: text("status").notNull().default("DRAFT"),
    totalNet: numeric("total_net", { precision: 19, scale: 4 }).notNull().default("0"),
    totalTax: numeric("total_tax", { precision: 19, scale: 4 }).notNull().default("0"),
    totalGross: numeric("total_gross", { precision: 19, scale: 4 }).notNull().default("0"),
    note: text("note"),
    noteAr: text("note_ar"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    submittedBy: uuid("submitted_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    issuedAt: timestamp("issued_at", { withTimezone: true, mode: "string" }),
    issuedBy: uuid("issued_by"),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    closedBy: uuid("closed_by"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    cancelReason: text("cancel_reason"),
  },
  (table) => [
    uniqueIndex("uq_sales_orders_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_sales_orders_tenant_no").on(table.tenantId, table.orderNo),
    index("ix_sales_orders_tenant_status").on(table.tenantId, table.status, table.orderDate),
    index("ix_sales_orders_tenant_customer").on(table.tenantId, table.customerId, table.orderDate),
  ],
);

export const salesOrderLines = pgTable(
  "sales_order_lines",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    orderId: uuid("order_id").notNull(),
    lineNo: integer("line_no").notNull(),
    itemId: uuid("item_id").notNull(),
    description: text("description"),
    descriptionAr: text("description_ar"),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    unitPrice: numeric("unit_price", { precision: 19, scale: 6 }).notNull().default("0"),
    discountAmount: numeric("discount_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    taxCodeId: uuid("tax_code_id"),
    netAmount: numeric("net_amount", { precision: 19, scale: 4 }).notNull(),
    taxAmount: numeric("tax_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    reservationId: uuid("reservation_id"),
    // PHASE-043 (0076, M-06/S-10): the ATP stamps — the user's promise
    // date, the engine's verdict (OK | SHORT — the over-promise warning)
    // and its suggested date (CTP: the first date live supply covers).
    promisedDate: date("promised_date"),
    atpStatus: text("atp_status"),
    atpSuggestedDate: date("atp_suggested_date"),
    note: text("note"),
    // PHASE-060 (W-180 — 0208, D-08): the price-resolution trace
    // breadcrumb frozen into the order at creation (each layer's
    // candidate + the rejection reason; posted documents immutable).
    priceTrace: jsonb("price_trace"),
    // PHASE-060 (W-184 — 0210, D-12): the fulfillment axis — STANDARD
    // (the default every historical line rides verbatim, never
    // rewritten) | DROP_SHIP (the flag the drop-ship chain binds: a
    // supplier direct-ship PO + the G-76 ship-confirm COGS timing).
    fulfillmentMode: text("fulfillment_mode").notNull().default("STANDARD"),
  },
  (table) => [
    uniqueIndex("uq_sales_order_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_sales_order_lines_order_line").on(table.tenantId, table.orderId, table.lineNo),
    index("ix_sales_order_lines_tenant_order").on(table.tenantId, table.orderId),
  ],
);

/** Delivery notes (§2.3; BR-007 flow A; golden G-03 COGS, no AR). */
export const deliveryNotes = pgTable(
  "delivery_notes",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    branchId: uuid("branch_id").notNull(),
    customerId: uuid("customer_id").notNull(),
    salesRepId: uuid("sales_rep_id"),
    orderId: uuid("order_id"),
    warehouseId: uuid("warehouse_id").notNull(),
    deliveryNo: text("delivery_no"),
    deliveryDate: date("delivery_date").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    status: text("status").notNull().default("DRAFT"),
    totalNet: numeric("total_net", { precision: 19, scale: 4 }).notNull().default("0"),
    totalTax: numeric("total_tax", { precision: 19, scale: 4 }).notNull().default("0"),
    totalGross: numeric("total_gross", { precision: 19, scale: 4 }).notNull().default("0"),
    cogsValue: numeric("cogs_value", { precision: 19, scale: 4 }).notNull().default("0"),
    note: text("note"),
    noteAr: text("note_ar"),
    postingDate: date("posting_date"),
    postedBy: uuid("posted_by"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedJournalId: uuid("posted_journal_id"),
    convertedInvoiceId: uuid("converted_invoice_id"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    cancelReason: text("cancel_reason"),
    // PHASE-060 (W-174 — T-01, migration 0204; D-11): the ADDITIVE
    // scheduling columns — the promised day + the delivery window;
    // logistics metadata only, never journal axes (the fulfillment
    // planning lane reads them).
    scheduledDate: date("scheduled_date"),
    windowFrom: time("window_from"),
    windowTo: time("window_to"),
  },
  (table) => [
    uniqueIndex("uq_delivery_notes_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_delivery_notes_tenant_no").on(table.tenantId, table.deliveryNo),
    index("ix_delivery_notes_tenant_status").on(table.tenantId, table.status, table.deliveryDate),
    index("ix_delivery_notes_tenant_customer").on(
      table.tenantId,
      table.customerId,
      table.deliveryDate,
    ),
    index("ix_delivery_notes_tenant_scheduled").on(table.tenantId, table.scheduledDate),
  ],
);

export const deliveryNoteLines = pgTable(
  "delivery_note_lines",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    deliveryId: uuid("delivery_id").notNull(),
    lineNo: integer("line_no").notNull(),
    orderLineId: uuid("order_line_id"),
    itemId: uuid("item_id").notNull(),
    description: text("description"),
    descriptionAr: text("description_ar"),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    unitPrice: numeric("unit_price", { precision: 19, scale: 6 }).notNull().default("0"),
    discountAmount: numeric("discount_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    netAmount: numeric("net_amount", { precision: 19, scale: 4 }).notNull(),
    batchId: uuid("batch_id"),
    serialIds: jsonb("serial_ids"),
    issueUnitCost: numeric("issue_unit_cost", { precision: 19, scale: 6 }),
    issueValue: numeric("issue_value", { precision: 19, scale: 4 }),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_delivery_note_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_delivery_note_lines_delivery_line").on(
      table.tenantId,
      table.deliveryId,
      table.lineNo,
    ),
    index("ix_delivery_note_lines_tenant_delivery").on(table.tenantId, table.deliveryId),
  ],
);

/** Sales invoices (§2.4; goldens G-01/G-02/G-03; W-1). */
export const salesInvoices = pgTable(
  "sales_invoices",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    branchId: uuid("branch_id").notNull(),
    customerId: uuid("customer_id").notNull(),
    salesRepId: uuid("sales_rep_id"),
    kind: text("kind").notNull(),
    invoiceNo: text("invoice_no"),
    invoiceDate: date("invoice_date").notNull(),
    dueDate: date("due_date").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }),
    orderId: uuid("order_id"),
    deliveryId: uuid("delivery_id"),
    warehouseId: uuid("warehouse_id"),
    cashAccountId: uuid("cash_account_id"),
    status: text("status").notNull().default("DRAFT"),
    totalNet: numeric("total_net", { precision: 19, scale: 4 }).notNull().default("0"),
    totalTax: numeric("total_tax", { precision: 19, scale: 4 }).notNull().default("0"),
    totalGross: numeric("total_gross", { precision: 19, scale: 4 }).notNull().default("0"),
    cogsValue: numeric("cogs_value", { precision: 19, scale: 4 }).notNull().default("0"),
    taxSummary: jsonb("tax_summary"),
    creditCheck: jsonb("credit_check"),
    offlineReceiptNo: text("offline_receipt_no"),
    einvoiceStatus: text("einvoice_status"),
    // PHASE-016 (T5): the POS channel — a POS sale IS a sales invoice
    // (channel='POS') with terminal/order-type/check provenance + the
    // tender split that shapes the G-02 debit (cash → till, card →
    // CARD_RECEIVABLE).
    channel: text("channel").notNull().default("STANDARD"),
    // PHASE-060 (W-182 — T-09, 0209, D-10): the governed registry binding
    // for NEW documents (the axis the channel-price layer reads); the
    // legacy `channel` text column rides verbatim (historical documents
    // immutable — the migration-off-free-text law).
    salesChannelId: uuid("sales_channel_id"),
    posTerminalId: uuid("pos_terminal_id"),
    orderType: text("order_type"),
    // PHASE-017 (migration 0025): job-card provenance + per-vehicle history.
    jobCardId: uuid("job_card_id"),
    vehicleId: uuid("vehicle_id"),
    posTableId: uuid("pos_table_id"),
    tenders: jsonb("tenders"),
    // PHASE-019 (migration 0027): the service-billing provenance trio —
    // contract (the recurring-billing link), service order (the work-order
    // invoice), project (the analytical stamp carried onto every journal
    // line of the post + COGS journals).
    contractId: uuid("contract_id"),
    serviceOrderId: uuid("service_order_id"),
    projectId: uuid("project_id"),
    // PHASE-020 (migration 0029): the drafts owner-device stamp
    // (OWNER_DEVICE_WINS, MASTER-PLAN §7) — create_draft stamps the
    // creating device; update_draft rejects non-owners + stale versions;
    // the admin reassign route re-stamps.
    ownerDeviceId: uuid("owner_device_id"),
    // PHASE-037 (migration 0050): the ZATCA Phase-1 chain stamp — the
    // issuing EIAS device, the per-device ICV, the PIH link, this
    // invoice's hash digest (+ its code-level version marker), and the
    // base64 TLV QR payload. All NULLABLE (additive; history backfilled
    // in issuance order, never rewritten). Stamped atomically at post.
    zatcaDeviceId: uuid("zatca_device_id"),
    icv: integer("icv"),
    previousInvoiceHash: text("previous_invoice_hash"),
    invoiceHash: text("invoice_hash"),
    qrPayload: text("qr_payload"),
    invoiceHashVersion: text("invoice_hash_version"),
    // PHASE-037: invoice classification — STANDARD (B2B) | SIMPLIFIED
    // (B2C); BR-060 fail-closed guards post+print for KSA-VAT tenants.
    classification: text("classification"),
    note: text("note"),
    noteAr: text("note_ar"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    submittedBy: uuid("submitted_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    postingDate: date("posting_date"),
    postedBy: uuid("posted_by"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedJournalId: uuid("posted_journal_id"),
    postedCogsJournalId: uuid("posted_cogs_journal_id"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    cancelReason: text("cancel_reason"),
  },
  (table) => [
    uniqueIndex("uq_sales_invoices_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_sales_invoices_tenant_no").on(table.tenantId, table.invoiceNo),
    index("ix_sales_invoices_tenant_customer_due").on(
      table.tenantId,
      table.customerId,
      table.dueDate,
    ),
    index("ix_sales_invoices_tenant_status").on(table.tenantId, table.status, table.invoiceDate),
    index("ix_sales_invoices_tenant_order").on(table.tenantId, table.orderId),
    index("ix_sales_invoices_tenant_delivery").on(table.tenantId, table.deliveryId),
    index("ix_sales_invoices_tenant_contract")
      .on(table.tenantId, table.contractId)
      .where(sql`${table.contractId} IS NOT NULL`),
    index("ix_sales_invoices_tenant_service_order")
      .on(table.tenantId, table.serviceOrderId)
      .where(sql`${table.serviceOrderId} IS NOT NULL`),
    index("ix_sales_invoices_tenant_project")
      .on(table.tenantId, table.projectId)
      .where(sql`${table.projectId} IS NOT NULL`),
    index("ix_sales_invoices_tenant_owner_device").on(table.tenantId, table.ownerDeviceId),
    index("ix_sales_invoices_owner_device")
      .on(table.ownerDeviceId)
      .where(sql`${table.ownerDeviceId} IS NOT NULL`),
    // PHASE-037 (0050): the INV-027 DB floor — one invoice per
    // (tenant, device, icv), even under minting races — and the
    // chain-verification walk index (OA-06 EXPLAIN path) + the
    // classification filter.
    uniqueIndex("uq_sales_invoices_tenant_device_icv")
      .on(table.tenantId, table.zatcaDeviceId, table.icv)
      .where(sql`${table.zatcaDeviceId} IS NOT NULL AND ${table.icv} IS NOT NULL`),
    index("ix_sales_invoices_tenant_device_icv")
      .on(table.tenantId, table.zatcaDeviceId, table.icv)
      .where(sql`${table.zatcaDeviceId} IS NOT NULL`),
    index("ix_sales_invoices_tenant_classification")
      .on(table.tenantId, table.classification)
      .where(sql`${table.classification} IS NOT NULL`),
  ],
);

/**
 * PHASE-037 (migration 0050): the per-tenant ZATCA EIAS device registry —
 * device UUID/serial + solution-provider placeholders (Phase-2 CSID
 * onboarding completes them in 054), registration_status (NOT_REGISTERED
 * is the only value the Phase-1 surface writes — BR-061 honesty), and
 * icv_counter — the chain anchor minted transactionally per invoice post
 * (INV-027). NO deletes (archive-not-delete; the chain anchor is
 * immutable history).
 */
export const zatcaDevices = pgTable(
  "zatca_devices",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    deviceUuid: text("device_uuid"),
    deviceSerial: text("device_serial"),
    solutionProviderName: text("solution_provider_name"),
    solutionProviderVat: text("solution_provider_vat"),
    registrationStatus: text("registration_status").notNull().default("NOT_REGISTERED"),
    icvCounter: integer("icv_counter").notNull().default(0),
    branchId: uuid("branch_id"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_zatca_devices_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_zatca_devices_tenant_name").on(table.tenantId, table.name),
    uniqueIndex("uq_zatca_devices_tenant_device_uuid")
      .on(table.tenantId, table.deviceUuid)
      .where(sql`${table.deviceUuid} IS NOT NULL`),
    index("ix_zatca_devices_tenant_status").on(table.tenantId, table.registrationStatus),
  ],
);

export const salesInvoiceLines = pgTable(
  "sales_invoice_lines",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    invoiceId: uuid("invoice_id").notNull(),
    lineNo: integer("line_no").notNull(),
    itemId: uuid("item_id"),
    accountId: uuid("account_id"),
    deliveryLineId: uuid("delivery_line_id"),
    description: text("description"),
    descriptionAr: text("description_ar"),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    unitPrice: numeric("unit_price", { precision: 19, scale: 6 }).notNull().default("0"),
    discountAmount: numeric("discount_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    taxCodeId: uuid("tax_code_id"),
    netAmount: numeric("net_amount", { precision: 19, scale: 4 }).notNull(),
    taxAmount: numeric("tax_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    taxSnapshot: jsonb("tax_snapshot"),
    batchId: uuid("batch_id"),
    serialIds: jsonb("serial_ids"),
    issueUnitCost: numeric("issue_unit_cost", { precision: 19, scale: 6 }),
    issueValue: numeric("issue_value", { precision: 19, scale: 4 }),
    // PHASE-017 (migration 0025): BR-008 FOC reason code — zero-price lines
    // still issue stock and post COGS; the reason rides the line.
    focReasonCode: text("foc_reason_code"),
    note: text("note"),
    // PHASE-068 (W-319, migration 0267 §4; D-01/D-02 — the deferral
    // flags, additive on the existing line register: every existing
    // row lands false/NULL, zero data change; the W-321 deferred
    // routing consumes the pair — a link without the flag is refused
    // at the SQL floor).
    isDeferred: boolean("is_deferred").notNull().default(false),
    deferralScheduleId: uuid("deferral_schedule_id"),
  },
  (table) => [
    uniqueIndex("uq_sales_invoice_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_sales_invoice_lines_invoice_line").on(
      table.tenantId,
      table.invoiceId,
      table.lineNo,
    ),
    index("ix_sales_invoice_lines_tenant_invoice").on(table.tenantId, table.invoiceId),
    index("ix_sales_invoice_lines_tenant_delivery_line").on(
      table.tenantId,
      table.deliveryLineId,
    ),
  ],
);

/** Credit notes (§2.5; BR-004; golden G-04/W-3). */
export const creditNotes = pgTable(
  "credit_notes",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    branchId: uuid("branch_id").notNull(),
    customerId: uuid("customer_id").notNull(),
    salesRepId: uuid("sales_rep_id"),
    invoiceId: uuid("invoice_id").notNull(),
    // PHASE-017 (migration 0025): the warranty credit note's card link.
    jobCardId: uuid("job_card_id"),
    noteNo: text("note_no"),
    noteDate: date("note_date").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }),
    status: text("status").notNull().default("DRAFT"),
    totalNet: numeric("total_net", { precision: 19, scale: 4 }).notNull().default("0"),
    totalTax: numeric("total_tax", { precision: 19, scale: 4 }).notNull().default("0"),
    totalGross: numeric("total_gross", { precision: 19, scale: 4 }).notNull().default("0"),
    reentryValue: numeric("reentry_value", { precision: 19, scale: 4 }).notNull().default("0"),
    taxSummary: jsonb("tax_summary"),
    note: text("note"),
    noteAr: text("note_ar"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    submittedBy: uuid("submitted_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    postingDate: date("posting_date"),
    postedBy: uuid("posted_by"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedJournalId: uuid("posted_journal_id"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    cancelReason: text("cancel_reason"),
  },
  (table) => [
    uniqueIndex("uq_credit_notes_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_credit_notes_tenant_no").on(table.tenantId, table.noteNo),
    index("ix_credit_notes_tenant_status").on(table.tenantId, table.status, table.noteDate),
    index("ix_credit_notes_tenant_invoice").on(table.tenantId, table.invoiceId),
  ],
);

export const creditNoteLines = pgTable(
  "credit_note_lines",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    noteId: uuid("note_id").notNull(),
    lineNo: integer("line_no").notNull(),
    invoiceLineId: uuid("invoice_line_id").notNull(),
    itemId: uuid("item_id"),
    description: text("description"),
    descriptionAr: text("description_ar"),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    unitPrice: numeric("unit_price", { precision: 19, scale: 6 }).notNull().default("0"),
    discountAmount: numeric("discount_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    taxCodeId: uuid("tax_code_id"),
    netAmount: numeric("net_amount", { precision: 19, scale: 4 }).notNull(),
    taxAmount: numeric("tax_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    taxSnapshot: jsonb("tax_snapshot"),
    returnToStock: boolean("return_to_stock").notNull().default(false),
    batchId: uuid("batch_id"),
    serialIds: jsonb("serial_ids"),
    reentryUnitCost: numeric("reentry_unit_cost", { precision: 19, scale: 6 }),
    reentryValue: numeric("reentry_value", { precision: 19, scale: 4 }),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_credit_note_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_credit_note_lines_note_line").on(table.tenantId, table.noteId, table.lineNo),
    index("ix_credit_note_lines_tenant_note").on(table.tenantId, table.noteId),
  ],
);

/** Audited AR re-allocation documents (post-allocation moves, BR-027/§3.3). */
export const salesReallocations = pgTable(
  "sales_reallocations",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    docNo: text("doc_no"),
    receiptId: uuid("receipt_id").notNull(),
    customerId: uuid("customer_id").notNull(),
    reason: text("reason").notNull(),
    status: text("status").notNull().default("POSTED"),
    totalAmount: numeric("total_amount", { precision: 19, scale: 4 }).notNull(),
    executedAt: timestamp("executed_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_sales_reallocations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_sales_reallocations_tenant_no").on(table.tenantId, table.docNo),
    index("ix_sales_reallocations_tenant_receipt").on(table.tenantId, table.receiptId),
    index("ix_sales_reallocations_tenant_customer").on(
      table.tenantId,
      table.customerId,
      table.createdAt,
    ),
  ],
);

export const salesReallocationLines = pgTable(
  "sales_reallocation_lines",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    reallocationId: uuid("reallocation_id").notNull(),
    lineNo: integer("line_no").notNull(),
    fromOpenItemId: uuid("from_open_item_id"),
    toOpenItemId: uuid("to_open_item_id"),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
  },
  (table) => [
    uniqueIndex("uq_sales_reallocation_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_sales_reallocation_lines_doc_line").on(
      table.tenantId,
      table.reallocationId,
      table.lineNo,
    ),
    index("ix_sales_reallocation_lines_tenant_doc").on(table.tenantId, table.reallocationId),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-013 · reporting (migration 0020_reporting_core.sql)
//
// The reporting module owns exactly these two tables (ADR-0011;
// MODULE_BOUNDARIES §"reporting"): run orchestration + the print-template
// registry. All business truth stays in the owning modules — reports read
// through module-owned authorized query services only (RISK-016).
// ---------------------------------------------------------------------------

export const reportRuns = pgTable(
  "report_runs",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    reportKey: text("report_key").notNull(),
    contractVersion: integer("contract_version").notNull(),
    params: jsonb("params").notNull(),
    paramsHash: text("params_hash").notNull(),
    executionClass: text("execution_class").notNull(),
    status: text("status").notNull().default("QUEUED"),
    stage: text("stage"),
    requestedBy: uuid("requested_by"),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "string" }),
    finishedAt: timestamp("finished_at", { withTimezone: true, mode: "string" }),
    durationMs: integer("duration_ms"),
    errorCode: text("error_code"),
    errorDetail: jsonb("error_detail"),
    assertionStatus: text("assertion_status"),
    result: jsonb("result"),
    assertions: jsonb("assertions"),
    artifacts: jsonb("artifacts"),
    correlationId: text("correlation_id"),
    // PHASE-057 (W-117 — T-02, migration 0177; the F-7 closure's substrate):
    // the schedule linkage (a scheduled run's row is linked to its schedule)
    // + the delivery record (the artifact + the per-recipient dispatch status
    // — the acceptance #2 evidence ledger). Additive-only — the run lifecycle
    // columns, checks, and the idempotency unique above are untouched.
    scheduleId: uuid("schedule_id"),
    delivery: jsonb("delivery"),
  },
  (table) => [
    uniqueIndex("uq_report_runs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_report_runs_tenant_key_params").on(
      table.tenantId,
      table.reportKey,
      table.paramsHash,
    ),
    index("ix_report_runs_tenant_created").on(table.tenantId, table.createdAt),
    index("ix_report_runs_tenant_requested_by").on(
      table.tenantId,
      table.requestedBy,
      table.createdAt,
    ),
  ],
);

export const printTemplates = pgTable(
  "print_templates",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    key: text("key").notNull(),
    version: integer("version").notNull(),
    localeVariants: jsonb("locale_variants").notNull(),
    metadata: jsonb("metadata"),
    // PHASE-062 (0223 §1 — D-09, the FD-21 honest re-bind): the tenant
    // print-template designer EXTENDS the reporting pipeline's table —
    // the doc-type discriminator (invoice/receipt/cheque/statement/
    // payslip — FD-23's missing template), the section layout, the
    // watermark config, the DRAFT stamp, the QR/barcode blocks
    // (FD-24/FD-28). The four reporting format keys stay verbatim.
    docType: text("doc_type"),
    layout: jsonb("layout"),
    watermark: jsonb("watermark"),
    draftStamp: boolean("draft_stamp").notNull().default(false),
    barcodeQr: jsonb("barcode_qr"),
  },
  (table) => [
    uniqueIndex("uq_print_templates_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_print_templates_tenant_key").on(table.tenantId, table.key),
    uniqueIndex("uq_print_templates_tenant_doctype").on(table.tenantId, table.docType),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-014 · subscriptions, billing, usage & notifications (migration
// 0021_subscriptions_billing.sql): the billing history both payment paths
// write identically (A-009), the append-only billing trail (webhook
// idempotency keys = replay protection), the §6 usage read model, and the
// in-app inbox + per-user preferences.
// ---------------------------------------------------------------------------

/** Billing history rows (OPEN → PAID/VOID/UNCOLLECTIBLE). */
export const subscriptionInvoices = pgTable(
  "subscription_invoices",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    subscriptionId: uuid("subscription_id").notNull(),
    number: text("number").notNull(),
    planKey: text("plan_key").notNull(),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    status: text("status").notNull().default("OPEN"),
    source: text("source").notNull(),
    providerRef: text("provider_ref"),
    dueDate: date("due_date").notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true, mode: "string" }),
    paidVia: text("paid_via"),
    paidReference: text("paid_reference"),
    recordedBy: uuid("recorded_by"),
    reason: text("reason"),
    placeholderPrice: boolean("placeholder_price").notNull().default(true),
  },
  (table) => [
    uniqueIndex("uq_subscription_invoices_number").on(table.tenantId, table.number),
    index("ix_subscription_invoices_tenant").on(table.tenantId, table.createdAt),
  ],
);

/** Append-only billing event trail (guard trigger in SQL; SELECT/INSERT grants). */
export const billingEvents = pgTable(
  "billing_events",
  {
    id: uuid("id").primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    type: text("type").notNull(),
    payload: jsonb("payload").notNull().default(sql`'{}'::jsonb`),
    idempotencyKey: text("idempotency_key"),
    actorId: uuid("actor_id"),
    viaPlatformAdmin: boolean("via_platform_admin").notNull().default(false),
    correlationId: text("correlation_id"),
  },
  (table) => [
    uniqueIndex("uq_billing_events_idempotency").on(table.idempotencyKey),
    index("ix_billing_events_tenant").on(table.tenantId, table.createdAt),
  ],
);

/** Usage read model (documents/month per YYYY-MM; structural 'CURRENT' stamps). */
export const usageCounters = pgTable(
  "usage_counters",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    counterKey: text("counter_key").notNull(),
    period: text("period").notNull(),
    value: integer("value").notNull().default(0),
  },
  (table) => [
    uniqueIndex("uq_usage_counters_tenant_key_period").on(
      table.tenantId,
      table.counterKey,
      table.period,
    ),
    index("ix_usage_counters_tenant").on(table.tenantId, table.counterKey),
  ],
);

/** In-app inbox rows (bilingual jsonb payloads; dedupe_key once-per-event). */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    userId: uuid("user_id"),
    category: text("category").notNull(),
    severity: text("severity").notNull().default("info"),
    title: jsonb("title").notNull(),
    body: jsonb("body").notNull().default(sql`'{}'::jsonb`),
    actionLabel: jsonb("action_label"),
    actionUrl: text("action_url"),
    dedupeKey: text("dedupe_key"),
    readAt: timestamp("read_at", { withTimezone: true, mode: "string" }),
    // PHASE-062 (0226 §2 — D-11, the realtime plane's own stamps): the
    // delivered/seen pair + the realtime message envelope (the
    // resume-after-reconnect replay rides the table's own rows).
    deliveredAt: timestamp("delivered_at", { withTimezone: true, mode: "string" }),
    seenAt: timestamp("seen_at", { withTimezone: true, mode: "string" }),
    payload: jsonb("payload"),
  },
  (table) => [
    uniqueIndex("uq_notifications_dedupe").on(table.tenantId, table.dedupeKey),
    index("ix_notifications_tenant_created").on(table.tenantId, table.createdAt),
    index("ix_notifications_unread").on(table.tenantId, table.readAt),
    index("ix_notifications_tenant_user_delivered").on(
      table.tenantId,
      table.userId,
      table.deliveredAt,
      table.createdAt,
    ),
  ],
);

/** Per-user channel toggles per category (absent rows = both channels on). */
export const notificationPrefs = pgTable(
  "notification_prefs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    userId: uuid("user_id").notNull(),
    category: text("category").notNull(),
    inApp: boolean("in_app").notNull().default(true),
    email: boolean("email").notNull().default(true),
  },
  (table) => [
    uniqueIndex("uq_notification_prefs_user_category").on(table.userId, table.category),
    index("ix_notification_prefs_tenant").on(table.tenantId, table.userId),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-015 · industry configuration framework (migration
// 0022_industry_configuration.sql): the applied-template state per tenant
// (additive-only switching per BR-038 — archives ride as jsonb snapshots,
// never extra rows), platform-owned L8 rollout flags (no tenant_id, no RLS),
// and composite-product component definitions (items.composite_products:
// explosion at posting reads these rows).
// ---------------------------------------------------------------------------

/**
 * Applied industry-template state — exactly one row per tenant
 * (uq_tenant_industry_config_tenant); applied_manifest_hash pins the exact
 * manifest content applied so switch/extend can diff against it.
 */
export const tenantIndustryConfig = pgTable(
  "tenant_industry_config",
  {
    id: uuid("id").primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    templateKey: text("template_key").notNull(),
    appliedVersion: text("applied_version").notNull(),
    appliedManifestHash: text("applied_manifest_hash").notNull(),
    appliedAt: timestamp("applied_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    appliedBy: uuid("applied_by"),
    status: text("status").notNull().default("ACTIVE"),
    overrides: jsonb("overrides").notNull().default(sql`'{}'::jsonb`),
    archivedTerminology: jsonb("archived_terminology").notNull().default(sql`'[]'::jsonb`),
    archivedNavigation: jsonb("archived_navigation").notNull().default(sql`'[]'::jsonb`),
    archivedCapabilities: jsonb("archived_capabilities").notNull().default(sql`'[]'::jsonb`),
    conflictNotes: jsonb("conflict_notes").notNull().default(sql`'[]'::jsonb`),
  },
  (table) => [
    uniqueIndex("uq_tenant_industry_config_tenant").on(table.tenantId),
    index("ix_tenant_industry_config_tenant").on(table.tenantId),
  ],
);

/** Global reference: L8 platform rollout flags (read-only to the app). */
export const featureFlags = pgTable("feature_flags", {
  key: text("key").primaryKey(),
  scope: text("scope").notNull(),
  enabled: boolean("enabled").notNull().default(false),
  rules: jsonb("rules").notNull().default(sql`'{}'::jsonb`),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .notNull()
    .defaultNow(),
});

/** Composite-product definitions: one row per (composite, component) pair. */
export const itemComponents = pgTable(
  "item_components",
  {
    id: uuid("id").primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    compositeItemId: uuid("composite_item_id").notNull(),
    componentItemId: uuid("component_item_id").notNull(),
    qty: numeric("qty", { precision: 18, scale: 6 }).notNull(),
  },
  (table) => [
    uniqueIndex("uq_item_components_pair").on(table.compositeItemId, table.componentItemId),
    index("ix_item_components_tenant").on(table.tenantId),
    index("ix_item_components_composite").on(table.compositeItemId),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-016 · Point of Sale (migration 0024). The pos module is the
// terminal layer over sales: terminals bound to branches/devices/tills,
// the ledger-free table-service floor, the narrow sync slice (§11), and
// the POS channel columns on sales_invoices (added above).
// ---------------------------------------------------------------------------

/** POS terminal registry (T2): one row per branch counter — till binding,
 * receipt size, activate/deactivate lifecycle, per-terminal OFF- sequence. */
export const posTerminals = pgTable(
  "pos_terminals",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    branchId: uuid("branch_id").notNull(),
    deviceId: uuid("device_id"),
    cashAccountId: uuid("cash_account_id").notNull(),
    warehouseId: uuid("warehouse_id"),
    receiptSize: text("receipt_size").notNull().default("80mm"),
    status: text("status").notNull().default("ACTIVE"),
    quickKeys: jsonb("quick_keys"),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true, mode: "string" }),
    activatedAt: timestamp("activated_at", { withTimezone: true, mode: "string" }),
    deactivatedAt: timestamp("deactivated_at", { withTimezone: true, mode: "string" }),
    offlineSeq: integer("offline_seq").notNull().default(0),
  },
  (table) => [
    uniqueIndex("uq_pos_terminals_tenant_code").on(table.tenantId, table.code),
    uniqueIndex("uq_pos_terminals_tenant_device").on(table.tenantId, table.deviceId),
    index("ix_pos_terminals_tenant_branch").on(table.tenantId, table.branchId, table.status),
  ],
);

/** Floor-plan tables (T6): zones + labels; ledger-free by design. */
export const posTables = pgTable(
  "pos_tables",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    branchId: uuid("branch_id").notNull(),
    zone: text("zone").notNull().default("MAIN"),
    zoneAr: text("zone_ar"),
    label: text("label").notNull(),
    seats: integer("seats").notNull().default(4),
    status: text("status").notNull().default("FREE"),
    sortKey: integer("sort_key").notNull().default(0),
  },
  (table) => [index("ix_pos_tables_tenant_branch").on(table.tenantId, table.branchId, table.zone, table.sortKey)],
);

/** Open guest checks (T6): unpaid = NO ledger effect; lines jsonb is the
 * working order document (send/merge/transfer/split); converts to a POS
 * sale at payment and only then posts. */
export const posChecks = pgTable(
  "pos_checks",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    branchId: uuid("branch_id").notNull(),
    checkNo: text("check_no").notNull(),
    tableId: uuid("table_id"),
    orderType: text("order_type").notNull().default("DINE_IN"),
    guestCount: integer("guest_count").notNull().default(1),
    status: text("status").notNull().default("OPEN"),
    lines: jsonb("lines").notNull().default(sql`'[]'::jsonb`),
    openedBy: uuid("opened_by"),
    openedAt: timestamp("opened_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    invoiceId: uuid("invoice_id"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_pos_checks_tenant_no").on(table.tenantId, table.checkNo),
    index("ix_pos_checks_tenant_branch_status").on(table.tenantId, table.branchId, table.status, table.openedAt),
  ],
);

/** Printed kitchen tickets (T6): print-only — screen KDS is a roadmap
 * extension; tickets never touch the ledger. */
export const posKitchenTickets = pgTable(
  "pos_kitchen_tickets",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    checkId: uuid("check_id").notNull(),
    ticketNo: text("ticket_no").notNull(),
    items: jsonb("items").notNull().default(sql`'[]'::jsonb`),
    status: text("status").notNull().default("PRINTED"),
    printedAt: timestamp("printed_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_pos_kitchen_tickets_tenant_no").on(table.tenantId, table.ticketNo),
    index("ix_pos_kitchen_tickets_tenant_check").on(table.tenantId, table.checkId, table.printedAt),
  ],
);

/** Sync change feed — the NARROW POS slice (T8; SYNC_PROTOCOL §11): one
 * feed group (items/barcodes/uoms/price_list_items/partners/tax_codes +
 * terminal config). PHASE-020 generalizes; never shrinks this contract. */
export const changeLog = pgTable(
  "change_log",
  {
    seq: bigserial({ mode: "number" }).primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    op: text("op").notNull(),
    payload: jsonb("payload"),
    changedAt: timestamp("changed_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
  },
  (table) => [index("ix_change_log_tenant_entity_seq").on(table.tenantId, table.entityType, table.seq)],
);

/** Per-device pull positions (SYNC_PROTOCOL §2): opaque cursors advanced
 * server-side only on acknowledged batches. */
export const syncCursors = pgTable(
  "sync_cursors",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    deviceId: uuid("device_id").notNull(),
    entityType: text("entity_type").notNull(),
    lastSeq: bigint("last_seq", { mode: "number" }).notNull().default(0),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_sync_cursors_device_entity").on(table.deviceId, table.entityType),
    index("ix_sync_cursors_tenant_device").on(table.tenantId, table.deviceId),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-020 · Offline Synchronization Foundation (migration
// 0029_sync_foundation.sql; MASTER-PLAN §3). tombstones + inbox_commands
// are tenant-owned (RLS macro); device_refresh_tokens is identity-owned,
// service-mediated (the sessions pattern — no RLS by design).
// ---------------------------------------------------------------------------

/** The soft-delete GC ledger (MASTER-PLAN §3/§5.7): feed entries (change_log
 * op:'DELETE' rows) are the transport; this table tracks the GC boundary so
 * the weekly sweep is bounded and a device that missed a delete within the
 * horizon can still be told. deleted_at AND gc_after are app-provided. */
export const tombstones = pgTable(
  "tombstones",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "string" }).notNull(),
    gcAfter: timestamp("gc_after", { withTimezone: true, mode: "string" }).notNull(),
  },
  (table) => [
    uniqueIndex("uq_tombstones_tenant_entity").on(table.tenantId, table.entityType, table.entityId),
    index("ix_tombstones_tenant_gc").on(table.tenantId, table.gcAfter),
  ],
);

/** The push dedupe ledger (MASTER-PLAN §6): one row per EXECUTED command
 * (ACCEPTED or REJECTED — DEFERRED commands are never recorded); a
 * redelivery replays the stored result with duplicate:true (C-01/C-04). */
export const inboxCommands = pgTable(
  "inbox_commands",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    deviceId: uuid("device_id").notNull(),
    commandId: text("command_id").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    entityType: text("entity_type").notNull(),
    intent: text("intent").notNull(),
    status: text("status").notNull(),
    result: jsonb("result").notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true, mode: "string" }).notNull(),
  },
  (table) => [
    uniqueIndex("uq_inbox_commands_device_command").on(
      table.tenantId,
      table.deviceId,
      table.commandId,
    ),
    index("ix_inbox_commands_tenant_idempotency").on(table.tenantId, table.idempotencyKey),
    index("ix_inbox_commands_tenant_processed").on(table.tenantId, table.processedAt),
  ],
);

/** Device refresh tokens (identity-owned, service-mediated — the sessions
 * pattern; MASTER-PLAN §1.4/§9): hash-at-rest, one-time-use rotation chain.
 * used_at is the reuse-detection tripwire (reuse revokes the device);
 * predecessor_id links a successor to its consumed predecessor. */
export const deviceRefreshTokens = pgTable(
  "device_refresh_tokens",
  {
    id: uuid("id").primaryKey(),
    deviceId: uuid("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    predecessorId: uuid("predecessor_id"),
    issuedAt: timestamp("issued_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "string" }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true, mode: "string" }),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_device_refresh_tokens_token_hash").on(table.tokenHash),
    index("ix_device_refresh_tokens_device").on(table.deviceId),
  ],
);

/**
 * PHASE-022 · DR-P22-07a: the FCM skeleton's device-token opt-in store
 * (migration 0034_device_push_tokens.sql — the device_refresh_tokens
 * pattern: identity-owned, service-mediated, NO RLS by PHASE-003 §4; the
 * devices table has no natural JSON column for push tokens — capabilities
 * jsonb is the feed-scoping slice, trust_flags jsonb the admin plane).
 * One active row per device (uq device_id — the PUT upsert key); a token
 * never belongs to two devices (uq token). opted_in defaults FALSE —
 * tokens are per-device, opt-in explicit (integrations §3.5: tokens come
 * from the device registry, opt-in per device); locale is the device's
 * notification locale, resolved BEFORE the channel call; revocation
 * clears the rows (the devices kill switch).
 */
export const devicePushTokens = pgTable(
  "device_push_tokens",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    version: integer("version").notNull().default(1),
    deviceId: uuid("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "cascade" }),
    token: text("token").notNull(),
    platform: text("platform"),
    optedIn: boolean("opted_in").notNull().default(false),
    locale: text("locale").notNull().default("ar"),
  },
  (table) => [
    uniqueIndex("uq_device_push_tokens_device").on(table.deviceId),
    uniqueIndex("uq_device_push_tokens_token").on(table.token),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-017 · Industry Templates: Automotive & Distribution (migration
// 0025). Sales-owned job cards + commissions, partners-owned vehicles,
// distribution-owned tiers/free-goods/routes/visits/van mirror/settlements.
// ---------------------------------------------------------------------------

/** Per-partner vehicle registry (T5; partners-owned): make/model/VIN/plate/
 * odometer; linked from job cards and invoices (service history source). */
export const vehicles = pgTable(
  "vehicles",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    partnerId: uuid("partner_id").notNull(),
    make: text("make").notNull(),
    model: text("model").notNull(),
    modelYear: integer("model_year"),
    chassisNo: text("chassis_no"),
    plateNo: text("plate_no"),
    color: text("color"),
    engineNo: text("engine_no"),
    odometerKm: numeric("odometer_km", { precision: 12, scale: 1 }),
    odometerAt: date("odometer_at"),
    status: text("status").notNull().default("ACTIVE"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_vehicles_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_vehicles_tenant_chassis")
      .on(table.tenantId, table.chassisNo)
      .where(sql`${table.chassisNo} IS NOT NULL`),
    index("ix_vehicles_tenant_partner").on(table.tenantId, table.partnerId, table.status),
    index("ix_vehicles_tenant_plate")
      .on(table.tenantId, table.plateNo)
      .where(sql`${table.plateNo} IS NOT NULL`),
  ],
);

/** Workshop job cards (T3; sales-owned): DRAFT → IN_PROGRESS → COMPLETED →
 * INVOICED (+ CANCELLED, audited, no ledger). Parts issue policy `reserve`
 * (availability hold via stock_reservations) or `issue_immediate` (COGS
 * journal at issue, move references the card). */
export const jobCards = pgTable(
  "job_cards",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    branchId: uuid("branch_id").notNull(),
    cardNo: text("card_no"),
    customerId: uuid("customer_id").notNull(),
    vehicleId: uuid("vehicle_id"),
    status: text("status").notNull().default("DRAFT"),
    partsIssueMode: text("parts_issue_mode").notNull().default("reserve"),
    warehouseId: uuid("warehouse_id").notNull(),
    complaints: text("complaints"),
    complaintsAr: text("complaints_ar"),
    diagnosis: text("diagnosis"),
    diagnosisAr: text("diagnosis_ar"),
    odometerKm: numeric("odometer_km", { precision: 12, scale: 1 }),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true, mode: "string" }),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    invoicedAt: timestamp("invoiced_at", { withTimezone: true, mode: "string" }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    quotationId: uuid("quotation_id"),
    invoiceId: uuid("invoice_id"),
    creditNoteId: uuid("credit_note_id"),
    laborHoursTotal: numeric("labor_hours_total", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_job_cards_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_job_cards_tenant_card_no")
      .on(table.tenantId, table.cardNo)
      .where(sql`${table.cardNo} IS NOT NULL`),
    index("ix_job_cards_tenant_status").on(table.tenantId, table.status, table.createdAt),
    index("ix_job_cards_tenant_vehicle").on(table.tenantId, table.vehicleId),
    index("ix_job_cards_tenant_customer").on(table.tenantId, table.customerId, table.status),
  ],
);

/** Job-card lines (T3): PARTS lines (stock items) and LABOR lines (service
 * items priced from labor-rate price lists; hours are billing data only —
 * no payroll module, actual technician cost is not tracked). */
export const jobCardLines = pgTable(
  "job_card_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    jobCardId: uuid("job_card_id").notNull(),
    lineNo: integer("line_no").notNull(),
    lineType: text("line_type").notNull(),
    itemId: uuid("item_id").notNull(),
    description: text("description"),
    descriptionAr: text("description_ar"),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    unitPrice: numeric("unit_price", { precision: 19, scale: 6 }).notNull().default("0"),
    estimatedHours: numeric("estimated_hours", { precision: 19, scale: 6 }),
    loggedHours: numeric("logged_hours", { precision: 19, scale: 6 }).notNull().default("0"),
    discountAmount: numeric("discount_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    taxCodeId: uuid("tax_code_id"),
    status: text("status").notNull().default("PENDING"),
    reservationId: uuid("reservation_id"),
    issueUnitCost: numeric("issue_unit_cost", { precision: 19, scale: 6 }),
    issueValue: numeric("issue_value", { precision: 19, scale: 4 }),
    issueJournalId: uuid("issue_journal_id"),
    invoiceLineId: uuid("invoice_line_id"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_job_card_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_job_card_lines_card_line").on(table.tenantId, table.jobCardId, table.lineNo),
    index("ix_job_card_lines_reservation").on(table.tenantId, table.reservationId),
  ],
);

/** Customer price tiers (T11; distribution-owned): tier → price list +
 * discount cap + visit frequency; partners.customer_tier_id references it.
 * BR-003: customer's own list wins over the tier list; a tier never
 * overrides an explicitly quoted price. */
export const customerTiers = pgTable(
  "customer_tiers",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    priceListId: uuid("price_list_id"),
    discountCapPct: numeric("discount_cap_pct", { precision: 5, scale: 2 }),
    visitFrequencyDays: integer("visit_frequency_days"),
    status: text("status").notNull().default("ACTIVE"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_customer_tiers_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_customer_tiers_tenant_code").on(table.tenantId, table.code),
  ],
);

/** Free-goods promotion rules (T11; BR-008): buy-X-get-Y, optionally
 * tier-scoped and windowed; FOC lines are zero-price, reason-coded, and
 * still issue stock + post COGS. */
export const freeGoodsRules = pgTable(
  "free_goods_rules",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    ruleType: text("rule_type").notNull().default("BUY_X_GET_Y"),
    buyItemId: uuid("buy_item_id").notNull(),
    buyQty: numeric("buy_qty", { precision: 19, scale: 6 }).notNull(),
    getItemId: uuid("get_item_id").notNull(),
    getQty: numeric("get_qty", { precision: 19, scale: 6 }).notNull(),
    perMultiple: boolean("per_multiple").notNull().default(true),
    maxFreePerOrder: numeric("max_free_per_order", { precision: 19, scale: 6 }),
    tierId: uuid("tier_id"),
    reasonCode: text("reason_code").notNull(),
    validFrom: date("valid_from"),
    validTo: date("valid_to"),
    status: text("status").notNull().default("ACTIVE"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_free_goods_rules_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_free_goods_rules_tenant_code").on(table.tenantId, table.code),
  ],
);

/** Van-sales routes (T7; planning-only — drives no posting). */
export const routes = pgTable(
  "routes",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    salesRepId: uuid("sales_rep_id"),
    vanWarehouseId: uuid("van_warehouse_id"),
    dayPattern: jsonb("day_pattern").notNull().default(sql`'["MON","TUE","WED","THU","FRI"]'::jsonb`),
    status: text("status").notNull().default("ACTIVE"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_routes_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_routes_tenant_code").on(table.tenantId, table.code),
  ],
);

/** Route customer composition (T7): ordered customer list per route. */
export const routeCustomers = pgTable(
  "route_customers",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    routeId: uuid("route_id").notNull(),
    customerId: uuid("customer_id").notNull(),
    visitOrder: integer("visit_order").notNull().default(0),
    isPinned: boolean("is_pinned").notNull().default(false),
  },
  (table) => [
    uniqueIndex("uq_route_customers_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_route_customers_route_customer").on(
      table.tenantId,
      table.routeId,
      table.customerId,
    ),
  ],
);

/** Route visits (T7): planned vs actual per customer per date — PLANNED →
 * COMPLETED/SKIPPED/MISSED; actuals link the sales documents or explicit
 * check-ins. Planning data only (CAPABILITY_MATRIX §2.4). */
export const routeVisits = pgTable(
  "route_visits",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    routeId: uuid("route_id").notNull(),
    customerId: uuid("customer_id").notNull(),
    plannedDate: date("planned_date").notNull(),
    status: text("status").notNull().default("PLANNED"),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true, mode: "string" }),
    checkedOutAt: timestamp("checked_out_at", { withTimezone: true, mode: "string" }),
    salesInvoiceId: uuid("sales_invoice_id"),
    creditNoteId: uuid("credit_note_id"),
    receiptId: uuid("receipt_id"),
    salesRepId: uuid("sales_rep_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_route_visits_id_tenant").on(table.id, table.tenantId),
    index("ix_route_visits_tenant_date").on(table.tenantId, table.plannedDate),
    index("ix_route_visits_tenant_route").on(table.tenantId, table.routeId, table.plannedDate),
    index("ix_route_visits_tenant_status").on(table.tenantId, table.status, table.plannedDate),
  ],
);

/** Van stock read-model mirror (T8; distribution-owned): stock_moves stays
 * the source of truth; this mirror is refreshed inside the owning
 * transaction and ties to the moves (reports assert the tie). */
export const vanStocks = pgTable(
  "van_stocks",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    warehouseId: uuid("warehouse_id").notNull(),
    itemId: uuid("item_id").notNull(),
    batchId: uuid("batch_id"),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull().default("0"),
    value: numeric("value", { precision: 19, scale: 4 }).notNull().default("0"),
    refreshedAt: timestamp("refreshed_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_van_stocks_id_tenant").on(table.id, table.tenantId),
    index("ix_van_stocks_tenant_warehouse").on(table.tenantId, table.warehouseId),
  ],
);

/** Rep settlements (T10): STL- documents; expected = opening + cash sales +
 * collections − cash refunds − approved rep expenses; variance ALWAYS posts
 * (BR-021 family, approval-gated, never netted); POSTED locks the rep's
 * day (corrections are new documents). */
export const repSettlements = pgTable(
  "rep_settlements",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    settlementNo: text("settlement_no"),
    salesRepId: uuid("sales_rep_id").notNull(),
    vanWarehouseId: uuid("van_warehouse_id"),
    shiftId: uuid("shift_id"),
    settlementDate: date("settlement_date").notNull(),
    status: text("status").notNull().default("DRAFT"),
    openingCash: numeric("opening_cash", { precision: 19, scale: 4 }).notNull().default("0"),
    cashSales: numeric("cash_sales", { precision: 19, scale: 4 }).notNull().default("0"),
    collections: numeric("collections", { precision: 19, scale: 4 }).notNull().default("0"),
    cashRefunds: numeric("cash_refunds", { precision: 19, scale: 4 }).notNull().default("0"),
    repExpenses: numeric("rep_expenses", { precision: 19, scale: 4 }).notNull().default("0"),
    expectedCash: numeric("expected_cash", { precision: 19, scale: 4 }).notNull().default("0"),
    countedCash: numeric("counted_cash", { precision: 19, scale: 4 }),
    variance: numeric("variance", { precision: 19, scale: 4 }),
    varianceDirection: text("variance_direction"),
    varianceReason: text("variance_reason"),
    varianceJournalId: uuid("variance_journal_id"),
    depositAccountId: uuid("deposit_account_id"),
    depositAmount: numeric("deposit_amount", { precision: 19, scale: 4 }),
    depositJournalId: uuid("deposit_journal_id"),
    approvedBy: uuid("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedBy: uuid("posted_by"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelReason: text("cancel_reason"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_rep_settlements_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_rep_settlements_tenant_no")
      .on(table.tenantId, table.settlementNo)
      .where(sql`${table.settlementNo} IS NOT NULL`),
    uniqueIndex("uq_rep_settlements_rep_day")
      .on(table.tenantId, table.salesRepId, table.settlementDate)
      .where(sql`${table.status} <> 'CANCELLED'`),
    index("ix_rep_settlements_tenant_status").on(table.tenantId, table.status, table.settlementDate),
  ],
);

/** Settlement component lines (T10): the audited expected-cash breakdown
 * (opening, cash sale, collection, refund, expense, variance, deposit). */
export const repSettlementLines = pgTable(
  "rep_settlement_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    settlementId: uuid("settlement_id").notNull(),
    lineNo: integer("line_no").notNull(),
    component: text("component").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    sourceType: text("source_type"),
    sourceId: uuid("source_id"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_rep_settlement_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_rep_settlement_lines_settlement_line").on(
      table.tenantId,
      table.settlementId,
      table.lineNo,
    ),
  ],
);

/** Commission runs (T12): compute from posted, non-reversed sales in a
 * period; the accrual journal (DR COMMISSION_EXPENSE · CR
 * COMMISSION_ACCRUAL) posts exactly at run time — never per sale. */
export const commissionRuns = pgTable(
  "commission_runs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    periodFrom: date("period_from").notNull(),
    periodTo: date("period_to").notNull(),
    basis: text("basis").notNull(),
    status: text("status").notNull().default("DRAFT"),
    totalBase: numeric("total_base", { precision: 19, scale: 4 }).notNull().default("0"),
    totalCommission: numeric("total_commission", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    journalEntryId: uuid("journal_entry_id"),
    computedAt: timestamp("computed_at", { withTimezone: true, mode: "string" }),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedBy: uuid("posted_by"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_commission_runs_id_tenant").on(table.id, table.tenantId),
    index("ix_commission_runs_tenant_period").on(table.tenantId, table.periodFrom, table.periodTo),
  ],
);

/** Per-rep commission run lines (T12): base, applied rate, amount, payout
 * state (payouts are ordinary treasury payments). */
export const commissionRunLines = pgTable(
  "commission_run_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    runId: uuid("run_id").notNull(),
    salesRepId: uuid("sales_rep_id").notNull(),
    baseAmount: numeric("base_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    rateApplied: numeric("rate_applied", { precision: 7, scale: 4 }).notNull().default("0"),
    commissionAmount: numeric("commission_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    detail: jsonb("detail"),
    payoutStatus: text("payout_status").notNull().default("ACCRUED"),
    paymentId: uuid("payment_id"),
  },
  (table) => [
    uniqueIndex("uq_commission_run_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_commission_run_lines_run_rep").on(
      table.tenantId,
      table.runId,
      table.salesRepId,
    ),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-018 manufacturing cluster (migration 0026_manufacturing.sql):
// bills of materials + lines, production orders + lines, consumptions,
// scraps, inspections. Draft-lifecycle tables (SELECT/INSERT/UPDATE; POSTED
// immutability is service discipline + shape CHECKs) except bom_lines which
// carries DELETE (the DRAFT full-replace). Cost math per ADR-0009: qty/rate
// 19,6; money quanta 19,4; percentages 7,4.

/** Versioned recipe per item (manufacturing-owned): DRAFT → ACTIVE →
 * ARCHIVED with exactly one ACTIVE version per item (partial unique);
 * yield_pct is stored per version (80.0000 = 80%). */
export const billsOfMaterials = pgTable(
  "bills_of_materials",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    itemId: uuid("item_id").notNull(),
    versionNo: integer("version_no").notNull(),
    status: text("status").notNull().default("DRAFT"),
    outputUomId: uuid("output_uom_id").notNull(),
    yieldPct: numeric("yield_pct", { precision: 7, scale: 4 }).notNull().default("100.0000"),
    // PHASE-043 (0075, M-11): the joint-allocation share of the MAIN
    // product when the BOM carries co/by-product outputs (100 by default —
    // the single-output BOM; activation requires main + Σ outputs = 100).
    mainAllocationPct: numeric("main_allocation_pct", { precision: 7, scale: 4 })
      .notNull()
      .default("100"),
    effectiveFrom: date("effective_from"),
    note: text("note"),
    noteAr: text("note_ar"),
    activatedAt: timestamp("activated_at", { withTimezone: true, mode: "string" }),
    archivedAt: timestamp("archived_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_bills_of_materials_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_bills_of_materials_tenant_item_version").on(
      table.tenantId,
      table.itemId,
      table.versionNo,
    ),
    uniqueIndex("uq_bills_of_materials_active_item")
      .on(table.tenantId, table.itemId)
      .where(sql`${table.status} = 'ACTIVE'`),
    index("ix_bills_of_materials_tenant_status").on(table.tenantId, table.status),
  ],
);

/** Component lines (DELETE granted for the DRAFT full-replace). */
export const bomLines = pgTable(
  "bom_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    bomId: uuid("bom_id").notNull(),
    lineNo: integer("line_no").notNull(),
    componentItemId: uuid("component_item_id").notNull(),
    uomId: uuid("uom_id").notNull(),
    qtyPerOutput: numeric("qty_per_output", { precision: 19, scale: 6 }).notNull(),
    scrapPct: numeric("scrap_pct", { precision: 7, scale: 4 }).notNull().default("0"),
    // PHASE-043 (0075, M-08): a phantom component never gets its own
    // supply suggestion — at explosion its components are demanded in
    // its place (flattening preserves Σ component demand).
    phantomFlag: boolean("phantom_flag").notNull().default(false),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_bom_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_bom_lines_bom_line").on(table.tenantId, table.bomId, table.lineNo),
    index("ix_bom_lines_tenant_component").on(table.tenantId, table.componentItemId),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-043 · MRP & Planning (migrations 0074…0078): the planning cluster —
// the lot-sizing catalog, the MPS, the BOM planning extension (substitutions
// + outputs + bill of resources), the MRP run family, and the contract
// manufacturing (tolling) pair. Cost math per ADR-0009: quantities 19,6;
// money quanta 19,4. Planning data is SELECT/INSERT/UPDATE (status
// lifecycles — no tombstone deletes; superseded suggestions stay as audit
// trail). lot_sizing_rules is the GLOBAL catalog (no tenant_id — the
// permissions pattern).

/** The global lot-sizing rule catalog (M-01): seeded read-only in 0078 —
 * param_required names the items column the rule consumes. */
export const lotSizingRules = pgTable("lot_sizing_rules", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  nameAr: text("name_ar").notNull(),
  description: text("description").notNull(),
  descriptionAr: text("description_ar").notNull(),
  paramRequired: text("param_required"),
});

/** Master production schedule entries (M-05): planned/firmed production
 * per (warehouse, item, bucket); frozen-fence edits need the
 * manufacturing.mps.frozen_edit permission + a reason (BR-078). */
export const mpsEntries = pgTable(
  "mps_entries",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    warehouseId: uuid("warehouse_id").notNull(),
    itemId: uuid("item_id").notNull(),
    bucketStart: date("bucket_start").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    uomId: uuid("uom_id").notNull(),
    status: text("status").notNull().default("PLANNED"),
    lastEditReason: text("last_edit_reason"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_mps_entries_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_mps_entries_slot").on(
      table.tenantId,
      table.warehouseId,
      table.itemId,
      table.bucketStart,
    ),
    index("ix_mps_entries_tenant_wh_item").on(
      table.tenantId,
      table.warehouseId,
      table.itemId,
      table.bucketStart,
    ),
    index("ix_mps_entries_tenant_status").on(table.tenantId, table.status),
  ],
);

/** Ordered alternative materials per BOM line (M-09): netting tries them
 * by priority for the uncovered remainder. */
export const bomSubstitutions = pgTable(
  "bom_substitutions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    bomLineId: uuid("bom_line_id").notNull(),
    substituteItemId: uuid("substitute_item_id").notNull(),
    priority: integer("priority").notNull(),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_bom_substitutions_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_bom_substitutions_line_priority").on(
      table.tenantId,
      table.bomLineId,
      table.priority,
    ),
    uniqueIndex("uq_bom_substitutions_line_item").on(
      table.tenantId,
      table.bomLineId,
      table.substituteItemId,
    ),
    index("ix_bom_substitutions_line").on(
      table.tenantId,
      table.bomLineId,
      table.priority,
    ),
  ],
);

/** The co/by-product outputs of a BOM (M-11): allocation percentages ride
 * the rows; the MAIN product's share rides the BOM header — activation
 * requires main + Σ outputs = 100 exactly (G-47 joint allocation). */
export const bomOutputs = pgTable(
  "bom_outputs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    bomId: uuid("bom_id").notNull(),
    itemId: uuid("item_id").notNull(),
    outputKind: text("output_kind").notNull(),
    allocationPct: numeric("allocation_pct", { precision: 7, scale: 4 }).notNull(),
    qtyPerOutput: numeric("qty_per_output", { precision: 19, scale: 6 }).notNull(),
    uomId: uuid("uom_id").notNull(),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_bom_outputs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_bom_outputs_bom_item").on(table.tenantId, table.bomId, table.itemId),
    index("ix_bom_outputs_bom").on(table.tenantId, table.bomId),
  ],
);

/** The critical-resource overlay per BOM (M-25): work centers (hours per
 * output — the rough-cut capacity check) + key materials (qty per output —
 * the supply feasibility check). A planning overlay, not costing data. */
export const billOfResources = pgTable(
  "bill_of_resources",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    bomId: uuid("bom_id").notNull(),
    lineNo: integer("line_no").notNull(),
    resourceKind: text("resource_kind").notNull(),
    workCenterId: uuid("work_center_id"),
    itemId: uuid("item_id"),
    consumptionFactor: numeric("consumption_factor", { precision: 19, scale: 6 }).notNull(),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_bill_of_resources_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_bill_of_resources_bom_line").on(
      table.tenantId,
      table.bomId,
      table.lineNo,
    ),
    index("ix_bill_of_resources_bom").on(table.tenantId, table.bomId),
    index("ix_bill_of_resources_wc")
      .on(table.tenantId, table.workCenterId)
      .where(sql`${table.workCenterId} IS NOT NULL`),
  ],
);

/** Production orders (manufacturing-owned): DRAFT → RELEASED (number + BOM
 * bind + level-1 snapshot) → IN_PROGRESS → COMPLETED / CANCELLED; per-order
 * WIP nets to exactly zero at completion. */
export const productionOrders = pgTable(
  "production_orders",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    branchId: uuid("branch_id").notNull(),
    orderNo: text("order_no"),
    status: text("status").notNull().default("DRAFT"),
    bomId: uuid("bom_id"),
    itemId: uuid("item_id").notNull(),
    uomId: uuid("uom_id").notNull(),
    plannedQty: numeric("planned_qty", { precision: 19, scale: 6 }).notNull(),
    plannedDate: date("planned_date"),
    actualQty: numeric("actual_qty", { precision: 19, scale: 6 }).notNull().default("0"),
    materialsWarehouseId: uuid("materials_warehouse_id").notNull(),
    fgWarehouseId: uuid("fg_warehouse_id").notNull(),
    laborRate: numeric("labor_rate", { precision: 19, scale: 6 }).notNull().default("0"),
    overheadRate: numeric("overhead_rate", { precision: 19, scale: 6 }).notNull().default("0"),
    costCenterId: uuid("cost_center_id"),
    yieldSnapshot: numeric("yield_snapshot", { precision: 7, scale: 4 }),
    // PHASE-042 (0065): the routing binding + the live operation pointer —
    // routing_id NULL = the legacy flat-rate dual mode; current_operation is
    // the routing sequence of the active operation (NULL = not started).
    routingId: uuid("routing_id"),
    currentOperation: integer("current_operation"),
    // PHASE-042 (0066, L2-12): the frozen per-unit standard at release
    // (NULL = no ACTIVE standard — dual mode) + the order-level yield
    // variance computed at completion.
    stdUnitCost: numeric("std_unit_cost", { precision: 19, scale: 6 }),
    yieldVariance: numeric("yield_variance", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    // PHASE-043 (0076, M-22): the MTO link — the driving sales line; set at
    // MRP conversion or directly. Completion routes the output to the
    // linked sales delivery with the MO's actual cost (G-49).
    salesOrderLineId: uuid("sales_order_line_id"),
    // PHASE-043 (0076): the suggestion this order was converted from
    // (the bidirectional link, acceptance criterion 3).
    mrpSuggestionId: uuid("mrp_suggestion_id"),
    fgBatchId: uuid("fg_batch_id"),
    fgJournalId: uuid("fg_journal_id"),
    fgValue: numeric("fg_value", { precision: 19, scale: 4 }).notNull().default("0"),
    wipCreditValue: numeric("wip_credit_value", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    laborValue: numeric("labor_value", { precision: 19, scale: 4 }).notNull().default("0"),
    overheadValue: numeric("overhead_value", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    note: text("note"),
    noteAr: text("note_ar"),
    cancelReason: text("cancel_reason"),
    releasedAt: timestamp("released_at", { withTimezone: true, mode: "string" }),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "string" }),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_production_orders_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_production_orders_tenant_no")
      .on(table.tenantId, table.orderNo)
      .where(sql`${table.orderNo} IS NOT NULL`),
    index("ix_production_orders_tenant_status").on(table.tenantId, table.status),
    index("ix_production_orders_tenant_item").on(table.tenantId, table.itemId),
  ],
);

/** The frozen level-1 explosion snapshot bound at release; over_plan flags
 * the variance review once cumulative consumption crosses the threshold. */
export const productionOrderLines = pgTable(
  "production_order_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    orderId: uuid("order_id").notNull(),
    lineNo: integer("line_no").notNull(),
    componentItemId: uuid("component_item_id").notNull(),
    uomId: uuid("uom_id").notNull(),
    plannedQty: numeric("planned_qty", { precision: 19, scale: 6 }).notNull(),
    scrapPct: numeric("scrap_pct", { precision: 7, scale: 4 }).notNull().default("0"),
    actualQty: numeric("actual_qty", { precision: 19, scale: 6 }).notNull().default("0"),
    overPlan: boolean("over_plan").notNull().default(false),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_production_order_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_production_order_lines_order_line").on(
      table.tenantId,
      table.orderId,
      table.lineNo,
    ),
    index("ix_production_order_lines_tenant_order_item").on(
      table.tenantId,
      table.orderId,
      table.componentItemId,
    ),
  ],
);

/** Batch-linked material issues — the genealogy upstream edges; one journal
 * per consume call (DR WIP · CR inventory at actual issue cost, per batch). */
export const productionConsumptions = pgTable(
  "production_consumptions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    orderId: uuid("order_id").notNull(),
    itemId: uuid("item_id").notNull(),
    batchId: uuid("batch_id"),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    unitCost: numeric("unit_cost", { precision: 19, scale: 6 }).notNull(),
    value: numeric("value", { precision: 19, scale: 4 }).notNull(),
    journalId: uuid("journal_id"),
    consumedAt: timestamp("consumed_at", { withTimezone: true, mode: "string" }).notNull(),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_production_consumptions_id_tenant").on(table.id, table.tenantId),
    index("ix_production_consumptions_tenant_order").on(table.tenantId, table.orderId),
    index("ix_production_consumptions_tenant_item").on(table.tenantId, table.itemId),
    index("ix_production_consumptions_tenant_batch")
      .on(table.tenantId, table.batchId)
      .where(sql`${table.batchId} IS NOT NULL`),
  ],
);

/** Reason-coded pre-completion WIP scrap (DR PRODUCTION_SCRAP · CR WIP; no
 * stock move — stock left at consumption; ≤ running WIP is enforced by the
 * service). */
export const productionScraps = pgTable(
  "production_scraps",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    orderId: uuid("order_id").notNull(),
    reasonCode: text("reason_code").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    value: numeric("value", { precision: 19, scale: 4 }).notNull(),
    journalId: uuid("journal_id"),
    scrappedAt: timestamp("scrapped_at", { withTimezone: true, mode: "string" }).notNull(),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_production_scraps_id_tenant").on(table.id, table.tenantId),
    index("ix_production_scraps_tenant_order").on(table.tenantId, table.orderId),
  ],
);

/** QC inspections: pass/fail (+ sampled/sample_size) with dispositions
 * (required on FAIL); production-order or goods-receipt targets. */
export const inspections = pgTable(
  "inspections",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    targetType: text("target_type").notNull(),
    orderId: uuid("order_id"),
    grnId: uuid("grn_id"),
    fgBatchId: uuid("fg_batch_id"),
    result: text("result").notNull(),
    sampled: boolean("sampled").notNull().default(false),
    sampleSize: integer("sample_size"),
    disposition: text("disposition"),
    inspectedAt: timestamp("inspected_at", { withTimezone: true, mode: "string" }).notNull(),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_inspections_id_tenant").on(table.id, table.tenantId),
    index("ix_inspections_tenant_order")
      .on(table.tenantId, table.orderId)
      .where(sql`${table.orderId} IS NOT NULL`),
    index("ix_inspections_tenant_grn")
      .on(table.tenantId, table.grnId)
      .where(sql`${table.grnId} IS NOT NULL`),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-042 manufacturing extension cluster (migrations 0065/0066; CR-12,
// extended by v3.1/CR-45 L2-12): work centers, versioned routings +
// operations, the per-order operation rows (state machine + variance
// columns), rework orders, downtime records, the per-item frozen standard
// costs, and the additive production_orders columns (routing binding +
// current operation + std_unit_cost/yield_variance). Master-data tables
// (SELECT/INSERT/UPDATE; version lifecycles — no tombstone deletes). The
// two OEE views are SQL-only (security_invoker, no Drizzle mirror — derived
// facts, not source-of-truth rows). Cost math per ADR-0009: times/rates/
// unit costs 19,6; money quanta 19,4; capacity 7,2.

/** Work centers (M-03/H-04): per-shift capacity in HOURS + fixed/var hourly
 * cost rates + status + the cost-center analytics link. */
export const workCenters = pgTable(
  "work_centers",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    description: text("description"),
    capacityPerShift: numeric("capacity_per_shift", { precision: 7, scale: 2 })
      .notNull()
      .default("8"),
    shiftsPerDay: integer("shifts_per_day").notNull().default(1),
    fixedCostRate: numeric("fixed_cost_rate", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    varCostRate: numeric("var_cost_rate", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    status: text("status").notNull().default("ACTIVE"),
    costCenterId: uuid("cost_center_id"),
  },
  (table) => [
    uniqueIndex("uq_work_centers_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_work_centers_tenant_code").on(table.tenantId, table.code),
    index("ix_work_centers_tenant_status").on(table.tenantId, table.status),
  ],
);

/** Versioned routings per item (M-02): DRAFT → ACTIVE → ARCHIVED with
 * exactly one ACTIVE version per item (the BOM discipline). */
export const routings = pgTable(
  "routings",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    itemId: uuid("item_id").notNull(),
    versionNo: integer("version_no").notNull(),
    status: text("status").notNull().default("DRAFT"),
    outputUomId: uuid("output_uom_id").notNull(),
    note: text("note"),
    noteAr: text("note_ar"),
    activatedAt: timestamp("activated_at", { withTimezone: true, mode: "string" }),
    archivedAt: timestamp("archived_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_routings_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_routings_tenant_item_version").on(
      table.tenantId,
      table.itemId,
      table.versionNo,
    ),
    uniqueIndex("uq_routings_active_item")
      .on(table.tenantId, table.itemId)
      .where(sql`${table.status} = 'ACTIVE'`),
    index("ix_routings_tenant_status").on(table.tenantId, table.status),
    index("ix_routings_tenant_item").on(table.tenantId, table.itemId, table.status),
  ],
);

/** Sequenced routing operations (M-02): setup_time hours per batch, run_time
 * hours per unit; the rate overrides are NULL = inherit the work center. */
export const routingOperations = pgTable(
  "routing_operations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    routingId: uuid("routing_id").notNull(),
    sequence: integer("sequence").notNull(),
    workCenterId: uuid("work_center_id").notNull(),
    setupTime: numeric("setup_time", { precision: 19, scale: 6 }).notNull().default("0"),
    runTime: numeric("run_time", { precision: 19, scale: 6 }).notNull().default("0"),
    fixedCostRate: numeric("fixed_cost_rate", { precision: 19, scale: 6 }),
    varCostRate: numeric("var_cost_rate", { precision: 19, scale: 6 }),
    description: text("description"),
    descriptionAr: text("description_ar"),
    inspectionHook: boolean("inspection_hook").notNull().default(false),
  },
  (table) => [
    uniqueIndex("uq_routing_operations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_routing_operations_routing_sequence").on(
      table.tenantId,
      table.routingId,
      table.sequence,
    ),
    index("ix_routing_operations_tenant_work_center").on(
      table.tenantId,
      table.workCenterId,
    ),
  ],
);

/** Per-order frozen operation rows (M-02/M-17/M-18/M-13/M-19): the
 * PENDING/SETUP/RUNNING/PAUSED/COMPLETED/SKIPPED machine, the frozen
 * standard columns (routing + work-center rates at release), the actual
 * times, and the per-operation variance columns computed at completion. */
export const productionOrderOperations = pgTable(
  "production_order_operations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    orderId: uuid("order_id").notNull(),
    routingId: uuid("routing_id").notNull(),
    sequence: integer("sequence").notNull(),
    workCenterId: uuid("work_center_id").notNull(),
    status: text("status").notNull().default("PENDING"),
    stdSetupTime: numeric("std_setup_time", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    stdRunTime: numeric("std_run_time", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    stdFixedRate: numeric("std_fixed_rate", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    stdVarRate: numeric("std_var_rate", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    actualSetupTime: numeric("actual_setup_time", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    actualRunTime: numeric("actual_run_time", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    setupVariance: numeric("setup_variance", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    usageVariance: numeric("usage_variance", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    rateVariance: numeric("rate_variance", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    operatorUserId: uuid("operator_user_id"),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "string" }),
    finishedAt: timestamp("finished_at", { withTimezone: true, mode: "string" }),
    scrapQty: numeric("scrap_qty", { precision: 19, scale: 6 }).notNull().default("0"),
    scrapReasonCode: text("scrap_reason_code"),
    skipReason: text("skip_reason"),
    skipApprovedBy: uuid("skip_approved_by"),
    journalId: uuid("journal_id"),
  },
  (table) => [
    uniqueIndex("uq_production_order_operations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_production_order_operations_order_sequence").on(
      table.tenantId,
      table.orderId,
      table.sequence,
    ),
    index("ix_production_order_operations_order").on(
      table.tenantId,
      table.orderId,
      table.status,
    ),
    index("ix_production_order_operations_work_center").on(
      table.tenantId,
      table.workCenterId,
      table.startedAt,
    ),
    index("ix_production_order_operations_variance").on(
      table.tenantId,
      table.sequence,
      table.setupVariance,
    ),
  ],
);

/** Rework orders (M-14): reference the defective batch/serial + parent
 * production order, carry their own routing; the completion posts the
 * conversion roll-up to REWORK_EXPENSE (G-41) — never capitalized into the
 * parent FG layer (BR-069). */
export const reworkOrders = pgTable(
  "rework_orders",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    reworkNo: text("rework_no"),
    parentOrderId: uuid("parent_order_id").notNull(),
    itemId: uuid("item_id").notNull(),
    batchId: uuid("batch_id"),
    defectRef: text("defect_ref").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    uomId: uuid("uom_id").notNull(),
    routingId: uuid("routing_id"),
    status: text("status").notNull().default("DRAFT"),
    stdSetupTime: numeric("std_setup_time", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    stdRunTime: numeric("std_run_time", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    stdFixedRate: numeric("std_fixed_rate", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    stdVarRate: numeric("std_var_rate", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    actualSetupTime: numeric("actual_setup_time", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    actualRunTime: numeric("actual_run_time", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    laborValue: numeric("labor_value", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    overheadValue: numeric("overhead_value", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    reworkValue: numeric("rework_value", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    journalId: uuid("journal_id"),
    defectReasonCode: text("defect_reason_code"),
    note: text("note"),
    noteAr: text("note_ar"),
    releasedAt: timestamp("released_at", { withTimezone: true, mode: "string" }),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelReason: text("cancel_reason"),
  },
  (table) => [
    uniqueIndex("uq_rework_orders_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_rework_orders_tenant_no")
      .on(table.tenantId, table.reworkNo)
      .where(sql`${table.reworkNo} IS NOT NULL`),
    index("ix_rework_orders_tenant_status").on(table.tenantId, table.status),
    index("ix_rework_orders_tenant_parent").on(table.tenantId, table.parentOrderId),
  ],
);

/** Downtime records (M-15): the reason-coded availability input of OEE and
 * the non-value-added cost source (posting policy-gated — BR-070, default
 * OFF = record-only). */
export const downtimeRecords = pgTable(
  "downtime_records",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    workCenterId: uuid("work_center_id").notNull(),
    orderId: uuid("order_id"),
    operationSequence: integer("operation_sequence"),
    reasonCode: text("reason_code").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "string" }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true, mode: "string" }),
    durationMinutes: integer("duration_minutes").notNull(),
    costAmount: numeric("cost_amount", { precision: 19, scale: 4 }),
    journalId: uuid("journal_id"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_downtime_records_id_tenant").on(table.id, table.tenantId),
    index("ix_downtime_records_work_center").on(
      table.tenantId,
      table.workCenterId,
      table.startedAt,
    ),
    index("ix_downtime_records_order")
      .on(table.tenantId, table.orderId)
      .where(sql`${table.orderId} IS NOT NULL`),
  ],
);

/** The frozen per-item standard cost (L2-12/CR-45): versioned by cost type
 * totals (material/labor/overhead + jsonb sub-splits), exactly one ACTIVE
 * per item (the BOM discipline); source MANUAL or ROLLED_UP (the low-level
 * roll-up over BOM + routing writes a new version). */
export const itemStandardCosts = pgTable(
  "item_standard_costs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    itemId: uuid("item_id").notNull(),
    versionNo: integer("version_no").notNull(),
    status: text("status").notNull().default("DRAFT"),
    materialCost: numeric("material_cost", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    laborCost: numeric("labor_cost", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    overheadCost: numeric("overhead_cost", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    totalCost: numeric("total_cost", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    overheadSubSplits: jsonb("overhead_sub_splits").notNull().default([]),
    source: text("source").notNull().default("MANUAL"),
    effectiveFrom: date("effective_from"),
    rolledUpAt: timestamp("rolled_up_at", { withTimezone: true, mode: "string" }),
    activatedAt: timestamp("activated_at", { withTimezone: true, mode: "string" }),
    archivedAt: timestamp("archived_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_item_standard_costs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_item_standard_costs_tenant_item_version").on(
      table.tenantId,
      table.itemId,
      table.versionNo,
    ),
    uniqueIndex("uq_item_standard_costs_active_item")
      .on(table.tenantId, table.itemId)
      .where(sql`${table.status} = 'ACTIVE'`),
    index("ix_item_standard_costs_tenant_status").on(table.tenantId, table.status),
    index("ix_item_standard_costs_tenant_item").on(
      table.tenantId,
      table.itemId,
      table.status,
    ),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-019 · CRM, Service Contracts & Projects (migration 0027_crm_projects.sql):
// the crm cluster (leads, tasks, activities, contracts + billing schedule +
// invoices guard + advances, service orders + lines, time entries). Cost math
// per ADR-0009: hours/rates 19,6; money quanta 19,4. All draft/status-
// lifecycled (SELECT/INSERT/UPDATE — no DELETE grants; tombstone + status
// flips carry the lifecycle).

/** Leads: the intake pipeline (NEW → QUALIFIED → CONVERTED/LOST); the
 * converted lead links partner_id forever (provenance — no numbering series,
 * no ledger effect). */
export const leads = pgTable(
  "leads",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    phone: text("phone"),
    email: text("email"),
    company: text("company"),
    source: text("source").notNull().default("OTHER"),
    status: text("status").notNull().default("NEW"),
    lostReason: text("lost_reason"),
    ownerUserId: uuid("owner_user_id"),
    partnerId: uuid("partner_id"),
    convertedAt: timestamp("converted_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_leads_id_tenant").on(table.id, table.tenantId),
    index("ix_leads_tenant_status").on(table.tenantId, table.status),
    index("ix_leads_tenant_owner").on(table.tenantId, table.ownerUserId),
  ],
);

/** CRM tasks: future work (OPEN/DONE/CANCELLED) + the reminder sweep
 * substrate (remind_at/notified_at). */
export const crmTasks = pgTable(
  "crm_tasks",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    title: text("title").notNull(),
    relatedType: text("related_type").notNull(),
    relatedId: uuid("related_id").notNull(),
    assigneeUserId: uuid("assignee_user_id"),
    dueDate: date("due_date"),
    remindAt: timestamp("remind_at", { withTimezone: true, mode: "string" }),
    notifiedAt: timestamp("notified_at", { withTimezone: true, mode: "string" }),
    status: text("status").notNull().default("OPEN"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_crm_tasks_id_tenant").on(table.id, table.tenantId),
    index("ix_crm_tasks_tenant_status_due").on(table.tenantId, table.status, table.dueDate),
    index("ix_crm_tasks_tenant_related").on(table.tenantId, table.relatedType, table.relatedId),
    index("ix_crm_tasks_pending_reminders")
      .on(table.tenantId, table.remindAt)
      .where(sql`${table.remindAt} IS NOT NULL AND ${table.notifiedAt} IS NULL`),
  ],
);

/** CRM activities: logged past interactions (the timeline per
 * lead/partner/contract, ordered by occurred_at). */
export const crmActivities = pgTable(
  "crm_activities",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    kind: text("kind").notNull(),
    relatedType: text("related_type").notNull(),
    relatedId: uuid("related_id").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true, mode: "string" }).notNull(),
    summary: text("summary").notNull(),
    durationMinutes: integer("duration_minutes"),
    actorUserId: uuid("actor_user_id"),
  },
  (table) => [
    uniqueIndex("uq_crm_activities_id_tenant").on(table.id, table.tenantId),
    index("ix_crm_activities_tenant_related").on(
      table.tenantId,
      table.relatedType,
      table.relatedId,
    ),
  ],
);

/** Service contracts: the CT- document (posts nothing itself). NO
 * contract-level fee_item_id — the schedule rows are the fee-item home
 * (§18 lesson 1). */
export const serviceContracts = pgTable(
  "service_contracts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    contractNo: text("contract_no"),
    partnerId: uuid("partner_id").notNull(),
    projectId: uuid("project_id"),
    title: text("title").notNull(),
    titleAr: text("title_ar"),
    scope: text("scope"),
    feeModel: text("fee_model").notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    monthlyAmount: numeric("monthly_amount", { precision: 19, scale: 4 }),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    status: text("status").notNull().default("DRAFT"),
    renewedToContractId: uuid("renewed_to_contract_id"),
    cancelReason: text("cancel_reason"),
    note: text("note"),
    noteAr: text("note_ar"),
    activatedAt: timestamp("activated_at", { withTimezone: true, mode: "string" }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    // PHASE-068 (W-327 — T-09, migration 0271; the disclosed envelope
    // expansion): the effective-dated price-escalation clause columns —
    // ONE clause per contract (FIXED_STEP a % or absolute step at each
    // anniversary/period · INDEXED the sourced user-supplied factor,
    // never a fabricated rate). All NULL = no clause; the clause
    // re-prices the PLANNED schedule tail FUTURE-ONLY (the D-05
    // amendment law — posted INVOICED history never rewritten) and the
    // RENEWED copy carries the ladder-escalated prices (the OQ-002
    // discipline: no price-table mutation, the copy is NEW rows).
    escalationKind: varchar("escalation_kind", { length: 20 }),
    escalationEffectiveDate: date("escalation_effective_date"),
    escalationCadence: varchar("escalation_cadence", { length: 20 }),
    escalationStepPercent: numeric("escalation_step_percent", { precision: 9, scale: 6 }),
    escalationStepAmount: numeric("escalation_step_amount", { precision: 19, scale: 4 }),
    escalationIndexFactor: numeric("escalation_index_factor", { precision: 12, scale: 6 }),
    escalationIndexSource: varchar("escalation_index_source", { length: 200 }),
  },
  (table) => [
    uniqueIndex("uq_service_contracts_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_service_contracts_tenant_no")
      .on(table.tenantId, table.contractNo)
      .where(sql`${table.contractNo} IS NOT NULL`),
    index("ix_service_contracts_tenant_status").on(table.tenantId, table.status),
    index("ix_service_contracts_tenant_partner").on(table.tenantId, table.partnerId),
  ],
);

/** Contract billing schedule: the expanded grid (re-runnable, additive) —
 * RETAINER_PERIOD / MILESTONE / HOURLY_PERIOD rows; the fee-item home. */
export const contractBillingSchedule = pgTable(
  "contract_billing_schedule",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    contractId: uuid("contract_id").notNull(),
    entryType: text("entry_type").notNull(),
    periodKey: text("period_key"),
    periodStart: date("period_start"),
    periodEnd: date("period_end"),
    billDate: date("bill_date").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }),
    feeItemId: uuid("fee_item_id").notNull(),
    milestoneLabel: text("milestone_label"),
    milestoneLabelAr: text("milestone_label_ar"),
    status: text("status").notNull().default("PLANNED"),
    invoiceId: uuid("invoice_id"),
  },
  (table) => [
    uniqueIndex("uq_contract_billing_schedule_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_contract_billing_schedule_tenant_entry_period")
      .on(table.tenantId, table.contractId, table.entryType, table.periodKey)
      .where(sql`${table.periodKey} IS NOT NULL`),
    uniqueIndex("uq_contract_billing_schedule_tenant_milestone")
      .on(table.tenantId, table.contractId, table.milestoneLabel)
      .where(sql`${table.entryType} = 'MILESTONE'`),
    index("ix_contract_billing_schedule_tenant_bill").on(
      table.tenantId,
      table.contractId,
      table.billDate,
    ),
  ],
);

/** Contract invoices: the idempotency guard — the two partial uniques make
 * concurrent double-fire a constraint violation ⇒ graceful skip. */
export const contractInvoices = pgTable(
  "contract_invoices",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    contractId: uuid("contract_id").notNull(),
    invoiceId: uuid("invoice_id").notNull(),
    periodKey: text("period_key"),
    milestoneScheduleId: uuid("milestone_schedule_id"),
    status: text("status").notNull().default("GENERATED"),
  },
  (table) => [
    uniqueIndex("uq_contract_invoices_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_contract_invoices_tenant_period")
      .on(table.tenantId, table.contractId, table.periodKey)
      .where(sql`${table.periodKey} IS NOT NULL`),
    uniqueIndex("uq_contract_invoices_tenant_milestone")
      .on(table.tenantId, table.contractId, table.milestoneScheduleId)
      .where(sql`${table.milestoneScheduleId} IS NOT NULL`),
    index("ix_contract_invoices_tenant_contract").on(table.tenantId, table.contractId),
    index("ix_contract_invoices_tenant_invoice").on(table.tenantId, table.invoiceId),
  ],
);

/** Contract advances: on-account receipts tagged to a contract (HELD →
 * RELEASED at the releasing invoice's post; the journal anchors are plain
 * uuids — the production fg_journal_id precedent). */
export const contractAdvances = pgTable(
  "contract_advances",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    contractId: uuid("contract_id").notNull(),
    receiptId: uuid("receipt_id").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    status: text("status").notNull().default("HELD"),
    deferJournalId: uuid("defer_journal_id"),
    releasedJournalId: uuid("released_journal_id"),
    releasedInvoiceId: uuid("released_invoice_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_contract_advances_id_tenant").on(table.id, table.tenantId),
    index("ix_contract_advances_tenant_contract_status").on(
      table.tenantId,
      table.contractId,
      table.status,
    ),
  ],
);

/** Service orders: the job-card generalization (SO- numbering reserved at
 * creation; contract linkage does NOT alter any journal). */
export const serviceOrders = pgTable(
  "service_orders",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    branchId: uuid("branch_id").notNull(),
    orderNo: text("order_no"),
    partnerId: uuid("partner_id").notNull(),
    contractId: uuid("contract_id"),
    warehouseId: uuid("warehouse_id").notNull(),
    status: text("status").notNull().default("DRAFT"),
    note: text("note"),
    noteAr: text("note_ar"),
    cancelReason: text("cancel_reason"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    invoicedAt: timestamp("invoiced_at", { withTimezone: true, mode: "string" }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_service_orders_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_service_orders_tenant_no")
      .on(table.tenantId, table.orderNo)
      .where(sql`${table.orderNo} IS NOT NULL`),
    index("ix_service_orders_tenant_status").on(table.tenantId, table.status),
    index("ix_service_orders_tenant_partner").on(table.tenantId, table.partnerId),
  ],
);

/** Service-order lines: tombstone-based (no DELETE grant) — the
 * job_card_lines shape (PENDING/RESERVED/ISSUED/INVOICED/VOID). */
export const serviceOrderLines = pgTable(
  "service_order_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    orderId: uuid("order_id").notNull(),
    lineNo: integer("line_no").notNull(),
    lineType: text("line_type").notNull(),
    itemId: uuid("item_id").notNull(),
    description: text("description"),
    descriptionAr: text("description_ar"),
    estimatedHours: numeric("estimated_hours", { precision: 19, scale: 6 }),
    unitPrice: numeric("unit_price", { precision: 19, scale: 6 }).notNull().default("0"),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    loggedHours: numeric("logged_hours", { precision: 19, scale: 6 }).notNull().default("0"),
    status: text("status").notNull().default("PENDING"),
    reservationId: uuid("reservation_id"),
    issueUnitCost: numeric("issue_unit_cost", { precision: 19, scale: 6 }),
    issueValue: numeric("issue_value", { precision: 19, scale: 4 }),
    issueJournalId: uuid("issue_journal_id"),
    invoiceLineId: uuid("invoice_line_id"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_service_order_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_service_order_lines_order_line").on(
      table.tenantId,
      table.orderId,
      table.lineNo,
    ),
    index("ix_service_order_lines_tenant_reservation")
      .on(table.tenantId, table.reservationId)
      .where(sql`${table.reservationId} IS NOT NULL`),
  ],
);

/** CRM time entries: timeslips (rates snapshotted at recording — never
 * recomputed; billable feeds billing ONLY, no payroll). */
export const crmTimeEntries = pgTable(
  "crm_time_entries",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    entryDate: date("entry_date").notNull(),
    hours: numeric("hours", { precision: 19, scale: 6 }).notNull(),
    feeItemId: uuid("fee_item_id").notNull(),
    projectId: uuid("project_id"),
    // PHASE-048 (T-01, migration 0100 — D-05): the WBS dimension — the
    // labor-actual collector's node (approved entries × employee cost
    // rates on the WBS task; the task∈project coherence is the W-9
    // collector's write-time validation).
    wbsTaskId: uuid("wbs_task_id"),
    contractId: uuid("contract_id"),
    feeEarnerUserId: uuid("fee_earner_user_id"),
    unitRate: numeric("unit_rate", { precision: 19, scale: 6 }).notNull(),
    narrative: text("narrative"),
    billable: boolean("billable").notNull().default(true),
    status: text("status").notNull().default("DRAFT"),
    billedInvoiceId: uuid("billed_invoice_id"),
  },
  (table) => [
    uniqueIndex("uq_crm_time_entries_id_tenant").on(table.id, table.tenantId),
    index("ix_crm_time_entries_tenant_project_date").on(
      table.tenantId,
      table.projectId,
      table.entryDate,
    ),
    index("ix_crm_time_entries_tenant_status").on(table.tenantId, table.status),
    // PHASE-048 (migration 0100): the collector's WBS aggregation path.
    index("ix_crm_time_entries_tenant_wbs")
      .on(table.tenantId, table.wbsTaskId)
      .where(sql`${table.wbsTaskId} IS NOT NULL`),
    index("ix_crm_time_entries_pullable")
      .on(table.tenantId, table.entryDate)
      .where(sql`${table.billedInvoiceId} IS NULL AND ${table.status} = 'APPROVED'`),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-024 · Security Hardening cluster (migration 0036_security_hardening.sql;
// DATA_PROTECTION §4 + Journey H). The offboarding flow state is tenant-owned
// (dies with the tenant in the purge it tracks); the deletion-certificate
// registry is platform-owned and SURVIVES the purge it certifies.
// ---------------------------------------------------------------------------

/** Offboarding flow state (Journey H1–H5; tenant-owned, macro RLS). */
export const tenantOffboarding = pgTable(
  "tenant_offboarding",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    status: text("status").notNull().default("REQUESTED"),
    requestedBy: uuid("requested_by").notNull(),
    requestedAt: timestamp("requested_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    graceUntil: timestamp("grace_until", { withTimezone: true, mode: "string" }),
    // No FK: the export artifact is a file_objects row of the SAME tenant —
    // it dies in the purge; purged_tenants keeps the checksum snapshot.
    exportFileId: uuid("export_file_id"),
    manifestChecksum: text("manifest_checksum"),
    exportedAt: timestamp("exported_at", { withTimezone: true, mode: "string" }),
    executedBy: uuid("executed_by"),
    executedAt: timestamp("executed_at", { withTimezone: true, mode: "string" }),
    retentionUntil: timestamp("retention_until", { withTimezone: true, mode: "string" }),
    purgedAt: timestamp("purged_at", { withTimezone: true, mode: "string" }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_tenant_offboarding_live")
      .on(table.tenantId)
      .where(sql`${table.status} <> 'CANCELLED'`),
    index("ix_tenant_offboarding_retention").on(table.status, table.retentionUntil),
  ],
);

/**
 * Deletion certificates (Journey H5 "what/when/by-whom retained in platform
 * audit"; platform-owned — the plans pattern). hashed_tenant_id is the only
 * post-purge correlation handle: the tenant's audit rows are anonymized to
 * tenant_id NULL by the purge (DATA_PROTECTION §4 step 8).
 */
export const purgedTenants = pgTable(
  "purged_tenants",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    tenantIdAtPurge: uuid("tenant_id_at_purge").notNull(),
    hashedTenantId: text("hashed_tenant_id").notNull(),
    tenantNameSnapshot: text("tenant_name_snapshot").notNull(),
    manifestChecksum: text("manifest_checksum"),
    exportFileId: uuid("export_file_id"),
    performedBy: uuid("performed_by").notNull(),
    purgedAt: timestamp("purged_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    tableRowCounts: jsonb("table_row_counts").notNull().default({}),
    storageObjectsDeleted: integer("storage_objects_deleted").notNull().default(0),
    auditRowsAnonymized: integer("audit_rows_anonymized").notNull().default(0),
    verification: jsonb("verification").notNull().default({}),
  },
  (table) => [
    uniqueIndex("uq_purged_tenants_tenant").on(table.tenantIdAtPurge),
    uniqueIndex("uq_purged_tenants_hash").on(table.hashedTenantId),
  ],
);

// ---------------------------------------------------------------------------
// fixed_assets (PHASE-026 — migration 0037; DR-002 option A). Six tenant-
// owned tables, all RLS'd; depreciation_lines is append-only 🔒 (INV-003
// pattern: SELECT/INSERT grants + the erp.depreciation_lines_guard trigger;
// the offboarding purge path admits DELETE only under erp.purge_mode).
// ---------------------------------------------------------------------------

/** Asset categories (T2): tenant-scoped code, bilingual names, life/method
 * defaults, and the three purpose links (BR-041: unusable until all three
 * resolve to active accounts — the category service checks at create/
 * update, first asset use, and every posting, fail-closed). */
export const assetCategories = pgTable(
  "asset_categories",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull(),
    usefulLifeMonthsDefault: integer("useful_life_months_default").notNull(),
    depreciationMethodDefault: text("depreciation_method_default")
      .notNull()
      .default("STRAIGHT_LINE"),
    assetPurposeKey: text("asset_purpose_key").notNull().default("FIXED_ASSET"),
    accumDepreciationPurposeKey: text("accum_depreciation_purpose_key")
      .notNull()
      .default("ACCUM_DEPRECIATION"),
    expensePurposeKey: text("expense_purpose_key").notNull().default("DEPRECIATION_EXPENSE"),
    active: boolean("active").notNull().default(true),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_asset_categories_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_asset_categories_tenant_code").on(table.tenantId, table.code),
    index("ix_asset_categories_tenant_active").on(table.tenantId, table.active),
  ],
);

/** The asset register (T3): code (tenant-scoped natural key), category,
 * acquisition date/cost, salvage floor, life/method, branch/custodian,
 * status machine (asset_status §9). opening_accumulated is the opening-
 * variant accumulated-to-date (G-21 opening leg). NBV = cost −
 * opening_accumulated − Σ posted lines ≥ salvage (INV-023). */
export const assets = pgTable(
  "assets",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull(),
    categoryId: uuid("category_id").notNull(),
    acquisitionDate: date("acquisition_date").notNull(),
    cost: numeric("cost", { precision: 19, scale: 4 }).notNull(),
    salvageValue: numeric("salvage_value", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    openingAccumulated: numeric("opening_accumulated", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    usefulLifeMonths: integer("useful_life_months").notNull(),
    depreciationMethod: text("depreciation_method").notNull().default("STRAIGHT_LINE"),
    totalEstimatedUnits: numeric("total_estimated_units", { precision: 19, scale: 6 }),
    branchId: uuid("branch_id").notNull(),
    custodianUserId: uuid("custodian_user_id"),
    status: text("status").notNull().default("ACTIVE"),
    sourceType: text("source_type"),
    sourceId: uuid("source_id"),
    note: text("note"),
    noteAr: text("note_ar"),
    disposedAt: timestamp("disposed_at", { withTimezone: true, mode: "string" }),
    writtenOffAt: timestamp("written_off_at", { withTimezone: true, mode: "string" }),
    // PHASE-049 (W-16 — migration 0108, the frozen-substrate extension
    // family, D-01): the four expiry registers (the 30/7/0 sweep's
    // classes — W-19; inspection is the R-10 fleet-light fourth, used
    // where a tenant tracks it), the cost-center grouping (riding the
    // EXISTING cost_centers tree, never a new dimension), and the
    // component link (components carry their own meters and spares and
    // roll up into the parent's service history; the self-reference DB
    // floor + the write-time ancestor-cycle guard is the W-17 service's
    // — the 047 org-tree precedent).
    warrantyExpiry: date("warranty_expiry"),
    insuranceExpiry: date("insurance_expiry"),
    licenseExpiry: date("license_expiry"),
    inspectionExpiry: date("inspection_expiry"),
    costCenterId: uuid("cost_center_id"),
    parentAssetId: uuid("parent_asset_id"),
    // PHASE-066 (W-286 — migration 0250, the frozen-substrate extension
    // family, the 0108 precedent): the IFRS 5 held-for-sale status + the
    // criteria checklist + the costs to sell + the classification/
    // remeasurement stamps (the reversal cap BR-112 rides the W-289
    // service) + the IAS 40 investment-property class flag with the
    // fair-value/cost model election (the FV updates ride the 026
    // revaluation machinery — never a second engine).
    hfsStatus: varchar("hfs_status", { length: 20 }),
    hfsCriteria: jsonb("hfs_criteria").notNull().default(sql`'{}'::jsonb`),
    hfsCostsToSell: numeric("hfs_costs_to_sell", { precision: 19, scale: 4 }),
    hfsClassifiedAt: timestamp("hfs_classified_at", { withTimezone: true, mode: "string" }),
    hfsRemeasuredAt: timestamp("hfs_remeasured_at", { withTimezone: true, mode: "string" }),
    isInvestmentProperty: boolean("is_investment_property").notNull().default(false),
    ipModel: varchar("ip_model", { length: 20 }),
  },
  (table) => [
    uniqueIndex("uq_assets_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_assets_tenant_code").on(table.tenantId, table.code),
    index("ix_assets_tenant_cat_status_branch").on(
      table.tenantId,
      table.categoryId,
      table.status,
      table.branchId,
    ),
    index("ix_assets_tenant_custodian").on(table.tenantId, table.custodianUserId),
    index("ix_assets_tenant_source").on(table.tenantId, table.sourceType, table.sourceId),
    index("ix_assets_tenant_cost_center")
      .on(table.tenantId, table.costCenterId)
      .where(sql`${table.costCenterId} IS NOT NULL`),
    index("ix_assets_tenant_parent")
      .on(table.tenantId, table.parentAssetId)
      .where(sql`${table.parentAssetId} IS NOT NULL`),
    // PHASE-066 (0250 §4): the HFS + IP board probes (the partial
    // WHERE clauses live in the migration; the mirror carries the
    // shape — the 0108 mirror precedent).
    index("ix_assets_tenant_hfs_status")
      .on(table.tenantId, table.hfsStatus)
      .where(sql`${table.hfsStatus} IS NOT NULL`),
    index("ix_assets_tenant_investment_property")
      .on(table.tenantId)
      .where(sql`${table.isInvestmentProperty}`),
  ],
);

/** Monthly depreciation batches (T6/T7): ONE per (tenant, fiscal period)
 * (BR-042; the UNIQUE is the dedupe — second assembly same period → 409).
 * DRAFT assembly (bounded pg-boss job, ADR-0008) → explicit POST (G-22).
 * Reversal is engine-only (INV-014): counter-entry + reversed_at; the
 * append-only lines stay for audit. */
export const depreciationRuns = pgTable(
  "depreciation_runs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    fiscalPeriodId: uuid("fiscal_period_id").notNull(),
    status: text("status").notNull().default("DRAFT"),
    assetCount: integer("asset_count").notNull().default(0),
    totalAmount: numeric("total_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    assemblyJobId: text("assembly_job_id"),
    assembledAt: timestamp("assembled_at", { withTimezone: true, mode: "string" }),
    assembledBy: uuid("assembled_by"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedBy: uuid("posted_by"),
    journalEntryId: uuid("journal_entry_id"),
    reversalJournalEntryId: uuid("reversal_journal_entry_id"),
    reversedAt: timestamp("reversed_at", { withTimezone: true, mode: "string" }),
    reversalReason: text("reversal_reason"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_depreciation_runs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_depreciation_runs_tenant_period").on(
      table.tenantId,
      table.fiscalPeriodId,
    ),
    index("ix_depreciation_runs_tenant_status").on(table.tenantId, table.status),
  ],
);

/** Append-only 🔒 per-asset run lines (T6 — INV-003 pattern): one line per
 * (run, asset); period_units is the manual UoP usage; accumulated_amount
 * is the asset accumulated AFTER the line (the NBV floor proof chain). */
export const depreciationLines = pgTable(
  "depreciation_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    runId: uuid("run_id").notNull(),
    assetId: uuid("asset_id").notNull(),
    lineNo: integer("line_no").notNull(),
    periodUnits: numeric("period_units", { precision: 19, scale: 6 }),
    periodAmount: numeric("period_amount", { precision: 19, scale: 4 }).notNull(),
    accumulatedAmount: numeric("accumulated_amount", { precision: 19, scale: 4 }).notNull(),
  },
  (table) => [
    uniqueIndex("uq_depreciation_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_depreciation_lines_run_asset").on(table.runId, table.assetId),
    index("ix_depreciation_lines_tenant_asset").on(table.tenantId, table.assetId),
  ],
);

/** SALE/SCRAP disposal documents (T9): official disposal_no (numbering
 * service, INV-021), frozen NBV/accumulated snapshots, gain_loss = proceeds
 * − NBV (G-23 with the MANDATORY loss mirror). The §4 SoD approval
 * (second user) is service-enforced + audited; posting locks the asset. */
export const assetDisposals = pgTable(
  "asset_disposals",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    assetId: uuid("asset_id").notNull(),
    disposalNo: text("disposal_no"),
    kind: text("kind").notNull(),
    disposalDate: date("disposal_date").notNull(),
    proceeds: numeric("proceeds", { precision: 19, scale: 4 }).notNull().default("0"),
    netBookValue: numeric("net_book_value", { precision: 19, scale: 4 }).notNull(),
    accumulatedSnapshot: numeric("accumulated_snapshot", { precision: 19, scale: 4 }).notNull(),
    gainLoss: numeric("gain_loss", { precision: 19, scale: 4 }).notNull(),
    status: text("status").notNull().default("DRAFT"),
    approvedBy: uuid("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedBy: uuid("posted_by"),
    journalEntryId: uuid("journal_entry_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_asset_disposals_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_asset_disposals_tenant_no")
      .on(table.tenantId, table.disposalNo)
      .where(sql`${table.disposalNo} IS NOT NULL`),
    index("ix_asset_disposals_tenant_asset").on(table.tenantId, table.assetId),
    index("ix_asset_disposals_tenant_status_date").on(
      table.tenantId,
      table.status,
      table.disposalDate,
    ),
  ],
);

/** Audited revaluations (T8 — BR-044): the NBV delta posts to
 * REVALUATION_RESERVE (never P&L), both directions golden-tested; reason
 * mandatory; subsequent runs compute on the revalued basis. */
export const assetRevaluations = pgTable(
  "asset_revaluations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    assetId: uuid("asset_id").notNull(),
    revaluationDate: date("revaluation_date").notNull(),
    newGrossValue: numeric("new_gross_value", { precision: 19, scale: 4 }).notNull(),
    newAccumulated: numeric("new_accumulated", { precision: 19, scale: 4 }).notNull(),
    delta: numeric("delta", { precision: 19, scale: 4 }).notNull(),
    status: text("status").notNull().default("DRAFT"),
    reason: text("reason").notNull(),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedBy: uuid("posted_by"),
    journalEntryId: uuid("journal_entry_id"),
  },
  (table) => [
    uniqueIndex("uq_asset_revaluations_id_tenant").on(table.id, table.tenantId),
    index("ix_asset_revaluations_tenant_asset").on(table.tenantId, table.assetId),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-027 (migration 0038) — notes & installments (DR-003/ED-03): the
// notes register with custody states + the append-only 🔒 custody log, and
// installment plans + lines. The v1.1 treasury.cheques deferral chain
// terminates here (cheques are delivered by the notes module).
// ---------------------------------------------------------------------------

/** Notes register (T2 — BR-045): kind/direction/partner + REQUIRED maturity
 * date; the instrument's own number as data (ADR-0006); stored rate INV-008;
 * custody states note_status §9; source = origin invoice/supplier invoice
 * (service-validated own-tenant); cash_account_id is the treasury account
 * for the money legs (stored at DEPOSIT); journal_entry_id = the G-24/G-27
 * entry. */
export const notes = pgTable(
  "notes",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    kind: text("kind").notNull(),
    direction: text("direction").notNull(),
    partnerId: uuid("partner_id").notNull(),
    number: text("number"),
    issuingBank: text("issuing_bank"),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    currency: text("currency").notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 6 }).notNull(),
    issueDate: date("issue_date"),
    maturityDate: date("maturity_date").notNull(),
    status: text("status").notNull(),
    sourceType: text("source_type"),
    sourceId: uuid("source_id"),
    cashAccountId: uuid("cash_account_id"),
    journalEntryId: uuid("journal_entry_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_notes_id_tenant").on(table.id, table.tenantId),
    index("ix_notes_tenant_status_maturity").on(table.tenantId, table.status, table.maturityDate),
    index("ix_notes_tenant_direction_status").on(table.tenantId, table.direction, table.status),
    index("ix_notes_tenant_partner").on(table.tenantId, table.partnerId),
    index("ix_notes_tenant_source").on(table.tenantId, table.sourceType, table.sourceId),
  ],
);

/** Append-only 🔒 custody log (T2 — INV-003 pattern, the INV-024 audit
 * substrate): ENDORSE/DEPOSIT/RECLASSIFY carry NO journal (BR-047 — the
 * shape CHECK enforces it); money events carry their entry id. UPDATE
 * never; DELETE only under erp.purge_mode (guard trigger). */
export const noteEvents = pgTable(
  "note_events",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    noteId: uuid("note_id").notNull(),
    eventKind: text("event_kind").notNull(),
    eventDate: date("event_date").notNull(),
    refs: jsonb("refs"),
    journalEntryId: uuid("journal_entry_id"),
    memo: text("memo"),
    memoAr: text("memo_ar"),
  },
  (table) => [
    uniqueIndex("uq_note_events_id_tenant").on(table.id, table.tenantId),
    index("ix_note_events_tenant_note").on(table.tenantId, table.noteId, table.eventDate),
  ],
);

/** Installment plans (T8 — BR-048): a collection overlay over a credit
 * invoice/service contract (the AR open item remains the invoice). status
 * NULL = draft (the §9 enum lists the activated states); activation is the
 * BR-048 gate (plan total = source total) and the schedule is immutable
 * after. late_fee_policy jsonb per plan (PLACEHOLDER defaults, OQ-002
 * family) — flat fees only (DR-003: no interest, no compounding). */
export const installmentPlans = pgTable(
  "installment_plans",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    partnerId: uuid("partner_id").notNull(),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id").notNull(),
    sourceNo: text("source_no"),
    totalAmount: numeric("total_amount", { precision: 19, scale: 4 }).notNull(),
    downPayment: numeric("down_payment", { precision: 19, scale: 4 }).notNull(),
    lineCount: integer("line_count").notNull(),
    startDate: date("start_date").notNull(),
    frequency: text("frequency").notNull(),
    lateFeePolicy: jsonb("late_fee_policy").notNull(),
    status: text("status"),
    activatedAt: timestamp("activated_at", { withTimezone: true, mode: "string" }),
    activatedBy: uuid("activated_by"),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    defaultedAt: timestamp("defaulted_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_installment_plans_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_installment_plans_tenant_source").on(
      table.tenantId,
      table.sourceType,
      table.sourceId,
    ),
    index("ix_installment_plans_tenant_partner").on(table.tenantId, table.partnerId, table.status),
  ],
);

/** Plan lines (T9/T10): seq/due_date/amount immutable after activation;
 * status job-derived only (the daily sweep — no manual path exists) except
 * WAIVED (sole manual transition, permission + reason + audit). receipt_refs
 * jsonb accumulates attributed receipt slices; late_fee_* = the G-28 charge
 * (once per line, INV-013). */
export const installmentLines = pgTable(
  "installment_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    planId: uuid("plan_id").notNull(),
    seq: integer("seq").notNull(),
    dueDate: date("due_date").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    status: text("status").notNull(),
    receiptRefs: jsonb("receipt_refs").notNull(),
    collectedAmount: numeric("collected_amount", { precision: 19, scale: 4 }).notNull(),
    waivedAt: timestamp("waived_at", { withTimezone: true, mode: "string" }),
    waivedBy: uuid("waived_by"),
    waiveReason: text("waive_reason"),
    lateFeeAmount: numeric("late_fee_amount", { precision: 19, scale: 4 }),
    lateFeeEntryId: uuid("late_fee_entry_id"),
    lateFeeChargedAt: timestamp("late_fee_charged_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_installment_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_installment_lines_plan_seq").on(table.planId, table.seq),
    index("ix_installment_lines_tenant_plan_due").on(table.tenantId, table.planId, table.dueDate),
    index("ix_installment_lines_tenant_status_due").on(table.tenantId, table.status, table.dueDate),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-034 (migration 0041) — multi-entity consolidation (ADR-0018 / DR-006
// option A / ED-10, stage 11 — the final roadmap phase): groups as
// CONFIGURATION in the owner tenant's plane (a legal entity = a tenant,
// unchanged); eliminations as DRAFT→POSTED documents whose POST runs through
// the posting engine into the PARENT tenant's consolidation books (source
// CONSOLIDATION_ELIMINATION, G-32); runs as read-only aggregations over
// member books through the ONE audited platform-plane reader
// (erp.consolidation_read_member_gl — SECURITY DEFINER, SELECT-only grant
// scope, BR-056 re-verified in-function); snapshots as immutable versioned
// derived artifacts (ADR-0017 — never a second ledger). Zero cross-tenant
// writes at the grant level (INV-026).
// ---------------------------------------------------------------------------

/** Consolidation groups (T4): owner-plane configuration — bilingual names,
 * the GROUP reporting currency, the OQ-V2-2-decided FX method (DR-P34-FX-1
 * amending DR-006 §4: CLOSING_RATE default, TEMPORARY bounded), status. */
export const consolidationGroups = pgTable(
  "consolidation_groups",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull(),
    baseCurrency: varchar("base_currency", { length: 3 }).notNull(),
    fxTranslationMethod: text("fx_translation_method").notNull().default("CLOSING_RATE"),
    status: text("status").notNull().default("ACTIVE"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_consolidation_groups_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_consolidation_groups_tenant_name").on(table.tenantId, table.name),
    index("ix_consolidation_groups_tenant_status").on(table.tenantId, table.status),
  ],
);

/** Group membership (T4): the configuration edge ADR-0018 sanctions —
 * member_tenant_id deliberately NOT composite (the member is another tenant
 * BY DESIGN; every read through it is audited). ownership_percent is
 * disclosure/minority-interest presentation only (DR-006); include_from
 * bounds the member's consolidated periods (NULL = from inception). */
export const groupEntities = pgTable(
  "group_entities",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    groupId: uuid("group_id").notNull(),
    memberTenantId: uuid("member_tenant_id").notNull(),
    ownershipPercent: numeric("ownership_percent", { precision: 7, scale: 4 }).notNull().default("100"),
    // PHASE-067 (0264 §3; D-10 — the NCI presentation register over the
    // 034 machinery, the 0250 assets-additive precedent: ADDITIVE columns
    // on the EXISTING register, all three landing NULL — zero data change
    // to existing rows; the W-310 register act records them, never a
    // default; ownership_percent stays the single ownership source per
    // DR-006):
    nciPercentage: numeric("nci_percentage", { precision: 7, scale: 4 }),
    ownershipEvidence: text("ownership_evidence"),
    ownershipFormalizedAt: timestamp("ownership_formalized_at", {
      withTimezone: true,
      mode: "string",
    }),
    includeFrom: date("include_from"),
    status: text("status").notNull().default("ACTIVE"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_group_entities_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_group_entities_group_member").on(table.groupId, table.memberTenantId),
    index("ix_group_entities_tenant_group").on(table.tenantId, table.groupId, table.status),
    index("ix_group_entities_member").on(table.memberTenantId, table.status),
    // PHASE-067 (0264 §3): the NCI presentation probe (the formalized
    // ownership register walk — the consolidated-statement split's own
    // anchor; the partial WHERE lives in the migration).
    index("ix_group_entities_tenant_nci")
      .on(table.tenantId, table.nciPercentage)
      .where(sql`${table.nciPercentage} IS NOT NULL`),
  ],
);

/** Elimination documents (T5): DRAFT over member-pair lines (jsonb manual
 * authoring — the auto-matcher is out of scope) → POST via
 * PostingEngine.post (source CONSOLIDATION_ELIMINATION, G-32 intercompany
 * shape; investment/equity lines through CONSOLIDATION_ADJUSTMENT) into the
 * PARENT's consolidation books ONLY. Posted = immutable (INV-003);
 * reversal-only counter-entries (BR-056) as new DRAFT→POSTED pairs. */
export const eliminationEntries = pgTable(
  "elimination_entries",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    groupId: uuid("group_id").notNull(),
    fiscalPeriodId: uuid("fiscal_period_id").notNull(),
    eliminationNo: text("elimination_no"),
    kind: text("kind").notNull().default("INTERCOMPANY"),
    description: text("description").notNull(),
    memberATenantId: uuid("member_a_tenant_id"),
    memberBTenantId: uuid("member_b_tenant_id"),
    lines: jsonb("lines").notNull().default([]),
    status: text("status").notNull().default("DRAFT"),
    approvedBy: uuid("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedBy: uuid("posted_by"),
    journalEntryIds: jsonb("journal_entry_ids").notNull().default([]),
    reversalOf: uuid("reversal_of"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_elimination_entries_id_tenant").on(table.id, table.tenantId),
    index("ix_elimination_entries_tenant_group_period").on(
      table.tenantId,
      table.groupId,
      table.fiscalPeriodId,
    ),
    index("ix_elimination_entries_tenant_status").on(table.tenantId, table.status),
    index("ix_elimination_entries_reversal_of").on(table.tenantId, table.reversalOf),
  ],
);

/** Consolidation runs (T6): QUEUED→RUNNING→COMPLETED/FAILED (the §9
 * consolidation_run_status enum) as bounded pg-boss jobs. snapshot = the
 * immutable versioned derived artifact (member extracts at dated stored
 * rates INV-008 + the frozen elimination set); re-run = NEW row; FAILED
 * leaves no partial snapshot. The DB guard trigger (migration 0041 §5)
 * makes COMPLETED snapshots rewrite-proof. */
export const consolidationRuns = pgTable(
  "consolidation_runs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    groupId: uuid("group_id").notNull(),
    fiscalPeriodId: uuid("fiscal_period_id").notNull(),
    status: text("status").notNull().default("QUEUED"),
    snapshotVersion: integer("snapshot_version").notNull().default(1),
    snapshot: jsonb("snapshot"),
    jobId: text("job_id"),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "string" }),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    errorCode: text("error_code"),
    errorDetail: jsonb("error_detail"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_consolidation_runs_id_tenant").on(table.id, table.tenantId),
    index("ix_consolidation_runs_tenant_group_period").on(
      table.tenantId,
      table.groupId,
      table.fiscalPeriodId,
    ),
    index("ix_consolidation_runs_tenant_status").on(table.tenantId, table.status),
  ],
);

// ────────────────────────────────────────────────────────────────────────
// RESTORED LINEAGE (phases 028–029, merged post-034 from the pre-reset
// archive): the budgeting + payroll tables below keep their definitions
// byte-faithful to migration 0042_budgeting / 0043_payroll (renumbered
// from 0039/0040 at restoration — see the restoration report).
// ────────────────────────────────────────────────────────────────────────

// PHASE-028 (migration 0039) — budgeting (DR-004/ED-04): versioned budgets
// by fiscal year & scope with period-level amounts over account/cost-center/
// project/branch dimensions. Budgets are NOT ledger documents — zero journal
// rules, zero goldens, structurally ledger-incapable (the module reads the
// GL for variance, never writes it; ADR-0007/INV-022).
// ---------------------------------------------------------------------------

/** Budget versions (T2 — BR-050): the version register — scope budget_scope
 * §9 (ACCOUNTS/COST_CENTERS/PROJECTS/BRANCHES); revision_no counts the
 * supersede chain (1 = original; the standard optimistic-lock "version"
 * integer owns that column name); supersedes_id links a revision to its
 * predecessor (same-(year,scope), service-validated); code is the
 * tenant-scoped natural key BUD-<year>-<seq> (DATA_DICTIONARY §12 — no
 * official numbers: planning data, not a document, ADR-0006). Lifecycle
 * stamps with the shape CHECKs: approved_at is one-directional (approve()
 * stamps it while status is still PENDING_APPROVAL — pre- and
 * post-approval both live there); activated_at is bidirectional on
 * ACTIVE/REVISED/CLOSED (the machine only ever sets REVISED/CLOSED from an
 * ACTIVE row); closed_at on CLOSED. The BR-050 partial unique
 * (one ACTIVE per tenant/year/scope) lives in the SQL — see
 * uq_budgets_one_active. */
export const budgets = pgTable(
  "budgets",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    fiscalYearId: uuid("fiscal_year_id").notNull(),
    scope: text("scope").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    revisionNo: integer("revision_no").notNull(),
    status: text("status").notNull(),
    supersedesId: uuid("supersedes_id"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    submittedBy: uuid("submitted_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    activatedAt: timestamp("activated_at", { withTimezone: true, mode: "string" }),
    activatedBy: uuid("activated_by"),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    closedBy: uuid("closed_by"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_budgets_id_tenant").on(table.id, table.tenantId),
    index("ix_budgets_tenant_year_scope_status").on(
      table.tenantId,
      table.fiscalYearId,
      table.scope,
      table.status,
    ),
    index("ix_budgets_tenant_supersedes").on(table.tenantId, table.supersedesId),
  ],
);

/** Budget lines (T3): the period grid — one row per (dimension key × fiscal
 * period), amount 19,4 (ADR-0009) non-negative. account_id REQUIRED;
 * cost_center/project/branch optional per scope (scope is a filter, not a
 * fork). The period must belong to the parent budget's fiscal year
 * (service-validated, BUDGET_PERIOD_MISMATCH). Mutable only while the
 * parent is DRAFT (409 IMMUTABLE_DOCUMENT on non-DRAFT replace) —
 * REVISED/CLOSED versions freeze rows at the version level. */
export const budgetLines = pgTable(
  "budget_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    budgetId: uuid("budget_id").notNull(),
    fiscalPeriodId: uuid("fiscal_period_id").notNull(),
    accountId: uuid("account_id").notNull(),
    costCenterId: uuid("cost_center_id"),
    projectId: uuid("project_id"),
    branchId: uuid("branch_id"),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
  },
  (table) => [
    uniqueIndex("uq_budget_lines_id_tenant").on(table.id, table.tenantId),
    index("ix_budget_lines_tenant_period_account").on(
      table.tenantId,
      table.fiscalPeriodId,
      table.accountId,
    ),
    index("ix_budget_lines_tenant_budget").on(table.tenantId, table.budgetId),
    index("ix_budget_lines_tenant_dimensions").on(
      table.tenantId,
      table.costCenterId,
      table.projectId,
      table.branchId,
    ),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-029 (migration 0040) — payroll (salaries, loans & end-of-service;
// DR-005/ED-05 financial scope): the PII-restricted employee financial
// file, versioned salary structures + per-component GL accounts, monthly
// runs posting exactly one G-29 journal through the engine (BR-053),
// frozen per-employee component snapshots 🔒 append-only run lines
// (INV-003/INV-025), and employee loans with the BR-054-capped schedule.
// ---------------------------------------------------------------------------

/** Salary structure versions (T3 — BR-052): ACTIVE/ARCHIVED with the
 * superseded_by chain — mid-period changes create a NEW version, used
 * structures are never edited in place (the run's component_snapshot is
 * the frozen truth). Every component carries its own gl_account_id +
 * the is_eos_base flag (BR-055 accrual basis). */
export const salaryStructures = pgTable(
  "salary_structures",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    currency: varchar("currency", { length: 3 }).notNull(),
    status: text("status").notNull(),
    supersededById: uuid("superseded_by_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_salary_structures_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_salary_structures_tenant_code").on(table.tenantId, table.code),
    index("ix_salary_structures_tenant_status").on(table.tenantId, table.status),
  ],
);

/** Salary components (T3): the per-structure list — kind ALLOWANCE/
 * DEDUCTION/EMPLOYER_CONTRIBUTION, calc FIXED/PERCENT_OF_BASIC/
 * PERCENT_OF_GROSS (one driver per the SQL calc shape CHECK; rate 7,4),
 * per-component gl_account_id (expense-side CoA mapping) + is_eos_base.
 * Editable only while the parent structure is unused (BR-052). */
export const salaryComponents = pgTable(
  "salary_components",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    structureId: uuid("structure_id").notNull(),
    key: text("key").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    kind: text("kind").notNull(),
    calc: text("calc").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }),
    rate: numeric("rate", { precision: 7, scale: 4 }),
    glAccountId: uuid("gl_account_id").notNull(),
    isEosBase: boolean("is_eos_base").notNull().default(false),
    seq: integer("seq").notNull().default(1),
  },
  (table) => [
    uniqueIndex("uq_salary_components_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_salary_components_structure_key").on(
      table.tenantId,
      table.structureId,
      table.key,
    ),
    index("ix_salary_components_tenant_structure").on(table.tenantId, table.structureId),
  ],
);

/** Employees (T2): the PII-restricted employee financial file. national_id
 * + bank fields are C-PII (DATA_PROTECTION §1): masked in API responses,
 * audit-on-read, never in logs, never in non-payroll exports. Status
 * ACTIVE/SUSPENDED/TERMINATED (termination_date ⇔ TERMINATED); the
 * salary_structure/branch/cost_center/project ids are the run-calculation
 * dimensions. Status-lifecycled — no delete (TERMINATED rows are the
 * EOS/audit history). */
export const employees = pgTable(
  "employees",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    nationalId: text("national_id"),
    hireDate: date("hire_date").notNull(),
    terminationDate: date("termination_date"),
    terminationReason: text("termination_reason"),
    contractType: text("contract_type").notNull(),
    basicSalary: numeric("basic_salary", { precision: 19, scale: 4 }).notNull(),
    salaryStructureId: uuid("salary_structure_id"),
    branchId: uuid("branch_id"),
    costCenterId: uuid("cost_center_id"),
    projectId: uuid("project_id"),
    bankName: text("bank_name"),
    bankIban: text("bank_iban"),
    bankAccount: text("bank_account"),
    eosSettledAmount: numeric("eos_settled_amount", { precision: 19, scale: 4 }),
    eosSettlementJournalEntryId: uuid("eos_settlement_journal_entry_id"),
    eosSettledAt: timestamp("eos_settled_at", { withTimezone: true, mode: "string" }),
    status: text("status").notNull().default("ACTIVE"),
    note: text("note"),
    noteAr: text("note_ar"),
    // PHASE-045 (T-09, migration 0085): the employee ↔ user identity
    // bridge (HR-13) — the one-to-one link guarded by the partial UNIQUE
    // below (one user maps to at most ONE employee per tenant); ON
    // DELETE SET NULL (deactivating a user unlinks, never destroys the
    // HR record); employees without a user stay valid (field workforce).
    userId: uuid("user_id"),
    // PHASE-046 (D-02, migration 0089 — the owner-approved addition):
    // ISO-3166 alpha-2 — the GOSI citizen split's resolution axis. NULL
    // is FAIL-CLOSED (no statutory lines + the explicit
    // unpricedNationality run warning — never a guessed rate, BR-055);
    // registered in the PII inventory (DATA_PROTECTION §3).
    nationality: char("nationality", { length: 2 }),
    // PHASE-046 (D-03): per-employee PIT exemption overrides
    // {personalAllowance?, dependents?, other?} — absent keys fall back
    // to the bracket set's defaults, never fabricated values.
    pitExemptions: jsonb("pit_exemptions"),
    // PHASE-047 (D-01, migration 0097 — the plan-approved documented
    // extension): the org-structure slot — nullable, ON DELETE SET NULL
    // (an employee without a position stays valid, the userId bridge's
    // precedent). Payroll NEVER writes this column (the frozen substrate
    // law — the 029/046 run machinery is frozen substrate).
    positionId: uuid("position_id"),
    // PHASE-047 (D-02 + amendment A-1, migration 0097 — the owner-approved
    // addition, 2026-11-18): the probation end date — nullable, FAIL-OPEN
    // (NULL = not tracked; the hr.probation-end sweep skips NULLs, no
    // alert ever fabricated — the alert-input mirror of nationality's
    // fail-closed pricing law); registered in the PII inventory
    // (DATA_PROTECTION §3) in the same increment.
    probationEnd: date("probation_end"),
  },
  (table) => [
    uniqueIndex("uq_employees_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_employees_tenant_code").on(table.tenantId, table.code),
    index("ix_employees_tenant_status").on(table.tenantId, table.status),
    index("ix_employees_tenant_structure").on(table.tenantId, table.salaryStructureId),
    uniqueIndex("uq_employees_tenant_user")
      .on(table.tenantId, table.userId)
      .where(sql`${table.userId} IS NOT NULL`),
    index("ix_employees_tenant_user")
      .on(table.tenantId, table.userId)
      .where(sql`${table.userId} IS NOT NULL`),
  ],
);

/** Payroll runs (T4): the monthly register — DRAFT → PENDING_APPROVAL →
 * POSTED (SoD approval; the approved stamp lands while STILL
 * PENDING_APPROVAL). INV-025 is a row-level CHECK (net = gross −
 * deductions exactly); run_no is the official PR-{YYYY}-{SEQ:6} number
 * (INV-021); journal_entry_id ⇔ POSTED; reversal-only corrections
 * (reversal_journal_entry_id — POSTED stays POSTED, INV-003). One live
 * (non-DRAFT) run per period — the partial unique in the SQL. */
export const payrollRuns = pgTable(
  "payroll_runs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    runNo: text("run_no"),
    fiscalPeriodId: uuid("fiscal_period_id").notNull(),
    status: text("status").notNull(),
    grossTotal: numeric("gross_total", { precision: 19, scale: 4 }).notNull(),
    deductionsTotal: numeric("deductions_total", { precision: 19, scale: 4 }).notNull(),
    netTotal: numeric("net_total", { precision: 19, scale: 4 }).notNull(),
    paidNetTotal: numeric("paid_net_total", { precision: 19, scale: 4 }).notNull(),
    employerContributionsTotal: numeric("employer_contributions_total", {
      precision: 19,
      scale: 4,
    }).notNull(),
    eosAccrualTotal: numeric("eos_accrual_total", { precision: 19, scale: 4 }).notNull(),
    journalEntryId: uuid("journal_entry_id"),
    entryNo: text("entry_no"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    submittedBy: uuid("submitted_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedBy: uuid("posted_by"),
    reversalJournalEntryId: uuid("reversal_journal_entry_id"),
    reversedAt: timestamp("reversed_at", { withTimezone: true, mode: "string" }),
    reversedBy: uuid("reversed_by"),
    // PHASE-046 (D-05, migration 0091): the statutory/variable BREAKDOWN
    // totals — additive columns, never parallel totals (the INV-025 fold
    // extends by construction; the CHECKs are not widened).
    statutoryEmployeeTotal: numeric("statutory_employee_total", {
      precision: 19,
      scale: 4,
    }).notNull(),
    statutoryEmployerTotal: numeric("statutory_employer_total", {
      precision: 19,
      scale: 4,
    }).notNull(),
    pitTotal: numeric("pit_total", { precision: 19, scale: 4 }).notNull(),
    variableOvertimeTotal: numeric("variable_overtime_total", {
      precision: 19,
      scale: 4,
    }).notNull(),
    variableAbsenceTotal: numeric("variable_absence_total", {
      precision: 19,
      scale: 4,
    }).notNull(),
    variableLateTotal: numeric("variable_late_total", {
      precision: 19,
      scale: 4,
    }).notNull(),
    statutorySummary: jsonb("statutory_summary"),
    eosbTrueupTotal: numeric("eosb_trueup_total", { precision: 19, scale: 4 }).notNull(),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_payroll_runs_id_tenant").on(table.id, table.tenantId),
    index("ix_payroll_runs_tenant_period_status").on(
      table.tenantId,
      table.fiscalPeriodId,
      table.status,
    ),
  ],
);

/** Payroll run lines 🔒 (T4): per-employee frozen pay lines — append-only
 * (INV-003; UPDATE grant-denied, DELETE policy-owned by the
 * erp.payroll_run_lines_guard trigger: DRAFT recalc resets + purge only).
 * component_snapshot jsonb freezes the calculation basis (BR-052); the
 * totals carry the INV-025 row-level law; dimensions stamp the G-29
 * expense lines. */
export const payrollRunLines = pgTable(
  "payroll_run_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    runId: uuid("run_id").notNull(),
    employeeId: uuid("employee_id").notNull(),
    componentSnapshot: jsonb("component_snapshot").notNull(),
    grossAmount: numeric("gross_amount", { precision: 19, scale: 4 }).notNull(),
    deductionsAmount: numeric("deductions_amount", { precision: 19, scale: 4 }).notNull(),
    netAmount: numeric("net_amount", { precision: 19, scale: 4 }).notNull(),
    employerContributions: numeric("employer_contributions", {
      precision: 19,
      scale: 4,
    }).notNull(),
    eosAccrual: numeric("eos_accrual", { precision: 19, scale: 4 }).notNull(),
    costCenterId: uuid("cost_center_id"),
    projectId: uuid("project_id"),
    branchId: uuid("branch_id"),
    // PHASE-046 (D-05, migration 0091): the statutory + variable BREAKDOWN
    // columns — additive, DEFAULT 0 / NULL jsonb; the INV-025 fold extends
    // by construction (deductions += employee share + PIT + the gated
    // variable deductions; employer-side += the employer share + variable
    // overtime); the CHECKs are not widened (breakdowns, never parallel
    // totals). Missing rate facts surface as explicit run warnings.
    statutoryEmployeeShare: numeric("statutory_employee_share", {
      precision: 19,
      scale: 4,
    }).notNull(),
    statutoryEmployerShare: numeric("statutory_employer_share", {
      precision: 19,
      scale: 4,
    }).notNull(),
    pitWithheld: numeric("pit_withheld", { precision: 19, scale: 4 }).notNull(),
    variableOvertimeAmount: numeric("variable_overtime_amount", {
      precision: 19,
      scale: 4,
    }).notNull(),
    variableAbsenceAmount: numeric("variable_absence_amount", {
      precision: 19,
      scale: 4,
    }).notNull(),
    variableLateAmount: numeric("variable_late_amount", {
      precision: 19,
      scale: 4,
    }).notNull(),
    statutoryBreakdown: jsonb("statutory_breakdown"),
    variableBreakdown: jsonb("variable_breakdown"),
  },
  (table) => [
    uniqueIndex("uq_payroll_run_lines_id_tenant").on(table.id, table.tenantId),
    index("ix_payroll_run_lines_tenant_run").on(table.tenantId, table.runId),
    index("ix_payroll_run_lines_tenant_employee").on(table.tenantId, table.employeeId),
  ],
);

/** Employee loans (T8): disbursement posts DR <tenant-mapped loan control
 * account> · CR CASH (source employee_loan/disburse — the control account
 * via the payroll.loans.control_account_id policy key, NOT a canonical
 * purpose) + the treasury cash movement (INV-019). Status ACTIVE/CLOSED/
 * WRITE_OFF (write-off requires reason + audit); BR-054 caps the per-
 * period deduction at payroll.loans.max_deduction_percent of net. */
export const employeeLoans = pgTable(
  "employee_loans",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    employeeId: uuid("employee_id").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    installmentsCount: integer("installments_count").notNull(),
    startPeriodId: uuid("start_period_id").notNull(),
    status: text("status").notNull(),
    cashAccountId: uuid("cash_account_id"),
    disbursementJournalEntryId: uuid("disbursement_journal_entry_id"),
    disbursedAt: timestamp("disbursed_at", { withTimezone: true, mode: "string" }),
    disbursedBy: uuid("disbursed_by"),
    writeOffReason: text("write_off_reason"),
    writeOffAt: timestamp("write_off_at", { withTimezone: true, mode: "string" }),
    writeOffBy: uuid("write_off_by"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_employee_loans_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_employee_loans_tenant_code").on(table.tenantId, table.code),
    index("ix_employee_loans_tenant_employee_status").on(
      table.tenantId,
      table.employeeId,
      table.status,
    ),
  ],
);

/** Employee loan lines (T8): the per-period deduction schedule — immutable
 * after disbursement; PENDING → DEDUCTED (stamps the deducting run) /
 * WAIVED (reason required, sticky). */
export const employeeLoanLines = pgTable(
  "employee_loan_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    loanId: uuid("loan_id").notNull(),
    fiscalPeriodId: uuid("fiscal_period_id").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    status: text("status").notNull(),
    payrollRunId: uuid("payroll_run_id"),
    waivedReason: text("waived_reason"),
    waivedAt: timestamp("waived_at", { withTimezone: true, mode: "string" }),
    waivedBy: uuid("waived_by"),
  },
  (table) => [
    uniqueIndex("uq_employee_loan_lines_id_tenant").on(table.id, table.tenantId),
    index("ix_employee_loan_lines_tenant_period_status").on(
      table.tenantId,
      table.fiscalPeriodId,
      table.status,
    ),
    index("ix_employee_loan_lines_tenant_loan").on(table.tenantId, table.loanId),
  ],
);

/** PHASE-036 T2 (FD-20): tenant-managed picklist value lists — the
 * registry row; options live in customPicklistOptions. ACTIVE/ARCHIVED
 * (archive-not-delete); key is the tenant-scoped natural key (BR-058
 * syntax). */
export const customPicklists = pgTable(
  "custom_picklists",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    key: text("key").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull(),
    status: text("status").notNull(),
  },
  (table) => [
    uniqueIndex("uq_custom_picklists_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_custom_picklists_tenant_key").on(table.tenantId, table.key),
    index("ix_custom_picklists_tenant_status").on(table.tenantId, table.status),
  ],
);

/** PHASE-036 T2 (FD-20): the picklist options — AR/EN labels + tenant
 * ordering; ACTIVE/ARCHIVED. Archived options are rejected for NEW values
 * while historical ones keep rendering their labels (BR-057 history). */
export const customPicklistOptions = pgTable(
  "custom_picklist_options",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    picklistId: uuid("picklist_id").notNull(),
    label: text("label").notNull(),
    labelAr: text("label_ar").notNull(),
    sortOrder: integer("sort_order").notNull(),
    status: text("status").notNull(),
  },
  (table) => [
    uniqueIndex("uq_custom_picklist_options_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_custom_picklist_options_tenant_list_order").on(
      table.tenantId,
      table.picklistId,
      table.sortOrder,
    ),
    index("ix_custom_picklist_options_tenant_list_status").on(
      table.tenantId,
      table.picklistId,
      table.status,
    ),
  ],
);

/** PHASE-036 T2 (FD-18): the tenant-owned custom-field registry —
 * entity_type from the CODE-OWNEN entity registry (ADR-0019: no DB CHECK
 * pins the entity list; later phases register entities additively), key
 * per the BR-058 namespace discipline, seven typed data_types, config
 * jsonb (REFERENCE target / picklist binding / precision), the validation
 * rule set, ACTIVE/ARCHIVED (archive preserves values). */
export const customFieldDefinitions = pgTable(
  "custom_field_definitions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    entityType: text("entity_type").notNull(),
    key: text("key").notNull(),
    label: text("label").notNull(),
    labelAr: text("label_ar").notNull(),
    dataType: text("data_type").notNull(),
    config: jsonb("config").notNull(),
    required: boolean("required").notNull(),
    validationRegex: text("validation_regex"),
    minValue: numeric("min_value", { precision: 19, scale: 6 }),
    maxValue: numeric("max_value", { precision: 19, scale: 6 }),
    minLength: integer("min_length"),
    maxLength: integer("max_length"),
    status: text("status").notNull(),
  },
  (table) => [
    uniqueIndex("uq_custom_field_definitions_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_custom_field_definitions_tenant_entity_key").on(
      table.tenantId,
      table.entityType,
      table.key,
    ),
    index("ix_custom_field_definitions_tenant_entity_status").on(
      table.tenantId,
      table.entityType,
      table.status,
    ),
  ],
);

/** PHASE-036 T2 (FD-18, ADR-0019): the TYPED value store — one row per
 * (entity, field); exactly one typed column non-null (the num_nonnulls
 * law); polymorphic (entityType, entityId) validated by the code-owned
 * registry (no DB FK by design; the orphan-sweep job reconciles). */
export const customFieldValues = pgTable(
  "custom_field_values",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    fieldId: uuid("field_id").notNull(),
    valueText: text("value_text"),
    valueNumber: numeric("value_number", { precision: 19, scale: 6 }),
    valueDate: date("value_date"),
    valueBoolean: boolean("value_boolean"),
    valueJson: jsonb("value_json"),
  },
  (table) => [
    uniqueIndex("uq_custom_field_values_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_custom_field_values_tenant_entity_field").on(
      table.tenantId,
      table.entityType,
      table.entityId,
      table.fieldId,
    ),
    index("ix_custom_field_values_tenant_entity_ids").on(
      table.tenantId,
      table.entityType,
      table.entityId,
    ),
    index("ix_custom_field_values_tenant_field").on(table.tenantId, table.fieldId),
  ],
);

/** PHASE-036 T2 (FD-19/UX-12): the per-entity form-layout designer store —
 * sections jsonb (ordered native+custom field groups), roleKey NULL = the
 * entity's DEFAULT layout (two partial uniques, the BR-050 precedent);
 * BR-059 mandatory-native protection is service-guarded. */
export const formLayouts = pgTable(
  "form_layouts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    entityType: text("entity_type").notNull(),
    roleKey: text("role_key"),
    name: text("name").notNull(),
    sections: jsonb("sections").notNull(),
    status: text("status").notNull(),
  },
  (table) => [
    uniqueIndex("uq_form_layouts_id_tenant").on(table.id, table.tenantId),
    index("ix_form_layouts_tenant_entity").on(table.tenantId, table.entityType),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-038 (migrations 0051–0054 · CR-08): procurement sourcing &
// supplier collaboration — the negotiation loop in front of the purchase
// order (H-11/P-01..P-15). Thirteen RLS'd tenant tables across the
// four-migration split; column mirrors of the hand-written SQL per the
// sync rule (schema.ts mirrors each migration; RLS/roles stay SQL-owned).
// ---------------------------------------------------------------------------

/** PHASE-038 (0051): the RFQ sourcing round — open/invited competition
 * (H-11/P-01); lifecycle DRAFT→ISSUED→QUOTED→AWARDED→CLOSED with DB-level
 * stamp shapes; portal_invites carries sha256-hashed scoped supplier
 * tokens (P-05). NO deletes (sourcing history). */
export const rfqs = pgTable(
  "rfqs",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    branchId: uuid("branch_id").notNull(),
    rfqNo: text("rfq_no"),
    title: text("title").notNull(),
    titleAr: text("title_ar"),
    mode: text("mode").notNull().default("INVITED"),
    status: text("status").notNull().default("DRAFT"),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    dueAt: timestamp("due_at", { withTimezone: true, mode: "string" }),
    invitedSuppliers: jsonb("invited_suppliers").notNull().default(sql`'[]'::jsonb`),
    portalInvites: jsonb("portal_invites").notNull().default(sql`'[]'::jsonb`),
    issuedAt: timestamp("issued_at", { withTimezone: true, mode: "string" }),
    issuedBy: uuid("issued_by"),
    quotedAt: timestamp("quoted_at", { withTimezone: true, mode: "string" }),
    awardedAt: timestamp("awarded_at", { withTimezone: true, mode: "string" }),
    awardedBy: uuid("awarded_by"),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    closedBy: uuid("closed_by"),
    cancelReason: text("cancel_reason"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_rfqs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_rfqs_tenant_no")
      .on(table.tenantId, table.rfqNo)
      .where(sql`${table.rfqNo} IS NOT NULL`),
    index("ix_rfqs_tenant_status").on(table.tenantId, table.status, table.dueAt),
    index("ix_rfqs_tenant_branch").on(table.tenantId, table.branchId),
  ],
);

/** PHASE-038 (0051): the RFQ requested items — replace-on-DRAFT-edit
 * (DELETE granted). */
export const rfqLines = pgTable(
  "rfq_lines",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    rfqId: uuid("rfq_id").notNull(),
    lineNo: integer("line_no").notNull(),
    itemId: uuid("item_id").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    targetPrice: numeric("target_price", { precision: 19, scale: 4 }),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_rfq_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_rfq_lines_tenant_rfq_line").on(table.tenantId, table.rfqId, table.lineNo),
  ],
);

/** PHASE-038 (0051): the supplier quote header — ONE per supplier per RFQ;
 * portal or back-office entry (P-02); re-submission while the round is
 * open replaces the lines. */
export const supplierQuotes = pgTable(
  "supplier_quotes",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    rfqId: uuid("rfq_id").notNull(),
    supplierId: uuid("supplier_id").notNull(),
    quoteRef: text("quote_ref"),
    status: text("status").notNull().default("SUBMITTED"),
    submittedVia: text("submitted_via").notNull().default("BACK_OFFICE"),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    leadTimeDays: integer("lead_time_days"),
    validUntil: date("valid_until"),
    paymentTerms: text("payment_terms"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    submittedBy: uuid("submitted_by"),
    portalContact: text("portal_contact"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_supplier_quotes_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_supplier_quotes_tenant_rfq_supplier").on(
      table.tenantId,
      table.rfqId,
      table.supplierId,
    ),
    index("ix_supplier_quotes_tenant_rfq").on(table.tenantId, table.rfqId, table.status),
    index("ix_supplier_quotes_tenant_supplier").on(table.tenantId, table.supplierId, table.submittedAt),
  ],
);

/** PHASE-038 (0051): the offered line prices/lead times — replaced
 * wholesale on re-submission (DELETE granted). */
export const supplierQuotesLines = pgTable(
  "supplier_quotes_lines",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    quoteId: uuid("quote_id").notNull(),
    rfqLineId: uuid("rfq_line_id").notNull(),
    lineNo: integer("line_no").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    unitPrice: numeric("unit_price", { precision: 19, scale: 4 }).notNull(),
    leadTimeDays: integer("lead_time_days"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_supplier_quotes_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_supplier_quotes_lines_tenant_quote_line").on(
      table.tenantId,
      table.quoteId,
      table.lineNo,
    ),
    index("ix_supplier_quotes_lines_tenant_quote").on(table.tenantId, table.quoteId, table.lineNo),
  ],
);

/** PHASE-038 (0051): the frozen comparison snapshot + the award decision
 * (P-02/P-08) — evidence written once, never recomputed; generated_docs
 * traces the award to its POs/releases; ONE live comparison per RFQ
 * (BR-063's DB floor). */
export const quoteComparisons = pgTable(
  "quote_comparisons",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    rfqId: uuid("rfq_id").notNull(),
    snapshot: jsonb("snapshot").notNull(),
    status: text("status").notNull().default("PREPARED"),
    award: jsonb("award"),
    awardedBy: uuid("awarded_by"),
    awardedAt: timestamp("awarded_at", { withTimezone: true, mode: "string" }),
    awardNote: text("award_note"),
    awardNoteAr: text("award_note_ar"),
    generatedDocs: jsonb("generated_docs"),
  },
  (table) => [
    uniqueIndex("uq_quote_comparisons_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_quote_comparisons_tenant_rfq_live").on(table.tenantId, table.rfqId),
    index("ix_quote_comparisons_tenant_rfq").on(table.tenantId, table.rfqId),
  ],
);

/** PHASE-038 (0052): the standing supplier agreement (P-03) — validity
 * window, min/max commitment, price-locked lines, the transactional
 * released_amount accumulator; contract_id links P-06 contract
 * purchasing. */
export const blanketOrders = pgTable(
  "blanket_orders",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    branchId: uuid("branch_id").notNull(),
    blanketNo: text("blanket_no").notNull(),
    supplierId: uuid("supplier_id").notNull(),
    contractId: uuid("contract_id"),
    title: text("title").notNull(),
    titleAr: text("title_ar"),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    status: text("status").notNull().default("ACTIVE"),
    validFrom: date("valid_from").notNull(),
    validTo: date("valid_to").notNull(),
    minCommitment: numeric("min_commitment", { precision: 19, scale: 4 }).notNull().default("0"),
    maxCommitment: numeric("max_commitment", { precision: 19, scale: 4 }).notNull(),
    releasedAmount: numeric("released_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    priceLock: jsonb("price_lock").notNull().default(sql`'[]'::jsonb`),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    closedBy: uuid("closed_by"),
    cancelReason: text("cancel_reason"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_blanket_orders_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_blanket_orders_tenant_no").on(table.tenantId, table.blanketNo),
    index("ix_blanket_orders_tenant_status").on(table.tenantId, table.status, table.validTo),
    index("ix_blanket_orders_tenant_supplier").on(table.tenantId, table.supplierId),
  ],
);

/** PHASE-038 (0052): the append-only release ledger — each release
 * decrements the blanket's remaining commitment and carries its generated
 * purchase order; NO DELETE. */
export const blanketReleases = pgTable(
  "blanket_releases",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    blanketId: uuid("blanket_id").notNull(),
    releaseNo: text("release_no").notNull(),
    releaseDate: date("release_date").notNull(),
    lines: jsonb("lines").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    purchaseOrderId: uuid("purchase_order_id").notNull(),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_blanket_releases_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_blanket_releases_tenant_no").on(table.tenantId, table.releaseNo),
    index("ix_blanket_releases_tenant_blanket").on(table.tenantId, table.blanketId, table.releaseDate),
  ],
);

/** PHASE-038 (0053): the supplier scorecard (P-04) — delivery/quality/
 * price scores computed from live documents over the rolling window; one
 * row per supplier, recompute overwrites. */
export const supplierRatings = pgTable(
  "supplier_ratings",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    supplierId: uuid("supplier_id").notNull(),
    windowStart: date("window_start").notNull(),
    windowEnd: date("window_end").notNull(),
    deliveryScore: numeric("delivery_score", { precision: 5, scale: 2 }).notNull(),
    qualityScore: numeric("quality_score", { precision: 5, scale: 2 }).notNull(),
    priceScore: numeric("price_score", { precision: 5, scale: 2 }).notNull(),
    overallScore: numeric("overall_score", { precision: 5, scale: 2 }).notNull(),
    sampleSize: integer("sample_size").notNull().default(0),
    detail: jsonb("detail").notNull().default(sql`'{}'::jsonb`),
    computedBy: uuid("computed_by"),
    computedAt: timestamp("computed_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_supplier_ratings_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_supplier_ratings_tenant_supplier").on(table.tenantId, table.supplierId),
    index("ix_supplier_ratings_tenant_window").on(table.tenantId, table.windowEnd),
  ],
);

/** PHASE-038 (0053): the approved-vendor-per-item list — gates vendor
 * suggestions per the approved_vendor_list.mode policy (OFF|FLAG|BLOCK);
 * SUSPENDED vendors keep history but stop suggesting. */
export const approvedSupplierItems = pgTable(
  "approved_supplier_items",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    tenantId: uuid("tenant_id").notNull(),
    supplierId: uuid("supplier_id").notNull(),
    itemId: uuid("item_id").notNull(),
    status: text("status").notNull().default("APPROVED"),
    approvedBy: uuid("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    expiresAt: date("expires_at"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_approved_supplier_items_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_approved_supplier_items_tenant_supplier_item").on(
      table.tenantId,
      table.supplierId,
      table.itemId,
    ),
    index("ix_approved_supplier_items_tenant_item").on(table.tenantId, table.itemId, table.status),
  ],
);

/** PHASE-038 (0053): supplier advance disbursement tracking (P-12/G-33) —
 * DRAFT→APPROVED (SoD)→DISBURSED→CLOSED; the control account is
 * tenant-mapped by setting, fail-closed when unmapped. */
export const supplierAdvances = pgTable(
  "supplier_advances",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    supplierId: uuid("supplier_id").notNull(),
    advanceNo: text("advance_no"),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    status: text("status").notNull().default("DRAFT"),
    appliedAmount: numeric("applied_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    approvedBy: uuid("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    cashAccountId: uuid("cash_account_id"),
    entryDate: date("entry_date"),
    postedJournalId: uuid("posted_journal_id"),
    entryNo: text("entry_no"),
    disbursedAt: timestamp("disbursed_at", { withTimezone: true, mode: "string" }),
    disbursedBy: uuid("disbursed_by"),
    cancelReason: text("cancel_reason"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_supplier_advances_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_supplier_advances_tenant_no")
      .on(table.tenantId, table.advanceNo)
      .where(sql`${table.advanceNo} IS NOT NULL`),
    index("ix_supplier_advances_tenant_supplier").on(table.tenantId, table.supplierId, table.status),
    index("ix_supplier_advances_tenant_status").on(table.tenantId, table.status),
  ],
);

/** PHASE-038 (0053): per-supplier early-payment discount terms (P-13) —
 * capture posts G-34 only while the terms are ACTIVE + approved (SoD) and
 * the payment lands inside the window. */
export const earlyPaymentDiscountTerms = pgTable(
  "early_payment_discount_terms",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    supplierId: uuid("supplier_id").notNull(),
    discountPct: numeric("discount_pct", { precision: 5, scale: 2 }).notNull(),
    discountDays: integer("discount_days").notNull(),
    minInvoiceAmount: numeric("min_invoice_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    status: text("status").notNull().default("ACTIVE"),
    approvedBy: uuid("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_early_payment_discount_terms_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_early_payment_discount_terms_tenant_supplier").on(
      table.tenantId,
      table.supplierId,
    ),
    index("ix_early_payment_discount_terms_tenant_supplier").on(
      table.tenantId,
      table.supplierId,
      table.status,
    ),
  ],
);

/** PHASE-038 (0054): the capital purchase request (P-10/P-15) — workflow
 * with SoD creator ≠ approver and the PHASE-028 budget control guard at
 * submit (ADVISORY default / ENFORCE_DRAFT per policy; the evaluation
 * snapshot persists as budget_evaluation). */
export const capexRequests = pgTable(
  "capex_requests",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    branchId: uuid("branch_id").notNull(),
    requestNo: text("request_no"),
    title: text("title").notNull(),
    titleAr: text("title_ar"),
    description: text("description"),
    accountId: uuid("account_id").notNull(),
    costCenterId: uuid("cost_center_id"),
    projectId: uuid("project_id"),
    estimatedAmount: numeric("estimated_amount", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    neededBy: date("needed_by"),
    status: text("status").notNull().default("DRAFT"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    submittedBy: uuid("submitted_by"),
    approvedBy: uuid("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    rejectionReason: text("rejection_reason"),
    cancelReason: text("cancel_reason"),
    convertedOrderId: uuid("converted_order_id"),
    budgetEvaluation: jsonb("budget_evaluation"),
  },
  (table) => [
    uniqueIndex("uq_capex_requests_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_capex_requests_tenant_no")
      .on(table.tenantId, table.requestNo)
      .where(sql`${table.requestNo} IS NOT NULL`),
    index("ix_capex_requests_tenant_status").on(table.tenantId, table.status, table.createdAt),
    index("ix_capex_requests_tenant_account").on(table.tenantId, table.accountId),
  ],
);

/** PHASE-038 (0054): public-tender intake records (P-14/DF-52/53) —
 * intake records ONLY, no bidding-platform claims (the honesty
 * discipline). */
export const tenderIntakes = pgTable(
  "tender_intakes",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    intakeNo: text("intake_no").notNull(),
    title: text("title").notNull(),
    titleAr: text("title_ar"),
    announcingAuthority: text("announcing_authority").notNull(),
    tenderRefNo: text("tender_ref_no"),
    publishedAt: date("published_at"),
    submissionDeadline: timestamp("submission_deadline", { withTimezone: true, mode: "string" }),
    estimatedValue: numeric("estimated_value", { precision: 19, scale: 4 }),
    currencyCode: varchar("currency_code", { length: 3 }),
    ourDecision: text("our_decision").notNull().default("PENDING"),
    decidedAt: timestamp("decided_at", { withTimezone: true, mode: "string" }),
    decisionNote: text("decision_note"),
    govRegistrationNo: text("gov_registration_no"),
    govRegistrationExpiry: date("gov_registration_expiry"),
    classificationCode: text("classification_code"),
    sourceUrl: text("source_url"),
    status: text("status").notNull().default("OPEN"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_tender_intakes_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_tender_intakes_tenant_no").on(table.tenantId, table.intakeNo),
    index("ix_tender_intakes_tenant_status").on(table.tenantId, table.status, table.submissionDeadline),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-039 (Blueprint v3.0 · CR-09; extended by v3.1/CR-46 and
// v3.2/CR-50): Returns & Collections — the RMA workflow (customer +
// supplier), managed warranties, the dunning engine, late fees,
// collection agencies and partner credit risk. Migrations 0055–0059.
// ---------------------------------------------------------------------------

/** PHASE-039 (0055): customer RMA workflow (H-12/S-14) — REQUESTED →
 * APPROVED (SoD) → RECEIVED → INSPECTED → RESTOCKED/SCRAPPED/REFUNDED;
 * completion auto-generates the credit note through the posting engine
 * (G-35/G-36/G-37, BR-064 exactly-once). */
export const returnAuthorizations = pgTable(
  "return_authorizations",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    branchId: uuid("branch_id").notNull(),
    rmaNo: text("rma_no"),
    partnerId: uuid("partner_id").notNull(),
    invoiceId: uuid("invoice_id").notNull(),
    reasonCode: text("reason_code").notNull(),
    reason: text("reason"),
    reasonAr: text("reason_ar"),
    status: text("status").notNull().default("REQUESTED"),
    disposition: text("disposition"),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    totalNet: numeric("total_net", { precision: 19, scale: 4 }).notNull().default("0"),
    totalTax: numeric("total_tax", { precision: 19, scale: 4 }).notNull().default("0"),
    totalGross: numeric("total_gross", { precision: 19, scale: 4 }).notNull().default("0"),
    requestedAt: timestamp("requested_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    receivedAt: timestamp("received_at", { withTimezone: true, mode: "string" }),
    receivedBy: uuid("received_by"),
    inspectedAt: timestamp("inspected_at", { withTimezone: true, mode: "string" }),
    inspectedBy: uuid("inspected_by"),
    inspectionNote: text("inspection_note"),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    completedBy: uuid("completed_by"),
    creditNoteId: uuid("credit_note_id"),
    postedJournalId: uuid("posted_journal_id"),
    entryNo: text("entry_no"),
    refundCashAccountId: uuid("refund_cash_account_id"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    cancelReason: text("cancel_reason"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_return_authorizations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_return_authorizations_tenant_no")
      .on(table.tenantId, table.rmaNo)
      .where(sql`${table.rmaNo} IS NOT NULL`),
    index("ix_return_authorizations_tenant_status").on(table.tenantId, table.status),
    index("ix_return_authorizations_tenant_partner").on(table.tenantId, table.partnerId, table.status),
    index("ix_return_authorizations_tenant_invoice").on(table.tenantId, table.invoiceId),
  ],
);

/** PHASE-039 (0055): RMA lines — invoice-line referenced, qty bounded by
 * invoiced − credited − open-RMA (the service fold). Replace-on-edit. */
export const returnAuthorizationLines = pgTable(
  "return_authorization_lines",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    rmaId: uuid("rma_id").notNull(),
    lineNo: integer("line_no").notNull(),
    invoiceLineId: uuid("invoice_line_id").notNull(),
    itemId: uuid("item_id"),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    unitPrice: numeric("unit_price", { precision: 19, scale: 4 }).notNull().default("0"),
    discountAmount: numeric("discount_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    taxCodeId: uuid("tax_code_id"),
    netAmount: numeric("net_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    taxAmount: numeric("tax_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_return_authorization_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_return_authorization_lines_rma_line").on(table.rmaId, table.tenantId, table.lineNo),
    index("ix_return_authorization_lines_tenant_rma").on(table.tenantId, table.rmaId),
    index("ix_return_authorization_lines_tenant_invoice_line").on(table.tenantId, table.invoiceLineId),
  ],
);

/** PHASE-039 (0055): managed warranties with structured terms (S-15) —
 * { durationMonths, coverage, basis, mileageLimitKm? } replacing the
 * free-text blob; the daily expiry sweep emits 30/7/0-day notifications. */
export const warrantyRegistrations = pgTable(
  "warranty_registrations",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    partnerId: uuid("partner_id").notNull(),
    itemId: uuid("item_id").notNull(),
    serialNo: text("serial_no"),
    invoiceId: uuid("invoice_id"),
    jobCardId: uuid("job_card_id"),
    terms: jsonb("terms").notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    status: text("status").notNull().default("ACTIVE"),
    lastNotifiedAt: timestamp("last_notified_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_warranty_registrations_id_tenant").on(table.id, table.tenantId),
    index("ix_warranty_registrations_tenant_status").on(table.tenantId, table.status),
    index("ix_warranty_registrations_tenant_partner").on(table.tenantId, table.partnerId),
    index("ix_warranty_registrations_tenant_expiry").on(table.tenantId, table.status, table.endDate),
  ],
);

/** PHASE-039 (0056): the dunning step ladder (H-13/S-16) — steps jsonb
 * [{stepNo, daysOverdue, channel, templateKey, escalate, referToAgency}]
 * + the late-fee rules ON the policy (L1-12; REQUIRES_VERIFICATION for
 * statutory caps). BR-065: the ladder is monotonic. */
export const dunningPolicies = pgTable(
  "dunning_policies",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    status: text("status").notNull().default("DRAFT"),
    partnerTierIds: jsonb("partner_tier_ids").notNull().default([]),
    isDefault: boolean("is_default").notNull().default(false),
    steps: jsonb("steps").notNull(),
    lateFeeMode: text("late_fee_mode").notNull().default("DISABLED"),
    lateFeeRatePct: numeric("late_fee_rate_pct", { precision: 5, scale: 2 }),
    lateFeeGraceDays: integer("late_fee_grace_days").notNull().default(0),
    lateFeeMaxAmount: numeric("late_fee_max_amount", { precision: 19, scale: 4 }),
    lateFeeSource: text("late_fee_source"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_dunning_policies_id_tenant").on(table.id, table.tenantId),
    index("ix_dunning_policies_tenant_status").on(table.tenantId, table.status),
  ],
);

/** PHASE-039 (0056): one letter per (invoice, step) — the BR-065 monotonic
 * evidence + the late-fee register (fee columns stamped by the charging
 * step; the waiver path records reason + approver). */
export const dunningLetters = pgTable(
  "dunning_letters",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    tenantId: uuid("tenant_id").notNull(),
    policyId: uuid("policy_id").notNull(),
    partnerId: uuid("partner_id").notNull(),
    invoiceId: uuid("invoice_id").notNull(),
    stepNo: integer("step_no").notNull(),
    daysOverdue: integer("days_overdue").notNull(),
    letterDate: date("letter_date").notNull(),
    channel: text("channel").notNull(),
    templateKey: text("template_key").notNull(),
    status: text("status").notNull().default("QUEUED"),
    sentAt: timestamp("sent_at", { withTimezone: true, mode: "string" }),
    emailTo: text("email_to"),
    subject: text("subject"),
    bodySnapshot: text("body_snapshot"),
    error: text("error"),
    feeAmount: numeric("fee_amount", { precision: 19, scale: 4 }),
    feeInvoiceId: uuid("fee_invoice_id"),
    feeWaivedAt: timestamp("fee_waived_at", { withTimezone: true, mode: "string" }),
    feeWaivedBy: uuid("fee_waived_by"),
    feeWaiverReason: text("fee_waiver_reason"),
  },
  (table) => [
    uniqueIndex("uq_dunning_letters_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_dunning_letters_invoice_step").on(table.tenantId, table.invoiceId, table.stepNo),
    index("ix_dunning_letters_tenant_invoice").on(table.tenantId, table.invoiceId),
    index("ix_dunning_letters_tenant_partner").on(table.tenantId, table.partnerId, table.letterDate),
    index("ix_dunning_letters_tenant_status").on(table.tenantId, table.status),
  ],
);

/** PHASE-039 (0056): logged collection actions with outcome codes —
 * calls, promises-to-pay, disputes, agency referrals. */
export const collectionActions = pgTable(
  "collection_actions",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    partnerId: uuid("partner_id").notNull(),
    invoiceId: uuid("invoice_id"),
    policyId: uuid("policy_id"),
    actionType: text("action_type").notNull(),
    actionDate: date("action_date").notNull(),
    outcome: text("outcome").notNull().default("PENDING"),
    promisedDate: date("promised_date"),
    followUpDate: date("follow_up_date"),
    amount: numeric("amount", { precision: 19, scale: 4 }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_collection_actions_id_tenant").on(table.id, table.tenantId),
    index("ix_collection_actions_tenant_partner").on(table.tenantId, table.partnerId, table.actionDate),
    index("ix_collection_actions_tenant_invoice").on(table.tenantId, table.invoiceId),
  ],
);

/** PHASE-039 (0058): the partner-linked collection-agency register (L1-11)
 * — commission terms + the hashed callback token (the 038 portal
 * pattern: sha256 at rest, unenumerable, revocable). */
export const collectionAgencies = pgTable(
  "collection_agencies",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    partnerId: uuid("partner_id").notNull(),
    contactName: text("contact_name"),
    email: text("email"),
    phone: text("phone"),
    commissionMode: text("commission_mode").notNull(),
    commissionPct: numeric("commission_pct", { precision: 5, scale: 2 }),
    flatFee: numeric("flat_fee", { precision: 19, scale: 4 }),
    status: text("status").notNull().default("ACTIVE"),
    portalTokenHash: text("portal_token_hash"),
    tokenIssuedAt: timestamp("token_issued_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_collection_agencies_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_collection_agencies_tenant_partner").on(table.tenantId, table.partnerId),
    index("ix_collection_agencies_tenant_status").on(table.tenantId, table.status),
  ],
);

/** PHASE-039 (0058): referral records (L1-11) — referred balance,
 * commission-terms snapshot, settlement ladder; the commission posts
 * through the engine (G-39, implementation-bound). */
export const collectionReferrals = pgTable(
  "collection_referrals",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    agencyId: uuid("agency_id").notNull(),
    partnerId: uuid("partner_id").notNull(),
    invoiceId: uuid("invoice_id"),
    actionId: uuid("action_id"),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    referralDate: date("referral_date").notNull(),
    referredAmount: numeric("referred_amount", { precision: 19, scale: 4 }).notNull(),
    commissionMode: text("commission_mode").notNull(),
    commissionPct: numeric("commission_pct", { precision: 5, scale: 2 }),
    flatFee: numeric("flat_fee", { precision: 19, scale: 4 }),
    status: text("status").notNull().default("REFERRED"),
    settledAmount: numeric("settled_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    settledAt: timestamp("settled_at", { withTimezone: true, mode: "string" }),
    commissionAmount: numeric("commission_amount", { precision: 19, scale: 4 }),
    commissionJournalId: uuid("commission_journal_id"),
    commissionEntryNo: text("commission_entry_no"),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_collection_referrals_id_tenant").on(table.id, table.tenantId),
    index("ix_collection_referrals_tenant_agency").on(table.tenantId, table.agencyId, table.status),
    index("ix_collection_referrals_tenant_partner").on(table.tenantId, table.partnerId, table.status),
    index("ix_collection_referrals_tenant_invoice").on(table.tenantId, table.invoiceId),
  ],
);

/** PHASE-039 (0059, v3.2/R-03): the supplier RMA mirror — REQUESTED →
 * APPROVED (SoD) → SHIPPED → CREDITED; completion auto-generates the AP
 * debit note through the posting engine (G-38). */
export const supplierReturnAuthorizations = pgTable(
  "supplier_return_authorizations",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by"),
    tenantId: uuid("tenant_id").notNull(),
    branchId: uuid("branch_id").notNull(),
    srmaNo: text("srma_no"),
    supplierId: uuid("supplier_id").notNull(),
    purchaseOrderId: uuid("purchase_order_id").notNull(),
    reasonCode: text("reason_code").notNull(),
    reason: text("reason"),
    reasonAr: text("reason_ar"),
    status: text("status").notNull().default("REQUESTED"),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    totalNet: numeric("total_net", { precision: 19, scale: 4 }).notNull().default("0"),
    totalTax: numeric("total_tax", { precision: 19, scale: 4 }).notNull().default("0"),
    totalGross: numeric("total_gross", { precision: 19, scale: 4 }).notNull().default("0"),
    requestedAt: timestamp("requested_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    shippedAt: timestamp("shipped_at", { withTimezone: true, mode: "string" }),
    shippedBy: uuid("shipped_by"),
    creditedAt: timestamp("credited_at", { withTimezone: true, mode: "string" }),
    creditedBy: uuid("credited_by"),
    debitNoteId: uuid("debit_note_id"),
    postedJournalId: uuid("posted_journal_id"),
    entryNo: text("entry_no"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    cancelReason: text("cancel_reason"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_supplier_return_authorizations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_supplier_return_authorizations_tenant_no")
      .on(table.tenantId, table.srmaNo)
      .where(sql`${table.srmaNo} IS NOT NULL`),
    index("ix_supplier_return_authorizations_tenant_status").on(table.tenantId, table.status),
    index("ix_supplier_return_authorizations_tenant_supplier").on(
      table.tenantId,
      table.supplierId,
      table.status,
    ),
    index("ix_supplier_return_authorizations_tenant_po").on(table.tenantId, table.purchaseOrderId),
  ],
);

/** PHASE-039 (0059, v3.2/R-03): supplier-RMA lines — PO-line referenced,
 * qty bounded by purchased − returned (the service fold). */
export const supplierReturnAuthorizationLines = pgTable(
  "supplier_return_authorization_lines",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    srmaId: uuid("srma_id").notNull(),
    lineNo: integer("line_no").notNull(),
    poLineId: uuid("po_line_id").notNull(),
    itemId: uuid("item_id"),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    unitCost: numeric("unit_cost", { precision: 19, scale: 4 }).notNull().default("0"),
    netAmount: numeric("net_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_supplier_return_authorization_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_supplier_return_authorization_lines_srma_line").on(
      table.srmaId,
      table.tenantId,
      table.lineNo,
    ),
    index("ix_supplier_return_authorization_lines_tenant_srma").on(table.tenantId, table.srmaId),
    index("ix_supplier_return_authorization_lines_tenant_po_line").on(
      table.tenantId,
      table.poLineId,
    ),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-044 (Blueprint v3.0 · CR-14, scope extended by v3.1/CR-46): the WMS
// & Inventory Intelligence cluster — migrations 0067…0071 (schema_version
// 71). The location tree (zones/aisles/racks/bins with barcodes + pick
// sequence + the DEFAULT bin per warehouse), bin_contents (INV-029's
// subject — Σ tenant-owned rows = item_stock per warehouse/item, same
// transaction), LPNs, the directed-ops family (putaway rules + the unified
// PICK/PUTAWAY task board + strategies + waves), cycle counts + ABC, the
// append-only serial_movements ledger, transfer pricing + transit
// exceptions + the alert jobs + warehouse kitting, and the returnable
// packaging register (L1-20). Numbering note: the phase doc planned
// ≈0073…0081 — PHASE-043 has not run (it requires this phase), so
// 0067…0071 are the honest slots (the 0064/0065 D-1 precedent).
// ---------------------------------------------------------------------------

/** WMS zones (H-07/I-01): the location-tree root under a warehouse. */
export const warehouseZones = pgTable(
  "warehouse_zones",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    warehouseId: uuid("warehouse_id").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    zoneType: text("zone_type").notNull().default("PICKING"),
    isDefault: boolean("is_default").notNull().default(false),
    note: text("note"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_warehouse_zones_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_warehouse_zones_tenant_wh_code").on(
      table.tenantId,
      table.warehouseId,
      table.code,
    ),
    uniqueIndex("uq_warehouse_zones_default_wh")
      .on(table.tenantId, table.warehouseId)
      .where(sql`${table.isDefault}`),
    index("ix_warehouse_zones_tenant_wh_type").on(
      table.tenantId,
      table.warehouseId,
      table.zoneType,
    ),
  ],
);

/** WMS aisles: zones contain aisles. */
export const warehouseAisles = pgTable(
  "warehouse_aisles",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    zoneId: uuid("zone_id").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_warehouse_aisles_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_warehouse_aisles_tenant_zone_code").on(
      table.tenantId,
      table.zoneId,
      table.code,
    ),
    index("ix_warehouse_aisles_tenant_zone").on(table.tenantId, table.zoneId),
  ],
);

/** WMS racks: aisles contain racks. */
export const warehouseRacks = pgTable(
  "warehouse_racks",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    aisleId: uuid("aisle_id").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_warehouse_racks_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_warehouse_racks_tenant_aisle_code").on(
      table.tenantId,
      table.aisleId,
      table.code,
    ),
    index("ix_warehouse_racks_tenant_aisle").on(table.tenantId, table.aisleId),
  ],
);

/** WMS bins (I-01/I-02, DF-12): the leaf — barcode (the scan target,
 * PP-11/DF-17), pick_sequence (NEAREST routing), capacity, the mixed-batch
 * rule, and the one-DEFAULT-per-warehouse floor (BR-073's backfill anchor). */
export const warehouseBins = pgTable(
  "warehouse_bins",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    warehouseId: uuid("warehouse_id").notNull(),
    rackId: uuid("rack_id").notNull(),
    code: text("code").notNull(),
    barcode: text("barcode").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    pickSequence: integer("pick_sequence"),
    capacity: numeric("capacity", { precision: 19, scale: 6 }),
    allowMixedBatches: boolean("allow_mixed_batches").notNull().default(true),
    isDefault: boolean("is_default").notNull().default(false),
    note: text("note"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_warehouse_bins_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_warehouse_bins_tenant_wh_code").on(
      table.tenantId,
      table.warehouseId,
      table.code,
    ),
    uniqueIndex("uq_warehouse_bins_tenant_barcode").on(table.tenantId, table.barcode),
    uniqueIndex("uq_warehouse_bins_default_wh")
      .on(table.tenantId, table.warehouseId)
      .where(sql`${table.isDefault}`),
    index("ix_warehouse_bins_tenant_wh_seq").on(
      table.tenantId,
      table.warehouseId,
      table.pickSequence,
    ),
    index("ix_warehouse_bins_tenant_rack").on(table.tenantId, table.rackId),
  ],
);

/** LPNs (I-05): license plates / pallets — the movable grouping over
 * bin_contents rows; CLOSED carries its timestamp (the evidence floor). */
export const lpns = pgTable(
  "lpns",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    lpnCode: text("lpn_code").notNull(),
    status: text("status").notNull().default("ACTIVE"),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_lpns_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_lpns_tenant_code").on(table.tenantId, table.lpnCode),
    index("ix_lpns_tenant_status").on(table.tenantId, table.status),
  ],
);

/** bin_contents (I-01/I-19/I-24, INV-029): the per-bin position — one row
 * per (bin, item, batch, serial, LPN, owner, status) slot (NULLS NOT
 * DISTINCT); item_stock stays the valuation authority; consignment rows
 * (owner_partner_id set) are the EXCLUDED set — never in item_stock,
 * valuation, or ATP (BR-076). */
export const binContents = pgTable(
  "bin_contents",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    binId: uuid("bin_id").notNull(),
    warehouseId: uuid("warehouse_id").notNull(),
    itemId: uuid("item_id").notNull(),
    batchId: uuid("batch_id"),
    serialId: uuid("serial_id"),
    lpnId: uuid("lpn_id"),
    ownerPartnerId: uuid("owner_partner_id"),
    status: text("status").notNull().default("AVAILABLE"),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    uomId: uuid("uom_id"),
    receivedAt: timestamp("received_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    note: text("note"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_bin_contents_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_bin_contents_slot").on(
      table.tenantId,
      table.binId,
      table.itemId,
      table.batchId,
      table.serialId,
      table.lpnId,
      table.ownerPartnerId,
      table.status,
    ),
    index("ix_bin_contents_tenant_bin").on(table.tenantId, table.binId),
    index("ix_bin_contents_tenant_item_status").on(
      table.tenantId,
      table.itemId,
      table.status,
    ),
    index("ix_bin_contents_tenant_wh_item_owner").on(
      table.tenantId,
      table.warehouseId,
      table.itemId,
      table.ownerPartnerId,
    ),
    index("ix_bin_contents_tenant_batch").on(table.tenantId, table.batchId),
    index("ix_bin_contents_tenant_serial").on(table.tenantId, table.serialId),
    index("ix_bin_contents_pick_fefo").on(
      table.tenantId,
      table.itemId,
      table.status,
      table.receivedAt,
    ),
  ],
);

/** Returnable packaging (L1-20, v3.1/CR-46): the container-TYPE register —
 * pallets/crates/containers with a deposit per unit; movements ride
 * returnable_packaging_movements (the append-only log). */
export const returnablePackaging = pgTable(
  "returnable_packaging",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    code: text("code").notNull(),
    packagingType: text("packaging_type").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    depositAmount: numeric("deposit_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    itemId: uuid("item_id"),
    status: text("status").notNull().default("ACTIVE"),
    note: text("note"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_returnable_packaging_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_returnable_packaging_tenant_code").on(table.tenantId, table.code),
    index("ix_returnable_packaging_tenant_status").on(table.tenantId, table.status),
  ],
);

/** Returnable-packaging movements (L1-20): the append-only ISSUE / RETURN /
 * WRITE_OFF log — issue posts the deposit liability (the EXISTING
 * DEPOSITS_RECEIVED purpose, D-2), return releases it, write-off posts the
 * 4895 DEPOSIT_FORFEITURE income leg. */
export const returnablePackagingMovements = pgTable(
  "returnable_packaging_movements",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    packagingId: uuid("packaging_id").notNull(),
    kind: text("kind").notNull(),
    qty: integer("qty").notNull(),
    depositPerUnit: numeric("deposit_per_unit", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    partnerId: uuid("partner_id"),
    deliveryId: uuid("delivery_id"),
    receiptId: uuid("receipt_id"),
    journalId: uuid("journal_id"),
    movedAt: date("moved_at").notNull(),
    note: text("note"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_returnable_packaging_movements_id_tenant").on(
      table.id,
      table.tenantId,
    ),
    index("ix_returnable_packaging_movements_tenant_packaging").on(
      table.tenantId,
      table.packagingId,
    ),
    index("ix_returnable_packaging_movements_tenant_partner").on(
      table.tenantId,
      table.partnerId,
    ),
    index("ix_returnable_packaging_movements_tenant_delivery").on(
      table.tenantId,
      table.deliveryId,
    ),
  ],
);

/** Putaway rules (I-03, PP-12): priority-ordered condition → target zone
 * type or exact bin; first active match wins on goods receipt. */
export const putawayRules = pgTable(
  "putaway_rules",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    priority: integer("priority").notNull().default(100),
    name: text("name").notNull(),
    condition: jsonb("condition").notNull().default({}),
    targetZoneType: text("target_zone_type"),
    targetBinId: uuid("target_bin_id"),
    isActive: boolean("is_active").notNull().default(true),
    note: text("note"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_putaway_rules_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_putaway_rules_tenant_priority").on(table.tenantId, table.priority),
    index("ix_putaway_rules_tenant_active").on(
      table.tenantId,
      table.isActive,
      table.priority,
    ),
  ],
);

/** Pick strategies (I-04): per-warehouse directed-pick method + the
 * partial-pick rule. */
export const pickStrategies = pgTable(
  "pick_strategies",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    warehouseId: uuid("warehouse_id").notNull(),
    method: text("method").notNull().default("FIFO"),
    allowPartial: boolean("allow_partial").notNull().default(true),
    note: text("note"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_pick_strategies_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_pick_strategies_tenant_wh").on(table.tenantId, table.warehouseId),
  ],
);

/** Pick waves (I-06): deliveries grouped into one picking route; release
 * snapshots the strategy (the frozen-method column). */
export const pickWaves = pgTable(
  "pick_waves",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    waveNo: text("wave_no"),
    warehouseId: uuid("warehouse_id").notNull(),
    status: text("status").notNull().default("DRAFT"),
    method: text("method"),
    routeNote: text("route_note"),
    releasedAt: timestamp("released_at", { withTimezone: true, mode: "string" }),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    createdBy: uuid("created_by"),
    releasedBy: uuid("released_by"),
    completedBy: uuid("completed_by"),
  },
  (table) => [
    uniqueIndex("uq_pick_waves_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_pick_waves_tenant_wave_no")
      .on(table.tenantId, table.waveNo)
      .where(sql`${table.waveNo} IS NOT NULL`),
    index("ix_pick_waves_tenant_wh_status").on(
      table.tenantId,
      table.warehouseId,
      table.status,
    ),
  ],
);

/** Pick tasks (I-07, PP-11/DF-17, OA-02): the unified PICK/PUTAWAY task
 * board — assignee, scan verification, progressive qty, and the version
 * column the field-sync conflict checks read (BR-074). */
export const pickTasks = pgTable(
  "pick_tasks",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    taskNo: text("task_no"),
    waveId: uuid("wave_id"),
    taskKind: text("task_kind").notNull(),
    status: text("status").notNull().default("PENDING"),
    assigneeUserId: uuid("assignee_user_id"),
    itemId: uuid("item_id").notNull(),
    batchId: uuid("batch_id"),
    serialId: uuid("serial_id"),
    lpnId: uuid("lpn_id"),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    qtyDone: numeric("qty_done", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    fromBinId: uuid("from_bin_id"),
    toBinId: uuid("to_bin_id"),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id").notNull(),
    sourceLineNo: integer("source_line_no"),
    scanVerified: boolean("scan_verified").notNull().default(false),
    sequenceNo: integer("sequence_no"),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    completedBy: uuid("completed_by"),
    note: text("note"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_pick_tasks_id_tenant").on(table.id, table.tenantId),
    index("ix_pick_tasks_tenant_wave_status").on(
      table.tenantId,
      table.waveId,
      table.status,
    ),
    index("ix_pick_tasks_tenant_kind_status").on(
      table.tenantId,
      table.taskKind,
      table.status,
    ),
    index("ix_pick_tasks_tenant_assignee_status").on(
      table.tenantId,
      table.assigneeUserId,
      table.status,
    ),
    index("ix_pick_tasks_tenant_source").on(
      table.tenantId,
      table.sourceType,
      table.sourceId,
    ),
  ],
);

/** Cycle-count schedules (I-08/I-20): per-warehouse ABC frequency + the
 * variance approval threshold (BR-075) + blind counting. */
export const cycleCountSchedules = pgTable(
  "cycle_count_schedules",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    warehouseId: uuid("warehouse_id").notNull(),
    name: text("name").notNull(),
    classADays: integer("class_a_days").notNull().default(30),
    classBDays: integer("class_b_days").notNull().default(90),
    classCDays: integer("class_c_days").notNull().default(180),
    approvalThreshold: numeric("approval_threshold", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    blind: boolean("blind").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    lastRunAt: timestamp("last_run_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_cycle_count_schedules_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_cycle_count_schedules_tenant_wh_name").on(
      table.tenantId,
      table.warehouseId,
      table.name,
    ),
    index("ix_cycle_count_schedules_tenant_wh_active").on(
      table.tenantId,
      table.warehouseId,
      table.isActive,
    ),
  ],
);

/** Cycle-count documents (I-08): the count session — the stock_counts
 * shape, bin-aware; CC- number at POST. */
export const cycleCountDocuments = pgTable(
  "cycle_count_documents",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    countNo: text("count_no"),
    scheduleId: uuid("schedule_id"),
    warehouseId: uuid("warehouse_id").notNull(),
    status: text("status").notNull().default("DRAFT"),
    snapshotAt: timestamp("snapshot_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    countDate: date("count_date"),
    blind: boolean("blind").notNull().default(false),
    varianceLossValue: numeric("variance_loss_value", { precision: 19, scale: 4 }),
    varianceGainValue: numeric("variance_gain_value", { precision: 19, scale: 4 }),
    supervisorOverride: boolean("supervisor_override").notNull().default(false),
    countedBy: uuid("counted_by"),
    approvedBy: uuid("approved_by"),
    postedJournalId: uuid("posted_journal_id"),
    note: text("note"),
    noteAr: text("note_ar"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_cycle_count_documents_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_cycle_count_documents_tenant_count_no")
      .on(table.tenantId, table.countNo)
      .where(sql`${table.countNo} IS NOT NULL`),
    index("ix_cycle_count_documents_tenant_wh_status").on(
      table.tenantId,
      table.warehouseId,
      table.status,
    ),
    index("ix_cycle_count_documents_tenant_schedule").on(
      table.tenantId,
      table.scheduleId,
    ),
  ],
);

/** Cycle-count lines: per (item, bin) with the frozen system-qty snapshot. */
export const cycleCountLines = pgTable(
  "cycle_count_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    documentId: uuid("document_id").notNull(),
    lineNo: integer("line_no").notNull(),
    itemId: uuid("item_id").notNull(),
    binId: uuid("bin_id"),
    batchId: uuid("batch_id"),
    systemQty: numeric("system_qty", { precision: 19, scale: 6 }).notNull(),
    countedQty: numeric("counted_qty", { precision: 19, scale: 6 }),
    recounted: boolean("recounted").notNull().default(false),
    recountNote: text("recount_note"),
    valueImpact: numeric("value_impact", { precision: 19, scale: 4 }),
    reason: text("reason"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_cycle_count_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_cycle_count_lines_doc_line").on(
      table.tenantId,
      table.documentId,
      table.lineNo,
    ),
    index("ix_cycle_count_lines_tenant_doc").on(table.tenantId, table.documentId),
    index("ix_cycle_count_lines_tenant_item").on(table.tenantId, table.itemId),
  ],
);

/** ABC classifications (I-09): computed per item from consumption value +
 * velocity over a lookback window; is_latest is the one-row floor. */
export const abcClassifications = pgTable(
  "abc_classifications",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    itemId: uuid("item_id").notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    windowDays: integer("window_days").notNull(),
    class: text("class").notNull(),
    consumptionValue: numeric("consumption_value", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    totalQtyOut: numeric("total_qty_out", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    velocity: numeric("velocity", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    rankNo: integer("rank_no").notNull(),
    isLatest: boolean("is_latest").notNull().default(true),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_abc_classifications_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_abc_classifications_latest_item")
      .on(table.tenantId, table.itemId)
      .where(sql`${table.isLatest}`),
    index("ix_abc_classifications_tenant_latest").on(
      table.tenantId,
      table.isLatest,
      table.class,
    ),
  ],
);

/** serial_movements (I-16/I-18): the append-only per-serial ledger — one
 * row per serial per movement event with document + bin references. */
export const serialMovements = pgTable(
  "serial_movements",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    tenantId: uuid("tenant_id").notNull(),
    serialId: uuid("serial_id").notNull(),
    event: text("event").notNull(),
    moveId: uuid("move_id"),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id").notNull(),
    fromBinId: uuid("from_bin_id"),
    toBinId: uuid("to_bin_id"),
    movedAt: timestamp("moved_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    note: text("note"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_serial_movements_id_tenant").on(table.id, table.tenantId),
    index("ix_serial_movements_tenant_serial_time").on(
      table.tenantId,
      table.serialId,
      table.movedAt,
    ),
    index("ix_serial_movements_tenant_source").on(
      table.tenantId,
      table.sourceType,
      table.sourceId,
    ),
    index("ix_serial_movements_tenant_move").on(table.tenantId, table.moveId),
  ],
);

/** Transfer pricing policies (I-23): per warehouse PAIR — MARKUP % or a
 * FIXED unit price; absent = the cost-carrying default. */
export const transferPricingPolicies = pgTable(
  "transfer_pricing_policies",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    fromWarehouseId: uuid("from_warehouse_id").notNull(),
    toWarehouseId: uuid("to_warehouse_id").notNull(),
    mode: text("mode").notNull(),
    markupPct: numeric("markup_pct", { precision: 7, scale: 4 }),
    fixedPrice: numeric("fixed_price", { precision: 19, scale: 6 }),
    note: text("note"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_transfer_pricing_policies_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_transfer_pricing_policies_pair").on(
      table.tenantId,
      table.fromWarehouseId,
      table.toWarehouseId,
    ),
  ],
);

/** Transit exceptions (I-22): damaged / missing stock on an IN_TRANSIT
 * transfer line — the shrinkage posting refs prove the leg. */
export const transitExceptions = pgTable(
  "transit_exceptions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    transferId: uuid("transfer_id").notNull(),
    lineNo: integer("line_no").notNull(),
    exceptionKind: text("exception_kind").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    journalId: uuid("journal_id"),
    moveId: uuid("move_id"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true, mode: "string" }),
    resolvedBy: uuid("resolved_by"),
    note: text("note"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_transit_exceptions_id_tenant").on(table.id, table.tenantId),
    index("ix_transit_exceptions_tenant_transfer").on(
      table.tenantId,
      table.transferId,
    ),
  ],
);

/** Inventory alert jobs (I-17/I-21/I-25): the shelf-life + slow-movement
 * registration — thresholds + the last-run stats. */
export const inventoryAlertJobs = pgTable(
  "inventory_alert_jobs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    jobKind: text("job_kind").notNull(),
    shelfLifeDays: integer("shelf_life_days").notNull().default(14),
    slowMovementDays: integer("slow_movement_days").notNull().default(90),
    isActive: boolean("is_active").notNull().default(true),
    lastRunAt: timestamp("last_run_at", { withTimezone: true, mode: "string" }),
    lastFlagged: integer("last_flagged").notNull().default(0),
    note: text("note"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_inventory_alert_jobs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_inventory_alert_jobs_tenant_kind").on(
      table.tenantId,
      table.jobKind,
    ),
    index("ix_inventory_alert_jobs_tenant_active").on(
      table.tenantId,
      table.isActive,
    ),
  ],
);

/** Warehouse kit orders (I-13): light kit assembly — WK- at POST;
 * total_component_cost is the G-45 Σ roll-up (kit = Σ components exactly). */
export const warehouseKitOrders = pgTable(
  "warehouse_kit_orders",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    kitNo: text("kit_no"),
    warehouseId: uuid("warehouse_id").notNull(),
    kitItemId: uuid("kit_item_id").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    uomId: uuid("uom_id"),
    status: text("status").notNull().default("DRAFT"),
    totalComponentCost: numeric("total_component_cost", { precision: 19, scale: 4 }),
    postedJournalId: uuid("posted_journal_id"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedBy: uuid("posted_by"),
    note: text("note"),
    noteAr: text("note_ar"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_warehouse_kit_orders_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_warehouse_kit_orders_tenant_kit_no")
      .on(table.tenantId, table.kitNo)
      .where(sql`${table.kitNo} IS NOT NULL`),
    index("ix_warehouse_kit_orders_tenant_wh_status").on(
      table.tenantId,
      table.warehouseId,
      table.status,
    ),
  ],
);

/** Warehouse kit lines: the component consumption with its bin + cost. */
export const warehouseKitLines = pgTable(
  "warehouse_kit_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    orderId: uuid("order_id").notNull(),
    lineNo: integer("line_no").notNull(),
    componentItemId: uuid("component_item_id").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    unitCost: numeric("unit_cost", { precision: 19, scale: 6 }),
    valueAmount: numeric("value_amount", { precision: 19, scale: 4 }),
    fromBinId: uuid("from_bin_id"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    uniqueIndex("uq_warehouse_kit_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_warehouse_kit_lines_doc_line").on(
      table.tenantId,
      table.orderId,
      table.lineNo,
    ),
    index("ix_warehouse_kit_lines_tenant_doc").on(table.tenantId, table.orderId),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-043 · MRP & Planning (migration 0076): the run family. The engine
// is deterministic and explanation-first — the run rows snapshot EVERY
// netting term (demand lines, supply lines) and every suggestion carries
// its netting drill-down (jsonb); runs and suggestions are NOT ledger
// documents (the budgeting precedent — no golden row for the run itself).

/** One planning run per (warehouse, parameters): run mode, bucket size,
 * horizon, scope items + the FULL parameter snapshot (jsonb params —
 * replayable determinism). */
export const mrpRuns = pgTable(
  "mrp_runs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    status: text("status").notNull().default("RUNNING"),
    runMode: text("run_mode").notNull(),
    bucketSize: text("bucket_size").notNull(),
    horizonBuckets: integer("horizon_buckets").notNull(),
    warehouseId: uuid("warehouse_id").notNull(),
    asOfDate: date("as_of_date").notNull(),
    scopeItemIds: jsonb("scope_item_ids").notNull().default([]),
    params: jsonb("params").notNull(),
    stats: jsonb("stats"),
    errorCode: text("error_code"),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_mrp_runs_id_tenant").on(table.id, table.tenantId),
    index("ix_mrp_runs_tenant_wh_created").on(
      table.tenantId,
      table.warehouseId,
      table.createdAt,
    ),
    index("ix_mrp_runs_tenant_status").on(table.tenantId, table.status),
  ],
);

/** The per-run demand snapshot (INV-030 terms): MPS + unreserved firm sales
 * + the safety-stock gap + BOM explosion (with the generating parent) +
 * substitution coverage. bucket_index 0 is the pre-horizon past-due slot. */
export const mrpDemandLines = pgTable(
  "mrp_demand_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    runId: uuid("run_id").notNull(),
    warehouseId: uuid("warehouse_id").notNull(),
    itemId: uuid("item_id").notNull(),
    bucketIndex: integer("bucket_index").notNull(),
    bucketStart: date("bucket_start").notNull(),
    demandKind: text("demand_kind").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    salesOrderLineId: uuid("sales_order_line_id"),
    mpsEntryId: uuid("mps_entry_id"),
    parentItemId: uuid("parent_item_id"),
    substitutedItemId: uuid("substituted_item_id"),
    substitutes: jsonb("substitutes").notNull().default([]),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_mrp_demand_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_mrp_demand_lines_slot").on(
      table.tenantId,
      table.runId,
      table.itemId,
      table.bucketIndex,
      table.demandKind,
      table.parentItemId,
    ),
    index("ix_mrp_demand_lines_run_item").on(
      table.tenantId,
      table.runId,
      table.itemId,
      table.bucketIndex,
    ),
    index("ix_mrp_demand_lines_run_kind").on(table.tenantId, table.runId, table.demandKind),
  ],
);

/** The per-run supply snapshot (INV-030 terms): qualified on-hand (per
 * batch for expiry items — M-10: a batch whose expiry precedes the bucket
 * start does NOT cover it), ACTIVE reservations, open POs, open MOs,
 * inbound transfers, co/by-product receipts. */
export const mrpSupplyLines = pgTable(
  "mrp_supply_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    runId: uuid("run_id").notNull(),
    warehouseId: uuid("warehouse_id").notNull(),
    itemId: uuid("item_id").notNull(),
    bucketIndex: integer("bucket_index").notNull(),
    bucketStart: date("bucket_start").notNull(),
    supplyKind: text("supply_kind").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    batchId: uuid("batch_id"),
    expiresOn: date("expires_on"),
    purchaseOrderId: uuid("purchase_order_id"),
    productionOrderId: uuid("production_order_id"),
    stockTransferId: uuid("stock_transfer_id"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_mrp_supply_lines_id_tenant").on(table.id, table.tenantId),
    index("ix_mrp_supply_lines_run_item").on(
      table.tenantId,
      table.runId,
      table.itemId,
      table.bucketIndex,
    ),
    index("ix_mrp_supply_lines_run_kind").on(table.tenantId, table.runId, table.supplyKind),
  ],
);

/** Actionable suggestions (H-03/M-01/M-24): PURCHASE_ORDER /
 * PRODUCTION_ORDER / TRANSFER with quantity after lot sizing, due/release
 * dates, the per-suggestion netting drill-down (jsonb), and the one-to-one
 * converted-document link — acceptance is idempotent (INV-030/BR-079),
 * dismissal requires a reason (BR-079), re-run supersedes. */
export const mrpSuggestions = pgTable(
  "mrp_suggestions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    runId: uuid("run_id").notNull(),
    itemId: uuid("item_id").notNull(),
    warehouseId: uuid("warehouse_id").notNull(),
    fromWarehouseId: uuid("from_warehouse_id"),
    suggestionType: text("suggestion_type").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    uomId: uuid("uom_id"),
    dueDate: date("due_date").notNull(),
    releaseDate: date("release_date").notNull(),
    frozenFence: boolean("frozen_fence").notNull().default(false),
    status: text("status").notNull().default("SUGGESTED"),
    substitutedItemId: uuid("substituted_item_id"),
    bomId: uuid("bom_id"),
    netting: jsonb("netting").notNull().default({}),
    dismissedReason: text("dismissed_reason"),
    convertedDocType: text("converted_doc_type"),
    convertedDocId: uuid("converted_doc_id"),
    acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: "string" }),
    acceptedBy: uuid("accepted_by"),
    dismissedAt: timestamp("dismissed_at", { withTimezone: true, mode: "string" }),
    dismissedBy: uuid("dismissed_by"),
    supersededAt: timestamp("superseded_at", { withTimezone: true, mode: "string" }),
    supersededByRunId: uuid("superseded_by_run_id"),
  },
  (table) => [
    uniqueIndex("uq_mrp_suggestions_id_tenant").on(table.id, table.tenantId),
    // The one-to-one conversion link (acceptance criterion 3) — the
    // idempotency anchor: a document is claimed by exactly one suggestion.
    uniqueIndex("uq_mrp_suggestions_converted_doc")
      .on(table.tenantId, table.convertedDocType, table.convertedDocId)
      .where(sql`${table.convertedDocId} IS NOT NULL`),
    index("ix_mrp_suggestions_tenant_status").on(
      table.tenantId,
      table.status,
      table.suggestionType,
    ),
    index("ix_mrp_suggestions_tenant_item").on(
      table.tenantId,
      table.itemId,
      table.warehouseId,
      table.status,
    ),
    index("ix_mrp_suggestions_run").on(table.tenantId, table.runId),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-043 · Contract manufacturing / tolling (migration 0077, M-21):
// the stock-at-processor round trip — material issue to the processor,
// the conversion-service PO through the 038 path, the return with
// yield/scrap settlement (G-48).

/** Tolling orders: DRAFT → ISSUED (TLG- number + material out) → RETURNED
 * → SETTLED | CANCELLED; the fee PO rides the purchasing lifecycle. */
export const contractMfgOrders = pgTable(
  "contract_mfg_orders",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    tollingNo: text("tolling_no"),
    processorPartnerId: uuid("processor_partner_id").notNull(),
    itemId: uuid("item_id").notNull(),
    bomId: uuid("bom_id").notNull(),
    warehouseId: uuid("warehouse_id").notNull(),
    plannedQty: numeric("planned_qty", { precision: 19, scale: 6 }).notNull(),
    uomId: uuid("uom_id").notNull(),
    status: text("status").notNull().default("DRAFT"),
    feePoId: uuid("fee_po_id"),
    conversionFee: numeric("conversion_fee", { precision: 19, scale: 6 }),
    expectedReturnDate: date("expected_return_date"),
    note: text("note"),
    noteAr: text("note_ar"),
    issuedAt: timestamp("issued_at", { withTimezone: true, mode: "string" }),
    returnedAt: timestamp("returned_at", { withTimezone: true, mode: "string" }),
    settledAt: timestamp("settled_at", { withTimezone: true, mode: "string" }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelReason: text("cancel_reason"),
  },
  (table) => [
    uniqueIndex("uq_contract_mfg_orders_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_contract_mfg_orders_tenant_no")
      .on(table.tenantId, table.tollingNo)
      .where(sql`${table.tollingNo} IS NOT NULL`),
    index("ix_contract_mfg_orders_tenant_status").on(table.tenantId, table.status),
    index("ix_contract_mfg_orders_partner").on(
      table.tenantId,
      table.processorPartnerId,
    ),
  ],
);

/** The stock-at-processor ledger: one row per leg — the settlement
 * invariant is Σ issue = Σ return + Σ yield per order (balances to zero
 * on full return — G-48). */
export const contractMfgMoves = pgTable(
  "contract_mfg_moves",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    orderId: uuid("order_id").notNull(),
    moveKind: text("move_kind").notNull(),
    itemId: uuid("item_id").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    unitCost: numeric("unit_cost", { precision: 19, scale: 6 }),
    valueAmount: numeric("value_amount", { precision: 19, scale: 4 }),
    batchId: uuid("batch_id"),
    stockMoveId: uuid("stock_move_id"),
    journalId: uuid("journal_id"),
    movedAt: timestamp("moved_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_contract_mfg_moves_id_tenant").on(table.id, table.tenantId),
    index("ix_contract_mfg_moves_order").on(table.tenantId, table.orderId, table.moveKind),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-045 (CR-15) — HR Core: attendance, leaves & shifts (migrations
// 0080…0086). The operational half of the HR gap: shifts + the roster
// grid, punch sessions with the derived daily status, the overtime tiers
// with pre-approval (BR-084), the leave family with per-year balance
// cells (INV-031), per-jurisdiction holiday calendars, and the
// employee ↔ user identity bridge (HR-13 — the SoD-scoped link).
// ---------------------------------------------------------------------------

/** Reusable shift templates (HR-04): times, grace, breaks, the night
 * flag (the CHECK pins night ⟺ end < start — the overnight crossing). */
export const shifts = pgTable(
  "shifts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    startTime: text("start_time").notNull(),
    endTime: text("end_time").notNull(),
    graceMinutes: integer("grace_minutes").notNull().default(0),
    breakMinutes: integer("break_minutes").notNull().default(0),
    isNight: boolean("is_night").notNull().default(false),
    active: boolean("active").notNull().default(true),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_shifts_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_shifts_tenant_code").on(table.tenantId, table.code),
    index("ix_shifts_tenant_active").on(table.tenantId, table.active),
  ],
);

/** The employee × date roster grid (HR-04): ONE row per cell (the unique
 * — edits replace, never duplicate); ROTATION rows come from the pattern
 * generator, MANUAL rows from the editor. */
export const shiftRotations = pgTable(
  "shift_rotations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    employeeId: uuid("employee_id").notNull(),
    workDate: date("work_date").notNull(),
    shiftId: uuid("shift_id"),
    source: text("source").notNull().default("MANUAL"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_shift_rotations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_shift_rotations_cell").on(
      table.tenantId,
      table.employeeId,
      table.workDate,
    ),
    index("ix_shift_rotations_tenant_date").on(table.tenantId, table.workDate),
    index("ix_shift_rotations_tenant_employee").on(
      table.tenantId,
      table.employeeId,
      table.workDate,
    ),
  ],
);

/** Punch sessions (HR-01/H-05): check-in/out (both nullable — a missing
 * punch IS the record), MANUAL/IMPORT/DEVICE source, the derived daily
 * status + minute facts. The (tenant, employee, date, check_in) unique is
 * the import-dedupe floor; INV-031's non-overlap law is service-enforced
 * and suite-proven. */
export const attendanceRecords = pgTable(
  "attendance_records",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    employeeId: uuid("employee_id").notNull(),
    workDate: date("work_date").notNull(),
    checkIn: timestamp("check_in", { withTimezone: true, mode: "string" }),
    checkOut: timestamp("check_out", { withTimezone: true, mode: "string" }),
    source: text("source").notNull().default("MANUAL"),
    deviceRef: text("device_ref"),
    geoLat: numeric("geo_lat", { precision: 9, scale: 6 }),
    geoLng: numeric("geo_lng", { precision: 9, scale: 6 }),
    shiftId: uuid("shift_id"),
    derivedStatus: text("derived_status"),
    lateMinutes: integer("late_minutes"),
    earlyLeaveMinutes: integer("early_leave_minutes"),
    workedMinutes: integer("worked_minutes"),
    overtimeMinutes: integer("overtime_minutes"),
    isException: boolean("is_exception").notNull().default(false),
    importBatchId: uuid("import_batch_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_attendance_records_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_attendance_records_dedupe").on(
      table.tenantId,
      table.employeeId,
      table.workDate,
      table.checkIn,
    ),
    index("ix_attendance_records_tenant_date").on(table.tenantId, table.workDate),
    index("ix_attendance_records_tenant_employee_date").on(
      table.tenantId,
      table.employeeId,
      table.workDate,
    ),
    index("ix_attendance_records_tenant_exception").on(table.tenantId, table.workDate),
    index("ix_attendance_records_tenant_import_batch").on(
      table.tenantId,
      table.importBatchId,
    ),
  ],
);

/** The overtime multiplier tiers (HR-03): WEEKDAY/WEEKEND/HOLIDAY, the
 * pay multiplier (a tenant policy — never a fabricated statutory rate),
 * the pre-approval flag (BR-084) and the per-day cap. */
export const overtimeRules = pgTable(
  "overtime_rules",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    tier: text("tier").notNull(),
    multiplier: numeric("multiplier", { precision: 5, scale: 2 }).notNull(),
    preApprovalRequired: boolean("pre_approval_required").notNull().default(true),
    maxHoursPerDay: numeric("max_hours_per_day", { precision: 5, scale: 2 }),
    active: boolean("active").notNull().default(true),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_overtime_rules_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_overtime_rules_tenant_code").on(table.tenantId, table.code),
    index("ix_overtime_rules_tenant_tier_active").on(
      table.tenantId,
      table.tier,
      table.active,
    ),
  ],
);

/** Worked overtime rows (HR-03): PENDING → APPROVED/REJECTED (the
 * simple-approval chain — PHASE-052 is the upgrade path); BR-084: an
 * unapproved pre-approval-required entry is an EXCEPTION, never silently
 * fed to payroll. */
export const overtimeEntries = pgTable(
  "overtime_entries",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    employeeId: uuid("employee_id").notNull(),
    workDate: date("work_date").notNull(),
    hours: numeric("hours", { precision: 7, scale: 2 }).notNull(),
    ruleId: uuid("rule_id").notNull(),
    status: text("status").notNull().default("PENDING"),
    requestedBy: uuid("requested_by"),
    decidedBy: uuid("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true, mode: "string" }),
    decisionNote: text("decision_note"),
    isException: boolean("is_exception").notNull().default(false),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_overtime_entries_id_tenant").on(table.id, table.tenantId),
    index("ix_overtime_entries_tenant_employee_date").on(
      table.tenantId,
      table.employeeId,
      table.workDate,
    ),
    index("ix_overtime_entries_tenant_status").on(table.tenantId, table.status),
    index("ix_overtime_entries_tenant_exception").on(table.tenantId, table.workDate),
  ],
);

/** The leave catalog (HR-02): paid flag, accrual policy (days/year,
 * monthly grant with prorated joiners), the carry-over cap. Accrual 0.00
 * until the tenant configures (the BR-055 no-fabricated-defaults law). */
export const leaveTypes = pgTable(
  "leave_types",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    paid: boolean("paid").notNull().default(true),
    accrualDaysPerYear: numeric("accrual_days_per_year", { precision: 7, scale: 2 })
      .notNull()
      .default("0"),
    monthlyGrant: boolean("monthly_grant").notNull().default(false),
    prorateJoiners: boolean("prorate_joiners").notNull().default(true),
    carryOverCapDays: numeric("carry_over_cap_days", { precision: 7, scale: 2 })
      .notNull()
      .default("0"),
    active: boolean("active").notNull().default(true),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_leave_types_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_leave_types_tenant_code").on(table.tenantId, table.code),
    index("ix_leave_types_tenant_active").on(table.tenantId, table.active),
  ],
);

/** Per-(employee, type, YEAR) balance cells (HR-02): rows, not views —
 * the period-close snapshot is reconstructable; INV-031: used ≤
 * entitlement + carried-forward at every moment. */
export const leaveBalances = pgTable(
  "leave_balances",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    employeeId: uuid("employee_id").notNull(),
    leaveTypeId: uuid("leave_type_id").notNull(),
    year: integer("year").notNull(),
    entitlementDays: numeric("entitlement_days", { precision: 7, scale: 2 })
      .notNull()
      .default("0"),
    usedDays: numeric("used_days", { precision: 7, scale: 2 })
      .notNull()
      .default("0"),
    carriedForwardDays: numeric("carried_forward_days", { precision: 7, scale: 2 })
      .notNull()
      .default("0"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_leave_balances_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_leave_balances_cell").on(
      table.tenantId,
      table.employeeId,
      table.leaveTypeId,
      table.year,
    ),
    index("ix_leave_balances_tenant_employee_year").on(
      table.tenantId,
      table.employeeId,
      table.year,
    ),
  ],
);

/** The leave-request lifecycle (HR-02): PENDING → APPROVED/REJECTED/
 * CANCELLED (the simple-approval chain — the workflow engine is
 * PHASE-052 by decision record). */
export const leaveRequests = pgTable(
  "leave_requests",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    employeeId: uuid("employee_id").notNull(),
    leaveTypeId: uuid("leave_type_id").notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    days: numeric("days", { precision: 7, scale: 2 }).notNull(),
    status: text("status").notNull().default("PENDING"),
    requestedBy: uuid("requested_by"),
    decidedBy: uuid("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true, mode: "string" }),
    decisionNote: text("decision_note"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_leave_requests_id_tenant").on(table.id, table.tenantId),
    index("ix_leave_requests_tenant_employee_status").on(
      table.tenantId,
      table.employeeId,
      table.status,
    ),
    index("ix_leave_requests_tenant_dates").on(
      table.tenantId,
      table.startDate,
      table.endDate,
    ),
  ],
);

/** Per-jurisdiction public-holiday calendars (HR-01/HR-04): feed the
 * absence derivation (HOLIDAY, never ABSENT), the leave charge rules,
 * and the overtime tier selection. */
export const holidayCalendars = pgTable(
  "holiday_calendars",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    jurisdictionCode: text("jurisdiction_code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    active: boolean("active").notNull().default(true),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_holiday_calendars_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_holiday_calendars_tenant_jurisdiction").on(
      table.tenantId,
      table.jurisdictionCode,
    ),
  ],
);

/** The dated holiday rows: ONE per (calendar, date), bilingual. */
export const holidays = pgTable(
  "holidays",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    calendarId: uuid("calendar_id").notNull(),
    holidayDate: date("holiday_date").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
  },
  (table) => [
    uniqueIndex("uq_holidays_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_holidays_cell").on(
      table.tenantId,
      table.calendarId,
      table.holidayDate,
    ),
    index("ix_holidays_tenant_date").on(table.tenantId, table.holidayDate),
  ],
);

/** The device-import log (T-05, N-17): one row per COMMITTED import —
 * the source file's sha256 FINGERPRINT (the same file never commits
 * twice — the UNIQUE floor), the counts, the mapping the import was
 * interpreted with, and the file's device identity. An IMPORT record's
 * traceability is its import_batch_id → this row (the 0081 CHECK binds
 * device_ref to source='DEVICE' only). */
export const attendanceImportBatches = pgTable(
  "attendance_import_batches",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    fileName: text("file_name").notNull(),
    fileSha256: char("file_sha256", { length: 64 }).notNull(),
    fileSize: integer("file_size").notNull(),
    rowCount: integer("row_count").notNull(),
    importedCount: integer("imported_count").notNull(),
    quarantineCount: integer("quarantine_count").notNull(),
    deviceRef: text("device_ref"),
    mapping: jsonb("mapping").notNull(),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_attendance_import_batches_id_tenant").on(
      table.id,
      table.tenantId,
    ),
    uniqueIndex("uq_attendance_import_batches_fingerprint").on(
      table.tenantId,
      table.fileSha256,
    ),
    index("ix_attendance_import_batches_tenant_created").on(
      table.tenantId,
      table.createdAt,
    ),
  ],
);

/** The anomaly quarantine (T-05): every refused import line with its
 * RAW evidence + the typed reason, PENDING review — nothing lands
 * silently; the resolve action (REJECT or IMPORT-with-corrections) is
 * the reviewer's explicit act. */
export const attendanceImportAnomalies = pgTable(
  "attendance_import_anomalies",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    batchId: uuid("batch_id").notNull(),
    lineNo: integer("line_no").notNull(),
    employeeCode: text("employee_code"),
    punchAt: text("punch_at"),
    direction: text("direction"),
    reason: text("reason").notNull(),
    detail: text("detail"),
    rawLine: text("raw_line").notNull(),
    status: text("status").notNull().default("PENDING"),
    resolutionNote: text("resolution_note"),
    resolvedBy: uuid("resolved_by"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("uq_attendance_import_anomalies_id_tenant").on(
      table.id,
      table.tenantId,
    ),
    index("ix_attendance_import_anomalies_batch").on(
      table.tenantId,
      table.batchId,
    ),
    index("ix_attendance_import_anomalies_tenant_status").on(
      table.tenantId,
      table.status,
    ),
  ],
);

// -- PHASE-046 (CR-16 — HR Payroll Compliance; migrations 0089/0090) -------------------

/** Statutory contribution profiles (D-01): a TENANT-SCOPED ROW-SET per
 * jurisdiction — one row per contribution component, because the LAW is
 * a row-set (GOSI's three branches each carry their own rate pair and
 * wage-base cap: pension/OH at 45,000 · SANED at 15,000 — the dual-cap
 * law a single rate-pair row could not express). The owner's corrected
 * schedule (2026-11-16): GOSI-PENSION 9%/9% CITIZEN · GOSI-SANED
 * 0.75%/0.75% CITIZEN · GOSI-OH 0%/2% ALL (the Saudi employer total
 * 11.75%, the employee 9.75%; the non-Saudi arm OH-only).
 * contributory_keys jsonb = the structure component keys counting
 * toward the wage base beyond basic_salary (DATA, never hard-coded).
 * The verification vocabulary (REQUIRES_VERIFICATION / VERIFIED /
 * RETIRED) + the record fields carry BR-085; NO delete grant — the
 * verification trail is evidence. */
export const statutoryContributionProfiles = pgTable(
  "statutory_contribution_profiles",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    jurisdictionCode: text("jurisdiction_code").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    employeeRate: numeric("employee_rate", { precision: 7, scale: 4 }).notNull(),
    employerRate: numeric("employer_rate", { precision: 7, scale: 4 }).notNull(),
    baseMin: numeric("base_min", { precision: 19, scale: 4 }),
    baseMax: numeric("base_max", { precision: 19, scale: 4 }),
    contributoryKeys: jsonb("contributory_keys").notNull(),
    appliesTo: text("applies_to").notNull().default("ALL"),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    status: text("status").notNull().default("REQUIRES_VERIFICATION"),
    sourceName: text("source_name"),
    sourceRef: text("source_ref"),
    verifiedBy: uuid("verified_by"),
    verifiedAt: timestamp("verified_at", { withTimezone: true, mode: "string" }),
    reviewNote: text("review_note"),
    updatedBy: uuid("updated_by"),
  },
  (table) => [
    uniqueIndex("uq_statutory_contribution_profiles_id_tenant").on(
      table.id,
      table.tenantId,
    ),
    uniqueIndex("uq_statutory_contribution_profiles_tenant_jurisdiction_code").on(
      table.tenantId,
      table.jurisdictionCode,
      table.code,
    ),
    index("ix_statutory_contribution_profiles_tenant_jurisdiction_status").on(
      table.tenantId,
      table.jurisdictionCode,
      table.status,
      table.effectiveFrom,
    ),
  ],
);

/** Payroll tax brackets (D-03): effective-dated marginal bracket row-sets
 * per jurisdiction; the SET-level exemption defaults
 * (personal_allowance_default, per_dependent_allowance) ride the set and
 * are validated SET-CONSISTENT by the service (the typed
 * PitBracketSetInvalid refusal). A jurisdiction with NO verified
 * brackets computes zero PIT with an honest no-bracket state (KSA seeds
 * no rows — no employee PIT in KSA). The same verification vocabulary
 * and no-delete evidence discipline as the profiles. */
export const payrollTaxBrackets = pgTable(
  "payroll_tax_brackets",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    jurisdictionCode: text("jurisdiction_code").notNull(),
    code: text("code").notNull(),
    floor: numeric("floor", { precision: 19, scale: 4 }).notNull(),
    ceiling: numeric("ceiling", { precision: 19, scale: 4 }),
    rate: numeric("rate", { precision: 7, scale: 4 }).notNull(),
    sort: integer("sort").notNull(),
    personalAllowanceDefault: numeric("personal_allowance_default", {
      precision: 19,
      scale: 4,
    }).notNull(),
    perDependentAllowance: numeric("per_dependent_allowance", {
      precision: 19,
      scale: 4,
    }).notNull(),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    status: text("status").notNull().default("REQUIRES_VERIFICATION"),
    sourceName: text("source_name"),
    sourceRef: text("source_ref"),
    verifiedBy: uuid("verified_by"),
    verifiedAt: timestamp("verified_at", { withTimezone: true, mode: "string" }),
    reviewNote: text("review_note"),
    updatedBy: uuid("updated_by"),
  },
  (table) => [
    uniqueIndex("uq_payroll_tax_brackets_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_payroll_tax_brackets_set_sort").on(
      table.tenantId,
      table.jurisdictionCode,
      table.code,
      table.effectiveFrom,
      table.sort,
    ),
    index("ix_payroll_tax_brackets_tenant_jurisdiction_effective").on(
      table.tenantId,
      table.jurisdictionCode,
      table.effectiveFrom,
      table.sort,
    ),
  ],
);

/** EOSB rules (D-04): the service-year tier rows per jurisdiction —
 * from_years/to_years (NULL = the open top) × days_per_year with the
 * optional contract_type override (NULL = all). The KSA seed: 0–5 years
 * → 15 days/year; > 5 → 30 days/year (the per-year tier fold: 7 years ×
 * eosBase 9,000 → 5×15 + 2×30 = 135 days → 40,500.0000). Master data —
 * DELETE granted (the shifts precedent). */
export const eosbRules = pgTable(
  "eosb_rules",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    jurisdictionCode: text("jurisdiction_code").notNull(),
    fromYears: numeric("from_years", { precision: 7, scale: 2 }).notNull(),
    toYears: numeric("to_years", { precision: 7, scale: 2 }),
    daysPerYear: numeric("days_per_year", { precision: 7, scale: 2 }).notNull(),
    contractType: text("contract_type"),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    status: text("status").notNull().default("REQUIRES_VERIFICATION"),
    sourceName: text("source_name"),
    sourceRef: text("source_ref"),
    verifiedBy: uuid("verified_by"),
    verifiedAt: timestamp("verified_at", { withTimezone: true, mode: "string" }),
    reviewNote: text("review_note"),
    updatedBy: uuid("updated_by"),
  },
  (table) => [
    uniqueIndex("uq_eosb_rules_id_tenant").on(table.id, table.tenantId),
    index("ix_eosb_rules_tenant_jurisdiction_effective").on(
      table.tenantId,
      table.jurisdictionCode,
      table.effectiveFrom,
    ),
  ],
);

/** EOSB calculations (D-04): the per-employee computation evidence —
 * kind TERMINATION / PERIOD_TRUE_UP / OPENING; the tier breakdown + the
 * wage-base snapshot (the 029 eosBase concept frozen at calculation
 * time); entitlement, standing provision balance, and the SIGNED delta
 * (entitlement − provision — BR-087's delta-only true-up: positive
 * accrues DR EOS_PROVISION_EXPENSE · CR EOS_PROVISION, negative is the
 * release mirror, zero posts nothing). The G-31 settlement path is
 * untouched. The evidence discipline: SELECT/INSERT/UPDATE, no DELETE. */
export const eosbCalculations = pgTable(
  "eosb_calculations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    employeeId: uuid("employee_id").notNull(),
    kind: text("kind").notNull(),
    serviceYears: numeric("service_years", { precision: 7, scale: 2 }).notNull(),
    tierBreakdown: jsonb("tier_breakdown").notNull(),
    wageBaseSnapshot: jsonb("wage_base_snapshot").notNull(),
    entitlementAmount: numeric("entitlement_amount", {
      precision: 19,
      scale: 4,
    }).notNull(),
    provisionBalance: numeric("provision_balance", {
      precision: 19,
      scale: 4,
    }).notNull(),
    delta: numeric("delta", { precision: 19, scale: 4 }).notNull(),
    journalEntryId: uuid("journal_entry_id"),
    status: text("status").notNull().default("COMPUTED"),
    runId: uuid("run_id"),
    fiscalPeriodId: uuid("fiscal_period_id"),
    entryDate: date("entry_date").notNull(),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_eosb_calculations_id_tenant").on(table.id, table.tenantId),
    index("ix_eosb_calculations_tenant_employee_kind").on(
      table.tenantId,
      table.employeeId,
      table.kind,
    ),
    index("ix_eosb_calculations_tenant_journal").on(
      table.tenantId,
      table.journalEntryId,
    ),
  ],
);

/* ───────────────────────────────────────────────────────────────────────────
 * PHASE-047 (Blueprint v3.0 · CR-17) — HR Growth, Talent & Performance
 * (migrations 0095–0097; the W-1 foundation wave). Ledger-free by design
 * (the plan's D-05): no journal rules, no invariants, no account purposes.
 * The grants discipline mirrors the SQL: cycles/competencies/levels/
 * vacancies/programs/org_units/positions/documents carry DELETE (master or
 * operational data — typed service guards own the lifecycles);
 * reviews/goals/applicants/interviews/enrollments/certifications are the
 * evidence discipline (SELECT/INSERT/UPDATE only — the terminal soft
 * states are status flips, never erasures).
 * ─────────────────────────────────────────────────────────────────────────── */

/** PHASE-047 (T-01/T-05, migration 0095): the review cycle — the period
 * window, the DRAFT→ACTIVE→CALIBRATION→CLOSED lifecycle (the CAS
 * transitions are the W-2 engine's), the participant scope (org-unit
 * ids), and the review-due date (the hr.review-due sweep's probe). */
export const performanceCycles = pgTable(
  "performance_cycles",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    status: text("status").notNull().default("DRAFT"),
    reviewDueDate: date("review_due_date"),
    scopeOrgUnitIds: jsonb("scope_org_unit_ids").notNull().default([]),
  },
  (table) => [
    uniqueIndex("uq_performance_cycles_id_tenant").on(table.id, table.tenantId),
    index("ix_performance_cycles_tenant_status").on(table.tenantId, table.status),
    index("ix_performance_cycles_tenant_period").on(
      table.tenantId,
      table.periodStart,
      table.periodEnd,
    ),
  ],
);

/** PHASE-047 (T-01/T-05, migration 0095): ONE row per (cycle, reviewee,
 * reviewer, kind) — kind MANAGER carries the review proper; kinds SELF/
 * PEER/SUBORDINATE are the 360 INPUT rows (BR-090's raw substrate — the
 * reviewer sees them ONLY in aggregate at the ≥ 3 threshold). The
 * evidence discipline: no DELETE (the 360 aggregate's integrity depends
 * on the source rows existing). */
export const performanceReviews = pgTable(
  "performance_reviews",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    cycleId: uuid("cycle_id").notNull(),
    reviewerEmployeeId: uuid("reviewer_employee_id").notNull(),
    revieweeEmployeeId: uuid("reviewee_employee_id").notNull(),
    kind: text("kind").notNull(),
    status: text("status").notNull().default("DRAFT"),
    overallScore: numeric("overall_score", { precision: 5, scale: 2 }),
    competencyScores: jsonb("competency_scores").notNull().default({}),
    goalRollup: numeric("goal_rollup", { precision: 7, scale: 2 }),
    comments: text("comments"),
  },
  (table) => [
    uniqueIndex("uq_performance_reviews_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_performance_reviews_cycle_reviewer_reviewee_kind").on(
      table.tenantId,
      table.cycleId,
      table.revieweeEmployeeId,
      table.reviewerEmployeeId,
      table.kind,
    ),
    index("ix_performance_reviews_tenant_cycle").on(table.tenantId, table.cycleId),
    index("ix_performance_reviews_tenant_reviewee").on(
      table.tenantId,
      table.revieweeEmployeeId,
      table.kind,
    ),
  ],
);

/** PHASE-047 (T-01, migration 0095): the tenant competency dictionary —
 * master data (DELETE granted; the typed service guards own activation). */
export const competencies = pgTable(
  "competencies",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    category: text("category"),
    active: boolean("active").notNull().default(true),
  },
  (table) => [
    uniqueIndex("uq_competencies_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_competencies_tenant_code").on(table.tenantId, table.code),
    index("ix_competencies_tenant_active").on(table.tenantId, table.active),
  ],
);

/** PHASE-047 (T-01/T-04, migration 0095): the 1–5 scale — tenant-
 * configurable DATA (BR-055); 0098 §4 seeds the documented AR/EN default
 * for existing tenants, the onboarding hook for new ones (one source,
 * both paths — talent-canonical.ts). */
export const competencyLevels = pgTable(
  "competency_levels",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    level: integer("level").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull(),
    descriptor: text("descriptor").notNull(),
    descriptorAr: text("descriptor_ar").notNull(),
  },
  (table) => [
    uniqueIndex("uq_competency_levels_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_competency_levels_tenant_level").on(table.tenantId, table.level),
  ],
);

/** PHASE-047 (T-01/T-06, migration 0095): the cascading weighted goals —
 * the parent link (org → team → employee), the KRI target/actual/progress,
 * and the per-cycle per-reviewee weight axis (BR-089's Σ = exactly 100% is
 * the W-2 engine's typed law; the (tenant, cycle, employee, title) UNIQUE
 * is the structural floor). No DELETE (CANCELLED is the terminal soft
 * state — the leave_requests precedent). */
export const goals = pgTable(
  "goals",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    cycleId: uuid("cycle_id").notNull(),
    ownerEmployeeId: uuid("owner_employee_id").notNull(),
    parentGoalId: uuid("parent_goal_id"),
    title: text("title").notNull(),
    titleAr: text("title_ar"),
    weight: numeric("weight", { precision: 5, scale: 2 }).notNull(),
    kriTarget: text("kri_target"),
    kriActual: text("kri_actual"),
    progressPct: numeric("progress_pct", { precision: 5, scale: 2 }),
    status: text("status").notNull().default("ACTIVE"),
    dueDate: date("due_date"),
  },
  (table) => [
    uniqueIndex("uq_goals_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_goals_cycle_employee_title").on(
      table.tenantId,
      table.cycleId,
      table.ownerEmployeeId,
      table.title,
    ),
    index("ix_goals_tenant_cycle").on(table.tenantId, table.cycleId),
    index("ix_goals_tenant_owner").on(table.tenantId, table.ownerEmployeeId, table.status),
    index("ix_goals_tenant_parent").on(table.tenantId, table.parentGoalId),
  ],
);

/** PHASE-047 (T-02/T-07, migration 0096): the requisition — master data
 * (DELETE granted); the position FK lands with 0097 §5 (positions is
 * created there — the plan's slot ordering). */
export const vacancies = pgTable(
  "vacancies",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    code: text("code").notNull(),
    positionId: uuid("position_id"),
    title: text("title").notNull(),
    titleAr: text("title_ar"),
    headcount: integer("headcount").notNull(),
    status: text("status").notNull().default("OPEN"),
    openedAt: timestamp("opened_at", { withTimezone: true, mode: "string" }),
    filledAt: timestamp("filled_at", { withTimezone: true, mode: "string" }),
    notes: text("notes"),
  },
  (table) => [
    uniqueIndex("uq_vacancies_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_vacancies_tenant_code").on(table.tenantId, table.code),
    index("ix_vacancies_tenant_status").on(table.tenantId, table.status),
    index("ix_vacancies_tenant_position").on(table.tenantId, table.positionId),
  ],
);

/** PHASE-047 (T-02/T-07, migration 0096): the pipeline row — BR-088's
 * monotonic stage ladder substrate (the state machine is the W-3 engine's
 * pure law; backward motion ONLY via the recorded reopen — the
 * stage_history jsonb append). No DELETE (the hiring record; REJECTED is
 * a terminal state, never an erasure). */
export const applicants = pgTable(
  "applicants",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    vacancyId: uuid("vacancy_id").notNull(),
    fullName: text("full_name").notNull(),
    fullNameAr: text("full_name_ar"),
    email: text("email"),
    phone: text("phone"),
    source: text("source"),
    stage: text("stage").notNull().default("NEW"),
    stageHistory: jsonb("stage_history").notNull().default([]),
    hiredEmployeeId: uuid("hired_employee_id"),
    notes: text("notes"),
  },
  (table) => [
    uniqueIndex("uq_applicants_id_tenant").on(table.id, table.tenantId),
    index("ix_applicants_tenant_vacancy").on(table.tenantId, table.vacancyId),
    index("ix_applicants_tenant_stage").on(table.tenantId, table.stage),
  ],
);

/** PHASE-047 (T-02/T-07, migration 0096): the panel scorecards — ONE row
 * per panelist slot per round. No DELETE (the panel record). */
export const interviews = pgTable(
  "interviews",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    applicantId: uuid("applicant_id").notNull(),
    round: integer("round").notNull(),
    panelistEmployeeId: uuid("panelist_employee_id").notNull(),
    scheduledStart: timestamp("scheduled_start", { withTimezone: true, mode: "string" })
      .notNull(),
    scheduledEnd: timestamp("scheduled_end", { withTimezone: true, mode: "string" })
      .notNull(),
    mode: text("mode").notNull(),
    scorecard: jsonb("scorecard").notNull().default({}),
    verdict: text("verdict"),
    comments: text("comments"),
  },
  (table) => [
    uniqueIndex("uq_interviews_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_interviews_applicant_round_panelist").on(
      table.tenantId,
      table.applicantId,
      table.round,
      table.panelistEmployeeId,
    ),
    index("ix_interviews_tenant_applicant").on(
      table.tenantId,
      table.applicantId,
      table.round,
    ),
    index("ix_interviews_tenant_panelist").on(table.tenantId, table.panelistEmployeeId),
  ],
);

/** PHASE-047 (T-03/T-08, migration 0097): the training catalog — master
 * data; the cost is numeric(19,4) (ADR-0009's money law). */
export const trainingPrograms = pgTable(
  "training_programs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    kind: text("kind").notNull(),
    provider: text("provider"),
    cost: numeric("cost", { precision: 19, scale: 4 }),
    status: text("status").notNull().default("ACTIVE"),
    notes: text("notes"),
  },
  (table) => [
    uniqueIndex("uq_training_programs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_training_programs_tenant_code").on(table.tenantId, table.code),
    index("ix_training_programs_tenant_status").on(table.tenantId, table.status),
  ],
);

/** PHASE-047 (T-03/T-08, migration 0097): the per-(program, employee)
 * record — no DELETE (WITHDRAWN is the soft path). */
export const trainingEnrollments = pgTable(
  "training_enrollments",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    programId: uuid("program_id").notNull(),
    employeeId: uuid("employee_id").notNull(),
    status: text("status").notNull().default("ENROLLED"),
    attendancePct: numeric("attendance_pct", { precision: 5, scale: 2 }),
    completionPct: numeric("completion_pct", { precision: 5, scale: 2 }),
    result: text("result"),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    notes: text("notes"),
  },
  (table) => [
    uniqueIndex("uq_training_enrollments_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_training_enrollments_program_employee").on(
      table.tenantId,
      table.programId,
      table.employeeId,
    ),
    index("ix_training_enrollments_tenant_employee").on(
      table.tenantId,
      table.employeeId,
      table.status,
    ),
    index("ix_training_enrollments_tenant_program").on(table.tenantId, table.programId),
  ],
);

/** PHASE-047 (T-03/T-08/T-09, migration 0097): the certification register
 * — the expiry_date is the hr.certification-expiry sweep's probe; no
 * DELETE (renewal is the UPDATE; the register is the compliance record). */
export const certifications = pgTable(
  "certifications",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    employeeId: uuid("employee_id").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    issuer: text("issuer").notNull(),
    issueDate: date("issue_date").notNull(),
    expiryDate: date("expiry_date"),
    certificateNumber: text("certificate_number"),
    notes: text("notes"),
  },
  (table) => [
    uniqueIndex("uq_certifications_id_tenant").on(table.id, table.tenantId),
    index("ix_certifications_tenant_employee").on(table.tenantId, table.employeeId),
    index("ix_certifications_tenant_expiry").on(table.tenantId, table.expiryDate),
  ],
);

/** PHASE-047 (T-03/T-08, migration 0097 — D-09): the org tree — the
 * materialized path + the parent link; every move validates no cycle at
 * write time (the pure detectCycle, W-3). Master data (DELETE granted). */
export const orgUnits = pgTable(
  "org_units",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    parentId: uuid("parent_id"),
    path: text("path").notNull(),
    active: boolean("active").notNull().default(true),
  },
  (table) => [
    uniqueIndex("uq_org_units_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_org_units_tenant_code").on(table.tenantId, table.code),
    index("ix_org_units_tenant_parent").on(table.tenantId, table.parentId),
  ],
);

/** PHASE-047 (T-03/T-08, migration 0097 — D-09): the bilingual titled
 * slots — the grade, the org-unit attachment, and reports_to (the same
 * cycle guard). Master data (DELETE granted). */
export const positions = pgTable(
  "positions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    code: text("code").notNull(),
    title: text("title").notNull(),
    titleAr: text("title_ar"),
    grade: text("grade"),
    orgUnitId: uuid("org_unit_id"),
    reportsTo: uuid("reports_to"),
    status: text("status").notNull().default("ACTIVE"),
  },
  (table) => [
    uniqueIndex("uq_positions_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_positions_tenant_code").on(table.tenantId, table.code),
    index("ix_positions_tenant_org_unit").on(table.tenantId, table.orgUnitId),
    index("ix_positions_tenant_reports_to").on(table.tenantId, table.reportsTo),
  ],
);

/** PHASE-047 (T-03/T-09, migration 0097 — HR-10): the document register —
 * the Gulf compliance exposure converted to a scheduled alert product
 * (the expiry sweep's probe). Operational data (DELETE granted —
 * replacement is a normal HR operation; the audit trail lives in
 * audit_events). The number is PII (amendment A-4): registered in the
 * PII inventory, never in exports. */
export const employeeDocuments = pgTable(
  "employee_documents",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    employeeId: uuid("employee_id").notNull(),
    kind: text("kind").notNull(),
    number: text("number"),
    issuedOn: date("issued_on"),
    expiresOn: date("expires_on"),
    notes: text("notes"),
  },
  (table) => [
    uniqueIndex("uq_employee_documents_id_tenant").on(table.id, table.tenantId),
    index("ix_employee_documents_tenant_employee").on(
      table.tenantId,
      table.employeeId,
      table.kind,
    ),
    index("ix_employee_documents_tenant_expiry").on(table.tenantId, table.expiresOn),
  ],
);

/** PHASE-047 (W-3, T-09 — migration 0099, D-06): the hr-expiry-sweep's
 * registration + run stats — the 044 inventory pattern exactly. NO row
 * = the sweep runs on the documented default thresholds 30/7/0
 * (amendment A-2 + red line 5: tenant-configurable DATA with
 * fail-closed documented defaults, never hard-coded law); an explicit
 * is_active = false row is the off switch; last_run_at/last_flagged
 * are the stamped run stats. No DELETE (the config row is the
 * register — the upsert surface is the update path). */
export const hrAlertJobs = pgTable(
  "hr_alert_jobs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    jobKind: text("job_kind").notNull(),
    thresholds: jsonb("thresholds").notNull().default(sql`'[30,7,0]'::jsonb`),
    isActive: boolean("is_active").notNull().default(true),
    lastRunAt: timestamp("last_run_at", { withTimezone: true, mode: "string" }),
    lastFlagged: integer("last_flagged").notNull().default(0),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_hr_alert_jobs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_hr_alert_jobs_tenant_kind").on(table.tenantId, table.jobKind),
    index("ix_hr_alert_jobs_tenant_active").on(table.tenantId, table.isActive),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-048 · Projects & Contracting cluster (Blueprint v3.0 · CR-18;
// migrations 0100–0103, the W-8 foundation wave, 2026-11-20). The
// contracting world lands AROUND the frozen six-column `projects`
// substrate (D-01: extended, never replaced — the journal-line project
// dimension is INV-033's reconciliation target and stays untouched).
// Eleven tenant tables + the WBS dimension on crm_time_entries; the
// IAS-23 rate register is the settings-plane config registration
// (D-02's "config row" — NOT a table; settings-schema.ts owns it).

/** PHASE-048 (T-01, migration 0100 — D-03/BR-095): the WBS tree — the
 * parent link and the single-predecessor dependency edge (the 047 D-09
 * org-tree precedent: cycle safety is the pure detectCycle unit at the
 * engine, validation at write time, the API the only move path), the
 * milestone flag (zero-duration), the weight and percent_complete (the
 * weighted rollup is RECOMPUTED FROM THE LEAVES on every read of the
 * aggregate — never a stored stale sum). Planning data: DELETE granted
 * (the typed service guards own the tree lifecycles). */
export const projectWbsTasks = pgTable(
  "project_wbs_tasks",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    projectId: uuid("project_id").notNull(),
    parentTaskId: uuid("parent_task_id"),
    predecessorTaskId: uuid("predecessor_task_id"),
    wbsCode: text("wbs_code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    isMilestone: boolean("is_milestone").notNull().default(false),
    startDate: date("start_date"),
    endDate: date("end_date"),
    weight: numeric("weight", { precision: 7, scale: 4 }),
    percentComplete: numeric("percent_complete", { precision: 5, scale: 2 })
      .notNull()
      .default("0"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_project_wbs_tasks_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_project_wbs_tasks_tenant_project_code").on(
      table.tenantId,
      table.projectId,
      table.wbsCode,
    ),
    index("ix_project_wbs_tasks_tenant_project").on(table.tenantId, table.projectId),
    index("ix_project_wbs_tasks_tenant_parent").on(
      table.tenantId,
      table.projectId,
      table.parentTaskId,
    ),
    index("ix_project_wbs_tasks_tenant_predecessor")
      .on(table.tenantId, table.predecessorTaskId)
      .where(sql`${table.predecessorTaskId} IS NOT NULL`),
  ],
);

/** PHASE-048 (T-06, migration 0101 — D-04/PR-01): the project cost-plan
 * header — the DRAFT→APPROVED→CLOSED lifecycle (approval precedes every
 * EVM effect: PV reads the APPROVED curve). NO delete (the 028 budgets
 * precedent: the approved curve is the variance truth). */
export const projectBudgets = pgTable(
  "project_budgets",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    projectId: uuid("project_id").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    status: text("status").notNull().default("DRAFT"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_project_budgets_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_project_budgets_tenant_project_name").on(
      table.tenantId,
      table.projectId,
      table.name,
    ),
    index("ix_project_budgets_tenant_project_status").on(
      table.tenantId,
      table.projectId,
      table.status,
    ),
  ],
);

/** PHASE-048 (T-06, migration 0101 — D-04): the cost curve's cells — one
 * row per (budget × cost type LABOR/MATERIAL/SUBCONTRACT/OVERHEAD × WBS
 * node × period window); ADR-0009 money, never binary float. DELETE
 * granted for the DRAFT bulk-replace path (the 028 budget_lines
 * precedent — the service never deletes a non-DRAFT parent's lines). */
export const projectBudgetLines = pgTable(
  "project_budget_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    budgetId: uuid("budget_id").notNull(),
    costType: text("cost_type").notNull(),
    wbsTaskId: uuid("wbs_task_id"),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    plannedAmount: numeric("planned_amount", { precision: 19, scale: 4 }).notNull(),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_project_budget_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_project_budget_lines_cell_task")
      .on(
        table.tenantId,
        table.budgetId,
        table.costType,
        table.wbsTaskId,
        table.periodStart,
      )
      .where(sql`${table.wbsTaskId} IS NOT NULL`),
    uniqueIndex("uq_project_budget_lines_cell_project")
      .on(table.tenantId, table.budgetId, table.costType, table.periodStart)
      .where(sql`${table.wbsTaskId} IS NULL`),
    index("ix_project_budget_lines_tenant_budget").on(
      table.tenantId,
      table.budgetId,
      table.costType,
    ),
    index("ix_project_budget_lines_tenant_wbs")
      .on(table.tenantId, table.wbsTaskId)
      .where(sql`${table.wbsTaskId} IS NOT NULL`),
    index("ix_project_budget_lines_tenant_period").on(
      table.tenantId,
      table.periodStart,
      table.periodEnd,
    ),
  ],
);

/** PHASE-048 (T-02, migration 0101 — PR-03): employee or asset × date
 * range × allocation percent (0 < x ≤ 100 per row — the over-allocation
 * WARNING against calendars is the engine's read-side signal, never a
 * write refusal). The asset side targets the fixed-assets register (the
 * CMMS handoff's cross-branch movement context). */
export const projectResourceAllocations = pgTable(
  "project_resource_allocations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    projectId: uuid("project_id").notNull(),
    wbsTaskId: uuid("wbs_task_id"),
    resourceKind: text("resource_kind").notNull(),
    employeeId: uuid("employee_id"),
    assetId: uuid("asset_id"),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    allocationPercent: numeric("allocation_percent", { precision: 5, scale: 2 }).notNull(),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_project_resource_allocations_id_tenant").on(table.id, table.tenantId),
    index("ix_project_resource_allocations_tenant_project").on(
      table.tenantId,
      table.projectId,
      table.startDate,
      table.endDate,
    ),
    index("ix_project_resource_allocations_tenant_employee")
      .on(table.tenantId, table.employeeId, table.startDate, table.endDate)
      .where(sql`${table.employeeId} IS NOT NULL`),
    index("ix_project_resource_allocations_tenant_asset")
      .on(table.tenantId, table.assetId, table.startDate, table.endDate)
      .where(sql`${table.assetId} IS NOT NULL`),
  ],
);

/** PHASE-048 (T-03, migration 0102 — D-07/BR-094/G-58): the contract's
 * scope/price/schedule deltas — INERT UNTIL APPROVED (the CHECK pins
 * effect_applied_at to the APPROVED state; the approval gate precedes
 * any budget, billing or contract-value effect); G-58's exactly-once
 * stamp. price_delta is SIGNED (a credit-side change order is legal).
 * Evidence discipline: no DELETE (REJECTED stays readable). */
export const changeOrders = pgTable(
  "change_orders",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    projectId: uuid("project_id").notNull(),
    coNo: text("co_no"),
    title: text("title").notNull(),
    titleAr: text("title_ar"),
    scopeDelta: text("scope_delta"),
    scopeDeltaAr: text("scope_delta_ar"),
    priceDelta: numeric("price_delta", { precision: 19, scale: 4 }).notNull(),
    scheduleDeltaDays: integer("schedule_delta_days"),
    status: text("status").notNull().default("DRAFT"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    submittedBy: uuid("submitted_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    rejectedAt: timestamp("rejected_at", { withTimezone: true, mode: "string" }),
    rejectedBy: uuid("rejected_by"),
    rejectionReason: text("rejection_reason"),
    effectAppliedAt: timestamp("effect_applied_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_change_orders_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_change_orders_tenant_project_no").on(
      table.tenantId,
      table.projectId,
      table.coNo,
    ),
    index("ix_change_orders_tenant_project_status").on(
      table.tenantId,
      table.projectId,
      table.status,
    ),
    index("ix_change_orders_tenant_effect")
      .on(table.tenantId, table.projectId)
      .where(sql`${table.status} = 'APPROVED'`),
  ],
);

/** PHASE-048 (T-04, migration 0103 — D-08/PR-06, the L2-20 home): the
 * sub contract register — value, currency, retention % (BR-092 per
 * contract — tenant DATA, never a global constant), the period. Master
 * data: DELETE granted (the certificates' RESTRICT edge protects the
 * ones with history). */
export const subcontractorAgreements = pgTable(
  "subcontractor_agreements",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    projectId: uuid("project_id").notNull(),
    partnerId: uuid("partner_id").notNull(),
    agreementNo: text("agreement_no").notNull(),
    title: text("title").notNull(),
    titleAr: text("title_ar"),
    scope: text("scope"),
    agreementValue: numeric("agreement_value", { precision: 19, scale: 4 }).notNull(),
    currencyCode: text("currency_code").notNull(),
    retentionPercent: numeric("retention_percent", { precision: 5, scale: 2 }).notNull(),
    startDate: date("start_date"),
    endDate: date("end_date"),
    status: text("status").notNull().default("DRAFT"),
    activatedAt: timestamp("activated_at", { withTimezone: true, mode: "string" }),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    cancelReason: text("cancel_reason"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_subcontractor_agreements_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_subcontractor_agreements_tenant_project_no").on(
      table.tenantId,
      table.projectId,
      table.agreementNo,
    ),
    index("ix_subcontractor_agreements_tenant_project").on(
      table.tenantId,
      table.projectId,
      table.status,
    ),
    index("ix_subcontractor_agreements_tenant_partner").on(table.tenantId, table.partnerId),
  ],
);

/** PHASE-048 (T-04, migration 0103 — D-08): the sub progress certificate
 * (المستخلص) — cumulative %, this period's gross/retention/net with the
 * arithmetic floor (retention + net = gross). Evidence discipline: no
 * DELETE. The AP purchase linkage (the debit-note/PO chain) is W-11's
 * engine — its stamp columns land additively with that wave. */
export const subcontractorCertificates = pgTable(
  "subcontractor_certificates",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    agreementId: uuid("agreement_id").notNull(),
    certificateNo: text("certificate_no"),
    certificateDate: date("certificate_date").notNull(),
    progressPercent: numeric("progress_percent", { precision: 5, scale: 2 }).notNull(),
    grossValue: numeric("gross_value", { precision: 19, scale: 4 }).notNull(),
    retentionWithheld: numeric("retention_withheld", { precision: 19, scale: 4 }).notNull(),
    netPayable: numeric("net_payable", { precision: 19, scale: 4 }).notNull(),
    status: text("status").notNull().default("DRAFT"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    /** PHASE-048 (W-11, migration 0104 — D-08): the AP linkage's stamp —
     * the journal that drove this certificate's subcontractor purchase
     * obligation into the purchasing chain's AP leg (written
     * in-transaction at approval; single-consumption). */
    apJournalEntryId: uuid("ap_journal_entry_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_subcontractor_certificates_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_subcontractor_certificates_tenant_no").on(
      table.tenantId,
      table.agreementId,
      table.certificateNo,
    ),
    index("ix_subcontractor_certificates_tenant_agreement").on(
      table.tenantId,
      table.agreementId,
      table.certificateDate,
    ),
  ],
);

/** PHASE-048 (T-04, migration 0103 — D-09/G-55/G-56): the ONE retention
 * ledger, BOTH sides — the CUSTOMER row per project (the customer
 * contract's commercial register: contract_value + currency + hold % —
 * the eleven-table inventory ships no standalone contracts table, so
 * the customer-side retention account IS the contract's financial
 * spine) and the SUBCONTRACTOR row per agreement (its terms read from
 * the agreement — one source of truth). Evidence discipline: no
 * DELETE. */
export const retentionAccounts = pgTable(
  "retention_accounts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    projectId: uuid("project_id").notNull(),
    kind: text("kind").notNull(),
    subcontractorAgreementId: uuid("subcontractor_agreement_id"),
    /** PHASE-048 (W-11, migration 0104 — D-09): the contract's CUSTOMER
     * (the register IS the commercial spine — the G-57 invoice's
     * customer and the AR partner stamp's single source of truth). */
    customerId: uuid("customer_id"),
    contractValue: numeric("contract_value", { precision: 19, scale: 4 }),
    currencyCode: text("currency_code"),
    holdPercent: numeric("hold_percent", { precision: 5, scale: 2 }),
    accruedBalance: numeric("accrued_balance", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    releasedAmount: numeric("released_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    takingOverDate: date("taking_over_date"),
    defectLiabilityDate: date("defect_liability_date"),
    status: text("status").notNull().default("ACTIVE"),
    releasedAt: timestamp("released_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_retention_accounts_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_retention_accounts_tenant_project_customer")
      .on(table.tenantId, table.projectId)
      .where(sql`${table.kind} = 'CUSTOMER'`),
    uniqueIndex("uq_retention_accounts_tenant_agreement_sub")
      .on(table.tenantId, table.subcontractorAgreementId)
      .where(sql`${table.kind} = 'SUBCONTRACTOR'`),
    index("ix_retention_accounts_tenant_project").on(
      table.tenantId,
      table.projectId,
      table.kind,
    ),
  ],
);

/** PHASE-048 (T-04, migration 0103 — D-10/G-57, the L2-15 home): the
 * customer billing event — PROGRESS/ADVANCE/FINAL, the cumulative %,
 * this certificate's gross/retention/net (the arithmetic floor), the
 * currency snapshot (FX applies at posting per the existing
 * discipline), the approval link, and the generated-invoice stamp
 * (BR-093's ceiling reads the retention account's contract_value + the
 * approved change orders' deltas). Evidence discipline: no DELETE. */
export const progressCertificates = pgTable(
  "progress_certificates",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    projectId: uuid("project_id").notNull(),
    certificateNo: text("certificate_no"),
    certificateDate: date("certificate_date").notNull(),
    kind: text("kind").notNull(),
    cumulativePercent: numeric("cumulative_percent", { precision: 5, scale: 2 }).notNull(),
    grossValue: numeric("gross_value", { precision: 19, scale: 4 }).notNull(),
    retentionAmount: numeric("retention_amount", { precision: 19, scale: 4 }).notNull(),
    netValue: numeric("net_value", { precision: 19, scale: 4 }).notNull(),
    currencyCode: text("currency_code").notNull(),
    status: text("status").notNull().default("DRAFT"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    submittedBy: uuid("submitted_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    voidedAt: timestamp("voided_at", { withTimezone: true, mode: "string" }),
    voidReason: text("void_reason"),
    salesInvoiceId: uuid("sales_invoice_id"),
    /** PHASE-048 (W-11, migration 0104 — D-10): the customer-advance
     * amortization state (the G-33 mirror — 0053's applied_amount law):
     * Σ what later certificates' apply legs absorbed from THIS advance. */
    advanceAppliedAmount: numeric("advance_applied_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_progress_certificates_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_progress_certificates_tenant_no").on(
      table.tenantId,
      table.projectId,
      table.certificateNo,
    ),
    index("ix_progress_certificates_tenant_project").on(
      table.tenantId,
      table.projectId,
      table.certificateDate,
    ),
    index("ix_progress_certificates_tenant_ceiling")
      .on(table.tenantId, table.projectId)
      .where(sql`${table.status} = 'APPROVED'`),
  ],
);

/** PHASE-048 (T-04, migration 0103 — D-12/BR-096): the dispatch board's
 * row ON THE EXISTING service_orders (never a new order surface) — the
 * NEW→SCHEDULED→DISPATCHED→IN_PROGRESS→COMPLETED→CLOSED machine with
 * the stamp law, the technician, the SLA response event (the W-12
 * single-clock service's raw input — is_paused is its state, the pause
 * history and the breach escalation are the engine's), the completion
 * notes (the parts-used record is the service-order line issue path).
 * Evidence discipline: no DELETE (CLOSED is the terminal state). */
export const serviceVisits = pgTable(
  "service_visits",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    serviceOrderId: uuid("service_order_id").notNull(),
    technicianEmployeeId: uuid("technician_employee_id"),
    scheduledStart: timestamp("scheduled_start", { withTimezone: true, mode: "string" }).notNull(),
    scheduledEnd: timestamp("scheduled_end", { withTimezone: true, mode: "string" }).notNull(),
    status: text("status").notNull().default("NEW"),
    dispatchedAt: timestamp("dispatched_at", { withTimezone: true, mode: "string" }),
    firstRespondedAt: timestamp("first_responded_at", { withTimezone: true, mode: "string" }),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "string" }),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    isPaused: boolean("is_paused").notNull().default(false),
    completionNotes: text("completion_notes"),
    completionNotesAr: text("completion_notes_ar"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_service_visits_id_tenant").on(table.id, table.tenantId),
    index("ix_service_visits_tenant_order").on(
      table.tenantId,
      table.serviceOrderId,
      table.status,
    ),
    index("ix_service_visits_tenant_technician")
      .on(table.tenantId, table.technicianEmployeeId, table.scheduledStart)
      .where(sql`${table.technicianEmployeeId} IS NOT NULL`),
    index("ix_service_visits_tenant_window").on(
      table.tenantId,
      table.scheduledStart,
      table.scheduledEnd,
    ),
  ],
);

/** PHASE-048 (T-04, migration 0103 — D-11/R-04, the v3.2/CR-50 addition):
 * the IAS 23 borrowing-costs scope tracking — RIDES the budget lines it
 * capitalizes: the qualifying window slice, the expenditures base, the
 * capitalized/expensed split (ADR-0009 money), the applied-rate
 * snapshot (the register's REQUIRES_VERIFICATION law enforced at the
 * posting — NO rate ships in the schema, red line 5; the register is
 * the settings-plane key projects.ias23_capitalization_rate). Evidence
 * discipline: no DELETE. */
export const ias23Capitalizations = pgTable(
  "ias23_capitalizations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    projectId: uuid("project_id").notNull(),
    budgetLineId: uuid("budget_line_id").notNull(),
    windowStart: date("window_start").notNull(),
    windowEnd: date("window_end").notNull(),
    expendituresAmount: numeric("expenditures_amount", { precision: 19, scale: 4 }).notNull(),
    capitalizedAmount: numeric("capitalized_amount", { precision: 19, scale: 4 }).notNull(),
    expensedAmount: numeric("expensed_amount", { precision: 19, scale: 4 }).notNull(),
    rateSnapshot: numeric("rate_snapshot", { precision: 9, scale: 6 }).notNull(),
    status: text("status").notNull().default("DRAFT"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_ias23_capitalizations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_ias23_capitalizations_line_window").on(
      table.tenantId,
      table.budgetLineId,
      table.windowStart,
    ),
    index("ix_ias23_capitalizations_tenant_project").on(
      table.tenantId,
      table.projectId,
      table.windowStart,
    ),
  ],
);

/** PHASE-049 (T-01, migration 0105 — D-08, BR-097): per-asset preventive
 * plans — trigger CALENDAR (interval days + the recomputed next_due) or
 * METER (the chosen meter + the delta threshold), the XOR shape law, and
 * the generation anchor (the GENERATION's own reading stamp — a back-dated
 * reading never double-triggers; a window already generated never re-arms).
 * Master data (DELETE granted — the typed service guards own the
 * lifecycle; generated orders' plan FK RESTRICT protects the plans with
 * history). */
export const maintenancePlans = pgTable(
  "maintenance_plans",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    assetId: uuid("asset_id").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    description: text("description"),
    descriptionAr: text("description_ar"),
    triggerType: text("trigger_type").notNull(),
    intervalDays: integer("interval_days"),
    nextDueDate: date("next_due_date"),
    meterId: uuid("meter_id"),
    thresholdDelta: numeric("threshold_delta", { precision: 19, scale: 6 }),
    lastAnchorValue: numeric("last_anchor_value", { precision: 19, scale: 6 }),
    lastGeneratedAt: timestamp("last_generated_at", { withTimezone: true, mode: "string" }),
    isActive: boolean("is_active").notNull().default(true),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_maintenance_plans_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_maintenance_plans_tenant_asset_name").on(
      table.tenantId,
      table.assetId,
      table.name,
    ),
    index("ix_maintenance_plans_tenant_asset").on(
      table.tenantId,
      table.assetId,
      table.isActive,
    ),
  ],
);

/** PHASE-049 (T-01, migration 0105 — D-08, BR-098): the preventive plan's
 * checklist steps (seq-ordered, bilingual) carried onto generated work
 * orders with per-step results (the results land with W-17's generation
 * API — the carry-over law); the plan's own rows CASCADE with the plan
 * (the 0101 budget_lines precedent). */
export const maintenancePlanTasks = pgTable(
  "maintenance_plan_tasks",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    planId: uuid("plan_id").notNull(),
    seq: integer("seq").notNull(),
    title: text("title").notNull(),
    titleAr: text("title_ar"),
    instruction: text("instruction"),
    instructionAr: text("instruction_ar"),
    isActive: boolean("is_active").notNull().default(true),
  },
  (table) => [
    uniqueIndex("uq_maintenance_plan_tasks_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_maintenance_plan_tasks_tenant_plan_seq").on(
      table.tenantId,
      table.planId,
      table.seq,
    ),
    index("ix_maintenance_plan_tasks_tenant_plan").on(table.tenantId, table.planId),
  ],
);

/** PHASE-049 (T-01, migration 0105 — D-03, the phase doc's own machine):
 * maintenance work orders — REQUESTED → PLANNED → IN_PROGRESS ↔ ON_HOLD →
 * COMPLETED (forward-only with the pause both-ways law), the problem/
 * solution text, the priority, the assigned technician (an HR READ — 049
 * never writes an HR table), the three cost-leg totals (ADR-0009 money;
 * the cost LINES are W-17's collectors — a cost-lines table would be the
 * D-02-dated +9), the single-use completion stamp, and the BR-097
 * single-open partial unique on generated orders per (asset, plan).
 * Evidence discipline: no DELETE (the order history is the
 * service-history timeline's spine). */
export const maintenanceWorkOrders = pgTable(
  "maintenance_work_orders",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    assetId: uuid("asset_id").notNull(),
    orderNo: text("order_no").notNull(),
    problem: text("problem").notNull(),
    problemAr: text("problem_ar"),
    solution: text("solution"),
    solutionAr: text("solution_ar"),
    priority: text("priority").notNull().default("MEDIUM"),
    technicianEmployeeId: uuid("technician_employee_id"),
    status: text("status").notNull().default("REQUESTED"),
    planId: uuid("plan_id"),
    plannedAt: timestamp("planned_at", { withTimezone: true, mode: "string" }),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "string" }),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    laborTotal: numeric("labor_total", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    partsTotal: numeric("parts_total", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    externalTotal: numeric("external_total", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    journalEntryId: uuid("journal_entry_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_maintenance_work_orders_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_maintenance_work_orders_tenant_no").on(table.tenantId, table.orderNo),
    index("ix_maintenance_work_orders_tenant_asset").on(
      table.tenantId,
      table.assetId,
      table.status,
    ),
    index("ix_maintenance_work_orders_tenant_status").on(table.tenantId, table.status),
    index("ix_maintenance_work_orders_tenant_technician")
      .on(table.tenantId, table.technicianEmployeeId)
      .where(sql`${table.technicianEmployeeId} IS NOT NULL`),
    index("ix_maintenance_work_orders_tenant_plan")
      .on(table.tenantId, table.planId)
      .where(sql`${table.planId} IS NOT NULL`),
    uniqueIndex("uq_maintenance_work_orders_tenant_plan_open")
      .on(table.tenantId, table.assetId, table.planId)
      .where(
        sql`${table.planId} IS NOT NULL AND ${table.status} IN ('REQUESTED', 'PLANNED', 'IN_PROGRESS', 'ON_HOLD')`,
      ),
  ],
);

/** PHASE-049 (T-02, migration 0106 — D-07, FA-F-05): asset meters —
 * HOURS/KM/PRODUCTION/CUSTOM with the unit, the last-reading snapshot
 * (recomputed to the max — a back-dated-but-higher reading is legal) and
 * the R-10 odometer designation (ONE KM-type meter per asset, the partial
 * unique). Master data (DELETE granted; readings' FK RESTRICT protects
 * the meters with history). */
export const assetMeters = pgTable(
  "asset_meters",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    assetId: uuid("asset_id").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    type: text("type").notNull(),
    unit: text("unit").notNull(),
    isOdometer: boolean("is_odometer").notNull().default(false),
    lastValue: numeric("last_value", { precision: 19, scale: 6 })
      .notNull()
      .default("0"),
    lastReadingAt: timestamp("last_reading_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_asset_meters_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_asset_meters_tenant_asset_name").on(
      table.tenantId,
      table.assetId,
      table.name,
    ),
    index("ix_asset_meters_tenant_asset").on(table.tenantId, table.assetId),
    uniqueIndex("uq_asset_meters_tenant_asset_odometer")
      .on(table.tenantId, table.assetId)
      .where(sql`${table.isOdometer}`),
  ],
);

/** PHASE-049 (T-02, migration 0106 — D-07): the readings log — value,
 * effective date, source MANUAL/JOB/IMPORT (JOB carries its work-order
 * link, the XOR gate). The usage views derive from the log, never a
 * stored sum (the BR-089 zero-residue spirit). Evidence discipline: no
 * DELETE. */
export const assetMeterReadings = pgTable(
  "asset_meter_readings",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    meterId: uuid("meter_id").notNull(),
    value: numeric("value", { precision: 19, scale: 6 }).notNull(),
    effectiveDate: date("effective_date").notNull(),
    source: text("source").notNull().default("MANUAL"),
    workOrderId: uuid("work_order_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_asset_meter_readings_id_tenant").on(table.id, table.tenantId),
    index("ix_asset_meter_readings_tenant_meter").on(
      table.tenantId,
      table.meterId,
      table.effectiveDate,
    ),
    index("ix_asset_meter_readings_tenant_work_order")
      .on(table.tenantId, table.workOrderId)
      .where(sql`${table.workOrderId} IS NOT NULL`),
  ],
);

/** PHASE-049 (T-02, migration 0106 — D-05, BR-099): the spare-parts BOM
 * per asset — the item-master FK (discontinued items refuse at BOM save,
 * the W-18 service's typed law). Master data (DELETE granted). */
export const assetSpares = pgTable(
  "asset_spares",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    assetId: uuid("asset_id").notNull(),
    itemId: uuid("item_id").notNull(),
    qty: numeric("qty", { precision: 19, scale: 6 }).notNull(),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_asset_spares_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_asset_spares_tenant_asset_item").on(
      table.tenantId,
      table.assetId,
      table.itemId,
    ),
    index("ix_asset_spares_tenant_asset").on(table.tenantId, table.assetId),
    index("ix_asset_spares_tenant_item").on(table.tenantId, table.itemId),
  ],
);

/** PHASE-049 (T-02, migration 0106 — D-09, FA-F-06): the unguessable
 * signed tag codes — unique per tenant, created/printed stamps; the scan
 * surface resolves through the standard auth + RLS stack (a foreign
 * tenant's scan is a typed 404; a forged code refuses at the signature —
 * W-19's API). Master data (DELETE granted). */
export const assetTags = pgTable(
  "asset_tags",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    assetId: uuid("asset_id").notNull(),
    code: text("code").notNull(),
    printedAt: timestamp("printed_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_asset_tags_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_asset_tags_tenant_code").on(table.tenantId, table.code),
    index("ix_asset_tags_tenant_asset").on(table.tenantId, table.assetId),
  ],
);

/** PHASE-049 (T-03, migration 0107 — D-06, BR-100/G-61): asset transfers
 * between branches — the DRAFT → SUBMITTED → APPROVED/REJECTED ladder
 * with the verdict stamps; on approval the branch flip + the NBV
 * reclassification post in ONE transaction (exactly once, fail-closed
 * until the branch↔account pair is mapped; the asset's own carrying
 * value UNTOUCHED — the branch dimension carries the move). Evidence
 * discipline: no DELETE (REJECTED stays readable). */
export const assetTransfers = pgTable(
  "asset_transfers",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    assetId: uuid("asset_id").notNull(),
    fromBranchId: uuid("from_branch_id").notNull(),
    toBranchId: uuid("to_branch_id").notNull(),
    reason: text("reason").notNull(),
    reasonAr: text("reason_ar"),
    status: text("status").notNull().default("DRAFT"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    submittedBy: uuid("submitted_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    approvedBy: uuid("approved_by"),
    rejectedAt: timestamp("rejected_at", { withTimezone: true, mode: "string" }),
    rejectedBy: uuid("rejected_by"),
    rejectReason: text("reject_reason"),
    journalEntryId: uuid("journal_entry_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_asset_transfers_id_tenant").on(table.id, table.tenantId),
    index("ix_asset_transfers_tenant_asset").on(table.tenantId, table.assetId),
    index("ix_asset_transfers_tenant_status").on(table.tenantId, table.status),
    index("ix_asset_transfers_tenant_to_branch").on(
      table.tenantId,
      table.toBranchId,
      table.status,
    ),
  ],
);

/** PHASE-049 (W-17, migration 0109 — D-03/D-04/D-05, BR-098/G-59/G-60):
 * the work order's cost collectors — ONE line per leg (the per-leg XOR
 * shape law): LABOR (the technician HR-read + hours + the rate SNAPSHOT
 * at line creation — an unset rate is UNPRICED, never a fabricated
 * rate), PARTS (the item + the issuing warehouse + qty; the value is
 * the completion act's own inventory issue, stamped per line — the
 * W-3 provenance), EXTERNAL (the supplier partner + the expected bill —
 * the accrual leg the supplier bill's own posting supersedes). Master
 * data WITH DELETE granted (the typed service refuses every touch after
 * COMPLETION by name — WORK_ORDER_COMPLETED). */
export const maintenanceCostLines = pgTable(
  "maintenance_cost_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    workOrderId: uuid("work_order_id").notNull(),
    lineNo: integer("line_no").notNull(),
    legType: text("leg_type").notNull(),
    employeeId: uuid("employee_id"),
    hours: numeric("hours", { precision: 19, scale: 6 }),
    unitRate: numeric("unit_rate", { precision: 19, scale: 6 }),
    itemId: uuid("item_id"),
    warehouseId: uuid("warehouse_id"),
    qty: numeric("qty", { precision: 19, scale: 6 }),
    partnerId: uuid("partner_id"),
    amount: numeric("amount", { precision: 19, scale: 4 }),
    description: text("description"),
    descriptionAr: text("description_ar"),
    issueUnitCost: numeric("issue_unit_cost", { precision: 19, scale: 6 }),
    issuedAt: timestamp("issued_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_maintenance_cost_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_maintenance_cost_lines_order_line").on(
      table.tenantId,
      table.workOrderId,
      table.lineNo,
    ),
    index("ix_maintenance_cost_lines_tenant_order").on(table.tenantId, table.workOrderId),
    index("ix_maintenance_cost_lines_tenant_item")
      .on(table.tenantId, table.itemId)
      .where(sql`${table.itemId} IS NOT NULL`),
  ],
);

/** PHASE-049 (W-17, migration 0109 — D-08, BR-098): the plan's checklist
 * CARRIED onto generated orders (the seq/title/instruction snapshot at
 * generation — a later plan edit never rewrites a generated order's
 * carried steps) with the per-step results (PASS/FAIL + the note + the
 * recording stamp — the stamp law: result and stamp exist together or
 * not at all). An OPEN step blocks completion; NO DELETE ever (the
 * gate's integrity floor — an open step cannot be deleted to force
 * completion). */
export const maintenanceWorkOrderSteps = pgTable(
  "maintenance_work_order_steps",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    workOrderId: uuid("work_order_id").notNull(),
    sourceTaskId: uuid("source_task_id").notNull(),
    seq: integer("seq").notNull(),
    title: text("title").notNull(),
    titleAr: text("title_ar"),
    instruction: text("instruction"),
    instructionAr: text("instruction_ar"),
    result: text("result"),
    resultNote: text("result_note"),
    resultNoteAr: text("result_note_ar"),
    recordedAt: timestamp("recorded_at", { withTimezone: true, mode: "string" }),
    recordedBy: uuid("recorded_by"),
  },
  (table) => [
    uniqueIndex("uq_maintenance_work_order_steps_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_maintenance_work_order_steps_order_seq").on(
      table.tenantId,
      table.workOrderId,
      table.seq,
    ),
    index("ix_maintenance_work_order_steps_tenant_order").on(
      table.tenantId,
      table.workOrderId,
    ),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-050 quality cluster (migrations 0113–0116; CR-20, the approved
// master plan's D-02 four slots — QMS: specifications + SPC samples,
// NCR/CAPA/complaints, calibration/supplier scores/COA, holds/recall/
// reviews/hazards). Evidence discipline declared per table in the
// migrations' grants: the histories (NCR/CAPA/complaints/calibration/
// COA/holds/recalls/reviews/measurements) carry NO DELETE; the master
// data (specifications, hazard registers) and the rebuildable fold
// (supplier scores) carry the full S/I/U/D.

/** PHASE-050 (T-01, migration 0113 — Q-05, the no-fabrication law):
 * per-item quality specifications — one row per (tenant, item,
 * parameter) with the target value and the UCL/LCL tolerance band; an
 * unset tolerance end is UNTOLERATED, never a fabricated limit; a
 * one-sided band is legal; a both-ends band is real (UCL > LCL). They
 * feed the inspection mapping (W-25), the SPC charts (W-27) and the
 * COA generation (W-27). Master data (DELETE granted — the typed
 * service guards own the lifecycle). */
export const qualitySpecifications = pgTable(
  "quality_specifications",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    itemId: uuid("item_id").notNull(),
    parameter: text("parameter").notNull(),
    parameterAr: text("parameter_ar"),
    unit: text("unit"),
    targetValue: numeric("target_value", { precision: 19, scale: 6 }).notNull(),
    ucl: numeric("ucl", { precision: 19, scale: 6 }),
    lcl: numeric("lcl", { precision: 19, scale: 6 }),
    isActive: boolean("is_active").notNull().default(true),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_quality_specifications_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_quality_specifications_tenant_item_parameter").on(
      table.tenantId,
      table.itemId,
      table.parameter,
    ),
    index("ix_quality_specifications_tenant_item").on(
      table.tenantId,
      table.itemId,
      table.isActive,
    ),
  ],
);

/** PHASE-050 (T-01, migration 0113 — Q-04, D-12): the per-parameter SPC
 * samples — the PURE module's X-bar/R, Cp/Cpk and out-of-control flags
 * (W-27, the unit-first law) draw from these rows; the parameters come
 * from the specifications (no parallel parameter source). Evidence
 * discipline: no DELETE (the measurements are the chart's history). */
export const spcMeasurements = pgTable(
  "spc_measurements",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    specId: uuid("spec_id").notNull(),
    value: numeric("value", { precision: 19, scale: 6 }).notNull(),
    sampledAt: timestamp("sampled_at", { withTimezone: true, mode: "string" }).notNull(),
    source: text("source").notNull().default("MANUAL"),
    batchId: uuid("batch_id"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_spc_measurements_id_tenant").on(table.id, table.tenantId),
    index("ix_spc_measurements_tenant_spec_sampled").on(
      table.tenantId,
      table.specId,
      table.sampledAt,
    ),
    index("ix_spc_measurements_tenant_batch")
      .on(table.tenantId, table.batchId)
      .where(sql`${table.batchId} IS NOT NULL`),
  ],
);

/** PHASE-050 (T-02, migration 0114 — Q-01, BR-102's floor): the
 * non-conformance register — source INSPECTION/PRODUCTION/COMPLAINT/
 * SUPPLIER, severity, affected quantity, disposition; no closure
 * without a disposition (the status/disposition XOR law); the G-62
 * SCRAP write-off stamp (journal_entry_id) exists only on the SCRAP
 * disposition path — the posting itself is W-25's through the REAL
 * engine on the INVENTORY_SHRINKAGE purpose pair (D-05, the 044
 * valuation-ledger precedent). Evidence discipline: no DELETE. */
export const ncrRecords = pgTable(
  "ncr_records",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    ncrNo: text("ncr_no").notNull(),
    source: text("source").notNull(),
    severity: text("severity").notNull().default("MEDIUM"),
    itemId: uuid("item_id").notNull(),
    batchId: uuid("batch_id"),
    inspectionId: uuid("inspection_id"),
    partnerId: uuid("partner_id"),
    problem: text("problem").notNull(),
    problemAr: text("problem_ar"),
    affectedQty: numeric("affected_qty", { precision: 19, scale: 6 }).notNull(),
    status: text("status").notNull().default("OPEN"),
    disposition: text("disposition"),
    dispositionAt: timestamp("disposition_at", { withTimezone: true, mode: "string" }),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    journalEntryId: uuid("journal_entry_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_ncr_records_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_ncr_records_tenant_no").on(table.tenantId, table.ncrNo),
    index("ix_ncr_records_tenant_status").on(table.tenantId, table.status),
    index("ix_ncr_records_tenant_item").on(table.tenantId, table.itemId),
    index("ix_ncr_records_tenant_batch")
      .on(table.tenantId, table.batchId)
      .where(sql`${table.batchId} IS NOT NULL`),
    index("ix_ncr_records_tenant_partner")
      .on(table.tenantId, table.partnerId)
      .where(sql`${table.partnerId} IS NOT NULL`),
    index("ix_ncr_records_tenant_source").on(table.tenantId, table.source),
  ],
);

/** PHASE-050 (T-02, migration 0114 — Q-02, BR-103's floor): the CAPA
 * register — root cause, the actions array with owners and dates, and
 * the effectiveness record required before closure (the due-date half
 * of the gate is the W-26 service's typed refusal); the external
 * service cost carries the G-63 stamp (only with a cost — DR
 * QUALITY_EXPENSE · CR EXTERNAL_ACCRUAL, D-06). Evidence discipline:
 * no DELETE. */
export const capaRecords = pgTable(
  "capa_records",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    capaNo: text("capa_no").notNull(),
    ncrId: uuid("ncr_id"),
    title: text("title").notNull(),
    ownerEmployeeId: uuid("owner_employee_id"),
    rootCause: text("root_cause"),
    rootCauseAt: timestamp("root_cause_at", { withTimezone: true, mode: "string" }),
    actions: jsonb("actions").notNull().default([]),
    dueDate: date("due_date"),
    status: text("status").notNull().default("OPEN"),
    effectiveness: jsonb("effectiveness"),
    externalCost: numeric("external_cost", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    journalEntryId: uuid("journal_entry_id"),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_capa_records_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_capa_records_tenant_no").on(table.tenantId, table.capaNo),
    index("ix_capa_records_tenant_status").on(table.tenantId, table.status),
    index("ix_capa_records_tenant_ncr")
      .on(table.tenantId, table.ncrId)
      .where(sql`${table.ncrId} IS NOT NULL`),
  ],
);

/** PHASE-050 (T-02, migration 0114 — Q-08): the customer-complaint
 * intake — channel, severity, item/batch reference, the NCR link, and
 * the resolution pair stamped together on the resolved paths. Evidence
 * discipline: no DELETE. */
export const complaints = pgTable(
  "complaints",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    complaintNo: text("complaint_no").notNull(),
    channel: text("channel").notNull(),
    severity: text("severity").notNull().default("MEDIUM"),
    customerId: uuid("customer_id").notNull(),
    itemId: uuid("item_id"),
    batchId: uuid("batch_id"),
    ncrId: uuid("ncr_id"),
    subject: text("subject").notNull(),
    details: text("details"),
    detailsAr: text("details_ar"),
    status: text("status").notNull().default("NEW"),
    resolution: text("resolution"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_complaints_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_complaints_tenant_no").on(table.tenantId, table.complaintNo),
    index("ix_complaints_tenant_status").on(table.tenantId, table.status),
    index("ix_complaints_tenant_customer").on(table.tenantId, table.customerId),
    index("ix_complaints_tenant_ncr")
      .on(table.tenantId, table.ncrId)
      .where(sql`${table.ncrId} IS NOT NULL`),
  ],
);

/** PHASE-050 (T-03, migration 0115 — Q-03, the 049 handoff verbatim):
 * calibration records — the instrument IS an asset (the composite FK
 * binds the asset card and the service-history timeline); the due date
 * is the quality-calibration-due sweep's own anchor (W-26); the
 * external cost carries the G-63 stamp. Evidence discipline: no
 * DELETE (the calibration history is the instrument's own record). */
export const calibrationRecords = pgTable(
  "calibration_records",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    calibrationNo: text("calibration_no").notNull(),
    assetId: uuid("asset_id").notNull(),
    standardUsed: text("standard_used").notNull(),
    result: text("result").notNull(),
    calibratedAt: timestamp("calibrated_at", { withTimezone: true, mode: "string" }).notNull(),
    dueDate: date("due_date").notNull(),
    providerId: uuid("provider_id"),
    certificateRef: text("certificate_ref"),
    externalCost: numeric("external_cost", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    journalEntryId: uuid("journal_entry_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_calibration_records_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_calibration_records_tenant_no").on(table.tenantId, table.calibrationNo),
    index("ix_calibration_records_tenant_asset").on(
      table.tenantId,
      table.assetId,
      table.calibratedAt,
    ),
    index("ix_calibration_records_tenant_due").on(table.tenantId, table.dueDate),
  ],
);

/** PHASE-050 (T-03, migration 0115 — Q-06, D-13): the supplier quality
 * rolling fold — one row per (tenant, supplier, period start) built
 * from NCRs (SUPPLIER source), rejections and delivery performance;
 * the 038 scorecards READ these rows through the documented feed
 * contract, never re-compute. Rebuildable derived data (full grants). */
export const supplierQualityScores = pgTable(
  "supplier_quality_scores",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    partnerId: uuid("partner_id").notNull(),
    periodStart: date("period_start").notNull(),
    ncrCount: integer("ncr_count").notNull().default(0),
    rejectionCount: integer("rejection_count").notNull().default(0),
    onTimeDeliveries: integer("on_time_deliveries").notNull().default(0),
    totalDeliveries: integer("total_deliveries").notNull().default(0),
    score: numeric("score", { precision: 5, scale: 2 }).notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_supplier_quality_scores_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_supplier_quality_scores_tenant_partner_period").on(
      table.tenantId,
      table.partnerId,
      table.periodStart,
    ),
    index("ix_supplier_quality_scores_tenant_period").on(table.tenantId, table.periodStart),
    index("ix_supplier_quality_scores_tenant_partner").on(table.tenantId, table.partnerId),
  ],
);

/** PHASE-050 (T-03, migration 0115 — Q-07, BR-104): the generated
 * certificate of analysis (COA) or conformity (COC) — the frozen
 * parameter snapshot array (the gate at generation: every parameter
 * within tolerance or carrying an accepted-deviation NCR reference);
 * the bilingual print (W-29) reads this array VERBATIM — never
 * recomputed. Evidence discipline: no DELETE. */
export const coaDocuments = pgTable(
  "coa_documents",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    docNo: text("doc_no").notNull(),
    docType: text("doc_type").notNull(),
    itemId: uuid("item_id").notNull(),
    batchId: uuid("batch_id"),
    inspectionId: uuid("inspection_id"),
    parameters: jsonb("parameters").notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true, mode: "string" }).notNull(),
    issuedBy: uuid("issued_by"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_coa_documents_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_coa_documents_tenant_no").on(table.tenantId, table.docNo),
    index("ix_coa_documents_tenant_item").on(table.tenantId, table.itemId, table.issuedAt),
    index("ix_coa_documents_tenant_batch")
      .on(table.tenantId, table.batchId)
      .where(sql`${table.batchId} IS NOT NULL`),
  ],
);

/** PHASE-050 (T-04, migration 0116 — Q-09, INV-035/BR-101): the batch
 * quality holds — one ACTIVE hold per batch (the partial unique); the
 * shared blocking validation service (W-28) is the ONLY gate reading it
 * on every issue/ship path, server-side only; release requires the
 * disposition-linked record (the NCR link + the note). Evidence
 * discipline: no DELETE (the hold history is the INV-035 audit
 * trail). */
export const batchQualityHolds = pgTable(
  "batch_quality_holds",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    batchId: uuid("batch_id").notNull(),
    reason: text("reason").notNull(),
    ncrId: uuid("ncr_id"),
    status: text("status").notNull().default("ACTIVE"),
    heldAt: timestamp("held_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    releasedAt: timestamp("released_at", { withTimezone: true, mode: "string" }),
    releaseNote: text("release_note"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_batch_quality_holds_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_batch_quality_holds_tenant_batch_active")
      .on(table.tenantId, table.batchId)
      .where(sql`${table.status} = 'ACTIVE'`),
    index("ix_batch_quality_holds_tenant_batch").on(
      table.tenantId,
      table.batchId,
      table.status,
    ),
  ],
);

/** PHASE-050 (T-04, migration 0116 — Q-09/Q-12, D-14): the recall
 * drill's RECORD (distinct from the drill's live query on the
 * batch/serial ledger) — the initiated/executed/closed ladder with the
 * frozen scope + affected-customers snapshots at execution. Evidence
 * discipline: no DELETE. */
export const recallRegistry = pgTable(
  "recall_registry",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    recallNo: text("recall_no").notNull(),
    batchId: uuid("batch_id").notNull(),
    reason: text("reason").notNull(),
    status: text("status").notNull().default("INITIATED"),
    initiatedAt: timestamp("initiated_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    executedAt: timestamp("executed_at", { withTimezone: true, mode: "string" }),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    scope: jsonb("scope"),
    affectedCustomers: jsonb("affected_customers"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_recall_registry_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_recall_registry_tenant_no").on(table.tenantId, table.recallNo),
    index("ix_recall_registry_tenant_status").on(table.tenantId, table.status),
    index("ix_recall_registry_tenant_batch").on(table.tenantId, table.batchId),
  ],
);

/** PHASE-050 (T-04, migration 0116 — Q-10, D-15): the quality
 * management review record — the meeting with the indicator pack (the
 * engines' own reads frozen at the meeting, zero recomputation) and
 * the decisions. Evidence discipline: no DELETE. */
export const qualityManagementReviews = pgTable(
  "quality_management_reviews",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    reviewNo: text("review_no").notNull(),
    title: text("title").notNull(),
    heldAt: timestamp("held_at", { withTimezone: true, mode: "string" }).notNull(),
    attendees: jsonb("attendees").notNull().default([]),
    indicatorPack: jsonb("indicator_pack").notNull(),
    decisions: jsonb("decisions").notNull().default([]),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_quality_management_reviews_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_quality_management_reviews_tenant_no").on(
      table.tenantId,
      table.reviewNo,
    ),
    index("ix_quality_management_reviews_tenant_held").on(table.tenantId, table.heldAt),
  ],
);

/** PHASE-050 (T-04, migration 0116 — Q-11, D-15): the HACCP-style
 * hazard register — hazards/CCPs/critical limits/monitoring per
 * process step or item; the food-manufacturing template composes the
 * surface and the tenant owns the critical-limits structure (never
 * hardcoded checklists). Master data (DELETE granted — the tenant's
 * own structure). */
export const hazardRegisters = pgTable(
  "hazard_registers",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    hazard: text("hazard").notNull(),
    hazardAr: text("hazard_ar"),
    category: text("category").notNull(),
    processStep: text("process_step"),
    itemId: uuid("item_id"),
    isCcp: boolean("is_ccp").notNull().default(false),
    criticalLimit: text("critical_limit"),
    criticalLimitAr: text("critical_limit_ar"),
    monitoringProcedure: text("monitoring_procedure"),
    correctiveAction: text("corrective_action"),
    isActive: boolean("is_active").notNull().default(true),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_hazard_registers_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_hazard_registers_tenant_name").on(table.tenantId, table.name),
    index("ix_hazard_registers_tenant_item")
      .on(table.tenantId, table.itemId)
      .where(sql`${table.itemId} IS NOT NULL`),
    index("ix_hazard_registers_tenant_active").on(table.tenantId, table.isActive),
  ],
);

/** PHASE-051 (T-01, migration 0119 — L-01, D-05): the letters of
 * credit register — the G-64 margin/retirement anchor (the margin
 * deposit at issuance, reversed at settlement, through the REAL engine
 * at W-34) with the status ladder and the PO link; the expiry pair is
 * BR-105's sweep anchor. Evidence discipline: no DELETE (the
 * trade-finance audit trail). */
export const lettersOfCredit = pgTable(
  "letters_of_credit",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    lcNo: text("lc_no").notNull(),
    purchaseOrderId: uuid("purchase_order_id"),
    currency: varchar("currency", { length: 3 }).notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    marginAmount: numeric("margin_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    issuingBank: text("issuing_bank").notNull(),
    beneficiaryName: text("beneficiary_name").notNull(),
    applicantName: text("applicant_name").notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    expiryDate: date("expiry_date").notNull(),
    status: text("status").notNull().default("DRAFT"),
    marginJournalEntryId: uuid("margin_journal_entry_id"),
    settledAt: timestamp("settled_at", { withTimezone: true, mode: "string" }),
    retirementJournalEntryId: uuid("retirement_journal_entry_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_letters_of_credit_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_letters_of_credit_tenant_no").on(table.tenantId, table.lcNo),
    index("ix_letters_of_credit_tenant_status").on(
      table.tenantId,
      table.status,
      table.expiryDate,
    ),
    index("ix_letters_of_credit_tenant_po")
      .on(table.tenantId, table.purchaseOrderId)
      .where(sql`${table.purchaseOrderId} IS NOT NULL`),
  ],
);

/** PHASE-051 (T-01, migration 0119 — L-01, D-05): the dated typed LC
 * amendments — each amendment exactly one typed dimension
 * (value/validity/documents/other), the typed-change law at the SQL
 * floor. Evidence discipline: no DELETE. */
export const lcAmendments = pgTable(
  "lc_amendments",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    lcId: uuid("lc_id").notNull(),
    amendmentNo: integer("amendment_no").notNull(),
    changeType: text("change_type").notNull(),
    valueFrom: numeric("value_from", { precision: 19, scale: 4 }),
    valueTo: numeric("value_to", { precision: 19, scale: 4 }),
    expiryFrom: date("expiry_from"),
    expiryTo: date("expiry_to"),
    documentsNote: text("documents_note"),
    summary: text("summary"),
    effectiveAt: timestamp("effective_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_lc_amendments_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_lc_amendments_tenant_lc_no").on(
      table.tenantId,
      table.lcId,
      table.amendmentNo,
    ),
    index("ix_lc_amendments_tenant_lc").on(
      table.tenantId,
      table.lcId,
      table.amendmentNo,
    ),
  ],
);

/** PHASE-051 (T-01, migration 0119 — L-01, BR-105): the LC documents
 * checklist — presented/verified with their own stamps and the
 * discrepancy notes the expiry sweep reads (W-34's
 * trade-expiry-sweep, the 0111 pattern). Evidence discipline: no
 * DELETE. */
export const lcDocuments = pgTable(
  "lc_documents",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    lcId: uuid("lc_id").notNull(),
    docType: text("doc_type").notNull(),
    presented: boolean("presented").notNull().default(false),
    presentedAt: timestamp("presented_at", { withTimezone: true, mode: "string" }),
    verified: boolean("verified").notNull().default(false),
    verifiedAt: timestamp("verified_at", { withTimezone: true, mode: "string" }),
    discrepancyNotes: text("discrepancy_notes"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_lc_documents_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_lc_documents_tenant_lc_type").on(
      table.tenantId,
      table.lcId,
      table.docType,
    ),
    index("ix_lc_documents_tenant_lc").on(table.tenantId, table.lcId, table.docType),
  ],
);

/** PHASE-051 (T-01, migration 0119 — L-02, D-21): the documentary
 * collections register — D/P and D/A terms, the documents set, the
 * status ladder and the settlement linkage (the D/A usance floor
 * carries its maturity). Evidence discipline: no DELETE. */
export const documentaryCollections = pgTable(
  "documentary_collections",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    collectionNo: text("collection_no").notNull(),
    purchaseOrderId: uuid("purchase_order_id"),
    termsType: text("terms_type").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    dueDate: date("due_date"),
    documents: jsonb("documents").notNull().default([]),
    status: text("status").notNull().default("OPEN"),
    presentedAt: timestamp("presented_at", { withTimezone: true, mode: "string" }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: "string" }),
    paidAt: timestamp("paid_at", { withTimezone: true, mode: "string" }),
    settledAt: timestamp("settled_at", { withTimezone: true, mode: "string" }),
    settlementRef: text("settlement_ref"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_documentary_collections_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_documentary_collections_tenant_no").on(
      table.tenantId,
      table.collectionNo,
    ),
    index("ix_documentary_collections_tenant_status").on(
      table.tenantId,
      table.status,
      table.dueDate,
    ),
    index("ix_documentary_collections_tenant_po")
      .on(table.tenantId, table.purchaseOrderId)
      .where(sql`${table.purchaseOrderId} IS NOT NULL`),
  ],
);

/** PHASE-051 (T-02, migration 0120 — L-03, D-10/D-16): the
 * tenant-extensible Incoterms registry — the ownership matrix as
 * registry data (carriage/insurance/clearance/duty); the 2020 seed
 * (0122 §6) carries the accuracy disclaimer on every starter row (the
 * tenant owns the final classification). Master data: DELETE granted
 * (the tenant's own registry). */
export const incoterms = pgTable(
  "incoterms",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull(),
    carriageBySeller: boolean("carriage_by_seller").notNull(),
    insuranceBySeller: boolean("insurance_by_seller").notNull(),
    exportClearanceBySeller: boolean("export_clearance_by_seller").notNull(),
    importClearanceBySeller: boolean("import_clearance_by_seller").notNull(),
    importDutyBySeller: boolean("import_duty_by_seller").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_incoterms_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_incoterms_tenant_code").on(table.tenantId, table.code),
    index("ix_incoterms_tenant_active").on(table.tenantId, table.isActive, table.code),
  ],
);

/** PHASE-051 (T-02, migration 0120 — L-04/L-13, D-14): the multimodal
 * transport document — THE SHIPMENT'S OWN ANCHOR (the declared
 * interpretation: the fourteen-table budget has no separate shipments
 * table; the B/L's carriage contract is the shipment's identity — the
 * tracking events link it, the commercial links keep the acceptance #8
 * chain navigable). The shipment_status column is the tracking fold's
 * driven surface (W-36's pure module, the monotone ladder). Evidence
 * discipline: no DELETE. */
export const billsOfLading = pgTable(
  "bills_of_lading",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    blNo: text("bl_no").notNull(),
    docType: text("doc_type").notNull(),
    carrierName: text("carrier_name").notNull(),
    portOfLoading: text("port_of_loading"),
    portOfDischarge: text("port_of_discharge"),
    containerRefs: jsonb("container_refs"),
    purchaseOrderId: uuid("purchase_order_id"),
    deliveryNoteId: uuid("delivery_note_id"),
    shipmentStatus: text("shipment_status").notNull().default("BOOKED"),
    issuedAt: timestamp("issued_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_bills_of_lading_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_bills_of_lading_tenant_no").on(table.tenantId, table.blNo),
    index("ix_bills_of_lading_tenant_status").on(
      table.tenantId,
      table.shipmentStatus,
      table.issuedAt,
    ),
    index("ix_bills_of_lading_tenant_po")
      .on(table.tenantId, table.purchaseOrderId)
      .where(sql`${table.purchaseOrderId} IS NOT NULL`),
    index("ix_bills_of_lading_tenant_dn")
      .on(table.tenantId, table.deliveryNoteId)
      .where(sql`${table.deliveryNoteId} IS NOT NULL`),
  ],
);

/** PHASE-051 (T-02, migration 0120 — L-05): the packing lists — the
 * shipment/receipt link with the line-level pack shapes (a jsonb
 * array, the 050 CAPA actions precedent: the fourteen-table budget has
 * no child table) and the fold-driven shipment_status mirror.
 * Evidence discipline: no DELETE. */
export const packingLists = pgTable(
  "packing_lists",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    plNo: text("pl_no").notNull(),
    billOfLadingId: uuid("bill_of_lading_id"),
    receiptId: uuid("receipt_id"),
    lines: jsonb("lines").notNull().default([]),
    shipmentStatus: text("shipment_status").notNull().default("BOOKED"),
    issuedAt: timestamp("issued_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_packing_lists_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_packing_lists_tenant_no").on(table.tenantId, table.plNo),
    index("ix_packing_lists_tenant_bl")
      .on(table.tenantId, table.billOfLadingId)
      .where(sql`${table.billOfLadingId} IS NOT NULL`),
    index("ix_packing_lists_tenant_receipt")
      .on(table.tenantId, table.receiptId)
      .where(sql`${table.receiptId} IS NOT NULL`),
  ],
);

/** PHASE-051 (T-02, migration 0120 + 0121 §6 — L-09/L-10, D-13): the
 * chamber-format bilingual certificates — ORIGIN and CONFORMITY ride
 * the same table as a doc type (the 050 COA one-table-two-types law);
 * THE FROZEN SNAPSHOT: the print's own data frozen at issuance — a
 * later declaration PATCH never moves a stored certificate (the W-39
 * print surface renders it VERBATIM through the bi() builder
 * EXCLUSIVELY). Evidence discipline: no DELETE (an issued certificate
 * is immutable history). */
export const certificatesOfOrigin = pgTable(
  "certificates_of_origin",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    certificateNo: text("certificate_no").notNull(),
    certType: text("cert_type").notNull(),
    billOfLadingId: uuid("bill_of_lading_id"),
    declarationId: uuid("declaration_id"),
    snapshot: jsonb("snapshot").notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    issuedBy: uuid("issued_by"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_certificates_of_origin_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_certificates_of_origin_tenant_no").on(
      table.tenantId,
      table.certificateNo,
    ),
    index("ix_certificates_of_origin_tenant_issued").on(
      table.tenantId,
      table.issuedAt,
    ),
    index("ix_certificates_of_origin_tenant_bl")
      .on(table.tenantId, table.billOfLadingId)
      .where(sql`${table.billOfLadingId} IS NOT NULL`),
  ],
);

/** PHASE-051 (T-03, migration 0121 — L-06, D-06/D-07): the customs
 * declarations register — the status ladder whose COMPLETED rung is
 * INV-036's own floor (a customs-duty landed-cost allocation on an
 * import receipt REQUIRES a completed declaration reference); the
 * duties flow into the EXISTING landed-cost allocation at W-37
 * (G-65, through the REAL LandedCostsService VERBATIM). The
 * shipment_status mirror is the tracking fold's driven surface.
 * Evidence discipline: no DELETE (the customs audit trail). */
export const customsDeclarations = pgTable(
  "customs_declarations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    declarationNo: text("declaration_no").notNull(),
    declarationType: text("declaration_type").notNull(),
    customsOffice: text("customs_office").notNull(),
    status: text("status").notNull().default("DRAFT"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: "string" }),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    receiptId: uuid("receipt_id"),
    purchaseOrderId: uuid("purchase_order_id"),
    billOfLadingId: uuid("bill_of_lading_id"),
    shipmentStatus: text("shipment_status").notNull().default("BOOKED"),
    currency: varchar("currency", { length: 3 }).notNull(),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_customs_declarations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_customs_declarations_tenant_no").on(
      table.tenantId,
      table.declarationNo,
    ),
    index("ix_customs_declarations_tenant_status").on(
      table.tenantId,
      table.status,
      table.createdAt,
    ),
    index("ix_customs_declarations_tenant_receipt")
      .on(table.tenantId, table.receiptId)
      .where(sql`${table.receiptId} IS NOT NULL`),
    index("ix_customs_declarations_tenant_po")
      .on(table.tenantId, table.purchaseOrderId)
      .where(sql`${table.purchaseOrderId} IS NOT NULL`),
    index("ix_customs_declarations_tenant_bl")
      .on(table.tenantId, table.billOfLadingId)
      .where(sql`${table.billOfLadingId} IS NOT NULL`),
  ],
);

/** PHASE-051 (T-03, migration 0121 — L-07/L-08, G-65): the
 * declaration's own lines — HS code, origin, quantities, customs
 * value, the TENANT's own duty rates (never seeded, never hardcoded —
 * the no-hardcoded-rates law) and import VAT; every allocated duty
 * ties to its declaration line (INV-036's own demand, the W-37
 * line-level linkage). Evidence discipline: no DELETE. */
export const customsDeclarationLines = pgTable(
  "customs_declaration_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    declarationId: uuid("declaration_id").notNull(),
    lineNo: integer("line_no").notNull(),
    hsCode: text("hs_code").notNull(),
    originCountry: varchar("origin_country", { length: 2 }),
    itemId: uuid("item_id"),
    description: text("description"),
    quantity: numeric("quantity", { precision: 19, scale: 6 }),
    uom: text("uom"),
    customsValue: numeric("customs_value", { precision: 19, scale: 4 }).notNull(),
    dutyRate: numeric("duty_rate", { precision: 9, scale: 6 })
      .notNull()
      .default("0"),
    dutyAmount: numeric("duty_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    importVat: numeric("import_vat", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_customs_declaration_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_customs_declaration_lines_tenant_decl_line").on(
      table.tenantId,
      table.declarationId,
      table.lineNo,
    ),
    index("ix_customs_declaration_lines_tenant_decl").on(
      table.tenantId,
      table.declarationId,
      table.lineNo,
    ),
    index("ix_customs_declaration_lines_tenant_hs").on(
      table.tenantId,
      table.hsCode,
    ),
    index("ix_customs_declaration_lines_tenant_item")
      .on(table.tenantId, table.itemId)
      .where(sql`${table.itemId} IS NOT NULL`),
  ],
);

/** PHASE-051 (T-03, migration 0121 — L-08, D-16): the
 * tenant-extensible HS starter registry — NO duty rates on these rows
 * (a missing HS code is MISSING, never invented; the starter rows
 * carry the accuracy disclaimer; the tenant owns the final
 * classification). Master data: DELETE granted (the tenant's own
 * registry). */
export const hsCodeRegistry = pgTable(
  "hs_code_registry",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    hsCode: text("hs_code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull(),
    note: text("note"),
    noteAr: text("note_ar"),
    isActive: boolean("is_active").notNull().default(true),
  },
  (table) => [
    uniqueIndex("uq_hs_code_registry_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_hs_code_registry_tenant_code").on(table.tenantId, table.hsCode),
    index("ix_hs_code_registry_tenant_active").on(
      table.tenantId,
      table.isActive,
      table.hsCode,
    ),
  ],
);

/** PHASE-051 (T-03, migration 0121 — L-14, D-08): the bonded warehouse
 * moves — the G-66 anchor: IN_BOND transfers carry NO duty (the
 * floor), the RELEASE recognizes the duty EXACTLY ONCE (BR-107's
 * atomic stamps: the duty figure + the journal stamp + the
 * recognition time TOGETHER, requiring the declaration link — the
 * G-65 shape's own source law); the physical transfer rides the REAL
 * movement core at W-38. Evidence discipline: no DELETE. */
export const bondedWarehouseMoves = pgTable(
  "bonded_warehouse_moves",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    moveNo: text("move_no").notNull(),
    moveKind: text("move_kind").notNull(),
    fromWarehouseId: uuid("from_warehouse_id"),
    toWarehouseId: uuid("to_warehouse_id"),
    declarationId: uuid("declaration_id"),
    lines: jsonb("lines").notNull().default([]),
    status: text("status").notNull().default("DRAFT"),
    executedAt: timestamp("executed_at", { withTimezone: true, mode: "string" }),
    dutyAmount: numeric("duty_amount", { precision: 19, scale: 4 }),
    releaseRecognizedAt: timestamp("release_recognized_at", {
      withTimezone: true,
      mode: "string",
    }),
    releaseJournalEntryId: uuid("release_journal_entry_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_bonded_warehouse_moves_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_bonded_warehouse_moves_tenant_no").on(
      table.tenantId,
      table.moveNo,
    ),
    index("ix_bonded_warehouse_moves_tenant_kind").on(
      table.tenantId,
      table.moveKind,
      table.status,
    ),
    index("ix_bonded_warehouse_moves_tenant_declaration")
      .on(table.tenantId, table.declarationId)
      .where(sql`${table.declarationId} IS NOT NULL`),
  ],
);

/** PHASE-051 (T-03, migration 0121 — L-12, D-12): the duty drawback
 * claims — the BR-108 export-evidence gate at the floor (submission
 * requires the linked export evidence: the export declaration OR the
 * export bill of lading); the claim carries NO GL entry by design
 * (the non-ledger-document law — the refund money lands when treasury
 * records it, 053's surface). Evidence discipline: no DELETE. */
export const dutyDrawbackClaims = pgTable(
  "duty_drawback_claims",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    claimNo: text("claim_no").notNull(),
    exportDeclarationId: uuid("export_declaration_id"),
    exportBillOfLadingId: uuid("export_bill_of_lading_id"),
    claimedAmount: numeric("claimed_amount", { precision: 19, scale: 4 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    status: text("status").notNull().default("DRAFT"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    decidedAt: timestamp("decided_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_duty_drawback_claims_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_duty_drawback_claims_tenant_no").on(
      table.tenantId,
      table.claimNo,
    ),
    index("ix_duty_drawback_claims_tenant_status").on(
      table.tenantId,
      table.status,
      table.submittedAt,
    ),
    index("ix_duty_drawback_claims_tenant_declaration")
      .on(table.tenantId, table.exportDeclarationId)
      .where(sql`${table.exportDeclarationId} IS NOT NULL`),
    index("ix_duty_drawback_claims_tenant_bl")
      .on(table.tenantId, table.exportBillOfLadingId)
      .where(sql`${table.exportBillOfLadingId} IS NOT NULL`),
  ],
);

/** PHASE-051 (T-04, migration 0122 — L-11, D-14): the carrier milestone
 * log per shipment (anchored on the bill of lading — the shipment's
 * identity, the declared interpretation): booked → departed →
 * arrived → cleared → delivered; the optional declaration link drives
 * the customs leg's fold mirror. THE MONOTONE LADDER is W-36's pure
 * module (an event never regresses a document's status); this table
 * is the append-only log. Evidence discipline: no DELETE. */
export const shipmentTrackingEvents = pgTable(
  "shipment_tracking_events",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    billOfLadingId: uuid("bill_of_lading_id").notNull(),
    declarationId: uuid("declaration_id"),
    milestone: text("milestone").notNull(),
    eventAt: timestamp("event_at", { withTimezone: true, mode: "string" }).notNull(),
    carrierRef: text("carrier_ref"),
    location: text("location"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_shipment_tracking_events_id_tenant").on(table.id, table.tenantId),
    index("ix_shipment_tracking_events_tenant_bl").on(
      table.tenantId,
      table.billOfLadingId,
      table.eventAt,
    ),
    index("ix_shipment_tracking_events_tenant_declaration")
      .on(table.tenantId, table.declarationId)
      .where(sql`${table.declarationId} IS NOT NULL`),
    index("ix_shipment_tracking_events_tenant_event_at").on(
      table.tenantId,
      table.eventAt,
    ),
  ],
);

/** PHASE-052 (T-01, migration 0127 — W-01/W-02, D-02/D-05): the tenant
 * workflow definition register — bound to a trigger entity + event (the
 * FOUR exemplar surfaces of D-05's registry, the owner's ruling (ج):
 * manual_journals · purchase_orders · the 048 change orders · the 051
 * duty drawback claims; the mapping law binds each doc type's OWN
 * submit-transition status), the active flag, the entry conditions jsonb
 * (D-06's group shape), the bilingual name, and the origin_policy_id
 * column from birth (the bridge's back-reference; the FK lands at 0130).
 * Evidence discipline: no DELETE (deactivation via the active flag). */
export const workflowDefinitions = pgTable(
  "workflow_definitions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull(),
    triggerEntity: text("trigger_entity").notNull(),
    triggerEvent: text("trigger_event").notNull(),
    active: boolean("active").notNull().default(true),
    conditions: jsonb("conditions").notNull().default(sql`'{"all":[]}'::jsonb`),
    originPolicyId: uuid("origin_policy_id"),
  },
  (table) => [
    uniqueIndex("uq_workflow_definitions_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_workflow_definitions_tenant_name").on(table.tenantId, table.name),
    index("ix_workflow_definitions_tenant_trigger").on(
      table.tenantId,
      table.triggerEntity,
      table.triggerEvent,
      table.active,
    ),
  ],
);

/** PHASE-052 (T-01, migration 0127 — W-02/W-05, D-02): the ordered
 * workflow steps — the APPROVAL/NOTIFICATION/TASK type (the W-10 scope:
 * the three ONLY), the ROLE/USER/FIELD/FORMULA assignee rule, the branch
 * conditions jsonb (D-06's operands: amount thresholds / department /
 * the PHASE-036 custom fields), the per-step sla_hours, the bilingual
 * label. The (tenant, definition, order) uniqueness is the form-first
 * editor's own floor (D-14). Evidence discipline: no DELETE. */
export const workflowSteps = pgTable(
  "workflow_steps",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    definitionId: uuid("definition_id").notNull(),
    stepOrder: integer("step_order").notNull(),
    stepType: text("step_type").notNull(),
    assigneeRule: text("assignee_rule").notNull(),
    assigneeValue: text("assignee_value").notNull(),
    conditions: jsonb("conditions").notNull().default(sql`'{"all":[]}'::jsonb`),
    slaHours: integer("sla_hours"),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull(),
  },
  (table) => [
    uniqueIndex("uq_workflow_steps_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_workflow_steps_tenant_definition_order").on(
      table.tenantId,
      table.definitionId,
      table.stepOrder,
    ),
    index("ix_workflow_steps_tenant_definition").on(
      table.tenantId,
      table.definitionId,
      table.stepOrder,
    ),
  ],
);

/** PHASE-052 (T-01, migration 0128 — W-07, D-02/D-13): the workflow
 * instances — one per triggered document: the entity reference (the same
 * closed four-member registry), the immutable definition SNAPSHOT jsonb
 * captured at trigger time (a definition edited after trigger never
 * rewrites a live instance), the current-step pointer, the terminal
 * state + stamp (INV-037's floor). ONE ACTIVE CHAIN PER DOCUMENT — the
 * partial unique; terminal instances stand as the frozen history.
 * Evidence discipline: no DELETE. */
export const workflowInstances = pgTable(
  "workflow_instances",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    definitionId: uuid("definition_id").notNull(),
    triggerEntity: text("trigger_entity").notNull(),
    triggerEntityId: uuid("trigger_entity_id").notNull(),
    definitionSnapshot: jsonb("definition_snapshot").notNull(),
    currentStepOrder: integer("current_step_order"),
    status: text("status").notNull().default("ACTIVE"),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_workflow_instances_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_workflow_instances_live_doc")
      .on(table.tenantId, table.triggerEntity, table.triggerEntityId)
      .where(sql`${table.status} = 'ACTIVE'`),
    index("ix_workflow_instances_tenant_definition").on(table.tenantId, table.definitionId),
    index("ix_workflow_instances_tenant_doc").on(
      table.tenantId,
      table.triggerEntity,
      table.triggerEntityId,
    ),
  ],
);

/** PHASE-052 (T-01, migration 0128 — W-07/W-08, D-11/D-13, PP-17): the
 * per-step instances — the PENDING/APPROVED/REJECTED/SKIPPED/DELEGATED
 * ladder with the resolved assignee, the delegated_to provenance, the
 * acted_at/acted_by pair, the comment, and the SLA due floor: the
 * complete step-history record the timeline renders. The TASK steps ARE
 * these rows (no seventh table). Evidence discipline: no DELETE. */
export const workflowStepInstances = pgTable(
  "workflow_step_instances",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    instanceId: uuid("instance_id").notNull(),
    stepOrder: integer("step_order").notNull(),
    stepType: text("step_type").notNull(),
    assigneeUserId: uuid("assignee_user_id").notNull(),
    status: text("status").notNull().default("PENDING"),
    delegatedTo: uuid("delegated_to"),
    actedAt: timestamp("acted_at", { withTimezone: true, mode: "string" }),
    actedBy: uuid("acted_by"),
    comment: text("comment"),
    dueAt: timestamp("due_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_workflow_step_instances_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_workflow_step_instances_tenant_instance_order").on(
      table.tenantId,
      table.instanceId,
      table.stepOrder,
    ),
    index("ix_workflow_step_instances_tenant_assignee").on(
      table.tenantId,
      table.assigneeUserId,
      table.status,
    ),
    index("ix_workflow_step_instances_tenant_due")
      .on(table.tenantId, table.status, table.dueAt)
      .where(sql`${table.status} IN ('PENDING', 'DELEGATED')`),
  ],
);

/** PHASE-052 (T-01, migration 0129 — W-03, D-07): the absence delegation
 * windows — from→to users, the module/entity/all scope pair, the window
 * bounds; the active windows re-route PENDING steps at act time. The
 * windows are tenant DATA (the BR-055 family — the engine never invents
 * an assignee). Evidence discipline: no DELETE. */
export const delegations = pgTable(
  "delegations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    fromUserId: uuid("from_user_id").notNull(),
    toUserId: uuid("to_user_id").notNull(),
    scopeKind: text("scope_kind").notNull(),
    scopeValue: text("scope_value"),
    startsAt: timestamp("starts_at", { withTimezone: true, mode: "string" }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true, mode: "string" }).notNull(),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_delegations_id_tenant").on(table.id, table.tenantId),
    index("ix_delegations_tenant_from").on(
      table.tenantId,
      table.fromUserId,
      table.startsAt,
      table.endsAt,
    ),
  ],
);

/** PHASE-052 (T-01, migration 0129 — W-05/W-06, D-08): the SLA-breach
 * escalation events — the reassign/add-level/notification actions and
 * the recurring reminders, ONE per step + kind + day (the structural
 * dedupe at the floor, the 0111/0123 axes law). The sweep itself is
 * W-45's engine; this table is its append-only evidence. Evidence
 * discipline: no DELETE. */
export const escalationEvents = pgTable(
  "escalation_events",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    stepInstanceId: uuid("step_instance_id").notNull(),
    kind: text("kind").notNull(),
    dueDate: date("due_date").notNull(),
    payload: jsonb("payload").notNull().default(sql`'{}'::jsonb`),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_escalation_events_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_escalation_events_dedupe").on(
      table.tenantId,
      table.stepInstanceId,
      table.kind,
      table.dueDate,
    ),
    index("ix_escalation_events_tenant_step").on(table.tenantId, table.stepInstanceId),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-053 — Accounting Depth & Treasury (CR-23; migrations 0132–0142;
// the W-52 foundation wave, 2026-11-30 — the owner's approval dispatch
// §1a): the analytic dimensions + the journal_lines hot-slot extension
// (A-01) · the cost-center closure (A-02) · the FX revaluation engine
// (A-03, G-68) · the partner netting (A-09, G-69) · the intercompany
// vouchers + legs (A-10, G-70) + the IC trade links (R-07) · the
// treasury registers (guarantees/vaults/custody) · the cash-flow
// forecasts · the split-payment allocments · the employee-spend family
// (L1-07/08/09) · the dual-book layer (R-02 — the ruling (د)).
// ---------------------------------------------------------------------------

/** PHASE-053 (T-01, migration 0132; A-01/D-05): the tenant-defined
 * analytic dimension register — the HOT/BAG kind (the four platform
 * hot slots vs the jsonb bag), the values registry list, the bilingual
 * names. Deactivation via the status flag, never deletion. Evidence
 * discipline: no DELETE. */
export const analyticDimensionDefinitions = pgTable(
  "analytic_dimension_definitions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull(),
    kind: text("kind").notNull(),
    hotSlot: text("hot_slot"),
    values: jsonb("values").notNull().default(sql`'[]'::jsonb`),
    status: text("status").notNull().default("ACTIVE"),
  },
  (table) => [
    uniqueIndex("uq_analytic_dimension_definitions_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_analytic_dimension_definitions_tenant_code").on(table.tenantId, table.code),
    index("ix_analytic_dimension_definitions_tenant_kind").on(
      table.tenantId,
      table.kind,
      table.status,
    ),
  ],
);

/** PHASE-053 (T-01, migration 0133; A-02/D-06): the cost-center
 * transitive closure — the ancestor/descendant/depth pairs maintained
 * on write over the existing parentId; the closure IS the materialized
 * snapshot (no second table) the recursive rollup reads. DERIVED
 * cache: DELETE granted (the rebuild's stale-pair removal). */
export const costCenterHierarchies = pgTable(
  "cost_center_hierarchies",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    ancestorId: uuid("ancestor_id").notNull(),
    descendantId: uuid("descendant_id").notNull(),
    depth: integer("depth").notNull(),
  },
  (table) => [
    uniqueIndex("uq_cost_center_hierarchies_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_cost_center_hierarchies_pair").on(
      table.tenantId,
      table.ancestorId,
      table.descendantId,
    ),
    index("ix_cost_center_hierarchies_tenant_descendant").on(
      table.tenantId,
      table.descendantId,
      table.depth,
    ),
    index("ix_cost_center_hierarchies_tenant_ancestor").on(
      table.tenantId,
      table.ancestorId,
      table.depth,
    ),
  ],
);

/** PHASE-053 (T-01, migration 0134; A-03/D-07, G-68): the per-period FX
 * revaluation run register — approval-gated (the trigger registry
 * member fx_revaluation_run), the journal through the golden rules,
 * the auto-reversal pair in the next period; THE DEFAULT-OFF POLICY
 * PRESERVED (the settings key fail-closed). Evidence discipline: no
 * DELETE. */
export const fxRevaluationRuns = pgTable(
  "fx_revaluation_runs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    runNo: text("run_no").notNull(),
    runDate: date("run_date").notNull(),
    fiscalPeriodId: uuid("fiscal_period_id").notNull(),
    reversalPeriodId: uuid("reversal_period_id"),
    status: text("status").notNull().default("DRAFT"),
    journalEntryId: uuid("journal_entry_id"),
    reversalEntryId: uuid("reversal_entry_id"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_fx_revaluation_runs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_fx_revaluation_runs_tenant_no").on(table.tenantId, table.runNo),
    uniqueIndex("uq_fx_revaluation_runs_tenant_period_live")
      .on(table.tenantId, table.fiscalPeriodId)
      .where(sql`${table.status} <> 'CANCELLED'`),
    index("ix_fx_revaluation_runs_tenant_status_date").on(
      table.tenantId,
      table.status,
      table.runDate,
    ),
  ],
);

/** PHASE-053 (T-01, migration 0134; A-03/D-07): the per-account ·
 * per-currency unrealized figures — the balance, the period-end rate,
 * the revalued balance, the net magnitude + direction, the signed
 * hedge offset. Evidence discipline: no DELETE. */
export const fxRevaluationLines = pgTable(
  "fx_revaluation_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    runId: uuid("run_id").notNull(),
    accountId: uuid("account_id").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    balanceBase: numeric("balance_base", { precision: 19, scale: 4 }).notNull(),
    rate: numeric("rate", { precision: 19, scale: 8 }).notNull(),
    revaluedBase: numeric("revalued_base", { precision: 19, scale: 4 }).notNull(),
    unrealizedBase: numeric("unrealized_base", { precision: 19, scale: 4 }).notNull(),
    unrealizedDirection: text("unrealized_direction").notNull(),
    hedgeOffsetBase: numeric("hedge_offset_base", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
  },
  (table) => [
    uniqueIndex("uq_fx_revaluation_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_fx_revaluation_lines_run_account_currency").on(
      table.tenantId,
      table.runId,
      table.accountId,
      table.currencyCode,
    ),
    index("ix_fx_revaluation_lines_tenant_run").on(table.tenantId, table.runId),
    index("ix_fx_revaluation_lines_tenant_account").on(
      table.tenantId,
      table.accountId,
      table.currencyCode,
    ),
  ],
);

/** PHASE-053 (T-01, migration 0134; S-19/DF-55): the FX hedge positions
 * — the notional, the contracted rate, the window, the LONG/SHORT
 * direction — netting into the runs. Evidence discipline: no DELETE. */
export const fxHedgeContracts = pgTable(
  "fx_hedge_contracts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    contractNo: text("contract_no").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    notionalAmount: numeric("notional_amount", { precision: 19, scale: 4 }).notNull(),
    notionalBase: numeric("notional_base", { precision: 19, scale: 4 }).notNull(),
    rate: numeric("rate", { precision: 19, scale: 8 }).notNull(),
    direction: text("direction").notNull(),
    startDate: date("start_date").notNull(),
    maturityDate: date("maturity_date").notNull(),
    counterparty: text("counterparty"),
    status: text("status").notNull().default("ACTIVE"),
    settledRunId: uuid("settled_run_id"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_fx_hedge_contracts_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_fx_hedge_contracts_tenant_no").on(table.tenantId, table.contractNo),
    index("ix_fx_hedge_contracts_tenant_currency_status").on(
      table.tenantId,
      table.currencyCode,
      table.status,
      table.maturityDate,
    ),
  ],
);

/** PHASE-053 (T-01, migration 0135; A-09/D-08, G-69): the AR/AP netting
 * register for dual-role partners — approval-gated (the trigger
 * registry member partner_netting_document), ONE currency per
 * document, G-69's zero-sum floor AT POSTED. Evidence discipline: no
 * DELETE. */
export const partnerNettingDocuments = pgTable(
  "partner_netting_documents",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    docNo: text("doc_no").notNull(),
    partnerId: uuid("partner_id").notNull(),
    entryDate: date("entry_date").notNull(),
    fiscalPeriodId: uuid("fiscal_period_id").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }).notNull().default("1"),
    status: text("status").notNull().default("DRAFT"),
    arApplied: numeric("ar_applied", { precision: 19, scale: 4 }).notNull().default("0"),
    apApplied: numeric("ap_applied", { precision: 19, scale: 4 }).notNull().default("0"),
    journalEntryId: uuid("journal_entry_id"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_partner_netting_documents_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_partner_netting_documents_tenant_no").on(table.tenantId, table.docNo),
    index("ix_partner_netting_documents_tenant_partner_date").on(
      table.tenantId,
      table.partnerId,
      table.entryDate,
    ),
    index("ix_partner_netting_documents_tenant_status").on(table.tenantId, table.status),
  ],
);

/** PHASE-053 (T-01, migration 0135; A-09/D-08): the PAIRED subledger
 * applications — the AR row and its AP counterpart share the pair key,
 * one transaction, both sides; partial application supported (the
 * remaining balances age on). Evidence discipline: no DELETE. */
export const partnerNettingApplications = pgTable(
  "partner_netting_applications",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    nettingDocId: uuid("netting_doc_id").notNull(),
    side: text("side").notNull(),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id").notNull(),
    appliedAmount: numeric("applied_amount", { precision: 19, scale: 4 }).notNull(),
    appliedBase: numeric("applied_base", { precision: 19, scale: 4 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }).notNull().default("1"),
    pairKey: uuid("pair_key").notNull(),
  },
  (table) => [
    uniqueIndex("uq_partner_netting_applications_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_partner_netting_applications_doc_source").on(
      table.tenantId,
      table.nettingDocId,
      table.side,
      table.sourceType,
      table.sourceId,
    ),
    index("ix_partner_netting_applications_tenant_doc_side").on(
      table.tenantId,
      table.nettingDocId,
      table.side,
    ),
    index("ix_partner_netting_applications_tenant_source").on(
      table.tenantId,
      table.sourceType,
      table.sourceId,
    ),
  ],
);

/** PHASE-053 (T-01, migration 0136; A-10/D-09, G-70): the intercompany
 * pair register — the issuing tenant's coordination record with the
 * counterparty reference and the shared correlation key; approval-gated
 * (the trigger registry member intercompany_voucher); both legs post
 * atomically at the pair CAS. Evidence discipline: no DELETE. */
export const intercompanyVouchers = pgTable(
  "intercompany_vouchers",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    voucherNo: text("voucher_no").notNull(),
    counterpartyTenantId: uuid("counterparty_tenant_id").notNull(),
    correlationKey: uuid("correlation_key").notNull(),
    entryDate: date("entry_date").notNull(),
    fiscalPeriodId: uuid("fiscal_period_id").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }).notNull().default("1"),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    amountBase: numeric("amount_base", { precision: 19, scale: 4 }).notNull(),
    status: text("status").notNull().default("DRAFT"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_intercompany_vouchers_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_intercompany_vouchers_tenant_no").on(table.tenantId, table.voucherNo),
    index("ix_intercompany_vouchers_tenant_counterparty_date").on(
      table.tenantId,
      table.counterpartyTenantId,
      table.entryDate,
    ),
    index("ix_intercompany_vouchers_tenant_correlation").on(
      table.tenantId,
      table.correlationKey,
    ),
  ],
);

/** PHASE-053 (T-01, migration 0136; A-10/D-09, G-70): the per-tenant
 * intercompany legs — TENANT-LOCAL rows coordinated by the shared
 * correlation key, mirrored and sign-inverted (IC AP on the issuer,
 * IC AR on the counterparty); the voucher reference on the
 * counterparty's leg is a BARE uuid — ZERO cross-tenant writes.
 * Evidence discipline: no DELETE. */
export const intercompanyVoucherLegs = pgTable(
  "intercompany_voucher_legs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    correlationKey: uuid("correlation_key").notNull(),
    voucherId: uuid("voucher_id").notNull(),
    role: text("role").notNull(),
    side: text("side").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    amountBase: numeric("amount_base", { precision: 19, scale: 4 }).notNull(),
    direction: text("direction").notNull(),
    status: text("status").notNull().default("PENDING"),
    journalEntryId: uuid("journal_entry_id"),
  },
  (table) => [
    uniqueIndex("uq_intercompany_voucher_legs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_intercompany_voucher_legs_tenant_pair_role").on(
      table.tenantId,
      table.correlationKey,
      table.role,
    ),
    index("ix_intercompany_voucher_legs_tenant_correlation").on(
      table.tenantId,
      table.correlationKey,
    ),
    index("ix_intercompany_voucher_legs_tenant_status").on(table.tenantId, table.status),
  ],
);

/** PHASE-053 (T-01, migration 0137; T-03/D-12): the bank guarantees —
 * issue/expiry/margin tracking with the expiry alerts into the
 * notifications system (the EIGHTH standing isolate sweep from W-60).
 * Evidence discipline: no DELETE. */
export const bankGuarantees = pgTable(
  "bank_guarantees",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    guaranteeNo: text("guarantee_no").notNull(),
    kind: text("kind").notNull(),
    beneficiary: text("beneficiary").notNull(),
    issuerBank: text("issuer_bank").notNull(),
    issueDate: date("issue_date").notNull(),
    expiryDate: date("expiry_date").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }).notNull().default("1"),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    marginAmount: numeric("margin_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    status: text("status").notNull().default("ACTIVE"),
    releasedAt: timestamp("released_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_bank_guarantees_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_bank_guarantees_tenant_no").on(table.tenantId, table.guaranteeNo),
    index("ix_bank_guarantees_tenant_status_expiry").on(
      table.tenantId,
      table.status,
      table.expiryDate,
    ),
  ],
);

/** PHASE-053 (T-01, migration 0137; T-07/D-12): the vault registers —
 * the safes with custody assignment. Evidence discipline: no DELETE. */
export const vaultRegisters = pgTable(
  "vault_registers",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull(),
    location: text("location"),
    custodianEmployeeId: uuid("custodian_employee_id"),
    status: text("status").notNull().default("ACTIVE"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_vault_registers_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_vault_registers_tenant_code").on(table.tenantId, table.code),
    index("ix_vault_registers_tenant_status").on(table.tenantId, table.status),
  ],
);

/** PHASE-053 (T-01, migration 0137; T-08/D-12): the vault transactions —
 * the multi-currency cash boxes' IN/OUT movements with the decimal
 * discipline preserved; the movements ride the cash_movements source
 * widening at W-60, never a parallel ledger. Evidence discipline: no
 * DELETE. */
export const vaultTransactions = pgTable(
  "vault_transactions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    vaultId: uuid("vault_id").notNull(),
    direction: text("direction").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }).notNull().default("1"),
    baseAmount: numeric("base_amount", { precision: 19, scale: 4 }).notNull(),
    valueDate: date("value_date").notNull(),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id").notNull(),
    memo: text("memo"),
    memoAr: text("memo_ar"),
  },
  (table) => [
    uniqueIndex("uq_vault_transactions_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_vault_transactions_source_side").on(
      table.tenantId,
      table.sourceType,
      table.sourceId,
      table.vaultId,
      table.direction,
    ),
    index("ix_vault_transactions_tenant_vault_date").on(
      table.tenantId,
      table.vaultId,
      table.valueDate,
    ),
    index("ix_vault_transactions_tenant_source").on(
      table.tenantId,
      table.sourceType,
      table.sourceId,
    ),
  ],
);

/** PHASE-053 (T-01, migration 0137; T-11/D-12): the employee
 * custody/advance documents — issued from treasury, settled against
 * the expense documents; the travel advances ride the 038 pattern (the
 * custody_kind TRAVEL_ADVANCE class). Evidence discipline: no DELETE. */
export const custodyDocuments = pgTable(
  "custody_documents",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    docNo: text("doc_no").notNull(),
    employeeId: uuid("employee_id").notNull(),
    custodyKind: text("custody_kind").notNull().default("CUSTODY"),
    issuedDate: date("issued_date").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }).notNull().default("1"),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    settledAmount: numeric("settled_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    status: text("status").notNull().default("OPEN"),
    journalEntryId: uuid("journal_entry_id"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_custody_documents_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_custody_documents_tenant_no").on(table.tenantId, table.docNo),
    index("ix_custody_documents_tenant_employee_date").on(
      table.tenantId,
      table.employeeId,
      table.issuedDate,
    ),
    index("ix_custody_documents_tenant_status_kind").on(
      table.tenantId,
      table.status,
      table.custodyKind,
    ),
  ],
);

/** PHASE-053 (T-01, migration 0138; A-08/D-11): the cash-flow forecast
 * documents — assembled from the AR/AP aging, the recurring entries,
 * and the budget schedules; a forecast never posts. Working-document
 * class: DELETE granted (the DRAFT cleanup). */
export const cashFlowForecasts = pgTable(
  "cash_flow_forecasts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    asOf: date("as_of").notNull(),
    horizonEnd: date("horizon_end").notNull(),
    baseCurrency: varchar("base_currency", { length: 3 }).notNull(),
    status: text("status").notNull().default("DRAFT"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_cash_flow_forecasts_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_cash_flow_forecasts_tenant_name").on(table.tenantId, table.name),
    index("ix_cash_flow_forecasts_tenant_as_of").on(table.tenantId, table.asOf, table.status),
  ],
);

/** PHASE-053 (T-01, migration 0138; D-11): the forecast lines — the
 * bucket-dated assembly substrate across the three feeds with the
 * per-currency magnitudes. Working-document class: DELETE granted. */
export const cashFlowForecastLines = pgTable(
  "cash_flow_forecast_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    forecastId: uuid("forecast_id").notNull(),
    bucketDate: date("bucket_date").notNull(),
    sourceKind: text("source_kind").notNull(),
    sourceRef: text("source_ref"),
    direction: text("direction").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }).notNull().default("1"),
    baseAmount: numeric("base_amount", { precision: 19, scale: 4 }).notNull(),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_cash_flow_forecast_lines_id_tenant").on(table.id, table.tenantId),
    index("ix_cash_flow_forecast_lines_tenant_forecast_date").on(
      table.tenantId,
      table.forecastId,
      table.bucketDate,
    ),
    index("ix_cash_flow_forecast_lines_tenant_kind").on(table.tenantId, table.sourceKind),
  ],
);

/** PHASE-053 (T-01, migration 0139; T-13): the split-payment allocments
 * — the tender allocations across paying documents with the
 * card/gateway reference the settlement statements reconcile by.
 * Evidence discipline: no DELETE. */
export const splitPaymentAllocments = pgTable(
  "split_payment_allocments",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id").notNull(),
    tender: text("tender").notNull(),
    cashAccountId: uuid("cash_account_id").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }).notNull().default("1"),
    baseAmount: numeric("base_amount", { precision: 19, scale: 4 }).notNull(),
    reference: text("reference"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_split_payment_allocments_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_split_payment_allocments_doc_tender_account").on(
      table.tenantId,
      table.sourceType,
      table.sourceId,
      table.tender,
      table.cashAccountId,
    ),
    index("ix_split_payment_allocments_tenant_source").on(
      table.tenantId,
      table.sourceType,
      table.sourceId,
    ),
    index("ix_split_payment_allocments_tenant_tender_reference")
      .on(table.tenantId, table.tender, table.reference)
      .where(sql`${table.reference} IS NOT NULL`),
  ],
);

/** PHASE-053 (T-01, migration 0140; L1-07/D-13): the travel requests —
 * the trip with its dates and the BR-023 pre-approval (the bridged
 * path, NOT a trigger-registry member), linked to the treasury-issued
 * travel advances. Evidence discipline: no DELETE. */
export const travelRequests = pgTable(
  "travel_requests",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    requestNo: text("request_no").notNull(),
    employeeId: uuid("employee_id").notNull(),
    destination: text("destination").notNull(),
    destinationCountry: varchar("destination_country", { length: 2 }),
    purpose: text("purpose").notNull(),
    departureDate: date("departure_date").notNull(),
    returnDate: date("return_date").notNull(),
    estimatedAmount: numeric("estimated_amount", { precision: 19, scale: 4 }),
    estimatedCurrency: varchar("estimated_currency", { length: 3 }),
    status: text("status").notNull().default("DRAFT"),
    advanceCustodyId: uuid("advance_custody_id"),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_travel_requests_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_travel_requests_tenant_no").on(table.tenantId, table.requestNo),
    index("ix_travel_requests_tenant_employee_status").on(
      table.tenantId,
      table.employeeId,
      table.status,
    ),
    index("ix_travel_requests_tenant_window").on(
      table.tenantId,
      table.departureDate,
      table.returnDate,
    ),
  ],
);

/** PHASE-053 (T-01, migration 0140; L1-07/D-13): the per-diem policies
 * — destination × grade × day rates, TENANT DATA with documented
 * sources (BR-055: no fabricated rates — an unresolvable rate is a
 * typed refusal, fail-closed). Audited configuration: effective
 * dating, never deletion. Evidence discipline: no DELETE. */
export const perDiemPolicies = pgTable(
  "per_diem_policies",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    destinationCountry: varchar("destination_country", { length: 2 }).notNull(),
    grade: text("grade").notNull(),
    dailyRate: numeric("daily_rate", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    sourceDocument: text("source_document").notNull(),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_per_diem_policies_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_per_diem_policies_tenant_axis").on(
      table.tenantId,
      table.destinationCountry,
      table.grade,
      table.effectiveFrom,
    ),
    index("ix_per_diem_policies_tenant_axis").on(
      table.tenantId,
      table.destinationCountry,
      table.grade,
      table.effectiveFrom,
    ),
  ],
);

/** PHASE-053 (T-01, migration 0140; L1-08/D-13): the mileage rates — the
 * effective-dated per-kilometre register with the documented-source
 * law. Evidence discipline: no DELETE. */
export const mileageRates = pgTable(
  "mileage_rates",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    ratePerKm: numeric("rate_per_km", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    vehicleKind: text("vehicle_kind"),
    sourceDocument: text("source_document").notNull(),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_mileage_rates_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_mileage_rates_tenant_date_default")
      .on(table.tenantId, table.effectiveFrom)
      .where(sql`${table.vehicleKind} IS NULL`),
    uniqueIndex("uq_mileage_rates_tenant_date_kind")
      .on(table.tenantId, table.effectiveFrom, table.vehicleKind)
      .where(sql`${table.vehicleKind} IS NOT NULL`),
    index("ix_mileage_rates_tenant_effective").on(table.tenantId, table.effectiveFrom),
  ],
);

/** PHASE-053 (T-01, migration 0140; L1-09/D-13): the corporate-card
 * register — the MASKED number only (never a full PAN — the PCI
 * floor), the holder, the limit, the linked CARD-type cash account.
 * Evidence discipline: no DELETE. */
export const corporateCards = pgTable(
  "corporate_cards",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    cardNoMasked: text("card_no_masked").notNull(),
    holderEmployeeId: uuid("holder_employee_id").notNull(),
    issuerBank: text("issuer_bank").notNull(),
    limitAmount: numeric("limit_amount", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    expiryMonth: text("expiry_month"),
    cashAccountId: uuid("cash_account_id").notNull(),
    status: text("status").notNull().default("ACTIVE"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_corporate_cards_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_corporate_cards_tenant_masked").on(table.tenantId, table.cardNoMasked),
    index("ix_corporate_cards_tenant_holder_status").on(
      table.tenantId,
      table.holderEmployeeId,
      table.status,
    ),
  ],
);

/** PHASE-053 (T-01, migration 0141; R-02/D-14 — the ruling (د)): the
 * accounting-books register — IFRS the default base (the NULL tag =
 * the IFRS substrate), ZAKAT the alternate whose reconciling entries
 * the tenant authors only. The two rows platform-seeded per tenant.
 * Evidence discipline: no DELETE. */
export const accountingBooks = pgTable(
  "accounting_books",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull(),
    isDefault: boolean("is_default").notNull().default(false),
    status: text("status").notNull().default("ACTIVE"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_accounting_books_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_accounting_books_tenant_code").on(table.tenantId, table.code),
  ],
);

/** PHASE-053 (T-01, migration 0141; R-07/D-15): the intercompany trade
 * links — the PO↔SO matched pairs with the shared correlation key,
 * ONE ROW PER SIDE (tenant-local; zero cross-tenant writes); the
 * tolerance rules are tenant DATA. Evidence discipline: no DELETE. */
export const icTradeLinks = pgTable(
  "ic_trade_links",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    correlationKey: uuid("correlation_key").notNull(),
    side: text("side").notNull(),
    counterpartyTenantId: uuid("counterparty_tenant_id").notNull(),
    soId: uuid("so_id"),
    poId: uuid("po_id"),
    quantity: numeric("quantity", { precision: 19, scale: 4 }).notNull(),
    price: numeric("price", { precision: 19, scale: 8 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    status: text("status").notNull().default("PROPOSED"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_ic_trade_links_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_ic_trade_links_tenant_pair_side").on(
      table.tenantId,
      table.correlationKey,
      table.side,
    ),
    uniqueIndex("uq_ic_trade_links_tenant_so")
      .on(table.tenantId, table.soId)
      .where(sql`${table.soId} IS NOT NULL`),
    uniqueIndex("uq_ic_trade_links_tenant_po")
      .on(table.tenantId, table.poId)
      .where(sql`${table.poId} IS NOT NULL`),
    index("ix_ic_trade_links_tenant_correlation").on(table.tenantId, table.correlationKey),
    index("ix_ic_trade_links_tenant_status").on(table.tenantId, table.status),
  ],
);

/** PHASE-053 (W-61 — T-11, migration 0145; D-13): the custody
 * settlements — the 038 supplier-advance applications pattern applied to
 * employees: the posted claims and the refunds settle the custody, one
 * application per source, the ceiling law the 0137 floor. Evidence
 * discipline: no DELETE. */
export const custodySettlements = pgTable(
  "custody_settlements",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    custodyId: uuid("custody_id").notNull(),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id").notNull(),
    appliedAmount: numeric("applied_amount", { precision: 19, scale: 4 }).notNull(),
    journalEntryId: uuid("journal_entry_id"),
    appliedAt: timestamp("applied_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    appliedBy: uuid("applied_by"),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_custody_settlements_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_custody_settlements_custody_source").on(
      table.tenantId,
      table.custodyId,
      table.sourceType,
      table.sourceId,
    ),
    index("ix_custody_settlements_tenant_custody_date").on(
      table.tenantId,
      table.custodyId,
      table.appliedAt,
    ),
    index("ix_custody_settlements_tenant_source").on(
      table.tenantId,
      table.sourceType,
      table.sourceId,
    ),
  ],
);

/** PHASE-053 (W-61 — T-11, migration 0145; D-13): the card-charge splits —
 * the statement-line → expense-claim splitting evidence with the
 * business/personal pair and the created claim; ONE split per line.
 * Evidence discipline: no DELETE. */
export const cardChargeSplits = pgTable(
  "card_charge_splits",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    statementLineId: uuid("statement_line_id").notNull(),
    cardId: uuid("card_id").notNull(),
    businessAmount: numeric("business_amount", { precision: 19, scale: 4 }).notNull(),
    personalAmount: numeric("personal_amount", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 19, scale: 8 }).notNull().default("1"),
    businessBaseAmount: numeric("business_base_amount", { precision: 19, scale: 4 }).notNull(),
    personalBaseAmount: numeric("personal_base_amount", { precision: 19, scale: 4 }).notNull(),
    expenseClaimId: uuid("expense_claim_id").notNull(),
    splitAt: timestamp("split_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_card_charge_splits_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_card_charge_splits_tenant_line").on(table.tenantId, table.statementLineId),
    index("ix_card_charge_splits_tenant_card_date").on(
      table.tenantId,
      table.cardId,
      table.splitAt,
    ),
    index("ix_card_charge_splits_tenant_claim").on(table.tenantId, table.expenseClaimId),
  ],
);

/** PHASE-054 (W-67 — T-01, migration 0147; T-03/D-06): the CIT provision
 * runs — the jurisdiction profiles with the rate-honesty floor (the
 * worksheet mode for unverified profiles; the G-71 posting refused at
 * RATE_UNVERIFIED). Evidence discipline: no DELETE. */
export const taxProvisionRuns = pgTable(
  "tax_provision_runs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    runNo: text("run_no").notNull(),
    fiscalPeriodId: uuid("fiscal_period_id").notNull(),
    jurisdiction: varchar("jurisdiction", { length: 2 }).notNull(),
    rate: numeric("rate", { precision: 7, scale: 4 }).notNull(),
    rateSource: text("rate_source").notNull(),
    verificationStatus: text("verification_status").notNull().default("REQUIRES_VERIFICATION"),
    verifiedAt: timestamp("verified_at", { withTimezone: true, mode: "string" }),
    verifiedBy: uuid("verified_by"),
    verificationEvidence: text("verification_evidence"),
    computedBase: numeric("computed_base", { precision: 19, scale: 4 }).notNull().default("0"),
    provisionAmount: numeric("provision_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    status: text("status").notNull().default("DRAFT"),
    journalEntryId: uuid("journal_entry_id"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    postedBy: uuid("posted_by"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_tax_provision_runs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_tax_provision_runs_tenant_no").on(table.tenantId, table.runNo),
    index("ix_tax_provision_runs_tenant_status_period").on(
      table.tenantId,
      table.status,
      table.fiscalPeriodId,
    ),
  ],
);

/** PHASE-054 (W-67 — T-01, migration 0147; T-03/D-06): the provision
 * lines — the GL-derived base components over the posting engine's own
 * reads. Evidence discipline: no DELETE. */
export const taxProvisionLines = pgTable(
  "tax_provision_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    runId: uuid("run_id").notNull(),
    lineNo: integer("line_no").notNull(),
    component: text("component").notNull(),
    accountId: uuid("account_id").notNull(),
    description: text("description"),
    descriptionAr: text("description_ar"),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
  },
  (table) => [
    uniqueIndex("uq_tax_provision_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_tax_provision_lines_run_line").on(table.runId, table.lineNo),
    index("ix_tax_provision_lines_tenant_run").on(table.tenantId, table.runId, table.lineNo),
  ],
);

/** PHASE-054 (W-67 — T-01, migration 0147; T-04/D-07): the non-VAT
 * declarations (CIT/ZAKAT/WHT/EXCISE/STAMP) with the filing workflow and
 * INV-039's immutability once filed. Evidence discipline: no DELETE. */
export const taxDeclarations = pgTable(
  "tax_declarations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    declarationNo: text("declaration_no").notNull(),
    taxKind: text("tax_kind").notNull(),
    jurisdiction: varchar("jurisdiction", { length: 2 }).notNull(),
    fiscalPeriodId: uuid("fiscal_period_id").notNull(),
    baseAmount: numeric("base_amount", { precision: 19, scale: 4 }).notNull().default("0"),
    adjustmentsAmount: numeric("adjustments_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    finalBaseAmount: numeric("final_base_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    provisionRunId: uuid("provision_run_id"),
    status: text("status").notNull().default("DRAFT"),
    filedAt: timestamp("filed_at", { withTimezone: true, mode: "string" }),
    filedBy: uuid("filed_by"),
    filingReference: text("filing_reference"),
    archivedAt: timestamp("archived_at", { withTimezone: true, mode: "string" }),
    archivedBy: uuid("archived_by"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_tax_declarations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_tax_declarations_tenant_no").on(table.tenantId, table.declarationNo),
    index("ix_tax_declarations_tenant_status_kind").on(
      table.tenantId,
      table.status,
      table.taxKind,
    ),
  ],
);

/** PHASE-054 (W-67 — T-01, migration 0148; T-05/D-08): the WHT rules —
 * the rate per partner/jurisdiction/nature, the most-specific rule wins.
 * Evidence discipline: no DELETE. */
export const withholdingTaxRules = pgTable(
  "withholding_tax_rules",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    ruleNo: text("rule_no").notNull(),
    jurisdiction: varchar("jurisdiction", { length: 2 }).notNull(),
    nature: text("nature").notNull(),
    partnerId: uuid("partner_id"),
    rate: numeric("rate", { precision: 7, scale: 4 }).notNull(),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    accountId: uuid("account_id").notNull(),
    status: text("status").notNull().default("ACTIVE"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_withholding_tax_rules_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_withholding_tax_rules_tenant_no").on(table.tenantId, table.ruleNo),
    index("ix_withholding_tax_rules_tenant_lookup").on(
      table.tenantId,
      table.jurisdiction,
      table.nature,
      table.status,
    ),
    index("ix_withholding_tax_rules_tenant_partner").on(table.tenantId, table.partnerId, table.status),
  ],
);

/** PHASE-054 (W-67 — T-01, migration 0148; T-05/D-08): the WHT
 * certificates — one per deduction (G-72's evidence document).
 * Evidence discipline: no DELETE. */
export const withholdingCertificates = pgTable(
  "withholding_certificates",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    certificateNo: text("certificate_no").notNull(),
    ruleId: uuid("rule_id").notNull(),
    partnerId: uuid("partner_id").notNull(),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id").notNull(),
    certificateDate: date("certificate_date").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    amountDeducted: numeric("amount_deducted", { precision: 19, scale: 4 }).notNull(),
    journalEntryId: uuid("journal_entry_id"),
    status: text("status").notNull().default("ISSUED"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_withholding_certificates_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_withholding_certificates_tenant_no").on(table.tenantId, table.certificateNo),
    index("ix_withholding_certificates_tenant_partner_date").on(
      table.tenantId,
      table.partnerId,
      table.certificateDate,
    ),
    index("ix_withholding_certificates_tenant_source").on(
      table.tenantId,
      table.sourceType,
      table.sourceId,
    ),
  ],
);

/** PHASE-054 (W-67 — T-01, migration 0148; T-06/D-08): the excise
 * positions — the excise-tagged items' register. Evidence discipline:
 * no DELETE. */
export const excisePositions = pgTable(
  "excise_positions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    positionNo: text("position_no").notNull(),
    itemId: uuid("item_id").notNull(),
    jurisdiction: varchar("jurisdiction", { length: 2 }).notNull(),
    rate: numeric("rate", { precision: 7, scale: 4 }).notNull(),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    status: text("status").notNull().default("ACTIVE"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_excise_positions_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_excise_positions_tenant_no").on(table.tenantId, table.positionNo),
    index("ix_excise_positions_tenant_status").on(
      table.tenantId,
      table.status,
      table.effectiveFrom,
    ),
  ],
);

/** PHASE-054 (W-67 — T-01, migration 0148; T-06/D-08): the stamp duty
 * registers — the stamped-document classes with the ad-valorem/fixed
 * XOR shape. Evidence discipline: no DELETE. */
export const stampDutyRegisters = pgTable(
  "stamp_duty_registers",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    registerNo: text("register_no").notNull(),
    documentKind: text("document_kind").notNull(),
    jurisdiction: varchar("jurisdiction", { length: 2 }).notNull(),
    rate: numeric("rate", { precision: 7, scale: 4 }),
    fixedAmount: numeric("fixed_amount", { precision: 19, scale: 4 }),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    status: text("status").notNull().default("ACTIVE"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_stamp_duty_registers_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_stamp_duty_registers_tenant_no").on(table.tenantId, table.registerNo),
    index("ix_stamp_duty_registers_tenant_status").on(
      table.tenantId,
      table.status,
      table.effectiveFrom,
    ),
  ],
);

/** PHASE-054 (W-67 — T-01, migration 0149; T-07/D-09): the tax calendar
 * — the obligation definitions (returns/renewals/instalments).
 * Evidence discipline: no DELETE. */
export const taxCalendar = pgTable(
  "tax_calendar",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    code: text("code").notNull(),
    jurisdiction: varchar("jurisdiction", { length: 2 }).notNull(),
    taxKind: text("tax_kind").notNull(),
    obligationKind: text("obligation_kind").notNull(),
    title: text("title").notNull(),
    titleAr: text("title_ar").notNull(),
    dueDay: integer("due_day").notNull(),
    monthsAfterPeriodEnd: integer("months_after_period_end").notNull().default(1),
    reminderLeadDays: integer("reminder_lead_days").notNull().default(30),
    status: text("status").notNull().default("ACTIVE"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_tax_calendar_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_tax_calendar_tenant_code").on(table.tenantId, table.code),
    index("ix_tax_calendar_tenant_status").on(table.tenantId, table.status),
  ],
);

/** PHASE-054 (W-67 — T-01, migration 0149; T-07/D-09): the obligation
 * events — the materialized tracker with the completion state per
 * obligation (G-08). Evidence discipline: no DELETE. */
export const taxObligations = pgTable(
  "tax_obligations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    calendarId: uuid("calendar_id").notNull(),
    fiscalPeriodId: uuid("fiscal_period_id").notNull(),
    periodLabel: text("period_label").notNull(),
    dueDate: date("due_date").notNull(),
    status: text("status").notNull().default("PENDING"),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    completedBy: uuid("completed_by"),
    declarationId: uuid("declaration_id"),
    completionNote: text("completion_note"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_tax_obligations_id_tenant").on(table.id, table.tenantId),
    index("ix_tax_obligations_tenant_due_status").on(
      table.tenantId,
      table.dueDate,
      table.status,
    ),
  ],
);

/** PHASE-054 (W-67 — T-01, migration 0150; T-11/D-14): the ZATCA CSID
 * certificates — the EIAS enrollment/renewal/status lifecycle; the
 * private key NEVER a column (the secrets-managed reference).
 * Evidence discipline: no DELETE. */
export const zatcaCertificates = pgTable(
  "zatca_certificates",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    serialNo: text("serial_no").notNull(),
    environment: text("environment").notNull().default("SIMULATION"),
    notBefore: timestamp("not_before", { withTimezone: true, mode: "string" }).notNull(),
    notAfter: timestamp("not_after", { withTimezone: true, mode: "string" }).notNull(),
    certificatePem: text("certificate_pem").notNull(),
    secretKeyRef: text("secret_key_ref").notNull(),
    enrollmentRequest: jsonb("enrollment_request").notNull().default({}),
    enrollmentResponse: jsonb("enrollment_response").notNull().default({}),
    renewedFrom: uuid("renewed_from"),
    status: text("status").notNull().default("ENROLLING"),
    activatedAt: timestamp("activated_at", { withTimezone: true, mode: "string" }),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "string" }),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_zatca_certificates_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_zatca_certificates_tenant_serial").on(table.tenantId, table.serialNo),
    index("ix_zatca_certificates_tenant_status_window").on(
      table.tenantId,
      table.status,
      table.notAfter,
    ),
  ],
);

/** PHASE-054 (W-67 — T-01, migration 0150; T-12/D-14): the ZATCA
 * clearance/reporting submissions — the Phase-1 PIH/ICV stamps, the UBL
 * artifact, the structured rejection + the resubmission chain, the
 * concurrent-submission hardening. Evidence discipline: no DELETE (the
 * submissions are append-once history). */
export const zatcaSubmissions = pgTable(
  "zatca_submissions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    submissionNo: text("submission_no").notNull(),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id").notNull(),
    invoiceNo: text("invoice_no").notNull(),
    certificateId: uuid("certificate_id").notNull(),
    invoiceCounter: integer("invoice_counter").notNull(),
    previousInvoiceHash: text("previous_invoice_hash"),
    ublDigest: text("ubl_digest").notNull(),
    ublArtifactUri: text("ubl_artifact_uri").notNull(),
    authorityUuid: text("authority_uuid"),
    status: text("status").notNull().default("SUBMITTED"),
    clearedAt: timestamp("cleared_at", { withTimezone: true, mode: "string" }),
    reportedAt: timestamp("reported_at", { withTimezone: true, mode: "string" }),
    rejection: jsonb("rejection"),
    warnings: jsonb("warnings"),
    responseBag: jsonb("response_bag").notNull().default({}),
    retryOfSubmissionId: uuid("retry_of_submission_id"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_zatca_submissions_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_zatca_submissions_tenant_no").on(table.tenantId, table.submissionNo),
    index("ix_zatca_submissions_tenant_status_created").on(
      table.tenantId,
      table.status,
      table.createdAt,
    ),
  ],
);

/** PHASE-054 (W-67 — T-01, migration 0150; T-13/D-15): the Egypt ETA
 * submissions — the ZATCA shape mirrored (the provider swap); the GATE
 * discipline holds until verification (DR-003). Evidence discipline:
 * no DELETE. */
export const etaSubmissions = pgTable(
  "eta_submissions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    submissionNo: text("submission_no").notNull(),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id").notNull(),
    invoiceNo: text("invoice_no").notNull(),
    documentDigest: text("document_digest").notNull(),
    documentArtifactUri: text("document_artifact_uri").notNull(),
    authorityUuid: text("authority_uuid"),
    status: text("status").notNull().default("SUBMITTED"),
    acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: "string" }),
    rejection: jsonb("rejection"),
    responseBag: jsonb("response_bag").notNull().default({}),
    retryOfSubmissionId: uuid("retry_of_submission_id"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_eta_submissions_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_eta_submissions_tenant_no").on(table.tenantId, table.submissionNo),
    index("ix_eta_submissions_tenant_status_created").on(
      table.tenantId,
      table.status,
      table.createdAt,
    ),
  ],
);

/** PHASE-054 (W-67 — T-01, migration 0151; D-12/L1-22): the impairment
 * interface stub — the register's evidence rows; the posting + the
 * testing land at PHASE-066 (L2-13). Evidence discipline: no DELETE. */
export const assetImpairments = pgTable(
  "asset_impairments",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    impairmentNo: text("impairment_no").notNull(),
    assetId: uuid("asset_id").notNull(),
    fiscalPeriodId: uuid("fiscal_period_id").notNull(),
    carryingAmount: numeric("carrying_amount", { precision: 19, scale: 4 }).notNull(),
    recoverableAmount: numeric("recoverable_amount", { precision: 19, scale: 4 }).notNull(),
    impairmentAmount: numeric("impairment_amount", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    status: text("status").notNull().default("DRAFT"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_asset_impairments_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_asset_impairments_tenant_no").on(table.tenantId, table.impairmentNo),
    index("ix_asset_impairments_tenant_status").on(table.tenantId, table.status),
  ],
);

/** PHASE-054 (W-67 — T-01, migration 0151; D-13/R-05): the equity share
 * movements — the IAS 33 weighted-average register (tenant-entered with
 * source evidence). Evidence discipline: no DELETE. */
export const equityShareMovements = pgTable(
  "equity_share_movements",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    movementNo: text("movement_no").notNull(),
    movementDate: date("movement_date").notNull(),
    movementKind: text("movement_kind").notNull(),
    quantity: numeric("quantity", { precision: 19, scale: 4 }).notNull(),
    consideration: numeric("consideration", { precision: 19, scale: 4 }),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    sourceRef: text("source_ref").notNull(),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_equity_share_movements_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_equity_share_movements_tenant_no").on(table.tenantId, table.movementNo),
    index("ix_equity_share_movements_tenant_date").on(table.tenantId, table.movementDate),
  ],
);

/** PHASE-055 (W-82 — T-01, migration 0156; H-21/N-10, INV-040): the tenant
 * API key register — the raw key is shown exactly ONCE at creation and NEVER
 * persisted (the SHA-256 `keyHash` the only stored credential form, the
 * `keyPrefix` a non-secret display fragment); the scopes mirror the
 * permissions matrix (the membership validated at the service); the rotation
 * pair law (a rotation issues the successor + revokes the old key in one
 * transaction). Evidence discipline: no DELETE. */
export const apiKeys = pgTable(
  "api_keys",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    keyNo: text("key_no").notNull(),
    keyPrefix: text("key_prefix").notNull(),
    keyHash: text("key_hash").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    scopes: text("scopes").array().notNull(),
    rateLimitTier: text("rate_limit_tier").notNull().default("BUSINESS"),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "string" }),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true, mode: "string" }),
    status: text("status").notNull().default("ACTIVE"),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "string" }),
    revokedBy: uuid("revoked_by"),
    rotatedTo: uuid("rotated_to"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_api_keys_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_api_keys_tenant_no").on(table.tenantId, table.keyNo),
    uniqueIndex("uq_api_keys_hash").on(table.keyHash),
    index("ix_api_keys_tenant_status_created").on(table.tenantId, table.status, table.createdAt),
    index("ix_api_keys_tenant_last_used").on(table.tenantId, table.lastUsedAt),
  ],
);

/** PHASE-055 (W-82 — T-01, migration 0156; T-05): the per-key IP allowlist —
 * the exact-match law (the empty list = allow-all; a non-empty list
 * requires the source IP to match exactly; CIDR deliberately not shipped). */
export const apiIpAllowlists = pgTable(
  "api_ip_allowlists",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    apiKeyId: uuid("api_key_id").notNull(),
    ipAddress: text("ip_address").notNull(),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_api_ip_allowlists_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_api_ip_allowlists_key_ip").on(table.apiKeyId, table.ipAddress),
    index("ix_api_ip_allowlists_tenant_key").on(table.tenantId, table.apiKeyId),
  ],
);

/** PHASE-055 (W-82 — T-01, migration 0156; T-05, IN-20): the per-key
 * sliding-window usage ledger — the limiter's own buckets (the minute/hour
 * pair) and the usage surfaces' data source (the DATA-SLOT law). */
export const apiUsageCounters = pgTable(
  "api_usage_counters",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    apiKeyId: uuid("api_key_id").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true, mode: "string" }).notNull(),
    windowSeconds: integer("window_seconds").notNull(),
    callCount: integer("call_count").notNull().default(0),
  },
  (table) => [
    uniqueIndex("uq_api_usage_counters_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_api_usage_counters_key_window")
      .on(table.apiKeyId, table.windowStart, table.windowSeconds),
    index("ix_api_usage_counters_tenant_key_window")
      .on(table.tenantId, table.apiKeyId, table.windowStart),
  ],
);

/** PHASE-055 (W-82 — T-01, migration 0157; IN-21/T-08): the outbound webhook
 * subscription register — the https target, the subscribed event types (the
 * PHASE-052 bus topics + the CDC entity events), and the SEALED signing
 * secret (the AES-256-GCM envelope's ciphertext+iv+tag — shown once at
 * creation and at rotation, the INV-040 show-once discipline's own class).
 * Evidence discipline: no DELETE (a disabled endpoint is a state, never a
 * removal). */
export const webhookEndpoints = pgTable(
  "webhook_endpoints",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    endpointNo: text("endpoint_no").notNull(),
    url: text("url").notNull(),
    eventTypes: text("event_types").array().notNull(),
    secretCiphertext: text("secret_ciphertext").notNull(),
    secretIv: text("secret_iv").notNull(),
    secretTag: text("secret_tag").notNull(),
    secretRotatedAt: timestamp("secret_rotated_at", { withTimezone: true, mode: "string" }),
    status: text("status").notNull().default("ACTIVE"),
    disabledAt: timestamp("disabled_at", { withTimezone: true, mode: "string" }),
    disabledReason: text("disabled_reason"),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true, mode: "string" }),
    lastFailureAt: timestamp("last_failure_at", { withTimezone: true, mode: "string" }),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_webhook_endpoints_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_webhook_endpoints_tenant_no").on(table.tenantId, table.endpointNo),
    index("ix_webhook_endpoints_tenant_status_created")
      .on(table.tenantId, table.status, table.createdAt),
  ],
);

/** PHASE-055 (W-82 — T-01, migration 0157; IN-21/IN-25, T-08+T-09): the
 * append-only outbound delivery ledger — the per-endpoint monotonic `seq`
 * (the CDC cursor replay's own floor: ONE delivery row per (endpoint, seq)),
 * the event-carried payload, the exponential-backoff retry ladder, and the
 * outcome ladder PENDING → DELIVERED/EXHAUSTED feeding the auto-disable.
 * Evidence discipline: no DELETE (append-once history). */
export const webhookDeliveries = pgTable(
  "webhook_deliveries",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    endpointId: uuid("endpoint_id").notNull(),
    seq: bigint("seq", { mode: "number" }).notNull(),
    eventType: text("event_type").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    payload: jsonb("payload").notNull(),
    attempts: integer("attempts").notNull().default(0),
    nextRetryAt: timestamp("next_retry_at", { withTimezone: true, mode: "string" }),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true, mode: "string" }),
    status: text("status").notNull().default("PENDING"),
    deliveredAt: timestamp("delivered_at", { withTimezone: true, mode: "string" }),
    httpStatus: integer("http_status"),
    responseDigest: text("response_digest"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_webhook_deliveries_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_webhook_deliveries_endpoint_seq").on(table.endpointId, table.seq),
    index("ix_webhook_deliveries_tenant_entity_seq")
      .on(table.tenantId, table.entityType, table.endpointId, table.seq),
    index("ix_webhook_deliveries_tenant_status_retry")
      .on(table.tenantId, table.status, table.nextRetryAt),
  ],
);

/**
 * PHASE-056 (W-97 — T-01, migration 0165; T-05, IN-03/N-03): the invoice
 * payment-link register — the hosted-checkout rail (the provider's page,
 * the PCI scope out), the link token its own globally-unique secret
 * (64-hex, never a guessable sequence), the lifecycle ISSUED → PAID |
 * EXPIRED | CANCELLED (PAID is the provider event's reflection — INV-041's
 * posting discipline at the event seam). Evidence discipline: no DELETE
 * (a link is a money-rail artifact). */
export const paymentLinks = pgTable(
  "payment_links",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    linkNo: text("link_no").notNull(),
    invoiceId: uuid("invoice_id").notNull(),
    providerId: text("provider_id").notNull(),
    providerRef: text("provider_ref").notNull(),
    url: text("url").notNull(),
    linkToken: text("link_token").notNull(),
    amount: numeric("amount", { precision: 20, scale: 4 }).notNull(),
    currencyCode: text("currency_code").notNull(),
    status: text("status").notNull().default("ISSUED"),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "string" }).notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true, mode: "string" }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "string" }),
    cancelledBy: uuid("cancelled_by"),
    // PHASE-056 (W-102 — T-07, migration 0172): the refund shape — the
    // provider's payment id (recorded at the paid seam, the refund call's
    // join key) + the cumulative refunded bounds + the full-refund stamp.
    providerPaymentRef: text("provider_payment_ref"),
    refundedAt: timestamp("refunded_at", { withTimezone: true, mode: "string" }),
    refundedAmount: numeric("refunded_amount", { precision: 20, scale: 4 })
      .notNull()
      .default("0"),
    lastDeliveryChannel: text("last_delivery_channel"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_payment_links_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_payment_links_tenant_no").on(table.tenantId, table.linkNo),
    uniqueIndex("uq_payment_links_token").on(table.linkToken),
    index("ix_payment_links_tenant_invoice").on(table.tenantId, table.invoiceId),
    index("ix_payment_links_tenant_status_created")
      .on(table.tenantId, table.status, table.createdAt),
  ],
);

/** PHASE-056 (W-97 — T-01, migration 0165; T-06, IN-02 — INV-041's own
 * substrate): the idempotent provider-event ingestion ledger — EVERY
 * provider callback recorded by (provider_id, provider_event_id) UNIQUE
 * BEFORE processing; a re-delivery hits the unique and re-reads the
 * recorded outcome — never double-post. Evidence discipline: no DELETE
 * (a delivery fact is frozen evidence). */
export const paymentProviderEvents = pgTable(
  "payment_provider_events",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    providerId: text("provider_id").notNull(),
    providerEventId: text("provider_event_id").notNull(),
    linkId: uuid("link_id"),
    eventType: text("event_type").notNull(),
    payload: jsonb("payload").notNull(),
    signatureValid: boolean("signature_valid").notNull().default(false),
    status: text("status").notNull().default("RECEIVED"),
    processedAt: timestamp("processed_at", { withTimezone: true, mode: "string" }),
    receiptId: uuid("receipt_id"),
    errorDetail: text("error_detail"),
  },
  (table) => [
    uniqueIndex("uq_payment_provider_events_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_payment_provider_events_provider_event")
      .on(table.providerId, table.providerEventId),
    index("ix_payment_provider_events_tenant_status_created")
      .on(table.tenantId, table.status, table.createdAt),
    index("ix_payment_provider_events_tenant_link").on(table.tenantId, table.linkId),
  ],
);

/** PHASE-056 (W-97 — T-01, migration 0166; T-09, N-04/IN-07): the commerce
 * channel connection register — the OAuth tokens SEALED at rest (the 055
 * AES-256-GCM envelope pattern — never a plain credential column), the
 * connection-health floor reflecting the REAL last-call outcome (D-10's
 * law), the four platforms Salla/Zid/Shopify/WooCommerce. Evidence
 * discipline: no DELETE (DISCONNECTED is a state, never a removal). */
export const commerceChannelConnections = pgTable(
  "commerce_channel_connections",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    connectionNo: text("connection_no").notNull(),
    platform: text("platform").notNull(),
    storeName: text("store_name").notNull(),
    storeUrl: text("store_url"),
    accessTokenCiphertext: text("access_token_ciphertext").notNull(),
    accessTokenIv: text("access_token_iv").notNull(),
    accessTokenTag: text("access_token_tag").notNull(),
    refreshTokenCiphertext: text("refresh_token_ciphertext"),
    refreshTokenIv: text("refresh_token_iv"),
    refreshTokenTag: text("refresh_token_tag"),
    grantedScopes: text("granted_scopes").array(),
    tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true, mode: "string" }),
    tokenRotatedAt: timestamp("token_rotated_at", { withTimezone: true, mode: "string" }),
    status: text("status").notNull().default("CONNECTED"),
    disconnectedAt: timestamp("disconnected_at", { withTimezone: true, mode: "string" }),
    disconnectedBy: uuid("disconnected_by"),
    lastCallOk: boolean("last_call_ok").notNull().default(true),
    lastCallAt: timestamp("last_call_at", { withTimezone: true, mode: "string" }),
    lastError: text("last_error"),
    lastSyncAt: timestamp("last_sync_at", { withTimezone: true, mode: "string" }),
    lastSyncCursor: jsonb("last_sync_cursor"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_commerce_channel_connections_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_commerce_channel_connections_tenant_no")
      .on(table.tenantId, table.connectionNo),
    index("ix_commerce_channel_connections_tenant_platform")
      .on(table.tenantId, table.platform, table.status),
  ],
);

/** PHASE-056 (W-97 — T-01, migration 0166; T-10): the store order staging
 * register — the natural-key upsert ((connection, channel order id)
 * unique — the PHASE-023 T8 discipline carried), the confidence-scored
 * match rules (SKU → barcode → name+price fallback), the review queue
 * where an unmatched SKU NEVER auto-posts (D-11's law), the
 * SERVER-DECISION conflict policy (ADR-0012 — the previous payload
 * preserved in conflict_detail). Evidence discipline: no DELETE. */
export const storeOrderStaging = pgTable(
  "store_order_staging",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    connectionId: uuid("connection_id").notNull(),
    channelOrderId: text("channel_order_id").notNull(),
    orderDate: timestamp("order_date", { withTimezone: true, mode: "string" }).notNull(),
    currencyCode: text("currency_code").notNull(),
    totalAmount: numeric("total_amount", { precision: 20, scale: 4 }).notNull(),
    customerName: text("customer_name"),
    raw: jsonb("raw").notNull(),
    matchStatus: text("match_status").notNull().default("PENDING"),
    matchSummary: jsonb("match_summary"),
    conflictDetail: jsonb("conflict_detail"),
    draftInvoiceId: uuid("draft_invoice_id"),
    idempotencyKey: text("idempotency_key").notNull(),
    reviewedBy: uuid("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true, mode: "string" }),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_store_order_staging_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_store_order_staging_connection_order")
      .on(table.connectionId, table.channelOrderId),
    index("ix_store_order_staging_tenant_status_created")
      .on(table.tenantId, table.matchStatus, table.createdAt),
    index("ix_store_order_staging_tenant_connection_date")
      .on(table.tenantId, table.connectionId, table.orderDate),
  ],
);

/** PHASE-056 (W-97 — T-01, migration 0167; T-13, S-13/IN-09/IN-10/N-05):
 * the carrier shipment register — the rate quote preserved as the
 * carrier's own response (never a fabricated tariff — D-12's floor), the
 * label artifact, the tracking number, the status ladder attached to the
 * invoice. Evidence discipline: no DELETE (CANCELLED is a state). */
export const carrierShipments = pgTable(
  "carrier_shipments",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    shipmentNo: text("shipment_no").notNull(),
    carrier: text("carrier").notNull(),
    invoiceId: uuid("invoice_id").notNull(),
    rateQuote: jsonb("rate_quote").notNull(),
    rateAmount: numeric("rate_amount", { precision: 20, scale: 4 }).notNull(),
    rateCurrency: text("rate_currency").notNull(),
    serviceName: text("service_name").notNull(),
    weightGrams: integer("weight_grams").notNull(),
    destinationCountry: text("destination_country"),
    trackingNumber: text("tracking_number"),
    labelUri: text("label_uri"),
    status: text("status").notNull().default("QUOTED"),
    deliveredAt: timestamp("delivered_at", { withTimezone: true, mode: "string" }),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_carrier_shipments_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_carrier_shipments_tenant_no").on(table.tenantId, table.shipmentNo),
    index("ix_carrier_shipments_tenant_invoice").on(table.tenantId, table.invoiceId),
    index("ix_carrier_shipments_tenant_status_created")
      .on(table.tenantId, table.status, table.createdAt),
  ],
);

/** PHASE-056 (W-97 — T-01, migration 0167; T-13): the append-only carrier
 * milestone ledger — the carrier's tracking events with the 041-channel
 * notification stamp (the where-is-my-order answer on the invoice).
 * Evidence discipline: no DELETE (append-once history — the 055
 * delivery-ledger class). */
export const carrierShipmentEvents = pgTable(
  "carrier_shipment_events",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    shipmentId: uuid("shipment_id").notNull(),
    milestone: text("milestone").notNull(),
    milestoneDescription: text("milestone_description"),
    occurredAt: timestamp("occurred_at", { withTimezone: true, mode: "string" }).notNull(),
    raw: jsonb("raw"),
    notifiedAt: timestamp("notified_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_carrier_shipment_events_id_tenant").on(table.id, table.tenantId),
    index("ix_carrier_shipment_events_tenant_shipment_occurred")
      .on(table.tenantId, table.shipmentId, table.occurredAt),
  ],
);

/** PHASE-056 (W-97 — T-01, migration 0168; T-14, IN-01/N-09): the
 * aggregator bank-feed import register — the fetch record; the statement
 * lines land in the EXISTING bank_statements/bank_statement_lines through
 * the existing parser surfaces (NO new reconciliation engine — D-13's
 * law); the file_hash dedup the standing law (the SAME file re-fetched is
 * inert). Evidence discipline: no DELETE (a fetch record is the
 * statement's provenance). */
export const bankFeedImports = pgTable(
  "bank_feed_imports",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    importNo: text("import_no").notNull(),
    source: text("source").notNull(),
    cashAccountId: uuid("cash_account_id").notNull(),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    fileName: text("file_name").notNull(),
    fileHash: text("file_hash").notNull(),
    format: text("format").notNull(),
    statementId: uuid("statement_id"),
    lineCount: integer("line_count").notNull().default(0),
    status: text("status").notNull().default("FETCHING"),
    errorDetail: text("error_detail"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_bank_feed_imports_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_bank_feed_imports_tenant_no").on(table.tenantId, table.importNo),
    uniqueIndex("uq_bank_feed_imports_tenant_hash").on(table.tenantId, table.fileHash),
    index("ix_bank_feed_imports_tenant_account_period")
      .on(table.tenantId, table.cashAccountId, table.periodStart, table.periodEnd),
    index("ix_bank_feed_imports_tenant_status_created")
      .on(table.tenantId, table.status, table.createdAt),
  ],
);

/**
 * PHASE-057 (W-117 — T-02, CR-27; migrations 0176–0178): the BI & Analytics
 * family's EIGHT tables — the reporting core (report_definitions,
 * report_views, report_shares, dashboard_layouts — 0176), the reporting
 * delivery (report_schedules, report_alerts — 0177; the report_runs
 * extension columns schedule_id + delivery land on the existing table
 * above), and the KPI engine (kpi_definitions, kpi_snapshots — 0178).
 * Every constraint/index name mirrors the SQL 1:1 (the migration-Drizzle
 * parity law); the composite tenant FKs reference the parents' own
 * (id, tenant_id) uniques.
 */
export const reportDefinitions = pgTable(
  "report_definitions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    definitionNo: text("definition_no").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    datasetId: text("dataset_id").notNull(),
    picks: jsonb("picks").notNull(),
    paramDefaults: jsonb("param_defaults").notNull().default({}),
    chartType: text("chart_type").notNull().default("table"),
    annotations: jsonb("annotations").notNull().default([]),
  },
  (table) => [
    uniqueIndex("uq_report_definitions_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_report_definitions_tenant_no").on(table.tenantId, table.definitionNo),
    index("ix_report_definitions_tenant_dataset").on(table.tenantId, table.datasetId),
    index("ix_report_definitions_tenant_created").on(table.tenantId, table.createdAt),
  ],
);

export const reportViews = pgTable(
  "report_views",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    userId: uuid("user_id").notNull(),
    surfaceKey: text("surface_key").notNull(),
    name: text("name").notNull(),
    filters: jsonb("filters").notNull().default({}),
    shared: boolean("shared").notNull().default(false),
    // PHASE-062 (0221 §1 — D-06, the FD-03 honest re-bind): the
    // column-chooser state + the multi-column sort + the
    // applied-on-entry default flag — the W-127 surface extended
    // additively, never a parallel saved_views table.
    columns: jsonb("columns"),
    sort: jsonb("sort"),
    isDefault: boolean("is_default").notNull().default(false),
  },
  (table) => [
    uniqueIndex("uq_report_views_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_report_views_tenant_user_surface_name").on(
      table.tenantId,
      table.userId,
      table.surfaceKey,
      table.name,
    ),
    index("ix_report_views_tenant_surface").on(table.tenantId, table.surfaceKey),
  ],
);

export const reportShares = pgTable(
  "report_shares",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    shareNo: text("share_no").notNull(),
    definitionId: uuid("definition_id").notNull(),
    tokenHash: text("token_hash").notNull(),
    params: jsonb("params").notNull().default({}),
    locale: text("locale").notNull().default("ar"),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "string" }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_report_shares_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_report_shares_tenant_no").on(table.tenantId, table.shareNo),
    uniqueIndex("uq_report_shares_token").on(table.tokenHash),
    index("ix_report_shares_tenant_definition").on(table.tenantId, table.definitionId),
  ],
);

export const dashboardLayouts = pgTable(
  "dashboard_layouts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    name: text("name").notNull(),
    ownerUserId: uuid("owner_user_id"),
    ownerRoleKey: text("owner_role_key"),
    widgets: jsonb("widgets").notNull().default([]),
    isDefault: boolean("is_default").notNull().default(false),
  },
  (table) => [
    uniqueIndex("uq_dashboard_layouts_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_dashboard_layouts_tenant_user").on(table.tenantId, table.ownerUserId),
    uniqueIndex("uq_dashboard_layouts_tenant_role").on(table.tenantId, table.ownerRoleKey),
    index("ix_dashboard_layouts_tenant_user").on(table.tenantId, table.ownerUserId),
  ],
);

export const reportSchedules = pgTable(
  "report_schedules",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    scheduleNo: text("schedule_no").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    definitionId: uuid("definition_id").notNull(),
    cronExpr: text("cron_expr").notNull(),
    timezone: text("timezone").notNull().default("UTC"),
    channels: text("channels").array().notNull(),
    emailBodyUrl: boolean("email_body_url").notNull().default(true),
    whatsappBodyUrl: boolean("whatsapp_body_url").notNull().default(true),
    recipients: jsonb("recipients").notNull().default([]),
    paramSnapshot: jsonb("param_snapshot").notNull().default({}),
    format: text("format").notNull().default("csv"),
    locale: text("locale").notNull().default("ar"),
    active: boolean("active").notNull().default(true),
    nextRunAt: timestamp("next_run_at", { withTimezone: true, mode: "string" }).notNull(),
    lastRunAt: timestamp("last_run_at", { withTimezone: true, mode: "string" }),
    lastStatus: text("last_status"),
    lastError: text("last_error"),
  },
  (table) => [
    uniqueIndex("uq_report_schedules_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_report_schedules_tenant_no").on(table.tenantId, table.scheduleNo),
    index("ix_report_schedules_due").on(table.active, table.nextRunAt),
    index("ix_report_schedules_tenant_definition").on(table.tenantId, table.definitionId),
  ],
);

export const reportAlerts = pgTable(
  "report_alerts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    alertNo: text("alert_no").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    datasetId: text("dataset_id").notNull(),
    measureId: text("measure_id").notNull(),
    filters: jsonb("filters").notNull().default({}),
    operator: text("operator").notNull(),
    threshold: numeric("threshold", { precision: 20, scale: 4 }).notNull(),
    channels: text("channels").array().notNull(),
    recipients: jsonb("recipients").notNull().default([]),
    dedupeWindowMinutes: integer("dedupe_window_minutes").notNull().default(240),
    active: boolean("active").notNull().default(true),
    lastFiredAt: timestamp("last_fired_at", { withTimezone: true, mode: "string" }),
    lastValue: numeric("last_value", { precision: 20, scale: 4 }),
  },
  (table) => [
    uniqueIndex("uq_report_alerts_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_report_alerts_tenant_no").on(table.tenantId, table.alertNo),
    index("ix_report_alerts_due").on(table.active),
  ],
);

export const kpiDefinitions = pgTable(
  "kpi_definitions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    kpiNo: text("kpi_no").notNull(),
    key: text("key").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    datasetId: text("dataset_id").notNull(),
    measureId: text("measure_id").notNull(),
    filters: jsonb("filters").notNull().default({}),
    windowFromFilter: text("window_from_filter"),
    windowToFilter: text("window_to_filter"),
    targetValue: numeric("target_value", { precision: 20, scale: 4 }),
    direction: text("direction").notNull().default("HIGHER_IS_BETTER"),
    periodGrain: text("period_grain").notNull().default("MONTH"),
    active: boolean("active").notNull().default(true),
  },
  (table) => [
    uniqueIndex("uq_kpi_definitions_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_kpi_definitions_tenant_no").on(table.tenantId, table.kpiNo),
    uniqueIndex("uq_kpi_definitions_tenant_key").on(table.tenantId, table.key),
    index("ix_kpi_definitions_tenant_active").on(table.tenantId, table.active),
  ],
);

export const kpiSnapshots = pgTable(
  "kpi_snapshots",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    kpiId: uuid("kpi_id").notNull(),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    value: numeric("value", { precision: 20, scale: 4 }),
    targetValue: numeric("target_value", { precision: 20, scale: 4 }),
    status: text("status").notNull().default("OK"),
    errorDetail: text("error_detail"),
    computedAt: timestamp("computed_at", { withTimezone: true, mode: "string" }).notNull(),
  },
  (table) => [
    uniqueIndex("uq_kpi_snapshots_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_kpi_snapshots_tenant_kpi_period").on(
      table.tenantId,
      table.kpiId,
      table.periodStart,
    ),
    index("ix_kpi_snapshots_tenant_kpi_period").on(
      table.tenantId,
      table.kpiId,
      table.periodStart,
    ),
  ],
);

/**
 * PHASE-058 (W-133 — T-01, CR-28; migrations 0182–0186): the Enterprise
 * Identity & Governance family's SEVENTEEN tables — the identity federation
 * (sso_configurations, ldap_configurations, scim_tokens, user_passkeys —
 * 0182), the governance privacy (data_subject_requests, consent_records,
 * retention_policies — 0183), the governance audit (internal_audit_programs,
 * risk_registers, fraud_rules, fraud_cases, sod_rules — 0184), the
 * governance signatures (signature_requests, signature_events — 0185), and
 * the v3.1/CR-46 registers (signing_authority_rules, board_resolutions,
 * contract_obligations — 0186). Every constraint/index name mirrors the SQL
 * 1:1 (the migration-Drizzle parity law); the composite tenant FKs
 * reference the parents' own (id, tenant_id) uniques.
 */
export const ssoConfigurations = pgTable(
  "sso_configurations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    configNo: text("config_no").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    protocol: text("protocol").notNull(),
    status: text("status").notNull().default("DRAFT"),
    samlMetadata: text("saml_metadata"),
    oidcDiscoveryUrl: text("oidc_discovery_url"),
    oidcClientId: text("oidc_client_id"),
    clientSecretEnvelope: jsonb("client_secret_envelope"),
    attributeMapping: jsonb("attribute_mapping").notNull().default({}),
    jitRules: jsonb("jit_rules").notNull().default({ enabled: false }),
    verifiedDomains: text("verified_domains").array().notNull().default([]),
    displayOrder: integer("display_order").notNull().default(0),
  },
  (table) => [
    uniqueIndex("uq_sso_configurations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_sso_configurations_tenant_no").on(table.tenantId, table.configNo),
    uniqueIndex("ux_sso_configurations_tenant_active_protocol")
      .on(table.tenantId, table.protocol)
      .where(sql`${table.status} = 'ACTIVE'`),
    index("ix_sso_configurations_tenant_status").on(table.tenantId, table.status),
  ],
);

export const ldapConfigurations = pgTable(
  "ldap_configurations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    configNo: text("config_no").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    host: text("host").notNull(),
    port: integer("port").notNull().default(636),
    useLdaps: boolean("use_ldaps").notNull().default(true),
    bindDn: text("bind_dn").notNull(),
    bindCredentialsEnvelope: jsonb("bind_credentials_envelope").notNull(),
    searchBase: text("search_base").notNull(),
    userFilter: text("user_filter").notNull().default("(objectClass=person)"),
    groupFilters: jsonb("group_filters").notNull().default([]),
    groupRoleMap: jsonb("group_role_map").notNull().default({}),
    attributeMap: jsonb("attribute_map").notNull().default({}),
    syncCron: text("sync_cron").notNull().default("0 3 * * *"),
    status: text("status").notNull().default("DRAFT"),
    lastSyncAt: timestamp("last_sync_at", { withTimezone: true, mode: "string" }),
    lastSyncStatus: text("last_sync_status"),
    lastSyncError: text("last_sync_error"),
  },
  (table) => [
    uniqueIndex("uq_ldap_configurations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_ldap_configurations_tenant_no").on(table.tenantId, table.configNo),
    uniqueIndex("ux_ldap_configurations_tenant_active")
      .on(table.tenantId)
      .where(sql`${table.status} = 'ACTIVE'`),
    index("ix_ldap_configurations_tenant_status").on(table.tenantId, table.status),
  ],
);

export const scimTokens = pgTable(
  "scim_tokens",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    name: text("name").notNull(),
    tokenHash: char("token_hash", { length: 64 }).notNull(),
    tokenPrefix: text("token_prefix").notNull(),
    rotatedFrom: uuid("rotated_from"),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "string" }),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true, mode: "string" }),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_scim_tokens_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_scim_tokens_hash").on(table.tokenHash),
    index("ix_scim_tokens_tenant_revoked").on(table.tenantId, table.revokedAt),
  ],
);

export const userPasskeys = pgTable(
  "user_passkeys",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    userId: uuid("user_id").notNull(),
    credentialId: text("credential_id").notNull(),
    publicKey: text("public_key").notNull(),
    transports: text("transports").array().notNull().default([]),
    signCount: integer("sign_count").notNull().default(0),
    nickname: text("nickname").notNull(),
    active: boolean("active").notNull().default(true),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_user_passkeys_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_user_passkeys_tenant_user_credential").on(
      table.tenantId,
      table.userId,
      table.credentialId,
    ),
    index("ix_user_passkeys_tenant_user_active").on(
      table.tenantId,
      table.userId,
      table.active,
    ),
  ],
);

export const dataSubjectRequests = pgTable(
  "data_subject_requests",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    requestNo: text("request_no").notNull(),
    subjectType: text("subject_type").notNull(),
    subjectRef: uuid("subject_ref").notNull(),
    subjectEmail: text("subject_email"),
    requestType: text("request_type").notNull(),
    status: text("status").notNull().default("INTAKE"),
    identityVerified: boolean("identity_verified").notNull().default(false),
    legalHold: boolean("legal_hold").notNull().default(false),
    receivedAt: timestamp("received_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    verifiedAt: timestamp("verified_at", { withTimezone: true, mode: "string" }),
    dueAt: timestamp("due_at", { withTimezone: true, mode: "string" }),
    fulfilledAt: timestamp("fulfilled_at", { withTimezone: true, mode: "string" }),
    handlerId: uuid("handler_id"),
    exportArtifact: jsonb("export_artifact"),
    anonymizationEvidence: jsonb("anonymization_evidence"),
    notes: text("notes"),
  },
  (table) => [
    uniqueIndex("uq_data_subject_requests_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_data_subject_requests_tenant_no").on(table.tenantId, table.requestNo),
    index("ix_data_subject_requests_tenant_status").on(table.tenantId, table.status),
    index("ix_data_subject_requests_tenant_due").on(table.tenantId, table.dueAt),
  ],
);

export const consentRecords = pgTable(
  "consent_records",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    partnerContactId: uuid("partner_contact_id").notNull(),
    purpose: text("purpose").notNull(),
    channel: text("channel").notNull(),
    grantedAt: timestamp("granted_at", { withTimezone: true, mode: "string" }).notNull(),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true, mode: "string" }),
    evidenceSource: text("evidence_source"),
    notes: text("notes"),
  },
  (table) => [
    uniqueIndex("uq_consent_records_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_consent_records_tenant_contact_purpose_channel").on(
      table.tenantId,
      table.partnerContactId,
      table.purpose,
      table.channel,
    ),
    index("ix_consent_records_tenant_contact").on(table.tenantId, table.partnerContactId),
  ],
);

export const retentionPolicies = pgTable(
  "retention_policies",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    policyNo: text("policy_no").notNull(),
    entityClass: text("entity_class").notNull(),
    periodMonths: integer("period_months").notNull(),
    action: text("action").notNull(),
    legalHold: boolean("legal_hold").notNull().default(false),
    active: boolean("active").notNull().default(true),
    lastRunAt: timestamp("last_run_at", { withTimezone: true, mode: "string" }),
    lastRunCounts: jsonb("last_run_counts"),
    lastDryRunAt: timestamp("last_dry_run_at", { withTimezone: true, mode: "string" }),
    lastDryRunCounts: jsonb("last_dry_run_counts"),
    notes: text("notes"),
  },
  (table) => [
    uniqueIndex("uq_retention_policies_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_retention_policies_tenant_no").on(table.tenantId, table.policyNo),
    uniqueIndex("uq_retention_policies_tenant_class").on(table.tenantId, table.entityClass),
    index("ix_retention_policies_tenant_active").on(table.tenantId, table.active),
  ],
);

export const internalAuditPrograms = pgTable(
  "internal_audit_programs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    recordNo: text("record_no").notNull(),
    kind: text("kind").notNull(),
    parentId: uuid("parent_id"),
    title: text("title").notNull(),
    titleAr: text("title_ar"),
    description: text("description"),
    periodStart: date("period_start"),
    periodEnd: date("period_end"),
    programStatus: text("program_status"),
    severity: text("severity"),
    findingStatus: text("finding_status"),
    capaRef: text("capa_ref"),
    targetDate: date("target_date"),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    ownerId: uuid("owner_id"),
  },
  (table) => [
    uniqueIndex("uq_internal_audit_programs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_internal_audit_programs_tenant_no").on(table.tenantId, table.recordNo),
    index("ix_internal_audit_programs_tenant_kind").on(table.tenantId, table.kind),
    index("ix_internal_audit_programs_tenant_parent").on(table.tenantId, table.parentId),
  ],
);

export const riskRegisters = pgTable(
  "risk_registers",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    riskNo: text("risk_no").notNull(),
    category: text("category").notNull(),
    title: text("title").notNull(),
    titleAr: text("title_ar"),
    description: text("description"),
    likelihood: integer("likelihood").notNull(),
    impact: integer("impact").notNull(),
    mitigation: text("mitigation"),
    treatment: text("treatment").notNull().default("MITIGATE"),
    ownerId: uuid("owner_id"),
    reviewCycleDays: integer("review_cycle_days").notNull().default(90),
    nextReviewAt: date("next_review_at"),
    status: text("status").notNull().default("OPEN"),
  },
  (table) => [
    uniqueIndex("uq_risk_registers_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_risk_registers_tenant_no").on(table.tenantId, table.riskNo),
    index("ix_risk_registers_tenant_status").on(table.tenantId, table.status),
    index("ix_risk_registers_tenant_review_due").on(table.tenantId, table.nextReviewAt),
  ],
);

export const fraudRules = pgTable(
  "fraud_rules",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    ruleNo: text("rule_no").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    kind: text("kind").notNull(),
    target: text("target").notNull(),
    params: jsonb("params").notNull().default({}),
    scheduleCron: text("schedule_cron").notNull().default("0 */4 * * *"),
    severity: text("severity").notNull().default("MEDIUM"),
    active: boolean("active").notNull().default(true),
    lastFiredAt: timestamp("last_fired_at", { withTimezone: true, mode: "string" }),
    lastEvaluatedAt: timestamp("last_evaluated_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_fraud_rules_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_fraud_rules_tenant_no").on(table.tenantId, table.ruleNo),
    index("ix_fraud_rules_tenant_active").on(table.tenantId, table.active),
  ],
);

export const fraudCases = pgTable(
  "fraud_cases",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    caseNo: text("case_no").notNull(),
    ruleId: uuid("rule_id").notNull(),
    subjectType: text("subject_type").notNull(),
    subjectRef: uuid("subject_ref").notNull(),
    summary: text("summary").notNull(),
    detail: jsonb("detail").notNull().default({}),
    status: text("status").notNull().default("OPEN"),
    disposition: text("disposition"),
    assignedTo: uuid("assigned_to"),
    openedAt: timestamp("opened_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_fraud_cases_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_fraud_cases_tenant_no").on(table.tenantId, table.caseNo),
    index("ix_fraud_cases_tenant_status").on(table.tenantId, table.status),
    index("ix_fraud_cases_tenant_rule").on(table.tenantId, table.ruleId),
  ],
);

export const sodRules = pgTable(
  "sod_rules",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    ruleNo: text("rule_no").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    roleA: text("role_a").notNull(),
    roleB: text("role_b").notNull(),
    severity: text("severity").notNull().default("BLOCKING"),
    description: text("description"),
    compensatingControl: text("compensating_control"),
    exceptions: jsonb("exceptions").notNull().default([]),
    active: boolean("active").notNull().default(true),
  },
  (table) => [
    uniqueIndex("uq_sod_rules_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_sod_rules_tenant_no").on(table.tenantId, table.ruleNo),
    uniqueIndex("uq_sod_rules_tenant_pair").on(table.tenantId, table.roleA, table.roleB),
    index("ix_sod_rules_tenant_active").on(table.tenantId, table.active),
  ],
);

export const signatureRequests = pgTable(
  "signature_requests",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    requestNo: text("request_no").notNull(),
    docType: text("doc_type").notNull(),
    docRef: uuid("doc_ref").notNull(),
    docLabel: text("doc_label"),
    documentHash: char("document_hash", { length: 64 }).notNull(),
    signerType: text("signer_type").notNull(),
    signerUserId: uuid("signer_user_id"),
    signerPartnerContactId: uuid("signer_partner_contact_id"),
    signerName: text("signer_name").notNull(),
    signerEmail: text("signer_email"),
    status: text("status").notNull().default("SENT"),
    authorityRuleNo: text("authority_rule_no"),
    authorityCheckedAt: timestamp("authority_checked_at", { withTimezone: true, mode: "string" }),
    authorityOutcome: text("authority_outcome"),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "string" }),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    notes: text("notes"),
  },
  (table) => [
    uniqueIndex("uq_signature_requests_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_signature_requests_tenant_no").on(table.tenantId, table.requestNo),
    index("ix_signature_requests_tenant_status").on(table.tenantId, table.status),
    index("ix_signature_requests_tenant_doc").on(
      table.tenantId,
      table.docType,
      table.docRef,
    ),
  ],
);

export const signatureEvents = pgTable(
  "signature_events",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    requestId: uuid("request_id").notNull(),
    eventKind: text("event_kind").notNull(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    hashVerified: boolean("hash_verified").notNull().default(true),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_signature_events_id_tenant").on(table.id, table.tenantId),
    index("ix_signature_events_tenant_request").on(table.tenantId, table.requestId),
  ],
);

export const signingAuthorityRules = pgTable(
  "signing_authority_rules",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    ruleNo: text("rule_no").notNull(),
    roleKey: text("role_key").notNull(),
    documentType: text("document_type").notNull(),
    amountCeiling: numeric("amount_ceiling", { precision: 20, scale: 4 }),
    currency: text("currency").notNull().default("SAR"),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    delegation: jsonb("delegation"),
    sourcePolicyRef: text("source_policy_ref"),
    active: boolean("active").notNull().default(true),
    notes: text("notes"),
  },
  (table) => [
    uniqueIndex("uq_signing_authority_rules_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_signing_authority_rules_tenant_no").on(table.tenantId, table.ruleNo),
    index("ix_signing_authority_rules_tenant_active").on(table.tenantId, table.active),
    index("ix_signing_authority_rules_tenant_role_doc").on(
      table.tenantId,
      table.roleKey,
      table.documentType,
    ),
  ],
);

export const boardResolutions = pgTable(
  "board_resolutions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    resolutionNo: text("resolution_no").notNull(),
    meetingDate: date("meeting_date").notNull(),
    title: text("title").notNull(),
    titleAr: text("title_ar"),
    resolutionText: text("resolution_text").notNull(),
    resolutionTextAr: text("resolution_text_ar"),
    effectiveDate: date("effective_date").notNull(),
    status: text("status").notNull().default("ADOPTED"),
    attachments: jsonb("attachments").notNull().default([]),
    authorizedTransactions: jsonb("authorized_transactions").notNull().default([]),
    amendments: jsonb("amendments").notNull().default([]),
    notes: text("notes"),
  },
  (table) => [
    uniqueIndex("uq_board_resolutions_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_board_resolutions_tenant_no").on(table.tenantId, table.resolutionNo),
    index("ix_board_resolutions_tenant_meeting").on(table.tenantId, table.meetingDate),
  ],
);

export const contractObligations = pgTable(
  "contract_obligations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    obligationNo: text("obligation_no").notNull(),
    contractFamily: text("contract_family").notNull(),
    contractRef: uuid("contract_ref").notNull(),
    counterpartyRef: uuid("counterparty_ref").notNull(),
    duty: text("duty").notNull(),
    dutyAr: text("duty_ar"),
    dueRule: jsonb("due_rule").notNull(),
    penaltyExposure: numeric("penalty_exposure", { precision: 20, scale: 4 }),
    penaltyCurrency: text("penalty_currency"),
    evidenceRef: text("evidence_ref"),
    status: text("status").notNull().default("ACTIVE"),
    nextDueAt: date("next_due_at"),
    lastAlertAt: timestamp("last_alert_at", { withTimezone: true, mode: "string" }),
    notes: text("notes"),
  },
  (table) => [
    uniqueIndex("uq_contract_obligations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_contract_obligations_tenant_no").on(table.tenantId, table.obligationNo),
    index("ix_contract_obligations_tenant_status").on(table.tenantId, table.status),
    index("ix_contract_obligations_tenant_due").on(table.tenantId, table.nextDueAt),
  ],
);

/**
 * PHASE-059 (CR-29 — Platform Operations & Trust; migrations
 * 0192–0194, W-153): the per-tenant backup/export registers
 * (tenant_backup_jobs, tenant_export_jobs — 0192), the public trust
 * surfaces (support_tickets, support_ticket_messages, status_components,
 * status_incidents, kb_articles — 0193; PLATFORM-SCOPED: no tenant_id,
 * the platform GUC the only RLS axis, the public reads ride the definer
 * projections at the service waves), and the platform ops registers
 * (tenant_quotas, archival_jobs, finops_cost_records — 0194; the finops
 * tenant axis NULL-bearing for the platform-shared lines — the audit
 * ledger's own shape). Every constraint/index name mirrors the SQL 1:1
 * (the migration-Drizzle parity law); the composite tenant FKs
 * reference the parents' own (id, tenant_id) uniques.
 */
export const tenantBackupJobs = pgTable(
  "tenant_backup_jobs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    jobNo: text("job_no").notNull(),
    kind: text("kind").notNull().default("FULL"),
    scopeClasses: text("scope_classes").array().notNull().default([]),
    status: text("status").notNull().default("QUEUED"),
    isDrill: boolean("is_drill").notNull().default(false),
    artifactUri: text("artifact_uri"),
    artifactBytes: bigint("artifact_bytes", { mode: "number" }),
    checksumSha256: char("checksum_sha256", { length: 64 }),
    rowCount: integer("row_count"),
    durationMs: integer("duration_ms"),
    phaseTimings: jsonb("phase_timings").notNull().default({}),
    driftRowCount: integer("drift_row_count"),
    driftChecksum: char("drift_checksum", { length: 64 }),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "string" }),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    error: text("error"),
  },
  (table) => [
    uniqueIndex("uq_tenant_backup_jobs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_tenant_backup_jobs_tenant_no").on(table.tenantId, table.jobNo),
    index("ix_tenant_backup_jobs_tenant_status").on(table.tenantId, table.status),
    index("ix_tenant_backup_jobs_tenant_drill").on(table.tenantId, table.isDrill, table.completedAt),
  ],
);

export const tenantExportJobs = pgTable(
  "tenant_export_jobs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    jobNo: text("job_no").notNull(),
    format: text("format").notNull().default("BOTH"),
    schemaManifestVersion: integer("schema_manifest_version").notNull().default(1),
    status: text("status").notNull().default("QUEUED"),
    entityCounts: jsonb("entity_counts").notNull().default({}),
    artifactUri: text("artifact_uri"),
    artifactBytes: bigint("artifact_bytes", { mode: "number" }),
    checksumSha256: char("checksum_sha256", { length: 64 }),
    durationMs: integer("duration_ms"),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "string" }),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    error: text("error"),
  },
  (table) => [
    uniqueIndex("uq_tenant_export_jobs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_tenant_export_jobs_tenant_no").on(table.tenantId, table.jobNo),
    index("ix_tenant_export_jobs_tenant_status").on(table.tenantId, table.status),
  ],
);

export const supportTickets = pgTable(
  "support_tickets",
  {
    ...standardColumns,
    ticketNo: text("ticket_no").notNull(),
    requesterEmail: text("requester_email").notNull(),
    requesterName: text("requester_name").notNull(),
    tenantId: uuid("tenant_id"),
    category: text("category").notNull().default("OTHER"),
    priority: text("priority").notNull().default("NORMAL"),
    status: text("status").notNull().default("NEW"),
    subject: text("subject").notNull(),
    assignedTo: uuid("assigned_to"),
    submittedIp: text("submitted_ip"),
    challengeVerdict: text("challenge_verdict").notNull().default("PASSED"),
    // PHASE-059 (W-163 — T-11, migration 0199): the requester's
    // thread-access token — hash-only at rest (the 0170/0181
    // discipline; the partial unique index lives in SQL — the mirror
    // carries the column).
    requesterTokenHash: text("requester_token_hash"),
    locale: text("locale").notNull().default("ar"),
    firstResponseAt: timestamp("first_response_at", { withTimezone: true, mode: "string" }),
    lastReplyAt: timestamp("last_reply_at", { withTimezone: true, mode: "string" }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true, mode: "string" }),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_support_tickets_no").on(table.ticketNo),
    index("ix_support_tickets_status_created").on(table.status, table.createdAt),
    index("ix_support_tickets_requester").on(table.requesterEmail, table.createdAt),
    index("ix_support_tickets_assigned").on(table.assignedTo, table.status),
  ],
);

export const supportTicketMessages = pgTable(
  "support_ticket_messages",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    ticketId: uuid("ticket_id").notNull(),
    sender: text("sender").notNull(),
    platformUserId: uuid("platform_user_id"),
    body: text("body").notNull(),
    attachments: jsonb("attachments").notNull().default([]),
    viaEmail: boolean("via_email").notNull().default(false),
    senderIp: text("sender_ip"),
    userAgent: text("user_agent"),
  },
  (table) => [
    index("ix_support_ticket_messages_ticket").on(table.ticketId, table.createdAt),
  ],
);

export const statusComponents = pgTable(
  "status_components",
  {
    ...standardColumns,
    key: text("key").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull(),
    description: text("description"),
    descriptionAr: text("description_ar"),
    status: text("status").notNull().default("OPERATIONAL"),
    slaTargetPct: numeric("sla_target_pct", { precision: 5, scale: 2 }),
    uptime90d: numeric("uptime_90d", { precision: 5, scale: 2 }),
    showPublicly: boolean("show_publicly").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    uniqueIndex("uq_status_components_key").on(table.key),
    index("ix_status_components_public_order").on(table.showPublicly, table.sortOrder),
  ],
);

export const statusIncidents = pgTable(
  "status_incidents",
  {
    ...standardColumns,
    incidentNo: text("incident_no").notNull(),
    componentId: uuid("component_id").notNull(),
    severity: text("severity").notNull().default("MINOR"),
    status: text("status").notNull().default("INVESTIGATING"),
    title: text("title").notNull(),
    titleAr: text("title_ar"),
    impact: text("impact"),
    impactAr: text("impact_ar"),
    resolutionNote: text("resolution_note"),
    resolutionNoteAr: text("resolution_note_ar"),
    updates: jsonb("updates").notNull().default([]),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "string" }).notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true, mode: "string" }),
    showPublicly: boolean("show_publicly").notNull().default(true),
  },
  (table) => [
    uniqueIndex("uq_status_incidents_no").on(table.incidentNo),
    index("ix_status_incidents_public_feed").on(table.showPublicly, table.startedAt),
    index("ix_status_incidents_component").on(table.componentId, table.startedAt),
  ],
);

export const kbArticles = pgTable(
  "kb_articles",
  {
    ...standardColumns,
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    titleAr: text("title_ar").notNull(),
    body: text("body").notNull(),
    bodyAr: text("body_ar").notNull(),
    category: text("category").notNull().default("GENERAL"),
    tags: text("tags").array().notNull().default([]),
    status: text("status").notNull().default("DRAFT"),
    authorId: uuid("author_id"),
    publishedAt: timestamp("published_at", { withTimezone: true, mode: "string" }),
    archivedAt: timestamp("archived_at", { withTimezone: true, mode: "string" }),
    helpfulCount: integer("helpful_count").notNull().default(0),
    viewCount: integer("view_count").notNull().default(0),
  },
  (table) => [
    uniqueIndex("uq_kb_articles_slug").on(table.slug),
    index("ix_kb_articles_public_feed").on(table.status, table.category),
  ],
);

export const tenantQuotas = pgTable(
  "tenant_quotas",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    storageBytesLimit: bigint("storage_bytes_limit", { mode: "number" }).notNull().default(5368709120),
    storageBytesUsed: bigint("storage_bytes_used", { mode: "number" }).notNull().default(0),
    documentCountLimit: integer("document_count_limit").notNull().default(50000),
    documentCountUsed: integer("document_count_used").notNull().default(0),
    apiCallsMonthlyLimit: integer("api_calls_monthly_limit").notNull().default(50000),
    apiCallsMonthlyUsed: integer("api_calls_monthly_used").notNull().default(0),
    reportRunsMonthlyLimit: integer("report_runs_monthly_limit").notNull().default(500),
    reportRunsMonthlyUsed: integer("report_runs_monthly_used").notNull().default(0),
    storageEnabled: boolean("storage_enabled").notNull().default(true),
    documentsEnabled: boolean("documents_enabled").notNull().default(true),
    apiCallsEnabled: boolean("api_calls_enabled").notNull().default(true),
    reportRunsEnabled: boolean("report_runs_enabled").notNull().default(true),
    warningThresholdPct: integer("warning_threshold_pct").notNull().default(80),
    overagePolicy: text("overage_policy").notNull().default("BLOCK"),
    usageWindowStart: date("usage_window_start").notNull(),
    lastWarningAt: timestamp("last_warning_at", { withTimezone: true, mode: "string" }),
    lastSweepAt: timestamp("last_sweep_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_tenant_quotas_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_tenant_quotas_tenant").on(table.tenantId),
    index("ix_tenant_quotas_window").on(table.usageWindowStart),
  ],
);

export const archivalJobs = pgTable(
  "archival_jobs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    jobNo: text("job_no").notNull(),
    entityClass: text("entity_class").notNull(),
    retentionYears: integer("retention_years").notNull(),
    cutoffDate: date("cutoff_date").notNull(),
    status: text("status").notNull().default("QUEUED"),
    rowsArchived: integer("rows_archived"),
    artifactUri: text("artifact_uri"),
    checksumSha256: char("checksum_sha256", { length: 64 }),
    restoreNote: text("restore_note"),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "string" }),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    error: text("error"),
  },
  (table) => [
    uniqueIndex("uq_archival_jobs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_archival_jobs_tenant_no").on(table.tenantId, table.jobNo),
    index("ix_archival_jobs_tenant_status").on(table.tenantId, table.status),
    index("ix_archival_jobs_tenant_class").on(table.tenantId, table.entityClass, table.cutoffDate),
  ],
);

export const finopsCostRecords = pgTable(
  "finops_cost_records",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id"),
    billingPeriod: char("billing_period", { length: 7 }).notNull(),
    service: text("service").notNull(),
    module: text("module"),
    costAmount: numeric("cost_amount", { precision: 18, scale: 4 }).notNull(),
    currency: char("currency", { length: 3 }).notNull().default("SAR"),
    source: text("source").notNull(),
    rawLine: jsonb("raw_line"),
    ingestedAt: timestamp("ingested_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("ix_finops_records_period").on(table.billingPeriod, table.service),
    index("ix_finops_records_tenant_period").on(table.tenantId, table.billingPeriod),
    unique("uq_finops_ingest_natural_key")
      .on(table.source, table.billingPeriod, table.service, table.tenantId, table.module)
      .nullsNotDistinct(),
  ],
);

/** PHASE-059 (W-168 — T-16, migration 0200; D-19): the tenant
 * session-plane IP allowlist — the 055 per-key exact-match law extended
 * to the whole tenant session plane (the empty list = allow-all; a
 * non-empty list requires the session request's source IP to match one
 * entry EXACTLY; CIDR deliberately not shipped — never a silent parse). */
export const tenantIpAllowlists = pgTable(
  "tenant_ip_allowlists",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    ipAddress: text("ip_address").notNull(),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_tenant_ip_allowlists_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_tenant_ip_allowlists_tenant_ip").on(table.tenantId, table.ipAddress),
    index("ix_tenant_ip_allowlists_tenant").on(table.tenantId),
  ],
);

// ─── PHASE-060 (W-174 — T-01): the Sales & CRM Depth foundation mirror ───
// migrations 0201–0205 (CR-30; the master plan's D-02…D-15 shapes). Every
// table mirrors its SQL slot exactly (the migrations.spec.ts manifest ↔
// journal ↔ files law); the CHECK floors live in SQL, the Drizzle side
// carries the columns + the uniques + the indexes.

/** PHASE-060 (0201 §1; D-02): the per-tenant pipeline stage ladder. */
export const salesPipelineStages = pgTable(
  "sales_pipeline_stages",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    position: integer("position").notNull(),
    kind: text("kind").notNull().default("OPEN"),
    probabilityDefault: integer("probability_default").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_sales_pipeline_stages_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_sales_pipeline_stages_tenant_position").on(table.tenantId, table.position),
    index("ix_sales_pipeline_stages_tenant_active_position").on(
      table.tenantId,
      table.isActive,
      table.position,
    ),
  ],
);

/** PHASE-060 (0201 §2; D-03): the opportunity register — pure CRM. */
export const opportunities = pgTable(
  "opportunities",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    title: text("title").notNull(),
    titleAr: text("title_ar"),
    stageId: uuid("stage_id").notNull(),
    partnerId: uuid("partner_id"),
    ownerUserId: uuid("owner_user_id"),
    sourceLeadId: uuid("source_lead_id"),
    value: numeric("value", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    probabilityOverride: integer("probability_override"),
    expectedCloseDate: date("expected_close_date"),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
    lostReason: text("lost_reason"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_opportunities_id_tenant").on(table.id, table.tenantId),
    index("ix_opportunities_tenant_stage").on(table.tenantId, table.stageId),
    index("ix_opportunities_tenant_partner").on(table.tenantId, table.partnerId),
    index("ix_opportunities_tenant_owner").on(table.tenantId, table.ownerUserId),
    index("ix_opportunities_tenant_close_date").on(table.tenantId, table.expectedCloseDate),
  ],
);

/** PHASE-060 (0201 §3; D-04): the campaign register. */
export const campaigns = pgTable(
  "campaigns",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    status: text("status").notNull().default("DRAFT"),
    startsOn: date("starts_on"),
    endsOn: date("ends_on"),
    // PHASE-060 (0203 §3b; D-10): the ADDITIVE channel axis link (the
    // governed registry feeding the campaign register).
    channelId: uuid("channel_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_campaigns_id_tenant").on(table.id, table.tenantId),
    index("ix_campaigns_tenant_status").on(table.tenantId, table.status),
    index("ix_campaigns_tenant_channel").on(table.tenantId, table.channelId),
  ],
);

/** PHASE-060 (0201 §4; D-04): the LEAD|PARTNER attribution register. */
export const campaignMembers = pgTable(
  "campaign_members",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    campaignId: uuid("campaign_id").notNull(),
    memberType: text("member_type").notNull(),
    leadId: uuid("lead_id"),
    partnerId: uuid("partner_id"),
    joinedAt: timestamp("joined_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_campaign_members_id_tenant").on(table.id, table.tenantId),
    unique("uq_campaign_members_campaign_target")
      .on(
        table.tenantId,
        table.campaignId,
        table.memberType,
        table.leadId,
        table.partnerId,
      )
      .nullsNotDistinct(),
    index("ix_campaign_members_tenant_campaign").on(table.tenantId, table.campaignId),
    index("ix_campaign_members_tenant_partner").on(table.tenantId, table.partnerId),
  ],
);

/** PHASE-060 (0201 §5; D-04): the campaign cost register (memo; never auto-posted). */
export const campaignCosts = pgTable(
  "campaign_costs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    campaignId: uuid("campaign_id").notNull(),
    incurredOn: date("incurred_on").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    category: text("category"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_campaign_costs_id_tenant").on(table.id, table.tenantId),
    index("ix_campaign_costs_tenant_campaign").on(table.tenantId, table.campaignId),
  ],
);

/** PHASE-060 (0202 §1; D-05): the REP|TEAM|TERRITORY × period targets. */
export const salesTargets = pgTable(
  "sales_targets",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    targetKind: text("target_kind").notNull(),
    targetUserId: uuid("target_user_id"),
    targetTerritoryId: uuid("target_territory_id"),
    teamLabel: text("team_label"),
    periodYear: integer("period_year").notNull(),
    periodMonth: integer("period_month"),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_sales_targets_id_tenant").on(table.id, table.tenantId),
    unique("uq_sales_targets_axis_period")
      .on(
        table.tenantId,
        table.targetKind,
        table.targetUserId,
        table.targetTerritoryId,
        table.teamLabel,
        table.periodYear,
        table.periodMonth,
      )
      .nullsNotDistinct(),
    index("ix_sales_targets_tenant_period").on(
      table.tenantId,
      table.periodYear,
      table.periodMonth,
    ),
  ],
);

/** PHASE-060 (0202 §2; D-06): the geographic/rule territory tree. */
export const territories = pgTable(
  "territories",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    parentId: uuid("parent_id"),
    ruleNote: text("rule_note"),
    ruleNoteAr: text("rule_note_ar"),
    isActive: boolean("is_active").notNull().default(true),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_territories_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_territories_tenant_code").on(table.tenantId, table.code),
    index("ix_territories_tenant_parent").on(table.tenantId, table.parentId),
  ],
);

/** PHASE-060 (0202 §3; D-06): the partner/rep assignment windows. */
export const territoryAssignments = pgTable(
  "territory_assignments",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    territoryId: uuid("territory_id").notNull(),
    partnerId: uuid("partner_id"),
    userId: uuid("user_id"),
    validFrom: date("valid_from").notNull(),
    validTo: date("valid_to"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_territory_assignments_id_tenant").on(table.id, table.tenantId),
    index("ix_territory_assignments_tenant_territory").on(table.tenantId, table.territoryId),
    index("ix_territory_assignments_tenant_partner").on(table.tenantId, table.partnerId),
    index("ix_territory_assignments_tenant_user").on(table.tenantId, table.userId),
  ],
);

/** PHASE-060 (0202 §4; D-13): the per-period forecast snapshots (append-only). */
export const salesForecasts = pgTable(
  "sales_forecasts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    periodYear: integer("period_year").notNull(),
    periodMonth: integer("period_month"),
    weightedValue: numeric("weighted_value", { precision: 19, scale: 4 }).notNull(),
    baselineValue: numeric("baseline_value", { precision: 19, scale: 4 }).notNull().default("0"),
    opportunityCount: integer("opportunity_count").notNull().default(0),
    snapshotAt: timestamp("snapshot_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_sales_forecasts_id_tenant").on(table.id, table.tenantId),
    index("ix_sales_forecasts_tenant_period").on(
      table.tenantId,
      table.periodYear,
      table.periodMonth,
    ),
  ],
);

/** PHASE-060 (0203 §1; D-08): the contract price agreements (layer 1). */
export const priceAgreements = pgTable(
  "price_agreements",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    agreementNo: text("agreement_no").notNull(),
    partnerId: uuid("partner_id"),
    customerTierId: uuid("customer_tier_id"),
    itemId: uuid("item_id").notNull(),
    salesChannelId: uuid("sales_channel_id"),
    unitPrice: numeric("unit_price", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    validFrom: date("valid_from").notNull(),
    validTo: date("valid_to"),
    minQty: numeric("min_qty", { precision: 19, scale: 4 }).notNull().default("1"),
    maxQty: numeric("max_qty", { precision: 19, scale: 4 }),
    priority: integer("priority").notNull().default(100),
    status: text("status").notNull().default("ACTIVE"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_price_agreements_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_price_agreements_tenant_no").on(table.tenantId, table.agreementNo),
    index("ix_price_agreements_tenant_item_dates").on(
      table.tenantId,
      table.itemId,
      table.validFrom,
      table.validTo,
    ),
    index("ix_price_agreements_tenant_partner").on(table.tenantId, table.partnerId),
    index("ix_price_agreements_tenant_tier").on(table.tenantId, table.customerTierId),
  ],
);

/** PHASE-060 (0203 §2; D-09): the price-list formula rules (layer 3). */
export const priceListRules = pgTable(
  "price_list_rules",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    priceListId: uuid("price_list_id").notNull(),
    itemId: uuid("item_id"),
    itemCategoryId: uuid("item_category_id"),
    ruleKind: text("rule_kind").notNull(),
    marginPercent: numeric("margin_percent", { precision: 7, scale: 4 }),
    markupAmount: numeric("markup_amount", { precision: 19, scale: 4 }),
    rounding: text("rounding").notNull().default("NONE"),
    roundingPrecision: integer("rounding_precision").notNull().default(2),
    position: integer("position").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_price_list_rules_id_tenant").on(table.id, table.tenantId),
    index("ix_price_list_rules_tenant_list_position").on(
      table.tenantId,
      table.priceListId,
      table.position,
    ),
    index("ix_price_list_rules_tenant_item").on(table.tenantId, table.itemId),
  ],
);

/** PHASE-060 (0203 §3; D-10): the governed channel registry (layer 2). */
export const salesChannels = pgTable(
  "sales_channels",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    priceListId: uuid("price_list_id"),
    isActive: boolean("is_active").notNull().default(true),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_sales_channels_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_sales_channels_tenant_code").on(table.tenantId, table.code),
  ],
);

/** PHASE-060 (0203 §4; D-07): the append-only rebate agreement versions. */
export const rebateAgreements = pgTable(
  "rebate_agreements",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    agreementNo: text("agreement_no").notNull(),
    rowVersion: integer("row_version").notNull().default(1),
    partnerId: uuid("partner_id").notNull(),
    itemId: uuid("item_id"),
    itemCategoryId: uuid("item_category_id"),
    status: text("status").notNull().default("DRAFT"),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on").notNull(),
    scale: jsonb("scale").notNull(),
    settlementTerms: text("settlement_terms"),
    settlementTermsAr: text("settlement_terms_ar"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_rebate_agreements_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_rebate_agreements_tenant_no_version").on(
      table.tenantId,
      table.agreementNo,
      table.rowVersion,
    ),
    index("ix_rebate_agreements_tenant_partner").on(
      table.tenantId,
      table.partnerId,
      table.status,
    ),
    index("ix_rebate_agreements_tenant_item").on(table.tenantId, table.itemId),
  ],
);

/** PHASE-060 (0203 §5; D-07 + G-75): the per-(agreement, period) accruals. */
export const rebateAccruals = pgTable(
  "rebate_accruals",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    agreementId: uuid("agreement_id").notNull(),
    periodYear: integer("period_year").notNull(),
    periodMonth: integer("period_month").notNull(),
    qualifyingAmount: numeric("qualifying_amount", { precision: 19, scale: 4 }).notNull(),
    tierRate: numeric("tier_rate", { precision: 7, scale: 4 }).notNull(),
    accrualAmount: numeric("accrual_amount", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    postedJournalId: uuid("posted_journal_id"),
    status: text("status").notNull().default("ACCRUED"),
    settledCreditNoteId: uuid("settled_credit_note_id"),
    settledAt: timestamp("settled_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_rebate_accruals_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_rebate_accruals_agreement_period").on(
      table.tenantId,
      table.agreementId,
      table.periodYear,
      table.periodMonth,
    ),
    index("ix_rebate_accruals_tenant_agreement_period").on(
      table.tenantId,
      table.agreementId,
      table.periodYear,
      table.periodMonth,
    ),
  ],
);

/** PHASE-060 (0204 §1; D-12 + G-76): the drop-ship chain register. */
export const dropShipLinks = pgTable(
  "drop_ship_links",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    orderId: uuid("order_id").notNull(),
    orderLineId: uuid("order_line_id").notNull(),
    purchaseOrderId: uuid("purchase_order_id"),
    poLineId: uuid("po_line_id"),
    shipConfirmedAt: timestamp("ship_confirmed_at", { withTimezone: true, mode: "string" }),
    cogsJournalId: uuid("cogs_journal_id"),
    invoiceLineId: uuid("invoice_line_id"),
    status: text("status").notNull().default("PENDING"),
    quantity: numeric("quantity", { precision: 19, scale: 4 }).notNull(),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_drop_ship_links_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_drop_ship_links_tenant_order_line").on(table.tenantId, table.orderLineId),
    index("ix_drop_ship_links_tenant_order").on(table.tenantId, table.orderId),
    index("ix_drop_ship_links_tenant_status").on(table.tenantId, table.status),
  ],
);

/** PHASE-060 (0205 §1; D-14): the contact-scoped portal accounts. */
export const portalAccounts = pgTable(
  "portal_accounts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    partnerId: uuid("partner_id").notNull(),
    contactId: uuid("contact_id"),
    displayName: text("display_name").notNull(),
    email: text("email"),
    tokenHash: char("token_hash", { length: 64 }).notNull(),
    tokenSalt: char("token_salt", { length: 32 }).notNull(),
    tokenRevealedAt: timestamp("token_revealed_at", { withTimezone: true, mode: "string" }),
    status: text("status").notNull().default("INVITED"),
    locale: text("locale").notNull().default("ar"),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true, mode: "string" }),
    loginCount: integer("login_count").notNull().default(0),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_portal_accounts_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_portal_accounts_token_hash").on(table.tokenHash),
    unique("uq_portal_accounts_partner_email")
      .on(table.tenantId, table.partnerId, table.email)
      .nullsNotDistinct(),
    index("ix_portal_accounts_tenant_partner").on(table.tenantId, table.partnerId),
  ],
);

/** PHASE-060 (0205 §2; D-15): the append-only partner credit-score history. */
export const partnerCreditScores = pgTable(
  "partner_credit_scores",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    partnerId: uuid("partner_id").notNull(),
    score: integer("score").notNull(),
    scoreClass: text("score_class").notNull(),
    factors: jsonb("factors").notNull().default({}),
    computedAt: timestamp("computed_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    computedBy: uuid("computed_by"),
    reviewTaskId: uuid("review_task_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_partner_credit_scores_id_tenant").on(table.id, table.tenantId),
    index("ix_partner_credit_scores_tenant_partner").on(
      table.tenantId,
      table.partnerId,
      table.computedAt,
    ),
  ],
);

// -----------------------------------------------------------------------------
// PHASE-061 (W-193 — T-01, migrations 0212–0214): the POS & Retail Depth
// family — the loyalty core (0212), the gift cards (0213), and the POS
// extension (0214). CR-31 · the master plan's D-02/D-04/D-07/D-11 shapes.

/** PHASE-061 (0212 §1; D-02): the loyalty program register — the earn
 * rules (per-amount or per-item), the tier ladder, the expiry policy, and
 * the valuation rate (the documented rate policy the liability journals
 * post at). */
export const loyaltyPrograms = pgTable(
  "loyalty_programs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    code: text("code").notNull(),
    earnKind: text("earn_kind").notNull().default("PER_AMOUNT"),
    earnPointsPerUnit: numeric("earn_points_per_unit", { precision: 19, scale: 4 }).notNull(),
    earnUnitAmount: numeric("earn_unit_amount", { precision: 19, scale: 4 }).notNull().default("1"),
    expiryDays: integer("expiry_days"),
    valuationRate: numeric("valuation_rate", { precision: 19, scale: 4 }).notNull().default("0.01"),
    tiers: jsonb("tiers").notNull().default(sql`'[]'::jsonb`),
    isActive: boolean("is_active").notNull().default(true),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_loyalty_programs_id_tenant").on(table.id, table.tenantId),
    unique("uq_loyalty_programs_tenant_code").on(table.tenantId, table.code),
    index("ix_loyalty_programs_tenant_active").on(table.tenantId, table.isActive),
  ],
);

/** PHASE-061 (0212 §2; D-02): the per (partner, program) loyalty account —
 * the tier and outstanding points are DERIVED reads (the ledger's fold),
 * never stored copies (the INV-043 no-cached-copies law). */
export const loyaltyAccounts = pgTable(
  "loyalty_accounts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    programId: uuid("program_id").notNull(),
    partnerId: uuid("partner_id").notNull(),
    enrolledAt: timestamp("enrolled_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    enrolledBy: uuid("enrolled_by"),
    status: text("status").notNull().default("ACTIVE"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_loyalty_accounts_id_tenant").on(table.id, table.tenantId),
    unique("uq_loyalty_accounts_active")
      .on(table.tenantId, table.programId, table.partnerId, table.status)
      .nullsNotDistinct(),
    index("ix_loyalty_accounts_tenant_partner").on(table.tenantId, table.partnerId),
    index("ix_loyalty_accounts_tenant_program").on(table.tenantId, table.programId),
  ],
);

/** PHASE-061 (0212 §3; D-02 + G-77): the append-only loyalty ledger —
 * EARN/REDEEM/EXPIRE/ADJUST with the source-document links and the
 * balance_after stamps (G-77's own substrate: earned = redeemed + expired +
 * outstanding per account, at every sweep). */
export const loyaltyTransactions = pgTable(
  "loyalty_transactions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    accountId: uuid("account_id").notNull(),
    programId: uuid("program_id").notNull(),
    partnerId: uuid("partner_id").notNull(),
    kind: text("kind").notNull(),
    points: integer("points").notNull(),
    balanceAfter: integer("balance_after").notNull(),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id"),
    valuation: numeric("valuation", { precision: 19, scale: 4 }),
    earnedOn: date("earned_on"),
    expiresOn: date("expires_on"),
    sweepBatchId: uuid("sweep_batch_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_loyalty_transactions_id_tenant").on(table.id, table.tenantId),
    index("ix_loyalty_transactions_account_created").on(
      table.tenantId,
      table.accountId,
      table.createdAt,
    ),
    index("ix_loyalty_transactions_tenant_kind_expires").on(
      table.tenantId,
      table.kind,
      table.expiresOn,
    ),
    index("ix_loyalty_transactions_source").on(
      table.tenantId,
      table.sourceType,
      table.sourceId,
    ),
    index("ix_loyalty_transactions_tenant_partner").on(
      table.tenantId,
      table.partnerId,
      table.createdAt,
    ),
  ],
);

/** PHASE-061 (0213 §1; D-04 + INV-044): the gift card register — issue,
 * balance, expiry, activation state; the balance >= 0 CHECK is INV-044's
 * floor of last resort (the service floor is the SELECT-FOR-UPDATE bound
 * inside the sale UoW). */
export const giftCards = pgTable(
  "gift_cards",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    name: text("name"),
    nameAr: text("name_ar"),
    initialAmount: numeric("initial_amount", { precision: 19, scale: 4 }).notNull(),
    balance: numeric("balance", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    expiresOn: date("expires_on"),
    status: text("status").notNull().default("ACTIVE"),
    activatedAt: timestamp("activated_at", { withTimezone: true, mode: "string" }),
    activatedBy: uuid("activated_by"),
    partnerId: uuid("partner_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_gift_cards_id_tenant").on(table.id, table.tenantId),
    unique("uq_gift_cards_tenant_code").on(table.tenantId, table.code),
    index("ix_gift_cards_tenant_status_code").on(table.tenantId, table.status, table.code),
    index("ix_gift_cards_tenant_status_balance").on(table.tenantId, table.status, table.balance),
    index("ix_gift_cards_tenant_expires").on(table.tenantId, table.expiresOn),
  ],
);

/** PHASE-061 (0213 §2; D-04 + INV-044): the append-only gift card ledger —
 * ISSUE/TOP_UP/REDEEM/EXPIRE/VOID/REVERSAL with the source-document links
 * and the reversal evidence (the offline over-spend auto-reversal's own
 * register). */
export const giftCardTransactions = pgTable(
  "gift_card_transactions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    cardId: uuid("card_id").notNull(),
    kind: text("kind").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    balanceAfter: numeric("balance_after", { precision: 19, scale: 4 }).notNull(),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id"),
    reversedTransactionId: uuid("reversed_transaction_id"),
    reversalReason: text("reversal_reason"),
    sweepBatchId: uuid("sweep_batch_id"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_gift_card_transactions_id_tenant").on(table.id, table.tenantId),
    index("ix_gift_card_transactions_card_created").on(table.tenantId, table.cardId, table.createdAt),
    index("ix_gift_card_transactions_source").on(
      table.tenantId,
      table.sourceType,
      table.sourceId,
    ),
  ],
);

/** PHASE-061 (0214 §1; D-07): the external-POS scoped-token register —
 * hashed credentials, the orders:push/catalog:read scopes, the per-token
 * rate limits, the rotation pairs (the 055 api_keys precedent). The revoke
 * is an UPDATE stamp, never a DELETE. */
export const posApiTokens = pgTable(
  "pos_api_tokens",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
    tokenNo: text("token_no").notNull(),
    keyPrefix: text("key_prefix").notNull(),
    keyHash: text("key_hash").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    scopes: text("scopes").array().notNull(),
    rateLimitPerMinute: integer("rate_limit_per_minute").notNull().default(60),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "string" }),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true, mode: "string" }),
    status: text("status").notNull().default("ACTIVE"),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "string" }),
    revokedBy: uuid("revoked_by"),
    rotatedTo: uuid("rotated_to"),
    description: text("description"),
    descriptionAr: text("description_ar"),
  },
  (table) => [
    uniqueIndex("uq_pos_api_tokens_id_tenant").on(table.id, table.tenantId),
    unique("uq_pos_api_tokens_tenant_no").on(table.tenantId, table.tokenNo),
    unique("uq_pos_api_tokens_hash").on(table.keyHash),
    index("ix_pos_api_tokens_tenant_status").on(table.tenantId, table.status),
  ],
);

/** PHASE-061 (0214 §2; D-11): the per-station cashier hardware register —
 * printers, drawers, displays, scales, label printers over
 * WebUSB/WebSerial or the desktop bridge, with the per-profile command
 * overrides. The LABEL kind carries the raw-bytes path the 062 template
 * designer consumes (the honest split recorded). */
export const posHardwareProfiles = pgTable(
  "pos_hardware_profiles",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    terminalId: uuid("terminal_id").notNull(),
    deviceKind: text("device_kind").notNull(),
    connection: text("connection").notNull().default("BRIDGE"),
    vendorId: integer("vendor_id"),
    productId: integer("product_id"),
    serialPath: text("serial_path"),
    label: text("label").notNull(),
    labelAr: text("label_ar"),
    overrides: jsonb("overrides").notNull().default(sql`'{}'::jsonb`),
    isActive: boolean("is_active").notNull().default(true),
    lastTestedAt: timestamp("last_tested_at", { withTimezone: true, mode: "string" }),
    lastTestResult: text("last_test_result"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_pos_hardware_profiles_id_tenant").on(table.id, table.tenantId),
    // PHASE-061 (W-202 — 0218's mirror): the ACTIVE-unique repair — the
    // 0214 full unique contradicted its own documented "exactly ONE
    // ACTIVE per station slot"; the PARTIAL unique index (the ACTIVE
    // rows only) restores the soft-active law: inactive rows co-exist
    // as frozen history. THE DISCLOSED BUILDER GAP: drizzle 0.45.4's
    // uniqueIndex builder cannot express NULLS NOT DISTINCT (only the
    // unique() constraint builder carries it) — the AUTHORITATIVE DDL
    // is migration 0218 (CREATE UNIQUE INDEX … NULLS NOT DISTINCT WHERE
    // is_active = true); this mirror carries the partial-scope exactly
    // and the null axis rides the migration's own truth, disclosed —
    // never a silent divergence.
    uniqueIndex("uq_pos_hardware_profiles_active")
      .on(table.tenantId, table.terminalId, table.deviceKind, table.serialPath)
      .where(sql`${table.isActive} = true`),
    index("ix_pos_hardware_profiles_tenant_terminal").on(
      table.tenantId,
      table.terminalId,
      table.deviceKind,
      table.isActive,
    ),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-062 · UX Excellence & Document Design (migrations
// 0220_ux_foundation.sql … 0227_ux_sync_conflicts.sql + the 0228 data-only
// grants block; the master plan's §0b honest inventory — TWELVE new
// tables + FOUR additive extensions mirrored above at their own tables):
// the per-user UI preferences (TB-01/OA-01) · the white-label branding
// (TB-03) · the list-operations planes (the drafts + the batch runner —
// L1-21/FD-01/FD-09) · the record-collaboration plane (FD-15) · the
// document-design planes (FD-26 the print events · FD-29 the label
// templates) · the guidance planes (TB-15/TB-22/FD-34) · the locale
// packs (H-23) · the sync-conflict resolutions (TB-34).
// ---------------------------------------------------------------------------

/** PHASE-062 (0220 §1; D-03): the per-user UI preferences — one row per
 * user: the theme, the numerals preference flag (stored here, rendered
 * in PHASE-063 — OA-01), the density, the default landing, the sidebar
 * order, the tour-completion stamps.
 * PHASE-063 (0229 §3; D-02 — the honest re-bind): the additive
 * `calendar` column — gregorian/hijri/dual, DEFAULT dual (the phase
 * doc cites a 062-delivered preference that was never delivered; the
 * column itself lands at 063); a display layer only — the fiscal
 * periods stay Gregorian. */
export const userUiPreferences = pgTable(
  "user_ui_preferences",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    userId: uuid("user_id").notNull(),
    theme: text("theme").notNull().default("system"),
    numerals: text("numerals").notNull().default("western"),
    density: text("density").notNull().default("comfortable"),
    calendar: text("calendar").notNull().default("dual"),
    defaultLanding: text("default_landing"),
    sidebarOrder: jsonb("sidebar_order").notNull().default(sql`'[]'::jsonb`),
    tourStates: jsonb("tour_states").notNull().default(sql`'{}'::jsonb`),
  },
  (table) => [
    uniqueIndex("uq_user_ui_preferences_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_user_ui_preferences_user").on(table.userId),
    index("ix_user_ui_preferences_tenant_user").on(table.tenantId, table.userId),
  ],
);

/** PHASE-062 (0220 §2; D-04): the per-tenant white-label branding — the
 * logo, the brand colors (constrained to the token slots with the
 * automatic accessible fallback), the login-screen configuration;
 * plan-gated by platform.theming.branding (TB-03). */
export const tenantBranding = pgTable(
  "tenant_branding",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    logoStorageKey: text("logo_storage_key"),
    accentPrimary: text("accent_primary"),
    accentSecondary: text("accent_secondary"),
    loginConfig: jsonb("login_config").notNull().default(sql`'{}'::jsonb`),
    enabled: boolean("enabled").notNull().default(false),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_tenant_branding_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_tenant_branding_tenant").on(table.tenantId),
    index("ix_tenant_branding_tenant_enabled").on(table.tenantId, table.enabled),
  ],
);

/** PHASE-062 (0221 §2; D-06): the autosave drafts' server-side register —
 * local-first (localStorage) then persisted per (user, surface, entity);
 * drafts NEVER post (FD-09/PP-34). */
export const documentDrafts = pgTable(
  "document_drafts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    userId: uuid("user_id").notNull(),
    surfaceKey: text("surface_key").notNull(),
    entityId: uuid("entity_id"),
    payload: jsonb("payload").notNull().default(sql`'{}'::jsonb`),
    savedAt: timestamp("saved_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_document_drafts_id_tenant").on(table.id, table.tenantId),
    // THE DISCLOSED BUILDER GAP (the 0218 mirror class): drizzle's
    // uniqueIndex builder cannot express NULLS NOT DISTINCT — the
    // AUTHORITATIVE DDL is migration 0221 (UNIQUE NULLS NOT DISTINCT);
    // this mirror carries the column set exactly, the null axis rides
    // the migration's own truth, disclosed — never a silent divergence.
    uniqueIndex("uq_document_drafts_key").on(
      table.tenantId,
      table.userId,
      table.surfaceKey,
      table.entityId,
    ),
    index("ix_document_drafts_tenant_user_surface").on(
      table.tenantId,
      table.userId,
      table.surfaceKey,
    ),
  ],
);

/** PHASE-062 (0221 §3; D-05): the batch-operations job register — the
 * L1-21 home: the per-row permission re-check at the service floor, the
 * pg-boss execution, the live progress, the reversal-only undo chain
 * (FD-01/FD-10/PP-32). */
export const bulkOperations = pgTable(
  "bulk_operations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by").notNull(),
    op: text("op").notNull(),
    surfaceKey: text("surface_key").notNull(),
    targetIds: jsonb("target_ids").notNull().default(sql`'[]'::jsonb`),
    params: jsonb("params").notNull().default(sql`'{}'::jsonb`),
    status: text("status").notNull().default("pending"),
    progressDone: integer("progress_done").notNull().default(0),
    progressTotal: integer("progress_total").notNull().default(0),
    results: jsonb("results").notNull().default(sql`'[]'::jsonb`),
    undoOf: uuid("undo_of"),
    error: text("error"),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "string" }),
    finishedAt: timestamp("finished_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_bulk_operations_id_tenant").on(table.id, table.tenantId),
    index("ix_bulk_operations_tenant_status_created").on(
      table.tenantId,
      table.status,
      table.createdAt,
    ),
    index("ix_bulk_operations_tenant_undo_of").on(table.tenantId, table.undoOf),
  ],
);

/** PHASE-062 (0222 §1; D-08): the per-record comments with the parsed
 * @mentions — the collaboration plane over every entity; visibility
 * follows the record's own permissions at the service seam; soft
 * edit/delete stamps only (FD-15/FD-16). */
export const recordComments = pgTable(
  "record_comments",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by").notNull(),
    recordType: text("record_type").notNull(),
    recordId: uuid("record_id").notNull(),
    body: text("body").notNull(),
    mentions: jsonb("mentions").notNull().default(sql`'[]'::jsonb`),
    editedAt: timestamp("edited_at", { withTimezone: true, mode: "string" }),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_record_comments_id_tenant").on(table.id, table.tenantId),
    index("ix_record_comments_record_created").on(
      table.tenantId,
      table.recordType,
      table.recordId,
      table.createdAt,
    ),
    index("ix_record_comments_tenant_mentions").on(
      table.tenantId,
      table.createdBy,
      table.createdAt,
    ),
  ],
);

/** PHASE-062 (0223 §2; D-09): the append-only print/reprint/batch/PDF
 * register — a reprint REQUIRES a reason (the CHECK floor — FD-26). */
export const printEvents = pgTable(
  "print_events",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    printedBy: uuid("printed_by").notNull(),
    kind: text("kind").notNull(),
    documentType: text("document_type").notNull(),
    documentId: uuid("document_id"),
    reason: text("reason"),
    pages: integer("pages"),
    metadata: jsonb("metadata").notNull().default(sql`'{}'::jsonb`),
  },
  (table) => [
    uniqueIndex("uq_print_events_id_tenant").on(table.id, table.tenantId),
    index("ix_print_events_tenant_document").on(
      table.tenantId,
      table.documentType,
      table.documentId,
      table.createdAt,
    ),
    index("ix_print_events_tenant_created").on(table.tenantId, table.createdAt),
  ],
);

/** PHASE-062 (0223 §3; D-09): the barcode label designer's register — the
 * paper, the barcode kind, the field mapping, the layout grid; the print
 * path consumes the W-202 ESC/POS label builders (FD-29). */
export const barcodeLabelTemplates = pgTable(
  "barcode_label_templates",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    paper: text("paper").notNull().default("LABEL_50x30"),
    barcodeKind: text("barcode_kind").notNull().default("CODE128"),
    widthMm: numeric("width_mm", { precision: 6, scale: 2 }).notNull().default("50"),
    heightMm: numeric("height_mm", { precision: 6, scale: 2 }).notNull().default("30"),
    columnsPerRow: integer("columns_per_row").notNull().default(1),
    fields: jsonb("fields").notNull().default(sql`'{}'::jsonb`),
    isActive: boolean("is_active").notNull().default(true),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_barcode_label_templates_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_barcode_label_templates_tenant_code").on(table.tenantId, table.code),
    index("ix_barcode_label_templates_tenant_active").on(table.tenantId, table.isActive),
  ],
);

/** PHASE-062 (0224 §1; D-12): the first-10-minutes onboarding checklist —
 * one row per user: create an item, post an invoice, run a report
 * (TB-15). */
export const onboardingChecklistStates = pgTable(
  "onboarding_checklist_states",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    userId: uuid("user_id").notNull(),
    itemCreated: boolean("item_created").notNull().default(false),
    itemCompletedAt: timestamp("item_completed_at", { withTimezone: true, mode: "string" }),
    invoicePosted: boolean("invoice_posted").notNull().default(false),
    invoiceCompletedAt: timestamp("invoice_completed_at", { withTimezone: true, mode: "string" }),
    reportRun: boolean("report_run").notNull().default(false),
    reportCompletedAt: timestamp("report_completed_at", { withTimezone: true, mode: "string" }),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_onboarding_checklist_states_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_onboarding_checklist_states_user").on(table.userId),
    index("ix_onboarding_checklist_tenant_user").on(table.tenantId, table.userId),
  ],
);

/** PHASE-062 (0224 §2; D-12): the in-app changelog — bilingual versioned
 * entries; later exposed as the public feed by PHASE-065 (TB-22). */
export const changelogEntries = pgTable(
  "changelog_entries",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    entryVersion: text("entry_version").notNull(),
    title: jsonb("title").notNull(),
    body: jsonb("body").notNull().default(sql`'{}'::jsonb`),
    publishedAt: timestamp("published_at", { withTimezone: true, mode: "string" }),
    isPublished: boolean("is_published").notNull().default(false),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_changelog_entries_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_changelog_entries_tenant_version").on(table.tenantId, table.entryVersion),
    index("ix_changelog_entries_tenant_published").on(
      table.tenantId,
      table.isPublished,
      table.publishedAt,
    ),
  ],
);

/** PHASE-062 (0224 §3; D-12): the report-a-problem register — the screen
 * route, the user agent, the context snapshot, the optional screenshot
 * (FD-34). */
export const problemReports = pgTable(
  "problem_reports",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    userId: uuid("user_id").notNull(),
    screenRoute: text("screen_route").notNull(),
    userAgent: text("user_agent"),
    context: jsonb("context").notNull().default(sql`'{}'::jsonb`),
    description: text("description").notNull(),
    screenshotFileId: uuid("screenshot_file_id"),
    status: text("status").notNull().default("OPEN"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true, mode: "string" }),
    resolutionNote: text("resolution_note"),
  },
  (table) => [
    uniqueIndex("uq_problem_reports_id_tenant").on(table.id, table.tenantId),
    index("ix_problem_reports_tenant_status_created").on(
      table.tenantId,
      table.status,
      table.createdAt,
    ),
  ],
);

/** PHASE-062 (0225 §1; D-13): the pluggable locale packs — translation
 * data living OUTSIDE the code as installable rows; AR/EN stay canonical
 * (the parity rule stays AR/EN-only, the boundary documented); the
 * fallback ladder pack → en → the key itself (H-23). */
export const localePacks = pgTable(
  "locale_packs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    installedBy: uuid("installed_by"),
    code: text("code").notNull(),
    name: jsonb("name").notNull(),
    direction: text("direction").notNull().default("ltr"),
    messages: jsonb("messages").notNull().default(sql`'{}'::jsonb`),
    packVersion: integer("pack_version").notNull().default(1),
    isEnabled: boolean("is_enabled").notNull().default(false),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_locale_packs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_locale_packs_tenant_code").on(table.tenantId, table.code),
    index("ix_locale_packs_tenant_enabled").on(table.tenantId, table.isEnabled),
  ],
);

/** PHASE-062 (0227 §1; D-14): the user-facing sync-conflict resolutions —
 * the conflict list + the resolution acts (keep-server/keep-client/
 * manual-merge) with the audit event per resolution; over the EXISTING
 * sync conflict records, never a rewrite of the engine (TB-34). */
export const syncConflictResolutions = pgTable(
  "sync_conflict_resolutions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    resolvedBy: uuid("resolved_by").notNull(),
    deviceId: uuid("device_id"),
    inboxCommandId: uuid("inbox_command_id"),
    entityType: text("entity_type").notNull(),
    entityRef: jsonb("entity_ref").notNull().default(sql`'{}'::jsonb`),
    conflictKind: text("conflict_kind").notNull(),
    resolution: text("resolution").notNull(),
    resolutionNote: text("resolution_note"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_sync_conflict_resolutions_id_tenant").on(table.id, table.tenantId),
    index("ix_sync_conflict_resolutions_tenant_created").on(table.tenantId, table.createdAt),
    index("ix_sync_conflict_resolutions_tenant_device").on(table.tenantId, table.deviceId),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-063 · Gulf & Arabic Differentiators (migrations
// 0229_localization_seasons.sql + 0230_localization_islamic_finance.sql +
// the 0231 data-only grants block; the master plan's §0b honest inventory —
// FIVE new tables + the ONE additive user_ui_preferences calendar extension
// mirrored above at its own table): the season packs + their per-item demand
// profiles (DF-02 — the 043 reorder feed) · the murabaha/tawarruq template
// pack + the contracts + the installment schedules (DF-10 — no interest by
// construction, G-79's own register).
// ---------------------------------------------------------------------------

/** PHASE-063 (0229 §1; D-05): the season packs — Ramadan/Hajj/Eid/custom
 * windows with the seasonal budget templates (consumed by the EXISTING
 * budgeting planes, never a parallel budgets table) + the shift patterns
 * (the payload the 045 roster engine consumes, never a second roster
 * engine). */
export const seasonPacks = pgTable(
  "season_packs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    kind: text("kind").notNull(),
    windowStart: date("window_start").notNull(),
    windowEnd: date("window_end").notNull(),
    budgetTemplate: jsonb("budget_template").notNull().default(sql`'{}'::jsonb`),
    shiftPattern: jsonb("shift_pattern").notNull().default(sql`'{}'::jsonb`),
    status: text("status").notNull().default("draft"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_season_packs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_season_packs_tenant_name").on(table.tenantId, table.name),
    index("ix_season_packs_tenant_kind_window").on(table.tenantId, table.kind, table.windowStart),
  ],
);

/** PHASE-063 (0229 §2; D-05): the per-item seasonal demand profiles — the
 * uplift/factor fields feeding the 043 reorder suggestions through the
 * EXISTING MRP engine's demand hooks (063 never re-implements reorder
 * math). */
export const seasonDemandProfiles = pgTable(
  "season_demand_profiles",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    packId: uuid("pack_id").notNull(),
    itemId: uuid("item_id").notNull(),
    upliftPct: numeric("uplift_pct", { precision: 9, scale: 4 }).notNull().default("0"),
    demandFactor: numeric("demand_factor", { precision: 9, scale: 4 }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_season_demand_profiles_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_season_demand_profiles_pack_item").on(
      table.tenantId,
      table.packId,
      table.itemId,
    ),
  ],
);

/** PHASE-063 (0230 §1; D-06): the murabaha/tawarruq template pack — the
 * three account refs (cost · markup-receivable · Islamic-finance-profit)
 * bound to the chart of accounts, pairwise distinct (G-79's own shape);
 * the platform ships accounting structures, not religious rulings. */
export const islamicFinanceProducts = pgTable(
  "islamic_finance_products",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    structure: text("structure").notNull(),
    costAccountId: uuid("cost_account_id").notNull(),
    markupReceivableAccountId: uuid("markup_receivable_account_id").notNull(),
    profitAccountId: uuid("profit_account_id").notNull(),
    status: text("status").notNull().default("active"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_islamic_finance_products_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_islamic_finance_products_tenant_code").on(table.tenantId, table.code),
    index("ix_islamic_finance_products_tenant_structure").on(
      table.tenantId,
      table.structure,
      table.status,
    ),
  ],
);

/** PHASE-063 (0230 §2; D-06): the Islamic-finance contracts — customer +
 * product + cost amount + FIXED markup (recognized ONCE as profit, never
 * re-valued with time) + the installment count + the SoD stamps (creator ≠
 * poster — the phase doc's own law). */
export const islamicFinanceContracts = pgTable(
  "islamic_finance_contracts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    contractNo: text("contract_no").notNull(),
    customerId: uuid("customer_id").notNull(),
    productId: uuid("product_id").notNull(),
    costAmount: numeric("cost_amount", { precision: 19, scale: 4 }).notNull(),
    markupAmount: numeric("markup_amount", { precision: 19, scale: 4 }).notNull(),
    installmentCount: integer("installment_count").notNull(),
    startDate: date("start_date").notNull(),
    status: text("status").notNull().default("draft"),
    createdBy: uuid("created_by"),
    postedBy: uuid("posted_by"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_islamic_finance_contracts_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_islamic_finance_contracts_tenant_no").on(table.tenantId, table.contractNo),
    index("ix_islamic_finance_contracts_tenant_status_customer").on(
      table.tenantId,
      table.status,
      table.customerId,
    ),
  ],
);

/** PHASE-063 (0230 §3; D-06): the installment schedules — the cost/markup/
 * total split with the murabaha identity at the SQL floor (total = cost +
 * markup); every posting set rides the EXISTING posting engine. */
export const islamicFinanceInstallments = pgTable(
  "islamic_finance_installments",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    contractId: uuid("contract_id").notNull(),
    seqNo: integer("seq_no").notNull(),
    dueDate: date("due_date").notNull(),
    totalAmount: numeric("total_amount", { precision: 19, scale: 4 }).notNull(),
    costAmount: numeric("cost_amount", { precision: 19, scale: 4 }).notNull(),
    markupAmount: numeric("markup_amount", { precision: 19, scale: 4 }).notNull(),
    status: text("status").notNull().default("scheduled"),
    paidOn: date("paid_on"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_islamic_finance_installments_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_islamic_finance_installments_contract_seq").on(
      table.tenantId,
      table.contractId,
      table.seqNo,
    ),
    index("ix_islamic_finance_installments_tenant_contract_due").on(
      table.tenantId,
      table.contractId,
      table.dueDate,
    ),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-064 · AI Copilot & Intelligent Automation (migrations
// 0233_ai_core.sql + the 0234 data-only grants block; the master plan's
// §0b honest inventory — CR-34: the register-recorded reversal of the
// documented non-goal #9, the guardrails as INVARIANTS, INV-045's own
// register): the tenant settings + the append-only audit ledger + the
// staged-drafts suggestions ledger + the append-only cost ledger.
// ---------------------------------------------------------------------------

/** PHASE-064 (0233 §1; D-02/D-19): the tenant AI settings — the opt-in
 * DEFAULT FALSE (a fresh tenant is OFF by construction), the provider
 * configuration as data (the port law: secret fields sealed per the 041
 * envelope discipline at the service plane), and the cost caps with the
 * hard-stop floor (a cap of zero stops every billable call). */
export const aiSettings = pgTable(
  "ai_settings",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    optIn: boolean("opt_in").notNull().default(false),
    providerId: text("provider_id").notNull().default("scripted"),
    providerConfig: jsonb("provider_config").notNull().default(sql`'{}'::jsonb`),
    monthlyCostCap: numeric("monthly_cost_cap", { precision: 19, scale: 4 }).notNull().default("0"),
    alertThresholdPct: numeric("alert_threshold_pct", { precision: 5, scale: 2 })
      .notNull()
      .default("80.00"),
    costCurrency: text("cost_currency").notNull().default("USD"),
    note: text("note"),
    noteAr: text("note_ar"),
  },
  (table) => [
    uniqueIndex("uq_ai_settings_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_ai_settings_tenant").on(table.tenantId),
  ],
);

/** PHASE-064 (0233 §2; INV-045 clause (3)): the append-only audit ledger
 * of every model call — the actor, the feature, the provider/model, the
 * prompt shape, the tools invoked, the result disposition; INSERT +
 * SELECT only at the grants floor (an audit row is a fact). */
export const aiInteractions = pgTable(
  "ai_interactions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    actorUserId: uuid("actor_user_id"),
    feature: text("feature").notNull(),
    providerId: text("provider_id").notNull(),
    model: text("model").notNull(),
    promptTokens: integer("prompt_tokens"),
    completionTokens: integer("completion_tokens"),
    toolCalls: jsonb("tool_calls").notNull().default(sql`'[]'::jsonb`),
    outcome: jsonb("outcome").notNull().default(sql`'{}'::jsonb`),
    disposition: text("disposition").notNull(),
    durationMs: integer("duration_ms"),
  },
  (table) => [
    uniqueIndex("uq_ai_interactions_id_tenant").on(table.id, table.tenantId),
    index("ix_ai_interactions_tenant_created").on(table.tenantId, table.createdAt),
    index("ix_ai_interactions_tenant_actor").on(table.tenantId, table.actorUserId),
  ],
);

/** PHASE-064 (0233 §3; D-05/D-06 + INV-045 clause (1)): the staged-drafts
 * and suggestions ledger — every AI output that would mutate a financial
 * record lands HERE as a staged draft for human confirmation, never as a
 * write; the deterministic suggesters carry no model call (the 058 fence
 * precedent — the provenance link is present only where a model call
 * produced the suggestion). */
export const aiSuggestions = pgTable(
  "ai_suggestions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    type: text("type").notNull(),
    payload: jsonb("payload").notNull().default(sql`'{}'::jsonb`),
    status: text("status").notNull().default("pending"),
    confidence: numeric("confidence", { precision: 9, scale: 4 }),
    targetEntityType: text("target_entity_type"),
    targetEntityId: uuid("target_entity_id"),
    aiInteractionId: uuid("ai_interaction_id"),
    source: text("source").notNull().default("inline"),
    reviewedBy: uuid("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true, mode: "string" }),
    reviewNote: text("review_note"),
  },
  (table) => [
    uniqueIndex("uq_ai_suggestions_id_tenant").on(table.id, table.tenantId),
    index("ix_ai_suggestions_tenant_type_status").on(table.tenantId, table.type, table.status),
    index("ix_ai_suggestions_tenant_target").on(
      table.tenantId,
      table.targetEntityType,
      table.targetEntityId,
    ),
  ],
);

/** PHASE-064 (0233 §4; INV-045 clause (4)): the append-only cost ledger —
 * every call's tokens + cost + the accounting period; the tenant cap
 * hard-stop's own source (a cost line is never edited). */
export const aiCostLedgers = pgTable(
  "ai_cost_ledgers",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    aiInteractionId: uuid("ai_interaction_id"),
    feature: text("feature").notNull(),
    providerId: text("provider_id").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    costAmount: numeric("cost_amount", { precision: 19, scale: 4 }).notNull(),
    currencyCode: text("currency_code").notNull().default("USD"),
    periodStart: date("period_start").notNull(),
  },
  (table) => [
    uniqueIndex("uq_ai_cost_ledgers_id_tenant").on(table.id, table.tenantId),
    index("ix_ai_cost_ledgers_tenant_period").on(table.tenantId, table.periodStart),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-065 · Growth Platform & Customer Success (migrations
// 0236_growth_channel.sql + 0237_growth_telemetry.sql +
// 0238_growth_feedback.sql + the 0239 data-only grants block; the
// master plan's §0b honest inventory — CR-35: the referral program +
// the partner program + the telemetry + the health scores + the
// campaigns + the public voting board; the D-03 tenant/platform RLS
// split is the law, not a style choice): the ELEVEN tables — the
// channel five, the telemetry four, the public feedback two. The
// append-only ledgers (reward_credits · usage_events ·
// feature_request_votes) carry INSERT + SELECT only at the grants
// floor; the usage_events privacy law is STRUCTURAL (the closed
// vocabulary CHECK + dimension columns only + NO payload column —
// D-11).
// ---------------------------------------------------------------------------

/** PHASE-065 (0236 §1; D-03/D-08): the tenant's own referral-code
 * register — the public code shape floor (^[A-Z0-9]{6,24}$), the
 * ACTIVE/RETIRED ladder, and the redemption cap arithmetic (NULL cap
 * = unlimited; the count never exceeds the cap). */
export const referralCodes = pgTable(
  "referral_codes",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    code: varchar("code", { length: 24 }).notNull(),
    label: varchar("label", { length: 120 }),
    status: varchar("status", { length: 20 }).notNull().default("ACTIVE"),
    maxRedemptions: integer("max_redemptions"),
    redemptionCount: integer("redemption_count").notNull().default(0),
  },
  (table) => [
    uniqueIndex("uq_referral_codes_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_referral_codes_code").on(table.code),
    index("ix_referral_codes_tenant").on(table.tenantId),
  ],
);

/** PHASE-065 (0236 §2; D-07 — the append-only credit ledger): grant
 * rows positive + application rows negative; the balance is a SUM,
 * never a mutated column; the source-shape CHECKs make the two row
 * kinds structurally disjoint (a REFERRAL_GRANT carries the code +
 * the attributed tenant; an INVOICE_APPLICATION carries the applied
 * invoice); the price tables are NEVER touched. */
export const rewardCredits = pgTable(
  "reward_credits",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    sourceType: varchar("source_type", { length: 30 }).notNull(),
    sourceReferralCode: varchar("source_referral_code", { length: 24 }),
    attributedTenantId: uuid("attributed_tenant_id"),
    appliedInvoiceId: uuid("applied_invoice_id"),
    grantedBy: varchar("granted_by", { length: 100 }),
    note: varchar("note", { length: 200 }),
  },
  (table) => [
    uniqueIndex("uq_reward_credits_id_tenant").on(table.id, table.tenantId),
    index("ix_reward_credits_tenant").on(table.tenantId),
    index("ix_reward_credits_application").on(table.tenantId, table.appliedInvoiceId),
  ],
);

/** PHASE-065 (0236 §3; D-09 — the platform-scoped partner register):
 * the code shape floor + the margin band (0..100) + the status ladder
 * + the hashed portal credential (the "{salt}.{secret}" shape's
 * hashed side — length >= 64 when present, never plaintext).
 * PHASE-065 (W-271 — 0242 §1; D-10): the white-label brand jsonb
 * {primaryColor (HEX), logoUrl, tagline} — the 062 tenant_branding
 * shape precedent (the CHECK floors live in the migration; a column
 * extension, never a new register). */
export const partnerAccounts = pgTable(
  "partner_accounts",
  {
    ...standardColumns,
    code: varchar("code", { length: 20 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    contactName: varchar("contact_name", { length: 120 }),
    contactEmail: varchar("contact_email", { length: 254 }).notNull(),
    marginPercent: numeric("margin_percent", { precision: 5, scale: 2 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("ACTIVE"),
    loginSecretHash: varchar("login_secret_hash", { length: 200 }),
    brand: jsonb("brand"),
  },
  (table) => [
    uniqueIndex("uq_partner_accounts_code").on(table.code),
    index("ix_partner_accounts_status").on(table.status),
  ],
);

/** PHASE-065 (0236 §4; D-02/D-09 — the attribution + RECORDED-CONSENT
 * link): acceptance #3's own letter "no tenant data access without
 * recorded consent" rides this row — the review-pair law
 * (consent_granted_at ⇔ consent_granted_by complete together) + the
 * closed consent_scope vocabulary (STATUS_ONLY); a partner without a
 * recorded consent row sees NOTHING. */
export const partnerTenantLinks = pgTable(
  "partner_tenant_links",
  {
    ...standardColumns,
    partnerId: uuid("partner_id").notNull(),
    tenantId: uuid("tenant_id").notNull(),
    attributedAt: timestamp("attributed_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    consentGrantedAt: timestamp("consent_granted_at", { withTimezone: true, mode: "string" }),
    consentGrantedBy: varchar("consent_granted_by", { length: 100 }),
    consentScope: varchar("consent_scope", { length: 20 }),
  },
  (table) => [
    uniqueIndex("uq_partner_tenant_links_pair").on(table.partnerId, table.tenantId),
    index("ix_partner_tenant_links_tenant").on(table.tenantId),
  ],
);

/** PHASE-065 (0236 §5; D-09/CR-29 — the monthly margin statements):
 * statements, NEVER payouts or postings (the posting-engine monopoly
 * held); the tie CHECK pins commission_amount to the revenue × margin
 * product at the money-decimals scale — the D-15 reconciliation
 * discipline at the schema floor. */
export const partnerCommissionStatements = pgTable(
  "partner_commission_statements",
  {
    ...standardColumns,
    partnerId: uuid("partner_id").notNull(),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    attributedRevenue: numeric("attributed_revenue", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    marginPercent: numeric("margin_percent", { precision: 5, scale: 2 }).notNull(),
    commissionAmount: numeric("commission_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
    computedAt: timestamp("computed_at", { withTimezone: true, mode: "string" }),
    computedBy: varchar("computed_by", { length: 100 }),
  },
  (table) => [
    uniqueIndex("uq_partner_commission_period").on(
      table.partnerId,
      table.periodStart,
      table.periodEnd,
    ),
  ],
);

/** PHASE-065 (0237 §1; D-11 — the ai_settings precedent's exact
 * shape): ONE row per tenant carrying the telemetry opt-out floor
 * (DEFAULT FALSE: telemetry on, the tenant's own switch — an
 * opted-out tenant produces ZERO usage_events rows; the emit path
 * drops before the write). */
export const growthSettings = pgTable(
  "growth_settings",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    telemetryOptOut: boolean("telemetry_opt_out").notNull().default(false),
  },
  (table) => [
    uniqueIndex("uq_growth_settings_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_growth_settings_tenant").on(table.tenantId),
  ],
);

/** PHASE-065 (0237 §2; D-11 — THE PRIVACY LAW, structural): the
 * append-only high-write telemetry register with the closed event
 * vocabulary (module.activity · report.run · entity.created ·
 * feature.adopted — a CHECK constraint) and dimension columns ONLY
 * (module/entity_type/feature_key/locale/plan_key — closed sets) —
 * NO payload, jsonb, or free-text column AT ALL; INSERT + SELECT
 * only at the grants floor. */
export const usageEvents = pgTable(
  "usage_events",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    eventKey: varchar("event_key", { length: 40 }).notNull(),
    module: varchar("module", { length: 30 }),
    entityType: varchar("entity_type", { length: 40 }),
    featureKey: varchar("feature_key", { length: 60 }),
    locale: varchar("locale", { length: 8 }),
    planKey: varchar("plan_key", { length: 30 }),
    occurredAt: timestamp("occurred_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_usage_events_id_tenant").on(table.id, table.tenantId),
    index("ix_usage_events_tenant_key_time").on(
      table.tenantId,
      table.eventKey,
      table.occurredAt.desc(),
    ),
    // The retention sweep's BRIN probe (the created_at range scan) —
    // mirrored as the plain created_at index (the 0223 partial-index
    // mirror precedent: the modifier lives in the SQL, the mirror
    // carries the shape).
    index("ix_usage_events_created_brin").on(table.createdAt),
  ],
);

/** PHASE-065 (0237 §3; D-13 — the advisory health register): ONE row
 * per tenant, the three documented axes (login cadence + module
 * breadth + support signals, each 0..100) + the band ladder
 * (HEALTHY/WATCH/AT_RISK) + the risk_flags closed vocabulary;
 * ADVISORY ONLY — never an entitlement, never a billing input, never
 * a suspension trigger. */
export const customerHealthScores = pgTable(
  "customer_health_scores",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    score: numeric("score", { precision: 5, scale: 2 }).notNull(),
    band: varchar("band", { length: 10 }).notNull(),
    loginCadenceScore: numeric("login_cadence_score", { precision: 5, scale: 2 }).notNull(),
    breadthScore: numeric("breadth_score", { precision: 5, scale: 2 }).notNull(),
    supportScore: numeric("support_score", { precision: 5, scale: 2 }).notNull(),
    riskFlags: text("risk_flags").array().notNull().default([]),
    computedAt: timestamp("computed_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    computedBy: varchar("computed_by", { length: 20 }).notNull().default("SWEEP"),
  },
  (table) => [
    uniqueIndex("uq_customer_health_scores_tenant").on(table.tenantId),
    index("ix_customer_health_scores_band").on(table.band),
  ],
);

/** PHASE-065 (0237 §4; D-16 — the bilingual campaign register):
 * ANNOUNCEMENT | TIP with the jsonb segment (plans/locales/usage
 * floors), the DRAFT → SCHEDULED → ACTIVE → COMPLETED/RETIRED ladder
 * with the published-shape law (ACTIVE/COMPLETED ⇔ published_at),
 * and the channel vocabulary (the 062 inbox + the 041 outbox ONLY —
 * never a second notification engine). */
export const announcementCampaigns = pgTable(
  "announcement_campaigns",
  {
    ...standardColumns,
    kind: varchar("kind", { length: 15 }).notNull(),
    title: jsonb("title").notNull(),
    body: jsonb("body").notNull(),
    segment: jsonb("segment").notNull(),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
    channel: varchar("channel", { length: 15 }).notNull().default("IN_APP"),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true, mode: "string" }),
    publishedAt: timestamp("published_at", { withTimezone: true, mode: "string" }),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "string" }),
    deliveredCount: integer("delivered_count").notNull().default(0),
    createdBy: varchar("created_by", { length: 100 }).notNull(),
  },
  (table) => [
    index("ix_announcement_campaigns_board").on(table.status, table.scheduledAt),
  ],
);

/** PHASE-065 (0238 §1; D-19 — the public feedback board register):
 * the bilingual title/body pair, the OPEN → PLANNED → IN_PROGRESS →
 * SHIPPED | DECLINED | HIDDEN ladder, and the maintained vote_count
 * aggregate (updated in the vote transaction, reconciled by the
 * definer projection at read). */
export const featureRequests = pgTable(
  "feature_requests",
  {
    ...standardColumns,
    title: varchar("title", { length: 140 }).notNull(),
    body: varchar("body", { length: 2000 }).notNull(),
    category: varchar("category", { length: 30 }),
    status: varchar("status", { length: 20 }).notNull().default("OPEN"),
    submitterFingerprint: varchar("submitter_fingerprint", { length: 64 }),
    voteCount: integer("vote_count").notNull().default(0),
  },
  (table) => [
    index("ix_feature_requests_board").on(table.status, table.voteCount.desc()),
  ],
);

/** PHASE-065 (0238 §2; D-19 — the append-only vote ledger): the
 * fingerprint-deduped votes — ONE vote per request per fingerprint
 * (the unique pair law); the SHA-256 of IP + UA + day hashed at the
 * edge, no raw PII stored; INSERT + SELECT only at the grants
 * floor. */
export const featureRequestVotes = pgTable(
  "feature_request_votes",
  {
    ...standardColumns,
    featureRequestId: uuid("feature_request_id").notNull(),
    voterFingerprint: varchar("voter_fingerprint", { length: 64 }).notNull(),
  },
  (table) => [
    uniqueIndex("uq_feature_request_votes_pair").on(
      table.featureRequestId,
      table.voterFingerprint,
    ),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-066 · IFRS Advanced Compliance I — Measurements & Provisions
// (migrations 0249_ifrs_measurement_core.sql + 0250_ifrs_impairment_
// family.sql + 0251_ifrs_going_concern.sql + 0252_ifrs_ecl.sql + the
// 0253 data-only grants block; the master plan's §0b honest inventory —
// CR-42: the measurement/provision family; the D-02 tenant-plane law —
// ALL ELEVEN registers are the tenant's own compliance data, NO
// platform-plane register this phase): the estimate-family five, the
// impairment family three (the assets additive columns for IFRS 5/IAS 40
// ride the 0037 asset register above — the 0108 extension precedent),
// the going-concern assessment, the ECL pair. The append-only fact
// ledgers (provision_movements · impairment_tests · ecl_runs) carry
// INSERT + SELECT only at the grants floor (the D-03 law); every
// measurement posting rides the EXISTING posting engine (D-04); every
// tenant-entered estimate carries its source evidence (D-05 — the
// REQUIRES_VERIFICATION worksheet law).
// ---------------------------------------------------------------------------

/** PHASE-066 (0249 §1; D-02/D-05): the IAS 24 related-party relation
 * graph — the typed taxonomy (party: partner/employee/group entity ×
 * relation: ownership/control/KMP/family) with the two endpoint refs,
 * the ownership share band (0..100), and the evidence citation (no
 * relation without its source — the W-287 service's SoD typed
 * rejection without it). */
export const relatedPartyRelations = pgTable(
  "related_party_relations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    partyType: varchar("party_type", { length: 20 }).notNull(),
    partyRef: uuid("party_ref").notNull(),
    relatedType: varchar("related_type", { length: 20 }).notNull(),
    relatedPartyRef: uuid("related_party_ref"),
    relationDetails: text("relation_details"),
    sharePct: numeric("share_pct", { precision: 5, scale: 2 }),
    evidence: text("evidence"),
    status: varchar("status", { length: 20 }).notNull().default("ACTIVE"),
  },
  (table) => [
    uniqueIndex("uq_related_party_relations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_related_party_relations_tenant_code").on(table.tenantId, table.code),
    index("ix_related_party_relations_tenant_type_status").on(
      table.tenantId,
      table.relatedType,
      table.status,
    ),
    index("ix_related_party_relations_tenant_party").on(
      table.tenantId,
      table.partyType,
      table.partyRef,
    ),
  ],
);

/** PHASE-066 (0249 §2; D-05/D-06): the IAS 20 government-grants register
 * — the per-grant recognition-method election (deferred income over
 * the vesting schedule through the 068 interface with the manual
 * fallback, or deduction from asset), the condition tracking with the
 * forfeiture-risk flag (the BR-111 flip's own inputs), and the
 * source-evidence citation. */
export const governmentGrants = pgTable(
  "government_grants",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    grantor: varchar("grantor", { length: 200 }).notNull(),
    description: text("description").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    recognitionMethod: varchar("recognition_method", { length: 30 }).notNull(),
    vestingMonths: integer("vesting_months"),
    conditions: jsonb("conditions").notNull().default(sql`'{}'::jsonb`),
    conditionStatus: varchar("condition_status", { length: 20 })
      .notNull()
      .default("PENDING"),
    forfeitureRisk: boolean("forfeiture_risk").notNull().default(false),
    sourceEvidence: text("source_evidence"),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
  },
  (table) => [
    uniqueIndex("uq_government_grants_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_government_grants_tenant_code").on(table.tenantId, table.code),
    index("ix_government_grants_tenant_status").on(table.tenantId, table.status),
  ],
);

/** PHASE-066 (0249 §3; D-05 + the BR-110 gate): the IAS 37 provisions
 * register — the typed taxonomy (warranty/litigation/onerous_contract/
 * restructuring/other), the measurement basis with its source evidence
 * (the worksheet refuses to post without it), the recognition
 * checklist jsonb (the present-obligation/probable-outflow/
 * reliable-estimate trio), and the warranty derivation link (D-14: the
 * 039 liability stays posted; the register VIEWS it, reconciled never
 * re-posted). */
export const provisions = pgTable(
  "provisions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    type: varchar("type", { length: 30 }).notNull(),
    description: text("description").notNull(),
    measurementBasis: text("measurement_basis").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    recognitionChecklist: jsonb("recognition_checklist")
      .notNull()
      .default(sql`'{}'::jsonb`),
    sourceEvidence: text("source_evidence"),
    warrantyLink: text("warranty_link"),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
  },
  (table) => [
    uniqueIndex("uq_provisions_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_provisions_tenant_code").on(table.tenantId, table.code),
    index("ix_provisions_tenant_type_status").on(table.tenantId, table.type, table.status),
  ],
);

/** PHASE-066 (0249 §4; D-03 — the append-only fact ledger): the
 * provision movements — addition/use/release/reversal with the
 * kind↔sign law (ADDITION positive; USE + RELEASE negative; REVERSAL
 * the negation of the reversed row), the composite-FK provision +
 * engine-journal links; the balance is a SUM over the ledger, never a
 * mutated column; INSERT + SELECT only at the grants floor. */
export const provisionMovements = pgTable(
  "provision_movements",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    provisionId: uuid("provision_id").notNull(),
    kind: varchar("kind", { length: 20 }).notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    journalId: uuid("journal_id"),
    note: varchar("note", { length: 200 }),
    movedAt: timestamp("moved_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_provision_movements_id_tenant").on(table.id, table.tenantId),
    index("ix_provision_movements_tenant_provision_time").on(
      table.tenantId,
      table.provisionId,
      table.movedAt,
    ),
  ],
);

/** PHASE-066 (0249 §5; D-05): the IAS 37 contingencies register — the
 * possible-outflow ladder (REMOTE/POSSIBLE/PROBABLE) with the amount
 * estimate (nullable — a possible obligation may not be reliably
 * estimable); DISCLOSURE-ONLY BY CONSTRUCTION: no journal link column
 * exists at all — a contingency is disclosed, never recognized. */
export const contingencies = pgTable(
  "contingencies",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    nature: varchar("nature", { length: 120 }).notNull(),
    description: text("description").notNull(),
    possibleOutflow: varchar("possible_outflow", { length: 20 }).notNull(),
    amountEstimate: numeric("amount_estimate", { precision: 19, scale: 4 }),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    sourceEvidence: text("source_evidence"),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
  },
  (table) => [
    uniqueIndex("uq_contingencies_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_contingencies_tenant_code").on(table.tenantId, table.code),
    index("ix_contingencies_tenant_outflow_status").on(
      table.tenantId,
      table.possibleOutflow,
      table.status,
    ),
  ],
);

/** PHASE-066 (0250 §1; D-02/D-15): the cash-generating-unit register —
 * the IAS 36 allocation anchor with the approval gate (approved_by ⇔
 * approved_at, the review-pair law: arbitrary CGU splits distort
 * impairment, so definition changes require the
 * ifrs.impairment.approve authority). */
export const cgus = pgTable(
  "cgus",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    nameAr: varchar("name_ar", { length: 160 }),
    description: text("description"),
    status: varchar("status", { length: 20 }).notNull().default("ACTIVE"),
    approvedBy: uuid("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_cgus_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_cgus_tenant_code").on(table.tenantId, table.code),
    index("ix_cgus_tenant_status").on(table.tenantId, table.status),
  ],
);

/** PHASE-066 (0250 §2; D-03 — the append-only result-row ledger): the
 * IAS 36 impairment tests — the indicator checklist (the standard's
 * own criteria), the recoverable-amount trio (FVCTS + VIU + the
 * higher-of result), the exactly-one-target shape law (an asset or a
 * CGU, never both), the loss/reversal pair (the reversal capped by the
 * W-290 service per BR-109), and the CGU loss-allocation result_rows;
 * a test row is a fact, corrections and re-tests are NEW rows, never
 * edits. */
export const impairmentTests = pgTable(
  "impairment_tests",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    testType: varchar("test_type", { length: 20 }).notNull(),
    assetId: uuid("asset_id"),
    cguId: uuid("cgu_id"),
    indicatorChecklist: jsonb("indicator_checklist")
      .notNull()
      .default(sql`'{}'::jsonb`),
    fvlctsAmount: numeric("fvlcts_amount", { precision: 19, scale: 4 }),
    viuAmount: numeric("viu_amount", { precision: 19, scale: 4 }),
    recoverableAmount: numeric("recoverable_amount", { precision: 19, scale: 4 }),
    carryingAmount: numeric("carrying_amount", { precision: 19, scale: 4 }).notNull(),
    impairmentAmount: numeric("impairment_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    reversalAmount: numeric("reversal_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    resultRows: jsonb("result_rows").notNull().default(sql`'[]'::jsonb`),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
  },
  (table) => [
    uniqueIndex("uq_impairment_tests_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_impairment_tests_tenant_code").on(table.tenantId, table.code),
    index("ix_impairment_tests_tenant_type_status").on(
      table.tenantId,
      table.testType,
      table.status,
    ),
    index("ix_impairment_tests_tenant_target").on(
      table.tenantId,
      table.assetId,
      table.cguId,
      table.createdAt,
    ),
  ],
);

/** PHASE-066 (0250 §3; D-07): the IFRS 3 goodwill register — the
 * CGU-allocated gross amount + the accumulated impairment (capped at
 * gross); EMPTY-CAPABLE BY DESIGN (the balances populate only when 067
 * records business combinations — the annual test over zero goodwill
 * returns the honest no-balances result, never a fabricated opening
 * balance); test-only, NO amortization (the IFRS 3 law). */
export const goodwillRecords = pgTable(
  "goodwill_records",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    cguId: uuid("cgu_id").notNull(),
    description: text("description").notNull(),
    grossAmount: numeric("gross_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    accumulatedImpairment: numeric("accumulated_impairment", {
      precision: 19,
      scale: 4,
    })
      .notNull()
      .default("0"),
    /** PHASE-066 (0257 §2; D-07 — the annual-test due-date register):
     * the tenant's own scheduling act sets the cadence (NULL = not
     * yet scheduled, the honest unscheduled record — never a default
     * date); the annual test over zero goodwill completes with the
     * honest no-balances result; test-only, NO amortization. */
    nextAnnualTestAt: date("next_annual_test_at"),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
  },
  (table) => [
    uniqueIndex("uq_goodwill_records_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_goodwill_records_tenant_code").on(table.tenantId, table.code),
    index("ix_goodwill_records_tenant_cgu").on(table.tenantId, table.cguId, table.status),
    index("ix_goodwill_records_tenant_annual_test")
      .on(table.tenantId, table.nextAnnualTestAt)
      .where(sql`${table.nextAnnualTestAt} IS NOT NULL`),
  ],
);

/** PHASE-066 (0257 §1; D-15 — the append-only allocation history): the
 * goodwill→CGU allocation ledger (the 0256 cgu_asset_allocations
 * pattern verbatim) — one row per window (effective_from..effective_to,
 * NULL to = the current membership) with the REQUIRED documented
 * rationale on every membership change; the window close is the single
 * sanctioned UPDATE (effective_to ONCE, the guarded service law), the
 * identity facts are INSERT-only, NO app-role DELETE; the
 * reallocation act requires the ifrs.impairment.approve authority at
 * the W-291 service (a CGU's membership IS its definition — the
 * goodwill row's unit is the impairment-relevant fact). */
export const goodwillCguAllocations = pgTable(
  "goodwill_cgu_allocations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    goodwillId: uuid("goodwill_id").notNull(),
    cguId: uuid("cgu_id").notNull(),
    effectiveFrom: timestamp("effective_from", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    effectiveTo: timestamp("effective_to", { withTimezone: true, mode: "string" }),
    reason: text("reason").notNull(),
  },
  (table) => [
    uniqueIndex("uq_goodwill_cgu_allocations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_goodwill_cgu_allocations_open_window")
      .on(table.tenantId, table.goodwillId)
      .where(sql`${table.effectiveTo} IS NULL`),
    index("ix_goodwill_cgu_allocations_tenant_cgu_current").on(table.tenantId, table.cguId),
    index("ix_goodwill_cgu_allocations_tenant_goodwill").on(
      table.tenantId,
      table.goodwillId,
      table.effectiveFrom,
    ),
  ],
);

/** PHASE-066 (0256 §1; D-15 — the append-only allocation history): the
 * asset→CGU allocation ledger — one row per window (effective_from..
 * effective_to, NULL to = the current membership) with the REQUIRED
 * documented rationale on every membership change; the window close is
 * the single sanctioned UPDATE (effective_to ONCE, the guarded service
 * law), the identity facts are INSERT-only, NO app-role DELETE; the
 * one-open-window law is the partial unique index (the current
 * membership is a function of the asset). The allocation acts require
 * the ifrs.impairment.approve authority at the W-290 service (a CGU's
 * membership IS its definition — arbitrary splits distort impairment). */
export const cguAssetAllocations = pgTable(
  "cgu_asset_allocations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    assetId: uuid("asset_id").notNull(),
    cguId: uuid("cgu_id").notNull(),
    effectiveFrom: timestamp("effective_from", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    effectiveTo: timestamp("effective_to", { withTimezone: true, mode: "string" }),
    reason: text("reason").notNull(),
  },
  (table) => [
    uniqueIndex("uq_cgu_asset_allocations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_cgu_asset_allocations_open_window")
      .on(table.tenantId, table.assetId)
      .where(sql`${table.effectiveTo} IS NULL`),
    index("ix_cgu_asset_allocations_tenant_cgu_current").on(table.tenantId, table.cguId),
    index("ix_cgu_asset_allocations_tenant_asset").on(
      table.tenantId,
      table.assetId,
      table.effectiveFrom,
    ),
  ],
);

/** PHASE-066 (0251 §1; D-02/D-16): the IAS 1 going-concern assessment
 * at period close — ONE per (tenant, fiscal period): the indicator
 * checklist, the management evaluation with evidence attachments (the
 * 053 cash-flow-forecast links), the conclusion ladder (the
 * material-uncertainty verdict surfaces the disclosure draft — the
 * disclosure-shape CHECK), and the 058 risk-register link; drafting
 * content, never an auto-generated number. */
export const goingConcernAssessments = pgTable(
  "going_concern_assessments",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    periodId: uuid("period_id").notNull(),
    indicatorChecklist: jsonb("indicator_checklist")
      .notNull()
      .default(sql`'{}'::jsonb`),
    managementEvaluation: text("management_evaluation").notNull(),
    evidence: jsonb("evidence").notNull().default(sql`'{}'::jsonb`),
    conclusion: varchar("conclusion", { length: 30 }).notNull(),
    disclosureDraft: text("disclosure_draft"),
    riskRegisterLink: text("risk_register_link"),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
  },
  (table) => [
    uniqueIndex("uq_going_concern_assessments_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_going_concern_assessments_tenant_code").on(
      table.tenantId,
      table.code,
    ),
    uniqueIndex("uq_going_concern_assessments_tenant_period").on(
      table.tenantId,
      table.periodId,
    ),
    index("ix_going_concern_assessments_tenant_status").on(table.tenantId, table.status),
  ],
);

/** PHASE-066 (0252 §1; D-05/BR-113): the ECL provision-matrix rate
 * register — the ar.aging buckets VERBATIM (not_due/1_30/31_60/
 * 61_90/90_plus — the D-13 DATA-SLOT law, never a second aging
 * derivation) × the tenant-configured loss rates, EVERY rate carrying
 * its NOT-NULL source evidence (the worksheet refuses to post without
 * it — no fabricated rates, ever). */
export const eclRates = pgTable(
  "ecl_rates",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    bucket: varchar("bucket", { length: 10 }).notNull(),
    lossRate: numeric("loss_rate", { precision: 9, scale: 6 }).notNull(),
    sourceEvidence: text("source_evidence").notNull(),
    effectiveFrom: date("effective_from").notNull(),
  },
  (table) => [
    uniqueIndex("uq_ecl_rates_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_ecl_rates_tenant_bucket_effective").on(
      table.tenantId,
      table.bucket,
      table.effectiveFrom,
    ),
    index("ix_ecl_rates_tenant_bucket_effective").on(
      table.tenantId,
      table.bucket,
      table.effectiveFrom,
    ),
  ],
);

/** PHASE-066 (0252 §2; D-03/D-13): the append-only ECL run ledger —
 * the ar.aging folds × the evidenced rates → the AR expected-credit-
 * loss allowance, ONE engine journal per run (the charge OR the
 * release vs the standing allowance, never both — the direction law),
 * the refusal row when a rate lacks its evidence (the BR-113 typed
 * refusal), and the matrix snapshot as consumed at run time; a run row
 * is a fact, re-runs are new rows. */
export const eclRuns = pgTable(
  "ecl_runs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    asOf: date("as_of").notNull(),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
    totalAllowance: numeric("total_allowance", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    chargeAmount: numeric("charge_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    releaseAmount: numeric("release_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    journalId: uuid("journal_id"),
    matrixSnapshot: jsonb("matrix_snapshot").notNull().default(sql`'{}'::jsonb`),
  },
  (table) => [
    uniqueIndex("uq_ecl_runs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_ecl_runs_tenant_code").on(table.tenantId, table.code),
    index("ix_ecl_runs_tenant_asof_status").on(table.tenantId, table.asOf, table.status),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-067 · IFRS Advanced Compliance II — Business, Ownership &
// Disclosure (migrations 0260_ifrs_combinations.sql + 0261_ifrs_sbp.sql
// + 0262_ifrs_db_plans.sql + 0263_ifrs_hyperinflation.sql +
// 0264_ifrs_xbrl.sql + the 0265 data-only grants block; the master
// plan's §0b honest inventory — CR-43: the transaction/ownership family;
// the D-02 tenant-plane law — ALL ELEVEN registers are the tenant's own
// compliance data, NO platform-plane register this phase): the IFRS 3
// combination pair, the IFRS 2 SBP pair, the IAS 19 family three, the
// IAS 29 pair, the L2-18 XBRL pair (the group_entities ownership
// additive columns ride the 034 register above — the 0264 §3 extension
// precedent). FOUR ledgers are APPEND-ONLY at the grants floor
// (ppa_allocations + actuarial_runs + hyperinflation_runs +
// xbrl_tagged_facts — INSERT + SELECT only, the D-03 fact-ledger law;
// corrections are reversing movements/new rows, never edits); every
// tenant-entered fair value / rate / designation carries its source
// evidence (D-05 — the REQUIRES_VERIFICATION worksheet law, at the
// schema floor on the ppa/actuarial/index registers); every posting
// rides the EXISTING posting engine (D-04 — the goldens G-85…G-88
// landing at the W-314 writer).
// ---------------------------------------------------------------------------

/** PHASE-067 (0260 §1; D-02/D-05/D-07): the IFRS 3 business-combination
 * register — the acquirer/acquiree group entities, the acquisition
 * date, the consideration breakdown with the contingent-consideration
 * fields (the IFRS 3.32 liability/equity class — the equity class never
 * remeasured after acquisition), the NCI percentage at acquisition with
 * the PARTIAL/FULL goodwill-method election, the NOT-NULL source
 * citation, the SoD approval pair, and the engine-journal +
 * goodwill-record posting links (the 066 register populated, never
 * re-shaped). */
export const businessCombinations = pgTable(
  "business_combinations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    acquirerEntityId: uuid("acquirer_entity_id").notNull(),
    acquireeEntityId: uuid("acquiree_entity_id").notNull(),
    acquisitionDate: date("acquisition_date").notNull(),
    description: text("description").notNull(),
    cashConsideration: numeric("cash_consideration", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    equityConsideration: numeric("equity_consideration", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    otherConsideration: numeric("other_consideration", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    contingentConsiderationFv: numeric("contingent_consideration_fv", {
      precision: 19,
      scale: 4,
    }).notNull().default("0"),
    contingentClass: varchar("contingent_class", { length: 20 }),
    contingentEvidence: text("contingent_evidence"),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    nciPercentageAtAcquisition: numeric("nci_percentage_at_acquisition", {
      precision: 5,
      scale: 2,
    }),
    goodwillMethod: varchar("goodwill_method", { length: 20 }),
    sourceEvidence: text("source_evidence").notNull(),
    approvedBy: uuid("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
    journalId: uuid("journal_id"),
    goodwillRecordId: uuid("goodwill_record_id"),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
  },
  (table) => [
    uniqueIndex("uq_business_combinations_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_business_combinations_tenant_code").on(table.tenantId, table.code),
    index("ix_business_combinations_tenant_status").on(table.tenantId, table.status),
    index("ix_business_combinations_tenant_parties").on(
      table.tenantId,
      table.acquirerEntityId,
      table.acquireeEntityId,
    ),
  ],
);

/** PHASE-067 (0260 §2; D-03 — the append-only fact ledger): the PPA
 * worksheet lines — the identifiable asset/liability at fair value with
 * its NOT-NULL source evidence (the D-05 worksheet law at the schema
 * floor, the ecl_rates class); corrections are REVERSAL rows
 * referencing the negated line + the corrected ORIGINAL — the net
 * identifiable assets are a SUM over the ledger, never a mutated
 * column. */
export const ppaAllocations = pgTable(
  "ppa_allocations",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    combinationId: uuid("combination_id").notNull(),
    lineKind: varchar("line_kind", { length: 20 }).notNull().default("ORIGINAL"),
    reversesLineId: uuid("reverses_line_id"),
    assetLiabilityType: varchar("asset_liability_type", { length: 20 }).notNull(),
    description: text("description").notNull(),
    carryingAmount: numeric("carrying_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    fairValue: numeric("fair_value", { precision: 19, scale: 4 }).notNull(),
    sourceEvidence: text("source_evidence").notNull(),
  },
  (table) => [
    uniqueIndex("uq_ppa_allocations_id_tenant").on(table.id, table.tenantId),
    index("ix_ppa_allocations_tenant_combination_time").on(
      table.tenantId,
      table.combinationId,
      table.createdAt,
    ),
    index("ix_ppa_allocations_tenant_combination_type")
      .on(table.tenantId, table.combinationId, table.assetLiabilityType)
      .where(sql`${table.lineKind} = 'ORIGINAL'`),
  ],
);

/** PHASE-067 (0261 §1; D-02/D-06): the IFRS 2 plan register — the
 * settlement class (equity-settled freezes the grant-date fair value;
 * cash-settled remeasures through the engine), the vesting terms with
 * the conditions ladder, and the 068-interface note (the recognition
 * schedule prefers the engine; the manual fallback ships with the same
 * journals — never a blocker). */
export const sbpPlans = pgTable(
  "sbp_plans",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    nameAr: varchar("name_ar", { length: 160 }),
    description: text("description").notNull(),
    settlementType: varchar("settlement_type", { length: 30 }).notNull(),
    vestingMonths: integer("vesting_months").notNull(),
    vestingConditions: jsonb("vesting_conditions").notNull().default(sql`'[]'::jsonb`),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
  },
  (table) => [
    uniqueIndex("uq_sbp_plans_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_sbp_plans_tenant_code").on(table.tenantId, table.code),
    index("ix_sbp_plans_tenant_type_status").on(
      table.tenantId,
      table.settlementType,
      table.status,
    ),
  ],
);

/** PHASE-067 (0261 §2; D-05): the IFRS 2 grant register — the employee
 * link, the grant date, the units, the grant-date fair value per unit
 * with its sourced model inputs (no fabricated prices — the worksheet
 * refuses to post without the citations), the vesting-condition
 * tracking, and the forfeiture terminal that reverses the remaining
 * schedule. */
export const sbpGrants = pgTable(
  "sbp_grants",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    planId: uuid("plan_id").notNull(),
    employeeId: uuid("employee_id").notNull(),
    grantDate: date("grant_date").notNull(),
    units: numeric("units", { precision: 19, scale: 4 }).notNull(),
    fairValuePerUnit: numeric("fair_value_per_unit", { precision: 19, scale: 6 }).notNull(),
    modelInputs: jsonb("model_inputs").notNull().default(sql`'{}'::jsonb`),
    sourceEvidence: text("source_evidence").notNull(),
    vestingStartDate: date("vesting_start_date"),
    vestingEndDate: date("vesting_end_date"),
    conditionsMet: jsonb("conditions_met").notNull().default(sql`'[]'::jsonb`),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
  },
  (table) => [
    uniqueIndex("uq_sbp_grants_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_sbp_grants_tenant_code").on(table.tenantId, table.code),
    index("ix_sbp_grants_tenant_status").on(table.tenantId, table.status),
    index("ix_sbp_grants_tenant_employee").on(
      table.tenantId,
      table.employeeId,
      table.grantDate,
    ),
  ],
);

/** PHASE-067 (0262 §1; D-02/D-16): the IAS 19 defined-benefit plan
 * register — the benefit formula per plan (the register computes, it
 * never advises), the payroll EOS reconciliation consumed READ-ONLY
 * (the feed, never a duplication). */
export const dbPlans = pgTable(
  "db_plans",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    nameAr: varchar("name_ar", { length: 160 }),
    description: text("description").notNull(),
    benefitFormula: text("benefit_formula").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
  },
  (table) => [
    uniqueIndex("uq_db_plans_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_db_plans_tenant_code").on(table.tenantId, table.code),
    index("ix_db_plans_tenant_status").on(table.tenantId, table.status),
  ],
);

/** PHASE-067 (0262 §2; D-05): the versioned actuarial assumption
 * register — the discount rate, the salary growth, the mortality table
 * citation, and the turnover rate, EVERY rate with its NOT-NULL source
 * evidence; ONE active version per plan, superseding versions are new
 * rows. */
export const actuarialAssumptions = pgTable(
  "actuarial_assumptions",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    planId: uuid("plan_id").notNull(),
    effectiveFrom: date("effective_from").notNull(),
    discountRate: numeric("discount_rate", { precision: 9, scale: 6 }).notNull(),
    salaryGrowthRate: numeric("salary_growth_rate", { precision: 9, scale: 6 }).notNull(),
    mortalityTable: varchar("mortality_table", { length: 160 }).notNull(),
    turnoverRate: numeric("turnover_rate", { precision: 9, scale: 6 }).notNull(),
    sourceEvidence: text("source_evidence").notNull(),
    status: varchar("status", { length: 20 }).notNull().default("ACTIVE"),
  },
  (table) => [
    uniqueIndex("uq_actuarial_assumptions_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_actuarial_assumptions_tenant_code").on(table.tenantId, table.code),
    uniqueIndex("uq_actuarial_assumptions_plan_active")
      .on(table.tenantId, table.planId)
      .where(sql`${table.status} = 'ACTIVE'`),
    index("ix_actuarial_assumptions_tenant_plan_from").on(
      table.tenantId,
      table.planId,
      table.effectiveFrom,
    ),
  ],
);

/** PHASE-067 (0262 §3; D-03 — the append-only run-history ledger): one
 * row per bounded valuation run — the consumed assumption version with
 * its snapshot, the service cost / net interest / remeasurement set,
 * the ±reasonable-shift sensitivity results, and the COMPLETED ⇔
 * journal shape (the engine posting link); re-runs are new rows. */
export const actuarialRuns = pgTable(
  "actuarial_runs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    planId: uuid("plan_id").notNull(),
    assumptionsId: uuid("assumptions_id").notNull(),
    asOf: date("as_of").notNull(),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
    serviceCost: numeric("service_cost", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    netInterest: numeric("net_interest", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    remeasurement: numeric("remeasurement", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    journalId: uuid("journal_id"),
    assumptionsSnapshot: jsonb("assumptions_snapshot")
      .notNull()
      .default(sql`'{}'::jsonb`),
    sensitivityResults: jsonb("sensitivity_results")
      .notNull()
      .default(sql`'[]'::jsonb`),
  },
  (table) => [
    uniqueIndex("uq_actuarial_runs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_actuarial_runs_tenant_code").on(table.tenantId, table.code),
    index("ix_actuarial_runs_tenant_plan_asof").on(
      table.tenantId,
      table.planId,
      table.asOf,
    ),
  ],
);

/** PHASE-067 (0263 §1; D-05/D-08): the IAS 29 inflation-index series
 * register — the per-economy price-index series with the official
 * designation evidence as a NOT-NULL citation (no series without its
 * cited designation — no tenant flagged by guesswork) and the
 * official-statistics source for every observation. */
export const inflationIndices = pgTable(
  "inflation_indices",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    nameAr: varchar("name_ar", { length: 160 }),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    basis: varchar("basis", { length: 160 }).notNull(),
    observations: jsonb("observations").notNull().default(sql`'{}'::jsonb`),
    designationEvidence: text("designation_evidence").notNull(),
    sourceEvidence: text("source_evidence").notNull(),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
  },
  (table) => [
    uniqueIndex("uq_inflation_indices_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_inflation_indices_tenant_code").on(table.tenantId, table.code),
    index("ix_inflation_indices_tenant_currency_status").on(
      table.tenantId,
      table.currencyCode,
      table.status,
    ),
  ],
);

/** PHASE-067 (0263 §2; D-03/D-08 — the append-only restatement run
 * register): one row per bounded run for a designated group entity —
 * the index version consumed with its snapshot, the net-monetary-
 * position exposure + gain/loss (the G-88 posting rides the engine),
 * the COMPLETED ⇔ journal shape, and the REFUSED row for the D-08
 * typed refusal (no verified designation — the BR-115 anchor). */
export const hyperinflationRuns = pgTable(
  "hyperinflation_runs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    entityId: uuid("entity_id").notNull(),
    indexId: uuid("index_id").notNull(),
    asOf: date("as_of").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
    netMonetaryExposure: numeric("net_monetary_exposure", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    netMonetaryGainLoss: numeric("net_monetary_gain_loss", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    journalId: uuid("journal_id"),
    restatementSnapshot: jsonb("restatement_snapshot")
      .notNull()
      .default(sql`'{}'::jsonb`),
    results: jsonb("results").notNull().default(sql`'{}'::jsonb`),
  },
  (table) => [
    uniqueIndex("uq_hyperinflation_runs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_hyperinflation_runs_tenant_code").on(table.tenantId, table.code),
    index("ix_hyperinflation_runs_tenant_asof").on(
      table.tenantId,
      table.asOf,
      table.status,
    ),
    index("ix_hyperinflation_runs_tenant_entity").on(
      table.tenantId,
      table.entityId,
      table.asOf,
    ),
  ],
);

/** PHASE-067 (0264 §1; D-02/D-09): the XBRL taxonomy mapping layer —
 * the statement line → taxonomy concept register over the shipped
 * statement engine, ONE mapping per (tenant, statement, line); the
 * unmapped line is the export's own typed failure. */
export const xbrlMappings = pgTable(
  "xbrl_mappings",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    statementKey: varchar("statement_key", { length: 60 }).notNull(),
    lineKey: varchar("line_key", { length: 120 }).notNull(),
    taxonomy: varchar("taxonomy", { length: 120 }).notNull(),
    concept: varchar("concept", { length: 200 }).notNull(),
    label: varchar("label", { length: 300 }),
    labelAr: varchar("label_ar", { length: 300 }),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
  },
  (table) => [
    uniqueIndex("uq_xbrl_mappings_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_xbrl_mappings_tenant_code").on(table.tenantId, table.code),
    uniqueIndex("uq_xbrl_mappings_tenant_statement_line").on(
      table.tenantId,
      table.statementKey,
      table.lineKey,
    ),
    index("ix_xbrl_mappings_tenant_statement_status").on(
      table.tenantId,
      table.statementKey,
      table.status,
    ),
  ],
);

/** PHASE-067 (0264 §2; D-03/D-09 — the append-only tagged-fact run
 * artifact): one row per generation run — the period + taxonomy, the
 * generated tagged-fact set, and the validation report listing every
 * failure; the export gate's own shape: COMPLETED ⇔ zero unmapped +
 * zero failing (the export blocks on validation failure — the BR-116
 * anchor, never a silent partial export). */
export const xbrlTaggedFacts = pgTable(
  "xbrl_tagged_facts",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    periodId: uuid("period_id").notNull(),
    statementKey: varchar("statement_key", { length: 60 }).notNull(),
    taxonomy: varchar("taxonomy", { length: 120 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
    unmappedCount: integer("unmapped_count").notNull().default(0),
    failedCount: integer("failed_count").notNull().default(0),
    facts: jsonb("facts").notNull().default(sql`'[]'::jsonb`),
    validationReport: jsonb("validation_report").notNull().default(sql`'{}'::jsonb`),
  },
  (table) => [
    uniqueIndex("uq_xbrl_tagged_facts_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_xbrl_tagged_facts_tenant_code").on(table.tenantId, table.code),
    index("ix_xbrl_tagged_facts_tenant_period").on(
      table.tenantId,
      table.periodId,
      table.status,
    ),
  ],
);

// ---------------------------------------------------------------------------
// PHASE-068 · Accrual Engine, Revenue Recognition & Recurring Commerce
// (migrations 0267_allocation_engine.sql + 0268_recurring_commerce.sql +
// 0269_usage_balances.sql + the 0270 data-only grants block; the master
// plan's §0b honest inventory — CR-44: the D-02 tenant-plane law — ALL
// SEVEN registers are the tenant's own accounting/commerce data, NO
// platform-plane register this phase): the periodic-allocation pair (the
// multi-consumer schedule register + the period grid with the
// partial-unique exactly-once guard), the recurring-commerce family (the
// generic invoice templates + the append-only idempotent run ledger + the
// customer standing orders — the blanket_orders discipline mirrored, NO
// eighth release-register), and the usage/balance pair (the metered
// subscription usage + the append-only IFRS-15 derived register). TWO
// ledgers are APPEND-ONLY at the grants floor (recurring_invoice_runs +
// contract_balances — INSERT + SELECT only, the D-03 fact-ledger law;
// rows land in their final state at birth, re-runs/re-computations are
// NEW rows, never edits); NO app-role DELETE on any of the seven (the
// registers carry PAUSED/RETIRED/CLOSED terminals as UPDATEs, never
// deletes); the recurring_journals auto-reversal columns + the
// invoice-line deferral flags ride their own registers above (the
// additive law — zero data change to existing rows). The subscription
// metering register is subscription_usage_events — the plan's own
// "usage_events" name is already the 065 growth telemetry register
// (0237 §2, its own structural privacy law), the honest naming
// deviation disclosed at 0269. Every posting rides the EXISTING
// posting engine (D-04 — the goldens G-89…G-93 landing at the W-329
// writer).
// ---------------------------------------------------------------------------

/** PHASE-068 (0267 §1; D-02/D-04/D-14): the multi-consumer
 * periodic-allocation register — deferred revenue, revenue recognition,
 * prepaid expense, SBP vesting, the grants/provisions time-release (the
 * 066/067 interfaces' writer side — their manual fallbacks remain); the
 * posting account pair is the engine's own routing, never a direct
 * journal INSERT. */
export const allocationSchedules = pgTable(
  "allocation_schedules",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    nameAr: varchar("name_ar", { length: 160 }),
    description: text("description").notNull(),
    sourceDocType: varchar("source_doc_type", { length: 40 }).notNull(),
    sourceDocId: uuid("source_doc_id").notNull(),
    scheduleKind: varchar("schedule_kind", { length: 30 }).notNull(),
    rule: varchar("rule", { length: 30 }).notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    debitAccountId: uuid("debit_account_id").notNull(),
    creditAccountId: uuid("credit_account_id").notNull(),
    postedThrough: varchar("posted_through", { length: 10 }),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
  },
  (table) => [
    uniqueIndex("uq_allocation_schedules_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_allocation_schedules_tenant_code").on(table.tenantId, table.code),
    index("ix_allocation_schedules_tenant_status").on(
      table.tenantId,
      table.status,
      table.startDate,
    ),
    index("ix_allocation_schedules_tenant_source").on(
      table.tenantId,
      table.sourceDocType,
      table.sourceDocId,
    ),
  ],
);

/** PHASE-068 (0267 §2; D-03/D-05/D-06): the allocation period grid — one
 * row per (schedule, period) EVER (the partial unique: the replayed run
 * the typed rejection, the concurrent double-fire the graceful skip);
 * the POSTED slices are immutable facts (corrections are reversal
 * movements, never edits), the PENDING tail the future-only amendment
 * surface. */
export const allocationScheduleLines = pgTable(
  "allocation_schedule_lines",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    scheduleId: uuid("schedule_id").notNull(),
    periodKey: varchar("period_key", { length: 10 }),
    periodStart: date("period_start"),
    periodEnd: date("period_end"),
    sequence: integer("sequence").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }),
    weight: numeric("weight", { precision: 9, scale: 6 }),
    units: numeric("units", { precision: 19, scale: 6 }),
    label: varchar("label", { length: 200 }),
    labelAr: varchar("label_ar", { length: 200 }),
    status: varchar("status", { length: 20 }).notNull().default("PENDING"),
    journalId: uuid("journal_id"),
    reversalJournalId: uuid("reversal_journal_id"),
    postedAt: timestamp("posted_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_allocation_schedule_lines_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_allocation_schedule_lines_tenant_period")
      .on(table.tenantId, table.scheduleId, table.periodKey)
      .where(sql`${table.periodKey} IS NOT NULL`),
    index("ix_allocation_schedule_lines_tenant_due").on(
      table.tenantId,
      table.scheduleId,
      table.status,
      table.periodKey,
    ),
  ],
);

/** PHASE-068 (0268 §1; D-02): the generic recurring sales-invoice
 * template register — customer, cycle, validity, the lines payload, the
 * due cursor; NOT tied to a service contract (the contract-bound
 * recurring billing stays the shipped contract_invoices machinery). */
export const recurringInvoiceTemplates = pgTable(
  "recurring_invoice_templates",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    nameAr: varchar("name_ar", { length: 160 }),
    customerId: uuid("customer_id").notNull(),
    cycle: varchar("cycle", { length: 20 }).notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date"),
    nextRunDate: date("next_run_date").notNull(),
    lastRunAt: timestamp("last_run_at", { withTimezone: true, mode: "string" }),
    lines: jsonb("lines").notNull().default(sql`'[]'::jsonb`),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
  },
  (table) => [
    uniqueIndex("uq_recurring_invoice_templates_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_recurring_invoice_templates_tenant_code").on(table.tenantId, table.code),
    index("ix_recurring_invoice_templates_tenant_due").on(
      table.tenantId,
      table.status,
      table.nextRunDate,
    ),
    index("ix_recurring_invoice_templates_tenant_customer").on(table.tenantId, table.customerId),
  ],
);

/** PHASE-068 (0268 §2; D-03/D-06 — the append-only idempotent run
 * ledger): one row per (template, period) EVER — the concurrent
 * double-fire violates the partial unique ⇒ the graceful skip (the
 * contract_invoices precedent generalized); GENERATED/SKIPPED/FAILED at
 * birth; INSERT + SELECT only. */
export const recurringInvoiceRuns = pgTable(
  "recurring_invoice_runs",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    templateId: uuid("template_id").notNull(),
    periodKey: varchar("period_key", { length: 10 }).notNull(),
    invoiceId: uuid("invoice_id"),
    outcome: varchar("outcome", { length: 20 }).notNull(),
    ranAt: timestamp("ran_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
    error: text("error"),
  },
  (table) => [
    uniqueIndex("uq_recurring_invoice_runs_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_recurring_invoice_runs_tenant_period").on(
      table.tenantId,
      table.templateId,
      table.periodKey,
    ),
    index("ix_recurring_invoice_runs_tenant_template").on(
      table.tenantId,
      table.templateId,
      table.ranAt,
    ),
  ],
);

/** PHASE-068 (0268 §3; D-02): the customer standing-order register — the
 * supplier-side blanket_orders release discipline mirrored: the order
 * template, the cycle, the validity window, the max-commitment cap + the
 * released accumulator + the per-period release stamps (the over-release
 * a typed rejection at the writer, never a silent cap); the generated
 * sales orders ARE the releases — no second register. */
export const standingOrders = pgTable(
  "standing_orders",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    standingNo: varchar("standing_no", { length: 40 }).notNull(),
    customerId: uuid("customer_id").notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    titleAr: varchar("title_ar", { length: 160 }),
    cycle: varchar("cycle", { length: 20 }).notNull(),
    validFrom: date("valid_from").notNull(),
    validTo: date("valid_to").notNull(),
    nextReleaseDate: date("next_release_date").notNull(),
    lastReleasePeriodKey: varchar("last_release_period_key", { length: 10 }),
    maxCommitmentAmount: numeric("max_commitment_amount", {
      precision: 19,
      scale: 4,
    }).notNull(),
    releasedAmount: numeric("released_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    priceLocked: boolean("price_locked").notNull().default(false),
    lines: jsonb("lines").notNull().default(sql`'[]'::jsonb`),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
  },
  (table) => [
    uniqueIndex("uq_standing_orders_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_standing_orders_tenant_no").on(table.tenantId, table.standingNo),
    index("ix_standing_orders_tenant_status").on(
      table.tenantId,
      table.status,
      table.nextReleaseDate,
    ),
    index("ix_standing_orders_tenant_customer").on(table.tenantId, table.customerId),
  ],
);

/** PHASE-068 (0269 §1; D-02/D-07): the subscription metered-usage
 * register — the service contract + the fee item (the metered service),
 * the quantity/unit, and the UNRATED/RATED ladder (rating only against
 * a priced plan line — unrated events queue, never a guess; once rated,
 * never re-rated). Named subscription_usage_events because usage_events
 * is already the 065 growth telemetry register (0237 §2). */
export const subscriptionUsageEvents = pgTable(
  "subscription_usage_events",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    contractId: uuid("contract_id").notNull(),
    feeItemId: uuid("fee_item_id").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true, mode: "string" }).notNull(),
    quantity: numeric("quantity", { precision: 19, scale: 6 }).notNull(),
    unit: varchar("unit", { length: 20 }).notNull(),
    ratedStatus: varchar("rated_status", { length: 20 }).notNull().default("UNRATED"),
    ratedInvoiceLineId: uuid("rated_invoice_line_id"),
    ratedAt: timestamp("rated_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    uniqueIndex("uq_subscription_usage_events_id_tenant").on(table.id, table.tenantId),
    index("ix_subscription_usage_events_tenant_contract_time").on(
      table.tenantId,
      table.contractId,
      table.occurredAt,
    ),
    index("ix_subscription_usage_events_tenant_unrated")
      .on(table.tenantId, table.contractId, table.occurredAt)
      .where(sql`${table.ratedStatus} = 'UNRATED'`),
  ],
);

/** PHASE-068 (0269 §2; D-03/D-15 — the append-only IFRS-15 derived
 * register): one row per (contract, as_of) computation — the
 * recognized-vs-billed pair with the classification shape floors (the
 * contract asset recognized > billed · the contract liability billed >
 * recognized), the computation stamp; the 048 progress-certificate
 * input contract documented. */
export const contractBalances = pgTable(
  "contract_balances",
  {
    ...standardColumns,
    tenantId: uuid("tenant_id").notNull(),
    createdBy: uuid("created_by"),
    code: varchar("code", { length: 40 }).notNull(),
    contractId: uuid("contract_id").notNull(),
    obligationScheduleId: uuid("obligation_schedule_id"),
    balanceKind: varchar("balance_kind", { length: 30 }).notNull(),
    asOf: date("as_of").notNull(),
    periodKey: varchar("period_key", { length: 10 }),
    recognizedAmount: numeric("recognized_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    billedAmount: numeric("billed_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    balanceAmount: numeric("balance_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0"),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    computation: jsonb("computation").notNull().default(sql`'{}'::jsonb`),
  },
  (table) => [
    uniqueIndex("uq_contract_balances_id_tenant").on(table.id, table.tenantId),
    uniqueIndex("uq_contract_balances_tenant_code").on(table.tenantId, table.code),
    index("ix_contract_balances_tenant_contract_asof").on(
      table.tenantId,
      table.contractId,
      table.asOf,
    ),
  ],
);
