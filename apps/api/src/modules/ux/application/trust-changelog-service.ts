import { Inject, Injectable } from "@nestjs/common";

import { DomainError } from "@erp/domain-core";

import { childLogger } from "../../../infra/observability/logger";
import { withPlatformScope } from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import {
  insertPlatformChangelogEntry,
  platformChangelogBoard,
  platformChangelogRow,
  publicChangelogFeed,
  setPlatformChangelogPublished,
  type PublicChangelogFeedRow,
  type TrustChangelogBoardRow,
} from "../infrastructure/trust-changelog.store";

/**
 * PHASE-065 (W-278 — T-11, D-18 — dated 2026-12-18) · THE TRUST
 * CHANGELOG SERVICE — the 062 guidance plane's deferred authoring +
 * the public feed over the changelog_entries register (the 062
 * guidance-service's own note: «the authoring plane rides PHASE-065's
 * public-feed binding» — this wave):
 *
 * - THE PUBLIC FEED: the 0246 definer projection ONLY (the platform
 *   tenant's PUBLISHED rows — a DRAFT or UNPUBLISHED entry NEVER
 *   renders; another tenant's rows are structurally invisible). The
 *   limit floor mirrors the 062 read law (1…100, the default 50).
 * - THE AUTHORING ACTS (platform.trust.manage — the trust console):
 *   the board (every state), the CREATE act (one DRAFT — the
 *   TRIM-AWARE bilingual pair: BOTH locales required, a blank is not
 *   a body — the W-276 lesson as a standing floor; the entry_version
 *   shape the 0224 CHECK's own regex), and the publish/unpublish
 *   transitions (publish stamps published_at; unpublish NULLs it —
 *   the 0224 published-shape CHECK's own law). Every act audited on
 *   the platform ledger (platform.trust.changelog.* — the kb
 *   authoring precedent's own trail shape).
 *
 * THE BILINGUAL LAW: title + body are authored as the {ar, en} pair —
 * both sides non-blank after trim (a whitespace-only member is a
 * refusal, never a body), title ≤ 200, body ≤ 5,000 (the campaign
 * authoring floors' own class).
 */

const log = childLogger({ module: "trust-changelog" });

/** The 0224 ck_changelog_entries_version_shape regex — the register's
 * own floor, re-proven at the seam (belt + braces). */
const ENTRY_VERSION_PATTERN = /^[0-9]+\.[0-9]+\.[0-9]+([-.][0-9A-Za-z]+)?$/;

const TITLE_MAX = 200;
const BODY_MAX = 5_000;
const NOTE_MAX = 500;
const FEED_LIMIT_MAX = 100;

export class TrustChangelogInvalidError extends DomainError {
  constructor(message: string) {
    super("trust/changelog-invalid", message);
  }
}

/** The unique-per-tenant law's typed refusal (the 0224 uq re-proven). */
export class TrustChangelogVersionTakenError extends DomainError {
  constructor(entryVersion: string) {
    super("trust/changelog-version-taken", `entry version already exists: ${entryVersion}`);
  }
}

export class TrustChangelogNotFoundError extends DomainError {
  constructor() {
    super("trust/changelog-not-found", "no changelog entry for this id");
  }
}

function normalizeEntryVersion(value: unknown): string {
  if (typeof value !== "string") {
    throw new TrustChangelogInvalidError("entryVersion must be a string");
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 40 || !ENTRY_VERSION_PATTERN.test(trimmed)) {
    throw new TrustChangelogInvalidError(
      "entryVersion must match 0.0.0 with an optional -suffix (the 0224 shape)",
    );
  }
  return trimmed;
}

/** The TRIM-AWARE bilingual pair (the W-276 floor): BOTH locales
 * required; a whitespace-only member is a refusal, never a body. */
function normalizeBilingualPair(
  value: unknown,
  field: "title" | "body",
  maxLength: number,
): Record<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TrustChangelogInvalidError(`${field} must be the bilingual {ar, en} pair`);
  }
  const record = value as Record<string, unknown>;
  const pair: Record<string, string> = {};
  for (const locale of ["ar", "en"] as const) {
    const member = record[locale];
    if (typeof member !== "string" || member.trim().length === 0) {
      throw new TrustChangelogInvalidError(
        `${field}.${locale} is required (a blank is not a ${field})`,
      );
    }
    if (member.length > maxLength) {
      throw new TrustChangelogInvalidError(
        `${field}.${locale} must be at most ${maxLength} chars`,
      );
    }
    pair[locale] = member;
  }
  return pair;
}

function normalizeNote(value: unknown): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string" || value.length > NOTE_MAX) {
    throw new TrustChangelogInvalidError(`note must be absent or at most ${NOTE_MAX} chars`);
  }
  return value;
}

export function normalizeFeedLimit(value: unknown): number {
  const raw = value === undefined || value === null || value === "" ? "50" : value;
  if (typeof raw === "number") {
    if (!Number.isInteger(raw) || raw < 1 || raw > FEED_LIMIT_MAX) {
      throw new TrustChangelogInvalidError(`limit must be 1–${FEED_LIMIT_MAX}`);
    }
    return raw;
  }
  if (typeof raw !== "string" || !/^[0-9]{1,3}$/.test(raw)) {
    throw new TrustChangelogInvalidError(`limit must be 1–${FEED_LIMIT_MAX}`);
  }
  const parsed = Number.parseInt(raw, 10);
  if (parsed < 1 || parsed > FEED_LIMIT_MAX) {
    throw new TrustChangelogInvalidError(`limit must be 1–${FEED_LIMIT_MAX}`);
  }
  return parsed;
}

/** The create-act input floor (the controller seam re-uses this). */
export function normalizeCreateInput(input: {
  entryVersion: unknown;
  title: unknown;
  body: unknown;
  note?: unknown;
}): {
  entryVersion: string;
  title: Record<string, string>;
  body: Record<string, string>;
  note: string | null;
} {
  return {
    entryVersion: normalizeEntryVersion(input.entryVersion),
    title: normalizeBilingualPair(input.title, "title", TITLE_MAX),
    body: normalizeBilingualPair(input.body, "body", BODY_MAX),
    note: normalizeNote(input.note),
  };
}

const CHANGELOG_CREATED_AUDIT_ACTION = "platform.trust.changelog.created";
const CHANGELOG_PUBLISHED_AUDIT_ACTION = "platform.trust.changelog.published";
const CHANGELOG_UNPUBLISHED_AUDIT_ACTION = "platform.trust.changelog.unpublished";

@Injectable()
export class TrustChangelogService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /** The published feed (the 0246 definer projection — the public lane). */
  async feed(limit: unknown): Promise<readonly PublicChangelogFeedRow[]> {
    return publicChangelogFeed(normalizeFeedLimit(limit));
  }

  /** The authoring board: the platform tenant's entries, every state. */
  async board(): Promise<readonly TrustChangelogBoardRow[]> {
    return platformChangelogBoard();
  }

  /** THE CREATE ACT: one DRAFT entry (the bilingual pair by
   * construction), the unique-per-tenant law enforced at the seam. */
  async create(
    actorId: string | null,
    input: { entryVersion: unknown; title: unknown; body: unknown; note?: unknown },
  ): Promise<TrustChangelogBoardRow> {
    const normalized = normalizeCreateInput(input);
    try {
      await insertPlatformChangelogEntry({ ...normalized, createdBy: actorId });
    } catch (error) {
      // The 0224 uq_changelog_entries_tenant_version re-proven at the
      // seam: the duplicate version is the typed refusal, never a raw
      // driver error crossing the boundary. THE DRIZZLE-WRAP CLASS (the
      // W-276 catch's own lesson re-applied): the pg constraint text
      // rides error.cause when drizzle wraps the failed query — both
      // planes are checked, the cause chain walked honestly.
      const text = `${error instanceof Error ? error.message : ""} ${
        error instanceof Error && error.cause instanceof Error ? error.cause.message : ""
      }`;
      if (text.includes("uq_changelog_entries_tenant_version")) {
        throw new TrustChangelogVersionTakenError(normalized.entryVersion);
      }
      throw error;
    }
    const rows = await platformChangelogBoard();
    const created = rows.find((row) => row.entryVersion === normalized.entryVersion);
    if (created === undefined) {
      throw new TrustChangelogVersionTakenError(normalized.entryVersion);
    }
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: CHANGELOG_CREATED_AUDIT_ACTION,
        entityType: "changelog_entry",
        entityId: created.id,
        actorId: actorId ?? undefined,
        after: { entryVersion: created.entryVersion, isPublished: false },
      }),
    );
    log.info({ entryVersion: created.entryVersion }, "changelog entry created (draft)");
    return created;
  }

  /** THE TRANSITION ACT: publish stamps published_at; unpublish NULLs it
   * (the 0224 published-shape CHECK's own law). */
  async setPublished(
    actorId: string | null,
    id: unknown,
    published: boolean,
  ): Promise<TrustChangelogBoardRow> {
    if (typeof id !== "string" || id.length === 0) {
      throw new TrustChangelogInvalidError("id must be a non-empty string");
    }
    const row = await setPlatformChangelogPublished(id, published);
    if (row === undefined) {
      throw new TrustChangelogNotFoundError();
    }
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: published ? CHANGELOG_PUBLISHED_AUDIT_ACTION : CHANGELOG_UNPUBLISHED_AUDIT_ACTION,
        entityType: "changelog_entry",
        entityId: row.id,
        actorId: actorId ?? undefined,
        before: { isPublished: !published },
        after: { isPublished: published },
      }),
    );
    log.info({ id: row.id, published }, "changelog entry transitioned");
    return row;
  }

  /** The board read for one row (the re-read seam; the A7 parity at the
   * caller renders the identical refusal for the unknown id). */
  async row(id: string): Promise<TrustChangelogBoardRow | undefined> {
    return platformChangelogRow(id);
  }
}
