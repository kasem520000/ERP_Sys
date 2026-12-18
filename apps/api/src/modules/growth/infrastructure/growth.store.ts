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
 *
 * PHASE-065 (W-281 — T-14) extension: THE REFERRALS CONSOLE REGISTER —
 * the cross-tenant board over the tenant-scoped referral registers
 * rides the 0248 SECURITY DEFINER projection
 * erp.platform_referral_register (the D-04 definer law verbatim — the
 * same platform-UoW class as the 0241 fold, the guard reads the
 * caller's GUC); the console's generate act needs NO definer write —
 * the W-269 service's own withTenantOnTx lane enters the target
 * tenant's plane on the platform UoW (RLS admits the insert by
 * construction, the per-tenant-act reading of D-04's own letter).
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

// ---------------------------------------------------------------------------
// PHASE-065 (W-273 — T-06, D-13): THE CUSTOMER-HEALTH REGISTER — the
// three axes' reads + the sweep's tenant fleet + the uq-tenant upsert +
// the console board (the ADVISORY register's ONLY writer). THE
// TX-PASSING SHAPE (the finops.store precedent, disclosed): unlike the
// partner functions above — which wrap their own withPlatformScope —
// the health functions take the caller's tx EXPLICITLY, because the
// D-13 compute act is ORCHESTRATED at the service: the platform UoW's
// handle is the SAME handle the per-tenant lane (withTenantOnTx — the
// identity login path's own platform-service lane) sets the tenant GUC
// on, so the tenant-plane reads (audit_events + usage_events — RLS:
// tenant_id = erp.current_tenant_id()) must run INSIDE the caller's
// platform transaction, never in a second one.
//
// The access-plane law per read (the registers' own RLS):
// - audit_events + usage_events reads ride the TENANT lane (the caller
//   enters withTenantOnTx first — the per-tenant act, never an
//   aggregate: D-04);
// - support_tickets + customer_health_scores + tenants reads/ writes
//   ride the PLATFORM lane (the 0193/0237 platform_scope_only law);
// - every function below runs on the caller's transaction — the store
//   never opens a UoW of its own for this family.
// ---------------------------------------------------------------------------

/** The login-cadence axis' day folds: the distinct active days with a
 * login-success audit row inside the cadence window (days30) and inside
 * the shorter no-recent-logins window (days14) — ONE query, the two
 * FILTER arms (the D-13 login-cadence axis + its flag's own window). */
export interface HealthLoginDayCounts {
  days30: number;
  days14: number;
}

/**
 * THE LOGIN-CADENCE READ (the tenant lane — audit_events under the
 * tenant GUC): the distinct UTC days carrying a LOGIN-SUCCESS audit row
 * inside the windows. The action vocabulary is the caller's (the health
 * service's LOGIN_AUDIT_ACTIONS — the identity login path's own closed
 * set, passed in so the store owns SQL and the service owns the domain
 * vocabulary; bound per-literal, never interpolated).
 */
export async function readLoginDayCounts(
  tx: TenantDb,
  since30: string,
  since14: string,
  loginActions: readonly string[],
): Promise<HealthLoginDayCounts> {
  // drizzle binds a raw JS array as ONE flattened param — the ARRAY[]
  // constructor with individually-bound literals is the injection-safe
  // shape (the custom-fields.store precedent).
  const actions = sql`ARRAY[${sql.join(
    loginActions.map((action) => sql`${action}`),
    sql`, `,
  )}]::text[]`;
  // NB (the W-273 L1 catch, repaired in the same increment): the
  // 0006 audit_events policy carries a PLATFORM ARM ("tenant_id =
  // current_tenant_id() OR erp.platform_scope_active()" — the platform
  // audit review surface's own law), so on the platform tx the tenant
  // GUC alone does NOT confine the read. The health lane wants the
  // TENANT'S OWN login days — the explicit tenant_id predicate is the
  // honest confinement (the platform arm stays for its own surface,
  // never here).
  const rows = await tx.execute<{ days30: number; days14: number }>(sql`
    SELECT
      count(DISTINCT date_trunc('day', at))::int AS "days30",
      (count(DISTINCT date_trunc('day', at)) FILTER (WHERE at >= ${since14}::timestamptz))::int AS "days14"
    FROM audit_events
    WHERE tenant_id = erp.current_tenant_id()
      AND action = ANY(${actions}) AND at >= ${since30}::timestamptz
  `);
  return rows.rows[0] ?? { days30: 0, days14: 0 };
}

/**
 * THE MODULE-BREADTH READ (the tenant lane — usage_events under the
 * tenant GUC): the distinct NON-NULL module dims inside the cadence
 * window — every event shape carries the dim (the session arm's
 * module.activity + the report-run arm's report.run both name a product
 * module), so the distinct-module fold is the honest breadth signal.
 */
export async function readActiveModuleCount(
  tx: TenantDb,
  since30: string,
): Promise<number> {
  const rows = await tx.execute<{ n: number }>(sql`
    SELECT count(DISTINCT module)::int AS n FROM usage_events
    WHERE module IS NOT NULL AND occurred_at >= ${since30}::timestamptz
  `);
  return rows.rows[0]?.n ?? 0;
}

/**
 * THE SUPPORT-SIGNAL READ (the platform lane — support_tickets under
 * the platform GUC, the 0193 law): the tenant's OPEN ticket count —
 * the status ladder's non-terminal members NEW · OPEN · IN_PROGRESS
 * (the support console board's own open predicate; RESOLVED/CLOSED/SPAM
 * never count — a resolved ticket is not an open signal).
 */
export async function readOpenSupportTicketCount(
  tx: TenantDb,
  tenantId: string,
): Promise<number> {
  const rows = await tx.execute<{ n: number }>(sql`
    SELECT count(*)::int AS n FROM support_tickets
    WHERE tenant_id = ${tenantId}::uuid
      AND status IN ('NEW', 'OPEN', 'IN_PROGRESS')
  `);
  return rows.rows[0]?.n ?? 0;
}

/** One page of the sweep's tenant fleet (the keyset cursor: the page's
 * last (createdAt, tenantId) — the pages cover the whole fleet, the
 * batch bound holds the working set). */
export type HealthSweepTenantRow = {
  tenantId: string;
  createdAt: string;
}

/**
 * THE SWEEP FLEET READ (the platform lane — tenants under the platform
 * GUC): the ACTIVE tenants, keyset-paginated on (created_at, id).
 * "The ACTIVE + TRIAL fleet" reads as THIS single predicate: TRIAL is
 * the SUBSCRIPTION plane's status (a trial tenant is an ACTIVE tenant
 * row carrying a TRIAL subscription — every TRIAL tenant is admitted
 * here), while a SUSPENDED tenant — trial or not — keeps its pools
 * frozen per the standing sweep fleet law (the retention-sweep +
 * quota-sweep convention; their last computed row stands as-is).
 */
export async function readHealthSweepTenantBatch(
  tx: TenantDb,
  after: { createdAt: string; tenantId: string } | undefined,
  limit: number,
): Promise<HealthSweepTenantRow[]> {
  // The cursor is a literal branch, never a NULL-parameter dance (the
  // listReferralCodes precedent).
  const rows =
    after === undefined
      ? await tx.execute<HealthSweepTenantRow>(sql`
          SELECT id AS "tenantId", created_at::text AS "createdAt"
          FROM tenants
          WHERE status = 'ACTIVE'
          ORDER BY created_at, id
          LIMIT ${limit}
        `)
      : await tx.execute<HealthSweepTenantRow>(sql`
          SELECT id AS "tenantId", created_at::text AS "createdAt"
          FROM tenants
          WHERE status = 'ACTIVE'
            AND (created_at, id) > (${after.createdAt}::timestamptz, ${after.tenantId}::uuid)
          ORDER BY created_at, id
          LIMIT ${limit}
        `);
  return rows.rows;
}

/** The manual act's tenant-existence probe (the platform lane — the
 * finops.store platformTenantExists precedent, kept local to this
 * family's store: business modules never import each other's stores). */
export async function platformTenantExists(
  tx: TenantDb,
  tenantId: string,
): Promise<boolean> {
  const rows = await tx.execute<{ exists: boolean }>(sql`
    SELECT EXISTS (SELECT 1 FROM tenants WHERE id = ${tenantId}::uuid) AS exists
  `);
  return rows.rows[0]?.exists === true;
}

/** The stored advisory row (numeric columns as canonical text — the
 * numeric-column law; never a JS float on the wire). */
export type CustomerHealthScoreRow = {
  id: string;
  tenantId: string;
  score: string;
  band: "HEALTHY" | "WATCH" | "AT_RISK";
  loginCadenceScore: string;
  breadthScore: string;
  supportScore: string;
  riskFlags: string[];
  computedAt: string;
  computedBy: "SWEEP" | "MANUAL";
}

/** The console board's row — the stored row + the tenant's name (the
 * platform plane's own join; a tenant row cannot vanish under the FK). */
export type CustomerHealthBoardRow = CustomerHealthScoreRow & {
  tenantName: string | null;
};

const HEALTH_STORED_COLUMNS = sql`id, tenant_id AS "tenantId",
  score::text AS score, band,
  login_cadence_score::text AS "loginCadenceScore",
  breadth_score::text AS "breadthScore",
  support_score::text AS "supportScore", risk_flags AS "riskFlags",
  computed_at::text AS "computedAt", computed_by AS "computedBy"`;

/** The upsert act's input — every numeric member a canonical 2-decimal
 * string (numeric(5,2); the service derives them, the store binds
 * them). */
export interface UpsertCustomerHealthScoreInput {
  tenantId: string;
  score: string;
  band: "HEALTHY" | "WATCH" | "AT_RISK";
  loginCadenceScore: string;
  breadthScore: string;
  supportScore: string;
  riskFlags: readonly string[];
  computedBy: "SWEEP" | "MANUAL";
}

/**
 * THE REGISTER WRITER (the platform lane — customer_health_scores under
 * the platform GUC): the uq-tenant UPSERT — INSERT on the first compute,
 * refresh IN PLACE on every recompute (ONE row per tenant by
 * construction; computed_at carries the act's own stamp, computed_by the
 * act's lane — the SWEEP job or the MANUAL act). ADVISORY ONLY: this
 * is the register's ONLY writer, and it touches NOTHING else — never a
 * subscription, never an entitlement, never a lifecycle row.
 */
export async function upsertCustomerHealthScore(
  tx: TenantDb,
  input: UpsertCustomerHealthScoreInput,
): Promise<CustomerHealthScoreRow> {
  // The text[] bind: the ARRAY[] constructor with individually-bound
  // literals (the wms-store statusArray precedent; an empty flag set
  // binds as ARRAY[]::text[] — valid, the empty array).
  const flags = sql`ARRAY[${sql.join(
    input.riskFlags.map((flag) => sql`${flag}`),
    sql`, `,
  )}]::text[]`;
  const rows = await tx.execute<CustomerHealthScoreRow>(sql`
    INSERT INTO customer_health_scores (
      id, tenant_id, score, band, login_cadence_score, breadth_score,
      support_score, risk_flags, computed_by
    ) VALUES (
      ${generateUuidV7()}, ${input.tenantId}::uuid, ${input.score}::numeric(5,2),
      ${input.band}, ${input.loginCadenceScore}::numeric(5,2),
      ${input.breadthScore}::numeric(5,2), ${input.supportScore}::numeric(5,2),
      ${flags}, ${input.computedBy}
    )
    ON CONFLICT (tenant_id) DO UPDATE SET
      score = EXCLUDED.score,
      band = EXCLUDED.band,
      login_cadence_score = EXCLUDED.login_cadence_score,
      breadth_score = EXCLUDED.breadth_score,
      support_score = EXCLUDED.support_score,
      risk_flags = EXCLUDED.risk_flags,
      computed_at = now(),
      computed_by = EXCLUDED.computed_by,
      updated_at = now(),
      version = customer_health_scores.version + 1
    RETURNING ${HEALTH_STORED_COLUMNS}
  `);
  return (rows.rows as unknown as CustomerHealthScoreRow[])[0]!;
}

/**
 * THE CONSOLE BOARD (the platform lane): the per-tenant scores with
 * bands + flags, newest computed first, bounded by the caller's LIMIT
 * (the paginated-reader floor) — the platform-scope read the
 * growth.analytics.view console renders.
 */
export async function listCustomerHealthScores(
  tx: TenantDb,
  limit: number,
): Promise<CustomerHealthBoardRow[]> {
  const rows = await tx.execute<CustomerHealthBoardRow>(sql`
    SELECT h.id, h.tenant_id AS "tenantId", t.name AS "tenantName",
      h.score::text AS score, h.band,
      h.login_cadence_score::text AS "loginCadenceScore",
      h.breadth_score::text AS "breadthScore",
      h.support_score::text AS "supportScore", h.risk_flags AS "riskFlags",
      h.computed_at::text AS "computedAt", h.computed_by AS "computedBy"
    FROM customer_health_scores h
    LEFT JOIN tenants t ON t.id = h.tenant_id
    ORDER BY h.computed_at DESC, h.tenant_id
    LIMIT ${limit}
  `);
  return rows.rows;
}

// ---------------------------------------------------------------------------
// PHASE-065 (W-276 — T-09, D-16 THE CAMPAIGN LAW): THE ANNOUNCEMENT
// CAMPAIGN REGISTER — the 0237 platform-scoped register's ONLY
// reader/writer (announcement_campaigns: the bilingual jsonb pair + the
// jsonb segment + the DRAFT → SCHEDULED → ACTIVE → COMPLETED | RETIRED
// ladder with the published-shape CHECK status IN (ACTIVE, COMPLETED)
// ⇔ published_at IS NOT NULL) + the segment's per-tenant matching reads
// + the delivery's owner-user enumeration. THE TX-PASSING SHAPE (the
// health family's own precedent, disclosed at its section head): every
// function takes the caller's tx EXPLICITLY — the delivery act is
// ORCHESTRATED at the service, where the platform UoW's handle is the
// SAME handle the per-tenant lane (withTenantOnTx) sets the tenant GUC
// on, so the tenant-plane matching reads (subscriptions, tenant_settings,
// usage_events, memberships/users/roles, notifications, outbound_messages)
// must run INSIDE the caller's platform transaction, never a second one.
//
// The access-plane law per read (the registers' own RLS):
// - announcement_campaigns + tenants reads/ writes ride the PLATFORM
//   lane (the 0237 platform_scope_only law — the policy honors the
//   platform GUC, which withTenantOnTx never clears);
// - the segment arms' reads (the plan key, the plan feature keys, the
//   locale, the module breadth, the owner users) + the delivery legs
//   (the inbox dedupe probe + the outbox email probe) ride the TENANT
//   lane — the caller enters withTenantOnTx FIRST (the per-tenant act,
//   never an aggregate: D-04/D-16's own letter).
// ---------------------------------------------------------------------------

/** The 0237 register's own status ladder (the CHECK's own vocabulary). */
export type CampaignStatus =
  | "DRAFT"
  | "SCHEDULED"
  | "ACTIVE"
  | "COMPLETED"
  | "RETIRED";

/** The campaign's delivery channel (0237's CHECK: the in-app leg rides
 * the 062 InboxService; IN_APP_EMAIL adds the 041 outbox EMAIL leg). */
export type CampaignChannel = "IN_APP" | "IN_APP_EMAIL";

/** The bilingual jsonb pair as the register stores it (both locales
 * REQUIRED at the service's zod floor; the column itself is only the
 * storage shape). */
export interface CampaignBilingualText {
  ar: string;
  en: string;
}

/** The segment jsonb's OWNED shape (the closed five arms — zod-
 * validated at the service, this is the canonical parsed form; every
 * arm optional, an EMPTY segment matches the whole ACTIVE fleet). */
export interface CampaignSegment {
  /** Plan-key match: the tenant's current subscription's plan.key. */
  readonly plans?: readonly string[];
  /** Locale match: the tenant's own general.default_locale setting. */
  readonly locales?: readonly string[];
  /** Usage match: the tenant's distinct usage modules over the 30d
   * window (the W-273 breadth read) is AT LEAST this number. */
  readonly minUsageModules?: number;
  /** Feature match: the tenant's current plan's feature_keys carry the
   * key (the plan-gated feature arms). */
  readonly featureKeys?: readonly string[];
  /** Kind match: the tenants.kind dim (STANDARD | SANDBOX). */
  readonly tenantKinds?: readonly string[];
}

/** The stored campaign row (the console board's own shape). */
export type CampaignRow = {
  id: string;
  kind: "ANNOUNCEMENT" | "TIP";
  title: CampaignBilingualText;
  body: CampaignBilingualText;
  segment: CampaignSegment;
  status: CampaignStatus;
  channel: CampaignChannel;
  scheduledAt: string | null;
  publishedAt: string | null;
  completedAt: string | null;
  deliveredCount: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

const CAMPAIGN_COLUMNS = sql`id, kind, title::jsonb AS "title", body::jsonb AS "body",
  segment::jsonb AS "segment", status, channel,
  scheduled_at::text AS "scheduledAt", published_at::text AS "publishedAt",
  completed_at::text AS "completedAt", delivered_count AS "deliveredCount",
  created_by AS "createdBy", created_at::text AS "createdAt",
  updated_at::text AS "updatedAt"`;

/** THE CREATE ACT's writer (the platform lane): the DRAFT row lands
 * with the bilingual pair + the segment + the channel + the optional
 * schedule — published_at stays NULL (the published-shape CHECK's own
 * DRAFT arm), delivered_count 0. */
export async function insertCampaign(
  tx: TenantDb,
  input: {
    kind: "ANNOUNCEMENT" | "TIP";
    title: CampaignBilingualText;
    body: CampaignBilingualText;
    segment: CampaignSegment;
    channel: CampaignChannel;
    scheduledAt: string | null;
    createdBy: string;
  },
): Promise<CampaignRow> {
  const rows = await tx.execute<CampaignRow>(sql`
    INSERT INTO announcement_campaigns (
      id, kind, title, body, segment, status, channel, scheduled_at, created_by
    ) VALUES (
      ${generateUuidV7()}, ${input.kind}, ${JSON.stringify(input.title)}::jsonb,
      ${JSON.stringify(input.body)}::jsonb, ${JSON.stringify(input.segment)}::jsonb,
      ${input.scheduledAt === null ? "DRAFT" : "SCHEDULED"}, ${input.channel},
      ${input.scheduledAt}, ${input.createdBy}
    )
    RETURNING ${CAMPAIGN_COLUMNS}
  `);
  return rows.rows[0]!;
}

/** The id probe (the console's every act + the delivery's read). */
export async function findCampaignById(
  tx: TenantDb,
  campaignId: string,
): Promise<CampaignRow | undefined> {
  const rows = await tx.execute<CampaignRow>(sql`
    SELECT ${CAMPAIGN_COLUMNS} FROM announcement_campaigns
    WHERE id = ${campaignId}::uuid LIMIT 1
  `);
  return rows.rows[0];
}

/** The console board (newest first; the status filter is a literal
 * branch, never a NULL-parameter dance — the listReferralCodes
 * precedent). */
export async function listCampaigns(
  tx: TenantDb,
  status?: CampaignStatus,
  limit: number = 200,
): Promise<CampaignRow[]> {
  const rows =
    status === undefined
      ? await tx.execute<CampaignRow>(sql`
          SELECT ${CAMPAIGN_COLUMNS} FROM announcement_campaigns
          ORDER BY created_at DESC
          LIMIT ${limit}
        `)
      : await tx.execute<CampaignRow>(sql`
          SELECT ${CAMPAIGN_COLUMNS} FROM announcement_campaigns
          WHERE status = ${status}
          ORDER BY created_at DESC
          LIMIT ${limit}
        `);
  return rows.rows;
}

/** THE AUTHORING UPDATE's writer (the platform lane — the DRAFT-plane
 * patch: title/body/segment/channel/scheduled_at; the guarded UPDATE
 * refuses a non-DRAFT row by matching the status in the WHERE clause,
 * returning undefined for the caller's typed ladder refusal). */
export async function updateCampaignDraft(
  tx: TenantDb,
  campaignId: string,
  patch: {
    title?: CampaignBilingualText;
    body?: CampaignBilingualText;
    segment?: CampaignSegment;
    channel?: CampaignChannel;
    scheduledAt?: string | null;
  },
): Promise<CampaignRow | undefined> {
  const rows = await tx.execute<CampaignRow>(sql`
    UPDATE announcement_campaigns SET
      title = COALESCE(${patch.title === undefined ? null : sql`${JSON.stringify(patch.title)}::jsonb`}, title),
      body = COALESCE(${patch.body === undefined ? null : sql`${JSON.stringify(patch.body)}::jsonb`}, body),
      segment = COALESCE(${patch.segment === undefined ? null : sql`${JSON.stringify(patch.segment)}::jsonb`}, segment),
      channel = COALESCE(${patch.channel ?? null}, channel),
      scheduled_at = CASE
        WHEN ${patch.scheduledAt === undefined} THEN scheduled_at
        ELSE ${patch.scheduledAt ?? null}
      END,
      updated_at = now(), version = version + 1
    WHERE id = ${campaignId}::uuid AND status = 'DRAFT'
    RETURNING ${CAMPAIGN_COLUMNS}
  `);
  return rows.rows[0];
}

/**
 * THE ACTIVATE ACT's writer (the platform lane): DRAFT or SCHEDULED →
 * ACTIVE + the published_at stamp (the published-shape CHECK's own
 * required shape — the guarded UPDATE lands published_at exactly when
 * the status lands ACTIVE; a retired/completed row never matches, the
 * caller's typed ladder refusal fires).
 */
export async function activateCampaign(
  tx: TenantDb,
  campaignId: string,
): Promise<CampaignRow | undefined> {
  const rows = await tx.execute<CampaignRow>(sql`
    UPDATE announcement_campaigns SET
      status = 'ACTIVE', published_at = now(),
      updated_at = now(), version = version + 1
    WHERE id = ${campaignId}::uuid AND status IN ('DRAFT', 'SCHEDULED')
    RETURNING ${CAMPAIGN_COLUMNS}
  `);
  return rows.rows[0];
}

/** THE RETIRE ACT's writer (the platform lane): ACTIVE → RETIRED, the
 * honest manual terminal (published_at KEPT — a retired campaign's
 * delivery evidence stands). */
export async function retireCampaign(
  tx: TenantDb,
  campaignId: string,
): Promise<CampaignRow | undefined> {
  const rows = await tx.execute<CampaignRow>(sql`
    UPDATE announcement_campaigns SET
      status = 'RETIRED', completed_at = now(),
      updated_at = now(), version = version + 1
    WHERE id = ${campaignId}::uuid AND status = 'ACTIVE'
    RETURNING ${CAMPAIGN_COLUMNS}
  `);
  return rows.rows[0];
}

/**
 * THE COMPLETE ACT's writer (the platform lane): ACTIVE → COMPLETED +
 * the completed_at stamp — the delivery act's own terminal when every
 * matching tenant of the pass is covered (published_at KEPT; the
 * completed campaign stays deliverable for NEW matching tenants — the
 * re-run is idempotent by the inbox dedupe law).
 */
export async function completeCampaign(
  tx: TenantDb,
  campaignId: string,
): Promise<CampaignRow | undefined> {
  const rows = await tx.execute<CampaignRow>(sql`
    UPDATE announcement_campaigns SET
      status = 'COMPLETED', completed_at = now(),
      updated_at = now(), version = version + 1
    WHERE id = ${campaignId}::uuid AND status = 'ACTIVE'
    RETURNING ${CAMPAIGN_COLUMNS}
  `);
  return rows.rows[0];
}

/** The delivered_count increment (the platform lane — the delivery act's
 * own counter: +1 per tenant whose pass landed at least one new
 * delivery row; the evidence rows are the inbox/outbox registers' own). */
export async function incrementCampaignDelivered(
  tx: TenantDb,
  campaignId: string,
): Promise<void> {
  await tx.execute(sql`
    UPDATE announcement_campaigns SET
      delivered_count = delivered_count + 1,
      updated_at = now(), version = version + 1
    WHERE id = ${campaignId}::uuid
  `);
}

/** The sweep's ACTIVATION lane (the platform lane): the SCHEDULED
 * campaigns whose scheduled_at has arrived (scheduled_at <= now),
 * oldest schedule first — the daily sweep activates each of them in
 * turn (the manual activate act shares the same writer). */
export async function readDueScheduledCampaigns(
  tx: TenantDb,
  now: string,
): Promise<CampaignRow[]> {
  const rows = await tx.execute<CampaignRow>(sql`
    SELECT ${CAMPAIGN_COLUMNS} FROM announcement_campaigns
    WHERE status = 'SCHEDULED' AND scheduled_at IS NOT NULL
      AND scheduled_at <= ${now}::timestamptz
    ORDER BY scheduled_at, id
  `);
  return rows.rows;
}

/** The sweep's DELIVERY lane (the platform lane): the ACTIVE campaigns
 * (the daily pass delivers each; the per-tenant dedupe makes the pass
 * idempotent, so a growing fleet's NEW matching tenants receive the
 * campaign on the next pass — the D-20 trial-nudge class's own
 * reading). */
export async function listActiveCampaigns(tx: TenantDb): Promise<CampaignRow[]> {
  const rows = await tx.execute<CampaignRow>(sql`
    SELECT ${CAMPAIGN_COLUMNS} FROM announcement_campaigns
    WHERE status = 'ACTIVE'
    ORDER BY published_at, id
  `);
  return rows.rows;
}

/** One page of the delivery pass's tenant fleet (the platform lane —
 * the health sweep's own keyset shape, extended with the tenants.kind
 * dim the segment's kind arm reads; the pages cover the whole ACTIVE
 * fleet, the batch bound holds the working set). */
export type CampaignFleetRow = {
  tenantId: string;
  createdAt: string;
  kind: string;
};

export async function readCampaignFleetBatch(
  tx: TenantDb,
  after: { createdAt: string; tenantId: string } | undefined,
  limit: number,
): Promise<CampaignFleetRow[]> {
  const rows =
    after === undefined
      ? await tx.execute<CampaignFleetRow>(sql`
          SELECT id AS "tenantId", created_at::text AS "createdAt", kind
          FROM tenants
          WHERE status = 'ACTIVE'
          ORDER BY created_at, id
          LIMIT ${limit}
        `)
      : await tx.execute<CampaignFleetRow>(sql`
          SELECT id AS "tenantId", created_at::text AS "createdAt", kind
          FROM tenants
          WHERE status = 'ACTIVE'
            AND (created_at, id) > (${after.createdAt}::timestamptz, ${after.tenantId}::uuid)
          ORDER BY created_at, id
          LIMIT ${limit}
        `);
  return rows.rows;
}

// ---------------------------------------------------------------------------
// PHASE-065 (W-276 — T-09, D-16): THE SEGMENT ARMS' PER-TENANT READS +
// THE OWNER-USER ENUMERATION — every read below runs on the caller's
// tx INSIDE the withTenantOnTx lane (the tenant GUC set on the shared
// platform handle; subscriptions/tenant_settings/usage_events/
// memberships are RLS tenant-isolated — the lane is what makes the
// arms real, structurally).
// ---------------------------------------------------------------------------

/** The plan arm's read (the tenant lane): the CURRENT subscription's
 * plan key — the newest non-CANCELLED subscription (the
 * config-repository's findCurrentPlan precedent; a tenant with no
 * subscription carries the honest NULL). */
export async function readTenantPlanKey(
  tx: TenantDb,
): Promise<string | null> {
  const rows = await tx.execute<{ planKey: string | null }>(sql`
    SELECT p.key AS "planKey"
    FROM subscriptions s
    JOIN plans p ON p.id = s.plan_id
    WHERE s.status <> 'CANCELLED'
    ORDER BY s.created_at DESC LIMIT 1
  `);
  return rows.rows[0]?.planKey ?? null;
}

/** The feature arm's read (the tenant lane): the current plan's
 * feature_keys (the plan-gated feature arms — the entitlement
 * derivation's own source column; the newest non-CANCELLED
 * subscription's plan). */
export async function readTenantPlanFeatureKeys(
  tx: TenantDb,
): Promise<string[]> {
  const rows = await tx.execute<{ featureKeys: string[] }>(sql`
    SELECT p.feature_keys AS "featureKeys"
    FROM subscriptions s
    JOIN plans p ON p.id = s.plan_id
    WHERE s.status <> 'CANCELLED'
    ORDER BY s.created_at DESC LIMIT 1
  `);
  return rows.rows[0]?.featureKeys ?? [];
}

/** The locale arm's read (the tenant lane): the tenant's own
 * general.default_locale setting (the registration's country-derived
 * default — the tenant's own locale, the value the segment's locales
 * arm matches; absent row = the honest 'ar' default the settings plane
 * itself declares). */
export async function readTenantLocale(tx: TenantDb): Promise<string> {
  const rows = await tx.execute<{ locale: string | null }>(sql`
    SELECT value#>>'{}' AS locale FROM tenant_settings
    WHERE key = 'general.default_locale' LIMIT 1
  `);
  const locale = rows.rows[0]?.locale;
  return locale === null || locale === undefined || locale === "" ? "ar" : locale;
}

/**
 * THE OWNER-USER ENUMERATION (the tenant lane — the delivery's own
 * audience): EVERY ACTIVE owner membership's user (id + email + locale),
 * oldest membership first — the InboxService.ownerTarget read's own
 * vocabulary WITHOUT its LIMIT 1 (a tenant may carry several owners;
 * the campaign addresses them ALL — each owner's row deduped per
 * (campaign, user), the uq_notifications_dedupe law).
 */
export type TenantOwnerUser = {
  userId: string;
  email: string;
  locale: string;
}

export async function readTenantOwnerUsers(
  tx: TenantDb,
): Promise<TenantOwnerUser[]> {
  const rows = await tx.execute<TenantOwnerUser>(sql`
    SELECT u.id AS "userId", u.email, u.locale
    FROM memberships m
    JOIN users u ON u.id = m.user_id
    JOIN roles r ON r.id = m.role_id AND r.tenant_id = m.tenant_id
    WHERE m.tenant_id = erp.current_tenant_id() AND r.key = 'owner'
      AND m.status = 'ACTIVE'
    ORDER BY m.created_at
  `);
  return rows.rows;
}

/** The campaign email leg's idempotence probe (the tenant lane): has
 * the (campaign, recipient) pair already enqueued an outbox row? (The
 * inbox leg's idempotence is STRUCTURAL — uq_notifications_dedupe;
 * the email leg's is THIS probe + the outbox's own documented
 * at-least-once law; the probe runs inside the same per-tenant UoW,
 * so the normal daily pass never double-enqueues.) */
export async function campaignEmailAlreadyEnqueued(
  tx: TenantDb,
  campaignId: string,
  recipient: string,
): Promise<boolean> {
  const rows = await tx.execute<{ exists: boolean }>(sql`
    SELECT EXISTS (
      SELECT 1 FROM outbound_messages
      WHERE source_type = 'GROWTH_CAMPAIGN'
        AND source_id = ${campaignId}::uuid
        AND recipient = ${recipient}
    ) AS exists
  `);
  return rows.rows[0]?.exists === true;
}

// ---------------------------------------------------------------------------
// PHASE-065 (W-280 — T-13, D-20 THE CONVERSION LAW): THE TRIAL-EXPIRY
// NUDGE READS — the daily pass's platform-lane candidates read + the
// email leg's idempotence probe (the campaign delivery pattern's own
// vocabulary, this family's scheduled-mark reading).
// ---------------------------------------------------------------------------

/**
 * One TRIAL subscription in the sweep's outer window (the platform lane):
 * the tenant + the subscription + the trial's own end stamp — the
 * service's pure window function resolves WHICH mark (T-7/T-3/T-1/T+0)
 * the candidate falls in, never the read (the read carries the OUTER
 * bound only — every trial whose end DATE is within today..today+8; the
 * day-granular mark resolution is a pure function the spec pins).
 */
export type TrialNudgeCandidateRow = {
  tenantId: string;
  subscriptionId: string;
  trialEndsAt: string;
};

/**
 * THE DAILY PASS'S CANDIDATES (the platform lane): every TRIAL
 * subscription whose trial_ends_at falls inside the sweep's outer bound
 * — [fromIso, toIso] — on an ACTIVE tenant (the campaign fleet's own
 * delivery-audience law: the platform's outbound lane addresses the
 * ACTIVE fleet, never a suspended tenant's inbox).
 *
 * THE DEFINER SEAM (the W-280 DB-spec catch, disclosed + repaired in the
 * same increment): `subscriptions` is tenant-RLS'd, so the platform GUC
 * CANNOT list it — a raw subscriptions read under withPlatformScope is
 * silently RLS-filtered to ZERO rows (the first DB run of this wave
 * proved it: matched 0, no nudges, the silent no-op). The read rides
 * migration 0021's own sanctioned cross-tenant scheduler projection
 * `erp.subscriptions_needing_attention()` (its header's exact letter:
 * "subscriptions are tenant-RLS'd so the platform GUC cannot list them
 * — this definer projection is the sanctioned cross-tenant read for the
 * billing scheduler") — the trial-nudge pass IS a billing-scheduler-class
 * daily read, the same worklist the billing daily pass itself walks. The
 * projection carries each tenant's LATEST non-CANCELLED subscription
 * (DISTINCT ON tenant_id), so the status filter is the honest corpus
 * floor (a non-TRIAL tenant structurally never appears — the
 * acceptance's own negative arm) and the `tenants` join (platform-visible
 * under the platform GUC) enforces the ACTIVE-fleet law.
 */
export async function readTrialNudgeCandidates(
  tx: TenantDb,
  fromIso: string,
  toIso: string,
): Promise<TrialNudgeCandidateRow[]> {
  const rows = await tx.execute<TrialNudgeCandidateRow>(sql`
    SELECT s.tenant_id AS "tenantId", s.subscription_id AS "subscriptionId",
           s.trial_ends_at::text AS "trialEndsAt"
    FROM erp.subscriptions_needing_attention() s
    JOIN tenants t ON t.id = s.tenant_id
    WHERE s.status = 'TRIAL' AND s.trial_ends_at IS NOT NULL
      AND t.status = 'ACTIVE'
      AND s.trial_ends_at >= ${fromIso}::timestamptz
      AND s.trial_ends_at <= ${toIso}::timestamptz
    ORDER BY s.trial_ends_at, s.tenant_id
  `);
  return rows.rows;
}

/**
 * The trial-nudge email leg's idempotence probe (the tenant lane — the
 * campaignEmailAlreadyEnqueued shape, adapted to the NUDGE seam's own
 * evidence law): the (mark, tenant) pair's composite key
 * `trial-nudge:{mark}:{tenantId}` rides the outbox row's correlation_id
 * (source_id is a UUID COLUMN — migration 0064 — so it carries the
 * TENANT's own id, the digest-nudge precedent's subject-entity shape:
 * the 041 digest nudges bind source_id to the invoice/task/contract
 * they are ABOUT, this nudge is ABOUT the tenant's trial); the probe
 * reads the pair (source_type 'NUDGE', correlation_id, recipient)
 * inside the same per-tenant UoW, so the normal daily pass never
 * double-enqueues.
 */
export async function trialNudgeEmailAlreadyEnqueued(
  tx: TenantDb,
  dedupeKey: string,
  recipient: string,
): Promise<boolean> {
  const rows = await tx.execute<{ exists: boolean }>(sql`
    SELECT EXISTS (
      SELECT 1 FROM outbound_messages
      WHERE source_type = 'NUDGE'
        AND correlation_id = ${dedupeKey}
        AND recipient = ${recipient}
    ) AS exists
  `);
  return rows.rows[0]?.exists === true;
}

// ---------------------------------------------------------------------------
// PHASE-065 (W-276 — T-09): THE TIPS SIGNAL READS — the frozen registry's
// own closed signal set, resolved per tenant on the caller's tx INSIDE
// the withTenantOnTx lane (the dashboard's session read enters the
// caller's own tenant scope the same way).
// ---------------------------------------------------------------------------

/** The tenant's usage signals over the 30-day window (ONE query over
 * usage_events — the distinct non-null module SET (the tips' own module
 * arms — the breadth count derives at the service) + the per-key event
 * counts of the closed vocabulary the tips predicates read). */
export type TipUsageSignals = {
  modules: string[];
  reportRuns: number;
  entityCreated: number;
  featureAdopted: number;
}

export async function readTipUsageSignals(
  tx: TenantDb,
  since30: string,
): Promise<TipUsageSignals> {
  const rows = await tx.execute<TipUsageSignals>(sql`
    SELECT
      array_agg(DISTINCT module) FILTER (WHERE module IS NOT NULL) AS modules,
      count(*) FILTER (WHERE event_key = 'report.run')::int AS "reportRuns",
      count(*) FILTER (WHERE event_key = 'entity.created')::int AS "entityCreated",
      count(*) FILTER (WHERE event_key = 'feature.adopted')::int AS "featureAdopted"
    FROM usage_events
    WHERE occurred_at >= ${since30}::timestamptz
  `);
  return rows.rows[0] ?? { modules: [], reportRuns: 0, entityCreated: 0, featureAdopted: 0 };
}

/** The first-invoice flag (the tenant lane): the tenant has at least
 * one POSTED sales invoice (the reports-after-invoice tip's own
 * signal — the posting engine's own truth, never a telemetry guess). */
export async function readTenantHasPostedInvoice(tx: TenantDb): Promise<boolean> {
  const rows = await tx.execute<{ exists: boolean }>(sql`
    SELECT EXISTS (
      SELECT 1 FROM sales_invoices WHERE status = 'POSTED'
    ) AS exists
  `);
  return rows.rows[0]?.exists === true;
}

/** The stock-counts signal (the tenant lane): the tenant's stock-count
 * rows ever (any status — the inventory tip's own "you use inventory
 * but never counted" gap reads the register's existence, not its
 * status ladder). */
export async function readTenantStockCountCount(tx: TenantDb): Promise<number> {
  const rows = await tx.execute<{ n: number }>(sql`
    SELECT count(*)::int AS n FROM stock_counts
  `);
  return rows.rows[0]?.n ?? 0;
}

/** The active-user signal (the tenant lane): the tenant's ACTIVE
 * memberships (the invite-team tip's own "a one-user tenant" gap). */
export async function readTenantActiveUserCount(tx: TenantDb): Promise<number> {
  const rows = await tx.execute<{ n: number }>(sql`
    SELECT count(*)::int AS n FROM memberships WHERE status = 'ACTIVE'
  `);
  return rows.rows[0]?.n ?? 0;
}

// ---------------------------------------------------------------------------
// PHASE-065 (W-281 — T-14): the referrals console register (the platform
// plane's cross-tenant board — the D-04 definer law; the W-269 referral
// engine's own deferred console wave).
// ---------------------------------------------------------------------------

/** The console register's row (the 0248 definer projection's own
 * shape): the code row's register columns + the referrer tenant's own
 * credit SUM (the D-07 fold over the append-only ledger — grants
 * positive, applications negative, never a mutated balance column). */
export interface PlatformReferralRegisterRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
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
 * THE CONSOLE REGISTER READ (D-04 — migration 0248): the cross-tenant
 * board over the tenant-scoped referral_codes + reward_credits
 * registers rides the SECURITY DEFINER projection
 * erp.platform_referral_register, NEVER a policy widening and never an
 * app-level tenant iteration — the in-body erp.platform_scope_active()
 * guard reads the caller's GUC, which is why this call rides the
 * platform UoW (the 0241 fold's own disclosure verbatim). The
 * created_at DESC order with the id tiebreak; the limit clamped
 * in-function 1..100 (the service seam validates first — the function
 * is the second belt).
 */
export async function platformReferralRegister(
  limit: number,
): Promise<readonly PlatformReferralRegisterRow[]> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<PlatformReferralRegisterRow>(sql`
      SELECT * FROM erp.platform_referral_register(${limit})`);
    return rows.rows;
  });
}
