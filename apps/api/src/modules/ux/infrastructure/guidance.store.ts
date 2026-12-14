/**
 * PHASE-062 (W-221 — T-13, D-12): THE GUIDANCE STORE — the ONLY writer
 * of the 0224 guidance registers: the first-10-minutes checklist (one
 * row per user — the caller's OWN), the in-app changelog (the
 * published-entries scan), and the problem reports (the caller's own
 * insert — the FD-34 register).
 *
 * THE OWN-ROW LAW (the document-drafts precedent verbatim): the
 * checklist's userId comes from the SESSION, never the body; the
 * stamp/read both narrow to the caller. The problem report's user_id
 * rides the same law.
 *
 * THE STAMP LAW: an act's stamp keeps the FIRST completed_at (an
 * idempotent re-stamp never re-dates the act); the completed_at rollup
 * fires exactly when the third act lands (the 0224 CHECK shape).
 */
import { sql } from "drizzle-orm";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("guidance access requires an ambient tenant scope");
  }
  return context.tx;
}

export type GuidanceAct = "ITEM_CREATED" | "INVOICE_POSTED" | "REPORT_RUN";

/** The act → column mapping (the fixed whitelist — column names are
 * NEVER caller-supplied; the SQL interpolates only these literals). */
const ACT_COLUMNS: Record<GuidanceAct, { flag: string; stamp: string }> = {
  ITEM_CREATED: { flag: "item_created", stamp: "item_completed_at" },
  INVOICE_POSTED: { flag: "invoice_posted", stamp: "invoice_completed_at" },
  REPORT_RUN: { flag: "report_run", stamp: "report_completed_at" },
};

export interface OnboardingChecklistRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
  readonly itemCreated: boolean;
  readonly itemCompletedAt: string | null;
  readonly invoicePosted: boolean;
  readonly invoiceCompletedAt: string | null;
  readonly reportRun: boolean;
  readonly reportCompletedAt: string | null;
  readonly completedAt: string | null;
}

const CHECKLIST_COLUMNS = sql`item_created AS "itemCreated",
  item_completed_at AS "itemCompletedAt", invoice_posted AS "invoicePosted",
  invoice_completed_at AS "invoiceCompletedAt", report_run AS "reportRun",
  report_completed_at AS "reportCompletedAt", completed_at AS "completedAt"`;

/** The caller's own checklist — the ONE-row probe (undefined when the
 * user has stamped nothing yet; the read never fabricates a row). */
export async function findChecklist(userId: string): Promise<OnboardingChecklistRow | undefined> {
  const rows = await tenantTx().execute<OnboardingChecklistRow>(sql`
    SELECT ${CHECKLIST_COLUMNS} FROM onboarding_checklist_states
    WHERE user_id = ${userId}
    LIMIT 1`);
  return rows.rows[0];
}

/** The act stamp — the idempotent upsert on the per-user unique key:
 * the FIRST completed_at survives a re-stamp (COALESCE keeps the
 * standing stamp), the rollup lands exactly when the third act makes
 * the trio true (0224's CHECK-completed shape), and the caller's own
 * row is the only one reachable (the WHERE rides the session's user). */
export async function stampChecklistAct(
  userId: string,
  act: GuidanceAct,
): Promise<OnboardingChecklistRow> {
  const { flag, stamp } = ACT_COLUMNS[act];
  const rows = await tenantTx().execute<OnboardingChecklistRow>(sql`
    WITH stamped AS (
      INSERT INTO onboarding_checklist_states (id, user_id, ${sql.raw(flag)}, ${sql.raw(stamp)})
      VALUES (gen_random_uuid(), ${userId}, true, now())
      ON CONFLICT (user_id) DO UPDATE SET
        ${sql.raw(flag)} = true,
        ${sql.raw(stamp)} = onboarding_checklist_states.${sql.raw(stamp)},
        updated_at = now()
      RETURNING *
    ), rolled AS (
      UPDATE onboarding_checklist_states s
      SET completed_at = now(), updated_at = now()
      WHERE s.user_id = ${userId} AND s.completed_at IS NULL
        AND s.item_created AND s.invoice_posted AND s.report_run
      RETURNING s.id
    )
    SELECT ${CHECKLIST_COLUMNS} FROM onboarding_checklist_states
    WHERE user_id = ${userId}`);
  const row = rows.rows[0];
  if (row === undefined) {
    throw new Error("onboarding checklist stamp returned no row");
  }
  return row;
}

export interface ChangelogEntryRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
  readonly id: string;
  readonly entryVersion: string;
  readonly title: Record<string, unknown>;
  readonly body: Record<string, unknown>;
  readonly publishedAt: string;
}

/** The changelog page's scan — the tenant's PUBLISHED entries
 * newest-first (the 0224 ix_changelog_entries_tenant_published probe
 * shape; the unpublished drafts never render in-app). */
export async function listPublishedChangelog(limit: number): Promise<readonly ChangelogEntryRow[]> {
  const rows = await tenantTx().execute<ChangelogEntryRow>(sql`
    SELECT id, entry_version AS "entryVersion", title, body,
      published_at AS "publishedAt"
    FROM changelog_entries
    WHERE is_published
    ORDER BY published_at DESC
    LIMIT ${limit}`);
  return rows.rows;
}

export interface ProblemReportRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
  readonly id: string;
  readonly status: string;
  readonly createdAt: string;
}

/** The caller's own problem report — the FD-34 register insert (the
 * status ladder starts OPEN; the resolve/dismiss transitions belong to
 * the support workflow's later waves, never the reporting user). */
export async function insertProblemReport(input: {
  userId: string;
  screenRoute: string;
  userAgent: string | null;
  context: Record<string, unknown>;
  description: string;
}): Promise<ProblemReportRow> {
  const context = JSON.stringify(input.context);
  const rows = await tenantTx().execute<ProblemReportRow>(sql`
    INSERT INTO problem_reports
      (id, user_id, screen_route, user_agent, context, description, status)
    VALUES (gen_random_uuid(), ${input.userId}, ${input.screenRoute},
      ${input.userAgent}, ${context}::jsonb, ${input.description}, 'OPEN')
    RETURNING id, status, created_at AS "createdAt"`);
  const row = rows.rows[0];
  if (row === undefined) {
    throw new Error("problem report insert returned no row");
  }
  return row;
}
