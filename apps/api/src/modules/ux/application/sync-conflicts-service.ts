/**
 * PHASE-062 (W-223 — T-15, D-14): THE SYNC CONFLICTS SERVICE — the
 * conflict-resolution surfaces' validation floor (TB-34/OA-02):
 *
 * - THE DATA LAW: the conflict list reads the EXISTING records
 *   (the inbox_commands REJECTED rows — the same register the
 *   health service's conflictsByType reads) with the resolution
 *   state; the resolutions are a NEW user-facing register — never
 *   a rewrite of the conflict machinery (the 0227 header's law).
 * - THE VALIDATION FLOOR: the 0227 CHECK shapes re-expressed at
 *   the seam — the conflict kind (REJECTION | VERSION | TOMBSTONE
 *   | SCHEMA), the resolution (KEEP_SERVER | KEEP_CLIENT |
 *   MANUAL_MERGE — the phase doc's own acts), the entity type
 *   (2–60 chars), the entity ref (a jsonb object), the note
 *   (1–2000 chars or null), the optional uuids (device, inbox
 *   command).
 * - THE AUDIT LAW: every resolution act writes its audit event
 *   (the 0227 header's own letter — the W-216 timeline renders
 *   them; the sync-fleet harness extension proves the surface per
 *   OA-02).
 */
import { Inject, Injectable } from "@nestjs/common";

import { DomainError } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import * as store from "../infrastructure/sync-conflicts.store";

export class SyncConflictsInvalidError extends DomainError {
  constructor(message: string) {
    super("SYNC_CONFLICT_INVALID", message);
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONFLICT_KINDS: ReadonlySet<string> = new Set([
  "REJECTION",
  "VERSION",
  "TOMBSTONE",
  "SCHEMA",
]);
const RESOLUTIONS: ReadonlySet<string> = new Set([
  "KEEP_SERVER",
  "KEEP_CLIENT",
  "MANUAL_MERGE",
]);
const ENTITY_TYPE_MIN = 2;
const ENTITY_TYPE_MAX = 60;
const NOTE_MAX = 2000;

function normalizeConflictKind(value: unknown): store.ConflictKind {
  if (typeof value !== "string" || !CONFLICT_KINDS.has(value)) {
    throw new SyncConflictsInvalidError(
      "conflictKind must be one of REJECTION, VERSION, TOMBSTONE, SCHEMA",
    );
  }
  return value as store.ConflictKind;
}

function normalizeResolution(value: unknown): store.ConflictResolution {
  if (typeof value !== "string" || !RESOLUTIONS.has(value)) {
    throw new SyncConflictsInvalidError(
      "resolution must be one of KEEP_SERVER, KEEP_CLIENT, MANUAL_MERGE",
    );
  }
  return value as store.ConflictResolution;
}

function normalizeEntityType(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length < ENTITY_TYPE_MIN ||
    value.length > ENTITY_TYPE_MAX
  ) {
    throw new SyncConflictsInvalidError(
      `entityType must be a string of ${ENTITY_TYPE_MIN}–${ENTITY_TYPE_MAX} chars`,
    );
  }
  return value;
}

function normalizeEntityRef(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new SyncConflictsInvalidError("entityRef must be a JSON object");
  }
  const serialized = JSON.stringify(value);
  if (serialized.length > 4096) {
    throw new SyncConflictsInvalidError(
      "entityRef exceeds the snapshot budget (4096 bytes serialized)",
    );
  }
  return value as Record<string, unknown>;
}

function normalizeNote(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== "string" || value.length === 0 || value.length > NOTE_MAX) {
    throw new SyncConflictsInvalidError(
      `resolutionNote must be absent or a non-empty string of at most ${NOTE_MAX} chars`,
    );
  }
  return value;
}

function normalizeOptionalUuid(field: string, value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== "string" || !UUID_RE.test(value)) {
    throw new SyncConflictsInvalidError(`${field} must be absent or a UUID`);
  }
  return value;
}

export interface ResolveConflictInput {
  readonly deviceId?: unknown;
  readonly inboxCommandId?: unknown;
  readonly entityType: unknown;
  readonly entityRef?: unknown;
  readonly conflictKind: unknown;
  readonly resolution: unknown;
  readonly resolutionNote?: unknown;
}

/** The conflict list read (the existing records + the resolution
 * state). */
export async function listConflicts(
  tenantId: string,
): Promise<readonly store.ConflictRow[]> {
  return store.listConflicts(tenantId);
}

/** The resolutions register read (newest-first). */
export async function listResolutions(
  tenantId: string,
): Promise<readonly store.ResolutionRow[]> {
  return store.listResolutions(tenantId);
}

export async function resolveConflict(
  deps: { readonly audit: AuditService },
  tenantId: string,
  resolvedBy: string,
  input: ResolveConflictInput,
): Promise<store.ResolutionRow> {
  const row = await store.insertResolution({
    tenantId,
    resolvedBy,
    deviceId: normalizeOptionalUuid("deviceId", input.deviceId),
    inboxCommandId: normalizeOptionalUuid("inboxCommandId", input.inboxCommandId),
    entityType: normalizeEntityType(input.entityType),
    entityRef: normalizeEntityRef(input.entityRef ?? {}),
    conflictKind: normalizeConflictKind(input.conflictKind),
    resolution: normalizeResolution(input.resolution),
    resolutionNote: normalizeNote(input.resolutionNote),
  });
  // THE AUDIT EVENT (the 0227 header's own law): every resolution
  // act records its own audit row — the W-216 timeline renders them.
  await deps.audit.record({
    action: "sync.conflict_resolved",
    entityType: "sync_conflict_resolution",
    entityId: row.id,
    actorId: resolvedBy,
    deviceId: row.deviceId ?? undefined,
    after: {
      conflict_kind: row.conflictKind,
      resolution: row.resolution,
      entity_type: row.entityType,
      inbox_command_id: row.inboxCommandId,
    },
  });
  return row;
}

/** Injectable wrapper (the Nest DI shape; the pure functions stay
 * unit-testable — the record-plane precedent). */
@Injectable()
export class SyncConflictsService {
  private readonly deps: { readonly audit: AuditService };

  constructor(@Inject(AuditService) audit: AuditService) {
    this.deps = { audit };
  }

  async list(tenantId: string): Promise<readonly store.ConflictRow[]> {
    return listConflicts(tenantId);
  }

  async listResolutions(tenantId: string): Promise<readonly store.ResolutionRow[]> {
    return listResolutions(tenantId);
  }

  async resolve(
    tenantId: string,
    resolvedBy: string,
    input: ResolveConflictInput,
  ): Promise<store.ResolutionRow> {
    return resolveConflict(this.deps, tenantId, resolvedBy, input);
  }
}
