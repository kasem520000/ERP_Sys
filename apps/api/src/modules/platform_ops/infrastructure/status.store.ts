import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { getDb } from "../../../infra/db/client";
import { withPlatformScope } from "../../../infra/db/tenant-context";

/**
 * PHASE-059 (W-162 — T-10, D-10, dated 2026-12-10) · `status.store` —
 * THE STATUS/SLA SURFACES' reads + writes over the 0193 trust
 * registers (`status_components` + `status_incidents` — the
 * platform-scoped plane, the platform GUC the only RLS axis).
 *
 * THE READ LAW, two lanes:
 * - THE PUBLIC LANE (the pre-session class): the page reads through
 *   the 0198 SECURITY DEFINER projections ONLY (erp.public_status_
 *   components() + erp.public_status_incidents()) — the base
 *   connection, NO GUC, the show_publicly floor AT the function (a
 *   dark component or an internal incident NEVER renders; the
 *   P-T1/P-T2 isolation arms prove the direct reads stay 0 rows).
 * - THE OPERATOR LANE: every console query runs in the PLATFORM
 *   scope (the operator plane — the register's own RLS axis; the
 *   reads carry no audit row, the SLO precedent).
 *
 * THE WRITE LAW (the console's acts, all of them): platform scope
 * only; every state change's evidence is the caller's platform audit
 * row (the service's own law); the incident number rides the
 * nextPartnerCode discipline (the platform-scope advisory lock, then
 * INC-YYYY-NNNNNN from the highest existing row); the updates
 * timeline is APPEND-ONLY (jsonb array concat — never an UPDATE of a
 * past entry; every entry carries its own at/by stamps).
 */

/** The public page's component row (the 0198 projection's own shape). */
export interface PublicStatusComponentRow {
  readonly id: string;
  readonly key: string;
  readonly name: string;
  readonly name_ar: string;
  readonly description: string | null;
  readonly description_ar: string | null;
  readonly status: string;
  readonly sla_target_pct: string | null;
  readonly uptime_90d: string | null;
  readonly sort_order: number;
}

/** The public page's incident row (the 0198 projection's own shape). */
export interface PublicStatusIncidentRow {
  readonly id: string;
  readonly incident_no: string;
  readonly component_key: string;
  readonly component_name: string;
  readonly component_name_ar: string;
  readonly severity: string;
  readonly status: string;
  readonly title: string;
  readonly title_ar: string | null;
  readonly impact: string | null;
  readonly impact_ar: string | null;
  readonly resolution_note: string | null;
  readonly resolution_note_ar: string | null;
  readonly updates: unknown;
  readonly started_at: string;
  readonly resolved_at: string | null;
}

/** The console's component row (the operator's full axis set). */
export interface StatusComponentBoardRow {
  readonly id: string;
  readonly key: string;
  readonly name: string;
  readonly nameAr: string;
  readonly description: string | null;
  readonly descriptionAr: string | null;
  readonly status: string;
  readonly slaTargetPct: string | null;
  readonly uptime90d: string | null;
  readonly showPublicly: boolean;
  readonly sortOrder: number;
  readonly activeIncidents: number;
}

/** The console's incident row (the operator's full axis set). */
export interface StatusIncidentBoardRow {
  readonly id: string;
  readonly incidentNo: string;
  readonly componentId: string;
  readonly componentKey: string;
  readonly componentName: string;
  readonly severity: string;
  readonly status: string;
  readonly title: string;
  readonly titleAr: string | null;
  readonly impact: string | null;
  readonly impactAr: string | null;
  readonly resolutionNote: string | null;
  readonly resolutionNoteAr: string | null;
  readonly updates: unknown;
  readonly startedAt: string;
  readonly resolvedAt: string | null;
  readonly showPublicly: boolean;
}

/** The platform audit actions the console's acts write (the evidence family). */
export const COMPONENT_CREATED_AUDIT_ACTION = "platform.status.component_created";
export const COMPONENT_UPDATED_AUDIT_ACTION = "platform.status.component_updated";
export const INCIDENT_CREATED_AUDIT_ACTION = "platform.status.incident_created";
export const INCIDENT_TRANSITIONED_AUDIT_ACTION = "platform.status.incident_transitioned";
export const INCIDENT_UPDATE_APPENDED_AUDIT_ACTION = "platform.status.incident_update_appended";

/** The updates-timeline entry (the append-with-stamp law — every entry carries its own). */
export interface IncidentUpdateEntry {
  readonly at: string;
  readonly by: string | null;
  readonly status: string | null;
  readonly body: string;
}

// ---------------------------------------------------------------------------
// The public lane (the 0198 projections — the base connection, NO GUC).
// ---------------------------------------------------------------------------

/** The public page's components read (uptime + the SLA publication). */
export async function publicComponents(): Promise<readonly PublicStatusComponentRow[]> {
  const rows = await getDb().execute(sql`SELECT * FROM erp.public_status_components()`);
  return rows.rows as unknown as readonly PublicStatusComponentRow[];
}

/** The public page's incidents feed (active-first, the 30-slot window). */
export async function publicIncidents(limit = 30): Promise<readonly PublicStatusIncidentRow[]> {
  const rows = await getDb().execute(
    sql`SELECT * FROM erp.public_status_incidents(${Math.min(Math.max(limit, 1), 30)})`,
  );
  return rows.rows as unknown as readonly PublicStatusIncidentRow[];
}

// ---------------------------------------------------------------------------
// The operator lane (the console's reads — the platform scope).
// ---------------------------------------------------------------------------

/** The console's components board (the full axis set + the active-incident count). */
export async function listComponentsBoard(): Promise<readonly StatusComponentBoardRow[]> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<{
      id: string;
      key: string;
      name: string;
      name_ar: string;
      description: string | null;
      description_ar: string | null;
      status: string;
      sla_target_pct: string | null;
      uptime_90d: string | null;
      show_publicly: boolean;
      sort_order: number;
      active_incidents: number;
    }>(sql`
      SELECT c.id, c.key, c.name, c.name_ar, c.description, c.description_ar,
             c.status, c.sla_target_pct::text AS sla_target_pct,
             c.uptime_90d::text AS uptime_90d, c.show_publicly, c.sort_order,
             (SELECT count(*)::int FROM status_incidents i
               WHERE i.component_id = c.id AND i.resolved_at IS NULL) AS active_incidents
      FROM status_components c
      ORDER BY c.sort_order, c.key
    `);
    return rows.rows.map((row) => ({
      id: row.id,
      key: row.key,
      name: row.name,
      nameAr: row.name_ar,
      description: row.description,
      descriptionAr: row.description_ar,
      status: row.status,
      slaTargetPct: row.sla_target_pct,
      uptime90d: row.uptime_90d,
      showPublicly: row.show_publicly,
      sortOrder: row.sort_order,
      activeIncidents: row.active_incidents,
    }));
  });
}

/** The console's incidents board (every incident — the dark ones too). */
export async function listIncidentsBoard(limit = 200): Promise<readonly StatusIncidentBoardRow[]> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<{
      id: string;
      incident_no: string;
      component_id: string;
      component_key: string;
      component_name: string;
      severity: string;
      status: string;
      title: string;
      title_ar: string | null;
      impact: string | null;
      impact_ar: string | null;
      resolution_note: string | null;
      resolution_note_ar: string | null;
      updates: unknown;
      started_at: string;
      resolved_at: string | null;
      show_publicly: boolean;
    }>(sql`
      SELECT i.id, i.incident_no, i.component_id, c.key AS component_key,
             c.name AS component_name, i.severity, i.status, i.title, i.title_ar,
             i.impact, i.impact_ar, i.resolution_note, i.resolution_note_ar,
             i.updates, i.started_at::text AS started_at,
             i.resolved_at::text AS resolved_at, i.show_publicly
      FROM status_incidents i
      JOIN status_components c ON c.id = i.component_id
      ORDER BY (i.resolved_at IS NULL) DESC, i.started_at DESC
      LIMIT ${limit}
    `);
    return rows.rows.map((row) => ({
      id: row.id,
      incidentNo: row.incident_no,
      componentId: row.component_id,
      componentKey: row.component_key,
      componentName: row.component_name,
      severity: row.severity,
      status: row.status,
      title: row.title,
      titleAr: row.title_ar,
      impact: row.impact,
      impactAr: row.impact_ar,
      resolutionNote: row.resolution_note,
      resolutionNoteAr: row.resolution_note_ar,
      updates: row.updates,
      startedAt: row.started_at,
      resolvedAt: row.resolved_at,
      showPublicly: row.show_publicly,
    }));
  });
}

/** One component by id (the console's act guard — the typed not-found first). */
export async function findComponent(componentId: string): Promise<StatusComponentBoardRow | undefined> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<{
      id: string;
      key: string;
      name: string;
      name_ar: string;
      description: string | null;
      description_ar: string | null;
      status: string;
      sla_target_pct: string | null;
      uptime_90d: string | null;
      show_publicly: boolean;
      sort_order: number;
      active_incidents: number;
    }>(sql`
      SELECT c.id, c.key, c.name, c.name_ar, c.description, c.description_ar,
             c.status, c.sla_target_pct::text AS sla_target_pct,
             c.uptime_90d::text AS uptime_90d, c.show_publicly, c.sort_order,
             (SELECT count(*)::int FROM status_incidents i
               WHERE i.component_id = c.id AND i.resolved_at IS NULL) AS active_incidents
      FROM status_components c
      WHERE c.id = ${componentId}::uuid
    `);
    const row = rows.rows[0];
    if (row === undefined) {
      return undefined;
    }
    return {
      id: row.id,
      key: row.key,
      name: row.name,
      nameAr: row.name_ar,
      description: row.description,
      descriptionAr: row.description_ar,
      status: row.status,
      slaTargetPct: row.sla_target_pct,
      uptime90d: row.uptime_90d,
      showPublicly: row.show_publicly,
      sortOrder: row.sort_order,
      activeIncidents: row.active_incidents,
    };
  });
}

/** One incident by id (the console's act guards). */
export async function findIncident(incidentId: string): Promise<StatusIncidentBoardRow | undefined> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<{
      id: string;
      incident_no: string;
      component_id: string;
      component_key: string;
      component_name: string;
      severity: string;
      status: string;
      title: string;
      title_ar: string | null;
      impact: string | null;
      impact_ar: string | null;
      resolution_note: string | null;
      resolution_note_ar: string | null;
      updates: unknown;
      started_at: string;
      resolved_at: string | null;
      show_publicly: boolean;
    }>(sql`
      SELECT i.id, i.incident_no, i.component_id, c.key AS component_key,
             c.name AS component_name, i.severity, i.status, i.title, i.title_ar,
             i.impact, i.impact_ar, i.resolution_note, i.resolution_note_ar,
             i.updates, i.started_at::text AS started_at,
             i.resolved_at::text AS resolved_at, i.show_publicly
      FROM status_incidents i
      JOIN status_components c ON c.id = i.component_id
      WHERE i.id = ${incidentId}::uuid
    `);
    const row = rows.rows[0];
    if (row === undefined) {
      return undefined;
    }
    return {
      id: row.id,
      incidentNo: row.incident_no,
      componentId: row.component_id,
      componentKey: row.component_key,
      componentName: row.component_name,
      severity: row.severity,
      status: row.status,
      title: row.title,
      titleAr: row.title_ar,
      impact: row.impact,
      impactAr: row.impact_ar,
      resolutionNote: row.resolution_note,
      resolutionNoteAr: row.resolution_note_ar,
      updates: row.updates,
      startedAt: row.started_at,
      resolvedAt: row.resolved_at,
      showPublicly: row.show_publicly,
    };
  });
}

// ---------------------------------------------------------------------------
// The operator lane (the console's acts — the platform scope's writes).
// ---------------------------------------------------------------------------

/** The component key's unique + shape pre-check (the typed refusal first). */
export async function componentKeyTaken(key: string): Promise<boolean> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<{ n: number }>(
      sql`SELECT count(*)::int AS n FROM status_components WHERE key = ${key}`,
    );
    return (rows.rows[0]?.n ?? 0) > 0;
  });
}

/** The create act: one component row (the 0193 shape, the operator's axes). */
export async function insertComponent(input: {
  key: string;
  name: string;
  nameAr: string;
  description: string | null;
  descriptionAr: string | null;
  status: string;
  slaTargetPct: string | null;
  showPublicly: boolean;
  sortOrder: number;
}): Promise<StatusComponentBoardRow | undefined> {
  const id = generateUuidV7();
  await withPlatformScope(async (tx) => {
    await tx.execute(sql`
      INSERT INTO status_components
        (id, key, name, name_ar, description, description_ar, status,
         sla_target_pct, show_publicly, sort_order)
      VALUES (${id}::uuid, ${input.key}, ${input.name}, ${input.nameAr},
              ${input.description}, ${input.descriptionAr}, ${input.status},
              ${input.slaTargetPct}::numeric, ${input.showPublicly}, ${input.sortOrder})
    `);
  });
  return findComponent(id);
}

/** The update act: the patch's own columns only (COALESCE per axis — never a wipe). */
export async function updateComponent(
  componentId: string,
  patch: {
    name?: string;
    nameAr?: string;
    description?: string | null;
    descriptionAr?: string | null;
    status?: string;
    slaTargetPct?: string | null;
    uptime90d?: string | null;
    showPublicly?: boolean;
    sortOrder?: number;
  },
): Promise<void> {
  await withPlatformScope(async (tx) => {
    await tx.execute(sql`
      UPDATE status_components SET
        name = coalesce(${patch.name ?? null}, name),
        name_ar = coalesce(${patch.nameAr ?? null}, name_ar),
        description = coalesce(${patch.description ?? null}, description),
        description_ar = coalesce(${patch.descriptionAr ?? null}, description_ar),
        status = coalesce(${patch.status ?? null}, status),
        sla_target_pct = coalesce(${patch.slaTargetPct ?? null}, sla_target_pct),
        uptime_90d = coalesce(${patch.uptime90d ?? null}, uptime_90d),
        show_publicly = coalesce(${patch.showPublicly ?? null}, show_publicly),
        sort_order = coalesce(${patch.sortOrder ?? null}, sort_order),
        version = version + 1,
        updated_at = now()
      WHERE id = ${componentId}::uuid
    `);
  });
}

/**
 * The incident number (the nextPartnerCode discipline, the platform
 * scope's own advisory lock): INC-YYYY-NNNNNN from the highest
 * existing row — the 0193 CHECK's own shape.
 */
export async function nextIncidentNo(now: Date): Promise<string> {
  return withPlatformScope(async (tx) => {
    const lock = await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext('status-incident-no:' || to_char(now(), 'YYYY')))`,
    );
    void lock;
    const year = String(now.getUTCFullYear());
    const rows = await tx.execute<{ next: number | string }>(sql`
      SELECT coalesce(max((regexp_replace(incident_no, '^INC-[0-9]{4}-', ''))::int), 0) + 1 AS next
      FROM status_incidents
      WHERE incident_no ~ ('^INC-' || ${year} || '-[0-9]{1,6}$')
    `);
    const next = Number(rows.rows[0]?.next ?? 1);
    return `INC-${year}-${String(next).padStart(6, "0")}`;
  });
}

/** The create act: one incident row (the 0193 shape, the ladder's first rung + the opening update stamp). */
export async function insertIncident(input: {
  incidentNo: string;
  componentId: string;
  severity: string;
  title: string;
  titleAr: string | null;
  impact: string | null;
  impactAr: string | null;
  showPublicly: boolean;
  startedAt: string;
  updates: IncidentUpdateEntry[];
}): Promise<StatusIncidentBoardRow | undefined> {
  const id = generateUuidV7();
  await withPlatformScope(async (tx) => {
    await tx.execute(sql`
      INSERT INTO status_incidents
        (id, incident_no, component_id, severity, status, title, title_ar,
         impact, impact_ar, updates, started_at, show_publicly)
      VALUES (${id}::uuid, ${input.incidentNo}, ${input.componentId}::uuid,
              ${input.severity}, 'INVESTIGATING', ${input.title}, ${input.titleAr},
              ${input.impact}, ${input.impactAr}, ${JSON.stringify(input.updates)}::jsonb,
              ${input.startedAt}::timestamptz, ${input.showPublicly})
    `);
  });
  return findIncident(id);
}

/**
 * The transition act: the ladder move (the 0193 vocabulary) + the
 * resolved_at stamp on the RESOLVED rung + the timeline's own entry
 * (append-with-stamp — jsonb concat, never a past entry's update).
 */
export async function transitionIncident(
  incidentId: string,
  target: string,
  resolvedAt: string | null,
  entry: IncidentUpdateEntry,
): Promise<void> {
  await withPlatformScope(async (tx) => {
    await tx.execute(sql`
      UPDATE status_incidents SET
        status = ${target},
        resolved_at = ${target === "RESOLVED" ? resolvedAt : null}::timestamptz,
        updates = updates || ${JSON.stringify([entry])}::jsonb,
        version = version + 1,
        updated_at = now()
      WHERE id = ${incidentId}::uuid
    `);
  });
}

/** The append act: one more timeline entry (append-with-stamp — the ledger's own law). */
export async function appendIncidentUpdate(
  incidentId: string,
  entry: IncidentUpdateEntry,
): Promise<void> {
  await withPlatformScope(async (tx) => {
    await tx.execute(sql`
      UPDATE status_incidents SET
        updates = updates || ${JSON.stringify([entry])}::jsonb,
        version = version + 1,
        updated_at = now()
      WHERE id = ${incidentId}::uuid
    `);
  });
}
