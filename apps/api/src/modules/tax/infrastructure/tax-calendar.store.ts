import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-054 (W-71 — T-07, X-11/G-08, D-09/D-17): THE TAX CALENDAR STORE —
 * the ONLY writer of `tax_calendar` + `tax_obligations` (0149). Every
 * statement runs in the caller's ambient tenant UoW. Ledger-free by
 * design: the calendar tracks and reminds, it never posts — the
 * completion state is evidence bookkeeping, never a journal.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("tax calendar access requires an ambient tenant scope");
  }
  return context.tx;
}

// -- the obligation definitions (X-11 — the calendar register) -----------------------

export interface TaxCalendarRow {
  readonly id: string;
  readonly code: string;
  readonly jurisdiction: string;
  readonly taxKind: "CIT" | "ZAKAT" | "WHT" | "EXCISE" | "STAMP" | "VAT";
  readonly obligationKind: "RETURN" | "RENEWAL" | "INSTALMENT";
  readonly title: string;
  readonly titleAr: string;
  readonly dueDay: number;
  readonly monthsAfterPeriodEnd: number;
  readonly reminderLeadDays: number;
  readonly status: "ACTIVE" | "INACTIVE";
  readonly description: string | null;
  readonly descriptionAr: string | null;
}

const CALENDAR_COLUMNS = sql`id, code, jurisdiction, tax_kind AS "taxKind",
  obligation_kind AS "obligationKind", title, title_ar AS "titleAr", due_day AS "dueDay",
  months_after_period_end AS "monthsAfterPeriodEnd", reminder_lead_days AS "reminderLeadDays",
  status, description, description_ar AS "descriptionAr"`;

export async function listCalendarDefinitions(): Promise<TaxCalendarRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CALENDAR_COLUMNS} FROM tax_calendar ORDER BY created_at, code
  `);
  return rows.rows as unknown as TaxCalendarRow[];
}

export async function findCalendarById(id: string): Promise<TaxCalendarRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CALENDAR_COLUMNS} FROM tax_calendar WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as TaxCalendarRow[])[0];
}

export async function insertCalendarDefinition(input: {
  code: string;
  jurisdiction: string;
  taxKind: string;
  obligationKind: string;
  title: string;
  titleAr: string;
  dueDay: number;
  monthsAfterPeriodEnd: number;
  reminderLeadDays: number;
  description: string | null;
  descriptionAr: string | null;
  createdBy: string | null;
}): Promise<TaxCalendarRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO tax_calendar (id, tenant_id, code, jurisdiction, tax_kind, obligation_kind,
                             title, title_ar, due_day, months_after_period_end,
                             reminder_lead_days, status, description, description_ar,
                             created_by, updated_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.code}, ${input.jurisdiction},
            ${input.taxKind}, ${input.obligationKind}, ${input.title}, ${input.titleAr},
            ${input.dueDay}, ${input.monthsAfterPeriodEnd}, ${input.reminderLeadDays},
            'ACTIVE', ${input.description}, ${input.descriptionAr},
            ${input.createdBy}, ${input.createdBy})
    RETURNING ${CALENDAR_COLUMNS}
  `);
  return (rows.rows as unknown as TaxCalendarRow[])[0]!;
}

export async function deactivateCalendarDefinition(id: string): Promise<TaxCalendarRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE tax_calendar SET status = 'INACTIVE', version = version + 1, updated_at = now()
    WHERE id = ${id} AND status = 'ACTIVE'
    RETURNING ${CALENDAR_COLUMNS}
  `);
  return (rows.rows as unknown as TaxCalendarRow[])[0];
}

// -- the obligation events (X-11/G-08 — the materialized tracker) ---------------------

export type ObligationStatus = "PENDING" | "COMPLETED" | "CANCELLED";

export interface TaxObligationRow {
  readonly id: string;
  readonly calendarId: string;
  readonly fiscalPeriodId: string;
  readonly periodLabel: string;
  readonly dueDate: string;
  readonly status: ObligationStatus;
  readonly completedAt: string | null;
  readonly completedBy: string | null;
  readonly declarationId: string | null;
  readonly completionNote: string | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
}

const OBLIGATION_COLUMNS = sql`id, calendar_id AS "calendarId", fiscal_period_id AS "fiscalPeriodId",
  period_label AS "periodLabel", due_date::text AS "dueDate", status,
  completed_at AS "completedAt", completed_by AS "completedBy",
  declaration_id AS "declarationId", completion_note AS "completionNote",
  description, description_ar AS "descriptionAr"`;

export async function listObligations(filter?: {
  readonly calendarId?: string;
  readonly status?: string;
}): Promise<TaxObligationRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${OBLIGATION_COLUMNS} FROM tax_obligations
    WHERE (${filter?.calendarId ?? null}::uuid IS NULL OR calendar_id = ${filter?.calendarId ?? null})
      AND (${filter?.status ?? null}::text IS NULL OR status = ${filter?.status ?? null})
    ORDER BY due_date, created_at
  `);
  return rows.rows as unknown as TaxObligationRow[];
}

export async function findObligationById(id: string): Promise<TaxObligationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${OBLIGATION_COLUMNS} FROM tax_obligations WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as TaxObligationRow[])[0];
}

export async function findObligationByCalendarPeriod(input: {
  calendarId: string;
  fiscalPeriodId: string;
}): Promise<TaxObligationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${OBLIGATION_COLUMNS} FROM tax_obligations
    WHERE calendar_id = ${input.calendarId} AND fiscal_period_id = ${input.fiscalPeriodId}
    LIMIT 1
  `);
  return (rows.rows as unknown as TaxObligationRow[])[0];
}

export async function insertObligation(input: {
  calendarId: string;
  fiscalPeriodId: string;
  periodLabel: string;
  dueDate: string;
  description: string | null;
  descriptionAr: string | null;
  createdBy: string | null;
}): Promise<TaxObligationRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO tax_obligations (id, tenant_id, calendar_id, fiscal_period_id, period_label,
                                 due_date, status, description, description_ar,
                                 created_by, updated_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.calendarId},
            ${input.fiscalPeriodId}, ${input.periodLabel}, ${input.dueDate}, 'PENDING',
            ${input.description}, ${input.descriptionAr}, ${input.createdBy}, ${input.createdBy})
    RETURNING ${OBLIGATION_COLUMNS}
  `);
  return (rows.rows as unknown as TaxObligationRow[])[0]!;
}

export async function completeObligation(input: {
  id: string;
  completedBy: string | null;
  declarationId: string | null;
  completionNote: string | null;
}): Promise<TaxObligationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE tax_obligations
    SET status = 'COMPLETED', completed_at = now(), completed_by = ${input.completedBy},
        declaration_id = ${input.declarationId}, completion_note = ${input.completionNote},
        version = version + 1, updated_at = now()
    WHERE id = ${input.id} AND status = 'PENDING'
    RETURNING ${OBLIGATION_COLUMNS}
  `);
  return (rows.rows as unknown as TaxObligationRow[])[0];
}

export async function cancelObligation(input: {
  id: string;
  cancelledBy: string | null;
}): Promise<TaxObligationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE tax_obligations
    SET status = 'CANCELLED', version = version + 1, updated_at = now(),
        updated_by = ${input.cancelledBy}
    WHERE id = ${input.id} AND status = 'PENDING'
    RETURNING ${OBLIGATION_COLUMNS}
  `);
  return (rows.rows as unknown as TaxObligationRow[])[0];
}

/**
 * THE SWEEP'S OWN READ (the DB-CLOCK law — the W-60 precedent): the
 * PENDING obligations inside the DISJOINT band [floor..ceiling] — the
 * window arithmetic derived from CURRENT_DATE INSIDE the SQL, never
 * Date.now()+delta in the sweep's own code. The definition's own
 * reminder lead rides the row (the service's lead gate: a reminder
 * fires only while daysToDue is inside the lead too).
 */
export async function pendingObligationsInBand(
  ceiling: number,
  floor: number,
): Promise<readonly (TaxObligationRow & { daysToDue: number; reminderLeadDays: number })[]> {
  // The JOIN's own qualified columns (the shared OBLIGATION_COLUMNS
  // fragment carries unqualified names — ambiguous across the join).
  const rows = await tenantTx().execute(sql`
    SELECT o.id, o.calendar_id AS "calendarId", o.fiscal_period_id AS "fiscalPeriodId",
           o.period_label AS "periodLabel", o.due_date::text AS "dueDate", o.status,
           o.completed_at AS "completedAt", o.completed_by AS "completedBy",
           o.declaration_id AS "declarationId", o.completion_note AS "completionNote",
           o.description, o.description_ar AS "descriptionAr",
           (o.due_date - CURRENT_DATE) AS "daysToDue",
           c.reminder_lead_days AS "reminderLeadDays"
    FROM tax_obligations o
    JOIN tax_calendar c ON c.id = o.calendar_id AND c.status = 'ACTIVE'
    WHERE o.status = 'PENDING'
      AND (o.due_date - CURRENT_DATE) BETWEEN ${floor} AND ${ceiling}
    ORDER BY o.due_date, o.created_at
  `);
  return rows.rows as unknown as (TaxObligationRow & { daysToDue: number; reminderLeadDays: number })[];
}
