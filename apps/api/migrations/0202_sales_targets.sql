-- PHASE-060 (W-174 — T-01, dated 2026-12-12) ·
-- migration 0202 · THE SALES TARGETS + TERRITORIES + FORECASTS (CR-30 —
-- the foundation's second slot; the master plan's D-05/D-06/D-13
-- shapes): the sales targets register (S-03 — rep/team/territory ×
-- period), the territories register + assignments (S-04 — the
-- geographic/rule-based assignment of partners and reps), and the
-- forecast snapshot register (S-17 — the per-period weighted-pipeline
-- snapshots INV-043's surfaces read).
--
--   §1 sales_targets: the axis discriminator REP | TEAM | TERRITORY ×
--     the period (year + the optional month; NULL month = the annual
--     target) × the amount + currency. The TEAM axis carries the
--     honest free-label (team_label) — the HR plane's team register
--     does not exist in the base (the master plan D-05's own "else the
--     honest N/A record" letter; the label is the documented bridge,
--     never a fabricated FK). UNIQUE per (tenant, kind, target, period)
--     with NULLS NOT DISTINCT (the 0201 §4 precedent).
--   §2 territories: the geographic tree (the self parent FK) + the
--     rule description + the soft-disable; code UNIQUE per tenant.
--   §3 territory_assignments: the partner OR rep assignment with the
--     validity window; exactly-one-target shape floors; the overlap
--     CHECK enforced in the service layer with the clear typed error
--     (the window algebra is a service law — the SQL floor keeps the
--     exactly-one-target + the window-order shapes).
--   §4 sales_forecasts: the per-period snapshot register — the
--     weighted value (Σ value × probability over the OPEN stages —
--     INV-043's derivation function writes it), the history baseline
--     (the trailing closed-won invoiced value), the snapshot at, the
--     opportunity count. Snapshots are APPEND-ONLY (never mutated;
--     a re-run inserts a fresh row — the honest history).
--
--   THE D-01 DISCLOSURE: the chain 201 → 202 · ENTITY_CATALOG 453 →
--   457 (FOUR tables this slot; +17 together: 448 → 465) · the
--   permissions drift 442 unchanged (the ELEVEN keys land in 0206) ·
--   ROUTE_PERMISSIONS 1,607 unchanged (keys-seed-first).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. sales_targets (D-05 — the REP|TEAM|TERRITORY × period register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sales_targets" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "target_kind" text NOT NULL,
  "target_user_id" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "target_territory_id" uuid,
  "team_label" text,
  "period_year" integer NOT NULL,
  "period_month" integer,
  "amount" numeric(19, 4) NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_sales_targets PRIMARY KEY ("id"),
  CONSTRAINT uq_sales_targets_id_tenant UNIQUE ("id", "tenant_id"),
  -- NULLS NOT DISTINCT (the 0201 §4 precedent): the target axes are
  -- nullable per kind — the natural key stays closed.
  CONSTRAINT uq_sales_targets_axis_period UNIQUE NULLS NOT DISTINCT
    ("tenant_id", "target_kind", "target_user_id", "target_territory_id", "team_label", "period_year", "period_month"),
  CONSTRAINT ck_sales_targets_kind_values
    CHECK ("target_kind" IN ('REP', 'TEAM', 'TERRITORY')),
  CONSTRAINT ck_sales_targets_rep_shape
    CHECK ("target_kind" <> 'REP' OR "target_user_id" IS NOT NULL),
  CONSTRAINT ck_sales_targets_team_shape
    CHECK ("target_kind" <> 'TEAM' OR ("team_label" IS NOT NULL AND length("team_label") BETWEEN 1 AND 200)),
  CONSTRAINT ck_sales_targets_territory_shape
    CHECK ("target_kind" <> 'TERRITORY' OR "target_territory_id" IS NOT NULL),
  CONSTRAINT ck_sales_targets_month_floor
    CHECK ("period_month" IS NULL OR "period_month" BETWEEN 1 AND 12),
  CONSTRAINT ck_sales_targets_year_floor
    CHECK ("period_year" BETWEEN 2000 AND 2100),
  CONSTRAINT ck_sales_targets_amount_floor
    CHECK ("amount" >= 0)
);

--> statement-breakpoint
-- The vs-actual scan: the tenant's targets by period in ONE probe.
CREATE INDEX IF NOT EXISTS ix_sales_targets_tenant_period
  ON "sales_targets" ("tenant_id", "period_year", "period_month");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. territories (D-06 — the geographic/rule tree). The FK from
--    sales_targets.target_territory_id lands AFTER this table (§2b).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "territories" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "name_ar" text,
  "parent_id" uuid REFERENCES "territories" ("id") ON DELETE SET NULL,
  "rule_note" text,
  "rule_note_ar" text,
  "is_active" boolean NOT NULL DEFAULT true,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_territories PRIMARY KEY ("id"),
  CONSTRAINT uq_territories_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_territories_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT ck_territories_code_shape
    CHECK (length("code") BETWEEN 1 AND 64),
  CONSTRAINT ck_territories_name_shape
    CHECK (length("name") BETWEEN 1 AND 200)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_territories_tenant_parent
  ON "territories" ("tenant_id", "parent_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2b. The deferred territory FK (the table exists now; the
--     sales_targets axis can bind). Additive ALTER only.
--> statement-breakpoint
ALTER TABLE "sales_targets"
  ADD CONSTRAINT fk_sales_targets_territory
  FOREIGN KEY ("target_territory_id") REFERENCES "territories" ("id") ON DELETE RESTRICT;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. territory_assignments (D-06 — the partner/rep windows).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "territory_assignments" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "territory_id" uuid NOT NULL REFERENCES "territories" ("id") ON DELETE CASCADE,
  "partner_id" uuid REFERENCES "partners" ("id") ON DELETE CASCADE,
  "user_id" uuid REFERENCES "users" ("id") ON DELETE CASCADE,
  "valid_from" date NOT NULL,
  "valid_to" date,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_territory_assignments PRIMARY KEY ("id"),
  CONSTRAINT uq_territory_assignments_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_territory_assignments_exactly_one_target
    CHECK (
      ("partner_id" IS NOT NULL AND "user_id" IS NULL)
      OR ("partner_id" IS NULL AND "user_id" IS NOT NULL)
    ),
  CONSTRAINT ck_territory_assignments_window_shape
    CHECK ("valid_to" IS NULL OR "valid_to" >= "valid_from")
);

--> statement-breakpoint
-- The assignment scans: the territory's windows + the partner's
-- territory resolution (the newest active window — D-06).
CREATE INDEX IF NOT EXISTS ix_territory_assignments_tenant_territory
  ON "territory_assignments" ("tenant_id", "territory_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_territory_assignments_tenant_partner
  ON "territory_assignments" ("tenant_id", "partner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_territory_assignments_tenant_user
  ON "territory_assignments" ("tenant_id", "user_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. sales_forecasts (D-13 — the per-period snapshot register;
--    append-only, never mutated).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sales_forecasts" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "period_year" integer NOT NULL,
  "period_month" integer,
  "weighted_value" numeric(19, 4) NOT NULL,
  "baseline_value" numeric(19, 4) NOT NULL DEFAULT 0,
  "opportunity_count" integer NOT NULL DEFAULT 0,
  "snapshot_at" timestamptz NOT NULL DEFAULT now(),
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_sales_forecasts PRIMARY KEY ("id"),
  CONSTRAINT uq_sales_forecasts_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_sales_forecasts_year_floor
    CHECK ("period_year" BETWEEN 2000 AND 2100),
  CONSTRAINT ck_sales_forecasts_month_floor
    CHECK ("period_month" IS NULL OR "period_month" BETWEEN 1 AND 12),
  CONSTRAINT ck_sales_forecasts_value_floor
    CHECK ("weighted_value" >= 0 AND "baseline_value" >= 0),
  CONSTRAINT ck_sales_forecasts_count_floor
    CHECK ("opportunity_count" >= 0)
);

--> statement-breakpoint
-- The period lookup: the tenant's snapshots by period.
CREATE INDEX IF NOT EXISTS ix_sales_forecasts_tenant_period
  ON "sales_forecasts" ("tenant_id", "period_year", "period_month");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. RLS — the A1–A10 family over the four registers (the 0200 §2
--    precedent verbatim).
--> statement-breakpoint
ALTER TABLE "sales_targets" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "sales_targets" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"sales_targets"');
--> statement-breakpoint
ALTER TABLE "territories" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "territories" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"territories"');
--> statement-breakpoint
ALTER TABLE "territory_assignments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "territory_assignments" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"territory_assignments"');
--> statement-breakpoint
ALTER TABLE "sales_forecasts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "sales_forecasts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"sales_forecasts"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'sales_targets',
    'territories',
    'territory_assignments',
    'sales_forecasts'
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
-- 6. Grants — the standing house discipline (the 0200 §3 shape).
--> statement-breakpoint
REVOKE ALL ON "sales_targets", "territories", "territory_assignments", "sales_forecasts" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "sales_targets" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "territories" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "territory_assignments" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "sales_forecasts" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "sales_targets", "territories", "territory_assignments", "sales_forecasts" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "sales_targets", "territories", "territory_assignments", "sales_forecasts" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "sales_targets" IS 'PHASE-060 (W-174, T-01, D-05): the sales target register — REP|TEAM|TERRITORY × period targets with the vs-actual aggregation through the 057 dataset law / سجل أهداف المبيعات: مندوب أو فريق أو منطقة في فترة معينة مع مقارنة الفعلي عبر قانون مجموعات البيانات';
--> statement-breakpoint
COMMENT ON TABLE "territories" IS 'PHASE-060 (W-174, T-01, D-06): the geographic/rule territory tree with the partner/rep assignment windows / سجل مناطق البيع: الشجرة الجغرافية ونوافذ إسناد العملاء والمندوبين';
--> statement-breakpoint
COMMENT ON TABLE "territory_assignments" IS 'PHASE-060 (W-174, T-01, D-06): the territory assignment windows — exactly one target (partner OR rep) per row with the validity window / نوافذ إسناد المناطق: هدف واحد بالضبط لكل صف مع فترة الصلاحية';
--> statement-breakpoint
COMMENT ON TABLE "sales_forecasts" IS 'PHASE-060 (W-174, T-01, D-13): the per-period forecast snapshots — the weighted pipeline value + the history baseline; append-only, never mutated / لقطات التوقع لكل فترة: القيمة المرجحة وخط الأساس التاريخي — تُضاف فقط ولا تُعدّل';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 202)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
