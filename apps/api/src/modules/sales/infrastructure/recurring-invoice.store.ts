import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-068 (W-325 — T-07, CR-44): the generic recurring sales-invoice
 * template register's own read/write plane — raw SQL through Drizzle's
 * `sql` templates over the ambient tenant transaction (the
 * accrual.store / crm.store precedent), over the W-319 0268 registers:
 *
 * - `recurring_invoice_templates` (§1 — the register: customer, cycle,
 *   validity, the lines payload, the due cursor; NOT tied to a service
 *   contract — the fences §8 law: the `contract_invoices` idempotency
 *   pattern GENERALIZED, never duplicated);
 * - `recurring_invoice_runs` (§2 — THE APPEND-ONLY IDEMPOTENT RUN
 *   LEDGER: one row per (template, period_key) EVER —
 *   `uq_recurring_invoice_runs_tenant_period` makes the concurrent
 *   double-fire a constraint violation ⇒ the graceful skip; INSERT +
 *   SELECT only, rows final at birth).
 *
 * RLS confines every statement (A1–A10; the W-319 teeth already cover
 * the family).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("recurring invoice access requires an ambient tenant scope");
  }
  return context.tx;
}

/** One template row — the register's own shape (the 0268 §1 columns;
 * `lines` rides as the jsonb payload the generation passes verbatim to
 * the standard invoice authoring). */
export interface RecurringTemplateRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  customerId: string;
  cycle: string;
  startDate: string;
  endDate: string | null;
  nextRunDate: string;
  lastRunAt: string | null;
  lines: unknown;
  currencyCode: string;
  status: string;
}

const TEMPLATE_COLUMNS = sql`id, code, name, name_ar AS "nameAr", customer_id AS "customerId",
  cycle, start_date AS "startDate", end_date AS "endDate", next_run_date AS "nextRunDate",
  last_run_at AS "lastRunAt", lines, currency_code AS "currencyCode", status`;

/** One run-row ledger record — the period's permanent fact (the
 * GENERATED row carries the invoice link; the FAILED row the typed
 * error; ran_at the ledger's own fold axis). */
export interface RecurringRunRow {
  id: string;
  templateId: string;
  periodKey: string;
  invoiceId: string | null;
  outcome: string;
  ranAt: string;
  error: string | null;
}

const RUN_COLUMNS = sql`id, template_id AS "templateId", period_key AS "periodKey",
  invoice_id AS "invoiceId", outcome, ran_at AS "ranAt", error`;

/** **THE AUTHORING INSERT** — the register lands DRAFT (the ladder:
 * DRAFT → ACTIVE at the activate gate; PAUSED the pause; RETIRED the
 * terminal — UPDATEs, never deletes, D-03). */
export async function insertTemplate(input: {
  actorId: string | null;
  code: string;
  name: string;
  nameAr: string | null;
  customerId: string;
  cycle: string;
  startDate: string;
  endDate: string | null;
  nextRunDate: string;
  lines: unknown;
  currencyCode: string;
}): Promise<RecurringTemplateRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO recurring_invoice_templates (id, tenant_id, created_by, code, name, name_ar,
                                             customer_id, cycle, start_date, end_date,
                                             next_run_date, lines, currency_code, status)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.actorId}, ${input.code},
            ${input.name}, ${input.nameAr}, ${input.customerId}, ${input.cycle},
            ${input.startDate}, ${input.endDate}, ${input.nextRunDate},
            ${JSON.stringify(input.lines)}::jsonb, ${input.currencyCode}, 'DRAFT')
    RETURNING ${TEMPLATE_COLUMNS}
  `);
  return (rows.rows as unknown as RecurringTemplateRow[])[0]!;
}

export async function findTemplateById(id: string): Promise<RecurringTemplateRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${TEMPLATE_COLUMNS} FROM recurring_invoice_templates WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as RecurringTemplateRow[])[0];
}

/** The register board (the console walk — the status + customer
 * filters riding the register's own vocabulary). */
export async function listTemplates(filter: {
  status?: string;
  customerId?: string;
}): Promise<RecurringTemplateRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${TEMPLATE_COLUMNS} FROM recurring_invoice_templates
    WHERE (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null})
      AND (${filter.customerId ?? null}::uuid IS NULL OR customer_id = ${filter.customerId ?? null})
    ORDER BY next_run_date, name
  `);
  return rows.rows as unknown as RecurringTemplateRow[];
}

/** **THE GUARDED LADDER TRANSITION** — the terminal/stop states are
 * UPDATEs, never deletes (D-03); the guard `status = from` makes the
 * transition idempotent-shaped (a raced sibling's flip surfaces as the
 * typed status refusal, never a double move). */
export async function patchTemplateStatus(
  id: string,
  from: string,
  to: string,
): Promise<RecurringTemplateRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE recurring_invoice_templates
    SET status = ${to}, version = version + 1, updated_at = now()
    WHERE id = ${id} AND status = ${from}
    RETURNING ${TEMPLATE_COLUMNS}
  `);
  return (rows.rows as unknown as RecurringTemplateRow[])[0];
}

/** **THE NEXT-RUN CLAIM (the guarded cursor advance)** — only the
 * caller holding the EXPECTED next_run_date wins the period (a
 * concurrent sibling run's advance changed it — the loser's guarded
 * UPDATE matches nothing and skips gracefully: the `contract_invoices`
 * pattern's own discipline on the standing register). */
export async function claimNextRun(
  templateId: string,
  expectedNextRunDate: string,
  advancedNextRunDate: string,
): Promise<RecurringTemplateRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE recurring_invoice_templates
    SET next_run_date = ${advancedNextRunDate}, last_run_at = now(),
        version = version + 1, updated_at = now()
    WHERE id = ${templateId} AND next_run_date = ${expectedNextRunDate} AND status = 'ACTIVE'
    RETURNING ${TEMPLATE_COLUMNS}
  `);
  return (rows.rows as unknown as RecurringTemplateRow[])[0];
}

/** The tenant's MAIN branch probe (the billing-run's own resolution —
 * the generated invoice needs the document's branch). */
export async function findMainBranch(): Promise<{ id: string; code: string } | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT id, code FROM branches
    WHERE is_active = true
    ORDER BY (code = 'MAIN') DESC, created_at, id
    LIMIT 1
  `);
  return (rows.rows as unknown as { id: string; code: string }[])[0];
}

/** **THE RUN-ROW INSERT — the idempotency gate itself** (D-06): one row
 * per (template, period_key) EVER — `uq_recurring_invoice_runs_
 * tenant_period` makes the concurrent double-fire a 23505 constraint
 * violation the run records as the graceful skip (the
 * `contract_invoices` precedent verbatim, generalized). */
export async function insertRunRow(input: {
  actorId: string | null;
  templateId: string;
  periodKey: string;
  invoiceId: string | null;
  outcome: "GENERATED" | "SKIPPED" | "FAILED";
  error?: string | null;
}): Promise<RecurringRunRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO recurring_invoice_runs (id, tenant_id, created_by, template_id, period_key,
                                         invoice_id, outcome, error)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.actorId}, ${input.templateId},
            ${input.periodKey}, ${input.invoiceId}, ${input.outcome}, ${input.error ?? null})
    RETURNING ${RUN_COLUMNS}
  `);
  return (rows.rows as unknown as RecurringRunRow[])[0]!;
}

/** **THE STANDING-ROW SCAN** — the period's permanent record the run's
 * exactly-once guard reads: a standing row (whatever its outcome) is
 * the period's fact — the replay surfaces it as the graceful SKIPPED
 * naming its invoice, never a second generated document. */
export async function findRunByPeriod(
  templateId: string,
  periodKey: string,
): Promise<RecurringRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM recurring_invoice_runs
    WHERE template_id = ${templateId} AND period_key = ${periodKey}
    LIMIT 1
  `);
  return (rows.rows as unknown as RecurringRunRow[])[0];
}

/** The template's own run-history walk (the register row's board —
 * newest first). */
export async function listRunsByTemplate(
  templateId: string,
  limit: number,
): Promise<RecurringRunRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM recurring_invoice_runs
    WHERE template_id = ${templateId}
    ORDER BY ran_at DESC, id
    LIMIT ${limit}
  `);
  return rows.rows as unknown as RecurringRunRow[];
}

/** **THE RUNS BOARD** — the tenant's ledger walk (the failure watch +
 * the generation register's own history plane; the outcome + template
 * filters riding the 0268 CHECK vocabulary). */
export async function listRuns(filter: {
  templateId?: string;
  outcome?: string;
  limit: number;
}): Promise<RecurringRunRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM recurring_invoice_runs
    WHERE (${filter.templateId ?? null}::uuid IS NULL OR template_id = ${filter.templateId ?? null})
      AND (${filter.outcome ?? null}::text IS NULL OR outcome = ${filter.outcome ?? null})
    ORDER BY ran_at DESC, id
    LIMIT ${filter.limit}
  `);
  return rows.rows as unknown as RecurringRunRow[];
}

/** **THE DUE-BOARD SCAN (the two arms — the W-324 already-generated
 * lesson)**: the ACTIVE templates due at `asOf` (the cursor within the
 * validity window) **+ the standing-run arm** — a template with a
 * standing run row for the asOf's OWN cycle period stays in the sweep
 * even after the cursor advanced past it, so the replayed sweep
 * surfaces the graceful duplicate skip naming the invoice (NEVER the
 * silent empty sweep the W-324 close-run first shipped — the
 * already-generated arm, re-proven here at the cycle-native period
 * key). The period key is computed per-template in SQL — the same
 * CASE the domain's `periodKeyOfCycle` binds in TypeScript. */
export async function listDueTemplates(asOf: string): Promise<RecurringTemplateRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${TEMPLATE_COLUMNS} FROM recurring_invoice_templates t
    WHERE t.status = 'ACTIVE'
      AND (
        (t.next_run_date <= ${asOf} AND (t.end_date IS NULL OR t.next_run_date <= t.end_date))
        OR EXISTS (
          SELECT 1 FROM recurring_invoice_runs r
          WHERE r.template_id = t.id
            AND r.period_key = CASE t.cycle
              WHEN 'DAILY' THEN to_char(${asOf}::date, 'YYYY-MM-DD')
              WHEN 'WEEKLY' THEN to_char(${asOf}::date, 'IYYY-"W"IW')
              WHEN 'MONTHLY' THEN to_char(${asOf}::date, 'YYYY-MM')
              WHEN 'QUARTERLY' THEN to_char(${asOf}::date, 'YYYY-"Q"Q')
              WHEN 'YEARLY' THEN to_char(${asOf}::date, 'YYYY')
            END
        )
      )
    ORDER BY t.next_run_date, t.name
  `);
  return rows.rows as unknown as RecurringTemplateRow[];
}
