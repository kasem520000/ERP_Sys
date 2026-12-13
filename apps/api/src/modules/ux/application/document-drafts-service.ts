/**
 * PHASE-062 (W-214 — T-06, D-06): THE DOCUMENT DRAFTS SERVICE — the
 * autosave plane's validation floor (FD-09/PP-34 — local-first
 * (localStorage, the report-workspace precedent) then the server):
 * the surface key's shape (the 0221 CHECK re-expressed at the seam),
 * the entity link (a UUID or the NULL new-draft case), the payload (a
 * jsonb object, size-capped — the autosave budget), the OWN-ROW LAW
 * (the userId comes from the SESSION, never the body).
 *
 * THE NEVER-POST LAW (D-06's own letter): a draft is PERSISTED DATA,
 * never a posted document — the draft plane rides the surface
 * family's own draft/seam substrates; this register only stores the
 * caller's in-progress payload verbatim (the service never interprets
 * it, the same law the saved views carry).
 */
import { Injectable } from "@nestjs/common";

import { DomainError } from "@erp/domain-core";

import * as store from "../infrastructure/document-drafts.store";

export class DocumentDraftInvalidError extends DomainError {
  constructor(message: string) {
    super("DOCUMENT_DRAFT_INVALID", message);
  }
}

const SURFACE_KEY = /^[a-z][a-z0-9_.]{1,63}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/** The autosave budget: 32 KiB serialized (the form payload's honest
 * ceiling — a draft is a form's state, never an attachment store). */
export const DRAFT_PAYLOAD_MAX_BYTES = 32_768;

export type DocumentDraftView = store.DocumentDraftRow;

function normalizeEntityId(value: unknown): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string" || !UUID.test(value)) {
    throw new DocumentDraftInvalidError("entityId must be a UUID or null (the new-draft case)");
  }
  return value;
}

function normalizeSurfaceKey(value: unknown): string {
  if (typeof value !== "string" || !SURFACE_KEY.test(value)) {
    throw new DocumentDraftInvalidError(
      "surfaceKey must be a dotted list surface key (lowercase, 2–64 chars)",
    );
  }
  return value;
}

function normalizePayload(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new DocumentDraftInvalidError("payload must be a jsonb object");
  }
  const serialized = JSON.stringify(value);
  if (serialized.length > DRAFT_PAYLOAD_MAX_BYTES) {
    throw new DocumentDraftInvalidError(
      `payload exceeds the autosave budget (${DRAFT_PAYLOAD_MAX_BYTES} bytes serialized)`,
    );
  }
  return value as Record<string, unknown>;
}

export async function readDraft(input: {
  userId: string;
  surfaceKey: unknown;
  entityId?: unknown;
}): Promise<DocumentDraftView | null> {
  const surfaceKey = normalizeSurfaceKey(input.surfaceKey);
  const entityId = normalizeEntityId(input.entityId);
  const row = await store.findDraft({ userId: input.userId, surfaceKey, entityId });
  return row ?? null;
}

export async function writeDraft(input: {
  userId: string;
  surfaceKey: unknown;
  entityId?: unknown;
  payload: unknown;
}): Promise<DocumentDraftView> {
  const surfaceKey = normalizeSurfaceKey(input.surfaceKey);
  const entityId = normalizeEntityId(input.entityId);
  const payload = normalizePayload(input.payload);
  return store.upsertDraft({ userId: input.userId, surfaceKey, entityId, payload });
}

export async function discardDraft(input: {
  userId: string;
  surfaceKey: unknown;
  entityId?: unknown;
}): Promise<void> {
  const surfaceKey = normalizeSurfaceKey(input.surfaceKey);
  const entityId = normalizeEntityId(input.entityId);
  await store.deleteDraft({ userId: input.userId, surfaceKey, entityId });
}

/** Injectable wrapper (the Nest DI shape; the pure functions above stay
 * unit-testable without the container). */
@Injectable()
export class DocumentDraftsService {
  async read(userId: string, surfaceKey: unknown, entityId?: unknown): Promise<DocumentDraftView | null> {
    return readDraft({ userId, surfaceKey, entityId });
  }

  async write(
    userId: string,
    surfaceKey: unknown,
    entityId: unknown,
    payload: unknown,
  ): Promise<DocumentDraftView> {
    return writeDraft({ userId, surfaceKey, entityId, payload });
  }

  async discard(userId: string, surfaceKey: unknown, entityId?: unknown): Promise<void> {
    return discardDraft({ userId, surfaceKey, entityId });
  }
}
