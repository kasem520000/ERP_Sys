import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import type { TenantDb } from "../../../infra/db/client";

/**
 * PHASE-053 (W-60 — T-10, D-12): the bank-guarantees register's own
 * store — the 0137 register's CRUD + the expiry sweep's probes, bound
 * to the ambient tenant transaction. The window law (expiry >= issue),
 * the magnitude law (amount > 0, margin >= 0), and the release stamp
 * law are the migration's own floors — the service layer surfaces them
 * typed BEFORE the SQL.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("guarantees access requires an ambient tenant scope");
  }
  return context.tx;
}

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

const GUARANTEE_COLUMNS = sql`id, guarantee_no AS "guaranteeNo", kind, beneficiary,
  issuer_bank AS "issuerBank", issue_date AS "issueDate", expiry_date AS "expiryDate",
  currency_code AS "currencyCode", exchange_rate::text AS "exchangeRate", amount::text AS amount,
  margin_amount::text AS "marginAmount", status, released_at AS "releasedAt", note,
  note_ar AS "noteAr", created_at AS "createdAt", updated_at AS "updatedAt"`;

export async function listGuarantees(filter: {
  status?: string;
  kind?: string;
}): Promise<GuaranteeRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${GUARANTEE_COLUMNS} FROM bank_guarantees
    WHERE (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null})
      AND (${filter.kind ?? null}::text IS NULL OR kind = ${filter.kind ?? null})
    ORDER BY expiry_date, guarantee_no
  `);
  return rows.rows as unknown as GuaranteeRow[];
}

export async function findGuaranteeById(id: string): Promise<GuaranteeRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${GUARANTEE_COLUMNS} FROM bank_guarantees WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as GuaranteeRow[])[0];
}

export async function insertGuarantee(input: {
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
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
}): Promise<GuaranteeRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO bank_guarantees (id, tenant_id, guarantee_no, kind, beneficiary, issuer_bank,
                                 issue_date, expiry_date, currency_code, exchange_rate, amount,
                                 margin_amount, status, note, note_ar, created_by, updated_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.guaranteeNo}, ${input.kind},
            ${input.beneficiary}, ${input.issuerBank}, ${input.issueDate}, ${input.expiryDate},
            ${input.currencyCode}, ${input.exchangeRate}, ${input.amount}, ${input.marginAmount},
            'ACTIVE', ${input.note}, ${input.noteAr}, ${input.createdBy}, ${input.createdBy})
    RETURNING ${GUARANTEE_COLUMNS}
  `);
  return (rows.rows as unknown as GuaranteeRow[])[0]!;
}

export async function updateGuaranteeStatus(
  id: string,
  status: "ACTIVE" | "RELEASED" | "EXPIRED" | "CANCELLED",
  actorId: string | null,
): Promise<GuaranteeRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE bank_guarantees SET
      status = ${status},
      released_at = CASE WHEN ${status} = 'RELEASED' THEN now() ELSE released_at END,
      version = version + 1, updated_at = now(), updated_by = ${actorId}
    WHERE id = ${id}
    RETURNING ${GUARANTEE_COLUMNS}
  `);
  return (rows.rows as unknown as GuaranteeRow[])[0];
}

// -- the expiry sweep's own probes (the DB-clock law — every date
//    derives from CURRENT_DATE inside the SQL, never JS) ----------------

export interface SweepHitRow {
  id: string;
  guaranteeNo: string;
  kind: string;
  beneficiary: string;
  expiryDate: string;
  daysToExpiry: number;
  currencyCode: string;
  amount: string;
}

/** The ACTIVE guarantees inside the ladder's DISJOINT band — the
 * expiry window (CURRENT_DATE + floor, CURRENT_DATE + ceiling] with
 * floor = 0 meaning "strictly future"; the day-band (ceiling 0,
 * floor 0) reads expiry = CURRENT_DATE exactly. One probe per window;
 * a row never lands in two bands (the 049/051 disjoint-band law). */
export async function activeGuaranteesWithinDays(
  ceiling: number,
  floor: number,
): Promise<SweepHitRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT id, guarantee_no AS "guaranteeNo", kind, beneficiary,
           expiry_date AS "expiryDate",
           (expiry_date - CURRENT_DATE)::int AS "daysToExpiry",
           currency_code AS "currencyCode", amount::text AS amount
    FROM bank_guarantees
    WHERE status = 'ACTIVE'
      AND expiry_date <= CURRENT_DATE + ${ceiling}::int
      AND (CASE WHEN ${floor} = 0 AND ${ceiling} = 0
                THEN expiry_date = CURRENT_DATE
                ELSE expiry_date > CURRENT_DATE + ${floor}::int END)
    ORDER BY expiry_date, guarantee_no
    LIMIT 500
  `);
  return rows.rows as unknown as SweepHitRow[];
}

/** The ladder's terminus: the ACTIVE guarantees whose expiry already
 * passed — the sweep stamps them EXPIRED and alerts once. */
export async function activeGuaranteesExpired(): Promise<SweepHitRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT id, guarantee_no AS "guaranteeNo", kind, beneficiary,
           expiry_date AS "expiryDate",
           (expiry_date - CURRENT_DATE)::int AS "daysToExpiry",
           currency_code AS "currencyCode", amount::text AS amount
    FROM bank_guarantees
    WHERE status = 'ACTIVE'
      AND expiry_date < CURRENT_DATE
    ORDER BY expiry_date, guarantee_no
    LIMIT 500
  `);
  return rows.rows as unknown as SweepHitRow[];
}

export async function stampGuaranteeExpired(id: string): Promise<boolean> {
  const rows = await tenantTx().execute(sql`
    UPDATE bank_guarantees SET status = 'EXPIRED', version = version + 1,
           updated_at = now()
    WHERE id = ${id} AND status = 'ACTIVE'
  `);
  return rows.rowCount === 1;
}
