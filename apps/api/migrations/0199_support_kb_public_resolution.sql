-- PHASE-059 (W-163 — T-11, D-11/D-12, dated 2026-12-10) ·
-- migration 0199 · THE SUPPORT/KB PUBLIC RESOLUTION (the in-flight
-- addition law: a mid-wave need lands as its OWN dated slot, never an
-- edit to a shipped slot — the journal's append-only law; the 0181
-- report-share / 0188 sso-login / 0189 scim-token / 0198 status
-- precedent verbatim).
--
--   §1 THE THREAD ACCESS AXIS (the 0193 register's own in-flight
--     column): support_tickets.requester_token_hash — the requester's
--     THREAD ACCESS TOKEN stored ONLY as its sha256 (the 0170 payment
--     link / 0181 share discipline verbatim: the presented 64-hex
--     token IS the credential — the requester holds no session and no
--     key; the hash is GLOBALLY unique where present (the partial
--     unique index), unguessable by construction; the token is
--     returned ONCE at submission (the show-once law) and never
--     re-displayed). A SPAM-marked ticket renders the IDENTICAL
--     not-found (the moderation floor — the spam axis is never
--     disclosed to the requester, A7 parity).
--   §2 erp.public_support_thread_by_token(p_token_hash): the
--     pre-session thread-header read — SECURITY DEFINER, STABLE,
--     definer-owned: one row by the exact-hash match, the SPAM floor
--     AT the function (the requester's own subject + the ladder
--     stamps; the requester's email is THEIR OWN datum — the thread
--     view returns it to the person who holds the token).
--   §3 erp.public_support_thread_messages(p_token_hash): the
--     thread's append-only message ledger read (REQUESTER + AGENT,
--     chronological; the AGENT's platform-user stamp renders as the
--     display name — never the internal user id).
--   §4 erp.public_kb_articles(): the PUBLISHED bilingual articles
--     list (status = 'PUBLISHED' ONLY — the review ladder's public
--     face; a DRAFT or ARCHIVED article NEVER renders), newest
--     published first.
--   §5 erp.public_kb_article_by_slug(p_slug): one PUBLISHED article
--     by its globally-unique slug — the same floor (unknown/draft/
--     archived render the identical empty result — no existence
--     oracle beyond the caller's own presented anchor).
--
--   THE D-01/D-11/D-12 DISCLOSURE: the chain 198 → 199 · the catalog
--   447 UNCHANGED (a column on an existing 0193 table + functions —
--   NO new table; ENTITY_CATALOG stays 447; the Drizzle mirror gains
--   the column) · the permissions drift 441 unchanged (the consoles
--   ride the 0195-seeded platform.support + platform.kb keys) ·
--   ROUTE_PERMISSIONS 1,589 → 1,597 (the two consoles' eight
--   session-plane rows land WITH this service wave in the same
--   increment) · PUBLIC_ROUTES 23 → 30 (the SEVEN public rows: the
--   challenge, the ticket submission, the thread read, the requester
--   reply, the KB list, the KB article, the helpful vote — the
--   registry-declared surface, never an implicit exemption; every
--   public row rate-limited per the public-plans precedent).
--
--   Ops surfaces only — NO journal contact, NO ledger (the ID_LEDGER's
--   059 row carries NONE — لا كتابة خارجها).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The thread access axis (the requester's token — hash-only at rest).
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD COLUMN "requester_token_hash" text;

--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS uq_support_tickets_requester_token
  ON "support_tickets" ("requester_token_hash")
  WHERE "requester_token_hash" IS NOT NULL;

--> statement-breakpoint
COMMENT ON COLUMN "support_tickets"."requester_token_hash" IS 'PHASE-059 (W-163, T-11): the requester''s thread-access token stored ONLY as its sha256 (the 0170/0181 discipline — the presented 64-hex token IS the credential; returned ONCE at submission; a SPAM-marked ticket renders the identical not-found — the moderation floor) / رمز وصول صاحب التذكرة — يُخزَّن كتجزئة SHA-256 فقط ولا يُعرض مرة ثانية أبدًا';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The thread-header resolution (the pre-session read — the SPAM floor
--    AT the function; one row by the exact-hash match).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.public_support_thread_by_token(p_token_hash text)
RETURNS TABLE (
  "id" uuid,
  "ticket_no" text,
  "requester_email" text,
  "requester_name" text,
  "category" text,
  "priority" text,
  "status" text,
  "subject" text,
  "locale" text,
  "created_at" timestamptz,
  "resolved_at" timestamptz,
  "closed_at" timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT t."id", t."ticket_no", t."requester_email", t."requester_name",
         t."category", t."priority", t."status", t."subject", t."locale",
         t."created_at", t."resolved_at", t."closed_at"
  FROM support_tickets t
  WHERE t."requester_token_hash" = p_token_hash
    AND t."status" <> 'SPAM'
$$;

--> statement-breakpoint
ALTER FUNCTION erp.public_support_thread_by_token(text) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.public_support_thread_by_token(text) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.public_support_thread_by_token(text) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.public_support_thread_by_token(text) IS 'PHASE-059 (W-163, T-11): the requester thread-header resolution — the pre-session SECURITY DEFINER projection (the exact token-hash match; the SPAM moderation floor AT the function — a spam-marked ticket renders the identical not-found, A7 parity) / حل رأس تذكرة الدعم قبل الجلسة: مطابقة تجزئة الرمز بالضبط وقيد مكافحة الرسائل المزعجة داخل الدالة';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The thread messages (the append-only ledger's chronological read).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.public_support_thread_messages(p_token_hash text)
RETURNS TABLE (
  "id" uuid,
  "sender" text,
  "sender_display" text,
  "body" text,
  "created_at" timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT m."id", m."sender",
         coalesce(u."full_name", '') AS sender_display,
         m."body", m."created_at"
  FROM support_ticket_messages m
  JOIN support_tickets t ON t."id" = m."ticket_id"
  LEFT JOIN users u ON u."id" = m."platform_user_id"
  WHERE t."requester_token_hash" = p_token_hash
    AND t."status" <> 'SPAM'
  ORDER BY m."created_at", m."id"
$$;

--> statement-breakpoint
ALTER FUNCTION erp.public_support_thread_messages(text) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.public_support_thread_messages(text) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.public_support_thread_messages(text) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.public_support_thread_messages(text) IS 'PHASE-059 (W-163, T-11): the requester thread messages — the append-only ledger''s chronological pre-session read (REQUESTER + AGENT; the agent renders as the display name, never the internal id) / قراءة رسائل تذكرة الدعم قبل الجلسة — بترتيب زمني، والوكيل يُعرض باسمه لا بمعرّفه الداخلي';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3b. THE DEFINER'S OWN JOIN GRANT (the 0193 grants gave erp_definer the
--     trust tables only; the messages projection joins users for the
--     AGENT's DISPLAY NAME — never the internal id. The column-level
--     grant is the least-privilege seam: id + full_name, nothing else).
--> statement-breakpoint
GRANT SELECT (id, full_name) ON "users" TO erp_definer;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. The published KB articles list (the review ladder's public face).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.public_kb_articles()
RETURNS TABLE (
  "id" uuid,
  "slug" text,
  "title" text,
  "title_ar" text,
  "category" text,
  "tags" text[],
  "helpful_count" integer,
  "view_count" integer,
  "published_at" timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT a."id", a."slug", a."title", a."title_ar", a."category", a."tags",
         a."helpful_count", a."view_count", a."published_at"
  FROM kb_articles a
  WHERE a."status" = 'PUBLISHED'
  ORDER BY a."published_at" DESC, a."slug"
$$;

--> statement-breakpoint
ALTER FUNCTION erp.public_kb_articles() OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.public_kb_articles() FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.public_kb_articles() TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.public_kb_articles() IS 'PHASE-059 (W-163, T-11): the public bilingual KB list — the pre-session SECURITY DEFINER projection (PUBLISHED only — a DRAFT or ARCHIVED article NEVER renders; the bilingual pair is guaranteed by the 0193 NOT NULL floor) / قائمة المقالات العامة ثنائية اللغة — المنشور فقط، والمسودة والمؤرشفة لا تظهران أبدًا';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. One published article by slug (the same floor — no existence oracle).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.public_kb_article_by_slug(p_slug text)
RETURNS TABLE (
  "id" uuid,
  "slug" text,
  "title" text,
  "title_ar" text,
  "body" text,
  "body_ar" text,
  "category" text,
  "tags" text[],
  "helpful_count" integer,
  "view_count" integer,
  "published_at" timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT a."id", a."slug", a."title", a."title_ar", a."body", a."body_ar",
         a."category", a."tags", a."helpful_count", a."view_count",
         a."published_at"
  FROM kb_articles a
  WHERE a."slug" = p_slug AND a."status" = 'PUBLISHED'
$$;

--> statement-breakpoint
ALTER FUNCTION erp.public_kb_article_by_slug(text) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.public_kb_article_by_slug(text) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.public_kb_article_by_slug(text) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.public_kb_article_by_slug(text) IS 'PHASE-059 (W-163, T-11): the public KB article resolution — the pre-session SECURITY DEFINER projection (PUBLISHED only by the exact slug; unknown/draft/archived render the identical empty result — no existence oracle) / مقالة المعرفة العامة: المنشور فقط وبتطابق المعرّف الفريد';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 199)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
