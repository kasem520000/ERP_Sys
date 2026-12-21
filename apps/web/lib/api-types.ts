/**
 * Wire types shared across the web app (BFF route handlers, server pages,
 * client forms). Mirrors the PHASE-003 identity + PHASE-004 tenancy/platform
 * API envelopes (docs/api/API_CONVENTIONS.md, docs/api/ERROR_MODEL.md):
 *
 *   success: `{ data, meta: { requestId } }`
 *   error:   `{ error: { code, message, details?, traceId? } }`
 *
 * Hand-written on purpose (ADR-0003): the web side adds no schema library —
 * manual narrowing helpers live next to the types they narrow.
 */

import type { IndustryTemplateManifest } from "@erp/contracts";

export const SESSION_COOKIE = "erp_session";
export const CSRF_COOKIE = "erp_csrf";
/**
 * PHASE-060 (W-186 — T-13, D-14): the customer portal's OWN cookie plane —
 * a DIFFERENT name from the staff `erp_session` by construction (the
 * isolation law: the generic BFF never forwards the portal cookie as
 * X-Session-Token, so a portal login NEVER mints a staff session); the
 * dedicated portal BFF pair carries it as the Bearer session upstream.
 */
export const PORTAL_SESSION_COOKIE = "erp_portal_session";
export const PORTAL_CSRF_COOKIE = "erp_portal_csrf";
/**
 * PHASE-065 (W-271 — T-04, D-09): the PARTNER portal's OWN cookie plane
 * — a THIRD name from both the staff `erp_session` and the customer
 * `erp_portal_session` by construction (the same isolation law: the
 * generic BFF never forwards it, a partner login NEVER mints a staff
 * session, and the customer-portal proxy never carries it — the
 * dedicated partner BFF pair carries it as the Bearer session
 * upstream).
 */
export const PARTNER_SESSION_COOKIE = "erp_partner_session";
export const PARTNER_CSRF_COOKIE = "erp_partner_csrf";

/** Methods that must not be CSRF-checked nor carry Idempotency-Key. */
export const SAFE_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD", "OPTIONS"]);

export interface ApiMeta {
  requestId: string;
}

/**
 * Cursor-pagination meta (API_CONVENTIONS §4). Present on the PHASE-004
 * list endpoints (platform tenants + platform audit events) — surfaced by
 * the fetch wrappers as `ApiResult.meta` for next-page links (P4-T12a).
 */
export interface PaginatedMeta {
  requestId: string;
  count: number;
  hasMore: boolean;
  nextCursor?: string;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
  traceId?: string;
  retryable?: boolean;
}

/** Discriminated view of an envelope: either data (+ optional meta), or status+error. */
export type ApiResult<T> =
  | { ok: true; data: T; meta?: PaginatedMeta }
  | { ok: false; status: number; error: ApiErrorBody; retryAfterSeconds?: number };

// -- identity payloads (API surface §1–16) ---------------------------------

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  locale: string;
}

export interface LoginMembership {
  tenantId: string;
  tenantName: string;
  tenantNameAr: string | null;
  roleKey: string;
  roleName: string;
  roleNameAr: string | null;
  active: boolean;
}

/** POST /identity/sessions → data (token is stripped by the BFF before the browser sees it). */
export interface LoginResult {
  token: string;
  sessionId: string;
  expiresAt: string;
  user: SessionUser;
  memberships: LoginMembership[];
}

export interface CurrentMembership {
  tenantId: string;
  tenantName: string;
  tenantNameAr: string | null;
  roleKey: string;
  membershipStatus: string;
  tenantStatus: string;
}

/** GET /identity/sessions/current → data. */
export interface CurrentSession {
  user: SessionUser;
  activeTenantId: string | null;
  memberships: CurrentMembership[];
  permissions: string[];
}

/**
 * PHASE-063 (W-232 — T-02, D-02): GET/PUT /ux/preferences → data — the
 * hand-written mirror of the API's UiPreferencesView (apps/api
 * ux/application/ui-preferences-service.ts; the store row over
 * user_ui_preferences). The `calendar` member is the W-230-delivered
 * column this wave's rendering consumes ('gregorian' | 'hijri' |
 * 'dual', DEFAULT 'dual' — the honest fallback the
 * calendarPreferenceOf parser applies to anything else).
 */
export interface UiPreferencesView {
  theme: "light" | "dark" | "system";
  numerals: "western" | "arabic-indic";
  density: "comfortable" | "compact";
  calendar: "gregorian" | "hijri" | "dual";
  defaultLanding: string | null;
  sidebarOrder: string[];
  tourStates: Record<string, unknown>;
}


/** POST /identity/sessions/switch-tenant → data (token stripped by the BFF). */
export interface SwitchTenantResult {
  token: string;
  sessionId: string;
  activeTenantId: string;
}

/** POST /identity/invitations/accept → data (token stripped by the BFF). */
export interface AcceptInvitationResult {
  userId: string;
  token: string;
  sessionId: string;
  expiresAt: string;
}

export interface InvitationView {
  invitationId: string;
  tenantId: string;
  tenantName: string;
  tenantNameAr: string | null;
  tenantStatus: string;
  email: string;
  roleId: string;
  roleKey: string;
  roleName: string;
  roleNameAr: string | null;
  status: string;
  expiresAt: string;
}

/** POST /identity/invitations → data. */
export interface IssuedInvitation {
  invitationId: string;
  expiresAt: string;
  acceptPath: string;
}

export interface TenantUserRow {
  membershipId: string;
  userId: string;
  email: string;
  fullName: string;
  status: string;
  locale: string;
  lastLoginAt: string | null;
  roleId: string;
  roleKey: string;
  roleName: string;
  roleNameAr: string | null;
  membershipStatus: string;
}

export interface RoleRow {
  id: string;
  tenantId: string | null;
  key: string;
  name: string;
  nameAr: string | null;
  isSystem: boolean;
}

/** GET /identity/roles → data. */
export interface RolesData {
  tenantRoles: RoleRow[];
  systemTemplates: RoleRow[];
}

/** GET /identity/sessions/tenant → rows (tokenHash is never rendered). */
export interface TenantSessionRow {
  id: string;
  userId: string;
  tokenHash: string;
  activeTenantId: string | null;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  ip: string | null;
  lastSeenAt: string;
}

/** POST /identity/mfa/totp/enroll → data. */
export interface MfaEnrollResult {
  factorId: string;
  secret: string;
  otpauth: string;
}

export interface RevokedResult {
  revoked: boolean;
}

export interface AcceptedResult {
  accepted: boolean;
}

export interface ChangedResult {
  changed: boolean;
}

export interface ConfirmedResult {
  confirmed: boolean;
}

export interface RecoveryCodesResult {
  codes: string[];
}

// -- PHASE-004 tenancy + platform payloads (P4-T12a) ---------------------------

/** GET /platform/register/options → data (public; seeded reference data). */
export interface RegistrationCountry {
  code: string;
  name: string;
  nameAr: string | null;
  currencyCode: string;
  defaultLocale: string;
}

export interface RegistrationCurrency {
  code: string;
  name: string;
  nameAr: string | null;
  minorUnits: number;
}

export interface IndustryTemplateOption {
  key: string;
  name: string;
  nameAr: string | null;
  version: number;
}

export interface RegistrationOptions {
  countries: RegistrationCountry[];
  currencies: RegistrationCurrency[];
  industryTemplates: IndustryTemplateOption[];
}

/** POST /platform/register → data (no session is issued — owner signs in). */
export interface RegisterResult {
  tenantId: string;
  ownerEmail: string;
  trialExpiresAt: string;
  next: string;
}

/** GET /tenancy/profile → data (own-tenant profile row). */
export interface TenantProfile {
  id: string;
  name: string;
  nameAr: string | null;
  status: string;
  baseCurrency: string;
  countryCode: string;
  timezone: string;
  industryTemplateKey: string | null;
  createdAt: string;
}

/** GET /tenancy/settings → effective-config snapshot (registry defaults ∪ stored rows). */
export type TenantSettingsMap = Record<string, unknown>;

/** Branch wire row (GET /tenancy/branches, POST /tenancy/branches). */
export interface BranchRow {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  nameAr: string | null;
  isActive: boolean;
  createdAt: string;
}

/** POST /tenancy/onboarding/provision → data (idempotent provision diff). */
export interface ProvisionDiff {
  tenantId: string;
  roles: { created: string[]; existing: string[] };
  accounts: { created: number; existing: number };
  purposes: { created: number; existing: number };
  settings: { created: string[]; existing: string[] };
}

/**
 * GET /tenancy/entitlements → data (BR-039 derived payload, every member).
 * PHASE-014 adds the subscription state projection (read-only banner input).
 */
export interface DerivedEntitlements {
  featureKeys: string[];
  sources: Array<{ featureKey: string; source: string; expiresAt: string | null }>;
  subscription: EntitlementSubscriptionState | null;
}

/** The subscription state projection riding the entitlements payload. */
export interface EntitlementSubscriptionState {
  status: string;
  readOnly: boolean;
  graceEndsAt: string | null;
  trialEndsAt: string | null;
  periodEnd: string | null;
}

/** Support-session wire row (tenant + platform planes). */
export interface SupportSessionRow {
  id: string;
  tenantId: string;
  platformUserId: string;
  optIn: boolean;
  ticketRef: string | null;
  reason: string;
  openedAt: string;
  expiresAt: string;
  closedAt: string | null;
  closedBy: string | null;
  status: string;
}

/** GET /platform/tenants → rows (cursor-paginated; the UI requests limit=200). */
export interface ConsoleTenantSummary {
  id: string;
  name: string;
  nameAr: string | null;
  status: string;
  countryCode: string;
  baseCurrency: string;
  industryTemplateKey: string | null;
  createdAt: string;
  isPlatformTenant: boolean;
}

export interface ConsoleEntitlement {
  id: string;
  tenantId: string;
  featureKey: string;
  source: string;
  expiresAt: string | null;
}

export interface ConsoleSubscription {
  id: string;
  tenantId: string;
  planId: string;
  status: string;
  periodStart: string;
  periodEnd: string;
  providerRef: string | null;
}

export interface ConsoleMembership {
  membershipId: string;
  userId: string;
  email: string;
  fullName: string;
  roleKey: string;
  membershipStatus: string;
}

/** GET /platform/tenants/:id → data. */
export interface ConsoleTenantDetail extends ConsoleTenantSummary {
  subscription: ConsoleSubscription | null;
  plan: { key: string; name: string; nameAr: string } | null;
  entitlements: ConsoleEntitlement[];
  branches: BranchRow[];
  memberships: ConsoleMembership[];
}

/** POST /platform/tenants/:id/plan → data. */
export interface PlanAssignResult {
  planKey: string;
  grantedKeys: number;
}

/** POST /platform/tenants/:id/suspend → data. */
export interface SuspendResult {
  tenantId: string;
  status: string;
  killedSessions: number;
}

/** POST /platform/tenants/:id/restore → data. */
export interface RestoreResult {
  tenantId: string;
  status: string;
}

/** Audit event wire row (GET /platform/audit/events). tenantId is null on platform-scope rows. */
export interface PlatformAuditEvent {
  id: string;
  tenantId: string | null;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  at: string;
  viaPlatformAdmin: boolean;
}

/**
 * PHASE-024 T4 — POST /identity/mfa/bootstrap → data (public credential
 * exchange; token stripped by the BFF before the browser sees it). The
 * 15-minute enrollment-only session: everything except the MFA endpoints +
 * logout answers 423 MFA_ENROLLMENT_REQUIRED until a TOTP verify passes.
 */
export interface MfaBootstrapResult {
  token: string;
  sessionId: string;
  expiresAt: string;
  mfaEnrollmentRequired: true;
  user: SessionUser;
}

/**
 * PHASE-024 T4 — the `identity.mfa.policy` tenant setting value (SETTINGS_REGISTRY
 * schema): "plan" inherits plans.mfa_required_role_keys; "custom" overrides it
 * (an explicitly empty custom list makes MFA optional even when the plan mandates).
 */
export interface MfaPolicyValue {
  mode: "plan" | "custom";
  required_roles: string[];
}

/**
 * PHASE-024 T8 — audit event wire row (GET /audit/events, tenant plane; RLS-
 * confined, ordered by `at` ASC, limit ≤ 500). actorId/correlationId are null
 * on system-scope rows.
 */
export interface TenantAuditEvent {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorId: string | null;
  correlationId: string | null;
  at: string;
}

// -- PHASE-006 master-data payloads (P6-T11a; hand-written per ADR-0003) -------

export type PartnerKind = "CUSTOMER" | "SUPPLIER" | "BOTH";

/** GET/POST /partners/partners rows — money values are canonical decimal STRINGS. */
export interface PartnerRow {
  id: string;
  tenantId: string;
  kind: PartnerKind;
  code: string;
  name: string;
  nameAr: string | null;
  taxNumber: string | null;
  creditLimit: string | null;
  creditTermsId: string | null;
  priceListId: string | null;
  status: string;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  /** WEB-036 (PHASE-036): the tenant's custom-field values on get/list rows. */
  customFields?: Record<string, CustomFieldValueView>;
}

export interface CreditTermsRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  days: number;
  description: string | null;
  isSystem: boolean;
}

export interface PartnerContactRow {
  id: string;
  partnerId: string;
  name: string;
  phone: string | null;
  email: string | null;
  role: string | null;
  isPrimary: boolean;
}

export interface PartnerAddressRow {
  id: string;
  partnerId: string;
  type: "BILLING" | "SHIPPING" | "OTHER";
  line1: string;
  line2: string | null;
  city: string | null;
  countryCode: string | null;
}

/** GET /partners/partners/:id/balance → data. `basis` is DRAFTS_ONLY at this phase. */
export interface PartnerBalanceRow {
  partnerId: string;
  openBalance: string;
  draftBalance: string;
  overdueAmount: string;
}

export type OpeningBalanceKind = "PARTNER" | "ACCOUNT" | "STOCK";

/** Opening-balance DRAFT rows (status is DRAFT-only at PHASE-006 — no posting). */
export interface OpeningBalanceDocRow {
  id: string;
  kind: OpeningBalanceKind;
  partnerId: string | null;
  accountId: string | null;
  itemId: string | null;
  qty: string | null;
  unitCost: string | null;
  amount: string | null;
  currencyCode: string;
  note: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export type ItemKind = "STOCK" | "SERVICE" | "COMPOSITE";
export type CostingMethod = "WAC" | "FIFO";

export interface ItemRow {
  id: string;
  sku: string;
  name: string;
  nameAr: string | null;
  kind: ItemKind;
  uomId: string;
  categoryId: string | null;
  taxCodeId: string | null;
  costingMethod: CostingMethod;
  trackBatch: boolean;
  trackSerial: boolean;
  trackImei: boolean;
  hasExpiry: boolean;
  reorderLevel: string | null;
  reorderQty: string | null;
  basePrice: string | null;
  status: string;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  /** WEB-036 (PHASE-036): the tenant's custom-field values on get/list rows. */
  customFields?: Record<string, CustomFieldValueView>;
}

export interface UomRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  isSystem: boolean;
  isActive: boolean;
}

export interface ItemCategoryRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  parentId: string | null;
  status: string;
}

export interface BarcodeRow {
  id: string;
  itemId: string;
  uomId: string;
  code: string;
}

export interface PriceListRow {
  id: string;
  name: string;
  nameAr: string | null;
  kind: "SALE" | "PURCHASE";
  currencyCode: string;
  validFrom: string | null;
  validTo: string | null;
  status: string;
}

export interface PriceListItemRow {
  id: string;
  priceListId: string;
  itemId: string;
  uomId: string;
  unitPrice: string;
  minQty: string;
}

export type ImportJobKind = "PARTNERS" | "ITEMS" | "OPENING_BALANCES";
export type ImportJobFormat = "CSV" | "XLSX";
export type ImportJobStatus =
  | "PREVIEWING"
  | "PREVIEW_READY"
  | "COMMITTING"
  | "COMMITTED"
  | "FAILED";

export interface ImportJobRow {
  id: string;
  kind: ImportJobKind;
  format: ImportJobFormat;
  uploadToken: string;
  fileKey: string;
  fileName: string | null;
  status: ImportJobStatus;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  committedRows: number;
  report: unknown;
  error: string | null;
  committedAt: string | null;
  createdBy: string | null;
}

/** POST /items/export-jobs → data (signed download URL + row count). */
export interface ExportJobResult {
  downloadUrl: string;
  expiresInSeconds: number;
  rowCount: number;
  kind: string;
  format: string;
}

// -- PHASE-040 (import toolkit): the /settings/imports hub wire shapes ----------

/** GET /imports/kinds → data[] — the bilingual kind catalog. */
export interface ToolkitKindInfo {
  kind: string;
  label: { en: string; ar: string };
  description: { en: string; ar: string };
  formats: readonly string[];
  requiredOptions: readonly string[];
  gridFormat: boolean;
  columns: readonly {
    name: string;
    label: { en: string; ar: string };
    required: boolean;
    type: string;
    enumValues: readonly string[];
    pii: boolean;
  }[];
}

/** The toolkit job row — kind is the WIDENED enum (7 kinds + baseline 3). */
export interface ToolkitJobRow {
  id: string;
  kind: string;
  format: ImportJobFormat;
  uploadToken: string;
  fileKey: string;
  fileName: string | null;
  status: ImportJobStatus;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  committedRows: number;
  report: unknown;
  error: string | null;
  committedAt: string | null;
  createdBy: string | null;
}

/** POST /imports/preview-headers → data (read-only: headers + sample rows). */
export interface ToolkitHeadersPreview {
  headers: readonly string[];
  sample: readonly (readonly string[])[];
  mapping: Record<string, string>;
}

/** GET /imports/mappings → data[] — the saved-mapping rows (both directions). */
export interface ToolkitMappingRow {
  id: string;
  name: string;
  direction: "IMPORT" | "EXPORT";
  kind: string;
  entity: string | null;
  columnMap: Record<string, unknown>;
  options: Record<string, unknown> | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /imports/adapters → data[] — the migration-adapter registry (IN-26). */
export interface ToolkitAdapterInfo {
  key: string;
  source: "QUICKBOOKS" | "ODOO" | "EXCEL_GENERIC";
  label: { en: string; ar: string };
  targetKind: string;
  engine: "toolkit" | "baseline-console";
  format: "CSV" | "XLSX";
  columns: readonly {
    source: string;
    canonical: string | null;
    required: boolean;
    requiresVerification?: boolean;
  }[];
}

/** GET /imports/adapters/:key/template → data (the artifact download URL). */
export interface ToolkitAdapterTemplate {
  key: string;
  url: string;
}

// -- PHASE-041 (communications hub): the T-10 wire shapes ----------------------

/** GET /communication/templates → data[] — the effective template catalog. */
export interface CommunicationTemplate {
  id: string;
  key: string;
  channel: "EMAIL" | "WHATSAPP" | "SMS";
  locale: "ar" | "en";
  module: string;
  subject: string | null;
  body: string;
  variables: readonly {
    name: string;
    required: boolean;
    description?: string;
  }[];
  isActive: boolean;
  /** true when a tenant override backs the row (vs the builtin fallback). */
  overridden: boolean;
}

/** POST /communication/templates/preview → data (fail-closed render). */
export interface CommunicationTemplatePreview {
  subject: string | null;
  body: string;
  whatsappParams: readonly string[] | null;
  templateKey: string;
  channel: "EMAIL" | "WHATSAPP" | "SMS";
  locale: "ar" | "en";
}

/** One masked credential field (STATE only — values never leave the API). */
export interface CommunicationCredentialField {
  name: string;
  label: { ar: string; en: string };
  secret: boolean;
  required: boolean;
  configured: boolean;
}

/** GET /communication/providers → data.providers[] — the masked registry. */
export interface CommunicationProviderEntry {
  id: string;
  kind: "EMAIL" | "WHATSAPP" | "SMS";
  label: { ar: string; en: string };
  requiresVerification: boolean;
  credentialFields: readonly CommunicationCredentialField[];
}

/** The BR-067 resolution for one channel (sandbox = the default). */
export interface CommunicationChannelResolution {
  providerId: string;
  live: boolean;
  blockedOnCredentials: boolean;
}

/** GET /communication/providers → data (the full masked catalog). */
export interface CommunicationProviderCatalog {
  providers: readonly CommunicationProviderEntry[];
  channels: Readonly<
    Record<"EMAIL" | "WHATSAPP" | "SMS", CommunicationChannelResolution>
  >;
  markets: Readonly<
    Record<string, { whatsappPhoneNumberId?: string; smsSenderName?: string; emailFromAddress?: string }>
  >;
  sendCap: { dailyHardCap?: number };
}

/** GET /communication/preferences/me|defaults → the matrix rows. */
export interface CommunicationPreferenceRow {
  module: string;
  channels: { IN_APP: boolean; EMAIL: boolean; SMS: boolean; WHATSAPP: boolean };
  explicit: boolean;
}

/** GET /communication/preferences/defaults → data[] (tenant defaults). */
export interface CommunicationPreferenceDefault {
  module: string;
  channel: "IN_APP" | "EMAIL" | "SMS" | "WHATSAPP";
  enabled: boolean;
}

/** GET /communication/inbox → data[] — the unified timeline entry. */
export interface CommunicationInboxEntry {
  id: string;
  kind: "MESSAGE" | "CALL";
  direction: "INBOUND" | "OUTBOUND";
  channel: string;
  at: string;
  partnerId: string | null;
  userId: string | null;
  counterparty: string | null;
  summary: string | null;
  body: string | null;
  outcome: string | null;
  durationMinutes: number | null;
  outboundMessageId: string | null;
  relatedType: string | null;
  relatedId: string | null;
  createdBy: string | null;
}

/** GET /onboarding/demo-data/status → data (13-template catalog + markers). */
export interface DemoDataStatus {
  tenant: { demoSeededAt: string | null; demoTemplate: string | null };
  templates: readonly {
    key: string;
    name: string;
    nameAr: string | null;
    seeded: boolean;
  }[];
}

/** POST /onboarding/demo-data → data (the one-click seed summary). */
export interface DemoSeedSummary {
  templateKey: string;
  created: {
    partners: number;
    items: number;
    invoices: number;
    receipts: number;
    priceLists: number;
    warehouses: number;
    cashAccounts: number;
  };
  skipped: { reason: string } | null;
}

/** POST /imports/jobs/:id/error-report → data (the bilingual CSV artifact). */
export interface ToolkitErrorReport {
  url: string;
}

/** POST partners|items attachment issuance → data (direct-upload slot). */
export interface AttachmentIssuedUpload {
  attachmentId: string;
  key: string;
  uploadUrl: string;
  expiresInSeconds: number;
}

/** GET attachments list rows (signed download URL is minted per request). */
export interface AttachmentView {
  id: string;
  ownerType: string;
  ownerId: string;
  storageKey: string;
  name: string;
  sizeBytes: number;
  contentType: string;
  createdAt: string;
  downloadUrl: string;
}

// -- PHASE-062 (W-216 — T-08, D-08): the record plane's wire types ---------------

/** GET /ux/records/:recordType/:recordId/timeline — one audit_events entry
 * (read-only over the delivered register — FD-14, zero mechanism change). */
export interface RecordTimelineEntry {
  id: string;
  action: string;
  at: string;
  actorName: string | null;
  actorEmail: string | null;
  viaApiKey: boolean;
  viaScimToken: boolean;
}

/** GET /ux/records/:recordType/:recordId/comments — one record_comments row
 * (FD-15; deletedAt set = the honest tombstone). */
export interface RecordCommentRow {
  id: string;
  body: string;
  mentions: readonly string[];
  authorId: string;
  authorName: string | null;
  authorEmail: string | null;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
}

/** GET /ux/records/:recordType/:recordId/attachments — one unified file_objects
 * row (FD-17: the folder key + the supersedes version chain + a fresh signed
 * download URL). */
export interface UnifiedAttachmentRow {
  id: string;
  name: string;
  contentType: string;
  sizeBytes: number;
  folder: string | null;
  supersedes: string | null;
  createdAt: string;
  downloadUrl: string;
}

// -- PHASE-062 (W-218 — T-10, D-09): the print studio's wire types ---------------

/** The designer's stored template row (GET /ux/print/templates — one per
 * doc type per tenant; FD-21/FD-22). */
export interface PrintDesignerTemplateRow {
  id: string;
  docType: string;
  layout: Record<string, unknown> | null;
  watermark: Record<string, unknown> | null;
  draftStamp: boolean;
  barcodeQr: Record<string, unknown> | null;
  version: number;
  updatedAt: string;
}

/** GET /ux/print/events — one print_events row (FD-26: the append-only
 * register — a REPRINT always carries a reason). */
export interface PrintEventRow {
  id: string;
  kind: "PRINT" | "REPRINT" | "BATCH" | "PDF_EXPORT" | "LABEL";
  documentType: string;
  documentId: string | null;
  reason: string | null;
  pages: number | null;
  printedBy: string;
  printedByName: string | null;
  printedByEmail: string | null;
  createdAt: string;
}

/** GET /ux/print/labels — one barcode_label_templates row (FD-29). */
export interface PrintLabelTemplateRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  paper: string;
  barcodeKind: string;
  widthMm: string;
  heightMm: string;
  columnsPerRow: number;
  fields: Record<string, unknown>;
  isActive: boolean;
  note: string | null;
}

// -- PHASE-062 (W-219 — T-11, D-10): the ⌘K palette's four new arms --------------

/** GET /sales/sales-invoices/search — one invoice row (the ⌘K arm; the
 * customer's name joined for the result label). */
export interface InvoiceSearchRow {
  id: string;
  invoiceNo: string | null;
  status: string;
  totalGross: string;
  invoiceDate: string;
  customerName: string | null;
  customerNameAr: string | null;
}

/** GET /accounting/journal-entries/search — one posted entry row. */
export interface JournalSearchRow {
  id: string;
  entryNo: string | null;
  entryDate: string;
  status: string;
  description: string | null;
  descriptionAr: string | null;
}

/** GET /ux/records/documents/search — one file_objects row (the owner
 * axis rides the row — the palette maps the navigable records). */
export interface DocumentSearchRow {
  id: string;
  name: string;
  contentType: string;
  ownerType: string;
  ownerId: string;
  createdAt: string;
}

/** GET /reporting/reports/search — one registry snapshot row (the
 * per-row requiredPermission filter at the seam — the entitlement
 * vanishing). */
export interface ReportSearchRow {
  id: string;
  title: { ar: string; en: string };
  category: string;
  requiredPermission: string;
}

// -- PHASE-007: accounting ----------------------------------------------------

/** GET /accounting/accounts → rows (mirrors the CoA store row). */
export interface AccountRow {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
  parentId: string | null;
  isPostable: boolean;
  currencyCode: string | null;
  status: string;
  /** PHASE-053 (0132): the INV-038 configuration surface — the codes the
   * posting engine enforces at 6c (the W-63 dimensions admin's own editor). */
  requiredDimensions?: readonly string[] | null;
}

/** GET /accounting/purposes → rows (active + superseded mappings). */
export interface PurposeRow {
  id: string;
  purposeKey: string;
  accountId: string;
  accountCode?: string;
  activeFrom: string;
  activeTo: string | null;
}

/** GET /accounting/fiscal-years → rows. */
export interface FiscalYearRow {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: string;
}

export type FiscalPeriodKind = "REGULAR" | "OPENING" | "CLOSING";
export type FiscalPeriodStatus = "OPEN" | "SOFT_CLOSED" | "LOCKED";

/** GET /accounting/fiscal-years/:id/periods → rows. */
export interface FiscalPeriodRow {
  id: string;
  fiscalYearId: string;
  name: string;
  kind: FiscalPeriodKind;
  startDate: string;
  endDate: string;
  status: FiscalPeriodStatus;
  closedAt: string | null;
  reopenedAt: string | null;
  reopenReason: string | null;
}

/** GET /accounting/exchange-rates → rows (base per 1 foreign, §5). */
export interface ExchangeRateRow {
  id: string;
  currencyCode: string;
  rateDate: string;
  rate: string;
  source: "MANUAL" | "IMPORTED";
}

/** GET /accounting/cost-centers → rows. */
export interface CostCenterRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  parentId: string | null;
  isActive: boolean;
}

/** GET /accounting/journal-entries → rows (manual-journal documents). */
export interface ManualJournalRow {
  id: string;
  status:
    | "DRAFT"
    | "PENDING_APPROVAL"
    | "APPROVED"
    | "POSTED"
    | "REVERSED"
    | "CANCELLED";
  entryDate: string;
  currencyCode: string;
  exchangeRate: string | null;
  rateSource: string;
  description: string | null;
  descriptionAr: string | null;
  reference: string | null;
  recurrenceId: string | null;
  templateId: string | null;
  postedJournalId: string | null;
  approvalStep: number;
  createdBy: string | null;
  approvedBy: string | null;
  cancelledReason: string | null;
}

/** GET /accounting/recurring-journals → rows. */
export interface RecurringJournalRow {
  id: string;
  name: string;
  template: unknown;
  schedule: "DAILY" | "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY";
  startDate: string;
  endDate: string | null;
  nextRunDate: string;
  lastRunAt: string | null;
  status: "ACTIVE" | "PAUSED";
}

/** GET /accounting/approval-policies → rows. */
export interface ApprovalPolicyRow {
  id: string;
  docType: string;
  policy: {
    mode: "none" | "single-approver" | "two-step" | "amount-threshold";
    threshold?: string | null;
    allowSelfApproval?: boolean;
  };
  appliesFrom: string;
  isActive: boolean;
}

/** GET /accounting/gl/accounts → rows (trial-balance shape, base currency). */
export interface AccountBalanceRow {
  accountId: string;
  code: string;
  name: string;
  nameAr: string;
  type: string;
  debit: string;
  credit: string;
  balance: string;
}

// -- PHASE-062 (W-217 — T-09, PP-03): the post-preview wire types --------------

/** GET /accounting/journal-entries/:id/preview — BR-034: the EXACT spec
 * the engine will post (the approver preview, the existing seam's UI
 * completion; zero new posting behavior). */
export interface JournalSpecLineView {
  lineNo?: number;
  purpose?: string;
  accountId?: string;
  direction: "DEBIT" | "CREDIT";
  amount: string;
  memo?: { en?: string | null; ar?: string | null };
}

export interface JournalSpecView {
  source: { docType: string; docId: string | null; operation: string };
  entryDate: string;
  description?: { en?: string | null; ar?: string | null };
  reference?: string;
  currency: string;
  exchangeRate?: string;
  book?: "ZAKAT";
  lines: JournalSpecLineView[];
}

/** GET /accounting/gl/accounts/:id/movements → data.movements rows. */
export interface GlMovementRow {
  journalEntryId: string;
  entryNo: string | null;
  entryDate: string;
  lineNo: number;
  direction: "DEBIT" | "CREDIT";
  amount: string;
  baseAmount: string;
  memo: string | null;
  partnerId: string | null;
  itemId: string | null;
  costCenterId: string | null;
  balanceAfter?: string;
}

/** GET /accounting/gl/journal-register → rows. */
export interface JournalRegisterRow {
  id: string;
  entryNo: string | null;
  entryDate: string;
  description: string | null;
  sourceType: string;
  status: string;
  currencyCode: string;
  totalDebit: string;
  totalCredit: string;
}

/** GET /accounting/gl/entries/:id → data.entry (append-only ledger row). */
export interface JournalEntryRow {
  id: string;
  entryNo: string | null;
  entryDate: string;
  fiscalPeriodId: string;
  currencyCode: string;
  exchangeRate: string;
  status: string;
  sourceType: string;
  sourceId: string | null;
  operation: string;
  reversalOfId: string | null;
  reversedById: string | null;
  description: string | null;
  descriptionAr: string | null;
  postReason: string | null;
  postedAt: string;
  postedBy: string | null;
}

/** GET /accounting/gl/entries/:id → data.lines rows. */
export interface JournalLineRow {
  id: string;
  journalEntryId: string;
  lineNo: number;
  accountId: string;
  accountCode?: string;
  direction: "DEBIT" | "CREDIT";
  amount: string;
  baseAmount: string;
  partnerId: string | null;
  itemId: string | null;
  costCenterId: string | null;
  taxCodeId: string | null;
  memo: string | null;
  memoAr: string | null;
}

/** GET /accounting/reconciliation/runs → rows. */
export interface ReconciliationRunRow {
  id: string;
  kind: string;
  asOf: string;
  status: "OK" | "BROKEN";
  controlBalance: string;
  subledgerBalance: string;
  diffCount: number;
  diff: unknown;
  runMode: string;
}

/** POST /accounting/periods/:id/checklist → data (close checklist, PERIOD_CLOSING §2). */
export interface CloseChecklistResult {
  period: FiscalPeriodRow;
  items: Array<{
    key: string;
    label: { en: string; ar: string };
    state: "OK" | "BROKEN" | "NOT_RUN" | "NOT_APPLICABLE";
    detail: string | null;
  }>;
  allSatisfied: boolean;
}

// -- PHASE-008: treasury ------------------------------------------------------

/** GET /treasury/cash-accounts → rows. Money values are canonical decimal strings. */
export interface CashAccountRow {
  id: string;
  name: string;
  nameAr: string | null;
  /** PHASE-053 (W-61 — the 0145 CARD widening): the corporate cards'
   * linked ledger face. */
  type: "CASH" | "BANK" | "PETTY" | "CARD";
  accountId: string;
  accountCode: string;
  branchId: string | null;
  currencyCode: string;
  status: "ACTIVE" | "CLOSED";
  openedAt: string;
  closedAt: string | null;
  closeReason: string | null;
  balance: string;
  movementCount: number;
}

/** GET /treasury/cash-accounts/:id/movements → rows (append-only ledger). */
export interface CashMovementRow {
  id: string;
  cashAccountId: string;
  direction: "IN" | "OUT";
  amount: string;
  currencyCode: string;
  exchangeRate: string;
  baseAmount: string;
  sourceType: string;
  sourceId: string;
  valueDate: string;
  memo: string | null;
  memoAr: string | null;
}

/** GET /treasury/receipts|payments → rows (money-in / money-out documents). */
export interface TreasuryDocRow {
  id: string;
  status: "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "POSTED" | "CANCELLED";
  docNo: string | null;
  cashAccountId: string;
  partnerId: string;
  method: string;
  counterpartyName: string | null;
  currencyCode: string;
  amount: string;
  exchangeRate: string | null;
  valueDate: string;
  reference: string | null;
  description: string | null;
  descriptionAr: string | null;
  allocatedAmount: string;
  fxGainLoss: string;
  postedJournalId: string | null;
  createdAt: string;
}

/** GET/PUT /treasury/receipts|payments/:id/allocations → rows. */
export interface AllocationRow {
  id: string;
  receiptId: string | null;
  paymentId: string | null;
  openItemId: string;
  amount: string;
}

/** GET /treasury/open-items → rows (AR/AP subledger open items). */
export interface OpenItemRow {
  id: string;
  partnerId: string;
  entryDate: string;
  direction: string;
  amount: string;
  baseAmount: string;
  currencyCode: string;
  exchangeRate: string;
  controlAccountId: string;
  sourceType: string;
  sourceId: string | null;
  memo: string | null;
  settledAmount: string;
  outstanding: string;
}

/** GET /treasury/expense-categories → rows. */
export interface ExpenseCategoryRow {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  accountId: string;
  accountCode: string;
  approvalMode: "none" | "single-approver";
  isActive: boolean;
}

/** GET /treasury/expenses → rows. */
export interface ExpenseRow {
  id: string;
  status: string;
  expenseNo: string | null;
  categoryId: string;
  categoryCode: string;
  cashAccountId: string;
  payeeName: string;
  currencyCode: string;
  amount: string;
  exchangeRate: string | null;
  taxCodeId: string | null;
  receiptFileId: string | null;
  valueDate: string;
  description: string | null;
  descriptionAr: string | null;
  postedJournalId: string | null;
  createdBy: string | null;
}

/** GET /treasury/cash-transfers → rows. */
export interface TransferRow {
  id: string;
  status: string;
  transferNo: string | null;
  fromAccountId: string;
  toAccountId: string;
  currencyCode: string;
  amount: string;
  feeAmount: string;
  exchangeRate: string | null;
  valueDate: string;
  reference: string | null;
  description: string | null;
  descriptionAr: string | null;
  postedJournalId: string | null;
}

/** GET /treasury/shifts → rows. */
export interface ShiftRow {
  id: string;
  status: "OPEN" | "CLOSED" | "CANCELLED";
  shiftNo: string | null;
  cashAccountId: string;
  currencyCode: string;
  exchangeRate: string | null;
  openingAmount: string;
  capturedIn: string;
  capturedOut: string;
  expectedAmount: string | null;
  countedAmount: string | null;
  difference: string | null;
  variancePostedJournalId: string | null;
  supervisorId: string | null;
  closeReason: string | null;
  openedAt: string;
  closedAt: string | null;
}

/** GET /treasury/bank-statements → rows. */
export interface StatementRow {
  id: string;
  status: "IMPORTED" | "RECONCILED";
  cashAccountId: string;
  periodStart: string;
  periodEnd: string;
  fileName: string;
  fileHash: string;
  adapterId: string;
  openingBalance: string | null;
  closingBalance: string | null;
  lineCount: number;
  importedAt: string;
  reconciledAt: string | null;
}

/** GET /treasury/bank-statements/:id/lines → rows. */
export interface StatementLineRow {
  id: string;
  bankStatementId: string;
  lineNo: number;
  lineDate: string;
  amount: string;
  reference: string | null;
  description: string | null;
  matchedMovementId: string | null;
  matchedAt: string | null;
  matchMode: string | null;
  ageDays: number | null;
}

/** POST /treasury/receipts|payments/:id/post → data (settlement result). */
export interface SettlementPostResult {
  docNo: string;
  journalEntryId: string;
  journalEntryNo: string | null;
  idempotentReplay: boolean;
  allocatedAmount: string;
  fxGainLoss: string;
}

/** GET /treasury/import-adapters → rows (statement import adapters). */
export interface ImportAdapterRow {
  id: string;
  label: { en: string; ar: string };
  extensions: string[];
}

/** GET /treasury/allocations/suggest → rows (FIFO suggestion). */
export interface AllocationSuggestionRow {
  openItemId: string;
  amount: string;
  entryDate: string;
  memo: string | null;
}

/** GET /treasury/unmatched-aging → data (BR-022 aging snapshot). */
export interface UnmatchedAgingData {
  unmatchedLines: StatementLineRow[];
  unmatchedMovements: CashMovementRow[];
}

/**
 * PHASE-064 (W-257 — T-09): one proposed bank-match pairing — the
 * reconciliation screen's EPHEMERAL suggestions read
 * (GET /api/v1/ai/suggestions/bank-match/:statementId): the scored
 * statement-line ↔ open-movement pairings (top 3 per line, min score
 * 0.3); the accept carries the ids to the EXISTING match flow.
 */
export interface AiBankMatchSuggestionRow {
  lineId: string;
  lineNo: number;
  movementId: string;
  movementDate: string;
  movementDirection: "IN" | "OUT";
  movementAmount: string;
  movementMemo: string | null;
  score: number;
  /** The display percentage (a Decimal-derived string — the ADR-0009
   * floor bans JS floating rounding everywhere, the web included; the
   * api computes it once and the web renders the string verbatim). */
  scorePct: string;
}

/** The same read's envelope. */
export interface AiBankMatchSuggestions {
  statementId: string;
  suggestions: readonly AiBankMatchSuggestionRow[];
}

/**
 * PHASE-064 (W-258 — T-10): one pending smart-reorder recommendation
 * row (the shared suggestions queue read
 * GET /ai/suggestions?type=reorder_recommendation&status=pending) —
 * the 063 season profiles layered on the 043 engine: the payload is
 * SELF-CONTAINED (the item/warehouse/season enrichments render
 * verbatim); the review rides the family's SHARED resolve.
 */
export interface AiReorderRecommendationRow {
  id: string;
  status: string;
  /** The seasonality signal strength (0..1 — the profile's multiplier above identity). */
  confidence: string | null;
  payload: {
    run: { id: string; asOfDate: string; runMode: string; bucketSize: string };
    item: { id: string; sku: string; name: string; nameAr: string | null };
    warehouse: { id: string; code: string; name: string };
    season: {
      packId: string;
      packName: string;
      packNameAr: string | null;
      windowStart: string;
      windowEnd: string;
      upliftPct: string;
      demandFactor: string | null;
    };
    mrpSuggestion: {
      id: string;
      suggestionType: string;
      qty: string;
      dueDate: string;
      releaseDate: string;
    };
  };
}

/**
 * PHASE-064 (W-259 — T-11): one predicted week of one scenario — the
 * cash-flow prediction read (GET /ai/cash-flow/prediction): the
 * Monday-start ISO week with the Decimal-exact 4dp base sums (the
 * panel renders them verbatim, zero client-side math).
 */
export interface PredictedWeek {
  weekStart: string;
  inflowBase: string;
  outflowBase: string;
  netBase: string;
}

/** One of the three explicit delay scenarios (the confidence range). */
export interface PredictionScenario {
  name: "optimistic" | "median" | "conservative";
  arDelayDays: number;
  apDelayDays: number;
  weeks: readonly PredictedWeek[];
  excludedOutsideHorizon: number;
  undatedFallback: number;
}

/** The EXPLICIT confidence block (the acceptance's own demand). */
export interface PredictionConfidence {
  arSampleCount: number;
  apSampleCount: number;
  arDelay: { p25: number; p50: number; p75: number };
  apDelay: { p25: number; p50: number; p75: number };
  arThin: boolean;
  apThin: boolean;
  method: string;
  advisory: true;
}

/** The full advisory prediction (GET /ai/cash-flow/prediction). */
export interface CashFlowPrediction {
  asOf: string;
  horizonEnd: string;
  baseCurrency: string;
  scenarios: readonly PredictionScenario[];
  confidence: PredictionConfidence;
}

/**
 * PHASE-064 (W-261 — T-13, D-08): the narration family's result —
 * the model-generated paragraph + the bilingual generated-narration
 * label (POST /ai/narration/report { runId, locale } + POST
 * /ai/narration/journal/:entryId { locale }): the numbers are the
 * contract output; the paragraph renders BENEATH them, never a
 * replacement (the PP-08 deterministic floor stays beneath the entry
 * narrative).
 */
export interface AiNarrationResult {
  narration: string;
  labelAr: string;
  labelEn: string;
  /** The narrated subject's own key (the report key or the source type). */
  subject: string;
}

/**
 * PHASE-064 (W-262 — T-14, D-13): the voice entry assist's transcript
 * — the SUGGESTION the quick form renders (POST /ai/voice/transcribe
 * { mimeType, audioBase64, locale }): the text fills the field ONLY
 * through the user's own confirmation act, never auto-applied.
 */
export interface VoiceTranscript {
  text: string;
  confidence: number;
}

/**
 * PHASE-064 (W-263 — T-15): one staged suggestion row from the SHARED
 * review-plane queue read (GET /ai/suggestions?type=&status= — every
 * staged type: gl_account · bank_match · reorder_recommendation ·
 * ocr_invoice_draft). The payload renders generically on the review
 * board (each family's own typed payload — the W-258 reorder row
 * shape and the W-254 OCR row shape stay their boards' own); the
 * resolve act rides POST /ai/suggestions/:id/resolve.
 */
export interface AiSuggestionQueueRow {
  id: string;
  type: string;
  status: string;
  /** The deterministic score (0..1, the api's canonical decimal string). */
  confidence: string | null;
  source: string;
  created_at: string;
  payload: Record<string, unknown>;
}

/**
 * PHASE-064 (W-263 — T-15): the tenant AI settings view (GET
 * /ai/settings) — the owner's control plane's read shape: the opt-in
 * (DEFAULT OFF), the provider as data (the apiKey NEVER returned —
 * only the configured flag; the write path keeps a missing key on
 * PUT), the cap + threshold + currency, and the no-training ack the
 * live provider demands.
 */
export interface AiSettingsView {
  optIn: boolean;
  providerId: string;
  providerLabel: string;
  providerLabelAr: string;
  model: string;
  baseUrl: string | null;
  apiKeyConfigured: boolean;
  monthlyCostCap: string;
  alertThresholdPct: string;
  costCurrency: string;
  note: string | null;
  noteAr: string | null;
  requiresNoTrainingAck: boolean;
}

/**
 * PHASE-064 (W-263 — T-15): one audit-ledger row (GET
 * /ai/audit/interactions — the append-only ai_interactions register,
 * the SELECT * snake_case columns verbatim): every model call's
 * actor, feature, provider/model, tokens, disposition, and the
 * outcome blob (INV-045 clause (3)).
 */
export interface AiAuditInteractionRow {
  id: string;
  created_at: string;
  actor_user_id: string | null;
  feature: string;
  provider_id: string;
  model: string;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  disposition: string;
  duration_ms: number | null;
  outcome: Record<string, unknown>;
}

/**
 * PHASE-064 (W-263 — T-15): one cost-ledger row (GET
 * /ai/audit/costs?period= — the append-only ai_cost_ledgers register,
 * the SELECT * snake_case columns verbatim): the per-call cost
 * accounting (INV-045 clause (4)) on the period_start axis.
 */
export interface AiAuditCostRow {
  id: string;
  created_at: string;
  ai_interaction_id: string | null;
  feature: string;
  provider_id: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  cost_amount: string;
  currency_code: string;
  period_start: string;
}

/** The month-to-date spend summary (GET /ai/audit/summary). */
export interface AiAuditSummary {
  spent: string;
  periodStart: string;
}

/** POST /treasury/bank-statements/import → data. */
export interface StatementImportResult {
  statement: StatementRow;
  idempotentReplay: boolean;
}

/** Cash-movement rows on the aging panel carry ageDays (store shape + aging). */
export type AgedCashMovementRow = CashMovementRow & { ageDays?: number | null };

/** POST /treasury/reconciliation/cash-check → data (reconciliation run). */
export interface TreasuryCashCheckResult {
  id: string;
  kind: string;
  status: "OK" | "BROKEN";
  controlBalance: string;
  subledgerBalance: string;
  diffCount: number;
  diff: unknown;
}

// -- T15-UI: PHASE-009 tax engine ------------------------------------------------

/** GET /tax/tax-codes → rows (usageCount = live reference count). */
export interface TaxCodeRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  countryCode: string;
  defaultTreatment: string;
  snapshotPolicy: string;
  status: "ACTIVE" | "ARCHIVED";
  usageCount: number;
}

/** GET /tax/tax-registrations → rows (one per jurisdiction, upserted). */
export interface TaxRegistrationRow {
  id: string;
  countryCode: string;
  status: "REGISTERED" | "NOT_REGISTERED" | "DEREGISTERED";
  registrationNumber: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  deregisteredAt: string | null;
  note: string | null;
}

/** Rate-window rows nested in each jurisdiction pack. */
export interface JurisdictionRateRow {
  id: string;
  treatment: string;
  rate: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  sourceRef: string;
  verifiedAt: string | null;
}

/** GET /tax/packs → rows (the seeded jurisdiction registry with rate windows). */
export interface JurisdictionPackRow {
  id: string;
  countryCode: string;
  countryName: string;
  countryNameAr: string;
  currencyCode: string;
  minorUnits: number;
  vatStatus: "VAT_IN_FORCE" | "VAT_PLANNED" | "NO_VAT";
  packVersion: string;
  descriptor: Record<string, unknown>;
  verificationStatus: "REQUIRES_VERIFICATION" | "VERIFIED";
  sourceRef: string;
  verifiedAt: string | null;
  rates: readonly JurisdictionRateRow[];
}

/** GET /tax/packs/:country/versions → data (seeded version + tenant binding). */
export interface PackVersionsRow {
  countryCode: string;
  packVersion: string;
  verificationStatus: "REQUIRES_VERIFICATION" | "VERIFIED";
  tenantBinding: {
    id: string;
    countryCode: string;
    packVersion: string;
    appliedAt: string;
    appliedBy: string | null;
  } | null;
  windows: Array<{
    treatment: string;
    rate: string;
    effectiveFrom: string;
    effectiveTo: string | null;
    sourceRef: string;
    verifiedAt: string | null;
  }>;
}

/** GET /tax/vat-returns → rows (summary/crossCheck are the prepared JSON). */
export interface VatReturnRow {
  id: string;
  countryCode: string;
  periodStart: string;
  periodEnd: string;
  status: "DRAFT" | "READY" | "FILED";
  summary: Record<string, unknown>;
  crossCheck: Record<string, unknown>;
  crossCheckOk: boolean;
  preparedAt: string | null;
  preparedBy: string | null;
  filedAt: string | null;
  filedBy: string | null;
  filingReference: string | null;
  filingNote: string | null;
}

/** POST /tax/resolve-lines → per-line resolution rows (snapshot pinned). */
export interface ResolvedTaxLineRow {
  taxCodeId: string;
  code: string;
  treatment: string;
  rate: string;
  taxBase: string;
  taxAmount: string;
  gross: string;
  snapshot: Record<string, unknown>;
  notSubject: boolean;
}

/** POST /tax/resolve-lines → data (deterministic, side-effect-free). */
export interface ResolveLinesResultRow {
  lines: readonly ResolvedTaxLineRow[];
  notSubject: boolean;
  boundaryWarning: {
    countryCode: string;
    treatment: string;
    effectiveFrom: string;
    rate: string;
  } | null;
  pricingMode: "EXCLUSIVE" | "INCLUSIVE";
}

/** POST /tax/vat-returns/:id/export → data (signed download URL). */
export interface VatReturnExportResult {
  downloadUrl: string;
  rowCount: number;
  format: "CSV" | "XLSX";
  expiresInSeconds: number;
}

// -- PHASE-054 (W-79 — T-14/T-15, D-16): the tax & compliance boards -----------
// Row shapes mirror apps/api/src/modules/tax/infrastructure/*.ts store rows and
// the presentation controller's zod schemas (apps/api/src/modules/tax/
// presentation/tax.controller.ts) — the DATA-SLOT law: every figure is the
// engine's own canonical string, rendered verbatim.

/** GET /tax/provisions → rows (the CIT provision runs). */
export interface TaxProvisionRunRow {
  id: string;
  runNo: string;
  fiscalPeriodId: string;
  jurisdiction: string;
  rate: string;
  rateSource: string;
  verificationStatus: "REQUIRES_VERIFICATION" | "VERIFIED";
  verifiedAt: string | null;
  verifiedBy: string | null;
  verificationEvidence: string | null;
  computedBase: string;
  provisionAmount: string;
  status: "DRAFT" | "COMPUTED" | "POSTED";
  journalEntryId: string | null;
  postedAt: string | null;
  postedBy: string | null;
  description: string | null;
  descriptionAr: string | null;
}

/** GET /tax/provisions/:id → the run detail's provision lines. */
export interface TaxProvisionLineRow {
  id: string;
  runId: string;
  lineNo: number;
  component: "REVENUE" | "EXPENSE" | "DEDUCTION" | "ADJUSTMENT";
  accountId: string;
  description: string | null;
  descriptionAr: string | null;
  amount: string;
}

/** The F-10/F-14/F-15 + L1-22 tax-extract feed inside a provision detail
 * (W-68/W-74 — the fixed-asset module's own fold, rendered verbatim). */
export interface TaxProvisionFixedAssetExtract {
  fiscalPeriodId: string;
  periodName: string;
  periodStart: string;
  periodEnd: string;
  categories: readonly {
    categoryId: string;
    categoryCode: string;
    categoryName: string;
    assetClass: "TANGIBLE" | "INTANGIBLE";
    label: "DEPRECIATION" | "AMORTIZATION";
    expensePurposeKey: string;
    lineCount: number;
    periodAmount: string;
  }[];
  totals: { depreciation: string; amortization: string };
  /** The indefinite-life members — NO amortization (impairment-tested only). */
  impairmentTestedMembers: readonly {
    assetId: string;
    assetCode: string;
    assetName: string;
    assetNameAr: string;
    categoryCode: string;
    categoryName: string;
    cost: string;
  }[];
}

/** GET /tax/provisions/:id → data (run + lines + the asset extract). */
export interface TaxProvisionDetail {
  run: TaxProvisionRunRow;
  lines: readonly TaxProvisionLineRow[];
  fixedAssetExtract: TaxProvisionFixedAssetExtract;
}

/** GET /tax/declarations → rows (the non-VAT declaration family). */
export interface TaxDeclarationRow {
  id: string;
  declarationNo: string;
  taxKind: "CIT" | "ZAKAT" | "WHT" | "EXCISE" | "STAMP";
  jurisdiction: string;
  fiscalPeriodId: string;
  baseAmount: string;
  adjustmentsAmount: string;
  finalBaseAmount: string;
  provisionRunId: string | null;
  status: "DRAFT" | "PREPARED" | "VERIFIED" | "FILED" | "ARCHIVED";
  filedAt: string | null;
  filedBy: string | null;
  filingReference: string | null;
  archivedAt: string | null;
  archivedBy: string | null;
  description: string | null;
  descriptionAr: string | null;
}

/** GET /tax/excise/positions → rows (the excise-tagged items register). */
export interface ExcisePositionRow {
  id: string;
  positionNo: string;
  itemId: string;
  jurisdiction: string;
  rate: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: "ACTIVE" | "INACTIVE";
  description: string | null;
  descriptionAr: string | null;
}

/** GET /tax/stamp/registers → rows (the stamped-document classes). */
export interface StampRegisterRow {
  id: string;
  registerNo: string;
  documentKind: string;
  jurisdiction: string;
  rate: string | null;
  fixedAmount: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: "ACTIVE" | "INACTIVE";
  description: string | null;
  descriptionAr: string | null;
}

/** GET /tax/withholding/rules → rows (the WHT rule register). */
export interface WithholdingRuleRow {
  id: string;
  ruleNo: string;
  jurisdiction: string;
  nature: string;
  partnerId: string | null;
  rate: string;
  accountId: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: "ACTIVE" | "INACTIVE";
  description: string | null;
  descriptionAr: string | null;
}

/** GET /tax/withholding/certificates → rows (the issued certificates). */
export interface WithholdingCertificateRow {
  id: string;
  certificateNo: string;
  ruleId: string;
  partnerId: string;
  sourceType: string;
  sourceId: string;
  certificateDate: string;
  currencyCode: string;
  amountDeducted: string;
  journalEntryId: string | null;
  status: "ISSUED" | "VOID";
  description: string | null;
  descriptionAr: string | null;
}

/** GET /tax/calendar/definitions → rows (the obligation definitions). */
export interface TaxCalendarRow {
  id: string;
  code: string;
  jurisdiction: string;
  taxKind: "CIT" | "ZAKAT" | "WHT" | "EXCISE" | "STAMP" | "VAT";
  obligationKind: "RETURN" | "RENEWAL" | "INSTALMENT";
  title: string;
  titleAr: string;
  dueDay: number;
  monthsAfterPeriodEnd: number;
  reminderLeadDays: number;
  status: "ACTIVE" | "INACTIVE";
  description: string | null;
  descriptionAr: string | null;
}

/** GET /tax/calendar/obligations → rows (the materialized obligations). */
export interface TaxObligationRow {
  id: string;
  calendarId: string;
  fiscalPeriodId: string;
  periodLabel: string;
  dueDate: string;
  status: "PENDING" | "COMPLETED" | "CANCELLED";
  completedAt: string | null;
  completedBy: string | null;
  declarationId: string | null;
  completionNote: string | null;
  description: string | null;
  descriptionAr: string | null;
}

/** POST /tax/audit-file/exports → data (the SAF-T-style file face). */
export interface SaftExportResultRow {
  schemaVersion: string;
  url: string;
  expiresInSeconds: number;
  sha256: string;
  bytes: number;
}

/** GET /tax/equity/share-movements → rows (the share register). */
export interface EquityShareMovementRow {
  id: string;
  movementNo: string;
  movementDate: string;
  movementKind: "ISSUE" | "BUYBACK" | "CONVERSION" | "OTHER";
  quantity: string;
  consideration: string | null;
  currencyCode: string;
  sourceRef: string;
  description: string | null;
  descriptionAr: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /tax/equity/eps → data (IAS 33 — the basic EPS figure). */
export interface EpsResultRow {
  computed: boolean;
  reason?: "SHARE_REGISTER_EMPTY" | "WEIGHTED_SHARES_NON_POSITIVE";
  dateFrom: string;
  dateTo: string;
  days: number;
  openingShares: string;
  weightedAverageShares: string;
  netIncome: string;
  basicEps: string;
  /** CLEANLY OMITTED on the delivered tree (the PHASE-067 instruments interface). */
  diluted: null;
  dilutedOmissionReason: string;
}

/** GET /tax/zatca/csid → rows (the CSID lifecycle register). */
export interface ZatcaCsidRow {
  id: string;
  serialNo: string;
  environment: "SIMULATION" | "PRODUCTION";
  notBefore: string;
  notAfter: string;
  certificatePem: string;
  secretKeyRef: string;
  enrollmentRequest: Record<string, unknown> | null;
  enrollmentResponse: Record<string, unknown> | null;
  renewedFrom: string | null;
  status: "ENROLLING" | "ACTIVE" | "EXPIRED" | "REVOKED";
  activatedAt: string | null;
  revokedAt: string | null;
  description: string | null;
  descriptionAr: string | null;
  createdAt: string;
  version: number;
}

/** GET /tax/zatca/submissions → rows (the clearance/reporting pipeline). */
export interface ZatcaSubmissionRow {
  id: string;
  submissionNo: string;
  sourceType: string;
  sourceId: string;
  invoiceNo: string;
  certificateId: string;
  invoiceCounter: number;
  previousInvoiceHash: string | null;
  ublDigest: string;
  ublArtifactUri: string;
  authorityUuid: string | null;
  status: "SUBMITTED" | "CLEARED" | "REPORTED" | "REJECTED" | "FAILED";
  clearedAt: string | null;
  reportedAt: string | null;
  rejection: { codes: readonly string[]; note: string; receivedAt: string } | null;
  warnings: Record<string, unknown> | null;
  responseBag: Record<string, unknown>;
  retryOfSubmissionId: string | null;
  description: string | null;
  descriptionAr: string | null;
  createdAt: string;
  version: number;
}

/** GET /tax/eta/submissions → rows (the mirror pipeline — the same shape). */
export interface EtaSubmissionRow {
  id: string;
  submissionNo: string;
  sourceType: string;
  sourceId: string;
  invoiceNo: string;
  documentDigest: string;
  documentArtifactUri: string;
  authorityUuid: string | null;
  status: "SUBMITTED" | "ACCEPTED" | "REJECTED" | "FAILED";
  acceptedAt: string | null;
  rejection: { codes: readonly string[]; note: string; receivedAt: string } | null;
  responseBag: Record<string, unknown>;
  retryOfSubmissionId: string | null;
  description: string | null;
  descriptionAr: string | null;
  createdAt: string;
  version: number;
}

// -- WEB-036 (PHASE-036): custom fields extensibility core ----------------------
// Row shapes mirror apps/api/src/modules/configuration (custom-fields-schema.ts
// + custom-field-service.ts / picklist-service.ts / form-layout-service.ts).

export type CustomFieldDataType =
  | "TEXT"
  | "NUMBER"
  | "DATE"
  | "BOOLEAN"
  | "SELECT"
  | "MULTISELECT"
  | "REFERENCE";

/** Per-type definition config (SELECT/MULTISELECT → picklistId, REFERENCE →
 *  referenceEntity, NUMBER → precision 0–6). */
export interface CustomFieldConfig {
  picklistId?: string;
  referenceEntity?: string;
  precision?: number;
}

/** GET /configuration/custom-fields/surface + /definitions rows. `options` is
 *  inlined only on the surface payload (SELECT/MULTISELECT bindings). */
export interface CustomFieldDefinitionRow {
  id: string;
  entityType: string;
  key: string;
  label: string;
  labelAr: string;
  dataType: CustomFieldDataType;
  config: CustomFieldConfig;
  required: boolean;
  validationRegex: string | null;
  minValue: number | null;
  maxValue: number | null;
  minLength: number | null;
  maxLength: number | null;
  status: "ACTIVE" | "ARCHIVED";
  version: number;
  options?: readonly CustomPicklistOptionRow[];
}

/** GET /configuration/custom-fields/picklists rows (optionCount = live count). */
export interface CustomPicklistRow {
  id: string;
  key: string;
  name: string;
  nameAr: string;
  status: "ACTIVE" | "ARCHIVED";
  optionCount: number;
  version: number;
}

/** Picklist option rows (nested in picklist detail + surface definitions). */
export interface CustomPicklistOptionRow {
  id: string;
  picklistId: string;
  label: string;
  labelAr: string;
  sortOrder: number;
  status: "ACTIVE" | "ARCHIVED";
}

/** GET /configuration/custom-fields/entities rows (the code-owned ADR-0019
 *  registry; nativeFields.mandatory rows are BR-059-protected). */
export interface CustomFieldEntityInfo {
  entityType: string;
  label: string;
  labelAr: string;
  nativeFields: Array<{
    key: string;
    label: string;
    labelAr: string;
    mandatory: boolean;
  }>;
}

/** GET /configuration/form-layouts?entityType= rows (roleKey null = default). */
export interface FormLayoutRow {
  id: string;
  entityType: string;
  roleKey: string | null;
  name: string;
  sections: Array<{
    key: string;
    label: string;
    labelAr: string;
    collapsed: boolean;
    columns: number;
    fields: Array<{ key: string; custom: boolean }>;
  }>;
  version: number;
}

/** The customFields map merged into the six entity APIs' get/list rows. */
export interface CustomFieldValueView {
  value: unknown;
  optionLabel?: string;
  optionLabelAr?: string;
}

// -- T14-UI (PHASE-010): inventory & warehousing --------------------------------
// Row shapes mirror apps/api/src/modules/inventory/infrastructure/inventory.store.ts
// (camelCase wire fields, canonical decimal strings per ADR-0009). The store's
// TransferRow/TransferLineRow/AdjustmentRow are renamed Stock* here to avoid
// colliding with the PHASE-008 treasury TransferRow above.

/** GET /inventory/warehouses → rows. */
export interface WarehouseRow {
  id: string;
  branchId: string;
  branchCode: string | null;
  branchName: string | null;
  code: string;
  name: string;
  nameAr: string | null;
  inventoryAccountId: string | null;
  inventoryAccountCode: string | null;
  isActive: boolean;
  note: string | null;
  /** PHASE-018 (0026 widening): RAW | WIP | FG convention hint, or null. */
  role: string | null;
}

/** GET /inventory/stock → rows (the transactionally-maintained item_stock read model). */
export interface StockOnHandRow {
  itemId: string;
  sku: string;
  itemName: string;
  itemNameAr: string | null;
  warehouseId: string;
  warehouseCode: string;
  qty: string;
  avgCost: string;
  negative: boolean;
}

/** GET /inventory/moves → rows (the append-only stock_moves ledger; movedAt is a date). */
export interface StockMoveRow {
  id: string;
  itemId: string;
  sku: string;
  itemName: string;
  warehouseId: string;
  warehouseCode: string;
  direction: "IN" | "OUT";
  moveKind: string;
  qty: string;
  unitCost: string;
  valueAmount: string;
  batchId: string | null;
  batchNo: string | null;
  serialId: string | null;
  serialNo: string | null;
  sourceType: string;
  sourceId: string;
  movedAt: string;
  reason: string | null;
  memo: string | null;
  memoAr: string | null;
  postedJournalId: string | null;
  createdAt: string;
}

/** GET /inventory/transfers → rows (stock_transfers; two-leg G-15 documents). */
export interface StockTransferRow {
  id: string;
  transferNo: string | null;
  fromWarehouseId: string;
  fromWarehouseCode: string;
  toWarehouseId: string;
  toWarehouseCode: string;
  status: "DRAFT" | "IN_TRANSIT" | "POSTED" | "CANCELLED";
  dispatchDate: string | null;
  receiveDate: string | null;
  postedJournalId: string | null;
  note: string | null;
  noteAr: string | null;
  lineCount: number;
}

/** GET /inventory/transfers/:id/lines → rows. */
export interface StockTransferLineRow {
  id: string;
  lineNo: number;
  itemId: string;
  sku: string;
  itemName: string;
  qty: string;
}

/** GET /inventory/adjustments → rows (DRAFT → POSTED/CANCELLED; G-13/G-14). */
export interface StockAdjustmentRow {
  id: string;
  adjustmentNo: string | null;
  warehouseId: string;
  warehouseCode: string;
  itemId: string;
  sku: string;
  itemName: string;
  reason: string;
  deltaQty: string;
  unitCost: string | null;
  counterAccountId: string | null;
  status: "DRAFT" | "POSTED" | "CANCELLED";
  postingDate: string | null;
  postedJournalId: string | null;
  note: string | null;
  noteAr: string | null;
}

/** GET /inventory/batches → rows (batch registry; BR-017 FEFO). */
export interface BatchRow {
  id: string;
  itemId: string;
  sku: string;
  batchNo: string;
  expiryDate: string | null;
  sourceRef: string | null;
  status: string;
}

/** GET /inventory/serials → rows (BR-018 unit tracking). */
export interface SerialRow {
  id: string;
  itemId: string;
  sku: string;
  serialNo: string;
  imei: string | null;
  status: "in_stock" | "sold" | "returned";
  currentOwner: string | null;
  soldAt: string | null;
  returnedAt: string | null;
}

/** GET /inventory/reservations → rows (§2.13 hold seam). */
export interface ReservationRow {
  id: string;
  itemId: string;
  warehouseId: string;
  qty: string;
  status: string;
  holderType: string;
  holderId: string | null;
  expiresAt: string | null;
  note: string | null;
  createdAt: string;
}

/** GET /inventory/counts → rows (DRAFT → COUNTED → VARIANCE_REVIEW → POSTED). */
export interface CountRow {
  id: string;
  countNo: string | null;
  warehouseId: string;
  warehouseCode: string;
  status: "DRAFT" | "COUNTED" | "VARIANCE_REVIEW" | "POSTED" | "CANCELLED";
  blind: boolean;
  snapshotAt: string;
  countedBy: string | null;
  submittedAt: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  supervisorOverride: boolean;
  postingDate: string | null;
  postedJournalId: string | null;
  variance: CountVariance | null;
  note: string | null;
  noteAr: string | null;
  lineCount: number;
}

/** Session-level variance summary (JSONB on stock_counts). */
export interface CountVariance {
  lossLines: number;
  gainLines: number;
  lossValue: string;
  gainValue: string;
}

/** GET /inventory/counts/:id/lines → rows (frozen snapshot + counted reality). */
export interface CountLineRow {
  id: string;
  lineNo: number;
  itemId: string;
  sku: string;
  itemName: string;
  batchId: string | null;
  batchNo: string | null;
  systemQty: string;
  countedQty: string | null;
  recounted: boolean;
  recountNote: string | null;
  valueImpact: string | null;
}

/** GET /inventory/availability → data (BR-016 netting view of one item-warehouse pair). */
export interface StockAvailabilityRow {
  itemId: string;
  warehouseId: string;
  onHandQty: string;
  avgCost: string;
  reservedQty: string;
  inTransitQty: string;
  availableQty: string;
}

// -- envelope narrowing ------------------------------------------------------

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isSuccessEnvelope(value: unknown): value is { data: unknown } {
  return isRecord(value) && "data" in value;
}

export function isErrorEnvelope(value: unknown): value is { error: ApiErrorBody } {
  if (!isRecord(value) || !("error" in value)) {
    return false;
  }
  const error = value.error;
  return isRecord(error) && typeof error.code === "string" && typeof error.message === "string";
}

/** Best-effort error body from an arbitrary upstream JSON value. */
export function errorBodyOf(value: unknown): ApiErrorBody {
  if (isErrorEnvelope(value)) {
    return value.error;
  }
  return { code: "INTERNAL", message: "unexpected upstream response" };
}

/** Narrows an envelope's `meta` into a PaginatedMeta when present (P4-T12a). */
export function paginatedMetaOf(value: unknown): PaginatedMeta | undefined {
  if (!isRecord(value) || !("meta" in value) || !isRecord(value.meta)) {
    return undefined;
  }
  const meta = value.meta;
  const requestId = typeof meta.requestId === "string" ? meta.requestId : "";
  const count = typeof meta.count === "number" ? meta.count : 0;
  const hasMore = typeof meta.hasMore === "boolean" ? meta.hasMore : false;
  if (typeof meta.nextCursor === "string" && meta.nextCursor !== "") {
    return { requestId, count, hasMore, nextCursor: meta.nextCursor };
  }
  return { requestId, count, hasMore };
}

/** A success payload that carries a bearer token (login/switch/accept). */
export function hasToken(value: unknown): value is { token: string } & Record<string, unknown> {
  return isRecord(value) && typeof value.token === "string" && value.token !== "";
}

export function parseJsonOrUndefined(text: string): unknown {
  if (text === "") {
    return undefined;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** `details.retryAfterSeconds` (account-lockout / rate-limit payloads). */
export function retrySecondsFrom(details: unknown): number | undefined {
  if (isRecord(details) && typeof details.retryAfterSeconds === "number") {
    return details.retryAfterSeconds;
  }
  return undefined;
}

export function retrySecondsFromHeader(header: string | null): number | undefined {
  if (header === null) {
    return undefined;
  }
  const seconds = Number.parseInt(header, 10);
  return Number.isNaN(seconds) ? undefined : seconds;
}

// ---------------------------------------------------------------------------
// PHASE-011 purchasing rows (GET /purchasing/** → module documents + AP views).

/** Purchase requests (approval routing → PO). */
export interface PurchaseRequestRow {
  id: string;
  branchId: string;
  requestNo: string | null;
  neededBy: string | null;
  status: string;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
  approvedBy: string | null;
  approvedAt: string | null;
  convertedOrderId: string | null;
  cancelReason: string | null;
}

/** Purchase orders (DRAFT → ISSUED → CLOSED; linked revisions). */
export interface PurchaseOrderRow {
  id: string;
  branchId: string;
  supplierId: string;
  orderNo: string | null;
  orderDate: string;
  expectedDate: string | null;
  currencyCode: string;
  revisionOfId: string | null;
  revisionNo: number;
  status: string;
  totalNet: string;
  totalTax: string;
  totalGross: string;
  note: string | null;
  createdBy: string | null;
  createdAt: string;
  issuedAt: string | null;
}

/** Goods receipts (G-07: stock + GRNI accrual). */
export interface GoodsReceiptRow {
  id: string;
  branchId: string;
  supplierId: string;
  poId: string | null;
  warehouseId: string;
  receiptNo: string | null;
  receiptDate: string;
  status: string;
  poLessReason: string | null;
  totalValue: string;
  note: string | null;
  createdAt: string;
  postedJournalId: string | null;
}

/** Supplier invoices (G-08; match outcome recorded pre-approval). */
export interface SupplierInvoiceRow {
  id: string;
  branchId: string;
  supplierId: string;
  invoiceNo: string;
  internalNo: string | null;
  invoiceDate: string;
  dueDate: string;
  currencyCode: string;
  poId: string | null;
  status: string;
  matchStatus: string;
  totalNet: string;
  totalTax: string;
  totalGross: string;
  duplicateWarning: { kind: string; existingId: string; existingAmount: string } | null;
  note: string | null;
  createdAt: string;
  postedJournalId: string | null;
}

/** Debit notes (G-09 AP corrections). */
export interface DebitNoteRow {
  id: string;
  branchId: string;
  supplierId: string;
  refInvoiceId: string;
  noteNo: string | null;
  noteDate: string;
  currencyCode: string;
  status: string;
  totalNet: string;
  totalTax: string;
  totalGross: string;
  note: string | null;
  createdAt: string;
  postedJournalId: string | null;
}

/** AP aging row (deterministic as-of recomputation). */
export interface ApAgingRow {
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  supplierNameAr: string | null;
  currencyCode: string;
  notDue: string;
  b1_30: string;
  b31_60: string;
  b61_90: string;
  b90Plus: string;
  total: string;
  baseTotal: string;
  itemCount: number;
}

/** Supplier statement (running balance + aging column). */
export interface SupplierStatementRow {
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  supplierNameAr: string | null;
  asOf: string;
  currencyCode: string;
  closingBalance: string;
  closingBalanceBase: string;
  entries: readonly {
    entryDate: string;
    docRef: string | null;
    sourceType: string;
    memo: string | null;
    currencyCode: string;
    debit: string;
    credit: string;
    balance: string;
    baseBalance: string;
    outstanding: string;
  }[];
  aging: {
    not_due: string;
    "1_30": string;
    "31_60": string;
    "61_90": string;
    "90_plus": string;
  };
}

/** GRNI register row (received − invoiced per GRN line). */
export interface GrniRegisterRow {
  grnId: string;
  receiptNo: string | null;
  receiptDate: string;
  supplierId: string;
  grnLineId: string;
  itemId: string;
  receivedQty: string;
  receivedValue: string;
  invoicedQty: string;
  invoicedValue: string;
}

/** Three-way match result (preview + recorded). */
export interface MatchResultRow {
  matchedAt: string;
  tolerances: { qtyPct: string; pricePct: string };
  lines: readonly {
    invoiceLineNo: number;
    grnLineId: string | null;
    poQty: string | null;
    poUnitPrice: string | null;
    grnQty: string | null;
    grnUnitCost: string | null;
    invoiceQty: string;
    invoiceUnitPrice: string;
    qtyVariancePct: string | null;
    priceVariancePct: string | null;
    outcome: string;
    disposition: { type: string; reason: string } | null;
  }[];
  summary: { outcome: string; exceptions: number; undisposed: number };
}

/** Landed-cost row (the PHASE-011 baseline). */
export interface LandedCostRow {
  id: string;
  grnId: string;
  costNo: string | null;
  costType: string;
  vendorId: string | null;
  amount: string;
  allocationMethod: string;
  chargeAccountId: string;
  status: string;
  allocatedToStock: string;
  allocatedToCogs: string;
  note: string | null;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// PHASE-012 sales rows (GET /sales/** → module documents + AR views).

/** Sales representatives (attribution on sales documents; T12). */
export interface SalesRepRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  email: string | null;
  phone: string | null;
  status: string;
  note: string | null;
  noteAr: string | null;
}

/** Quotations (DRAFT → SENT → ACCEPTED/REJECTED/EXPIRED; BR-006, no ledger). */
export interface QuotationRow {
  id: string;
  branchId: string;
  customerId: string;
  salesRepId: string | null;
  quoteNo: string | null;
  quoteDate: string;
  validUntil: string;
  currencyCode: string;
  exchangeRate: string | null;
  status: string;
  totalNet: string;
  totalTax: string;
  totalGross: string;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  convertedOrderId: string | null;
}

/** Sales orders (DRAFT → PENDING_APPROVAL → APPROVED → ISSUED → CLOSED). */
export interface SalesOrderRow {
  id: string;
  branchId: string;
  customerId: string;
  salesRepId: string | null;
  warehouseId: string;
  quotationId: string | null;
  orderNo: string | null;
  orderDate: string;
  expectedDate: string | null;
  currencyCode: string;
  exchangeRate: string | null;
  status: string;
  totalNet: string;
  totalTax: string;
  totalGross: string;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
}

/** A sales order line (GET sales/sales-orders/:id — findWithLines). */
export interface SalesOrderLineRow {
  id: string;
  lineNo: number;
  itemId: string;
  description: string | null;
  descriptionAr: string | null;
  qty: string;
  unitPrice: string;
  discountAmount: string;
  taxCodeId: string | null;
  netAmount: string;
  taxAmount: string;
  reservationId: string | null;
  promisedDate: string | null;
  atpStatus: string | null;
  atpSuggestedDate: string | null;
  /** PHASE-060 (W-184 — 0210, D-12): the fulfillment axis — STANDARD (the
   * default every historical line rides) | DROP_SHIP (the flag the
   * drop-ship chain binds — the supplier direct-ship PO + the G-76
   * ship-confirm COGS timing). */
  fulfillmentMode: "STANDARD" | "DROP_SHIP";
}

/** The order header + its lines (the promise point's read). */
export interface SalesOrderWithLines extends SalesOrderRow {
  lines: SalesOrderLineRow[];
}

/**
 * THE PROMISE POINT'S ATP ANSWER (POST sales-orders/:id/lines/:lineId/atp
 * — the joint review round): the verdict, the THREE-VALUED protection
 * standing RELATIVE TO THE REMAINING qty, the protected/unprotected
 * QUANTITIES, and the BILINGUAL advisory note. The unreserved portion
 * is ADVISORY ONLY and a BACKORDER STAYS LEGAL (no ATP gate exists at
 * issue — the note says so; nothing here blocks anything).
 */
export interface SalesOrderLineAtpResult {
  line: SalesOrderLineRow;
  verdict: "OK" | "SHORT";
  availableNow: string;
  suggestedDate: string | null;
  protection: "UNPROTECTED" | "PARTIALLY_PROTECTED" | "FULLY_PROTECTED";
  remainingQty: string;
  reservedForLineQty: string;
  protectedQty: string;
  unprotectedQty: string;
  advisoryNote: { en: string; ar: string };
}

/** Delivery notes (DRAFT → POSTED; G-03 COGS without AR). */
export interface DeliveryNoteRow {
  id: string;
  branchId: string;
  customerId: string;
  salesRepId: string | null;
  orderId: string | null;
  warehouseId: string;
  deliveryNo: string | null;
  deliveryDate: string;
  currencyCode: string;
  status: string;
  totalNet: string;
  totalTax: string;
  totalGross: string;
  cogsValue: string;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  postedJournalId: string | null;
  convertedInvoiceId: string | null;
  // PHASE-060 (W-183 — T-10, 0204, D-11): the scheduling metadata (logistics only, never journal axes).
  scheduledDate: string | null;
  windowFrom: string | null;
  windowTo: string | null;
}

/**
 * Sales invoices (CASH/CREDIT; G-01/G-02). `creditCheck` is the BR-001
 * decision recorded on the document at approval (ALLOW/WARN/BLOCK + math).
 */
export interface SalesInvoiceRow {
  id: string;
  branchId: string;
  customerId: string;
  salesRepId: string | null;
  kind: string;
  invoiceNo: string | null;
  invoiceDate: string;
  dueDate: string;
  currencyCode: string;
  exchangeRate: string | null;
  orderId: string | null;
  deliveryId: string | null;
  warehouseId: string | null;
  cashAccountId: string | null;
  status: string;
  totalNet: string;
  totalTax: string;
  totalGross: string;
  cogsValue: string;
  taxSummary: Record<string, unknown> | null;
  creditCheck: { decision?: string; math?: string } | null;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  approvedBy: string | null;
  postedJournalId: string | null;
  postedCogsJournalId: string | null;
}

/** Credit notes (BR-004 returns/corrections; G-04 + W-3 re-entry). */
export interface CreditNoteRow {
  id: string;
  branchId: string;
  customerId: string;
  salesRepId: string | null;
  invoiceId: string;
  noteNo: string | null;
  noteDate: string;
  currencyCode: string;
  exchangeRate: string | null;
  status: string;
  totalNet: string;
  totalTax: string;
  totalGross: string;
  reentryValue: string;
  taxSummary: Record<string, unknown> | null;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  postedJournalId: string | null;
}

/** AR aging row (RC-10 deterministic as-of; bucketed per customer). */
export interface ArAgingRow {
  customerId: string;
  customerCode: string;
  customerName: string;
  customerNameAr: string | null;
  currencyCode: string;
  notDue: string;
  b1_30: string;
  b31_60: string;
  b61_90: string;
  b90Plus: string;
  total: string;
  baseTotal: string;
  itemCount: number;
}

/** AR statement entry (running balance over the AR subledger). */
export interface ArStatementEntry {
  entryDate: string;
  docRef: string | null;
  sourceType: string;
  memo: string | null;
  currencyCode: string;
  debit: string;
  credit: string;
  balance: string;
  baseBalance: string;
  outstanding: string;
}

/** Customer statement (BR-028) with the INV-009 subledger tie footer. */
export interface ArStatement {
  customerId: string;
  customerCode: string;
  customerName: string;
  customerNameAr: string | null;
  asOf: string;
  currencyCode: string;
  openingBalance: string;
  entries: readonly ArStatementEntry[];
  closingBalance: string;
  closingBalanceBase: string;
  aging: {
    not_due: string;
    "1_30": string;
    "31_60": string;
    "61_90": string;
    "90_plus": string;
  };
  subledgerTie: { ok: boolean; statementBalance: string; subledgerBalance: string };
}

/** Open AR item (the receipts allocation surface; INV-016). */
export interface ArOpenItemRow {
  id: string;
  partnerId: string;
  entryDate: string;
  direction: "DEBIT" | "CREDIT";
  amount: string;
  baseAmount: string;
  currencyCode: string;
  exchangeRate: string;
  sourceType: string;
  sourceId: string | null;
  memo: string | null;
  settledAmount: string;
  outstanding: string;
  dueDate: string | null;
}

/** POST /sales/jobs/invoice-overdue/run-scan → data (§2.9 job result). */
export interface OverdueScanResult {
  overdue: number;
  alerted: number;
  recipient: string | null;
}

// ---------------------------------------------------------------------------
// PHASE-013 reporting wire types (GET/POST /reporting/** — the report
// workspace surface; mirrors the module's contract.ts shapes).

/** Registry snapshot row (GET /reporting/reports → data; §2 navigation). */
export interface ReportRegistryItem {
  id: string;
  title: { ar: string; en: string };
  category: string;
  requiredPermission: string;
  version: number;
  executionClass: "inline" | "job";
  exportFormats: string[];
  semantics: "as-of" | "current";
}

/** Bilingual label pair as carried inside result envelopes. */
export interface ReportBilingual {
  ar: string;
  en: string;
}

/** Result column (REPORT_CONTRACT §2). */
export interface ReportResultColumn {
  id: string;
  label: ReportBilingual;
  type: "text" | "money" | "qty" | "date" | "status" | "link";
  numeric?: boolean;
}

/** Result group (section header between rows). */
export interface ReportResultGroup {
  key: string;
  label: ReportBilingual;
}

/** Drill-down hop generated per row (route is locale-substituted). */
export interface ReportDrillLink {
  label: ReportBilingual;
  route: string;
}

/** Result row (values keyed by column id). */
export interface ReportResultRow {
  key: string;
  values: Record<string, string | number | null>;
  groupKey?: string;
  drillLinks?: readonly ReportDrillLink[];
}

/** Totals row (kind 'check' = the locked balance-check glyph). */
export interface ReportResultTotal {
  id: string;
  label: ReportBilingual;
  amount: string;
  kind: "sum" | "check";
}

/** Executable reconciliation assertion result (§1). */
export interface ReportAssertion {
  id: string;
  status: "PASS" | "FAIL";
  detail?: ReportBilingual;
  compared?: { left: string; right: string };
}

/** The stored result envelope (GET /reporting/report-runs/:id/result → data). */
export interface ReportResultEnvelope {
  reportId: string;
  contractVersion: number;
  runId: string;
  paramsEcho: Record<string, unknown>;
  columns: readonly ReportResultColumn[];
  groups: readonly ReportResultGroup[];
  rows: readonly ReportResultRow[];
  totals: readonly ReportResultTotal[];
  assertions: readonly ReportAssertion[];
  freshness: {
    computedAt: string;
    asOf?: string | null;
    cacheState: "fresh" | "stale" | "recomputed";
  };
  formatting: {
    baseCurrency: string;
    numerals: "western";
    locale: "ar" | "en";
  };
  notes?: readonly ReportBilingual[];
}

/** POST /reporting/report-runs → data (inline envelope or a queued job). */
export interface ReportRunOutcome {
  runId: string;
  /** Present for completed inline runs (and cached job results). */
  result?: ReportResultEnvelope;
  /** Present when the run was enqueued (job path) — the client polls. */
  queued?: boolean;
  status: "SUCCEEDED" | "QUEUED" | "FAILED";
}

/** Run history row (GET /reporting/report-runs?limit → data). */
export interface ReportRunSummary {
  runId: string;
  reportKey: string;
  status: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED";
  stage: string | null;
  assertionStatus: "PASS" | "FAIL" | null;
  executionClass: "inline" | "job";
  durationMs: number | null;
  createdAt: string;
}

/** Run status row (GET /reporting/report-runs/:id → data; polling). */
export interface ReportRunStatus {
  runId: string;
  reportKey: string;
  status: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED";
  stage: string | null;
  assertionStatus: "PASS" | "FAIL" | null;
  errorCode: string | null;
  durationMs: number | null;
}

/** POST /reporting/report-runs/:id/exports → data (signed download URL). */
export interface ReportExportResult {
  url: string;
  expiresInSeconds: number;
  sha256: string;
  bytes: number;
}

/** GET /reporting/print-preview/:id → data (null when no stored result). */
export interface ReportPrintPreview {
  html: string;
  footerTemplate: string;
}

// ---------------------------------------------------------------------------
// T19-WEB (PHASE-014): subscription, billing, usage, notifications, checkout
// ---------------------------------------------------------------------------

/** Bilingual pair as carried by the PHASE-014 billing payloads. */
export interface BillingBilingual {
  ar: string;
  en: string;
}

/** GET /public/plans rows (pricing page data; PLACEHOLDER prices ⚠ OQ-002). */
export interface PublicPlanRow {
  key: string;
  name: string;
  nameAr: string;
  positioning: BillingBilingual | null;
  priceAmount: string;
  annualPriceAmount: string;
  currencyCode: string;
  billingPeriod: string;
  highlight: boolean;
  sortOrder: number;
  placeholderPrice: boolean;
  limits: Record<string, unknown>;
  featureKeys: string[];
}

/** Subscription wire row (tenancy plane; lifecycle columns). */
export interface BillingSubscriptionRow {
  id: string;
  tenantId: string;
  planId: string;
  status: string;
  periodStart: string;
  periodEnd: string;
  provider: string | null;
  providerRef: string | null;
  providerCheckoutRef: string | null;
  providerSubscriptionRef: string | null;
  providerCustomerRef: string | null;
  trialEndsAt: string | null;
  graceEndsAt: string | null;
  dunningStep: number;
  cancelAtPeriodEnd: boolean;
  pendingPlanId: string | null;
  journeyCompletedAt: string | null;
}

/** The plan summary carried by GET /tenancy/subscriptions. */
export interface BillingPlanSummary {
  key: string;
  name: string;
  nameAr: string;
  priceAmount: string;
  annualPriceAmount: string;
  currencyCode: string;
  positioning: BillingBilingual | null;
}

/** Subscription invoice row (billing history; both payment paths, A-009). */
export interface SubscriptionInvoiceRow {
  id: string;
  tenantId: string;
  subscriptionId: string;
  number: string;
  planKey: string;
  periodStart: string;
  periodEnd: string;
  amount: string;
  currencyCode: string;
  status: "OPEN" | "PAID" | "VOID" | "UNCOLLECTIBLE";
  source: "checkout" | "manual" | "trial_credit";
  providerRef: string | null;
  dueDate: string;
  paidAt: string | null;
  paidVia: "provider_webhook" | "manual_recorded" | "reward_credit" | null;
  paidReference: string | null;
  recordedBy: string | null;
  reason: string | null;
  placeholderPrice: boolean;
}

/** Append-only billing event row. */
export interface BillingEventRow {
  id: string;
  tenantId: string;
  type: string;
  payload: Record<string, unknown>;
  idempotencyKey: string | null;
  actorId: string | null;
  viaPlatformAdmin: boolean;
  createdAt: string;
}

/** GET /tenancy/subscriptions → data (owner billing home payload). */
export interface BillingHistoryData {
  subscription: BillingSubscriptionRow | null;
  plan: BillingPlanSummary | null;
  invoices: readonly SubscriptionInvoiceRow[];
  events: readonly BillingEventRow[];
  trialDaysPlaceholder: number;
}

/** POST /tenancy/subscriptions/change-plan → data. */
export interface ChangePlanOutcome {
  action: "checkout_created" | "downgrade_scheduled";
  planKey: string;
  checkoutUrl?: string;
  invoiceNumber?: string;
  message: BillingBilingual;
}

/**
 * PHASE-065 (W-280 — T-13, D-20): GET /tenancy/subscriptions/change-plan/
 * preview → data — the change-plan PRE-CONFIRM read (a PURE read: the
 * direction verdict + the PLACEHOLDER ⚠ OQ-002 proration over the current
 * period + the same §8 downgrade blockers the confirm POST enforces).
 */
export interface ChangePlanPreviewData {
  direction: "upgrade" | "downgrade" | "trial_step" | "same";
  currentPlanKey: string;
  targetPlanKey: string;
  targetPriceAmount: string;
  currencyCode: string;
  prorationPreview: {
    amount: string;
    remainingDays: number;
    periodDays: number;
    placeholder: true;
  };
  blockers: readonly DowngradeBlocker[];
  periodMonths: number;
  placeholderPrice: true;
}

/** POST /tenancy/subscriptions/checkout/:ref/complete → data. */
export interface CompleteCheckoutOutcome {
  processed: "payment.succeeded" | "payment.failed" | "duplicate" | "no-op";
  subscriptionStatus?: string;
  invoiceStatus?: string;
}

/** One usage counter view (GET /tenancy/usage → counters[]). */
export interface UsageCounterView {
  key: string;
  label: BillingBilingual;
  usage: number;
  limit: number | "unlimited";
  period: string | null;
  warn80: boolean;
  warn100: boolean;
  note: BillingBilingual | null;
}

/** GET /tenancy/usage → data (owner usage snapshot + warning re-evaluation). */
export interface UsageSnapshotData {
  plan: {
    key: string;
    name: string;
    nameAr: string;
    positioning: BillingBilingual | null;
    priceAmount: string;
    annualPriceAmount: string;
    currencyCode: string;
    placeholderPrice: boolean;
  } | null;
  subscription: {
    id: string;
    status: string;
    periodStart: string;
    periodEnd: string;
    trialEndsAt: string | null;
    graceEndsAt: string | null;
    pendingPlanKey: string | null;
    readOnly: boolean;
  } | null;
  counters: readonly UsageCounterView[];
  warningsEvaluated: number;
}

/** POST /tenancy/settings/platform.onboarding.journey_state value shape. */
export interface JourneyStateValue {
  step:
    | "registered"
    | "activity_picked"
    | "workspace_provisioned"
    | "opening_balances_done"
    | "first_item_created"
    | "first_customer_created"
    | "first_invoice_posted"
    | "first_invoice_printed"
    | "completed"
    | "skipped";
  completed_at: string | null;
}

/** In-app notification row (self plane; content is row-bilingual, no dictionary). */
export interface NotificationRow {
  id: string;
  /** Null = the tenant broadcast row (the inbox list's own union). */
  userId: string | null;
  /** The notifications table's own 26-member family (the 0226 union —
   * the four billing-critical members were the PHASE-014 subset; the
   * realtime plane delivers every category's rows). */
  category: string;
  severity: "info" | "warning" | "critical";
  title: BillingBilingual;
  body: BillingBilingual;
  actionLabel: BillingBilingual | null;
  actionUrl: string | null;
  readAt: string | null;
  createdAt: string;
}

/** Per-category channel preference row (absent rows = both channels ON). */
export interface NotificationPrefRow {
  category: "limits" | "subscription" | "reconciliation" | "invoice_overdue";
  inApp: boolean;
  email: boolean;
}

/** GET /notifications/unread-count → data. */
export interface UnreadCountData {
  count: number;
}

/** GET /platform/subscriptions?tenantId=… → data (admin billing panel). */
export interface PlatformBillingHistory {
  subscription: BillingSubscriptionRow | null;
  plan: BillingPlanSummary | null;
  invoices: readonly SubscriptionInvoiceRow[];
  events: readonly BillingEventRow[];
}

/** POST /platform/subscriptions/:id/manual-payment → data. */
export interface ManualPaymentOutcome {
  invoiceNumber: string;
  subscriptionStatus: string;
}

/** POST /platform/subscriptions/:id/suspend → data (billing-driven). */
export interface BillingSuspendOutcome {
  tenantId: string;
  killedSessions: number;
}

/** POST /platform/subscriptions/:id/restore → data. */
export interface BillingRestoreOutcome {
  tenantId: string;
}

/** POST /platform/subscriptions/run-daily-pass → data (outcome counts). */
export interface DailyPassOutcome {
  trialsExpired: number;
  suspensions: number;
  downgradesApplied: number;
  downgradesBlocked: number;
  overdueInvoices: number;
  documentsReconciled: number;
}

/** Downgrade blocker detail (422 tenancy/downgrade-blocked → details.blockers). */
export interface DowngradeBlocker {
  limit: string;
  usage: number;
  limitValue: number;
}

// ---------------------------------------------------------------------------
// PHASE-015 T11 (3-a) — industry templates + effective configuration wire
// types. Every shape mirrors the configuration controller verbatim
// (apps/api/src/modules/configuration/presentation/configuration.controller.ts
// + application/{apply,switch,closure,resolve} payload types — verified
// against the live code, never assumed).
// ---------------------------------------------------------------------------

/** Bilingual label carried by every configuration payload ({ ar, en }). */
export interface ConfigLocalizedText {
  ar: string;
  en: string;
}

/** GET configuration/templates → one ACTIVE registry row. */
export interface IndustryTemplateRow {
  key: string;
  name: string;
  nameAr: string;
  version: string;
  status: string;
  description: string | null;
  descriptionAr: string | null;
}

/** GET configuration/templates/activity-map → one catalog activity. */
export interface ActivityCatalogRow {
  activity: string;
  label: ConfigLocalizedText;
  keywords: readonly string[];
  templateKey: string;
}

/** GET configuration/templates/activity-map → the catalog + the ?activity= resolution. */
export interface ActivityMapData {
  activities: readonly ActivityCatalogRow[];
  resolution: {
    activity: string;
    templateKey: string;
    confidence: "exact" | "suggested";
  } | null;
}

/** One capability's classification vs the caller's entitlements (README §4). */
export interface PrerequisiteCapabilityState {
  capabilityId: string;
  level: "REQUIRED" | "OPTIONAL";
  featureKeys: readonly string[];
  status: "included" | "phase_gated" | "hidden" | "blocked";
  /** For phase_gated: the phase the capability ships with (e.g. PHASE-016). */
  phase?: string;
  /** For blocked/hidden: the keys missing from the entitlements. */
  missingKeys?: readonly string[];
}

/** The §4 prerequisite check (detail preview + apply/switch payloads carry it). */
export interface PrerequisiteCheckView {
  status: "ok" | "blocked";
  missingChain: readonly string[];
  guidance: ConfigLocalizedText | null;
  capabilities: readonly PrerequisiteCapabilityState[];
  closureViolations: readonly { featureKey: string; missing: readonly string[] }[];
  requiresAcknowledgement: boolean;
}

/** GET configuration/templates/:key → manifest + capability preview + appliedHere. */
export interface IndustryTemplateDetail {
  key: string;
  version: string;
  status: string;
  manifest: IndustryTemplateManifest;
  appliedHere: {
    appliedVersion: string;
    appliedManifestHash: string;
    isPrimary: boolean;
  } | null;
  capabilityPreview: PrerequisiteCheckView;
}

/** POST configuration/templates/:key/apply → data. */
export interface TemplateApplyOutcome {
  applied: boolean;
  reason?: "already-applied";
  templateKey: string;
  version: string;
  manifestHash: string;
  addedSeries: readonly { docType: string; format: string }[];
  prerequisiteCheck: PrerequisiteCheckView;
}

// -- the R9 what-will-change diff (POST …/:key/preview, mode switch|extend) --

export interface CapabilityDiffEntry {
  capabilityId: string;
  featureKeys: readonly string[];
  phase?: string;
}

export interface RenamedLabelEntry {
  termKey: string;
  from: ConfigLocalizedText | null;
  to: ConfigLocalizedText | null;
}

export interface NumberingSeriesEntry {
  docType: string;
  prefix: string;
  format: string;
  perBranch: boolean;
  reserveOnApproval: boolean;
}

export interface InventoryDefaultChange {
  key: string;
  from: string | number | boolean;
  to: string | number | boolean;
  /** R3: defaults apply to NEWLY created items only — never a mutation. */
  note: "new-items-only";
}

export interface WorkflowPolicyChange {
  key: string;
  from: string | number | boolean | null;
  to: string | number | boolean;
  /** True when both templates set the key with different values (§7 conflict). */
  conflict: boolean;
}

export interface TemplateSwitchPreview {
  mode: "switch" | "extend";
  fromTemplate: { key: string; version: string } | null;
  toTemplate: { key: string; version: string; manifestHash: string };
  addedCapabilities: {
    included: readonly CapabilityDiffEntry[];
    phaseGated: readonly CapabilityDiffEntry[];
    optionalMissing: readonly CapabilityDiffEntry[];
  };
  archivedCapabilities: readonly CapabilityDiffEntry[];
  renamedLabels: readonly RenamedLabelEntry[];
  newNumberingSeries: readonly NumberingSeriesEntry[];
  keptNumberingSeries: readonly { docType: string; format: string }[];
  inventoryDefaultChanges: readonly InventoryDefaultChange[];
  workflowPolicyChanges: readonly WorkflowPolicyChange[];
  reportPinChanges: { added: readonly string[]; removed: readonly string[] };
  onboardingChecklistChanges: { added: readonly string[]; removed: readonly string[] };
  blocked: boolean;
  missingChain: readonly string[];
  acknowledgementRequired: boolean;
  acknowledgementPhases: readonly string[];
}

/** POST configuration/templates/:key/switch|extend → data. */
export interface TemplateSwitchResult {
  applied: boolean;
  reason?: "already-applied";
  diff: TemplateSwitchPreview;
}

/** POST configuration/templates/drift-check → data (offers, never auto-applied). */
export interface TemplateDriftResult {
  status: "no-template" | "current" | "upgrade-available" | "registry-behind";
  templateKey: string | null;
  appliedVersion: string | null;
  registryVersion: string | null;
  drift: "patch" | "minor" | "major" | null;
  notification: { recorded: boolean; dedupeKey: string } | null;
}

// -- GET configuration/effective-config (the ten-layer §5 object) -----------

export interface EffectiveConfigBranchDefaults {
  numbering_series: Record<string, string>;
  default_warehouse: string | null;
  cash_account: string | null;
}

export interface EffectiveConfigLayers {
  l1_template: { key: string; version: string; terminology_overrides: number } | null;
  l2_jurisdiction_pack: {
    country_code: string;
    pack_version: string;
    vat_status: string;
    tenant_registration: string;
  } | null;
  l3_plan: { key: string; limits: Record<string, unknown> } | null;
  l4_entitlements: {
    active: readonly string[];
    missing: readonly string[];
    sources: Record<string, string>;
  };
  l7_branch_defaults: Record<string, EffectiveConfigBranchDefaults>;
  l8_installed: Record<string, boolean>;
}

/** L9 derived navigation item (phase_gated markers, not hidden). */
export interface DerivedNavItem {
  id: string;
  label: ConfigLocalizedText;
  target: string;
  feature_key?: string;
  phase_gated?: string;
}

/** L9 derived navigation group (empty groups already dropped server-side). */
export interface DerivedNavGroup {
  id: string;
  label: ConfigLocalizedText;
  order: number;
  items: readonly DerivedNavItem[];
}

/** GET configuration/effective-config → data (§5: tenant-static + request overlay). */
export interface EffectiveConfig {
  config_version: number;
  resolved_hash: string;
  tenant: {
    id: string;
    industry_template: string | null;
    jurisdiction: string;
    base_currency: string;
  };
  layers: EffectiveConfigLayers;
  /** Merged policy map (L10 > L5 > L1 > platform default per value class). */
  policies: Record<string, string | number | boolean>;
  ui: {
    navigation: readonly string[];
    navigation_tree: readonly DerivedNavGroup[];
    emphasis: readonly string[];
    terminology: Record<string, ConfigLocalizedText>;
  };
  invariants_note: string;
  request_overlay: {
    user_id: string;
    role: string;
    branch_scope: readonly string[];
    actions: readonly string[];
  } | null;
}

// -- PHASE-016 POS payloads (T4/T10 web UI; hand-written per ADR-0003) --------

export type PosReceiptSize = "80mm" | "58mm";
export type PosOrderType = "DINE_IN" | "TAKEAWAY" | "DELIVERY" | "COUNTER";

/** GET/POST /pos/terminals rows (the registry; money-free). */
export interface PosTerminalRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  branchId: string;
  deviceId: string | null;
  cashAccountId: string;
  warehouseId: string | null;
  receiptSize: PosReceiptSize;
  status: "ACTIVE" | "INACTIVE";
  quickKeys: Record<string, unknown> | null;
  lastSeenAt: string | null;
  activatedAt: string | null;
  deactivatedAt: string | null;
  offlineSeq: number;
}

/** POST /pos/terminals/:id/devices → data. */
export interface PosDeviceEnrollResult {
  terminal: PosTerminalRow;
  deviceId: string;
}

/** One tender line of a POS sale (CASH split to till, CARD to receivable). */
export interface PosSaleTender {
  method: "CASH" | "CARD";
  amount: string;
  reference?: string | null;
}

/** POST /pos/sales → data (posting is automatic — BR-005 cash autopost). */
export interface PosSaleResult {
  invoice: SalesInvoiceRow;
  journalEntryId: string | null;
  terminal: PosTerminalRow;
}

/** POST /pos/scale/parse → data (PHASE-061 W-201 — T-10: the scanned
 * 13-digit weight barcode's priced line, or the typed NOT_SCALE
 * fallback the counter resolves through its standing SKU lookup). */
export type PosScaleParse = {
  kind: "NOT_SCALE";
} | {
  kind: "PRICED_LINE";
  itemId: string;
  name: string;
  nameAr: string | null;
  sku: string;
  itemCode: string;
  prefix: string;
  embedded: "WEIGHT" | "PRICE";
  /** Decimal strings (ADR-0009) — qty ≤ 6dp · money ≤ 4dp. */
  qty: string;
  unitPrice: string;
  lineTotal: string;
};

/** GET/POST/PUT /pos/hardware/profiles (PHASE-061 W-202 — T-11/T-12: the
 * per-station hardware register — the 0214 table's rows the panel
 * renders verbatim; the W-200 service's HardwareDeviceProfile projection
 * consumes the overrides). */
export interface PosHardwareProfileRow {
  id: string;
  terminalId: string;
  deviceKind: "PRINTER" | "DRAWER" | "DISPLAY" | "SCALE" | "LABEL";
  connection: "WEBUSB" | "WEBSERIAL" | "BRIDGE";
  vendorId: number | null;
  productId: number | null;
  serialPath: string | null;
  label: string;
  labelAr: string | null;
  overrides: Record<string, unknown>;
  isActive: boolean;
  lastTestedAt: string | null;
  lastTestResult: string | null;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

/** GET /pos/tokens rows (PHASE-061 W-202: the panel's api-token tab
 * consumes the W-199 register — the hash NEVER leaves the server). */
export interface PosApiTokenListRow {
  id: string;
  tokenNo: string;
  keyPrefix: string;
  name: string;
  nameAr: string | null;
  scopes: readonly string[];
  rateLimitPerMinute: number;
  expiresAt: string | null;
  lastUsedAt: string | null;
  status: "ACTIVE" | "REVOKED";
  revokedAt: string | null;
  rotatedTo: string | null;
  description: string | null;
  descriptionAr: string | null;
  createdAt: string;
}

/** POST /pos/tokens → data (the show-once raw reveal + the register row). */
export interface PosApiTokenIssueResult {
  rawToken: string;
  token: Omit<PosApiTokenListRow, "id"> & { id: string };
}

/** POST /pos/terminals/:id/shift/open → data. */
export interface PosShiftOpenResult {
  shift: ShiftRow;
  alreadyOpen: boolean;
}

/** A guest-check line (working jsonb document — no ledger effect until paid). */
export interface PosCheckLine {
  lineNo: number;
  itemId: string;
  name: string;
  nameAr: string | null;
  qty: string;
  unitPrice: string;
  note: string | null;
  sentToKitchen: boolean;
}

/** GET/POST /pos/checks rows (table-service guest checks). */
export interface PosCheckRow {
  id: string;
  branchId: string;
  checkNo: string;
  tableId: string | null;
  orderType: PosOrderType;
  guestCount: number;
  status: "OPEN" | "PAID" | "CANCELLED";
  lines: PosCheckLine[];
  openedBy: string | null;
  openedAt: string;
  closedAt: string | null;
  invoiceId: string | null;
  note: string | null;
}

/** POST /pos/checks/:id/split → data. */
export interface PosCheckSplitResult {
  source: PosCheckRow;
  target: PosCheckRow;
}

/** A floor-plan table with its OPEN check link (occupancy is derived). */
export interface PosFloorTable {
  id: string;
  branchId: string;
  zone: string;
  zoneAr: string | null;
  label: string;
  seats: number;
  status: "FREE" | "OCCUPIED" | "RESERVED" | "OUT_OF_SERVICE";
  sortKey: number;
  openCheckId: string | null;
  openCheckNo: string | null;
}

/** GET /pos/floor?branchId= → zones (tables grouped, ordered). */
export interface PosFloorZone {
  zone: string;
  zoneAr: string | null;
  tables: PosFloorTable[];
}

/** GET /pos/checks/:id/kitchen-tickets rows. */
export interface PosKitchenTicketRow {
  id: string;
  checkId: string;
  ticketNo: string;
  items: PosCheckLine[];
  status: "PRINTED" | "VOID";
  printedAt: string;
}

/** GET /pos/invoices/:id/receipt → data (screen + paper share the HTML). */
export interface PosReceiptRender {
  html: string;
  payload: Record<string, unknown>;
  template: "receipt-80" | "receipt-58";
}

/** GET /pos/z-report → data (the end-of-day close derivation). */
export interface PosZReport {
  zNumber: string;
  branchId: string;
  date: string;
  totals: {
    invoiceCount: number;
    totalNet: string;
    totalTax: string;
    totalGross: string;
  };
  byOrderType: readonly { orderType: string; count: number; net: string; tax: string; gross: string }[];
  byTender: readonly { method: string; amount: string }[];
  byTerminal: readonly { terminalId: string; count: number; gross: string }[];
  byHour: readonly { hour: string; count: number; gross: string }[];
  offlineReconciliation: readonly {
    invoiceNo: string | null;
    offlineReceiptNo: string | null;
    orderType: string;
    gross: string;
    createdAt: string;
  }[];
  shift: Record<string, unknown> | null;
}

/**
 * The LOCAL offline outbox entry (T10 state honesty): a sale captured while
 * offline keeps its `OFF-…` number and `PENDING_SYNC` state until the server
 * accepts it — the official number appears NOWHERE before that. Lives in
 * localStorage (`pos-outbox`), never on the wire as-is.
 */
export interface PosOutboxEntry {
  clientId: string;
  offlineReceiptNo: string;
  terminalId: string;
  terminalCode: string;
  createdAt: string;
  status: "PENDING_SYNC" | "SYNCED" | "REJECTED";
  /** True once the user chooses "keep" — auto-retry stops, record stays. */
  kept: boolean;
  localCancelReason?: string;
  /** Typed sync rejection (SYNC_PROTOCOL §11: PERIOD_LOCKED | PRICE_CHANGED | …). */
  rejection?: { reason: string; message: string };
  sale: {
    customerId: string | null;
    orderType: PosOrderType;
    checkId?: string | null;
    lines: readonly {
      itemId: string;
      description?: string | null;
      descriptionAr?: string | null;
      qty: string;
      unitPrice: string;
      discountAmount?: string | null;
      taxCodeId?: string | null;
      serialIds?: string[] | null;
    }[];
    tenders: readonly PosSaleTender[];
    /**
     * PHASE-061 (W-198 — T-06): the e-receipt checkout toggle captured with
     * the offline sale (NONE|EMAIL|WHATSAPP|BOTH, per-sale — the additive
     * field D-06; absent → the tenant's pos.e_receipt_default server-side).
     * TRANSACTIONAL dispatch through the 041 channel ports; a walk-in
     * (null customerId) honestly skips — the contact resolution has no
     * partner to read. Stored verbatim in localStorage with the payload.
     */
    eReceipt?: "NONE" | "EMAIL" | "WHATSAPP" | "BOTH" | null;
  };
}

// -- PHASE-017 T14 (9a-dist): distribution + commissions wire rows ------------------
//
// Hand-written mirrors of the distribution module's store rows (apps/api
// src/modules/distribution/infrastructure/distribution.store.ts + the sales
// commissions store) — same ADR-0003 no-schema-library policy as the rest of
// this file. Money/qty travel as canonical decimal strings.

/** Weekday codes on routes (day_pattern jsonb array). */
export type RouteDayCode = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";

/** GET /distribution/routes → rows. */
export interface RouteRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  salesRepId: string | null;
  salesRepCode: string | null;
  salesRepName: string | null;
  vanWarehouseId: string | null;
  vanWarehouseCode: string | null;
  dayPattern: string[];
  status: string;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** POST /distribution/routes/:id/customers → rows (the full-replace result). */
export interface RouteCustomerRow {
  id: string;
  routeId: string;
  customerId: string;
  customerCode: string | null;
  customerName: string | null;
  customerNameAr: string | null;
  visitOrder: number;
  isPinned: boolean;
}

/** POST /distribution/routes/:id/plan-visits → data (planned + the day's visits). */
export interface RoutePlanVisitsResult {
  date: string;
  planned: number;
  skipped: number;
  visits: RouteVisitRow[];
}

/** GET /distribution/visits → rows (the visit board). */
export interface RouteVisitRow {
  id: string;
  routeId: string;
  routeCode: string | null;
  customerId: string;
  customerCode: string | null;
  customerName: string | null;
  customerNameAr: string | null;
  plannedDate: string;
  status: string;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  salesInvoiceId: string | null;
  creditNoteId: string | null;
  receiptId: string | null;
  salesRepId: string | null;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /distribution/vans → rows (the VAN slice of warehouses). */
export interface VanRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  type: string;
  branchId: string;
  branchCode: string | null;
  branchName: string | null;
  salesRepId: string | null;
  salesRepCode: string | null;
  salesRepName: string | null;
  isActive: boolean;
  note: string | null;
}

/** GET /distribution/van-stock → rows (the per-van mirror of stock_moves). */
export interface VanStockRow {
  id: string;
  warehouseId: string;
  warehouseCode: string;
  itemId: string;
  sku: string;
  itemName: string;
  itemNameAr: string | null;
  batchId: string | null;
  qty: string;
  value: string;
  refreshedAt: string;
}

/** GET /distribution/settlements → rows (decorated server-side with
 * approvalRequired — a beyond-tolerance COUNTED variance needs the hop). */
export interface RepSettlementRow {
  id: string;
  settlementNo: string | null;
  salesRepId: string;
  salesRepCode: string | null;
  salesRepName: string | null;
  vanWarehouseId: string | null;
  vanWarehouseCode: string | null;
  shiftId: string | null;
  shiftNo: string | null;
  settlementDate: string;
  status: string;
  openingCash: string;
  cashSales: string;
  collections: string;
  cashRefunds: string;
  repExpenses: string;
  expectedCash: string;
  countedCash: string | null;
  variance: string | null;
  varianceDirection: string | null;
  varianceReason: string | null;
  varianceJournalId: string | null;
  depositAccountId: string | null;
  depositAmount: string | null;
  depositJournalId: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  postedBy: string | null;
  postedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  approvalRequired: boolean;
}

/** GET /distribution/settlements/:id → row + its component lines. */
export interface RepSettlementWithLines extends RepSettlementRow {
  lines: RepSettlementLineRow[];
}

/** One expected-cash component line (signed; Σ = expected cash). */
export interface RepSettlementLineRow {
  id: string;
  settlementId: string;
  lineNo: number;
  component: string;
  amount: string;
  sourceType: string | null;
  sourceId: string | null;
  description: string | null;
  descriptionAr: string | null;
}

/** GET /distribution/tiers → rows (BR-003 tier price lists). */
export interface CustomerTierRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  priceListId: string | null;
  priceListName: string | null;
  discountCapPct: string | null;
  visitFrequencyDays: number | null;
  status: string;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /distribution/free-goods-rules → rows (BR-008 buy-X-get-Y FOC). */
export interface FreeGoodsRuleRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  ruleType: string;
  buyItemId: string;
  buyItemSku: string | null;
  buyQty: string;
  getItemId: string;
  getItemSku: string | null;
  getQty: string;
  perMultiple: boolean;
  maxFreePerOrder: string | null;
  tierId: string | null;
  tierCode: string | null;
  reasonCode: string;
  validFrom: string | null;
  validTo: string | null;
  status: string;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /sales/commission-runs → rows. */
export interface CommissionRunRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  periodFrom: string;
  periodTo: string;
  basis: "INVOICED" | "COLLECTED";
  status: "DRAFT" | "POSTED" | "CANCELLED";
  totalBase: string;
  totalCommission: string;
  journalEntryId: string | null;
  computedAt: string | null;
  postedAt: string | null;
  postedBy: string | null;
  note: string | null;
  noteAr: string | null;
}

/** GET /sales/commission-runs/:id → row + lines. */
export interface CommissionRunWithLines extends CommissionRunRow {
  lines: CommissionRunLineRow[];
}

/** One commission run line joined with its rep. */
export interface CommissionRunLineRow {
  id: string;
  runId: string;
  salesRepId: string;
  repCode: string;
  repName: string;
  baseAmount: string;
  rateApplied: string;
  commissionAmount: string;
  detail: Record<string, unknown> | null;
  payoutStatus: "ACCRUED" | "PAID";
  paymentId: string | null;
}

/** GET /sales/reps/:id/commission-rule → row (the per-rep rule editor's model). */
export interface RepCommissionRuleRow {
  repId: string;
  code: string;
  name: string;
  status: string;
  method: "NONE" | "PERCENTAGE";
  rate: string;
  basis: "INVOICED" | "COLLECTED";
  tiers: { upTo: string | null; rate: string }[] | null;
}

// -- PHASE-017 T6 (9-a): automotive rows ---------------------------------------

/**
 * GET/POST /sales/job-cards rows (PHASE-017 T3). Money/qty/hours travel as
 * canonical decimal STRINGS (ADR-0009); partsIssueMode is `reserve` |
 * `issue_immediate` (service-level union rendered as string on the wire).
 */
export interface JobCardRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  branchId: string;
  cardNo: string | null;
  customerId: string;
  vehicleId: string | null;
  status: string;
  partsIssueMode: string;
  warehouseId: string;
  complaints: string | null;
  complaintsAr: string | null;
  diagnosis: string | null;
  diagnosisAr: string | null;
  odometerKm: string | null;
  checkedInAt: string | null;
  approvedAt: string | null;
  completedAt: string | null;
  invoicedAt: string | null;
  cancelledAt: string | null;
  quotationId: string | null;
  invoiceId: string | null;
  creditNoteId: string | null;
  laborHoursTotal: string;
  note: string | null;
  noteAr: string | null;
}

/**
 * A job-card line (PHASE-017 T3): PARTS lines reference STOCK items (qty =
 * parts count, unitPrice = per-unit), LABOR lines reference SERVICE items
 * (estimatedHours = billed quantity, unitPrice = per-hour rate).
 */
export interface JobCardLineRow {
  id: string;
  jobCardId: string;
  lineNo: number;
  lineType: string;
  itemId: string;
  description: string | null;
  descriptionAr: string | null;
  qty: string;
  unitPrice: string;
  estimatedHours: string | null;
  loggedHours: string;
  discountAmount: string;
  taxCodeId: string | null;
  status: string;
  reservationId: string | null;
  issueUnitCost: string | null;
  issueValue: string | null;
  issueJournalId: string | null;
  invoiceLineId: string | null;
  note: string | null;
  createdBy: string | null;
}

/** GET /sales/job-cards/:id → the card with its lines (findWithLines). */
export type JobCardWithLines = JobCardRow & { lines: readonly JobCardLineRow[] };

/** GET/POST /partners/vehicles rows (PHASE-017 T5; the per-partner registry). */
export interface VehicleRow {
  id: string;
  tenantId: string;
  createdBy: string | null;
  partnerId: string;
  make: string;
  model: string;
  modelYear: number | null;
  chassisNo: string | null;
  plateNo: string | null;
  color: string | null;
  engineNo: string | null;
  odometerKm: string | null;
  odometerAt: string | null;
  status: string;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/**
 * GET /partners/vehicles/:id/service-history entries: the per-vehicle
 * timeline (job cards by check-in date, invoices, warranty credit notes),
 * newest first; job cards carry no document total (null).
 */
export interface VehicleHistoryEntry {
  kind: "JOB_CARD" | "INVOICE" | "CREDIT_NOTE";
  id: string;
  docNo: string | null;
  /** ISO calendar date (YYYY-MM-DD). */
  date: string;
  status: string;
  /** Decimal string; job cards carry no document total (null). */
  total: string | null;
}

// -- PHASE-018 (T41): manufacturing wire rows -------------------------------------
// (BOMs, production orders, QC inspections, genealogy — mirrors the
// manufacturing store/service types exactly; ADR-0009 decimal strings:
// quantities numeric(19,6), money numeric(19,4), percentages numeric(7,4).)

/** GET /manufacturing/boms → rows (bills_of_materials; one row per version). */
export interface BomRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  itemId: string;
  versionNo: number;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED" | string;
  outputUomId: string;
  yieldPct: string;
  effectiveFrom: string | null;
  note: string | null;
  noteAr: string | null;
  activatedAt: string | null;
  archivedAt: string | null;
}

/** A BOM component line (uomId = the component item's base uom). */
export interface BomLineRow {
  id: string;
  bomId: string;
  lineNo: number;
  componentItemId: string;
  uomId: string;
  qtyPerOutput: string;
  scrapPct: string;
  note: string | null;
  noteAr: string | null;
}

/** GET /manufacturing/boms/:id → the version with its lines (findWithLines). */
export type BomWithLines = BomRow & { lines: readonly BomLineRow[] };

/** One item requirement at one explosion level (bom-service explode). */
export interface ExplosionLevelItem {
  itemId: string;
  sku: string;
  name: string;
  nameAr: string | null;
  /** The gross requirement at this level — canonical 6dp string. */
  qty: string;
  scrapPct: string;
  /** The yield of the BOM version that produced this line (4dp). */
  yieldPct: string;
  /** The semi-finished parent whose BOM produced this line; null on level 1. */
  viaSemiFinished: string | null;
}

/** GET /manufacturing/boms/explosion?itemId=&qty=&bomId= → the multi-level explosion. */
export interface ExplosionResult {
  item: { id: string; sku: string; name: string; nameAr: string | null };
  /** The requested output quantity — canonical 6dp string. */
  outputQty: string;
  levels: { level: number; items: readonly ExplosionLevelItem[] }[];
  /** Per-item sum across levels, itemId-ascending. */
  totals: { itemId: string; sku: string; qty: string }[];
}

/** GET /manufacturing/production-orders → rows (production_orders). */
export interface ProductionOrderRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  branchId: string;
  /** NULL until release reserves + binds the PRD number (INV-021). */
  orderNo: string | null;
  status: "DRAFT" | "RELEASED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED" | string;
  /** The BOM version bound at release (input bomId ?? the item's ACTIVE). */
  bomId: string | null;
  itemId: string;
  uomId: string;
  plannedQty: string;
  plannedDate: string | null;
  actualQty: string;
  materialsWarehouseId: string;
  fgWarehouseId: string;
  laborRate: string;
  overheadRate: string;
  costCenterId: string | null;
  yieldSnapshot: string | null;
  fgBatchId: string | null;
  fgJournalId: string | null;
  fgValue: string;
  wipCreditValue: string;
  laborValue: string;
  overheadValue: string;
  /** PHASE-042: the routing version bound at release (null = flat-rate mode). */
  routingId: string | null;
  /** PHASE-042: the next non-terminal operation sequence (null before release). */
  currentOperation: number | null;
  note: string | null;
  noteAr: string | null;
  cancelReason: string | null;
  releasedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
}

/** A release-frozen level-1 plan line (production_order_lines). */
export interface ProductionOrderLineRow {
  id: string;
  orderId: string;
  lineNo: number;
  componentItemId: string;
  uomId: string;
  plannedQty: string;
  scrapPct: string;
  actualQty: string;
  overPlan: boolean;
  note: string | null;
  noteAr: string | null;
}

/** One consumed slice (production_consumptions; batch-granular). */
export interface ProductionConsumptionRow {
  id: string;
  orderId: string;
  itemId: string;
  batchId: string | null;
  qty: string;
  unitCost: string;
  value: string;
  journalId: string | null;
  consumedAt: string;
  note: string | null;
  noteAr: string | null;
}

/** One pre-completion WIP scrap (production_scraps; reason-coded). */
export interface ProductionScrapRow {
  id: string;
  orderId: string;
  reasonCode: string;
  qty: string;
  value: string;
  journalId: string | null;
  scrappedAt: string;
  note: string | null;
  noteAr: string | null;
}

/** The completion summary (the order's fg fields + batch provenance). */
export interface OrderCompletionSummary {
  journalEntryId: string | null;
  batchId: string | null;
  batchNo: string | null;
  expiry: string | null;
  fgValue: string;
  wipCredit: string;
  labor: string;
  overhead: string;
}

/** GET /manufacturing/production-orders/:id → the full order workspace. */
export interface ProductionOrderDetail {
  order: ProductionOrderRow;
  lines: readonly ProductionOrderLineRow[];
  consumptions: readonly ProductionConsumptionRow[];
  scraps: readonly ProductionScrapRow[];
  completion: OrderCompletionSummary;
}

/** POST /manufacturing/production-orders/:id/consume result (one journal per call). */
export interface ConsumeResult {
  order: ProductionOrderRow;
  journalEntryId: string;
  consumptions: readonly ProductionConsumptionRow[];
}

// -- PHASE-042 (T-10…T-13): routing, work centers & costing -----------------------

/** GET /manufacturing/work-centers → rows (work_centers). */
export interface WorkCenterRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  code: string;
  name: string;
  nameAr: string | null;
  description: string | null;
  /** Hours per shift — numeric(7,2) as a canonical string. */
  capacityPerShift: string;
  shiftsPerDay: number;
  /** Base-currency cost per hour — numeric(19,6) strings. */
  fixedCostRate: string;
  varCostRate: string;
  status: "ACTIVE" | "INACTIVE" | string;
  costCenterId: string | null;
  createdBy: string | null;
}

/** GET /manufacturing/routings → version headers (routings). */
export interface RoutingRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  itemId: string;
  versionNo: number;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED" | string;
  outputUomId: string;
  note: string | null;
  noteAr: string | null;
  activatedAt: string | null;
  archivedAt: string | null;
}

/** One routing operation (routing_operations). */
export interface RoutingOperationRow {
  id: string;
  routingId: string;
  sequence: number;
  workCenterId: string;
  /** Hours per batch / per unit — numeric(19,6) strings. */
  setupTime: string;
  runTime: string;
  /** NULL = inherit the work center's rates. */
  fixedCostRate: string | null;
  varCostRate: string | null;
  description: string | null;
  descriptionAr: string | null;
  inspectionHook: boolean;
}

/** GET /manufacturing/routings/:id → the version with its operations. */
export interface RoutingDetail extends RoutingRow {
  operations: readonly RoutingOperationRow[];
}

/** One release-frozen order operation (production_order_operations). */
export interface ProductionOrderOperationRow {
  id: string;
  orderId: string;
  routingId: string;
  sequence: number;
  workCenterId: string;
  status: "PENDING" | "SETUP" | "RUNNING" | "PAUSED" | "COMPLETED" | "SKIPPED" | string;
  /** Times/rates/variances — canonical decimal strings. */
  stdSetupTime: string;
  stdRunTime: string;
  stdFixedRate: string;
  stdVarRate: string;
  actualSetupTime: string;
  actualRunTime: string;
  setupVariance: string;
  usageVariance: string;
  rateVariance: string;
  operatorUserId: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  scrapQty: string;
  scrapReasonCode: string | null;
  skipReason: string | null;
  skipApprovedBy: string | null;
  journalId: string | null;
}

/** GET /manufacturing/production-orders/:id/operations (the terminal read). */
export interface OrderOperationsResult {
  order: ProductionOrderRow;
  operations: readonly ProductionOrderOperationRow[];
}

/** POST /manufacturing/shopfloor/scan result (the op row + the action taken). */
export interface ScanResult {
  operation: ProductionOrderOperationRow;
  journalEntryId: string | null;
  action: string;
}

/** One downtime record (downtime_records). */
export interface DowntimeRecordRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  workCenterId: string;
  orderId: string | null;
  operationSequence: number | null;
  reasonCode: string;
  startedAt: string;
  endedAt: string | null;
  durationMinutes: number;
  /** NULL while record-only (the default posting-off policy). */
  costAmount: string | null;
  journalId: string | null;
  note: string | null;
}

/** One rework order (rework_orders — the RW- lifecycle). */
export interface ReworkOrderRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  reworkNo: string | null;
  parentOrderId: string;
  itemId: string;
  batchId: string | null;
  defectRef: string;
  qty: string;
  uomId: string;
  routingId: string | null;
  status: "DRAFT" | "RELEASED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED" | string;
  stdSetupTime: string;
  stdRunTime: string;
  stdFixedRate: string;
  stdVarRate: string;
  actualSetupTime: string;
  actualRunTime: string;
  laborValue: string;
  overheadValue: string;
  reworkValue: string;
  journalId: string | null;
  defectReasonCode: string | null;
  note: string | null;
  noteAr: string | null;
  releasedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
}

/** One item standard-cost version (item_standard_costs). */
export interface ItemStandardCostRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  itemId: string;
  versionNo: number;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED" | string;
  materialCost: string;
  laborCost: string;
  overheadCost: string;
  totalCost: string;
  /** Parsed jsonb array of [{key, amount}]. */
  overheadSubSplits: { key: string; amount: string }[];
  source: "MANUAL" | "ROLLED_UP" | string;
  effectiveFrom: string | null;
  rolledUpAt: string | null;
  activatedAt: string | null;
  archivedAt: string | null;
  note: string | null;
  noteAr: string | null;
}

/** GET /manufacturing/oee (daily granularity) — v_work_center_oee_daily. */
export interface OeeDailyRow {
  tenantId: string;
  workCenterId: string;
  day: string;
  plannedHours: string;
  actualHours: string;
  scrapQty: string;
  completedOperations: number;
  skippedOperations: number;
  totalOperations: number;
  downtimeMinutes: number;
}

/** GET /manufacturing/oee?granularity=period — v_work_center_oee_period. */
export interface OeePeriodRow extends Omit<OeeDailyRow, "day"> {
  periodStart: string;
}

/** POST /manufacturing/production-orders/:id/scrap result (DR scrap · CR WIP). */
export interface ScrapResult {
  order: ProductionOrderRow;
  journalEntryId: string;
  scrap: ProductionScrapRow;
}

/** POST /manufacturing/production-orders/:id/complete result (FG receipt + journal). */
export interface CompletionResult extends OrderCompletionSummary {
  order: ProductionOrderRow;
}

/** GET /manufacturing/inspections → rows (the QC pass/fail log). */
export interface InspectionRow {
  id: string;
  targetType: "production_order" | "goods_receipt";
  orderId: string | null;
  grnId: string | null;
  fgBatchId: string | null;
  result: "PASS" | "FAIL";
  sampled: boolean;
  sampleSize: number | null;
  disposition: "ACCEPT" | "SCRAP" | "REWORK" | "RETURN_TO_SUPPLIER" | null;
  inspectedAt: string;
  note: string | null;
  noteAr: string | null;
}

/** POST /manufacturing/inspections result (the gate decision + its effects). */
export interface CreateInspectionResult {
  inspection: InspectionRow;
  /** A quarantine hold was released (PASS/ACCEPT or the FAIL+ACCEPT override). */
  released: boolean;
  /** FAIL+SCRAP leg only — the qc_scrap journal (§1 row 4). */
  scrapJournalEntryId: string | null;
  scrapQty: string | null;
  scrapValue: string | null;
}

/** A genealogy batch identity (item_batches JOIN items). */
export interface GenealogyBatchRef {
  batchId: string;
  batchNo: string;
  itemId: string;
  sku: string;
  status: string;
  expiryDate: string | null;
}

/** One upstream material edge (level = hops; producedBy null = purchased). */
export interface UpstreamMaterialEdge {
  /** Hops from the queried batch (1 = the producing order's inputs). */
  level: number;
  batchId: string;
  batchNo: string;
  itemId: string;
  sku: string;
  qty: string;
  consumedByOrderId: string;
  consumedByOrderNo: string | null;
  /** The material batch's own producing order (null for purchased batches). */
  producedByOrderId: string | null;
  producedByOrderNo: string | null;
}

/** GET /manufacturing/genealogy/upstream/:batchId → the material walk. */
export interface GenealogyUpstreamResult {
  batch: GenealogyBatchRef;
  materials: readonly UpstreamMaterialEdge[];
}

/** One downstream production edge (an order that consumed the batch). */
export interface DownstreamProductionEdge {
  /** Hops from the queried batch (1 = an order that consumed it directly). */
  level: number;
  fromBatchId: string;
  fromBatchNo: string | null;
  orderId: string;
  orderNo: string | null;
  orderStatus: string;
  fgBatchId: string | null;
  fgBatchNo: string | null;
  fgItemId: string | null;
  fgSku: string | null;
  qty: string;
}

/** One downstream sale edge off stock_moves (IDS ONLY — the report enriches). */
export interface DownstreamSaleEdge {
  /** Hops from the queried batch (1 = sold straight off it). */
  level: number;
  batchId: string;
  docType: "sales_invoice" | "delivery_note";
  docId: string;
  docDate: string;
  qty: string;
}

/** GET /manufacturing/genealogy/downstream/:batchId → the forward walk. */
export interface GenealogyDownstreamResult {
  batch: GenealogyBatchRef;
  productions: readonly DownstreamProductionEdge[];
  sales: readonly DownstreamSaleEdge[];
}

/** GET /manufacturing/genealogy/batch/:batchId → the recall summary. */
export interface GenealogyBatchSummary {
  batch: GenealogyBatchRef;
  producingOrderId: string | null;
  producingOrderNo: string | null;
  onHand: string;
  consumedByOrders: { orderId: string; orderNo: string | null; qty: string }[];
  salesCount: number;
  inspectionsCount: number;
}

// -- PHASE-043 (T-13/T-14): MRP, MPS & planning policies wire rows ------------------

/** GET /manufacturing/mrp/runs → rows (mrp_runs; the params/stats jsonb ride verbatim). */
export interface MrpRunRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: "RUNNING" | "COMPLETED" | "FAILED" | string;
  runMode: "REGENERATIVE" | "NET_CHANGE" | string;
  bucketSize: "DAY" | "WEEK" | string;
  horizonBuckets: number;
  warehouseId: string;
  asOfDate: string;
  scopeItemIds: string[];
  params: Record<string, unknown>;
  /** { items, suggestions, byType } as written by the engine, or null pre-completion. */
  stats: Record<string, unknown> | null;
  errorCode: string | null;
  startedAt: string;
  completedAt: string | null;
  createdBy: string | null;
}

/** One netting suggestion (mrp_suggestions; the jsonb netting drill-down rides verbatim). */
export interface MrpSuggestionRow {
  id: string;
  runId: string;
  itemId: string;
  warehouseId: string;
  /** TRANSFER suggestions only — the surplus source warehouse. */
  fromWarehouseId: string | null;
  suggestionType: "PURCHASE_ORDER" | "PRODUCTION_ORDER" | "TRANSFER" | string;
  /** Canonical decimal string (numeric 19,6 — ADR-0009). */
  qty: string;
  uomId: string | null;
  dueDate: string;
  releaseDate: string;
  frozenFence: boolean;
  status: "SUGGESTED" | "ACCEPTED" | "DISMISSED" | "SUPERSEDED" | string;
  substitutedItemId: string | null;
  bomId: string | null;
  netting: Record<string, unknown>;
  dismissedReason: string | null;
  convertedDocType: string | null;
  convertedDocId: string | null;
  acceptedAt: string | null;
  acceptedBy: string | null;
  dismissedAt: string | null;
  dismissedBy: string | null;
  supersededAt: string | null;
  supersededByRunId: string | null;
  createdAt: string;
}

/** POST /manufacturing/mrp/runs result — the completed run + its fresh suggestions. */
export interface MrpRunResult {
  run: MrpRunRow;
  suggestions: readonly MrpSuggestionRow[];
}

/** GET /manufacturing/mrp/runs/:id → the run with its evidence lines + suggestions. */
export interface MrpRunDetail {
  run: MrpRunRow;
  demandLines: Record<string, unknown>[];
  supplyLines: Record<string, unknown>[];
  suggestions: readonly MrpSuggestionRow[];
}

/** One MPS entry (mps_entries — the (warehouse, item, bucket) slot upsert row). */
export interface MpsEntryRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  warehouseId: string;
  itemId: string;
  bucketStart: string;
  /** Canonical decimal string (numeric 19,6 — ADR-0009). */
  qty: string;
  uomId: string;
  status: "PLANNED" | "FIRMED" | string;
  lastEditReason: string | null;
  note: string | null;
  noteAr: string | null;
}

/** GET /manufacturing/mps/readiness → the scope size + lead-time gaps. */
export interface MpsReadinessResult {
  itemsWithoutLeadTime: string[];
  scopeSize: number;
}

/** GET /manufacturing/planning/policies/:itemId → the item's planning policy
 * (the items-table planning projection — the planning tab's load + save shape). */
export interface ItemPlanningPolicyRow {
  id: string;
  sku: string;
  name: string;
  nameAr: string | null;
  baseUomId: string;
  kind: string;
  status: string;
  trackBatch: boolean;
  hasExpiry: boolean;
  shelfLifeDays: number | null;
  leadTimeDays: number | null;
  safetyStockPolicy: "MANUAL" | "AUTO" | string;
  safetyStockQty: string | null;
  ssServiceLevelPct: string | null;
  ssLookbackDays: number | null;
  lotSizingRule: string;
  fixedOrderQty: string | null;
  orderMultiple: string | null;
  periodSupplyBuckets: number | null;
  frozenFenceDays: number;
  slushyFenceDays: number;
}

/** GET /manufacturing/planning/lot-sizing-rules → the seeded read-only catalog. */
export interface LotSizingRuleRow {
  code: string;
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  /** The parameter the rule requires (qty/buckets), or null. */
  paramRequired: string | null;
}

// -- PHASE-019 (T50): crm + projects wire rows ------------------------------------
// (mirrors the crm store Row interfaces + the accounting ProjectRow exactly —
// camelCase, canonical decimal strings, "STATUS" | string unions; ADR-0009)

/** GET /crm/leads rows (the NEW → QUALIFIED → CONVERTED/LOST pipeline). */
export interface LeadRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  name: string;
  nameAr: string | null;
  phone: string | null;
  email: string | null;
  company: string | null;
  source: string;
  status: string;
  lostReason: string | null;
  ownerUserId: string | null;
  partnerId: string | null;
  convertedAt: string | null;
  note: string | null;
  noteAr: string | null;
}

/** GET /crm/tasks rows (future work — OPEN → DONE/CANCELLED). */
export interface CrmTaskRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  title: string;
  relatedType: string;
  relatedId: string;
  assigneeUserId: string | null;
  dueDate: string | null;
  remindAt: string | null;
  notifiedAt: string | null;
  status: string;
  note: string | null;
  noteAr: string | null;
}

/** GET /crm/activities rows (the logged-past timeline). */
export interface CrmActivityRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  kind: string;
  relatedType: string;
  relatedId: string;
  occurredAt: string;
  summary: string;
  durationMinutes: number | null;
  actorUserId: string | null;
}

/** GET /crm/contracts rows (the inner service_contracts projection). */
export interface ServiceContractRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  contractNo: string | null;
  partnerId: string;
  projectId: string | null;
  title: string;
  titleAr: string | null;
  scope: string | null;
  feeModel: string;
  startDate: string;
  endDate: string;
  monthlyAmount: string | null;
  currencyCode: string;
  status: string;
  renewedToContractId: string | null;
  cancelReason: string | null;
  note: string | null;
  noteAr: string | null;
  activatedAt: string | null;
  cancelledAt: string | null;
}

/** The contracts read envelope: the row + the DERIVED expiry flag (§4). */
export interface ServiceContractReadRow {
  contract: ServiceContractRow;
  isExpired: boolean;
}

/** GET /crm/contracts/:id/schedule rows (the §4 expanded grid). */
export interface ScheduleEntryRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  contractId: string;
  entryType: string;
  periodKey: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  billDate: string;
  amount: string | null;
  feeItemId: string;
  milestoneLabel: string | null;
  milestoneLabelAr: string | null;
  status: string;
  invoiceId: string | null;
}

/** One would-be invoice line of a due schedule entry (the run's mirror). */
export interface PreviewInvoiceLine {
  feeItemId: string;
  qty: string;
  unitPrice: string | null;
  description: string | null;
}

/** One due PLANNED entry of a billing preview (the T47 contract). */
export interface BillingPreviewItemRow {
  entry: ScheduleEntryRow;
  wouldInvoice: readonly PreviewInvoiceLine[];
  pullableTimeEntries: readonly TimeEntryRow[];
  needsNarrative: readonly TimeEntryRow[];
  periodStatus: "OPEN" | "SOFT_CLOSED" | "LOCKED" | "NONE";
  periodLocked: boolean;
}

/** GET /crm/contracts/:id/billing-preview?asOf → data. */
export interface BillingPreviewRow {
  contractId: string;
  asOf: string;
  items: readonly BillingPreviewItemRow[];
}

/** GET /crm/contract-invoices rows (the idempotency guard listing). */
export interface ContractInvoiceRow {
  id: string;
  createdAt: string;
  contractId: string;
  invoiceId: string;
  periodKey: string | null;
  milestoneScheduleId: string | null;
  status: string;
}

/** GET /crm/contracts/:id/advances rows (on-account receipts tagged). */
export interface ContractAdvanceRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  contractId: string;
  receiptId: string;
  amount: string;
  status: string;
  deferJournalId: string | null;
  releasedJournalId: string | null;
  releasedInvoiceId: string | null;
  note: string | null;
  noteAr: string | null;
}

/** GET /crm/time-entries rows (timeslips — rate snapshotted at recording). */
export interface TimeEntryRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  entryDate: string;
  hours: string;
  feeItemId: string;
  projectId: string | null;
  contractId: string | null;
  feeEarnerUserId: string | null;
  unitRate: string;
  narrative: string | null;
  billable: boolean;
  status: string;
  billedInvoiceId: string | null;
}

/** POST /crm/time/timesheets/review → data (the batch DRAFT → APPROVED flip). */
export interface TimesheetReviewResult {
  weekStart: string;
  weekEnd: string;
  reviewed: number;
}

/** GET /crm/service-orders rows (the job-card generalization). */
export interface ServiceOrderRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  branchId: string;
  orderNo: string | null;
  partnerId: string;
  contractId: string | null;
  warehouseId: string;
  status: string;
  note: string | null;
  noteAr: string | null;
  cancelReason: string | null;
  approvedAt: string | null;
  completedAt: string | null;
  invoicedAt: string | null;
  cancelledAt: string | null;
}

/** GET /crm/service-orders/:id → the order with its lines. */
export interface ServiceOrderDetailRow extends ServiceOrderRow {
  lines: readonly ServiceOrderLineRow[];
}

/** Service-order lines (SERVICE/PARTS; tombstone-based lifecycle). */
export interface ServiceOrderLineRow {
  id: string;
  orderId: string;
  lineNo: number;
  lineType: string;
  itemId: string;
  description: string | null;
  descriptionAr: string | null;
  estimatedHours: string | null;
  unitPrice: string;
  qty: string;
  loggedHours: string;
  status: string;
  reservationId: string | null;
  issueUnitCost: string | null;
  issueValue: string | null;
  issueJournalId: string | null;
  invoiceLineId: string | null;
  note: string | null;
  createdBy: string | null;
}

/** GET /accounting/projects rows (the cost-center clone, OPEN|CLOSED). */
export interface ProjectRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  parentId: string | null;
  status: string;
}

/** PHASE-048 (W-12 — T-14): the WBS board's project pool row (GET /projects —
 * the plane's own read; nameAr included for the bilingual board). */
export interface ProjectPoolRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  status: string;
}

/**
 * PHASE-048 (W-12 — T-14): the WBS tree node EXACTLY as the W-9 engine
 * emits it (GET /projects/:id/wbs) — the board renders the engine's own
 * rolledPercent/leafCount/weightSum verbatim (BR-095's leaf-recomputed
 * rollup, ZERO client-side recomputation; display rounding only).
 */
export interface WbsTreeNode {
  id: string;
  projectId: string;
  parentTaskId: string | null;
  predecessorTaskId: string | null;
  wbsCode: string;
  name: string;
  nameAr: string | null;
  isMilestone: boolean;
  startDate: string | null;
  endDate: string | null;
  weight: string | null;
  percentComplete: string;
  note: string | null;
  noteAr: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  /** The engine's leaf-recomputed rollup (BR-095) — rendered verbatim. */
  rolledPercent: string;
  leafCount: number;
  weightSum: string;
  children: WbsTreeNode[];
}

/** The EVM snapshot's EV disciplines (the engine's own honest shapes). */
export interface EvmEv {
  structural: { percent: string | null; value: string };
  certificate: {
    certificateId: string;
    certificateNo: string | null;
    kind: string;
    cumulativePercent: string;
    value: string;
  } | null;
  delta: string | null;
  signal: "STRUCTURAL_AHEAD" | "CERTIFICATE_AHEAD" | "AGREE" | "NO_CERTIFICATE" | string;
}

/** The EVM snapshot's actual-cost breakdown (INV-033's four legs —
 * rendered with their values, never a generic total alone). */
export interface EvmAc {
  labor: string;
  materials: string;
  subcontract: string;
  overhead: string;
  total: string;
  unpricedCount: number;
  degradedMaterials: boolean;
  degradedOverhead: boolean;
}

/** The EVM snapshot's per-node honest cut (the engine's own row: the
 * node's own planned cells · PV · the W-9 leaf-recomputed percent · EV ·
 * the LABOR-leg AC — the engine's documented honest shape). */
export interface EvmNodeRow {
  wbsTaskId: string;
  wbsCode: string;
  name: string;
  planned: string;
  pv: string;
  rolledPercent: string;
  ev: string;
  acLabor: string;
  cpi: string | null;
  spi: string | null;
}

/**
 * PHASE-048 (W-12 — T-14): the EVM engine's snapshot EXACTLY as emitted
 * (GET /projects/:id/evm) — PV from the approved curve, the TWO EV
 * disciplines with the delta as the management signal, AC from the four
 * collectors, the honest-null indices, the forecast, and the engine's
 * own disclosures. The board renders these verbatim (zero parallel
 * computation; rounding is display-only).
 */
export interface EvmSnapshot {
  projectId: string;
  asOf: string;
  budget: {
    budgetId: string;
    approvedTotal: string;
    approvedChangeOrders: number;
    priceDeltaSum: string;
    bac: string;
  };
  pv: string;
  ev: EvmEv;
  ac: EvmAc;
  indices: { cpi: string | null; spi: string | null };
  forecast: { etc: string; eac: string; method: "CPI_BASED" | "REMAINDER" | string };
  nodes: EvmNodeRow[];
  disclosures: string[];
}

/**
 * PHASE-048 (W-13 — T-15): the contracting plane's rows EXACTLY as the
 * engines emit them (the W-11 engines' own reads — the screen renders
 * the figures verbatim: zero parallel computation, display rounding
 * only). The pool row is the same one-store read the WBS board rides,
 * on the contracting plane's own viewer key.
 */
export interface ProgressCertificateRow {
  id: string;
  projectId: string;
  certificateNo: string | null;
  certificateDate: string;
  kind: "PROGRESS" | "ADVANCE" | "FINAL" | string;
  cumulativePercent: string;
  grossValue: string;
  retentionAmount: string;
  netValue: string;
  currencyCode: string;
  status: string;
  submittedAt: string | null;
  approvedAt: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  salesInvoiceId: string | null;
  advanceAppliedAmount: string;
  note: string | null;
  noteAr: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** GET /projects/:id/billing — the ceiling's own read (BR-093's figures,
 * surfaced by the billing engine itself — never recomputed client-side). */
export interface ContractingBillingState {
  register: RetentionAccountRow | null;
  approvedCertificates: number;
  cumulativeGross: string;
  effectiveContractValue: string | null;
  remaining: string | null;
}

/** GET /projects/:id/retention rows (the ledger: the CUSTOMER register +
 * every sub row — the W-11 retention engine's own shapes). */
export interface RetentionAccountRow {
  id: string;
  projectId: string;
  kind: "CUSTOMER" | "SUBCONTRACTOR" | string;
  subcontractorAgreementId: string | null;
  customerId: string | null;
  contractValue: string | null;
  currencyCode: string | null;
  holdPercent: string | null;
  accruedBalance: string;
  releasedAmount: string;
  takingOverDate: string | null;
  defectLiabilityDate: string | null;
  status: string;
  releasedAt: string | null;
  note: string | null;
  noteAr: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** GET /projects/:id/change-orders rows (the W-10 engine's own shape). */
export interface ChangeOrderRow {
  id: string;
  projectId: string;
  coNo: string | null;
  title: string;
  titleAr: string | null;
  scopeDelta: string | null;
  scopeDeltaAr: string | null;
  /** SIGNED numeric(19,4) as a decimal string (a credit-side CO is legal). */
  priceDelta: string;
  scheduleDeltaDays: number | null;
  status: string;
  submittedAt: string | null;
  approvedAt: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  effectAppliedAt: string | null;
  note: string | null;
  noteAr: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** GET /projects/:id/change-orders/ceiling — the re-baselined ceilings
 * (the change-order engine's own read: the register base + the APPROVED
 * deltas only — BR-094's inert-until-approved law in figure form). */
export interface ChangeOrderCeiling {
  projectId: string;
  contractBase: {
    contractValue: string;
    currencyCode: string;
    holdPercent: string;
  } | null;
  approvedChangeOrders: number;
  priceDeltaSum: string;
  effectiveContractValue: string | null;
  /** Σ the APPROVED schedule deltas (days) — the recorded schedule effect. */
  scheduleDeltaDaysSum: number;
  /** The approved budget's total planned (null while none stands). */
  approvedBudgetTotal: string | null;
  /** BAC — the re-baselined budget ceiling: approved total + deltas. */
  budgetCeiling: string | null;
}

/** GET /projects/:id/subcontracts rows (the W-11 subcontract engine). */
export interface SubcontractAgreementRow {
  id: string;
  projectId: string;
  partnerId: string;
  agreementNo: string;
  title: string;
  titleAr: string | null;
  scope: string | null;
  agreementValue: string;
  currencyCode: string;
  retentionPercent: string;
  startDate: string | null;
  endDate: string | null;
  status: string;
  activatedAt: string | null;
  closedAt: string | null;
  cancelReason: string | null;
  note: string | null;
  noteAr: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** GET /projects/subcontracts/:id/certificates rows (the sub مستخلص). */
export interface SubcontractCertificateRow {
  id: string;
  agreementId: string;
  certificateNo: string | null;
  certificateDate: string;
  progressPercent: string;
  grossValue: string;
  retentionWithheld: string;
  netPayable: string;
  status: string;
  approvedAt: string | null;
  apJournalEntryId: string | null;
  note: string | null;
  noteAr: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * PHASE-048 (W-13 — T-16): the field-service board's visit row EXACTLY
 * as the W-12 engine's listing emits it (GET /projects/fieldservice/visits)
 * — the machine's own stamps + the pause flag, with the W-13 listing's
 * presentation join (the parent order's own number + the technician's
 * own names — read-side enrichment, additive). The dashboard renders
 * these verbatim (zero parallel computation).
 */
export interface ServiceVisitRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  serviceOrderId: string;
  technicianEmployeeId: string | null;
  scheduledStart: string;
  scheduledEnd: string;
  status: "NEW" | "SCHEDULED" | "DISPATCHED" | "IN_PROGRESS" | "COMPLETED" | "CLOSED" | string;
  dispatchedAt: string | null;
  firstRespondedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  closedAt: string | null;
  isPaused: boolean;
  completionNotes: string | null;
  completionNotesAr: string | null;
  note: string | null;
  noteAr: string | null;
  version: number;
  /** The parent service order's own number (the W-13 presentation join). */
  orderNo?: string;
  technicianName?: string | null;
  technicianNameAr?: string | null;
}

/** One clock's pause-aware reading (the pure fold's own output — the
 * engine's figures, rendered verbatim; ms integers). */
export interface SlaClockReading {
  kind: "RESPONSE" | "RESOLUTION";
  running: boolean;
  startedAt: number | null;
  endedAt: number | null;
  pausedMs: number;
  elapsedMs: number;
  targetMs: number | null;
  breached: boolean;
  overMs: number;
}

/** GET /projects/fieldservice/visits/:id/sla — THE SINGLE CLOCK's
 * evaluation (both clocks from the ONE fold + BR-096's escalations). */
export interface SlaEvaluation {
  visitId: string;
  targets: { responseHours: number; resolutionHours: number } | null;
  response: SlaClockReading;
  resolution: SlaClockReading;
  escalations: readonly {
    clock: "RESPONSE" | "RESOLUTION";
    overMs: number;
    dedupeKey: string;
    notified: boolean;
  }[];
}

/** GET /crm/billing-runs rows (the crm.billing_run audit events, newest first). */
export interface BillingRunSummaryRow {
  id: string;
  at: string;
  actorId: string | null;
  /** The audit after-state — the run result shape (defensively rendered). */
  summary: unknown;
}

/** One generated draft of a billing run result. */
export interface BillingRunDraftRow {
  contractId: string;
  invoiceId: string;
  entryId: string;
  periodKey: string | null;
  milestoneScheduleId: string | null;
  status: string;
  periodStatus: string;
}

/** POST /crm/billing-runs → data (§5; idempotent by the guard rows). */
export interface BillingRunResultRow {
  asOf: string;
  contractsScanned: number;
  draftsCreated: readonly BillingRunDraftRow[];
  skippedLocked: readonly {
    contractId: string;
    entryId: string;
    periodKey: string | null;
    billDate: string;
    periodStatus: string;
  }[];
  skippedDuplicate: readonly { contractId: string; entryId: string; periodKey: string | null }[];
  needsNarrative: readonly {
    contractId: string;
    entryId: string;
    timeEntryId: string;
    entryDate: string;
    hours: string;
  }[];
}

/** GET /crm/dashboard-summary → data (§13 operational counts). */
export interface CrmDashboardSummary {
  pipeline: { NEW: number; QUALIFIED: number; CONVERTED: number; LOST: number };
  followUpsDueToday: number;
  followUpsOverdue: number;
  contractsExpiringIn30d: number;
  upcomingBillingEntries: number;
}

/** PHASE-023: GET /tax/einvoicing/registry/submissions → the operational registry rows. */
export interface EInvoicingSubmissionRow {
  id: string;
  countryCode: string;
  adapterId: string;
  sourceType: string;
  sourceId: string;
  status:
    | "PENDING"
    | "GENERATED"
    | "SIGNED"
    | "SUBMITTED"
    | "ACCEPTED"
    | "REJECTED"
    | "REPORTED"
    | "FAILED";
  attempts: number;
  nextAttemptAt: string | null;
  authorityReference: string | null;
  authorityRefs: readonly unknown[];
  lastErrorCode: string | null;
  errorDetail: Record<string, unknown> | null;
  submittedAt: string | null;
  respondedAt: string | null;
  reportedAt: string | null;
  retryOfSubmissionId: string | null;
  createdAt: string;
}

/** PHASE-023: GET /tax/einvoicing/adapters → the registered adapter surface. */
export interface EInvoicingAdapterRow {
  id: string;
  supportedCountries: readonly string[];
  regimeVerified: boolean;
}

/** PHASE-023: GET /tax/einvoicing/certificates → metadata only (no key material). */
export interface EInvoicingCertificateRow {
  id: string;
  countryCode: string;
  adapterId: string;
  label: string;
  keyVersion: string;
  secretPath: string;
  fingerprint: string;
  notBefore: string;
  notAfter: string;
  status: "ACTIVE" | "EXPIRING_SOON" | "EXPIRED" | "REVOKED";
  enrolledAt: string;
  rotatedFromId: string | null;
  signCount: number;
  lastUsedAt: string | null;
}

/** PHASE-023: GET /tax/einvoicing/funnel → the monitoring aggregate (MONITORING §1). */
export interface EInvoicingFunnelWire {
  byStatus: Record<string, number>;
  rejectionReasons: readonly { code: string; count: number }[];
  deadLetter: number;
  latencyMs: { p50: number | null; p95: number | null };
  rejectionWindow: { total: number; rejected: number; ratePct: number | null };
}

// ---------------------------------------------------------------------------
// PHASE-026 (T13-UI) — fixed assets & depreciation rows. The shapes mirror
// the fixed_assets store DTOs (apps/api fixed-assets.store.ts selects), the
// single source the parallel backend (P26-A/B/C) wraps; money stays canonical
// decimal strings (ADR-0009), ids are UUIDv7 strings.
// ---------------------------------------------------------------------------

/** GET /fixed-assets/categories → rows (categories manage). */
export interface FixedAssetCategoryRow {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  usefulLifeMonthsDefault: number;
  depreciationMethodDefault: string;
  assetPurposeKey: string;
  accumDepreciationPurposeKey: string;
  expensePurposeKey: string;
  active: boolean;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /fixed-assets/assets → rows (register list + search). */
export interface FixedAssetRow {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  categoryId: string;
  acquisitionDate: string;
  cost: string;
  salvageValue: string;
  openingAccumulated: string;
  usefulLifeMonths: number;
  depreciationMethod: string;
  totalEstimatedUnits: string | null;
  branchId: string;
  custodianUserId: string | null;
  status: string;
  sourceType: string | null;
  sourceId: string | null;
  /** The 0108 column family (PHASE-049): the four expiry chips + the
   * cost-center grouping + the parent-asset link. */
  warrantyExpiry: string | null;
  insuranceExpiry: string | null;
  licenseExpiry: string | null;
  inspectionExpiry: string | null;
  costCenterId: string | null;
  parentAssetId: string | null;
  note: string | null;
  noteAr: string | null;
  disposedAt: string | null;
  writtenOffAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** One depreciation-history line on the asset detail (run status joined). */
export interface FixedAssetHistoryLine {
  id: string;
  runId: string;
  assetId: string;
  lineNo: number;
  periodUnits: string | null;
  periodAmount: string;
  accumulatedAmount: string;
  runStatus: "DRAFT" | "POSTED";
  reversedAt: string | null;
  createdAt: string;
}

/**
 * GET /fixed-assets/assets/:id → the detail: the register row plus the NBV
 * read model (accumulated-to-date + NBV — INV-023 mirror) and the
 * depreciation history over the append-only lines (reversed runs marked).
 */
/**
 * GET /fixed-assets/assets/:id → the NESTED detail payload (the API's own
 * envelope shape since 044). [Dated 2026-11-22 (PHASE-049 W-21 — the honest
 * repair of the 044 wire drift, the G-48 class: the previous FLAT type
 * declared fields the nested payload never carried — the asset card read
 * undefined fields through the unchecked cast since 044; this type now
 * mirrors the API EXACTLY, and the W-21 card extension consumes it.]
 */
export interface FixedAssetDetailPayload {
  asset: FixedAssetRow;
  category: FixedAssetCategoryRow | null;
  accumulated: string;
  netBookValue: string;
  depreciationHistory: readonly FixedAssetHistoryLine[];
  /** The component tree's one level (PHASE-049 W-21 — F-12). */
  components: readonly FixedAssetRow[];
}

/**
 * The asset card's own row (the mapped shape the card component renders):
 * the nested payload flattened ONCE at the page boundary — one mapping, one
 * place, the engine's own figures verbatim.
 */
export interface FixedAssetDetailRow extends FixedAssetRow {
  accumulatedToDate: string;
  nbv: string;
  history: readonly FixedAssetHistoryLine[];
  components: readonly FixedAssetRow[];
}

/** GET /fixed-assets/depreciation-runs → rows (runs list). */
export interface DepreciationRunListRow {
  id: string;
  fiscalPeriodId: string;
  status: "DRAFT" | "POSTED";
  assetCount: number;
  totalAmount: string;
  assemblyJobId: string | null;
  assembledAt: string | null;
  assembledBy: string | null;
  postedAt: string | null;
  postedBy: string | null;
  journalEntryId: string | null;
  reversalJournalEntryId: string | null;
  reversedAt: string | null;
  reversalReason: string | null;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/**
 * One assembly-grid line in the run workspace: the append-only line joined
 * with the asset fields the grid + the live UoP preview need (code, method,
 * cost/salvage/opening basis, the UoP denominator) and the NBV read model.
 */
export interface DepreciationRunLineView {
  id: string;
  runId: string;
  assetId: string;
  lineNo: number;
  periodUnits: string | null;
  periodAmount: string;
  accumulatedAmount: string;
  assetCode: string;
  assetName: string;
  assetNameAr: string;
  method: string;
  cost: string;
  salvageValue: string;
  openingAccumulated: string;
  totalEstimatedUnits: string | null;
  nbvAfter: string;
  createdAt: string;
}

/** GET /fixed-assets/depreciation-runs/:id → the workspace payload. */
export interface DepreciationRunDetailRow {
  run: DepreciationRunListRow;
  lines: readonly DepreciationRunLineView[];
}

/** POST /fixed-assets/assets/:id/capitalize → the posted capitalization. */
export interface CapitalizeResultRow {
  assetId: string;
  sourceType: string;
  sourceId: string;
  journalEntryId: string;
  journalEntryNo: string | null;
}

/** GET /fixed-assets/disposals + the wizard drafts (disposals list). */
export interface AssetDisposalRow {
  id: string;
  assetId: string;
  disposalNo: string | null;
  kind: string;
  disposalDate: string;
  proceeds: string;
  netBookValue: string;
  accumulatedSnapshot: string;
  gainLoss: string;
  status: "DRAFT" | "POSTED";
  approvedBy: string | null;
  approvedAt: string | null;
  postedAt: string | null;
  postedBy: string | null;
  journalEntryId: string | null;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** POST /fixed-assets/revaluations → DRAFT; :id/post → POSTED. */
export interface AssetRevaluationRow {
  id: string;
  assetId: string;
  revaluationDate: string;
  newGrossValue: string;
  newAccumulated: string;
  delta: string;
  status: "DRAFT" | "POSTED";
  reason: string;
  postedAt: string | null;
  postedBy: string | null;
  journalEntryId: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/**
 * PHASE-026 (T13-UI) — the list rows the register screen renders: the store
 * AssetRow plus the NBV read model (assetAccumulated/assetNbv helpers) the
 * list table's accumulated/NBV columns display.
 */
export interface FixedAssetListRow extends FixedAssetRow {
  accumulatedToDate: string;
  nbv: string;
}

// ---------------------------------------------------------------------------
// PHASE-049 wire types (GET/POST /assets/maintenance/* + /assets/plans/* —
// the CMMS board). Field names mirror the cmms.store rows EXACTLY
// (camelCase as the API returns); money/qty values are canonical decimal
// strings (ADR-0009 — the engine-output law: the board renders the
// engine's own figures verbatim, zero client recomputation).

/** GET /assets/maintenance/orders → rows (the orders board list). */
export interface MaintenanceWorkOrderRow {
  id: string;
  assetId: string;
  orderNo: string;
  problem: string;
  problemAr: string | null;
  solution: string | null;
  solutionAr: string | null;
  priority: string;
  technicianEmployeeId: string | null;
  status: string;
  planId: string | null;
  plannedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  laborTotal: string;
  partsTotal: string;
  externalTotal: string;
  journalEntryId: string | null;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /assets/maintenance/orders/:id/lines → rows (the three cost collectors). */
export interface MaintenanceCostLineRow {
  id: string;
  workOrderId: string;
  lineNo: number;
  legType: string;
  employeeId: string | null;
  hours: string | null;
  unitRate: string | null;
  itemId: string | null;
  warehouseId: string | null;
  qty: string | null;
  partnerId: string | null;
  amount: string | null;
  description: string | null;
  descriptionAr: string | null;
  issueUnitCost: string | null;
  issuedAt: string | null;
  note: string | null;
  noteAr: string | null;
}

/** GET /assets/maintenance/orders/:id/steps → rows (the carried checklist). */
export interface MaintenanceStepRow {
  id: string;
  workOrderId: string;
  sourceTaskId: string | null;
  seq: number;
  title: string;
  titleAr: string | null;
  instruction: string | null;
  instructionAr: string | null;
  result: string | null;
  resultNote: string | null;
  resultNoteAr: string | null;
  recordedAt: string | null;
  recordedBy: string | null;
}

/** The completion act's own report (POST /assets/maintenance/orders/:id/complete):
 * the order + the G-59 journal link + the INV-034 reconciliation verdict + the
 * WMS issue moves — every figure the engine returned, verbatim. */
export interface MaintenanceCompletionResult {
  order: MaintenanceWorkOrderRow;
  journalEntryId: string;
  reconciliation: {
    balanced: boolean;
    labor: string;
    parts: string;
    external: string;
    sourceTotal: string;
    glExpenseDebit: string;
    difference: string;
  };
  issueMoveIds: readonly string[];
}

/** GET /assets/plans → rows (the preventive plans register). */
export interface MaintenancePlanRow {
  id: string;
  assetId: string;
  name: string;
  nameAr: string | null;
  description: string | null;
  descriptionAr: string | null;
  triggerType: string;
  intervalDays: number | null;
  nextDueDate: string | null;
  meterId: string | null;
  thresholdDelta: string | null;
  lastAnchorValue: string | null;
  lastGeneratedAt: string | null;
  isActive: boolean;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /assets/plans/:id/tasks → rows (the checklist template). */
export interface MaintenancePlanTaskRow {
  id: string;
  planId: string;
  seq: number;
  title: string;
  titleAr: string | null;
  instruction: string | null;
  instructionAr: string | null;
  isActive: boolean;
}

/** POST /assets/plans/:id/evaluate (and /evaluate) → the evaluation's own
 * report rows — generated carries orderId/orderNo; the skips are NAMED. */
export interface MaintenancePlanEvaluationRow {
  planId: string;
  assetId: string;
  triggerType: string;
  generated: boolean;
  skipReason?: string;
  orderId?: string;
  orderNo?: string;
}

/** POST /assets/plans/:id/generate → the forced generation's result. */
export interface MaintenancePlanGenerationRow {
  orderId: string;
  orderNo: string;
}

/** GET /assets/meters → rows (the meters pool for METER plans and the
 * odometer designation reads — the W-18 engine's own row). */
export interface AssetMeterRow {
  id: string;
  assetId: string;
  name: string;
  nameAr: string | null;
  type: string;
  unit: string;
  isOdometer: boolean;
  lastValue: string;
  lastReadingAt: string | null;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}
/** GET /assets/meters/:id/readings → rows (the readings log — the W-18
 * engine's own row, ordered effective_date DESC, created_at DESC). */
export interface AssetMeterReadingRow {
  id: string;
  meterId: string;
  value: string;
  effectiveDate: string;
  source: string;
  workOrderId: string | null;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
}

/** POST /assets/meters/:id/readings → the reading's own report (the event
 * surface): the reading + the advanced snapshot + the plan evaluations'
 * NAMED skips (BR-097's vocabulary, never truncated). */
export interface RecordReadingResult {
  reading: AssetMeterReadingRow;
  meter: AssetMeterRow;
  evaluations: readonly MaintenancePlanEvaluationRow[];
}

/** GET /assets/transfers → rows (the approval ladder's own stamps). */
export interface AssetTransferRow {
  id: string;
  assetId: string;
  fromBranchId: string;
  toBranchId: string;
  reason: string;
  reasonAr: string | null;
  status: string;
  submittedAt: string | null;
  submittedBy: string | null;
  approvedAt: string | null;
  approvedBy: string | null;
  rejectedAt: string | null;
  rejectedBy: string | null;
  rejectReason: string | null;
  journalEntryId: string | null;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** POST /assets/transfers/:id/approve → the G-61 verdict's own report: the
 * transfer + the journal link + the pure fold's NBV + both branch accounts. */
export interface TransferApprovalResult {
  transfer: AssetTransferRow;
  journalEntryId: string | null;
  nbv: string;
  fromAccountId: string | null;
  toAccountId: string | null;
}

/** GET /assets/tags → rows (the register; the code is the signed token). */
export interface AssetTagRow {
  id: string;
  assetId: string;
  code: string;
  printedAt: string | null;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /assets/tags/print-sheet?assetId= → the batch payload (the pending
 * tags ONLY — zero parallel accounting; each carries its PRE-RENDERED QR
 * data URI, deterministic for the same code string). */
export interface TagPrintSheetPayload {
  asset: { id: string; code: string; name: string; nameAr: string };
  tags: readonly (AssetTagRow & { qrImageUri: string })[];
}

/** GET /assets/scan/:code → the resolution payload: the register brief +
 * the four expiry chips + the maintenance context + the odometer binding. */
export interface AssetScanPayload {
  tag: AssetTagRow;
  asset: {
    id: string;
    code: string;
    name: string;
    nameAr: string;
    categoryId: string;
    categoryCode: string;
    categoryName: string;
    branchId: string;
    branchCode: string;
    branchName: string;
    status: string;
    custodianUserId: string | null;
    warrantyExpiry: string | null;
    insuranceExpiry: string | null;
    licenseExpiry: string | null;
    inspectionExpiry: string | null;
    parentAssetId: string | null;
    costCenterId: string | null;
  };
  openWorkOrders: number;
  activePlans: number;
  odometer: {
    meterId: string;
    name: string;
    nameAr: string | null;
    unit: string;
    lastValue: string;
  } | null;
}

/** GET /assets/fleet-light → rows (the R-10 register view: every ACTIVE
 * asset with the four expiry chips + SQL-derived days + the odometer). */
export interface FleetLightRow {
  assetId: string;
  code: string;
  name: string;
  nameAr: string;
  status: string;
  categoryId: string;
  categoryCode: string;
  categoryName: string;
  branchCode: string;
  branchName: string;
  warrantyExpiry: string | null;
  warrantyDays: number | null;
  insuranceExpiry: string | null;
  insuranceDays: number | null;
  licenseExpiry: string | null;
  licenseDays: number | null;
  inspectionExpiry: string | null;
  inspectionDays: number | null;
  odometerMeterId: string | null;
  odometerName: string | null;
  odometerUnit: string | null;
  odometerValue: string | null;
}


// ---------------------------------------------------------------------------
// PHASE-027 wire types (GET/POST /notes + /installment-plans). Field names
// mirror the modules' store rows EXACTLY (camelCase as the API returns);
// money values are canonical decimal strings (ADR-0009).

/** GET /notes → rows (the register §C note row; notes.store NoteRow). */
export interface NoteListRow {
  id: string;
  kind: "CHEQUE" | "PROMISSORY_NOTE";
  direction: "RECEIVED" | "ISSUED";
  partnerId: string;
  number: string | null;
  issuingBank: string | null;
  amount: string;
  currency: string;
  exchangeRate: string;
  issueDate: string | null;
  maturityDate: string;
  status: string;
  sourceType: string | null;
  sourceId: string | null;
  cashAccountId: string | null;
  journalEntryId: string | null;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /notes/:id → events (the append-only custody log; NoteEventRow). */
export interface NoteEventRow {
  id: string;
  noteId: string;
  eventKind: string;
  eventDate: string;
  refs: unknown;
  journalEntryId: string | null;
  memo: string | null;
  memoAr: string | null;
  createdBy: string | null;
  createdAt: string;
}

/** GET /notes/:id → data (the register row + its custody timeline). */
export interface NoteDetailRow {
  note: NoteListRow;
  events: readonly NoteEventRow[];
}

/** POST /notes/:id/endorse|deposit → data ({note, event}). */
export interface NoteEventActionResult {
  note: NoteListRow;
  event: NoteEventRow;
}

/** POST /notes/:id/collect → data (adds the collection journal id). */
export interface NoteCollectResult extends NoteEventActionResult {
  journalEntryId: string;
}

/** POST /notes/:id/dishonor|return → data (the repoint-restore outcome). */
export interface NoteRestoreResult {
  note: NoteListRow;
  journalEntryId: string;
  anchored: boolean;
}

/** POST /notes/:id/discount → data (proceeds + the explicit fee). */
export interface NoteDiscountResult {
  journalEntryId: string;
  proceeds: string;
  fee: string;
}

/** One live note in the calendar drill list (CalendarNoteView). */
export interface PdcCalendarNoteRow {
  id: string;
  direction: "RECEIVED" | "ISSUED";
  partnerId: string;
  partnerName: string | null;
  number: string | null;
  issuingBank: string | null;
  amount: string;
  currency: string;
  exchangeRate: string;
  maturityDate: string;
  status: string;
}

/** One maturity bucket side (received vs issued; BR-045 fold). */
export interface PdcDirectionBuckets {
  overdue: { count: number; amountBase: string };
  thisWeek: { count: number; amountBase: string };
  d30: { count: number; amountBase: string };
  d60: { count: number; amountBase: string };
  d90: { count: number; amountBase: string };
  beyond: { count: number; amountBase: string };
}

/** GET /notes/pdc-calendar → data (the cached read model + freshness stamps). */
export interface PdcCalendarSnapshot {
  tenantId: string;
  asOf: string;
  computedAt: string;
  buckets: {
    received: PdcDirectionBuckets;
    issued: PdcDirectionBuckets;
  };
  drill: {
    byPartner: { partnerId: string; partnerName: string | null; count: number; amountBase: string }[];
    byBank: { bank: string | null; count: number }[];
    notes: PdcCalendarNoteRow[];
  };
  /** true when the daily job is overdue (age > staleAfterHours — labeled, never silent). */
  stale: boolean;
  staleAfterHours: number;
}

/** GET /installment-plans → rows (BR-048 plan; status null = DRAFT). */
export interface InstallmentPlanRow {
  id: string;
  partnerId: string;
  sourceType: "sales_invoice" | "service_contract";
  sourceId: string;
  sourceNo: string | null;
  totalAmount: string;
  downPayment: string;
  lineCount: number;
  startDate: string;
  frequency: string;
  lateFeePolicy: {
    rate: string;
    cap: string;
    grace_days: number;
    auto_charge: boolean;
    defaulted_after_lines: number;
  };
  status: string | null;
  activatedAt: string | null;
  activatedBy: string | null;
  closedAt: string | null;
  defaultedAt: string | null;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
}

/** GET /installment-plans/:id → lines (the flat DR-003 schedule). */
export interface InstallmentLineRow {
  id: string;
  planId: string;
  seq: number;
  dueDate: string;
  amount: string;
  status: "PENDING" | "DUE" | "PAID" | "OVERDUE" | "WAIVED";
  receiptRefs: { receiptId: string; receiptNo: string | null; amount: string; valueDate: string }[] | null;
  collectedAmount: string;
  waivedAt: string | null;
  waivedBy: string | null;
  waiveReason: string | null;
  lateFeeAmount: string | null;
  lateFeeEntryId: string | null;
  lateFeeChargedAt: string | null;
}

/** GET/POST /installment-plans[/:id] → data (the plan + its lines). */
export interface InstallmentPlanDetailRow {
  plan: InstallmentPlanRow;
  lines: readonly InstallmentLineRow[];
}

/** POST /installment-plans/:id/lines/:lineId/charge-late-fee → data. */
export interface LateFeeChargeResult {
  line: InstallmentLineRow;
  journalEntryId: string;
  fee: string;
}

// ---------------------------------------------------------------------------
// PHASE-028 wire types (GET/POST/PUT /budgeting/budgets…). Field names mirror
// the module's store rows EXACTLY (camelCase as the API returns); money
// values are canonical decimal strings (ADR-0009). Budgets post NOTHING —
// every row below is planning data, never a ledger document.

/** GET /budgeting/budgets → rows (the version register; BudgetSummaryRow). */
export interface BudgetListRow {
  id: string;
  code: string;
  fiscalYearId: string;
  scope: "ACCOUNTS" | "COST_CENTERS" | "PROJECTS" | "BRANCHES";
  name: string;
  nameAr: string | null;
  revisionNo: number;
  status: "DRAFT" | "PENDING_APPROVAL" | "ACTIVE" | "REVISED" | "CLOSED";
  supersedesId: string | null;
  /** The SoD approval stamp (set while STILL PENDING_APPROVAL — BR-050). */
  approvedAt: string | null;
  lineCount: number;
  yearTotal: string;
  createdAt: string;
}

/** GET /budgeting/budgets/:id → data (the version + its supersede chain). */
export interface BudgetDetailRow {
  budget: BudgetListRow;
  lineCount: number;
  chain: readonly BudgetListRow[];
}

/** GET /budgeting/budgets/:id/grid → periods (the fiscal calendar rows). */
export interface FiscalPeriodView {
  id: string;
  name: string;
  nameAr: string | null;
  startDate: string;
  endDate: string;
  status: string;
}

/** GET /budgeting/budgets/:id/grid → the account enrichment of each line. */
export interface GridAccountView {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  type: string;
}

/** GET /budgeting/budgets/:id/grid → lines (BudgetLineRow + account view). */
export interface BudgetLineView {
  id: string;
  budgetId: string;
  fiscalPeriodId: string;
  accountId: string;
  costCenterId: string | null;
  projectId: string | null;
  branchId: string | null;
  amount: string;
  account: GridAccountView | null;
}

/** Grid totals (live row/period/year folds — exact 4dp strings). */
export interface BudgetGridTotals {
  year: string;
  perPeriod: Record<string, string>;
}

/** GET /budgeting/budgets/:id/grid → data (budget + periods + lines + totals). */
export interface BudgetGridResponse {
  budget: BudgetListRow;
  periods: readonly FiscalPeriodView[];
  lines: readonly BudgetLineView[];
  totals: BudgetGridTotals;
}

/** PUT /budgeting/budgets/:id/grid + import/commit → data. */
export interface BudgetGridSaveResult {
  lineCount: number;
  totals: BudgetGridTotals;
}

/** One consumption banner key: the budget side vs the GL-derived actual. */
export interface ConsumptionKeyRowView {
  accountId: string;
  costCenterId: string | null;
  projectId: string | null;
  branchId: string | null;
  budget: string;
  actual: string;
  thresholdBudget: string;
}

/** GET /budgeting/budgets/:id/consumption → data (ADR-0008 TTL cache). */
export interface ConsumptionResponse {
  budgetId: string;
  scope: string | null;
  computedAt: string;
  stale: boolean;
  periods: readonly {
    fiscalPeriodId: string;
    name: string;
    nameAr: string | null;
    rows: readonly ConsumptionKeyRowView[];
  }[];
}

/** POST /budgeting/budgets/:id/import/dry-run → data (zero writes). */
export interface ImportDryRunResponse {
  rowCount: number;
  validRows: number;
  errors: readonly { rowNo: number; messageAr: string; messageEn: string }[];
  totalsPreview: string;
}

/** GET /budgeting/budgets/:id/export?locale=ar|en → data (module XLSX). */
export interface ExportResponse {
  filename: string;
  mimeType: string;
  fileBase64: string;
  bytes: number;
}

/** POST /budgeting/control/evaluate → data (the BR-051 advisory guard). */
export interface ControlEvaluationResult {
  mode: "OFF" | "ADVISORY" | "ENFORCE_DRAFT";
  warnings: readonly {
    accountId: string;
    periodId: string;
    budgetId: string;
    budgetAmount: string;
    actualAmount: string;
    projectedAmount: string;
    percentUsed: string;
  }[];
}

// ---------------------------------------------------------------------------
// PHASE-029 wire types (GET/POST/PUT /payroll/…). Field names mirror the
// module's store rows EXACTLY (camelCase as the API returns); money values
// are canonical decimal strings (ADR-0009). The employee surface is the
// PII-restricted shape: national_id + bank fields leave ONLY as masked
// forms (toEmployeeView — the restricted permission gates the route; the
// unmasked shape never crosses the wire).

/** GET /payroll/employees → rows (the masked register; C-PII law). */
export interface EmployeeListRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  nationalIdMasked: string | null;
  hireDate: string;
  terminationDate: string | null;
  terminationReason: string | null;
  contractType: "FULL_TIME" | "PART_TIME" | "CONTRACTOR";
  basicSalary: string;
  salaryStructureId: string | null;
  branchId: string | null;
  costCenterId: string | null;
  projectId: string | null;
  bankMasked: {
    name: string | null;
    ibanTail: string | null;
    accountTail: string | null;
  };
  eosSettledAmount?: string | null;
  status: "ACTIVE" | "SUSPENDED" | "TERMINATED";
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  /** WEB-036 (PHASE-036): the tenant's custom-field values on get/list rows. */
  customFields?: Record<string, CustomFieldValueView>;
}

/** POST /payroll/employees body + PUT /payroll/employees/:id (partial). */
export interface EmployeeInput {
  code: string;
  name: string;
  nameAr?: string | null;
  nationalId?: string | null;
  hireDate: string;
  contractType: "FULL_TIME" | "PART_TIME" | "CONTRACTOR";
  basicSalary: string;
  salaryStructureId?: string | null;
  branchId?: string | null;
  costCenterId?: string | null;
  projectId?: string | null;
  bankName?: string | null;
  bankIban?: string | null;
  bankAccount?: string | null;
  note?: string | null;
  noteAr?: string | null;
}

/** GET /payroll/salary-structures → rows (BR-052 version register). */
export interface SalaryStructureRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  currency: string;
  status: "ACTIVE" | "ARCHIVED";
  supersededById: string | null;
  note: string | null;
  createdAt: string;
}

/** One builder row: kind/calc/account + the eos-base flag (BR-055). */
export interface SalaryComponentInput {
  key: string;
  name: string;
  nameAr?: string | null;
  kind: "ALLOWANCE" | "DEDUCTION" | "EMPLOYER_CONTRIBUTION";
  calc: "FIXED" | "PERCENT_OF_BASIC" | "PERCENT_OF_GROSS";
  amount?: string | null;
  rate?: string | null;
  glAccountId: string;
  isEosBase?: boolean;
  seq?: number;
}

/** GET /payroll/salary-structures/:id → data (the version + components). */
export interface SalaryComponentRow extends SalaryComponentInput {
  id: string;
  structureId: string;
  amount: string | null;
  rate: string | null;
  isEosBase: boolean;
  seq: number;
}

/** PHASE-046 (W-5, D-16): per profile row {code, kind, accrued, remitted}
 * — the frozen remittance liability block (accrued − remitted = the
 * outstanding the G-52 settlement consumes). */
export interface StatutorySummaryRow {
  code: string;
  kind: "CONTRIBUTION" | "PIT";
  accrued: string;
  remitted: string;
}

/** PHASE-046 (W-5, D-16): the per-(line × profile row) evidence frozen at
 * calculate — INV-032(a)'s rate × clamped base = amount, verbatim. */
export interface StatutoryBreakdownEntry {
  code: string;
  kind: "CONTRIBUTION" | "PIT";
  appliesTo?: string;
  base?: string;
  clampedBase?: string;
  clampedBy?: "MIN" | "MAX" | null;
  employeeRate?: string;
  employerRate?: string;
  employeeAmount: string;
  employerAmount: string;
}

/** PHASE-046 (W-5, D-16): the feed's period facts + the applied rates (the
 * as-of snapshot frozen on the line — MISSING_PUNCH is informational only,
 * never folded into absence — the T-10 law). */
export interface RunVariableBreakdown {
  multipliedHours: string;
  overtimeHourlyRate: string | null;
  overtimeAmount: string;
  absenceDays: number;
  absenceDailyRate: string | null;
  absenceAmount: string;
  lateMinutes: number;
  lateRatePerMinute: string | null;
  lateAmount: string;
  missingPunchDays: number;
}

/** GET /payroll/runs → rows (the monthly register; INV-025 totals). */
export interface PayrollRunListRow {
  id: string;
  runNo: string | null;
  fiscalPeriodId: string;
  status: "DRAFT" | "PENDING_APPROVAL" | "POSTED";
  grossTotal: string;
  deductionsTotal: string;
  netTotal: string;
  paidNetTotal: string;
  employerContributionsTotal: string;
  eosAccrualTotal: string;
  /** PHASE-046 (W-5, D-05): the statutory/variable totals — breakdowns
   *  of the fold's existing totals (the employer column already carries
   *  the statutory employer share — INV-025 holds by construction). */
  statutoryEmployeeTotal: string;
  statutoryEmployerTotal: string;
  pitTotal: string;
  variableOvertimeTotal: string;
  variableAbsenceTotal: string;
  variableLateTotal: string;
  /** Per profile row {code, kind, accrued, remitted} — the remittance
   *  liability tracking (G-52's settlement consumes the outstanding). */
  statutorySummary: StatutorySummaryRow[] | null;
  /** Σ the G-54 deltas of true-ups referencing this run. */
  eosbTrueupTotal: string;
  journalEntryId: string | null;
  entryNo: string | null;
  approvedAt: string | null;
  postedAt: string | null;
  reversalJournalEntryId: string | null;
  createdAt: string;
}

/** The frozen calculation basis (BR-052 — jsonb shape, DATA_DICTIONARY). */
export interface ComponentSnapshot {
  structure: { id: string; code: string; name: string };
  components: readonly {
    key: string;
    kind: "ALLOWANCE" | "DEDUCTION" | "EMPLOYER_CONTRIBUTION";
    calc: "FIXED" | "PERCENT_OF_BASIC" | "PERCENT_OF_GROSS";
    amount: string | null;
    rate: string | null;
    glAccountId: string;
    isEosBase: boolean;
    computed: string;
  }[];
  loanDeductions: readonly { loanId: string; lineId: string; amount: string }[];
  eos: { enabled: boolean; accrual: string };
  basicSalary: string;
}

/** GET /payroll/runs/:id → lines (the per-employee frozen rows). */
export interface PayrollRunLineRow {
  id: string;
  runId: string;
  employeeId: string;
  componentSnapshot: ComponentSnapshot;
  grossAmount: string;
  deductionsAmount: string;
  netAmount: string;
  employerContributions: string;
  eosAccrual: string;
  /** PHASE-046 (W-5, D-05): the statutory/variable breakdown columns —
   *  additive breakdowns of the frozen fold (INV-025 unwidened: the
   *  deductions/net/employer columns already carry the totals). */
  statutoryEmployeeShare: string;
  statutoryEmployerShare: string;
  pitWithheld: string;
  variableOvertimeAmount: string;
  variableAbsenceAmount: string;
  variableLateAmount: string;
  /** Per profile row {code, kind, base, clampedBase, clampedBy, rates,
   *  amounts} — the INV-032(a) evidence, frozen at calculate. */
  statutoryBreakdown: StatutoryBreakdownEntry[] | null;
  /** The feed's period facts + the applied rates (the as-of snapshot). */
  variableBreakdown: RunVariableBreakdown | null;
  costCenterId: string | null;
  projectId: string | null;
  branchId: string | null;
  createdAt: string;
}

/** POST /payroll/runs/:id/calculate → data (BR-054 clamps are explicit). */
export interface RunCalculationResult {
  run: PayrollRunListRow;
  lineCount: number;
  warnings: {
    loanClamps: { employeeCode: string; loanId: string; scheduled: string; clampedTo: string }[];
    skippedEmployees: { code: string; reason: string }[];
  };
}

/** POST /payroll/runs/:id/payout → data (G-30; exact remainder tracking). */
export interface RunPayoutResult {
  run: PayrollRunListRow;
  payoutId: string;
  journalEntryId: string;
  amount: string;
}

/** GET /payroll/runs/:id/payslips → data (masked C-PII; batch). */
export interface PayslipsResult {
  run: {
    id: string;
    runNo: string | null;
    periodName: string;
    gross: string;
    deductions: string;
    net: string;
    employerContributions: string;
    eosAccrual: string;
    paid: string;
  };
  slips: {
    employee: EmployeeListRow;
    gross: string;
    deductions: string;
    net: string;
    components: { key: string; name: string; nameAr: string | null; kind: string; computed: string }[];
    loanDeductions: { amount: string }[];
  }[];
}

/** PHASE-046 (W-5, D-16 — T-10): GET /payroll/statutory/profiles → rows.
 * The contribution-profile management list (any status, any effective
 * window — future and retired rows included; the badges ride the rows'
 * own status/citation fields). */
export interface StatutoryProfileManagementRow {
  id: string;
  jurisdictionCode: string;
  code: string;
  name: string;
  nameAr: string | null;
  employeeRate: string;
  employerRate: string;
  baseMin: string | null;
  baseMax: string | null;
  contributoryKeys: string[];
  appliesTo: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: "REQUIRES_VERIFICATION" | "VERIFIED" | "RETIRED";
  sourceName: string | null;
  sourceRef: string | null;
  verifiedBy: string | null;
  verifiedAt: string | null;
  reviewNote: string | null;
  updatedAt: string;
  version: number;
}

/** PHASE-046 (W-5, D-16 — T-10): GET /payroll/statutory/brackets → rows.
 * The PIT bracket management list (the progressive ladders, any status). */
export interface PitBracketManagementRow {
  id: string;
  jurisdictionCode: string;
  code: string;
  floor: string;
  ceiling: string | null;
  rate: string;
  sort: number;
  personalAllowanceDefault: string;
  perDependentAllowance: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: "REQUIRES_VERIFICATION" | "VERIFIED" | "RETIRED";
  reviewNote: string | null;
}

/** PHASE-046 (W-5, D-16 — T-10): GET /payroll/statutory/eosb-rules →
 * rows. The EOSB tier management list (any status, any window). */
export interface EosbRuleManagementRow {
  id: string;
  jurisdictionCode: string;
  fromYears: string;
  toYears: string | null;
  daysPerYear: string;
  contractType: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: "REQUIRES_VERIFICATION" | "VERIFIED" | "RETIRED";
  reviewNote: string | null;
}

/** PHASE-046 (W-5, D-16 — T-11): POST /payroll/statutory/profiles/:id/
 * verify → data (the flipped row's citation summary). */
export interface StatutoryVerifyResult {
  id: string;
  jurisdictionCode: string;
  code: string;
  status: "REQUIRES_VERIFICATION" | "VERIFIED" | "RETIRED";
  sourceName: string | null;
  sourceRef: string | null;
  verifiedBy: string | null;
  verifiedAt: string | null;
}

/** PHASE-046 (W-5, D-16 — T-11): GET /payroll/eosb/calculations → rows.
 * The computation-evidence register (INSERT-only by construction — the
 * 0089 evidence law; the G-54 journal id is the ledger tie). */
export interface EosbCalculationRow {
  id: string;
  employeeId: string;
  kind: "TERMINATION" | "PERIOD_TRUE_UP" | "OPENING";
  serviceYears: string;
  tierBreakdown: unknown;
  wageBaseSnapshot: unknown;
  entitlementAmount: string;
  provisionBalance: string;
  delta: string;
  journalEntryId: string | null;
  status: "COMPUTED" | "POSTED";
  runId: string | null;
  fiscalPeriodId: string | null;
  entryDate: string;
  note: string | null;
  createdAt: string;
}

/** PHASE-046 (W-5, D-16 — T-11): POST /payroll/eosb/true-up → data (the
 * W-2 engine's own act exposed unchanged — the delta-only G-54 law). */
export interface EosbTrueUpResult {
  calculation: EosbCalculationRow;
  journalEntryId: string | null;
  delta: string;
}

/** PHASE-046 (W-5, D-16 — T-11): GET /payroll/eosb/reconciliation →
 * rows. The BR-087 standing tie: computed entitlement ↔ provision
 * balance ↔ settled at every row (alignedDelta 0 = aligned). */
export interface EosbReconciliationRow {
  employeeId: string;
  entitlement: string;
  provisionBalance: string;
  settled: string | null;
  alignedDelta: string;
  lastCalculation: EosbCalculationRow | null;
}

/** GET /payroll/loans → rows (the BR-054-capped register). */
export interface EmployeeLoanRow {
  id: string;
  code: string;
  employeeId: string;
  amount: string;
  installmentsCount: number;
  startPeriodId: string;
  status: "ACTIVE" | "CLOSED" | "WRITE_OFF";
  cashAccountId: string | null;
  disbursementJournalEntryId: string | null;
  writeOffReason: string | null;
  note: string | null;
  createdAt: string;
}

/** GET /payroll/loans/:id → lines (the per-period schedule). */
export interface EmployeeLoanLineRow {
  id: string;
  loanId: string;
  fiscalPeriodId: string;
  amount: string;
  status: "PENDING" | "DEDUCTED" | "WAIVED";
  payrollRunId: string | null;
  waivedReason: string | null;
}

/** GET /payroll/eos/employees/:id/balance → data (BR-055 per employee). */
export interface EosBalanceRow {
  accrued: string;
  settled: string | null;
  balance: string;
}

/** GET /payroll/eos/policy → data (the tenant policy surface). */
export interface EosPolicyRow {
  enabled: boolean;
  basisDays: number | null;
}

// -- PHASE-034 (T11): multi-entity consolidation wire types ------------------

/** GET/POST /consolidation/groups[/:id] → rows (the consolidation group). */
export interface ConsolidationGroupRow {
  id: string;
  name: string;
  nameAr: string;
  baseCurrency: string;
  fxTranslationMethod: "CLOSING_RATE" | "TEMPORARY";
  status: string;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET/POST /consolidation/groups/:id/members → rows (the group membership). */
export interface GroupMemberRow {
  id: string;
  groupId: string;
  memberTenantId: string;
  ownershipPercent: string;
  includeFrom: string | null;
  status: string;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
}

/** One elimination document line (the jsonb DRAFT body's row — the G-32 shape). */
export interface EliminationLineRow {
  purposeKey: string;
  direction: "DEBIT" | "CREDIT";
  amount: string;
  memberTenantId: string | null;
  /** Optional on the wire (omitted keys never reach the jsonb body). */
  memoEn?: string;
  memoAr?: string;
}

/** GET/POST /consolidation/eliminations[/:id] → rows (the elimination entry). */
export interface EliminationRow {
  id: string;
  groupId: string;
  fiscalPeriodId: string;
  eliminationNo: string | null;
  kind: "INTERCOMPANY" | "INVESTMENT_EQUITY";
  description: string;
  memberATenantId: string | null;
  memberBTenantId: string | null;
  lines: EliminationLineRow[];
  status: string;
  approvedBy: string | null;
  approvedAt: string | null;
  postedAt: string | null;
  postedBy: string | null;
  journalEntryIds: string[];
  reversalOf: string | null;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/**
 * GET /consolidation/groups/:id/intercompany-suggestions → rows. Snake_case
 * on purpose — the platform-plane reader contract's own column names.
 */
export interface IntercompanySuggestionRow {
  partner_id: string;
  partner_code: string;
  partner_name: string;
  partner_name_ar: string | null;
  ar_balance: string;
  ap_balance: string;
}

/** GET/POST /consolidation/runs[/:id] → rows (the consolidation run). */
export interface ConsolidationRunRow {
  id: string;
  groupId: string;
  fiscalPeriodId: string;
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";
  snapshotVersion: number;
  snapshot: ConsolidationSnapshot | null;
  jobId: string | null;
  startedAt: string | null;
  completedAt: string | null;
  errorCode: string | null;
  errorDetail: unknown;
  note: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /consolidation/runs/:id/snapshots → data (the run + its snapshot). */
export interface ConsolidationRunSnapshotView {
  runId: string;
  status: string;
  snapshot: ConsolidationSnapshot | null;
}

/** The run snapshot's money shape (group currency, 4dp decimal strings). */
export interface ConsolidationAmounts {
  debit: string;
  credit: string;
}

/** One member's translated account extract (snapshot memberExtracts row). */
export interface SnapshotMemberExtractRow {
  memberTenantId: string;
  accountCode: string;
  accountType: string;
  purposeKey: string | null;
  amounts: ConsolidationAmounts;
}

/** One elimination's frozen effect lines (snapshot eliminations row). */
export interface SnapshotEliminationRow {
  eliminationId: string;
  eliminationNo: string | null;
  accountCode: string;
  purposeKey: string | null;
  amounts: ConsolidationAmounts;
}

/** One consolidated statement line (snapshot consolidated row). */
export interface SnapshotConsolidatedRow {
  accountCode: string;
  accountType: string;
  purposeKey: string | null;
  amounts: ConsolidationAmounts;
}

/** One snapshot member (membership + the dated rates applied, INV-008). */
export interface SnapshotMemberRow {
  memberTenantId: string;
  memberName: string | null;
  ownershipPercent: string;
  includeFrom: string | null;
  baseCurrency: string;
  /** The dated stored rates applied (per currency — exactly as stored). */
  appliedRates: Record<string, string>;
}

/**
 * The run snapshot jsonb (PHASE-034 §4 — the immutable, versioned DERIVED
 * artifact; ADR-0017: never a second ledger, never a source of truth).
 */
export interface ConsolidationSnapshot {
  schemaVersion: number;
  runId: string;
  groupId: string;
  fiscalPeriodId: string;
  periodEndDate: string;
  group: {
    groupId?: string;
    name: string;
    nameAr: string;
    baseCurrency: string;
    fxTranslationMethod: "CLOSING_RATE" | "TEMPORARY";
  };
  members: SnapshotMemberRow[];
  memberExtracts: SnapshotMemberExtractRow[];
  eliminations: SnapshotEliminationRow[];
  consolidated: SnapshotConsolidatedRow[];
  /** The INV-026 assertion recorded at build time (never a silent drift). */
  inv026: {
    status: "PASS" | "FAIL";
    compared: { left: string; right: string };
    brokenLines: string[];
  };
}

// ---------------------------------------------------------------------------
// WEB-037 (PHASE-037) — ZATCA Phase-1 (QR) device registry rows. Mirrors the
// zatca.store selects (apps/api tax/infrastructure/zatca.store.ts); money
// stays canonical decimal strings (ADR-0009), hashes are lowercase hex, ids
// are UUIDv7 strings. registrationStatus is the honest NOT_REGISTERED
// placeholder in Phase-1 (BR-061 — the CSID lifecycle is PHASE-054's).
// ---------------------------------------------------------------------------

/** GET/POST tax/zatca/devices → one EIAS device row (never deleted — chain anchor). */
export interface ZatcaDeviceRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  name: string;
  nameAr: string | null;
  deviceUuid: string | null;
  deviceSerial: string | null;
  solutionProviderName: string | null;
  solutionProviderVat: string | null;
  registrationStatus: string;
  icvCounter: number;
  branchId: string | null;
  note: string | null;
}

/** One stamped invoice of a device's chain (GET tax/zatca/devices/:id/chain, ICV order). */
export interface ZatcaChainRow {
  id: string;
  invoiceNo: string | null;
  invoiceDate: string;
  postedAt: string | null;
  status: string;
  currencyCode: string;
  totalNet: string;
  totalTax: string;
  totalGross: string;
  classification: "STANDARD" | "SIMPLIFIED" | null;
  zatcaDeviceId: string | null;
  icv: number | null;
  previousInvoiceHash: string | null;
  invoiceHash: string | null;
  invoiceHashVersion: string | null;
  qrPayload: string | null;
}

/** One INV-027 verification failure (the tamper-evidence pack row). */
export interface ZatcaChainFailure {
  icv: number | null;
  invoiceId: string;
  reason: string;
}

/** The INV-027 chain-walk verdict (ok ⇒ failures empty; broken ⇒ 422 details). */
export interface ZatcaChainVerification {
  ok: boolean;
  checked: number;
  failures: readonly ZatcaChainFailure[];
}

/** GET tax/zatca/devices/:id/backfill/plan → the DRY-RUN report (zero writes). */
export interface ZatcaBackfillPlan {
  deviceId: string;
  deviceName: string;
  candidates: readonly {
    invoiceId: string;
    invoiceNo: string | null;
    postedAt: string | null;
    totalGross: string;
  }[];
  stampableCount: number;
}

/** POST tax/zatca/devices/:id/backfill → the run outcome (idempotent, resumable). */
export interface ZatcaBackfillResult {
  stamped: number;
  skipped: number;
  results: readonly { invoiceId: string; icv: number }[];
}

// ---------------------------------------------------------------------------
// WEB-038 (PHASE-038) — Procurement sourcing & supplier collaboration rows.
// Mirrors the sourcing selects (apps/api purchasing/infrastructure/
// sourcing.store.ts + collaboration.store.ts); money stays canonical decimal
// strings (ADR-0009), ids are UUIDv7 strings, timestamps ISO text. The
// negotiation loop: RFQ → quotes → the FROZEN comparison snapshot → award
// (BR-062 3-bid floor, BR-063 one-award-per-round); collaboration: blanket
// agreements, scorecards, approved items, advances, CAPEX, tender intake.
// ---------------------------------------------------------------------------

/** GET/POST purchasing/rfqs → one RFQ round (H-11/P-01). */
export interface RfqRow {
  id: string;
  branchId: string;
  rfqNo: string | null;
  title: string;
  titleAr: string | null;
  mode: "OPEN" | "INVITED";
  status: "DRAFT" | "ISSUED" | "QUOTED" | "AWARDED" | "CLOSED" | "CANCELLED";
  currencyCode: string;
  dueAt: string | null;
  invitedSuppliers: string[];
  issuedAt: string | null;
  quotedAt: string | null;
  awardedAt: string | null;
  closedAt: string | null;
  cancelReason: string | null;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** One RFQ line (the demand leg the offers quote against). */
export interface RfqLineRow {
  id: string;
  rfqId: string;
  lineNo: number;
  itemId: string;
  qty: string;
  targetPrice: string | null;
  note: string | null;
}

/** GET purchasing/rfqs/:id → the RFQ with its lines (findWithLines). */
export interface RfqWithLines extends RfqRow {
  lines: readonly RfqLineRow[];
}

/** GET/POST purchasing/rfqs/:id/quotes → one supplier quote (P-02/P-05). */
export interface SupplierQuoteRow {
  id: string;
  rfqId: string;
  supplierId: string;
  quoteRef: string | null;
  status: "SUBMITTED" | "WITHDRAWN";
  submittedVia: "PORTAL" | "BACK_OFFICE";
  currencyCode: string;
  leadTimeDays: number | null;
  validUntil: string | null;
  paymentTerms: string | null;
  submittedAt: string;
  portalContact: string | null;
  note: string | null;
}

/** One quoted line inside a supplier quote. */
export interface SupplierQuoteLineRow {
  id: string;
  quoteId: string;
  rfqLineId: string;
  lineNo: number;
  qty: string;
  unitPrice: string;
  leadTimeDays: number | null;
  note: string | null;
}

/** One scored offer inside the frozen comparison snapshot (sourcing-math). */
export interface ComparisonOffer {
  quoteId: string;
  supplierId: string;
  unitPrice: string;
  lineTotal: string;
  leadTimeDays: number | null;
  validUntil: string | null;
  priceScore: string;
  deliveryScore: string;
  termsScore: string;
  weightedScore: string;
}

/** The FROZEN snapshot body (written once at prepare — the matrix is evidence). */
export interface ComparisonSnapshot {
  preparedAt: string;
  preparedBy: string | null;
  weights: { price: number; delivery: number; terms: number };
  currency: string;
  lines: readonly {
    rfqLineId: string;
    lineNo: number;
    itemId: string;
    qty: string;
    targetPrice: string | null;
    offers: readonly ComparisonOffer[];
  }[];
  summary: {
    quotesReceived: number;
    suppliers: number;
    supplierTotals: readonly { supplierId: string; total: string }[];
  };
}

/** GET/POST purchasing/rfqs/:id/comparison → one award round (P-08; BR-063). */
export interface QuoteComparisonRow {
  id: string;
  rfqId: string;
  snapshot: Record<string, unknown>;
  status: "PREPARED" | "AWARDED" | "CANCELLED";
  award: Record<string, unknown> | null;
  awardedBy: string | null;
  awardedAt: string | null;
  awardNote: string | null;
  generatedDocs: { kind: string; id: string; supplierId: string; documentNo?: string | null }[] | null;
  createdAt: string;
  updatedAt: string;
}

/** GET/POST purchasing/blanket-orders → one standing agreement (P-03). */
export interface BlanketOrderRow {
  id: string;
  branchId: string;
  blanketNo: string;
  supplierId: string;
  contractId: string | null;
  title: string;
  titleAr: string | null;
  currencyCode: string;
  status: "ACTIVE" | "EXPIRED" | "CLOSED" | "CANCELLED";
  validFrom: string;
  validTo: string;
  minCommitment: string;
  maxCommitment: string;
  releasedAmount: string;
  priceLock: { itemId: string; unitPrice: string }[];
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** POST purchasing/blanket-orders/:id/releases → one release (draws a PO). */
export interface BlanketReleaseRow {
  id: string;
  blanketId: string;
  releaseNo: string;
  releaseDate: string;
  lines: { itemId: string; qty: string; unitPrice: string }[];
  amount: string;
  purchaseOrderId: string;
  note: string | null;
  createdAt: string;
}

/** GET purchasing/supplier-ratings → one scorecard window (P-04). */
export interface SupplierRatingRow {
  id: string;
  supplierId: string;
  windowStart: string;
  windowEnd: string;
  deliveryScore: string;
  qualityScore: string;
  priceScore: string;
  overallScore: string;
  sampleSize: number;
  detail: Record<string, unknown>;
  computedAt: string;
}

/** GET/POST purchasing/approved-supplier-items → one AVL entry (P-04). */
export interface ApprovedSupplierItemRow {
  id: string;
  supplierId: string;
  itemId: string;
  status: "APPROVED" | "SUSPENDED";
  approvedAt: string;
  expiresAt: string | null;
  note: string | null;
}

/** GET/POST purchasing/supplier-advances → one advance (G-33). */
export interface SupplierAdvanceRow {
  id: string;
  supplierId: string;
  advanceNo: string | null;
  currencyCode: string;
  amount: string;
  status: "DRAFT" | "APPROVED" | "DISBURSED" | "CLOSED" | "CANCELLED";
  appliedAmount: string;
  approvedAt: string | null;
  entryDate: string | null;
  entryNo: string | null;
  disbursedAt: string | null;
  note: string | null;
}

/** GET/POST purchasing/early-payment-discount-terms → one terms row (G-34). */
export interface DiscountTermsRow {
  id: string;
  supplierId: string;
  discountPct: string;
  discountDays: number;
  minInvoiceAmount: string;
  status: "ACTIVE" | "INACTIVE";
  approvedBy: string | null;
  approvedAt: string | null;
}

/** GET/POST purchasing/capex-requests → one CAPEX request (P-10/P-15). */
export interface CapexRequestRow {
  id: string;
  branchId: string;
  requestNo: string | null;
  title: string;
  titleAr: string | null;
  description: string | null;
  accountId: string;
  costCenterId: string | null;
  projectId: string | null;
  estimatedAmount: string;
  currencyCode: string;
  neededBy: string | null;
  status: "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "CONVERTED" | "REJECTED" | "CANCELLED";
  budgetEvaluation: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

/** GET/POST purchasing/tenders → one tender intake row (P-14). */
export interface TenderIntakeRow {
  id: string;
  intakeNo: string;
  title: string;
  titleAr: string | null;
  announcingAuthority: string;
  tenderRefNo: string | null;
  publishedAt: string | null;
  submissionDeadline: string | null;
  estimatedValue: string | null;
  currencyCode: string | null;
  ourDecision: "PENDING" | "WILL_BID" | "DECLINED" | "WON" | "LOST";
  decidedAt: string | null;
  govRegistrationNo: string | null;
  govRegistrationExpiry: string | null;
  classificationCode: string | null;
  sourceUrl: string | null;
  status: "OPEN" | "CLOSED";
  createdAt: string;
}

// ---------------------------------------------------------------------------
// WEB-039 (PHASE-039) — Returns & collections rows. Mirrors the 0055/0059
// selects (apps/api sales/infrastructure/returns.store.ts, dunning.store.ts,
// purchasing/infrastructure/supplier-returns.store.ts); money stays canonical
// 4-dp decimal strings (ADR-0009), ids UUID strings, dates ISO text. The
// customer RMA ladder REQUESTED → APPROVED → RECEIVED → INSPECTED →
// RESTOCKED/SCRAPPED/REFUNDED (BR-064); warranties ride the returns screen;
// the dunning engine carries policies (BR-065 monotonic ladder), letters
// with their late fees (L1-12), logged actions, credit reviews (L1-10) and
// the agency terminal layer (L1-11); supplier RMAs close the loop to the
// RTV credit (G-38).
// ---------------------------------------------------------------------------

/** GET sales/sales-invoices/:id → one invoice line (the RMA create picker). */
export interface SalesInvoiceLineRow {
  id: string;
  lineNo: number;
  itemId: string | null;
  description: string | null;
  descriptionAr: string | null;
  qty: string;
  unitPrice: string;
  netAmount: string;
  taxAmount: string;
  note: string | null;
}

/** GET sales/sales-invoices/:id → the invoice with its lines. */
/** PHASE-063 (W-235 — T-05, DF-03): the on-screen Tafqeet narration
 * line the api enriches the invoice detail payload with — the GROSS
 * total narrated in the invoice's own currency, flag-gated on
 * localization.tafqeet (the tenant off-switch) and fail-closed
 * (absent whenever the honest floor applies; the pending rider rides
 * while the W-234 sign-off record is PENDING). The SAME shape the
 * print payloads carry — the screen face and the paper face of one
 * document never diverge. */
export interface TafqeetLine {
  words: string;
  pendingReview: boolean;
}

export interface SalesInvoiceWithLines extends SalesInvoiceRow {
  lines: readonly SalesInvoiceLineRow[];
  /** The on-screen amount-in-words row's payload (W-235) — absent
   * for an unflagged tenant or a typed narrator refusal. */
  tafqeet?: TafqeetLine;
}

/** GET purchasing/purchase-orders/:id → one PO line (the SRMA create picker). */
export interface PurchaseOrderLineRow {
  id: string;
  orderId: string;
  lineNo: number;
  itemId: string;
  qty: string;
  unitPrice: string;
  netAmount: string;
  taxAmount: string;
  note: string | null;
}

/** GET purchasing/purchase-orders/:id → the PO with its lines. */
export interface PurchaseOrderWithLines extends PurchaseOrderRow {
  lines: readonly PurchaseOrderLineRow[];
}

/** The customer RMA reason vocabulary (0055 domain enum). */
export type RmaReasonCode =
  | "DAMAGED"
  | "DEFECTIVE"
  | "WRONG_ITEM"
  | "LATE_DELIVERY"
  | "CUSTOMER_REMORSE"
  | "OTHER";

/** The inspection disposition (BR-064: INSPECTED must record one). */
export type RmaDisposition = "RESTOCK" | "SCRAP" | "REFUND";

/** GET sales/returns → one customer RMA header (0055). */
export interface RmaRow {
  id: string;
  branchId: string;
  rmaNo: string | null;
  partnerId: string;
  invoiceId: string;
  reasonCode: RmaReasonCode;
  reason: string | null;
  reasonAr: string | null;
  status:
    | "REQUESTED"
    | "APPROVED"
    | "RECEIVED"
    | "INSPECTED"
    | "RESTOCKED"
    | "SCRAPPED"
    | "REFUNDED"
    | "CANCELLED";
  disposition: RmaDisposition | null;
  currencyCode: string;
  totalNet: string;
  totalTax: string;
  totalGross: string;
  requestedAt: string;
  approvedAt: string | null;
  receivedAt: string | null;
  inspectedAt: string | null;
  inspectionNote: string | null;
  completedAt: string | null;
  creditNoteId: string | null;
  postedJournalId: string | null;
  entryNo: string | null;
  refundCashAccountId: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** One RMA line (keyed by the referenced invoice line). */
export interface RmaLineRow {
  id: string;
  rmaId: string;
  lineNo: number;
  invoiceLineId: string;
  itemId: string | null;
  qty: string;
  unitPrice: string;
  netAmount: string;
  taxAmount: string;
  note: string | null;
}

/** GET sales/returns/:id → the RMA with its lines (findWithLines). */
export interface RmaWithLines extends RmaRow {
  lines: readonly RmaLineRow[];
}

/** Managed-warranty terms (S-15; validated whole months, UTC month math). */
export interface WarrantyTerms {
  durationMonths: number;
  coverage: "REPAIR" | "REPLACE" | "REFUND" | "LABOR_ONLY" | "PARTS_ONLY";
  basis: "INVOICE_DATE" | "DELIVERY_DATE";
  mileageLimitKm?: number | null;
}

/** GET/POST sales/warranties → one warranty registration. */
export interface WarrantyRow {
  id: string;
  partnerId: string;
  itemId: string;
  serialNo: string | null;
  invoiceId: string | null;
  jobCardId: string | null;
  terms: Record<string, unknown>;
  startDate: string;
  endDate: string;
  status: "ACTIVE" | "EXPIRED" | "VOID";
  lastNotifiedAt: string | null;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** One BR-065 ladder step (monotonic day thresholds, one channel each). */
export interface DunningStep {
  stepNo: number;
  daysOverdue: number;
  channel: "EMAIL" | "WHATSAPP" | "SMS";
  templateKey: string;
  escalate: boolean;
  referToAgency: boolean;
}

/** GET/POST sales/dunning/policies → one dunning policy. */
export interface DunningPolicyRow {
  id: string;
  name: string;
  nameAr: string | null;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  partnerTierIds: string[];
  isDefault: boolean;
  steps: readonly Record<string, unknown>[];
  lateFeeMode: "DISABLED" | "CONTRACT_RATE" | "STATUTORY_CAP";
  lateFeeRatePct: string | null;
  lateFeeGraceDays: number;
  lateFeeMaxAmount: string | null;
  lateFeeSource: string | null;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET sales/dunning/letters → one dunning letter (the register IS the
 * delivery evidence for EMAIL; WHATSAPP/SMS stay QUEUED for the port). */
export interface DunningLetterRow {
  id: string;
  policyId: string;
  partnerId: string;
  invoiceId: string;
  stepNo: number;
  daysOverdue: number;
  letterDate: string;
  channel: "EMAIL" | "WHATSAPP" | "SMS";
  templateKey: string;
  status: "QUEUED" | "SENT" | "FAILED";
  sentAt: string | null;
  emailTo: string | null;
  subject: string | null;
  feeAmount: string | null;
  feeInvoiceId: string | null;
  feeWaivedAt: string | null;
  feeWaiverReason: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET/POST sales/dunning/actions → one logged collection action. */
export interface CollectionActionRow {
  id: string;
  partnerId: string;
  invoiceId: string | null;
  policyId: string | null;
  actionType:
    | "CALL"
    | "EMAIL"
    | "PROMISE_TO_PAY"
    | "DISPUTE"
    | "FIELD_VISIT"
    | "PAYMENT_PLAN"
    | "WRITE_OFF_REQUEST"
    | "AGENCY_REFERRAL"
    | "OTHER";
  actionDate: string;
  outcome: "PENDING" | "PROMISED" | "BROKEN" | "PAID" | "ESCALATED" | "NO_ANSWER" | "OTHER";
  promisedDate: string | null;
  followUpDate: string | null;
  amount: string | null;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET sales/credit-reviews?due=1 → one partner credit-risk row. */
export interface CreditReviewRow {
  partnerId: string;
  code: string;
  name: string;
  nameAr: string | null;
  customerTierId: string | null;
  creditScoreClass: string | null;
  creditReviewFrequencyDays: number | null;
  nextCreditReviewAt: string | null;
  lastCreditReviewAt: string | null;
  creditReviewNote: string | null;
}

/** GET/POST sales/collection-agencies → one agency register row (the raw
 * token is shown ONCE at issue; only sha256(token) persists). */
export interface CollectionAgencyRow {
  id: string;
  partnerId: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  commissionMode: "PCT_OF_COLLECTED" | "FLAT_FEE";
  commissionPct: string | null;
  flatFee: string | null;
  status: "ACTIVE" | "SUSPENDED";
  tokenIssuedAt: string | null;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET/POST sales/collection-referrals → one agency referral (L1-11). */
export interface CollectionReferralRow {
  id: string;
  agencyId: string;
  partnerId: string;
  invoiceId: string | null;
  actionId: string | null;
  currencyCode: string;
  referralDate: string;
  referredAmount: string;
  commissionMode: "PCT_OF_COLLECTED" | "FLAT_FEE";
  commissionPct: string | null;
  flatFee: string | null;
  status:
    | "REFERRED"
    | "ACKNOWLEDGED"
    | "PARTIAL"
    | "SETTLED"
    | "COMMISSION_POSTED"
    | "CLOSED"
    | "CANCELLED";
  settledAmount: string;
  settledAt: string | null;
  commissionAmount: string | null;
  commissionEntryNo: string | null;
  closedAt: string | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** POST sales/dunning/run → the sweep outcome (one step per run, BR-065). */
export interface DunningSweepResult {
  asOf: string;
  scanned: number;
  lettersFired: number;
  escalated: number;
}

/** POST sales/dunning/charge-fee → the fee invoice stamp (one fee per invoice). */
// (PHASE-040 drive-by lint repair: this PHASE-039 shape shadowed the
// installments LateFeeChargeResult above — renamed; no consumer imported it.)
export interface DunningLateFeeChargeResult {
  letterId: string;
  stepNo: number;
  feeAmount: string;
  feeInvoiceId: string;
  feeInvoiceNo: string | null;
  totalGross: string;
}

/** The supplier RMA reason vocabulary (0059 domain enum). */
export type SupplierRmaReasonCode =
  | "DAMAGED"
  | "DEFECTIVE"
  | "WRONG_ITEM"
  | "OVER_SHIPMENT"
  | "EXPIRED"
  | "RECALL"
  | "OTHER";

/** GET purchasing/returns → one supplier RMA header (0059; G-38 at credit). */
export interface SupplierRmaRow {
  id: string;
  branchId: string;
  srmaNo: string | null;
  supplierId: string;
  purchaseOrderId: string;
  reasonCode: SupplierRmaReasonCode;
  reason: string | null;
  reasonAr: string | null;
  status: "REQUESTED" | "APPROVED" | "SHIPPED" | "CREDITED" | "CANCELLED";
  currencyCode: string;
  totalNet: string;
  totalTax: string;
  totalGross: string;
  requestedAt: string;
  approvedAt: string | null;
  shippedAt: string | null;
  creditedAt: string | null;
  debitNoteId: string | null;
  postedJournalId: string | null;
  entryNo: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** One supplier RMA line (keyed by the referenced PO line). */
export interface SupplierRmaLineRow {
  id: string;
  srmaId: string;
  lineNo: number;
  poLineId: string;
  itemId: string | null;
  qty: string;
  unitCost: string;
  netAmount: string;
  note: string | null;
}

/** GET purchasing/returns/:id → the SRMA with its lines (findWithLines). */
export interface SupplierRmaWithLines extends SupplierRmaRow {
  lines: readonly SupplierRmaLineRow[];
}

// -- PHASE-044 (T-14): the WMS wire types -----------------------------------------
// Mirrors of the inventory module's WMS rows (wms.controller.ts envelopes).

/** GET inventory/wms/zones → warehouse_zones row. */
export interface WmsZoneRow {
  id: string;
  warehouseId: string;
  warehouseCode: string | null;
  code: string;
  name: string;
  nameAr: string | null;
  zoneType: "PICKING" | "BULK" | "QUARANTINE" | "DOCK" | "STAGE";
  isDefault: boolean;
  note: string | null;
}

/** GET inventory/wms/zones/:id/aisles → warehouse_aisles row. */
export interface WmsAisleRow {
  id: string;
  zoneId: string;
  code: string;
  name: string;
  nameAr: string | null;
}

/** GET inventory/wms/aisles/:id/racks → warehouse_racks row. */
export interface WmsRackRow {
  id: string;
  aisleId: string;
  code: string;
  name: string;
  nameAr: string | null;
}

/** GET inventory/wms/bins → warehouse_bins row. */
export interface WmsBinRow {
  id: string;
  warehouseId: string;
  warehouseCode: string | null;
  rackId: string;
  code: string;
  barcode: string;
  name: string;
  nameAr: string | null;
  pickSequence: number | null;
  capacity: string | null;
  allowMixedBatches: boolean;
  isDefault: boolean;
  zoneId: string | null;
  zoneCode: string | null;
  zoneType: string | null;
  note: string | null;
}

/** GET inventory/wms/locations/tree → the zone→aisle→rack→bin tree node. */
export interface WmsLocationTreeNode {
  id: string;
  code: string;
  name: string;
  zoneType: string;
  isDefault: boolean;
  aisles: {
    id: string;
    code: string;
    name: string;
    racks: { id: string; code: string; name: string; bins: readonly WmsBinRow[] }[];
  }[];
}

/** GET inventory/wms/bin-contents → bin_contents row. */
export interface WmsBinContentRow {
  id: string;
  binId: string;
  binCode: string | null;
  warehouseId: string;
  itemId: string;
  itemSku: string | null;
  batchId: string | null;
  batchNo: string | null;
  serialId: string | null;
  serialNo: string | null;
  lpnId: string | null;
  lpnCode: string | null;
  ownerPartnerId: string | null;
  ownerPartnerName: string | null;
  status: "AVAILABLE" | "QUARANTINE" | "HOLD";
  qty: string;
  uomId: string | null;
  receivedAt: string;
  note: string | null;
}

/** GET inventory/wms/reconcile → the INV-029 probe's mismatch row. */
export interface WmsReconcileRow {
  warehouseId: string;
  warehouseCode: string | null;
  itemId: string;
  itemSku: string | null;
  binQty: string;
  stockQty: string;
  difference: string;
}

/** GET inventory/wms/lpns → lpns row. */
export interface WmsLpnRow {
  id: string;
  lpnCode: string;
  status: "ACTIVE" | "CLOSED";
  closedAt: string | null;
  note: string | null;
}

/** GET inventory/wms/serial-movements → serial_movements row. */
export interface WmsSerialLedgerRow {
  id: string;
  serialId: string;
  serialNo: string | null;
  itemSku: string | null;
  event: string;
  moveId: string | null;
  sourceType: string;
  sourceId: string;
  fromBinId: string | null;
  fromBinCode: string | null;
  toBinId: string | null;
  toBinCode: string | null;
  movedAt: string;
  note: string | null;
}

/** GET inventory/wms/putaway/rules → putaway_rules row. */
export interface WmsPutawayRuleRow {
  id: string;
  priority: number;
  name: string;
  condition: Record<string, unknown>;
  targetZoneType: string | null;
  targetBinId: string | null;
  targetBinCode: string | null;
  isActive: boolean;
  note: string | null;
}

/** pick_tasks row (both kinds — PUTAWAY via /putaway/tasks, PICK via /pick-tasks). */
export interface WmsTaskRow {
  id: string;
  waveId: string | null;
  waveNo: string | null;
  taskKind: "PICK" | "PUTAWAY";
  status: "PENDING" | "ASSIGNED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  assigneeUserId: string | null;
  itemId: string;
  itemSku: string | null;
  itemName: string | null;
  batchId: string | null;
  batchNo: string | null;
  serialId: string | null;
  serialNo: string | null;
  lpnId: string | null;
  lpnCode: string | null;
  qty: string;
  qtyDone: string;
  fromBinId: string | null;
  fromBinCode: string | null;
  toBinId: string | null;
  toBinCode: string | null;
  sourceType: string;
  sourceId: string;
  sourceLineNo: number | null;
  scanVerified: boolean;
  sequenceNo: number | null;
  completedAt: string | null;
  completedBy: string | null;
  note: string | null;
  createdAt: string;
  version: number;
}

/** GET inventory/wms/pick-waves → pick_waves row. */
export interface WmsPickWaveRow {
  id: string;
  waveNo: string | null;
  warehouseId: string;
  warehouseCode: string | null;
  status: "DRAFT" | "RELEASED" | "COMPLETED" | "CANCELLED";
  method: string | null;
  routeNote: string | null;
  releasedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

/** GET inventory/wms/pick-strategy/:warehouseId → pick_strategies row. */
export interface WmsPickStrategyRow {
  id: string;
  warehouseId: string;
  method: "FIFO" | "FEFO" | "NEAREST";
  allowPartial: boolean;
}

/** PP-12's fixed bin-label payload (BIN-LABEL-V1). */
export interface WmsBinLabelPayload {
  labelFormat: "BIN-LABEL-V1";
  taskId: string;
  bin: { id: string; code: string; barcode: string };
  item: { id: string; sku: string | null; name: string | null };
  qty: string;
  batch: { id: string | null; batchNo: string | null; expiryDate: string | null };
  lpn: { id: string | null; lpnCode: string | null };
  generatedAt: string;
}

/** POST inventory/wms/putaway/tasks/:id/confirm → the task + its label. */
export interface WmsPutawayConfirmResult {
  task: WmsTaskRow;
  label: WmsBinLabelPayload;
}

/** POST inventory/wms/quarantine-board/:id/transition → the G-43 wrapper. */
export interface WmsQuarantineTransitionResult {
  content: WmsBinContentRow;
  journalEntryId: string | null;
  policy: "off" | "distinct";
}

/** POST inventory/wms/quarantine-board/:id/dispose → the disposition result. */
export interface WmsQuarantineDisposeResult {
  disposition: "RELEASE" | "RETURN_TO_VENDOR" | "SCRAP";
  contentId: string;
  journalEntryId: string | null;
  entryNo: string | null;
  valueAmount: string | null;
  moveIds: string[];
  policy: "off" | "distinct";
}

/** GET inventory/wms/cycle-count-schedules → cycle_count_schedules row. */
export interface WmsCycleCountScheduleRow {
  id: string;
  warehouseId: string;
  warehouseCode: string | null;
  name: string;
  classADays: number;
  classBDays: number;
  classCDays: number;
  approvalThreshold: string;
  blind: boolean;
  isActive: boolean;
  lastRunAt: string | null;
  note: string | null;
}

/** GET inventory/wms/cycle-count-documents → cycle_count_documents row. */
export interface WmsCycleCountDocumentRow {
  id: string;
  countNo: string | null;
  scheduleId: string | null;
  warehouseId: string;
  warehouseCode: string | null;
  status: "DRAFT" | "COUNTED" | "VARIANCE_REVIEW" | "POSTED" | "CANCELLED";
  snapshotAt: string;
  countDate: string | null;
  blind: boolean;
  varianceLossValue: string | null;
  varianceGainValue: string | null;
  supervisorOverride: boolean;
  countedBy: string | null;
  approvedBy: string | null;
  postedJournalId: string | null;
  note: string | null;
}

/** GET inventory/wms/cycle-count-documents/:id/lines → cycle_count_lines row. */
export interface WmsCycleCountLineRow {
  id: string;
  documentId: string;
  lineNo: number;
  itemId: string;
  itemSku: string | null;
  binId: string | null;
  binCode: string | null;
  batchId: string | null;
  batchNo: string | null;
  systemQty: string;
  countedQty: string | null;
  recounted: boolean;
  recountNote: string | null;
  valueImpact: string | null;
  reason: string | null;
}

/** POST cycle-count-documents/:id/approve → the G-13/G-14 posting result. */
export interface WmsCycleCountApproveResult {
  countNo: string;
  journalEntryId: string | null;
  entryNo: string | null;
  lossValue: string;
  gainValue: string;
}

/** POST inventory/wms/cycle-count-schedules/:id/run → the run stats. */
export interface WmsCycleCountRunResult {
  documentId: string | null;
  dueItems: number;
  lines: number;
}

/** GET inventory/wms/abc → abc_classifications (is_latest) row. */
export interface WmsAbcRow {
  id: string;
  itemId: string;
  itemSku: string | null;
  windowDays: number;
  cls: "A" | "B" | "C";
  consumptionValue: string;
  totalQtyOut: string;
  velocity: string;
  rankNo: number;
  computedAt: string;
}

/** POST inventory/wms/abc/recompute → the generation stats. */
export interface WmsAbcRecomputeResult {
  windowDays: number;
  a: number;
  b: number;
  c: number;
  totalConsumption: string;
}

// -- PHASE-045 (T-12/T-13): the HR wire types ----------------------------------------
// Mirrors of the hr module's rows (attendance.controller.ts,
// attendance-import.controller.ts, leave.controller.ts, hr.controller.ts —
// the store SELECT aliases, camelCase, EXACT).

/** GET hr/attendance/register?date= → the day's rows (punch sessions +
 * derived markers; the absence marker carries null punches). */
export interface AttendanceRecordRow {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  workDate: string;
  checkIn: string | null;
  checkOut: string | null;
  source: string;
  deviceRef: string | null;
  geoLat: number | null;
  geoLng: number | null;
  shiftId: string | null;
  shiftCode: string | null;
  derivedStatus: string | null;
  lateMinutes: number | null;
  earlyLeaveMinutes: number | null;
  workedMinutes: number | null;
  overtimeMinutes: number | null;
  isException: boolean;
  importBatchId: string | null;
  note: string | null;
}

/** The joint-review pagination law: every page carries total + hasMore —
 * the explicit truncation signal (the exceptions/batches/anomalies/
 * requests/roster reads). */
export interface AttendanceExceptionsPage {
  rows: readonly AttendanceRecordRow[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

/** The device-import column mapping (GET/PUT hr/attendance/import/mapping;
 * the same shape rides preview/commit as `mapping`). */
export interface AttendanceImportMapping {
  /** 0-based column index of the employee CODE. */
  employeeCode: number;
  /** 0-based column index of the punch timestamp. */
  timestamp: number;
  /** 0-based column index of the direction (IN/OUT), or null for a
   * direction-less file (alternating pairing). */
  direction: number | null;
  /** 0-based column index of the device ref, or null. */
  deviceRef: number | null;
  timestampFormat: "ISO" | "DMY" | "MDY";
  skipHeader: boolean;
  delimiter: "," | ";" | "\t";
}

/** GET hr/attendance/import/mapping → the effective mapping (defaults or
 * the stored tenant setting). */
export interface AttendanceImportMappingRead {
  mapping: AttendanceImportMapping;
  stored: boolean;
}

/** A preview's paired session (the import pipeline's wall-clock space). */
export interface AttendanceImportSession {
  employeeId: string;
  workDate: string;
  checkInNaive: string;
  checkOutNaive: string | null;
  lineIn: number;
  lineOut: number | null;
  deviceRef: string | null;
}

/** A preview's quarantined line (the analysis anomaly — the commit's
 * quarantine rows carry the persisted shape below). */
export interface AttendanceImportPreviewAnomaly {
  lineNo: number;
  employeeCode: string | null;
  punchAt: string | null;
  direction: string | null;
  reason: string;
  detail: string | null;
  rawLine: string;
}

/** POST hr/attendance/import/preview → the analysis alone (ZERO writes). */
export interface ImportPreviewResult {
  fingerprint: string;
  rowCount: number;
  sessions: readonly AttendanceImportSession[];
  anomalies: readonly AttendanceImportPreviewAnomaly[];
  mappingUsed: AttendanceImportMapping;
}

/** POST hr/attendance/derive → the run stats. */
export interface AttendanceDeriveResult {
  days: number;
  rowsUpdated: number;
  absentSynthesized: number;
}

/** hr/attendance/import/batches rows (the import log). */
export interface ImportBatchRow {
  id: string;
  fileName: string;
  fileSha256: string;
  fileSize: number;
  rowCount: number;
  importedCount: number;
  quarantineCount: number;
  deviceRef: string | null;
  mapping: unknown;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
}

/** POST hr/attendance/import/commit → the batch + the quarantine count. */
export interface ImportCommitResult extends ImportBatchRow {
  anomalies: number;
}

/** The batches log page (the joint-review pagination law). */
export interface ImportBatchesPage {
  rows: readonly ImportBatchRow[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

/** The anomaly quarantine rows (hr/attendance/import/anomalies). */
export interface ImportAnomalyRow {
  id: string;
  batchId: string;
  lineNo: number;
  employeeCode: string | null;
  punchAt: string | null;
  direction: string | null;
  reason: string;
  detail: string | null;
  rawLine: string;
  status: string;
  resolutionNote: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

/** The anomaly quarantine page (status filter PENDING/RESOLVED/REJECTED). */
export interface ImportAnomaliesPage {
  rows: readonly ImportAnomalyRow[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

/** GET/POST hr/leave/types → leave_types rows (decimal days as strings —
 * ADR-0009's exact-decimal law). */
export interface LeaveTypeRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  paid: boolean;
  accrualDaysPerYear: string;
  monthlyGrant: boolean;
  prorateJoiners: boolean;
  carryOverCapDays: string;
  active: boolean;
  note: string | null;
  noteAr: string | null;
}

/** GET hr/leave/balances → the balance cells (SQL numeric — exact). */
export interface LeaveBalanceRow {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  leaveTypeId: string;
  leaveTypeCode: string;
  year: number;
  entitlementDays: string;
  usedDays: string;
  carriedForwardDays: string;
  /** entitlement + carried − used. */
  remainingDays: string;
}

/** GET/POST hr/leave/requests → leave_requests rows (joined dims). */
export interface LeaveRequestRow {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  leaveTypeId: string;
  leaveTypeCode: string;
  startDate: string;
  endDate: string;
  days: string;
  status: string;
  requestedBy: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  note: string | null;
}

/** GET hr/leave/requests → the requests page (status filter + the
 * joint-review pagination law). */
export interface LeaveRequestsPage {
  rows: readonly LeaveRequestRow[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

/** POST hr/leave/accrual → the entitlement recompute stats. */
export interface LeaveAccrualResult {
  cellsWritten: number;
  employees: number;
  entitlements: readonly { employeeCode: string; entitlementDays: string }[];
}

/** POST hr/leave/rollover → the carry-over run stats. */
export interface LeaveRolloverResult {
  cellsWritten: number;
  truncatedCount: number;
  truncatedDays: string;
}

/** GET/POST hr/shifts → shift templates rows (the roster's shift axis).
 * Named HrShiftRow — the wire already carries a treasury ShiftRow. */
export interface HrShiftRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  breakMinutes: number;
  isNight: boolean;
  active: boolean;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
}

/** GET hr/roster → one grid cell (an employee × date roster row; the
 * source is ROTATION | MANUAL per the upsert path). */
export interface RosterCellRow {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  workDate: string;
  shiftId: string | null;
  shiftCode: string | null;
  shiftName: string | null;
  startTime: string | null;
  endTime: string | null;
  isNight: boolean | null;
  source: string;
  note: string | null;
}

/** GET hr/roster → the paginated grid (the joint-review pagination law:
 * walk pages until hasMore flips false). */
export interface RosterPage {
  rows: readonly RosterCellRow[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

/** POST hr/roster/rotation → the rotation run stats. */
export interface RosterRotationResult {
  cellsWritten: number;
  manualPreserved: number;
  days: number;
}

/** PHASE-045 (T-14): the self-service employee card — the identity the
 * bridge resolves for the acting user (GET hr/self/summary → employee
 * or the honest null when the account is nobody's employee here). */
export interface SelfEmployeeCard {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  status: string;
}

/** GET hr/self/summary. */
export interface SelfSummary {
  employee: SelfEmployeeCard | null;
}

/** GET hr/self/attendance → the OWN calendar over a bounded window
 * (the register's columns, own rows only). */
export interface SelfAttendanceRead {
  employee: SelfEmployeeCard;
  from: string;
  to: string;
  rows: readonly AttendanceRecordRow[];
}

/** GET hr/self/roster → the OWN roster page (read-only; the joint-
 * review pagination law). */
export interface SelfRosterPage {
  employee: SelfEmployeeCard;
  from: string;
  to: string;
  rows: readonly RosterCellRow[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

/** GET hr/self/leave/requests → the OWN requests page. */
export interface SelfLeaveRequestsPage {
  employee: SelfEmployeeCard;
  rows: readonly LeaveRequestRow[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

// ── PHASE-047 (W-5 — T-11…T-14): the talent wire types ──────────────────────
// The four screen families + the 360 extension ride the W-2/W-3/W-4 API
// surface (every row an exact mirror of the store's row shape — decimal
// fields cross the wire as EXACT strings, never JS numbers: ADR-0009's
// law extended to the percent axes).

/** GET hr/performance/cycles → the cycle register. */
export interface PerformanceCycleRow {
  id: string;
  name: string;
  nameAr: string | null;
  periodStart: string;
  periodEnd: string;
  status: "DRAFT" | "ACTIVE" | "CALIBRATION" | "CLOSED";
  reviewDueDate: string | null;
  scopeOrgUnitIds: readonly string[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** GET hr/performance/cycles/:id/reviews · hr/performance/reviews/own →
 * one review row (MANAGER carries the review proper; the 360 kinds are
 * the reviewer's own inputs). */
export interface PerformanceReviewRow {
  id: string;
  cycleId: string;
  reviewerEmployeeId: string;
  revieweeEmployeeId: string;
  kind: "MANAGER" | "SELF" | "PEER" | "SUBORDINATE";
  status: "DRAFT" | "SUBMITTED" | "CALIBRATED";
  overallScore: string | null;
  competencyScores: Record<string, number>;
  goalRollup: string | null;
  comments: string | null;
  createdAt: string;
  updatedAt: string;
}

/** GET hr/performance/reviews/for-employee/:employeeId → the 360
 * extension's trend read (MANAGER reviews only — BR-090 by
 * construction; the 360 input rows never ride this surface). */
export interface EmployeeReviewTrendRow extends PerformanceReviewRow {
  cycleName: string;
  cycleNameAr: string | null;
  cycleStatus: string;
  cyclePeriodStart: string;
  cyclePeriodEnd: string;
}

/** GET hr/performance/reviews/for-employee/:employeeId → the envelope. */
export interface EmployeeReviewTrendRead {
  employeeId: string;
  reviews: readonly EmployeeReviewTrendRow[];
}

/** GET hr/performance/cycles/:id/reviews/:revieweeId/aggregate-360 →
 * BR-090's only shape: the per-relationship aggregates (null = the
 * relationship is below the ≥ 3 threshold). */
export interface RelationshipAggregate {
  kind: "SELF" | "PEER" | "SUBORDINATE";
  count: number;
  mean: string;
  min: string;
  max: string;
}

export interface Aggregate360View {
  cycleId: string;
  revieweeEmployeeId: string;
  aggregates: {
    SELF: RelationshipAggregate | null;
    PEER: RelationshipAggregate | null;
    SUBORDINATE: RelationshipAggregate | null;
  };
}

/** GET hr/performance/competencies → the framework register. */
export interface CompetencyRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  category: string | null;
  active: boolean;
}

/** GET hr/performance/competencies/levels → the 1–5 scale (tenant data;
 * the 0098 §4 documented default). */
export interface CompetencyLevelRow {
  id: string;
  level: number;
  name: string;
  nameAr: string;
  descriptor: string;
  descriptorAr: string;
}

/** GET hr/goals/* → one goal row (the cascade's node). */
export interface GoalRow {
  id: string;
  cycleId: string;
  ownerEmployeeId: string;
  parentGoalId: string | null;
  title: string;
  titleAr: string | null;
  weight: string;
  kriTarget: string | null;
  kriActual: string | null;
  progressPct: string | null;
  status: "ACTIVE" | "AT_RISK" | "ACHIEVED" | "CANCELLED";
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

/** GET hr/goals/tree → the nested cascade. */
export interface GoalTreeNode extends GoalRow {
  children: readonly GoalTreeNode[];
}

export interface GoalTreeRead {
  cycleId: string;
  roots: readonly GoalTreeNode[];
}

/** GET hr/goals/validate → BR-089's explicit check. */
export interface GoalWeightCheck {
  cycleId: string;
  employeeId: string;
  sum: string;
  valid: boolean;
  activeGoals: number;
}

/** GET hr/recruitment/vacancies → the vacancy register. */
export interface VacancyRow {
  id: string;
  code: string;
  positionId: string | null;
  title: string;
  titleAr: string | null;
  headcount: number;
  status: "OPEN" | "ON_HOLD" | "FILLED" | "CANCELLED";
  openedAt: string | null;
  filledAt: string | null;
  notes: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** One recorded stage hop (the transition audit shape). */
export interface StageHistoryEntry {
  from: string;
  to: string;
  action: "ADVANCE" | "REOPEN" | "HIRE";
  at: string;
  by: string | null;
}

/** GET hr/recruitment/applicants → the pipeline register. */
export interface ApplicantRow {
  id: string;
  vacancyId: string;
  fullName: string;
  fullNameAr: string | null;
  email: string | null;
  phone: string | null;
  source: string | null;
  stage: "NEW" | "SCREEN" | "INTERVIEW" | "OFFER" | "HIRED" | "REJECTED";
  stageHistory: readonly StageHistoryEntry[];
  hiredEmployeeId: string | null;
  notes: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** GET hr/recruitment/interviews → the panel-slot register (one row per
 * panelist per round). */
export interface InterviewRow {
  id: string;
  applicantId: string;
  round: number;
  panelistEmployeeId: string;
  scheduledStart: string;
  scheduledEnd: string;
  mode: "ONSITE" | "VIDEO" | "PHONE";
  scorecard: Record<string, unknown>;
  verdict: "STRONG_HIRE" | "HIRE" | "NO_HIRE" | "STRONG_NO_HIRE" | null;
  comments: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** GET hr/training/programs → the program catalog. */
export interface TrainingProgramRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  kind: "INTERNAL" | "EXTERNAL";
  provider: string | null;
  cost: string | null;
  status: "ACTIVE" | "RETIRED";
  notes: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** GET hr/training/enrollments → the enrollment register. */
export interface TrainingEnrollmentRow {
  id: string;
  programId: string;
  employeeId: string;
  status: "ENROLLED" | "IN_PROGRESS" | "COMPLETED" | "WITHDRAWN";
  attendancePct: string | null;
  completionPct: string | null;
  result: "PENDING" | "PASSED" | "FAILED" | null;
  completedAt: string | null;
  notes: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** GET hr/training/certifications → the certification register. */
export interface CertificationRow {
  id: string;
  employeeId: string;
  name: string;
  nameAr: string | null;
  issuer: string;
  issueDate: string;
  expiryDate: string | null;
  certificateNumber: string | null;
  notes: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** GET hr/org/units → the org-unit register (materialized path). */
export interface OrgUnitRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  parentId: string | null;
  path: string;
  active: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** GET hr/org/positions → the position register. */
export interface PositionRow {
  id: string;
  code: string;
  title: string;
  titleAr: string | null;
  grade: string | null;
  orgUnitId: string | null;
  reportsTo: string | null;
  status: "ACTIVE" | "RETIRED";
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** GET hr/org/placement/:employeeId → D-01's placement axes (the 360
 * extension's read; null axes = the employee has no position — a
 * valid state, never an error). */
export interface EmployeePlacementView {
  position: PositionRow | null;
  orgUnit: OrgUnitRow | null;
  probationEnd: string | null;
}

/** GET hr/documents → the employee-document register (HR-10; the
 * numbers surface ONLY here — the PII inventory's law). */
export interface EmployeeDocumentRow {
  id: string;
  employeeId: string;
  kind: "PASSPORT" | "IQAMA" | "VISA" | "CONTRACT" | "CERTIFICATE" | "OTHER";
  number: string | null;
  issuedOn: string | null;
  expiresOn: string | null;
  notes: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** GET hr/alerts/expiry-sweep → the sweep's registration row (the
 * tenant-configurable thresholds — DATA, never constants). */
export interface HrAlertJobRow {
  id: string;
  jobKind: string;
  thresholds: readonly number[];
  isActive: boolean;
  lastRunAt: string | null;
  lastFlagged: number;
  note: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

// PHASE-050 (W-29 — T-15) wire types (GET/POST /quality/* — the QMS board
// family). Field names mirror the quality.store rows EXACTLY (camelCase as
// the API returns); every decimal value is the engine's canonical string
// (ADR-0009 — the engine-output law: the boards render the engine's own
// figures verbatim, zero client recomputation).

/** GET /quality/specifications → one per-item parameter row (the spec band
 * that feeds SPC's charts and COA's coverage law). */
export interface QualitySpecRow {
  id: string;
  itemId: string;
  parameter: string;
  parameterAr: string | null;
  unit: string | null;
  targetValue: string;
  ucl: string | null;
  lcl: string | null;
  isActive: boolean;
  note: string | null;
  noteAr: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** GET /quality/ncr → the nonconformity register rows. */
export interface NcrRow {
  id: string;
  ncrNo: string;
  source: string;
  severity: string;
  itemId: string;
  batchId: string | null;
  inspectionId: string | null;
  partnerId: string | null;
  problem: string;
  problemAr: string | null;
  affectedQty: string;
  status: string;
  disposition: string | null;
  dispositionAt: string | null;
  closedAt: string | null;
  journalEntryId: string | null;
  note: string | null;
  noteAr: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** POST /quality/ncr/:id/disposition → the record + the G-62 write-off's
 * OWN figures (the moves' per-warehouse quantities and values — the
 * engine's numbers verbatim, never a client sum). */
export interface NcrDispositionResult {
  ncr: NcrRow;
  journalEntryId: string | null;
  writeOff: {
    totalValue: string;
    perWarehouse: { warehouseId: string; qty: string; valueAmount: string }[];
  } | null;
}

/** The actions array's canonical cell (the jsonb stored verbatim). */
export interface CapaActionRow {
  title: string;
  ownerEmployeeId: string | null;
  dueDate: string | null;
  completedAt: string | null;
}

/** GET /quality/capa → the corrective/preventive action register rows. */
export interface CapaRow {
  id: string;
  capaNo: string;
  ncrId: string | null;
  title: string;
  ownerEmployeeId: string | null;
  rootCause: string | null;
  rootCauseAt: string | null;
  actions: readonly CapaActionRow[];
  dueDate: string | null;
  status: string;
  effectiveness: Record<string, unknown> | null;
  externalCost: string;
  journalEntryId: string | null;
  closedAt: string | null;
  note: string | null;
  noteAr: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** GET /quality/calibration → the instrument-calibration register rows. */
export interface CalibrationRow {
  id: string;
  calibrationNo: string;
  assetId: string;
  standardUsed: string;
  result: string;
  calibratedAt: string;
  dueDate: string;
  providerId: string | null;
  certificateRef: string | null;
  externalCost: string;
  journalEntryId: string | null;
  note: string | null;
  noteAr: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** GET /quality/calibration/sweep-config → the sweep's effective ladder
 * (stored ∪ the documented default [30,7,0], normalized by the pure fold)
 * + the last run's seal (the audit plane IS the job log). */
export interface CalibrationSweepConfigRow {
  key: string;
  thresholds: number[];
  default: number[];
  stored: boolean;
  lastRun: {
    at: string;
    outcome: { windows: number[]; flagged: number; notified: number };
  } | null;
}

/** GET /quality/spc/measurements → the per-parameter sample rows (the
 * chart's own history — no DELETE, corrections are new samples). */
export interface SpcMeasurementRow {
  id: string;
  specId: string;
  value: string;
  sampledAt: string;
  source: string;
  batchId: string | null;
  note: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** One computed subgroup of the X-bar/R chart — the PURE module's own
 * figures (values verbatim + the folded mean/range + the flags). */
export interface SpcSubgroupRow {
  values: string[];
  mean: string;
  range: string;
  xOutOfControl: boolean;
  rOutOfControl: boolean;
}

/** The published X-bar/R chart (every figure at 6dp, ROUND_HALF_UP — the
 * pure module's output; null σ̂/Cp/Cpk are the no-fabrication law). */
export interface SpcXbarRChart {
  subgroupSize: number;
  subgroups: readonly SpcSubgroupRow[];
  excludedCount: number;
  grandMean: string;
  rBar: string;
  xChart: { ucl: string; lcl: string };
  rChart: { ucl: string; lcl: string };
  sigmaHat: string | null;
  cp: string | null;
  cpk: string | null;
  outOfControl: boolean;
}

/** GET /quality/spc/charts/:specId → the spec row (the band's own home) +
 * the chart (the pure module's output VERBATIM) + the sample count. */
export interface SpcChartRow {
  spec: QualitySpecRow;
  chart: SpcXbarRChart;
  sampleCount: number;
}

/** GET /quality/supplier-scores → the rolling fold's period rows. */
export interface SupplierQualityScoreRow {
  id: string;
  partnerId: string;
  periodStart: string;
  ncrCount: number;
  rejectionCount: number;
  onTimeDeliveries: number;
  totalDeliveries: number;
  score: string;
  computedAt: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** One frozen-snapshot entry of a certificate (the pure gate fold's
 * CoaGateEntry serialized verbatim — camelCase keys, nulls explicit). */
export interface CoaParameterEntry {
  specId: string;
  parameter: string;
  parameterAr: string | null;
  unit: string | null;
  targetValue: string;
  ucl: string | null;
  lcl: string | null;
  value: string;
  toleranceVerdict: string;
  gate: string;
  breachedLimit: string | null;
  ncrId: string | null;
}

/** GET /quality/coa → the generated certificates (the frozen parameters
 * snapshot stored verbatim; an issued certificate is immutable history). */
export interface CoaDocumentRow {
  id: string;
  docNo: string;
  docType: string;
  itemId: string;
  batchId: string | null;
  inspectionId: string | null;
  parameters: readonly Record<string, unknown>[];
  issuedAt: string;
  issuedBy: string | null;
  note: string | null;
  noteAr: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** POST /quality/coa → the generate act's result (the engine returns the
 * stored row — the frozen snapshot IS the certificate). */
export type CoaGenerateResult = CoaDocumentRow;

/** GET /quality/holds → the batch quality holds (INV-035's register; the
 * ACTIVE rows feed the web banners). */
export interface BatchQualityHoldRow {
  id: string;
  batchId: string;
  reason: string;
  ncrId: string | null;
  status: "ACTIVE" | "RELEASED";
  heldAt: string;
  releasedAt: string | null;
  releaseNote: string | null;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
}

/** GET /quality/complaints → the customer-complaint register rows. */
export interface ComplaintRow {
  id: string;
  complaintNo: string;
  channel: string;
  severity: string;
  customerId: string;
  itemId: string | null;
  batchId: string | null;
  ncrId: string | null;
  subject: string;
  details: string | null;
  detailsAr: string | null;
  status: string;
  resolution: string | null;
  resolvedAt: string | null;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
}

/** GET /quality/recall → the recall registry rows (the drill's RECORD). */
export interface RecallRegistryRow {
  id: string;
  recallNo: string;
  batchId: string;
  reason: string;
  status: "INITIATED" | "EXECUTED" | "CLOSED";
  initiatedAt: string;
  executedAt: string | null;
  closedAt: string | null;
  scope: unknown;
  affectedCustomers: unknown;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
  createdAt: string;
}

// ── PHASE-051 (W-39 — T-14, the trade web plane's row mirrors) ───────────────

/** GET /trade/lc → the LC register rows (the engine's own columns; the
 * ladder's status + G-64's journal links ride the row VERBATIM). */
export interface TradeLcRow {
  id: string;
  lcNo: string | null;
  purchaseOrderId: string | null;
  currency: string;
  amount: string;
  marginAmount: string;
  issuingBank: string;
  beneficiaryName: string;
  applicantName: string;
  issuedAt: string;
  expiryDate: string;
  status: string;
  marginJournalEntryId: string | null;
  settledAt: string | null;
  retirementJournalEntryId: string | null;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
}

/** GET /trade/lc/:id → the amendments register (the LC find's own chain). */
export interface TradeLcAmendmentRow {
  id: string;
  lcId: string;
  amendmentNo: number;
  changeType: string;
  valueFrom: string | null;
  valueTo: string | null;
  expiryFrom: string | null;
  expiryTo: string | null;
  documentsNote: string | null;
  summary: string | null;
  effectiveAt: string;
  note: string | null;
  createdAt: string;
}

/** GET /trade/lc/:id → the documents checklist (the discrepancy notes ride
 * each row — the engine's own record). */
export interface TradeLcDocumentRow {
  id: string;
  lcId: string;
  docType: string;
  presented: boolean;
  presentedAt: string | null;
  verified: boolean;
  verifiedAt: string | null;
  discrepancyNotes: string | null;
  note: string | null;
}

/** GET /trade/customs/declarations → the declarations register rows (the
 * ladder + the landed-cost links ride the row VERBATIM). */
export interface TradeDeclarationRow {
  id: string;
  declarationNo: string;
  declarationType: string;
  customsOffice: string;
  status: string;
  submittedAt: string | null;
  acceptedAt: string | null;
  completedAt: string | null;
  receiptId: string | null;
  purchaseOrderId: string | null;
  billOfLadingId: string | null;
  shipmentStatus: string;
  currency: string;
  landedCostId: string | null;
  landedCostNo: string | null;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
}

/** The declaration's own line (the find's own chain — the totals render
 * from the LINES, never a stored parallel figure). */
export interface TradeDeclarationLineRow {
  id: string;
  declarationId: string;
  lineNo: number;
  hsCode: string;
  originCountry: string | null;
  itemId: string | null;
  description: string | null;
  quantity: string | null;
  uom: string | null;
  customsValue: string;
  dutyRate: string;
  dutyAmount: string;
  importVat: string;
  note: string | null;
  noteAr: string | null;
}

/** GET /trade/customs/declarations/:id → the declaration + its lines + the
 * fold's totals (computed at every read — D-06's own law). */
export interface TradeDeclarationFindResult {
  declaration: TradeDeclarationRow;
  lines: readonly TradeDeclarationLineRow[];
  totals: {
    totalCustomsValue: string;
    totalDuty: string;
    totalImportVat: string;
    totalLandedAmount: string;
  };
}

/** GET /trade/customs/hs → the HS starter registry rows (tenant-extensible
 * DATA — a missing HS code is MISSING, never invented). */
export interface TradeHsCodeRow {
  id: string;
  hsCode: string;
  name: string;
  nameAr: string;
  isActive: boolean;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
}

/** GET /trade/transport/bl → the bills of lading register (the B/L IS the
 * shipment's anchor; shipment_status is the tracking fold's driven surface
 * — never writable from the web). */
export interface TradeBlRow {
  id: string;
  blNo: string;
  docType: string;
  carrierName: string;
  portOfLoading: string | null;
  portOfDischarge: string | null;
  containerRefs: readonly string[];
  purchaseOrderId: string | null;
  deliveryNoteId: string | null;
  shipmentStatus: string;
  issuedAt: string;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
}

/** GET /trade/transport/packing-lists → the packing lists register. */
export interface TradePackingListRow {
  id: string;
  plNo: string;
  billOfLadingId: string | null;
  receiptId: string | null;
  lines: readonly Record<string, unknown>[];
  shipmentStatus: string;
  issuedAt: string;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
}

/** GET /trade/shipments/events → the carrier milestone log (the
 * append-only truth; the milestone vocabulary is the fold's own ladder). */
export interface TradeTrackingEventRow {
  id: string;
  billOfLadingId: string;
  declarationId: string | null;
  milestone: string;
  eventAt: string;
  carrierRef: string | null;
  location: string | null;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
}

/** GET /trade/transport/bl/:id → the B/L find's own chain (the B/L + its
 * packing lists + its events — acceptance #8's navigable link). */
export interface TradeBlFindResult {
  bl: TradeBlRow;
  packingLists: readonly TradePackingListRow[];
  events: readonly TradeTrackingEventRow[];
}

/** The risk-hint matrix (the registry row's OWN data rendered AR/EN —
 * zero parallel computation, the API's renderIncotermMatrix output). */
export interface TradeIncotermMatrixHints {
  en: readonly string[];
  ar: readonly string[];
}

/** GET /trade/incoterms → the registry rows with the matrix hints (the
 * selector + the reference page render the same output VERBATIM). */
export interface TradeIncotermRow {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  carriageBySeller: boolean;
  insuranceBySeller: boolean;
  exportClearanceBySeller: boolean;
  importClearanceBySeller: boolean;
  importDutyBySeller: boolean;
  isActive: boolean;
  note: string | null;
  noteAr: string | null;
  matrix: TradeIncotermMatrixHints;
  createdAt: string;
  updatedAt: string;
}

/** GET /trade/bonded/moves → the bonded register rows (the suspended
 * banner's own data source — the EXECUTED IN_BOND moves with their lines
 * feed the stock surface's duty-suspended banners). */
export interface TradeBondedMoveRow {
  id: string;
  moveNo: string;
  moveKind: string;
  fromWarehouseId: string | null;
  toWarehouseId: string | null;
  declarationId: string | null;
  lines: { itemId: string; qty: string; unitCost?: string | null }[];
  status: string;
  executedAt: string | null;
  dutyAmount: string | null;
  releaseRecognizedAt: string | null;
  releaseJournalEntryId: string | null;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
}

/** GET /trade/certificates → the certificate register rows (the frozen
 * snapshot IS the certificate — D-13's print anchor). */
export interface TradeCertificateRow {
  id: string;
  certificateNo: string;
  certType: string;
  billOfLadingId: string | null;
  declarationId: string | null;
  snapshot: Record<string, unknown>;
  issuedAt: string;
  issuedBy: string | null;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
}

/** PHASE-052 (W-48 — T-11): GET /workflow/approvals → the approvals
 * inbox rows — the caller's PENDING work (the current APPROVAL steps
 * assigned to them + the delegation lane's routed rows). The aging
 * figures (`ageHours` · `overdue`) are the DB's own clock's, rendered
 * VERBATIM (zero client-side recomputation — the engine-output law). */
export interface WorkflowApprovalView {
  stepInstanceId: string;
  instanceId: string;
  triggerEntity: "manual_journal" | "purchase_order" | "change_order" | "duty_drawback_claim";
  documentId: string;
  stepOrder: number;
  stepName: string;
  stepNameAr: string;
  dueAt: string | null;
  assignedAt: string;
  overdue: boolean;
  ageHours: number;
  documentNo: string | null;
  amountBase: string;
  currency: string;
  routedFromUserId: string | null;
  routedFromUserName: string | null;
}

/** PHASE-052 (W-48 — T-11): POST /workflow/approvals/:id/act → the
 * quick action's outcome (the act path's own figures — completed ·
 * remaining · completedSteps). */
export interface WorkflowApprovalActOutcome {
  action: "approve" | "reject";
  stepInstanceId: string;
  completed: boolean;
  remaining: number;
  currentStepOrder: number | null;
  completedSteps: number;
}

/** PHASE-052 (W-48 — T-12 — PP-17): GET /workflow/timeline → the
 * document's chain with the FULL step history (state, assignee,
 * delegated_to, acted_at, comment — the frozen history VERBATIM) + the
 * document's own rendering facts. A document with no chain carries
 * instance: null (the detail page's own honest "no chain" state). */
export interface WorkflowTimelineStepRow {
  id: string;
  stepOrder: number;
  stepName: string;
  stepNameAr: string;
  stepType: "APPROVAL" | "NOTIFICATION" | "TASK";
  assigneeUserId: string;
  assigneeName: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "SKIPPED" | "DELEGATED";
  delegatedTo: string | null;
  delegatedToName: string | null;
  actedAt: string | null;
  actedBy: string | null;
  actedByName: string | null;
  comment: string | null;
  dueAt: string | null;
}

export interface WorkflowTimelineView {
  document: {
    docNo: string | null;
    amountBase: string;
    currency: string;
    status: string;
  };
  instance: {
    id: string;
    status: "ACTIVE" | "COMPLETED" | "CANCELLED";
    currentStepOrder: number | null;
    completedAt: string | null;
    definitionName: string;
    definitionNameAr: string;
  } | null;
  steps: readonly WorkflowTimelineStepRow[];
}

/** PHASE-052 (W-48 — T-10): GET /workflow/definitions → the chain
 * editor's register — every definition with its ordered steps (the
 * form-first editor's own data). */
export interface WorkflowDefinitionStepRow {
  id: string;
  stepOrder: number;
  stepType: "APPROVAL" | "NOTIFICATION" | "TASK";
  assigneeRule: "ROLE" | "USER" | "FIELD" | "FORMULA";
  assigneeValue: string;
  conditions: unknown;
  slaHours: number | null;
  name: string;
  nameAr: string;
}

export interface WorkflowDefinitionView {
  id: string;
  name: string;
  nameAr: string;
  triggerEntity: "manual_journal" | "purchase_order" | "change_order" | "duty_drawback_claim";
  triggerEvent: string;
  active: boolean;
  conditions: unknown;
  originPolicyId: string | null;
  steps: readonly WorkflowDefinitionStepRow[];
}

/** PHASE-052 (W-48 — T-12): the drawback claims register rows (the
 * /trade/drawbacks board — the fourth bound detail surface's own
 * register; the claims engine shipped at W-38 (051), the board lands
 * with the web plane so the docDetailPath contract holds). */
export interface TradeDrawbackClaimRow {
  id: string;
  claimNo: string;
  exportDeclarationId: string | null;
  exportBillOfLadingId: string | null;
  claimedAmount: string;
  currency: string;
  status: string;
  submittedAt: string | null;
  decidedAt: string | null;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
}

/** PHASE-052 (W-48 — T-06's web half): GET /workflow/act?token=… → the
 * deep-link preview (the act page's own read — the same
 * decode/expire/actor floors as the act; the awaiting flag is the
 * pointer's own state at read time). */
export interface DeepLinkPreview {
  action: "approve" | "reject";
  stepInstanceId: string;
  stepOrder: number;
  stepName: string;
  stepNameAr: string;
  instanceId: string;
  triggerEntity: "manual_journal" | "purchase_order" | "change_order" | "duty_drawback_claim";
  documentId: string;
  documentNo: string | null;
  amountBase: string;
  currency: string;
  deadline: string;
  awaiting: boolean;
}

/** PHASE-052 (W-47 — T-08, D-11): GET /workflow/tasks → the tasks lane
 * rows (the tasks ARE the step instances — no seventh table): the
 * caller's own PENDING TASK steps on ACTIVE chains, due-first. */
export interface WorkflowTaskView {
  taskStepId: string;
  instanceId: string;
  triggerEntity: "manual_journal" | "purchase_order" | "change_order" | "duty_drawback_claim";
  documentId: string;
  stepOrder: number;
  stepName: string;
  stepNameAr: string;
  dueAt: string | null;
  assignedAt: string;
  documentNo: string | null;
  amountBase: string;
  currency: string;
}

/** PHASE-053 (W-63 — T-12's web half): the persisted close plan per
 * period (GET periods/:id/closing-checklist) — the tenant's own plan
 * with the LIVE overlay (the same latest-run read the PC-04 lock gate
 * uses, surfaced beside the persisted stamp). */
export interface ClosingChecklistRow {
  id: string;
  fiscalPeriodId: string;
  status: "OPEN" | "COMPLETED" | "CANCELLED";
  completedAt: string | null;
  completedBy: string | null;
  description: string | null;
  descriptionAr: string | null;
}

export type ClosingItemKind = "RECONCILIATION" | "REPORT" | "REVIEW" | "CUSTOM";
export type ClosingReconKind =
  | "AR"
  | "AP"
  | "CASH"
  | "BANK_REC"
  | "VAT"
  | "INVENTORY"
  | "GRNI"
  | "WIP"
  | "FIXED_ASSETS"
  | "NOTES";

/** The plan's ordered item — the persisted stamp (VERIFIED with the
 * evidence bag / WAIVED with the mandatory reason / PENDING) with the
 * LIVE reconciliation state beside it (RECONCILIATION items only). */
export interface ClosingChecklistItemView {
  id: string;
  checklistId: string;
  position: number;
  itemKind: ClosingItemKind;
  reconKind: ClosingReconKind | null;
  title: string;
  titleAr: string | null;
  detail: string | null;
  isBlocking: boolean;
  status: "PENDING" | "VERIFIED" | "WAIVED";
  verifiedAt: string | null;
  verifiedBy: string | null;
  evidence: unknown;
  waivedAt: string | null;
  waivedBy: string | null;
  waiveReason: string | null;
  liveState?: "OK" | "BROKEN" | "NOT_RUN";
}

/** GET periods/:id/closing-checklist — the console read's envelope. */
export interface ClosingChecklistView {
  period: FiscalPeriodRow;
  checklist: ClosingChecklistRow;
  items: readonly ClosingChecklistItemView[];
}

/** PHASE-053 (W-63 — T-12's web half): GET closing/group-status — the
 * A-04 orchestration READ (every member's own close state through the
 * per-member coordination scope, the G-70 voucher reads feeding the
 * elimination readiness, the subsidiaries-before-the-parent order —
 * zero cross-tenant writes, advisory only). */
export interface GroupCloseMemberView {
  memberTenantId: string;
  ready: boolean;
  periods: ReadonlyArray<{ name: string; status: string }>;
  checklists: ReadonlyArray<{ periodName: string; status: string }>;
  blockers: readonly string[];
}

export interface GroupCloseVoucherView {
  voucherNo: string;
  status: string;
  counterpartyTenantId: string;
  holderTenantId: string;
}

export interface GroupCloseStatusView {
  group: { id: string; name: string; status: string; baseCurrency: string };
  window: { start: string; end: string };
  members: readonly GroupCloseMemberView[];
  eliminations: { ready: boolean; openVouchers: readonly GroupCloseVoucherView[] };
  parent: {
    ready: boolean;
    periods: ReadonlyArray<{ name: string; status: string }>;
    checklists: ReadonlyArray<{ periodName: string; status: string }>;
    blockers: readonly string[];
  };
  orchestration: ReadonlyArray<{
    step: "MEMBER_CLOSE" | "PARENT_ELIMINATIONS" | "PARENT_CLOSE";
    memberTenantId?: string;
    ready: boolean;
    detail: string;
  }>;
}

// -- PHASE-053 (W-63 — T-13): the accounting boards' own views ------------------

/** GET /accounting/dimensions — the admin's bilingual read face (the
 * names + the optimistic version beside the registry shape; the W-55
 * picker precedent — a presentation read, its shape its own). */
export interface DimensionDefinitionAdminRow {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  kind: "HOT" | "BAG";
  hotSlot: "DEPARTMENT" | "REGION" | "CHANNEL" | "EMPLOYEE" | null;
  values: ReadonlyArray<{ code: string; name: string; nameAr?: string }>;
  status: "ACTIVE" | "INACTIVE";
  version: number;
}

/** GET /accounting/netting/open-items?partnerId= — the dual-role
 * partner's AR/AP open items (the subledger's own grouping + the
 * netting register's remaining — the partial carry's read face). */
export interface NettingOpenItemRow {
  sourceType: string;
  sourceId: string;
  currencyCode: string;
  side: "AR" | "AP";
  carriedBase: string;
  openAmount: string;
  lastEntryDate: string;
  appliedBase: string;
  remainingBase: string;
}

/** The netting document header (the G-69 header figures the engine
 * stamps — arApplied/apApplied, rendered VERBATIM). */
export interface NettingDocumentRow {
  id: string;
  docNo: string;
  partnerId: string;
  entryDate: string;
  fiscalPeriodId: string;
  currencyCode: string;
  exchangeRate: string;
  status: string;
  arApplied: string;
  apApplied: string;
  journalEntryId: string | null;
  description: string | null;
  descriptionAr: string | null;
}

/** One paired application row (side AR or AP against its source
 * document; appliedBase = the portion's CARRIED base — the X-axis). */
export interface NettingApplicationRow {
  id: string;
  nettingDocId: string;
  side: "AR" | "AP";
  sourceType: string;
  sourceId: string;
  appliedAmount: string;
  appliedBase: string;
  exchangeRate: string;
  pairKey: string;
}

/** GET /accounting/netting/documents/:id — the detail read. */
export interface NettingDocumentView {
  document: NettingDocumentRow;
  applications: readonly NettingApplicationRow[];
}

/** The intercompany voucher header (G-70 — the pair's own face:
 * amount/amountBase the engine stamps; correlationKey the CAS pair). */
export interface IcVoucherRow {
  id: string;
  voucherNo: string;
  counterpartyTenantId: string;
  correlationKey: string;
  entryDate: string;
  fiscalPeriodId: string;
  currencyCode: string;
  exchangeRate: string;
  amount: string;
  amountBase: string;
  status: string;
  description: string | null;
  descriptionAr: string | null;
}

/** One trade link row — the counterparty inbox's own face (each side
 * sees its own row; the pair shares the correlation key). */
export interface IcTradeLinkRow {
  id: string;
  correlationKey: string;
  side: "SELLING" | "BUYING";
  counterpartyTenantId: string;
  soId: string | null;
  poId: string | null;
  quantity: string;
  price: string;
  currencyCode: string;
  status: string;
  note: string | null;
}

/** GET /accounting/intercompany/trade/clearance — كشف المقاصة: per
 * entity pair the posted AR side netted against the AP side + the
 * elimination evidence feed (the matched SO↔PO document pairs). */
export interface IcClearanceView {
  groupId: string;
  asOf: string;
  members: readonly string[];
  pairs: ReadonlyArray<{
    correlationKey: string;
    issuerTenantId: string;
    counterpartyTenantId: string;
    apBase: string;
    arBase: string;
    net: string;
  }>;
  totals: { arBase: string; apBase: string; net: string };
  eliminationEvidence: ReadonlyArray<{
    correlationKey: string;
    sellingTenantId: string;
    buyingTenantId: string;
    soId: string | null;
    poId: string | null;
    quantity: string;
    price: string;
    currencyCode: string;
    status: string;
  }>;
}

/** GET /accounting/statements/segments — THE SEGMENT REPORT PICKER's
 * data (the ACTIVE definitions with their registered values; the
 * EMPLOYEE slot's values live in the employees registry — valueSource
 * declares the source). */
export interface SegmentPickerDefinition {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  kind: "HOT" | "BAG";
  hotSlot: string | null;
  valueSource: "REGISTER" | "EMPLOYEES_REGISTRY";
  values: ReadonlyArray<{ code: string; name: string; nameAr?: string }>;
}

/** GET /accounting/statements/books — THE BOOK PICKER's data source
 * (the tenant's two books; IFRS the default — the NULL tag IS the
 * IFRS pillar, no tenant act needed to see IFRS statements). */
export interface AccountingBookRow {
  id: string;
  code: "IFRS" | "ZAKAT";
  name: string;
  nameAr: string;
  isDefault: boolean;
  status: string;
  note: string | null;
}

/** The segment income statement's own line (the presented figure +
 * the YTD companion — the engine's own arithmetic, never recomputed). */
export interface IncomeStatementLineView {
  accountId: string;
  code: string;
  name: string;
  nameAr: string;
  purposeKeys: readonly string[];
  presented: string;
  ytd: string;
  isContra?: boolean;
}

/** GET /accounting/statements/segment-pnl — the segment (or
 * consolidated) income statement. */
export interface SegmentIncomeStatementView {
  revenue: readonly IncomeStatementLineView[];
  cogs: readonly IncomeStatementLineView[];
  expenses: readonly IncomeStatementLineView[];
  totals: {
    grossRevenue: string;
    contraTotal: string;
    netRevenue: string;
    cogsTotal: string;
    grossProfit: string;
    expenseTotal: string;
    netIncome: string;
    ytdNetIncome: string;
  };
  ytdRevenue: string;
  ytdNet: string;
}

/** One indirect-method cash-flow adjustment line. */
export interface CashFlowLineView {
  accountId: string;
  code: string;
  name: string;
  nameAr: string;
  type: string;
  section: "operating" | "investing" | "financing" | "other";
  delta: string;
}

/** GET /accounting/statements/cash-flow — the indirect-method
 * statement (net income ± the sections, tied to the cash Δ — INV-019). */
export interface SegmentCashFlowView {
  netIncome: string;
  operatingAdjustments: readonly CashFlowLineView[];
  investingAdjustments: readonly CashFlowLineView[];
  financingAdjustments: readonly CashFlowLineView[];
  otherAdjustments: readonly CashFlowLineView[];
  totals: {
    netIncome: string;
    operating: string;
    investing: string;
    financing: string;
    other: string;
    computedChange: string;
    actualCashDelta: string;
    difference: string;
  };
}

/** GET /accounting/statements/compare — the one-click period compare:
 * current + prior + the per-line and per-total variance. */
export interface PeriodComparisonView {
  current: SegmentIncomeStatementView;
  prior: SegmentIncomeStatementView;
  variance: {
    totals: {
      grossRevenue: { current: string; prior: string; delta: string };
      contraTotal: { current: string; prior: string; delta: string };
      netRevenue: { current: string; prior: string; delta: string };
      cogsTotal: { current: string; prior: string; delta: string };
      grossProfit: { current: string; prior: string; delta: string };
      expenseTotal: { current: string; prior: string; delta: string };
      netIncome: { current: string; prior: string; delta: string };
    };
    revenue: ReadonlyArray<{
      accountId: string;
      code: string;
      name: string;
      nameAr: string;
      purposeKeys: readonly string[];
      current: string;
      prior: string;
      delta: string;
    }>;
    cogs: ReadonlyArray<{
      accountId: string;
      code: string;
      name: string;
      nameAr: string;
      purposeKeys: readonly string[];
      current: string;
      prior: string;
      delta: string;
    }>;
    expenses: ReadonlyArray<{
      accountId: string;
      code: string;
      name: string;
      nameAr: string;
      purposeKeys: readonly string[];
      current: string;
      prior: string;
      delta: string;
    }>;
  };
}

// -- PHASE-053 (W-63 — T-14): the treasury boards' own views --------------------

/** The cash-flow forecast document header (DRAFT the working document —
 * removable; FINAL the one-way freeze — the variance read's frozen
 * snapshot). */
export interface ForecastRow {
  id: string;
  name: string;
  nameAr: string | null;
  asOf: string;
  horizonEnd: string;
  baseCurrency: string;
  status: string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

/** One forecast line (the three feeds + the MANUAL class; baseAmount =
 * the line's base figure at its own rate). */
export interface ForecastLineRow {
  id: string;
  forecastId: string;
  bucketDate: string;
  sourceKind: string;
  sourceRef: string | null;
  direction: string;
  amount: string;
  currencyCode: string;
  exchangeRate: string;
  baseAmount: string;
  note: string | null;
}

/** GET /treasury/forecasts/:id — the document with the daily buckets
 * (the fold's own walk — inflow/outflow/net per bucket date, the
 * running balance, the discarded count). */
export interface ForecastBucketRow {
  bucketDate: string;
  inflowBase: string;
  outflowBase: string;
  netBase: string;
  cumulativeBase: string;
}

export interface ForecastDetailView {
  document: ForecastRow;
  lines: readonly ForecastLineRow[];
  buckets: readonly ForecastBucketRow[];
  discarded: number;
  openingBase: string;
}

/** GET /treasury/forecasts/:id/variance — the FINAL snapshot vs the
 * cash_movements actuals (per bucket + the totals + the cumulative
 * walk). */
export interface ForecastVarianceView {
  document: ForecastRow;
  rows: ReadonlyArray<{
    bucketDate: string;
    forecastInflowBase: string;
    forecastOutflowBase: string;
    forecastNetBase: string;
    actualInBase: string;
    actualOutBase: string;
    actualNetBase: string;
    varianceBase: string;
  }>;
  totals: {
    forecastNetBase: string;
    actualNetBase: string;
    varianceBase: string;
    openingBase: string;
    forecastCumulativeBase: string;
    actualCumulativeBase: string;
  };
}

/** GET /treasury/cash-position — the daily position drill-down: the
 * per-account face with the per-currency posted balances + the pending
 * in/out planes (the in-flight documents' expected base) + the AR/AP
 * open-items face + the totals. */
export interface CashPositionAccountView {
  id: string;
  name: string;
  nameAr: string | null;
  type: string;
  currencyCode: string;
  status: string;
  postedByCurrency: ReadonlyArray<{ currencyCode: string; balance: string; baseBalance: string }>;
  postedBalance: string;
  postedBase: string;
  pendingIn: {
    plane: "IN";
    dueByAsOf: string;
    baseDueByAsOf: string;
    upcoming: string;
    baseUpcoming: string;
    countDueByAsOf: number;
    countUpcoming: number;
  } | null;
  pendingOut: {
    plane: "OUT";
    dueByAsOf: string;
    baseDueByAsOf: string;
    upcoming: string;
    baseUpcoming: string;
    countDueByAsOf: number;
    countUpcoming: number;
  } | null;
  expectedBase: string;
}

export interface CashPositionView {
  asOf: string;
  baseCurrency: string;
  accounts: readonly CashPositionAccountView[];
  openItems: {
    arOpen: ReadonlyArray<{ currencyCode: string; baseTotal: string; itemCount: number }>;
    apOpen: ReadonlyArray<{ currencyCode: string; baseTotal: string; itemCount: number }>;
  };
  totals: {
    postedBase: string;
    pendingInBase: string;
    pendingOutBase: string;
    expectedBase: string;
    upcomingInBase: string;
    upcomingOutBase: string;
    arOpenBase: string;
    apOpenBase: string;
  };
}

/** The bank-guarantee register row (issue/expiry/margin tracking with
 * the expiry alerts riding the treasury notifications sweep). */
export interface GuaranteeRow {
  id: string;
  guaranteeNo: string;
  kind: string;
  beneficiary: string;
  issuerBank: string;
  issueDate: string;
  expiryDate: string;
  currencyCode: string;
  exchangeRate: string;
  amount: string;
  marginAmount: string;
  status: string;
  releasedAt: string | null;
  note: string | null;
  noteAr: string | null;
  createdAt: string;
  updatedAt: string;
}

/** The vault register row (the safes with the custody assignment). */
export interface VaultRow {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  location: string | null;
  custodianEmployeeId: string | null;
  status: string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

/** One vault transaction (direction IN/OUT with the multi-currency
 * decimal discipline preserved — amount/baseAmount exact strings). */
export interface VaultTransactionRow {
  id: string;
  vaultId: string;
  direction: "IN" | "OUT";
  amount: string;
  currencyCode: string;
  exchangeRate: string;
  baseAmount: string;
  valueDate: string;
  sourceType: string;
  sourceId: string;
  cashAccountId: string | null;
  memo: string | null;
  memoAr: string | null;
  createdAt: string;
}

/** GET /treasury/vaults/:id/balances — the multi-currency cash-box
 * face (per currency per box: amount · baseAmount · movementCount). */
export interface VaultBalanceRow {
  currencyCode: string;
  amount: string;
  baseAmount: string;
  movementCount: number;
}

// -- PHASE-055 (W-91 — T-11, D-15): the public API platform's two settings
// screens' view types (the register rows the boards render VERBATIM — the
// DATA-SLOT law; the sealed/hash columns never leave the server, so these
// shapes are the display faces only).

/** GET /platform/api-keys — the key register row (INV-040: keyHash stripped
 * at the controller; the prefix alone is the display credential). */
export interface ApiKeyRegisterRow {
  id: string;
  keyNo: string;
  keyPrefix: string;
  name: string;
  nameAr: string | null;
  scopes: readonly string[];
  rateLimitTier: "STARTER" | "BUSINESS" | "ENTERPRISE";
  expiresAt: string | null;
  lastUsedAt: string | null;
  status: "ACTIVE" | "REVOKED";
  revokedAt: string | null;
  revokedBy: string | null;
  rotatedTo: string | null;
  description: string | null;
  descriptionAr: string | null;
  createdAt: string;
}

/** POST /platform/api-keys · POST /platform/api-keys/:id/rotate — the
 * SHOW-ONCE result: the raw key/secret exists exactly once, HERE (INV-040 —
 * never persisted, never re-displayed; the board's one-time reveal panel). */
export interface ApiKeyShowOnceResult {
  rawKey: string;
  key: ApiKeyRegisterRow;
}

/** GET /platform/api-keys/:id/usage — the counters' DATA-SLOT read (the
 * tier's effective window pair + the ledger windows, verbatim). */
export interface ApiKeyUsageView {
  keyId: string;
  tier: "STARTER" | "BUSINESS" | "ENTERPRISE";
  limits: { perMinute: number; perHour: number };
  windows: readonly {
    windowStart: string;
    windowSeconds: number;
    callCount: number;
  }[];
}

/** GET /platform/api-keys/:id/allowlist — the exact-IP editor's read. */
export interface ApiKeyAllowlistView {
  keyId: string;
  ips: readonly string[];
}

/** GET /platform/webhooks — the endpoint register row (the sealed triple
 * stripped at the controller; secretRotatedAt alone is the display state). */
export interface WebhookEndpointView {
  id: string;
  endpointNo: string;
  url: string;
  eventTypes: readonly string[];
  status: "ACTIVE" | "DISABLED";
  disabledAt: string | null;
  disabledReason: string | null;
  secretRotatedAt: string | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  description: string | null;
  descriptionAr: string | null;
  createdAt: string;
}

/** POST /platform/webhooks · POST /platform/webhooks/:id/rotate-secret —
 * the SHOW-ONCE signing-secret result (INV-040's own class). */
export interface WebhookSecretShowOnceResult {
  rawSecret: string;
  endpoint: WebhookEndpointView;
}

/** GET /platform/webhooks/:id/deliveries — the delivery-ledger row (the
 * per-endpoint console's history + the payload viewer's own shape). */
export interface WebhookDeliveryRow {
  id: string;
  endpointId: string;
  seq: number;
  eventType: string;
  entityType: string;
  entityId: string;
  payload: Record<string, unknown>;
  attempts: number;
  nextRetryAt: string | null;
  lastAttemptAt: string | null;
  status: "PENDING" | "DELIVERED" | "EXHAUSTED";
  deliveredAt: string | null;
  httpStatus: number | null;
  responseDigest: string | null;
  createdAt: string;
}

/** POST /platform/webhooks/:id/deliveries/:deliveryId/resend — the same
 * row re-fired (the attempts ladder resets; the seq never moves). */
export interface WebhookResendResult {
  resent: string;
  seq: number;
}

// -- PHASE-056 (W-110 — T-15, D-15, dated 2026-12-06): the payments &
// commerce integrations' four web surfaces — the payment-links board, the
// payment webhook console (the provider-events ledger), the commerce
// channels board, and the carriers board. The register rows render
// VERBATIM (the DATA-SLOT law); the credential columns NEVER render (the
// 64-hex link token + the sealed token triple stay server-side — the 055
// sealed-triple law's own class; the payer URL is built server-side as
// the shareable face).

/** GET /billing/payment-links — the link register row (the credential
 * column stripped at the controller; payerUrl is the server-built
 * shareable face of the 64-hex token). */
export interface PaymentLinkView {
  id: string;
  linkNo: string;
  invoiceId: string;
  providerId: "moyasar" | "hyperpay" | "tap" | "paytabs";
  providerRef: string;
  url: string;
  payerUrl: string;
  amount: string;
  currencyCode: string;
  status: "ISSUED" | "PAID" | "EXPIRED" | "CANCELLED" | "REFUNDED";
  expiresAt: string;
  paidAt: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  providerPaymentRef: string | null;
  refundedAt: string | null;
  refundedAmount: string;
  lastDeliveryChannel: "EMAIL" | "WHATSAPP" | "SMS" | null;
  description: string | null;
  descriptionAr: string | null;
  createdAt: string;
  createdBy: string | null;
}

/** POST /billing/payment-links/:id/deliver — the outbox evidence row (the
 * outbox enqueue IS the delivery evidence — the 041 channels' own law). */
export interface PaymentLinkDeliverResult {
  link: PaymentLinkView;
  recipient: string;
  outboundId: string;
}

/** POST /billing/payment-links/:id/refund — the refund outcome (the
 * provider ref + the reversal journal's own join + the link's reflection). */
export interface PaymentRefundOutcome {
  refundId: string;
  refundRef: string;
  journalEntryId: string;
  refundedAmount: string;
  cumulativeRefunded: string;
  linkStatus: "PAID" | "REFUNDED";
}

/** GET /billing/payment-webhook-events — the provider-events ledger row
 * (the W-101 ingestion register, the console's own plane — the payload is
 * the provider's own recorded bytes, rendered VERBATIM in the viewer). */
export interface PaymentProviderEventRow {
  id: string;
  providerId: string;
  providerEventId: string;
  linkId: string | null;
  eventType: string;
  payload: Record<string, unknown>;
  signatureValid: boolean;
  status: "RECEIVED" | "PROCESSED" | "IGNORED" | "REJECTED";
  processedAt: string | null;
  receiptId: string | null;
  errorDetail: string | null;
  createdAt: string;
}

/** GET /integrations/channels — the commerce connection register row (the
 * sealed token triple stripped at the controller — the state-only display
 * law: tokenExpiresAt/tokenRotatedAt alone are the display state; the
 * health columns render VERBATIM — lastCallOk/lastCallAt/lastError, never
 * a fabricated healthy face). */
export interface CommerceChannelView {
  id: string;
  connectionNo: string;
  platform: "salla" | "zid" | "shopify" | "woocommerce";
  storeName: string;
  storeUrl: string | null;
  grantedScopes: readonly string[] | null;
  tokenExpiresAt: string | null;
  tokenRotatedAt: string | null;
  status: "CONNECTED" | "TOKEN_EXPIRED" | "DISCONNECTED" | "ERROR";
  disconnectedAt: string | null;
  disconnectedBy: string | null;
  lastCallOk: boolean;
  lastCallAt: string | null;
  lastError: string | null;
  lastSyncAt: string | null;
  description: string | null;
  descriptionAr: string | null;
  createdAt: string;
  createdBy: string | null;
}

/** The carrier shipment's milestone event (the append-only ledger row —
 * the tracking history is append-once evidence, notifiedAt carries the
 * 041-channel notification's own evidence). */
export interface CarrierShipmentEventRow {
  id: string;
  shipmentId: string;
  milestone: string;
  description: string;
  occurredAt: string;
  raw: Record<string, unknown>;
  notifiedAt: string | null;
  createdAt: string;
}

/** GET /integrations/carriers/shipments?invoiceId= — the shipment register
 * row (the quote preserved VERBATIM — the carrier API's own response
 * bytes; the DATA-SLOT law). */
export interface CarrierShipmentView {
  id: string;
  shipmentNo: string;
  carrier: "aramex" | "smsa" | "dhl";
  invoiceId: string;
  rateQuote: Record<string, unknown>;
  rateAmount: string;
  rateCurrency: string;
  serviceName: string;
  weightGrams: number;
  destinationCountry: string | null;
  trackingNumber: string | null;
  labelUri: string | null;
  status: "QUOTED" | "LABEL_CREATED" | "IN_TRANSIT" | "DELIVERED" | "FAILED" | "CANCELLED";
  deliveredAt: string | null;
  description: string | null;
  descriptionAr: string | null;
  createdAt: string;
  events: readonly CarrierShipmentEventRow[];
}

/** POST /integrations/carriers/shipments/:id/track — the tracking sweep's
 * own outcome (the new milestones joined + the 041-channel notifications'
 * own count; the board re-fetches the per-invoice register for the
 * events view — the sweep's own row carries no events array). */
export interface CarrierTrackResult {
  shipment: Omit<CarrierShipmentView, "events">;
  newEvents: number;
  notified: number;
}

// -- PHASE-057 (W-122 — T-07, D-19; the W-123 drill typing repaired):
// the BI & Analytics builder surfaces ----------------------------------------

/** GET /analytics/datasets — the governed registry catalog read (the
 * dataset/dimension/measure/filter picker — the closed catalog, read-only).
 * The drillRoute carries the registry's own structured declaration (the
 * W-118 controller maps `{ route, param }` verbatim — the W-122 bare-string
 * typing was the gap, repaired at W-123 with the drill-through's landing). */
export interface AnalyticsDatasetView {
  id: string;
  title: { ar: string; en: string };
  description: { ar: string; en: string } | null;
  sourceModule: { ar: string; en: string };
  budget: { maxEstimatedCost: number; statementTimeoutMs: number };
  dimensions: ReadonlyArray<{
    id: string;
    label: { ar: string; en: string };
    dataType: string;
    hierarchyGroup: string | null;
    hierarchyLevel: number | null;
    drillRoute: { route: string; param: string } | null;
  }>;
  measures: ReadonlyArray<{ id: string; label: { ar: string; en: string } }>;
  filters: ReadonlyArray<{
    id: string;
    label: { ar: string; en: string };
    valueType: string;
    operators: readonly string[];
    required: boolean;
    defaultOperator: string;
  }>;
}

/** POST /analytics/query + POST /analytics/reports/:id/run — the executor's
 * wire envelope (the DATA-SLOT law: the board renders the rows VERBATIM,
 * zero client-side recomputation; the money columns render as the wire's
 * numeric strings, never reformatted). */
export interface AnalyticsQueryResultView {
  columns: ReadonlyArray<{
    id: string;
    kind: "dimension" | "measure";
    label: { ar: string; en: string };
    dataType: string;
  }>;
  rows: ReadonlyArray<Record<string, string | number | boolean | null>>;
  rowCount: number;
  estimatedCost: number;
  durationMs: number;
  paramsHash: string;
}

/** GET /analytics/reports — the saved definition row (the builder's own
 * register; the picks are the structured shape ONLY — the raw-SQL ban). */
export interface ReportDefinitionView {
  id: string;
  definitionNo: string;
  name: string;
  nameAr: string | null;
  datasetId: string;
  picks: {
    dimensionIds: readonly string[];
    measureIds: readonly string[];
    filters: ReadonlyArray<{
      filterId: string;
      operator: string;
      values: readonly (string | number | boolean | null)[];
    }>;
    orderBy?: ReadonlyArray<{ fieldId: string; direction: "asc" | "desc" }>;
    limit: number;
  };
  paramDefaults: Record<string, unknown>;
  chartType: "table" | "bar" | "line" | "pie" | "pivot" | "kpi";
  annotations: readonly unknown[];
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

// -- PHASE-057 (W-124 — T-09): the self-service dashboards' wire
// envelopes ---------------------------------------------------------------

/** One widget on the 12-column grid — a report binding or a KPI tile. */
export type DashboardWidgetView =
  | { type: "report"; reportId: string; w: number; x: number; y: number }
  | { type: "kpi"; kpiId: string; w: number; x: number; y: number };

/** GET /analytics/dashboards/catalog — the palette read (the dashboards'
 * OWN viewer-tier read: the saved report definitions + the KPI
 * definitions the widget picker lists). */
export interface DashboardCatalogView {
  reports: ReadonlyArray<{
    id: string;
    definitionNo: string;
    name: string;
    nameAr: string | null;
    chartType: string;
  }>;
  kpis: ReadonlyArray<{
    id: string;
    kpiNo: string;
    key: string;
    name: string;
    nameAr: string | null;
  }>;
}

/** GET /analytics/dashboards/layout — the RESOLVED layout (the axis names
 * the source: the user's own, else the role template's, else the empty
 * grid — never a silent fallback). */
export interface DashboardLayoutView {
  axis: "USER" | "ROLE" | "EMPTY";
  name: string | null;
  widgets: readonly DashboardWidgetView[];
}

/** PUT /analytics/dashboards/layout + the role-template routes — the saved
 * row (the idempotent upsert with the version bump). */
export interface DashboardLayoutRowView {
  id: string;
  name: string;
  ownerUserId: string | null;
  ownerRoleKey: string | null;
  widgets: readonly DashboardWidgetView[];
  isDefault: boolean;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** One materialized snapshot (the sweep's own record — the honest tile
 * reads; the money values render as the wire's numeric strings). */
export interface KpiSnapshotView {
  id: string;
  kpiId: string;
  periodStart: string;
  periodEnd: string;
  value: string | null;
  targetValue: string | null;
  status: string;
  errorDetail: string | null;
  computedAt: string;
}

/** GET /analytics/dashboards/tiles/:kpiId — the KPI tile's honest read:
 * the LATEST materialized snapshot (null when the sweep has not run —
 * NEVER a fabricated zero) + the ascending trend. */
export interface KpiTileView {
  kpi: {
    id: string;
    kpiNo: string;
    key: string;
    name: string;
    nameAr: string | null;
    datasetId: string;
    measureId: string;
    targetValue: string | null;
    direction: string;
    periodGrain: string;
    active: boolean;
  };
  current: KpiSnapshotView | null;
  trend: readonly KpiSnapshotView[];
}

/** POST /analytics/dashboards/widgets/:reportId/run — the report widget's
 * run (the SAME runDefinition the builder board rides: the run ledger row
 * + the verbatim result envelope). */
export interface DashboardWidgetRunView {
  definitionId: string;
  runId: string;
  status: string;
  result: AnalyticsQueryResultView;
}

// -- PHASE-057 (W-125 — T-10): the comparison surface's wire envelopes --

/** One side of the comparison — a re-run of the SAME saved report over its
 * own parameter set (a period, a same-tenant company/branch, or a named
 * WHAT-IF scenario — the label rides the envelope verbatim). */
export interface ComparisonSideResultView {
  label: string;
  runId: string;
  status: string;
  result: AnalyticsQueryResultView;
}

/** One variance cell — the sides' own values VERBATIM (the wire's numeric
 * strings) + the two DECIMAL-SAFE variances (the honest nulls on a
 * missing side or a zero baseline — never a fabricated zero). */
export interface ComparisonVarianceCellView {
  baselineValue: string | number | boolean | null;
  alternateValue: string | number | boolean | null;
  absVariance: string | null;
  pctVariance: string | null;
}

/** One variance row — the dimension-tuple key (the d_ wire aliases joined
 * in the definition's own dimension order) + the per-measure cells. */
export interface ComparisonVarianceRowView {
  rowKey: string;
  cells: Readonly<Record<string, ComparisonVarianceCellView>>;
}

/** POST /analytics/comparisons/run — the side-by-side comparison (the
 * acceptance #8 envelope: both sides' verbatim results + the variance
 * table — every run rides the SAME runDefinition the builder rides). */
export interface ComparisonRunView {
  definitionId: string;
  dimensionIds: readonly string[];
  measureIds: readonly string[];
  baseline: ComparisonSideResultView;
  alternate: ComparisonSideResultView;
  variance: readonly ComparisonVarianceRowView[];
}

/** A note pinned to a comparison side's row (PP-23 — the definition's own
 * annotations register, each entry typed {id, side, rowKey, note}). */
export interface ComparisonAnnotationView {
  id: string;
  side: "BASELINE" | "ALTERNATE";
  rowKey: string;
  note: string;
  createdAt: string;
  createdBy: string | null;
}

// -- PHASE-057 (W-126 — T-11): the export + the shares' wire envelopes --

/** POST /analytics/reports/:id/export — the artifact export (the W-120
 * scheduled-artifact pipeline verbatim: the run rides the same
 * runDefinition, the artifact's sha256 + bytes + the SIGNED download URL
 * ride the response). */
export interface ReportExportView {
  format: "csv" | "xlsx" | "pdf";
  runId: string;
  sha256: string;
  bytes: number;
  key: string;
  url: string;
}

/** The share register's metadata row (the token hash is NEVER exposed —
 * not exposable material; the plaintext rode exactly once). */
export interface ReportShareRowView {
  id: string;
  shareNo: string;
  definitionId: string;
  locale: string;
  expiresAt: string;
  revokedAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** POST /analytics/shares — the issuance: the plaintext token rides
 * EXACTLY ONCE on this response (the 055/056 sealed-token law — the
 * register stores ONLY the SHA-256 hash). */
export interface ShareIssuanceView {
  token: string;
  share: ReportShareRowView;
}

/** GET /api/v1/public/analytics/shares/:token — the anonymous reader's
 * read-only snapshot (the frozen params' re-run under the share's own
 * tenant; the token IS the credential). */
export interface SharedSnapshotView {
  definitionId: string;
  locale: string;
  result: AnalyticsQueryResultView;
}

/** PHASE-057 (W-127 — T-12; D-10): the saved-view register's row — the
 * per-user named URL-filter set (private by default, explicitly
 * shareable; the view only writes the URL, never the board). The
 * currentUserId rides the page's session read so the board marks the
 * own rows without a second fetch. */
export interface SavedViewRowView {
  id: string;
  userId: string;
  surfaceKey: string;
  name: string;
  filters: Record<string, unknown>;
  shared: boolean;
  /** PHASE-062 (W-213 — T-05, D-06): the list plane — the column-chooser
   * state, the multi-column sort order, and the applied-on-entry flag. */
  columns: Record<string, unknown>;
  sort: Array<{ columnId: string; direction: "asc" | "desc" }>;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /analytics/schedules — the schedules register's row (the SC-
 * numbering, the cron axis, the delivery channels, the honest last-run
 * evidence the F-7 closure rides). */
export interface ReportScheduleView {
  id: string;
  scheduleNo: string;
  name: string;
  nameAr: string | null;
  definitionId: string;
  cronExpr: string;
  timezone: string;
  channels: readonly string[];
  emailBodyUrl: boolean;
  whatsappBodyUrl: boolean;
  recipients: readonly unknown[];
  paramSnapshot: Record<string, unknown>;
  format: string;
  locale: string;
  active: boolean;
  nextRunAt: string;
  lastRunAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
  createdAt: string;
}

/** GET /analytics/alerts — the report-alerts register's row (the RA-
 * numbering, the dataset/measure threshold condition, the dedupe
 * window, the honest last-fire evidence). */
export interface ReportAlertView {
  id: string;
  alertNo: string;
  name: string;
  nameAr: string | null;
  datasetId: string;
  measureId: string;
  filters: Record<string, unknown>;
  operator: string;
  /** The wire major-unit numeric string (ADR-0009 — never a float). */
  threshold: string;
  channels: readonly string[];
  recipients: readonly unknown[];
  dedupeWindowMinutes: number;
  active: boolean;
  lastFiredAt: string | null;
  lastValue: string | null;
  createdAt: string;
}

/** POST /analytics/schedules/:id/fire — the manual trigger's honest
 * result (the SAME fire path the sweep rides: the run + the artifact +
 * the 041 dispatch's per-recipient delivery evidence). */
export interface ScheduleFireResultView {
  scheduleId: string;
  runId: string;
  status: "SUCCEEDED" | "FAILED";
  delivery: {
    artifact: { format: string; key: string; sha256: string; bytes: number };
    recipients: readonly {
      userId: string;
      channel: string;
      outboundId: string | null;
      status: string;
      bodyUrl: string | null;
      sentAt: string | null;
      error: string | null;
    }[];
  } | null;
}

/** POST /analytics/alerts/:id/evaluate — the manual evaluation's honest
 * outcome (the SAME eval path the sweep rides). */
export interface AlertEvalOutcomeView {
  alertId: string;
  alertNo: string;
  status: string;
}

// -- PHASE-058 (W-147 — T-14, D-21, dated 2026-12-09): the identity &
// governance web plane's view types (the wire rows VERBATIM — the
// DATA-SLOT law; the identifiers render mono dir=ltr, never translated) --

/** GET /identity/federation/sso — the SSO configuration register's row
 * (the sealed client secret NEVER leaves the server — hasSealedSecret is
 * the state-only display law; the SAML metadata rides the write plane). */
export interface SsoConfigRowView {
  id: string;
  configNo: string;
  name: string;
  nameAr: string | null;
  protocol: "SAML" | "OIDC";
  status: "DRAFT" | "VERIFIED" | "ACTIVE" | "SUSPENDED";
  oidcDiscoveryUrl: string | null;
  oidcClientId: string | null;
  attributeMapping: Record<string, unknown>;
  jitRules: Record<string, unknown>;
  verifiedDomains: readonly string[];
  displayOrder: number;
  hasSealedSecret: boolean;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /identity/federation/scim/tokens — the hashed-at-rest register (the
 * tokenPrefix is the only display fragment; the raw token rides the
 * issuance EXACTLY ONCE — the 055/056 sealed-token law). */
export interface ScimTokenRowView {
  id: string;
  name: string;
  tokenPrefix: string;
  rotatedFrom: string | null;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

/** POST /identity/federation/scim/tokens — the issuance envelope (the raw
 * token shown EXACTLY ONCE). */
export interface ScimIssuanceView {
  token: ScimTokenRowView;
  rawToken: string;
}

/** GET /identity/federation/ldap — the connector profile register (the
 * sealed bind credentials NEVER render — hasSealedCredentials is the
 * state; the sync state rides every row). */
export interface LdapConfigRowView {
  id: string;
  configNo: string;
  name: string;
  nameAr: string | null;
  host: string;
  port: number;
  useLdaps: boolean;
  bindDn: string;
  searchBase: string;
  userFilter: string;
  groupFilters: readonly string[];
  groupRoleMap: Record<string, string>;
  attributeMap: Record<string, string>;
  syncCron: string;
  status: "DRAFT" | "VERIFIED" | "ACTIVE" | "SUSPENDED";
  lastSyncAt: string | null;
  lastSyncStatus: "OK" | "FAILED" | null;
  lastSyncError: string | null;
  hasSealedCredentials: boolean;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /governance/dsr — the data-subject-request register's row (the SLA
 * clocks ride every row; the export artifact + the anonymization evidence
 * render as recorded). */
export interface DsrRowView {
  id: string;
  requestNo: string;
  subjectType: "PARTNER_CONTACT" | "EMPLOYEE" | "USER";
  subjectRef: string;
  subjectEmail: string | null;
  requestType: "ACCESS" | "ERASE" | "PORTABILITY" | "RECTIFICATION";
  status: "INTAKE" | "VERIFIED" | "IN_PROGRESS" | "FULFILLED" | "REJECTED" | "WITHDRAWN";
  identityVerified: boolean;
  legalHold: boolean;
  receivedAt: string;
  verifiedAt: string | null;
  dueAt: string | null;
  fulfilledAt: string | null;
  handlerId: string | null;
  exportArtifact: Record<string, unknown> | null;
  anonymizationEvidence: Record<string, unknown> | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /governance/retention — the retention policy register's row (the
 * last-run/dry-run counts render VERBATIM as the sweep's own record). */
export interface RetentionPolicyRowView {
  id: string;
  policyNo: string;
  entityClass: "partner_contact" | "employee";
  periodMonths: number;
  action: "ANONYMIZE" | "PURGE";
  legalHold: boolean;
  active: boolean;
  lastRunAt: string | null;
  lastRunCounts: Record<string, unknown> | null;
  lastDryRunAt: string | null;
  lastDryRunCounts: Record<string, unknown> | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** POST /governance/retention/:id/dry-run — the preview's honest counts
 * (the sweep's own read, zero client-side recomputation). */
export interface RetentionDryRunView {
  policy: RetentionPolicyRowView;
  counts: Record<string, unknown>;
}

/** POST /governance/retention/:id/run — the run's honest result. */
export interface RetentionRunView {
  policy: RetentionPolicyRowView;
  counts: Record<string, unknown>;
}

/** GET /governance/consent — the consent register's row (the purpose ×
 * channel matrix; the frozen-evidence withdrawal). */
export interface ConsentRowView {
  id: string;
  partnerContactId: string;
  partnerId: string | null;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  purpose: string;
  channel: "EMAIL" | "WHATSAPP" | "SMS";
  grantedAt: string;
  withdrawnAt: string | null;
  evidenceSource: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /governance/audit — the internal-audit register's row (the
 * PROGRAM/ENGAGEMENT/FINDING kinds share the one register). */
export interface AuditRecordRowView {
  id: string;
  recordNo: string;
  kind: "PROGRAM" | "ENGAGEMENT" | "FINDING";
  parentId: string | null;
  title: string;
  titleAr: string | null;
  description: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  programStatus: "PLANNED" | "ACTIVE" | "COMPLETED" | "CANCELLED" | null;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | null;
  findingStatus: "OPEN" | "IN_PROGRESS" | "CLOSED" | null;
  capaRef: string | null;
  targetDate: string | null;
  closedAt: string | null;
  ownerId: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /governance/risk — the risk register's row (the 1..5 likelihood ×
 * impact axes render as recorded, never recomputed into a score). */
export interface RiskEntryRowView {
  id: string;
  riskNo: string;
  category: string;
  title: string;
  titleAr: string | null;
  description: string | null;
  likelihood: number;
  impact: number;
  mitigation: string | null;
  treatment: "MITIGATE" | "ACCEPT" | "TRANSFER" | "AVOID";
  ownerId: string | null;
  reviewCycleDays: number;
  nextReviewAt: string | null;
  status: "OPEN" | "MITIGATED" | "CLOSED";
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /governance/fraud/rules — the fraud rules register's row (the
 * heuristic params render VERBATIM — the deterministic-only law). */
export interface FraudRuleRowView {
  id: string;
  ruleNo: string;
  name: string;
  nameAr: string | null;
  kind: "THRESHOLD" | "DEVIATION";
  target: "GL" | "USER_BEHAVIOR";
  params: Record<string, unknown>;
  scheduleCron: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  active: boolean;
  lastFiredAt: string | null;
  lastEvaluatedAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /governance/fraud/cases — the case queue's row (the investigation
 * states + the disposition render as the engine recorded them). */
export interface FraudCaseRowView {
  id: string;
  caseNo: string;
  ruleId: string;
  subjectType: "USER" | "PARTNER" | "ACCOUNT";
  subjectRef: string;
  summary: string;
  detail: Record<string, unknown>;
  status: "OPEN" | "INVESTIGATING" | "ESCALATED" | "DISPOSED";
  disposition: "SUBSTANTIATED" | "UNSUBSTANTIATED" | "POLICY_ACTION" | "ESCALATED_EXTERNAL" | null;
  assignedTo: string | null;
  openedAt: string;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /governance/sod/rules — the SoD matrix's row (the role-pair
 * conflict rules + the exception entries render as recorded). */
export interface SodExceptionEntryView {
  approverId: string;
  reason: string;
  expiresAt: string;
}

export interface SodRuleRowView {
  id: string;
  ruleNo: string;
  name: string;
  nameAr: string | null;
  roleA: string;
  roleB: string;
  severity: "BLOCKING" | "WARNING";
  description: string | null;
  compensatingControl: string | null;
  exceptions: readonly SodExceptionEntryView[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /governance/signatures — the e-signature request register's row
 * (the 64-hex document hash renders mono; the authority record rides the
 * row — the W-145/W-146 binding's own evidence). */
export interface SignatureRequestRowView {
  id: string;
  requestNo: string;
  docType: "DOCUMENT" | "REPORT_SNAPSHOT";
  docRef: string;
  docLabel: string | null;
  documentHash: string;
  signerType: "USER" | "PARTNER_CONTACT";
  signerUserId: string | null;
  signerPartnerContactId: string | null;
  signerName: string;
  signerEmail: string | null;
  status: "SENT" | "VIEWED" | "SIGNED" | "DECLINED" | "EXPIRED" | "INVALIDATED";
  authorityRuleNo: string | null;
  authorityCheckedAt: string | null;
  authorityOutcome: "PASS" | "REJECTED" | "NOT_APPLICABLE" | null;
  expiresAt: string | null;
  completedAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /governance/signatures/:id — the append-only events ledger (the
 * evidence register — no edit, no delete, the viewer ALONE). */
export interface SignatureEventRowView {
  id: string;
  requestId: string;
  eventKind: "SENT" | "VIEWED" | "SIGNED" | "DECLINED" | "INVALIDATED";
  ip: string | null;
  userAgent: string | null;
  hashVerified: boolean;
  note: string | null;
  createdAt: string;
}

/** GET /governance/authority/rules — the signing-authority matrix's row
 * (the ceiling is the wire's numeric string — never a float). */
export interface AuthorityRuleRowView {
  id: string;
  ruleNo: string;
  roleKey: string;
  documentType: string;
  amountCeiling: string | null;
  currency: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  delegation: Record<string, unknown> | null;
  sourcePolicyRef: string | null;
  active: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** POST /governance/authority/evaluate — the evaluation's verdict (the
 * workflow amount-branching's queryable read — PASS · REJECTED over ·
 * REJECTED on a covered type without a rule · NOT_APPLICABLE on an
 * uncovered type). */
export interface AuthorityEvaluationView {
  outcome: "PASS" | "REJECTED" | "NOT_APPLICABLE";
  ruleNo: string | null;
  ceiling: string | null;
  currency: string | null;
}

/** GET /governance/resolutions — the board-resolutions register's row
 * (the bilingual text + the append-only amendment history VERBATIM). */
export interface ResolutionAmendmentView {
  at: string;
  by: string | null;
  text: string;
}

export interface BoardResolutionRowView {
  id: string;
  resolutionNo: string;
  meetingDate: string;
  title: string;
  titleAr: string | null;
  resolutionText: string;
  resolutionTextAr: string | null;
  effectiveDate: string;
  status: "DRAFT" | "ADOPTED" | "RESIDED";
  attachments: readonly unknown[];
  authorizedTransactions: readonly unknown[];
  amendments: readonly ResolutionAmendmentView[];
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** GET /governance/contracts — the contract-obligations register's row (the
 * closed due/recurrence shape + the penalty pair render as recorded). */
export interface ContractObligationRowView {
  id: string;
  obligationNo: string;
  contractFamily: "SERVICE" | "PURCHASING" | "SUBCONTRACTOR";
  contractRef: string;
  counterpartyRef: string;
  duty: string;
  dutyAr: string | null;
  dueRule: Record<string, unknown>;
  penaltyExposure: string | null;
  penaltyCurrency: string | null;
  evidenceRef: string | null;
  status: "ACTIVE" | "FULFILLED" | "BREACHED" | "TERMINATED" | "EXPIRED";
  nextDueAt: string | null;
  lastAlertAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

// ---------------------------------------------------------------------------
// PHASE-059 (W-162 — T-10): the public status page + the status ops console
// ---------------------------------------------------------------------------

/**
 * GET /public/status — the components axis (the 0198 definer projection's
 * own shape: the PUBLISHED rows only — a dark component never renders).
 */
export interface PublicStatusComponentRow {
  id: string;
  key: string;
  name: string;
  name_ar: string;
  description: string | null;
  description_ar: string | null;
  status: "OPERATIONAL" | "DEGRADED" | "PARTIAL_OUTAGE" | "OUTAGE" | "MAINTENANCE";
  sla_target_pct: string | null;
  uptime_90d: string | null;
  sort_order: number;
}

/** One append-with-stamp timeline entry (the incident's own updates array). */
export interface StatusIncidentUpdateEntry {
  at: string;
  by: string | null;
  status: string | null;
  body: string;
}

/** GET /public/status — the incidents axis (active-first, the 30-slot window). */
export interface PublicStatusIncidentRow {
  id: string;
  incident_no: string;
  component_key: string;
  component_name: string;
  component_name_ar: string;
  severity: "MINOR" | "MAJOR" | "CRITICAL";
  status: "INVESTIGATING" | "IDENTIFIED" | "MONITORING" | "RESOLVED";
  title: string;
  title_ar: string | null;
  impact: string | null;
  impact_ar: string | null;
  resolution_note: string | null;
  resolution_note_ar: string | null;
  updates: StatusIncidentUpdateEntry[];
  started_at: string;
  resolved_at: string | null;
}

/** GET /platform/status/components — the console board's component row. */
export interface StatusComponentConsoleRow {
  id: string;
  key: string;
  name: string;
  nameAr: string;
  description: string | null;
  descriptionAr: string | null;
  status: "OPERATIONAL" | "DEGRADED" | "PARTIAL_OUTAGE" | "OUTAGE" | "MAINTENANCE";
  slaTargetPct: string | null;
  uptime90d: string | null;
  showPublicly: boolean;
  sortOrder: number;
  activeIncidents: number;
}

/** GET /platform/status/incidents — the console board's incident row. */
export interface StatusIncidentConsoleRow {
  id: string;
  incidentNo: string;
  componentId: string;
  componentKey: string;
  componentName: string;
  severity: "MINOR" | "MAJOR" | "CRITICAL";
  status: "INVESTIGATING" | "IDENTIFIED" | "MONITORING" | "RESOLVED";
  title: string;
  titleAr: string | null;
  impact: string | null;
  impactAr: string | null;
  resolutionNote: string | null;
  resolutionNoteAr: string | null;
  updates: StatusIncidentUpdateEntry[];
  startedAt: string;
  resolvedAt: string | null;
  showPublicly: boolean;
}

// ---------------------------------------------------------------------------
// PHASE-059 (W-163 — T-11): the public support portal + the KB + the consoles
// ---------------------------------------------------------------------------

/** GET /public/support/tickets/:token — the requester's thread header. */
export interface SupportThreadHeaderRow {
  id: string;
  ticket_no: string;
  requester_email: string;
  requester_name: string;
  category: string;
  priority: string;
  status: string;
  subject: string;
  locale: string;
  created_at: string;
  resolved_at: string | null;
  closed_at: string | null;
}

/** GET /public/support/tickets/:token — one append-only thread message. */
export interface SupportThreadMessageRow {
  id: string;
  sender: "REQUESTER" | "AGENT";
  sender_display: string;
  body: string;
  created_at: string;
}

/** The submission response (the show-once thread token). */
export interface SupportSubmissionResult {
  ticketNo: string;
  threadToken: string;
}

/** GET /public/support/kb — the published bilingual articles list row. */
export interface PublicKbArticleRow {
  id: string;
  slug: string;
  title: string;
  title_ar: string;
  category: string;
  tags: string[];
  helpful_count: number;
  view_count: number;
  published_at: string;
}

/** GET /public/support/kb/:slug — the published article body. */
export interface PublicKbArticleBodyRow extends PublicKbArticleRow {
  body: string;
  body_ar: string;
}

/** GET /platform/support/tickets — the agent board's ticket row. */
export interface SupportTicketConsoleRow {
  id: string;
  ticketNo: string;
  requesterEmail: string;
  requesterName: string;
  tenantId: string | null;
  category: string;
  priority: string;
  status: string;
  subject: string;
  assignedTo: string | null;
  assigneeName: string | null;
  locale: string;
  firstResponseAt: string | null;
  lastReplyAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  messageCount: number;
}

/** The console thread message row (the agent's own axes). */
export interface SupportConsoleMessageRow {
  id: string;
  sender: "REQUESTER" | "AGENT";
  platformUserId: string | null;
  senderName: string | null;
  body: string;
  attachments: unknown;
  viaEmail: boolean;
  senderIp: string | null;
  userAgent: string | null;
  createdAt: string;
}

/** GET /platform/kb/articles — the authoring board's article row. */
export interface KbArticleConsoleRow {
  id: string;
  slug: string;
  title: string;
  titleAr: string;
  category: string;
  tags: string[];
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  authorId: string | null;
  authorName: string | null;
  publishedAt: string | null;
  archivedAt: string | null;
  helpfulCount: number;
  viewCount: number;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// PHASE-059 (W-164 — T-12, D-13): the tenant plane's system-health panel
// (SESSION_ROUTES — the BR-039 derived-only payload: every tenant member
// reads their own aggregate; NO permission key, NO platform leak)
// ---------------------------------------------------------------------------

/** GET /tenancy/system-health — one queue's honest vitals (the platform's
 * own aggregate — NO payload axes, NO tenant axes, NO per-tenant
 * breakdowns). */
export interface HealthQueueRow {
  name: string;
  /** The pending depth: created + retry (the waiting backlog). */
  pending: number;
  /** The in-flight count. */
  active: number;
  /** The dead-letter-facing failure count. */
  failed: number;
  /** THE LAG: the age in seconds of the oldest pending job — null when
   * the queue carries no pending work. */
  oldestPendingSeconds: number | null;
}

/** GET /tenancy/system-health — one ACTIVE published incident notice
 * (the tenant-relevant subset of the 0198 public-lane row). */
export interface HealthIncidentRow {
  id: string;
  incidentNo: string;
  componentKey: string;
  componentName: string;
  componentNameAr: string;
  severity: string;
  status: string;
  title: string;
  titleAr: string | null;
  startedAt: string;
}

/** GET /tenancy/system-health — one utilization band (the caller's own
 * axis — used/limit/pct). */
export interface HealthQuotaBandRow {
  axis: string;
  used: number;
  limit: number;
  pct: number;
}

/** GET /tenancy/system-health — the own-quota arm (null when the
 * caller's tenant carries no provisioned row — the honest absent shape). */
export interface HealthQuotaArm {
  bands: HealthQuotaBandRow[];
  warningThresholdPct: number;
  overagePolicy: "BLOCK" | "WARN";
  lastSweepAt: string | null;
}

/** GET /tenancy/system-health — the panel's ONE derived payload. */
export interface SystemHealthPayload {
  queues: HealthQueueRow[];
  incidents: HealthIncidentRow[];
  quotas: HealthQuotaArm | null;
}

// ─── PHASE-060 (W-176 — T-03): the opportunity pipeline wire rows ───

/** The pipeline stage row (the 0201 register — the store's StageRow). */
export interface PipelineStageWireRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  name: string;
  nameAr: string | null;
  position: number;
  kind: "OPEN" | "WON" | "LOST";
  probabilityDefault: number;
  isActive: boolean;
  note: string | null;
  noteAr: string | null;
}

/** The opportunity row (the store's OpportunityRow — the stage join
 * carries the closed-set derivation on every read). */
export interface OpportunityWireRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  title: string;
  titleAr: string | null;
  stageId: string;
  partnerId: string | null;
  ownerUserId: string | null;
  sourceLeadId: string | null;
  value: string;
  currencyCode: string;
  probabilityOverride: number | null;
  expectedCloseDate: string | null;
  closedAt: string | null;
  lostReason: string | null;
  note: string | null;
  noteAr: string | null;
  stageKind: "OPEN" | "WON" | "LOST";
  stageName: string | null;
  stageProbability: number | null;
}

/** The weighted pipeline row (INV-043's shared derivation — the board
 * header renders these verbatim, never a client-side recomputation). */
export interface WeightedPipelineWireRow {
  stageId: string;
  stageName: string | null;
  opportunityCount: number;
  totalValue: string;
  weightedValue: string;
}

// ─── PHASE-060 (W-185 — T-12): the sales forecasting wire rows (D-13) ───

/** The current forecast read: the weighted pipeline (INV-043's shared
 * derivation) + the trailing-3-closed-months baseline, side by side. */
export interface CurrentForecastWire {
  weighted: string;
  baseline: string;
  baselineMonths: readonly {
    month: string;
    netTotal: string;
    invoiceCount: number;
  }[];
  baselineFrom: string;
  baselineTo: string;
  openOpportunityCount: number;
}

/** The per-period snapshot row (the 0202 append-only register). */
export interface ForecastSnapshotWireRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  periodYear: number;
  periodMonth: number | null;
  weightedValue: string;
  baselineValue: string;
  opportunityCount: number;
  snapshotAt: string;
  note: string | null;
  noteAr: string | null;
}

// ─── PHASE-060 (W-177 — T-04): the campaigns + the ROI wire rows ───

/** The campaign row (the 0201 register — the store's CampaignRow). */
export interface CampaignWireRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  name: string;
  nameAr: string | null;
  status: "DRAFT" | "ACTIVE" | "COMPLETED" | "CANCELLED";
  startsOn: string | null;
  endsOn: string | null;
  channelId: string | null;
  note: string | null;
  noteAr: string | null;
}

/** The attribution member row (the LEAD|PARTNER register — the store's
 * CampaignMemberRow). */
export interface CampaignMemberWireRow {
  id: string;
  createdAt: string;
  campaignId: string;
  memberType: "LEAD" | "PARTNER";
  leadId: string | null;
  partnerId: string | null;
  joinedAt: string;
  note: string | null;
}

/** The memo cost row (the register — never auto-posted; the store's
 * CampaignCostRow). */
export interface CampaignCostWireRow {
  id: string;
  createdAt: string;
  campaignId: string;
  incurredOn: string;
  amount: string;
  currencyCode: string;
  category: string | null;
  note: string | null;
  noteAr: string | null;
}

/** The ROI read (D-04's attribution window law: the POSTED invoices of
 * the member partners ∪ the lead-converted partners inside [starts_on,
 * ends_on + 30 days] versus Σ costs; roiPercent NULL when the costs are
 * 0 — the honest division guard, never an Infinity). */
export interface CampaignRoiWireRow {
  campaignId: string;
  memberCount: number;
  attributedRevenue: string;
  totalCost: string;
  roiPercent: string | null;
  attributedInvoiceCount: number;
}

// ─── PHASE-060 (W-178 — T-05): the territories + the targets wire rows ───

/** The territory row (the 0202 §2 register — the store's TerritoryRow). */
export interface TerritoryWireRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  code: string;
  name: string;
  nameAr: string | null;
  parentId: string | null;
  ruleNote: string | null;
  ruleNoteAr: string | null;
  isActive: boolean;
  note: string | null;
  noteAr: string | null;
}

/** The assignment window row (the 0202 §3 register — the store's
 * TerritoryAssignmentRow). */
export interface TerritoryAssignmentWireRow {
  id: string;
  createdAt: string;
  territoryId: string;
  partnerId: string | null;
  userId: string | null;
  validFrom: string;
  validTo: string | null;
  note: string | null;
  noteAr: string | null;
}

/** The sales-target row (the 0202 §1 register — the store's
 * SalesTargetRow). */
export interface SalesTargetWireRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  targetKind: "REP" | "TEAM" | "TERRITORY";
  targetUserId: string | null;
  targetTerritoryId: string | null;
  teamLabel: string | null;
  periodYear: number;
  periodMonth: number | null;
  amount: string;
  currencyCode: string;
  note: string | null;
  noteAr: string | null;
}

/** The vs-actual row (D-05's read — the actual through the 057 dataset
 * law; the honest N/A records ride naReason: REP_LANE_UNRESOLVED (the
 * email bridge found no rep row) + TEAM_ACTUAL_UNAVAILABLE (the HR
 * team register absent from the base)). */
export interface TargetVsActualWireRow {
  targetId: string;
  targetKind: "REP" | "TEAM" | "TERRITORY";
  targetUserId: string | null;
  targetTerritoryId: string | null;
  teamLabel: string | null;
  periodYear: number;
  periodMonth: number | null;
  amount: string;
  currencyCode: string;
  actualAmount: string | null;
  actualInvoiceCount: number | null;
  achievementPercent: string | null;
  naReason: string | null;
  drillRoute: string | null;
}

// -- PHASE-060 (W-180 — T-07, D-08): the contract price agreements + the
// resolution engine's probe (the wire rows the /pricing/agreements console
// renders; the trace is the engine's full breadcrumb).

export interface PriceAgreementWireRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  agreementNo: string;
  partnerId: string | null;
  customerTierId: string | null;
  itemId: string;
  salesChannelId: string | null;
  unitPrice: string;
  currencyCode: string;
  validFrom: string;
  validTo: string | null;
  minQty: string;
  maxQty: string | null;
  priority: number;
  status: "DRAFT" | "ACTIVE" | "EXPIRED" | "CANCELLED";
  note: string | null;
  noteAr: string | null;
}

/** One breadcrumb step (D-08: each layer's candidate + the rejection). */
export interface PriceResolutionTraceStep {
  // PHASE-060 (W-181 — T-08, D-09): the FORMULA layer joins the ladder's
  // vocabulary (D-08's own level 3).
  layer: "AGREEMENT" | "CHANNEL_PRICE" | "FORMULA" | "CUSTOMER_LIST" | "TIER_LIST" | "BASE_PRICE";
  outcome: "WIN" | "SKIP";
  unitPrice: string | null;
  reason: string;
}

/** The resolve probe's result (D-08's full ladder). */
export interface ResolvedPriceWireRow {
  unitPrice: string;
  source: string;
  priceListId: string | null;
  agreementId: string | null;
  trace: readonly PriceResolutionTraceStep[];
}

// -- PHASE-060 (W-182 — T-09, D-10): the governed sales-channel registry
// (the wire rows the /pricing/channels console renders).

export interface SalesChannelWireRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  code: string;
  name: string;
  nameAr: string | null;
  priceListId: string | null;
  isActive: boolean;
  note: string | null;
  noteAr: string | null;
}

// -- PHASE-060 (W-187 — T-14, D-15): the partner credit-scoring console
// (the wire rows the /partners/credit surface renders — the 0205
// append-only score register + the 039 credit-risk profile join).

/** The credit-score register row (the latest score per partner + the
 * partner's own 039 credit-risk profile — the store's CreditRegisterRow). */
export interface CreditScoreRegisterWireRow {
  id: string;
  tenantId: string;
  partnerId: string;
  score: number;
  scoreClass: "A" | "B" | "C" | "D";
  factors: {
    onTimeRatio: number | null;
    invoiced: string;
    settled: string;
    settledOnTime: string;
    openArBase: string;
    creditLimitBase: string | null;
    exposureRatio: number | null;
    aging: {
      current: string;
      d1_30: string;
      d31_60: string;
      d61_90: string;
      over90: string;
    };
    weights?: Record<string, unknown>;
    triggers?: readonly string[];
  };
  computedAt: string;
  computedBy: string | null;
  reviewTaskId: string | null;
  note: string | null;
  noteAr: string | null;
  partnerCode: string;
  partnerName: string;
  partnerNameAr: string | null;
  creditScoreClass: "A" | "B" | "C" | "D" | null;
  creditLimit: string | null;
  nextCreditReviewAt: string | null;
}

/** The append-only score row (the history read — the store's CreditScoreRow). */
export interface CreditScoreWireRow {
  id: string;
  tenantId: string;
  partnerId: string;
  score: number;
  scoreClass: "A" | "B" | "C" | "D";
  factors: CreditScoreRegisterWireRow["factors"];
  computedAt: string;
  computedBy: string | null;
  reviewTaskId: string | null;
  note: string | null;
  noteAr: string | null;
}

/** The compute act's outcome (the derivation verbatim + the trigger
 * laws' results — the row the console refreshes with). */
export interface CreditComputeWireRow {
  score: CreditScoreWireRow;
  derivation: {
    score: number;
    scoreClass: "A" | "B" | "C" | "D";
    factors: CreditScoreRegisterWireRow["factors"];
  };
  reviewTaskId: string | null;
  classFlipped: boolean;
}

/** The bounded sweep's outcome. */
export interface CreditSweepWireRow {
  asOf: string;
  scanned: number;
  scored: number;
  triggers: number;
  flips: number;
}

// -- PHASE-060 (W-188 — T-15, D-09): the price-list formula-rules console
// (the /pricing/rules surface — the W-181 API's own web plane, the
// remaining screen of the wave ledger's own row).

/** The formula rule row (the 0203 register — the store's PriceRuleRow). */
export interface PriceRuleWireRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  priceListId: string;
  itemId: string | null;
  itemCategoryId: string | null;
  ruleKind: "COST_PLUS_MARGIN" | "FIXED_MARKUP";
  marginPercent: string | null;
  markupAmount: string | null;
  rounding: "NONE" | "UP" | "DOWN" | "NEAREST";
  roundingPrecision: number;
  position: number;
  isActive: boolean;
  note: string | null;
  noteAr: string | null;
}

/** The preview probe's outcome (D-09's parity law — the SAME derivation
 * the resolution engine freezes into the quote/order line). */
export type PriceRulePreviewWireRow =
  | {
      matched: true;
      ruleId: string;
      cost: string;
      unitPrice: string;
      rule: PriceRuleWireRow;
    }
  | { matched: false; reason: string };

// -- PHASE-061 (W-203 — T-13, D-14): the POS & Retail depth consoles' own
// rows (the /pos/loyalty + /pos/gift-cards surfaces — the W-194/W-195/
// W-196 APIs' own web planes; every row renders verbatim, the DATA-SLOT
// law — zero client-side recomputation).

/** GET /pos/loyalty/programs rows (the 0212 register — the W-194 store). */
export interface LoyaltyProgramRow {
  id: string;
  name: string;
  nameAr: string | null;
  code: string;
  earnKind: "PER_AMOUNT" | "PER_ITEM";
  earnPointsPerUnit: string;
  earnUnitAmount: string;
  expiryDays: number | null;
  valuationRate: string;
  tiers: { name: string; thresholdPoints: number; discountPercent?: number }[] | null;
  isActive: boolean;
  note: string | null;
  noteAr: string | null;
}

/** GET /pos/loyalty/accounts rows (the 0212 register — exactly-one
 * ACTIVE per (program, partner); the tier + outstanding points are
 * DERIVED reads, never stored copies). */
export interface LoyaltyAccountRow {
  id: string;
  programId: string;
  partnerId: string;
  enrolledAt: string;
  status: "ACTIVE" | "SUSPENDED";
  note: string | null;
}

/** GET /pos/loyalty/accounts/:id rows (the APPEND-ONLY 0212 ledger —
 * EARN/REDEEM/EXPIRE/ADJUST with the balance_after stamps + the
 * source-document links, G-77's own evidence). */
export interface LoyaltyLedgerRow {
  id: string;
  accountId: string;
  programId: string;
  partnerId: string;
  kind: "EARN" | "REDEEM" | "EXPIRE" | "ADJUST";
  points: number;
  balanceAfter: number;
  sourceType: "POS_SALE" | "INVOICE" | "SWEEP" | "ADMIN";
  sourceId: string | null;
  valuation: string | null;
  earnedOn: string | null;
  expiresOn: string | null;
  sweepBatchId: string | null;
  note: string | null;
  createdAt: string;
}

/** GET /pos/gift-cards/cards rows (the 0213 register — INV-044's own
 * substrate; the balance >= 0 floor of last resort). */
export interface GiftCardRow {
  id: string;
  code: string;
  name: string | null;
  nameAr: string | null;
  initialAmount: string;
  balance: string;
  currencyCode: string;
  expiresOn: string | null;
  status: "ACTIVE" | "EXPIRED" | "VOID";
  activatedAt: string | null;
  partnerId: string | null;
  note: string | null;
  noteAr: string | null;
}

/** GET /pos/gift-cards/cards/:id/ledger rows (the APPEND-ONLY 0213
 * ledger — ISSUE/TOP_UP/REDEEM/EXPIRE/VOID/REVERSAL with the reversal
 * links, INV-044's own evidence register). */
export interface GiftCardLedgerRow {
  id: string;
  cardId: string;
  kind: "ISSUE" | "TOP_UP" | "REDEEM" | "EXPIRE" | "VOID" | "REVERSAL";
  amount: string;
  balanceAfter: string;
  sourceType: "POS_SALE" | "SWEEP" | "ADMIN";
  sourceId: string | null;
  reversedTransactionId: string | null;
  reversalReason: string | null;
  sweepBatchId: string | null;
  note: string | null;
  createdAt: string;
}

/** GET /pos/gift-cards/liability (W-203 — D-14's liability read): the
 * G-78 GL-vs-register tie — the GIFT_CARD_LIABILITY GL balance versus
 * Σ the ACTIVE cards' outstanding balances, with the tie flag (the
 * SAME derivation the period-close golden + the report assert). */
export interface GiftCardLiabilityTieRow {
  glSide: string;
  registerSide: string;
  tied: boolean;
}

/**
 * PHASE-062 (W-212 — T-04, D-05): the bulk operations job view (the
 * 0221 register's row, camelCase per the store's SELECT aliases) —
 * the panel's live-progress poll (GET /ux/bulk-operations/:id) and
 * the history list (GET /ux/bulk-operations).
 */
export interface BulkOperationJobView {
  id: string;
  createdBy: string;
  op: string;
  surfaceKey: string;
  targetIds: string[];
  params: Record<string, unknown>;
  status: "pending" | "running" | "completed" | "completed_with_errors" | "cancelled";
  progressDone: number;
  progressTotal: number;
  results: Array<{ id: string; ok: boolean; error?: string }>;
  undoOf: string | null;
  error: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
}

// -- PHASE-062 (W-224 — T-18; R-13): the maps plane's wire types ---------------

/** GET /ux/maps/config → the map tile provider's disclosure (the
 * PROVIDER-PORT law: env-derived deployment data only, never a tenant
 * row; tileUrl null → the web map degrades to the list view honestly). */
export interface MapsConfigView {
  tileUrl: string | null;
  attribution: string;
  maxZoom: number;
}

/** GET /ux/maps/route-points → a geocoded customer point with its
 * route composition (routeId null when the customer rides no route —
 * the location overlay stands alone). */
export interface MapPointRow {
  partnerId: string;
  code: string | null;
  name: string;
  nameAr: string | null;
  lat: number;
  lng: number;
  routeId: string | null;
  routeCode: string | null;
  routeName: string | null;
  routeOrder: number | null;
}

/** The route-points composition (the map board's one read): the
 * geocoded points + the without-location disclosure (a customer
 * without coordinates is NEVER plotted, never a guessed position). */
export interface MapPointsView {
  points: MapPointRow[];
  withoutLocation: number;
}

// -- PHASE-063 (W-236 — T-06, DF-02): the season packs surface types -----------

/** The season kinds (the 0229 CHECK re-expressed at the view seam). */
export type SeasonKind = "ramadan" | "hajj" | "eid" | "custom";

/** The pack lifecycle (draft → active → archived, the frozen machine
 * with NO way back — the board's own action gating renders it). */
export type SeasonStatus = "draft" | "active" | "archived";

/** GET/POST localization/season-packs → rows (the seasonal register's
 * own projection: the kind, the Gregorian window, the budget-template
 * payload, the 7-entry weekly shift pattern, the frozen lifecycle
 * state, and the demand-profile count). */
export interface SeasonPackView {
  id: string;
  name: string;
  nameAr: string | null;
  kind: SeasonKind;
  windowStart: string;
  windowEnd: string;
  budgetTemplate: { lines: readonly { accountId: string; amount: string }[] };
  shiftPattern: readonly (string | null)[];
  status: SeasonStatus;
  note: string | null;
  noteAr: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  profileCount: number;
}

/** GET localization/season-packs/:id/demand-profiles → rows (the 043
 * feed's own authoring register — one profile per (pack, item)). */
export interface SeasonDemandProfileView {
  id: string;
  packId: string;
  itemId: string;
  itemSku: string;
  itemName: string;
  itemNameAr: string | null;
  upliftPct: string;
  demandFactor: string | null;
  note: string | null;
  noteAr: string | null;
  version: number;
}

/** GET localization/season-windows?kind=&ah= — the Hijri window
 * DERIVATION read (the Umm al-Qura single source; the create form's
 * picker). The REQUIRES_VERIFICATION disclosure rides the payload
 * VERBATIM (the tabular approximation can diverge from official
 * moon-sighting announcements near month boundaries). */
export interface SeasonWindowSuggestion {
  kind: SeasonKind;
  ah: number;
  startIso: string;
  endIso: string;
  lengthDays: number;
  source: "umm-alqura-tabular";
  hijriMonth: { ah: number; month: number; nameEn: string; nameAr: string };
  requiresVerification: true;
  noteEn: string;
  noteAr: string;
}

/** POST localization/season-packs/:id/budget → the seasonal budget
 * MATERIALIZATION result (a REAL DRAFT budget through the existing
 * budgeting planes — the code the owner opens in the workspace). */
export interface SeasonBudgetMaterialized {
  budgetId: string;
  code: string;
  lineCount: number;
  yearTotal: string;
}

/** POST localization/season-packs/:id/shift-pattern → the seasonal
 * shift APPLY result (the 045 roster engine's own stats — cells
 * written, MANUAL cells preserved, window days). */
export interface SeasonShiftApplied {
  cellsWritten: number;
  manualPreserved: number;
  days: number;
}

// -- PHASE-063 (W-239 — T-09, DF-10): the islamic finance surface types ---------

/** The instrument structures (the 0230 CHECK re-expressed at the view
 * seam — a murabaha cost-plus-disclosed-markup template or a tawarruq
 * commodity-deferred-sale template). */
export type IslamicFinanceStructure = "murabaha" | "tawarruq";

/** The product-template lifecycle (the template board's own machine:
 * active → retired, never back — a retired template never authors). */
export type IslamicFinanceProductStatus = "active" | "retired";

/** The contract lifecycle (the frozen machine whose ONLY draft →
 * active entry is the POSTING act — the SoD stamps land with the
 * journal; completed lands when the last installment settles;
 * cancelled is the draft abort alone — an active contract's journals
 * reverse through the standing engine, never a register flip). */
export type IslamicFinanceContractStatus = "draft" | "active" | "completed" | "cancelled";

/** The installment lifecycle (the deferred schedule register's own
 * states, the 0230 CHECK re-expressed). */
export type IslamicFinanceInstallmentStatus =
  | "scheduled"
  | "due"
  | "paid"
  | "waived"
  | "cancelled";

/** GET/POST localization/islamic-finance/products → rows (the
 * instrument-template register's own projection: the structure + the
 * THREE pairwise-distinct designated account refs — the cost account,
 * the markup-receivable account, the Islamic-finance-profit account —
 * G-79's own shape at the view seam). */
export interface IslamicFinanceProductView {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  structure: IslamicFinanceStructure;
  costAccountId: string;
  markupReceivableAccountId: string;
  profitAccountId: string;
  status: IslamicFinanceProductStatus;
  note: string | null;
  noteAr: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** GET/POST localization/islamic-finance/contracts → rows (the customer
 * financing register's own projection: the derived-schedule inputs,
 * the SoD stamps (created_by the authoring anchor · posted_by/posted_at
 * the poster's own proof), and the product's structure carried with
 * the row — the board renders the register without a second join). */
export interface IslamicFinanceContractView {
  id: string;
  contractNo: string;
  customerId: string;
  customerName: string;
  customerNameAr: string | null;
  productId: string;
  productCode: string;
  productStructure: IslamicFinanceStructure;
  costAmount: string;
  markupAmount: string;
  installmentCount: number;
  startDate: string;
  status: IslamicFinanceContractStatus;
  createdBy: string | null;
  postedBy: string | null;
  postedAt: string | null;
  note: string | null;
  noteAr: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** GET localization/islamic-finance/contracts/:id/installments → rows
 * (the deferred schedule's own projection: the monthly-anniversary due
 * dates, the cost/markup/total split with the murabaha identity per
 * installment (total = cost + markup — the 0230 CHECK), the register
 * states, and the settle act's paid_on stamp). */
export interface IslamicFinanceInstallmentView {
  id: string;
  contractId: string;
  seqNo: number;
  dueDate: string;
  totalAmount: string;
  costAmount: string;
  markupAmount: string;
  status: IslamicFinanceInstallmentStatus;
  paidOn: string | null;
  note: string | null;
  noteAr: string | null;
  version: number;
}

/** GET localization/jofotara/gate → the stub's own honest status
 * record (the ONLY status surface while the GATE law holds — the
 * api's JofotaraGateRecord mirrored verbatim: the four unmet gate
 * items, the owner-driven live-integration path, the gate law; the
 * status vocabulary is DRAFTED/REFUSED only, BR-061). */
export interface JofotaraGateRecord {
  adapterId: string;
  countryCode: string;
  regimeVerified: false;
  status: "DRAFTED" | "REFUSED";
  unmetGateItems: readonly string[];
  liveIntegrationPath: readonly string[];
  gateLaw: string;
}

/**
 * PHASE-065 (W-269 — T-02): the referral card's own view shapes —
 * GET /tenancy/referral → data (the tenant's own code board + the credit
 * balance fold + the recent ledger history; the append-only ledger's
 * grant rows are positive, the application rows negative — the balance is
 * the SUM, never a mutated column; D-07/D-08).
 */
export interface ReferralCodeView {
  id: string;
  tenantId: string;
  code: string;
  label: string | null;
  status: "ACTIVE" | "RETIRED";
  maxRedemptions: number | null;
  redemptionCount: number;
  createdAt: string;
}

export interface RewardCreditView {
  id: string;
  tenantId: string;
  amount: string;
  currencyCode: string;
  sourceType: "REFERRAL_GRANT" | "INVOICE_APPLICATION";
  sourceReferralCode: string | null;
  attributedTenantId: string | null;
  appliedInvoiceId: string | null;
  grantedBy: string | null;
  note: string | null;
  createdAt: string;
}

export interface ReferralSummaryData {
  codes: readonly ReferralCodeView[];
  balance: string;
  history: readonly RewardCreditView[];
}

// -- the partner portal (PHASE-065 W-271 — T-04, D-09/D-10) -----------

/** The reseller's own white-label brand (the 0242 partner_accounts
 * column — the 062 tenant_branding shape precedent: a color or a
 * logo). */
export interface PartnerBrandView {
  readonly primaryColor: string | null;
  readonly logoUrl: string | null;
  readonly tagline: string | null;
}

/** The partner's own identity tuple (GET /partner/me). */
export interface PartnerMeView {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly contactName: string | null;
  readonly contactEmail: string;
  readonly marginPercent: string;
  readonly status: string;
  readonly brand: PartnerBrandView | null;
}

/** ONE consented attributed-tenant row on the board — name/plan/stage/
 * health ONLY (the 0241 consent-gated projection's own shape; NO
 * business data exists in the wire by construction). */
export interface PartnerPortalTenantRow {
  readonly tenantName: string;
  readonly planKey: string | null;
  readonly lifecycleStage: string | null;
  readonly healthBand: string | null;
  readonly consentGrantedAt: string | null;
}

/** The tenants board (GET /partner/tenants): the consented rows + the
 * unconsented COUNT (a number ONLY — no data about the unconsented
 * tenants, the honest reseller UX). */
export interface PartnerTenantsBoardView {
  readonly tenants: readonly PartnerPortalTenantRow[];
  readonly unconsentedCount: number;
}

/** One commission statement row (GET /partner/statements — statements,
 * never payouts; the API's canonical numeric strings). */
export interface PartnerStatementView {
  readonly id: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly attributedRevenue: string;
  readonly marginPercent: string;
  readonly commissionAmount: string;
  readonly currencyCode: string;
  readonly status: "DRAFT" | "FINAL";
  readonly computedAt: string | null;
}

// -- the growth-plane consoles (PHASE-065 W-281 — T-14, D-12) -----------
// The operator's own two console boards: the referrals register (the
// 0248 cross-tenant projection) and the partner program console (the
// W-270 API's own web seat).

/**
 * One row on the referrals console's CROSS-TENANT register
 * (GET /platform/growth/referrals — the 0248 definer projection's own
 * shape: every code row across the fleet with the referrer tenant's
 * own credit-balance fold — the append-only ledger's SUM, never a
 * mutated balance column; the API's canonical numeric string).
 */
export interface ReferralConsoleRegisterRow {
  readonly id: string;
  readonly tenantId: string;
  readonly code: string;
  readonly label: string | null;
  readonly status: "ACTIVE" | "RETIRED";
  readonly maxRedemptions: number | null;
  readonly redemptionCount: number;
  readonly creditBalance: string;
  readonly createdAt: string;
}

/**
 * The referrals console's generate payload
 * (POST /platform/growth/referrals — the W-269 engine's own generate
 * act through the console's typed floors; maxRedemptions absent/null =
 * unlimited). The act's 201 response is the code row itself — the
 * existing `ReferralCodeView` shape (no creditBalance on a fresh row).
 */
export interface ReferralConsoleGenerateInput {
  readonly tenantId: string;
  readonly label?: string | null;
  readonly maxRedemptions?: number | null;
}

/**
 * One partner account row on the console's board
 * (GET/POST/PATCH /platform/growth/partners — the W-270 wire). The
 * `loginSecretHash` is the sha256 DIGEST only (never the secret — the
 * raw "{salt}.{secret}" credential returns EXACTLY ONCE in the create
 * response and never persists); the console board never renders it.
 */
export interface PartnerConsoleAccount {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly contactName: string | null;
  readonly contactEmail: string;
  readonly marginPercent: string;
  readonly status: "ACTIVE" | "SUSPENDED" | "RETIRED";
  readonly loginSecretHash: string | null;
  readonly brand: PartnerBrandView | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * THE CREATE ACT'S RESPONSE — the one-time portal credential
 * ("{salt}.{secret}") rides `credential` and is shown here and NEVER
 * again (only its sha256 digest persists on the account row).
 */
export interface PartnerConsoleCreateResult {
  readonly account: PartnerConsoleAccount;
  readonly credential: string;
}

/**
 * One attribution link row on the console's board
 * (GET/POST /platform/growth/partners/:id/links — the OPERATOR's
 * whole-board view: every link, consented or not; the partner's own
 * portal view is the consent-gated 0241 projection).
 */
export interface PartnerConsoleLinkRow {
  readonly id: string;
  readonly partnerId: string;
  readonly tenantId: string;
  readonly attributedAt: string;
  readonly consentGrantedAt: string | null;
  readonly consentGrantedBy: string | null;
  readonly consentScope: string | null;
}

/**
 * The attribution act's payload (POST /platform/growth/partners/:id/
 * links — idempotent per partner × tenant; the optional operator-
 * recorded consent lands WITH the attribution, grantedBy carries the
 * attested identity).
 */
export interface PartnerConsoleAttributeInput {
  readonly tenantId: string;
  readonly consent?: {
    readonly grantedBy: string;
    readonly scope: "STATUS_ONLY";
  } | null;
}

/**
 * One commission statement row on the console's board
 * (GET/POST /platform/growth/partners/:id/statements — the attributed
 * revenue fold × the margin; statements, NEVER payouts — CR-29's
 * deferred-payouts decision held; the API's canonical numeric
 * strings).
 */
export interface PartnerConsoleStatementRow {
  readonly id: string;
  readonly partnerId: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly attributedRevenue: string;
  readonly marginPercent: string;
  readonly commissionAmount: string;
  readonly currencyCode: string;
  readonly status: "DRAFT" | "FINAL";
  readonly computedAt: string | null;
  readonly computedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * The compute-statement act's payload (POST /platform/growth/
 * partners/:id/statements — the ISO-date period pair; one DRAFT
 * statement on the uq (partner, period) pair; FINAL is terminal).
 */
export interface PartnerConsoleStatementInput {
  readonly periodStart: string;
  readonly periodEnd: string;
}

/**
 * PHASE-066 (W-297 — T-11, D-12): THE IFRS COMPLIANCE CONSOLE FAMILY'S
 * WIRE TYPES — the tenant-plane registers + the tests + the disclosure
 * pack + the ECL board over the W-287…W-295 API surface (all canonical
 * numeric strings — never a JS float; every status ladder the store
 * projections' own vocabulary; the boards render these verbatim and the
 * acts post through bffFetch with the typed refusals localized).
 */

/** IAS 24 — one related-party relation row (GET /ifrs/related-parties). */
export interface IfrsRelatedPartyRow {
  readonly id: string;
  readonly code: string;
  readonly partyType: "PARTNER" | "EMPLOYEE" | "GROUP_ENTITY";
  readonly partyRef: string;
  readonly relatedType: "OWNERSHIP" | "CONTROL" | "KMP" | "FAMILY";
  readonly relatedPartyRef: string | null;
  readonly relationDetails: string | null;
  readonly sharePct: string | null;
  readonly evidence: string | null;
  readonly status: "DRAFT" | "ACTIVE" | "RETIRED";
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** IAS 20 — one government-grant register row (GET /ifrs/grants). */
export interface IfrsGrantRow {
  readonly id: string;
  readonly code: string;
  readonly grantor: string;
  readonly description: string;
  readonly amount: string;
  readonly currencyCode: string;
  readonly recognitionMethod: "DEFERRED_INCOME" | "DEDUCTION_FROM_ASSET";
  readonly vestingMonths: number | null;
  readonly conditions: unknown;
  readonly conditionStatus: "PENDING" | "SATISFIED" | "BREACHED";
  readonly forfeitureRisk: boolean;
  readonly sourceEvidence: string | null;
  readonly status: "DRAFT" | "RECOGNIZED" | "FORFEITED" | "RETIRED";
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** The IFRS 5 / IAS 40 asset-extension board row (GET /ifrs/assets/*). */
export interface IfrsAssetExtensionRow {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly nameAr: string;
  readonly status: string;
  readonly cost: string;
  readonly hfsStatus: "CLASSIFIED" | "WITHDRAWN" | null;
  readonly hfsCriteria: unknown;
  readonly hfsCostsToSell: string | null;
  readonly hfsClassifiedAt: string | null;
  readonly hfsRemeasuredAt: string | null;
  readonly isInvestmentProperty: boolean;
  readonly ipModel: "FAIR_VALUE" | "COST" | null;
}

/** IAS 36 — one cash-generating-unit register row (GET /ifrs/cgus). */
export interface IfrsCguRow {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly description: string | null;
  readonly status: "DRAFT" | "ACTIVE" | "RETIRED";
  readonly approvedBy: string | null;
  readonly approvedAt: string | null;
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** IAS 36 — one impairment-test row (the append-only result ledger). */
export interface IfrsImpairmentTestRow {
  readonly id: string;
  readonly code: string;
  readonly testType: string;
  readonly assetId: string | null;
  readonly cguId: string | null;
  readonly indicatorChecklist: unknown;
  readonly fvlctsAmount: string | null;
  readonly viuAmount: string | null;
  readonly recoverableAmount: string | null;
  readonly carryingAmount: string;
  readonly impairmentAmount: string;
  readonly reversalAmount: string;
  readonly resultRows: unknown;
  readonly status: "DRAFT" | "IN_PROGRESS" | "COMPLETED";
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** IFRS 3 — one goodwill register row (GET /ifrs/goodwill). */
export interface IfrsGoodwillRow {
  readonly id: string;
  readonly code: string;
  readonly description: string;
  readonly cguId: string;
  readonly cguCode: string | null;
  readonly grossAmount: string;
  readonly accumulatedImpairment: string;
  readonly carrying: string;
  readonly nextAnnualTestAt: string | null;
  readonly status: "DRAFT" | "ACTIVE" | "RETIRED";
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** IFRS 3 — one annual-test due row (GET /ifrs/goodwill/annual-test/due). */
export interface IfrsGoodwillDueRow {
  readonly goodwillId: string;
  readonly code: string;
  readonly cguId: string;
  readonly cguCode: string | null;
  readonly grossAmount: string;
  readonly accumulatedImpairment: string;
  readonly carrying: string;
  readonly nextAnnualTestAt: string | null;
}

/** IAS 37 — one provision register row (GET /ifrs/provisions). */
export interface IfrsProvisionRow {
  readonly id: string;
  readonly code: string;
  readonly type: "WARRANTY" | "LITIGATION" | "ONEROUS_CONTRACT" | "RESTRUCTURING" | "OTHER";
  readonly description: string;
  readonly measurementBasis: string;
  readonly amount: string;
  readonly currencyCode: string;
  readonly recognitionChecklist: unknown;
  readonly sourceEvidence: string | null;
  readonly warrantyLink: string | null;
  readonly status: "DRAFT" | "RECOGNIZED" | "COMPLETED" | "RETIRED";
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** IAS 37 — one append-only provision movement row. */
export interface IfrsProvisionMovementRow {
  readonly id: string;
  readonly provisionId: string;
  readonly provisionCode: string | null;
  readonly kind: "ADDITION" | "USE" | "RELEASE" | "REVERSAL";
  readonly amount: string;
  readonly journalId: string | null;
  readonly journalEntryNo: string | null;
  readonly journalOperation: string | null;
  readonly journalEntryDate: string | null;
  readonly note: string | null;
  readonly movedAt: string;
  readonly version: number;
  readonly createdAt: string;
}

/** IAS 37 — one disclosure-only contingency row (no journal column by
 * construction — disclosed, never recognized). */
export interface IfrsContingencyRow {
  readonly id: string;
  readonly code: string;
  readonly nature: string;
  readonly description: string;
  readonly possibleOutflow: "REMOTE" | "POSSIBLE" | "PROBABLE";
  readonly amountEstimate: string | null;
  readonly currencyCode: string;
  readonly sourceEvidence: string | null;
  readonly status: "DRAFT" | "ACTIVE" | "RESOLVED" | "RETIRED";
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** IAS 1 — one going-concern assessment row (the period-close board). */
export interface IfrsGoingConcernRow {
  readonly id: string;
  readonly code: string;
  readonly periodId: string;
  readonly indicatorChecklist: unknown;
  readonly managementEvaluation: string;
  readonly evidence: unknown;
  readonly conclusion: string;
  readonly disclosureDraft: string | null;
  readonly riskRegisterLink: string | null;
  readonly status: "DRAFT" | "COMPLETED" | "RETIRED";
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** IFRS 9 — one evidenced ECL rate row (GET /ifrs/ecl/rates). */
export interface IfrsEclRateRow {
  readonly id: string;
  readonly bucket: "not_due" | "1_30" | "31_60" | "61_90" | "90_plus";
  readonly lossRate: string;
  readonly sourceEvidence: string;
  readonly effectiveFrom: string;
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** IFRS 9 — one BR-113 worksheet row (GET /ifrs/ecl/preview). */
export interface IfrsEclMatrixBucketRow {
  readonly bucket: "not_due" | "1_30" | "31_60" | "61_90" | "90_plus";
  readonly exposure: string;
  readonly lossRate: string;
  readonly rateEvidence: string;
  readonly allowance: string;
}

/** IFRS 9 — the preview payload (the honest worksheet read). */
export interface IfrsEclPreview {
  readonly rows: readonly IfrsEclMatrixBucketRow[];
  readonly missingEvidence: readonly ("not_due" | "1_30" | "31_60" | "61_90" | "90_plus")[];
  readonly totalAllowance: string;
  readonly standingAllowance: string;
  readonly projectedDelta: string;
}

/** IFRS 9 — one append-only ECL run row (GET /ifrs/ecl/runs). */
export interface IfrsEclRunRow {
  readonly id: string;
  readonly code: string;
  readonly asOf: string;
  readonly status: "DRAFT" | "COMPLETED" | "REFUSED";
  readonly totalAllowance: string;
  readonly chargeAmount: string;
  readonly releaseAmount: string;
  readonly journalId: string | null;
  readonly journalEntryNo: string | null;
  readonly journalOperation: string | null;
  readonly journalEntryDate: string | null;
  readonly matrixSnapshot: {
    readonly buckets?: readonly IfrsEclMatrixBucketRow[];
    readonly standingAllowance?: string;
    readonly refusedFor?: string;
  };
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** IFRS 9 — one §2.10 movement-schedule line (GET /ifrs/ecl/movements —
 * the provisions-family disclosure feed; one per completed run, with
 * the engine's own journal entry nos). */
export interface IfrsEclMovementLine {
  readonly runId: string;
  readonly runCode: string;
  readonly asOf: string;
  readonly kind: "ECL_CHARGE" | "ECL_RELEASE";
  readonly amount: string;
  readonly totalAllowance: string;
  readonly journalId: string;
  readonly journalEntryNo: string | null;
  readonly journalEntryDate: string | null;
}

// ---------------------------------------------------------------------------
// PHASE-067 (W-313 — T-12, D-15): the ownership & structured-reporting
// family's typed row contracts — the SEVEN boards' own read surfaces over
// the W-303…W-312 API family routes (every amount a canonical numeric
// string, never a JS float — the boards render the engines' figures
// VERBATIM and never re-derive a number).
// ---------------------------------------------------------------------------

/** IFRS 3 — one combination register row (GET /ifrs/combinations — the
 * posting state rides the row's own status + journal/goodwill links). */
export interface IfrsCombinationRow {
  readonly id: string;
  readonly code: string;
  readonly acquirerEntityId: string;
  readonly acquireeEntityId: string;
  readonly acquisitionDate: string;
  readonly description: string;
  readonly cashConsideration: string;
  readonly equityConsideration: string;
  readonly otherConsideration: string;
  readonly contingentConsiderationFv: string;
  readonly contingentClass: "LIABILITY" | "EQUITY" | null;
  readonly contingentEvidence: string | null;
  readonly currencyCode: string;
  readonly nciPercentageAtAcquisition: string | null;
  readonly goodwillMethod: "PARTIAL" | "FULL" | null;
  readonly sourceEvidence: string;
  readonly approvedBy: string | null;
  readonly approvedAt: string | null;
  readonly journalId: string | null;
  readonly goodwillRecordId: string | null;
  readonly status: "DRAFT" | "APPROVED" | "COMPLETED" | "RETIRED";
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** IFRS 3 — one PPA worksheet line (the append-only ledger's own
 * projection; a REVERSAL row negates the line it references). */
export interface IfrsPpaLineRow {
  readonly id: string;
  readonly combinationId: string;
  readonly lineKind: "ORIGINAL" | "REVERSAL";
  readonly reversesLineId: string | null;
  readonly assetLiabilityType: "ASSET" | "LIABILITY";
  readonly description: string;
  readonly carryingAmount: string;
  readonly fairValue: string;
  readonly sourceEvidence: string;
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** IFRS 3 — the worksheet's net-identifiable-assets fold (the SQL's own
 * SUMs over the LIVE ORIGINAL lines). */
export interface IfrsPpaTotals {
  readonly assetsFv: string;
  readonly liabilitiesFv: string;
  readonly netIdentifiableAssets: string;
  readonly originalCount: number;
  readonly reversedCount: number;
}

/** IFRS 3 — the worksheet read (GET /ifrs/combinations/:id/worksheet —
 * the W-304 posting engine's own feed; the BR-114 completeness gate's
 * source). */
export interface IfrsCombinationWorksheet {
  readonly combination: IfrsCombinationRow;
  readonly lines: readonly (IfrsPpaLineRow & { requiresVerification: boolean })[];
  readonly totals: IfrsPpaTotals;
  readonly considerationTotal: string;
  readonly requiresVerification: boolean;
}

/** IFRS 2 — one SBP plan board row (the register listing + the grant
 * counts; the in-flight count is the retire act's own floor). */
export interface IfrsSbpPlanRow {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly description: string;
  readonly settlementType: "EQUITY_SETTLED" | "CASH_SETTLED";
  readonly vestingMonths: number;
  readonly vestingConditions: readonly {
    type: "SERVICE" | "PERFORMANCE" | "MARKET";
    description: string;
  }[];
  readonly status: "DRAFT" | "ACTIVE" | "RETIRED";
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly grantCount: number;
  readonly inFlightCount: number;
}

/** IFRS 2 — one SBP grant board row (the register listing + the plan
 * join + the posted-slice progress fold — the engine's OWN journals,
 * never a second ledger). */
export interface IfrsSbpGrantRow {
  readonly id: string;
  readonly code: string;
  readonly planId: string;
  readonly employeeId: string;
  readonly grantDate: string;
  readonly units: string;
  readonly fairValuePerUnit: string;
  readonly modelInputs: readonly { name: string; value: string; evidence: string }[];
  readonly sourceEvidence: string;
  readonly vestingStartDate: string | null;
  readonly vestingEndDate: string | null;
  readonly conditionsMet: readonly { condition: string; metAt: string }[];
  readonly status: "DRAFT" | "ACTIVE" | "VESTED" | "FORFEITED" | "RETIRED";
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly planCode: string;
  readonly planName: string;
  readonly settlementType: "EQUITY_SETTLED" | "CASH_SETTLED";
  readonly planStatus: "DRAFT" | "ACTIVE" | "RETIRED";
  readonly postedSlices: number;
  readonly scheduleRows: number;
}

/** IAS 19 — one DB-plan register row (the benefit formula per plan —
 * the register computes it never advises). */
export interface IfrsDbPlanRow {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly description: string;
  readonly benefitFormula: string;
  readonly currencyCode: string;
  readonly status: "DRAFT" | "ACTIVE" | "CLOSED" | "RETIRED";
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly runCount: number;
}

/** IAS 19 — the net-DB-liability position fold (GET
 * /ifrs/db-plans/plans/:id/position — the engine journals' OWN fold:
 * the liability carrying + the P&L-recognized components + the
 * OCI-style remeasurement reserve). */
export interface IfrsDbPlanPosition {
  readonly liabilityCarrying: string;
  readonly serviceRecognized: string;
  readonly interestRecognized: string;
  readonly reserveCarrying: string;
  readonly runCount: number;
  readonly remeasureCount: number;
}

/** IAS 19 — one versioned actuarial assumption row (every rate with its
 * cited source — the D-05 law). */
export interface IfrsActuarialAssumptionRow {
  readonly id: string;
  readonly code: string;
  readonly planId: string;
  readonly effectiveFrom: string;
  readonly discountRate: string;
  readonly salaryGrowthRate: string;
  readonly mortalityTable: string;
  readonly turnoverRate: string;
  readonly sourceEvidence: string;
  readonly status: "DRAFT" | "ACTIVE" | "RETIRED";
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** IAS 19 — one append-only actuarial run row (the computed trio + the
 * engine journal link + the frozen assumptions snapshot). */
export interface IfrsActuarialRunRow {
  readonly id: string;
  readonly code: string;
  readonly planId: string;
  readonly assumptionsId: string;
  readonly asOf: string;
  readonly status: "DRAFT" | "COMPLETED" | "REFUSED";
  readonly serviceCost: string;
  readonly netInterest: string;
  readonly remeasurement: string;
  readonly journalId: string | null;
  readonly assumptionsSnapshot: Record<string, unknown>;
  readonly sensitivityResults: unknown;
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** IAS 29 — one index-series register row (the designation surface —
 * the observations as the raw period → index-value map). */
export interface IfrsIndexSeriesRow {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly currencyCode: string;
  readonly basis: string;
  readonly observations: Record<string, string>;
  readonly designationEvidence: string;
  readonly sourceEvidence: string;
  readonly status: "DRAFT" | "ACTIVE" | "RETIRED";
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** IAS 29 — one restatement run row (the frozen index snapshot + the
 * persisted restated figures + the net-monetary gain/loss posting). */
export interface IfrsHyperinflationRunRow {
  readonly id: string;
  readonly code: string;
  readonly entityId: string;
  readonly indexId: string;
  readonly asOf: string;
  readonly currencyCode: string;
  readonly status: "DRAFT" | "COMPLETED" | "REFUSED";
  readonly netMonetaryExposure: string;
  readonly netMonetaryGainLoss: string;
  readonly journalId: string | null;
  readonly restatementSnapshot: Record<string, unknown>;
  readonly results: Record<string, unknown>;
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** IFRS 10 — one ownership-register row (the 034 machinery's own
 * group_entities register read through the ownership plane). */
export interface IfrsNciOwnershipRow {
  readonly id: string;
  readonly groupId: string;
  readonly groupName: string;
  readonly groupBaseCurrency: string;
  readonly memberTenantId: string;
  readonly memberName: string | null;
  readonly ownershipPercent: string;
  readonly nciPercentage: string | null;
  readonly ownershipEvidence: string | null;
  readonly ownershipFormalizedAt: string | null;
  readonly includeFrom: string | null;
  readonly status: string;
  readonly note: string | null;
  readonly noteAr: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** IFRS 10 — one partial-goodwill consistency verdict row (the read-only
 * probe: every COMPLETED PARTIAL-election combination re-derived through
 * the W-304 pure fold + the 066 register's own gross + the formalized
 * ownership; the verdicts listed, never fabricated). */
export interface IfrsNciConsistencyRow {
  readonly combinationId: string;
  readonly code: string;
  readonly acquisitionDate: string;
  readonly acquireeEntityId: string;
  readonly arm: "PARTIAL" | "FULL";
  readonly nciAtAcquisition: string | null;
  readonly computedGoodwill: string;
  readonly computedNciShare: string;
  readonly registerGoodwill: string | null;
  readonly goodwillVerdict: "CONSISTENT" | "INCONSISTENT" | "NO_GOODWILL_RECORD";
  readonly acquiree: {
    readonly ownershipPercent: string | null;
    readonly nciPercentage: string | null;
    readonly formalized: boolean;
  };
  readonly ownershipVerdict: "CONSISTENT" | "NOT_FORMALIZED" | "INCONSISTENT";
}

/** XBRL — one taxonomy mapping row (the statement line → taxonomy
 * concept register). */
export interface IfrsXbrlMappingRow {
  readonly id: string;
  readonly code: string;
  readonly statementKey: string;
  readonly lineKey: string;
  readonly taxonomy: string;
  readonly concept: string;
  readonly label: string | null;
  readonly labelAr: string | null;
  readonly status: "DRAFT" | "ACTIVE" | "RETIRED";
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** XBRL — one tagged-fact generation run row (the validation report's
 * own ledger — COMPLETED ⇔ zero unmapped + zero failing; the export
 * gate's own shape, D-09/BR-116). */
export interface IfrsXbrlRunRow {
  readonly id: string;
  readonly code: string;
  readonly periodId: string;
  readonly statementKey: string;
  readonly taxonomy: string;
  readonly status: "DRAFT" | "COMPLETED" | "REFUSED";
  readonly unmappedCount: number;
  readonly failedCount: number;
  readonly facts: Record<string, unknown>[];
  readonly validationReport: Record<string, unknown>;
  readonly createdBy: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

// ---------------------------------------------------------------------------
// PHASE-068 (W-330 — T-12, D-12): the accrual & recurring-commerce family's
// typed row contracts — the SEVEN boards' own read surfaces over the
// W-320…W-328 API family routes (every amount a canonical numeric string,
// never a JS float — the boards render the engines' figures VERBATIM and
// never re-derive a number).
// ---------------------------------------------------------------------------

/** W-320 — one allocation-schedule register row (GET
 * /accounting/allocation-schedules — the period grid's own register). */
export interface AllocationScheduleRow {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly description: string;
  readonly sourceDocType: string;
  readonly sourceDocId: string;
  readonly scheduleKind: string;
  readonly rule: string;
  readonly amount: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly currencyCode: string;
  readonly debitAccountId: string;
  readonly creditAccountId: string;
  readonly postedThrough: string | null;
  readonly status: "DRAFT" | "ACTIVE" | "COMPLETED" | "RETIRED";
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

/** W-320 — one period-grid line (GET /accounting/allocation-schedules/:id —
 * the append-only slice register; POSTED slices are immutable facts). */
export interface AllocationScheduleLineRow {
  readonly id: string;
  readonly scheduleId: string;
  readonly periodKey: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly sequence: number;
  readonly amount: string | null;
  readonly weight: string | null;
  readonly units: string | null;
  readonly label: string | null;
  readonly labelAr: string | null;
  readonly status: string;
  readonly journalId: string | null;
  readonly reversalJournalId: string | null;
  readonly postedAt: string | null;
}

/** W-320 — the schedule read (the register row + its own period grid). */
export interface AllocationScheduleRead {
  readonly schedule: AllocationScheduleRow;
  readonly lines: readonly AllocationScheduleLineRow[];
}

/** W-320 — the released-vs-remaining progress fold (GET
 * /accounting/allocation-schedules/:id/progress — the balance reports'
 * and the close checklist's own feed). */
export interface AllocationProgress {
  readonly schedule: AllocationScheduleRow;
  readonly postedTotal: string;
  readonly pendingTotal: string;
  readonly postedCount: number;
  readonly pendingCount: number;
}

/** W-320 — the period-run act's own result (POST /accounting/allocation-runs
 * — each due slice posts exactly once; the replay is the BR-117 typed
 * rejection; the concurrent double-fire the graceful skip). */
export interface AllocationPeriodRunResult {
  readonly periodKey: string;
  readonly schedulesScanned: number;
  readonly posted: readonly {
    readonly scheduleId: string;
    readonly scheduleCode: string;
    readonly lineId: string;
    readonly periodKey: string;
    readonly amount: string;
    readonly journalEntryId: string;
    readonly entryNo: string | null;
  }[];
  readonly skippedDuplicate: readonly {
    readonly scheduleId: string;
    readonly scheduleCode: string;
    readonly lineId: string;
    readonly periodKey: string;
  }[];
  readonly zeroSlices: readonly {
    readonly scheduleId: string;
    readonly scheduleCode: string;
    readonly lineId: string;
    readonly periodKey: string;
    readonly amount: string;
  }[];
  readonly errors: readonly {
    readonly scheduleId: string;
    readonly scheduleCode: string;
    readonly lineId: string;
    readonly periodKey: string;
    readonly reason: string;
  }[];
}

/** W-321 — one remaining grid slice of one deferred schedule. */
export interface DeferredRemainingSlice {
  readonly periodKey: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly amount: string;
}

/** W-321 — one linked deferred schedule's own balance row. */
export interface DeferredScheduleBalance {
  readonly scheduleId: string;
  readonly code: string;
  readonly name: string;
  readonly status: string;
  readonly rule: string;
  readonly amount: string;
  readonly releasedTotal: string;
  readonly remainingTotal: string;
  readonly currencyCode: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly postedThrough: string | null;
  readonly invoiceId: string;
  readonly invoiceNo: string | null;
  readonly lineNo: number;
  readonly nextPeriodKey: string | null;
  readonly remainingGrid: readonly DeferredRemainingSlice[];
}

/** W-321 — one customer/contract group's deferred balance row. */
export interface DeferredCustomerBalance {
  readonly customerId: string;
  readonly customerName: string | null;
  readonly customerNameAr: string | null;
  readonly contractId: string | null;
  readonly scheduleCount: number;
  readonly deferredTotal: string;
  readonly releasedTotal: string;
  readonly remainingTotal: string;
  readonly schedules: readonly DeferredScheduleBalance[];
}

/** W-321 — the whole liability balance report (GET
 * /accounting/deferred-balances — the §2.2 deferred-revenue balance
 * report's own data plane). */
export interface DeferredBalancesReport {
  readonly totals: { readonly deferredTotal: string; readonly releasedTotal: string; readonly remainingTotal: string };
  readonly groups: readonly DeferredCustomerBalance[];
}

/** W-323 — one remaining grid slice of one prepaid schedule. */
export interface PrepaidRemainingSlice {
  readonly periodKey: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly amount: string;
}

/** W-323 — one linked prepaid schedule's own balance row (its coverage
 * window rides the register's own startDate/endDate). */
export interface PrepaidScheduleBalance {
  readonly scheduleId: string;
  readonly code: string;
  readonly name: string;
  readonly status: string;
  readonly rule: string;
  readonly amount: string;
  readonly amortizedTotal: string;
  readonly remainingTotal: string;
  readonly currencyCode: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly postedThrough: string | null;
  readonly invoiceId: string;
  readonly invoiceNo: string | null;
  readonly lineNo: number;
  readonly nextPeriodKey: string | null;
  readonly remainingGrid: readonly PrepaidRemainingSlice[];
}

/** W-323 — one supplier group's prepaid balance row. */
export interface PrepaidSupplierBalance {
  readonly supplierId: string;
  readonly supplierName: string | null;
  readonly supplierNameAr: string | null;
  readonly scheduleCount: number;
  readonly prepaidTotal: string;
  readonly amortizedTotal: string;
  readonly remainingTotal: string;
  readonly schedules: readonly PrepaidScheduleBalance[];
}

/** W-323 — the whole coverage balance report (GET
 * /accounting/prepaid-balances — the prepaid-expense coverage balance
 * report's own data plane). */
export interface PrepaidBalancesReport {
  readonly totals: { readonly prepaidTotal: string; readonly amortizedTotal: string; readonly remainingTotal: string };
  readonly groups: readonly PrepaidSupplierBalance[];
}

/** W-324 — one accrual-template register row (GET /accounting/accruals —
 * the standing recurring_journals row carrying the auto-reversal pair
 * columns). */
export interface AccrualTemplateRow {
  readonly id: string;
  readonly name: string;
  readonly template: unknown;
  readonly schedule: string;
  readonly startDate: string;
  readonly endDate: string | null;
  readonly nextRunDate: string;
  readonly lastRunAt: string | null;
  readonly status: "ACTIVE" | "PAUSED";
  readonly reversalMode: string;
  readonly accrualKind: "EXPENSE_ACCRUAL" | "REVENUE_ACCRUAL" | "OTHER" | null;
  readonly accrualJournalId: string | null;
  readonly reversalJournalId: string | null;
}

/** W-324 — the close-checklist accrual section (GET
 * /accounting/accruals/close-checklist — §2.9's «what released, what
 * remains, what reverses tomorrow» fold). */
export interface AccrualChecklistSection {
  readonly periodKey: string;
  readonly nextPeriodKey: string;
  readonly reversalDate: string;
  readonly pendingTemplates: readonly {
    readonly templateId: string;
    readonly name: string;
    readonly accrualKind: string | null;
    readonly nextRunDate: string;
  }[];
  readonly generated: readonly {
    readonly templateId: string;
    readonly name: string;
    readonly accrualKind: string | null;
    readonly draftId: string;
    readonly entryDate: string;
    readonly draftStatus: string;
    readonly postedJournalId: string | null;
    readonly amount: string | null;
    readonly reversalScheduledFor: string;
  }[];
  readonly reversalsTomorrow: readonly {
    readonly templateId: string;
    readonly name: string;
    readonly accrualKind: string | null;
    readonly accrualPeriodKey: string;
    readonly draftId: string;
    readonly accrualJournalId: string | null;
    readonly reversalDate: string;
    readonly amount: string | null;
  }[];
  readonly reversalsOverdue: readonly {
    readonly templateId: string;
    readonly name: string;
    readonly accrualKind: string | null;
    readonly accrualPeriodKey: string;
    readonly draftId: string;
    readonly accrualJournalId: string | null;
    readonly reversalDate: string;
    readonly amount: string | null;
  }[];
  readonly totals: {
    readonly templates: number;
    readonly pending: number;
    readonly generated: number;
    readonly awaitingApproval: number;
    readonly posted: number;
    readonly reversalsTomorrow: number;
    readonly reversalsOverdue: number;
  };
}

/** W-325 — one recurring-invoice template register row (GET
 * /sales/recurring-invoices — the generic template register). */
export interface RecurringTemplateRow {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly customerId: string;
  readonly cycle: string;
  readonly startDate: string;
  readonly endDate: string | null;
  readonly nextRunDate: string;
  readonly lastRunAt: string | null;
  readonly lines: unknown;
  readonly currencyCode: string;
  readonly status: "DRAFT" | "ACTIVE" | "PAUSED" | "RETIRED";
}

/** W-325 — one append-only run-ledger record (GET
 * /sales/recurring-invoice-runs — the period's permanent fact; the
 * GENERATED row carries the invoice link, the FAILED row the typed
 * error). */
export interface RecurringRunRow {
  readonly id: string;
  readonly templateId: string;
  readonly periodKey: string;
  readonly invoiceId: string | null;
  readonly outcome: "GENERATED" | "SKIPPED" | "FAILED" | "LOCKED";
  readonly ranAt: string;
  readonly error: string | null;
}

/** W-326 — one customer standing-order register row (GET
 * /sales/standing-orders — the commitment-cap console's own walk). */
export interface StandingOrderRow {
  readonly id: string;
  readonly standingNo: string;
  readonly customerId: string;
  readonly title: string;
  readonly titleAr: string | null;
  readonly cycle: string;
  readonly validFrom: string;
  readonly validTo: string;
  readonly nextReleaseDate: string;
  readonly lastReleasePeriodKey: string | null;
  readonly maxCommitmentAmount: string;
  readonly releasedAmount: string;
  readonly priceLocked: boolean;
  readonly lines: unknown;
  readonly currencyCode: string;
  readonly status: "DRAFT" | "ACTIVE" | "PAUSED" | "CLOSED" | "RETIRED";
}

/** W-327 — one metered-usage register row (the event itself — no price
 * ever rides the event; the rating happens ONLY against a priced plan
 * line, D-07/BR-120). */
export interface UsageEventRow {
  readonly id: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly createdBy: string | null;
  readonly contractId: string;
  readonly feeItemId: string;
  readonly occurredAt: string;
  readonly quantity: string;
  readonly unit: string;
  readonly ratedStatus: string;
  readonly ratedInvoiceLineId: string | null;
  readonly ratedAt: string | null;
}

/** W-327 — one usage board row (the register row + its honest queue
 * reason — the unrated queue's own taxonomy, never a guessed rate). */
export interface UsageEventBoardRow {
  readonly event: UsageEventRow;
  readonly queueReason: {
    readonly code:
      | "AWAITING_BILLING_RUN"
      | "UNPRICED_PLAN_LINE"
      | "NO_PLAN_LINE"
      | "PLAN_LINE_INVOICED"
      | "CONTRACT_NOT_BILLING";
    readonly message: string;
  } | null;
}

/** W-328 — one contract-balance stamp row (GET /sales/contract-balances —
 * the latest stamp per contract; the derivation register IS the audit). */
export interface ContractBalanceBoardRow {
  readonly id: string;
  readonly createdAt: string;
  readonly code: string;
  readonly contractId: string;
  readonly obligationScheduleId: string | null;
  readonly balanceKind: "CONTRACT_ASSET" | "CONTRACT_LIABILITY";
  readonly asOf: string;
  readonly periodKey: string | null;
  readonly recognizedAmount: string;
  readonly billedAmount: string;
  readonly balanceAmount: string;
  readonly currencyCode: string;
  readonly computedAt: string;
  readonly computation: Record<string, unknown>;
  readonly contractNo: string | null;
  readonly contractTitle: string;
}

/** W-328 — one unsatisfied obligation's RPO disclosure row (the
 * expected-timing ladder — the pending grid's own due dates). */
export interface RpoObligationRow {
  readonly scheduleId: string;
  readonly scheduleCode: string;
  readonly scheduleKind: string;
  readonly rule: string;
  readonly obligationShape: "OBLIGATION" | "OVER_TIME_WINDOW";
  readonly label: string;
  readonly labelAr: string | null;
  readonly remainingAmount: string;
  /** The expected timing — the remaining periods in order (the pending
   * grid's own due dates; an overdue unsatisfied slice keeps its past
   * period honestly). */
  readonly expectedTiming: readonly { readonly periodKey: string; readonly periodEnd: string; readonly amount: string; }[];
}

/** W-328 — one contract's RPO disclosure row (GET /sales/rpo-disclosure —
 * the transaction price allocated to unsatisfied obligations). */
export interface RpoContractDisclosureRow {
  readonly contractId: string;
  readonly currencyCode: string;
  readonly rpoTotal: string;
  readonly obligations: readonly RpoObligationRow[];
  readonly contractNo: string | null;
  readonly contractTitle: string;
}

/** W-328 — the whole RPO disclosure read. */
export interface RpoDisclosureReport {
  readonly contracts: readonly RpoContractDisclosureRow[];
  readonly totals: { readonly rpoTotal: string; readonly contractsCount: number };
}
