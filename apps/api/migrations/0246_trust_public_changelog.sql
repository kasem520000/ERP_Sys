-- PHASE-065 (W-278 — T-11, D-18 THE CHANGELOG BIND, dated 2026-12-18) ·
-- migration 0246 · THE PUBLIC CHANGELOG FEED SLOT (the in-flight slot
-- precedent class — 0240/0241/0242/0243/0244: ZERO TABLES, functions
-- only): the 062 changelog_entries register's PUBLISHED-ONLY public
-- read — the platform-operations tenant's own rows exposed through a
-- SECURITY DEFINER projection (the 0198 public_status / 0199
-- public_kb precedent class verbatim).
--
-- THE LAW (D-18): the public feed reuses the 062 changelog_entries
-- table — the PLATFORM tenant's rows ONLY
-- (20000000-0000-4000-8000-000000000001), PUBLISHED state ONLY (a
-- DRAFT or UNPUBLISHED entry NEVER renders — the published-shape
-- 0224 CHECK's own floor), newest-first, the limit clamped IN-FUNCTION
-- (1…100, the 0224 guidance-service read floor mirrored at the
-- database). The base table stays TENANT-SCOPED (RLS monopoly
-- untouched — no policy is widened; the definer projection IS the
-- public lane, the 0188/0198/0199 standing law).
--
-- THE AUTHORING PLANE (the same wave, the API side): the platform
-- console's create/publish/unpublish acts write the platform tenant's
-- own rows through the EXISTING withTenant(PLATFORM_TENANT_ID) lane
-- (the 0224 register's own RLS axis — never a policy widening, never a
-- second register); the acts ride platform.trust.manage (0239-seeded,
-- the zero-drift law — this migration adds NO key).
--
-- THE DISCLOSURE: the chain 245 → 246 · ZERO tables (ENTITY_CATALOG
-- stays 504, the Drizzle mirrors unchanged) · ONE function · the
-- permissions drift 483 UNCHANGED · ROUTE_PERMISSIONS 1,812 → 1,816
-- (the four authoring rows under platform.trust.manage) +
-- PUBLIC_ROUTES 35 → 36 (GET /api/v1/public/changelog — the D-17
-- five's first landing) — the keys-seed-first law held: the key was
-- seeded at 0239.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The public changelog feed (the published-only definer projection
--    over the platform tenant's own 062 register rows).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.public_changelog_feed(p_limit integer)
RETURNS TABLE (
  "id" uuid,
  "entryVersion" text,
  "title" jsonb,
  "body" jsonb,
  "publishedAt" timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT e."id", e."entry_version", e."title", e."body", e."published_at"
  FROM changelog_entries e
  WHERE e."is_published"
    AND e."tenant_id" = '20000000-0000-4000-8000-000000000001'
  ORDER BY e."published_at" DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100)
$$;

--> statement-breakpoint
ALTER FUNCTION erp.public_changelog_feed(integer) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.public_changelog_feed(integer) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.public_changelog_feed(integer) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.public_changelog_feed(integer) IS 'PHASE-065 (0246, W-278 — D-18): the public changelog feed — the published-only SECURITY DEFINER projection over the platform tenant''s own 062 changelog_entries rows (the 0198/0199 public lane precedent: a DRAFT or UNPUBLISHED entry never renders; the base table stays tenant-scoped, RLS untouched; the limit clamped in-function 1..100) / التغذية العامة لسجل التغييرات: إسقاط النشر فقط على صفوف مستأجر العمليات — لا يُعرض مسودة ولا منشورٌ مُلغى أبدًا';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 246)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
