-- PHASE-057 (W-117 — T-02, dated 2026-12-07) ·
-- migration 0178 · THE KPI-ENGINE TABLES (CR-27 — the master plan's D-08
-- shapes): the KPI definitions (dataset measure refs with targets,
-- direction, and period grain) + the materialized snapshots (the periodic
-- values with trend history; a broken measure surfaces a readable error —
-- NEVER a silent zero, the acceptance #4 law).
--
--   §1 kpi_definitions: the KPI register — the kpi_no (KPI- shape, unique
--     per tenant) + the stable key (uq per tenant — the tile bindings'
--     reference), the bilingual name, the dataset/measure ref
--     (shape-checked; the closed-catalog membership validated at the
--     service against the DATASETS registry), the frozen filters, the
--     period-window filter refs (the dataset's own date filter ids the
--     snapshot sweep binds per grain — NULL for a point-in-time gauge),
--     the target + the direction ladder, the period grain, the active
--     flag.
--   §2 kpi_snapshots: the materialized values — the period window
--     (start/end dates), the value (numeric 20,4 — the wire major-unit
--     discipline), the frozen target at compute time (the target may
--     change; a snapshot freezes the target active when computed), the
--     honest status ladder (OK | FAILED + error_detail — a broken
--     measure surfaces a readable error instead of a silent zero), the
--     computed_at, the uq (tenant, kpi, period_start) — the recompute
--     REPLACES the snapshot for its period, never duplicates.
--
--   THE D-02 DISCLOSURE: the chain 177 → 178 · ENTITY_CATALOG 418 → 420
--   (TWO tables this slot; the four slots' +8 together: 412 → 420) ·
--   the permissions drift 410 unchanged (the keys land in 0179) ·
--   ROUTE_PERMISSIONS 1,428 unchanged (keys-seed-first).
--
--   Reporting surfaces only — NO journal contact (the ID_LEDGER's 057 row
--   carries NONE — لا كتابة خارجها).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The KPI definitions.
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "kpi_definitions" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "kpi_no" text NOT NULL,
  "key" text NOT NULL,
  "name" text NOT NULL,
  "name_ar" text,
  -- THE DATASET/MEASURE REF (shape-checked; the closed-catalog membership
  -- validated at the service against the DATASETS registry — the W-116
  -- assembly law).
  "dataset_id" text NOT NULL,
  "measure_id" text NOT NULL,
  "filters" jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- THE PERIOD-WINDOW FILTER REFS (the dataset's own date filter ids the
  -- snapshot sweep binds per grain — e.g. sales' date_from/date_to; NULL
  -- for a point-in-time gauge KPI whose value is computed windowless).
  "window_from_filter" text,
  "window_to_filter" text,
  "target_value" numeric(20,4),
  "direction" text NOT NULL DEFAULT 'HIGHER_IS_BETTER',
  "period_grain" text NOT NULL DEFAULT 'MONTH',
  "active" boolean NOT NULL DEFAULT true,
  CONSTRAINT pk_kpi_definitions PRIMARY KEY ("id"),
  CONSTRAINT uq_kpi_definitions_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_kpi_definitions_tenant_no UNIQUE ("tenant_id", "kpi_no"),
  CONSTRAINT uq_kpi_definitions_tenant_key UNIQUE ("tenant_id", "key"),
  CONSTRAINT ck_kpi_definitions_no_shape
    CHECK ("kpi_no" ~ '^KPI-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_kpi_definitions_key_shape
    CHECK ("key" ~ '^[a-z][a-z0-9_.]{2,63}$'),
  CONSTRAINT ck_kpi_definitions_name_length
    CHECK (length("name") BETWEEN 1 AND 200),
  CONSTRAINT ck_kpi_definitions_dataset_shape
    CHECK ("dataset_id" ~ '^[a-z][a-z0-9_]{1,63}$'),
  CONSTRAINT ck_kpi_definitions_measure_shape
    CHECK ("measure_id" ~ '^[a-z][a-z0-9_]{1,63}$'),
  CONSTRAINT ck_kpi_definitions_filters_shape
    CHECK (jsonb_typeof("filters") = 'object'),
  CONSTRAINT ck_kpi_definitions_window_filter_shape
    CHECK (("window_from_filter" IS NULL) = ("window_to_filter" IS NULL)
           AND ("window_from_filter" IS NULL
                OR "window_from_filter" ~ '^[a-z][a-z0-9_]{1,63}$')
           AND ("window_to_filter" IS NULL
                OR "window_to_filter" ~ '^[a-z][a-z0-9_]{1,63}$')),
  CONSTRAINT ck_kpi_definitions_direction_values
    CHECK ("direction" IN ('HIGHER_IS_BETTER', 'LOWER_IS_BETTER')),
  CONSTRAINT ck_kpi_definitions_grain_values
    CHECK ("period_grain" IN ('DAY', 'WEEK', 'MONTH', 'QUARTER'))
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_kpi_definitions_tenant_active
  ON "kpi_definitions" ("tenant_id", "active");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The KPI snapshots (the materialized periodic values).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "kpi_snapshots" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "kpi_id" uuid NOT NULL,
  "period_start" date NOT NULL,
  "period_end" date NOT NULL,
  -- THE VALUE (numeric 20,4 — the wire major-unit discipline; NULL only
  -- when the computation FAILED — never a silent zero).
  "value" numeric(20,4),
  -- THE FROZEN TARGET (the target active at compute time — the target may
  -- change; the snapshot freezes it, so the trend's target history stays
  -- honest).
  "target_value" numeric(20,4),
  -- THE HONEST STATUS LADDER (the acceptance #4 law: a broken measure
  -- surfaces a readable error instead of a silent zero — FAILED + the
  -- error detail; the tile renders the error, never a fabricated 0).
  "status" text NOT NULL DEFAULT 'OK',
  "error_detail" text,
  "computed_at" timestamptz NOT NULL,
  CONSTRAINT pk_kpi_snapshots PRIMARY KEY ("id"),
  CONSTRAINT uq_kpi_snapshots_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_kpi_snapshots_tenant_kpi_period
    UNIQUE ("tenant_id", "kpi_id", "period_start"),
  CONSTRAINT ck_kpi_snapshots_period_shape
    CHECK ("period_end" >= "period_start"),
  CONSTRAINT ck_kpi_snapshots_status_values
    CHECK ("status" IN ('OK', 'FAILED')),
  CONSTRAINT ck_kpi_snapshots_value_shape
    CHECK (("status" = 'OK') = ("value" IS NOT NULL)),
  CONSTRAINT ck_kpi_snapshots_failed_shape
    CHECK ("status" <> 'FAILED' OR "error_detail" IS NOT NULL),
  CONSTRAINT ck_kpi_snapshots_error_length
    CHECK ("error_detail" IS NULL OR length("error_detail") BETWEEN 1 AND 1000),
  CONSTRAINT fk_kpi_snapshots_definition
    FOREIGN KEY ("kpi_id", "tenant_id")
    REFERENCES "kpi_definitions" ("id", "tenant_id") ON DELETE CASCADE
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_kpi_snapshots_tenant_kpi_period
  ON "kpi_snapshots" ("tenant_id", "kpi_id", "period_start");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the A1–A10 family over both tables.
--> statement-breakpoint
ALTER TABLE "kpi_definitions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "kpi_definitions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"kpi_definitions"');
--> statement-breakpoint
ALTER TABLE "kpi_snapshots" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "kpi_snapshots" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"kpi_snapshots"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'kpi_definitions', 'kpi_snapshots'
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
-- 4. Grants — the definitions are authored content (DELETE granted — the
--    snapshots CASCADE); the snapshots are the materialized evidence
--    (append + the recompute's REPLACE — UPDATE granted, no DELETE; the
--    offboarding purge rides the erp_migrate path).
--> statement-breakpoint
REVOKE ALL ON "kpi_definitions" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "kpi_definitions" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "kpi_definitions" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "kpi_definitions" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "kpi_snapshots" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "kpi_snapshots" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "kpi_snapshots" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "kpi_snapshots" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "kpi_definitions" IS 'PHASE-057 (W-117, T-02, CR-27): the KPI definitions — dataset measure refs with target, direction, and period grain / تعريفات مؤشرات الأداء: مراجع مقاييس مجموعات البيانات مع الهدف والاتجاه وحبيبة الفترة';

--> statement-breakpoint
COMMENT ON TABLE "kpi_snapshots" IS 'PHASE-057 (W-117, T-02, CR-27): the KPI snapshots — the materialized periodic values with the frozen targets and the honest FAILED+error status (never a silent zero) / لقطات مؤشرات الأداء: القيم الدورية المجسّدة مع حالة الفشل الصادقة — لا صمت ولا صفر مزيف';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 178)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
