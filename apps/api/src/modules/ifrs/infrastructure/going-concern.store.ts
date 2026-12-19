/**
 * PHASE-066 (W-293 — T-08, CR-42, L2-19/IAS 1) — THE GOING-CONCERN
 * STORE: the ONLY reader/writer of the 0251 going_concern_assessments
 * register (the W-286 foundation's own slot; the stores-before pattern
 * — every query rides the ambient tenant UoW, RLS preserved by
 * construction, the goodwill.store + provisions.store precedents
 * verbatim).
 *
 * **THE DISCLOSURE-INPUT LAW (0251's own header, by construction)**:
 * this register carries NO journal link and NO movement link anywhere
 * — the going-concern conclusion is a disclosure input, NEVER a
 * posting (the IAS 1 assessment informs the statements' basis, it
 * never posts a journal; the service NEVER posts from this plane and
 * no posting function exists on it anywhere).
 *
 * THE D-03 REGISTER LAW: the status terminals (COMPLETED · RETIRED)
 * are guarded UPDATEs — this store exposes NO delete function; a
 * completed assessment keeps its facts forever.
 *
 * ONE ASSESSMENT PER (tenant, fiscal period) — 0251's
 * uq_going_concern_assessments_tenant_period floor, pre-checked at
 * the service (the honest conflict typed, never the raw 23505).
 */
import { sql, type SQL } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ifrs going-concern store access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The register's status ladder (D-03: COMPLETED + RETIRED are the
 * terminals; the terminals are UPDATEs, never deletes). */
export type GoingConcernStatus = "DRAFT" | "COMPLETED" | "RETIRED";

/** The conclusion ladder (0251's CHECK vocabulary — the standard's own
 * two-value assessment: the going-concern basis holds, or a material
 * uncertainty exists that the draft discloses). */
export type GoingConcernConclusion = "GOING_CONCERN" | "MATERIAL_UNCERTAINTY";

/** One indicator row of the checklist's jsonb framework (the standard's
 * own criteria — every indicator recorded present/absent, never
 * auto-scored numbers; the optional 058 risk-register citation links
 * the indicator to the register row it corresponds to, D-16). */
export interface GoingConcernIndicatorItem {
  code: string;
  present: boolean;
  note?: string | null;
  riskRegisterId?: string | null;
}

/** The checklist's jsonb shape (0251's indicator_checklist column). */
export interface GoingConcernChecklist {
  items: GoingConcernIndicatorItem[];
}

/** One evidence attachment (the typed source vocabulary — the
 * cash-flow-forecast link the D-16 law's own class). */
export interface GoingConcernEvidenceAttachment {
  kind:
    | "CASH_FLOW_FORECAST"
    | "BOARD_MINUTE"
    | "MANAGEMENT_REPORT"
    | "EXTERNAL_DOCUMENT"
    | "OTHER";
  /** The citation (the D-05 law — every non-forecast attachment
   * carries its own documented source). */
  ref?: string | null;
  /** The PHASE-053 forecast document this attachment links (the
   * CASH_FLOW_FORECAST kind's own required link — validated at the
   * act, never dangling by construction). */
  forecastId?: string | null;
  note?: string | null;
}

/** The evidence jsonb shape (0251's evidence column — the attachment
 * refs + the 053 cash-flow-forecast links). */
export interface GoingConcernEvidence {
  attachments: GoingConcernEvidenceAttachment[];
}

/** One register row (the register's own projection). */
export interface GoingConcernRow {
  id: string;
  code: string;
  periodId: string;
  indicatorChecklist: GoingConcernChecklist | null;
  /** The management evaluation record (management's own documented
   * word — the D-05 law; required at the completion gate). */
  managementEvaluation: string;
  /** The evidence attachments + the 053 forecast links. */
  evidence: GoingConcernEvidence | null;
  conclusion: GoingConcernConclusion;
  /** The D-16 material-uncertainty disclosure draft (the bilingual
   * drafting surface — required when the conclusion is
   * MATERIAL_UNCERTAINTY; authored content, never auto-generated). */
  disclosureDraft: string | null;
  /** The D-16 assessment-level risk-register link (the 058 row the
   * assessment's result ties to — validated at the act). */
  riskRegisterLink: string | null;
  status: GoingConcernStatus;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

const GC_COLUMNS = sql`id, code, period_id AS "periodId",
  indicator_checklist AS "indicatorChecklist", management_evaluation AS "managementEvaluation",
  evidence, conclusion, disclosure_draft AS "disclosureDraft",
  risk_register_link AS "riskRegisterLink", status, created_by AS "createdBy", version,
  created_at::text AS "createdAt", updated_at::text AS "updatedAt"`;

export interface InsertGoingConcernInput {
  code: string;
  periodId: string;
  indicatorChecklist: GoingConcernChecklist;
  managementEvaluation: string;
  evidence: GoingConcernEvidence;
  conclusion: GoingConcernConclusion;
  disclosureDraft: string | null;
  riskRegisterLink: string | null;
  createdBy: string | null;
}

/** Inserts the register row as DRAFT under the ambient tenant GUC
 * (the authoring act's own shape — the row lands with ZERO journal
 * contact; no journal column exists on this register at all). */
export async function insertAssessment(
  input: InsertGoingConcernInput,
): Promise<GoingConcernRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO going_concern_assessments (
      id, tenant_id, created_by, code, period_id, indicator_checklist,
      management_evaluation, evidence, conclusion, disclosure_draft,
      risk_register_link, status
    ) VALUES (
      ${generateUuidV7()}, erp.current_tenant_id(), ${input.createdBy}, ${input.code},
      ${input.periodId}, ${JSON.stringify(input.indicatorChecklist)}::jsonb,
      ${input.managementEvaluation}, ${JSON.stringify(input.evidence)}::jsonb,
      ${input.conclusion}, ${input.disclosureDraft}, ${input.riskRegisterLink}, 'DRAFT'
    )
    RETURNING ${GC_COLUMNS}
  `);
  return (rows.rows as unknown as GoingConcernRow[])[0]!;
}

/** The exact-code lookup (the create act's uq pre-check — the honest
 * conflict typed at the service, never the 23505 surfaced raw). */
export async function findByCode(code: string): Promise<GoingConcernRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${GC_COLUMNS} FROM going_concern_assessments g WHERE g.code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as GoingConcernRow[])[0];
}

export async function findById(id: string): Promise<GoingConcernRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${GC_COLUMNS} FROM going_concern_assessments g WHERE g.id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as GoingConcernRow[])[0];
}

/** The ONE-per-period probe (the create act's period-conflict
 * pre-check — the 0251 uq floor's service-side twin). */
export async function findByPeriod(periodId: string): Promise<GoingConcernRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${GC_COLUMNS} FROM going_concern_assessments g WHERE g.period_id = ${periodId} LIMIT 1
  `);
  return (rows.rows as unknown as GoingConcernRow[])[0];
}

/** The tenant's own assessment board (the close board probe's own
 * register view — 0251's ix_going_concern_assessments_tenant_status
 * is the board's own index). */
export async function listAssessments(filter: {
  status?: GoingConcernStatus;
}): Promise<GoingConcernRow[]> {
  const conditions: SQL[] = [];
  if (filter.status !== undefined) {
    conditions.push(sql`status = ${filter.status}`);
  }
  const whereClause =
    conditions.length === 0 ? sql`` : sql` WHERE ${sql.join(conditions, sql` AND `)}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${GC_COLUMNS} FROM going_concern_assessments${whereClause}
    ORDER BY created_at, id
  `);
  return rows.rows as unknown as GoingConcernRow[];
}

export interface UpdateAssessmentInput {
  /** PATCH semantics: `undefined` keeps the column (the DRAFT-plane
   * metadata edit — the checklist may be completed here so the
   * completion gate opens). The register carries no updated_by column
   * (0251's standard shape) — the version bump is the edit's own
   * audit fact, the audit trail rides the service's audit rows. */
  indicatorChecklist?: GoingConcernChecklist;
  managementEvaluation?: string;
  evidence?: GoingConcernEvidence;
  conclusion?: GoingConcernConclusion;
  disclosureDraft?: string | null;
  riskRegisterLink?: string | null;
}

/** The DRAFT-plane metadata edit (an UPDATE never a delete — the
 * service guards the DRAFT-only floor; the WHERE clause is the
 * ladder's own belt). */
export async function updateAssessment(
  id: string,
  input: UpdateAssessmentInput,
): Promise<GoingConcernRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE going_concern_assessments SET
      indicator_checklist = COALESCE(
        ${input.indicatorChecklist === undefined ? null : sql`${JSON.stringify(input.indicatorChecklist)}::jsonb`},
        indicator_checklist),
      management_evaluation = COALESCE(${input.managementEvaluation ?? null}, management_evaluation),
      evidence = COALESCE(
        ${input.evidence === undefined ? null : sql`${JSON.stringify(input.evidence)}::jsonb`},
        evidence),
      conclusion = COALESCE(${input.conclusion ?? null}, conclusion),
      disclosure_draft = COALESCE(${input.disclosureDraft ?? null}, disclosure_draft),
      risk_register_link = COALESCE(${input.riskRegisterLink ?? null}, risk_register_link),
      updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${GC_COLUMNS}
  `);
  return (rows.rows as unknown as GoingConcernRow[])[0];
}

/** THE COMPLETION ACT's guarded flip (DRAFT → COMPLETED — the service
 * holds the completion gate; this store only lands the terminal; the
 * act posts NOTHING: a disclosure input, never a posting). */
export async function completeAssessment(
  id: string,
): Promise<GoingConcernRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE going_concern_assessments SET
      status = 'COMPLETED', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${GC_COLUMNS}
  `);
  return (rows.rows as unknown as GoingConcernRow[])[0];
}

/** The DRAFT-only close-out terminal (the D-03 register law: an
 * UPDATE never a delete — a never-completed assessment retires with
 * its record standing; the terminal never re-enters). */
export async function retireAssessment(id: string): Promise<GoingConcernRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE going_concern_assessments SET
      status = 'RETIRED', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${GC_COLUMNS}
  `);
  return (rows.rows as unknown as GoingConcernRow[])[0];
}
