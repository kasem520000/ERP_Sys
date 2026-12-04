import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-054 (W-74 — R-05/IAS 33, the v3.2/CR-50 addition): THE EQUITY
 * SHARE MOVEMENTS STORE — the ONLY writer of the 0151 register (the IAS
 * 33 weighted-average share register). Every statement runs in the
 * caller's ambient tenant UoW (the stores-before pattern).
 *
 * THE REQUIRES_VERIFICATION LAW (the register's own letter): the share
 * data is TENANT-ENTERED with source evidence (the movement's own
 * source_ref) — never a seed, never a fabricated register. The EPS is a
 * STATEMENT COMPUTATION over this register (ledger-free by design: the
 * register is evidence data, the EPS never posts — the 0151 red-line
 * note carried verbatim).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("equity share movements access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface EquityShareMovementRow {
  readonly id: string;
  readonly movementNo: string;
  readonly movementDate: string;
  readonly movementKind: "ISSUE" | "BUYBACK" | "CONVERSION" | "OTHER";
  /** The signed quantity (+ISSUE −BUYBACK — the direction law rides the kind). */
  readonly quantity: string;
  readonly consideration: string | null;
  readonly currencyCode: string;
  readonly sourceRef: string;
  readonly description: string | null;
  readonly descriptionAr: string | null;
  readonly createdBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

const MOVEMENT_COLUMNS = sql`id, movement_no AS "movementNo", movement_date AS "movementDate",
  movement_kind AS "movementKind", quantity::text AS "quantity",
  consideration::text AS "consideration", currency_code AS "currencyCode",
  source_ref AS "sourceRef", description, description_ar AS "descriptionAr",
  created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt", version`;

export async function insertMovement(input: {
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
}): Promise<EquityShareMovementRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO equity_share_movements (id, tenant_id, created_by, movement_no, movement_date,
      movement_kind, quantity, consideration, currency_code, source_ref, description, description_ar)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.createdBy}, ${input.movementNo},
      ${input.movementDate}, ${input.movementKind}, ${input.quantity}::numeric(19,4),
      ${input.consideration}::numeric(19,4), ${input.currencyCode}, ${input.sourceRef},
      ${input.description}, ${input.descriptionAr})
    RETURNING ${MOVEMENT_COLUMNS}
  `);
  return (rows.rows as unknown as EquityShareMovementRow[])[0]!;
}

export async function findMovementById(id: string): Promise<EquityShareMovementRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${MOVEMENT_COLUMNS} FROM equity_share_movements WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as EquityShareMovementRow[])[0];
}

export async function listMovements(filter?: {
  fromDate?: string;
  toDate?: string;
}): Promise<EquityShareMovementRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${MOVEMENT_COLUMNS} FROM equity_share_movements
    WHERE (${filter?.fromDate ?? null}::date IS NULL OR movement_date >= ${filter?.fromDate ?? null}::date)
      AND (${filter?.toDate ?? null}::date IS NULL OR movement_date <= ${filter?.toDate ?? null}::date)
    ORDER BY movement_date, movement_no
  `);
  return rows.rows as unknown as EquityShareMovementRow[];
}

/**
 * THE WEIGHTED-AVERAGE READ (IAS 33 — the register's own read): every
 * movement dated on/before the window's end, ordered — the service's
 * own pure fold (the time-weighted staircase) consumes this read; the
 * register is the ONLY source (zero fabricated balances).
 */
export async function listMovementsUpTo(
  date: string,
): Promise<EquityShareMovementRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${MOVEMENT_COLUMNS} FROM equity_share_movements
    WHERE movement_date <= ${date}::date
    ORDER BY movement_date, movement_no
  `);
  return rows.rows as unknown as EquityShareMovementRow[];
}

/** The register's own outstanding count at a date (all movements ≤ date). */
export async function outstandingSharesAt(date: string): Promise<string> {
  const rows = await tenantTx().execute<{ total: string }>(sql`
    SELECT COALESCE(SUM(quantity), 0)::text AS total FROM equity_share_movements
    WHERE movement_date <= ${date}::date
  `);
  return rows.rows[0]?.total ?? "0";
}
