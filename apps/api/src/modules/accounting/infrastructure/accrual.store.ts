import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-068 (W-324 — T-06, CR-44): the accrual auto-reversal engine's
 * own read/write plane — raw SQL through Drizzle's `sql` templates over
 * the ambient tenant transaction (the fx-revaluation.store /
 * allocation.store precedent), OVER THE STANDING REGISTERS — never a
 * second register:
 *
 * - the template register IS `recurring_journals` (the 0010 register +
 *   the 0267 §3 auto-reversal columns: reversal_mode AT_CLOSE +
 *   accrual_kind + the accrual/reversal journal pair links);
 * - the accrual DRAFT register IS `manual_journals` (recurrence_id = the
 *   template — the standing recurring-generation linkage);
 * - the reversal journal register IS `journal_entries` (the engine's
 *   INV-013 source key `recurring_journal:{templateId}:reverse_{period}`
 *   is the reversal leg's own exactly-once record — the unique
 *   uq_journal_entries_tenant_source_op floor).
 *
 * RLS confines every statement (A1–A10; the registers are the standing
 * tenant-scoped tables — the W-319 teeth already cover them).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("accrual access requires an ambient tenant scope");
  }
  return context.tx;
}

/** One accrual template row — the standing recurring_journals row
 * carrying the 0267 §3 auto-reversal pair columns. */
export interface AccrualTemplateRow {
  id: string;
  name: string;
  /** The standing template payload ({ lines, amountPolicy }). */
  template: unknown;
  schedule: string;
  startDate: string;
  endDate: string | null;
  nextRunDate: string;
  lastRunAt: string | null;
  status: string;
  reversalMode: string;
  accrualKind: string | null;
  accrualJournalId: string | null;
  reversalJournalId: string | null;
}

const ACCRUAL_TEMPLATE_COLUMNS = sql`id, name, template, schedule, start_date AS "startDate",
  end_date AS "endDate", next_run_date AS "nextRunDate", last_run_at AS "lastRunAt", status,
  reversal_mode AS "reversalMode", accrual_kind AS "accrualKind",
  accrual_journal_id AS "accrualJournalId", reversal_journal_id AS "reversalJournalId"`;

/** THE AUTHORING INSERT — the standing recurring register's own shape +
 * the auto-reversal pair columns (reversal_mode AT_CLOSE lands with its
 * accrual_kind; the pair journal links stay NULL until the legs post). */
export async function insertAccrualTemplate(input: {
  name: string;
  template: unknown;
  schedule: string;
  startDate: string;
  endDate: string | null;
  nextRunDate: string;
  accrualKind: string;
}): Promise<AccrualTemplateRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO recurring_journals (id, tenant_id, name, template, schedule, start_date, end_date,
                                    next_run_date, reversal_mode, accrual_kind)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.name},
            ${JSON.stringify(input.template)}::jsonb, ${input.schedule}, ${input.startDate},
            ${input.endDate ?? null}, ${input.nextRunDate}, 'AT_CLOSE', ${input.accrualKind})
    RETURNING ${ACCRUAL_TEMPLATE_COLUMNS}
  `);
  return (rows.rows as unknown as AccrualTemplateRow[])[0]!;
}

export async function findAccrualTemplateById(id: string): Promise<AccrualTemplateRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ACCRUAL_TEMPLATE_COLUMNS} FROM recurring_journals WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as AccrualTemplateRow[])[0];
}

/** The register board (the AT_CLOSE walk — the close checklist's own
 * template register feed). */
export async function listAccrualTemplates(filter: {
  status?: string;
}): Promise<AccrualTemplateRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ACCRUAL_TEMPLATE_COLUMNS} FROM recurring_journals
    WHERE reversal_mode = 'AT_CLOSE'
      AND (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null})
    ORDER BY name
  `);
  return rows.rows as unknown as AccrualTemplateRow[];
}

/** One accrual DRAFT row — the standing manual_journals register's own
 * recurrence linkage (recurrence_id = the template). */
export interface AccrualDraftRow {
  id: string;
  status: string;
  entryDate: string;
  postedJournalId: string | null;
  description: string | null;
  descriptionAr: string | null;
}

const ACCRUAL_DRAFT_COLUMNS = sql`id, status, entry_date AS "entryDate",
  posted_journal_id AS "postedJournalId", description, description_ar AS "descriptionAr"`;

/** **THE (TEMPLATE, PERIOD) IDEMPOTENCE SCAN** — the standing draft the
 * close run's exactly-once guard reads: one accrual DRAFT per (template,
 * period) EVER (the standing recurrence linkage is the pair's own
 * record; the replay names this draft). */
export async function findAccrualDraft(
  templateId: string,
  periodStart: string,
  periodEnd: string,
): Promise<AccrualDraftRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ACCRUAL_DRAFT_COLUMNS} FROM manual_journals
    WHERE recurrence_id = ${templateId}
      AND entry_date >= ${periodStart} AND entry_date <= ${periodEnd}
    ORDER BY entry_date, created_at
    LIMIT 1
  `);
  return (rows.rows as unknown as AccrualDraftRow[])[0];
}

/** **THE NEXT-RUN CLAIM (the exactly-once gate)** — the guarded
 * next_run advance: only the caller holding the EXPECTED next_run_date
 * wins the period (a concurrent sibling run's advance changed it — the
 * loser's guarded UPDATE matches nothing and skips gracefully, the
 * contract_invoices pattern's own discipline on the standing register). */
export async function claimAccrualRun(
  templateId: string,
  expectedNextRunDate: string,
  advancedNextRunDate: string,
): Promise<AccrualTemplateRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE recurring_journals
    SET next_run_date = ${advancedNextRunDate}, last_run_at = now(),
        version = version + 1, updated_at = now()
    WHERE id = ${templateId} AND next_run_date = ${expectedNextRunDate} AND status = 'ACTIVE'
    RETURNING ${ACCRUAL_TEMPLATE_COLUMNS}
  `);
  return (rows.rows as unknown as AccrualTemplateRow[])[0];
}

/** The close-run scan — the ACTIVE AT_CLOSE templates due within the
 * period (the standing findDueRecurringJournals window convention,
 * scoped to the accrual family) **+ the already-generated arm**: a
 * template with a standing accrual draft in the period stays in the
 * sweep even after the next-run claim advanced its cursor past the
 * window, so the replayed close run surfaces the standing draft as the
 * graceful duplicate skip (BR-119 — `accrueOne`'s own idempotence scan
 * precedes every other floor, so the replay ALWAYS reports ALREADY
 * naming the draft, whichever guard [the next-run advance included]
 * made the period one — never a silent empty sweep and never a second
 * draft). */
export async function listDueAccrualTemplates(
  periodStart: string,
  periodEnd: string,
): Promise<AccrualTemplateRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ACCRUAL_TEMPLATE_COLUMNS} FROM recurring_journals r
    WHERE r.reversal_mode = 'AT_CLOSE' AND r.status = 'ACTIVE'
      AND (
        (r.next_run_date >= ${periodStart} AND r.next_run_date <= ${periodEnd}
          AND (r.end_date IS NULL OR r.end_date >= r.next_run_date))
        OR EXISTS (
          SELECT 1 FROM manual_journals m
          WHERE m.recurrence_id = r.id
            AND m.entry_date >= ${periodStart} AND m.entry_date <= ${periodEnd}
        )
      )
    ORDER BY r.next_run_date, r.name
  `);
  return rows.rows as unknown as AccrualTemplateRow[];
}

/** One (template, accrual draft) pair of the reversal plane — the
 * flat scan row the period-start reversal run + the close-checklist
 * fold ride. */
export interface AccrualPairRow {
  templateId: string;
  templateName: string;
  accrualKind: string | null;
  templateStatus: string;
  draftId: string;
  draftStatus: string;
  entryDate: string;
  postedJournalId: string | null;
  /** The draft's Σ DEBIT (the accrual magnitude — the reversal's own). */
  amount: string | null;
}

const ACCRUAL_PAIR_FROM = sql`SELECT r.id AS "templateId", r.name AS "templateName",
  r.accrual_kind AS "accrualKind", r.status AS "templateStatus",
  m.id AS "draftId", m.status AS "draftStatus", m.entry_date AS "entryDate",
  m.posted_journal_id AS "postedJournalId",
  (
    SELECT COALESCE(SUM(l.amount), 0)::text FROM manual_journal_lines l
    WHERE l.manual_journal_id = m.id AND l.direction = 'DEBIT'
  ) AS "amount"
  FROM recurring_journals r
  JOIN manual_journals m ON m.recurrence_id = r.id`;

/** **THE PERIOD-START REVERSAL SCAN** — the two arms of the reversal
 * run's own plane (BR-119):
 * - the DUE arm: every posted accrual draft dated BEFORE the run period
 *   whose reversal journal does not stand yet (the engine's INV-013
 *   source key `recurring_journal:{template}:reverse_{period}` — the
 *   unique floor is the leg's own exactly-once record; the missed-run
 *   pairs stay caught, never stranded);
 * - the BLOCKED arm: the run period's OWN prior-month window's drafts
 *   that have not yet ridden the approval path (the orphan listing —
 *   the reversal NEVER posts without its posted accrual).
 */
export async function listAccrualPairsForReversal(input: {
  periodStart: string;
  priorStart: string;
  priorEnd: string;
}): Promise<AccrualPairRow[]> {
  const rows = await tenantTx().execute(sql`
    ${ACCRUAL_PAIR_FROM}
    WHERE r.reversal_mode = 'AT_CLOSE' AND r.status IN ('ACTIVE', 'PAUSED')
      AND (
        (m.entry_date < ${input.periodStart} AND m.status = 'POSTED'
           AND m.posted_journal_id IS NOT NULL
           AND NOT EXISTS (
             SELECT 1 FROM journal_entries je
             WHERE je.source_type = 'recurring_journal' AND je.source_id = r.id
               AND je.operation = 'reverse_' || to_char(m.entry_date, 'YYYYMM')
           ))
        OR (m.entry_date >= ${input.priorStart} AND m.entry_date <= ${input.priorEnd}
            AND m.status <> 'POSTED')
      )
    ORDER BY m.entry_date, r.name
  `);
  return rows.rows as unknown as AccrualPairRow[];
}

/** **THE PAIR STAMP** — the template's accrual/reversal journal links
 * (the 0267 §3 pair columns — the LATEST standing pair; the full pair
 * history lives in the journals' own source keys + reversal_of links).
 * The stamp is convergent by construction: both legs' ids are fixed by
 * the engine's INV-013 idempotence, so a concurrent double-fire stamps
 * the SAME pair. */
export async function stampReversalPair(input: {
  templateId: string;
  accrualJournalId: string;
  reversalJournalId: string;
}): Promise<AccrualTemplateRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE recurring_journals
    SET accrual_journal_id = ${input.accrualJournalId},
        reversal_journal_id = ${input.reversalJournalId},
        version = version + 1, updated_at = now()
    WHERE id = ${input.templateId}
    RETURNING ${ACCRUAL_TEMPLATE_COLUMNS}
  `);
  return (rows.rows as unknown as AccrualTemplateRow[])[0];
}

/** One template's own close-checklist row — the template register LEFT
 * JOIN its period draft (a template with no draft yet surfaces
 * honestly, never vanishes; the LEFT JOIN's NULL side carries the
 * nullable draft fields). */
export interface AccrualChecklistRow {
  templateId: string;
  templateName: string;
  accrualKind: string | null;
  templateStatus: string;
  nextRunDate: string;
  draftId: string | null;
  draftStatus: string | null;
  entryDate: string | null;
  postedJournalId: string | null;
  /** The draft's Σ DEBIT (the accrual magnitude — the reversal's own). */
  amount: string | null;
}

/** **THE CLOSE-CHECKLIST SCAN** — the AT_CLOSE register walk: every
 * ACTIVE|PAUSED accrual template with its period draft (if any) + the
 * draft's Σ DEBIT — the pending templates / the generated accruals
 * (DRAFT · awaiting approval · posted) fold's own feed. */
export async function listAccrualChecklistRows(input: {
  periodStart: string;
  periodEnd: string;
}): Promise<AccrualChecklistRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT r.id AS "templateId", r.name AS "templateName",
      r.accrual_kind AS "accrualKind", r.status AS "templateStatus",
      r.next_run_date AS "nextRunDate",
      m.id AS "draftId", m.status AS "draftStatus", m.entry_date AS "entryDate",
      m.posted_journal_id AS "postedJournalId",
      (
        SELECT COALESCE(SUM(l.amount), 0)::text FROM manual_journal_lines l
        WHERE l.manual_journal_id = m.id AND l.direction = 'DEBIT'
      ) AS "amount"
    FROM recurring_journals r
    LEFT JOIN manual_journals m
      ON m.recurrence_id = r.id AND m.entry_date >= ${input.periodStart} AND m.entry_date <= ${input.periodEnd}
    WHERE r.reversal_mode = 'AT_CLOSE' AND r.status IN ('ACTIVE', 'PAUSED')
    ORDER BY r.name, m.entry_date
  `);
  return rows.rows as unknown as AccrualChecklistRow[];
}

/** **THE OWED-REVERSALS SCAN** — every posted accrual draft dated
 * through the closing period whose reversal journal does not stand yet
 * (the «what reverses tomorrow» board + the overdue catch-up — the
 * honest full history, never a fabricated window). */
export async function listOwedAccrualReversals(
  throughPeriodEnd: string,
): Promise<AccrualPairRow[]> {
  const rows = await tenantTx().execute(sql`
    ${ACCRUAL_PAIR_FROM}
    WHERE r.reversal_mode = 'AT_CLOSE' AND r.status IN ('ACTIVE', 'PAUSED')
      AND m.status = 'POSTED' AND m.posted_journal_id IS NOT NULL
      AND m.entry_date <= ${throughPeriodEnd}
      AND NOT EXISTS (
        SELECT 1 FROM journal_entries je
        WHERE je.source_type = 'recurring_journal' AND je.source_id = r.id
          AND je.operation = 'reverse_' || to_char(m.entry_date, 'YYYYMM')
      )
    ORDER BY m.entry_date, r.name
  `);
  return rows.rows as unknown as AccrualPairRow[];
}
