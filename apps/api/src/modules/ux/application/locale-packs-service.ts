/**
 * PHASE-062 (W-222 — T-14, D-13): THE LOCALE PACKS SERVICE — the
 * pluggable additional-locale framework's validation floor (H-23):
 *
 * - THE DATA LAW: a pack is installable DATA — a flat key→string
 *   map uploaded as ONE row (install = the upsert on the
 *   (tenant, code) natural key). AR/EN stay canonical (the parity
 *   rule remains AR/EN-only — the boundary the phase doc §4
 *   mandates and the catalogs' header documents); the pack's
 *   messages are DATA, never dictionary keys.
 * - THE VALIDATION FLOOR: the 0225 CHECK shapes re-expressed at
 *   the seam — the BCP-47-ish code shape
 *   (^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$), the direction (ltr|rtl),
 *   the bilingual name object, the flat messages map (string
 *   values ONLY — a nested object or a non-string value is
 *   refused), the pack_version floor (>= 1) — plus the honest
 *   payload ceilings (the keys count, the value length, the
 *   serialized size) the render probe's payload needs.
 * - THE RENDER LADDER (the web seam's own law, disclosed here):
 *   pack → en → the key itself, never a crash; unknown keys in a
 *   pack are INERT data (the render layers only the keys the
 *   dictionary seam knows — the service never rejects them: the
 *   packs are data, and tomorrow's dictionary may know them).
 * - THE EXAMPLES (D-13): the Urdu (rtl) + French (ltr) substrate
 *   examples ship as the installable catalog — the examples read
 *   serves them; install = the same POST seam any caller-supplied
 *   pack rides (the seeds law: seeds never carry tenant data —
 *   the 0225 tenant_id axis makes a global seed row impossible).
 */
import { Injectable } from "@nestjs/common";

import { DomainError } from "@erp/domain-core";

import { LOCALE_PACK_EXAMPLES, type LocalePackExample } from "../domain/locale-pack-examples";
import * as store from "../infrastructure/locale-packs.store";

export class LocalePacksInvalidError extends DomainError {
  constructor(message: string) {
    super("LOCALE_PACK_INVALID", message);
  }
}

export class LocalePacksNotFoundError extends DomainError {
  constructor(message: string) {
    super("ux/locale-pack-not-found", message);
  }
}

/** The pack code's shape — the 0225 CHECK re-expressed (the BCP-47
 * core: a 2–3 letter primary subtag, optional dash-subtags). */
export const LOCALE_PACK_CODE_PATTERN = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
/** The AR/EN canonical codes are NEVER installable packs — the
 * parity rule's own boundary (ar/en ARE the dictionaries; a pack
 * named ar/en would be a silent overlay on the canonical plane). */
export const CANONICAL_LOCALES: ReadonlySet<string> = new Set(["ar", "en"]);
/** The messages payload's honest ceilings (the render probe's
 * payload needs): at most 2,000 keys, each value at most 2,000
 * chars, the serialized map at most 512 KiB. */
export const MESSAGES_MAX_KEYS = 2_000;
export const MESSAGE_VALUE_MAX_LENGTH = 2_000;
export const MESSAGES_MAX_SERIALIZED_BYTES = 524_288;
/** The bilingual name object: at most 8 locale-tag entries, each a
 * non-empty string of at most 200 chars (the bilingual ar/en
 * shape the examples carry; a tenant may name a pack in any
 * tag they read). */
export const NAME_MAX_ENTRIES = 8;
export const NAME_VALUE_MAX_LENGTH = 200;
/** The note's cap. */
export const NOTE_MAX_LENGTH = 500;

function normalizeCode(value: unknown): string {
  if (typeof value !== "string" || !LOCALE_PACK_CODE_PATTERN.test(value)) {
    throw new LocalePacksInvalidError(
      "code must be a BCP-47-style locale tag (e.g. ur, fr, zh-Hans) of 2–3 letters with optional dash subtags",
    );
  }
  if (CANONICAL_LOCALES.has(value)) {
    throw new LocalePacksInvalidError(
      "code must not be ar or en — the canonical dictionaries stay the only ar/en plane (the AR/EN parity boundary)",
    );
  }
  return value;
}

function normalizeDirection(value: unknown): "ltr" | "rtl" {
  if (value !== "ltr" && value !== "rtl") {
    throw new LocalePacksInvalidError("direction must be one of ltr, rtl");
  }
  return value;
}

function normalizeName(value: unknown): Record<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new LocalePacksInvalidError("name must be a JSON object (the bilingual label map)");
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) {
    throw new LocalePacksInvalidError("name must carry at least one locale-tag entry (e.g. ar + en)");
  }
  if (entries.length > NAME_MAX_ENTRIES) {
    throw new LocalePacksInvalidError(`name must carry at most ${NAME_MAX_ENTRIES} locale-tag entries`);
  }
  const out: Record<string, string> = {};
  for (const [tag, label] of entries) {
    if (typeof label !== "string" || label.length === 0 || label.length > NAME_VALUE_MAX_LENGTH) {
      throw new LocalePacksInvalidError(
        `name.${tag} must be a non-empty string of at most ${NAME_VALUE_MAX_LENGTH} chars`,
      );
    }
    out[tag] = label;
  }
  return out;
}

/** THE FLAT MAP LAW: every value a non-empty string — a nested
 * object, an array, a number, or a boolean is refused (the render
 * ladder layers STRINGS over the base; a non-string value has no
 * render meaning — the 0224 CHECK shapes' own reading). */
function normalizeMessages(value: unknown): Record<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new LocalePacksInvalidError("messages must be a JSON object (the flat key→string map)");
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) {
    throw new LocalePacksInvalidError("messages must carry at least one entry — an empty pack installs nothing");
  }
  if (entries.length > MESSAGES_MAX_KEYS) {
    throw new LocalePacksInvalidError(
      `messages must carry at most ${MESSAGES_MAX_KEYS} keys (the render payload's ceiling)`,
    );
  }
  const out: Record<string, string> = {};
  for (const [key, message] of entries) {
    if (key.length === 0 || key.length > 300) {
      throw new LocalePacksInvalidError("each messages key must be a non-empty string of at most 300 chars");
    }
    if (typeof message !== "string" || message.length === 0 || message.length > MESSAGE_VALUE_MAX_LENGTH) {
      throw new LocalePacksInvalidError(
        `messages."${key}" must be a non-empty string of at most ${MESSAGE_VALUE_MAX_LENGTH} chars`,
      );
    }
    out[key] = message;
  }
  const serialized = JSON.stringify(out);
  if (serialized.length > MESSAGES_MAX_SERIALIZED_BYTES) {
    throw new LocalePacksInvalidError(
      `messages exceeds the serialized ceiling (${MESSAGES_MAX_SERIALIZED_BYTES} bytes)`,
    );
  }
  return out;
}

function normalizePackVersion(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw new LocalePacksInvalidError("packVersion must be an integer >= 1");
  }
  return value;
}

function normalizeNote(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== "string" || value.length > NOTE_MAX_LENGTH) {
    throw new LocalePacksInvalidError(`note must be absent or a string of at most ${NOTE_MAX_LENGTH} chars`);
  }
  return value;
}

export interface InstallLocalePackInput {
  readonly code?: unknown;
  readonly name?: unknown;
  readonly direction?: unknown;
  readonly messages?: unknown;
  readonly packVersion?: unknown;
  readonly note?: unknown;
}

/** The install-from-data act — the upsert on the (tenant, code)
 * natural key (a re-install of the same code UPDATES the payload
 * in place and re-enables the pack — D-13's install letter). */
export async function installPack(
  tenantId: string,
  installedBy: string | null,
  input: InstallLocalePackInput,
): Promise<store.LocalePackRow> {
  return store.upsertForTenant({
    tenantId,
    installedBy,
    code: normalizeCode(input.code),
    name: normalizeName(input.name),
    direction: normalizeDirection(input.direction),
    messages: normalizeMessages(input.messages),
    packVersion: normalizePackVersion(input.packVersion),
    note: normalizeNote(input.note),
  });
}

/** The metadata update — the enable/disable act + the note (the
 * DATA updates ride the install upsert on the same code). */
export async function updatePack(
  tenantId: string,
  id: unknown,
  input: { readonly isEnabled?: unknown; readonly note?: unknown },
): Promise<store.LocalePackRow> {
  if (typeof id !== "string" || id.length === 0) {
    throw new LocalePacksInvalidError("the locale pack id must be a string");
  }
  if (input.isEnabled !== undefined && typeof input.isEnabled !== "boolean") {
    throw new LocalePacksInvalidError("isEnabled must be a boolean");
  }
  const noteProvided = input.note !== undefined;
  const row = await store.updateForTenant(tenantId, id, {
    isEnabled: input.isEnabled,
    noteProvided,
    note: noteProvided ? normalizeNote(input.note) : undefined,
  });
  if (row === null) {
    throw new LocalePacksNotFoundError("the locale pack was not found");
  }
  return row;
}

/** The uninstall — a DELETE of installable data (never history). */
export async function uninstallPack(tenantId: string, id: unknown): Promise<store.LocalePackRow> {
  if (typeof id !== "string" || id.length === 0) {
    throw new LocalePacksInvalidError("the locale pack id must be a string");
  }
  const row = await store.deleteForTenant(tenantId, id);
  if (row === null) {
    throw new LocalePacksNotFoundError("the locale pack was not found");
  }
  return row;
}

/** The management list — the tenant's installed register. */
export async function listPacks(tenantId: string): Promise<readonly store.LocalePackRow[]> {
  return store.listForTenant(tenantId);
}

/** The render probe — the tenant's ENABLED packs (the web seam's
 * one scan; the messages jsonb rides the row the render ladder
 * layers over the EN base). */
export async function listEnabledPacks(tenantId: string): Promise<readonly store.LocalePackRow[]> {
  return store.listEnabledForTenant(tenantId);
}

/** The examples catalog — the Urdu (rtl) + French (ltr) substrate
 * examples (installable data, served for the one-click install;
 * the seeds law's honest delivery). */
export function listExamples(): readonly LocalePackExample[] {
  return LOCALE_PACK_EXAMPLES;
}

/** Injectable wrapper (the Nest DI shape; the pure functions stay
 * unit-testable without the container). */
@Injectable()
export class LocalePacksService {
  async list(tenantId: string): Promise<readonly store.LocalePackRow[]> {
    return listPacks(tenantId);
  }

  async listEnabled(tenantId: string): Promise<readonly store.LocalePackRow[]> {
    return listEnabledPacks(tenantId);
  }

  async listExamples(): Promise<readonly LocalePackExample[]> {
    return listExamples();
  }

  async install(
    tenantId: string,
    installedBy: string | null,
    input: InstallLocalePackInput,
  ): Promise<store.LocalePackRow> {
    return installPack(tenantId, installedBy, input);
  }

  async update(
    tenantId: string,
    id: unknown,
    input: { readonly isEnabled?: unknown; readonly note?: unknown },
  ): Promise<store.LocalePackRow> {
    return updatePack(tenantId, id, input);
  }

  async uninstall(tenantId: string, id: unknown): Promise<store.LocalePackRow> {
    return uninstallPack(tenantId, id);
  }
}
