-- PHASE-062 (W-209 — T-01, dated 2026-12-13) ·
-- migration 0222 · THE UX RECORDS (CR-32 — the entity-depth foundation;
-- the master plan's D-08 shapes): record_comments (FD-15/FD-16 — the
-- per-record comments with the parsed @mentions that notify through the
-- realtime channel, visibility following the record's permissions) and
-- the file_objects EXTENSION (FD-17 — the honest re-bind: the R-08
-- central-DMS home since v3.2/CR-50 rides the DELIVERED polymorphic
-- file_objects table; the folders and the version chain are ADDITIVE
-- columns, never a parallel DMS table).
--
--   §1 record_comments: the per-record collaboration register —
--     record_type/record_id (the polymorphic record axis — the
--     file_objects owner_type/owner_id precedent), the body (1..5000),
--     the parsed mentions (the @user id array — the notify plane's own
--     input), the soft edit/delete stamps (the audit letter: a comment
--     is never hard-deleted; ux.comments.moderate owns the soft stamp).
--   §2 file_objects EXTENSION: + folder text NULL (the ECM-style folder
--     key — '/'-rooted, no separate folders table — the A-13 reading's
--     honest minimal form) + supersedes uuid NULL (the version chain:
--     a new version supersedes its predecessor, BOTH rows retained —
--     the audit trail intact).
--
--   THE D-01 DISCLOSURE: the chain 221 → 222 · ENTITY_CATALOG 476 →
--   477 (ONE new table + ONE extension this slot) · the permissions
--   drift 459 unchanged · ROUTE_PERMISSIONS 1,719 unchanged.
--
--   The timeline (FD-14) needs ZERO schema change — audit_events is
--   read as-is by the W-216 read surface (the phase doc's own law:
--   "no new audit mechanism, only the missing screen").

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. record_comments (D-08 — the per-record comments + @mentions).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "record_comments" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid NOT NULL REFERENCES "users" ("id") ON DELETE RESTRICT,
  "record_type" text NOT NULL,
  "record_id" uuid NOT NULL,
  "body" text NOT NULL,
  "mentions" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "edited_at" timestamptz,
  "deleted_at" timestamptz,
  CONSTRAINT pk_record_comments PRIMARY KEY ("id"),
  CONSTRAINT uq_record_comments_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_record_comments_type_shape
    CHECK (length("record_type") BETWEEN 2 AND 60),
  CONSTRAINT ck_record_comments_body_shape
    CHECK (length("body") BETWEEN 1 AND 5000),
  CONSTRAINT ck_record_comments_mentions_shape
    CHECK (jsonb_typeof("mentions") = 'array'),
  CONSTRAINT ck_record_comments_edit_shape
    CHECK ("edited_at" IS NULL OR "edited_at" >= "created_at"),
  CONSTRAINT ck_record_comments_soft_delete
    CHECK ("deleted_at" IS NULL OR "edited_at" IS NOT NULL OR "deleted_at" >= "created_at")
);

--> statement-breakpoint
-- The timeline surface's hot path: the record's comment thread in ONE
-- ordered scan (the EXPLAIN budget row P4 — the OA-06 budget at the
-- migration spec).
CREATE INDEX IF NOT EXISTS ix_record_comments_record_created
  ON "record_comments" ("tenant_id", "record_type", "record_id", "created_at");
--> statement-breakpoint
-- The mention probe: the user's unread mentions across records.
CREATE INDEX IF NOT EXISTS ix_record_comments_tenant_mentions
  ON "record_comments" ("tenant_id", "created_by", "created_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. file_objects EXTENSION (D-08 — the folders + the version chain).
--> statement-breakpoint
ALTER TABLE "file_objects" ADD COLUMN IF NOT EXISTS "folder" text;
--> statement-breakpoint
ALTER TABLE "file_objects" ADD COLUMN IF NOT EXISTS "supersedes" uuid;
--> statement-breakpoint
ALTER TABLE "file_objects" DROP CONSTRAINT IF EXISTS ck_file_objects_folder_shape;
--> statement-breakpoint
ALTER TABLE "file_objects" ADD CONSTRAINT ck_file_objects_folder_shape
  CHECK ("folder" IS NULL OR "folder" ~ '^(/[a-z0-9\p{L}._-]{1,60})*/?$');
--> statement-breakpoint
-- The version chain: a supersedes link stays inside the tenant's own
-- files (the self-FK is enforced by the service seam — the polymorphic
-- owner precedent keeps the RLS floor as the isolation boundary).
CREATE INDEX IF NOT EXISTS ix_file_objects_tenant_folder
  ON "file_objects" ("tenant_id", "folder");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_file_objects_tenant_supersedes
  ON "file_objects" ("tenant_id", "supersedes");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the A1–A10 family (the 0200 §2 precedent verbatim).
--> statement-breakpoint
ALTER TABLE "record_comments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "record_comments" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"record_comments"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'record_comments'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS purge_path_delete ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS purge_path_update ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY purge_path_delete ON public.%I FOR DELETE TO erp_migrate '
        || 'USING (tenant_id = erp.current_tenant_id())', t);
    EXECUTE format(
      'CREATE POLICY purge_path_update ON public.%I FOR UPDATE TO erp_migrate '
        || 'USING (tenant_id = erp.current_tenant_id()) WITH CHECK (true)', t);
  END LOOP;
END $$;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. Grants — the standing house discipline: S/I/U to erp_app (the
--    soft delete is an UPDATE stamp, never a DELETE — the audit letter;
--    a comment's history is the register); read to erp_readonly +
--    erp_definer.
--> statement-breakpoint
REVOKE ALL ON "record_comments" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "record_comments" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "record_comments" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "record_comments" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "record_comments" IS 'PHASE-062 (W-209, T-01, D-08): the per-record comments with the parsed @mentions — the collaboration plane over every entity; visibility follows the record''s own permissions at the service seam; soft edit/delete stamps only (FD-15/FD-16) / تعليقات السجلات مع ذكر المستخدمين — تتبع صلاحيات السجل نفسه ولا تُحذف نهائياً';
--> statement-breakpoint
COMMENT ON COLUMN "file_objects"."folder" IS 'PHASE-062 (W-209, D-08): the ECM-style folder key (slash-rooted) — the R-08 central-DMS home rides the delivered file_objects table additively (v3.2/CR-50) — مجلد المرفقات';
--> statement-breakpoint
COMMENT ON COLUMN "file_objects"."supersedes" IS 'PHASE-062 (W-209, D-08): the version chain — a new version supersedes its predecessor, BOTH rows retained (the audit trail intact) — سلسلة الإصدارات';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 222)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
