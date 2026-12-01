import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import type { TenantDb } from "../../../infra/db/client";
import type {
  DimensionDefinition,
  DimensionHotSlot,
  DimensionValue,
} from "../domain/dimension-completeness";

/**
 * PHASE-053 (W-53 — T-03, A-01/D-05) — the analytic dimension definitions'
 * own store: the CRUD reads/writes over `analytic_dimension_definitions`
 * (the 0132 register) bound to the ambient tenant transaction. The
 * structural floors (the HOT/BAG XOR law, the employee-slot empty-values
 * law, the code/status vocabularies, the bilingual names) live in the
 * migration's CHECK constraints — the service layer fails typed BEFORE
 * the SQL so every refusal names its law; the DB floor is the backstop.
 *
 * THE LIFECYCLE LAW (the audited-configuration register): deactivation
 * via the status flag, never row deletion — the grants carry no DELETE
 * for erp_app (the 0132 §5 pattern).
 */

/** The ambient tenant transaction (the stores' own helper). */
function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("dimension-register access requires an ambient tenant scope");
  }
  return context.tx;
}

interface DimensionDefinitionSqlRow {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  kind: string;
  hotSlot: string | null;
  values: unknown;
  status: string;
}

const DEFINITION_COLUMNS = sql`id, code, name, name_ar AS "nameAr", kind,
  hot_slot AS "hotSlot", "values", status`;

/** The jsonb values list → the fold's registry shape (raw parse — the
 * values floor is the migration's CHECK; a non-array surface fails
 * closed as an empty registry + the service's shape validation). */
function mapValues(raw: unknown): DimensionValue[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (candidate): candidate is Record<string, unknown> =>
        typeof candidate === "object" && candidate !== null && !Array.isArray(candidate),
    )
    .map((candidate) => ({
      code: typeof candidate.code === "string" ? candidate.code : String(candidate.code ?? ""),
      name: typeof candidate.name === "string" ? candidate.name : String(candidate.name ?? ""),
      ...(typeof candidate.nameAr === "string" ? { nameAr: candidate.nameAr } : {}),
    }))
    .filter((value) => value.code.length > 0);
}

function mapDefinition(row: DimensionDefinitionSqlRow): DimensionDefinition {
  return {
    code: row.code,
    kind: row.kind === "BAG" ? "BAG" : "HOT",
    hotSlot: (row.hotSlot ?? null) as DimensionHotSlot | null,
    status: row.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
    values: mapValues(row.values),
  };
}

/** The register read (the fold's input + the CRUD list; ordered by code). */
export async function listDimensionDefinitions(): Promise<(DimensionDefinition & { id: string })[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${DEFINITION_COLUMNS} FROM analytic_dimension_definitions ORDER BY code
  `);
  return (rows.rows as unknown as DimensionDefinitionSqlRow[]).map((row) => ({
    ...mapDefinition(row),
    id: row.id,
  }));
}

export async function findDimensionDefinitionById(
  id: string,
): Promise<(DimensionDefinition & { id: string }) | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${DEFINITION_COLUMNS} FROM analytic_dimension_definitions WHERE id = ${id} LIMIT 1
  `);
  const row = (rows.rows as unknown as DimensionDefinitionSqlRow[])[0];
  return row === undefined ? undefined : { ...mapDefinition(row), id: row.id };
}

/**
 * PHASE-053 (W-63 — T-13): the dimensions ADMIN's own presentation read —
 * the bilingual names + the optimistic version beside the fold's registry
 * shape (the W-55 picker precedent verbatim: the domain's
 * DimensionDefinition deliberately stays name-free; a PRESENTATION read,
 * its shape its own). The CRUD list/get routes serve this face.
 */
export interface DimensionDefinitionView {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  kind: "HOT" | "BAG";
  hotSlot: string | null;
  values: DimensionValue[];
  status: "ACTIVE" | "INACTIVE";
  version: number;
}

interface DimensionDefinitionViewSqlRow extends Omit<DimensionDefinitionView, "kind" | "status" | "values"> {
  kind: string;
  status: string;
  values: unknown;
}

function mapDefinitionView(row: DimensionDefinitionViewSqlRow): DimensionDefinitionView {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    nameAr: row.nameAr,
    kind: row.kind === "BAG" ? "BAG" : "HOT",
    hotSlot: row.hotSlot ?? null,
    values: mapValues(row.values),
    status: row.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
    version: row.version,
  };
}

export async function listDimensionDefinitionViews(): Promise<DimensionDefinitionView[]> {
  const rows = await tenantTx().execute(sql`
    SELECT id, code, name, name_ar AS "nameAr", kind,
           hot_slot AS "hotSlot", "values", status, version
    FROM analytic_dimension_definitions ORDER BY code
  `);
  return (rows.rows as unknown as DimensionDefinitionViewSqlRow[]).map(mapDefinitionView);
}

export async function findDimensionDefinitionViewById(
  id: string,
): Promise<DimensionDefinitionView | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT id, code, name, name_ar AS "nameAr", kind,
           hot_slot AS "hotSlot", "values", status, version
    FROM analytic_dimension_definitions WHERE id = ${id} LIMIT 1
  `);
  const row = (rows.rows as unknown as DimensionDefinitionViewSqlRow[])[0];
  return row === undefined ? undefined : mapDefinitionView(row);
}

/** The values rows' sqlb binding (a JSON.stringify'd jsonb literal). */
function valuesLiteral(values: readonly DimensionValue[]): string {
  return JSON.stringify(values);
}

export async function insertDimensionDefinition(input: {
  code: string;
  name: string;
  nameAr: string;
  kind: "HOT" | "BAG";
  hotSlot: DimensionHotSlot | null;
  values: readonly DimensionValue[];
  status: "ACTIVE" | "INACTIVE";
  createdBy: string | null;
}): Promise<{ id: string; code: string }> {
  const id = generateUuidV7();
  await tenantTx().execute(sql`
    INSERT INTO analytic_dimension_definitions
      (id, tenant_id, code, name, name_ar, kind, hot_slot, "values", status, created_by, updated_by)
    VALUES (${id}, erp.current_tenant_id(), ${input.code}, ${input.name}, ${input.nameAr},
            ${input.kind}, ${input.hotSlot}, ${valuesLiteral(input.values)}::jsonb,
            ${input.status}, ${input.createdBy}, ${input.createdBy})
  `);
  return { id, code: input.code };
}

export async function updateDimensionDefinition(
  id: string,
  patch: {
    name: string;
    nameAr: string;
    kind: "HOT" | "BAG";
    hotSlot: DimensionHotSlot | null;
    values: readonly DimensionValue[];
    status: "ACTIVE" | "INACTIVE";
    version?: number;
    updatedBy: string | null;
  },
): Promise<boolean> {
  // Full-replace semantics on the mutable fields (the audited-configuration
  // register — the XOR pair kind/hotSlot always lands coherently; the values
  // registry replaces wholesale; the version check is optimistic).
  const rows = await tenantTx().execute(sql`
    UPDATE analytic_dimension_definitions SET
      name = ${patch.name},
      name_ar = ${patch.nameAr},
      kind = ${patch.kind},
      hot_slot = ${patch.hotSlot},
      "values" = ${valuesLiteral(patch.values)}::jsonb,
      status = ${patch.status},
      version = version + 1, updated_at = now(), updated_by = ${patch.updatedBy}
    WHERE id = ${id} AND (${patch.version ?? null}::int IS NULL OR version = ${patch.version ?? null})
    RETURNING id
  `);
  return (rows.rows as unknown as unknown[]).length > 0;
}

/**
 * The INV-038 configuration surface's write: an account's
 * required_dimensions array (the service layer has ALREADY resolved every
 * code against the register — the SQL carries the validated array as a
 * bound jsonb parameter; the accounts array floor is the backstop).
 */
export async function setAccountRequiredDimensions(
  accountId: string,
  requiredDimensions: readonly string[],
  actorId: string | null,
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE accounts SET
      required_dimensions = ${JSON.stringify(requiredDimensions)}::jsonb,
      version = version + 1, updated_at = now(), updated_by = ${actorId}
    WHERE id = ${accountId}
  `);
}

/**
 * PHASE-053 (W-55 — T-06): the EMPLOYEE hot slot's registry read — the
 * segment filter's value law (the posting engine's own findEmployee shape
 * mirrored: existence + ACTIVE status verified at the filter face, the
 * employees table the slot's value source by the 0132 construction).
 */
export async function findEmployeeStamp(
  employeeId: string,
): Promise<{ id: string; status: string } | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT id, status FROM employees WHERE id = ${employeeId} LIMIT 1
  `);
  return (
    rows.rows as unknown as { id: string; status: string }[]
  )[0];
}

/**
 * PHASE-053 (W-55 — T-06): the SEGMENT PICKER's own read — the ACTIVE
 * definitions with their bilingual names + the registered values (the
 * fold's DimensionDefinition shape deliberately stays name-free — the
 * picker is a PRESENTATION read, its shape its own; ordered by code).
 */
export async function listActiveDimensionOptions(): Promise<
  {
    id: string;
    code: string;
    name: string;
    nameAr: string;
    kind: "HOT" | "BAG";
    hotSlot: string | null;
    values: DimensionValue[];
  }[]
> {
  const rows = await tenantTx().execute(sql`
    SELECT ${DEFINITION_COLUMNS} FROM analytic_dimension_definitions
    WHERE status = 'ACTIVE'
    ORDER BY code
  `);
  return (rows.rows as unknown as DimensionDefinitionSqlRow[]).map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    nameAr: row.nameAr,
    kind: row.kind === "BAG" ? ("BAG" as const) : ("HOT" as const),
    hotSlot: row.hotSlot,
    values: mapValues(row.values),
  }));
}
