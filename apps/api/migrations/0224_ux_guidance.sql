-- PHASE-062 (W-209 — T-01, dated 2026-12-13) ·
-- migration 0224 · THE UX GUIDANCE (CR-32 — the guidance-layer foundation;
-- the master plan's D-12 shapes): onboarding_checklist_states (TB-15 —
-- the first-10-minutes checklist: create an item, post an invoice, run a
-- report — the three acts the phase doc names) · changelog_entries (TB-22
-- — the in-app changelog; later exposed as the public feed by PHASE-065)
-- · problem_reports (FD-34 — the report-a-problem register with the
-- screen + context snapshot).
--
--   §1 onboarding_checklist_states: ONE row per user (the plain users
--     FK) — the three act stamps (item_created/invoice_posted/
--     report_run with their completed_at) + the completed_at rollup.
--   §2 changelog_entries: the per-tenant changelog — the version, the
--     bilingual title/body (jsonb — the locale_variants precedent), the
--     published stamp.
--   §3 problem_reports: the report-a-problem register — the screen
--     route, the user agent, the context snapshot (jsonb), the
--     optional screenshot (the file_objects link), the status ladder.
--
--   THE D-01 DISCLOSURE: the chain 223 → 224 · ENTITY_CATALOG 479 →
--   482 (THREE tables this slot) · the permissions drift 459
--   unchanged · ROUTE_PERMISSIONS 1,719 unchanged.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. onboarding_checklist_states (D-12 — the first-10-minutes
--    checklist; one row per user).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "onboarding_checklist_states" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "user_id" uuid NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE,
  "item_created" boolean NOT NULL DEFAULT false,
  "item_completed_at" timestamptz,
  "invoice_posted" boolean NOT NULL DEFAULT false,
  "invoice_completed_at" timestamptz,
  "report_run" boolean NOT NULL DEFAULT false,
  "report_completed_at" timestamptz,
  "completed_at" timestamptz,
  CONSTRAINT pk_onboarding_checklist_states PRIMARY KEY ("id"),
  CONSTRAINT uq_onboarding_checklist_states_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_onboarding_checklist_states_user UNIQUE ("user_id"),
  CONSTRAINT ck_onboarding_item_shape
    CHECK ("item_created" = ("item_completed_at" IS NOT NULL)),
  CONSTRAINT ck_onboarding_invoice_shape
    CHECK ("invoice_posted" = ("invoice_completed_at" IS NOT NULL)),
  CONSTRAINT ck_onboarding_report_shape
    CHECK ("report_run" = ("report_completed_at" IS NOT NULL)),
  CONSTRAINT ck_onboarding_completed_shape
    CHECK ("completed_at" IS NULL OR ("item_created" AND "invoice_posted" AND "report_run"))
);

--> statement-breakpoint
-- The checklist probe: the user's own state in ONE read.
CREATE INDEX IF NOT EXISTS ix_onboarding_checklist_tenant_user
  ON "onboarding_checklist_states" ("tenant_id", "user_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. changelog_entries (D-12 — the in-app changelog register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "changelog_entries" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "entry_version" text NOT NULL,
  "title" jsonb NOT NULL,
  "body" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "published_at" timestamptz,
  "is_published" boolean NOT NULL DEFAULT false,
  "note" text,
  CONSTRAINT pk_changelog_entries PRIMARY KEY ("id"),
  CONSTRAINT uq_changelog_entries_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_changelog_entries_tenant_version UNIQUE ("tenant_id", "entry_version"),
  CONSTRAINT ck_changelog_entries_version_shape
    CHECK ("entry_version" ~ '^[0-9]+\.[0-9]+\.[0-9]+([-.][0-9A-Za-z]+)?$'),
  CONSTRAINT ck_changelog_entries_title_shape
    CHECK (jsonb_typeof("title") = 'object'),
  CONSTRAINT ck_changelog_entries_body_shape
    CHECK (jsonb_typeof("body") = 'object'),
  CONSTRAINT ck_changelog_entries_published_shape
    CHECK (("is_published" AND "published_at" IS NOT NULL) OR (NOT "is_published" AND "published_at" IS NULL))
);

--> statement-breakpoint
-- The changelog page's scan: the tenant's published entries newest-first
-- (the EXPLAIN budget row P6 — the OA-06 budget at the migration spec).
CREATE INDEX IF NOT EXISTS ix_changelog_entries_tenant_published
  ON "changelog_entries" ("tenant_id", "is_published", "published_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. problem_reports (D-12 — the report-a-problem register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "problem_reports" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "user_id" uuid NOT NULL REFERENCES "users" ("id") ON DELETE RESTRICT,
  "screen_route" text NOT NULL,
  "user_agent" text,
  "context" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "description" text NOT NULL,
  "screenshot_file_id" uuid,
  "status" text NOT NULL DEFAULT 'OPEN',
  "resolved_at" timestamptz,
  "resolution_note" text,
  CONSTRAINT pk_problem_reports PRIMARY KEY ("id"),
  CONSTRAINT uq_problem_reports_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_problem_reports_route_shape
    CHECK (length("screen_route") BETWEEN 1 AND 200),
  CONSTRAINT ck_problem_reports_description_shape
    CHECK (length("description") BETWEEN 1 AND 5000),
  CONSTRAINT ck_problem_reports_context_shape
    CHECK (jsonb_typeof("context") = 'object'),
  CONSTRAINT ck_problem_reports_status_values
    CHECK ("status" IN ('OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED')),
  CONSTRAINT ck_problem_reports_resolved_shape
    CHECK ("status" NOT IN ('RESOLVED', 'DISMISSED') OR "resolved_at" IS NOT NULL)
);

--> statement-breakpoint
-- The support console's scan: the tenant's reports newest-first.
CREATE INDEX IF NOT EXISTS ix_problem_reports_tenant_status_created
  ON "problem_reports" ("tenant_id", "status", "created_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the A1–A10 family (the 0200 §2 precedent verbatim).
--> statement-breakpoint
ALTER TABLE "onboarding_checklist_states" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "onboarding_checklist_states" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"onboarding_checklist_states"');
--> statement-breakpoint
ALTER TABLE "changelog_entries" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "changelog_entries" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"changelog_entries"');
--> statement-breakpoint
ALTER TABLE "problem_reports" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "problem_reports" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"problem_reports"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'onboarding_checklist_states',
    'changelog_entries',
    'problem_reports'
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
-- 5. Grants — the standing house discipline: the checklist is the
--    user's own management plane (S/I/U/D); the changelog is the
--    tenant admin's content plane (S/I/U/D); the problem reports are
--    the support workflow's register (S/I/U — the status transitions
--    are UPDATE stamps; the history is retained); read to
--    erp_readonly + erp_definer.
--> statement-breakpoint
REVOKE ALL ON "onboarding_checklist_states", "changelog_entries", "problem_reports" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "onboarding_checklist_states" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "changelog_entries" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "problem_reports" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "onboarding_checklist_states", "changelog_entries", "problem_reports" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "onboarding_checklist_states", "changelog_entries", "problem_reports" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "onboarding_checklist_states" IS 'PHASE-062 (W-209, T-01, D-12): the first-10-minutes onboarding checklist — one row per user: create an item, post an invoice, run a report (TB-15) / قائمة أول عشر دقائق: إنشاء صنف وترحيل فاتورة وتشغيل تقرير';
--> statement-breakpoint
COMMENT ON TABLE "changelog_entries" IS 'PHASE-062 (W-209, T-01, D-12): the in-app changelog — bilingual versioned entries; later exposed as the public feed by PHASE-065 (TB-22) / سجل التغييرات داخل التطبيق: إصدارات ثنائية اللغة';
--> statement-breakpoint
COMMENT ON TABLE "problem_reports" IS 'PHASE-062 (W-209, T-01, D-12): the report-a-problem register — the screen route, the user agent, the context snapshot, the optional screenshot (FD-34) / الإبلاغ عن مشكلة: الشاشة والسياق ولقطة اختيارية';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 224)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
