import { DomainError } from "@erp/domain-core";

/**
 * PHASE-059 (W-163 — T-11, CR-29/PL-20, D-11/D-12, dated 2026-12-10):
 * THE SUPPORT PORTAL + KB CONSOLES' TYPED ERROR FAMILY (the
 * jobs-console/status-console pattern verbatim) — the honest refusals
 * the support/KB read + act surfaces return: the challenge/honeypot
 * floors (the anti-bot arms, typed FIRST — never a DB row for a
 * refused bot), the A7 not-found class (the thread token, the ticket,
 * the article — unknown/malformed/spam render the IDENTICAL refusal,
 * never an existence disclosure), and the ladder guards (the ticket
 * status ladder with its shape floors, the KB review ladder with the
 * bilingual-pair floor).
 */

/** The challenge refusal: a stale or malformed presented token (the first anti-bot arm). */
export class SupportChallengeRefusedError extends DomainError {
  constructor(reason: "malformed" | "stale") {
    super(
      "support/challenge-refused",
      reason === "stale"
        ? "the challenge token is stale — reload the page and try again"
        : "the challenge token is malformed",
      { reason },
    );
  }
}

/** The honeypot refusal: a bot filled the hidden field (the second arm — never a DB row). */
export class SupportHoneypotTrippedError extends DomainError {
  constructor() {
    super("support/honeypot-tripped", "the submission was refused");
  }
}

/** The thread token's A7 not-found (unknown/malformed/spam render identically). */
export class SupportThreadNotFoundError extends DomainError {
  constructor() {
    super("support/thread-not-found", "no support thread for this token");
  }
}

/** The console's ticket not-found (A7 parity — the register's own row). */
export class SupportTicketNotFoundError extends DomainError {
  constructor(ticketId: string) {
    super("support/ticket-not-found", `no support ticket ${ticketId}`);
  }
}

/** The ticket ladder guard: the 0193 vocabulary + the shape floors, typed 409s. */
export class SupportTicketTransitionInvalidError extends DomainError {
  constructor(ticketId: string, target: string) {
    super(
      "support/ticket-transition-invalid",
      `ticket ${ticketId} cannot move to status "${target}" (the 0193 ladder: NEW → OPEN → IN_PROGRESS → RESOLVED | CLOSED | SPAM; RESOLVED ⇒ resolved_at, CLOSED ⇒ resolved_at + closed_at — the shape floors the service stamps)`,
      { ticketId, target },
    );
  }
}

/** The KB article's A7 not-found (the console's own row). */
export class KbArticleNotFoundError extends DomainError {
  constructor(articleId: string) {
    super("kb/article-not-found", `no kb article ${articleId}`);
  }
}

/** The KB review ladder guard: DRAFT → PUBLISHED | ARCHIVED (the 0193 floor). */
export class KbArticleTransitionInvalidError extends DomainError {
  constructor(articleId: string, target: string) {
    super(
      "kb/article-transition-invalid",
      `article ${articleId} cannot move to status "${target}" (the 0193 review ladder: DRAFT → PUBLISHED | ARCHIVED; PUBLISHED requires the published_at stamp — the service stamps it; the bilingual pair is NOT NULL at the table)`,
      { articleId, target },
    );
  }
}

/** The KB slug guard: the shape + uniqueness, typed before the register's CHECK. */
export class KbSlugInvalidError extends DomainError {
  constructor(slug: string) {
    super(
      "kb/slug-invalid",
      `slug "${slug}" is malformed or already taken (lowercase kebab-case, 2–120 chars; globally unique)`,
      { slug },
    );
  }
}
