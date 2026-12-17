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
 */
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { getDb, type TenantDb } from "../../../infra/db/client";
import {
  ambientAnyTx,
  requireTenantContext,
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
