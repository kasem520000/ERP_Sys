import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import type { TenantDb } from "../../../infra/db/client";

/**
 * PHASE-068 (W-320 — T-02, CR-44): the allocation-schedule engine's own
 * store — the 0267 registers' CRUD + the period-run's due-slice scan,
 * bound to the ambient tenant transaction (the fx-revaluation.store
 * precedent: raw SQL through Drizzle's sql`` templates, the composite
 * (id, tenant_id) keys riding RLS's own tenant wall). THE FLOORS ARE
 * THE MIGRATION'S OWN (the service layer surfaces them typed BEFORE
 * the SQL): the partial unique (tenant, schedule, period_key) is the
 * exactly-once guard itself (BR-117); the posted-shape CHECKs make a
 * POSTED row immutable-by-shape (the guarded UPDATE never matches a
 * posted row — the PENDING-only amendment surface, BR-118/D-05); NO
 * DELETE anywhere (the D-03 append-only floor — corrections are
 * reversal movements, never edits; the RETIRED terminal is an UPDATE).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("allocation-schedule access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface AllocationScheduleRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  description: string;
  sourceDocType: string;
  sourceDocId: string;
  scheduleKind: string;
  rule: string;
  amount: string;
  startDate: string;
  endDate: string;
  currencyCode: string;
  debitAccountId: string;
  creditAccountId: string;
  postedThrough: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface AllocationScheduleLineRow {
  id: string;
  scheduleId: string;
  periodKey: string;
  periodStart: string;
  periodEnd: string;
  sequence: number;
  amount: string | null;
  weight: string | null;
  units: string | null;
  label: string | null;
  labelAr: string | null;
  status: string;
  journalId: string | null;
  reversalJournalId: string | null;
  postedAt: string | null;
}

const SCHEDULE_COLUMNS = sql`id, code, name, name_ar AS "nameAr", description,
  source_doc_type AS "sourceDocType", source_doc_id AS "sourceDocId",
  schedule_kind AS "scheduleKind", rule, amount, start_date AS "startDate",
  end_date AS "endDate", currency_code AS "currencyCode",
  debit_account_id AS "debitAccountId", credit_account_id AS "creditAccountId",
  posted_through AS "postedThrough", status, created_at AS "createdAt",
  updated_at AS "updatedAt", version`;

const LINE_COLUMNS = sql`id, schedule_id AS "scheduleId", period_key AS "periodKey",
  period_start AS "periodStart", period_end AS "periodEnd", sequence,
  amount, weight, units, label, label_ar AS "labelAr", status,
  journal_id AS "journalId", reversal_journal_id AS "reversalJournalId",
  posted_at AS "postedAt"`;

// -- the register -------------------------------------------------------------

export async function insertSchedule(input: {
  code: string;
  name: string;
  nameAr: string | null;
  description: string;
  sourceDocType: string;
  sourceDocId: string;
  scheduleKind: string;
  rule: string;
  amount: string;
  startDate: string;
  endDate: string;
  currencyCode: string;
  debitAccountId: string;
  creditAccountId: string;
  createdBy: string | null;
}): Promise<AllocationScheduleRow> {
  // THE W-328 DB-SPEC CATCH, REPAIRED IN-INCREMENT: the insert named
  // `updated_by` — a column the 0267 register DOES NOT CARRY (its
  // standard columns are created_at/updated_at/version + created_by
  // only). The latent shape was never exercised against real
  // PostgreSQL before W-328's DB spec (every W-320…W-327 spec mocks
  // the store plane); the authoring act's first real-PG run caught it.
  const rows = await tenantTx().execute(sql`
    INSERT INTO allocation_schedules (id, tenant_id, code, name, name_ar, description,
      source_doc_type, source_doc_id, schedule_kind, rule, amount, start_date, end_date,
      currency_code, debit_account_id, credit_account_id, status, created_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.code}, ${input.name},
      ${input.nameAr}, ${input.description}, ${input.sourceDocType}, ${input.sourceDocId},
      ${input.scheduleKind}, ${input.rule}, ${input.amount}, ${input.startDate}, ${input.endDate},
      ${input.currencyCode}, ${input.debitAccountId}, ${input.creditAccountId},
      'DRAFT', ${input.createdBy})
    RETURNING ${SCHEDULE_COLUMNS}
  `);
  return (rows.rows as unknown as AllocationScheduleRow[])[0]!;
}

export async function findScheduleById(id: string): Promise<AllocationScheduleRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SCHEDULE_COLUMNS} FROM allocation_schedules WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as AllocationScheduleRow[])[0];
}

export async function findScheduleByCode(code: string): Promise<AllocationScheduleRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SCHEDULE_COLUMNS} FROM allocation_schedules WHERE code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as AllocationScheduleRow[])[0];
}

export async function listSchedules(input: {
  status?: string;
  sourceDocType?: string;
  sourceDocId?: string;
  /** PHASE-068 (W-322 — T-04, CR-44): the additive kind filter — the
   * recognition board's own scan plane (REVENUE_RECOGNITION rows only);
   * absent, the standing board behavior is UNCHANGED. */
  scheduleKind?: string;
  limit?: number;
}): Promise<AllocationScheduleRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SCHEDULE_COLUMNS} FROM allocation_schedules
    WHERE (${input.status ?? null}::varchar IS NULL OR status = ${input.status ?? null})
      AND (${input.sourceDocType ?? null}::varchar IS NULL OR source_doc_type = ${input.sourceDocType ?? null})
      AND (${input.sourceDocId ?? null}::uuid IS NULL OR source_doc_id = ${input.sourceDocId ?? null})
      AND (${input.scheduleKind ?? null}::varchar IS NULL OR schedule_kind = ${input.scheduleKind ?? null})
    ORDER BY start_date, code
    LIMIT ${input.limit ?? 200}
  `);
  return rows.rows as unknown as AllocationScheduleRow[];
}

/** The DRAFT → ACTIVE gate (the guarded UPDATE — only a DRAFT row moves;
 * a raced terminal never matches). */
export async function activateSchedule(id: string): Promise<AllocationScheduleRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE allocation_schedules SET status = 'ACTIVE', version = version + 1, updated_at = now()
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${SCHEDULE_COLUMNS}
  `);
  return (rows.rows as unknown as AllocationScheduleRow[])[0];
}

/** The RETIRED terminal (an UPDATE never a delete — D-03; ACTIVE or
 * DRAFT rows retire, the terminals never re-enter). */
export async function retireSchedule(id: string): Promise<AllocationScheduleRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE allocation_schedules SET status = 'RETIRED', version = version + 1, updated_at = now()
    WHERE id = ${id} AND status IN ('DRAFT', 'ACTIVE')
    RETURNING ${SCHEDULE_COLUMNS}
  `);
  return (rows.rows as unknown as AllocationScheduleRow[])[0];
}

/** The COMPLETED flip + the exactly-once cursor, ONE guarded UPDATE
 * (the period-run's own write: the slice posts, the line flips, and
 * the cursor advances TOGETHER). */
export async function stampScheduleProgress(input: {
  id: string;
  periodKey: string;
  allLinesPosted: boolean;
}): Promise<AllocationScheduleRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE allocation_schedules SET
      posted_through = ${input.periodKey},
      status = ${input.allLinesPosted ? "COMPLETED" : "ACTIVE"},
      version = version + 1,
      updated_at = now()
    WHERE id = ${input.id} AND status = 'ACTIVE'
    RETURNING ${SCHEDULE_COLUMNS}
  `);
  return (rows.rows as unknown as AllocationScheduleRow[])[0];
}

// -- the period grid ------------------------------------------------------------

export interface InsertLineInput {
  scheduleId: string;
  periodKey: string;
  periodStart: string;
  periodEnd: string;
  sequence: number;
  amount: string;
  weight: string | null;
  units: string | null;
  label: string | null;
  labelAr: string | null;
}

export async function insertLine(input: InsertLineInput): Promise<AllocationScheduleLineRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO allocation_schedule_lines (id, tenant_id, schedule_id, period_key,
      period_start, period_end, sequence, amount, weight, units, label, label_ar, status)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.scheduleId}, ${input.periodKey},
      ${input.periodStart}, ${input.periodEnd}, ${input.sequence}, ${input.amount},
      ${input.weight}, ${input.units}, ${input.label}, ${input.labelAr}, 'PENDING')
    RETURNING ${LINE_COLUMNS}
  `);
  return (rows.rows as unknown as AllocationScheduleLineRow[])[0]!;
}

export async function listLines(scheduleId: string): Promise<AllocationScheduleLineRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${LINE_COLUMNS} FROM allocation_schedule_lines
    WHERE schedule_id = ${scheduleId}
    ORDER BY sequence, period_key
  `);
  return rows.rows as unknown as AllocationScheduleLineRow[];
}

export async function findLineByPeriod(
  scheduleId: string,
  periodKey: string,
): Promise<AllocationScheduleLineRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${LINE_COLUMNS} FROM allocation_schedule_lines
    WHERE schedule_id = ${scheduleId} AND period_key = ${periodKey}
    LIMIT 1
  `);
  return (rows.rows as unknown as AllocationScheduleLineRow[])[0];
}

/** **THE PENDING-ONLY AMENDMENT SURFACE (BR-118/D-05)** — the guarded
 * UPDATE never matches a POSTED row: the posted grid is immutable
 * history by construction (the engine never even attempts the write).
 * Returns undefined when the row is not PENDING (a raced posting won
 * the row — the caller surfaces the typed refusal). */
export async function updatePendingLine(
  lineId: string,
  values: {
    amount: string;
    weight: string | null;
    units: string | null;
    label: string | null;
    labelAr: string | null;
  },
): Promise<AllocationScheduleLineRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE allocation_schedule_lines SET
      amount = ${values.amount}, weight = ${values.weight}, units = ${values.units},
      label = ${values.label}, label_ar = ${values.labelAr},
      version = version + 1, updated_at = now()
    WHERE id = ${lineId} AND status = 'PENDING'
    RETURNING ${LINE_COLUMNS}
  `);
  return (rows.rows as unknown as AllocationScheduleLineRow[])[0];
}

/** **THE BR-117 EXACTLY-ONCE WRITE (D-06)** — the POSTED flip + the
 * journal link + the posted_at land TOGETHER on the PENDING-only
 * guarded UPDATE (a raced run never matches twice; the 0267 posted-shape
 * CHECKs are the belt). */
export async function markLinePosted(input: {
  lineId: string;
  journalId: string;
}): Promise<AllocationScheduleLineRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE allocation_schedule_lines SET
      status = 'POSTED', journal_id = ${input.journalId}, posted_at = now(),
      version = version + 1, updated_at = now()
    WHERE id = ${input.lineId} AND status = 'PENDING'
    RETURNING ${LINE_COLUMNS}
  `);
  return (rows.rows as unknown as AllocationScheduleLineRow[])[0];
}

/** **THE PERIOD-RUN SCAN (D-06)** — the ACTIVE schedules' own PENDING
 * lines due in the period (the (schedule, period) pairs that owe a
 * slice this run; an already-posted pair is absent by construction —
 * the run's replay is idempotent at the selection plane). */
export async function listDuePendingSlices(periodKey: string): Promise<
  readonly { schedule: AllocationScheduleRow; line: AllocationScheduleLineRow }[]
> {
  const rows = await tenantTx().execute(sql`
    SELECT
      s.id AS schedule_id, s.code AS schedule_code, s.name AS schedule_name,
      s.schedule_kind, s.rule, s.amount AS schedule_amount, s.start_date, s.end_date,
      s.currency_code, s.debit_account_id, s.credit_account_id, s.status AS schedule_status,
      l.id AS line_id, l.period_key, l.period_start, l.period_end, l.sequence,
      l.amount, l.weight, l.units, l.label, l.label_ar, l.status AS line_status,
      l.journal_id, l.reversal_journal_id, l.posted_at
    FROM allocation_schedules s
    JOIN allocation_schedule_lines l ON l.schedule_id = s.id
    WHERE s.status = 'ACTIVE' AND l.status = 'PENDING' AND l.period_key = ${periodKey}
    ORDER BY s.start_date, s.code, l.sequence
  `);
  return (rows.rows as unknown as readonly Record<string, string | null>[]).map((raw) => ({
    schedule: {
      id: raw.schedule_id!,
      code: raw.schedule_code!,
      name: raw.schedule_name!,
      nameAr: null,
      description: "",
      sourceDocType: "",
      sourceDocId: "",
      scheduleKind: raw.schedule_kind!,
      rule: raw.rule!,
      amount: raw.schedule_amount!,
      startDate: raw.start_date!,
      endDate: raw.end_date!,
      currencyCode: raw.currency_code!,
      debitAccountId: raw.debit_account_id!,
      creditAccountId: raw.credit_account_id!,
      postedThrough: null,
      status: raw.schedule_status!,
      createdAt: "",
      updatedAt: "",
      version: 1,
    },
    line: {
      id: raw.line_id!,
      scheduleId: raw.schedule_id!,
      periodKey: raw.period_key!,
      periodStart: raw.period_start!,
      periodEnd: raw.period_end!,
      sequence: Number(raw.sequence),
      amount: raw.amount!,
      weight: raw.weight ?? null,
      units: raw.units ?? null,
      label: raw.label ?? null,
      labelAr: raw.label_ar ?? null,
      status: raw.line_status!,
      journalId: raw.journal_id ?? null,
      reversalJournalId: raw.reversal_journal_id ?? null,
      postedAt: raw.posted_at ?? null,
    },
  }));
}
