import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { getDb, type TenantDb } from "../../../infra/db/client";

import type { SnapshotClass } from "../application/snapshot-catalog";

/**
 * PHASE-059 (W-154 — T-02, CR-29/H-19, dated 2026-12-09): THE SNAPSHOT
 * STORE — the per-entity export/restore SQL substrate over the
 * documented catalog (the ONLY reader of tenant rows for the snapshot
 * path and the ONLY writer of the restore path; D-02's honesty law:
 * the bytes are exact, the timings are recorded, the parity is
 * reconciled — never a configuration claim).
 *
 * THE WIRE-SAFE LAW: every row leaves PostgreSQL as `to_jsonb(t.*)::text`
 * and is assembled into the bundle by STRING CONCATENATION — the rows
 * are never JSON.parse'd in JavaScript, so numeric(19,x) money survives
 * bit-exact (a JS float would silently round 12345678901.2345; the
 * bundle never does). The restore path hands the rows back to
 * PostgreSQL as jsonb and re-extracts each column TYPED —
 * `(r->>'col')::numeric`, `(r->>'at')::timestamptz` — so the numerics
 * reparse exactly on the server, never through a JS number.
 *
 * THE ID-TRANSLATION RE-GRAFT (the global-PK law): primary keys are
 * GLOBAL in this schema (`pk_<table> PRIMARY KEY ("id")` — two tenants
 * can never share an id in one database), so a restore into a fresh
 * tenant ALLOCATES FRESH uuidv7 ids and translates every in-catalog FK
 * edge consistently — the composite (id, tenant_id) anchors make the
 * translation closed: every FK re-points at the translated row of the
 * row it pointed at. The drill's verify phase INVERSE-TRANSLATES the
 * re-exported target back to the source's ids and compares the
 * canonical rows BYTE-FOR-BYTE with the bundle's own canonical rows —
 * the drift proof is content fidelity through the translation, not an
 * approximation. (The translation is what makes the path universal: a
 * fresh-tenant rebuild AND a disaster recovery both work — the ids are
 * internal, the business data is what must survive verbatim.)
 *
 * THE APPEND-ONLY LAW (INV-042 carried): the snapshot path only ever
 * SELECTs; the restore path only ever INSERTs.
 */

/** One exported class's wire payload (raw strings — never parsed in JS). */
export interface ExportedSnapshotClass {
  readonly entry: SnapshotClass;
  /** Full row texts (`to_jsonb(t.*)::text`), ordered by id. */
  readonly rawRows: readonly string[];
  /** Canonical row texts (`(to_jsonb(t.*) - 'tenant_id')::text`), ordered by id. */
  readonly canonicalRows: readonly string[];
  /** The class's row count (the bundle's entityCounts evidence). */
  readonly count: number;
  /** The money axes' sums as exact wire text (null over an empty class). */
  readonly sums: Record<string, string | null>;
}

/**
 * THE POINT-IN-TIME EXPORT (one REPEATABLE READ transaction): all scope
 * classes read under a single snapshot so the bundle is internally
 * consistent (a committed write mid-export can never straddle two
 * classes). The tenant GUC is transaction-local (the ADR-0005 law) —
 * the reads are RLS-scoped to the source tenant on the APP-role
 * connection, so the export is the tenant's own plane, never a
 * superuser shortcut.
 */
export async function exportSnapshotClasses(
  tenantId: string,
  scope: readonly SnapshotClass[],
): Promise<readonly ExportedSnapshotClass[]> {
  const db = getDb();
  return db.transaction(async (tx) => {
    // REPEATABLE READ from the FIRST statement: one snapshot for all
    // classes (the bundle's internal consistency — recorded in
    // DATA_EXPORT_SCHEMA.md §drill).
    await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`);
    await tx.execute(sql`SELECT set_config('erp.tenant_id', ${tenantId}, true)`);
    const out: ExportedSnapshotClass[] = [];
    for (const entry of scope) {
      const rows = await tx.execute<{ raw: string; canonical: string }>(sql`
        SELECT to_jsonb(t.*)::text AS raw,
          (to_jsonb(t.*) - 'tenant_id')::text AS canonical
        FROM ${sql.identifier(entry.table)} t
        ORDER BY t.id
      `);
      const rawRows = rows.rows.map((row) => row.raw);
      const canonicalRows = rows.rows.map((row) => row.canonical);
      const sums = await moneySums(tx, entry);
      out.push({ entry, rawRows, canonicalRows, count: rawRows.length, sums });
    }
    return out;
  });
}

/** The class's money-axis sums as exact wire text (sum(numeric)::text),
 * in the AMBIENT tenant scope (the caller's UoW). */
export async function moneySums(
  tx: TenantDb,
  entry: SnapshotClass,
): Promise<Record<string, string | null>> {
  const sums: Record<string, string | null> = {};
  for (const axis of entry.sumAxes) {
    const result = await tx.execute<{ total: string | null }>(sql`
      SELECT sum(${sql.identifier(axis)})::text AS total
      FROM ${sql.identifier(entry.table)} t
    `);
    sums[axis] = result.rows[0]?.total ?? null;
  }
  return sums;
}

// ---------------------------------------------------------------------------
// THE ID-TRANSLATION MACHINERY (the global-PK law — the restore's own
// honesty: fresh ids, every edge translated, the verify inverse-maps).
// ---------------------------------------------------------------------------

/** One column of the restore's typed projection. */
export interface RestoreColumn {
  readonly name: string;
  readonly dataType: string;
  /** uuid columns translated through the id map (the PK + the
   * in-catalog FK edges — every other value passes through verbatim). */
  readonly translated: boolean;
  /** The tenant axis — rewritten to the target (never from the row). */
  readonly tenant: boolean;
}

/** The live column classification for the catalog tables (the restore
 * derives its typed projection FROM THE SCHEMA itself — never a
 * hand-maintained copy that could drift; a column added after the
 * bundle's manifest version surfaces here and the row's missing key
 * inserts NULL, exactly the documented same-version compat rule). */
export async function loadRestoreColumns(
  tx: TenantDb,
  scope: readonly SnapshotClass[],
): Promise<Map<string, readonly RestoreColumn[]>> {
  const catalogTables = scope.map((entry) => entry.table);
  const columnsResult = await tx.execute<{
    table: string;
    name: string;
    dataType: string;
  }>(sql`
    SELECT c.table_name AS table, c.column_name AS name, c.data_type AS "dataType"
    FROM information_schema.columns c
    WHERE c.table_schema = 'public' AND c.table_name IN (${sql.join(
      catalogTables.map((table) => sql`${table}`),
      sql`, `,
    )})
    ORDER BY c.table_name, c.ordinal_position
  `);
  // The in-catalog FK edges: every FK column (composite (col, tenant_id)
  // or single) whose referenced table is itself in the scope → the
  // translated set (minus the tenant axis, which the target rewrites).
  const fkResult = await tx.execute<{ table: string; column: string; ref: string }>(sql`
    SELECT src.relname AS table,
      (SELECT a.attname FROM pg_attribute a
        WHERE a.attrelid = con.conrelid AND a.attnum = con.conkey[1]) AS column,
      tgt.relname AS ref
    FROM pg_constraint con
    JOIN pg_class src ON src.oid = con.conrelid
    JOIN pg_class tgt ON tgt.oid = con.confrelid
    WHERE con.contype = 'f' AND src.relname IN (${sql.join(
      catalogTables.map((table) => sql`${table}`),
      sql`, `,
    )})
      AND tgt.relname IN (${sql.join(
        catalogTables.map((table) => sql`${table}`),
        sql`, `,
      )})
      AND (SELECT a.attname FROM pg_attribute a
        WHERE a.attrelid = con.conrelid AND a.attnum = con.conkey[1]) <> 'tenant_id'
  `);
  const translated = new Set<string>();
  for (const edge of fkResult.rows) {
    translated.add(`${edge.table}:${edge.column}`);
  }
  const byTable = new Map<string, readonly RestoreColumn[]>();
  for (const row of columnsResult.rows) {
    const list = [...(byTable.get(row.table) ?? [])];
    list.push({
      name: row.name,
      dataType: row.dataType,
      translated: translated.has(`${row.table}:${row.name}`) || row.name === "id",
      tenant: row.name === "tenant_id",
    });
    byTable.set(row.table, list);
  }
  for (const entry of scope) {
    if (!byTable.has(entry.table)) {
      throw new Error(`restore projection: table ${entry.table} not found in the live schema`);
    }
  }
  return byTable;
}

/** The source ids of a class's bundle rows (the translation map's input,
 * in the bundle's own id order). */
export async function extractBundleRowIds(
  tx: TenantDb,
  rowsJsonText: string,
): Promise<readonly string[]> {
  const result = await tx.execute<{ id: string }>(sql`
    SELECT r.value->>'id' AS id
    FROM jsonb_array_elements(${rowsJsonText}::jsonb) AS r(value)
  `);
  return result.rows.map((row) => row.id);
}

/** The bundle's own canonical rows for a class (tenant-stripped, the
 * bundle's id order) — the verify phase's comparison substrate. */
export async function extractBundleCanonicalRows(
  tx: TenantDb,
  rowsJsonText: string,
): Promise<readonly string[]> {
  const result = await tx.execute<{ canonical: string }>(sql`
    SELECT (r.value - 'tenant_id')::text AS canonical
    FROM jsonb_array_elements(${rowsJsonText}::jsonb) AS r(value)
  `);
  return result.rows.map((row) => row.canonical);
}

/** The typed extraction cast for one column (the ::'s own law: the
 * cast parses the wire text back to the column's exact type — the
 * numerics never touch a JS number). */
function extractionCast(column: RestoreColumn): ReturnType<typeof sql> {
  switch (column.dataType) {
    case "uuid":
      return sql`::uuid`;
    case "boolean":
      return sql`::boolean`;
    case "integer":
      return sql`::integer`;
    case "smallint":
      return sql`::smallint`;
    case "bigint":
      return sql`::bigint`;
    case "numeric":
      return sql`::numeric`;
    case "date":
      return sql`::date`;
    case "timestamp with time zone":
      return sql`::timestamptz`;
    case "timestamp without time zone":
      return sql`::timestamp`;
    case "text":
    case "character varying":
    case "character":
      // Text-like: the column coerces (padding handled by the target).
      return sql``;
    default:
      throw new Error(
        `restore projection: column ${column.name} has unsupported type ${column.dataType}`,
      );
  }
}

/**
 * THE RESTORE STATEMENT (one class, all rows, inside the caller's
 * withTenant(target) UoW): the typed column projection re-extracts
 * each value from the row jsonb SERVER-SIDE (numerics exact), the
 * tenant axis is rewritten to the target, and the translated columns
 * (the PK + every in-catalog FK edge) resolve through the id map — a
 * fresh uuidv7 per source row, every edge re-pointing at the
 * translated row of the row it pointed at. A violation is loud (the
 * typed FK error the caller records on the job row), never a silent
 * skip.
 */
export async function restoreSnapshotRows(
  tx: TenantDb,
  targetTenantId: string,
  entry: SnapshotClass,
  columns: readonly RestoreColumn[],
  /** The class's rows array as JSON text — raw bundle bytes back to PG. */
  rowsJsonText: string,
  /** The translation map ({sourceId: newId}) as JSON text. */
  idMapJson: string,
): Promise<number> {
  const projection = columns.map((column) => {
    if (column.tenant) {
      return sql`${targetTenantId}::uuid`;
    }
    if (column.dataType === "jsonb") {
      // THE JSONB NULL LAW: a SQL-NULL jsonb column serializes as JSON
      // null in the row — the re-materialization maps it BACK to SQL
      // NULL (never jsonb 'null', a different value that would violate
      // shape CHECKs like journal_lines.dimensions).
      return sql`(NULLIF(r.value->${column.name}, 'null'::jsonb))`;
    }
    const extracted =
      sql`((r.value->>${column.name})${extractionCast(column)})`;
    if (!column.translated) {
      return extracted;
    }
    // The translated columns: the map lookup, the source value as the
    // fallback (a NULL stays NULL — COALESCE(NULL, NULL) is NULL).
    return sql`(COALESCE((${idMapJson}::jsonb ->> (r.value->>${column.name})),
        r.value->>${column.name}))::uuid`;
  });
  const result = await tx.execute<{ inserted: string }>(sql`
    WITH inserted AS (
      INSERT INTO ${sql.identifier(entry.table)}
        (${sql.join(
          columns.map((column) => sql.identifier(column.name)),
          sql`, `,
        )})
      SELECT ${sql.join(projection, sql`, `)}
      FROM jsonb_array_elements(${rowsJsonText}::jsonb) AS r(value)
      RETURNING 1
    )
    SELECT count(*)::text AS inserted FROM inserted
  `);
  return Number(result.rows[0]?.inserted ?? 0);
}

/**
 * THE INVERSE-TRANSLATED CANONICAL ROWS (the verify phase's own
 * substrate): the re-exported target's canonical rows with every
 * translated column mapped BACK to the source's ids — a faithful
 * restore re-derives the bundle's own canonical rows byte-for-byte
 * (the order holds: the new ids were allocated in the bundle's id
 * order, and uuidv7 preserves allocation order).
 */
export async function normalizeCanonicalRows(
  tx: TenantDb,
  entry: SnapshotClass,
  columns: readonly RestoreColumn[],
  /** The re-exported canonical rows as a JSON array text. */
  canonicalRowsJsonText: string,
  /** The inverse map ({newId: sourceId}) as JSON text. */
  inverseIdMapJson: string,
): Promise<readonly string[]> {
  const translatedColumns = columns.filter((column) => column.translated);
  const chain = buildNormalizeChain(translatedColumns, 0, sql`r.value`, inverseIdMapJson);
  const result = await tx.execute<{ normalized: string }>(sql`
    SELECT ${chain}::text AS normalized
    FROM jsonb_array_elements(${canonicalRowsJsonText}::jsonb) AS r(value)
  `);
  void entry;
  return result.rows.map((row) => row.normalized);
}

/** The nested jsonb_set chain: each translated column swapped back to
 * the source id through the inverse map (a nested-expression chain,
 * deterministic by construction). */
function buildNormalizeChain(
  translatedColumns: readonly RestoreColumn[],
  index: number,
  input: ReturnType<typeof sql>,
  inverseIdMapJson: string,
): ReturnType<typeof sql> {
  if (index >= translatedColumns.length) {
    return input;
  }
  const column = translatedColumns[index]!;
  // THE JSON-NULL LAW (the to_jsonb STRICT trap): to_jsonb(NULL::uuid)
  // is SQL NULL (a strict polymorphic), and jsonb_set with a NULL
  // new_value NULLs the whole expression — a NULL translated column
  // re-materializes as the JSON null literal, exactly the bundle's own
  // canonical render.
  const swapped = sql`jsonb_set(${input}, ${sql.raw(`'{${column.name}}'`)},
    COALESCE(to_jsonb((COALESCE((${inverseIdMapJson}::jsonb ->> (r.value->>${column.name})),
      r.value->>${column.name}))::uuid), 'null'::jsonb))`;
  return buildNormalizeChain(translatedColumns, index + 1, swapped, inverseIdMapJson);
}

/** The EXPORT bundle's envelope (PHASE-059 W-155 — the portability
 * plane's own reader: `erp.export/1` carries formatKind (JSON | CSV |
 * BOTH) + the class keys in bundle order; the classes' rows parse in PG
 * through extractBundleClassArrays — the rows never touch JS). */
export async function readExportBundleEnvelope(
  tx: TenantDb,
  bundleJsonText: string,
): Promise<{
  format: string;
  schemaManifestVersion: number;
  formatKind: "JSON" | "CSV" | "BOTH";
  sourceTenantId: string;
  takenAt: string;
  canonicalSha256: string;
  entityCounts: Record<string, number>;
  classSums: Record<string, Record<string, string | null>>;
  classes: readonly string[];
}> {
  const result = await tx.execute<{
    format: string;
    schemaManifestVersion: number;
    formatKind: "JSON" | "CSV" | "BOTH";
    sourceTenantId: string;
    takenAt: string;
    canonicalSha256: string;
    entityCounts: Record<string, number>;
    classSums: Record<string, Record<string, string | null>>;
    classes: string[];
  }>(sql`
    SELECT b->>'format' AS format,
      (b->>'schemaManifestVersion')::int AS "schemaManifestVersion",
      b->>'formatKind' AS "formatKind",
      b->>'sourceTenantId' AS "sourceTenantId",
      b->>'takenAt' AS "takenAt",
      b->>'canonicalSha256' AS "canonicalSha256",
      (b->'entityCounts')::jsonb AS "entityCounts",
      COALESCE(b->'classSums', '{}'::jsonb) AS "classSums",
      ARRAY(SELECT c->>'key' FROM jsonb_array_elements(b->'classes') c) AS classes
    FROM (SELECT ${bundleJsonText}::jsonb AS b) envelope
  `);
  const row = result.rows[0];
  if (row === undefined) {
    throw new Error("export bundle envelope is unreadable");
  }
  return row;
}

/** The bundle's per-class rows arrays extracted IN POSTGRES (the whole
 * bundle parses once server-side; the arrays return as texts — the
 * rows still never round-trip a JS number). Ordered by the bundle's
 * own class order. */
export async function extractBundleClassArrays(
  tx: TenantDb,
  bundleJsonText: string,
): Promise<readonly { key: string; rows: string; count: number }[]> {
  const result = await tx.execute<{ key: string; rows: string; count: number }>(sql`
    SELECT c->>'key' AS key, (c->'rows')::text AS rows, (c->>'count')::int AS count
    FROM jsonb_array_elements(${bundleJsonText}::jsonb -> 'classes') AS c
  `);
  return result.rows;
}

/** The bundle's envelope fields read IN POSTGRES (counts, digests,
 * kind — the small integers are JS-safe; the rows are never touched). */
export async function readBundleEnvelope(
  tx: TenantDb,
  bundleJsonText: string,
): Promise<{
  format: string;
  schemaManifestVersion: number;
  kind: string;
  scopeClasses: readonly string[];
  sourceTenantId: string;
  takenAt: string;
  canonicalSha256: string;
  entityCounts: Record<string, number>;
  classSums: Record<string, Record<string, string | null>>;
}> {
  const result = await tx.execute<{
    format: string;
    schemaManifestVersion: number;
    kind: string;
    scopeClasses: string[];
    sourceTenantId: string;
    takenAt: string;
    canonicalSha256: string;
    entityCounts: Record<string, number>;
    classSums: Record<string, Record<string, string | null>>;
  }>(sql`
    SELECT b->>'format' AS format,
      (b->>'schemaManifestVersion')::int AS "schemaManifestVersion",
      b->>'kind' AS kind,
      ARRAY(SELECT jsonb_array_elements_text(b->'scopeClasses')) AS "scopeClasses",
      b->>'sourceTenantId' AS "sourceTenantId",
      b->>'takenAt' AS "takenAt",
      b->>'canonicalSha256' AS "canonicalSha256",
      (b->'entityCounts')::jsonb AS "entityCounts",
      COALESCE(b->'classSums', '{}'::jsonb) AS "classSums"
    FROM (SELECT ${bundleJsonText}::jsonb AS b) envelope
  `);
  const row = result.rows[0];
  if (row === undefined) {
    throw new Error("snapshot bundle envelope is unreadable");
  }
  return row;
}

/** The class rows in the AMBIENT tenant scope (the fresh-target probe
 * and the verify-phase recounts ride this). */
export async function countClassRows(tx: TenantDb, entry: SnapshotClass): Promise<number> {
  const result = await tx.execute<{ count: string }>(sql`
    SELECT count(*)::text AS count FROM ${sql.identifier(entry.table)} t
  `);
  return Number(result.rows[0]?.count ?? 0);
}

/**
 * THE PER-CLASS CSV FIELD ROWS (the export bundle's CSV alternates,
 * PHASE-059 W-155 — TB-32): every field extracts as TEXT server-side
 * (`r->>'col'` — numerics exact, jsonb as its own text render), and the
 * row packs as a jsonb_build_array of STRINGS — JSON.parse in JS is
 * safe here (every element is a string or null; a numeric never rides
 * a JS number on this path, the same wire law as the bundle rows).
 */
export async function selectClassFieldRows(
  tx: TenantDb,
  columns: readonly RestoreColumn[],
  rowsJsonText: string,
): Promise<readonly (string | null)[][]> {
  if (rowsJsonText === "[]") {
    return [];
  }
  const fields = columns.map((column) =>
    column.dataType === "jsonb"
      ? sql`(r.value->${column.name})::text`
      : sql`(r.value->>${column.name})`,
  );
  const result = await tx.execute<{ fields: string }>(sql`
    SELECT (jsonb_build_array(${sql.join(fields, sql`, `)}))::text AS fields
    FROM jsonb_array_elements(${rowsJsonText}::jsonb) AS r(value)
  `);
  return result.rows.map((row) => JSON.parse(row.fields) as (string | null)[]);
}

/**
 * THE DRILL TENANT PROVISION (the platform UoW): a bare SANDBOX-kind
 * row — the disposable tenant class (0060's own plane) whose expiry
 * the phase's own sweep (W-161, T-09) reaps. The restore needs only
 * the FK target; the 040 provisioning plane stays untouched (the
 * drill tenant is named DRILL-<jobNo> — never mistaken for a customer).
 */
export async function provisionDrillTenant(
  tx: TenantDb,
  input: {
    readonly jobNo: string;
    readonly sourceTenantId: string;
  },
): Promise<{ id: string; name: string }> {
  const source = await tx.execute<{
    name: string;
    baseCurrency: string;
    countryCode: string;
    timezone: string;
  }>(sql`
    SELECT name, base_currency AS "baseCurrency", country_code AS "countryCode",
      timezone
    FROM tenants WHERE id = ${input.sourceTenantId}
  `);
  const row = source.rows[0];
  if (row === undefined) {
    throw new Error(`drill tenant provision: source tenant ${input.sourceTenantId} not found`);
  }
  const id = generateUuidV7();
  const name = `DRILL-${input.jobNo}`;
  await tx.execute(sql`
    INSERT INTO tenants (id, name, name_ar, kind, sandbox_expires_at,
      sandbox_max_users, sandbox_owner_email, base_currency, country_code, timezone)
    VALUES (${id}, ${name}, 'تدريب استعادة — مؤقت', 'SANDBOX',
      now() + interval '7 days', 1, 'drills@erp.platform',
      ${row.baseCurrency}, ${row.countryCode}, ${row.timezone})
  `);
  return { id, name };
}

/** The platform-plane tenant existence probe (the console's create act). */
export async function platformTenantExists(
  tx: TenantDb,
  tenantId: string,
): Promise<boolean> {
  const result = await tx.execute<{ exists: boolean }>(sql`
    SELECT EXISTS (SELECT 1 FROM tenants WHERE id = ${tenantId}) AS exists
  `);
  return result.rows[0]?.exists === true;
}
