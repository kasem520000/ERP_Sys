/**
 * PHASE-065 (W-269 — T-02) — the growth family's store: the ONLY
 * reader/writer of the referral registers (the stores-before pattern;
 * every tenant-plane query rides the ambient tenant UoW — RLS preserved
 * by construction, the ai.store + billing.store precedents verbatim).
 *
 * Access planes (the billing.store split, mirrored):
 * - TENANT-owned rows (referral_codes + reward_credits) run inside the
 *   ambient tenant transaction (withTenant / withTenantOnTx) — the
 *   referrer's own GUC when the attribution act enters the referrer's
 *   plane on the registration's platform UoW;
 * - the PRE-GUC code resolution (the anonymous register seam) rides the
 *   0240 SECURITY DEFINER projection erp.referral_code_by_code — the
 *   0170 payment_link_by_token class (the referrer's tenant is the
 *   resolution's OUTPUT, never its input; RLS cannot serve it).
 *
 * reward_credits is APPEND-ONLY: this store exposes INSERT + SELECT only
 * — there is no update/delete function by construction (the D-07 law).
 *
 * PHASE-065 (W-270 — T-03) extension: THE PARTNER REGISTERS (the
 * platform plane — the 0193 platform_scope_only law: partner_accounts +
 * partner_tenant_links + partner_commission_statements open ONLY under
 * the platform GUC). Every partner-plane query runs inside its own
 * withPlatformScope UoW (the platform_ops status.store pattern
 * verbatim); the cross-tenant revenue fold rides the 0241 SECURITY
 * DEFINER projection erp.growth_partner_commission_revenue — the D-04
 * platform-aggregate law (never a policy widening, the in-body
 * platform-scope guard AT the function), which is why the fold's store
 * call rides the platform UoW too: the guard reads the caller's GUC.
 */
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { getDb, type TenantDb } from "../../../infra/db/client";
import {
  ambientAnyTx,
  requireTenantContext,
  withPlatformScope,
} from "../../../infra/db/tenant-context";

const db = () => getDb();

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("growth store access requires an ambient tenant scope");
  }
  return context.tx;
}

// ---------------------------------------------------------------------------
// referral_codes (the referrer tenant's own public register)

export interface ReferralCodeRow {
  id: string;
  tenantId: string;
  code: string;
  label: string | null;
  status: "ACTIVE" | "RETIRED";
  maxRedemptions: number | null;
  redemptionCount: number;
  createdAt: string;
}

const CODE_COLUMNS = sql`id, tenant_id AS "tenantId", code, label, status,
  max_redemptions AS "maxRedemptions", redemption_count AS "redemptionCount",
  created_at AS "createdAt"`;

/** The tenant's own code board (newest first). */
export async function listReferralCodes(
  status?: "ACTIVE" | "RETIRED",
): Promise<ReferralCodeRow[]> {
  const tx = tenantTx();
  // The status filter is a literal branch, never a NULL-parameter dance
  // (undefined = the whole board, both ladder members).
  const rows =
    status === undefined
      ? await tx.execute(sql`
          SELECT ${CODE_COLUMNS} FROM referral_codes
          ORDER BY created_at DESC
        `)
      : await tx.execute(sql`
          SELECT ${CODE_COLUMNS} FROM referral_codes
          WHERE status = ${status}
          ORDER BY created_at DESC
        `);
  return rows.rows as unknown as ReferralCodeRow[];
}

/** The tenant's own exact-code lookup (the generation uniqueness
 * pre-check's own-tenant arm + the idempotency pair's anchor). */
export async function findReferralCodeByCode(
  code: string,
): Promise<ReferralCodeRow | undefined> {
  const tx = tenantTx();
  const rows = await tx.execute(sql`
    SELECT ${CODE_COLUMNS} FROM referral_codes WHERE code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as ReferralCodeRow[])[0];
}

export interface InsertReferralCodeInput {
  code: string;
  label: string | null;
  maxRedemptions: number | null;
}

/** Inserts the register row under the ambient (referrer) tenant GUC. */
export async function insertReferralCode(
  input: InsertReferralCodeInput,
): Promise<ReferralCodeRow> {
  const tx = tenantTx();
  const rows = await tx.execute(sql`
    INSERT INTO referral_codes (id, tenant_id, code, label, status, max_redemptions, redemption_count)
    VALUES (
      ${generateUuidV7()}, erp.current_tenant_id(), ${input.code}, ${input.label},
      'ACTIVE', ${input.maxRedemptions}, 0
    )
    RETURNING ${CODE_COLUMNS}
  `);
  return (rows.rows as unknown as ReferralCodeRow[])[0]!;
}

/**
 * The redemption increment under the cap guard: bumps redemption_count
 * ONLY while the cap admits it (NULL cap = unlimited) and returns the
 * updated row; a guarded-out bump returns undefined — the caller's
 * typed exhausted refusal (the CHECK floor's runtime arm).
 */
export async function incrementRedemption(
  codeId: string,
): Promise<ReferralCodeRow | undefined> {
  const tx = tenantTx();
  const rows = await tx.execute(sql`
    UPDATE referral_codes SET
      redemption_count = redemption_count + 1,
      updated_at = now(), version = version + 1
    WHERE id = ${codeId}
      AND status = 'ACTIVE'
      AND (max_redemptions IS NULL OR redemption_count < max_redemptions)
    RETURNING ${CODE_COLUMNS}
  `);
  return (rows.rows as unknown as ReferralCodeRow[])[0];
}

// ---------------------------------------------------------------------------
// the pre-GUC signup resolution (the 0240 definer projection — any scope)

export interface ReferralCodeResolution {
  id: string;
  tenantId: string;
  code: string;
  status: string;
  maxRedemptions: number | null;
  redemptionCount: number;
}

/**
 * The anonymous register seam's own resolution (migration 0240): the
 * exact-code SECURITY DEFINER projection — the ACTIVE floor lives at the
 * function (a RETIRED code never resolves; unknown and retired render
 * identically at the service), the cap arithmetic at the service.
 */
export async function resolveReferralCodeByCode(
  code: string,
): Promise<ReferralCodeResolution | undefined> {
  const handle = ambientAnyTx() ?? db();
  const rows = await handle.execute(
    sql`SELECT id, tenant_id AS "tenantId", code, status,
               max_redemptions AS "maxRedemptions",
               redemption_count AS "redemptionCount"
        FROM erp.referral_code_by_code(${code})`,
  );
  return (rows.rows as unknown as ReferralCodeResolution[])[0];
}

// ---------------------------------------------------------------------------
// reward_credits (the append-only D-07 ledger: grants positive,
// applications negative; the balance is a SUM, never a mutated column)

export interface RewardCreditRow {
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

const CREDIT_COLUMNS = sql`id, tenant_id AS "tenantId", amount,
  currency_code AS "currencyCode", source_type AS "sourceType",
  source_referral_code AS "sourceReferralCode",
  attributed_tenant_id AS "attributedTenantId",
  applied_invoice_id AS "appliedInvoiceId", granted_by AS "grantedBy", note,
  created_at AS "createdAt"`;

export interface InsertGrantInput {
  amount: string;
  currencyCode: string;
  sourceReferralCode: string;
  attributedTenantId: string;
  grantedBy: string;
  note: string | null;
}

/** ONE grant line to the ambient (referrer) tenant — positive amount,
 * the attribution pair complete (the 0236 grant-shape CHECK's own
 * floor). */
export async function insertRewardCreditGrant(
  input: InsertGrantInput,
): Promise<RewardCreditRow> {
  const tx = tenantTx();
  const rows = await tx.execute(sql`
    INSERT INTO reward_credits (
      id, tenant_id, amount, currency_code, source_type,
      source_referral_code, attributed_tenant_id, granted_by, note
    ) VALUES (
      ${generateUuidV7()}, erp.current_tenant_id(), ${input.amount},
      ${input.currencyCode}, 'REFERRAL_GRANT', ${input.sourceReferralCode},
      ${input.attributedTenantId}, ${input.grantedBy}, ${input.note}
    )
    RETURNING ${CREDIT_COLUMNS}
  `);
  return (rows.rows as unknown as RewardCreditRow[])[0]!;
}

export interface InsertApplicationInput {
  amount: string;
  currencyCode: string;
  appliedInvoiceId: string;
  note: string | null;
}

/** ONE application line — negative amount against the applied invoice
 * (the 0236 application-shape CHECK's own floor). */
export async function insertRewardCreditApplication(
  input: InsertApplicationInput,
): Promise<RewardCreditRow> {
  const tx = tenantTx();
  const rows = await tx.execute(sql`
    INSERT INTO reward_credits (
      id, tenant_id, amount, currency_code, source_type, applied_invoice_id, note
    ) VALUES (
      ${generateUuidV7()}, erp.current_tenant_id(), ${input.amount},
      ${input.currencyCode}, 'INVOICE_APPLICATION', ${input.appliedInvoiceId},
      ${input.note}
    )
    RETURNING ${CREDIT_COLUMNS}
  `);
  return (rows.rows as unknown as RewardCreditRow[])[0]!;
}

/** The idempotency anchor: the existing grant line for the same code ×
 * the same attributed signup (the ambient — referrer's — tenant's rows;
 * a second attribution for the same pair is the no-op verdict). */
export async function findGrantByAttribution(
  sourceReferralCode: string,
  attributedTenantId: string,
): Promise<RewardCreditRow | undefined> {
  const tx = tenantTx();
  const rows = await tx.execute(sql`
    SELECT ${CREDIT_COLUMNS} FROM reward_credits
    WHERE source_type = 'REFERRAL_GRANT'
      AND source_referral_code = ${sourceReferralCode}
      AND attributed_tenant_id = ${attributedTenantId}
    LIMIT 1
  `);
  return (rows.rows as unknown as RewardCreditRow[])[0];
}

/**
 * THE BALANCE FOLD (D-07): SUM(amount) over the tenant's own ledger —
 * grants positive, applications negative; a canonical numeric string
 * (the money law: never a JS float, never a mutated balance column).
 */
export async function creditBalance(): Promise<string> {
  const tx = tenantTx();
  const rows = await tx.execute(sql`
    SELECT COALESCE(SUM(amount), 0)::text AS balance FROM reward_credits
  `);
  return (rows.rows as unknown as { balance: string }[])[0]?.balance ?? "0";
}

/** The tenant's own ledger history, newest first (the referral card's
 * read; LIMIT bounded by the caller). */
export async function listRewardCredits(limit: number): Promise<RewardCreditRow[]> {
  const tx = tenantTx();
  const rows = await tx.execute(sql`
    SELECT ${CREDIT_COLUMNS} FROM reward_credits
    ORDER BY created_at DESC LIMIT ${limit}
  `);
  return rows.rows as unknown as RewardCreditRow[];
}

// ---------------------------------------------------------------------------
// PHASE-065 (W-270 — T-03): the partner registers (the platform plane —
// every query inside its own withPlatformScope UoW, the platform_ops
// status.store pattern; the 0236 platform_scope_only RLS law).
// ---------------------------------------------------------------------------

export type PartnerStatus = "ACTIVE" | "SUSPENDED" | "RETIRED";

/** The partner's own white-label brand (the 0242 column — D-10: the
 * 062 tenant_branding shape precedent {primaryColor, logoUrl,
 * tagline}; the CHECK floors + the service's typed floor hold the
 * shape — a brand requires a color or a logo). */
export interface PartnerBrand {
  primaryColor: string | null;
  logoUrl: string | null;
  tagline: string | null;
}

/** The raw jsonb column's runtime shape (the store's own normalization:
 * unknown members dropped, nulls normalized — never a fabricated
 * field). */
function normalizePartnerBrand(raw: unknown): PartnerBrand | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const pick = (key: string): string | null =>
    typeof record[key] === "string" ? (record[key] as string) : null;
  const brand: PartnerBrand = {
    primaryColor: pick("primaryColor"),
    logoUrl: pick("logoUrl"),
    tagline: pick("tagline"),
  };
  if (
    brand.primaryColor === null &&
    brand.logoUrl === null &&
    brand.tagline === null
  ) {
    return null;
  }
  return brand;
}

export interface PartnerAccountRow {
  id: string;
  code: string;
  name: string;
  contactName: string | null;
  contactEmail: string;
  marginPercent: string;
  status: PartnerStatus;
  loginSecretHash: string | null;
  /** The white-label brand (0242 — null when never set or an empty
   * object); normalized, never raw. */
  brand: PartnerBrand | null;
  createdAt: string;
  updatedAt: string;
}

const PARTNER_COLUMNS = sql`id, code, name, contact_name AS "contactName",
  contact_email AS "contactEmail", margin_percent::text AS "marginPercent",
  status, login_secret_hash AS "loginSecretHash", brand,
  created_at AS "createdAt", updated_at AS "updatedAt"`;

/** Normalizes one raw partner row (the jsonb brand column's runtime
 * shape normalized — the raw cast never surfaces to a consumer). */
function partnerRow(raw: unknown): PartnerAccountRow {
  const row = raw as PartnerAccountRow & { brand: unknown };
  return { ...row, brand: normalizePartnerBrand(row.brand) };
}

/** The console's partners board (search over code/name/contact email,
 * newest first; the LIMIT is the caller's honest bound). */
export async function listPartners(
  search?: string,
  limit = 200,
): Promise<PartnerAccountRow[]> {
  return withPlatformScope(async (tx) => {
    const term = search?.trim() ?? "";
    const rows =
      term === ""
        ? await tx.execute(sql`
            SELECT ${PARTNER_COLUMNS} FROM partner_accounts
            ORDER BY created_at DESC LIMIT ${limit}
          `)
        : await tx.execute(sql`
            SELECT ${PARTNER_COLUMNS} FROM partner_accounts
            WHERE code ILIKE ${"%" + term + "%"}
               OR name ILIKE ${"%" + term + "%"}
               OR contact_email ILIKE ${"%" + term + "%"}
            ORDER BY created_at DESC LIMIT ${limit}
          `);
    return rows.rows.map((row) => partnerRow(row));
  });
}

/** One partner by id (the console acts' typed not-found anchor). */
export async function findPartnerById(partnerId: string): Promise<PartnerAccountRow | undefined> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute(sql`
      SELECT ${PARTNER_COLUMNS} FROM partner_accounts WHERE id = ${partnerId}::uuid
    `);
    return (rows.rows as unknown[]).map(partnerRow)[0];
  });
}

/** The exact-code lookup (the create act's uniqueness pre-check). */
export async function findPartnerByCode(code: string): Promise<PartnerAccountRow | undefined> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute(sql`
      SELECT ${PARTNER_COLUMNS} FROM partner_accounts WHERE code = ${code}
    `);
    return (rows.rows as unknown[]).map(partnerRow)[0];
  });
}

/** The portal credential probe — the hashed "{salt}.{secret}" pair's
 * exact-match lookup (the 060 token-hash class: one read per attempt,
 * the UNIQUE-grade selectivity of a 256-bit digest). */
export async function findPartnerByLoginHash(
  loginSecretHash: string,
): Promise<PartnerAccountRow | undefined> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute(sql`
      SELECT ${PARTNER_COLUMNS} FROM partner_accounts
      WHERE login_secret_hash = ${loginSecretHash}
    `);
    return (rows.rows as unknown[]).map(partnerRow)[0];
  });
}

export interface InsertPartnerInput {
  code: string;
  name: string;
  contactName: string | null;
  contactEmail: string;
  /** Canonical numeric string (numeric(5,2) — never a JS float). */
  marginPercent: string;
  /** sha256("{salt}.{secret}") — the raw secret NEVER persists. */
  loginSecretHash: string;
}

export async function insertPartner(input: InsertPartnerInput): Promise<PartnerAccountRow> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute(sql`
      INSERT INTO partner_accounts (
        id, code, name, contact_name, contact_email, margin_percent,
        status, login_secret_hash
      ) VALUES (
        ${generateUuidV7()}, ${input.code}, ${input.name}, ${input.contactName},
        ${input.contactEmail}, ${input.marginPercent}, 'ACTIVE', ${input.loginSecretHash}
      )
      RETURNING ${PARTNER_COLUMNS}
    `);
    return (rows.rows as unknown[]).map(partnerRow)[0]!;
  });
}

export interface PartnerPatch {
  marginPercent?: string;
  status?: PartnerStatus;
  contactName?: string | null;
  contactEmail?: string;
  /** The white-label brand patch (0242): undefined = keep, a validated
   * object = set (the W-270 COALESCE patch class — the service's typed
   * floor owns the shape; the brand lands as a canonical jsonb string
   * built by the SERVICE, never here). */
  brandSql?: string | null;
}

/** The update act (margin/status/contact/brand — the COALESCE patch
 * shape; the status ladder's legality + the brand's shape are the
 * SERVICE's own typed floors). */
export async function updatePartner(
  partnerId: string,
  patch: PartnerPatch,
): Promise<PartnerAccountRow | undefined> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute(sql`
      UPDATE partner_accounts SET
        margin_percent = COALESCE(${patch.marginPercent ?? null}, margin_percent),
        status = COALESCE(${patch.status ?? null}, status),
        contact_name = COALESCE(${patch.contactName ?? null}, contact_name),
        contact_email = COALESCE(${patch.contactEmail ?? null}, contact_email),
        brand = COALESCE(${patch.brandSql ?? null}::jsonb, brand),
        updated_at = now(), version = version + 1
      WHERE id = ${partnerId}::uuid
      RETURNING ${PARTNER_COLUMNS}
    `);
    return (rows.rows as unknown[]).map(partnerRow)[0];
  });
}

// -- partner_tenant_links (the attribution + RECORDED-CONSENT register) --

export interface PartnerTenantLinkRow {
  id: string;
  partnerId: string;
  tenantId: string;
  attributedAt: string;
  consentGrantedAt: string | null;
  consentGrantedBy: string | null;
  consentScope: string | null;
}

const LINK_COLUMNS = sql`id, partner_id AS "partnerId", tenant_id AS "tenantId",
  attributed_at AS "attributedAt", consent_granted_at AS "consentGrantedAt",
  consent_granted_by AS "consentGrantedBy", consent_scope AS "consentScope"`;

/** The attribution + consent board (the console's read; every link of
 * the partner — consented or not — the OPERATOR sees the whole board;
 * the PARTNER's portal view rides the consent-gated 0241 projection). */
export async function listPartnerLinks(partnerId: string): Promise<PartnerTenantLinkRow[]> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute(sql`
      SELECT ${LINK_COLUMNS} FROM partner_tenant_links
      WHERE partner_id = ${partnerId}::uuid
      ORDER BY attributed_at ASC, tenant_id
    `);
    return rows.rows as unknown as PartnerTenantLinkRow[];
  });
}

/** The idempotency anchor: the existing link for the pair (the uq
 * partner+tenant pair — the second attribution returns the existing
 * row, never a second link). */
export async function findLinkByPair(
  partnerId: string,
  tenantId: string,
): Promise<PartnerTenantLinkRow | undefined> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute(sql`
      SELECT ${LINK_COLUMNS} FROM partner_tenant_links
      WHERE partner_id = ${partnerId}::uuid AND tenant_id = ${tenantId}::uuid
    `);
    return (rows.rows as unknown as PartnerTenantLinkRow[])[0];
  });
}

export interface InsertLinkInput {
  partnerId: string;
  tenantId: string;
  /** The complete consent triple (the review-pair CHECK governs: both
   * granted_at + granted_by set together or neither — the caller owns
   * the pairing, the store never mints a half-pair). */
  consentGrantedAt: string | null;
  consentGrantedBy: string | null;
  consentScope: string | null;
}

/** ONE attribution link (the consent columns land WITH the link when
 * the create act carries them — the single-act shape). */
export async function insertLink(input: InsertLinkInput): Promise<PartnerTenantLinkRow> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute(sql`
      INSERT INTO partner_tenant_links (
        id, partner_id, tenant_id, consent_granted_at, consent_granted_by, consent_scope
      ) VALUES (
        ${generateUuidV7()}, ${input.partnerId}, ${input.tenantId},
        ${input.consentGrantedAt}, ${input.consentGrantedBy}, ${input.consentScope}
      )
      RETURNING ${LINK_COLUMNS}
    `);
    return (rows.rows as unknown as PartnerTenantLinkRow[])[0]!;
  });
}

/** THE RECORD-CONSENT ACT: the consent columns' UPDATE (the review-pair
 * law holds by construction — granted_at + granted_by set together in
 * the same statement; the latest attestation stands, the operator may
 * re-record). */
export async function updateLinkConsent(
  linkId: string,
  grantedBy: string,
  scope: string,
): Promise<PartnerTenantLinkRow | undefined> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute(sql`
      UPDATE partner_tenant_links SET
        consent_granted_at = now(), consent_granted_by = ${grantedBy},
        consent_scope = ${scope}, updated_at = now(), version = version + 1
      WHERE id = ${linkId}::uuid
      RETURNING ${LINK_COLUMNS}
    `);
    return (rows.rows as unknown as PartnerTenantLinkRow[])[0];
  });
}

// -- partner_commission_statements (statements, NEVER payouts — CR-29) --

export interface PartnerCommissionStatementRow {
  id: string;
  partnerId: string;
  periodStart: string;
  periodEnd: string;
  attributedRevenue: string;
  marginPercent: string;
  commissionAmount: string;
  currencyCode: string;
  status: "DRAFT" | "FINAL";
  computedAt: string | null;
  computedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

const STATEMENT_COLUMNS = sql`id, partner_id AS "partnerId",
  period_start AS "periodStart", period_end AS "periodEnd",
  attributed_revenue::text AS "attributedRevenue",
  margin_percent::text AS "marginPercent",
  commission_amount::text AS "commissionAmount",
  currency_code AS "currencyCode", status,
  computed_at AS "computedAt", computed_by AS "computedBy",
  created_at AS "createdAt", updated_at AS "updatedAt"`;

/** The existing statement for the exact period triple (the uq partner
 * + period pair — the compute act's FINAL pre-check). */
export async function findStatementByPeriod(
  partnerId: string,
  periodStart: string,
  periodEnd: string,
): Promise<PartnerCommissionStatementRow | undefined> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute(sql`
      SELECT ${STATEMENT_COLUMNS} FROM partner_commission_statements
      WHERE partner_id = ${partnerId}::uuid
        AND period_start = ${periodStart}::date
        AND period_end = ${periodEnd}::date
    `);
    return (rows.rows as unknown as PartnerCommissionStatementRow[])[0];
  });
}

/** The partner's statements board, newest period first. */
export async function listStatements(
  partnerId: string,
): Promise<PartnerCommissionStatementRow[]> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute(sql`
      SELECT ${STATEMENT_COLUMNS} FROM partner_commission_statements
      WHERE partner_id = ${partnerId}::uuid
      ORDER BY period_start DESC, period_end DESC
    `);
    return rows.rows as unknown as PartnerCommissionStatementRow[];
  });
}

export interface UpsertStatementInput {
  partnerId: string;
  periodStart: string;
  periodEnd: string;
  /** Canonical numeric strings (numeric(19,4) — the CHECK tie governs:
   * commission = round(revenue × margin / 100, 4)). */
  attributedRevenue: string;
  marginPercent: string;
  commissionAmount: string;
  currencyCode: string;
  computedBy: string | null;
}

/** The DRAFT upsert (the recompute act): INSERT on first compute; on
 * the uq period conflict the DRAFT row refreshes IN PLACE — and a
 * FINAL row NEVER recomputes: the DO UPDATE's own WHERE guard skips
 * silently and returns NO row (the raced seal wins — the caller
 * re-reads and surfaces the typed refusal; CR-29's seal is structural,
 * never a service-only promise). */
export async function upsertDraftStatement(
  input: UpsertStatementInput,
): Promise<PartnerCommissionStatementRow | undefined> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute(sql`
      INSERT INTO partner_commission_statements (
        id, partner_id, period_start, period_end, attributed_revenue,
        margin_percent, commission_amount, currency_code, status,
        computed_at, computed_by
      ) VALUES (
        ${generateUuidV7()}, ${input.partnerId}, ${input.periodStart},
        ${input.periodEnd}, ${input.attributedRevenue}, ${input.marginPercent},
        ${input.commissionAmount}, ${input.currencyCode}, 'DRAFT', now(),
        ${input.computedBy}
      )
      ON CONFLICT (partner_id, period_start, period_end) DO UPDATE SET
        attributed_revenue = EXCLUDED.attributed_revenue,
        margin_percent = EXCLUDED.margin_percent,
        commission_amount = EXCLUDED.commission_amount,
        currency_code = EXCLUDED.currency_code,
        computed_at = now(),
        computed_by = EXCLUDED.computed_by,
        updated_at = now(),
        version = partner_commission_statements.version + 1
      WHERE partner_commission_statements.status = 'DRAFT'
      RETURNING ${STATEMENT_COLUMNS}
    `);
    return (rows.rows as unknown as PartnerCommissionStatementRow[])[0];
  });
}

/** THE FINALIZE ACT: DRAFT → FINAL (the one-way seal; an already-FINAL
 * or missing row returns undefined — the caller's typed verdict). */
export async function markStatementFinal(
  statementId: string,
): Promise<PartnerCommissionStatementRow | undefined> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute(sql`
      UPDATE partner_commission_statements SET
        status = 'FINAL', updated_at = now(), version = version + 1
      WHERE id = ${statementId}::uuid AND status = 'DRAFT'
      RETURNING ${STATEMENT_COLUMNS}
    `);
    return (rows.rows as unknown as PartnerCommissionStatementRow[])[0];
  });
}

// -- the 0241 definer projections (D-04: the cross-tenant folds) --

export interface PartnerRevenueFold {
  attributedRevenue: string;
  tenantCount: string;
  currency: string | null;
}

/**
 * THE COMMISSION REVENUE FOLD (D-04): the attributed tenants'
 * subscription_invoices (PAID/OPEN inside the window) through the 0241
 * SECURITY DEFINER projection — erp.growth_partner_commission_revenue
 * GUARDS ITSELF on erp.platform_scope_active() (the function refuses
 * outside a platform-scope transaction), so this store call rides the
 * platform UoW: the guard reads the caller's GUC through the definer.
 * Canonical numeric strings; the currency is the dominant group's code
 * (the single-currency assumption documented at the function's own
 * COMMENT; NULL when the window matched zero invoices).
 */
export async function readPartnerRevenueFold(
  partnerId: string,
  periodStart: string,
  periodEnd: string,
): Promise<PartnerRevenueFold> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute(sql`
      SELECT attributed_revenue::text AS "attributedRevenue",
             tenant_count::text AS "tenantCount", currency
      FROM erp.growth_partner_commission_revenue(
        ${partnerId}::uuid, ${periodStart}::date, ${periodEnd}::date
      )
    `);
    return (rows.rows as unknown as PartnerRevenueFold[])[0]!;
  });
}

// ---------------------------------------------------------------------------
// PHASE-065 (W-271 — T-04): the partner portal plane (D-09 — the 060
// customer-portal precedent; read-only by law — the writes live on the
// console plane).
// ---------------------------------------------------------------------------

/** One consented attributed-tenant row on the partner's board — the
 * 0241 projection's own shape (name/plan/lifecycle stage/health band
 * ONLY — NO business data columns exist in the function's return shape
 * by construction, the acceptance #3 floor asserted by the W-270 DB
 * spec's column-set check). */
export interface PartnerPortalTenantRow {
  tenantName: string;
  planKey: string | null;
  lifecycleStage: string | null;
  healthBand: string | null;
  consentGrantedAt: string | null;
}

/**
 * THE CONSENT-GATED BOARD (D-09): the partner's portal view over the
 * attributed tenants through the 0241 SECURITY DEFINER projection
 * erp.growth_partner_portal_tenants — the consent join INSIDE the
 * function is the floor (a link without a recorded consent row NEVER
 * surfaces tenant data, structurally). NO platform-scope guard on this
 * one by design (the 0241 record): the function is the partner
 * plane's own consumer surface — the caller resolves the partner
 * identity through its OWN Bearer plane first (the portal service's
 * per-request re-read), so the store call rides the plain app-role
 * connection (pre-GUC — the same class as the 0240 referral code
 * resolution; the definer grant to erp_app is the read path).
 */
export async function readPartnerPortalTenants(
  partnerId: string,
): Promise<PartnerPortalTenantRow[]> {
  const handle = ambientAnyTx() ?? db();
  const rows = await handle.execute(sql`
    SELECT tenant_name AS "tenantName", plan_key AS "planKey",
           lifecycle_stage AS "lifecycleStage", health_band AS "healthBand",
           consent_granted_at AS "consentGrantedAt"
    FROM erp.growth_partner_portal_tenants(${partnerId}::uuid)
  `);
  return rows.rows as unknown as PartnerPortalTenantRow[];
}

/**
 * THE UNCONSENTED COUNT (the honest reseller UX): a SINGLE count of the
 * partner's attribution links whose consent_granted_at IS NULL — the
 * partner sees THAT there are N attributed tenants without recorded
 * consent and NOTHING else about them (no name, no stage, no band —
 * never the link rows themselves, never the tenant ids on the wire).
 * Rides the platform UoW (the link register is platform-scoped — the
 * partner's OWN register's own scope, the same lane as the statements
 * read below).
 */
export async function countPartnerUnconsentedLinks(
  partnerId: string,
): Promise<number> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n FROM partner_tenant_links
      WHERE partner_id = ${partnerId}::uuid AND consent_granted_at IS NULL
    `);
    return rows.rows[0]?.n ?? 0;
  });
}

// ---------------------------------------------------------------------------
// PHASE-065 (W-272 — T-05, D-11): THE TELEMETRY REGISTERS — growth_settings
// (the tenant's own opt-out floor; SELECT/INSERT/UPDATE at the grants
// floor) + usage_events (THE APPEND-ONLY PRIVACY REGISTER: the closed
// event vocabulary + the five dimension columns ONLY — NO payload column
// exists by construction, so the store has nothing but closed-set dims to
// write; INSERT + SELECT only — there is NO update/delete function for
// usage_events here, EVER: a row is a fact). Both ride the ambient tenant
// UoW like every tenant-plane register above; the EMIT service opens its
// own withTenant for the write (the fire-and-forget law — never on the
// caller's transaction).
// ---------------------------------------------------------------------------

/** The tenant's own growth settings row (ONE row per tenant by the uq
 * floor; every column, no projection games). */
export interface GrowthSettingsRow {
  id: string;
  tenantId: string;
  telemetryOptOut: boolean;
  createdAt: string;
  updatedAt: string;
}

const GROWTH_SETTINGS_COLUMNS = sql`id, tenant_id AS "tenantId",
  telemetry_opt_out AS "telemetryOptOut", created_at AS "createdAt",
  updated_at AS "updatedAt"`;

/**
 * The tenant's own settings row (ONE row per tenant by the uq floor;
 * undefined = the DEFAULT state: telemetry_opt_out FALSE — telemetry ON,
 * the 0237 §1 law — the emit path treats a missing row as the default,
 * never as a refusal).
 */
export async function findGrowthSettings(): Promise<GrowthSettingsRow | undefined> {
  const tx = tenantTx();
  const rows = await tx.execute(sql`
    SELECT ${GROWTH_SETTINGS_COLUMNS} FROM growth_settings LIMIT 1
  `);
  return (rows.rows as unknown as GrowthSettingsRow[])[0];
}

/**
 * THE SETTINGS UPSERT (the tenant's own floor act): INSERT on the first
 * flip; on the uq tenant conflict the flag refreshes IN PLACE (one row
 * per tenant by construction — the ai_settings upsert class; updated_at
 * + version carry the change's own timing).
 */
export async function upsertGrowthSettings(
  telemetryOptOut: boolean,
): Promise<GrowthSettingsRow> {
  const tx = tenantTx();
  const rows = await tx.execute(sql`
    INSERT INTO growth_settings (id, tenant_id, telemetry_opt_out)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${telemetryOptOut})
    ON CONFLICT (tenant_id) DO UPDATE SET
      telemetry_opt_out = EXCLUDED.telemetry_opt_out,
      updated_at = now(),
      version = growth_settings.version + 1
    RETURNING ${GROWTH_SETTINGS_COLUMNS}
  `);
  return (rows.rows as unknown as GrowthSettingsRow[])[0]!;
}

/** The emit act's input — every member of the closed vocabulary is a
 * plain column value; there is NO payload member because there is NO
 * payload column (D-11's structural law, mirrored at the type itself). */
export interface InsertUsageEventInput {
  /** The closed vocabulary (0237's CHECK — the service mirrors the set
   * BEFORE the insert; the DB constraint is the final guard). */
  eventKey: string;
  module: string | null;
  entityType: string | null;
  featureKey: string | null;
  locale: string | null;
  planKey: string | null;
}

export interface UsageEventRow {
  id: string;
  tenantId: string;
  eventKey: string;
  module: string | null;
  entityType: string | null;
  featureKey: string | null;
  locale: string | null;
  planKey: string | null;
  occurredAt: string;
}

const USAGE_EVENT_COLUMNS = sql`id, tenant_id AS "tenantId",
  event_key AS "eventKey", module, entity_type AS "entityType",
  feature_key AS "featureKey", locale, plan_key AS "planKey",
  occurred_at AS "occurredAt"`;

/**
 * ONE append-only telemetry row under the ambient tenant GUC — the emit
 * path's single write (the service's own withTenant UoW; INSERT ONLY —
 * usage_events carries no UPDATE/DELETE grant for erp_app, and this
 * store exposes none either).
 */
export async function insertUsageEvent(
  input: InsertUsageEventInput,
): Promise<UsageEventRow> {
  const tx = tenantTx();
  const rows = await tx.execute(sql`
    INSERT INTO usage_events (
      id, tenant_id, event_key, module, entity_type, feature_key, locale, plan_key
    ) VALUES (
      ${generateUuidV7()}, erp.current_tenant_id(), ${input.eventKey},
      ${input.module}, ${input.entityType}, ${input.featureKey},
      ${input.locale}, ${input.planKey}
    )
    RETURNING ${USAGE_EVENT_COLUMNS}
  `);
  return (rows.rows as unknown as UsageEventRow[])[0]!;
}
