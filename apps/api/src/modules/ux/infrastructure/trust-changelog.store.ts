import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { getDb } from "../../../infra/db/client";
import { withTenant } from "../../../infra/db/tenant-context";
import { PLATFORM_TENANT_ID } from "../../tenancy/application/lifecycle-service";

/**
 * PHASE-065 (W-278 — T-11, D-18 — dated 2026-12-18) ·
 * `trust-changelog.store` — THE PUBLIC CHANGELOG FEED + THE PLATFORM
 * AUTHORING LANE over the 062 `changelog_entries` register (D-18's own
 * letter: the feed REUSES the 062 table — the platform tenant's own
 * rows — never a second register; the authoring act rides the trust
 * console under platform.trust.manage).
 *
 * THE READ LAW, two lanes:
 * - THE PUBLIC LANE (the pre-session class): the published feed rides
 *   the 0246 SECURITY DEFINER projection ONLY (the base connection, NO
 *   GUC — the PLATFORM tenant's PUBLISHED rows alone: a DRAFT or
 *   UNPUBLISHED entry NEVER renders, and another tenant's entries are
 *   structurally invisible — the projection's own WHERE is the law).
 * - THE OPERATOR LANE: the authoring board reads the platform tenant's
 *   own rows EVERY state through the register's own tenant lane —
 *   withTenant(PLATFORM_TENANT_ID) (the 0224 RLS axis untouched; the
 *   platform tenant's OWN rows, the same lane the in-app 062 read
 *   serves its own tenants with).
 *
 * THE WRITE LAW: the create/publish/unpublish acts write the platform
 * tenant's own rows through the SAME tenant lane (never a policy
 * widening, never a second register, never a definer write — the
 * definer plane is read-only by construction). The unpublish act NULLs
 * published_at (the 0224 ck_changelog_entries_published_shape CHECK's
 * own floor: an unpublished row carries NO published_at).
 */

/** The public feed row (the 0246 projection's own shape). */
export interface PublicChangelogFeedRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
  readonly id: string;
  readonly entryVersion: string;
  readonly title: Record<string, unknown>;
  readonly body: Record<string, unknown>;
  readonly publishedAt: string;
}

/** The authoring board row (every state — the operator's view). */
export interface TrustChangelogBoardRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
  readonly id: string;
  readonly entryVersion: string;
  readonly title: Record<string, unknown>;
  readonly body: Record<string, unknown>;
  readonly isPublished: boolean;
  readonly publishedAt: string | null;
  readonly note: string | null;
  readonly createdAt: string;
}

/** The published feed (the 0246 definer projection — the public lane). */
export async function publicChangelogFeed(
  limit: number,
): Promise<readonly PublicChangelogFeedRow[]> {
  const rows = await getDb().execute<PublicChangelogFeedRow>(
    sql`SELECT * FROM erp.public_changelog_feed(${limit})`,
  );
  return rows.rows;
}

/** The authoring board: the platform tenant's own entries, every
 * state, newest created-first. */
export async function platformChangelogBoard(): Promise<readonly TrustChangelogBoardRow[]> {
  return withTenant(PLATFORM_TENANT_ID, async (tx) => {
    const rows = await tx.execute<TrustChangelogBoardRow>(sql`
      SELECT id, entry_version AS "entryVersion", title, body,
        is_published AS "isPublished", published_at AS "publishedAt",
        note, created_at AS "createdAt"
      FROM changelog_entries
      WHERE tenant_id = ${PLATFORM_TENANT_ID}
      ORDER BY created_at DESC
      LIMIT 200`);
    return rows.rows;
  });
}

/** THE CREATE ACT: one DRAFT row on the platform tenant's own register
 * (the bilingual pair by construction — the 0224 jsonb object floors
 * re-proven at the service seam). */
export async function insertPlatformChangelogEntry(input: {
  entryVersion: string;
  title: Record<string, unknown>;
  body: Record<string, unknown>;
  note: string | null;
  createdBy: string | null;
}): Promise<void> {
  await withTenant(PLATFORM_TENANT_ID, async (tx) => {
    await tx.execute(sql`
      INSERT INTO changelog_entries (id, tenant_id, created_by, entry_version, title, body, note, is_published)
      VALUES (${generateUuidV7()}, ${PLATFORM_TENANT_ID}, ${input.createdBy},
        ${input.entryVersion}, ${JSON.stringify(input.title)}::jsonb,
        ${JSON.stringify(input.body)}::jsonb, ${input.note}, false)`);
  });
}

/** THE TRANSITION ACT: publish (stamps published_at) or unpublish (NULLs
 * it — the 0224 published-shape CHECK's own law). Returns the updated
 * row, or undefined when the id is not the platform tenant's own (the
 * A7 parity: the unknown id is the identical no-op at the caller). */
export async function setPlatformChangelogPublished(
  id: string,
  published: boolean,
): Promise<TrustChangelogBoardRow | undefined> {
  return withTenant(PLATFORM_TENANT_ID, async (tx) => {
    const updated = await tx.execute<TrustChangelogBoardRow>(sql`
      UPDATE changelog_entries
      SET is_published = ${published},
          published_at = CASE WHEN ${published} THEN now() ELSE NULL END,
          updated_at = now()
      WHERE id = ${id} AND tenant_id = ${PLATFORM_TENANT_ID}
      RETURNING id, entry_version AS "entryVersion", title, body,
        is_published AS "isPublished", published_at AS "publishedAt",
        note, created_at AS "createdAt"`);
    return updated.rows[0];
  });
}

/** The board read for ONE row (the post-act re-read; the A7 no-oracle
 * shape at the caller). */
export async function platformChangelogRow(
  id: string,
): Promise<TrustChangelogBoardRow | undefined> {
  return withTenant(PLATFORM_TENANT_ID, async (tx) => {
    const rows = await tx.execute<TrustChangelogBoardRow>(sql`
      SELECT id, entry_version AS "entryVersion", title, body,
        is_published AS "isPublished", published_at AS "publishedAt",
        note, created_at AS "createdAt"
      FROM changelog_entries
      WHERE id = ${id} AND tenant_id = ${PLATFORM_TENANT_ID}`);
    return rows.rows[0];
  });
}
