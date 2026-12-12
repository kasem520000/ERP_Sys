import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * Pipeline store (PHASE-060 T-02; migration 0201 — the master plan's
 * D-02/D-03 shapes): the ONLY writer of the crm-owned
 * `sales_pipeline_stages` and `opportunities` tables. Every statement runs
 * in the caller's ambient tenant UoW so a failure anywhere rolls the whole
 * business operation back (INV-018 discipline). The stage transitions are
 * service-law (the store writes only what the service validated); the rows
 * never post a journal — the pipeline is pure CRM (MASTER-PLAN §0c: "the
 * posting engine is never invoked by opportunity writes").
 *
 * The default stage ladder (D-02): NEW 10 → QUALIFIED 25 → PROPOSAL 50 →
 * NEGOTIATION 70 → COMMITTED 90 → CLOSED_WON 100 + LOST 0 — seeded
 * idempotently on the tenant's FIRST ladder read when the register is
 * empty (the lazy-seed law: the 0060 provisioning plane stays untouched
 * per the phase doc's out-of-scope fence; the seed is the writer path's
 * own, disclosed in the wave's message).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("crm access requires an ambient tenant scope");
  }
  return context.tx;
}

// -- stages (D-02 — the per-tenant configurable ladder) ---------------------

export interface StageRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  name: string;
  nameAr: string | null;
  position: number;
  kind: "OPEN" | "WON" | "LOST";
  probabilityDefault: number;
  isActive: boolean;
  note: string | null;
  noteAr: string | null;
}

const STAGE_COLUMNS = sql`id, created_at::text AS "createdAt", updated_at::text AS "updatedAt",
  created_by AS "createdBy", name, name_ar AS "nameAr", position, kind,
  probability_default AS "probabilityDefault", is_active AS "isActive", note, note_ar AS "noteAr"`;

export interface StageInsert {
  name: string;
  nameAr: string | null;
  position: number;
  kind: "OPEN" | "WON" | "LOST";
  probabilityDefault: number;
  note: string | null;
  noteAr: string | null;
  actorId: string | null;
}

export async function insertStage(input: StageInsert): Promise<StageRow> {
  const tx = tenantTx();
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO sales_pipeline_stages
      (id, tenant_id, created_by, name, name_ar, position, kind, probability_default,
       note, note_ar)
    VALUES (${id}, erp.current_tenant_id(), ${input.actorId}, ${input.name},
            ${input.nameAr}, ${input.position}, ${input.kind}, ${input.probabilityDefault},
            ${input.note}, ${input.noteAr})
  `);
  return (await findStageById(id))!;
}

export async function findStageById(id: string): Promise<StageRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${STAGE_COLUMNS} FROM sales_pipeline_stages WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as StageRow[])[0];
}

export async function listStages(includeInactive: boolean): Promise<StageRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${STAGE_COLUMNS} FROM sales_pipeline_stages
    WHERE ${includeInactive ? sql`true` : sql`is_active = true`}
    ORDER BY position
  `);
  return rows.rows as unknown as StageRow[];
}

export async function countStages(): Promise<number> {
  const rows = await tenantTx().execute(sql`
    SELECT count(*)::int AS n FROM sales_pipeline_stages
  `);
  return Number((rows.rows as unknown as { n: number }[])[0]?.n ?? 0);
}

export interface StagePatch {
  name?: string;
  nameAr?: string | null;
  position?: number;
  kind?: "OPEN" | "WON" | "LOST";
  probabilityDefault?: number;
  isActive?: boolean;
  note?: string | null;
  noteAr?: string | null;
}

export async function patchStage(id: string, patch: StagePatch): Promise<void> {
  const sets: ReturnType<typeof sql>[] = [sql`updated_at = now(), version = version + 1`];
  if (patch.name !== undefined) sets.push(sql`name = ${patch.name}`);
  if (patch.nameAr !== undefined) sets.push(sql`name_ar = ${patch.nameAr}`);
  if (patch.position !== undefined) sets.push(sql`position = ${patch.position}`);
  if (patch.kind !== undefined) sets.push(sql`kind = ${patch.kind}`);
  if (patch.probabilityDefault !== undefined) {
    sets.push(sql`probability_default = ${patch.probabilityDefault}`);
  }
  if (patch.isActive !== undefined) sets.push(sql`is_active = ${patch.isActive}`);
  if (patch.note !== undefined) sets.push(sql`note = ${patch.note}`);
  if (patch.noteAr !== undefined) sets.push(sql`note_ar = ${patch.noteAr}`);
  await tenantTx().execute(sql`
    UPDATE sales_pipeline_stages SET ${sql.join(sets, sql`, `)} WHERE id = ${id}
  `);
}

/** The referenced-check: a stage with opportunities pointing at it is
 * soft-disabled only (never a hard delete — D-02's own letter). */
export async function countOpportunitiesOnStage(stageId: string): Promise<number> {
  const rows = await tenantTx().execute(sql`
    SELECT count(*)::int AS n FROM opportunities WHERE stage_id = ${stageId}
  `);
  return Number((rows.rows as unknown as { n: number }[])[0]?.n ?? 0);
}

export async function deleteStage(id: string): Promise<void> {
  await tenantTx().execute(sql`
    DELETE FROM sales_pipeline_stages WHERE id = ${id}
  `);
}

/** The default ladder (D-02) — one idempotent bulk insert; the caller
 * seeds only when the register is EMPTY (the lazy-seed law). */
export async function seedDefaultLadder(actorId: string | null): Promise<StageRow[]> {
  const tx = tenantTx();
  const ladder: Array<{ stage: Omit<StageInsert, "actorId">; id: string }> = [
    { id: generateUuidV7(), stage: { name: "New", nameAr: "جديد", position: 10, kind: "OPEN", probabilityDefault: 10, note: null, noteAr: null } },
    { id: generateUuidV7(), stage: { name: "Qualified", nameAr: "مؤهل", position: 20, kind: "OPEN", probabilityDefault: 25, note: null, noteAr: null } },
    { id: generateUuidV7(), stage: { name: "Proposal", nameAr: "عرض سعر", position: 30, kind: "OPEN", probabilityDefault: 50, note: null, noteAr: null } },
    { id: generateUuidV7(), stage: { name: "Negotiation", nameAr: "تفاوض", position: 40, kind: "OPEN", probabilityDefault: 70, note: null, noteAr: null } },
    { id: generateUuidV7(), stage: { name: "Committed", nameAr: "ملتزم", position: 50, kind: "OPEN", probabilityDefault: 90, note: null, noteAr: null } },
    { id: generateUuidV7(), stage: { name: "Closed Won", nameAr: "مكسوبة", position: 60, kind: "WON", probabilityDefault: 100, note: null, noteAr: null } },
    { id: generateUuidV7(), stage: { name: "Lost", nameAr: "مفقودة", position: 70, kind: "LOST", probabilityDefault: 0, note: null, noteAr: null } },
  ];
  for (const row of ladder) {
    await tx.execute(sql`
      INSERT INTO sales_pipeline_stages
        (id, tenant_id, created_by, name, name_ar, position, kind, probability_default,
         note, note_ar)
      VALUES (${row.id}, erp.current_tenant_id(), ${actorId}, ${row.stage.name},
              ${row.stage.nameAr}, ${row.stage.position}, ${row.stage.kind},
              ${row.stage.probabilityDefault}, ${row.stage.note}, ${row.stage.noteAr})
    `);
  }
  const rows = await tx.execute(sql`
    SELECT ${STAGE_COLUMNS} FROM sales_pipeline_stages ORDER BY position
  `);
  return rows.rows as unknown as StageRow[];
}

// -- opportunities (D-03 — the pure-CRM value register) ----------------------

export interface OpportunityRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  title: string;
  titleAr: string | null;
  stageId: string;
  partnerId: string | null;
  ownerUserId: string | null;
  sourceLeadId: string | null;
  value: string;
  currencyCode: string;
  probabilityOverride: number | null;
  expectedCloseDate: string | null;
  closedAt: string | null;
  lostReason: string | null;
  note: string | null;
  noteAr: string | null;
  /** The joined stage kind (the closed-set derivation — the service law). */
  stageKind: "OPEN" | "WON" | "LOST";
  stageName: string | null;
  stageProbability: number | null;
}

const OPPORTUNITY_COLUMNS = sql`o.id, o.created_at::text AS "createdAt", o.updated_at::text AS "updatedAt",
  o.created_by AS "createdBy", o.title, o.title_ar AS "titleAr", o.stage_id AS "stageId",
  o.partner_id AS "partnerId", o.owner_user_id AS "ownerUserId", o.source_lead_id AS "sourceLeadId",
  o.value::text AS "value", o.currency_code AS "currencyCode",
  o.probability_override AS "probabilityOverride", o.expected_close_date::text AS "expectedCloseDate",
  o.closed_at::text AS "closedAt", o.lost_reason AS "lostReason", o.note, o.note_ar AS "noteAr",
  s.kind AS "stageKind", s.name AS "stageName", s.probability_default AS "stageProbability"`;

export interface OpportunityInsert {
  title: string;
  titleAr: string | null;
  stageId: string;
  partnerId: string | null;
  ownerUserId: string | null;
  sourceLeadId: string | null;
  value: string;
  currencyCode: string;
  probabilityOverride: number | null;
  expectedCloseDate: string | null;
  note: string | null;
  noteAr: string | null;
  actorId: string | null;
}

export async function insertOpportunity(input: OpportunityInsert): Promise<OpportunityRow> {
  const tx = tenantTx();
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO opportunities
      (id, tenant_id, created_by, title, title_ar, stage_id, partner_id, owner_user_id,
       source_lead_id, value, currency_code, probability_override, expected_close_date,
       note, note_ar)
    VALUES (${id}, erp.current_tenant_id(), ${input.actorId}, ${input.title}, ${input.titleAr},
            ${input.stageId}, ${input.partnerId}, ${input.ownerUserId}, ${input.sourceLeadId},
            ${input.value}, ${input.currencyCode}, ${input.probabilityOverride},
            ${input.expectedCloseDate}, ${input.note}, ${input.noteAr})
  `);
  return (await findOpportunityById(id))!;
}

export async function findOpportunityById(id: string): Promise<OpportunityRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${OPPORTUNITY_COLUMNS} FROM opportunities o
    JOIN sales_pipeline_stages s ON s.id = o.stage_id
    WHERE o.id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as OpportunityRow[])[0];
}

export interface OpportunityFilter {
  stageId?: string;
  partnerId?: string;
  ownerUserId?: string;
  openOnly?: boolean;
  limit: number;
}

export async function listOpportunities(filter: OpportunityFilter): Promise<OpportunityRow[]> {
  const conditions: ReturnType<typeof sql>[] = [];
  if (filter.stageId !== undefined) conditions.push(sql`o.stage_id = ${filter.stageId}`);
  if (filter.partnerId !== undefined) conditions.push(sql`o.partner_id = ${filter.partnerId}`);
  if (filter.ownerUserId !== undefined) conditions.push(sql`o.owner_user_id = ${filter.ownerUserId}`);
  if (filter.openOnly) conditions.push(sql`s.kind = 'OPEN'`);
  const where = conditions.length === 0 ? sql`` : sql`WHERE ${sql.join(conditions, sql` AND `)}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${OPPORTUNITY_COLUMNS} FROM opportunities o
    JOIN sales_pipeline_stages s ON s.id = o.stage_id
    ${where}
    ORDER BY o.expected_close_date NULLS LAST, o.created_at DESC
    LIMIT ${filter.limit}
  `);
  return rows.rows as unknown as OpportunityRow[];
}

export interface OpportunityPatch {
  title?: string;
  titleAr?: string | null;
  partnerId?: string | null;
  ownerUserId?: string | null;
  value?: string;
  probabilityOverride?: number | null;
  expectedCloseDate?: string | null;
  note?: string | null;
  noteAr?: string | null;
}

export async function patchOpportunity(id: string, patch: OpportunityPatch): Promise<void> {
  const sets: ReturnType<typeof sql>[] = [sql`updated_at = now(), version = version + 1`];
  if (patch.title !== undefined) sets.push(sql`title = ${patch.title}`);
  if (patch.titleAr !== undefined) sets.push(sql`title_ar = ${patch.titleAr}`);
  if (patch.partnerId !== undefined) sets.push(sql`partner_id = ${patch.partnerId}`);
  if (patch.ownerUserId !== undefined) sets.push(sql`owner_user_id = ${patch.ownerUserId}`);
  if (patch.value !== undefined) sets.push(sql`value = ${patch.value}`);
  if (patch.probabilityOverride !== undefined) {
    sets.push(sql`probability_override = ${patch.probabilityOverride}`);
  }
  if (patch.expectedCloseDate !== undefined) {
    sets.push(sql`expected_close_date = ${patch.expectedCloseDate}`);
  }
  if (patch.note !== undefined) sets.push(sql`note = ${patch.note}`);
  if (patch.noteAr !== undefined) sets.push(sql`note_ar = ${patch.noteAr}`);
  await tenantTx().execute(sql`
    UPDATE opportunities SET ${sql.join(sets, sql`, `)} WHERE id = ${id}
  `);
}

/** The stage move — the transition service's ONE write (the closed_at +
 * lost_reason mirrors set in the SAME statement: the D-02 guard). */
export async function moveOpportunityStage(input: {
  id: string;
  stageId: string;
  closedAt: string | null;
  lostReason: string | null;
}): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE opportunities
    SET updated_at = now(), version = version + 1, stage_id = ${input.stageId},
        closed_at = ${input.closedAt}, lost_reason = ${input.lostReason}
    WHERE id = ${input.id}
  `);
}

/**
 * The weighted pipeline derivation (INV-043's ONE shared function — the
 * invariant's own letter: "the identical number to the decimal across
 * every surface"; every other surface reads THIS function's output shape,
 * never a second implementation): Σ (value × probability) over the OPEN
 * stages, probability = the override else the stage default; the WON/LOST
 * stages excluded identically everywhere.
 */
export interface WeightedPipelineRow {
  stageId: string;
  stageName: string | null;
  opportunityCount: number;
  totalValue: string;
  weightedValue: string;
}

export async function weightedPipelineByStage(): Promise<WeightedPipelineRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT o.stage_id AS "stageId", s.name AS "stageName",
           count(*)::int AS "opportunityCount",
           sum(o.value)::text AS "totalValue",
           sum(o.value * (COALESCE(o.probability_override, s.probability_default) / 100.0))::text
             AS "weightedValue"
    FROM opportunities o
    JOIN sales_pipeline_stages s ON s.id = o.stage_id
    WHERE s.kind = 'OPEN'
    GROUP BY o.stage_id, s.name, s.position
    ORDER BY s.position
  `);
  return rows.rows as unknown as WeightedPipelineRow[];
}

/** The flat weighted total (the board header + the forecast snapshot's
 * shared read — weightedPipelineByStage's own fold, never a second SQL).
 * PHASE-060 (W-185 — T-12): the placeholder `baseline: 0` column the W-175
 * scaffold carried is REMOVED — the history baseline is NOT a pipeline
 * read at all: it derives in the forecast service through the governed
 * `sales` dataset (the 057 dataset law — D-13's own letter), never here. */
export async function weightedPipelineTotal(): Promise<{ weighted: string; count: number }> {
  const rows = await tenantTx().execute(sql`
    SELECT COALESCE(sum(o.value * (COALESCE(o.probability_override, s.probability_default) / 100.0)), 0)::text
             AS "weighted",
           count(*)::int AS "count"
    FROM opportunities o
    JOIN sales_pipeline_stages s ON s.id = o.stage_id
    WHERE s.kind = 'OPEN'
  `);
  return (rows.rows as unknown as { weighted: string; count: number }[])[0]!;
}
