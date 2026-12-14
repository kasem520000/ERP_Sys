/**
 * PHASE-062 (W-223 — T-15, D-14): THE SYNC CONFLICTS STORE — the ONLY
 * writer of `sync_conflict_resolutions` (the 0227 register) + the
 * conflict LIST read over the EXISTING records (the inbox_commands
 * REJECTED rows — the 0029 register the health service's own
 * conflictsByType already reads). The resolutions are a NEW
 * user-facing plane over the existing conflict machinery — NEVER a
 * rewrite of it (the 0227 header's own law).
 *
 * THE RETENTION LAW: no app-role DELETE on the resolutions register
 * (the 0227 grants' own letter — resolution history is retained);
 * the register's scans ride the ix_sync_conflict_resolutions_
 * tenant_created index (the EXPLAIN budget row P9).
 */
import { sql } from "drizzle-orm";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("sync conflict access requires an ambient tenant scope");
  }
  return context.tx;
}

export type ConflictKind = "REJECTION" | "VERSION" | "TOMBSTONE" | "SCHEMA";
export type ConflictResolution = "KEEP_SERVER" | "KEEP_CLIENT" | "MANUAL_MERGE";

/** A conflict row — the REJECTED inbox command with its typed
 * rejection payload + the resolution state (null when unresolved). */
export interface ConflictRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
  readonly id: string;
  readonly deviceId: string;
  readonly commandId: string;
  readonly entityType: string;
  readonly intent: string;
  readonly reason: string;
  readonly message: string | null;
  readonly result: Record<string, unknown>;
  readonly processedAt: string | null;
  readonly resolutionId: string | null;
  readonly resolution: string | null;
  readonly resolvedBy: string | null;
  readonly resolvedAt: string | null;
}

/** A resolution register row (the console's history scan — the P9
 * index's own read, newest-first). */
export interface ResolutionRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
  readonly id: string;
  readonly resolvedBy: string;
  readonly deviceId: string | null;
  readonly inboxCommandId: string | null;
  readonly entityType: string;
  readonly entityRef: Record<string, unknown>;
  readonly conflictKind: string;
  readonly resolution: string;
  readonly resolutionNote: string | null;
  readonly resolvedAt: string;
}

const CONFLICT_LIST_WINDOW_DAYS = 30;
const CONFLICT_LIST_LIMIT = 200;
const RESOLUTIONS_LIMIT = 200;

/** THE CONFLICT LIST — the tenant's REJECTED inbox commands within
 * the standing window with the resolution state (the LEFT JOIN:
 * unresolved rows render their typed rejection payload; resolved
 * rows render their resolution). The existing conflict machinery's
 * own records — read here, never re-written. */
export async function listConflicts(tenantId: string): Promise<readonly ConflictRow[]> {
  const rows = await tenantTx().execute<ConflictRow>(sql`
    SELECT i.id, i.device_id AS "deviceId", i.command_id AS "commandId",
      i.entity_type AS "entityType", i.intent, i.status,
      coalesce(i.result->>'reason', 'UNKNOWN') AS reason,
      i.result->>'message' AS message, i.result AS result,
      i.processed_at AS "processedAt",
      r.id AS "resolutionId", r.resolution, r.resolved_by AS "resolvedBy",
      r.resolved_at AS "resolvedAt"
    FROM inbox_commands i
    LEFT JOIN sync_conflict_resolutions r ON r.inbox_command_id = i.id
    WHERE i.tenant_id = ${tenantId} AND i.status = 'REJECTED'
      AND i.processed_at > now() - ${CONFLICT_LIST_WINDOW_DAYS} * interval '1 day'
    ORDER BY i.processed_at DESC
    LIMIT ${CONFLICT_LIST_LIMIT}`);
  return rows.rows.map((row) => ({
    ...row,
    result: isRecord(row.result) ? row.result : {},
  }));
}

/** The resolutions register — newest-first (the P9 index's own
 * scan). */
export async function listResolutions(tenantId: string): Promise<readonly ResolutionRow[]> {
  const rows = await tenantTx().execute<ResolutionRow>(sql`
    SELECT id, resolved_by AS "resolvedBy", device_id AS "deviceId",
      inbox_command_id AS "inboxCommandId", entity_type AS "entityType",
      entity_ref AS "entityRef", conflict_kind AS "conflictKind",
      resolution, resolution_note AS "resolutionNote", resolved_at AS "resolvedAt"
    FROM sync_conflict_resolutions
    WHERE tenant_id = ${tenantId}
    ORDER BY created_at DESC
    LIMIT ${RESOLUTIONS_LIMIT}`);
  return rows.rows.map((row) => ({
    ...row,
    entityRef: isRecord(row.entityRef) ? row.entityRef : {},
  }));
}

export interface InsertResolutionInput {
  readonly tenantId: string;
  readonly resolvedBy: string;
  readonly deviceId: string | null;
  readonly inboxCommandId: string | null;
  readonly entityType: string;
  readonly entityRef: Record<string, unknown>;
  readonly conflictKind: ConflictKind;
  readonly resolution: ConflictResolution;
  readonly resolutionNote: string | null;
}

/** The resolution act's insert — the register's ONLY writer (no
 * app-role DELETE: the history is retained; the 0227 grants). */
export async function insertResolution(
  input: InsertResolutionInput,
): Promise<ResolutionRow> {
  const rows = await tenantTx().execute<ResolutionRow>(sql`
    INSERT INTO sync_conflict_resolutions (id, tenant_id, resolved_by, device_id,
      inbox_command_id, entity_type, entity_ref, conflict_kind, resolution,
      resolution_note)
    VALUES (gen_random_uuid(), ${input.tenantId}, ${input.resolvedBy}, ${input.deviceId},
      ${input.inboxCommandId}, ${input.entityType},
      ${JSON.stringify(input.entityRef)}::jsonb, ${input.conflictKind},
      ${input.resolution}, ${input.resolutionNote})
    RETURNING id, resolved_by AS "resolvedBy", device_id AS "deviceId",
      inbox_command_id AS "inboxCommandId", entity_type AS "entityType",
      entity_ref AS "entityRef", conflict_kind AS "conflictKind",
      resolution, resolution_note AS "resolutionNote", resolved_at AS "resolvedAt"`);
  const row = rows.rows[0];
  if (row === undefined) {
    throw new Error("sync conflict resolution insert returned no row");
  }
  return { ...row, entityRef: isRecord(row.entityRef) ? row.entityRef : {} };
}

function isRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
