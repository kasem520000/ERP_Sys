-- PHASE-062 (W-209 — T-01, dated 2026-12-13) ·
-- migration 0225 · THE UX LOCALE PACKS (CR-32 — the H-23 pluggable
-- additional-locale foundation; the master plan's D-13 shape):
-- locale_packs — the translation packs that live OUTSIDE the code as
-- installable data (the phase doc's own law): install = a row upload;
-- render = the dictionaries' SAME get(key) seam with the pack's
-- messages layered OVER the EN base (the fallback ladder: pack → en →
-- the key itself, never a crash). AR/EN stay canonical (the parity
-- rule remains AR/EN-only — the boundary the phase doc §4 mandates and
-- the catalogs' header documents); the Urdu pack (rtl) and the French
-- pack (ltr) are the SUBSTRATE EXAMPLES the seed rows prove both
-- directions with (TB-08's RTL preserved; the French example proves
-- LTR).
--
--   §1 locale_packs: the per-tenant pack register — the BCP-47 code,
--     the bilingual name, the direction (ltr/rtl), the messages (the
--     flat key→string map), the version, the enabled flag. The
--     platform.locales.manage key gates the installs (the write seam,
--     fail-closed); the packs are DATA, never dictionary keys (the
--     AR/EN parity boundary documented).
--
--   THE D-01 DISCLOSURE: the chain 224 → 225 · ENTITY_CATALOG 482 →
--   483 (ONE table this slot) · the permissions drift 459 unchanged ·
--   ROUTE_PERMISSIONS 1,719 unchanged.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. locale_packs (D-13 — the installable translation packs).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "locale_packs" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "installed_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "code" text NOT NULL,
  "name" jsonb NOT NULL,
  "direction" text NOT NULL DEFAULT 'ltr',
  "messages" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "pack_version" integer NOT NULL DEFAULT 1,
  "is_enabled" boolean NOT NULL DEFAULT false,
  "note" text,
  CONSTRAINT pk_locale_packs PRIMARY KEY ("id"),
  CONSTRAINT uq_locale_packs_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_locale_packs_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT ck_locale_packs_code_shape
    CHECK ("code" ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$'),
  CONSTRAINT ck_locale_packs_direction_values
    CHECK ("direction" IN ('ltr', 'rtl')),
  CONSTRAINT ck_locale_packs_name_shape
    CHECK (jsonb_typeof("name") = 'object'),
  CONSTRAINT ck_locale_packs_messages_shape
    CHECK (jsonb_typeof("messages") = 'object'),
  CONSTRAINT ck_locale_packs_pack_version_floor
    CHECK ("pack_version" >= 1)
);

--> statement-breakpoint
-- The render seam's probe: the tenant's enabled packs in ONE scan (the
-- EXPLAIN budget row P7 — the OA-06 budget at the migration spec).
CREATE INDEX IF NOT EXISTS ix_locale_packs_tenant_enabled
  ON "locale_packs" ("tenant_id", "is_enabled");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. RLS — the A1–A10 family (the 0200 §2 precedent verbatim).
--> statement-breakpoint
ALTER TABLE "locale_packs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "locale_packs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"locale_packs"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'locale_packs'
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
-- 3. Grants — the standing house discipline: the packs are the tenant
--    admin's installable data (S/I/U/D — uninstall is a delete of
--    data, not history); read to erp_readonly + erp_definer.
--> statement-breakpoint
REVOKE ALL ON "locale_packs" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "locale_packs" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "locale_packs" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "locale_packs" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "locale_packs" IS 'PHASE-062 (W-209, T-01, D-13): the pluggable locale packs — translation data living OUTSIDE the code as installable rows; AR/EN stay canonical (the parity rule stays AR/EN-only, the boundary documented); the fallback ladder pack → en → the key itself (H-23) / حزم اللغات الإضافية: بيانات قابلة للتثبيت خارج الشيفرة والعربية والإنجليزية أساس';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 225)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
