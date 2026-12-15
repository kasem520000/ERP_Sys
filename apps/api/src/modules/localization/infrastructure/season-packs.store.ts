/**
 * PHASE-063 (W-236 — T-06, D-05): THE SEASON PACKS STORE — the ONLY
 * reader/writer of season_packs + season_demand_profiles (the 0229
 * registers), plus the sanctioned read-only items probe the profile
 * validation needs (the inventory store's findItemForInventory
 * precedent — §6 cross-module read pattern). Every statement runs in
 * the caller's ambient tenant UoW; the RLS tenant policy is the
 * isolation floor.
 *
 * THE 043 HOOK READ (the wave's own OA-06 budget row): the seasonal
 * demand profiles under ACTIVE packs whose Gregorian window covers the
 * run's as-of date — ONE deterministic profile per item (the profile
 * under the latest-starting active pack; ties broken by pack id) so
 * two overlapping seasons never compound their lifts on one item.
 */
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import type {
  SeasonBudgetTemplate,
  SeasonShiftPattern,
  SeasonStatus,
} from "../domain/season-packs";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("localization season access requires an ambient tenant scope");
  }
  return context.tx;
}

/** One season pack row (the register's own projection). */
export interface SeasonPackRow {
  id: string;
  name: string;
  nameAr: string | null;
  kind: string;
  windowStart: string;
  windowEnd: string;
  budgetTemplate: SeasonBudgetTemplate;
  shiftPattern: SeasonShiftPattern;
  status: SeasonStatus;
  note: string | null;
  noteAr: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  /** The pack's demand-profile count (the register list's own summary). */
  profileCount: number;
}

/** One season demand profile row. */
export interface SeasonDemandProfileRow {
  id: string;
  packId: string;
  itemId: string;
  itemSku: string;
  itemName: string;
  itemNameAr: string | null;
  upliftPct: string;
  demandFactor: string | null;
  note: string | null;
  noteAr: string | null;
  version: number;
}

interface PackRecord {
  id: string;
  name: string;
  name_ar: string | null;
  kind: string;
  window_start: string;
  window_end: string;
  budget_template: unknown;
  shift_pattern: unknown;
  status: string;
  note: string | null;
  note_ar: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  profile_count: string;
}

function toPackRow(record: PackRecord): SeasonPackRow {
  return {
    id: record.id,
    name: record.name,
    nameAr: record.name_ar,
    kind: record.kind,
    windowStart: record.window_start,
    windowEnd: record.window_end,
    budgetTemplate: (record.budget_template ?? { lines: [] }) as SeasonBudgetTemplate,
    // The 0229 CHECK law (ck_season_packs_shift_shape): the jsonb
    // column carries an OBJECT — the store persists the 7-entry array
    // wrapped as { days: [...] } (the budget_template { lines }
    // wrapper's own discipline) and unwraps it at this projection; the
    // domain/service/engine contract stays the BARE array (the 045
    // applyRotation contract verbatim).
    shiftPattern: (
      (record.shift_pattern as { days?: unknown } | undefined)?.days ?? []
    ) as SeasonShiftPattern,
    status: record.status as SeasonStatus,
    note: record.note,
    noteAr: record.note_ar,
    version: record.version,
    createdAt: record.created_at,
    updatedAt: record.updated_at,
    profileCount: Number.parseInt(record.profile_count, 10),
  };
}

/** The persistence wrapper of the 7-entry pattern — an OBJECT, per the
 * 0229 CHECK (ck_season_packs_shift_shape: jsonb_typeof = 'object');
 * the { lines } budget wrapper's own discipline. */
function wrapShiftPattern(pattern: unknown): unknown {
  return { days: pattern };
}

const PACK_COLUMNS = sql`p.id, p.name, p.name_ar, p.kind, p.window_start::text AS window_start,
  p.window_end::text AS window_end, p.budget_template, p.shift_pattern, p.status,
  p.note, p.note_ar, p.version, p.created_at::text AS created_at,
  p.updated_at::text AS updated_at,
  (SELECT count(*)::text FROM season_demand_profiles d
     WHERE d.pack_id = p.id AND d.tenant_id = p.tenant_id) AS profile_count`;

export async function insertSeasonPack(input: {
  name: string;
  nameAr: string | null;
  kind: string;
  windowStart: string;
  windowEnd: string;
  budgetTemplate: unknown;
  shiftPattern: unknown;
  note: string | null;
  noteAr: string | null;
}): Promise<SeasonPackRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO season_packs (id, tenant_id, name, name_ar, kind, window_start, window_end,
                              budget_template, shift_pattern, status, note, note_ar)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.name}, ${input.nameAr},
            ${input.kind}, ${input.windowStart}, ${input.windowEnd},
            ${JSON.stringify(input.budgetTemplate)}::jsonb,
            ${JSON.stringify(wrapShiftPattern(input.shiftPattern))}::jsonb,
            'draft', ${input.note}, ${input.noteAr})
    RETURNING id, name, name_ar, kind, window_start::text AS window_start,
      window_end::text AS window_end, budget_template, shift_pattern, status,
      note, note_ar, version, created_at::text AS created_at, updated_at::text AS updated_at,
      '0' AS profile_count
  `);
  return toPackRow((rows.rows as unknown as PackRecord[])[0]!);
}

export async function findSeasonPackById(id: string): Promise<SeasonPackRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PACK_COLUMNS} FROM season_packs p WHERE p.id = ${id} LIMIT 1
  `);
  const record = (rows.rows as unknown as PackRecord[])[0];
  return record === undefined ? undefined : toPackRow(record);
}

export async function listSeasonPacks(filter: {
  kind?: string;
  status?: string;
}): Promise<SeasonPackRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PACK_COLUMNS} FROM season_packs p
    WHERE (${filter.kind ?? null}::text IS NULL OR p.kind = ${filter.kind ?? null})
      AND (${filter.status ?? null}::text IS NULL OR p.status = ${filter.status ?? null})
    ORDER BY p.window_start DESC, p.name
  `);
  return (rows.rows as unknown as PackRecord[]).map(toPackRow);
}

export async function updateSeasonPack(
  id: string,
  patch: {
    name?: string;
    nameAr?: string | null;
    windowStart?: string;
    windowEnd?: string;
    budgetTemplate?: unknown;
    shiftPattern?: unknown;
    note?: string | null;
    noteAr?: string | null;
  },
): Promise<SeasonPackRow | undefined> {
  const updated = await tenantTx().execute(sql`
    UPDATE season_packs SET
      name = COALESCE(${patch.name ?? null}, name),
      name_ar = CASE WHEN ${patch.nameAr === undefined} THEN name_ar ELSE ${patch.nameAr ?? null} END,
      window_start = COALESCE(${patch.windowStart ?? null}, window_start),
      window_end = COALESCE(${patch.windowEnd ?? null}, window_end),
      budget_template = CASE WHEN ${patch.budgetTemplate === undefined}
        THEN budget_template ELSE ${JSON.stringify(patch.budgetTemplate ?? null)}::jsonb END,
      shift_pattern = CASE WHEN ${patch.shiftPattern === undefined}
        THEN shift_pattern ELSE ${JSON.stringify(wrapShiftPattern(patch.shiftPattern))}::jsonb END,
      note = CASE WHEN ${patch.note === undefined} THEN note ELSE ${patch.note ?? null} END,
      note_ar = CASE WHEN ${patch.noteAr === undefined} THEN note_ar ELSE ${patch.noteAr ?? null} END,
      updated_at = now(), version = version + 1
    WHERE id = ${id}
    RETURNING id
  `);
  if (updated.rows.length === 0) {
    return undefined;
  }
  return findSeasonPackById(id);
}

export async function updateSeasonPackStatus(
  id: string,
  status: SeasonStatus,
): Promise<SeasonPackRow | undefined> {
  const updated = await tenantTx().execute(sql`
    UPDATE season_packs SET status = ${status}, updated_at = now(), version = version + 1
    WHERE id = ${id}
    RETURNING id
  `);
  if (updated.rows.length === 0) {
    return undefined;
  }
  return findSeasonPackById(id);
}

export async function listSeasonDemandProfiles(packId: string): Promise<SeasonDemandProfileRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT d.id, d.pack_id AS "packId", d.item_id AS "itemId", i.sku AS "itemSku",
      i.name AS "itemName", i.name_ar AS "itemNameAr", d.uplift_pct::text AS "upliftPct",
      d.demand_factor::text AS "demandFactor", d.note, d.note_ar AS "noteAr", d.version
    FROM season_demand_profiles d
    JOIN items i ON i.id = d.item_id AND i.tenant_id = d.tenant_id
    WHERE d.pack_id = ${packId}
    ORDER BY i.sku
  `);
  return rows.rows as unknown as SeasonDemandProfileRow[];
}

export async function upsertSeasonDemandProfile(input: {
  packId: string;
  itemId: string;
  upliftPct: string;
  demandFactor: string | null;
  note: string | null;
  noteAr: string | null;
}): Promise<SeasonDemandProfileRow> {
  await tenantTx().execute(sql`
    INSERT INTO season_demand_profiles (id, tenant_id, pack_id, item_id, uplift_pct,
                                       demand_factor, note, note_ar)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.packId}, ${input.itemId},
            ${input.upliftPct}, ${input.demandFactor}, ${input.note}, ${input.noteAr})
    ON CONFLICT (tenant_id, pack_id, item_id) DO UPDATE SET
      uplift_pct = EXCLUDED.uplift_pct, demand_factor = EXCLUDED.demand_factor,
      note = EXCLUDED.note, note_ar = EXCLUDED.note_ar,
      updated_at = now(), version = season_demand_profiles.version + 1
  `);
  const rows = await tenantTx().execute(sql`
    SELECT d.id, d.pack_id AS "packId", d.item_id AS "itemId", i.sku AS "itemSku",
      i.name AS "itemName", i.name_ar AS "itemNameAr", d.uplift_pct::text AS "upliftPct",
      d.demand_factor::text AS "demandFactor", d.note, d.note_ar AS "noteAr", d.version
    FROM season_demand_profiles d
    JOIN items i ON i.id = d.item_id AND i.tenant_id = d.tenant_id
    WHERE d.pack_id = ${input.packId} AND d.item_id = ${input.itemId}
    LIMIT 1
  `);
  return (rows.rows as unknown as SeasonDemandProfileRow[])[0]!;
}

export async function deleteSeasonDemandProfile(packId: string, itemId: string): Promise<boolean> {
  const deleted = await tenantTx().execute(sql`
    DELETE FROM season_demand_profiles WHERE pack_id = ${packId} AND item_id = ${itemId}
    RETURNING id
  `);
  return deleted.rows.length > 0;
}

/** THE 043 HOOK READ: the active seasonal demand profiles whose packs'
 * Gregorian windows cover the as-of date — ONE deterministic profile
 * per item (the latest-starting active pack wins; ties broken by pack
 * id — two overlapping seasons never compound their lifts). */
export async function listActiveSeasonProfiles(
  itemIds: readonly string[],
  asOf: string,
): Promise<
  { itemId: string; upliftPct: string; demandFactor: string | null; packId: string }[]
> {
  if (itemIds.length === 0) {
    return [];
  }
  const rows = await tenantTx().execute(sql`
    SELECT DISTINCT ON (d.item_id) d.item_id AS "itemId", d.uplift_pct::text AS "upliftPct",
      d.demand_factor::text AS "demandFactor", d.pack_id AS "packId"
    FROM season_demand_profiles d
    JOIN season_packs p ON p.id = d.pack_id AND p.tenant_id = d.tenant_id
    WHERE p.tenant_id = erp.current_tenant_id()
      AND p.status = 'active'
      AND p.window_start <= ${asOf}::date AND p.window_end >= ${asOf}::date
      AND d.item_id IN (${sql.join(
        itemIds.map((id) => sql`${id}`),
        sql`, `,
      )})
    ORDER BY d.item_id, p.window_start DESC, p.id DESC
  `);
  return rows.rows as unknown as {
    itemId: string;
    upliftPct: string;
    demandFactor: string | null;
    packId: string;
  }[];
}

/** The items probe (the profile validation's own floor — the items
 * module owns writes; this reads id/sku/name only). */
export async function findItemForSeasons(id: string): Promise<
  { id: string; sku: string; name: string; nameAr: string | null; status: string } | undefined
> {
  const rows = await tenantTx().execute(sql`
    SELECT id, sku, name, name_ar AS "nameAr", status FROM items WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as {
    id: string;
    sku: string;
    name: string;
    nameAr: string | null;
    status: string;
  }[])[0];
}
