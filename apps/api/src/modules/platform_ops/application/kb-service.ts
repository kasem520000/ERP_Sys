import { Inject, Injectable } from "@nestjs/common";

import { childLogger } from "../../../infra/observability/logger";
import { withPlatformScope } from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import {
  KbArticleNotFoundError,
  KbArticleTransitionInvalidError,
  KbSlugInvalidError,
} from "../domain/support-errors";
import {
  ARTICLE_CREATED_AUDIT_ACTION,
  ARTICLE_TRANSITIONED_AUDIT_ACTION,
  findKbArticle,
  incrementKbHelpful,
  incrementKbViews,
  insertKbArticle,
  kbSlugTaken,
  listKbArticlesBoard,
  publicKbArticleBySlug,
  publicKbArticles,
  transitionKbArticle,
  type KbArticleBoardRow,
} from "../infrastructure/kb.store";

/**
 * PHASE-059 (W-163 — T-11, CR-29/PL-20, D-12, dated 2026-12-10): THE
 * KNOWLEDGE BASE SERVICE — the public bilingual read + the
 * authoring/moderation console over the 0193 register (D-12's letter:
 * «kb_articles bilingual (AR/EN title+body columns), public read at
 * /{locale}/kb, authoring/moderation under platform.kb; published
 * state only renders publicly; content moderation = the review ladder
 * (DRAFT → PUBLISHED | ARCHIVED) + the author audit trail»).
 *
 * THE PUBLIC LANE: the 0199 projections ONLY (PUBLISHED rows — a
 * DRAFT or ARCHIVED article NEVER renders; unknown slugs render the
 * identical empty result — no existence oracle). The counters are
 * the KB's own designed axes (the 0193 comment's law: the view
 * counter + the reader's own helpful vote, incremented through the
 * service, never fabricated) — they ride the service's platform scope,
 * rate-limited at the controller.
 *
 * THE AUTHORING LANE: the board (every state), the create act (a DRAFT
 * — the bilingual pair is NOT NULL at the table, so every article is
 * fully bilingual by construction, the Arabic-first floor), and the
 * review-ladder transitions (PUBLISHED stamps published_at; ARCHIVED
 * stamps archived_at) — every act audited with the author trail.
 */

const log = childLogger({ module: "platform-kb" });

/** The 0193 slug shape (the register's own CHECK floor). */
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

@Injectable()
export class KbService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  // -------------------------------------------------------------------------
  // The public lane (the 0199 projections + the designed counters).
  // -------------------------------------------------------------------------

  /** The published bilingual articles list. */
  async publicArticles(): Promise<unknown> {
    return publicKbArticles();
  }

  /** One published article by slug (the view counter rides the read — the designed axis). */
  async publicArticle(slug: string): Promise<unknown> {
    const article = await publicKbArticleBySlug(slug);
    if (article === undefined) {
      return null;
    }
    // The view counter: the KB's own designed axis (the 0193 comment's
    // law — the reader's read, counted through the service, never
    // fabricated). A counter failure never blocks the read.
    await incrementKbViews(slug).catch(() => undefined);
    return article;
  }

  /** The helpful vote (the reader's own vote — the rate limiter owns the abuse floor). */
  async markHelpful(slug: string): Promise<void> {
    const article = await publicKbArticleBySlug(slug);
    if (article === undefined) {
      return; // the A7 parity: the unknown slug renders the identical no-op
    }
    await incrementKbHelpful(slug);
  }

  // -------------------------------------------------------------------------
  // The authoring lane (the platform.kb console).
  // -------------------------------------------------------------------------

  /** The authoring board: every article, every state. */
  async listArticles(): Promise<readonly KbArticleBoardRow[]> {
    return listKbArticlesBoard();
  }

  /** THE CREATE ACT: one DRAFT (the bilingual pair by construction). */
  async createArticle(
    actorId: string,
    input: {
      slug: string;
      title: string;
      titleAr: string;
      body: string;
      bodyAr: string;
      category: string;
      tags: readonly string[];
    },
  ): Promise<KbArticleBoardRow> {
    if (!SLUG_PATTERN.test(input.slug) || input.slug.length > 120 || (await kbSlugTaken(input.slug))) {
      throw new KbSlugInvalidError(input.slug);
    }
    await insertKbArticle({ ...input, authorId: actorId });
    const rows = await listKbArticlesBoard(200);
    const created = rows.find((row) => row.slug === input.slug);
    if (created === undefined) {
      throw new KbSlugInvalidError(input.slug);
    }
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: ARTICLE_CREATED_AUDIT_ACTION,
        entityType: "kb_article",
        entityId: created.id,
        actorId,
        after: { slug: created.slug, category: created.category },
      }),
    );
    log.info({ slug: created.slug }, "kb article created (draft)");
    return created;
  }

  /** THE REVIEW-LADDER ACT: DRAFT → PUBLISHED | ARCHIVED (the stamps the service writes). */
  async transitionArticle(
    actorId: string,
    articleId: string,
    target: string,
  ): Promise<KbArticleBoardRow> {
    if (target !== "PUBLISHED" && target !== "ARCHIVED") {
      throw new KbArticleTransitionInvalidError(articleId, target);
    }
    const before = await findKbArticle(articleId);
    if (before === undefined) {
      throw new KbArticleNotFoundError(articleId);
    }
    if (before.status === target) {
      throw new KbArticleTransitionInvalidError(articleId, target);
    }
    const nowIso = new Date().toISOString();
    await transitionKbArticle(
      articleId,
      target,
      target === "PUBLISHED" ? nowIso : null,
      target === "ARCHIVED" ? nowIso : null,
    );
    const after = await findKbArticle(articleId);
    if (after === undefined) {
      throw new KbArticleNotFoundError(articleId);
    }
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: ARTICLE_TRANSITIONED_AUDIT_ACTION,
        entityType: "kb_article",
        entityId: articleId,
        actorId,
        before: { status: before.status },
        after: { status: after.status },
      }),
    );
    log.info({ slug: before.slug, from: before.status, to: after.status }, "kb article transitioned");
    return after;
  }
}
