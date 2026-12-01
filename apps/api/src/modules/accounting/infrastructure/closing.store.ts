import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import type { TenantDb } from "../../../infra/db/client";

/**
 * PHASE-053 (W-62 — T-12, PP-09/A-04) — THE CLOSING CHECKLIST STORE:
 * the tenant's own persisted close plan over `closing_checklists` +
 * `closing_checklist_items` (the 0146 tables). The plan RECORDS and
 * GATES; the close act drives the STANDING period machinery
 * (PeriodService's soft-close + lock with the live PC-04 gate) —
 * zero parallel computation, zero ledger effects from this store.
 *
 * The item stamps are append-once (the terminal-state law): VERIFIED
 * carries verified_at + verified_by + the evidence bag; WAIVED carries
 * waived_at + waived_by + the mandatory reason. The 0146 CHECK floors
 * hold the shapes; the store's UPDATEs are the typed single-column
 * transitions the service composes.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("closing checklist access requires an ambient tenant scope");
  }
  return context.tx;
}

export type ClosingChecklistStatus = "OPEN" | "COMPLETED" | "CANCELLED";
export type ClosingItemKind = "RECONCILIATION" | "REPORT" | "REVIEW" | "CUSTOM";
export type ClosingItemStatus = "PENDING" | "VERIFIED" | "WAIVED";
export type ReconKind =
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

export interface ClosingChecklistRow {
  id: string;
  fiscalPeriodId: string;
  status: ClosingChecklistStatus;
  completedAt: string | null;
  completedBy: string | null;
  description: string | null;
  descriptionAr: string | null;
}

export interface ClosingChecklistItemRow {
  id: string;
  checklistId: string;
  position: number;
  itemKind: ClosingItemKind;
  reconKind: ReconKind | null;
  title: string;
  titleAr: string | null;
  detail: string | null;
  isBlocking: boolean;
  status: ClosingItemStatus;
  verifiedAt: string | null;
  verifiedBy: string | null;
  evidence: unknown;
  waivedAt: string | null;
  waivedBy: string | null;
  waiveReason: string | null;
}

const CHECKLIST_COLUMNS = sql`id, fiscal_period_id AS "fiscalPeriodId", status,
  completed_at AS "completedAt", completed_by AS "completedBy",
  description, description_ar AS "descriptionAr"`;

const ITEM_COLUMNS = sql`id, checklist_id AS "checklistId", position,
  item_kind AS "itemKind", recon_kind AS "reconKind", title,
  title_ar AS "titleAr", detail, is_blocking AS "isBlocking", status,
  verified_at AS "verifiedAt", verified_by AS "verifiedBy", evidence,
  waived_at AS "waivedAt", waived_by AS "waivedBy",
  waive_reason AS "waiveReason"`;

export async function insertChecklist(input: {
  fiscalPeriodId: string;
  description?: string | null;
  descriptionAr?: string | null;
  createdBy: string | null;
}): Promise<ClosingChecklistRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO closing_checklists (id, tenant_id, created_by, updated_by,
                                    fiscal_period_id, description, description_ar)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.createdBy}, ${input.createdBy},
            ${input.fiscalPeriodId}, ${input.description ?? null}, ${input.descriptionAr ?? null})
    RETURNING ${CHECKLIST_COLUMNS}
  `);
  return (rows.rows as unknown as ClosingChecklistRow[])[0]!;
}

export async function findChecklistById(id: string): Promise<ClosingChecklistRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CHECKLIST_COLUMNS} FROM closing_checklists WHERE id = ${id}
  `);
  return (rows.rows as unknown as ClosingChecklistRow[])[0];
}

export async function findChecklistByPeriod(
  fiscalPeriodId: string,
): Promise<ClosingChecklistRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CHECKLIST_COLUMNS} FROM closing_checklists
    WHERE fiscal_period_id = ${fiscalPeriodId}
  `);
  return (rows.rows as unknown as ClosingChecklistRow[])[0];
}

export async function completeChecklist(input: {
  id: string;
  completedBy: string;
}): Promise<ClosingChecklistRow> {
  const rows = await tenantTx().execute(sql`
    UPDATE closing_checklists
    SET status = 'COMPLETED', completed_at = now(), completed_by = ${input.completedBy},
        updated_at = now(), version = version + 1, updated_by = ${input.completedBy}
    WHERE id = ${input.id}
    RETURNING ${CHECKLIST_COLUMNS}
  `);
  return (rows.rows as unknown as ClosingChecklistRow[])[0]!;
}

export async function reopenChecklist(input: {
  id: string;
  updatedBy: string;
}): Promise<ClosingChecklistRow> {
  const rows = await tenantTx().execute(sql`
    UPDATE closing_checklists
    SET status = 'OPEN', completed_at = NULL, completed_by = NULL,
        updated_at = now(), version = version + 1, updated_by = ${input.updatedBy}
    WHERE id = ${input.id}
    RETURNING ${CHECKLIST_COLUMNS}
  `);
  return (rows.rows as unknown as ClosingChecklistRow[])[0]!;
}

export async function insertItem(input: {
  checklistId: string;
  itemKind: ClosingItemKind;
  reconKind?: ReconKind | null;
  title: string;
  titleAr?: string | null;
  detail?: string | null;
  isBlocking: boolean;
  createdBy: string | null;
}): Promise<ClosingChecklistItemRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO closing_checklist_items
      (id, tenant_id, checklist_id, position, item_kind, recon_kind, title,
       title_ar, detail, is_blocking, created_by, updated_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.checklistId},
            (SELECT COALESCE(MAX(position), 0) + 1 FROM closing_checklist_items
             WHERE checklist_id = ${input.checklistId}),
            ${input.itemKind}, ${input.reconKind ?? null}, ${input.title},
            ${input.titleAr ?? null}, ${input.detail ?? null}, ${input.isBlocking},
            ${input.createdBy}, ${input.createdBy})
    RETURNING ${ITEM_COLUMNS}
  `);
  return (rows.rows as unknown as ClosingChecklistItemRow[])[0]!;
}

export async function findItemById(id: string): Promise<ClosingChecklistItemRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ITEM_COLUMNS} FROM closing_checklist_items WHERE id = ${id}
  `);
  return (rows.rows as unknown as ClosingChecklistItemRow[])[0];
}

export async function listItems(
  checklistId: string,
): Promise<ClosingChecklistItemRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ITEM_COLUMNS} FROM closing_checklist_items
    WHERE checklist_id = ${checklistId}
    ORDER BY position
  `);
  return rows.rows as unknown as ClosingChecklistItemRow[];
}

export async function stampItemVerified(input: {
  id: string;
  verifiedBy: string;
  evidence: unknown;
}): Promise<ClosingChecklistItemRow> {
  const rows = await tenantTx().execute(sql`
    UPDATE closing_checklist_items
    SET status = 'VERIFIED', verified_at = now(), verified_by = ${input.verifiedBy},
        evidence = ${JSON.stringify(input.evidence ?? null)}::jsonb,
        updated_at = now(), version = version + 1, updated_by = ${input.verifiedBy}
    WHERE id = ${input.id}
    RETURNING ${ITEM_COLUMNS}
  `);
  return (rows.rows as unknown as ClosingChecklistItemRow[])[0]!;
}

export async function stampItemWaived(input: {
  id: string;
  waivedBy: string;
  waiveReason: string;
}): Promise<ClosingChecklistItemRow> {
  const rows = await tenantTx().execute(sql`
    UPDATE closing_checklist_items
    SET status = 'WAIVED', waived_at = now(), waived_by = ${input.waivedBy},
        waive_reason = ${input.waiveReason},
        updated_at = now(), version = version + 1, updated_by = ${input.waivedBy}
    WHERE id = ${input.id}
    RETURNING ${ITEM_COLUMNS}
  `);
  return (rows.rows as unknown as ClosingChecklistItemRow[])[0]!;
}
