-- PHASE-053 (W-52 — T-01, dated 2026-11-30) ·
-- migration 0132 · THE ANALYTIC DIMENSIONS (A-01, D-05 — the owner's
-- approval dispatch §1a ruling (ب), 2026-11-30): the bilingual
-- tenant-defined dimension register (kind HOT|BAG, the values jsonb
-- list on the definition — ONE table) + THE journal_lines ADDITIVE
-- EXTENSION (the FOUR platform hot slots as dedicated indexed uuid
-- columns — department_id · region_id · channel_id (the
-- definition-bound value registries) + employee_id (the employees
-- registry) — plus the `dimensions` jsonb bag for every tenant-defined
-- BAG dimension {definitionCode: valueId}) + THE accounts.
-- required_dimensions jsonb (the INV-038 configuration surface).
--
--   §1 analytic_dimension_definitions: code (uq per tenant) · the
--     HOT/BAG kind with the XOR law (HOT ⇔ hot_slot NOT NULL; BAG ⇔
--     hot_slot NULL — the hot slots DEPARTMENT/REGION/CHANNEL/EMPLOYEE;
--     the EMPLOYEE slot's values list stays EMPTY by construction: the
--     employees registry is its value source, never a tenant list) ·
--     the values jsonb array of {code,name,nameAr} · the bilingual
--     names (the AR-first law) · status ACTIVE|INACTIVE (deactivation,
--     never deletion — the audited configuration register).
--   §2 THE journal_lines EXTENSION (the hottest table — the plan §7's
--     own first risk): additive NULLable columns only, zero default
--     rewrites, four tenant+column indexes (the family's own
--     non-partial shape — ix_journal_lines_tenant_partner's pattern),
--     the bag's object floor. The EXPLAIN budgets on these indexes are
--     W-65's own proof arms (OA-06).
--   §3 THE accounts.required_dimensions jsonb (NOT NULL DEFAULT '[]'):
--     the array of dimension codes the posting engine's INV-038
--     completeness check enforces per account (A-11's
--     budget-availability option rides the budgeting engine's own
--     reads, never this column).
--
--   THE D-02 DISCLOSURE (the standing law — this slot's own expected
--   fingerprint): the chain 131 → 132 · ENTITY_CATALOG 360 → 361 (ONE
--   table this slot) · the drift 366 unchanged (the keys land at 0142)
--   · ROUTE_PERMISSIONS 1,222 unchanged (keys-seed-first).
--
--   Ledger-free by design (red line §6.3): zero account purposes, zero
--   CoA markers — the dimension register is tenant-created DATA.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The analytic dimension definitions (D-05).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "analytic_dimension_definitions" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "name_ar" text NOT NULL,
  -- THE KIND (D-05): HOT dimensions stamp the dedicated journal-line
  -- columns; BAG dimensions ride the jsonb bag. The XOR law below is
  -- the structural face: a HOT definition names its platform hot slot;
  -- a BAG definition never does.
  "kind" text NOT NULL,
  "hot_slot" text,
  -- THE VALUES REGISTRY (D-05): the jsonb list of {code,name,nameAr}
  -- value rows — the definition-bound registry for the DEPARTMENT/
  -- REGION/CHANNEL hot slots and every BAG dimension; EMPTY for the
  -- EMPLOYEE hot slot (the employees registry is its value source).
  "values" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "status" text NOT NULL DEFAULT 'ACTIVE',
  CONSTRAINT pk_analytic_dimension_definitions PRIMARY KEY ("id"),
  CONSTRAINT uq_analytic_dimension_definitions_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_analytic_dimension_definitions_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT ck_analytic_dimension_definitions_kind
    CHECK ("kind" IN ('HOT', 'BAG')),
  -- THE HOT/BAG XOR LAW (D-05's own structural face — NULL-SAFE BY
  -- CONSTRUCTION: the explicit IS NOT NULL arm closes the NULL hole a
  -- bare IN-list leaves (a NULL comparison inside a CHECK reads as
  -- UNKNOWN and PASSES — the classic floor a tenant must never slip
  -- through; a HOT definition without its slot is refused, always).
  CONSTRAINT ck_analytic_dimension_definitions_hot_slot
    CHECK (
      ("kind" = 'HOT' AND "hot_slot" IS NOT NULL
        AND "hot_slot" IN ('DEPARTMENT', 'REGION', 'CHANNEL', 'EMPLOYEE'))
      OR ("kind" = 'BAG' AND "hot_slot" IS NULL)
    ),
  -- THE EMPLOYEE-SLOT LAW: the employees registry is the value source —
  -- a tenant-defined values list on the EMPLOYEE slot is refused (the
  -- typeof guard FIRST: jsonb_array_length raises 22023 on a non-array,
  -- never the clean 23514 refusal — the guard keeps the law a floor,
  -- not a crash).
  CONSTRAINT ck_analytic_dimension_definitions_employee_slot_values
    CHECK (
      "hot_slot" IS DISTINCT FROM 'EMPLOYEE'
      OR (jsonb_typeof("values") = 'array' AND jsonb_array_length("values") = 0)
    ),
  CONSTRAINT ck_analytic_dimension_definitions_values_shape
    CHECK (jsonb_typeof("values") = 'array'),
  CONSTRAINT ck_analytic_dimension_definitions_status
    CHECK ("status" IN ('ACTIVE', 'INACTIVE')),
  CONSTRAINT ck_analytic_dimension_definitions_code_shape
    CHECK ("code" ~ '^[a-z_][a-z0-9_]{0,39}$'),
  CONSTRAINT ck_analytic_dimension_definitions_name_shape
    CHECK ("name" ~ '^[^\n\r\t]{1,200}$' AND "name_ar" ~ '^[^\n\r\t]{1,200}$')
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_analytic_dimension_definitions_tenant_kind
  ON "analytic_dimension_definitions" ("tenant_id", "kind", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE journal_lines ADDITIVE EXTENSION (D-05 — the four hot slots +
--    the jsonb bag; the hottest table: additive NULLable columns only).
--> statement-breakpoint
ALTER TABLE "journal_lines"
  ADD COLUMN IF NOT EXISTS "department_id" uuid,
  ADD COLUMN IF NOT EXISTS "region_id" uuid,
  ADD COLUMN IF NOT EXISTS "channel_id" uuid,
  ADD COLUMN IF NOT EXISTS "employee_id" uuid,
  ADD COLUMN IF NOT EXISTS "dimensions" jsonb;

--> statement-breakpoint
-- The bag's shallow object floor (the deep typed laws — the BAG codes'
-- resolution against the definitions register — are the pure fold's
-- own, W-52's dimension-completeness fold).
ALTER TABLE "journal_lines"
  ADD CONSTRAINT ck_journal_lines_dimensions_shape
    CHECK ("dimensions" IS NULL OR jsonb_typeof("dimensions") = 'object');

--> statement-breakpoint
-- The four hot-slot indexes (the family's own tenant+column shape —
-- the ix_journal_lines_tenant_partner pattern; EXPLAIN-verified
-- against the OA-06 budgets at W-65 on seeded volumes).
CREATE INDEX IF NOT EXISTS ix_journal_lines_tenant_department
  ON "journal_lines" ("tenant_id", "department_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_journal_lines_tenant_region
  ON "journal_lines" ("tenant_id", "region_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_journal_lines_tenant_channel
  ON "journal_lines" ("tenant_id", "channel_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_journal_lines_tenant_employee
  ON "journal_lines" ("tenant_id", "employee_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. THE accounts.required_dimensions (the INV-038 configuration
--    surface — the per-account completeness array; the posting engine's
--    own check reads it at W-53's wiring).
--> statement-breakpoint
ALTER TABLE "accounts"
  ADD COLUMN IF NOT EXISTS "required_dimensions" jsonb NOT NULL DEFAULT '[]'::jsonb;

--> statement-breakpoint
ALTER TABLE "accounts"
  ADD CONSTRAINT ck_accounts_required_dimensions_shape
    CHECK (jsonb_typeof("required_dimensions") = 'array');

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the A1–A10 family over the new table.
--> statement-breakpoint
ALTER TABLE "analytic_dimension_definitions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "analytic_dimension_definitions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"analytic_dimension_definitions"');
--> statement-breakpoint
DO $$
BEGIN
  EXECUTE format('DROP POLICY IF EXISTS purge_path_delete ON public.%I', 'analytic_dimension_definitions');
  EXECUTE format('DROP POLICY IF EXISTS purge_path_update ON public.%I', 'analytic_dimension_definitions');
  EXECUTE format(
    'CREATE POLICY purge_path_delete ON public.%I FOR DELETE TO erp_migrate '
      || 'USING (tenant_id = erp.current_tenant_id())', 'analytic_dimension_definitions');
  EXECUTE format(
    'CREATE POLICY purge_path_update ON public.%I FOR UPDATE TO erp_migrate '
      || 'USING (tenant_id = erp.current_tenant_id()) WITH CHECK (true)', 'analytic_dimension_definitions');
END $$;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. Grants — the audited-configuration discipline (deactivation via
--    the status flag is the path, never row deletion).
--> statement-breakpoint
REVOKE ALL ON "analytic_dimension_definitions" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "analytic_dimension_definitions" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "analytic_dimension_definitions" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "analytic_dimension_definitions" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "analytic_dimension_definitions" IS 'PHASE-053 (W-52, T-01, A-01/D-05): the tenant-defined analytic dimension register — the HOT/BAG kind (the four platform hot slots vs the jsonb bag), the values registry list, the bilingual names / سجل الأبعاد التحليلية: النوع ساخن/كيس، وسجل القيم، والمسميات الثنائية';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 132)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
