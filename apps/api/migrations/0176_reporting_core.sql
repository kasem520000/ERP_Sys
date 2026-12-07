-- PHASE-057 (W-117 — T-02, dated 2026-12-07) ·
-- migration 0176 · THE REPORTING-CORE TABLES (CR-27 — the BI & Analytics
-- foundation's first slot; the master plan's D-04/D-05/D-09…D-13 shapes):
-- the report builder's own four registers — the definitions (the saved
-- builder reports — dataset ref + structured picks + chart type + parameter
-- defaults; NEVER raw SQL — the picks are validated against the DATASETS
-- code registry at every seam, the W-116 assembly law), the saved views
-- (per-user named filter sets on list surfaces and builder reports, private
-- by default, explicitly shareable), the share links (the scoped, expiring,
-- read-only tokens — the token stored as its SHA-256, plaintext shown once,
-- the 055/056 sealed-token discipline), and the dashboards (the per-user
-- and per-role widget grids — report widgets + KPI tiles).
--
--   §1 report_definitions: the builder-report register — the definition_no
--     (RD- shape, unique per tenant), the dataset ref (shape-checked; the
--     CLOSED-CATALOG membership is validated at the service against the
--     DATASETS registry — the W-116 typed errors), the picks jsonb (the
--     structured dimension/measure/filter/order picks — assembled ONLY by
--     the query assembler), the parameter defaults, the chart type ladder,
--     the annotations jsonb (PP-23 — pinned to the definition's snapshots),
--     the ownership (created_by). The register is UPDATE-able by its
--     tenant's builder users; DELETE granted (a definition is a tenant's
--     own authored content, not money evidence — the share/schedule
--     FKs RESTRICT the delete until those dependents are gone).
--   §2 report_views: the saved-view register — per-user (the user axis is
--     the PLATFORM users table — a plain FK, the notifications precedent),
--     the surface key (shape-checked dotted), the named filter set, the
--     shared flag (private by default — the explicit share is the user's
--     own act), the unique (tenant, user, surface, name).
--   §3 report_shares: the share-token register — the share_no (RS- shape),
--     the definition axis (composite FK RESTRICT), the token_hash (64-hex
--     SHA-256, GLOBALLY unique — one presented token resolves to exactly
--     one row, the payment-links link_token class), the frozen parameter
--     snapshot, the locale, the expiry, the revocation (revoked_at — a
--     revoked or expired token reads 404, the acceptance #7 law). NO
--     DELETE (a share is an access artifact — frozen evidence; the revoke
--     is the honest terminal, never a row loss).
--   §4 dashboard_layouts: the dashboard register — exactly one owner axis
--     (the user's own layout OR a role template's layout — the CHECK floor;
--     the resolution order is the service's own: the user's own layout,
--     else the role layout, else the seeded default), the widgets jsonb
--     grid (report widgets bound to definitions + KPI tiles), the
--     per-tenant uniques on each axis.
--
--   THE D-02 DISCLOSURE: the chain 175 → 176 · ENTITY_CATALOG 412 → 416
--   (FOUR tables this slot; the four slots' +8 together: 412 → 420) ·
--   the permissions drift 410 unchanged (the SIX analytics.* keys land
--   in 0179) · ROUTE_PERMISSIONS 1,428 unchanged (keys-seed-first —
--   the routes land with the service waves).
--
--   Reporting surfaces only — NO journal contact, NO ledger, NO
--   posting-engine touch (the phase doc §4: "read-path only"; the
--   ID_LEDGER's 057 row carries NONE — لا كتابة خارجها).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The report definitions (the builder register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "report_definitions" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "definition_no" text NOT NULL,
  "name" text NOT NULL,
  "name_ar" text,
  -- THE DATASET REF (shape-checked here; the CLOSED-CATALOG membership —
  -- the DATASETS registry's own eleven ids — is the service's typed
  -- validation, the W-116 assembly law; a DB CHECK would drift on every
  -- contribution-contract addition, the 0172 lesson's own inverse).
  "dataset_id" text NOT NULL,
  -- THE STRUCTURED PICKS (assembled ONLY by the query assembler — the
  -- dimension/measure/filter/order/limit picks as validated against the
  -- whitelists; NEVER raw SQL — the acceptance #1 law).
  "picks" jsonb NOT NULL,
  "param_defaults" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "chart_type" text NOT NULL DEFAULT 'table',
  "annotations" jsonb NOT NULL DEFAULT '[]'::jsonb,
  CONSTRAINT pk_report_definitions PRIMARY KEY ("id"),
  CONSTRAINT uq_report_definitions_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_report_definitions_tenant_no UNIQUE ("tenant_id", "definition_no"),
  CONSTRAINT ck_report_definitions_no_shape
    CHECK ("definition_no" ~ '^RD-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_report_definitions_dataset_shape
    CHECK ("dataset_id" ~ '^[a-z][a-z0-9_]{1,63}$'),
  CONSTRAINT ck_report_definitions_name_length
    CHECK (length("name") BETWEEN 1 AND 200),
  CONSTRAINT ck_report_definitions_chart_types
    CHECK ("chart_type" IN ('table', 'bar', 'line', 'pie', 'pivot', 'kpi')),
  CONSTRAINT ck_report_definitions_picks_shape
    CHECK (jsonb_typeof("picks") = 'object')
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_report_definitions_tenant_dataset
  ON "report_definitions" ("tenant_id", "dataset_id");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_report_definitions_tenant_created
  ON "report_definitions" ("tenant_id", "created_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The saved views (per-user, private by default, explicitly shareable).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "report_views" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  -- THE USER AXIS (the platform users table — the notifications precedent:
  -- a plain FK, never a composite — users are platform-global).
  "user_id" uuid NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE,
  -- THE SURFACE KEY (a list surface's dotted key or 'builder:<definition
  -- id>' — shape-checked; the saved view is a named URL-filter set, the
  -- board itself stays the DATA-SLOT verbatim render).
  "surface_key" text NOT NULL,
  "name" text NOT NULL,
  "filters" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "shared" boolean NOT NULL DEFAULT false,
  CONSTRAINT pk_report_views PRIMARY KEY ("id"),
  CONSTRAINT uq_report_views_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_report_views_tenant_user_surface_name
    UNIQUE ("tenant_id", "user_id", "surface_key", "name"),
  CONSTRAINT ck_report_views_surface_shape
    CHECK ("surface_key" ~ '^(builder:[0-9a-f-]{36}|[a-z][a-z0-9_.]{1,63})$'),
  CONSTRAINT ck_report_views_name_length
    CHECK (length("name") BETWEEN 1 AND 120),
  CONSTRAINT ck_report_views_filters_shape
    CHECK (jsonb_typeof("filters") = 'object')
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_report_views_tenant_surface
  ON "report_views" ("tenant_id", "surface_key");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The share links (scoped, expiring, read-only tokens).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "report_shares" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "share_no" text NOT NULL,
  "definition_id" uuid NOT NULL,
  -- THE TOKEN HASH (the SHA-256 hex of the plaintext token — the plaintext
  -- shown ONCE at issuance, never stored; GLOBALLY unique: one presented
  -- token resolves to exactly one row, the payment-links link_token class).
  "token_hash" char(64) NOT NULL,
  "params" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "locale" text NOT NULL DEFAULT 'ar',
  "expires_at" timestamptz NOT NULL,
  "revoked_at" timestamptz,
  CONSTRAINT pk_report_shares PRIMARY KEY ("id"),
  CONSTRAINT uq_report_shares_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_report_shares_tenant_no UNIQUE ("tenant_id", "share_no"),
  CONSTRAINT uq_report_shares_token UNIQUE ("token_hash"),
  CONSTRAINT ck_report_shares_no_shape
    CHECK ("share_no" ~ '^RS-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_report_shares_token_shape
    CHECK ("token_hash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT ck_report_shares_locale_values
    CHECK ("locale" IN ('ar', 'en')),
  CONSTRAINT ck_report_shares_expiry_future
    CHECK ("expires_at" > "created_at"),
  CONSTRAINT ck_report_shares_revocation_shape
    CHECK ("revoked_at" IS NULL OR "revoked_at" >= "created_at"),
  CONSTRAINT ck_report_shares_params_shape
    CHECK (jsonb_typeof("params") = 'object'),
  CONSTRAINT fk_report_shares_definition
    FOREIGN KEY ("definition_id", "tenant_id")
    REFERENCES "report_definitions" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_report_shares_tenant_definition
  ON "report_shares" ("tenant_id", "definition_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. The dashboard layouts (per-user and per-role widget grids).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "dashboard_layouts" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "name" text NOT NULL,
  -- EXACTLY ONE OWNER AXIS (the user's own layout OR a role template's —
  -- the CHECK floor; the resolution order is the service's own law).
  "owner_user_id" uuid REFERENCES "users" ("id") ON DELETE CASCADE,
  "owner_role_key" text,
  "widgets" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "is_default" boolean NOT NULL DEFAULT false,
  CONSTRAINT pk_dashboard_layouts PRIMARY KEY ("id"),
  CONSTRAINT uq_dashboard_layouts_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_dashboard_layouts_tenant_user
    UNIQUE ("tenant_id", "owner_user_id"),
  CONSTRAINT uq_dashboard_layouts_tenant_role
    UNIQUE ("tenant_id", "owner_role_key"),
  CONSTRAINT ck_dashboard_layouts_owner_axis
    CHECK (("owner_user_id" IS NULL) <> ("owner_role_key" IS NULL)),
  CONSTRAINT ck_dashboard_layouts_name_length
    CHECK (length("name") BETWEEN 1 AND 120),
  CONSTRAINT ck_dashboard_layouts_role_shape
    CHECK ("owner_role_key" IS NULL OR "owner_role_key" ~ '^[a-z][a-z0-9_]{1,63}$'),
  CONSTRAINT ck_dashboard_layouts_widgets_shape
    CHECK (jsonb_typeof("widgets") = 'array')
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_dashboard_layouts_tenant_user
  ON "dashboard_layouts" ("tenant_id", "owner_user_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. RLS — the A1–A10 family over all four tables.
--> statement-breakpoint
ALTER TABLE "report_definitions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "report_definitions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"report_definitions"');
--> statement-breakpoint
ALTER TABLE "report_views" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "report_views" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"report_views"');
--> statement-breakpoint
ALTER TABLE "report_shares" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "report_shares" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"report_shares"');
--> statement-breakpoint
ALTER TABLE "dashboard_layouts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "dashboard_layouts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"dashboard_layouts"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'report_definitions', 'report_views', 'report_shares', 'dashboard_layouts'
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
-- 6. Grants — the authored-content discipline: the definitions and views
--    and dashboards are the tenant's own authored content (DELETE granted —
--    an authored artifact, not money evidence; the shares' dependents
--    RESTRICT the definitions' delete until they are revoked away); the
--    share register stays DELETE-free (an access artifact — the revoke is
--    the honest terminal).
--> statement-breakpoint
REVOKE ALL ON "report_definitions" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "report_definitions" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "report_definitions" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "report_definitions" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "report_views" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "report_views" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "report_views" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "report_views" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "report_shares" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "report_shares" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "report_shares" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "report_shares" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "dashboard_layouts" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "dashboard_layouts" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "dashboard_layouts" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "dashboard_layouts" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "report_definitions" IS 'PHASE-057 (W-117, T-02, CR-27): the report-builder definitions — dataset ref + structured whitelist picks + chart type + parameter defaults; NEVER raw SQL (the W-116 assembly law) / تعريفات بانِي التقارير: مرجع مجموعة البيانات واختيارات مُدرَجة في القائمة البيضاء ونوع الرسم البياني — لا SQL خام أبداً';

--> statement-breakpoint
COMMENT ON TABLE "report_views" IS 'PHASE-057 (W-117, T-02, CR-27): the saved views — per-user named filter sets on list surfaces and builder reports, private by default, explicitly shareable / العروض المحفوظة: مجموعات مرشحات مسماة لكل مستخدم، خاصة افتراضياً وقابلة للمشاركة صراحةً';

--> statement-breakpoint
COMMENT ON TABLE "report_shares" IS 'PHASE-057 (W-117, T-02, CR-27): the share links — scoped, expiring, read-only tokens (SHA-256 at rest, plaintext shown once); revoked or expired reads 404 / روابط المشاركة: رموز موثقة مؤقتة للقراءة فقط، والملغى أو المنتهي يُقرأ 404';

--> statement-breakpoint
COMMENT ON TABLE "dashboard_layouts" IS 'PHASE-057 (W-117, T-02, CR-27): the self-service dashboards — per-user and per-role widget grids (report widgets + KPI tiles) / لوحات المعلومات الذاتية: شبكات أدوات لكل مستخدم أو دور';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 176)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
