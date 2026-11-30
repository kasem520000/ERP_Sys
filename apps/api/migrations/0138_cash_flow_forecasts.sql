-- PHASE-053 (W-52 — T-01, dated 2026-11-30) ·
-- migration 0138 · THE CASH-FLOW FORECASTS (A-08/T-01/T-02, D-11): the
-- forecast documents assembled from the THREE feeds (the AR/AP aging
-- — the open items' due-date buckets · the recurring entries — the
-- existing recurring-journal machinery's schedule · the budget
-- schedules — the budgeting module's period figures, A-15's feed,
-- never the what-if scenarios (057's)) + the forecast lines.
--
--   §1 cash_flow_forecasts: the forecast document — the as-of date,
--     the horizon window, the DRAFT|FINAL status (a forecast is a
--     working document: FINAL freezes the assembly snapshot for the
--     variance reads — the forecast vs actual aging).
--   §2 cash_flow_forecast_lines: the assembly substrate — the bucket
--     date, the source kind (AR_AGING|AP_AGING|RECURRING|BUDGET|MANUAL
--     — the three feeds + the manual adjustment class), the source
--     reference, the INFLOW|OUTFLOW direction, the per-currency
--     magnitude + rate + base. The daily cash-position computation
--     (T-02) is the per-account · per-currency drill-down over the
--     cash movements + the open items — the dashboard's own reads
--     (never stored here).
--
--   THE D-02 DISCLOSURE: the chain 137 → 138 · ENTITY_CATALOG 373 →
--   375 (TWO tables this slot) · the drift 366 unchanged ·
--   ROUTE_PERMISSIONS 1,222 unchanged.
--
--   Ledger-free by design (red line §6.3): a forecast never posts —
--   zero journals, zero account purposes.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The forecast documents (D-11).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cash_flow_forecasts" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "name" text NOT NULL,
  "name_ar" text,
  "as_of" date NOT NULL,
  "horizon_end" date NOT NULL,
  "base_currency" varchar(3) NOT NULL,
  "status" text NOT NULL DEFAULT 'DRAFT',
  "note" text,
  CONSTRAINT pk_cash_flow_forecasts PRIMARY KEY ("id"),
  CONSTRAINT uq_cash_flow_forecasts_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_cash_flow_forecasts_tenant_name UNIQUE ("tenant_id", "name"),
  CONSTRAINT ck_cash_flow_forecasts_status
    CHECK ("status" IN ('DRAFT', 'FINAL')),
  -- THE HORIZON LAW: the horizon ends on or after the as-of date.
  CONSTRAINT ck_cash_flow_forecasts_horizon
    CHECK ("horizon_end" >= "as_of"),
  CONSTRAINT ck_cash_flow_forecasts_currency_shape
    CHECK ("base_currency" ~ '^[A-Z]{3}$'),
  CONSTRAINT ck_cash_flow_forecasts_name_shape
    CHECK ("name" ~ '^[^\n\r\t]{1,200}$' AND ("name_ar" IS NULL OR "name_ar" ~ '^[^\n\r\t]{1,200}$'))
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_cash_flow_forecasts_tenant_as_of
  ON "cash_flow_forecasts" ("tenant_id", "as_of", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The forecast lines (the assembly substrate — the three feeds).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cash_flow_forecast_lines" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "forecast_id" uuid NOT NULL,
  "bucket_date" date NOT NULL,
  "source_kind" text NOT NULL,
  "source_ref" text,
  "direction" text NOT NULL,
  "amount" numeric(19, 4) NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "exchange_rate" numeric(19, 8) NOT NULL DEFAULT '1',
  "base_amount" numeric(19, 4) NOT NULL,
  "note" text,
  CONSTRAINT pk_cash_flow_forecast_lines PRIMARY KEY ("id"),
  CONSTRAINT uq_cash_flow_forecast_lines_id_tenant UNIQUE ("id", "tenant_id"),
  -- THE FEED VOCABULARY (D-11's three feeds + the manual class):
  -- AR_AGING · AP_AGING · RECURRING · BUDGET · MANUAL.
  CONSTRAINT ck_cash_flow_forecast_lines_source_kind
    CHECK ("source_kind" IN ('AR_AGING', 'AP_AGING', 'RECURRING', 'BUDGET', 'MANUAL')),
  CONSTRAINT ck_cash_flow_forecast_lines_direction
    CHECK ("direction" IN ('INFLOW', 'OUTFLOW')),
  -- THE MAGNITUDE LAW (positive magnitudes + the direction, never
  -- signed amounts).
  CONSTRAINT ck_cash_flow_forecast_lines_amount
    CHECK ("amount" > 0 AND "base_amount" > 0),
  CONSTRAINT ck_cash_flow_forecast_lines_rate
    CHECK ("exchange_rate" > 0),
  CONSTRAINT ck_cash_flow_forecast_lines_currency_shape
    CHECK ("currency_code" ~ '^[A-Z]{3}$'),
  CONSTRAINT ck_cash_flow_forecast_lines_source_ref_shape
    CHECK ("source_ref" IS NULL OR "source_ref" ~ '^[A-Za-z0-9_.:/-]{1,120}$'),
  CONSTRAINT fk_cash_flow_forecast_lines_forecast
    FOREIGN KEY ("forecast_id", "tenant_id")
    REFERENCES "cash_flow_forecasts" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_cash_flow_forecast_lines_tenant_forecast_date
  ON "cash_flow_forecast_lines" ("tenant_id", "forecast_id", "bucket_date");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_cash_flow_forecast_lines_tenant_kind
  ON "cash_flow_forecast_lines" ("tenant_id", "source_kind");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the A1–A10 family over both tables.
--> statement-breakpoint
ALTER TABLE "cash_flow_forecasts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "cash_flow_forecasts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"cash_flow_forecasts"');
--> statement-breakpoint
ALTER TABLE "cash_flow_forecast_lines" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "cash_flow_forecast_lines" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"cash_flow_forecast_lines"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['cash_flow_forecasts', 'cash_flow_forecast_lines'] LOOP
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
-- 4. Grants — the working-document discipline (forecasts never post;
--    a superseded forecast is CANCELLED-by-replacement in practice —
--    the DRAFT|FINAL ladder — so DELETE stays granted for the
--    document-class cleanup; the lines ride their forecast).
--> statement-breakpoint
REVOKE ALL ON "cash_flow_forecasts" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "cash_flow_forecasts" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "cash_flow_forecasts" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "cash_flow_forecasts" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "cash_flow_forecast_lines" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "cash_flow_forecast_lines" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "cash_flow_forecast_lines" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "cash_flow_forecast_lines" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "cash_flow_forecasts" IS 'PHASE-053 (W-52, T-01, A-08/T-01/D-11): the cash-flow forecast documents — assembled from the AR/AP aging, the recurring entries, and the budget schedules / مستندات توقعات التدفق النقدي: تُجمَّع من أعمار الذمم والقيود المتكررة وجداول الموازنات';

--> statement-breakpoint
COMMENT ON TABLE "cash_flow_forecast_lines" IS 'PHASE-053 (W-52, T-01, D-11): the forecast lines — the bucket-dated assembly substrate across the three feeds with the per-currency magnitudes / بنود التوقعات: ركيزة التجميع بتواريخ الدلاء عبر المصادر الثلاثة بمقادير كل عملة';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 138)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
