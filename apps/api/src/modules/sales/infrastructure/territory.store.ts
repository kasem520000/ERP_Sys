import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * Territory store (PHASE-060 T-05; migration 0202 §2/§3 — the master
 * plan's D-06 shape): the ONLY writer of the `territories` +
 * `territory_assignments` registers. Every statement runs in the
 * caller's ambient tenant UoW (INV-018). THE OVERLAP LAW rides the
 * service layer (the clear typed error) — this store keeps the
 * exactly-one-target + the window-order SQL floors (0202's own CHECK
 * constraints) and exposes the overlap probe the service calls.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("sales access requires an ambient tenant scope");
  }
  return context.tx;
}

// -- territories (D-06 — the geographic/rule tree) -----------------------------

export interface TerritoryRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  code: string;
  name: string;
  nameAr: string | null;
  parentId: string | null;
  ruleNote: string | null;
  ruleNoteAr: string | null;
  isActive: boolean;
  note: string | null;
  noteAr: string | null;
}

const TERRITORY_COLUMNS = sql`id, created_at::text AS "createdAt", updated_at::text AS "updatedAt",
  created_by AS "createdBy", code, name, name_ar AS "nameAr", parent_id AS "parentId",
  rule_note AS "ruleNote", rule_note_ar AS "ruleNoteAr", is_active AS "isActive", note, note_ar AS "noteAr"`;

export async function insertTerritory(input: {
  code: string;
  name: string;
  nameAr: string | null;
  parentId: string | null;
  ruleNote: string | null;
  ruleNoteAr: string | null;
  note: string | null;
  noteAr: string | null;
  actorId: string | null;
}): Promise<TerritoryRow> {
  const tx = tenantTx();
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO territories (id, tenant_id, created_by, code, name, name_ar, parent_id,
                             rule_note, rule_note_ar, note, note_ar)
    VALUES (${id}, erp.current_tenant_id(), ${input.actorId}, ${input.code}, ${input.name},
            ${input.nameAr}, ${input.parentId}, ${input.ruleNote}, ${input.ruleNoteAr},
            ${input.note}, ${input.noteAr})
  `);
  return (await findTerritoryById(id))!;
}

export async function findTerritoryById(id: string): Promise<TerritoryRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${TERRITORY_COLUMNS} FROM territories WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as TerritoryRow[])[0];
}

export async function listTerritories(filter: {
  activeOnly: boolean;
  limit: number;
}): Promise<TerritoryRow[]> {
  const where = filter.activeOnly ? sql`WHERE is_active` : sql``;
  const rows = await tenantTx().execute(sql`
    SELECT ${TERRITORY_COLUMNS} FROM territories ${where}
    ORDER BY code LIMIT ${filter.limit}
  `);
  return rows.rows as unknown as TerritoryRow[];
}

export async function patchTerritory(
  id: string,
  patch: {
    name?: string;
    nameAr?: string | null;
    parentId?: string | null;
    ruleNote?: string | null;
    ruleNoteAr?: string | null;
    isActive?: boolean;
    note?: string | null;
    noteAr?: string | null;
  },
): Promise<void> {
  const sets: ReturnType<typeof sql>[] = [sql`updated_at = now(), version = version + 1`];
  if (patch.name !== undefined) sets.push(sql`name = ${patch.name}`);
  if (patch.nameAr !== undefined) sets.push(sql`name_ar = ${patch.nameAr}`);
  if (patch.parentId !== undefined) sets.push(sql`parent_id = ${patch.parentId}`);
  if (patch.ruleNote !== undefined) sets.push(sql`rule_note = ${patch.ruleNote}`);
  if (patch.ruleNoteAr !== undefined) sets.push(sql`rule_note_ar = ${patch.ruleNoteAr}`);
  if (patch.isActive !== undefined) sets.push(sql`is_active = ${patch.isActive}`);
  if (patch.note !== undefined) sets.push(sql`note = ${patch.note}`);
  if (patch.noteAr !== undefined) sets.push(sql`note_ar = ${patch.noteAr}`);
  await tenantTx().execute(sql`
    UPDATE territories SET ${sql.join(sets, sql`, `)} WHERE id = ${id}
  `);
}

/** The territory's referenced-assignment count (the soft-disable-first
 * delete law — the pipeline stages' own precedent). */
export async function territoryAssignmentCount(territoryId: string): Promise<number> {
  const rows = await tenantTx().execute<{ n: number }>(sql`
    SELECT count(*)::int AS n FROM territory_assignments WHERE territory_id = ${territoryId}
  `);
  return Number((rows.rows as unknown as { n: number }[])[0]?.n ?? 0);
}

export async function deleteTerritory(id: string): Promise<void> {
  await tenantTx().execute(sql`DELETE FROM territories WHERE id = ${id}`);
}

// -- territory_assignments (D-06 — the partner/rep windows) --------------------

export interface TerritoryAssignmentRow {
  id: string;
  createdAt: string;
  territoryId: string;
  partnerId: string | null;
  userId: string | null;
  validFrom: string;
  validTo: string | null;
  note: string | null;
  noteAr: string | null;
}

const ASSIGNMENT_COLUMNS = sql`id, created_at::text AS "createdAt", territory_id AS "territoryId",
  partner_id AS "partnerId", user_id AS "userId", valid_from::text AS "validFrom",
  valid_to::text AS "validTo", note, note_ar AS "noteAr"`;

export async function insertTerritoryAssignment(input: {
  territoryId: string;
  partnerId: string | null;
  userId: string | null;
  validFrom: string;
  validTo: string | null;
  note: string | null;
  noteAr: string | null;
}): Promise<TerritoryAssignmentRow> {
  const tx = tenantTx();
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO territory_assignments (id, tenant_id, territory_id, partner_id, user_id,
                                       valid_from, valid_to, note, note_ar)
    VALUES (${id}, erp.current_tenant_id(), ${input.territoryId}, ${input.partnerId},
            ${input.userId}, ${input.validFrom}, ${input.validTo}, ${input.note}, ${input.noteAr})
  `);
  const rows = await tx.execute(sql`
    SELECT ${ASSIGNMENT_COLUMNS} FROM territory_assignments WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as TerritoryAssignmentRow[])[0]!;
}

export async function listTerritoryAssignments(territoryId: string): Promise<TerritoryAssignmentRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ASSIGNMENT_COLUMNS} FROM territory_assignments
    WHERE territory_id = ${territoryId} ORDER BY valid_from
  `);
  return rows.rows as unknown as TerritoryAssignmentRow[];
}

export async function deleteTerritoryAssignment(id: string): Promise<void> {
  await tenantTx().execute(sql`DELETE FROM territory_assignments WHERE id = ${id}`);
}

/**
 * THE OVERLAP PROBE (the service law's own read): the target's existing
 * windows on THIS territory that overlap [validFrom, validTo] — a
 * half-open window overlaps when NOT (existing.valid_to IS NOT NULL AND
 * existing.valid_to < validFrom) AND NOT (valid_to IS NOT NULL AND
 * valid_to < existing.valid_from). Returns the first conflicting window
 * (the clear error names it), undefined when the lane is clear.
 */
export async function findOverlappingAssignment(input: {
  territoryId: string;
  partnerId: string | null;
  userId: string | null;
  validFrom: string;
  validTo: string | null;
  excludeId?: string;
}): Promise<TerritoryAssignmentRow | undefined> {
  const targetLane = input.partnerId !== null
    ? sql`partner_id = ${input.partnerId} AND user_id IS NULL`
    : sql`user_id = ${input.userId} AND partner_id IS NULL`;
  const exclude = input.excludeId === undefined ? sql`` : sql`AND id <> ${input.excludeId}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${ASSIGNMENT_COLUMNS} FROM territory_assignments
    WHERE territory_id = ${input.territoryId} AND ${targetLane} ${exclude}
      AND NOT (valid_to IS NOT NULL AND valid_to < ${input.validFrom}::date)
      AND NOT (${input.validTo}::date IS NOT NULL AND ${input.validTo}::date < valid_from)
    ORDER BY valid_from LIMIT 1
  `);
  return (rows.rows as unknown as TerritoryAssignmentRow[])[0];
}

/** The partner's territory at a date (D-06: the newest active window —
 * the target service's TERRITORY-actual resolution + the surface's own
 * resolution read). */
export async function partnerTerritoryAt(
  partnerId: string,
  onDate: string,
): Promise<TerritoryAssignmentRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ASSIGNMENT_COLUMNS} FROM territory_assignments
    WHERE partner_id = ${partnerId}
      AND valid_from <= ${onDate}
      AND (valid_to IS NULL OR valid_to >= ${onDate})
    ORDER BY valid_from DESC LIMIT 1
  `);
  return (rows.rows as unknown as TerritoryAssignmentRow[])[0];
}

/** The territory's partner set on a period window (the TERRITORY-actual
 * axis: the partners whose assignment window intersects [from, to]). */
export async function territoryPartnerIds(
  territoryId: string,
  from: string,
  to: string,
): Promise<string[]> {
  const rows = await tenantTx().execute<{ partnerId: string }>(sql`
    SELECT partner_id AS "partnerId" FROM territory_assignments
    WHERE territory_id = ${territoryId} AND partner_id IS NOT NULL
      AND NOT (valid_to IS NOT NULL AND valid_to < ${from})
      AND NOT (valid_from > ${to})
  `);
  return (rows.rows as unknown as { partnerId: string }[]).map((row) => row.partnerId);
}
