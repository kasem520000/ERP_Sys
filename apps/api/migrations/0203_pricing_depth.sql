-- PHASE-060 (W-174 — T-01, dated 2026-12-12) ·
-- migration 0203 · THE PRICING DEPTH + REBATES + CHANNELS (CR-30 —
-- the foundation's third slot; the master plan's D-07/D-08/D-09/D-10
-- shapes): the contract price agreements (S-06/S-18 — customer/item,
-- validity, quantity bounds, priority), the price-list formula rules
-- (S-07 — cost + margin + rounding with evaluation order and preview),
-- the governed sales-channels registry (S-11 — replaces the free-text
-- channel tags), the volume rebate agreements (S-05 — append-only
-- versions, the yearly scale tiers), and the rebate accruals
-- (G-75's own substrate — the per-period accrual rows that must match
-- the progress scale exactly at each period close).
--
--   §1 price_agreements: the customer axis is EXACTLY ONE of
--     partner_id (the named customer) OR customer_tier_id (the tier
--     family per BR-003's existing resolution order) — the CHECK
--     floor; the item axis (item_id — the item-scoped agreement); the
--     channel axis (sales_channel_id nullable — the channel-scoped
--     agreement); the validity window; the quantity bounds [min_qty,
--     max_qty]; the priority (the higher wins inside one layer). The
--     resolution precedence (agreement > channel price > formula list
--     > base list — D-08) is the ENGINE's law, never a SQL trigger.
--   §2 price_list_rules: the formula register on the EXISTING
--     price_lists — COST_PLUS_MARGIN (margin_percent) or
--     FIXED_MARKUP (markup_amount), the rounding rule
--     NONE|UP|DOWN|NEAREST with the precision, the ordered position,
--     the item/category scope (both NULL = the whole list).
--     Evaluation is at READ time (the price_lists table stays the
--     frozen register — D-09); preview parity is the tested law.
--   §3 sales_channels: the governed registry — code UNIQUE per
--     tenant, the per-channel price-list link (the channel price
--     layer), the active flag. The migration-off-free-text law
--     (D-10): historical documents keep their text verbatim; NEW
--     documents bind the registry by id.
--   §3b campaigns.channel_id: the ADDITIVE channel axis link on the
--     0201 campaign register (the additive-only law — no 0201 edit).
--   §4 rebate_agreements: the APPEND-ONLY version register —
--     agreement_no + version UNIQUE (each amendment = a new row;
--     the previous SUPERSEDED); the partner axis; the item-or-
--     category axis; the yearly scale (scale jsonb — the ordered
--     [{min_qty, rate_percent}] tiers); the settlement terms; the
--     in-force window.
--   §5 rebate_accruals: the per-(agreement, period) accrual rows —
--     the qualifying amount (from the posted invoice lines), the
--     tier rate in force, the accrual amount, the posted journal id
--     (the G-75 posting through the POSTING ENGINE), the settlement
--     link (the credit note that clears it). UNIQUE per (agreement,
--     period) — ONE accrual row per close.
--
--   THE D-01 DISCLOSURE: the chain 202 → 203 · ENTITY_CATALOG 457 →
--   462 (FIVE tables this slot; +17 together: 448 → 465) · the
--   permissions drift 442 unchanged (the ELEVEN keys land in 0206) ·
--   ROUTE_PERMISSIONS 1,607 unchanged (keys-seed-first).
--
--   The posting engine is NOT touched: the accrual posting CALLS the
--   engine through its standing service seam at the rebates wave
--   (W-179); the scale fingerprints G-75 tests live on these rows.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. price_agreements (D-08 — the contract price layer).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "price_agreements" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "agreement_no" text NOT NULL,
  "partner_id" uuid REFERENCES "partners" ("id") ON DELETE RESTRICT,
  "customer_tier_id" uuid REFERENCES "customer_tiers" ("id") ON DELETE RESTRICT,
  "item_id" uuid NOT NULL REFERENCES "items" ("id") ON DELETE RESTRICT,
  "sales_channel_id" uuid,
  "unit_price" numeric(19, 4) NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "valid_from" date NOT NULL,
  "valid_to" date,
  "min_qty" numeric(19, 4) NOT NULL DEFAULT 1,
  "max_qty" numeric(19, 4),
  "priority" integer NOT NULL DEFAULT 100,
  "status" text NOT NULL DEFAULT 'ACTIVE',
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_price_agreements PRIMARY KEY ("id"),
  CONSTRAINT uq_price_agreements_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_price_agreements_tenant_no UNIQUE ("tenant_id", "agreement_no"),
  CONSTRAINT ck_price_agreements_customer_axis
    CHECK (
      ("partner_id" IS NOT NULL AND "customer_tier_id" IS NULL)
      OR ("partner_id" IS NULL AND "customer_tier_id" IS NOT NULL)
    ),
  CONSTRAINT ck_price_agreements_status_values
    CHECK ("status" IN ('DRAFT', 'ACTIVE', 'EXPIRED', 'CANCELLED')),
  CONSTRAINT ck_price_agreements_window_shape
    CHECK ("valid_to" IS NULL OR "valid_to" >= "valid_from"),
  CONSTRAINT ck_price_agreements_qty_shape
    CHECK ("min_qty" > 0 AND ("max_qty" IS NULL OR "max_qty" >= "min_qty")),
  CONSTRAINT ck_price_agreements_price_floor
    CHECK ("unit_price" >= 0),
  CONSTRAINT ck_price_agreements_priority_floor
    CHECK ("priority" >= 0),
  CONSTRAINT ck_price_agreements_no_shape
    CHECK (length("agreement_no") BETWEEN 1 AND 64)
);

--> statement-breakpoint
-- THE RESOLUTION HOT PATH (OA-06): the (customer, item, date) probe
-- — the tenant + item prefix serves the engine's lookup.
CREATE INDEX IF NOT EXISTS ix_price_agreements_tenant_item_dates
  ON "price_agreements" ("tenant_id", "item_id", "valid_from", "valid_to");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_price_agreements_tenant_partner
  ON "price_agreements" ("tenant_id", "partner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_price_agreements_tenant_tier
  ON "price_agreements" ("tenant_id", "customer_tier_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. price_list_rules (D-09 — the formula layer on the existing lists).
--    The deferred channel FK from §1 lands after §3 (its target table).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "price_list_rules" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "price_list_id" uuid NOT NULL REFERENCES "price_lists" ("id") ON DELETE CASCADE,
  "item_id" uuid REFERENCES "items" ("id") ON DELETE CASCADE,
  "item_category_id" uuid REFERENCES "item_categories" ("id") ON DELETE CASCADE,
  "rule_kind" text NOT NULL,
  "margin_percent" numeric(7, 4),
  "markup_amount" numeric(19, 4),
  "rounding" text NOT NULL DEFAULT 'NONE',
  "rounding_precision" integer NOT NULL DEFAULT 2,
  "position" integer NOT NULL DEFAULT 0,
  "is_active" boolean NOT NULL DEFAULT true,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_price_list_rules PRIMARY KEY ("id"),
  CONSTRAINT uq_price_list_rules_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_price_list_rules_kind_values
    CHECK ("rule_kind" IN ('COST_PLUS_MARGIN', 'FIXED_MARKUP')),
  CONSTRAINT ck_price_list_rules_margin_shape
    CHECK ("rule_kind" <> 'COST_PLUS_MARGIN' OR ("margin_percent" IS NOT NULL AND "margin_percent" >= 0)),
  CONSTRAINT ck_price_list_rules_markup_shape
    CHECK ("rule_kind" <> 'FIXED_MARKUP' OR ("markup_amount" IS NOT NULL AND "markup_amount" >= 0)),
  CONSTRAINT ck_price_list_rules_rounding_values
    CHECK ("rounding" IN ('NONE', 'UP', 'DOWN', 'NEAREST')),
  CONSTRAINT ck_price_list_rules_precision_floor
    CHECK ("rounding_precision" BETWEEN 0 AND 6),
  CONSTRAINT ck_price_list_rules_position_floor
    CHECK ("position" >= 0)
);

--> statement-breakpoint
-- The evaluation-order scan: the list's rules by position.
CREATE INDEX IF NOT EXISTS ix_price_list_rules_tenant_list_position
  ON "price_list_rules" ("tenant_id", "price_list_id", "position");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_price_list_rules_tenant_item
  ON "price_list_rules" ("tenant_id", "item_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. sales_channels (D-10 — the governed registry; per-channel pricing).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sales_channels" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "name_ar" text,
  "price_list_id" uuid REFERENCES "price_lists" ("id") ON DELETE SET NULL,
  "is_active" boolean NOT NULL DEFAULT true,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_sales_channels PRIMARY KEY ("id"),
  CONSTRAINT uq_sales_channels_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_sales_channels_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT ck_sales_channels_code_shape
    CHECK (length("code") BETWEEN 1 AND 64),
  CONSTRAINT ck_sales_channels_name_shape
    CHECK (length("name") BETWEEN 1 AND 200)
);

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3b. The deferred channel FK (§1's table now has its target) + the
--     ADDITIVE campaign channel axis link (D-10's registry feeding the
--     0201 campaign register — additive ALTER only, the 0201 file
--     untouched).
--> statement-breakpoint
ALTER TABLE "price_agreements"
  ADD CONSTRAINT fk_price_agreements_channel
  FOREIGN KEY ("sales_channel_id") REFERENCES "sales_channels" ("id") ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE "campaigns"
  ADD COLUMN IF NOT EXISTS "channel_id" uuid REFERENCES "sales_channels" ("id") ON DELETE SET NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_campaigns_tenant_channel
  ON "campaigns" ("tenant_id", "channel_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. rebate_agreements (D-07 — the append-only version register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "rebate_agreements" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "agreement_no" text NOT NULL,
  "row_version" integer NOT NULL DEFAULT 1,
  "partner_id" uuid NOT NULL REFERENCES "partners" ("id") ON DELETE RESTRICT,
  "item_id" uuid REFERENCES "items" ("id") ON DELETE RESTRICT,
  "item_category_id" uuid REFERENCES "item_categories" ("id") ON DELETE RESTRICT,
  "status" text NOT NULL DEFAULT 'DRAFT',
  "starts_on" date NOT NULL,
  "ends_on" date NOT NULL,
  "scale" jsonb NOT NULL,
  "settlement_terms" text,
  "settlement_terms_ar" text,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_rebate_agreements PRIMARY KEY ("id"),
  CONSTRAINT uq_rebate_agreements_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_rebate_agreements_tenant_no_version UNIQUE ("tenant_id", "agreement_no", "row_version"),
  CONSTRAINT ck_rebate_agreements_status_values
    CHECK ("status" IN ('DRAFT', 'ACTIVE', 'SUPERSEDED', 'CANCELLED')),
  CONSTRAINT ck_rebate_agreements_window_shape
    CHECK ("ends_on" >= "starts_on"),
  CONSTRAINT ck_rebate_agreements_scope_shape
    CHECK (
      ("item_id" IS NOT NULL AND "item_category_id" IS NULL)
      OR ("item_id" IS NULL AND "item_category_id" IS NOT NULL)
    ),
  CONSTRAINT ck_rebate_agreements_scale_shape
    CHECK (jsonb_typeof("scale") = 'array' AND jsonb_array_length("scale") >= 1),
  CONSTRAINT ck_rebate_agreements_no_shape
    CHECK (length("agreement_no") BETWEEN 1 AND 64)
);

--> statement-breakpoint
-- The accrual job's probe: the tenant's in-force agreements.
CREATE INDEX IF NOT EXISTS ix_rebate_agreements_tenant_partner
  ON "rebate_agreements" ("tenant_id", "partner_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_rebate_agreements_tenant_item
  ON "rebate_agreements" ("tenant_id", "item_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. rebate_accruals (D-07 + G-75 — the per-(agreement, period) rows).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "rebate_accruals" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "agreement_id" uuid NOT NULL REFERENCES "rebate_agreements" ("id") ON DELETE RESTRICT,
  "period_year" integer NOT NULL,
  "period_month" integer NOT NULL,
  "qualifying_amount" numeric(19, 4) NOT NULL,
  "tier_rate" numeric(7, 4) NOT NULL,
  "accrual_amount" numeric(19, 4) NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "posted_journal_id" uuid REFERENCES "journal_entries" ("id") ON DELETE SET NULL,
  "status" text NOT NULL DEFAULT 'ACCRUED',
  "settled_credit_note_id" uuid REFERENCES "credit_notes" ("id") ON DELETE SET NULL,
  "settled_at" timestamptz,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_rebate_accruals PRIMARY KEY ("id"),
  CONSTRAINT uq_rebate_accruals_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_rebate_accruals_agreement_period UNIQUE
    ("tenant_id", "agreement_id", "period_year", "period_month"),
  CONSTRAINT ck_rebate_accruals_status_values
    CHECK ("status" IN ('ACCRUED', 'SETTLED', 'REVERSED')),
  CONSTRAINT ck_rebate_accruals_month_floor
    CHECK ("period_month" BETWEEN 1 AND 12),
  CONSTRAINT ck_rebate_accruals_year_floor
    CHECK ("period_year" BETWEEN 2000 AND 2100),
  CONSTRAINT ck_rebate_accruals_amounts_floor
    CHECK ("qualifying_amount" >= 0 AND "tier_rate" >= 0 AND "accrual_amount" >= 0),
  CONSTRAINT ck_rebate_accruals_settled_shape
    CHECK (
      ("status" <> 'SETTLED')
      OR ("settled_credit_note_id" IS NOT NULL AND "settled_at" IS NOT NULL)
    )
);

--> statement-breakpoint
-- The G-75 sweep: the agreement's accrual history by period.
CREATE INDEX IF NOT EXISTS ix_rebate_accruals_tenant_agreement_period
  ON "rebate_accruals" ("tenant_id", "agreement_id", "period_year", "period_month");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 6. RLS — the A1–A10 family over the five registers (the 0200 §2
--    precedent verbatim).
--> statement-breakpoint
ALTER TABLE "price_agreements" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "price_agreements" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"price_agreements"');
--> statement-breakpoint
ALTER TABLE "price_list_rules" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "price_list_rules" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"price_list_rules"');
--> statement-breakpoint
ALTER TABLE "sales_channels" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "sales_channels" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"sales_channels"');
--> statement-breakpoint
ALTER TABLE "rebate_agreements" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "rebate_agreements" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"rebate_agreements"');
--> statement-breakpoint
ALTER TABLE "rebate_accruals" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "rebate_accruals" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"rebate_accruals"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'price_agreements',
    'price_list_rules',
    'sales_channels',
    'rebate_agreements',
    'rebate_accruals'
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
-- 7. Grants — the standing house discipline (the 0200 §3 shape).
--> statement-breakpoint
REVOKE ALL ON "price_agreements", "price_list_rules", "sales_channels", "rebate_agreements", "rebate_accruals" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "price_agreements" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "price_list_rules" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "sales_channels" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "rebate_agreements" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "rebate_accruals" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "price_agreements", "price_list_rules", "sales_channels", "rebate_agreements", "rebate_accruals" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "price_agreements", "price_list_rules", "sales_channels", "rebate_agreements", "rebate_accruals" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "price_agreements" IS 'PHASE-060 (W-174, T-01, D-08): the contract price agreements — customer/item with the validity window, quantity bounds, and priority; the FIRST layer of the resolution precedence (agreement > channel > formula > base) / اتفاقيات الأسعار التعاقدية: الطبقة الأولى في أولوية تسعير التسوية';
--> statement-breakpoint
COMMENT ON TABLE "price_list_rules" IS 'PHASE-060 (W-174, T-01, D-09): the price-list formula rules — cost + margin + rounding with the evaluation order; evaluated at read time, the lists stay frozen (preview parity is the law) / قواعد صيغ قوائم الأسعار: التكلفة زائد الهامش مع التقريب — تُقيَّم عند القراءة والقوائم لا تتغير';
--> statement-breakpoint
COMMENT ON TABLE "sales_channels" IS 'PHASE-060 (W-174, T-01, D-10): the governed sales-channel registry with per-channel pricing — replaces the free-text channel tags on new documents (historical documents keep their text verbatim) / سجل قنوات البيع المحكوم بتسعير لكل قناة — يحل محل النص الحر في الوثائق الجديدة فقط';
--> statement-breakpoint
COMMENT ON TABLE "rebate_agreements" IS 'PHASE-060 (W-174, T-01, D-07): the volume rebate agreements — append-only versions (each amendment a new row), the yearly scale tiers in force at the period close / اتفاقيات خصومات الحجم: النسخ تُضاف فقط ولا تُعدّل ومقياس السنة هو المعمول به عند إقفال الفترة';
--> statement-breakpoint
COMMENT ON TABLE "rebate_accruals" IS 'PHASE-060 (W-174, T-01, D-07 + G-75): the per-(agreement, period) rebate accruals — the qualifying volume × the tier rate in force, posted through the engine; the accrued liability must match the progress scale exactly at each period close (G-75) / استحقاقات الخصومات لكل فترة: الحجم المؤهل × نسبة الشريحة — الالتزام المرصود يجب أن يطابق مقياس التقدم تماماً عند كل إقفال';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 203)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
