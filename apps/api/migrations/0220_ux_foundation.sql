-- PHASE-062 (W-209 — T-01, dated 2026-12-13) ·
-- migration 0220 · THE UX FOUNDATION (CR-32 — the UX Excellence &
-- Document Design foundation's first slot; the master plan's D-03/D-04
-- shapes): the per-user UI preferences register (TB-01 dark mode ·
-- UX-17 deep personalization · PP-14 · OA-01 the numerals preference
-- flag — STORED here, RENDERED in PHASE-063, the phase doc's own
-- boundary) and the per-tenant white-label branding register (TB-03 —
-- the audit's «biggest wasted revenue opportunity»; UX-05/UX-06).
--
--   §1 user_ui_preferences: ONE row per user (the plain users FK — the
--     report_views precedent: users are platform-global, never
--     composite-keyed): the theme (light/dark/system — the TB-01
--     toggle's persistence), the numerals (western/arabic-indic — the
--     OA-01 groundwork flag), the density (comfortable/compact), the
--     default landing page (a nav route key validated at the seam), the
--     sidebar ordering (jsonb), the tour-completion stamps (jsonb —
--     D-12's guidance layer). The per-user isolation rides the SERVICE
--     seam (the caller's own row only — the report_views precedent: the
--     tenant RLS floor + the service's own user_id filter, never a
--     second RLS plane).
--   §2 tenant_branding: the white-label register — the logo (a
--     file_objects storage key uploaded under the tenant), the brand
--     colors (accent_primary/accent_secondary — HEX, constrained to the
--     TOKEN SLOTS at render with the AUTOMATIC ACCESSIBLE FALLBACK when
--     the contrast check fails — TB-13's own law, never free-form
--     color), the login-screen configuration (jsonb: background,
--     tagline, the legal links' visibility), the enabled flag (default
--     false — opt-in; plan-gated by platform.theming.branding at the
--     write seam, fail-closed per CR-36 f).
--
--   THE D-01 DISCLOSURE: the chain 219 → 220 · ENTITY_CATALOG 472 →
--   474 (TWO tables this slot; the eight schema slots' +12 together:
--   472 → 484) · the permissions drift 459 unchanged (the EIGHT keys
--   land in 0228) · ROUTE_PERMISSIONS 1,719 unchanged (keys-seed-first —
--   the 0169 §3 precedent: zero routes before the service waves).
--
--   The posting engine, the RLS model, and the audit §21 surfaces are
--   NOT touched (the registers are ADDITIVE UX planes; the branding
--   application to the login/chrome/print lands with the W-211 wave).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. user_ui_preferences (D-03 — one row per user; the theme/numerals/
--    density/landing/sidebar/tour preferences register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "user_ui_preferences" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "user_id" uuid NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE,
  "theme" text NOT NULL DEFAULT 'system',
  "numerals" text NOT NULL DEFAULT 'western',
  "density" text NOT NULL DEFAULT 'comfortable',
  "default_landing" text,
  "sidebar_order" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "tour_states" jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT pk_user_ui_preferences PRIMARY KEY ("id"),
  CONSTRAINT uq_user_ui_preferences_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_user_ui_preferences_user UNIQUE ("user_id"),
  CONSTRAINT ck_user_ui_preferences_theme_values
    CHECK ("theme" IN ('light', 'dark', 'system')),
  CONSTRAINT ck_user_ui_preferences_numerals_values
    CHECK ("numerals" IN ('western', 'arabic-indic')),
  CONSTRAINT ck_user_ui_preferences_density_values
    CHECK ("density" IN ('comfortable', 'compact')),
  CONSTRAINT ck_user_ui_preferences_landing_shape
    CHECK ("default_landing" IS NULL OR "default_landing" ~ '^[a-z][a-z0-9._-]{0,79}$'),
  CONSTRAINT ck_user_ui_preferences_sidebar_shape
    CHECK (jsonb_typeof("sidebar_order") = 'array'),
  CONSTRAINT ck_user_ui_preferences_tour_shape
    CHECK (jsonb_typeof("tour_states") = 'object')
);

--> statement-breakpoint
-- The per-user read/write seam: the caller's own preferences in ONE
-- index probe (the EXPLAIN budget row P1 — the OA-06 budget at the
-- migration spec).
CREATE INDEX IF NOT EXISTS ix_user_ui_preferences_tenant_user
  ON "user_ui_preferences" ("tenant_id", "user_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. tenant_branding (D-04 — the white-label register; plan-gated by
--    platform.theming.branding, opt-in, the accessible-fallback law).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tenant_branding" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "logo_storage_key" text,
  "accent_primary" text,
  "accent_secondary" text,
  "login_config" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "enabled" boolean NOT NULL DEFAULT false,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_tenant_branding PRIMARY KEY ("id"),
  CONSTRAINT uq_tenant_branding_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_tenant_branding_tenant UNIQUE ("tenant_id"),
  CONSTRAINT ck_tenant_branding_hex_primary
    CHECK ("accent_primary" IS NULL OR "accent_primary" ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT ck_tenant_branding_hex_secondary
    CHECK ("accent_secondary" IS NULL OR "accent_secondary" ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT ck_tenant_branding_login_shape
    CHECK (jsonb_typeof("login_config") = 'object'),
  CONSTRAINT ck_tenant_branding_enabled_shape
    CHECK (NOT "enabled" OR "logo_storage_key" IS NOT NULL OR "accent_primary" IS NOT NULL)
);

--> statement-breakpoint
-- The login-screen render probe: the tenant's branding in ONE read.
CREATE INDEX IF NOT EXISTS ix_tenant_branding_tenant_enabled
  ON "tenant_branding" ("tenant_id", "enabled");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the A1–A10 family over the two registers (the 0200 §2
--    precedent verbatim: ENABLE + FORCE + apply_tenant_policy + the
--    purge-path guards for the offboarding substrate).
--> statement-breakpoint
ALTER TABLE "user_ui_preferences" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "user_ui_preferences" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"user_ui_preferences"');
--> statement-breakpoint
ALTER TABLE "tenant_branding" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "tenant_branding" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"tenant_branding"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'user_ui_preferences',
    'tenant_branding'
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
-- 4. Grants — the standing house discipline: full CRUD to erp_app for
--    both registers (the preferences row is the user's own management
--    plane; the branding register is the tenant admin's live config);
--    read to erp_readonly + erp_definer (the 0200 §3 shape).
--> statement-breakpoint
REVOKE ALL ON "user_ui_preferences", "tenant_branding" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "user_ui_preferences" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "tenant_branding" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "user_ui_preferences", "tenant_branding" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "user_ui_preferences", "tenant_branding" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "user_ui_preferences" IS 'PHASE-062 (W-209, T-01, D-03): the per-user UI preferences — the theme (TB-01 dark mode), the numerals preference flag (OA-01 — stored here, rendered in PHASE-063), the density, the default landing, the sidebar order, the tour-completion stamps / تفضيلات الواجهة لكل مستخدم: السمة والأرقام والكثافة وصفحة البداية وترتيب القائمة وآثار الجولات';
--> statement-breakpoint
COMMENT ON TABLE "tenant_branding" IS 'PHASE-062 (W-209, T-01, D-04): the per-tenant white-label branding — the logo, the brand colors (constrained to the token slots with the automatic accessible fallback), the login-screen configuration; plan-gated by platform.theming.branding (TB-03) / هوية المستأجر البيضاء: الشعار والألوان وإعدادات شاشة الدخول — مقيّدة بالخطة';
--> statement-breakpoint
COMMENT ON COLUMN "user_ui_preferences"."numerals" IS 'PHASE-062 (OA-01): the Arabic-Indic numeral display preference — STORED at PHASE-062 (the groundwork flag), RENDERED at PHASE-063 (the phase boundary the phase doc §2.7 mandates)';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 220)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
