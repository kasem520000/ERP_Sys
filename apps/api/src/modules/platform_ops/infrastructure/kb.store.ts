import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { getDb } from "../../../infra/db/client";
import { withPlatformScope } from "../../../infra/db/tenant-context";

/**
 * PHASE-059 (W-163 — T-11, D-12, dated 2026-12-10) · `kb.store` — THE
 * KNOWLEDGE BASE'S reads + writes over the 0193 trust register
 * (`kb_articles` — the platform-scoped plane, the platform GUC the
 * only RLS axis).
 *
 * THE READ LAW, two lanes:
 * - THE PUBLIC LANE (the pre-session class): the published bilingual
 *   articles ride the 0199 SECURITY DEFINER projections ONLY (the base
 *   connection, NO GUC — PUBLISHED rows only: the review ladder's
 *   public face; a DRAFT or ARCHIVED article NEVER renders).
 * - THE OPERATOR LANE: the authoring console's board reads every
 *   state (the PLATFORM scope).
 *
 * THE WRITE LAW: the authoring/moderation plane rides the PLATFORM
 * scope (D-12's own letter: «authoring/moderation under platform.kb;
 * published state only renders publicly; content moderation = the
 * review ladder (DRAFT → PUBLISHED | ARCHIVED) + the author audit
 * trail»). The counters (view_count + helpful_count) are the KB's
 * own designed axes — the 0193 comment's law: «the reader's own
 * vote, incremented through the service, never fabricated»; they ride
 * the service's platform scope (rate-limited at the controller).
 */

/** The public KB list row (the 0199 projection's own shape). */
export interface PublicKbArticleRow {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly title_ar: string;
  readonly category: string;
  readonly tags: readonly string[];
  readonly helpful_count: number;
  readonly view_count: number;
  readonly published_at: string;
}

/** The public KB article body (the 0199 projection's own shape). */
export interface PublicKbArticleBodyRow extends PublicKbArticleRow {
  readonly body: string;
  readonly body_ar: string;
}

/** The console's article board row. */
export interface KbArticleBoardRow {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly titleAr: string;
  readonly category: string;
  readonly tags: readonly string[];
  readonly status: string;
  readonly authorId: string | null;
  readonly authorName: string | null;
  readonly publishedAt: string | null;
  readonly archivedAt: string | null;
  readonly helpfulCount: number;
  readonly viewCount: number;
  readonly createdAt: string;
}

/** The platform audit actions the authoring plane writes (the evidence family). */
export const ARTICLE_CREATED_AUDIT_ACTION = "platform.kb.article_created";
export const ARTICLE_TRANSITIONED_AUDIT_ACTION = "platform.kb.article_transitioned";

// ---------------------------------------------------------------------------
// The public lane (the 0199 projections — the base connection, NO GUC).
// ---------------------------------------------------------------------------

/** The published bilingual articles list (the review ladder's public face). */
export async function publicKbArticles(): Promise<readonly PublicKbArticleRow[]> {
  const rows = await getDb().execute(sql`SELECT * FROM erp.public_kb_articles()`);
  return rows.rows as unknown as readonly PublicKbArticleRow[];
}

/** One published article by slug (the by-anchor read — no existence oracle). */
export async function publicKbArticleBySlug(slug: string): Promise<PublicKbArticleBodyRow | undefined> {
  const rows = await getDb().execute(sql`SELECT * FROM erp.public_kb_article_by_slug(${slug})`);
  return (rows.rows as unknown as readonly PublicKbArticleBodyRow[])[0];
}

// ---------------------------------------------------------------------------
// The operator lane (the authoring console — the platform scope).
// ---------------------------------------------------------------------------

/** The authoring board: every article, every state, the author fold. */
export async function listKbArticlesBoard(limit = 200): Promise<readonly KbArticleBoardRow[]> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<{
      id: string;
      slug: string;
      title: string;
      title_ar: string;
      category: string;
      tags: string[];
      status: string;
      author_id: string | null;
      author_name: string | null;
      published_at: string | null;
      archived_at: string | null;
      helpful_count: number;
      view_count: number;
      created_at: string;
    }>(sql`
      SELECT a.id, a.slug, a.title, a.title_ar, a.category, a.tags, a.status,
             a.author_id, u.full_name AS author_name,
             a.published_at::text AS published_at,
             a.archived_at::text AS archived_at,
             a.helpful_count, a.view_count, a.created_at::text AS created_at
      FROM kb_articles a
      LEFT JOIN users u ON u.id = a.author_id
      ORDER BY (a.status = 'PUBLISHED') DESC, a.updated_at DESC
      LIMIT ${limit}
    `);
    return rows.rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      titleAr: row.title_ar,
      category: row.category,
      tags: row.tags,
      status: row.status,
      authorId: row.author_id,
      authorName: row.author_name,
      publishedAt: row.published_at,
      archivedAt: row.archived_at,
      helpfulCount: row.helpful_count,
      viewCount: row.view_count,
      createdAt: row.created_at,
    }));
  });
}

/** One article's console row (the act guards' own read). */
export async function findKbArticle(articleId: string): Promise<KbArticleBoardRow | undefined> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<{
      id: string;
      slug: string;
      title: string;
      title_ar: string;
      category: string;
      tags: string[];
      status: string;
      author_id: string | null;
      author_name: string | null;
      published_at: string | null;
      archived_at: string | null;
      helpful_count: number;
      view_count: number;
      created_at: string;
    }>(sql`
      SELECT a.id, a.slug, a.title, a.title_ar, a.category, a.tags, a.status,
             a.author_id, u.full_name AS author_name,
             a.published_at::text AS published_at,
             a.archived_at::text AS archived_at,
             a.helpful_count, a.view_count, a.created_at::text AS created_at
      FROM kb_articles a
      LEFT JOIN users u ON u.id = a.author_id
      WHERE a.id = ${articleId}::uuid
    `);
    const row = rows.rows[0];
    if (row === undefined) {
      return undefined;
    }
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      titleAr: row.title_ar,
      category: row.category,
      tags: row.tags,
      status: row.status,
      authorId: row.author_id,
      authorName: row.author_name,
      publishedAt: row.published_at,
      archivedAt: row.archived_at,
      helpfulCount: row.helpful_count,
      viewCount: row.view_count,
      createdAt: row.created_at,
    };
  });
}

/** The slug's unique pre-check (the typed refusal first). */
export async function kbSlugTaken(slug: string): Promise<boolean> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<{ n: number }>(
      sql`SELECT count(*)::int AS n FROM kb_articles WHERE slug = ${slug}`,
    );
    return (rows.rows[0]?.n ?? 0) > 0;
  });
}

/** The create act: one DRAFT article (the bilingual pair — NOT NULL at the table). */
export async function insertKbArticle(input: {
  slug: string;
  title: string;
  titleAr: string;
  body: string;
  bodyAr: string;
  category: string;
  tags: readonly string[];
  authorId: string;
}): Promise<void> {
  const id = generateUuidV7();
  // THE ARRAY-LITERAL LAW (the W-161 ANY-binding lesson): a bare JS array
  // expands to a row constructor — the tags ride the postgres array
  // literal form {"a","b"} (escaped), never JSON.
  const tagsLiteral = `{${input.tags
    .map((tag) => `"${tag.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`)
    .join(",")}}`;
  await withPlatformScope(async (tx) => {
    await tx.execute(sql`
      INSERT INTO kb_articles
        (id, slug, title, title_ar, body, body_ar, category, tags, author_id)
      VALUES (${id}::uuid, ${input.slug}, ${input.title}, ${input.titleAr},
              ${input.body}, ${input.bodyAr}, ${input.category},
              ${tagsLiteral}::text[], ${input.authorId}::uuid)
    `);
  });
}

/** The review-ladder transition (the service stamps the ladder's own axes). */
export async function transitionKbArticle(
  articleId: string,
  target: string,
  publishedAt: string | null,
  archivedAt: string | null,
): Promise<void> {
  await withPlatformScope(async (tx) => {
    await tx.execute(sql`
      UPDATE kb_articles SET
        status = ${target},
        published_at = coalesce(${publishedAt}::timestamptz, published_at),
        archived_at = coalesce(${archivedAt}::timestamptz, archived_at),
        version = version + 1,
        updated_at = now()
      WHERE id = ${articleId}::uuid
    `);
  });
}

// ---------------------------------------------------------------------------
// The public counters (the KB's own designed axes — the service's scope).
// ---------------------------------------------------------------------------

/** The view counter (the 0193 comment's law: the reader's read, counted). */
export async function incrementKbViews(slug: string): Promise<void> {
  await withPlatformScope(async (tx) => {
    await tx.execute(sql`
      UPDATE kb_articles SET view_count = view_count + 1, updated_at = now()
      WHERE slug = ${slug} AND status = 'PUBLISHED'
    `);
  });
}

/** The helpful vote (the 0193 comment's law: the reader's own vote, never fabricated). */
export async function incrementKbHelpful(slug: string): Promise<void> {
  await withPlatformScope(async (tx) => {
    await tx.execute(sql`
      UPDATE kb_articles SET helpful_count = helpful_count + 1, updated_at = now()
      WHERE slug = ${slug} AND status = 'PUBLISHED'
    `);
  });
}
